import { useEffect, useState } from 'react';
import { progress, openingProgress, dayStreak } from '../store';
import { ALL_LESSONS } from '../learn/curriculum';
import { OPENINGS } from '../learn/openings';
import { CASTLES } from '../learn/castles';
import { LADDER, ladderCleared } from '../learn/ladder';
import { ACHIEVEMENTS, newlyEarned, type AchStats, type Achievement } from '../learn/achievements';

export function achStats(): AchStats {
  const p = progress.get();
  const op = openingProgress.get();
  return {
    lessonsDone: ALL_LESSONS.filter((l) => p.lessonsDone[l.id]).length,
    totalLessons: ALL_LESSONS.length,
    puzzlesSolved: Object.values(p.puzzlesSolved).filter(Boolean).length,
    puzzleRating: p.puzzleRating,
    bestStreak: p.bestStreak,
    rushBest: p.rushBest,
    botWins: p.botWins ?? {},
    dayStreak: dayStreak(p.activeDays),
    dailyStreak: dayStreak(Object.entries(p.dailyLog ?? {}).filter(([, v]) => v.solved).map(([d]) => d).sort()),
    reviews: p.reviews,
    openingsMastered: OPENINGS.filter((o) => (op.clean[o.id] ?? 0) >= 3).length,
    totalOpenings: OPENINGS.length,
    cardsReviewed: p.deck.reduce((a, c) => a + c.reps + c.lapses, 0),
    pathRank: p.pathRank ?? 0,
    castlesBuilt: Object.keys(p.castles ?? {}).length,
    castlesAtPar: CASTLES.filter((c) => (p.castles?.[c.id] ?? 99) <= c.solution.length).length,
    totalCastles: CASTLES.length,
    ladderBest: Math.max(...[3, 4, 5, 6, 7].map((l) => ladderCleared(l, p.handicapWins ?? {}, p.botWins ?? {}))),
    ladderLen: LADDER.length,
    hisshiSolved: Object.values(p.hisshiSolved ?? {}).filter(Boolean).length,
    tacticsSolved: Object.values(p.tacticsSolved ?? {}).filter(Boolean).length,
    tacticsRating: p.tacticsRating ?? 1200,
  };
}

/** Watches progress and pops a toast when an achievement unlocks. Mount once. */
export function AchievementWatcher() {
  const [toasts, setToasts] = useState<Achievement[]>([]);
  useEffect(() => {
    let first = true;
    const check = () => {
      const fresh = newlyEarned(achStats(), progress.get().achievements ?? {});
      if (!fresh.length) { first = false; return; }
      const now = Date.now();
      progress.set((p) => ({ achievements: { ...p.achievements, ...Object.fromEntries(fresh.map((a) => [a.id, now])) } }));
      // Achievements already earned before this feature existed unlock silently.
      if (!first) {
        setToasts((t) => [...t, ...fresh]);
        setTimeout(() => setToasts((t) => t.filter((x) => !fresh.includes(x))), 4200);
      }
      first = false;
    };
    check();
    const u1 = progress.subscribe(check), u2 = openingProgress.subscribe(check);
    return () => { u1(); u2(); };
  }, []);
  if (!toasts.length) return null;
  return (
    <div className="ach-toasts" role="status">
      {toasts.map((a) => (
        <a key={a.id} className="ach-toast" href="#/path">
          <span className="ach-icon">{a.icon}</span>
          <span><small>Achievement unlocked</small><b>{a.name}</b><em>{a.desc}</em></span>
        </a>
      ))}
    </div>
  );
}

export function AchievementGrid() {
  const have = progress.use().achievements ?? {};
  const n = ACHIEVEMENTS.filter((a) => have[a.id]).length;
  return (
    <section className="card">
      <div className="row between"><h2>Achievements</h2><small className="muted">{n}/{ACHIEVEMENTS.length}</small></div>
      <div className="ach-grid">
        {ACHIEVEMENTS.map((a) => (
          <div key={a.id} className={`ach ${have[a.id] ? 'got' : ''}`} title={have[a.id] ? `Unlocked ${new Date(have[a.id]).toLocaleDateString()}` : 'Locked'}>
            <span className="ach-icon">{have[a.id] ? a.icon : '🔒'}</span>
            <span><b>{a.name}</b><small>{a.desc}</small></span>
          </div>
        ))}
      </div>
    </section>
  );
}
