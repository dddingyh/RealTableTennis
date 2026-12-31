import { Sim, DEFAULTS } from './game/sim.js';
import { ABILITIES, abilities, rank } from './game/player.js';
import { STYLES, LEVELS, DRILLS, SHOT_CN } from './game/styles.js';
import { PHYS } from './physics/ball.js';
import { Tutor, LESSONS, diagnose, REASON } from './game/coach.js';
import { qrot } from './physics/vec.js';
import { View } from './view/scene.js';
import { attachDesktop } from './input/desktop.js';
import { createFx } from './ui/fx.js';
import { sfx, unlock } from './audio/sfx.js';
import { createRemoteHost, drawQR } from './net/host.js';

const $ = (id) => document.getElementById(id), qs = new URLSearchParams(location.search), KEY = 'realtabletennis.fp.v1';
const PRESET = { easy: [0.97, 0.7, 0.95, 0.85], std: [0.94, 0.8, 0.8, 0.87], adv: [0.86, 0.9, 0.4, 0.95], raw: [0, 1, 0, 1] };          // face help, time, sidespin help, speed of the opponent's balls
let cfg = { mode: 'match', style: 'speed', level: 1, assist: 0.94, ts: 0.8, ballx: 0.87, spin: 'mix', fspeed: 0.4, drill: 'fhDrive', spread: 0.3, sway: 1, spinx: 1, curve: 1.5, shelp: 0.8, stip: true, lesson: 'see', learned: {}, cue: true, me: {}, art: 'semi', eye: 'in', bias: DEFAULTS.BIAS0 }; try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* */ }
if (cfg.v === 2) { cfg.v = 3; if (cfg.art === 'final') cfg.art = 'semi'; }          // the new hall is what people should see first
if (!(cfg.v >= 2)) Object.assign(cfg, { v: 3, assist: 0.94, ts: 0.8, ballx: 0.87, shelp: 0.8, curve: 1.5 });          // settings from the slow-motion versions do not fit any more
if (!STYLES[cfg.style]) cfg.style = 'looper';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* */ } };
{ const a = qs.get('art'); if (['semi', 'final', 'real', 'anime', 'lab'].includes(a)) cfg.art = a; } if (!['semi', 'final', 'real', 'anime', 'lab'].includes(cfg.art)) cfg.art = 'semi';
const view = new View($('gl'), cfg.art, cfg.style, (l) => { const e = $('art-st'); e.textContent = !l ? '' : l.error ? '画面素材加载失败，请检查网络后再点一次' : `正在加载画面 ${Math.round(l.k * 100)}%`; document.body.classList.toggle('loading', !!(l && !l.error)); if (!l) document.body.dataset.art = cfg.art; }), fx = createFx($('fx')), artUi = () => { if (typeof eyeUi === 'function') eyeUi(); }; let sim, host = null, hand = 'R', started = false, inMode = '鼠标 / 键盘', diag = null, logShots = [], logServes = [], tutor = null, teachLog = [], losses = {}, lastWhiff = null, asked = '';

function newSim() {
  if (sim) keepShots(); const other = { looper: 'chopper', chopper: 'looper', speed: 'tricky', tricky: 'speed' }[cfg.style];
  const lesson = started && cfg.mode === 'teach' ? LESSONS.find((l) => l.id === cfg.lesson) || LESSONS[0] : null; if (tutor) teachLog.push(...tutor.log); tutor = null;
  sim = new Sim({ mode: lesson ? 'feed' : started ? cfg.mode : 'match', seed: (Math.random() * 1e9) | 0, styles: [other, cfg.style], levels: [Math.max(2, cfg.level), cfg.level], hands: [hand, 'R'], feed: lesson ? {} : { spin: cfg.spin, speed: cfg.fspeed, drill: cfg.drill, spread: cfg.spread }, tuning: { ASSIST: lesson ? 0.75 : cfg.assist, timeScale: lesson ? lesson.ts : cfg.ts, BALL: lesson ? 0.8 : cfg.ballx, SPIN: lesson ? 1 : cfg.spinx, SIDE_HELP: lesson ? 0.2 : cfg.shelp, BIAS0: cfg.bias } });
  if (lesson) { tutor = new Tutor(sim, lesson.id); tutor.say(lesson.name, lesson.text); } view.show.cue = cfg.cue && !(lesson && lesson.type === 'quiz'); view.show.side = lesson ? false : cfg.stip; document.body.classList.toggle('teaching', !!lesson); $('teach').hidden = !lesson; teachUi();
  view.setOpponent(STYLES[cfg.style].color, cfg.style); $('ideas').innerHTML = ''; $('why').textContent = ''; $('shot').innerHTML = ''; paintScore(); window.__lab = { sim, view, cfg, get host() { return host; }, get tutor() { return tutor; } };
}
function keepShots() { logServes = [...logServes, ...(sim.human.serves || [])].slice(-60); logShots.push(...sim.human.shots); if (logShots.length > 600) logShots = logShots.slice(-600); }
const allShots = () => [...logShots, ...sim.human.shots];

