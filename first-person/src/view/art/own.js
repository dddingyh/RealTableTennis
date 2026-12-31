// First person: the player's own arms, short sleeves included, as he sees them himself.
// The phone tells how the hand is turned, never where it is. So the arm is built like an arm - shoulder, upper arm, elbow, forearm, always inside what joints allow, the elbow always hanging down and outwards -
// and the place of the hand is chosen to fit: free between the strokes, at the ball for the stroke; what is too far away is bridged by a step of the body, never by a longer arm.
import * as THREE from '../../../../vendor/three/three.module.min.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), cl = (v, a, b) => Math.max(a, Math.min(b, v)), UP = V(0, 1, 0), about = (ax, a) => Q().setFromAxisAngle(ax, a), D2R = Math.PI / 180;
const basis = (x, y) => { const a = x.clone().normalize(), c = a.clone().cross(y).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, c.clone().cross(a), c)); };
/** Turn that carries direction a to c and, as well as possible, b to d. */
const frame = (a, b, c, d) => basis(c, d).multiply(basis(a, b).invert());
/** v turned towards the direction a until it is at most `max` away from it. */
const within = (v, a, max) => { const w = v.angleTo(a); if (w <= max) return v; const ax = a.clone().cross(v); if (ax.lengthSq() < 1e-8) ax.set(1, 0, 0).cross(a); return v.copy(a).applyAxisAngle(ax.normalize(), max); };
/** What a wrist and a forearm can do: bend of the hand against the forearm; turn of the palm from "thumb up" (palm towards the body). */
const BACK = 0.09;                                                   // the shoulders are behind the eyes
export const OWN = { bend: 62 * D2R, twist: 100 * D2R };

/** Keeps the bare arms and hands of the figure. Its skin ends under the shirt, so a sleeve is made for it. */
export function onlyArms(h, cloth) {
  const root = { L: h.B.uaL, R: h.B.uaR }, ax = {}, v = V(); for (const s of ['L', 'R']) { const d = h.dir(root[s], h.B['fa' + s]), x = V(0, 0, 1).addScaledVector(d, -d.z).normalize(); ax[s] = { o: h.P.get(root[s]), d, x, y: d.clone().cross(x), low: new Array(12).fill(1), ring: [] }; }
  for (const m of h.meshes) {
    if (!m.isSkinnedMesh || !m.geometry.index || ![].concat(m.material).some((x) => /body/.test(x.name))) { m.visible = false; continue; }
    const G = m.geometry, I = G.index, n = G.attributes.position.count, si = G.attributes.skinIndex, sw = G.attributes.skinWeight, bones = m.skeleton.bones, side = bones.map((b) => { for (const s of ['L', 'R']) for (let q = b; q; q = q.parent) if (q === root[s]) return s; return null; }), at = { L: bones.indexOf(root.L), R: bones.indexOf(root.R) }, on = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const w = { L: 0, R: 0 }; for (let k = 0; k < 4; k++) { const s = side[si.getComponent(i, k)]; if (s) w[s] += sw.getComponent(i, k); } const s = w.L > w.R ? 'L' : 'R'; if (w[s] < 0.5) continue; on[i] = 1; for (let k = 0; k < 4; k++) if (side[si.getComponent(i, k)] !== s) si.setComponent(i, k, at[s]);
      const a = ax[s], q = m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).clone().sub(a.o), t = q.dot(a.d) / h.m.ua, c = [q.dot(a.x), q.dot(a.y)], j = Math.floor((Math.atan2(c[1], c[0]) / Math.PI + 1) * 6) % 12; if (t < 1) a.low[j] = Math.min(a.low[j], t); if (t > 0.6 && t < 0.85) a.ring.push(c);
    } si.needsUpdate = true;
    const out = []; for (let i = 0; i < I.count; i += 3) if (on[I.getX(i)] && on[I.getX(i + 1)] && on[I.getX(i + 2)]) out.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); G.setIndex(out);
  }
  for (const s of ['L', 'R']) { const a = ax[s], n = a.ring.length || 1, c = [0, 1].map((i) => a.ring.reduce((q, p) => q + p[i], 0) / n), R = Math.sqrt(a.ring.reduce((q, p) => q + (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2, 0) / n) * 1.08, hem = cl(Math.max(...a.low) + 0.10, 0.52, 0.80); const g = sleeve(h.m.ua * hem, R, cloth); g.position.copy(a.o).addScaledVector(a.x, c[0]).addScaledVector(a.y, c[1]); g.quaternion.copy(basis(a.d, a.x)); h.root.add(g); h.root.updateMatrixWorld(true); root[s].attach(g); h.sleeves = { ...h.sleeves, [s]: { g, hem, R } }; }
}
/** A short sleeve along +x: closed over the shoulder, lying close to the arm, a few soft folds, a light band at the hem and a dark lining, so that one never looks into an empty tube. */
function sleeve(len, r, colour) {
  const N = 40, M = 30, pos = [], ix = [], g = new THREE.Group(), radius = (u, a) => { const cap = u < 0.22 ? Math.sqrt(Math.max(0, 1 - (1 - u / 0.22) ** 2)) : 1, body = r * (1.22 + 0.10 * u), fold = 0.0030 * Math.sin(2 * a + 11 * u) * u + 0.0030 * Math.sin(4 * a - 17 * u + 1.3) * u * u + 0.0016 * Math.sin(23 * u + 2 * a) * (1 - u); return Math.max(0.0005, cap * (body + fold)); };
  const x0 = -r * 1.1, L = len - x0, tube = (u0, u1, m, rad) => { const p = [], q = []; for (let i = 0; i <= m; i++) for (let j = 0; j <= N; j++) { const u = u0 + (u1 - u0) * i / m, a = j / N * Math.PI * 2, R = rad(u, a); p.push(x0 + L * u, R * Math.cos(a), R * Math.sin(a) * 0.96); } for (let i = 0; i < m; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; q.push(a, a + 1, b, b, a + 1, b + 1); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setIndex(q); G.computeVertexNormals(); const nn = G.attributes.normal; for (let i = 0; i <= m; i++) { const a = i * (N + 1), b = a + N, v = V(nn.getX(a) + nn.getX(b), nn.getY(a) + nn.getY(b), nn.getZ(a) + nn.getZ(b)).normalize(); nn.setXYZ(a, v.x, v.y, v.z); nn.setXYZ(b, v.x, v.y, v.z); } return G; };
  const put = (G, c, rough = 0.85) => { const o = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ color: c, roughness: rough, side: THREE.DoubleSide, envMapIntensity: 0.45 })); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); };
  put(tube(0, 0.955, M, radius), colour); put(tube(0.955, 1, 3, (u, a) => radius(u, a) + 0.0006), 0xece8e2); const inner = (u, a) => radius(1, a) - 0.0012 - (1 - u) / 0.10 * (r * 0.42); put(tube(0.90, 1, 3, inner), 0x3a0a10, 1); return g;
}

