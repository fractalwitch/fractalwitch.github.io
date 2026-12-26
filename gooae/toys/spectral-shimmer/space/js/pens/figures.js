// 🌀 The pens that draw figures: halo rings, combed comets, Lissajous knots, a harmonograph with three axes, lightning.
import { TAU, PX, clamp, ease, makeFrame, turnFrame, makePool, makeLine, basis } from './kit.js';

const RATIOS = [[1, 2], [2, 3], [3, 4], [3, 5], [5, 4], [1, 3]];
const THIRD = { '1:2': 3, '2:3': 1, '3:4': 1, '3:5': 2, '5:4': 3, '1:3': 2 };   // the depth axis: coprime to both, so the knot never lies flat
const SWINGS = [[2, 3], [3, 4], [1, 2], [3, 2], [2, 5], [4, 5], [1, 3], [3, 5]];

export function makeFigures(K) {
  const { P, rand, random, sky } = K, o2 = { ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0 }, at = { x: 0, y: 0, z: 0 };

  /** How fast an endless beam runs: it has to close its figure while the exposure still holds the start of it. */
  const beam = (fast) => clamp(2.6 * TAU / (P.hold ? 60 : P.trail), 11, fast) * P.lissaSpeed * K.pace * (K.still ? 0.5 : 1);

  // ---- halo: loose rings, scribbled one after the other on a tilted plane ----
  const rings = makePool(60, () => ({ x: 0, y: 0, z: 0, ax: 1, ay: 0, az: 0, bx: 0, by: 1, bz: 0, rx: 0, ry: 0, start: 0, sweep: 0, wait: 0, dur: 1, wob: 0, ph: 0, h: 0, w: 0, t: 0, u: 0, S: 1, line: makeLine(), m: 0 }));
  function ringAt(r, u) {
    const th = r.start + r.sweep * u, k = 1 + r.wob * Math.sin(5 * th + r.ph), a = Math.cos(th) * r.rx * k, b = Math.sin(th) * r.ry * k;
    at.x = r.x + r.ax * a + r.bx * b; at.y = r.y + r.ay * a + r.by * b; at.z = r.z + r.az * a + r.bz * b; return at;
  }
  /** Rings of radius R about c, square to the unit normal n. */
  function halo(x, y, z, nx, ny, nz, R, hue, width = 1, S = 1) {
    for (let k = 0; k < 6; k++) {
      const r = rings.take(K.mark); if (!r) break;
      // every ring leans its own way: a scribble has depth
      const n = K.around(nx, ny, nz, rand(0, TAU), Math.PI / 2 - rand(0, 0.17)); basis(o2, n.x, n.y, n.z);
      const q = rand(0, TAU), c = Math.cos(q), s = Math.sin(q);
      r.x = x; r.y = y; r.z = z; r.ax = o2.ax * c + o2.bx * s; r.ay = o2.ay * c + o2.by * s; r.az = o2.az * c + o2.bz * s;
      r.bx = o2.bx * c - o2.ax * s; r.by = o2.by * c - o2.ay * s; r.bz = o2.bz * c - o2.az * s;
      r.rx = R * rand(0.86, 1.12); r.ry = R * rand(0.84, 1.14); r.start = rand(0, TAU); r.sweep = rand(TAU * 0.8, TAU * 1.1) * (random() < 0.5 ? 1 : -1);
      r.wait = k * 0.07; r.dur = rand(0.45, 0.8) * (K.still ? 2 : 1); r.wob = rand(0.01, 0.05); r.ph = rand(0, TAU);
      r.h = K.hueOf(hue + k * 55, r.ax, r.ay, r.az, 0); r.w = rand(1.4, 3) * PX * P.rayWidth * width * S; r.t = 0; r.u = 0; r.S = S;
      const p = ringAt(r, 0); K.begin(r.line, p.x, p.y, p.z, S * Math.max(1, R / 0.25));
    }
    basis(o2, nx, ny, nz);
    const { ax, ay, az, bx, by, bz } = o2;
    for (let j = K.sparkCount(26); j > 0; j--) {
      const a = rand(0, TAU), c = Math.cos(a), s = Math.sin(a), dx = ax * c + bx * s, dy = ay * c + by * s, dz = az * c + bz * s;
      K.spark(x + dx * R, y + dy * R, z + dz * R, dx, dy, dz, rand(0.03, 0.2), K.hueOf(hue + a / TAU * 360, dx, dy, dz, 0), rand(0.008, 0.016), rand(0.6, 1.3), S);
    }
  }
  function stepRing(r, dt) {
    r.t += dt; if (r.t < r.wait) return true;
    const U = Math.min(1, (r.t - r.wait) / r.dur), n = Math.max(1, Math.ceil((U - r.u) * Math.abs(r.sweep) / 0.07));
    let p = null;
    for (let i = 1; i <= n; i++) { const u = r.u + (U - r.u) * i / n; p = ringAt(r, u); K.draw(r.line, p.x, p.y, p.z, r.w, r.h + u * 120, 0.8, 0.5); }
    r.u = U;
    if (U < 1) { K.tail(r.line); K.glow(p.x, p.y, p.z, 0.014 * r.S, r.h + U * 120, 0.8); return true; }
    K.finish(r.line); return false;
  }

  // ---- comet: a rope of hairs on springs that chases the hand; let go and it sweeps on into a hook ----
  const HAIRS = 7;
  const hair = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, a: 0, k: 0, c: 0, w: 0, line: makeLine() });
  const comets = makePool(16, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, frame: makeFrame(), roll: 0, h: 0, w: 1, S: 1, free: false, t: 0, curl: 0, kx: 0, ky: 1, kz: 0, hairs: Array.from({ length: HAIRS }, hair), m: 0 }));
  function comet(x, y, z, hue, S) {
    const c = comets.take(K.mark); if (!c) return null;
    c.x = x; c.y = y; c.z = z; c.vx = c.vy = c.vz = 0; c.frame.set = false; c.roll = rand(0, TAU); c.h = hue; c.w = 1; c.S = S; c.free = false; c.t = 0; c.curl = 0;
    for (let i = 0; i < HAIRS; i++) {
      const q = c.hairs[i];
      q.x = x; q.y = y; q.z = z; q.vx = q.vy = q.vz = 0; q.r = i ? rand(0.007, 0.024) * S : 0; q.a = i / (HAIRS - 1) * TAU; q.k = rand(70, 170); q.c = rand(9, 15);
      q.w = (i ? rand(1.3, 2.6) : 3.6) * PX * P.rayWidth * S; K.begin(q.line, x, y, z, S);
    }
    return c;
  }
  /** The hand has jumped: the hairs go with it instead of drawing a line across the room. */
  function cometJump(c, x, y, z) {
    const dx = x - c.x, dy = y - c.y, dz = z - c.z; c.x = x; c.y = y; c.z = z;
    for (const q of c.hairs) { K.finish(q.line); q.x += dx; q.y += dy; q.z += dz; K.begin(q.line, q.x, q.y, q.z, c.S); }
  }
  function letCometGo(c) {
    c.free = true; c.t = 0; c.curl = rand(2, 3.5) * (random() < 0.5 ? -1 : 1);
    const v = Math.hypot(c.vx, c.vy, c.vz);
    if (v > 1e-4) { const k = K.around(c.vx / v, c.vy / v, c.vz / v, rand(0, TAU), 0); c.kx = k.x; c.ky = k.y; c.kz = k.z; }
  }
  function stepComet(c, dt) {
    if (c.free) {
      c.t += dt;
      // the free end turns about its own axis and also drifts along it, so the hook is a piece of a spiral
      const w = c.curl * dt, cs = Math.cos(w), sn = Math.sin(w), { kx, ky, kz, vx, vy, vz } = c, d = Math.exp(-1.6 * dt);
      c.vx = (vx * cs + (ky * vz - kz * vy) * sn + kx * dt * 0.12 * c.S) * d; c.vy = (vy * cs + (kz * vx - kx * vz) * sn + ky * dt * 0.12 * c.S) * d; c.vz = (vz * cs + (kx * vy - ky * vx) * sn + kz * dt * 0.12 * c.S) * d;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    }
    const sp = Math.hypot(c.vx, c.vy, c.vz), go = sp / c.S, f = c.frame;
    if (go > 0.04) { turnFrame(f, c.vx / sp, c.vy / sp, c.vz / sp, 14 * dt); c.roll += go * dt * 7; }
    c.h += go * dt / PX * P.spectral;
    const fade = c.free ? clamp(1 - c.t / 1.1, 0, 1) : 1, n = Math.ceil(dt / 0.005), h = dt / n;
    for (let i = 0; i < HAIRS; i++) {
      const q = c.hairs[i], a = q.a + c.roll, ca = Math.cos(a) * q.r, sa = Math.sin(a) * q.r;
      const tx = c.x + f.nx * ca + f.bx * sa, ty = c.y + f.ny * ca + f.by * sa, tz = c.z + f.nz * ca + f.bz * sa;
      const hue = K.hueOf(c.h + (i - 3) * 7, f.tx, f.ty, f.tz, go, Math.sin(c.h * 0.02 + i * 2)), w = q.w * c.w * (0.5 + 0.5 * fade);
      for (let s = 0; s < n; s++) {
        q.vx += ((tx - q.x) * q.k - q.vx * q.c) * h; q.vy += ((ty - q.y) * q.k - q.vy * q.c) * h; q.vz += ((tz - q.z) * q.k - q.vz * q.c) * h;
        q.x += q.vx * h; q.y += q.vy * h; q.z += q.vz * h;
      }
      K.draw(q.line, q.x, q.y, q.z, w, hue, 0.8 * fade, i ? 0.5 : 0.8);
      if (c.free && fade <= 0) K.finish(q.line); else K.tail(q.line);
    }
    return !(c.free && c.t > 1.1);
  }

  // ---- beams that turn with the wrist ----
  const axes = () => ({ xx: 1, xy: 0, xz: 0, yx: 0, yy: 1, yz: 0, zx: 0, zy: 0, zz: 1 });
  /** Eases a figure's axes toward (x, y), keeps them square. k = 1 sets them. */
  function face(f, xx, xy, xz, yx, yy, yz, k) {
    let ax = f.xx + (xx - f.xx) * k, ay = f.xy + (xy - f.xy) * k, az = f.xz + (xz - f.xz) * k, L = Math.hypot(ax, ay, az);
    if (L < 1e-3) { ax = xx; ay = xy; az = xz; L = 1; }
    ax /= L; ay /= L; az /= L;
    let bx = f.yx + (yx - f.yx) * k, by = f.yy + (yy - f.yy) * k, bz = f.yz + (yz - f.yz) * k, d = ax * bx + ay * by + az * bz;
    bx -= d * ax; by -= d * ay; bz -= d * az; L = Math.hypot(bx, by, bz);
    if (L < 1e-3) { basis(o2, ax, ay, az); bx = o2.ax; by = o2.ay; bz = o2.az; L = 1; }
    f.xx = ax; f.xy = ay; f.xz = az; f.yx = bx /= L; f.yy = by /= L; f.yz = bz /= L; f.zx = ay * bz - az * by; f.zy = az * bx - ax * bz; f.zz = ax * by - ay * bx;
  }
  const place = (f, x, y, z, a, b, c) => { at.x = x + f.xx * a + f.yx * b + f.zx * c; at.y = y + f.xy * a + f.yy * b + f.zy * c; at.z = z + f.xz * a + f.yz * b + f.zz * c; return at; };

  // ---- Lissajous: x = R sin(at + d), y = R sin(bt), z = R sin(ct + e). It grows out of the pen, follows it, falls back into it ----
  const lissas = makePool(6, () => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, f: axes(), hand: axes(), a: 1, b: 2, c: 3, d: 0, e: 0, t: 0, R: 0, h: 0, w: 1, S: 1, grow: 0, free: false, left: Infinity, line: makeLine(), m: 0 }));
  const knot = (L) => { const R = L.R * L.grow; return place(L.f, L.x, L.y, L.z, R * Math.sin(L.a * L.t + L.d), R * 0.9 * Math.sin(L.b * L.t), R * 0.9 * Math.sin(L.c * L.t + L.e)); };
  function lissa(hand, hue, left = Infinity) {
    const L = lissas.take(K.mark); if (!L) return null;
    const r = P.lissaRatio === 'auto' ? RATIOS[Math.floor(random() * RATIOS.length)] : RATIOS.find((q) => q.join(':') === P.lissaRatio) || RATIOS[0];
    L.x = L.tx = hand.x; L.y = L.ty = hand.y; L.z = L.tz = hand.z; L.a = r[0]; L.b = r[1]; L.c = THIRD[r.join(':')]; L.d = rand(0, TAU); L.e = rand(0, TAU); L.t = rand(0, TAU);
    L.R = 0.21 * P.rayLen * hand.S; L.h = hue; L.w = 1; L.S = hand.S; L.grow = 0; L.free = false; L.left = left;
    face(L.f, hand.rx, hand.ry, hand.rz, hand.ux, hand.uy, hand.uz, 1); face(L.hand, hand.rx, hand.ry, hand.rz, hand.ux, hand.uy, hand.uz, 1);
    K.begin(L.line, L.x, L.y, L.z, L.S); return L;
  }
  function lissaTo(L, hand, jumped) {
    L.tx = hand.x; L.ty = hand.y; L.tz = hand.z; L.w = hand.width; face(L.hand, hand.rx, hand.ry, hand.rz, hand.ux, hand.uy, hand.uz, 1);
    if (jumped) { K.finish(L.line); L.x = L.tx; L.y = L.ty; L.z = L.tz; const p = knot(L); K.begin(L.line, p.x, p.y, p.z, L.S); }
  }
  function stepLissa(L, dt) {
    L.left -= dt; if (L.left <= 0) L.free = true;
    const was = L.grow, now = L.free ? Math.max(0, was - dt / 0.7) : Math.min(1, was + dt / 0.4), go = beam(24) * dt, n = clamp(Math.ceil(go * Math.max(L.a, L.b, L.c) / 0.08), 1, 48);
    const x0 = L.x, y0 = L.y, z0 = L.z, k = ease(dt, 0.085), w = 1.7 * PX * P.rayWidth * L.w * L.S;
    face(L.f, L.hand.xx, L.hand.xy, L.hand.xz, L.hand.yx, L.hand.yy, L.hand.yz, ease(dt, 0.16));
    // the centre glides inside the step too: at 30 fps the beam would otherwise jerk from figure to figure
    for (let i = 1; i <= n; i++) {
      const u = i / n; L.x = x0 + (L.tx - x0) * k * u; L.y = y0 + (L.ty - y0) * k * u; L.z = z0 + (L.tz - z0) * k * u; L.grow = was + (now - was) * u;
      L.t += go / n; L.d += dt * 0.3 / n; L.e += dt * 0.19 / n;
      const px = L.line.px, py = L.line.py, pz = L.line.pz, p = knot(L);
      L.h += Math.hypot(p.x - px, p.y - py, p.z - pz) / L.S / PX * P.spectral * 0.25;
      K.draw(L.line, p.x, p.y, p.z, w, K.hueOf(L.h, L.f.xx, L.f.xy, L.f.xz, 3 * L.grow, Math.sin(L.t)), 0.85, 0.7);
    }
    if (L.grow > 0.5) for (let s = K.sparkCount(6 * dt); s > 0; s--) { const p = knot(L), v = K.anywhere(); K.spark(p.x, p.y, p.z, v.x, v.y, v.z, rand(0.02, 0.08), K.hueOf(L.h, v.x, v.y, v.z, 0), rand(0.006, 0.012), rand(0.3, 0.8), L.S); }
    if (L.free && L.grow <= 0) { K.finish(L.line); return false; }
    K.tail(L.line); K.glow(L.line.px, L.line.py, L.line.pz, 0.016 * L.S, L.h, 0.8); return true;
  }

  // ---- harmonograph: two damped pendulums on each of three axes. Pull them back from the pivot, let go, watch them die down ----
  const pend = () => ({ f: 1, p: 0, d: 0, w: 1 });
  const harmos = makePool(6, () => ({ x: 0, y: 0, z: 0, f: axes(), R: 0, tR: 0, q: [pend(), pend(), pend(), pend(), pend(), pend()], h: 0, w: 1, S: 1, t: 0, tau: 0, free: false, line: makeLine(), m: 0 }));
  function sum(H, i) { const a = H.q[i], b = H.q[i + 1]; return (a.w * Math.exp(-a.d * H.tau) * Math.sin(a.f * H.t + a.p) + b.w * Math.exp(-b.d * H.tau) * Math.sin(b.f * H.t + b.p)) / 1.5; }
  const bob = (H) => place(H.f, H.x, H.y, H.z, H.R * sum(H, 0), H.R * sum(H, 2), H.R * 0.8 * sum(H, 4));
  function harmo(x, y, z, hue, S) {
    const H = harmos.take(K.mark); if (!H) return null;
    const r = SWINGS[Math.floor(random() * SWINGS.length)], dz = 0.012 + P.harmDrift * 0.05, third = Math.abs(r[0] - r[1]) || 1;
    const set = (i, f, w, spread) => { const q = H.q[i]; q.f = f + rand(-dz, dz); q.p = rand(0, TAU); q.d = P.harmDamp * rand(1 - spread, 1 + spread); q.w = w; };
    set(0, r[0], 1, 0.2); set(1, r[1], 0.5, 0.5); set(2, r[1], 1, 0.2); set(3, r[0], 0.5, 0.5); set(4, third, 1, 0.2); set(5, r[0], 0.4, 0.5);
    H.x = x; H.y = y; H.z = z; H.R = H.tR = 0; H.h = hue; H.w = 1; H.S = S; H.t = rand(0, TAU); H.tau = 0; H.free = false; K.begin(H.line, x, y, z, S); return H;
  }
  /** Pulls the pendulums from their pivot to p: the pull is the figure's long axis and its size. */
  function pull(H, x, y, z, ux, uy, uz) {
    const dx = x - H.x, dy = y - H.y, dz = z - H.z, d = Math.hypot(dx, dy, dz); H.tR = Math.min(d, 1.4 * H.S);
    if (d > 0.012 * H.S) face(H.f, dx / d, dy / d, dz / d, ux, uy, uz, 1);
  }
  function letHarmoGo(H) { if (H.tR < 0.04 * H.S) H.tR = 0.25 * P.rayLen * H.S; H.free = true; }
  function stepHarmo(H, dt) {
    const slow = K.still ? 0.5 : 1, R0 = H.R, R1 = R0 + (H.tR - R0) * ease(dt, 0.1), go = beam(20) * dt;
    const fastest = Math.max(H.q[0].f, H.q[1].f, H.q[4].f), n = clamp(Math.ceil(go * fastest / 0.08), 1, 48), w = 1.35 * PX * P.rayWidth * H.w * H.S;
    let fade = 1;
    for (let i = 1; i <= n; i++) {
      H.t += go / n; if (H.free) H.tau += dt * slow / n; H.R = R0 + (R1 - R0) * i / n;
      let env = 0; for (const q of H.q) env = Math.max(env, Math.exp(-q.d * H.tau));
      fade = clamp((env - 0.06) / 0.6, 0, 1);                  // it dims while it shrinks, or its end piles up into a white knot
      const px = H.line.px, py = H.line.py, pz = H.line.pz, p = bob(H);
      H.h += Math.hypot(p.x - px, p.y - py, p.z - pz) / H.S / PX * P.spectral * 0.2;
      if (H.R > 0.004 * H.S) K.draw(H.line, p.x, p.y, p.z, w, K.hueOf(H.h, H.f.xx, H.f.xy, H.f.xz, 3 * fade, Math.sin(H.t)), 0.72 * fade, 0.45);
      else K.begin(H.line, p.x, p.y, p.z, H.S);
    }
    if (H.R > 0.03 * H.S) for (let s = K.sparkCount(5 * dt * fade); s > 0; s--) { const p = bob(H), v = K.anywhere(); K.spark(p.x, p.y, p.z, v.x, v.y, v.z, rand(0.02, 0.06), K.hueOf(H.h, v.x, v.y, v.z, 0), rand(0.005, 0.011), rand(0.3, 0.7), H.S); }
    if (H.free && (fade <= 0 || H.tau > 40)) { K.finish(H.line); return false; }
    K.tail(H.line); K.glow(H.line.px, H.line.py, H.line.pz, 0.014 * H.S, H.h, 0.8 * fade); return true;
  }

  // ---- 🔥 lightning: midpoint displacement round a chord. The offsets are zero at both ends, so a bolt ends where it should, always ----
  const TOP = 64, jolt = () => new Float32Array((TOP + 1) * 3);
  /** Fills offsets (along b1, b2 and the chord, for a chord of length 1). Nodes of the first `keep` halvings stay: a restrike uses the old channel. */
  function crack(J, keep = 0) {
    let size = 0.28 * P.jag, level = 0;
    if (!keep) J[0] = J[1] = J[2] = J[TOP * 3] = J[TOP * 3 + 1] = J[TOP * 3 + 2] = 0;
    for (let s = TOP; s > 1; s >>= 1, level++, size *= 0.6) {
      if (level < keep) continue;
      for (let i = s >> 1; i < TOP; i += s) for (let c = 0; c < 3; c++) J[i * 3 + c] = (J[(i - (s >> 1)) * 3 + c] + J[(i + (s >> 1)) * 3 + c]) / 2 + rand(-1, 1) * size * (c < 2 ? 0.8 : 0.35);
    }
  }
  const fork = jolt();
  /** Draws a cracked chord from a to b in `n` pieces with put (K.pen or K.live). Thinner toward the end by `taper`. */
  function trace(put, J, ax, ay, az, bx, by, bz, n, w, h, a, core, taper, seed) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); if (L < 1e-4) return;
    basis(o2, dx / L, dy / L, dz / L);
    let px = ax, py = ay, pz = az;
    for (let i = 1; i <= n; i++) {
      const j = Math.round(i * TOP / n), u = j / TOP, p = J[j * 3] * L, q = J[j * 3 + 1] * L, r = u + J[j * 3 + 2];
      const x = i === n ? bx : ax + dx * r + o2.ax * p + o2.bx * q, y = i === n ? by : ay + dy * r + o2.ay * p + o2.by * q, z = i === n ? bz : az + dz * r + o2.az * p + o2.bz * q;
      const k = 1 - taper * u;
      put(px, py, pz, x, y, z, w * k, h + u * 18, a * k, core, seed); px = x; py = y; pz = z;
    }
  }
  const bolts = makePool(16, () => ({ ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, h: 0, w: 0, S: 1, J: jolt(), hits: 0, many: 0, wait: 0, m: 0 }));
  const boltHue = (hue) => (P.colorLaw === 'path' ? 250 + ((hue % 80) + 80) % 80 : K.hueOf(hue, 0, 1, 0, 1.6));
  const cuts = (L, S) => { const n = L / S / 0.035; return n > 40 ? 64 : n > 18 ? 32 : n > 7 ? 16 : 8; };
  function strike(b, a) {
    const dx = b.bx - b.ax, dy = b.by - b.ay, dz = b.bz - b.az, L = Math.hypot(dx, dy, dz), n = cuts(L, b.S), seed = random();
    trace(K.pen, b.J, b.ax, b.ay, b.az, b.bx, b.by, b.bz, n, b.w * a, b.h, a, 1, 0, seed);
    forks(b.J, b.ax, b.ay, b.az, b.bx, b.by, b.bz, b.w * a, b.h, a, 7.5 * P.branch * a, b.S, seed);
  }
  /** `many` forks (on average) leave a cracked chord, each its own way in space, and never come back to it. */
  function forks(J, ax, ay, az, bx, by, bz, w, h, a, many, S, seed) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); if (L < 0.02 * S) return;
    for (let k = K.count(many); k > 0; k--) {
      const j = Math.floor(rand(0.08, 0.8) * TOP), u = j / TOP, r = u + J[j * 3 + 2]; basis(o2, dx / L, dy / L, dz / L);
      const p = J[j * 3] * L, q = J[j * 3 + 1] * L, x = ax + dx * r + o2.ax * p + o2.bx * q, y = ay + dy * r + o2.ay * p + o2.by * q, z = az + dz * r + o2.az * p + o2.bz * q;
      const v = K.around(dx / L, dy / L, dz / L, rand(0, TAU), rand(0.75, 1.3)), len = L * rand(0.14, 0.42) * (1 - u * 0.75);
      crack(fork); trace(K.pen, fork, x, y, z, x + v.x * len, y + v.y * len, z + v.z * len, len / S > 0.45 ? 16 : 8, w * 0.62, h + 25, a * 0.95, 0.7, 0.72, seed);
    }
  }
  /** A bolt from a to b that strikes `hits` times down the same channel. One flash only, at the first. */
  function bolt(ax, ay, az, bx, by, bz, hue, power, hits, S = 1) {
    const b = bolts.take(K.mark); if (!b) return;
    b.ax = ax; b.ay = ay; b.az = az; b.bx = bx; b.by = by; b.bz = bz; b.h = hue; b.w = 3.4 * power * PX * P.rayWidth * S; b.S = S; b.many = b.hits = hits; b.wait = 0; crack(b.J);
    K.flash(bx, by, bz, 0.12 * power * S, 0.3); K.flash(ax, ay, az, 0.045 * power * S, 0.25);
  }
  function stepBolt(b, dt) {
    b.wait -= dt; if (b.wait > 0) return true;
    strike(b, b.many === b.hits ? 0.95 : 0.55); crack(b.J, 4); b.wait = K.still ? 0.35 : 0.075;
    return --b.hits > 0;
  }
  /** Out of the sky, down to the pen. */
  function skyStrike(x, y, z, hue, S = 1) {
    const h = boltHue(hue), v = K.anywhere(), up = 2.6 * S, k = 0.8 * S;
    bolt(x + sky.x * up + v.x * k, y + sky.y * up + v.y * k, z + sky.z * up + v.z * k, x, y, z, h, 1.25, 3, S);
    spray(x, y, z, h, 22, S, true);
  }
  function spray(x, y, z, h, n, S, upward) {
    for (let i = K.sparkCount(n); i > 0; i--) {
      const v = K.anywhere(), s = upward && v.x * sky.x + v.y * sky.y + v.z * sky.z < 0 ? -1 : 1;
      K.spark(x, y, z, v.x * s, v.y * s, v.z * s, rand(0.12, 0.5), h + rand(-30, 30), rand(0.006, 0.014), rand(0.4, 1), S);
    }
  }
  const plasma = () => ({ J: jolt(), jag: 0, keep: 0, seed: 0 });
  /** The arc that hangs between two points while the trigger is held: alive every frame, and printed on the film every so often. */
  function arc(q, dt, ax, ay, az, bx, by, bz, hue, width, S) {
    const L = Math.hypot(bx - ax, by - ay, bz - az); if (L < 0.032 * S) return;
    q.jag -= dt; q.keep -= dt;
    if (q.jag <= 0) { crack(q.J, q.keep <= 0 ? 0 : 2); q.jag = K.still ? 0.4 : 0.085; q.seed = random(); }
    const n = Math.min(32, cuts(L, S)), w = 1.5 * PX * P.rayWidth * width * S;
    trace(K.live, q.J, ax, ay, az, bx, by, bz, n, w * 1.3, hue, 0.9, 1, 0, q.seed);
    if (q.keep <= 0) {
      q.keep = clamp((P.hold ? 8 : P.trail) * 0.045, 0.09, 0.4) * (K.still ? 3 : 1);
      trace(K.pen, q.J, ax, ay, az, bx, by, bz, n, w, hue, 0.6, 0.8, 0, q.seed); forks(q.J, ax, ay, az, bx, by, bz, w, hue, 0.6, 1.1 * P.branch, S, q.seed);
    }
    K.glow(bx, by, bz, 0.03 * S, hue, 0.7); K.glow(ax, ay, az, 0.02 * S, hue, 0.6);
  }

  return {
    halo, comet, cometJump, letCometGo, lissa, lissaTo, harmo, pull, letHarmoGo, bolt, boltHue, skyStrike, spray, plasma, arc,
    pools: { rings, comets, lissas, harmos, bolts },
    step(dt) { comets.step(stepComet, dt, K); lissas.step(stepLissa, dt, K); harmos.step(stepHarmo, dt, K); bolts.step(stepBolt, dt, K); rings.step(stepRing, dt, K); }
  };
}
