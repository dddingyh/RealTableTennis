// Table tennis rally simulation: ball, referee, footwork, the human's phone stroke and the AI. DOM-free and deterministic for a given seed.
//
// Time: `time` is SIM time. step(realDt) advances timeScale * realDt (and briefly slows down while the ball waits for swing data that is on its way).
// Human stroke input (swing): the phone reports the racket's real velocity V and face normal n at the peak of the swing. The engine
//   1. checks the timing against the ideal contact, corrected for the player's personal rhythm (display + network + habit),
//   2. finds the face angle that would make THIS swing land (solveFace) and turns the player's face toward it by ASSIST (0 = raw physics, 1 = always lands),
//   3. runs the ordinary racket-ball impact. Spin, speed, net balls and long balls are results of the physics, never scripted.
import { TABLE, BALL } from '../config.js';
import { stepBall, clone, bounce } from '../physics/ball.js';
import { impact, inverseImpact, RUBBER } from '../physics/racket.js';
import { solveFace, solveServe, solveLaunch, spinParts, arc, landsIn } from '../physics/solve.js';
import { len, clamp, lerp, lerp3, mul, unit, fromAngles, elevation, headingX } from '../physics/vec.js';
import { RNG } from './rng.js';
import { STYLES, LEVELS, COACH, DRILLS } from './styles.js';
import { Memory, decide, partner, execute, chooseServe, spinClass } from './ai.js';

const D = Math.PI / 180, H = 1 / 240;
export const DEFAULTS = Object.freeze({
  timeScale: 0.80,              // the same all the time, nothing is ever slowed down. Below ~0.7 gravity looks wrong; at 1 the balls of the higher levels are too fast for a living room
  BALL: 0.87,                   // speed of the opponent's drives and loops, 1 = as his level could play them
  ASSIST: 0.94,                 // 0 raw .. 1 the face is always corrected
  T_PERFECT: 55, T_MISS: 300,      // real ms around the player's rhythm
  BIAS0: 90, BIAS_MIN: -80, BIAS_MAX: 320, BIAS_RATE: 0.06,
  AIM_X: 0.56, PULL: 0.22,                      // metres at the far end for a full diagonal; sideways drift of a mistimed ball
  BRUSH_FREE: 17,                               // deg between swing and face that count as a plain hit; more is a sideways brush
  SWEEP: 50, SPREAD: 35, CENTER_RATE: 0.06,     // deg: people sweep across the body (measured on a real phone: forehand ~50 deg to one side, backhand to the other); direction = deviation from the own habit
  HARD: 0.34,                   // how much a heavy, fast or far ball weakens the assist (this is what makes attacking worthwhile, for both sides)
  RAW_PITCH_MAX: 13, POWER_GAIN: 1.0, VMAX_SWING: 13,
  HUMAN_VMAX: 3.0, HUMAN_REACT: 0.18, LUNGE: 1.25, ACC: 16, REACH: 0.34,
  SCORE_TO: 11, FEED_EVERY: 1.5,
});

// The toss: about 80 cm up and down again at its natural speed. The moment to swing is a little before it is at `hit` (the ball is about chest high then): the news of the swing
// needs ~0.1 s, and by then the ball is there, where the racket meets it. Nobody swinging, it is caught at `floor`.
const down = (y) => (3.95 + Math.sqrt(3.95 ** 2 - 4 * 4.905 * y)) / 9.81;
export const TOSS = { v: 3.95, hit: 0.07, floor: -0.22, T: down(0.07), cue: (timeScale) => down(0.07) - 0.135 * timeScale, high: (t) => 3.95 * t - 4.905 * t * t };

export class Sim {
  constructor(o = {}) {
    this.K = { ...DEFAULTS, ...(o.tuning || {}) }; this.rng = new RNG(o.seed ?? 1); this.mode = o.mode || 'match';      // match | feed | demo
    this.time = 0; this.real = 0; this.events = []; this.ball = null; this.plan = null; this.phase = 'ready'; this.phaseT = 0.8;
    this.score = [0, 0]; this.games = [0, 0]; this.server = o.server ?? 0; this.rally = 0; this.paused = false; this.feedCfg = o.feed || { spin: 'mix', speed: 0.5 }; this.streak = this.best = 0; this.want = null; this.turn = 0;
    this.P = [0, 1].map((i) => ({
      i, human: i === 0 && this.mode !== 'demo', hand: (o.hands || [])[i] || 'R', x: 0, z: i ? -1.9 : 1.9, vx: 0, vz: 0, tx: 0, tz: i ? -1.9 : 1.9,
      style: STYLES[(o.styles || ['looper', 'looper'])[i]] || STYLES.looper, level: LEVELS[(o.levels || [2, 2])[i]] || LEVELS[2], memory: new Memory(), idea: null, stroke: null, moveAt: 0,
    }));
    for (const p of this.P) { p.tx = p.x = this.homeX(p.i); p.tz = p.z = (p.i ? -1 : 1) * this.homeZ(p.i); }
    this.human = { bias: this.K.BIAS0, aim: null, pending: null, preAt: -9, side: null, shots: [] };
    this.recenter(); this.stats = { swings: 0, hits: 0, landed: 0, whiffs: 0, balls: 0 };
  }
  // ------------------------------------------------------------------ small helpers
  emit(type, d = {}) { this.events.push({ ...d, type, t: this.time }); }
  drainEvents() { const e = this.events; this.events = []; return e; }
  right(i) { return (i === 0 ? 1 : -1) * (this.P ? (this.P[i].hand === 'L' ? -1 : 1) : 1); }     // world x of player i's forehand side
  /** Practice item in feed mode, null = free feeding. */
  get drill() { return this.mode === 'feed' ? DRILLS[this.feedCfg.drill] || null : null; }
  homeZ(i) { const dr = this.drill; if (dr && dr.home) return dr.home[i]; return i === 0 && this.mode !== 'demo' ? 1.75 : this.P[i].style.homeZ; }
  homeX(i) { const p = this.P[i]; return -this.right(i) * (0.16 + (p.human ? 0 : p.style.homeX)) + (p.human ? 0 : p.memory.placeX * 0.35); }
  standX(i, side, x) { return x + this.right(i) * (side === 'fh' ? 0.5 : -0.08); }              // where the racket naturally meets the ball when standing at x
  standFor(i, p, side) { return [p[0] - this.right(i) * (side === 'fh' ? 0.5 : -0.08), p[2] + (i === 0 ? 1 : -1) * 0.28]; }
  canCover(vmax, t) { const acc = this.K.ACC, ta = vmax / acc; return t <= 0 ? 0 : t < ta ? 0.5 * acc * t * t : 0.5 * acc * ta * ta + vmax * (t - ta); }
  /** Where the ball is held before the toss: in the hand of the player who walks up to the table, then at the serving place. */
  serveSpot(i) { const b = this.servePos(i), p = this.P[i]; if (p.human) return b; const r = this.right(i), f = i ? 1 : -1, w = clamp(1.4 - Math.hypot(p.x - (b[0] - r * 0.30), p.z + f * 1.76) / 0.25, 0, 1); return lerp3([p.x + r * 0.22, 0.92, p.z + f * 0.30], b, w); }
  servePos(i) { return [-this.right(i) * 0.22, 0.92, (i === 0 ? 1 : -1) * 1.64]; }
  spinRead(i) { return this.P[i].read || 0; }

