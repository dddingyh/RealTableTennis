// The moving camera: easy to watch while a ball is coming, lively after the own hit, the same at every frame rate, completely still when switched off.
import { Sim } from '../src/game/sim.js'; import { CameraRig } from '../src/view/camera.js'; import { DRILLS } from '../src/game/styles.js';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; }, deg = 180 / Math.PI, base = { p: [0, 1.98, 4.25], look: 1.16 };
function run(k, hz, drill = 'both') {
  const s = new Sim({ mode: 'feed', seed: 5, feed: { drill, speed: 0.6, spread: 0.6 } }), rig = new CameraRig(), o = { yaw: 0, inRate: 0, inShift: 0, turnF: 0, turnB: 0, punch: 0, roll: 0, jump: 0, at: [], hits: 0 }; let q = -1, last = null, side = 0, w = 9;
  for (let i = 0; i < hz * 40; i++) {
    s.step(1 / hz); const pl = s.plan; if (pl && !pl.out && pl.to === 0 && s.phase === 'rally' && s.time >= pl.tIdeal && q !== pl.tIdeal) { q = pl.tIdeal; const f = pl.side === 'fh' ? -1 : 1; s.swing({ V: [5 * f, 1.5, -5], n: [0.65 * f, -0.25, -0.72], ageMs: 0, bias: 0 }); } for (const e of s.drainEvents()) if (e.type === 'hit' && e.by === 0) { side = e.side === 'fh' ? 1 : -1; w = 0; o.hits++; }
    const c = rig.update(s, 1 / hz, k, base), view = Math.atan2(c.at[0] - c.p[0], -(c.at[2] - c.p[2])) * deg; w += 1 / hz; if (last) { const rate = Math.abs(view - last.view) * hz; o.jump = Math.max(o.jump, Math.hypot(...c.p.map((x, j) => x - last.p[j])) * hz); if (s.phase === 'rally' && pl && pl.to === 0 && !pl.out && pl.tIdeal - s.time < 0.30 * s.K.timeScale && pl.tIdeal > s.time) o.inRate = Math.max(o.inRate, rate); }
    if (w < 0.4) { const t = rig.turn.p * side; o[side > 0 ? 'turnF' : 'turnB'] = Math.min(o[side > 0 ? 'turnF' : 'turnB'], t); } o.punch = Math.max(o.punch, rig.punch.p * 0.75 * 100); o.roll = Math.max(o.roll, Math.abs(c.roll) * deg); last = { view, p: c.p }; if (i % (hz / 10) === 0) o.at.push(view);
  } return o;
}
const n = run(1, 120), z = run(0, 120), h = run(1.5, 120), l = run(1, 60);
ok(n.hits > 15 && n.turnF < -0.8 && n.turnB < -0.8, `击球后视角随身体转过去：正手 ${(-n.turnF).toFixed(1)}°，反手 ${(-n.turnB).toFixed(1)}°（方向相反）；前冲 ${n.punch.toFixed(1)} cm，侧倾最多 ${n.roll.toFixed(1)}°`);
ok(n.inRate < 8 && h.inRate < 12, `来球最后 0.3 秒，视角最快 ${n.inRate.toFixed(1)}°/秒（“强”档 ${h.inRate.toFixed(1)}），只跟着走，不抖`); ok(n.roll < 1.5 && h.roll < 2.2, `侧倾有上限：标准 ${n.roll.toFixed(1)}°，强 ${h.roll.toFixed(1)}°`);
ok(z.roll === 0 && z.turnF === 0 && z.punch === 0, '关掉后没有任何晃动'); ok(n.jump < 1.6 && l.jump < 1.6, `镜头没有跳动：最快 ${n.jump.toFixed(2)} / ${l.jump.toFixed(2)} m/秒（120 / 60 Hz）`);
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
