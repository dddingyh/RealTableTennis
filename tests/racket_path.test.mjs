// While one ball is coming, the player's racket must travel to it without turning back, whatever extra swings the phone reports; after the stroke it recovers to the middle.
import { Sim } from '../src/game/sim.js'; import { View } from '../src/view/scene.js'; import { RNG } from '../src/game/rng.js';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
const tot = { balls: 0, back: 0, air: 0, rec: 0, recOk: 0 }; let step = 0;
for (const seed of [3, 4, 5]) {
  const g = new RNG(seed), s = new Sim({ seed, levels: [2, 1], tuning: { SCORE_TO: 999, ASSIST: 0.97, timeScale: 0.6 } }), v = Object.create(View.prototype), R = { p: null, v: [0, 0, 0] }; v.rs = [R, { p: null, v: [0, 0, 0] }];
  let id = null, sw = [], best = 0, t0 = 0, sideT = 0, side = 'fh', turned = false, from = null, last = null;
  while (s.time < 200) {
    s.step(1 / 60); if (s.phase === 'serve' && s.server === 0 && s.tossT > 0.6) s.swing({ V: [-4, 1, -4], n: [0, -0.2, -0.98], ageMs: 0 });
    if (s.real > sideT) { sideT = s.real + g.range(0.3, 1.2); side = g.chance(0.5) ? 'fh' : 'bh'; } s.setPose(side);
    const pl = s.plan, on = pl && !pl.out && pl.to === 0 && s.phase === 'rally';
    if (on && id !== pl) { id = pl; tot.balls++; turned = false; t0 = s.real; best = 9; const t = s.real + (pl.tIdeal - s.time) / 0.6 + 0.1 + g.gauss(0, 0.11); sw = [{ t, x: g.chance(0.5) ? 6 : -6 }]; if (g.chance(0.5)) sw.unshift({ t: t - g.range(0.3, 0.6), x: 5 }); }
    while (on && sw.length && s.real >= sw[0].t) { const w = s.stats.whiffs; s.swing({ V: [sw.shift().x, 0, -4], n: [0, -0.3, -0.95], ageMs: 30 }); if (s.stats.whiffs > w) tot.air++; }
    const G = v.racketGoal(s, 0); if (!R.p) R.p = G.p.slice(); v.spring(R, G, 1 / 60);
    if (on && s.plan === pl && !pl.out) { const d = Math.abs(R.p[0] - pl.ideal.p[0]); if (s.real - t0 > 0.2) { if (d > best + 0.03 && !turned) { turned = true; tot.back++; } best = Math.min(best, d); } if (last) step = Math.max(step, Math.hypot(R.p[0] - last[0], R.p[2] - last[2])); last = R.p.slice(); } else last = null;
    if (s.phase === 'rally' && pl && pl.to === 1 && s.lastBy === 0 && from === null && Math.abs(s.P[0].stroke.p[0]) > 0.45) from = { x: Math.abs(s.P[0].stroke.p[0]), t: s.time }; if (from && s.time - from.t > 0.5) { if (s.lastBy === 0) { tot.rec++; if (Math.abs(R.p[0]) < from.x * 0.6) tot.recOk++; } from = null; }
    s.drainEvents();
  }
}
ok(tot.balls > 150 && tot.air > 15 && tot.back === 0, `同一个球中途往回跳：${tot.back}/${tot.balls}（其中夹杂 ${tot.air} 次多余挥动，并不断翻转正反手）`); ok(step < 0.14, `每帧最大位移 ${(step * 100).toFixed(1)} cm，没有瞬移`); ok(tot.rec > 5 && tot.recOk >= tot.rec * 0.8, `边路击球 0.5 秒后已往中间回位：${tot.recOk}/${tot.rec}`);
{ let worst = 0; for (const hz of [60, 120, 144]) { const s = new Sim({ mode: 'feed', seed: 3 }), v = Object.create(View.prototype); let last = null, lv = 0; for (let i = 0; i < hz * 6; i++) { s.step(1 / hz); const q = v.between(s), b = q.ball; if (b && s.phase === 'rally' && Math.abs(b.v[2]) > 4) { if (last !== null && Math.abs(b.v[2] / lv - 1) < 0.04) { const k = (b.p[2] - last) / b.v[2] * hz / s.K.timeScale; if (k > 0.3 && k < 2) worst = Math.max(worst, Math.abs(k - 1)); } last = b.p[2]; lv = b.v[2]; } else last = null; } } ok(worst < 0.09, `画面节拍均匀：60 / 120 / 144 Hz 下每帧位移偏差最多 ${(worst * 100).toFixed(0)}%（以前 120 Hz 是 56%）`); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
