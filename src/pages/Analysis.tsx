import { detectOpening } from '../learn/openings';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Board, type Arrow } from '../ui/Board';
import { MoveList, type MoveTag } from '../ui/MoveList';
import { Game } from '../shogi/game';
import { Position, Move, Color, SENTE, STARTPOS, isDrop, moveFrom, moveTo, dropType } from '../shogi/position';
import { usiToMove, parseLegalUsi, moveToWestern, moveToJapanese } from '../shogi/notation';
import { parseKif, toKif } from '../shogi/kif';
import { parseCsa } from '../shogi/csa';
import { getStrongEngine, type AnalysisEngine, type EngineLine } from '../ai/usi';
import { Engine as JsEngine } from '../ai/engine';
import { winPercent, classify, gameAccuracy, newCard, type Classification } from '../ai/review';
import { progress, settings, addCards, saveReview } from '../store';
import { playClack } from '../sound';
import { explainMistake } from '../ai/explain';
import { speakMove } from '../voice';
import { navigate } from '../router';
import { LishogiImport } from '../ui/LishogiImport';

interface ReviewPoint { score: number; mate: number | null; best: string | null }

export const fmtScore = (cp: number, mate: number | null) => {
  if (mate !== null) return `${mate > 0 ? '+' : '-'}M${Math.abs(mate)}`;
  return `${cp >= 0 ? '+' : ''}${(cp / 100).toFixed(2)}`;
};
const senteFrac = (cp: number, mate: number | null) => winPercent(cp, mate, 0) / 100;

function loadInitial(params: URLSearchParams): { game: Game; names?: [string, string]; userColor: Color | null; gameId?: string } {
  const id = params.get('game');
  if (id) {
    const g = progress.get().games.find((x) => x.id === id);
    if (g) return { game: Game.fromUsi(g.startSfen, g.moves, parseLegalUsi), names: [g.sente, g.gote], userColor: g.userColor, gameId: g.id };
  }
  const sfen = params.get('sfen') || STARTPOS;
  const usi = params.get('usi');
  const c = params.get('color');
  const userColor: Color | null = c === 'b' ? SENTE : c === 'w' ? 1 : null;
  const names: [string, string] | undefined = params.get('sente') || params.get('gote') ? [params.get('sente') || 'Sente', params.get('gote') || 'Gote'] : undefined;
  try {
    return { game: Game.fromUsi(sfen, usi ? usi.split(' ').filter(Boolean) : [], parseLegalUsi), userColor, names };
  } catch {
    return { game: new Game(), userColor: null };
  }
}

const LINE_COLORS: Arrow['color'][] = ['blue', 'green', 'pink'];

