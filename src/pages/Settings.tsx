import { settings, type PieceStyle } from '../store';
import { PieceSvg } from '../ui/Piece';
import { R, B, G } from '../shogi/position';

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const s = settings.use();
  const styles: [PieceStyle, string, string][] = [
    ['guided', 'Guided', 'Kanji + movement dots + letter. Best while learning.'],
    ['western', 'Western', 'Big letters + movement dots. No kanji at all.'],
    ['classic', 'Classic', 'Traditional kanji pieces, like a real board.'],
  ];
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><h2>Settings</h2><button className="icon-btn" onClick={onClose}>✕</button></div>
        <h3>Piece style</h3>
        <div className="style-choices">
          {styles.map(([id, name, desc]) => (
            <button key={id} className={`style-choice ${s.pieceStyle === id ? 'on' : ''}`} onClick={() => settings.set({ pieceStyle: id })}>
              <div className="style-preview">
                {[R, B, G].map((t) => <PieceSvg key={t} type={t} gote={false} style={id} size={44} />)}
              </div>
              <b>{name}</b><small>{desc}</small>
            </button>
          ))}
        </div>
        <h3>Notation</h3>
        <div className="seg">
          <button className={s.notation === 'western' ? 'on' : ''} onClick={() => settings.set({ notation: 'western' })}>Western (P-7f)</button>
          <button className={s.notation === 'japanese' ? 'on' : ''} onClick={() => settings.set({ notation: 'japanese' })}>Japanese (７六歩)</button>
        </div>
        <h3>Options</h3>
        <label className="toggle"><input type="checkbox" checked={s.showLegal} onChange={(e) => settings.set({ showLegal: e.target.checked })} /> Show legal moves</label>
        <label className="toggle"><input type="checkbox" checked={s.coach} onChange={(e) => settings.set({ coach: e.target.checked })} /> Coach: warn me before I blunder (vs computer)</label>
        <label className="toggle"><input type="checkbox" checked={s.sound} onChange={(e) => settings.set({ sound: e.target.checked })} /> Sound</label>
      </div>
    </div>
  );
}
