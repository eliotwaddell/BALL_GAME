import { useEffect } from 'react';
import { settings, type PieceStyle, type UiTheme, type BoardTheme, type PieceSkin, type SoundPack } from '../store';
import { playClack } from '../sound';
import { speakMove } from '../voice';
import { PieceSvg } from '../ui/Piece';
import { R, B, G, K } from '../shogi/position';

const UI_THEMES: [UiTheme, string, string[]][] = [
  ['auto', 'Auto', ['#17141f', '#f6f3ee']],
  ['night', 'Night', ['#17141f', '#ff7aa2']],
  ['day', 'Day', ['#f6f3ee', '#e0457b']],
  ['sakura', 'Sakura', ['#fff1f4', '#ff5d8f']],
  ['matcha', 'Matcha', ['#121a15', '#9ccc65']],
  ['ocean', 'Ocean', ['#0d1726', '#4fc3f7']],
  ['sumi', 'Sumi ink', ['#0b0b0c', '#e8e8e8']],
  ['momiji', 'Momiji', ['#1a1110', '#ff6a3d']],
  ['shinjuku', 'Shinjuku', ['#090916', '#ff2bd6']],
  ['washi', 'Washi', ['#f3eee2', '#b5322a']],
];
const BOARDS: [BoardTheme, string, string][] = [
  ['kaya', 'Kaya', 'radial-gradient(ellipse at 30% 20%, #f1cf8f, #e8c17d 55%, #dcae62)'],
  ['hinoki', 'Hinoki', 'linear-gradient(160deg, #fbecc8, #e9cc90)'],
  ['walnut', 'Walnut', 'linear-gradient(160deg, #8a5a36, #5a371f)'],
  ['cherry', 'Sakura wood', 'linear-gradient(160deg, #e2a383, #b8704f)'],
  ['paper', 'Tsume book', '#fbfaf6'],
  ['marble', 'Marble', 'linear-gradient(118deg, #fff 38%, #c9c9d3 40%, #fff 42%, #e6e5eb)'],
  ['slate', 'Slate', 'linear-gradient(160deg, #434a54, #22262c)'],
  ['ice', 'Ice', 'linear-gradient(160deg, #e7f1fb, #c9def3)'],
  ['green', 'Felt', 'linear-gradient(160deg, #a9c97f, #86ad5a)'],
  ['midnight', 'Midnight', 'radial-gradient(ellipse at 30% 20%, #2b2240, #1b1528 70%)'],
];
const SKINS: [PieceSkin, string][] = [['classic', 'Classic'], ['ivory', 'Ivory'], ['dark', 'Kuro'], ['sakura', 'Sakura'], ['jade', 'Jade'], ['boxwood', 'Tsuge'], ['lacquer', 'Urushi'], ['gold', 'Gold leaf'], ['neon', 'Neon']];

