/** The traditional handicap ladder (駒落ち): a teacher gives fewer pieces each time you win. */
export const LADDER: { id: string; name: string; jp: string; note: string }[] = [
  { id: '6p', name: '6-Piece', jp: '六枚落ち', note: 'Your teacher plays with only king, golds, silvers and pawns. Learn to attack with everything.' },
  { id: '4p', name: '4-Piece', jp: '四枚落ち', note: 'The knights come back. Break through on the edge before they can defend.' },
  { id: '2p', name: '2-Piece', jp: '二枚落ち', note: 'The most famous teaching game: no rook, no bishop. Every amateur plays hundreds of these.' },
  { id: 'rook', name: 'Rook', jp: '飛車落ち', note: 'Your teacher gets the bishop back. Their position is now solid; patience wins.' },
  { id: 'bishop', name: 'Bishop', jp: '角落ち', note: 'The rook is back too. Close to a real game.' },
  { id: 'lance', name: 'Lance', jp: '香落ち', note: 'Just one lance missing. Exploit the weak corner.' },
  { id: 'even', name: 'Even game', jp: '平手', note: 'No more help. Beat your teacher on equal terms.' },
];

/** Stages cleared against a given teacher level. `even` counts rated even-game wins. */
export function ladderCleared(level: number, handicapWins: Record<string, number>, botWins: Record<number, number>): number {
  let n = 0;
  for (const s of LADDER) {
    const won = s.id === 'even' ? (botWins[level] ?? 0) > 0 : (handicapWins[`${level}:${s.id}`] ?? 0) > 0;
    if (!won) break;
    n++;
  }
  return n;
}
