// 🕷️ Where everything on the docks sits, and what a ray or a fingertip is touching. Pure: no three.js, no DOM.
// A "sheet" is one curved piece of glass. Its coordinates are metres at resting distance: x from the left edge of the
// glass, y DOWN from its top. "Local" is the space of its mesh: origin in the middle of the glass, y up, +z to the reader.
import { TOOLS, WORLDS, knob, toSlider } from './state.js';

export const REST = 1.1;                 // eyes to glass
export const DOWN = 0.58;                // the bar hangs this far under the eyes: 32°, below what one paints straight ahead
export const EM = 0.0232;                // 1.2° at REST: no text on any dock is smaller
export const REACH = 0.035;              // 1.8° at REST: no target is smaller, either way
export const PANEL_W = 0.52, PAD = 0.016, HEAD = 0.062, VIEW = 0.47, GAP = 0.007;
export const RIM = { side: 0.034, top: 0.034, under: 0.062 };  // room round the glass for its glow and, below, its grab bar
export const PANELS = Object.freeze(['tools', 'colour', 'trails', 'mirrors', 'room', 'lights', 'worlds']);
export const NAMES = Object.freeze({ tools: 'Tools', colour: 'Colour', trails: 'Trails', mirrors: 'Mirrors', room: 'Room', lights: 'Lights', worlds: 'Worlds',
  undo: 'Undo', clear: 'Clear', mutate: 'Mutate', pin: 'Pin', hide: 'Hide', exit: 'Exit' });
export const TABS = Object.freeze({ tools: [['tool', 'Tools'], ['knobs', 'Knobs']], colour: [['light', 'Colour'], ['medium', 'Medium']], room: [['place', 'Places'], ['comfort', 'Comfort']] });

const IN = PANEL_W - 2 * PAD, SHOT = ['rayWidth', 'rayLen', 'rayRate', 'rayShape', 'sparks', 'gravity', 'twinkle'], FLUNG = ['sparks', 'gravity', 'twinkle'];
/** The pen's knobs that change anything for a tool, its own ones first. */
export const KNOBS = Object.freeze({
  streak: SHOT, burst: SHOT, halo: ['rayWidth', ...FLUNG], coil: ['rayWidth', 'rayLen', ...FLUNG], comet: ['rayWidth', ...FLUNG],
  lissa: ['lissaRatio', 'lissaSpeed', 'rayWidth', 'rayLen', ...FLUNG], harmo: ['harmDamp', 'harmDrift', 'lissaSpeed', 'rayWidth', 'rayLen', ...FLUNG],
  bolt: ['jag', 'branch', 'rayWidth', ...FLUNG], holo: ['holoKind', 'rayWidth', 'rayLen', ...FLUNG], tide: ['tideCurrent', 'rayWidth', 'sparks'],
  bloom: ['rayWidth', 'rayLen', ...FLUNG], myco: ['mycoBranch', 'rayWidth'], warp: ['wellMass', 'rayWidth']
});

/** Knobs that rest while something else is chosen: shown dim, still movable. */
export function idle(k, P) {
  if (k === 'hue') return P.colorLaw !== 'laser';
  if (k === 'trailBreath') return P.hold;
  if (k === 'trailBreathRate') return P.hold || P.trailBreath === 0;
  if (k === 'mirrorFolds') return P.mirror !== 'kaleido';
  if (k === 'mirrorDepth') return P.mirror === 'none';
  if (k === 'mirrorSpin') return P.mirror === 'none' || P.mirror === 'floor' || (P.mirror === 'corridor' && P.place === 'vault');       // a floor has nothing to turn about, and the vault's walls stand
  if (k === 'spectral') return ['laser', 'angle', 'speed'].includes(P.colorLaw);    // these take their colour from something else than the way
  if (k === 'dispersion') return P.medium !== 'light' && P.medium !== 'film';
  if (k === 'glow') return P.medium !== 'light' && P.medium !== 'foil';
  if (k === 'fog') return P.place === 'room';
  return false;
}

