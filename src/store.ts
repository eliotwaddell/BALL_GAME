import { useSyncExternalStore } from 'react';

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

export type PieceStyle = 'classic' | 'guided' | 'western';
export type NotationStyle = 'western' | 'japanese';

export const settings = createStore('settings', {
  pieceStyle: 'guided' as PieceStyle,
  notation: 'western' as NotationStyle,
  sound: true,
  showLegal: true,
  coach: true,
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
});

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
