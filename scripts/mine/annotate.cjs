// Drives scripts/mine/annotate.html in headless Chromium. Usage: node scripts/mine/annotate.cjs games.json out.json [startIdx] [count]
const { chromium } = require('playwright');
const fs = require('fs');
const [gamesFile, outFile, start = '0', count = '100000'] = process.argv.slice(2);
const games = JSON.parse(fs.readFileSync(gamesFile, 'utf8')).slice(+start, +start + +count);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  p.on('pageerror', (e) => console.error('pageerror', e.message));
  await p.goto(process.env.URL || 'http://localhost:5175/scripts/mine/annotate.html');
  await p.waitForFunction(() => document.getElementById('s')?.textContent?.startsWith('ready'), null, { timeout: 60000 });
  console.error(await p.locator('#s').textContent());
  const out = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : [];
  const doneFile = outFile + '.done';
  const done = new Set([...out.map((t) => t.game), ...(fs.existsSync(doneFile) ? fs.readFileSync(doneFile, 'utf8').split('\n') : [])]);
  for (const g of games) {
    if (done.has(g.id)) continue;
    const t0 = Date.now();
    try {
      const res = await p.evaluate((moves) => window.annotateGame(moves), g.moves);
      out.push({ ...res, game: g.id, speed: g.speed });
      fs.writeFileSync(outFile, JSON.stringify(out));
      fs.appendFileSync(doneFile, g.id + '\n');
      console.error(`${g.id}: ${res.notes.length} notes (${((Date.now() - t0) / 1000).toFixed(0)}s) total ${out.length}`);
    } catch (e) { console.error(g.id, 'failed', e.message); }
  }
  await b.close();
})();
