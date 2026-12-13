import { useEffect, useMemo, useState } from 'react';
import libraryData from '../data/library.json';
import { Board } from '../ui/Board';
import { MoveList } from '../ui/MoveList';
import { Game } from '../shogi/game';
import { Position, STARTPOS, type Move } from '../shogi/position';
import { parseLegalUsi, moveToUsi } from '../shogi/notation';
import { navigate } from '../router';
import { progress } from '../store';
import { playClack } from '../sound';

/** A real game from the Lishogi top players, with engine win chances and notes at the turning points. */
export interface LibraryGame {
  id: string; title: string; blurb: string; speed?: string; opening: string | null;
  winner: 0 | 1; end: 'checkmate' | 'resignation'; tags: string[];
  usi: string[]; wp: number[]; notes: { ply: number; text: string }[]; game: string;
}
export const LIBRARY = libraryData as LibraryGame[];

const TAG_LABEL: Record<string, string> = { comeback: '↺ Comeback', mate: '詰 Ends in mate', attack: '⚔ King attack', grind: '⏳ Long fight', short: '⚡ Miniature' };

function Spark({ wp }: { wp: number[] }) {
  const W = 120, H = 28, n = Math.max(2, wp.length);
  const pts = wp.map((v, i) => `${(i / (n - 1)) * W},${H - (v / 100) * H}`).join(' ');
  return (
    <svg className="lib-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <rect x="0" y="0" width={W} height={H} className="eg-bg" />
      <polygon points={`0,${H} ${pts} ${W},${H}`} className="eg-fill" />
      <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="eg-mid" />
    </svg>
  );
}

export function Library({ params }: { params: URLSearchParams }) {
  const id = params.get('g');
  const g = LIBRARY.find((x) => x.id === id);
  return g ? <Viewer g={g} /> : <List />;
}

