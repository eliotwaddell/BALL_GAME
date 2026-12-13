/**
 * Unified "strong engine" API.
 *
 * Primary: YaneuraOu (NNUE K-P, SuishoPetite eval) compiled to multi-threaded WASM, spoken to over USI.
 * Fallback: the built-in TypeScript alpha-beta engine (works everywhere, no SharedArrayBuffer needed).
 */
import { Position, SENTE } from '../shogi/position';
import { Engine as JsEngine } from './engine';

export interface EngineLine {
  multipv: number;
  depth: number;
  /** Centipawns from Sente's point of view. */
  scoreSente: number;
  /** Moves to mate, positive = Sente mates. */
  mate: number | null;
  nodes: number;
  nps: number;
  pv: string[];
}
export interface AnalyzeOptions { movetime?: number; nodes?: number; depth?: number; multipv?: number; infinite?: boolean }
export interface AnalyzeResult { bestUsi: string | null; lines: EngineLine[] }
export type MateResult = { kind: 'mate'; moves: string[] } | { kind: 'nomate' } | { kind: 'timeout' } | { kind: 'unsupported' };

export interface AnalysisEngine {
  readonly name: string;
  readonly strong: boolean;
  analyze(sfen: string, opts: AnalyzeOptions, onInfo?: (lines: EngineLine[]) => void): Promise<AnalyzeResult>;
  mate(sfen: string, ms: number): Promise<MateResult>;
  stop(): void;
}

// ---- USI parsing -------------------------------------------------------------------

export function parseInfo(line: string, sideToMove: number): EngineLine | null {
  if (!line.startsWith('info ') || line.includes(' string ')) return null;
  const t = line.split(/\s+/);
  const out: EngineLine = { multipv: 1, depth: 0, scoreSente: 0, mate: null, nodes: 0, nps: 0, pv: [] };
  let hasScore = false;
  for (let i = 1; i < t.length; i++) {
    switch (t[i]) {
      case 'depth': out.depth = +t[++i]; break;
      case 'multipv': out.multipv = +t[++i]; break;
      case 'nodes': out.nodes = +t[++i]; break;
      case 'nps': out.nps = +t[++i]; break;
      case 'score': {
        const kind = t[++i], v = t[++i];
        hasScore = true;
        if (kind === 'cp') out.scoreSente = +v;
        else if (kind === 'mate') {
          let n = parseInt(v, 10);
          if (Number.isNaN(n)) n = v.startsWith('-') ? -1 : 1; // "mate +" / "mate -"
          else if (n === 0) n = v.startsWith('-') ? -0.0001 : 0.0001;
          out.mate = n;
          out.scoreSente = (n > 0 ? 1 : -1) * (30000 - Math.abs(Math.round(n)));
        }
        break;
      }
      case 'pv': out.pv = t.slice(i + 1); i = t.length; break;
      default: break;
    }
  }
  if (!hasScore || !out.pv.length) return null;
  if (sideToMove !== SENTE) {
    out.scoreSente = -out.scoreSente;
    if (out.mate !== null) out.mate = -out.mate;
  }
  if (out.mate !== null) out.mate = Math.sign(out.mate) * Math.max(1, Math.round(Math.abs(out.mate)));
  return out;
}

// ---- YaneuraOu -------------------------------------------------------------------------

interface YoModule {
  addMessageListener(l: (line: string) => void): void;
  postMessage(cmd: string): void;
  terminate(): void;
}
declare global { interface Window { YaneuraOu_K_P?: (opts: object) => Promise<YoModule> } }

const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
export const canRunWasmEngine = () =>
  typeof window !== 'undefined' && window.crossOriginIsolated === true && typeof SharedArrayBuffer !== 'undefined' &&
  typeof WebAssembly === 'object' && WebAssembly.validate(SIMD_PROBE);

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('failed to load ' + src));
    document.head.appendChild(s);
  });
}

