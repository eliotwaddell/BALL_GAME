import { describe, it, expect } from 'vitest';
import { OPENINGS, detectOpening } from '../openings';
import { Game } from '../../shogi/game';
import { parseLegalUsi } from '../../shogi/notation';

describe('opening book', () => {
  for (const o of OPENINGS) {
    it(`${o.id} is a legal line`, () => {
      const g = new Game();
      o.moves.forEach((u, i) => {
        const mv = parseLegalUsi(g.pos, u);
        expect(mv, `${o.id} ply ${i} ${u}`).not.toBeNull();
        g.play(mv!);
        expect(g.result, `${o.id} ply ${i}`).toBeNull();
      });
      for (const k of Object.keys(o.notes)) expect(+k).toBeLessThan(o.moves.length);
    });
  }
  it('detects openings by prefix', () => {
    expect(detectOpening(OPENINGS[0].moves.slice(0, 6))?.opening.id).toBe('yagura');
    expect(detectOpening(['1g1f'])).toBeNull();
  });
});
