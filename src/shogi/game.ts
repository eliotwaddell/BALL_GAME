import { Position, Move, Color, STARTPOS, SENTE } from './position';
import { moveToUsi, moveToWestern, moveToJapanese } from './notation';

export type ResultReason = 'checkmate' | 'resignation' | 'repetition' | 'perpetual-check' | 'timeout' | 'no-moves';
export interface GameResult { winner: Color | null; reason: ResultReason }

export interface MoveRecord {
  move: Move;
  usi: string;
  western: string;
  japanese: string;
  check: boolean;
}

/** A game = a start position + a list of moves, with result detection (mate, sennichite, perpetual check). */
export class Game {
  readonly startSfen: string;
  pos: Position;
  records: MoveRecord[] = [];
  keys: string[] = [];
  checks: boolean[] = [];
  result: GameResult | null = null;

  constructor(startSfen = STARTPOS) {
    this.startSfen = startSfen;
    this.pos = Position.fromSfen(startSfen);
    this.keys.push(this.pos.key());
    this.checks.push(this.pos.inCheck());
  }

  get turn(): Color { return this.pos.side; }
  get ply(): number { return this.records.length; }

  legalMoves(): Move[] { return this.result ? [] : this.pos.legalMoves(); }

  play(m: Move): MoveRecord {
    const prev = this.records.length ? this.records[this.records.length - 1].move : null;
    const rec: MoveRecord = {
      move: m,
      usi: moveToUsi(m),
      western: moveToWestern(this.pos, m),
      japanese: moveToJapanese(this.pos, m, prev),
      check: false,
    };
    this.pos.makeMove(m);
    rec.check = this.pos.inCheck();
    this.records.push(rec);
    this.keys.push(this.pos.key());
    this.checks.push(rec.check);
    this.result = this.detectResult();
    return rec;
  }

  undo(): boolean {
    if (!this.records.length) return false;
    this.records.pop();
    this.keys.pop();
    this.checks.pop();
    this.pos.unmakeMove();
    this.result = null;
    return true;
  }

  resign(loser: Color) { this.result = { winner: (loser ^ 1) as Color, reason: 'resignation' }; }
  timeout(loser: Color) { this.result = { winner: (loser ^ 1) as Color, reason: 'timeout' }; }

  private detectResult(): GameResult | null {
    const pos = this.pos;
    if (!pos.hasLegalMove()) {
      return { winner: (pos.side ^ 1) as Color, reason: pos.inCheck() ? 'checkmate' : 'no-moves' };
    }
    const key = this.keys[this.keys.length - 1];
    const idx: number[] = [];
    this.keys.forEach((k, i) => { if (k === key) idx.push(i); });
    if (idx.length >= 4) {
      // Perpetual check: if every position in the cycle had one side in check, the checker loses.
      const first = idx[idx.length - 4];
      const last = this.keys.length - 1;
      // checks[i] = side to move at position i was in check. Side to move at i alternates.
      for (const checker of [0, 1] as Color[]) {
        let all = true, any = false;
        for (let i = first + 1; i <= last; i++) {
          const sideToMove = this.sideAt(i);
          if (sideToMove === checker) continue; // we look at positions right after checker moved
          any = true;
          if (!this.checks[i]) { all = false; break; }
        }
        if (any && all) return { winner: (checker ^ 1) as Color, reason: 'perpetual-check' };
      }
      return { winner: null, reason: 'repetition' };
    }
    return null;
  }

  private sideAt(i: number): Color {
    const start = Position.fromSfen(this.startSfen).side;
    return ((start + i) % 2) as Color;
  }

  /** Position after `n` moves (fresh copy). */
  positionAt(n: number): Position {
    const p = Position.fromSfen(this.startSfen);
    for (let i = 0; i < n && i < this.records.length; i++) p.makeMove(this.records[i].move);
    return p;
  }

  usiMoves(): string[] { return this.records.map((r) => r.usi); }

  static fromUsi(startSfen: string, moves: string[], parse: (p: Position, s: string) => Move | null): Game {
    const g = new Game(startSfen);
    for (const s of moves) {
      const m = parse(g.pos, s);
      if (m === null) break;
      g.play(m);
    }
    return g;
  }
}

export const describeResult = (r: GameResult, names: [string, string] = ['Sente', 'Gote']): string => {
  const reasons: Record<ResultReason, string> = {
    checkmate: 'by checkmate',
    resignation: 'by resignation',
    repetition: 'Draw by repetition (sennichite)',
    'perpetual-check': 'by perpetual check (illegal for the checker)',
    timeout: 'on time',
    'no-moves': 'no legal moves',
  };
  if (r.winner === null) return reasons[r.reason];
  return `${names[r.winner]} wins ${reasons[r.reason]}`;
};

export const colorName = (c: Color) => (c === SENTE ? 'Sente ☗' : 'Gote ☖');
