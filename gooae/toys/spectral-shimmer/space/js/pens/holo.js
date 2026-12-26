// 🌀 Holograms: seven wireframe solids that stand in the space. Drawn live every frame, so they can be taken, turned and thrown.
import { TAU, PX, ease, smooth, makePool, makeLine } from './kit.js';

export const KINDS = ['torus', 'ico', 'helix', 'eye', 'crown', 'glyph', 'star'];
const LIFE = 40, SPIN = 0.9, TRACERS = 5;

// ---- the solids: lists of polylines [x, y, z, x, y, z, ...] in a ball of radius about 1, y up ----
const loop = (n, f) => { const p = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU; p.push(...f(Math.cos(a), Math.sin(a))); } return p; };
const SOLIDS = {
  torus() {
    const L = [];
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, c = Math.cos(a), s = Math.sin(a); L.push(loop(14, (x, y) => [c * (0.72 + 0.3 * x), 0.3 * y, s * (0.72 + 0.3 * x)])); }
    for (const [r, y] of [[1.02, 0], [0.72, 0.3], [0.72, -0.3]]) L.push(loop(36, (x, z) => [x * r, y, z * r]));
    return L;
  },
  ico() {
    const t = (1 + Math.sqrt(5)) / 2, s = 1 / Math.hypot(1, t), V = [], L = [];
    for (const a of [-s, s]) for (const b of [-t * s, t * s]) V.push([a, b, 0], [0, a, b], [b, 0, a]);
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (Math.hypot(V[i][0] - V[j][0], V[i][1] - V[j][1], V[i][2] - V[j][2]) < 1.1) L.push([...V[i], ...V[j]]);
    return L;
  },
  helix() {
    const at = (u, ph) => { const a = u * TAU * 3 + ph; return [Math.cos(a) * 0.45, u * 2 - 1, Math.sin(a) * 0.45]; }, L = [];
    for (const ph of [0, Math.PI]) { const p = []; for (let i = 0; i <= 54; i++) p.push(...at(i / 54, ph)); L.push(p); }
    for (let i = 0; i <= 18; i++) L.push([...at(i / 18, 0), ...at(i / 18, Math.PI)]);
    return L;
  },
  eye() {
    const up = [], low = [], L = [up, low];
    for (let i = 0; i <= 20; i++) { const x = -1 + i / 10, k = 1 - x * x; up.push(x, 0.5 * k, 0.1 * k); low.push(x, -0.42 * k, 0.1 * k); }
    // the ball behind the lids is round: iris and pupil bulge toward whoever looks
    L.push(loop(26, (x, y) => [x * 0.34, y * 0.34, 0.24]), loop(16, (x, y) => [x * 0.14, y * 0.14, 0.31]), loop(26, (x, y) => [x * 0.42, y * 0.42, 0]), loop(26, (z, x) => [x * 0.42, 0, z * 0.42]), loop(26, (z, y) => [0, y * 0.42, z * 0.42]));
    for (let i = -3; i <= 3; i++) { const x = i * 0.22, y = 0.5 * (1 - x * x), z = 0.1 * (1 - x * x); L.push([x, y, z, x * 1.2, y + 0.22, z + 0.12]); }
    return L;
  },
  crown() {
    const L = [loop(30, (x, z) => [x * 0.8, -0.45, z * 0.8]), loop(30, (x, z) => [x * 0.8, -0.2, z * 0.8])], top = [];
    for (let i = 0; i <= 20; i++) {
      const a = i / 20 * TAU, x = Math.cos(a), z = Math.sin(a), tip = i % 2 === 0, r = tip ? 0.9 : 0.8, y = tip ? 0.65 : 0;
      top.push(x * r, y, z * r); if (tip && i < 20) L.push([x * r, y, z * r, x * 0.8, -0.45, z * 0.8]);
    }
    L.push(top); return L;
  },
  glyph() {
    const L = [];
    for (const c of [-0.72, 0, 0.72]) {
      for (const z of [0.12, -0.12]) L.push([c - 0.25, -0.5, z, c + 0.25, -0.5, z, c + 0.25, 0, z, c + 0.25, 0.5, z, c - 0.25, 0.5, z], [c - 0.18, 0, z, c + 0.25, 0, z]);
      for (const [x, y] of [[-0.25, -0.5], [0.25, -0.5], [0.25, 0.5], [-0.25, 0.5], [0.25, 0], [-0.18, 0]]) L.push([c + x, y, 0.12, c + x, y, -0.12]);
    }
    return L;
  },
  star() {
    const L = [], point = (i) => { const a = i / 16 * TAU + Math.PI / 2, r = i % 2 ? 0.42 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; };
    // both faces rise to a peak in the middle, like cut glass
    for (const z of [0.1, -0.1]) { const p = []; for (let i = 0; i <= 16; i++) p.push(...point(i), z); L.push(p); }
    for (let i = 0; i < 16; i++) { const [x, y] = point(i); if (i % 2) L.push([x, y, 0.1, 0, 0, 0.34], [x, y, -0.1, 0, 0, -0.34]); else L.push([x, y, 0.1, x, y, -0.1]); }
    return L;
  }
};
const cache = {};
/** A solid and the few points of it that lie farthest from each other: those leave light behind when it is swung. */
function solid(kind) {
  if (cache[kind]) return cache[kind];
  const lines = SOLIDS[kind]().map((p) => Float32Array.from(p)), pts = [], far = [];
  for (const p of lines) for (let i = 0; i < p.length; i += 3) pts.push([p[i], p[i + 1], p[i + 2]]);
  far.push(pts.reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) + 1e-6 ? b : a)));
  while (far.length < TRACERS) far.push(pts.reduce((a, b) => { const d = (p) => Math.min(...far.map((f) => Math.hypot(p[0] - f[0], p[1] - f[1], p[2] - f[2]))); return d(b) > d(a) + 1e-6 ? b : a; }));
  return (cache[kind] = { lines, far });
}

