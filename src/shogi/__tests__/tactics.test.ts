import { describe, it, expect } from 'vitest';
import data from '../../data/tactics.json';
import { Position } from '../position';
import { parseLegalUsi } from '../notation';

describe('mined tactics data', () => {
  it('every line is legal from its position', () => {
    for (const t of data as { id: string; sfen: string; line: string[] }[]) {
      const pos = Position.fromSfen(t.sfen);
      for (const u of t.line) {
        const m = parseLegalUsi(pos, u);
        expect(m, `${t.id} ${u}`).not.toBeNull();
        pos.makeMove(m!);
      }
    }
  });
  it('ids are unique and lines are solver/reply/solver', () => {
    const ids = new Set((data as { id: string }[]).map((t) => t.id));
    expect(ids.size).toBe(data.length);
    for (const t of data as { line: string[] }[]) expect(t.line.length % 2).toBe(1);
  });
});
