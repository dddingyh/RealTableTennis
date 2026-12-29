// The opponent's brain. No scripted replies: it enumerates (contact moment x stroke x target), works out with the SAME physics what racket movement each one
// needs, replays it with its own typical execution errors to estimate the chance of landing it, estimates how uncomfortable it is for the
// opponent (time, distance, spin, known weaknesses), and picks the best trade-off for its style. Its hand is then as unsteady as its level says.
import { TABLE, RPM } from '../config.js';
import { impact, inverseImpact, RUBBER } from '../physics/racket.js';
import { arc, landsIn, solveLaunch, solveServe, spinParts } from '../physics/solve.js';
import { bounce } from '../physics/ball.js';
import { len, rotAxis, clamp, unit, cross } from '../physics/vec.js';
import { SHOT_CN, SERVE_CN } from './styles.js';

const D = Math.PI / 180, skill = (me, rally = 0) => { const hot = 1 + clamp((rally - 4) * 0.012, 0, 0.12); return { ...me.level, face: me.level.face * (me.style.steady || 1), pace: me.level.pace * hot, racket: me.level.racket * hot }; };         // long rallies heat up
// speed (m/s), topspin (rpm), sidespin, depth |z| of the target, needs(ctx)
const SHOTS = {
  drive: { sp: 9.5, top: 1900, side: 0, z: 1.08, clear: 0.05 },
  loop: { sp: 10.5, top: 4300, side: 0, z: 1.1, clear: 0.12, needs: (c) => c.y < 1.25 },
  power: { sp: 14, top: 3800, side: 0, z: 1.15, clear: 0.04, needs: (c) => c.y > 0.88 },
  sideloop: { sp: 9.5, top: 3000, side: 2600, z: 1.05, clear: 0.1 },
  smash: { sp: 18, top: 500, side: 0, z: 1.1, clear: 0.03, needs: (c) => c.y > 1.12 },
  block: { sp: 7.8, top: 600, side: 0, z: 1.0, clear: 0.05, needs: (c) => c.inSpeed > 6 && c.inTop > 400 && c.dist < 0.9 },
  push: { sp: 5, top: -2300, side: 0, z: 1.05, clear: 0.05, needs: (c) => c.inTop < 300 && c.dist < 0.9 },
  short: { sp: 3.6, top: -1500, side: 0, z: 0.45, clear: 0.03, needs: (c) => c.inTop < 300 && c.dist < 0.35 },
  flick: { sp: 7.5, top: 1500, side: 900, z: 1.0, clear: 0.04, needs: (c) => c.dist < 0.35 && c.inSpeed < 6 },
  chop: { sp: 7.2, top: -3200, side: 0, z: 1.05, clear: 0.07, needs: (c) => c.dist > 0.45 && c.inTop > 200 },
  float: { sp: 7.2, top: -500, side: 0, z: 1.05, clear: 0.07, as: 'chop', needs: (c) => c.dist > 0.45 && c.inTop > 200 },
  lob: { sp: 8.5, top: 1500, side: 0, z: 1.05, clear: 0.6, high: true, needs: (c) => c.dist > 1.1 },
};
export const TARGETS = { fh: 0.52, mid: 0.04, bh: -0.52 };                  // lateral targets on the opponent's side, seen as HIS forehand / middle / backhand

export class Memory {                                                        // what the AI has learned about its opponent in this match
  constructor() { this.err = {}; this.n = {}; this.placeX = 0; this.used = {}; this.gain = 1; }
  /** Does pressure win points against this opponent? 1 = as expected, lower = he gets everything back, so taking risks is pointless. */
  payoff(press, failed) { if (press < 0.2) return; const expect = 0.12 + 0.5 * press; this.gain = clamp(this.gain + 0.16 * ((failed ? 1 : 0) - expect), 0.3, 1.25); }
  key(zone, spin) { return zone + ':' + spin; }
  note(zone, spin, failed) { const k = this.key(zone, spin); this.n[k] = (this.n[k] || 0) + 1; this.err[k] = (this.err[k] || 0) + (failed ? 1 : 0); }
  rate(zone, spin) { const k = this.key(zone, spin), n = this.n[k] || 0; return ((this.err[k] || 0) + 1) / (n + 5); }   // prior 20 %
  weakest() { let b = null; for (const k of Object.keys(this.n)) { if (this.n[k] < 4) continue; const r = this.err[k] / this.n[k]; if (!b || r > b.rate) b = { key: k, rate: r, n: this.n[k] }; } return b; }
}
export const spinClass = (top) => (top > 1200 ? 'top' : top < -900 ? 'back' : 'flat');

