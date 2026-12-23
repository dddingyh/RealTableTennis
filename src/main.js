import { Sim, DEFAULTS } from './game/sim.js';
import { STYLES, LEVELS, DRILLS, SHOT_CN } from './game/styles.js';
import { View } from './view/scene.js';
import { attachDesktop } from './input/desktop.js';
import { createFx } from './ui/fx.js';
import { sfx, unlock } from './audio/sfx.js';
import { createRemoteHost, drawQR } from './net/host.js';

const $ = (id) => document.getElementById(id), qs = new URLSearchParams(location.search), KEY = 'realtabletennis.lab.v1';
const PRESET = { easy: [0.97, 0.6], std: [0.94, 0.68], adv: [0.86, 0.85], raw: [0, 0.7] };
let cfg = { mode: 'match', style: 'looper', level: 1, assist: 0.94, ts: 0.68, spin: 'mix', fspeed: 0.4, drill: 'fhDrive', spread: 0.3, sway: 1, cue: true, art: 'real', bias: DEFAULTS.BIAS0 }; try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* */ }
if (!STYLES[cfg.style]) cfg.style = 'looper';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* */ } };
{ const a = qs.get('art'); if (['real', 'anime', 'lab'].includes(a)) cfg.art = a; } if (!['real', 'anime', 'lab'].includes(cfg.art)) cfg.art = 'real';
const view = new View($('gl'), cfg.art, cfg.style, (l) => { const e = $('art-st'); e.textContent = !l ? '' : l.error ? '画面素材加载失败，请检查网络后再点一次' : `正在加载画面 ${Math.round(l.k * 100)}%`; document.body.classList.toggle('loading', !!(l && !l.error)); if (!l) document.body.dataset.art = cfg.art; }), fx = createFx($('fx')), artUi = () => {}; let sim, host = null, hand = 'R', started = false, inMode = '鼠标 / 键盘', diag = null, logShots = [], logServes = [];

