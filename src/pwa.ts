/** Registers the service worker (production only). If the page is not cross-origin isolated
 * yet but the worker can make it so, reload once after it takes control. */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const url = new URL('sw.js', document.baseURI);
  navigator.serviceWorker.register(url, { scope: './' }).then((reg) => {
    if (window.crossOriginIsolated) return;
    const key = 'shogi.moe/coi-reload';
    if (sessionStorage.getItem(key)) return; // avoid reload loops if isolation is impossible
    const reload = () => { sessionStorage.setItem(key, '1'); location.reload(); };
    if (navigator.serviceWorker.controller) reload();
    else navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
    void reg;
  }).catch(() => { /* offline support is optional */ });
}

/** Fetch the lazily loaded pages in idle time so the service worker caches them for offline use. */
export function warmOfflineCache() {
  if (!import.meta.env.PROD) return;
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 3000));
  idle(() => {
    void import('./pages/Puzzles');
    void import('./pages/Analysis');
    void import('./pages/Openings');
    void import('./pages/Editor');
    void import('./pages/Guide');
  });
}
