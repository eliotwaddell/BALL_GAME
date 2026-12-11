import { Position, moveTo, SENTE } from '../shogi/position';
import { usiToSq } from '../shogi/notation';

/** Force sente to move (lessons let the student move repeatedly). */
export function forceSente(sfen: string): string {
  const p = Position.fromSfen(sfen);
  p.side = SENTE;
  p.recomputeHash();
  return p.toSfen();
}

/** Minimum moves to collect all stars (BFS). Returns -1 if impossible within the limit. */
export function minStarMoves(sfen: string, stars: string[], limit = 8): number {
  const starSq = stars.map(usiToSq);
  const full = (1 << starSq.length) - 1;
  const start = Position.fromSfen(forceSente(sfen));
  let frontier: { sfen: string; got: number }[] = [{ sfen: start.toSfen(false), got: 0 }];
  const seen = new Set([frontier[0].sfen + '|0']);
  for (let depth = 1; depth <= limit; depth++) {
    const next: typeof frontier = [];
    for (const node of frontier) {
      const pos = Position.fromSfen(node.sfen + ' 1');
      for (const m of pos.legalMoves()) {
        const to = moveTo(m);
        let got = node.got;
        const i = starSq.indexOf(to);
        if (i >= 0) got |= 1 << i;
        if (got === full) return depth;
        pos.makeMove(m);
        pos.side = SENTE;
        pos.recomputeHash();
        const s = pos.toSfen(false);
        pos.side = 1;
        pos.recomputeHash();
        pos.unmakeMove();
        const k = s + '|' + got;
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ sfen: s, got });
      }
    }
    frontier = next;
    if (frontier.length > 200000) return -1;
  }
  return -1;
}
