import { settings } from '../store';

const KIND: Record<string, string> = { sakura: 'petals', momiji: 'leaves', shinjuku: 'stars' };

/** Subtle seasonal particles behind the page: sakura petals, maple leaves, or city lights. */
export function Ambient() {
  const s = settings.use();
  const kind = KIND[s.theme];
  if (!kind || !s.ambient) return null;
  const n = kind === 'stars' ? 40 : 16;
  return (
    <div className={`ambient ${kind}`} aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        // deterministic pseudo-random spread
        const r = (k: number) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
        const style = kind === 'stars'
          ? { left: `${r(1) * 100}%`, top: `${r(2) * 100}%`, animationDuration: `${2 + r(3) * 4}s`, animationDelay: `${-r(4) * 6}s` }
          : { left: `${r(1) * 100}%`, animationDuration: `${11 + r(2) * 10}s`, animationDelay: `${-r(3) * 20}s`, width: `${(kind === 'leaves' ? 14 : 12) * (0.6 + r(4) * 0.8)}px`, height: `${(kind === 'leaves' ? 11 : 9) * (0.6 + r(4) * 0.8)}px` };
        return <i key={i} style={style} />;
      })}
    </div>
  );
}
