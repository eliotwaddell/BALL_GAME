/**
 * Dev-only game annotator for the game library. Served by `vite` at /scripts/mine/annotate.html
 * and driven by scripts/mine/annotate.cjs. window.annotateGame(moves) evaluates every position
 * and writes plain-English notes at the turning points (moves that threw away >= 18% win chance).
 */
import { getStrongEngine } from '../../src/ai/usi';
import { winPercent } from '../../src/ai/review';
import { explainMistake } from '../../src/ai/explain';
import { Position, STARTPOS } from '../../src/shogi/position';
import { parseLegalUsi, moveToWestern } from '../../src/shogi/notation';

interface Note { ply: number; drop: number; text: string }

async function annotateGame(moves: string[]) {
  const e = await getStrongEngine();
  if (!e.strong) throw new Error('strong engine unavailable');
  const pos = Position.fromSfen(STARTPOS);
  const sfens = [pos.toSfen()];
  const usi: string[] = [];
  for (const u of moves) {
    const m = parseLegalUsi(pos, u);
    if (m === null) break;
    pos.makeMove(m);
    usi.push(u);
    sfens.push(pos.toSfen());
  }
  const checkmate = pos.isCheckmate();
  const ev: { wp: number; mate: number | null; best: string | null }[] = [];
  for (const s of sfens) {
    const p = Position.fromSfen(s);
    if (!p.hasLegalMove()) { ev.push({ wp: p.side === 0 ? 0 : 100, mate: null, best: null }); continue; }
    const r = await e.analyze(s, { nodes: 50_000, multipv: 1 });
    const l = r.lines[0];
    ev.push({ wp: l ? winPercent(l.scoreSente, l.mate, 0) : 50, mate: l?.mate ?? null, best: l?.pv[0] ?? null });
  }
  const notes: Note[] = [];
  for (let i = 0; i < usi.length; i++) {
    const side = Position.fromSfen(sfens[i]).side;
    const mine = (k: number) => (side === 0 ? ev[k].wp : 100 - ev[k].wp);
    const drop = mine(i) - mine(i + 1);
    if (drop < 18 || mine(i) < 30 || usi[i] === ev[i].best) continue;
    const text = explainMistake({
      before: sfens[i], played: usi[i], best: ev[i].best, reply: ev[i + 1].best,
      bestMate: ev[i].mate, replyMate: ev[i + 1].mate, fmt: (p, m) => moveToWestern(p, m),
    }).join(' ');
    notes.push({ ply: i + 1, drop: Math.round(drop), text });
  }
  return { usi, wp: ev.map((x) => Math.round(x.wp)), notes, checkmate };
}

(window as unknown as { annotateGame: typeof annotateGame }).annotateGame = annotateGame;
getStrongEngine().then((e) => { document.getElementById('s')!.textContent = `ready: ${e.name} strong=${e.strong}`; });
