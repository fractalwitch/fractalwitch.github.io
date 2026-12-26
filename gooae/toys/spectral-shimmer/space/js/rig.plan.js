// 🕷️ How a body moves through the exposure: turning, walking, jumping, sitting, and picking the painting up. Pure maths:
// no three.js, no DOM. Vectors are anything with x y z, quaternions anything with x y z w, a pose is { position, quaternion, scale },
// so three's own objects go straight in. Metres, radians, seconds, y up, -z ahead. Nothing here allocates while it runs.

/** What a player can choose about their comfort. main.js keeps the live object, hands.js reads it every frame. */
export const PREFS = Object.freeze({ lefty: false, seat: true, turn: 'snap', move: 'walk', vignette: true });

export const SNAP = Math.PI / 6, TURN_SPEED = 1.75, WALK_SPEED = 1.7, HALF_STEP = 0.5;
export const SCALE_MIN = 0.1, SCALE_MAX = 10;
export const EYES = 1.55, SEATED_BELOW = 1.2, STOOD_UP = 1.35;   // eye heights: standing; taken for sitting; and where a lifted player has got out of the chair
export const JUMP_SPEED = 6.4, FALL = 9.8;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
/** Goes toward a goal at the same pace at 60, 72 or 120 fps. */
export const ease = (now, goal, dt, seconds) => goal + (now - goal) * Math.exp(-dt / seconds);

const put = (v, x, y, z) => { v.x = x; v.y = y; v.z = z; return v; };
// three's Quaternion calls back on every single component: set() tells its Euler twin once
const putQ = (q, x, y, z, w) => { if (q.set) q.set(x, y, z, w); else { q.x = x; q.y = y; q.z = z; q.w = w; } return q; };
/** out = a turned by q. `out` may be `a`. */
export function turned(out, a, q) {
  const tx = 2 * (q.y * a.z - q.z * a.y), ty = 2 * (q.z * a.x - q.x * a.z), tz = 2 * (q.x * a.y - q.y * a.x);
  return put(out, a.x + q.w * tx + q.y * tz - q.z * ty, a.y + q.w * ty + q.z * tx - q.x * tz, a.z + q.w * tz + q.x * ty - q.y * tx);
}
/** out = a after b. `out` may be either. */
export function times(out, a, b) {
  return putQ(out, a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z);
}

// ---- sticks and buttons ----

/** A round dead zone, stretched so that motion starts from nothing at its rim, and a curve that makes small pushes slow. */
export function stick(x, y, out, dead = 0.16) {
  const d = Math.hypot(x, y), k = d <= dead || !Number.isFinite(d) ? 0 : Math.min(1, (d - dead) / (0.96 - dead));
  out.x = k && (x / d) * k * k; out.y = k && (y / d) * k * k;
  return out;
}

/**
 * One button or analog trigger. update(value, dt) -> 1 on the frame it goes down, -1 on the frame it comes up, else 0.
 * It goes down above `on` and comes up below `off`, so a finger resting at the edge does not chatter.
 * `long` is true for the single frame a hold passes `hold` seconds; `tap` on the frame of a release that was not one.
 */
export function makeButton({ on = 0.5, off = on, hold = 0.8 } = {}) {
  let deaf = false;
  const b = {
    down: false, value: 0, held: 0, long: false, tap: false,
    update(value, dt) {
      const v = value > 0 ? value : 0, was = b.down;
      if (deaf) { if (v > off || v >= on) return 0; deaf = false; }
      b.value = v; b.long = b.tap = false;
      b.down = was ? v > off || v >= on : v >= on;
      if (b.down) { const before = b.held; b.held = was ? before + dt : 0; b.long = before < hold && b.held >= hold; }
      else if (was) b.tap = b.held < hold;
      return b.down === was ? 0 : b.down ? 1 : -1;
    },
    /** Tracking went, the session ended: up, without having been let go. */
    reset() { b.down = b.long = b.tap = deaf = false; b.value = b.held = 0; },
    /** As reset(), and a finger that is on it now means nothing until it has let go once: it pressed something else, somewhere else. */
    mute() { b.reset(); deaf = true; }
  };
  return b;
}

