// 🌀 The pens that go on by themselves: a tide of sparks, flowers, mycelium, and light that bends round a well.
import { TAU, PX, clamp, makeFrame, turnFrame, makePool, makeLine, basis } from './kit.js';

export function makeWild(K) {
  const { P, rand, random, sky } = K, o2 = { ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0 }, at = { x: 0, y: 0, z: 0 };
  let t = 0;

  // ---- tide: sparks on a current that never piles up anywhere (it is the curl of a field), and a hand that swirls them ----
  const swarm = makePool(210, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, kx: 0, ky: 0, kz: 0, h: 0, j: 0, t: 0, life: 1, S: 1, line: makeLine(), m: 0 }));
  const pulls = [];                              // the hands that hold a tide now: { x, y, z, dx, dy, dz, S }
  function pour(x, y, z, n, hue, vx, vy, vz, S) {
    for (let i = K.count(n * (K.still ? 0.4 : 1)); i > 0; i--) {
      const s = swarm.take(K.mark); if (!s) return;
      let v = K.anywhere(); const f = rand(0.02, 0.15) * S, r = 0.012 * S;
      s.x = x + v.x * r; s.y = y + v.y * r; s.z = z + v.z * r; s.vx = v.x * f + vx; s.vy = v.y * f + vy; s.vz = v.z * f + vz;
      v = K.anywhere(); s.kx = v.x; s.ky = v.y; s.kz = v.z; s.h = hue + rand(-25, 25); s.j = rand(-1, 1); s.t = 0; s.life = rand(0.9, 2.4); s.S = S; K.begin(s.line, s.x, s.y, s.z, S);
    }
  }
  function stepDrop(s, dt) {
    s.t += dt;
    const S = s.S, n = Math.ceil(dt / 0.012), h = dt / n, c = 0.15 * P.tideCurrent * (K.still ? 0.5 : 1) * S;
    for (let i = 0; i < n; i++) {
      const x = s.x / S * 4.3, y = s.y / S * 4.3, z = s.z / S * 4.3;
      const cx = Math.sin(z + t * 0.25) + Math.cos(y * 1.3) + 0.5 * (Math.sin(z * 2.3) + Math.cos(y * 2.1 - t * 0.3)), cy = Math.sin(x * 1.1) + Math.cos(z - t * 0.2) + 0.5 * (Math.sin(x * 2.2 + t * 0.3) + Math.cos(z * 2.3)), cz = Math.sin(y) + Math.cos(x + t * 0.22) + 0.5 * (Math.sin(y * 2.1) + Math.cos(x * 2.4));
      let ax = (cx * c - s.vx) * 1.6, ay = (cy * c - s.vy) * 1.6, az = (cz * c - s.vz) * 1.6;
      for (const p of pulls) {
        const dx = p.x - s.x, dy = p.y - s.y, dz = p.z - s.z, r = Math.hypot(dx, dy, dz) + 0.002 * S, q = 1 - r / (0.5 * S); if (q <= 0) continue;
        // each spark circles about an axis near the pen's own, so together they make a ball of yarn and not a plate
        let kx = p.dx + s.kx * 0.75, ky = p.dy + s.ky * 0.75, kz = p.dz + s.kz * 0.75; const L = Math.hypot(kx, ky, kz) * r || 1; kx /= L; ky /= L; kz /= L;
        const go = 0.72 * q * (0.4 + q) * S, into = 0.2 * q * S / r, pull = 3.4 * q;
        ax += ((ky * dz - kz * dy) * go + dx * into - s.vx) * pull; ay += ((kz * dx - kx * dz) * go + dy * into - s.vy) * pull; az += ((kx * dy - ky * dx) * go + dz * into - s.vz) * pull;
        s.t += h * 0.4 * q;
      }
      s.vx += ax * h; s.vy += ay * h; s.vz += az * h; s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h;
    }
    if (s.t >= s.life) { K.finish(s.line); return false; }
    const v = Math.hypot(s.vx, s.vy, s.vz), sp = v / S, f = Math.sin(Math.PI * s.t / s.life);
    // speed lights it: slow sparks are embers, fast ones flare white
    K.draw(s.line, s.x, s.y, s.z, clamp(1 + sp * 2.4, 1, 3.2) * PX * P.rayWidth * S, K.hueOf(s.h, s.vx / (v || 1), s.vy / (v || 1), s.vz / (v || 1), sp * 3.6, s.j), (0.4 + Math.min(0.55, sp * 1.1)) * f, sp > 0.42 ? 0.8 : 0.2, 0.23, 0.08);
    K.tail(s.line); K.glow(s.x, s.y, s.z, 0.007 * S * P.rayWidth, s.line.h, f * 0.6);
    return true;
  }
  /** The hand lets go: all it held sprays outward. */
  function burstTide(x, y, z, S) {
    for (let i = 0; i < swarm.n; i++) { const s = swarm.a[i], dx = s.x - x, dy = s.y - y, dz = s.z - z, r = Math.hypot(dx, dy, dz) + 0.002 * S; if (r < 0.36 * S) { const k = 0.6 * S / r; s.vx += dx * k; s.vy += dy * k; s.vz += dz * k; s.life = Math.max(s.life, s.t + 0.9); } }
  }

  // ---- bloom: a stem climbs, leaves open, and a rose r = R cos(kθ) is drawn into a cup that faces whoever planted it ----
  const ROSES = [2, 3, 2.5, 4, 7 / 3, 5, 3.5], turns = (k) => (Number.isInteger(k) ? (k % 2 ? 0.5 : 1) : k % 1 === 0.5 ? 2 : 1.5) * TAU;
  const flowers = makePool(11, () => ({ x: 0, y: 0, z: 0, cx: 0, cy: 0, cz: 0, hx: 0, hy: 0, hz: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, nx: 0, ny: 0, nz: 0, R: 0, h: 0, k: 3, span: TAU, whorls: 1, whorl: 0, t: 0, u: 0, open: 0, leaf: 0, leaves: 2, w: 1, S: 1, stem: makeLine(), rose: makeLine(), heart: makeLine(), m: 0 }));
  /** Grows from p. The flower looks along (fx, fy, fz) and somewhat up. */
  function plant(x, y, z, R, hue, fx, fy, fz, width, S) {
    const f = flowers.take(K.mark); if (!f) return;
    const v = K.around(sky.x, sky.y, sky.z, rand(0, TAU), 0), lean = rand(0.1, 0.55), L = R * rand(1, 1.6), side = Math.sin(lean) * L, up = Math.cos(lean) * L;
    f.x = x; f.y = y; f.z = z; f.cx = x - v.x * side * 0.5 + sky.x * up * 0.55; f.cy = y - v.y * side * 0.5 + sky.y * up * 0.55; f.cz = z - v.z * side * 0.5 + sky.z * up * 0.55;
    f.hx = x + v.x * side + sky.x * up; f.hy = y + v.y * side + sky.y * up; f.hz = z + v.z * side + sky.z * up;
    let nx = fx * 0.8 + sky.x * 0.55 + v.x * 0.3, ny = fy * 0.8 + sky.y * 0.55 + v.y * 0.3, nz = fz * 0.8 + sky.z * 0.55 + v.z * 0.3, q = Math.hypot(nx, ny, nz);
    if (q < 0.05) { nx = sky.x; ny = sky.y; nz = sky.z; q = 1; }
    f.nx = nx /= q; f.ny = ny /= q; f.nz = nz /= q; basis(o2, nx, ny, nz);
    const a = rand(0, TAU), c = Math.cos(a), s = Math.sin(a);
    f.ax = o2.ax * c + o2.bx * s; f.ay = o2.ay * c + o2.by * s; f.az = o2.az * c + o2.bz * s; f.bx = o2.bx * c - o2.ax * s; f.by = o2.by * c - o2.ay * s; f.bz = o2.bz * c - o2.az * s;
    f.R = R; f.h = hue; f.k = ROSES[Math.floor(random() * ROSES.length)]; f.span = turns(f.k); f.whorls = f.k <= 3 && f.k !== 2.5 ? 2 : 1; f.whorl = 0; f.t = 0; f.u = 0; f.open = 0; f.leaves = R > 0.12 * S ? 3 : 1; f.leaf = 0; f.w = width * clamp(Math.sqrt(R / (0.2 * S)), 0.5, 1.2); f.S = S;
    K.begin(f.stem, x, y, z, S);
  }
  const stemAt = (f, u) => { const a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u; at.x = a * f.x + b * f.cx + c * f.hx; at.y = a * f.y + b * f.cy + c * f.hy; at.z = a * f.z + b * f.cz + c * f.hz; return at; };
  /** A petal curve: distance r from the middle at angle a, on a cup that rises with r. */
  const petal = (f, r, a, cup) => {
    const c = Math.cos(a) * r, s = Math.sin(a) * r, n = cup * r * r / f.R - 0.02 * f.R;
    at.x = f.hx + f.ax * c + f.bx * s + f.nx * n; at.y = f.hy + f.ay * c + f.by * s + f.ny * n; at.z = f.hz + f.az * c + f.bz * s + f.nz * n; return at;
  };
  /** A leaf: a small loop that leaves the stem and comes back to it, written at once. */
  function leaf(f, x, y, z, tx, ty, tz) {
    const v = K.around(tx, ty, tz, f.leaf * 2.4 + f.h, 0.55), L = f.R * rand(0.4, 0.6), vx = v.x, vy = v.y, vz = v.z, hue = K.hueOf(f.h + 105, vx, vy, vz, 0), w = 1.8 * PX * P.rayWidth * f.w * f.S;
    let sx = vy * tz - vz * ty, sy = vz * tx - vx * tz, sz = vx * ty - vy * tx; const q = 0.2 * L / (Math.hypot(sx, sy, sz) || 1); sx *= q; sy *= q; sz *= q;
    const n = 12; x += vx * 0.002; y += vy * 0.002; z += vz * 0.002; let px = x, py = y, pz = z;
    for (let i = 1; i <= n; i++) {
      const a = i / n * TAU, l = (1 - Math.cos(a)) / 2 * L, b = Math.sin(a) * (0.5 + 0.5 * Math.cos(a / 2) ** 2), sag = l * l / L * 0.35;
      const qx = x + vx * l + sx * b - sky.x * sag, qy = y + vy * l + sy * b - sky.y * sag, qz = z + vz * l + sz * b - sky.z * sag;
      K.pen(px, py, pz, qx, qy, qz, w, hue + i * 3, 0.62, 0.3, f.stem.seed); px = qx; py = qy; pz = qz;
    }
  }
  function stepFlower(f, dt) {
    const STEM = 0.6, ROSE = 1.7, w = PX * P.rayWidth * f.w * f.S, was = clamp(f.t / STEM, 0, 1);
    f.t += dt * (K.still ? 0.5 : 1);
    const u = clamp(f.t / STEM, 0, 1);
    if (was < 1) {
      const n = Math.max(1, Math.ceil((u - was) * 24));
      for (let i = 1; i <= n; i++) {
        const v = was + (u - was) * i / n, x0 = f.stem.px, y0 = f.stem.py, z0 = f.stem.pz, p = stemAt(f, v), x = p.x, y = p.y, z = p.z, d = Math.hypot(x - x0, y - y0, z - z0) || 1;
        K.draw(f.stem, x, y, z, (3.4 - v * 1.6) * w, K.hueOf(f.h + 120 + v * 20, 0, 1, 0, 0.8, 0), 0.9, 0.5);
        if (f.leaf < f.leaves && v > (f.leaf + 1) / (f.leaves + 1.6)) { leaf(f, x, y, z, (x - x0) / d, (y - y0) / d, (z - z0) / d); f.leaf++; }
      }
      if (u < 1) { K.tail(f.stem); K.glow(at.x, at.y, at.z, 0.016 * f.S, f.h, 0.8); return true; }
      K.finish(f.stem);
      let p = petal(f, f.R, 0, 0.45); K.begin(f.rose, p.x, p.y, p.z, f.S); p = petal(f, f.R * 0.48 * Math.cos(1.3), 0, 0.9); K.begin(f.heart, p.x, p.y, p.z, f.S);
    }
    const v = clamp((f.t - STEM) / ROSE, 0, 1), U = v * v * (3 - 2 * v) * f.span * f.whorls, n = Math.max(1, Math.ceil((U - f.u) * f.k / 0.07)), small = clamp(0.2 * f.S / f.R, 1, 1.7);
    for (let i = 1; i <= n; i++) {
      const th = f.u + (U - f.u) * i / n, inner = th > f.span ? 1 : 0;
      // few petals get a second whorl: smaller, steeper, and turned into the gaps of the first
      let p = petal(f, f.R * (1 - 0.3 * inner) * Math.cos(f.k * th), th + inner * Math.PI / (f.k === 2 ? 4 : 3), 0.45 + 0.4 * inner);
      if (inner !== f.whorl) { f.whorl = inner; K.finish(f.rose); K.begin(f.rose, p.x, p.y, p.z, f.S); }
      K.draw(f.rose, p.x, p.y, p.z, 2.6 * w, K.hueOf(f.h + th * 18, Math.cos(th), Math.sin(th), 0, 1.4, Math.sin(th * 2)), 0.88, 0.6, 0.2 * small);
      p = petal(f, f.R * 0.48 * Math.cos(f.k * th + 1.3), -th, 0.9);
      if (th <= f.span) K.draw(f.heart, p.x, p.y, p.z, 1.7 * w, K.hueOf(f.h + 60 - th * 10, Math.cos(th), Math.sin(th), 0, 2.2, Math.cos(th)), 0.75, 0.8, 0.26 * small);
    }
    f.u = U;
    if (v < 1) { K.tail(f.rose); K.tail(f.heart); K.glow(f.rose.px, f.rose.py, f.rose.pz, 0.014 * f.S, f.h, 0.8); return true; }
    K.finish(f.rose); K.finish(f.heart);
    // stamens, each with its grain of light, and a breath of pollen
    for (let i = 0; i < 6; i++) {
      const p = petal(f, f.R * 0.13, i / 6 * TAU, 0), x = p.x + f.nx * f.R * 0.3, y = p.y + f.ny * f.R * 0.3, z = p.z + f.nz * f.R * 0.3, h = K.hueOf(f.h + 40, 0, 1, 0, 0.6);
      K.pen(f.hx, f.hy, f.hz, x, y, z, w, h, 0.55, 0.3, f.rose.seed); K.glint(x, y, z, 0.012 * f.S * f.w, h, 0.9);
    }
    for (let i = K.sparkCount(7); i > 0; i--) { const q = K.anywhere(); K.spark(f.hx, f.hy, f.hz, f.nx + q.x * 0.6, f.ny + q.y * 0.6, f.nz + q.z * 0.6, rand(0.08, 0.25), f.h + rand(20, 70), rand(0.005, 0.01), rand(0.8, 1.6), f.S); }
    return false;
  }

  // ---- mycelium: hyphae wander and fork; when one is done growing a pulse runs home along it ----
  const PATH = 44, STRIDE = 0.012;
  const hyphae = makePool(150, () => ({ x: 0, y: 0, z: 0, f: makeFrame(), h: 0, gen: 0, w: 0, wide: 1, t: 0, life: 1, ph: 0, S: 1, path: new Float32Array(PATH * 3), n: 0, home: -1, speed: 0, line: makeLine(), m: 0 }));
  let growing = 0;
  function sprout(x, y, z, dx, dy, dz, hue, gen, width, S) {
    if (growing >= 72 || (gen > 1 && random() > K.thrift + 0.12)) return;
    const q = hyphae.take(K.mark); if (!q) return;
    x += dx * 0.002 * S; y += dy * 0.002 * S; z += dz * 0.002 * S;        // off the parent thread by a hair, or the film would take it for its next piece
    growing++; q.x = x; q.y = y; q.z = z; q.f.set = false; turnFrame(q.f, dx, dy, dz, 9); q.h = hue; q.gen = gen; q.wide = width; q.w = (2.5 - gen * 0.45) * PX * P.rayWidth * width * S;
    q.t = 0; q.life = rand(1.2, 2.6) * (1 - gen * 0.18); q.ph = rand(0, TAU); q.S = S; q.path[0] = x; q.path[1] = y; q.path[2] = z; q.n = 1; q.home = -1; q.speed = rand(0.45, 0.85); K.begin(q.line, x, y, z, S);
  }
  function stepHypha(q, dt) {
    if (q.home >= 0) return pulse(q, dt);
    q.t += dt; const f = q.f, S = q.S;
    if (q.t > q.life) { K.finish(q.line); growing--; q.home = q.n - 1; return q.n > 4; }
    // it feels its way: a random walk of its heading (its spread grows with √time, so frames do not matter) and a slow sway of its own
    const walk = 0.75 * Math.sqrt(dt) * 1.73, a = rand(-walk, walk) + Math.sin(t * 2.6 + q.ph) * 1.5 * dt, b = rand(-walk, walk) + Math.cos(t * 1.9 + q.ph * 2) * 1.5 * dt;
    let x = f.tx + f.nx * a + f.bx * b, y = f.ty + f.ny * a + f.by * b, z = f.tz + f.nz * a + f.bz * b; const L = Math.hypot(x, y, z); turnFrame(f, x / L, y / L, z / L, 1);
    const go = (0.112 + 0.064 * (1 - q.gen * 0.2)) * S * dt * (K.still ? 0.6 : 1), k = 1 - q.t / q.life;
    x = q.x += f.tx * go; y = q.y += f.ty * go; z = q.z += f.tz * go;
    K.draw(q.line, x, y, z, Math.max(0.0009 * S, q.w * (0.4 + 0.6 * k)), K.hueOf(q.h + q.gen * 18, f.tx, f.ty, f.tz, 0.5 + q.gen * 0.5, Math.sin(q.ph + q.t)), 0.6 + 0.3 * k, 0.35, 0.36, 0.07); K.tail(q.line);
    const e = (q.n - 1) * 3; if (q.n < PATH && Math.hypot(x - q.path[e], y - q.path[e + 1], z - q.path[e + 2]) > STRIDE * S) { q.path[e + 3] = x; q.path[e + 4] = y; q.path[e + 5] = z; q.n++; }
    if (q.gen < 4 && random() < dt * (0.6 + 2.2 * P.mycoBranch)) { const v = K.around(f.tx, f.ty, f.tz, rand(0, TAU), Math.PI / 2 - rand(0.5, 1.1)); sprout(x, y, z, v.x, v.y, v.z, q.h + rand(-20, 20), q.gen + 1, q.wide, S); }
    return true;
  }
  /** Only light that passes: nothing of it stays on the film, the thread is already there. */
  function pulse(q, dt) {
    q.home -= q.speed * dt / STRIDE; if (q.home <= 0) return false;
    const i = Math.floor(q.home), u = q.home - i, p = q.path, on = (j, c) => p[Math.min(j, q.n - 1) * 3 + c], hue = K.hueOf(q.h + 140, 0, 1, 0, 2, 0);
    const x = on(i, 0) + (on(i + 1, 0) - on(i, 0)) * u, y = on(i, 1) + (on(i + 1, 1) - on(i, 1)) * u, z = on(i, 2) + (on(i + 1, 2) - on(i, 2)) * u, w = 2 * PX * P.rayWidth * q.S;
    let px = x, py = y, pz = z;
    for (let k = 1; k <= 3; k++) { const j = i + k; if (j >= q.n) break; K.live(px, py, pz, p[j * 3], p[j * 3 + 1], p[j * 3 + 2], w * (1.1 - k * 0.25), hue, 0.8 - k * 0.2, 1 - k * 0.25, 0); px = p[j * 3]; py = p[j * 3 + 1]; pz = p[j * 3 + 2]; }
    K.glow(x, y, z, 0.011 * q.S, hue, 0.8);
    return true;
  }

  // ---- 💀 light well: rays of constant speed that bend, orbit and fall in. Blue going down, red climbing out ----
  const C = 0.62, BENDING = 0.0135, HOLE = 0.0145;
  const wells = makePool(4, () => ({ x: 0, y: 0, z: 0, t: 0, life: 9, S: 1, fa: makeFrame(), fb: makeFrame(), kx: 0, ky: 1, kz: 0, m: 0 }));
  const photons = makePool(130, () => ({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, h: 0, j: 0, t: 0, life: 1, S: 1, w: 1, line: makeLine(), m: 0 }));
  function well(x, y, z, S) {
    const w = wells.take(K.mark) || wells.a.reduce((a, b) => (b.t > a.t ? b : a)); w.m = K.mark;
    w.x = x; w.y = y; w.z = z; w.t = 0; w.S = S; w.fa.set = w.fb.set = false; let v = K.anywhere(); turnFrame(w.fa, v.x, v.y, v.z, 9); v = K.anywhere(); turnFrame(w.fb, v.x, v.y, v.z, 9); v = K.anywhere(); w.kx = v.x; w.ky = v.y; w.kz = v.z;
  }
  /** Is there a well within reach of p, one that will still be there when light arrives? */
  const wellNear = (x, y, z, reach) => { for (let i = 0; i < wells.n; i++) { const w = wells.a[i]; if (w.life - w.t > 1.5 && Math.hypot(w.x - x, w.y - y, w.z - z) < reach) return true; } return false; };
  function fire(x, y, z, dx, dy, dz, hue, width, S, life = rand(1.6, 3)) {
    const p = photons.take(K.mark); if (!p) return;
    p.x = x; p.y = y; p.z = z; p.dx = dx; p.dy = dy; p.dz = dz; p.h = hue; p.j = rand(-1, 1); p.t = 0; p.life = life; p.w = width; p.S = S; K.begin(p.line, x, y, z, S * 1.9);
  }
  /** A round front of light, sent across the view at a well: near rays fall in or whip round it, far ones only lean. */
  function front(x, y, z, dx, dy, dz, S) {
    const v = K.around(dx, dy, dz, rand(0, TAU), rand(-0.35, 0.35)), vx = v.x, vy = v.y, vz = v.z, n = 34, h = rand(0, 360), far = 0.72 * S; basis(o2, vx, vy, vz);
    for (let i = 0; i < n; i++) {
      const r = (0.022 + 0.27 * Math.sqrt(i / n)) * S, a = i * 2.39996, c = Math.cos(a) * r, s = Math.sin(a) * r;
      fire(x - vx * far + o2.ax * c + o2.bx * s, y - vy * far + o2.ay * c + o2.by * s, z - vz * far + o2.az * c + o2.bz * s, vx, vy, vz, h + i * 5, 1, S, rand(2.1, 3.2));
    }
  }
  function stepPhoton(p, dt) {
    let left = dt * (K.still ? 0.5 : 1), dead = false, dop = 0; const S = p.S; p.t += left;
    for (let guard = 0; left > 1e-6 && guard < 24 && !dead; guard++) {
      let near = Infinity; for (let i = 0; i < wells.n; i++) { const w = wells.a[i], r = Math.hypot(w.x - p.x, w.y - p.y, w.z - p.z); if (r < near) near = r; }
      const h = Math.min(left, clamp(near * 0.12 / (C * S), 0.0012, 0.02)); left -= h;
      let ax = 0, ay = 0, az = 0; dop = 0;
      for (let i = 0; i < wells.n; i++) {
        const w = wells.a[i], dx = w.x - p.x, dy = w.y - p.y, dz = w.z - p.z, r = Math.hypot(dx, dy, dz) + 1e-4 * S; if (r < HOLE * P.wellMass * w.S) { dead = true; break; }
        const into = (p.dx * dx + p.dy * dy + p.dz * dz) / r, k = BENDING * S * S * P.wellMass * Math.min(1, (w.life - w.t) * 0.7) / (r * r);
        ax += (dx / r - p.dx * into) * k; ay += (dy / r - p.dy * into) * k; az += (dz / r - p.dz * into) * k; dop += into * P.wellMass * 0.25 * S / r;
      }
      p.dx += ax * h; p.dy += ay * h; p.dz += az * h; const L = Math.hypot(p.dx, p.dy, p.dz) || 1; p.dx /= L; p.dy /= L; p.dz /= L;
      p.x += p.dx * C * S * h; p.y += p.dy * C * S * h; p.z += p.dz * C * S * h;
      // the law of the path is the Doppler shift here: gold far out, violet falling in, ember climbing out
      const hue = P.colorLaw === 'path' ? (dop > 0 ? 50 + Math.min(1, dop) * 220 : 50 + Math.max(-1, dop) * 45) : K.hueOf(p.h, p.dx, p.dy, p.dz, 1.2 + dop, p.j);
      K.draw(p.line, p.x, p.y, p.z, 1.7 * PX * P.rayWidth * p.w * S, hue, 0.75 * Math.min(1, (p.life - p.t) * 2, p.t * 8), 0.8, 0.2, 0.1);
    }
    if (dead || p.t >= p.life) { K.finish(p.line); if (dead) K.flash(p.x, p.y, p.z, 0.022 * S, 0.3, 280, 0.8); return false; }
    K.tail(p.line); return true;
  }
  /** What can be seen of a well: two rings of light that cannot get away, tumbling slowly. */
  function stepWell(w, dt) {
    w.t += dt; if (w.t > w.life) return false;
    if (P.medium === 'ink') return true;
    const a = Math.min(1, w.t * 3, w.life - w.t) * 0.7, turn = dt * (K.still ? 0.3 : 0.9);
    ring(w, w.fa, HOLE * P.wellMass * 1.7, a, 35, 22); ring(w, w.fb, HOLE * P.wellMass * 2.6, a * 0.5, 275, 26);
    for (const f of [w.fa, w.fb]) { const x = f.tx + (w.ky * f.tz - w.kz * f.ty) * turn, y = f.ty + (w.kz * f.tx - w.kx * f.tz) * turn, z = f.tz + (w.kx * f.ty - w.ky * f.tx) * turn, L = Math.hypot(x, y, z); turnFrame(f, x / L, y / L, z / L, 1); }
    return true;
  }
  function ring(w, f, r, a, hue, n) {
    r *= w.S; let px = w.x + f.nx * r, py = w.y + f.ny * r, pz = w.z + f.nz * r;
    for (let i = 1; i <= n; i++) { const q = i / n * TAU, c = Math.cos(q) * r, s = Math.sin(q) * r, x = w.x + f.nx * c + f.bx * s, y = w.y + f.ny * c + f.by * s, z = w.z + f.nz * c + f.bz * s; K.live(px, py, pz, x, y, z, 0.0032 * w.S, hue, a, 0.6); px = x; py = y; pz = z; }
  }

  return {
    pulls, pour, burstTide, plant, sprout, well, wellNear, front, fire,
    pools: { swarm, flowers, hyphae, wells, photons },
    recount() { growing = 0; for (let i = 0; i < hyphae.n; i++) if (hyphae.a[i].home < 0) growing++; },
    step(dt) { t += dt * (K.still ? 0.3 : 1); swarm.step(stepDrop, dt, K); flowers.step(stepFlower, dt, K); hyphae.step(stepHypha, dt, K); photons.step(stepPhoton, dt, K); wells.step(stepWell, dt, K); }
  };
}
