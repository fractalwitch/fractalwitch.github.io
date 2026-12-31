/** 🖼️ The shelf: every picture there is, in one list. One's own that are kept in this browser, and what the others have hung, sprayed or shared in this room.
 *
 *    makeShelf(kit) -> { group, list, rev, use, add, can, after, step, close, end, free, looking, bench, cost }
 *
 *  list()          [{ id, kind: 'still' | 'gif' | 'movie' | 'tab', own, name, thumb: canvas or null, w, h, moving, hung }], newest first. The same objects again until `rev` goes up
 *  use(id, what)   'hang'   the next touch puts it on a wall. In a headset a ray and a pinch or the trigger do it too, and the picture is seen where it would hang
 *                  'spray'  it goes into the can
 *                  'look'   it floats before the eyes, large. A ray that meets it takes it along (pinch or trigger), both hands pull it larger, its beads leaf on, hang it and put it away
 *                  'scope'  it becomes the glass in a kaleidoscope (`feed` of js/scopes.js, which is fetched for it)
 *  add()           says how more pictures get in here
 *
 *  Nothing is sent from here. A kept picture leaves this device when it is hung or sprayed, as ever: looking at it tells nobody.
 *  What the others brought lies at the hub under its fingerprint. The page gets it (`things.picture`, `/clip/`), here it only becomes something one can choose: its object learns `film`, which brings what moves,
 *  and `clip`, by which the others know it. A shared tab is the one line that runs already: painting with it opens no second one.
 *
 *  Cost: nothing while nobody asks for the list. Asked, three looks a second at what hangs, and one small picture a tenth of a second (100 KB each, given back when what it shows is gone). Floating: one plane, two textures at the most. 🌀 */