// ---- laying out ----
function flow() {
  const items = []; let y = 0;
  const put = (it) => { items.push(it); return it; };
  return {
    items, put, get y() { return y; }, skip(d) { y += d; },
    word(label) { put({ kind: 'word', id: 'word/' + label, label, x: PAD, y, w: IN, h: 0.03, s: true }); y += 0.032; },
    /** Equal cells, left to right. `make(entry, i)` gives what is special about each. */
    grid(list, cols, h, make) {
      const w = (IN - (cols - 1) * GAP) / cols;
      list.forEach((e, i) => put({ x: PAD + (i % cols) * (w + GAP), y: y + Math.floor(i / cols) * (h + GAP), w, h, s: true, ...make(e, i) }));
      y += Math.ceil(list.length / cols) * (h + GAP);
    },
    slider(k, P) { put({ kind: 'slider', id: k, k, label: knob(k).label, x: PAD, y, w: IN, h: 0.058, s: true, dim: idle(k, P) }); y += 0.062; },
    toggle(k, P) { put({ kind: 'toggle', id: k, k, label: knob(k).label, x: PAD, y, w: IN, h: 0.042, s: true, on: P[k], dim: idle(k, P), do: { flip: k } }); y += 0.048; },
    chips(k, P) {
      this.word(knob(k).label);
      const o = knob(k).options, long = Math.max(...o.map((e) => e[1].length)) * EM * 0.56 + 0.016, cols = long < (IN - 3 * GAP) / 4 ? 4 : 3;
      this.grid(o, cols, 0.038, ([v, label]) => ({ kind: 'chip', id: k + '/' + v, k, v, label, on: P[k] === v, do: { set: { [k]: v } } }));
      y += 0.004;
    }
  };
}
const choices = (f, k, P, h, art) => f.grid(knob(k).options, 3, h, ([v, label]) => ({ kind: 'tile', id: k + '/' + v, art, k, v, label, on: P[k] === v, do: { set: { [k]: v } } }));