function newSim() {
  if (sim) keepShots(); const other = { looper: 'chopper', chopper: 'looper', speed: 'tricky', tricky: 'speed' }[cfg.style];
  sim = new Sim({ mode: started ? cfg.mode : 'match', seed: (Math.random() * 1e9) | 0, styles: [other, cfg.style], levels: [Math.max(2, cfg.level), cfg.level], hands: [hand, 'R'], feed: { spin: cfg.spin, speed: cfg.fspeed, drill: cfg.drill, spread: cfg.spread }, tuning: { ASSIST: cfg.assist, timeScale: cfg.ts, BIAS0: cfg.bias } });
  view.setOpponent(STYLES[cfg.style].color, cfg.style); $('ideas').innerHTML = ''; $('why').textContent = ''; $('shot').innerHTML = ''; paintScore(); window.__lab = { sim, view, cfg, get host() { return host; } };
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
function modeUi() { $('feedbox').hidden = cfg.mode !== 'feed'; $('opp').hidden = cfg.mode === 'feed'; $('brain').hidden = cfg.mode === 'feed'; $('data').hidden = cfg.mode === 'demo'; }
$('styles').innerHTML = Object.entries(STYLES).map(([k, s]) => `<button data-v="${k}"><b>${s.name}</b><small>${s.tag}</small></button>`).join('');
seg('art', 'art', () => { artUi(); view.setArt(cfg.art); });
const paintStyles = seg('styles', 'style', () => newSim());
function slider(id, k, fmt, fn) { const i = $(id), o = $(id + '-o'); const p = () => { i.value = cfg[k]; o.textContent = fmt(cfg[k]); }; i.oninput = () => { cfg[k] = +i.value; o.textContent = fmt(cfg[k]); save(); fn(); }; p(); return p; }
slider('level', 'level', (v) => LEVELS[v].name, () => { sim.P[1].level = LEVELS[cfg.level]; paintScore(); });
slider('fspeed', 'fspeed', (v) => Math.round(v * 100) + '%', () => { sim.feedCfg.speed = cfg.fspeed; });
slider('spread', 'spread', (v) => (v < 0.05 ? '固定' : Math.round(v * 100) + '%'), () => { sim.feedCfg.spread = cfg.spread; });
slider('sway', 'sway', (v) => ['关', '轻', '标准', '强'][Math.round(v * 2)], () => { view.show.sway = cfg.sway; }); view.show.sway = cfg.sway;
const tune = () => { sim.K.ASSIST = cfg.assist; sim.K.timeScale = cfg.ts; paintPreset(); };
const pA = slider('assist', 'assist', (v) => Math.round(v * 100) + '%', tune), pT = slider('ts', 'ts', (v) => Math.round(v * 100) + '%', tune);
function paintPreset() { for (const b of $('preset').children) { const [a, t] = PRESET[b.dataset.v]; b.classList.toggle('on', Math.abs(a - cfg.assist) < 0.03 && Math.abs(t - cfg.ts) < 0.01); } }
$('preset').onclick = (e) => { const p = PRESET[e.target.dataset.v]; if (!p) return; [cfg.assist, cfg.ts] = p; pA(); pT(); save(); tune(); e.target.blur(); };
$('cue').checked = view.show.cue = cfg.cue; $('cue').onchange = (e) => { cfg.cue = view.show.cue = e.target.checked; save(); };
$('toggle').onclick = () => { document.body.classList.toggle('noside'); view.resize(); };

// ------------------------------------------------------------------ HUD
const board = () => (sim.mode === 'feed' ? [sim.streak, sim.best] : sim.score);
function paintScore() { const [a, b] = board(), fd = sim.mode === 'feed'; $('p0').textContent = a; $('p1').textContent = b; $('srv').className = fd ? '' : 's' + sim.server; $('n0').textContent = fd ? '连续上台' : sim.P[0].human ? '你' : sim.P[0].style.name; $('n1').textContent = fd ? '最好' : `${sim.P[1].style.name}·${sim.P[1].level.name}`; }
function pop(a, b = '', ms = 1000, cls = '') { const p = $('pop'); p.children[0].textContent = a; p.children[0].className = cls; p.children[1].textContent = b; p.className = 'on'; clearTimeout(pop.t); pop.t = setTimeout(() => { p.className = ''; }, ms); }
const sideText = (s) => (Math.abs(s || 0) < 700 ? '' : `侧旋 ${Math.round(Math.abs(s) / 100) * 100}，往${s > 0 ? '右' : '左'}拐`);
const spinText = (t) => (Math.abs(t) < 400 ? '不转' : `${t > 0 ? '上旋' : '下旋'} ${Math.round(Math.abs(t) / 100) * 100} 转/分`), cls = (t) => (t > 700 ? 'top' : t < -500 ? 'back' : '');
const WHY = { net: '下网', out: '出界', own: '没过网', serve: '发球失误', winner: '得分' }, MISS = { early: ['挥早了', '等圈合拢再挥'], late: ['挥晚了', '再早一点'], reach: ['没够着', ''] };
function onEvents() {
  for (const e of sim.drainEvents()) {
    view.event(e, sim);
    if (e.type === 'hit') {
      sfx.racket(e.speed); { const k = Math.max(0, Math.min(1, (e.speed - 8) / 8)), q = view.project(e.pos); view.impact(e.pos, k); fx.hit(q[0], q[1], k); } if (Math.abs(e.top) > 2800) sfx.brush(); const me = e.by === 0 && sim.P[0].human;
      if (me) {
        $('incoming').className = ''; const err = e.errPitch, head = `<b>${e.kind === 'serve' && e.label ? '发球 · ' + e.label : SHOT_CN[e.kind] || '击球'}</b>　${Math.round(e.speed * 3.6)} km/h<br><span class="${cls(e.top)}">${spinText(e.top)}</span>${sideText(e.side_) ? `<br><span class="side">${sideText(e.side_)}</span>` : ''}`; const dr = sim.drill, weak = dr && dr.aim && e.kind !== 'serve' && (dr.aim > 0 ? e.top < dr.aim * 0.5 : e.top > dr.aim * 0.4);
        $('shot').innerHTML = head + (e.kind === 'serve' ? '' : `<br>时机 ${Math.abs(e.timingMs) < 1 ? '正好' : (e.timingMs < 0 ? '早 ' : '晚 ') + Math.abs(Math.round(e.timingMs)) + ' ms'}` + (e.live && phoneLive() ? `<br>拍面${err > 0 ? '偏后仰' : '偏前倾'} ${Math.abs(err).toFixed(0)}°，辅助修正 ${Math.abs(e.assist).toFixed(0)}°` : ''));
        if (e.kind === 'serve') pop(e.label || '', `${Math.round(e.speed * 3.6)} km/h${e.clean ? '　击球干净' : ''}`, 700); else if (weak) pop(dr.aim > 0 ? '多往上摩擦' : '拍面后仰，往下切', '', 500); else if (e.crisp) pop('正好！', '发力加成', 450);
        if (host) host.send({ t: 'fb', timing: e.timing, ms: e.timingMs || 0, kind: e.kind, kmh: e.speed * 3.6, top: e.top, side: e.side_ });
      } else if (e.by === 1 && sim.P[0].human) { const i = $('incoming'); i.className = 'on ' + cls(e.top); i.textContent = `来球：${SHOT_CN[e.kind] || ''}　${spinText(e.top)}${Math.abs(e.side_) > 900 ? `　侧旋往${e.side_ > 0 ? '右' : '左'}拐` : ''}${sim.plan && sim.plan.side && !sim.plan.out ? (sim.plan.side === 'fh' ? '　→ 正手' : '　→ 反手') : ''}`; if (e.label) $('why').textContent = e.label; }
    } else if (e.type === 'bounce') { if (e.type && e.pos) { if (e.side !== undefined) { if (e.edge) { sfx.edge(); pop('擦边！', '', 800); } else sfx.table(4); view.mark(e.pos, sim.lastShot ? sim.lastShot.top : 0); } else if (!e.dead) sfx.floor(); } }
    else if (e.type === 'streak') { paintScore(); if (e.n % 10 === 0) pop(`连续 ${e.n} 板`, '', 900); }
    else if (e.type === 'net') { sfx.net(); view.netHit(e); }
    else if (e.type === 'rim') sfx.edge();
    else if (e.type === 'whiff' && e.by === 0) { const [a, b] = MISS[e.reason]; pop(a, e.reason === 'reach' ? '' : `差了 ${Math.abs(Math.round(e.timingMs))} ms，${b}`); if (host) host.send({ t: 'fb', timing: 'whiff', ms: e.timingMs || 0, why: e.reason }); }
    else if (e.type === 'toss') { sfx.brush(); }
    else if (e.type === 'caught') pop('没打到，再抛一次', '', 800);
    else if (e.type === 'noball' && e.reason === 'out') { pop('不用打，出界', '', 700); if (host) host.send({ t: 'fb', timing: 'whiff', why: 'out' }); }
    else if (e.type === 'idea' && e.by === 1) { $('why').textContent = e.reason; $('ideas').innerHTML = e.thoughts.map((t) => `<li class="${t.picked ? 'on' : ''}">${t.text}<span title="自己估计的上台率 / 给对手的压力">上台 ${Math.round(t.pIn * 100)}%　压力 ${Math.round(t.press * 100)}</span></li>`).join(''); }
    else if (e.type === 'let') pop('擦网重发');
    else if (e.type === 'point') { $('incoming').className = ''; if (sim.mode !== 'feed') { const w = e.winner === 0, hum = sim.P[0].human; pop(hum ? (w ? '得分' : '丢分') : `${sim.P[e.winner].style.name}得分`, `${e.why === 'winner' ? (w || !hum ? '对方没接到' : '没接到') : (hum ? (w ? '对方' : '你') : '') + WHY[e.why]}　${e.rally} 拍`, 1150); if (hum) { w ? sfx.won() : sfx.lost(); if (host) host.send({ t: 'res', won: w }); } } else if (e.loser === 0 && e.why !== 'winner') pop(WHY[e.why], '', 600); paintScore(); }
    else if (e.type === 'over') pop(e.winner === 0 ? '你赢了' : '对手赢了', '挥拍或按空格再来一局', 60000);
    else if (e.type === 'serve-ready') { paintScore(); if (e.by === 0 && sim.P[0].human) pop('你发球', phoneLive() ? '① 往上抬，把球抛起　② 球落下来时往前挥' : '挥一下抛球，球落下来时再挥一下', 1500); }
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
  $('stats').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}
$('copy').onclick = async () => { const t = JSON.stringify({ 输入: inMode, 手机传感器: diag, 发球记录: [...logServes, ...(sim.human.serves || [])].slice(-40), 引拍次数: sim.human.takebacks || 0, 学到的挥拍方向: sim.human.sweep, 挥空明细: (sim.human.misses || []).slice(-60), 设置: cfg, 汇总: summary(), 每一拍: allShots().slice(-200).map((s) => ({ ...s, V: s.V.map((v) => +v.toFixed(2)) })) }, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { /* */ } $('copy').textContent = ok ? '已复制' : '复制失败'; setTimeout(() => { $('copy').textContent = '复制数据'; }, 1500); };

// ------------------------------------------------------------------ input
function swing(sw) { unlock(); if (!started) return; if (sim.phase === 'over') { sim.restart(); $('pop').className = ''; paintScore(); return; } sim.swing(sw); }
attachDesktop($('gl'), { swing: (s) => { if (!phoneLive()) swing(s); }, pre: () => { if (started && !phoneLive()) sim.swingPre(); }, key: (e) => { if (e.code === 'KeyP' || e.code === 'Escape') pause(); } });
function pause() { if (!started) return; sim.paused = !sim.paused; if (sim.paused) pop('暂停', '按 P 继续', 1e8); else $('pop').className = ''; pushState(); }
const phoneLive = () => !!(view.pose && performance.now() - view.pose.at < 1500);
function onPhone(m) {
  const R = hand === 'L' ? { L: 'fh', R: 'bh' } : { R: 'fh', L: 'bh' };
  if (m.t === 'hello') { inMode = `手机 ${m.grip === 'pen' ? '直拍' : '横拍'} ${m.ua}`; if (m.hand !== hand) { hand = m.hand; if (sim) sim.P[0].hand = hand; } if (!started) introReady(); lastState = ''; pushState(); }
  else if (m.t === 'diag') diag = { ...m, rttMs: host.rttMs };
  else if (m.t === 'pose') { view.pose = { q: m.q, at: performance.now() }; if (m.sp < 2) sim.setPose(m.side ? R[m.side] : null); }
  else if (m.t === 'toss') sim.tossUp();
  else if (m.t === 'swingpre') sim.swingPre();
  else if (m.t === 'swing') swing({ V: m.V, n: m.n, side: null, ageMs: m.ageMs });
  else if (m.t === 'btn') { if (m.id === 'pause') pause(); else { if (!started) begin(cfg.mode === 'demo' ? 'match' : cfg.mode); sim.recenter(); } }
}
function connectPhone() {
  if (host) return; $('ph-go').hidden = true; $('ph-msg').textContent = '正在准备…';
  host = createRemoteHost({ local: qs.get('local') === '1', controllerBase: new URL('controller.html', location.href).href, onMessage: onPhone, onStatus: (st) => {
    const ok = st.connected; $('ph-st').textContent = ok ? `已连接${st.rttMs != null ? ` ${st.rttMs} ms` : ''}` : ''; $('qr').hidden = ok || st.state === 'starting'; if (!started) { if (ok) introReady(); else { $('i-qrbox').classList.remove('ready'); drawQR($('i-qr'), st.controllerUrl, 6).catch(() => {}); $('i-st').textContent = st.message && st.state !== 'waiting' ? st.message : '用手机扫码，手机就是球拍'; $('i-code').textContent = st.roomCode; } }
    if (!ok) { drawQR($('qr'), st.controllerUrl, 5).catch(() => {}); $('ph-msg').innerHTML = ''; const t = document.createElement('span'); t.textContent = (location.protocol !== 'https:' && qs.get('local') !== '1' ? '注意：手机只在 HTTPS 页面开放动作感应，请部署后再扫码。' : '手机扫码，或打开同一网址输入房间号 ') + ' '; const b = document.createElement('b'); b.textContent = st.roomCode; $('ph-msg').append(t, b); if (st.message) { const p = document.createElement('div'); p.textContent = st.message; $('ph-msg').append(p); } } else $('ph-msg').textContent = '手机转动，画面里的球拍跟着转。左右偏了就在手机上重新对准。';
  } });
}
let lastState = ''; function pushState() { if (!host) return; const s = { t: 'state', phase: sim.phase, youServe: sim.server === 0, you: board()[0], ai: board()[1], paused: sim.paused }, k = JSON.stringify(s); if (k !== lastState) { lastState = k; host.send(s); } }
$('ph-go').onclick = connectPhone;
function begin(mode) { if (mode !== 'demo' && host && !host.hello) $('ph-go').hidden = true; started = true; cfg.mode = mode; $('intro').hidden = true; paintMode(); modeUi(); unlock(); newSim(); sim.phaseT = mode === 'demo' ? 0.8 : 1.8; if (mode !== 'demo') pop('准备', '', 1300); }
function introReady() { $('i-qrbox').classList.add('ready'); $('i-st').textContent = '手机连上了。把手机顶端指向屏幕，在手机上点“我正指着屏幕”，就开始。'; $('i-code').textContent = ''; }
$('i-mouse').onclick = () => begin(cfg.mode === 'demo' ? 'match' : cfg.mode); $('i-demo').onclick = () => begin('demo');

// preview copy (<html data-preview>): hosted where the browser gives the page neither motion sensors nor WebRTC, so no phone racket there
if (document.documentElement.hasAttribute('data-preview')) { $('i-qrbox').hidden = $('ph-go').hidden = true; $('i-mouse').classList.remove('ghost'); $('i-mouse').textContent = '用鼠标或手指打'; $('ph-msg').textContent = '这个预览页不能连手机球拍，部署到 GitHub Pages 后才能用。'; }
// ------------------------------------------------------------------ loop
if (innerWidth < 860) document.body.classList.add('noside');
modeUi(); drillUi(); paintStyles(); paintPreset(); newSim(); paintStats(); new ResizeObserver(() => view.resize()).observe($('stage'));
if (!document.documentElement.hasAttribute('data-preview')) connectPhone();
let last = performance.now(), n = 0;
function frame(t) { const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; if (started) sim.step(dt); onEvents(); view.render(sim, dt); fx.draw(dt, cfg.art === 'anime'); if (++n % 10 === 0) { pushState(); paintStats(); if (sim.human.nBias > 4 && phoneLive()) { cfg.bias = Math.round(sim.human.bias); if (n % 600 === 0) save(); } } requestAnimationFrame(frame); }
requestAnimationFrame(frame);
