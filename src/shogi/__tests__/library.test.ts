import { describe, it, expect } from 'vitest';
import data from '../../data/library.json';
import { Position, STARTPOS } from '../position';
import { parseLegalUsi } from '../notation';

describe('game library data', () => {
  it('every game is legal, has one eval per position and notes inside the game', () => {
    for (const g of data as { id: string; usi: string[]; wp: number[]; notes: { ply: number }[]; end: string; winner: number }[]) {
      const pos = Position.fromSfen(STARTPOS);
      for (const u of g.usi) {
        const m = parseLegalUsi(pos, u);
        expect(m, `${g.id} ${u}`).not.toBeNull();
        pos.makeMove(m!);
      }
      expect(g.wp.length).toBe(g.usi.length + 1);
      for (const n of g.notes) expect(n.ply).toBeGreaterThan(0), expect(n.ply).toBeLessThanOrEqual(g.usi.length);
      if (g.end === 'checkmate') { expect(pos.isCheckmate()).toBe(true); expect(pos.side).not.toBe(g.winner); }
    }
  });
});
