/** 🖐️ Move: pictures that are taken off the wall and hung somewhere else. Only in a headset, and only while its bead is lit.
 *
 *    makeCarry(kit) -> { group, on, mine: [left, right], toggle(want), step(dt, t, play), drop(), end(), free(), warm, bench, cost }
 *
 *  Point at a picture, pinch (or pull the trigger), carry it along the walls, round a corner, onto the table, the floor or the ceiling, and let go. Both hands at one picture pull it larger or push it smaller.
 *
 *  A frame:  step (rays, who has what, where it goes; makeWindows is told by wins.carry)  ->  wins.step (sets the pane into its plane)  ->  fly (called from there for a pane in the air: lifts it off, turns it round the corner).
 *
 *  Who gets a pinch while Move is on. One rule, and one can see it: **the picture that glows under the ray has the pinch, everything else keeps it.** So Move switches no tool off, and none switches Move off: with Air paint, Build,
 *  the Toybox or a spell open one goes on painting, building, throwing and casting wherever no picture glows. A stroke, a strand or a toy that began elsewhere is never cut when the hand passes a picture: only a pinch that is
 *  closed AT a picture takes it. The palm menu, the dock, an instrument under the hand and whatever a hand holds already come before all this. Both fists are silence, here as everywhere, and a fist or a grip never takes anything.
 *  And no picture glows (1) while the fingers are at something else: a toy, a creature, a handle of Build, a bead under a picture. What is between the fingers comes before what hangs behind it. (2) A picture that fills a wall is that wall:
 *  while Air paint or Build is open, or two hands are close together as for a strand, it only glows for a hand right at it, or nobody could paint, build or pull a strand before it any more.
 *  A finger that taps is no pinch: beads, pins and the goo answer it as ever, also when the thumb lies near it.
 *
 *  While it is off, step() returns in its first line and nothing is drawn. 💀 */