/** Contact options on the predicted path (after the bounce on the AI's side). */
export function contactOptions(plan) {
  const P = plan.path, out = []; if (!P.length) return out;
  let peak = 0; for (let i = 1; i < P.length; i++) if (P[i].p[1] > P[peak].p[1]) peak = i;
  const add = (name, i) => { const c = P[clamp(i, 0, P.length - 1)]; if (c && c.t <= plan.tEnd + 1e-9 && c.p[1] > 0.45 && Math.abs(c.p[2]) < 4.3) out.push({ name, ...c }); };
  const tb = P[0].t; add('rise', P.findIndex((q) => q.t >= tb + (P[peak].t - tb) * 0.6)); add('peak', peak);
  const fall = P.findIndex((q, i) => i > peak && q.p[1] < P[peak].p[1] - 0.10); if (fall > 0) add('fall', fall);
  const deep = P.findIndex((q, i) => i > peak && (q.p[1] < 0.72 || Math.abs(q.p[2]) > 3.2)); if (deep > 0) add('deep', deep);
  return out;
}

/** Generator: yields between ideas so that the thinking is spread over the AI's reaction time (no dropped frames). Returns the decision. */
export function* decide(sim, i) {
  const me = sim.P[i], opp = sim.P[1 - i], st = me.style, lv = skill(me, sim.rally), K = sim.K, dirZ = i === 0 ? -1 : 1, plan = sim.plan, rng = sim.rng, mem = me.memory, t0 = sim.time;
  const cands = [];
  for (const c of contactOptions(plan)) {
    const lead = Math.max(0, c.t - t0 - lv.react * (sim.serveReturn ? 0.6 : 1)), inS = spinParts(c.v, c.w), inSpeed = len(c.v), dist = Math.abs(c.p[2]) - TABLE.halfLength;
    for (const side of ['fh', 'bh']) {
      const stand = sim.standFor(i, c.p, side), need = Math.hypot(stand[0] - me.x, stand[1] - me.z);
      const reachable = sim.canCover(lv.vmax, lead), late = need - reachable - K.REACH; if (late > 0.12) continue;
      const stretch = clamp((need - reachable) / K.REACH, 0, 1.2), rb = RUBBER[st.rubber[side]];
      const believed = { v: c.v, w: c.w };                                  // planning uses the true spin; the misreading is added when the stroke is played
      const ctx = { y: c.p[1], dist, inSpeed, inTop: inS.top };
      for (const [name, S] of Object.entries(SHOTS)) {
        if (S.needs && !S.needs(ctx)) continue; yield;
        const kind = S.as || name, long = rb === RUBBER.long; if (long && !['chop', 'push', 'block'].includes(kind)) continue;
        const pace = lerpPace(lv.pace, S.sp), base = tryShot(c, rb, S, 0, dirZ, pace, lv, side, K, stretch, me);
        if (!base || base.pIn < 0.25) continue;
        for (const [zone, tx0] of Object.entries(TARGETS)) {
          const tx = sim.right(1 - i) * tx0;                                    // zone on the opponent's side in world x
          const r = zone === 'mid' ? { ...base, tx } : tryShot(c, rb, S, tx, dirZ, pace, lv, side, K, stretch, me, base.pIn); if (!r) continue;
          const press = pressure(sim, i, r, c), spin = spinClass(r.out.top), weak = mem.rate(zone, spin) - 0.2;
          let val = r.pIn * (0.35 + press * (0.5 + st.risk) * mem.gain) - (1 - r.pIn) * (1.75 - 0.6 * st.risk + 0.9 * (1 - Math.min(1, mem.gain)));
          val += (st.like[kind] || 0) + (name === 'sideloop' ? st.like.sideloop ?? -0.16 : 0) + (st.contact[c.name] || 0) + weak * 0.55 * lv.pace;
          if (name === 'lob' && stretch < 0.35) val -= 0.2;                        // lobbing is for emergencies
          if (side === 'fh') val += st.fhPref * 0.3; val -= stretch * 0.12;
          val -= (mem.used[name + zone] || 0) * (0.05 + (st.variety || 0));                              // do not become readable
          cands.push({ name, kind, side, zone, c, r, press, val, stand, stretch });
        }
      }
    }
  }
  if (!cands.length) return emergency(sim, i);
  cands.sort((a, b) => b.val - a.val);
  let pick = cands[0]; const T = lv.temp; { let tot = 0; const w = cands.slice(0, 8).map((c) => { const x = Math.exp((c.val - cands[0].val) / T); tot += x; return x; }); let u = rng.next() * tot; for (let k = 0; k < w.length; k++) { u -= w[k]; if (u <= 0) { pick = cands[k]; break; } } }
  for (const k of Object.keys(mem.used)) mem.used[k] *= 0.75; mem.used[pick.name + pick.zone] = (mem.used[pick.name + pick.zone] || 0) + 1;
  const seen = new Set(), top = []; for (const c of cands) { const k = c.name + c.zone; if (seen.has(k)) continue; seen.add(k); top.push(c); if (top.length >= 4) break; }
  if (!top.includes(pick)) top[top.length - 1] = pick;
  return { ...pick, thoughts: top.map((c) => ({ text: `${c.side === 'fh' ? '正手' : '反手'}${label(c)} → ${ZONE_CN[c.zone]}`, pIn: c.r.pIn, press: c.press, val: c.val, picked: c === pick })), reason: explain(pick, mem) };
}
const ZONE_CN = { fh: '正手位', mid: '中路', bh: '反手位' };
const label = (c) => (c.name === 'float' ? '削不转' : c.name === 'sideloop' ? '侧拐弧圈' : SHOT_CN[c.kind]);
const lerpPace = (p, sp) => (sp > 7 ? 1 - (1 - p) * 0.75 : 1);

