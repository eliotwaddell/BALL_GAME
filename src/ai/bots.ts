import type { SearchOptions } from './search';
import { Engine as JsEngine } from './engine';
import { getStrongEngine, type EngineLine } from './usi';
import { Position, SENTE } from '../shogi/position';

export interface BotLevel {
  id: number;
  name: string;
  jp: string;
  blurb: string;
  /** Approximate human strength, for the UI only. */
  rank: string;
  /** Rating used to rate the player's results against this bot. */
  elo: number;
  js: SearchOptions;
  /** If set (and the WASM engine is available), YaneuraOu plays with MultiPV + softmax sampling. */
  yo?: { nodes?: number; movetime?: number; multipv: number; temperature: number };
}

export const BOTS: BotLevel[] = [
  { id: 1, name: 'Hiyoko', jp: 'ひよこ', rank: '30 kyu', elo: 200, blurb: 'Just hatched. Blunders a lot. Perfect for your very first games.', js: { maxDepth: 1, noise: 400, blunderRate: 0.35 } },
  { id: 2, name: 'Kohai', jp: '後輩', rank: '20 kyu', elo: 600, blurb: 'Knows how the pieces move, misses tactics.', js: { maxDepth: 2, noise: 180, blunderRate: 0.1 }, yo: { nodes: 30000, multipv: 12, temperature: 14 } },
  { id: 3, name: 'Club Player', jp: '部員', rank: '12 kyu', elo: 1000, blurb: 'Sees simple captures and threats.', js: { maxDepth: 3, noise: 70, timeMs: 1500 }, yo: { nodes: 30000, multipv: 10, temperature: 7 } },
  { id: 4, name: 'Dojo Regular', jp: '常連', rank: '3 kyu', elo: 1400, blurb: 'Plays real shogi with human-like slips.', js: { timeMs: 1500, noise: 25 }, yo: { nodes: 30000, multipv: 8, temperature: 3.5 } },
  { id: 5, name: 'Sensei', jp: '先生', rank: '2 dan', elo: 1800, blurb: 'Solid shape, sharp attacks. A real test.', js: { timeMs: 3500 }, yo: { nodes: 60000, multipv: 5, temperature: 1.5 } },
  { id: 6, name: 'Oni', jp: '鬼', rank: '5 dan+', elo: 2300, blurb: 'Neural-network engine, short think. Brutal.', js: { timeMs: 6000 }, yo: { movetime: 1500, multipv: 1, temperature: 0 } },
  { id: 7, name: 'Ryūō', jp: '竜王', rank: 'superhuman', elo: 3000, blurb: 'Full strength. Stronger than any human alive.', js: { timeMs: 10000 }, yo: { movetime: 5000, multipv: 1, temperature: 0 } },
];

/** Softer win% curve used for sampling, so lopsided positions still separate good moves from bad. */
const SAMPLE_K = 0.0006;
const winPct = (cp: number) => 100 / (1 + Math.exp(-SAMPLE_K * cp));

/**
 * Pick a move from MultiPV lines with softmax sampling. `temperature` is in win% points:
 * a move that is T points worse than the best is e times less likely to be played.
 */
export function sampleLine(lines: EngineLine[], side: number, temperature: number, rnd = Math.random): EngineLine | null {
  const usable = lines.filter((l) => l.pv.length);
  if (!usable.length) return null;
  const score = (l: EngineLine) => {
    const s = side === SENTE ? l.scoreSente : -l.scoreSente;
    return Math.max(-8000, Math.min(8000, s));
  };
  const best = usable.reduce((a, b) => (score(b) > score(a) ? b : a));
  if (temperature <= 0) return best;
  // never throw away a forced mate we can see
  const mover = side === SENTE ? 1 : -1;
  if (best.mate !== null && best.mate * mover > 0) return best;
  const wmax = winPct(score(best));
  const weights = usable.map((l) => Math.exp((winPct(score(l)) - wmax) / temperature));
  let r = rnd() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < usable.length; i++) { r -= weights[i]; if (r <= 0) return usable[i]; }
  return best;
}

let jsBot: JsEngine | null = null;

/** Ask a bot for its move. Returns a USI move or null (resign / no moves). */
export async function botMove(level: BotLevel, sfen: string): Promise<string | null> {
  if (level.yo) {
    const eng = await getStrongEngine();
    if (eng.strong) {
      const r = await eng.analyze(sfen, { nodes: level.yo.nodes, movetime: level.yo.movetime, multipv: level.yo.multipv });
      const pick = sampleLine(r.lines, Position.fromSfen(sfen).side, level.yo.temperature);
      return pick?.pv[0] ?? r.bestUsi;
    }
  }
  jsBot ??= new JsEngine();
  const r = await jsBot.search(sfen, level.js);
  return r.bestUsi;
}

export function stopJsBot() { jsBot?.stop(); jsBot = null; }

/** Expected score for a player rated `a` against `b`. */
export const expected = (a: number, b: number) => 1 / (1 + 10 ** ((b - a) / 400));

/** Rough kyu/dan label for a rating on the bot scale. */
export function ratingToRank(r: number): string {
  if (r >= 1500) return `${Math.min(9, 1 + Math.floor((r - 1500) / 150))} dan`;
  return `${Math.max(1, Math.min(30, Math.round((1500 - r) / 50) + 1))} kyu`;
}