export class OwnArms {
  constructor(h) { this.h = h; onlyArms(h, 0x7d1220); this.s = { n: 0, dip: 0, lunge: 0, side: 0, sw: 0, tw: 0, free: 0 }; this.info = {}; this.ready = false; }
  /** Bend of the wrist and turn of the palm for a hand turned by D on a forearm along F; c: towards the body, along the hinge of the elbow. */
  joints(D, F, c, s) {
    const H = this.h.H[s], f = H.f.clone().applyQuaternion(D), z = H.p.clone().applyQuaternion(Q().setFromUnitVectors(f, F).multiply(D)), x = c.clone().addScaledVector(F, -c.dot(F)).normalize(); return { f, bend: F.angleTo(f), twist: Math.atan2(x.clone().cross(z).dot(F), x.dot(z)) };
  }
  /** One frame. blade: middle of the blade where the game has it, q: turn of the racket (the phone), near: 0 .. 1 how much the ball decides about the place. -> { head } */
  update(sim, blade, q, dt, near, grip, racket) {
    const h = this.h, S = this.s, B = h.B, m = h.m, p = sim.P[0], hand = p.hand === 'L' ? 'L' : 'R', off = hand === 'L' ? 'R' : 'L', r = sim.right(0), k = (a) => (this.ready ? 1 - Math.exp(-dt * a) : 1), serving = sim.phase === 'serve' && sim.server === 0 && sim.ball; h.gripName = grip; const g = h.grip(hand);
    S.back = (S.back ?? 0.34) + ((serving ? 0.22 : 0.32) - (S.back ?? 0.34)) * k(3); const hx = p.x + S.side * 0.6, hz = p.z + S.back - S.lunge, hy = 1.47 - S.dip, D = q.clone().multiply(g.inv), f = h.H[hand].f.clone().applyQuaternion(D), hold = g.c.clone().applyQuaternion(D);          // hold: wrist -> middle of the blade
    const sh = V(r * 0.185, -0.20, BACK).applyAxisAngle(UP, -r * S.tw).add(V(hx + S.side * 0.4, hy, hz)), L = m.ua + m.fa, at = V(...blade);
    // free: the elbow hangs beside the body, a little in front of it, and the forearm points where the hand points: back to the side for the take-back, across the body on the backhand side
    const yw = cl(Math.atan2(f.x * r, -f.z), -1.15, 1.25), pt = cl(Math.asin(cl(f.y, -1, 1)), serving ? -1.1 : -0.75, 0.95), Ff = V(r * Math.sin(yw) * Math.cos(pt), Math.sin(pt), -Math.cos(yw) * Math.cos(pt)), E0 = sh.clone().add(V(r * 0.06, -0.62, -0.78).normalize().multiplyScalar(m.ua)), W0 = E0.addScaledVector(Ff, m.fa); W0.y = cl(W0.y, serving ? 0.88 : 1.12, 1.42); W0.z = Math.min(W0.z, sh.z - 0.24); if (serving) { const c = W0.clone().add(hold); W0.x += r * Math.max(0, 0.16 - (c.x - p.x) * r); }          // before the serve the racket waits beside the ball, not in the other hand
    const rel = W0.clone().sub(sh); S.w = S.w ? S.w.lerp(rel, k(16)) : rel.clone(); S.n += (near - S.n) * k(22); const w1 = at.clone().sub(hold), W = S.w.clone().add(sh).lerp(w1, S.n), d = W.clone().sub(sh), far = d.length();
    // what the arm cannot reach comfortably is done with the feet and the trunk; a ball close to the body makes room for the arm by leaning back
    { const x0 = p.x + r * 0.185, z0 = p.z + S.back + BACK, dx = w1.x - x0, dz = w1.z - z0, l = Math.hypot(dx, dz) || 0.01, dy = w1.y - (1.27 - S.dip), max = Math.sqrt(Math.max(0.02, (L * 0.86) ** 2 - dy * dy)), go = l > max ? l - max : l < 0.24 ? l - 0.24 : 0, on = near, gx = cl(dx / l * go, -0.34, 0.34) * on, gz = cl(-dz / l * go, -0.22, 0.75) * on; S.side += (gx - S.side) * k(Math.abs(gx) > Math.abs(S.side) ? 14 : 7); S.lunge += (gz - S.lunge) * k(Math.abs(gz) > Math.abs(S.lunge) ? 14 : 7); S.dip += (Math.max(serving ? 0.09 : 0, cl((1.06 - at.y) * 0.6, 0, 0.20) * near) - S.dip) * k(serving ? 4 : 8); }
    S.tw += (cl(((W.x - hx) * r - 0.22) * 0.9, -0.30, 0.45) - S.tw) * k(9);
    if (far > L * 0.985) W.copy(sh).addScaledVector(d, L * 0.985 / far); else if (far < 0.29) W.copy(sh).addScaledVector(far > 0.01 ? d : V(0, -0.3, -1), 0.29 / (far || 1)); 
    // the elbow: down and outwards, on the backhand side lifted a little; it may swing by 40 degrees to make it easier for the hand
    const u = W.clone().sub(sh).normalize(), bh = cl((0.16 - (W.x - sh.x) * r - 0.18) / 0.35, 0, 1), pole = V(r * (0.38 + 0.55 * bh), -1, 0.30 - 0.2 * bh), solve = (a) => { const po = pole.clone().addScaledVector(u, -pole.dot(u)).normalize().applyAxisAngle(u, a), el = h.joint(sh, W, m.ua, m.fa, po), F = W.clone().sub(el).normalize(), U = el.clone().sub(sh).normalize(); return { a, el, F, U }; }, med = (o) => o.F.clone().cross(o.U).multiplyScalar(hand === 'R' ? 1 : -1);
    let best = null; for (let i = -5; i <= 5; i++) { const o = solve(i * 0.14); const j = this.joints(D, o.F, med(o), hand), t = j.twist; o.j = j; o.cost = o.a * o.a * 0.5 + (j.bend / 0.9) ** 2 * 0.6 + (Math.max(0, j.bend - OWN.bend) * 6) + (t / 1.4) ** 2 * 0.3 + Math.max(0, Math.abs(t) - OWN.twist) * 4 + Math.abs(o.a - S.sw) * 0.35 + Math.max(0, o.U.y + 0.25) * 25; if (!best || o.cost < best.cost) best = o; }
    S.sw += (best.a - S.sw) * k(10); const A = solve(S.sw); let J = this.joints(D, A.F, med(A), hand);
    // a wrist has its limits: what the phone asks beyond them is not followed, by hand and racket alike, so the grip stays closed
    let tw = J.twist; const TAU = 2 * Math.PI; tw += Math.round(((S.tq ?? 0) - tw) / TAU) * TAU; if (Math.abs(tw) > 4.2) tw -= Math.sign(tw) * TAU; S.tq = tw; const X = Q(); if (J.bend > OWN.bend) X.setFromUnitVectors(J.f, within(J.f.clone(), A.F, OWN.bend)); if (Math.abs(tw) > OWN.twist) X.premultiply(about(A.F, cl(tw, -OWN.twist, OWN.twist) - tw)); S.X = S.X && this.ready && S.X.angleTo(X) > 0.6 ? S.X.slerp(X, k(45)) : X; D.premultiply(S.X); q = S.X.clone().multiply(q); J = this.joints(D, A.F, med(A), hand);
    this.limb(hand, sh, A, D); h.close(hand, D); racket.quaternion.copy(q); racket.position.copy(W).add(g.p.clone().applyQuaternion(D)); racket.updateMatrixWorld(true);
    // the other arm: bent in front of the body, out of the way; for the serve its open palm carries the ball and follows it a little when it is thrown
    const t = sim.tossClock ?? -1, up = serving && t < 0.35 ? 1 : 0; S.free += (up - S.free) * k(up ? 9 : 5); if (serving && t < 0.05) S.ball = V(...sim.ball.p); const s2 = V(-r * 0.185, -0.20, BACK).applyAxisAngle(UP, -r * S.tw).add(V(hx, hy, hz)), ff = V(r * 0.34, 0.10, -0.93).normalize(), rest = s2.clone().add(V(-r * (0.02 + 0.16 * cl((0.10 - (W.x + hold.x - hx) * r) / 0.25, 0, 1)), -0.34, -0.22)); /* makes way for the racket on the backhand side */ let w2 = rest; if (S.ball && S.free > 0.001) w2 = rest.clone().lerp(S.ball.clone().addScaledVector(UP, -0.047 + (serving && t > 0 ? Math.min(0.12, t * 0.6) : 0)).addScaledVector(ff, -m.hand * 0.92), S.free);
    { const e = w2.clone().sub(s2), l = e.length(); if (l > L * 0.985) w2.copy(s2).addScaledVector(e, L * 0.985 / l); const po = V(-r * 0.45, -1, 0.25), el = h.joint(s2, w2, m.ua, m.fa, po), o = { el, F: w2.clone().sub(el).normalize(), U: el.clone().sub(s2).normalize() };  const pd = V(r * 0.75, -0.55, 0).lerp(UP, S.free); this.limb(off, s2, o, frame(h.H[off].f, h.H[off].p, ff, pd)); h.fingers(off, [0.30, 0.40, 0.48, 0.52].map((x) => x * (1 - 0.6 * S.free)), [0.1, 0.15, 0.2]); }
    this.ready = true; this.info = { sh, el: A.el, W: W.clone(), U: A.U, F: A.F, bend: J.bend / D2R, twist: J.twist / D2R, elbow: 180 - A.U.angleTo(A.F) / D2R, miss: W.clone().add(hold).distanceTo(at), lunge: S.lunge, side: S.side }; return { head: [hx, hy, hz] };
  }
  /** Puts one arm: upper arm with the crook of the elbow where the forearm bends to, half of the turn of the palm in the forearm, the hand as given. */
  limb(s, sh, A, D) {
    const h = this.h, B = h.B, ua = B['ua' + s], fa = B['fa' + s], hd = B['hand' + s], u0 = h.dir(ua, fa), f0 = h.dir(fa, hd); ua.parent.updateWorldMatrix(true, false); ua.position.copy(ua.parent.worldToLocal(sh.clone()));
    const bend = A.F.clone().addScaledVector(A.U, -A.F.dot(A.U)); h.put(ua, frame(u0, V(0, 0, 1), A.U, bend)); const d2 = Q().setFromUnitVectors(f0.clone().applyQuaternion(h.D.get(ua)), A.F).multiply(h.D.get(ua)), rel = d2.clone().invert().multiply(D), pr = f0.x * rel.x + f0.y * rel.y + f0.z * rel.z, tw = new THREE.Quaternion(f0.x * pr, f0.y * pr, f0.z * pr, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    h.put(fa, d2.multiply(Q().slerp(tw, 0.6))); h.put(hd, D);
  }
}
