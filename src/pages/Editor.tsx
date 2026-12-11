import { useMemo, useState } from 'react';
import { Board } from '../ui/Board';
import { PieceSvg } from '../ui/Piece';
import {
  Position, STARTPOS, SENTE, GOTE, Color, K, R, B, G, S, N, L, P, PROMOTE, UNPROMOTE, HAND_TYPES,
  canPromoteType, isPromoted, isDeadSquare,
} from '../shogi/position';
import { parseLegalUsi, moveToWestern, PIECE_NAME } from '../shogi/notation';
import { fillDefenderHand } from '../shogi/tsume';
import { Engine as JsEngine } from '../ai/engine';
import { settings } from '../store';
import { navigate } from '../router';

const PALETTE = [K, R, B, G, S, N, L, P];
const LIMIT: Record<number, number> = { [K]: 1, [R]: 2, [B]: 2, [G]: 4, [S]: 4, [N]: 4, [L]: 4, [P]: 18 };
type Tool = { kind: 'piece'; type: number; color: Color } | { kind: 'erase' };

function validate(pos: Position): string[] {
  const issues: string[] = [];
  const count: Record<number, number> = {};
  const kings = [0, 0];
  const pawnFiles = [new Set<number>(), new Set<number>()];
  for (let sq = 0; sq < 81; sq++) {
    const p = pos.board[sq];
    if (!p) continue;
    const c = p > 0 ? 0 : 1, t = Math.abs(p);
    if (t === K) kings[c]++;
    else count[UNPROMOTE[t]] = (count[UNPROMOTE[t]] ?? 0) + 1;
    if (t === P) {
      if (pawnFiles[c].has(sq % 9)) issues.push(`Nifu: two ${c ? 'Gote' : 'Sente'} pawns on file ${9 - (sq % 9)}.`);
      pawnFiles[c].add(sq % 9);
    }
    if (isDeadSquare(c as Color, t, sq)) issues.push(`${PIECE_NAME[t]} on ${9 - (sq % 9)}${'abcdefghi'[Math.floor(sq / 9)]} can never move.`);
  }
  for (const c of [0, 1]) for (const t of HAND_TYPES) count[t] = (count[t] ?? 0) + pos.hands[c][t];
  for (const t of HAND_TYPES) if ((count[t] ?? 0) > LIMIT[t]) issues.push(`Too many ${PIECE_NAME[t]}s (${count[t]}/${LIMIT[t]}).`);
  if (kings[1] !== 1) issues.push('Gote needs exactly one King.');
  if (kings[0] > 1) issues.push('Sente has more than one King.');
  const them = (pos.side ^ 1) as Color;
  if (pos.kingSq[them] >= 0 && pos.inCheck(them)) issues.push('The side NOT to move is in check.');
  return [...new Set(issues)];
}

