import type { SearchInfo, SearchOptions, SearchResult } from './search';
import type { EngineRequest } from './worker';

type Pending = { resolve: (v: any) => void; onInfo?: (i: SearchInfo) => void };

/**
 * Wraps the search worker. Each Engine instance owns one worker; `stop()` terminates it
 * (search is synchronous inside the worker) and lazily spawns a fresh one.
 */
export class Engine {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();

  private get w(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => {
        const { id, type } = e.data;
        const p = this.pending.get(id);
        if (!p) return;
        if (type === 'info') p.onInfo?.(e.data.info);
        else { this.pending.delete(id); p.resolve(e.data.result); }
      };
    }
    return this.worker;
  }

  search(sfen: string, opts: Omit<SearchOptions, 'onInfo'>, onInfo?: (i: SearchInfo) => void): Promise<SearchResult> {
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, { resolve, onInfo });
      const req: EngineRequest = { id, cmd: 'search', sfen, opts, streamInfo: !!onInfo };
      this.w.postMessage(req);
    });
  }

  tsume(sfen: string, maxN: number): Promise<{ len: number; moves: string[] }> {
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, { resolve });
      const req: EngineRequest = { id, cmd: 'tsume', sfen, maxN };
      this.w.postMessage(req);
    });
  }

  /** Proof-number tsume search (df-pn). */
  dfpn(sfen: string, maxNodes = 400_000): Promise<{ status: 'mate' | 'nomate' | 'unknown'; line: string[]; nodes: number }> {
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, { resolve });
      const req: EngineRequest = { id, cmd: 'dfpn', sfen, maxNodes };
      this.w.postMessage(req);
    });
  }

  /** Abort everything in flight. Pending promises never resolve. */
  stop() {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
  }
}
