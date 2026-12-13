import { useEffect, useRef, useState } from 'react';
import { PUZZLES, type Puzzle } from './Puzzles';
import { TsumeBoard } from '../ui/TsumeBoard';
import { progress, bumpDaily } from '../store';
import { playClack } from '../sound';

const DURATION = 180;

function pick(rating: number, used: Set<string>): Puzzle {
  const pool = PUZZLES.filter((p) => !used.has(p.id) && p.mateIn <= 3);
  const near = pool.sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating)).slice(0, 6);
  return near[Math.floor(Math.random() * near.length)] ?? PUZZLES[0];
}

export function PuzzleRush() {
  const pr = progress.use();
  const [phase, setPhase] = useState<'ready' | 'running' | 'over'>('ready');
  const [time, setTime] = useState(DURATION);
  const [score, setScore] = useState(0);
  const [strikes, setStrikes] = useState(0);
  const [history, setHistory] = useState<boolean[]>([]);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const used = useRef(new Set<string>());
  const target = useRef(450);

  useEffect(() => {
    if (phase !== 'running') return;
    const t = setInterval(() => setTime((x) => x - 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => { if (phase === 'running' && time <= 0) end(); }, [time, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = () => {
    const p = pick(target.current, used.current);
    used.current.add(p.id);
    setPuzzle(p);
  };
  const start = () => {
    used.current = new Set(); target.current = 450;
    setScore(0); setStrikes(0); setHistory([]); setTime(DURATION); setPhase('running');
    next();
  };
  const end = () => {
    setPhase('over');
    bumpDaily('rush');
    playClack('good');
    progress.set((p) => ({ rushBest: Math.max(p.rushBest, score), xp: p.xp + score * 2 }));
  };
  const solved = () => {
    setScore((s) => s + 1);
    setHistory((h) => [...h, true]);
    target.current += 45;
    next();
  };
  const failed = () => {
    const s = strikes + 1;
    setStrikes(s);
    setHistory((h) => [...h, false]);
    target.current = Math.max(400, target.current - 20);
    if (s >= 3) end(); else next();
  };

  const mm = Math.floor(Math.max(0, time) / 60), ss = String(Math.max(0, time) % 60).padStart(2, '0');
  return (
    <div className="play-layout">
      <div className="board-col">
        {puzzle && phase !== 'ready'
          ? <TsumeBoard sfen={puzzle.sfen} mateIn={puzzle.mateIn} onSolved={solved} onFailed={failed} disabled={phase !== 'running'} />
          : <div className="rush-splash card"><div className="rush-bolt">⚡</div><h1>Puzzle Rush</h1><p className="muted">Solve as many mates as you can in 3 minutes. They get harder as you go. Three wrong moves and you're out.</p></div>}
      </div>
      <aside className="side-col">
        <div className="card rush-hud">
          <div className={`rush-time ${time <= 20 && phase === 'running' ? 'low' : ''}`}>{mm}:{ss}</div>
          <div className="rush-score"><small>Score</small><b>{score}</b></div>
          <div className="rush-strikes">{[0, 1, 2].map((i) => <span key={i} className={i < strikes ? 'x on' : 'x'}>✕</span>)}</div>
        </div>
        {puzzle && phase === 'running' && <div className="card"><b>Mate in {puzzle.mateIn}</b> <span className="muted small">· rated {puzzle.rating}</span><p className="small muted">Sente to move. Check every move.</p></div>}
        <div className="card">
          <div className="rush-history">{history.map((ok, i) => <span key={i} className={ok ? 'ok' : 'bad'}>{ok ? '✓' : '✕'}</span>)}</div>
          <p className="muted small">Personal best: <b>{pr.rushBest}</b></p>
          {phase !== 'running' && <button className="btn primary big" onClick={start}>{phase === 'over' ? 'Play again' : 'Start'}</button>}
          {phase === 'over' && <div className="feedback good">Final score: {score}{score > 0 && score >= pr.rushBest ? '. New personal best! 🎉' : ''}</div>}
        </div>
      </aside>
    </div>
  );
}
