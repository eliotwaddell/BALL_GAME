import { Position, Move, mkMove, mkDrop, sqFrom, fileOf, rankOf, isDrop, moveFrom, STARTPOS, P, L, N, S, G, B, R, K, PP, PL, PN, PS, H, D } from './position';
import { moveToJapanese } from './notation';
import type { Game } from './game';

const WIDE = '０１２３４５６７８９';
const KNUM = '〇一二三四五六七八九';
const PIECES: [string, number][] = [
  ['成香', PL], ['成桂', PN], ['成銀', PS], ['杏', PL], ['圭', PN], ['全', PS],
  ['歩', P], ['香', L], ['桂', N], ['銀', S], ['金', G], ['角', B], ['飛', R], ['玉', K], ['王', K],
  ['と', PP], ['馬', H], ['龍', D], ['竜', D],
];

export const HANDICAP_SFEN: Record<string, string> = {
  平手: STARTPOS,
  香落ち: 'lnsgkgsn1/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1',
  角落ち: 'lnsgkgsnl/1r7/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1',
  飛車落ち: 'lnsgkgsnl/7b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1',
  二枚落ち: 'lnsgkgsnl/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1',
  四枚落ち: '1nsgkgsn1/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1',
  六枚落ち: '2sgkgs2/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1',
};

const num = (ch: string) => {
  let i = WIDE.indexOf(ch); if (i >= 0) return i;
  i = KNUM.indexOf(ch); if (i >= 0) return i;
  i = '0123456789'.indexOf(ch); return i;
};

/** Parse a KIF record. Returns start SFEN + legal moves (stops at the first unparseable/illegal move). */
export function parseKif(text: string): { startSfen: string; moves: Move[]; sente?: string; gote?: string } {
  let startSfen = STARTPOS;
  let sente: string | undefined, gote: string | undefined;
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const h = line.match(/^手合割[：:]\s*(\S+)/);
    if (h && HANDICAP_SFEN[h[1]]) startSfen = HANDICAP_SFEN[h[1]];
    const s = line.match(/^(?:先手|下手)[：:]\s*(.+)$/); if (s) sente = s[1].trim();
    const g = line.match(/^(?:後手|上手)[：:]\s*(.+)$/); if (g) gote = g[1].trim();
  }
  const pos = Position.fromSfen(startSfen);
  const moves: Move[] = [];
  let prevTo = -1;
  for (const raw of lines) {
    const m = raw.match(/^\s*(\d+)\s+(.+)$/);
    if (!m) continue;
    let s = m[2];
    let to: number;
    if (s.startsWith('同')) { to = prevTo; s = s.slice(1).replace(/^[\s　]+/, ''); }
    else {
      const f = num(s[0]), r = num(s[1]);
      if (f < 1 || r < 1) break; // 投了, 中断, etc.
      to = sqFrom(f, r);
      s = s.slice(2);
    }
    const pc = PIECES.find(([name]) => s.startsWith(name));
    if (!pc) break;
    s = s.slice(pc[0].length);
    let move: Move;
    if (s.startsWith('打')) move = mkDrop(pc[1], to);
    else {
      const promote = s.startsWith('成');
      const src = s.match(/\((\d)(\d)\)/);
      if (!src) {
        // drop without 打 (allowed when unambiguous)
        move = mkDrop(pc[1], to);
      } else move = mkMove(sqFrom(+src[1], +src[2]), to, promote);
    }
    if (!pos.legalMoves().includes(move)) break;
    pos.makeMove(move);
    moves.push(move);
    prevTo = to;
  }
  return { startSfen, moves, sente, gote };
}

export function toKif(game: Game, sente = 'Sente', gote = 'Gote'): string {
  const handicap = Object.entries(HANDICAP_SFEN).find(([, s]) => s === game.startSfen)?.[0] ?? '平手';
  const out = [`手合割：${handicap}`, `先手：${sente}`, `後手：${gote}`, '手数----指手---------消費時間--'];
  const pos = Position.fromSfen(game.startSfen);
  let prev: Move | null = null;
  game.records.forEach((r, i) => {
    let j = moveToJapanese(pos, r.move, prev);
    if (!isDrop(r.move)) j += `(${fileOf(moveFrom(r.move))}${rankOf(moveFrom(r.move))})`;
    out.push(`${String(i + 1).padStart(4)} ${j}`);
    pos.makeMove(r.move);
    prev = r.move;
  });
  return out.join('\n') + '\n';
}
