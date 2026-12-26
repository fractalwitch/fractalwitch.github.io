// 🌀 Spectral Shimmer · Space. The one recipe everybody reads: tools, trails, mirrors, places, lights, worlds.
// Pure: no three.js, no DOM. Names that also exist in the flat toy mean the same thing here, but its lengths are pixels: see fromFlat().
// Lengths are metres, angles radians, times seconds.

export const DEF = Object.freeze({
  // the pen
  tool: 'streak', medium: 'light', rayWidth: 1, rayLen: 1, rayRate: 1, rayShape: 'taper', sparks: 1, gravity: 0.3, twinkle: 0.35,
  // colour
  colorLaw: 'path', hue: 300, spectral: 0.55, dispersion: 1, glow: 0.6, flicker: false,
  // 🔥 trails: how long light stays, and how it goes
  trail: 3, hold: false, trailShape: 'fade', trailBreath: 0, trailBreathRate: 0.12, trailTouch: false,
  // figures
  lissaRatio: 'auto', lissaSpeed: 1, harmDamp: 0.22, harmDrift: 0.5, jag: 0.5, branch: 0.5, holoKind: 'cycle',
  tideCurrent: 1, mycoBranch: 0.5, wellMass: 1,
  // mirrors
  mirror: 'none', mirrorFolds: 6, mirrorDepth: 0.72, mirrorSpin: 0,
  // the room
  place: 'void', light: 'midnight', lightLevel: 1, paintLight: 0.7, fog: 0.35,
  // self-playing
  autopilot: true
});

