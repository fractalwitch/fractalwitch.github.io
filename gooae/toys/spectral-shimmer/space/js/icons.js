// 💕 Every picture on the docks, drawn with canvas paths: no image files, no emoji fonts, sharp at any size.
// icon() draws one-colour signs in a 24 x 24 box; picture() paints the little scenes on the tiles from the same names the recipe uses.
import { WORLDS, DEF } from './state.js';

const TAU = Math.PI * 2, { sin, cos, PI } = Math;
export const C = Object.freeze({ void: '#100817', abyss: '#25072F', night: '#171020', lime: '#E8FF65', fae: '#D9A5FF', milk: '#F4E9FF', magenta: '#F000A8', pink: '#FF4BBF', purple: '#7200C9', neon: '#B000FF', cyan: '#25D9FF', toxic: '#00F0C8', gold: '#FFCB37' });
const hsl = (h, l = 62, a = 1, s = 100) => `hsla(${((h % 360) + 360) % 360},${s}%,${l}%,${a})`;
/** The same dice every time a picture is drawn, or tiles would twitch at each redraw. */
const dice = (n) => () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 4294967296; };

// ---- paths ----
const line = (c, ...p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); };
const pl = (c, ...p) => { line(c, ...p); c.stroke(); };
const loop = (c, ...p) => { line(c, ...p); c.closePath(); };
const ring = (c, x, y, r, a = 0, b = TAU) => { c.beginPath(); c.arc(x, y, r, a, b); c.stroke(); };
const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const oval = (c, x, y, rx, ry, turn = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, TAU); };
const box = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const curve = (c, n, f) => { c.beginPath(); for (let i = 0; i <= n; i++) { const [x, y] = f(i / n); i ? c.lineTo(x, y) : c.moveTo(x, y); } };
const star = (c, x, y, r, thin = 0.28) => { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * PI / 4 - PI / 2, q = i % 2 ? r * thin : r; c.lineTo(x + cos(a) * q, y + sin(a) * q); } c.closePath(); c.fill(); };
const arrow = (c, x, y, a, s) => pl(c, x - cos(a - 0.6) * s, y - sin(a - 0.6) * s, x, y, x - cos(a + 0.6) * s, y - sin(a + 0.6) * s);

