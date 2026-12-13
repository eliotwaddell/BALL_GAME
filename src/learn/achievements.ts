/** Achievements: one-off milestones, computed from progress. Pure, so they can be tested. */

export interface AchStats {
  lessonsDone: number;
  totalLessons: number;
  puzzlesSolved: number;
  puzzleRating: number;
  bestStreak: number;
  rushBest: number;
  botWins: Record<number, number>;
  dayStreak: number;
  dailyStreak: number;
  reviews: { accuracy: number; blunders: number; plies: number }[];
  openingsMastered: number;
  totalOpenings: number;
  cardsReviewed: number;
  pathRank: number;
  castlesAtPar: number;
  castlesBuilt: number;
  ladderBest: number;
  hisshiSolved: number;
  tacticsSolved: number;
  tacticsRating: number;
  ladderLen: number;
  totalCastles: number;
}

export interface Achievement { id: string; icon: string; name: string; desc: string; test: (s: AchStats) => boolean }

const beat = (level: number, icon: string, name: string, bot: string): Achievement => ({
  id: `beat${level}`, icon, name, desc: `Beat ${bot} in a rated game`, test: (s) => (s.botWins[level] ?? 0) > 0,
});

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'lesson1', icon: '🌱', name: 'First steps', desc: 'Finish your first lesson', test: (s) => s.lessonsDone >= 1 },
  { id: 'graduate', icon: '🎓', name: 'Graduate', desc: 'Finish every lesson', test: (s) => s.lessonsDone >= s.totalLessons },
  beat(1, '🐣', 'Hatchling', 'Hiyoko'),
  beat(2, '🎒', 'Senpai now', 'Kohai'),
  beat(3, '🏫', 'Club champion', 'Club Player'),
  beat(4, '🥋', 'Dojo breaker', 'Dojo Regular'),
  beat(5, '📜', 'Student surpasses teacher', 'Sensei'),
  beat(6, '👹', 'Demon slayer', 'Oni'),
  beat(7, '🐉', 'Dragon King', 'Ryūō at full strength'),
  { id: 'tsume10', icon: '✦', name: 'Tsume taster', desc: 'Solve 10 tsume', test: (s) => s.puzzlesSolved >= 10 },
  { id: 'tsume100', icon: '✴', name: 'Tsume regular', desc: 'Solve 100 tsume', test: (s) => s.puzzlesSolved >= 100 },
  { id: 'tsume500', icon: '🌟', name: 'Tsume addict', desc: 'Solve 500 tsume', test: (s) => s.puzzlesSolved >= 500 },
  { id: 'tsume1000', icon: '💫', name: 'Tsume monk', desc: 'Solve 1,000 tsume', test: (s) => s.puzzlesSolved >= 1000 },
  { id: 'pr1500', icon: '📈', name: 'Sharp eyes', desc: 'Reach puzzle rating 1500', test: (s) => s.puzzleRating >= 1500 },
  { id: 'pr2000', icon: '🦅', name: 'Hawk eyes', desc: 'Reach puzzle rating 2000', test: (s) => s.puzzleRating >= 2000 },
  { id: 'streak10', icon: '🔥', name: 'On fire', desc: 'Solve 10 puzzles in a row', test: (s) => s.bestStreak >= 10 },
  { id: 'streak25', icon: '☄️', name: 'Unstoppable', desc: 'Solve 25 puzzles in a row', test: (s) => s.bestStreak >= 25 },
  { id: 'rush15', icon: '⚡', name: 'Quick hands', desc: 'Score 15 in Puzzle Rush', test: (s) => s.rushBest >= 15 },
  { id: 'rush25', icon: '🌩', name: 'Lightning', desc: 'Score 25 in Puzzle Rush', test: (s) => s.rushBest >= 25 },
  { id: 'days7', icon: '📅', name: 'One week', desc: 'Train 7 days in a row', test: (s) => s.dayStreak >= 7 },
  { id: 'days30', icon: '🗓', name: 'Habit formed', desc: 'Train 30 days in a row', test: (s) => s.dayStreak >= 30 },
  { id: 'days100', icon: '⛩', name: 'Hundred days', desc: 'Train 100 days in a row', test: (s) => s.dayStreak >= 100 },
  { id: 'daily7', icon: '🧩', name: 'Daily devotee', desc: 'Solve the daily puzzle 7 days in a row', test: (s) => s.dailyStreak >= 7 },
  { id: 'review1', icon: '🔍', name: 'Self-critic', desc: 'Review one of your own games', test: (s) => s.reviews.length >= 1 },
  { id: 'review25', icon: '🧠', name: 'Student of the game', desc: 'Review 25 of your games', test: (s) => s.reviews.length >= 25 },
  { id: 'clean', icon: '💎', name: 'Clean sheet', desc: 'Play a reviewed game of 40+ moves with no blunders', test: (s) => s.reviews.some((r) => r.blunders === 0 && r.plies >= 80) },
  { id: 'acc90', icon: '🎯', name: 'Precision', desc: 'Score 90% accuracy in a reviewed game of 30+ moves', test: (s) => s.reviews.some((r) => r.accuracy >= 90 && r.plies >= 60) },
  { id: 'opening1', icon: '📖', name: 'Book learner', desc: 'Master an opening line', test: (s) => s.openingsMastered >= 1 },
  { id: 'openingAll', icon: '📚', name: 'Walking joseki', desc: 'Master every opening line', test: (s) => s.openingsMastered >= s.totalOpenings },
  { id: 'castle1', icon: '🏯', name: 'Home sweet home', desc: 'Build your first castle', test: (s) => s.castlesBuilt >= 1 },
  { id: 'castleAll', icon: '🏰', name: 'Master builder', desc: 'Build every castle at par', test: (s) => s.castlesAtPar >= s.totalCastles },
  { id: 'ladder3', icon: '🪜', name: 'Teaching games', desc: 'Clear 3 stages of the handicap ladder', test: (s) => s.ladderBest >= 3 },
  { id: 'ladderAll', icon: '🎌', name: 'Graduation', desc: 'Climb the whole handicap ladder against one teacher', test: (s) => s.ladderBest >= s.ladderLen },
  { id: 'tactic1', icon: '🎯', name: 'Sharp eye', desc: 'Solve a best-move puzzle from a real game', test: (s) => s.tacticsSolved >= 1 },
  { id: 'tactic50', icon: '🏹', name: 'Tactician', desc: 'Solve 50 best-move puzzles', test: (s) => s.tacticsSolved >= 50 },
  { id: 'tactic1600', icon: '🦅', name: 'Hawk', desc: 'Reach a 1600 tactics rating', test: (s) => s.tacticsRating >= 1600 },
  { id: 'hisshi1', icon: '🕸', name: 'No escape', desc: 'Solve a hisshi (brinkmate) puzzle', test: (s) => s.hisshiSolved >= 1 },
  { id: 'hisshi25', icon: '⛓', name: 'Endgame artist', desc: 'Solve 25 hisshi puzzles', test: (s) => s.hisshiSolved >= 25 },
  { id: 'cards50', icon: '♻️', name: 'Never again', desc: 'Drill 50 of your own mistakes', test: (s) => s.cardsReviewed >= 50 },
  { id: 'shodan', icon: '🥇', name: 'Black belt', desc: 'Reach Shodan on the Road to Meijin', test: (s) => s.pathRank >= 6 },
  { id: 'meijin', icon: '👑', name: 'Meijin', desc: 'Reach the end of the Road', test: (s) => s.pathRank >= 10 },
];

/** Ids of achievements earned under `s` that are not yet in `have`. */
export function newlyEarned(s: AchStats, have: Record<string, number>): Achievement[] {
  return ACHIEVEMENTS.filter((a) => !have[a.id] && a.test(s));
}
