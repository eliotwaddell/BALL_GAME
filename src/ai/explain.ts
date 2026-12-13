import { Position, type Move, type Color, P, L, N, S, G, B, R, K, PP, PL, PN, PS, H, D, isDrop, moveTo, moveFrom, isPromo, dropType } from '../shogi/position';
import { parseLegalUsi, PIECE_NAME, sqToUsi } from '../shogi/notation';

/**
 * Turn engine output into a plain-English explanation of a mistake: what the move allows
 * (refutation) and what was better. Pure: works on SFENs and USI strings.
 */
const VALUE: Record<number, number> = { [P]: 1, [L]: 3, [N]: 4, [S]: 5, [G]: 6, [B]: 8, [R]: 10, [K]: 100, [PP]: 6, [PL]: 6, [PN]: 6, [PS]: 6, [H]: 10, [D]: 12 };
const name = (t: number) => PIECE_NAME[t].toLowerCase();
const article = (s: string) => (/^[aeiou]/.test(s) ? 'an ' : 'a ') + s;

/** Squares of `color`'s pieces (value >= minValue) attacked by the other side. */
function attacked(pos: Position, color: Color, minValue: number): Set<number> {
  const out = new Set<number>();
  for (let sq = 0; sq < 81; sq++) {
    const p = pos.board[sq];
    if (p === 0 || (p > 0 ? 0 : 1) !== color) continue;
    if (VALUE[Math.abs(p)] < minValue) continue;
    if (pos.isAttacked(sq, (color ^ 1) as Color)) out.add(sq);
  }
  return out;
}

export interface ExplainInput {
  /** Position before the mistake. */
  before: string;
  played: string;
  /** Engine's best move in `before`. */
  best: string | null;
  /** Engine's best reply after the played move. */
  reply: string | null;
  /** Mate scores, from Sente's point of view (positive = Sente mates), in plies. */
  bestMate: number | null;
  replyMate: number | null;
  fmt: (pos: Position, m: Move) => string;
}

export function explainMistake(x: ExplainInput): string[] {
  const out: string[] = [];
  const pos = Position.fromSfen(x.before);
  const me = pos.side;
  const sign = me === 0 ? 1 : -1;
  const played = parseLegalUsi(pos, x.played);
  if (played === null) return out;
  const movedType = isDrop(played) ? dropType(played) : Math.abs(pos.board[moveFrom(played)]);

  // 1. What the played move allows.
  const after = pos.clone();
  after.makeMove(played);
  const reply = x.reply ? parseLegalUsi(after, x.reply) : null;
  if (reply !== null) {
    const r = x.fmt(after, reply);
    if (x.replyMate !== null && x.replyMate * sign < 0) {
      out.push(`This allows a forced mate: ${r} starts a ${Math.abs(x.replyMate)}-move mating sequence.`);
    } else if (!isDrop(reply) && after.board[moveTo(reply)] !== 0) {
      const t = Math.abs(after.board[moveTo(reply)]);
      const where = sqToUsi(moveTo(reply));
      out.push(moveTo(reply) === moveTo(played)
        ? `Your ${name(t)} on ${where} can simply be taken: ${r}.`
        : `It leaves your ${name(t)} on ${where} exposed, and ${r} takes it.`);
    } else {
      const pre = attacked(after, me, VALUE[S]);
      const post = after.clone();
      post.makeMove(reply);
      const now = attacked(post, me, VALUE[S]);
      const fresh = [...now].filter((sq) => !pre.has(sq));
      const check = post.inCheck(me);
      const freshNames = fresh.filter((sq) => Math.abs(post.board[sq]) !== K).map((sq) => `${name(Math.abs(post.board[sq]))} on ${sqToUsi(sq)}`);
      if (check && freshNames.length >= 1) out.push(`Then ${r} gives check and hits your ${freshNames.join(' and ')} at the same time.`);
      else if (freshNames.length >= 2) out.push(`Then ${r} forks your ${freshNames.join(' and ')}.`);
      else if (check) out.push(`It lets your opponent start an attack on your king with ${r}.`);
      else out.push(`Your opponent's strongest answer is ${r}.`);
    }
  }

  // 2. What was better.
  const best = x.best ? parseLegalUsi(pos, x.best) : null;
  if (best !== null && best !== played) {
    const b = x.fmt(pos, best);
    const capt = !isDrop(best) ? Math.abs(pos.board[moveTo(best)]) : 0;
    const bp = pos.clone();
    bp.makeMove(best);
    if (x.bestMate !== null && x.bestMate * sign > 0) out.push(`${b} was a forced mate in ${x.bestMate}!`);
    else if (capt) out.push(`Instead, ${b} wins ${article(name(capt))}.`);
    else if (bp.inCheck()) out.push(`Instead, ${b} with check was stronger.`);
    else if (isPromo(best)) out.push(`Instead, ${b} promotes and was stronger.`);
    else if (isDrop(best)) out.push(`Instead, dropping ${article(name(dropType(best)))} with ${b} was stronger.`);
    else out.push(`Better was ${b}.`);
  }
  if (!out.length) out.push(`That ${name(movedType)} move gives away part of your advantage.`);
  return out;
}
