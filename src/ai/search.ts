import {
  Position, Move, SENTE, GOTE, P, L, N, S, G, B, R, K, PP, PL, PN, PS, H, D,
  HAND_TYPES, isDrop, moveTo, moveFrom, dropType, isPromo, rowOf, colOf,
} from '../shogi/position';
import { moveToUsi } from '../shogi/notation';

// ---- evaluation ----------------------------------------------------------------
export const VALUE: number[] = [];
VALUE[P] = 90; VALUE[L] = 315; VALUE[N] = 405; VALUE[S] = 495; VALUE[G] = 540;
VALUE[B] = 855; VALUE[R] = 990; VALUE[K] = 15000;
VALUE[PP] = 540; VALUE[PL] = 540; VALUE[PN] = 540; VALUE[PS] = 540; VALUE[H] = 945; VALUE[D] = 1395;
const HAND_VALUE: number[] = [];
HAND_VALUE[P] = 105; HAND_VALUE[L] = 350; HAND_VALUE[N] = 440; HAND_VALUE[S] = 560;
HAND_VALUE[G] = 610; HAND_VALUE[B] = 960; HAND_VALUE[R] = 1100;

const DEFENDERS = new Set([G, S, PP, PL, PN, PS]);

/** Static eval from the side-to-move's perspective (centipawns). */
export function evaluate(pos: Position): number {
  const b = pos.board;
  let score = 0; // sente-positive
  const ks = pos.kingSq[SENTE], kg = pos.kingSq[GOTE];
  const ksr = rowOf(ks), ksc = colOf(ks), kgr = rowOf(kg), kgc = colOf(kg);
  let senteShield = 0, goteShield = 0, senteDanger = 0, goteDanger = 0;
  for (let sq = 0; sq < 81; sq++) {
    const p = b[sq];
    if (!p) continue;
    const t = p > 0 ? p : -p;
    const r = rowOf(sq), c = colOf(sq);
    if (p > 0) {
      score += VALUE[t];
      if (t !== K) {
        const dS = Math.max(Math.abs(r - ksr), Math.abs(c - ksc));
        const dG = Math.max(Math.abs(r - kgr), Math.abs(c - kgc));
        if (DEFENDERS.has(t) && dS <= 2) senteShield += dS === 1 ? 40 : 18;
        if (dG <= 2) goteDanger += (t === D || t === H || t === R || t === B ? 60 : 35) * (3 - dG);
        // advancement bonus for pawns / silvers, promoted minors moving to enemy king
        if (t === P) score += (8 - r) * 2;
        if (t === S) score += (8 - r) * 3;
        if (t === R || t === D) score += 5 * (8 - r) + (dG <= 3 ? 20 : 0);
      }
    } else {
      score -= VALUE[t];
      if (t !== K) {
        const dG = Math.max(Math.abs(r - kgr), Math.abs(c - kgc));
        const dS = Math.max(Math.abs(r - ksr), Math.abs(c - ksc));
        if (DEFENDERS.has(t) && dG <= 2) goteShield += dG === 1 ? 40 : 18;
        if (dS <= 2) senteDanger += (t === D || t === H || t === R || t === B ? 60 : 35) * (3 - dS);
        if (t === P) score -= r * 2;
        if (t === S) score -= r * 3;
        if (t === R || t === D) score -= 5 * r + (dS <= 3 ? 20 : 0);
      }
    }
  }
  let handS = 0, handG = 0;
  for (const t of HAND_TYPES) {
    handS += pos.hands[SENTE][t] * HAND_VALUE[t];
    handG += pos.hands[GOTE][t] * HAND_VALUE[t];
  }
  score += handS - handG;
  // pieces in hand make the opponent's attack scarier
  const handPressureS = Math.min(400, handS / 8);
  const handPressureG = Math.min(400, handG / 8);
  score += senteShield - goteShield;
  score += goteDanger * (1 + handPressureS / 400) - senteDanger * (1 + handPressureG / 400);
  // king in the open / center penalty
  score -= Math.abs(ksc - 4) < 2 && ksr > 5 ? 30 : 0;
  score += Math.abs(kgc - 4) < 2 && kgr < 3 ? 30 : 0;
  return pos.side === SENTE ? score : -score;
}

