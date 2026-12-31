// First person: what a player sees of himself - the hand on the racket, and the forearm behind it that melts away before the elbow. There is no upper arm and no elbow, so nothing can ever bend the wrong way.
// The racket is turned exactly as the phone is. Hand and forearm are put behind it in the way a hand can hold it; where a real phone lies a little differently in the hand, the hand turns on the handle, not the racket.
import * as THREE from '../../../../vendor/three/three.module.min.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), cl = (v, a, b) => Math.max(a, Math.min(b, v)), UP = V(0, 1, 0), HALF = new THREE.Quaternion(0, 1, 0, 0), turnY = (a) => Q().setFromAxisAngle(UP, a);
const PHI = [-0.4, -0.2, 0, 0.2, 0.4];
const frame = (a, b, c, d) => { const m = (u, v) => { const x = u.clone().normalize(), z = x.clone().cross(v).normalize(), y = z.clone().cross(x); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }; return m(c, d).multiply(m(a, b).invert()); };

/** Keeps only forearms and hands of the figure; the forearm gets a soft end. */
export function onlyForearms(h, fade) {
  const v = V(), ax = {}; for (const s of ['L', 'R']) ax[s] = { b: h.B['fa' + s], o: h.P.get(h.B['fa' + s]), d: h.dir(h.B['fa' + s], h.B['hand' + s]) };
  for (const m of h.meshes) {
    if (!m.isSkinnedMesh || !m.geometry.index) { m.visible = false; continue; } const G = m.geometry, I = G.index, P = G.attributes.position, si = G.attributes.skinIndex, sw = G.attributes.skinWeight, side = m.skeleton.bones.map((b) => { for (const s of ['L', 'R']) for (let q = b; q; q = q.parent) if (q === ax[s].b) return s; return null; }), on = new Uint8Array(P.count), soft = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) { let s = null, w = 0; for (let k = 0; k < 4; k++) if (side[si.getComponent(i, k)]) { s = side[si.getComponent(i, k)]; w += sw.getComponent(i, k); } if (w < 0.5) continue; const a = ax[s], fa = m.skeleton.bones.indexOf(a.b), t = m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).clone().sub(a.o).dot(a.d) / h.m.fa; on[i] = 1; soft[i] = t; for (let k = 0; k < 4; k++) if (fa >= 0 && side[si.getComponent(i, k)] !== s) si.setComponent(i, k, fa); } si.needsUpdate = true;          // skin near the elbow hangs on the forearm alone: nothing pulls at it from an upper arm that is not there
    const out = [], gs = G.groups.length ? G.groups.slice() : null, take = (a, n) => { const s = out.length; for (let i = a; i < a + n; i += 3) if (on[I.getX(i)] && on[I.getX(i + 1)] && on[I.getX(i + 2)]) out.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); return [s, out.length - s]; }; if (gs) { G.clearGroups(); for (const g of gs) G.addGroup(...take(g.start, g.count), g.materialIndex); } else take(0, I.count); G.setIndex(out); G.setAttribute('soft', new THREE.BufferAttribute(soft, 1));
    const mats = [].concat(m.material).map((x) => { const c = x.clone(); c.transparent = true; c.depthWrite = true; c.onBeforeCompile = (s) => { s.uniforms.uArm = fade; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float soft; varying float vSoft;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vSoft = soft;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSoft; uniform float uArm;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a *= smoothstep(mix(0.72, 0.03, uArm), mix(1.0, 0.45, uArm), vSoft); if (gl_FragColor.a < 0.02) discard;'); }; return c; }); m.material = Array.isArray(m.material) ? mats : mats[0]; m.renderOrder = 3;
  }
}

export class Hands {
  constructor(h) { this.h = h; this.s = { back: 0.32, n: 0, dip: 0, lunge: 0, phi: 0 }; this.info = {}; this.fade = { value: 1 }; this.reset(); onlyForearms(h, this.fade); }
  reset() { this.L = { t: 0, own: PHI.map(() => 0), alt: PHI.map(() => 0) }; this.s.phi = 0; }
  /** How unlikely this turn of the hand is over a rally: hands mostly point forwards, a little across the body, and the palm hardly ever faces outwards. */
  strain(D, hand, r) { const H = this.h.H[hand], f = H.f.clone().applyQuaternion(D), z = H.p.clone().applyQuaternion(D); return f.angleTo(V(-r * 0.2, 0, -1)) * 0.6 + Math.max(0, z.x * r - 0.15) * 0.7; }
  /** One frame. blade: middle of the blade where the game has it, q: turn of the racket (from the phone), near: 0 .. 1 how much the ball decides about the place, learn: a real phone in a rally. -> { head, swap }: eyes; swap = the phone is held with its other side to the palm */
  update(sim, blade, q, dt, near, grip, racket, learn) {
    const h = this.h, S = this.s, B = h.B, p = sim.P[0], hand = p.hand === 'L' ? 'L' : 'R', off = hand === 'L' ? 'R' : 'L', r = sim.right(0), k = (a) => (this.ready ? 1 - Math.exp(-dt * a) : 1), serving = sim.phase === 'serve' && sim.server === 0 && sim.ball; h.gripName = grip; const g = h.grip(hand);
    S.back += ((serving ? 0.40 : 0.36) - S.back) * k(3); const hx = p.x, hz = p.z + S.back - S.lunge, hy = 1.47 - S.dip, elbow = V(hx + r * 0.27, 1.06 - S.dip * 0.6, hz - 0.02);
    // How the phone lies in the hand does not change while it is held, so it is learned slowly over the rallies: which side lies in the palm, and a small turn on the handle.
    const at = V(...blade), cost = (qq, a) => this.strain(qq.clone().multiply(turnY(a)).multiply(g.inv), hand, r), L = this.L; let swap = false;
    if (learn) { L.t += dt; const e = Math.max(dt / 8, dt / Math.max(dt, L.t)); PHI.forEach((a, i) => { L.own[i] += (cost(q, a) - L.own[i]) * e; L.alt[i] += (cost(q.clone().multiply(HALF), a) - L.alt[i]) * e; }); }
    const pick = (E) => PHI.map((a, i) => [E[i] + a * a * 1.2, a]).sort((x, y) => x[0] - y[0])[0]; let own = pick(L.own); if (L.t > 4 && pick(L.alt)[0] < own[0] - 0.22) { [L.own, L.alt] = [L.alt, L.own]; L.t = 0; swap = true; own = pick(L.own); } if (L.t > 2) S.phi += (own[1] - S.phi) * k(1.5);
    const D = q.clone().multiply(turnY(S.phi)).multiply(g.inv), f = h.H[hand].f.clone().applyQuaternion(D), c = V(0, 0.155, 0).applyQuaternion(q), hold = g.c.clone().applyQuaternion(D), toWrist = hold.clone();
    // between the strokes the hand floats in front of the body and swings with the turn of the phone; close to the ball it goes where the ball is, never further than an arm reaches
    const dir = f.clone().multiplyScalar(0.75).addScaledVector(V(-r * 0.15, 0.02, -1), 0.6); if (dir.lengthSq() < 0.05) dir.set(0, 0, -1); dir.normalize(); const w = V(hx + r * 0.30, 1.12, hz - 0.30).addScaledVector(dir, 0.27); w.set(hx + r * cl((w.x - hx) * r, -0.05, 0.55), cl(w.y, 1.02, 1.30), cl(w.z, hz - 0.62, hz - 0.42)); S.w = S.w ? S.w.lerp(w, k(18)) : w; S.n += (near - S.n) * k(22);
    const C = S.w.clone().add(toWrist).lerp(at, S.n), sh = V(hx + r * 0.18, 1.32 - S.dip, hz - 0.06), d = C.clone().sub(sh), far = d.length(), MAX = 0.92; const want = S.n * cl((far - 0.74) * 1.1 + Math.max(0, hz - C.z - 0.80) * 0.6, 0, 0.62); S.lunge += (want + S.lunge * 0.55 * S.n - S.lunge) * k(9); S.dip += (cl((1.10 - C.y) * 0.55, 0, 0.17) * S.n - S.dip) * k(8); if (far > MAX) C.copy(sh).addScaledVector(d, MAX / far);
    const wrist = C.clone().sub(toWrist), F1 = wrist.clone().sub(elbow).normalize(), bend = 0.75, a = F1.angleTo(f); if (a > bend) F1.applyAxisAngle(F1.clone().cross(f).normalize(), a - bend); if (F1.z > -0.18) { F1.z = -0.18; F1.normalize(); } S.F = S.F ? S.F.lerp(F1, k(20)).normalize() : F1.clone(); const F = S.F;          // the forearm always comes from the player, whatever the phone does; where no wrist could follow, it fades and only hand and racket are left
    { const t = 1 - cl((F.angleTo(f) - 0.92) / 0.30, 0, 1); this.fade.value += (t - this.fade.value) * k(t < this.fade.value ? 40 : 7); }
    this.limb(hand, wrist, F, D); h.close(hand, D); racket.quaternion.copy(q); racket.position.copy(C).sub(c); racket.updateMatrixWorld(true);
    // the free hand is seen only when it has something to do: it holds the ball up for the serve
    const t = sim.tossClock ?? -1, up = serving && t < 0.35 ? 1 : 0; S.free = (S.free ?? 0) + (up - (S.free ?? 0)) * k(up ? 9 : 6); const ball = serving && t < 0.05 ? V(...sim.ball.p) : S.ball || V(hx, 1.0, hz - 0.5); if (serving && t < 0.05) S.ball = ball.clone(); const ff = V(r * 0.34, 0.10, -0.93).normalize(), wr = ball.clone().addScaledVector(UP, -0.047 + (serving && t > 0 ? Math.min(0.12, t * 0.6) : 0)).addScaledVector(ff, -h.m.hand * 0.92); wr.y -= (1 - S.free) * 1.8; wr.z += (1 - S.free) * 0.25;
    const D2 = frame(h.H[off].f, h.H[off].p, ff, UP); this.limb(off, wr, wr.clone().sub(V(hx - r * 0.24, 0.98, hz + 0.02)).normalize(), D2); h.fingers(off, [0.12, 0.16, 0.20, 0.24], [0.1, 0.15, 0.2]);
    this.ready = true; this.info = { wrist, F: F.clone(), D, bend: F.angleTo(f) * 57.3, reach: C.distanceTo(sh), miss: C.distanceTo(at), phi: S.phi, fade: this.fade.value }; return { head: [hx, hy, hz], swap };
  }
  /** Forearm from its direction and hand from its turn; the forearm takes over most of the hand's twist. */
  limb(s, wrist, F, D) {
    const h = this.h, B = h.B, fa = B['fa' + s], r0 = h.dir(fa, B['hand' + s]), el = wrist.clone().addScaledVector(F, -h.m.fa); fa.parent.updateWorldMatrix(true, false); fa.position.copy(fa.parent.worldToLocal(el)); const d = Q().setFromUnitVectors(r0, F), rel = d.clone().invert().multiply(D), pr = r0.x * rel.x + r0.y * rel.y + r0.z * rel.z, tw = new THREE.Quaternion(r0.x * pr, r0.y * pr, r0.z * pr, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w); h.put(fa, d.multiply(Q().slerp(tw, 0.9))); h.put(B['hand' + s], D);
  }
}