function explain(p, mem) {
  const a = [], w = mem.weakest();
  if (w && w.rate > 0.3 && w.key.startsWith(p.zone)) a.push(`你${ZONE_CN[p.zone]}已失误 ${Math.round(w.rate * 100)}%`);
  if (mem.gain < 0.6) a.push('你防得稳，先拼稳定'); if (p.press > 0.6) a.push('你来不及到位'); else if (p.press < 0.25) a.push('先稳一板');
  if (p.stretch > 0.6) a.push('自己被调动，勉强救球'); if (p.name === 'float') a.push('混一板不转'); if (p.c.name === 'rise') a.push('抢上升期');
  return a.join('，') || '常规相持';
}

/** The practice partner: plays whatever comes back to the wanted spot with the wanted stroke, same physics, no tricks. */
export function* partner(sim, i, t) {
  const me = sim.P[i], lv = me.level, dirZ = i === 0 ? -1 : 1, rb = RUBBER.inverted, rank = { fall: 0, peak: 0.02, deep: 0.1, rise: 0.12 }, loop = t.shot === 'loop';
  const wanted = { ...SHOTS[t.shot], z: t.z, sp: { loop: 8.4 + 3 * t.k, drive: 7 + 3.4 * t.k, push: 4.8 + 0.7 * t.k }[t.shot], top: { loop: 3000 + 1300 * t.k, drive: 1300 + 900 * t.k, push: -1700 - 700 * t.k }[t.shot] };
  const plans = [[t.shot, wanted], [loop ? 'loop' : 'drive', { ...SHOTS.drive, z: t.z, sp: 7.2, top: loop ? 2400 : 1400 }], ['block', { ...SHOTS.block, z: 1 }], ['push', { ...SHOTS.push, z: 1 }], ['lob', { ...SHOTS.lob, needs: null }]];
  for (const [kind, S] of plans) {
    let best = null;
    for (const c of contactOptions(sim.plan)) {
      const d = Math.abs(c.p[2]) - TABLE.halfLength; if (kind === 'push' && spinParts(c.v, c.w).top > 700) continue; yield;
      for (const side of ['fh', 'bh']) {
        const stand = sim.standFor(i, c.p, side), need = Math.hypot(stand[0] - me.x, stand[1] - me.z), late = need - sim.canCover(lv.vmax, Math.max(0, c.t - sim.time - lv.react)) - sim.K.REACH; if (late > 0.12) continue;
        const r = tryShot(c, rb, S, t.x, dirZ, 1, lv, side, sim.K, 0, me); if (!r || r.pIn < 0.8) continue;
        const cost = (rank[c.name] || 0) + need * 0.25 - r.pIn * 0.5 + Math.abs(r.tx - r.L.x) + (loop ? Math.abs(d - 0.9) * 0.1 : 0); if (!best || cost < best.cost) best = { cost, name: kind, kind, side, zone: 'mid', c, r, press: 0, val: 0, stand, stretch: 0, thoughts: [], reason: '' };
      }
    }
    if (best) return best;
  }
  return emergency(sim, i);
}
/** Launch + racket movement + success chance for one idea. */
const phi = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), q = 0.3989423 * Math.exp(-x * x / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - q : q; };
function tryShot(c, rb, S, tx, dirZ, pace, lv, side, K, stretch, me, pHint = null) {
  const high = c.p[1] > 1.12 ? 1.1 : 1, L = solveLaunch(c.p, tx, S.z * dirZ, S.sp * pace * high * (S.sp > 5.5 ? K.BALL ?? 1 : 1), S.top * pace * (K.SPIN ?? 1) * (S.top > 0 ? K.BALL ?? 1 : 1), S.side * (tx >= 0 ? -1 : 1) * (K.SPIN ?? 1), dirZ, { minClear: S.clear, high: !!S.high });
  if (!L || !L.ok) return null;
  const inv = inverseImpact(c, L.v, L.w, rb), speed = len(inv.V), vmax = lv.racket * (side === 'fh' ? 1 : 0.85) * (1 - 0.3 * Math.min(1, stretch));
  if (speed > vmax) { const k = vmax / speed; inv.V = inv.V.map((v) => v * k); }
  const o = impact(c, inv.n, inv.V, rb); if (!o) return null;
  const hd = hardness(c, stretch), sig = faceSigma(lv, speed / vmax, stretch, side) * D * hd, right = unit(cross([0, 1, 0], inv.n));
  // chance of landing it: how far one standard error of face angle, swing speed and spin reading moves the ball (over the net / past the end)
  const a = arc(c.p, o.v, o.w), z = a.z * dirZ; if (!landsIn(a, dirZ, 0.01)) return null;
  let vz = 1e-4, vc = 1e-5;
  for (const k of [0, 1, 2]) {
    const n = k === 0 ? rotAxis(inv.n, right, sig) : inv.n, V = k === 1 ? inv.V.map((q) => q * (1 + lv.speed * hd)) : inv.V, w = k === 2 ? c.w.map((q) => q * (1 + lv.read * Math.sqrt(hd))) : c.w;
    const x = impact({ v: c.v, w }, n, V, rb); if (!x) return null; const b = arc(c.p, x.v, x.w); vz += (b.z * dirZ - z) ** 2; if (b.clear > -0.9) vc += (b.clear - a.clear) ** 2; else vc += 0.04;
  }
  const slat = sig * 0.9 * Math.abs(a.z - c.p[2]) * 1.0 + 0.01;
  const p = phi((TABLE.halfLength - z) / Math.sqrt(vz)) * phi(a.clear / Math.sqrt(vc)) * (phi((TABLE.halfWidth - a.x) / slat) - phi((-TABLE.halfWidth - a.x) / slat));
  return { L: { v: o.v, w: o.w, x: a.x, z: a.z, t: a.t, s: a.s }, inv, pIn: p, out: spinParts(o.v, o.w), speed: len(o.v), racket: speed, tx, rb };
}
/** An easy ball is played almost safely, a heavy, fast or far one is where the errors come from. */
export const hardness = (c, stretch) => 0.24 + 0.92 * clamp(0.55 * clamp((len(c.v) - 2.8) / 4.5, 0, 1) + 0.40 * clamp((len(c.w) / RPM - 900) / 3600, 0, 1) + 0.45 * Math.max(0, stretch), 0, 1.1);
export const faceSigma = (lv, effort, stretch, side) => lv.face * (0.75 + 0.55 * clamp(effort, 0, 1.2) ** 2) * (1 + 0.8 * Math.max(0, stretch)) * (side === 'bh' ? 1.08 : 1);

