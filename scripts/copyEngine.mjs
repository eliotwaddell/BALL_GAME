// Copies the YaneuraOu WASM engine into public/ so it is served as static files.
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
const src = 'node_modules/@mizarjp/yaneuraou.k-p/lib';
const dst = 'public/engine/yaneuraou';
if (!existsSync(src)) { console.warn('yaneuraou package missing, skipping'); process.exit(0); }
mkdirSync(dst, { recursive: true });
for (const f of ['yaneuraou.k-p.js', 'yaneuraou.k-p.wasm', 'yaneuraou.k-p.worker.js']) copyFileSync(`${src}/${f}`, `${dst}/${f}`);
console.log('engine copied to', dst);
