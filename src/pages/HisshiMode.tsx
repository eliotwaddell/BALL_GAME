import { useEffect, useMemo, useState } from 'react';
import hisshiData from '../data/hisshi.json';
import { Board } from '../ui/Board';
import { Position, type Move } from '../shogi/position';
import { moveToUsi, moveToWestern, moveToJapanese, parseLegalUsi } from '../shogi/notation';
import { TsumeSolver } from '../shogi/tsume';
import { progress, settings, bumpDaily } from '../store';
import { playClack } from '../sound';

export interface Hisshi { id: string; sfen: string; solution: string; rating: number; tags: string[]; replies: number }
export const HISSHI = hisshiData as Hisshi[];

/** Sente mates within this many moves after any reply to the hisshi move (as generated). */
const FOLLOW_UP = 2;
const K = 28;
const expected = (r: number, p: number) => 1 / (1 + Math.pow(10, (p - r) / 400));

function pick(rating: number, solved: Record<string, boolean>, exclude?: string): Hisshi {
  let pool = HISSHI.filter((h) => h.id !== exclude && !(h.id in solved));
  if (!pool.length) pool = HISSHI.filter((h) => h.id !== exclude);
  pool = pool.slice().sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating)).slice(0, 6);
  return pool[Math.floor(Math.random() * pool.length)];
}

type Phase = 'hisshi' | 'thinking' | 'mate' | 'solved' | 'failed';