/** 0..1: how unpleasant this ball will be for the opponent. */
function pressure(sim, i, r, c) {
  const opp = sim.P[1 - i], s = { p: [r.L.x, TABLE.height + 0.02, r.L.z], v: r.L.s.v.slice(), w: r.L.s.w.slice() }; bounce(s);
  const vz = Math.abs(s.v[2]) || 1, toEnd = Math.max(0, TABLE.halfLength + 0.25 - Math.abs(r.L.z)) / vz, T = r.L.t + toEnd, xAt = r.L.x + s.v[0] * toEnd;
  const lat = Math.min(Math.abs(xAt - sim.standX(1 - i, 'fh', opp.x)), Math.abs(xAt - sim.standX(1 - i, 'bh', opp.x)));
  const run = clamp((lat - 0.12) / (sim.canCover(opp.human ? sim.K.HUMAN_VMAX : opp.level.vmax, Math.max(0, T - 0.18)) + 0.25), 0, 1.4);
  const time = clamp((0.62 - T) / 0.4, 0, 1), spin = clamp(Math.abs(r.out.top) / 5000, 0, 1) * 0.6 + clamp(Math.abs(r.out.side) / 2500, 0, 1) * 0.25;
  const high = clamp((s.v[1] - 2.6) / 1.5, 0, 1) * clamp(1.2 - vz / 8, 0, 1);                                           // slow high ball = a present
  const short = Math.abs(r.L.z) < 0.55 && s.v[1] < 2 ? 0.18 : 0;
  return clamp(0.42 * run + 0.38 * time + 0.22 * spin + short - 0.45 * high, 0, 1);
}
function emergency(sim, i) {                                                  // nothing reachable: run and stretch for the latest contact
  const o = contactOptions(sim.plan); if (!o.length) return null;
  const c = o[o.length - 1], me = sim.P[i], side = (c.p[0] - me.x) * sim.right(i) > 0 ? 'fh' : 'bh';
  return { name: 'miss', kind: 'block', side, zone: 'mid', c, r: null, press: 0, val: -1, stand: sim.standFor(i, c.p, side), stretch: 2, thoughts: [], reason: '够不着了' };
}

