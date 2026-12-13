import { describe, it, expect } from 'vitest';
import { dailyNumber, dailyShareText } from '../store';

describe('daily puzzle share', () => {
  it('numbers days from 1 Jan 2026', () => {
    expect(dailyNumber(new Date(2026, 0, 1))).toBe(1);
    expect(dailyNumber(new Date(2026, 11, 13))).toBe(347);
  });
  it('builds a Wordle-style grid', () => {
    const t = dailyShareText({ id: 'x', solved: true, tries: 2, marks: ['🟩🟥', '🟩🟩🟩'] }, 3, 4, 'https://shogi.moe/#/puzzles?daily=1');
    expect(t.split('\n')).toEqual([
      `shogi.moe daily #${dailyNumber()} · mate in 3`, '🟩🟥', '🟩🟩🟩', 'Solved in 2 tries · 🔥 4-day streak', 'https://shogi.moe/#/puzzles?daily=1',
    ]);
  });
});
