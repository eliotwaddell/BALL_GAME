import { useMemo, useState } from 'react';
import { Board, type Arrow } from '../ui/Board';
import { progress, bumpDaily } from '../store';
import { schedule, winPercent, type Card } from '../ai/review';
import { getStrongEngine } from '../ai/usi';
import { Position, Move, isDrop, moveFrom, moveTo, dropType } from '../shogi/position';
import { parseLegalUsi, moveToWestern, usiToMove } from '../shogi/notation';
import { playClack } from '../sound';
import { navigate } from '../router';

const arrow = (usi: string, color: Arrow['color']): Arrow => {
  const m = usiToMove(usi);
  return isDrop(m) ? { from: -1, to: moveTo(m), color, dropType: dropType(m) } : { from: moveFrom(m), to: moveTo(m), color };
};

type State = 'play' | 'checking' | 'right' | 'wrong';

export function MistakeTrainer() {
  const pr = progress.use();
  const due = useMemo(() => pr.deck.filter((c) => c.due <= Date.now()).sort((a, b) => a.due - b.due), [pr.deck]);
  const [card, setCard] = useState<Card | null>(() => due[0] ?? null);
  const [sfen, setSfen] = useState(card?.sfen ?? '');
  const [last, setLast] = useState<Move | null>(null);
  const [state, setState] = useState<State>('play');
  const [note, setNote] = useState('');
  const [showHint, setShowHint] = useState(false);

  const load = (c: Card | null) => { setCard(c); setSfen(c?.sfen ?? ''); setLast(null); setState('play'); setNote(''); setShowHint(false); };

  const grade = (g: 0 | 1 | 2) => {
    if (!card) return;
    const updated = schedule(card, g);
    bumpDaily('cards');
    progress.set((p) => ({ deck: p.deck.map((c) => (c.id === card.id ? updated : c)), xp: p.xp + (g ? 3 : 0) }));
  };

  const onMove = async (m: Move) => {
    if (!card) return;
    const pos = Position.fromSfen(card.sfen);
    const label = moveToWestern(pos, m);
    const usi = (() => { const p = Position.fromSfen(card.sfen); p.makeMove(m); return p; })();
    pos.makeMove(m);
    setSfen(pos.toSfen());
    setLast(m);
    const played = parseLegalUsi(Position.fromSfen(card.sfen), card.best);
    if (played === m) { finish(true, `${label}: exactly the engine's move!`); return; }
    if (parseLegalUsi(Position.fromSfen(card.sfen), card.played) === m) { finish(false, `That's the move you played in the game (${label}). Try to find something better.`); return; }
    setState('checking');
    const eng = await getStrongEngine();
    const r = await eng.analyze(usi.toSfen(), eng.strong ? { nodes: 200_000 } : { movetime: 900 });
    const l = r.lines[0];
    const after = l ? winPercent(l.scoreSente, l.mate, card.side) : 50;
    const bestWp = winPercent(card.side === 0 ? card.bestScore : -card.bestScore, null, card.side);
    const drop = bestWp - after;
    if (drop < 5) finish(true, `${label} works too! Almost as strong as the engine's choice.`);
    else finish(false, `${label} still loses ground (about ${Math.round(drop)}% win chance). The green arrow shows the best move.`);
  };

  const finish = (ok: boolean, text: string) => {
    setNote(text);
    setState(ok ? 'right' : 'wrong');
    playClack(ok ? 'good' : 'bad');
    grade(ok ? (showHint ? 1 : 2) : 0);
  };

  const nextCard = () => {
    const rest = progress.get().deck.filter((c) => c.due <= Date.now() && c.id !== card?.id).sort((a, b) => a.due - b.due);
    load(rest[0] ?? null);
  };

  if (!pr.deck.length) {
    return (
      <div className="page narrow center">
        <div className="card">
          <h2>Your personal mistake deck is empty</h2>
          <p className="muted">After a game, open it in <b>Analysis → Game review</b> and press <b>＋ Train my mistakes</b>. Every mistake and blunder becomes a flashcard that comes back on a spaced-repetition schedule until you'd never miss it again.</p>
          <button className="btn primary" onClick={() => navigate('/play')}>Play a game</button>
        </div>
      </div>
    );
  }
  if (!card) {
    const nextDue = Math.min(...pr.deck.map((c) => c.due));
    const hrs = Math.max(0, Math.round((nextDue - Date.now()) / 3_600_000));
    return (
      <div className="page narrow center">
        <div className="card">
          <h2>All caught up! ✨</h2>
          <p className="muted">{pr.deck.length} position{pr.deck.length > 1 ? 's' : ''} in your deck. Next review {hrs <= 1 ? 'within the hour' : `in about ${hrs} hours`}.</p>
          <button className="btn" onClick={() => load([...pr.deck].sort((a, b) => a.due - b.due)[0])}>Practice anyway</button>
        </div>
      </div>
    );
  }

  const arrows: Arrow[] = [];
  if (state === 'wrong' || state === 'right') arrows.push(arrow(card.best, 'green'));
  const playedLabel = (() => { const p = Position.fromSfen(card.sfen); const m = parseLegalUsi(p, card.played); return m === null ? card.played : moveToWestern(p, m); })();
  const remaining = pr.deck.filter((c) => c.due <= Date.now()).length;

  return (
    <div className="play-layout">
      <div className="board-col">
        <Board sfen={sfen} orientation={card.side} lastMove={last} arrows={arrows} movable={state === 'play' ? card.side : 'none'} onMove={onMove}
          marks={showHint && state === 'play' && !isDrop(usiToMove(card.best)) ? { [moveFrom(usiToMove(card.best))]: 'hint' } : undefined} />
      </div>
      <aside className="side-col">
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Learn from your mistake</h2>
          <p>In your game you played <b className="bad-text">{playedLabel}</b> here, and it cost you. Find a better move for {card.side === 0 ? '☗ Sente' : '☖ Gote'}.</p>
          {state === 'checking' && <div className="feedback">Checking with the engine…</div>}
          {(state === 'right' || state === 'wrong') && <div className={`feedback ${state === 'right' ? 'good' : 'bad'}`}>{note}</div>}
          <div className="row">
            {state === 'play' && !showHint && <button className="btn" onClick={() => setShowHint(true)}>💡 Hint</button>}
            {state === 'wrong' && <button className="btn" onClick={() => load(card)}>Retry</button>}
            {(state === 'right' || state === 'wrong') && <button className="btn primary" onClick={nextCard}>Next →</button>}
            {card.gameId && <button className="btn" onClick={() => navigate(`/analysis?game=${card.gameId}`)}>Open game</button>}
          </div>
        </div>
        <div className="card small muted">
          {remaining} due · {pr.deck.length} in deck · reviewed {card.reps}× · next gap {card.interval}d
        </div>
      </aside>
    </div>
  );
}
