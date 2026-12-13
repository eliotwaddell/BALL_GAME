/**
 * Turns the miner's raw finds (scripts/mine/) into src/data/tactics.json: checks every line is
 * legal, removes duplicates, tags themes and estimates a difficulty rating.
 * Usage: npx vite-node scripts/buildTactics.ts raw1.json [raw2.json ...]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Position, P, L, N, S, G, B, R, K, PP, PL, PN, PS, H, D, isDrop, isPromo, moveTo, moveFrom, type Color } from '../src/shogi/position';
import { parseLegalUsi } from '../src/shogi/notation';

interface Raw { sfen: string; line: string[]; cp: number; mate: number | null; gap: number; ply: number; game: string }

const VALUE: Record<number, number> = { [P]: 1, [L]: 3, [N]: 4, [S]: 5, [G]: 6, [B]: 8, [R]: 10, [K]: 100, [PP]: 6, [PL]: 6, [PN]: 6, [PS]: 6, [H]: 10, [D]: 12 };

function attackedSet(pos: Position, color: Color, min: number) {
  const out = new Set<number>();
  for (let sq = 0; sq < 81; sq++) {
    const p = pos.board[sq];
    if (!p || (p > 0 ? 0 : 1) !== color || VALUE[Math.abs(p)] < min) continue;
    if (pos.isAttacked(sq, (color ^ 1) as Color)) out.add(sq);
  }
  return out;
}

function analyse(r: Raw) {
  const pos = Position.fromSfen(r.sfen);
  const me = pos.side, them = (me ^ 1) as Color;
  const sign = me === 0 ? 1 : -1;
  // whole line must be legal
  const q = pos.clone();
  for (const u of r.line) { const m = parseLegalUsi(q, u); if (m === null) return null; q.makeMove(m); }

  const m = parseLegalUsi(pos, r.line[0])!;
  const captured = isDrop(m) ? 0 : Math.abs(pos.board[moveTo(m)]);
  const moved = isDrop(m) ? 0 : Math.abs(pos.board[moveFrom(m)]);
  const preThem = attackedSet(pos, them, VALUE[S]);
  const after = pos.clone();
  after.makeMove(m);
  const check = after.inCheck(them);
  const themes: string[] = [];
  const mate = r.mate !== null && r.mate * sign > 0;
  if (mate) themes.push('mate');
  const fresh = [...attackedSet(after, them, VALUE[S])].filter((sq) => !preThem.has(sq));
  if (fresh.length >= 2) themes.push('fork');
  const lineCaptures = r.line.some((u, i) => {
    if (i % 2) return false;
    const p = Position.fromSfen(r.sfen); // replay up to i
    for (let j = 0; j < i; j++) p.makeMove(parseLegalUsi(p, r.line[j])!);
    const mm = parseLegalUsi(p, u)!;
    return !isDrop(mm) && p.board[moveTo(mm)] !== 0;
  });
  if (!mate && lineCaptures) themes.push('material');
  if (isDrop(m)) themes.push('drop');
  if (isPromo(m)) themes.push('promotion');
  // sacrifice: the moved piece can be taken and is worth more than what it took
  const toSq = moveTo(m);
  const pieceNow = Math.abs(after.board[toSq]);
  if (pieceNow !== K && after.isAttacked(toSq, them) && VALUE[pieceNow] >= VALUE[S] && VALUE[pieceNow] > (captured ? VALUE[captured] : 0) + 1) themes.push('sacrifice');
  if (check) themes.push('check');
  if (!check && !captured) themes.push('quiet');
  if (r.line.length >= 3) themes.push('long');

  let rating = 1150;
  rating += (r.line.length - 1) * 110;
  if (!check && !captured) rating += 220;
  if (themes.includes('sacrifice')) rating += 150;
  if (isDrop(m)) rating += 60;
  if (check) rating -= 60;
  if (captured && VALUE[captured] >= VALUE[B]) rating -= 150;
  if (moved === K) rating += 80;
  rating += Math.max(-120, Math.min(160, (36 - r.gap) * 8));
  rating = Math.max(700, Math.min(2300, Math.round(rating / 10) * 10));
  return { themes, rating };
}

const raws: Raw[] = process.argv.slice(2).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')));
const seen = new Set<string>();
const out = [];
for (const r of raws) {
  const key = r.sfen.split(' ').slice(0, 3).join(' ');
  if (seen.has(key)) continue;
  seen.add(key);
  const a = analyse(r);
  if (!a) { console.error('illegal line', r.game, r.line); continue; }
  out.push({ sfen: r.sfen, line: r.line, rating: a.rating, themes: a.themes, game: `${r.game}#${r.ply}` });
}
out.sort((a, b) => a.rating - b.rating);
const final = out.map((t, i) => ({ id: 't' + String(i + 1).padStart(3, '0'), ...t }));
writeFileSync(new URL('../src/data/tactics.json', import.meta.url), JSON.stringify(final, null, 0).replace(/},{/g, '},\n{') + '\n');
const hist: Record<string, number> = {};
for (const t of final) for (const th of t.themes) hist[th] = (hist[th] ?? 0) + 1;
console.error(final.length, 'tactics', hist, 'ratings', final[0]?.rating, '-', final.at(-1)?.rating);
