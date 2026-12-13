import { useEffect, useRef, useState } from 'react';
import { Board, type Arrow, type Mark } from '../ui/Board';
import { hangingPieces } from '../shogi/threats';
import { pickBookMove } from '../ai/book';
import { Game, describeResult } from '../shogi/game';
import { Move, Color, SENTE, GOTE, STARTPOS, isDrop, moveFrom, moveTo, dropType } from '../shogi/position';
import { usiToMove, parseLegalUsi, PIECE_NAME, moveToJapanese, moveToWestern } from '../shogi/notation';
import { BOTS, botMove, stopJsBot, expected, ratingToRank } from '../ai/bots';
import { getStrongEngine } from '../ai/usi';
import { winPercent } from '../ai/review';
import { MoveList } from '../ui/MoveList';
import { settings, saveGame, progress, bumpDaily } from '../store';
import { playClack } from '../sound';
import { speakMove } from '../voice';
import { explainMistake } from '../ai/explain';
import { navigate } from '../router';
import { TIME_CONTROLS, useClock, formatClock, type TimeControl } from '../ui/clock';

export const HANDICAPS: { id: string; name: string; sfen: string; note: string }[] = [
  { id: 'even', name: 'Even game', sfen: STARTPOS, note: 'Standard rules. Sente moves first.' },
  { id: 'lance', name: 'Lance', sfen: 'lnsgkgsn1/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1', note: 'Stronger side drops the left lance.' },
  { id: 'bishop', name: 'Bishop', sfen: 'lnsgkgsnl/1r7/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1', note: 'Stronger side plays without a bishop.' },
  { id: 'rook', name: 'Rook', sfen: 'lnsgkgsnl/7b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1', note: 'Stronger side plays without a rook.' },
  { id: '2p', name: '2-Piece', sfen: 'lnsgkgsnl/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1', note: 'No rook, no bishop. The classic teaching game.' },
  { id: '4p', name: '4-Piece', sfen: '1nsgkgsn1/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1', note: 'No rook, bishop or lances.' },
  { id: '6p', name: '6-Piece', sfen: '2sgkgs2/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1', note: 'Huge advantage. Great for your first wins.' },
];

type Opp = 'cpu' | 'local';

export function Play({ params }: { params: URLSearchParams }) {
  const [setup, setSetup] = useState<null | { opp: Opp; level: number; color: Color; handicap: string; giver: 'cpu' | 'me'; sfen?: string; tc?: string }>(() => {
    if (params.get('start')) {
      return {
        opp: (params.get('vs') as Opp) ?? 'cpu', level: +(params.get('level') ?? 1),
        color: params.get('color') === 'w' ? GOTE : SENTE, handicap: params.get('h') ?? 'even', giver: 'cpu',
        sfen: params.get('sfen') ?? undefined, tc: params.get('tc') ?? 'none',
      };
    }
    return null;
  });
  if (!setup) return <Setup onStart={setSetup} />;
  return <GameView {...setup} onNew={() => setSetup(null)} />;
}

