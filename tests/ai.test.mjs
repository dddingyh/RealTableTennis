// The opponents: styles really differ, levels are ordered, their own success estimate is honest, no long frames.   node tests/ai.test.mjs [styles|levels|honest]
import { Sim } from '../src/game/sim.js';
import { STYLES } from '../src/game/styles.js';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; }, part = process.argv[2];
function run(st, lv, secs, seed = 3) {
  const s = new Sim({ mode: 'demo', styles: st, levels: lv, seed }), o = { pts: [0, 0], kinds: [{}, {}], rally: [], depth: [0, 0], n: [0, 0], est: 0, got: 0, m: 0, ms: [] }; let last = null;
  while (s.time < secs) { const t = performance.now(); s.step(1 / 60); o.ms.push(performance.now() - t); for (const e of s.drainEvents()) { if (e.type === 'point') { o.pts[e.winner]++; o.rally.push(e.rally); if (last && e.why !== 'winner') o.m++, o.est += last.pIn; last = null; } if (e.type === 'hit') { last = e.pIn ? e : null; if (e.kind !== 'serve') { o.kinds[e.by][e.kind] = (o.kinds[e.by][e.kind] || 0) + 1; o.depth[e.by] += Math.abs(e.pos[2]); o.n[e.by]++; } } if (e.type === 'good' && last) { o.m++; o.est += last.pIn; o.got++; last = null; } } }
  return o;
}
if (!part || part === 'styles') { const share = (o, ...k) => k.reduce((a, x) => a + (o.kinds[1][x] || 0), 0) / o.n[1], R = {}; for (const k of Object.keys(STYLES)) { R[k] = run(['looper', k], [2, 2], 170); console.log(`       ${STYLES[k].name}：平均击球点离网 ${(R[k].depth[1] / R[k].n[1]).toFixed(2)} m，${Object.entries(R[k].kinds[1]).sort((a, b) => b[1] - a[1]).map(([a, b]) => a + ' ' + b).join('，')}，平均 ${(R[k].rally.reduce((a, b) => a + b, 0) / R[k].rally.length).toFixed(1)} 拍`); }
  const d = (k) => R[k].depth[1] / R[k].n[1]; ok(share(R.chopper, 'chop', 'push') > 0.5, '削球手以削、搓为主'); ok(share(R.looper, 'loop', 'power') > 0.6, '弧圈手以拉、冲为主'); ok(d('chopper') > d('looper') + 0.2 && d('looper') > d('speed'), '站位：削球手 > 弧圈手 > 快攻手'); ok(share(R.speed, 'drive', 'flick', 'smash', 'block') > share(R.looper, 'drive', 'flick', 'smash', 'block') + 0.15, '快攻手更多攻、拧、挡'); }
if (!part || part === 'levels') { const a = run(['looper', 'looper'], [3, 1], 160), b = run(['tricky', 'tricky'], [2, 0], 160); ok(a.pts[0] > a.pts[1] * 1.5, `省队 : 业余 = ${a.pts.join(' : ')}`); ok(b.pts[0] > b.pts[1] * 1.3, `校队 : 入门 = ${b.pts.join(' : ')}`); }
if (!part || part === 'honest') { const o = run(['looper', 'tricky'], [2, 2], 300, 8), e = o.est / o.m, g = o.got / o.m, m = o.ms.slice(200).sort((x, y) => x - y); ok(Math.abs(e - g) < 0.12, `AI 自估上台率 ${(e * 100).toFixed(0)}%，实际 ${(g * 100).toFixed(0)}%（${o.m} 拍）`); ok(m[Math.floor(m.length * 0.995)] < 12, `单帧耗时 99.5% 分位 ${m[Math.floor(m.length * 0.995)].toFixed(1)} ms，最长 ${m[m.length - 1].toFixed(1)} ms`); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
