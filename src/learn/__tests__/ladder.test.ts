import { describe, it, expect } from 'vitest';
import { LADDER, ladderCleared } from '../ladder';

describe('handicap ladder', () => {
  it('clears stages in order only', () => {
    expect(ladderCleared(5, {}, {})).toBe(0);
    expect(ladderCleared(5, { '5:6p': 1, '5:4p': 2 }, {})).toBe(2);
    expect(ladderCleared(5, { '5:4p': 1 }, {})).toBe(0); // skipping 6-piece does not count
    expect(ladderCleared(5, { '4:6p': 1 }, {})).toBe(0); // other teacher
  });
  it('even stage uses rated wins', () => {
    const all = Object.fromEntries(LADDER.filter((s) => s.id !== 'even').map((s) => [`6:${s.id}`, 1]));
    expect(ladderCleared(6, all, {})).toBe(LADDER.length - 1);
    expect(ladderCleared(6, all, { 6: 1 })).toBe(LADDER.length);
  });
});
