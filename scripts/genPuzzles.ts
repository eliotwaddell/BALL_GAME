/**
 * Generates verified tsume (mate) puzzles with unique first-move solutions.
 * Usage: npm run gen:puzzles -- [count1] [count3] [count5]
 */
import { writeFileSync } from 'node:fs';
import {
  Position, P, L, N, S, G, B, R, K, PROMOTE, GOTE, SENTE, isDeadSquare, isDrop, dropType, moveTo,
} from '../src/shogi/position';
import { TsumeSolver, fillDefenderHand } from '../src/shogi/tsume';
import { moveToUsi } from '../src/shogi/notation';

let seed = Number(process.env.SEED || 12345);
let MODE = 1;
// mulberry32
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rand() * a.length)];
const ri = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));

const LIMITS: Record<number, number> = { [P]: 18, [L]: 4, [N]: 4, [S]: 4, [G]: 4, [B]: 2, [R]: 2 };

function randomPosition(): Position | null {
  const pos = new Position();
  const used: Record<number, number> = { [P]: 0, [L]: 0, [N]: 0, [S]: 0, [G]: 0, [B]: 0, [R]: 0 };
  const take = (t: number) => { if (used[t] >= LIMITS[t]) return false; used[t]++; return true; };
  const kr = ri(0, 2) === 2 ? ri(1, 2) : 0;
  const kc = rand() < 0.5 ? pick([0, 1, 7, 8]) : ri(2, 6);
  const ksq = kr * 9 + kc;
  pos.board[ksq] = -K;
  pos.kingSq[GOTE] = ksq;
  const near = (d: number) => {
    const out: number[] = [];
    for (let r = Math.max(0, kr - d); r <= Math.min(8, kr + d); r++)
      for (let c = Math.max(0, kc - d); c <= Math.min(8, kc + d); c++) {
        const sq = r * 9 + c;
        if (!pos.board[sq]) out.push(sq);
      }
    return out;
  };
  const pawnFiles = [new Set<number>(), new Set<number>()];
  const place = (color: 0 | 1, t: number, sq: number, promoted = false) => {
    if (pos.board[sq]) return false;
    if (t === P && !promoted && pawnFiles[color].has(sq % 9)) return false;
    const pt = promoted ? PROMOTE[t] : t;
    if (!promoted && isDeadSquare(color, t, sq)) return false;
    if (!take(t)) return false;
    pos.board[sq] = color === SENTE ? pt : -pt;
    if (t === P && !promoted) pawnFiles[color].add(sq % 9);
    return true;
  };
  // defenders
  const nDef = ri(1, 5);
  for (let i = 0; i < nDef; i++) {
    const t = pick([G, G, S, S, P, P, P, L, N, B, R]);
    const sqs = near(t === P || t === L ? 2 : 2);
    if (sqs.length) place(GOTE, t, pick(sqs), rand() < 0.08 && t !== G);
  }
  // attackers on board
  const nAtt = MODE === 1 ? ri(1, 3) : ri(1, 3);
  for (let i = 0; i < nAtt; i++) {
    const t = pick([G, S, S, N, L, P, B, R, R, B]);
    const sqs = near(MODE === 1 ? (rand() < 0.5 ? 2 : 4) : (rand() < 0.7 ? 2 : 3));
    if (sqs.length) place(SENTE, t, pick(sqs), (t === B || t === R) ? rand() < 0.4 : rand() < 0.15);
  }
  // attacker hand
  const nHand = MODE === 1 ? ri(0, 2) : ri(1, 3);
  for (let i = 0; i < nHand; i++) {
    const t = pick([G, G, S, S, N, L, P, B, R]);
    if (take(t)) pos.hands[SENTE][t]++;
  }
  pos.side = SENTE;
  fillDefenderHand(pos, SENTE);
  pos.setSfen(pos.toSfen()); // normalise (recomputes king squares & hash)
  if (pos.inCheck(GOTE)) return null;
  // trivial positions: attacker has nothing
  return pos;
}

interface Puzzle { id: string; sfen: string; mateIn: number; solution: string; rating: number; tags: string[] }

function rate(pos: Position, n: number, solver: TsumeSolver, first: number): { rating: number; tags: string[] } {
  const checks = solver.checks(pos).length;
  const tags: string[] = [];
  let rating = 500 + (n - 1) * 350 + Math.min(checks, 25) * 12;
  if (isDrop(first)) { tags.push('drop'); if (dropType(first) !== G) rating += 40; }
  // sacrifice: the checking piece can be captured
  pos.makeMove(first);
  const to = moveTo(first);
  const capturable = pos.legalMoves().some((m) => !isDrop(m) && moveTo(m) === to);
  pos.unmakeMove();
  if (capturable) { tags.push('sacrifice'); rating += 120; }
  if (moveToUsi(first).endsWith('+')) tags.push('promotion');
  return { rating: Math.round(rating), tags };
}

function generate(n: number, count: number, out: Puzzle[], seen: Set<string>) {
  MODE = n;
  let made = 0, tries = 0;
  const deadline = Date.now() + Number(process.env.SECS || 600) * 1000;
  while (made < count && tries < count * 4000 && Date.now() < deadline) {
    tries++;
    const pos = randomPosition();
    if (!pos) continue;
    const key = pos.toSfen(false);
    if (seen.has(key)) continue;
    const solver = new TsumeSolver();
    solver.limit = n === 5 ? 150_000 : 60_000;
    try {
      if (n > 1 && solver.mateIn(pos, n - 1)) continue; // must be exactly length n
      const wins = solver.winningMoves(pos, n);
      if (wins.length !== 1) continue;
      // require that the defender actually has resistance for longer problems
      if (n >= 3) {
        pos.makeMove(wins[0]);
        const defenses = pos.legalMoves().length;
        pos.unmakeMove();
        if (defenses < 1) continue;
      }
      const { rating, tags } = rate(pos, n, solver, wins[0]);
      seen.add(key);
      out.push({ id: `m${n}-${out.length + 1}`, sfen: pos.toSfen(), mateIn: n, solution: moveToUsi(wins[0]), rating, tags });
      made++;
      if (made % 10 === 0) console.error(`mate-in-${n}: ${made}/${count} (tries ${tries})`);
    } catch {
      continue;
    }
  }
}

const [c1, c3, c5] = process.argv.slice(2).map((x: string) => (x === undefined ? NaN : Number(x)));
const out: Puzzle[] = [];
const seen = new Set<string>();
generate(1, Number.isNaN(c1) ? 120 : c1, out, seen);
generate(3, Number.isNaN(c3) ? 120 : c3, out, seen);
generate(5, Number.isNaN(c5) ? 30 : c5, out, seen);
const dest = process.env.OUT ? new URL(process.env.OUT, 'file://') : new URL('../src/data/puzzles.json', import.meta.url);
if (!process.env.OUT) {
  out.sort((a, b) => a.rating - b.rating);
  out.forEach((p, i) => (p.id = `t${String(i + 1).padStart(4, '0')}`));
}
writeFileSync(dest, JSON.stringify(out));
console.error(`wrote ${out.length} puzzles`);
