/**
 * Core shogi rules engine.
 *
 * Board indexing: sq = row * 9 + col.
 *   row 0 = rank "a" (top of the board, gote's camp), row 8 = rank "i".
 *   col 0 = file 9 (left from sente's view), col 8 = file 1.
 * Pieces are signed: positive = sente (black, moves first, moves "up"),
 * negative = gote (white).
 *
 * Moves are packed integers: from | to << 7 | promote << 14.
 *   For drops, from = DROP_BASE + pieceType (82..88).
 */

export type Color = 0 | 1; // 0 = sente, 1 = gote
export const SENTE: Color = 0;
export const GOTE: Color = 1;

export const P = 1, L = 2, N = 3, S = 4, G = 5, B = 6, R = 7, K = 8;
export const PP = 9, PL = 10, PN = 11, PS = 12, H = 13, D = 14;
export type PieceType = number;

export const DROP_BASE = 81;
export const HAND_TYPES = [R, B, G, S, N, L, P] as const;

export const PROMOTE: Record<number, number> = { [P]: PP, [L]: PL, [N]: PN, [S]: PS, [B]: H, [R]: D };
export const UNPROMOTE: Record<number, number> = {
  [PP]: P, [PL]: L, [PN]: N, [PS]: S, [H]: B, [D]: R,
  [P]: P, [L]: L, [N]: N, [S]: S, [G]: G, [B]: B, [R]: R, [K]: K,
};
export const canPromoteType = (t: number) => t === P || t === L || t === N || t === S || t === B || t === R;
export const isPromoted = (t: number) => t >= PP;

export const SFEN_LETTERS: Record<number, string> = {
  [P]: 'P', [L]: 'L', [N]: 'N', [S]: 'S', [G]: 'G', [B]: 'B', [R]: 'R', [K]: 'K',
  [PP]: '+P', [PL]: '+L', [PN]: '+N', [PS]: '+S', [H]: '+B', [D]: '+R',
};
const LETTER_TO_TYPE: Record<string, number> = { P, L, N, S, G, B, R, K };

export const STARTPOS = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';

// ---- direction tables -------------------------------------------------------
// 0:(-1,-1) 1:(-1,0) 2:(-1,1) 3:(0,-1) 4:(0,1) 5:(1,-1) 6:(1,0) 7:(1,1)
const DR = [-1, -1, -1, 0, 0, 1, 1, 1];
const DC = [-1, 0, 1, -1, 1, -1, 0, 1];
const FLIP = [5, 6, 7, 3, 4, 0, 1, 2]; // mirror dr for gote
const GOLD_STEPS = [0, 1, 2, 3, 4, 6];

/** Step/slide directions for each piece type from sente's perspective. */
export const STEPS: number[][] = [];
export const SLIDES: number[][] = [];
for (let t = 0; t <= 14; t++) { STEPS[t] = []; SLIDES[t] = []; }
STEPS[P] = [1];
SLIDES[L] = [1];
STEPS[S] = [0, 1, 2, 5, 7];
for (const t of [G, PP, PL, PN, PS]) STEPS[t] = GOLD_STEPS;
SLIDES[B] = [0, 2, 5, 7];
SLIDES[R] = [1, 3, 4, 6];
STEPS[K] = [0, 1, 2, 3, 4, 5, 6, 7];
SLIDES[H] = [0, 2, 5, 7]; STEPS[H] = [1, 3, 4, 6];
SLIDES[D] = [1, 3, 4, 6]; STEPS[D] = [0, 2, 5, 7];

const CAN_STEP: boolean[][] = [];
const CAN_SLIDE: boolean[][] = [];
for (let t = 0; t <= 14; t++) {
  CAN_STEP[t] = Array(8).fill(false);
  CAN_SLIDE[t] = Array(8).fill(false);
  for (const d of STEPS[t]) CAN_STEP[t][d] = true;
  for (const d of SLIDES[t]) CAN_SLIDE[t][d] = true;
}

