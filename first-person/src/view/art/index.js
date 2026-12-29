// The two finished looks. Characters and textures are real assets (see assets/CREDITS.md) and load on demand; until they are there the view keeps showing what it had.
import { THREE, V, makeTable, makeBall, makeRacket } from './kit.js';
import { loadHuman, trimSkin } from './human.js';
import { gym, contact } from './places.js';
import { arena } from './arena.js';
import { hall } from './hall.js';
import { Film } from './film.js';
import { strokeGoal } from './stroke.js';
import { Motion } from './motion.js';

export const ARTS = {
  real: { name: '真实', opp: 'pro', place: arena, env: 'dark', ball: 0.30, spin: { top: 0xff8a3c, back: 0x49b6ff, flat: 0xf4f1e6 },
    film: { exposure: 1.06, curve: 0, bloom: [0.22, 0.6, 1.3], focus: 9.6, range: 7, blur: 6, vignette: 0.36, sat: 0.97, contrast: 1.05, lift: [0.004, 0.006, 0.014], gain: [1.01, 1.0, 0.985], grain: 0.022 } },
  semi: { name: '半决赛', kind: 'real', body: 'looper', place: (s, b) => hall(s, b, 'semi'), opp: 'pro', env: 'spot', ball: 0.42, spin: { top: 0xff8a3c, back: 0x2f8fe0, flat: 0xffffff },
    film: { exposure: 1.0, curve: 0, bloom: [0.16, 0.5, 1.6], focus: 14, range: 16, blur: 4, vignette: 0.24, sat: 1.0, contrast: 1.03, lift: [0.006, 0.007, 0.007], gain: [1.0, 1.0, 1.0], grain: 0.014 } },
  final: { name: '小组赛', kind: 'real', body: 'looper', place: (s, b) => hall(s, b, 'group'), opp: 'pro', env: 'hall', ball: 0.40, spin: { top: 0xff8a3c, back: 0x2f8fe0, flat: 0xffffff },
    film: { exposure: 1.0, curve: 0, bloom: [0.16, 0.5, 1.6], focus: 14, range: 16, blur: 2.5, vignette: 0.16, sat: 1.04, contrast: 1.03, lift: [0.006, 0.009, 0.012], gain: [1.0, 1.0, 1.0], grain: 0.014 } },
  anime: { name: '日漫', place: gym, table: { top: 0x0c3c84, edge: 0x1b1e24, frame: 0x2b323c, accent: 0xd8dde4, brand: '', glare: 0.22 }, env: 'day', ball: 0.45, spin: { top: 0xff7a2a, back: 0x18b4ff, flat: 0xffffff },
    film: { exposure: 0.90, curve: 1, bloom: [0.22, 0.8, 0.95], focus: 7.4, range: 7, blur: 7, vignette: 0.16, sat: 1.16, contrast: 1.12, lift: [0.012, 0.020, 0.045], gain: [1.0, 1.0, 1.0], grain: 0.008 } },
};
export const ART_CAMERA = { fov: 34, look: 1.16 };
const TINT = { chopper: [/Tops.*CLOTH/i, 0x3fae86, 0x1f6b62], looper: [/Tops.*CLOTH/i, 0xf4584f, 0xb02a48] };                    // club colours for the plain white tops
const COVERED = { looper: ['handL', 'handR', 'thumbL', 'thumbR', 'indexL', 'indexR', 'middleL', 'middleR', 'ringL', 'ringR', 'littleL', 'littleR', 'faL', 'faR', 'neck', 'head'], chopper: ['uaL', 'uaR', 'faL', 'faR', 'handL', 'handR', 'thumbL', 'thumbR', 'indexL', 'indexR', 'middleL', 'middleR', 'ringL', 'ringR', 'littleL', 'littleR', 'neck', 'head', 'ulL', 'ulR', 'llL', 'llR', 'footL', 'footR'] };