  // ------------------------------------------------------------------ main loop
  step(realDt) {
    if (this.paused) return;
    const rate = this.K.timeScale; this.real += realDt;
    this.acc = (this.acc || 0) + realDt * rate;
    while (this.acc >= H) { this.acc -= H; this.tick(H); }
  }
  tick(dt) {
    this.time += dt; this.phaseT -= dt;
    this.move(dt);
    if (this.phase === 'ready') { if (this.phaseT <= 0) this.beginServe(); return; }
    if (this.phase === 'serve') return this.tickServe(dt);
    if (this.phase === 'over') return;
    if (this.ball) {
      const e = stepBall(this.ball, dt, () => this.rng.next());
      if (e) this.referee(e);
      if (this.ball && this.phase === 'rally') this.strokes();
      if (this.ball && this.phase === 'rally' && (Math.abs(this.ball.p[2]) > 6 || Math.abs(this.ball.p[0]) > 5 || this.time - this.lastHit > 5)) this.referee({ type: 'floor', pos: this.ball.p.slice() });
    }
    if (this.phase === 'point' && this.phaseT <= 0 && !this.waiting) this.nextPoint();
  }

  // ------------------------------------------------------------------ serve
  beginServe() {
    for (const p of this.P) { p.idea = null; p.stroke = null; p.tx = this.homeX(p.i); p.tz = (p.i ? -1 : 1) * this.homeZ(p.i); }
    { const p = this.P[this.server], b = this.servePos(p.i); if (!p.human) { p.tx = b[0] - this.right(p.i) * 0.30; p.tz = Math.sign(b[2]) * 1.76; } }                                       // whoever serves stands at the table, also a defender
    this.plan = null; this.rally = 0; this.human.pending = null;
    const solo = this.mode === 'feed' && (this.feedCfg.serveOnly || (this.drill && this.drill.serve)); if (solo) this.server = 0;
    if (this.mode === 'feed' && !solo) { this.phase = 'rally'; this.feed(); return; }
    this.phase = 'serve'; this.tossT = 0; this.toss = null; this.armed = null; this.tossClock = -1; const s = this.server;
    this.serveIdea = this.P[s].human ? null : chooseServe(this, s);
    this.tossAt = this.P[s].human ? Infinity : 0.9; this.ball = { p: this.servePos(s), v: [0, 0, 0], w: [0, 0, 0] };
    this.emit('serve-ready', { by: s, idea: this.serveIdea && this.serveIdea.label });
  }
  /** Human serve, step 1: the racket lifts the ball. Step 2 is any swing while it is in the air. Not hit = caught, no fault. */
  tossUp(demo = false) { if (this.demo && !demo) return; if (this.phase === 'serve' && this.server === 0 && this.P[0].human && (this.toss === null || this.toss === undefined) && this.tossT > 0.25 && !this.paused) { this.toss = this.tossT; this.armed = null; this.tossHit = null; this.emit('toss', {}); } }
  tickServe(dt) {                                                      // both serve the same way: palm, a real toss well above head-of-racket height, struck on the way down at about net height
    const s = this.server, me = this.P[s], base = this.serveSpot(s); this.tossT += dt;
    if (!me.human) {
      if (!this.serveIdea) this.serveIdea = chooseServe(this, s); if (Math.abs(me.x - me.tx) + Math.abs(me.z - me.tz) > 0.1 && this.tossT < 4) this.tossAt = Math.max(this.tossAt, this.tossT + 0.4); const t = this.tossT - this.tossAt, y = t > 0 ? TOSS.high(t) : 0; this.tossClock = t; this.ball.p = [base[0], base[1] + Math.max(0, y), base[2]];
      if (t > 0.35 && y <= TOSS.hit && this.serveIdea) { const q = this.serveIdea; this.ball = { p: q.p.slice(), v: q.v.slice(), w: q.w.slice() }; this.launched(s, 'serve', 'fh', { n: unit([q.v[0], q.v[1] + 2, q.v[2]]), V: q.v.map((c) => c * 0.6) }, { label: q.label, zone: q.zone }); }
      return;
    }
    if (this.demo && (this.toss ?? null) === null && this.tossT > 0.5) { this.tossUp(true); this.armed = { sw: this.demo, sp: len(this.demo.V), dt: 0 }; }
    if (this.toss === null || this.toss === undefined) { this.tossClock = -1; this.ball.p = base.slice(); return; }
    const t = this.tossClock = this.tossT - this.toss, y = TOSS.high(t); this.ball.p = [base[0], base[1] + (t < 0.3 ? Math.max(0, y) : y), base[2]];
    if (t >= TOSS.cue(this.K.timeScale) && this.tossHit === null) this.tossHit = this.real; if (this.armed && t > 0.35 && y <= TOSS.hit) { const q = this.armed; this.armed = null; this.humanServe(q.sw, q.dt); return; }
    if (y < (this.real - this.human.preAt < 0.25 ? TOSS.floor - 0.12 : TOSS.floor) && t > 0.35) { this.toss = null; this.emit('caught', {}); }
  }
  /** dt: real ms between the swing and the moment the falling ball is at the right height, null = unknown */
  humanServe(sw, dt = null) {
    const V = this.swingVelocity(sw), sp = len(V), up = Math.sin(elevation(V)), latV = sw.V ? sw.V[0] / (len(sw.V) || 1) * 0.6 : 0, p = this.ball.p.slice(), r = this.right(0);
    // how hard and which way the hand really moved decides the serve: fast = long and quick, downward = backspin, sideways = sidespin; a hit while the ball drops is cleaner
    const raw = sw.V ? len(sw.V) : 3 + 6 * (sw.power ?? 0.5), pace = clamp((raw - 1.2) / 6, 0.12, 1), aim = sw.kind ? sw.aim || 0 : this.aimOf(sw, this.sideOf(sw, 'fh')), dn = sw.V ? sw.V[1] / (raw || 1) : up, clean = dt !== null && Math.abs(dt) <= 120, good = clean ? 1.08 : dt === null || Math.abs(dt) <= 260 ? 0.97 : 0.86;
    const back = dn < -0.22, spin = (1500 + 3000 * pace) * good, top = back ? -spin * clamp(-dn * 1.7, 0.5, 1) : spin * clamp(0.5 + dn * 1.3, 0.25, 1), side = clamp(latV / 0.6, -1, 1) * (500 + 1900 * pace), q = clamp((back ? pace * 0.55 : pace) * good, 0.05, 1);
    const depth = clamp(back ? 0.5 + 0.55 * pace : 0.7 + 0.55 * pace, 0.45, 1.24), tx = clamp(aim * 0.55 + this.rng.gauss(0, 0.04), -0.64, 0.64);
    const s = solveServe(p, tx, depth, top, side, -1, q) || solveServe(p, tx, 0.95, 300, 0, -1, 0.4) || solveServe(this.servePos(0), 0, 0.9, 300, 0, -1, 0.4); if (!s) return;
    const label = back ? (Math.abs(side) > 1100 ? '侧下旋' : '下旋') + (pace < 0.55 ? '短球' : '长球') : (Math.abs(side) > 1100 ? '侧上旋' : '') + (q > 0.6 ? '急长球' : Math.abs(side) > 1100 ? '' : '平快球');
    this.ball = { p, v: s.v, w: s.w }; this.stats.swings++;
    this.launched(0, 'serve', aim * r > 0 ? 'fh' : 'fh', { n: sw.n || unit([0, 0.2, -1]), V }, { timing: clean || dt === null ? 'perfect' : dt < 0 ? 'early' : 'late', timingMs: dt || 0, label, clean });
  }