interface Job {
  sideToMove: number;
  lines: Map<number, EngineLine>;
  onInfo?: (lines: EngineLine[]) => void;
  resolve: (r: AnalyzeResult) => void;
  mateResolve?: (r: MateResult) => void;
}

class YaneuraOuEngine implements AnalysisEngine {
  readonly name = 'YaneuraOu · SuishoPetite NNUE';
  readonly strong = true;
  private job: Job | null = null;
  private waiters: { prefix: string; resolve: () => void }[] = [];
  private queue: Promise<unknown> = Promise.resolve();
  private multipv = 1;
  private constructor(private mod: YoModule) {
    mod.addMessageListener((line) => this.onLine(line));
  }

  static async create(): Promise<YaneuraOuEngine> {
    const base = new URL('engine/yaneuraou/', document.baseURI).href;
    if (!window.YaneuraOu_K_P) await loadScript(base + 'yaneuraou.k-p.js');
    const mod = await window.YaneuraOu_K_P!({
      locateFile: (p: string) => base + p,
      mainScriptUrlOrBlob: base + 'yaneuraou.k-p.js',
    });
    const e = new YaneuraOuEngine(mod);
    await e.cmdWait('usi', 'usiok');
    const threads = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 2) - 1));
    for (const [k, v] of [
      ['Threads', threads], ['USI_Hash', 64], ['BookFile', 'no_book'], ['NetworkDelay', 0], ['NetworkDelay2', 0],
      ['MinimumThinkingTime', 1000], ['PvInterval', 250], ['ConsiderationMode', 'true'], ['USI_Ponder', 'false'], ['MultiPV', 1],
    ] as const) e.mod.postMessage(`setoption name ${k} value ${v}`);
    await e.cmdWait('isready', 'readyok');
    return e;
  }

  private cmdWait(cmd: string, prefix: string): Promise<void> {
    return new Promise((resolve) => { this.waiters.push({ prefix, resolve }); this.mod.postMessage(cmd); });
  }

  private onLine(line: string) {
    const w = this.waiters.findIndex((x) => line.startsWith(x.prefix));
    if (w >= 0) { this.waiters[w].resolve(); this.waiters.splice(w, 1); }
    const job = this.job;
    if (!job) return;
    if (line.startsWith('info')) {
      const info = parseInfo(line, job.sideToMove);
      if (info) {
        job.lines.set(info.multipv, info);
        job.onInfo?.(this.sorted(job));
      }
    } else if (line.startsWith('bestmove')) {
      const mv = line.split(/\s+/)[1];
      this.job = null;
      job.resolve({ bestUsi: mv && mv !== 'resign' && mv !== 'win' ? mv : null, lines: this.sorted(job) });
    } else if (line.startsWith('checkmate')) {
      const rest = line.split(/\s+/).slice(1);
      this.job = null;
      const r: MateResult = rest[0] === 'nomate' ? { kind: 'nomate' } : rest[0] === 'timeout' || rest[0] === 'notimplemented' ? { kind: 'timeout' } : { kind: 'mate', moves: rest };
      job.mateResolve?.(r);
      job.resolve({ bestUsi: null, lines: [] });
    }
  }

  private sorted(job: Job) { return [...job.lines.values()].sort((a, b) => a.multipv - b.multipv); }

  /** Run a job after the previous one has fully finished (USI allows only one search at a time). */
  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    this.stop();
    const p = this.queue.then(fn, fn);
    this.queue = p.catch(() => undefined);
    return p;
  }

  analyze(sfen: string, opts: AnalyzeOptions, onInfo?: (lines: EngineLine[]) => void): Promise<AnalyzeResult> {
    return this.enqueue(async () => {
      const mpv = Math.max(1, opts.multipv ?? 1);
      if (mpv !== this.multipv) { this.mod.postMessage(`setoption name MultiPV value ${mpv}`); this.multipv = mpv; }
      const side = Position.fromSfen(sfen).side;
      const res = new Promise<AnalyzeResult>((resolve) => { this.job = { sideToMove: side, lines: new Map(), onInfo, resolve }; });
      this.mod.postMessage(`position sfen ${sfen}`);
      let go = 'go';
      if (opts.infinite) go += ' infinite';
      else if (opts.nodes) go += ` nodes ${opts.nodes}`;
      else if (opts.depth) go += ` depth ${opts.depth}`;
      else go += ` btime 0 wtime 0 byoyomi ${opts.movetime ?? 1000}`;
      this.mod.postMessage(go);
      return res;
    });
  }

  mate(sfen: string, ms: number): Promise<MateResult> {
    return this.enqueue(async () => {
      const side = Position.fromSfen(sfen).side;
      let mateResolve!: (r: MateResult) => void;
      const mres = new Promise<MateResult>((r) => (mateResolve = r));
      const done = new Promise<AnalyzeResult>((resolve) => { this.job = { sideToMove: side, lines: new Map(), resolve, mateResolve }; });
      this.mod.postMessage(`position sfen ${sfen}`);
      this.mod.postMessage(`go mate ${ms}`);
      await done;
      return mres;
    });
  }

  stop() { if (this.job) this.mod.postMessage('stop'); }
}

