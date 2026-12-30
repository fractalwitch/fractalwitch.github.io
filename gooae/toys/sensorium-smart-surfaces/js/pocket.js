/* 📱 pocket.js: the Sensorium in one's pocket. Two thumbs walk and look, a small round map knows where everybody is, and an arrow at the edge of the glass points to whoever is out of view.
 * For flat screens that are touched, and for a phone that shows the real room (AR on a screen). A headset never loads it, a mouse sends it away until the next touch.
 *
 * makePocket(kit) -> { active, busy, move: {x, z}, turn: {yaw, pitch}, step(dt), claim(e), shift(x, z), foot, view(eye, cam), fov(aspect), go(id), drop(), resize(), show(on), hide(), free(), el, bench, cost }
 *   step(dt)     once in a frame, before the page sets its camera. Afterwards `move` is how far the feet go in this frame, in metres of the world, walls and tables already minded; `turn` is what is added to the head
 *   claim(e)     a finger that nothing in the room wanted: true, it is a thumb. A finger on a ring that can be SEEN never comes this far, it is taken before anybody else hears of it, like any other button
 *   shift, foot, view   without a hub nobody keeps a place to stand, so it is kept here
 *   fov(aspect)  the angle for the camera, upright
 * Nothing eases behind the finger: the view answers in the frame after the touch and stands still in the frame after it ends, but for a breath of 50 thousandths. */