const BODY = {
  tools(f, { P, tab }) {
    if (tab === 'knobs') { for (const k of KNOBS[P.tool]) knob(k).type === 'select' ? f.chips(k, P) : f.slider(k, P); return; }
    f.grid(TOOLS, 3, 0.078, ([v, label]) => ({ kind: 'tile', id: 'tool/' + v, art: 'tool', k: 'tool', v, label, on: P.tool === v, do: { set: { tool: v } } }));
    // thirteen tools leave two empty cells: the way to the knobs of the chosen one lives there
    const last = f.items[f.items.length - 1], w = last.w;
    f.put({ kind: 'more', id: 'tool/knobs', label: 'Its knobs', x: last.x + w + GAP, y: last.y, w: 2 * w + GAP, h: last.h, s: true, do: { tab: 'knobs' } });
  },
  colour(f, { P, tab }) {
    if (tab === 'medium') { choices(f, 'medium', P, 0.1, 'medium'); f.skip(0.004); f.slider('glow', P); f.toggle('flicker', P); return; }
    f.grid(knob('colorLaw').options, 3, 0.052, ([v, label]) => ({ kind: 'chip', id: 'colorLaw/' + v, art: 'law', k: 'colorLaw', v, label, on: P.colorLaw === v, do: { set: { colorLaw: v } } }));
    f.skip(0.004); for (const k of ['hue', 'spectral', 'dispersion', 'glow']) f.slider(k, P);
  },
  trails(f, { P }) {
    const d = 0.236, cx = PAD + d / 2, cy = d / 2;
    f.put({ kind: 'dial', id: 'trail', k: 'trail', label: 'Trail life', x: PAD, y: 0, w: d, h: d, r0: 0.074, s: true, dim: P.hold });
    f.put({ kind: 'hold', id: 'hold', k: 'hold', label: P.hold ? 'Held' : 'Hold', x: cx - 0.07, y: cy - 0.07, w: 0.14, h: 0.14, r: 0.07, s: true, on: P.hold, do: { flip: 'hold' } });
    const x = PAD + d + 0.014, w = PANEL_W - PAD - x, h = 0.0416;
    knob('trailShape').options.forEach(([v, label], i) => f.put({ kind: 'chip', id: 'trailShape/' + v, art: 'trail', k: 'trailShape', v, label, x, y: i * (h + GAP), w, h, s: true, on: P.trailShape === v, do: { set: { trailShape: v } } }));
    f.skip(d + 0.012); f.slider('trailBreath', P); f.slider('trailBreathRate', P); f.toggle('trailTouch', P);
  },
  mirrors(f, { P }) { choices(f, 'mirror', P, 0.082, 'mirror'); f.skip(0.004); for (const k of ['mirrorFolds', 'mirrorDepth', 'mirrorSpin']) f.slider(k, P); },
  room(f, { P, tab, comfort = [] }) {
    if (tab !== 'comfort') { choices(f, 'place', P, 0.108, 'place'); f.skip(0.004); f.slider('fog', P); f.toggle('autopilot', P); return; }
    for (const c of comfort.filter((e) => e.flips)) { f.put({ kind: typeof c.value === 'boolean' ? 'toggle' : 'choice', id: 'act/' + c.k, art: c.k, label: c.label, x: PAD, y: f.y, w: IN, h: 0.046, s: true, on: c.value === true, value: typeof c.value === 'string' ? c.value : '', do: { act: c.k } }); f.skip(0.052); }
    f.skip(0.004);
    f.grid(comfort.filter((e) => !e.flips), 2, 0.05, (c) => ({ kind: 'act', id: 'act/' + c.k, art: c.k, label: c.label, do: { act: c.k } }));
  },
  lights(f, { P }) { choices(f, 'light', P, 0.098, 'light'); f.skip(0.004); f.slider('lightLevel', P); f.slider('paintLight', P); },
  worlds(f, { world }) { f.grid(WORLDS, 3, 0.122, (w, i) => ({ kind: 'tile', id: 'world/' + i, art: 'world', v: i, label: w.name, on: world === i, do: { world: i } })); }
};

const grab = (w, h) => ({ kind: 'grab', id: 'grab', x: w / 2 - 0.11, y: h + 0.006, w: 0.22, h: 0.044 });

/** layout('trails', { P, world, tab, comfort, view }) -> { w, h, head, view, content, items }. Items with `s` scroll: their y starts at the top of the content.
 *  `view` caps the height of the scrolling part on low screens. */
export function layout(name, c) {
  const f = flow(), tabs = TABS[name], tab = tabs ? (tabs.some((t) => t[0] === c.tab) ? c.tab : tabs[0][0]) : null, items = [];
  BODY[name](f, { ...c, tab });
  if (tabs) { const w = (IN - 0.052) / tabs.length; tabs.forEach(([v, label], i) => items.push({ kind: 'tab', id: 'tab/' + v, label, x: PAD + i * w, y: 0.011, w: w - GAP, h: 0.042, on: v === tab, do: { tab: v } })); }
  else items.push({ kind: 'title', id: 'title', label: NAMES[name], x: PAD, y: 0.011, w: IN - 0.06, h: 0.042 });
  items.push({ kind: 'close', id: 'close', label: 'Close', x: PANEL_W - PAD - 0.042, y: 0.011, w: 0.042, h: 0.042, do: { close: name } });
  const content = f.items.reduce((m, e) => Math.max(m, e.y + e.h), 0), view = Math.min(content, c.view || VIEW), h = HEAD + view + PAD;
  return { name, tab, w: PANEL_W, h, head: HEAD, view, content, items: [...items, grab(PANEL_W, h), ...f.items] };
}

