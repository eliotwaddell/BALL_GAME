# shogi.moe

**Make shogi accessible in the West.** A chess.com-style home for shogi: learn the rules in ~30 minutes, play a computer that's actually beatable, train with tsume puzzles, and review your games with an engine.

## Features

| | |
|---|---|
| **Learn: The Path** | 19 bite-sized interactive lessons across 7 chapters: every piece, promotion, drops & drop rules, check/mate, openings, castles, tactics. Stars, XP, progress saved locally. Every lesson position is machine-validated in the test suite (stars reachable, mates proven, answers legal). |
| **Beginner pieces** | Three piece styles: *Guided* (kanji + movement dots + letter, default), *Western* (letters + dots, zero kanji), *Classic* (kanji). |
| **Play** | vs. computer (6 levels: Hiyoko → Oni), pass-and-play, handicap games (komaochi). Hints, takebacks, and a **Coach** that warns you *before* you blunder and shows the threat. |
| **Tsume puzzles** | 1,000+ generated, solver-verified mating puzzles (mate in 1/3/5) with a unique first move, Elo-style puzzle rating, streaks, daily puzzle. |
| **Analysis** | Live engine with eval bar + best line, one-click **Game Review** (best/inaccuracy/mistake/blunder + eval graph), KIF/SFEN/USI import & export, saved game archive. |

## Dev

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # rules engine (perft), KIF, curriculum validation
npm run build        # static site in dist/ — deploy anywhere (Cloudflare Pages, Netlify, …)
```

Regenerate puzzles (parallelize with different seeds, then merge):

```bash
SEED=1 OUT=/tmp/a.json SECS=900 npx vite-node scripts/genPuzzles.ts 300 150 20
node scripts/mergePuzzles.mjs src/data/puzzles.json /tmp/a.json /tmp/b.json
```

## Architecture

```
src/shogi/    rules engine: position.ts (move gen, drops, nifu, uchifuzume; perft-verified to depth 5),
              game.ts (history, mate, sennichite, perpetual check), notation.ts, kif.ts, tsume.ts (mate solver)
src/ai/       search.ts (alpha-beta/PVS, TT, null-move, LMR, quiescence), worker.ts + engine.ts (Web Worker)
src/learn/    curriculum.ts (lesson content), stars.ts (BFS for "fewest moves")
src/pages/    Home, Learn, Lesson, Play, Puzzles, Analysis, Settings
src/ui/       Board (tap + drag, drops, promotion picker, arrows), Piece (SVG koma), MoveList
```

No backend yet: progress, settings and games live in `localStorage`.

## Roadmap

1. **Online play.** Lobby with *rating-separated* pools (the #1 complaint about Lishogi is that the lobby is stacked with strong players), a "new player" queue, and bots that fill empty queues. Needs a small backend (WebSocket game server + Postgres) plus accounts.
2. **Stronger engine for serious study.** Swap in YaneuraOu or Fairy-Stockfish (WASM, NNUE) behind the same `Engine` interface for analysis and review; keep the built-in engine for the friendly bot levels.
3. **More training.** Opening explorer and trainer (Ranging Rook / Static Rook lines), spaced-repetition review of your own blunders, puzzle rush, themed puzzles from real games.
4. **iOS app.** Wrap with Capacitor (same codebase), add haptics and offline puzzles. Monetization idea: free core, an optional one-time "Supporter" unlock (piece sets, board themes, unlimited reviews) to cover the $99/yr developer account. No ads.
