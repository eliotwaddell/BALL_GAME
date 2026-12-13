import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Position, Move, Color, SENTE, GOTE, HAND_TYPES, DROP_BASE, PROMOTE,
  moveFrom, moveTo, isPromo, isDrop, rowOf, colOf,
} from '../shogi/position';
import { PieceSvg } from './Piece';
import { settings } from '../store';
import { PIECE_NAME } from '../shogi/notation';

export type Mark = 'star' | 'hint' | 'good' | 'bad' | 'focus' | 'threat';
export interface Arrow { from: number; to: number; color?: 'blue' | 'green' | 'red' | 'pink'; dropType?: number }

interface Props {
  sfen: string;
  orientation?: Color;
  /** Which side the user may move. */
  movable?: Color | 'both' | 'none';
  onMove?: (m: Move) => void;
  lastMove?: Move | null;
  marks?: Record<number, Mark>;
  arrows?: Arrow[];
  /** Optional filter: only these moves may be played (lessons). */
  allow?: (m: Move) => boolean;
  showHands?: boolean;
  overlay?: ReactNode;
  coords?: boolean;
  /** Editor mode: raw square clicks (button 0 = left, 2 = right) instead of moves. */
  onSquareClick?: (sq: number, button: number) => void;
}

type Sel = { kind: 'sq'; sq: number } | { kind: 'hand'; t: number };
interface Drag { x: number; y: number; sx: number; sy: number; active: boolean; type: number; gote: boolean; origin: Sel; wasSelected: boolean }

const RANK_LATIN = 'abcdefghi';
const RANK_KANJI = '一二三四五六七八九';

