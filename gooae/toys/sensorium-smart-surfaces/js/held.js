/* 📱 held.js: the Sensorium through a phone. The camera shows the real room, the goo lies on it, and the page's own menu stays on the glass.
 * For AR on a screen only (`session.interactionMode` is 'screen-space'). A headset never loads it.
 *
 * makeHeld(kit) -> { begin(session, at), step(dt, frame, thumbs), seat(x, z, yaw), own(on), told(list, turned), carry(m), end(), lineUp(), letGo(), base, yaw, pitch, veil, may, real, lost, lined, lining, error }
 *
 * The one idea: on a hub there is one room, the host's. The phone has a floor space of its own (`base`, wherever ARCore happened to begin), and S says where that space lies in the shared room:
 *     shared = turn(S.w) * base + (S.x, S.y, S.z)
 * three.js is handed `base` moved by S, so the camera, the fingers and the body all speak the shared room's numbers, and nobody else on the page has to know that there is a second space. Thumbs change S,
 * a new host changes S, two corners shown to the phone fix S. Alone, S is nothing and the room is one's own.
 * What was shown (`pairs`) is kept in both spaces, so whatever moves one of them has to take the pairs along: carry() when the shared room turns, slip() when the phone corrects its own idea of the real one. */
export function makeHeld(kit) {
  const { THREE, renderer, camera, room, clamp } = kit, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), hyp = Math.hypot, wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
  const S = { w: 0, x: 0, y: 0, z: 0 }, UPRIGHT = 0.9;
  let session = null, base = null, overlay = true, alone = false, seated = false, wish = null, stale = false, lost = 0, lift = 0, floorAt = null, peek = 0, yaw = 0, pitch = 0, exact = false, error = 0, anchor = null, asked = 0;
  const v = V3(), vb = V3(), q = new THREE.Quaternion(), look = V3(), _a = V3(), _b = V3();
  const shared = (p, out) => { const c = Math.cos(S.w), s = Math.sin(S.w), x = c * p.x + s * p.z + S.x, z = -s * p.x + c * p.z + S.z; return out.set(x, p.y + S.y, z); };
  const own_ = (p, out) => { const c = Math.cos(S.w), s = Math.sin(S.w), x = p.x - S.x, z = p.z - S.z; return out.set(c * x - s * z, p.y - S.y, s * x + c * z); };
  /** three.js takes the new space for the NEXT frame: this one was already measured in the old one, and is drawn in it. */
  function hand() { stale = false; if (!base) return; if (!S.w && !S.x && !S.y && !S.z) { renderer.xr.setReferenceSpace(null); return; } own_(_a.set(0, 0, 0), _b); const a = -S.w / 2; renderer.xr.setReferenceSpace(base.getOffsetReferenceSpace(new XRRigidTransform({ x: _b.x, y: _b.y, z: _b.z }, { x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }))); }
  /** The room is turned round whoever holds the phone, never round its own middle. */
  function turn(a) { const c = Math.cos(a), s = Math.sin(a), x = S.x - v.x, z = S.z - v.z; S.w = wrap(S.w + a); S.x = v.x + c * x + s * z; S.z = v.z - s * x + c * z; stale = true; }
  const floorY = () => { let f = null; for (const s of room.surfaces) if (s.kind === 'floor' && s.gone < 0.5 && !s.built && (!f || s.area > f.area)) f = s; return f ? f.m.elements[13] : 0; };

  /** How far the phone's own floor lies below the shared one, and what a hand has set on top of that. */
  const rise = () => (alone ? 0 : floorY()) + lift - (floorAt === null ? 0 : floorAt);

  // ---- 🐾 the real floor ---- a phone only guesses at first how high it is held. The lowest wide thing it has found is the floor, if it can be one: a table is often found first, and would hang everybody 74 cm too low
  const flats = [], sides = []; let bareT = 0;
  function feel(frame) {
    flats.length = sides.length = 0; let set = null; try { set = frame.detectedPlanes; } catch { /* no planes on this phone */ } if (!set || typeof set[Symbol.iterator] !== 'function') return; let low = null, high = -1e9, named = false;
    for (const p of set) {
      let at = null; try { at = frame.getPose(p.planeSpace, base); } catch { continue; } if (!at) continue; const m = at.transform.matrix; let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (const c of p.polygon) { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); z0 = Math.min(z0, c.z); z1 = Math.max(z1, c.z); } const area = (x1 - x0) * (z1 - z0);
      if (Math.abs(m[5]) < 0.3 && area > 0.4) { const l = hyp(m[4], m[6]) || 1; sides.push({ x: m[12], z: m[14], nx: m[4] / l, nz: m[6] / l }); } if (!(m[5] > UPRIGHT)) continue; flats.push({ y: m[13], area }); if (area < 0.3) continue; high = Math.max(high, m[13]); if (p.semanticLabel === 'floor') { if (!named || m[13] < low) low = m[13]; named = true; } else if (!named && (low === null || m[13] < low)) low = m[13];
    }
    if (low === null) return; if (!named && !(low < vb.y - 1 || low < vb.y - 0.5 && low < high - 0.3)) { if (floorAt === null && (bareT += 0.4) > 5) { bareT = -40; kit.say('Point the phone at the floor for a moment', 7); } return; }      // a metre below the phone, or well below something else that is flat
    const was = floorAt; floorAt = low; if (was === null || Math.abs(low - was) > 0.3) lift = 0; if (Math.abs(low - (was === null ? 9 : was)) > 0.015) again(); if (was === null && lining === 'pick') stage('pick', note);
  }

  // ═════════════════════════════════════════════════════════════ 💦 a visit ═══
  function begin(s, at) {
    session = s; base = renderer.xr.getReferenceSpace(); overlay = !!(s.domOverlayState && s.domOverlayState.type); Object.assign(S, { w: 0, x: 0, y: 0, z: 0 }); alone = false; seated = false; wish = at ? { ...at } : null; lost = lift = peek = asked = error = bareT = 0; floorAt = null; exact = false; anchor = null; stale = false; back = again_ = map = null; real = lostIt = false; pairs = []; stage(''); bar.hidden = !overlay;
    document.body.addEventListener('beforexrselect', keep); if (!overlay) kit.say('This browser shows no buttons over the camera. Touch the goo, and go back to leave', 10);
  }
  const keep = (e) => e.preventDefault();      // whatever is touched on this page is the page's own: the browser needs not make a second touch of it
  function end() {
    const at = session && seated && !alone ? { x: v.x, z: v.z, yaw, pitch } : null; document.body.removeEventListener('beforexrselect', keep); if (session) for (const [id, f] of fingers) poke('pointercancel', id, f); fingers.clear(); try { if (anchor) anchor.a.delete(); } catch { /* it went with the visit */ } session = base = anchor = null; exact = false; back = again_ = map = null; stage(''); bar.hidden = true; renderer.xr.setReferenceSpace(null); return at;
  }
  /** Stand here in the shared room from now on. What had been lined up belonged to another room, but that one may come back. */
  function seat(x, z, y = null) { keep_(); again_ = null; wish = { x, z, yaw: y }; seated = false; letGo(); stage(''); }
  /** One's own real room: there is nothing to slide, the goo lies on the walls it was found on. */
  function own(on) { if (on === alone) return; if (on) keep_(); alone = on; letGo(); stage(''); if (on) { Object.assign(S, { w: 0, x: 0, y: rise(), z: 0 }); stale = true; } else { seated = false; wish = wish || { x: 0, z: 0, yaw: null }; } }
  /** The host's room was given a new middle: it is carried along with everything in it, also the corners that were meant and those that are on offer. */
  function carry(m) { const e = m.elements, w = Math.atan2(e[8], e[0]); _a.set(S.x, S.y, S.z).applyMatrix4(m); S.x = _a.x; S.z = _a.z; S.w = wrap(S.w + w); if (anchor) { anchor.p.applyMatrix4(m); anchor.w = wrap(anchor.w + w); } for (const o of pairs) o.m.applyMatrix4(m); for (const o of marks) o.p.applyMatrix4(m); stale = true; }

  // ---- 🏠 which room it is ---- a headset that leaves and comes back may tell of the same room with another middle, and nobody says so. The surfaces know better than the names
  let map = null, back = null, again_ = null, real = false, lostIt = false;
  /** The lining up is put away with the room it belongs to. */
  function keep_() { if (exact && map) back = { S: { ...S }, pairs, anchor, error, map }; }
  function brief(l) { const out = []; if (Array.isArray(l)) for (const o of l) { if (!o || !Array.isArray(o.m) || o.m.length !== 16 || !Array.isArray(o.poly) || !o.m.every(Number.isFinite)) continue; let hx = 0, hz = 0; for (let i = 0; i < o.poly.length; i += 2) { hx = Math.max(hx, Math.abs(o.poly[i])); hz = Math.max(hz, Math.abs(o.poly[i + 1])); } out.push({ kind: o.kind, real: !!o.real, m: o.m, hx, hz }); } return out; }
  const like = (a, b) => a.kind === b.kind && (Math.abs(a.hx - b.hx) < 0.05 && Math.abs(a.hz - b.hz) < 0.05 || Math.abs(a.hx - b.hz) < 0.05 && Math.abs(a.hz - b.hx) < 0.05);
  /** How many surfaces of a lie on one of b when a is moved by T */
  function fits(T, a, b) { let n = 0; for (const o of a) { _a.set(o.m[12], o.m[13], o.m[14]).applyMatrix4(T); _b.set(o.m[4], o.m[5], o.m[6]).transformDirection(T); for (const q of b) if (hyp(q.m[12] - _a.x, q.m[13] - _a.y, q.m[14] - _a.z) < 0.07 && q.m[4] * _b.x + q.m[5] * _b.y + q.m[6] * _b.z > 0.99 && like(o, q)) { n++; break; } } return n; }
  /** The move that brings the room a onto the room b. null: they are two rooms, or it could be one of several (a bare square looks the same from every side), and then nobody guesses. */
  function whence(a, b) {
    const least = Math.min(a.length, b.length), I = new THREE.Matrix4(); if (!least) return null; if (fits(I, a, b) >= least * 0.5) return I; let best = null, n = 0, twice = false; const A = new THREE.Matrix4(), B = new THREE.Matrix4(), half = new THREE.Matrix4().makeRotationY(Math.PI);
    for (const o of a) for (const q of b) { if (!like(o, q)) continue; A.fromArray(o.m).invert(); for (let k = 0; k < (Math.abs(o.m[5]) > 0.7 ? 2 : 1); k++) { B.fromArray(q.m); if (k) B.multiply(half); const T = B.clone().multiply(A), e = T.elements; if (e[5] < 0.999) continue; const c = fits(T, a, b); if (c < n) continue; const same = best && hyp(e[12] - best.elements[12], e[14] - best.elements[14]) < 0.15 && e[0] * best.elements[0] + e[8] * best.elements[8] > 0.995; if (c > n) { best = T; n = c; twice = false; } else if (!same) twice = true; } }
    return n >= 2 && n >= least * 0.6 && !twice ? best : null;
  }
  /** The host tells of the room (the list as it came). turned: it says itself that it was turned round, and carry() hears of that. -> 'kept' one's place in it is still right, 'other' it is another room, '' nothing to say */
  function told(list, turned) {
    const l = brief(list), was = map; if (!l.length) return ''; map = l; real = l.some((o) => o.real && o.kind !== 'floor'); if (back && !(exact && !alone)) { const T = whence(back.map, l); if (T) { again_ = { ...back, T }; back = null; lostIt = false; return 'kept'; } }
    if (!was || turned || alone || !seated) return ''; const T = whence(was, l); if (T) { const e = T.elements; if (hyp(e[12], e[13], e[14]) + Math.abs(e[8]) > 1e-6) { carry(T); return 'kept'; } return ''; } if (exact) { map = was; keep_(); map = l; letGo(); stage(''); lostIt = true; } return 'other';
  }
  /** The room one had lined up is there again: so is the lining up. The anchor has gone along with the phone's own corrections meanwhile. */
  function restore() { const o = again_; again_ = null; Object.assign(S, o.S); pairs = o.pairs; anchor = o.anchor; error = o.error; exact = seated = stale = true; wish = null; asked++; carry(o.T); S.y = rise(); again(); kit.say('The shared room is back, and lies where you had lined it up', 6); }

  function step(dt, frame, thumbs) {
    const space = renderer.xr.getReferenceSpace(), pose = space && frame.getViewerPose(space); if (!pose || !pose.views.length) { if ((lost += dt) > 2.5) { lost = -12; kit.say('The phone has lost the room. Move it slowly, towards something with a pattern', 7); } return false; } lost = Math.min(0, lost + dt);
    const o = pose.transform.position, r = pose.transform.orientation; if (!Number.isFinite(o.x + o.y + o.z + r.x + r.y + r.z + r.w)) return false; v.set(o.x, o.y, o.z); q.set(r.x, r.y, r.z, r.w); own_(v, vb);
    // the glass is a window of its own size: angle and proportions are the camera's, not the page's
    camera.position.copy(v); camera.quaternion.copy(q); camera.projectionMatrix.fromArray(pose.views[0].projectionMatrix); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); const p = camera.projectionMatrix.elements; camera.fov = 2 * Math.atan(1 / p[5]) * 180 / Math.PI; camera.aspect = p[5] / p[0]; camera.updateMatrixWorld();
    look.set(0, 0, -1).applyQuaternion(q); if (Math.abs(look.y) < 0.95) yaw = Math.atan2(-look.x, -look.z); else { _a.set(0, look.y > 0 ? -1 : 1, 0).applyQuaternion(q); yaw = Math.atan2(-_a.x, -_a.z); } pitch = Math.asin(clamp(look.y, -1, 1));
    if ((peek -= dt) <= 0) { peek = 0.4; feel(frame); }
    if (!alone) {
      if (again_) restore(); if (!seated && wish) { seated = true; if (wish.yaw !== null && wish.yaw !== undefined) S.w = wrap(S.w + wish.yaw - yaw); const c = Math.cos(S.w), s = Math.sin(S.w); S.x = wish.x - (c * vb.x + s * vb.z); S.z = wish.z - (-s * vb.x + c * vb.z); S.y = rise(); wish = null; stale = true; }
      else if (seated) {
        if (thumbs && !exact) { if (thumbs.turn.yaw) turn(thumbs.turn.yaw); if (thumbs.move.x || thumbs.move.z) { S.x += thumbs.move.x; S.z += thumbs.move.z; stale = true; } }
        { const d = rise() - S.y; if (Math.abs(d) > 0.002) { S.y += Math.abs(d) < 0.004 ? d : d * (1 - Math.exp(-dt / 0.35)); stale = true; } }
        hold(frame, dt);
      }
    } else if (Math.abs(rise() - S.y) > 0.02) { S.y = rise(); stale = true; }      // one's own room stands on the floor that was found, not on the one that was guessed
    if (!overlay) touch(frame); if (lining) aimed(); if (stale) hand(); return true;
  }

  // ---- ⚓ what keeps it there ---- the phone corrects its idea of the room as it learns more. An anchor moves along with that, and the shared room with the anchor
  function hold(frame, dt) {
    if (!anchor || !exact) return; let at = null; try { at = frame.getPose(anchor.a.anchorSpace, base); } catch { anchor = null; return; } if (!at) return; const m = at.transform.matrix, w = wrap(anchor.w - Math.atan2(m[8], m[0])), c = Math.cos(w), s = Math.sin(w), x = anchor.p.x - (c * m[12] + s * m[14]), z = anchor.p.z - (-s * m[12] + c * m[14]);
    if (hyp(x - S.x, z - S.z) < 0.003 && Math.abs(wrap(w - S.w)) < 0.002) return; const k = 1 - Math.exp(-dt / 0.3); slip(wrap(S.w + wrap(w - S.w) * k), S.x + (x - S.x) * k, S.z + (z - S.z) * k);
  }
  /** The phone's own space moved under a shared room that stays: what was shown stays at its real place, so it has other numbers now. */
  function slip(w, x, z) { for (const o of pairs) { shared(o.p, o.p); shared(o.o, o.o); } const a = S.w - w, c = Math.cos(a), s = Math.sin(a); S.w = w; S.x = x; S.z = z; for (const o of pairs) { own_(o.p, o.p); own_(o.o, o.o); const X = o.d.x, Z = o.d.z; o.d.x = c * X + s * Z; o.d.z = -s * X + c * Z; } stale = true; }
  let wants = false; function nail(frame) {
    wants = false; anchor = null; const at = pairs[pairs.length - 1].p, n = ++asked; try { if (!frame.createAnchor) return; Promise.resolve(frame.createAnchor(new XRRigidTransform({ x: at.x, y: at.y, z: at.z }), base)).then((a) => { if (!session || n !== asked || !exact) { try { a.delete(); } catch { /* gone */ } return; } anchor = { a, p: shared(at, V3()), w: S.w }; }, () => {}); } catch { /* this phone keeps none: then it stays as it was set */ }
  }

  // ---- 🫦 fingers, where the browser puts no page over the camera ---- there every touch is a passing source of its own. It becomes the finger that the page knows
  const fingers = new Map(), poke = (type, id, f) => kit.canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 900, clientX: f.x, clientY: f.y, buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1, pressure: 0.5 }));
  function touch(frame) {
    const seen = new Set(); for (const src of session.inputSources) { if (src.targetRayMode !== 'screen') continue; const at = frame.getPose(src.targetRaySpace, renderer.xr.getReferenceSpace()); if (!at) continue; const o = at.transform.orientation; _a.set(0, 0, -1).applyQuaternion(q.clone().invert().multiply(_q.set(o.x, o.y, o.z, o.w))); const p = camera.projectionMatrix.elements, w = kit.canvas.clientWidth, h = kit.canvas.clientHeight, x = ((_a.x / -_a.z) * p[0] - p[8] + 1) / 2 * w, y = (1 - (_a.y / -_a.z) * p[5] + p[9]) / 2 * h; let f = src === null ? null : [...fingers.values()].find((g) => g.src === src); seen.add(src); if (!f) { let id = 900; while (fingers.has(id)) id++; f = { src, id, x, y }; fingers.set(id, f); poke('pointerdown', id, f); } else if (hyp(x - f.x, y - f.y) > 0.5) { f.x = x; f.y = y; poke('pointermove', f.id, f); } }
    for (const [id, f] of [...fingers]) if (!seen.has(f.src)) { fingers.delete(id); poke('pointerup', id, f); }
  }
  const _q = new THREE.Quaternion();

  // ═════════════════════════════════════════════════════════════ 🔮 lining up ═══ two corners of the shared room, shown to the phone in the real one
  /** Corners that can be told apart from across a room: of tables, and where two walls meet the floor. */
  function corners() {
    const out = [], base_ = floorY(); let nT = 0;
    for (const s of room.surfaces) { if (s.gone > 0.5 || s.built || s.kind !== 'table') continue; const e = s.m.elements; nT++; const P = s.poly.length <= 12 && s.poly.length >= 8 && hard(s.poly); const l = P || [[-s.hx, -s.hz], [s.hx, -s.hz], [s.hx, s.hz], [-s.hx, s.hz]]; for (const [x, z] of l) out.push({ word: 'Table corner', of: s.id, p: V3(e[0] * x + e[8] * z + e[12], e[13], e[2] * x + e[10] * z + e[14]) }); }
    const walls = []; for (const s of room.surfaces) { if (s.gone > 0.5 || s.built || !/wall/.test(s.kind) || Math.abs(s.m.elements[5]) > 0.3) continue; const e = s.m.elements, hx = e[6], hz = -e[4], l = hyp(hx, hz) || 1; let a = 1e9, b = -1e9; const P = s.poly; for (let i = 0; i < P.length; i += 2) { const x = e[0] * P[i] + e[8] * P[i + 1] + e[12], z = e[2] * P[i] + e[10] * P[i + 1] + e[14], k = (x * hx + z * hz) / l; a = Math.min(a, k); b = Math.max(b, k); } walls.push({ x: e[12], z: e[14], dx: hx / l, dz: hz / l, a, b }); }
    for (let i = 0; i < walls.length; i++) for (let k = i + 1; k < walls.length; k++) {      // two walls that meet: the corner is where their lines cross, however far each of them was drawn
      const A = walls[i], B = walls[k], d = A.dx * B.dz - A.dz * B.dx; if (Math.abs(d) < 0.35) continue; const u = ((B.x - A.x) * B.dz - (B.z - A.z) * B.dx) / d, x = A.x + A.dx * u, z = A.z + A.dz * u, ka = x * A.dx + z * A.dz, kb = x * B.dx + z * B.dz; if (Math.min(Math.abs(ka - A.a), Math.abs(ka - A.b)) > 0.35 || Math.min(Math.abs(kb - B.a), Math.abs(kb - B.b)) > 0.35) continue; if (!out.some((o) => o.of === -1 && hyp(o.p.x - x, o.p.z - z) < 0.2)) out.push({ word: 'Room corner', of: -1, p: V3(x, base_, z) });
    }
    return out.slice(0, 24);
  }
  /** The real corners of an outline whose corners may have been rounded a little. null: it has another shape */
  function hard(P) { const l = []; for (let i = 0; i < P.length; i += 2) if (!l.some((o) => hyp(o[0] - P[i], o[1] - P[i + 1]) < 0.06)) l.push([P[i], P[i + 1]]); return l.length > 3 && l.length < 7 ? l : null; }

  let lining = '', marks = [], now = 0, pairs = [], note = '';
  /** Where the ring in the middle of the glass points to, at the height the corner has in the shared room: a table seen at a flat angle is a poor ruler, so a real plane of about that height has the better word. */
  function ringAt(mark) { own_(_a.copy(v).add(look), _b).sub(vb); return fall({ m: mark.p, of: mark.of, o: vb.clone(), d: _b.clone() }); }
  function fall(l) { let y = l.m.y - rise(); if (l.of !== -1) { let d = 0.12; for (const f of flats) if (Math.abs(f.y - y) < d) { d = Math.abs(f.y - y); y = f.y; } } if (l.d.y > -0.03) return null; const k = (y - l.o.y) / l.d.y; return k > 0.15 && k < 12 ? { ...l, p: V3(l.o.x + l.d.x * k, y, l.o.z + l.d.z * k) } : null; }
  /** The floor was found, or found better, after corners had been shown: the same looks fall on other places now. That moves the room by a hand's breadth and never throws it: what no longer fits together changes the height and nothing else. */
  function again() {
    if (!pairs.length || alone) return; const l = pairs.map(fall), old = pairs; if (l.some((o) => !o)) return; pairs = l; const r = solve(); if (exact && r.error > Math.max(0.05, error + 0.02)) { pairs = old; return; }
    const p = anchor && own_(anchor.p, V3()), w = S.w; S.w = r.w; S.x = r.x; S.z = r.z; error = r.error; stale = true; if (p) { shared(p, anchor.p); anchor.w = wrap(anchor.w + S.w - w); }      // the anchor keeps its real place, and stands for another one of the shared room
  }
  /** The best turn and shift that bring what was shown onto what was meant. One pair can only shift. */
  function solve() {
    let mx = 0, mz = 0, px = 0, pz = 0; for (const o of pairs) { mx += o.m.x; mz += o.m.z; px += o.p.x; pz += o.p.z; } const n = pairs.length; mx /= n; mz /= n; px /= n; pz /= n; let w = S.w;
    if (n > 1) { let c = 0, s = 0; for (const o of pairs) { const a = o.p.x - px, b = o.p.z - pz, x = o.m.x - mx, z = o.m.z - mz; c += a * x + b * z; s += b * x - a * z; } w = Math.atan2(s, c); } const c = Math.cos(w), s = Math.sin(w), x = mx - (c * px + s * pz), z = mz - (-s * px + c * pz); let e = 0; for (const o of pairs) e += (c * o.p.x + s * o.p.z + x - o.m.x) ** 2 + (-s * o.p.x + c * o.p.z + z - o.m.z) ** 2; return { w, x, z, error: Math.sqrt(e / n) };
  }
  function set() {
    const m = marks[now]; if (!m) return; const l = ringAt(m), p = l && l.p; if (!p) { stage('aim', 'The ring points past it. Go nearer, or hold the phone lower'); return; } pairs = pairs.filter((o) => hyp(o.m.x - m.p.x, o.m.z - m.p.z) > 0.05); if (pairs.some((o) => hyp(o.p.x - p.x, o.p.z - p.z) < 0.25)) { stage('aim', 'That is the same place as before. Take another corner, further away'); return; } l.m = m.p.clone(); pairs.push(l); const r = solve();
    if (pairs.length > 1) { const [d, far] = gap(); if (d > Math.max(0.06, far * 0.05)) { pairs.pop(); stage('pick', `These two do not fit: ${Math.round(d * 100)} cm too ${gap.long ? 'far apart' : 'close together'}. Is it the same corner? Choose again, or start again`); return; } } S.w = r.w; S.x = r.x; S.z = r.z; stale = true; error = r.error;
    if (pairs.length < 2) { let far = 0; marks.forEach((o, i) => { const d = Math.min(3, hyp(o.p.x - m.p.x, o.p.z - m.p.z)) + (o.of === m.of ? 0.4 : 0); if (d > far) { far = d; now = i; } }); stage('pick', 'Good. Now a second corner, well away from the first'); return; } exact = true; lostIt = false; back = anchor = null; wants = true;
    let said = ''; if (pairs.length === 2) { const n = agree(); swap(); if (agree() > n) said = 'Turned round, to fit the walls the phone has found. '; else swap(); } stage('done', said);
  }
  /** The largest difference between a distance as it was shown and as it is in the shared room, and that distance. This is what a wrong corner gives away: spread over both corners it looks half as large. */
  function gap() { let d = 0, far = 1; for (let i = 0; i < pairs.length; i++) for (let k = i + 1; k < pairs.length; k++) { const a = pairs[i], b = pairs[k], m = hyp(a.m.x - b.m.x, a.m.z - b.m.z), p = hyp(a.p.x - b.p.x, a.p.z - b.p.z); if (Math.abs(p - m) >= d) { d = Math.abs(p - m); far = m; gap.long = p > m; } } return [d, far]; }
  /** Opposite corners of a table look alike. With the two exchanged the room is turned by half. */
  function swap() { const [a, b] = pairs, m = a.m, of = a.of; a.m = b.m; a.of = b.of; b.m = m; b.of = of; const r = solve(); S.w = r.w; S.x = r.x; S.z = r.z; error = r.error; anchor = null; stale = wants = true; }      // the old anchor would pull it back
  /** How many walls the phone has found lie on one of the shared room, as it stands now. */
  function agree() { let n = 0; const c = Math.cos(S.w), s = Math.sin(S.w); for (const o of sides) { const x = c * o.x + s * o.z + S.x, z = -s * o.x + c * o.z + S.z, nx = c * o.nx + s * o.nz, nz = -s * o.nx + c * o.nz; for (const q of room.surfaces) { if (q.gone > 0.5 || q.built || !/wall/.test(q.kind)) continue; const e = q.m.elements; if (e[4] * nx + e[6] * nz > 0.96 && Math.abs((x - e[12]) * e[4] + (z - e[14]) * e[6]) < 0.2) { n++; break; } } } return n; }
  function letGo() { exact = false; anchor = null; pairs = []; error = 0; asked++; }
  function lineUp() { if (alone || !session || !room.adopted) { kit.say('There is nobody to line up with: this is your own room', 5); return; } if (!real) { kit.say('This shared room is an invented one. Slide it into place with your thumbs', 6); return; } if (lining) { stage(''); return; } marks = corners(); if (!marks.length) { kit.say('This room has no corner to go by. Slide it into place with your thumbs', 6); return; } if (exact) { stage('done'); return; } pairs = []; nearest_(); stage('pick'); }
  /** The one that is nearest to the middle of the glass is the first to be offered. */
  function nearest_() { let best = 1e9; marks.forEach((o, i) => { _a.copy(o.p).sub(v); const d = _a.length() * 0.15 - _a.normalize().dot(look) * 2; if (d < best) { best = d; now = i; } }); }

  // ---- 💋 on the glass ----
  const make = (tag, cls, text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; }, CSS = `
#heldbar { position: fixed; right: calc(10px + env(safe-area-inset-right, 0px)); top: calc(10px + env(safe-area-inset-top, 0px)); z-index: 4; display: flex; gap: 8px; } #heldbar[hidden], #lining[hidden], #ringat[hidden], #marks[hidden] { display: none; }
#heldbar button, #lining button { min-height: 48px; padding: 0 18px; border: 0; border-radius: 999px; color: #fff; font: 700 15px/1 var(--body, sans-serif); cursor: pointer; background: radial-gradient(circle at 24% 14%, rgba(255, 255, 255, .5), rgba(255, 255, 255, 0) 30%), linear-gradient(150deg, #7A1FE0, #3B0A78); box-shadow: inset 0 0 0 1.5px rgba(255, 190, 245, .6), 0 4px 18px rgba(6, 0, 16, .55); } #heldbar button:focus-visible, #lining button:focus-visible, #marks button:focus-visible { outline: 3px solid #12D4FF; outline-offset: 2px; } #heldbar .out { background: radial-gradient(circle at 24% 14%, rgba(255, 255, 255, .5), rgba(255, 255, 255, 0) 30%), linear-gradient(150deg, #FF3D6E, #B00042); }
#lining { position: fixed; left: 50%; bottom: calc(var(--shelf, 60px) + 12px); transform: translateX(-50%); z-index: 5; width: min(calc(100vw - 20px), 440px); padding: 12px 14px 14px; border-radius: 26px; text-align: center; color: #F6E9FF; background: linear-gradient(160deg, rgba(27, 10, 42, .94), rgba(8, 4, 15, .94)); border: 1px solid rgba(255, 150, 240, .4); box-shadow: 0 0 30px rgba(138, 43, 255, .4); } #lining p { margin: 0 4px 10px; font: 600 16px/1.35 var(--body, sans-serif); text-wrap: balance; } #lining div { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; } #lining .main { background: radial-gradient(circle at 24% 14%, rgba(255, 255, 255, .6), rgba(255, 255, 255, 0) 30%), linear-gradient(150deg, #FF12A8, #8A2BFF); min-width: 116px; } #lining .step { min-width: 48px; padding: 0 14px; } #lining .fine { min-height: 40px; font-size: 13px; font-weight: 400; }
#ringat { position: fixed; left: 50%; top: 50%; width: 64px; height: 64px; margin: -32px 0 0 -32px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 2px #FF12A8, 0 0 22px #FF12A8, inset 0 0 14px rgba(255, 18, 168, .6); pointer-events: none; z-index: 4; } #ringat::after { content: ''; position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; margin: -3px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 1.5px #FF12A8; }
#marks { position: fixed; inset: 0; z-index: 3; pointer-events: none; } #marks button { all: unset; box-sizing: border-box; position: absolute; left: 0; top: 0; width: 48px; height: 48px; margin: -24px 0 0 -24px; pointer-events: auto; cursor: pointer; display: grid; place-items: center; } #marks button::after { content: ''; width: 20px; height: 20px; transform: rotate(45deg); border-radius: 5px; background: radial-gradient(circle at 34% 24%, #fff, rgba(255, 255, 255, 0) 34%), #12D4FF; box-shadow: 0 0 0 2px #0C0414, 0 0 16px #12D4FF; } #marks button[aria-pressed="true"]::after { width: 28px; height: 28px; background: radial-gradient(circle at 34% 24%, #fff, rgba(255, 255, 255, 0) 34%), #FF12A8; box-shadow: 0 0 0 2.5px #fff, 0 0 24px #FF12A8; } #marks button[hidden] { display: none; }
body:has(#lining:not([hidden])) #murmur { display: none; }
@media (max-height: 460px) { #lining { left: calc(10px + env(safe-area-inset-left, 0px)); bottom: calc(10px + env(safe-area-inset-bottom, 0px)); transform: none; width: min(38vw, 330px); padding: 10px; } #lining p { font-size: 14px; } }`;
  if (!document.getElementById('held-css')) { const s = document.createElement('style'); s.id = 'held-css'; s.textContent = CSS; document.head.append(s); }
  const bar = make('nav'), lineB = make('button', '', 'Line up'), outB = make('button', 'out', 'Leave AR'), panel = make('section'), words = make('p'), row = make('div'), ring = make('div'), dots = make('div'), jewels = []; bar.id = 'heldbar'; bar.hidden = true; bar.setAttribute('aria-label', 'AR'); panel.id = 'lining'; panel.setAttribute('aria-label', 'Line up'); words.setAttribute('role', 'status'); ring.id = 'ringat'; dots.id = 'marks'; dots.setAttribute('data-bare', '');  bar.append(lineB, outB); panel.append(words, row); panel.hidden = ring.hidden = dots.hidden = true; document.body.append(dots, ring, panel, bar); lineB.onclick = () => lineUp(); outB.onclick = () => { if (session) session.end().catch(() => {}); };
  const but = (text, cls, go, label = '') => { const b = make('button', cls, text); b.onclick = go; if (label) b.setAttribute('aria-label', label); return b; };
  /** '' nothing, 'pick' which corner is meant, 'aim' where it is in reality, 'done' how well it fits. */
  function stage(to, text = '') {
    lining = to; note = text; panel.hidden = !to; ring.hidden = to !== 'aim'; dots.hidden = to !== 'pick'; if (!to) return; const m = marks[now], on = (d) => { now = (now + d + marks.length) % marks.length; stage('pick', note); }, floor = [but('Floor lower', 'fine', () => { lift += 0.03; again(); }), but('Floor higher', 'fine', () => { lift -= 0.03; again(); })];      // the eye rises over a floor that sinks
    if (to === 'pick') { words.textContent = (floorAt === null ? 'Point the phone at the floor for a moment. ' : '') + (text || 'Which corner do you see in reality as well? Tap its jewel'); row.replaceChildren(but('‹', 'step', () => on(-1), 'The corner before'), but(m ? `${m.word} ${now + 1}` : 'This one', 'main', () => stage('aim')), but('›', 'step', () => on(1), 'The next corner'), ...floor, ...(pairs.length && !exact ? [but('Start again', 'fine', () => { pairs = []; nearest_(); stage('pick'); })] : []), but('Not now', 'fine', () => { if (!exact) pairs = []; stage(''); })); }
    else if (to === 'aim') { words.textContent = text || (m && m.of === -1 ? 'Put the ring where the two real walls meet the floor' : 'Put the ring on that corner of the real table'); row.replaceChildren(but('Set', 'main', set), but('Another corner', 'fine', () => stage('pick'))); }
    else { const n = Math.max(1, Math.round(gap()[0] * 100)); words.textContent = `${text}Does the goo lie on your real walls now? Your corners agree within ${n} cm${n > 4 ? ': one more makes it finer' : ''}. Thumbs rest until you let go`; row.replaceChildren(but('Done', 'main', () => stage('')), ...(pairs.length === 2 ? [but('Turn it round', 'fine', () => { swap(); stage('done'); })] : []), but('One more corner', 'fine', () => { marks = corners(); nearest_(); stage('pick', 'One more makes it finer'); }), but('Let go', 'fine', () => { back = null; letGo(); stage(''); })); }
  }
  /** The jewels stand on the corners of the shared room, in every frame. */
  function aimed() {
    if (lining !== 'pick') return; const w = kit.canvas.clientWidth, h = kit.canvas.clientHeight; while (jewels.length < marks.length) { const i = jewels.length, b = make('button'); b.onclick = () => { now = i; stage('aim'); }; dots.append(b); jewels.push(b); }
    jewels.forEach((b, i) => { const m = marks[i]; let off = !m; if (m) { _a.copy(m.p).applyMatrix4(camera.matrixWorldInverse); off = _a.z > -0.1; if (!off) { _a.applyMatrix4(camera.projectionMatrix); off = Math.abs(_a.x) > 1 || Math.abs(_a.y) > 1; if (!off) b.style.transform = `translate(${((_a.x + 1) / 2 * w).toFixed(1)}px,${((1 - _a.y) / 2 * h).toFixed(1)}px)`; } if (b.title !== m.word) { b.title = m.word; b.setAttribute('aria-label', `${m.word} ${i + 1}`); } b.setAttribute('aria-pressed', String(i === now)); } if (b.hidden !== off) b.hidden = off; });
  }

  const api = {
    begin, end, seat, own, carry, lineUp, letGo: () => { back = null; letGo(); stage(''); }, told, step(dt, frame, thumbs) { const ok = step(dt, frame, thumbs); if (ok && wants) nail(frame); const none = alone || !overlay || !room.adopted || !real; if (lineB.hidden !== none) lineB.hidden = none; const w = exact ? 'Lined up' : 'Line up'; if (lineB.textContent !== w) lineB.textContent = w; return ok; },
    get base() { return base; }, get space() { return renderer.xr.getReferenceSpace() || base; }, get yaw() { return yaw; }, get pitch() { return pitch; }, get lined() { return exact; }, get lining() { return lining; }, get error() { return error; }, get overlay() { return overlay; },
    /** Whether the shared room is somebody's real one: only that can be lined up. And whether a lining up went with its room. */
    get real() { return !alone && real; }, get lost() { return lostIt; },
    /** Whether thumbs have anything to move. */
    get may() { return !alone && seated && !exact; },
    /** How much of the shared room is laid over the picture: a hint while it does not lie on the real walls, next to nothing while somebody looks for a corner. */
    get veil() { return alone || exact && (!lining || lining === 'done') ? 1 : lining ? 0.3 : 0.62; },
    hide() { stage(''); bar.hidden = true; if (session) session.end().catch(() => {}); }, bench: { S, pairs: () => pairs, marks: () => marks, corners, whence, brief, agree, get sides() { return sides; }, pick(i) { now = i; stage('aim'); }, set, solve, get floor() { return floorAt; }, get anchor() { return anchor; } },
  };
  return api;
}
