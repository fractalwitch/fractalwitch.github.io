// 💀 The ghost: when nobody has touched anything for a while, a hand that is not there plays the current tool in front of whoever is watching.
// It goes the moment somebody does anything. Before that it has its overture: two strokes as the page opens, one as a headset wakes up,
// so that nobody's first sight of this is an empty room. Positions are made in the world and handed to the pens in the painting's own space.

const WAIT = 5, SETTLE = 20;             // seconds without anybody; seconds a new session belongs to its player alone
const OPEN = 0.4, WAKE = 1.5;            // when the overture begins: on the page, in a headset
const TAU = Math.PI * 2, TAPS = new Set(['burst', 'holo', 'bloom', 'warp']);
const smooth = (k) => k * k * (3 - 2 * k);

/** The ways a path tool can go: k 0..1 along the stroke -> [right, up, toward the player], each about -1..1. */
const ROADS = [
  (k, p) => { const a = p + k * TAU, d = 1 + Math.sin(a) ** 2; return [Math.cos(a) / d * 1.15, Math.sin(2 * a) / d * 0.85, Math.sin(a) * 0.75]; },                       // a lemniscate that leans out of its plane
  (k, p) => { const a = k * TAU; return [(Math.sin(a + p) + 2 * Math.sin(2 * a + p)) / 3, (Math.cos(a + p) - 2 * Math.cos(2 * a + p)) / 3, -Math.sin(3 * a) * 0.55]; },      // a trefoil knot
  (k, p) => { const a = p + k * TAU * 1.75, r = 0.75 * Math.sin(0.35 + k * 2.6); return [Math.cos(a) * r, k * 1.8 - 0.9, Math.sin(a) * r]; },                                // a vase, turned upward
  (k, p) => [k * 2.2 - 1.1, Math.sin(k * TAU * 1.25 + p) * 0.55, Math.cos(k * TAU + p) * 0.8]                                                                             // a long wave going by
];

