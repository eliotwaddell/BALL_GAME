import { Position, Color, K } from './position';

/** Squares of `color`'s pieces (not the king) that the opponent attacks and nobody defends. */
export function hangingPieces(pos: Position, color: Color): number[] {
  const out: number[] = [];
  const opp = (color ^ 1) as Color;
  for (let sq = 0; sq < 81; sq++) {
    const p = pos.board[sq];
    if (!p || (p > 0) !== (color === 0) || Math.abs(p) === K) continue;
    if (pos.isAttacked(sq, opp) && !pos.isAttacked(sq, color)) out.push(sq);
  }
  return out;
}