/** NB[sq * 8 + d] = neighbouring square or -1. */
const NB = new Int16Array(81 * 8);
for (let sq = 0; sq < 81; sq++) {
  const r = Math.floor(sq / 9), c = sq % 9;
  for (let d = 0; d < 8; d++) {
    const nr = r + DR[d], nc = c + DC[d];
    NB[sq * 8 + d] = nr >= 0 && nr < 9 && nc >= 0 && nc < 9 ? nr * 9 + nc : -1;
  }
}
/** Knight targets: KN[color][sq] = [a, b] (-1 if off-board). */
const KN: number[][][] = [[], []];
for (let sq = 0; sq < 81; sq++) {
  const r = Math.floor(sq / 9), c = sq % 9;
  for (const color of [0, 1]) {
    const dr = color === 0 ? -2 : 2;
    KN[color][sq] = [-1, 1].map((dc) => {
      const nr = r + dr, nc = c + dc;
      return nr >= 0 && nr < 9 && nc >= 0 && nc < 9 ? nr * 9 + nc : -1;
    });
  }
}

export const rowOf = (sq: number) => Math.floor(sq / 9);
export const colOf = (sq: number) => sq % 9;
export const fileOf = (sq: number) => 9 - (sq % 9);
export const rankOf = (sq: number) => Math.floor(sq / 9) + 1;
export const sqFrom = (file: number, rank: number) => (rank - 1) * 9 + (9 - file);
export const inZone = (color: Color, sq: number) => (color === SENTE ? sq < 27 : sq >= 54);

/** Rows (relative to color) at which a piece type would have no legal moves. */
export function isDeadSquare(color: Color, t: number, sq: number): boolean {
  const rel = color === SENTE ? rowOf(sq) : 8 - rowOf(sq);
  if (t === P || t === L) return rel === 0;
  if (t === N) return rel <= 1;
  return false;
}

// ---- move packing -----------------------------------------------------------
export type Move = number;
export const mkMove = (from: number, to: number, promote = false): Move => from | (to << 7) | (promote ? 1 << 14 : 0);
export const mkDrop = (t: number, to: number): Move => (DROP_BASE + t) | (to << 7);
export const moveFrom = (m: Move) => m & 127;
export const moveTo = (m: Move) => (m >> 7) & 127;
export const isPromo = (m: Move) => (m & (1 << 14)) !== 0;
export const isDrop = (m: Move) => (m & 127) > DROP_BASE;
export const dropType = (m: Move) => (m & 127) - DROP_BASE;

// ---- zobrist ----------------------------------------------------------------
let seed = 0x9e3779b9;
const rnd = () => {
  seed ^= seed << 13; seed >>>= 0;
  seed ^= seed >>> 17;
  seed ^= seed << 5; seed >>>= 0;
  return seed;
};
const pieceIndex = (p: number) => (p > 0 ? p : 14 - p); // 1..28
const ZB_LO = new Uint32Array(81 * 29), ZB_HI = new Uint32Array(81 * 29);
const ZH_LO = new Uint32Array(2 * 8 * 19), ZH_HI = new Uint32Array(2 * 8 * 19);
for (let i = 0; i < ZB_LO.length; i++) { ZB_LO[i] = rnd(); ZB_HI[i] = rnd(); }
for (let i = 0; i < ZH_LO.length; i++) { ZH_LO[i] = rnd(); ZH_HI[i] = rnd(); }
const ZSIDE_LO = rnd(), ZSIDE_HI = rnd();
const hIdx = (c: number, t: number, n: number) => (c * 8 + t) * 19 + n;

// ---- position ---------------------------------------------------------------
export class Position {
  board = new Int8Array(81);
  hands: [Int8Array, Int8Array] = [new Int8Array(8), new Int8Array(8)];
  side: Color = SENTE;
  kingSq: [number, number] = [-1, -1];
  moveNumber = 1;
  hashLo = 0;
  hashHi = 0;
  // undo stack
  private uMove: number[] = [];
  private uCap: number[] = [];

  static fromSfen(sfen: string): Position {
    const pos = new Position();
    pos.setSfen(sfen);
    return pos;
  }

