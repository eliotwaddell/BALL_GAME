import { useEffect, useMemo } from 'react';
import { progress, openingProgress, todayCounts } from '../store';
import { ALL_LESSONS } from '../learn/curriculum';
import { OPENINGS } from '../learn/openings';
import { RANKS, currentRankIndex, dailyPlan, reqDone, targetOf, type PathStats, type Requirement } from '../learn/path';
import { AchievementGrid } from '../ui/Achievements';
import puzzlesData from '../data/puzzles.json';

const MATE5 = (puzzlesData as { id: string; mateIn: number }[]).filter((p) => p.mateIn === 5).map((p) => p.id);

export function usePathStats(): PathStats {
  const pr = progress.use();
  const op = openingProgress.use();
  return useMemo(() => {
    const recent = pr.reviews.slice(-10);
    return {
      lessonsDone: ALL_LESSONS.filter((l) => pr.lessonsDone[l.id]).length,
      totalLessons: ALL_LESSONS.length,
      puzzleRating: pr.puzzleRating,
      puzzlesSolved: Object.keys(pr.puzzlesSolved).length,
      mate5Solved: MATE5.filter((id) => pr.puzzlesSolved[id] === true).length,
      rushBest: pr.rushBest,
      playRating: Math.round(pr.playRating),
      ratedGames: pr.ratedGames,
      botWins: pr.botWins ?? {},
      openingsMastered: OPENINGS.filter((o) => (op.clean[o.id] ?? 0) >= 3).length,
      totalOpenings: OPENINGS.length,
      reviews: pr.reviews.length,
      recentAccuracy: recent.length ? recent.reduce((a, r) => a + r.accuracy, 0) / recent.length : null,
      recentReviewCount: recent.length,
      cardsReviewed: pr.deck.reduce((a, c) => a + c.reps + c.lapses, 0),
    };
  }, [pr, op]);
}

function ReqRow({ r, s }: { r: Requirement; s: PathStats }) {
  const v = r.value(s), t = targetOf(r, s), done = v >= t;
  const fmt = (n: number) => (r.unit === '%' ? `${n.toFixed(0)}%` : Math.round(n).toLocaleString());
  return (
    <a className={`req ${done ? 'done' : ''}`} href={r.href}>
      <span className="req-check">{done ? '✓' : ''}</span>
      <span className="req-label">{r.label}</span>
      <span className="req-bar"><i style={{ width: `${Math.min(100, (v / t) * 100)}%` }} /></span>
      <span className="req-val">{done ? 'done' : `${fmt(v)} / ${fmt(t)}`}</span>
    </a>
  );
}

export function Path() {
  const s = usePathStats();
  const pr = progress.use();
  const idx = currentRankIndex(s, pr.pathRank ?? 0);
  const earnedBefore = pr.pathRank ?? 0;
  useEffect(() => {
    if (idx > earnedBefore) progress.set({ pathRank: idx });
  }, [idx, earnedBefore]);
  const rank = RANKS[idx];
  const next = RANKS[idx + 1];
  const nextDone = next ? next.reqs.filter((r) => reqDone(r, s)).length : 0;
  const due = pr.deck.filter((c) => c.due <= Date.now()).length;
  const plan = dailyPlan(idx, s, due);
  const counts = todayCounts();
  const planDone = plan.filter((t) => counts[t.key] >= t.target).length;

  return (
    <div className="page path-page">
      <section className="card path-hero">
        <div className="path-kanji" aria-hidden>{rank.jp}</div>
        <div>
          <small className="muted">Road to Meijin · your rank</small>
          <h1>{rank.name}</h1>
          <p className="muted">{rank.blurb}</p>
          {next && (
            <>
              <div className="row"><div className="progress-bar"><div style={{ width: `${(nextDone / next.reqs.length) * 100}%` }} /></div><small className="muted">{nextDone}/{next.reqs.length} to {next.name}</small></div>
            </>
          )}
        </div>
      </section>

      <div className="path-grid">
        <section className="card">
          <div className="row between"><h2>Today's training</h2><small className="muted">{planDone}/{plan.length} done</small></div>
          <p className="muted small">About 30 minutes. Do this every day and the ranks take care of themselves.</p>
          <div className="plan">
            {plan.map((t) => {
              const c = Math.min(counts[t.key], t.target), ok = c >= t.target;
              return (
                <a key={t.id} className={`plan-item ${ok ? 'done' : ''}`} href={t.href}>
                  <span className="req-check">{ok ? '✓' : ''}</span>
                  <span>{t.label}</span>
                  {t.target > 1 && <small className="muted">{c}/{t.target}</small>}
                </a>
              );
            })}
          </div>
          {planDone === plan.length && <p className="good-text">Daily plan complete. 頑張った! See you tomorrow.</p>}
        </section>

        {next ? (
          <section className="card">
            <div className="row between"><h2>Exam for {next.name} <span className="muted">{next.jp}</span></h2></div>
            <p className="muted small">{next.blurb}</p>
            <div className="reqs">{next.reqs.map((r) => <ReqRow key={r.id} r={r} s={s} />)}</div>
          </section>
        ) : (
          <section className="card"><h2>名人</h2><p>You beat full-strength Ryūō and play at 90% accuracy. There is nothing left on this road. Go take the title.</p></section>
        )}
      </div>

      <section className="card">
        <h2>The ladder</h2>
        <ol className="ladder">
          {RANKS.map((r, i) => (
            <li key={r.id} className={i < idx ? 'passed' : i === idx ? 'current' : i === idx + 1 ? 'next' : 'locked'}>
              <span className="ladder-jp">{r.jp}</span>
              <div>
                <b>{r.name}{i === idx && <span className="pill">you are here</span>}</b>
                <small className="muted">{r.blurb}</small>
                {i > idx + 1 && r.reqs.length > 0 && <small className="muted ladder-reqs">{r.reqs.map((q) => q.label).join(' · ')}</small>}
              </div>
              <span className="ladder-mark">{i <= idx ? '✓' : i === idx + 1 ? '→' : '🔒'}</span>
            </li>
          ))}
        </ol>
        <p className="muted small">Ranks are earned once and kept. Ratings can dip; your rank never will. Bot wins only count from even, unassisted games (no takebacks, no hints), and a win against a stronger bot also counts for every weaker one.</p>
      </section>
      <section className="card path-more">
        <h2>More ways to train</h2>
        <div className="learn-links">
          <a className="card openings-banner" href="#/ladder"><b>駒落ち Handicap ladder</b><span className="muted small">Beat a teacher at 6-piece, 4-piece, 2-piece… up to even.</span></a>
          <a className="card openings-banner" href="#/castles"><b>🏯 Castle builder</b><span className="muted small">Build Mino, Yagura and Anaguma from scratch.</span></a>
          <a className="card openings-banner" href="#/openings"><b>📖 Opening trainer</b><span className="muted small">Learn the book lines by playing them.</span></a>
          <a className="card openings-banner" href="#/puzzles?mode=tactics"><b>🎯 Best-move tactics</b><span className="muted small">Winning shots from real games between strong players.</span></a>
          <a className="card openings-banner" href="#/library"><b>📜 Game library</b><span className="muted small">Replay top games with notes, or guess the winner's moves.</span></a>
          <a className="card openings-banner" href="#/puzzles?mode=hisshi"><b>必 Hisshi</b><span className="muted small">Quiet moves that leave the king no escape.</span></a>
        </div>
      </section>
      <AchievementGrid />
    </div>
  );
}
