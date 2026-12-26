// ♾️ The same room without a headset: mouse and keys, or fingers on glass. The eye flies, the pen hangs in front of it at a depth
// you choose, and everything that is painted is as deep as the pen was. Off while a headset session runs (`enabled = false`).
import { fromSlider, toSlider, show, TOOLS } from './state.js';
import { clamp, ease, wrap, yawOf, stride, goHome } from './rig.plan.js';
import { makeGear, makeHead, penHue, nextTool, PATHS, HOME } from './hands.js';

const STAND = 1.6, WALK = 1.8, RUN = 3, LOOK = 0.0034, TILT = 1.45;
const NEAR = 0.4, DEEP = 9, SOON = 0.07, YOUNG = 0.35, SLOP = 6;      // metres; seconds; pixels
const TOOL_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'Backslash'];
const MOVES = { KeyW: [0, 0, -1], ArrowUp: [0, 0, -1], KeyS: [0, 0, 1], ArrowDown: [0, 0, 1], KeyA: [-1, 0, 0], ArrowLeft: [-1, 0, 0], KeyD: [1, 0, 0], ArrowRight: [1, 0, 0], KeyQ: [0, 1, 0], Space: [0, 1, 0], KeyE: [0, -1, 0], KeyC: [0, -1, 0] };

