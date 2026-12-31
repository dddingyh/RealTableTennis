// Three.js view of the simulation. Everything visible is read from the sim; nothing here changes the game.
import * as THREE from '../../../vendor/three/three.module.min.js';
import { TABLE, BALL } from '../config.js';
import { unit, cross, dot, sub, mul, add, lerp3, clamp } from '../physics/vec.js';
import { spinParts } from '../physics/solve.js';
import { TOSS } from '../game/sim.js';
import { CameraRig, EyeRig } from './camera.js';
import { NetMotion } from './net.js';
import { createArt, ART_CAMERA } from './art/index.js';

const SIDE = new THREE.Color(0xc27bff);                                  // trail of a ball with much sidespin
const CUE = { show: 0.55, start: 0.135, end: 0.028 };                    // real s before the contact, radius (m)
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
export const SPIN_COLOR = { top: 0xff8a3c, back: 0x43b7ff, flat: 0xf4f1e6 };
const spinColor = (top, c = SPIN_COLOR) => (top > 700 ? c.top : top < -500 ? c.back : c.flat);

const NONE = new THREE.Quaternion(), HALF = new THREE.Quaternion(0, 1, 0, 0);          // the phone held with its screen to the backhand side
export class View {
  /** art: 'real' | 'anime' | 'lab' (the plain engine-test look, also shown while a finished look is loading) */
  constructor(canvas, art = 'real', opponent = 'looper', onLoad = () => {}) {
    this.onLoad = onLoad;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true }); r.setPixelRatio(Math.min(2, devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.cam = new THREE.PerspectiveCamera(40, 1, 0.05, 40); this.camPos = [0, 1.98, 4.25]; this.show = { cue: true, trail: true, sway: 1, side: true }; this.pose = null; this.opponent = opponent; this.color = 0xd9483b;
    this.rs = [0, 1].map(() => ({ p: null, v: [0, 0, 0], q: new THREE.Quaternion() })); this.rig = new CameraRig(); this.eyes = new EyeRig(); this.fp = false; this.Ray = THREE.Raycaster; this.head = null; this.grip = 'shake'; this.flip = false; this.autoFlip = true; this.sparks = []; this.marks = [];
    this.build('lab'); this.setArt(art);
  }
  /** Switch the look at any time during play. Finished looks load first; play goes on in the old picture meanwhile. */
  async setArt(name) {
    const id = this.artId = (this.artId || 0) + 1; this.wanted = name; if (name === 'lab') { this.onLoad(null); this.build('lab'); return; }
    const got = new Map(); try { this.onLoad({ name, k: 0 }); const art = await createArt(name, this.r, this.opponent, (u, n, t) => { got.set(u, [n, t || 5e6]); let a = 0, b = 0; for (const [x, y] of got.values()) { a += x; b += y; } if (id === this.artId) this.onLoad({ name, k: a / b }); }); if (id !== this.artId) { art.dispose(); return; } this.build(name, art); if (this.opponent) art.setOpponent(this.opponent); this.onLoad(null); } catch (e) { console.warn('look not loaded', e); if (id === this.artId) this.onLoad({ name, error: true }); }
  }
  build(name, art = null) {
    if (this.art) this.art.dispose(); if (this.scene) this.scene.traverse((o) => { if (o.isLight && o.shadow) o.shadow.dispose(); if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) { for (const t of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u && u.value)]) if (t && t.isTexture) t.dispose(); m.dispose(); } });
    const s = this.scene = art ? art.scene : new THREE.Scene(); this.artName = name; this.art = art; this.sparks = []; this.marks = [];
    if (name === 'lab') {
      this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.3; s.background = new THREE.Color(0x1a2431); s.fog = new THREE.Fog(0x1a2431, 10, 19);
      s.add(new THREE.HemisphereLight(0xdfe9ff, 0x5a2b25, 1.15)); const k = new THREE.DirectionalLight(0xfff3df, 2.3); k.position.set(1.6, 6, 1.8); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); Object.assign(k.shadow.camera, { left: -3.6, right: 3.6, top: 4.5, bottom: -4.5, near: 1, far: 11 }); k.shadow.radius = 4; s.add(k);
      this.room(); this.table(); this.ball = this.makeBall(); this.rackets = [this.makeRacket(true), this.makeRacket()]; this.body = this.makeBody(); s.add(this.body); this.shirt.color.set(this.color);
    } else { this.ball = this.art.ball; this.rackets = this.art.rackets; this.body = null; }
    s.traverse((o) => { if (o.userData.net) this.net = o.userData.net; }); this.pocket = 0;
    s.add(this.ball, ...this.rackets); this.trail = this.makeTrail(); s.add(this.trail.mesh); this.cue = this.makeCue(); s.add(this.cue.g, this.cue.a); this.resize();
  }
  spinColor(top) { return spinColor(top, this.art ? this.art.spin : SPIN_COLOR); }
  /** Game events for the look only: moods, cheering. */
  event(e, sim) { if (this.art) this.art.event(e, sim); }
  mat(c, rough = 0.7, o = {}) { return new THREE.MeshStandardMaterial({ color: c, roughness: rough, ...o }); }
  room() {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(14, 16), this.mat(0x8c2f2a, 0.85)); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; this.scene.add(f);
    const out = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), this.mat(0x1c2532, 0.95)); out.rotation.x = -Math.PI / 2; out.position.y = -0.01; this.scene.add(out);
    const wall = this.mat(0x1d3f5c, 0.8), edge = this.mat(0xd9e2ea, 0.6);
    for (let i = -3; i <= 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.76, 0.05), wall); b.position.set(i * 1.98, 0.38, -6.2); b.castShadow = true; this.scene.add(b); const e = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.03, 0.06), edge); e.position.set(i * 1.98, 0.775, -6.2); this.scene.add(e); }
    for (const x of [-1, 1]) for (let i = -3; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.76, 1.94), wall); b.position.set(x * 5.6, 0.38, i * 1.98); this.scene.add(b); }
  }
  table() {
    const g = new THREE.Group(), W = TABLE.halfWidth * 2, L = TABLE.halfLength * 2, top = new THREE.Mesh(new THREE.BoxGeometry(W, 0.03, L), this.mat(0x1f5fa8, 0.42)); top.position.y = TABLE.height - 0.015; top.receiveShadow = top.castShadow = true; g.add(top);
    const line = (w, l, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshStandardMaterial({ color: 0xf6f8fa, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.position.set(x, TABLE.height + 0.0006, z); m.receiveShadow = true; g.add(m); };
    line(0.02, L, -W / 2 + 0.01, 0); line(0.02, L, W / 2 - 0.01, 0); line(W, 0.02, 0, -L / 2 + 0.01); line(W, 0.02, 0, L / 2 - 0.01); line(0.004, L, 0, 0);
    const steel = this.mat(0x222a33, 0.5); for (const z of [-0.85, 0.85]) { for (const x of [-0.5, 0.5]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.73, 0.05), steel); l.position.set(x, 0.365, z); l.castShadow = true; g.add(l); } const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.05), steel); b.position.set(0, 0.6, z); g.add(b); }
    const c = document.createElement('canvas'); c.width = 512; c.height = 44; const x = c.getContext('2d'); x.strokeStyle = 'rgba(225,232,240,.6)'; x.lineWidth = 1; for (let i = 0; i <= 512; i += 6) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 44); x.stroke(); } for (let i = 0; i <= 44; i += 6) { x.beginPath(); x.moveTo(0, i); x.lineTo(512, i); x.stroke(); }
    const nw = W + 2 * TABLE.netOverhang, t = new THREE.CanvasTexture(c), net = new THREE.Mesh(new THREE.PlaneGeometry(nw, TABLE.netHeight, 48, 6), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false })); net.position.y = TABLE.height + TABLE.netHeight / 2; g.add(net);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(nw, 0.012, 0.006, 48, 1, 1), this.mat(0xffffff, 0.6)); this.net = new NetMotion(nw, TABLE.netHeight, [{ geo: net.geometry, y0: TABLE.netHeight / 2 }, { geo: tape.geometry, y0: TABLE.netHeight - 0.006 }]); tape.position.y = TABLE.height + TABLE.netHeight - 0.006; tape.castShadow = true; g.add(tape);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, TABLE.netHeight + 0.03), steel); p.position.set(s * nw / 2, TABLE.height + TABLE.netHeight / 2 - 0.01, 0); g.add(p); }
    this.scene.add(g);
  }
  makeBall() {                                                         // one orange half so that the spin can be seen
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fbf8ee'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#f08a2c'; x.fillRect(0, 0, 30, 64); x.fillRect(64, 0, 30, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.SphereGeometry(BALL.radius, 24, 16), new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, emissive: 0x8a8272, emissiveIntensity: 0.35 })); m.castShadow = true; m.visible = false; return m;
  }
  makeRacket(own = false) {
    const g = new THREE.Group(), sh = new THREE.Shape(); sh.absellipse(0, 0.155, 0.076, 0.082, 0, Math.PI * 2); const ex = (d) => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 40 });
    const wood = this.mat(0xc99a62, 0.6), core = new THREE.Mesh(ex(0.006), wood); core.position.z = -0.003; const red = new THREE.Mesh(ex(0.004), this.mat(0xcf2f28, 0.55)); red.position.z = 0.003; const blk = new THREE.Mesh(ex(0.004), this.mat(0x15171b, 0.5)); blk.position.z = -0.007;
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.105, 0.022), wood); h.position.y = 0.028; const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.015, 0.03, 20), wood); nk.scale.z = 0.35; nk.position.y = 0.083; const hand = new THREE.Mesh(new THREE.SphereGeometry(0.043, 18, 14), this.mat(0xe0ad86, 0.8)); hand.scale.set(0.95, 1.1, 0.95); hand.position.y = 0.015;
    for (const m of own ? [core, red, blk, h, nk] : [core, red, blk, h, nk, hand]) { m.castShadow = true; g.add(m); } g.visible = false; return g;
  }
  makeBody() {
    const g = new THREE.Group(), shirt = this.shirt = this.mat(0xd9483b, 0.8), dark = this.mat(0x1d2733, 0.8), skin = this.mat(0xe0ad86, 0.8), cap = (r, l, m) => { const x = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 8, 18), m); x.castShadow = true; return x; };
    const torso = cap(0.17, 0.34, shirt); torso.position.y = 1.14; torso.scale.z = 0.72; const hips = cap(0.15, 0.1, dark); hips.position.y = 0.83; hips.scale.z = 0.8; const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 18), skin); head.position.y = 1.61; head.scale.set(0.9, 1.08, 0.95); head.castShadow = true;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.121, 24, 14, 0, Math.PI * 2, 0, 1.45), this.mat(0x1a1512, 0.9)); hair.position.y = 1.625; hair.rotation.x = -0.25; g.add(torso, hips, head, hair); g.legs = [-1, 1].map((s) => { const l = cap(0.065, 0.62, dark); l.position.set(s * 0.14, 0.42, 0); g.add(l); return l; });
    const limb = (r, m) => { const x = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.82, 1, 14), m); x.castShadow = true; this.scene.add(x); return x; }; this.arm = [limb(0.047, shirt), limb(0.038, skin)]; this.off = [limb(0.047, shirt), limb(0.036, skin)]; return g;
  }
  makeTrail() { const N = 46, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 8), 4)); const ix = []; for (let i = 0; i < N - 1; i++) ix.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); geo.setIndex(ix); const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false })); mesh.frustumCulled = false; return { N, pts: [], mesh }; }
  makeCue() {                                                          // timing cue: ONE thin ring where the ball will be met. It closes to the size of the ball exactly when the racket should be there.
    const m = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 72), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthTest: false, depthWrite: false })); m.visible = false; m.renderOrder = 3; const sh = new THREE.Shape([[0, 0.030], [0.075, 0.030], [0.075, 0.062], [0.150, 0], [0.075, -0.062], [0.075, -0.030], [0, -0.030]].map((q) => new THREE.Vector2(...q))), a = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0xc98bff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthTest: false, depthWrite: false })); a.visible = false; a.renderOrder = 3; return { g: m, a };
  }
  /** The ball ran into the net: it gives way there and carries the ball for a moment. */
  netHit(e) { if (!e.pos) return; this.net.hit(e.pos[0], e.pos[1] - TABLE.height, e.hit, e.cord); this.pocket = e.cord ? 0 : 0.35; }
  mark(pos, top) { const spinColor = (t) => this.spinColor(t), m = new THREE.Mesh(new THREE.RingGeometry(0.018, 0.03, 32), new THREE.MeshBasicMaterial({ color: spinColor(top), transparent: true, opacity: 0.95, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(pos[0], pos[1] - BALL.radius + 0.002, pos[2]); this.scene.add(m); this.marks.push({ m, t: 0 }); }
  project(p) { const v = V3(p).project(this.cam); return [(v.x + 1) / 2, (1 - v.y) / 2]; }
  /** Hit feedback: a flash at the ball and a short push of the camera, by the strength of the hit (0..1). */
  impact(pos, k) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.042, 36), new THREE.MeshBasicMaterial({ color: k > 0.6 ? 0xffd35c : 0xffffff, transparent: true, depthTest: false })); m.position.set(...pos); this.scene.add(m); this.sparks.push({ m, t: 0, k });
  }
  setOpponent(color, key) { this.color = color; if (this.shirt) this.shirt.color.set(color); if (key && key !== this.opponent) { this.opponent = key; if (this.art) this.art.setOpponent(key); } }
  resize() { const c = this.r.domElement, w = c.clientWidth || 1, h = c.clientHeight || 1; this.r.setSize(w, h, false); this.cam.aspect = w / h; if (this.art) this.art.film.size(w, h); const f = this.art ? ART_CAMERA.fov : 33; this.cam.fov = this.fovOut = clamp(f * Math.max(1, 1.2 / (w / h)), f, 72); this.cam.updateProjectionMatrix(); }

  /** First person: how much the ball decides where the hand is. Between the strokes the arm simply follows the phone. */
  nearBall(sim) { const st = sim.P[0].stroke, pl = sim.plan, t = sim.time, up = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }; if (sim.phase === 'serve' && sim.server === 0) return up((sim.tossClock ?? -1) / 0.25);          // the racket waits beside the ball, not in front of it
    let w = 0; if (st && st.kind !== 'miss') w = 1 - up((t - st.t - 0.16) / 0.3); if (pl && !pl.out && pl.to === 0 && sim.phase === 'rally') w = Math.max(w, up((0.50 - (pl.tIdeal - t)) / 0.30)); return w; }
  basis(n, side, right) {                                             // racket head to the player's forehand / backhand side, red rubber = forehand
    const z = side === 'fh' ? n : mul(n, -1); let y = add([right * (side === 'fh' ? 1 : -1), 0, 0], [0, 0.55, 0]); y = unit(sub(y, mul(z, dot(y, z)))); const x = cross(y, z); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(x), V3(y), V3(z)));
  }
  /** The model stroke of a lesson: the racket runs along one straight line through the ball, face fixed, slowly enough to follow. */
  demoGoal(sim) {
    const d = sim.demo, pl = sim.plan, st = sim.P[0].stroke; let c = null, u = 9;
    if (sim.phase === 'serve' && sim.server === 0) { const b = sim.servePos(0); c = [b[0], b[1] + TOSS.hit, b[2]]; u = (sim.tossClock ?? -1) > 0 ? sim.tossClock - TOSS.T : -1; } else if (st && sim.time - st.t < 0.9 && sim.lastBy === 0) { c = st.p; u = sim.time - st.t; } else if (pl && !pl.out && pl.to === 0) { c = pl.ideal.p; u = sim.time - pl.tIdeal; }
    if (!c) return this.demoAt || null; const m = Math.hypot(...d.V) || 1, w = clamp((u + 0.24) / 0.40, 0, 1), way = -0.46 + 0.82 * w; this.demoC = { c, dir: mul(d.V, 1 / m), from: -0.46, to: 0.36 };
    return this.demoAt = { p: add(c, mul(d.V, way / m)), n: d.n, side: d.side || 'fh', fast: 1 };
  }
  /** Drawn over the model stroke: a yellow arrow along the way of the hand; for incoming sidespin the arc of the ball with its chord, and where the face has to look. */
  guide(sim) {
    const d = sim.demo; if (!this.gd) { const g = new THREE.Group(), y = new THREE.MeshBasicMaterial({ color: 0xffd35c, transparent: true, opacity: 0.92, depthTest: false }), w = new THREE.MeshBasicMaterial({ color: 0x6fe695, transparent: true, opacity: 0.92, depthTest: false }), arrow = (m) => { const a = new THREE.Group(), b = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1, 10), m), h = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.075, 18), m); b.renderOrder = h.renderOrder = 6; a.add(b, h); a.b = b; a.h = h; return a; }; const strip = (c, o, ord) => { const q = new THREE.BufferGeometry(), N = 240, ix = []; q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); for (let i = 0; i < N - 1; i++) ix.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); q.setIndex(ix); const l = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, side: THREE.DoubleSide })); l.frustumCulled = false; l.renderOrder = ord; return l; }; this.gd = { g, hand: arrow(y), face: arrow(w), fill: strip(0xb56bff, 0.30, 5), arc: strip(0xe3bcff, 0.95, 6), chord: strip(0xffffff, 0.85, 6), pts: [] }; g.add(this.gd.fill, this.gd.arc, this.gd.chord, this.gd.hand, this.gd.face); }
    const G = this.gd; if (G.g.parent !== this.scene) this.scene.add(G.g); G.g.visible = !!d; if (!d) { G.pts.length = 0; this.demoAt = this.demoC = null; return; }
    const put = (a, p, q) => { const A = V3(p), D = V3(q).sub(A), l = D.length() || 1e-3; a.position.copy(A); a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()); a.b.scale.y = Math.max(0.01, l - 0.07); a.b.position.y = (l - 0.07) / 2; a.h.position.y = l - 0.037; };
    const C = this.demoC, side = sim.lastShot && sim.lastShot.by === 1 && Math.abs(sim.lastShot.side_) > 1200, bow = side || (G.pts.length && sim.lastBy === 0 && G.bow); G.hand.visible = !!C; if (C) put(G.hand, add(C.c, add(mul(C.dir, C.from), [0, 0.11, 0])), add(C.c, add(mul(C.dir, C.to), [0, 0.11, 0])));
    if (sim.lastBy === 1 && sim.ball && sim.phase === 'rally') { if (G.shot !== sim.lastShot) { G.shot = sim.lastShot; G.pts.length = 0; } G.bow = side; if (G.pts.length < 239) G.pts.push(sim.ball.p.slice()); }
    const on = !!bow && G.pts.length > 3; G.arc.visible = G.chord.visible = G.fill.visible = on; G.face.visible = on && !!C; if (!on) return;
    const P = G.pts, A = P[0], B = P[P.length - 1], put2 = (l, f) => { const a = l.geometry.attributes.position; for (let i = 0; i < P.length; i++) { const [u, v] = f(P[i], (P[i][2] - A[2]) / ((B[2] - A[2]) || 1)); a.setXYZ(2 * i, ...u); a.setXYZ(2 * i + 1, ...v); } a.needsUpdate = true; l.geometry.setDrawRange(0, 6 * (P.length - 1)); }, on2 = (t) => A[0] + (B[0] - A[0]) * t;          // bow = the arc the ball draws and its chord, seen from above
    put2(G.arc, (q) => [[q[0] - 0.009, q[1], q[2]], [q[0] + 0.009, q[1], q[2]]]); put2(G.chord, (q, t) => [[on2(t) - 0.005, q[1], q[2]], [on2(t) + 0.005, q[1], q[2]]]); put2(G.fill, (q, t) => [q, [on2(t), q[1], q[2]]]);
    if (C) put(G.face, C.c, add(C.c, mul(unit([d.n[0], 0, d.n[2]]), 0.50)));
  }
  racketGoal(sim, i) {
    if (i === 0 && sim.demo) { const g = this.demoGoal(sim); if (g) return g; }
    const p = sim.P[i], r = sim.right(i), f = i ? 1 : -1, ready = { p: [p.x + r * 0.2, 1.0, p.z + f * 0.42], n: unit([0, 0.05, f]), side: 'bh' }, st = p.stroke, t = sim.time;
    if (sim.phase === 'serve' && sim.server === i && sim.ball) {              // racket waits behind and below the ball, draws back while it is in the air, meets it on the way down
      const b = sim.servePos(i), t = sim.tossClock ?? -1, back = t > 0 ? Math.sin(clamp(t / TOSS.T, 0, 1) * Math.PI) : 0; return { p: [b[0] + r * (0.015 + 0.10 * back), b[1] - 0.02 - 0.05 * back, b[2] - f * (0.13 + 0.20 * back)], n: unit([0, 0.35, f]), side: 'fh', fast: 0.5, serve: true };
    }
    const miss = p.human && st && st.kind === 'miss' ? t - st.t : 9;           // a swing at the air is played on the spot: it must never pull the racket to the far-away ball
    const next = p.human && sim.plan && !sim.plan.out && sim.plan.to === i;     // the next ball is already coming: cut the recovery short
    if (st && miss === 9 && t - st.t < (next ? 0.12 : 0.42)) { const d = t - st.t, k = Math.min(1, d / 0.09), V = st.V, m = Math.min(1, 7 / Math.max(1, Math.hypot(...V))), q = add(st.p, mul(V, m * 0.055 * (1 - Math.exp(-d / 0.05)))), back = clamp((d - 0.16) / 0.26, 0, 1); return { p: lerp3(q, ready.p, back * back), n: unit(lerp3(st.n, ready.n, back)), side: st.side, fast: k < 1 ? 1 : 0.6 }; }
    let g = null; const pl = sim.plan;
    if (p.idea && p.idea.r) g = { t: p.idea.c.t, p: p.idea.c.p, n: p.idea.r.inv.n, V: p.idea.r.inv.V, side: p.idea.side }; else if (p.human && pl && !pl.out && pl.to === i) g = { t: pl.tIdeal, p: pl.ideal.p, n: ready.n, V: [0, 1.2, -2.6], side: pl.side };
    if (!g) return miss < 0.3 && this.rs[i].p ? { ...ready, p: this.rs[i].p.slice() } : ready;
    if (p.human) { const u = g.t - t, air = miss < 0.24 ? Math.sin(miss / 0.24 * Math.PI) : 0; const far = 1.12, gx = clamp(g.p[0], p.x - far, p.x + far), gz = clamp(g.p[2], p.z - 1.25, p.z + 0.5);           // the racket goes only where this body can put it: a wide ball needs running first
      return { p: add([gx, g.p[1], gz], [0, -0.05 + 0.05 * air, clamp(0.05 + u * 0.5, 0.1, 0.24) - 0.1 * air]), n: ready.n, side: g.side, track: clamp(u * 0.5, 0.07, 0.26) }; } const u = g.t - t, vm = Math.hypot(...g.V) || 1, off = mul(g.V, -Math.min(0.34, 0.08 * vm) / vm);
    if (u > 0.3) return { p: lerp3(ready.p, add(g.p, off), clamp(1 - (u - 0.3) / 0.35, 0, 1)), n: ready.n, side: g.side, fast: 0.25 };
    const k = p.human ? 0 : clamp(1 - u / 0.14, 0, 1); return { p: add(g.p, mul(off, 1 - k * k)), n: unit(lerp3(ready.n, g.n, clamp(1 - u / 0.2, 0, 1))), side: g.side, fast: 0.6 };
  }
  /** Put the racket so that it turns about the HAND on the handle, not about the middle of the blade. The hand only drifts slowly to where the blade covers the target; at the hit it goes there at once. */
  pivot(s, R, g, own, dt) {
    const grip = new THREE.Vector3(0, 0.03, 0).applyQuaternion(s.q), arm = new THREE.Vector3(0, 0.125, 0).applyQuaternion(s.q);      // hand -> middle of the blade
    if (!s.arm || !own) s.arm = arm.clone(); else s.arm.lerp(arm, 1 - Math.exp(-dt * (g.fast >= 1 ? 70 : g.serve ? 9 : g.track < 0.12 ? 11 : 1.2)));       // free play about the hand; lined up with the ball for the serve and just before the hit
    R.position.set(s.p[0] - s.arm.x - grip.x, s.p[1] - s.arm.y - grip.y, s.p[2] - s.arm.z - grip.z);
  }
  spring(s, g, dt) {
    const T = g.fast >= 1 ? 0.028 : g.track ?? (g.fast ? 0.07 : 0.24), w = 2 / T; let d = sub(s.p, g.p); const m = Math.hypot(...d), cap = 5.2 * T; if (g.track && m > cap) { d = mul(d, cap / m); g = { ...g, p: sub(s.p, d) }; } const e = Math.exp(-w * dt);
    for (let c = 0; c < 3; c++) { const k = (s.v[c] + w * d[c]) * dt; s.v[c] = (s.v[c] - w * k) * e; s.p[c] = g.p[c] + (d[c] + k) * e; }
  }
  limbTo(m, a, b) { const d = sub(b, a), l = Math.hypot(...d) || 1e-3; m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.scale.y = l; m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), V3(mul(d, 1 / l))); }
  elbow(a, b, l1, l2, out) { const d = sub(b, a), l = Math.min(Math.hypot(...d), l1 + l2 - 0.005) || 0.01, u = unit(d), h = Math.sqrt(Math.max(0, l1 * l1 - ((l1 * l1 - l2 * l2 + l * l) / (2 * l)) ** 2)), o = unit(sub(out, mul(u, dot(out, u)))); return add(add(a, mul(u, (l1 * l1 - l2 * l2 + l * l) / (2 * l))), mul(o, h)); }

  /** The physics runs in fixed steps, the screen does not: show the exact moment between two steps, or the ball seems to speed up and slow down. */
  between(sim) {
    const a = sim.paused ? 0 : sim.acc || 0; if (!(a > 0)) return sim; const v = this.now && this.nowOf === sim ? this.now : (this.nowOf = sim, this.now = Object.create(sim)); v.time = sim.time + a;
    v.ball = sim.ball && sim.phase !== 'serve' ? { p: add(sim.ball.p, mul(sim.ball.v, a)), v: sim.ball.v, w: sim.ball.w } : sim.ball; v.P = sim.P.map((p) => { const q = Object.create(p); q.x = p.x + p.vx * a; q.z = p.z + p.vz * a; return q; }); return v;
  }
  dummy(sim) {                                                         // the plain figure of the lab look
    const o = sim.P[1], B = this.body, h = this.rackets[1].position; B.position.set(o.x, -0.06, o.z - 0.05); B.rotation.set(0.12, (h.x - o.x) * 0.5, 0); const stepA = Math.sin(sim.time * 11) * clamp(Math.abs(o.vx) / 3, 0, 1) * 0.35; B.legs[0].rotation.set(stepA, 0, -0.16); B.legs[1].rotation.set(-stepA, 0, 0.16);
    const r = sim.right(1), sh = [o.x + r * 0.2, 1.3, o.z + 0.02], el = this.elbow(sh, [h.x, h.y, h.z], 0.3, 0.32, [r * 0.8, -1, -0.3]); this.limbTo(this.arm[0], sh, el); this.limbTo(this.arm[1], el, [h.x, h.y, h.z]);
    const s2 = [o.x - r * 0.2, 1.3, o.z + 0.02], h2 = [o.x - r * 0.3, 1.02, o.z + 0.3], e2 = this.elbow(s2, h2, 0.28, 0.27, [-r, -1, -0.2]); this.limbTo(this.off[0], s2, e2); this.limbTo(this.off[1], e2, h2);
  }
  render(sim0, dt) {
    const sim = this.between(sim0);
    for (const i of [0, 1]) {
      const g = this.racketGoal(sim, i), s = this.rs[i], R = this.rackets[i]; if (!s.p) s.p = g.p.slice(); const live = i === 0 && sim.P[0].human && this.pose && performance.now() - this.pose.at < 500 && !sim.demo;
      if (i === 0 && sim.P[0].human && !sim.demo) {                                       // critically damped spring: continuous speed, no jumps; only the hit itself is quick
        this.spring(s, g, dt);
      } else s.p = lerp3(s.p, g.p, 1 - Math.exp(-dt * (g.fast >= 1 ? 90 : 10 + 45 * (g.fast ?? 0.1))));
      const q = live ? new THREE.Quaternion(...this.pose.q).multiply(this.flip ? HALF : NONE) : this.basis(g.n, g.side, sim.right(i)); s.q.slerp(q, live ? 1 - Math.exp(-dt * 60) : 1 - Math.exp(-dt * (g.fast >= 1 ? 80 : 16)));
      R.visible = true; R.quaternion.copy(s.q); this.pivot(s, R, g, !!live, dt);
    }
    const live0 = this.pose && performance.now() - this.pose.at < 500, inside = this.inside = !!(this.fp && this.art && this.art.me && sim.P[0].human && !sim.demo); const own = this.art && this.art.own ? this.art.own(sim, new THREE.Vector3(0, 0.155, 0).applyQuaternion(this.rs[0].q).add(this.rackets[0].position).toArray(), this.rs[0].q, dt, inside, this.nearBall(sim), this.grip, !!(live0 && this.autoFlip && sim.phase === 'rally')) : null; this.head = own && own.head; if (own && own.swap) { this.flip = !this.flip; if (this.onFlip) this.onFlip(this.flip); }
    if (this.art) { for (const R of this.rackets) R.updateMatrixWorld(true); this.art.update(sim, dt, this.cam); } else this.dummy(sim);
    const b = sim.ball, T = this.trail; this.ball.visible = !!b;
    if (b) { this.ball.position.set(...b.p); const w = Math.hypot(...b.w), a = Math.min(w * dt * sim.K.timeScale * 0.12, 0.6); if (w > 1) this.ball.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(V3(b.w).normalize(), a)); }
    // trail: short, thin and only of the present shot. The bright part is right behind the ball; it gets shorter as the ball comes close to you, where the ring is.
    const shot = sim.lastShot; if (shot !== T.shot) { T.shot = shot; T.pts.length = 0; } if (sim.netted) T.pts.splice(Math.max(0, T.pts.length - 4), 4);
    if (b && sim.phase !== 'serve' && this.show.trail) { const sp = spinParts(b.v, b.w), last = T.pts[0]; if (!last || Math.hypot(...sub(last.p, b.p)) > 0.03) { T.pts.unshift({ p: b.p.slice(), c: new THREE.Color(this.spinColor(sp.top)).lerp(SIDE, clamp((Math.abs(sp.side) - 1100) / 1300, 0, 1) * clamp(1.5 - Math.abs(sp.top) / 3000, 0.25, 1)) }); if (T.pts.length > T.N) T.pts.pop(); } } else if (T.pts.length) T.pts.pop();
    const mine = b && sim.P[0].human && b.v[2] > 0, close = mine ? clamp((b.p[2] - 0.1) / 1.3, 0, 1) : 0, bend = shot && Math.abs(shot.side_) > 1000 ? 1 : 0, len = 0.95 - 0.60 * close + bend * 1.9, alpha = 0.42 - (bend ? 0.05 : 0.22) * close;          // a curving ball leaves a longer trail: the bend is what one has to see
    const P = T.mesh.geometry.attributes.position, C = T.mesh.geometry.attributes.color, cam = this.cam.position; let run = 0; for (let i = 0; i < T.N; i++) { const q = T.pts[Math.min(i, T.pts.length - 1)], nx = T.pts[Math.min(i + 1, T.pts.length - 1)], pv = i ? T.pts[Math.min(i - 1, T.pts.length - 1)] : null; if (q && pv) run += Math.hypot(...sub(q.p, pv.p)); const k = Math.max(0, 1 - run / len); let u = [0, 0, 0]; if (q && nx && q !== nx) u = mul(unit(cross(sub(q.p, nx.p), sub(q.p, [cam.x, cam.y, cam.z]))), 0.013 * k); const p = q ? q.p : [0, -5, 0]; P.setXYZ(2 * i, p[0] + u[0], p[1] + u[1], p[2] + u[2]); P.setXYZ(2 * i + 1, p[0] - u[0], p[1] - u[1], p[2] - u[2]); const c = q ? q.c : { r: 0, g: 0, b: 0 }, al = i < T.pts.length ? alpha * k * k : 0; C.setXYZW(2 * i, c.r, c.g, c.b, al); C.setXYZW(2 * i + 1, c.r, c.g, c.b, al); } P.needsUpdate = C.needsUpdate = true;
    this.net.update(sim.paused ? 0 : dt); if (this.pocket > 0) { this.pocket -= dt; if (b && Math.abs(b.p[2]) < 0.12) this.ball.position.z += this.net.at(b.p[0], b.p[1] - TABLE.height); }
    this.marks = this.marks.filter((m) => { m.t += dt; m.m.scale.setScalar(1 + m.t * 1.6); m.m.material.opacity = Math.max(0, 0.6 - m.t * 1.3); if (m.t < 0.46) return true; this.scene.remove(m.m); m.m.geometry.dispose(); m.m.material.dispose(); return false; });
    this.sparks = this.sparks.filter((f) => { f.t += dt; f.m.quaternion.copy(this.cam.quaternion); f.m.scale.setScalar(1 + f.t * (8 + 22 * f.k)); f.m.material.opacity = Math.max(0, (0.5 + 0.5 * f.k) * (1 - f.t * 5)); if (f.t < 0.2) return true; this.scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); return false; });
    const inside0 = this.inside; const pl = sim.plan, q = this.cue.g, u = pl && !pl.out && pl.to === 0 ? (pl.tIdeal - sim.time) / sim.K.timeScale : 9, on = this.show.cue && u < CUE.show && u > -0.10 && sim.P[0].human && !sim.human.pending && sim.phase === 'rally'; q.visible = on;
    const sIn = sim.lastShot && sim.lastShot.by === 1 ? sim.lastShot.side_ : 0, ar = this.cue.a, tip = this.show.side && pl && !pl.out && pl.to === 0 && Math.abs(sIn) > 1000 && u < 0.95 && u > -0.05 && sim.P[0].human && !sim.demo && sim.phase === 'rally'; ar.visible = !!tip;          // sidespin: an arrow beside the ring says to which side to play
    if (tip) { const d = Math.sign(sIn), C = V3(pl.ideal.p), R = new THREE.Vector3(1, 0, 0).applyQuaternion(this.cam.quaternion); const near = inside0 ? clamp(C.distanceTo(this.cam.position) / 2.7, 0.3, 1) : 1; ar.position.copy(C).addScaledVector(R, d * (0.03 + 0.14 * near)); if (inside0) ar.position.y += 0.02; ar.quaternion.copy(this.cam.quaternion); ar.scale.set(d * near * 0.8, near * 0.8, 1); ar.material.opacity = clamp((0.95 - u) * 5, 0, 0.95); }
    if (on) { const k = Math.max(0, u) / CUE.show; q.position.set(...pl.ideal.p); q.quaternion.copy(this.cam.quaternion); const near = inside0 ? clamp(q.position.distanceTo(this.cam.position) / 2.7, 0.3, 1) : 1; q.scale.setScalar(CUE.end + (CUE.start * (0.4 + 0.6 * near) - CUE.end) * k); q.material.opacity = clamp((1 - k) * 2.4, 0, 0.85) * (u < 0 ? 1 + u / 0.10 : 1); q.material.color.set(u < 0.045 ? 0x8dff9a : 0xffe08a); }
    this.guide(sim); const c = this.rig.update(sim, sim.paused ? 0 : dt, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : this.show.sway, { p: this.camPos, look: this.art ? ART_CAMERA.look : 1.0 }); this.demoK = (this.demoK || 0) + ((sim.demo ? 1 : 0) - (this.demoK || 0)) * (1 - Math.exp(-dt * 4.5)); if (sim.demo) { const q = this.demoC ? this.demoC.c : [0.2, 1, 1.5]; this.demoCam = sim.demo.view === 'top' ? { p: [0.05, 3.5, 2.75], at: [0.05, 0.8, 0.55] } : { p: [q[0] + 2.05, 1.28, q[2] + 0.75], at: [q[0] - 0.1, 0.98, q[2] - 0.28] }; }          // a lesson is shown from where it is best understood
    if (this.demoCam && this.demoK > 0.002) { const e = this.demoK * this.demoK * (3 - 2 * this.demoK); c.p = lerp3(c.p, this.demoCam.p, e); c.at = lerp3(c.at, this.demoCam.at, e); c.roll *= 1 - e; }
    if (inside) Object.assign(c, this.eyes.update(sim, sim.paused ? 0 : dt, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : this.show.sway, this.head)); const fov = inside ? c.fov : this.fovOut; if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    this.cam.position.set(...c.p); this.cam.up.set(Math.sin(c.roll), Math.cos(c.roll), 0); this.cam.lookAt(...c.at);
    if (this.art) this.art.film.render(this.scene, this.cam, dt); else this.r.render(this.scene, this.cam);
  }
}
