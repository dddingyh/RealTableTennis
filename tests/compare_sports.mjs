// How forgiving is each sport, before any game assist? Same method for both: take a normal rally stroke, vary ONE thing, count how much of it still lands in.
// Tennis constants: ball 57.7 g / 33.5 mm, court 23.77 x 8.23 m, net 0.914 m. Table tennis constants: src/config.js.
const G = 9.81, RHO = 1.2, RPM = Math.PI / 30;
const SPORT = {
  tennis: { r: 0.0335, m: 0.0577, cd: 0.55, half: 11.885, halfW: 4.115, plane: 0, net: 0.914, e: 0.75 },
  tt: { r: 0.02, m: 0.0027, cd: 0.42, half: 1.37, halfW: 0.7625, plane: 0.76, net: 0.9125, e: 0.9 },
};
function land(S, y0, z0, v, elDeg, rpm) {
  const A = 0.5 * RHO * Math.PI * S.r * S.r / S.m, w = rpm * RPM; let y = y0, z = z0, vf = v * Math.cos(elDeg * Math.PI / 180), vy = v * Math.sin(elDeg * Math.PI / 180), clear = -9, t = 0; const dt = 1 / 1000;
  while (t < 5) {
    const sp = Math.hypot(vf, vy), cl = w ? 1 / (2 + sp / (S.r * Math.abs(w))) * Math.sign(w) : 0, zz = z;
    const af = -A * S.cd * sp * vf + A * cl * sp * vy, ay = -G - A * S.cd * sp * vy - A * cl * sp * vf;
    vf += af * dt; vy += ay * dt; z -= vf * dt; y += vy * dt; t += dt; if (zz > 0 && z <= 0) clear = y - S.net - S.r;
    if (vy < 0 && y < S.plane + S.r) return { in: clear > 0 && z < 0 && -z < S.half, z: -z, t, vf };
  }
  return { in: false, z: 99, t };
}
const win = (S, y, z, v, rpm) => { const ok = []; for (let a = -15; a <= 45; a += 0.1) if (land(S, y, z, v, a, rpm).in) ok.push(a); return ok.length ? { lo: ok[0], hi: ok[ok.length - 1], mid: (ok[0] + ok[ok.length - 1]) / 2, width: ok.length * 0.1 } : null; };
export const rows = [
  ['网球 休闲上旋', 'tennis', 1.0, 12.4, 19, 1500], ['网球 有力上旋', 'tennis', 1.0, 12.4, 27, 2500],
  ['乒乓 攻球', 'tt', 1.0, 1.65, 8, 1500], ['乒乓 弧圈', 'tt', 0.95, 1.75, 11, 4500], ['乒乓 搓球', 'tt', 0.95, 1.55, 5, -2300],
].map(([name, k, y, z, v, rpm]) => { const S = SPORT[k], w = win(S, y, z, v, rpm), l = land(S, y, z, v, w.mid, rpm); return { name, width: w.width, flight: l.t, lateral: 2 * Math.atan(S.halfW / (z + S.half * 0.75)) * 180 / Math.PI, v }; });
console.log('同样的方法、不加任何辅助：出球仰角 / 左右角度允许的总误差，以及球飞到对面落地的时间');
for (const r of rows) console.log(`  ${r.name.padEnd(8)} 球速 ${String(r.v).padStart(2)} m/s   仰角窗口 ${r.width.toFixed(1)}°   左右窗口 ${r.lateral.toFixed(0)}°   飞行 ${(r.flight * 1000).toFixed(0)} ms`);
// Table tennis only: the SAME racket movement against different incoming spin, and the racket speed a stroke needs.
import { impact, inverseImpact } from '../src/physics/racket.js';
import { elevation, len, fromAngles } from '../src/physics/vec.js';
const inc = (rpm) => ({ v: [0, 0.3, 4.5], w: [rpm * RPM, 0, 0] });                 // moving toward the near player: topspin = +x
const el = (rpm) => elevation(impact(inc(rpm), fromAngles(-0.2, 0, -1), [0, 2.6, -3.4]).v) * 180 / Math.PI;
export const spinShift = [el(3000), el(0), el(-2500)];
console.log(`乒乓 同一拍（拍面、挥速完全一样）打不同来球，出球仰角：上旋 3000 转 ${spinShift[0].toFixed(0)}°，不转 ${spinShift[1].toFixed(0)}°，下旋 2500 转 ${spinShift[2].toFixed(0)}°`);
export const need = [['攻球', 8, 1500], ['弧圈', 11, 4500], ['搓球', 5, -2300]].map(([n, v, top]) => [n, len(inverseImpact(inc(top > 0 ? 1500 : -2000), [0, v * 0.2, -v * 0.98], [-top * RPM, 0, 0]).V)]);
console.log('乒乓 需要的真实挥拍速度：' + need.map(([n, v]) => `${n} ${v.toFixed(1)} m/s`).join('，') + '；手腕+前臂挥手机 500–900°/s × 0.45 m ≈ 3.9–7.1 m/s');
const tn = (vOut, vIn) => (vOut - 0.4 * vIn) / 1.4;                                // tennis: apparent restitution of a hand-held racket ~0.4
console.log(`网球 需要的真实拍头速度（表观恢复系数 0.4）：休闲 ${tn(19, 12).toFixed(0)} m/s，有力 ${tn(27, 15).toFixed(0)} m/s`);
