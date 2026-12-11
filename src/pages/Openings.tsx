import { useEffect, useRef, useState } from 'react';
import { Board, type Arrow } from '../ui/Board';
import { Position, Move, SENTE, GOTE, Color, STARTPOS, isDrop, moveFrom, moveTo, dropType } from '../shogi/position';
import { parseLegalUsi, moveToWestern, moveToJapanese } from '../shogi/notation';
import { OPENINGS, type Opening } from '../learn/openings';
import { createStore, settings } from '../store';
import { playClack } from '../sound';
import { navigate } from '../router';

/** Per-opening mastery: number of clean (mistake-free) run-throughs, per side. */
export const openingProgress = createStore('openings', { clean: {} as Record<string, number> });

const FAMILY: Record<Opening['family'], string> = { static: 'Static Rook', ranging: 'Ranging Rook', 'double-static': 'Double Static Rook' };

export function Openings({ params }: { params: URLSearchParams }) {
  const id = params.get('id');
  const op = OPENINGS.find((o) => o.id === id);
  if (op) return <Trainer key={op.id + (params.get('side') ?? '')} op={op} side={params.get('side') === 'gote' ? GOTE : params.get('side') === 'sente' ? SENTE : op.side === 'gote' ? GOTE : SENTE} />;
  return <OpeningList />;
}

