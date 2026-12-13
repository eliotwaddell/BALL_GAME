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
    const pack = st.soundPack ?? 'clack';
    const len = pack === 'soft' ? 0.14 : pack === 'pachi' ? 0.07 : 0.09;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
    const data = buf.getChannelData(0);
    const decay = pack === 'soft' ? 3 : pack === 'pachi' ? 9 : 6;
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, decay);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    if (pack === 'soft') {
      // a gentle felt-tip tap
      filt.type = 'lowpass';
      filt.frequency.value = kind === 'capture' ? 700 : 520;
      g.gain.value = kind === 'capture' ? 0.9 : 0.6;
    } else if (pack === 'pachi') {
      // the sharp "pachi!" of a koma slapped onto a thick kaya board: bright snap + a wooden body thump
      filt.type = 'bandpass';
      filt.frequency.value = kind === 'capture' ? 2200 : kind === 'check' ? 3000 : 2600;
      filt.Q.value = 2.5;
      g.gain.value = kind === 'capture' ? 2.4 : 1.8;
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(kind === 'capture' ? 150 : 190, t);
      o.frequency.exponentialRampToValueAtTime(90, t + 0.12);
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(kind === 'capture' ? 0.55 : 0.4, t + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(og).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.16);
    } else {
      filt.type = 'bandpass';
      filt.frequency.value = kind === 'capture' ? 900 : kind === 'check' ? 1500 : 1200;
      filt.Q.value = 4;
      g.gain.value = kind === 'capture' ? 1.6 : 1.1;
    }
    src.connect(filt).connect(g).connect(ctx.destination);
    src.start(t);
  } catch { /* audio unavailable */ }
}
