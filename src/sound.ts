import { settings } from './store';

let ctx: AudioContext | null = null;

/** Synthesised wooden "clack" so we ship no audio assets. */
export function playClack(kind: 'move' | 'capture' | 'check' | 'good' | 'bad' = 'move') {
  const st = settings.get();
  if (st.haptics && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try { navigator.vibrate(kind === 'capture' ? 22 : kind === 'check' ? [12, 40, 12] : kind === 'bad' ? [30, 50, 30] : 10); } catch { /* ignore */ }
  }
  if (!st.sound) return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime;
    if (kind === 'good' || kind === 'bad') {
      const notes = kind === 'good' ? [660, 880, 1320] : [300, 220];
      notes.forEach((f, i) => {
        const o = ctx!.createOscillator(), g = ctx!.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + i * 0.08);
        g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.08 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.08 + 0.18);
        o.connect(g).connect(ctx!.destination);
        o.start(t + i * 0.08);
        o.stop(t + i * 0.08 + 0.2);
      });
      return;
    }
    const len = 0.09;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 6);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = kind === 'capture' ? 900 : kind === 'check' ? 1500 : 1200;
    filt.Q.value = 4;
    const g = ctx.createGain();
    g.gain.value = kind === 'capture' ? 1.6 : 1.1;
    src.connect(filt).connect(g).connect(ctx.destination);
    src.start(t);
  } catch { /* audio unavailable */ }
}