/**
 * A stick used as four buttons. update(x, y) -> 'left' 'right' 'forward' 'back' on the frame it is pushed there. `at` is where it is held;
 * `gone` the way it was let go from, for one frame. The way is decided once: rolling the stick round its rim is one push, not four.
 */
export function makeFlick({ on = 0.7, off = 0.35 } = {}) {
  const f = {
    at: null, gone: null,
    update(x, y) {
      const d = Math.max(Math.abs(x), Math.abs(y)); f.gone = null;
      if (f.at === null && d >= on) { f.at = Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'forward' : 'back'); return f.at; }
      if (f.at !== null && d <= off) { if (f.at !== 'none') f.gone = f.at; f.at = null; }
      return null;
    },
    /** Whatever is pushed now means nothing until the stick has been in the middle again. */
    mute() { f.at = 'none'; f.gone = null; }
  };
  return f;
}

/** A trigger's travel as pen pressure: 0 where a stroke starts, 1 at the stop. */
export const pressure = (v, from = 0.12) => clamp((v - from) / (0.96 - from), 0, 1);

/** How long light lives while the off-hand trigger is pulled: x1 up to x60, and right at the stop time stands still. */
export const stretchOf = (v) => (v >= 0.97 ? Infinity : v <= 0.05 ? 1 : Math.pow(60, (v - 0.05) / 0.92));

// ---- where the head is, and turning about it ----

/** The way a head faces on the floor. Looking straight up or down, the crown or the chin says it instead of the nose. */
export function yawOf(q) {
  const fx = -2 * (q.x * q.z + q.w * q.y), fy = -2 * (q.y * q.z - q.w * q.x), fz = -(1 - 2 * (q.x * q.x + q.y * q.y));
  if (Math.abs(fy) < 0.96) return Math.atan2(-fx, -fz);
  const s = fy > 0 ? -1 : 1, ux = s * 2 * (q.x * q.y - q.w * q.z), uz = s * 2 * (q.y * q.z + q.w * q.x);
  return Math.atan2(-ux, -uz);
}

/** Where a point of the player (in rig space) is in the world. `rig` is { x, y, z, yaw }. */
export function inWorld(rig, p, out) {
  const c = Math.cos(rig.yaw), s = Math.sin(rig.yaw);
  return put(out, rig.x + c * p.x + s * p.z, rig.y + p.y, rig.z - s * p.x + c * p.z);
}

/** Turns the player about their own head: the head stays exactly where it is, the room goes round it. */
export function turnAbout(rig, head, angle) {
  const c = Math.cos(rig.yaw), s = Math.sin(rig.yaw), hx = rig.x + c * head.x + s * head.z, hz = rig.z - s * head.x + c * head.z;
  rig.yaw = wrap(rig.yaw + angle);
  return standAt(rig, head, hx, hz);
}

/** Moves the rig so that the head, wherever it is in the play area, stands over x, z. */
export function standAt(rig, head, x, z) {
  const c = Math.cos(rig.yaw), s = Math.sin(rig.yaw);
  rig.x = x - c * head.x - s * head.z; rig.z = z + s * head.x - c * head.z;
  return rig;
}

/** How far a seated player is lifted, so that the painting hangs where a standing one has it. */
export const liftFor = (headY, on) => (on && headY > 0.2 && headY < SEATED_BELOW ? EYES - headY : 0);

// ---- walking and jumping ----

/** May feet stand there? floor(x, z) gives its height or null. */
const stands = (floor, x, z) => { const y = floor(x, z); return y !== null && y !== undefined; };

/**
 * One step of the head from x, z by dx, dz: held inside the round bounds, sliding along whatever has no floor.
 * Somebody who walked out of bounds on their own feet may always come back in.
 */
export function stride(from, dx, dz, floor, radius, out) {
  const was = Math.hypot(from.x, from.z), edge = Math.max(radius, was);
  let x = from.x + dx, z = from.z + dz; const d = Math.hypot(x, z);
  if (d > edge) { x *= edge / d; z *= edge / d; }
  if (!stands(floor, x, z) && stands(floor, from.x, from.z)) {
    if (stands(floor, x, from.z)) z = from.z; else if (stands(floor, from.x, z)) x = from.x; else { x = from.x; z = from.z; }
  }
  out.x = x; out.z = z;
  return out;
}

