// 2D overlay for heavy hits in the anime look: radial speed lines around the contact point. Nothing is drawn in the other looks.
export function createFx(canvas) {
  const x = canvas.getContext('2d'); let k = 0, px = 0.5, py = 0.5, seed = 1, drawn = false; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    hit(u, v, s) { if (calm || s < 0.45) return; k = Math.max(k, s); px = u; py = v; seed = (Math.random() * 1e6) | 0; },
    draw(dt, on) {
      if (!on || k < 0.03) { if (drawn) { x.clearRect(0, 0, canvas.width, canvas.height); drawn = false; } k = 0; return; }
      const W = canvas.clientWidth, H = canvas.clientHeight; if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } x.clearRect(0, 0, W, H); drawn = true; let s = seed + 1; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), R = Math.hypot(W, H), cx = px * W, cy = py * H;
      for (let i = 0; i < 64; i++) { const a = i / 64 * 6.283 + r() * 0.08, q = 0.004 + r() * 0.012, d = R * (0.30 + r() * 0.2) * (1.25 - 0.35 * k); x.fillStyle = i % 3 ? `rgba(255,255,255,${0.62 * k})` : `rgba(255,214,120,${0.6 * k})`; x.beginPath(); x.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); x.lineTo(cx + Math.cos(a - q) * R, cy + Math.sin(a - q) * R); x.lineTo(cx + Math.cos(a + q) * R, cy + Math.sin(a + q) * R); x.fill(); }
      k *= Math.exp(-dt * 9);
    },
  };
}
