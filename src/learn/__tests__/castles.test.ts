import { describe, it, expect } from 'vitest';
import { Position } from '../../shogi/position';
import { CASTLES, castleStart, playCastleMove, castleDone } from '../castles';

describe('castles', () => {
  for (const c of CASTLES) {
    it(`${c.name}: solution is legal and builds the castle exactly at the end`, () => {
      let sfen = castleStart();
      expect(castleDone(c, Position.fromSfen(sfen))).toBe(false);
      c.solution.forEach((u, i) => {
        const next = playCastleMove(sfen, u);
        expect(next, `${u} (move ${i + 1})`).not.toBeNull();
        sfen = next!;
        if (i < c.solution.length - 1) expect(castleDone(c, Position.fromSfen(sfen)), `done early after ${u}`).toBe(false);
      });
      expect(castleDone(c, Position.fromSfen(sfen))).toBe(true);
    });
  }
});
