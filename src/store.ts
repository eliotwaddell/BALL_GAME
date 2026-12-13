import { useSyncExternalStore } from 'react';
import type { Card } from './ai/review';

/** Tiny localStorage-backed store with React subscription. */
export function createStore<T>(key: string, initial: T) {
  const fullKey = `shogi.moe/${key}`;
  let value: T = initial;
  try {
    const raw = localStorage.getItem(fullKey);
    if (raw) value = { ...initial, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  const listeners = new Set<() => void>();
  const get = () => value;
  const set = (patch: Partial<T> | ((v: T) => Partial<T>)) => {
    const p = typeof patch === 'function' ? (patch as (v: T) => Partial<T>)(value) : patch;
    value = { ...value, ...p };
    try { localStorage.setItem(fullKey, JSON.stringify(value)); } catch { /* ignore */ }
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
  const use = () => useSyncExternalStore(subscribe, get, get);
  return { get, set, use, subscribe };
}

export type PieceStyle = 'classic' | 'guided' | 'western' | 'traditional';
export type NotationStyle = 'western' | 'japanese';

export type UiTheme = 'auto' | 'night' | 'day' | 'sakura' | 'matcha' | 'sumi' | 'ocean' | 'momiji' | 'shinjuku' | 'washi';
export type BoardTheme = 'kaya' | 'hinoki' | 'walnut' | 'cherry' | 'paper' | 'marble' | 'slate' | 'ice' | 'green' | 'midnight';
export type SoundPack = 'clack' | 'pachi' | 'soft';
export type PieceSkin = 'classic' | 'ivory' | 'dark' | 'sakura' | 'jade' | 'boxwood' | 'lacquer' | 'gold' | 'neon';

export const settings = createStore('settings', {
  theme: 'auto' as UiTheme,
  boardTheme: 'kaya' as BoardTheme,
  pieceSkin: 'classic' as PieceSkin,
  haptics: true,
  pieceStyle: 'guided' as PieceStyle,
  notation: 'western' as NotationStyle,
  sound: true,
  soundPack: 'clack' as SoundPack,
  /** Read moves aloud in Japanese. */
  voice: false,
  /** Falling petals / leaves on seasonal themes. */
  ambient: true,
  /** Road to Meijin look: plain ladder, or the cultivation-journey map. */
  roadStyle: 'classic' as 'classic' | 'ascension',
  showLegal: true,
  coach: true,
  /** Highlight your undefended pieces that are under attack (vs computer). */
  threats: true,
});

export interface SavedGame {
  id: string;
  date: number;
  startSfen: string;
  moves: string[];
  sente: string;
  gote: string;
  result: string;
  winner: 0 | 1 | null;
  userColor: 0 | 1 | null;
}

export const progress = createStore('progress', {
  lessonsDone: {} as Record<string, number>, // lesson id -> stars (1-3)
  xp: 0,
  puzzleRating: 800,
  puzzlesSolved: {} as Record<string, boolean>, // id -> solved first try
  puzzleStreak: 0,
  bestStreak: 0,
  games: [] as SavedGame[],
  stats: { wins: 0, losses: 0, draws: 0 },
  rushBest: 0,
  /** Elo-style rating from even games against the computer. */
  playRating: 600,
  ratedGames: 0,
  ratingHistory: [] as { t: number; r: number }[],
  /** Spaced-repetition deck built from mistakes found in game reviews. */
  deck: [] as Card[],
  /** Local dates (YYYY-MM-DD) on which the user trained or played. */
  activeDays: [] as string[],
  /** Summaries of reviewed games the user played (newest last). */
  reviews: [] as ReviewSummary[],
  /** Rated (even, unassisted) wins against each bot level. */
  botWins: {} as Record<number, number>,
  /** Daily puzzle results by local date: emoji marks per attempt, attempts, solved. */
  dailyLog: {} as Record<string, DailyResult>,
  /** Hisshi (brinkmate) puzzles. */
  hisshiRating: 1200,
  hisshiSolved: {} as Record<string, boolean>,
  /** Best-move tactics mined from real games. */
  tacticsRating: 1200,
  tacticsSolved: {} as Record<string, boolean>,
  /** Handicap ladder: unassisted wins receiving a handicap, keyed 'level:handicap'. */
  handicapWins: {} as Record<string, number>,
  /** Game library: best Guess-the-move score (%) per game. */
  guessScores: {} as Record<string, number>,
  /** Castle builder: fewest moves used to build each castle. */
  castles: {} as Record<string, number>,
  /** Unlocked achievements: id -> time unlocked. */
  achievements: {} as Record<string, number>,
  /** Highest Road to Meijin rank earned (index into RANKS). Ranks are never lost. */
  pathRank: 0,
  /** Today's training counters for the daily plan. */
  daily: { date: '', tsume: 0, games: 0, reviews: 0, cards: 0, openings: 0, rush: 0, lessons: 0 },
});

export interface DailyResult { id: string; solved: boolean; tries: number; marks: string[] }

/** Daily puzzle number: #1 was 1 January 2026. */
export function dailyNumber(d = new Date()): number {
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 86_400_000) + 1;
}

/** Build the Wordle-style share text for today's daily puzzle. */
export function dailyShareText(r: DailyResult, mateIn: number, streak: number, url: string): string {
  const head = `shogi.moe daily #${dailyNumber()} · mate in ${mateIn}`;
  const grid = r.marks.join('\n');
  const verdict = r.solved ? (r.tries === 1 ? 'Solved first try' : `Solved in ${r.tries} tries`) : 'Not today 🥲';
  return [head, grid, verdict + (streak > 1 ? ` · 🔥 ${streak}-day streak` : ''), url].join('\n');
}

export type DailyKey = 'tsume' | 'games' | 'reviews' | 'cards' | 'openings' | 'rush' | 'lessons';
/** Count one unit of today's training. */
export function bumpDaily(key: DailyKey, n = 1) {
  progress.set((p) => {
    const t = today();
    const d = p.daily.date === t ? p.daily : { date: t, tsume: 0, games: 0, reviews: 0, cards: 0, openings: 0, rush: 0, lessons: 0 };
    return { daily: { ...d, [key]: d[key] + n } };
  });
}
export function todayCounts() {
  const d = progress.get().daily;
  return d.date === today() ? d : { date: today(), tsume: 0, games: 0, reviews: 0, cards: 0, openings: 0, rush: 0, lessons: 0 };
}

export interface ReviewSummary {
  id: string; date: number; color: 0 | 1; accuracy: number; plies: number;
  inaccuracies: number; mistakes: number; blunders: number;
  /** Mistakes + blunders by game phase. */
  phase: { opening: number; middle: number; end: number };
}

export function saveReview(r: ReviewSummary) {
  if (!progress.get().reviews.some((x) => x.id === r.id)) bumpDaily('reviews');
  progress.set((p) => ({ reviews: [...p.reviews.filter((x) => x.id !== r.id), r].slice(-100) }));
}

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Every progress update comes from a user action, so it marks the day as active.
progress.subscribe(() => {
  const t = today();
  const days = progress.get().activeDays;
  if (days[days.length - 1] !== t) progress.set({ activeDays: [...days, t].slice(-400) });
});

/** Consecutive active days ending today (or yesterday, so the streak survives until tonight). */
export function dayStreak(days: string[]): number {
  const set = new Set(days);
  const d = new Date();
  if (!set.has(today(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(today(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export function addCards(cards: Card[]): number {
  let added = 0;
  progress.set((p) => {
    const have = new Set(p.deck.map((c) => c.id));
    const fresh = cards.filter((c) => !have.has(c.id));
    added = fresh.length;
    return { deck: [...p.deck, ...fresh] };
  });
  return added;
}

export function saveGame(g: SavedGame) {
  progress.set((p) => {
    const games = [g, ...p.games.filter((x) => x.id !== g.id)].slice(0, 200);
    const stats = { ...p.stats };
    if (g.userColor !== null) {
      if (g.winner === null) stats.draws++;
      else if (g.winner === g.userColor) stats.wins++;
      else stats.losses++;
    }
    return { games, stats };
  });
}

/** Apply theme attributes to <html>; call once at startup. */
export function applyTheme() {
  const apply = () => {
    const s = settings.get();
    const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
    const theme = s.theme === 'auto' ? (dark ? 'night' : 'day') : s.theme;
    const el = document.documentElement;
    el.dataset.theme = theme;
    el.dataset.board = s.boardTheme;
    el.dataset.pieces = s.pieceSkin;
    el.dataset.ambient = s.ambient ? 'on' : 'off';
    const bg = getComputedStyle(el).getPropertyValue('--bg').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg || '#17141f');
  };
  apply();
  settings.subscribe(apply);
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', apply);
}

/** Per-opening mastery: number of clean (mistake-free) run-throughs. */
export const openingProgress = createStore('openings', { clean: {} as Record<string, number> });