export function makeCarry(kit) {
  const { THREE, room, wins, hands, clamp, mix, ss, ease, jointAt, buzz, U } = kit, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), hyp = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);
  const LIFT = 0.045, NEAR = 0.35, FAR = 12, REST = 0.3, LOST = 0.5, BLINK = 0.25, TIE = 0.35, LIP = 0.105, MOST = 16, UPV = V(0, 1, 0);
  const a_ = V(), b_ = V(), c_ = V(), d_ = V(), n_ = V(), x_ = V(), y_ = V(), right = V(), neck = V(), q_ = Q(), q2 = Q(), m_ = new THREE.Matrix4();
  const mine = [false, false], air = [];      // air: what is off its wall, or on the way back to it
  let on = false, now = 0, dt = 0.014, play = null, cost = 0, veil = 0, was = false, shown = 0, menu = false, tray = null, pal = null, line = true, deaf = -9, told_ = false;

  // ═══════════════════════════════════════════════════════════════ 🔦 where a hand points ═══
  const G = [0, 1].map((i) => ({ i, sgn: i ? 1 : -1, o: V(), d: V(0, 0, -1), k: V(), slow: V(), past: V(), f: V(0, 0, -1), rest: V(), stir: 0, freed: -9, turn: 0, ok: false, fresh: true, pull: 0, low: 0, going: false, armed: false, shut: false, soft: 0, p: null, last: null, lastT: -9, seek: 0, by: 9, near: false, glow: 0, at: null, A: null, u: 0, v: 0, lost: 0, linger: 0, hit: { s: null, x: 0, z: 0, d: 0, w: 0 } }));
  const pads = [{ o: V(), d: V(0, 0, -1), ok: false }, { o: V(), d: V(0, 0, -1), ok: false }];
  /** Where the wands point, straight from the session: a posed glove would be a frame late. */
  function wands() {
    pads[0].ok = pads[1].ok = false; if (hands[0].kind !== 'wand' && hands[1].kind !== 'wand') return; const X = kit.renderer.xr, s = X.getSession(), f = X.getFrame(), space = X.getReferenceSpace(); if (!s || !f || !space) return;
    for (const src of s.inputSources) { const i = src.handedness === 'left' ? 0 : src.handedness === 'right' ? 1 : -1; if (i < 0 || src.hand || pads[i].ok) continue; let t = null; try { t = f.getPose(src.targetRaySpace, space); } catch { /* not in this frame */ } if (!t) continue; const o = t.transform.position, r = t.transform.orientation; pads[i].o.set(o.x, o.y, o.z); pads[i].d.set(0, 0, -1).applyQuaternion(q_.set(r.x, r.y, r.z, r.w)); pads[i].ok = true; }
  }
  /** The ray of a bare hand goes from the shoulder through the knuckles. Not through the fingertips: they are what moves when somebody pinches, and the ray has to stand still just then.
   *  Where the shoulder is nobody tells. It is reckoned from the neck and from where the arm reaches, never from where the face looks: so a look to the side moves nothing, however long it lasts. The eyes sit before the neck and above it and swing round it when the head turns; `neck` takes that out. */
  function ray(g, h) {
    const wand = h.kind === 'wand'; if (wand) { if (!pads[g.i].ok) return false; a_.copy(pads[g.i].o); b_.copy(pads[g.i].d); } else {
      a_.set(0, 0, 0); for (let k = 1; k < 4; k++) a_.add(jointAt(h, k * 5 + 1, b_)); a_.multiplyScalar(0.27).addScaledVector(jointAt(h, 0, b_), 0.19); const f = g.f, x = a_.x - neck.x, z = a_.z - neck.z, r = hyp(x, z), F = kit.me.torsoF || kit.me.fwd;
      if (g.fresh) { if (r > 0.12) f.set(x / r, 0, z / r); else f.set(F.x, 0, F.z); } else if (r > 0.10) { const k = (1 - Math.exp(-dt / 0.06)) * ss(0.10, 0.30, r); f.set(mix(f.x, x / r, k), 0, mix(f.z, z / r, k)); const l = hyp(f.x, f.z); if (l > 0.01) f.multiplyScalar(1 / l); }      // a hand over the head or at the hip says nothing about the way the body faces
      b_.set(neck.x - f.z * g.sgn * 0.17, neck.y - 0.145, neck.z + f.x * g.sgn * 0.17).negate().add(a_); const l = b_.length(); if (l < 0.18) return false; b_.divideScalar(l); }
    if (g.fresh) { g.fresh = false; g.o.copy(a_); g.k.copy(a_); g.d.copy(b_); g.slow.copy(b_); g.turn = 0; return true; }
    // a hand at rest trembles, a moving one must not lag: how fast it turns is read from a line that is calm already
    g.past.copy(g.slow); g.slow.lerp(b_, 1 - Math.exp(-dt / 0.045)); g.turn = ease(g.turn, g.past.distanceTo(g.slow) / dt, dt, 0.05);
    const quick = ss(0.12, 0.9, g.turn), closing = !g.A && g.going, tau = wand ? mix(0.055, 0.010, quick) : closing ? 0.16 : mix(0.13, 0.016, quick); g.d.lerp(b_, 1 - Math.exp(-dt / tau)).normalize(); const k = 1 - Math.exp(-dt / (wand ? 0.012 : 0.022)); g.o.lerp(a_, k); g.k.lerp(a_, k); return true;
  }
  /** What the ray meets. Close to the plane it is no ray any more: there the picture hangs on the hand itself, and between the two it goes over without a jump. */
  function meet(g) {
    const H = g.hit, q = room.hit(a_.copy(g.o).addScaledVector(g.d, -0.12), g.d, FAR); if (!q || !q.s || q.s.wake < 0.5) { H.s = null; return; }
    const s = H.s = q.s; H.x = q.x; H.z = q.z; H.d = Math.max(0.05, q.d - 0.12); a_.copy(g.k).applyMatrix4(s.inv); const off = a_.y - (s.slip || 0); H.w = Math.abs(a_.x) < s.hx + 0.1 && Math.abs(a_.z) < s.hz + 0.1 ? ss(NEAR + 0.03, NEAR - 0.11, off) : 0; H.x = mix(H.x, a_.x, H.w); H.z = mix(H.z, a_.z, H.w);
  }
  const lip = (p) => LIP * Math.max(0.02, Math.min(p.hw, p.hh));
  /** How far beside the frame a point lies, in metres. 0: on it */
  function beside(p, x, z) { const dx = x - p.x, dz = z - p.z, l = lip(p); return hyp(Math.max(0, Math.abs(dx * p.ux + dz * p.uz) - p.hw - l), Math.max(0, Math.abs(dz * p.ux - dx * p.uz) - p.hh - l)); }
  /** A kaleidoscope hangs there. It is carried by its gold jewel like an instrument, and what hangs behind it is not meant. */
  const glassAt = (H) => { const A = kit.mods.instruments; if (A && A.list) for (const I of A.list) if (I.s === H.s && !I.bye && I.kind.startsWith('k-') && hyp(H.x - I.x, H.z - I.z) < I.hw) return true; return false; };
  /** The uppermost pane there, if it is one that can be moved: a live page over a picture hides it. The one that glows already keeps the ray a little longer. A whole wall is only meant where nothing smaller hangs. */
  function paneAt(g) {
    const H = g.hit, P = wins.panes; g.by = 9; g.glass = false; if (!H.s) return null; if (glassAt(H)) { g.glass = true; return null; } let whole = null, best = null, near = 0.012 + 0.010 * H.d;
    for (let k = P.length - 1; k >= 0; k--) { const p = P[k]; if (p.s !== H.s || p.bye || p.k < 0.5) continue; if (p.fill) { whole = whole || p; continue; } const d = Math.max(0, beside(p, H.x, H.z) - (p === g.p ? 0.010 + 0.008 * H.d : 0)); if (d < g.by && wins.movable(p)) g.by = d; if (d <= 0) return wins.movable(p) ? p : null; if (d < near && wins.movable(p)) { near = d; best = p; } }
    return best || (whole && wins.movable(whole) ? whole : null);
  }
  /** Something hangs in the air before the wall and wants the ray for itself: the big dock, the tray of Air paint, the beads of Build. */
  const before = (g, p, r, most) => { c_.copy(p).sub(g.o); const s = c_.dot(g.d); return s > 0 && s < most && c_.addScaledVector(g.d, -s).lengthSq() < r * r; };
  function hidden(g) {
    const u = U.uDock && U.uDock.value; if (u && u.w > 0 && before(g, u, 0.34, 2.5)) return true;
    if (kit.air && kit.air.active) { tray = tray || kit.air.bench && kit.air.bench.tray || null; if (tray && tray.a > 0.3 && (tray.over[g.i] || before(g, tray.p, 0.13, 1.2))) return true; }
    if (kit.builder && kit.builder.active) { pal = pal || kit.builder.state && kit.builder.state.pal || null; if (pal && pal.p && before(g, pal.p, 0.13, 1.2)) return true; } return false;
  }
  /** Something is between the fingers already, or a finger's breadth from them: that is what is meant, and not the picture on the wall behind it. */
  function atFingers(g, h) {
    const q = h.pp, more = g.near ? 0.02 : 0, L = kit.toys.list, O = kit.oracles.list, P = wins.panes; b_.copy(h.palm).addScaledVector(h.N, 0.055).addScaledVector(h.F, 0.027);      // b_: where a whole hand takes a toy
    if (kit.toys.shown) for (const T of L) { if (!T || !T.balls || T.state < 1 || T.state > 4) continue; for (const b of T.balls) if (hyp(b.x - q.x, b.y - q.y, b.z - q.z) < b.r + 0.055 + more || hyp(b.x - b_.x, b.y - b_.y, b.z - b_.z) < b.r + 0.05 + more) return true; }
    if (L && kit.toys.active && kit.toys.chest.a > 0.6 && hyp(kit.toys.chest.x - q.x, kit.toys.chest.y + 0.035 - q.y, kit.toys.chest.z - q.z) < 0.125 + more) return true;
    if (O && kit.oracles.awake) for (const o of O) { if (o.bad || o.state < 1 || o.state > 9) continue; const out = o.state > 6 && o.c, p = out ? o.me.p : o.p; if (hyp(p.x - q.x, p.y - q.y, p.z - q.z) < (out ? (o.c.span * 0.6 + o.c.r) * o.me.size + 0.05 : 0.09) + more) return true; }
    if (kit.builder.active) { const B = kit.builder.state; for (let k = 0; k < B.nMarks; k++) { const m = B.marks[k]; if (hyp(m.x - q.x, m.y - q.y, m.z - q.z) < 0.07 + more) return true; } }
    { const C = kit.mods.scopes, W = kit.mods.blowers, X = kit.mods.tentacles; if (C && C.near && (C.near(q, more) || C.near(b_, more)) || W && W.near && (W.near(q, more) || W.near(b_, more)) || X && X.near && (X.near(q, more) || X.near(b_, more))) return true; }      // a kaleidoscope that hangs there, or the machine, or something with arms that sits on the wall
    for (const p of P) { if (p.awake < 0.4 || p.bye) continue; jointAt(h, 9, a_).applyMatrix4(p.s.inv); if (Math.abs(a_.y - (p.s.slip || 0)) > 0.13) continue; for (const b of p.row) if (hyp(b.x - a_.x, b.z - a_.z) < 0.045 * p.g + more) return true; } return false;
  }
  /** A picture as large as its wall is everywhere behind whatever somebody does in the air before it. */
  const kept = (g) => { if (g.hit.w > 0.5) return false; if (kit.air.active || kit.builder.active || kit.mods.spray && kit.mods.spray.active || kit.mods.blowers && kit.mods.blowers.holding || kit.mods.tentacles && kit.mods.tentacles.holding) return true; const o = hands[1 - g.i]; return o.live && o.on > 0.5 && (o.kind === 'skin' || o.kind === 'wand') && o.pp.distanceTo(hands[g.i].pp) < 0.24; };
  const inward = (h) => h.kind === 'skin' && a_.copy(play.eye).sub(h.palm).normalize().dot(h.N) > 0.62 && h.F.y > 0.2;      // a pinch in a palm that looks at the face is the headset's own
  /** 'aim': its fingers are closing at a picture. Nobody else gets that pinch, but a tap is still a tap. 'carry': it has one, or lies on one that it has just let go of */
  const claim = (i, whole, as = 'carry') => { mine[i] = true; kit.hold[i] = as; play.toysHold[i] = true; if (whole) { kit.mute.hand[i] = Math.max(kit.mute.hand[i], 1); kit.mute.pair = 1; } };

  function feel(g) {
    const i = g.i, h = hands[i], wand = h.kind === 'wand', real = h.kind === 'skin' || wand, took = kit.hold[i], old = g.p, seen = real && h.live && !(wand && !pads[i].ok); g.p = null; g.ok = g.going = false; g.by = 9;
    if (g.linger > 0) g.linger -= dt; if (g.A && (took || !real)) { release(g); g.linger = 0; }      // the menu, or an instrument, has the hand now
    // a camera loses a hand for a few frames again and again, and most of all while its fingers close. That is no letting go: what it had begun it goes on with, and the picture catches up with it. Only after a while it is a new hand, and has to open first
    if (!seen) {
      g.lost += dt; if (g.A) { if (g.lost > LOST) { release(g); g.linger = 0; } else claim(i, true); return; }
      if (g.lost > BLINK || !real) { g.fresh = true; g.armed = false; g.pull = g.low = 0; g.linger = 0; g.last = null; } else if (g.armed && g.last && g.pull > 0.12) claim(i, false, 'aim'); return; }
    const gap = g.lost; g.lost = 0; g.pull = h.fist > 0.55 ? 0 : wand ? h.trig || 0 : h.pinch; const open = g.pull < (wand ? 0.25 : 0.35), shut = g.pull > (wand ? 0.5 : 0.62);
    g.low = g.pull < g.low ? g.pull : ease(g.low, g.pull, dt, 0.35); g.going = !g.shut && (g.pull - g.low > 0.10 || wand && g.pull > 0.15); g.ok = ray(g, h); if (!g.ok) { if (!g.A) g.armed = false; else if (open) release(g); else claim(i, true); return; }      // going: the fingers are on their way together. A thumb that merely lies near the finger is not. A trigger lies near nothing: pulled ever so slowly it is pulled
    if (g.A) {
      // fingers that open pull the hand along: from the first loosening on the picture stays where it was, for a moment, in case they mean it
      if (open) { release(g); if (skinned(g)) claim(i, false); return; } g.soft = g.pull < (wand ? 0.40 : 0.56) ? g.soft + dt : 0; if (!(g.soft > 0 && g.soft < 0.25)) meet(g); claim(i, true); return; }
    meet(g);
    if (g.linger > 0) { if (!open || skinned(g) || g.linger > 1.15) { claim(i, false); g.armed = false; return; } g.linger = 0; }
    const busy = took || kit.toys.mine[i] || kit.oracles.mine[i] || kit.air.mine[i] || !!(kit.mods.spray && kit.mods.spray.mine && kit.mods.spray.mine[i]) || !!(kit.mods.blowers && kit.mods.blowers.mine[i]) || !!(kit.mods.tentacles && kit.mods.tentacles.mine[i]), may = on && !busy && !(kit.mute.hand[i] > 0) && play.free > 0.45 && play.vore < 0.2 && h.on > 0.5 && h.fist < 0.5;
    if (open) { g.armed = !busy; g.shut = false; } if (busy) g.armed = false;
    if (may) {
      g.p = old; let p = paneAt(g); g.near = g.by < 1.5 || p ? atFingers(g, h) || hidden(g) || inward(h) : false; if (g.near || p && p.fill && kept(g)) { p = null; g.by = 9; g.last = null; if (g.pull > 0.12) g.armed = false; } g.p = p; }      // a pinch that began at something else stays with it
    if (g.p) { if (g.p !== g.last || now - g.lastT > 0.4) buzz(i, 0.18, 12); g.last = g.p; g.lastT = now; }
    // the pinch is still on its way: from here on nobody else hears of it, or a toy, a stroke or a strand would begin first
    const p = g.p || (may && g.last && now - g.lastT < 0.12 + gap && !g.last.bye && wins.panes.includes(g.last) ? g.last : null); if (p && g.armed && g.going) claim(i, false, 'aim');
    if (shut && !g.shut) { g.shut = true; if (p && g.armed) { take(g, p); claim(i, true); } else if (may && g.glass && g.armed && !told_ && !atFingers(g, h)) { told_ = true; kit.say('A kaleidoscope moves by its gold jewel', 5); } g.armed = false; }
  }
  /** A hand that let go right at the wall lies on it still. Until it has left, or for a second and a half, it is no hand that slides pictures along, rings the goo or presses beads. */
  const skinned = (g) => { const s = g.at, h = hands[g.i]; if (!s) return false; const y = a_.copy(h.palm).applyMatrix4(s.inv).y; return Math.min(y, jointAt(h, 9, a_).applyMatrix4(s.inv).y) - (s.slip || 0) < 0.07 && y > -0.1; };

  // ═══════════════════════════════════════════════════════════════ 🤏 taking, carrying, letting go ═══
  const said = () => ({ sid: 0, x: 0, z: 0, size: 0, hx: 0, hz: 0, t: -9 });
  /** Which spot of the picture the hand has, as a part of its width and height: so it is the same spot when the picture grows, or turns. */
  function again(g) { const p = g.A.p, H = g.hit; if (H.s !== p.s) return; const dx = H.x - p.X, dz = H.z - p.Z; g.u = clamp((dx * p.ux + dz * p.uz) / Math.max(0.02, p.W), -1.1, 1.1); g.v = clamp((dz * p.ux - dx * p.uz) / Math.max(0.02, p.H), -1.1, 1.1); }
  const count = (A) => (G[0].A === A ? 1 : 0) + (G[1].A === A ? 1 : 0);
  function take(g, p) {
    let A = p.air; if (!A) { A = p.air = { p, lift: 0, down: false, bad: 0, t: 1, P: V(), q: Q(), P0: V(), q0: Q(), swing: V(), at: V(), begun: now, d0: 1, s0: null, x0: 0, z0: 0, far: 0, held: 0, hall: 0, slot: -1, grab: null, rival: 0, told: null, n: 0, said: Array.from({ length: 16 }, said), old: [] }; A.grab = { i: 9, lose: (by, me, v) => lose(A, by, me, v) }; air.push(A); }      // made once, at the touch: the frames after it make nothing
    if (A.down || !count(A)) { upmost(p); A.down = false; A.begun = now; A.hall = 0; A.rival = 0; note(A); if (p.told) p.told.x = 1e9; }      // the old way of saying "it hangs here" once more: whoever has it in the hand on another device hears that it was taken
    p.grab = A.grab; p.fly = fly; p.wake = 0; g.A = A; g.soft = 0; g.lost = 0; g.u = g.v = 0; again(g); start(A); buzz(g.i, 0.5, 26); if (count(A) > 1) { A.d0 = Math.max(0.10, G[0].k.distanceTo(G[1].k)); A.hall = 1; }
  }
  /** From here on it is counted how far a whole wall is pulled before it comes off. */
  function start(A) { const g = G[0].A === A ? G[0] : G[1]; A.s0 = g.hit.s; A.x0 = g.hit.x; A.z0 = g.hit.z; A.far = 0; }
  function release(g) { const A = g.A; g.A = null; g.linger = 1.5; g.freed = now; g.armed = false; g.shut = true; if (!A) return; g.at = A.p.s; if (count(A)) { const o = G[1 - g.i]; again(o); start(A); return; } land(A); }
  /** It may go down. What it hangs under it would never be found again, so it slips out from beneath an instrument, as little as possible. */
  function land(A) {
    const p = A.p; if (A.down) return; A.down = true; p.grab = null; if (p.told) p.told.x = 1e9; if (p.later === A.held) p.later = 0; A.held = 0; if (p.bye) return; clear(p); p.wake = 2.5; }
  function clear(p) {
    const I = kit.mods.instruments; if (!I || !I.covers || p.fill || !I.list || !I.list.length) return; const s = p.s, over = (x, z) => { for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const u = a / 3 * p.W, v = b / 3 * p.H; if (I.covers(s, x + u * p.ux - v * p.uz, z + u * p.uz + v * p.ux)) return true; } return false; }; if (!over(p.X, p.Z)) return;
    const mx = Math.max(0, s.hx - Math.abs(p.ux) * p.W - Math.abs(p.uz) * p.H - 0.02), mz = Math.max(0, s.hz - Math.abs(p.uz) * p.W - Math.abs(p.ux) * p.H - 0.02);
    for (let r = 0.05; r < 1.3; r += 0.05) for (let k = 0; k < 16; k++) { const x = p.X + Math.cos(k * Math.PI / 8) * r, z = p.Z + Math.sin(k * Math.PI / 8) * r; if (Math.abs(x) > mx || Math.abs(z) > mz || over(x, z)) continue; wins.carry(p, s, x, z, rightOf(p)); return; }
  }
  /** What was hung last lies over the others, also under the ray. */
  function upmost(p) { const P = wins.panes, i = P.indexOf(p); if (i < 0) return; let top = 0; for (const q of P) if (q !== p) top = Math.max(top, q.nr); P.splice(i, 1); P.push(p); p.nr = Math.max(p.nr, top + 1); if (p.nr > 110) for (let k = 0; k < P.length; k++) P[k].nr = k + 1; }
  const rightOf = (p) => { const e = p.s.m.elements; return right.set(e[0] * p.ux + e[8] * p.uz, e[1] * p.ux + e[9] * p.uz, e[2] * p.ux + e[10] * p.uz); };
  /** What the others were told last, kept for a second or so: a word that comes in can only be read beside it. */
  function note(A) { const o = A.p.told; if (!o || o === A.told || o.x > 1e8) return; A.told = o; const q = A.said[A.n++ % 16]; q.sid = o.sid; q.x = o.x; q.z = o.z; q.size = o.size; q.t = now; const s = A.p.s.id === o.sid ? A.p.s : room.surfaces.find((f) => f.id === o.sid); q.hx = s ? s.hx : 0; q.hz = s ? s.hz : 0; }
  const same = (q, v) => q.sid === v.sid && q.size === v.size && Math.abs(q.x - v.x) < 0.0021 && Math.abs(q.z - v.z) < 0.0021;
  /** Is it our own word that comes back, as another page had to cut it to fit? Where a picture lies turned, a page may turn it a little differently, so it stops it a little sooner at the rim, and says so to everybody, though nobody has touched it there.
   *  Then each number is the one we said, or the same one pulled in from the rim. A hand moves both, and any way it likes. */
  function echo(A, v) {
    const r = hyp(A.p.W, A.p.H) + 0.06, cut = (a, b, h) => Math.abs(a - b) < 0.0021 || Math.abs(a) < Math.abs(b) && a * b >= 0 && Math.abs(b - a) < 0.35 && Math.abs(b) > h - r; if (!A.n || same(A.said[(A.n - 1) % 16], v)) return false;      // just where we said last: so somebody has it there in the hand now
    for (const q of A.said) if (now - q.t < 1.5 && q.sid === v.sid && q.size === v.size && cut(v.x, q.x, q.hx) && cut(v.z, q.z, q.hz)) return true; return false;
  }
  /** Somebody else says where it hangs while it is in this hand. The one who took it last has it. Each taking is told, so the first word of somebody new means that they took it after us; a word of whoever was moving it just before we did is only late.
   *  Two who take it within the same moment, before either could hear of the other: one of the two names is the larger one, and both know which. After the line was down everybody says anew what hangs where: that is no taking either. -> true: it is theirs */
  function lose(A, by, me, v) {
    note(A); const age = now - A.begun, p = A.p, late = p.from === by && p.fromAt < A.begun && A.begun - p.fromAt < 1; if (age < 0.6 && late || age < 1 && A.rival === by) return false; if (v && echo(A, v)) return false;
    if (v && (now < deaf || !line)) for (const q of A.old) if (same(q, v)) { if (p.told) p.told.x = 1e9; return false; } if (age < TIE && !(by > me)) { A.rival = by; return false; } for (const g of G) if (g.A === A) { g.A = null; g.linger = 0; g.armed = false; g.shut = true; buzz(g.i, 0.15, 14); }
    A.down = true; p.grab = null; if (p.later === A.held) p.later = 0; A.held = 0; return true;
  }
  /** Is there room for it? Half as large as it wants to be is the least. */
  function fits(p, s) { const long = 0.44 * (p.size ? 1.7 : 1), a = p.aspect || 1, w = long * Math.min(1, a), h = long * Math.min(1, 1 / a), lying = Math.abs(s.m.elements[5]) > 0.7; return s.gone < 0.1 && (lying ? Math.min(s.hx, s.hz) - 0.05 > 0.5 * Math.min(w, h) && Math.max(s.hx, s.hz) - 0.05 > 0.5 * Math.max(w, h) : s.hx - 0.05 > 0.5 * w && s.hz - 0.05 > 0.5 * h); }

  function move(A) {
    const p = A.p; if (p.bye) { for (const g of G) if (g.A === A) { g.A = null; g.linger = 0; g.shut = true; } land(A); }      // taken away, or everything was forgotten
    if (A.down) { A.bad = ease(A.bad, 0, dt, 0.08); A.lift = Math.max(0, ease(A.lift, 0, dt, 0.055) - dt * 0.01); if (A.lift <= 0.0004 && A.t >= 1) { landed(A); return true; } return false; }
    p.wake = 0; const l = G[0].A === A ? G[0] : null, r = G[1].A === A ? G[1] : null, both = l && r; A.lift = ease(A.lift, LIFT, dt, kit.calm() ? 0.12 : 0.07);
    if (both && !l.lost && !r.lost) { const d = l.k.distanceTo(r.k), last = p.mover && p.mover.kind === 'tube' ? 1 : 2, up = d > A.d0 * 1.3 + 0.06 && p.size < last, less = d < A.d0 / 1.3 - 0.04 && p.size > 0; if (up || less) { p.size += up ? 1 : -1; A.d0 = Math.max(0.10, d); A.hall = 1; wins.carry(p, p.s, p.X, p.Z, rightOf(p)); start(A); buzz(0, 0.5, 26); buzz(1, 0.5, 26); } else if (d > A.d0 && p.size >= last || d < A.d0 && p.size === 0) A.d0 = Math.max(0.10, d); }      // past the last step the hands may wander: the way back is counted from where they turn round
    // where to. Two hands that point at two walls: the wall it is on counts, and if it is on neither, the left hand
    let g = l || r, two = false; if (both) { if (l.hit.s && l.hit.s === r.hit.s) two = true; else if (r.hit.s && (r.hit.s === p.s || !l.hit.s)) g = r; } const H = g.hit, s = H.s, good = !!s && fits(p, s); A.bad = ease(A.bad, good ? 0 : 1, dt, 0.09);
    if (p.fill) {      // a whole wall comes off when it is really pulled: more than a tremble, and after both hands made it that large, more still
      if (!good) return false; if (s === A.s0) A.far = hyp(H.x - A.x0, H.z - A.z0); if (both || s === A.s0 && A.far < (A.hall ? 0.30 : Math.max(0.10, 0.05 * H.d))) return false; p.size = 1; wins.carry(p, p.s, H.x, H.z, rightOf(p)); for (const o of G) if (o.A === A) { o.u = clamp(o.u, -0.8, 0.8); o.v = clamp(o.v, -0.8, 0.8); } p.x = p.X; p.z = p.Z; buzz(g.i, 0.5, 26); }
    if (good) {
      const e = s.m.elements, went = s !== p.s, lying = Math.abs(e[5]) > 0.7; let ux = 1, uz = 0; if (went) { A.t = 0; A.P0.copy(A.P); A.q0.copy(A.q); }
      if (lying) {      // its lower edge turns to whoever carries it, and on a ceiling away from them: whoever looks up sees what is near them on top. Straight under the eyes there is no such side, and it keeps the one it has
        a_.copy(play.eye).applyMatrix4(s.inv); const lid = e[5] < 0 ? -1 : 1, dx = lid * (a_.x - (went ? H.x : p.x)), dz = lid * (a_.z - (went ? H.z : p.z)), d = hyp(dx, dz); ux = went ? 1 : p.ux; uz = went ? 0 : p.uz; if (d > 0.05) { const k = went ? 1 : (1 - Math.exp(-dt / 0.2)) * ss(0.12, 0.5, d), to = Math.atan2(-dx, dz), at = Math.atan2(uz, ux), w = at + (to - at - Math.PI * 2 * Math.round((to - at) / (Math.PI * 2))) * k; ux = Math.cos(w); uz = Math.sin(w); } }
      let x = H.x - g.u * p.W * ux + g.v * p.H * uz, z = H.z - g.u * p.W * uz - g.v * p.H * ux; if (two) { x = (l.hit.x + r.hit.x - (l.u + r.u) * p.W * ux + (l.v + r.v) * p.H * uz) / 2; z = (l.hit.z + r.hit.z - (l.u + r.u) * p.W * uz - (l.v + r.v) * p.H * ux) / 2; }
      right.set(e[0] * ux + e[8] * uz, e[1] * ux + e[9] * uz, e[2] * ux + e[10] * uz); wins.carry(p, s, x, z, right);
      if (went) { buzz(g.i, 0.28, 16); if (p.later === A.held) p.later = 0; A.held = 0; if (p.told && p.told.sid !== s.id && !(p.later > now + REST)) p.later = A.held = now + REST; }      // a new wall is told to the others when it has rested there: a page from before this would take it down and hang it up again each time
    }
    // far off, a tremble of the hand is a hand's breadth: so it comes later the further away it is, and never faster than an eye can follow. Right at the wall it is the hand itself
    const tau = mix(0.040 + 0.012 * H.d, 0.012, H.w), k = 1 - Math.exp(-dt / tau); let dx = (p.X - p.x) * k, dz = (p.Z - p.z) * k; const d = hyp(dx, dz), top = (3 + 3 * H.d) * dt; if (d > top) { dx *= top / d; dz *= top / d; } p.x += dx; p.z += dz;
    a_.set(dx / dt, 0, dz / dt).transformDirection(p.s.m).multiplyScalar(Math.min(2.5, Math.min(d, top) / dt)); A.swing.lerp(a_, 1 - Math.exp(-dt / 0.12)); return false;
  }
  function landed(A) { const p = A.p; A.lift = 0; p.fly = null; p.air = null; if (p.bye) return; const s = p.s; n_.setFromMatrixColumn(s.m, 1).normalize(); c_.set(p.X, 0.012, p.Z).applyMatrix4(s.m); kit.crest(s, p.X, p.Z, kit.calm() ? 0.25 : 0.5); kit.ring(c_, n_, p.fill ? 0.6 : Math.max(p.W, p.H) * 1.7, 0.55); buzz(0, 0.3, 18); buzz(1, 0.3, 18); }

  /** makeWindows has just set the pane flat into its plane. From there it is taken: out toward the room, round the corner in a fifth of a second, and it hangs back a little when it is swung. */
  function fly(p) {
    const A = p.air; if (!A) { p.fly = null; return; }
    try {
      const m = p.mesh.matrix, e = m.elements, sx = hyp(e[0], e[1], e[2]) || 1, sy = hyp(e[4], e[5], e[6]) || 1; x_.set(e[0], e[1], e[2]).divideScalar(sx); y_.set(e[4], e[5], e[6]).divideScalar(sy); n_.set(e[8], e[9], e[10]).normalize(); a_.set(e[12], e[13], e[14]).addScaledVector(n_, A.lift); q_.setFromRotationMatrix(m_.makeBasis(x_, y_, n_));
      if (!kit.calm()) { b_.copy(n_).addScaledVector(A.swing, -0.045 * A.lift / LIFT); b_.normalize(); q_.premultiply(q2.setFromUnitVectors(n_, b_)); }
      if (A.t < 1) { A.t = Math.min(1, A.t + dt / 0.22); const k = ss(0, 1, A.t); a_.lerpVectors(A.P0, a_, k); q_.copy(q2.copy(A.q0).slerp(q_, k)); } A.P.copy(a_); A.q.copy(q_);
      m.compose(a_, q_, b_.set(sx, sy, 1)); const w = p.mesh.material.uniforms.uWall; if (w) w.value = Math.max(w.value, 0.34 * A.lift / LIFT); if (!A.down) p.mesh.renderOrder = 2.32;      // over all the others while it is carried. And the same edge that a whole wall has makes its rim a little see-through
      if (A.slot >= 0) { place(A.slot, p); dirty(); }
    } catch (err) { p.fly = null; console.warn('[carry]', err); }
  }

  // ═══════════════════════════════════════════════════════════════ 💎 what is drawn ═══ one draw call: a frame for each picture, a spot and a thread of light for each hand that points
  const geo = new THREE.InstancedBufferGeometry(), F = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a; };
  geo.setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], 3)); geo.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);      // a frame has a hole: nothing is painted over the picture itself
  const iP = F('iP'), iX = F('iX'), iY = F('iY'), iS = F('iS'), iT = F('iT'), all = [iP, iX, iY, iS, iT]; let n = 0;
  const mat = kit.raw(`${kit.glsl.HEAD} in vec3 corner; in vec4 iP,iX,iY,iS,iT; uniform mat4 viewMatrix,projectionMatrix; out vec2 q; flat out vec4 S,B; flat out vec2 K;
void main(){ S=iS; K=vec2(iP.w,iT.y); vec2 b=vec2(iX.w,iY.w); float r=iT.x,hole=corner.z; B=vec4(b,r,iT.z); vec3 w;
  if(iP.w>1.5){ float t=mix(corner.x*.5+.5,.5,hole),s=corner.y*(1.-hole); vec3 e=-(transpose(mat3(viewMatrix))*viewMatrix[3].xyz),d=iX.xyz-iP.xyz; w=mix(iP.xyz,iX.xyz,t); vec3 a=cross(d,e-w); w+=a/max(length(a),1e-5)*s*iT.x; q=vec2(t,s); }
  else { vec2 o=iP.w>.5?b*2.6:b+.055,i=iP.w>.5?vec2(0.):max(b-r*.32-.040,vec2(0.)); q=corner.xy*mix(o,i,hole); w=iP.xyz+iX.xyz*q.x+iY.xyz*q.y; }
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, `${kit.glsl.HEAD} in vec2 q; flat in vec4 S,B; flat in vec2 K; out vec4 o; uniform float uT;
${kit.glsl.PAL}
void main(){ float A=S.x,G=S.y,bad=S.z,h=S.w; vec3 warn=vec3(1.,.36,.06);
  if(K.x>1.5){ float e=1.-abs(q.y),l=e*e*(3.-2.*e); vec3 c=mix(pal(h+q.x*.3),warn,bad); float a=A*l*(.22+.70*smoothstep(0.,.9,q.x)); o=vec4(c*a,a*.35); return; }
  if(K.x>.5){ float d=length(q),R=B.x*(1.25-.70*K.y),w=fwidth(d)+B.x*.13,ring=smoothstep(w*1.6,0.,abs(d-R)),dot_=smoothstep(B.x*.42,B.x*.20,d),g=exp(-d/B.x*1.5)*.45; vec3 c=mix(pal(h+.1),vec3(1.,.93,1.),.55+.35*dot_); float a=max(ring*.9,dot_); o=vec4(c*(a+g)*A,a*A*.9); return; }
  vec2 b=B.xy,c=b-B.z,p=abs(q)-c; float d=length(max(p,0.))+min(max(p.x,p.y),0.)-B.z,f=fwidth(d)+1e-5,w=mix(.0024,.0044,G),core=smoothstep(w+f,max(w-f,0.),abs(d))*min(1.,2.*w/f+.35),halo=exp(-abs(d)/mix(.011,.021,G))*mix(.20,.62,G);
  float a=atan(q.y/b.y,q.x/b.x)*.1591549; vec3 col=pal(h+a+uT*.035); col=mix(col,warn,bad); if(bad>.01) core*=mix(1.,smoothstep(.35,.5,abs(fract((q.x-q.y)*13.)-.5)*2.),bad);      // no place for it: the colour changes, and the line breaks as well, for whoever does not tell the colours apart
  vec2 g=abs(q)-(c+B.z*.7071); float s=mix(.013,.022,G),m=abs(g.x)+abs(g.y),fg=fwidth(m)+1e-5,gem=smoothstep(s+fg,s-fg,m); float facet=.45+.55*step(0.,g.x*sign(q.x)-g.y*sign(q.y)*.4)+.5*smoothstep(s*.45,0.,length(g-vec2(-.25,.3)*s)); vec3 jewel=mix(pal(h+a+.33+uT*.02),warn,bad)*facet+vec3(1.,.9,.97)*.35*smoothstep(s*.4,0.,m);
  float k=max(core,gem); vec3 C=mix(col*(.95+.45*G)+vec3(1.,.9,.97)*.22*core,jewel*1.15,gem); o=vec4((C*k+col*halo*(1.-k))*A,(k*.96+halo*.30*(1.-k))*A); }`, { ...kit.over, side: THREE.DoubleSide }), mesh = new THREE.Mesh(geo, mat), group = new THREE.Group();
  mesh.frustumCulled = false; mesh.renderOrder = 2.35; group.add(mesh); group.visible = false; geo.instanceCount = 0;
  const put = (a, k, x, y, z, w) => { const o = a.array; k *= 4; o[k] = x; o[k + 1] = y; o[k + 2] = z; o[k + 3] = w; };
  function dirty() { for (const a of all) a.needsUpdate = true; }
  /** The frame round a pane, wherever the pane is now. */
  function place(k, p) {
    const e = p.mesh.matrix.elements, sx = hyp(e[0], e[1], e[2]) || 1, sy = hyp(e[4], e[5], e[6]) || 1, sz = hyp(e[8], e[9], e[10]) || 1, m = Math.max(0.02, Math.min(p.hw, p.hh)), whole = p.wall, open = ss(0, 1, p.k), f = 0.004 / sz, gap = 0.012;      // a hair before the picture
    const r = mix((0.46 + LIP * 0.25) * m * open + gap, 0.05, whole), bx = mix((p.hw + LIP * m) * open + gap, Math.max(0.05, p.hw - 0.05), whole), by = mix((p.hh + LIP * m) * open + gap, Math.max(0.05, p.hh - 0.05), whole);
    put(iP, k, e[12] + e[8] * f, e[13] + e[9] * f, e[14] + e[10] * f, 0); put(iX, k, e[0] / sx, e[1] / sx, e[2] / sx, bx); put(iY, k, e[4] / sy, e[5] / sy, e[6] / sy, by); iT.array[k * 4] = Math.min(r, bx, by); iT.array[k * 4 + 2] = p.seed;
  }
  function draw(t) {
    const P = wins.panes, calm = kit.calm(); shown = ease(shown, on && play.presenting ? 1 : 0, dt, on ? 0.18 : 0.12); if (shown < 0.004) shown = 0; n = 0;
    for (const p of P) { if (!wins.movable(p) || n >= MOST - 4) continue; const A = p.air || null, held = A && !A.down, aimed = G[0].p === p || G[1].p === p; p.halo = ease(p.halo || 0, held ? 1 : aimed ? 0.85 : 0, dt, 0.09); const breath = calm ? 0.62 : 0.60 + 0.20 * Math.sin(t * 1.5 + p.seed), alpha = Math.max(shown, held ? 1 : 0) * mix(breath, 1, p.halo) * ss(0.4, 0.9, p.k); if (A) A.slot = n; place(n, p); put(iS, n, alpha, p.halo, A ? A.bad : 0, p.seed * 0.11); n++; }
    for (const g of G) { const p = g.A ? g.A.p : g.p, H = g.hit, s = p ? p.s : H.s; g.seek = ease(g.seek, !p && g.ok && s && H.w < 0.9 ? ss(0.35 + 0.40 * H.d, 0.05, g.by) : 0, dt, 0.10); g.glow = ease(g.glow, p && g.ok && H.w < 0.9 ? 1 : 0.55 * g.seek, dt, 0.07); if (!s || g.glow < 0.02) continue;      // near a picture, but not at one yet: a fainter spot to steer by
      const e = s.m.elements, up = g.A ? g.A.lift + 0.02 : 0.02, held = !!g.A; if (held) { const u = g.u * p.hw, v = g.v * p.hh; c_.set(p.x + u * p.ux - v * p.uz, up, p.z + u * p.uz + v * p.ux).applyMatrix4(s.m); } else c_.set(H.x, up, H.z).applyMatrix4(s.m); const size = 0.010 + 0.0045 * H.d, a = shown * g.glow, bad = g.A ? g.A.bad : 0, shut = held ? 1 : ss(0.1, 0.6, g.pull);
      if (held && g.A.t < 1) continue; put(iP, n, c_.x, c_.y, c_.z, 1); put(iX, n, e[0], e[1], e[2], size); put(iY, n, e[8], e[9], e[10], size); put(iS, n, a, 1, bad, 0.5); put(iT, n, 0, shut, 0, 0); n++;
      a_.copy(g.o).addScaledVector(g.d, 0.07); put(iP, n, a_.x, a_.y, a_.z, 2); put(iX, n, c_.x, c_.y, c_.z, 0); put(iY, n, 0, 0, 0, 0); put(iS, n, a * (held ? 1 : 0.8), 1, bad, 0.5); put(iT, n, 0.0038 + 0.0015 * H.d, 0, 0, 0); n++; }
    geo.instanceCount = n; group.visible = n > 0 && (shown > 0 || air.length > 0); dirty();
  }

  // ═══════════════════════════════════════════════════════════════ 💕 the frame ═══
  /** Everything sinks onto the wall where it is now. */
  function drop() { for (const g of G) { g.p = null; if (g.A) { release(g); g.linger = 0; } } }
  /** At once, and without a trace: this part broke, or goes. */
  function end() { on = false; for (const g of G) { g.p = g.A = null; g.linger = 0; } for (const A of air) { A.p.grab = A.p.grab === A.grab ? null : A.p.grab; A.p.fly = A.p.air = null; } air.length = 0; mine[0] = mine[1] = false; shown = 0; group.visible = false; }
  /** ✋ Crossed forearms are silence, and somebody who carries a picture to the far side reaches across a hand that only rests on the belly. The two differ in that hand: whoever crosses the arms on purpose brings it along. So while it stays where it was the arms are not crossed,
   *  and as soon as it stirs they may be, a little later than otherwise. Fists and Stop are never asked about any of this. */
  function crossed() {
    for (const g of G) { const h = hands[g.i]; if (!h.live) continue; a_.copy(h.palm).sub(neck); if (a_.distanceTo(g.rest) > 0.10) g.stir = 1.2; else g.stir -= dt; g.rest.lerp(a_, 1 - Math.exp(-dt / 0.6)); }
    const a = G[0].A || now - G[0].freed < 1, b = G[1].A || now - G[1].freed < 1; if (a || b) kit.mute.cross = Math.max(kit.mute.cross, a && b ? 1 : G[a ? 1 : 0].stir > 0 ? (G[a ? 0 : 1].A ? 1 : 0) : 2);
  }
  function step(d, t, p) {
    if (p.presenting !== was) { was = p.presenting; veil = was ? 3 : 0; if (!was && on) { on = false; drop(); kit.changed(); } }
    if (!on && !air.length && !shown && !veil) { mine[0] = mine[1] = false; return; }
    const began = performance.now(); play = p; now = t; dt = clamp(d, 0.002, 0.05); mine[0] = mine[1] = false;
    if (!on && !air.length && !shown) { if (--veil) { n = 0; for (const a of all) put(a, 0, 0, 0, 0, 0); n = 1; geo.instanceCount = 1; dirty(); } group.visible = veil > 0; return; } veil = 0;      // 🫥 a graphics chip finishes a shader when it first draws with it. So it is drawn as small as nothing behind the dark of the arrival, and not at the press on Move
    const open = !!(kit.mods.palm && kit.mods.palm.open) || !!p.dock; if (open && !menu) drop(); menu = open;      // whoever opens a menu wants to choose something now
    { const N = kit.net(), up = !N || N.up; if (up && !line) deaf = now + 10; else if (!up && line) for (const A of air) { note(A); A.old = A.said.filter((q) => q.t > -9).sort((a, b) => b.t - a.t).slice(0, 5).map((q) => ({ ...q })); } line = up; } for (const A of air) if (!A.down) note(A);
    { const L = p.look, w = 1 - L.y * L.y, k = w > 1e-4 ? 0.075 / Math.sqrt(w) : 0; neck.copy(p.eye).addScaledVector(L, -0.080 + L.y * k); neck.y -= k; }
    wands(); feel(G[0]); feel(G[1]); crossed();
    for (let i = air.length - 1; i >= 0; i--) if (move(air[i])) air.splice(i, 1); draw(t); cost += (performance.now() - began - cost) * 0.05;
  }
  function toggle(want = !on) {
    want = !!want; if (want && !kit.presenting()) return false; if (want === on) return on; on = want;
    if (on) { for (const g of G) { g.armed = false; g.shut = true; g.fresh = true; g.lastT = -9; g.last = null; } let any = false; for (const p of wins.panes) if (wins.movable(p)) any = true; const wand = hands[0].kind === 'wand' || hands[1].kind === 'wand', how = wand ? 'pull the trigger' : 'pinch'; kit.say(any ? `Point at a picture and ${how}. Carry it to any wall` : `Hang a picture first, with Photo. Then point at it and ${how}`, 8); }
    else { drop(); kit.say('The pictures stay where they are now', 4); } kit.changed(); return on;
  }
  async function warm() { try { await Promise.race([kit.renderer.compileAsync(group, kit.camera, kit.scene), new Promise((r) => setTimeout(r, 4000))]); } catch (e) { console.warn('[carry]', e.message); } veil = 3; }
  return { group, mine, /** what that hand carries, or null */ pane: (i) => (G[i].A ? G[i].A.p : G[i].last), step, toggle, drop, end, warm, free() { end(); geo.dispose(); mat.dispose(); }, get on() { return on; }, get cost() { return on || air.length ? cost : 0; }, get bench() { return { G, air, fits, neck, get n() { return n; } }; } };
}