/** Every knob the docks can show. `g` is the panel it lives in. `log` sliders move in ratios, not steps. */
export const SCHEMA = Object.freeze([
  { g: 'trails', k: 'trail', label: 'Trail life', min: 0.15, max: 120, log: true, unit: 's' },
  { g: 'trails', k: 'hold', label: 'Hold forever', type: 'toggle' },
  { g: 'trails', k: 'trailShape', label: 'How it goes', type: 'select', options: [['fade', 'Fade'], ['thin', 'Thin out'], ['drift', 'Drift off'], ['cool', 'Cool down'], ['shatter', 'Shatter']] },
  { g: 'trails', k: 'trailBreath', label: 'Breathing', min: 0, max: 1, step: 0.05 },
  { g: 'trails', k: 'trailBreathRate', label: 'Breath speed', min: 0.03, max: 0.8, log: true, unit: 'Hz' },
  { g: 'trails', k: 'trailTouch', label: 'Off-hand trigger stretches time', type: 'toggle' },

  { g: 'colour', k: 'colorLaw', label: 'Colour law', type: 'select', options: [['path', 'By path'], ['angle', 'By angle'], ['speed', 'By speed'], ['gooae', 'GOOAE'], ['laser', 'Laser'], ['holo', 'Hologram'], ['thermal', 'Thermal']] },
  { g: 'colour', k: 'hue', label: 'Laser hue', min: 0, max: 360, step: 1 },
  { g: 'colour', k: 'spectral', label: 'Spectral rate', min: 0, max: 2, step: 0.05 },
  { g: 'colour', k: 'dispersion', label: 'Prism split', min: 0, max: 3, step: 0.1 },
  { g: 'colour', k: 'glow', label: 'Glow', min: 0, max: 1.5, step: 0.05 },
  { g: 'colour', k: 'medium', label: 'Medium', type: 'select', options: [['light', 'Light'], ['ink', 'Ink'], ['film', 'Dichroic film'], ['foil', 'Holo foil'], ['membrane', 'Satin membrane'], ['smoke', 'Fog memory'], ['glyph', 'Glyphs']] },
  { g: 'colour', k: 'flicker', label: 'Holo flicker', type: 'toggle' },

  { g: 'pen', k: 'rayWidth', label: 'Line width', min: 0.3, max: 3, step: 0.05 },
  { g: 'pen', k: 'rayLen', label: 'Reach', min: 0.2, max: 3, step: 0.05 },
  { g: 'pen', k: 'rayRate', label: 'Ray rate', min: 0, max: 3, step: 0.1 },
  { g: 'pen', k: 'rayShape', label: 'Ray shape', type: 'select', options: [['taper', 'Taper'], ['wedge', 'Wedge'], ['needle', 'Needle'], ['mix', 'Mix']] },
  { g: 'pen', k: 'sparks', label: 'Sparks', min: 0, max: 3, step: 0.1 },
  { g: 'pen', k: 'gravity', label: 'Gravity', min: -2, max: 4, step: 0.1 },
  { g: 'pen', k: 'twinkle', label: 'Twinkle', min: 0, max: 1, step: 0.05 },
  { g: 'pen', k: 'lissaRatio', label: 'Lissajous ratio', type: 'select', options: [['auto', 'Random'], ['1:2', '1 : 2'], ['2:3', '2 : 3'], ['3:4', '3 : 4'], ['3:5', '3 : 5'], ['5:4', '5 : 4'], ['1:3', '1 : 3']] },
  { g: 'pen', k: 'lissaSpeed', label: 'Beam speed', min: 0.1, max: 2, step: 0.05 },
  { g: 'pen', k: 'harmDamp', label: 'Pendulum decay', min: 0.05, max: 0.6, step: 0.01 },
  { g: 'pen', k: 'harmDrift', label: 'Pendulum drift', min: 0, max: 1, step: 0.05 },
  { g: 'pen', k: 'jag', label: 'Lightning jag', min: 0, max: 1, step: 0.05 },
  { g: 'pen', k: 'branch', label: 'Lightning forks', min: 0, max: 1, step: 0.05 },
  { g: 'pen', k: 'holoKind', label: 'Hologram', type: 'select', options: [['cycle', 'Cycle'], ['torus', 'Torus'], ['ico', 'Icosahedron'], ['helix', 'Helix'], ['eye', 'Eye'], ['crown', 'Crown'], ['glyph', '333'], ['star', 'Star']] },
  { g: 'pen', k: 'tideCurrent', label: 'Tide current', min: 0, max: 2, step: 0.05 },
  { g: 'pen', k: 'mycoBranch', label: 'Mycelium branching', min: 0, max: 1, step: 0.05 },
  { g: 'pen', k: 'wellMass', label: 'Well mass', min: 0.3, max: 2.5, step: 0.05 },

  { g: 'mirrors', k: 'mirror', label: 'Mirrors', type: 'select', options: [['none', 'None'], ['floor', 'Black lake'], ['twin', 'Twin'], ['quad', 'Four walls'], ['kaleido', 'Kaleidoscope'], ['corridor', 'Endless corridor'], ['hall', 'Mirror hall'], ['hand', 'Hand mirror']] },
  { g: 'mirrors', k: 'mirrorFolds', label: 'Folds', min: 2, max: 12, step: 1 },
  { g: 'mirrors', k: 'mirrorDepth', label: 'Reflectivity', min: 0.3, max: 0.95, step: 0.01 },
  { g: 'mirrors', k: 'mirrorSpin', label: 'Slow turn', min: -1, max: 1, step: 0.05 },

  { g: 'room', k: 'place', label: 'Place', type: 'select', options: [['void', 'The Void'], ['lake', 'Mirror Lake'], ['vault', 'Mirror Vault'], ['prism', 'Prism Chamber'], ['paper', 'Paper Room'], ['garden', 'Goo Garden'], ['storm', 'Storm Glass'], ['aurora', 'Aurora Shore'], ['room', 'Your Room']] },
  { g: 'room', k: 'fog', label: 'Haze', min: 0, max: 1, step: 0.05 },

  { g: 'lights', k: 'light', label: 'Lights', type: 'select', options: [['midnight', 'Midnight'], ['neon', 'Neon'], ['golden', 'Golden Hour'], ['blacklight', 'Blacklight'], ['stage', 'Stage Beams'], ['moon', 'Moonlight'], ['spectrum', 'Spectrum Drift'], ['day', 'Daylight']] },
  { g: 'lights', k: 'lightLevel', label: 'Room light', min: 0, max: 2, step: 0.05 },
  { g: 'lights', k: 'paintLight', label: 'Paint lights the room', min: 0, max: 2, step: 0.05 },

  { g: 'room', k: 'autopilot', label: 'Plays itself when idle', type: 'toggle' }
]);

export const TOOLS = Object.freeze([['streak', 'Streak'], ['burst', 'Burst'], ['halo', 'Halo'], ['coil', 'Coil'], ['comet', 'Comet'], ['lissa', 'Lissajous'], ['harmo', 'Harmonograph'],
  ['bolt', 'Lightning'], ['holo', 'Hologram'], ['tide', 'Tide'], ['bloom', 'Bloom'], ['myco', 'Mycelium'], ['warp', 'Light Well']]);

