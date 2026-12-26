// 🌀 Where you stand while you paint: nine places, eight lights for each, lamps that follow the brush, and the dark breath
// between them. Each place lives in its own file and is built when somebody first goes there; this file owns what they
// share: one set of uniforms (the light), the stars, the dust, the beams, and who is on stage.

import { makeNoise } from './places/noise.js';
import { RIGS, readRig, blankRig, mixRig, copyRig } from './places/rigs.js';
import { LIGHT, FINISH, SCREEN, SCREEN_IN } from './places/glsl.js';
import { adding, makeStars, makeMotes, makeBeams, makeVeil } from './places/furniture.js';
import { place as void_ } from './places/void.js';
import { place as lake } from './places/lake.js';
import { place as vault } from './places/vault.js';
import { place as prism } from './places/prism.js';
import { place as paper } from './places/paper.js';
import { place as garden } from './places/garden.js';
import { place as storm } from './places/storm.js';
import { place as aurora } from './places/aurora.js';
import { place as room } from './places/room.js';

const PLACES = { void: void_, lake, vault, prism, paper, garden, storm, aurora, room };
const STARS = [450, 900, 1500], HALF_BREATH = 0.4, LAMPS = 4, MOST_WAIT = 4;
const smooth = (x) => x * x * (3 - 2 * x), open = (x) => Math.pow(smooth(x), 2.4), // eyes measure light in ratios: opened evenly, a white room would come as a flash
  toward = (from, to, step) => from < to ? Math.min(to, from + step) : Math.max(to, from - step);

/**
 * `still` (reduced motion) and `quality` (0..2) may be values or functions; both can also be set on the result.
 * Everything of a place is drawn before the paint (renderOrder -100..0) and its floors and walls write no depth,
 * so mirror images below the floor and behind the walls stay visible.
 */
