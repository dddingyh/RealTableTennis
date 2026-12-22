// Is it playable? The modelled person (human_model.mjs) against the ball machine and the AI.   node tests/feasibility.mjs [assist|speed|match|check]
import { play, line, CASUAL, BEGINNER } from './human_model.mjs';
const part = process.argv[2], feed = (o, person = CASUAL, seconds = 480) => play({ person, seconds, sim: { tuning: o } }); let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
if (!part || part === 'assist') for (const A of [0, 0.5, 0.75, 0.9, 1]) console.log(`拍面辅助 ${Math.round(A * 100)}%：` + line(feed({ ASSIST: A })));
if (!part || part === 'speed') for (const T of [0.6, 0.7, 0.85, 1]) console.log(`时间流速 ${T * 100}%：` + line(feed({ timeScale: T })));
if (!part || part === 'match') for (const [st, l] of [['looper', 1], ['speed', 2], ['chopper', 2], ['tricky', 3]]) { const r = play({ seconds: 350, sim: { mode: 'match', styles: ['looper', st], levels: [2, l], tuning: { SCORE_TO: 999 } } }); console.log(`对 ${st} 水平 ${l}：得分率 ${r.winPct.toFixed(0)}%（${r.points.join(':')}） 平均 ${r.rally.toFixed(1)} 拍  ` + line(r)); }
if (!part || part === 'check') { const a = feed({}), b = feed({}, BEGINNER), c = feed({ ASSIST: 0 }); ok(a.backPct >= 85, '标准手感，普通人：' + line(a)); ok(b.backPct >= 70, '标准手感，新手：' + line(b)); ok(a.missPct < 4 && a.aimPct > 88, '几乎不挥空，方向听话'); ok(c.backPct < 25, '纯物理基本打不了（说明辅助是必须的）：' + line(c)); }
if (bad) process.exit(1);
