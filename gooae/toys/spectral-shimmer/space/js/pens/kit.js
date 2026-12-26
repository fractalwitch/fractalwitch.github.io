// 🌀 What every pen is made of: colour laws, pools, the adaptive line, rays, sparks, flashes and the piece budget.
// Pure. All lengths in metres of paint space. `S` is always "how big this hand is in paint space": 1, unless the painting was scaled.

export const TAU = Math.PI * 2;
export const PX = 0.0016;                       // one pixel of the flat toy
const GOO = [320, 282, 192, 170, 70, 45, 330];

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (t) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
/** How much of the way a value goes in dt when it eases with time constant tau. The same path at 30 and at 90 fps. */
export const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

/** Two unit vectors square to t (Duff et al.), into o.a* and o.b*. */
export function basis(o, x, y, z) {
  const s = z < 0 ? -1 : 1, a = -1 / (s + z), b = x * y * a;
  o.ax = 1 + s * x * x * a; o.ay = s * b; o.az = -s * x;
  o.bx = b; o.by = s + y * y * a; o.bz = -y;
  return o;
}

/** A travelling frame: t is where it goes, n and b are square to it. */
export const makeFrame = () => ({ tx: 0, ty: 0, tz: -1, nx: 1, ny: 0, nz: 0, bx: 0, by: 1, bz: 0, set: false });

/**
 * Turns the frame until t points along the given direction, by the shortest way and by at most `most` radians.
 * This is parallel transport: n never spins on its own and never flips. A hand that goes straight back turns the frame
 * about n, a bit at a time, so a coil folds over instead of jumping to its mirror image.
 */
export function turnFrame(f, x, y, z, most) {
  if (!f.set) {
    const o = basis(f, x, y, z);
    f.tx = x; f.ty = y; f.tz = z; f.nx = o.ax; f.ny = o.ay; f.nz = o.az; f.set = true;
  } else {
    let kx = f.ty * z - f.tz * y, ky = f.tz * x - f.tx * z, kz = f.tx * y - f.ty * x;
    const s = Math.hypot(kx, ky, kz), c = f.tx * x + f.ty * y + f.tz * z;
    if (s < 1e-5) { if (c > 0) return f; kx = f.nx; ky = f.ny; kz = f.nz; } else { kx /= s; ky /= s; kz /= s; }
    const w = Math.min(Math.atan2(s, c), most), cs = Math.cos(w), sn = Math.sin(w), q = 1 - cs;
    const tx = f.tx, ty = f.ty, tz = f.tz, nx = f.nx, ny = f.ny, nz = f.nz, kt = (kx * tx + ky * ty + kz * tz) * q, kn = (kx * nx + ky * ny + kz * nz) * q;
    f.tx = tx * cs + (ky * tz - kz * ty) * sn + kx * kt; f.ty = ty * cs + (kz * tx - kx * tz) * sn + ky * kt; f.tz = tz * cs + (kx * ty - ky * tx) * sn + kz * kt;
    f.nx = nx * cs + (ky * nz - kz * ny) * sn + kx * kn; f.ny = ny * cs + (kz * nx - kx * nz) * sn + ky * kn; f.nz = nz * cs + (kx * ny - ky * nx) * sn + kz * kn;
    // rounding must not add up over an hour of coils
    let L = 1 / Math.hypot(f.tx, f.ty, f.tz); f.tx *= L; f.ty *= L; f.tz *= L;
    const d = f.nx * f.tx + f.ny * f.ty + f.nz * f.tz; f.nx -= d * f.tx; f.ny -= d * f.ty; f.nz -= d * f.tz;
    L = 1 / Math.hypot(f.nx, f.ny, f.nz); f.nx *= L; f.ny *= L; f.nz *= L;
  }
  f.bx = f.ty * f.nz - f.tz * f.ny; f.by = f.tz * f.nx - f.tx * f.nz; f.bz = f.tx * f.ny - f.ty * f.nx;
  return f;
}

/** A fixed set of reused objects. take() gives null when all are busy; whoever takes one sets all its fields. */
export function makePool(cap, make) {
  const a = Array.from({ length: cap }, make);
  let n = 0;
  return {
    a, cap, get n() { return n; },
    take(m) { if (n >= cap) return null; a[n].m = m; return a[n++]; },
    /** fn(item, dt) says whether it lives on. Whatever it writes or starts belongs to the stroke that made it, not to the newest one. */
    step(fn, dt, K) { const was = K.mark; for (let i = 0; i < n;) { const o = a[i]; K.mark = o.m; if (fn(o, dt)) i++; else { a[i] = a[--n]; a[n] = o; } } K.mark = was; },
    /** Takes away all that stroke m has set going. How many that were. */
    drop(m) { const was = n; for (let i = 0; i < n;) { const o = a[i]; if (o.m !== m) i++; else { a[i] = a[--n]; a[n] = o; } } return was - n; },
    clear() { n = 0; }
  };
}

