// Building blocks shared by the art styles: lofted shapes, canvas textures, materials per style, ink outlines, and the regulation table, net, racket and hand.
import * as THREE from '../../../vendor/three/three.module.min.js';
import { TABLE, BALL } from '../../config.js';

export { THREE };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sp = (a, k) => Math.sign(a) * Math.abs(a) ** k;
/** Smooth body from horizontal rings [y, rx, rz, cx, cz, squareness (2 = ellipse)]; angle 0 = front (+z), seam at the back. arc / v range give an open patch of the same surface. */
export function loft(keys, { seg = 32, sub = 5, a0 = -Math.PI, a1 = Math.PI, grow = 0, from = 0, to = 1, cap = true } = {}) {
  const K = keys.map((k) => [k[0], k[1], k[2], k[3] || 0, k[4] || 0, k[5] || 2]), n = (K.length - 1) * sub, pos = [], uv = [], ix = [], full = a1 - a0 > 6.28;
  const at = (u) => { const f = u * (K.length - 1), i = Math.min(K.length - 2, Math.floor(f)), t = f - i, p = K[Math.max(0, i - 1)], a = K[i], b = K[i + 1], c = K[Math.min(K.length - 1, i + 2)]; return a.map((_, j) => 0.5 * (2 * a[j] + (b[j] - p[j]) * t + (2 * p[j] - 5 * a[j] + 4 * b[j] - c[j]) * t * t + (3 * a[j] - p[j] - 3 * b[j] + c[j]) * t * t * t)); };
  for (let i = 0; i <= n; i++) { const v = from + (to - from) * i / n, r = at(v), e = 2 / r[5]; for (let j = 0; j <= seg; j++) { const a = a0 + (a1 - a0) * j / seg; pos.push(r[3] + (Math.max(0.0005, r[1]) + grow) * sp(Math.sin(a), e), r[0], r[4] + (Math.max(0.0005, r[2]) + grow) * sp(Math.cos(a), e)); uv.push(j / seg, i / n); } }
  const w = seg + 1, up = K[K.length - 1][0] > K[0][0]; for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * w + j, q = [a, a + 1, a + w, a + 1, a + w + 1, a + w]; ix.push(...(up ? q : [q[0], q[2], q[1], q[3], q[5], q[4]])); }
  if (cap && full) for (const [row, y] of [[0, K[0]], [n, K[K.length - 1]]]) { const c = pos.length / 3; pos.push(y[3], y[0], y[4]); uv.push(0.5, row ? 1 : 0); for (let j = 0; j < seg; j++) { const a = row * w + j; ix.push(...((row === 0) === up ? [c, a + 1, a] : [c, a, a + 1])); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  if (full) { const N = g.attributes.normal; for (let i = 0; i <= n; i++) { const a = i * w, b = a + seg, m = V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, m.x, m.y, m.z); N.setXYZ(b, m.x, m.y, m.z); } }
  return g;
}
/** Tapered lock / strand along a quadratic curve, flattened; used for hair, leaves, ribbons. */
export function lock(a, b, c, r, flat = 0.45, n = 9, seg = 8) {
  const cv = new THREE.QuadraticBezierCurve3(a, b, c), pos = [], ix = [], side = V(0, 0, 0), up = V(0, 0, 0); let ref = a.clone().normalize();
  for (let i = 0; i <= n; i++) { const t = i / n, p = cv.getPoint(t), d = cv.getTangent(t); side.crossVectors(d, ref).normalize(); if (side.lengthSq() < 0.1) side.set(1, 0, 0); up.crossVectors(side, d).normalize(); const w = r * Math.sqrt(Math.max(0, 1 - t ** 2.2)) * (0.72 + 0.5 * Math.sin(Math.min(1, t * 1.6) * 2.2)); for (let j = 0; j < seg; j++) { const q = j / seg * Math.PI * 2, x = Math.cos(q) * w, y = Math.sin(q) * w * flat; pos.push(p.x + side.x * x + up.x * y, p.y + side.y * x + up.y * y, p.z + side.z * x + up.z * y); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const q = i * seg + j, k = i * seg + (j + 1) % seg; ix.push(q, k, q + seg, k, k + seg, q + seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export function merge(list) { const pos = [], nor = [], ix = []; let o = 0; for (const g of list) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); const n = g.attributes.position.count; if (g.index) for (const i of g.index.array) ix.push(i + o); else for (let i = 0; i < n; i++) ix.push(i + o); o += n; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); return g; }
/** Box with rounded edges and shared normals (outlines stay closed). */
export function rbox(w, h, d, r = 0.02, s = 3) { const g = new THREE.BoxGeometry(w, h, d, s * 2, s * 2, s * 2), P = g.attributes.position, N = g.attributes.normal, q = V(0, 0, 0), c = V(0, 0, 0); r = Math.min(r, w / 2, h / 2, d / 2); for (let i = 0; i < P.count; i++) { const f = (v, L) => { const u = v / (L / 2), k = Math.abs(u); return Math.sign(u) * (k > 0.34 ? L / 2 - r + r * Math.min(1, (k - 0.34) / 0.66) : (L / 2 - r) * k / 0.34); }; q.set(f(P.getX(i), w), f(P.getY(i), h), f(P.getZ(i), d)); c.set(Math.max(-w / 2 + r, Math.min(w / 2 - r, q.x)), Math.max(-h / 2 + r, Math.min(h / 2 - r, q.y)), Math.max(-d / 2 + r, Math.min(d / 2 - r, q.z))); const n = q.clone().sub(c); if (n.lengthSq() > 1e-10) { n.normalize(); q.copy(c).addScaledVector(n, r); } else n.set(N.getX(i), N.getY(i), N.getZ(i)); P.setXYZ(i, q.x, q.y, q.z); N.setXYZ(i, n.x, n.y, n.z); } return g; }
export function tex(w, h, draw, { repeat = null, srgb = true } = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } t.redraw = (f) => { f(x, w, h); t.needsUpdate = true; }; return t; }
export const rng = (s = 7) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// ------------------------------------------------------------------ materials
export class Kit {
  constructor(kind) {
    this.kind = kind; this.cel = kind === 'anime'; this.shadow = true;
    const g = new Uint8Array([88, 88, 176, 255, 255, 255]); this.ramp = new THREE.DataTexture(g, g.length, 1, THREE.RedFormat); this.ramp.minFilter = this.ramp.magFilter = THREE.NearestFilter; this.ramp.needsUpdate = true;
  }
  mat(color, { rough = 0.62, metal = 0, map = null, side, emissive, ei = 1, alpha = 1, env = 0.32 } = {}) {
    const o = { color, map, side: side ?? THREE.FrontSide, transparent: alpha < 1, opacity: alpha }; if (emissive !== undefined) { o.emissive = emissive; o.emissiveIntensity = ei; }
    return this.cel ? new THREE.MeshToonMaterial({ ...o, gradientMap: this.ramp }) : new THREE.MeshStandardMaterial({ ...o, roughness: rough, metalness: metal, envMapIntensity: env });
  }
  mesh(geo, m, { at, rot, scale, cast = true, receive = false, ink = 0, inkColor = 0x2a1c2e } = {}) {
    const x = new THREE.Mesh(geo, m.isMaterial ? m : this.mat(m)); if (at) x.position.set(...at); if (rot) x.rotation.set(...rot); if (scale) typeof scale === 'number' ? x.scale.setScalar(scale) : x.scale.set(...scale); x.castShadow = cast; x.receiveShadow = receive; if (ink && this.cel) x.add(this.ink(geo, ink, inkColor)); return x;
  }
  /** Ink line: the shape again, pushed out along its normals, back faces only. Width in metres, kept visible at distance. */
  ink(geo, w, color) {
    const key = w + ':' + color; this.inks ||= new Map(); let m = this.inks.get(key);
    if (!m) { m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position; { float d = -(modelViewMatrix * vec4(position, 1.0)).z; vec3 sc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); transformed += normalize(normal) * ${w.toFixed(5)} * clamp(d * 0.22, 0.6, 1.6) / max(sc, vec3(0.02)); }`); }; m.customProgramCacheKey = () => 'ink' + w; this.inks.set(key, m); }
    const o = new THREE.Mesh(geo, m); o.castShadow = false; return o;
  }
  blob(w, d, a = 0.5, color = '20,10,20') { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 8, 64, 64, 64); g.addColorStop(0, `rgba(${color},${a})`); g.addColorStop(0.55, `rgba(${color},${a * 0.45})`); g.addColorStop(1, `rgba(${color},0)`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }), transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; return m; }

  // ------------------------------------------------------------------ regulation table (2.74 x 1.525 x 0.76 m), undercarriage and clamped net
  table({ top = 0x1c5fae, edge = 0x163f77, frame = 0x2a3038, line = 0xf7f7f2, ink = 0.0035 } = {}) {
    const g = new THREE.Group(), W = TABLE.halfWidth * 2, L = TABLE.halfLength * 2, H = TABLE.height, half = (s) => {
      const r = rng(5), grain = tex(256, 256, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 5200; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,20' : '255,255,255'},${0.02 + r() * 0.05})`; x.fillRect(r() * 256, r() * 256, 1.5, 1.5); } }, { repeat: [3, 3] });
      g.add(this.mesh(new THREE.BoxGeometry(W, 0.022, L / 2 - 0.003), this.mat(top, { rough: 0.72, map: this.cel ? null : grain, env: 0.16 }), { at: [0, H - 0.011, s * L / 4], receive: true }));
      g.add(this.mesh(rbox(W - 0.03, 0.05, L / 2 - 0.03, 0.006), this.mat(edge, { rough: 0.5 }), { at: [0, H - 0.047, s * L / 4], ink }));                                       // apron under the board
    }; half(1); half(-1);
    const lm = this.mat(line, { rough: 0.45 }); lm.polygonOffset = true; lm.polygonOffsetFactor = -2; const ln = (w, l, x, z) => { const m = this.mesh(new THREE.PlaneGeometry(w, l), lm, { at: [x, H + 0.0007, z], rot: [-Math.PI / 2, 0, 0], cast: false, receive: true }); g.add(m); };
    ln(0.02, L, -W / 2 + 0.01, 0); ln(0.02, L, W / 2 - 0.01, 0); ln(W, 0.02, 0, -L / 2 + 0.01); ln(W, 0.02, 0, L / 2 - 0.01); ln(0.003, L, 0, 0);
    for (const s of [-1, 1]) { const e = this.mat(line, { rough: 0.5 }); g.add(this.mesh(new THREE.BoxGeometry(W + 0.002, 0.012, 0.004), e, { at: [0, H - 0.008, s * (L / 2 + 0.001)], cast: false })); g.add(this.mesh(new THREE.BoxGeometry(0.004, 0.012, L), e, { at: [s * (W / 2 + 0.001), H - 0.008, 0], cast: false })); }
    const st = this.mat(frame, { rough: 0.35, metal: 0.65 }), tire = this.mat(0x1a1b1f, { rough: 0.9 }), bar = (a, b, r = 0.018) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), m = this.mesh(new THREE.CylinderGeometry(r, r, d.length(), 14), st, { ink }); m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.add(m); };
    for (const s of [-1, 1]) {
      const z0 = s * 0.24, z1 = s * 1.02; for (const x of [-0.56, 0.56]) { bar([x, 0.07, z0], [x, H - 0.08, z0], 0.022); bar([x, 0.03, z1], [x, H - 0.08, z1], 0.022); bar([x, 0.42, z0], [x * 0.98, H - 0.09, s * 0.74], 0.012); g.add(this.mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.034, 22), tire, { at: [x, 0.055, z0], rot: [0, 0, Math.PI / 2], ink })); g.add(this.mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.037, 14), 0xc9ced6, { at: [x, 0.055, z0], rot: [0, 0, Math.PI / 2] })); g.add(this.mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.02, 16), tire, { at: [x, 0.012, z1] })); }
      bar([-0.56, 0.14, z0], [0.56, 0.14, z0]); bar([-0.56, 0.32, z1], [0.56, 0.32, z1], 0.014); bar([-0.56, H - 0.085, z0], [0.56, H - 0.085, z0]); bar([-0.56, H - 0.085, z1], [0.56, H - 0.085, z1]);
    } bar([-0.5, 0.14, -0.24], [-0.5, 0.14, 0.24]); bar([0.5, 0.14, -0.24], [0.5, 0.14, 0.24]);
    // net: knotted mesh, white tape with a slight sag, cord and screw clamps
    const nw = W + 2 * TABLE.netOverhang, nh = TABLE.netHeight, N = 44, sag = (x) => -0.0035 * Math.cos(x / nw * Math.PI), net = tex(2048, 170, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = this.cel ? 'rgba(30,34,60,.8)' : 'rgba(24,30,40,.78)'; x.lineWidth = 1.7; for (let i = 0; i <= w; i += 12) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let i = 0; i <= h; i += 12) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); } });
    const ng = new THREE.PlaneGeometry(nw, nh - 0.012, N, 1), P = ng.attributes.position; for (let i = 0; i <= N; i++) P.setY(i, P.getY(i) + sag(P.getX(i))); const nm = new THREE.Mesh(ng, new THREE.MeshBasicMaterial({ map: net, transparent: true, side: THREE.DoubleSide, depthWrite: false })); nm.position.y = H + (nh - 0.012) / 2; g.add(nm);
    const tg = new THREE.BoxGeometry(nw, 0.015, 0.005, N, 1, 1), Q = tg.attributes.position; for (let i = 0; i < Q.count; i++) Q.setY(i, Q.getY(i) + sag(Q.getX(i))); g.add(this.mesh(tg, this.mat(0xffffff, { rough: 0.8 }), { at: [0, H + nh - 0.0075, 0], ink: ink * 0.6 })); g.add(this.mesh(new THREE.BoxGeometry(nw, 0.006, 0.004), this.mat(0xf2f2ee), { at: [0, H + 0.004, 0], cast: false }));
    for (const s of [-1, 1]) { const x = s * nw / 2, b = this.mat(0x20262e, { rough: 0.4, metal: 0.4 }); g.add(this.mesh(rbox(0.02, nh + 0.02, 0.026, 0.006), b, { at: [x, H + nh / 2, 0], ink })); g.add(this.mesh(rbox(TABLE.netOverhang + 0.06, 0.018, 0.05, 0.007), b, { at: [s * (W / 2 + TABLE.netOverhang / 2 - 0.02), H + 0.004, 0], ink })); g.add(this.mesh(rbox(0.09, 0.02, 0.05, 0.007), b, { at: [s * (W / 2 - 0.02), H - 0.085, 0], ink })); g.add(this.mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 10), 0xb9bec6, { at: [s * (W / 2 + 0.03), H - 0.05, 0] })); g.add(this.mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.016, 14), 0xc8352c, { at: [s * (W / 2 + 0.03), H - 0.105, 0], ink })); }
    return g;
  }
  ball() { const t = tex(128, 64, (x) => { x.fillStyle = '#fffdf4'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#f0872a'; x.fillRect(0, 0, 30, 64); x.fillRect(64, 0, 30, 64); }); const g = new THREE.SphereGeometry(BALL.radius * 1.3, 28, 18), m = this.mesh(g, this.mat(0xffffff, { map: t, rough: 0.4, emissive: 0x7a7468, ei: 0.5 }), { ink: 0.0028 }); m.visible = false; return m; }
  /** Shakehand racket, origin at the hand end of the handle, head +y, red side +z; with a gripping hand. */
  racket({ skin = 0xe9b48e, band = 0xf2f2ee, ink = 0.0026 } = {}) {
    const g = new THREE.Group(), blade = (k, foot) => { const s = new THREE.Shape(), a = 0.076 * k, b = 0.082 * k, cy = 0.155; s.moveTo(-0.014, foot); s.bezierCurveTo(-0.03, foot + 0.014, -a, cy - b * 0.72, -a, cy); s.bezierCurveTo(-a, cy + b * 0.62, -a * 0.6, cy + b, 0, cy + b); s.bezierCurveTo(a * 0.6, cy + b, a, cy + b * 0.62, a, cy); s.bezierCurveTo(a, cy - b * 0.72, 0.03, foot + 0.014, 0.014, foot); return s; };
    const ex = (sh, d, bev) => { const q = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 26 }); q.translate(0, 0, -d / 2); return q; };
    const wood = this.mat(0xd6a565, { rough: 0.5 }), core = ex(blade(1, 0.064), 0.005, 0.0008); g.add(this.mesh(core, wood)); const rub = ex(blade(0.985, 0.082), 0.0032, 0.0008); g.add(this.mesh(rub, this.mat(0xd2282a, { rough: 0.33, env: 0.9 }), { at: [0, 0, 0.0048] }), this.mesh(rub, this.mat(0x17181d, { rough: 0.33, env: 0.9 }), { at: [0, 0, -0.0048] }));
    if (this.cel) { const h = ex(blade(1.0, 0.064), 0.014, 0.0022); g.add(this.ink(h, ink * 0.8, 0x2a1c2e)); }
    const hd = loft([[-0.03, 0.0165, 0.0125, 0, 0, 3], [0.0, 0.0145, 0.0115, 0, 0, 3], [0.045, 0.0135, 0.011, 0, 0, 3], [0.078, 0.0145, 0.0085, 0, 0, 3]], { seg: 20 }); g.add(this.mesh(hd, this.mat(0x9c3b2c, { rough: 0.5 }), { ink })); for (const s of [-1, 1]) g.add(this.mesh(rbox(0.006, 0.1, 0.018, 0.002), wood, { at: [s * 0.0115, 0.022, 0], cast: false }));
    const sk = this.mat(skin, { rough: 0.7 }), cap = (r, l, at, rot) => this.mesh(new THREE.CapsuleGeometry(r, l, 6, 14), sk, { at, rot, ink });
    g.add(this.mesh(loft([[-0.055, 0.026, 0.022, 0.004, 0], [-0.03, 0.034, 0.03, 0.004, 0], [0.0, 0.039, 0.031, 0.006, 0], [0.028, 0.034, 0.025, 0.007, 0], [0.042, 0.018, 0.014, 0.006, 0]], { seg: 20 }), sk, { ink }));
    for (let i = 0; i < 3; i++) g.add(cap(0.0096, 0.036, [-0.006, 0.026 - i * 0.0195, 0.0255 - i * 0.001], [0, 0, 1.45 + i * 0.05])); g.add(cap(0.0098, 0.05, [0.018, 0.062, 0.0165], [0.12, 0, 0.62]), cap(0.0092, 0.06, [0.004, 0.071, -0.0165], [-0.1, 0, -0.95]));
    g.wrist = [0.004, -0.05, 0]; g.visible = false; g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); void band; return g;
  }
}
