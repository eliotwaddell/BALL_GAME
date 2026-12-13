// Merge generator outputs: node scripts/mergePuzzles.mjs out.json base.json new1.json new2.json ...
// Puzzles from the first input keep their ids (saved progress refers to them); new ones get the next free ids.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const [out, ...inputs] = process.argv.slice(2);
const key = (p) => p.sfen.split(' ').slice(0, 3).join(' ');
const seen = new Set();
const all = [];
let next = 0;
inputs.forEach((f, i) => {
  if (!existsSync(f)) return;
  for (const p of JSON.parse(readFileSync(f, 'utf8'))) {
    if (seen.has(key(p))) continue;
    seen.add(key(p));
    if (i === 0) next = Math.max(next, Number(p.id.slice(1)) || 0);
    else p.id = `t${String(++next).padStart(4, '0')}`;
    all.push(p);
  }
});
writeFileSync(out, JSON.stringify(all));
const c = {};
all.forEach((p) => (c[p.mateIn] = (c[p.mateIn] || 0) + 1));
console.log(all.length, c);
