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
    // shares a few generic moves with the Third-File Rook line but never plays its defining move
    expect(detectOpening(['7g7f', '3c3d', '2g2f', '4c4d'])).toBeNull();
    expect(detectOpening(['7g7f', '3c3d', '2g2f', '8b3b'])?.opening.id).toBe('sangenbisha-gote');
  });
});

import { pickBookMove } from '../../ai/book';
import { STARTPOS } from '../../shogi/position';
describe('book moves', () => {
  it('knows first moves and stops out of book', () => {
    expect(['7g7f', '2g2f']).toContain(pickBookMove(STARTPOS));
    expect(pickBookMove('4k4/9/9/9/9/9/9/9/4K4 b - 1')).toBeNull();
  });
});
