// A stand-in for the player's phone: held as a racket by an invisible figure that plays the strokes of real matches (src/view/art/clips.js) at the player's place.
// So the phone turns the way a real hand turns it, forehand, backhand, take-back and follow-through. Runs inside the page: (await makePhone(view))(sim, dt, grip) -> THREE.Quaternion, same frame as the phone's.
export const phoneSource = `(async (v) => {
  const base = new URL('assets/', new URL(v.assets || './', location.href)).href, { loadHuman } = await import('./src/view/art/human.js'), { Motion } = await import('./src/view/art/motion.js'), h = await loadHuman('pro', 'looper', base), M = new Motion(), racket = v.rackets[0].clone(true), out = { h };
  const fn = (sim, dt, grip = 'shake') => { h.gripName = grip; const s = Object.create(sim), p = Object.create(sim.P[0]), pl = sim.plan; p.idea = pl && !pl.out && pl.to === 0 && pl.side && sim.phase === 'rally' ? { c: { t: pl.tIdeal, p: pl.ideal.p }, r: { inv: { n: pl.side === 'fh' ? [-0.25, -0.12, -0.96] : [0.12, -0.12, -0.98], V: [0, 1, -3] } }, side: pl.side, kind: Math.round(pl.tIdeal * 7) % 3 ? 'loop' : 'drive' } : null; s.P = [p, sim.P[1]];
    h.act(p, p.hand === 'L' ? 'L' : 'R', M.update(s, 0, dt), racket, sim.ball && sim.ball.p, dt, -1); return racket.quaternion.clone(); };
  fn.figure = h; return fn; })`;