/** The pill bar: one row, or two of six for a narrow screen. A flat screen has nowhere to walk away to, so there Pin becomes Hide. */
export function barLayout({ open = [], pinned = false, rows = 1, acts = ['undo', 'clear', 'mutate', 'pin', 'exit'] } = {}) {
  const all = [...PANELS, ...acts], step = 0.086, end = 0.022, cut = rows === 1 ? 0.024 : 0, per = Math.ceil(all.length / rows), rowH = 0.088;
  const w = per * step + cut + 2 * end, h = rows * rowH + 0.012;
  const items = all.map((id, i) => {
    const col = i % per, panel = i < PANELS.length;
    return { kind: 'bar', id, art: id, label: id === 'pin' && pinned ? 'Pinned' : NAMES[id], x: end + col * step + (panel ? 0 : cut) + 0.002, y: 0.006 + Math.floor(i / per) * rowH + 0.002, w: step - 0.004, h: rowH - 0.004,
      on: panel ? open.includes(id) : id === 'pin' && pinned, do: panel ? { open: id } : id === 'pin' ? { pin: true } : id === 'hide' ? { hide: true } : { act: id } };
  });
  if (cut) items.push({ kind: 'rule', id: 'rule', x: end + PANELS.length * step + cut / 2, y: 0.024, w: 0, h: h - 0.048 });
  return { name: 'bar', w, h, head: 0, view: h, content: h, items: [...items, grab(w, h)] };
}

/** What a flat screen keeps at its edge while the dock is hidden: without a keyboard there would be no way back. */
export function handleLayout() { const w = 0.15, h = 0.056; return { name: 'handle', w, h, head: 0, view: h, content: h, items: [{ kind: 'act', id: 'dock', art: 'dock', label: 'Dock', x: 0.006, y: 0.006, w: w - 0.012, h: h - 0.012, do: { summon: true } }] }; }

/** On the wrist the same glass is worn at 40 cm, so it is drawn at WRIST scale: 0.0825 here is 3 cm for a real finger. */
export const WRIST = 0.4 / REST;
export function wristLayout({ P, last = [] }) {
  const step = 0.0825, w = 6 * step + 2 * PAD + 0.006, t = 0.0615, x0 = PAD + 0.003 + (step - t) / 2, items = [];
  items.push({ kind: 'slider', id: 'trail', k: 'trail', label: 'Trails', x: x0, y: 0.014, w: 6 * step - (step - t), h: t, dim: P.hold });
  last.slice(0, 6).forEach((c, i) => items.push({ kind: 'swatch', id: 'swatch/' + i, v: i, law: c.law, hue: c.hue, x: x0 + i * step, y: 0.014 + step, w: t, h: t, on: P.colorLaw === c.law && (c.law !== 'laser' || P.hue === c.hue),
    do: { set: c.law === 'laser' ? { colorLaw: c.law, hue: c.hue } : { colorLaw: c.law } } }));
  const wide = 2 * step - (step - t);
  [['hold', P.hold ? 'Held' : 'Hold', { flip: 'hold' }], ['undo', 'Undo', { act: 'undo' }], ['dock', 'Dock', { summon: true }]].forEach(([id, label, act], i) =>
    items.push({ kind: 'act', id, art: id, k: id === 'hold' ? 'hold' : undefined, label, x: x0 + i * 2 * step, y: 0.014 + 2 * step, w: wide, h: t, on: id === 'hold' && P.hold, do: act }));
  const h = 0.014 * 2 + 2 * step + t;
  return { name: 'wrist', w, h, head: 0, view: h, content: h, items };
}

// ---- what is touched ----
const PASSIVE = new Set(['word', 'title', 'rule']);
export const touchable = (it) => !PASSIVE.has(it.kind);
/** Where an item really is on the sheet once the content has been scrolled. */
export const sheetY = (lay, it, scroll) => it.s ? lay.head + it.y - scroll : it.y;
export const maxScroll = (lay) => Math.max(0, lay.content - lay.view);