const DRAW = {
  // the bar
  tools(c) { c.lineWidth = 3; pl(c, 4.5, 19.5, 12.5, 11.5); c.lineWidth = 1.7; star(c, 16.5, 7.5, 6); star(c, 20, 16, 3); star(c, 7.5, 6, 2.6); },
  colour(c) { for (const [x, y, k] of [[12, 8.4, C.pink], [7.9, 15.4, C.cyan], [16.1, 15.4, C.lime]]) { c.globalAlpha = 0.82; c.fillStyle = k; dot(c, x, y, 5.6); } c.globalAlpha = 1; c.fillStyle = '#fff'; dot(c, 12, 13, 2.2); },
  trails(c) { dot(c, 18, 6.5, 3.4); for (const [a, w] of [[0, 2.4], [1, 1.8], [2, 1.2]]) { c.lineWidth = w; c.globalAlpha = 1 - a * 0.24; c.beginPath(); c.moveTo(14.6 + a * 1.4, 8 + a * 1.9); c.quadraticCurveTo(9 + a * 2.6, 11 + a * 1.8, 4 + a * 3.6, 17 + a * 2); c.stroke(); } c.globalAlpha = 1; },
  mirrors(c) { loop(c, 9, 5, 9, 19, 2.6, 19); c.stroke(); c.globalAlpha = 0.45; loop(c, 15, 5, 15, 19, 21.4, 19); c.fill(); c.globalAlpha = 1; loop(c, 15, 5, 15, 19, 21.4, 19); c.stroke(); for (let y = 3; y < 21; y += 4.4) pl(c, 12, y, 12, y + 2); },
  room(c) { box(c, 2.8, 4, 18.4, 16, 2.4); c.stroke(); box(c, 8, 8.4, 8, 6, 0.6); c.stroke(); pl(c, 3.6, 4.8, 8, 8.4); pl(c, 20.4, 4.8, 16, 8.4); pl(c, 3.6, 19.2, 8, 14.4); pl(c, 20.4, 19.2, 16, 14.4); },
  lights(c) { dot(c, 12, 12, 4.4); for (let i = 0; i < 8; i++) { const a = i * PI / 4, l = i % 2 ? 9 : 10.4; pl(c, 12 + cos(a) * 7, 12 + sin(a) * 7, 12 + cos(a) * l, 12 + sin(a) * l); } },
  worlds(c) { ring(c, 12, 12, 6); c.beginPath(); c.ellipse(12, 12, 11, 3.6, -0.42, -0.45 + PI * 0.13, PI * 1.02); c.stroke(); c.beginPath(); c.ellipse(12, 12, 11, 3.6, -0.42, PI * 1.02, PI * 1.12); c.stroke(); c.beginPath(); c.ellipse(12, 12, 11, 3.6, -0.42, -PI * 0.13, 0.4); c.stroke(); dot(c, 10, 9.8, 1.5); },
  undo(c) { c.beginPath(); c.moveTo(5, 9); c.lineTo(14, 9); c.arc(14, 14, 5, -PI / 2, PI / 2); c.lineTo(8, 19); c.stroke(); pl(c, 9, 4.6, 4.6, 9, 9, 13.4); },
  clear(c) { c.save(); c.translate(12.6, 10.4); c.rotate(-0.72); box(c, -7.4, -4, 14.8, 8, 2); c.stroke(); c.globalAlpha = 0.45; box(c, -7.4, -4, 6.4, 8, 2); c.fill(); c.restore(); pl(c, 10, 20.4, 20.4, 20.4); },
  mutate(c) { for (const s of [1, -1]) { curve(c, 24, (t) => [12 + s * 5.4 * sin(t * PI * 1.9 + 0.3), 2.6 + t * 18.8]); c.stroke(); } c.globalAlpha = 0.7; for (const t of [0.09, 0.27, 0.36, 0.62, 0.72, 0.9]) { const x = 5.4 * sin(t * PI * 1.9 + 0.3); pl(c, 12 - x, 2.6 + t * 18.8, 12 + x, 2.6 + t * 18.8); } c.globalAlpha = 1; },
  pin(c) { c.save(); c.translate(12, 12); c.rotate(0.6); loop(c, -3.6, -9.4, 3.6, -9.4, 2.7, -7, 2.9, -2, 6, 1.4, -6, 1.4, -2.9, -2, -2.7, -7); c.stroke(); pl(c, 0, 1.6, 0, 10); c.restore(); },
  exit(c) { c.beginPath(); c.moveTo(13, 4); c.lineTo(6.6, 4); c.quadraticCurveTo(4.6, 4, 4.6, 6); c.lineTo(4.6, 18); c.quadraticCurveTo(4.6, 20, 6.6, 20); c.lineTo(13, 20); c.stroke(); pl(c, 10, 12, 20, 12); arrow(c, 20.6, 12, 0, 5); },
  // the tools: each one a scrap of its own mark
  streak(c) { const at = (t) => [2.6 + t * 18.8, 12 - 3.6 * sin(t * TAU)]; c.lineWidth = 2.8; curve(c, 24, at); c.stroke(); c.lineWidth = 1.5; for (const [t, l, s] of [[0.07, 3, -1], [0.25, 4.4, -1], [0.46, 5.6, -1], [0.54, 5.6, 1], [0.75, 4.4, 1], [0.93, 3, 1]]) { const [x, y] = at(t), a = Math.atan2(-3.6 * TAU * cos(t * TAU), 18.8) + s * PI / 2; pl(c, x + cos(a) * 3.8, y + sin(a) * 3.8, x + cos(a) * (3.8 + l), y + sin(a) * (3.8 + l)); } },
  burst(c) { for (let i = 0; i < 14; i++) { const a = i * TAU / 14, l = 5.4 + 5.8 * Math.pow(Math.abs(cos(a)), 2.4) + (i % 2) * 1.6; c.lineWidth = i % 2 ? 1.2 : 2; pl(c, 12 + cos(a) * 3, 12 + sin(a) * 3, 12 + cos(a) * l, 12 + sin(a) * l); } dot(c, 12, 12, 1.7); },
  halo(c) { c.lineWidth = 1.4; for (const [x, y, rx, ry, a] of [[12, 12, 9.4, 6.4, -0.3], [12.4, 11.6, 8.6, 7.2, 0.5], [11.7, 12.3, 9.2, 5.6, 0.12]]) { oval(c, x, y, rx, ry, a); c.stroke(); } },
  coil(c) { curve(c, 90, (t) => [4.6 + t * 15 + 3.6 * sin(t * TAU * 3.5), 12 - 6.4 * cos(t * TAU * 3.5)]); c.stroke(); },
  comet(c) { for (let i = -2; i <= 2; i++) { c.lineWidth = 2.1 - Math.abs(i) * 0.4; c.beginPath(); c.moveTo(20, 5.4); c.bezierCurveTo(15 + i * 0.6, 6 + i * 1.6, 10 + i * 1.4, 9 + i * 2.6, 3.4 + (i + 2) * 2, 13.6 + (i + 2) * 1.9); c.stroke(); } dot(c, 19.6, 5.4, 2.7); },
  lissa(c) { c.lineWidth = 1.5; curve(c, 120, (t) => [12 + 9.4 * sin(3 * t * TAU + 0.6), 12 + 8.6 * sin(4 * t * TAU)]); c.stroke(); },
  harmo(c) { c.lineWidth = 1.15; curve(c, 260, (t) => { const k = 10.4 * Math.exp(-t * 1.1), a = t * TAU * 7, u = t * 2.2 - 0.5, x = k * cos(a), y = k * 0.42 * sin(a); return [12 + x * cos(u) - y * sin(u), 12 + x * sin(u) + y * cos(u)]; }); c.stroke(); },
  bolt(c) { loop(c, 14.4, 1.6, 4.8, 13.4, 10.8, 13.4, 8.8, 22.4, 19.4, 9.6, 12.9, 9.6); c.globalAlpha = 0.35; c.fill(); c.globalAlpha = 1; c.stroke(); },
  holo(c) { const p = [], q = []; for (let i = 0; i < 6; i++) { const a = i * PI / 3 - PI / 2; p.push(12 + cos(a) * 9.8, 12 + sin(a) * 9.8); } for (let i = 0; i < 3; i++) { const a = i * TAU / 3 - PI / 2; q.push(12 + cos(a) * 5.4, 12 + sin(a) * 5.4); } c.lineWidth = 1.4; loop(c, ...p); c.stroke(); loop(c, ...q); c.stroke(); for (let i = 0; i < 3; i++) for (const j of [i * 2 + 5, i * 2, i * 2 + 1]) { const k = j % 6; pl(c, q[i * 2], q[i * 2 + 1], p[k * 2], p[k * 2 + 1]); } },
  tide(c) { for (let i = 0; i < 3; i++) { c.lineWidth = 2 - i * 0.3; curve(c, 40, (t) => { const a = i * TAU / 3 + t * 3.5, r = 1.8 + t * 9; return [12 + cos(a) * r, 12 + sin(a) * r * 0.86]; }); c.stroke(); } dot(c, 12, 12, 1.5); dot(c, 20.6, 17.6, 1.1); dot(c, 3.6, 6.8, 1.1); },
  bloom(c) { c.lineWidth = 1.5; curve(c, 110, (t) => { const a = t * TAU, r = 7.6 * Math.abs(cos(2.5 * a)); return [12 + sin(a) * r, 8.6 - cos(a) * r]; }); c.stroke(); dot(c, 12, 8.6, 1.4); c.beginPath(); c.moveTo(12, 16); c.quadraticCurveTo(12.4, 19, 10.6, 22.6); c.stroke(); c.beginPath(); c.moveTo(11.8, 20); c.quadraticCurveTo(16, 20.4, 17.6, 17); c.quadraticCurveTo(13, 16.6, 11.8, 20); c.stroke(); },
  myco(c) { const grow = (x, y, a, l, n) => { const u = x + cos(a) * l, v = y + sin(a) * l; c.lineWidth = 0.8 + n * 0.45; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + cos(a + 0.4) * l * 0.5, y + sin(a + 0.4) * l * 0.5, u, v); c.stroke(); if (n) { grow(u, v, a - 0.55, l * 0.76, n - 1); grow(u, v, a + 0.42, l * 0.7, n - 1); } else dot(c, u, v, 1.15); }; for (let i = 0; i < 3; i++) grow(12, 13, -PI / 2 + i * TAU / 3, 4.5, 2); dot(c, 12, 13, 1.8); },
  warp(c) { dot(c, 12, 12, 3.1); c.lineWidth = 1.5; for (const [r, k] of [[5.8, 1], [8.4, 0.72], [10.8, 0.45]]) { c.globalAlpha = k; oval(c, 12, 12, r, r * 0.5, -0.35); c.stroke(); } c.globalAlpha = 1; c.beginPath(); c.moveTo(2, 4); c.bezierCurveTo(9, 4, 14, 3, 17.4, 8); c.stroke(); },
  // comfort, wrist and small signs
  seat(c) { c.beginPath(); c.moveTo(7, 3.4); c.lineTo(7, 13.4); c.lineTo(17, 13.4); c.lineTo(17, 20.6); c.stroke(); pl(c, 7, 13.4, 7, 20.6); pl(c, 20.6, 11, 20.6, 3.8); arrow(c, 20.6, 3.4, -PI / 2, 3.4); },
  turnStyle(c) { c.beginPath(); c.arc(12, 13, 7.6, PI * 0.9, PI * 1.96); c.stroke(); arrow(c, 19.8, 12.4, PI * 0.5, 4.4); dot(c, 12, 13, 2.4); },
  moveStyle(c) { for (const [x, y] of [[8, 14.4], [16, 9.4]]) { oval(c, x, y, 2.8, 4.4, 0.12); c.fill(); dot(c, x - 0.3, y + 6.4, 1.7); } },
  swapHands(c) { pl(c, 4, 8.4, 19, 8.4); arrow(c, 20, 8.4, 0, 4.6); pl(c, 20, 15.6, 5, 15.6); arrow(c, 4, 15.6, PI, 4.6); },
  vignette(c) { c.beginPath(); c.roundRect(2.8, 4.4, 18.4, 15.2, 3); c.ellipse(12, 12, 6.2, 5, 0, 0, TAU, true); c.globalAlpha = 0.5; c.fill('evenodd'); c.globalAlpha = 1; box(c, 2.8, 4.4, 18.4, 15.2, 3); c.stroke(); oval(c, 12, 12, 6.2, 5); c.stroke(); },
  recentre(c) { ring(c, 12, 12, 6.2); dot(c, 12, 12, 2); for (let i = 0; i < 4; i++) { const a = i * PI / 2; pl(c, 12 + cos(a) * 6.2, 12 + sin(a) * 6.2, 12 + cos(a) * 10.4, 12 + sin(a) * 10.4); } },
  enterVR(c) { c.beginPath(); c.moveTo(5, 6); c.lineTo(19, 6); c.quadraticCurveTo(21.6, 6, 21.6, 8.6); c.lineTo(21.6, 15); c.quadraticCurveTo(21.6, 17.8, 18.8, 17.8); c.lineTo(16.4, 17.8); c.quadraticCurveTo(15, 17.8, 14.2, 16.4); c.quadraticCurveTo(12, 12.8, 9.8, 16.4); c.quadraticCurveTo(9, 17.8, 7.6, 17.8); c.lineTo(5.2, 17.8); c.quadraticCurveTo(2.4, 17.8, 2.4, 15); c.lineTo(2.4, 8.6); c.quadraticCurveTo(2.4, 6, 5, 6); c.stroke(); dot(c, 7.6, 11, 1.8); dot(c, 16.4, 11, 1.8); },
  enterAR(c) { pl(c, 3.4, 11.4, 12, 4, 20.6, 11.4); pl(c, 5.8, 10, 5.8, 20, 18.2, 20, 18.2, 10); star(c, 12, 14.4, 4.6); },
  copyRecipe(c) { box(c, 8.4, 8.4, 12, 12, 2.4); c.stroke(); c.beginPath(); c.moveTo(5.8, 15.6); c.quadraticCurveTo(3.6, 15.6, 3.6, 13.4); c.lineTo(3.6, 5.8); c.quadraticCurveTo(3.6, 3.6, 5.8, 3.6); c.lineTo(13.4, 3.6); c.quadraticCurveTo(15.6, 3.6, 15.6, 5.8); c.stroke(); },
  hold(c) { c.lineWidth *= 1.25; curve(c, 60, (t) => { const a = t * TAU, k = 1 + sin(a) * sin(a); return [12 + 10 * cos(a) / k, 12 + 11.4 * sin(a) * cos(a) / k]; }); c.stroke(); },
  dock(c) { box(c, 2.4, 13.4, 19.2, 7, 3.5); c.stroke(); for (const x of [7, 12, 17]) dot(c, x, 16.9, 1.2); box(c, 6, 3.4, 12, 7, 1.8); c.stroke(); },
  hide(c) { box(c, 2.4, 14.4, 19.2, 6.4, 3.2); c.globalAlpha = 0.45; c.stroke(); c.globalAlpha = 1; pl(c, 12, 3, 12, 10.6); pl(c, 7.6, 6.8, 12, 11.2, 16.4, 6.8); },
  knobs(c) { for (const [y, x] of [[6, 8], [12, 16], [18, 10]]) { pl(c, 3.4, y, 20.6, y); dot(c, x, y, 2.7); } },
  close(c) { pl(c, 6, 6, 18, 18); pl(c, 18, 6, 6, 18); },
  next(c) { pl(c, 9, 5, 16, 12, 9, 19); }
};
export const ICONS = Object.freeze(Object.keys(DRAW));