  clone(): Position {
    const p = new Position();
    p.board.set(this.board);
    p.hands[0].set(this.hands[0]);
    p.hands[1].set(this.hands[1]);
    p.side = this.side;
    p.kingSq = [this.kingSq[0], this.kingSq[1]];
    p.moveNumber = this.moveNumber;
    p.hashLo = this.hashLo;
    p.hashHi = this.hashHi;
    return p;
  }

  setSfen(sfen: string) {
    const parts = sfen.trim().replace(/^sfen\s+/, '').split(/\s+/);
    if (parts.length < 3) throw new Error('Bad SFEN: ' + sfen);
    const [boardStr, sideStr, handStr, num] = parts;
    this.board.fill(0);
    this.hands[0].fill(0);
    this.hands[1].fill(0);
    this.kingSq = [-1, -1];
    const rows = boardStr.split('/');
    if (rows.length !== 9) throw new Error('Bad SFEN board');
    for (let r = 0; r < 9; r++) {
      let c = 0;
      let promo = false;
      for (const ch of rows[r]) {
        if (ch === '+') { promo = true; continue; }
        if (/\d/.test(ch)) { c += +ch; continue; }
        let t = LETTER_TO_TYPE[ch.toUpperCase()];
        if (!t || c > 8) throw new Error('Bad SFEN piece ' + ch);
        if (promo) t = PROMOTE[t];
        const sq = r * 9 + c;
        const color = ch === ch.toUpperCase() ? 0 : 1;
        this.board[sq] = color === 0 ? t : -t;
        if (t === K) this.kingSq[color] = sq;
        c++;
        promo = false;
      }
      if (c !== 9) throw new Error('Bad SFEN row ' + rows[r]);
    }
    this.side = sideStr === 'w' ? GOTE : SENTE;
    if (handStr && handStr !== '-') {
      let n = 0;
      for (const ch of handStr) {
        if (/\d/.test(ch)) { n = n * 10 + +ch; continue; }
        const t = LETTER_TO_TYPE[ch.toUpperCase()];
        if (!t || t === K) throw new Error('Bad hand ' + ch);
        this.hands[ch === ch.toUpperCase() ? 0 : 1][t] += n || 1;
        n = 0;
      }
    }
    this.moveNumber = num ? parseInt(num, 10) || 1 : 1;
    this.uMove = [];
    this.uCap = [];
    this.recomputeHash();
  }

  recomputeHash() {
    let lo = 0, hi = 0;
    for (let sq = 0; sq < 81; sq++) {
      const p = this.board[sq];
      if (p) { lo ^= ZB_LO[sq * 29 + pieceIndex(p)]; hi ^= ZB_HI[sq * 29 + pieceIndex(p)]; }
    }
    for (const c of [0, 1]) for (const t of HAND_TYPES) {
      const n = this.hands[c][t];
      lo ^= ZH_LO[hIdx(c, t, n)]; hi ^= ZH_HI[hIdx(c, t, n)];
    }
    if (this.side === GOTE) { lo ^= ZSIDE_LO; hi ^= ZSIDE_HI; }
    this.hashLo = lo >>> 0;
    this.hashHi = hi >>> 0;
  }

  /** Board + hands + side; excludes move number. Good for repetition. */
  key(): string {
    return this.hashHi.toString(36) + ':' + this.hashLo.toString(36);
  }

  toSfen(includeMoveNumber = true): string {
    const rows: string[] = [];
    for (let r = 0; r < 9; r++) {
      let s = '', empty = 0;
      for (let c = 0; c < 9; c++) {
        const p = this.board[r * 9 + c];
        if (!p) { empty++; continue; }
        if (empty) { s += empty; empty = 0; }
        const l = SFEN_LETTERS[Math.abs(p)];
        s += p > 0 ? l : l.toLowerCase();
      }
      if (empty) s += empty;
      rows.push(s);
    }
    let hand = '';
    for (const c of [0, 1]) for (const t of HAND_TYPES) {
      const n = this.hands[c][t];
      if (!n) continue;
      const l = SFEN_LETTERS[t];
      hand += (n > 1 ? n : '') + (c === 0 ? l : l.toLowerCase());
    }
    const base = `${rows.join('/')} ${this.side === SENTE ? 'b' : 'w'} ${hand || '-'}`;
    return includeMoveNumber ? `${base} ${this.moveNumber}` : base;
  }

