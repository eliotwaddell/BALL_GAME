import { ALL_LESSONS } from '../learn/curriculum';
import { progress, settings } from '../store';
import { navigate } from '../router';
import { Board } from '../ui/Board';
import { dailyPuzzle, PUZZLES } from './Puzzles';
import { PieceSvg } from '../ui/Piece';
import { R, B, G, S, N, L, P, K } from '../shogi/position';

export function Home() {
  const pr = progress.use();
  const st = settings.use();
  const done = ALL_LESSONS.filter((l) => pr.lessonsDone[l.id]).length;
  const next = ALL_LESSONS.find((l) => !pr.lessonsDone[l.id]);
  const daily = dailyPuzzle();
  const newcomer = done === 0 && pr.games.length === 0;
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
          <p>Six computer levels from <i>Hiyoko</i> to <i>Oni</i>, handicap games, and a coach that warns you before you blunder.</p>
          <small className="muted">{pr.stats.wins}W · {pr.stats.losses}L · {pr.stats.draws}D</small>
        </button>
        <button className="card feature" onClick={() => navigate('/puzzles')}>
          <div className="feature-icon">✦</div>
          <h2>Tsume puzzles</h2>
          <p>{PUZZLES.length} verified mating puzzles, rated to your level. The way Japanese pros train.</p>
          <small className="muted">Rating {pr.puzzleRating} · best streak {pr.bestStreak}</small>
        </button>
        <button className="card feature" onClick={() => navigate('/analysis')}>
          <div className="feature-icon">⌕</div>
          <h2>Analysis</h2>
          <p>Engine analysis, one-click game review, and KIF import for your 81Dojo / Shogi Wars games.</p>
          <small className="muted">{pr.games.length} saved games</small>
        </button>
      </section>

      {daily && (
        <section className="daily card">
          <div className="daily-board">
            <Board sfen={daily.sfen} coords={false} />
          </div>
          <div>
            <h2>Daily puzzle</h2>
            <p className="muted">Mate in {daily.mateIn} · rated {daily.rating}</p>
            <p>Sente to move. Find the forced checkmate.</p>
            <button className="btn primary" onClick={() => navigate(`/puzzles?id=${daily.id}`)}>Solve it</button>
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
