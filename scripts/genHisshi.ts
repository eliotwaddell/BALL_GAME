/**
 * Generates verified hisshi (必至, "brinkmate") puzzles.
 * A puzzle: Sente (no king, tsume convention: Gote holds every leftover piece) has no mate
 * within 3 moves, but exactly one QUIET move after which every Gote reply allows a forced
 * mate within 2 more Sente moves.
 * Usage: SECS=600 COUNT=150 npx vite-node scripts/genHisshi.ts
 */
import { writeFileSync } from 'node:fs';
import {
  Position, P, L, N, S, G, B, R, K, PROMOTE, GOTE, SENTE, isDeadSquare, isDrop, dropType, moveTo, moveFrom, type Move,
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


/** Every defender reply loses to a mate within n attacker moves. Defender to move. */
function everyReplyLoses(pos: Position, solver: TsumeSolver, n: number): boolean {
  const replies = pos.legalMoves();
  if (!replies.length) return false; // that would be mate (a tsume), not hisshi
  // king moves first: they are the likeliest escapes
  replies.sort((a, b) => Number(!isDrop(b) && Math.abs(pos.board[moveFrom(b)]) === K) - Number(!isDrop(a) && Math.abs(pos.board[moveFrom(a)]) === K));
  for (const d of replies) {
    pos.makeMove(d);
    const ok = solver.mateIn(pos, n);
    pos.unmakeMove();
    if (!ok) return false;
  }
  return true;
}

interface Hisshi { id: string; sfen: string; solution: string; rating: number; tags: string[]; replies: number }

const COUNT = Number(process.env.COUNT || 100);
const out: Hisshi[] = [];
const seen = new Set<string>();
const deadline = Date.now() + Number(process.env.SECS || 600) * 1000;
let tries = 0;
MODE = 3;
while (out.length < COUNT && Date.now() < deadline) {
  tries++;
  const pos = randomPosition();
  if (!pos) continue;
  const key = pos.toSfen(false);
  if (seen.has(key)) continue;
  seen.add(key);
  const solver = new TsumeSolver();
  solver.limit = 400_000;
  try {
    if (solver.mateIn(pos, 3)) continue; // a tsume, not a hisshi
    const found: Move[] = [];
    for (const m of pos.legalMoves()) {
      pos.makeMove(m);
      const check = pos.inCheck();
      const ok = !check && everyReplyLoses(pos, solver, 2);
      pos.unmakeMove();
      if (ok) { found.push(m); if (found.length > 1) break; }
    }
    if (found.length !== 1) continue;
    const m = found[0];
    pos.makeMove(m);
    const replies = pos.legalMoves().length;
    pos.unmakeMove();
    const tags: string[] = [];
    if (isDrop(m)) tags.push('drop');
    if (moveToUsi(m).endsWith('+')) tags.push('promotion');
    pos.makeMove(m);
    if (pos.legalMoves().some((d) => !isDrop(d) && moveTo(d) === moveTo(m))) tags.push('sacrifice');
    pos.unmakeMove();
    const rating = Math.round(1100 + Math.min(pos.legalMoves().length, 120) * 3 + Math.min(replies, 200) * 1.5 + (tags.includes('sacrifice') ? 120 : 0) + (isDrop(m) && dropType(m) === G ? -60 : 0));
    out.push({ id: '', sfen: pos.toSfen(), solution: moveToUsi(m), rating, tags, replies });
    console.error(`hisshi ${out.length}/${COUNT} (tries ${tries}) ${pos.toSfen()} ${moveToUsi(m)}`);
  } catch {
    continue;
  }
}
out.sort((a, b) => a.rating - b.rating);
out.forEach((p, i) => (p.id = `h${String(i + 1).padStart(3, '0')}`));
writeFileSync(process.env.OUT ?? new URL('../src/data/hisshi.json', import.meta.url), JSON.stringify(out));
console.error(`wrote ${out.length} hisshi puzzles after ${tries} tries`);
