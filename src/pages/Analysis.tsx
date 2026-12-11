import { useEffect, useMemo, useRef, useState } from 'react';
import { Board, type Arrow } from '../ui/Board';
import { MoveList, type MoveTag } from '../ui/MoveList';
import { Game } from '../shogi/game';
import { Position, Move, Color, SENTE, STARTPOS, isDrop, moveFrom, moveTo, dropType } from '../shogi/position';
import { usiToMove, parseLegalUsi, moveToWestern, moveToJapanese } from '../shogi/notation';
import { parseKif, toKif } from '../shogi/kif';
import { Engine } from '../ai/engine';
import type { SearchInfo } from '../ai/search';
import { progress, settings } from '../store';
import { playClack } from '../sound';
import { navigate } from '../router';

interface ReviewPoint { score: number; best: string | null; mate: number | null }

const fmtScore = (cp: number, mate: number | null) => {
  if (mate !== null) return mate === 0 ? '#' : `${mate > 0 ? '+' : '-'}M${Math.abs(mate)}`;
  return `${cp >= 0 ? '+' : ''}${(cp / 100).toFixed(2)}`;
};
/** Map centipawns to 0..1 for the eval bar (sente share). */
const barFrac = (cp: number, mate: number | null) => {
  if (mate !== null) return mate > 0 ? 1 : mate < 0 ? 0 : cp > 0 ? 1 : 0;
  return 1 / (1 + Math.exp(-cp / 600));
};

function loadInitial(params: URLSearchParams): { game: Game; names?: [string, string] } {
  const id = params.get('game');
  if (id) {
    const g = progress.get().games.find((x) => x.id === id);
    if (g) return { game: Game.fromUsi(g.startSfen, g.moves, parseLegalUsi), names: [g.sente, g.gote] };
  }
  const sfen = params.get('sfen') || STARTPOS;
  const usi = params.get('usi');
  try {
    return { game: Game.fromUsi(sfen, usi ? usi.split(' ').filter(Boolean) : [], parseLegalUsi) };
  } catch {
    return { game: new Game() };
  }
}

