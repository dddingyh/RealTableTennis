// The two finished looks. Characters and textures are real assets (see assets/CREDITS.md) and load on demand; until they are there the view keeps showing what it had.
import { THREE, V, makeTable, makeBall, makeRacket } from './kit.js';
import { loadHuman, armOnly, fadeArm, trimSkin } from './human.js';
import { arena, gym, contact } from './places.js';
import { Film } from './film.js';

export const ARTS = {
  real: { name: '真实', place: arena, table: { top: 0x0a3a84, edge: 0x081d3c, frame: 0x101318, accent: 0xb9bec8, brand: 'TABLE TENNIS' }, env: 'dark', ball: 0.30, spin: { top: 0xff8a3c, back: 0x49b6ff, flat: 0xf4f1e6 }, arm: 'speed',
    film: { exposure: 1.06, curve: 0, bloom: [0.30, 0.65, 1.3], focus: 8.8, range: 6.5, blur: 7, vignette: 0.42, sat: 1.05, contrast: 1.05, lift: [0.004, 0.006, 0.014], gain: [1.01, 1.0, 0.985], grain: 0.022 } },
  anime: { name: '日漫', place: gym, table: { top: 0x0c3c84, edge: 0x123062, frame: 0x2b323c, accent: 0xd8dde4, brand: '', glare: 0.22 }, env: 'day', ball: 0.45, spin: { top: 0xff7a2a, back: 0x18b4ff, flat: 0xffffff }, arm: 'speed',
    film: { exposure: 0.90, curve: 1, bloom: [0.22, 0.8, 0.95], focus: 7.4, range: 7, blur: 7, vignette: 0.16, sat: 1.16, contrast: 1.12, lift: [0.012, 0.020, 0.045], gain: [1.0, 1.0, 1.0], grain: 0.008 } },
};
export const ART_CAMERA = { fov: 34, look: 1.16 };
const TINT = { chopper: [/Tops.*CLOTH/i, 0x3fae86, 0x1f6b62], looper: [/Tops.*CLOTH/i, 0xf4584f, 0xb02a48] };                    // club colours for the plain white tops
const COVERED = { looper: ['handL', 'handR', 'thumbL', 'thumbR', 'indexL', 'indexR', 'middleL', 'middleR', 'ringL', 'ringR', 'littleL', 'littleR', 'faL', 'faR', 'neck', 'head'], chopper: ['uaL', 'uaR', 'faL', 'faR', 'handL', 'handR', 'thumbL', 'thumbR', 'indexL', 'indexR', 'middleL', 'middleR', 'ringL', 'ringR', 'littleL', 'littleR', 'neck', 'head', 'ulL', 'ulR', 'llL', 'llR', 'footL', 'footR'] };