/** One sign, middle at x, y, `s` high, in one colour. */
export function icon(c, name, x, y, s, colour = C.milk) {
  c.save(); c.translate(x - s / 2, y - s / 2); c.scale(s / 24, s / 24);
  c.strokeStyle = c.fillStyle = colour; c.lineWidth = 1.8; c.lineCap = c.lineJoin = 'round'; DRAW[name](c); c.restore();
}

// ---- colour laws as light ----
const GOO = [320, 282, 192, 170, 70, 45, 330];
/** The colour of a law at t (0..1) of its way. */
export function lawColour(law, t, hue = DEF.hue, a = 1) {
  if (law === 'angle') return hsl(t * 360, 60, a);
  if (law === 'speed') return hsl(280 * t, 60, a);
  if (law === 'gooae') return hsl(GOO[Math.min(6, Math.floor(t * 7))], 60, a);
  if (law === 'laser') return hsl(hue, 52 + 22 * sin(t * PI), a);
  if (law === 'holo') return hsl(Math.floor(t * 4) % 2 ? 190 : 312, 62, a);
  if (law === 'thermal') return hsl(t * 55, 45 + t * 35, a);
  return hsl(285 + t * 250, 62, a);
}
export function lawGradient(c, law, hue, x0, y0, x1, y1) {
  const g = c.createLinearGradient(x0, y0, x1, y1), hard = law === 'gooae' ? 7 : law === 'holo' ? 4 : 0;
  if (hard) for (let i = 0; i < hard; i++) { const k = lawColour(law, (i + 0.5) / hard, hue); g.addColorStop(i / hard + 0.02, k); g.addColorStop((i + 1) / hard - 0.02, k); }
  else for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, lawColour(law, i / 8, hue));
  return g;
}