  pieceAt(sq: number) { return this.board[sq]; }

  // ---- make / unmake --------------------------------------------------------
  private setHand(c: number, t: number, n: number) {
    const old = this.hands[c][t];
    this.hashLo ^= ZH_LO[hIdx(c, t, old)] ^ ZH_LO[hIdx(c, t, n)];
    this.hashHi ^= ZH_HI[hIdx(c, t, old)] ^ ZH_HI[hIdx(c, t, n)];
    this.hands[c][t] = n;
  }
  private put(sq: number, p: number) {
    const old = this.board[sq];
    if (old) { this.hashLo ^= ZB_LO[sq * 29 + pieceIndex(old)]; this.hashHi ^= ZB_HI[sq * 29 + pieceIndex(old)]; }
    if (p) { this.hashLo ^= ZB_LO[sq * 29 + pieceIndex(p)]; this.hashHi ^= ZB_HI[sq * 29 + pieceIndex(p)]; }
    this.board[sq] = p;
  }

  makeMove(m: Move) {
    const us = this.side;
    const to = moveTo(m);
    let captured = 0;
    if (isDrop(m)) {
      const t = dropType(m);
      this.setHand(us, t, this.hands[us][t] - 1);
      this.put(to, us === SENTE ? t : -t);
    } else {
      const from = moveFrom(m);
      const p = this.board[from];
      captured = this.board[to];
      if (captured) {
        const ct = UNPROMOTE[Math.abs(captured)];
        this.setHand(us, ct, this.hands[us][ct] + 1);
      }
      let t = Math.abs(p);
      if (isPromo(m)) t = PROMOTE[t];
      this.put(from, 0);
      this.put(to, us === SENTE ? t : -t);
      if (t === K) this.kingSq[us] = to;
    }
    this.uMove.push(m);
    this.uCap.push(captured);
    this.side = (us ^ 1) as Color;
    this.hashLo = (this.hashLo ^ ZSIDE_LO) >>> 0;
    this.hashHi = (this.hashHi ^ ZSIDE_HI) >>> 0;
    this.moveNumber++;
  }

  unmakeMove() {
    const m = this.uMove.pop()!;
    const captured = this.uCap.pop()!;
    const us = (this.side ^ 1) as Color;
    this.side = us;
    this.hashLo ^= ZSIDE_LO;
    this.hashHi ^= ZSIDE_HI;
    this.moveNumber--;
    const to = moveTo(m);
    if (isDrop(m)) {
      const t = dropType(m);
      this.put(to, 0);
      this.setHand(us, t, this.hands[us][t] + 1);
    } else {
      const from = moveFrom(m);
      const moved = this.board[to];
      let t = Math.abs(moved);
      if (isPromo(m)) t = UNPROMOTE[t];
      this.put(to, captured);
      this.put(from, us === SENTE ? t : -t);
      if (t === K) this.kingSq[us] = from;
      if (captured) {
        const ct = UNPROMOTE[Math.abs(captured)];
        this.setHand(us, ct, this.hands[us][ct] - 1);
      }
    }
    this.hashLo >>>= 0;
    this.hashHi >>>= 0;
  }

  /** "Null move" for search: just pass the turn. */
  makeNull() { this.side = (this.side ^ 1) as Color; this.hashLo = (this.hashLo ^ ZSIDE_LO) >>> 0; this.hashHi = (this.hashHi ^ ZSIDE_HI) >>> 0; }
  unmakeNull() { this.makeNull(); }

  get lastMove(): Move | null { return this.uMove.length ? this.uMove[this.uMove.length - 1] : null; }

