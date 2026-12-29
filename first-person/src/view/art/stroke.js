// How the opponent moves through a stroke, as a coach would draw it: ready - backswing - contact - follow-through - ready.
// Positions are in the body frame [to the racket side, up, forward] in metres; only the contact is given by the simulation, in world space.
// Palm direction: `yaw` 0 = palm to the front (forehand), 90 deg = palm to the free side (handshake), 180 deg = back of the hand to the front (backhand).
import { TOSS } from '../../game/sim.js';
import { clamp, lerp } from '../../physics/vec.js';

const D = Math.PI / 180;
export const READY = { p: [0.16, 1.0, 0.44], yaw: 112 * D, pit: -4 * D, turn: 0, elbow: 0.45 };
//            backswing [x, y, z] turn yaw+   follow-through [x, y, z] turn yaw+
const STROKES = {
  fh: {
    loop: [[0.62, 0.70, -0.04], 0.85, -30, [0.02, 1.46, 0.46], -0.45, 50], drive: [[0.60, 0.90, 0.00], 0.70, -28, [0.05, 1.30, 0.54], -0.38, 45], smash: [[0.66, 1.26, 0.04], 0.80, -28, [-0.02, 1.00, 0.60], -0.50, 45],
    push: [[0.44, 1.10, 0.20], 0.30, -10, [0.36, 0.95, 0.62], 0.05, 12], chop: [[0.50, 1.36, 0.08], 0.60, -18, [0.34, 0.80, 0.58], 0.05, 12],
  },
  bh: {
    loop: [[-0.02, 0.78, 0.34], -0.38, 6, [0.42, 1.36, 0.56], 0.18, -48], drive: [[0.00, 0.92, 0.34], -0.28, 4, [0.36, 1.20, 0.62], 0.12, -40], smash: [[-0.02, 1.16, 0.32], -0.35, 4, [0.36, 1.04, 0.64], 0.15, -42],
    push: [[0.00, 1.08, 0.32], -0.12, 0, [0.12, 0.96, 0.62], 0.02, -10], chop: [[-0.08, 1.28, 0.28], -0.45, 0, [0.26, 0.82, 0.58], 0.05, -14],
  },
};
const kindOf = (k) => (STROKES.fh[k] ? k : k === 'lob' ? 'loop' : k === 'power' ? 'smash' : k === 'short' || k === 'block' ? 'push' : k === 'sideloop' ? 'loop' : 'drive');
const TB = 0.27, TF = 0.15, TR = 0.52;                                      // seconds before contact / after contact / back in the ready position
const herm = (a, b, va, vb, T, u) => { const s = clamp(u / T, 0, 1), s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * a + (s3 - 2 * s2 + s) * T * va + (3 * s2 - 2 * s3) * b + (s3 - s2) * T * vb; };
/** One value through the five key moments; at the contact it moves on without a stop. */
export function through(u, r, b, c, f) {
  const lim = 2.6 * Math.min(Math.abs(c - b) / TB, Math.abs(f - c) / TF), m = (f - b) / (TB + TF), v = (c - b) * (f - c) > 0 ? clamp(m * 1.2, -lim, lim) : 0;
  if (u < -TB) return herm(r, b, 0, 0, 0.34, u + TB + 0.34); if (u < 0) return herm(b, c, 0, v, TB, u + TB); if (u < TF) return herm(c, f, v, 0, TF, u); return herm(f, r, 0, 0, TR - TF, u - TF);
}
/** The racket and body goal at u seconds after contact. c: contact in the body frame, n: racket face normal at contact in the body frame. */
export function strokeAt(u, side, kind, c, n) {
  const K = STROKES[side][kindOf(kind)], fh = side === 'fh', z = fh ? n : n.map((x) => -x), y0 = Math.atan2(-z[0], z[2]), yc = fh ? clamp(y0, -40 * D, 40 * D) : clamp(y0 < 0 ? y0 + 2 * Math.PI : y0, 135 * D, 215 * D), pc = Math.asin(clamp(z[1], -0.75, 0.75)), g = (r, b, k, f) => through(u, r, b, k, f);
  const ec = fh ? 0.30 : 0.95, lift = clamp(c[1] - 1.0, -0.25, 0.3) * 0.6;
  return {
    p: [0, 1, 2].map((i) => g(READY.p[i], K[0][i] + (i === 1 ? lift : 0), c[i], K[3][i] + (i === 1 ? lift : 0))), yaw: g(READY.yaw, yc + K[2] * D, yc, yc + K[5] * D), pit: g(READY.pit, pc * 0.6, pc, pc * 0.8),
    turn: g(0, K[1], lerp(K[1], K[4], 0.62), K[4]), elbow: g(READY.elbow, ec, ec, fh ? 0.55 : 0.8), back: g(0, fh ? 0.02 : 0.12, fh ? 0.02 : 0.12, 0), side,
  };
}
/** Goal for player i of the simulation at this moment. */
export function strokeGoal(sim, i) {
  const p = sim.P[i], r = sim.right(i), f = i ? 1 : -1, local = (q) => [(q[0] - p.x) * r, q[1], (q[2] - p.z) * f], dir = (n) => [n[0] * r, n[1], n[2] * f], st = p.stroke, id = p.idea;
  if (sim.phase === 'serve' && sim.server === i && sim.ball) {                 // side-on, ball on the free palm, racket behind; the arm draws back while the ball is up
    const b = local(sim.serveSpot(i)), t = sim.tossClock ?? -1, back = t > 0 ? Math.sin(clamp(t / TOSS.T, 0, 1) * Math.PI) : 0;
    const h = clamp((t - TOSS.T + 0.18) / 0.18, 0, 1) ** 2, q = [b[0] + 0.10 + 0.14 * back, b[1] + 0.02 + 0.12 * back, b[2] - 0.14 - 0.16 * back];
    return { p: [lerp(q[0], b[0], h), lerp(q[1], b[1] + TOSS.hit, h), lerp(q[2], b[2], h)], yaw: 8 * D, pit: 20 * D, turn: lerp(0.75 + 0.15 * back, 0.4, h), elbow: 0.45, back: 0.26, side: 'fh', serve: true, palm: t > 0.10 ? null : [sim.ball.p[0], sim.ball.p[1] - 0.045, sim.ball.p[2]], key: 'serve' };
  }
  if (id && id.r) { const g = strokeAt(sim.time - id.c.t, id.side, id.kind, local(id.c.p), dir(id.r.inv.n)); return { ...g, key: id }; }
  if (st && sim.time - st.t < TR) return { ...strokeAt(sim.time - st.t, st.side, st.kind === 'serve' ? 'drive' : st.kind, local(st.p), dir(st.n)), key: st, from: st, soft: st.kind === 'miss' };
  return { ...READY, back: 0, side: 'bh', key: 'ready' };
}