// ---- quaternions, just the three things needed ----
const quat = () => ({ x: 0, y: 0, z: 0, w: 1 });
const setQ = (o, x, y, z, w) => { const L = Math.hypot(x, y, z, w); if (L > 1e-6) { o.x = x / L; o.y = y / L; o.z = z / L; o.w = w / L; } return o; };
/** o = a * b, or a * b^-1 */
const mul = (o, a, b, inv = 1) => { const bx = b.x * inv, by = b.y * inv, bz = b.z * inv; return setQ(o, a.w * bx + a.x * b.w + a.y * bz - a.z * by, a.w * by - a.x * bz + a.y * b.w + a.z * bx, a.w * bz + a.x * by - a.y * bx + a.z * b.w, a.w * b.w - a.x * bx - a.y * by - a.z * bz); };
const spun = { x: 0, y: 0, z: 0 };
const spin = (q, x, y, z) => { const a = 2 * (q.y * z - q.z * y), b = 2 * (q.z * x - q.x * z), c = 2 * (q.x * y - q.y * x); spun.x = x + q.w * a + q.y * c - q.z * b; spun.y = y + q.w * b + q.z * a - q.x * c; spun.z = z + q.w * c + q.x * b - q.y * a; return spun; };
/** The orientation of a hand: x its right, y its up, z back toward the wrist. */
function handQ(o, h) {
  const a = h.rx, b = h.ux, c = -h.dx, d = h.ry, e = h.uy, f = -h.dy, g = h.rz, i = h.uz, j = -h.dz, t = a + e + j;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return setQ(o, (i - f) / s, (c - g) / s, (d - b) / s, s / 4); }
  if (a > e && a > j) { const s = Math.sqrt(1 + a - e - j) * 2; return setQ(o, s / 4, (b + d) / s, (c + g) / s, (i - f) / s); }
  if (e > j) { const s = Math.sqrt(1 + e - a - j) * 2; return setQ(o, (b + d) / s, s / 4, (f + i) / s, (c - g) / s); }
  const s = Math.sqrt(1 + j - a - e) * 2; return setQ(o, (c + g) / s, (f + i) / s, s / 4, (d - b) / s);
}

