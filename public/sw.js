/* shogi.moe service worker: offline cache + cross-origin isolation for static hosts.
 * The strong engine needs SharedArrayBuffer, which needs COOP/COEP headers. Hosts that
 * cannot set headers (e.g. GitHub Pages) get them added here instead. */
const CACHE = 'shogi-moe-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

function isolate(res) {
  if (!res || res.status === 0 || res.type === 'opaque') return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  h.set('Cross-Origin-Resource-Policy', 'cross-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return; // accounts: always live, never cached
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      // network first so new deploys show up; fall back to the cached shell offline
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return isolate(res);
      } catch {
        return isolate((await cache.match(req)) || (await cache.match('./')) || Response.error());
      }
    }
    const hit = await cache.match(req);
    const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; });
    if (hit) { net.catch(() => {}); return isolate(hit); }
    try { return isolate(await net); } catch { return Response.error(); }
  })());
});