function List() {
  const pr = progress.use();
  return (
    <div className="lib">
      <header className="lib-head">
        <h1>Game library <span className="kanji">棋譜</span></h1>
        <p className="muted">Real games between Lishogi's top players, replayed with an engine's win-chance graph and plain-English notes at every turning point. Play through them, or switch on <b>Guess the move</b> and predict the winner's moves.</p>
      </header>
      <div className="lib-grid">
        {LIBRARY.map((g) => {
          const score = pr.guessScores?.[g.id];
          return (
            <a key={g.id} className="card lib-card" href={`#/library?g=${g.id}`}>
              <div className="lib-card-top">
                <b>{g.title}</b>
                {score !== undefined && <span className="pill">🎯 {score}%</span>}
              </div>
              <Spark wp={g.wp} />
              <p className="muted small">{g.blurb}</p>
              <div className="lib-tags">
                <span>{g.usi.length} moves</span>{g.speed && <span>{g.speed}</span>}
                {g.tags.map((t) => <span key={t}>{TAG_LABEL[t] ?? t}</span>)}
              </div>
            </a>
          );
        })}
      </div>
      <div className="card">
        <h3>Have a famous professional game?</h3>
        <p className="muted small">Paste its KIF record (Japanese sites such as the Shogi Association's live pages and most kifu databases use this format) into Analysis and it replays with full engine review.</p>
        <button className="btn" onClick={() => navigate('/analysis')}>Open Analysis →</button>
      </div>
    </div>
  );
}

function Viewer({ g }: { g: LibraryGame }) {
  const game = useMemo(() => Game.fromUsi(STARTPOS, g.usi, parseLegalUsi), [g]);
  const sfens = useMemo(() => {
    const p = Position.fromSfen(STARTPOS);
    const out = [p.toSfen()];
    for (const r of game.records) { p.makeMove(r.move); out.push(p.toSfen()); }
    return out;
  }, [game]);
  const [ply, setPly] = useState(0);
  const [auto, setAuto] = useState(false);
  const [guess, setGuess] = useState(false);
  const [tally, setTally] = useState({ right: 0, total: 0 });
  const [verdict, setVerdict] = useState<string | null>(null);
  const n = game.records.length;
  const noteAt = useMemo(() => new Map(g.notes.map((x) => [x.ply, x.text])), [g]);
  const winnerName = g.winner === 0 ? 'Sente ☗' : 'Gote ☖';
  const sideToMove = Position.fromSfen(sfens[ply]).side;
  const guessing = guess && ply < n && sideToMove === g.winner;

  const go = (p: number) => {
    const q = Math.max(0, Math.min(n, p));
    if (q === ply) return;
    setPly(q);
    setVerdict(null);
    if (q === ply + 1) playClack(game.records[q - 1].check ? 'check' : 'move');
  };

  useEffect(() => {
    if (!auto) return;
    if (ply >= n || guessing) { setAuto(false); return; }
    const t = setTimeout(() => go(ply + 1), noteAt.has(ply) ? 2600 : 900);
    return () => clearTimeout(t);
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') go(ply + 1);
      else if (e.key === 'ArrowLeft') go(ply - 1);
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(n);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // keep the opponent's moves flowing while guessing
  useEffect(() => {
    if (!guess || ply >= n || sideToMove === g.winner) return;
    const t = setTimeout(() => go(ply + 1), 700);
    return () => clearTimeout(t);
  });

  const onGuess = (m: Move) => {
    const actual = game.records[ply];
    const right = moveToUsi(m) === actual.usi;
    const next = { right: tally.right + (right ? 1 : 0), total: tally.total + 1 };
    setTally(next);
    playClack(right ? 'good' : 'bad');
    setPly(ply + 1);
    setVerdict(right ? `✓ ${actual.western}: exactly what ${winnerName} played!` : `✗ ${winnerName} played ${actual.western}.`);
    const winnerMoves = game.records.filter((_, i) => Position.fromSfen(sfens[i]).side === g.winner).length;
    if (next.total >= winnerMoves) {
      const pct = Math.round((100 * next.right) / next.total);
      progress.set((p) => ({ guessScores: { ...p.guessScores, [g.id]: Math.max(pct, p.guessScores?.[g.id] ?? 0) } }));
    }
  };

  const last = ply > 0 ? game.records[ply - 1].move : null;
  const note = noteAt.get(ply);
  const W = 300, H = 70, x = (i: number) => (i / Math.max(1, g.wp.length - 1)) * W;
  const pts = g.wp.map((v, i) => `${x(i)},${H - (v / 100) * H}`).join(' ');
  const evalNow = g.wp[ply] ?? 50;

  return (
    <div className="play-layout">
      <div className="board-col">
        <Board sfen={sfens[ply]} orientation={g.winner} lastMove={last} movable={guessing ? g.winner : 'none'} onMove={onGuess} />
        <div className="lib-controls">
          <button className="btn" onClick={() => go(0)} aria-label="Start">⏮</button>
          <button className="btn" onClick={() => go(ply - 1)} aria-label="Back">◀</button>
          <button className="btn primary" onClick={() => setAuto(!auto)}>{auto ? '❚❚ Pause' : '▶ Play'}</button>
          <button className="btn" onClick={() => go(ply + 1)} aria-label="Forward">▶</button>
          <button className="btn" onClick={() => go(n)} aria-label="End">⏭</button>
        </div>
      </div>
      <aside className="side-col">
        <div className="card">
          <a className="muted small" href="#/library">← Game library</a>
          <h2 className="puzzle-title">{g.title}</h2>
          <p className="muted small">{g.blurb}</p>
          <p className="small">{winnerName} wins by {g.end} after {n} moves.{g.opening ? ` Opening: ${g.opening}.` : ''}</p>
        </div>
        <div className="card eval-graph">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onClick={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            go(Math.round(((e.clientX - r.left) / r.width) * (g.wp.length - 1)));
          }}>
            <rect x="0" y="0" width={W} height={H} className="eg-bg" />
            <polygon points={`0,${H} ${pts} ${W},${H}`} className="eg-fill" />
            <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="eg-mid" />
            {g.notes.map((nt) => <circle key={nt.ply} cx={x(nt.ply)} cy={H - ((g.wp[nt.ply] ?? 50) / 100) * H} r={2.8} className="eg-dot blunder" />)}
            <line x1={x(ply)} x2={x(ply)} y1="0" y2={H} className="eg-cur" />
          </svg>
          <div className="muted small">Sente's win chance: {evalNow}%. Red dots are turning points; click to jump.</div>
        </div>
        <div className="card">
          <label className="lib-guess"><input type="checkbox" checked={guess} onChange={(e) => { setGuess(e.target.checked); setTally({ right: 0, total: 0 }); setVerdict(null); if (e.target.checked) setPly(0); }} /><span><b>Guess the move</b><small className="muted">Predict every move the winner ({winnerName}) played.</small></span></label>
          {guess && <p className="small">Score: <b>{tally.right}/{tally.total}</b>{guessing ? ' · your move!' : ''}</p>}
          {verdict && <div className={`feedback ${verdict.startsWith('✓') ? 'good' : 'bad'}`}>{verdict}</div>}
          {note && <div className="lib-note">{note}</div>}
          {!note && ply === n && <div className="lib-note">{g.end === 'checkmate' ? 'Checkmate. ' : `${g.winner === 0 ? 'Gote' : 'Sente'} resigns. `}{winnerName} wins.</div>}
          <div className="lib-moments">
            {g.notes.map((nt) => <button key={nt.ply} className={`btn small ${ply === nt.ply ? 'primary' : ''}`} onClick={() => go(nt.ply)}>Move {nt.ply}</button>)}
          </div>
          <div className="row">
            <button className="btn" onClick={() => navigate(`/analysis?usi=${encodeURIComponent(g.usi.slice(0, ply).join(' '))}`)}>Analyze from here</button>
            <a className="btn" href={`https://lishogi.org/${g.game}#${ply}`} target="_blank" rel="noreferrer">On Lishogi ↗</a>
          </div>
        </div>
        <MoveList records={game.records} startSfen={STARTPOS} current={ply} onSelect={guess ? undefined : go} />
      </aside>
    </div>
  );
}