export function HisshiMode() {
  const pr = progress.use();
  const st = settings.use();
  const rating = pr.hisshiRating ?? 1200;
  const [pz, setPz] = useState<Hisshi>(() => pick(rating, pr.hisshiSolved ?? {}));
  const [sfen, setSfen] = useState(pz.sfen);
  const [last, setLast] = useState<Move | null>(null);
  const [phase, setPhase] = useState<Phase>('hisshi');
  const [left, setLeft] = useState(FOLLOW_UP);
  const [line, setLine] = useState<string[]>([]);
  const [delta, setDelta] = useState<number | null>(null);
  const [rated, setRated] = useState(false);
  const solver = useMemo(() => new TsumeSolver(), [pz]);

  useEffect(() => { setSfen(pz.sfen); setLast(null); setPhase('hisshi'); setLeft(FOLLOW_UP); setLine([]); setDelta(null); setRated(false); }, [pz]);

  const fmt = (pos: Position, m: Move, prev: Move | null) => (st.notation === 'japanese' ? moveToJapanese(pos, m, prev) : moveToWestern(pos, m));

  const rate = (win: boolean) => {
    if (rated) return;
    setRated(true);
    bumpDaily('tsume');
    const d = Math.round(K * ((win ? 1 : 0) - expected(rating, pz.rating)));
    setDelta(d);
    progress.set((p) => ({ hisshiRating: Math.max(100, (p.hisshiRating ?? 1200) + d), hisshiSolved: { ...p.hisshiSolved, [pz.id]: win }, xp: p.xp + (win ? 8 : 1) }));
  };

  /** Gote's most stubborn reply: the one that delays mate longest. */
  const defend = (pos: Position): Move | null => {
    let best: Move | null = null, bestLen = -1;
    for (const d of pos.legalMoves()) {
      pos.makeMove(d);
      let len = 99;
      for (let k = 1; k <= FOLLOW_UP; k++) if (solver.mateIn(pos, k)) { len = k; break; }
      pos.unmakeMove();
      if (len > bestLen) { bestLen = len; best = d; }
    }
    return best;
  };

  const reply = (pos: Position, after: Move) => {
    setPhase('thinking');
    setTimeout(() => {
      const d = defend(pos);
      if (d !== null) {
        const label = fmt(pos, d, after);
        pos.makeMove(d);
        setLine((l) => [...l, label]);
        setLast(d);
      }
      setSfen(pos.toSfen());
      setPhase('mate');
      playClack('move');
    }, 300);
  };

  const onMove = (m: Move) => {
    const pos = Position.fromSfen(sfen);
    const label = fmt(pos, m, last);
    if (phase === 'hisshi') {
      const ok = moveToUsi(m) === pz.solution;
      pos.makeMove(m);
      setSfen(pos.toSfen()); setLast(m); setLine([label]);
      if (!ok) {
        playClack('bad'); setPhase('failed'); rate(false);
        return;
      }
      playClack('good');
      reply(pos, m);
      return;
    }
    if (phase !== 'mate') return;
    let ok = false;
    try { ok = solver.winningMoves(pos, left).includes(m); } catch { ok = false; }
    pos.makeMove(m);
    setSfen(pos.toSfen()); setLast(m); setLine((l) => [...l, label]);
    if (!ok) { playClack('bad'); setPhase('failed'); rate(false); return; }
    if (pos.isCheckmate()) { playClack('good'); setPhase('solved'); rate(true); return; }
    playClack('check');
    setLeft(left - 1);
    reply(pos, m);
  };

  const showSolution = () => {
    const pos = Position.fromSfen(pz.sfen);
    const first = parseLegalUsi(pos, pz.solution);
    if (first === null) return;
    const labels = [fmt(pos, first, null)];
    const frames: { sfen: string; last: Move }[] = [];
    pos.makeMove(first); frames.push({ sfen: pos.toSfen(), last: first });
    let prev: Move = first;
    for (let n = FOLLOW_UP; n >= 1 && !pos.isCheckmate(); n--) {
      const d = defend(pos);
      if (d === null) break;
      labels.push(fmt(pos, d, prev)); pos.makeMove(d); frames.push({ sfen: pos.toSfen(), last: d }); prev = d;
      const w = solver.winningMoves(pos, n);
      if (!w.length) break;
      labels.push(fmt(pos, w[0], prev)); pos.makeMove(w[0]); frames.push({ sfen: pos.toSfen(), last: w[0] }); prev = w[0];
    }
    rate(false);
    setPhase('failed');
    setSfen(pz.sfen); setLast(null); setLine([]);
    frames.forEach((f, i) => setTimeout(() => { setSfen(f.sfen); setLast(f.last); setLine(labels.slice(0, i + 1)); playClack('move'); }, 650 * (i + 1)));
  };

  const next = () => setPz(pick(progress.get().hisshiRating ?? 1200, progress.get().hisshiSolved ?? {}, pz.id));
  const retry = () => { setSfen(pz.sfen); setLast(null); setPhase('hisshi'); setLeft(FOLLOW_UP); setLine([]); };
  const solvedCount = Object.values(pr.hisshiSolved ?? {}).filter(Boolean).length;

  return (
    <div className="play-layout">
      <div className="board-col">
        <Board sfen={sfen} lastMove={last} movable={phase === 'hisshi' || phase === 'mate' ? 0 : 'none'} onMove={onMove} />
      </div>
      <aside className="side-col">
        <div className="card">
          <div className="puzzle-stats">
            <div><small>Hisshi rating</small><b>{rating}</b>{delta !== null && <span className={delta >= 0 ? 'up' : 'down'}>{delta >= 0 ? '+' : ''}{delta}</span>}</div>
            <div><small>Solved</small><b>{solvedCount}</b></div>
            <div><small>Puzzles</small><b>{HISSHI.length}</b></div>
          </div>
        </div>
        <div className="card">
          <h2 className="puzzle-title">必至 Hisshi</h2>
          <p className="muted small">Puzzle {pz.id} · rated {pz.rating}{phase === 'solved' || phase === 'failed' ? (pz.tags.length ? ' · ' + pz.tags.join(', ') : '') : ''}</p>
          {phase === 'hisshi' && <p>There is <b>no checkmate yet</b>. Find the one quiet move (<b>not a check</b>) that sets up a mate Gote cannot stop, whatever they do. Gote holds every leftover piece.</p>}
          {phase === 'thinking' && <p className="muted">Gote looks for a defence…</p>}
          {phase === 'mate' && <p><b>Hisshi!</b> Gote has no defence. Now finish it: mate in {left} (every move a check).</p>}
          {line.length > 0 && <div className="line">{line.map((l, i) => <span key={i} className={i % 2 ? 'def' : 'att'}>{l}</span>)}</div>}
          {phase === 'solved' && <div className="feedback good">Brinkmate delivered and finished! 🎉</div>}
          {phase === 'failed' && <div className="feedback bad">{line.length <= 1 ? 'Gote escapes. That move doesn\'t create an unstoppable threat.' : 'Not quite.'}</div>}
          <div className="row">
            {(phase === 'solved' || phase === 'failed') && <button className="btn primary" onClick={next}>Next puzzle →</button>}
            {phase === 'failed' && <button className="btn" onClick={retry}>Retry</button>}
            {phase !== 'solved' && phase !== 'thinking' && <button className="btn" onClick={showSolution}>Show solution</button>}
          </div>
        </div>
        <div className="card">
          <h3>What is hisshi?</h3>
          <p className="muted small">Tsume teaches you to finish a king with checks. Hisshi (必至, "certain mate") is the next step: a quiet move that threatens mate in a way no defence can stop. Strong players win most endgames this way, because a check often just chases the king to safety.</p>
        </div>
      </aside>
    </div>
  );
}
