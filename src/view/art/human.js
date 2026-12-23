// Drives a real skinned character (Rocketbox athlete or VRM anime figure) from the simulation: stance, footwork, body turn, racket arm, a hand that really grips.
// Works on world-space rotations relative to the rest pose, so the two very different skeletons share one motion system.
import * as THREE from '../../../vendor/three/three.module.min.js';
import { GLTFLoader, VRMLoaderPlugin, VRMUtils } from '../../../vendor/three/extras.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), cl = (v, a, b) => Math.max(a, Math.min(b, v)), UP = V(0, 1, 0);
const lerp = (a, b, t) => a + (b - a) * t, fromTo = (a, b) => Q().setFromUnitVectors(a, b), eul = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
/** Rotation that carries the frame (a, b) to (c, d); b and d only need to be roughly perpendicular. */
function frame(a, b, c, d) { const m = (u, v) => { const x = u.clone().normalize(), z = x.clone().cross(v).normalize(), y = z.clone().cross(x); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }; return m(c, d).multiply(m(a, b).invert()); }

const F = ['thumb', 'index', 'middle', 'ring', 'little'];
const VRM_F = { thumb: ['Metacarpal', 'Proximal', 'Distal'], other: ['Proximal', 'Intermediate', 'Distal'] };
function bonesOfVrm(v) { const h = v.humanoid, g = (n) => h.getRawBoneNode(n), B = { hips: g('hips'), spine: g('spine'), chest: g('upperChest') || g('chest'), mid: g('upperChest') ? g('chest') : null, neck: g('neck'), head: g('head') }; for (const [s, S] of [['L', 'left'], ['R', 'right']]) { for (const [k, n] of [['clav', 'Shoulder'], ['ua', 'UpperArm'], ['fa', 'LowerArm'], ['hand', 'Hand'], ['ul', 'UpperLeg'], ['ll', 'LowerLeg'], ['foot', 'Foot']]) B[k + s] = g(S + n); for (const f of F) B[f + s] = (VRM_F[f] || VRM_F.other).map((p) => g(S + f[0].toUpperCase() + f.slice(1) + p)); } return B; }
function bonesOfBiped(root) { const g = (n) => { let r = null; root.traverse((o) => { if (!r && o.name.replace(/[ _]/g, '') === 'Bip01' + n) r = o; }); return r; }, B = { hips: g('Pelvis'), spine: g('Spine'), mid: g('Spine1'), chest: g('Spine2'), neck: g('Neck'), head: g('Head') }; for (const s of ['L', 'R']) { for (const [k, n] of [['clav', 'Clavicle'], ['ua', 'UpperArm'], ['fa', 'Forearm'], ['hand', 'Hand'], ['ul', 'Thigh'], ['ll', 'Calf'], ['foot', 'Foot']]) B[k + s] = g(s + n); F.forEach((f, i) => { B[f + s] = ['', '1', '2'].map((j) => g(`${s}Finger${i}${j}`)); }); } return B; }

const cache = new Map();
/** Loads and returns a fresh Human. kind: 'real' | 'anime'. */
export async function loadHuman(kind, key, base, onProgress) {
  const url = new URL(`${kind}/${key}.${kind === 'anime' ? 'vrm' : 'glb'}`, base).href; if (!cache.has(url)) cache.set(url, new Promise((ok, no) => new THREE.FileLoader().setResponseType('arraybuffer').load(url, ok, (e) => onProgress && onProgress(url, e.loaded, e.total), no)));
  let buf; try { buf = await cache.get(url); } catch (e) { cache.delete(url); throw e; } const L = new GLTFLoader(); if (kind === 'anime') L.register((p) => new VRMLoaderPlugin(p)); const g = await L.parseAsync(buf.slice(0), ''), vrm = g.userData.vrm; if (vrm) { VRMUtils.rotateVRM0(vrm); vrm.humanoid.autoUpdateHumanBones = false; if (vrm.springBoneManager) for (const j of vrm.springBoneManager.joints) { j.settings.dragForce = Math.max(0.72, j.settings.dragForce); j.settings.gravityPower += 0.25; } } return new Human(vrm ? vrm.scene : g.scene, vrm, kind);
}