const ROSETTE = { medium: 'film', tool: 'lissa', trail: 2.2, colorLaw: 'gooae', spectral: 0.65, dispersion: 1.6, rayRate: 2, rayLen: 1.4, rayWidth: 1.8, rayShape: 'mix', sparks: 1.6,
  gravity: 1.2, twinkle: 1, lissaRatio: '5:4', lissaSpeed: 1.6, holoKind: 'ico', mirror: 'kaleido', mirrorFolds: 3, place: 'prism', light: 'neon' };
const rosette = (o) => ({ ...ROSETTE, ...o });

/** The flat toy's 28 worlds, each given a place to stand in, a light and a trail. */
export const WORLDS = Object.freeze([
  { name: 'Spectral Shimmer', p: { trail: 9, glow: 0.9 } },
  { name: 'Prism Burst', p: { tool: 'burst', colorLaw: 'angle', rayShape: 'mix', dispersion: 0.6, trail: 4, glow: 1.1, sparks: 1.4, rayLen: 1.2, rayWidth: 2, place: 'prism', light: 'midnight' } },
  { name: 'Notebook', p: { medium: 'ink', tool: 'streak', hold: true, dispersion: 0, sparks: 0.3, gravity: 0, glow: 0.2, rayLen: 0.9, place: 'paper', light: 'day' } },
  { name: 'Hologram Sim', p: { tool: 'holo', colorLaw: 'holo', dispersion: 2, flicker: true, trail: 1, glow: 0.7, sparks: 0.6, place: 'vault', light: 'blacklight' } },
  { name: 'Kaleido Mandala', p: { mirror: 'kaleido', mirrorFolds: 8, trail: 8, spectral: 1.2, glow: 0.7, sparks: 0.6, rayRate: 0.7, place: 'prism', light: 'midnight' } },
  { name: 'Laser Show', p: { tool: 'comet', colorLaw: 'laser', hue: 85, rayShape: 'needle', dispersion: 0.3, trail: 5, glow: 0.9, sparks: 0.8, place: 'storm', light: 'stage' } },
  { name: 'Serpent Coil', p: { tool: 'coil', colorLaw: 'gooae', trail: 6, sparks: 0.8, spectral: 0.8, place: 'garden', light: 'neon' } },
  { name: 'Storm Glass', p: { tool: 'bolt', trail: 1.2, glow: 0.9, dispersion: 0.8, jag: 0.55, branch: 0.7, place: 'storm', light: 'moon' } },
  { name: 'Oscilloscope', p: { tool: 'lissa', colorLaw: 'laser', hue: 135, trail: 2, glow: 1.1, dispersion: 0.25, sparks: 0.3, rayWidth: 2, place: 'void', light: 'blacklight' } },
  { name: 'Pendulum', p: { tool: 'harmo', spectral: 0.35, trail: 20, dispersion: 0.8, glow: 1, sparks: 0.3, rayWidth: 1.8, lissaSpeed: 0.6, harmDamp: 0.13, harmDrift: 0.4, place: 'lake', light: 'moon', mirror: 'floor' } },
  { name: 'Pendulum Ink', p: { medium: 'ink', tool: 'harmo', hold: true, dispersion: 0, sparks: 0, gravity: 0, glow: 0, rayWidth: 1.6, harmDamp: 0.16, harmDrift: 0.3, lissaSpeed: 0.7, place: 'paper', light: 'day' } },
  { name: 'Dichroic Sheet', p: { medium: 'film', spectral: 0.6, trail: 8, sparks: 0.8, place: 'aurora', light: 'golden' } },
  { name: 'Glyph Exposure', p: { medium: 'glyph', tool: 'comet', trail: 6, sparks: 0.8, rayWidth: 1.4, place: 'void', light: 'blacklight' } },
  { name: 'Mirror Vault', p: { tool: 'lissa', spectral: 0.9, trail: 3, rayWidth: 2.2, glow: 0.9, sparks: 0.5, mirror: 'corridor', mirrorDepth: 0.86, place: 'vault', light: 'neon' } },
  { name: 'Tide Pool', p: { tool: 'tide', colorLaw: 'speed', trail: 2.5, glow: 0.7, sparks: 1.2, dispersion: 0.6, mirror: 'floor', place: 'lake', light: 'midnight' } },
  { name: 'Light Garden', p: { tool: 'bloom', spectral: 0.5, trail: 25, glow: 0.7, rayWidth: 1.1, place: 'garden', light: 'golden' } },
  { name: 'Mycelial Night', p: { tool: 'myco', spectral: 0.4, trail: 14, mycoBranch: 0.5, place: 'garden', light: 'blacklight' } },
  { name: 'Gravity Lens', p: { tool: 'warp', trail: 8, glow: 1.1, rayWidth: 2.2, dispersion: 0.4, place: 'void', light: 'midnight' } },
  { name: 'Holo Foil', p: { medium: 'foil', tool: 'coil', spectral: 0.7, trail: 9, sparks: 0.8, place: 'vault', light: 'spectrum', mirror: 'quad' } },
  { name: 'Membrane Press', p: { medium: 'membrane', tool: 'streak', colorLaw: 'angle', trail: 12, rayWidth: 2.6, rayRate: 0.25, rayLen: 0.5, place: 'aurora', light: 'golden' } },
  { name: 'Fog Memory', p: { medium: 'smoke', tool: 'comet', spectral: 0.6, trail: 7, trailShape: 'drift', sparks: 0.8, fog: 0.7, place: 'lake', light: 'moon', mirror: 'floor' } },
  { name: 'Gooae Rosette', p: rosette({}) },
  { name: 'Rosette · Hexafoil', p: rosette({ mirrorFolds: 6 }) },
  { name: 'Rosette · Lace', p: rosette({ trail: 9, lissaSpeed: 1.1, rayWidth: 1, sparks: 0.6, dispersion: 1.2 }) },
  { name: 'Rosette · Pendulums', p: rosette({ tool: 'harmo', trail: 7, lissaSpeed: 1.2, rayWidth: 1.4, sparks: 1.2 }) },
  { name: 'Rosette · Pentafoil', p: rosette({ mirrorFolds: 5, lissaRatio: '3:5', rayWidth: 1.5 }) },
  { name: 'Rosette · Serpents', p: rosette({ tool: 'coil', trail: 4, rayWidth: 1.5, sparks: 1.5 }) },
  { name: 'Rosette · Tide', p: rosette({ tool: 'tide', trail: 3, rayWidth: 1, sparks: 1.2 }) }
]);

