// Synthesised sounds (no files). Unlocked by the first click / key.
let ac = null;
export function unlock() { try { ac = ac || new AudioContext(); if (ac.state !== 'running') ac.resume(); } catch (e) { /* */ } }
function hit(f, v, d, f2 = f * 0.7, type = 'triangle') { if (!ac || ac.state !== 'running') return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(Math.min(0.6, v), t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02); }
/** The hall: a murmur that is always there, swells while a rally gets longer, and bursts out after the point. All made from noise. */
let hall = null;
function crowd() {
  if (hall || !ac || ac.state !== 'running') return hall; const n = ac.sampleRate * 3, buf = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a += (w - a) * 0.09; b += (a - b) * 0.25; d[i] = (a - b * 0.7) * 3.2 * Math.min(1, i / 4000, (n - i) / 4000); } }
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; const lo = ac.createBiquadFilter(); lo.type = 'bandpass'; lo.frequency.value = 620; lo.Q.value = 0.5; const hi = ac.createBiquadFilter(); hi.type = 'bandpass'; hi.frequency.value = 1900; hi.Q.value = 0.6; const g1 = ac.createGain(), g2 = ac.createGain(); g1.gain.value = 0.0001; g2.gain.value = 0.0001; src.connect(lo).connect(g1).connect(ac.destination); src.connect(hi).connect(g2).connect(ac.destination); src.start(); hall = { g1, g2 }; return hall;
}
const to = (p, v, t) => { const n = ac.currentTime; p.cancelScheduledValues(n); p.setTargetAtTime(Math.max(0.0001, v), n, t); };
export const sfx = {
  /** level 0..1: how tense the hall is */
  hall: (level) => { const h = crowd(); if (h) { to(h.g1.gain, 0.035 + 0.05 * level, 0.6); to(h.g2.gain, 0.004 + 0.02 * level, 0.6); } },
  hush: () => { if (hall) { to(hall.g1.gain, 0, 0.2); to(hall.g2.gain, 0, 0.2); } },
  cheer: (k) => { const h = crowd(); if (!h) return; to(h.g1.gain, 0.10 + 0.16 * k, 0.07); to(h.g2.gain, 0.05 + 0.13 * k, 0.09); const c = Math.round(10 + 26 * k); for (let i = 0; i < c; i++) setTimeout(() => hit(900 + Math.random() * 1400, 0.012 + 0.02 * k, 0.03, 700, 'square'), 120 + Math.random() * (900 + 900 * k)); setTimeout(() => { if (hall) { to(h.g1.gain, 0.04, 0.9); to(h.g2.gain, 0.005, 0.7); } }, 700 + 900 * k); },
  squeak: () => hit(1500 + Math.random() * 500, 0.035, 0.07, 2300, 'sine'),
  table: (v = 5) => { hit(1550, 0.10 + v * 0.03, 0.045, 1200); hit(420, 0.05 + v * 0.01, 0.06, 300, 'sine'); },
  racket: (v = 8) => { hit(900 + v * 14, 0.12 + v * 0.02, 0.05, 520); hit(240, 0.08 + v * 0.008, 0.07, 150, 'sine'); },
  edge: () => { hit(3100, 0.24, 0.035, 2300); hit(820, 0.12, 0.05, 520, 'square'); },
  brush: () => hit(2600, 0.05, 0.07, 1300, 'sawtooth'),
  net: () => hit(170, 0.2, 0.1, 90, 'square'), floor: () => hit(300, 0.12, 0.06, 180, 'sine'),
  won: () => { hit(660, 0.14, 0.12, 660); setTimeout(() => hit(990, 0.14, 0.2, 990), 90); }, lost: () => hit(260, 0.12, 0.25, 180, 'sine'),
};
