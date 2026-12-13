import { useSyncExternalStore } from 'react';

const subscribe = (cb: () => void) => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb); };
const get = () => window.location.hash.slice(1) || '/';

export function useRoute(): { path: string; params: URLSearchParams } {
  const h = useSyncExternalStore(subscribe, get, get);
  const [path, q] = h.split('?');
  return { path, params: new URLSearchParams(q ?? '') };
}

export const navigate = (to: string) => { window.location.hash = to; };
