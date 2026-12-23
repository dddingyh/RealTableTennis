// Phone pipeline on synthetic IMU data: every stroke found once, backswings and fidgeting ignored, face angle and direction measured correctly.
import assert from 'node:assert';
import { createMotion } from '../src/controller/motion.js';
import { PhoneSim, STROKES } from '../src/controller/imu_sim.js';
import { cross, add, mul, len, dot, unit, elevation } from '../src/physics/vec.js';
const D = 180 / Math.PI; let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
for (const flip of [1, -1]) for (const hz of [60, 100]) for (const name of STROKES) {
  let found = 0, extra = 0, dFace = [], dV = [], delay = [], sideOk = 0, N = 24, lead = [], sp = [];
  for (let i = 0; i < N; i++) {
    const m = createMotion(), s = new PhoneSim({ hz, seed: 11 + i * 7, flip });
    for (const x of s.advance(600)) m.push(x); m.recenter(); s.b = s.b.map((b) => b * (i % 3)); for (const x of s.advance(200)) m.push(x); s.swing('ready'); for (const x of s.advance(1000)) m.push(x);
    s.swing(name, { speed: 0.8 + 0.5 * (i / N) }); const tr = [], ev = []; for (const x of s.advance(1600)) { tr.push(x.truth); ev.push(...m.push(x)); }
    const sw = ev.filter((e) => e.type === 'swing'); if (sw.length) found++; extra += Math.max(0, sw.length - 1); if (!sw.length) continue;
    const e = sw[0], T = tr.reduce((a, b) => (Math.abs(b.t - e.ts) < Math.abs(a.t - e.ts) ? b : a)), v = add(T.v, cross(T.w, mul(T.axis, 0.12)));
    dFace.push(Math.abs(elevation(e.n) - elevation(T.n)) * D); delay.push(e.delay); sp.push(len(e.V)); lead.push(e.ts - (ev.find((q) => q.type === 'pre') || e).ts);
    dV.push(Math.abs(elevation(e.V) - elevation(v)) * D); if ((e.side === 'R') === (name !== 'bhDrive')) sideOk++;
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  ok(found === N && extra === 0 && mean(dFace) < 5 && mean(delay) < 45 && sideOk >= N * 0.9, `${name} ${hz} Hz ${flip > 0 ? '屏幕朝前' : '屏幕朝后'}: 识别 ${found}/${N} 多余 ${extra}，拍面角误差 ${mean(dFace).toFixed(1)}°，挥拍方向误差 ${mean(dV).toFixed(0)}°，速度 ${mean(sp).toFixed(1)} m/s，延迟 ${mean(delay).toFixed(0)} ms，预告提前 ${mean(lead).toFixed(0)} ms，侧别 ${sideOk}/${N}`);
}
{ const m = createMotion(); let n = 0; const s = new PhoneSim({ seed: 3 }); s.cur = null; for (let k = 0; k < 40; k++) for (const x of s.advance(500)) { x.accG.x += 1.6 * Math.sin(x.t / 130); x.accG.z += 1.2 * Math.cos(x.t / 170); x.rot.beta += 60 * Math.sin(x.t / 150); n += m.push(x).filter((e) => e.type === 'swing').length; } ok(n === 0, `拿着手机走动、晃动 20 秒：误报 ${n}`); }
{ let toss = 0, bad2 = 0, hit = 0; const N = 24; for (let i = 0; i < N; i++) { const m = createMotion(), s = new PhoneSim({ seed: 9 + i * 5 }); for (const x of s.advance(800)) m.push(x); s.swing('ready'); for (const x of s.advance(1000)) m.push(x); const ev = []; s.swing('lift', { speed: 0.75 + 0.5 * i / N }); for (const x of s.advance(620)) ev.push(...m.push(x)); if (ev.some((e) => e.type === 'toss')) toss++; bad2 += ev.filter((e) => e.type === 'swing').length; s.swing('fhDrive'); if (s.advance(900).flatMap((x) => m.push(x)).some((e) => e.type === 'swing')) hit++; } ok(toss === N && bad2 === 0 && hit === N, `发球：抬手抛球识别 ${toss}/${N}，抬手误当成挥拍 ${bad2}，接着往前打识别 ${hit}/${N}`); }
// heading: the gyro alone drifts away, with the system orientation as a reference (any constant offset) it stays
for (const use of [false, true]) { const m = createMotion(), s = new PhoneSim({ seed: 5, bias: 1.6 }); const run = (ms) => { for (const x of s.advance(ms)) { m.push(x); if (use) { const a = x.truth.axis; m.headingRef(Math.atan2(a[0], -a[2]) + 1.1, Math.hypot(a[0], a[2])); } } }; run(800); m.recenter(); run(100); for (let i = 0; i < 45; i++) { s.swing(['fhDrive', 'bhDrive', 'fhLoop', 'push'][i % 4]); run(2000); } const a = s.truth.axis, b = m.last.axis, e = Math.abs((Math.atan2(a[0], -a[2]) - Math.atan2(b[0], -b[2])) * D); const err = Math.min(e, 360 - e); ok(use ? err < 6 : err > 10, `连续打 90 秒后手机朝向误差：${use ? '有系统方向校正' : '只靠陀螺仪'} ${err.toFixed(0)}°`); }
// axis order: a phone that reports the axes in the other order is recognised while the user turns it around, a normal phone is never switched
for (const order of ['xyz', 'zxy']) { let right = 0, N = 12, after = 0; for (let i = 0; i < N; i++) { const m = createMotion(), s = new PhoneSim({ seed: 5 + i * 3, order }); let done = 0; for (const k of ['ready', 'push', 'fhDrive', 'bhDrive', 'fhLoop', 'push', 'fhDrive', 'bhDrive', 'push', 'fhLoop']) { s.swing(k, { speed: 0.6 }); for (const x of s.advance(1900)) m.push(x); done++; if (m.axes.order === order && m.axes.checks >= 6) break; } if (m.axes.order === order) right++; after += done; } ok(right === N, `陀螺仪轴向 ${order}：${right}/${N} 判断正确（平均 ${(after / N).toFixed(1)} 个动作后）`); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
