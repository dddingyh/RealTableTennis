// Opponent styles and strength levels. A style changes WHERE the AI stands, WHEN it takes the ball, WHICH strokes it likes and which rubber it uses.
// `like` is added to the value of a stroke, so a style prefers but never blindly repeats it.
export const STYLES = Object.freeze({
  looper: {
    name: '弧圈主攻', tag: '中台拉球，旋转强，正手抢攻', color: 0xd9483b, homeZ: 1.95, homeX: 0.12, rubber: { fh: 'inverted', bh: 'inverted' },
    contact: { rise: -0.08, peak: 0.08, fall: 0.05, deep: 0.02 }, risk: 0.62, fhPref: 0.26,
    like: { loop: 0.16, power: 0.12, drive: 0, block: -0.12, push: -0.06, short: 0, chop: -0.4, lob: -0.05, flick: 0.02, smash: 0.06 },
    serves: [['underShort', 4], ['sideUnder', 3], ['topLong', 1]],
  },
  speed: {
    name: '近台快攻', tag: '贴台打上升期，节奏快，变线多', color: 0xf0a020, homeZ: 1.62, homeX: 0.05, rubber: { fh: 'inverted', bh: 'short' },
    contact: { rise: 0.14, peak: 0.05, fall: -0.15, deep: -0.3 }, risk: 0.58, fhPref: 0.12, steady: 0.68,
    like: { loop: -0.08, power: -0.05, drive: 0.12, block: 0.08, push: -0.04, short: 0.03, chop: -0.5, lob: -0.3, flick: 0.1, smash: 0.14 },
    serves: [['underShort', 2], ['topLong', 3], ['sideTop', 3]],
  },
  chopper: {
    name: '削球防守', tag: '远台削转与不转，反手长胶，伺机反攻', color: 0x3a8f5c, homeZ: 2.55, homeX: 0, rubber: { fh: 'inverted', bh: 'long' },
    contact: { rise: -0.3, peak: -0.02, fall: 0.08, deep: 0.16 }, risk: 0.36, fhPref: 0.05,
    like: { loop: -0.06, power: -0.02, drive: -0.12, block: -0.15, push: 0.1, short: 0, chop: 0.26, lob: 0.02, flick: -0.1, smash: 0.05 },
    serves: [['underShort', 4], ['sideUnder', 2]],
  },
  tricky: {
    name: '旋转变化', tag: '长短、侧旋、转与不转轮着来', color: 0x7a55c7, homeZ: 1.75, homeX: 0.05, rubber: { fh: 'inverted', bh: 'inverted' },
    contact: { rise: 0.02, peak: 0.06, fall: 0, deep: -0.1 }, risk: 0.46, fhPref: 0.15,
    like: { loop: 0.02, power: -0.08, drive: -0.02, block: 0.05, push: 0.08, short: 0.14, chop: -0.25, lob: -0.1, flick: 0.08, smash: 0.05, sideloop: 0.05 },
    serves: [['underShort', 2], ['sideUnder', 3], ['sideTop', 3], ['topLong', 1.5], ['noSpin', 2]], variety: 0.16,
  },
});
// face / speed: execution noise (deg, share), read: share of the incoming spin that is misjudged, temp: how often a second-best idea is played
export const LEVELS = Object.freeze([
  { name: '入门', face: 3.9, speed: 0.10, read: 0.20, react: 0.30, vmax: 1.7, racket: 5.5, temp: 0.16, pace: 0.62 },
  { name: '业余', face: 2.9, speed: 0.075, read: 0.15, react: 0.24, vmax: 2.1, racket: 7.5, temp: 0.10, pace: 0.76 },
  { name: '校队', face: 2.1, speed: 0.055, read: 0.11, react: 0.19, vmax: 2.6, racket: 9.5, temp: 0.06, pace: 0.82 },
  { name: '省队', face: 1.4, speed: 0.04, read: 0.08, react: 0.14, vmax: 3.4, racket: 11.5, temp: 0.035, pace: 0.92 },
  { name: '国手', face: 0.85, speed: 0.02, read: 0.035, react: 0.12, vmax: 3.9, racket: 13.5, temp: 0.02, pace: 1 },
]);
export const SHOT_CN = { loop: '弧圈', power: '冲板', drive: '攻球', block: '挡', push: '搓', short: '摆短', chop: '削', lob: '放高球', flick: '拧/挑', smash: '扣杀', sideloop: '侧拐弧圈', serve: '发球', flat: '平击' };
export const SERVE_CN = { underShort: '下旋短球', sideUnder: '侧下旋', topLong: '急长上旋', sideTop: '侧上旋', noSpin: '不转' };