/** Light as the pen lays it: wide faint glow, body, white heart. `path` traces it. */
function glowing(c, path, colour, w, heart = 0.9) {
  c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = colour;
  for (const [k, a] of [[4.6, 0.13], [2.6, 0.22], [1, 0.95]]) { c.globalAlpha = a; c.lineWidth = w * k; path(); c.stroke(); }
  if (heart) { c.globalAlpha = heart; c.strokeStyle = '#fff'; c.lineWidth = w * 0.36; path(); c.stroke(); }
  c.restore();
}
const fade = (c, x0, y0, x1, y1, ...stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((k, i) => g.addColorStop(i / (stops.length - 1), k)); return g; };
const glow = (c, x, y, r, inner, outer = 'rgba(0,0,0,0)') => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, inner); g.addColorStop(1, outer); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); };

// ---- the tiles ---- all in a box of w x h from 0,0
const SKY = { void: ['#07040f', '#2b0a45', '#07040f'], lake: ['#0a1030', '#27356e', '#070a1c'], vault: ['#12021f', '#3a0a52', '#12021f'], prism: ['#2a0b4a', '#6a2a9a', '#1b0a35'], paper: ['#f6f1e4', '#efe8d6', '#ddd4bf'],
  garden: ['#031a1c', '#0b4a42', '#0a1f14'], storm: ['#0d1024', '#3d4470', '#161a30'], aurora: ['#04061c', '#0c2b4a', '#071426'], room: ['#2a2432', '#4a4054', '#1d1824'] };
