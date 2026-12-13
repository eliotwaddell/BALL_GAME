import type { ReactElement } from "react";
import { STEPS, SLIDES, N, K, isPromoted } from '../shogi/position';
import { PIECE_KANJI, PIECE_LETTER } from '../shogi/notation';
import type { PieceStyle } from '../store';

const DR = [-1, -1, -1, 0, 0, 1, 1, 1];
const DC = [-1, 0, 1, -1, 1, -1, 0, 1];
/** Where each direction's marker sits, hugging the inside of the koma outline. */
const ANCHOR: [number, number][] = [[31, 27], [50, 17], [69, 27], [20, 55], [80, 55], [22, 86], [50, 88], [78, 86]];

/** A small wedge pointing along (dx, dy), centred on (x, y). */
function wedge(x: number, y: number, dx: number, dy: number, len = 5.2, half = 4.4) {
  const n = Math.hypot(dx, dy); const ux = dx / n, uy = dy / n;
  const tx = x + ux * len, ty = y + uy * len;
  const bx = x - ux * len * 0.55, by = y - uy * len * 0.55;
  return `M${tx.toFixed(1)} ${ty.toFixed(1)} L${(bx - uy * half).toFixed(1)} ${(by + ux * half).toFixed(1)} L${(bx + uy * half).toFixed(1)} ${(by - ux * half).toFixed(1)} Z`;
}
/** Open chevron (for sliding moves), tip at (x, y). */
function chevron(x: number, y: number, dx: number, dy: number, len = 4.6, half = 4.6) {
  const n = Math.hypot(dx, dy); const ux = dx / n, uy = dy / n;
  const bx = x - ux * len, by = y - uy * len;
  return `M${(bx - uy * half).toFixed(1)} ${(by + ux * half).toFixed(1)} L${x.toFixed(1)} ${y.toFixed(1)} L${(bx + uy * half).toFixed(1)} ${(by - ux * half).toFixed(1)}`;
}

/** Movement guide, drawn from the owner's perspective (up = forward):
 *  a solid wedge = one step that way, a double chevron = any distance that way. */
function Guide({ t }: { t: number }) {
  const marks: ReactElement[] = [];
  for (const d of STEPS[t]) {
    const [x, y] = ANCHOR[d];
    marks.push(<path key={'s' + d} d={wedge(x, y, DC[d], DR[d])} className="guide-step" />);
  }
  for (const d of SLIDES[t]) {
    const [x, y] = ANCHOR[d];
    const ux = DC[d] / Math.hypot(DC[d], DR[d]), uy = DR[d] / Math.hypot(DC[d], DR[d]);
    marks.push(<path key={'l' + d} d={chevron(x + ux * 4, y + uy * 4, DC[d], DR[d]) + chevron(x - ux * 1.5, y - uy * 1.5, DC[d], DR[d])} className="guide-slide" />);
  }
  if (t === N) {
    // The knight jumps two forward and one across: a forked, curving arrow (one stem that
    // splits left and right) so it can't be mistaken for the one-step diagonal wedges.
    marks.push(<path key="nstem" d="M50 31 L50 24.5" className="guide-jump" />);
    for (const sx of [-1, 1]) {
      const ex = 50 + sx * 7, ey = 14.2, cx = 50 + sx * 3.5, cy = 17;
      marks.push(<path key={'nj' + sx} d={`M50 25 C50 20 ${cx} ${cy} ${ex} ${ey}`} className="guide-jump" />);
      const dx = ex - cx, dy = ey - cy, n = Math.hypot(dx, dy);
      marks.push(<path key={'nh' + sx} d={wedge(ex + (dx / n) * 2, ey + (dy / n) * 2, dx, dy, 4.4, 4.2)} className="guide-step" />);
    }
  }
  return <g className="guide">{marks}</g>;
}

/** Two-character names as written on real koma. */
const KANJI2: Record<number, string> = {
  1: '歩兵', 2: '香車', 3: '桂馬', 4: '銀将', 5: '金将', 6: '角行', 7: '飛車', 8: '玉将',
  9: 'と', 10: '成香', 11: '成桂', 12: '成銀', 13: '龍馬', 14: '龍王',
};

const SHORT: Record<number, string> = { 9: 'T', 10: '+L', 11: '+N', 12: '+S', 13: 'H', 14: 'D' };

export function PieceSvg({ type, gote, style, size }: { type: number; gote: boolean; style: PieceStyle; size?: number | string }) {
  const promoted = isPromoted(type);
  const kanji = type === K && gote ? '王' : PIECE_KANJI[type];
  const letter = SHORT[type] ?? PIECE_LETTER[type];
  const guide = style === 'guided' || style === 'western';
  const big = style === 'western' ? letter : kanji;
  const scale = type === K ? 1 : type >= 9 || type <= 4 ? 0.92 : 0.96;
  return (
    <svg viewBox="0 0 100 100" width={size ?? '100%'} height={size ?? '100%'} className={`piece ${gote ? 'gote' : 'sente'}`}
      style={{ transform: gote ? 'rotate(180deg)' : undefined }} aria-label={`${gote ? 'Gote' : 'Sente'} ${letter}`}>
      <g transform={`translate(50 52) scale(${scale}) translate(-50 -52)`}>
        <path d="M50 5 L79 17 L90 96 L10 96 L21 17 Z" className="koma" />
        {guide && <Guide t={type} />}
        {style === 'traditional' ? (() => {
          const two = type === K && gote ? '王将' : KANJI2[type];
          if (two.length === 1) return <text x="50" y="70" textAnchor="middle" className={`koma-text ${promoted ? 'promoted' : ''}`} fontSize="46">{two}</text>;
          const fs = type === K ? 30 : 28;
          return (
            <>
              <text x="50" y="49" textAnchor="middle" className={`koma-text ${promoted ? 'promoted' : ''}`} fontSize={fs}>{two[0]}</text>
              <text x="50" y="83" textAnchor="middle" className={`koma-text ${promoted ? 'promoted' : ''}`} fontSize={fs}>{two[1]}</text>
            </>
          );
        })() : <text x="50" y={style === 'western' ? 66 : style === 'guided' ? 62 : 68} textAnchor="middle"
          className={`koma-text ${promoted ? 'promoted' : ''} ${style === 'western' ? 'latin' : ''}`}
          fontSize={style === 'western' ? (big.length > 1 ? 30 : 38) : kanji.length > 1 ? 24 : guide ? 32 : 48}>
          {big}
        </text>}
        {style === 'guided' && (
          <text x="50" y="77.5" textAnchor="middle" className={`koma-sub ${promoted ? 'promoted' : ''}`} fontSize="9.5">{letter}</text>
        )}
      </g>
    </svg>
  );
}