export function makePocket(kit) {
  const { THREE, room, canvas, camera, clamp, ss, me, wins, store } = kit, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), html = document.documentElement, $ = (id) => document.getElementById(id), hyp = Math.hypot, TAU = Math.PI * 2;
  const wrap = (a) => a - TAU * Math.round(a / TAU), crowd = () => (kit.crowd && kit.crowd()) || null, snapped = () => !!(kit.mods.snap && kit.mods.snap.on), glass = () => kit.presenting();
  const WALK = 1.4, GO = 1.7, TURN = 2.5, TILT = 1.5, WAKE = 10, DEAD = 5, NEAR = 0.93, TABLE = 0.17;      // m/s, m/s, rad/s, rad/s; pixels until a thumb means it, pixels that never count; how near a wall (as room.inside tells it: a third of a metre, closer than that goo is only a blur) and how near a table's edge
  const move = { x: 0, z: 0 }, turn = { yaw: 0, pitch: 0 }, foot = V3(), pose = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0, tx: 0.5, ty: 1 }, _a = V3(), _b = V3();

  // ═════════════════════════════════════════════════════════════ 💋 what lies on the glass ═══
  const FEET = '<svg viewBox="0 0 24 24"><path d="M8 3.500c2 0 3 2 2.700 4.700-.2 1.700-.9 2.700-.9 4H6.200c0-1.300-.9-2.500-.9-4.500C5.300 5 6.300 3.500 8 3.500zM6.300 14.500h3.300c.2 2-.4 3-1.600 3s-1.800-1-1.700-3zM16 6.500c1.700 0 2.700 1.500 2.700 4.200 0 2-.9 3.200-.9 4.500h-3.600c0-1.300-.7-2.300-.9-4C13 8.500 14 6.500 16 6.500zM14.400 17.500h3.300c.1 2-.5 3-1.700 3s-1.800-1-1.600-3z"/></svg>';
  const EYE = '<svg viewBox="0 0 24 24"><path d="M2.500 12C5 7.500 8.300 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.800 6.500-9.500 6.500S5 16.500 2.500 12z"/><path d="M12 8.800a3.200 3.200 0 1 0 .1 0"/></svg>', HAND = '<svg viewBox="0 0 24 24"><path d="M3 12h5M16 12h5M5.500 9.500 3 12l2.500 2.500M18.500 9.500 21 12l-2.500 2.500M12 7a5 5 0 1 0 .1 0"/></svg>', MAP = '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 .1 0M12 7.500l3.500 8.500-3.500-2-3.500 2z"/></svg>';
  const CSS = `
#pocket { position: fixed; inset: 0; z-index: 2; pointer-events: none; font: 400 12px/1.2 var(--label, monospace); color: #F6E9FF; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; } #pocket[hidden] { display: none; }
#pocket button { all: unset; box-sizing: border-box; pointer-events: auto; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; } #pocket button:focus-visible { outline: 3px solid #12D4FF; outline-offset: 2px; } #pocket svg { fill: none; stroke: #fff; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; display: block; }
#pocket .rim { border-radius: 50%; background: radial-gradient(circle at 50% 42%, rgba(60, 14, 110, .16), rgba(12, 4, 20, .50) 74%); } #pocket .rim::before { content: ''; position: absolute; inset: 0; border-radius: 50%; padding: 2px; pointer-events: none; background: conic-gradient(from 215deg, #12D4FF, #8A2BFF 24%, #FF12A8 52%, #FF7A52 74%, #12D4FF); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }
#pocket .stick { position: absolute; left: 0; top: 0; width: calc(var(--r) * 2); height: calc(var(--r) * 2); margin: calc(var(--r) * -1) 0 0 calc(var(--r) * -1); opacity: .5; transition: opacity .22s; will-change: transform; } #pocket .stick.on { opacity: 1; transition: none; box-shadow: 0 0 26px rgba(255, 18, 168, .42), inset 0 0 18px rgba(18, 212, 255, .22); } #pocket .stick.r.on { box-shadow: 0 0 26px rgba(18, 212, 255, .42), inset 0 0 18px rgba(255, 18, 168, .22); } #pocket .stick[hidden] { display: none; } #pocket .stick:not(.known) { opacity: .92; } #pocket .stick .say { position: absolute; top: 50%; left: calc(100% + 7px); transform: translateY(-50%); font: 700 14px/1 var(--body, sans-serif); color: #fff; white-space: nowrap; text-shadow: 0 0 6px #0C0414, 0 0 3px #0C0414, 0 0 2px #0C0414; } #pocket .stick.r .say { left: auto; right: calc(100% + 7px); } #pocket .stick.on .say, #pocket .stick.known .say { display: none; }
#pocket.first > :not(.stick):not(.pad) { display: none !important; }
#pocket .stick b { position: absolute; left: 50%; top: 50%; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%; display: grid; place-items: center; will-change: transform; background: radial-gradient(circle at 34% 24%, rgba(255, 255, 255, .62), rgba(255, 255, 255, 0) 28%), radial-gradient(circle at 50% 62%, #FF12A8, #7A1FE0 84%); box-shadow: inset 0 0 0 1.5px rgba(255, 214, 250, .55), 0 4px 14px rgba(6, 0, 16, .6); } #pocket .stick.r b { background: radial-gradient(circle at 34% 24%, rgba(255, 255, 255, .62), rgba(255, 255, 255, 0) 28%), radial-gradient(circle at 50% 62%, #12C4F4, #5A22E8 84%); } #pocket .stick svg { width: 24px; height: 24px; }
#pocket .pad { position: absolute; bottom: 0; touch-action: none; } #pocket .pad[hidden] { display: none; }
#pocket .bead_ { position: absolute; width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; } #pocket .bead_ svg { width: 25px; height: 25px; } #pocket .bead_[hidden] { display: none; }
#pocket .look { left: 0; top: 0; opacity: .8; } #pocket .look span { position: absolute; right: calc(100% + 5px); top: 50%; transform: translateY(-50%); font-size: 11px; color: #fff; text-transform: uppercase; text-shadow: 0 0 6px #0C0414, 0 0 3px #0C0414, 0 0 2px #0C0414; } #pocket .look[aria-pressed="true"] { opacity: 1; box-shadow: 0 0 20px #12D4FF; background: radial-gradient(circle at 34% 24%, rgba(255, 255, 255, .7), rgba(255, 255, 255, 0) 30%), radial-gradient(circle at 50% 60%, #12C4F4, #5A22E8); }
#pocket .small { left: var(--mx); top: var(--my); width: var(--m); height: var(--m); } #pocket .small canvas, #pocket .big canvas { position: absolute; inset: 2px; width: calc(100% - 4px); height: calc(100% - 4px); display: block; border-radius: 50%; } #pocket .small[hidden] { display: none; } #pocket button.small { position: absolute; box-shadow: 0 0 18px rgba(138, 43, 255, .45); } #pocket button.small::after { content: ''; position: absolute; inset: -6px; border-radius: 50%; }
#pocket .jewel { left: calc(var(--mx) + var(--m) / 2 - 24px); top: var(--my); }
#pocket .big { position: absolute; left: var(--bx); top: var(--by); width: var(--b); pointer-events: auto; touch-action: none; animation: pk-in .2s; } #pocket .big[hidden] { display: none; } #pocket .big .rim { position: relative; width: var(--b); height: var(--b); box-shadow: 0 0 34px rgba(138, 43, 255, .6); } @keyframes pk-in { from { opacity: 0; transform: scale(.8); } }
#pocket .big p { margin: 8px 0 0; text-align: center; font: 600 14px/1.3 var(--body, sans-serif); text-shadow: 0 0 8px #0C0414, 0 0 3px #0C0414, 0 1px 2px #0C0414; text-wrap: balance; } #pocket .big.beside p { position: absolute; right: calc(100% + 14px); top: 110px; width: 130px; margin: 0; text-align: right; } #pocket .big .row { position: absolute; left: -10px; top: 0; display: grid; gap: 8px; } #pocket .big .row button { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; font: 400 22px/1 var(--body, sans-serif); color: #fff; background: rgba(12, 4, 20, .88); box-shadow: inset 0 0 0 1.5px #B04BFF, 0 3px 12px rgba(6, 0, 16, .7); } #pocket .big .row svg { width: 22px; height: 22px; }
#pocket .who { --c: #FF12A8; position: absolute; left: 0; top: 0; width: 56px; height: 56px; margin: -28px 0 0 -28px; display: grid; place-items: center; will-change: transform; } #pocket .who[hidden] { display: none; } #pocket .who i { position: absolute; inset: 2px; border-radius: 50%; background: radial-gradient(circle at 34% 22%, rgba(255, 255, 255, .42), rgba(255, 255, 255, 0) 30%), radial-gradient(circle, color-mix(in srgb, var(--c) 34%, #12051f), rgba(12, 4, 20, .92)); box-shadow: inset 0 0 0 2px var(--c), 0 0 16px color-mix(in srgb, var(--c) 60%, transparent); }
#pocket .who u { position: absolute; inset: 0; } #pocket .who u::after { content: ''; position: absolute; right: -7px; top: 50%; margin-top: -10px; border: 10px solid transparent; border-right: 0; border-left: 14px solid color-mix(in srgb, var(--c) 72%, #fff); filter: drop-shadow(0 0 1px #0C0414) drop-shadow(0 0 3px #0C0414); } #pocket .who s { position: absolute; left: 1px; top: 1px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px; display: grid; place-items: center; z-index: 1; font: 700 12px/1 var(--body, sans-serif); text-decoration: none; color: #0C0414; background: #fff; } #pocket .who s:empty { display: none; } #pocket .who em { position: relative; font: 700 14px/1 var(--body, sans-serif); color: #fff; text-shadow: 0 0 4px #0C0414; white-space: nowrap; }
#pocket .chip { position: absolute; z-index: 1; left: 50%; transform: translateX(-50%); bottom: max(var(--chip, 150px), calc(var(--words, 0px) + 64px)); min-height: 48px; padding: 0 20px; border-radius: 24px; display: inline-flex; align-items: center; white-space: nowrap; font: 700 15px/1 var(--body, sans-serif); color: #fff; background: linear-gradient(rgba(27, 10, 42, .95), rgba(12, 4, 20, .95)); box-shadow: inset 0 0 0 1.5px var(--c, #FF12A8), 0 0 20px color-mix(in srgb, var(--c, #FF12A8) 45%, transparent); } #pocket .chip[hidden] { display: none; }
@media (min-width: 621px) and (min-height: 461px) { #pocket .stick .say, #pocket .stick.r .say { top: calc(100% + 8px); left: 50%; right: auto; transform: translateX(-50%); } }      /* on a tablet the card and the drawer lie right between the rings: the words stand under them */
@media (max-width: 370px) { #pocket .stick .say { font-size: 12px; } #murmur.lit ~ #pocket .stick .say { display: none; } }      /* a very narrow phone: both words side by side, and none behind a sentence */
@media (prefers-reduced-motion: reduce) { #pocket .big { animation: none; } #pocket .stick { transition: none; } }`;
  if (!$('pocket-css')) { const s = document.createElement('style'); s.id = 'pocket-css'; s.textContent = CSS; document.head.append(s); }
  const make = (tag, cls, inner = '', label = '') => { const e = document.createElement(tag); e.className = cls; if (inner) e.innerHTML = inner; if (label) e.setAttribute('aria-label', label); if (tag === 'button') e.type = 'button'; return e; };
  const el = make('div', ''); el.id = 'pocket'; el.hidden = true; let used = store && store.get('thumbs') || 0;      // which thumb has been used once: its word is not needed any more
  const pads = [make('div', 'pad'), make('div', 'pad')], ring = [make('div', 'stick rim l', `<b>${FEET}</b><span class="say">Walk</span>`), make('div', 'stick rim r', `<b>${EYE}</b><span class="say">Look round</span>`)], knob = ring.map((r) => r.firstChild);
  const lookB = make('button', 'bead_ rim look', `${HAND}<span>Look</span>`, 'Look: one finger turns the view'), small = make('button', 'small rim', '<canvas></canvas>', 'Map. Tap to make it larger'), jewel = make('button', 'bead_ rim jewel', MAP, 'Show the map');
  const big = make('div', 'big', '<div class="rim"><canvas></canvas></div><p></p><div class="row"></div>'), shut = make('button', '', '×', 'Make the map small'), fold = make('button', '', '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>', 'Put the map away'), chip = make('button', 'chip', '', ''); big.setAttribute('role', 'group'); big.setAttribute('aria-label', 'Map'); big.lastChild.append(shut, fold);
  const arrows = Array.from({ length: 8 }, () => { const b = make('button', 'who', '<i></i><u></u><em></em><s></s>'); b.hidden = true; return { b, tip: b.children[1], word: b.children[2], name: b.children[3], n: '', id: null, x: 0, y: 0, a: 0, m: '', c: '', fresh: true }; });
  el.append(...pads, ...ring, lookB, small, jewel, big, ...arrows.map((o) => o.b), chip); big.hidden = jewel.hidden = chip.hidden = true; lookB.setAttribute('aria-pressed', 'false'); ring.forEach((e, i) => e.classList.toggle('known', !!(used & 1 << i))); for (const p of pads) p.hidden = true; document.body.append(el);
  // in AR a touch on one of our own buttons would also be a touch of the wall behind it
  el.addEventListener('beforexrselect', (e) => e.preventDefault());

  // ═════════════════════════════════════════════════════════════ 🌀 where the thumbs are ═══
  let W = 1, H = 1, R0 = 46, R = 54, on = true, wanted = true, still = false, dead = false, cost = 0, now = 0, slow = 0, slower = 0, typing = false, looking = false, touched = 0;
  const safe = { t: 0, r: 0, b: 0, l: 0 }, probe = make('div', ''); probe.style.cssText = 'position:absolute;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'; el.append(probe);
  // id: the finger, -1 none. x0,y0 its ring, x,y the finger, px,py where it came down, far how far it ever was from there, sure: it means it. rx,ry where the ring rests, low where it would like to
  const stick = () => ({ id: -1, x: 0, y: 0, x0: 0, y0: 0, px: 0, py: 0, t: 0, far: 0, wide: false, sure: false, vx: 0, vy: 0, rx: 0, ry: 0, home: 0, low: 0, ok: false, drawn: '' }), S = [stick(), stick()], hold = new Map(), pinch = { d: 0 };      // hold: fingers that drag the view while Look is lit
  const useful = () => on && wanted && !dead && !snapped() && !typing;

  function layout() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; const c = getComputedStyle(probe), px = (v) => parseFloat(v) || 0; safe.t = px(c.paddingTop); safe.r = px(c.paddingRight); safe.b = px(c.paddingBottom); safe.l = px(c.paddingLeft);
    const least = Math.min(W, H); R0 = Math.round(clamp(least * 0.112, 38, 54)); R = R0 + 8; const up = H - safe.b - 24 - R0 - (least > 600 ? H * 0.10 : 0);      // clear of the strips where the system listens for its own swipes. On a tablet the thumbs are higher
    S[0].rx = S[0].home = safe.l + 22 + R0; S[1].rx = S[1].home = W - safe.r - 22 - R0; for (const s of S) s.low = s.ry = up; M = Math.round(clamp(least * 0.2, 72, 104)); el.style.setProperty('--r', R0 + 'px'); el.style.setProperty('--m', M + 'px'); html.style.setProperty('--rings', Math.round(H - up + R0) + 'px'); html.style.setProperty('--ringw', Math.round(Math.max(S[0].home, W - S[1].home) + R0 + 12) + 'px'); sizeBig(); slow = slower = 0; for (const s of S) s.drawn = ''; seen_.key = '';
  }
  /** The large map: under the bar, or, on a phone that lies on its side, in the middle between the thumbs. */
  function sizeBig() {
    const top = 64 + safe.t, low = H < 460; B = Math.round(clamp(low ? H - top - safe.b - 66 : Math.min(W - 64 - safe.l, S[1].ry - R0 - 118 - top, H * 0.36), 150, 300)); big.classList.toggle('beside', low); el.style.setProperty('--bx', Math.round(low ? (W - B) / 2 : W - safe.r - 12 - B) + 'px'); el.style.setProperty('--by', top + 'px'); el.style.setProperty('--b', B + 'px'); el.style.setProperty('--chip', Math.round(H - S[1].ry + R0 + 72) + 'px'); }
  let B = 280, M = 84, side_ = 1, mapY = 64, hasPlace = true;
  /** The small one: at the right, because the pens and the bricks have their beads at the left. It makes way for whatever menu is there, downwards, then to the other side, and is gone when there is no place at all. */
  function hang_() {
    const ok = (x, y) => bare(x, y + M / 2, M / 2 + 4), xOf = (i) => (i ? W - safe.r - 10 - M / 2 : safe.l + 10 + M / 2); let y = 0, i = 1; hasPlace = false;
    for (i of [1, 0]) { const end = S[i].ry - R0 - (i ? 62 : 6) - M; for (y = safe.t + 64; y <= end; y += 12) if (ok(xOf(i), y)) { hasPlace = true; break; } if (hasPlace) break; }
    if (hasPlace) { side_ = i; mapY = y; el.style.setProperty('--mx', Math.round(xOf(i) - M / 2) + 'px'); el.style.setProperty('--my', y + 'px'); } small.hidden = mapIs !== 1 || !hasPlace; jewel.hidden = mapIs !== 0 || !hasPlace; html.classList.toggle('mapleft', hasPlace && !side_);      // words that lie beside it have to know
  }
  /** What else lies on the glass: menus, sheets, bars, as rectangles. Read once for each look round, everything after that is arithmetic. What lets a finger through hides nothing, but what is in it may; `data-bare` never counts. */
  const lies = [], mine_ = [], said_ = []; let liesAs = '';
  function read_() {
    lies.length = 0; const go_ = (at, deep) => { for (const e of at.children) {
      if (e === canvas || e === el || e.hidden || e.tagName === 'SCRIPT' || e.tagName === 'STYLE' || e.hasAttribute('data-bare')) continue; const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) continue; if (s.pointerEvents === 'none' || e.contains(canvas)) { if (deep < 3) go_(e, deep + 1); continue; }
      const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right < 0 || r.bottom < 0 || r.left > W || r.top > H || behind_(e, (r.left + r.right) / 2, (r.top + r.bottom) / 2)) continue; lies.push(Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)); } }; go_(document.body, 0); const p = kit.pens ? kit.pens() : null; if (p) lies.push(...p);
    said_.length = 0; for (const e of [$('murmur'), chip]) if (e && !e.hidden && (e === chip || e.classList.contains('lit'))) { const r = e.getBoundingClientRect(); if (r.width > 2) said_.push(Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)); } return lies.join() + ';' + said_.join();      // words are no obstacle for a thumb, but an arrow must not stand on them
  }
  function behind_(e, x, y) { for (const q of document.elementsFromPoint(x, y)) { if (q === canvas) return true; if (e.contains(q)) return false; } return false; }
  /** Nothing but the room within r of this place? With `all` our own map counts as well. */
  function bare(x, y, r = 1, all = false) { for (let n = all ? 1 : 0; n >= 0; n--) { const l = n ? mine_ : lies; for (let i = 0; i < l.length; i += 4) { const dx = Math.max(l[i] - x, 0, x - l[i + 2]), dy = Math.max(l[i + 1] - y, 0, y - l[i + 3]); if (dx * dx + dy * dy < r * r) return false; } } return true; }
  const clear_ = (x, y) => bare(x, y, R0 + 5);
  /** The rings give way to whatever menu lies in their corner: upwards as far as a thumb likes to reach, and away when that is not enough. */
  function settle() {
    let moved = false; for (const s of S) { if (s.id >= 0) continue; const top = H * 0.4, side = s === S[1]; let y = s.low, x = s.home; while (y > top && !clear_(x, y)) y -= 6; if (y <= top && side) for (y = s.low; x > W * 0.44 && !clear_(x, y);) x -= 6; const ok = !still && y > top && x > (side ? W * 0.44 : 0);      // a sheet that takes the whole right side: then the ring stands beside it
      if (!ok) x = s.home; if (x !== s.rx) { s.rx = x; s.drawn = ''; moved = true; } if (!ok) y = s.low; if (ok !== s.ok || Math.abs(y - s.ry) > 1) { s.ok = ok; s.ry = y; s.drawn = ''; moved = true; } }
    if (moved) sizeBig(); hang_(); const x = Math.round(S[1].rx - 24), y = Math.round(S[1].ry - R0 - 60), k = x + ',' + y; if (k !== lookAt_) { lookAt_ = k; lookB.style.transform = `translate(${x}px,${y}px)`; } lookB.hidden = !S[1].ok || !bare(x + 24, y + 24, 26); if (!lookB.hidden) lookB.lastChild.hidden = ![36, 24, 12].every((d) => bare(x - d, y + 24, 9));      // the word goes when it would lie on something, the bead stays
    if (glass()) pads.forEach((p, i) => { const s = S[i]; p.style.width = Math.round(zoneX(i)) + 'px'; p.style[i ? 'right' : 'left'] = '0'; p.style.height = Math.round(H - zoneY(s)) + 'px'; p.style.pointerEvents = s.ok ? 'auto' : 'none'; p.hidden = false; }); else if (!pads[0].hidden) pads[0].hidden = pads[1].hidden = true;
  }
  let lookAt_ = '';
  const zoneX = (i) => Math.min(W * 0.42, (i ? W - S[i].rx : S[i].rx) + R0 + 64), zoneY = (s) => s.ry - R0 - 46;
  const inZone = (i, x, y) => S[i].ok && S[i].id < 0 && y > zoneY(S[i]) && (S[i].rx !== S[i].home ? Math.abs(x - S[i].rx) < R0 + 40 : (i ? W - x : x) < zoneX(i)), onRing = (i, x, y) => S[i].ok && S[i].id < 0 && hyp(x - S[i].rx, y - S[i].ry) < R0 + 5;

  function take(i, e, wide) {
    const s = S[i], x = e.clientX, y = e.clientY; stopGoing(); if (kit.begun) kit.begun(); if (first_) { slow = 0; } s.id = e.pointerId; s.px = s.x = x; s.py = s.y = y; s.t = performance.now(); s.far = 0; s.sure = false; s.wide = wide; s.vx = s.vy = 0; s.x0 = x; s.y0 = y;
    try { (e.target && e.target.setPointerCapture ? e.target : canvas).setPointerCapture(e.pointerId); } catch { /* gone already */ } draw(i); if (now - touched > 0) touched = now; return true;
  }
  /** A finger that nothing in the room wanted. true: it is ours now. */
  function claim(e) {
    if (!useful() || e.pointerType !== 'touch' || el.hidden) return false; const x = e.clientX, y = e.clientY; for (let i = 0; i < 2; i++) if (inZone(i, x, y)) return take(i, e, true);
    if (looking && !still) { stopGoing(); hold.set(e.pointerId, { x, y, px: x, py: y, lx: x, ly: y, t: performance.now(), far: 0 }); pinch.d = 0; try { canvas.setPointerCapture(e.pointerId); } catch { /* gone already */ } return true; } return false;
  }
  /** Before anybody else, because pens, bricks and spells take every finger they can get: what lands on a ring that can be seen is a thumb. */
  function first(e) {
    if (!e.isTrusted || dead) return; if (e.pointerType === 'touch') { if (!on) wake(true); if (e.isPrimary) drop(); }      // a first finger while we believe in others: their end got lost somewhere
    else { if (e.pointerType === 'mouse') wake(false); return; } if (!useful() || el.hidden) return; const mine_ = e.target === pads[0] || e.target === pads[1]; if (e.target !== canvas && !mine_) return;
    for (let i = 0; i < 2; i++) if (onRing(i, e.clientX, e.clientY)) { take(i, e, false); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (looking && !still && !mine_ && kit.tool && kit.tool() && !pens_(e.clientX, e.clientY) && claim(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }      // Look means the same everywhere, also while a pen, a brick or a spell would like every finger. Their own beads stay theirs
    if (mine_) { claim(e); e.preventDefault(); }
  }
  const pens_ = (x, y) => { const p = kit.pens && kit.pens(); return !!p && x >= p[0] && x <= p[2] && y >= p[1] && y <= p[3]; };
  function moved(e) {
    if (e.pointerType === 'mouse') { if (on && e.isTrusted && !glass()) wake(false); return; } const f = hold.get(e.pointerId); if (f) { f.x = e.clientX; f.y = e.clientY; f.far = Math.max(f.far, hyp(f.x - f.px, f.y - f.py)); e.stopImmediatePropagation(); return; }
    for (const s of S) if (s.id === e.pointerId) { s.x = e.clientX; s.y = e.clientY; s.far = Math.max(s.far, hyp(s.x - s.px, s.y - s.py)); e.stopImmediatePropagation(); return; }
  }
  /** A short touch without a way was no thumb but a tap on the goo: the page gets it as one, with everything a tap may mean there. */
  function ended(e) {
    const f = hold.get(e.pointerId), s = f ? null : S.find((q) => q.id === e.pointerId); if (!f && !s) return; const o = f || s; if (f) { hold.delete(e.pointerId); pinch.d = 0; } else { s.id = -1; s.sure = false; s.drawn = ''; slower = 0; }
    if (e.type === 'pointerup' && (f || s.wide) && o.far < 10 && performance.now() - o.t < 300 && kit.tap && !glass()) kit.tap(e); else if (e.type === 'pointerup') e.stopImmediatePropagation();
  }
  function drop() { for (const s of S) { s.id = -1; s.sure = false; s.vx = s.vy = 0; s.drawn = ''; } hold.clear(); pinch.d = 0; stopGoing(); }
  function wake(v) { if (v === on) return; on = v; drop(); if (v) layout(); else { rest(); gone_(); } if (kit.refit) kit.refit(); }
  const gone_ = () => { html.style.removeProperty('--rings'); html.style.removeProperty('--ringw'); };
  function rest() { el.hidden = true; if (mapIs === 2) setMap(1); for (const o of arrows) o.id = null; }
  const listen = []; const hear = (t, k, f, how) => { t.addEventListener(k, f, how); listen.push(() => t.removeEventListener(k, f, how)); };
  hear(window, 'pointerdown', first, true); hear(window, 'pointermove', moved, true); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) hear(window, k, ended, true);
  hear(window, 'blur', drop); hear(window, 'pagehide', drop); hear(document, 'visibilitychange', drop); if (screen.orientation && screen.orientation.addEventListener) hear(screen.orientation, 'change', () => { drop(); layout(); });
  /** The phone was turned or the window split: every thumb lets go. A bar of the browser that slides away is no reason for that. */
  function resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; if (w === W && h === H) return; if (Math.abs(w - W) > 24 || Math.abs(h - H) > 130) drop(); layout(); }
  hear(window, 'resize', resize); if (window.visualViewport) hear(visualViewport, 'resize', resize);

  /** What a thumb says, from 0 to 1 and in its direction. Close to the rim of the glass a shorter way is the whole way: there is no more room to push. */
  const said = { x: 0, y: 0, k: 0 };
  function read(s) {
    said.x = said.y = said.k = 0; if (s.id < 0) return said; let dx = s.x - s.x0, dy = s.y - s.y0, d = hyp(dx, dy); if (!s.sure) { if (d < WAKE) return said; s.sure = true; const i = S.indexOf(s); if (!(used & 1 << i)) { used |= 1 << i; ring[i].classList.add('known'); if (store) store.set('thumbs', used); } }
    if (d > R * 1.12) { const k = (d - R * 1.12) / d; s.x0 += dx * k; s.y0 += dy * k; dx = s.x - s.x0; dy = s.y - s.y0; d = R * 1.12; }      // the ring comes along behind a thumb that goes too far: the way back begins at once
    if (d < DEAD) return said; const rx = Math.min(R, Math.max(20, dx < 0 ? s.x0 - 4 : W - s.x0 - 4)), ry = Math.min(R, Math.max(20, dy < 0 ? s.y0 - 4 : H - s.y0 - 4)), x = dx / rx, y = dy / ry, l = hyp(x, y) || 1, r = hyp(rx * x / l, ry * y / l) || R, k = clamp((d - DEAD) / (r - DEAD)); said.x = x / l; said.y = y / l; said.k = k; return said;
  }
  function draw(i) {
    const s = S[i], up = s.id >= 0, x = up ? s.x0 : s.rx, y = up ? s.y0 : s.ry; let kx = 0, ky = 0; if (up) { kx = s.x - s.x0; ky = s.y - s.y0; const d = hyp(kx, ky), most = R0 - 4; if (d > most) { kx *= most / d; ky *= most / d; } }
    const key = `${up}${s.ok}${x | 0},${y | 0},${kx.toFixed(1)},${ky.toFixed(1)}`; if (key === s.drawn) return; s.drawn = key; ring[i].hidden = !s.ok && !up; ring[i].classList.toggle('on', up); ring[i].style.transform = `translate3d(${x}px,${y}px,0)`; knob[i].style.transform = `translate3d(${kx}px,${ky}px,0)`;
  }

  // ═════════════════════════════════════════════════════════════ 🕷️ where one can go ═══
  const plan = { rev: '', c: V3(), r: 2, walls: [], flats: [], floors: [] };
  /** The room as somebody sees it from above, made anew when it changes. */
  function survey() {
    let key = ''; for (const s of room.surfaces) if (s.gone < 0.5) { const e = s.m.elements; key += `${s.id},${e[12].toFixed(2)},${e[13].toFixed(2)},${e[14].toFixed(2)},${e[0].toFixed(2)},${e[4].toFixed(2)},${s.hx.toFixed(2)},${s.hz.toFixed(2)};`; } if (key === plan.rev) return; plan.rev = key; plan.walls.length = plan.flats.length = plan.floors.length = 0; let base = 0, wide = 0;
    for (const s of room.surfaces) if (s.gone < 0.5 && s.kind === 'floor' && s.area > wide) { wide = s.area; base = s.m.elements[13]; }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const wide_ = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
    for (const s of room.surfaces) {
      if (s.gone > 0.5 || s.kind === 'ceiling') continue; const e = s.m.elements, P = s.poly, out = []; for (let i = 0; i < P.length; i += 2) out.push(e[0] * P[i] + e[8] * P[i + 1] + e[12], e[2] * P[i] + e[10] * P[i + 1] + e[14]);
      if (Math.abs(e[5]) > 0.7) { if (s.kind === 'floor') { plan.floors.push(out); for (let i = 0; i < out.length; i += 2) wide_(out[i], out[i + 1]); } else { const y = e[13] - base; plan.flats.push({ s, out, stop: y > 0.2 && y < 1.5 }); } continue; }
      const hx = e[6], hz = -e[4], l = hyp(hx, hz) || 1; let a = 1e9, b = -1e9, ax = 0, az = 0, bx = 0, bz = 0; for (let i = 0; i < out.length; i += 2) { const k = (out[i] * hx + out[i + 1] * hz) / l; if (k < a) { a = k; ax = out[i]; az = out[i + 1]; } if (k > b) { b = k; bx = out[i]; bz = out[i + 1]; } } plan.walls.push({ kind: s.kind, l: [ax, az, bx, bz] }); wide_(ax, az); wide_(bx, bz);
    }
    if (x1 < x0) { x0 = z0 = -2; x1 = z1 = 2; } plan.c.set((x0 + x1) / 2, 0, (z0 + z1) / 2); plan.r = Math.max(1.3, hyp(x1 - x0, z1 - z0) / 2); seen_.key = '';
  }
  const inside = (x, z) => room.inside(_a.set(x, 0, z));
  /** How deep somebody would stand in this table (0: beside it), and in lx, lz where. */
  let lx = 0, lz = 0; function within(f, x, z) { const s = f.s, m = s.inv.elements, y = s.m.elements[13]; lx = m[0] * x + m[4] * y + m[8] * z + m[12]; lz = m[2] * x + m[6] * y + m[10] * z + m[14]; return Math.max(0, Math.min(s.hx + TABLE - Math.abs(lx), s.hz + TABLE - Math.abs(lz))); }
  const free_ = (x, z) => { if (inside(x, z) < NEAR) return false; for (const f of plan.flats) if (f.stop && within(f, x, z) > 0.005) return false; return true; };
  /** One step, and where something stands in the way along it instead of through it. Whoever already stands too near may always go away from there. -> in `to` */
  const to = { x: 0, z: 0 };
  function stride(x, z, dx, dz) {
    for (let n = 0; n < 2; n++) for (const f of plan.flats) {
      if (!f.stop) continue; const deep = within(f, x + dx, z + dz); if (deep <= 0) continue; const nx = lx, nz = lz, was = within(f, x, z); if (was > 0.012 && deep <= was) continue; const s = f.s, e = s.m.elements, ox = s.hx + TABLE - Math.abs(lx), oz = s.hz + TABLE - Math.abs(lz), side = ox < oz;
      const px = side ? Math.sign(lx) * (s.hx + TABLE + 0.002) : nx, pz = side ? nz : Math.sign(lz) * (s.hz + TABLE + 0.002), wx = e[0] * px + e[8] * pz + e[12], wz = e[2] * px + e[10] * pz + e[14]; if (was > 0.012) { dx = dz = 0; break; } dx = wx - x; dz = wz - z;
    }
    const here = inside(x, z), least = Math.min(NEAR, here - 0.002); if (inside(x + dx, z + dz) < least) {
      // which way the wall leans on us, asked where the step would end: well inside the room it is not felt yet
      const h = 0.02; let gx = 0, gz = 0, g = 0; for (let n = 0; n < 2 && g < 1e-4; n++) { const X = n ? x : x + dx, Z = n ? z : z + dz; gx = inside(X + h, Z) - inside(X - h, Z); gz = inside(X, Z + h) - inside(X, Z - h); g = hyp(gx, gz); } if (g > 1e-4) { gx /= g; gz /= g; const k = dx * gx + dz * gz; if (k < 0) { dx -= gx * k; dz -= gz * k; } } if (inside(x + dx, z + dz) < least - 0.004) { if (inside(x + dx, z) >= least) dz = 0; else if (inside(x, z + dz) >= least) dx = 0; else dx = dz = 0; }
      for (const f of plan.flats) if (f.stop && within(f, x + dx, z + dz) > Math.max(0.012, within(f, x, z))) { dx = dz = 0; break; }
    }
    to.x = dx; to.z = dz; return to;
  }

  // ---- 🐾 walking there by itself ---- round the table, not through it: a flood that starts at the goal and is walked down
  const trip = { on: false, x: 0, z: 0, yaw: null, pitch: null, way: [], i: 0, v: 0, t: 0, dim: 0, id: null };
  function path(gx, gz) {
    const CELL = 0.2, n = Math.min(64, Math.ceil((plan.r + 0.4) * 2 / CELL)), ox = plan.c.x - n * CELL / 2, oz = plan.c.z - n * CELL / 2, at = (x, z) => { const i = Math.round((x - ox) / CELL), j = Math.round((z - oz) / CELL); return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i; }, a = at(pose.x, pose.z), b = at(gx, gz); if (a < 0 || b < 0) return null;
    const open = new Uint8Array(n * n), far = new Float32Array(n * n).fill(1e9), next = new Int32Array(n * n).fill(-1), q = [b]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) open[j * n + i] = free_(ox + i * CELL, oz + j * CELL) ? 1 : 0; open[a] = open[b] = 1; far[b] = 0;
    while (q.length) { let m = 0; for (let i = 1; i < q.length; i++) if (far[q[i]] < far[q[m]]) m = i; const c = q[m]; q[m] = q[q.length - 1]; q.pop(); if (c === a) break; const ci = c % n, cj = c / n | 0; for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { const i = ci + di, j = cj + dj; if (!di && !dj || i < 0 || j < 0 || i >= n || j >= n) continue; const k = j * n + i; if (!open[k] || di && dj && (!open[cj * n + i] || !open[j * n + ci])) continue; const d = far[c] + (di && dj ? 1.414 : 1); if (d < far[k] - 1e-6) { if (far[k] > 1e8) q.push(k); far[k] = d; next[k] = c; } } }
    if (far[a] > 1e8) return null; const l = []; for (let c = a; c !== b && l.length < 400;) { c = next[c]; if (c < 0) return null; l.push([ox + c % n * CELL, oz + (c / n | 0) * CELL]); } if (l.length) l[l.length - 1] = [gx, gz]; else l.push([gx, gz]); return l;
  }
  const sees = (x, z, X, Z) => { const d = hyp(X - x, Z - z), n = Math.ceil(d / 0.08); for (let i = 1; i < n; i++) if (!free_(x + (X - x) * i / n, z + (Z - z) * i / n)) return false; return true; };
  function walkTo(x, z, yaw = null, pitch = null, id = null) { if (still) { kit.say('Walk there with your own feet: the goo stays where the room is', 5); return false; } survey(); const way = path(x, z); if (!way) { kit.say('There is no way there', 4); return false; } Object.assign(trip, { on: true, x, z, yaw, pitch, way, i: 0, v: 0, t: 0, id, dim: kit.calm() && !glass() ? 1e-3 : 0 }); return true; }
  function stopGoing() { if (trip.dim) canvas.style.opacity = ''; trip.on = false; trip.dim = 0; }
  /** Beside somebody, a polite metre away, with the same thing before the eyes. The free side is taken, the nearer one when both are; behind them if there is no other place. */
  function go(id) {
    const all = crowd(), q = all && all.get(id); if (!q || !q.live) return false; survey(); const p = q.pose.p, l = q.pose.look, f = hyp(l.x, l.z) > 0.15 ? Math.atan2(-l.x, -l.z) : q.pose.torso || 0; let best = 1e9, X = 0, Z = 0, d = 1;
    for (const far of [1, 1.25, 0.8]) { for (const a of [Math.PI / 2, -Math.PI / 2, 2.2, -2.2, Math.PI, 0.9, -0.9]) { const w = f - a, x = p.x - Math.sin(w) * far, z = p.z - Math.cos(w) * far; if (!free_(x, z)) continue; let crowd_ = 0; for (const o of all.values()) if (o !== q && o.live && o.role !== 'wall' && hyp(o.pose.p.x - x, o.pose.p.z - z) < 0.6) crowd_ = 9; const v = hyp(x - pose.x, z - pose.z) * 0.12 + Math.abs(Math.abs(a) - Math.PI / 2) * 2 + crowd_; if (v < best) { best = v; X = x; Z = z; d = far; } } if (best < 8) break; }
    if (best > 1e8) { kit.say('There is no room beside them', 4); return false; } offer(q); return walkTo(X, Z, f, clamp(Math.asin(clamp(l.y, -1, 1)), -0.6, 0.6), id);
  }
  /** Whoever wears a headset can be looked through. That is a second wish, so it is asked for beside the first. */
  let offered = 0, whom = null; function offer(q) { if (!q.worn || !kit.through || glass() || kit.held && kit.held()) { chip.hidden = true; return; } whom = q.id; offered = now + 7; chip.textContent = 'Through their eyes'; chip.style.setProperty('--c', kit.people.tint(q.hue)); chip.hidden = false; }
  chip.addEventListener('click', () => { chip.hidden = true; stopGoing(); if (kit.through(whom)) kit.say('Walk, and you have your own eyes again', 5); });

  function travel(dt) {
    trip.t += dt; if (trip.dim) {      // calm: no ride. Down into the dark, there, and up again
      const was = trip.dim; trip.dim = Math.min(2, was + dt / 0.18); canvas.style.opacity = String(Math.round(Math.abs(1 - trip.dim) * 50) / 50); if (was < 1 && trip.dim >= 1) { move.x = trip.x - pose.x; move.z = trip.z - pose.z; if (trip.yaw !== null) { turn.yaw = wrap(trip.yaw - pose.yaw); turn.pitch = trip.pitch - pose.pitch; } } if (trip.dim >= 2) stopGoing(); return;
    }
    const w = trip.way; while (trip.i < w.length - 1 && sees(pose.x, pose.z, w[trip.i + 1][0], w[trip.i + 1][1])) trip.i++; const a = w[trip.i], dx = a[0] - pose.x, dz = a[1] - pose.z, d = hyp(dx, dz), last = trip.i === w.length - 1; let rest_ = d; for (let i = trip.i; i < w.length - 1; i++) rest_ += hyp(w[i + 1][0] - w[i][0], w[i + 1][1] - w[i][1]);
    trip.v = Math.min(GO, trip.v + dt * 3.4, Math.max(0.12, Math.sqrt(2 * 2.4 * rest_))); if (d > 1e-4) { const k = Math.min(d, trip.v * dt) / d; stride(pose.x, pose.z, dx * k, dz * k); move.x = to.x; move.z = to.z; }
    let off = 0; if (trip.yaw !== null && !glass()) { const y = wrap(trip.yaw - pose.yaw), left = Math.max(0.25, rest_ / GO), k = 1 - Math.exp(-dt * 1.7 / left); off = Math.abs(y); turn.yaw = clamp(y * k, -2.2 * dt, 2.2 * dt); turn.pitch = (trip.pitch - pose.pitch) * k; }
    if (last && d < 0.02 && off < 0.02 || trip.t > 14 || trip.t > 1 && hyp(move.x, move.z) < 1e-5 && d > 0.02) stopGoing();
  }

  // ═════════════════════════════════════════════════════════════ 💦 one frame ═══
  let first_ = false; const legs = { x: 0, z: 0 }, neck = { x: 0, y: 0 };
  function where() {      // the eye as the last frame left it
    const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements; pose.x = e[12]; pose.y = e[13]; pose.z = e[14]; pose.yaw = hyp(e[8], e[10]) > 0.05 ? Math.atan2(e[8], e[10]) : pose.yaw; pose.pitch = Math.asin(clamp(-e[9], -1, 1)); pose.tx = 1 / (p[0] || 1); pose.ty = 1 / (p[5] || 1);
  }
  function step(dt) {
    move.x = move.z = turn.yaw = turn.pitch = 0; if (dead) return; const began = performance.now(); now += dt; if (!on) return;
    if ((slow -= dt) <= 0) {
      slow = 0.25; resize(); const a = document.activeElement; typing = !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !/^(range|checkbox|button)$/.test(a.type); const card = $('intro'), up = !glass() && !!card && !card.classList.contains('gone') && getComputedStyle(card).display !== 'none', hid = !useful() || document.hidden; if (up !== first_) { first_ = up; el.classList.toggle('first', up); slower = 0; }      /* the first card explains the thumbs, so they are there. All the rest comes after it */ if (hid !== el.hidden) { el.hidden = hid; if (hid) drop(); else slower = 0; }
      if (!el.hidden) { survey(); const l = read_(); if (glass() === pads[0].hidden || l !== liesAs) slower = 0; if ((slower -= 0.25) <= 0) { slower = 2; liesAs = l; settle(); edges(); } } if (!chip.hidden && now > offered) chip.hidden = true;
    }
    if (el.hidden) return; where(); const quick = kit.calm() ? 0.02 : 0.05;
    // 🐾 the left thumb. A soft start: half way out is a third of the pace
    { const s = read(S[0]), k = Math.pow(s.k, 1.5) * WALK, up = 1 - Math.exp(-dt / (k > hyp(legs.x, legs.z) ? quick * 1.5 : quick)); legs.x += (s.x * k - legs.x) * up; legs.z += (s.y * k - legs.z) * up; if (!k && hyp(legs.x, legs.z) < 0.015) legs.x = legs.z = 0; }
    // 👁️ the right thumb. Slow near the middle, for a look at one thing; a hand that only means to turn does not nod
    { const s = read(S[1]), k = Math.pow(s.k, 1.8), up = 1 - Math.exp(-dt / quick), nod = s.y * ss(0.12, 0.38, Math.abs(s.y)), side = s.x * ss(0.06, 0.24, Math.abs(s.x)); neck.x += (side * k * TURN - neck.x) * up; neck.y += (nod * k * TILT - neck.y) * up; if (!k && hyp(neck.x, neck.y) < 0.01) neck.x = neck.y = 0; }
    if (S[0].id >= 0 && S[0].sure || S[1].id >= 0 && S[1].sure) stopGoing();
    turn.yaw = -neck.x * dt; turn.pitch = -neck.y * dt; let fx = legs.x, fz = legs.z; const c = Math.cos(pose.yaw), n = Math.sin(pose.yaw); let dx = (c * fx + n * fz) * dt, dz = (-n * fx + c * fz) * dt; if (hold.size) drag(dt); dx += pull.x; dz += pull.z; pull.x = pull.z = 0;
    if (dx || dz) { stride(pose.x, pose.z, dx, dz); move.x = to.x; move.z = to.z; } if (trip.on) travel(dt); draw(0); draw(1); point(dt); if ((mapT -= dt) <= 0) { mapT = mapIs === 2 ? 0.033 : 0.05; chart(); } cost += (performance.now() - began - cost) * 0.03;
  }
  /** Look is lit: one finger turns the view as far as it goes, two that part bring what lies ahead nearer. */
  const pull = { x: 0, z: 0 }; function drag() {
    const k = 2.2 * pose.ty / Math.max(1, H), l = hold.size; for (const f of hold.values()) { if (f.far >= 6) { turn.yaw -= (f.x - f.lx) * k / l; turn.pitch -= (f.y - f.ly) * k / l; } f.lx = f.x; f.ly = f.y; }
    if (l === 2) { const [a, b] = [...hold.values()], d = Math.max(30, hyp(a.x - b.x, a.y - b.y)); if (pinch.d) { const g = Math.log(d / pinch.d) * 1.8; pull.x = -Math.sin(pose.yaw) * g; pull.z = -Math.cos(pose.yaw) * g; } pinch.d = d; } else pinch.d = 0;
  }
  lookB.addEventListener('click', () => { looking = !looking; lookB.setAttribute('aria-pressed', String(looking)); hold.clear(); kit.say(looking ? 'One finger turns the view now, two bring it nearer. Look again: a finger is a hand' : 'A finger is a hand on the goo again', 5); });

  // ═════════════════════════════════════════════════════════════ 🔥 whoever is out of view ═══
  let names = false;      // from four on, or when two have nearly the same colour, everybody has a number, on the large map and at the arrow. It is the hub's, so all see the same one
  const name_ = (q) => (names ? String(q.id % 100) : '');
  const lane = [{ n: 0, cols: [] }, { n: 0, cols: [] }], away = [], row_ = [];
  /** Where the arrows may stand: at the left and the right edge, under the bar, over the thumbs, beside nothing that can be pressed. Is there no height left, a second row stands further in. */
  function edges() {
    mine_.length = 0; mine_.push(...said_); if (mapIs === 2) { const x = parseFloat(el.style.getPropertyValue('--bx')), y = parseFloat(el.style.getPropertyValue('--by')), low = H < 460; mine_.push(x - (low ? 150 : 16), y, x + B, y + B + (low ? 0 : 50)); } else if (hasPlace) { const m = mapIs ? M : 48, x = side_ ? W - safe.r - 10 - M / 2 : safe.l + 10 + M / 2; mine_.push(x - m / 2, mapY, x + m / 2, mapY + m); } if (!lookB.hidden) { const x = S[1].rx - 24, y = S[1].ry - R0 - 60; mine_.push(x - 40, y, x + 48, y + 48); } for (const s of S) if (s.ok) mine_.push(s.rx - R0, s.ry - R0, s.rx + R0, s.ry + R0);
    for (let i = 0; i < 2; i++) {
      const L = lane[i]; L.n = 0; const end = Math.min(H - safe.b - 40, (S[i].ok ? S[i].ry - R0 : H - safe.b) - 32); for (let k = 0; k < 6 && k * 62 < W / 2 - 68; k++) { const x = i ? W - safe.r - 38 - k * 62 : safe.l + 38 + k * 62; let a = safe.t + 92; while (a <= end && !bare(x, a, 30, true)) a += 10; if (a > end) continue; let b = a; while (b + 10 <= end && bare(x, b + 10, 30, true)) b += 10; const c = L.cols[L.n] || (L.cols[L.n] = { x: 0, a: 0, b: 0 }); c.x = x; c.a = a; c.b = b; L.n++; }
    }
  }
  const crowded = (o) => { if (!bare(o.X, o.Y, 30, true)) return true; for (const q of away) if (q !== o && q.set && hyp(q.X - o.X, q.Y - o.Y) < 59) return true; return false; };
  function point(dt) {
    const all = crowd(); away.length = 0; if (all) { let n = 0, near = false; for (const q of all.values()) if (q.live && q.role !== 'wall') { n++; for (const o of all.values()) if (o !== q && o.live && o.role !== 'wall' && Math.abs(o.hue - q.hue - Math.round(o.hue - q.hue)) < 0.05) near = true; } names = n > 3 || near; } if (all) for (const q of all.values()) {
      if (!q.live || q.role === 'wall' || q.aside !== null && q.aside !== undefined) continue; const p = q.pose.p; if (hyp(p.x - pose.x, p.y - pose.y, p.z - pose.z) < 0.25) continue; /* whose eyes we look through is not somewhere else */ const e = camera.matrixWorldInverse.elements, x = e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12], y = e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13], z = -(e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]); let o = arrows.find((a) => a.id === q.id); const slack = o ? 0.94 : 1.04;      // it comes a little late and goes a little early, so that nothing flickers at the edge
      if (z > 0.05 && Math.abs(x / z) < pose.tx * slack && Math.abs(y / z) < pose.ty * slack) { if (o) { o.id = null; } continue; } if (!o) { o = arrows.find((a) => a.id === null); if (!o) continue; o.id = q.id; o.fresh = true; o.slot = 99; } o.live = now; away.push(o);
      let side = x < 0 ? 0 : 1; if (z < 0 && Math.abs(x) < 0.25 && !o.fresh) side = o.side; o.side = side; const flat = z > 0.05 && Math.abs(x / z) < pose.tx * 0.9, L = lane[side].cols[0]; o.flat = flat; o.set = false;      // right behind one's back both ways are the same: it stays where it was
      if (flat) { o.X = clamp((x / z / pose.tx + 1) * W / 2, safe.l + 40, W - safe.r - 40); o.Y = y > 0 ? safe.t + 96 : H - safe.b - 40; o.A = y > 0 ? -90 : 90; } else { o.X = 0; o.Y = z > 0.05 ? (1 - y / z / pose.ty) * H / 2 : L && lane[side].n ? (L.a + L.b) / 2 : 0; o.A = side ? 0 : 180; }
      o.d = hyp(p.x - pose.x, p.z - pose.z); const c = kit.people.tint(q.hue); if (c !== o.c) { o.c = c; o.b.style.setProperty('--c', c); } const nm = name_(q); if (nm !== o.n) { o.n = nm; o.name.textContent = nm; o.m = ''; }
    }
    for (const o of arrows) if (o.id !== null && o.live !== now) o.id = null; const k = kit.calm() ? 1 : 1 - Math.exp(-dt / 0.09);
    // those at the sides in order from above, as many as a row holds, then those above and below, a little further in when something is there already. Who finds no place is still on the map
    for (let i = 0; i < 2; i++) {
      row_.length = 0; for (const o of away) if (o.side === i && !o.flat) row_.push(o); row_.sort((a, b) => (Math.abs(a.Y - b.Y) > 30 ? a.Y - b.Y : a.slot - b.slot) || a.id - b.id); for (let j = 0; j < row_.length; j++) row_[j].slot = j;      /* who has a place keeps it: two behind one's back want the same one, and would change for ever */ const L = lane[i]; let n = 0; for (let k = 0; k < L.n && n < row_.length; k++) {
        const c = L.cols[k], many = Math.min(row_.length - n, Math.floor((c.b - c.a) / 60) + 1); let y = -1e9; for (let j = n; j < n + many; j++) { const o = row_[j]; o.X = c.x; y = o.Y = Math.max(clamp(o.Y, c.a, c.b), y + 60); o.set = true; } y = c.b; for (let j = n + many - 1; j >= n; j--) { row_[j].Y = Math.min(row_[j].Y, y); y = row_[j].Y - 60; } n += many; }
    }
    for (const o of away) if (o.flat) { for (let n = 0; n < 9 && !(o.set = !crowded(o)); n++) o.Y += o.A < 0 ? 24 : -24; }
    for (const o of arrows) {
      if (o.id === null || !o.set) { if (!o.b.hidden) o.b.hidden = true; if (o.id !== null) o.fresh = true; continue; } if (o.fresh || Math.abs(o.X - o.x) > W * 0.4) { o.x = o.X; o.y = o.Y; o.fresh = false; } else { o.x += (o.X - o.x) * k; o.y += (o.Y - o.y) * k; } o.b.style.transform = `translate3d(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px,0)`; if (o.a !== o.A) { o.a = o.A; o.tip.style.transform = `rotate(${o.A}deg)`; }
      const m = o.d < 9.95 ? o.d.toFixed(1) + ' m' : Math.round(o.d) + ' m', way = Math.abs(o.A) === 90 ? o.A < 0 ? 'above' : 'below' : o.side ? 'to the right' : 'to the left'; if ((m !== o.m || way !== o.way) && (!o.mt || now - o.mt > 0.2)) { o.mt = now; o.m = m; o.way = way; o.word.textContent = m; o.b.setAttribute('aria-label', `${o.n ? 'Number ' + o.n : 'Somebody'}, ${m} away, ${way}. Go there`); } if (o.b.hidden) o.b.hidden = false;
    }
  }
  for (const o of arrows) o.b.addEventListener('click', () => { if (o.id !== null) go(o.id); });

  // ═════════════════════════════════════════════════════════════ ♾️ the map ═══ what lies ahead is up, as the small maps of games have it. The large one holds still while a finger looks for its place
  let mapIs = store && store.get('map') === 0 ? 0 : 1, mapT = 0, hung = 0; const seen_ = { key: '' }, inks = [small.firstChild, big.firstChild.firstChild].map((c) => ({ c, x: c.getContext('2d'), n: 0 })), chartAt = { yaw: 0, x: 0, z: 0, k: 1, n: 0 };
  function setMap(v) { mapIs = v; html.classList.toggle('mapped', v === 2); if (v < 2 && store) store.set('map', v); small.hidden = v !== 1 || !hasPlace; big.hidden = v !== 2; jewel.hidden = v !== 0 || !hasPlace; hung = kit.calm() ? 0 : pose.yaw; seen_.key = ''; slower = 0; mapT = 0; if (v === 2) { const n = crowd() ? [...crowd().values()].filter((q) => q.live && q.role !== 'wall').length : 0; big.children[1].textContent = still ? n ? 'You are the arrow. The coloured ones are the others' : 'You are the arrow' : n ? 'Tap somebody to walk beside them, or a place on the floor' : 'You are the arrow. Tap a place on the floor to walk there'; if (kit.fold) kit.fold(); } }
  small.addEventListener('click', () => { setMap(2); shut.focus({ preventScroll: true }); }); jewel.addEventListener('click', () => setMap(1)); shut.addEventListener('click', () => setMap(1)); fold.addEventListener('click', () => setMap(0)); /* the first look at the glass shows it */
  big.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); setMap(1); } });
  function chart() {
    if (!mapIs) return; const o = inks[mapIs - 1], wide = mapIs === 2, size = wide ? B - 4 : M - 4, ratio = Math.min(3, window.devicePixelRatio || 1), n = Math.round(size * ratio), yaw = wide ? hung : kit.calm() ? 0 : pose.yaw, all = crowd(), A = kit.mods.instruments;
    let key = `${mapIs},${n},${pose.x.toFixed(2)},${pose.z.toFixed(2)},${pose.yaw.toFixed(2)},${yaw.toFixed(2)},${wins.panes.length},${pose.tx.toFixed(2)},${A && A.list ? A.list.length : 0},${trip.on},${names}`; if (all) for (const q of all.values()) if (q.live) key += `;${q.id},${q.pose.p.x.toFixed(1)},${q.pose.p.z.toFixed(1)},${q.pose.look.x.toFixed(1)},${q.pose.look.z.toFixed(1)}`; if (key === seen_.key) return; seen_.key = key;
    if (o.n !== n) { o.n = o.c.width = o.c.height = n; } const g = o.x, r = n / 2, far = plan.r > 5.5, k = chartAt.k = (r - (wide ? 16 : 5) * ratio) / Math.min(plan.r, 5.5), cx = chartAt.x = far ? pose.x : plan.c.x, cz = chartAt.z = far ? pose.z : plan.c.z, c = Math.cos(yaw), s = Math.sin(yaw), px = (x, z) => r + ((x - cx) * c - (z - cz) * s) * k, py = (x, z) => r + ((x - cx) * s + (z - cz) * c) * k, u = ratio * (wide ? 1.7 : 1); chartAt.yaw = yaw; chartAt.n = n;
    const shape = (l) => { g.beginPath(); for (let i = 0; i < l.length; i += 2) g.lineTo(px(l[i], l[i + 1]), py(l[i], l[i + 1])); g.closePath(); }; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.fillStyle = 'rgba(12,4,20,.74)'; g.beginPath(); g.arc(r, r, r, 0, TAU); g.fill(); g.save(); g.clip(); g.lineCap = g.lineJoin = 'round';
    const wet = g.createLinearGradient(0, 0, n, n); wet.addColorStop(0, '#4A12A8'); wet.addColorStop(0.55, '#7A0E84'); wet.addColorStop(1, '#103A8C'); g.fillStyle = wet; for (const l of plan.floors) { shape(l); g.fill(); }
    // 💕 what this very glass shows of the room: the cone has the angle of its picture
    { const X = px(pose.x, pose.z), Y = py(pose.x, pose.z), h = Math.atan(pose.tx), a = yaw - pose.yaw - Math.PI / 2, l = Math.max(2.4 * k, r * 0.8), f = g.createRadialGradient(X, Y, 0, X, Y, l); f.addColorStop(0, 'rgba(150,245,255,.95)'); f.addColorStop(0.5, 'rgba(18,212,255,.55)'); f.addColorStop(1, 'rgba(18,212,255,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(X, Y); g.arc(X, Y, l, a - h, a + h); g.closePath(); g.fill(); }
    for (const f of plan.flats) { shape(f.out); g.fillStyle = 'rgba(255,122,82,.42)'; g.fill(); g.strokeStyle = '#FF9A6E'; g.lineWidth = 1.2 * u; g.stroke(); }
    for (const w of plan.walls) { g.strokeStyle = w.kind === 'door' ? '#8A5AC8' : w.kind === 'window' ? '#7FE9FF' : '#E46BFF'; g.lineWidth = (w.kind === 'wall' ? 2.6 : 1.8) * u; g.beginPath(); g.moveTo(px(w.l[0], w.l[1]), py(w.l[0], w.l[1])); g.lineTo(px(w.l[2], w.l[3]), py(w.l[2], w.l[3])); g.stroke(); }
    for (const p of wins.panes) if (!p.bye && p.s) { const e = p.s.m.elements, X = p.X ?? p.x, Z = p.Z ?? p.z, x = e[0] * X + e[8] * Z + e[12], z = e[2] * X + e[10] * Z + e[14]; if (Math.abs(e[5]) > 0.7) { g.fillStyle = '#12D4FF'; g.fillRect(px(x, z) - 3 * u, py(x, z) - 3 * u, 6 * u, 6 * u); } else { const l = hyp(e[6], e[4]) || 1, hx = e[6] / l * Math.max(0.16, p.hw), hz = -e[4] / l * Math.max(0.16, p.hw); g.strokeStyle = '#0C0414'; g.lineWidth = 6.4 * u; for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(px(x - hx, z - hz), py(x - hx, z - hz)); g.lineTo(px(x + hx, z + hz), py(x + hx, z + hz)); g.stroke(); g.strokeStyle = '#12D4FF'; g.lineWidth = 3.6 * u; } } }
    if (A && A.list) for (const I of A.list) if (!I.bye && I.at) { const x = px(I.at.x, I.at.z), y = py(I.at.x, I.at.z), d = 4.6 * u; g.fillStyle = '#FFD23F'; g.strokeStyle = '#0C0414'; g.lineWidth = 1.2 * u; g.beginPath(); g.moveTo(x, y - d); g.lineTo(x + d, y); g.lineTo(x, y + d); g.lineTo(x - d, y); g.closePath(); g.fill(); g.stroke(); }
    if (trip.on) { g.strokeStyle = '#fff'; g.lineWidth = 1.6 * u; g.setLineDash([3 * u, 4 * u]); g.beginPath(); g.moveTo(px(pose.x, pose.z), py(pose.x, pose.z)); for (let i = trip.i; i < trip.way.length; i++) g.lineTo(px(...trip.way[i]), py(...trip.way[i])); g.stroke(); g.setLineDash([]); }
    if (all) for (const q of all.values()) { if (!q.live || q.role === 'wall' || q.aside !== null && q.aside !== undefined) continue; const p = q.pose.p, l = q.pose.look, w = hyp(l.x, l.z) > 0.1 ? Math.atan2(-l.x, -l.z) : q.pose.torso || 0, x = px(p.x, p.z), y = py(p.x, p.z), a = yaw - w - Math.PI / 2, tint = kit.people.tint(q.hue), z = 5 * u; g.fillStyle = tint; g.globalAlpha = 0.6; g.beginPath(); g.moveTo(x, y); g.arc(x, y, z * 3.1, a - 0.45, a + 0.45); g.closePath(); g.fill(); g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 1.5 * u; g.beginPath(); g.arc(x, y, z, 0, TAU); g.fill(); g.stroke(); if (wide && names) { g.font = `700 ${Math.round(12 * ratio)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3.5 * ratio; g.strokeStyle = '#0C0414'; const X = x + (x > r ? -1 : 1) * 16 * ratio; g.strokeText(name_(q), X, y); g.fillStyle = '#fff'; g.fillText(name_(q), X, y); } }
    { const x = px(pose.x, pose.z), y = py(pose.x, pose.z), a = yaw - pose.yaw, z = 6.4 * u; g.translate(x, y); g.rotate(a); g.fillStyle = '#fff'; g.strokeStyle = '#0C0414'; g.lineWidth = 1.6 * u; g.beginPath(); g.moveTo(0, -z * 1.15); g.lineTo(z * 0.86, z * 0.9); g.lineTo(0, z * 0.4); g.lineTo(-z * 0.86, z * 0.9); g.closePath(); g.stroke(); g.fill(); } g.restore();
  }
  /** A tap on the large map: the person under the finger, and if there is nobody, the place. */
  big.firstChild.addEventListener('click', (e) => {
    const b = inks[1].c.getBoundingClientRect(), f = chartAt.n / b.width, u = (e.clientX - b.left) * f - chartAt.n / 2, v = (e.clientY - b.top) * f - chartAt.n / 2, c = Math.cos(chartAt.yaw), s = Math.sin(chartAt.yaw), x = chartAt.x + (u * c + v * s) / chartAt.k, z = chartAt.z + (-u * s + v * c) / chartAt.k, all = crowd(); let best = 28 * f / chartAt.k, id = null; if (all) for (const q of all.values()) if (q.live && q.role !== 'wall' && (q.aside === null || q.aside === undefined)) { const d = hyp(q.pose.p.x - x, q.pose.p.z - z); if (d < best) { best = d; id = q.id; } } if (id !== null) { go(id); return; }
    survey(); let X = x, Z = z; if (!free_(X, Z)) { let near = 0.55; for (let i = 0; i < 160; i++) { const a = i * 2.4, r = 0.045 * Math.sqrt(i) * 1.1, d = r; if (d < near && free_(x + Math.cos(a) * r, z + Math.sin(a) * r)) { near = d; X = x + Math.cos(a) * r; Z = z + Math.sin(a) * r; break; } } if (near === 0.55) return; } walkTo(X, Z);
  });

  layout();
  const api = {
    get active() { return on && !dead; }, get busy() { return trip.on || hold.size > 0 || S[0].id >= 0 || S[1].id >= 0; }, get looking() { return looking; }, move, turn, foot, el, step, claim, go, drop, resize,
    shift(x, z) { foot.x += x; foot.z += z; }, view(eye, cam) { eye.add(foot); cam.add(foot); },
    /** The longer side of the glass sees about 94 degrees, the shorter one what is left: a turned phone shows everything in the same size, and nothing at the rim is drawn out as by a fish. A squarer glass needs less. */
    fov(a) { const long = Math.tan(clamp(80 + 26 * (Math.max(a, 1 / a) - 1), 80, 94) * Math.PI / 360); return 2 * Math.atan(a < 1 ? long : long / a) * 180 / Math.PI; },
    show(v) { wanted = !!v; still = v === 'map'; slow = slower = 0; liesAs = ''; if (!wanted || still) { drop(); if (!wanted) rest(); } }, maps: true,
    /** The menu has come up: the large map makes room for it. */
    shrink() { if (mapIs === 2) setMap(1); },
    /** The page calls this when a part broke: everything of it leaves the glass. */
    hide() { dead = true; html.classList.remove('mapped', 'mapleft'); gone_(); drop(); el.remove(); for (const f of listen) f(); listen.length = 0; }, free() { api.hide(); },
    get cost() { return cost; }, bench: { S, pose, plan, trip, lane, arrows, hold, read, stride, free: free_, path, setMap, walkTo, get size() { return { W, H, R0, R, B }; }, get map() { return mapIs; } },
  };
  return api;
}
