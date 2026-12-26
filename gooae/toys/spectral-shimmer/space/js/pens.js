// 🌀 Spectral Shimmer · Space: thirteen pens of light. A hand comes in, pieces of light go out to the film.
// Pure: no three.js, no DOM. Everything is in the space of the painting, in metres.
//
//   pens/kit.js      colour laws, the adaptive line, rays, sparks, flashes, the piece budget
//   pens/figures.js  halo, comet, Lissajous, harmonograph, lightning
//   pens/holo.js     the seven solids
//   pens/wild.js     tide, bloom, mycelium, light well
//
// Every frame: down/move/up for the hands, then step(dt) once, then film.step(). What is still moving is shown with film.live(),
// and that happens in step() only.
import { TAU, PX, clamp, ease, smooth, makeFrame, turnFrame, makeLine, makeKit, basis } from './pens/kit.js';
import { makeFigures } from './pens/figures.js';
import { makeHolos } from './pens/holo.js';
import { makeWild } from './pens/wild.js';

const JUMP = 0.6, STEP = 0.005, TAP = 0.03;     // metres of the hand's own room

export function makePens({ P, film, random = Math.random }) {
  const K = makeKit({ P, film, random }), F = makeFigures(K), H = makeHolos(K), W = makeWild(K), { rand } = K;
  const strokes = new Map(), shows = [], marks = [], groups = [K, F, H, W];
  let serial = 0, clock = 0;

  /** Everything begun from here on belongs to one stroke, for undo: every piece of light is written with this number. */
  function mark() { K.mark = ++serial; marks.push(serial); if (marks.length > 64) marks.shift(); return serial; }

  // ---- the hand ----
  /** Takes over what can be used of a hand. Directions that are missing or not a direction are made up; a position that is no position is refused. */
  function read(s, h) {
    if (!h || !Number.isFinite(h.x + h.y + h.z)) return false;
    let dx = +h.dx, dy = +h.dy, dz = +h.dz, L = Math.hypot(dx, dy, dz);
    if (!(L > 1e-4 && L < Infinity)) { dx = 0; dy = 0; dz = -1; L = 1; }
    dx /= L; dy /= L; dz /= L;
    let ux = +h.ux, uy = +h.uy, uz = +h.uz; if (!Number.isFinite(ux + uy + uz)) { ux = 0; uy = 1; uz = 0; }
    let rx = dy * uz - dz * uy, ry = dz * ux - dx * uz, rz = dx * uy - dy * ux; L = Math.hypot(rx, ry, rz);
    if (L < 1e-3) { const b = basis({}, dx, dy, dz); rx = b.ax; ry = b.ay; rz = b.az; L = 1; }
    rx /= L; ry /= L; rz /= L;
    s.x = h.x; s.y = h.y; s.z = h.z; s.dx = dx; s.dy = dy; s.dz = dz; s.rx = rx; s.ry = ry; s.rz = rz;
    s.ux = ry * dz - rz * dy; s.uy = rz * dx - rx * dz; s.uz = rx * dy - ry * dx;
    s.width = 0.35 + 1.05 * clamp(Number.isFinite(h.press) ? h.press : 0.62, 0, 1);
    s.S = h.size > 0 && h.size < Infinity ? h.size : 1;
    return true;
  }

  // ---- the path: a curve through the hand's samples, so a fast stroke is round at 72 samples a second ----
  function pathStart(s) {
    s.ax = s.bx = s.x; s.ay = s.by = s.y; s.az = s.bz = s.z; s.dab = 0; s.qx = s.x; s.qy = s.y; s.qz = s.z; s.tx = s.dx; s.ty = s.dy; s.tz = s.dz; s.mx = s.my = s.mz = 0; s.run = 0; s.curve = false;
  }
  /** One more sample. The curve is always one sample behind, because it has to know where it goes next. */
  function pathTo(s, x, y, z, ink) {
    const dx = x - s.bx, dy = y - s.by, dz = z - s.bz, d = Math.hypot(dx, dy, dz); if (d < STEP * s.S) return;
    if (s.curve) {
      // the direction in b, from the chord before it and the chord after it, each weighing by how near it is
      const p = s.dab, k = 1 / (p + d), vx = ((s.bx - s.ax) / p * d + dx / d * p) * k, vy = ((s.by - s.ay) / p * d + dy / d * p) * k, vz = ((s.bz - s.az) / p * d + dz / d * p) * k;
      bend(s, s.mx, s.my, s.mz, vx, vy, vz, ink); s.mx = vx; s.my = vy; s.mz = vz;
    } else { s.mx = dx / d; s.my = dy / d; s.mz = dz / d; s.curve = true; }
    s.ax = s.bx; s.ay = s.by; s.az = s.bz; s.bx = x; s.by = y; s.bz = z; s.dab = d;
  }
  /** The curve from a to b with unit directions m and n at its ends, in steps short enough to look round. */
  function bend(s, mx, my, mz, nx, ny, nz, ink) {
    const D = s.dab, cos = mx * nx + my * ny + mz * nz, n = clamp(Math.ceil(Math.max(D / (0.022 * s.S), Math.acos(clamp(cos, -1, 1)) / 0.12)), 1, 24);
    for (let i = 1; i <= n; i++) {
      const u = i / n, u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = (u3 - 2 * u2 + u) * D, c = 3 * u2 - 2 * u3, e = (u3 - u2) * D;
      const x = a * s.ax + b * mx + c * s.bx + e * nx, y = a * s.ay + b * my + c * s.by + e * ny, z = a * s.az + b * mz + c * s.bz + e * nz, vx = x - s.qx, vy = y - s.qy, vz = z - s.qz, d = Math.hypot(vx, vy, vz);
      if (d < 1e-6) continue;
      s.qx = x; s.qy = y; s.qz = z; s.tx = vx / d; s.ty = vy / d; s.tz = vz / d; s.run += d; ink(s, x, y, z, d / s.S);
    }
  }
  /** The stroke is over: the last bit, up to the last sample and on to where the hand really is. */
  function pathEnd(s, ink) {
    pathTo(s, s.x, s.y, s.z, ink);
    if (s.curve) { const d = s.dab; bend(s, s.mx, s.my, s.mz, (s.bx - s.ax) / d, (s.by - s.ay) / d, (s.bz - s.az) / d, ink); s.curve = false; }
  }
  /** From the end of the curve to the pen's tip, for this frame only. */
  const bridge = (s, w, a, c) => {
    const l = s.line;
    if (s.curve) { K.live(s.qx, s.qy, s.qz, s.bx, s.by, s.bz, w, s.out, a, c, l.seed); K.live(s.bx, s.by, s.bz, s.x, s.y, s.z, w, s.out, a, c, l.seed); }
    else K.live(s.qx, s.qy, s.qz, s.x, s.y, s.z, w, s.out, a, c, l.seed);
  };
  const wobble = (s) => Math.sin(s.run * 21 / s.S + s.ph);
  const hueNow = (s) => (s.out = K.hueOf(s.hue, s.tx, s.ty, s.tz, s.speed, wobble(s)));

  // ---- burst: a ball of rays, long along the pen's right hand ----
  function burst(x, y, z, r, scale, hue, many = 1, S = 1) {
    const k = scale * S, n = Math.round((K.still ? 28 : 46) * P.rayRate * many) || 0, hy = Math.hypot(r.x, r.y, r.z) || 1, rx = r.x / hy, ry = r.y / hy, rz = r.z / hy;
    for (let i = 0; i < n; i++) {
      let v; if (rand(0, 1) < 0.4) { const s = rand(0, 1) < 0.5 ? 1 : -1; v = K.around(rx * s, ry * s, rz * s, rand(0, TAU), Math.PI / 2 - rand(0, 0.38)); } else v = K.anywhere();
      const dx = v.x, dy = v.y, dz = v.z, along = Math.abs(dx * rx + dy * ry + dz * rz);
      const len = (0.07 + 0.12 * rand(0, 1) + 0.24 * along ** 3 * rand(0, 1)) * k * P.rayLen, h = P.colorLaw === 'path' ? hue + rand(-90, 90) : K.hueOf(hue, dx, dy, dz, len * 9);
      K.ray(x, y, z, dx, dy, dz, len, rand(1.6, 4.2) * PX * k * P.rayWidth, h, rand(0.3, 0.7), rand(0.004, 0.016) * k);
    }
    for (let i = Math.round(6 * many * Math.min(1, P.rayRate)); i > 0; i--) {
      const s = i % 2 ? 1 : -1, v = K.around(rx * s, ry * s, rz * s, rand(0, TAU), Math.PI / 2 - rand(0, 0.05)), dx = v.x, dy = v.y, dz = v.z;
      K.ray(x, y + rand(-0.008, 0.008) * k, z, dx, dy, dz, rand(0.2, 0.4) * k * P.rayLen, rand(1.5, 4) * PX * k * P.rayWidth, K.hueOf(hue + rand(-40, 40), dx, dy, dz, 1.8), rand(0.35, 0.6), 0.002 * k, 'taper');
    }
    for (let i = K.sparkCount(30 * many); i > 0; i--) { const v = K.anywhere(), sp = rand(0.12, 0.65) * scale; K.spark(x, y, z, v.x, v.y, v.z, sp, K.hueOf(hue + rand(0, 360), v.x, v.y, v.z, sp * 3), rand(0.008, 0.018), rand(0.6, 1.3), S); }
    K.flash(x, y, z, 0.085 * k, 0.35);
  }

  // ---- 🔥 the thirteen ----
  // down(s): the trigger goes in. move(s, d): the hand went d metres. hold(s, dt): every frame while held. up(s, tap): it lets go. drop(s): it is taken
  // away in the middle (the tool changed): what lives is let go, nothing new starts. jump(s, dx, dy, dz): the tracking leapt.
  const freshLine = (s) => { pathStart(s); K.begin(s.line, s.x, s.y, s.z, s.S); };
  const streakWidth = (s) => clamp(2 + s.speed * 2.5, 2, 10) * PX * P.rayWidth * s.width * s.S;
  function streakInk(s, x, y, z, d) {
    s.hue += d / PX * P.spectral;
    K.draw(s.line, x, y, z, streakWidth(s), hueNow(s), 0.9, 0.9);
    for (let n = K.count(d * 64 * P.rayRate * K.thrift * (K.still ? 0.5 : 1)); n > 0; n--) {
      const v = K.around(s.tx, s.ty, s.tz, rand(0, TAU), rand(-0.7, 0.7));
      K.ray(x, y, z, v.x, v.y, v.z, (0.038 + Math.min(0.24, s.speed * 0.13) * rand(0, 1)) * P.rayLen * s.S, rand(1.5, 4.2) * PX * P.rayWidth * s.width * s.S, K.hueOf(s.hue + rand(-30, 30), v.x, v.y, v.z, s.speed), rand(0.25, 0.55), 0.003 * s.S);
    }
    for (let n = K.sparkCount(d * 32); n > 0; n--) {
      const v = K.around(-s.tx, -s.ty, -s.tz, rand(0, TAU), rand(0.2, 1.4));
      K.spark(x, y, z, v.x, v.y, v.z, rand(0.06, 0.25) + s.speed * 0.08, K.hueOf(s.hue + rand(-40, 40), v.x, v.y, v.z, s.speed), rand(0.006, 0.015), rand(0.5, 1.2), s.S);
    }
  }
  const vineInk = (s, x, y, z, d) => {
    s.hue += d / PX * P.spectral;
    K.draw(s.line, x, y, z, 1.6 * PX * P.rayWidth * s.width * s.S, s.out = K.hueOf(s.hue + s.off, s.tx, s.ty, s.tz, 0.8, wobble(s)), 0.5, 0.25);
  };
  const line = (ink, w, a, c) => ({
    down: freshLine, move: (s) => pathTo(s, s.x, s.y, s.z, ink), hold(s) { K.tail(s.line); bridge(s, w(s), a, c); },
    up(s) { pathEnd(s, ink); K.finish(s.line); }, drop(s) { pathEnd(s, ink); K.finish(s.line); }, jump(s) { K.finish(s.line); freshLine(s); }
  });
  const thin = (s) => 1.6 * PX * P.rayWidth * s.width * s.S, asLine = line(streakInk, streakWidth, 0.9, 0.9), asVine = line(vineInk, thin, 0.5, 0.25);

  // the coil: a helix that hangs on a frame carried along the path. Its radius opens from the pen and closes back into it
  const TURN = 56, R0 = 0.026;                   // radians per metre of path
  function coilPoint(s, x, y, z, open) {
    const f = s.frame, R = (R0 + Math.min(0.036, s.speed * 0.016)) * P.rayLen * s.S * open; s.R += (R - s.R) * 0.12;
    const r = Math.min(s.R, R0 * 3 * P.rayLen * s.S * open), c = Math.cos(s.turned) * r, q = Math.sin(s.turned) * r, w = (2.6 + Math.min(3, s.speed * 1.4)) * PX * P.rayWidth * s.width * s.S;
    s.cx = x + f.nx * c + f.bx * q; s.cy = y + f.ny * c + f.by * q; s.cz = z + f.nz * c + f.bz * q;
    K.draw(s.line, s.cx, s.cy, s.cz, w, hueNow(s), 0.88, 0.8, 0.32);
    // a second thread on the other side, thin and pale: the eye reads the depth of the screw from the pair
    K.draw(s.twin, x - f.nx * c * 0.8 - f.bx * q * 0.8, y - f.ny * c * 0.8 - f.by * q * 0.8, z - f.nz * c * 0.8 - f.bz * q * 0.8, w * 0.42, s.out + 60, 0.5, 0.5, 0.48);
  }
  function coilInk(s, x, y, z, d) {
    const wind = TURN * (0.45 + 0.55 * K.pace), n = Math.max(1, Math.ceil(d * wind / 0.2)), x0 = x - s.tx * d * s.S, y0 = y - s.ty * d * s.S, z0 = z - s.tz * d * s.S;
    for (let i = 1; i <= n; i++) {
      const u = i / n; s.turned += d * wind / n; s.hue += d / n / PX * P.spectral; s.open += d / n;
      turnFrame(s.frame, s.tx, s.ty, s.tz, 0.16); coilPoint(s, x0 + (x - x0) * u, y0 + (y - y0) * u, z0 + (z - z0) * u, 1 - Math.exp(-s.open / 0.05));
    }
    for (let k = K.sparkCount(d * 12); k > 0; k--) { const v = K.anywhere(); K.spark(s.cx, s.cy, s.cz, v.x + K.sky.x, v.y + K.sky.y, v.z + K.sky.z, rand(0.05, 0.14), s.out, rand(0.007, 0.014), rand(0.4, 0.9), s.S); }
  }
  const coilStart = (s) => { pathStart(s); s.frame.set = false; s.turned = 0; s.open = 0; s.R = 0; s.cx = s.x; s.cy = s.y; s.cz = s.z; K.begin(s.line, s.x, s.y, s.z, s.S); K.begin(s.twin, s.x, s.y, s.z, s.S); };
  function coilEnd(s) {
    pathEnd(s, coilInk);
    if (s.open > 0.01) {
      const n = 18, x = s.x, y = s.y, z = s.z, whole = s.speed;
      for (let i = 1; i <= n; i++) { const u = i / n, go = 0.055 * s.S * u; s.turned += 0.36; s.R *= 0.93; s.speed = whole * (1 - u); coilPoint(s, x + s.tx * go, y + s.ty * go, z + s.tz * go, 1 - smooth(u)); }
    }
    K.finish(s.line); K.finish(s.twin);
  }

  const reach = (s) => Math.hypot(s.x - s.sx, s.y - s.sy, s.z - s.sz);
  const shift = (s, dx, dy, dz) => { s.sx += dx; s.sy += dy; s.sz += dz; };
  /**
   * The plane a halo lies in holds the pull, and leans 35 degrees about it out of the plane that is square to the pen: turning the wrist
   * tips the ring. (A plane through the pen itself would show whoever aims it nothing but the ring's edge.)
   */
  function haloPlane(s) {
    const px = s.x - s.sx, py = s.y - s.sy, pz = s.z - s.sz, d = Math.hypot(px, py, pz);
    let nx = s.dx, ny = s.dy, nz = s.dz;
    if (d > TAP * s.S) {
      const ex = px / d, ey = py / d, ez = pz / d, side = Math.hypot(ey * s.dz - ez * s.dy, ez * s.dx - ex * s.dz, ex * s.dy - ey * s.dx);
      let ax = s.dx, ay = s.dy, az = s.dz; if (side < 0.2) { ax = s.ux; ay = s.uy; az = s.uz; }              // pulled along the pen: the ring stands on end
      const q = ax * ex + ay * ey + az * ez; ax -= q * ex; ay -= q * ey; az -= q * ez; const L = Math.hypot(ax, ay, az), c = 0.82 / L, k = 0.57 / L;
      nx = ax * c + (ey * az - ez * ay) * k; ny = ay * c + (ez * ax - ex * az) * k; nz = az * c + (ex * ay - ey * ax) * k;
    }
    s.nx = nx; s.ny = ny; s.nz = nz; return s;
  }
  const LIME = 70, ring = { ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0 };

  const tools = {
    streak: { ...asLine,
      down(s) { freshLine(s); for (let k = K.sparkCount(8); k > 0; k--) { const v = K.anywhere(); K.spark(s.x, s.y, s.z, v.x, v.y, v.z, 0.1, K.hueOf(s.hue + rand(0, 240), v.x, v.y, v.z, 0.5), 0.012, 0.5, s.S); } },
      up(s) { asLine.up(s); if (s.speed > 1.45) burst(s.x, s.y, s.z, { x: s.rx, y: s.ry, z: s.rz }, 0.6, s.hue, 0.6, s.S); }
    },
    burst: { ...asVine,
      down(s) { freshLine(s); s.off = 0; s.acc = 0; burst(s.x, s.y, s.z, { x: s.rx, y: s.ry, z: s.rz }, 1, s.hue, 1, s.S); },
      move(s, d) { asVine.move(s); s.acc += d; if (s.acc > 0.17) { s.acc = 0; burst(s.x, s.y, s.z, { x: s.rx, y: s.ry, z: s.rz }, 0.45, s.hue, 0.3 * K.thrift, s.S); } }
    },
    halo: {
      down(s) { s.nx = s.dx; s.ny = s.dy; s.nz = s.dz; }, jump: shift,
      hold(s) {
        // a dashed ring in the air shows what will come
        haloPlane(s); basis(ring, s.nx, s.ny, s.nz); const R = Math.max(0.055 * s.S, reach(s)), n = 22;
        for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
          const a = (i + k * 0.28) / n * TAU + clock * 0.4, b = a + 0.28 / n * TAU, c = Math.cos(a) * R, q = Math.sin(a) * R, e = Math.cos(b) * R, g = Math.sin(b) * R;
          K.live(s.sx + ring.ax * c + ring.bx * q, s.sy + ring.ay * c + ring.by * q, s.sz + ring.az * c + ring.bz * q, s.sx + ring.ax * e + ring.bx * g, s.sy + ring.ay * e + ring.by * g, s.sz + ring.az * e + ring.bz * g, 0.003 * s.S, LIME, 0.65, 0.3);
        }
        K.glow(s.sx, s.sy, s.sz, 0.014 * s.S, LIME, 0.8);
      },
      up(s) { haloPlane(s); F.halo(s.sx, s.sy, s.sz, s.nx, s.ny, s.nz, Math.max(0.055 * s.S, reach(s)), s.hue, s.peak, s.S); }
    },
    coil: { down: coilStart, move: (s) => pathTo(s, s.x, s.y, s.z, coilInk), hold(s) { K.tail(s.line); K.tail(s.twin); if (s.open > 0) K.glow(s.line.px, s.line.py, s.line.pz, 0.012 * s.S, s.out, 0.6); }, up: coilEnd, drop: coilEnd, jump(s) { K.finish(s.line); K.finish(s.twin); coilStart(s); } },
    comet: {
      down(s) { s.live = F.comet(s.x, s.y, s.z, s.hue, s.S); }, jump(s) { if (s.live) F.cometJump(s.live, s.x, s.y, s.z); },
      hold(s, dt) {
        const c = s.live; if (!c) return; c.x = s.x; c.y = s.y; c.z = s.z; c.vx = s.vx; c.vy = s.vy; c.vz = s.vz; c.w = s.width; s.out = c.hairs[0].line.h || c.h;
        if (s.speed > 0.9) for (let n = K.sparkCount(26 * dt); n > 0; n--) { const q = 1 / (s.speed * s.S), v = K.around(-s.vx * q, -s.vy * q, -s.vz * q, rand(0, TAU), rand(0.7, 1.5)); K.spark(s.x, s.y, s.z, v.x, v.y, v.z, 0.19, K.hueOf(c.h, v.x, v.y, v.z, s.speed), rand(0.006, 0.013), rand(0.4, 0.9), s.S); }
      },
      up(s) { if (s.live) F.letCometGo(s.live); }, drop(s) { if (s.live) F.letCometGo(s.live); }
    },
    lissa: {
      down(s) { s.live = F.lissa(s, s.hue); }, move(s) { if (s.live) F.lissaTo(s.live, s, false); }, jump(s) { if (s.live) F.lissaTo(s.live, s, true); },
      hold(s) { if (s.live) s.out = s.live.h; }, up(s) { if (s.live) s.live.free = true; }, drop(s) { if (s.live) s.live.free = true; }
    },
    harmo: {
      down(s) { s.live = F.harmo(s.x, s.y, s.z, s.hue, s.S); },
      jump(s, dx, dy, dz) { shift(s, dx, dy, dz); const L = s.live; if (L) { K.finish(L.line); L.x += dx; L.y += dy; L.z += dz; K.begin(L.line, s.x, s.y, s.z, s.S); } },
      move(s) { if (s.live) F.pull(s.live, s.x, s.y, s.z, s.ux, s.uy, s.uz); },
      hold(s) {
        if (!s.live) return; s.out = s.live.h; s.live.w = s.width; const d = reach(s); if (d < 0.015 * s.S) return;
        // the string from the pivot to the hand
        const n = clamp(Math.round(d / (0.022 * s.S)), 2, 30);
        for (let i = 0; i < n; i++) { const u = i / n, v = u + 0.42 / n, x = s.x - s.sx, y = s.y - s.sy, z = s.z - s.sz; K.live(s.sx + x * u, s.sy + y * u, s.sz + z * u, s.sx + x * v, s.sy + y * v, s.sz + z * v, 0.0024 * s.S, LIME, 0.6, 0.3); }
        K.glow(s.sx, s.sy, s.sz, 0.012 * s.S, LIME, 0.8); K.glow(s.x, s.y, s.z, 0.02 * s.S, LIME, 0.6);
      },
      up(s) { if (s.live) F.letHarmoGo(s.live); }, drop(s) { if (s.live) F.letHarmoGo(s.live); }
    },
    bolt: {
      down(s) { s.plasma ||= F.plasma(); s.plasma.jag = s.plasma.keep = 0; s.out = F.boltHue(s.hue); }, jump: shift,
      hold(s, dt) { s.hue += s.speed * dt * 40; s.out = F.boltHue(s.hue); F.arc(s.plasma, dt, s.sx, s.sy, s.sz, s.x, s.y, s.z, s.out, s.width, s.S); },
      up(s) {
        const h = F.boltHue(s.hue); if (reach(s) < 0.04 * s.S) { F.skyStrike(s.sx, s.sy, s.sz, s.hue, s.S); return; }
        F.bolt(s.sx, s.sy, s.sz, s.x, s.y, s.z, h, 1.2, 3, s.S); F.spray(s.x, s.y, s.z, h, 16, s.S, false);
      }
    },
    holo: {
      down(s) {
        let o = H.nearest(s.x, s.y, s.z); const R = 0.16 * P.rayLen * s.S;
        if (!o) { const k = R * 1.5; o = H.cast(s.x + s.dx * k, s.y + s.dy * k, s.z + s.dz * k, R, s.hue, s.S, s.dx, s.dz); }
        s.out = o.h; s.live = H.grip(o, s.x, s.y, s.z); s.live.point(s);
      },
      move(s) { s.live.point(s); }, jump(s) { s.live.point(s); }, up(s) { s.live.release(); }, drop(s) { s.live.release(); }
    },
    tide: {
      down(s) { W.pulls.push(s); W.pour(s.x, s.y, s.z, 34, s.hue, 0, 0, 0, s.S); },
      jump() {}, move(s, d) { s.hue += d / PX * P.spectral; W.pour(s.x, s.y, s.z, d * 70 * P.sparks * K.thrift, s.hue, s.vx * 0.2, s.vy * 0.2, s.vz * 0.2, s.S); },
      hold(s, dt) { s.out = K.hueOf(s.hue, s.dx, s.dy, s.dz, s.speed, 0); W.pour(s.x, s.y, s.z, 27 * dt * P.sparks * K.thrift, s.hue += 14 * dt, 0, 0, 0, s.S); },
      up(s) { tools.tide.drop(s); W.burstTide(s.x, s.y, s.z, s.S); K.flash(s.x, s.y, s.z, 0.05 * s.S, 0.3, s.out, 0.5); },
      drop(s) { const i = W.pulls.indexOf(s); if (i >= 0) W.pulls.splice(i, 1); }
    },
    bloom: { ...asVine,
      down(s) { freshLine(s); s.off = 120; s.acc = 0; },
      move(s, d) { asVine.move(s); s.acc += d; if (s.acc > 0.18 / (0.15 + 0.85 * K.thrift)) { s.acc = 0; W.plant(s.x, s.y, s.z, rand(0.065, 0.11) * P.rayLen * s.S, s.hue, -s.dx, -s.dy, -s.dz, s.width * 0.8, s.S); } },
      up(s, tap) { asVine.up(s); if (tap) W.plant(s.x, s.y, s.z, 0.2 * P.rayLen * s.S, s.hue, -s.dx, -s.dy, -s.dz, s.peak, s.S); }
    },
    myco: { ...asVine,
      down(s) { freshLine(s); s.off = 0; s.acc = 0; for (let k = 0; k < 3; k++) { const v = K.anywhere(); W.sprout(s.x, s.y, s.z, v.x, v.y, v.z, s.hue, 1, 1, s.S); } },
      move(s, d) { asVine.move(s); s.acc += d; if (s.acc > 0.045 / (0.2 + 0.8 * K.thrift)) { s.acc = 0; const v = K.around(s.tx, s.ty, s.tz, rand(0, TAU), Math.PI / 2 - rand(0.9, 1.6)); W.sprout(s.x, s.y, s.z, v.x, v.y, v.z, s.hue, 1, s.width, s.S); } },
      up(s, tap) { asVine.up(s); if (tap) spread(s.x, s.y, s.z, s.hue, s.S); }
    },
    warp: {
      down(s) { s.acc = 0; s.welled = false; }, move(s, d) { s.hue += d / PX * P.spectral; s.acc += d * 22; }, jump() {},
      hold(s, dt) {
        s.out = P.colorLaw === 'path' ? 50 : K.hueOf(s.hue, s.dx, s.dy, s.dz, s.speed, 0);
        if (s.age < 0.35 && s.far < TAP) return;
        // drawn along, it leaves a well where it began: light without anything to bend round is only a bundle of sticks
        if (!s.welled && s.far >= TAP * 2) { s.welled = true; if (!W.wellNear(s.sx, s.sy, s.sz, 0.6 * s.S)) W.well(s.sx, s.sy, s.sz, s.S); }
        // held, it is a lamp: light leaves the way the pen points, and a little the way the hand goes
        s.acc = Math.min(s.acc + 15 * dt, 6); const q = 0.35 / (1 + s.speed) / s.S;
        while (s.acc >= 1) {
          s.acc--; const v = K.anywhere(); let x = s.dx + s.vx * q + v.x * 0.16, y = s.dy + s.vy * q + v.y * 0.16, z = s.dz + s.vz * q + v.z * 0.16; const L = Math.hypot(x, y, z);
          if (rand(0, 1) < K.thrift + 0.2) W.fire(s.x, s.y, s.z, x / L, y / L, z / L, s.hue, s.width, s.S);
        }
      },
      up(s, tap) { if (tap && s.age < 0.45) { W.well(s.x, s.y, s.z, s.S); W.front(s.x, s.y, s.z, s.dx, s.dy, s.dz, s.S); } }
    }
  };
  function spread(x, y, z, hue, S) { for (let m = 0; m < 6; m++) { const c = 1 - (m + 0.5) / 3, a = m * 2.39996 + rand(-0.3, 0.3), r = Math.sqrt(1 - c * c); W.sprout(x, y, z, Math.cos(a) * r, c, Math.sin(a) * r, hue, 0, 1, S); } }

  // ---- strokes ----
  const makeStroke = () => ({ line: makeLine(), twin: makeLine(), frame: makeFrame(), tip: { x: 0, y: 0, z: 0, hue: 0, power: 0 }, plasma: null });
  const spare = [];
  function close(id, s, clean) {
    strokes.delete(id); const T = tools[s.tool], was = K.mark; K.mark = s.m;
    if (clean) { T.up?.(s, s.far < TAP); if (s.far < 0.012 && ['streak', 'coil', 'comet'].includes(s.tool)) K.glint(s.x, s.y, s.z, 0.016 * s.S, s.out, 0.9); } else T.drop?.(s);
    K.mark = was; s.live = null; spare.push(s);
  }
  function down(id, hand) {
    const old = strokes.get(id); if (old) close(id, old, false);
    if (strokes.size >= 12) return;
    const s = spare.pop() || makeStroke(); if (!read(s, hand)) { spare.push(s); return; }
    s.tool = tools[P.tool] ? P.tool : 'streak'; const there = s.tool === 'holo' && H.nearest(s.x, s.y, s.z);
    s.own = !there; s.m = there ? K.mark = there.m : mark();                      // taking hold of a hologram makes nothing, so there is nothing of it to undo
    s.sx = s.x; s.sy = s.y; s.sz = s.z; s.hue = rand(0, 360); s.out = K.hueOf(s.hue, s.dx, s.dy, s.dz, 0, 0); s.ph = rand(0, TAU);
    s.age = s.far = s.speed = s.vx = s.vy = s.vz = s.wx = s.wy = s.wz = s.power = 0; s.acc = 0; s.off = 0; s.live = null; s.peak = Math.max(0.6, s.width); s.nx = s.ny = s.nz = 0; pathStart(s);
    strokes.set(id, s); tools[s.tool].down(s);
  }
  function move(id, hand) {
    const s = strokes.get(id); if (!s) return;
    if (s.tool !== P.tool) { close(id, s, false); return; }
    const x = s.x, y = s.y, z = s.z; if (!read(s, hand)) return;
    const dx = s.x - x, dy = s.y - y, dz = s.z - z, d = Math.hypot(dx, dy, dz) / s.S, T = tools[s.tool]; K.mark = s.m; s.peak = Math.max(s.peak, s.width);
    if (d > JUMP) { s.wx = s.wy = s.wz = s.vx = s.vy = s.vz = s.speed = 0; T.jump(s, dx, dy, dz); return; }
    if (d < 1e-5) { if (s.live) T.move?.(s, 0); return; }
    s.far = Math.max(s.far, reach(s) / s.S); s.wx += dx; s.wy += dy; s.wz += dz; T.move?.(s, d);
  }
  function up(id) { const s = strokes.get(id); if (s) close(id, s, s.tool === P.tool); }

  // ---- cast: one flourish ----
  /** Tools that are a gesture get a hand of their own for a moment: a loop through the air in front of the caller. */
  function cast(hand) {
    const s = makeStroke(); if (!read(s, hand)) return;
    const { x, y, z, S } = s, h = rand(0, 360), tool = P.tool, own = ['streak', 'coil', 'comet', 'tide', 'harmo'].includes(tool);
    if (own) { if (shows.length < 4) { const id = 'cast' + ++serial; shows.push({ id, s, t: 0, long: tool === 'harmo' ? 0.7 : tool === 'tide' ? 1.8 : 1.3 }); down(id, s); } return; }
    mark();
    switch (tool) {
      case 'halo': { const v = K.around(s.dx, s.dy, s.dz, rand(0, TAU), Math.PI / 2 - rand(0.2, 0.9)); F.halo(x, y, z, v.x, v.y, v.z, 0.2 * P.rayLen * S, h, 1, S); break; }
      case 'holo': H.cast(x, y, z, 0.18 * P.rayLen * S, h, S, s.dx, s.dz); break;
      case 'bolt': F.skyStrike(x, y, z, h, S); break;
      case 'lissa': F.lissa(s, h, 2.4); break;
      case 'bloom': W.plant(x - K.sky.x * 0.2 * S, y - K.sky.y * 0.2 * S, z - K.sky.z * 0.2 * S, 0.2 * P.rayLen * S, h, -s.dx, -s.dy, -s.dz, 1, S); break;
      case 'myco': spread(x, y, z, h, S); break;
      case 'warp': W.well(x, y, z, S); W.front(x, y, z, s.dx, s.dy, s.dz, S); break;
      default: burst(x, y, z, { x: s.rx, y: s.ry, z: s.rz }, 1, h, 1, S);
    }
  }
  const hand = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, ux: 0, uy: 0, uz: 0, press: 0.62, size: 1 };
  function stepShow(o, dt) {
    o.t += dt; const s = o.s, k = Math.min(1, o.t / o.long); if (!strokes.has(o.id)) return false;
    const pull = strokes.get(o.id).tool === 'harmo', th = (k * k * (1.6 - 0.6 * k)) * TAU, q = 1 - (1 - k) * (1 - k);
    const a = pull ? 0.24 * q : 0.3 * Math.sin(th), b = pull ? 0.1 * q : 0.17 * Math.sin(2 * th), c = pull ? 0 : 0.16 * (Math.cos(th) - 1);
    hand.x = s.x + (s.rx * a + s.ux * b - s.dx * c) * s.S; hand.y = s.y + (s.ry * a + s.uy * b - s.dy * c) * s.S; hand.z = s.z + (s.rz * a + s.uz * b - s.dz * c) * s.S;
    hand.dx = s.dx; hand.dy = s.dy; hand.dz = s.dz; hand.ux = s.ux; hand.uy = s.uy; hand.uz = s.uz; hand.press = 0.25 + 0.55 * Math.sin(Math.PI * k); hand.size = s.S;
    move(o.id, hand); if (k >= 1) { up(o.id); return false; }
    return true;
  }

  // ---- the frame ----
  const stats = { rate: 0, fill: 0, coarse: 1, thrift: 1, strokes: 0, live: 0, wrote: 0, alive: 0 };
  function step(dt) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.06); clock += dt; K.account(dt);
    for (let i = shows.length - 1; i >= 0; i--) if (!stepShow(shows[i], dt)) shows.splice(i, 1);
    for (const [id, s] of strokes) {
      if (s.tool !== P.tool) { close(id, s, false); continue; }
      const k = ease(dt, 0.06), q = 1 / dt; s.age += dt;
      s.vx += (s.wx * q - s.vx) * k; s.vy += (s.wy * q - s.vy) * k; s.vz += (s.wz * q - s.vz) * k; s.wx = s.wy = s.wz = 0; s.speed = Math.hypot(s.vx, s.vy, s.vz) / s.S;
      s.power += (clamp((0.45 + s.speed * 0.5) * s.width, 0, 1) - s.power) * ease(dt, 0.08);
      K.mark = s.m; tools[s.tool].hold?.(s, dt);
      K.glow(s.x, s.y, s.z, (0.009 + 0.007 * s.power) * s.S, s.out, 0.65);        // the pen itself shines, also while it waits
    }
    F.step(dt); H.step(dt); W.step(dt); K.step(dt);
    let alive = 0; for (const g of groups) for (const n in g.pools) alive += g.pools[n].n;
    stats.rate = K.rate; stats.fill = K.fill; stats.coarse = K.coarse; stats.thrift = K.thrift; stats.strokes = strokes.size; stats.live = K.lived; stats.wrote = K.total; stats.alive = alive;
  }

  /** Where light is being made. The same object every time for one stroke; null when that hand does not paint. */
  function tip(id) {
    const s = strokes.get(id); if (!s) return null; const o = s.tip;
    o.x = s.x; o.y = s.y; o.z = s.z; o.hue = K.lamp(s.out); o.power = s.power; return o;
  }
  function clear() { strokes.clear(); shows.length = 0; marks.length = 0; W.pulls.length = 0; for (const g of groups) for (const n in g.pools) g.pools[n].clear(); W.recount(); }
  /** Takes away one stroke: what it set going stops, and its light goes. False when nothing was left of it. */
  function forget(m) {
    let there = 0; const was = K.mark; K.mark = m;
    for (const [id, s] of strokes) if (s.m === m) { tools[s.tool].drop?.(s); s.live = null; strokes.delete(id); spare.push(s); there++; }
    for (const g of groups) for (const n in g.pools) there += g.pools[n].drop(m);
    W.recount(); K.mark = was; return !!film.undo(m) || there > 0;
  }
  /** One undo is one stroke: the one that is named, else the last of which anything can still be seen. Other hands' light stays, also what was written in between. */
  function undo(m) {
    if (m !== undefined) { const i = marks.indexOf(m); if (i >= 0) marks.splice(i, 1); return forget(m); }
    while (marks.length) if (forget(marks.pop())) return true;
    return false;
  }
  return { /** The number of the stroke this hand is painting, for undo(). 0 while it only holds a hologram that was there before, undefined when it paints nothing. */ stroke: (id) => { const s = strokes.get(id); return s && (s.own ? s.m : 0); }, down, move, up, cast, step, clear, undo, tip, stats, grabHolo: H.grab, sky: K.sky, get still() { return K.still; }, set still(v) { K.still = !!v; } };
}