export function makeGhost({ THREE, state, pens, paint, places = null, still: calm = false, random = Math.random }) {
  const P = state.P, c = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3(0, 1, 0), f = new THREE.Vector3(), p = new THREE.Vector3(), aim = new THREE.Vector3(), over = new THREE.Vector3(), q = new THREE.Quaternion();
  const hand = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: -1, ux: 0, uy: 1, uz: 0, press: 0.6, size: 1, t: 0 }, lamp = { x: 0, y: 0, z: 0, hue: 0, power: 0 };
  let g = null, rest = 0, clock = 0, session = 0, presented = false, down = false, still = calm, overture = 2;
  const rand = (a, b) => a + random() * (b - a);

  /** The ghost's hand at a place given as right, up and toward the player, in metres from the middle of the gesture. */
  function at(x, y, z, press) {
    p.copy(c).addScaledVector(r, x).addScaledVector(u, y).addScaledVector(f, -z);
    const floor = places && places.floor ? places.floor(p.x, p.z) : 0; if (floor !== null && p.y < floor + 0.12) p.y = floor + 0.12;
    paint.worldToLocal(p); hand.x = p.x; hand.y = p.y; hand.z = p.z; hand.press = press; hand.size = 1 / paint.scale.x; hand.t = clock;
    p.copy(aim).applyQuaternion(q); hand.dx = p.x; hand.dy = p.y; hand.dz = p.z; p.copy(over).applyQuaternion(q); hand.ux = p.x; hand.uy = p.y; hand.uz = p.z;
    return hand;
  }
  const touch = (h) => { if (down) pens.move('ghost', h); else { down = true; pens.down('ghost', h); } };
  const lift = () => { if (down) { down = false; pens.up('ghost'); } };
  function finish(pause) { lift(); g = null; rest = pause; }

  function begin(head, wide, presenting, first) {
    const tool = P.tool, s = Math.min(1, Math.max(0.45, wide / 1.25));
    // about where the painting is, when that is in front of the eyes; else simply in front of them
    const away = places && places.reach; f.set(-Math.sin(head.yaw), 0, -Math.cos(head.yaw)); r.set(-f.z, 0, f.x);
    c.copy(head.position).addScaledVector(f, 1.25); c.y -= 0.16;
    if (away) { p.copy(away); paint.localToWorld(p); aim.copy(p).sub(head.position); const d = Math.hypot(aim.x, aim.z); if (d > 0.7 && d < 2.6 && (aim.x * f.x + aim.z * f.z) / d > 0.85 && Math.abs(aim.y) < 0.8) c.copy(p); }
    if (!presenting) c.y = Math.max(c.y, head.position.y + 0.02);      // on a plain screen the dock lies over the lower third
    aim.copy(f).addScaledVector(r, rand(-0.5, 0.5)).addScaledVector(u, rand(-0.1, 0.5)).normalize(); over.copy(u).addScaledVector(aim, -u.dot(aim)).normalize();
    g = { tool, t: 0, i: 0, s, ph: rand(0, TAU), a: rand(0, TAU), size: rand(0.18, 0.3) * s, tapped: false };
    if (TAPS.has(tool)) { g.kind = 'taps'; g.dur = 2.4; g.spots = [0, 1, 2].map((i) => [((i - 1) * 0.36 + rand(-0.1, 0.1)) * s, rand(-0.2, 0.24), rand(-0.32, 0.3)]).sort(() => random() - 0.5); }
    else if (tool === 'lissa') { g.kind = 'hold'; g.dur = 3.2; c.addScaledVector(r, rand(-0.22, 0.22) * s).addScaledVector(u, rand(-0.12, 0.14)); }
    else if (tool === 'harmo') { g.kind = 'pull'; g.dur = 1.1; g.size *= 1.5; g.b = rand(-0.6, 0.6); c.addScaledVector(r, rand(-0.15, 0.15) * s); }
    else if (tool === 'halo') { g.kind = 'pull'; g.dur = 1; g.size *= 1.25; g.b = rand(-0.9, 0.9); c.addScaledVector(r, rand(-0.25, 0.25) * s).addScaledVector(u, rand(-0.15, 0.15)); }
    else if (tool === 'bolt') { g.kind = 'arc'; g.dur = 2; g.from = [rand(-0.6, -0.3) * s, rand(0, 0.3), rand(-0.35, 0.35)]; g.to = [rand(0.3, 0.6) * s, rand(-0.3, 0.05), rand(-0.35, 0.35)]; g.strike = [rand(-0.35, 0.35) * s, rand(-0.45, -0.2), rand(-0.3, 0.1)]; }
    else { g.kind = 'road'; g.dur = rand(2.6, 3.6); g.road = ROADS[first ? 0 : Math.floor(random() * ROADS.length)]; g.w = 0.5 * s; g.h = rand(0.26, 0.4); }
  }

  function step(dt) {
    g.t += dt; const k = Math.min(1, g.t / g.dur);
    if (g.kind === 'taps') {
      const n = Math.floor(g.t / 0.75), into = g.t - n * 0.75;
      if (down && (into > 0.14 || n >= g.i)) lift();
      if (g.i < 3 && g.i <= n) { const s = g.spots[g.i++]; touch(at(s[0], s[1], s[2], rand(0.4, 0.8))); }
    } else if (g.kind === 'hold') {
      if (k < 0.8) touch(at(Math.sin(g.t * 0.9) * 0.05, Math.cos(g.t * 0.7) * 0.035, Math.sin(g.t * 0.6) * 0.05, 0.6)); else lift();
    } else if (g.kind === 'pull') {
      const e = g.size * (1 - (1 - k) ** 2), l = Math.cos(g.b); touch(at(Math.cos(g.a) * l * e, Math.sin(g.a) * l * e, Math.sin(g.b) * e, 0.6));
    } else if (g.kind === 'arc') {
      if (g.t < 1) { const e = smooth(g.t); touch(at(g.from[0] + (g.to[0] - g.from[0]) * e, g.from[1] + (g.to[1] - g.from[1]) * e + Math.sin(e * Math.PI) * 0.08, g.from[2] + (g.to[2] - g.from[2]) * e, 0.7)); }
      else if (!g.tapped) { lift(); if (g.t > 1.4) { g.tapped = true; touch(at(g.strike[0], g.strike[1], g.strike[2], 0.8)); } }
      else if (g.t > 1.5) lift();
    } else {
      const e = 0.85 * k + 0.15 * smooth(k), o = g.road(e, g.ph); touch(at(o[0] * g.w, o[1] * g.h, o[2] * 0.34, 0.3 + 0.5 * Math.sin(k * Math.PI) ** 0.7 * (0.75 + 0.25 * Math.sin(k * 21))));
    }
    if (k >= 1) finish(overture > 0 ? 0.05 : g.kind === 'pull' && g.tool === 'harmo' ? 8 : g.kind === 'hold' ? 2.6 : 1.8);   // a pendulum that was let go swings for a while: let it
  }

  return {
    /** `idle`: seconds without anybody (hands.idle or flat.idle). `head`: hands.head or flat.head. `wide`: how wide the view is for its height. */
    update(dt, { idle, head, presenting = false, wide = 2 }) {
      const d = Math.min(0.1, Math.max(0, dt)); clock += d;
      if (presenting !== presented) { presented = presenting; session = 0; overture = presenting ? 1 : 0; }
      session += d;
      if (overture && presenting && idle + 0.3 < session) overture = 0;       // somebody has begun: then this is theirs
      const early = overture > 0 || (g && g.early), ready = early ? idle >= OPEN && (!presenting || session >= WAKE) : idle >= WAIT && (!presenting || session >= SETTLE);
      if (!P.autopilot || still || !ready) { if (g) { overture = 0; finish(0); } rest = 0; return; }
      if (g && g.tool !== P.tool) finish(0.4);
      if (!g) { rest -= d; if (rest > 0) return; begin(head, wide, presenting, overture > 0 && !(overture === 1 && !presenting)); g.early = overture > 0; if (overture) overture--; }
      q.copy(paint.quaternion).invert(); step(d);
    },
    get on() { return !!g; },
    get still() { return still; }, set still(v) { still = !!v; },
    /** Adds the ghost's lamp to a list that hands or flat have filled. */
    tips(out) { const o = down && pens.tip && pens.tip('ghost'); if (o) { p.set(o.x, o.y, o.z); paint.localToWorld(p); lamp.x = p.x; lamp.y = p.y; lamp.z = p.z; lamp.hue = o.hue; lamp.power = o.power; out.push(lamp); } return out; },
    stop() { if (g) finish(0); },
    dispose() { if (g) finish(0); }
  };
}
