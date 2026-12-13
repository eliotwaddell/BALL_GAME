import { ALL_LESSONS } from '../learn/curriculum';
import { progress, settings, dayStreak, today, dailyNumber } from '../store';
import { navigate } from '../router';
import { Board } from '../ui/Board';
import { useEffect, useState } from 'react';
import { PieceSvg } from '../ui/Piece';
import { R, B, G, S, N, L, P, K } from '../shogi/position';
import { ratingToRank } from '../ai/bots';
import { RANKS } from '../learn/path';

export function Home() {
  const pr = progress.use();
  const st = settings.use();
  const done = ALL_LESSONS.filter((l) => pr.lessonsDone[l.id]).length;
  const next = ALL_LESSONS.find((l) => !pr.lessonsDone[l.id]);
  const [daily, setDaily] = useState<null | { id: string; sfen: string; mateIn: number; rating: number }>(null);
  const [puzzleCount, setPuzzleCount] = useState(1000);
  useEffect(() => { import('./Puzzles').then((m) => { setDaily(m.dailyPuzzle()); setPuzzleCount(m.PUZZLES.length); }); }, []);
  const newcomer = done === 0 && pr.games.length === 0 && pr.reviews.length === 0;
  return (
    <div className="page">
      <section className="hero">
        <div className="hero-text">
          <h1>Shogi, <span className="accent">finally easy</span> to get into.</h1>
          <p className="lead">Japanese chess, where captured pieces switch sides and nobody ever plays for a draw. Learn it in half an hour with pieces that show you how they move. No kanji required.</p>
          <div className="row">
            {newcomer ? (
              <>
                <button className="btn primary big" onClick={() => navigate('/learn/board')}>Start learning, it's free</button>
                <button className="btn big" onClick={() => navigate('/play')}>I know the rules → Play</button>
              </>
            ) : (
              <>
                {next && <button className="btn primary big" onClick={() => navigate(`/learn/${next.id}`)}>Continue: {next.title}</button>}
                <button className="btn big" onClick={() => navigate('/play')}>Play</button>
              </>
            )}
          </div>
        </div>
        <div className="hero-pieces" aria-hidden>
          {[K, R, B, G, S, N, L, P].map((t, i) => (
            <div key={t} className="hero-piece" style={{ animationDelay: `${i * 0.12}s` }}>
              <PieceSvg type={t} gote={false} style={st.pieceStyle} size={72} />
            </div>
          ))}
        </div>
      </section>

      <section className="cards">
        <button className="card feature" onClick={() => navigate('/learn')}>
          <div className="feature-icon">✿</div>
          <h2>Learn</h2>
          <p>A short, hands-on path from "what's a lance?" to your first checkmate.</p>
          <div className="progress-bar"><div style={{ width: `${(done / ALL_LESSONS.length) * 100}%` }} /></div>
          <small className="muted">{done}/{ALL_LESSONS.length} lessons · {pr.xp} XP</small>
        </button>
        <button className="card feature" onClick={() => navigate('/play')}>
          <div className="feature-icon">☗</div>
          <h2>Play</h2>
          <p>Seven computer levels from <i>Hiyoko</i> to the superhuman <i>Ryūō</i>, handicap games, clocks, and a coach that warns you before you blunder.</p>
          <small className="muted">{pr.stats.wins}W · {pr.stats.losses}L · {pr.stats.draws}D</small>
        </button>
        <button className="card feature" onClick={() => navigate('/puzzles')}>
          <div className="feature-icon">✦</div>
          <h2>Tsume puzzles</h2>
          <p>{puzzleCount.toLocaleString()} verified mating puzzles, rated to your level. The way Japanese pros train.</p>
          <small className="muted">Rating {pr.puzzleRating} · best streak {pr.bestStreak}</small>
        </button>
        <button className="card feature" onClick={() => navigate('/analysis')}>
          <div className="feature-icon">⌕</div>
          <h2>Analysis</h2>
          <p>Engine analysis, one-click game review, and KIF import for your 81Dojo / Shogi Wars games.</p>
          <small className="muted">{pr.games.length} saved games</small>
        </button>
      </section>

      {!newcomer && <Dashboard />}
      {!newcomer && <Insights />}

      {daily && (
        <section className="daily card">
          <div className="daily-board">
            <Board sfen={daily.sfen} coords={false} />
          </div>
          <div>
            <h2>Daily puzzle <span className="muted">#{dailyNumber()}</span></h2>
            <p className="muted">Mate in {daily.mateIn} · rated {daily.rating} · new puzzle every day</p>
            {(() => {
              const r = pr.dailyLog?.[today()];
              const streak = dayStreak(Object.entries(pr.dailyLog ?? {}).filter(([, v]) => v.solved).map(([d]) => d).sort());
              if (r?.solved) return <p className="good-text">Solved {r.tries === 1 ? 'first try' : `in ${r.tries} tries`} {r.marks[r.marks.length - 1]}{streak > 1 ? ` · 🔥 ${streak}-day streak` : ''}</p>;
              return <p>Sente to move. Find the forced checkmate, then share your result.{streak > 0 ? ` Keep your 🔥 ${streak}-day streak alive.` : ''}</p>;
            })()}
            <button className="btn primary" onClick={() => navigate('/puzzles?daily=1')}>{pr.dailyLog?.[today()]?.solved ? 'Share result' : 'Solve it'}</button>
          </div>
        </section>
      )}

      <section className="why">
        <h2>Why shogi?</h2>
        <div className="why-grid">
          <div><b>No draws by boredom.</b> Captured pieces come back as drops, so the endgame gets <i>more</i> explosive, not less.</div>
          <div><b>Huge in Japan.</b> Millions of players, superstar pros like Fujii Sōta, and a 400-year-old puzzle tradition.</div>
          <div><b>Easy if you know chess.</b> Same goal, familiar pieces, and one wild new rule. You'll be playing in minutes.</div>
        </div>
      </section>
      <footer className="footer muted small">shogi.moe · made with ♥ for shogi in the West</footer>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const w = 220, h = 48, lo = Math.min(...values), hi = Math.max(...values), span = Math.max(1, hi - lo);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 4 - ((v - lo) / span) * (h - 8)}`).join(' ');
  return <svg className="spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h}><polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

function Dashboard() {
  const pr = progress.use();
  const due = pr.deck.filter((c) => c.due <= Date.now()).length;
  const solved = Object.keys(pr.puzzlesSolved).length;
  return (
    <section className="dash">
      <a className="card dash-tile link path-tile" href="#/path">
        <small className="muted">Road to Meijin</small>
        <b>{RANKS[pr.pathRank ?? 0].name} <span className="muted">{RANKS[pr.pathRank ?? 0].jp}</span></b>
        <span className="muted small">{RANKS[(pr.pathRank ?? 0) + 1] ? `Next exam: ${RANKS[(pr.pathRank ?? 0) + 1].name} · today's plan →` : 'The summit.'}</span>
      </a>
      <div className="card dash-tile">
        <small className="muted">Play rating</small>
        <b>{pr.ratedGames ? Math.round(pr.playRating) : '?'}</b>
        <span className="muted small">{pr.ratedGames ? `≈ ${ratingToRank(pr.playRating)} · ${pr.ratedGames} rated` : 'Beat a bot in an even game'}</span>
        <Sparkline values={[600, ...pr.ratingHistory.map((h) => h.r)]} />
      </div>
      <div className="card dash-tile">
        <small className="muted">Day streak</small>
        <b>{dayStreak(pr.activeDays)} 🔥</b>
        <span className="muted small">{pr.activeDays.length} active day{pr.activeDays.length === 1 ? '' : 's'} · train daily</span>
      </div>
      <div className="card dash-tile">
        <small className="muted">Puzzles</small>
        <b>{pr.puzzleRating}</b>
        <span className="muted small">{solved} solved · rush best {pr.rushBest}</span>
      </div>
      <a className="card dash-tile link" href="#/puzzles?mode=mistakes">
        <small className="muted">Mistakes to review</small>
        <b>{due}</b>
        <span className="muted small">{pr.deck.length} in your deck · spaced repetition</span>
      </a>
    </section>
  );
}

