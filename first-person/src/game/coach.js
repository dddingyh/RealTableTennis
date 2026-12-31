// The coach: says why a ball was lost, and runs the lessons about spin. No DOM, no drawing; works on the events and the recorded strokes of the Sim.
import { clamp, fromAngles } from '../physics/vec.js';
import { TABLE } from '../config.js';

const len = (V) => Math.hypot(...V);
/** Why was this stroke (an entry of sim.human.shots) lost? why: 'out' | 'net' | 'own'. -> {id, text}: the main reason first, in words a player can act on. */
export function diagnose(q, why = '') {
  if (!q) return { id: 'none', text: '没有挥到' };
  if (q.foot !== undefined ? q.foot < 0.6 : q.stretch > 0.4) return { id: 'reach', text: '球太偏，没跑到位' };
  if (Math.abs(q.sideIn || 0) > 700 && Math.abs(q.landX) > TABLE.halfWidth - 0.02 && q.landX * q.sideIn < 0) return { id: 'sidein', text: `侧旋碰拍往${q.sideIn > 0 ? '左' : '右'}弹：来球往${q.sideIn > 0 ? '右' : '左'}拐，就往${q.sideIn > 0 ? '右' : '左'}打` };
  if (q.inTop > 1200 && q.top < -400) return { id: 'cut', text: '往下切了上旋球，要往前上方挥' };
  const e = q.errP;
  if (q.phone && Math.abs(e) > 14) {
    if (e > 0) return { id: 'open', text: q.inTop > 1200 ? `上旋球碰拍会往上弹：拍面再往前压 ${Math.round(e)}°` : `拍面太后仰：往前压 ${Math.round(e)}°` };
    if (why !== 'out' || e < -25) return { id: 'closed', text: q.inTop < -600 ? `下旋球会往下掉：拍面再抬起 ${Math.round(-e)}°` : `拍面压得太多：抬起 ${Math.round(-e)}°` };
  }
  if (Math.abs(q.dt) > 90) return { id: q.dt < 0 ? 'early' : 'late', text: `挥${q.dt < 0 ? '早' : '晚'}了 ${Math.abs(Math.round(q.dt))} 毫秒` };
  if (q.hard > 0.6) return { id: 'heavy', text: '来球又快又转，先求稳，别发力' };
  if (why === 'out' && q.speed > 13.5 && q.top < 1200) return { id: 'flat', text: '打得太平，球压不下来：多往上摩擦' };
  return { id: 'other', text: '差一点，正常失误' };
}
export const REASON = { sidein: '没抵消侧旋', reach: '没跑到位', cut: '切了上旋球', open: '拍面太后仰', closed: '拍面压太多', early: '挥早', late: '挥晚', heavy: '来球太重', flat: '打得太平', other: '正常失误', none: '没挥到' };

export const SPIN = {
  top: { name: '上旋', cue: '橙色尾迹。对手由下往上挥。落台后往前冲，碰到球拍往上弹。', do: '拍面往前压 20° 左右，往前迎，少往上捞。' },
  back: { name: '下旋', cue: '蓝色尾迹。对手由上往下切。球走得慢、发飘，落台后往回收，碰到球拍往下掉。', do: '拍面往后仰 15° 左右，由下往上带。' },
  none: { name: '不转', cue: '白色尾迹。落台后照常弹起，碰到球拍不会跳也不会掉。', do: '拍面稍微往前压，往前上方打。' },
  left: { name: '侧旋往左拐', cue: '紫色尾迹。球在空中往左拐，落台后继续往左。', do: '碰拍会往右弹。拍面朝左，往左边打。' },
  right: { name: '侧旋往右拐', cue: '紫色尾迹。球在空中往右拐，落台后继续往右。', do: '碰拍会往左弹。拍面朝右，往右边打。' },
};
const BALL = { top: { sp: 7.6, top: 3300, side: 0, kind: 'loop' }, back: { sp: 5.0, top: -2700, side: 0, kind: 'push' }, none: { sp: 6.0, top: 60, side: 0, kind: 'drive' }, left: { sp: 6.4, top: 700, side: -2700, kind: 'drive' }, right: { sp: 6.4, top: 700, side: 2700, kind: 'drive' } };
/** face: wanted angle of the racket face in degrees, + = leaning back. */
/** Measured with this engine for ordinary swings: tests/coach.test.mjs checks it. */
export const FACE = { top: [-36, -8], back: [0, 28], none: [-32, -4] };

