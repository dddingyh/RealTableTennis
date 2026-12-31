// Phone page: sensors -> motion.js -> {swing, swingpre, pose} to the game.   ?room=ABC234  &local=1 (same browser)  &sim=1 (synthetic phone, keys 1-4)
import { createMotion } from './motion.js';
import { PhoneSim, STROKES } from './imu_sim.js';
import { createRemoteClient } from '../net/client.js';
import { normalizeRoomCode } from '../net/protocol.js';
import { PROTOCOL_VERSION } from '../config.js';
import { elevation } from '../physics/vec.js';

const $ = (id) => document.getElementById(id), qs = new URLSearchParams(location.search), SIM = qs.get('sim') === '1', LOCAL = qs.get('local') === '1', KEY = 'realtabletennis.ctl.v1';
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let store = {}; try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* private mode */ }
const S = { hand: store.hand || 'R', grip: store.grip || 'shake', room: normalizeRoomCode(qs.get('room')) || (LOCAL ? null : normalizeRoomCode(store.room)), playing: false, samples: 0, swings: 0, off: 0, sign: IOS ? -1 : 1, signVotes: 0, poseT: 0, paused: false };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ hand: S.hand, grip: S.grip, room: S.room })); } catch (e) { /* */ } };
const motion = createMotion({ accSign: SIM ? 1 : S.sign }); let client = null, sim = null;
window.__ctl = { S, motion, get sim() { return sim; } };

function show(id) { for (const e of document.querySelectorAll('.screen')) e.hidden = e.id !== id; }
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { $('toast').hidden = true; }, 1800); }
for (const [id, k] of [['seg-hand', 'hand'], ['seg-grip', 'grip']]) {
  const paint = () => { for (const b of $(id).children) { b.classList.toggle('on', b.dataset.v === S[k]); b.setAttribute('aria-pressed', b.dataset.v === S[k]); } if (k === 'grip') $('grip-t').textContent = S.grip === 'pen' ? '直拍：像拿笔一样捏住手机下端，顶端（拍头）朝下。屏幕这面是正手（黑胶皮），背面是反手（红胶皮）。' : '横拍：像握手一样攥住手机下端，顶端是拍头。屏幕这面是正手（黑胶皮），背面是反手（红胶皮）。不懂球就选横拍。'; }; paint();
  $(id).onclick = (e) => { const b = e.target.closest('[data-v]'), v = b && b.dataset.v; if (v) { S[k] = v; save(); paint(); hello(); } };
}

// ---- sound: the hit is heard from the "racket" in your hand
let ac = null; const audio = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch (e) { /* */ } };
function tock(f = 1150, v = 0.5, d = 0.05) { if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02); }
const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* */ } };

// ---- link
const send = (m, o) => (client ? client.send(m, o) : false);
function helloMsg() { return { t: 'hello', v: PROTOCOL_VERSION, hand: S.hand, grip: S.grip, ua: navigator.userAgent.slice(0, 120) }; }
function hello() { send(helloMsg()); }
function connect() {
  client = createRemoteClient({ room: S.room, local: LOCAL, makeHello: helloMsg,
    onStatus: (st) => { const ok = st.state === 'connected'; $('conn').className = 'pill' + (ok ? ' ok' : ''); $('conn').textContent = ok ? `已连接${st.rttMs != null ? ' ' + st.rttMs + 'ms' : ''}` : st.message || '连接中'; if (!S.playing) $('hint').textContent = ok ? '已连上电脑' : st.message || '连接中…'; },
    onMessage: (m) => {
      if (m.t === 'fb') feedback(m);
      else if (m.t === 'state') { $('score').textContent = `${m.you} : ${m.ai}`; S.paused = m.paused; $('pause').textContent = m.paused ? '继续' : '暂停'; if (m.phase === 'serve' && m.youServe && S.phase !== 'serve') { $('card').className = ''; $('fb').textContent = '你发球'; $('sub').innerHTML = '① 球拍往上一抬，把球抛起<br>② 球落到胸口高度时，往前挥'; } S.phase = m.phase; S.youServe = m.youServe; }
      else if (m.t === 'ask') { $('ask').hidden = !m.opts.length; $('ask-q').textContent = m.q; $('ask-o').replaceChildren(...m.opts.map((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = o; b.onclick = () => { $('ask').hidden = true; audio(); send({ t: 'opt', n: i }); }; return b; })); }
      else if (m.t === 'res') buzz(m.won ? [40, 60, 40] : 120);
    } });
}
const CN = { loop: '弧圈', drive: '攻球', flat: '平击', push: '搓球', chop: '削球', smash: '扣杀', block: '挡球', serve: '发球' };
const WHY = { early: '挥早了', late: '挥晚了', reach: '没够着', out: '这球出界，不用打', none: '还没到你打' };
function feedback(m) {
  const whiff = m.timing === 'whiff'; $('card').className = m.timing;
  $('fb').textContent = whiff ? WHY[m.why] || '没打到' : CN[m.kind] || '击球';
  $('sub').textContent = whiff ? (m.why === 'early' || m.why === 'late' ? `差了 ${Math.abs(Math.round(m.ms))} ms` : '') : `${Math.round(m.kmh)} km/h　${m.top >= 0 ? '上旋' : '下旋'} ${Math.abs(Math.round(m.top / 100) * 100)} 转/分${Math.abs(m.side || 0) >= 700 ? `　侧旋 ${Math.round(Math.abs(m.side) / 100) * 100} 往${m.side > 0 ? '右' : '左'}拐` : ''}${m.timing === 'perfect' ? '　时机正好' : m.timing === 'early' ? '　偏早' : m.timing === 'late' ? '　偏晚' : ''}`;
  if (!whiff) { tock(m.kind === 'smash' ? 900 : 1200, 0.6); buzz(m.kind === 'smash' ? 45 : 22); }
}

