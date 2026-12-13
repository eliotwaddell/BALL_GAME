import { describe, it, expect } from 'vitest';
import { ACHIEVEMENTS, newlyEarned, type AchStats } from '../achievements';

const s0: AchStats = {
  lessonsDone: 0, totalLessons: 22, puzzlesSolved: 0, puzzleRating: 800, bestStreak: 0, rushBest: 0, botWins: {},
  dayStreak: 0, dailyStreak: 0, reviews: [], openingsMastered: 0, totalOpenings: 7, cardsReviewed: 0, pathRank: 0, castlesAtPar: 0, castlesBuilt: 0, totalCastles: 5, ladderBest: 0, ladderLen: 7, hisshiSolved: 0, tacticsSolved: 0, tacticsRating: 1200,
};

describe('achievements', () => {
  it('ids are unique', () => expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length));
  it('nothing is earned at the start', () => expect(newlyEarned(s0, {})).toEqual([]));
  it('earns and does not repeat', () => {
    const s = { ...s0, lessonsDone: 1, botWins: { 1: 1 }, puzzlesSolved: 12 };
    const ids = newlyEarned(s, {}).map((a) => a.id);
    expect(ids).toEqual(['lesson1', 'beat1', 'tsume10']);
    expect(newlyEarned(s, { lesson1: 1, beat1: 1, tsume10: 1 })).toEqual([]);
  });
  it('clean sheet needs a long game', () => {
    expect(newlyEarned({ ...s0, reviews: [{ accuracy: 95, blunders: 0, plies: 30 }] }, {}).map((a) => a.id)).toEqual(['review1']);
    expect(newlyEarned({ ...s0, reviews: [{ accuracy: 95, blunders: 0, plies: 100 }] }, {}).map((a) => a.id)).toEqual(['review1', 'clean', 'acc90']);
  });
});