  // ------------------------------------------------------------------ after every hit
  launched(by, kind, side, racket, extra = {}) {
    const b = this.ball, sp = spinParts(b.v, b.w), p = this.P[by], prev = this.lastShot;
    this.answered = prev && prev.by !== by && kind !== 'serve' && prev.zone ? { by: 1 - by, zone: prev.zone, spin: spinClass(prev.top), press: prev.press || 0 } : null;
    this.phase = 'rally'; this.lastHit = this.time; this.lastBy = by; this.serveFlight = kind === 'serve'; this.serveReturn = kind === 'serve';
    this.bounces = [0, 0]; this.cord = false; this.netted = false; if (kind !== 'serve' || !this.rally) this.rally++;
    p.stroke = { t: this.time, p: b.p.slice(), n: racket.n, V: racket.V, side, kind };
    const shot = { by, kind, side, speed: len(b.v), top: sp.top, side_: sp.side, spin: sp.total, pos: b.p.slice(), ...extra };
    this.lastShot = shot; this.emit('hit', shot);
    this.human.pending = null; p.idea = null; p.thinking = null;
    const home = this.homeX(by); p.tx = home; p.tz = (by ? -1 : 1) * this.homeZ(by); p.moveAt = this.time + 0.12;
    this.makePlan(1 - by);
  }
  /** Predict the ball for the receiver (with the real physics): path after the bounce on his side and the comfortable contact. */
  /** after: the ball has just clipped the edge on `to`'s side and is on its new, unforeseen way. */
  makePlan(to, after = false) {
    const s = clone(this.ball), sgn = to === 0 ? 1 : -1, path = [], bn = [0, 0]; let t = this.time, live = after, tb = after ? t : null, out = false; const serve = this.serveFlight;
    for (let k = 0; k < 900; k++) {
      const e = stepBall(s, H, null, true); t += H;
      if (e) {
        if (e.type === 'floor') { if (!live) out = true; break; }
        if (e.type === 'net') { if (!e.cord) { out = true; break; } }
        if (e.type === 'table') {
          const side = e.side; bn[side]++;
          if (side === to) { if (live) break; if (serve && !bn[1 - to]) { out = true; break; } live = true; tb = t; this.land = e.pos; }
          else if (!serve || bn[side] > 1) { out = true; break; }
        }
      }
      if (live && (path.length === 0 || k % 2 === 0)) path.push({ t, p: s.p.slice(), v: s.v.slice(), w: s.w.slice() });
      if (live && (Math.abs(s.p[2]) > 4.4 || s.p[1] < 0.35)) break;
    }
    const me = this.P[to]; me.danger = 0; this.stats.balls += to === 0 && live ? 1 : 0;
    if (!live) { this.plan = { to, out: true, tEnd: t }; return; }
    const tEnd = path[path.length - 1].t; let ideal = path[0], bc = 1e9;
    // where to take it: near the table normally; further back when standing back or when the ball is hard (more time); high up when it sits up to be smashed
    const peak = path.reduce((a, q) => Math.max(a, q.p[1]), 0), fast = Math.abs(path[0].v[2]), zp = clamp(Math.max(1.52, Math.abs(me.tz) - 0.28) + 0.55 * clamp((fast - 7.5) / 4, 0, 1), 1.52, 3.3), yp = peak > 1.2 && fast < 6.6 ? Math.min(peak - 0.03, 1.4) : 1.0;
    for (const q of path) {                                         // human: around the end of the table, near the top of the bounce, not on the rise right after the bounce
      const z = q.p[2] * sgn, c = Math.abs(q.p[1] - yp) * 1.2 + Math.max(0, zp - 0.22 - z) * 0.9 + Math.max(0, z - zp - 0.23) * 1.1 + (q.t - tb < 0.07 ? 0.5 : 0) + Math.max(0, 0.2 - (tEnd - q.t)) * 6;   // short balls: leave time before the second bounce
      if (c < bc) { bc = c; ideal = q; }
    }
    this.plan = { to, path, tb, tIdeal: ideal.t, ideal, tEnd, tFirst: tb + 0.03, peak };
    // whoever has just given a slow, high ball knows what is coming: he leaves the table at once and defends from mid or far distance
    const giver = this.P[1 - to], danger = serve ? 0 : clamp((peak - 1.06) / 0.28, 0, 1) * clamp((7.4 - fast) / 3, 0, 1); giver.danger = danger; if (danger > 0.3) { giver.tz = -sgn * (this.homeZ(1 - to) + 0.45 + 1.15 * danger); giver.moveAt = this.time + 0.1; this.emit('retreat', { by: 1 - to, danger }); }
    if (this.mode === 'feed' && to === 1 && !(this.drill && this.drill.rally)) { this.plan = null; return; }                              // the ball machine does not play back
    if (me.human) {
      // The swing of a real arm arrives a little after the best moment, a fast ball is then a metre further: feet go to where this player usually meets it, not to the ideal point.
      const tm = Math.min(ideal.t + (this.human.lag || 0), tEnd - 0.02); let meet = ideal; for (const q of path) if (Math.abs(q.t - tm) < Math.abs(meet.t - tm)) meet = q; this.plan.meet = meet;
      const side = this.pickSide(ideal), st = this.standFor(0, meet.p, side); this.plan.side = side;
      me.tx = clamp(st[0], -2.2, 2.2); me.tz = clamp(st[1], 1.05, 4); me.moveAt = this.time + this.K.HUMAN_REACT;
    } else {
      me.read = this.rng.gauss(0, me.level.read) * (serve ? 1.1 : 1);
      me.x0 = me.x; me.thinking = this.mode === 'feed' ? partner(this, to, this.nextTarget()) : decide(this, to); me.thinkUntil = this.time + me.level.react * 0.9;
    }
  }
  /** Spread the AI's planning over its reaction time: a couple of ideas per tick, finished when it starts to move. */
  think(p) {
    let r, n = 1; do { r = p.thinking.next(); } while (!r.done && (this.time >= p.thinkUntil || --n > 0));
    if (!r.done) return; p.thinking = null; const d = p.idea = r.value;
    if (d) { p.tx = d.stand[0]; p.tz = d.stand[1]; p.moveAt = p.thinkUntil; this.emit('idea', { by: p.i, kind: d.kind, thoughts: d.thoughts, reason: d.reason }); }
  }
  pickSide(q) { if (this.mode === 'feed' && this.want) return this.want;                                                     // wide balls have a natural side; near the body the side the phone is held on decides
    const h = this.human, rel = (q.p[0] - lerp(this.P[0].x, this.homeX(0), 0.5)) * this.right(0);
    if (rel > -0.15 && rel < 0.42 && h.side && this.real - h.sideAt < 0.5) return h.side;
    return rel > 0.12 ? 'fh' : 'bh';
  }

