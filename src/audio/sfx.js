// Synthesised sounds (no files). Unlocked by the first click / key.
let ac = null;
export function unlock() { try { ac = ac || new AudioContext(); if (ac.state !== 'running') ac.resume(); } catch (e) { /* */ } }
function hit(f, v, d, f2 = f * 0.7, type = 'triangle') { if (!ac || ac.state !== 'running') return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(Math.min(0.6, v), t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02); }
export const sfx = {
  table: (v = 5) => { hit(1550, 0.10 + v * 0.03, 0.045, 1200); hit(420, 0.05 + v * 0.01, 0.06, 300, 'sine'); },
  racket: (v = 8) => { hit(900 + v * 14, 0.12 + v * 0.02, 0.05, 520); hit(240, 0.08 + v * 0.008, 0.07, 150, 'sine'); },
  edge: () => { hit(3100, 0.24, 0.035, 2300); hit(820, 0.12, 0.05, 520, 'square'); },
  brush: () => hit(2600, 0.05, 0.07, 1300, 'sawtooth'),
  net: () => hit(170, 0.2, 0.1, 90, 'square'), floor: () => hit(300, 0.12, 0.06, 180, 'sine'),
  won: () => { hit(660, 0.14, 0.12, 660); setTimeout(() => hit(990, 0.14, 0.2, 990), 90); }, lost: () => hit(260, 0.12, 0.25, 180, 'sine'),
};
