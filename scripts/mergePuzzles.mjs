// Merge generator outputs: node scripts/mergePuzzles.mjs out.json in1.json in2.json ...
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const [out, ...inputs] = process.argv.slice(2);
const seen = new Map();
for (const f of inputs) {
  if (!existsSync(f)) continue;
  for (const p of JSON.parse(readFileSync(f, 'utf8'))) {
    const key = p.sfen.split(' ').slice(0, 3).join(' ');
    if (!seen.has(key)) seen.set(key, p);
  }
}
const all = [...seen.values()].sort((a, b) => a.rating - b.rating);
all.forEach((p, i) => (p.id = `t${String(i + 1).padStart(4, '0')}`));
writeFileSync(out, JSON.stringify(all));
const c = {};
all.forEach((p) => (c[p.mateIn] = (c[p.mateIn] || 0) + 1));
console.log(all.length, c);
