// Which moment of which real stroke a player is in, as joint positions in the player's frame [racket side, up, forward]. The strokes come from recordings of matches (clips.js);
// the simulation only says when and where the ball is met.
import { CLIPS, JOINTS } from './clips.js';
import { strokeGoal } from './stroke.js';

const N = JOINTS.length * 3, FPS = 30, MID = 18, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export const J = Object.fromEntries(JOINTS.map((n, i) => [n, i * 3]));
const data = {}; for (const [k, v] of Object.entries(CLIPS)) { const b = atob(v), u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i); data[k] = Float32Array.from(new Int16Array(u8.buffer), (x) => x / 2000); }
/** Clip k at u seconds from the contact, smooth between the pictures. */
export function sample(k, u, out = new Float32Array(N)) {
  const D = data[k], n = D.length / N; if (n < 2) { out.set(D.subarray(0, N)); return out; } const x = clamp(u * FPS + MID, 0, n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i, a = Math.max(0, i - 1) * N, b = i * N, c = (i + 1) * N, d = Math.min(n - 1, i + 2) * N, f2 = f * f, f3 = f2 * f;
  for (let j = 0; j < N; j++) out[j] = 0.5 * (2 * D[b + j] + (D[c + j] - D[a + j]) * f + (2 * D[a + j] - 5 * D[b + j] + 4 * D[c + j] - D[d + j]) * f2 + (3 * D[b + j] - D[a + j] - 3 * D[c + j] + D[d + j]) * f3); return out;
}
const TYPE = { loop: 'loop', drive: 'drive', smash: 'smash', push: 'push', chop: 'chop', block: 'drive', short: 'push', lob: 'loop', power: 'smash', sideloop: 'loop', serve: 'drive', flat: 'drive' };
export const clipOf = (side, kind) => { const k = `${side}_${TYPE[kind] || 'drive'}`; return data[k] ? k : side === 'bh' ? 'bh_loop' : 'fh_loop'; };
const mix = (a, b, t) => { for (let i = 0; i < N; i++) a[i] += (b[i] - a[i]) * t; return a; }, T0 = -0.60, T1 = 0.63;

/** One per figure: remembers where the body was, so that a new stroke grows out of the old one. */
export class Motion {
  constructor() { this.P = null; this.from = null; this.f = 0; this.key = ''; this.t = 0; }
  /** -> { P: joints, clip, u, c: contact, z: way the forehand side looks at the contact, both in the body frame, hit: 0..1 how much the contact counts, goal: serve } */
  update(sim, i, dt) {
    const p = sim.P[i], r = sim.right(i), f = i ? 1 : -1, local = (q) => [(q[0] - p.x) * r, q[1], (q[2] - p.z) * f], dir = (n) => [n[0] * r, n[1], n[2] * f], st = p.stroke, id = p.idea, now = sim.time; this.t += dt; let clip = 'ready', u = 0, c = null, z = null, key = 'ready', goal = null, hit = 0, P, raw = null;
    const set = (t, side, kind, at, n) => { clip = clipOf(side, kind); u = now - t; c = local(at); const d = dir(n); z = side === 'fh' ? d : d.map((x) => -x); key = `${side}${Math.round(t * 5)}`; };
    if (sim.phase === 'serve' && sim.server === i && sim.ball) { goal = strokeGoal(sim, i); key = 'serve'; const t = sim.tossClock ?? -1, w = t < 0 ? 0 : smooth(t / 0.45); P = mix(sample('ready', 0), sample('fh_loop', -0.20), 0.30 + 0.35 * w); hit = t < 0 ? 0.5 : Math.min(1, 0.5 + t * 1.5); }
    else if (id && id.r && now - id.c.t > T0 && now - id.c.t < 0.2) set(id.c.t, id.side, id.kind, id.c.p, id.r.inv.n); else if (st && now - st.t < T1 && st.kind !== 'miss') set(st.t, st.side, st.kind, st.p, st.n);
    if (!P) { P = sample(clip, u); raw = P.slice(); if (clip !== 'ready') { const e = Math.max(smooth((T0 + 0.16 - u) / 0.16), smooth((u - 0.40) / 0.23)); if (e > 0) mix(P, sample('ready', 0), e); hit = smooth(1 - Math.abs(u) / (u < 0 ? 0.42 : 0.36)); } }
    // on the toes between the strokes
    const calm = clip === 'ready' ? 1 : 0; this.calm = (this.calm ?? 1) + (calm - (this.calm ?? 1)) * (1 - Math.exp(-dt * 6)); const b = 0.014 * this.calm * Math.sin(this.t * 7.5); for (const n of ['pel', 'neck', 'top', 'sR', 'eR', 'wR', 'sL', 'eL', 'wL', 'hR', 'hL']) P[J[n] + 1] += b;
    const same = key === this.key || (key !== 'ready' && this.key !== 'ready' && key.slice(0, 2) === this.key.slice(0, 2) && Math.abs(+key.slice(2) - +this.key.slice(2)) <= 1); if (!same && this.P) { this.from = this.P.slice(); this.f = 1; } this.key = key;
    if (this.f > 0) { this.f = Math.max(0, this.f - dt / 0.24); mix(P, this.from, smooth(this.f)); } this.P = P; return { P, raw, clip, u, c, z, hit, goal, side: key.slice(0, 2) };
  }
}
