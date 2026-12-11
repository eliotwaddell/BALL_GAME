import type { ReactElement } from "react";
import { STEPS, SLIDES, N, K, isPromoted } from '../shogi/position';
import { PIECE_KANJI, PIECE_LETTER } from '../shogi/notation';
import type { PieceStyle } from '../store';

const DR = [-1, -1, -1, 0, 0, 1, 1, 1];
const DC = [-1, 0, 1, -1, 1, -1, 0, 1];

/** Movement guide marks, drawn from the owner's perspective (up = forward). */
function Guide({ t }: { t: number }) {
  const marks: ReactElement[] = [];
  const cx = 50, cy = 52;
  for (const d of STEPS[t]) {
    const x = cx + DC[d] * 27, y = cy + DR[d] * 28;
    marks.push(<circle key={'s' + d} cx={x} cy={y} r={4.2} className="guide-dot" />);
  }
  for (const d of SLIDES[t]) {
    const x1 = cx + DC[d] * 20, y1 = cy + DR[d] * 21;
    const x2 = cx + DC[d] * 31, y2 = cy + DR[d] * 33;
    marks.push(<line key={'l' + d} x1={x1} y1={y1} x2={x2} y2={y2} className="guide-line" />);
  }
  if (t === N) {
    marks.push(<circle key="n1" cx={22} cy={9} r={4.5} className="guide-ring" />);
    marks.push(<circle key="n2" cx={78} cy={9} r={4.5} className="guide-ring" />);
  }
  return <g className="guide">{marks}</g>;
}

const SHORT: Record<number, string> = { 9: 'T', 10: '+L', 11: '+N', 12: '+S', 13: 'H', 14: 'D' };

export function PieceSvg({ type, gote, style, size }: { type: number; gote: boolean; style: PieceStyle; size?: number | string }) {
  const promoted = isPromoted(type);
  const kanji = type === K && gote ? '王' : PIECE_KANJI[type];
  const letter = SHORT[type] ?? PIECE_LETTER[type];
  const guide = style !== 'classic';
  const big = style === 'western' ? letter : kanji;
  const scale = type === K ? 1 : type >= 9 || type <= 4 ? 0.92 : 0.96;
  return (
    <svg viewBox="0 0 100 100" width={size ?? '100%'} height={size ?? '100%'} className={`piece ${gote ? 'gote' : 'sente'}`}
      style={{ transform: gote ? 'rotate(180deg)' : undefined }} aria-label={`${gote ? 'Gote' : 'Sente'} ${letter}`}>
      <g transform={`translate(50 52) scale(${scale}) translate(-50 -52)`}>
        <path d="M50 5 L79 17 L90 96 L10 96 L21 17 Z" className="koma" />
        {guide && <Guide t={type} />}
        <text x="50" y={style === 'western' ? 64 : guide ? 63 : 68} textAnchor="middle"
          className={`koma-text ${promoted ? 'promoted' : ''} ${style === 'western' ? 'latin' : ''}`}
          fontSize={style === 'western' ? (big.length > 1 ? 30 : 38) : kanji.length > 1 ? 26 : guide ? 34 : 48}>
          {big}
        </text>
        {style === 'guided' && (
          <text x="50" y="94" textAnchor="middle" className={`koma-sub ${promoted ? 'promoted' : ''}`} fontSize="13">{letter}</text>
        )}
      </g>
    </svg>
  );
}
