/**
 * A small opening book for the opening trainer and for naming openings in analysis.
 * Each line is a list of USI moves from the standard start position, with optional
 * notes keyed by ply index (0 = sente's first move).
 */
export interface Opening {
  id: string;
  name: string;
  jp: string;
  family: 'static' | 'ranging' | 'double-static';
  /** Side the line is written for (the trainer defaults to playing this side). */
  side: 'sente' | 'gote';
  blurb: string;
  moves: string[];
  /** Index of the ply that defines the opening; a game is only named after it reaches that ply. */
  sig: number;
  notes: Record<number, string>;
}

const m = (s: string) => s.trim().split(/\s+/);

export const OPENINGS: Opening[] = [
  {
    id: 'yagura',
    name: 'Yagura (Fortress)',
    jp: '矢倉',
    family: 'double-static',
    side: 'sente',
    blurb: 'The "main road" of classical shogi. Both sides build the iconic Yagura fortress before any fighting.',
    moves: m('7g7f 8c8d 7i6h 3c3d 6g6f 7a6b 5g5f 5c5d 3i4h 3a4b 4i5h 4a3b 6i7h 5a4a 5i6i 7c7d 5h6g 6a5b 6h7g 4b3c 8h7i 2b3a 3g3f 4c4d'),
    sig: 4,
    notes: {
      0: 'Open the bishop diagonal. The most common first move in shogi.',
      2: 'Silver to 6h: the first brick of the Yagura. It also blocks the bishop exchange.',
      4: 'Pushing the 6th-file pawn closes the bishop diagonal for good. This commits to Yagura.',
      6: 'Central pawn up so the silver and golds have room to climb.',
      10: 'The right gold steps toward the king. In Yagura both golds guard the king.',
      12: 'Left gold to 7h, right under where the king will live.',
      14: 'The king starts walking left. It will settle on 8h.',
      16: 'Gold to 6g: the Yagura wall is taking shape.',
      18: 'Silver to 7g completes the three-piece Yagura front (silver 7g, golds 6g and 7h).',
      20: 'Bishop back to 7i so it can later swing to the 4-6 diagonal and support an attack.',
      22: 'Start preparing the right-side attack with the 3rd-file pawn. Now the real game begins!',
    },
  },
  {
    id: 'shikenbisha',
    name: 'Fourth-File Rook',
    jp: '四間飛車',
    family: 'ranging',
    side: 'sente',
    blurb: 'The most popular Ranging Rook. Simple plan: rook to the 6th file, king into the Mino castle, then counter-attack.',
    moves: m('7g7f 8c8d 6g6f 3c3d 2h6h 8d8e 8h7g 7a6b 5i4h 5a4b 4h3h 4b3b 3h2h 6a5b 3i3h 5c5d 6i5h 4a4b 1g1f 1c1d'),
    sig: 4,
    notes: {
      0: 'Open the bishop line.',
      2: 'Close the diagonal with 6f. Ranging Rook players usually avoid an early bishop trade.',
      4: 'The signature move: rook to the 6th file ("fourth file" counting from your left).',
      6: 'Bishop to 7g defends against the rook pawn push on 8f.',
      8: 'The king runs to the right, where the rook used to be. That side is now quiet.',
      12: 'King to 2h: the Mino castle corner.',
      14: 'Silver to 3h. King 2h, silver 3h, golds 4i and 5h: the Mino castle, famous for being sturdy against side attacks.',
      16: 'Gold to 5h completes the "high" part of Mino.',
      18: 'The edge pawn gives the king an escape square later. A tiny move that wins games.',
    },
  },
  {
    id: 'nakabisha',
    name: 'Central Rook',
    jp: '中飛車',
    family: 'ranging',
    side: 'sente',
    blurb: 'Rook to the middle and push the central pawn. Aggressive and easy to understand.',
    moves: m('7g7f 8c8d 5g5f 8d8e 8h7g 3c3d 2h5h 7a6b 5i4h 5a4b 4h3h 4b3b 3h2h 6c6d 3i3h 6b6c 6i7h 4a4b'),
    sig: 6,
    notes: {
      2: 'Push the central pawn first. The rook will back it up.',
      4: 'Bishop to 7g blocks the rook pawn attack on 8f.',
      6: 'Rook to the centre: the 5th file. Now 5e and an attack on 5c are on the cards.',
      8: 'Castle to the right, like every Ranging Rook.',
      12: 'King in the Mino corner on 2h.',
      14: 'Silver 3h finishes the Mino castle.',
      16: 'Left gold to 7h protects the bishop. With the rook on 5h, this gold stays on the left.',
    },
  },
  {
    id: 'sangenbisha-gote',
    name: 'Third-File Rook (as Gote)',
    jp: '三間飛車',
    family: 'ranging',
    side: 'gote',
    blurb: 'A flexible Ranging Rook for the second player. Rook to 3b, king to the Mino castle on 8b.',
    moves: m('7g7f 3c3d 2g2f 8b3b 2f2e 2b3c 5i6h 5a6b 6h7h 6b7b 5g5f 7b8b 3i4h 7a7b 4h5g 4a5b 9g9f 9c9d'),
    sig: 3,
    notes: {
      1: 'Open your own bishop diagonal.',
      3: 'Rook to 3b straight away. It defends the 3rd file and eyes 3f.',
      5: 'Sente threatened 2d. Bishop to 3c defends the 2nd file.',
      7: 'King heads left, where your rook started.',
      11: 'King to 8b, the Mino corner (mirror of sente\'s 2h).',
      13: 'Silver to 7b. King 8b + silver 7b + golds 6a/5b = Mino.',
      15: 'Gold to 5b strengthens the castle\'s top.',
      17: 'Answer the edge pawn to keep your king\'s escape square.',
    },
  },
  {
    id: 'bogin',
    name: 'Climbing Silver',
    jp: '棒銀',
    family: 'static',
    side: 'sente',
    blurb: 'The first attack every shogi player learns. March the right silver straight up the 2nd file to break through with the rook.',
    moves: m('2g2f 8c8d 2f2e 8d8e 6i7h 4a3b 3i3h 7a7b 3h2g 8e8f 8g8f 8b8f 2g2f 8f8d 2e2d 2c2d 2f2e 3c3d 2e2d'),
    sig: 8,
    notes: {
      0: 'Rook pawn forward: the start of every Static Rook attack.',
      4: 'Gold to 7h guards the bishop and the 8th file.',
      6: 'Silver to 3h, the first step of the climb.',
      8: 'Silver to 2g, right behind the rook pawn.',
      10: 'Gote trades on the 8th file. Take with the pawn.',
      12: 'Silver to 2f. Now silver and rook both hit 2d.',
      14: 'The break! Offer the pawn on 2d.',
      16: 'Silver to 2e: three attackers on 2d (pawn already traded, silver, rook) against two defenders.',
      18: 'Silver takes on 2d. The silver is now deep in enemy territory, a classic Climbing Silver breakthrough.',
    },
  },
  {
    id: 'aigakari',
    name: 'Double Wing Attack',
    jp: '相掛かり',
    family: 'double-static',
    side: 'sente',
    blurb: 'Both players push their rook pawns and trade immediately. Fast, open and tactical.',
    moves: m('2g2f 8c8d 2f2e 8d8e 6i7h 4a3b 2e2d 2c2d 2h2d P*2c 2d2f 8e8f 8g8f 8b8f P*8g 8f8d'),
    sig: 6,
    notes: {
      0: 'Rook pawn.',
      4: 'Gold to 7h first, so the 8th file is defended before the pawn trade.',
      6: 'Pawn trade on 2d!',
      8: 'Rook takes. Now you have a pawn in hand.',
      10: 'Retreat the rook to 2f, a safe, active square.',
      12: 'Gote trades on the other wing. Take.',
      14: 'Drop the pawn back to block the 8th file. Now both sides have traded and the middlegame starts.',
    },
  },
  {
    id: 'kakugawari',
    name: 'Bishop Exchange',
    jp: '角換わり',
    family: 'double-static',
    side: 'sente',
    blurb: 'Swap bishops on move four. Both players then have a bishop to drop: sharp, modern and heavily studied by pros.',
    moves: m('7g7f 8c8d 2g2f 3c3d 6i7h 4a3b 2f2e 8d8e 8h2b+ 3a2b 7i8h 2b3c 3i3h 7a6b 4i5h 6a5b'),
    sig: 8,
    notes: {
      0: 'Open the bishop line.',
      4: 'Gold to 7h defends the bishop so the exchange cannot be forced on your terms.',
      8: 'Bishop takes bishop! Now each side has a bishop in hand.',
      10: 'Silver to 8h to fill the hole the bishop left behind.',
      12: 'Climbing silver formations are common here. Watch out for bishop drops on 4e/6e!',
    },
  },
];

/** Longest book line that is a prefix of the given moves. */
export function detectOpening(usi: string[]): { opening: Opening; depth: number } | null {
  let best: { opening: Opening; depth: number } | null = null;
  for (const o of OPENINGS) {
    let d = 0;
    while (d < usi.length && d < o.moves.length && usi[d] === o.moves[d]) d++;
    if (d > o.sig && (!best || d > best.depth)) best = { opening: o, depth: d };
  }
  return best;
}

/** Position (board + side + hands, no move number) -> book moves that follow it. */
let BOOK: Map<string, string[]> | null = null;
const posKey = (sfen: string) => sfen.split(' ').slice(0, 3).join(' ');

export function bookMoves(sfen: string, build: (moves: string[]) => string[]): string[] {
  if (!BOOK) {
    BOOK = new Map();
    for (const o of OPENINGS) {
      const sfens = build(o.moves); // sfen before each move
      o.moves.forEach((mv, i) => {
        const k = posKey(sfens[i]);
        const list = BOOK!.get(k) ?? [];
        if (!list.includes(mv)) list.push(mv);
        BOOK!.set(k, list);
      });
    }
  }
  return BOOK.get(posKey(sfen)) ?? [];
}