// ---- JS fallback -------------------------------------------------------------------------

class JsAnalysisEngine implements AnalysisEngine {
  readonly name = 'shogi.moe built-in engine';
  readonly strong = false;
  private eng = new JsEngine();
  private pendingResolve: ((r: AnalyzeResult) => void) | null = null;
  private lastLines: EngineLine[] = [];

  analyze(sfen: string, opts: AnalyzeOptions, onInfo?: (lines: EngineLine[]) => void): Promise<AnalyzeResult> {
    this.stop();
    this.lastLines = [];
    const timeMs = opts.infinite ? 60000 : opts.movetime ?? (opts.nodes ? Math.min(3000, opts.nodes / 50) : 1000);
    return new Promise((resolve) => {
      this.pendingResolve = resolve;
      this.eng.search(sfen, { timeMs, maxDepth: opts.depth }, (i) => {
        this.lastLines = [{ multipv: 1, depth: i.depth, scoreSente: i.scoreSente, mate: i.mate, nodes: i.nodes, nps: i.timeMs ? Math.round((i.nodes / i.timeMs) * 1000) : 0, pv: i.pv }];
        onInfo?.(this.lastLines);
      }).then((r) => {
        if (this.pendingResolve !== resolve) return;
        this.pendingResolve = null;
        resolve({ bestUsi: r.bestUsi, lines: this.lastLines });
      });
    });
  }

  async mate(): Promise<MateResult> { return { kind: 'unsupported' }; }

  stop() {
    this.eng.stop();
    if (this.pendingResolve) {
      const r = this.pendingResolve;
      this.pendingResolve = null;
      r({ bestUsi: this.lastLines[0]?.pv[0] ?? null, lines: this.lastLines });
    }
  }
}

// ---- singleton -------------------------------------------------------------------------------

let strongPromise: Promise<AnalysisEngine> | null = null;
export let engineStatus: 'idle' | 'loading' | 'wasm' | 'js' = 'idle';

/** The shared strong engine (YaneuraOu if the browser supports it, else the JS engine). */
export function getStrongEngine(): Promise<AnalysisEngine> {
  if (!strongPromise) {
    engineStatus = 'loading';
    strongPromise = (async () => {
      if (canRunWasmEngine()) {
        try {
          const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('engine load timeout')), 20000));
          const e = await Promise.race([YaneuraOuEngine.create(), timeout]);
          engineStatus = 'wasm';
          return e;
        } catch (err) {
          console.warn('YaneuraOu unavailable, falling back to JS engine:', err);
        }
      }
      engineStatus = 'js';
      return new JsAnalysisEngine();
    })();
  }
  return strongPromise;
}

/** A private JS engine instance (for lightweight background tasks that shouldn't block the shared engine). */
export const createJsAnalysisEngine = (): AnalysisEngine => new JsAnalysisEngine();