export class Human {
  constructor(root, vrm, kind) {
    this.root = new THREE.Group(); this.root.add(root); this.vrm = vrm; this.kind = kind; const B = this.B = vrm ? bonesOfVrm(vrm) : bonesOfBiped(root);
    if (!vrm) { root.updateMatrixWorld(true); const y = B.head.getWorldPosition(V()).y; root.scale.multiplyScalar(1.60 / y); }                        // head joint of a 1.78 m athlete
    this.root.updateMatrixWorld(true); this.meshes = []; root.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.receiveShadow = !vrm; this.meshes.push(o); } });
    const R = this.R = new Map(), P = this.P = new Map(); for (const v of Object.values(B)) for (const b of [].concat(v)) if (b) { R.set(b, b.getWorldQuaternion(Q())); P.set(b, b.getWorldPosition(V())); }
    this.D = new Map(); const dir = (a, b) => P.get(b).clone().sub(P.get(a)), len = (a, b) => dir(a, b).length(); this.dir = (a, b) => dir(a, b).normalize();
    this.m = { ua: len(B.uaR, B.faR), fa: len(B.faR, B.handR), ul: len(B.ulR, B.llR), ll: len(B.llR, B.footR), hip: P.get(B.hips).y, ankle: P.get(B.footR).y, foot: Math.abs(P.get(B.footR).x), head: P.get(B.head).y, hand: len(B.handR, B.middleR[0]) };
    this.H = {}; for (const s of ['L', 'R']) { const f = this.dir(B['hand' + s], B['middle' + s][0]), k = this.dir(B['little' + s][0], B['index' + s][0]), p = f.clone().cross(k).multiplyScalar(s === 'R' ? -1 : 1).normalize(); this.H[s] = { f, k: k.sub(f.clone().multiplyScalar(k.dot(f))).normalize(), p, axis: f.clone().cross(p).normalize() }; }
    this.hipLift = P.get(B.hips).y - P.get(B.ulR).y; this.t = Math.random() * 9; this.mood = 'focus'; this.moodT = 0; this.blink = 2; this.feet = [null, null]; this.s = { tw: 0, x: 0, hy: 0, hp: 0, el: null }; this.first = true;
  }
  // d: rotation (from the rest pose) in world space; children keep their own, set afterwards
  put(b, d) { if (!b) return; this.D.set(b, d); b.parent.updateWorldMatrix(true, false); const pq = b.parent.getWorldQuaternion(Q()); b.quaternion.copy(pq.invert().multiply(d.clone().multiply(this.R.get(b)))); b.updateMatrixWorld(false); }
  at(b) { b.updateWorldMatrix(true, false); return b.getWorldPosition(V()); }
  joint(a, b, l1, l2, pole) { const d = b.clone().sub(a), l = cl(d.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.003), u = d.normalize(), x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), o = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(); return a.clone().addScaledVector(u, x).addScaledVector(o, Math.sqrt(Math.max(0, l1 * l1 - x * x))); }
  fingers(s, curl, thumb = [0.35, 0.3, 0.4]) { const h = this.H[s]; F.forEach((f, i) => { const c = curl[i - 1]; this.B[f + s].forEach((b, j) => { if (!b) return; if (!this.L) this.L = new Map(); if (!this.L.has(b)) this.L.set(b, b.quaternion.clone()); const ax = i ? h.axis : h.k.clone().cross(h.p).addScaledVector(h.k.clone().cross(h.f), 0.7).normalize(), a = i ? c * [1, 1.15, 0.8][j] : thumb[j], loc = ax.clone().applyQuaternion(this.R.get(b).clone().invert()); b.quaternion.copy(this.L.get(b)).multiply(Q().setFromAxisAngle(loc, a)); }); }); }
  feel(m, t = 1.7) { this.mood = m; this.moodT = t; }

  /**
   * One frame. p: sim player, s: 'R' | 'L' racket hand, g: goal from stroke.js, racket: Object3D that is put into the hand, ball: [x,y,z] | null, face: +1 looks to +z, -1 to -z.
   * The body leads and the racket follows the hand, so no joint is ever asked for more than it can do.
   */
  pose(p0, s, g, racket, ball, dt, face = 1) {
    const B = this.B, m = this.m, S = this.s, o = s === 'R' ? 'L' : 'R', k = (r) => this.first ? 1 : 1 - Math.exp(-dt * r), sg = s === 'R' ? -1 : 1; this.t += dt; const Y = eul(0, face > 0 ? 0 : Math.PI, 0), v = Math.hypot(p0.vx, p0.vz), idle = 1 - cl(v, 0, 1), bob = Math.sin(this.t * 4.6) * 0.012 * idle;
    // a new plan never makes the arm jump: the difference to where it was fades out
    const now = [...g.p, g.yaw, g.pit, g.turn, g.elbow, g.back || 0]; if (this.key !== g.key && this.val && !(g.from && this.key && this.key !== 'ready' && this.key !== 'serve' && Math.abs(this.val[0] - now[0]) < 0.12)) this.off = now.map((x, i) => this.val[i] - x); this.key = g.key; const fade = Math.exp(-dt * (g.soft ? 6 : 13)); this.off = (this.off || now.map(() => 0)).map((x) => x * fade); const a = this.val = now.map((x, i) => x + this.off[i]), [gx, gy, gz, yaw, pit, turn, elbow, back] = a;
    const p = { x: p0.x, z: p0.z - back * face, vx: p0.vx, vz: p0.vz }, toW = (x, y, z) => V(sg * x, y, z).applyQuaternion(Y), C = toW(cl(gx, -0.6, 1.15), cl(gy, 0.4, 1.8), cl(gz, -0.3, 1.0)).add(V(p0.x, 0, p0.z)), Z = toW(-Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit));
    S.tw += (sg * turn - S.tw) * k(22); S.x += (cl(gx - 0.3, -0.35, 0.35) * 0.22 * sg - S.x) * k(9);
    const low = cl(1.05 - gy, 0, 0.4), crouch = m.hip * (0.885 - 0.13 * low) + bob, roll = -S.x * 0.55, lean = 0.20 + 0.12 * cl(gz - 0.45, 0, 0.6) + 0.10 * low, rot = (yw, pt, rl) => Y.clone().multiply(eul(pt, yw, rl));
    const hip = V(S.x, crouch, -0.13).applyQuaternion(Y).add(V(p.x, 0, p.z)); B.hips.parent.updateWorldMatrix(true, false); B.hips.position.copy(B.hips.parent.worldToLocal(hip.clone())); this.put(B.hips, rot(S.tw * 0.45, lean * 0.55, roll * 0.4)); this.put(B.spine, rot(S.tw * 0.62, lean * 0.95, roll * 0.8)); if (B.mid) this.put(B.mid, rot(S.tw * 0.82, lean * 1.25, roll)); this.put(B.chest, rot(S.tw, lean * 1.45, roll));
    { const w = C.clone().sub(this.at(B['ua' + s])), over = w.length() - (m.ua + m.fa + m.hand * 0.66 + 0.05) * 0.97; S.over = (S.over || 0) + (cl(over, 0, 0.34) - (S.over || 0)) * k(25); if (S.over > 0.002) { hip.add(w.normalize().multiplyScalar(S.over)); hip.y = Math.max(hip.y, m.hip * 0.72); B.hips.position.copy(B.hips.parent.worldToLocal(hip.clone())); B.hips.updateMatrixWorld(true); } }          // far ball: the whole body goes after it
    const nk = this.at(B.head), l = ball ? V(...ball).sub(nk).applyQuaternion(Y.clone().invert()) : V(0, -0.25, 1), hy = cl(Math.atan2(l.x, Math.max(0.3, l.z)), -0.75, 0.75), hp = cl(-Math.atan2(l.y, Math.hypot(l.x, l.z)), -0.3, 0.55); S.hy += (hy * 0.8 - S.hy) * k(9); S.hp += (hp * 0.75 - S.hp) * k(9); this.put(B.neck, rot((S.tw + S.hy) * 0.5, lean * 0.7 + S.hp * 0.3, roll * 0.5)); this.put(B.head, rot(S.hy, S.hp, roll * 0.2));
    const G = this.hold(s, C, Z, V(sg * lerp(0.15, 1, elbow), lerp(-1, -0.62, elbow), lerp(-0.45, -0.12, elbow)).applyQuaternion(eul(0, S.tw * 0.6, 0)).applyQuaternion(Y), dt); this.arm(s, G); this.fingers(s, [0.82, 1.1, 1.16, 1.2], [0.75, 0.45, 0.5]);
    racket.quaternion.copy(G.rq); racket.position.copy(G.rp); racket.updateMatrixWorld(true);
    // free arm: bent in front of the body, balancing the turn
    const pk = S.palm = cl((S.palm || 0) + (g.palm ? dt * 5 : -dt * 4), 0, 1), e = pk * pk * (3 - 2 * pk); if (g.palm) S.at = V(...g.palm); const fw = this.at(B['ua' + o]).add(V(-sg * 0.10 - S.tw * 0.08, -0.27 + bob * 2 - 0.05 * Math.abs(S.tw), 0.30 - 0.06 * Math.abs(S.tw)).applyQuaternion(Y)), ff = V(sg * 0.35, 0.12, 0.93).normalize().applyQuaternion(Y), pp = V(sg * 0.72, -0.62, -0.2).normalize().applyQuaternion(Y);
    if (e > 0 && S.at) { ff.lerp(V(sg * 0.55, 0.05, 0.83).applyQuaternion(Y), e).normalize(); pp.lerp(UP, e).normalize(); fw.lerp(S.at.clone().addScaledVector(ff, -m.hand * 0.8), e); }          // the serve starts from the open palm
    this.arm(o, { wrist: fw, q: frame(this.H[o].f, this.H[o].p, ff, pp), pole: V(-sg * 0.6, -0.8, -0.35).applyQuaternion(Y) }); this.fingers(o, [0.28, 0.38, 0.46, 0.52].map((x) => x * (1 - 0.65 * e)), [0.1, 0.15, 0.2]);
    // feet: wide stance, racket-side foot slightly back; planted until the body has moved off, then a quick low step
    const W = m.hip * 0.30; for (const i of [0, 1]) { const q = i ? 'R' : 'L', sx = q === 'R' ? -1 : 1, back = q === s ? 0.13 : -0.03, want = V(sx * W, 0, -0.10 - back).applyQuaternion(Y).add(V(p.x + p.vx * 0.10, 0, p.z + p.vz * 0.10)), ft = this.feet[i] ||= { p: want.clone(), a: null, u: 1 }, ot = this.feet[1 - i]; if (ft.p.distanceTo(want) > 0.8) { ft.p.copy(want); ft.u = 1; } if (ft.u >= 1 && ft.p.distanceTo(want) > 0.11 && (!ot || ot.u >= 0.55)) { ft.a = ft.p.clone(); ft.u = 0; } if (ft.u < 1) { ft.u = Math.min(1, ft.u + dt * (5 + v * 2)); const e = ft.u * ft.u * (3 - 2 * ft.u); ft.p.lerpVectors(ft.a, want, e); ft.p.y = Math.sin(ft.u * Math.PI) * 0.045; }
      const hj = this.at(B['ul' + q]), an = ft.p.clone().add(V(0, m.ankle, 0)), yaw = sx * 0.30, kd = V(sx * 0.42, 0.05, 1).applyQuaternion(Y), kn = this.joint(hj, an, m.ul, m.ll, kd), u = kn.clone().sub(hj).normalize(), w = an.clone().sub(kn).normalize(), bend = kd.clone().negate(), d1 = frame(this.dir(B['ul' + q], B['ll' + q]), V(0, 0, -1), u, bend); this.put(B['ul' + q], d1); this.put(B['ll' + q], fromTo(this.dir(B['ll' + q], B['foot' + q]).applyQuaternion(d1), w).multiply(d1)); this.put(B['foot' + q], rot(yaw, ft.u < 1 ? Math.sin(ft.u * Math.PI) * 0.4 : 0, 0)); }
    this.moodT -= dt; this.blink -= dt; if (this.blink < -0.13) this.blink = 1.6 + Math.random() * 2.8; if (this.vrm) { const E = this.vrm.expressionManager, md = this.moodT > 0 ? this.mood : 'focus', set = (n, x) => { if (E && E.getExpression(n)) { const c0 = E.getValue(n) || 0; E.setValue(n, c0 + (x - c0) * k(12)); } }; set('happy', md === 'happy' ? 0.85 : 0); set('sad', md === 'sad' ? 0.7 : 0); set('angry', md === 'focus' ? 0.18 : 0); if (E) E.setValue('blink', md === 'happy' ? 0 : this.blink < 0 ? 1 : 0); this.vrm.update(Math.min(dt, 0.033)); }
    this.first = false;
  }
  clav(s, to) { const B = this.B, m = this.m, chest = this.D.get(B.chest), reach = to.clone().sub(this.at(B['ua' + s])), far = cl(reach.length() / (m.ua + m.fa) - 0.7, 0, 0.35), rd = this.dir(B['clav' + s], B['ua' + s]).applyQuaternion(chest); this.put(B['clav' + s], Q().slerp(fromTo(rd, reach.normalize()), 0.08 + far * 0.45).multiply(chest)); }
  /** Where the arm really can hold the blade: C = middle of the blade, Z = palm direction wanted. Wrist bend and forearm rotation stay inside human limits; what is missing the racket gives up, not the joints. */
  hold(s, C, Z, pole, dt) {
    const m = this.m, sg = s === 'R' ? -1 : 1, A = 0.80, sa = Math.sin(A), ca = Math.cos(A), BEND = 0.62, PRON = 1.30, SUP = 1.25, B = this.B, chest = this.at(B.chest); this.clav(s, C); const sh = this.at(B['ua' + s]), W = this.warm; { const d = C.clone().sub(sh), l = d.length(); if (l < 0.42) C = sh.clone().addScaledVector(d.normalize(), 0.42); } const mn = Math.sqrt(m.ua * m.ua + m.fa * m.fa - 2 * m.ua * m.fa * Math.cos(0.85));
    const solve = (sw) => {
      let z = W ? W.z.clone() : Z.clone(), f = W ? W.f.clone() : C.clone().sub(sh).normalize(), wrist, el = null, cost = 0, best = null; const y = V(), aim = V(), blade = () => y.copy(f).multiplyScalar(sa).addScaledVector(z.clone().cross(f), -sg * ca) && V().addScaledVector(y, 0.125).addScaledVector(f, m.hand * 0.66).addScaledVector(z, 0.026); aim.copy(C).sub(blade());
      for (let n = 0; n < 14; n++) {
        const d = aim.clone().sub(sh), l = cl(d.length(), mn, m.ua + m.fa - 0.006), u = d.normalize(); wrist = sh.clone().addScaledVector(u, l); const po = pole.clone().applyAxisAngle(u, sw); po.addScaledVector(u, -po.dot(u)).normalize(); el = this.joint(sh, wrist, m.ua, m.fa, po);
        const F = wrist.clone().sub(el).normalize(), bz = cl(F.dot(Z), -1, 1), zp = Z.clone().addScaledVector(F, -bz); if (zp.lengthSq() < 1e-4) zp.copy(po); zp.normalize();
        const med = po.clone().cross(u).multiplyScalar(sg); med.addScaledVector(F, -med.dot(F)).normalize(); const pr = Math.atan2(med.clone().cross(zp).dot(F), med.dot(zp)) * sg, pc = cl(pr, -SUP, PRON), bend = cl(Math.asin(bz), -BEND, BEND); zp.applyAxisAngle(F, (pc - pr) * sg);
        cost = Math.abs(Math.asin(bz) - bend) + Math.abs(pr - pc) * 0.8 + Math.abs(pc) * 0.10 + Math.abs(bend) * 0.45 + Math.abs(sw) * 0.22; z = zp.clone().multiplyScalar(Math.cos(bend)).addScaledVector(F, Math.sin(bend)); f = F.clone().addScaledVector(z, -F.dot(z)).normalize(); const e = C.clone().sub(wrist).sub(blade()), miss = e.length(); if (!best || miss < best.miss) best = { miss, z, f, wrist, el, cost }; if (miss < 0.004) break; aim.addScaledVector(e, n < 6 ? 0.55 : 0.3);          // put the wrist where the blade meets the ball
      }
      ({ z, f, wrist, el, cost } = best); const U = el.clone().sub(sh).normalize(); cost += best.miss * 6 + (W ? U.distanceTo(W.u) * 0.25 : 0);
      return { z, f, y, wrist, el, cost };
    };
    let best = 0, bc = 1e9; for (let i = -4; i <= 4; i++) { const sw = i * 0.2, h = solve(sw), low = Math.max(0, h.el.y - sh.y + 0.03) * 3, inn = Math.max(0, 0.17 - Math.hypot(h.el.x - chest.x, h.el.z - chest.z)) * 6; if (h.cost + low + inn < bc) { bc = h.cost + low + inn; best = sw; } }
    this.swv = (this.swv ?? best) + (best - (this.swv ?? best)) * (1 - Math.exp(-dt * 14)); const h = solve(this.swv); this.warm = { z: h.z.clone(), f: h.f.clone(), u: h.el.clone().sub(sh).normalize() }; const y = h.f.clone().multiplyScalar(sa).addScaledVector(h.z.clone().cross(h.f), -sg * ca), x = y.clone().cross(h.z);
    return { wrist: h.wrist, el: h.el, z: h.z, q: frame(this.H[s].f, this.H[s].p, h.f, h.z), rq: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, h.z)), rp: h.wrist.clone().addScaledVector(h.f, m.hand * 0.66).addScaledVector(h.z, 0.026).addScaledVector(y, -0.03), pole };
  }
  arm(s, G) {
    const B = this.B, m = this.m; if (!G.el) this.clav(s, G.wrist); const sh = this.at(B['ua' + s]), e = G.el || this.joint(sh, G.wrist, m.ua, m.fa, G.pole), u = e.clone().sub(sh).normalize(), w = G.wrist.clone().sub(e).normalize(), r0 = this.dir(B['ua' + s], B['fa' + s]), pc = this.D.get(B['clav' + s]);
    const bend = w.clone().addScaledVector(u, -w.dot(u)); if (bend.lengthSq() < 1e-3) bend.copy(G.pole).negate(); const low = fromTo(r0.clone().applyQuaternion(pc), u).multiply(pc), full = frame(r0, V(0, 0, 1), u, bend.normalize()), dq = full.multiply(low.clone().invert()), was = (this.roll ||= {})[s] || 0;
    let a = 2 * Math.atan2(u.dot(V(dq.x, dq.y, dq.z)), dq.w); a += Math.round((was - a) / (2 * Math.PI)) * 2 * Math.PI; if (Math.abs(a) > 4) a -= Math.sign(a) * 2 * Math.PI; this.roll[s] = a; const d1 = Q().setFromAxisAngle(u, cl(a * 0.5, -1.2, 1.2)).multiply(low); this.put(B['ua' + s], d1);          // share the roll between shoulder and elbow: no wrung sleeves
    const d2 = fromTo(this.dir(B['fa' + s], B['hand' + s]).applyQuaternion(d1), w).multiply(d1), rel = d2.clone().invert().multiply(G.q), ax = this.dir(B['fa' + s], B['hand' + s]), pr = ax.dot(V(rel.x, rel.y, rel.z)), tw = Q().set(ax.x * pr, ax.y * pr, ax.z * pr, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w); this.put(B['fa' + s], d2.clone().multiply(Q().slerp(tw, 0.55))); this.put(B['hand' + s], G.q);
  }
}
/** Remove body skin that is completely covered by clothing, so that it can never poke through: keeps what hangs on the given bones. */
export function trimSkin(h, names) {
  const keep = new Set(); for (const n of names) for (const b of [].concat(h.B[n])) if (b) b.traverse((c) => keep.add(c)); for (const q of h.meshes) { const M = [].concat(q.material); if (!q.isSkinnedMesh || !M.some((m) => /Body.*SKIN/i.test(m.name))) continue; const g = q.geometry, ix = g.index.array, I = g.attributes.skinIndex, W = g.attributes.skinWeight, ok = q.skeleton.bones.map((b) => keep.has(b)), on = (i) => { let a = 0; for (let j = 0; j < 4; j++) if (ok[I.getComponent(i, j)]) a += W.getComponent(i, j); return a > 0.35; };
    const gs = g.groups.length ? g.groups : [{ start: 0, count: ix.length, materialIndex: 0 }]; for (const gr of gs) { const m = M[gr.materialIndex] || M[0]; if (!/Body.*SKIN/i.test(m.name)) continue; for (let i = gr.start; i < gr.start + gr.count; i += 3) if (!on(ix[i]) || !on(ix[i + 1]) || !on(ix[i + 2])) ix[i + 1] = ix[i + 2] = ix[i]; } g.index.needsUpdate = true; }
}
