import { useEffect, useMemo, useRef, useState } from 'react';
import puzzlesData from '../data/puzzles.json';
import { Board } from '../ui/Board';
import { Position, Move } from '../shogi/position';
import { moveToWestern } from '../shogi/notation';
import { TsumeSolver } from '../shogi/tsume';
import { progress, settings, bumpDaily, today, dayStreak, dailyShareText, dailyNumber } from '../store';
import { playClack } from '../sound';
import { moveToJapanese } from '../shogi/notation';
import { PuzzleRush } from './PuzzleRush';
import { MistakeTrainer } from './MistakeTrainer';
import { HisshiMode } from './HisshiMode';
import { TacticsMode } from './TacticsMode';

export interface Puzzle { id: string; sfen: string; mateIn: number; solution: string; rating: number; tags: string[] }
export const PUZZLES = puzzlesData as Puzzle[];

export function dailyPuzzle(): Puzzle {
  const d = new Date();
  const seed = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
  const pool = PUZZLES.filter((p) => p.mateIn === 3);
  const list = pool.length ? pool : PUZZLES;
  return list[seed % list.length];
}

function pickPuzzle(rating: number, solved: Record<string, boolean>, filter: number, exclude?: string, theme = ''): Puzzle {
  let pool = PUZZLES.filter((p) => (filter === 0 || p.mateIn === filter) && (!theme || p.tags.includes(theme)) && p.id !== exclude);
  if (!pool.length) pool = PUZZLES.filter((p) => p.id !== exclude);
  const unsolved = pool.filter((p) => !(p.id in solved));
  if (unsolved.length) pool = unsolved;
  pool = pool.slice().sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating)).slice(0, 8);
  return pool[Math.floor(Math.random() * pool.length)];
}

const K_FACTOR = 28;
const expected = (r: number, p: number) => 1 / (1 + Math.pow(10, (p - r) / 400));

type State = 'play' | 'reply' | 'solved' | 'failed';