function environment(kind, renderer) {                                 // what glossy things reflect
  const e = new THREE.Scene(), put = (c, w, h, at) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); e.add(m); }, C = (r, g, b) => new THREE.Color(r, g, b);
  if (kind === 'spot') { e.background = C(0.015, 0.02, 0.028); for (let x = -1; x <= 1; x++) for (let z = -3; z <= 3; z++) put(C(12, 11.8, 11.4), 0.6, 0.4, [x * 3.0, 6.6, z * 2.6]); for (const [x, z] of [[0, -9], [-8, 0], [8, 0], [0, 9]]) put(C(0.10, 0.30, 0.42), 18, 1.6, [x, 0.6, z]); put(C(0.03, 0.03, 0.035), 30, 30, [0, -3, 0]); } else if (kind === 'hall') { e.background = C(0.16, 0.22, 0.23); for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) put(C(9, 8.9, 8.6), 0.8, 0.5, [x * 2.4, 6.4, z * 2.6]); for (const [x, z] of [[0, -9], [-8, 0], [8, 0], [0, 9]]) put(C(0.10, 0.42, 0.48), 18, 2.4, [x, 0.6, z]); put(C(0.22, 0.22, 0.22), 30, 30, [0, -3, 0]); } else if (kind === 'dark') { e.background = C(0.012, 0.016, 0.03); for (const x of [-2.2, 2.2]) for (const z of [-1.2, 3]) put(C(16, 15.4, 14.6), 2.4, 0.5, [x, 5.6, z]); put(C(3.2, 4.2, 6), 7, 0.4, [0, 5, -8.5]); put(C(0.10, 0.42, 1.7), 15, 0.7, [0, 0.0, -7.4]); for (const x of [-5.6, 5.6]) put(C(0.10, 0.42, 1.7), 9, 0.7, [x, 0, -2]); put(C(0.10, 0.02, 0.025), 30, 30, [0, -3, 0]); } else { e.background = C(0.75, 0.80, 0.85); put(C(3.4, 4.0, 4.8), 18, 6, [0, 4, -8]); put(C(0.62, 0.42, 0.26), 30, 30, [0, -3, 0]); put(C(1.2, 1.2, 1.15), 20, 20, [0, 9, 0]); }
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(e, 0.02); p.dispose(); e.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); return rt;
}
async function human(name, key, base, prog) {
  const h = await loadHuman(name, key, base, prog); if (name === 'anime') { if (COVERED[key]) trimSkin(h, COVERED[key]); const T = TINT[key]; for (const q of h.meshes) for (const m of [].concat(q.material)) { if (T && T[0].test(m.name) && m.uniforms && m.uniforms.litFactor) { m.uniforms.litFactor.value.set(T[1]); m.uniforms.shadeColorFactor.value.set(T[2]); } if (m.uniforms && m.uniforms.giEqualizationFactor) m.uniforms.giEqualizationFactor.value = 0.9; } }
  else if (h.pro) for (const q of h.meshes) for (const m of [].concat(q.material)) { const cloth = /shirt|shorts/.test(m.name), hair = /hair|brow|lash/.test(m.name); m.envMapIntensity = cloth ? 0.45 : hair ? 0.35 : 0.62; if (cloth || hair) m.side = THREE.DoubleSide; if (hair) { m.transparent = !/hair/.test(m.name); m.alphaTest = /hair/.test(m.name) ? 0.42 : 0.12; m.depthWrite = /hair/.test(m.name); m.roughness = 0.62; } if (/body/.test(m.name)) { m.roughness = 0.5; m.emissive = new THREE.Color(0x5a2014); m.emissiveMap = m.map; m.emissiveIntensity = 0.14; } if (m.map) m.map.anisotropy = 8; }
  else for (const q of h.meshes) for (const m of [].concat(q.material)) { m.envMapIntensity = 0.55; if (m.normalScale) m.normalScale.set(0.9, 0.9); }
  return h;
}
/** First person: of the own body only the arms are drawn - the skin of hand and arm as it is, and a plain round sleeve instead of the shirt, closed at the shoulder, so that nothing torn ever comes into sight. */
function onlyArms(h, colour = 0x8c1420) {
  const v = new THREE.Vector3(), ax = {}; for (const s of ['L', 'R']) ax[s] = { b: h.B['ua' + s], o: h.P.get(h.B['ua' + s]), d: h.dir(h.B['ua' + s], h.B['fa' + s]) };
  for (const m of h.meshes) {                                         // skin starts where the short sleeve of this shirt ends, at four fifths of the upper arm
    if (!m.isSkinnedMesh || !m.geometry.index) { m.visible = false; continue; } const G = m.geometry, I = G.index, P = G.attributes.position, si = G.attributes.skinIndex, sw = G.attributes.skinWeight, side = m.skeleton.bones.map((b) => { for (const s of ['L', 'R']) for (let q = b; q; q = q.parent) if (q === ax[s].b) return s; return null; }), on = new Uint8Array(P.count);
    for (let i = 0; i < P.count; i++) { let s = null, w = 0; for (let k = 0; k < 4; k++) if (side[si.getComponent(i, k)]) { s = side[si.getComponent(i, k)]; w += sw.getComponent(i, k); } if (w < 0.9) continue; const a = ax[s], q = m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).clone().sub(a.o), t = q.dot(a.d) / h.m.ua; if (t < 0.795) continue; on[i] = 1; if (t < 0.92) (a.ring ||= []).push(q.addScaledVector(a.d, -q.dot(a.d))); }
    const out = [], gs = G.groups.length ? G.groups.slice() : null, take = (a, n) => { const s = out.length; for (let i = a; i < a + n; i += 3) if (on[I.getX(i)] && on[I.getX(i + 1)] && on[I.getX(i + 2)]) out.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); return [s, out.length - s]; }; if (gs) { G.clearGroups(); for (const g of gs) G.addGroup(...take(g.start, g.count), g.materialIndex); } else take(0, I.count); G.setIndex(out);
  }
  for (const s of ['L', 'R']) {                                      // the sleeve: round shoulder, a little wider at the hem, a white seam
    const H = h.m.ua * 0.90, R = 0.056, mid = new THREE.Vector3(); for (const q of ax[s].ring || []) mid.addScaledVector(q, 1 / ax[s].ring.length); const pts = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; pts.push([R * Math.sin(a), -R * Math.cos(a)]); } pts.push([R * 1.0, H * 0.45], [R * 1.04, H - 0.012]); const hemP = [[R * 1.04, H - 0.012], [R * 1.05, H], [R * 0.98, H], [R * 0.94, H - 0.03]], L = (a) => new THREE.LatheGeometry(a.map((q) => new THREE.Vector2(Math.max(1e-4, q[0]), q[1])), 28), g = new THREE.Group(), M = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 0.5 });
    for (const [q, c] of [[pts, colour], [hemP, 0xe9e6e2]]) { const o = new THREE.Mesh(L(q), M(c)); o.castShadow = true; o.receiveShadow = true; g.add(o); } g.position.copy(ax[s].o).add(mid); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax[s].d); h.root.add(g); h.root.updateMatrixWorld(true); ax[s].b.attach(g);
  }
}
export async function createArt(name, renderer, styleKey, prog) {
  const A = ARTS[name], base = new URL('../../../../assets/', import.meta.url).href, kind = A.kind || name, [opp0, me] = await Promise.all([human(A.opp || kind, styleKey, base, prog), A.body ? human(kind, A.body, base, prog) : null]);
  const scene = new THREE.Scene(), env = environment(A.env, renderer); scene.environment = env.texture; const place = await A.place(scene, base); if (!place.table) scene.add(makeTable(A.table)); const under = contact(2.6, 3.9, kind === 'real' ? 0 : 0.38), foot = contact(1.15, 0.8, kind === 'real' ? 0.6 : 0.42); scene.add(under, foot);
  const ball = makeBall(A.ball), rackets = place.racket ? [place.racket(), place.racket()] : [makeRacket(), makeRacket()], film = new Film(renderer, A.film); let opp = opp0, key = styleKey, dead = false; scene.add(opp.root); if (me) { me.root.visible = false; onlyArms(me); me.longArms(1.26); scene.add(me.root); }
  const prox = {};
  return {
    A, scene, ball, rackets, film, spin: A.spin, cheer: place.cheer,
    async setOpponent(k) { if (k === key) return; key = k; const h = await human(A.opp || kind, k, base, prog); if (dead || key !== k) return; scene.remove(opp.root); for (const o of opp.meshes) { o.geometry.dispose(); for (const m of [].concat(o.material)) { for (const t of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u && u.value)]) if (t && t.isTexture) t.dispose(); m.dispose(); } } opp = h; scene.add(opp.root); },
    event(e) { if (e.type === 'point') { opp.feel(e.winner === 1 ? 'happy' : 'sad', 1.8); place.cheer(Math.min(1, 0.45 + e.rally * 0.07)); } },
    update(sim, dt) {
      const o = sim.P[1]; const hd = o.hand === 'L' ? 'L' : 'R', bp = sim.ball && sim.ball.p; if (opp.pro) opp.act(o, hd, (opp.motion ||= new Motion()).update(sim, 1, dt), rackets[1], bp, dt, 1); else opp.pose(o, hd, strokeGoal(sim, 1), rackets[1], bp, dt, 1); foot.position.x = o.x; foot.position.z = o.z - 0.12;
      place.update(sim, dt);
    },
    get figure() { return opp; }, me,
    /** The player's own body, seen from inside. The racket is turned exactly as the phone is (q), hand, forearm and elbow follow it the way an arm can. blade: middle of the blade where the game has it, near: 0 .. 1 how much the ball decides about the place (else the arm hangs where this turn of the hand puts it) */
    own(sim, blade, q, dt, show, near, grip) {
      if (!me) return null; const p = sim.P[0], hand = p.hand === 'L' ? 'L' : 'R', r = sim.right(0), serving = sim.phase === 'serve' && sim.server === 0 && sim.ball, want = serving ? 0.34 : 0.32; prox.back = (prox.back ?? want) + (want - (prox.back ?? want)) * (1 - Math.exp(-dt * 3)); me.root.visible = show; if (!show) { prox.w = null; return null; }
      if ((me.gripName || 'shake') !== grip) { me.gripName = grip; me.own = null; } prox.x = p.x + (prox.ex || 0); prox.z = p.z + prox.back + (prox.ez || 0); prox.vx = p.vx; prox.vz = p.vz; const g0 = me.grip(hand), D = q.clone().multiply(g0.inv), f = me.H[hand].f.clone().applyQuaternion(D), fwd = V(-r * 0.22, 0.02, -1).normalize(), F = f.clone().multiplyScalar(0.8).addScaledVector(fwd, 0.55); if (F.lengthSq() < 0.05) F.copy(fwd); F.normalize();
      const bz = p.z + prox.back; const w = V(p.x + r * 0.30, 1.19, bz - 0.33).addScaledVector(F, me.m.fa); w.x = p.x + r * Math.max(-0.12, Math.min(0.62, (w.x - p.x) * r)); w.y = Math.max(1.04, Math.min(1.36, w.y)); w.z = Math.max(bz - 0.68, Math.min(bz - 0.42, w.z)); prox.w = prox.w ? prox.w.lerp(w, 1 - Math.exp(-dt * 20)) : w; prox.n = (prox.n ?? near) + (near - (prox.n ?? near)) * (1 - Math.exp(-dt * 22));
      const C = prox.w.clone().add(g0.c.clone().applyQuaternion(D)).lerp(V(...blade), prox.n), gx = (C.x - prox.x) * r, gz = prox.z - C.z, bh = Math.max(0, Math.min(1, (0.15 - gx) / 0.4)), t = sim.tossClock ?? -1;
      const aF = me.own && me.own.F ? me.own.F : F, az = Math.atan2(aF.x * r, Math.max(0.25, -aF.z)); prox.az = (prox.az ?? 0) + (az - (prox.az ?? 0)) * (1 - Math.exp(-dt * 7));          // the trunk turns to where the forearm points
      me.pose(prox, hand, { C, rq: q, dip: prox.dip = (prox.dip ?? 0) + (Math.max(0, Math.min(0.17, (1.12 - C.y) * 0.6)) * near - (prox.dip ?? 0)) * (1 - Math.exp(-dt * 8)), p: [gx, C.y, gz], yaw: 0, pit: 0, turn: Math.max(-0.25, Math.min(0.45, (prox.az - 0.1) * 0.5 + (gx - 0.30) * 0.2)), elbow: 0.30 + 0.45 * bh, back: 0, key: 'own', palm: serving && t < 0.1 ? [sim.ball.p[0], sim.ball.p[1] - 0.045, sim.ball.p[2]] : null }, rackets[0], sim.ball && sim.ball.p, dt, -1);
      const h = me.at(me.B.head); { const E = me.G.err, k = 1 - Math.exp(-dt * 9), lim = (v, a, b) => Math.max(a, Math.min(b, v)); prox.ex = lim((prox.ex || 0) + (E.x * 1.2 - (prox.ex || 0) * 0.10) * k, -0.36, 0.36); prox.ez = lim((prox.ez || 0) + (E.z * 1.2 - (prox.ez || 0) * 0.10) * k, -0.36, 0.12); }          // a step towards the ball or aside that gives the arm its room; the eyes go along, forwards only half of it
      return [h.x, h.y, h.z - (prox.ez || 0) * 0.5];
    },
    dispose() { dead = true; env.dispose(); film.dispose(); if (place.mirror) place.mirror.dispose(); },
  };
}
