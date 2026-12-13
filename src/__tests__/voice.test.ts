import { describe, it, expect } from 'vitest';
import { moveToKana } from '../voice';

describe('kifu reading', () => {
  it('reads moves like a broadcast', () => {
    expect(moveToKana('７六歩')).toBe('ななろく ふ');
    expect(moveToKana('同　銀')).toBe('どう ぎん');
    expect(moveToKana('５五角打')).toBe('ごご かく うつ');
    expect(moveToKana('３三角成')).toBe('さんさん かく なり');
    expect(moveToKana('２二銀不成')).toBe('にに ぎん ならず');
    expect(moveToKana('９九龍')).toBe('きゅうきゅう りゅう');
  });
});