/** The item under a point of the sheet. Gaps belong to whatever is nearest, so a trembling ray never falls between two buttons. */
export function pick(lay, x, y, scroll = 0) {
  const inView = y >= lay.head && y <= lay.head + lay.view, slack = GAP / 2 + 1e-4; let best = null, near = slack;
  for (const it of lay.items) {
    if (!touchable(it) || (it.s && !inView)) continue;
    const top = sheetY(lay, it, scroll), cx = it.x + it.w / 2, cy = top + it.h / 2;
    let d;
    if (it.kind === 'dial') { const r = Math.hypot(x - cx, y - cy); d = Math.max(it.r0 - r, r - it.w / 2, 0); }
    else if (it.r) d = Math.max(0, Math.hypot(x - cx, y - cy) - it.r);
    else d = Math.hypot(Math.max(Math.abs(x - cx) - it.w / 2, 0), Math.max(Math.abs(y - cy) - it.h / 2, 0));
    if (d < near || (d === 0 && near > 0)) { best = it; near = d; }
  }
  return best;
}
export const onGlass = (lay, x, y) => x >= 0 && x <= lay.w && y >= 0 && y <= lay.h;

/** Slider travel: the knob stops short of the row's ends, so both ends can really be reached. */
export const INSET = 0.014;
export const slideAt = (it, x) => Math.min(1, Math.max(0, (x - it.x - INSET) / (it.w - 2 * INSET)));
export const slideX = (it, t) => it.x + INSET + t * (it.w - 2 * INSET);

/** The dial is a slider bent round 270°, open at the bottom, clockwise from lower left. */
export const SWEEP = Math.PI * 1.5;
export function dialAt(it, x, y, was) {
  const a = Math.atan2(x - it.x - it.w / 2, -(y - it.y - it.h / 2));   // 0 at the top, clockwise
  const t = Math.min(1, Math.max(0, a / SWEEP + 0.5));
  return was !== undefined && Math.abs(t - was) > 0.5 ? was : t;        // crossing the gap must not throw 0.15 s to two minutes
}
export function dialXY(it, t, r) { const a = (t - 0.5) * SWEEP; return [it.x + it.w / 2 + Math.sin(a) * r, it.y + it.h / 2 - Math.cos(a) * r]; }

// ---- curved glass ----
/** Ray against a sheet bent round a vertical axis `R` in front of it (R = 0: flat). Local coordinates; only its face can be hit.
 *  Fills out.t (along the ray), out.x (along the arc) and out.y, both from the middle; false when the ray misses the whole cylinder. */
export function rayOnSheet(ox, oy, oz, dx, dy, dz, R, out) {
  if (!R) { if (dz >= -1e-6) return false; out.t = -oz / dz; if (out.t < 0) return false; out.x = ox + dx * out.t; out.y = oy + dy * out.t; return true; }
  const cz = oz - R, a = dx * dx + dz * dz, b = ox * dx + cz * dz, disc = b * b - a * (ox * ox + cz * cz - R * R);
  if (a < 1e-9 || disc < 0) return false;
  const t = (-b + Math.sqrt(disc)) / a;       // the far root leaves the cylinder, so it always meets the inner side: the face
  if (t < 0) return false;
  const th = Math.atan2(ox + dx * t, R - oz - dz * t);
  if (Math.abs(th) > 1.5) return false;
  out.t = t; out.x = th * R; out.y = oy + dy * t; return true;
}
/** A point near a sheet: out.t is its height over the face (negative = pushed through). */
export function pointOnSheet(x, y, z, R, out) {
  if (!R) { out.t = z; out.x = x; out.y = y; return true; }
  const r = Math.hypot(x, z - R), th = Math.atan2(x, R - z);
  if (Math.abs(th) > 1.5) return false;
  out.t = R - r; out.x = th * R; out.y = y; return true;
}
export const bendXY = (x, y, R) => R ? [Math.sin(x / R) * R, y, R - Math.cos(x / R) * R] : [x, y, 0];