const BY_KEY = Object.fromEntries(SCHEMA.map((s) => [s.k, s]));
BY_KEY.tool = { k: 'tool', type: 'select', options: TOOLS };
export const knob = (k) => BY_KEY[k];

/** A value that this knob can really hold, or undefined. Recipes are pasted and stored by people: nothing in them is trusted. */
export function clean(k, v) {
  const s = BY_KEY[k];
  if (!s) return undefined;
  if (s.type === 'toggle') return typeof v === 'boolean' ? v : undefined;
  if (s.type === 'select') return s.options.some((o) => o[0] === v) ? v : undefined;
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  const c = Math.min(s.max, Math.max(s.min, v));
  return s.step >= 1 ? Math.round(c) : c;
}

/** Slider position 0..1 <-> value, for step and log sliders alike. */
export function toSlider(k, v) { const s = BY_KEY[k]; return s.log ? Math.log(v / s.min) / Math.log(s.max / s.min) : (v - s.min) / (s.max - s.min); }
export function fromSlider(k, t) {
  const s = BY_KEY[k], u = Math.min(1, Math.max(0, t));
  if (s.log) return clean(k, s.min * Math.pow(s.max / s.min, u));
  const v = s.min + u * (s.max - s.min);
  return clean(k, +(s.min + Math.round((v - s.min) / s.step) * s.step).toFixed(4));
}

/** What a knob reads as on a dock. */
export function show(k, v) {
  const s = BY_KEY[k];
  if (s.type === 'toggle') return v ? 'On' : 'Off';
  if (s.type === 'select') return (s.options.find((o) => o[0] === v) || ['', String(v)])[1];
  const n = Math.abs(v) >= 100 || s.step >= 1 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
  return s.unit ? n + ' ' + s.unit : n;
}

/**
 * A recipe of the flat toy, said in this one's words: pixels become metres, the fade per frame a life in seconds (in the ratio in which
 * its worlds were brought over), turned copies a kaleidoscope, and its vault a place to stand in. What only a sheet of glass has (scan lines, mosaic, tail) stays there.
 */
