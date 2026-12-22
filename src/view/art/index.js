// Art styles. createArt fills an empty scene with a complete look; the simulation and the camera logic stay in ../scene.js.
import { THREE, V, Kit, loft, tex } from './kit.js';
import { Character, LOOKS } from './character.js';
import { clubHall, schoolGym } from './venues.js';

export const ARTS = {
  cartoon: { name: '卡通', venue: clubHall, bg: 0xfbe9c8, fog: [0xfbe9c8, 14, 30], tone: ['NeutralToneMapping', 1.0], table: { top: 0x0f4796, edge: 0x123566, frame: 0x39424e }, spin: { top: 0xff7a2f, back: 0x18a0e8, flat: 0xffffff } },
  anime: { name: '动漫', venue: schoolGym, bg: 0x6a5a9a, fog: [0xe8a878, 16, 40], tone: ['NoToneMapping', 1], table: { top: 0x2f6fd0, edge: 0x24428c, frame: 0x3a3f58 }, spin: { top: 0xff6a2a, back: 0x2ac0ff, flat: 0xffffff } },
};
export const ART_CAMERA = { fov: 36, look: 1.2 };

export function createArt(name, scene, renderer, styleKey) {
  const A = ARTS[name], k = new Kit(name); scene.background = new THREE.Color(A.bg); scene.fog = new THREE.Fog(...A.fog); renderer.toneMapping = THREE[A.tone[0]]; renderer.toneMappingExposure = A.tone[1];
  if (!k.cel) {                                                          // soft studio reflections for the smooth materials
    const e = new THREE.Scene(), put = (c, w, h, at) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(...at); m.lookAt(0, 0, 0); e.add(m); }; e.background = new THREE.Color(0xcfc3b2); put(new THREE.Color(3, 3, 3.2), 9, 4, [0, 5, -7]); put(new THREE.Color(2.4, 2.3, 2.1), 8, 8, [0, 9, 0]); put(0x6a4a34, 30, 30, [0, -5, 0]); const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(e, 0.03); scene.environment = rt.texture; p.dispose(); k.env = rt;
  }
  const venue = A.venue(k, scene); scene.add(k.table(A.table)); const sh = k.blob(2.5, 3.7, k.cel ? 0.34 : 0.42, k.cel ? '70,20,60' : '10,40,45'); sh.position.y = 0.008; scene.add(sh);
  const foot = k.blob(0.95, 0.75, 0.42, k.cel ? '70,20,60' : '10,40,45'); foot.position.y = 0.009; scene.add(foot);
  let opp = null; const look = (key) => { if (opp) { scene.remove(opp.g); opp.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } }); } opp = new Character(k, scene, LOOKS[key] || LOOKS.looper); }; look(styleKey);
  const ball = k.ball(), rackets = [k.racket({ skin: 0xefbd96 }), k.racket({ skin: (LOOKS[styleKey] || LOOKS.looper).skin })];
  // the player's own forearm: runs out of the picture instead of ending in the air
  const fade = tex(8, 128, (x) => { const q = x.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.45, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = q; x.fillRect(0, 0, 8, 128); }); const fm = k.mat(0xefbd96, { map: fade, alpha: 0.999 }); fm.transparent = true; const fore = k.mesh(loft([[0.01, 0.022, 0.02], [-0.1, 0.03, 0.026], [-0.55, 0.043, 0.04], [-1, 0.046, 0.044]], { seg: 20, cap: false }), fm, { cast: true }), cuff = k.mesh(loft([[-0.02, 0.0325, 0.029], [0.02, 0.0325, 0.029]], { seg: 20 }), 0xffffff, { ink: 0.0026 }); scene.add(fore, cuff);
  const trail = { mark: 1 }; void trail; let mood = 0;
  return {
    A, k, ball, rackets, spin: A.spin,
    setOpponent(key) { look(key); }, cheer: venue.cheer,
    event(e, sim) { if (e.type === 'point') { opp.feel(e.winner === 1 ? 'happy' : 'sad', 1.7); venue.cheer(Math.min(1, 0.45 + e.rally * 0.07)); } else if (e.type === 'hit' && e.speed > 13) venue.cheer(0.3); mood = sim.time; },
    update(sim, dt) {
      const o = sim.P[1], R = rackets[1], w = V(...R.wrist).applyMatrix4(R.matrixWorld); opp.pose(o, sim.right(1), w, sim.ball && sim.ball.p, dt); foot.position.x = o.x; foot.position.z = o.z - 0.05; venue.update(sim, dt);
      const N = rackets[0], a = V(...N.wrist).applyMatrix4(N.matrixWorld), me = sim.P[0], r = sim.right(0), el = V(me.x + r * 0.34, 0.86, Math.max(me.z + 0.05, a.z + 0.2)), d = el.sub(a), hand = V(0, -1, 0).applyQuaternion(N.quaternion); d.normalize().addScaledVector(hand, 0.55).normalize(); fore.visible = cuff.visible = me.human; fore.position.copy(a); fore.quaternion.setFromUnitVectors(V(0, -1, 0), d); fore.scale.set(1, 0.3, 1); cuff.position.copy(a).addScaledVector(d, 0.045); cuff.quaternion.copy(fore.quaternion);
    },
    dispose() { k.ramp.dispose(); k.env && k.env.dispose(); scene.environment = null; },
  };
}
