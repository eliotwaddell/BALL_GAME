/**
 * Builds src/data/library.json from annotated games (scripts/mine/annotate.cjs output):
 * works out the result, the opening structure and the story of each game, rewrites the engine
 * notes for a spectator, and keeps the most instructive, dramatic games.
 * Usage: npx vite-node scripts/buildLibrary.ts ann.json [count]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Position, STARTPOS, R, fileOf, rankOf } from '../src/shogi/position';
import { parseLegalUsi } from '../src/shogi/notation';

interface Ann { usi: string[]; wp: number[]; notes: { ply: number; drop: number; text: string }[]; checkmate: boolean; game: string; speed: string }

const [file, countArg = '16'] = process.argv.slice(2);
const anns: Ann[] = JSON.parse(readFileSync(file, 'utf8'));
const SIDE = ['Sente', 'Gote'] as const;
const SENTE_RANGE: Record<number, string> = { 5: 'Central Rook', 6: 'Fourth-File Rook', 7: 'Third-File Rook', 8: 'Opposing Rook' };

/** Where each side's rook settled in the opening: a ranging-rook name, or null for Static Rook. */
function rookStyle(usi: string[]): [string | null, string | null] {
  const pos = Position.fromSfen(STARTPOS);
  const out: [string | null, string | null] = [null, null];
  for (let i = 0; i < Math.min(usi.length, 30); i++) pos.makeMove(parseLegalUsi(pos, usi[i])!);
  for (let sq = 0; sq < 81; sq++) {
    const p = pos.board[sq];
    if (Math.abs(p) !== R) continue;
    const color = p > 0 ? 0 : 1;
    const home = color === 0 ? rankOf(sq) >= 6 : rankOf(sq) <= 4;
    if (!home) continue;
    const f = color === 0 ? fileOf(sq) : 10 - fileOf(sq);
    out[color] = SENTE_RANGE[f] ?? null;
  }
  return out;
}

function openingName([s, g]: [string | null, string | null]) {
  if (s && g) return `Double Ranging Rook (${s} vs ${g})`;
  if (s) return `Sente's ${s} vs Static Rook`;
  if (g) return `Static Rook vs Gote's ${g}`;
  return 'Static Rook vs Static Rook';
}

function spectatorNote(text: string, mover: 0 | 1, drop: number) {
  const me = SIDE[mover], them = SIDE[mover ^ 1];
  const t = text
    .replace(/\byour opponent's\b/gi, `${them}'s`)
    .replace(/\byour opponent\b/gi, them)
    .replace(/\bYour\b/g, `${me}'s`)
    .replace(/\byour\b/g, `${me}'s`);
  const size = drop >= 35 ? 'A big swing' : 'A turning point';
  return `${size}: this move drops ${me}'s winning chances by ${drop}%. ${t}`;
}

const built = [];
for (const a of anns) {
  const n = a.usi.length;
  const finalWp = a.wp[n];
  let winner: 0 | 1;
  if (a.checkmate) winner = (Position.fromSfen(STARTPOS).side + n) % 2 === 0 ? 1 : 0;
  else if (finalWp >= 85) winner = 0;
  else if (finalWp <= 15) winner = 1;
  else continue; // unclear finish (time, disconnect, draw)
  const end = a.checkmate ? 'checkmate' : 'resignation';
  const wWp = a.wp.map((v) => (winner === 0 ? v : 100 - v));
  let low = 100, lowAt = 0;
  for (let i = 20; i < n; i++) if (wWp[i] < low) { low = wWp[i]; lowAt = i; }
  let crossings = 0;
  for (let i = 21; i <= n; i++) if ((a.wp[i - 1] - 50) * (a.wp[i] - 50) < 0 && Math.abs(a.wp[i] - a.wp[i - 1]) > 10) crossings++;
  // checks by the winner in the last 30 plies
  const pos = Position.fromSfen(STARTPOS);
  let checks = 0;
  for (let i = 0; i < n; i++) {
    pos.makeMove(parseLegalUsi(pos, a.usi[i])!);
    if (i >= n - 30 && i % 2 === winner && pos.inCheck((winner ^ 1) as 0 | 1)) checks++;
  }
  const tags: string[] = [];
  if (low <= 25) tags.push('comeback');
  if (a.checkmate) tags.push('mate');
  if (checks >= 7) tags.push('attack');
  if (n >= 150) tags.push('grind');
  if (n <= 90) tags.push('short');
  const style = rookStyle(a.usi);
  const opening = openingName(style);
  const W = SIDE[winner];
  const story = tags.includes('comeback') ? `${W}'s comeback`
    : tags.includes('attack') ? `${W}'s mating attack`
    : tags.includes('grind') ? 'an endgame marathon'
    : tags.includes('short') ? 'a miniature'
    : `${W} keeps control`;
  const short = style[0] ?? style[1] ?? 'Static Rook';
  const title = `${short}: ${story}`;
  const blurb = tags.includes('comeback')
    ? `${W} was down to a ${low}% chance at move ${lowAt}, then turned it around and won by ${end}.`
    : `${W} took the lead and never let go, winning by ${end} after ${n} moves.`;
  const notes = a.notes
    .filter((x) => x.ply <= n)
    .map((x) => ({ ply: x.ply, text: spectatorNote(x.text, ((x.ply - 1) % 2) as 0 | 1, x.drop) }));
  const score = (tags.includes('comeback') ? 3 : 0) + (a.checkmate ? 1.5 : 0) + Math.min(crossings, 3) + Math.min(notes.length, 5) * 0.4
    - (notes.length > 9 ? 2 : 0) - (notes.length === 0 ? 2 : 0);
  built.push({ score, g: { title, blurb, speed: a.speed, opening, winner, end, tags, usi: a.usi, wp: a.wp, notes, game: a.game } });
}

built.sort((x, y) => y.score - x.score);
const perStyle: Record<string, number> = {};
const picked = [];
for (const b of built) {
  const k = b.g.title;
  if ((perStyle[k] ?? 0) >= 2 || b.g.notes.length > 12) continue;
  perStyle[k] = (perStyle[k] ?? 0) + 1;
  picked.push(b.g);
  if (picked.length >= +countArg) break;
}
// unique titles
const seen: Record<string, number> = {};
const out = picked.map((g, i) => {
  seen[g.title] = (seen[g.title] ?? 0) + 1;
  const title = seen[g.title] > 1 ? `${g.title} (${['', 'I', 'II', 'III', 'IV', 'V'][seen[g.title]] ?? seen[g.title]})` : g.title;
  return { id: 'g' + String(i + 1).padStart(2, '0'), ...g, title };
});
writeFileSync(new URL('../src/data/library.json', import.meta.url), JSON.stringify(out) + '\n');
console.error(`${out.length} games from ${anns.length} (${built.length} decisive)`);
for (const g of out) console.error(g.id, g.title, '|', g.tags.join(','), '|', g.notes.length, 'notes', g.usi.length, 'moves');
