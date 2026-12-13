import { describe, it, expect } from 'vitest';
import { Position, STARTPOS } from '../position';
import { Dfpn, solveTsume } from '../dfpn';
import { moveToUsi } from '../notation';
import puzzles from '../../data/puzzles.json';

describe('df-pn tsume solver', () => {
  it('agrees with the verified puzzle bank (length + unique first move)', () => {
    const sample = (puzzles as { sfen: string; mateIn: number; solution: string }[]).filter((_, i) => i % 15 === 0);
    for (const p of sample) {
      // pure df-pn must prove the mate
      const d = new Dfpn(500_000).solve(Position.fromSfen(p.sfen));
      expect(d.status, p.sfen).toBe('mate');
      // the hybrid must also find the shortest line with the known first move
      const r = solveTsume(Position.fromSfen(p.sfen));
      expect(r.status, p.sfen).toBe('mate');
      if (p.mateIn <= 3) expect(r.line.length, p.sfen).toBe(p.mateIn * 2 - 1);
      if (p.mateIn <= 3) expect(moveToUsi(r.line[0]), p.sfen).toBe(p.solution);
      // replaying the line ends in checkmate
      const pos = Position.fromSfen(p.sfen);
      d.line.forEach((m) => pos.makeMove(m));
      expect(pos.isCheckmate()).toBe(true);
    }
  }, 120_000);
  it('reports no mate when there is none', () => {
    expect(new Dfpn().solve(Position.fromSfen(STARTPOS)).status).toBe('nomate');
    expect(new Dfpn().solve(Position.fromSfen('4k4/9/9/9/9/9/9/9/4K4 b P 1')).status).toBe('nomate');
  });
});

import { winPercent, classify, gameAccuracy, newCard, schedule } from '../../ai/review';
describe('review maths', () => {
  it('win% is symmetric and saturates', () => {
    expect(winPercent(0, null, 0)).toBeCloseTo(50);
    expect(winPercent(1000, null, 0) + winPercent(1000, null, 1)).toBeCloseTo(100);
    expect(winPercent(0, 3, 0)).toBe(100);
    expect(classify(25, false)).toBe('blunder');
    expect(classify(25, true)).toBe('best');
    expect(gameAccuracy([0, 0, 0])).toBeGreaterThan(99);
    expect(gameAccuracy([0, 40])!).toBeLessThan(70);
  });
  it('spaced repetition grows intervals and resets on lapse', () => {
    let c = newCard({ id: 'x', sfen: '', played: '', best: '', bestScore: 0, side: 0 }, 0);
    c = schedule(c, 2, 0); expect(c.interval).toBe(1);
    c = schedule(c, 2, 0); expect(c.interval).toBe(3);
    c = schedule(c, 2, 0); expect(c.interval).toBeGreaterThan(6);
    c = schedule(c, 0, 0); expect(c.interval).toBe(0); expect(c.lapses).toBe(1);
  });
});