function Setup({ onStart }: { onStart: (s: { opp: Opp; level: number; color: Color; handicap: string; giver: 'cpu' | 'me'; tc: string }) => void }) {
  const [tc, setTc] = useState(() => localStorage.getItem('shogi.moe/tc') ?? 'none');
  const [opp, setOpp] = useState<Opp>('cpu');
  const [level, setLevel] = useState(1);
  const [color, setColor] = useState<'b' | 'w' | 'r'>('b');
  const [handicap, setHandicap] = useState('even');
  const [giver, setGiver] = useState<'cpu' | 'me'>('cpu');
  const start = () => {
    let c: Color = color === 'r' ? (Math.random() < 0.5 ? SENTE : GOTE) : color === 'b' ? SENTE : GOTE;
    // In handicap games the giver (uwate) is always gote and moves first.
    if (handicap !== 'even') c = giver === 'cpu' ? SENTE : GOTE;
    localStorage.setItem('shogi.moe/tc', tc);
    onStart({ opp, level, color: c, handicap, giver, tc });
  };
  return (
    <div className="page narrow">
      <h1>New game</h1>
      <div className="card">
        <h3>Opponent</h3>
        <div className="seg">
          <button className={opp === 'cpu' ? 'on' : ''} onClick={() => setOpp('cpu')}>Computer</button>
          <button className={opp === 'local' ? 'on' : ''} onClick={() => setOpp('local')}>Friend (same device)</button>
          <button onClick={() => navigate('/friend')}>Friend by link 🔗</button>
        </div>
        {opp === 'cpu' && (
          <>
            <h3>Computer level</h3>
            <RatingNote onPick={setLevel} />
            <div className="levels">
              {BOTS.map((l) => (
                <button key={l.id} className={`level ${level === l.id ? 'on' : ''}`} onClick={() => setLevel(l.id)}>
                  <b>{l.id}. {l.name} <span className="jp">{l.jp}</span></b><span className="rank">{l.rank}</span><small>{l.blurb}</small>
                </button>
              ))}
            </div>
          </>
        )}
        <h3>Handicap <small className="muted">(komaochi, the traditional way to teach)</small></h3>
        <p className="small"><a href="#/ladder">駒落ち Handicap ladder →</a> <span className="muted">climb from 6-piece to even against one teacher.</span></p>
        <div className="handicaps">
          {HANDICAPS.map((h) => (
            <button key={h.id} className={`chip ${handicap === h.id ? 'on' : ''}`} onClick={() => setHandicap(h.id)} title={h.note}>{h.name}</button>
          ))}
        </div>
        <p className="muted small">{HANDICAPS.find((h) => h.id === handicap)!.note}</p>
        {handicap === 'even' ? (
          <>
            <h3>Play as</h3>
            <div className="seg">
              <button className={color === 'b' ? 'on' : ''} onClick={() => setColor('b')}>☗ Sente (first)</button>
              <button className={color === 'w' ? 'on' : ''} onClick={() => setColor('w')}>☖ Gote (second)</button>
              <button className={color === 'r' ? 'on' : ''} onClick={() => setColor('r')}>Random</button>
            </div>
          </>
        ) : opp === 'cpu' && (
          <>
            <h3>Who gives the handicap?</h3>
            <div className="seg">
              <button className={giver === 'cpu' ? 'on' : ''} onClick={() => setGiver('cpu')}>Computer (I get help)</button>
              <button className={giver === 'me' ? 'on' : ''} onClick={() => setGiver('me')}>Me (challenge)</button>
            </div>
          </>
        )}
        <h3>Time control</h3>
        <div className="handicaps">
          {TIME_CONTROLS.map((t) => (
            <button key={t.id} className={`chip ${tc === t.id ? 'on' : ''}`} onClick={() => setTc(t.id)}>{t.name}</button>
          ))}
        </div>
        <button className="btn primary big" onClick={start}>Start game</button>
      </div>
    </div>
  );
}

function RatingNote({ onPick }: { onPick: (l: number) => void }) {
  const pr = progress.use();
  const rec = BOTS.find((b) => b.elo >= pr.playRating - 100) ?? BOTS[BOTS.length - 1];
  return (
    <p className="muted small rating-note">
      {pr.ratedGames > 0
        ? <>Your rating: <b>{Math.round(pr.playRating)}</b> (≈ {ratingToRank(pr.playRating)}) after {pr.ratedGames} rated game{pr.ratedGames === 1 ? '' : 's'}. </>
        : <>Even games against the computer are rated (no hints or takebacks). </>}
      Suggested: <a href="#" onClick={(e) => { e.preventDefault(); onPick(rec.id); }}>{rec.name}</a>.
    </p>
  );
}

interface Warning { text: string; threat: Arrow | null; better: Arrow | null }


