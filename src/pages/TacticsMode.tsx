import { useEffect, useState } from 'react';
import tacticsData from '../data/tactics.json';
import { Board } from '../ui/Board';
import { Position, SENTE, type Move } from '../shogi/position';
import { moveToUsi, moveToWestern, moveToJapanese, parseLegalUsi } from '../shogi/notation';
import { progress, settings, bumpDaily } from '../store';
import { playClack } from '../sound';

/**
 * A position from a real game where one move wins material or the game, checked by the engine
 * to be clearly better than every alternative. `line` alternates solver, reply, solver.
 */
export interface Tactic { id: string; sfen: string; line: string[]; rating: number; themes: string[]; game?: string }
export const TACTICS = tacticsData as Tactic[];

const K = 28;
const expected = (r: number, p: number) => 1 / (1 + Math.pow(10, (p - r) / 400));

export const THEME_LABEL: Record<string, string> = {
  mate: 'Mate', material: 'Wins material', fork: 'Fork', drop: 'Drop', promotion: 'Promotion',
  sacrifice: 'Sacrifice', check: 'Check', quiet: 'Quiet move', long: 'Long line',
};

function pick(rating: number, solved: Record<string, boolean>, exclude?: string): Tactic {
  let pool = TACTICS.filter((t) => t.id !== exclude && !(t.id in solved));
  if (!pool.length) pool = TACTICS.filter((t) => t.id !== exclude);
  pool = pool.slice().sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating)).slice(0, 8);
  return pool[Math.floor(Math.random() * pool.length)];
}

type Phase = 'play' | 'reply' | 'solved' | 'failed';

