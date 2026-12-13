import { Position, STARTPOS, SENTE, K, G, S, N, L, R, sqFrom, colOf } from '../shogi/position';
import { parseLegalUsi } from '../shogi/notation';

/**
 * Castle builder: from the starting position, move only your own pieces (the opponent
 * passes) until the castle stands. `solution` is one verified way to build it; its length
 * is the par.
 */
export interface Castle {
  id: string;
  name: string;
  jp: string;
  family: 'Static Rook' | 'Ranging Rook';
  blurb: string;
  /** Pieces that must stand on these squares (file, rank, type). */
  target: [number, number, number][];
  /** Extra condition, e.g. the rook must have left the right side. */
  extra?: { label: string; test: (pos: Position) => boolean };
  solution: string[];
  tips: string[];
}

const rookSwung = {
  label: 'Rook swung to the left side (file 5 or higher)',
  test: (pos: Position) => {
    for (let sq = 0; sq < 81; sq++) {
      const p = pos.board[sq];
      if (p === R) return 9 - colOf(sq) >= 5; // sente rook, unpromoted
    }
    return false;
  },
};

export const CASTLES: Castle[] = [
  {
    id: 'funa', name: 'Boat castle', jp: '舟囲い', family: 'Static Rook',
    blurb: 'The quickest Static Rook castle: the king steps two squares to the left and a gold slides over. Light, fast, and the base for stronger castles later.',
    target: [[7, 8, K], [6, 9, G], [5, 8, G], [7, 9, S]],
    solution: ['5i6h', '6h7h', '4i5h'],
    tips: ['The king walks left, away from where your rook will attack.', 'The gold on 4i moves to 5h to guard the king\'s right side.'],
  },
  {
    id: 'mino', name: 'Mino castle', jp: '美濃囲い', family: 'Ranging Rook',
    blurb: 'The classic Ranging Rook castle. Swing the rook left, tuck the king into 2h, and lock it in with a silver and two golds. Famously hard to break from the side.',
    target: [[2, 8, K], [3, 8, S], [4, 9, G], [5, 8, G]],
    extra: rookSwung,
    solution: ['2h6h', '5i4h', '4h3h', '3h2h', '3i3h', '6i5h'],
    tips: ['Move the rook first: the king needs its squares.', 'The king walks right, then the silver from 3i steps up to 3h beside it.', 'The gold from 6i comes over to 5h; the gold on 4i stays home.'],
  },
  {
    id: 'furi-anaguma', name: 'Ranging Rook Anaguma', jp: '振り飛車穴熊', family: 'Ranging Rook',
    blurb: '"Bear in the hole": the king hides in the corner behind the lance. Slow to build, but almost impossible to check, so you can attack recklessly.',
    target: [[1, 9, K], [1, 8, L], [2, 9, N], [2, 8, S], [3, 9, G]],
    extra: rookSwung,
    solution: ['2h6h', '1i1h', '5i4h', '4h3h', '3h2h', '2h1i', '3i2h', '4i3i'],
    tips: ['Lift the lance one square to open the corner.', 'The king walks all the way to 1i.', 'Close the lid: silver to 2h, gold to 3i.'],
  },
  {
    id: 'i-anaguma', name: 'Static Rook Anaguma', jp: '居飛車穴熊', family: 'Static Rook',
    blurb: 'The mirror image on the left side, used by Static Rook players against Ranging Rook. The bishop has to get out of the way first.',
    target: [[9, 9, K], [9, 8, L], [8, 8, S], [7, 9, G]],
    solution: ['7g7f', '8h7g', '9i9h', '5i6h', '6h7h', '7h8h', '8h9i', '7i8h', '6i7i'],
    tips: ['Push the 7th-file pawn so the bishop can step up to 7g.', 'Lift the lance, march the king into 9i.', 'Silver to 8h and gold to 7i close the hole.'],
  },
  {
    id: 'yagura', name: 'Yagura', jp: '矢倉', family: 'Static Rook',
    blurb: 'The "fortress". The king sits on 8h behind a wall of gold, silver, gold with pawns on 7f and 6f. Slow and solid, the main line of classical shogi for centuries.',
    target: [[8, 8, K], [7, 8, G], [7, 7, S], [6, 7, G]],
    extra: { label: 'Pawns on 7f and 6f', test: (pos) => pos.board[sqFrom(7, 6)] === 1 && pos.board[sqFrom(6, 6)] === 1 },
    solution: ['7g7f', '6g6f', '7i6h', '6h7g', '8h7i', '7i6h', '6i7h', '5i6i', '6i7i', '7i8h', '4i5h', '5h6g'],
    tips: ['Pawns to 7f and 6f make room for the silver and gold.', 'The silver goes 7i → 6h → 7g.', 'The bishop has to leave 8h before the king can move in.', 'Finish with the gold from 4i: 5h, then 6g.'],
  },
];

/** The position the user plays in: start position, sente to move forever. */
export const castleStart = () => STARTPOS;

/** Play a move for sente and hand the turn straight back to sente (the opponent passes). */
export function playCastleMove(sfen: string, usi: string): string | null {
  const pos = Position.fromSfen(sfen);
  const m = parseLegalUsi(pos, usi);
  if (m === null) return null;
  pos.makeMove(m);
  return withSente(pos.toSfen());
}

export function withSente(sfen: string): string {
  const parts = sfen.split(' ');
  parts[1] = 'b';
  return parts.join(' ');
}

export function castleDone(c: Castle, pos: Position): boolean {
  return c.target.every(([f, r, t]) => pos.board[sqFrom(f, r)] === t) && (!c.extra || c.extra.test(pos));
}

export const castleMet = (pos: Position, [f, r, t]: [number, number, number]) => pos.board[sqFrom(f, r)] === t;
export const SENTE_ONLY = SENTE;
export const PIECE_KIND = { K, G, S, N, L };
