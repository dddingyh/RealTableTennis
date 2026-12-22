// Ball flight, table bounce and net. State: {p:[x,y,z], v:[..] m/s, w:[..] rad/s}.
// Flight: quadratic drag + Magnus lift (coefficient depends on the spin ratio). Bounce: normal restitution + Coulomb friction with a
// grip limit (hollow sphere). Everything (loop dips, kick, floating chops, skidding) comes out of these few lines, no per-shot scripts.
import { TABLE, BALL, NET_TOP } from '../config.js';

export const PHYS = {
  g: 9.81, rho: 1.2, cd: 0.42, magnus: 1.0, spinTau: 6,             // spin decays with time constant spinTau (s)
  eTable0: 0.94, eTable1: 0.018, eTableMin: 0.78, muTable: 0.25,    // restitution = e0 - e1 * |vn|
};
const A_M = Math.PI * BALL.radius * BALL.radius / BALL.mass;

/** One integration step (midpoint rule). */
export function stepFlight(s, dt) {
  const a1 = accel(s.v, s.w);
  const h = dt / 2, vm = [s.v[0] + a1[0] * h, s.v[1] + a1[1] * h, s.v[2] + a1[2] * h];
  const a2 = accel(vm, s.w);
  s.p[0] += vm[0] * dt; s.p[1] += vm[1] * dt; s.p[2] += vm[2] * dt;
  s.v[0] += a2[0] * dt; s.v[1] += a2[1] * dt; s.v[2] += a2[2] * dt;
  const k = 1 - dt / PHYS.spinTau; s.w[0] *= k; s.w[1] *= k; s.w[2] *= k;
}
function accel(v, w) {
  const sp = Math.hypot(v[0], v[1], v[2]) || 1e-9, q = 0.5 * PHYS.rho * A_M * sp;
  const cx = w[1] * v[2] - w[2] * v[1], cy = w[2] * v[0] - w[0] * v[2], cz = w[0] * v[1] - w[1] * v[0];   // w x v
  const c = Math.hypot(cx, cy, cz);
  const W = Math.hypot(w[0], w[1], w[2]);
  let kl = 0;
  if (c > 1e-6 && W > 1e-3) { const S = W * BALL.radius / sp; kl = PHYS.magnus * q * sp * (S / (2 * S + 1)) / (W * sp); }   // C_L = 1 / (2 + v/(r w))
  const kd = -q * PHYS.cd;
  return [kd * v[0] + kl * cx, -PHYS.g + kd * v[1] + kl * cy, kd * v[2] + kl * cz];
}

/** Impulse of a horizontal surface on the ball (table or floor). Mutates v and w. */
export function bounce(s, mu = PHYS.muTable, eMax = 1) {
  const vn = -s.v[1]; if (vn <= 0) return;
  const e = Math.min(eMax, Math.max(PHYS.eTableMin, PHYS.eTable0 - PHYS.eTable1 * vn)), r = BALL.radius, k = BALL.inertia;
  const jn = (1 + e) * vn;
  const ux = s.v[0] + s.w[2] * r, uz = s.v[2] - s.w[0] * r;          // slip of the contact point: v + w x (0,-r,0)
  const u = Math.hypot(ux, uz);
  if (u > 1e-6) {
    const jt = Math.min(mu * jn, u * k / (1 + k)), jx = -jt * ux / u, jz = -jt * uz / u;
    s.v[0] += jx; s.v[2] += jz;
    s.w[0] += -jz / (k * r); s.w[2] += jx / (k * r);                 // dw = (r_c x J) / I with r_c = (0,-r,0)
  }
  s.v[1] = e * vn;
}

export const clone = (s) => ({ p: s.p.slice(), v: s.v.slice(), w: s.w.slice() });
export const overTable = (p) => Math.abs(p[0]) <= TABLE.halfWidth + 0.005 && Math.abs(p[2]) <= TABLE.halfLength + 0.005;

/**
 * Advance one step and report what happened: null | {type:'table', side} | {type:'floor'} | {type:'net', cord}
 * side: 0 = near half, 1 = far half. `rnd` makes the net cord slightly random (live play); planning calls leave it out.
 */
export function stepBall(s, dt, rnd = null) {
  const z0 = s.p[2], x0 = s.p[0], y0 = s.p[1], r = BALL.radius;
  stepFlight(s, dt);
  const z1 = s.p[2];
  if (z0 * z1 <= 0 && z0 !== z1) {                                    // crossed the net plane
    const f = z0 / (z0 - z1), y = y0 + (s.p[1] - y0) * f, x = x0 + (s.p[0] - x0) * f;
    if (Math.abs(x) <= TABLE.halfWidth + TABLE.netOverhang && y < NET_TOP + r * 0.9 && y > TABLE.height - 0.02) {
      const dir = Math.sign(z1 - z0) || 1;
      if (y > NET_TOP - r * 0.75) {                                   // clips the tape: loses pace, hops over or falls back
        const q = (y - (NET_TOP - r * 0.75)) / (r * 1.65), j = rnd ? rnd() : 0.5;
        const over = q + (j - 0.5) * 0.5 > 0.35;
        s.p[2] = (over ? 1 : -1) * dir * 0.004; s.p[1] = Math.max(y, NET_TOP + r * 0.6);
        s.v[2] = dir * (over ? 1 : -1) * Math.abs(s.v[2]) * (over ? 0.35 + 0.4 * q : 0.12);
        s.v[1] = 0.35 + 0.9 * j; s.v[0] *= 0.7; s.w = s.w.map((c) => c * 0.5);
        return { type: 'net', cord: true, over };
      }
      s.p[2] = -dir * 0.012; s.p[1] = y; s.v[2] *= -0.08; s.v[0] *= 0.3; s.v[1] *= 0.2; s.w = s.w.map((c) => c * 0.2);
      return { type: 'net', cord: false };
    }
  }
  if (s.v[1] < 0 && y0 >= TABLE.height + r - 0.012 && s.p[1] < TABLE.height + r && overTable(s.p)) {
    s.p[1] = TABLE.height + r; bounce(s);
    return { type: 'table', side: s.p[2] > 0 ? 0 : 1, pos: s.p.slice() };
  }
  if (s.p[1] < r && s.v[1] < 0) { s.p[1] = r; bounce(s, 0.5, 0.72); return { type: 'floor', pos: s.p.slice() }; }
  return null;
}

/** Fly until the first table / floor / net contact. Returns {type, pos, t, netClear, netX, s} ; netClear = height above the tape at the net plane (m). */
export function flyToLanding(start, dt = 1 / 120, tMax = 3) {
  const s = clone(start); let t = 0, netClear = null, netX = null;
  while (t < tMax) {
    const z0 = s.p[2], y0 = s.p[1];
    const e = stepBall(s, dt); t += dt;
    if (netClear === null && z0 * s.p[2] <= 0 && z0 !== s.p[2]) { const f = z0 / (z0 - s.p[2]); netClear = y0 + (s.p[1] - y0) * f - NET_TOP - BALL.radius; netX = s.p[0]; }
    if (e) return { type: e.type, side: e.side, pos: s.p.slice(), t, netClear, netX, s };
  }
  return { type: 'none', pos: s.p.slice(), t, netClear, netX, s };
}
