import { useMemo, useState } from 'react';
import { Board } from '../ui/Board';
import { MoveList } from '../ui/MoveList';
import { Game, type GameResult } from '../shogi/game';
import { SENTE, GOTE, STARTPOS, type Color, type Move } from '../shogi/position';
import { usiToMove } from '../shogi/notation';
import { createStore } from '../store';
import { playClack } from '../sound';
import { speakMove } from '../voice';
import { navigate } from '../router';

/**
 * Play a friend by link: the whole game lives in the URL, so there is no server.
 * Each move produces a new link to send back. Whoever first opens a link on a device
 * takes the side to move, and that device remembers its colour for the rest of the game.
 */
const seats = createStore('friend', { games: {} as Record<string, Color> });

interface Link { g: string; moves: string[]; names: [string, string]; resigned: Color | null }

function parse(params: URLSearchParams): Link | null {
  const g = params.get('g');
  if (!g) return null;
  const m = params.get('m');
  const r = params.get('r');
  return {
    g, moves: m ? m.split('.').filter(Boolean) : [],
    names: [params.get('n1') || 'Sente', params.get('n2') || 'Gote'],
    resigned: r === 'b' ? SENTE : r === 'w' ? GOTE : null,
  };
}

function toUrl(l: Link): string {
  const q = new URLSearchParams({ g: l.g });
  if (l.moves.length) q.set('m', l.moves.join('.'));
  if (l.names[0] !== 'Sente') q.set('n1', l.names[0]);
  if (l.names[1] !== 'Gote') q.set('n2', l.names[1]);
  if (l.resigned !== null) q.set('r', l.resigned === SENTE ? 'b' : 'w');
  return `${location.origin}${location.pathname}#/friend?${q.toString().replace(/%2F/g, '/')}`;
}

function buildGame(l: Link): Game {
  const game = new Game(STARTPOS);
  for (const u of l.moves) {
    let m: Move;
    try { m = usiToMove(u); } catch { break; }
    if (game.result || !game.legalMoves().includes(m)) break; // ignore a tampered tail
    game.play(m);
  }
  if (!game.result && l.resigned !== null) game.resign(l.resigned);
  return game;
}

function resultText(r: GameResult, names: [string, string]): string {
  if (r.winner === null) return 'Draw by repetition (sennichite).';
  const w = names[r.winner], loser = names[r.winner ^ 1];
  switch (r.reason) {
    case 'checkmate': return `Checkmate. ${w} wins!`;
    case 'resignation': return `${loser} resigned. ${w} wins!`;
    case 'perpetual-check': return `Perpetual check is illegal. ${w} wins.`;
    default: return `${w} wins.`;
  }
}

export function Friend({ params }: { params: URLSearchParams }) {
  const initial = useMemo(() => parse(params), [params]);
  if (!initial) return <Setup />;
  return <FriendGame key={initial.g} initial={initial} />;
}

function Setup() {
  const [name, setName] = useState(() => localStorage.getItem('shogi.moe/friend-name') ?? '');
  const [side, setSide] = useState<'b' | 'w' | 'r'>('b');
  const start = () => {
    const me: Color = side === 'r' ? (Math.random() < 0.5 ? SENTE : GOTE) : side === 'b' ? SENTE : GOTE;
    const g = Math.random().toString(36).slice(2, 10);
    const n = name.trim().slice(0, 20);
    if (n) localStorage.setItem('shogi.moe/friend-name', n);
    seats.set((s) => ({ games: { ...s.games, [g]: me } }));
    const names: [string, string] = me === SENTE ? [n || 'Sente', 'Gote'] : ['Sente', n || 'Gote'];
    const url = toUrl({ g, moves: [], names, resigned: null });
    navigate(url.slice(url.indexOf('#') + 1));
  };
  return (
    <div className="page narrow">
      <div className="card friend-setup">
        <h1>Play a friend</h1>
        <p className="muted">No account, no server. You make a move, send your friend the link, they make theirs and send one back. Works over any chat app, at any pace: a game can last ten minutes or ten days.</p>
        <h3>Your name</h3>
        <input className="text-input" value={name} placeholder="optional" maxLength={20} onChange={(e) => setName(e.target.value)} />
        <h3>You play</h3>
        <div className="seg">
          <button className={side === 'b' ? 'on' : ''} onClick={() => setSide('b')}>☗ Sente (first)</button>
          <button className={side === 'w' ? 'on' : ''} onClick={() => setSide('w')}>☖ Gote</button>
          <button className={side === 'r' ? 'on' : ''} onClick={() => setSide('r')}>Random</button>
        </div>
        <div className="row" style={{ marginTop: 16 }}><button className="btn primary big" onClick={start}>Create game</button></div>
      </div>
    </div>
  );
}

