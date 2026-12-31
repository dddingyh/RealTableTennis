// What the human player can do. Kept apart from the rules so that training and equipment can raise it later: base values + everything that is worn or learned = what counts in a match.
export const ABILITIES = {
  feet: { name: '脚步速度', unit: 'm/s', base: 3.0, min: 1.8, max: 4.6, step: 0.1, steps: [[2.5, '新手'], [3.25, '业余'], [3.8, '校队'], [4.3, '专业'], [9, '国手']] },
  react: { name: '启动反应', unit: 's', base: 0.18, min: 0.10, max: 0.30, step: 0.01, steps: [] },
};
/** extras: [{ feet: 0.2 }, …] from equipment or training */
export function abilities(own = {}, extras = []) {
  const out = {}; for (const [k, a] of Object.entries(ABILITIES)) out[k] = Math.max(a.min, Math.min(a.max, extras.reduce((v, e) => v + (e[k] || 0), own[k] ?? a.base))); return out;
}
export const rank = (k, v) => { const s = ABILITIES[k].steps.find(([lim]) => v < lim); return s ? s[1] : ''; };
