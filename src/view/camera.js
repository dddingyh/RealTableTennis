// The eyes behind the player's racket. Everything comes from what the body does - turning for a stroke, stepping, leaning, the jolt of the own hit - never from random shake.
// Rule: while a ball is coming the view may only drift slowly (it must be easy to watch); the lively part comes after the own contact.
import { clamp } from '../physics/vec.js';

const D = Math.PI / 180, ease = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
export class CameraRig {
  constructor() { this.x = 0; this.b = 0; this.vx = 0; this.turn = { p: 0, v: 0 }; this.roll = { p: 0, v: 0 }; this.punch = { p: 0, v: 0 }; this.side = { p: 0, v: 0 }; this.gaze = { p: 0, v: 0 }; this.step = 0; this.stepK = 0; this.t = 0; this.seen = null; this.hit = null; }
  /** Critically damped (z = 1) or slightly springy (z < 1) follow, exact enough for any frame rate. */
  follow(s, goal, T, dt, z = 1) { const w = 1 / T; let n = Math.max(1, Math.ceil(dt * w * 6)); const h = dt / n; while (n--) { s.v += (w * w * (goal - s.p) - 2 * z * w * s.v) * h; s.p += s.v * h; } return s.p; }
  /**
   * sim: Sim (possibly between two steps), dt: real seconds, k: 0 = still camera .. 1 normal .. 1.5 strong, base: {p: [x, y, z], look: height looked at}
   * -> {p, at, roll}: position, point looked at, roll angle
   */
  update(sim, dt, k, base) {
    const me = sim.P[0], hum = me.human, r = sim.right(0), ts = sim.K.timeScale || 1; dt = Math.min(dt, 0.1); this.t += dt;
    const follow = 0.35 + 0.12 * Math.min(1, k); this.x += ((hum ? me.x * follow : 0) - this.x) * (1 - Math.exp(-dt * (4 + 2 * Math.min(1, k)))); this.b += ((hum ? clamp(me.z - 1.85, 0, 2) : 0) - this.b) * (1 - Math.exp(-dt * 3.2));
    const st = me.stroke, pl = sim.plan; if (hum && st && st !== this.seen) { this.seen = st; this.hit = st.kind === 'miss' ? null : { t: this.t, s: (st.side === 'bh' ? -1 : 1) * r, k: clamp((Math.hypot(...(sim.ball ? sim.ball.v : [0, 0, 8])) - 5) / 11, 0.25, 1) * (st.kind === 'smash' ? 1.25 : 1) }; }
    let turn = 0, side = 0, gaze = 0, push = 0, T = 0.16; const v = hum ? me.vx * ts : 0, speed = hum ? Math.hypot(me.vx, me.vz) * ts : 0;
    if (hum && pl && !pl.out && pl.to === 0 && sim.phase === 'rally') {                 // shoulders open towards the ball: slowly, long before the contact, then hold still
      const u = (pl.tIdeal - sim.time) / ts, a = ease((0.95 - u) / 0.6), s = (pl.side === 'bh' ? -1 : 1) * r; turn = s * 1.9 * a; side = s * 0.035 * a; gaze = clamp(pl.ideal.p[0] - me.x * 0.5, -0.8, 0.8) * 0.8 * a;
    }
    if (this.hit) { const w = this.t - this.hit.t; if (w < 0.42) { const e = Math.sin(Math.PI * ease(w / 0.42)); turn = -this.hit.s * 3.4 * this.hit.k * e; side = -this.hit.s * 0.05 * this.hit.k * e; gaze = 0; T = 0.075; push = w < 0.11 ? 0.10 * this.hit.k : 0; } else this.hit = null; }          // the body comes round with the stroke
    this.follow(this.turn, turn * k, T, dt); this.follow(this.side, side * k, T, dt); this.follow(this.gaze, gaze * k, 0.18, dt); this.follow(this.punch, push * k, 0.05, dt);
    this.follow(this.roll, k * (clamp(-v * 0.55, -1, 1) - (this.hit ? this.hit.s * 1.0 * this.hit.k : 0)), 0.13, dt);
    this.stepK += (clamp((speed - 0.35) / 1.6, 0, 1) - this.stepK) * (1 - Math.exp(-dt * 8)); this.step += dt * (6 + 5 * this.stepK); const bob = k * (0.013 * this.stepK * Math.abs(Math.sin(this.step)) + 0.0022 * Math.sin(this.t * 1.5));
    const p = this.punch.p, yaw = (this.turn.p + this.gaze.p) * D, pos = [base.p[0] + this.x + this.side.p, base.p[1] + this.b * 0.10 + bob - p * 0.10, base.p[2] + this.b * 0.85 - p * 0.75], look = [this.x * 0.6 + this.side.p * 0.6, base.look - p * 0.16, 0];
    const dx = look[0] - pos[0], dz = look[2] - pos[2], c = Math.cos(yaw), s = Math.sin(yaw); return { p: pos, at: [pos[0] + dx * c - dz * s, look[1], pos[2] + dx * s + dz * c], roll: this.roll.p * D, yaw };
  }
}