/** A point of the thrown arc after `t` seconds. */
export function arcAt(o, v, t, out) { return put(out, o.x + v.x * t, o.y + v.y * t - 0.5 * FALL * t * t, o.z + v.z * t); }

const probe = { x: 0, y: 0, z: 0 };
/**
 * Where a jump thrown from `o` with speed `v` comes down: out = { ok, x, y, z, t }. Not ok: no floor there, or outside the bounds;
 * t is then the time the arc is drawn to.
 */
export function landing(o, v, floor, radius, out) {
  const step = 0.04, most = 2.4; let y = null;
  const under = (t) => { arcAt(o, v, t, probe); y = floor(probe.x, probe.z); return y !== null && y !== undefined && probe.y <= y; };
  out.ok = false; out.t = most;
  // it has to come down onto the floor: a hand below a raised floor does not count as landed
  for (let t = step, over = !under(0); t <= most; t += step) {
    if (!under(t)) { over = true; if (probe.y < -6) { out.t = t; break; } continue; }
    if (!over) continue;
    let a = t - step, b = t;
    for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (under(m)) b = m; else a = m; }
    under(b); out.t = b; out.ok = Math.hypot(probe.x, probe.z) <= radius; put(out, probe.x, y, probe.z);
    return out;
  }
  arcAt(o, v, out.t, probe);
  return put(out, probe.x, probe.y, probe.z);
}

// ---- 💕 the painting in the hands ----

const d1 = { x: 0, y: 0, z: 0 }, d2 = { x: 0, y: 0, z: 0 }, qd = { x: 0, y: 0, z: 0, w: 1 }, qe = { x: 0, y: 0, z: 0, w: 1 }, qi = { x: 0, y: 0, z: 0, w: 1 };
const copy3 = (o, v) => put(o, v.x, v.y, v.z), copyQ = (o, q) => putQ(o, q.x, q.y, q.z, q.w);
/** The turn that takes `was` to `now`. */
const between = (out, now, was) => { putQ(qi, -was.x, -was.y, -was.z, was.w); return times(out, now, qi); };

/** Moves, turns (dq) and scales (k) a pose about the point that was at `was` and is now at `now`. */
function carry(pose, was, now, dq, k) {
  const p = pose.position;
  put(d1, (p.x - was.x) * k, (p.y - was.y) * k, (p.z - was.z) * k); turned(d1, d1, dq);
  put(p, now.x + d1.x, now.y + d1.y, now.z + d1.z);
  const q = times(pose.quaternion, dq, pose.quaternion), n = 1 / Math.hypot(q.x, q.y, q.z, q.w); putQ(q, q.x * n, q.y * n, q.z * n, q.w * n);
  const s = pose.scale.x * k; put(pose.scale, s, s, s);
}

/**
 * One or two hands on the painting. update(pose, a, b) every frame with the hands that hold it ({ position, quaternion } or null).
 * One hand carries and turns it like a thing. Two hands keep the very points they took: apart is bigger, round is a turn, and
 * rolling both wrists rolls it. Works from frame to frame, so a hand may join or leave at any time without a jump.
 */
