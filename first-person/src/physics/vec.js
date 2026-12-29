// Tiny vector helpers on [x, y, z] arrays, quaternions are [x, y, z, w].
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => { const n = len(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
export const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a, b, k) => a + (b - a) * k;
export const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
export function rotAxis(v, axis, ang) {           // Rodrigues, axis must be a unit vector
  const c = Math.cos(ang), s = Math.sin(ang), d = dot(axis, v) * (1 - c), k = cross(axis, v);
  return [v[0] * c + k[0] * s + axis[0] * d, v[1] * c + k[1] * s + axis[1] * d, v[2] * c + k[2] * s + axis[2] * d];
}
export const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qnorm = (q) => { const n = Math.hypot(...q) || 1; return q.map((v) => v / n); };
export const qconj = (q) => [-q[0], -q[1], -q[2], q[3]];
export function qrot(q, v) {
  const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2);
  return add(add(v, mul(t, q[3])), cross(u, t));
}
export function qexp(w, dt) {                      // rotation by angular velocity w (rad/s) during dt
  const n = len(w), a = n * dt; if (a < 1e-9) return [0, 0, 0, 1];
  const s = Math.sin(a / 2) / n; return [w[0] * s, w[1] * s, w[2] * s, Math.cos(a / 2)];
}
export function qFromTo(a, b) {
  const c = cross(a, b), d = dot(a, b);
  if (d < -0.99999) { const p = unit(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); return [p[0], p[1], p[2], 0]; }
  return qnorm([c[0], c[1], c[2], 1 + d]);
}
// "Angles" of a direction relative to a player's forward: el = elevation, yaw = + to world +x. dirZ = -1 for the near player.
export const elevation = (v) => Math.atan2(v[1], Math.hypot(v[0], v[2]));
export const headingX = (v, dirZ) => Math.atan2(v[0], v[2] * dirZ);
export const fromAngles = (el, yaw, dirZ) => [Math.cos(el) * Math.sin(yaw), Math.sin(el), Math.cos(el) * Math.cos(yaw) * dirZ];