export function makeHolos(K) {
  const { P, rand, random, sky } = K, tmp = quat();
  let next = 0, serial = 0;
  const holos = makePool(6, () => ({ kind: '', x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0, vx: 0, vy: 0, vz: 0, q: quat(), lq: quat(), wx: 0, wy: 0, wz: 0, size: 0, S: 1, t: 0, h: 0, held: 0, id: 0,
    dim: 0, tear: 0, tearY: 0, tearX: 0, lines: Array.from({ length: TRACERS }, makeLine), hot: 0, m: 0 }));

  /** Puts a solid at p, its front toward -(dx, dz). With all places taken the oldest free one makes room. */
  function cast(x, y, z, size, hue, S = 1, dx = 0, dz = -1) {
    let kind = P.holoKind;
    if (kind === 'cycle' || !SOLIDS[kind]) kind = KINDS[next++ % KINDS.length];
    let o = holos.take(K.mark);
    if (!o) { o = holos.a.reduce((a, b) => ((b.held ? -1 : b.t) > (a.held ? -1 : a.t) ? b : a)); o.m = K.mark; }
    o.kind = kind; o.x = o.lx = x; o.y = o.ly = y; o.z = o.lz = z; o.vx = o.vy = o.vz = o.wx = o.wy = o.wz = 0; o.size = size; o.S = S; o.t = 0; o.h = K.hueOf(hue, 0, 1, 0, 1.4, 0); o.held = 0; o.id = ++serial; o.dim = o.tear = o.hot = 0;
    // it looks at whoever cast it: an eye or a 333 seen edge-on says nothing
    const a = (Math.atan2(-dx, -dz) - 0.5 + rand(-0.2, 0.2)) / 2; setQ(o.q, 0, Math.sin(a), 0, Math.cos(a)); setQ(o.lq, o.q.x, o.q.y, o.q.z, o.q.w);
    for (const l of o.lines) K.begin(l, x, y, z, S);
    for (let j = K.sparkCount(16); j > 0; j--) { const v = K.anywhere(); K.spark(x - sky.x * size * 1.5, y - sky.y * size * 1.5, z - sky.z * size * 1.5, sky.x + v.x * 0.35, sky.y + v.y * 0.35, sky.z + v.z * 0.35, rand(0.15, 0.6), o.h + rand(-40, 60), rand(0.006, 0.012), rand(0.5, 1), S); }
    return o;
  }

  /** Takes hold of a solid at a point. The solid then moves and turns as if it were nailed to that hand. */
  function grip(o, x, y, z) {
    const me = o.held = ++serial, id = o.id, off = { x: o.x - x, y: o.y - y, z: o.z - z }, first = quat(), base = { ...o.q }, turned = quat(), now = quat(), at = { x, y, z };
    let known = false;
    const mine = () => o.id === id && o.held === me;
    const put = () => { const p = spin(turned, off.x, off.y, off.z); o.x = at.x + p.x; o.y = at.y + p.y; o.z = at.z + p.z; };
    const g = {
      holo: o, get alive() { return mine(); },
      move(hand) { if (!mine() || !Number.isFinite(hand.x + hand.y + hand.z)) return; at.x = hand.x; at.y = hand.y; at.z = hand.z; put(); },
      /** The hand's own orientation in paint space (not a difference). The first one is where the turning starts from. */
      turn(qx, qy, qz, qw) {
        if (!mine() || !Number.isFinite(qx + qy + qz + qw)) return;
        setQ(now, qx, qy, qz, qw); if (!known) { known = true; setQ(first, now.x, now.y, now.z, now.w); }
        mul(turned, now, first, -1); mul(o.q, turned, base); put();
      },
      point(h) { const q = handQ(tmp, h); g.turn(q.x, q.y, q.z, q.w); g.move(h); },
      release() { if (mine()) o.held = 0; }
    };
    return g;
  }
  function nearest(x, y, z) {
    let best = null, bd = 1;
    for (let i = 0; i < holos.n; i++) { const o = holos.a[i], d = Math.hypot(o.x - x, o.y - y, o.z - z) / (o.size * 1.15); if (!o.held && d < bd) { bd = d; best = o; } }
    return best;
  }

  function step1(o, dt) {
    const slow = K.still ? 0.35 : 1, calm = ease(dt, 0.05);
    o.t += dt; if (o.held) o.t = Math.min(o.t, LIFE - 3);        // it never melts out of a hand
    if (o.t >= LIFE) { for (const l of o.lines) if (o.hot) K.finish(l); return false; }
    if (o.held) {
      // how fast it is being swung: that is what it keeps when it is let go
      o.vx += ((o.x - o.lx) / dt - o.vx) * calm; o.vy += ((o.y - o.ly) / dt - o.vy) * calm; o.vz += ((o.z - o.lz) / dt - o.vz) * calm;
      const d = mul(tmp, o.q, o.lq, -1), s = d.w < 0 ? -1 : 1, v = Math.hypot(d.x, d.y, d.z), k = v > 1e-7 ? 2 * Math.atan2(v, d.w * s) / v * s / dt : 0;
      o.wx += (d.x * k - o.wx) * calm; o.wy += (d.y * k - o.wy) * calm; o.wz += (d.z * k - o.wz) * calm;
    } else {
      const far = Math.exp(-1.5 * dt), w = ease(dt, 1.7), top = 14, W = Math.hypot(o.wx, o.wy, o.wz), lid = W > top ? top / W : 1;
      o.vx *= far; o.vy *= far; o.vz *= far; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      o.wx = o.wx * lid + (sky.x * SPIN * slow - o.wx) * w; o.wy = o.wy * lid + (sky.y * SPIN * slow - o.wy) * w; o.wz = o.wz * lid + (sky.z * SPIN * slow - o.wz) * w;
      const n = Math.hypot(o.wx, o.wy, o.wz), a = n * dt / 2, k = n > 1e-6 ? Math.sin(a) / n : 0;
      const turn = setQ(tmp, o.wx * k, o.wy * k, o.wz * k, Math.cos(a)); mul(o.q, turn, o.q);
    }
    const moved = Math.hypot(o.x - o.lx, o.y - o.ly, o.z - o.lz) / dt + Math.hypot(o.wx, o.wy, o.wz) * o.size;
    o.lx = o.x; o.ly = o.y; o.lz = o.z; setQ(o.lq, o.q.x, o.q.y, o.q.z, o.q.w);

    // the projector: it is built from the beam up, flickers like a bad one, tears in one place, and comes apart at the end
    const built = smooth(o.t / 0.9), fade = Math.min(1, (LIFE - o.t) / 1.6), shaky = P.flicker && !K.still;
    o.dim -= dt; o.tear -= dt;
    if (shaky && random() < dt * 1.6) o.dim = 0.045;
    if (shaky && random() < dt * 1.8) { o.tear = 0.07; o.tearY = rand(-0.9, 0.9); o.tearX = rand(-0.14, 0.14); }
    const a = 0.8 * fade * (o.dim > 0 ? 0.4 : 1), { lines, far } = solid(o.kind), R = o.size, w = 1.5 * PX * P.rayWidth * o.S, lid = -1.05 + 2.1 * built;
    for (let n = 0; n < lines.length; n++) {
      const p = lines[n]; let x = 0, y = 0, z = 0;
      for (let i = 0; i < p.length; i += 3) {
        const torn = o.tear > 0 && Math.abs(p[i + 1] - o.tearY) < 0.13 ? o.tearX : 0, v = spin(o.q, p[i] + torn, p[i + 1], p[i + 2]), nx = o.x + v.x * R, ny = o.y + v.y * R, nz = o.z + v.z * R;
        if (i && (built >= 1 || (p[i + 1] + p[i - 2]) / 2 < lid)) K.live(x, y, z, nx, ny, nz, w, o.h + (p[i + 2] + p[i - 1]) * 25 + n * 3, a, 0.6);
        x = nx; y = ny; z = nz;
      }
    }
    if (!o.held && P.medium !== 'ink') beam(o, a, built);
    // 🔥 swung or thrown, its corners write
    const hot = moved > 0.45 * o.S && built >= 1;
    if (hot || o.hot) for (let i = 0; i < TRACERS; i++) {
      const v = spin(o.q, far[i][0], far[i][1], far[i][2]), x = o.x + v.x * R, y = o.y + v.y * R, z = o.z + v.z * R, l = o.lines[i];
      if (!hot) K.finish(l);
      else { if (!o.hot) K.begin(l, x, y, z, o.S); K.draw(l, x, y, z, w * 1.3, o.h + i * 24, Math.min(0.6, moved / o.S * 0.4) * fade, 0.4); K.tail(l); }
    }
    o.hot = hot ? 1 : 0;
    return true;
  }
  function beam(o, a, built) {
    const R = o.size, ex = o.x - sky.x * R * 1.6, ey = o.y - sky.y * R * 1.6, ez = o.z - sky.z * R * 1.6, up = 0.8 * R * Math.min(1, built * 2);
    for (let i = 0; i < 7; i++) {
      const v = K.around(sky.x, sky.y, sky.z, i / 7 * TAU + o.t * 0.25, 0);
      K.live(ex, ey, ez, ex + v.x * 0.55 * up + sky.x * up, ey + v.y * 0.55 * up + sky.y * up, ez + v.z * 0.55 * up + sky.z * up, 0.0022 * o.S, o.h, a * 0.16, 0);
    }
    K.glow(ex, ey, ez, 0.018 * o.S, o.h, a);
  }
  return {
    cast, nearest, grip, pools: { holos },
    grab(x, y, z) { if (!Number.isFinite(x + y + z)) return null; const o = nearest(x, y, z); return o && grip(o, x, y, z); },
    step(dt) { holos.step(step1, dt, K); }
  };
}