// ------------------------------------------------------------------ panel
function seg(id, k, fn) { const el = $(id), paint = () => { for (const b of el.children) { b.classList.toggle('on', b.dataset.v === cfg[k]); b.setAttribute('aria-pressed', b.dataset.v === cfg[k]); } }; el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; cfg[k] = b.dataset.v; paint(); save(); fn(); b.blur(); }; paint(); return paint; }
const paintMode = seg('mode', 'mode', () => { modeUi(); newSim(); });
seg('spin', 'spin', () => { sim.feedCfg.spin = cfg.spin; });
$('drills').innerHTML = [...Object.entries(DRILLS), ['free', { name: '自由来球' }]].map(([k, d]) => `<button data-v="${k}">${d.name}</button>`).join('');
function drillUi() { const d = DRILLS[cfg.drill]; $('spin').hidden = !!d; $('spread-f').hidden = !d; $('tip').textContent = d ? d.tip : '单个来球，落点随机，旋转自己选。'; }
seg('drills', 'drill', () => { drillUi(); newSim(); });
$('lessons').innerHTML = [...new Set(LESSONS.map((l) => l.group))].map((g) => `<h3>${g}</h3><div>${LESSONS.filter((l) => l.group === g).map((l) => `<button data-v="${l.id}">${l.name}</button>`).join('')}</div>`).join('');
$('lessons').onclick = (e) => { const b = e.target.closest('button'); if (b) { toLesson(b.dataset.v); b.blur(); } };
function toLesson(id) { cfg.lesson = id; save(); newSim(); }
/** Texts, dots and buttons of the lesson; questions also go to the phone. */
function teachUi() {
  for (const b of $('lessons').querySelectorAll('button')) { b.classList.toggle('on', b.dataset.v === cfg.lesson); b.classList.toggle('done', !!cfg.learned[b.dataset.v]); }
  const t = tutor; let q = '', opts = []; if (t) {
    if (t.done && !cfg.learned[t.L.id]) { cfg.learned[t.L.id] = 1; save(); return teachUi(); }
    const nx = LESSONS[LESSONS.indexOf(t.L) + 1]; if (t.ask) { q = t.ask.q; opts = t.ask.options.map((o) => ({ text: o.text, go: () => { t.answer(o.id); teachUi(); } })); } else if (t.done) { q = '这一关过了'; opts = [...(nx ? [{ text: '下一关：' + nx.name, go: () => toLesson(nx.id) }] : [{ text: '去对打', go: () => begin('match') }]), { text: '再练一次', go: () => toLesson(t.L.id) }]; sim.waiting = true; }
    $('t-name').textContent = `${t.L.group}　${t.L.name}`; $('t-dots').innerHTML = Array.from({ length: t.L.need }, (_, i) => `<i class="${i < t.good ? 'on' : ''}"></i>`).join(''); $('t-title').textContent = t.msg ? t.msg.title : ''; $('t-text').textContent = t.msg ? t.msg.text : ''; $('teach').className = t.msg ? t.msg.tone : ''; $('t-again').hidden = !!(sim.demo || t.ask || t.done || t.L.type === 'quiz' || t.L.blind);
  }
  const key = q + opts.map((o) => o.text).join(); options = opts; if (key !== asked) { asked = key; $('t-opts').replaceChildren(...opts.map((o, i) => { const b = document.createElement('button'); b.textContent = o.text; b.onclick = () => choose(i); return b; })); if (host) host.send({ t: 'ask', q, opts: opts.map((o) => o.text) }); }
}
$('t-again').onclick = (e) => { if (tutor) tutor.again(); e.target.textContent = '下一球示范'; setTimeout(() => { e.target.textContent = '再看示范'; }, 1500); e.target.blur(); };
let options = []; function choose(i) { const o = options[i]; if (o) o.go(); }
/** Side view of the racket: how the phone is tilted now, and where it should be. */
function faceGauge() {
  const rg = tutor && !tutor.done && !sim.demo && tutor.face, live = phoneLive(); $('t-face').hidden = !(rg && live); if (!rg || !live) return; let n = qrot(view.pose.q, [0, 0, 1]); if (n[2] > 0) n = n.map((v) => -v); const a = Math.asin(Math.max(-1, Math.min(1, n[1]))) * 57.3, at = (d) => { const w = -d / 57.3; return `${(54 * Math.sin(w)).toFixed(1)} ${(-54 * Math.cos(w)).toFixed(1)}`; };
  $('tf-r').setAttribute('transform', `rotate(${(-a).toFixed(1)})`); $('tf-range').setAttribute('d', `M0 0 L${at(rg[1])} A54 54 0 0 1 ${at(rg[0])} Z`); const ok = a >= rg[0] && a <= rg[1]; $('t-face').className = ok ? 'ok' : ''; $('tf-t').textContent = ok ? '拍面正好' : a > rg[1] ? '再往前压' : '再抬起来';
}
function modeUi() { const te = cfg.mode === 'teach'; $('teachbox').hidden = !te; $('feedbox').hidden = cfg.mode !== 'feed'; $('opp').hidden = cfg.mode === 'feed' || te; $('brain').hidden = cfg.mode === 'feed' || te; $('data').hidden = cfg.mode === 'demo'; }
$('styles').innerHTML = Object.entries(STYLES).map(([k, s]) => `<button data-v="${k}"><b>${s.name}</b><small>${s.tag}</small></button>`).join('');
const eyeUi = () => { view.fp = cfg.eye === 'in'; $('eye-t').textContent = view.fp && !['semi', 'final'].includes(cfg.art) ? '第一人称目前只在“半决赛”和“小组赛”里有。' : ''; }; seg('eye', 'eye', eyeUi); eyeUi();
seg('art', 'art', () => { artUi(); view.setArt(cfg.art); });
const paintStyles = seg('styles', 'style', () => newSim());
function slider(id, k, fmt, fn) { const i = $(id), o = $(id + '-o'); const p = () => { i.value = cfg[k]; o.textContent = fmt(cfg[k]); }; i.oninput = () => { cfg[k] = +i.value; o.textContent = fmt(cfg[k]); save(); fn(); }; p(); return p; }
slider('level', 'level', (v) => LEVELS[v].name, () => { sim.P[1].level = LEVELS[cfg.level]; paintScore(); });
slider('fspeed', 'fspeed', (v) => Math.round(v * 100) + '%', () => { sim.feedCfg.speed = cfg.fspeed; });
slider('spread', 'spread', (v) => (v < 0.05 ? '固定' : Math.round(v * 100) + '%'), () => { sim.feedCfg.spread = cfg.spread; });
slider('sway', 'sway', (v) => ['关', '轻', '标准', '强'][Math.round(v * 2)], () => { view.show.sway = cfg.sway; }); view.show.sway = cfg.sway;
const SIDE_CM = 61;                                                  // measured: how far a strong sidespin ball (2700 rpm) goes astray if it is hit as usual and nothing is corrected
function spinUi() { cfg.curve = Math.max(1, Math.min(3, cfg.curve)); PHYS.curve = cfg.curve; if (cfg.mode !== 'teach') { sim.K.SPIN = cfg.spinx; sim.K.SIDE_HELP = cfg.shelp; } view.show.side = cfg.stip; const cm = Math.round(SIDE_CM * (1 - cfg.shelp) * cfg.spinx); $('spin-t').textContent = `强侧旋照常打，球会偏约 ${cm} 厘米${cm > 45 ? '，靠边的球会出界' : cm < 8 ? '，基本不用管' : ''}。空中弧线约 ${Math.round(13 * cfg.curve * cfg.spinx)} 厘米${cfg.curve > 1 ? `，是真实的 ${cfg.curve} 倍` : '，和真实一样'}。`; }
slider('spinx', 'spinx', (v) => Math.round(v * 100) + '%', () => spinUi()); slider('curve', 'curve', (v) => (v <= 1 ? '真实' : v + ' 倍'), () => spinUi()); const pH = slider('shelp', 'shelp', (v) => Math.round(v * 100) + '%', () => spinUi()); $('stip').checked = cfg.stip; $('stip').onchange = (e) => { cfg.stip = e.target.checked; save(); spinUi(); };
const tune = () => { const ab = abilities(cfg.me); sim.K.HUMAN_VMAX = ab.feet; sim.K.HUMAN_REACT = ab.react; sim.K.ASSIST = cfg.assist; if (cfg.mode !== 'teach') { sim.K.timeScale = cfg.ts; sim.K.BALL = cfg.ballx; } paintPreset(); };
{ const A = ABILITIES.feet, i = $('feet'), p = () => { const v = cfg.me.feet ?? A.base; i.value = v; $('feet-o').textContent = v.toFixed(1); $('feet-t').textContent = `现在每秒最多跑 ${v.toFixed(1)} 米，相当于“${rank('feet', v)}”。没到位时，力量、旋转和控制都会变差；差太多就够不着。`; }; i.min = A.min; i.max = A.max; i.step = A.step; i.oninput = () => { cfg.me.feet = +i.value; p(); save(); tune(); }; p(); }
const pA = slider('assist', 'assist', (v) => Math.round(v * 100) + '%', tune), pT = slider('ts', 'ts', (v) => Math.round(v * 100) + '%', tune);
const pB = slider('ballx', 'ballx', (v) => Math.round(v * 100) + '%', tune);
function paintPreset() { for (const b of $('preset').children) { const [a, t] = PRESET[b.dataset.v]; b.classList.toggle('on', Math.abs(a - cfg.assist) < 0.03 && Math.abs(t - cfg.ts) < 0.01); } }
$('preset').onclick = (e) => { const p = PRESET[e.target.dataset.v]; if (!p) return; [cfg.assist, cfg.ts, cfg.shelp, cfg.ballx] = p; pA(); pT(); pH(); pB(); spinUi(); save(); tune(); e.target.blur(); };
$('cue').checked = view.show.cue = cfg.cue; $('cue').onchange = (e) => { cfg.cue = view.show.cue = e.target.checked; save(); };
$('toggle').onclick = () => { document.body.classList.toggle('noside'); view.resize(); };

