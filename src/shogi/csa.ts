import { Position, Move, STARTPOS } from './position';
import { parseLegalUsi } from './notation';

/** CSA piece code -> SFEN letter (uppercase = sente form). */
const CODE: Record<string, string> = {
  FU: 'P', KY: 'L', KE: 'N', GI: 'S', KI: 'G', KA: 'B', HI: 'R', OU: 'K',
  TO: '+P', NY: '+L', NK: '+N', NG: '+S', UM: '+B', RY: '+R',
};
const PROMOTED = new Set(['TO', 'NY', 'NK', 'NG', 'UM', 'RY']);
const RANKS = 'abcdefghi';

/** Initial-position squares for "PI" with removed pieces, e.g. PI82HI22KA. */
const HIRATE: string[][] = (() => {
  const rows = STARTPOS.split(' ')[0].split('/');
  return rows.map((r) => {
    const out: string[] = [];
    for (let i = 0; i < r.length; i++) {
      const c = r[i];
      if (/\d/.test(c)) for (let k = 0; k < +c; k++) out.push('');
      else out.push(c);
    }
    return out;
  });
})();

export interface CsaGame { startSfen: string; moves: Move[]; sente?: string; gote?: string; result?: string }

/** Parse a CSA record (V2.x). Stops at the first illegal or unreadable move. */
export function parseCsa(text: string): CsaGame {
  const lines = text.split(/\r?\n/).flatMap((l) => (l.startsWith("'") ? [] : l.split(','))).map((l) => l.trim()).filter(Boolean);
  const board: string[][] = Array.from({ length: 9 }, () => Array(9).fill(''));
  const hands: Record<'b' | 'w', Record<string, number>> = { b: {}, w: {} };
  let side: 'b' | 'w' = 'b';
  let sente: string | undefined, gote: string | undefined, result: string | undefined;
  let haveBoard = false;
  const moveLines: string[] = [];
  let sideSet = false;
  for (const l of lines) {
    if (l.startsWith('N+')) sente = l.slice(2);
    else if (l.startsWith('N-')) gote = l.slice(2);
    else if (l.startsWith('PI')) {
      HIRATE.forEach((r, i) => r.forEach((c, j) => (board[i][j] = c)));
      for (let i = 2; i + 4 <= l.length; i += 4) {
        const f = +l[i], r = +l[i + 1];
        board[r - 1][9 - f] = '';
      }
      haveBoard = true;
    } else if (/^P[1-9]/.test(l)) {
      const r = +l[1] - 1;
      const body = l.slice(2);
      for (let j = 0; j < 9; j++) {
        const cell = body.slice(j * 3, j * 3 + 3);
        if (cell.length < 3 || cell[0] === ' ' || cell.includes('*')) { board[r][j] = ''; continue; }
        const letter = CODE[cell.slice(1)];
        if (!letter) throw new Error(`bad piece ${cell}`);
        board[r][j] = cell[0] === '+' ? letter : letter.toLowerCase();
      }
      haveBoard = true;
    } else if (/^P[+-]/.test(l)) {
      const who = l[1] === '+' ? 'b' : 'w';
      for (let i = 2; i + 4 <= l.length; i += 4) {
        const sq = l.slice(i, i + 2), code = l.slice(i + 2, i + 4);
        if (sq === '00' && code === 'AL') continue; // "rest of the pieces": unsupported, ignore
        if (sq === '00') hands[who][code] = (hands[who][code] ?? 0) + 1;
        else { const f = +sq[0], r = +sq[1]; const letter = CODE[code]; board[r - 1][9 - f] = who === 'b' ? letter : letter.toLowerCase(); }
      }
      haveBoard = true;
    } else if ((l === '+' || l === '-') && !sideSet) { side = l === '+' ? 'b' : 'w'; sideSet = true; }
    else if (/^[+-]\d{4}[A-Z]{2}/.test(l)) moveLines.push(l);
    else if (l.startsWith('%')) result = l.slice(1);
  }
  let startSfen = STARTPOS;
  if (haveBoard) {
    const rows = board.map((r) => {
      let s = '', e = 0;
      for (const c of r) { if (!c) { e++; continue; } if (e) { s += e; e = 0; } s += c; }
      return s + (e ? e : '');
    });
    const handStr = (['b', 'w'] as const).map((w) => ['HI', 'KA', 'KI', 'GI', 'KE', 'KY', 'FU'].map((c) => {
      const n = hands[w][c] ?? 0; if (!n) return '';
      const letter = w === 'b' ? CODE[c] : CODE[c].toLowerCase();
      return (n > 1 ? n : '') + letter;
    }).join('')).join('');
    startSfen = `${rows.join('/')} ${side} ${handStr || '-'} 1`;
  }
  const pos = Position.fromSfen(startSfen);
  const moves: Move[] = [];
  for (const l of moveLines) {
    const from = l.slice(1, 3), to = l.slice(3, 5), code = l.slice(5, 7);
    const toUsi = `${to[0]}${RANKS[+to[1] - 1]}`;
    let usi: string;
    if (from === '00') usi = `${CODE[code]}*${toUsi}`;
    else {
      const fromUsi = `${from[0]}${RANKS[+from[1] - 1]}`;
      const sqIdx = (+from[1] - 1) * 9 + (9 - +from[0]);
      const wasPromoted = Math.abs(pos.board[sqIdx]) >= 9; // promoted pieces have larger codes
      usi = fromUsi + toUsi + (PROMOTED.has(code) && !wasPromoted ? '+' : '');
    }
    const m = parseLegalUsi(pos, usi);
    if (m === null) break;
    pos.makeMove(m);
    moves.push(m);
  }
  return { startSfen, moves, sente, gote, result };
}
