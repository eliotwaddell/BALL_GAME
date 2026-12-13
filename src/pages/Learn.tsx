import { CURRICULUM, ALL_LESSONS } from '../learn/curriculum';
import { progress, settings } from '../store';
import { PieceSvg } from '../ui/Piece';
import { navigate } from '../router';

export function Learn() {
  const pr = progress.use();
  const st = settings.use();
  const done = ALL_LESSONS.filter((l) => pr.lessonsDone[l.id]).length;
  const next = ALL_LESSONS.find((l) => !pr.lessonsDone[l.id]);
  let idx = 0;
  return (
    <div className="page narrow">
      <div className="learn-head">
        <div>
          <h1>The Path</h1>
          <p className="muted">Zero to playing real games in about 30 minutes. Every lesson is short and hands-on. Already know the rules? Skip ahead to anything.</p>
        </div>
        <div className="xp-badge"><b>{pr.xp}</b><small>XP</small></div>
      </div>
      <div className="learn-links">
        <a className="card openings-banner" href="#/path">
          <b>道 Road to Meijin</b>
          <span className="muted small">Rank exams from 30 kyu to Meijin, plus a daily training plan built for your level.</span>
        </a>
        <a className="card openings-banner" href="#/openings">
          <b>📖 Opening trainer</b>
          <span className="muted small">Yagura, Fourth-File Rook, Climbing Silver and more. Learn real openings by playing them.</span>
        </a>
        <a className="card openings-banner" href="#/castles">
          <b>🏯 Castle builder</b>
          <span className="muted small">Build Mino, Yagura, Anaguma and more from scratch. A safe king wins games.</span>
        </a>
        <a className="card openings-banner" href="#/library">
          <b>📜 Game library</b>
          <span className="muted small">Replay real top-player games with notes at every turning point, or guess the winner's moves.</span>
        </a>
        <a className="card openings-banner" href="#/guide">
          <b>🗒 Cheat sheet</b>
          <span className="muted small">All pieces, promotions, special rules and how to read notation, on one page.</span>
        </a>
      </div>
      <div className="progress-bar"><div style={{ width: `${(done / ALL_LESSONS.length) * 100}%` }} /></div>
      <p className="muted small">{done} / {ALL_LESSONS.length} lessons complete</p>
      {CURRICULUM.map((ch) => (
        <section key={ch.id} className="chapter">
          <div className="chapter-head">
            <h2>{ch.title}</h2>
            <p className="muted">{ch.blurb}</p>
          </div>
          <div className="path">
            {ch.lessons.map((l) => {
              const stars = pr.lessonsDone[l.id] ?? 0;
              const offset = [0, 1, 2, 1, 0, -1, -2, -1][idx++ % 8];
              const isNext = next?.id === l.id;
              return (
                <div key={l.id} className="path-node-wrap" style={{ transform: `translateX(${offset * 56}px)` }}>
                  <button className={`path-node ${stars ? 'done' : ''} ${isNext ? 'next' : ''}`} onClick={() => navigate(`/learn/${l.id}`)}>
                    <PieceSvg type={l.icon} gote={false} style={st.pieceStyle === 'western' ? 'western' : 'classic'} size={46} />
                  </button>
                  <div className="path-label">
                    <b>{l.title}</b>
                    <span className="stars">{[1, 2, 3].map((s) => <i key={s} className={s <= stars ? 'on' : ''}>★</i>)}</span>
                    {isNext && <span className="next-pill">Start here</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <div className="card center">
        <h2>Finished the path?</h2>
        <p className="muted">Put it into practice against Hiyoko, the friendliest computer opponent.</p>
        <button className="btn primary big" onClick={() => navigate('/play?start=1&vs=cpu&level=1')}>Play Hiyoko</button>
      </div>
    </div>
  );
}