export function makeFlat({ THREE, dom, camera, rig, paint, pens, docks, mirrors = null, places, state, still: calm = false, scene = rig.parent, actions = {} }) {
  const P = state.P, gear = makeGear(THREE), V = () => new THREE.Vector3(), head = makeHead(THREE), a3 = V(), b3 = V(), c3 = V(), fwd = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), AXIS = V();
  const eye = { x: 0, z: 0, h: STAND, yaw: 0, pitch: -0.04 }, spot = { x: 0, z: 0 }, going = V(), ray = { origin: V(), direction: V() }, centre = V();
  const mouse = { id: 'mouse', x: 0, y: 0, here: false, left: null, right: false, middle: null, hit: null, press: 0.6, pen: null }, fingers = new Map(), keys = new Set();
  const pen = () => ({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: -1, ux: 0, uy: 1, uz: 0, press: 0.6, size: 1, t: 0 }); mouse.pen = pen();
  const air = new THREE.Group(), dot = gear.dot(0.007), plumb = gear.beam(0.003, 16), foot = gear.ring(), lamps = [];
  let enabled = false, depth = 1.3, ground = 0, idle = 0, t = 0, hurry = false, moved = false, two = null, plumbT = 0, homing = false, swayT = 0, sway = 0, box = null, cursor = '', still = calm;
  for (const m of [dot, plumb, foot]) { m.visible = false; air.add(m); } air.name = 'pen of light'; air.renderOrder = 20; scene.add(air);

  // ---- the eye ----
  const floorAt = (x, z) => { const y = places && places.floor ? places.floor(x, z) : 0; return y === undefined ? null : y; }, radius = () => (places && places.bounds ? places.bounds.radius : 8);
  const middle = () => { if (places && places.reach) centre.copy(places.reach); else centre.set(0, 1.3, -1.1); return paint.localToWorld(centre); };
  /** Turns the eye about a point; what is seen there stays in the same place on the screen. */
  function orbit(o, yaw, pitch) {
    const p = clamp(o.pitch + pitch, -TILT, TILT) - o.pitch;
    a3.set(o.x - centre.x, ground + o.h - centre.y, o.z - centre.z); AXIS.set(Math.cos(o.yaw), 0, -Math.sin(o.yaw)); a3.applyAxisAngle(AXIS, p); AXIS.set(0, 1, 0); a3.applyAxisAngle(AXIS, yaw);
    o.x = centre.x + a3.x; o.z = centre.z + a3.z; o.h = clamp(centre.y + a3.y - ground, 0.2, 12); o.yaw = wrap(o.yaw + yaw); o.pitch += p;
  }
  const seen = { x: 0, z: 0, h: 0, yaw: 0, pitch: 0 };
  function look() {
    Object.assign(seen, eye); if (sway) { middle(); orbit(seen, sway, 0); }
    rig.position.set(seen.x, ground, seen.z); rig.rotation.set(0, seen.yaw, 0); camera.position.set(0, seen.h, 0); camera.rotation.set(seen.pitch, 0, 0, 'YXZ'); camera.scale.set(1, 1, 1); rig.updateMatrixWorld(true);
    head.position.set(seen.x, ground + seen.h, seen.z); head.quaternion.setFromRotationMatrix(camera.matrixWorld); head.sync(); fwd.copy(head.forward);
  }
  /** The slow swing of an idle view becomes simply where the eye is, so nothing jumps when somebody comes. */
  function wake() { idle = 0; if (sway) { middle(); orbit(eye, sway, 0); sway = 0; look(); } swayT = 0; }

  function aimAt(x, y) {
    box = box || dom.getBoundingClientRect(); ray.origin.copy(head.position);
    ray.direction.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2, 0.5).unproject(camera).sub(ray.origin).normalize(); return ray;
  }
  /** The point of the world under x, y, `d` metres in front of the eye. */
  const pointAt = (x, y, d, out) => { aimAt(x, y); return out.copy(ray.origin).addScaledVector(ray.direction, d / Math.max(0.05, ray.direction.dot(fwd))); };
  function penAt(p, x, y, d, press, at) {
    pointAt(x, y, d, a3); paint.worldToLocal(a3); q1.copy(paint.quaternion).invert(); const o = p.pen; o.x = a3.x; o.y = a3.y; o.z = a3.z;
    b3.copy(ray.direction); c3.set(0, 1, 0).applyQuaternion(head.quaternion); c3.addScaledVector(b3, -c3.dot(b3)).normalize(); b3.applyQuaternion(q1); c3.applyQuaternion(q1);
    o.dx = b3.x; o.dy = b3.y; o.dz = b3.z; o.ux = c3.x; o.uy = c3.y; o.uz = c3.z; o.press = press; o.size = 1 / paint.scale.x; o.t = at; return o;
  }
  const clock = () => performance.now() / 1000;
  /** A finger paints through the middle of the painting, from whichever side one has turned it to. */
  const fingerDepth = () => { middle(); return clamp(centre.sub(head.position).dot(fwd), NEAR, 6); };

  // ---- strokes ----
  const lift = (p) => { if (p.left === 'paint') { p.left = 'spent'; pens.up(p.id); } };
  function put(p, d) { p.left = 'paint'; p.since = clock(); homing = false; pens.down(p.id, penAt(p, p.x0, p.y0, d, p.press, p.at0)); }
  function cut(p, d) { if (p.left !== 'paint') return; lift(p); if (PATHS.has(P.tool)) { p.x0 = p.x; p.y0 = p.y; p.at0 = clock(); put(p, d()); } }
  /** Clear or Undo took the stroke out of this hand: a path goes on from here, a gesture is over. */
  function taken(p, d) { if (p.left !== 'paint' || !pens.stroke || pens.stroke(p.id) !== undefined) return; p.left = 'spent'; if (PATHS.has(P.tool)) { p.x0 = p.x; p.y0 = p.y; p.at0 = clock(); put(p, d()); } }
  const dockAt = (x, y) => { const h = docks.hit(aimAt(x, y)); return h || null; };
  /** The hand mirror under x, y: how far away it is, if that is its frame or handle. Its glass is for painting in front of. */
  function frameAt(x, y) {
    if (!mirrors || P.mirror !== 'hand') return 0; const o = mirrors.hand.object; aimAt(x, y); a3.setFromMatrixPosition(o.matrixWorld).sub(ray.origin); b3.set(0, 0, 1).transformDirection(o.matrixWorld);
    const k = ray.direction.dot(b3), d = Math.abs(k) > 0.05 ? a3.dot(b3) / k : 0; if (d < 0.1) return 0;
    o.worldToLocal(c3.copy(ray.origin).addScaledVector(ray.direction, d)); return Math.hypot(c3.x, c3.y) > 0.105 && Math.abs(c3.x) < 0.27 && c3.y < 0.24 && c3.y > -0.46 ? d * ray.direction.dot(fwd) : 0;
  }
  function takeMirror(p, x, y) {
    const d = frameAt(x, y); if (!d) return false; const q = head.quaternion, h = mirrors.hand.grab(pointAt(x, y, d, a3).x, a3.y, a3.z, q.x, q.y, q.z, q.w);
    if (h) { p.left = 'mirror'; p.held = h; p.far = d; } return !!h;
  }
  const carryMirror = (p) => { const q = head.quaternion; p.held.turn(q.x, q.y, q.z, q.w); p.held.move(pointAt(p.x, p.y, p.far, a3)); };
  const drop = (p) => { lift(p); if (p.held) { p.held.release(); p.held = null; } if (p.left === 'dock') { if (docks.cancel) docks.cancel(p.id); else docks.release(p.id); } p.left = null; };
  /** Every finger and button is let go: the page lost its focus, a session begins, we are taken away. */
  function dropAll() { drop(mouse); mouse.right = false; mouse.middle = null; for (const f of fingers.values()) drop(f); fingers.clear(); two = null; keys.clear(); hurry = false; if (docks.hover) docks.hover('mouse', null); mouse.hit = null; }
  const eachMove = (e, fn) => { const list = e.getCoalescedEvents ? e.getCoalescedEvents() : null, n = list ? list.length : 0; if (!n) return fn(e); const step = Math.max(1, Math.ceil(n / 32)); for (let i = (n - 1) % step; i < n; i += step) fn(list[i]); };
  const force = (e) => (e.pointerType === 'pen' && e.pressure > 0 ? clamp(e.pressure, 0, 1) : 0.6);

  // ---- the mouse (and a pen, which is a mouse that can press) ----
  function buttons(e) {
    const now = e.buttons, L = !!(now & 1), R = !!(now & 2), M = !!(now & 4) || (L && e.altKey && mouse.left === null) || (mouse.middle && mouse.middle.alt && L);
    if (R !== mouse.right) { mouse.right = R; mouse.lx = e.clientX; mouse.ly = e.clientY; }
    if (M && !mouse.middle) { lift(mouse); mouse.middle = { alt: L && !(now & 4), at: pointAt(e.clientX, e.clientY, depth, V()) }; homing = false; if (L) mouse.left = 'spent'; }
    else if (!M && mouse.middle) mouse.middle = null;
    if (L && mouse.left === null) {
      const h = dockAt(e.clientX, e.clientY);
      if (h) { mouse.left = 'dock'; docks.press(h, 'mouse'); } else if (!takeMirror(mouse, e.clientX, e.clientY)) { mouse.x0 = e.clientX; mouse.y0 = e.clientY; mouse.at0 = e.timeStamp / 1000; mouse.press = force(e); put(mouse, depth); }
    } else if (!L && mouse.left !== null) { if (mouse.left === 'dock') docks.release('mouse'); mouse.left = mouse.left === 'dock' ? null : mouse.left; drop(mouse); }
  }
  function mouseMoves(e) {
    if (mouse.right) { eye.yaw = wrap(eye.yaw - (e.clientX - mouse.lx) * LOOK); eye.pitch = clamp(eye.pitch - (e.clientY - mouse.ly) * LOOK, -TILT, TILT); mouse.lx = e.clientX; mouse.ly = e.clientY; look(); moved = true; }
    if (mouse.left === 'paint') eachMove(e, (c) => pens.move('mouse', penAt(mouse, c.clientX, c.clientY, depth, mouse.press = force(c), c.timeStamp / 1000)));
    else if (mouse.left === 'dock') docks.drag('mouse', aimAt(e.clientX, e.clientY));
  }

  // ---- fingers ----
  function fingerDown(e) {
    const f = { id: 'touch' + e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at0: e.timeStamp / 1000, born: clock(), left: 'soon', press: 0.6, pen: pen() }, first = [...fingers.values()].find((o) => o.left === 'soon' || o.left === 'paint');
    if (fingers.size === 0) { const h = dockAt(f.x, f.y); if (h) { f.left = 'dock'; docks.press(h, f.id); } else takeMirror(f, f.x, f.y); }
    else if (first && !two) {                                        // the second finger: both were never meant to paint
      if (first.left === 'paint') { const speck = clock() - first.since < YOUNG && (pens.stroke ? pens.stroke(first.id) : true); lift(first); if (speck && actions.undo) actions.undo(speck === true ? undefined : speck); }
      first.left = f.left = 'orbit'; two = { a: first, b: f, turned: 0, free: false }; span(two); homing = false;
    } else f.left = 'spent';
    fingers.set(e.pointerId, f);
  }
  const span = (g) => { g.x = (g.a.x + g.b.x) / 2; g.y = (g.a.y + g.b.y) / 2; g.d = Math.max(24, Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y)); g.r = Math.atan2(g.b.y - g.a.y, g.b.x - g.a.x); };
  function fingerMoves(f, e) {
    if (f.left === 'soon' && Math.hypot(e.clientX - f.x0, e.clientY - f.y0) > SLOP) put(f, fingerDepth());
    if (f.left === 'paint') { const d = fingerDepth(); eachMove(e, (c) => pens.move(f.id, penAt(f, c.clientX, c.clientY, d, f.press, c.timeStamp / 1000))); }
    f.x = e.clientX; f.y = e.clientY;
    if (f.left === 'dock') docks.drag(f.id, aimAt(f.x, f.y));
  }
  /** Two fingers: along is an orbit round the painting, apart comes nearer, a twist turns the painting itself. */
  function twoMove() {
    const x = two.x, y = two.y, d = two.d, r = two.r; span(two); middle();
    orbit(eye, -(two.x - x) * 0.0062, -(two.y - y) * 0.005);
    const k = d / two.d, ey = ground + eye.h; b3.set(eye.x - centre.x, ey - centre.y, eye.z - centre.z); const far = b3.length(), to = clamp(far * k, 0.45, 6.5); b3.multiplyScalar(to / Math.max(far, 0.01));
    eye.x = centre.x + b3.x; eye.z = centre.z + b3.z; eye.h = clamp(centre.y + b3.y - ground, 0.2, 12); const out = Math.hypot(eye.x, eye.z), edge = radius(); if (out > edge) { eye.x *= edge / out; eye.z *= edge / out; }
    const turn = wrap(two.r - r); two.turned += turn; if (!two.free && Math.abs(two.turned) > 0.16) two.free = true; look();
    if (two.free) { q2.setFromAxisAngle(fwd, turn); paint.position.sub(centre).applyQuaternion(q2).add(centre); paint.quaternion.premultiply(q2).normalize(); paint.updateMatrixWorld(true); }
  }
  function fingerUp(e, lost) {
    const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId);
    if (f.left === 'soon' && !lost) put(f, fingerDepth());           // a tap: down and up in one place
    if (f.left === 'dock' && !lost) { docks.release(f.id); f.left = null; }
    drop(f);
    if (two && (two.a === f || two.b === f)) { two.a.left = two.b.left = 'spent'; two = null; }
  }

  // ---- what the browser says ----
  const isFinger = (e) => e.pointerType === 'touch';
  const on = {
    pointerdown(e) { if (!enabled) return; e.preventDefault(); wake(); box = null; try { dom.setPointerCapture(e.pointerId); } catch { /* already gone again */ } if (dom.focus) dom.focus({ preventScroll: true }); if (isFinger(e)) fingerDown(e); else { mouse.x = e.clientX; mouse.y = e.clientY; mouse.here = true; buttons(e); } },
    pointermove(e) {
      if (!enabled) return; if (isFinger(e)) { const f = fingers.get(e.pointerId); if (f) { wake(); fingerMoves(f, e); if (two && f.left === 'orbit') two.dirty = true; } return; }
      wake(); mouse.here = true; buttons(e); mouseMoves(e); mouse.x = e.clientX; mouse.y = e.clientY;
    },
    pointerup(e) { if (!enabled) return; wake(); if (isFinger(e)) fingerUp(e, false); else { mouseMoves(e); buttons(e); } },
    pointercancel(e) { if (isFinger(e)) fingerUp(e, true); else dropAll(); },
    lostpointercapture(e) { if (isFinger(e)) fingerUp(e, true); else if (!e.buttons) { drop(mouse); mouse.right = false; mouse.middle = null; } },
    pointerleave(e) { if (!isFinger(e) && !mouse.left && !mouse.right && !mouse.middle) { mouse.here = false; if (docks.hover) docks.hover('mouse', null); mouse.hit = null; } },
    contextmenu(e) { if (enabled) e.preventDefault(); },
    selectstart(e) { e.preventDefault(); },
    wheel(e) {
      if (!enabled) return; e.preventDefault(); wake(); const dy = e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 300 : 1), h = mouse.left === 'paint' || mouse.middle ? null : dockAt(e.clientX, e.clientY);
      if (h) { if (docks.scroll) docks.scroll('mouse', dy * 0.0006); return; }
      depth = clamp(depth * Math.exp(-clamp(dy, -240, 240) * 0.0011), NEAR, DEEP); plumbT = 1.4; moved = true;
    }
  };
  const typing = (el) => el && el.closest && el.closest('input, textarea, select, [contenteditable=""], [contenteditable=true]'), pressable = (el) => el && el !== dom && el.closest && el.closest('button, a, summary, [role=button], [tabindex]');
  /** Somebody is reading: in the source sheet or in a window of its own the keys belong to the page, not to the brush. */
  const elsewhere = (el) => !!(el && el !== dom && el.closest && el.closest('[role=dialog], dialog, .gs-source, .dev')) || !!(document.querySelector && document.querySelector('.gs-source:not([hidden])'));
  const say = (text) => { if (docks.say) docks.say(text); }, trail = (by) => { state.set({ hold: false, trail: fromSlider('trail', clamp(toSlider('trail', P.trail) + by, 0, 1)) }); say('Trails ' + show('trail', P.trail)); };
  const DO = {
    KeyZ() { if (actions.undo) actions.undo(); say('Undo'); }, KeyX() { if (actions.clear) actions.clear(); else pens.clear(); say('Clear'); }, KeyM() { say(actions.mutate ? actions.mutate() || 'Mutant' : state.mutate()); },
    KeyN() { say(state.nextWorld()); }, KeyB() { say(state.nextWorld(-1)); }, KeyH() { state.set({ hold: !P.hold }); say(P.hold ? 'Light stays' : 'Light goes on'); },
    BracketLeft() { trail(-0.05); }, BracketRight() { trail(0.05); }, KeyV() { docks.toggle(); }, Enter() { cast(); }, NumpadEnter() { cast(); }, Home() { recentre(); }
  }, LETTERS = { z: 'KeyZ', x: 'KeyX', m: 'KeyM', n: 'KeyN', b: 'KeyB', h: 'KeyH', v: 'KeyV' };    // where the letter is somewhere else on the keyboard
  function cast() { box = null; const b = dom.getBoundingClientRect(), x = mouse.here ? mouse.x : b.left + b.width / 2, y = mouse.here ? mouse.y : b.top + b.height * 0.45; homing = false; pens.cast(penAt(mouse, x, y, depth, 0.7, clock())); }
  function keydown(e) {
    hurry = e.shiftKey; if (!enabled || e.defaultPrevented || e.ctrlKey && e.code !== 'KeyZ' || e.metaKey && e.code !== 'KeyZ' || e.altKey || typing(e.target) || elsewhere(e.target)) return;
    if ((e.ctrlKey || e.metaKey) && e.shiftKey) return;              // redo everywhere else: here it must at least not undo
    const onButton = pressable(e.target); if (onButton && ['Space', 'Enter', 'NumpadEnter'].includes(e.code)) return;       // a focused button is pressed, not flown past
    if (MOVES[e.code]) { e.preventDefault(); wake(); keys.add(e.code); return; }
    const tool = TOOL_KEYS.indexOf(e.code), name = DO[e.code] ? e.code : LETTERS[(e.key || '').toLowerCase()];
    if (tool < 0 && !name) return;
    e.preventDefault(); if (e.repeat && !e.code.startsWith('Bracket')) return; wake();
    if (tool >= 0) { state.set({ tool: TOOLS[tool][0] }); say(TOOLS[tool][1]); } else DO[name]();
  }
  const keyup = (e) => { hurry = e.shiftKey; keys.delete(e.code); }, away = () => { if (enabled) dropAll(); }, hidden = () => { if (document.hidden) away(); }, resized = () => { box = null; };
  for (const k of Object.keys(on)) dom.addEventListener(k, on[k], k === 'wheel' ? { passive: false } : undefined);
  addEventListener('keydown', keydown); addEventListener('keyup', keyup); addEventListener('blur', away); addEventListener('resize', resized); addEventListener('scroll', resized, true); document.addEventListener('visibilitychange', hidden);
  const style = { touchAction: dom.style.touchAction, userSelect: dom.style.userSelect, webkitUserSelect: dom.style.webkitUserSelect, cursor: dom.style.cursor }; Object.assign(dom.style, { touchAction: 'none', userSelect: 'none', webkitUserSelect: 'none' });
  const deaf = state.on((changed) => { if (enabled && changed.includes('tool')) { cut(mouse, () => depth); for (const f of fingers.values()) cut(f, fingerDepth); } });

  function recentre() { eye.x = HOME.x; eye.z = HOME.z; eye.yaw = HOME.yaw; eye.pitch = -0.04; eye.h = STAND; going.set(0, 0, 0); homing = true; for (const p of [mouse, ...fingers.values()]) lift(p); }

  // ---- one frame ----
  function fly(dt) {
    c3.set(0, 0, 0); for (const k of keys) { const m = MOVES[k]; c3.x += m[0]; c3.y += m[1]; c3.z += m[2]; }
    if (keys.size) wake();
    const n = c3.length(); if (n > 1) c3.divideScalar(n);
    c3.multiplyScalar(WALK * (hurry ? RUN : 1)); going.x = ease(going.x, c3.x, dt, 0.09); going.y = ease(going.y, c3.y, dt, 0.09); going.z = ease(going.z, c3.z, dt, 0.09);
    if (going.length() < 0.004) { going.set(0, 0, 0); return; }
    const c = Math.cos(eye.yaw), s = Math.sin(eye.yaw); stride(eye, (c * going.x + s * going.z) * dt, (c * going.z - s * going.x) * dt, floorAt, radius(), spot); eye.x = spot.x; eye.z = spot.z; eye.h = clamp(eye.h + going.y * dt, 0.25, 12); moved = true;
  }
  function update(step, time) {
    if (!enabled) return;
    const dt = clamp(step, 0, 0.1); t = time; idle += dt; fly(dt);
    const y = floorAt(eye.x, eye.z); if (y !== null && y !== ground) { ground = Math.abs(y - ground) < 0.001 ? y : ease(ground, y, dt, 0.12); moved = true; }
    if (two && two.dirty) { two.dirty = false; twoMove(); }
    // nobody here: the eye swings a little round the painting, because depth is only seen in motion
    if (idle > 6 && P.autopilot && !still) { swayT += dt; sway = 0.2 * Math.min(1, swayT / 5) * Math.sin(swayT * 0.24); }
    else if (sway) { sway = Math.abs(sway) < 0.0005 ? 0 : ease(sway, 0, dt, 0.6); swayT = 0; }      // "keep still" was switched on in the middle of the swing
    look();
    if (homing) { homing = !goHome(paint, dt); paint.updateMatrixWorld(true); }
    taken(mouse, () => depth); for (const f of fingers.values()) taken(f, fingerDepth);
    if (mouse.held) carryMirror(mouse); for (const f of fingers.values()) if (f.held) carryMirror(f);
    for (const f of fingers.values()) if (f.left === 'soon' && clock() - f.born > SOON) put(f, fingerDepth());
    if (mouse.middle) { pointAt(mouse.x, mouse.y, depth, b3); paint.position.add(b3).sub(mouse.middle.at); mouse.middle.at.copy(b3); paint.updateMatrixWorld(true); }
    if (moved) { if (mouse.left === 'paint') pens.move('mouse', penAt(mouse, mouse.x, mouse.y, depth, mouse.press, clock())); else if (mouse.left === 'dock') docks.drag('mouse', aimAt(mouse.x, mouse.y)); }
    moved = false; pointer(dt);
  }
  function pointer(dt) {
    const free = mouse.here && !mouse.left && !mouse.right && !mouse.middle; mouse.hit = free ? dockAt(mouse.x, mouse.y) : null;
    if (mouse.here && docks.hover) docks.hover('mouse', mouse.left === 'dock' ? dockAt(mouse.x, mouse.y) : mouse.hit);
    const overFrame = free && !mouse.hit && frameAt(mouse.x, mouse.y) > 0, shown = mouse.here && !mouse.hit && mouse.left !== 'dock' && !mouse.right && !mouse.held && !overFrame, u = dot.material.uniforms; dot.visible = shown; plumbT = Math.max(0, plumbT - dt);
    if (shown) {
      pointAt(mouse.x, mouse.y, depth, a3); const tip = mouse.left === 'paint' && pens.tip ? pens.tip('mouse') : null, hue = tip && Number.isFinite(tip.hue) ? tip.hue : penHue(P, still ? 0 : t);
      u.uP.value.copy(a3); u.uC.value.setHSL((((hue % 360) + 360) % 360) / 360, 1, 0.6); u.uR.value = mouse.left === 'paint' ? 0.03 : 0.02; u.uA.value = 0.95; u.uRing.value = mouse.middle ? 1 : mouse.left === 'paint' ? 0 : 0.75;
    }
    // while the wheel turns, a thread falls to the floor and shows where in the room the pen is
    const k = shown ? Math.min(1, plumbT * 1.6) : 0, y = k ? floorAt(a3.x, a3.z) : null; plumb.visible = foot.visible = k > 0 && y !== null && a3.y > y + 0.02;
    if (plumb.visible) { const p = plumb.material.uniforms; p.uO.value.copy(a3); p.uV.value.set(0, y - a3.y, 0); p.uA.value = 0.7 * k; foot.position.set(a3.x, y + 0.012, a3.z); foot.scale.setScalar(0.09); foot.material.uniforms.uA.value = k; }
    const want = !mouse.here ? '' : mouse.hit || mouse.left === 'dock' ? 'pointer' : mouse.right || mouse.held ? 'grabbing' : overFrame ? 'grab' : 'none'; if (want !== cursor) dom.style.cursor = cursor = want;
  }

  const flat = {
    update, head, recentre,
    get enabled() { return enabled; },
    /** Off for a headset session. Coming back on, the eye goes on from where the headset was. */
    set enabled(v) {
      if (!!v === enabled) return; enabled = !!v;
      if (!enabled) { dropAll(); dot.visible = plumb.visible = foot.visible = false; dom.style.cursor = cursor = ''; return; }
      rig.updateMatrixWorld(true); camera.getWorldPosition(a3); camera.getWorldQuaternion(q1); eye.x = a3.x; eye.z = a3.z; eye.yaw = yawOf(q1); eye.pitch = -0.04; eye.h = STAND; ground = floorAt(eye.x, eye.z) ?? 0; idle = 0; sway = swayT = 0; box = null; look();
    },
    get painting() { if (mouse.left === 'paint') return true; for (const f of fingers.values()) if (f.left === 'paint') return true; return false; },
    get still() { return still; }, set still(v) { still = !!v; },
    /** Seconds since anybody did anything. */
    get idle() { return idle; },
    tips(out) {
      out.length = 0; let n = 0;
      const add = (p) => { const o = p.left === 'paint' && pens.tip && pens.tip(p.id); if (!o) return; const l = lamps[n] || (lamps[n] = { x: 0, y: 0, z: 0, hue: 0, power: 0 }); n++; a3.set(o.x, o.y, o.z); paint.localToWorld(a3); l.x = a3.x; l.y = a3.y; l.z = a3.z; l.hue = o.hue; l.power = o.power; out.push(l); };
      add(mouse); for (const f of fingers.values()) add(f); return out;
    },
    dispose() {
      flat.enabled = false; for (const k of Object.keys(on)) dom.removeEventListener(k, on[k]);
      removeEventListener('keydown', keydown); removeEventListener('keyup', keyup); removeEventListener('blur', away); removeEventListener('resize', resized); removeEventListener('scroll', resized, true); document.removeEventListener('visibilitychange', hidden);
      Object.assign(dom.style, style); deaf(); scene.remove(air); gear.dispose();
    }
  };
  flat.enabled = true;
  return flat;
}