/** Play the chosen stroke: racket movement for the spin the AI THINKS it sees + motor noise, then the true impact. */
export function execute(sim, i, d, ball) {
  const me = sim.P[i], lv = skill(me), rng = sim.rng, dirZ = i === 0 ? -1 : 1; if (!d.r) return null;
  const S = d.r, read = sim.spinRead(i) * Math.sqrt(hardness(ball, d.stretch)), wSeen = ball.w.map((w) => w * (1 + read));
  const inv = inverseImpact({ v: ball.v, w: wSeen }, S.L.v, S.L.w, S.rb), speed = len(inv.V);
  const hd = hardness(ball, d.stretch), sig = faceSigma(lv, speed / lv.racket, d.stretch, d.side) * D * hd, right = unit(cross([0, 1, 0], inv.n));
  let n = rotAxis(inv.n, right, rng.gauss(0, sig)); n = rotAxis(n, [0, 1, 0], rng.gauss(0, sig * 0.9));
  const V = inv.V.map((v) => v * (1 + rng.gauss(0, lv.speed * hd))), o = impact(ball, n, V, S.rb);
  return o && { v: o.v, w: o.w, n, V };
}

/** Choose a serve. */
export function chooseServe(sim, i) {
  const me = sim.P[i], lv = me.level, rng = sim.rng, dirZ = i === 0 ? -1 : 1, kind = rng.weighted(me.style.serves), mem = me.memory;
  const zones = Object.entries(TARGETS).map(([z]) => [z, 0.5 + 2 * mem.rate(z, 'back')]), zone = rng.weighted(zones), k = sim.right(1 - i), tx = TARGETS[zone] * k * 0.85;
  const cfg = { underShort: [-3000, 0, 0.5, 0.1], sideUnder: [-1700, 2100, 0.72, 0.25], topLong: [2600, 0, 1.18, 1], sideTop: [1300, 2300, 0.95, 0.6], noSpin: [-150, 0, 0.55, 0.15] }[kind];
  const q = 0.55 + 0.45 * lv.pace, q0 = sim.servePos(i), p = [q0[0], q0[1] + 0.07, q0[2]], side = cfg[1] * (rng.chance(0.75) ? 1 : -1) * k;
  const s = solveServe(p, tx, cfg[2], cfg[0] * q * (sim.K.SPIN ?? 1), side * q * (sim.K.SPIN ?? 1), dirZ, cfg[3] * lv.pace);
  return s && { ...s, kind, zone, p, label: `发${SERVE_CN[kind]} → ${ZONE_CN[zone]}` };
}