export function TsumeMode() {
  const pr = progress.use();
  const st = settings.use();
  const [filter, setFilter] = useState(0);
  const [theme, setTheme] = useState('');
  const [puzzle, setPuzzle] = useState<Puzzle>(() => {
    const q = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
    if (q.get('daily')) return dailyPuzzle();
    const id = q.get('id');
    return PUZZLES.find((p) => p.id === id) ?? pickPuzzle(progress.get().puzzleRating, progress.get().puzzlesSolved, 0);
  });
  const [sfen, setSfen] = useState(puzzle.sfen);
  const [last, setLast] = useState<Move | null>(null);
  const [left, setLeft] = useState(puzzle.mateIn);
  const [state, setState] = useState<State>('play');
  const [line, setLine] = useState<string[]>([]);
  const [delta, setDelta] = useState<number | null>(null);
  const rated = useRef(false);
  const isDaily = useMemo(() => puzzle.id === dailyPuzzle().id, [puzzle]);
  const attempt = useRef<string>('');
  const recorded = useRef(false);
  /** Record one finished attempt at today's daily puzzle. */
  const recordDaily = (solved: boolean) => {
    if (!isDaily || recorded.current) return;
    recorded.current = true;
    const t = today();
    progress.set((p) => {
      const prev = p.dailyLog?.[t];
      if (prev?.solved) return {};
      const r = { id: puzzle.id, solved, tries: (prev?.tries ?? 0) + 1, marks: [...(prev?.marks ?? []), attempt.current || '⬛'] };
      return { dailyLog: { ...p.dailyLog, [t]: r } };
    });
  };
  const solver = useMemo(() => new TsumeSolver(), [puzzle]);

  useEffect(() => {
    setSfen(puzzle.sfen); setLast(null); setLeft(puzzle.mateIn); setState('play'); setLine([]); setDelta(null);
    rated.current = false; attempt.current = ''; recorded.current = false;
  }, [puzzle]);

  const rate = (win: boolean) => {
    if (rated.current) return;
    rated.current = true;
    bumpDaily('tsume');
    const r = progress.get().puzzleRating;
    const d = Math.round(K_FACTOR * ((win ? 1 : 0) - expected(r, puzzle.rating)));
    setDelta(d);
    progress.set((p) => {
      const streak = win ? p.puzzleStreak + 1 : 0;
      return {
        puzzleRating: Math.max(100, p.puzzleRating + d),
        puzzlesSolved: { ...p.puzzlesSolved, [puzzle.id]: win },
        puzzleStreak: streak,
        bestStreak: Math.max(p.bestStreak, streak),
        xp: p.xp + (win ? 5 : 1),
      };
    });
  };

  const fmt = (pos: Position, m: Move, prev: Move | null) => (st.notation === 'japanese' ? moveToJapanese(pos, m, prev) : moveToWestern(pos, m));

  const onMove = (m: Move) => {
    const pos = Position.fromSfen(sfen);
    let ok = false;
    try { ok = solver.winningMoves(pos, left).includes(m); } catch { ok = false; }
    const label = fmt(pos, m, last);
    pos.makeMove(m);
    setSfen(pos.toSfen());
    setLast(m);
    setLine((l) => [...l, label]);
    attempt.current += ok ? '🟩' : '🟥';
    if (!ok) {
      playClack('bad');
      setState('failed');
      rate(false);
      recordDaily(false);
      return;
    }
    if (pos.isCheckmate()) {
      playClack('good');
      setState('solved');
      rate(true);
      recordDaily(true);
      return;
    }
    playClack('check');
    setState('reply');
    setTimeout(() => {
      const reply = solver.bestDefense(pos, left - 1);
      if (reply !== null) {
        const rl = fmt(pos, reply, m);
        pos.makeMove(reply);
        setLine((l) => [...l, rl]);
      }
      setSfen(pos.toSfen());
      setLast(reply);
      setLeft(left - 1);
      setState('play');
      playClack('move');
    }, 450);
  };

  const retry = () => { setSfen(puzzle.sfen); setLast(null); setLeft(puzzle.mateIn); setState('play'); setLine([]); attempt.current = ''; recorded.current = false; };

  const showSolution = () => {
    if (!recorded.current) { attempt.current += '⬛'; recordDaily(false); }
    const pos = Position.fromSfen(puzzle.sfen);
    const labels: string[] = [];
    const frames: { sfen: string; last: Move | null }[] = [];
    let n = puzzle.mateIn;
    let prev: Move | null = null;
    while (n > 0) {
      const wins = solver.winningMoves(pos, n);
      if (!wins.length) break;
      labels.push(fmt(pos, wins[0], prev));
      pos.makeMove(wins[0]);
      prev = wins[0];
      frames.push({ sfen: pos.toSfen(), last: wins[0] });
      if (pos.isCheckmate()) break;
      const d = solver.bestDefense(pos, n - 1);
      if (d === null) break;
      labels.push(fmt(pos, d, prev));
      pos.makeMove(d);
      prev = d;
      frames.push({ sfen: pos.toSfen(), last: d });
      n--;
    }
    setSfen(puzzle.sfen); setLast(null); setLine([]);
    setState('failed');
    frames.forEach((f, i) => setTimeout(() => { setSfen(f.sfen); setLast(f.last); setLine(labels.slice(0, i + 1)); playClack('move'); }, 600 * (i + 1)));
  };

  const next = () => setPuzzle(pickPuzzle(progress.get().puzzleRating, progress.get().puzzlesSolved, filter, puzzle.id, theme));
  const solvedCount = Object.values(pr.puzzlesSolved).filter(Boolean).length;

  return (
    <div className="play-layout">
      <div className="board-col">
        <Board sfen={sfen} lastMove={last} movable={state === 'play' ? 0 : 'none'} onMove={onMove} />
      </div>
      <aside className="side-col">
        <div className="card">
          <div className="puzzle-stats">
            <div><small>Rating</small><b>{pr.puzzleRating}</b>{delta !== null && <span className={delta >= 0 ? 'up' : 'down'}>{delta >= 0 ? '+' : ''}{delta}</span>}</div>
            <div><small>Streak</small><b>{pr.puzzleStreak}🔥</b></div>
            <div><small>Solved</small><b>{solvedCount}</b></div>
          </div>
        </div>
        <div className="card">
          <h2 className="puzzle-title">{isDaily && <span className="daily-tag">Daily #{dailyNumber()}</span>}Mate in {puzzle.mateIn}</h2>
          <p className="muted small">Puzzle {puzzle.id} · rated {puzzle.rating}{state !== 'play' && state !== 'reply' && puzzle.tags.length ? ' · ' + puzzle.tags.join(', ') : ''}</p>
          <p>You are Sente (☗). Every move must be a <b>check</b>. Gote holds all the leftover pieces in hand and will block with drops.</p>
          {line.length > 0 && <div className="line">{line.map((l, i) => <span key={i} className={i % 2 ? 'def' : 'att'}>{l}</span>)}</div>}
          {state === 'play' && puzzle.mateIn > 1 && <p className="muted small">Your moves left: {left}</p>}
          {state === 'solved' && <div className="feedback good">Solved! 🎉</div>}
          {state === 'failed' && <div className="feedback bad">Not a forced mate. Gote escapes.</div>}
          {isDaily && (state === 'solved' || state === 'failed') && <DailyShare mateIn={puzzle.mateIn} />}
          <div className="row">
            {(state === 'solved' || state === 'failed') && <button className="btn primary" onClick={next}>Next puzzle →</button>}
            {state === 'failed' && <button className="btn" onClick={retry}>Retry</button>}
            {state !== 'solved' && <button className="btn" onClick={showSolution}>Show solution</button>}
            {state === 'play' && <button className="btn" onClick={() => { rate(false); next(); }}>Skip</button>}
          </div>
        </div>
        <div className="card">
          <h3>Mate length</h3>
          <div className="seg">
            {[0, 1, 3, 5].map((f) => (
              <button key={f} className={filter === f ? 'on' : ''} onClick={() => { setFilter(f); setPuzzle(pickPuzzle(pr.puzzleRating, pr.puzzlesSolved, f, undefined, theme)); }}>
                {f === 0 ? 'Mixed' : `${f}-move`}
              </button>
            ))}
          </div>
          <h3>Theme</h3>
          <div className="seg">
            {([['', 'Any'], ['sacrifice', 'Sacrifice'], ['drop', 'Drop'], ['promotion', 'Promotion']] as const).map(([t, label]) => (
              <button key={t} className={theme === t ? 'on' : ''} onClick={() => { setTheme(t); setPuzzle(pickPuzzle(pr.puzzleRating, pr.puzzlesSolved, filter, undefined, t)); }}>{label}</button>
            ))}
          </div>
          <p className="muted small">{PUZZLES.length} puzzles, every one computer-verified to have a single correct first move.</p>
        </div>
      </aside>
    </div>
  );
}

/** Wordle-style share card for today's daily puzzle. */
function DailyShare({ mateIn }: { mateIn: number }) {
  const pr = progress.use();
  const [copied, setCopied] = useState(false);
  const r = pr.dailyLog?.[today()];
  if (!r) return null;
  const streak = dayStreak(Object.entries(pr.dailyLog).filter(([, v]) => v.solved).map(([d]) => d).sort());
  const url = `${location.origin}${location.pathname}#/puzzles?daily=1`;
  const text = dailyShareText(r, mateIn, streak, url);
  const share = async () => {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      setCopied(true); setTimeout(() => setCopied(false), 1800);
    } catch { /* cancelled */ }
  };
  return (
    <div className="daily-share">
      <pre>{r.marks.join('\n')}</pre>
      <div>
        <b>{r.solved ? (r.tries === 1 ? 'Solved first try!' : `Solved in ${r.tries} tries`) : 'Not solved yet'}</b>
        {streak > 0 && <small className="muted">🔥 {streak}-day daily streak</small>}
        <button className="btn primary small" onClick={share}>{copied ? 'Copied ✓' : 'Share result'}</button>
      </div>
    </div>
  );
}

