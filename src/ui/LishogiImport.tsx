import { useState } from 'react';
import { navigate } from '../router';
import { STARTPOS } from '../shogi/position';

interface LishogiGame {
  id: string; variant: string; createdAt: number; status: string; winner?: 'sente' | 'gote'; moves?: string;
  initialSfen?: string; perf?: string;
  players: { sente: { user?: { name: string }; aiLevel?: number; rating?: number }; gote: { user?: { name: string }; aiLevel?: number; rating?: number } };
}

const KEY = 'shogi.moe/lishogi-user';
const playerName = (p: LishogiGame['players']['sente']) => p.user?.name ?? (p.aiLevel ? `AI level ${p.aiLevel}` : 'Anonymous');

/** Fetches a user's recent public games from the Lishogi API and opens one for review. */
export function LishogiImport() {
  const [user, setUser] = useState(() => localStorage.getItem(KEY) ?? '');
  const [games, setGames] = useState<LishogiGame[] | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [err, setErr] = useState('');

  const load = async () => {
    const name = user.trim();
    if (!/^[\w-]{2,30}$/.test(name)) { setErr('Enter a Lishogi username.'); setState('error'); return; }
    localStorage.setItem(KEY, name);
    setState('loading'); setErr('');
    try {
      const res = await fetch(`https://lishogi.org/api/games/user/${encodeURIComponent(name)}?max=20&moves=true`, { headers: { Accept: 'application/x-ndjson' } });
      if (res.status === 404) throw new Error('No such user.');
      if (res.status === 429) throw new Error('Lishogi is rate-limiting requests. Try again in a minute.');
      if (!res.ok) throw new Error(`Lishogi answered ${res.status}.`);
      const text = await res.text();
      const list = text.split('\n').filter(Boolean).map((l) => JSON.parse(l) as LishogiGame).filter((g) => g.variant === 'standard' && g.moves);
      setGames(list); setState('idle');
      if (!list.length) { setErr('No standard games with moves found.'); setState('error'); }
    } catch (e) {
      setErr(e instanceof Error && e.message !== 'Failed to fetch' ? e.message : 'Could not reach Lishogi.'); setState('error');
    }
  };

  const open = (g: LishogiGame) => {
    const me = user.trim().toLowerCase();
    const color = g.players.sente.user?.name.toLowerCase() === me ? 'b' : g.players.gote.user?.name.toLowerCase() === me ? 'w' : '';
    const q = new URLSearchParams({
      sfen: g.initialSfen ?? STARTPOS, usi: g.moves ?? '', sente: playerName(g.players.sente), gote: playerName(g.players.gote), review: '1',
    });
    if (color) q.set('color', color);
    navigate(`/analysis?${q.toString()}`);
  };

  const me = user.trim().toLowerCase();
  return (
    <div className="lishogi-import">
      <div className="row">
        <input value={user} onChange={(e) => setUser(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} placeholder="Lishogi username" aria-label="Lishogi username" />
        <button className="btn" onClick={load} disabled={state === 'loading'}>{state === 'loading' ? 'Loading…' : 'Fetch games'}</button>
      </div>
      {state === 'error' && <p className="bad-text small">{err}</p>}
      {games && games.length > 0 && (
        <div className="games-list">
          {games.map((g) => {
            const mine = g.players.sente.user?.name.toLowerCase() === me ? 'sente' : g.players.gote.user?.name.toLowerCase() === me ? 'gote' : null;
            const res = !g.winner ? 'draw' : mine ? (g.winner === mine ? 'won' : 'lost') : `${g.winner} won`;
            return (
              <button key={g.id} className="game-row" onClick={() => open(g)}>
                <span>☗ {playerName(g.players.sente)} vs ☖ {playerName(g.players.gote)}</span>
                <span className="muted small">{new Date(g.createdAt).toLocaleDateString()} · {g.moves!.split(' ').length} moves · <b className={res === 'won' ? 'good-text' : res === 'lost' ? 'bad-text' : ''}>{res}</b> · {g.status}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
