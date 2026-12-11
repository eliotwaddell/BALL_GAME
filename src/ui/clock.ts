import { useEffect, useRef, useState } from 'react';

/** Japanese-style time control: main time, then a fixed byoyomi period per move. */
export interface TimeControl { id: string; name: string; main: number; byoyomi: number; increment: number }

export const TIME_CONTROLS: TimeControl[] = [
  { id: 'none', name: 'Untimed', main: 0, byoyomi: 0, increment: 0 },
  { id: '30s', name: '30 s per move', main: 0, byoyomi: 30, increment: 0 },
  { id: '3+10', name: '3 min + 10 s byoyomi', main: 180, byoyomi: 10, increment: 0 },
  { id: '10+30', name: '10 min + 30 s byoyomi', main: 600, byoyomi: 30, increment: 0 },
  { id: '5+5f', name: '5 min + 5 s Fischer', main: 300, byoyomi: 0, increment: 5 },
  { id: '15+60', name: '15 min + 60 s byoyomi', main: 900, byoyomi: 60, increment: 0 },
];

export interface ClockState { main: [number, number]; period: [number, number] }

/**
 * Two-sided clock. `turn` is whose clock runs, null pauses it.
 * Calls `onFlag(color)` once when a side runs out.
 */
export function useClock(tc: TimeControl, turn: 0 | 1 | null, ply: number, onFlag: (c: 0 | 1) => void) {
  const timed = tc.id !== 'none';
  const [state, setState] = useState<ClockState>({ main: [tc.main * 1000, tc.main * 1000], period: [tc.byoyomi * 1000, tc.byoyomi * 1000] });
  const last = useRef(Date.now());
  const prevTurn = useRef<0 | 1 | null>(turn);
  const prevPly = useRef(ply);
  const flagged = useRef(false);
  const flagCb = useRef(onFlag);
  flagCb.current = onFlag;

  // A move was played: credit increment / reset byoyomi for the side that just moved.
  useEffect(() => {
    if (!timed) return;
    if (ply !== prevPly.current) {
      const mover = prevTurn.current;
      prevPly.current = ply;
      if (mover !== null && ply > 0) {
        setState((s) => {
          const main = [...s.main] as [number, number];
          const period = [...s.period] as [number, number];
          if (main[mover] > 0) main[mover] += tc.increment * 1000;
          period[mover] = tc.byoyomi * 1000;
          return { main, period };
        });
      }
    }
    prevTurn.current = turn;
    last.current = Date.now();
  }, [ply, turn, timed, tc]);

  useEffect(() => {
    if (!timed || turn === null) return;
    last.current = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      let dt = now - last.current;
      last.current = now;
      setState((s) => {
        const main = [...s.main] as [number, number];
        const period = [...s.period] as [number, number];
        if (main[turn] > 0) {
          const use = Math.min(main[turn], dt);
          main[turn] -= use; dt -= use;
        }
        if (dt > 0) {
          if (tc.byoyomi > 0) period[turn] = Math.max(0, period[turn] - dt);
          else period[turn] = 0;
          if (period[turn] <= 0 && !flagged.current) { flagged.current = true; setTimeout(() => flagCb.current(turn), 0); }
        }
        return { main, period };
      });
    }, 100);
    return () => clearInterval(id);
  }, [turn, timed, tc]);

  return { timed, state };
}

export function formatClock(main: number, period: number, tc: TimeControl): { text: string; byoyomi: boolean; low: boolean } {
  if (main > 0 || tc.byoyomi === 0) {
    const t = Math.max(0, main);
    const s = Math.ceil(t / 1000);
    const text = t < 10000 && tc.byoyomi === 0 ? (t / 1000).toFixed(1) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    return { text, byoyomi: false, low: tc.byoyomi === 0 && t < 20000 };
  }
  const s = Math.ceil(period / 1000);
  return { text: `${s}`, byoyomi: true, low: s <= 10 };
}
