// Mouse flicks and keyboard as a stand-in for the phone. A flick gives a racket velocity like the phone does: up = lift, down = chop, sideways = direction.
export function attachDesktop(canvas, { swing, pre, key }) {
  const held = new Set(); let pts = [], peak = null, cool = 0, on = false;
  canvas.addEventListener('pointermove', (e) => {
    const t = performance.now(); pts.push({ t, x: e.clientX, y: e.clientY }); while (pts.length && t - pts[0].t > 45) pts.shift(); if (pts.length < 2) return;
    const a = pts[0], dt = Math.max(8, t - a.t) / 1000, h = canvas.clientHeight || 600, vx = (e.clientX - a.x) / h / dt, vy = -(e.clientY - a.y) / h / dt, s = Math.hypot(vx, vy);
    if (t < cool) return;
    if (s > 1.1 && !on) { on = true; peak = null; pre(); }
    if (on) { if (!peak || s > peak.s) peak = { t, s, vx, vy }; if (s < peak.s * 0.8 || t - peak.t > 45) { on = false; if (peak.s > 1.5) { cool = t + 260; emit(peak); } } }
  });
  const emit = (p) => { const k = Math.min(1.6, p.s / 3), u = p.vx / p.s, w = p.vy / p.s, sp = 2.2 + 3 * k; swing({ V: [u * sp * 0.75, w * sp * 0.85, -(1.6 + 1.7 * k)], n: null, ageMs: performance.now() - p.t }); };
  const K = { Space: 'loop', KeyJ: 'loop', KeyK: 'drive', KeyL: 'push', KeyI: 'smash' };
  window.addEventListener('keydown', (e) => { if (e.target.matches && e.target.matches('input,button') && e.code === 'Space') e.target.blur(); if (e.repeat) { if (K[e.code]) e.preventDefault(); return; } held.add(e.code); if (K[e.code]) { e.preventDefault(); swing({ kind: K[e.code], aim: (held.has('ArrowRight') ? 0.9 : 0) - (held.has('ArrowLeft') ? 0.9 : 0), power: 0.55, ageMs: 0 }); } else key(e); });
  window.addEventListener('keyup', (e) => held.delete(e.code)); window.addEventListener('blur', () => held.clear());
}
