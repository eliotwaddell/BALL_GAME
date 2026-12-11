/**
 * Game-review maths. Evaluations are mapped to a win probability so that a 300cp swing in a
 * balanced position counts far more than the same swing when one side is already crushing.
 */
export const WIN_K = 0.0016; // logistic scale tuned for shogi centipawns (shogi evals run larger than chess)

export function winPercent(cpSente: number, mate: number | null, side: 0 | 1): number {
  let wp: number;
  if (mate !== null) wp = mate > 0 ? 100 : 0;
  else wp = 50 + 50 * (2 / (1 + Math.exp(-WIN_K * cpSente)) - 1);
  return side === 0 ? wp : 100 - wp;
}

export type Classification = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export function classify(dropWp: number, playedBest: boolean): Classification {
  if (playedBest) return 'best';
  if (dropWp >= 20) return 'blunder';
  if (dropWp >= 12) return 'mistake';
  if (dropWp >= 6) return 'inaccuracy';
  return 'good';
}

/** Per-move accuracy (0-100) from the drop in win%, same curve family as popular chess sites. */
export function moveAccuracy(dropWp: number): number {
  const a = 103.1668 * Math.exp(-0.04354 * Math.max(0, dropWp)) - 3.1669;
  return Math.max(0, Math.min(100, a));
}

export function gameAccuracy(drops: number[]): number | null {
  if (!drops.length) return null;
  // harmonic-ish blend: arithmetic mean pulled toward the worst moves
  const accs = drops.map(moveAccuracy);
  const mean = accs.reduce((a, b) => a + b, 0) / accs.length;
  const harm = accs.length / accs.reduce((a, b) => a + 1 / Math.max(1, b), 0);
  return Math.round(((mean + harm) / 2) * 10) / 10;
}

// ---- spaced repetition (SM-2 style) ------------------------------------------------------

export interface Card {
  id: string;
  sfen: string;
  played: string;
  best: string;
  bestScore: number; // centipawns from the side to move
  side: 0 | 1;
  gameId?: string;
  added: number;
  due: number;
  interval: number; // days
  ease: number;
  reps: number;
  lapses: number;
}

const DAY = 86_400_000;

export function newCard(c: Omit<Card, 'added' | 'due' | 'interval' | 'ease' | 'reps' | 'lapses'>, now = Date.now()): Card {
  return { ...c, added: now, due: now, interval: 0, ease: 2.5, reps: 0, lapses: 0 };
}

/** Grade: 0 = failed, 1 = hard (solved after a hint), 2 = good. */
export function schedule(card: Card, grade: 0 | 1 | 2, now = Date.now()): Card {
  if (grade === 0) {
    return { ...card, lapses: card.lapses + 1, reps: 0, interval: 0, ease: Math.max(1.3, card.ease - 0.2), due: now + 10 * 60_000 };
  }
  const reps = card.reps + 1;
  let interval = reps === 1 ? 1 : reps === 2 ? 3 : Math.round(card.interval * card.ease);
  if (grade === 1) interval = Math.max(1, Math.round(interval * 0.6));
  const ease = Math.max(1.3, card.ease + (grade === 2 ? 0.05 : -0.15));
  return { ...card, reps, interval, ease, due: now + interval * DAY };
}