export function Analysis({ params }: { params: URLSearchParams }) {
  const st = settings.use();
  const pr = progress.use();
  const init = useMemo(() => loadInitial(params), [params]);
  const [game, setGame] = useState<Game>(init.game);
  const [names, setNames] = useState<[string, string]>(init.names ?? ['Sente', 'Gote']);
  const [ply, setPly] = useState(init.game.ply);
  const [version, setVersion] = useState(0);
  const [orientation, setOrientation] = useState<Color>(init.userColor ?? SENTE);
  const [engineOn, setEngineOn] = useState(false);
  const [multipv, setMultipv] = useState(2);
  const [lines, setLines] = useState<EngineLine[]>([]);
  const [eng, setEng] = useState<AnalysisEngine | null>(null);
  const [review, setReview] = useState<(ReviewPoint | null)[] | null>(null);
  const [reviewing, setReviewing] = useState<number | null>(null);
  const [mateInfo, setMateInfo] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [msg, setMsg] = useState('');
  const reviewRun = useRef(0);
  const dfpnWorker = useMemo(() => new JsEngine(), []);

  useEffect(() => {
    getStrongEngine().then(setEng);
    return () => { reviewRun.current++; dfpnWorker.stop(); getStrongEngine().then((e) => e.stop()); };
  }, [dfpnWorker]);

  const sfens = useMemo(() => {
    const p = Position.fromSfen(game.startSfen);
    const out = [p.toSfen()];
    for (const r of game.records) { p.makeMove(r.move); out.push(p.toSfen()); }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, version]);
  const sfen = sfens[Math.min(ply, sfens.length - 1)];
  const lastMove = ply > 0 ? game.records[ply - 1].move : null;
  const startSide = useMemo(() => Position.fromSfen(game.startSfen).side, [game]);

  // live engine (or, in threat mode, the opponent's best move if they could move twice)
  const [threatOn, setThreatOn] = useState(false);
  const [threat, setThreat] = useState<EngineLine | null>(null);
  const threatSfen = useMemo(() => {
    const p = Position.fromSfen(sfen);
    if (p.inCheck()) return null;
    const parts = sfen.split(' ');
    parts[1] = parts[1] === 'b' ? 'w' : 'b';
    return parts.join(' ');
  }, [sfen]);
  useEffect(() => {
    setLines([]);
    setThreat(null);
    setMateInfo(null);
    if (!engineOn || !eng || reviewing !== null) return;
    let live = true;
    if (threatOn) {
      if (!threatSfen) return;
      eng.analyze(threatSfen, { infinite: true, multipv: 1 }, (ls) => { if (live) setThreat(ls[0] ?? null); });
    } else eng.analyze(sfen, { infinite: true, multipv }, (ls) => { if (live) setLines(ls); });
    return () => { live = false; eng.stop(); };
  }, [sfen, engineOn, eng, multipv, reviewing, threatOn, threatSfen]);

  useEffect(() => {
    if (params.get('review') && eng) runReview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eng]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT') return;
      if (e.key === 'ArrowLeft') setPly((p) => Math.max(0, p - 1));
      else if (e.key === 'ArrowRight') setPly((p) => Math.min(game.ply, p + 1));
      else if (e.key === 'Home' || e.key === 'ArrowUp') setPly(0);
      else if (e.key === 'End' || e.key === 'ArrowDown') setPly(game.ply);
      else if (e.key === 'f') setOrientation((o) => (o ^ 1) as Color);
      else if (e.key === 'e') setEngineOn((x) => !x);
      else if (e.key === 't') { setThreatOn((x) => !x); setEngineOn(true); }
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, version]);

  const onMove = (m: Move) => {
    const cap = !isDrop(m) && Position.fromSfen(sfen).board[moveTo(m)] !== 0;
    if (ply < game.ply && game.records[ply].move === m) { setPly(ply + 1); playClack(cap ? 'capture' : 'move'); return; }
    while (game.ply > ply) game.undo();
    game.play(m);
    playClack(cap ? 'capture' : 'move');
    speakMove(game.records[game.ply - 1].japanese, (game.turn ^ 1) as 0 | 1);
    setReview(null);
    setVersion((v) => v + 1);
    setPly(ply + 1);
  };

  const runReview = async () => {
    const e = eng ?? (await getStrongEngine());
    const run = ++reviewRun.current;
    e.stop();
    const points: (ReviewPoint | null)[] = Array(sfens.length).fill(null);
    setReview(points.slice());
    for (let i = 0; i < sfens.length; i++) {
      if (reviewRun.current !== run) return;
      setReviewing(i);
      const p = Position.fromSfen(sfens[i]);
      if (!p.hasLegalMove()) {
        points[i] = { score: p.side === SENTE ? -30000 : 30000, mate: p.side === SENTE ? -1 : 1, best: null };
      } else {
        const r = await e.analyze(sfens[i], e.strong ? { nodes: 250_000 } : { movetime: 450 });
        const l = r.lines[0];
        points[i] = { score: l?.scoreSente ?? 0, mate: l?.mate ?? null, best: r.bestUsi ?? l?.pv[0] ?? null };
      }
      setReview(points.slice());
    }
    if (reviewRun.current === run) setReviewing(null);
  };

  /** Per-move classification and win% drop, from the mover's point of view. */
  const analysis = useMemo(() => {
    const tags: MoveTag[] = [];
    const cls: (Classification | undefined)[] = [];
    const drops: number[][] = [[], []];
    if (!review) return { tags, cls, drops };
    game.records.forEach((r, i) => {
      const a = review[i], b = review[i + 1];
      if (!a || !b) { tags.push(undefined); cls.push(undefined); return; }
      const mover = ((startSide + i) % 2) as 0 | 1;
      const drop = winPercent(a.score, a.mate, mover) - winPercent(b.score, b.mate, mover);
      const c = classify(drop, a.best === r.usi);
      drops[mover].push(Math.max(0, drop));
      cls.push(c);
      tags.push(c === 'good' ? undefined : c);
    });
    return { tags, cls, drops };
  }, [review, game, version, startSide]);

  const summary = useMemo(() => {
    const out = [0, 1].map(() => ({ best: 0, inaccuracy: 0, mistake: 0, blunder: 0 }));
    analysis.cls.forEach((c, i) => { if (c && c !== 'good') out[(startSide + i) % 2][c]++; });
    return out;
  }, [analysis, startSide]);

  // remember a summary of reviews of the user's own games, for the insights on the home page
  const reviewDoneNow = review !== null && reviewing === null && review.every((x) => x !== null);
  useEffect(() => {
    if (!reviewDoneNow || init.userColor === null || game.ply < 10) return;
    const me: 0 | 1 = init.userColor;
    const phase = { opening: 0, middle: 0, end: 0 };
    let inaccuracies = 0, mistakes = 0, blunders = 0;
    analysis.cls.forEach((c, i) => {
      if ((startSide + i) % 2 !== me || !c) return;
      if (c === 'inaccuracy') inaccuracies++;
      if (c === 'mistake') mistakes++;
      if (c === 'blunder') blunders++;
      if (c === 'mistake' || c === 'blunder') phase[i < 30 ? 'opening' : i < 80 ? 'middle' : 'end']++;
    });
    saveReview({
      id: init.gameId ?? `${game.startSfen}|${game.usiMoves().join(' ')}`.slice(0, 400),
      date: Date.now(), color: me, accuracy: Math.round((gameAccuracy(analysis.drops[me]) ?? 0) * 10) / 10, plies: game.ply,
      inaccuracies, mistakes, blunders, phase,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewDoneNow]);

  const trainSide = (side: Color) => {
    if (!review) return;
    const cards = game.records.flatMap((r, i) => {
      const c = analysis.cls[i];
      if ((startSide + i) % 2 !== side || (c !== 'mistake' && c !== 'blunder')) return [];
      const a = review[i];
      if (!a?.best) return [];
      return [newCard({
        id: `${sfens[i]}|${r.usi}`, sfen: sfens[i], played: r.usi, best: a.best,
        bestScore: side === SENTE ? a.score : -a.score, side: side as 0 | 1, gameId: init.gameId,
      })];
    });
    const n = addCards(cards);
    setMsg(n ? `Added ${n} position${n > 1 ? 's' : ''} to your Mistake Trainer (Puzzles → My mistakes).` : 'No new mistakes to add.');
  };

  const findMate = async () => {
    setMateInfo('Searching for a forced mate…');
    const r = await dfpnWorker.dfpn(sfen, 600_000);
    if (r.status === 'mate') {
      const p = Position.fromSfen(sfen);
      const labels: string[] = [];
      let prev: Move | null = lastMove;
      for (const u of r.line) {
        const m = parseLegalUsi(p, u);
        if (m === null) break;
        labels.push(st.notation === 'japanese' ? moveToJapanese(p, m, prev) : moveToWestern(p, m));
        p.makeMove(m); prev = m;
      }
      setMateInfo(`${r.line.length}-move mate: ${labels.join('  ')}`);
    } else if (r.status === 'nomate') setMateInfo('No forced mate (checking every move) from here.');
    else setMateInfo(`Gave up after ${Math.round(r.nodes / 1000)}k nodes: too complex to prove.`);
  };

  const doImport = (text?: string) => {
    const t = (text ?? importText).trim();
    if (!t) return;
    try {
      let g: Game;
      let nm: [string, string] = ['Sente', 'Gote'];
      let note = '';
      if (/^(V2|PI|P[1-9+-]|N[+-]|[+-]\d{4}[A-Z]{2})/m.test(t) && !/手合割|[１-９][一-九]/.test(t)) {
        const c = parseCsa(t);
        g = new Game(c.startSfen);
        c.moves.forEach((m) => g.play(m));
        nm = [c.sente ?? 'Sente', c.gote ?? 'Gote'];
      } else if (/手|[１-９][一-九]/.test(t)) {
        const k = parseKif(t);
        g = new Game(k.startSfen);
        k.moves.forEach((m) => g.play(m));
        nm = [k.sente ?? 'Sente', k.gote ?? 'Gote'];
        if (!k.moves.length) throw new Error('No moves found in KIF');
      } else {
        let s = t.replace(/^position\s+/, '');
        let start = STARTPOS;
        if (s.startsWith('startpos')) s = s.slice(8).trim();
        else if (s.startsWith('sfen ') || /^[1-9lnsgkrbpLNSGKRBP+/]+ [bw] /.test(s)) {
          const parts = s.replace(/^sfen\s+/, '').split(/\s+/);
          start = parts.slice(0, 4).join(' ');
          s = parts.slice(4).join(' ');
        }
        const moves = s.replace(/^moves\s*/, '').split(/\s+/).filter(Boolean);
        g = Game.fromUsi(start, moves, parseLegalUsi);
        if (g.ply !== moves.length) note = ` (stopped at an illegal move after ${g.ply} of ${moves.length})`;
      }
      reviewRun.current++;
      setGame(g); setNames(nm); setPly(g.ply); setReview(null); setReviewing(null); setShowImport(false); setImportText(''); setVersion((v) => v + 1);
      setMsg(`Imported ${g.ply} moves${note}.`);
    } catch {
      setMsg('Could not read that. Paste a KIF, CSA, SFEN, or USI moves.');
    }
  };

  const loadFile = async (f: File) => {
    const buf = await f.arrayBuffer();
    let text: string;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch { text = new TextDecoder('shift_jis').decode(buf); } // most .kif files are Shift_JIS
    doImport(text);
  };
  useEffect(() => {
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      const f = e.dataTransfer?.files?.[0];
      if (!f) return;
      e.preventDefault();
      void loadFile(f);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragover', over); window.removeEventListener('drop', drop); };
  });

  const copy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(() => setMsg(`${label} copied to clipboard.`), () => setMsg(text));
  };
  const shareUrl = () => {
    const base = window.location.href.split('#')[0];
    return `${base}#/analysis?sfen=${encodeURIComponent(game.startSfen)}&usi=${encodeURIComponent(game.usiMoves().join(' '))}`;
  };

  const toArrow = (usi: string, color: Arrow['color']): Arrow => {
    const m = usiToMove(usi);
    return isDrop(m) ? { from: -1, to: moveTo(m), color, dropType: dropType(m) } : { from: moveFrom(m), to: moveTo(m), color };
  };
  const arrows: Arrow[] = [];
  if (engineOn && threatOn && threat?.pv[0]) arrows.push(toArrow(threat.pv[0], 'red'));
  if (engineOn) lines.slice(0, 3).forEach((l, i) => { if (l.pv[0]) arrows.unshift(toArrow(l.pv[0], LINE_COLORS[i])); });
  const reviewPoint = review?.[ply];
  const nextCls = analysis.cls[ply];
  if (!engineOn && reviewPoint?.best && ply < game.ply && nextCls && nextCls !== 'best' && nextCls !== 'good') arrows.push(toArrow(reviewPoint.best, 'green'));

  const fmtLine = (l: EngineLine, base = sfen) => {
    const p = Position.fromSfen(base);
    const out: { label: string; move: Move }[] = [];
    let prev: Move | null = lastMove;
    for (const u of l.pv.slice(0, 12)) {
      const m = parseLegalUsi(p, u);
      if (m === null) break;
      out.push({ label: st.notation === 'japanese' ? moveToJapanese(p, m, prev) : moveToWestern(p, m), move: m });
      p.makeMove(m); prev = m;
    }
    return out;
  };

  const top = lines[0];
  const evalNow = engineOn && top ? { cp: top.scoreSente, mate: top.mate } : reviewPoint ? { cp: reviewPoint.score, mate: reviewPoint.mate } : null;
  const frac = evalNow ? senteFrac(evalNow.cp, evalNow.mate) : 0.5;

  const prevCls = ply > 0 ? analysis.cls[ply - 1] : undefined;
  const moveNote = prevCls && review?.[ply - 1]?.best && prevCls !== 'good'
    ? (() => {
        if (prevCls === 'best') return { cls: 'good', text: 'Best move! The engine agrees.' };
        const a = review[ply - 1]!, b = review[ply];
        const label = { inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder' }[prevCls];
        const why = explainMistake({
          before: sfens[ply - 1], played: game.records[ply - 1].usi, best: a.best, reply: b?.best ?? null,
          bestMate: a.mate, replyMate: b?.mate ?? null,
          fmt: (p, m) => (st.notation === 'japanese' ? moveToJapanese(p, m, null) : moveToWestern(p, m)),
        });
        return { cls: prevCls === 'inaccuracy' ? '' : 'bad', text: `${label}. ${why.join(' ')}` };
      })()
    : null;

  const acc = [gameAccuracy(analysis.drops[0]), gameAccuracy(analysis.drops[1])];
  const reviewDone = review && reviewing === null;

  const opening = game.startSfen === STARTPOS ? detectOpening(game.usiMoves()) : null;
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
          <button className="btn" onClick={() => setPly(0)} title="Start (↑)">⏮</button>
          <button className="btn" onClick={() => setPly(Math.max(0, ply - 1))} title="Back (←)">◀</button>
          <span className="muted small">{ply} / {game.ply}</span>
          <button className="btn" onClick={() => setPly(Math.min(game.ply, ply + 1))} title="Forward (→)">▶</button>
          <button className="btn" onClick={() => setPly(game.ply)} title="End (↓)">⏭</button>
          <button className="btn" onClick={() => setOrientation((o) => (o ^ 1) as Color)} title="Flip (f)">⇅</button>
        </div>
        <div className="muted small shortcuts desktop-only">Keys: ← → moves · ↑ ↓ start/end · <kbd>f</kbd> flip · <kbd>e</kbd> engine · <kbd>t</kbd> threat</div>
      </div>
      <aside className="side-col">
        {opening && (
          <a className="opening-pill" href={`#/openings?id=${opening.opening.id}`} title="Practise this opening">
            📖 {opening.opening.name} <span className="jp">{opening.opening.jp}</span>
            {opening.depth < game.ply && opening.depth < opening.opening.moves.length && <small className="muted"> · left book at move {opening.depth + 1}</small>}
          </a>
        )}
        <div className="card engine-card">
          <div className="row between">
            <label className="toggle"><input type="checkbox" checked={engineOn} onChange={(e) => setEngineOn(e.target.checked)} /> Engine</label>
            <div className="seg mini">
              {[1, 2, 3].map((n) => <button key={n} className={multipv === n ? 'on' : ''} onClick={() => setMultipv(n)} title="Number of lines">{n}</button>)}
            </div>
          </div>
          <div className="engine-name">
            <span className={`dot ${eng?.strong ? 'strong' : ''}`} />{eng ? eng.name : 'Loading engine…'}
            {engineOn && top && <span className="muted small"> · depth {top.depth}{top.nps ? ` · ${(top.nps / 1000).toFixed(0)}k nps` : ''}</span>}
          </div>
          <label className="toggle small"><input type="checkbox" checked={threatOn} onChange={(e) => { setThreatOn(e.target.checked); if (e.target.checked) setEngineOn(true); }} /> Show threat <span className="muted">(t): what the opponent wants to play</span></label>
          {engineOn && threatOn && (!threatSfen ? <div className="muted small">In check: the threat is already on the board.</div> : threat ? (
            <div className="pv threat">
              <b className="score">Threat</b>
              {fmtLine(threat, threatSfen).slice(0, 6).map((x, i) => <span key={i} className={`pv-move ${i === 0 ? 'first' : ''}`}>{x.label}</span>)}
              {threat.mate !== null && Math.sign(threat.mate) === (Position.fromSfen(threatSfen).side === SENTE ? 1 : -1) && <span className="bad-text small"> mate in {Math.abs(threat.mate)}!</span>}
            </div>
          ) : <div className="muted small">Looking for threats…</div>)}
          {engineOn && !threatOn && (lines.length ? lines.map((l) => (
            <div key={l.multipv} className="pv">
              <b className="score">{fmtScore(l.scoreSente, l.mate)}</b>
              {fmtLine(l).map((x, i) => (
                <span key={i} className={`pv-move ${i === 0 ? 'first' : ''}`} onClick={i === 0 ? () => onMove(x.move) : undefined}>{x.label}</span>
              ))}
            </div>
          )) : <div className="muted small">Thinking…</div>)}
          {moveNote && <div className={`feedback ${moveNote.cls}`}>{moveNote.text}</div>}
          {mateInfo && <div className="feedback">{mateInfo}</div>}
        </div>
        {review && <EvalGraph review={review} ply={ply} onSelect={setPly} tags={analysis.tags} />}
        {review && (
          <div className="card review-summary">
            {reviewing !== null && (
              <div className="review-progress"><div className="progress-bar"><div style={{ width: `${(reviewing / Math.max(1, sfens.length - 1)) * 100}%` }} /></div><span className="muted small">Reviewing {reviewing}/{sfens.length - 1}</span></div>
            )}
            <table>
              <thead><tr><th></th><th>☗ {names[0]}</th><th>☖ {names[1]}</th></tr></thead>
              <tbody>
                <tr className="acc-row"><td>Accuracy</td><td>{acc[0] ?? '–'}{acc[0] !== null && '%'}</td><td>{acc[1] ?? '–'}{acc[1] !== null && '%'}</td></tr>
                <tr><td className="tag-best">Best</td><td>{summary[0].best}</td><td>{summary[1].best}</td></tr>
                <tr><td className="tag-inaccuracy">Inaccuracies ?!</td><td>{summary[0].inaccuracy}</td><td>{summary[1].inaccuracy}</td></tr>
                <tr><td className="tag-mistake">Mistakes ?</td><td>{summary[0].mistake}</td><td>{summary[1].mistake}</td></tr>
                <tr><td className="tag-blunder">Blunders ??</td><td>{summary[0].blunder}</td><td>{summary[1].blunder}</td></tr>
              </tbody>
            </table>
            {reviewDone && (
              <div className="row">
                {init.userColor !== null
                  ? <button className="btn primary small" onClick={() => trainSide(init.userColor!)}>＋ Train my mistakes</button>
                  : (<><button className="btn small" onClick={() => trainSide(SENTE)}>＋ Train ☗ mistakes</button><button className="btn small" onClick={() => trainSide(1)}>＋ Train ☖ mistakes</button></>)}
              </div>
            )}
          </div>
        )}
        <MoveList records={game.records} startSfen={game.startSfen} current={ply} onSelect={setPly} tags={analysis.tags} />
        <div className="btn-grid">
          <button className="btn primary" onClick={runReview} disabled={reviewing !== null || game.ply === 0}>★ Game review</button>
          <button className="btn" onClick={findMate}>☠ Find mate</button>
          <button className="btn" onClick={() => navigate(`/editor?sfen=${encodeURIComponent(sfen)}`)}>✎ Edit position</button>
          <button className="btn" onClick={() => setShowImport((s) => !s)}>⇪ Import</button>
          <button className="btn" onClick={() => copy(toKif(game, names[0], names[1]), 'KIF')}>⎘ KIF</button>
          <button className="btn" onClick={() => copy(shareUrl(), 'Link')}>🔗 Share</button>
          <button className="btn" onClick={() => copy(sfen, 'SFEN')}>⎘ SFEN</button>
          <button className="btn" onClick={() => copy(`position sfen ${game.startSfen} moves ${game.usiMoves().join(' ')}`, 'USI')}>⎘ USI</button>
          <button className="btn" onClick={() => navigate(`/play?start=1&vs=cpu&level=5&sfen=${encodeURIComponent(sfen)}&color=${Position.fromSfen(sfen).side === SENTE ? 'b' : 'w'}`)}>☗ Play from here</button>
        </div>
        {msg && <div className="muted small toast" onClick={() => setMsg('')}>{msg}</div>}
        {showImport && (
          <div className="card">
            <h3>Your Lishogi games</h3>
            <p className="muted small">Fetch your recent public games and get a full engine review.</p>
            <LishogiImport />
          </div>
        )}
        {showImport && (
          <div className="card">
            <h3>Import a game</h3>
            <p className="muted small">Paste a KIF or CSA record (81Dojo, Shogi Wars, Lishogi, Floodgate), an SFEN position, or USI moves. You can also drop a .kif/.csa file anywhere on this page.</p>
            <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={6} placeholder={'手合割：平手\n   1 ７六歩(77)\n   2 ３四歩(33)\n…'} />
            <div className="row">
              <button className="btn primary" onClick={() => doImport()}>Load</button>
              <label className="btn">📂 Open file<input type="file" accept=".kif,.kifu,.csa,.txt,.ki2" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadFile(f); }} /></label>
            </div>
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

function EvalGraph({ review, ply, onSelect, tags }: { review: (ReviewPoint | null)[]; ply: number; onSelect: (p: number) => void; tags: MoveTag[] }) {
  const W = 300, H = 80;
  const n = Math.max(2, review.length);
  const y = (p: ReviewPoint | null) => (p ? H - senteFrac(p.score, p.mate) * H : H / 2);
  const x = (i: number) => (i / (n - 1)) * W;
  const pts = review.map((p, i) => `${x(i)},${y(p)}`).join(' ');
  return (
    <div className="card eval-graph">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onClick={(e) => {
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        onSelect(Math.round(((e.clientX - r.left) / r.width) * (n - 1)));
      }}>
        <rect x="0" y="0" width={W} height={H} className="eg-bg" />
        <polygon points={`0,${H} ${pts} ${W},${H}`} className="eg-fill" />
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="eg-mid" />
        {tags.map((t, i) => (t === 'blunder' || t === 'mistake') && review[i + 1]
          ? <circle key={i} cx={x(i + 1)} cy={y(review[i + 1])} r={2.6} className={`eg-dot ${t}`} /> : null)}
        <line x1={x(ply)} x2={x(ply)} y1="0" y2={H} className="eg-cur" />
      </svg>
      <div className="muted small">Win chance graph: light = Sente ahead. Dots mark mistakes and blunders. Click to jump.</div>
    </div>
  );
}
