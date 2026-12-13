import { lazy, Suspense, useState } from 'react';

const Puzzles = lazy(() => import('./pages/Puzzles').then((m) => ({ default: m.Puzzles })));
const Analysis = lazy(() => import('./pages/Analysis').then((m) => ({ default: m.Analysis })));
const Editor = lazy(() => import('./pages/Editor').then((m) => ({ default: m.Editor })));
const Openings = lazy(() => import('./pages/Openings').then((m) => ({ default: m.Openings })));
const Path = lazy(() => import('./pages/Path').then((m) => ({ default: m.Path })));
const Friend = lazy(() => import('./pages/Friend').then((m) => ({ default: m.Friend })));
const Castles = lazy(() => import('./pages/Castles').then((m) => ({ default: m.Castles })));
const Ladder = lazy(() => import('./pages/Ladder').then((m) => ({ default: m.Ladder })));
const Library = lazy(() => import('./pages/Library').then((m) => ({ default: m.Library })));
const Guide = lazy(() => import('./pages/Guide').then((m) => ({ default: m.Guide })));
import { useRoute } from './router';
import { Home } from './pages/Home';
import { Play } from './pages/Play';
import { Learn } from './pages/Learn';
import { Lesson } from './pages/Lesson';
import { SettingsPanel } from './pages/Settings';
import { Ambient } from './ui/Ambient';
import { AchievementWatcher } from './ui/Achievements';

const NAV = [
  ['/', 'Home', '⌂'],
  ['/path', 'Road', '道'],
  ['/learn', 'Learn', '✿'],
  ['/play', 'Play', '☗'],
  ['/puzzles', 'Puzzles', '✦'],
  ['/analysis', 'Analysis', '⌕'],
] as const;

export function App() {
  const { path, params } = useRoute();
  const [showSettings, setShowSettings] = useState(false);
  const section = '/' + (path.split('/')[1] ?? '');
  let page;
  if (path.startsWith("/learn/")) page = <Lesson key={path} id={path.slice(7)} />;
  else if (section === '/learn') page = <Learn />;
  else if (section === '/play') page = <Play key={params.toString()} params={params} />;
  else if (section === "/puzzles") page = <Puzzles key={params.toString()} />;
  else if (section === '/analysis') page = <Analysis key={params.toString()} params={params} />;
  else if (section === '/guide') page = <Guide />;
  else if (section === '/path') page = <Path />;
  else if (section === '/ladder') page = <Ladder />;
  else if (section === '/library') page = <Library key={params.toString()} params={params} />;
  else if (section === '/castles') page = <Castles key={params.toString()} params={params} />;
  else if (section === '/friend') page = <Friend key={params.get('g') ?? ''} params={params} />;
  else if (section === '/openings') page = <Openings key={params.toString()} params={params} />;
  else if (section === '/editor') page = <Editor key={params.toString()} params={params} />;
  else page = <Home />;
  return (
    <div className="app">
      <Ambient />
      <AchievementWatcher />
      <header className="topbar">
        <a className="logo" href="#/"><span className="logo-koma">将</span>shogi<span className="dot">.moe</span></a>
        <nav className="nav">
          {NAV.map(([href, label, icon]) => (
            <a key={href} href={'#' + href} className={section === href || (href === '/analysis' && section === '/editor') || (href === '/learn' && (section === '/openings' || section === '/guide' || section === '/castles' || section === '/library')) || (href === '/play' && (section === '/friend' || section === '/ladder')) ? 'active' : ''}>
              <span className="nav-icon">{icon}</span><span className="nav-label">{label}</span>
            </a>
          ))}
        </nav>
        <button className="icon-btn" onClick={() => setShowSettings(true)} aria-label="Settings">⚙</button>
      </header>
      <main className="main"><Suspense fallback={<div className="page muted">Loading…</div>}>{page}</Suspense></main>
      {showSettings && <SettingsPanel onClose={() => setShowSettings(false)} />}
    </div>
  );
}