const PLACE = {
  void(c, w, h, r) { glow(c, w * 0.66, h * 0.36, h * 0.8, 'rgba(176,0,255,.5)'); glow(c, w * 0.3, h * 0.6, h * 0.6, 'rgba(37,217,255,.28)'); c.fillStyle = '#fff'; for (let i = 0; i < 46; i++) { c.globalAlpha = 0.3 + r() * 0.7; dot(c, r() * w, r() * h * 0.86, h * (0.006 + r() * 0.011)); } c.globalAlpha = 1; glowing(c, () => oval(c, w / 2, h * 0.86, w * 0.34, h * 0.075), C.fae, h * 0.016); },
  lake(c, w, h) { glow(c, w * 0.62, h * 0.3, h * 0.55, 'rgba(200,215,255,.55)'); c.fillStyle = '#f2f4ff'; dot(c, w * 0.62, h * 0.3, h * 0.12); c.fillStyle = '#05070f'; c.fillRect(0, h * 0.58, w, h); c.fillStyle = 'rgba(160,180,255,.18)'; c.fillRect(0, h * 0.55, w, h * 0.05); c.strokeStyle = '#dfe6ff'; for (let i = 0; i < 7; i++) { const y = h * (0.63 + i * 0.05), q = w * (0.16 - i * 0.012) * (1 + 0.5 * sin(i * 2.4)); c.globalAlpha = 0.9 - i * 0.1; c.lineWidth = h * 0.018; pl(c, w * 0.62 - q, y, w * 0.62 + q, y); } c.globalAlpha = 1; },
  vault(c, w, h) { for (let i = 0; i < 6; i++) { const k = Math.pow(0.68, i); c.save(); c.translate(w / 2, h / 2); c.rotate(i * 0.09); c.scale(k, k); glowing(c, () => box(c, -w * 0.46, -h * 0.44, w * 0.92, h * 0.88, h * 0.05), hsl(300 - i * 20, 62), h * 0.022, 0.6); c.restore(); } glow(c, w / 2, h / 2, h * 0.2, 'rgba(255,255,255,.7)'); },
  prism(c, w, h) { const r = dice(5); for (let i = 0; i < 9; i++) { const x = w * i / 8, k = w * 0.1; loop(c, x - k, 0, x + k * 1.4 * r(), h * (0.4 + r() * 0.4), x + k * 1.5, 0); c.fillStyle = hsl(190 + i * 24, 70, 0.22); c.fill(); loop(c, x - k * 1.4, h, x + k * r(), h * (0.35 + r() * 0.3), x + k * 1.3, h); c.fillStyle = hsl(300 - i * 26, 74, 0.2); c.fill(); } loop(c, w * 0.5, h * 0.2, w * 0.66, h * 0.72, w * 0.34, h * 0.72); c.fillStyle = 'rgba(255,255,255,.2)'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = h * 0.022; c.stroke(); glowing(c, () => line(c, 0, h * 0.6, w * 0.43, h * 0.46), '#fff', h * 0.014, 0); for (let i = 0; i < 6; i++) glowing(c, () => line(c, w * 0.58, h * 0.46, w, h * (0.34 + i * 0.09)), hsl(i * 52), h * 0.02, 0); },
  paper(c, w, h) { c.strokeStyle = 'rgba(60,90,190,.4)'; c.lineWidth = h * 0.012; for (let y = 0.2; y < 1; y += 0.15) pl(c, 0, h * y, w, h * y); c.strokeStyle = 'rgba(230,40,90,.6)'; pl(c, w * 0.17, 0, w * 0.17, h); c.strokeStyle = '#1c1a40'; c.lineCap = 'round'; c.lineWidth = h * 0.035; curve(c, 90, (t) => [w * (0.28 + t * 0.56) + h * 0.12 * sin(t * TAU * 4), h * 0.52 - h * 0.2 * cos(t * TAU * 4) * (1 - t * 0.3)]); c.stroke(); },
  garden(c, w, h, r) { for (const [x, y, q, k] of [[0.2, 0.42, 0.2, 165], [0.52, 0.26, 0.27, 300], [0.82, 0.5, 0.19, 190], [0.36, 0.68, 0.12, 60], [0.68, 0.74, 0.1, 320]]) { const X = w * x, Y = h * y, R = h * q; c.strokeStyle = hsl(k, 34, 0.9, 70); c.lineWidth = R * 0.34; c.beginPath(); c.moveTo(X, Y); c.quadraticCurveTo(X + R * 0.4, h * 0.8, X - R * 0.1, h * 1.05); c.stroke(); glow(c, X, Y, R * 2, hsl(k, 60, 0.42)); c.fillStyle = fade(c, 0, Y - R, 0, Y + R * 0.4, hsl(k, 82), hsl(k, 46)); c.beginPath(); c.ellipse(X, Y, R, R * 0.86, 0, PI, TAU); c.quadraticCurveTo(X, Y + R * 0.42, X - R, Y); c.fill(); c.fillStyle = 'rgba(255,255,255,.8)'; dot(c, X - R * 0.36, Y - R * 0.42, R * 0.13); } c.fillStyle = C.lime; for (let i = 0; i < 16; i++) { c.globalAlpha = 0.4 + r() * 0.6; dot(c, r() * w, r() * h, h * 0.012); } c.globalAlpha = 1; },
  storm(c, w, h, r) { for (let i = 0; i < 12; i++) { const x = r() * w, y = h * r() * 0.42; glow(c, x, y, h * (0.24 + r() * 0.2), `rgba(${120 + r() * 60},${125 + r() * 50},190,.34)`); } glowing(c, () => line(c, w * 0.66, h * 0.24, w * 0.58, h * 0.42, w * 0.65, h * 0.48, w * 0.55, h * 0.78), '#bcd0ff', h * 0.022); glowing(c, () => { c.beginPath(); c.arc(w / 2, h * 1.02, h * 0.86, PI, TAU); }, 'rgba(150,200,255,.5)', h * 0.016, 0.3); for (const a of [0.3, 0.7]) glowing(c, () => { c.beginPath(); c.ellipse(w / 2, h * 1.02, h * 0.86 * Math.abs(cos(a * PI)), h * 0.86, 0, PI, TAU); }, 'rgba(150,200,255,.28)', h * 0.01, 0); },
  aurora(c, w, h, r) { c.fillStyle = '#fff'; for (let i = 0; i < 20; i++) { c.globalAlpha = r() * 0.8; dot(c, r() * w, r() * h * 0.6, h * 0.008); } c.globalAlpha = 1; c.save(); c.globalCompositeOperation = 'lighter'; for (let b = 0; b < 2; b++) for (let i = 0; i < 60; i++) { const t = i / 59, x = w * t, y = h * (0.5 - b * 0.12 + 0.09 * sin(t * 7 + b * 2)), l = h * (0.3 + 0.13 * sin(t * 17 + b)); c.fillStyle = fade(c, 0, y - l, 0, y, 'rgba(176,0,255,0)', b ? 'rgba(200,60,255,.22)' : 'rgba(60,160,255,.2)', b ? 'rgba(37,217,255,.42)' : 'rgba(0,240,170,.6)'); c.fillRect(x, y - l, w / 56, l); } c.restore(); c.fillStyle = '#02040c'; c.beginPath(); c.moveTo(0, h * 0.74); c.lineTo(w * 0.2, h * 0.64); c.lineTo(w * 0.42, h * 0.75); c.lineTo(w * 0.7, h * 0.61); c.lineTo(w, h * 0.74); c.lineTo(w, h); c.lineTo(0, h); c.fill(); c.fillStyle = 'rgba(0,240,170,.2)'; c.fillRect(0, h * 0.8, w, h * 0.05); },
  room(c, w, h) { c.fillStyle = '#6b5a48'; loop(c, 0, h, w * 0.2, h * 0.7, w * 0.8, h * 0.7, w, h); c.fill(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = h * 0.014; pl(c, w * 0.2, 0, w * 0.2, h * 0.7, w * 0.8, h * 0.7, w * 0.8, 0); c.fillStyle = fade(c, 0, h * 0.12, 0, h * 0.44, '#9fd0ff', '#ffe2b0'); c.fillRect(w * 0.29, h * 0.12, w * 0.17, h * 0.3); c.strokeStyle = '#2a2432'; pl(c, w * 0.375, h * 0.12, w * 0.375, h * 0.42); c.fillStyle = '#8c6f9e'; box(c, w * 0.5, h * 0.52, w * 0.26, h * 0.22, h * 0.05); c.fill(); box(c, w * 0.47, h * 0.62, w * 0.32, h * 0.16, h * 0.05); c.fill(); glowing(c, () => curve(c, 40, (t) => [w * (0.12 + t * 0.7), h * (0.6 - 0.26 * sin(t * 6.5) * (1 - t * 0.4))]), C.pink, h * 0.028); }
};
const LIGHT = { // sky top, sky low, floor, key light: colour and where it hangs
  midnight: ['#05030f', '#1d1046', '#0b0620', '#8f7bff', 0.5, 0.3], neon: ['#1a0030', '#7a0a8c', '#0a2c40', '#ff2fc0', 0.28, 0.42], golden: ['#6a2a5a', '#ffb347', '#7a3a20', '#fff0b8', 0.5, 0.62], blacklight: ['#070016', '#2a00a0', '#10003c', '#7a3cff', 0.5, 0.36],
  stage: ['#050308', '#170a22', '#1c1024', '#ffffff', 0.5, 0.1], moon: ['#0c1530', '#4a66a0', '#14203c', '#eaf2ff', 0.7, 0.28], spectrum: ['#200a40', '#4a2080', '#1a1030', '#ffffff', 0.5, 0.4], day: ['#4aa8f0', '#d8f0ff', '#c8b890', '#fffbe0', 0.7, 0.26]
};
function light(c, v, w, h) {
  const [top, low, floor, key, x, y] = LIGHT[v], X = w * x, Y = h * y;
  c.fillStyle = v === 'spectrum' ? lawGradient(c, 'angle', 0, 0, 0, w, 0) : fade(c, 0, 0, 0, h * 0.7, top, low); c.fillRect(0, 0, w, h);
  c.fillStyle = floor; c.fillRect(0, h * 0.7, w, h * 0.3);
  if (v === 'stage') { c.save(); c.globalCompositeOperation = 'lighter'; for (const [a, b, k] of [[0.18, 0.44, C.magenta], [0.5, 0.5, C.cyan], [0.82, 0.58, C.gold]]) { c.fillStyle = fade(c, 0, 0, 0, h * 0.86, k, 'rgba(0,0,0,0)'); c.globalAlpha = 0.85; loop(c, w * a - w * 0.02, 0, w * a + w * 0.02, 0, w * b + w * 0.17, h * 0.88, w * b - w * 0.17, h * 0.88); c.fill(); } c.restore(); }
  else if (v === 'neon') { for (const [a, k] of [[0.2, C.magenta], [0.8, C.cyan]]) { glow(c, w * a, h * 0.36, h * 0.6, k === C.cyan ? 'rgba(37,217,255,.5)' : 'rgba(240,0,168,.55)'); glowing(c, () => line(c, w * a, h * 0.12, w * a, h * 0.62), k, h * 0.04); } }
  else if (v === 'blacklight') { glow(c, w / 2, h * 0.2, h * 0.9, 'rgba(110,50,255,.75)'); glowing(c, () => line(c, w * 0.26, h * 0.15, w * 0.74, h * 0.15), '#7a3cff', h * 0.045); c.fillStyle = C.lime; for (const [a, b] of [[0.2, 0.5], [0.8, 0.44], [0.36, 0.58], [0.66, 0.6]]) dot(c, w * a, h * b, h * 0.022); }
  else { glow(c, X, Y, h * 0.75, v === 'midnight' ? 'rgba(120,90,255,.4)' : 'rgba(255,250,225,.62)'); if (v !== 'spectrum' && v !== 'midnight') { c.fillStyle = key; dot(c, X, Y, h * (v === 'golden' ? 0.17 : 0.11)); if (v === 'golden') { c.fillStyle = floor; c.fillRect(0, h * 0.7, w, h * 0.3); } } if (v === 'midnight') { c.fillStyle = '#fff'; const r = dice(9); for (let i = 0; i < 16; i++) { c.globalAlpha = 0.4 + r() * 0.6; dot(c, r() * w, r() * h * 0.6, h * 0.011); } c.globalAlpha = 1; } }
  // the same milky ball stands under every rig, so what differs is the light
  const bx = w / 2, by = h * 0.64, R = h * 0.17; c.fillStyle = 'rgba(0,0,0,.4)'; oval(c, bx, by + R, R * 1.2, R * 0.24); c.fill();
  const g = c.createRadialGradient(bx + (X - bx) * 0.12, by - R * 0.5, 0, bx, by, R * 1.1), two = v === 'neon'; g.addColorStop(0, two ? '#ffd0f4' : key); g.addColorStop(0.45, two ? C.magenta : v === 'midnight' ? '#5a48c8' : v === 'blacklight' ? '#6a30ff' : low); g.addColorStop(1, two ? '#0a5a78' : top); c.fillStyle = v === 'spectrum' ? lawGradient(c, 'path', 0, bx - R, by - R, bx + R, by + R) : g; dot(c, bx, by, R);
}

const wave = (c, w, h, a = 0.2, k = 1) => () => curve(c, 48, (t) => [w * (0.12 + t * 0.76), h * (0.5 - a * sin(t * TAU * k))]);
const MEDIUM = {
  light(c, w, h) { glowing(c, wave(c, w, h), lawGradient(c, 'path', 0, 0, 0, w, 0), h * 0.09); },
  ink(c, w, h) { c.fillStyle = '#f1eee4'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(60,90,190,.25)'; for (let y = 0.2; y < 1; y += 0.2) c.fillRect(0, h * y, w, h * 0.012); c.strokeStyle = '#1c1a40'; c.lineCap = 'round'; for (const [q, a] of [[0.16, 0.14], [0.085, 0.95]]) { c.globalAlpha = a; c.lineWidth = h * q; wave(c, w, h)(); c.stroke(); } c.globalAlpha = 1; c.fillStyle = '#1c1a40'; dot(c, w * 0.78, h * 0.24, h * 0.035); dot(c, w * 0.85, h * 0.36, h * 0.018); },
  film(c, w, h) { for (const [d, a] of [[0.16, 0.35], [0, 1]]) { c.save(); c.translate(0, h * d); c.globalAlpha = a; c.lineCap = 'butt'; c.lineWidth = h * 0.34; c.strokeStyle = fade(c, 0, 0, w, h * 0.3, '#25d9ff', '#b000ff', '#ff4bbf', '#ffcb37', '#00f0c8', '#25d9ff'); wave(c, w, h, 0.13)(); c.stroke(); c.lineWidth = h * 0.03; c.strokeStyle = 'rgba(255,255,255,.7)'; c.translate(0, -h * 0.12); wave(c, w, h, 0.13)(); c.stroke(); c.restore(); } },
  foil(c, w, h) { const r = dice(12); for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) for (const s of [0, 1]) { const x = w * i / 9, y = h * j / 5, a = w / 9, b = h / 5; s ? loop(c, x, y, x + a, y, x, y + b) : loop(c, x + a, y, x + a, y + b, x, y + b); c.fillStyle = hsl(i * 34 + j * 40 + s * 46 + r() * 30, 48 + r() * 34, 1, 80); c.fill(); } glow(c, w * 0.3, h * 0.3, h * 0.4, 'rgba(255,255,255,.8)'); c.fillStyle = '#fff'; star(c, w * 0.72, h * 0.6, h * 0.2, 0.14); star(c, w * 0.3, h * 0.3, h * 0.16, 0.14); },
  membrane(c, w, h) { c.lineCap = 'round'; for (const [k, q, dy] of [['#5a0a6e', 0.42, 0.03], ['#b0349e', 0.36, 0], ['#f06ac8', 0.24, -0.04], ['#ffc4ec', 0.1, -0.09], ['#fff', 0.035, -0.105]]) { c.save(); c.translate(0, h * dy); c.strokeStyle = k; c.lineWidth = h * q; wave(c, w, h, 0.14)(); c.stroke(); c.restore(); } },
  smoke(c, w, h) { const r = dice(3); c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 40; i++) { const t = i / 39, x = w * (0.12 + t * 0.76), y = h * (0.56 - 0.18 * sin(t * TAU)); glow(c, x + (r() - 0.5) * h * 0.2, y - r() * h * 0.24, h * (0.13 + r() * 0.14), hsl(270 + t * 120, 70, 0.3, 70)); } c.restore(); },
  glyph(c, w, h) { const r = dice(8); c.lineWidth = h * 0.028; c.lineCap = 'round'; for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { const x = w * (0.1 + i * 0.1), t = (x / w - 0.12) / 0.76, y = h * (0.17 + j * 0.22), near = Math.exp(-Math.pow((y / h - 0.5 + 0.2 * sin(t * TAU)) * 4.4, 2)), s = h * 0.062; c.strokeStyle = hsl(150 + i * 20, 70, 0.14 + near * 0.86); for (let k = 0; k < 3; k++) pl(c, x + (Math.floor(r() * 3) - 1) * s, y + (Math.floor(r() * 3) - 1) * s, x + (Math.floor(r() * 3) - 1) * s, y + (Math.floor(r() * 3) - 1) * s); } }
};
/** How light goes: born at the right, gone at the left. */
const TRAIL = {
  fade(c, w, h) { stroke(c, w, h, hsl(285, 66, 0), hsl(300, 66, 0.16), hsl(325, 66, 0.5), hsl(355, 66, 0.85), hsl(395, 66)); },
  thin(c, w, h, n, k) { for (let i = 0; i < n; i++) piece(c, w, h, i / n, 1 / n, h * 0.17 * Math.pow(i / n, 1.3) + h * 0.008, k(i / n), 0.95); },
  drift(c, w, h) { const r = dice(6); c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 44; i++) { const t = i / 43, o = 1 - t; glow(c, w * (0.08 + t * 0.8) + (r() - 0.5) * h * 0.34 * o, h * (0.62 - 0.12 * sin(t * 5)) - h * 0.44 * o * r(), h * (0.08 + 0.17 * o), hsl(280 + t * 90, 66, 0.12 + 0.5 * t * t)); } c.restore(); },
  cool(c, w, h) { stroke(c, w, h, 'rgba(190,10,20,0)', 'rgba(214,24,20,.6)', '#ff6a1a', C.gold, '#fff'); },
  shatter(c, w, h, n, k) { const r = dice(4); for (let i = Math.floor(n * 0.6); i < n; i++) piece(c, w, h, i / n, 1 / n, h * 0.11, k(i / n), 0.95); for (let i = 0; i < 26; i++) { const t = r() * 0.62, s = h * (0.03 + 0.07 * r()) * (0.4 + t); c.fillStyle = r() < 0.3 ? '#fff' : k(t); c.globalAlpha = 0.35 + t; const x = w * (0.08 + t * 0.84), y = h * (0.5 - 0.17 * sin(t * TAU) + (r() - 0.5) * (0.75 - t)); loop(c, x, y - s, x + s * 0.8, y + s * 0.3, x - s * 0.5, y + s * 0.7); c.fill(); } c.globalAlpha = 1; }
};
const stroke = (c, w, h, ...stops) => { c.strokeStyle = fade(c, w * 0.08, 0, w * 0.92, 0, ...stops); c.lineWidth = h * 0.12; curve(c, 48, (u) => [w * (0.08 + u * 0.84), h * (0.5 - 0.17 * sin(u * TAU))]); c.stroke(); };
function piece(c, w, h, t, d, width, colour, a) { const at = (u) => [w * (0.08 + u * 0.84), h * (0.5 - 0.17 * sin(u * TAU))]; c.globalAlpha = a; c.strokeStyle = colour; c.lineCap = 'butt'; c.lineWidth = width; pl(c, ...at(t), ...at(t + d * 1.3)); c.globalAlpha = 1; }

