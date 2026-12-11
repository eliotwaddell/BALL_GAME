import { describe, it, expect } from 'vitest';
import { Position, perft, STARTPOS, isDrop, dropType, moveTo, P } from '../position';
import { moveToUsi, parseLegalUsi, moveToWestern } from '../notation';
import { Game } from '../game';

describe('perft', () => {
  const pos = Position.fromSfen(STARTPOS);
  it('startpos depth 1-3', () => {
    expect(perft(pos, 1)).toBe(30);
    expect(perft(pos, 2)).toBe(900);
    expect(perft(pos, 3)).toBe(25470);
  });
  it('startpos depth 4', () => {
    expect(perft(pos, 4)).toBe(719731);
  }, 60000);
  it('hash restored after search', () => {
    const p = Position.fromSfen(STARTPOS);
    const k = p.key();
    perft(p, 3);
    expect(p.key()).toBe(k);
    expect(p.toSfen()).toBe(STARTPOS);
  });
  // Well-known "Kiwipete-like" shogi perft position (from YaneuraOu / python-shogi test suites)
  it('complex middle-game position depth 1-2', () => {
    const p = Position.fromSfen('l6nl/5+P1gk/2np1S3/p1p4Pp/3P2Sp1/1PPb2P1P/P5GS1/R8/LN4bKL w RGgsn5p 1');
    expect(perft(p, 1)).toBe(207);
    expect(perft(p, 2)).toBe(28684);
  });
});

describe('rules', () => {
  it('sfen roundtrip', () => {
    const s = 'l6nl/5+P1gk/2np1S3/p1p4Pp/3P2Sp1/1PPb2P1P/P5GS1/R8/LN4bKL w RGgsn5p 1';
    expect(Position.fromSfen(s).toSfen()).toBe(s);
  });
  it('nifu: cannot drop pawn on file with own pawn', () => {
    const p = Position.fromSfen('4k4/9/9/9/9/9/4P4/9/4K4 b P 1');
    const drops = p.legalMoves().filter((m) => isDrop(m) && dropType(m) === P);
    expect(drops.some((m) => moveToUsi(m)[2] === '5')).toBe(false);
    expect(drops.length).toBeGreaterThan(0);
  });
  it('uchifuzume: pawn drop mate is illegal', () => {
    // Gote king on 1a boxed in by own pieces / sente gold, pawn drop on 1b would mate.
    const p = Position.fromSfen('7nk/9/7G1/9/9/9/9/9/4K4 b P 1');
    expect(parseLegalUsi(p, 'P*1b')).toBeNull();
  });
  it('pawn drop check that is not mate is legal', () => {
    const p = Position.fromSfen('8k/9/9/9/9/9/9/9/4K4 b P 1');
    expect(parseLegalUsi(p, 'P*1b')).not.toBeNull();
  });
  it('forced promotion on last rank', () => {
    const p = Position.fromSfen('4k4/P8/9/9/9/9/9/9/4K4 b - 1');
    const moves = p.legalMoves().filter((m) => !isDrop(m) && moveTo(m) < 9).map(moveToUsi);
    expect(moves).toEqual(['9b9a+']);
  });
  it('western notation', () => {
    const p = Position.fromSfen(STARTPOS);
    expect(moveToWestern(p, parseLegalUsi(p, '7g7f')!)).toBe('P-7f');
  });
  it('detects checkmate', () => {
    const g = new Game('4k4/9/4G4/9/9/9/9/9/4K4 b G 1');
    g.play(parseLegalUsi(g.pos, 'G*5b')!);
    expect(g.result?.reason).toBe('checkmate');
    expect(g.result?.winner).toBe(0);
  });
  it('detects sennichite', () => {
    const g = new Game();
    for (let i = 0; i < 3; i++) for (const s of ['5i4h', '5a4b', '4h5i', '4b5a']) g.play(parseLegalUsi(g.pos, s)!);
    expect(g.result?.reason).toBe('repetition');
  });
});

import { parseKif, toKif } from '../kif';
describe('kif', () => {
  it('parses a KIF record and round-trips', () => {
    const kif = `手合割：平手
先手：A
後手：B
手数----指手---------消費時間--
   1 ７六歩(77)   ( 0:01/00:00:01)
   2 ３四歩(33)   ( 0:01/00:00:01)
   3 ２二角成(88) ( 0:01/00:00:02)
   4 同　銀(31)   ( 0:01/00:00:02)
   5 ４五角打     ( 0:01/00:00:03)
   6 投了`;
    const r = parseKif(kif);
    expect(r.moves.length).toBe(5);
    expect(r.sente).toBe('A');
    const g = new Game(r.startSfen);
    r.moves.forEach((m) => g.play(m));
    const back = parseKif(toKif(g));
    expect(back.moves).toEqual(r.moves);
  });
});

import { parseInfo } from '../../ai/usi';
import { sampleLine } from '../../ai/bots';
describe('usi', () => {
  it('parses info lines from the side to move', () => {
    const l = parseInfo('info depth 12 seldepth 18 score cp 85 multipv 2 nodes 12345 nps 400000 pv 7g7f 3c3d', 1)!;
    expect(l.depth).toBe(12); expect(l.multipv).toBe(2); expect(l.scoreSente).toBe(-85); expect(l.pv).toEqual(['7g7f', '3c3d']);
    const m = parseInfo('info depth 5 score mate 3 pv G*5b', 0)!;
    expect(m.mate).toBe(3); expect(m.scoreSente).toBeGreaterThan(20000);
    expect(parseInfo('info string hello', 0)).toBeNull();
  });
  it('softmax sampling respects temperature', () => {
    const lines = [
      { multipv: 1, depth: 1, scoreSente: 100, mate: null, nodes: 0, nps: 0, pv: ['a'] },
      { multipv: 2, depth: 1, scoreSente: -400, mate: null, nodes: 0, nps: 0, pv: ['b'] },
    ];
    expect(sampleLine(lines, 0, 0)!.pv[0]).toBe('a');
    let b = 0;
    for (let i = 0; i < 2000; i++) if (sampleLine(lines, 0, 100, Math.random)!.pv[0] === 'b') b++;
    expect(b).toBeGreaterThan(5); expect(b).toBeLessThan(150);
    expect(sampleLine(lines, 1, 0)!.pv[0]).toBe('b'); // gote prefers sente-negative
  });
});
