// A modelled person who plays with the phone while WATCHING the screen - not a recording of real players.
// He sees the ball `display` ms late, decides, swings so that the racket meets the ball he sees (personal habit + noise), and the message needs `net` ms.
// His racket face follows the kind of stroke he plays, not this ball's exact spin, and is unsteady by `pitch` degrees. Everything he does wrong is an input error;
// whether the ball lands is decided by the engine.
import { Sim } from '../src/game/sim.js';
import { RNG } from '../src/game/rng.js';
import { fromAngles } from '../src/physics/vec.js';
import { spinParts } from '../src/physics/solve.js';

const D = Math.PI / 180;
export const CASUAL = { display: 45, net: 70, jitter: 15, habit: 35, timing: 50, pitch: 9, yaw: 9, speed: 0.2, react: 300, onset: 45 };   // real ms / degrees / share
// Statistics of the first real session (iPhone, 45 strokes, 2026-12-22): timing +-110 ms, face +-37 deg and unrelated to the incoming spin, 7.7 +- 2.9 m/s, sweeps ~50 deg across the body with hardly any lift.
export const REAL = { ...CASUAL, timing: 110, pitch: 37, yaw: 20, speed: 0.38, react: 300, real: true };
export const BEGINNER = { ...CASUAL, timing: 75, pitch: 14, yaw: 14, speed: 0.3, react: 360 };

export function play({ person = CASUAL, seed = 1, seconds = 200, sim: so = {}, aimPlan = true } = {}) {
  const s = new Sim({ mode: 'feed', seed, ...so }), g = new RNG(seed * 77 + 5), H = 1 / 120, out = { balls: 0, back: 0, hit: 0, miss: 0, long: 0, net: 0, aimN: 0, aimOk: 0, points: [0, 0], rallies: [], late: 0, budget: [], spin: [] };
  let cur = null, last = null, waiting = null;
  const newSwing = (pl) => {
    const ts = s.K.timeScale, inTop = spinParts(pl.ideal.v, pl.ideal.w).top, side = pl.side, aim = aimPlan ? g.pick([-1, 0, 1]) : 0, budget = (pl.tIdeal - s.time) / ts * 1000;
    out.balls++; out.budget.push(budget);
    let at = budget + person.display + person.habit + g.gauss(0, person.timing); const earliest = person.display + person.react + 130;       // see, decide, swing
    if (at < earliest) { at = earliest + Math.abs(g.gauss(0, 20)); out.late++; }
    const k = Math.max(0.35, 1 + g.gauss(0, person.speed)), back = inTop < -600, push = back && g.chance(0.4);
    const V = push ? [0, -1.8 * k, -1.8 * k] : back ? [0, 4.4 * k, -3 * k] : [0, 2.6 * k, -3.4 * k], p0 = push ? 32 : back ? -4 : -16;
    const sweep = (side === 'fh' ? -50 : 50) * s.right(0), head = sweep + aim * 28 + g.gauss(0, person.yaw); let pitch = p0 + g.gauss(0, person.pitch);
    const h0 = Math.hypot(V[2], 0.01), wide = Math.max(-80, Math.min(80, head)) * D; V[0] = Math.sin(wide) * h0 * 1.6; V[2] = -Math.max(0.25 * h0, Math.cos(wide) * h0 * 1.6);
    if (person.real) { const sp = Math.max(2, 7.7 * (1 + g.gauss(0, person.speed))), el = g.gauss(-6, 20) * D; V[0] = Math.sin(wide) * Math.cos(el) * sp; V[2] = -Math.cos(wide) * Math.cos(el) * sp; V[1] = Math.sin(el) * sp; pitch = g.gauss(-7, person.pitch); }
    const yaw = (sweep * 0.82 + aim * 24 + g.gauss(0, person.yaw)) * D;
    cur = { t: s.real + at / 1000, arr: s.real + (at + person.net + g.gauss(0, person.jitter)) / 1000, pre: s.real + (at - person.onset + person.net) / 1000, V, n: fromAngles(Math.max(-75, Math.min(75, pitch)) * D, yaw, -1).map((x) => (side === 'fh' || so.oldFace ? x : -x)), aim, side, sent: false, preSent: false };
  };
  while (s.time < seconds) {
    s.step(H);
    if (s.phase === 'serve' && s.server === 0 && s.P[0].human && s.tossT > 0.9) s.swing({ V: [g.range(-1.5, 1.5), g.pick([-2, 2]), -2.5], n: [0, 0.2, -0.98], ageMs: 60 });
    if (cur && !cur.preSent && s.real >= cur.pre) { cur.preSent = true; s.swingPre(); }
    if (cur && !cur.sent && s.real >= cur.arr) { cur.sent = true; s.swing({ V: cur.V, n: cur.n, ageMs: (s.real - cur.t) * 1000 }); }
    for (const e of s.drainEvents()) {
      if (e.type === 'hit' && e.by === 1) { last = null; cur = null; if (s.plan && !s.plan.out && s.plan.to === 0) newSwing(s.plan); }
      else if (e.type === 'hit' && e.by === 0 && e.kind !== 'serve') { out.hit++; out.spin.push(e.top); last = e; last.want = cur && cur.aim; cur = null; }
      else if (e.type === 'hit') { last = null; cur = null; }
      else if (e.type === 'good' && e.by === 0 && last) { out.back++; const x = s.ball.p[0]; if (last.want) { out.aimN++; if (x * last.want > 0.05) out.aimOk++; } last = null; }
      else if (e.type === 'whiff' && e.by === 0) { out.miss++; (out.why ??= {})[e.reason] = (out.why[e.reason] || 0) + 1; cur = null; }
      else if (e.type === 'point') { out.points[e.winner]++; out.rallies.push(e.rally); if (last) { e.why === 'net' || e.why === 'own' ? out.net++ : out.long++; last = null; } cur = null; }
    }
  }
  const pc = (a, b) => (b ? 100 * a / b : 0), mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  return { ...out, sim: s, backPct: pc(out.back, out.balls), missPct: pc(out.balls - out.hit, out.balls), longPct: pc(out.long, out.balls), netPct: pc(out.net, out.balls), aimPct: pc(out.aimOk, out.aimN), latePct: pc(out.late, out.balls), budgetMs: mean(out.budget), rally: mean(out.rallies), winPct: pc(out.points[0], out.points[0] + out.points[1]), bias: s.human.bias };
}
export const line = (r) => `回台 ${r.backPct.toFixed(0)}%  没碰到 ${r.missPct.toFixed(0)}%  出界 ${r.longPct.toFixed(0)}%  下网 ${r.netPct.toFixed(0)}%  方向对 ${r.aimPct.toFixed(0)}%  反应预算 ${r.budgetMs.toFixed(0)}ms 来不及 ${r.latePct.toFixed(0)}%  节奏 ${r.bias.toFixed(0)}ms  n=${r.balls}`;