function Insights() {
  const pr = progress.use();
  const recent = pr.reviews.slice(-10);
  if (!recent.length) return null;
  const avg = recent.reduce((a, r) => a + r.accuracy, 0) / recent.length;
  const ph = recent.reduce((a, r) => ({ opening: a.opening + r.phase.opening, middle: a.middle + r.phase.middle, end: a.end + r.phase.end }), { opening: 0, middle: 0, end: 0 });
  const total = ph.opening + ph.middle + ph.end;
  const worst = total === 0 ? null : (Object.entries(ph).sort((a, b) => b[1] - a[1])[0][0] as keyof typeof ph);
  const advice = {
    opening: { text: 'Most of your mistakes come in the opening. Learn a solid line and its plans.', href: '#/openings', cta: 'Opening trainer' },
    middle: { text: 'Most of your mistakes come in the middlegame. Drill the positions you got wrong.', href: '#/puzzles?mode=mistakes', cta: 'Train my mistakes' },
    end: { text: 'Most of your mistakes come in the endgame. Tsume builds exactly the vision you need there.', href: '#/puzzles', cta: 'Solve tsume' },
  };
  const per = (n: number) => (n / recent.length).toFixed(1);
  return (
    <section className="card insights">
      <div className="row between"><h2>Your review insights</h2><small className="muted">last {recent.length} reviewed game{recent.length === 1 ? '' : 's'}</small></div>
      <div className="insight-grid">
        <div><small className="muted">Average accuracy</small><b>{avg.toFixed(1)}%</b></div>
        <div><small className="muted">Blunders per game</small><b>{per(recent.reduce((a, r) => a + r.blunders, 0))}</b></div>
        <div className="phase-bars">
          <small className="muted">Mistakes and blunders by phase</small>
          {(['opening', 'middle', 'end'] as const).map((k) => (
            <div key={k} className="phase-bar"><span>{k === 'middle' ? 'Middlegame' : k === 'end' ? 'Endgame' : 'Opening'}</span><i style={{ width: `${total ? (ph[k] / total) * 100 : 0}%` }} /><em>{ph[k]}</em></div>
          ))}
        </div>
      </div>
      {worst && <p className="insight-advice">{advice[worst].text} <a href={advice[worst].href}>{advice[worst].cta} →</a></p>}
    </section>
  );
}
