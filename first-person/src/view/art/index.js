// The two finished looks. Characters and textures are real assets (see assets/CREDITS.md) and load on demand; until they are there the view keeps showing what it had.
import { THREE, V, makeTable, makeBall, makeRacket } from './kit.js';
import { loadHuman, trimSkin } from './human.js';
import { gym, contact } from './places.js';
import { arena } from './arena.js';
import { hall } from './hall.js';
import { Film } from './film.js';
import { strokeGoal } from './stroke.js';

export const ARTS = {
  real: { name: '真实', place: arena, env: 'dark', ball: 0.30, spin: { top: 0xff8a3c, back: 0x49b6ff, flat: 0xf4f1e6 },
    film: { exposure: 1.06, curve: 0, bloom: [0.22, 0.6, 1.3], focus: 9.6, range: 7, blur: 6, vignette: 0.36, sat: 0.97, contrast: 1.05, lift: [0.004, 0.006, 0.014], gain: [1.01, 1.0, 0.985], grain: 0.022 } },
  final: { name: '奥运场馆', kind: 'real', body: 'looper', place: hall, env: 'hall', ball: 0.40, spin: { top: 0xff8a3c, back: 0x2f8fe0, flat: 0xffffff },
    film: { exposure: 1.0, curve: 0, bloom: [0.16, 0.5, 1.6], focus: 14, range: 16, blur: 2.5, vignette: 0.16, sat: 1.04, contrast: 1.03, lift: [0.006, 0.009, 0.012], gain: [1.0, 1.0, 1.0], grain: 0.014 } },
  anime: { name: '日漫', place: gym, table: { top: 0x0c3c84, edge: 0x1b1e24, frame: 0x2b323c, accent: 0xd8dde4, brand: '', glare: 0.22 }, env: 'day', ball: 0.45, spin: { top: 0xff7a2a, back: 0x18b4ff, flat: 0xffffff },
    film: { exposure: 0.90, curve: 1, bloom: [0.22, 0.8, 0.95], focus: 7.4, range: 7, blur: 7, vignette: 0.16, sat: 1.16, contrast: 1.12, lift: [0.012, 0.020, 0.045], gain: [1.0, 1.0, 1.0], grain: 0.008 } },
};
export const ART_CAMERA = { fov: 34, look: 1.16 };
const TINT = { chopper: [/Tops.*CLOTH/i, 0x3fae86, 0x1f6b62], looper: [/Tops.*CLOTH/i, 0xf4584f, 0xb02a48] };                    // club colours for the plain white tops
const COVERED = { looper: ['handL', 'handR', 'thumbL', 'thumbR', 'indexL', 'indexR', 'middleL', 'middleR', 'ringL', 'ringR', 'littleL', 'littleR', 'faL', 'faR', 'neck', 'head'], chopper: ['uaL', 'uaR', 'faL', 'faR', 'handL', 'handR', 'thumbL', 'thumbR', 'indexL', 'indexR', 'middleL', 'middleR', 'ringL', 'ringR', 'littleL', 'littleR', 'neck', 'head', 'ulL', 'ulR', 'llL', 'llR', 'footL', 'footR'] };

