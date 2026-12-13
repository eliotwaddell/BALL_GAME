/**
 * Road to Meijin: a long-term rank ladder. Each rank is earned by passing an "exam":
 * a set of measurable requirements across every training tool on the site.
 */

export interface PathStats {
  lessonsDone: number;
  totalLessons: number;
  puzzleRating: number;
  puzzlesSolved: number;
  mate5Solved: number;
  rushBest: number;
  playRating: number;
  ratedGames: number;
  botWins: Record<number, number>;
  openingsMastered: number;
  totalOpenings: number;
  reviews: number;
  /** Average accuracy over the last (up to) 10 reviewed games, or null if fewer than `minReviews`. */
  recentAccuracy: number | null;
  recentReviewCount: number;
  cardsReviewed: number;
}

export interface Requirement {
  id: string;
  label: string;
  href: string;
  /** Current value and the target it must reach. */
  value: (s: PathStats) => number;
  target: number | ((s: PathStats) => number);
  /** How to show the value (default: plain number). */
  unit?: '%';
}

export interface Rank {
  id: string;
  name: string;
  jp: string;
  blurb: string;
  reqs: Requirement[];
}

const wins = (level: number, n: number, name: string): Requirement => ({
  id: `beat${level}`, label: n === 1 ? `Beat ${name} in a rated game` : `Beat ${name} in ${n} rated games`,
  href: `#/play?start=1&vs=cpu&level=${level}`, value: (s) => Object.entries(s.botWins).filter(([l]) => +l >= level).reduce((a, [, w]) => a + w, 0), target: n,
});
const puzzle = (r: number): Requirement => ({ id: `pr${r}`, label: `Puzzle rating ${r}`, href: '#/puzzles', value: (s) => s.puzzleRating, target: r });
const play = (r: number): Requirement => ({ id: `play${r}`, label: `Play rating ${r}`, href: '#/play', value: (s) => (s.ratedGames >= 5 ? s.playRating : 0), target: r });
const solved = (n: number): Requirement => ({ id: `solved${n}`, label: `Solve ${n} tsume`, href: '#/puzzles', value: (s) => s.puzzlesSolved, target: n });
const mate5 = (n: number): Requirement => ({ id: `m5-${n}`, label: `Solve ${n} five-move mates first try`, href: '#/puzzles', value: (s) => s.mate5Solved, target: n });
const rush = (n: number): Requirement => ({ id: `rush${n}`, label: `Puzzle Rush score ${n}`, href: '#/puzzles?mode=rush', value: (s) => s.rushBest, target: n });
const openings = (n: number | 'all'): Requirement => ({
  id: `op${n}`, label: n === 'all' ? 'Master every opening line' : `Master ${n} opening line${n === 1 ? '' : 's'}`, href: '#/openings',
  value: (s) => s.openingsMastered, target: n === 'all' ? (s) => s.totalOpenings : n,
});
const reviews = (n: number): Requirement => ({ id: `rev${n}`, label: `Review ${n} of your games`, href: '#/analysis', value: (s) => s.reviews, target: n });
const cards = (n: number): Requirement => ({ id: `cards${n}`, label: `Drill ${n} of your mistakes`, href: '#/puzzles?mode=mistakes', value: (s) => s.cardsReviewed, target: n });
const accuracy = (a: number): Requirement => ({
  id: `acc${a}`, label: `Average ${a}% accuracy (last 10 reviewed games, at least 5)`, href: '#/analysis', unit: '%',
  value: (s) => (s.recentReviewCount >= 5 && s.recentAccuracy !== null ? s.recentAccuracy : 0), target: a,
});
const lessons = (n: number | 'all'): Requirement => ({
  id: `les${n}`, label: n === 'all' ? 'Finish every lesson on The Path' : `Finish ${n} lessons`, href: '#/learn',
  value: (s) => s.lessonsDone, target: n === 'all' ? (s) => s.totalLessons : n,
});