// ---- search -------------------------------------------------------------------------
export const MATE = 100000;
const INF = 1 << 30;
const TT_SIZE = 1 << 20;

export interface SearchOptions {
  maxDepth?: number;
  timeMs?: number;
  /** Add noise to root move choice (centipawns) for weaker play. */
  noise?: number;
  /** Probability of picking a random legal move (blunder) — for the weakest level. */
  blunderRate?: number;
  onInfo?: (info: SearchInfo) => void;
}

export interface SearchInfo {
  depth: number;
  /** Score in centipawns from SENTE's perspective. */
  scoreSente: number;
  mate: number | null; // moves to mate (positive: sente mates)
  pv: string[];
  nodes: number;
  timeMs: number;
}

export interface SearchResult extends SearchInfo { best: Move | null; bestUsi: string | null }

export class Searcher {
  private ttKey = new Uint32Array(TT_SIZE);
  private ttMove = new Int32Array(TT_SIZE);
  private ttScore = new Int32Array(TT_SIZE);
  private ttDepth = new Int8Array(TT_SIZE);
  private ttFlag = new Int8Array(TT_SIZE); // 1 exact, 2 lower, 3 upper
  private killers: Int32Array = new Int32Array(128 * 2);
  private history = new Int32Array(1 << 15);
  private nodes = 0;
  private deadline = 0;
  private stopped = false;
  private pos!: Position;

  stop() { this.stopped = true; }

  search(pos: Position, opts: SearchOptions = {}): SearchResult {
    this.pos = pos.clone();
    const start = Date.now();
    const maxDepth = opts.maxDepth ?? 64;
    this.deadline = opts.timeMs ? start + opts.timeMs : Infinity;
    this.stopped = false;
    this.nodes = 0;
    this.killers.fill(0);
    this.history.fill(0);

    const legal = this.pos.legalMoves();
    if (!legal.length) {
      return { best: null, bestUsi: null, depth: 0, scoreSente: pos.side === SENTE ? -MATE : MATE, mate: 0, pv: [], nodes: 0, timeMs: 0 };
    }
    if (opts.blunderRate && Math.random() < opts.blunderRate) {
      const m = legal[Math.floor(Math.random() * legal.length)];
      return { best: m, bestUsi: moveToUsi(m), depth: 0, scoreSente: 0, mate: null, pv: [moveToUsi(m)], nodes: 0, timeMs: 0 };
    }

    let best: SearchResult | null = null;
    let rootScores = new Map<Move, number>();
    for (let depth = 1; depth <= maxDepth; depth++) {
      const scores = new Map<Move, number>();
      const score = this.root(depth, legal, scores);
      if (this.stopped && best) break;
      rootScores = scores;
      // order root moves by score for next iteration
      legal.sort((a, b) => (scores.get(b) ?? -INF) - (scores.get(a) ?? -INF));
      const pv = this.extractPv(legal[0]);
      const sente = pos.side === SENTE ? score : -score;
      const mate = Math.abs(score) > MATE - 1000 ? Math.sign(sente) * Math.ceil((MATE - Math.abs(score)) / 2) : null;
      best = {
        best: legal[0], bestUsi: moveToUsi(legal[0]), depth, scoreSente: sente, mate, pv,
        nodes: this.nodes, timeMs: Date.now() - start,
      };
      opts.onInfo?.(best);
      if (this.stopped) break;
      if (Math.abs(score) > MATE - 1000) break;
      // don't start a new iteration we likely can't finish
      if (Date.now() - start > (this.deadline - start) * 0.45) break;
    }
    // weaker play: pick among near-best moves with noise
    if (opts.noise && best && rootScores.size > 1) {
      let pick = best.best!, pickScore = -INF;
      for (const [m, s] of rootScores) {
        if (s < -MATE + 1000) continue;
        const noisy = s + (Math.random() * 2 - 1) * opts.noise;
        if (noisy > pickScore) { pickScore = noisy; pick = m; }
      }
      best.best = pick;
      best.bestUsi = moveToUsi(pick);
    }
    return best!;
  }