type Mode = 'tsume' | 'tactics' | 'hisshi' | 'rush' | 'mistakes';

export function Puzzles() {
  const pr = progress.use();
  const [mode, setMode] = useState<Mode>(() => (new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('mode') as Mode) || 'tsume');
  const due = pr.deck.filter((c) => c.due <= Date.now()).length;
  return (
    <div>
      <div className="mode-tabs">
        <button className={mode === 'tsume' ? 'on' : ''} onClick={() => setMode('tsume')}>✦ Tsume</button>
        <button className={mode === 'tactics' ? 'on' : ''} onClick={() => setMode('tactics')}>🎯 Best move</button>
        <button className={mode === 'hisshi' ? 'on' : ''} onClick={() => setMode('hisshi')}>必 Hisshi</button>
        <button className={mode === 'rush' ? 'on' : ''} onClick={() => setMode('rush')}>⚡ Puzzle Rush</button>
        <button className={mode === 'mistakes' ? 'on' : ''} onClick={() => setMode('mistakes')}>↻ My mistakes{due > 0 && <span className="badge">{due}</span>}</button>
      </div>
      {mode === 'tsume' && <TsumeMode />}
      {mode === 'tactics' && <TacticsMode />}
      {mode === 'hisshi' && <HisshiMode />}
      {mode === 'rush' && <PuzzleRush />}
      {mode === 'mistakes' && <MistakeTrainer />}
    </div>
  );
}