// ---- standing in the room ----
/** A place on the sphere round the eyes: az to the right, el up, s = distance / REST. Glass there is scaled by s, so it reads the same near and far. */
export function polar(ex, ey, ez, x, y, z, out) {
  const vx = x - ex, vy = y - ey, vz = z - ez, d = Math.max(1e-4, Math.hypot(vx, vy, vz));
  out.az = Math.atan2(vx, -vz); out.el = Math.min(1.2, Math.max(-1.2, Math.asin(vy / d))); out.s = Math.min(2.6, Math.max(0.36, d / REST)); return out;
}
export const BAR_EL = -Math.asin(DOWN / REST);
export const turn = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

/** Panels stand on the bar side by side, seen from the eyes: angles from the bar's own. */
export function slots(sizes, bar) {
  const gap = 0.024, total = sizes.reduce((s, p) => s + p.w, 0) + gap * (sizes.length - 1), foot = (bar.h / 2 + 0.024 + 0.05) / REST; let x = -total / 2;
  return sizes.map((p) => { const at = { az: (x + p.w / 2) / REST, el: foot + p.h / 2 / REST }; x += p.w + gap; return at; });
}

/** Follow mode: comes along only when left well behind, then keeps coming until it is properly in front again. */
export function strayed(moving, far, yaw, rise) { return moving ? far > 0.12 || Math.abs(yaw) > 0.12 || Math.abs(rise) > 0.06 : far > 0.75 || Math.abs(yaw) > 0.96 || Math.abs(rise) > 0.32; }

/** On a flat screen of W x H pixels the docks lie on a plane `d` in front of the camera. Gives the scale k and places (metres at d, y up). */
export function flatPlan({ W, H, fov, d, bottom = 14, top = 14, sizes = [] }) {
  const mpp = 2 * d * Math.tan(fov / 2) / H, rows = W < 700 && W < H ? 2 : 1, bar = barLayout({ rows }), room = H - bottom - top, rest = bar.h + 0.05 + HEAD + PAD + 0.056 + 0.012;
  // a phone on its side is too low for whole panels: they get shorter and scroll before their text gets small
  const view = Math.min(VIEW, Math.max(0.2, room / 600 - rest)), ppm = Math.min((W - 12) / bar.w, Math.max(760, H * 0.92), room / (rest + view)), k = ppm * mpp;
  const fit = Math.max(1, Math.min(3, Math.floor((W - 12 + 0.02 * ppm) / ((PANEL_W + 0.02) * ppm)))), by = -H / 2 + bottom + (0.036 + bar.h / 2) * ppm, foot = by + (bar.h / 2 + 0.056) * ppm;
  const shown = sizes.slice(0, fit), total = shown.reduce((s, p) => s + p.w, 0) + 0.02 * (shown.length - 1); let x = -total / 2;
  return { k, ppm, rows, fit, view, bar: { x: 0, y: by * mpp }, slots: shown.map((p) => { const at = { x: (x + p.w / 2) * ppm * mpp, y: (foot + p.h / 2 * ppm) * mpp }; x += p.w + 0.02; return at; }), mpp };
}

// ---- time ----
/** How long light lives at this moment, breath and stretch included: the same law as the film's own clock. */
export function lifeNow(P, t, stretch = 1) { return P.hold ? Infinity : P.trail * stretch * (P.trailBreath ? Math.pow(2, P.trailBreath * 2.5 * Math.sin(2 * Math.PI * P.trailBreathRate * t)) : 1); }
export const lifeDial = (life) => life === Infinity ? 1 : Math.min(1, Math.max(0, toSlider('trail', Math.min(120, Math.max(0.15, life)))));
export const lifeText = (life) => life === Infinity ? '' : life >= 1e4 ? Math.round(life / 1000) + 'k' : life >= 100 ? life.toFixed(0) : life >= 1 ? life.toFixed(1) : life.toFixed(2);