export function makeWorldGrab() {
  const held = [{ on: false, position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } }, { on: false, position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } }];
  const mw = { x: 0, y: 0, z: 0 }, mn = { x: 0, y: 0, z: 0 }, u = { x: 0, y: 0, z: 0 };
  const keep = (h, now) => { h.on = !!now; if (now) { copy3(h.position, now.position); copyQ(h.quaternion, now.quaternion); } };
  const mid = (o, p, q) => put(o, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
  /** How far a wrist rolled about the axis u, beyond the turn `swing` that both hands made together. */
  const rolled = (now, was, swing) => { between(qe, now.quaternion, was.quaternion); putQ(qi, -swing.x, -swing.y, -swing.z, swing.w); times(qe, qe, qi); return wrap(2 * Math.atan2(qe.x * u.x + qe.y * u.y + qe.z * u.z, qe.w)); };
  return {
    get hands() { return held[0].on + held[1].on; },
    update(pose, a, b) {
      const [A, B] = held, both = a && b && A.on && B.on, one = both ? null : a && A.on ? A : b && B.on ? B : null;
      if (both) {
        const pa = a.position, pb = b.position;
        put(d1, B.position.x - A.position.x, B.position.y - A.position.y, B.position.z - A.position.z); put(d2, pb.x - pa.x, pb.y - pa.y, pb.z - pa.z);
        const l1 = Math.hypot(d1.x, d1.y, d1.z), l2 = Math.hypot(d2.x, d2.y, d2.z);
        mid(mw, A.position, B.position); mid(mn, pa, pb); putQ(qd, 0, 0, 0, 1); let k = 1;
        if (l1 > 0.02 && l2 > 0.02) {   // hands that touch have no direction between them
          const s = pose.scale.x; k = clamp((s * l2) / l1, SCALE_MIN, SCALE_MAX) / s;
          put(u, d2.x / l2, d2.y / l2, d2.z / l2);
          const c = (d1.x * u.x + d1.y * u.y + d1.z * u.z) / l1;
          if (c > -0.999) { const n = Math.sqrt(2 * (1 + c)); putQ(qd, (d1.y * u.z - d1.z * u.y) / l1 / n, (d1.z * u.x - d1.x * u.z) / l1 / n, (d1.x * u.y - d1.y * u.x) / l1 / n, n / 2); }
          const roll = (rolled(a, A, qd) + rolled(b, B, qd)) / 4, h = Math.sin(roll);
          putQ(qe, u.x * h, u.y * h, u.z * h, Math.cos(roll)); times(qd, qe, qd);
        }
        carry(pose, mw, mn, qd, k);
      } else if (one) {
        const now = one === A ? a : b;
        carry(pose, one.position, now.position, between(qd, now.quaternion, one.quaternion), 1);
      }
      keep(A, a); keep(B, b);
    },
    release() { held[0].on = held[1].on = false; }
  };
}

/** Brings a pose home bit by bit. Returns true once it is there (and then it is there exactly). */
export function goHome(pose, dt, seconds = 0.16) {
  const k = Math.exp(-dt / seconds), p = pose.position, q = pose.quaternion, s = pose.scale.x, w = q.w < 0 ? -1 : 1;
  if (Math.hypot(p.x, p.y, p.z) < 0.002 && Math.hypot(q.x, q.y, q.z) < 0.002 && Math.abs(Math.log(s)) < 0.003) { put(p, 0, 0, 0); putQ(q, 0, 0, 0, 1); put(pose.scale, 1, 1, 1); return true; }
  put(p, p.x * k, p.y * k, p.z * k);
  const x = q.x * k, y = q.y * k, z = q.z * k, ww = w * (1 - k) + q.w * k, n = 1 / (Math.hypot(x, y, z, ww) || 1); putQ(q, x * n, y * n, z * n, ww * n);
  const next = Math.pow(s, k); put(pose.scale, next, next, next);
  return false;
}

/**
 * Takes the tremble out of a bare hand (one-euro): slow fingers are held still, fast ones are followed at once.
 * steady.update(p, dt) changes p in place.
 */
export function makeSteady({ slow = 1.4, eager = 24 } = {}) {
  const at = { x: 0, y: 0, z: 0 }, going = { x: 0, y: 0, z: 0 }; let on = false;
  return {
    update(p, dt) {
      if (!on) { on = true; put(going, 0, 0, 0); copy3(at, p); return p; }
      const d = Math.max(dt, 0.001);   // a tremble goes to and fro: as a velocity it cancels out, a real stroke does not
      put(going, ease(going.x, (p.x - at.x) / d, dt, 0.09), ease(going.y, (p.y - at.y) / d, dt, 0.09), ease(going.z, (p.z - at.z) / d, dt, 0.09));
      const k = 1 - Math.exp(-2 * Math.PI * (slow + eager * Math.hypot(going.x, going.y, going.z)) * dt);
      at.x += (p.x - at.x) * k; at.y += (p.y - at.y) * k; at.z += (p.z - at.z) * k;
      return copy3(p, at);
    },
    reset() { on = false; }
  };
}
