# Running shogi.moe on your own PC

One Node program (`server/index.mjs`, no extra installs) serves the site **and** the accounts. A free Cloudflare Tunnel puts it on the internet with HTTPS, so you don't open any ports on your router or show your home IP.

## 1. Run it (10 minutes)

Install [Node.js LTS](https://nodejs.org) and [Git](https://git-scm.com), then in a terminal:

```bash
git clone https://github.com/eliotwaddell/BALL_GAME.git
cd BALL_GAME
git checkout claude/funny-johnson-n0n224     # until this is merged into main
npm ci
npm run build
npm run serve                                # -> http://localhost:8787
```

On Windows you can instead double-click `deploy\windows\start-shogi.cmd`, which pulls updates, builds and runs it in one go.

Open http://localhost:8787, click **Sign in → Create account**, and you're in.

## 2. Play with someone right now (no domain needed)

Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) and run, while the server is running:

```bash
cloudflared tunnel --url http://localhost:8787
```

It prints a random `https://something.trycloudflare.com` link. Send it to your brother. The link changes each time you run it, so use step 3 for something permanent.

## 3. Put it on your domain

1. Make a free Cloudflare account, **Add a site** → your domain, and change the domain's nameservers at your registrar to the two Cloudflare gives you. This takes from minutes to a few hours to take effect.
2. Then:
   ```bash
   cloudflared tunnel login
   cloudflared tunnel create shogi
   cloudflared tunnel route dns shogi YOURDOMAIN.online
   cloudflared tunnel route dns shogi www.YOURDOMAIN.online
   ```
3. Copy `deploy/cloudflared-config.example.yml` to `~/.cloudflared/config.yml` (Windows: `%USERPROFILE%\.cloudflared\config.yml`) and fill in the tunnel ID and paths.
4. Test with `cloudflared tunnel run shogi`, then make it permanent with `cloudflared service install` (run as administrator on Windows). It now starts with the PC.

## 4. Keep the server running

- **Windows:** `powershell -ExecutionPolicy Bypass -File deploy\windows\install-service.ps1` starts it whenever you log in and restarts it if it crashes.
- **Linux:** see `deploy/linux/shogi-moe.service`. **Mac:** `npm i -g pm2 && pm2 start server/index.mjs --name shogi && pm2 save && pm2 startup`.

The site is down whenever the PC is off or asleep, so turn off sleep while you host.

## Updating

```bash
git pull && npm ci && npm run build
```

Then restart the server. On Windows, restart the task or just reboot. Accounts are not touched by updates.

## Backups

Every account lives in **`server-data/db.json`**. Copy that file somewhere safe now and then. To move the server to another PC or a cloud server later, copy the repo plus that file, and everyone's accounts come along.

## Moving to shogi.moe later

1. Add shogi.moe to Cloudflare, add a `shogi.moe` line to the tunnel config, and run `cloudflared tunnel route dns shogi shogi.moe`.
2. In Cloudflare, add a **Redirect Rule** on the old domain: everything → `https://shogi.moe/$1` (301), so old links keep working.
3. Players sign in once on the new domain and their progress is all there. Accounts live on the server, not in the domain.

## Notes

- The server only listens on `127.0.0.1`, so only the tunnel can reach it. To play on your home Wi-Fi without the tunnel, start it with `HOST=0.0.0.0` and use your PC's local IP.
- Settings: `PORT` (8787), `HOST` (127.0.0.1), `DATA_DIR` (`./server-data`), `DIST_DIR` (`./dist`).
- Passwords are stored as salted scrypt hashes and sessions are HttpOnly cookies. If someone forgets their password: stop the server, run `node server/reset-password.mjs <username> <new-password>`, and start it again.
- Without the server (for example on Cloudflare Pages or `npm run dev`), the site works exactly as before, with no accounts and progress saved in the browser.
