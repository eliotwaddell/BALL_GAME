/// <reference lib="webworker" />
import { Position } from '../shogi/position';
import { Searcher, type SearchOptions } from './search';
import { TsumeSolver } from '../shogi/tsume';
import { moveToUsi } from '../shogi/notation';
import { solveTsume } from '../shogi/dfpn';

export type EngineRequest =
  | { id: number; cmd: 'search'; sfen: string; moves?: string[]; opts: Omit<SearchOptions, 'onInfo'>; streamInfo?: boolean }
  | { id: number; cmd: 'tsume'; sfen: string; maxN: number }
  | { id: number; cmd: 'dfpn'; sfen: string; maxNodes: number };

const searcher = new Searcher();

self.onmessage = (e: MessageEvent<EngineRequest>) => {
  const req = e.data;
  if (req.cmd === 'search') {
    const pos = Position.fromSfen(req.sfen);
    const res = searcher.search(pos, {
      ...req.opts,
      onInfo: req.streamInfo ? (info) => postMessage({ id: req.id, type: 'info', info }) : undefined,
    });
    postMessage({ id: req.id, type: 'done', result: res });
  } else if (req.cmd === 'tsume') {
    const pos = Position.fromSfen(req.sfen);
    const solver = new TsumeSolver();
    solver.limit = 3_000_000;
    let len = 0, moves: string[] = [];
    try {
      len = solver.solveLength(pos, req.maxN);
      if (len) moves = solver.winningMoves(pos, len).map(moveToUsi);
    } catch { /* limit */ }
    postMessage({ id: req.id, type: 'done', result: { len, moves } });
  } else if (req.cmd === 'dfpn') {
    const r = solveTsume(Position.fromSfen(req.sfen), req.maxNodes);
    postMessage({ id: req.id, type: 'done', result: { status: r.status, line: r.line.map(moveToUsi), nodes: r.nodes } });
  }
};