export function makePlaces({ THREE, P, scene, renderer, quality = 2, still = false, random = Math.random }) {
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = () => new THREE.Color(0, 0, 0), cloth = makeNoise(THREE, random);
  const read = (v) => typeof v === 'function' ? v() : v, isStill = () => !!read(still), level = () => Math.max(0, Math.min(2, Math.round(read(quality) ?? 2)));
  // One light for all shaders: every material holds these same objects.
  const U = {
    uT: { value: 0 }, uBreath: { value: 0 }, uHaze: { value: 0 }, uGlow: { value: 0 }, uUv: { value: 0 }, uSpread: { value: 0 }, uFine: { value: 2 }, uHead: { value: V3(0, 1.6, 0) }, uNoise: { value: cloth.noise }, uWater: { value: cloth.water },
    cZenith: { value: C() }, cHorizon: { value: C() }, cGround: { value: C() }, cKey: { value: C() }, cRim: { value: C() }, cFill: { value: C() }, cA: { value: C() }, cB: { value: C() },
    uKeyDir: { value: V3(0, 1, 0) }, uRimDir: { value: V3(0, 1, 0) }, uOrb: { value: new THREE.Vector4() }, uLamps: { value: LAMPS },
    uLampAt: { value: Array.from({ length: LAMPS }, () => V3(0, 1, 0)) }, uLampLight: { value: Array.from({ length: LAMPS }, () => V3()) }
  };
  const object = new THREE.Group(); object.name = 'places'; scene.add(object);

  // ---------------- what places are made with ----------------
  const cover = new THREE.BufferGeometry(); cover.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const solid = (geometry, vertexShader, fragmentShader, uniforms = {}, options = {}) => {
    const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: { ...U, ...uniforms }, vertexShader: LIGHT + vertexShader, fragmentShader: LIGHT + FINISH + fragmentShader, ...options }));
    m.frustumCulled = false; return m; // rooms are all round you anyway, and three cannot see where a vertex shader puts an instance
  };
  const screen = (fragment, uniforms) => { const m = solid(cover, SCREEN, SCREEN_IN + fragment, uniforms, { depthWrite: false }); m.renderOrder = -95; return m; };
  const stars = makeStars({ THREE, U, random, count: STARS[2] }), motes = makeMotes({ THREE, U, random, count: 260 }), beams = makeBeams({ THREE, U, random }), veil = makeVeil({ THREE });
  object.add(veil.mesh, stars.mesh, motes.mesh, beams.mesh);
  const kit = { THREE, U, LIGHT, FINISH, solid, screen, adding, random, still: isStill, quality: level };

  // Lamps for things that are not ours and use three's own lit materials: wands, mirror frames.
  const sky = new THREE.HemisphereLight(0, 0, 1), key = new THREE.DirectionalLight(0, 1), rim = new THREE.DirectionalLight(0, 1), brush = [0, 1].map(() => new THREE.PointLight(0, 1, 6, 2));
  const lights = new THREE.Group(); lights.add(sky, key, key.target, rim, rim.target, ...brush); object.add(lights);

  // ---------------- who is on stage ----------------
  const built = new Map(), now = blankRig(THREE), from = blankRig(THREE);
  let to = blankRig(THREE), shown = null, wanted = PLACES[P.place] ? P.place : 'void', rig = RIGS[P.light] ? P.light : 'midnight', lit = rig, saidPlace = P.place, saidLight = P.light;
  let breath = 0, mixing = 1, clock = 0, waited = 0, passthrough = false, wheel = 0, gone = false;

  /** Builds a place if it is new and lets its shaders compile beside the running picture; `ready` says when it may be shown. */
  function prepare(name) {
    let b = built.get(name); if (b) return b;
    const made = PLACES[name].build(kit); b = { ...made, ready: false }; built.set(name, b);
    const eye = new THREE.PerspectiveCamera(70, 1, 0.05, 100); eye.position.y = 1.6; eye.updateMatrixWorld();
    const done = () => { b.ready = true; };
    if (renderer?.compileAsync) renderer.compileAsync(made.object, eye, scene).then(done, done); else done();
    return b;
  }
  const real = (name) => name === 'room' && passthrough;
  function show(name) {
    if (shown && built.has(shown)) object.remove(built.get(shown).object);
    shown = name; const b = prepare(name), p = PLACES[name], m = p.motes; object.add(b.object); b.object.visible = !real(name);
    stars.uniforms.uPond.value = p.stars.pond || 0; b.hide ? stars.uniforms.uHide.value.copy(b.hide) : stars.uniforms.uHide.value.set(0, 1, 0, 2);
    motes.mesh.geometry.instanceCount = Math.min(260, m.count); motes.uniforms.uBox.value.fromArray(m.box); motes.uniforms.uSize.value.fromArray(m.size); motes.uniforms.uWind.value.fromArray(m.wind); motes.uniforms.uMote.value.fromArray(m.look);
    b.object.traverse((o) => { if (o === b.solids || o.parent === b.solids) o.renderOrder = -97; });
    beams.uniforms.uRoof.value = p.roof || 7; api.bounds.radius = p.radius;
    lit = rig; to = readRig(THREE, rig, p.rigs); copyRig(from, to); mixing = 1; copyRig(now, to);
  }

  // ---------------- each frame ----------------
  const hsl = { h: 0, s: 0, l: 0 }, turned = C(), glow = V3(), LOOK = ['zenith', 'horizon', 'ground', 'key', 'rim', 'fill', 'a', 'b'], INTO = [U.cZenith, U.cHorizon, U.cGround, U.cKey, U.cRim, U.cFill, U.cA, U.cB];
  function shine() {
    const bright = P.lightLevel, turn = now.drift > 1e-5 ? wheel : 0;
    for (let i = 0; i < LOOK.length; i++) {
      const c = turned.copy(now[LOOK[i]]);
      if (turn) { const top = Math.max(c.r, c.g, c.b, 1e-6); c.multiplyScalar(1 / top).getHSL(hsl); c.setHSL((hsl.h + turn) % 1, hsl.s, hsl.l).multiplyScalar(top); }
      INTO[i].value.copy(c).multiplyScalar(i > 5 ? 1 : bright); // a and b are only colours, uGlow carries their strength
    }
    U.uGlow.value = now.glow * bright; U.uUv.value = now.uv; U.uSpread.value = now.spread; U.uHaze.value = P.fog; U.uKeyDir.value.copy(now.keyDir); U.uRimDir.value.copy(now.rimDir); U.uOrb.value.copy(now.orb); U.uBreath.value = open(breath); U.uT.value = clock;
    const p = PLACES[shown], away = real(shown), dim = open(breath), q = level(), night = now.stars * p.stars.level * bright * dim;
    stars.uniforms.uStars.value = night; stars.mesh.visible = !away && night > 0.01; stars.mesh.geometry.instanceCount = STARS[q];
    motes.mesh.visible = !away; motes.mesh.geometry.instanceCount = Math.round(Math.min(260, p.motes.count) * (q === 0 ? 0.5 : 1));
    beams.uniforms.uStage.value = now.beams * bright; beams.uniforms.uShafts.value = now.shafts * (p.shafts || 0); beams.mesh.visible = !away && (now.beams * bright > 0.01 || beams.uniforms.uShafts.value > 0.01); U.uLamps.value = q === 0 ? 2 : LAMPS; U.uFine.value = q;
    veil.mesh.visible = away && breath < 0.999; veil.uniforms.uVeil.value = 1 - smooth(breath);
    // in the real room we do not know its light: ours stays on through the breath, or the wands would go dark in somebody's hands
    sky.color.copy(U.cFill.value).lerp(U.cHorizon.value, 0.4); sky.groundColor.copy(U.cGround.value); sky.intensity = 1.6 * (away ? 1 : dim); key.color.copy(U.cKey.value); key.position.copy(now.keyDir).multiplyScalar(10); key.intensity = 1.4 * (away ? 1 : dim); rim.color.copy(U.cRim.value); rim.position.copy(now.rimDir).multiplyScalar(10); rim.intensity = 1.2 * (away ? 1 : dim);
  }
  function lampsAt(dt, tips) {
    for (let i = 0; i < LAMPS; i++) {
      const tip = tips && tips[i], light = U.uLampLight.value[i], at = U.uLampAt.value[i], power = tip ? Math.min(1.5, Math.max(0, tip.power || 0)) * P.paintLight : 0;
      if (power > 0) { turned.setHSL((((tip.hue || 0) / 360) % 1 + 1) % 1, tip.hue == null ? 0 : 1, tip.hue == null ? 1 : 0.56); glow.set(turned.r, turned.g, turned.b).multiplyScalar(power * 0.62); if (light.lengthSq() < 1e-6) at.copy(tip); else at.lerp(tip, 1 - Math.exp(-dt * 40)); } else glow.set(0, 0, 0);
      light.lerp(glow, 1 - Math.exp(-dt * (power > 0 ? 18 : 5))); // comes quickly, leaves like a filament
      if (i < 2) { brush[i].position.copy(at); brush[i].color.setRGB(light.x, light.y, light.z); brush[i].intensity = 2.2; }
    }
  }

  const api = {
    object, bounds: { radius: PLACES[wanted].radius }, reach: V3(0, 1.35, -0.9), U,
    get place() { return shown || wanted; }, get rig() { return rig; }, get settled() { return shown === wanted && breath >= 0.999 && mixing >= 1; }, get quality() { return level(); }, set quality(q) { quality = q; }, get still() { return isStill(); }, set still(s) { still = s; },
    /** The solid things of the place on stage (stems, boulders, crystals), should mirrors want to repeat them; null when it has none. */
    mirrorsObject() { return (shown && built.get(shown).solids) || null; },
    set(name) { if (PLACES[name]) wanted = name; },
    light(name) { if (RIGS[name]) rig = name; },
    /** On in a session that shows the real world behind us. It matters only while the place is 'room'. */
    setPassthrough(on) { if (passthrough === !!on) return; passthrough = !!on; const b = shown && built.get(shown); if (shown === 'room' && b) { b.object.visible = !passthrough; breath = 0; } },
    floor(x, z) { return Math.hypot(x, z) <= api.bounds.radius && !(shown && built.get(shown).blocks?.(x, z)) ? 0 : null; },
    update(dt, t, { head, tips } = {}) {
      if (gone) return; dt = Math.min(0.1, Math.max(0, dt || 0));
      if (P.place !== saidPlace) { saidPlace = P.place; api.set(P.place); } if (P.light !== saidLight) { saidLight = P.light; api.light(P.light); }
      const slow = isStill() ? 0.18 : 1; clock += dt * slow; wheel = (wheel + dt * slow * now.drift) % 1;
      const eye = head && (head.position || head); if (eye && Number.isFinite(eye.x)) U.uHead.value.set(eye.x, eye.y, eye.z);
      // the breath: all the way down for another place, only a dip for another light
      let goal = 1;
      if (wanted !== shown) { goal = 0; const next = prepare(wanted); waited = breath <= 0 ? waited + dt : 0; if (breath <= 0 && (next.ready || waited > MOST_WAIT)) { show(wanted); waited = 0; } }
      else if (lit !== rig) { goal = 0.5; if (breath <= 0.55) { lit = rig; copyRig(from, now); to = readRig(THREE, rig, PLACES[shown].rigs); mixing = 0; } }
      else if (mixing < 1) { mixing = Math.min(1, mixing + dt / 0.3); mixRig(now, from, to, smooth(mixing)); goal = mixing < 0.6 ? 0.5 : 1; }
      breath = toward(breath, goal, dt / HALF_BREATH);
      if (!shown) return;
      if (!real(shown)) built.get(shown).update?.(dt * slow, clock);
      lampsAt(dt, tips); shine();
    },
    dispose() {
      gone = true; scene.remove(object); const all = [object, ...[...built.values()].map((b) => b.object)], once = new Set();
      for (const o of all) o.traverse((m) => { for (const x of [m.geometry, m.material]) if (x && !once.has(x)) { once.add(x); x.dispose(); } if (m.isLight) m.dispose?.(); });
      cloth.noise.dispose(); cloth.water.dispose(); built.clear();
    }
  };
  for (const m of [stars.mesh, motes.mesh, beams.mesh]) m.visible = false;
  prepare(wanted); // comes on stage from update(), when its shaders are there
  return api;
}