  private extractPv(first: Move): string[] {
    const pv: string[] = [];
    const pos = this.pos;
    const seen = new Set<string>();
    let m: Move | null = first;
    let n = 0;
    while (m !== null && n < 20) {
      const legal = pos.legalMoves();
      if (!legal.includes(m)) break;
      pv.push(moveToUsi(m));
      pos.makeMove(m);
      n++;
      const k = pos.key();
      if (seen.has(k)) break;
      seen.add(k);
      const idx = pos.hashLo & (TT_SIZE - 1);
      m = this.ttKey[idx] === pos.hashHi && this.ttMove[idx] ? this.ttMove[idx] : null;
    }
    while (n--) pos.unmakeMove();
    return pv;
  }

  private root(depth: number, moves: Move[], scores: Map<Move, number>): number {
    let alpha = -INF;
    const beta = INF;
    const pos = this.pos;
    let bestMove = moves[0];
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      pos.makeMove(m);
      let s: number;
      if (i === 0) s = -this.negamax(depth - 1, -beta, -alpha, 1, true);
      else {
        s = -this.negamax(depth - 1, -alpha - 1, -alpha, 1, true);
        if (s > alpha && !this.stopped) s = -this.negamax(depth - 1, -beta, -alpha, 1, true);
      }
      pos.unmakeMove();
      if (this.stopped) break;
      scores.set(m, s);
      if (s > alpha) { alpha = s; bestMove = m; }
    }
    this.store(bestMove, alpha, depth, 1);
    return alpha;
  }

  private store(m: Move, score: number, depth: number, flag: number) {
    const idx = this.pos.hashLo & (TT_SIZE - 1);
    if (this.ttDepth[idx] > depth && this.ttKey[idx] === this.pos.hashHi) return;
    this.ttKey[idx] = this.pos.hashHi;
    this.ttMove[idx] = m;
    this.ttScore[idx] = score;
    this.ttDepth[idx] = depth;
    this.ttFlag[idx] = flag;
  }

  private orderMoves(moves: Move[], ttMove: number, ply: number): void {
    const b = this.pos.board;
    const keys = new Int32Array(moves.length);
    const k1 = this.killers[ply * 2], k2 = this.killers[ply * 2 + 1];
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      let k: number;
      if (m === ttMove) k = 1 << 29;
      else {
        const cap = isDrop(m) ? 0 : b[moveTo(m)];
        if (cap) {
          const victim = VALUE[cap > 0 ? cap : -cap];
          const att = VALUE[Math.abs(b[moveFrom(m)])];
          k = (1 << 26) + victim * 16 - att / 16;
        } else if (isPromo(m)) k = 1 << 25;
        else if (m === k1) k = (1 << 24) + 2;
        else if (m === k2) k = (1 << 24) + 1;
        else k = this.history[m & 0x7fff];
      }
      keys[i] = k;
    }
    // insertion sort (moves lists are small-ish)
    for (let i = 1; i < moves.length; i++) {
      const m = moves[i], k = keys[i];
      let j = i - 1;
      while (j >= 0 && keys[j] < k) { moves[j + 1] = moves[j]; keys[j + 1] = keys[j]; j--; }
      moves[j + 1] = m; keys[j + 1] = k;
    }
  }

  private negamax(depth: number, alpha: number, beta: number, ply: number, allowNull: boolean): number {
    if ((++this.nodes & 2047) === 0 && Date.now() > this.deadline) this.stopped = true;
    if (this.stopped) return 0;
    const pos = this.pos;
    const us = pos.side;
    const inCheck = pos.inCheck(us);
    if (inCheck) depth++; // check extension
    if (depth <= 0) return this.quiesce(alpha, beta, ply, 0);

    const idx = pos.hashLo & (TT_SIZE - 1);
    let ttMove = 0;
    if (this.ttKey[idx] === pos.hashHi) {
      ttMove = this.ttMove[idx];
      if (this.ttDepth[idx] >= depth) {
        let s = this.ttScore[idx];
        if (s > MATE - 1000) s -= ply; else if (s < -MATE + 1000) s += ply;
        const f = this.ttFlag[idx];
        if (f === 1) return s;
        if (f === 2 && s >= beta) return s;
        if (f === 3 && s <= alpha) return s;
      }
    }

    // null-move pruning
    if (allowNull && !inCheck && depth >= 3 && beta < MATE - 1000) {
      const stat = evaluate(pos);
      if (stat >= beta) {
        pos.makeNull();
        const s = -this.negamax(depth - 3, -beta, -beta + 1, ply + 1, false);
        pos.unmakeNull();
        if (this.stopped) return 0;
        if (s >= beta) return beta;
      }
    }

    const moves = pos.pseudoMoves();
    this.orderMoves(moves, ttMove, ply);
    let legalCount = 0;
    let bestScore = -INF, bestMove = 0;
    const origAlpha = alpha;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const drop = isDrop(m);
      const quiet = drop || (!pos.board[moveTo(m)] && !isPromo(m));
      if (drop && dropType(m) === P) {
        if (!pos.isLegal(m)) continue;
        pos.makeMove(m);
      } else {
        pos.makeMove(m);
        if (pos.inCheck(us)) { pos.unmakeMove(); continue; }
      }
      legalCount++;
      let s: number;
      if (legalCount === 1) s = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true);
      else {
        // late move reduction
        let red = 0;
        if (depth >= 3 && legalCount > 4 && !inCheck && quiet && !pos.inCheck()) red = legalCount > 12 ? 2 : 1;
        s = -this.negamax(depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
        if (s > alpha && (red || s < beta)) s = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true);
      }
      pos.unmakeMove();
      if (this.stopped) return 0;
      if (s > bestScore) { bestScore = s; bestMove = m; }
      if (s > alpha) alpha = s;
      if (alpha >= beta) {
        if (drop || !pos.board[moveTo(m)]) {
          if (this.killers[ply * 2] !== m) { this.killers[ply * 2 + 1] = this.killers[ply * 2]; this.killers[ply * 2] = m; }
          this.history[m & 0x7fff] += depth * depth;
        }
        break;
      }
    }
    if (legalCount === 0) return -MATE + ply; // checkmated (or no moves: also a loss in shogi)
    let stored = bestScore;
    if (stored > MATE - 1000) stored += ply; else if (stored < -MATE + 1000) stored -= ply;
    this.store(bestMove, stored, depth, bestScore <= origAlpha ? 3 : bestScore >= beta ? 2 : 1);
    return bestScore;
  }

  private quiesce(alpha: number, beta: number, ply: number, qd: number): number {
    if ((++this.nodes & 2047) === 0 && Date.now() > this.deadline) this.stopped = true;
    if (this.stopped) return 0;
    const pos = this.pos;
    const stand = evaluate(pos);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (qd > 8) return stand;
    const us = pos.side;
    const moves = pos.pseudoMoves([], true);
    this.orderMoves(moves, 0, Math.min(ply, 127));
    for (const m of moves) {
      pos.makeMove(m);
      if (pos.inCheck(us)) { pos.unmakeMove(); continue; }
      const s = -this.quiesce(-beta, -alpha, ply + 1, qd + 1);
      pos.unmakeMove();
      if (this.stopped) return 0;
      if (s >= beta) return s;
      if (s > alpha) alpha = s;
    }
    return alpha;
  }
}

// ---- difficulty levels -----------------------------------------------------------
export interface Level {
  id: number;
  name: string;
  blurb: string;
  opts: SearchOptions;
}

export const LEVELS: Level[] = [
  { id: 1, name: 'Hiyoko', blurb: 'Just hatched. Blunders a lot — perfect for your very first games.', opts: { maxDepth: 1, noise: 400, blunderRate: 0.35 } },
  { id: 2, name: 'Kohai', blurb: 'Knows how the pieces move, misses tactics.', opts: { maxDepth: 2, noise: 180, blunderRate: 0.1 } },
  { id: 3, name: 'Club Player', blurb: 'Sees simple captures and threats.', opts: { maxDepth: 3, noise: 70, timeMs: 1500 } },
  { id: 4, name: 'Dojo Regular', blurb: 'Solid. Punishes hanging pieces.', opts: { timeMs: 1500, noise: 25 } },
  { id: 5, name: 'Sensei', blurb: 'Thinks hard and attacks your king.', opts: { timeMs: 3500 } },
  { id: 6, name: 'Oni', blurb: 'Full strength of the built-in engine.', opts: { timeMs: 8000 } },
];
