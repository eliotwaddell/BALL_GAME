#!/usr/bin/env node
/**
 * shogi.moe self-host server: serves the built site (dist/) with the headers the engine needs,
 * plus a tiny accounts API that syncs each player's progress. No dependencies beyond Node 18+.
 *
 *   npm run build && npm run serve        -> http://localhost:8787
 *
 * Env: PORT (8787), HOST (127.0.0.1), DATA_DIR (./server-data), DIST_DIR (./dist)
 * Data lives in DATA_DIR/db.json: back that file up and you have backed up every account.
 */
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.wasm': 'application/wasm',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.nnue': 'application/octet-stream',
};
const ISOLATION = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

const USERNAME = /^[A-Za-z0-9_-]{3,20}$/;
const MAX_BODY = 4 * 1024 * 1024; // progress + saved games
const SESSION_DAYS = 60;

// ---------- storage: one JSON file, written atomically ----------
function openDb(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'db.json');
  let db = { users: {}, sessions: {} };
  if (fs.existsSync(file)) db = JSON.parse(fs.readFileSync(file, 'utf8'));
  let timer = null, writing = Promise.resolve();
  const flush = () => {
    timer = null;
    const tmp = file + '.tmp';
    writing = writing.then(async () => {
      await fsp.writeFile(tmp, JSON.stringify(db));
      await fsp.rename(tmp, file);
    }).catch((e) => console.error('db write failed', e));
    return writing;
  };
  return {
    db,
    save() { if (!timer) timer = setTimeout(flush, 250); },
    async close() { if (timer) { clearTimeout(timer); await flush(); } await writing; },
  };
}

// ---------- passwords & sessions ----------
const hashPassword = (pw, salt) => new Promise((res, rej) =>
  crypto.scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? rej(e) : res(k.toString('base64')))));
const safeEqual = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sha = (s) => crypto.createHash('sha256').update(s).digest('base64url');

