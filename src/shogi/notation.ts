import {
  Position, Move, isDrop, dropType, moveFrom, moveTo, isPromo, mkMove, mkDrop,
  fileOf, rankOf, sqFrom, SFEN_LETTERS, canPromoteType, inZone, isDeadSquare,
  P, L, N, S, G, B, R, K, PP, PL, PN, PS, H, D, UNPROMOTE,
} from './position';

const RANKS = 'abcdefghi';

export const sqToUsi = (sq: number) => `${fileOf(sq)}${RANKS[rankOf(sq) - 1]}`;
export const usiToSq = (s: string) => sqFrom(+s[0], RANKS.indexOf(s[1]) + 1);

export function moveToUsi(m: Move): string {
  if (isDrop(m)) return `${SFEN_LETTERS[dropType(m)]}*${sqToUsi(moveTo(m))}`;
  return sqToUsi(moveFrom(m)) + sqToUsi(moveTo(m)) + (isPromo(m) ? '+' : '');
}

export function usiToMove(s: string): Move {
  if (s[1] === '*') {
    const t = { P, L, N, S, G, B, R }[s[0].toUpperCase() as 'P'];
    return mkDrop(t, usiToSq(s.slice(2, 4)));
  }
  return mkMove(usiToSq(s.slice(0, 2)), usiToSq(s.slice(2, 4)), s[4] === '+');
}

/** Parse a USI move and confirm it's legal in `pos`. */
export function parseLegalUsi(pos: Position, s: string): Move | null {
  try {
    const m = usiToMove(s);
    return pos.legalMoves().includes(m) ? m : null;
  } catch {
    return null;
  }
}

export const PIECE_LETTER: Record<number, string> = {
  [P]: 'P', [L]: 'L', [N]: 'N', [S]: 'S', [G]: 'G', [B]: 'B', [R]: 'R', [K]: 'K',
  [PP]: '+P', [PL]: '+L', [PN]: '+N', [PS]: '+S', [H]: '+B', [D]: '+R',
};

export const PIECE_NAME: Record<number, string> = {
  [P]: 'Pawn', [L]: 'Lance', [N]: 'Knight', [S]: 'Silver', [G]: 'Gold', [B]: 'Bishop', [R]: 'Rook', [K]: 'King',
  [PP]: 'Tokin', [PL]: 'Promoted Lance', [PN]: 'Promoted Knight', [PS]: 'Promoted Silver', [H]: 'Horse', [D]: 'Dragon',
};

export const PIECE_KANJI: Record<number, string> = {
  [P]: '歩', [L]: '香', [N]: '桂', [S]: '銀', [G]: '金', [B]: '角', [R]: '飛', [K]: '玉',
  [PP]: 'と', [PL]: '杏', [PN]: '圭', [PS]: '全', [H]: '馬', [D]: '龍',
};

/** Western (Hodges-style) notation, e.g. P-7f, Bx2b+, S*5e, G6i-5h. Must be called BEFORE the move is made. */
export function moveToWestern(pos: Position, m: Move): string {
  const to = moveTo(m);
  const dest = sqToUsi(to);
  if (isDrop(m)) return `${PIECE_LETTER[dropType(m)]}*${dest}`;
  const from = moveFrom(m);
  const t = Math.abs(pos.board[from]);
  const capture = pos.board[to] !== 0;
  // disambiguate if another identical piece could move to the same square
  let ambiguous = false;
  for (const o of pos.legalMoves()) {
    if (isDrop(o) || moveTo(o) !== to || moveFrom(o) === from) continue;
    if (Math.abs(pos.board[moveFrom(o)]) === t) { ambiguous = true; break; }
  }
  let s = PIECE_LETTER[t] + (ambiguous ? sqToUsi(from) : '') + (capture ? 'x' : '-') + dest;
  const us = pos.side;
  if (isPromo(m)) s += '+';
  else if (canPromoteType(t) && (inZone(us, from) || inZone(us, to)) && !isDeadSquare(us, t, to)) s += '=';
  return s;
}

const KANJI_NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const WIDE_NUM = ['', '１', '２', '３', '４', '５', '６', '７', '８', '９'];

/** Japanese notation, e.g. ７六歩, 同　銀, ５五角打. Call before the move is made. */
export function moveToJapanese(pos: Position, m: Move, prev: Move | null): string {
  const to = moveTo(m);
  const same = prev !== null && moveTo(prev) === to;
  const dest = same ? '同　' : WIDE_NUM[fileOf(to)] + KANJI_NUM[rankOf(to)];
  if (isDrop(m)) return dest + PIECE_KANJI[dropType(m)] + '打';
  const t = Math.abs(pos.board[moveFrom(m)]);
  let s = dest + PIECE_KANJI[t];
  if (isPromo(m)) s += '成';
  else if (canPromoteType(t) && (inZone(pos.side, moveFrom(m)) || inZone(pos.side, to)) && !isDeadSquare(pos.side, t, to)) s += '不成';
  return s;
}

export const baseType = (t: number) => UNPROMOTE[t];
