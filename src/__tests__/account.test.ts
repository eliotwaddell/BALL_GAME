import { describe, it, expect } from 'vitest';
import { decide, hashOf } from '../account';

const d = (xp: number, extra = '') => ({ 'shogi.moe/progress': JSON.stringify({ xp }), 'shogi.moe/settings': '{}' + extra });

describe('account sync decisions', () => {
  it('uploads when the account is empty', () => {
    expect(decide(d(3), { user: 'a', updated: 0, data: null }, null)).toBe('push');
  });
  it('same account: pulls newer server data, pushes local changes, else nothing', () => {
    const synced = d(5);
    const meta = { user: 'a', syncedAt: 100, hash: hashOf(synced) };
    expect(decide(synced, { user: 'A', updated: 100, data: synced }, meta)).toBe('none');
    expect(decide(synced, { user: 'a', updated: 200, data: d(9) }, meta)).toBe('pull');
    expect(decide(d(6), { user: 'a', updated: 100, data: synced }, meta)).toBe('push');
    // both changed: keep whichever has more progress
    expect(decide(d(20), { user: 'a', updated: 200, data: d(9) }, meta)).toBe('push');
    expect(decide(d(6), { user: 'a', updated: 200, data: d(9) }, meta)).toBe('pull');
  });
  it("never uploads another account's progress", () => {
    const meta = { user: 'brother', syncedAt: 100, hash: hashOf(d(500)) };
    expect(decide(d(500), { user: 'me', updated: 50, data: d(1) }, meta)).toBe('pull');
  });
  it('anonymous device: keeps whichever has come further', () => {
    expect(decide(d(50), { user: 'a', updated: 10, data: d(5) }, null)).toBe('push');
    expect(decide(d(0), { user: 'a', updated: 10, data: d(5) }, null)).toBe('pull');
  });
});
