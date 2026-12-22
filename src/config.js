// Shared constants. Metres, seconds, radians, kg. Right-handed frame:
//   x : right as seen by the NEAR (human) player, y : up (floor = 0), z : toward the near player. The net is at z = 0.
//   Player 0 = near (z > 0), player 1 = far (z < 0, AI).
export const TABLE = Object.freeze({
  halfLength: 1.37, halfWidth: 0.7625, height: 0.76, netHeight: 0.1525, netOverhang: 0.1525,
});
export const NET_TOP = TABLE.height + TABLE.netHeight;
export const BALL = Object.freeze({ mass: 0.0027, radius: 0.02, inertia: 2 / 3 });     // inertia factor k of a hollow sphere: I = k m r^2
export const RPM = 2 * Math.PI / 60;
export const PROTOCOL_VERSION = 1;
export const PEER_ID_PREFIX = 'realtabletennis-v1-';
