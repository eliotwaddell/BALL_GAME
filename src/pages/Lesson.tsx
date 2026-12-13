import { useEffect, useMemo, useState } from 'react';
import { ALL_LESSONS, lessonById, type Step } from '../learn/curriculum';
import { forceSente, minStarMoves } from '../learn/stars';
import { Board, type Mark } from '../ui/Board';
import { Rich } from '../ui/Rich';
import { Position, Move, moveTo, isDrop } from '../shogi/position';
import { moveToUsi, usiToSq } from '../shogi/notation';
import { TsumeSolver } from '../shogi/tsume';
import { progress, bumpDaily } from '../store';
import { playClack } from '../sound';
import { navigate } from '../router';

export function Lesson({ id }: { id: string }) {
  const lesson = lessonById(id);
  const [stepIdx, setStepIdx] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [finished, setFinished] = useState(false);
  if (!lesson) return <div className="page"><h1>Lesson not found</h1><a href="#/learn">Back to the path</a></div>;
  const step = lesson.steps[stepIdx];
  const nextLesson = ALL_LESSONS[ALL_LESSONS.findIndex((l) => l.id === id) + 1];

  const advance = () => {
    if (stepIdx + 1 < lesson.steps.length) { setStepIdx(stepIdx + 1); return; }
    const stars = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
    progress.set((p) => ({
      lessonsDone: { ...p.lessonsDone, [id]: Math.max(p.lessonsDone[id] ?? 0, stars) },
      xp: p.xp + (p.lessonsDone[id] ? 5 : 20 + stars * 5),
    }));
    bumpDaily('lessons');
    playClack('good');
    setFinished(true);
  };

  if (finished) {
    const stars = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
    return (
      <div className="page narrow center">
        <div className="card lesson-done">
          <div className="big-stars">{[1, 2, 3].map((s) => <span key={s} className={s <= stars ? 'on' : ''}>★</span>)}</div>
          <h1>Lesson complete!</h1>
          <p className="muted">{lesson.title}{mistakes ? `: ${mistakes} slip${mistakes > 1 ? 's' : ''}. Replay any time for 3 stars.` : ': flawless!'}</p>
          <div className="row center">
            {nextLesson && <button className="btn primary big" onClick={() => { navigate(`/learn/${nextLesson.id}`); }}>Next: {nextLesson.title} →</button>}
            <button className="btn" onClick={() => navigate('/learn')}>Back to the path</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="lesson-layout">
      <div className="lesson-top">
        <a href="#/learn" className="muted">✕</a>
        <div className="progress-bar"><div style={{ width: `${(stepIdx / lesson.steps.length) * 100}%` }} /></div>
        <span className="muted small">{lesson.title}</span>
      </div>
      <StepView key={`${id}-${stepIdx}`} step={step} onDone={advance} onMistake={() => setMistakes((m) => m + 1)} />
    </div>
  );
}

function StepView({ step, onDone, onMistake }: { step: Step; onDone: () => void; onMistake: () => void }) {
  switch (step.kind) {
    case 'info': return <InfoStep step={step} onDone={onDone} />;
    case 'quiz': return <QuizStep step={step} onDone={onDone} onMistake={onMistake} />;
    case 'stars': return <StarsStep step={step} onDone={onDone} onMistake={onMistake} />;
    case 'find': return <FindStep step={step} onDone={onDone} onMistake={onMistake} />;
    case 'mate': return <MateStep step={step} onDone={onDone} onMistake={onMistake} />;
  }
}

const focusMarks = (sqs?: string[]): Record<number, Mark> | undefined =>
  sqs ? Object.fromEntries(sqs.map((s) => [usiToSq(s), 'focus' as Mark])) : undefined;

function Layout({ board, children }: { board?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={`lesson-body ${board ? '' : 'no-board'}`}>
      {board && <div className="board-col">{board}</div>}
      <div className="lesson-panel card">{children}</div>
    </div>
  );
}

function InfoStep({ step, onDone }: { step: Extract<Step, { kind: 'info' }>; onDone: () => void }) {
  return (
    <Layout board={step.sfen && <Board sfen={step.sfen} marks={focusMarks(step.focus)} />}>
      <div className="sensei">🐣</div>
      <Rich text={step.text} />
      <button className="btn primary big" onClick={onDone} autoFocus>Continue</button>
    </Layout>
  );
}

function QuizStep({ step, onDone, onMistake }: { step: Extract<Step, { kind: 'quiz' }>; onDone: () => void; onMistake: () => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [wrong, setWrong] = useState<number[]>([]);
  const correct = picked === step.answer;
  return (
    <Layout board={step.sfen && <Board sfen={step.sfen} marks={focusMarks(step.focus)} />}>
      <Rich text={step.text} />
      <div className="quiz-options">
        {step.options.map((o, i) => (
          <button key={i} disabled={correct}
            className={`quiz-opt ${picked === i && correct ? 'right' : ''} ${wrong.includes(i) ? 'wrong' : ''}`}
            onClick={() => {
              setPicked(i);
              if (i === step.answer) playClack('good');
              else { playClack('bad'); onMistake(); setWrong((w) => [...w, i]); }
            }}>{o}</button>
        ))}
      </div>
      {correct && (<><div className="feedback good"><Rich text={step.explain} /></div><button className="btn primary big" onClick={onDone} autoFocus>Continue</button></>)}
      {picked !== null && !correct && <div className="feedback bad">Not quite. Try again!</div>}
    </Layout>
  );
}

function StarsStep({ step, onDone, onMistake }: { step: Extract<Step, { kind: 'stars' }>; onDone: () => void; onMistake: () => void }) {
  const [sfen, setSfen] = useState(() => forceSente(step.sfen));
  const [got, setGot] = useState<Set<number>>(new Set());
  const [moves, setMoves] = useState(0);
  const [last, setLast] = useState<Move | null>(null);
  const best = useMemo(() => minStarMoves(step.sfen, step.stars), [step]);
  const starSqs = useMemo(() => step.stars.map(usiToSq), [step]);
  const done = got.size === starSqs.length;
  const marks: Record<number, Mark> = {};
  for (const s of starSqs) if (!got.has(s)) marks[s] = 'star';

  const onMove = (m: Move) => {
    const pos = Position.fromSfen(sfen);
    const cap = !isDrop(m) && pos.board[moveTo(m)] !== 0;
    pos.makeMove(m);
    pos.side = 0;
    pos.recomputeHash();
    const to = moveTo(m);
    const ng = new Set(got);
    if (starSqs.includes(to)) ng.add(to);
    playClack(ng.size > got.size ? 'capture' : cap ? 'capture' : 'move');
    setGot(ng);
    setMoves(moves + 1);
    setLast(m);
    setSfen(pos.toSfen());
    if (ng.size === starSqs.length) {
      playClack('good');
      if (best > 0 && moves + 1 > best + 1) onMistake();
    }
  };
  const reset = () => { setSfen(forceSente(step.sfen)); setGot(new Set()); setMoves(0); setLast(null); };

  return (
    <Layout board={<Board sfen={sfen} movable={done ? 'none' : 0} onMove={onMove} marks={marks} lastMove={last} />}>
      <Rich text={step.text} />
      <div className="star-count">
        ★ {got.size} / {starSqs.length} · moves: {moves}{best > 0 && <span className="muted"> (best: {best})</span>}
      </div>
      {done ? (
        <>
          <div className="feedback good">{moves <= best ? 'Perfect, the fewest moves possible!' : 'Nice! Can you do it in fewer moves? (Optional)'}</div>
          <div className="row">
            <button className="btn primary big" onClick={onDone} autoFocus>Continue</button>
            {moves > best && <button className="btn" onClick={reset}>Retry</button>}
          </div>
        </>
      ) : (
        <button className="btn small" onClick={reset}>Reset</button>
      )}
    </Layout>
  );
}

function FindStep({ step, onDone, onMistake }: { step: Extract<Step, { kind: 'find' }>; onDone: () => void; onMistake: () => void }) {
  const [sfen, setSfen] = useState(step.sfen);
  const [last, setLast] = useState<Move | null>(null);
  const [state, setState] = useState<'play' | 'right' | 'wrong'>('play');
  const onMove = (m: Move) => {
    const pos = Position.fromSfen(step.sfen);
    const usi = moveToUsi(m);
    pos.makeMove(m);
    setSfen(pos.toSfen());
    setLast(m);
    if (step.answers.includes('*') || step.answers.includes(usi)) { setState('right'); playClack('good'); }
    else {
      setState('wrong'); playClack('bad'); onMistake();
      setTimeout(() => { setSfen(step.sfen); setLast(null); setState('play'); }, 1100);
    }
  };
  return (
    <Layout board={<Board sfen={sfen} movable={state === 'play' ? Position.fromSfen(step.sfen).side : 'none'} onMove={onMove} lastMove={last} />}>
      <Rich text={step.text} />
      {state === 'right' && (<><div className="feedback good"><Rich text={step.success} /></div><button className="btn primary big" onClick={onDone} autoFocus>Continue</button></>)}
      {state === 'wrong' && <div className="feedback bad">Not that one. Try again!</div>}
    </Layout>
  );
}

function MateStep({ step, onDone, onMistake }: { step: Extract<Step, { kind: 'mate' }>; onDone: () => void; onMistake: () => void }) {
  const n = step.n ?? 1;
  const [sfen, setSfen] = useState(step.sfen);
  const [last, setLast] = useState<Move | null>(null);
  const [left, setLeft] = useState(n);
  const [state, setState] = useState<'play' | 'reply' | 'right' | 'wrong'>('play');
  const solver = useMemo(() => new TsumeSolver(), []);
  useEffect(() => { setSfen(step.sfen); }, [step.sfen]);

  const onMove = (m: Move) => {
    const pos = Position.fromSfen(sfen);
    const ok = solver.winningMoves(pos, left).includes(m);
    pos.makeMove(m);
    setSfen(pos.toSfen());
    setLast(m);
    if (!ok) {
      setState('wrong'); playClack('bad'); onMistake();
      setTimeout(() => { setSfen(step.sfen); setLast(null); setLeft(n); setState('play'); }, 1200);
      return;
    }
    if (pos.isCheckmate()) { setState('right'); playClack('good'); return; }
    playClack('check');
    setState('reply');
    setTimeout(() => {
      const reply = solver.bestDefense(pos, left - 1);
      if (reply !== null) pos.makeMove(reply);
      setSfen(pos.toSfen());
      setLast(reply);
      setLeft(left - 1);
      setState('play');
      playClack('move');
    }, 600);
  };
  return (
    <Layout board={<Board sfen={sfen} movable={state === 'play' ? 0 : 'none'} onMove={onMove} lastMove={last} />}>
      <Rich text={step.text} />
      {n > 1 && state !== 'right' && <div className="muted small">Moves left: {left}</div>}
      {state === 'right' && (<><div className="feedback good">Checkmate! 🎉</div><button className="btn primary big" onClick={onDone} autoFocus>Continue</button></>)}
      {state === 'wrong' && <div className="feedback bad">That doesn't force mate. Try again!</div>}
    </Layout>
  );
}
