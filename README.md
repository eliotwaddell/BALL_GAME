# shogi.moe

**Make shogi accessible in the West.** A chess.com-style home for shogi: learn the rules in ~30 minutes, play a computer that's actually beatable, train with tsume puzzles, and review your games with an engine.

## Features

| | |
|---|---|
| **Road to Meijin** | An 11-rank ladder from 30 kyu to Meijin 名人. Every rank is an exam that draws on the whole site: lessons, tsume rating, five-move mates, Puzzle Rush, rated wins against specific bots, mastered openings, review accuracy and mistake drills. Earned ranks are kept for good, and a daily training plan sized to your rank shows what you have already done today. Optional **Immortal Ascension** style: ranks become cultivation realms (Qi Condensation → Immortal Ascension) on an animated mountain map, with a breakthrough scene on each rank-up. |
| **Learn: The Path** | 22 bite-sized interactive lessons across 8 chapters: every piece, promotion, drops & drop rules, check/mate, mating drills, openings, castles, piece values, tactics. Stars, XP, progress saved locally. Every lesson position is machine-validated in the test suite. |
| **Opening trainer** | Yagura, Fourth-File Rook, Central Rook, Third-File Rook, Climbing Silver, Double Wing Attack, Bishop Exchange. Play your side, get the book reply and an explanation; 3 clean runs = mastered. Analysis names the opening and where a game left book. |
| **Themes** | 8 one-click theme sets (Tournament, Hanami, Momiji, Shinjuku, Sumi-e, Temple, Tea house, Fuyu), 10 site themes, 10 boards with procedural wood grain, 9 piece colours, 3 synthesised move-sound packs, and seasonal effects (falling petals, maple leaves, neon city lights). |
| **Beginner pieces** | Three piece styles: *Guided* (kanji + movement arrows + letter, default), *Western* (letters + dots, zero kanji), *Classic* (kanji). |
| **Play** | 7 computer levels from *Hiyoko* (30 kyu) to *Ryūō* (superhuman). Levels 4+ use a real NNUE engine with MultiPV + softmax sampling, so they make human-like mistakes instead of random ones. Elo-style player rating from even games, byoyomi/Fischer clocks, handicap games, pass-and-play, a **Coach** that warns you *before* you blunder, and hanging-piece highlights. |
| **Achievements** | 32 badges (beat each bot, tsume milestones, streaks, rush scores, clean reviewed games, openings, Shodan, Meijin) with unlock toasts; shown on the Road page. |
| **Best-move tactics** | 315 puzzles mined from real Lishogi games: positions where one move wins material or the game, kept only when a strong engine finds it clearly ahead of every alternative (checked twice, the second time at 600k nodes). Short lines include the opponent's best reply. Separate rating, themes and a link to the original game. |
| **Game library** | Real top-player games replayed with an engine win-chance graph and plain-English notes at every turning point, autoplay, and a Guess-the-move mode scored per game. |
| **Hisshi puzzles** | 240 generated and solver-verified brinkmate (必至) puzzles: find the one quiet move that leaves no defence, then finish the mate. Separate rating. |
| **Castle builder & handicap ladder** | Build Mino, Yagura, Anaguma and more in par moves; climb the traditional 6-piece → even handicap ladder against a chosen teacher. |
| **Play a friend by link** | Serverless correspondence games: the whole game lives in the URL. Make a move, share the link, your friend replies with a new link. Each device remembers its seat; resign, take back before sending, analyze afterwards. |
| **Puzzles** | 1,394 solver-verified tsume (mate in 1/3/5) with a unique first move and a puzzle rating; **Puzzle Rush** (3 min, 3 strikes); **My Mistakes**: positions where you went wrong in reviewed games, drilled with spaced repetition (SM-2). |
| **Analysis** | YaneuraOu NNUE engine in the browser (WASM, multithreaded) with MultiPV, eval graph, **Game Review** with win%-based move classification and accuracy scores, df-pn **mate finder**, position **editor**, KIF/CSA/SFEN/USI import (paste, file picker or drag & drop, Shift_JIS aware), one-click **Lishogi import** of your recent games, export, share links. |
| **Themes** | 7 UI themes (Night, Day, Sakura, Matcha, Ocean, Sumi ink, Auto), 7 boards, 5 piece colours. |
| **Offline / PWA** | Service worker caches the app and the engine; it also adds COOP/COEP headers so the multithreaded engine works on static hosts that cannot set headers (e.g. GitHub Pages). |