export function Analysis({ params }: { params: URLSearchParams }) {
  const st = settings.use();
  const pr = progress.use();
  const init = useMemo(() => loadInitial(params), [params]);
  const [game, setGame] = useState<Game>(init.game);
  const [names, setNames] = useState<[string, string]>(init.names ?? ['Sente', 'Gote']);
  const [ply, setPly] = useState(init.game.ply);
  const [version, setVersion] = useState(0);
  const [orientation, setOrientation] = useState<Color>(SENTE);
  const [engineOn, setEngineOn] = useState(false);
  const [info, setInfo] = useState<SearchInfo | null>(null);
  const [review, setReview] = useState<(ReviewPoint | null)[] | null>(null);
  const [reviewing, setReviewing] = useState<number | null>(null);
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [msg, setMsg] = useState('');
  const engine = useMemo(() => new Engine(), []);
  const reviewEngine = useMemo(() => new Engine(), []);
  const reviewRun = useRef(0);

  useEffect(() => () => { engine.stop(); reviewEngine.stop(); }, [engine, reviewEngine]);

  const sfens = useMemo(() => {
    const p = Position.fromSfen(game.startSfen);
    const out = [p.toSfen()];
    for (const r of game.records) { p.makeMove(r.move); out.push(p.toSfen()); }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, version]);
  const sfen = sfens[Math.min(ply, sfens.length - 1)];
  const lastMove = ply > 0 ? game.records[ply - 1].move : null;

  // live engine
  useEffect(() => {
    engine.stop();
    setInfo(null);
    if (!engineOn) return;
    let live = true;
    engine.search(sfen, { timeMs: 15000 }, (i) => { if (live) setInfo(i); });
    return () => { live = false; engine.stop(); };
  }, [sfen, engineOn, engine]);

  // auto-start review
  useEffect(() => {
    if (params.get('review')) runReview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') setPly((p) => Math.max(0, p - 1));
      else if (e.key === 'ArrowRight') setPly((p) => Math.min(game.ply, p + 1));
      else if (e.key === 'Home') setPly(0);
      else if (e.key === 'End') setPly(game.ply);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, version]);

  const onMove = (m: Move) => {
    const cap = !isDrop(m) && Position.fromSfen(sfen).board[moveTo(m)] !== 0;
    if (ply < game.ply && game.records[ply].move === m) { setPly(ply + 1); playClack(cap ? 'capture' : 'move'); return; }
    // branch: truncate and play the new move
    while (game.ply > ply) game.undo();
    game.play(m);
    playClack(cap ? 'capture' : 'move');
    setReview(null);
    setVersion((v) => v + 1);
    setPly(ply + 1);
  };

  const runReview = async () => {
    const run = ++reviewRun.current;
    reviewEngine.stop();
    const points: (ReviewPoint | null)[] = Array(sfens.length).fill(null);
    setReview(points.slice());
    for (let i = 0; i < sfens.length; i++) {
      if (reviewRun.current !== run) return;
      setReviewing(i);
      const p = Position.fromSfen(sfens[i]);
      if (!p.hasLegalMove()) {
        points[i] = { score: p.side === SENTE ? -30000 : 30000, best: null, mate: 0 };
      } else {
        const r = await reviewEngine.search(sfens[i], { timeMs: 450 });
        points[i] = { score: r.scoreSente, best: r.bestUsi, mate: r.mate };
      }
      setReview(points.slice());
    }
    setReviewing(null);
  };

  const tags: MoveTag[] = useMemo(() => {
    if (!review) return [];
    const startSide = Position.fromSfen(game.startSfen).side;
    return game.records.map((r, i) => {
      const a = review[i], b = review[i + 1];
      if (!a || !b) return undefined;
      const mover = (startSide + i) % 2;
      const sign = mover === SENTE ? 1 : -1;
      const clamp = (x: number) => Math.max(-2500, Math.min(2500, x));
      const loss = clamp(a.score * sign) - clamp(b.score * sign);
      if (a.best === r.usi) return 'best';
      if (loss >= 400) return 'blunder';
      if (loss >= 180) return 'mistake';
      if (loss >= 80) return 'inaccuracy';
      return undefined;
    });
  }, [review, game, version]);

  const summary = useMemo(() => {
    const out = [{ blunder: 0, mistake: 0, inaccuracy: 0, best: 0 }, { blunder: 0, mistake: 0, inaccuracy: 0, best: 0 }];
    const startSide = Position.fromSfen(game.startSfen).side;
    tags.forEach((t, i) => { if (t) out[(startSide + i) % 2][t]++; });
    return out;
  }, [tags, game]);

  const doImport = () => {
    const t = importText.trim();
    if (!t) return;
    try {
      let g: Game;
      let nm: [string, string] = ['Sente', 'Gote'];
      if (/手|[１-９][一-九]/.test(t)) {
        const k = parseKif(t);
        g = new Game(k.startSfen);
        k.moves.forEach((m) => g.play(m));
        nm = [k.sente ?? 'Sente', k.gote ?? 'Gote'];
        if (!k.moves.length) throw new Error('No moves found in KIF');
      } else {
        // "position sfen ... moves ..." / "position startpos moves ..." / bare SFEN / bare USI moves
        let s = t.replace(/^position\s+/, '');
        let start = STARTPOS;
        let moves: string[] = [];
        if (s.startsWith('startpos')) s = s.slice(8).trim();
        else if (s.startsWith('sfen ') || /^[1-9lnsgkrbpLNSGKRBP+/]+ [bw] /.test(s)) {
          s = s.replace(/^sfen\s+/, '');
          const parts = s.split(/\s+/);
          start = parts.slice(0, 4).join(' ');
          s = parts.slice(4).join(' ');
        }
        s = s.replace(/^moves\s*/, '');
        moves = s.split(/\s+/).filter(Boolean);
        g = Game.fromUsi(start, moves, parseLegalUsi);
        if (g.ply !== moves.length) setMsg(`Imported ${g.ply} of ${moves.length} moves (stopped at an illegal move).`);
      }
      engine.stop(); reviewRun.current++;
      setGame(g); setNames(nm); setPly(g.ply); setReview(null); setShowImport(false); setImportText(''); setVersion((v) => v + 1);
      if (!msg) setMsg(`Imported ${g.ply} moves.`);
    } catch (e) {
      setMsg('Could not read that. Paste a KIF, an SFEN, or USI moves.');
    }
  };

  const copy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(() => setMsg(`${label} copied to clipboard.`), () => setMsg(text));
  };

  // engine arrows / PV text
  const arrows: Arrow[] = [];
  const toArrow = (usi: string, color: Arrow['color']): Arrow => {
    const m = usiToMove(usi);
    return isDrop(m) ? { from: -1, to: moveTo(m), color, dropType: dropType(m) } : { from: moveFrom(m), to: moveTo(m), color };
  };
  if (engineOn && info?.pv[0]) arrows.push(toArrow(info.pv[0], 'blue'));
  const reviewPoint = review?.[ply];
  if (!engineOn && reviewPoint?.best && ply < game.ply && tags[ply] && tags[ply] !== 'best') arrows.push(toArrow(reviewPoint.best, 'green'));

  const pvText = useMemo(() => {
    if (!info) return [] as string[];
    const p = Position.fromSfen(sfen);
    const out: string[] = [];
    let prev: Move | null = lastMove;
    for (const u of info.pv.slice(0, 10)) {
      const m = parseLegalUsi(p, u);
      if (m === null) break;
      out.push(st.notation === 'japanese' ? moveToJapanese(p, m, prev) : moveToWestern(p, m));
      p.makeMove(m);
      prev = m;
    }
    return out;
  }, [info, sfen, st.notation, lastMove]);

  const evalNow = engineOn && info ? { cp: info.scoreSente, mate: info.mate } : reviewPoint ? { cp: reviewPoint.score, mate: reviewPoint.mate } : null;
  const frac = evalNow ? barFrac(evalNow.cp, evalNow.mate) : 0.5;

  const moveTagNote = ply > 0 && tags[ply - 1] && tags[ply - 1] !== 'best' && review?.[ply - 1]?.best
    ? (() => {
        const p = Position.fromSfen(sfens[ply - 1]);
        const m = parseLegalUsi(p, review[ply - 1]!.best!);
        return m === null ? null : `${tags[ply - 1]![0].toUpperCase() + tags[ply - 1]!.slice(1)}. Better was ${st.notation === 'japanese' ? moveToJapanese(p, m, null) : moveToWestern(p, m)}.`;
      })()
    : null;

  return (
    <div className="play-layout analysis">
      <div className="board-col">
        <div className="player-tag">{orientation === SENTE ? '☖ ' + names[1] : '☗ ' + names[0]}</div>
        <div className="board-with-bar">
          <div className="eval-bar" title={evalNow ? fmtScore(evalNow.cp, evalNow.mate) : ''}>
            <div className="eval-gote" style={{ height: `${(orientation === SENTE ? 1 - frac : frac) * 100}%` }} />
            {evalNow && <span className="eval-num">{fmtScore(evalNow.cp, evalNow.mate)}</span>}
          </div>
          <Board sfen={sfen} orientation={orientation} lastMove={lastMove} movable="both" onMove={onMove} arrows={arrows} />
        </div>
        <div className="player-tag">{orientation === SENTE ? '☗ ' + names[0] : '☖ ' + names[1]}</div>
        <div className="nav-row">
          <button className="btn" onClick={() => setPly(0)}>⏮</button>
          <button className="btn" onClick={() => setPly(Math.max(0, ply - 1))}>◀</button>
          <span className="muted small">{ply} / {game.ply}</span>
          <button className="btn" onClick={() => setPly(Math.min(game.ply, ply + 1))}>▶</button>
          <button className="btn" onClick={() => setPly(game.ply)}>⏭</button>
          <button className="btn" onClick={() => setOrientation((o) => (o ^ 1) as Color)}>⇅</button>
        </div>
      </div>
      <aside className="side-col">
        <div className="card engine-card">
          <div className="row between">
            <label className="toggle"><input type="checkbox" checked={engineOn} onChange={(e) => setEngineOn(e.target.checked)} /> Engine</label>
            {engineOn && info && <span className="muted small">depth {info.depth} · {Math.round(info.nodes / 1000)}k nodes</span>}
          </div>
          {engineOn && (info ? (
            <div className="pv"><b className="score">{fmtScore(info.scoreSente, info.mate)}</b> {pvText.map((t, i) => <span key={i} className="pv-move">{t}</span>)}</div>
          ) : <div className="muted small">Thinking…</div>)}
          {moveTagNote && <div className={`feedback ${tags[ply - 1] === 'inaccuracy' ? '' : 'bad'}`}>{moveTagNote}</div>}
        </div>
        {review && <EvalGraph review={review} ply={ply} onSelect={setPly} />}
        {review && (
          <div className="card review-summary">
            {reviewing !== null && <div className="muted small">Reviewing… {reviewing}/{sfens.length - 1}</div>}
            <table>
              <thead><tr><th></th><th>☗ {names[0]}</th><th>☖ {names[1]}</th></tr></thead>
              <tbody>
                <tr><td className="tag-best">Best moves</td><td>{summary[0].best}</td><td>{summary[1].best}</td></tr>
                <tr><td className="tag-inaccuracy">Inaccuracies ?!</td><td>{summary[0].inaccuracy}</td><td>{summary[1].inaccuracy}</td></tr>
                <tr><td className="tag-mistake">Mistakes ?</td><td>{summary[0].mistake}</td><td>{summary[1].mistake}</td></tr>
                <tr><td className="tag-blunder">Blunders ??</td><td>{summary[0].blunder}</td><td>{summary[1].blunder}</td></tr>
              </tbody>
            </table>
          </div>
        )}
        <MoveList records={game.records} startSfen={game.startSfen} current={ply} onSelect={setPly} tags={tags} />
        <div className="btn-grid">
          <button className="btn primary" onClick={runReview} disabled={reviewing !== null || game.ply === 0}>★ Game review</button>
          <button className="btn" onClick={() => setShowImport((s) => !s)}>⇪ Import</button>
          <button className="btn" onClick={() => copy(toKif(game, names[0], names[1]), 'KIF')}>⎘ Copy KIF</button>
          <button className="btn" onClick={() => copy(sfen, 'SFEN')}>⎘ Copy SFEN</button>
          <button className="btn" onClick={() => copy(`position sfen ${game.startSfen} moves ${game.usiMoves().join(' ')}`, 'USI')}>⎘ Copy USI</button>
          <button className="btn" onClick={() => navigate(`/play?start=1&vs=local`)}>☗ New board</button>
        </div>
        {msg && <div className="muted small" onClick={() => setMsg('')}>{msg}</div>}
        {showImport && (
          <div className="card">
            <h3>Import a game</h3>
            <p className="muted small">Paste a KIF record (81Dojo, Shogi Wars, Lishogi), an SFEN position, or USI moves.</p>
            <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={6} placeholder={'手合割：平手\n   1 ７六歩(77)\n   2 ３四歩(33)\n…'} />
            <button className="btn primary" onClick={doImport}>Load</button>
          </div>
        )}
        {pr.games.length > 0 && (
          <div className="card games-list">
            <h3>Your games</h3>
            {pr.games.slice(0, 30).map((g) => (
              <button key={g.id} className="game-row" onClick={() => navigate(`/analysis?game=${g.id}`)}>
                <span>{g.sente} vs {g.gote}</span>
                <span className="muted small">{new Date(g.date).toLocaleDateString()} · {g.moves.length} moves · {g.result}</span>
              </button>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}

function EvalGraph({ review, ply, onSelect }: { review: (ReviewPoint | null)[]; ply: number; onSelect: (p: number) => void }) {
  const W = 300, H = 80;
  const n = Math.max(2, review.length);
  const y = (p: ReviewPoint | null) => {
    if (!p) return H / 2;
    const f = barFrac(p.score, p.mate);
    return H - f * H;
  };
  const pts = review.map((p, i) => `${(i / (n - 1)) * W},${y(p)}`).join(' ');
  return (
    <div className="card eval-graph">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onClick={(e) => {
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        onSelect(Math.round(((e.clientX - r.left) / r.width) * (n - 1)));
      }}>
        <rect x="0" y="0" width={W} height={H} className="eg-bg" />
        <polygon points={`0,${H} ${pts} ${W},${H}`} className="eg-fill" />
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="eg-mid" />
        <line x1={(ply / (n - 1)) * W} x2={(ply / (n - 1)) * W} y1="0" y2={H} className="eg-cur" />
      </svg>
      <div className="muted small">Eval graph: white = Sente ahead. Click to jump.</div>
    </div>
  );
}
