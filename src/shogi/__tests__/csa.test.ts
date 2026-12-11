import { describe, it, expect } from 'vitest';
import { parseCsa } from '../csa';
import { STARTPOS } from '../position';
import { moveToUsi } from '../notation';

describe('CSA import', () => {
  it('reads a hirate game with promotions and drops', () => {
    const csa = `V2.2
N+Alice
N-Bob
PI
+
+7776FU,T3
-3334FU
+8822UM
-3122GI
+0055KA
%TORYO`;
    const g = parseCsa(csa);
    expect(g.startSfen).toBe(STARTPOS);
    expect(g.sente).toBe('Alice');
    expect(g.moves.map(moveToUsi)).toEqual(['7g7f', '3c3d', '8h2b+', '3a2b', 'B*5e']);
    expect(g.result).toBe('TORYO');
  });
  it('reads an explicit board and hands', () => {
    const csa = `P1 *  *  *  *  *  *  * -KE-OU
P2 *  *  *  *  *  *  *  *  * 
P3 *  *  *  *  *  *  * +FU * 
P4 *  *  *  *  *  *  *  *  * 
P5 *  *  *  *  *  *  *  *  * 
P6 *  *  *  *  *  *  *  *  * 
P7 *  *  *  *  *  *  *  *  * 
P8 *  *  *  *  *  *  *  *  * 
P9 *  *  *  * +OU *  *  *  * 
P+00KI
P-00AL
+
+0012KI`;
    const g = parseCsa(csa);
    expect(g.startSfen).toBe('7nk/9/7P1/9/9/9/9/9/4K4 b G 1');
    expect(g.moves.map(moveToUsi)).toEqual(['G*1b']);
  });
  it('handles handicap PI with removed pieces', () => {
    const g = parseCsa('PI82HI22KA\n-\n-5142OU');
    expect(g.startSfen).toBe('lnsgkgsnl/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1');
    expect(g.moves.length).toBe(1);
  });
});

import { hangingPieces } from '../threats';
import { Position } from '../position';
describe('hanging pieces', () => {
  it('flags undefended attacked pieces only', () => {
    expect(hangingPieces(Position.fromSfen('4k4/9/9/9/4p4/4S4/9/9/4K4 b - 1'), 0)).toEqual([49]);
    expect(hangingPieces(Position.fromSfen('4k4/9/9/9/4p4/4S4/4G4/9/4K4 b - 1'), 0)).toEqual([]);
  });
});