export function makeShelf(kit) {
  const { THREE, wins, room, hands, clamp, ss, ease, jointAt, buzz, house, light } = kit, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), THUMB = 160, FILM = { anim: 'gif', movie: 'movie', cast: 'tab' };
  const group = new THREE.Group(); group.name = 'shelf'; group.visible = false;
  let T = 0, play = null, cost = 0, dead = false;

  // ═══════════════════════════════════════════════════════════════ 📚 what there is ═══
  const items = new Map(), alias = new Map(); let shown = [], views = [], sign = '', rev = 1, askedAt = -1e9, lookedAt = -1e9, thumbAt = 0, busy = false;      // items: id -> what is told outside, and beside it what it is told from
  const ms = () => performance.now(), born = (o) => { const q = parseInt(String(o.id).split('-')[0], 36); return q > 1.5e12 && q < 4e12 ? q : 0; };      // the name of a kept picture begins with the moment it came
  function item(id, o, own, at) { let q = items.get(id); if (!q) items.set(id, q = { id, o, at, nr: items.size, seen: true, takes: 0, next: 0, view: { id, kind: 'still', own, name: '', thumb: null, w: 0, h: 0, moving: false, hung: false } }); q.o = o; q.seen = true; return q; }
  /** Somebody else's picture that moves: from now on it can be opened as such. `clip` and `landed` are the words the page uses for one's own film that lies at the hub */
  function reel(o, clip, pass) { if (o.film && o.clip === clip) return; o.clip = clip; o.landed = pass; o.noClip = false; o.film = () => kit.load('cinema').then((C) => (C ? C.open('/clip/' + clip) : null)); }
  function look() {
    lookedAt = ms(); const { pictures } = house, hub = house.hub(), up = new Set(), byHash = new Map(), byClip = new Map(); for (const q of items.values()) q.seen = false;
    for (const p of wins.panes) if (p.pic && !p.bye) up.add(p.pic);
    for (const o of pictures.tray) { if (o.kind === 'tube') continue; const q = item('own/' + o.id, o, true, born(o) || Date.now()), v = q.view; v.kind = FILM[o.kind] || 'still'; v.moving = !!o.kind; v.name = o.name || ''; v.hung = up.has(o); if (o.info && o.info.w) { v.w = o.info.w; v.h = o.info.h; } if (o.hash) byHash.set(o.hash, q); if (o.clip) byClip.set(o.clip, q); }
    // a tab that is shared from here, with a hub or without
    for (const p of wins.panes) if (p.pic && !p.bye && p.pic.kind === 'cast' && p.mover && !p.mover.over) { const o = p.pic, q = item('tab/' + o.id, o, true, Date.now()), v = q.view, m = p.mover; o.film = () => (m.dead || m.over ? null : m); o.put = (s, x, z) => carry(p, s, x, z); o.tab = p.key || ''; v.kind = 'tab'; v.moving = v.hung = true; v.name = 'A shared tab'; v.w = m.w; v.h = m.h; q.m = m; if (o.hash) byHash.set(o.hash, q); }
    if (hub) {
      const { things, link } = hub, said = (o, w) => { if (o && o.b === undefined && typeof w.val.b === 'string' && /^[a-z]{2,9}$/.test(w.val.b)) o.b = w.val.b; }, pass = things.clip && things.clip.pass, far = (id, hash, ext, key) => {
        const mine = byHash.get(hash); if (mine) { if (mine.id !== id && items.has(id)) alias.set(id, mine.id); /* only now is it known that this is one's own: whoever still has the old name in the hand gets the same picture */ mine.view.hung = mine.view.hung || !!key; if (key) mine.view.moving = mine.view.moving || !!ext; return; } const got = things.picture(hash), q = item(id, got && got.o || null, false, Date.now()), v = q.view, p = key ? things.hung.get(key) : null, m = p && !p.bye ? p.mover : null, o = q.o; q.c = got && got.canvas || null; byHash.set(hash, q); v.hung = !!key; if (o) { v.w = o.box[0]; v.h = o.box[1]; }
        if (o && ext.startsWith('clip/')) { reel(o, ext.slice(5), pass); byClip.set(o.clip, q); } if (o && ext.startsWith('cast/')) { o.tab = key; o.film = () => { const w = things.hung.get(key); return w && !w.bye && w.mover && !w.mover.over && !w.mover.dead ? w.mover : null; }; o.put = (s, x, z) => { const w = things.hung.get(key); if (w && !w.bye) carry(w, s, x, z); }; q.m = m; } else if (o && o.tab) { o.tab = ''; o.film = o.put = null; }
        v.kind = ext.startsWith('cast/') ? 'tab' : ext ? m && FILM[m.kind] || (v.kind === 'still' || v.kind === 'tab' ? 'gif' : v.kind) : 'still'; v.moving = !!ext && (v.kind !== 'tab' || !!m); v.name = o && o.by ? o.name : { still: 'A picture', gif: 'A GIF', movie: 'A movie', tab: 'A shared tab' }[v.kind] + ' from the room'; };
      for (const [key, w] of things.all) if (w.v && w.v.pic) { const e = things.ext(w.v); if (!e.startsWith('tube/')) far(e.startsWith('cast/') ? 'tab/' + key : 'room/' + w.v.pic, w.v.pic, e, key); }
      // and what only lies on the walls as paint. Of a film that hangs nowhere there is no still picture: its face comes with the paint
      for (const [key, w] of link.world) { const r = key.startsWith('spray/') && w.val && w.val.pic; if (!r || typeof r.id !== 'string') continue; if (r.k === 'pic' && /^[a-f0-9]{8,40}$/.test(r.id) && !byHash.has(r.id)) { far('room/' + r.id, r.id, '', ''); said((items.get('room/' + r.id) || {}).o, w); }
        if (r.k === 'clip' && /^[0-9a-f]{32}$/.test(r.id) && !byClip.has(r.id)) { const q = item('clip/' + r.id, (items.get('clip/' + r.id) || {}).o || { id: 'far-' + r.id, far: true, name: 'A picture', by: '', licence: '', link: '' }, false, Date.now()), v = q.view, S = kit.mods.spray, sh = S && S.bench ? S.bench.sheets.get('clip/' + r.id) : null, m = sh && sh.mover; reel(q.o, r.id, pass); said(q.o, w); byClip.set(r.id, q); q.c = m && !m.dead ? m.poster : null; if (m) { v.w = m.w; v.h = m.h; } v.kind = m && FILM[m.kind] || 'gif'; v.moving = true; v.hung = false; v.name = v.kind === 'movie' ? 'A movie from the room' : 'A GIF from the room'; } } }
    for (const [id, q] of items) if (!q.seen) { items.delete(id); bin(q); }
    const l = [...items.values()].sort((a, b) => b.at - a.at || a.nr - b.nr), now = l.map((q) => `${q.id}${q.view.kind}${+q.view.hung}${+q.view.moving}${q.takes}${q.view.w}`).join(); shown = l; if (now !== sign) { sign = now; rev++; views = l.map((q) => q.view); }
    if (F && !F.bye && !F.o.far && !l.some((q) => q.o === F.o)) close();      // it was forgotten while it floated: then it is not looked at any more either
  }
  const find = (id) => items.get(id) || items.get(alias.get(id));
  const bin = (q) => { if (q.view.thumb) { q.view.thumb.width = q.view.thumb.height = 0; q.view.thumb = null; } };
  /** own: made here out of bytes this page has, so it may be drawn on any other canvas */ const small = (img, w, h) => { const k = Math.min(1, THUMB / Math.max(w, h)), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.own = true; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); return c; };
  /** One small picture, the next that is missing. A tab is looked at twice: it often begins with nothing */
  function thumbs() {
    if (busy) return; for (const q of shown) {
      const v = q.view, now = ms(); if (now < q.next || q.takes && !(q.m && q.takes < 2)) continue; let c = null; try {
        if (q.m) { const e = q.m.v; if (!e || e.readyState < 2 || !e.videoWidth) { q.next = now + 500; continue; } c = small(e, e.videoWidth, e.videoHeight); q.next = now + 4000; }
        else if (q.c && q.c.width > 1) c = small(q.c, q.c.width, q.c.height);
        else if (q.o && q.o.blob) { busy = true; const k = v.w && v.h ? v.w >= v.h ? { resizeWidth: Math.min(THUMB, v.w) } : { resizeHeight: Math.min(THUMB, v.h) } : {}; createImageBitmap(q.o.blob, { ...k, resizeQuality: 'medium' }).then((b) => { if (!v.w) { v.w = b.width; v.h = b.height; } give(q, small(b, b.width, b.height)); b.close(); }, () => { q.takes = 9; }).then(() => { busy = false; }); return; }
        else { q.next = now + 700; continue; } } catch (e) { q.takes = 9; console.warn('[shelf]', e && e.message); continue; }
      give(q, c); return; } }
  function give(q, c) { if (dead || items.get(q.id) !== q) { c.width = c.height = 0; return; } const old = q.view.thumb; q.view.thumb = c; q.takes++; if (old) old.width = old.height = 0; rev++; }
  const asks = () => { askedAt = ms(); if (askedAt - lookedAt > 300) look(); };
  /** The next one behind this one, for beads that leaf on. null: there is no other */
  function after(o) { asks(); const l = shown.filter((q) => q.o), i = l.findIndex((q) => q.o === o || o && q.o.id === o.id); return l.length > 1 || l.length && i < 0 ? l[(i + 1) % l.length].o : null; }

  // ═══════════════════════════════════════════════════════════════ 💋 what is done with it ═══
  /** A shared tab hangs once: hanging it means carrying it there. */
  function carry(p, s, x, z) { const e = s.m.elements; wins.carry(p, s, x, z, V(e[0], e[1], e[2])); p.wake = 2; }
  let hanging = null;      // { o, c }: what waits for its wall, chosen here. The page has it as well, and a finger on the wall hangs it as ever
  function use(id, what) {
    asks(); const q = find(id), o = q && q.o; if (!o) { kit.say(q ? 'It is still on its way. Try again in a moment' : 'That picture is gone', 5); return false; }
    if (what === 'spray') { end_(); house.spray(o); return true; } if (what === 'look') { gaze(o); return true; }
    if (what === 'hang') { const c = house.hang(o); if (!c) return false; hanging = { o, c }; for (const g of G) { g.armed = false; g.shut = true; } if (kit.presenting()) { kit.say(`Touch a wall to hang it, or point at one and ${hands[0].kind === 'wand' || hands[1].kind === 'wand' ? 'pull the trigger' : 'pinch'}`, 8); ghost(o, c); } else { put_(); kit.say('Touch a surface to hang it', 8); } return true; }
    if (what === 'scope') { house.need('scopes', () => { const S = kit.mods.scopes; if (!S || !S.feed) return kit.say('The kaleidoscopes make their own pictures', 5); house.pictures.open(o).then((k) => { const m = k.mover; if (m) m.keep(); try { S.feed({ id: q.id, canvas: k.canvas, mover: m, w: m ? m.w : k.canvas.width, h: m ? m.h : k.canvas.height }); } finally { if (m) m.let(); } }, () => kit.say('That picture did not arrive', 5)); }); return true; }
    return false;
  }
  const can = (id, what = id) => what === 'add' || what === 'hang' || what === 'spray' || what === 'look' || what === 'scope' && !(kit.mods.scopes && !kit.mods.scopes.feed);
  /** A headset has no window for files in here: it belongs to the flat page. So nothing is promised that may throw somebody out of the room. */
  function add() { if (!kit.presenting()) { house.pics(); return ''; } const words = house.hub() ? 'To add yours: press Leave, choose them on the page, come in again. What the PC hangs is here at once' : 'To add pictures: press Leave, choose them on the page, and come in again'; kit.say(words, 10); return words; }

  // ═══════════════════════════════════════════════════════════════ 🎈 the one that floats ═══
  // One plane with the skin of a window, so no shader is born for it. As a guest on the wall (`ghost`) it shows where a picture would hang
  const ACTS = ['play', 'sound', 'photo', 'next', 'exit'], SAY = { play: 'Play, or hold it still', sound: 'Its sound, on or off', photo: 'Hang it on a wall', next: 'The next picture', exit: 'Put it away' }, AWAY = 1.2, LONG = 0.52;
  const P = V(), to = V(), X = V(), Y = V(), N = V(0, 0, 1), eye = V(), a_ = V(), b_ = V(), c_ = V(), m_ = new THREE.Matrix4();
  let F = null, job = 0;      // F: { o, m (mover), tex, old, mix, w, h, k (how open), bye, size, ghost }
  let mesh = null; const beads = [];
  function build() { if (mesh) return; mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), house.pane()); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.material.uniforms.uSeed.value = 4.2; group.add(mesh); for (const act of ACTS) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), kit.beadSkin(act)); m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 3.1; m.visible = false; group.add(m); beads.push({ act, m, p: V(), hot: 0, dwell: 0, said: 0, rest: 0, on: false }); } }
  const card = (c) => { const t = new THREE.Texture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.premultiplyAlpha = true; t.flipY = true; t.needsUpdate = true; kit.renderer.initTexture(t); return t; };
  /** What it shows from now on. The one before melts into it: nothing jumps before somebody's eyes */
  function wear(o, k, ghost_) {
    build(); const u = mesh.material.uniforms, was = F && !F.bye && F.k > 0.1 ? F : null; if (F && F.old) F.old(); const lets = F ? rid(F) : null; if (!was && lets) lets();
    const m = k.mover && !k.mover.dead ? k.mover.keep() : null, fresh = !!m && !m.at.size && !m.went, tex = m ? null : card(k.canvas), w = m ? m.w : k.canvas.width, h = m ? m.h : k.canvas.height; u.tOld.value = was ? u.tPage.value : null; u.uFitOld.value = u.uFit.value; u.uMix.value = was ? 0 : 1; u.tPage.value = m ? m.tex : tex;
    F = { o, m, tex, old: was ? lets : null, mix: was ? 0 : 1, w: w || 1, h: h || 1, k: was ? was.k : 0, bye: false, size: was && !ghost_ ? was.size : 1, ghost: ghost_, hw: was ? was.hw : 0.1, hh: was ? was.hh : 0.1, s: null, x: 0, z: 0, seen: !!was }; for (const g of G) { g.A = false; }
    if (m && !ghost_) { m.place('shelf', P.x, P.y, P.z, LONG); if (m.kind === 'movie') { m.play(); m.first(); } if (fresh && m.hasSound) house.hear(m); } group.visible = true;
  }
  /** -> what gives back the picture, once it is not seen any more */
  function rid(f) { const m = f.m, tex = f.tex; if (m) m.gone('shelf'); f.m = f.tex = null; return () => { if (m) m.let(); if (tex) tex.dispose(); }; }
  function gaze(o) {
    end_(); const n = ++job, there = F && !F.bye && !F.ghost; house.pictures.open(o).then((k) => { if (n !== job || dead) { if (k.mover && !k.mover.held) { k.mover.keep(); k.mover.let(); } return; }
      if (!there || !F || F.bye) { const c = kit.presenting() ? kit.me.look : kit.camera.getWorldDirection(a_); eye.copy(kit.presenting() ? kit.me.eye : kit.camera.position); b_.set(c.x, 0, c.z); if (b_.lengthSq() < 0.01) b_.set(0, 0, -1); b_.normalize(); P.copy(eye).addScaledVector(b_, kit.presenting() ? AWAY : 1.7); P.y += kit.presenting() ? -0.06 : 0.16; /* on a screen its beads stand clear of the menu at the bottom */ to.copy(P); } wear(o, k, false); kit.changed(); }, (e) => { console.warn('[shelf]', e && e.message); if (n === job) kit.say('That picture did not arrive', 5); });
  }
  function ghost(o, c) { const n = ++job; c.job.then((k) => { if (n !== job || !hanging || hanging.c !== c || !k.canvas) return; if (F && !F.bye && F.o === o) { F.ghost = true; for (const g of G) g.A = false; } else wear(o, { canvas: k.canvas, mover: c.mover }, true); }, () => {}); }
  function put_() { if (F && !F.bye) { F.bye = true; if (F.m) F.m.gone('shelf'); for (const g of G) g.A = false; kit.changed(); } }
  const end_ = () => { job++; if (hanging) { hanging = null; if (F && F.ghost) put_(); } };
  /** Away with it. -> whether anything floated */
  function close() { const was = !!F && !F.bye; end_(); put_(); return was; }
  function press(b) {
    if (T < b.rest) return; b.rest = T + 0.5; b.hot = 1; const m = F.m, o = F.o; if (b.act === 'exit') close(); else if (b.act === 'photo') { const q = shown.find((q) => q.o === o); if (q) use(q.id, 'hang'); } else if (b.act === 'next') { if (F.mix < 1) return; const n = after(o); if (n) gaze(n); else kit.say('There is no other picture yet', 4); }
    else if (m && b.act === 'play') { if (m.playing && !m.over) m.pause(); else { m.play(); m.first(); } } else if (m && b.act === 'sound') { m.setLoud(!m.loud); if (m.loud) m.first(); } kit.changed();
  }

  // ═══════════════════════════════════════════════════════════════ 🔦 hands ═══ as with Move: what grows under the ray has the pinch, everything else keeps it. A fist never takes anything
  const G = [0, 1].map((i) => ({ i, o: V(), d: V(0, 0, -1), k: V(), fresh: true, armed: false, shut: true, pull: 0, A: false, s: 0, reach: 1, off: V(), over: false, bead: null, near: 9, lost: 0, tip: 9 })), side = V(), neck = V(); let apart0 = 1, size0 = 1;
  function ray(g, h) {
    if (h.kind === 'wand') { g.o.copy(h.palm).addScaledVector(h.F, 0.02); g.d.copy(h.F); g.k.copy(h.palm); g.fresh = false; return; }
    a_.set(0, 0, 0); for (let k = 1; k < 4; k++) a_.add(jointAt(h, k * 5 + 1, b_)); a_.multiplyScalar(1 / 3); const L = kit.me.look; side.set(-L.z, 0, L.x); if (side.lengthSq() > 1e-4) side.normalize(); neck.copy(kit.me.eye).addScaledVector(side, h.sgn * 0.16); neck.y -= 0.20; b_.copy(a_).sub(neck); if (b_.lengthSq() < 1e-3) b_.copy(L); b_.normalize();
    if (g.fresh) { g.fresh = false; g.d.copy(b_); g.k.copy(a_); } else { g.d.lerp(b_, 1 - Math.exp(-play.dt_ / 0.07)).normalize(); g.k.lerp(a_, 1 - Math.exp(-play.dt_ / 0.03)); } g.o.copy(g.k); }
  /** Where a ray meets the floating plane: the distance, and where on it (c_: right, up, in metres). -1: not at all */
  function meet(o, d) { const f = d.dot(N); if (f > -0.05) return -1; const s = c_.copy(P).sub(o).dot(N) / f; if (!(s > 0.02 && s < 8)) return -1; c_.copy(o).addScaledVector(d, s).sub(P); c_.set(c_.dot(X), c_.dot(Y), 0); return s; }
  function under(x, y) { let b = null, near = 0.056 * grown(); for (const q of beads) if (q.on) { const d = Math.hypot(q.x - x, q.y - y); if (d < near) { near = d; b = q; } } return b; }
  const grown = () => clamp(F.size, 0.8, 1.5);
  function feel(g, dt) {
    const h = hands[g.i], taken = kit.hold[g.i] || play.toysHold && play.toysHold[g.i] && !g.A, real = h.kind === 'skin' || h.kind === 'wand', wand = h.kind === 'wand'; g.over = false; g.bead = null;
    if (!real || taken || h.on < 0.5) { g.A = false; g.armed = false; g.fresh = true; g.shut = true; return; } if (!h.live) { g.lost += dt; if (g.lost > 0.4) { g.A = false; g.armed = false; g.fresh = true; } else if (g.A) claim(g.i); return; }
    g.lost = 0; g.pull = h.fist > 0.55 ? 0 : wand ? h.trig || 0 : h.pinch; ray(g, h); const open = g.pull < (wand ? 0.25 : 0.38), shut = g.pull > (wand ? 0.5 : 0.70); if (open) { g.armed = true; g.shut = false; }
    if (F.ghost) { aimWall(g, open, shut); return; }
    if (g.A) { if (open) { g.A = false; again(); return; } claim(g.i); return; }
    const s = meet(g.o, g.d); let hit = false; if (s > 0) { g.bead = under(c_.x, c_.y); hit = !!g.bead || Math.abs(c_.x) < F.hw + 0.02 && Math.abs(c_.y) < F.hh + 0.02; } g.over = hit;
    // a fingertip on a bead does it too, for whoever stands that close
    if (!wand) { jointAt(h, 9, a_).sub(P); const d = a_.dot(N), was = g.tip; const x = a_.dot(X), y = a_.dot(Y), b = Math.abs(d) < 0.12 ? under(x, y) : null; g.tip = b ? d : 9; if (b) { b.hot = Math.max(b.hot, 0.6); kit.mute.hand[g.i] = 1; if (d < 0.012 && was >= 0.012 && was < 0.2) { press(b); buzz(g.i, 0.5, 26); return; } } }
    if (!hit) { if (g.pull > 0.2) g.armed = false; return; } if (g.armed && g.pull > 0.15) claim(g.i);
    if (shut && !g.shut) { g.shut = true; if (g.armed) { g.armed = false; claim(g.i); if (g.bead) press(g.bead); else { g.A = true; g.s = s; g.reach = Math.max(0.15, g.k.distanceTo(kit.me.eye)); g.off.copy(P).sub(g.o).addScaledVector(g.d, -s); again(); } buzz(g.i, 0.5, 26); } }
  }
  const claim = (i) => { kit.hold[i] = 'shelf'; kit.mute.hand[i] = Math.max(kit.mute.hand[i], 1); if (play.toysHold) play.toysHold[i] = true; };
  /** Two hands, or one again: from here on it is counted anew */
  function again() { const [a, b] = G; if (a.A && b.A) { apart0 = Math.max(0.08, a.k.distanceTo(b.k)); size0 = F.size; } for (const g of G) if (g.A) { g.s = Math.max(0.1, a_.copy(P).sub(g.o).dot(g.d)); g.off.copy(P).sub(g.o).addScaledVector(g.d, -g.s); g.reach = Math.max(0.15, g.k.distanceTo(kit.me.eye)); } }
  /** The picture waits for its wall: it is seen where the ray meets one, and hangs there with a pinch */
  let spot = null; function aimWall(g, open, shut) {
    const h = room.hit(g.o, g.d, 9), s = h && h.s; if (!s || s.gone > 0.1 || s.wake < 0.5 || kit.wins.beadAt(s, h.x, h.z)) { if (g.pull > 0.2) g.armed = false; return; } if (!spot || g.pull > 0.15 || g.i === 1 && !(G[0].pull > 0.15)) spot = { s, x: h.x, z: h.z }; if (g.armed && g.pull > 0.15) claim(g.i);
    if (shut && !g.shut) { g.shut = true; if (g.armed) { g.armed = false; claim(g.i); buzz(g.i, 0.5, 26); if (hanging) { hanging = null; put_(); house.put(s, h.x, h.z); } } } }

  // on a screen the mouse and the finger have it: a press on a bead, a drag of the picture
  const mouse = { id: null, s: 0, off: V(), x: 0, y: 0 };
  function through(e) { const r = kit.canvas.getBoundingClientRect(), c = kit.camera; a_.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2, 0.5).unproject(c); b_.copy(a_).sub(c.position).normalize(); a_.copy(c.position); }
  function pointer(e) {
    if (e.type === 'pointerdown') { if (!F || F.bye || F.ghost || F.k < 0.4 || kit.presenting() || mouse.id !== null || e.target !== kit.canvas || e.button > 0) return; through(e); const s = meet(a_, b_); if (s < 0) return; const b = under(c_.x, c_.y); if (!b && !(Math.abs(c_.x) < F.hw && Math.abs(c_.y) < F.hh)) return; e.stopImmediatePropagation(); e.preventDefault(); if (b) { press(b); mouse.s = 0; } else { mouse.s = s; mouse.off.copy(P).sub(a_).addScaledVector(b_, -s); } mouse.id = e.pointerId; return; }
    if (e.pointerId !== mouse.id) return; e.stopImmediatePropagation(); if (e.type === 'pointermove') { if (mouse.s && F) { through(e); to.copy(a_).addScaledVector(b_, mouse.s).add(mouse.off); } } else mouse.id = null; }
  const KINDS_ = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'], key = (e) => { if (e.code === 'Escape' && F && !F.bye) close(); }; if (!kit.preview) { for (const k of KINDS_) addEventListener(k, pointer, true); addEventListener('keydown', key, true); }

  // ═══════════════════════════════════════════════════════════════ 🔥 a frame ═══ after the menu on the palm, before everything that takes a pinch
  let inside = false, drawn = -1, drawAt = 0;
  function step(dt, t, p) {
    const c0 = ms(); T = t; play = p; play.dt_ = dt; const now = ms(); if (house.strip()) { asks(); if (drawn !== rev && now > drawAt) { drawAt = now + 500; drawn = rev; house.roomTray(views.filter((v) => !v.own || v.kind === 'tab')); } } else drawn = -1; if (now - askedAt < 6000 || F) { if (now - lookedAt > 330) look(); else if (now - thumbAt > 100) { thumbAt = now; thumbs(); } } else if (shown.length && now - askedAt > 90000) { for (const q of items.values()) { bin(q); q.takes = 0; } sign = ''; askedAt = -1e9; shown = []; views = []; items.clear(); alias.clear(); }      // nobody has looked at the list for a minute and a half: the small pictures go
    if (inside !== p.presenting) { inside = p.presenting; close(); if (F) { F.k = 0; } }
    if (hanging && house.hangs() !== hanging.c) { hanging = null; if (F && F.ghost) put_(); }      // a finger on the wall was first, or it was waited for too long
    if (F) float_(dt); cost += (ms() - c0 - cost) * 0.05;
  }
  function float_(dt) {
    const on = !F.bye; if (F.m && F.m.dead) { F.m = null; put_(); } spot = null; if (on && p_()) { for (const g of G) feel(g, dt); if (!F) return; } if (!p_()) for (const g of G) g.over = g.A = false; eye.copy(p_() ? kit.me.eye : kit.camera.position); if (F.m) { F.w = F.m.w || F.w; F.h = F.m.h || F.h; }
    const [a, b] = G, both = a.A && b.A; if (both) F.size = clamp(size0 * a.k.distanceTo(b.k) / apart0, 0.45, 2.2);
    if (a.A || b.A) { to.set(0, 0, 0); let n = 0; for (const g of G) if (g.A) { const k = clamp(g.k.distanceTo(kit.me.eye) / g.reach, 0.6, 1.6); to.add(g.o).addScaledVector(g.d, g.s * k * k).add(g.off); n++; } to.multiplyScalar(1 / n); }      // an arm that reaches out sends it away, one that bends brings it near
    const as = F.w / F.h; let hw = LONG * F.size * Math.min(1, as), hh = LONG * F.size * Math.min(1, 1 / as), tau = both || a.A || b.A || mouse.id !== null ? 0.05 : 0.12;
    if (F.ghost) { if (spot) { const s = spot.s; kit.outOf(s, spot.x, 0.02, spot.z, to); kit.normalOf(s, N); if (Math.abs(N.y) > 0.7) { Y.copy(to).sub(eye).setY(0); if (Y.lengthSq() < 1e-4) Y.set(0, 0, -1); Y.normalize(); if (N.y < 0) Y.negate(); } else Y.set(0, 1, 0); X.crossVectors(Y, N).normalize(); Y.crossVectors(N, X); if (!F.seen) { P.copy(to); F.seen = true; } } hw *= 0.85; hh *= 0.85; tau = 0.05; }
    else { a_.copy(to).sub(eye); const d = a_.length(); if (d < 0.5) to.copy(eye).addScaledVector(d > 0.01 ? a_.divideScalar(d) : kit.me.look, 0.5); else if (d > 4) to.copy(eye).addScaledVector(a_.divideScalar(d), 4); N.copy(eye).sub(P); N.y = clamp(N.y, -0.6, 0.6) * 0.8; N.normalize(); X.set(0, 1, 0).cross(N).normalize(); Y.crossVectors(N, X); }
    P.lerp(to, 1 - Math.exp(-dt / tau)); const over = a.over || b.over || a.A || b.A, e_ = 1 - Math.exp(-dt / 0.1); F.hw += (hw * (over ? 1.03 : 1) - F.hw) * e_; F.hh += (hh * (over ? 1.03 : 1) - F.hh) * e_;
    F.k = clamp(F.k + dt * (F.bye ? -1.6 : F.ghost && !spot ? -1.6 : 1.05), F.ghost && !F.bye ? 0.001 : 0, F.ghost ? 0.9 : 1); if (F.bye && F.k <= 0) { if (F.old) F.old(); rid(F)(); F = null; const u = mesh.material.uniforms; u.tPage.value = u.tOld.value = null; group.visible = false; return; }
    const u = mesh.material.uniforms, m = Math.max(0.02, Math.min(F.hw, F.hh)); if (F.mix < 1) { F.mix = Math.min(1, F.mix + dt / 0.9); u.uMix.value = F.mix * F.mix * (3 - 2 * F.mix); if (F.mix >= 1 && F.old) { F.old(); F.old = null; u.tOld.value = null; } } u.uFit.value = F.w / F.h; u.uOpen.value = F.k * F.k * (3 - 2 * F.k); u.uBox.value.set(F.hw / m, F.hh / m);
    mesh.matrix.makeBasis(a_.copy(X).multiplyScalar(m), b_.copy(Y).multiplyScalar(m), N).setPosition(P); mesh.matrixWorldNeedsUpdate = true; if (F.m && !F.bye && !F.ghost) F.m.place('shelf', P.x, P.y, P.z, Math.max(F.hw, F.hh));
    row(dt);
  }
  const p_ = () => play.presenting;
  function row(dt) {
    const g = grown(), m = F.m, film = !!m && m.kind !== 'cast', awake = F.ghost ? 0 : ss(0.55, 1, F.k); let n = 0; for (const b of beads) { b.on = b.act === 'play' ? film : b.act === 'sound' ? !!m && m.hasSound && !m.mine : true; if (b.on) n++; } let i = 0;
    for (const b of beads) { b.m.visible = b.on && awake > 0.02; if (!b.m.visible) { b.on = b.on && awake > 0.5; continue; } b.x = (i++ - (n - 1) / 2) * 0.115 * g; b.y = -F.hh - 0.085 * g; const hot = G[0].bead === b || G[1].bead === b; b.dwell = hot ? b.dwell + dt : 0; if (hot && b.dwell > 0.35 && b.dwell - dt <= 0.35 && b.said < 2) { b.said++; kit.say(SAY[b.act], 2.5); } b.hot = hot ? Math.max(b.hot, 0.8) : b.hot * Math.exp(-dt / 0.25);
      a_.copy(P).addScaledVector(X, b.x).addScaledVector(Y, b.y).addScaledVector(N, 0.004); const r = 0.094 * g; b.m.matrix.makeBasis(b_.copy(X).multiplyScalar(r), c_.copy(Y).multiplyScalar(r), N).setPosition(a_); b.m.matrixWorldNeedsUpdate = true; const u = b.m.material.uniforms; u.uA.value = awake; u.uNear.value = b.hot; if (m && (b.act === 'play' || b.act === 'sound')) house.dial(b.m.material, b.act, m); }
  }

  return {
    group, step, use, add, can, after, close, end: close, get looking() { return !!F && !F.bye && !F.ghost; }, get rev() { asks(); return rev; }, list() { asks(); return views; }, get cost() { return cost; },
    /** what stands behind an entry, for the page: the picture as the page knows it, and back */ of: (id) => { const q = find(id); return q ? q.o : null; }, idOf: (o) => { const q = shown.find((q) => q.o === o); return q ? q.id : null; },
    free() { dead = true; close(); if (F) { if (F.old) F.old(); rid(F)(); F = null; } for (const q of items.values()) bin(q); items.clear(); for (const k of KINDS_) removeEventListener(k, pointer, true); removeEventListener('keydown', key, true); if (mesh) { mesh.geometry.dispose(); mesh.material.dispose(); for (const b of beads) { b.m.geometry.dispose(); b.m.material.dispose(); } } },
    bench: { items, G, P, get F() { return F; }, beads, get hanging() { return hanging; }, get spot() { return spot; } },
  };
}
