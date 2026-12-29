// Synthetic phone: a hand moving a racket along key poses (minimum jerk), sampled as devicemotion would report it. Used by the tests and by controller.html?sim=1.
import { add, mul, sub, cross, unit, qrot, qmul, qconj, qnorm, clamp } from '../physics/vec.js';

const D = Math.PI / 180, ez = (u) => { u = clamp(u, 0, 1); return u * u * u * (10 - 15 * u + 6 * u * u); };
/** Orientation from racket-head heading (deg, + = right, 0 = to the table), head elevation, and the face elevation of the side that looks to the table. */
function pose(headYaw, headEl, faceEl, flip) {
  const y = unit([Math.sin(headYaw * D) * Math.cos(headEl * D), Math.sin(headEl * D), -Math.cos(headYaw * D) * Math.cos(headEl * D)]);
  let f = [0, Math.sin(faceEl * D), -Math.cos(faceEl * D)]; f = unit(sub(f, mul(y, f[0] * y[0] + f[1] * y[1] + f[2] * y[2])));   // face normal, made perpendicular to the head axis
  const z = mul(f, flip), x = cross(y, z), m = [x, y, z];                                                                    // columns
  const [a, b, c] = [m[0][0], m[1][1], m[2][2]], tr = a + b + c; let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m[1][2] - m[2][1]) / s, (m[2][0] - m[0][2]) / s, (m[0][1] - m[1][0]) / s, s / 4]; }
  else if (a > b && a > c) { const s = Math.sqrt(1 + a - b - c) * 2; q = [s / 4, (m[1][0] + m[0][1]) / s, (m[2][0] + m[0][2]) / s, (m[1][2] - m[2][1]) / s]; }
  else if (b > c) { const s = Math.sqrt(1 + b - a - c) * 2; q = [(m[1][0] + m[0][1]) / s, s / 4, (m[2][1] + m[1][2]) / s, (m[2][0] - m[0][2]) / s]; }
  else { const s = Math.sqrt(1 + c - a - b) * 2; q = [(m[2][0] + m[0][2]) / s, (m[2][1] + m[1][2]) / s, s / 4, (m[0][1] - m[1][0]) / s]; }
  return qnorm(q);
}
const slerp = (a, b, u) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; if (d < 0) { b = b.map((v) => -v); d = -d; } if (d > 0.9995) return qnorm(a.map((v, i) => v + (b[i] - v) * u)); const t = Math.acos(d), s = Math.sin(t); return a.map((v, i) => (v * Math.sin((1 - u) * t) + b[i] * Math.sin(u * t)) / s); };
// key poses per stroke: [time s, head yaw, head elevation, face elevation, hand x, y, z]; contact ~ the middle of the forward leg
const K = {
  ready: [[0, 0, 20, 0], [0.3, 16, 20, 0], [0.5, 30, 20, 0], [0.8, 40, 20, 0]],                 // from "pointing at the screen" (recentring) to the ready position
  lift: [[0, 40, 20, 0], [0.10, 40, 18, 0, 0, -0.03, 0], [0.34, 38, 34, 0, 0, 0.26, -0.02], [0.8, 40, 20, 0]],                 // serve toss
  fhDrive: [[0, 40, 20, 0], [0.26, 118, 8, -12, 0.30, -0.10, 0.22], [0.44, 22, 38, -20, -0.02, 0.18, -0.24], [0.85, 40, 20, 0]],
  fhLoop: [[0, 40, 20, 0], [0.30, 122, -22, -18, 0.28, -0.32, 0.22], [0.47, 25, 62, -26, -0.02, 0.36, -0.14], [0.95, 40, 20, 0]],
  bhDrive: [[0, 40, 20, 0], [0.26, -100, 5, -12, -0.10, -0.06, 0.12], [0.42, -20, 35, -18, 0.08, 0.14, -0.26], [0.85, 40, 20, 0]],
  fhWide: [[0, 5, 15, 0], [0.24, 105, 10, -10, 0.42, -0.06, 0.05], [0.42, -5, 34, -18, -0.05, 0.16, -0.24], [0.85, 5, 15, 0]],             // take-back straight to the side, as measured on a real phone
  bhWide: [[0, 5, 15, 0], [0.26, -75, 8, -8, -0.25, -0.05, 0.05], [0.44, 75, 20, -14, 0.38, 0.08, -0.06], [0.90, 5, 15, 0]],            // a backhand that sweeps far to the side
  push: [[0, 40, 20, 0], [0.26, 75, 40, 34, 0.12, 0.18, 0.10], [0.46, 60, 2, 42, 0.05, -0.08, -0.26], [0.9, 40, 20, 0]],
};
export const STROKES = Object.keys(K).filter((k) => k !== 'ready' && k !== 'lift' && k !== 'fhWide' && k !== 'bhWide');
export class PhoneSim {
  constructor({ hz = 60, seed = 1, noise = 1, bias = 0.6, flip = 1, order = 'xyz' } = {}) { this.order = order; this.dt = 1000 / hz; this.t = 0; this.next = 0; this.cur = null; this.flip = flip; this.s = seed; this.noise = noise; this.b = [bias, -bias * 0.7, bias * 0.5]; this.last = null; }
  rnd() { this.s = (this.s * 16807) % 2147483647; return this.s / 2147483647 - 0.5; }
  swing(name, { speed = 1, yaw = 0, scale = 1 } = {}) { this.cur = { k: K[name] || K.fhDrive, t0: this.t, speed, yaw, scale, name }; }
  get busy() { return !!this.cur && this.t < this.cur.t0 + this.cur.k[3][0] * 1000 / this.cur.speed; }
  at(t) {                                                    // {q, p} of the hand at time t (ms)
    const c = this.cur, k = c ? c.k : K.ready, T = c ? (t - c.t0) / 1000 * c.speed : 0, g = (r) => ({ q: pose(r[1] + (c ? c.yaw : 0), r[2], r[3], this.flip), p: mul([r[4] || 0, r[5] || 0, r[6] || 0], c ? c.scale : 1) });
    let i = 0; while (i < k.length - 2 && T > k[i + 1][0]) i++; const a = g(k[i]), b = g(k[i + 1]), u = ez((T - k[i][0]) / (k[i + 1][0] - k[i][0]));
    return { q: slerp(a.q, b.q, u), p: add(a.p, mul(sub(b.p, a.p), u)) };
  }
  /** Advance by ms; returns the devicemotion-like samples of that span. */
  advance(ms) {
    const out = [], end = this.t + ms;
    while (this.next <= end) {
      const t = this.next, h = 4, A = this.at(t - h), B = this.at(t), C = this.at(t + h); this.next += this.dt; this.t = t;
      const dq = qmul(qconj(A.q), C.q), sg = dq[3] < 0 ? -1 : 1, w = [0, 1, 2].map((i) => sg * dq[i] * 2 / (2 * h / 1000)), acc = [0, 1, 2].map((i) => (A.p[i] - 2 * B.p[i] + C.p[i]) / (h / 1000) ** 2);
      const aD = qrot(qconj(B.q), add(acc, [0, 9.81, 0])), z = (s) => this.rnd() * s * this.noise, r = w.map((v, i) => v / D + this.b[i] + z(3));
      this.truth = { q: B.q, n: qrot(B.q, [0, 0, 1]), axis: qrot(B.q, [0, 1, 0]), v: mul(sub(C.p, A.p), 1000 / (2 * h)), w: qrot(B.q, w), t };
      out.push({ t, accG: { x: aD[0] + z(0.25), y: aD[1] + z(0.25), z: aD[2] + z(0.25) }, rot: this.order === 'xyz' ? { alpha: r[0], beta: r[1], gamma: r[2] } : { beta: r[0], gamma: r[1], alpha: r[2] }, truth: this.truth });
    }
    this.t = end; return out;
  }
}
