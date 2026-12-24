// Protocol helpers shared by host and controller (pure functions, Node-testable).
import { PROTOCOL_VERSION } from '../config.js';

export { PROTOCOL_VERSION };
// 31 unambiguous characters (no 0 O 1 I L). 31^6 ~ 8.9e8 codes.
export const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LEN = 6;

export function makeRoomCode(rand = Math.random) {
  let s = '';
  for (let i = 0; i < ROOM_CODE_LEN; i++) s += ROOM_ALPHABET[Math.floor(rand() * ROOM_ALPHABET.length) % ROOM_ALPHABET.length];
  return s;
}
// Accepts user input / URL parameter; maps look-alikes (O->0 is not valid either, so just uppercase + strip).
export function normalizeRoomCode(s) {
  const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== ROOM_CODE_LEN) return null;
  for (const ch of c) if (!ROOM_ALPHABET.includes(ch)) return null;
  return c;
}

const TIMINGS = ['early', 'perfect', 'late', 'whiff'];
const str = (x, n = 16) => (typeof x === 'string' ? x.slice(0, n) : '');
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const num = (x, d = 0) => (Number.isFinite(x) ? x : d);
const optNum = (x, lo, hi) => (Number.isFinite(x) ? clamp(x, lo, hi) : undefined);

// Validate + normalize an incoming message from the untrusted other end. Returns null if unusable.
export function sanitize(m) {
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return null;
  const v3 = (a, lim) => (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite) ? a.map((x) => clamp(x, -lim, lim)) : null);
  switch (m.t) {
    case 'hello': return { t: 'hello', v: num(m.v, 1), hand: m.hand === 'L' ? 'L' : 'R', grip: m.grip === 'pen' ? 'pen' : 'shake', ua: str(m.ua, 200) };
    case 'swing': {     // racket velocity V (m/s), face normal n and head axis at the peak of the swing, player frame (forward = -z)
      const V = v3(m.V, 30), n = v3(m.n, 1.01); if (!V || !n || Math.hypot(...n) < 0.5) return null;
      return { t: 'swing', V, n, side: m.side === 'L' || m.side === 'R' ? m.side : null, dps: clamp(num(m.dps), 0, 5000), ts: num(m.ts) };
    }
    case 'diag': return { t: 'diag', hz: clamp(num(m.hz), 0, 1000), order: str(m.order), sign: num(m.sign), signDone: !!m.signDone, checks: num(m.checks), errXyz: num(m.errXyz), errZxy: num(m.errZxy), err0: num(m.err0), fixed: num(m.fixed), swings: num(m.swings) };
    case 'toss': return { t: 'toss', ts: num(m.ts) };
    case 'swingpre': return { t: 'swingpre', ts: num(m.ts) };
    case 'opt': return { t: 'opt', n: clamp(Math.round(num(m.n)), 0, 9) };
    case 'ask':         // host -> phone: a question with buttons (lessons); no options = take it away
      return { t: 'ask', q: str(m.q, 40), opts: Array.isArray(m.opts) ? m.opts.slice(0, 6).map((o) => str(o, 24)) : [] };
    case 'btn': return ['pause', 'recenter'].includes(m.id) ? { t: 'btn', id: m.id, ts: num(m.ts) } : null;
    case 'pose':        // fused orientation, ~60 Hz on the unreliable channel
      if (!Array.isArray(m.q) || m.q.length !== 4 || !m.q.every(Number.isFinite) || Math.hypot(...m.q) < 0.5) return null;
      return { t: 'pose', q: m.q.map((x) => clamp(x, -1, 1)), side: m.side === 'L' || m.side === 'R' ? m.side : null, sp: clamp(num(m.sp), 0, 40), ts: num(m.ts) };
    case 'ping': return { t: 'ping', id: num(m.id), ts: num(m.ts) };
    case 'pong': return { t: 'pong', id: num(m.id), ts: num(m.ts), phoneTs: m.phoneTs === undefined ? undefined : num(m.phoneTs), hostTs: m.hostTs === undefined ? undefined : num(m.hostTs) };
    case 'welcome': return { t: 'welcome', v: num(m.v, 1), player: num(m.player, 0) };
    case 'state': return { t: 'state', phase: str(m.phase), youServe: !!m.youServe, you: num(m.you), ai: num(m.ai), paused: !!m.paused };
    case 'fb':          // host -> phone after every stroke; the phone also plays the sound of the hit
      return { t: 'fb', timing: TIMINGS.includes(m.timing) ? m.timing : '', ms: clamp(num(m.ms), -2000, 2000), kind: str(m.kind), kmh: clamp(num(m.kmh), 0, 300), top: clamp(num(m.top), -20000, 20000), side: clamp(num(m.side), -20000, 20000), why: str(m.why) };
    case 'res': return { t: 'res', won: !!m.won };
    default: return null;
  }
}

// Round-trip clock estimator. A side sends {t:'ping', id, ts: localNow}; the peer answers with its own clock
// (phoneTs / hostTs). offset = remoteClock - localClock, taken from the lowest-RTT recent sample.
export class ClockSync {
  constructor(keep = 8) { this.samples = []; this.keep = keep; this.rtt = null; this.offset = null; }
  addSample(sentLocal, recvLocal, remoteClock) {
    const rtt = recvLocal - sentLocal;
    if (!(rtt >= 0) || rtt > 5000) return;
    this.samples.push({ rtt, offset: remoteClock - (sentLocal + rtt / 2) });
    if (this.samples.length > this.keep) this.samples.shift();
    const sorted = this.samples.slice().sort((a, b) => a.rtt - b.rtt);
    const best = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 3)));
    this.offset = best.reduce((a, s) => a + s.offset, 0) / best.length;
    this.rtt = sorted[Math.floor((sorted.length - 1) / 2)].rtt;   // median RTT for display
  }
  get ready() { return this.offset !== null; }
  // remote timestamp -> local timeline
  toLocal(remoteTs) { return remoteTs - (this.offset || 0); }
  // age (ms) of an event stamped on the remote clock, evaluated at localNow. Falls back to rtt/2 when unsynced or implausible.
  ageOf(remoteTs, localNow, fallback = 30) {
    const oneWay = this.rtt !== null ? this.rtt / 2 : fallback;
    if (this.offset === null || !Number.isFinite(remoteTs)) return clamp(oneWay, 0, 400);
    const age = localNow - this.toLocal(remoteTs);
    if (age < -20 || age > 1500) return clamp(oneWay, 0, 400);
    return clamp(age, 0, 400);
  }
}

export function ewma(prev, x, a = 0.2) { return prev === null || prev === undefined ? x : prev + (x - prev) * a; }