function parseCookies(h = '') {
  const out = {};
  for (const part of h.split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
  return out;
}

// crude per-IP limiter for login/signup
const attempts = new Map();
function limited(ip) {
  const now = Date.now(), win = 10 * 60_000;
  const a = (attempts.get(ip) || []).filter((t) => now - t < win);
  a.push(now);
  attempts.set(ip, a);
  return a.length > 20;
}

export function createApp({ dataDir = path.join(ROOT, 'server-data'), distDir = path.join(ROOT, 'dist') } = {}) {
  const store = openDb(dataDir);
  const { db } = store;

  const send = (res, status, body, headers = {}) => {
    const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    res.writeHead(status, { ...ISOLATION, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(data);
  };
  const readJson = (req) => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('bad json'), { status: 400 })); } });
    req.on('error', reject);
  });
  const secure = (req) => req.headers['x-forwarded-proto'] === 'https' || process.env.SECURE_COOKIES === '1';
  const cookie = (req, token, maxAge) =>
    `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure(req) ? '; Secure' : ''}`;
  const ipOf = (req) => String(req.headers['cf-connecting-ip'] || req.socket.remoteAddress || '');

  function sessionUser(req) {
    const sid = parseCookies(req.headers.cookie).sid;
    if (!sid) return null;
    const s = db.sessions[sha(sid)];
    if (!s || s.exp < Date.now()) return null;
    return db.users[s.user] ? s.user : null;
  }
  function startSession(req, res, key, status, body) {
    const token = crypto.randomBytes(32).toString('base64url');
    db.sessions[sha(token)] = { user: key, exp: Date.now() + SESSION_DAYS * 864e5 };
    // drop expired sessions now and then
    for (const [k, s] of Object.entries(db.sessions)) if (s.exp < Date.now()) delete db.sessions[k];
    store.save();
    send(res, status, body, { 'Set-Cookie': cookie(req, token, SESSION_DAYS * 86400) });
  }
  const me = (key) => { const u = db.users[key]; return { user: u.name, updated: u.updated || 0, data: u.data || null }; };

  async function api(req, res, route) {
    if (route === '/api/health') return send(res, 200, { ok: true });
    if (req.method === 'POST' && (route === '/api/signup' || route === '/api/login')) {
      if (limited(ipOf(req))) return send(res, 429, { error: 'Too many attempts. Try again in a few minutes.' });
      const { username = '', password = '' } = await readJson(req);
      if (typeof username !== 'string' || typeof password !== 'string') return send(res, 400, { error: 'Bad request' });
      const key = username.toLowerCase();
      if (route === '/api/signup') {
        if (!USERNAME.test(username)) return send(res, 400, { error: 'Usernames are 3–20 letters, digits, _ or -.' });
        if (password.length < 8 || password.length > 200) return send(res, 400, { error: 'Use a password of at least 8 characters.' });
        if (db.users[key]) return send(res, 409, { error: 'That username is taken.' });
        const salt = crypto.randomBytes(16).toString('base64');
        db.users[key] = { name: username, salt, hash: await hashPassword(password, salt), created: Date.now(), updated: 0, data: null };
        return startSession(req, res, key, 201, me(key));
      }
      const u = db.users[key];
      const hash = await hashPassword(password, u ? u.salt : 'no-such-user-salt'); // same cost either way
      if (!u || !safeEqual(hash, u.hash)) return send(res, 401, { error: 'Wrong username or password.' });
      return startSession(req, res, key, 200, me(key));
    }
    if (req.method === 'POST' && route === '/api/logout') {
      const sid = parseCookies(req.headers.cookie).sid;
      if (sid) { delete db.sessions[sha(sid)]; store.save(); }
      return send(res, 200, { ok: true }, { 'Set-Cookie': cookie(req, '', 0) });
    }
    const key = sessionUser(req);
    if (route === '/api/me' && req.method === 'GET') return key ? send(res, 200, me(key)) : send(res, 401, { error: 'Not signed in' });
    if (route === '/api/data' && req.method === 'PUT') {
      if (!key) return send(res, 401, { error: 'Not signed in' });
      const { data } = await readJson(req);
      if (!data || typeof data !== 'object' || Array.isArray(data)) return send(res, 400, { error: 'Bad data' });
      const u = db.users[key];
      u.data = data;
      u.updated = Date.now();
      store.save();
      return send(res, 200, { updated: u.updated });
    }
    return send(res, 404, { error: 'Not found' });
  }

  async function serveStatic(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
    let rel = decodeURIComponent(pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    let file = path.join(distDir, rel);
    if (!file.startsWith(distDir + path.sep) && file !== distDir) return send(res, 403, { error: 'Forbidden' });
    let st = await fsp.stat(file).catch(() => null);
    if (!st || !st.isFile()) { file = path.join(distDir, 'index.html'); st = await fsp.stat(file).catch(() => null); }
    if (!st) return send(res, 503, 'Site not built yet: run `npm run build` first.', { 'Content-Type': 'text/plain; charset=utf-8' });
    const ext = path.extname(file).toLowerCase();
    const immutable = /[\\/]assets[\\/]/.test(file) || /[\\/]engine[\\/]/.test(file);
    res.writeHead(200, {
      ...ISOLATION,
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://x');
      if (pathname.startsWith('/api/')) return await api(req, res, pathname);
      return await serveStatic(req, res, pathname);
    } catch (e) {
      if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
      if (!e.status) console.error(e);
    }
  });
  server.on('close', () => { void store.close(); });
  return { server, close: () => new Promise((r) => server.close(() => store.close().then(r))) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8787), host = process.env.HOST || '127.0.0.1';
  const { server } = createApp({ dataDir: process.env.DATA_DIR && path.resolve(process.env.DATA_DIR), distDir: process.env.DIST_DIR && path.resolve(process.env.DIST_DIR) });
  server.listen(port, host, () => console.log(`shogi.moe running at http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