export const RANKS: Rank[] = [
  { id: '30k', name: '30 kyu', jp: '三十級', blurb: 'Everyone starts here. Welcome to the road.', reqs: [] },
  { id: '20k', name: '20 kyu', jp: '二十級', blurb: 'You know how the pieces move.', reqs: [lessons(10), wins(1, 1, 'Hiyoko')] },
  { id: '15k', name: '15 kyu', jp: '十五級', blurb: 'You know every rule and can finish a game.', reqs: [lessons('all'), solved(20), wins(2, 1, 'Kohai')] },
  { id: '10k', name: '10 kyu', jp: '十級', blurb: 'You stop hanging pieces and start seeing mates.', reqs: [puzzle(900), wins(3, 1, 'Club Player'), openings(1)] },
  { id: '5k', name: '5 kyu', jp: '五級', blurb: 'A real club player: castles, plans, and a review habit.', reqs: [puzzle(1100), play(1000), solved(60), reviews(5)] },
  { id: '1k', name: '1 kyu', jp: '一級', blurb: 'One step from shodan. Your tactics are getting sharp.', reqs: [puzzle(1300), wins(4, 2, 'Dojo Regular'), openings(3), rush(12), cards(20)] },
  { id: '1d', name: 'Shodan', jp: '初段', blurb: 'The black belt of shogi. Most players never get here.', reqs: [puzzle(1500), play(1400), mate5(25), accuracy(70)] },
  { id: '3d', name: '3 dan', jp: '三段', blurb: 'Strong amateur. You win games by reading, not hoping.', reqs: [puzzle(1750), wins(5, 2, 'Sensei'), openings('all'), rush(20), cards(100)] },
  { id: '5d', name: '5 dan', jp: '五段', blurb: 'Top amateur. Prefectural champion territory.', reqs: [puzzle(2000), play(1900), mate5(100), accuracy(80)] },
  { id: 'pro', name: 'Pro 4 dan', jp: '四段', blurb: 'The professional line. Only a few graduate from the Shōreikai each year.', reqs: [puzzle(2200), wins(6, 3, 'Oni'), rush(30), mate5(250)] },
  { id: 'meijin', name: 'Meijin', jp: '名人', blurb: 'The oldest title in shogi, held for 400 years. If the stars align.', reqs: [wins(7, 1, 'Ryūō'), accuracy(90)] },
];

export const targetOf = (r: Requirement, s: PathStats) => (typeof r.target === 'function' ? r.target(s) : r.target);
export const reqDone = (r: Requirement, s: PathStats) => r.value(s) >= targetOf(r, s);
export const rankPassed = (rank: Rank, s: PathStats) => rank.reqs.every((r) => reqDone(r, s));

/** Index of the highest rank reached. Ranks must be passed in order; `from` is a rank already earned (ranks are never lost). */
export function currentRankIndex(s: PathStats, from = 0): number {
  let i = Math.max(0, Math.min(from, RANKS.length - 1));
  while (i + 1 < RANKS.length && rankPassed(RANKS[i + 1], s)) i++;
  return i;
}

export interface DailyTask { id: string; label: string; href: string; key: 'tsume' | 'games' | 'reviews' | 'cards' | 'openings' | 'rush' | 'lessons'; target: number }

/** Today's training plan, shaped by the current rank. */
export function dailyPlan(rankIdx: number, s: PathStats, cardsDue: number): DailyTask[] {
  const plan: DailyTask[] = [];
  if (s.lessonsDone < s.totalLessons) plan.push({ id: 'lesson', label: 'Finish a lesson', href: '#/learn', key: 'lessons', target: 1 });
  const tsume = rankIdx < 3 ? 5 : rankIdx < 6 ? 10 : 15;
  plan.push({ id: 'tsume', label: `Solve ${tsume} tsume at your level`, href: '#/puzzles', key: 'tsume', target: tsume });
  if (rankIdx >= 1) plan.push({ id: 'game', label: 'Play a rated game', href: '#/play', key: 'games', target: 1 });
  if (rankIdx >= 3) plan.push({ id: 'review', label: 'Review a game you played', href: '#/analysis', key: 'reviews', target: 1 });
  if (cardsDue > 0) plan.push({ id: 'cards', label: `Drill your due mistakes (${Math.min(cardsDue, 10)})`, href: '#/puzzles?mode=mistakes', key: 'cards', target: Math.min(cardsDue, 10) });
  if (rankIdx >= 2 && s.openingsMastered < s.totalOpenings) plan.push({ id: 'opening', label: 'Run an opening line', href: '#/openings', key: 'openings', target: 1 });
  else if (rankIdx >= 4) plan.push({ id: 'rush', label: 'One Puzzle Rush', href: '#/puzzles?mode=rush', key: 'rush', target: 1 });
  return plan;
}
