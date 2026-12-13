import { describe, it, expect } from 'vitest';
import { explainMistake } from '../explain';
import { moveToWestern } from '../../shogi/notation';

const fmt = moveToWestern;

describe('explainMistake', () => {
  it('says a moved piece can simply be taken', () => {
    const out = explainMistake({ before: 'b3k4/9/9/9/9/9/9/9/4KR3 b - 1', played: '4i4f', best: null, reply: '9a4f', bestMate: null, replyMate: null, fmt });
    expect(out).toEqual(['Your rook on 4f can simply be taken: Bx4f.']);
  });
  it('detects a knight-drop fork', () => {
    const out = explainMistake({ before: '4k4/9/9/9/9/9/3R1G3/9/4K4 b n 1', played: '5i4h', best: '6g6a', reply: 'N*5e', bestMate: null, replyMate: null, fmt });
    expect(out[0]).toBe('Then N*5e forks your rook on 6g and gold on 4g.');
    expect(out[1]).toMatch(/^Instead, R-6a[+=]? with check was stronger\.$/);
  });
  it('reports allowed mates and missed mates', () => {
    const out = explainMistake({ before: '4k4/9/9/9/9/9/3R1G3/9/4K4 b n 1', played: '5i4h', best: '6g6a', reply: 'N*5e', bestMate: 3, replyMate: -5, fmt });
    expect(out[0]).toMatch(/forced mate: N\*5e starts a 5-move/);
    expect(out[1]).toMatch(/was a forced mate in 3!/);
  });
  it('says what the better capture wins', () => {
    const out = explainMistake({ before: '4k4/9/9/9/9/9/9/4K4/R7b b - 1', played: '5h4h', best: '9i1i', reply: null, bestMate: null, replyMate: null, fmt });
    expect(out).toEqual(['Instead, Rx1i wins a bishop.']);
  });
});
