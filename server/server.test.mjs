import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from './index.mjs';

let app, base, dir;
beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shogi-srv-'));
  const dist = path.join(dir, 'dist');
  fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>t</title>');
  fs.writeFileSync(path.join(dist, 'assets', 'a.js'), 'console.log(1)');
  fs.writeFileSync(path.join(dir, 'secret.txt'), 'nope');
  app = createApp({ dataDir: path.join(dir, 'data'), distDir: dist });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
afterAll(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const post = (p, body, cookie) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
const sid = (r) => (r.headers.get('set-cookie') || '').split(';')[0];

describe('self-host server', () => {
  it('serves the site with cross-origin isolation headers and SPA fallback', async () => {
    const r = await fetch(base + '/');
    expect(r.status).toBe(200);
    expect(r.headers.get('cross-origin-opener-policy')).toBe('same-origin');
    expect(r.headers.get('cross-origin-embedder-policy')).toBe('require-corp');
    const a = await fetch(base + '/assets/a.js');
    expect(a.headers.get('content-type')).toContain('javascript');
    expect(a.headers.get('cache-control')).toContain('immutable');
    expect((await fetch(base + '/whatever')).status).toBe(200);
  });
  it('does not serve files outside dist', async () => {
    const r = await fetch(base + '/%2e%2e/secret.txt');
    expect(await r.text()).not.toContain('nope');
  });
  it('signs up, syncs data, signs in elsewhere and signs out', async () => {
    expect((await fetch(base + '/api/me')).status).toBe(401);
    expect((await post('/api/signup', { username: 'ab', password: 'longenough' })).status).toBe(400);
    expect((await post('/api/signup', { username: 'Eliot', password: 'short' })).status).toBe(400);
    const s = await post('/api/signup', { username: 'Eliot', password: 'longenough' });
    expect(s.status).toBe(201);
    const c1 = sid(s);
    expect(s.headers.get('set-cookie')).toContain('HttpOnly');
    expect((await post('/api/signup', { username: 'eliot', password: 'longenough' })).status).toBe(409);
    const put = await fetch(base + '/api/data', { method: 'PUT', headers: { 'Content-Type': 'application/json', cookie: c1 }, body: JSON.stringify({ data: { 'shogi.moe/progress': '{"xp":5}' } }) });
    expect(put.status).toBe(200);
    expect((await post('/api/login', { username: 'eliot', password: 'wrong-pass' })).status).toBe(401);
    const l = await post('/api/login', { username: 'ELIOT', password: 'longenough' });
    expect(l.status).toBe(200);
    const me = await l.json();
    expect(me.user).toBe('Eliot');
    expect(me.data['shogi.moe/progress']).toBe('{"xp":5}');
    const c2 = sid(l);
    expect((await post('/api/logout', {}, c2)).status).toBe(200);
    expect((await fetch(base + '/api/me', { headers: { cookie: c2 } })).status).toBe(401);
    expect((await fetch(base + '/api/me', { headers: { cookie: c1 } })).status).toBe(200);
    expect((await fetch(base + '/api/data', { method: 'PUT', body: '{"data":{}}' })).status).toBe(401);
  });
  it('persists accounts to disk', async () => {
    await new Promise((r) => setTimeout(r, 400));
    const db = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'db.json'), 'utf8'));
    expect(db.users.eliot.name).toBe('Eliot');
    expect(db.users.eliot.hash).not.toContain('longenough');
  });
});
