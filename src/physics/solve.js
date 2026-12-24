// Solvers on top of the forward physics: launch for a target, legal serves, and the racket face that makes a given swing land on the table.
import { TABLE, BALL, NET_TOP, RPM } from '../config.js';
import { PHYS, bounce } from './ball.js';
import { impact } from './racket.js';
import { len, fromAngles, elevation, headingX, clamp } from './vec.js';

const PLANE = TABLE.height + BALL.radius, D = Math.PI / 180;

/** Spin vector for a ball travelling with horizontal heading `yaw` (see fromAngles): top > 0 = topspin, side > 0 = curls to world +x for either player. rpm in, rad/s out. */
export function spinVec(topRpm, sideRpm, yaw, dirZ) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw) * dirZ;                 // up x d = (dz, 0, -dx)
  return [topRpm * RPM * dz, sideRpm * RPM * dirZ, -topRpm * RPM * dx];
}
/** Signed spin components (rpm) of a moving ball. */
export function spinParts(v, w) {
  const h = Math.hypot(v[0], v[2]) || 1, dx = v[0] / h, dz = v[2] / h;
  return { top: (w[0] * dz - w[2] * dx) / RPM, side: w[1] * Math.sign(v[2] || 1) / RPM, cork: (w[0] * dx + w[2] * dz) / RPM, total: len(w) / RPM };
}

/** Fly ignoring the net until the ball comes down through table height. {x, z, t, clear (m above the tape), s}. Scalar copy of stepFlight: this runs ~10^4 times per AI decision. */
export function arc(p, v, w, dt = 1 / 80) {
  let x = p[0], y = p[1], z = p[2], vx = v[0], vy = v[1], vz = v[2], wx = w[0], wy = w[1], wz = w[2], t = 0, clear = -1, above = y > PLANE;
  const R = BALL.radius, A = 0.5 * PHYS.rho * Math.PI * R * R / BALL.mass, h = dt / 2, W0 = Math.hypot(wx, wy, wz), dec = 1 - dt / PHYS.spinTau, cu = PHYS.curve, end = () => ({ p: [x, y, z], v: [vx, vy, vz], w: [wx, wy, wz] });
  let W = W0;
  while (t < 2.6) {
    const x0 = x, y0 = y, z0 = z;
    let sp = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-9, kd = -A * PHYS.cd * sp, kl = W > 1e-3 ? PHYS.magnus * A * sp * (R / (2 * W * R + sp)) : 0;
    const mx = vx + h * (kd * vx + kl * (cu * wy * vz - wz * vy)), my = vy + h * (-PHYS.g + kd * vy + kl * (wz * vx - wx * vz)), mz = vz + h * (kd * vz + kl * (wx * vy - cu * wy * vx));
    sp = Math.sqrt(mx * mx + my * my + mz * mz) || 1e-9; kd = -A * PHYS.cd * sp; kl = W > 1e-3 ? PHYS.magnus * A * sp * (R / (2 * W * R + sp)) : 0;
    vx += dt * (kd * mx + kl * (cu * wy * mz - wz * my)); vy += dt * (-PHYS.g + kd * my + kl * (wz * mx - wx * mz)); vz += dt * (kd * mz + kl * (wx * my - cu * wy * mx));
    x += mx * dt; y += my * dt; z += mz * dt; wx *= dec; wy *= dec; wz *= dec; W *= dec; t += dt;
    if (z0 * z <= 0 && z0 !== z) clear = y0 + (y - y0) * (z0 / (z0 - z)) - NET_TOP - R;
    if (y > PLANE) above = true;
    else if (vy < 0) {
      if (!above) return { x: p[0], z: p[2], t: 0, clear: -1, s: end() };
      const f = Math.min(1, Math.max(0, (y0 - PLANE) / (y0 - y || 1e-9)));
      return { x: x0 + (x - x0) * f, z: z0 + (z - z0) * f, t: t - dt * (1 - f), clear, s: end() };
    }
  }
  return { x, z, t, clear, s: end() };
}
export const landsIn = (a, dirZ, m = 0) => a.clear > 0 && a.z * dirZ > 0.03 && a.z * dirZ < TABLE.halfLength - m && Math.abs(a.x) < TABLE.halfWidth - m;

/** Launch from p so that the ball lands at (tx, tz) with about `speed` and the given spin. Slows down when the net is in the way. */
export function solveLaunch(p, tx, tz, speed, topRpm, sideRpm, dirZ, { minClear = 0.02, high = false } = {}) {
  let best = null, yaw = headingX([tx - p[0], 0, tz - p[2]], dirZ);
  for (let k = 0; k < 14; k++) {
    let lo = high ? 38 * D : -35 * D, hi = high ? 78 * D : 38 * D, a = null, v, w, el;
    for (let i = 0; i < 13; i++) {
      el = (lo + hi) / 2; v = fromAngles(el, yaw, dirZ).map((c) => c * speed); w = spinVec(topRpm, sideRpm, yaw, dirZ);
      a = arc(p, v, w);
      const far = (a.z - tz) * dirZ > 0; if (far !== high) hi = el; else lo = el;
      if (i === 5 || i === 9) yaw += clamp((tx - a.x) / Math.max(0.5, Math.abs(tz - p[2])), -0.3, 0.3);
    }
    const err = Math.hypot(a.x - tx, a.z - tz), c = { v, w, clear: a.clear, x: a.x, z: a.z, t: a.t, speed, err, ok: err < 0.12 && a.clear > minClear * 0.5 };
    if (!best || (c.ok && !best.ok) || (!best.ok && err < best.err)) best = c;
    if (c.ok && a.clear >= minClear) return c;
    const short = (tz - a.z) * dirZ > 0.12;
    speed *= high ? (short ? 1.06 : 0.94) : short ? 1.08 : 0.93;                      // too short at full elevation -> faster; net in the way / too long -> slower
  }
  return best;
}