  // ------------------------------------------------------------------ strokes
  strokes() {
    const pl = this.plan; if (!pl || pl.out) return; const me = this.P[pl.to];
    if (me.thinking) this.think(me);
    if (!me.human) { const d = me.idea; if (d && this.time >= d.c.t - H / 2) this.aiHit(pl.to, d); return; }
    const h = this.human; if (this.demo && this.time >= pl.tIdeal && !h.pending) { const d = this.demo; h.pending = { V: d.V, n: d.n, aim: d.aim || 0, demo: true, dt: 0, raw: 0, sp: len(d.V), tWant: this.time }; }
    const s = h.pending; if (!s) return;
    if (this.time >= pl.tFirst && this.time >= Math.min(pl.tIdeal, s.tWant)) this.humanHit(s);
  }
  aiHit(i, d) {
    const me = this.P[i]; me.idea = null; const gap = Math.hypot(d.stand[0] - me.x, d.stand[1] - me.z) - this.K.REACH;
    if (!d.r || gap > 0.16) { this.plan = null; me.stroke = { t: this.time, p: d.c.p, n: unit([0, 0.2, i ? 1 : -1]), V: [0, 1, i ? 2 : -2], side: d.side, kind: 'miss' }; this.emit('whiff', { by: i, reason: 'reach' }); return; }
    d.stretch = Math.max(d.stretch, clamp(gap / this.K.REACH + 1, 0, 1.4));
    const o = execute(this, i, d, this.ball); if (!o) { this.plan = null; return; }
    this.ball.v = o.v; this.ball.w = o.w; this.launched(i, d.kind, d.side, o, { zone: d.zone, name: d.name, pIn: d.r.pIn, press: d.press });
  }
  /** Forget the learned swing directions (after re-centring the phone). */
  recenter() { const r = this.right(0), K = this.K; this.human.aim = { fh: { c: -r * K.SWEEP, s: K.SPREAD, n: 0 }, bh: { c: r * K.SWEEP, s: K.SPREAD, n: 0 } }; this.human.sweep = { fh: -r * K.SWEEP, bh: r * K.SWEEP }; }
  /** Announce that a swing has started (arrives before the swing itself). */
  swingPre() { this.human.preAt = this.real; }
  /** Live phone pose: the side the racket is held on. It decides balls near the body; wide balls have a natural side. */
  setPose(side) {
    const h = this.human; if (!side) { h.side = null; return; } if (h.cand !== side) { h.cand = side; h.candAt = this.real; }
    if (h.side === side) { h.sideAt = this.real; return; } if (h.side && this.real - h.candAt < 0.1) return;             // no flicker
    h.side = side; h.sideAt = this.real; const pl = this.plan;
    if (pl && !pl.out && pl.to === 0 && !h.pending && this.time < pl.tIdeal - 0.32) { pl.side = this.pickSide(pl.ideal); this.P[0].tx = clamp(this.standFor(0, (pl.meet || pl.ideal).p, pl.side)[0], -2.2, 2.2); }
  }
  /**
   * Forehand or backhand. Four hints, none reliable alone on a real phone: which of the player's own two sweep directions the swing is closer to, the side the
   * racket was held on just before, the face that looks forward (the screen of the phone is the forehand side), and the side the ball suggests. The sweep directions are learned, so a phone whose heading has drifted is still read correctly.
   */
  classify(sw, ballSide) {
    const h = this.human, c = h.sweep, psi = headingX([sw.V[0], 0, Math.min(sw.V[2], -0.2)], -1) / D, near = (Math.abs(psi - c.bh) - Math.abs(psi - c.fh)) / Math.max(40, Math.abs(c.bh - c.fh));
    const held = h.side && this.real - (h.sideAt ?? -9) < 0.8 ? (h.side === 'fh' ? 0.35 : -0.35) : 0, face = (h.faceOk ??= 0.4) > 0.1 ? clamp(-sw.n[2] / 0.4, -1, 1) * 0.5 * Math.min(1, h.faceOk * 2) : 0, score = clamp(near, -1, 1) + held + face + (ballSide === 'fh' ? 0.22 : ballSide === 'bh' ? -0.22 : 0); return { side: score >= 0 ? 'fh' : 'bh', sure: Math.abs(score), plain: score - face, psi };
  }
  sideOf(sw, ballSide) {
    if (sw.demo) return ballSide;
    if (!sw.n || !sw.V) return sw.side || ballSide; const h = this.human, q = this.classify(sw, ballSide), c = h.sweep, r = this.right(0); h.sure = q.sure; if (Math.abs(sw.n[2]) > 0.3 && Math.abs(q.plain) > 0.35) h.faceOk = clamp((h.faceOk ?? 0.4) + ((sw.n[2] < 0) === (q.plain > 0) ? 0.06 : -0.12), -0.3, 1);          // the screen is the forehand face; a phone whose heading has drifted too far, or that is held the other way round, loses this vote
    if (q.sure > 0.25) c[q.side] += clamp(q.psi - c[q.side], -45, 45) * 0.10;
    const mid = clamp((c.fh + c.bh) / 2, -55, 55), gap = clamp((c.bh - c.fh) * r, 70, 130); c.fh = mid - r * gap / 2; c.bh = mid + r * gap / 2; return q.side;
  }
  /** The side of the racket that hits, as a unit normal. Edge-on to the table the sign of z says nothing (a wide backhand turns past 90 deg): there the hitting side is the one that leads the motion. */
  face(sw) { const n = sw.n, h = Math.hypot(n[0], n[2]) || 1e-6; if (Math.abs(n[2]) > 0.42 * h || !sw.V) return n[2] > 0 ? mul(n, -1) : n; return n[0] * sw.V[0] + n[2] * sw.V[2] < 0 ? mul(n, -1) : n; }
  swingVelocity(sw) {
    if (sw.V && sw.n) {                                              // real phone swings: mostly a sideways sweep with little lift, the intention is in the closed / open face
      const [x, y, z] = sw.V, raw = len(sw.V) || 1, s = Math.min(9.5, (raw < 5 ? 2.2 + raw * 0.56 : 5 + (raw - 5) * 0.5) * this.K.POWER_GAIN), n = this.face(sw);
      const close = clamp((-elevation(n) - 0.12) / 0.55, 0, 1), lift = y > -0.35 * raw ? raw * (0.36 * close + 0.17 * clamp((raw - 3) / 4, 0, 1)) : 0,                                  // fast swings carry some brush, or they could never stay on the table
         U = [0.3 * x, y + lift, -Math.max(0.35 * raw, Math.hypot(z, 0.75 * x))];
      return mul(unit(U), s);
    }
    if (sw.V) { let V = mul(sw.V, this.K.POWER_GAIN); const s = len(V); if (s > this.K.VMAX_SWING) V = mul(V, this.K.VMAX_SWING / s); if (V[2] > -0.35 * s) V = [V[0], V[1], -0.35 * s]; return V; }
    const pw = sw.power ?? 0.5, T = { loop: [3.2, 4.6, -3.6], drive: [1.4, 2.0, -3.0], push: [0.6, -2.0, -1.5], smash: [1.5, 0.6, -6], short: [0.2, -0.9, -0.5], lob: [1, 4, -1.5] }[sw.kind] || [1.4, 2, -3];
    const g = 0.65 + 0.7 * pw; return [(sw.aim || 0) * 0.8, T[1] * g, T[2] * g];
  }
  /** Sidespin comes from brushing: the hand moves sideways past the ball while the face looks elsewhere. Moving where the face looks is a plain hit. m/s along the face, + = to the right. */
  sideBrush(sw) {
    if (!sw.V || !sw.n) return sw.brush || 0; const n = this.face(sw), d = headingX([sw.V[0], 0, Math.min(sw.V[2], -0.2)], -1) - headingX(n, -1), a = clamp((Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) / D - this.K.BRUSH_FREE) / 22, 0, 1);
    return a * Math.sign(Math.sin(d)) * Math.min(5, 0.85 * len(sw.V));
  }
  aimOf(sw, side) {                                                   // -1..1, + = to the player's right
    if (!sw.V || sw.demo) return sw.aim || 0;
    if (sw.aim !== undefined && !sw.V) return sw.aim; const V = sw.V, n = !sw.n ? [V[0], 0, Math.min(V[2], -0.3)] : this.face(sw);
    const psi = (headingX(n, -1) * 0.45 + headingX([V[0], 0, Math.min(V[2], -0.3)], -1) * 0.55) / D, h = this.human; h.lastPsi = psi;
    if (!sw.n) return clamp(psi / 32, -1.15, 1.15);
    const q = h.aim[side], a = clamp((psi - q.c) / (1.1 * q.s), -1.15, 1.15), k = Math.max(this.K.CENTER_RATE, 1 / (q.n + 5)), d = clamp(psi - q.c, -60, 60);       // learn this player's habit per side
    q.c += d * k; q.s = clamp(q.s + (Math.abs(d) * 1.25 - q.s) * k, 14, 50); q.n++; return a;
  }
  /** A stroke from the phone ({V, n, ageMs}) or keyboard / mouse ({kind, aim, power}). ageMs: how long ago (real ms) the peak of the swing was. */
  swing(sw) {
    if (this.paused || this.feedCfg.look || this.demo) return; const h = this.human; h.preAt = -9;
    if (this.phase === 'serve' && this.server === 0 && this.P[0].human) {
      const V = sw.V, sp = V ? len(V) : 9, up = V ? V[1] / (sp || 1) : 0, air = this.toss !== null && this.toss !== undefined, since = air ? this.tossT - this.toss : -1, log = (r) => { const q = (this.human.serves ||= []); q.push({ r, since: +since.toFixed(2), V, up: +up.toFixed(2) }); if (q.length > 60) q.shift(); };
      // Only a movement towards the table strikes the ball. The lift itself and the hand sinking back after it are no strokes (on a real phone they came as 1-2 m/s "swings" and made every serve limp).
      const f = V ? -V[2] / (sp || 1) : 1, stroke = up < 0.6 && ((sp >= 1.5 && f > 0.3) || (sp > 3.5 && f > -0.15) || (sp > 6 && f > -0.35));
      if (!air) { this.tossUp(); if ((this.toss ?? null) === null) return; if (!stroke) { log('toss'); return; } log('toss+hit'); this.armed = { sw, sp, dt: null }; return; }          // no lift seen: the ball is tossed all the same and this swing strikes it, unless a better timed one follows
      if (!stroke) { log(since < 0.3 ? 'lift' : 'recoil'); return; }
      const dt = (this.tossHit === null ? (since - TOSS.cue(this.K.timeScale)) / this.K.timeScale : this.real - this.tossHit) * 1000 - (sw.ageMs || 0) - (V ? Math.min(80, h.bias) : 45); log('hit'); h.serves[h.serves.length - 1].dt = Math.round(dt);
      if (!this.armed || this.armed.dt === null || Math.abs(dt) < Math.abs(this.armed.dt)) this.armed = { sw, sp, dt }; return;
    }
    const pl = this.plan; if (this.phase !== 'rally') return;
    const ts = this.K.timeScale;
    if (!pl || pl.to !== 0 || pl.out) { this.emit('noball', { reason: pl && pl.out ? 'out' : 'none' }); return; }
    const age = (sw.ageMs || 0) - 0, bias = sw.V ? h.bias : (sw.bias ?? 45);
    // real time between the swing peak and the moment the ball was at the ideal contact
    const raw = (this.time - pl.tIdeal) / ts * 1000 - age, dt = raw - bias;
    this.stats.swings++;
    const old = h.pending, sp = sw.V ? len(sw.V) : 5, r = this.right(0);
    // Sideways to the hitting side with little or nothing toward the table, before the ball is there: that is the take-back. Keep it only as a last resort and wait for the stroke itself.
    if (sw.V && sw.n && (dt < -110 || (dt < -40 && sp < 4)) && -sw.V[2] < 0.3 * sp && sw.V[0] * r * (pl.side === 'fh' ? 1 : -1) > 0.45 * sp) { h.takebacks = (h.takebacks || 0) + 1; if (!old && dt > -this.K.T_MISS) h.pending = { V: [0, 0.12 * sp, -sp], side: pl.side, takeback: true, dt: -60, raw, sp, tWant: pl.tIdeal + 0.07 }; return; }
    if (dt < -this.K.T_MISS) { if (dt > -1.5 * this.K.T_MISS) this.whiff('early', dt); return; }                 // much too early: a backswing or a correction of the hand, not a stroke
    if (dt > this.K.T_MISS || this.time > pl.tEnd) { this.learn(raw, 0.5); this.whiff('late', dt); return; }
        if (old && !old.takeback && !(Math.abs(dt) < Math.abs(old.dt) && sp > 0.6 * old.sp)) return;
    h.pending = { ...sw, dt, raw, sp, tWant: dt < -60 ? pl.tIdeal - 0.015 : this.time };                                   // early: the ball is met at the good spot, and a better swing may still replace this one
  }
  learn(raw, k) { const h = this.human, K = this.K; h.nBias = (h.nBias || 0) + 1; const r = Math.max(K.BIAS_RATE, h.nBias < 5 ? 0.45 : 0) * k; h.bias = clamp(h.bias + clamp(raw - h.bias, -160, 160) * r, K.BIAS_MIN, K.BIAS_MAX); }
  whiff(reason, dt) { this.stats.whiffs++; (this.human.misses ||= []).push({ reason, dt }); if (this.human.misses.length > 200) this.human.misses.shift(); this.P[0].stroke = { t: this.time, p: this.ball.p.slice(), n: [0, 0, -1], V: [0, 1, -3], side: this.plan ? this.plan.side : 'fh', kind: 'miss' }; this.emit('whiff', { by: 0, reason, timingMs: dt }); if (reason === 'late') this.plan = { ...this.plan, out: true }; }

  /** A high ball and a firm swing: put it away. Flat and fast, down into the table; how fast is up to the hand. */
  killShot(b, tx, raw, crisp, rb) {
    const L = solveLaunch(b.p, tx, -1.06, lerp(12, 20.5, clamp((raw - 4.4) / 5.5, 0, 1)) * (crisp ? 1.05 : 0.94), 1100, 0, -1, { minClear: 0.035 }); if (!L || !L.ok) return null;
    const q = inverseImpact(b, L.v, L.w, rb); return { pitch: elevation(q.n), yaw: headingX(q.n, -1), V: q.V, kill: true };
  }
  humanHit(s) {
    if (!s.takeback && !s.demo) this.learn(s.raw, 1);
    if (!s.demo && this.plan) { const l = this.time - this.plan.tIdeal; if (l > -0.12 && l < 0.22) this.human.lag = clamp((this.human.lag ?? 0.04) + (l - (this.human.lag ?? 0.04)) * 0.12, -0.03, 0.15); }
    const K = this.K, me = this.P[0], b = this.ball, pl = this.plan, h = this.human, side = this.sideOf(s, pl.side), rel = (b.p[0] - me.x) * this.right(0), wrong = side !== pl.side && (this.human.sure || 0) > 0.5 && (rel < -0.35 || rel > 0.6), st = this.standFor(0, b.p, pl.side), r = this.right(0);
    const gap = Math.hypot(st[0] - me.x, Math.max(0, Math.abs(st[1] - me.z) - 0.35)), reach = Math.max(0, (gap - 0.2) / K.REACH), stretch = Math.min(2, reach + (wrong ? 0.2 : 0));                 // forehand swing at a backhand ball (or the reverse): possible, but cramped
    // Feet: 0 = in place in time, 1 = just caught at full stretch. Hitting on the run or at arm's length costs pace, spin and control.
    const poor = s.demo ? 0 : clamp(0.9 * reach / K.LUNGE + 0.22 * clamp((Math.hypot(me.vx, me.vz) - 0.8) / 2, 0, 1), 0, 1);
    if (reach > K.LUNGE) { this.whiff('reach', s.dt); this.plan = { ...pl, out: true }; return; }
    const tau = clamp(Math.abs(s.dt) / K.T_MISS, 0, 1), off = clamp((tau - K.T_PERFECT / K.T_MISS) / (1 - K.T_PERFECT / K.T_MISS), 0, 1);
    const V0 = this.swingVelocity(s), aim = this.aimOf(s, side), sgn = side === 'fh' ? -r : r;                       // early = pulled across the body
    let tx = K.AIM_X * Math.tanh(aim * 1.2) / Math.tanh(1.2) + sgn * (s.dt < 0 ? 1 : -1) * K.PULL * off;
    const sp = len(V0), down = V0[1] < -0.25 * sp, depth0 = down ? lerp(0.6, 1.05, clamp((sp - 1) / 4, 0, 1)) : lerp(0.75, 1.08, clamp((sp - 1) / 4, 0, 1));
    const depth = lerp(lerp(depth0, 0.72, off * 0.8), 0.62, poor * 0.75);
    const crisp = Math.abs(s.dt) <= K.T_PERFECT && !wrong && stretch < 0.3, V = mul(V0, (crisp ? 1.16 : (1 - 0.38 * off) * (wrong ? 0.92 : 1)) * (1 - 0.42 * poor)), lim = s.V ? 0.72 : 0.62; tx = clamp(tx + this.rng.gauss(0, 0.20) * poor, -lim, lim);
    const brush = this.sideBrush(s) * (s.takeback ? 0 : 1); if (brush) V[0] += brush;
    const n = s.n ? (this.face(s)) : null, rb = RUBBER[side === 'fh' ? 'tacky' : 'tensor'];
    const rawPitch = n ? elevation(n) : null, raw = s.V ? len(s.V) : s.kind === 'smash' ? 9 : 4, kill = b.p[1] > 1.18 && raw > 4.4 && poor < 0.55; let sol = kill ? this.killShot(b, tx, raw, crisp, rb) : null; sol = sol || solveFace(b, V, rb, tx, depth, -1, clamp(rawPitch ?? 0, -1.1, 1.1));
    const inc = spinParts(b.v, b.w), hard = clamp(0.40 * clamp((len(b.v) - 4.8) / 3.6, 0, 1) + 0.30 * clamp((inc.total - 1800) / 2800, 0, 1) + 0.55 * Math.min(1, stretch) + 0.25 * clamp((0.6 - (this.time - this.lastHit)) / 0.25, 0, 1), 0, 1.2);
    const soft1 = clamp((1 - K.ASSIST) / 0.25, 0.22, 1), A0 = clamp(K.ASSIST * (1 - soft1 * (0.3 * off + K.HARD * hard)), 0, 1), A = (crisp ? lerp(A0, K.ASSIST, 0.6) : A0) * (1 - 0.20 * poor * poor);
    // Incoming sidespin kicks the ball off the racket to the side opposite to its curve. The help takes over only a part of that; the rest is up to the player: play towards the side the ball curves to.
    let kick = 0; if (sol && Math.abs(inc.side) > 500) { const plain = solveFace({ ...b, w: [b.w[0], 0, b.w[2]] }, V, rb, tx, depth, -1, sol.pitch); if (plain) kick = clamp(sol.yaw - plain.yaw, -0.6, 0.6) * (1 - (s.demo ? 1 : K.SIDE_HELP ?? clamp(0.6 + (K.ASSIST - 0.94) * 4, 0, 0.9))); }
    let face, U, errP = 0;
    if (sol) {
      const lm = K.RAW_PITCH_MAX * D, ep = rawPitch === null ? this.rng.gauss(0, 14 * D) : rawPitch - sol.pitch; errP = ep;
      const soft = K.ASSIST > 0.02 ? lerp(ep, lm * Math.tanh(ep / lm), Math.min(1, K.ASSIST * 2)) : ep;
      const jit = this.rng.gauss(0, (1.5 + 6 * off + 5 * Math.min(1, stretch)) * D);                                  // off-centre contact shakes the face
      const yawRaw = n && K.ASSIST < 0.5 ? headingX(n, -1) : sol.yaw;                     // raw mode: the real heading of the racket
      const pitch = sol.pitch + (soft + jit) * (1 - A), yaw = sol.yaw + ((yawRaw - sol.yaw) * (1 - K.ASSIST * 2 > 0 ? 1 - K.ASSIST * 2 : 0)) + this.rng.gauss(0, 3 * D) * off - kick;
      face = fromAngles(pitch, yaw, -1); U = sol.kill ? sol.V : lerp3(V, sol.V, K.ASSIST < 0.02 ? 0 : 1 - (1 - A) * 0.3);          // the pace is reined in more readily than the face: hard swings should not simply fly out
    } else { face = n || unit([0, 0.1, -1]); U = V; }
    const bare = n && impact(b, n, s.V || V0, rb), rawIn = bare ? landsIn(arc(b.p, bare.v, bare.w), -1) : null;             // what the very same swing would have done without any help
    const o = impact(b, face, U, rb) || { v: [0, 0.5, -0.5], w: [0, 0, 0] };
    b.v = o.v; b.w = o.w; const q = spinParts(o.v, o.w); me.x += clamp(st[0] - me.x, -0.12, 0.12); this.stats.hits++;
    const kind = sol && sol.kill ? 'smash' : o.v[2] < -12.5 && Math.abs(q.top) < 2200 && b.p[1] > 1.0 ? 'smash' : q.top > 2600 ? 'loop' : q.top > 700 ? 'drive' : q.top < -700 ? (b.p[2] > 2.2 ? 'chop' : 'push') : sp < 2 ? 'block' : 'flat';
    const timing = Math.abs(s.dt) <= K.T_PERFECT ? 'perfect' : s.dt < 0 ? 'early' : 'late';
    const ld = arc(b.p, o.v, o.w); if (!s.demo) h.shots.push({ sideIn: Math.round(inc.side), landX: +ld.x.toFixed(2), dt: s.dt, age: s.ageMs || 0, raw: s.raw, side, want: pl.side, sure: +(this.human.sure || 0).toFixed(2), held: this.human.side, sweep: Math.round(headingX([(s.V || V0)[0], 0, Math.min((s.V || V0)[2], -0.2)], -1) / D), centers: { ...this.human.sweep }, wrong, crisp, stretch: +stretch.toFixed(2), foot: +(1 - poor).toFixed(2), kind, aim, psi: h.lastPsi, V: s.V || V0, nYaw: n ? headingX(n, -1) : null, nz: s.n ? +s.n[2].toFixed(2) : null, brush: +brush.toFixed(2), sideSpin: Math.round(q.side), inTop: inc.top, facePitch: rawPitch, need: sol && sol.pitch, top: q.top, speed: len(o.v), swing: sp, rawIn, errP: errP / D, hard, phone: !!n, ok: null }); if (h.shots.length > 400) h.shots.shift();
    this.launched(0, kind, side, { n: face, V: U }, { timing, timingMs: s.dt, errPitch: errP / D, assist: errP / D * A, aim, stretch, foot: 1 - poor, wrong, crisp, hard, swing: sp, needPitch: sol ? sol.pitch / D : null, live: !!s.V });
  }

  // ------------------------------------------------------------------ referee
  referee(e) {
    if (this.phase === 'point') { if (e.type !== 'net') this.emit('bounce', { ...e, dead: true }); return; }
    const by = this.lastBy, opp = 1 - by;
    if (e.type === 'side') { this.emit('rim', { pos: e.pos }); return; }                       // the side of the table below the edge does not count: the ball goes on to the floor
    if (e.type === 'net') { this.cord = this.cord || e.cord; this.netted = true; this.emit('net', { cord: e.cord, by, pos: e.pos, hit: e.hit }); if (this.plan) { const w = this.P[opp]; if (e.cord && e.over) { const p = this.human.pending; this.makePlan(opp); this.human.pending = p; } else this.plan = { to: opp, out: true, tEnd: this.time }; if (!(e.cord && e.over)) w.idea = w.thinking = null; } return; }
    if (e.type === 'table') {
      this.bounces[e.side]++; this.emit('bounce', { ...e, by });
      if (this.serveFlight) {
        if (e.side === by && this.bounces[by] === 1 && !this.bounces[opp]) return;
        if (e.side === opp && this.bounces[opp] === 1) { if (this.cord) return this.let_(); this.serveFlight = false; this.good(by); return; }
        if (e.side === by) return this.point(opp, 'serve');
      } else {
        if (e.side === by) return this.point(opp, this.netted ? 'net' : 'own');
        if (this.bounces[opp] === 1) { this.good(by); if (e.edge && this.phase === 'rally' && this.plan) { this.edges = (this.edges || 0) + 1; const p = this.human.pending; this.P[opp].idea = null; this.makePlan(opp, true); this.human.pending = p; } return; }
      }
      return this.point(by, 'winner');                               // second bounce on the receiver's side
    }
    this.emit('bounce', { ...e, by });
    if (this.bounces[opp] >= 1 && !this.serveFlight) this.point(by, 'winner'); else this.point(opp, this.netted ? 'net' : this.serveFlight ? 'serve' : 'out');
  }
  good(by) { if (by === 0) { this.stats.landed++; const q = this.human.shots[this.human.shots.length - 1]; if (q && q.ok === null) q.ok = true; const p = this.P[1]; if (!p.human) p.memory.placeX = lerp(p.memory.placeX, clamp(this.ball.p[0], -0.7, 0.7), 0.15); } this.emit('good', { by }); this.record(by, false); if (this.mode === 'feed' && by === 0) { this.streak++; this.best = Math.max(this.best, this.streak); this.emit('streak', { n: this.streak }); } if (this.mode === 'feed' && by === 0 && !(this.drill && this.drill.rally)) { this.plan = null; this.phase = 'point'; this.phaseT = this.feedCfg.gap ?? 0.5; this.replay = true; } }
  record(replier, failed) {                                         // a player remembers how its last ball was answered
    const inc = this.answered; this.answered = null; if (!inc || inc.by === replier) return; const o = this.P[inc.by]; if (!o.human) { o.memory.note(inc.zone, inc.spin, failed); o.memory.payoff(inc.press, failed); }
  }
  let_() { this.emit('let', {}); this.plan = null; this.phase = 'point'; this.phaseT = 1.0; this.replay = true; }
  point(w, why) {
    if (this.phase === 'point') return; const loser = 1 - w, sh = this.lastShot; this.plan = null; for (const q of this.P) q.idea = q.thinking = null; this.human.pending = null;
    const hs = this.human.shots[this.human.shots.length - 1]; if (hs && hs.ok === null) hs.ok = false;
    if (why !== 'winner') this.record(loser, true); else if (sh && sh.by === w && sh.zone && !this.P[w].human) { this.P[w].memory.note(sh.zone, spinClass(sh.top), true); this.P[w].memory.payoff(sh.press || 0, true); }
    this.phase = 'point'; this.phaseT = this.mode === 'feed' ? this.feedCfg.gap ?? 0.8 : 1.35; this.replay = this.mode === 'feed';
    if (this.mode === 'feed' && loser === 0) this.streak = 0;
    if (this.mode !== 'feed') this.score[w]++;
    const [a, b] = this.score, T = this.K.SCORE_TO, done = this.mode === 'match' && Math.max(a, b) >= T && Math.abs(a - b) >= 2;
    this.emit('point', { winner: w, loser, why, rally: this.rally, score: this.score.slice(), done });
    if (done) { this.games[w]++; this.phase = 'over'; this.emit('over', { winner: w }); }
    if (this.mode === 'demo' && Math.max(a, b) >= T && Math.abs(a - b) >= 2) this.score = [0, 0];
  }
  nextPoint() {
    this.ball = null; if (!this.replay) { const n = this.score[0] + this.score[1], T = this.K.SCORE_TO - 1; if (this.score[0] >= T && this.score[1] >= T ? true : n % 2 === 0) this.server = 1 - this.server; }
    this.replay = false; this.phase = 'ready'; this.phaseT = this.mode === 'feed' ? 0.6 : 0.5;
    if (this.mode === 'feed' && !this.feedCfg.serveOnly && !(this.drill && this.drill.serve)) { const f = this.next = this.makeFeed(); this.P[1].idea = { c: { t: this.time + this.phaseT, p: f.p }, r: { inv: { n: f.n, V: [0, 0, 3] } }, side: 'fh', kind: f.show, stand: [this.P[1].x, this.P[1].z], stretch: 0 }; }
  }
  restart() { this.score = [0, 0]; this.server = 0; this.ball = null; this.plan = null; this.replay = true; this.phase = 'ready'; this.phaseT = 0.8; }

  // ------------------------------------------------------------------ ball machine
  /** Where the next ball of the practice goes: side of the player, world x, depth. Spread 0 = always the same spot. */
  nextTarget() {
    const d = this.drill, c = this.feedCfg, r = this.rng, sp = c.spread ?? 0.3, side = !d.side ? r.pick(['fh', 'bh']) : d.side === 'both' ? (this.turn++ % 2 ? 'bh' : 'fh') : d.side; this.want = side;
    const x = (side === 'fh' ? 0.36 : -0.34) * this.right(0) + r.range(-0.30, 0.30) * sp; return { shot: d.shot, x: clamp(x, -0.64, 0.64), z: clamp((d.z ?? 1.05) + r.range(-0.12, 0.10) * sp, 0.4, 1.22), k: c.speed ?? 0.5, vary: sp };
  }
  /** Works out the next fed ball beforehand, so that the partner can be seen swinging at it. */
  makeFeed(cfg = this.feedCfg) {
    const r = this.rng, k = cfg.speed ?? 0.5, d = this.drill, me = this.P[1]; let p, s, kind = 'drive'; const L = cfg.ball;
    if (L) { this.want = L.want; p = [0, 1.02, -1.8]; s = solveLaunch(p, L.x, L.z, L.sp, L.top, L.side, 1, { minClear: 0.06 }); kind = L.kind; }
    else if (d) {
      const t = this.nextTarget(), [sp, top] = d.ball(k).map((q, i) => (i || q < 5.5 ? q : Math.max(5.2, q * Math.sqrt(this.K.BALL)))); p = [r.range(-0.1, 0.1), 1.02, -(d.home ? Math.min(d.home[1], 2.3) : 1.85) + 0.25]; s = solveLaunch(p, t.x, t.z, sp, top * (1 + r.range(-0.12, 0.12) * t.vary) * (this.K.SPIN ?? 1), 0, 1, { minClear: d.clear ?? 0.07, high: !!d.high }); kind = top < -500 ? 'push' : top > 2600 ? 'loop' : 'drive';
    } else {
      this.want = null; const spin = cfg.spin === 'mix' ? r.pick(['top', 'back', 'flat', 'top', 'side']) : cfg.spin, top = { top: 1500 + 2200 * k, back: -1500 - 1200 * k, flat: 100, side: 1100 }[spin], sp = spin === 'back' ? 4.8 + 1.4 * k : (6 + 5 * k) * Math.sqrt(this.K.BALL);
      p = [r.range(-0.3, 0.3), 1.02, -1.75]; s = solveLaunch(p, cfg.x ?? r.range(-0.5, 0.5), r.range(0.8, 1.05), sp, top * (this.K.SPIN ?? 1), (this.K.SPIN ?? 1) * (spin === 'side' ? (r.chance(0.5) ? 1 : -1) * (1400 + 1400 * k) : 0), 1, { minClear: 0.07 });
    }
    const n = unit(kind === 'push' ? [0, 0.55, 0.85] : kind === 'loop' ? [0, -0.35, 0.94] : [0, -0.05, 1]); me.x = me.tx = p[0] + 0.5; me.level = COACH;
    return { p, s, kind, n, show: kind === 'push' ? 'chop' : kind };
  }
  feed() {
    const { p, s, kind, n, show } = this.next || this.makeFeed(); this.next = null; this.ball = { p, v: s.v, w: s.w }; this.launched(1, kind, 'fh', { n, V: mul(s.v, 0.4) }, { fed: true }); this.P[1].stroke.kind = show;
  }

  // ------------------------------------------------------------------ footwork (automatic for both)
  move(dt) {
    for (const p of this.P) {
      const vmax = p.human ? this.K.HUMAN_VMAX : p.level.vmax, go = this.time >= p.moveAt, dx = go ? p.tx - p.x : 0, dz = go ? p.tz - p.z : 0, d = Math.hypot(dx, dz);
      const v = Math.min(vmax, Math.sqrt(2 * this.K.ACC * 0.8 * d)), wx = d > 1e-4 ? dx / d * v : 0, wz = d > 1e-4 ? dz / d * v : 0;
      const ax = wx - p.vx, az = wz - p.vz, a = Math.hypot(ax, az), m = this.K.ACC * 1.6 * dt; const q = a > m ? m / a : 1; p.vx += ax * q; p.vz += az * q; p.x += p.vx * dt; p.z += p.vz * dt;
    }
  }
}