export function Board({
  sfen, orientation = SENTE, movable = 'none', onMove, lastMove, marks, arrows, allow,
  showHands = true, overlay, coords = true, onSquareClick,
}: Props) {
  const st = settings.use();
  const pos = useMemo(() => Position.fromSfen(sfen), [sfen]);
  const canMove = movable === 'both' || movable === pos.side;
  const legal = useMemo(() => {
    if (!canMove) return [] as Move[];
    const ms = pos.legalMoves();
    return allow ? ms.filter(allow) : ms;
  }, [pos, canMove, allow]);
  const [sel, setSel] = useState<Sel | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [promo, setPromo] = useState<{ to: number; moves: Move[]; type: number } | null>(null);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;

  useEffect(() => { setSel(null); setPromo(null); setDrag(null); }, [sfen]);

  const selFrom = sel ? (sel.kind === 'sq' ? sel.sq : DROP_BASE + sel.t) : -1;
  const targets = useMemo(() => {
    const map = new Map<number, Move[]>();
    if (selFrom < 0) return map;
    for (const m of legal) {
      if (moveFrom(m) !== selFrom) continue;
      const to = moveTo(m);
      if (!map.has(to)) map.set(to, []);
      map.get(to)!.push(m);
    }
    return map;
  }, [legal, selFrom]);

  const tryMove = (to: number): boolean => {
    const ms = targets.get(to);
    if (!ms) return false;
    if (ms.length > 1) {
      const from = selFrom;
      const t = from >= DROP_BASE ? from - DROP_BASE : Math.abs(pos.board[from]);
      setPromo({ to, moves: ms, type: t });
      return true;
    }
    setSel(null);
    onMove?.(ms[0]);
    return true;
  };

  const ownsPiece = (sq: number) => {
    const p = pos.board[sq];
    return p !== 0 && (p > 0 ? SENTE : GOTE) === pos.side && canMove;
  };

  const startDrag = (e: React.PointerEvent, origin: Sel, type: number, gote: boolean) => {
    const wasSelected = !!sel && JSON.stringify(sel) === JSON.stringify(origin);
    setSel(origin);
    setDrag({ x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, active: false, type, gote, origin, wasSelected });
  };

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const active = d.active || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6;
      setDrag({ ...d, x: e.clientX, y: e.clientY, active });
    };
    const up = (e: PointerEvent) => {
      const d = dragRef.current;
      setDrag(null);
      if (!d) return;
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-sq]') as HTMLElement | null;
      const sq = el ? Number(el.dataset.sq) : -1;
      if (d.active) {
        if (sq >= 0 && targets.has(sq)) { tryMove(sq); return; }
        if (d.origin.kind === 'sq' && sq === d.origin.sq) return; // dropped back: keep selection
        setSel(null);
      } else if (d.wasSelected) {
        setSel(null);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag !== null, targets]);

  const onSquareDown = (e: React.PointerEvent, sq: number) => {
    if (onSquareClick) { e.preventDefault(); onSquareClick(sq, e.button); return; }
    if (promo) return;
    if (e.button !== 0) return;
    if (targets.has(sq) && !(ownsPiece(sq))) { e.preventDefault(); tryMove(sq); return; }
    if (ownsPiece(sq)) {
      e.preventDefault();
      const p = pos.board[sq];
      startDrag(e, { kind: 'sq', sq }, Math.abs(p), p < 0);
      return;
    }
    setSel(null);
  };

  const onHandDown = (e: React.PointerEvent, color: Color, t: number) => {
    if (promo || !canMove || color !== pos.side || !pos.hands[color][t]) return;
    e.preventDefault();
    startDrag(e, { kind: 'hand', t }, t, color === GOTE);
  };

  const kingInCheck = pos.inCheck() ? pos.kingSq[pos.side] : -1;
  const lastFrom = lastMove != null && !isDrop(lastMove) ? moveFrom(lastMove) : -1;
  const lastTo = lastMove != null ? moveTo(lastMove) : -1;

  const squares: ReactNode[] = [];
  for (let i = 0; i < 81; i++) {
    const sq = orientation === SENTE ? i : 80 - i;
    const p = pos.board[sq];
    const isSel = sel?.kind === 'sq' && sel.sq === sq;
    const isTarget = targets.has(sq);
    const hidden = drag?.active && drag.origin.kind === 'sq' && drag.origin.sq === sq;
    const mark = marks?.[sq];
    const cls = ['sq'];
    if (sq === lastFrom || sq === lastTo) cls.push('last');
    if (isSel) cls.push('sel');
    if (sq === kingInCheck) cls.push('check');
    if (mark) cls.push('mark-' + mark);
    if (isTarget && st.showLegal) cls.push(p ? 'target-cap' : 'target');
    if (isTarget) cls.push('droppable');
    squares.push(
      <div key={sq} className={cls.join(' ')} data-sq={sq} onPointerDown={(e) => onSquareDown(e, sq)}
        onContextMenu={onSquareClick ? (e) => e.preventDefault() : undefined}>
        {mark === 'star' && !p && <span className="star">★</span>}
        {p !== 0 && (
          <div className="pc" style={{ opacity: hidden ? 0.25 : 1 }}>
            <PieceSvg type={Math.abs(p)} gote={(p < 0) !== (orientation === GOTE)} style={st.pieceStyle} />
          </div>
        )}
      </div>,
    );
  }

  const files = Array.from({ length: 9 }, (_, i) => (orientation === SENTE ? 9 - i : i + 1));
  const ranks = Array.from({ length: 9 }, (_, i) => (orientation === SENTE ? i : 8 - i));

  const hand = (color: Color) => {
    const isSide = pos.side === color && canMove;
    return (
      <div className={`hand hand-${color === orientation ? 'bottom' : 'top'} ${isSide ? 'active' : ''}`}>
        <div className="hand-label">{color === SENTE ? '☗' : '☖'} hand</div>
        <div className="hand-pieces">
          {HAND_TYPES.map((t) => {
            const n = pos.hands[color][t];
            if (!n) return null;
            const selected = sel?.kind === 'hand' && sel.t === t && pos.side === color;
            return (
              <div key={t} className={`hand-pc ${selected ? 'sel' : ''}`} title={PIECE_NAME[t]}
                onPointerDown={(e) => onHandDown(e, color, t)}>
                <PieceSvg type={t} gote={color !== orientation} style={st.pieceStyle} />
                {n > 1 && <span className="count">{n}</span>}
              </div>
            );
          })}
          {HAND_TYPES.every((t) => !pos.hands[color][t]) && <div className="hand-empty">—</div>}
        </div>
      </div>
    );
  };

  const center = (sq: number) => {
    const r = rowOf(sq), c = colOf(sq);
    const dr = orientation === SENTE ? r : 8 - r, dc = orientation === SENTE ? c : 8 - c;
    return [dc * 100 + 50, dr * 100 + 50];
  };

  const topColor = (orientation ^ 1) as Color;

  return (
    <div className={`board-wrap ${showHands ? '' : 'no-hands'}`}>
      {showHands && hand(topColor)}
      <div className="board-frame">
        {coords && <div className="files">{files.map((f) => <span key={f}>{f}</span>)}</div>}
        <div className="board-and-ranks">
          <div className="board">
            {squares}
            {arrows && arrows.length > 0 && (
              <svg className="arrows" viewBox="0 0 900 900">
                <defs>
                  {['blue', 'green', 'red', 'pink'].map((c) => (
                    <marker key={c} id={`ah-${c}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
                      <path d="M0,0 L10,5 L0,10 z" className={`arrow-${c}`} />
                    </marker>
                  ))}
                </defs>
                {arrows.map((a, i) => {
                  const [x2, y2] = center(a.to);
                  const c = a.color ?? 'blue';
                  if (a.from < 0) return <circle key={i} cx={x2} cy={y2} r={40} className={`arrow-ring arrow-${c}`} />;
                  const [x1, y1] = center(a.from);
                  const len = Math.hypot(x2 - x1, y2 - y1);
                  const ex = x2 - ((x2 - x1) / len) * 22, ey = y2 - ((y2 - y1) / len) * 22;
                  return <line key={i} x1={x1} y1={y1} x2={ex} y2={ey} className={`arrow arrow-${c}`} markerEnd={`url(#ah-${c})`} />;
                })}
              </svg>
            )}
            {promo && (
              <div className="promo-overlay" onPointerDown={(e) => { if (e.target === e.currentTarget) { setPromo(null); setSel(null); } }}>
                <div className="promo-box">
                  <div className="promo-title">Promote?</div>
                  <div className="promo-choices">
                    {promo.moves.slice().sort((a, b) => Number(isPromo(b)) - Number(isPromo(a))).map((m) => (
                      <button key={m} className="promo-choice" onClick={() => { setPromo(null); setSel(null); onMove?.(m); }}>
                        <PieceSvg type={isPromo(m) ? PROMOTE[promo.type] : promo.type} gote={pos.side !== orientation} style={st.pieceStyle} size={64} />
                        <span>{isPromo(m) ? 'Promote' : 'Stay'}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {overlay}
          </div>
          {coords && (
            <div className="ranks">
              {ranks.map((r) => <span key={r}>{st.notation === 'japanese' ? RANK_KANJI[r] : RANK_LATIN[r]}</span>)}
            </div>
          )}
        </div>
      </div>
      {showHands && hand(orientation)}
      {drag?.active && (
        <div className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
          <PieceSvg type={drag.type} gote={drag.gote !== (orientation === GOTE)} style={st.pieceStyle} />
        </div>
      )}
    </div>
  );
}