  // ---- attacks ----------------------------------------------------------------
  /** Is `sq` attacked by any piece of color `by`? */
  isAttacked(sq: number, by: Color): boolean {
    const board = this.board;
    for (let d = 0; d < 8; d++) {
      // attacker moves in direction opp(d) = 7 - d to reach sq; in sente-perspective:
      const moveDir = by === SENTE ? 7 - d : FLIP[7 - d];
      let s = NB[sq * 8 + d];
      let dist = 1;
      while (s >= 0) {
        const p = board[s];
        if (p) {
          if ((p > 0) === (by === SENTE)) {
            const t = p > 0 ? p : -p;
            if (CAN_SLIDE[t][moveDir] || (dist === 1 && CAN_STEP[t][moveDir])) return true;
          }
          break;
        }
        s = NB[s * 8 + d];
        dist++;
      }
    }
    // knights: an attacker knight of color `by` at X attacks sq if KN[by][X] includes sq.
    // Equivalently, X is in KN[opp(by)][sq].
    const kn = KN[by ^ 1][sq];
    for (let i = 0; i < 2; i++) {
      const s = kn[i];
      if (s >= 0) {
        const p = board[s];
        if (p === (by === SENTE ? N : -N)) return true;
      }
    }
    return false;
  }

  inCheck(color: Color = this.side): boolean {
    const k = this.kingSq[color];
    return k >= 0 && this.isAttacked(k, (color ^ 1) as Color);
  }

  // ---- move generation ------------------------------------------------------
  private pushBoardMove(out: Move[], us: Color, t: number, from: number, to: number) {
    if (canPromoteType(t) && (inZone(us, from) || inZone(us, to))) {
      out.push(mkMove(from, to, true));
      if (!isDeadSquare(us, t, to)) out.push(mkMove(from, to, false));
    } else {
      out.push(mkMove(from, to, false));
    }
  }

  /** Pseudo-legal moves (may leave own king in check; pawn-drop mate not filtered). */
  pseudoMoves(out: Move[] = [], capturesOnly = false): Move[] {
    const us = this.side;
    const board = this.board;
    const sign = us === SENTE ? 1 : -1;
    for (let from = 0; from < 81; from++) {
      const p = board[from] * sign;
      if (p <= 0) continue;
      const t = p;
      const steps = STEPS[t], slides = SLIDES[t];
      for (let i = 0; i < steps.length; i++) {
        const d = us === SENTE ? steps[i] : FLIP[steps[i]];
        const to = NB[from * 8 + d];
        if (to < 0) continue;
        const q = board[to] * sign;
        if (q > 0) continue;
        if (capturesOnly && q === 0) continue;
        this.pushBoardMove(out, us, t, from, to);
      }
      for (let i = 0; i < slides.length; i++) {
        const d = us === SENTE ? slides[i] : FLIP[slides[i]];
        let to = NB[from * 8 + d];
        while (to >= 0) {
          const q = board[to] * sign;
          if (q > 0) break;
          if (!capturesOnly || q < 0) this.pushBoardMove(out, us, t, from, to);
          if (q < 0) break;
          to = NB[to * 8 + d];
        }
      }
      if (t === N) {
        const kn = KN[us][from];
        for (let i = 0; i < 2; i++) {
          const to = kn[i];
          if (to < 0) continue;
          const q = board[to] * sign;
          if (q > 0) continue;
          if (capturesOnly && q === 0) continue;
          this.pushBoardMove(out, us, t, from, to);
        }
      }
    }
    if (capturesOnly) return out;
    // drops
    const hand = this.hands[us];
    let blockMask: Uint8Array | null = null;
    if (this.inCheck(us)) {
      // When in check, only interposing drops can possibly be legal.
      blockMask = this.interpositionSquares(us);
      if (!blockMask) return out;
    }
    let pawnFiles = 0; // bitmask of columns with an unpromoted own pawn
    if (hand[P]) {
      for (let sq = 0; sq < 81; sq++) if (board[sq] === sign * P) pawnFiles |= 1 << (sq % 9);
    }
    for (const t of HAND_TYPES) {
      if (!hand[t]) continue;
      for (let to = 0; to < 81; to++) {
        if (board[to]) continue;
        if (blockMask && !blockMask[to]) continue;
        if (isDeadSquare(us, t, to)) continue;
        if (t === P && pawnFiles & (1 << (to % 9))) continue;
        out.push(mkDrop(t, to));
      }
    }
    return out;
  }

