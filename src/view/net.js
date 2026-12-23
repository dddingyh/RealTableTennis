// The net gives way: a wave runs along the cord, the mesh bulges where the ball hit, both die away in about a second. DOM-free and cheap; does nothing at rest.
const N = 48;
export class NetMotion {
  /** width / height of the net; parts: [{geo, y0}] geometries in net coordinates (x along the net, y above its lower edge = geometry y + y0) */
  constructor(width, height, parts) {
    this.w = width; this.h = height; this.u = new Float64Array(N + 1); this.v = new Float64Array(N + 1); this.b = 0; this.bv = 0; this.x0 = 0; this.y0 = 0; this.on = false;
    this.parts = parts.map((p) => ({ attr: p.geo.attributes.position, base: Float32Array.from(p.geo.attributes.position.array), y0: p.y0 }));
  }
  /** x, y above the lower edge (m), speed of the ball through the net (signed m/s), cord: clipped the tape */
  hit(x, y, speed, cord) {
    const s = Math.sign(speed), k = Math.min(1, Math.abs(speed) / 12), i0 = (x / this.w + 0.5) * N, high = Math.max(0, Math.min(1, y / this.h)), a = s * (cord ? 1.3 + 1.6 * k : 0.5 + 1.5 * k) * (0.35 + 0.65 * high);
    for (let i = 1; i < N; i++) this.v[i] += a * Math.exp(-(((i - i0) / 3.2) ** 2)); if (!cord) { this.bv += s * (1.2 + 2.6 * k); this.x0 = x; this.y0 = y; } this.on = true;
  }
  /** Displacement (m, along z) at a point of the net. */
  at(x, y) {
    if (!this.on) return 0; const q = Math.max(0, Math.min(N - 1e-6, (x / this.w + 0.5) * N)), i = Math.floor(q), top = this.u[i] + (this.u[i + 1] - this.u[i]) * (q - i), f = Math.max(0, Math.min(1, y / this.h));
    return top * f ** 0.8 + this.b * Math.exp(-(((x - this.x0) / 0.085) ** 2) - ((y - this.y0) / 0.055) ** 2) * Math.min(1, f * 6);
  }
  update(dt) {
    if (!this.on) return; const dx = this.w / N, c2 = (3.4 / dx) ** 2; let n = Math.max(1, Math.ceil(dt / 0.004)), m = 0; const h = Math.min(dt, 0.05) / n;
    while (n--) {
      for (let i = 1; i < N; i++) this.v[i] += (c2 * (this.u[i - 1] - 2 * this.u[i] + this.u[i + 1]) - 260 * this.u[i] - 4.4 * this.v[i]) * h; for (let i = 1; i < N; i++) this.u[i] += this.v[i] * h;
      this.bv += (-900 * this.b - 26 * this.bv) * h; this.b += this.bv * h;
    }
    for (let i = 0; i <= N; i++) m = Math.max(m, Math.abs(this.u[i]) + Math.abs(this.v[i]) * 0.03); if (m + Math.abs(this.b) + Math.abs(this.bv) * 0.03 < 4e-4) { this.u.fill(0); this.v.fill(0); this.b = this.bv = 0; this.on = false; }
    // the cord is also pulled down as the net gives way: that is what one sees from behind the table
    for (const p of this.parts) { const a = p.attr.array, o = p.base; for (let i = 0; i < a.length; i += 3) { const d = this.at(o[i], o[i + 1] + p.y0); a[i + 2] = o[i + 2] + d; a[i + 1] = o[i + 1] - Math.min(0.034, Math.abs(d) * 0.55) * Math.min(1, Math.max(0, (o[i + 1] + p.y0) / this.h)); } p.attr.needsUpdate = true; }
  }
}
