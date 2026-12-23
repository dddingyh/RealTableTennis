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
    like: { loop: 0.02, power: -0.08, drive: -0.02, block: 0.05, push: 0.08, short: 0.14, chop: -0.25, lob: -0.1, flick: 0.08, smash: 0.05, sideloop: 0.14 },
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
