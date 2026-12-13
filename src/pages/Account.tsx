import { useEffect, useState } from 'react';
import { useAccount, signIn, signUp, signOut, snapshot, xpOf } from '../account';
import { navigate } from '../router';

function ago(t?: number) {
  if (!t) return 'not yet';
  const s = Math.round((Date.now() - t) / 1000);
  return s < 10 ? 'just now' : s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`;
}

export function Account() {
  const a = useAccount();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 10_000); return () => clearInterval(t); }, []);
  const localXp = xpOf(snapshot());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    const res = mode === 'in' ? await signIn(name.trim(), pw) : await signUp(name.trim(), pw);
    setBusy(false);
    if (res) setErr(res); else setPw('');
  };

  return (
    <div className="page account-page">
      <section className="card account-card">
        {a.status === 'checking' && <p className="muted">Checking your account…</p>}

        {a.status === 'unavailable' && (
          <>
            <h1>Account</h1>
            <p>Accounts aren't switched on for this copy of the site. Your progress is saved in this browser, so keep using the same browser and it will be here next time.</p>
            <button className="btn" onClick={() => navigate('/')}>Back home</button>
          </>
        )}

        {a.status === 'signedin' && (
          <>
            <div className="account-avatar">{a.user?.slice(0, 1).toUpperCase()}</div>
            <h1>{a.user}</h1>
            <p className="muted">{a.syncing ? 'Syncing…' : a.error ? <span className="bad-text">⚠ {a.error}. Will retry.</span> : <>✓ Progress synced {ago(a.lastSync)}</>}</p>
            <p className="small">Your ranks, ratings, puzzles, games, achievements and settings follow you to any device where you sign in. Changes upload automatically every few seconds.</p>
            <div className="row">
              <button className="btn primary" onClick={() => navigate('/path')}>Back to training</button>
              <button className="btn" onClick={() => void signOut()}>Sign out</button>
            </div>
          </>
        )}

        {a.status === 'signedout' && (
          <>
            <div className="account-tabs">
              <button className={mode === 'in' ? 'on' : ''} onClick={() => { setMode('in'); setErr(null); }}>Sign in</button>
              <button className={mode === 'up' ? 'on' : ''} onClick={() => { setMode('up'); setErr(null); }}>Create account</button>
            </div>
            <form onSubmit={submit} className="account-form">
              <label>Username<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_\-]+" autoFocus /></label>
              <label>Password<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required minLength={mode === 'up' ? 8 : 1} /></label>
              {err && <div className="feedback bad">{err}</div>}
              <button className="btn primary" disabled={busy}>{busy ? '…' : mode === 'in' ? 'Sign in' : 'Create account'}</button>
            </form>
            <p className="muted small">
              {mode === 'up'
                ? (localXp > 0 ? 'The progress you have made in this browser moves into your new account.' : 'Usernames are 3–20 letters, digits, _ or -. Passwords need 8+ characters.')
                : 'Signing in brings your saved progress to this device.'}
              {' '}There's no email reset yet, so remember your password.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