## Dev

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # rules engine (perft), KIF, curriculum validation
npm run build        # static site in dist/ — deploy anywhere (Cloudflare Pages, Netlify, …)
```

**Accounts / self-hosting:** `npm run build && npm run serve` runs the site with accounts and progress sync on one small Node server. See [SELF-HOSTING.md](SELF-HOSTING.md) for putting it online from your own PC with a Cloudflare Tunnel.

The engine needs `SharedArrayBuffer`, i.e. cross-origin isolation. `public/_headers` sets COOP/COEP on Cloudflare Pages / Netlify; elsewhere the service worker takes care of it. If the engine cannot start (old browser, no WASM SIMD), the app falls back to the built-in JavaScript engine.

Regenerate puzzles (parallelize with different seeds, then merge):

```bash
SEED=1 OUT=/tmp/a.json SECS=900 npx vite-node scripts/genPuzzles.ts 300 150 20
node scripts/mergePuzzles.mjs src/data/puzzles.json src/data/puzzles.json /tmp/a.json /tmp/b.json
```

Mine tactics and annotate library games from real games (a JSON list of `{id, moves: usi[]}`). The miners run the real engine in headless Chromium, served by a dev server that does not watch files:

```bash
npx vite --config scripts/mine/vite.config.ts &            # port 5175
node scripts/mine/run.cjs games.json tactics-raw.json      # resumable
npx vite-node scripts/buildTactics.ts tactics-raw.json     # -> src/data/tactics.json
node scripts/mine/annotate.cjs games.json ann.json
npx vite-node scripts/buildLibrary.ts ann.json 16          # -> src/data/library.json
```

## Architecture

```
src/shogi/    rules engine: position.ts (move gen, drops, nifu, uchifuzume; perft-verified to depth 5),
              game.ts, notation.ts, kif.ts, csa.ts, tsume.ts (exact mate solver), dfpn.ts (proof-number search),
              threats.ts
src/ai/       usi.ts (YaneuraOu WASM over USI + JS fallback), bots.ts (levels, human-like sampling, ratings),
              review.ts (win%, accuracy, spaced repetition), search.ts + worker.ts + engine.ts (built-in JS engine)
src/learn/    curriculum.ts, openings.ts, stars.ts
src/pages/    Home, Learn, Lesson, Openings, Play, Puzzles (+ PuzzleRush, MistakeTrainer), Analysis, Editor, Settings
src/ui/       Board, Piece (SVG koma), MoveList, TsumeBoard, clock.ts
public/sw.js  offline cache + cross-origin isolation
```

No backend yet: progress, settings and games live in `localStorage`.

## Roadmap

1. **Online play.** Lobby with *rating-separated* pools (the #1 complaint about Lishogi is that the lobby is stacked with strong players), a "new player" queue, and bots that fill empty queues. Needs a small backend (WebSocket game server + Postgres) plus accounts.
2. **More training.** A larger opening book (or an explorer built from public game databases), themed puzzles mined from real games, longer tsume (mate in 7+).
3. **iOS app.** Wrap with Capacitor (same codebase), add haptics and offline puzzles. Monetization idea: free core, an optional one-time "Supporter" unlock (piece sets, board themes, unlimited reviews) to cover the $99/yr developer account. No ads.

## Licensing note

The analysis engine is [YaneuraOu](https://github.com/yaneurao/YaneuraOu) (GPLv3) with the SuishoPetite network, loaded at runtime from `public/engine/` (copied from the `@mizarjp/yaneuraou.k-p` npm package by `scripts/copyEngine.mjs`). Shipping it inside an App Store build means complying with the GPL (offering the engine's source); the simplest route for iOS is to keep the engine as a separate, swappable component, or to ship the built-in JS engine only.