/** Legal serve: first bounce on the server's side, second at depth |z| = depth on the other side. */
export function solveServe(p, tx, depth, topRpm, sideRpm, dirZ, pace = 0.5) {                 // pace 0 = soft and short .. 1 = as hard as a serve can legally be
  let best = null; const want = 3.6 + 7.4 * pace; const yaw0 = headingX([tx - p[0], 0, depth * dirZ - p[2]], dirZ);
  const evalAt = (sp, el, yaw) => {
    const v = fromAngles(el, yaw, dirZ).map((c) => c * sp), w = spinVec(topRpm, sideRpm, yaw, dirZ), a = arc(p, v, w);
    const z1 = -a.z * dirZ;                                                          // distance of the first bounce from the net, own side
    if (a.t === 0 || z1 < 0.12 || z1 > TABLE.halfLength - 0.02 || Math.abs(a.x) > TABLE.halfWidth - 0.03) return null;
    const s = a.s; s.p = [a.x, PLANE, a.z]; bounce(s);
    const b = arc(s.p, s.v, s.w); if (b.clear < 0.012 || b.z * dirZ < 0.05) return null;
    return { v, w, z1, x: b.x, z: b.z, clear: b.clear, t: a.t + b.t, speed: sp, el, yaw };
  };
  const cost = (r) => 4 * Math.abs(r.z * dirZ - depth) + 1.5 * Math.max(0, r.clear - 0.08) + 0.30 * Math.abs(r.speed - want) + 2 * Math.abs(r.x - tx);
  const tryIt = (sp, el, yaw) => { const r = evalAt(sp, el, yaw); if (r) { r.cost = cost(r); if (!best || r.cost < best.cost) best = r; } };
  for (let sp = 2.4; sp <= 12; sp += 0.4) for (let el = -36; el <= 18; el += 4) tryIt(sp, el * D, yaw0);
  for (let it = 0, ds = 0.25, de = 2.5 * D; best && it < 5; it++, ds *= 0.6, de *= 0.6) {
    const b = best, yaw = b.yaw + clamp((tx - b.x) / Math.abs(b.z - p[2]), -0.2, 0.2);
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) tryIt(b.speed + i * ds, b.el + j * de, yaw);
  }
  return best;
}

/**
 * The assist. The player's swing velocity V is kept; find the face angle (pitch, yaw) near which this very swing puts the ball on the table
 * at about (tx, depth). If no face can do it the swing is slowed / lifted a little. Returns {pitch, yaw, V, changed, a} or null.
 */
export function solveFace(ball, V, rb, tx, depth, dirZ, rawPitch = 0) {
  const sp = len(V), down = V[1] < -0.25 * sp; let win = null;           // a downward swing must stay a chop / push
  for (const [sc, lift] of [[1, 0], [0.8, 0], [1, 1], [0.62, 0.3], [0.8, 1.6], [0.45, 0.8], [0.6, 2.4], [0.35, 1.6], [0.5, 3.4]]) {
    if (down && lift && win) continue;
    const U = [V[0] * sc, V[1] * sc + lift, V[2] * sc]; let best = null;
    const test = (pitch, yaw) => {
      const o = impact(ball, fromAngles(pitch, yaw, dirZ), U, rb); if (!o || o.v[2] * dirZ <= 0.5) return null;
      const a = arc(ball.p, o.v, o.w);
      const c = { pitch, yaw, a, o, cost: Math.abs(a.z * dirZ - depth) * 1.2 + Math.abs(a.x - tx) * 0.6 + Math.max(0, 0.05 - a.clear) * 6 + Math.max(0, a.clear - (down ? 0.55 : 0.28)) * 1.5 + Math.abs(pitch - rawPitch) * 0.12 };
      c.in = landsIn(a, dirZ, 0.02);
      if (!best || (c.in && !best.in) || (c.in === best.in && c.cost < best.cost)) best = c;
      return c;
    };
    let yaw = headingX([tx - ball.p[0], 0, depth * dirZ - ball.p[2]], dirZ) * 0.8;
    for (let k = 0; k < 2; k++) {                                       // coarse pitch scan, then correct the yaw towards tx
      for (let q = -78; q <= 84; q += k ? 12 : 6) test(q * D, yaw);
      if (!best) break;
      yaw = best.yaw + clamp((tx - best.a.x) / Math.max(0.8, Math.abs(best.a.z - ball.p[2])) * 0.75, -0.5, 0.5);
    }
    for (let h = 4 * D; best && h > 0.2 * D; h *= 0.5) {
      const b = best; test(b.pitch + h, b.yaw); test(b.pitch - h, b.yaw);
      const c = best; test(c.pitch, c.yaw + clamp((tx - c.a.x) / Math.max(0.8, Math.abs(c.a.z - ball.p[2])) * 0.6, -0.3, 0.3));
    }
    if (!best || !best.in) continue;
    const changed = Math.hypot(U[0] - V[0], U[1] - V[1], U[2] - V[2]) / Math.max(1, sp), total = best.cost + changed * 0.5;
    if (!win || total < win.total) win = { pitch: best.pitch, yaw: best.yaw, V: U, a: best.a, o: best.o, changed, total };
    if (win.total < (down ? 0.7 : 0.45)) break;                                        // close enough to what the player did
  }
  return win;
}
export { elevation, headingX };