  /**
   * Squares between our king and a single sliding checker (where a drop could block).
   * Returns null if no drop can resolve the check (contact check, knight check or double check).
   */
  interpositionSquares(us: Color): Uint8Array | null {
    const k = this.kingSq[us];
    const them = (us ^ 1) as Color;
    const board = this.board;
    let checkers = 0;
    let mask: Uint8Array | null = null;
    for (let d = 0; d < 8; d++) {
      const moveDir = them === SENTE ? 7 - d : FLIP[7 - d];
      let s = NB[k * 8 + d];
      let dist = 1;
      while (s >= 0) {
        const p = board[s];
        if (p) {
          if ((p > 0) === (them === SENTE)) {
            const t = p > 0 ? p : -p;
            if (dist === 1 && (CAN_STEP[t][moveDir] || CAN_SLIDE[t][moveDir])) { checkers++; mask = null; }
            else if (dist > 1 && CAN_SLIDE[t][moveDir]) {
              checkers++;
              mask = new Uint8Array(81);
              let b = NB[k * 8 + d];
              while (b !== s) { mask[b] = 1; b = NB[b * 8 + d]; }
            }
          }
          break;
        }
        s = NB[s * 8 + d];
        dist++;
      }
    }
    const kn = KN[us][k];
    for (let i = 0; i < 2; i++) {
      const s = kn[i];
      if (s >= 0 && board[s] === (them === SENTE ? N : -N)) checkers++;
    }
    return checkers === 1 ? mask : null;
  }

  /** Is pseudo-legal move `m` legal? */
  isLegal(m: Move): boolean {
    const us = this.side;
    this.makeMove(m);
    let ok = !this.inCheck(us);
    if (ok && isDrop(m) && dropType(m) === P) {
      // uchifuzume: a pawn drop that delivers checkmate is illegal.
      const them = (us ^ 1) as Color;
      const to = moveTo(m);
      const front = NB[to * 8 + (us === SENTE ? 1 : 6)];
      if (front >= 0 && front === this.kingSq[them] && !this.hasLegalMove(true)) ok = false;
    }
    this.unmakeMove();
    return ok;
  }

  legalMoves(): Move[] {
    const out: Move[] = [];
    for (const m of this.pseudoMoves()) if (this.isLegal(m)) out.push(m);
    return out;
  }

  /** Does the side to move have any legal move? If skipDrops, drops are not considered. */
  hasLegalMove(skipDrops = false): boolean {
    const us = this.side;
    const moves = this.pseudoMoves();
    for (const m of moves) {
      if (skipDrops && isDrop(m)) continue;
      if (isDrop(m) && dropType(m) === P) {
        if (this.isLegal(m)) return true;
        continue;
      }
      this.makeMove(m);
      const ok = !this.inCheck(us);
      this.unmakeMove();
      if (ok) return true;
    }
    return false;
  }

  /** Does the move give check to the opponent? */
  givesCheck(m: Move): boolean {
    this.makeMove(m);
    const c = this.inCheck();
    this.unmakeMove();
    return c;
  }

  isCheckmate(): boolean { return this.inCheck() && !this.hasLegalMove(); }

  /** Legal moves from a given square (or drops of a given hand piece). */
  legalMovesFrom(from: number): Move[] {
    return this.legalMoves().filter((m) => moveFrom(m) === from);
  }
}

// ---- perft ----------------------------------------------------------------------
export function perft(pos: Position, depth: number): number {
  if (depth === 0) return 1;
  const moves = pos.legalMoves();
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) {
    pos.makeMove(m);
    n += perft(pos, depth - 1);
    pos.unmakeMove();
  }
  return n;
}