function environment(kind, renderer) {                                 // what glossy things reflect
  const e = new THREE.Scene(), put = (c, w, h, at) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); e.add(m); }, C = (r, g, b) => new THREE.Color(r, g, b);
  if (kind === 'dark') { e.background = C(0.012, 0.016, 0.03); for (let i = -2; i <= 2; i++) for (const z of [-4, 0, 4]) put(C(9, 9.4, 10), 1.5, 0.7, [i * 2.4, 6, z]); put(C(0.4, 0.9, 2.4), 16, 1.2, [0, 0.6, -8]); put(C(0.10, 0.02, 0.025), 30, 30, [0, -3, 0]); } else { e.background = C(0.75, 0.80, 0.85); put(C(3.4, 4.0, 4.8), 18, 6, [0, 4, -8]); put(C(0.62, 0.42, 0.26), 30, 30, [0, -3, 0]); put(C(1.2, 1.2, 1.15), 20, 20, [0, 9, 0]); }
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(e, 0.02); p.dispose(); e.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); return rt;
}
async function human(name, key, base, prog) {
  const h = await loadHuman(name, key, base, prog); if (name === 'anime') { if (COVERED[key]) trimSkin(h, COVERED[key]); const T = TINT[key]; for (const q of h.meshes) for (const m of [].concat(q.material)) { if (T && T[0].test(m.name) && m.uniforms && m.uniforms.litFactor) { m.uniforms.litFactor.value.set(T[1]); m.uniforms.shadeColorFactor.value.set(T[2]); } if (m.uniforms && m.uniforms.giEqualizationFactor) m.uniforms.giEqualizationFactor.value = 0.9; } }
  else for (const q of h.meshes) for (const m of [].concat(q.material)) { m.envMapIntensity = 0.55; if (m.normalScale) m.normalScale.set(0.9, 0.9); }
  return h;
}
export async function createArt(name, renderer, styleKey, prog) {
  const A = ARTS[name], base = new URL('../../../assets/', import.meta.url).href, [opp0, own] = await Promise.all([human(name, styleKey, base, prog), human(name, A.arm, base, prog)]);
  const scene = new THREE.Scene(), env = environment(A.env, renderer); scene.environment = env.texture; const place = A.place(scene, base), table = makeTable(A.table); scene.add(table); const under = contact(2.6, 3.9, name === 'real' ? 0.55 : 0.38), foot = contact(1.15, 0.8, name === 'real' ? 0.6 : 0.42); scene.add(under, foot);
  const ball = makeBall(A.ball), rackets = [makeRacket(), makeRacket()], film = new Film(renderer, A.film); let opp = opp0, key = styleKey, dead = false; scene.add(opp.root); let hand = null, fade = null; const arm = (h) => { armOnly(own, h); fade = fadeArm(own, 0.09, 0.14); hand = h; scene.add(own.root); };
  const q = new THREE.Quaternion(), p = V(), body = { x: 0, z: 2, vx: 0, vz: 0 };
  return {
    A, scene, ball, rackets, film, spin: A.spin, cheer: place.cheer,
    async setOpponent(k) { if (k === key) return; key = k; const h = await human(name, k, base, prog); if (dead || key !== k) return; scene.remove(opp.root); for (const o of opp.meshes) { o.geometry.dispose(); for (const m of [].concat(o.material)) { for (const t of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u && u.value)]) if (t && t.isTexture) t.dispose(); m.dispose(); } } opp = h; scene.add(opp.root); },
    event(e) { if (e.type === 'point') { opp.feel(e.winner === 1 ? 'happy' : 'sad', 1.8); place.cheer(Math.min(1, 0.45 + e.rally * 0.07)); } },
    update(sim, dt, cam) {
      const o = sim.P[1]; opp.pose(o, o.hand === 'L' ? 'L' : 'R', { q: q.copy(rackets[1].quaternion), p: p.copy(rackets[1].position) }, sim.ball && sim.ball.p, dt, 1); foot.position.x = o.x; foot.position.z = o.z - 0.12;
      const me = sim.P[0], h = me.hand === 'L' ? 'L' : 'R'; if (!hand) arm(h); own.root.visible = me.human; if (me.human) { const k = { q: rackets[0].quaternion, p: rackets[0].position }, G = own.grip(h, k.q, k.p), sg = h === 'R' ? 1 : -1;          // only hand and forearm are shown: the unseen body goes where this grip is comfortable
        body.x = G.wrist.x - G.f.x * 0.26 - sg * 0.17; body.z = G.wrist.z + 0.36 - Math.min(0, G.f.z) * 0.1; own.root.position.set(0, 0, 0); own.root.updateMatrixWorld(true); own.pose(body, h, k, null, dt, -1); const off = G.wrist.clone().sub(own.at(own.B['hand' + h])); own.root.position.copy(off); own.root.updateMatrixWorld(true); cam.updateMatrixWorld(true); fade.value.copy(own.at(own.B['hand' + h])).applyMatrix4(cam.matrixWorldInverse); }
      place.update(sim, dt);
    },
    dispose() { dead = true; env.dispose(); film.dispose(); if (place.mirror) place.mirror.dispose(); },
  };
}