/** One-click combinations of site theme, board and piece colours. */
const SETS: { id: string; name: string; desc: string; theme: UiTheme; board: BoardTheme; skin: PieceSkin }[] = [
  { id: 'tournament', name: 'Tournament', desc: 'Kaya board, boxwood koma', theme: 'day', board: 'kaya', skin: 'boxwood' },
  { id: 'hanami', name: 'Hanami', desc: 'Cherry blossom season', theme: 'sakura', board: 'cherry', skin: 'sakura' },
  { id: 'momiji', name: 'Momiji', desc: 'Autumn leaves, red lacquer', theme: 'momiji', board: 'walnut', skin: 'lacquer' },
  { id: 'shinjuku', name: 'Shinjuku', desc: 'Neon city at 3am', theme: 'shinjuku', board: 'midnight', skin: 'neon' },
  { id: 'sumie', name: 'Sumi-e', desc: 'Ink on washi paper', theme: 'washi', board: 'paper', skin: 'ivory' },
  { id: 'temple', name: 'Temple', desc: 'Gold leaf on slate', theme: 'sumi', board: 'slate', skin: 'gold' },
  { id: 'tea', name: 'Tea house', desc: 'Matcha and hinoki', theme: 'matcha', board: 'hinoki', skin: 'jade' },
  { id: 'winter', name: 'Fuyu', desc: 'Ice and marble', theme: 'ocean', board: 'marble', skin: 'ivory' },
];

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const s = settings.use();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', onClose);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('hashchange', onClose); };
  }, [onClose]);
  const styles: [PieceStyle, string, string][] = [
    ['guided', 'Guided', 'Kanji + movement arrows + letter. Best while learning.'],
    ['western', 'Western', 'Big letters + movement arrows. No kanji at all.'],
    ['classic', 'Classic', 'One kanji per piece, clean and easy to read.'],
    ['traditional', 'Traditional', 'Two-kanji names, exactly as written on real koma.'],
  ];
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><h2>Settings</h2><button className="icon-btn" onClick={onClose}>✕</button></div>

        <h3>Theme sets</h3>
        <div className="sets">
          {SETS.map((t) => {
            const on = s.theme === t.theme && s.boardTheme === t.board && s.pieceSkin === t.skin;
            return (
              <button key={t.id} className={`set-btn ${on ? 'on' : ''}`} onClick={() => settings.set({ theme: t.theme, boardTheme: t.board, pieceSkin: t.skin })}>
                <span className="set-preview" data-theme={t.theme} style={{ background: 'var(--bg)' }}>
                  <span className="set-board" data-board={t.board} style={{ background: 'var(--board-bg)', border: '2px solid var(--board-edge)' }}>
                    <span data-pieces={t.skin} style={{ display: 'flex' }}><PieceSvg type={K} gote={false} style="classic" size={30} /></span>
                  </span>
                  <i style={{ position: 'absolute', right: 8, bottom: 8, width: 10, height: 10, borderRadius: 99, background: 'var(--accent)' }} />
                </span>
                <b>{t.name}</b><small>{t.desc}</small>
              </button>
            );
          })}
        </div>

        <h3>Site theme</h3>
        <div className="swatches">
          {UI_THEMES.map(([id, name, [bg, acc]]) => (
            <button key={id} className={`swatch ${s.theme === id ? 'on' : ''}`} onClick={() => settings.set({ theme: id })}>
              <span className="swatch-chip" style={{ background: id === 'auto' ? `linear-gradient(135deg, ${bg} 50%, ${acc} 50%)` : bg }}>
                {id !== 'auto' && <i style={{ background: acc }} />}
              </span>
              <small>{name}</small>
            </button>
          ))}
        </div>

        <h3>Board</h3>
        <div className="swatches">
          {BOARDS.map(([id, name, bg]) => (
            <button key={id} className={`swatch ${s.boardTheme === id ? 'on' : ''}`} onClick={() => settings.set({ boardTheme: id })}>
              <span className="swatch-chip board-chip" style={{ background: bg }} />
              <small>{name}</small>
            </button>
          ))}
        </div>

        <h3>Piece colours</h3>
        <div className="swatches">
          {SKINS.map(([id, name]) => (
            <button key={id} className={`swatch ${s.pieceSkin === id ? 'on' : ''}`} onClick={() => settings.set({ pieceSkin: id })}>
              <span className="swatch-piece" data-pieces={id}><PieceSvg type={K} gote={false} style="classic" size={34} /></span>
              <small>{name}</small>
            </button>
          ))}
        </div>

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
        <label className="toggle"><input type="checkbox" checked={s.threats} onChange={(e) => settings.set({ threats: e.target.checked })} /> Highlight my hanging pieces (vs computer)</label>
        <label className="toggle"><input type="checkbox" checked={s.roadStyle === 'ascension'} onChange={(e) => settings.set({ roadStyle: e.target.checked ? 'ascension' : 'classic' })} /> Immortal Ascension road (cultivation realms and a mountain map instead of the plain rank ladder)</label>
        <label className="toggle"><input type="checkbox" checked={s.ambient} onChange={(e) => settings.set({ ambient: e.target.checked })} /> Seasonal effects (petals on Sakura, leaves on Momiji, lights on Shinjuku)</label>
        <label className="toggle"><input type="checkbox" checked={s.sound} onChange={(e) => settings.set({ sound: e.target.checked })} /> Sound</label>
        <label className="toggle"><input type="checkbox" checked={s.voice} onChange={(e) => { settings.set({ voice: e.target.checked }); if (e.target.checked) speakMove('７六歩', 0); }} /> Japanese move call-outs (読み上げ), like TV shogi</label>
        {s.sound && (
          <div className="seg sound-seg">
            {([['clack', 'Wood clack'], ['pachi', 'Pro "pachi!"'], ['soft', 'Soft tap']] as [SoundPack, string][]).map(([id, label]) => (
              <button key={id} className={s.soundPack === id ? 'on' : ''} onClick={() => { settings.set({ soundPack: id }); setTimeout(() => playClack('move'), 0); }}>{label}</button>
            ))}
          </div>
        )}
        <label className="toggle"><input type="checkbox" checked={s.haptics} onChange={(e) => settings.set({ haptics: e.target.checked })} /> Vibration on moves (phones)</label>
        <h3>Your data</h3>
        <p className="muted small">Progress, games and settings are stored only in this browser. Back them up to move to another device.</p>
        <div className="row">
          <button className="btn" onClick={exportData}>⤓ Export backup</button>
          <label className="btn">⤒ Restore backup<input type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importData(f); }} /></label>
        </div>
      </div>
    </div>
  );
}

const PREFIX = 'shogi.moe/';
function exportData() {
  const data: Record<string, unknown> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith(PREFIX)) data[k.slice(PREFIX.length)] = localStorage.getItem(k);
  }
  const blob = new Blob([JSON.stringify({ app: 'shogi.moe', version: 1, date: new Date().toISOString(), data }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `shogi-moe-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function importData(f: File) {
  try {
    const j = JSON.parse(await f.text());
    if (j?.app !== 'shogi.moe' || typeof j.data !== 'object') throw new Error('not a backup');
    if (!confirm('Replace your current progress with this backup?')) return;
    for (const [k, v] of Object.entries(j.data)) if (typeof v === 'string') localStorage.setItem(PREFIX + k, v);
    location.reload();
  } catch {
    alert('That file is not a shogi.moe backup.');
  }
}
