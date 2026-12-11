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
