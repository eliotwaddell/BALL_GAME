import { describe, it, expect } from 'vitest';
import { RANKS, currentRankIndex, dailyPlan, rankPassed, type PathStats } from '../path';

const base: PathStats = {
  lessonsDone: 0, totalLessons: 22, puzzleRating: 800, puzzlesSolved: 0, mate5Solved: 0, rushBest: 0,
  playRating: 600, ratedGames: 0, botWins: {}, openingsMastered: 0, totalOpenings: 7, reviews: 0,
  recentAccuracy: null, recentReviewCount: 0, cardsReviewed: 0,
};

describe('Road to Meijin', () => {
  it('starts at 30 kyu', () => {
    expect(currentRankIndex(base)).toBe(0);
    expect(RANKS[0].reqs).toHaveLength(0);
  });

  it('advances in order and needs every requirement', () => {
    expect(currentRankIndex({ ...base, lessonsDone: 10 })).toBe(0);
    expect(currentRankIndex({ ...base, lessonsDone: 10, botWins: { 1: 1 } })).toBe(1);
    // passing a later exam alone does not skip ranks
    expect(currentRankIndex({ ...base, puzzleRating: 2500, botWins: { 7: 5 } })).toBe(0);
  });

  it('counts wins against stronger bots for weaker requirements', () => {
    const s = { ...base, lessonsDone: 22, puzzlesSolved: 20, botWins: { 3: 1 } };
    expect(currentRankIndex(s)).toBe(2);
  });

  it('keeps an earned rank even when stats drop', () => {
    expect(currentRankIndex(base, 4)).toBe(4);
  });

  it('a maxed-out player reaches Meijin', () => {
    const god: PathStats = {
      ...base, lessonsDone: 22, puzzleRating: 2600, puzzlesSolved: 1000, mate5Solved: 384, rushBest: 40,
      playRating: 3000, ratedGames: 100, botWins: { 7: 3, 6: 3 }, openingsMastered: 7, reviews: 50,
      recentAccuracy: 92, recentReviewCount: 10, cardsReviewed: 200,
    };
    expect(currentRankIndex(god)).toBe(RANKS.length - 1);
  });

  it('accuracy needs at least 5 reviews', () => {
    const shodan = RANKS.find((r) => r.id === '1d')!;
    const s = { ...base, puzzleRating: 1500, playRating: 1400, ratedGames: 10, mate5Solved: 25, recentAccuracy: 95 };
    expect(rankPassed(shodan, { ...s, recentReviewCount: 4 })).toBe(false);
    expect(rankPassed(shodan, { ...s, recentReviewCount: 5 })).toBe(true);
  });

  it('daily plan grows with rank', () => {
    expect(dailyPlan(0, base, 0).map((t) => t.id)).toEqual(['lesson', 'tsume']);
    const late = dailyPlan(6, { ...base, lessonsDone: 22, openingsMastered: 7 }, 3).map((t) => t.id);
    expect(late).toEqual(['tsume', 'game', 'review', 'cards', 'rush']);
  });
});
