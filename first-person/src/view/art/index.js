// The two finished looks. Characters and textures are real assets (see assets/CREDITS.md) and load on demand; until they are there the view keeps showing what it had.
import { THREE, V, makeTable, makeBall, makeRacket } from './kit.js';
import { loadHuman, trimSkin } from './human.js';
import { gym, contact } from './places.js';
import { arena, NIGHT } from './arena.js';
import { Film } from './film.js';
import { strokeGoal } from './stroke.js';

export const ARTS = {
  real: { name: '真实', place: arena, env: 'dark', ball: 0.30, spin: { top: 0xff8a3c, back: 0x49b6ff, flat: 0xf4f1e6 },
    film: { exposure: 1.06, curve: 0, bloom: [0.22, 0.6, 1.3], focus: 9.6, range: 7, blur: 6, vignette: 0.36, sat: 0.97, contrast: 1.05, lift: [0.004, 0.006, 0.014], gain: [1.01, 1.0, 0.985], grain: 0.022 } },
  final: { name: '决赛夜', kind: 'real', body: 'looper', place: (s, b) => arena(s, b, NIGHT), env: 'night', ball: 0.34, spin: { top: 0xff8a3c, back: 0x49b6ff, flat: 0xf4f1e6 },
    film: { exposure: 1.04, curve: 0, bloom: [0.30, 0.65, 1.15], focus: 11, range: 12, blur: 4, vignette: 0.42, sat: 1.05, contrast: 1.07, lift: [0.005, 0.004, 0.018], gain: [1.0, 0.995, 1.01], grain: 0.024 } },
  anime: { name: '日漫', place: gym, table: { top: 0x0c3c84, edge: 0x1b1e24, frame: 0x2b323c, accent: 0xd8dde4, brand: '', glare: 0.22 }, env: 'day', ball: 0.45, spin: { top: 0xff7a2a, back: 0x18b4ff, flat: 0xffffff },
    film: { exposure: 0.90, curve: 1, bloom: [0.22, 0.8, 0.95], focus: 7.4, range: 7, blur: 7, vignette: 0.16, sat: 1.16, contrast: 1.12, lift: [0.012, 0.020, 0.045], gain: [1.0, 1.0, 1.0], grain: 0.008 } },
};
export const ART_CAMERA = { fov: 34, look: 1.16 };
const TINT = { chopper: [/Tops.*CLOTH/i, 0x3fae86, 0x1f6b62], looper: [/Tops.*CLOTH/i, 0xf4584f, 0xb02a48] };                    // club colours for the plain white tops
const COVERED = { looper: ['handL', 'handR', 'thumbL', 'thumbR', 'indexL', 'indexR', 'middleL', 'middleR', 'ringL', 'ringR', 'littleL', 'littleR', 'faL', 'faR', 'neck', 'head'], chopper: ['uaL', 'uaR', 'faL', 'faR', 'handL', 'handR', 'thumbL', 'thumbR', 'indexL', 'indexR', 'middleL', 'middleR', 'ringL', 'ringR', 'littleL', 'littleR', 'neck', 'head', 'ulL', 'ulR', 'llL', 'llR', 'footL', 'footR'] };