export function TacticsMode() {
  const pr = progress.use();
  const st = settings.use();
  const rating = pr.tacticsRating ?? 1200;
  const [pz, setPz] = useState<Tactic>(() => pick(rating, pr.tacticsSolved ?? {}));
  const [sfen, setSfen] = useState(pz.sfen);
  const [ply, setPly] = useState(0);
  const [last, setLast] = useState<Move | null>(null);
  const [phase, setPhase] = useState<Phase>('play');
  const [labels, setLabels] = useState<string[]>([]);
  const [delta, setDelta] = useState<number | null>(null);
  const [rated, setRated] = useState(false);
  const me = Position.fromSfen(pz.sfen).side;

  useEffect(() => { setSfen(pz.sfen); setPly(0); setLast(null); setPhase('play'); setLabels([]); setDelta(null); setRated(false); }, [pz]);

  const fmt = (pos: Position, m: Move, prev: Move | null) => (st.notation === 'japanese' ? moveToJapanese(pos, m, prev) : moveToWestern(pos, m));

  const rate = (win: boolean) => {
    if (rated) return;
    setRated(true);
    bumpDaily('tsume');
    const d = Math.round(K * ((win ? 1 : 0) - expected(rating, pz.rating)));
    setDelta(d);
    progress.set((p) => ({ tacticsRating: Math.max(100, (p.tacticsRating ?? 1200) + d), tacticsSolved: { ...p.tacticsSolved, [pz.id]: win }, xp: p.xp + (win ? 6 : 1) }));
  };

  const onMove = (m: Move) => {
    if (phase !== 'play') return;
    const pos = Position.fromSfen(sfen);
    const label = fmt(pos, m, last);
    const ok = moveToUsi(m) === pz.line[ply];
    pos.makeMove(m);
    const mated = pos.isCheckmate();
    setSfen(pos.toSfen()); setLast(m); setLabels((l) => [...l, label]);
    if (!ok && !mated) { playClack('bad'); setPhase('failed'); rate(false); return; }
    if (mated || ply + 1 >= pz.line.length) { playClack('good'); setPhase('solved'); rate(true); return; }
    playClack('good');
    setPhase('reply');
    setTimeout(() => {
      const r = parseLegalUsi(pos, pz.line[ply + 1]);
      if (r === null) { setPhase('solved'); rate(true); return; }
      const rl = fmt(pos, r, m);
      pos.makeMove(r);
      setSfen(pos.toSfen()); setLast(r); setLabels((l) => [...l, rl]);
      setPly(ply + 2);
      setPhase('play');
      playClack('move');
    }, 450);
  };

  const showSolution = () => {
    rate(false);
    setPhase('failed');
    const pos = Position.fromSfen(pz.sfen);
    const frames: { sfen: string; last: Move; label: string }[] = [];
    let prev: Move | null = null;
    for (const u of pz.line) {
      const m = parseLegalUsi(pos, u);
      if (m === null) break;
      const label = fmt(pos, m, prev);
      pos.makeMove(m);
      frames.push({ sfen: pos.toSfen(), last: m, label });
      prev = m;
    }
    setSfen(pz.sfen); setLast(null); setLabels([]);
    frames.forEach((f, i) => setTimeout(() => {
      setSfen(f.sfen); setLast(f.last); setLabels(frames.slice(0, i + 1).map((x) => x.label)); playClack('move');
    }, 650 * (i + 1)));
  };

  const next = () => setPz(pick(progress.get().tacticsRating ?? 1200, progress.get().tacticsSolved ?? {}, pz.id));
  const retry = () => { setSfen(pz.sfen); setPly(0); setLast(null); setPhase('play'); setLabels([]); };
  const solvedCount = Object.values(pr.tacticsSolved ?? {}).filter(Boolean).length;
  const done = phase === 'solved' || phase === 'failed';

  return (
    <div className="play-layout">
      <div className="board-col">
        <Board sfen={sfen} orientation={me} lastMove={last} movable={phase === 'play' ? me : 'none'} onMove={onMove} />
      </div>
      <aside className="side-col">
        <div className="card">
          <div className="puzzle-stats">
            <div><small>Tactics rating</small><b>{rating}</b>{delta !== null && <span className={delta >= 0 ? 'up' : 'down'}>{delta >= 0 ? '+' : ''}{delta}</span>}</div>
            <div><small>Solved</small><b>{solvedCount}</b></div>
            <div><small>Puzzles</small><b>{TACTICS.length}</b></div>
          </div>
        </div>
        <div className="card">
          <h2 className="puzzle-title">🎯 Best move</h2>
          <p className="muted small">Puzzle {pz.id} · rated {pz.rating}{done && pz.themes.length ? ' · ' + pz.themes.map((t) => THEME_LABEL[t] ?? t).join(', ') : ''}</p>
          {phase === 'play' && ply === 0 && <p>From a real game between strong players. You are <b>{me === SENTE ? 'Sente ☗' : 'Gote ☖'}</b>. One move is much stronger than all the others. Find it.</p>}
          {phase === 'play' && ply > 0 && <p>Good! Your opponent replied. Keep going: find the follow-up.</p>}
          {phase === 'reply' && <p className="muted">Opponent replies…</p>}
          {labels.length > 0 && <div className="line">{labels.map((l, i) => <span key={i} className={i % 2 ? 'def' : 'att'}>{l}</span>)}</div>}
          {phase === 'solved' && <div className="feedback good">Exactly what the engine found! 🎉</div>}
          {phase === 'failed' && <div className="feedback bad">Not the best move here.</div>}
          <div className="row">
            {done && <button className="btn primary" onClick={next}>Next puzzle →</button>}
            {phase === 'failed' && <button className="btn" onClick={retry}>Retry</button>}
            {phase !== 'solved' && phase !== 'reply' && <button className="btn" onClick={showSolution}>Show solution</button>}
            {done && pz.game && <a className="btn" href={`https://lishogi.org/${pz.game}`} target="_blank" rel="noreferrer">Full game ↗</a>}
          </div>
        </div>
        <div className="card">
          <h3>Where these come from</h3>
          <p className="muted small">Each puzzle is a moment from a real online game where one move wins material or the game. An engine checked every position and kept only those where the best move is clearly ahead of the rest, so there is exactly one answer.</p>
        </div>
      </aside>
    </div>
  );
}
