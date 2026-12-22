// Physics sanity: against rules, against known behaviour, and inverse vs forward.
import { stepBall, bounce, flyToLanding } from '../src/physics/ball.js';
import { impact, inverseImpact, RUBBER } from '../src/physics/racket.js';
import { solveLaunch, solveServe, spinParts, spinVec, arc } from '../src/physics/solve.js';
import { sub, len } from '../src/physics/vec.js';
import { RPM } from '../src/config.js';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
{ const s = { v: [0, -Math.sqrt(2 * 9.81 * 0.30), 0], w: [0, 0, 0] }; bounce(s); const h = s.v[1] ** 2 / 19.62 * 100; ok(h > 23 && h < 26.5, `30 cm 落下弹起 ${h.toFixed(1)} cm（规则约 23–26）`); }
{ const f = (top, vy, vz) => { const s = { p: [0, 0.78, -0.8], v: [0, vy, vz], w: spinVec(top, 0, 0, -1) }; bounce(s); return -s.v[2]; };
  ok(f(4000, -2.5, -7) > 7 && f(0, -2.5, -7) < 6.5, `快球 7 m/s 落台：上旋前冲 ${f(4000, -2.5, -7).toFixed(1)}，不转 ${f(0, -2.5, -7).toFixed(1)} m/s`);
  ok(f(-3000, -3, -3) < f(0, -3, -3) - 0.1, `搓球 3 m/s 落台：下旋更“顿” ${f(-3000, -3, -3).toFixed(2)}，不转 ${f(0, -3, -3).toFixed(2)} m/s（快球落台时在打滑，下旋和不转减速一样）`); }
{ const z = (top) => flyToLanding({ p: [0, 0.95, 1.6], v: [0, 2, -8], w: spinVec(top, 0, 0, -1) }); ok(z(4000).type === 'table' && z(0).type === 'floor', `同样出球：4000 转上旋落在台内 ${(-z(4000).pos[2]).toFixed(2)} m，不转飞出台`); }
{ let worst = 0, n = 0; for (const top of [-2500, 0, 2000, 4500]) for (const inc of [-2500, 0, 3500]) for (const sp of [5, 9, 13]) { const b = { v: [0.4, -0.6, 5.5], w: spinVec(inc, 300, 0, 1) }, L = { v: [0.5, 1.5, -sp], w: spinVec(top, 0, 0, -1) }, q = inverseImpact(b, L.v, L.w); if (q.clipped) continue; const o = impact(b, q.n, q.V); worst = Math.max(worst, len(sub(o.v, L.v))); n++; } ok(worst < 1e-3 && n > 20, `反解拍面/挥速再正向碰撞，${n} 组最大误差 ${worst.toExponential(1)} m/s`); }
{ const b = { v: [0, -0.5, 7], w: spinVec(4000, 0, 0, 1) }, f = (rb) => { const o = impact(b, [0, 0.3, -0.954], [0, -1.2, -1.2], rb); return spinParts(o.v, o.w).top; }; ok(f(RUBBER.long) < f(RUBBER.inverted) - 300, `长胶挡 4000 转上旋 → 回过去 ${f(RUBBER.long).toFixed(0)} 转，反胶 ${f(RUBBER.inverted).toFixed(0)} 转（长胶自带“倒旋转”，没有写特例）`); }
{ let n = 0, k = 0; for (const x of [-0.5, 0, 0.5]) for (const d of [0.45, 0.8, 1.2]) for (const top of [-3000, 0, 2500]) { n++; const s = solveServe([0.35, 1, 1.52], x, d, top, 0, -1, d > 1 ? 1 : 0.2); if (!s) continue; const q = { p: [0.35, 1, 1.52], v: s.v.slice(), w: s.w.slice() }, ev = []; for (let i = 0; i < 400 && ev.length < 2; i++) { const e = stepBall(q, 1 / 240); if (e) ev.push(e); } if (ev[0].type === 'table' && ev[0].side === 0 && ev[1].type === 'table' && ev[1].side === 1) k++; } ok(k === n, `发球求解：${k}/${n} 合法（先本方后对方）`); }
{ let n = 0, k = 0; for (const [sp, top] of [[9, 2000], [11, 4500], [5, -2300]]) for (const x of [-0.5, 0.5]) { n++; const L = solveLaunch([0.2, 1, 1.7], x, -1.05, sp, top, 0, -1), a = arc([0.2, 1, 1.7], L.v, L.w); if (L.ok && Math.hypot(a.x - x, a.z + 1.05) < 0.13) k++; } ok(k === n, `落点求解：${k}/${n} 命中目标 13 cm 内`); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
