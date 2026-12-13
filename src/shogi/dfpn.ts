/**
 * df-pn (depth-first proof-number search) tsume solver.
 *
 * OR nodes: attacker to move, only checking moves. AND nodes: defender to move, all legal moves.
 * Proven = the attacker can force checkmate. Repetitions on the current path count as failure
 * for the attacker (perpetual check is illegal in shogi).
 */
import { Position, Move, P, isDrop, dropType } from './position';
import { TsumeSolver } from './tsume';

const INF = 100_000_000;

interface Entry { pn: number; dn: number }

export type DfpnStatus = 'mate' | 'nomate' | 'unknown';
export interface DfpnResult { status: DfpnStatus; line: Move[]; nodes: number }

export class Dfpn {
  private tt = new Map<string, Entry>();
  private path = new Set<string>();
  nodes = 0;
  constructor(public maxNodes = 300_000, public maxPly = 41) {}

  private checks(pos: Position): Move[] {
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

  private moves(pos: Position, or: boolean) { return or ? this.checks(pos) : pos.legalMoves(); }

  private lookup(key: string): Entry {
    return this.tt.get(key) ?? { pn: 1, dn: 1 };
  }

  private mid(pos: Position, thpn: number, thdn: number, or: boolean, ply: number) {
    const key = pos.key();
    if (++this.nodes > this.maxNodes) return;
    const moves = this.moves(pos, or);
    if (!moves.length) {
      // OR: no checks -> attacker fails. AND: no legal moves -> mated.
      this.tt.set(key, or ? { pn: INF, dn: 0 } : { pn: 0, dn: INF });
      return;
    }
    if (ply >= this.maxPly) { this.tt.set(key, { pn: INF, dn: 0 }); return; }
    this.path.add(key);
    const childKeys: string[] = moves.map((m) => {
      pos.makeMove(m);
      const k = pos.key();
      // cheap 1-ply mate detection so short mates are never overlooked
      if (or && !this.tt.has(k) && !pos.hasLegalMove()) this.tt.set(k, { pn: 0, dn: INF });
      pos.unmakeMove();
      return k;
    });
    for (;;) {
      let pn: number, dn: number;
      let best = -1, v1 = INF, v2 = INF, bestOther = 0;
      if (or) {
        pn = INF; dn = 0;
        for (let i = 0; i < moves.length; i++) {
          const e = this.path.has(childKeys[i]) ? { pn: INF, dn: 0 } : this.lookup(childKeys[i]);
          dn = Math.min(INF, dn + e.dn);
          if (e.pn < v1) { v2 = v1; v1 = e.pn; best = i; bestOther = e.dn; } else if (e.pn < v2) v2 = e.pn;
        }
        pn = v1;
      } else {
        pn = 0; dn = INF;
        for (let i = 0; i < moves.length; i++) {
          const e = this.path.has(childKeys[i]) ? { pn: INF, dn: 0 } : this.lookup(childKeys[i]);
          pn = Math.min(INF, pn + e.pn);
          if (e.dn < v1) { v2 = v1; v1 = e.dn; best = i; bestOther = e.pn; } else if (e.dn < v2) v2 = e.dn;
        }
        dn = v1;
      }
      this.tt.set(key, { pn, dn });
      if (pn >= thpn || dn >= thdn || this.nodes > this.maxNodes) break;
      const m = moves[best];
      let cpn: number, cdn: number;
      if (or) {
        cpn = Math.min(thpn, v2 + 1);
        cdn = Math.min(INF, thdn - dn + bestOther);
      } else {
        cdn = Math.min(thdn, v2 + 1);
        cpn = Math.min(INF, thpn - pn + bestOther);
      }
      pos.makeMove(m);
      this.mid(pos, cpn, cdn, !or, ply + 1);
      pos.unmakeMove();
    }
    this.path.delete(key);
  }

  solve(start: Position): DfpnResult {
    const pos = start.clone();
    this.nodes = 0;
    this.mid(pos, INF, INF, true, 0);
    const e = this.lookup(pos.key());
    if (e.pn === 0) return { status: 'mate', line: this.extractLine(pos), nodes: this.nodes };
    if (e.dn === 0) return { status: 'nomate', line: [], nodes: this.nodes };
    return { status: 'unknown', line: [], nodes: this.nodes };
  }

  /** Mating line along proven nodes: attacker plays the shortest mate, defender the longest resistance. */
  extractLine(start: Position): Move[] {
    const pos = start.clone();
    const memo = new Map<string, { len: number; move: Move | null }>();
    const visiting = new Set<string>();
    const len = (or: boolean, depth: number): { len: number; move: Move | null } => {
      const key = pos.key() + (or ? 'o' : 'a');
      const cached = memo.get(key);
      if (cached) return cached;
      if (depth > this.maxPly || visiting.has(key)) return { len: INF, move: null };
      visiting.add(key);
      const moves = this.moves(pos, or);
      let res: { len: number; move: Move | null };
      if (!moves.length) res = or ? { len: INF, move: null } : { len: 0, move: null };
      else if (or) {
        res = { len: INF, move: null };
        for (const m of moves) {
          pos.makeMove(m);
          const proven = this.lookup(pos.key()).pn === 0;
          const sub = proven ? len(false, depth + 1) : { len: INF, move: null };
          pos.unmakeMove();
          if (sub.len + 1 < res.len) res = { len: sub.len + 1, move: m };
        }
      } else {
        res = { len: -1, move: null };
        for (const m of moves) {
          pos.makeMove(m);
          const sub = len(true, depth + 1);
          pos.unmakeMove();
          if (sub.len >= INF) { res = { len: INF, move: m }; break; }
          // prefer longest resistance; on ties prefer captures (more natural)
          if (sub.len + 1 > res.len) res = { len: sub.len + 1, move: m };
        }
      }
      visiting.delete(key);
      memo.set(key, res);
      return res;
    };
    const line: Move[] = [];
    let or = true;
    for (let i = 0; i < this.maxPly; i++) {
      const r = len(or, 0);
      if (r.move === null || r.len >= INF) break;
      line.push(r.move);
      pos.makeMove(r.move);
      or = !or;
    }
    return line;
  }
}

/**
 * Hybrid solver: exact iterative deepening for short mates (guarantees the shortest line),
 * then df-pn for long ones.
 */
export function solveTsume(pos: Position, maxNodes = 300_000, exactUpTo = 3): DfpnResult {
  const exact = new TsumeSolver();
  exact.limit = 150_000;
  try {
    for (let n = 1; n <= exactUpTo; n += 2) {
      if (exact.mateIn(pos.clone(), n)) {
        const p = pos.clone();
        const line: Move[] = [];
        let left = n;
        while (left > 0) {
          const w = exact.winningMoves(p, left)[0];
          if (w === undefined) break;
          line.push(w); p.makeMove(w);
          if (!p.hasLegalMove()) break;
          const d = exact.bestDefense(p, left - 1);
          if (d === null) break;
          line.push(d); p.makeMove(d);
          left--;
        }
        return { status: 'mate', line, nodes: exact.nodes };
      }
    }
  } catch { /* fall through to df-pn */ }
  const r = new Dfpn(maxNodes).solve(pos);
  r.nodes += exact.nodes;
  return r;
}