export const LESSONS = [
  { id: 'see', group: '看懂', name: '认旋转', type: 'quiz', spins: ['top', 'back', 'none', 'left', 'right'], need: 6, ts: 0.42, text: '只看，不用打。看尾迹颜色、对手的挥拍方向和落台后的变化，然后在手机上选。' },
  { id: 'vsTop', group: '应对', name: '接上旋', type: 'face', spins: ['top'], need: 5, ts: 0.5, text: '上旋碰到球拍会往上弹。拍面往前压，往前迎，不要往上捞。' },
  { id: 'vsBack', group: '应对', name: '接下旋', type: 'face', spins: ['back'], need: 5, ts: 0.55, text: '下旋碰到球拍会往下掉。拍面抬起来一点，由下往上带。' },
  { id: 'vsSide', group: '应对', name: '接侧旋', type: 'side', spins: ['right', 'left'], need: 6, ts: 0.5, demos: 2, text: '侧旋球在空中画出一张弓，碰拍后会往弓背那边弹。所以拍面要朝弓弦那边，往那边打。前三个有箭头提示，后面靠自己看。' },
  { id: 'mix', group: '应对', name: '混合应对', type: 'face', spins: ['top', 'back', 'none'], need: 6, ts: 0.55, blind: true, text: '不再告诉你是什么旋转。自己看尾迹和对手动作，调好拍面再打。' },
  { id: 'mkTop', group: '打出', name: '打上旋', type: 'make', spins: ['none'], goal: 'top', need: 4, ts: 0.55, text: '拍面往前压，由下往前上方摩擦球。目标：上旋 1800 转以上，并且上台。' },
  { id: 'mkBack', group: '打出', name: '打下旋', type: 'make', spins: ['none'], goal: 'back', need: 4, ts: 0.55, text: '拍面后仰，往前下方切球的底部。目标：下旋 1200 转以上，并且上台。' },
  { id: 'mkSide', group: '打出', name: '打侧旋', type: 'make', spins: ['none'], goal: 'side', need: 4, ts: 0.55, demos: 2, text: '拍面一直朝着对手，手往旁边横着划，像用抹布从球后面抹过去。目标：侧旋 1200 转以上，并且上台。' },
  { id: 'serve', demos: 1, group: '打出', name: '发球', type: 'serve', need: 6, ts: 0.62, tasks: ['fast', 'fast', 'back', 'back', 'side', 'side'], text: '先抬手把球抛起，等球落到胸口高度再往前挥。' },
];
const TASK = { fast: ['发一个快球', '用力往前挥，28 km/h 以上', (e) => e.speed * 3.6 >= 28 && e.top > -300], back: ['发一个下旋球', '往前下方切', (e) => e.top <= -1200], side: ['发一个侧旋球', '横着擦过去', (e) => Math.abs(e.side_) >= 1000] };

/** Advice for a stroke that did not make the wanted spin. V: hand velocity, face: elevation in rad (+ = back), turn: angle between swing and face in deg. */
export function makeHint(goal, q) {
  const sp = len(q.V) || 1, up = q.V[1] / sp, face = q.facePitch ?? 0;
  if (goal === 'top') return up < 0.12 ? '手再往上走一点' : face > -0.2 ? '拍面再往前压一点' : '方向对了，再快一点';
  if (goal === 'back') return up > -0.25 ? '要往前下方切' : face < 0.15 ? '拍面后仰，朝向上方' : '方向对了，再快一点';
  const turn = q.nYaw === null || q.nYaw === undefined ? 0 : Math.abs(q.sweep - q.nYaw * 180 / Math.PI); return turn < 34 ? `拍面跟着手转了：两者只差 ${Math.round(turn)}°，要差 35° 以上。拍面朝前，只有手横着走` : '方向对了，再快一点';
}

const D = Math.PI / 180, dir = (yaw, up, sp) => { const h = Math.sqrt(1 - up * up); return [Math.sin(yaw * D) * h * sp, up * sp, -Math.cos(yaw * D) * h * sp]; };
/** The model stroke shown before a lesson. s: -1 = forehand of a right-hander (moves to the left), 1 = backhand. face: elevation of the racket face, look: where it looks (deg, + = right). */
export function model(L, spin, s, task) {
  const view = L.goal === 'side' || L.type === 'side' || task === 'side' ? 'top' : 'side', M = (V, face, look, text, aim = 0) => ({ V, n: fromAngles(face * D, look * D, -1), text, aim, view });
  if (L.type === 'serve') return { fast: M(dir(10, 0.05, 6.5), -4, 0, '球落到胸口高度，往前快挥'), back: M(dir(5, -0.5, 5.5), 34, 0, '拍面后仰，往前下方切球的底部'), side: M(dir(74, 0, 6.5), 0, 5, '拍面朝前不动，手从左往右横着擦') }[task];
  if (L.goal === 'side') return M(dir(s * 72, 0.08, 6.5), -14, s * 8, `拍面一直朝前，手往${s < 0 ? '左' : '右'}横着划`);
  if (L.goal === 'top') return M(dir(s * 14, 0.55, 6.5), -28, 0, '拍面前压，从下往前上方擦'); if (L.goal === 'back') return M(dir(s * 8, -0.5, 5), 42, 0, '拍面后仰，往前下方切');
  if (spin === 'right') return M(dir(16, 0.15, 5), -12, 17, '球画出一张弓，弓弦在右边：拍面朝右'); if (spin === 'left') return M(dir(-16, 0.15, 5), -12, -17, '球画出一张弓，弓弦在左边：拍面朝左');
  if (spin === 'back') return M(dir(s * 14, 0.4, 5.5), 14, 0, '拍面后仰 15°，由下往上带'); return M(dir(s * 14, 0.15, 5.5), -20, 0, '拍面前压 20°，往前迎');
}