export const makeLine = () => ({ x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, w: 0, h: 0, h0: 0, a: 0, c: 0, seed: 0, S: 1 });

// Where a ray is cut. The film runs width, colour and brightness smoothly from the end of one piece to the end of the next,
// so three pieces are enough for a taper, and every piece is given the values of its far end.
const CUTS = { taper: [0, 0.1, 0.36, 1], wedge: [0, 0.12, 0.4, 1], needle: [0, 0.5, 1] };
const BEND = 0.14, HUE_STEP = 11, REACH = 0.085;
const FULL = 0.8, AHEAD = 15;                    // how full the air may get before old light would have to go; for how many seconds the room that is left has to last

export function makeKit({ P, film, random }) {
  const rand = (a, b) => a + random() * (b - a);
  const sky = { x: 0, y: 1, z: 0 };             // which way is up in paint space: sparks fall and stems grow by it
  const dir = { x: 0, y: 0, z: 0 }, two = { ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0 };
  const K = { P, rand, random, sky, dir, two, still: false, mark: 0, total: 0, wrote: 0, lived: 0, rate: 0, fill: 0, coarse: 1, thrift: 1, pace: 1 };

  // ---- randomness that does not care about the frame rate ----
  /** A whole number whose mean is k: how many of something happen in this step. */
  K.count = (k) => { const i = Math.floor(k); return i + (random() < k - i ? 1 : 0); };
  K.sparkCount = (n) => K.count(n * P.sparks * (K.still ? 0.4 : 1) * K.thrift);
  /** A direction anywhere on the sphere, into K.dir. */
  K.anywhere = () => { const z = rand(-1, 1), a = rand(0, TAU), r = Math.sqrt(1 - z * z); dir.x = r * Math.cos(a); dir.y = r * Math.sin(a); dir.z = z; return dir; };
  /** A direction at `lean` radians from square to the unit vector t, at angle a round it, into K.dir. */
  K.around = (x, y, z, a, lean) => {
    basis(two, x, y, z);
    const c = Math.cos(lean), s = Math.sin(lean), ca = Math.cos(a) * c, sa = Math.sin(a) * c;
    dir.x = two.ax * ca + two.bx * sa + x * s; dir.y = two.ay * ca + two.by * sa + y * s; dir.z = two.az * ca + two.bz * sa + z * s;
    return dir;
  };

  // ---- colour laws, as in the flat toy. `j` (-1..1) is the wobble some laws have: a line passes a slow one, a ray rolls its own ----
  K.hueOf = (base, x, y, z, speed, j = rand(-1, 1)) => {
    switch (P.colorLaw) {
      case 'angle': return (Math.abs(x) + Math.abs(y) > 1e-6 ? Math.atan2(y, x) * 180 / Math.PI : 0) + z * 90 + j * 50;
      case 'speed': return 280 * clamp(speed / 2.6, 0, 1);
      case 'gooae': return GOO[((Math.floor(base / 40) % 7) + 7) % 7];
      case 'laser': return P.hue + j * 8;
      case 'holo': return Math.floor(base / 60) % 2 ? 190 : 312;
      default: return base;
    }
  };
  // the thermal law folds the wheel into ember to straw in the film's shader; only a lamp needs the folded hue from here
  const wrap = (h) => ((h % 360) + 360) % 360;
  K.lamp = (h) => (P.colorLaw === 'thermal' ? wrap(h) * 55 / 360 : wrap(h));

  // ---- the only four ways out to the film ----
  K.pen = (ax, ay, az, bx, by, bz, w, h, a, core, seed) => {
    if (!(w > 0 && a > 0.004)) return;
    film.pen(ax, ay, az, bx, by, bz, w, wrap(h), Math.min(1, a), clamp(core, 0, 1), seed, K.mark); K.wrote++; K.total++;
  };
  K.live = (ax, ay, az, bx, by, bz, w, h, a, core, seed = 0) => {
    if (!(w > 0 && a > 0.004)) return;
    film.live(ax, ay, az, bx, by, bz, w, wrap(h), Math.min(1, a), clamp(core, 0, 1), seed); K.lived++;
  };
  K.glint = (x, y, z, size, h, a) => { if (P.medium === 'ink' || !(a > 0.004)) return; film.spark(x, y, z, size, h === null ? null : wrap(h), Math.min(1, a), K.mark); K.wrote++; K.total++; };
  K.glow = (x, y, z, size, h, a) => { if (P.medium === 'ink' || !(a > 0.004)) return; film.liveSpark(x, y, z, size, h === null ? null : wrap(h), Math.min(1, a)); K.lived++; };

  // ---- 🕷️ the line: a pen that only writes when the path has bent, changed colour or run long ----
  // What is not yet written is shown live, so the light is always at the tip and the ring stays small. Same light at any frame rate.
  K.begin = (l, x, y, z, S = 1) => { l.x = l.px = x; l.y = l.py = y; l.z = l.pz = z; l.w = l.a = l.c = 0; l.h = l.h0 = NaN; l.seed = random(); l.S = S; return l; };
  const write = (l) => {
    K.pen(l.x, l.y, l.z, l.px, l.py, l.pz, l.w, l.h, l.a, l.c, l.seed);
    l.x = l.px; l.y = l.py; l.z = l.pz; l.h0 = l.h;
  };
  K.draw = (l, x, y, z, w, h, a, core, bend = BEND, reach = REACH) => {
    const mx = x - l.px, my = y - l.py, mz = z - l.pz, m = Math.hypot(mx, my, mz);
    if (m < 1e-6) return;
    const cx = l.px - l.x, cy = l.py - l.y, cz = l.pz - l.z, c = Math.hypot(cx, cy, cz);
    if (c > 1e-6) {
      const half = bend * Math.min(K.coarse, 2.4) / 2;        // colour and length may be told in few words, a curve may not: it would turn into a polygon
      if (Math.abs(h - l.h0) > HUE_STEP * K.coarse || c + m > reach * l.S * K.coarse || (c > l.w * 0.6 && (cx * mx + cy * my + cz * mz) < c * m * (1 - half * half / 2))) write(l);
    } else l.h0 = h;
    l.px = x; l.py = y; l.pz = z; l.w = w; l.h = h; l.a = a; l.c = core;
  };
  K.tail = (l) => { if (l.px !== l.x || l.py !== l.y || l.pz !== l.z) K.live(l.x, l.y, l.z, l.px, l.py, l.pz, l.w, l.h, l.a, l.c, l.seed); };
  K.finish = (l) => { if (l.px !== l.x || l.py !== l.y || l.pz !== l.z) write(l); };

  // ---- rays: grow out of a point and stay ----
  const rays = makePool(420, () => ({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, len: 0, w: 0, h: 0, grow: 1, shape: 'taper', t: 0, cut: 0, seed: 0, m: 0 }));
  K.shape = () => (P.rayShape !== 'mix' ? P.rayShape : random() < 0.7 ? 'wedge' : 'needle');
  /** A ray from p along the unit vector d, starting `gap` away from p. */
  K.ray = (x, y, z, dx, dy, dz, len, w, h, grow, gap = 0, shape = K.shape()) => {
    const r = rays.take(K.mark); if (!r) return;
    r.x = x + dx * gap; r.y = y + dy * gap; r.z = z + dz * gap; r.dx = dx; r.dy = dy; r.dz = dz;
    r.len = len; r.w = w; r.h = h; r.grow = grow; r.shape = shape; r.t = 0; r.cut = 0; r.seed = random();
  };
  function rayPiece(r, s0, s1, put, dim = 1) {
    const m = s1, a = s0 * r.len, b = s1 * r.len, left = Math.max(0.012, Math.pow(1 - m, 1.2));
    let w, al, core;
    if (r.shape === 'needle') { w = r.w * 0.3; al = 0.9 - m * 0.3; core = 1; }
    else if (r.shape === 'wedge') { w = r.w * (0.7 + 2.2 * m); al = left * 0.75; core = clamp(1 - m * 3, 0, 1); }
    else { w = r.w * (1 - 0.7 * m); al = left; core = clamp(1 - m * 4, 0, 1); }
    put(r.x + r.dx * a, r.y + r.dy * a, r.z + r.dz * a, r.x + r.dx * b, r.y + r.dy * b, r.z + r.dz * b, w, r.h + m * 40, al * 0.9 * dim, core, r.seed);
  }
  function stepRay(r, dt) {
    r.t += dt;
    const k = Math.min(1, r.t / r.grow), at = 1 - Math.pow(1 - k, 3), cuts = CUTS[r.shape];
    while (r.cut < cuts.length - 1 && cuts[r.cut + 1] <= at) { rayPiece(r, cuts[r.cut], cuts[r.cut + 1], K.pen); r.cut++; }
    if (k < 1) {
      // the growing end is a point of light that thins out, not a stick that somebody pushes
      const from = cuts[r.cut], mid = from + (at - from) * 0.4; if (at - from > 0.004) { rayPiece(r, from, mid, K.live); rayPiece(r, mid, at, K.live, 0.06); }
      return true;
    }
    if (r.shape === 'needle') K.glint(r.x + r.dx * r.len, r.y + r.dy * r.len, r.z + r.dz * r.len, r.w * 1.8, r.h, 0.45);
    return false;
  }

  // ---- sparks: fly, fall, twinkle ----
  const sparks = makePool(300, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, h: 0, s: 0, life: 1, t: 0, tw: 0, S: 1, line: makeLine(), m: 0 }));
  /** size is the glow of its head in metres, speed in m/s along the unit vector d. */
  K.spark = (x, y, z, dx, dy, dz, speed, h, size, life, S = 1) => {
    const s = sparks.take(K.mark); if (!s) return;
    s.x = x; s.y = y; s.z = z; s.vx = dx * speed * S; s.vy = dy * speed * S; s.vz = dz * speed * S; s.h = h; s.s = size * S; s.life = life; s.t = 0; s.tw = rand(0, TAU); s.S = S;
    K.begin(s.line, x, y, z, S);
  };
  function stepSpark(s, dt) {
    s.t += dt; if (s.t >= s.life) { K.finish(s.line); return false; }
    const g = -P.gravity * s.S * dt, slow = Math.exp(-2.45 * dt);
    s.vx = s.vx * slow + sky.x * g; s.vy = s.vy * slow + sky.y * g; s.vz = s.vz * slow + sky.z * g;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    const al = 1 - s.t / s.life, tw = K.still ? 1 : 1 - P.twinkle * 0.5 * (1 + Math.sin(s.tw + s.t * 18));
    K.draw(s.line, s.x, s.y, s.z, Math.max(0.0012 * s.S, s.s * 0.2), s.h, al * 0.6, 0.6, 0.24);
    K.tail(s.line); K.glow(s.x, s.y, s.z, s.s * (0.6 + 0.4 * al), s.h, al * tw * 0.75);
    return true;
  }

  // ---- flashes: a breath of white where something happened. Live only, the exposure would keep a stain ----
  const flashes = makePool(24, () => ({ x: 0, y: 0, z: 0, s: 0, h: null, a: 1, t: 0, life: 1, m: 0 }));
  K.flash = (x, y, z, size, life, h = null, a = 0.6) => {
    if (P.medium === 'ink') { K.pen(x, y, z, x + size * 0.12, y, z, size * 0.22, 245, 0.8, 0, random()); return; } // a blot
    const f = flashes.take(K.mark); if (!f) return;
    f.x = x; f.y = y; f.z = z; f.s = size; f.life = life * (K.still ? 1.8 : 1); f.h = h; f.a = a * (K.still ? 0.5 : 1); f.t = 0;
  };
  function stepFlash(f, dt) { const k = f.t / f.life; f.t += dt; if (k >= 1) return false; K.glow(f.x, f.y, f.z, f.s * (1 - k * 0.4), f.h, (1 - k) * (1 - k) * f.a); return true; }

  K.pools = { rays, sparks, flashes };
  let lean = 0;
  /**
   * One frame's account: how fast pieces are being written, and how much coarser and sparser to get when it is too fast.
   * 💀 A long exposure keeps everything, and the ring has only so many places (a headset's few thousand). So this looks at how full the air is:
   * with room left it writes freely, and the fuller it gets the nearer it comes to what the trail's life gives back, which for held light is nothing.
   */
  K.account = (dt) => {
    const { segments = 8500, alive = 0 } = film.stats || {}, T = P.hold ? Infinity : Math.max(P.trail, film.life || 0);
    K.fill = alive / segments; const budget = clamp(FULL * segments / (1.6 * T) + (FULL - K.fill) * segments / AHEAD, 8, 490);
    K.rate += (K.wrote / dt - K.rate) * ease(dt, 0.8); K.wrote = 0; K.lived = 0;
    const over = K.rate / budget; lean = clamp(lean + (over - 1) * dt * (over > 1 ? 0.5 : 1.5), 0, 4);
    K.coarse = clamp(over + lean, 1, 5); K.thrift = clamp(1.75 - over - lean, budget < 200 ? 0.03 : 0.15, 1); K.pace = clamp(1 - lean * 0.2, 0.3, 1);   // the pens that draw by themselves go slower
  };
  K.step = (dt) => { rays.step(stepRay, dt, K); sparks.step(stepSpark, dt, K); flashes.step(stepFlash, dt, K); };
  return K;
}
