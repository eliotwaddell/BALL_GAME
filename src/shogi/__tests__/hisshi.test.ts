import { describe, it, expect } from 'vitest';
import data from '../../data/hisshi.json';
import { Position } from '../position';
import { TsumeSolver } from '../tsume';
import { parseLegalUsi } from '../notation';

const sample = (data as { id: string; sfen: string; solution: string }[]).filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 8)) === 0);

describe('hisshi puzzles', () => {
  for (const h of sample) {
    it(`${h.id} is a sound hisshi`, () => {
      const pos = Position.fromSfen(h.sfen);
      const solver = new TsumeSolver();
      expect(solver.mateIn(pos, 3)).toBe(false); // not already a tsume
      const m = parseLegalUsi(pos, h.solution);
      expect(m).not.toBeNull();
      pos.makeMove(m!);
      expect(pos.inCheck()).toBe(false); // quiet move
      const replies = pos.legalMoves();
      expect(replies.length).toBeGreaterThan(0);
      for (const d of replies) {
        pos.makeMove(d);
        expect(solver.mateIn(pos, 2)).toBe(true);
        pos.unmakeMove();
      }
    }, 30000);
  }
});