/** A curl of light, mirrored the way each mirror really does it. */
function mirror(c, v, w, h) {
  const curl = (x, y, s, a = 1, q = 1) => { c.save(); c.globalAlpha = a; c.translate(x, y); c.scale(s * q, s); glowing(c, () => curve(c, 30, (t) => { const p = t * 5.2, r = 1 - t * 0.78; return [0.5 + r * sin(p) * 0.8, 0.2 - r * cos(p)]; }), lawGradient(c, 'path', 0, 0, -1, 1, 1), 0.2); c.restore(); };
  const wall = (...p) => { c.save(); c.strokeStyle = 'rgba(244,233,255,.75)'; c.lineWidth = h * 0.02; c.setLineDash([h * 0.05, h * 0.05]); pl(c, ...p); c.restore(); }, X = w / 2, Y = h / 2;
  if (v === 'none') curl(X - h * 0.12, Y, h * 0.28);
  else if (v === 'floor') { curl(X - h * 0.1, h * 0.29, h * 0.2); c.fillStyle = 'rgba(80,120,255,.2)'; c.fillRect(0, Y, w, Y); wall(0, Y, w, Y); c.save(); c.translate(0, h); c.scale(1, -1); curl(X - h * 0.1, h * 0.29, h * 0.2, 0.5); c.restore(); }
  else if (v === 'twin') { wall(X, 0, X, h); curl(X + h * 0.2, Y, h * 0.25); curl(X - h * 0.2, Y, h * 0.25, 0.85, -1); }
  else if (v === 'quad') { wall(X, 0, X, h); wall(0, Y, w, Y); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { c.save(); c.translate(X, Y); c.scale(a, b); curl(h * 0.18, h * 0.24, h * 0.15); c.restore(); } }
  else if (v === 'kaleido') for (let i = 0; i < 12; i++) { c.save(); c.translate(X, Y); c.rotate(Math.floor(i / 2) * PI / 3); if (i % 2) c.scale(1, -1); curl(h * 0.27, h * 0.09, h * 0.1); c.restore(); }
  else if (v === 'corridor') { for (let i = 0; i < 6; i++) { const k = Math.pow(0.7, i); c.save(); c.translate(X, Y); c.rotate(i * 0.07); c.scale(k, k); c.strokeStyle = `rgba(244,233,255,${0.8 - i * 0.1})`; c.lineWidth = h * 0.022; box(c, -w * 0.42, -h * 0.43, w * 0.84, h * 0.86, h * 0.04); c.stroke(); curl(-w * 0.27, 0, h * 0.13, 1 - i * 0.12, i % 2 ? -1 : 1); c.restore(); } }
  else if (v === 'hall') { const s = h * 0.36; for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) { const a = Math.abs(i) + Math.abs(j); c.save(); c.translate(X + i * s, Y + j * s); c.strokeStyle = `rgba(244,233,255,${0.7 - a * 0.14})`; c.lineWidth = h * 0.014; c.strokeRect(-s / 2, -s / 2, s, s); c.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1); curl(0, 0, h * 0.09, 1 - a * 0.22); c.restore(); } }
  else { c.save(); c.translate(X + w * 0.1, h * 0.43); c.rotate(0.3); c.fillStyle = fade(c, -h * 0.2, -h * 0.3, h * 0.2, h * 0.3, '#4a2a7a', '#1c0c33', '#5a3a90'); oval(c, 0, 0, h * 0.25, h * 0.32); c.fill(); c.strokeStyle = C.gold; c.lineWidth = h * 0.05; c.stroke(); c.lineCap = 'round'; c.lineWidth = h * 0.075; pl(c, 0, h * 0.35, 0, h * 0.56); c.beginPath(); c.ellipse(0, 0, h * 0.23, h * 0.3, 0, 0, TAU); c.clip(); curl(-h * 0.02, 0, h * 0.15, 0.95, -1); c.restore(); curl(w * 0.21, h * 0.5, h * 0.17); }
}
function place(c, v, w, h) { const s = SKY[v]; c.fillStyle = fade(c, 0, 0, 0, h, ...s); c.fillRect(0, 0, w, h); PLACE[v](c, w, h, dice(v.length * 77 + 5)); }

