import { describe, it, expect } from 'vitest';
import { ALL_LESSONS } from '../curriculum';
import { minStarMoves } from '../stars';
import { Position } from '../../shogi/position';
import { parseLegalUsi } from '../../shogi/notation';
import { TsumeSolver } from '../../shogi/tsume';

describe('curriculum content is valid', () => {
  for (const lesson of ALL_LESSONS) {
    lesson.steps.forEach((step, i) => {
      it(`${lesson.id} #${i + 1} (${step.kind})`, () => {
        if ('sfen' in step && step.sfen) expect(() => Position.fromSfen(step.sfen!)).not.toThrow();
        if (step.kind === 'stars') {
          expect(minStarMoves(step.sfen, step.stars)).toBeGreaterThan(0);
        }
        if (step.kind === 'mate') {
          const pos = Position.fromSfen(step.sfen);
          expect(pos.inCheck(1)).toBe(false);
          const s = new TsumeSolver();
          const n = step.n ?? 1;
          expect(s.solveLength(pos, n)).toBe(n);
        }
        if (step.kind === 'find') {
          const pos = Position.fromSfen(step.sfen);
          for (const a of step.answers) if (a !== '*') expect(parseLegalUsi(pos, a), a).not.toBeNull();
        }
        if (step.kind === 'quiz') expect(step.answer).toBeLessThan(step.options.length);
      });
    });
  }
});
