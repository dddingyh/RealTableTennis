// The opponent's body in the real game page: joints stay inside human limits and the racket really meets the ball.
//   node tests/pose.mjs [style] [real|anime]        needs playwright + chromium
import { createRequire } from 'module'; import { createServer } from 'http'; import { readFile } from 'fs/promises'; import { extname, join, normalize } from 'path'; import { fileURLToPath } from 'url';
const { chromium } = createRequire('/')('playwright'), [, , style = 'looper', art = 'real'] = process.argv, ROOT = fileURLToPath(new URL('..', import.meta.url)), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = createServer(async (q, r) => { try { const f = join(ROOT, normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html')); r.setHeader('content-type', MIME[extname(f)] || 'application/octet-stream'); r.end(await readFile(f)); } catch (e) { r.statusCode = 404; r.end(); } }); await new Promise((r) => srv.listen(0, r));
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 200, height: 200 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.addInitScript(([a, s]) => localStorage.setItem('realtabletennis.lab.v1', JSON.stringify({ art: a, style: s, level: 2 })), [art, style]); await p.goto(`http://localhost:${srv.address().port}/?local=1`); await p.waitForFunction((a) => window.__lab && __lab.view.artName === a, art, { timeout: 60000 }); await p.evaluate(() => document.getElementById('i-mouse').click());
const r = await p.evaluate(() => {
  const { sim: s, view: v } = __lab; s.K.SCORE_TO = 9999; const step = s.step.bind(s); s.step = () => {}; v.art.film.render = () => {}; v.r.render = () => {}; const h = v.art.figure, B = h.B, V3 = v.cam.position.constructor, at = (x) => x.getWorldPosition(new V3()), deg = 57.2958, side = s.P[1].hand === 'L' ? 'L' : 'R';
  const wrist = [], elbow = [], turn = [], gap = [], ms = []; let last = null, q = -1;
  for (let i = 0; i < 4500; i++) {
    step(1 / 60); if (s.phase === 'serve' && s.server === 0 && s.tossT > 0.6) s.swing({ kind: 'loop', power: 0.5 }); const pl = s.plan; if (pl && !pl.out && pl.to === 0 && s.phase === 'rally' && s.time >= pl.tIdeal && q !== pl.tIdeal) { q = pl.tIdeal; s.swing({ kind: i % 3 ? 'drive' : 'push', aim: Math.sin(i), power: 0.5, ageMs: 0, bias: 0 }); }
    let hit = null; for (const e of s.drainEvents()) if (e.type === 'hit' && e.by === 1) hit = e; const t0 = performance.now(); v.render(s, 1 / 60); ms.push(performance.now() - t0); if (i < 60) continue;
    const u = at(B['ua' + side]), e = at(B['fa' + side]), w = at(B['hand' + side]), f = at(B['middle' + side][0]), U = e.clone().sub(u).normalize(), F = w.clone().sub(e).normalize(); wrist.push(F.angleTo(f.sub(w).normalize()) * deg); elbow.push(180 - U.angleTo(F) * deg); if (last) turn.push(U.angleTo(last) * deg); last = U;
    if (hit) { const R = v.rackets[1]; gap.push(new V3(0, 0.155, 0).applyQuaternion(R.quaternion).add(R.position).distanceTo(new V3(...hit.pos)) * 100); }
  }
  const q3 = (a) => { const z = a.sort((x, y) => x - y); return [z[0], z[z.length >> 1], z[Math.floor(z.length * 0.99)], z[z.length - 1]].map((x) => +x.toFixed(1)); }; return { wrist: q3(wrist), elbow: q3(elbow), turn: q3(turn), gap: q3(gap), n: gap.length, ms: q3(ms) };
});
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + `${art} ${style} ` + m); if (!c) bad++; };
ok(r.wrist[3] < 45, `手腕弯折：中位 ${r.wrist[1]}°，最大 ${r.wrist[3]}°（人手极限约 60-70°）`); ok(r.elbow[0] > 40, `手肘夹角：最小 ${r.elbow[0]}°`); ok(r.turn[3] < 30, `上臂每帧转动：99% 在 ${r.turn[2]}° 内，最大 ${r.turn[3]}°`); ok(r.n >= 12 && r.gap[2] < 7, `${r.n} 次击球，触球时拍心离球：中位 ${r.gap[1]} cm，最大 ${r.gap[3]} cm`); ok(!errs.length, `没有脚本错误 ${errs.join(' | ')}；每帧计算 ${r.ms[1]} ms（99% ${r.ms[2]}）`);
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