function FriendGame({ initial }: { initial: Link }) {
  const [link, setLink] = useState<Link>(initial);
  const game = useMemo(() => buildGame(link), [link]);
  const s = seats.use();
  const [justMoved, setJustMoved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [names, setNames] = useState(initial.names);

  // Claim a seat the first time this device opens the game.
  let me: Color | null = s.games[link.g] ?? null;
  if (me === null && !game.result) {
    me = game.turn;
    const claim = me;
    queueMicrotask(() => seats.set((st) => (st.games[link.g] === undefined ? { games: { ...st.games, [link.g]: claim } } : {})));
  }
  const myTurn = me !== null && game.turn === me && !game.result;
  const orientation = me ?? SENTE;
  const url = toUrl({ ...link, names });

  const update = (next: Link) => {
    setLink(next);
    const u = toUrl(next);
    history.replaceState(null, '', u.slice(u.indexOf('#')));
  };

  const onMove = (m: Move) => {
    const g2 = buildGame(link);
    const rec = g2.play(m);
    playClack(rec.check ? 'check' : 'move');
    speakMove(rec.japanese, (g2.turn ^ 1) as 0 | 1);
    update({ ...link, names, moves: [...link.moves, rec.usi] });
    setJustMoved(true);
  };
  const takeBack = () => { update({ ...link, moves: link.moves.slice(0, -1) }); setJustMoved(false); };
  const resign = () => { if (me !== null && confirm('Resign this game?')) { update({ ...link, names, resigned: me }); setJustMoved(true); } };
  const setMyName = (n: string) => {
    if (me === null) return;
    const nn: [string, string] = [...names] as [string, string];
    nn[me] = n.slice(0, 20) || (me === SENTE ? 'Sente' : 'Gote');
    setNames(nn);
    localStorage.setItem('shogi.moe/friend-name', n.slice(0, 20));
  };

  const share = async () => {
    const opp = me === null ? 'Your' : names[me ^ 1] === (me === SENTE ? 'Gote' : 'Sente') ? 'Your' : `${names[me ^ 1]}, your`;
    const text = game.result ? `Our shogi game is over: ${resultText(game.result, names)}` : `${opp} move in our shogi game (move ${game.ply + 1}) ☗`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ text, url }); return; }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true); setTimeout(() => setCopied(false), 1800);
    } catch { /* cancelled */ }
  };

  const last = game.records.length ? game.records[game.records.length - 1].move : null;
  const status = game.result ? resultText(game.result, names)
    : myTurn ? `Your move${game.pos.inCheck() ? ' (you are in check!)' : ''}`
    : me === null ? `${names[game.turn]} to move` : `Waiting for ${names[game.turn]}…`;
  const usi = link.moves.join(' ');

  return (
    <div className="play-layout">
      <div className="board-col">
        <div className={`player-tag ${game.turn !== orientation && !game.result ? 'to-move' : ''}`}><span>{orientation === SENTE ? '☖' : '☗'} {names[orientation ^ 1]}</span></div>
        <Board sfen={game.pos.toSfen()} orientation={orientation} lastMove={last} movable={myTurn ? me! : 'none'} onMove={onMove} />
        <div className={`player-tag ${game.turn === orientation && !game.result ? 'to-move' : ''}`}><span>{orientation === SENTE ? '☗' : '☖'} {names[orientation]}{me !== null && ' (you)'}</span></div>
      </div>
      <aside className="side-col">
        <div className="card status-card">
          <div className="status">{status}</div>
          {(justMoved || (!myTurn && me !== null) || game.result) && (
            <div className="friend-share">
              <p className="small">{game.result ? 'Send the final position to your friend:' : justMoved ? 'Now send this link to your friend so they can reply:' : 'Your friend has this game\'s link. Resend it if they lost it:'}</p>
              <div className="row">
                <input className="text-input" readOnly value={url} onFocus={(e) => e.target.select()} />
                <button className="btn primary" onClick={share}>{copied ? 'Copied ✓' : 'Share link'}</button>
              </div>
              {justMoved && !game.result && <button className="btn small" onClick={takeBack}>↶ Take back (before you send)</button>}
            </div>
          )}
          {myTurn && !justMoved && game.ply > 0 && <p className="muted small">Make your move, then you'll get a link to send back.</p>}
          {me === null && !game.result && <p className="muted small">This game is being played on other devices. You're watching.</p>}
        </div>
        <div className="card">
          <MoveList records={game.records} startSfen={STARTPOS} current={game.ply} />
          <div className="row" style={{ marginTop: 10 }}>
            {me !== null && !game.result && <button className="btn" onClick={resign}>⚑ Resign</button>}
            <button className="btn" onClick={() => navigate(`/analysis?usi=${encodeURIComponent(usi)}${game.result && me !== null ? `&review=1&color=${me === SENTE ? 'b' : 'w'}` : ''}&sente=${encodeURIComponent(names[0])}&gote=${encodeURIComponent(names[1])}`)}>⌕ Analyze</button>
            <button className="btn" onClick={() => navigate('/friend')}>＋ New game</button>
          </div>
          {me !== null && (
            <label className="toggle small" style={{ marginTop: 10 }}>Your name&nbsp;
              <input className="text-input" defaultValue={names[me] === (me === SENTE ? 'Sente' : 'Gote') ? '' : names[me]} placeholder="optional" maxLength={20} onBlur={(e) => setMyName(e.target.value.trim())} />
            </label>
          )}
        </div>
      </aside>
    </div>
  );
}