function fromFlat(r) {
  if (!['decay', 'symmetry', 'bloom', 'anisotropy'].some((k) => Object.hasOwn(r, k)) && typeof r.mirror !== 'boolean') return r;
  const n = { ...r }, is = (k) => Number.isFinite(r[k]), folds = is('symmetry') ? Math.round(r.symmetry) : 1;
  if (is('gravity')) n.gravity = r.gravity / 100;
  if (is('decay')) { n.hold = r.decay <= 0; if (r.decay > 0) n.trail = 0.25 / r.decay; }
  if (is('bloom')) n.glow = 1.08 * Math.sqrt(Math.max(0, r.bloom));
  if (folds > 1) { n.mirror = 'kaleido'; n.mirrorFolds = folds; } else if (is('symmetry') || typeof r.mirror === 'boolean') n.mirror = r.mirror === true ? 'twin' : 'none';
  if (r.medium === 'vault') { n.medium = 'light'; n.place = 'vault'; if (folds < 2) n.mirror = 'corridor'; if (is('vaultDepth')) n.mirrorDepth = r.vaultDepth; }
  return n;
}

/** makeState(random) -> the live recipe. `P` is always the same object, so parts may keep a reference to it. */
export function makeState(random = Math.random) {
  const P = { ...DEF, ...WORLDS[0].p }, hears = new Set();
  let world = 0, last = 0;                 // the world that is on, -1 for a mutant; and the last one that was put on, from which "next" counts
  /** Every knob is where world i has it. A visit to one's own room changes no world, and a knob turned back brings its name back. */
  const wears = (i) => { const p = WORLDS[i].p; return Object.keys(DEF).every((k) => k === 'autopilot' || (k === 'place' && P.place === 'room') || P[k] === (Object.hasOwn(p, k) ? p[k] : DEF[k])); };
  const tell = (keys) => { for (const fn of [...hears]) fn(keys, P); };
  function set(next, quiet) {
    const keys = []; next = fromFlat(next || {});
    for (const k of Object.keys(next)) {
      if (!Object.hasOwn(DEF, k)) continue;
      const v = clean(k, next[k]);
      if (v !== undefined && v !== P[k]) { P[k] = v; keys.push(k); }
    }
    if (keys.length && !quiet) { world = wears(last) ? last : -1; tell(keys); }
    return keys;
  }
  /** Puts on one of the WORLDS. "Your Room" stays when it is on: a world must not throw anybody out of their own room. */
  function setWorld(i) {
    const n = WORLDS.length, at = ((i % n) + n) % n, stay = P.place === 'room' ? { place: 'room' } : {};
    const keys = set({ ...DEF, ...WORLDS[at].p, ...stay, autopilot: P.autopilot }, true);
    world = last = at; tell([...keys, 'world']);
    return WORLDS[at].name;
  }
  /** The next world, or with -1 the one before: from the last that was put on, however many knobs have been turned since. */
  const nextWorld = (step = 1) => setWorld(last + step);
  const pick = (a) => a[Math.floor(random() * a.length)];
  /** A new creature. Stays inside a band that can neither blind anybody nor eat the frame rate. */
  function mutate() {
    const next = {}, r = (a, b) => a + random() * (b - a);
    for (const s of SCHEMA) {
      if (['hold', 'trailTouch', 'autopilot', 'flicker', 'place', 'medium'].includes(s.k)) continue;
      if (s.type === 'select') next[s.k] = pick(s.options)[0];
      else if (s.type === 'toggle') next[s.k] = random() < 0.3;
      else next[s.k] = fromSlider(s.k, random());
    }
    Object.assign(next, { tool: pick(TOOLS)[0], trail: r(1, 14), rayRate: r(0.3, 1.8), rayLen: r(0.5, 1.8), rayWidth: r(0.5, 1.8), sparks: r(0.2, 1.8), glow: r(0.3, 0.9), gravity: r(-0.6, 1.4),
      lissaSpeed: r(0.6, 1.6), harmDamp: r(0.12, 0.4), trailBreath: random() < 0.3 ? r(0.2, 0.8) : 0, lightLevel: r(0.5, 1.3), fog: r(0.1, 0.6), hold: false, medium: 'light' });
    if (P.place === 'paper') next.medium = 'ink';
    else if (random() < 0.45) next.medium = pick(['film', 'foil', 'membrane', 'smoke', 'glyph']);
    if (P.place !== 'room' && P.place !== 'paper') next.place = pick(['void', 'lake', 'vault', 'prism', 'garden', 'storm', 'aurora']);
    const keys = set(next, true); world = -1; tell([...keys, 'world']);
    return 'Mutant';
  }
  return { P, set, setWorld, nextWorld, mutate, get world() { return world; }, get worldName() { return world >= 0 ? WORLDS[world].name : 'Mutant'; },
    on(fn) { hears.add(fn); return () => hears.delete(fn); },
    recipe() { return { world: world >= 0 ? WORLDS[world].name : 'Mutant', ...P }; } };
}
