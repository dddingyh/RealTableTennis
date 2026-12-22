// Is it playable? The modelled person (human_model.mjs) against the ball machine and the AI.   node tests/feasibility.mjs [assist|speed|match|check]
import { play, line, CASUAL, BEGINNER, REAL } from './human_model.mjs';
const part = process.argv[2], feed = (o, person = REAL, seconds = 480) => play({ person, seconds, sim: { tuning: o } }); let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
if (!part || part === 'assist') for (const A of [0, 0.5, 0.75, 0.9, 1]) console.log(`拍面辅助 ${Math.round(A * 100)}%：` + line(feed({ ASSIST: A })));
if (!part || part === 'speed') for (const T of [0.6, 0.7, 0.85, 1]) console.log(`时间流速 ${T * 100}%：` + line(feed({ timeScale: T })));
if (!part || part === 'match') for (const [st, l] of [['looper', 1], ['speed', 2], ['chopper', 2], ['tricky', 3]]) { const r = play({ person: REAL, seconds: 350, sim: { mode: 'match', styles: ['looper', st], levels: [2, l], tuning: { SCORE_TO: 999 } } }); console.log(`对 ${st} 水平 ${l}：得分率 ${r.winPct.toFixed(0)}%（${r.points.join(':')}） 平均 ${r.rally.toFixed(1)} 拍  ` + line(r)); }
if (!part || part === 'check') { const std = feed({}), easy = feed({ ASSIST: 0.97, timeScale: 0.6 }), raw = feed({ ASSIST: 0 }), cas = feed({}, CASUAL); ok(easy.backPct >= 85, '轻松，真人数据：' + line(easy)); ok(std.backPct >= 72, '标准，真人数据：' + line(std)); ok(cas.backPct >= 92, '标准，手更稳的人：' + line(cas)); ok(std.aimPct > 80 && std.missPct < 6, '左右听话、很少挥空'); ok(raw.backPct < 10, '纯物理：' + line(raw)); }
if (bad) process.exit(1);
