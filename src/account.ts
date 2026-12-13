import { useSyncExternalStore } from 'react';

/**
 * Optional accounts. When the site is served by server/index.mjs, players can sign up and their
 * saved data (every `shogi.moe/*` localStorage key) syncs to the server. On static hosting the
 * API is missing and everything stays local, exactly as before.
 */
const PREFIX = 'shogi.moe/';
const META = 'shogi.moe:account';
const API = 'api/';

export type AccountStatus = 'checking' | 'unavailable' | 'signedout' | 'signedin';
interface State { status: AccountStatus; user?: string; lastSync?: number; syncing?: boolean; error?: string }
interface Meta { user: string; syncedAt: number; hash: string }
interface Me { user: string; updated: number; data: Record<string, string> | null }

let state: State = { status: 'checking' };
const listeners = new Set<() => void>();
const setState = (p: Partial<State>) => { state = { ...state, ...p }; listeners.forEach((l) => l()); };
export const useAccount = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);

export function snapshot(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith(PREFIX)) out[k] = localStorage.getItem(k)!;
  }
  return out;
}
/** Stable FNV-1a hash of a snapshot (keys sorted). */
export function hashOf(d: Record<string, string>): string {
  const s = JSON.stringify(Object.keys(d).sort().map((k) => [k, d[k]]));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36) + ':' + s.length;
}
export const xpOf = (d: Record<string, string> | null) => {
  try { return Number(JSON.parse(d?.[PREFIX + 'progress'] ?? '{}').xp) || 0; } catch { return 0; }
};

const readMeta = (): Meta | null => { try { return JSON.parse(localStorage.getItem(META) || 'null'); } catch { return null; } };
const writeMeta = (m: Meta | null) => (m ? localStorage.setItem(META, JSON.stringify(m)) : localStorage.removeItem(META));

/**
 * Decide what to do when this device (local) meets the account's server copy.
 * Pure, so it can be tested: 'push' local up, 'pull' the server copy down, or 'none'.
 */
export function decide(local: Record<string, string>, server: Me, meta: Meta | null): 'push' | 'pull' | 'none' {
  const localHash = hashOf(local);
  if (!server.data) return 'push';
  if (meta && meta.user.toLowerCase() === server.user.toLowerCase()) {
    const localChanged = localHash !== meta.hash;
    const serverChanged = server.updated > meta.syncedAt;
    if (serverChanged && localChanged) return xpOf(local) > xpOf(server.data) ? 'push' : 'pull';
    if (serverChanged) return 'pull';
    return localChanged ? 'push' : 'none';
  }
  // this device's data belongs to another account: never upload it into this one
  if (meta) return 'pull';
  // anonymous play on this device: keep whichever has come further
  if (hashOf(server.data) === localHash) return 'none';
  return xpOf(local) > xpOf(server.data) ? 'push' : 'pull';
}

async function call(path: string, init?: RequestInit): Promise<Response> {
  return fetch(API + path, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...init });
}

async function push(user: string) {
  const data = snapshot();
  setState({ syncing: true });
  try {
    const r = await call('data', { method: 'PUT', body: JSON.stringify({ data }) });
    if (r.status === 401) { setState({ status: 'signedout', user: undefined, syncing: false }); return; }
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Sync failed');
    const { updated } = await r.json();
    writeMeta({ user, syncedAt: updated, hash: hashOf(data) });
    setState({ lastSync: Date.now(), syncing: false, error: undefined });
  } catch (e) {
    setState({ syncing: false, error: (e as Error).message || 'Sync failed' });
  }
}

function pull(me: Me) {
  const data = me.data ?? {};
  for (const k of Object.keys(snapshot())) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(data)) if (k.startsWith(PREFIX)) localStorage.setItem(k, v);
  writeMeta({ user: me.user, syncedAt: me.updated, hash: hashOf(snapshot()) });
  // stores read localStorage once at start-up
  window.location.reload();
}

async function reconcile(me: Me) {
  setState({ status: 'signedin', user: me.user });
  const action = decide(snapshot(), me, readMeta());
  if (action === 'pull') pull(me);
  else if (action === 'push') await push(me.user);
  else setState({ lastSync: Date.now() });
}

async function check() {
  try {
    const r = await call('me');
    if (r.status === 401) { setState({ status: 'signedout', user: undefined }); return; }
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) { setState({ status: 'unavailable' }); return; }
    await reconcile(await r.json());
  } catch {
    if (state.status === 'checking') setState({ status: 'unavailable' });
  }
}

let started = false;
/** Call once at start-up. */
export function initAccount() {
  if (started) return;
  started = true;
  void check();
  const maybePush = () => {
    const m = readMeta();
    if (state.status === 'signedin' && state.user && !state.syncing && (!m || hashOf(snapshot()) !== m.hash)) void push(state.user);
  };
  setInterval(maybePush, 15_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') maybePush();
    else if (state.status === 'signedin') void check(); // pick up progress made on another device
  });
}

export async function signUp(username: string, password: string): Promise<string | null> {
  const r = await call('signup', { method: 'POST', body: JSON.stringify({ username, password }) }).catch(() => null);
  if (!r) return 'Could not reach the server.';
  const body = await r.json().catch(() => ({}));
  if (!r.ok) return body.error || 'Sign-up failed.';
  const owner = readMeta();
  setState({ status: 'signedin', user: body.user });
  if (owner && owner.user.toLowerCase() !== String(body.user).toLowerCase()) {
    // this device's progress belongs to another account: the new account starts fresh
    pull({ user: body.user, updated: 0, data: {} });
    return null;
  }
  // anonymous progress on this device becomes the new account's progress
  await push(body.user);
  return null;
}

export async function signIn(username: string, password: string): Promise<string | null> {
  const r = await call('login', { method: 'POST', body: JSON.stringify({ username, password }) }).catch(() => null);
  if (!r) return 'Could not reach the server.';
  const body = await r.json().catch(() => ({}));
  if (!r.ok) return body.error || 'Sign-in failed.';
  await reconcile(body as Me);
  return null;
}

export async function signOut() {
  if (state.user) await push(state.user);
  await call('logout', { method: 'POST' }).catch(() => null);
  // keep META: it records which account this device's progress belongs to
  setState({ status: 'signedout', user: undefined, lastSync: undefined });
}
