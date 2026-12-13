import { useMemo, useState } from 'react';
import { Board, type Mark } from '../ui/Board';
import { Position, type Move, sqFrom } from '../shogi/position';
import { moveToUsi, PIECE_NAME, PIECE_KANJI } from '../shogi/notation';
import { CASTLES, castleStart, playCastleMove, castleDone, castleMet, withSente, type Castle } from '../learn/castles';
import { progress } from '../store';
import { playClack } from '../sound';
import { navigate } from '../router';

const stars = (moves: number, par: number) => (moves <= par ? 3 : moves <= par + 3 ? 2 : 1);
const finalSfen = (c: Castle) => c.solution.reduce((s, u) => playCastleMove(s, u) ?? s, castleStart());

export function Castles({ params }: { params: URLSearchParams }) {
  const c = CASTLES.find((x) => x.id === params.get('id'));
  if (c) return <Builder key={c.id} c={c} />;
  return <CastleList />;
}

function CastleList() {
  const best = progress.use().castles ?? {};
  return (
    <div className="page narrow">
      <h1>Castle builder <span className="muted">囲い</span></h1>
      <p className="muted">In shogi a safe king wins games. Build each castle from the starting position by moving only your own pieces. Your opponent politely waits. Match the par to earn three stars.</p>
      <div className="opening-grid">
        {CASTLES.map((c) => {
          const b = best[c.id];
          return (
            <button key={c.id} className="card opening-card castle-card" onClick={() => navigate(`/castles?id=${c.id}`)}>
              <CastleThumb c={c} />
              <div>
                <b>{c.name} <span className="jp">{c.jp}</span></b>
                <small className="muted">{c.family} · par {c.solution.length}</small>
                <span className="castle-stars">{b ? '★'.repeat(stars(b, c.solution.length)) + '☆'.repeat(3 - stars(b, c.solution.length)) : '☆☆☆'}{b ? <small className="muted"> best {b}</small> : null}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Close-up of the bottom three ranks of the finished castle. */
function CastleThumb({ c }: { c: Castle }) {
  const pos = Position.fromSfen(finalSfen(c));
  const cell = 17;
  const tgt = new Set(c.target.map(([f, r]) => sqFrom(f, r)));
  return (
    <svg className="castle-thumb" viewBox={`0 0 ${cell * 9} ${cell * 3}`} width={cell * 9} height={cell * 3} aria-hidden>
      {Array.from({ length: 27 }, (_, i) => {
        const sq = 54 + i, x = (i % 9) * cell, y = Math.floor(i / 9) * cell, p = pos.board[sq];
        return (
          <g key={sq}>
            <rect x={x} y={y} width={cell} height={cell} className={tgt.has(sq) ? 'ct-tgt' : 'ct-sq'} />
            {p > 0 && <text x={x + cell / 2} y={y + cell * 0.74} textAnchor="middle" className="ct-pc">{PIECE_KANJI[p]}</text>}
          </g>
        );
      })}
    </svg>
  );
}

function Builder({ c }: { c: Castle }) {
  const [history, setHistory] = useState<string[]>([castleStart()]);
  const [last, setLast] = useState<Move | null>(null);
  const [demo, setDemo] = useState(false);
  const sfen = history[history.length - 1];
  const pos = useMemo(() => Position.fromSfen(sfen), [sfen]);
  const moves = history.length - 1;
  const done = castleDone(c, pos);
  const par = c.solution.length;

  const marks: Record<number, Mark> = {};
  for (const t of c.target) marks[sqFrom(t[0], t[1])] = castleMet(pos, t) ? 'good' : 'focus';

  const onMove = (m: Move) => {
    if (done || demo) return;
    const next = playCastleMove(sfen, moveToUsi(m));
    if (!next) return;
    const np = Position.fromSfen(next);
    setHistory((h) => [...h, next]);
    setLast(m);
    if (castleDone(c, np)) {
      playClack('good');
      const n = moves + 1;
      progress.set((p) => ({ castles: { ...p.castles, [c.id]: Math.min(p.castles?.[c.id] ?? 99, n) }, xp: p.xp + 3 }));
    } else playClack('move');
  };
  const undo = () => { if (history.length > 1 && !demo) { setHistory((h) => h.slice(0, -1)); setLast(null); } };
  const reset = () => { if (!demo) { setHistory([castleStart()]); setLast(null); } };
  const showMe = () => {
    setDemo(true);
    let s = castleStart();
    const frames = [s];
    for (const u of c.solution) { s = playCastleMove(s, u)!; frames.push(s); }
    setHistory([frames[0]]); setLast(null);
    frames.slice(1).forEach((f, i) => setTimeout(() => {
      setHistory(frames.slice(0, i + 2));
      playClack('move');
      if (i === frames.length - 2) setTimeout(() => { setDemo(false); setHistory([castleStart()]); setLast(null); }, 1800);
    }, 700 * (i + 1)));
  };

  const st = stars(moves, par);
  return (
    <div className="play-layout">
      <div className="board-col">
        <Board sfen={withSente(sfen)} lastMove={last} movable={done || demo ? 'none' : 0} onMove={onMove} marks={marks} />
      </div>
      <aside className="side-col">
        <div className="card">
          <button className="link-btn small" onClick={() => navigate('/castles')}>← All castles</button>
          <h2 style={{ marginTop: 6 }}>{c.name} <span className="muted">{c.jp}</span></h2>
          <p className="muted small">{c.blurb}</p>
          <div className="castle-goals">
            {c.target.map((t) => (
              <div key={t.join()} className={castleMet(pos, t) ? 'ok' : ''}>{castleMet(pos, t) ? '✓' : '○'} {PIECE_NAME[t[2]]} on {t[0]}{'abcdefghi'[t[1] - 1]}</div>
            ))}
            {c.extra && <div className={c.extra.test(pos) ? 'ok' : ''}>{c.extra.test(pos) ? '✓' : '○'} {c.extra.label}</div>}
          </div>
          <p className="small">Moves: <b>{moves}</b> · par {par}</p>
          {done && (
            <div className="feedback good">
              Castle built in {moves} move{moves === 1 ? '' : 's'}! {'★'.repeat(st)}{'☆'.repeat(3 - st)}
              {st < 3 && <div className="small">Par is {par}. Try a shorter route.</div>}
            </div>
          )}
          {demo && <p className="muted small">Watch one way to build it…</p>}
          <div className="row">
            <button className="btn" onClick={undo} disabled={moves === 0 || demo}>↶ Undo</button>
            <button className="btn" onClick={reset} disabled={demo}>Reset</button>
            {!done && <button className="btn" onClick={showMe} disabled={demo}>Show me</button>}
            {done && CASTLES[CASTLES.indexOf(c) + 1] && <button className="btn primary" onClick={() => navigate(`/castles?id=${CASTLES[CASTLES.indexOf(c) + 1].id}`)}>Next castle →</button>}
          </div>
        </div>
        <div className="card">
          <h3>Tips</h3>
          <ul className="guide-list small">{c.tips.map((t) => <li key={t}>{t}</li>)}</ul>
          <p className="muted small">Blue squares are where the castle pieces go; they turn green when filled. Your opponent never moves here.</p>
        </div>
      </aside>
    </div>
  );
}