// ---- sensors
function feed(s) {
  S.samples++; if (S.samples % 30 === 0 || S.phase !== S.lastPhase) { S.lastPhase = S.phase; motion.serve = S.phase === 'serve' && S.youServe; }
  for (const e of motion.push(s)) {
    if (e.type === 'toss') { if (S.phase === 'serve' && S.youServe) send({ t: 'toss', ts: e.ts + S.off }); }
    else if (e.type === 'pre') send({ t: 'swingpre', ts: e.ts + S.off });
    else { S.swings++; motion.serve = false; send({ t: 'swing', V: e.V, n: e.n, side: S.grip === 'shake' ? e.side : null, dps: e.dps, ts: e.ts + S.off }); }
  }
  const l = motion.last; if (!l || !S.playing) return;
  if (s.t - S.poseT > 15) { S.poseT = s.t; send({ t: 'pose', q: l.q.map((v) => +v.toFixed(4)), side: S.grip === 'shake' ? l.side : null, sp: +l.sp.toFixed(2), ts: s.t + S.off }, { unreliable: true }); }
  if (S.samples % 6 === 0) {                                  // what the game thinks you are holding right now: forehand / backhand side, face angle
    const f = (l.n[2] < 0 ? 1 : -1) * elevation(l.n) * 57.3, side = S.grip === 'shake' && l.side; if (side) S.sideNow = (side === 'R') === (S.hand === 'R') ? '正手' : '反手';
    $('side').textContent = S.grip === 'shake' ? S.sideNow || '—' : '直拍'; $('face-t').textContent = f < -6 ? `前压 ${Math.round(-f)}°` : f > 6 ? `后仰 ${Math.round(f)}°` : '拍面直立';
  }
}
// sensor diagnostics travel with the copied data, so that a problem on a particular phone can be seen without having that phone
setInterval(() => { if (!client || document.hidden || S.samples === S.dn) return; const n = performance.now(), hz = (S.samples - (S.dn || 0)) * 1000 / (n - (S.dt || n - 1000)); S.dn = S.samples; S.dt = n; const x = motion.axes; send({ t: 'diag', hz: Math.round(hz), order: x.order, sign: motion.sign, signDone: !!S.signDone, checks: x.checks, errXyz: +x.err.xyz.toFixed(3), errZxy: +x.err.zxy.toFixed(3), err0: +x.err0.toFixed(3), fixed: Math.round(motion.corrected), swings: S.swings }); }, 2000);
function onMotion(e) {
  const a = e.accelerationIncludingGravity, r = e.rotationRate; if (!a || a.x === null) return; const now = performance.now(); let t = e.timeStamp; if (!(t > 0) || Math.abs(t - now) > 500) t = now;
  S.acc = a; feed({ t, accG: { x: a.x, y: a.y, z: a.z }, rot: r ? { alpha: r.alpha || 0, beta: r.beta || 0, gamma: r.gamma || 0 } : null });
}
// iOS reports gravity with the opposite sign to the specification; decide from the orientation event instead of trusting the platform name
function onOrient(e) {
  if (e.beta !== null && e.alpha !== null && motion.ready) { const A = e.alpha / 57.2958, B = e.beta / 57.2958, x = -Math.sin(A) * Math.cos(B), y = Math.cos(A) * Math.cos(B); motion.headingRef(Math.atan2(x, y), Math.hypot(x, y)); }        // top edge of the phone seen from above
  if (e.beta === null || !S.acc || S.signDone) return; const b = e.beta / 57.2958, g = e.gamma / 57.2958, up = [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)], a = S.acc, d = up[0] * a.x + up[1] * a.y + up[2] * a.z, m = Math.hypot(a.x, a.y, a.z);
  if (Math.abs(m - 9.81) > 1.5 || Math.abs(d) < 7) return; S.signVotes += Math.sign(d); if (Math.abs(S.signVotes) >= 8) { motion.setAccSign(Math.sign(S.signVotes)); S.signDone = true; }
}
function startSim() {
  sim = new PhoneSim({ hz: 60, seed: 7 }); let last = performance.now();
  setInterval(() => { const n = performance.now(), d = Math.min(120, n - last); last = n; S.off = n - sim.t - d; for (const s of sim.advance(d)) feed(s); }, 12);
  window.addEventListener('keydown', (e) => { const k = STROKES[+e.key - 1]; if (k) sim.swing(k); });
}
// four digits, remembered: opening the page again is enough, and another number can be typed at any time
// The number is typed on buttons of our own: a text field would leave something to undo, and iOS then asks "undo typing?" at every shake of the phone.
let typed = S.room || ''; const roomIn = $('room'), pad = $('pad'); if (S.room) save();
pad.innerHTML = [1, 2, 3, 4, 5, '←', 6, 7, 8, 9, 0].map((k) => `<button type="button" data-k="${k}">${k}</button>`).join('');
const paintRoom = (open) => { roomIn.dataset.v = typed; roomIn.innerHTML = [0, 1, 2, 3].map((i) => `<i${open && i === typed.length ? ' class="on"' : ''}>${typed[i] || ''}</i>`).join(''); pad.hidden = !open; };
const typeRoom = (v) => { typed = v; const c = normalizeRoomCode(typed); paintRoom(!c); if (!c) { if (client) { client.close(); client = null; } S.room = null; $('hint').textContent = typed ? '号码是 4 位数字' : '输入电脑上显示的 4 位数字'; return; } if (c === S.room && client) return; S.room = c; save(); if (client) client.close(); client = null; connect(); };
pad.onclick = (e) => { const k = e.target.dataset.k; if (k === undefined) return; typeRoom(k === '←' ? typed.slice(0, -1) : (typed + k).slice(0, 4)); };
roomIn.onclick = () => typeRoom(''); paintRoom(!S.room);
if (S.room) connect();
$('swap').onclick = $('swap2').onclick = () => { S.playing = false; if (client) client.close(); client = null; S.room = null; show('s-intro'); typeRoom(''); };
$('start').onclick = async () => {
  audio(); const h = $('hint'); let p = null, o = null;
  if (!SIM) { try { p = DeviceMotionEvent.requestPermission ? DeviceMotionEvent.requestPermission() : null; } catch (e) { /* no sensor API */ } try { o = DeviceOrientationEvent.requestPermission ? DeviceOrientationEvent.requestPermission() : null; } catch (e) { /* */ } }
  if (!S.room) { h.textContent = '请输入电脑画面上的 4 位数字'; paintRoom(true); return; }
  try { if (p && (await p) !== 'granted') throw 0; } catch (e) { h.textContent = '没有动作感应权限。请刷新此页，并在弹窗里选“允许”。'; return; }
  try { await o; } catch (e) { /* optional */ }
  if (!client) connect();
  if (SIM) { if (!sim) startSim(); } else { window.addEventListener('devicemotion', onMotion); window.addEventListener('deviceorientation', onOrient); }
  const t0 = performance.now(); while (S.samples < 6 && performance.now() - t0 < 2000) await new Promise((r) => setTimeout(r, 50));
  if (S.samples < 6) { h.textContent = window.isSecureContext ? '没有收到传感器数据：请换用手机自带浏览器打开。' : '浏览器只在 HTTPS 页面开放动作感应，请用 https:// 地址打开。'; return; }
  show('s-center');
};
function recenter() { motion.recenter(); send({ t: 'btn', id: 'recenter', ts: performance.now() }); buzz(20); }
$('center').onclick = () => { recenter(); S.playing = true; show('s-play'); if (sim) sim.swing('ready'); try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch (e) { /* */ } };
$('re').onclick = () => { recenter(); toast('已对准'); };
$('pause').onclick = () => send({ t: 'btn', id: 'pause', ts: performance.now() });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.playing) { audio(); try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch (e) { /* */ } } });
document.addEventListener('gesturestart', (e) => e.preventDefault());
