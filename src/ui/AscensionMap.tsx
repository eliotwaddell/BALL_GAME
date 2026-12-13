import { useEffect, useRef } from 'react';
import { REALMS } from '../learn/realms';

const W = 400, H = 1500, N = REALMS.length;
const pt = (i: number) => ({ x: 200 + 112 * Math.sin(i * 1.15 + 0.35), y: H - 120 - i * ((H - 240) / (N - 1)) });
const PTS = REALMS.map((_, i) => pt(i));

/** Smooth path through points (Catmull-Rom as cubic Béziers). */
function smooth(ps: { x: number; y: number }[]) {
  if (ps.length < 2) return '';
  let d = `M${ps[0].x},${ps[0].y}`;
  for (let i = 0; i < ps.length - 1; i++) {
    const p0 = ps[i - 1] ?? ps[i], p1 = ps[i], p2 = ps[i + 1], p3 = ps[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${c1.x},${c1.y} ${c2.x},${c2.y} ${p2.x},${p2.y}`;
  }
  return d;
}

// deterministic pseudo-random scenery
const rnd = (s: number) => { const x = Math.sin(s * 999.7) * 43758.5453; return x - Math.floor(x); };
const QI = Array.from({ length: 34 }, (_, i) => ({ x: rnd(i + 1) * W, y: 200 + rnd(i + 50) * (H - 300), r: 1 + rnd(i + 90) * 2.2, d: 4 + rnd(i + 7) * 6, delay: -rnd(i + 3) * 8 }));
const CLOUDS = [
  { y: 1180, x: 40, s: 1 }, { y: 1010, x: 290, s: 0.8 }, { y: 820, x: 10, s: 1.1 }, { y: 700, x: 250, s: 1.3 },
  { y: 560, x: 60, s: 0.9 }, { y: 430, x: 260, s: 1 }, { y: 300, x: 20, s: 1.2 }, { y: 190, x: 280, s: 0.9 },
];

/** Mountain ridges: [baseline y, peak height, phase, colour class]. */
const RIDGES: [number, number, number, string][] = [
  [H, 420, 0.2, 'r1'], [H - 160, 380, 1.7, 'r2'], [H - 430, 360, 2.9, 'r3'], [H - 700, 330, 0.9, 'r4'], [H - 960, 300, 2.2, 'r5'],
];
function ridge(base: number, h: number, ph: number) {
  let d = `M0,${base}`;
  for (let x = 0; x <= W; x += 20) {
    const y = base - h * (0.45 + 0.3 * Math.sin(x / 55 + ph) + 0.2 * Math.sin(x / 23 + ph * 2)) ;
    d += ` L${x},${y.toFixed(1)}`;
  }
  return d + ` L${W},${base} Z`;
}

export function AscensionMap({ current, selected, onSelect }: { current: number; selected: number; onSelect: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const p = PTS[Math.min(N - 1, current)];
    const place = () => el.scrollTo({ top: (p.y / H) * el.scrollHeight - el.clientHeight * 0.6, behavior: 'instant' as ScrollBehavior });
    place();
    const raf = requestAnimationFrame(place);
    const ro = new ResizeObserver(place);
    ro.observe(el);
    const stop = setTimeout(() => ro.disconnect(), 1500);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); clearTimeout(stop); };
  }, [current]);

  const travelled = smooth(PTS.slice(0, current + 1));
  const mk = PTS[current];

  return (
    <div className="asc-map" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Map of the ascension road">
        <defs>
          <linearGradient id="asc-sky" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#1b1526" />
            <stop offset="0.45" stopColor="#2c2342" />
            <stop offset="0.8" stopColor="#5b4a7a" />
            <stop offset="1" stopColor="#f3d98f" />
          </linearGradient>
          <radialGradient id="asc-halo" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#fff6d0" stopOpacity="0.95" />
            <stop offset="0.5" stopColor="#f3d98f" stopOpacity="0.45" />
            <stop offset="1" stopColor="#f3d98f" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="asc-fall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#bfe6ff" stopOpacity="0.9" />
            <stop offset="1" stopColor="#bfe6ff" stopOpacity="0.1" />
          </linearGradient>
          <filter id="asc-blur"><feGaussianBlur stdDeviation="6" /></filter>
          <filter id="asc-glow"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        </defs>

        <rect width={W} height={H} fill="url(#asc-sky)" />
        {/* heaven's light at the summit */}
        <circle cx={PTS[N - 1].x} cy={PTS[N - 1].y - 30} r="190" fill="url(#asc-halo)" className="asc-halo" />
        <g className="asc-rays" style={{ transformOrigin: `${PTS[N - 1].x}px ${PTS[N - 1].y - 30}px` }}>
          {Array.from({ length: 12 }, (_, i) => (
            <rect key={i} x={PTS[N - 1].x - 2} y={PTS[N - 1].y - 230} width="4" height="200" fill="#fff4c4" opacity="0.18"
              transform={`rotate(${i * 30} ${PTS[N - 1].x} ${PTS[N - 1].y - 30})`} />
          ))}
        </g>

        {RIDGES.map(([b, h, ph, c]) => <path key={c} d={ridge(b, h, ph)} className={`asc-ridge ${c}`} />)}

        {/* waterfall by Core Formation */}
        <rect x={22} y={PTS[3].y - 130} width="10" height="150" fill="url(#asc-fall)" className="asc-fall" rx="4" />
        {/* lightning over Tribulation */}
        <polyline points={`${PTS[9].x - 70},${PTS[9].y - 110} ${PTS[9].x - 50},${PTS[9].y - 70} ${PTS[9].x - 62},${PTS[9].y - 66} ${PTS[9].x - 40},${PTS[9].y - 20}`}
          className="asc-bolt" filter="url(#asc-glow)" />
        <polyline points={`${PTS[9].x + 80},${PTS[9].y - 120} ${PTS[9].x + 64},${PTS[9].y - 84} ${PTS[9].x + 76},${PTS[9].y - 80} ${PTS[9].x + 58},${PTS[9].y - 40}`}
          className="asc-bolt b2" filter="url(#asc-glow)" />

        {CLOUDS.map((c, i) => (
          <g key={i} className={`asc-cloud ${i % 2 ? 'alt' : ''}`} style={{ animationDelay: `${-i * 3}s` }}>
            <g transform={`translate(${c.x} ${c.y}) scale(${c.s})`} filter="url(#asc-blur)">
              <ellipse cx="40" cy="0" rx="60" ry="16" /><ellipse cx="80" cy="-10" rx="40" ry="18" /><ellipse cx="10" cy="-6" rx="30" ry="12" />
            </g>
          </g>
        ))}

        {QI.map((q, i) => (
          <circle key={i} cx={q.x} cy={q.y} r={q.r} className="asc-qi" style={{ animationDuration: `${q.d}s`, animationDelay: `${q.delay}s` }} />
        ))}

        {/* the road */}
        <path d={smooth(PTS)} className="asc-road-bed" />
        <path d={smooth(PTS)} className="asc-road" />
        {current > 0 && <path d={travelled} className="asc-road-done" filter="url(#asc-glow)" />}

        {/* heavenly gate */}
        <g className="asc-gate" transform={`translate(${PTS[N - 1].x} ${PTS[N - 1].y - 62})`}>
          <rect x="-46" y="-34" width="92" height="9" rx="3" />
          <rect x="-38" y="-20" width="76" height="6" rx="2" />
          <rect x="-32" y="-30" width="7" height="58" />
          <rect x="25" y="-30" width="7" height="58" />
        </g>

        {REALMS.map((r, i) => {
          const p = PTS[i];
          const state = i < current ? 'passed' : i === current ? 'current' : i === current + 1 ? 'next' : 'locked';
          const left = p.x > W / 2;
          const hidden = state === 'locked' && i !== N - 1;
          return (
            <g key={r.name} className={`asc-node ${state} ${selected === i ? 'sel' : ''}`} onClick={() => onSelect(i)} tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSelect(i); }}>
              {state === 'current' && <circle cx={p.x} cy={p.y} r="42" className="asc-pulse" />}
              <circle cx={p.x} cy={p.y} r="30" className="asc-orb" />
              <text x={p.x} y={p.y + 6} textAnchor="middle" className="asc-kanji">{hidden ? '？' : r.jp}</text>
              <g transform={`translate(${left ? p.x - 40 : p.x + 40} ${p.y})`}>
                <text x="0" y="-3" textAnchor={left ? 'end' : 'start'} className="asc-label">{hidden ? '???' : r.name}</text>
                <text x="0" y="14" textAnchor={left ? 'end' : 'start'} className="asc-sub">{r.place}</text>
              </g>
            </g>
          );
        })}

        {/* the cultivator: you */}
        <g className="asc-you" transform={`translate(${mk.x} ${mk.y - 52})`}>
          <path d="M0,-17 L12,-9 L15,15 L-15,15 L-12,-9 Z" className="asc-koma" />
          <text x="0" y="8" textAnchor="middle" className="asc-koma-t">将</text>
        </g>
      </svg>
    </div>
  );
}