function environment(kind, renderer) {                                 // what glossy things reflect
  const e = new THREE.Scene(), put = (c, w, h, at) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); e.add(m); }, C = (r, g, b) => new THREE.Color(r, g, b);
  if (kind === 'hall') { e.background = C(0.16, 0.22, 0.23); for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) put(C(9, 8.9, 8.6), 0.8, 0.5, [x * 2.4, 6.4, z * 2.6]); for (const [x, z] of [[0, -9], [-8, 0], [8, 0], [0, 9]]) put(C(0.10, 0.42, 0.48), 18, 2.4, [x, 0.6, z]); put(C(0.22, 0.22, 0.22), 30, 30, [0, -3, 0]); } else if (kind === 'dark') { e.background = C(0.012, 0.016, 0.03); for (const x of [-2.2, 2.2]) for (const z of [-1.2, 3]) put(C(16, 15.4, 14.6), 2.4, 0.5, [x, 5.6, z]); put(C(3.2, 4.2, 6), 7, 0.4, [0, 5, -8.5]); put(C(0.10, 0.42, 1.7), 15, 0.7, [0, 0.0, -7.4]); for (const x of [-5.6, 5.6]) put(C(0.10, 0.42, 1.7), 9, 0.7, [x, 0, -2]); put(C(0.10, 0.02, 0.025), 30, 30, [0, -3, 0]); } else { e.background = C(0.75, 0.80, 0.85); put(C(3.4, 4.0, 4.8), 18, 6, [0, 4, -8]); put(C(0.62, 0.42, 0.26), 30, 30, [0, -3, 0]); put(C(1.2, 1.2, 1.15), 20, 20, [0, 9, 0]); }
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(e, 0.02); p.dispose(); e.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); return rt;
}
async function human(name, key, base, prog) {
  const h = await loadHuman(name, key, base, prog); if (name === 'anime') { if (COVERED[key]) trimSkin(h, COVERED[key]); const T = TINT[key]; for (const q of h.meshes) for (const m of [].concat(q.material)) { if (T && T[0].test(m.name) && m.uniforms && m.uniforms.litFactor) { m.uniforms.litFactor.value.set(T[1]); m.uniforms.shadeColorFactor.value.set(T[2]); } if (m.uniforms && m.uniforms.giEqualizationFactor) m.uniforms.giEqualizationFactor.value = 0.9; } }
  else for (const q of h.meshes) for (const m of [].concat(q.material)) { m.envMapIntensity = 0.55; if (m.normalScale) m.normalScale.set(0.9, 0.9); }
  return h;
}
/** First person: only arms and legs are drawn; head, neck and trunk would stand in the way of the eyes. */
function onlyLimbs(h) {
  const limbs = new Set(['uaL', 'uaR', 'ulL', 'ulR'].map((k) => h.B[k])); for (const m of h.meshes) { if (!m.isSkinnedMesh || !m.geometry.index) continue; const top = new Set(); m.skeleton.bones.forEach((b, i) => { let q = b; while (q && !limbs.has(q)) q = q.parent; if (!q) top.add(i); }); const G = m.geometry, I = G.index, si = G.attributes.skinIndex, sw = G.attributes.skinWeight, hit = (v) => { let w = 0; for (let k = 0; k < 4; k++) if (top.has(si.getComponent(v, k))) w += sw.getComponent(v, k); return w > 0.5; }, out = [], groups = G.groups.length ? G.groups.slice() : null, keep = (a, n) => { const s = out.length; for (let i = a; i < a + n; i += 3) if (!hit(I.getX(i)) && !hit(I.getX(i + 1)) && !hit(I.getX(i + 2))) out.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); return [s, out.length - s]; }; if (groups) { G.clearGroups(); for (const g of groups) { const [s, n] = keep(g.start, g.count); G.addGroup(s, n, g.materialIndex); } } else keep(0, I.count); G.setIndex(out); }
}
export async function createArt(name, renderer, styleKey, prog) {
  const A = ARTS[name], base = new URL('../../../../assets/', import.meta.url).href, kind = A.kind || name, [opp0, me] = await Promise.all([human(kind, styleKey, base, prog), A.body ? human(kind, A.body, base, prog) : null]);
  const scene = new THREE.Scene(), env = environment(A.env, renderer); scene.environment = env.texture; const place = await A.place(scene, base); if (!place.table) scene.add(makeTable(A.table)); const under = contact(2.6, 3.9, kind === 'real' ? 0 : 0.38), foot = contact(1.15, 0.8, kind === 'real' ? 0.6 : 0.42); scene.add(under, foot);
  const ball = makeBall(A.ball), rackets = place.racket ? [place.racket(), place.racket()] : [makeRacket(), makeRacket()], film = new Film(renderer, A.film); let opp = opp0, key = styleKey, dead = false; scene.add(opp.root); if (me) { me.root.visible = false; onlyLimbs(me); scene.add(me.root); }
  const prox = {};
  return {
    A, scene, ball, rackets, film, spin: A.spin, cheer: place.cheer,
    async setOpponent(k) { if (k === key) return; key = k; const h = await human(kind, k, base, prog); if (dead || key !== k) return; scene.remove(opp.root); for (const o of opp.meshes) { o.geometry.dispose(); for (const m of [].concat(o.material)) { for (const t of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u && u.value)]) if (t && t.isTexture) t.dispose(); m.dispose(); } } opp = h; scene.add(opp.root); },
    event(e) { if (e.type === 'point') { opp.feel(e.winner === 1 ? 'happy' : 'sad', 1.8); place.cheer(Math.min(1, 0.45 + e.rally * 0.07)); } },
    update(sim, dt) {
      const o = sim.P[1]; opp.pose(o, o.hand === 'L' ? 'L' : 'R', strokeGoal(sim, 1), rackets[1], sim.ball && sim.ball.p, dt, 1); foot.position.x = o.x; foot.position.z = o.z - 0.12;
      place.update(sim, dt);
    },
    get figure() { return opp; }, me,
    /** The player's own body, seen from inside. The racket is turned exactly as the phone is (q), hand, forearm and elbow follow it the way an arm can. blade: middle of the blade where the game has it, near: 0 .. 1 how much the ball decides about the place (else the arm hangs where this turn of the hand puts it) */
    own(sim, blade, q, dt, show, near, grip) {
      if (!me) return null; const p = sim.P[0], hand = p.hand === 'L' ? 'L' : 'R', r = sim.right(0), serving = sim.phase === 'serve' && sim.server === 0 && sim.ball, want = serving ? 0.62 : 0.42; prox.back = (prox.back ?? want) + (want - (prox.back ?? want)) * (1 - Math.exp(-dt * 3)); me.root.visible = show; if (!show) { prox.w = null; return null; }
      if ((me.gripName || 'shake') !== grip) { me.gripName = grip; me.warm = null; } prox.x = p.x; prox.z = p.z + prox.back; prox.vx = p.vx; prox.vz = p.vz; const g0 = me.grip(hand), D = q.clone().multiply(g0.inv), f = me.H[hand].f.clone().applyQuaternion(D), fwd = V(-r * 0.22, 0.02, -1).normalize(), F = f.clone().multiplyScalar(0.8).addScaledVector(fwd, 0.55); if (F.lengthSq() < 0.05) F.copy(fwd); F.normalize();
      const w = V(p.x + r * 0.30, 1.19, prox.z - 0.37).addScaledVector(F, me.m.fa); w.x = p.x + r * Math.max(-0.12, Math.min(0.62, (w.x - p.x) * r)); w.y = Math.max(1.04, Math.min(1.36, w.y)); w.z = Math.max(prox.z - 0.70, Math.min(prox.z - 0.46, w.z)); prox.w = prox.w ? prox.w.lerp(w, 1 - Math.exp(-dt * 20)) : w; prox.n = (prox.n ?? near) + (near - (prox.n ?? near)) * (1 - Math.exp(-dt * 22));
      const C = prox.w.clone().add(g0.c.clone().applyQuaternion(D)).lerp(V(...blade), prox.n), gx = (C.x - prox.x) * r, gz = prox.z - C.z, bh = Math.max(0, Math.min(1, (0.15 - gx) / 0.4)), t = sim.tossClock ?? -1;
      const sx = prox.sx || 0, sz = prox.sz || 0; prox.x += sx; prox.z += sz; me.pose(prox, hand, { C, rq: q, p: [gx, C.y, gz], yaw: 0, pit: 0, turn: Math.max(-0.35, Math.min(0.6, (gx - 0.30) * 1.1 - (gz - 0.5) * 0.6)), elbow: 0.30 + 0.45 * bh, back: 0, key: 'own', palm: serving && t < 0.1 ? [sim.ball.p[0], sim.ball.p[1] - 0.045, sim.ball.p[2]] : null }, rackets[0], sim.ball && sim.ball.p, dt, -1);
      // the shoulder goes where this forearm needs it (the eyes do not): the elbow keeps its shape on wide balls
      { const G = me.G, e = G.wrist.clone().addScaledVector(me.fd, -me.m.fa).sub(G.el), k = 1 - Math.exp(-dt * 14), lim = (v, a, b) => Math.max(a, Math.min(b, v)); prox.sx = lim(sx + (e.x * 0.7 - sx * 0.3) * k, -0.20, 0.20); prox.sz = lim(sz + (e.z * 0.7 - sz * 0.3) * k, 0, 0.18); }
      const h = me.at(me.B.head); return [h.x - sx, h.y, h.z - sz];
    },
    dispose() { dead = true; env.dispose(); film.dispose(); if (place.mirror) place.mirror.dispose(); },
  };
}
