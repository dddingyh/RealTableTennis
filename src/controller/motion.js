// Phone motion -> racket motion. DOM-free.
//   Fusion: gyro integration, gravity keeps the tilt honest (face angle has no drift); the heading has no reference (browsers give no usable compass)
//           and drifts slowly -> recentre() + slow adaptation here and in the game.
//   World frame: y up, forward (toward the screen / table) = -z, x = right. Device: x right, y = top of the phone = racket head, z = out of the screen = racket face.
//   Racket velocity: a short leaky integral of the acceleration (moves of the whole arm) blended with omega x lever (wrist / forearm).
//   Swing: judged on the racket SPEED toward the table, not on rotation alone. A backswing moves away from the table, so it is not a swing.
import { add, mul, cross, dot, len, unit, clamp, qmul, qrot, qnorm, qexp, qFromTo } from '../physics/vec.js';

// rotationRate: browsers report alpha / beta / gamma about the device's x / y / z axes (measured in Chromium with emulated sensors; NOT the z / x / y order of
// the deviceorientation angles). As a safety net the order is checked on every phone: gravity seen by the accelerometer must turn the way the gyro says.
export const ORDERS = { xyz: (r) => [r.alpha, r.beta, r.gamma], zxy: (r) => [r.beta, r.gamma, r.alpha] };
export function createAxisCheck(order = 'xyz') {
  const names = Object.keys(ORDERS), err = Object.fromEntries(names.map((n) => [n, 0])); let g0 = null, pred = null, t0 = 0, tp = 0, n = 0, order_ = order;
  let e0 = 0;
  const C = { get err0() { return e0; }, get order() { return order_; }, get checks() { return n; }, get err() { return { ...err }; },
    /** a: acceleration incl. gravity, r: rotationRate. Returns true when the order has just been changed. */
    push(t, a, r) {
      const m = len(a), steady = Math.abs(m - G) < 0.45, dt = clamp((t - tp) / 1000, 0, 0.1); tp = t;
      if (!steady) { g0 = null; return false; }
      if (!g0) { g0 = unit(a); pred = Object.fromEntries(names.map((k) => [k, g0])); t0 = t; return false; }
      for (const k of names) { const w = mul(ORDERS[k](r), D); pred[k] = unit(add(pred[k], mul(cross(w, pred[k]), -dt))); }        // a world-fixed vector seen from the turning device
      if (t - t0 < 160) return false;
      const g = unit(a), d = (u) => Math.hypot(u[0] - g[0], u[1] - g[1], u[2] - g[2]); if (d(g0) > 0.08 || names.some((k) => d(pred[k]) > 0.12)) { for (const k of names) err[k] = err[k] * 0.93 + d(pred[k]); e0 = e0 * 0.93 + d(g0); n++; } g0 = null;
      const best = names.reduce((x, y) => (err[y] < err[x] ? y : x)); if (n >= 6 && best !== order_ && err[best] < 0.45 * err[order_]) { order_ = best; return true; }
      return false;
    } };
  return C;
}
const G = 9.81, D = Math.PI / 180, qyaw = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
export const MOTION = Object.freeze({
  lever: 0.42, gyroShare: 0.6, head: 0.12, leak: 0.30,     // m, share, m, s
  start: 0.9, min: 1.35, drop: 0.86, force: 55, cool: 230, preMs: 12,     // m/s, m/s, share of the peak, ms, ms, ms
  wide: 4.0,                                                  // a sweep straight to the side counts from this speed (m/s); the game, which knows the ball, tells a stroke from a take-back
  fwdMin: 0.22,                                               // share of the velocity that must point to the table
});
export function createMotion(opts = {}) {
  const C = { ...MOTION, ...opts }; let sign = opts.accSign || 1;
  let q = null, tPrev = null, wPrev = null, vh = [0, 0, 0], yaw = 0, wantCenter = true, last = null, still = 0;
  let weak = null, st = 'idle', pk = null, t0 = 0, pre = false, coolUntil = -1e9, back = 0, lifted = false;
  const axes = createAxisCheck(opts.order);
  // The gyro alone slowly loses the heading. The operating system's own orientation (gyro + compass) does not, but its zero is arbitrary: remember the
  // difference at the moment of centring and lead the gyro heading back to it whenever the hand is calm.
  let ref = null, corrected = 0;
  const api = { serve: false, get corrected() { return corrected; },
    /** heading (rad, + = clockwise from above) of the phone's top edge and its horizontal share, from the deviceorientation event */
    headingRef(he, share) { if (!q) return; const h = qrot(q, [0, 1, 0]), own = Math.hypot(h[0], h[2]); if (own < 0.5 || share < 0.5) return; const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), d = wrap(Math.atan2(h[0], -h[2]) - he); if (ref === null) { ref = d; return; } if (!last || last.w > 70 || last.sp > 1.2) return; const e = wrap(d - ref), k = clamp(e * 0.05, -0.012, 0.012); q = qnorm(qmul(qyaw(k), q)); corrected += Math.abs(k) / D; },
    get axes() { return axes; }, get sign() { return sign; }, get last() { return last; }, get ready() { return !!q; }, get rejected() { return back; },
    setAccSign(s) { if (s !== sign) { sign = s; q = null; } }, recenter() { wantCenter = true; },
    /** sample {t ms, accG:{x,y,z}, rot:{alpha,beta,gamma} deg/s} -> events [{type:'pre'|'swing'}] */
    push(s) {
      const ev = [], a = [s.accG.x * sign, s.accG.y * sign, s.accG.z * sign], turned = s.rot && axes.push(s.t, a, s.rot), w = s.rot ? mul(ORDERS[axes.order](s.rot), D) : [0, 0, 0]; if (turned) { q = null; wPrev = null; vh = [0, 0, 0]; }
      const dt = tPrev === null ? 0 : clamp((s.t - tPrev) / 1000, 0, 0.1); tPrev = s.t;
      if (!q) { if (len(a) < 3) return ev; q = qFromTo(unit(a), [0, 1, 0]); }
      q = qnorm(qmul(q, qexp(wPrev ? mul(add(w, wPrev), 0.5) : w, dt))); wPrev = w;
      const up = qrot(q, unit(a)), am = len(a), wm = len(w), calm = Math.abs(am - G) < 1.6 && wm < 2.5;                      // gravity correction only when the hand is calm
      const k = clamp(dt / (calm ? 0.35 : 12), 0, 1), c = cross(up, [0, 1, 0]); q = qnorm(qmul(qexp(c, k), q));
      still = calm && Math.abs(am - G) < 0.5 && wm < 0.5 ? still + dt : 0;
      const aw = add(qrot(q, a), [0, -G, 0]), lk = Math.exp(-dt / (still > 0.12 ? 0.05 : C.leak)); vh = [0, 1, 2].map((i) => (vh[i] + aw[i] * dt) * lk);
      if (wantCenter) { const h = heading(q); if (h !== null) { yaw = h; wantCenter = false; ref = null; } }
      const Q = qmul(qyaw(yaw), q), R = (v) => qrot(qyaw(yaw), v), axis = qrot(Q, [0, 1, 0]), n = qrot(Q, [0, 0, 1]), ww = R(qrot(q, w));
      const vg = cross(ww, mul(axis, C.lever)), va = add(R(vh), cross(ww, mul(axis, C.head)));
      const V = add(mul(vg, C.gyroShare), mul(va, 1 - C.gyroShare)), sp = len(V), fwd = -V[2];
      last = { t: s.t, q: Q, n, axis, V, sp, w: wm / D, fwd: fwd / (sp || 1), side: Math.abs(axis[0]) > 0.35 ? (axis[0] > 0 ? 'R' : 'L') : null };
      // lifting the racket (serve toss): straight up, neither forward nor sideways
      const hz = Math.hypot(V[0], V[2]); if (lifted && V[1] < 0.35) lifted = false; if (!lifted && V[1] > 0.85 && V[1] > 1.15 * hz) { lifted = true; ev.push({ type: 'toss', ts: s.t }); }
      detect(ev);
      return ev;
    },
  };
  function heading(qq) {                                      // yaw that turns the racket head (or, held upright, the back of the phone) to "forward"
    for (const ax of [[0, 1, 0], [0, 0, -1]]) { const h = qrot(qq, ax); if (Math.hypot(h[0], h[2]) > 0.45) return Math.atan2(h[0], -h[2]); }
    return null;
  }
  function detect(ev) {
    const sv = api.serve, m = (sv && last.V[1] > 0.6 * last.sp ? false : last.fwd > C.fwdMin || (last.fwd > -0.2 && last.sp > C.wide && Math.hypot(last.V[0], last.V[2]) > 0.7 * last.sp)) ? last.sp : 0, t = last.t, min = sv ? 1.2 : C.min;          // serving: a softer swing counts too, but neither the lift nor the hand sinking back after it
    if (st === 'cool' && (t >= coolUntil || (weak && t > coolUntil - C.cool + 40 && dot(last.V, weak) < 0))) { st = 'idle'; weak = null; }          // after a sideways take-back the real stroke follows at once: be ready for it
    if (st === 'idle') { if (last.sp > C.min && last.fwd < -0.3) last.wasBack = true; if (m > C.start) { st = 'on'; t0 = t; pre = false; pk = null; } }
    if (st !== 'on') return;
    if (!pk || m > pk.sp) pk = { ...last };
    if (!pre && t - t0 >= C.preMs && pk.sp > C.start * 1.1) { pre = true; ev.push({ type: 'pre', ts: t }); }
    const over = m < C.drop * pk.sp || t - pk.t > C.force;
    if (over && pk.sp >= min) {
      ev.push({ type: 'swing', ts: pk.t, V: pk.V, n: pk.n, axis: pk.axis, side: pk.side, dps: pk.w, delay: t - pk.t }); st = 'cool'; coolUntil = t + C.cool; weak = -pk.V[2] < 0.3 * pk.sp ? pk.V : null;
    } else if (over && m < C.start * 0.8) st = 'idle';
  }
  return api;
}