const PICTURE = {
  place, light, mirror(c, v, w, h) { c.fillStyle = fade(c, 0, 0, 0, h, '#1a0a2e', '#2c0f45'); c.fillRect(0, 0, w, h); mirror(c, v, w, h); },
  medium(c, v, w, h) { c.fillStyle = fade(c, 0, 0, 0, h, '#160a26', '#2a0e40'); c.fillRect(0, 0, w, h); MEDIUM[v](c, w, h); },
  trail(c, v, w, h) { TRAIL[v](c, w, h, 40, (t) => hsl(285 + t * 110, 66)); },
  law(c, v, w, h, hue) { c.fillStyle = lawGradient(c, v, hue, 0, 0, w, 0); c.fillRect(0, 0, w, h); c.fillStyle = fade(c, 0, 0, 0, h, 'rgba(255,255,255,.55)', 'rgba(255,255,255,0)', 'rgba(20,0,40,.25)'); c.fillRect(0, 0, w, h); },
  /** A world is its place, with its tool's sign standing in it in its own colours, repeated by its own mirrors. */
  world(c, i, w, h) {
    const p = { ...DEF, ...WORLDS[i].p }, X = w / 2, Y = h * 0.4, s = h * 0.62, paper = p.medium === 'ink'; place(c, p.place, w, h);
    c.fillStyle = paper ? 'rgba(246,241,228,.62)' : 'rgba(10,3,20,.5)'; c.fillRect(0, 0, w, h);
    // the pen's prism pair, then the body over it
    const mark = (x, y, q) => { if (!paper) for (const d of [-1, 1]) { c.globalAlpha = 0.45; icon(c, p.tool, x + d * q * 0.045, y, q, lawColour(p.colorLaw, 0.5 + d * 0.4, p.hue)); } c.globalAlpha = 1; icon(c, p.tool, x, y, q, paper ? '#1c1a40' : p.colorLaw === 'laser' ? hsl(p.hue, 72) : lawGradient(c, p.colorLaw, p.hue, 0, 22, 24, 2)); };
    if (!paper) glow(c, X, Y, h * 0.52, lawColour(p.colorLaw, 0.5, p.hue, 0.3));
    if (p.mirror === 'kaleido') for (let k = 0; k < p.mirrorFolds; k++) { c.save(); c.translate(X, Y); c.rotate(k * TAU / p.mirrorFolds); mark(0, -h * 0.225, h * Math.min(0.34, 1.35 / p.mirrorFolds)); c.restore(); }
    else if (p.mirror === 'floor') { mark(X, h * 0.3, h * 0.46); c.save(); c.translate(0, h * 1.13); c.scale(1, -1); c.beginPath(); c.rect(0, 0, w, h * 0.55); c.clip(); c.filter = 'opacity(.4)'; mark(X, h * 0.3, h * 0.46); c.restore(); }
    else mark(X, Y, s);
  }
};
/** Paints a tile's picture into a rounded box. */
export function picture(c, art, v, x, y, w, h, r, hue) {
  c.save(); box(c, x, y, w, h, r); c.clip(); c.translate(x, y); PICTURE[art](c, v, w, h, hue); c.restore();
}
