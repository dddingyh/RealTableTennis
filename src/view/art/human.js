// Drives a real skinned character (Rocketbox athlete or VRM anime figure) from the simulation: stance, footwork, body turn, racket arm, a hand that really grips.
// Works on world-space rotations relative to the rest pose, so the two very different skeletons share one motion system.
import * as THREE from '../../../vendor/three/three.module.min.js';
import { GLTFLoader, VRMLoaderPlugin, VRMUtils } from '../../../vendor/three/extras.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), cl = (v, a, b) => Math.max(a, Math.min(b, v)), UP = V(0, 1, 0);
const fromTo = (a, b) => Q().setFromUnitVectors(a, b), eul = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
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
  fingers(s, curl, thumb = [0.35, 0.3, 0.4]) { const h = this.H[s]; F.forEach((f, i) => { const c = curl[i - 1]; this.B[f + s].forEach((b, j) => { if (!b) return; if (!this.L) this.L = new Map(); if (!this.L.has(b)) this.L.set(b, b.quaternion.clone()); const ax = i ? h.axis : h.axis.clone().multiplyScalar(0.55).addScaledVector(h.f, s === 'R' ? 0.85 : -0.85).normalize(), a = i ? c * [1, 1.15, 0.8][j] : thumb[j], loc = ax.clone().applyQuaternion(this.R.get(b).clone().invert()); b.quaternion.copy(this.L.get(b)).multiply(Q().setFromAxisAngle(loc, a)); }); }); }
  feel(m, t = 1.7) { this.mood = m; this.moodT = t; }

  /** Hand frame for a racket {q, p}: palm on the red side, blade continuing the thumb / index side. Returns {q: hand rotation from rest, wrist}. */
  grip(s, rq, rp) {
    const x = V(1, 0, 0).applyQuaternion(rq), y = V(0, 1, 0).applyQuaternion(rq), z = V(0, 0, 1).applyQuaternion(rq), a = 0.80, sg = s === 'R' ? 1 : -1, h = this.H[s];
    const f = x.clone().multiplyScalar(-Math.cos(a) * sg).addScaledVector(y, Math.sin(a)), q = frame(h.f, h.p, f, z), g = rp.clone().addScaledVector(y, 0.03), wrist = g.addScaledVector(f, -this.m.hand * 0.66).addScaledVector(z, -0.026); return { q, wrist, f, z };
  }
  /** One frame. p: sim player, s: 'R' | 'L' racket hand, racket: {q, p (hand end of the handle)}, ball: [x,y,z] | null, face: +1 looks to +z, -1 to -z */
  pose(p, s, racket, ball, dt, face = 1) {
    const B = this.B, m = this.m, S = this.s, o = s === 'R' ? 'L' : 'R', k = (r) => this.first ? 1 : 1 - Math.exp(-dt * r); this.t += dt; const Y = eul(0, face > 0 ? 0 : Math.PI, 0), v = Math.hypot(p.vx, p.vz), idle = 1 - cl(v, 0, 1), bob = Math.sin(this.t * 4.6) * 0.012 * idle;
    const G = this.grip(s, racket.q, racket.p), rel = G.wrist.clone().sub(V(p.x, 0, p.z)).applyQuaternion(Y.clone().invert()), sg = s === 'R' ? -1 : 1;                     // local frame: +z = forward, right hand at -x
    // the shoulders turn with the racket: back on the forehand side in the backswing, through at contact, across for the backhand
    const a0 = Math.atan2(sg * 0.34, 0.5), a1 = Math.atan2(rel.x, rel.z + 0.12); let tw = a1 - a0; if (tw > Math.PI) tw -= 2 * Math.PI; if (tw < -Math.PI) tw += 2 * Math.PI; tw = cl(tw * 0.62, -0.95, 0.95); S.tw += (tw - S.tw) * k(16); const reachX = cl(rel.x - sg * 0.3, -0.35, 0.35); S.x += (reachX * 0.22 - S.x) * k(9);
    const low = cl(1.05 - G.wrist.y, 0, 0.5), crouch = m.hip * (0.885 - 0.10 * low) + bob, roll = -S.x * 0.55, lean = 0.20 + 0.12 * cl(rel.z - 0.45, 0, 0.6) + 0.10 * low, rot = (yaw, pit, rl) => Y.clone().multiply(eul(pit, yaw, rl));
    const hip = V(S.x, crouch, -0.13).applyQuaternion(Y).add(V(p.x, 0, p.z)); B.hips.parent.updateWorldMatrix(true, false); B.hips.position.copy(B.hips.parent.worldToLocal(hip.clone())); this.put(B.hips, rot(S.tw * 0.38, lean * 0.55, roll * 0.4)); this.put(B.spine, rot(S.tw * 0.55, lean * 0.95, roll * 0.8)); if (B.mid) this.put(B.mid, rot(S.tw * 0.8, lean * 1.25, roll)); this.put(B.chest, rot(S.tw, lean * 1.45, roll));
    { const w = G.wrist.clone().sub(this.at(B['ua' + s])), over = w.length() - (m.ua + m.fa) * 0.965; if (over > 0) { hip.add(w.normalize().multiplyScalar(Math.min(0.30, over))); B.hips.position.copy(B.hips.parent.worldToLocal(hip.clone())); B.hips.updateMatrixWorld(true); } }          // far ball: the whole body leans after it
    const nk = this.at(B.head), l = ball ? V(...ball).sub(nk).applyQuaternion(Y.clone().invert()) : V(0, -0.25, 1), hy = cl(Math.atan2(l.x, Math.max(0.3, l.z)), -0.75, 0.75), hp = cl(-Math.atan2(l.y, Math.hypot(l.x, l.z)), -0.3, 0.55); S.hy += (hy * 0.8 - S.hy) * k(9); S.hp += (hp * 0.75 - S.hp) * k(9); this.put(B.neck, rot((S.tw + S.hy) * 0.5, lean * 0.7 + S.hp * 0.3, roll * 0.5)); this.put(B.head, rot(S.hy, S.hp, roll * 0.2));
    this.arm(s, G, V(0, -0.55, -0.35).applyQuaternion(Y).addScaledVector(G.f, -0.9), true, dt); this.fingers(s, [0.5, 1.1, 1.16, 1.2], [0.3, 0.35, 0.3]);
    // free arm: bent in front of the body, balancing the turn
    const c = this.D.get(B.chest), sh = this.at(B['ua' + o]), fw = sh.clone().add(V(-sg * (0.10 + S.tw * sg * 0.10), -0.27 + bob * 2 - 0.05 * Math.abs(S.tw), 0.30 - 0.10 * S.tw * sg).applyQuaternion(Y)); void c; const ff = V(sg * 0.35, 0.12, 0.93).normalize().applyQuaternion(Y), pp = V(sg * 0.72, -0.62, -0.2).normalize().applyQuaternion(Y); this.arm(o, { wrist: fw, q: frame(this.H[o].f, this.H[o].p, ff, pp), f: ff }, V(-sg * 0.75, -0.7, -0.35).applyQuaternion(Y), false, dt); this.fingers(o, [0.28, 0.38, 0.46, 0.52], [0.1, 0.15, 0.2]);
    // feet: wide stance, racket-side foot slightly back; planted until the body has moved off, then a quick low step
    const W = m.hip * 0.30; for (const i of [0, 1]) { const q = i ? 'R' : 'L', sx = q === 'R' ? -1 : 1, back = q === s ? 0.13 : -0.03, want = V(sx * W, 0, -0.10 - back).applyQuaternion(Y).add(V(p.x + p.vx * 0.10, 0, p.z + p.vz * 0.10)), ft = this.feet[i] ||= { p: want.clone(), a: null, u: 1 }, ot = this.feet[1 - i]; if (ft.p.distanceTo(want) > 0.8) { ft.p.copy(want); ft.u = 1; } if (ft.u >= 1 && ft.p.distanceTo(want) > 0.11 && (!ot || ot.u >= 0.55)) { ft.a = ft.p.clone(); ft.u = 0; } if (ft.u < 1) { ft.u = Math.min(1, ft.u + dt * (5 + v * 2)); const e = ft.u * ft.u * (3 - 2 * ft.u); ft.p.lerpVectors(ft.a, want, e); ft.p.y = Math.sin(ft.u * Math.PI) * 0.045; }
      const hj = this.at(B['ul' + q]), an = ft.p.clone().add(V(0, m.ankle, 0)), yaw = sx * 0.30, kd = V(sx * 0.42, 0.05, 1).applyQuaternion(Y), kn = this.joint(hj, an, m.ul, m.ll, kd), u = kn.clone().sub(hj).normalize(), w = an.clone().sub(kn).normalize(), bend = kd.clone().negate(), d1 = frame(this.dir(B['ul' + q], B['ll' + q]), V(0, 0, -1), u, bend); this.put(B['ul' + q], d1); this.put(B['ll' + q], fromTo(this.dir(B['ll' + q], B['foot' + q]).applyQuaternion(d1), w).multiply(d1)); this.put(B['foot' + q], rot(yaw, ft.u < 1 ? Math.sin(ft.u * Math.PI) * 0.4 : 0, 0)); }
    this.moodT -= dt; this.blink -= dt; if (this.blink < -0.13) this.blink = 1.6 + Math.random() * 2.8; if (this.vrm) { const E = this.vrm.expressionManager, md = this.moodT > 0 ? this.mood : 'focus', set = (n, x) => { if (E && E.getExpression(n)) { const c0 = E.getValue(n) || 0; E.setValue(n, c0 + (x - c0) * k(12)); } }; set('happy', md === 'happy' ? 0.85 : 0); set('sad', md === 'sad' ? 0.7 : 0); set('angry', md === 'focus' ? 0.18 : 0); if (E) E.setValue('blink', md === 'happy' ? 0 : this.blink < 0 ? 1 : 0); this.vrm.update(Math.min(dt, 0.033)); }
    this.first = false;
  }
  arm(s, G, pole, holds, dt) {
    const B = this.B, m = this.m, chest = this.D.get(B.chest), reach = G.wrist.clone().sub(this.at(B['ua' + s])), far = cl(reach.length() / (m.ua + m.fa) - 0.7, 0, 0.35), rd = this.dir(B['clav' + s], B['ua' + s]).applyQuaternion(chest); this.put(B['clav' + s], Q().slerp(fromTo(rd, reach.clone().normalize()), 0.10 + far * 0.55).multiply(chest));
    const sh = this.at(B['ua' + s]), e = this.joint(sh, G.wrist, m.ua, m.fa, pole), u = e.clone().sub(sh).normalize(); let w = G.wrist.clone().sub(e).normalize(); const bend = w.clone().addScaledVector(u, -w.dot(u)); if (bend.lengthSq() < 1e-4) bend.copy(pole).negate(); const r0 = this.dir(B['ua' + s], B['fa' + s]), pc = this.D.get(B['clav' + s]), low = fromTo(r0.clone().applyQuaternion(pc), u).multiply(pc), d1 = low.slerp(frame(r0, V(0, 0, 1), u, bend.normalize()), 0.5); this.put(B['ua' + s], d1);          // share the roll between shoulder and elbow: no wrung sleeves
    const d2 = fromTo(this.dir(B['fa' + s], B['hand' + s]).applyQuaternion(d1), w).multiply(d1), rel = d2.clone().invert().multiply(G.q), ax = this.dir(B['fa' + s], B['hand' + s]), pr = ax.dot(V(rel.x, rel.y, rel.z)), tw = Q().set(ax.x * pr, ax.y * pr, ax.z * pr, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w); this.put(B['fa' + s], d2.clone().multiply(Q().slerp(tw, 0.55))); this.put(B['hand' + s], G.q); void holds; void dt;
  }
}
/** Remove body skin that is completely covered by clothing, so that it can never poke through: keeps what hangs on the given bones. */
export function trimSkin(h, names) {
  const keep = new Set(); for (const n of names) for (const b of [].concat(h.B[n])) if (b) b.traverse((c) => keep.add(c)); for (const q of h.meshes) { const M = [].concat(q.material); if (!q.isSkinnedMesh || !M.some((m) => /Body.*SKIN/i.test(m.name))) continue; const g = q.geometry, ix = g.index.array, I = g.attributes.skinIndex, W = g.attributes.skinWeight, ok = q.skeleton.bones.map((b) => keep.has(b)), on = (i) => { let a = 0; for (let j = 0; j < 4; j++) if (ok[I.getComponent(i, j)]) a += W.getComponent(i, j); return a > 0.35; };
    const gs = g.groups.length ? g.groups : [{ start: 0, count: ix.length, materialIndex: 0 }]; for (const gr of gs) { const m = M[gr.materialIndex] || M[0]; if (!/Body.*SKIN/i.test(m.name)) continue; for (let i = gr.start; i < gr.start + gr.count; i += 3) if (!on(ix[i]) || !on(ix[i + 1]) || !on(ix[i + 2])) ix[i + 1] = ix[i + 2] = ix[i]; } g.index.needsUpdate = true; }
}