/** The practice partner: steady rather than clever. */
export const COACH = Object.freeze({ name: '陪练', face: 0.45, speed: 0.015, read: 0.01, react: 0.10, vmax: 5.5, racket: 14, temp: 0.02, pace: 1 });
// Practice items. rally: the partner plays every ball back to the same place; otherwise single balls are fed. ball(k): [m/s, topspin rpm] of the fed ball at speed setting k 0..1.
// home: distance of player / partner from the net. aim: topspin the stroke should have, for the hint.
export const DRILLS = Object.freeze({
  fhDrive: { name: '正手攻球', side: 'fh', rally: true, shot: 'drive', ball: (k) => [6 + 3.5 * k, 1200 + 900 * k], tip: '一直打你的正手位。节奏第一，先连续 20 板不失误，再加力。' },
  bhDrive: { name: '反手攻球', side: 'bh', rally: true, shot: 'drive', ball: (k) => [6 + 3.5 * k, 1200 + 900 * k], tip: '一直打你的反手位。以小臂和手腕发力，动作小、还原快。' },
  fhLoop: { name: '正手对拉', side: 'fh', rally: true, shot: 'loop', home: [2.35, 2.55], z: 1.12, clear: 0.12, ball: (k) => [7.5 + 3 * k, 2800 + 1200 * k], aim: 2000, tip: '双方退到中台拉弧圈。来球上旋强，拍面前倾，由下往前上方摩擦。' },
  bhLoop: { name: '反手对拉', side: 'bh', rally: true, shot: 'loop', home: [2.05, 2.45], z: 1.1, clear: 0.12, ball: (k) => [7 + 3 * k, 2600 + 1200 * k], aim: 1800, tip: '反手位弧圈相持。拍面前倾，手腕带着往前上方摩擦。' },
  both: { name: '左右摆速', side: 'both', rally: true, shot: 'drive', ball: (k) => [6 + 3 * k, 1300 + 900 * k], tip: '正手一板、反手一板交替。打完马上还原。' },
  fhLift: { name: '正手拉下旋', side: 'fh', z: 1.08, ball: (k) => [4.8 + 1.4 * k, -1800 - 1500 * k], aim: 1500, clear: 0.05, tip: '来球是下旋，会往下掉。拍面比对拉时立一些，多往上摩擦。' },
  bhLift: { name: '反手拉下旋', side: 'bh', z: 1.05, ball: (k) => [4.8 + 1.4 * k, -1800 - 1500 * k], aim: 1300, clear: 0.05, tip: '反手起下旋。重心放低，拍面立起，往上带。' },
  push: { name: '对搓', side: null, rally: true, shot: 'push', z: 0.95, ball: (k) => [4.6 + 0.8 * k, -1500 - 900 * k], clear: 0.05, aim: -900, tip: '拍面后仰，向前下方切。陪练也搓回来。' },
  serve: { name: '发球', serve: true, tip: '抬手把球抛起，等球落到胸口高度再往前挥。用力往前是急长球，往前下方切是下旋，横着擦是侧旋。' },
  smash: { name: '高球扣杀', side: 'fh', z: 0.95, ball: (k) => [5.6 + 1.2 * k, 300], high: true, clear: 0.3, tip: '等球到最高点附近，用力往前下方打。' },
});
