// ♾️ Spectral Shimmer · Space: puts the parts together, runs the frame, opens and closes headset sessions.
// The parts never import each other's instances; everything they need of one another is handed over here.
import * as THREE from 'three';
import { makeState, SCHEMA } from './state.js';
import { makeFilm } from './film.js';
import { makePens } from './pens.js';
import { makeMirrors } from './mirrors.js';
import { makePlaces } from './places.js';
import { makeDocks } from './docks.js';
import { makeHands } from './hands.js';
import { makeFlat } from './flat.js';
import { makeGhost } from './ghost.js';
import { PREFS } from './rig.plan.js';
import { makeLadder, share } from './ladder.js';

const query = new URLSearchParams(location.search), shell = window.GooShell, preview = !!(shell && shell.isPreview);
const $ = (id) => document.getElementById(id), canvas = $('space'), page = document.documentElement;
const coarse = matchMedia('(pointer: coarse)').matches;      // phones and tablets, and the Quest's own browser window: these start soft and sharpen
const CAPACITY = 12000;                                      // as many as fit 16-bit indices: film.js keeps some thousand slots of its own beside them

try { open(); } catch (e) { console.warn('[space]', e); page.dataset.space = 'failed'; if (shell) shell.glFail(); }

function open() {
  // where a headset may come, the context is made for its graphics chip from the start: moving it there later loses it, on a computer with two chips every time
  const wish = { alpha: true, antialias: true, depth: true, stencil: false, powerPreference: 'high-performance' }, context = navigator.xr ? canvas.getContext('webgl2', { ...wish, xrCompatible: true }) : null;
  const renderer = new THREE.WebGLRenderer({ canvas, context, ...wish });
  // three listens for a lost context itself, which the shell takes for "this toy looks after that". It does not: the tap-to-restart screen is the shell's
  canvas.__gsOwnLoss = false;
  renderer.setClearColor(0x000000, 0); renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);

  const AXIS = { hand: 1.45, screen: 1.6 };                  // how high the middle of a mandala stands: at the arm of somebody standing, in the middle of a screen
  const scene = new THREE.Scene(), rig = new THREE.Group(), paint = new THREE.Group(), camera = new THREE.PerspectiveCamera(65, 1, 0.03, 200);
  rig.name = 'player'; paint.name = 'painting'; camera.position.y = 1.6; rig.add(camera); scene.add(rig, paint);

  const still = !!(shell && shell.prefs.reducedMotion), state = makeState(), P = state.P, prefs = remembered();
  const film = makeFilm({ THREE, P, capacity: CAPACITY }), pens = makePens({ P, film }), mirrors = makeMirrors({ THREE, P });
  const places = makePlaces({ THREE, P, scene, renderer, quality: coarse ? 0 : 2, still });
  pens.still = still; mirrors.middle.y = AXIS.screen; scene.add(film.object, mirrors.frames);

  // ---- what buttons do ---- one table for the docks, the wands and the keys
  let presenting = false, passthrough = false, canVR = false, canAR = false, asking = false, before = null;
  const flip = (k, a, b) => () => { prefs[k] = prefs[k] === a ? b : a; keep(); };
  const actions = {
    undo: (stroke) => pens.undo(stroke),                     // the pens tell the film whose light has to go
    clear() { pens.clear(); film.clear(); },
    mutate: () => state.mutate(),
    recentre() { (presenting ? hands : flat).recentre(); },
    get exit() { return presenting ? leave : null; },
    get enterVR() { return canVR && !presenting ? () => enter('immersive-vr') : null; },
    get enterAR() { return canAR && !presenting ? () => enter('immersive-ar') : null; },
    seat: { now: () => prefs.seat, press: flip('seat', true, false) },
    turnStyle: { now: () => prefs.turn === 'snap' ? 'Snap' : 'Smooth', press: flip('turn', 'snap', 'smooth') },
    moveStyle: { now: () => prefs.move === 'walk' ? 'Stick' : 'Teleport', press: flip('move', 'walk', 'teleport') },
    swapHands: { now: () => prefs.lefty, press: flip('lefty', true, false) },
    vignette: { now: () => prefs.vignette, press: flip('vignette', true, false) },
    copyRecipe
  };
  function remembered() {
    const p = { ...PREFS }; let was = null; try { was = JSON.parse(localStorage.getItem('spectral.space.comfort') || 'null'); } catch { /* a private window, or somebody else's junk */ }
    for (const k of ['lefty', 'seat', 'vignette']) if (was && typeof was[k] === 'boolean') p[k] = was[k];
    if (was && ['snap', 'smooth'].includes(was.turn)) p.turn = was.turn; if (was && ['walk', 'teleport'].includes(was.move)) p.move = was.move; return p;
  }
  function keep() { try { localStorage.setItem('spectral.space.comfort', JSON.stringify(prefs)); } catch { /* then only for today */ } }
  function copyRecipe() {
    const text = JSON.stringify(state.recipe(), null, 1); $('recipe').value = text;
    const done = () => docks.say('Recipe copied'), not = () => docks.say('Recipe is in Dev');
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, not); else not();
  }

  // on a plain screen the pen paints further off than an arm reaches: the hand mirror hangs behind that, and is bigger
  const STANCE = { hand: { ...mirrors.hand.stance }, screen: { ahead: 2.05, side: 0.56, low: -0.08, size: 2.5, paint: 0.95 } }; mirrors.hand.stance = STANCE.screen;
  const docks = makeDocks({ THREE, state, actions, quality: coarse ? 0 : 2, still }); scene.add(docks.object);
  const parts = { THREE, renderer, scene, rig, camera, paint, pens, docks, mirrors, places, state, still, prefs, actions, dom: canvas };
  const hands = makeHands(parts), flat = makeFlat(parts), ghost = makeGhost(parts);
  if (preview) { docks.toggle(); docks.object.visible = false; flat.enabled = false; flat.enabled = true; }

  // ---- the window ----
  const onFlat = { camera, width: 1, height: 1, top: 62, bottom: 14 }, screen = makeLadder(coarse ? { start: 1, top: 4, bad: 1.35, good: 1.12, learns: true } : { start: 5, bad: 1.35, good: 1.12, learns: true }), headset = makeLadder({ start: 3, top: 4 });
  let ratio = 0, wide = 0, high = 0;
  function fit() {
    if (renderer.xr.isPresenting) return;                    // the canvas belongs to the headset now; three gives it back at the end
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, sharp = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2) * screen.rung.sharp;
    if (w === wide && h === high && sharp === ratio) return;
    wide = w; high = h; ratio = sharp; renderer.setPixelRatio(sharp); renderer.setSize(w, h, false);
    // an upright phone sees too little to the sides with a landscape angle: open the lens until the painting fits, but not into a fisheye
    camera.aspect = w / h; camera.fov = Math.min(80, Math.max(62, 2 * Math.atan(Math.tan(0.5) / camera.aspect) * 180 / Math.PI)); camera.updateProjectionMatrix();
    const safe = getComputedStyle($('intro')), edge = (side) => parseFloat(safe.getPropertyValue('scroll-margin-' + side)) || 0;
    onFlat.width = w; onFlat.height = h; onFlat.top = 62 + edge('top'); onFlat.bottom = 14 + edge('bottom');
  }

  // ---- 🔥 light in the room ---- two lamps at the brushes, and two slow ones that stay where the painting glows
  const tips = [], lamps = [null, null, null, null], glows = [0.9, 3.2].map((lag) => ({ lag, x: 0, y: 1.3, z: -0.9, hue: 300, power: 0 }));
  function lampsNow(dt, who) {
    who.tips(tips); ghost.tips(tips); lamps[0] = tips[0] || null; lamps[1] = tips[1] || null;
    let from = tips[0];
    for (let i = 0; i < 2; i++) {
      const g = glows[i];
      if (from) {
        const k = g.power < 0.02 ? 1 : 1 - Math.exp(-dt / g.lag); g.x += (from.x - g.x) * k; g.y += (from.y - g.y) * k; g.z += (from.z - g.z) * k;
        if (from.hue !== null) g.hue += (((from.hue - g.hue) % 360 + 540) % 360 - 180) * k;
        g.power += (0.42 - g.power) * (1 - Math.exp(-dt / g.lag));
      } else g.power *= Math.exp(-dt / (film.stats.alive ? Math.min(12, Math.max(0.5, film.life * 0.45)) : 0.3));
      lamps[2 + i] = g.power > 0.004 ? g : null; from = from && g;
    }
  }

  // ---- one frame ----
  const allowed = { copies: 1, pieces: CAPACITY, images: CAPACITY }, turned = new THREE.Matrix4(); let last = 0, time = 0, paused = false, dead = false, lastPlace = P.place, sinceStart = 0, greeted = true, frames = 0, spent = 0, shownFps = 0, gain = 1, asked = 1;
  function frame(ms, xrFrame) {
    if (dead || (paused && !presenting)) { last = ms; return; }
    const began = performance.now(), gap = (ms - last) / 1000; last = ms;
    const dt = Math.min(0.1, Math.max(0.001, gap || 0.016)); time += dt; // our own clock: a session counts its milliseconds from somewhere else
    const who = presenting ? hands : flat, ladder = presenting ? headset : screen, session = presenting ? renderer.xr.getSession() : null;
    if (P.place !== lastPlace) { lastPlace = P.place; ladder.grace(2); }
    ladder.step(gap, 1 / (session ? session.frameRate || 60 : 60)); fit();

    hands.update(dt, time, xrFrame); flat.update(dt, time);
    if (presenting && !greeted && (sinceStart += dt) > 1.1) { greeted = true; hang(STANCE.hand, hands.head); docks.summon(hands.head); if (passthrough) docks.say('Your room is the paper'); }   // the rest hands.js says
    docks.update(dt, time, { head: who.head, hands: presenting ? hands : null, flat: presenting ? null : onFlat, life: film.life });
    ghost.update(dt, { idle: preview ? 99 : who.idle, head: who.head, presenting, wide: presenting ? 2 : camera.aspect });

    paint.updateMatrixWorld(true); const e = turned.copy(paint.matrixWorld).invert().elements, l = Math.hypot(e[4], e[5], e[6]) || 1;
    pens.sky.x = e[4] / l; pens.sky.y = e[5] / l; pens.sky.z = e[6] / l;       // which way is up, for a painting that was turned
    pens.step(dt); film.step(dt, { stretch: hands.stretch });

    share(ladder.rung, P.mirror, P.mirrorFolds, allowed); film.setBudget({ segments: allowed.pieces, images: allowed.images, copies: allowed.copies });
    if (places.quality !== ladder.rung.places) places.quality = ladder.rung.places;
    mirrors.update(dt, time, who.head, film.low); lampsNow(dt, who); places.update(dt, time, { head: who.head, tips: lamps });
    film.setPassthrough(passthrough && P.place === 'room'); film.setPaint(paint.matrixWorld); const images = mirrors.copies(allowed.copies, time, who.head);
    gain += ((P.mirror === 'kaleido' && P.medium !== 'ink' && P.medium !== 'membrane' ? Math.min(1, 1.5 / Math.sqrt(images.length)) : 1) - gain) * (1 - Math.exp(-dt * 6)); film.setCopies(images, gain);
    if (presenting && xrFrame && Math.min(asked, ladder.rung.sharp) < 1) blur(xrFrame, ladder.rung.sharp);   // a view keeps the last scale it was asked for, so 1 has to be asked for too
    renderer.render(scene, camera);
    introduce(dt, who); spent += performance.now() - began; frames++; if ((shownFps += gap) > 0.5 && page.dataset.mode === 'dev') report();
    if (shownFps > 0.5) { shownFps = spent = frames = 0; }
  }
  /** The last rung: fewer pixels for each eye while the session runs, where the browser can do that. */
  function blur(xrFrame, sharp) {
    const pose = xrFrame.getViewerPose(renderer.xr.getReferenceSpace()); if (pose) for (const v of pose.views) if (v.requestViewportScale) { v.requestViewportScale(sharp); asked = sharp; }
  }
  /** The hand mirror comes before a head, on the side of the hand that paints. */
  function hang(stance, head) { mirrors.hand.stance = stance; STANCE.hand.side = Math.abs(STANCE.hand.side) * (prefs.lefty ? -1 : 1); mirrors.hand.summon(head); }

  // ---- 🌀 headset sessions ----
  async function enter(mode) {
    if (presenting || asking) return; asking = true; const ar = mode === 'immersive-ar';
    let session = null;
    try {
      session = await navigator.xr.requestSession(mode, { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'bounded-floor', 'layers'] });
      renderer.xr.setFramebufferScaleFactor(headset.level < 3 ? 0.85 : 1);
      if (ar) { before = P.place; state.set({ place: 'room' }, false); }
      await renderer.xr.setSession(session);
      if (session.updateTargetFrameRate && session.supportedFrameRates && [...session.supportedFrameRates].includes(72)) session.updateTargetFrameRate(72).catch(() => {});
    } catch (e) {
      console.warn('[space] no session:', e.message); if (session) session.end().catch(() => {}); comeBack();
      docks.say(e.name === 'NotAllowedError' ? 'The headset said no' : 'No headset answered');
    }
    asking = false;
  }
  function leave() { const s = renderer.xr.getSession(); if (s) s.end().catch(() => {}); }
  function comeBack() { if (before && P.place === 'room') state.set({ place: before }); before = null; }
  renderer.xr.addEventListener('sessionstart', () => {
    const session = renderer.xr.getSession(); presenting = true; passthrough = !!session.environmentBlendMode && session.environmentBlendMode !== 'opaque';
    mirrors.hand.stance = STANCE.hand; mirrors.middle.y = AXIS.hand; asked = 1; flat.enabled = false; ghost.stop(); hands.onSessionStart(session); places.setPassthrough(passthrough); headset.grace(3); sinceStart = 0; greeted = false; page.dataset.space = 'inside';
  });
  renderer.xr.addEventListener('sessionend', () => {
    presenting = passthrough = false; ghost.stop(); hands.onSessionEnd(); for (const id of ['left', 'right']) docks.cancel(id); places.setPassthrough(false); comeBack();
    ratio = 0; fit(); flat.enabled = true; mirrors.middle.y = AXIS.screen; hang(STANCE.screen, flat.head); screen.grace(3); page.dataset.space = 'open';
  });
  const buttons = { vr: ['enterVR', 'enterVR2'], ar: ['enterAR', 'enterAR2'] };
  async function look() {
    const can = (mode) => navigator.xr && navigator.xr.isSessionSupported ? navigator.xr.isSessionSupported(mode).catch(() => false) : Promise.resolve(false);
    [canVR, canAR] = preview ? [false, false] : await Promise.all([can('immersive-vr'), can('immersive-ar')]);
    for (const id of buttons.vr) $(id).hidden = !canVR; for (const id of buttons.ar) $(id).hidden = !canAR; page.classList.toggle('has-headset', canVR || canAR);
  }
  for (const id of buttons.vr) $(id).addEventListener('click', () => enter('immersive-vr'));
  for (const id of buttons.ar) $(id).addEventListener('click', () => enter('immersive-ar'));
  if (navigator.xr && navigator.xr.addEventListener) navigator.xr.addEventListener('devicechange', look);
  look();

  // ---- the first words ---- they go when somebody paints or opens a panel, and "?" brings them back
  let reading = preview ? 0 : 16, wanted = false;            // wanted: somebody pressed "?", so an open panel does not send them away again
  function introduce(dt, who) {
    if (reading <= 0) return;
    if (who.painting || (docks.opened.length && !wanted)) reading = Math.min(reading, 1.2);
    if (!(page.classList.contains('has-headset') && reading > 1.2)) reading -= dt;      // with a headset at hand the big buttons wait until one is touched
    if (reading <= 0 || presenting) { reading = 0; wanted = false; $('intro').classList.add('gone'); }
  }
  $('help').addEventListener('click', () => { const away = $('intro').classList.toggle('gone'); wanted = !away; reading = away ? 0 : 30; });
  if (preview) $('intro').classList.add('gone');

  // ---- dev: numbers and the recipe ----
  function report() {
    const s = film.stats, r = (presenting ? headset : screen).level;
    $('stats').textContent = `${Math.round(frames / shownFps)} fps · ${(spent / Math.max(1, frames)).toFixed(1)} ms of ours\n${s.alive} pieces of ${allowed.pieces} · ${s.copies} ${s.copies === 1 ? 'image' : 'images'}\nrung ${r} · ${renderer.info.render.calls} draws · ${Math.round(renderer.info.render.triangles / 1000)} k triangles`;
  }
  const HEARD = new Set([...SCHEMA.map((s) => s.k), 'tool', 'world', 'name', 'decay', 'symmetry', 'bloom', 'anisotropy', 'vaultDepth']);
  $('take').addEventListener('click', copyRecipe);
  $('wear').addEventListener('click', () => {
    let r = null; try { r = JSON.parse($('recipe').value); } catch { /* said below */ }
    if (!r || typeof r !== 'object' || !Object.keys(r).some((k) => HEARD.has(k))) { $('said').textContent = 'That is not a recipe.'; return; }
    const strange = Object.keys(r).filter((k) => !HEARD.has(k)).map((k) => k.slice(0, 24)), n = state.set(r).length;
    $('said').textContent = `${n} ${n === 1 ? 'knob' : 'knobs'} moved.${strange.length ? ` Not known here: ${strange.slice(0, 5).join(', ')}${strange.length > 5 ? ' and more' : ''}.` : ''}`;
  });

  // ---- coming and going ----
  addEventListener('resize', fit); canvas.addEventListener('webglcontextlost', () => { dead = true; leave(); }); canvas.__gsOwnLoss = false;
  if (shell) { shell.onPause(() => { paused = true; }); shell.onResume(() => { paused = false; screen.grace(1); }); shell.onPrefs((p) => { for (const part of [pens, places, flat, ghost, docks, hands]) part.still = p.reducedMotion; }); }
  fit(); flat.update(0.001, 0); screen.grace(4); page.dataset.space = 'open'; renderer.setAnimationLoop(frame);
  // 🔥 everything that is still hidden (mirrors, beams, bare hands, the vignette) gets its shaders now, beside the running picture: a shader made in the middle of a headset's frame is a black flash
  setTimeout(() => { if (!dead) renderer.compileAsync(scene, camera).catch(() => {}); }, preview ? 4000 : coarse ? 1500 : 700);
  if (query.get('bench') === '1') window.__space = { THREE, state, film, pens, mirrors, places, docks, hands, flat, ghost, rig, paint, renderer, camera, scene, prefs, actions, enter, ladders: { screen, headset }, allowed };
}