export class Tutor {
  constructor(sim, id) { this.sim = sim; this.L = LESSONS.find((l) => l.id === id) || LESSONS[0]; this.good = 0; this.tries = 0; this.log = []; this.msg = null; this.ask = null; this.done = false; this.cur = null; this.bag = []; this.got = {}; this.missed = 0; this.shows = this.L.type === 'quiz' || this.L.blind ? 0 : this.L.demos || 1; this.ts = sim.K.timeScale; sim.feedCfg.gap = this.L.type === 'quiz' ? 0.6 : 1.5; sim.feedCfg.look = this.L.type === 'quiz'; sim.feedCfg.serveOnly = this.L.type === 'serve'; this.pick(); }
  pick() {
    const L = this.L, r = this.sim.rng, sim = this.sim, show = this.shows > 0; if (L.type === 'serve') { const was = this.task; this.task = L.tasks[Math.min(this.good, L.tasks.length - 1)]; if (was && was !== this.task) this.shows = 1; this.demo(this.shows > 0); return; }
    if (!this.bag.length) this.bag = L.spins.slice().sort(() => r.next() - 0.5); this.cur = this.bag.pop(); const b = BALL[this.cur], side = this.cur === 'left' ? 'bh' : this.cur === 'right' ? 'fh' : show ? (this.shows % 2 || L.demos !== 2 ? 'fh' : 'bh') : r.chance(0.5) ? 'fh' : 'bh', x = (side === 'fh' ? 0.24 : -0.22) * this.sim.right(0);
    this.sim.feedCfg.ball = { ...b, x: this.cur === 'left' || this.cur === 'right' ? 0 : x, z: this.cur === 'back' ? 0.95 : 1.02, want: side }; this.demo(show, side);
  }
  /** Shows the model stroke with the next ball instead of letting the player hit it. */
  demo(on, side = 'fh') { const s = this.sim; if (on) this.shows--; s.demo = on ? model(this.L, this.cur, (side === 'fh' ? -1 : 1) * s.right(0), this.task) : null; if (on) s.demo.side = this.L.type === 'serve' ? 'fh' : side; s.K.timeScale = on ? 0.32 : this.ts; }
  /** Shows it once more with the next ball. */
  again() { this.shows = Math.max(this.shows, 1); }
  miss() { if (++this.missed >= 3) { this.missed = 0; this.again(); } }
  /** Something for the player to read: {title, text, tone} */
  say(title, text, tone = '') { this.msg = { title, text, tone }; }
  pass(title, text) {
    this.missed = 0;
    if (this.L.blind) { const n = this.got[this.cur] = (this.got[this.cur] || 0) + 1; if (n > this.L.need / this.L.spins.length) { this.say(title, `${text}这种已经会了。`, 'good'); return; } }          // every spin has to be mastered, not one of them many times
    this.good++; this.say(title, text, 'good'); if (this.good >= this.L.need) { this.done = true; this.say('这一关过了', `共 ${this.tries} 次，做对 ${this.good} 次。`, 'good'); } }
  /** One event of the sim. */
  event(e) {
    if (this.done) return; const L = this.L, S = this.cur && SPIN[this.cur];
    if (this.sim.demo) {
      if ((e.type === 'hit' && e.by === 1) || (e.type === 'serve-ready')) this.say('看示范', this.sim.demo.text); else if ((e.type === 'good' && e.by === 0) || e.type === 'point') { this.pick(); if (!this.sim.demo) this.say('该你了', L.type === 'serve' ? TASK[this.task][1] : L.text); this.keep = true; } return;
    }
    if (L.type === 'quiz') { if (e.type === 'hit' && e.by === 1) { this.ask = null; this.say('看这个球', '注意颜色、动作和落台后的变化'); } else if (e.type === 'point' && !this.ask) { this.ask = { q: '刚才是什么旋转？', options: L.spins.map((s) => ({ id: s, text: SPIN[s].name })) }; this.sim.waiting = true; this.say('刚才是什么旋转？', '在手机上选，或按键盘 1 – 5'); } return; }
    if (L.type === 'serve') {
      if (e.type === 'serve-ready') { this.pick(); const [a, b] = TASK[this.task]; if (this.sim.demo) this.say('看示范', this.sim.demo.text); else if (!this.keep) this.say(a, b); this.keep = false; }
      else if (e.type === 'hit' && e.by === 0) this.serve = e; else if (e.type === 'caught') this.say('没有打到', '等球落到胸口高度，往前挥', 'bad');
      else if ((e.type === 'good' && e.by === 0) || (e.type === 'point' && e.loser === 0)) { const s = this.serve; if (!s) return; this.serve = null; this.tries++; const [a, b, test] = TASK[this.task], ok = e.type === 'good' && test(s), t = s.timing === 'early' ? '挥早了，再等一下' : s.timing === 'late' ? '挥晚了' : ''; this.log.push({ lesson: L.id, task: this.task, ok, kmh: Math.round(s.speed * 3.6), top: Math.round(s.top), side: Math.round(s.side_), dt: Math.round(s.timingMs) }); this.keep = true; if (ok) this.pass('对了', `${s.label}，${Math.round(s.speed * 3.6)} km/h${t ? '。' + t : ''}`); else { this.say('再来一次', `${a}：${t || b}`, 'bad'); this.miss(); } }
      return;
    }
    if (e.type === 'hit' && e.by === 1) { if (!this.tries) this.say(L.blind ? '看清旋转再打' : `来球：${S.name}`, L.blind ? '拍面跟着旋转调' : L.type === 'make' ? L.text : S.do); return; }
    const over = e.type === 'point' && e.by === undefined && e.loser === 0, landed = e.type === 'good' && e.by === 0; if (!over && !landed) return;
    const q = this.sim.human.shots[this.sim.human.shots.length - 1], fresh = q && q !== this.last; this.last = q; this.tries++;
    if (!fresh) { this.log.push({ lesson: L.id, spin: this.cur, ok: false, why: 'none' }); this.say('没有打到', '圈缩到和球一样大时挥', 'bad'); this.miss(); return this.pick(); }
    let ok, title, text; const err = q.errP, was = L.blind ? `刚才是${S.name}。` : '';
    if (L.type === 'face') {
      const face = Math.abs(err) <= 15; ok = landed && face; title = ok ? '对了' : '再来一次'; text = was + (face ? (landed ? '拍面角度正好。' : `拍面对了，${diagnose({ ...q, errP: 0 }, e.why).text}`) : err > 0 ? `拍面太后仰了 ${Math.round(err)}°，往前压。` : `拍面压多了 ${Math.round(-err)}°，抬起来。`);
    } else if (L.type === 'side') {
      const c = Math.sign(BALL[this.cur].side), to = c > 0 ? '右' : '左', kicked = q.landX * c < -0.40; ok = landed && !kicked; title = ok ? '对了' : '再来一次'; text = `来球往${to}拐。` + (kicked ? `碰拍往${c > 0 ? '左' : '右'}弹走了，再往${to}边打一点。` : landed ? '方向抵消得正好。' : `方向对了，${diagnose({ ...q, sideIn: 0 }, e.why).text}。`);
    } else {
      const v = L.goal === 'top' ? q.top : L.goal === 'back' ? -q.top : Math.abs(q.sideSpin), need = L.goal === 'top' ? 1800 : 1200, made = v >= need, n = `${Math.max(0, Math.round(v / 100) * 100)} 转`; ok = made && landed; title = ok ? '对了' : made ? '旋转够了，没上台' : '旋转不够'; text = ok ? `${n}，很好。` : made ? `${n}。${diagnose(q, e.why).text}` : `${n}，要 ${need}。${makeHint(L.goal, q)}。`;
    }
    this.log.push({ lesson: L.id, spin: this.cur, ok, err: Math.round(err), face: q.facePitch === null ? null : Math.round(q.facePitch * 57.3), top: Math.round(q.top), side: Math.round(q.sideSpin), dt: Math.round(q.dt), landed, landX: q.landX });
    if (ok) { this.missed = 0; this.pass(title, text); } else { this.say(title, text, 'bad'); this.miss(); } if (!this.done) this.pick();
  }
  answer(id) {
    if (!this.ask) return false; const right = this.cur, ok = id === right; this.ask = null; this.tries++; this.log.push({ lesson: this.L.id, spin: right, answer: id, ok }); this.sim.waiting = false;
    if (ok) this.pass('对了，' + SPIN[right].name, SPIN[right].cue); else this.say('是' + SPIN[right].name, SPIN[right].cue, 'bad'); this.pick(); return true;
  }
  /** Range the racket face should be in for the coming ball, deg, or null when it is not to be shown. */
  get face() { return this.L.type === 'face' && !this.L.blind ? FACE[this.cur] : this.L.goal === 'top' ? [-45, -15] : this.L.goal === 'back' ? [20, 60] : null; }
}