function OpeningList() {
  const pr = openingProgress.use();
  return (
    <div className="page narrow">
      <h1>Opening trainer</h1>
      <p className="muted">Learn the main openings by playing them. You make your side's moves, the trainer answers with the book reply and explains the plan. Get through a line without mistakes 3 times to master it.</p>
      <div className="opening-grid">
        {OPENINGS.map((o) => {
          const n = pr.clean[o.id] ?? 0;
          return (
            <button key={o.id} className="card opening-card" onClick={() => navigate(`/openings?id=${o.id}`)}>
              <div className="opening-title"><b>{o.name}</b><span className="jp">{o.jp}</span></div>
              <div className="opening-tags"><span className="tag">{FAMILY[o.family]}</span><span className="tag">as {o.side === 'sente' ? '☗ Sente' : '☖ Gote'}</span><span className="tag">{o.moves.length} plies</span></div>
              <p className="muted small">{o.blurb}</p>
              <div className="mastery">{[0, 1, 2].map((i) => <i key={i} className={i < n ? 'on' : ''} />)}<small>{n >= 3 ? 'Mastered' : `${n}/3 clean runs`}</small></div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const toArrow = (m: Move, color: Arrow['color']): Arrow =>
  isDrop(m) ? { from: -1, to: moveTo(m), color, dropType: dropType(m) } : { from: moveFrom(m), to: moveTo(m), color };

function Trainer({ op, side }: { op: Opening; side: Color }) {
  const st = settings.use();
  const [ply, setPly] = useState(0);
  const [fails, setFails] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [flash, setFlash] = useState<null | 'bad' | 'good'>(null);
  const [lastMove, setLastMove] = useState<Move | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const pos = Position.fromSfen(STARTPOS);
  const played: Move[] = [];
  for (let i = 0; i < ply; i++) { const mv = parseLegalUsi(pos, op.moves[i])!; played.push(mv); pos.makeMove(mv); }
  const done = ply >= op.moves.length;
  const userTurn = !done && pos.side === side;
  const expected = done ? null : parseLegalUsi(pos, op.moves[ply]);
  const noteFor = (i: number) => (i >= 0 && op.notes[i] ? op.notes[i] : null);
  const fmt = (p: Position, mv: Move, prev: Move | null) => (st.notation === 'japanese' ? moveToJapanese(p, mv, prev) : moveToWestern(p, mv));

  // auto-play the opponent's book moves
  useEffect(() => {
    if (done || userTurn) return;
    timer.current = window.setTimeout(() => {
      setLastMove(expected);
      setPly((p) => p + 1);
      playClack('move');
    }, ply === 0 ? 600 : 450);
    return () => clearTimeout(timer.current);
  }, [ply, done, userTurn]); // eslint-disable-line react-hooks/exhaustive-deps

  // record a clean run
  useEffect(() => {
    if (!done) return;
    playClack('good');
    if (mistakes === 0) openingProgress.set((v) => ({ clean: { ...v.clean, [op.id]: (v.clean[op.id] ?? 0) + 1 } }));
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMove = (mv: Move) => {
    if (mv === expected) {
      setLastMove(mv);
      setPly((p) => p + 1);
      setFails(0);
      setFlash('good');
      playClack('move');
    } else {
      setFails((f) => f + 1);
      if (fails === 0) setMistakes((x) => x + 1);
      setFlash('bad');
      playClack('bad');
    }
    setTimeout(() => setFlash(null), 600);
  };

  const statusText = done ? (mistakes === 0 ? 'Clean run! ✨' : `Line complete with ${mistakes} slip${mistakes === 1 ? '' : 's'}.`)
    : userTurn ? (flash === 'bad' ? (fails >= 2 ? 'Not quite. The green arrow shows the book move.' : 'Not the book move. Try again!') : 'Your move: find the book move.')
    : 'Opponent is replying…';
  const lastNote = noteFor(ply - 1) ?? noteFor(ply - 2);
  const mobileStatus = userTurn && !flash && lastNote ? `${statusText} ${lastNote}` : statusText;

  const restart = () => { setPly(0); setFails(0); setMistakes(0); setLastMove(null); };

  // note for the latest move played, or the move about to be played by the user
  const noteIdx = (() => {
    for (let i = ply - 1; i >= Math.max(0, ply - 2); i--) if (op.notes[i]) return i;
    return -1;
  })();
  const upcoming = userTurn && op.notes[ply];
  const arrows: Arrow[] = [];
  if (userTurn && fails >= 2 && expected !== null) arrows.push(toArrow(expected, 'green'));

  // move list in pairs
  const listPos = Position.fromSfen(STARTPOS);
  const names = played.map((mv, i) => { const s = fmt(listPos, mv, i ? played[i - 1] : null); listPos.makeMove(mv); return s; });

  return (
    <div className="play-layout">
      <div className={`board-col ${flash === 'bad' ? 'shake' : ''}`}>
        <div className="mobile-only mobile-status">{mobileStatus}</div>
        <Board sfen={pos.toSfen()} orientation={side} lastMove={lastMove} arrows={arrows} movable={userTurn ? side : 'none'} onMove={onMove} />
      </div>
      <aside className="side-col">
        <div className="card">
          <a className="muted small" href="#/openings">← All openings</a>
          <h2 style={{ margin: '6px 0' }}>{op.name} <span className="jp">{op.jp}</span></h2>
          <div className="progress-bar"><div style={{ width: `${(ply / op.moves.length) * 100}%` }} /></div>
          <div className="status" style={{ marginTop: 10 }}>{statusText}</div>
        </div>
        {(noteIdx >= 0 || upcoming) && (
          <div className="card opening-note">
            {noteIdx >= 0 && <p><b>{noteIdx + 1}. {names[noteIdx]}</b> {op.notes[noteIdx]}</p>}
            {upcoming && fails >= 1 && <p className="muted"><b>Hint:</b> {op.notes[ply]}</p>}
          </div>
        )}
        <div className="card move-pairs">
          {names.length === 0 ? <span className="muted">No moves yet.</span> : names.map((n, i) => (
            <span key={i} className={i === names.length - 1 ? 'cur' : ''}>{i % 2 === 0 && <small>{i / 2 + 1}.</small>}{n} </span>
          ))}
        </div>
        <div className="btn-grid">
          <button className="btn" onClick={restart}>↺ Restart</button>
          <button className="btn" onClick={() => navigate(`/openings?id=${op.id}&side=${side === SENTE ? 'gote' : 'sente'}`)}>⇅ Play other side</button>
          <button className="btn" onClick={() => navigate(`/analysis?usi=${encodeURIComponent(op.moves.slice(0, Math.max(ply, 1)).join(' '))}`)}>⌕ Analyze</button>
          <button className="btn" disabled={!done} onClick={() => navigate(`/play?start=1&vs=cpu&level=4&color=${side === SENTE ? 'b' : 'w'}&sfen=${encodeURIComponent(pos.toSfen())}`)}>☗ Play it out</button>
        </div>
        {done && (
          <div className="card center">
            <p>{(openingProgress.get().clean[op.id] ?? 0) >= 3 ? 'You have mastered this line. 🎓' : 'Run it again until it is automatic.'}</p>
            <button className="btn primary" onClick={restart}>Again</button>
          </div>
        )}
      </aside>
    </div>
  );
}
