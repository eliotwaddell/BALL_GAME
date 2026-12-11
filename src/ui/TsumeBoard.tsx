import { useEffect, useMemo, useState } from 'react';
import { Board } from './Board';
import { Position, Move } from '../shogi/position';
import { TsumeSolver } from '../shogi/tsume';
import { playClack } from '../sound';

/** Plays one tsume: user attacks (Sente), the solver defends with the longest resistance. */
export function TsumeBoard({ sfen, mateIn, onSolved, onFailed, disabled }: {
  sfen: string; mateIn: number; onSolved: () => void; onFailed: () => void; disabled?: boolean;
}) {
  const [cur, setCur] = useState(sfen);
  const [last, setLast] = useState<Move | null>(null);
  const [left, setLeft] = useState(mateIn);
  const [busy, setBusy] = useState(false);
  const solver = useMemo(() => new TsumeSolver(), [sfen]);
  useEffect(() => { setCur(sfen); setLast(null); setLeft(mateIn); setBusy(false); }, [sfen, mateIn]);

  const onMove = (m: Move) => {
    const pos = Position.fromSfen(cur);
    let ok = false;
    try { ok = solver.winningMoves(pos, left).includes(m); } catch { ok = false; }
    pos.makeMove(m);
    setCur(pos.toSfen());
    setLast(m);
    if (!ok) { playClack('bad'); setBusy(true); setTimeout(onFailed, 350); return; }
    if (pos.isCheckmate()) { playClack('good'); setBusy(true); setTimeout(onSolved, 300); return; }
    playClack('check');
    setBusy(true);
    setTimeout(() => {
      const reply = solver.bestDefense(pos, left - 1);
      if (reply !== null) pos.makeMove(reply);
      setCur(pos.toSfen());
      setLast(reply);
      setLeft(left - 1);
      setBusy(false);
      playClack('move');
    }, 300);
  };
  return <Board sfen={cur} lastMove={last} movable={busy || disabled ? 'none' : 0} onMove={onMove} />;
}