function environment(kind, renderer) {                                 // what glossy things reflect
  const e = new THREE.Scene(), put = (c, w, h, at) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); e.add(m); }, C = (r, g, b) => new THREE.Color(r, g, b);
  if (kind === 'night') { e.background = C(0.012, 0.012, 0.03); for (const x of [-2.2, 0, 2.2]) for (const z of [-1.2, 3]) put(C(15, 14.8, 15.4), 1.8, 0.5, [x, 5.6, z]); [[0.9, 0.3, 3.2], [2.2, 0.35, 2.6], [3.4, 0.7, 1.6]].forEach((c, i) => put(C(...c), 5, 0.7, [(i - 1) * 5, 0.1, -7.4])); put(C(0.8, 0.3, 3.0), 9, 0.7, [-5.6, 0, -2]); put(C(0.1, 1.6, 2.6), 9, 0.7, [5.6, 0, -2]); put(C(0.015, 0.015, 0.03), 30, 30, [0, -3, 0]); } else if (kind === 'dark') { e.background = C(0.012, 0.016, 0.03); for (const x of [-2.2, 2.2]) for (const z of [-1.2, 3]) put(C(16, 15.4, 14.6), 2.4, 0.5, [x, 5.6, z]); put(C(3.2, 4.2, 6), 7, 0.4, [0, 5, -8.5]); put(C(0.10, 0.42, 1.7), 15, 0.7, [0, 0.0, -7.4]); for (const x of [-5.6, 5.6]) put(C(0.10, 0.42, 1.7), 9, 0.7, [x, 0, -2]); put(C(0.10, 0.02, 0.025), 30, 30, [0, -3, 0]); } else { e.background = C(0.75, 0.80, 0.85); put(C(3.4, 4.0, 4.8), 18, 6, [0, 4, -8]); put(C(0.62, 0.42, 0.26), 30, 30, [0, -3, 0]); put(C(1.2, 1.2, 1.15), 20, 20, [0, 9, 0]); }
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(e, 0.02); p.dispose(); e.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); return rt;
}
async function human(name, key, base, prog) {
  const h = await loadHuman(name, key, base, prog); if (name === 'anime') { if (COVERED[key]) trimSkin(h, COVERED[key]); const T = TINT[key]; for (const q of h.meshes) for (const m of [].concat(q.material)) { if (T && T[0].test(m.name) && m.uniforms && m.uniforms.litFactor) { m.uniforms.litFactor.value.set(T[1]); m.uniforms.shadeColorFactor.value.set(T[2]); } if (m.uniforms && m.uniforms.giEqualizationFactor) m.uniforms.giEqualizationFactor.value = 0.9; } }
  else for (const q of h.meshes) for (const m of [].concat(q.material)) { m.envMapIntensity = 0.55; if (m.normalScale) m.normalScale.set(0.9, 0.9); }
  return h;
}
export async function createArt(name, renderer, styleKey, prog) {
  const A = ARTS[name], base = new URL('../../../../assets/', import.meta.url).href, kind = A.kind || name, [opp0, me] = await Promise.all([human(kind, styleKey, base, prog), A.body ? human(kind, A.body, base, prog) : null]);
  const scene = new THREE.Scene(), env = environment(A.env, renderer); scene.environment = env.texture; const place = await A.place(scene, base); if (!place.table) scene.add(makeTable(A.table)); const under = contact(2.6, 3.9, kind === 'real' ? 0 : 0.38), foot = contact(1.15, 0.8, kind === 'real' ? 0.6 : 0.42); scene.add(under, foot);
  const ball = makeBall(A.ball), rackets = place.racket ? [place.racket(), place.racket()] : [makeRacket(), makeRacket()], film = new Film(renderer, A.film); let opp = opp0, key = styleKey, dead = false; scene.add(opp.root); if (me) { me.root.visible = false; me.tight = true; me.B.head.scale.setScalar(1e-4); scene.add(me.root); }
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
    /** The player's own body, seen from inside: the phone gives the way the racket looks, the body stands behind it and the arm reaches there. blade: middle of the blade, q: racket quaternion */
    own(sim, blade, q, dt, show) {
      if (!me) return null; const p = sim.P[0], hand = p.hand === 'L' ? 'L' : 'R', r = sim.right(0), want = sim.phase === 'serve' && sim.server === 0 ? 0.62 : 0.38; prox.back = (prox.back ?? want) + (want - (prox.back ?? want)) * (1 - Math.exp(-dt * 3)); const back = prox.back; me.root.visible = show; if (!show) return null; prox.x = p.x; prox.z = p.z + back; prox.vx = p.vx; prox.vz = p.vz;
      const z = new THREE.Vector3(0, 0, 1).applyQuaternion(q), l = [z.x * r, z.y, -z.z]; let yaw = Math.atan2(-l[0], l[2]); if (yaw < -Math.PI / 2) yaw += 2 * Math.PI; if (prox.yaw !== undefined) { while (yaw - prox.yaw > Math.PI) yaw -= 2 * Math.PI; while (yaw - prox.yaw < -Math.PI) yaw += 2 * Math.PI; if (yaw < -2.3) yaw += 2 * Math.PI; if (yaw > 5.4) yaw -= 2 * Math.PI; yaw = prox.yaw + (yaw - prox.yaw) * (1 - Math.exp(-dt * 26)); } prox.yaw = yaw;          // the way the palm looks is followed without a jump at the back
      const pit = Math.asin(Math.max(-0.95, Math.min(0.95, l[1]))), g = [(blade[0] - prox.x) * r, blade[1], -(blade[2] - prox.z)], bh = Math.max(0, Math.min(1, (yaw - 0.7) / 1.7)), e = bh * bh * (3 - 2 * bh);
      const serving = sim.phase === 'serve' && sim.server === 0 && sim.ball, t = sim.tossClock ?? -1;
      me.pose(prox, hand, { p: g, yaw, pit, turn: (1 - e) * Math.max(-0.35, Math.min(0.75, (g[0] - 0.30) * 1.3 - (g[2] - 0.45) * 0.7)) - e * 0.22, elbow: 0.32 + 0.6 * e, back: 0, key: 'own', palm: serving && t < 0.1 ? [sim.ball.p[0], sim.ball.p[1] - 0.045, sim.ball.p[2]] : null }, rackets[0], sim.ball && sim.ball.p, dt, -1);
      const h = me.at(me.B.head); return [h.x, h.y, h.z];
    },
    dispose() { dead = true; env.dispose(); film.dispose(); if (place.mirror) place.mirror.dispose(); },
  };
}