interface CoachEval { scoreSente: number; mate: number | null; bestUsi: string | null; pv: string[] }
/** Quick evaluation for the coach / hints, using the strongest engine available. */
async function coachEval(sfen: string): Promise<CoachEval> {
  const eng = await getStrongEngine();
  const r = await eng.analyze(sfen, eng.strong ? { nodes: 120000 } : { movetime: 700 });
  const l = r.lines[0];
  return { scoreSente: l?.scoreSente ?? 0, mate: l?.mate ?? null, bestUsi: r.bestUsi ?? l?.pv[0] ?? null, pv: l?.pv ?? [] };
}
const toArrow = (usi: string | null | undefined, color: Arrow['color']): Arrow | null => {
  if (!usi) return null;
  const m = usiToMove(usi);
  return isDrop(m) ? { from: -1, to: moveTo(m), color, dropType: dropType(m) } : { from: moveFrom(m), to: moveTo(m), color };
};

function GameView({ opp, level, color, handicap, sfen: customSfen, tc: tcId, onNew }: { opp: Opp; level: number; color: Color; handicap: string; giver: 'cpu' | 'me'; sfen?: string; tc?: string; onNew: () => void }) {
  const tc: TimeControl = TIME_CONTROLS.find((t) => t.id === tcId) ?? TIME_CONTROLS[0];
  const st = settings.use();
  const startSfen = customSfen ?? HANDICAPS.find((h) => h.id === handicap)?.sfen ?? STARTPOS;
  const gameRef = useRef(new Game(startSfen));
  const game = gameRef.current;
  const [, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);
  const [orientation, setOrientation] = useState<Color>(opp === 'cpu' ? color : SENTE);
  const [thinking, setThinking] = useState(false);
  const [hint, setHint] = useState<Arrow | null>(null);
  const [hintStage, setHintStage] = useState<0 | 1 | 2>(0);
  const [hintText, setHintText] = useState('');
  const [hintFrom, setHintFrom] = useState<number | null>(null);
  const [warning, setWarning] = useState<Warning | null>(null);
  const [coachPending, setCoachPending] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const before = useRef<{ key: string; res: Promise<CoachEval> } | null>(null);
  const searchToken = useRef(0);
  const gameId = useRef(`g${Date.now().toString(36)}`);
  const unrated = useRef(false);
  const [ratingDelta, setRatingDelta] = useState<number | null>(null);
  const rated = opp === 'cpu' && handicap === 'even' && !customSfen;
  const lvl = BOTS.find((l) => l.id === level) ?? BOTS[0];
  const userColor: Color | null = opp === 'cpu' ? color : null;
  const names: [string, string] = opp === 'cpu'
    ? (color === SENTE ? ['You', lvl.name] : [lvl.name, 'You'])
    : ['Sente', 'Gote'];

  const stopEngines = () => { searchToken.current++; stopJsBot(); getStrongEngine().then((e) => e.stop()); };
  useEffect(() => () => stopEngines(), []);

  const sfen = game.pos.toSfen();
  const lastMove = game.records.length ? game.records[game.records.length - 1].move : null;
  const isUserTurn = !game.result && (userColor === null || game.turn === userColor);

  const clockTurn = game.result || warning ? null : (game.turn as 0 | 1);
  const clock = useClock(tc, clockTurn, game.ply, (loser) => {
    if (game.result) return;
    stopEngines();
    setThinking(false);
    setCoachPending(false);
    game.timeout(loser as Color);
    bump();
    finish();
  });
  const clockFor = (c: Color) => {
    if (!clock.timed) return null;
    const f = formatClock(clock.state.main[c], clock.state.period[c], tc);
    const running = clockTurn === c;
    return <span className={`clock ${running ? 'running' : ''} ${f.low && running ? 'low' : ''} ${f.byoyomi ? 'byo' : ''}`}>{f.byoyomi && <small>秒読み </small>}{f.text}</span>;
  };

  const finish = () => {
    if (!game.result) return;
    setShowResult(true);
    saveGame({
      id: gameId.current, date: Date.now(), startSfen, moves: game.usiMoves(),
      sente: names[0], gote: names[1], result: describeResult(game.result, names), winner: game.result.winner, userColor,
    });
    if (userColor !== null) { playClack(game.result.winner === userColor ? 'good' : 'bad'); if (game.ply >= 8) bumpDaily('games'); }
    if (rated && !unrated.current && userColor !== null && game.ply >= 8) {
      unrated.current = true; // rate each game once
      const score = game.result.winner === null ? 0.5 : game.result.winner === userColor ? 1 : 0;
      progress.set((p) => {
        const k = p.ratedGames < 10 ? 48 : 24;
        const d = k * (score - expected(p.playRating, lvl.elo));
        setRatingDelta(Math.round(d));
        const r = Math.max(100, p.playRating + d);
        const botWins = score === 1 ? { ...p.botWins, [lvl.id]: (p.botWins[lvl.id] ?? 0) + 1 } : p.botWins;
        return { botWins, playRating: r, ratedGames: p.ratedGames + 1, ratingHistory: [...p.ratingHistory, { t: Date.now(), r: Math.round(r) }].slice(-200) };
      });
    }
    // Handicap ladder: an unassisted win while receiving a handicap from the computer.
    if (opp === 'cpu' && handicap !== 'even' && !customSfen && !unrated.current && userColor === SENTE && game.result.winner === SENTE && game.ply >= 8) {
      unrated.current = true;
      const key = `${lvl.id}:${handicap}`;
      progress.set((p) => ({ handicapWins: { ...p.handicapWins, [key]: (p.handicapWins?.[key] ?? 0) + 1 } }));
    }
  };

  const sound = (m: Move, captured: boolean) => {
    void m;
    playClack(game.pos.inCheck() ? 'check' : captured ? 'capture' : 'move');
    const rec = game.records[game.records.length - 1];
    if (rec) speakMove(rec.japanese, (game.turn ^ 1) as 0 | 1);
  };

  const play = (m: Move) => {
    const captured = !isDrop(m) && game.pos.board[moveTo(m)] !== 0;
    game.play(m);
    sound(m, captured);
    setHint(null); setHintStage(0); setHintText(''); setHintFrom(null);
    bump();
    if (game.result) finish();
  };

  // computer's turn
  useEffect(() => {
    if (opp !== 'cpu' || game.result || game.turn === color || warning || coachPending) return;
    let cancelled = false;
    const token = ++searchToken.current;
    setThinking(true);
    const t0 = Date.now();
    const pos = game.pos.clone();
    const book = lvl.id >= 3 && lvl.id <= 6 && Math.random() < 0.9 ? pickBookMove(pos.toSfen()) : null;
    (book ? Promise.resolve<string | null>(book) : botMove(lvl, pos.toSfen())).then((usi) => {
      const wait = Math.max(0, 450 - (Date.now() - t0));
      setTimeout(() => {
        if (cancelled || token !== searchToken.current) return;
        setThinking(false);
        const m = usi ? parseLegalUsi(game.pos, usi) : null;
        if (m !== null) play(m);
        else if (!game.result) { game.resign(game.turn); bump(); finish(); }
      }, wait);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sfen, warning, coachPending]);

  // pre-compute coach evaluation of the position on the user's turn
  useEffect(() => {
    if (!isUserTurn || userColor === null) return;
    const key = sfen;
    if (before.current?.key === key) return;
    before.current = { key, res: coachEval(sfen) };
  }, [sfen, isUserTurn, userColor]);

  const onUserMove = async (m: Move) => {
    setWarning(null);
    const pre = before.current?.key === sfen ? before.current.res : null;
    if (userColor === null || !st.coach || !pre) { play(m); return; }
    // tentatively make the move, then check whether it throws the game away
    const captured = !isDrop(m) && game.pos.board[moveTo(m)] !== 0;
    game.play(m);
    sound(m, captured);
    if (game.result) { bump(); finish(); return; }
    setCoachPending(true);
    bump();
    setThinking(true);
    const b = await pre;
    const a = await coachEval(game.pos.toSfen());
    const sign = userColor === SENTE ? 1 : -1;
    const wb = winPercent(b.scoreSente, b.mate, userColor);
    const wa = winPercent(a.scoreSente, a.mate, userColor);
    setCoachPending(false);
    // warn when the move throws away a real chunk of winning chances, unless the game was already lost
    if (wb - wa >= 15 && wb >= 15) {
      setThinking(false);
      const matedSoon = a.mate !== null && a.mate * sign < 0;
      setWarning({
        text: matedSoon
          ? `Careful! After this move your opponent has a forced checkmate (${Math.abs(a.mate!)} moves). Red shows how it starts.`
          : `Careful! ${explainMistake({ before: sfen, played: game.records[game.records.length - 1].usi, best: null, reply: a.bestUsi, bestMate: null, replyMate: a.mate, fmt: (p, m) => (st.notation === 'japanese' ? moveToJapanese(p, m, null) : moveToWestern(p, m)) }).join(' ')} Your winning chances drop from ${Math.round(wb)}% to ${Math.round(wa)}%. Red shows the threat, green a better idea.`,
        threat: toArrow(a.pv[0], 'red'),
        better: toArrow(b.bestUsi, 'green'),
      });
      return;
    }
    setThinking(false);
    bump();
  };

  const rematch = (lv: number) => {
    stopEngines();
    const swap = handicap === 'even' ? (color === SENTE ? 'w' : 'b') : (color === SENTE ? 'b' : 'w');
    navigate(`/play?start=1&vs=cpu&level=${lv}&color=${swap}&h=${handicap}&tc=${encodeURIComponent(tc.id)}&r=${Date.now().toString(36)}`);
  };

  const takeback = () => {
    unrated.current = true;
    stopEngines();
    setCoachPending(false);
    setThinking(false);
    setWarning(null);
    setShowResult(false);
    if (userColor === null) { game.undo(); }
    else {
      game.undo();
      while (game.ply > 0 && game.turn !== userColor) game.undo();
    }
    before.current = null;
    setHint(null); setHintStage(0); setHintText(''); setHintFrom(null);
    bump();
  };

  // Two-stage hint: first which piece (or which drop), then the full move.
  const showHint = async () => {
    if (!isUserTurn) return;
    unrated.current = true; // assisted games are not rated
    const pre = before.current?.key === sfen ? before.current.res : coachEval(sfen);
    const r = await pre;
    const a = toArrow(r.bestUsi, 'blue');
    if (!a) return;
    if (hintStage === 0) {
      setHintStage(1);
      setHintText(a.from < 0 ? `Look at your hand: try dropping a ${PIECE_NAME[a.dropType!]}.` : 'Look at the highlighted piece. Where should it go?');
      setHintFrom(a.from >= 0 ? a.from : null);
    } else {
      setHintStage(2);
      setHintText('');
      setHintFrom(null);
      setHint(a);
    }
  };


  const resign = () => {
    if (game.result) return;
    if (!confirm('Resign this game?')) return;
    stopEngines();
    game.resign(userColor ?? game.turn);
    bump();
    finish();
  };

  const arrows: Arrow[] = [];
  if (hint) arrows.push(hint);
  if (warning?.threat) arrows.push(warning.threat);
  if (warning?.better) arrows.push(warning.better);

  const marks: Record<number, Mark> = {};
  if (hintStage === 1 && hintFrom !== null) marks[hintFrom] = 'hint';
  if (st.threats && userColor !== null && isUserTurn && !thinking) for (const sq of hangingPieces(game.pos, userColor)) marks[sq] = 'threat';

  const topName = names[orientation ^ 1], bottomName = names[orientation];
  const status = game.result
    ? describeResult(game.result, names)
    : thinking ? `${opp === 'cpu' && game.turn !== color ? lvl.name : 'Coach'} is thinking…`
    : `${names[game.turn]} to move${game.pos.inCheck() ? ' (in check!)' : ''}`;

  return (
    <div className="play-layout">
      <div className="board-col">
        <div className={`player-tag ${game.turn !== orientation && !game.result ? 'to-move' : ''}`}><span>{orientation === SENTE ? '☖' : '☗'} {topName}</span>{clockFor((orientation ^ 1) as Color)}</div>
        <Board sfen={sfen} orientation={orientation} lastMove={lastMove} arrows={arrows} marks={marks}
          movable={warning || game.result ? 'none' : userColor === null ? 'both' : thinking ? 'none' : userColor}
          onMove={onUserMove} />
        {warning && (
          <div className="coach-warning mobile-only">
            <div className="coach-title">🐣 Coach</div>
            <p>{warning.text}</p>
            <div className="row">
              <button className="btn primary" onClick={takeback}>Take it back</button>
              <button className="btn" onClick={() => setWarning(null)}>Play on</button>
            </div>
          </div>
        )}
        <div className={`player-tag ${game.turn === orientation && !game.result ? 'to-move' : ''}`}><span>{orientation === SENTE ? '☗' : '☖'} {bottomName}</span>{clockFor(orientation)}</div>
      </div>
      <aside className="side-col">
        <div className="card status-card">
          <div className="status">{status}</div>
          {hintText && <div className="muted small hint-text">💡 {hintText}</div>}
          {warning && (
            <div className="coach-warning desktop-only">
              <div className="coach-title">🐣 Coach</div>
              <p>{warning.text}</p>
              <div className="row">
                <button className="btn primary" onClick={takeback}>Take it back</button>
                <button className="btn" onClick={() => setWarning(null)}>Play on</button>
              </div>
            </div>
          )}
        </div>
        <MoveList records={game.records} startSfen={startSfen} current={game.ply} />
        <div className="btn-grid">
          <button className="btn" onClick={showHint} disabled={!isUserTurn || thinking || hintStage === 2}>💡 {hintStage === 1 ? 'Show move' : 'Hint'}</button>
          <button className="btn" onClick={takeback} disabled={game.ply === 0 || clock.timed}>↶ Takeback</button>
          <button className="btn" onClick={() => setOrientation((o) => (o ^ 1) as Color)}>⇅ Flip</button>
          <button className="btn" onClick={resign} disabled={!!game.result}>⚑ Resign</button>
          <button className="btn" onClick={() => navigate(`/analysis?usi=${encodeURIComponent(game.usiMoves().join(' '))}&sfen=${encodeURIComponent(startSfen)}`)}>⌕ Analyze</button>
          <button className="btn" onClick={() => { stopEngines(); onNew(); }}>＋ New game</button>
        </div>
      </aside>
      {showResult && game.result && (
        <div className="modal-bg" onClick={() => setShowResult(false)}>
          <div className="modal result-modal" onClick={(e) => e.stopPropagation()}>
            <h2>{game.result.winner === null ? 'Draw' : userColor === null ? `${names[game.result.winner]} wins!` : game.result.winner === userColor ? 'You win! 🎉' : 'You lost'}</h2>
            <p>{describeResult(game.result, names)}</p>
            {ratingDelta !== null && <p className={`rating-delta ${ratingDelta >= 0 ? 'up' : 'down'}`}>Rating {Math.round(progress.get().playRating)} ({ratingDelta >= 0 ? '+' : ''}{ratingDelta})</p>}
            {rated && ratingDelta === null && userColor !== null && <p className="muted small">Unrated (hint or takeback used, or game too short).</p>}
            {userColor !== null && game.result.winner !== userColor && <p className="muted">Every loss is a lesson. Review the game to find the turning point.</p>}
            <div className="row">
              <button className="btn primary" onClick={() => navigate(`/analysis?game=${gameId.current}&review=1`)}>Review game</button>
              {opp === 'cpu' && !customSfen && <button className="btn" onClick={() => rematch(level)}>↻ Rematch</button>}
              {opp === 'cpu' && !customSfen && userColor !== null && game.result.winner === userColor && level < BOTS.length && (
                <button className="btn" onClick={() => rematch(level + 1)}>Next: {BOTS[level].name} →</button>
              )}
              <button className="btn" onClick={() => { stopEngines(); onNew(); }}>New game</button>
              <button className="btn" onClick={() => setShowResult(false)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
