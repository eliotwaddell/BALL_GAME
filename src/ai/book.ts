import { Position, STARTPOS } from '../shogi/position';
import { parseLegalUsi } from '../shogi/notation';
import { bookMoves } from '../learn/openings';

const sfensBefore = (moves: string[]) => {
  const pos = Position.fromSfen(STARTPOS);
  return moves.map((u) => { const s = pos.toSfen(); pos.makeMove(parseLegalUsi(pos, u)!); return s; });
};

/** A random book move for this position, or null when out of book. */
export function pickBookMove(sfen: string): string | null {
  const list = bookMoves(sfen, sfensBefore);
  return list.length ? list[Math.floor(Math.random() * list.length)] : null;
}
