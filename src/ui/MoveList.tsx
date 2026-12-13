import { useEffect, useRef } from 'react';
import type { MoveRecord } from '../shogi/game';
import { settings } from '../store';
import { Position } from '../shogi/position';

export type MoveTag = 'blunder' | 'mistake' | 'inaccuracy' | 'best' | undefined;

export function MoveList({ records, startSfen, current, onSelect, tags }: {
  records: MoveRecord[]; startSfen: string; current: number; onSelect?: (ply: number) => void; tags?: MoveTag[];
}) {
  const st = settings.use();
  const ref = useRef<HTMLDivElement>(null);
  const startSide = Position.fromSfen(startSfen).side;
  useEffect(() => {
    // scroll only the list itself, never the page
    const box = ref.current, el = box?.querySelector('.mv.cur');
    if (!box || !el) return;
    const d = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (d.top < b.top) box.scrollTop -= b.top - d.top;
    else if (d.bottom > b.bottom) box.scrollTop += d.bottom - b.bottom;
  }, [current, records.length]);
  const sym = { blunder: '??', mistake: '?', inaccuracy: '?!', best: '' } as const;
  return (
    <div className="card movelist" ref={ref}>
      {records.length === 0 && <div className="muted small">No moves yet.</div>}
      <div className="mv-grid">
        {records.map((r, i) => {
          const side = (startSide + i) % 2;
          const tag = tags?.[i];
          return (
            <button key={i} className={`mv ${current === i + 1 ? 'cur' : ''} ${tag ? 'tag-' + tag : ''}`} onClick={() => onSelect?.(i + 1)} disabled={!onSelect}>
              <span className="mv-n">{i + 1}</span>
              <span className="mv-side">{side === 0 ? '☗' : '☖'}</span>
              <span className="mv-t">{st.notation === 'japanese' ? r.japanese : r.western}{tag && sym[tag] ? <b className="mv-tag">{sym[tag]}</b> : null}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
