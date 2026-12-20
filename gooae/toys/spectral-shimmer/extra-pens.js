/*EXTRA-PENS-START*/
// More Light Paint tools, as a plugin that paints onto the engine's own film with the same pen stack
// (glow, prism pair, body, white core), colour laws, symmetry and light sharing.
//   tide  : drag pours short-lived sparks onto a fixed trig current; the finger is a well that swirls them,
//           release sprays them back out (tide-swarm)
//   bloom : tap grows a stem that curls up, then traces a rose curve r = R·cos(kθ) (relational-bloom)
//   myco  : drag lays a seed line that sprouts branching hyphae; pulses run back along them (Mycelial Storm)
//   warp  : tap drops a gravity well and fires a fan of light at it; drag fires light from the finger.
//           Rays move at constant speed, bend, orbit and fall in, blue-shifted inward, red outward (river-space)
// makeExtraPens({ fx, P, still }) -> { TOOLS, owns(tool), down, move, up, cast, step(dt), resize(w, h, ratio), counts() }
function makeExtraPens(opt) {
  'use strict';
  var TAU = Math.PI * 2, fx = opt.fx, P = opt.P, g = fx.getContext('2d'), still = !!opt.still;
  var W = 1, H = 1, dpr = 1, t = 0, GAIN = 1;
  var TOOLS = [['tide', 'Tide'], ['bloom', 'Bloom'], ['myco', 'Mycelium'], ['warp', 'Light Well']];
  var GOO = [320, 282, 192, 170, 70, 45, 330];
  function rand(a, c) { return a + Math.random() * (c - a); }
  function clamp(v, a, c) { return Math.max(a, Math.min(c, v)); }
  function owns(tool) { return tool === 'tide' || tool === 'bloom' || tool === 'myco' || tool === 'warp'; }
  function ink() { return P.medium === 'ink'; }
  function hueFor(base, ang, speed) {
    switch (P.colorLaw) {
      case 'angle': return ang * 180 / Math.PI + rand(-50, 50);
      case 'speed': return 280 * clamp(speed / 2200, 0, 1);
      case 'gooae': return GOO[((Math.floor(base / 40) % GOO.length) + GOO.length) % GOO.length];
      case 'laser': return P.hue + rand(-8, 8);
      case 'holo': return (Math.floor(base / 60) % 2) ? 190 : 312;
      default: return base;
    }
  }
  function paint(h, a, l) {
    l = l || 0;
    if (ink()) return P.colorLaw === 'ink' ? 'rgba(30,28,70,' + a + ')' : 'hsla(' + h + ',70%,' + (38 - l * 14) + '%,' + a + ')';
    if (P.colorLaw === 'thermal') { var q = (((h % 360) + 360) % 360) / 360; return 'hsla(' + (q * 55) + ',100%,' + (45 + q * 35 + l * 15) + '%,' + a + ')'; }
    return 'hsla(' + h + ',100%,' + (60 + l * 30) + '%,' + a + ')';
  }
  function ln(x0, y0, x1, y1) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  function pen1(x0, y0, x1, y1, w, h, a, coreA) {
    a *= GAIN; if (a <= 0.004) return;
    g.lineCap = 'round';
    if (ink()) { g.strokeStyle = paint(h, a * 0.75); g.lineWidth = Math.max(0.7, w * 0.55); ln(x0, y0, x1, y1); return; }
    g.strokeStyle = paint(h, a * 0.12); g.lineWidth = w * 4; ln(x0, y0, x1, y1);
    if (P.dispersion > 0) {
      var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, o = Math.max(w * 0.7, 1.2) * P.dispersion, nx = -dy / L * o, ny = dx / L * o;
      g.lineWidth = Math.max(0.8, w * 0.5);
      g.strokeStyle = paint(h - 55, a * 0.4); ln(x0 + nx, y0 + ny, x1 + nx, y1 + ny);
      g.strokeStyle = paint(h + 55, a * 0.4); ln(x0 - nx, y0 - ny, x1 - nx, y1 - ny);
    }
    g.strokeStyle = paint(h, a * 0.6); g.lineWidth = w; ln(x0, y0, x1, y1);
    if (coreA > 0) { g.strokeStyle = 'rgba(255,255,255,' + (a * coreA * 0.8) + ')'; g.lineWidth = Math.max(0.7, w * 0.3); ln(x0, y0, x1, y1); }
  }
  // symmetry, as in the engine: every pen is drawn in each rotated (and mirrored) copy
  function ops() { var n = Math.max(1, P.symmetry | 0), o = []; for (var k = 0; k < n; k++) { var th = TAU * k / n; o.push([th, false]); if (P.mirror) o.push([th, true]); } return o; }
  var OPS = [[0, false]];
  function tp(op, x, y) { var cx = W / 2, cy = H / 2, dx = x - cx, dy = y - cy; if (op[1]) dy = -dy; var c = Math.cos(op[0]), s = Math.sin(op[0]); return [cx + dx * c - dy * s, cy + dx * s + dy * c]; }
  function pen(x0, y0, x1, y1, w, h, a, coreA) {
    for (var i = 0; i < OPS.length; i++) { var p = tp(OPS[i], x0, y0), q = tp(OPS[i], x1, y1); pen1(p[0], p[1], q[0], q[1], w, h, a, coreA); }
  }
  function dot(x, y, r, h, a) { pen(x, y, x + 0.01, y, r, h, a, 1); }

  var swarm = [], flowers = [], hyphae = [], pulses = [], wells = [], photons = [], ptrs = {};
  var CAP = { swarm: 1600, hyphae: 700, photons: 900, wells: 4 };

  // ---- tide: a fixed trig current, a finger well ----
  function current(x, y) {
    var k = P.tideCurrent * 90, sx = x / Math.max(W, H) * 6, sy = y / Math.max(W, H) * 6;
    return [k * (Math.sin(sy * 1.3 + t * 0.25) + 0.6 * Math.sin(sy * 2.7 - sx * 1.1)), k * (Math.cos(sx * 1.1 - t * 0.2) * 0.8 + 0.5 * Math.sin(sx * 2.3 + sy * 0.9))];
  }
  function pour(x, y, n, hue, vx, vy) {
    for (var i = 0; i < n; i++) { var a = rand(0, TAU), s = rand(10, 90); swarm.push({ x: x + rand(-6, 6), y: y + rand(-6, 6), vx: Math.cos(a) * s + (vx || 0), vy: Math.sin(a) * s + (vy || 0), h: hue + rand(-25, 25), life: rand(0.9, 2.4), age: 0 }); }
    if (swarm.length > CAP.swarm) swarm.splice(0, swarm.length - CAP.swarm);
  }
  function stepSwarm(dt) {
    var wellsP = Object.keys(ptrs).map(function (k) { return ptrs[k]; }).filter(function (p) { return p.tool === 'tide'; });
    var j = 0;
    for (var i = 0; i < swarm.length; i++) {
      var s = swarm[i]; s.age += dt; if (s.age > s.life) continue;
      var c = current(s.x, s.y), ax = (c[0] - s.vx) * 1.6, ay = (c[1] - s.vy) * 1.6;
      for (var k = 0; k < wellsP.length; k++) {
        var p = wellsP[k], dx = p.x - s.x, dy = p.y - s.y, r = Math.hypot(dx, dy) + 1, RW = Math.min(W, H) * 0.42;
        if (r < RW) { var q = 1 - r / RW, orb = 420 * q * (0.4 + q), dvx = (-dy / r) * orb + dx / r * 90 * q, dvy = (dx / r) * orb + dy / r * 90 * q;
          ax += (dvx - s.vx) * 3.2 * q; ay += (dvy - s.vy) * 3.2 * q; s.age -= dt * 0.6 * q; }
      }
      var x0 = s.x, y0 = s.y; s.vx += ax * dt; s.vy += ay * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      var sp = Math.hypot(s.vx, s.vy), fade = Math.sin(Math.PI * s.age / s.life);
      // speed lights it: slow sparks are embers, fast ones flare white
      pen(x0, y0, s.x, s.y, clamp(0.8 + sp * 0.004, 0.8, 3.2) * P.rayWidth, hueFor(s.h, Math.atan2(s.vy, s.vx), sp * 3), (0.35 + Math.min(0.6, sp / 500)) * fade, sp > 260 ? 0.8 : 0.2);
      swarm[j++] = s;
    }
    swarm.length = j;
  }

  // ---- bloom: stem, then a rose curve ----
  var KS = [2, 3, 2.5, 4, 7 / 3, 5, 3.5];
  function plant(x, y, R, hue) {
    var lean = rand(-0.6, 0.6), stemL = R * rand(0.9, 1.5);
    flowers.push({ x: x, y: y, R: R, h: hue, k: KS[Math.floor(Math.random() * KS.length)], rot: rand(0, TAU), lean: lean, stemL: stemL, age: 0, u: 0, hx: x, hy: y, rx: null, ry: null, inner: null });
  }
  function stemAt(f, u) {
    // a curling stem: a quadratic arc rising from the tap, leaning, hooking at the top
    var tx = f.x + Math.sin(f.lean) * f.stemL, ty = f.y - Math.cos(f.lean) * f.stemL;
    var cx = f.x + Math.sin(f.lean * 2.2) * f.stemL * 0.6, cy = f.y - f.stemL * 0.45;
    var a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
    return [a * f.x + b * cx + c * tx, a * f.y + b * cy + c * ty];
  }
  function stepFlower(f, dt) {
    f.age += dt;
    var stemT = 0.55, roseT = 1.6;
    if (f.age < stemT + 0.05) {
      var u = clamp(f.age / stemT, 0, 1), q = stemAt(f, u);
      pen(f.hx, f.hy, q[0], q[1], (3.4 - u * 1.6) * P.rayWidth, hueFor(f.h + 120, 0, 0), 0.9, 0.5);
      if (Math.random() < dt * 6 && u > 0.2 && u < 0.85) { var side = Math.random() < 0.5 ? 1 : -1, la = Math.atan2(q[1] - f.hy, q[0] - f.hx) + side * 1.1, L = f.R * 0.35;
        pen(q[0], q[1], q[0] + Math.cos(la) * L, q[1] + Math.sin(la) * L, 1.8 * P.rayWidth, hueFor(f.h + 110, la, 0), 0.6, 0.3); }
      f.hx = q[0]; f.hy = q[1];
      return true;
    }
    var top = stemAt(f, 1), v = clamp((f.age - stemT) / roseT, 0, 1);
    var span = (Math.abs(f.k - Math.round(f.k)) > 0.01 ? (f.k === 2.5 || f.k === 3.5 ? 2 : 3) : 1) * TAU, U = v * v * (3 - 2 * v) * span;
    var n = 14, steps = Math.max(1, Math.ceil((U - f.u) / (span / 260)));
    for (var i = 1; i <= steps; i++) {
      var th = f.u + (U - f.u) * i / steps, r = f.R * Math.cos(f.k * th), x = top[0] + Math.cos(th + f.rot) * r, y = top[1] + Math.sin(th + f.rot) * r;
      var r2 = f.R * 0.48 * Math.cos(f.k * th + 1.3), x2 = top[0] + Math.cos(-th + f.rot) * r2, y2 = top[1] + Math.sin(-th + f.rot) * r2;
      if (f.rx !== null) {
        pen(f.rx, f.ry, x, y, 2.6 * P.rayWidth, hueFor(f.h + th * 18, th, 0), 0.9, 0.6);
        pen(f.ix, f.iy, x2, y2, 1.7 * P.rayWidth, hueFor(f.h + 60 - th * 10, th, 0), 0.75, 0.8);
      }
      f.rx = x; f.ry = y; f.ix = x2; f.iy = y2;
    }
    f.u = U; n = n;
    if (v >= 1) { for (var k = 0; k < 6; k++) dot(top[0] + rand(-3, 3), top[1] + rand(-3, 3), 3 * P.rayWidth, hueFor(f.h + 40, 0, 0), 0.8); return false; }
    return true;
  }

  // ---- mycelium: branching hyphae, pulses run back along them ----
  function sprout(x, y, a, hue, gen) {
    hyphae.push({ x: x, y: y, a: a, w: (2.4 - gen * 0.45) * P.rayWidth, h: hue, gen: gen, life: rand(1.2, 2.6) * (1 - gen * 0.18), age: 0, path: [[x, y]] });
    if (hyphae.length > CAP.hyphae) hyphae.splice(0, hyphae.length - CAP.hyphae);
  }
  function stepHypha(hp, dt) {
    hp.age += dt; if (hp.age > hp.life) { if (hp.path.length > 6 && pulses.length < 120) pulses.push({ path: hp.path, i: hp.path.length - 1, h: hp.h, sp: rand(18, 34) }); return false; }
    var sp = 70 + 40 * (1 - hp.gen * 0.2), x0 = hp.x, y0 = hp.y;
    hp.a += rand(-1, 1) * 7 * dt + Math.sin(t * 3 + hp.gen * 2 + hp.x * 0.02) * 1.6 * dt;
    hp.x += Math.cos(hp.a) * sp * dt; hp.y += Math.sin(hp.a) * sp * dt;
    var k = 1 - hp.age / hp.life;
    pen(x0, y0, hp.x, hp.y, Math.max(0.6, hp.w * (0.4 + 0.6 * k)), hueFor(hp.h + hp.gen * 18, hp.a, 0), 0.55 + 0.3 * k, 0.35);
    if (hp.path.length < 400) hp.path.push([hp.x, hp.y]);
    if (hp.gen < 4 && Math.random() < dt * (0.6 + 2.2 * P.mycoBranch)) sprout(hp.x, hp.y, hp.a + (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 1.1), hp.h + rand(-20, 20), hp.gen + 1);
    return true;
  }
  function stepPulse(pl, dt) {
    var steps = Math.max(1, Math.round(pl.sp * dt * 2));
    for (var s = 0; s < steps; s++) {
      if (pl.i <= 0) return false;
      var a = pl.path[pl.i], b = pl.path[pl.i - 1]; pl.i--;
      pen(a[0], a[1], b[0], b[1], 2.2 * P.rayWidth, hueFor(pl.h + 140, 0, 0), 0.5, 1);
    }
    return true;
  }

  // ---- light well: constant-speed rays bending around wells, Doppler hue ----
  function addWell(x, y) { wells.push({ x: x, y: y, m: P.wellMass, age: 0, life: 7 }); if (wells.length > CAP.wells) wells.shift(); }
  function fire(x, y, a, hue) { photons.push({ x: x, y: y, a: a, h: hue, age: 0, life: rand(1.6, 3.2) }); if (photons.length > CAP.photons) photons.splice(0, photons.length - CAP.photons); }
  function fanAt(wl) {
    // a fan of light from a screen edge, aimed past the well at a spread of impact parameters
    var side = Math.floor(Math.random() * 4), sx, sy;
    if (side === 0) { sx = -10; sy = rand(0.1, 0.9) * H; } else if (side === 1) { sx = W + 10; sy = rand(0.1, 0.9) * H; } else if (side === 2) { sx = rand(0.1, 0.9) * W; sy = -10; } else { sx = rand(0.1, 0.9) * W; sy = H + 10; }
    var base = Math.atan2(wl.y - sy, wl.x - sx), d = Math.hypot(wl.x - sx, wl.y - sy), h0 = rand(0, 360);
    for (var i = -12; i <= 12; i++) { var b = i * Math.min(W, H) * 0.026; fire(sx - Math.sin(base) * b, sy + Math.cos(base) * b, base, h0 + i * 6); }
  }
  function stepPhotons(dt) {
    var C = Math.min(W, H) * 0.55, sub = 4, h = dt / sub, j = 0;
    for (var i = 0; i < photons.length; i++) {
      var p = photons[i]; p.age += dt; if (p.age > p.life || p.x < -60 || p.y < -60 || p.x > W + 60 || p.y > H + 60) continue;
      var dead = false, x0 = p.x, y0 = p.y, dop = 0;
      for (var s = 0; s < sub && !dead; s++) {
        var vx = Math.cos(p.a), vy = Math.sin(p.a), turn = 0;
        for (var k = 0; k < wells.length; k++) {
          var wl = wells[k], dx = wl.x - p.x, dy = wl.y - p.y, r2 = dx * dx + dy * dy, r = Math.sqrt(r2) + 1e-3, hz = 9 * wl.m;
          if (r < hz) { dead = true; break; }
          turn += (vx * dy - vy * dx) / r * wl.m * 5200 / r2;                   // bend toward the well: about 6 rad/s at 40 px
          dop += (vx * dx + vy * dy) / r * wl.m * 40 / r;                       // falling in: blue, climbing out: red
        }
        p.a += turn * h; p.x += Math.cos(p.a) * C * h; p.y += Math.sin(p.a) * C * h;
      }
      // with the path law, hue is the Doppler shift: blue-violet falling in, orange-red climbing out, gold far away
      var hue = P.colorLaw === 'path' ? (dop > 0 ? 50 + Math.min(1, dop) * 220 : 50 + Math.max(-1, dop) * 45) : hueFor(p.h, p.a, C);
      pen(x0, y0, p.x, p.y, 1.5 * P.rayWidth, hue, 0.75 * Math.min(1, (p.life - p.age) * 2), 0.8);
      if (dead) { dot(p.x, p.y, 3 * P.rayWidth, 280, 0.8); continue; }
      photons[j++] = p;
    }
    photons.length = j;
    // the photon ring: a faint circle redrawn every frame, scaled by the fade so it holds steady
    var keep = 0;
    for (var w = 0; w < wells.length; w++) {
      var wl = wells[w]; wl.age += dt; if (wl.age > wl.life) continue; wells[keep++] = wl;
      if (ink()) continue;
      var R = 9 * wl.m * 1.5, fadeA = Math.max(0.02, P.decay) * 3 * Math.min(1, (wl.life - wl.age));
      for (var q = 0; q < OPS.length; q++) { var c = tp(OPS[q], wl.x, wl.y); g.strokeStyle = 'rgba(255,190,120,' + (fadeA * GAIN * 0.6) + ')'; g.lineWidth = 2.5; g.beginPath(); g.arc(c[0], c[1], R, 0, TAU); g.stroke(); }
    }
    wells.length = keep;
  }

  // ---- pointers ----
  function down(id, x, y) {
    if (!owns(P.tool)) return;
    var st = { tool: P.tool, x: x, y: y, sx: x, sy: y, t: performance.now(), hue: rand(0, 360), moved: 0, acc: 0, vx: 0, vy: 0 };
    ptrs[id] = st;
    if (P.tool === 'tide') pour(x, y, 40, st.hue);
    if (P.tool === 'myco') for (var k = 0; k < 3; k++) sprout(x, y, rand(0, TAU), st.hue, 1);
  }
  function move(id, x, y) {
    var p = ptrs[id]; if (!p) return;
    var now = performance.now(), dt = Math.max(0.008, (now - p.t) / 1000), dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    if (d < 1) return;
    p.t = now; p.moved += d; p.vx = p.vx * 0.6 + dx / dt * 0.4; p.vy = p.vy * 0.6 + dy / dt * 0.4; p.hue += d * P.spectral;
    var ang = Math.atan2(dy, dx);
    if (p.tool === 'tide') pour(x, y, Math.ceil(d / 6 * P.sparks), p.hue, p.vx * 0.2, p.vy * 0.2);
    else if (p.tool === 'bloom') { p.acc += d; if (p.acc > 70) { p.acc = 0; plant(x, y, Math.min(W, H) * rand(0.07, 0.12) * P.rayLen, p.hue); } }
    else if (p.tool === 'myco') {
      pen(p.x, p.y, x, y, 1.4 * P.rayWidth, hueFor(p.hue, ang, 0), 0.4, 0.2);
      p.acc += d; if (p.acc > 26) { p.acc = 0; sprout(x, y, ang + (Math.random() < 0.5 ? -1 : 1) * rand(0.9, 1.6), p.hue, 1); }
    } else if (p.tool === 'warp') { p.acc += d; while (p.acc > 16) { p.acc -= 16; fire(x, y, ang + rand(-0.25, 0.25), p.hue); } }
    p.x = x; p.y = y;
  }
  function up(id) {
    var p = ptrs[id]; if (!p) return; delete ptrs[id];
    var tap = p.moved < 14;
    if (p.tool === 'tide') {
      // the well lets go: everything it held sprays outward
      swarm.forEach(function (s) { var dx = s.x - p.x, dy = s.y - p.y, r = Math.hypot(dx, dy) + 1; if (r < 200) { s.vx += dx / r * 380; s.vy += dy / r * 380; s.life = Math.max(s.life, s.age + 1); } });
      for (var k = 0; k < 14 * P.sparks; k++) dot(p.x + rand(-4, 4), p.y + rand(-4, 4), 2.5, hueFor(p.hue, 0, 0), 0.6);
    } else if (p.tool === 'bloom' && tap) plant(p.sx, p.sy, Math.min(W, H) * 0.2 * P.rayLen, p.hue);
    else if (p.tool === 'myco' && tap) for (var m = 0; m < 6; m++) sprout(p.sx, p.sy, m / 6 * TAU + rand(-0.3, 0.3), p.hue, 0);
    else if (p.tool === 'warp' && tap) { addWell(p.sx, p.sy); fanAt(wells[wells.length - 1]); }
  }
  function cast(x, y) {
    var h = rand(0, 360);
    if (P.tool === 'tide') { pour(x, y, 160, h); }
    else if (P.tool === 'bloom') plant(x, y + Math.min(W, H) * 0.15, Math.min(W, H) * 0.2 * P.rayLen, h);
    else if (P.tool === 'myco') for (var m = 0; m < 6; m++) sprout(x, y, m / 6 * TAU, h, 0);
    else if (P.tool === 'warp') { addWell(x, y); fanAt(wells[wells.length - 1]); }
  }
  function step(dt) {
    t += still ? dt * 0.3 : dt;
    OPS = ops(); var copies = OPS.length; GAIN = copies > 2 ? Math.min(1, 2.4 / Math.sqrt(copies)) : 1;
    if (!swarm.length && !flowers.length && !hyphae.length && !pulses.length && !photons.length && !wells.length) return;
    g.save(); g.globalCompositeOperation = ink() ? 'multiply' : 'lighter';
    stepSwarm(dt);
    var j = 0; for (var i = 0; i < flowers.length; i++) if (stepFlower(flowers[i], dt)) flowers[j++] = flowers[i]; flowers.length = j;
    var list = hyphae.slice(); hyphae.length = 0; var keep = [];
    for (i = 0; i < list.length; i++) if (stepHypha(list[i], dt)) keep.push(list[i]);
    hyphae = keep.concat(hyphae);
    j = 0; for (i = 0; i < pulses.length; i++) if (stepPulse(pulses[i], dt)) pulses[j++] = pulses[i]; pulses.length = j;
    stepPhotons(dt);
    g.restore();
  }
  function resize(w, h, ratio) { W = w; H = h; dpr = ratio || 1; }
  return { TOOLS: TOOLS, owns: owns, down: down, move: move, up: up, cast: cast, step: step, resize: resize,
    counts: function () { return { swarm: swarm.length, flowers: flowers.length, hyphae: hyphae.length, pulses: pulses.length, photons: photons.length, wells: wells.length }; } };
}
/*EXTRA-PENS-END*/
