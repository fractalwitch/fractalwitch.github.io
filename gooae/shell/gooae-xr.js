/* ═══════════════════════════════════════════════════════════════
   GOOAE HEADSET KIT · v1
   Puts a raw WebGL2 toy into a headset (Quest browser and any other
   WebXR browser), as a little world that hangs in front of you: grab it,
   turn it, make it bigger, walk round it. No library, one file.

   Load it in <head>, after the shell and before the toy's own scripts:

     <script src="/gooae/shell/gooae-shell.js" data-toy="..." ...></script>
     <script src="/gooae/shell/gooae-xr.js"></script>

   Then, once the toy's functions exist:

     const xr = GooXR.create({
       gl, canvas,                      // ask for xrCompatible: !!navigator.xr in getContext
       tick: (now) => step(now),        // one step of the toy, milliseconds like requestAnimationFrame's.
                                        // Passes into textures of your own belong here, never in draw
       draw: (view) => scene(view),     // the scene once, for one eye (see "a view" below)
       home: { center: [0, 0, 0],       // toy units: the middle of what is shown, and how far it reaches
               radius: 6,
               size: 0.9,               // metres: how big it hangs in the room, across
               height: 1.15,            // its middle over the floor (lower by itself for somebody who sits)
               ahead: 0.95, yaw: 0 },   // in front of the face, and turned. May be a function that gives this
       minScale: 0.2, maxScale: 10,     // how far two hands may shrink and stretch it, times home
       title: () => 'Level 3',          // two lines over the floating dock: no HTML can be seen in there
       hint: () => 'Trigger pokes, grip holds the globe',
       menu: () => [ { id: 'next', label: 'Next', on: false, press: () => next() } ],
       trigger: { down: (hand) => {}, move: (hand) => {}, up: (hand) => {} },   // a bare hand's pinch as well
       sticks: (left, right, dt) => ({ left: true }),   // the sides the toy has used up; the kit takes the others
       buttons: { a: () => {}, x: () => {} },           // b and y hide the dock unless the toy takes them
       ar: true,                        // offer "Your Room" too
       near: 0.05, far: 200,            // metres
       onStart: (info) => {}, onEnd: () => {}           // info: { mode: 'vr' | 'ar', passthrough, session }
     });

   The toy's own loop only has to rest while somebody is inside:

     function frame(now) {
       requestAnimationFrame(frame);
       if (xr.active) return;
       step(now);
       scene(GooXR.viewOf({ proj, view, w: canvas.width, h: canvas.height }));
     }

   A view: { index, fbo, x, y, w, h, proj, view, vp, invVP, eye, R, U, F, tan, fovY, px, passthrough }
     · the framebuffer is bound, the viewport is set, and so is a scissor box: both eyes share one picture,
       and gl.clear would wipe the other eye's half without it. Leave SCISSOR_TEST on. Clearing is the toy's job
     · view takes toy units to metres before the eye, so gl_Position.w is metres
     · eye, R(ight), U(p), F(orward) are toy units and toy axes; px = pixels per unit at distance 1
     · an eye of a headset looks through a window that is NOT symmetric. A ray through the point u, v (0..1) goes along
       F + R * mix(tan[0], tan[1], u) + U * mix(tan[2], tan[3], v), or take it from invVP
     · passthrough: draw no background, fog or vignette, and leave premultiplied alpha

   A hand: { id: 'left' | 'right', kind: 'wand' | 'hand', on, origin, dir, up, tip, vel, trigger, grip, gripping, pinching, onDock, reach }
     · toy units and toy axes, the same two objects for ever; copy what you want to keep
     · onDock: this finger is at the dock right now. A toy that feels the tip has to leave it alone then, or one finger works two things
     · set reach to a distance (toy units) and its beam goes that far with a light at the end; null: short and faint

   xr: active, mode, passthrough, hands [left, right], level (2 everything, 1, 0: what the toy may leave out), head { pos, dir },
     world { toToy(p), toRoom(p), scale (metres in one toy unit) }, say(text, seconds), buzz(id, strength, ms), home(), enter(mode), leave(),
     dock { open, toggle(), where(id) (room metres, for tests) }

   In there: one grip carries and turns the world, two also stretch it. Right stick: turn, nearer, further. Left stick: walk.
   Bare hands: a pinch is the trigger, two pinches at once hold the world, a pinch while you look at your palm is the dock.
   ?preview=1 → nothing of this happens.   ?xrlevel=0|1|2 → that level, whatever the frames say.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.GooXR) return;

  const TAU = Math.PI * 2, SNAP = Math.PI / 6;
  const WALK = 1.3, PUSH = 1.1;            // metres a second: the left stick, and the right one that brings the world nearer
  const WAND = 0.09;                       // from the origin of the pointing ray to the tip of the wand
  const SOON = 0.1, TOGETHER = 0.3;        // a pinch waits this long to see whether it is one of two; two within this time are one grab
  const EYES = 1.6, SITS = 1.35;           // eyes of somebody who stands; below this they sit
  const REST = 0.77, DOWN = -0.675;        // the dock: metres from the eyes, and how far under the horizon (radians)
  const EM = 0.0172;                       // metres: 1.28° at REST. No text on the dock is smaller
  const PPM = 2000;                        // canvas pixels per metre of dock
  const JOINTS = 25, WRIST = 0, THUMB = 4, KNUCKLE = 6, INDEX = 9;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const wrap = (a) => a - TAU * Math.round(a / TAU);
  /** Goes toward a goal at the same pace at 60, 72 or 120 fps. */
  const ease = (now, goal, dt, seconds) => goal + (now - goal) * Math.exp(-dt / seconds);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const put3 = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; };

  /* ── turns and matrices ──────────────────────────────────────── */
  /** out = v turned by the quaternion q. */
  function turned(q, v, out) {
    const x = v[0], y = v[1], z = v[2], tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
    return put3(out, x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx);
  }
  /** The way a head faces on the floor. Looking straight up or down, the crown or the chin says it instead of the nose. */
  function yawOf(q) {
    const f = turned(q, [0, 0, -1], []); if (Math.abs(f[1]) < 0.96) return Math.atan2(-f[0], -f[2]);
    const u = turned(q, [0, 1, 0], []), s = f[1] > 0 ? 1 : -1; return Math.atan2(s * u[0], s * u[2]);
  }
  /** How far a thing turned about the upright axis between two poses, whatever else it did. */
  const twist = (now, was) => wrap(2 * Math.atan2(
    now[1] * was[3] - now[3] * was[1] + now[0] * was[2] - now[2] * was[0],
    now[3] * was[3] + now[0] * was[0] + now[1] * was[1] + now[2] * was[2]));

  /** out = a after b, column-major. `out` may not be a or b. */
  function mul(a, b, out) {
    for (let c = 0; c < 16; c += 4) for (let r = 0; r < 4; r++) out[c + r] = a[r] * b[c] + a[4 + r] * b[c + 1] + a[8 + r] * b[c + 2] + a[12 + r] * b[c + 3];
    return out;
  }
  function invert(m, out) {
    const a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], f = m[5], g = m[6], h = m[7], i = m[8], j = m[9], k = m[10], l = m[11], n = m[12], o = m[13], p = m[14], q = m[15];
    const A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g;
    const G = i * o - j * n, H = i * p - k * n, I = i * q - l * n, J = j * p - k * o, K = j * q - l * o, L = k * q - l * p;
    const t = 1 / (A * L - B * K + C * J + D * I - E * H + F * G);
    out[0] = (f * L - g * K + h * J) * t; out[1] = (c * K - b * L - d * J) * t; out[2] = (o * F - p * E + q * D) * t; out[3] = (k * E - j * F - l * D) * t;
    out[4] = (g * I - e * L - h * H) * t; out[5] = (a * L - c * I + d * H) * t; out[6] = (p * C - n * F - q * B) * t; out[7] = (i * F - k * C + l * B) * t;
    out[8] = (e * K - f * I + h * G) * t; out[9] = (b * I - a * K - d * G) * t; out[10] = (n * E - o * C + q * A) * t; out[11] = (j * C - i * E - l * A) * t;
    out[12] = (f * H - e * J - g * G) * t; out[13] = (a * J - b * H + c * G) * t; out[14] = (o * B - n * D - p * A) * t; out[15] = (i * D - j * B + k * A) * t;
    return out;
  }

  /* ── a view ──────────────────────────────────────────────────── */
  const m1 = new Float64Array(16), m2 = new Float64Array(16), m3 = new Float64Array(16);
  const M = () => new Float32Array(16);
  const blankView = () => ({ index: 0, fbo: null, x: 0, y: 0, w: 1, h: 1, proj: M(), view: M(), vp: M(), invVP: M(), eye: [0, 0, 0], R: [1, 0, 0], U: [0, 1, 0], F: [0, 0, -1], tan: [-1, 1, -1, 1], fovY: 1, px: 1, passthrough: false });
  /** Everything a shader wants to know about a camera, from its two matrices: { proj, view, w, h, x?, y?, fbo?, index?, passthrough? }.
   *  The flat page uses it as well, so there is one renderer. `out` is filled when given. */
  function viewOf(o, out) {
    const v = out || blankView(), p = o.proj, m = o.view, k = 1 / (Math.hypot(m[0], m[4], m[8]) || 1), a = -m[12] * k * k, b = -m[13] * k * k, c = -m[14] * k * k;
    v.index = o.index || 0; v.fbo = o.fbo || null; v.x = o.x || 0; v.y = o.y || 0; v.w = o.w; v.h = o.h; v.passthrough = !!o.passthrough;
    v.proj.set(p); v.view.set(m); v.vp.set(mul(p, m, m1)); v.invVP.set(invert(m1, m2));
    put3(v.R, m[0] * k, m[4] * k, m[8] * k); put3(v.U, m[1] * k, m[5] * k, m[9] * k); put3(v.F, -m[2] * k, -m[6] * k, -m[10] * k);
    put3(v.eye, m[0] * a + m[1] * b + m[2] * c, m[4] * a + m[5] * b + m[6] * c, m[8] * a + m[9] * b + m[10] * c);
    v.tan[0] = (p[8] - 1) / p[0]; v.tan[1] = (p[8] + 1) / p[0]; v.tan[2] = (p[9] - 1) / p[5]; v.tan[3] = (p[9] + 1) / p[5];
    v.fovY = 2 * Math.atan(1 / p[5]); v.px = v.h * p[5] / 2;
    return v;
  }

  /* ── where the toy's world is in the room ──────────────────────
     W = { x, y, z, yaw, s }: room = (x, y, z) + s * turn(yaw) * toy. Always upright. It is the world that moves, never the
     player: walking forward brings the world back. So the dock and the hands need no second space to live in. */
  function toRoom(W, p, out) {
    const c = Math.cos(W.yaw) * W.s, n = Math.sin(W.yaw) * W.s, x = p[0], z = p[2];
    return put3(out, W.x + c * x + n * z, W.y + W.s * p[1], W.z - n * x + c * z);
  }
  function toToy(W, p, out) {
    const c = Math.cos(W.yaw) / W.s, n = Math.sin(W.yaw) / W.s, x = p[0] - W.x, z = p[2] - W.z;
    return put3(out, c * x - n * z, (p[1] - W.y) / W.s, n * x + c * z);
  }
  /** The same for a direction: only the turn. */
  function dirToToy(W, d, out) { const c = Math.cos(W.yaw), n = Math.sin(W.yaw), x = d[0], z = d[2]; return put3(out, c * x - n * z, d[1], n * x + c * z); }
  function worldMatrix(W, out) {
    const c = Math.cos(W.yaw) * W.s, n = Math.sin(W.yaw) * W.s; out.fill(0);
    out[0] = c; out[2] = -n; out[5] = W.s; out[8] = n; out[10] = c; out[12] = W.x; out[13] = W.y; out[14] = W.z; out[15] = 1; return out;
  }
  const p1 = [0, 0, 0], p2 = [0, 0, 0];
  /** Moves the world so that its point `toy` lies at `room`. */
  function pin(W, toy, room) { W.x = W.y = W.z = 0; toRoom(W, toy, p1); W.x = room[0] - p1[0]; W.y = room[1] - p1[1]; W.z = room[2] - p1[2]; return W; }
  /** The world goes round the upright line through x, z. Turning oneself right is the world going round to the left. */
  function turnAbout(W, x, z, angle) {
    const c = Math.cos(angle), n = Math.sin(angle), dx = W.x - x, dz = W.z - z;
    W.x = x + c * dx + n * dz; W.z = z - n * dx + c * dz; W.yaw = wrap(W.yaw + angle); return W;
  }
  /** How the world hangs when nobody has touched it. head = { x, y, z, yaw }. */
  function hang(h, head, W) {
    const low = head.y > 0.3 && head.y < SITS ? head.y - EYES : 0;    // somebody on a chair gets it as far below the eyes as somebody who stands
    W.s = h.size / (2 * h.radius); W.yaw = wrap(head.yaw + h.yaw);
    return pin(W, h.center, put3(p2, head.x - Math.sin(head.yaw) * h.ahead, Math.max(0.4, h.height + low), head.z - Math.cos(head.yaw) * h.ahead));
  }
  function homeOf(h) {
    const o = Object.assign({ center: [0, 0, 0], radius: 1, size: 0.9, height: 1.15, ahead: 0.95, yaw: 0 }, h);
    for (const k of ['radius', 'size']) if (!(o[k] > 0)) throw new Error('GooXR: home.' + k + ' has to be a number over 0');
    return o;
  }

  /**
   * One or two hands on the world. update(W, a, b, min, max) every frame with the hands that hold it ({ p, q } or null).
   * What a hand took hold of stays under it: one hand carries it and turns it by the wrist, two hands keep both their points, so apart
   * is bigger and round is a turn. The world cannot tilt, so with hands at unlike heights the point between them is the one that holds.
   */
  function makeGrab() {
    const held = [0, 1].map(() => ({ on: false, toy: [0, 0, 0], q: [0, 0, 0, 1] })), mid = [0, 0, 0], at = [0, 0, 0]; let long = 1, way = 0;
    const one = (W, h, a) => { W.yaw = wrap(W.yaw + twist(a.q, h.q)); pin(W, h.toy, a.p); };
    return {
      get hands() { return held[0].on + held[1].on; },
      update(W, a, b, min, max) {
        const [A, B] = held, both = a && b, flat = both ? Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]) : 0, now = both ? Math.atan2(b.p[0] - a.p[0], b.p[2] - a.p[2]) : 0;
        if (both && A.on && B.on) {
          W.s = clamp(Math.max(0.03, dist(a.p, b.p)) / long, min, max);      // two hands cannot be nearer than that
          W.yaw = wrap(W.yaw + wrap(now - way) * clamp((flat - 0.04) / 0.08, 0, 1));       // hands one over the other have no way between them
          pin(W, mid, put3(at, (a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2, (a.p[2] + b.p[2]) / 2));
        } else if (a && A.on && !B.on) one(W, A, a); else if (b && B.on && !A.on) one(W, B, b);
        if (!!a !== A.on || !!b !== B.on) {                  // somebody took hold or let go: from here on, these points
          if (a) toToy(W, a.p, A.toy); if (b) toToy(W, b.p, B.toy);
          if (both) { put3(mid, (A.toy[0] + B.toy[0]) / 2, (A.toy[1] + B.toy[1]) / 2, (A.toy[2] + B.toy[2]) / 2); long = Math.max(0.03 / W.s, dist(A.toy, B.toy)); }
        }
        way = now; A.on = !!a; B.on = !!b;
        for (let i = 0; i < 4; i++) { if (a) A.q[i] = a.q[i]; if (b) B.q[i] = b.q[i]; }
      },
      release() { held[0].on = held[1].on = false; }
    };
  }

  /* ── sticks and buttons ──────────────────────────────────────── */
  /** A round dead zone, stretched so that motion starts from nothing at its rim, and a curve that makes small pushes slow. */
  function stick(x, y, out) {
    const d = Math.hypot(x, y), k = !(d > 0.16) ? 0 : Math.min(1, (d - 0.16) / 0.8); out[0] = k && (x / d) * k * k; out[1] = k && (y / d) * k * k; return out;
  }
  /** update(value) -> 1 on the frame it goes down, -1 on the frame it comes up, else 0. Down above `on`, up below `off`: no chatter at the edge. */
  function makeButton(on = 0.5, off = on) {
    let deaf = false;
    const b = {
      down: false, value: 0,
      update(value) {
        const v = value > 0 ? value : 0, was = b.down;
        if (deaf) { if (v > off || v >= on) return 0; deaf = false; }
        b.value = v; b.down = was ? v > off || v >= on : v >= on; return b.down === was ? 0 : b.down ? 1 : -1;
      },
      reset() { b.down = deaf = false; b.value = 0; },
      /** As reset(), and a finger that is on it now means nothing until it has let go once: it pressed something else, somewhere else. */
      mute() { b.reset(); deaf = true; }
    };
    return b;
  }
  /** A stick used as four buttons. The way is decided once: rolling the stick round its rim is one push, not four. */
  function makeFlick(on = 0.6, off = 0.3) {
    const f = {
      at: null,
      update(x, y) {
        const d = Math.max(Math.abs(x), Math.abs(y));
        if (f.at === null && d >= on) return (f.at = Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'forward' : 'back');
        if (f.at !== null && d <= off) f.at = null; return null;
      },
      mute() { f.at = 'none'; }
    };
    return f;
  }
  /** Takes the tremble out of a bare hand (one-euro): slow fingers are held still, fast ones are followed at once. */
  function makeSteady() {
    const at = [0, 0, 0], going = [0, 0, 0]; let on = false;
    return {
      update(p, dt) {
        if (!on) { on = true; put3(going, 0, 0, 0); put3(at, p[0], p[1], p[2]); return p; }
        for (let i = 0; i < 3; i++) going[i] = ease(going[i], (p[i] - at[i]) / Math.max(dt, 0.001), dt, 0.09);
        const k = 1 - Math.exp(-TAU * (1.4 + 24 * Math.hypot(going[0], going[1], going[2])) * dt);
        for (let i = 0; i < 3; i++) p[i] = at[i] += (p[i] - at[i]) * k; return p;
      },
      reset() { on = false; }
    };
  }

  /* ── what the picture may cost ─────────────────────────────────
     Down is quick, up is slow, and a rung that broke under us is not tried again soon. First the toy leaves something out,
     only then the picture gets softer.
     A display that is slower than it says looks just like a machine that is evenly too slow. Only trying tells them apart: evenly late on
     the lowest rung, it shows everything once, for a second. If a frame then takes no longer, leaving things out was for nothing. */
  const RUNGS = [[0, 0.6], [0, 0.7], [0, 0.85], [0, 1], [1, 1], [2, 1]];
  function makeLadder() {
    const top = RUNGS.length - 1; let at = top, sum = 0, off = 0, n = 0, slow = 0, smooth = 0, climb = 4, climbed = Infinity, quiet = 3, own = 0, before = 0, bare = 0;     // bare: what a frame took on the lowest rung, while everything is shown to compare
    const go = (to) => { at = to; sum = off = n = slow = smooth = 0; quiet = 0.6; };
    return {
      get level() { return RUNGS[at][0]; }, get sharp() { return RUNGS[at][1]; }, get rung() { return at; },
      grace(seconds) { quiet = Math.max(quiet, seconds); sum = off = n = 0; },
      /** `gap`: seconds since the last frame; `frame`: seconds a frame of this headset should take. True when the rung changed. */
      step(gap, frame) {
        if (!(gap > 0) || gap > 0.25) return false;          // longer than that is a pause, not a slow frame
        climbed += gap; if (quiet > 0) { quiet -= gap; return false; }
        sum += gap; n++; off += Math.abs(gap - (before || gap)); before = gap; if (sum < 0.5) return false;
        const mean = sum / n, steady = off / sum < 0.15, late = mean / frame; sum = off = n = 0;
        if (mean < own * 0.95) own = 0;
        const rate = mean / Math.max(frame, own);
        if (bare) {
          const same = steady && Math.abs(mean / bare - 1) < 0.03; bare = 0; if (same) { own = mean; climbed = Infinity; return false; }
          if (rate > 1.12) { climb = Math.min(240, climb * 4); go(0); return true; }
        }
        if (rate > 1.12) {
          smooth = 0; if (++slow < 2) return false;
          if (at > 0) { if (climbed < 12) climb = Math.min(240, climb * 4); go(at - 1); return true; }
          if (steady && late < 1.6 && climbed >= climb) { bare = mean; climbed = 0; go(top); return true; }
        } else { slow = 0; smooth = rate < 1.05 ? smooth + 0.5 : 0; if (smooth >= climb && at < top) { climbed = 0; go(at + 1); return true; } }
        return false;
      }
    };
  }

  /* ── the dock: where everything sits, what is touched ──────────
     Metres on the sheet: x from its left edge, y DOWN from its top. The sheet is bent round the eyes. */
  const PAD = 0.018, GAP = 0.009, TALL = 0.05, WIDE = 0.64;
  /** items: [{ id, label, on, press }]; measure(text, size, bold) -> metres. The last two (Recentre, Exit) are the kit's own. */
  function layout(title, hint, items, measure) {
    const lines = []; let y = PAD * 0.8, w = 0;
    if (title) { lines.push({ text: title, size: 0.025, bold: true, y: y + 0.0165 }); w = Math.max(w, measure(title, 0.025, true)); y += 0.035; }
    for (const text of hint ? fold(hint, WIDE - 2 * PAD, (s) => measure(s, EM, false)) : []) { lines.push({ text, size: EM, bold: false, y: y + 0.0115 }); w = Math.max(w, measure(text, EM, false)); y += 0.0235; }
    if (lines.length) y += 0.008;
    const cells = [], rows = [[]]; let x = 0;
    items.forEach((it, i) => {
      const wide = (e) => clamp(measure(e.label, EM, true) + 0.036, 0.074, 0.3), cw = wide(it), mine = i === items.length - 2, lead = mine && x ? 0.02 : 0;
      if (x && x + lead + cw + (mine ? GAP + wide(items[i + 1]) : 0) > WIDE - 2 * PAD) { rows.push([]); x = 0; }      // the kit's own two stay side by side
      const c = { id: it.id, label: String(it.label), on: !!it.on, press: it.press, kind: i === items.length - 1 ? 'exit' : mine ? 'own' : 'menu', x: x + (x ? lead : 0), y: y + (rows.length - 1) * (TALL + GAP), w: cw, h: TALL };
      x = c.x + cw + GAP; rows[rows.length - 1].push(c); cells.push(c);
    });
    for (const r of rows) if (r.length) w = Math.max(w, r[r.length - 1].x + r[r.length - 1].w);
    w = Math.min(WIDE, w + 2 * PAD); y += rows.length * (TALL + GAP) - GAP + PAD * 0.8;
    for (const r of rows) if (r.length) { const l = r[r.length - 1], left = (w - l.x - l.w) / 2; for (const c of r) c.x += left; }
    return { w, h: y, lines, cells };
  }
  /** One line, or two when it has to be. */
  function fold(text, max, measure) {
    if (measure(text) <= max) return [text];
    const words = text.split(' '); let a = words.shift(); while (words.length && measure(a + ' ' + words[0]) <= max) a += ' ' + words.shift();
    return words.length ? [a, words.join(' ')] : [a];
  }
  /** The button under a point of the sheet. Half a gap belongs to each neighbour, so a trembling ray never falls between two. */
  function pick(lay, x, y) {
    for (const c of lay.cells) if (Math.abs(x - c.x - c.w / 2) <= (c.w + GAP) / 2 && Math.abs(y - c.y - c.h / 2) <= (c.h + GAP) / 2) return c;
    return null;
  }
  /** A ray against the bent sheet, in its own space (origin in its middle, z to the reader, who sits at z = R). Only its face can be hit.
   *  out = [distance, x along the arc, y], both from the middle. */
  function rayOnSheet(o, d, R, out) {
    const cz = o[2] - R, a = d[0] * d[0] + d[2] * d[2], b = o[0] * d[0] + cz * d[2], disc = b * b - a * (o[0] * o[0] + cz * cz - R * R); if (a < 1e-9 || disc < 0) return false;
    const t = (-b + Math.sqrt(disc)) / a, th = Math.atan2(o[0] + d[0] * t, R - o[2] - d[2] * t);      // the far root leaves the cylinder, so it always meets the inner side
    if (t < 0 || Math.abs(th) > 1.5) return false; put3(out, t, th * R, o[1] + d[1] * t); return true;
  }
  /** A point near the sheet: out[0] is its height over the face (negative: pushed through). */
  function pointOnSheet(p, R, out) { const th = Math.atan2(p[0], R - p[2]); if (Math.abs(th) > 1.5) return false; put3(out, R - Math.hypot(p[0], p[2] - R), th * R, p[1]); return true; }

  /* ── what is drawn: glass, wands, hands, beams, lights ───────── */
  const HEAD = '#version 300 es\nprecision highp float;\n', BEND = 0.9;    // the glass is bent round a point this share of REST before it
  const SHEET_V = HEAD + `layout(location=0) in vec2 aP;uniform mat4 uVP,uM;uniform vec3 uEye;uniform vec2 uHalf;uniform float uBend;out vec2 vP;out float vFace;
void main(){vP=aP*2.*uHalf;float a=vP.x*uBend;vec4 w=uM*vec4(sin(a)/uBend,vP.y,(1.-cos(a))/uBend,1.);vFace=dot(uEye-w.xyz,mat3(uM)*vec3(-sin(a),0.,cos(a)));gl_Position=uVP*w;}`;
  const SHEET_F = HEAD + `in vec2 vP;in float vFace;uniform sampler2D uMap;uniform vec2 uHalf;uniform vec4 uHotA,uHotB;uniform vec2 uHot;uniform float uAlpha;out vec4 o;
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return min(max(q.x,q.y),0.)+length(max(q,0.))-r;}
vec3 lit(vec4 c,float k){float d=box(vP-c.xy,c.zw,min(c.z,min(c.w,.018))),px=max(fwidth(d),1e-5);return vec3(.91,1.,.396)*k*(clamp(.5-(abs(d+.001)-.0013)/px,0.,1.)*.9+exp(-abs(d)*(d<0.?160.:300.))*.3+.08*step(d,0.));}
void main(){vec4 t=texture(uMap,vec2(.5,.5)+vec2(vP.x,-vP.y)/(2.*uHalf));if(vFace<0.)t=vec4(.09,.03,.13,1.)*t.a;
t.rgb+=(lit(uHotA,uHot.x)+lit(uHotB,uHot.y))*t.a;o=vec4(min(t.rgb,vec3(t.a)),t.a)*uAlpha;if(o.a<.004)discard;}`;
  const WAND_V = HEAD + `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;uniform mat4 uVP,uM;out vec3 vN,vW;out float vZ;
void main(){vec4 w=uM*vec4(aP,1.);vN=mat3(uM)*aN;vW=w.xyz;vZ=aP.z;gl_Position=uVP*w;}`;
  const WAND_F = HEAD + `in vec3 vN,vW;in float vZ;uniform vec3 uEye,uLed;uniform float uPress,uTime;out vec4 o;
void main(){vec3 n=normalize(vN),v=normalize(uEye-vW);if(dot(n,v)<0.)n=-n;float nv=clamp(dot(n,v),0.,1.),f=pow(1.-nv,2.);
vec3 film=.5+.5*cos(6.2832*(vec3(0.,.36,.62)+nv*1.1+vZ*7.+uTime*.03));
vec3 c=vec3(.34,.16,.58)*(.45+.55*n.y*n.y)+film*(.16+.5*f)+vec3(.85,.65,1.)*f*.35+pow(clamp(dot(n,normalize(v+vec3(.25,.95,.35))),0.,1.),38.)*.8;
float led=1.-smoothstep(.0021,.0025,abs(vZ+.024)),tip=1.-smoothstep(-.0862,-.0848,vZ),neck=1.-smoothstep(-.036,-.029,vZ);
c=mix(c,uLed*(.75+.45*nv),led)+uLed*neck*(.2+.6*uPress)*(.4+.6*nv);c=mix(c,mix(uLed,vec3(1.),.35+.5*uPress),tip);o=vec4(min(c,1.),1.);}`;
  const PAIRS = [[1, 2], [2, 3], [3, 4]]; for (let f = 5; f < JOINTS; f += 5) for (let k = 0; k < 4; k++) PAIRS.push([f + k, f + k + 1]);
  PAIRS.push([0, 1], [0, 5], [0, 10], [0, 15], [0, 20], [6, 11], [11, 16], [16, 21]);     // the palm, and the skin between the knuckles
  const HAND_V = HEAD + `layout(location=0) in vec4 aP;uniform mat4 uVP;uniform vec4 uJ[${JOINTS}];out vec3 vN,vW;out float vTip;
const ivec2 B[${PAIRS.length}]=ivec2[${PAIRS.length}](${PAIRS.map((p) => `ivec2(${p})`).join()});
void main(){ivec2 k=B[gl_InstanceID];vec4 a=uJ[k.x],b=uJ[k.y];vec3 y=normalize(b.xyz-a.xyz+vec3(0.,1e-6,0.)),x=normalize(cross(y,abs(y.x)<.8?vec3(1.,0.,0.):vec3(0.,0.,1.))),z=cross(x,y);
vec3 n=x*aP.x+y*aP.y+z*aP.z;vec4 e=mix(a,b,aP.w);vN=n;vTip=(k.y==${THUMB}||k.y==${INDEX})?aP.w:0.;vW=e.xyz+n*e.w;gl_Position=uVP*vec4(vW,1.);}`;
  const HAND_F = HEAD + `in vec3 vN,vW;in float vTip;uniform vec3 uEye;uniform float uPress;out vec4 o;
void main(){vec3 n=normalize(vN);float nv=clamp(dot(n,normalize(uEye-vW)),0.,1.),f=pow(1.-nv,1.9);vec3 film=.5+.5*cos(6.2832*(vec3(0.,.36,.62)+nv*1.1+n.x*.2));
vec3 c=vec3(.36,.18,.6)*(.5+.25*n.y)+film*(.08+.45*f)+vec3(.85,.65,1.)*f*.4+vec3(.91,1.,.396)*vTip*(.12+.8*uPress)*(.4+.6*nv);o=vec4(min(c,1.),1.);}`;
  const BEAM_V = HEAD + `layout(location=0) in vec2 aP;uniform mat4 uVP;uniform vec3 uEye,uO,uD;out vec2 vP;
void main(){vP=vec2(aP.x+.5,aP.y*2.);vec3 p=uO+uD*vP.x,e=p-uEye;p+=normalize(cross(uD,e)+1e-9)*vP.y*max(.0016,length(e)*.0022);gl_Position=uVP*vec4(p,1.);}`;
  const BEAM_F = HEAD + `in vec2 vP;uniform float uAlpha,uFull;out vec4 o;
void main(){float e=abs(vP.y),a=(1.-smoothstep(.5,1.,e))*smoothstep(0.,.06,vP.x)*mix(1.-smoothstep(.2,1.,vP.x),1.,uFull)*uAlpha;o=vec4(mix(vec3(.91,1.,.396),vec3(.85,.65,1.),smoothstep(.2,.8,e))*a,a);}`;
  const DOT_V = HEAD + `layout(location=0) in vec2 aP;uniform mat4 uVP;uniform vec3 uEye,uO;uniform float uR;out vec2 vP;
void main(){vP=aP*2.;vec3 n=normalize(uO-uEye),x=normalize(cross(n,vec3(0.,1.,1e-3))),y=cross(x,n);gl_Position=uVP*vec4(uO+(x*vP.x+y*vP.y)*max(uR,length(uO-uEye)*.006),1.);}`;
  const DOT_F = HEAD + `in vec2 vP;uniform float uAlpha;out vec4 o;
void main(){float r=length(vP);if(r>1.)discard;float h=1.-smoothstep(.16,.3,r),g=exp(-r*r*7.)*(1.-r),w=1.-smoothstep(.03,.12,abs(r-.62)),a=clamp(h+w+g*.4,0.,1.)*uAlpha;o=vec4(mix(vec3(.91,1.,.396),vec3(1.),h*.7)*a,a);}`;

  /** The wand: a six-sided crystal in one hand's length, a thread of glass and a bead of light at its tip. Positions and normals, interleaved. */
  function wandMesh() {
    const out = [], tri = (a, b, c) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]);
      if (l > 1e-12) for (const p of [a, b, c]) out.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l);
    };
    const lathe = (profile, sides) => {
      for (let i = 0; i < profile.length - 1; i++) for (let k = 0; k < sides; k++) {
        const at = ([r, z], j) => [Math.cos(j / sides * TAU) * r, Math.sin(j / sides * TAU) * r, z], a = at(profile[i], k), b = at(profile[i], k + 1), c = at(profile[i + 1], k), d = at(profile[i + 1], k + 1);
        tri(a, c, b); tri(b, c, d);
      }
    };
    lathe([[0, .066], [.0044, .06], [.0088, .042], [.0098, .02], [.0082, -.008], [.0062, -.019], [.0084, -.0215], [.0084, -.0265], [.0056, -.029], [.0034, -.036], [.0017, -.06], [.0016, -.087]], 6);
    lathe([[0, -.0848], [.0026, -.0855], [.0045, -.0874], [.0052, -.09], [.0045, -.0926], [.0026, -.0945], [0, -.0952]], 12);
    return new Float32Array(out);
  }
  /** One capsule, drawn once per bone: x y z on the unit ball, w says which end it belongs to. */
  function boneMesh() {
    const p = [], ix = [], around = 8, rows = [-1, -.7, 0, 0, .7, 1];
    rows.forEach((y, row) => { const w = Math.sqrt(1 - y * y); for (let k = 0; k < around; k++) p.push(Math.cos(k / around * TAU) * w, y, Math.sin(k / around * TAU) * w, row > 2 ? 1 : 0); });
    for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < around; k++) { const a = r * around + k, b = r * around + (k + 1) % around; ix.push(a, a + around, b, b, a + around, b + around); }
    return { p: new Float32Array(p), ix: new Uint16Array(ix) };
  }

  /* ── words and buttons on the glass ──────────────────────────── */
  const BODY = 'Nunito, ui-rounded, "Segoe UI", Roboto, system-ui, sans-serif', PIXEL = 'Silkscreen, ui-monospace, monospace';
  const fontOf = (size, bold) => `${bold ? 800 : 600} ${size * PPM}px ${BODY}`;
  function paintSheet(c, lay) {
    const X = (v) => v * PPM, W = X(lay.w), H = X(lay.h);
    const round = (x, y, w, h, r) => { c.beginPath(); c.roundRect(X(x), X(y), X(w), X(h), X(Math.min(r, w / 2, h / 2))); };
    const down = (y, h, ...stops) => { const g = c.createLinearGradient(0, X(y), 0, X(y + h)); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };
    const text = (s, x, y, size, colour, max, bold) => {
      c.font = fontOf(size, bold); c.fillStyle = colour; c.textAlign = 'center'; c.textBaseline = 'middle'; const w = c.measureText(s).width, q = Math.min(1, X(max) / w);
      while (q < 0.75 && s.length > 2 && c.measureText(s + '…').width > X(max) / 0.8) s = s.slice(0, -1);      // squeezed a little, then cut, never run over the edge
      if (q < 0.75) s += '…'; c.save(); c.translate(X(x), X(y)); c.scale(Math.min(1, X(max) / c.measureText(s).width), 1); c.fillText(s, 0, 0); c.restore();
    };
    c.clearRect(0, 0, W, H);
    round(0.001, 0.001, lay.w - 0.002, lay.h - 0.002, 0.03); c.fillStyle = down(0, lay.h, 'rgba(52,18,74,.95)', 'rgba(24,10,36,.95)', 'rgba(16,8,23,.95)'); c.fill();
    const rim = c.createLinearGradient(0, 0, W, H); ['#FF4BBF', '#B000FF', '#25D9FF', '#E8FF65'].forEach((s, i) => rim.addColorStop(i / 3, s)); c.strokeStyle = rim; c.lineWidth = X(0.0016); c.stroke();
    for (const l of lay.lines) text(l.text, lay.w / 2, l.y, l.size, l.bold ? '#F4E9FF' : '#D9A5FF', lay.w - 2 * PAD, l.bold);
    for (const b of lay.cells) {
      let ink = '#F4E9FF'; round(b.x, b.y, b.w, b.h, 0.018);
      if (b.kind === 'exit') { round(b.x, b.y + 0.002, b.w, b.h - 0.002, 0.018); c.fillStyle = '#7200C9'; c.fill(); round(b.x, b.y, b.w, b.h - 0.003, 0.018); c.fillStyle = down(b.y, b.h, '#FF74CD', '#F000A8', '#D80098'); ink = '#fff'; }
      else if (b.on) { c.fillStyle = down(b.y, b.h, '#F6FFB8', '#E8FF65', '#C9EE2E'); ink = '#100817'; }
      else c.fillStyle = b.kind === 'own' ? 'rgba(16,8,23,.55)' : down(b.y, b.h, 'rgba(244,233,255,.22)', 'rgba(217,165,255,.12)', 'rgba(217,165,255,.08)');
      c.fill(); if (!b.on && b.kind !== 'exit') { c.strokeStyle = 'rgba(244,233,255,.34)'; c.lineWidth = X(0.0009); c.stroke(); }
      text(b.label, b.x + b.w / 2, b.y + b.h / 2, EM, ink, b.w - 0.018, true);
    }
  }

  /* ── on the page ─────────────────────────────────────────────── */
  const CSS = `.gxr-short{display:none}@media (max-width:560px){.gxr-long{display:none}.gxr-short{display:inline}}
.gxr-bar{position:fixed;z-index:2147483000;top:calc(10px + env(safe-area-inset-top,0px));right:calc(10px + env(safe-area-inset-right,0px));display:flex;gap:6px}
.gxr-bar button{min-height:44px;padding:0 15px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(16,8,23,.72);color:#F4E9FF;font:400 11px/1 Silkscreen,ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
.gxr-say{position:fixed;z-index:2147483002;left:50%;bottom:calc(28px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);max-width:min(88vw,460px);padding:13px 20px;border-radius:22px;background:rgba(16,8,23,.92);border:1px solid rgba(255,255,255,.28);color:#F4E9FF;font:600 15px/1.4 Syne,system-ui,sans-serif;text-align:center;pointer-events:none}`;
  let styled = false, told = null, toldT = 0;
  function style() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
  /** Something the flat page has to say in words, because the headset did not open or closed by itself. */
  function tell(text) {
    style(); if (!told) { told = document.createElement('div'); told.className = 'gxr-say'; told.setAttribute('role', 'status'); }
    if (!told.isConnected) document.body.appendChild(told); told.textContent = text; clearTimeout(toldT); toldT = setTimeout(() => told.remove(), 6000);
  }

  /* ═══ create ═══════════════════════════════════════════════════ */
  function create(cfg) {
    const gl = cfg.gl, canvas = cfg.canvas || gl.canvas, shell = window.GooShell, quiet = !!(shell && shell.isPreview) || new URLSearchParams(location.search).has('preview');
    const W = { x: 0, y: 0, z: 0, yaw: 0, s: 1 }, want = { x: 0, y: 0, z: 0, yaw: 0, s: 1 }, head = { x: 0, y: EYES, z: 0, yaw: 0, q: [0, 0, 0, 1] }, eyes = { pos: [0, 0, 0], dir: [0, 0, -1] };
    const toyTrigger = cfg.trigger || null, toyButtons = cfg.buttons || {}, near = cfg.near || 0.05, far = cfg.far || 200;
    const pinned = /^[012]$/.test(new URLSearchParams(location.search).get('xrlevel') || '') ? +new URLSearchParams(location.search).get('xrlevel') : null;
    let session = null, space = null, layer = null, mode = null, through = false, asking = false, broken = false;     // broken: the graphics are gone for now
    let shift = null, last = 0, age = 0, t = 0, fresh = false, touched = false, homing = 0, scale = 1, asked = 1, ladder = makeLadder(), gear = null, before = null;
    const grab = makeGrab(), views = [], room = M(), still = () => !!(shell && shell.prefs && shell.prefs.reducedMotion);
    const home = () => homeOf(typeof cfg.home === 'function' ? cfg.home() : cfg.home);

    /* ── the toy's GL state: read, used, put back ─────────────────
       Asking the driver for blend and depth settings waits for the graphics process, far too long inside a headset's frame. So while a
       session runs the kit listens to the seven calls that change them. Everything else here the browser answers by itself. */
    const HEARD = ['blendFunc', 'blendFuncSeparate', 'blendEquation', 'blendEquationSeparate', 'depthFunc', 'depthMask', 'colorMask'], G = {}, heard = {};
    const CAPS = ['BLEND', 'CULL_FACE', 'DEPTH_TEST', 'STENCIL_TEST', 'SCISSOR_TEST', 'POLYGON_OFFSET_FILL', 'SAMPLE_ALPHA_TO_COVERAGE', 'SAMPLE_COVERAGE', 'RASTERIZER_DISCARD'].map((k) => gl[k]);
    for (const k of HEARD) G[k] = gl[k].bind(gl);
    let listening = null;
    function ask(o) {
      const P = (k) => gl.getParameter(gl[k]), c = P('COLOR_WRITEMASK');
      o.s = P('BLEND_SRC_RGB'); o.d = P('BLEND_DST_RGB'); o.sa = P('BLEND_SRC_ALPHA'); o.da = P('BLEND_DST_ALPHA'); o.e = P('BLEND_EQUATION_RGB'); o.ea = P('BLEND_EQUATION_ALPHA'); o.f = P('DEPTH_FUNC'); o.m = P('DEPTH_WRITEMASK');
      o.r = c[0]; o.g = c[1]; o.b = c[2]; o.a = c[3];
    }
    function listen() {
      const h = heard, own = HEARD.map((k) => Object.getOwnPropertyDescriptor(gl, k)); ask(h);
      gl.blendFunc = (s, d) => { h.s = h.sa = s; h.d = h.da = d; G.blendFunc(s, d); }; gl.blendFuncSeparate = (s, d, sa, da) => { h.s = s; h.d = d; h.sa = sa; h.da = da; G.blendFuncSeparate(s, d, sa, da); };
      gl.blendEquation = (e) => { h.e = h.ea = e; G.blendEquation(e); }; gl.blendEquationSeparate = (e, ea) => { h.e = e; h.ea = ea; G.blendEquationSeparate(e, ea); };
      gl.depthFunc = (f) => { h.f = f; G.depthFunc(f); }; gl.depthMask = (m) => { h.m = !!m; G.depthMask(m); }; gl.colorMask = (r, g, b, a) => { h.r = !!r; h.g = !!g; h.b = !!b; h.a = !!a; G.colorMask(r, g, b, a); };
      listening = () => { HEARD.forEach((k, i) => { delete gl[k]; if (own[i]) Object.defineProperty(gl, k, own[i]); }); listening = null; };
    }
    /** What the kit is about to touch. `all`: the framebuffer, viewport and scissor box as well, for the way in and out. */
    function keep(o, all) {
      const P = (k) => gl.getParameter(gl[k]);
      o.prog = P('CURRENT_PROGRAM'); o.vao = P('VERTEX_ARRAY_BINDING'); o.buf = P('ARRAY_BUFFER_BINDING'); o.unit = P('ACTIVE_TEXTURE'); gl.activeTexture(gl.TEXTURE0); o.tex = P('TEXTURE_BINDING_2D'); o.samp = P('SAMPLER_BINDING');
      if (!o.caps) o.caps = []; for (let i = 0; i < CAPS.length; i++) o.caps[i] = gl.isEnabled(CAPS[i]);
      if (listening) Object.assign(o, heard); else ask(o);
      if (all) { o.fbo = P('DRAW_FRAMEBUFFER_BINDING'); o.read = P('READ_FRAMEBUFFER_BINDING'); o.port = P('VIEWPORT'); o.cut = P('SCISSOR_BOX'); }
      return o;
    }
    function putBack(o, all) {     // after a whole session some of it may have been thrown away by the toy
      const has = (is, x) => (x && (!all || gl[is](x)) ? x : null);
      gl.useProgram(has('isProgram', o.prog)); gl.bindVertexArray(has('isVertexArray', o.vao)); gl.bindBuffer(gl.ARRAY_BUFFER, has('isBuffer', o.buf));
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, has('isTexture', o.tex)); gl.bindSampler(0, has('isSampler', o.samp)); gl.activeTexture(o.unit);
      for (let i = 0; i < CAPS.length; i++) if (o.caps[i]) gl.enable(CAPS[i]); else gl.disable(CAPS[i]);
      G.blendFuncSeparate(o.s, o.d, o.sa, o.da); G.blendEquationSeparate(o.e, o.ea); G.depthFunc(o.f); G.depthMask(o.m); G.colorMask(o.r, o.g, o.b, o.a);
      if (!all) return;
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, has('isFramebuffer', o.fbo)); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, has('isFramebuffer', o.read)); gl.viewport(o.port[0], o.port[1], o.port[2], o.port[3]); gl.scissor(o.cut[0], o.cut[1], o.cut[2], o.cut[3]);
    }

    /* ── the kit's own programs and shapes, made on the way in: a shader made in the middle of a headset's frame is a black flash ── */
    function makeGear() {
      const program = (vs, fs) => {
        const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s); }
        gl.linkProgram(p); return p;
      };
      const g = {}; for (const [k, vs, fs] of [['sheet', SHEET_V, SHEET_F], ['wand', WAND_V, WAND_F], ['hand', HAND_V, HAND_F], ['beam', BEAM_V, BEAM_F], ['dot', DOT_V, DOT_F]]) g[k] = { p: program(vs, fs) };
      for (const k in g) {
        const p = g[k].p, u = g[k].u = {}; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('GooXR ' + k + ': ' + (gl.getProgramInfoLog(p) || gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join()));
        for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
      }
      const shape = (data, attrs, stride, index) => {
        const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        attrs.forEach(([size, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride * 4, at * 4); });
        if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
        return { v, n: index ? index.length : data.length / stride };
      };
      const strip = []; for (let i = 0; i <= 24; i++) strip.push(i / 24 - 0.5, -0.5, i / 24 - 0.5, 0.5); g.strip = shape(new Float32Array(strip), [[2, 0]], 2);
      g.wandShape = shape(wandMesh(), [[3, 0], [3, 3]], 6); const b = boneMesh(); g.bones = shape(b.p, [[4, 0]], 4, b.ix); gl.bindVertexArray(null);
      return g;
    }

    /* ── one hand ────────────────────────────────────────────────── */
    function makeSide(id) {
      return {
        id, source: null, kind: null, seen: false, blind: 0, sure: false,
        does: 'idle',                       // what the trigger or pinch is doing: idle | soon | toy | dock | world | spent
        world: false, wants: false, since: 0, hit: null, over: null, near: 0, glass: false, plain: false, poked: false, armed: false, calm: 0, off: 0, menuAt: -9, pull: 0, squeeze: 0, b1: false, b2: false, b4: false, axes: [0, 0],
        o: [0, 0, 0], q: [0, 0, 0, 1], d: [0, 0, -1], up: [0, 1, 0], tip: [0, 0, 0], finger: [0, 0, 0], palm: [0, 0, 0], last: [NaN, 0, 0], vel: [0, 0, 0], speed: 0, gap: 0.1,      // all in the room
        at: { p: [0, 0, 0], q: [0, 0, 0, 1] }, spot: [0, 0, 0], shine: 0,
        trigger: makeButton(0.35, 0.2), grip: makeButton(0.5, 0.3), one: makeButton(), two: makeButton(), menu: makeButton(), flick: makeFlick(), steady: makeSteady(),
        joints: null, poses: new Float32Array(JOINTS * 16), radii: new Float32Array(JOINTS), J: new Float32Array(JOINTS * 4), M: M(),
        hand: { id, kind: 'wand', on: false, origin: [0, 0, 0], dir: [0, 0, -1], up: [0, 1, 0], tip: [0, 0, 0], vel: [0, 0, 0], trigger: 0, grip: 0, gripping: false, pinching: false, onDock: false, reach: null }
      };
    }
    const left = makeSide('left'), right = makeSide('right'), sides = [left, right], other = (s) => (s === left ? right : left), pressed = new Set();
    const b1 = [0, 0, 0], b2 = [0, 0, 0], b3 = [0, 0, 0];

    function buzz(id, strength, ms) {
      const s = id === 'left' ? left : right, g = s.source && s.source.gamepad, a = g && ((g.hapticActuators && g.hapticActuators[0]) || g.vibrationActuator); if (!a) return;
      try { const p = a.pulse ? a.pulse(strength, ms) : a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength }); if (p && p.catch) p.catch(() => {}); } catch (e) { /* a controller that cannot shake is still a controller */ }
    }

    /* ── the trigger, and whom it belongs to ─────────────────────── */
    function toyDown(s) { s.does = 'toy'; s.hand.pinching = s.kind === 'hand'; if (toyTrigger && toyTrigger.down) toyTrigger.down(s.hand); }
    function toyUp(s) { if (s.does !== 'toy') return; s.does = 'spent'; s.hand.pinching = false; if (toyTrigger && toyTrigger.up) toyTrigger.up(s.hand); }
    function hold(s) { s.world = true; s.wants = false; touched = true; homing = 0; buzz(s.id, 0.5, 28); }
    const palmed = (s) => { put3(b1, head.x - s.at.p[0], head.y - s.at.p[1], head.z - s.at.p[2]); const d = Math.hypot(b1[0], b1[1], b1[2]); return d > 0.12 && d < 0.75 && (b1[0] * s.palm[0] + b1[1] * s.palm[1] + b1[2] * s.palm[2]) / d > 0.72; };
    function begin(s) {
      if (s.world || s.poked) { s.does = 'spent'; return; }
      if (s.hit) { s.does = 'dock'; s.over = s.hit.id; buzz(s.id, 0.55, 22); return; }
      if (s.glass) { s.does = 'spent'; return; }              // between two buttons: missed, but not meant for what is behind the dock
      if (s.kind !== 'hand') { if (toyTrigger) toyDown(s); else s.does = 'spent'; return; }
      if (palmed(s)) { s.does = 'spent'; if (t - s.menuAt > 0.6) { s.menuAt = t; dock.toggle(); } return; }
      const o = other(s), bare = o.kind === 'hand' && o.seen;
      if (!toyTrigger || (bare && o.does === 'world')) { s.does = 'world'; hold(s); return; }
      if (bare && (o.does === 'soon' || (o.does === 'toy' && t - o.since < TOGETHER))) { toyUp(o); s.does = o.does = 'world'; hold(s); hold(o); return; }    // two at once were never meant for the toy
      s.does = 'soon'; s.since = t;
    }
    function act(s) {
      const edge = s.trigger.update(s.pull); s.hand.trigger = s.trigger.value;
      if (edge === 1) begin(s);
      if (s.does === 'soon' && (!s.trigger.down || t - s.since >= SOON)) toyDown(s);
      if (edge === -1) {
        if (s.does === 'toy') toyUp(s); else if (s.does === 'dock') { const c = s.hit && s.hit.id === s.over ? s.hit : null; s.over = null; if (c) { s.does = 'idle'; dock.press(c); return; } } else if (s.does === 'world') s.world = false;
        s.does = 'idle';
      } else if (s.does === 'toy' && toyTrigger.move) toyTrigger.move(s.hand);
      if (s.one.update(s.b1) === 1) { const f = toyButtons[s.id === 'left' ? 'x' : 'a']; if (f) f(s.hand); }
      if (s.two.update(s.b2) === 1) { const f = toyButtons[s.id === 'left' ? 'y' : 'b']; if (f) f(s.hand); else dock.toggle(); }
      if (s.menu.update(s.b4) === 1 && t - s.menuAt > 0.6) { s.menuAt = t; dock.toggle(); }       // the Quest's own palm pinch, when the browser passes it on
    }
    /** Lets go of everything a hand has, without firing any button it was on. `after`: what it holds down now means nothing until it was let go. */
    function drop(s) {
      s.world = s.wants = false; s.over = null; s.hit = null; s.near = s.off = 0; s.poked = s.armed = s.hand.onDock = false; if (s.does === 'toy') toyUp(s); s.does = 'idle';
      for (const b of [s.trigger, s.grip, s.one, s.two, s.menu]) b.mute(); s.flick.mute(); s.steady.reset(); s.last[0] = NaN; s.hand.trigger = s.hand.grip = 0; s.hand.gripping = false; s.hand.reach = null;
    }

    /* ── reading the headset ─────────────────────────────────────── */
    function connect(s, source) {
      if (s.source) drop(s);
      s.source = source; s.kind = !source ? null : source.hand && source.targetRayMode === 'tracked-pointer' ? 'hand' : 'wand'; s.seen = s.sure = false; s.blind = 0; s.joints = s.kind === 'hand' ? Array.from(source.hand.values()) : null;
      s.plain = !!source && !(source.gamepad && source.gamepad.buttons.length) && !source.hand;      // a finger on a phone's screen, a viewer one looks through: no buttons to read, only select events
      for (const b of [s.trigger, s.grip, s.one, s.two, s.menu]) if (s.plain) b.reset(); else b.mute(); s.flick.mute();          // the trigger that pressed "Enter VR" is still down when the room opens
      s.hand.kind = s.kind || 'wand';
    }
    function assign() {
      const wants = { left: null, right: null }, list = session.inputSources;
      for (const c of list) { const h = c.handedness; if (h === 'left' || h === 'right') wants[h] = wants[h] && wants[h].targetRayMode === 'tracked-pointer' ? wants[h] : c; }
      for (const c of list) if (c.handedness === 'none') { if (!wants.right || wants.right === c) wants.right = c; else if (!wants.left) wants.left = c; }
      for (const s of sides) if (s.source !== wants[s.id]) { if (!wants[s.id] && s.plain && s.seen) { s.pull = 0; act(s); if (!session) return; } connect(s, wants[s.id]); }       // a finger that leaves the screen has let go, it was not lost
    }
    function read(s, frame, dt) {
      const c = s.source; s.pull = s.squeeze = 0; s.b1 = s.b2 = s.b4 = false; s.axes[0] = s.axes[1] = 0;
      if (!c) { s.seen = false; return; }
      const pose = frame.getPose(c.targetRaySpace, space); let ok = !!pose;
      if (pose) {
        const p = pose.transform.position, r = pose.transform.orientation; put3(s.o, p.x, p.y, p.z); s.q[0] = r.x; s.q[1] = r.y; s.q[2] = r.z; s.q[3] = r.w;
        // a controller out of the cameras' sight goes on by dead reckoning: good for a moment, then it drifts through the room
        if (!pose.emulatedPosition) { s.sure = true; s.blind = 0; } else if (s.sure && (s.blind += dt) > 0.5) ok = false;
      }
      const pad = c.gamepad, b = pad && pad.buttons, on = (i) => !!(b && b[i] && b[i].pressed);
      if (s.kind === 'hand') { ok = readFingers(s, frame, on(0)) && ok; s.b4 = on(4); }
      else if (s.plain) s.pull = pressed.has(c) ? 1 : 0;
      else { s.pull = b[0] ? b[0].value : 0; s.squeeze = b[1] ? b[1].value : 0; s.b1 = on(4); s.b2 = on(5); const x = pad.axes, k = x.length > 3 ? 2 : 0; s.axes[0] = x[k] || 0; s.axes[1] = x[k + 1] || 0; }
      if (!ok) { if (s.seen) drop(s); s.seen = false; return; }
      s.seen = true; turned(s.q, put3(b1, 0, 0, -1), s.d); turned(s.q, put3(b1, 0, 1, 0), s.up);
      if (s.kind === 'hand') placeFingers(s, dt);
      else {
        for (let i = 0; i < 3; i++) s.tip[i] = s.o[i] + s.d[i] * WAND; put3(s.finger, s.tip[0], s.tip[1], s.tip[2]); put3(s.palm, 0, 0, 0);
        const g = c.gripSpace && frame.getPose(c.gripSpace, space), p = g ? g.transform.position : null, r = g ? g.transform.orientation : null;
        put3(s.at.p, p ? p.x : s.o[0], p ? p.y : s.o[1], p ? p.z : s.o[2]); for (let i = 0; i < 4; i++) s.at.q[i] = r ? (i === 0 ? r.x : i === 1 ? r.y : i === 2 ? r.z : r.w) : s.q[i];
      }
      const steady = Number.isFinite(s.last[0]) && dt > 0; let v = 0;
      for (let i = 0; i < 3; i++) { s.vel[i] = steady ? ease(s.vel[i], (s.tip[i] - s.last[i]) / dt, dt, 0.04) : 0; s.last[i] = s.tip[i]; v += s.vel[i] * s.vel[i]; } s.speed = Math.sqrt(v);
    }
    const joint = (s, i, out) => put3(out, s.poses[i * 16 + 12], s.poses[i * 16 + 13], s.poses[i * 16 + 14]);
    function readFingers(s, frame, pressedNow) {
      const j = s.poses; if (!frame.fillPoses(s.joints, space, j) && !(Number.isFinite(j[INDEX * 16 + 12]) && Number.isFinite(j[THUMB * 16 + 12]) && Number.isFinite(j[12]))) return false;
      frame.fillJointRadii(s.joints, s.radii); s.gap = dist(joint(s, INDEX, b1), joint(s, THUMB, b2));
      s.pull = pressedNow || s.gap < 0.013 ? 1 : s.gap > 0.027 ? 0 : s.trigger.down ? 0.5 : 0; return true;
    }
    function placeFingers(s, dt) {
      const j = s.poses; joint(s, INDEX, s.finger); joint(s, THUMB, b2); for (let i = 0; i < 3; i++) s.tip[i] = (s.finger[i] + b2[i]) / 2; s.steady.update(s.tip, dt);
      put3(s.palm, -j[WRIST + 4], -j[WRIST + 5], -j[WRIST + 6]); put3(s.up, j[WRIST + 4], j[WRIST + 5], j[WRIST + 6]); put3(s.at.p, s.tip[0], s.tip[1], s.tip[2]); quatOf(j, s.at.q);
      for (let i = 0; i < JOINTS; i++) { const k = i * 16 + 12; if (Number.isFinite(j[k])) { s.J[i * 4] = j[k]; s.J[i * 4 + 1] = j[k + 1]; s.J[i * 4 + 2] = j[k + 2]; s.J[i * 4 + 3] = (s.radii[i] > 0 ? s.radii[i] : 0.008) * 0.94; } }
    }
    /** The turn in a matrix without scale. */
    function quatOf(m, q) {
      const w = Math.sqrt(Math.max(0, 1 + m[0] + m[5] + m[10])) / 2, x = Math.sqrt(Math.max(0, 1 + m[0] - m[5] - m[10])) / 2, y = Math.sqrt(Math.max(0, 1 - m[0] + m[5] - m[10])) / 2, z = Math.sqrt(Math.max(0, 1 - m[0] - m[5] + m[10])) / 2, top = Math.max(w, x, y, z), k = 0.25 / top;
      if (top === w) { q[0] = (m[6] - m[9]) * k; q[1] = (m[8] - m[2]) * k; q[2] = (m[1] - m[4]) * k; q[3] = w; } else if (top === x) { q[0] = x; q[1] = (m[1] + m[4]) * k; q[2] = (m[8] + m[2]) * k; q[3] = (m[6] - m[9]) * k; }
      else if (top === y) { q[0] = (m[1] + m[4]) * k; q[1] = y; q[2] = (m[6] + m[9]) * k; q[3] = (m[8] - m[2]) * k; } else { q[0] = (m[8] + m[2]) * k; q[1] = (m[6] + m[9]) * k; q[2] = z; q[3] = (m[1] - m[4]) * k; }
      return q;
    }
    /** What the toy sees of a hand: the same thing in its own units, taken after the world was moved. */
    function publish(s) {
      const h = s.hand; h.on = s.seen; h.gripping = s.world; h.trigger = s.trigger.value; h.grip = s.grip.value; if (!s.seen) return;
      toToy(W, s.o, h.origin); toToy(W, s.tip, h.tip); dirToToy(W, s.d, h.dir); dirToToy(W, s.up, h.up); dirToToy(W, s.vel, h.vel); for (let i = 0; i < 3; i++) h.vel[i] /= W.s;
    }

    /* ── moving the world ────────────────────────────────────────── */
    const push = [0, 0]; let homeNow = null, small = 0, steers = false, steered = 9;     // small: metres to a unit when it was hung for the first time; steers: the toy keeps a stick to itself, steered: seconds since that was pushed
    function place() { homeNow = home(); hang(homeNow, head, want); scale = want.s; if (!age) small = scale; Object.assign(W, want); homing = 0; touched = false; for (const s of sides) s.last[0] = NaN; }
    function recentre() {
      if (!session || shift === null) return; homeNow = home(); hang(homeNow, head, want); scale = want.s; touched = false; for (const s of sides) { s.wants = false; if (s.world) { s.world = false; if (s.does === 'world') s.does = 'spent'; } }
      grab.release(); if (still()) Object.assign(W, want); else homing = 1; dock.settle();
    }
    function glide(dt) {     // bit by bit, along the way of its own middle, so it never swings round the room
      const k = 1 - Math.exp(-dt / 0.11), c = homeNow.center; toRoom(W, c, b1); toRoom(want, c, b2); homing *= 1 - k; if (homing < 0.002) { homing = 0; Object.assign(W, want); return; }
      for (let i = 0; i < 3; i++) b3[i] = b1[i] + (b2[i] - b1[i]) * k; W.s *= Math.pow(want.s / W.s, k); W.yaw = wrap(W.yaw + wrap(want.yaw - W.yaw) * k); pin(W, c, b3);
    }
    function move(dt) {
      let used = null; if (cfg.sticks) used = cfg.sticks(left.axes, right.axes, dt); const all = used === true, takes = (id) => all || used === id || !!(used && used[id]);
      steers = false; steered += dt; for (const s of sides) if (takes(s.id)) { steers = true; if (s.seen && Math.hypot(s.axes[0], s.axes[1]) > 0.16) steered = 0; }
      if (homing) glide(dt);
      for (const s of sides) {      // a grip that closes while the trigger is still busy takes hold as soon as that is over
        const e = s.grip.update(s.squeeze); if (e === 1) s.wants = true; else if (e === -1) { s.wants = false; if (s.world && s.does !== 'world') { s.world = false; buzz(s.id, 0.2, 14); } }
        if (s.wants && s.seen && s.does !== 'toy' && s.does !== 'dock') hold(s);
      }
      const held = left.world || right.world;
      const f = takes('right') || !right.seen ? null : right.flick.update(right.axes[0], right.axes[1]);
      if (!held) {
        if (!takes('left') && left.seen) {
          stick(left.axes[0], left.axes[1], push);
          if (push[0] || push[1]) { const c = Math.cos(head.yaw) * WALK * dt, n = Math.sin(head.yaw) * WALK * dt; walk(-(c * push[0] + n * push[1]), n * push[0] - c * push[1]); }
        }
        if (f === 'left' || f === 'right') { homing = 0; touched = true; turnAbout(W, head.x, head.z, f === 'right' ? SNAP : -SNAP); buzz('right', 0.3, 14); }
        else if (right.seen && !takes('right') && (right.flick.at === 'forward' || right.flick.at === 'back')) {
          toRoom(W, homeNow.center, b1); let x = b1[0] - head.x, z = b1[2] - head.z; const d = Math.hypot(x, z), v = -Math.sign(right.axes[1]) * clamp((Math.abs(right.axes[1]) - 0.3) / 0.6, 0, 1) * PUSH * dt;
          if (d > 0.3) { x /= d; z /= d; } else { x = -Math.sin(head.yaw); z = -Math.cos(head.yaw); }      // standing in the middle of it, further is where one looks
          if (v > 0 || d + v > 0.3) walk(x * v, z * v);
        }
      }
      if (held || grab.hands) grab.update(W, left.world && left.seen ? left.at : null, right.world && right.seen ? right.at : null, scale * (cfg.minScale || 0.2), scale * (cfg.maxScale || 10));
    }
    /** The world goes by dx, dz, but never so far that nobody finds it again. */
    function walk(dx, dz) {
      toRoom(W, homeNow.center, b1); const x = b1[0] - head.x, z = b1[2] - head.z, most = Math.max(8, homeNow.radius * W.s * 3), was = Math.hypot(x, z), is = Math.hypot(x + dx, z + dz);
      if (is > most && is > was) return; W.x += dx; W.z += dz; homing = 0; touched = true;
    }

    /* ── the dock ────────────────────────────────────────────────── */
    const dock = (() => {
      const BENT = REST * BEND, sheet = () => ({ canvas: document.createElement('canvas'), lay: null, tex: null, dirty: false, fade: 0, p: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1], M: M() });
      const bar = sheet(), note = sheet(), ctx = bar.canvas.getContext('2d'), E = [0, EYES, 0], on = [0, 0, 0], o = [0, 0, 0], d = [0, 0, 0];
      let az = 0, open = true, hush = 1, noteHush = 1, busyT = 9, waiting = 0, moving = false, pace = 0, polled = 9, sig = '', until = 0, loose = false, noteAz = 0;
      const measure = (s, size, bold) => { ctx.font = fontOf(size, bold); return ctx.measureText(s).width / PPM; };
      const word = (f) => { const s = typeof f === 'function' ? f() : f; return s === null || s === undefined ? '' : String(s); };
      function ask() {
        polled = 0; const items = ((cfg.menu && cfg.menu()) || []).filter(Boolean).map((m) => ({ id: String(m.id), label: word(m.label), on: m.on, press: m.press }));
        items.push({ id: 'recentre', label: 'Recentre', press: recentre }, { id: 'exit', label: 'Exit', press: leave });
        const title = word(cfg.title), hint = word(cfg.hint), now = JSON.stringify([title, hint, items.map((i) => [i.id, i.label, !!i.on])]);
        if (now === sig) { bar.lay.cells.forEach((c, i) => { c.press = items[i].press; }); return; }
        sig = now; bar.lay = layout(title, hint, items, measure); bar.dirty = true; for (const s of sides) if (s.hit) s.hit = bar.lay.cells.find((c) => c.id === s.hit.id) || null;
      }
      /** On the sphere round E: az to the right, el up. */
      function stand(s, from, a, el, r) {
        const c = Math.cos(el), n = Math.sin(el), x = Math.sin(a), z = -Math.cos(a); put3(s.p, from[0] + x * c * r, from[1] + n * r, from[2] + z * c * r);
        put3(s.X, -z, 0, x); put3(s.Z, -x * c, -n, -z * c); put3(s.Y, -x * n, c, -z * n); s.M.set([s.X[0], s.X[1], s.X[2], 0, s.Y[0], s.Y[1], s.Y[2], 0, s.Z[0], s.Z[1], s.Z[2], 0, s.p[0], s.p[1], s.p[2], 1]);
      }
      const local = (s, v, isDir, out) => { const x = v[0] - (isDir ? 0 : s.p[0]), y = v[1] - (isDir ? 0 : s.p[1]), z = v[2] - (isDir ? 0 : s.p[2]); return put3(out, x * s.X[0] + y * s.X[1] + z * s.X[2], x * s.Y[0] + y * s.Y[1] + z * s.Y[2], x * s.Z[0] + y * s.Z[1] + z * s.Z[2]); };
      const inRoom = (s, x, y, out) => { const a = x / BENT, lx = Math.sin(a) * BENT, lz = (1 - Math.cos(a)) * BENT; for (let i = 0; i < 3; i++) out[i] = s.p[i] + s.X[i] * lx + s.Y[i] * y + s.Z[i] * lz; return out; };
      const cellAt = (slack) => { const l = bar.lay, x = on[1] + l.w / 2, y = l.h / 2 - on[2]; return x > -slack && x < l.w + slack && y > -slack && y < l.h + slack ? pick(l, x, y) || 'glass' : null; };
      const settle = () => { put3(E, head.x, head.y, head.z); az = -head.yaw; moving = false; waiting = 0; };
      const elevation = () => Math.max(DOWN, -0.82 + bar.lay.h / 2 / REST);           // a tall one does not go down to the knees
      return {
        settle, note, bar,
        get open() { return open; },
        /** Before the toy hears of the session: it may say something at once. */
        clear() { open = true; bar.fade = note.fade = until = 0; hush = noteHush = 1; busyT = steered = 9; sig = ''; },
        start() { ask(); settle(); },
        toggle() { open = !open; if (open) { settle(); ask(); } },
        press(c) { buzzBoth(0.3, 14); if (c.press) c.press(); if (session) ask(); },
        where(id) { const c = open && bar.lay && bar.lay.cells.find((e) => e.id === id); return c ? inRoom(bar, c.x + c.w / 2 - bar.lay.w / 2, bar.lay.h / 2 - c.y - c.h / 2, [0, 0, 0]) : null; },
        say(text, seconds) {
          if (!session) return; const w = Math.min(0.6, measure(String(text), 0.021, true) + 0.05); note.lay = { w, h: 0.05, cells: [], lines: [{ text: String(text), size: 0.021, bold: true, y: 0.026 }] };
          note.dirty = true; until = t + (seconds || 2.5); loose = !open; noteAz = -head.yaw; put3(o, head.x, head.y, head.z); note.from = [o[0], o[1], o[2]];
        },
        /** What each hand points at or touches. A finger has to come from before the glass, so the dock never presses itself by coming to rest in a hand. */
        reach(s, dt) {
          s.calm = Math.max(0, s.calm - dt); const was = s.hit, busy = s.does === 'toy' || s.does === 'soon' || s.does === 'world' || s.world; s.hit = null; s.poked = s.glass = false;
          if (!open || bar.fade < 0.5 || !s.seen || busy) { s.near = s.off = 0; s.armed = s.hand.onDock = false; return; }
          const wide = s.kind === 'hand' ? 0.008 : 0.006; local(bar, s.finger, false, o); const there = pointOnSheet(o, BENT, on);
          // it stays the dock's for a moment on the way back, and when it went right through: what lies behind the glass was not meant either
          if (there && on[0] < 0.07 && on[0] > (s.hand.onDock ? -0.12 : -0.03) && cellAt(0.02)) s.off = 0.25; else s.off -= dt; s.hand.onDock = s.off > 0;
          if (there && on[0] > -0.03 && on[0] < 0.07) {
            const c = cellAt(0.004);
            if (c && on[0] > wide + 0.012) s.armed = true;
            if (c && on[0] <= wide) { s.poked = true; if (s.armed && !s.calm && s.does === 'idle' && c !== 'glass') { s.armed = false; s.calm = 0.25; s.hit = c; buzz(s.id, 0.6, 24); this.press(c); } return; }
            if (!c) s.armed = false; else if (s.kind === 'hand' && on[0] < 0.05) { s.hit = c === 'glass' ? null : c; s.glass = !s.hit; s.near = 0; inRoom(bar, on[1], on[2], s.spot); return; }        // so close, the finger itself points
          } else s.armed = false;
          local(bar, s.o, false, o); local(bar, s.d, true, d);
          if (rayOnSheet(o, d, BENT, on) && on[0] < 2.5) {
            const c = cellAt(0.05); s.glass = !!cellAt(0); if (c && c !== 'glass') { s.hit = c; s.near = 1; inRoom(bar, on[1], on[2], s.spot); if (!was || was.id !== c.id) buzz(s.id, 0.16, 9); } else s.near = c ? 0.5 : 0;
          } else s.near = 0;
        },
        update(dt) {
          if ((polled += dt) > 0.3) ask();
          const far = Math.hypot(head.x - E[0], head.z - E[2]), yaw = wrap(-head.yaw - az), rise = head.y - E[1], off = moving ? far > 0.08 || Math.abs(yaw) > 0.1 || Math.abs(rise) > 0.05 : far > 0.45 || Math.abs(yaw) > 0.95 || Math.abs(rise) > 0.25;
          const used = sides.some((s) => s.hit || s.poked);
          // it comes along only when left well behind, then keeps coming until it is properly in front again
          if (far > 1.5 || (off && still() && !used && (waiting += dt) > 0.35)) settle();
          else if (!moving) { waiting = off && !used ? waiting + dt : 0; if (waiting > 0.35) { moving = true; pace = 0; } }
          else { pace += (1 - pace) * (1 - Math.exp(-dt * 4)); const k = 1 - Math.exp(-dt * 3.6 * pace); E[0] += (head.x - E[0]) * k; E[1] += (head.y - E[1]) * k; E[2] += (head.z - E[2]) * k; az = wrap(az + yaw * k); if (!off) { moving = false; waiting = 0; } }
          const el = elevation(); stand(bar, E, az, el, REST);
          // words hang over the dock. Where one stands in the toy and steers something over its ground, that is where one looks: there they go up to the horizon
          if (note.lay) { if (loose || !open) stand(note, note.from, noteAz, -0.24, 1); else stand(note, E, az, steers && W.s > small * 3 ? 0.07 : el + (bar.lay.h / 2 + 0.042) / REST, REST); }
          // it steps aside for a trigger and for a stick of the toy's. A beam that only happens to rest on it does not call it back, a finger does
          const yields = (now, to) => (to < now ? Math.max(to, now - dt / 0.15) : Math.min(to, now + dt / 0.3));
          busyT = sides.some((s) => s.does === 'toy') ? 0 : busyT + dt; hush = yields(hush, !sides.some((s) => s.does === 'dock' || s.poked || s.hand.onDock) && Math.min(busyT, steered) < 0.6 ? 0.14 : 1); noteHush = yields(noteHush, steered < 0.6 ? 0.14 : 1);
          const go = still() ? 0.04 : 0.18; bar.fade = clamp(bar.fade + (open ? dt : -dt) / go, 0, 1); note.fade = clamp(note.fade + (t < until ? dt : -dt) / go, 0, 1); bar.alpha = bar.fade * hush; note.alpha = note.fade * noteHush;
        },
        repaint() { if (bar.lay) { sig = ''; } }
      };
    })();
    const buzzBoth = (strength, ms) => { for (const s of sides) if (s.does === 'dock' || s.poked) buzz(s.id, strength, ms); };

    /* ── drawing the kit's own things ────────────────────────────── */
    function upload(s) {     // a canvas is painted and sent only when something on it changed
      const c = s.canvas, w = Math.ceil(s.lay.w * PPM), h = Math.ceil(s.lay.h * PPM), P = (k) => gl.getParameter(gl[k]); s.dirty = false; c.width = w; c.height = h; paintSheet(c.getContext('2d'), s.lay);
      const KEYS = ['UNPACK_FLIP_Y_WEBGL', 'UNPACK_PREMULTIPLY_ALPHA_WEBGL', 'UNPACK_COLORSPACE_CONVERSION_WEBGL', 'UNPACK_ROW_LENGTH', 'UNPACK_SKIP_ROWS', 'UNPACK_SKIP_PIXELS'], was = KEYS.map(P), pbo = P('PIXEL_UNPACK_BUFFER_BINDING');
      [false, true, gl.NONE, 0, 0, 0].forEach((v, i) => gl.pixelStorei(gl[KEYS[i]], v)); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
      if (!s.tex) s.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameteri(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      KEYS.forEach((k, i) => gl.pixelStorei(gl[k], was[i])); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, pbo);
    }
    const kept = {}, eyeAt = [0, 0, 0], LIME = [0.91, 1, 0.396], PINK = [1, 0.294, 0.749];
    function overlay(n) {
      const g = gear; keep(kept, false); gl.bindSampler(0, null);
      for (const c of CAPS) gl.disable(c); gl.enable(gl.DEPTH_TEST); gl.enable(gl.SCISSOR_TEST); G.colorMask(true, true, true, true); G.blendEquation(gl.FUNC_ADD); G.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (const s of [dock.bar, dock.note]) if (s.lay && s.dirty) upload(s);
      for (const s of sides) if (s.seen && s.kind === 'wand') {
        const q = s.q; for (let i = 0; i < 3; i++) { turned(q, put3(b1, i === 0, i === 1, i === 2), b2); s.M[i * 4] = b2[0]; s.M[i * 4 + 1] = b2[1]; s.M[i * 4 + 2] = b2[2]; } s.M[12] = s.o[0]; s.M[13] = s.o[1]; s.M[14] = s.o[2]; s.M[15] = 1;
      }
      for (let i = 0; i < n; i++) {
        const v = views[i]; mul(v.proj, v.fromRoom, m1); room.set(m1); invert(v.fromRoom, m2); put3(eyeAt, m2[12], m2[13], m2[14]);
        gl.viewport(v.x, v.y, v.w, v.h); gl.scissor(v.x, v.y, v.w, v.h); G.depthMask(true); G.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
        const use = (p) => { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, room); if (p.u.uEye) gl.uniform3fv(p.u.uEye, eyeAt); return p.u; };
        for (const s of sides) {
          if (!s.seen || s.plain) continue; const press = s.kind === 'hand' ? clamp(1 - (s.gap - 0.013) / 0.05, 0, 1) : s.trigger.value;
          if (s.kind === 'wand') { const u = use(g.wand); gl.uniformMatrix4fv(u.uM, false, s.M); gl.uniform3fv(u.uLed, s.world ? PINK : LIME); gl.uniform1f(u.uPress, press); gl.uniform1f(u.uTime, still() ? 0 : t % 1000); gl.bindVertexArray(g.wandShape.v); gl.drawArrays(gl.TRIANGLES, 0, g.wandShape.n); }
          else if (!through) { const u = use(g.hand); gl.uniform4fv(u.uJ, s.J); gl.uniform1f(u.uPress, press); gl.bindVertexArray(g.bones.v); gl.drawElementsInstanced(gl.TRIANGLES, g.bones.n, gl.UNSIGNED_SHORT, 0, PAIRS.length); }     // in one's own room one's own hands are there already
        }
        gl.enable(gl.BLEND); G.depthMask(false); gl.bindVertexArray(g.strip.v);
        for (const pass of [0, 1]) {      // what stands in front of the dock must not take away the way out: the hidden part shows faintly through it
          G.depthFunc(pass ? gl.LEQUAL : gl.GREATER); const thin = pass ? 1 : 0.42;
          for (const s of [dock.bar, dock.note]) if (s.lay && s.tex && s.alpha > 0.01) {
            const u = use(g.sheet); gl.uniformMatrix4fv(u.uM, false, s.M); gl.uniform2f(u.uHalf, s.lay.w / 2, s.lay.h / 2); gl.uniform1f(u.uBend, 1 / (REST * BEND)); gl.uniform1f(u.uAlpha, s.alpha * thin); gl.uniform1i(u.uMap, 0); gl.bindTexture(gl.TEXTURE_2D, s.tex);
            const hot = (h, at) => { const c = s === dock.bar && h.hit; if (c) gl.uniform4f(at, c.x + c.w / 2 - s.lay.w / 2, s.lay.h / 2 - c.y - c.h / 2, c.w / 2, c.h / 2); else gl.uniform4f(at, 9, 9, 0, 0); return c ? (h.does === 'dock' ? 1.6 : 0.9) : 0; };
            gl.uniform2f(u.uHot, hot(left, u.uHotA), hot(right, u.uHotB)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, g.strip.n);
          }
          for (const s of sides) {
            if (!s.seen || s.plain || s.poked) continue; const point = s.near === 1 && s.hit, reach = s.hand.reach, full = point || reach > 0 ? 1 : 0;
            if (s.kind === 'hand' && !full && s.near < 0.5) continue;                 // a bare hand at rest needs no stick of light in it
            // from the tip to the light at its end: a finger tip is not on the line it points along, so the two have to be joined
            for (let k = 0; k < 3; k++) b1[k] = point ? s.spot[k] - s.tip[k] : full ? s.o[k] + s.d[k] * reach * W.s - s.tip[k] : s.d[k] * 0.45;
            if (!point && full && b1[0] * s.d[0] + b1[1] * s.d[1] + b1[2] * s.d[2] < 0.01) continue;      // the tip is in it already
            const u = use(g.beam); gl.uniform3fv(u.uO, s.tip); gl.uniform3fv(u.uD, b1); gl.uniform1f(u.uFull, full); gl.uniform1f(u.uAlpha, (point ? 0.85 : full ? 0.6 : s.world ? 0.1 : 0.32) * thin); gl.drawArrays(gl.TRIANGLE_STRIP, 0, g.strip.n);
          }
          for (const s of sides) { const point = s.hit || s.hand.reach > 0; if (!s.seen || !point || s.poked) continue; if (!s.hit) for (let k = 0; k < 3; k++) b1[k] = s.o[k] + s.d[k] * s.hand.reach * W.s; const u = use(g.dot); gl.uniform3fv(u.uO, s.hit ? s.spot : b1); gl.uniform1f(u.uR, 0.007); gl.uniform1f(u.uAlpha, 0.95 * thin); gl.drawArrays(gl.TRIANGLE_STRIP, 0, g.strip.n); }
        }
      }
      putBack(kept, false);
    }

    /* ── one frame ───────────────────────────────────────────────── */
    function onFrame(ms, frame) {
      if (!session) return; session.requestAnimationFrame(onFrame);
      try { step(ms, frame); } catch (e) { stumble(e); }
    }
    function step(ms, frame) {
      const real = performance.now(); if (shift === null || Math.abs(ms + shift - real) > 250) shift = real - ms;      // a session counts its milliseconds from somewhere else; the toy's clock is the page's
      const first = !age, now = Math.max(last, ms + shift), gap = first ? 0 : (now - last) / 1000, dt = clamp(gap || 0.014, 0.001, 0.1); last = now; t += dt;
      const pose = frame.getViewerPose(space); if (!pose) { for (const s of sides) { if (s.seen) drop(s); s.seen = s.hand.on = false; } return; }
      const p = pose.transform.position, r = pose.transform.orientation; head.x = p.x; head.y = p.y; head.z = p.z; head.q[0] = r.x; head.q[1] = r.y; head.q[2] = r.z; head.q[3] = r.w; head.yaw = yawOf(head.q);
      // the first poses can still be from nowhere: whoever has not touched anything yet gets it hung once more, properly
      if (first) { place(); dock.start(); } else if (fresh) { place(); dock.settle(); }
      else if (age < 0.6 && age + dt >= 0.6 && !touched) { hang(homeNow, head, want); toRoom(W, homeNow.center, b1); toRoom(want, homeNow.center, b2); if (dist(b1, b2) > 0.15) { place(); dock.settle(); } }
      fresh = false; age += dt;

      assign(); if (!session) return;
      const seen = session.visibilityState === undefined || session.visibilityState === 'visible';
      for (const s of sides) if (seen) read(s, frame, dt); else { if (s.seen) drop(s); s.seen = false; }
      move(dt); if (!session) return;
      toToy(W, put3(b1, head.x, head.y, head.z), eyes.pos); turned(head.q, put3(b1, 0, 0, -1), b2); dirToToy(W, b2, eyes.dir);
      for (const s of sides) publish(s);
      for (const s of sides) if (s.seen) { dock.reach(s, dt); if (!session) return; act(s); if (!session) return; s.hand.gripping = s.world; }
      dock.update(dt); ladder.step(gap, 1 / (session.frameRate || 60));

      cfg.tick(now); if (!session) return;
      const sharp = pinned === null ? ladder.sharp : 1; let n = 0;
      for (const x of pose.views) {
        if (x.requestViewportScale && Math.min(asked, sharp) < 1) x.requestViewportScale(sharp);       // a view keeps the last scale it was asked for, so 1 has to be asked for too
        const port = layer.getViewport(x); if (!port || !port.width) continue;
        const v = views[n] || (views[n] = Object.assign(blankView(), { fromRoom: new Float64Array(16) })); v.fromRoom.set(x.transform.inverse.matrix); mul(v.fromRoom, worldMatrix(W, m1), m3);
        viewOf({ proj: x.projectionMatrix, view: m3, x: port.x, y: port.y, w: port.width, h: port.height, fbo: layer.framebuffer, index: n, passthrough: through }, v); n++;
        gl.bindFramebuffer(gl.FRAMEBUFFER, v.fbo); gl.viewport(v.x, v.y, v.w, v.h); gl.enable(gl.SCISSOR_TEST); gl.scissor(v.x, v.y, v.w, v.h);
        cfg.draw(v); if (!session) return;
      }
      asked = sharp; gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer); overlay(n); flatten();
    }
    /** What a toy's own frame finds: the page's framebuffer, all of it. */
    function flatten() { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); }

    /* ── coming and going ────────────────────────────────────────── */
    async function enter(which) {
      if (session || asking || quiet) return; const ar = which === 'ar' || which === 'immersive-ar'; let s = null, gone = false; asking = true; look();
      try {
        if (!navigator.xr) throw new Error('no WebXR here'); if (broken || gl.isContextLost()) throw new Error('the graphics are gone');
        s = await navigator.xr.requestSession(ar ? 'immersive-ar' : 'immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] }); s.addEventListener('end', () => { gone = true; });
        const has = gl.getContextAttributes(); if (gl.makeXRCompatible && !(has && has.xrCompatible)) await gl.makeXRCompatible();    // where it was not asked for at birth, a computer with two graphics chips may lose the context here
        const floor = await s.requestReferenceSpace('local-floor');
        const l = new window.XRWebGLLayer(s, gl, { alpha: true, antialias: cfg.antialias !== false, depth: true, stencil: !!cfg.stencil, framebufferScaleFactor: cfg.sharpness || 1 });
        if ('fixedFoveation' in l && l.fixedFoveation !== undefined) l.fixedFoveation = cfg.foveation === undefined ? 1 : cfg.foveation;
        s.updateRenderState({ baseLayer: l, depthNear: near, depthFar: far });
        const rates = s.supportedFrameRates; if (s.updateTargetFrameRate && rates && Array.from(rates).includes(72)) s.updateTargetFrameRate(72).catch(() => {});
        if (gone) throw new Error('it closed again'); start(s, floor, l, ar);
      } catch (e) {
        console.warn('[gooae-xr] no session:', e); if (session) finish(); if (s && !gone) s.end().catch(() => {});
        tell(e && e.name === 'NotAllowedError' ? 'The headset said no, so the toy stays here on the page.' : 'The headset did not open. The toy goes on here on the page.');
      }
      asking = false; look();
    }
    function start(s, floor, l, ar) {
      session = s; space = floor; layer = l; mode = ar ? 'ar' : 'vr'; through = !!s.environmentBlendMode && s.environmentBlendMode !== 'opaque';
      shift = null; last = performance.now(); age = t = 0; fresh = touched = false; homing = 0; asked = 1; ladder = makeLadder(); pressed.clear(); grab.release(); dock.clear(); if (told) told.remove();
      before = keep({}, true); if (!gear) { gear = makeGear(); dock.bar.tex = dock.note.tex = null; putBack(before, true); } else gl.activeTexture(before.unit); listen();
      s.addEventListener('end', finish); s.addEventListener('visibilitychange', hidden); s.addEventListener('selectstart', select); s.addEventListener('selectend', select); space.addEventListener('reset', reset);
      if (cfg.onStart) cfg.onStart({ mode, passthrough: through, session: s });
      if (session === s) s.requestAnimationFrame(onFrame);
    }
    const select = (e) => { if (e.type === 'selectstart') pressed.add(e.inputSource); else pressed.delete(e.inputSource); };
    const hidden = () => { if (session && session.visibilityState !== 'visible') guarded(() => { for (const s of sides) { if (s.seen) drop(s); s.seen = s.hand.on = false; } }); };
    /** The headset's own "reset view": the room lies elsewhere from the next pose on, and whatever a hand holds would fly along with it. */
    const reset = () => guarded(() => { for (const s of sides) drop(s); grab.release(); fresh = age > 0; });
    const guarded = (f) => { try { f(); } catch (e) { stumble(e); } };
    function finish() {
      if (!session) return; const s = session;
      for (const h of sides) try { if (h.source) connect(h, null); h.seen = h.hand.on = false; } catch (e) { console.error('[gooae-xr]', e); h.source = null; }
      s.removeEventListener('end', finish); s.removeEventListener('visibilitychange', hidden); s.removeEventListener('selectstart', select); s.removeEventListener('selectend', select); space.removeEventListener('reset', reset);
      session = space = layer = mode = null; through = false; grab.release(); if (listening) listening();
      try { if (before && !gl.isContextLost()) putBack(before, true); } catch (e) { console.error('[gooae-xr]', e); } before = null;
      try { if (cfg.onEnd) cfg.onEnd(); } catch (e) { console.error('[gooae-xr]', e); } look();
    }
    function close(s) { try { const p = s.end(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* it was already over */ } }
    /** An error of the toy's inside a session: back to the flat page at once, instead of a frozen picture before somebody's eyes. */
    function stumble(e) { const s = session; console.error('[gooae-xr] the toy stumbled inside the headset', e); if (!s) return; finish(); close(s); tell('Something stumbled inside the headset, so here is the flat page again.'); }
    function leave() { if (session) close(session); }
    // through EventTarget itself: the shell takes a listener on the canvas for "this toy looks after a lost context by itself", and hides its restart screen
    EventTarget.prototype.addEventListener.call(canvas, 'webglcontextlost', () => { broken = true; gear = null; const s = session; if (s) { finish(); close(s); } });
    EventTarget.prototype.addEventListener.call(canvas, 'webglcontextrestored', () => { broken = false; });

    /* ── the two buttons ─────────────────────────────────────────── */
    const can = { vr: false, ar: false }, buttons = {};
    function look() {
      for (const [k, long, short, name] of [['vr', 'Enter VR', 'VR', 'Enter VR'], ['ar', 'Your Room', 'AR', 'Your room, seen through the headset']]) {
        let b = buttons[k]; if (!can[k]) { if (b) b.remove(); continue; }
        if (!b) {
          style(); b = buttons[k] = document.createElement('button'); b.type = 'button'; b.className = 'gxr-go'; b.setAttribute('aria-label', name); b.innerHTML = `<span class="gxr-long">${long}</span><span class="gxr-short">${short}</span>`;
          b.addEventListener('click', () => { if (session) leave(); else enter(k); });
        }
        if (!b.isConnected) seat(b, k); b.setAttribute('aria-pressed', String(mode === k)); b.disabled = asking;
      }
    }
    function seat(b, k) {
      let bar = document.querySelector('.gs-extras') || document.querySelector('.gxr-bar'); if (!bar) { bar = document.createElement('div'); bar.className = 'gxr-bar'; document.body.appendChild(bar); }
      if (k === 'vr') bar.insertBefore(b, bar.firstChild); else bar.insertBefore(b, buttons.vr && buttons.vr.isConnected ? buttons.vr.nextSibling : bar.firstChild);
    }
    // Chrome on an Android phone says yes to both modes as well, but holding a phone up has never been tried with these toys: headsets and PCs only
    const phone = /Android.*Mobile/i.test(navigator.userAgent) && !/Mobile VR|OculusBrowser|Quest|Pico|Wolvic/i.test(navigator.userAgent);
    async function search() {
      const has = (m) => navigator.xr.isSessionSupported(m).catch(() => false); [can.vr, can.ar] = await Promise.all([has('immersive-vr'), cfg.ar === false ? false : has('immersive-ar')]);
      if (document.readyState === 'loading') await new Promise((go) => document.addEventListener('DOMContentLoaded', go));      // the shell builds its bar then
      look();
    }
    if (!quiet && !phone && navigator.xr && navigator.xr.isSessionSupported) {
      search().catch(() => {}); if (navigator.xr.addEventListener) navigator.xr.addEventListener('devicechange', () => search().catch(() => {}));
      if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => dock.repaint());
    }

    return {
      get active() { return !!session; }, get mode() { return mode; }, get passthrough() { return through; }, get level() { return pinned === null ? ladder.level : pinned; },
      hands: [left.hand, right.hand], head: eyes,
      world: { toToy: (p, out) => toToy(W, p, out || [0, 0, 0]), toRoom: (p, out) => toRoom(W, p, out || [0, 0, 0]), get scale() { return W.s; }, get yaw() { return W.yaw; } },
      dock: { get open() { return !!session && dock.open; }, toggle() { if (session) dock.toggle(); }, where: (id) => (session ? dock.where(id) : null) },
      say: (text, seconds) => dock.say(text, seconds), buzz, home: recentre, enter, leave
    };
  }

  window.GooXR = { version: 1, create, viewOf, maths: { turned, yawOf, twist, mul, invert, toRoom, toToy, dirToToy, worldMatrix, pin, turnAbout, hang, homeOf, makeGrab, stick, makeButton, makeFlick, makeSteady, makeLadder, layout, pick, rayOnSheet, pointOnSheet, RUNGS } };
})();
