// Racket-ball impact. The racket is a heavy plane with normal n (unit) moving with velocity V at the contact point.
//   normal:      restitution e(vn); blade + sponge
//   tangential:  the rubber grips the ball: impulse needed to stop the slip, times (1 + et) (elastic top sheet), capped by mu * Jn
// Rubber type is what makes a chopper's long pips "return" your own topspin as backspin - no special case anywhere else.
import { BALL } from '../config.js';
import { dot, sub, mul, add, cross, len, unit, rotAxis, clamp } from './vec.js';

export const RUBBER = Object.freeze({
  inverted: { name: '反胶', mu: 1.1, et: 0.45, e: 0.86, e1: 0.007 },
  // the usual pair of a match racket: tacky rubber on hard sponge for the forehand (more spin, keeps its pace when hit hard, little help on a passive stroke), springy rubber on softer sponge for the backhand (more pace from a short swing). The figures are chosen for the game, not measured.
  tacky: { name: '粘性反胶', mu: 1.3, et: 0.52, e: 0.87, e1: 0.004 },
  tensor: { name: '涩性反胶', mu: 1.0, et: 0.40, e: 0.90, e1: 0.007 },
  short: { name: '正胶（短颗粒）', mu: 0.55, et: 0.10, e: 0.88, e1: 0.007 },
  long: { name: '长胶', mu: 0.16, et: 0.0, e: 0.78, e1: 0.008 },
});
const K = BALL.inertia, R = BALL.radius, KK = K / (1 + K);
const restitution = (rb, vn) => Math.max(0.6, rb.e - rb.e1 * vn);

/** Forward impact. ball {v, w}; returns {v, w, vn} or null when the racket does not reach the ball. */
export function impact(ball, n, V, rb = RUBBER.inverted) {
  const rel = sub(ball.v, V); let N = n;
  if (dot(rel, N) > 0) N = mul(n, -1);                      // the ball meets whichever face is turned to it
  const vn = -dot(rel, N); if (vn < 0.05) return null;
  const jn = (1 + restitution(rb, vn)) * vn;
  const rc = mul(N, -R), u = add(add(rel, mul(N, vn)), cross(ball.w, rc)), um = len(u);
  let J = mul(N, jn);
  if (um > 1e-6) { const jt = Math.min(rb.mu * jn, um * KK * (1 + rb.et)); J = add(J, mul(u, -jt / um)); }
  return { v: add(ball.v, J), w: add(ball.w, mul(cross(rc, J), 1 / (K * R * R))), vn };
}

/**
 * Inverse impact: which racket face / velocity turns ball {v, w} into {vOut, wOut}?
 * J = vOut - v (per unit mass) is given. Spin change needs n x J = -K R dw, so the face is J tilted about the spin-change axis by asin(K R |dw| / |J|).
 * The spin component along J cannot be produced. Returns {n, V, grip (0..1 of the friction limit), clipped}.
 */
export function inverseImpact(ball, vOut, wOut, rb = RUBBER.inverted) {
  const J = sub(vOut, ball.v), jm = len(J), ju = mul(J, 1 / (jm || 1));
  let dw = sub(wOut, ball.w); dw = sub(dw, mul(ju, dot(dw, ju)));
  const maxSin = Math.sin(Math.atan(rb.mu)) * 0.98; let dm = len(dw), sin = K * R * dm / (jm || 1), clipped = false;
  if (sin > maxSin) { sin = maxSin; clipped = true; }
  const n = dm > 1e-6 ? unit(rotAxis(ju, mul(dw, 1 / dm), Math.asin(sin))) : ju;      // n x J = -K R dw
  const jn = dot(J, n), Jt = sub(J, mul(n, jn));
  let vn = jn / 1.8; for (let i = 0; i < 4; i++) vn = jn / (1 + restitution(rb, vn));
  const rc = mul(n, -R), vt = sub(ball.v, mul(n, dot(ball.v, n)));
  // Jt = -KK (1 + et) u ,  u = vt - Vt + w x rc
  const u = mul(Jt, -1 / (KK * (1 + rb.et)));
  const wr = cross(ball.w, rc), Vt = sub(add(vt, sub(wr, mul(n, dot(wr, n)))), u);
  return { n, V: add(mul(n, dot(ball.v, n) + vn), Vt), grip: clamp(sin / maxSin, 0, 1), clipped };
}