// ------------------------------------------------------------------ HUD
const board = () => (sim.mode === 'feed' ? [sim.streak, sim.best] : sim.score);
function paintScore() { const [a, b] = board(), fd = sim.mode === 'feed'; $('p0').textContent = a; $('p1').textContent = b; $('srv').className = fd ? '' : 's' + sim.server; $('n0').textContent = fd ? '连续上台' : sim.P[0].human ? '你' : sim.P[0].style.name; $('n1').textContent = fd ? '最好' : `${sim.P[1].style.name}·${sim.P[1].level.name}`; }
const logPose = [];
function pop(a, b = '', ms = 1000, cls = '') { const p = $('pop'); p.children[0].textContent = a; p.children[1].textContent = b; p.className = 'on ' + cls; $('incoming').className = ''; clearTimeout(pop.t); pop.t = setTimeout(() => { p.className = ''; }, ms); }
const sideText = (s) => (Math.abs(s || 0) < 700 ? '' : `侧旋 ${Math.round(Math.abs(s) / 100) * 100}，往${s > 0 ? '右' : '左'}拐`);
const spinText = (t) => (Math.abs(t) < 400 ? '不转' : `${t > 0 ? '上旋' : '下旋'} ${Math.round(Math.abs(t) / 100) * 100} 转/分`), cls = (t) => (t > 700 ? 'top' : t < -500 ? 'back' : '');
const WHY = { net: '下网', out: '出界', own: '没过网', serve: '发球失误', winner: '得分' }, MISS = { early: ['挥早了', '等圈合拢再挥'], late: ['挥晚了', '再早一点'], reach: ['没够着', ''] };
function onEvents() {
  for (const e of sim.drainEvents()) {
    if ((e.type === 'hit' || e.type === 'whiff') && e.by === 0 && phoneLive()) { const I = view.inside && view.art.arms.info; logPose.push({ q: view.pose.q.map((x) => +x.toFixed(3)), side: e.side || null, kind: e.kind || 'miss', ...(I && I.F ? { bend: Math.round(I.bend), twist: Math.round(I.twist), elbow: Math.round(I.elbow) } : {}) }); if (logPose.length > 80) logPose.shift(); }          // what the phone and the own arm did, for the copied data
    view.event(e, sim); if (['semi', 'final'].includes(cfg.art) && started) { if (e.type === 'hit') sfx.hall(Math.min(1, sim.rally / 9)); else if (e.type === 'point') sfx.cheer(Math.min(1, 0.25 + e.rally * 0.09)); else if (e.type === 'streak' && e.n % 5 === 0) sfx.cheer(0.3); } if (tutor) { tutor.event(e); view.show.side = tutor.L.type === 'side' && tutor.good < 3; if (e.type !== 'bounce') teachUi(); }
    if (e.type === 'hit') {
      sfx.racket(e.speed); { const k = Math.max(0, Math.min(1, (e.speed - 8) / 8)), q = view.project(e.pos); view.impact(e.pos, k); fx.hit(q[0], q[1], k); } if (Math.abs(e.top) > 2800) sfx.brush(); const me = e.by === 0 && sim.P[0].human;
      if (me && !sim.demo) {
        $('incoming').className = ''; const err = e.errPitch, head = `<b>${e.kind === 'serve' && e.label ? '发球 · ' + e.label : SHOT_CN[e.kind] || '击球'}</b>　${Math.round(e.speed * 3.6)} km/h<br><span class="${cls(e.top)}">${spinText(e.top)}</span>${sideText(e.side_) ? `<br><span class="side">${sideText(e.side_)}</span>` : ''}`; const dr = sim.drill, weak = dr && dr.aim && e.kind !== 'serve' && (dr.aim > 0 ? e.top < dr.aim * 0.5 : e.top > dr.aim * 0.4);
        $('shot').innerHTML = head + (e.kind === 'serve' ? '' : `${e.foot < 0.85 ? `<br><span class="feet">${e.foot < 0.5 ? '没跑到位，勉强够到' : '脚步差一点'}：力量 −${Math.round(42 * (1 - e.foot))}%</span>` : ''}<br>时机 ${Math.abs(e.timingMs) < 1 ? '正好' : (e.timingMs < 0 ? '早 ' : '晚 ') + Math.abs(Math.round(e.timingMs)) + ' ms'}` + (e.live && phoneLive() ? `<br>拍面${err > 0 ? '偏后仰' : '偏前倾'} ${Math.abs(err).toFixed(0)}°，辅助修正 ${Math.abs(e.assist).toFixed(0)}°` : ''));
        if (tutor) { /* the lesson panel speaks */ } else if (e.kind === 'serve') pop(e.label || '', `${Math.round(e.speed * 3.6)} km/h　${e.timing === 'early' ? '挥早了' : e.timing === 'late' ? '挥晚了' : '时机好'}`, 800); else if (weak) pop(dr.aim > 0 ? '多往上摩擦' : '拍面后仰，往下切', '', 500); else if (e.crisp) pop('正好！', '发力加成', 450);
        if (host) host.send({ t: 'fb', timing: e.timing, ms: e.timingMs || 0, kind: e.kind, kmh: e.speed * 3.6, top: e.top, side: e.side_ });
      } else if (e.by === 1 && sim.P[0].human && !(tutor && (tutor.L.blind || tutor.L.type === 'quiz'))) { const i = $('incoming'); $('pop').className = ''; i.className = 'on ' + cls(e.top); i.textContent = `来球：${SHOT_CN[e.kind] || ''}　${spinText(e.top)}${Math.abs(e.side_) > 900 ? `　侧旋往${e.side_ > 0 ? '右' : '左'}拐，往${e.side_ > 0 ? '右' : '左'}打` : ''}${sim.plan && sim.plan.side && !sim.plan.out ? (sim.plan.side === 'fh' ? '　→ 正手' : '　→ 反手') : ''}`; if (e.label) $('why').textContent = e.label; }
    } else if (e.type === 'bounce') { if (e.type && e.pos) { if (e.side !== undefined) { if (e.edge) { sfx.edge(); pop('擦边！', '', 800); } else sfx.table(4); view.mark(e.pos, sim.lastShot ? sim.lastShot.top : 0); } else if (!e.dead) sfx.floor(); } }
    else if (e.type === 'streak') { paintScore(); if (e.n % 10 === 0) pop(`连续 ${e.n} 板`, '', 900); }
    else if (e.type === 'net') { sfx.net(); view.netHit(e); }
    else if (e.type === 'rim') sfx.edge();
    else if (e.type === 'whiff' && e.by === 0 && tutor) lastWhiff = e;
    else if (e.type === 'whiff' && e.by === 0) { lastWhiff = e; const [a, b] = MISS[e.reason]; pop(a, e.reason === 'reach' ? '' : `差了 ${Math.abs(Math.round(e.timingMs))} ms，${b}`); if (host) host.send({ t: 'fb', timing: 'whiff', ms: e.timingMs || 0, why: e.reason }); }
    else if (e.type === 'toss') { sfx.brush(); }
    else if (e.type === 'caught') pop('没打到，再抛一次', '', 800);
    else if (e.type === 'noball' && e.reason === 'out') { pop('不用打，出界', '', 700); if (host) host.send({ t: 'fb', timing: 'whiff', why: 'out' }); }
    else if (e.type === 'idea' && e.by === 1) { $('why').textContent = e.reason; $('ideas').innerHTML = e.thoughts.map((t) => `<li class="${t.picked ? 'on' : ''}">${t.text}<span title="自己估计的上台率 / 给对手的压力">上台 ${Math.round(t.pIn * 100)}%　压力 ${Math.round(t.press * 100)}</span></li>`).join(''); }
    else if (e.type === 'let') pop('擦网重发');
    else if (e.type === 'point' && tutor) $('incoming').className = '';
    else if (e.type === 'point') { $('incoming').className = ''; let why = ''; if (e.loser === 0 && sim.P[0].human && e.why !== 'serve') { const q = sim.human.shots[sim.human.shots.length - 1], d = e.why === 'winner' ? (lastWhiff ? (lastWhiff.reason === 'reach' ? { id: 'reach', text: '球太偏，没跑到位' } : { id: lastWhiff.reason, text: lastWhiff.reason === 'early' ? '挥早了' : '挥晚了' }) : diagnose(null)) : diagnose(q, e.why); why = d.text; losses[d.id] = (losses[d.id] || 0) + 1; if (q && e.why !== 'winner') q.why = d.id; } lastWhiff = null; if (sim.mode !== 'feed') { const w = e.winner === 0, hum = sim.P[0].human; pop(hum ? (w ? '得分' : '丢分') : `${sim.P[e.winner].style.name}得分`, why ? `${e.why === 'winner' ? '' : WHY[e.why] + '。'}${why}` : `${e.why === 'winner' ? '对方没接到' : (hum ? (w ? '对方' : '你') : '') + WHY[e.why]}　${e.rally} 拍`, why ? 1900 : 1150, hum ? (w ? 'win' : 'lose') : ''); const n = $(w ? 'p0' : 'p1'); n.classList.add('up'); setTimeout(() => n.classList.remove('up'), 1200); if (hum) { w ? sfx.won() : sfx.lost(); if (host) host.send({ t: 'res', won: w }); } } else if (e.loser === 0 && e.why !== 'winner') pop(WHY[e.why], why, 1100); paintScore(); }
    else if (e.type === 'over') pop(e.winner === 0 ? '你赢了' : '对手赢了', '挥拍或按空格再来一局', 60000, 'big');
    else if (e.type === 'serve-ready') { paintScore(); if (e.by === 0 && sim.P[0].human) pop('你发球', phoneLive() ? '① 往上抬，把球抛起　② 球落到胸口高度，往前挥' : '挥一下抛球，球落下来时再挥一下', 1500); }
  }
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
function summary() {
  const s = allShots(), ph = s.filter((q) => q.phone), done = s.filter((q) => q.ok !== null);
  return { 击球: s.length, 上台率: done.length ? done.filter((q) => q.ok).length / done.length : null, 无辅助上台率: ph.length ? ph.filter((q) => q.rawIn).length / ph.length : null, 时机均值ms: mean(s.map((q) => q.dt)), 时机波动ms: sd(s.map((q) => q.dt)), 拍面偏差deg: mean(ph.map((q) => q.errP)), 拍面波动deg: sd(ph.map((q) => q.errP)), 挥拍速度: mean(s.map((q) => q.swing)), 个人节奏ms: sim.human.bias, 挥空: sim.stats.whiffs, 用错正反手: s.filter((q) => q.wrong).length };
}
function paintStats() {
  const q = summary(), pc = (v) => (v === null ? '—' : Math.round(v * 100) + '%'), n = q.击球;
  const rows = [['击球', n], ['回球上台', pc(q.上台率)], ['同样的挥拍不加辅助', pc(q.无辅助上台率)], ['时机波动', n > 1 ? `±${Math.round(q.时机波动ms)} ms` : '—'], ['拍面波动', q.无辅助上台率 === null ? '—' : `±${q.拍面波动deg.toFixed(0)}°`], ['平均挥拍速度', n ? q.挥拍速度.toFixed(1) + ' m/s' : '—']];
  { const L = Object.entries(losses).sort((a, b) => b[1] - a[1]).slice(0, 4); $('losses').textContent = L.length ? '丢球原因：' + L.map(([k, v]) => `${REASON[k] || k} ${v}`).join('，') : ''; }
  $('stats').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}
$('copy').onclick = async () => { const t = JSON.stringify({ 输入: inMode, 手机传感器: diag, 发球记录: [...logServes, ...(sim.human.serves || [])].slice(-40), 丢球原因: Object.fromEntries(Object.entries(losses).map(([k, v]) => [REASON[k] || k, v])), 教学记录: [...teachLog, ...(tutor ? tutor.log : [])].slice(-150), 引拍次数: sim.human.takebacks || 0, 学到的挥拍方向: sim.human.sweep, 屏幕是正手面的可信度: sim.human.faceOk ?? null, 手的姿势: logPose.slice(-60), 挥空明细: (sim.human.misses || []).slice(-60), 设置: cfg, 汇总: summary(), 每一拍: allShots().slice(-200).map((s) => ({ ...s, V: s.V.map((v) => +v.toFixed(2)) })) }, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { /* */ } $('copy').textContent = ok ? '已复制' : '复制失败'; setTimeout(() => { $('copy').textContent = '复制数据'; }, 1500); };

// ------------------------------------------------------------------ input
function swing(sw) { unlock(); if (!started) return; if (sim.phase === 'over') { sim.restart(); $('pop').className = ''; paintScore(); return; } sim.swing(sw); }
attachDesktop($('gl'), { swing: (s) => { if (!phoneLive()) swing(s); }, pre: () => { if (started && !phoneLive()) sim.swingPre(); }, key: (e) => { if (tutor && /^Digit[1-9]$/.test(e.code)) choose(+e.code.slice(5) - 1); if (e.code === 'KeyP' || e.code === 'Escape') pause(); } });
function pause() { if (!started) return; sim.paused = !sim.paused; if (sim.paused) { pop('暂停', '按 P 继续', 1e8, 'big'); sfx.hush(); } else $('pop').className = ''; pushState(); }
const phoneLive = () => !!(view.pose && performance.now() - view.pose.at < 1500);
function onPhone(m) {
  const R = hand === 'L' ? { L: 'fh', R: 'bh' } : { R: 'fh', L: 'bh' };
  if (m.t === 'hello') { inMode = `手机 ${m.grip === 'pen' ? '直拍' : '横拍'} ${m.ua}`; view.grip = m.grip; if (m.hand !== hand) { hand = m.hand; if (sim) sim.P[0].hand = hand; } if (!started) introReady(); lastState = ''; pushState(); }
  else if (m.t === 'diag') diag = { ...m, rttMs: host.rttMs };
  else if (m.t === 'pose') { view.pose = { q: m.q, at: performance.now() }; if (m.sp < 2) sim.setPose(m.side ? R[m.side] : null); }
  else if (m.t === 'toss') sim.tossUp();
  else if (m.t === 'swingpre') sim.swingPre();
  else if (m.t === 'swing') swing({ V: m.V, n: m.n, side: null, ageMs: m.ageMs });
  else if (m.t === 'opt') choose(m.n);
  else if (m.t === 'btn') { if (m.id === 'pause') pause(); else { if (!started) begin(cfg.mode === 'demo' ? 'match' : cfg.mode); sim.recenter(); } }
}
function connectPhone() {
  if (host) return; $('ph-go').hidden = true; $('ph-msg').textContent = '正在准备…';
  host = createRemoteHost({ local: qs.get('local') === '1', controllerBase: new URL('controller.html', location.href).href, onMessage: onPhone, onStatus: (st) => {
    const ok = st.connected; $('ph-st').textContent = ok ? `已连接${st.rttMs != null ? ` ${st.rttMs} ms` : ''}` : ''; $('qr').hidden = ok || st.state === 'starting'; if (!started) { if (ok) introReady(); else { $('i-qrbox').classList.remove('ready'); drawQR($('i-qr'), st.controllerUrl, 6).catch(() => {}); $('i-st').textContent = st.message && st.state !== 'waiting' ? st.message : '用手机扫码，手机就是球拍'; $('i-code').innerHTML = `<small>或在手机上打开同一个网址，输入</small><b>${st.roomCode}</b><small>输过一次就会记住，下次打开自动连上</small>`; } }
    if (!ok) { drawQR($('qr'), st.controllerUrl, 5).catch(() => {}); $('ph-msg').innerHTML = ''; const t = document.createElement('span'); t.textContent = (location.protocol !== 'https:' && qs.get('local') !== '1' ? '注意：手机只在 HTTPS 页面开放动作感应，请部署后再扫码。' : '手机扫码，或在手机上打开同一网址输入 ') + ' '; const b = document.createElement('b'); b.textContent = st.roomCode; $('ph-msg').append(t, b); if (st.message) { const p = document.createElement('div'); p.textContent = st.message; $('ph-msg').append(p); } } else $('ph-msg').textContent = '手机转动，画面里的球拍跟着转。左右偏了就在手机上重新对准。';
  } });
}
let lastState = ''; function pushState() { if (!host) return; const s = { t: 'state', phase: sim.phase, youServe: sim.server === 0, you: board()[0], ai: board()[1], paused: sim.paused }, k = JSON.stringify(s); if (k !== lastState) { lastState = k; host.send(s); } }
$('ph-go').onclick = connectPhone;
function begin(mode) { if (mode !== 'demo' && host && !host.hello) $('ph-go').hidden = true; started = true; cfg.mode = mode; $('intro').hidden = true; paintMode(); modeUi(); unlock(); newSim(); sim.phaseT = mode === 'demo' ? 0.8 : 1.8; if (mode !== 'demo') pop('准备', '', 1300); }
function introReady() { $('i-qrbox').classList.add('ready'); $('i-st').textContent = '手机连上了。把手机顶端指向屏幕，在手机上点“我正指着屏幕”，就开始。'; $('i-code').textContent = ''; }
$('i-mouse').onclick = () => begin(cfg.mode === 'demo' ? 'match' : cfg.mode); $('i-demo').onclick = () => begin('demo');

// opened on a phone: most likely it is meant to be the racket
if (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 560) { const a = document.createElement('a'); a.id = 'as-racket'; a.href = 'controller.html'; a.textContent = '把这部手机当球拍'; $('intro').querySelector('h1, h2, p, div').before(a); }
// preview copy (<html data-preview>): hosted where the browser gives the page neither motion sensors nor WebRTC, so no phone racket there
if (document.documentElement.hasAttribute('data-preview')) { $('i-qrbox').hidden = $('ph-go').hidden = true; $('i-mouse').classList.remove('ghost'); $('i-mouse').textContent = '用鼠标或手指打'; $('ph-msg').textContent = '这个预览页不能连手机球拍，部署到 GitHub Pages 后才能用。'; }
// ------------------------------------------------------------------ loop
if (innerWidth < 860) document.body.classList.add('noside');
modeUi(); drillUi(); paintStyles(); paintPreset(); newSim(); spinUi(); paintStats(); new ResizeObserver(() => view.resize()).observe($('stage'));
if (!document.documentElement.hasAttribute('data-preview')) connectPhone();
let last = performance.now(), n = 0;
let ran = 0; function steps() { const p = sim.P[0], v = Math.hypot(p.vx, p.vz); if (started && !sim.paused && ran > 1.6 && v < 0.7) sfx.squeak(); ran = v < 0.3 ? 0 : Math.max(ran * 0.98, v); }
function frame(t) { const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; if (started) sim.step(dt); onEvents(); faceGauge(); if (['semi', 'final'].includes(cfg.art)) steps(); view.render(sim, dt); fx.draw(dt, cfg.art === 'anime'); if (++n % 10 === 0) { pushState(); paintStats(); if (sim.human.nBias > 4 && phoneLive()) { cfg.bias = Math.round(sim.human.bias); if (n % 600 === 0) save(); } } requestAnimationFrame(frame); }
requestAnimationFrame(frame);
