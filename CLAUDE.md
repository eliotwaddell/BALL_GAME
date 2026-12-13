# shogi.moe

Beginner-friendly shogi site: Vite + React 19 + TypeScript, no backend required. An optional
dependency-free Node server (`server/index.mjs`) adds accounts and progress sync.

## Commands

- `npm ci`: install dependencies
- `npm run dev`: dev server (http://localhost:5173)
- `npm run build`: type-check and build to `dist/`
- `npm test`: Vitest
- `npm run serve`: run the built site with accounts on http://localhost:8787

## Setting up self-hosting on this machine

When asked to host, deploy or "set up" the site on this computer, follow **SELF-HOSTING.md** step by step:

1. Check Node.js (LTS, 18+) and Git are installed; if not, tell the user how to install them for their OS.
2. `npm ci`, then `npm run build`, then start `npm run serve` and confirm http://localhost:8787 loads.
3. For a quick public link: install `cloudflared` if missing and run `cloudflared tunnel --url http://localhost:8787`, then give the user the printed `trycloudflare.com` URL.
4. For the user's own domain: walk them through section 3 of SELF-HOSTING.md. The Cloudflare login and nameserver change need the user's own browser and account, so explain those steps and let them do them.
5. To run on startup: on Windows `deploy/windows/install-service.ps1`; on Linux `deploy/linux/shogi-moe.service`; on Mac pm2.

Ask before installing system software, creating services or changing DNS. Never commit `server-data/`: it holds every account.

## Layout

- `src/shogi/`: rules engine, notation, KIF/CSA, tsume solver
- `src/ai/`: YaneuraOu WASM engine wrapper, bots, review, plain-English explanations
- `src/learn/`: lessons, Road to Meijin ranks, realms, castles, handicap ladder, achievements
- `src/pages/`: one file per screen; hash router in `src/router.ts`
- `src/account.ts`: account sync (inactive unless the server's `/api/` is present)
- `server/`: self-host server, its tests and the password reset script
- `scripts/`: puzzle generators and the tactics/library miners
