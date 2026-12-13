import { useState } from 'react';
import { progress } from '../store';
import { BOTS } from '../ai/bots';
import { LADDER, ladderCleared } from '../learn/ladder';
import { navigate } from '../router';

const TEACHERS = [3, 4, 5, 6, 7];

export function Ladder() {
  const pr = progress.use();
  const [level, setLevel] = useState(() => +(localStorage.getItem('shogi.moe/ladder-level') ?? 5));
  const bot = BOTS.find((b) => b.id === level)!;
  const cleared = ladderCleared(level, pr.handicapWins ?? {}, pr.botWins ?? {});
  const pick = (l: number) => { setLevel(l); localStorage.setItem('shogi.moe/ladder-level', String(l)); };
  return (
    <div className="page narrow">
      <h1>Handicap ladder <span className="muted">駒落ち</span></h1>
      <p className="muted">This is how shogi has been taught for centuries. Your teacher starts without most of their pieces; every time you win, they take more back, until you can beat them in an even game. Wins count when you play unassisted (no takebacks or hints).</p>
      <div className="card">
        <h3>Your teacher</h3>
        <div className="seg" style={{ flexWrap: 'wrap' }}>
          {TEACHERS.map((l) => {
            const b = BOTS.find((x) => x.id === l)!;
            const c = ladderCleared(l, pr.handicapWins ?? {}, pr.botWins ?? {});
            return <button key={l} className={level === l ? 'on' : ''} onClick={() => pick(l)}>{b.name} <small className="muted">{c}/{LADDER.length}</small></button>;
          })}
        </div>
        <p className="muted small">{bot.name} ({bot.jp}) · {bot.rank} · {bot.blurb}</p>
      </div>
      <ol className="ladder hc-ladder">
        {LADDER.map((s, i) => {
          const state = i < cleared ? 'passed' : i === cleared ? 'current' : 'locked';
          return (
            <li key={s.id} className={state}>
              <span className="ladder-jp">{s.jp}</span>
              <div>
                <b>{s.name}{state === 'current' && <span className="pill">next</span>}</b>
                <small className="muted">{s.note}</small>
              </div>
              {state === 'locked' ? <span className="ladder-mark">🔒</span>
                : <button className={`btn small ${state === 'current' ? 'primary' : ''}`} onClick={() => navigate(`/play?start=1&vs=cpu&level=${level}&color=b&h=${s.id}`)}>{state === 'passed' ? 'Replay' : 'Play'}</button>}
            </li>
          );
        })}
      </ol>
      {cleared === LADDER.length && <p className="good-text">You climbed the whole ladder against {bot.name}. Pick a stronger teacher!</p>}
    </div>
  );
}