export function Editor({ params }: { params: URLSearchParams }) {
  const st = settings.use();
  const [sfen, setSfen] = useState(() => {
    try { return Position.fromSfen(params.get('sfen') ?? STARTPOS).toSfen(); } catch { return STARTPOS; }
  });
  const [tool, setTool] = useState<Tool>({ kind: 'piece', type: P, color: SENTE });
  const [sfenInput, setSfenInput] = useState('');
  const [solving, setSolving] = useState<string | null>(null);
  const [solution, setSolution] = useState<string[] | null>(null);
  const worker = useMemo(() => new JsEngine(), []);
  const pos = useMemo(() => Position.fromSfen(sfen), [sfen]);
  const issues = useMemo(() => validate(pos), [pos]);

  const commit = (p: Position) => { p.setSfen(p.toSfen()); setSfen(p.toSfen()); setSolution(null); setSolving(null); };

  const onSquare = (sq: number, button: number) => {
    const p = pos.clone();
    const cur = p.board[sq];
    if (button === 2 || tool.kind === 'erase') { p.board[sq] = 0; commit(p); return; }
    const sign = tool.color === SENTE ? 1 : -1;
    // clicking the same piece again cycles: unpromoted -> promoted -> other colour -> empty
    if (cur && Math.abs(UNPROMOTE[Math.abs(cur)]) === tool.type && Math.sign(cur) === sign) {
      const t = Math.abs(cur);
      if (canPromoteType(t)) p.board[sq] = sign * PROMOTE[t];
      else p.board[sq] = -cur;
    } else if (cur && isPromoted(Math.abs(cur)) && UNPROMOTE[Math.abs(cur)] === tool.type && Math.sign(cur) === sign) {
      p.board[sq] = -sign * tool.type;
    } else if (cur && UNPROMOTE[Math.abs(cur)] === tool.type && Math.sign(cur) === -sign) {
      p.board[sq] = 0;
    } else {
      if (tool.type === K) for (let i = 0; i < 81; i++) if (p.board[i] === sign * K) p.board[i] = 0;
      p.board[sq] = sign * tool.type;
    }
    commit(p);
  };

  const setHand = (c: Color, t: number, d: number) => {
    const p = pos.clone();
    p.hands[c][t] = Math.max(0, Math.min(LIMIT[t], p.hands[c][t] + d));
    commit(p);
  };

  const preset = (kind: 'start' | 'kings' | 'tsume' | 'clear') => {
    if (kind === 'start') { setSfen(STARTPOS); return; }
    if (kind === 'kings') { setSfen('4k4/9/9/9/9/9/9/9/4K4 b - 1'); return; }
    if (kind === 'tsume') { const p = Position.fromSfen('4k4/9/9/9/9/9/9/9/9 b - 1'); fillDefenderHand(p, SENTE); setSfen(p.toSfen()); return; }
    setSfen('9/9/9/9/9/9/9/9/9 b - 1');
  };

  const solve = async () => {
    setSolving('Searching with df-pn…');
    setSolution(null);
    const r = await worker.dfpn(sfen, 800_000);
    if (r.status === 'mate') {
      const p = Position.fromSfen(sfen);
      const labels: string[] = [];
      for (const u of r.line) { const m = parseLegalUsi(p, u); if (m === null) break; labels.push(moveToWestern(p, m)); p.makeMove(m); }
      setSolving(`Mate in ${Math.ceil(r.line.length / 2)} (${Math.round(r.nodes / 1000)}k nodes): ${labels.join('  ')}`);
      setSolution(r.line);
    } else if (r.status === 'nomate') setSolving('No forced mate: the attacker runs out of checks.');
    else setSolving(`Undecided after ${Math.round(r.nodes / 1000)}k nodes.`);
  };

  const handRow = (c: Color) => (
    <div className="ed-hand">
      <b>{c === SENTE ? '☗ Sente' : '☖ Gote'} hand</b>
      <div className="ed-hand-grid">
        {HAND_TYPES.map((t) => (
          <div key={t} className="ed-hand-item">
            <PieceSvg type={t} gote={c === GOTE} style={st.pieceStyle} size={30} />
            <button className="btn small" onClick={() => setHand(c, t, -1)}>−</button>
            <span>{pos.hands[c][t]}</span>
            <button className="btn small" onClick={() => setHand(c, t, 1)}>＋</button>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="play-layout">
      <div className="board-col">
        <Board sfen={sfen} onSquareClick={onSquare} />
        <p className="muted small center">Click to place · click again to promote / switch side · right-click to remove</p>
      </div>
      <aside className="side-col">
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Board editor</h2>
          <div className="palette">
            {[SENTE, GOTE].map((c) => (
              <div key={c} className="palette-row">
                {PALETTE.map((t) => {
                  const on = tool.kind === 'piece' && tool.type === t && tool.color === c;
                  return (
                    <button key={t} className={`pal ${on ? 'on' : ''}`} title={`${c ? 'Gote' : 'Sente'} ${PIECE_NAME[t]}`} onClick={() => setTool({ kind: 'piece', type: t, color: c as Color })}>
                      <PieceSvg type={t} gote={c === GOTE} style={st.pieceStyle} size={34} />
                    </button>
                  );
                })}
              </div>
            ))}
            <button className={`btn small ${tool.kind === 'erase' ? 'primary' : ''}`} onClick={() => setTool({ kind: 'erase' })}>⌫ Eraser</button>
          </div>
          <h3>Side to move</h3>
          <div className="seg">
            <button className={pos.side === SENTE ? 'on' : ''} onClick={() => { const p = pos.clone(); p.side = SENTE; commit(p); }}>☗ Sente</button>
            <button className={pos.side === GOTE ? 'on' : ''} onClick={() => { const p = pos.clone(); p.side = GOTE; commit(p); }}>☖ Gote</button>
          </div>
          <h3>Presets</h3>
          <div className="row" style={{ marginTop: 0 }}>
            <button className="btn small" onClick={() => preset('start')}>Start position</button>
            <button className="btn small" onClick={() => preset('kings')}>Kings only</button>
            <button className="btn small" onClick={() => preset('tsume')}>Tsume template</button>
            <button className="btn small" onClick={() => preset('clear')}>Clear</button>
            <button className="btn small" onClick={() => { const p = pos.clone(); fillDefenderHand(p, SENTE); commit(p); }} title="Tsume convention">Gote gets leftover pieces</button>
          </div>
        </div>
        <div className="card">{handRow(SENTE)}{handRow(GOTE)}</div>
        <div className="card">
          {issues.length ? <div className="feedback bad">{issues.map((i) => <div key={i}>⚠ {i}</div>)}</div> : <div className="feedback good">Position is legal.</div>}
          <div className="btn-grid">
            <button className="btn primary" disabled={issues.length > 0} onClick={() => navigate(`/analysis?sfen=${encodeURIComponent(sfen)}`)}>⌕ Analyze</button>
            <button className="btn" disabled={issues.length > 0} onClick={solve}>☠ Solve tsume</button>
            <button className="btn" disabled={issues.length > 0 || pos.kingSq[0] < 0} onClick={() => navigate(`/play?start=1&vs=cpu&level=5&sfen=${encodeURIComponent(sfen)}&color=${pos.side === SENTE ? 'b' : 'w'}`)}>☗ Play it</button>
          </div>
          {solving && <div className="feedback">{solving}</div>}
          {solution && <button className="btn small" onClick={() => navigate(`/analysis?sfen=${encodeURIComponent(sfen)}&usi=${encodeURIComponent(solution.join(' '))}`)}>Step through the solution →</button>}
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>SFEN</h3>
          <code className="sfen">{sfen}</code>
          <div className="row">
            <input className="text-input" value={sfenInput} onChange={(e) => setSfenInput(e.target.value)} placeholder="Paste an SFEN…" />
            <button className="btn small" onClick={() => { try { setSfen(Position.fromSfen(sfenInput).toSfen()); setSfenInput(''); } catch { setSolving('That SFEN could not be parsed.'); } }}>Load</button>
            <button className="btn small" onClick={() => navigator.clipboard?.writeText(sfen)}>Copy</button>
          </div>
        </div>
      </aside>
    </div>
  );
}
