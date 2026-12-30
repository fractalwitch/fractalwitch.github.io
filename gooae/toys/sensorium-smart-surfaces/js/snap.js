/* 🕷️ snap.js: a flat screen steps square in front of one thing in the room, so that it fills the window and answers a mouse, fingers and letters.
 * Whoever sits at a PC or holds a phone gets the same keyboard that hangs before somebody in a headset. Screens only: in a session everything here returns at once.
 *
 * makeSnap(kit) -> { on, target, home, toggle(), to(target), next(d), free(), view(camera, dt), keep(hit, nx, ny), key(e, down), said(words, sec), menu(), step(), bench, cost }
 *   target = { kind, ref, word, c, n, up, hw, hh, … }: middle, the way out of its face, its upper edge as the visitor sees it, half sizes in metres
 *   to(target, quiet, lead): lead is what the thing is, for somebody who just hung it up and sees it the first time
 *   home   = { p, q, look, fov }: where this visitor would stand without the snap. The others on a hub are shown that, or a PC would stand in the player's face
 * No goo and no picture of its own: it only moves the camera the page has already set, and fills #snapbar. */
export function makeSnap(kit) {
  const { THREE, room, me, wins, canvas, clamp } = kit, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), root = document.documentElement, $ = (id) => document.getElementById(id);
  const ROSE = '#FF7A52', FLIGHT = 0.45, FADE = 0.32, FILL = 0.96, WIDEST = Math.tan(46 * Math.PI / 180);      // WIDEST: 92 degrees, the widest the page itself ever looks

  // ═════════════════════════════════════════════════════════════ 🌀 what there is to snap to ═══
  // a word, its light, a sign (24 x 24, only lines) and what a computer keyboard does with it
  const KIND = {
    keys: ['Keys', '#e879f9', 'M3 5h18v14H3zM7.5 5v14M12 5v14M16.500 5v14', 'The letters play it'], lilies: ['Drums', '#ff4fd8', 'M12 12C7.500 9 9 3 12 3s4.500 6 0 9zM12 12c3-4.500 9-3 9 0s-6 4.500-9 0zM12 12c4.500 3 3 9 0 9s-4.500-6 0-9zM12 12c-3 4.500-9 3-9 0s6-4.500 9 0z', '1 to 4 play it'],
    nest: ['Nest', '#22d3ee', 'M12 3a9 9 0 1 0 .1 0M12 7a5 5 0 1 0 .1 0M12 10.500a1.500 1.500 0 1 0 .1 0', 'Enter or its middle: it takes your melody. 1 to 8 mute a step'], buttons: ['Buttons', '#fbbf24', 'M7 5a2.500 2.500 0 1 0 .1 0M17 5a2.500 2.500 0 1 0 .1 0M7 14a2.500 2.500 0 1 0 .1 0M17 14a2.500 2.500 0 1 0 .1 0', '1 to 8 start and stop it'],
    thorns: ['Thorns', '#8b5cf6', 'M6 20V9M6 9c-1.500-2-1-4 0-5 1 1 1.500 3 0 5zM12 20v-6M12 14c-1.500-2-1-4 0-5 1 1 1.500 3 0 5zM18 20V7M18 7c-1-1.500-.8-3 0-4 .8 1 1 2.500 0 4z', 'Arrows and 1 to 4 move it'],
    'k-swirl': ['Swirl', '#12D4FF', 'M12 12c0-2.500 3.500-2.500 3.500.5 0 4-7 4-7-1 0-6 10.500-6 10.500 1.500 0 8-14 8-14-1C5 6 8 3.500 12 3.500M12 3.500l1.800-1.500M12 3.500l1.800 1.500', 'Drag round it, tap it. Arrows turn it, Space shuffles'], 'k-poly': ['Polyrhythm', '#FF12A8', 'M12 10.200a1.800 1.800 0 1 0 .1 0M12 6.500a5.500 5.500 0 1 0 .1 0M12 2.800a9.200 9.200 0 1 0 .1 0M12 2.800v3.700M20 16.600l-3.200-1.900M4 16.600l3.200-1.900', 'Drag round it, tap it. Arrows turn it, Space shuffles'],
    'k-fractal': ['Fractal', '#FF7A52', 'M3 13c1.500-4 3-4 4 0s2.300 4 3.300 0 2-8 3.700-4 1.500 9 3.500 4 2-5 3.500-1M12 21c-5 0-9-3.500-9-8M12 3c5 0 9 3.500 9 8', 'Drag round it, tap it. Arrows turn it, Space shuffles'], 'k-deep': ['Deep', '#8A2BFF', 'M12 2.500l8.200 4.800v9.400L12 21.500l-8.200-4.800V7.300zM12 6.800l4.500 2.600v5.200L12 17.200l-4.500-2.600V9.400zM12 2.500v4.300M20.200 16.700l-3.700-2.100M3.800 16.700l3.700-2.100', 'Drag round it, hold it to dive. Arrows turn it, Space shuffles'],
    window: ['Window', '#FF7A52', 'M4.500 4.500c3-1.500 12-1.500 15 0 1.500 3 1.500 12 0 15-3 1.500-12 1.500-15 0-1.500-3-1.500-12 0-15zM8 16c1-4 2.500-4 4-2s3 2 4.500-3'], picture: ['Picture', '#B04BFF', 'M3.500 5.500h17v13h-17zM3.500 15.500l5-5 4 4 3-2.800 5 4.300M15.800 8a1.300 1.300 0 1 0 .1 0'],
    wall: ['Wall', '#12D4FF', 'M4 4h16v16H4zM4 9.300h16M4 14.600h16M9.500 4v5.300M15 9.300v5.300M9.500 14.600V20'], table: ['Table', '#FF7A52', 'M3 9.500l4-4h14l-4 4zM5 9.500V19M15.500 9.500V19M19 7.500V16'], floor: ['Floor', '#FF12A8', 'M3 19h18l-3.500-4.500h-11zM8 9.500l4-5 4 5M12 4.500v7'],
  };
  const SURFACE = { floor: 'floor', table: 'table', seat: 'table', other: 'table', wall: 'wall', door: 'wall', window: 'wall', screen: 'wall' };      // the words we have for what a room is made of
  const blank = () => ({ kind: '', type: '', ref: null, s: null, word: '', c: V3(), n: V3(0, 0, 1), up: V3(0, 1, 0), hw: 0, hh: 0, off: V3(), turn: 0, far: 0 });
  const pool = Array.from({ length: 48 }, blank), list = [], target = blank(); let count = 0;
  const _a = V3(), _b = V3(), _c = V3(), _r = V3(), _u = V3(), _w = V3(), _m = new THREE.Matrix4();

  /** A quarter turn (0 to 3) for what lies flat: its upper edge is the one farthest from whoever stands there. On walls up is up. */
  function facing(s) {
    const e = s.m.elements; if (Math.abs(e[5]) < 0.7) return 0; _a.setFromMatrixPosition(s.m).sub(me.p); _a.y = 0; if (_a.lengthSq() < 0.09) _a.copy(me.fwd); const x = _a.x * e[0] + _a.z * e[2], z = _a.x * e[8] + _a.z * e[10];
    return Math.abs(z) >= Math.abs(x) ? z < 0 ? 0 : 2 : x > 0 ? 1 : 3;
  }
  function there(T) { const I = T.ref; if (I.bye) return false; if (T.type === 'pane') return wins.panes.includes(I); if (T.type === 'room') return I.gone < 0.5 && room.surfaces.includes(I); const all = kit.mods.instruments; return !!all && (!all.list || all.list.includes(I)); }
  /** Where the thing is NOW. false: it is gone. The matrices are alive, so this follows whatever carries it. */
  function live(T, slow) {
    const I = T.ref; if (!there(T)) return false;
    if (T.type === 'ins') {
      const all = kit.mods.instruments; if (slow) { const l = all.targets && all.targets(); if (l) for (const q of l) if ((q.ref || q) === I) { size(T, q, I); break; } }
      if (I.m) { const e = I.m.elements; T.c.copy(T.off).applyMatrix4(I.m); T.n.setFromMatrixColumn(I.m, 1).normalize(); T.up.set(-e[8], -e[9], -e[10]).normalize(); } return T.hw > 0;
    }
    if (T.type === 'pane') {      // it glides to its place: we go to where it will be
      const e = I.s.m; _a.setFromMatrixColumn(e, 0); _b.setFromMatrixColumn(e, 2); T.s = I.s; T.n.setFromMatrixColumn(e, 1).normalize(); T.up.copy(_a).multiplyScalar(I.uz).addScaledVector(_b, -I.ux).normalize(); T.hw = I.W || I.hw; T.hh = I.H || I.hh; T.c.set(I.X ?? I.x, 0.01, I.Z ?? I.z).applyMatrix4(e); return true;
    }
    const e = I.m.elements, k = T.turn, a = k & 1; T.n.setFromMatrixColumn(I.m, 1).normalize(); if (a) T.up.set(e[0], e[1], e[2]); else T.up.set(-e[8], -e[9], -e[10]); if (k > 1) T.up.negate(); T.up.normalize();
    T.hw = a ? I.hz : I.hx; T.hh = a ? I.hx : I.hz; T.c.setFromMatrixPosition(I.m); return true;
  }
  /** Size and middle as the instrument itself gives them (its jewels stand over the edge of the plate), kept in its own frame so that they travel with it. */
  function size(T, q, I) {
    T.hw = q.hw || I.hw || 0; T.hh = q.hh || q.hd || I.hd || 0; if (q.c && I.m) { T.off.copy(q.c).applyMatrix4(_m.copy(I.m).invert()); if (!(T.off.lengthSq() < 0.25)) T.off.set(0, 0, 0); } else { T.off.set(0, 0, 0); if (q.c) T.c.copy(q.c); }
    if (!I.m) { if (q.n) T.n.copy(q.n); if (q.up) T.up.copy(q.up); }
  }
  function add(type, kind, ref) { if (count >= pool.length || !KIND[kind]) return null; const T = pool[count]; T.type = type; T.kind = kind; T.ref = ref; T.s = null; T.word = KIND[kind][0]; return T; }
  const nearer = (a, b) => a.far - b.far;
  /** Instruments first, whoever hung them; then windows and pictures; then the room itself. Each kind nearest first. */
  function targets() {
    count = list.length = 0; const parts = [0, 0, 0], all = kit.mods.instruments, given = all && (all.targets ? all.targets() : all.list);
    const keep_ = (T) => { if (live(T) && T.hw > 0.02 && T.hh > 0.02) { T.far = T.c.distanceTo(me.p); list.push(T); count++; } };
    if (given) for (const q of given) { const I = q.ref || q, T = add('ins', q.kind || I.kind, I); if (T) { size(T, q, I); keep_(T); } } parts[0] = list.length;
    for (const p of wins.panes) if (!p.bye) { const T = add('pane', p.pic ? 'picture' : 'window', p); if (T) keep_(T); } parts[1] = list.length;
    for (const s of room.surfaces) if (s.gone < 0.5 && s.area > 0.3 && SURFACE[s.kind]) { const T = add('room', SURFACE[s.kind], s); if (T) { T.s = s; T.turn = facing(s); keep_(T); } }
    const a = list.slice(0, parts[0]).sort(nearer), b = list.slice(parts[0], parts[1]).sort(nearer), c = list.slice(parts[1]).sort(nearer); list.length = 0; list.push(...a, ...b, ...c); return list;
  }

  // ═════════════════════════════════════════════════════════════ 💋 the view ═══
  let on = false, a = 1, flight = FLIGHT, base = 0, mine = 0, slow = 0, cost = 0, rolled = false, cropped = false, depth = 9, scale = 1, still = 1, turns = 0;
  const home = { p: V3(0, 1.6, 0), q: new THREE.Quaternion(), look: V3(0, 0, -1), fov: 68 }, from = { p: V3(), q: new THREE.Quaternion(), tan: 1 }, now_ = { p: V3(), q: new THREE.Quaternion(), tan: 1 }, want = { p: V3(), q: new THREE.Quaternion(), tan: 1 }, sol = { p: V3(), q: new THREE.Quaternion(), tan: 1 };
  const put = (o, i) => { o.p.copy(i.p); o.q.copy(i.q); o.tan = i.tan; }, pan = { x: 0, y: 0, vx: 0, vy: 0 }, arrow = { l: 0, r: 0, u: 0, d: 0 }, fingers = new Set(), tanOf = (fov) => Math.tan(fov * Math.PI / 360);
  // what is left of the window: { x0, y0, x1, y1 } in pixels of the canvas
  const area = { x0: 0, y0: 0, x1: 1, y1: 1 }, best = { x0: 0, y0: 0, x1: 1, y1: 1, k: 0 }, walls = Array.from({ length: 6 }, () => ({ x0: 0, y0: 0, x1: 0, y1: 0 })); let nWalls = 0;

  /** Every bar and column that lies on the canvas takes a strip away, from the side where it costs the picture least. Asked four times a second, never in every frame: reading the layout is slow. */
  function measure() {
    const W = canvas.clientWidth || innerWidth, H = canvas.clientHeight || innerHeight; nWalls = 0;
    for (const id of BLOCKS) { const e = id[0] === '.' ? document.querySelector(id) : $(id); if (!e || e.hidden || nWalls > 5) continue; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.bottom < 4 || r.top > H - 4 || r.left > W - 4 || r.right < 4) continue; const o = walls[nWalls++]; o.x0 = r.left - 8; o.y0 = r.top - 8; o.x1 = r.right + 8; o.y1 = r.bottom + 8; }
    // the beads of a window hang under its frame and always are as large as a finger: room for them, where there is any
    const row = target.type === 'pane' && H > 460 && !(target.ref.hh > 0.5) ? 66 : 0;
    best.k = 0; cut(0, 8, 8, W - 8, H - 8, row, H); if (best.k <= 0) { best.x0 = best.y0 = 8; best.x1 = W - 8; best.y1 = H - 64; } area.x0 = best.x0; area.x1 = best.x1; area.y0 = best.y0; area.y1 = best.y1 - row;
  }
  const BLOCKS = ['.gs-bar', 'snapbar', 'band', 'sheet', 'pics', '.dev', 'lid', 'tray'];
  // a little smaller in the middle of a wide place is better than a little larger, squeezed against an edge
  function cut(i, x0, y0, x1, y1, row, H) {
    if (x1 - x0 < 60 || y1 - y0 < 60) return; if (i >= nWalls) { const w = x1 - x0, h = y1 - y0 - row, k = Math.max(fit(w, h, false), rolls(w, h) ? fit(w, h, true) : 0) * (0.7 + 0.3 * (w * h) / (canvas.clientWidth * H || 1)); if (k > best.k * 1.001) { best.k = k; best.x0 = x0; best.y0 = y0; best.x1 = x1; best.y1 = y1; } return; }
    const o = walls[i]; if (o.x0 >= x1 || o.x1 <= x0 || o.y0 >= y1 || o.y1 <= y0) { cut(i + 1, x0, y0, x1, y1, row, H); return; }
    cut(i + 1, x0, y0, o.x0, y1, row, H); cut(i + 1, o.x1, y0, x1, y1, row, H); cut(i + 1, x0, y0, x1, o.y0, row, H); cut(i + 1, x0, o.y1, x1, y1, row, H);
  }
  const fit = (w, h, roll) => Math.min(w / (roll ? target.hh : target.hw), h / (roll ? target.hw : target.hh)) / 2;
  /** A long instrument on a phone that is held upright: the picture lies down, and the phone follows it. A monitor cannot follow, so with a mouse it stays as it is. */
  const coarse = matchMedia('(pointer: coarse)'), rolls = (w, h) => target.type === 'ins' && h > w && coarse.matches && fit(w, h, false) < 0.55 * fit(w, h, true);

  /** The camera that sees the target square and as large as the free place allows. An instrument gets a little less: the wet rim of its plate swells out over its size. */
  function solve(asp) {
    const H = canvas.clientHeight || innerHeight, W = H * asp, fw = area.x1 - area.x0, fh = area.y1 - area.y0; rolled = rolls(fw, fh); const full = target.type === 'ins' ? 0.92 : FILL; let s = full * fit(fw, fh, rolled), tan = tanOf(base), d = H / 2 / (tan * s);
    // an instrument is made of drops that stand up. From a hand's breadth away they would lean apart like trees round a photographer, so we step back and look through a longer lens
    const least = target.type === 'ins' ? 2.3 * Math.max(target.hw, target.hh) : 0.45, most = Math.max(0.3, depth - 0.14); if (d < least) { d = Math.min(least, Math.max(d, most)); tan = H / 2 / (s * d); }
    cropped = false; if (d > most) { d = most; const k = H / 2 / (s * d); tan = Math.max(tan, k < WIDEST * 1.08 ? k : WIDEST); if (k > tan * 1.004) { cropped = true; s = H / 2 / (tan * d); } }
    scale = s; const seeW = (rolled ? fh : fw) * full / s, seeH = (rolled ? fw : fh) * full / s, mx = Math.max(0, target.hw - seeW / 2), my = Math.max(0, target.hh - seeH / 2); pan.mx = cropped && mx > 0.02 ? mx : 0; pan.my = cropped && my > 0.02 ? my : 0; pan.x = clamp(pan.x, -pan.mx, pan.mx); pan.y = clamp(pan.y, -pan.my, pan.my);
    _r.crossVectors(target.up, target.n).normalize(); _u.crossVectors(target.n, _r); want.p.copy(target.c).addScaledVector(_r, pan.x).addScaledVector(_u, pan.y).addScaledVector(target.n, d); if (rolled) { _a.copy(_r).negate(); _r.copy(_u); _u.copy(_a); }
    const cx = ((area.x0 + area.x1) / 2 - W / 2) / s, cy = (H / 2 - (area.y0 + area.y1) / 2) / s; want.p.addScaledVector(_r, -cx).addScaledVector(_u, -cy); want.q.setFromRotationMatrix(_m.makeBasis(_r, _u, target.n)); want.tan = tan;
  }
  /** How far it is to whatever stands opposite: the eye never goes through a wall of the room. */
  function deep() { const h = room.hit(_b.copy(target.c).addScaledVector(target.n, 0.06), target.n, 7); depth = h && h.s ? h.d + 0.06 : 7; }

  /** Called by onScreen() each frame, after the page has set its own camera. That one is home, whatever happens here. */
  function view(camera, dt) {
    const t0 = performance.now(); home.p.copy(camera.position); home.q.copy(camera.quaternion); home.look.set(0, 0, -1).applyQuaternion(home.q); if (camera.fov !== mine) base = camera.fov; home.fov = base; if (!on && a >= 1) return;
    if (on) {
      if ((slow -= dt) <= 0) { slow = 0.25; if (!(fingers.size ? there(target) : live(target, true))) { free(true); } else { deep(); measure(); } }
      // while a finger or the mouse is down, the view holds still: whoever drags a thing by its jewel would else chase it for ever
      if (on) { if (!fingers.size && !live(target)) free(true); if (on) { slide(dt); solve(camera.aspect); const k = 1 - Math.exp(-dt / 0.055); if (still) { put(sol, want); still = 0; } else { sol.p.lerp(want.p, k); sol.q.slerp(want.q, k); sol.tan += (want.tan - sol.tan) * k; } } }
    }
    if (!on) { sol.p.copy(home.p); sol.q.copy(home.q); sol.tan = tanOf(base); }
    a = Math.min(1, a + dt / flight); if (kit.calm()) { const far = a < 0.5; put(now_, far ? from : sol); veil(1 - Math.abs(2 * a - 1)); } else { const e = a * a * a * (a * (a * 6 - 15) + 10); now_.p.lerpVectors(from.p, sol.p, e); now_.q.slerpQuaternions(from.q, sol.q, e); now_.tan = from.tan * Math.pow(sol.tan / from.tan, e); veil(0); }
    camera.position.copy(now_.p); camera.quaternion.copy(now_.q); lens(camera, !on && a >= 1 ? base : Math.atan(now_.tan) * 360 / Math.PI); if (on && a >= 1) more(); cost += (performance.now() - t0 - cost) * 0.05;
  }
  function lens(camera, fov) { if (Math.abs(camera.fov - fov) > 1e-4) { camera.fov = fov; camera.updateProjectionMatrix(); } mine = camera.fov; }
  // calm: no flight. The picture goes down into the dark, once and softly, and comes up again at the other place
  let dim = 0; function veil(k) { k = Math.round(k * 50) / 50; if (k === dim) return; dim = k; canvas.style.opacity = k ? String(1 - k) : ''; }
  /** Where the room was too shallow for all of it, arrows, the wheel or the four small doors at the edges slide along. */
  function slide(dt) { const go = kit.calm() ? 0.6 : 1.3, k = 1 - Math.exp(-dt / 0.09); pan.vx += ((arrow.r - arrow.l) * go - pan.vx) * k; pan.vy += ((arrow.u - arrow.d) * go - pan.vy) * k; pan.x += pan.vx * dt; pan.y += pan.vy * dt; }

  /** The one flight there is: from wherever the eye is now. */
  function fly() { put(from, now_); if (a >= 1 && !on) { from.p.copy(home.p); from.q.copy(home.q); from.tan = tanOf(base || home.fov); } a = 0; flight = kit.calm() ? FADE : FLIGHT; }
  let freed = false;      // was it said how one gets out again?
  function to(T, quiet, lead = '') {
    if (kit.presenting() || kit.preview || kit.wall || !T) return false; if (!T.type || !pool.includes(T)) { const ref = T.ref || T; T = targets().find((q) => q.ref === ref || typeof ref === 'string' && (q.ref.id === ref || q.kind === ref)); if (!T) return false; }
    const was = on; if (kit.calm() && was && a < 1) return false; fly();      // calm: one dark after the other, never a flicker
    on = true; target.type = T.type; target.kind = T.kind; target.ref = T.ref; target.s = T.s; target.word = T.word; target.c.copy(T.c); target.n.copy(T.n); target.up.copy(T.up); target.hw = T.hw; target.hh = T.hh; target.off.copy(T.off); target.turn = T.turn;
    pan.x = pan.y = pan.vx = pan.vy = 0; hush_(); fingers.clear(); still = 1; slow = 0.25; root.classList.add('snapped'); fill(); if (bar) bar.hidden = false; name(); deep(); measure();
    guard = 0; const touch = coarse.matches; if (target.type === 'ins') {
      const fw = area.x1 - area.x0, fh = area.y1 - area.y0, turn = rolls(fw, fh) && !turns, how = touch ? '' : KIND[target.kind][3] || ''; if (turn) turns = 1; if (quiet) { if (turn) say('Turn the phone sideways', 6); else hintOff(); }
      else if (lead) { say([target.kind === 'nest' || !how ? lead : `${lead}. ${how}`, turn ? 'Turn the phone sideways' : '', freed ? '' : 'Free view shows the room again'].filter(Boolean).join('. '), 9); freed = true; } else if (turn) say('Turn the phone sideways', 6); else if (!touch) say(`Snapped: ${target.word}. ${how}`.trim(), 6); else hintOff();
    } else if (target.type === 'room' && !quiet && !was) say(list.some((q) => q.type === 'ins') ? `Drag on the ${target.word.toLowerCase()}` : `Drag on the ${target.word.toLowerCase()}. Music brings something to play`, 7); else hintOff();
    kit.changed(); return true;
  }
  /** What is nearest to the middle of the view, and an instrument before everything else: people come here to play. */
  function toggle() {
    if (kit.presenting() || kit.preview || kit.wall) return false; if (on) { free(); return false; }
    const l = targets(); if (!l.length) { say('Nothing to snap to yet', 5); return false; } const eye = home.p, first = l[0].type; let T = null, most = -9; if (first === 'room') { const h = room.hit(eye, home.look, 12); if (h && h.s) for (const q of l) if (q.ref === h.s) T = q; }
    if (!T) for (const q of l) { if (q.type !== first) continue; const k = _w.copy(q.c).sub(eye).normalize().dot(home.look); if (k > most) { most = k; T = q; } } return to(T);
  }
  function next(d = 1) { if (!on) return toggle(); const l = targets(), i = l.findIndex((q) => q.ref === target.ref); return l.length ? to(l[(i + (d < 0 ? -1 : 1) + l.length) % l.length]) : false; }
  function free(lost) { if (!on) return; fly(); on = false; close(); if (lost === true) { guard = performance.now(); say('It was sent away', 5); } kit.changed(); }
  function close() { hush_(); fingers.clear(); root.classList.remove('snapped'); if (bar) { if (bar.contains(document.activeElement)) canvas.focus({ preventScroll: true }); bar.hidden = true; } if (doors) doors.hidden = true; hintOff(); }
  /** Into the headset: no flight, everything as it was. */
  function cut_() { on = false; a = 1; veil(0); close(); if (base && kit.camera.fov !== base) { kit.camera.fov = base; kit.camera.updateProjectionMatrix(); } mine = 0; kit.changed(); }
  kit.renderer.xr.addEventListener('sessionstart', cut_);

  // ═════════════════════════════════════════════════════════════ 🔥 pointer and letters ═══
  const found = { s: null, x: 0, z: 0, d: 0, p: V3() };
  /** The pointer stays with what is snapped: the crossing with its plane, held to its edge. An instrument reads its fingers itself, and nothing behind it hears them. */
  function keep(hit, nx, ny) {
    if (!on) return hit; const s = target.type === 'pane' ? target.ref.s : target.type === 'room' ? target.ref : null; if (!s) return null;
    const cam = kit.camera; _w.set(nx * cam.aspect, ny, -1 / tanOf(cam.fov)).normalize().applyQuaternion(cam.quaternion); _a.copy(cam.position).applyMatrix4(s.inv); _b.copy(_w).transformDirection(s.inv); if (_b.y > -1e-3) return null; const d = -_a.y / _b.y; if (!(d > 0)) return null; let x = _a.x + _b.x * d, z = _a.z + _b.z * d;
    x = clamp(x, -s.hx, s.hx); z = clamp(z, -s.hz, s.hz); const o = s.poly; if (o && o.length > 5 && !holds(o, x, z)) { rim(o, x, z); x = _c.x; z = _c.z; } found.s = s; found.x = x; found.z = z; found.d = d; found.p.set(x, 0, z).applyMatrix4(s.m); return found;
  }
  function holds(o, x, z) { let c = false; for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) if (o[i + 1] > z !== o[j + 1] > z && x < (o[j] - o[i]) * (z - o[i + 1]) / (o[j + 1] - o[i + 1]) + o[i]) c = !c; return c; }
  function rim(o, x, z) { let near = 1e9; for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) { const ex = o[i] - o[j], ez = o[i + 1] - o[j + 1], k = clamp(((x - o[j]) * ex + (z - o[j + 1]) * ez) / (ex * ex + ez * ez || 1)), px = o[j] + ex * k, pz = o[j + 1] + ez * k, d = (px - x) ** 2 + (pz - z) ** 2; if (d < near) { near = d; _c.set(px, 0, pz); } } }

  // ---- ⌨️ the thing was taken away under somebody's fingers ---- for the page the same letters are dances, modes and a Stop for everybody. So they go nowhere until all of them are up and a breath has passed. X, Escape and what is no letter pass at once
  let guard = 0; const downs = new Set(), LETTER = /^(Key|Digit|Bracket|Space$|Comma$|Period$|Slash$|Semicolon$|Quote$|Minus$|Equal$)/;
  addEventListener('keydown', (e) => { if (LETTER.test(e.code)) downs.add(e.code); }, true); addEventListener('keyup', (e) => { if (downs.delete(e.code) && guard) guard = performance.now(); }, true); addEventListener('blur', () => downs.clear());
  /** true: this letter was still meant for what is gone */
  function late(e) { if (!guard || on) return false; const now = performance.now(); let others = downs.size - (downs.has(e.code) ? 1 : 0); if (!others && now - guard > 1500) { guard = 0; return false; } if (!LETTER.test(e.code) || e.code === 'KeyX' || e.target && e.target.tagName === 'BUTTON' && e.code === 'Space') return false; guard = now; return true; }
  const ARROW = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' }, hush_ = () => { arrow.l = arrow.r = arrow.u = arrow.d = 0; };
  /** true: it was ours. X and Escape always pass on, they are silence for the whole room; Escape gives the view back besides. */
  function key(e, down) {
    const c = e.code; if (ARROW[c] && (!down || !on)) arrow[ARROW[c]] = 0; if (!down || kit.presenting() || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '')) return false;
    if (c === 'Backslash') { guard = 0; e.preventDefault(); toggle(); return true; } if (!on) return late(e);
    if (c === 'Escape') { free(); return false; } if (c === 'Digit9' || c === 'Digit0') { e.preventDefault(); next(c === 'Digit9' ? -1 : 1); return true; }
    if (ARROW[c]) { if (e.shiftKey) { free(); return false; } if (target.kind === 'thorns') return false; e.preventDefault(); arrow[ARROW[c]] = 1; return true; }
    if (c === 'KeyY' && target.kind !== 'keys' && kit.net()) free(); return false;      // on a hub Y looks from somewhere else
  }
  addEventListener('keyup', (e) => { if (ARROW[e.code]) arrow[ARROW[e.code]] = 0; }); addEventListener('blur', () => { hush_(); fingers.clear(); });
  canvas.addEventListener('pointerdown', (e) => { if (on) fingers.add(e.pointerId); }, true); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(k, (e) => { fingers.delete(e.pointerId); }, true);
  canvas.addEventListener('wheel', (e) => { if (!on || !cropped) return; const k = (e.deltaMode ? 33 : 1) / Math.max(40, scale); pan.x += (e.shiftKey ? e.deltaY : e.deltaX) * k; if (!e.shiftKey) { if (pan.my) pan.y -= e.deltaY * k; else pan.x += e.deltaY * k; } }, { passive: true });
  addEventListener('resize', () => { slow = 0; });

  // ═════════════════════════════════════════════════════════════ 💦 the bar ═══
  let bar = null, doors = null, hint = null, hintT = 0; const part = {};
  const CSS = `
:where(#snapbar) { position: fixed; z-index: 5; left: 50%; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); width: max-content; height: 48px; max-width: calc(100vw - 12px); }
html.snapped :is(#dock, #chest, #deck) { display: none !important; } html.snapped #intro { opacity: 0; visibility: hidden; pointer-events: none; }
#snapbar { --hue: #e879f9; display: flex; align-items: center; gap: 4px; padding: 0 4px; border-radius: 24px; color: #F6E9FF; font: 400 12px/1 var(--label, monospace); text-transform: uppercase; letter-spacing: .03em; border: 1.5px solid transparent;
  background: radial-gradient(120% 190% at 50% -90%, color-mix(in srgb, var(--hue) 46%, transparent), transparent 62%) padding-box, linear-gradient(#1a0a33, #0a0416) padding-box, linear-gradient(95deg, #12D4FF, #7A3BFF 28%, #FF12A8 62%, #FF7A52) border-box; box-shadow: 0 0 26px color-mix(in srgb, var(--hue) 34%, transparent), 0 8px 26px rgba(6, 0, 16, .7), inset 0 1px 0 rgba(255, 220, 255, .3); transition: box-shadow .4s; }
#snapbar button { all: unset; flex: none; box-sizing: border-box; min-width: 40px; height: 40px; display: inline-flex; align-items: center; justify-content: center; gap: 7px; border-radius: 20px; cursor: pointer; white-space: nowrap; -webkit-tap-highlight-color: transparent; transition: background .16s, box-shadow .16s, transform .12s; }
#snapbar button:active { transform: scale(.94); } #snapbar button:focus-visible, #snapmore button:focus-visible { outline: 3px solid #12D4FF; outline-offset: 1px; }
#snapbar svg, #snapmore svg { width: 20px; height: 20px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
#snapbar .go { color: #fff; background: radial-gradient(circle at 34% 24%, rgba(255, 255, 255, .5), transparent 34%), radial-gradient(circle at 50% 60%, color-mix(in srgb, var(--hue) 62%, #2a0a4a), #22083f); box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--hue) 70%, transparent); } #snapbar .go:hover { box-shadow: inset 0 0 0 1.5px #fff, 0 0 16px var(--hue); }
#snapbar .who { display: flex; align-items: center; justify-content: center; gap: 8px; min-width: 128px; padding: 0 6px; font-size: 15px; color: #fff; text-shadow: 0 0 14px var(--hue); } #snapbar .who svg { color: var(--hue); filter: drop-shadow(0 0 6px var(--hue)); width: 23px; height: 23px; } #snapbar .who small { font-size: 10px; letter-spacing: 0; color: #E3C4FF; text-shadow: none; }
#snapbar .stop { padding: 0 14px 0 11px; color: #fff; background: radial-gradient(circle at 24% 18%, rgba(255, 255, 255, .42), transparent 30%), linear-gradient(150deg, #FF3D6E, #B00042); box-shadow: inset 0 0 0 1px rgba(255, 190, 210, .5); margin-left: 4px; } #snapbar .stop:hover { box-shadow: inset 0 0 0 1.5px #fff, 0 0 18px #FF3D6E; }
#snapbar .free { padding: 0 14px 0 11px; color: #EFDBFF; background: rgba(138, 43, 255, .34); box-shadow: inset 0 0 0 1px rgba(190, 140, 255, .6); } #snapbar .gone { color: #D9B8FF; } #snapbar .gone[hidden] { display: none; } #snapbar .gone:hover { box-shadow: inset 0 0 0 1.5px #B04BFF; } #snapbar .gone.sure { color: #fff; background: #7A1FE0; box-shadow: inset 0 0 0 1.5px #fff, 0 0 16px #B04BFF; } #snapbar .free:hover { background: rgba(138, 43, 255, .62); box-shadow: inset 0 0 0 1.5px #fff; }
#snaphint { position: absolute; left: 50%; bottom: calc(100% + 10px); transform: translateX(-50%); margin: 0; width: max-content; max-width: min(92vw, 520px); padding: 9px 18px; border-radius: 20px; background: rgba(14, 7, 34, .93); border: 1px solid rgba(255, 150, 240, .45); color: #FFE6FA; font: 600 14px/1.3 var(--body, sans-serif); letter-spacing: 0; text-transform: none; text-align: center; text-wrap: balance; pointer-events: none; opacity: 0; transition: opacity .35s; } #snaphint.lit { opacity: 1; }
@media (min-width: 800px) { #snaphint { position: static; transform: none; width: auto; max-width: 0; max-height: 40px; overflow: hidden; margin: 0 0 0 -4px; padding: 0 1px; border: 0; border-radius: 0; background: none; text-align: left; font-size: 13px; order: 1; transition: opacity .3s, max-width .4s, margin .4s; } #snaphint.lit { max-width: clamp(300px, calc(100vw - 560px), 460px); margin: 0 4px 0 8px; } #snapbar .stop, #snapbar .free, #snapbar .gone { order: 2; } }      /* where there is width, the words stand in the bar itself and cover nothing */
#snapmore { position: fixed; inset: 0; z-index: 4; pointer-events: none; color: #fff; } #snapmore button { all: unset; box-sizing: border-box; position: absolute; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; pointer-events: auto; touch-action: none; -webkit-tap-highlight-color: transparent; background: radial-gradient(circle at 34% 24%, rgba(255, 255, 255, .4), transparent 34%), rgba(34, 8, 63, .86); box-shadow: inset 0 0 0 1.5px rgba(18, 212, 255, .75), 0 0 18px rgba(18, 212, 255, .4); transition: opacity .2s; } #snapmore button[data-off] { opacity: 0; pointer-events: none; }
@media (max-width: 620px) and (min-height: 461px) { :where(#snapbar) { left: 6px; right: 6px; width: auto; bottom: calc(6px + env(safe-area-inset-bottom, 0px)); transform: none; } #snapbar { gap: 3px; padding: 0 3px; font-size: 11px; letter-spacing: 0; } #snapbar .who { flex: 1 1 auto; min-width: 0; gap: 6px; padding: 0; font-size: 13px; } #snapbar .stop, #snapbar .free { padding: 0 11px 0 8px; gap: 5px; } #snapbar .free svg, #snapbar.mine .who :is(svg, small) { display: none; } #snapbar .free { padding: 0 11px; } #snapbar .gone { min-width: 40px; } }
@media (max-height: 460px) { :where(#snapbar) { bottom: calc(4px + env(safe-area-inset-bottom, 0px)); height: 44px; } #snaphint { bottom: calc(100% + 5px); font-size: 13px; } }
@media (prefers-reduced-motion: reduce) { #snapbar, #snapbar button, #snapbar #snaphint { transition: none; } }`;
  const sign = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  function fill() {
    if (bar) return; if (!$('snapcss')) { const st = document.createElement('style'); st.id = 'snapcss'; st.textContent = CSS; document.head.append(st); }
    bar = $('snapbar'); if (!bar) { bar = document.createElement('div'); bar.id = 'snapbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Snap'); document.body.append(bar); }
    const b = (cls, label, inner, keys, go) => { const e = document.createElement('button'); e.type = 'button'; e.className = cls; e.setAttribute('aria-label', label); e.title = label; if (keys) e.setAttribute('aria-keyshortcuts', keys); e.innerHTML = inner; e.addEventListener('click', (ev) => { go(); if (ev.detail) canvas.focus({ preventScroll: true }); }); return e; };      // after a mouse or a finger the letters belong to the instrument again
    part.who = document.createElement('div'); part.who.className = 'who'; part.who.setAttribute('aria-live', 'polite'); part.back = b('go', 'Previous', sign('M14.500 5.500L8 12l6.500 6.500'), '9', () => next(-1)); part.fwd = b('go', 'Next', sign('M9.500 5.500L16 12l-6.500 6.500'), '0', () => next(1));
    hint = document.createElement('p'); hint.id = 'snaphint'; hint.setAttribute('role', 'status'); bar.replaceChildren(part.back, part.who, part.fwd, b('stop', 'Stop all sound', sign('M7 7h10v10H7z') + '<span>Stop</span>', 'X', stop), b('free', 'Free view', sign('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5') + '<span>Free view</span>', '\\', () => free()), part.gone = b('gone', 'Send away', sign('M7 4h10l4 5.500L12 20 3 9.500zM3 9.500h18M9 13.500l3-4 3 4'), '', sendAway), hint);
    doors = document.createElement('div'); doors.id = 'snapmore'; doors.hidden = true; for (const [k, label, d] of [['l', 'Look left', 'M14.500 5.500L8 12l6.500 6.500'], ['r', 'Look right', 'M9.500 5.500L16 12l-6.500 6.500'], ['u', 'Look up', 'M5.500 14.500L12 8l6.500 6.500'], ['d', 'Look down', 'M5.500 9.500L12 16l6.500-6.500']]) { const e = document.createElement('button'); e.type = 'button'; e.setAttribute('aria-label', label); e.innerHTML = sign(d); e.addEventListener('pointerdown', (ev) => { arrow[k] = 1; try { e.setPointerCapture(ev.pointerId); } catch { /* gone already */ } }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(n, () => { arrow[k] = 0; }); e.addEventListener('click', (ev) => { if (!ev.detail) { pan.x += (k === 'r') * 0.4 - (k === 'l') * 0.4; pan.y += (k === 'u') * 0.4 - (k === 'd') * 0.4; } }); part[k] = e; doors.append(e); } document.body.append(doors);
  }
  /** The violet jewel does the same, but one has to know it. Asked twice: a melody pulled into a Nest is gone with it. */
  let sure = 0; function sendAway() { const A = kit.mods.instruments; if (!on || target.type !== 'ins' || !A || !A.remove) return; const was = performance.now() - sure < 4000; sure = was ? 0 : performance.now(); part.gone.classList.toggle('sure', !was); if (!was) { say('Press it again to send this one away', 4); setTimeout(() => part.gone.classList.remove('sure'), 4000); return; } const I = target.ref; free(); A.remove(I); say('Sent away. Music brings another one', 4); }
  function name() { const A = kit.mods.instruments; part.gone.hidden = !(target.type === 'ins' && A && A.yours && A.yours(target.ref)); bar.classList.toggle('mine', !part.gone.hidden); sure = 0; part.gone.classList.remove('sure'); const k = KIND[target.kind], l = targets(), i = l.findIndex((q) => q.ref === target.ref); bar.style.setProperty('--hue', k[1]); part.who.innerHTML = `${sign(k[2])}<b>${k[0]}</b>${l.length > 1 ? `<small>${i + 1}/${l.length}</small>` : ''}`; part.back.disabled = part.fwd.disabled = l.length < 2; }
  /** The page's own Stop, by its own key: pulse, instruments, spells, and everybody on the hub. */
  function stop() { canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX', key: 'x', bubbles: true })); canvas.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyX', key: 'x', bubbles: true })); const m = kit.mods; if (m.voice.on && !m.voice.hushed) { m.voice.silence(); if (m.instruments && m.instruments.hush) m.instruments.hush(); } }
  // while something is snapped the page's own line of words is out of sight, so they stand over the bar instead
  let echo = false; function said(words, sec = 5) { if (echo || !on || !hint) return; hint.textContent = words; hint.classList.add('lit'); clearTimeout(hintT); hintT = setTimeout(hintOff, sec * 1000); } function hintOff() { clearTimeout(hintT); if (hint) hint.classList.remove('lit'); } function say(words, sec) { said(words, sec); echo = true; try { kit.say(words, sec); } finally { echo = false; } }
  const show = (e, yes, x, y) => { const off = e.hasAttribute('data-off'); if (yes === off) e.toggleAttribute('data-off', !yes); if (yes && (e.px !== x || e.py !== y)) { e.px = x; e.py = y; e.style.left = x + 'px'; e.style.top = y + 'px'; } };
  function more() { if (!doors || doors.hidden === cropped) { if (doors) doors.hidden = !cropped; } if (!cropped || !doors) return; const x = Math.round((area.x0 + area.x1) / 2 - 22), y = Math.round((area.y0 + area.y1) / 2 - 22); show(part.l, pan.x > 0.01 - pan.mx, area.x0, y); show(part.r, pan.x < pan.mx - 0.01, area.x1 - 44, y); show(part.u, pan.y < pan.my - 0.01, x, area.y0); show(part.d, pan.y > 0.01 - pan.my, x, area.y1 - 44); }

  // ═════════════════════════════════════════════════════════════ ⚧️ the menu, the bench ═══
  const page = { id: 'snap', word: 'Snap', hue: ROSE, rev: 0, rows: [{ t: 'bead', id: 'snap', word: 'Snap', hue: ROSE, svg: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8.500 9.500h7v5h-7z', does: 'Face one thing, full screen', lit: () => on, press: () => toggle(), off: () => kit.presenting() }] };
  const bench = {
    targets: () => targets().map((q) => ({ kind: q.kind, word: q.word, far: +q.far.toFixed(2), hw: +q.hw.toFixed(3), hh: +q.hh.toFixed(3), ref: q.ref })),
    /** The four corners of the target as they are on the canvas, in pixels. */
    rect() { const cam = kit.camera, W = canvas.clientWidth, H = canvas.clientHeight, o = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; cam.updateMatrixWorld(); _r.crossVectors(target.up, target.n).normalize(); for (let i = 0; i < 4; i++) { _w.copy(target.c).addScaledVector(_r, (i & 1 ? 1 : -1) * target.hw).addScaledVector(target.up, (i & 2 ? 1 : -1) * target.hh).project(cam); const x = (_w.x + 1) / 2 * W, y = (1 - _w.y) / 2 * H; o.x0 = Math.min(o.x0, x); o.x1 = Math.max(o.x1, x); o.y0 = Math.min(o.y0, y); o.y1 = Math.max(o.y1, y); } return o; },
    free: () => ({ ...area }), state: () => ({ on, a, cropped, rolled, depth, scale, fov: kit.camera.fov, base, pan: [pan.x, pan.y], fingers: fingers.size }),
  };
  return { get on() { return on; }, get target() { return on ? target : null; }, home, toggle, to, next, free: () => free(), view, keep, key, said, step() {}, menu: () => page, warm() {}, bench, get cost() { return cost; } };
}
