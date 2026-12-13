import { Position, Move, Color, HAND_TYPES, K, P, UNPROMOTE, SENTE, GOTE, isDrop, dropType } from './position';

/**
 * Tsume-shogi (checkmate problem) solver.
 * Attacker must check on every move; defender may play any legal move.
 * `mateIn(pos, n)` returns true if the side to move can force mate in <= n of its own moves.
 */
export class TsumeSolver {
  private cache = new Map<string, number>(); // key -> proven mate length in attacker moves (or -n = no mate within n)
  nodes = 0;
  limit = 2_000_000;

  checks(pos: Position): Move[] {
    const out: Move[] = [];
    const us = pos.side;
    for (const m of pos.pseudoMoves()) {
      if (isDrop(m) && dropType(m) === P) {
        if (pos.givesCheck(m) && pos.isLegal(m)) out.push(m);
        continue;
      }
      pos.makeMove(m);
      if (pos.inCheck() && !pos.inCheck(us)) out.push(m);
      pos.unmakeMove();
    }
    return out;
  }

  /** Can side to move mate in <= n attacker moves? */
  mateIn(pos: Position, n: number): boolean {
    if (n <= 0) return false;
    const key = pos.key();
    const c = this.cache.get(key);
    if (c !== undefined) {
      if (c > 0 && c <= n) return true;
      if (c < 0 && -c >= n) return false;
    }
    if (++this.nodes > this.limit) throw new Error('tsume search limit');
    let result = false;
    for (const m of this.checks(pos)) {
      pos.makeMove(m);
      const ok = this.allDefensesLose(pos, n - 1);
      pos.unmakeMove();
      if (ok) { result = true; break; }
    }
    this.cache.set(key, result ? n : -n);
    return result;
  }

  /** Defender to move, after a check. True if every defense leads to mate within n attacker moves. */
  allDefensesLose(pos: Position, n: number): boolean {
    const defenses = pos.legalMoves();
    if (defenses.length === 0) return true; // mated
    if (n <= 0) return false;
    for (const d of defenses) {
      pos.makeMove(d);
      const ok = this.mateIn(pos, n);
      pos.unmakeMove();
      if (!ok) return false;
    }
    return true;
  }

  /** Shortest mate length (attacker moves) up to maxN, or 0 if none. */
  solveLength(pos: Position, maxN: number): number {
    for (let n = 1; n <= maxN; n++) if (this.mateIn(pos, n)) return n;
    return 0;
  }

  /** All first moves that keep a forced mate within n attacker moves. */
  winningMoves(pos: Position, n: number): Move[] {
    const out: Move[] = [];
    for (const m of this.checks(pos)) {
      pos.makeMove(m);
      if (this.allDefensesLose(pos, n - 1)) out.push(m);
      pos.unmakeMove();
    }
    return out;
  }

  /** Best (longest-resisting) defense; ties broken by preferring captures/king moves (more natural). */
  bestDefense(pos: Position, maxN: number): Move | null {
    const defenses = pos.legalMoves();
    if (!defenses.length) return null;
    let best = defenses[0], bestLen = -1;
    for (const d of defenses) {
      pos.makeMove(d);
      let len = 0;
      for (let k = 1; k <= maxN; k++) if (this.mateIn(pos, k)) { len = k; break; }
      if (len === 0) len = 99; // escapes (shouldn't happen in a sound tsume)
      pos.unmakeMove();
      if (len > bestLen) { bestLen = len; best = d; }
    }
    return best;
  }
}

/** Tsume convention: the defender holds every piece not on the board or in the attacker's hand. */
export function fillDefenderHand(pos: Position, attacker: Color = SENTE) {
  const total: Record<number, number> = { 1: 18, 2: 4, 3: 4, 4: 4, 5: 4, 6: 2, 7: 2 };
  for (let sq = 0; sq < 81; sq++) {
    const p = pos.board[sq];
    if (!p || Math.abs(p) === K) continue;
    total[UNPROMOTE[Math.abs(p)]]--;
  }
  const def = attacker === SENTE ? GOTE : SENTE;
  for (const t of HAND_TYPES) {
    total[t] -= pos.hands[attacker][t];
    pos.hands[def][t] = Math.max(0, total[t]);
  }
  pos.recomputeHash();
}
