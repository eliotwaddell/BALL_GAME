/**
 * Dev-only tactics miner. Served by `vite` at /scripts/mine/ (needs the dev server's
 * cross-origin isolation for the multithreaded engine) and driven by scripts/mine/run.cjs.
 * window.mineGame(moves) scans one game and returns verified "find the best move" puzzles.
 */
import { getStrongEngine } from '../../src/ai/usi';
import { winPercent } from '../../src/ai/review';
import { Position, STARTPOS, isDrop, moveTo } from '../../src/shogi/position';
import { parseLegalUsi } from '../../src/shogi/notation';

interface Tactic { sfen: string; line: string[]; cp: number; mate: number | null; gap: number; ply: number }

const SCAN = { nodes: 60_000, multipv: 2 };
const VERIFY = { nodes: 600_000, multipv: 2 };

async function lines(sfen: string, opts: { nodes: number; multipv: number }) {
  const e = await getStrongEngine();
  const r = await e.analyze(sfen, opts);
  const side = Position.fromSfen(sfen).side as 0 | 1;
  const ls = r.lines.slice().sort((a, b) => a.multipv - b.multipv);
  return ls.map((l) => ({ wp: winPercent(l.scoreSente, l.mate, side), cp: l.scoreSente, mate: l.mate, pv: l.pv }));
}

/** Win% for the side to move in `sfen` when only one move keeps the advantage, else null. */
async function uniqueBest(sfen: string, opts: { nodes: number; multipv: number }, minGap: number, minWp: number) {
  const ls = await lines(sfen, opts);
  if (ls.length < 2 || !ls[0].pv.length) return null;
  const gap = ls[0].wp - ls[1].wp;
  if (gap < minGap || ls[0].wp < minWp) return null;
  return { ...ls[0], gap };
}

async function mineGame(moves: string[]): Promise<Tactic[]> {
  const e = await getStrongEngine();
  if (!e.strong) throw new Error('strong engine unavailable');
  const pos = Position.fromSfen(STARTPOS);
  const sfens = [pos.toSfen()];
  const played = [];
  for (const u of moves) {
    const m = parseLegalUsi(pos, u);
    if (m === null) break;
    played.push(m);
    pos.makeMove(m);
    sfens.push(pos.toSfen());
  }
  // quick eval of every position, from the side to move
  const evals: number[] = [];
  for (const s of sfens) {
    const p = Position.fromSfen(s);
    if (!p.hasLegalMove()) { evals.push(0); continue; }
    const ls = await lines(s, { nodes: 30_000, multipv: 1 });
    evals.push(ls[0]?.wp ?? 50);
  }
  const out: Tactic[] = [];
  for (let i = 12; i < sfens.length - 1; i++) {
    // the opponent's last move (i-1) threw away a lot: the solver jumps to >= 63% (+~350cp) by >= 14 points
    const before = 100 - evals[i - 1], now = evals[i];
    if (before > 56 || now < 63 || now - before < 14) continue;
    // skip plain recaptures
    const last = played[i - 1];
    const cand = await uniqueBest(sfens[i], SCAN, 18, 62);
    if (!cand) continue;
    const first = cand.pv[0];
    const p = Position.fromSfen(sfens[i]);
    const m = parseLegalUsi(p, first);
    if (m === null) continue;
    if (!isDrop(last) && p.board[moveTo(last)] !== 0 && !isDrop(m) && moveTo(m) === moveTo(last) && cand.mate === null) continue;
    // verify deeper
    const v = await uniqueBest(sfens[i], VERIFY, 18, 62);
    if (!v || v.pv[0] !== first) continue;
    // extend: opponent's best reply, then the solver's next move if it is also unique
    const line = [first];
    if (v.pv.length >= 3) {
      p.makeMove(m);
      const reply = parseLegalUsi(p, v.pv[1]);
      if (reply !== null && p.hasLegalMove()) {
        p.makeMove(reply);
        const v2 = await uniqueBest(p.toSfen(), VERIFY, 18, 62);
        if (v2 && v2.pv[0] === v.pv[2]) line.push(v.pv[1], v.pv[2]);
      }
    }
    out.push({ sfen: sfens[i], line, cp: v.cp, mate: v.mate, gap: Math.round(v.gap), ply: i });
    i += 3; // don't take several puzzles from one sequence
  }
  return out;
}

(window as unknown as { mineGame: typeof mineGame }).mineGame = mineGame;
getStrongEngine().then((e) => { document.getElementById('s')!.textContent = `ready: ${e.name} strong=${e.strong}`; });
