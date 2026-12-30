// 🌀♾️ fractal.js: the site's fractal synthesizer as things one holds and plays in a room.
//
//   nest      five rings of eight jewels, one inside the other. One melody of eight steps, played by every ring at once: each ring half as fast as the one round it, and a fifth higher
//   buttons   eight jewels that let parts of the same nest in and out, always on the beat
//   thorns    four stalks and a pool of light: the effects everything is played through
//
// There is ONE melody (the seed) and one clock in a room, so there is one brain here, however many bodies stand around: `brainOf(host)`.
// The nest shows it, the buttons work without a nest in the room, and two nests are two views of the same thing.
//
// 💕 The idea everything hangs on: the picture IS the music. All rings have one shape, the melody drawn as a closed curve, each the last one times 0.76.
// The pool under them is the Julia set of that very melody: other notes, another fractal (the formula of the synth's own backdrop, z² + c).
//
// Nothing is remembered in counters: a step is worked out from the beat, so a ring that comes in late is in step, and light and sound can not drift apart.

const TAU = 6.283185307179586, LV = 5, RATIO = 0.76, R0 = 0.156, TWIST = 0.17;       // R0: how far out the largest ring lies, in metres
const IVS = [7, 12, 5, 4, -12], IN = ['bright', 'fold', 'echo', 'space', 'kaleido', 'shimmer'];
const bits = (...l) => l.reduce((a, i) => a | (1 << i), 0);
// from the owner's own patches. deg, mute: the melody. wave: 0 sine 1 triangle 2 saw. bass: loudness, wave, filter, how far the filter wanders. drums: levels, loudness, swing, kick, snare, hat, pop as sixteen bits
const PRESETS = [
  { word: 'First Taste', key: 0, bpm: 84, depth: 2, iv: 7, root: 0, deg: [0, 2, 1, 3, 2, 1, 0, 0], mute: [7], wave: [1, 0, 0, 0, 0], vol: [0.70, 0.45, 0.40, 0.30, 0.20], bass: [0.45, 1, 0.35, 0.2], drums: [1, 0.50, 0.08, bits(0, 8), 0, bits(2, 6, 10, 14), bits(6, 14)], fx: [0.70, 0, 0.25, 0.30, 0.15, 0] },
  { word: 'Venus Fold', key: 3, bpm: 104, depth: 4, iv: 7, root: 0, deg: [0, 2, 4, 3, 5, 4, 2, 1], mute: [], wave: [1, 0, 0, 0, 0], vol: [0.74, 0.54, 0.42, 0.30, 0.20], bass: [0.70, 2, 0.50, 0.3], drums: [2, 0.80, 0.12, bits(0, 8, 10), bits(4, 12), bits(2, 6, 10, 14), bits(6, 14)], fx: [0.82, 0.30, 0.55, 0.45, 0.25, 0.40] },
  { word: 'Still Water', key: 1, bpm: 66, depth: 3, iv: 5, root: 3, deg: [0, 2, 1, 3, 2, 0, 1, 2], mute: [4], wave: [0, 0, 0, 0, 0], vol: [0.74, 0.52, 0.40, 0.30, 0.20], bass: [0.50, 2, 0.22, 0.6], drums: [1, 0.40, 0.12, 0, 0, 0, bits(0, 8)], fx: [0.60, 0, 0.30, 0.80, 0.20, 0] },
  { word: 'Meltwave', key: 0, bpm: 86, depth: 4, iv: 4, root: 1, deg: [4, 3, 2, 1, 0, 1, 2, 3], mute: [6], wave: [1, 1, 0, 0, 0], vol: [0.70, 0.52, 0.40, 0.28, 0.18], bass: [0.74, 2, 0.45, 0.7], drums: [2, 0.80, 0.12, bits(0, 6, 8, 14), bits(4, 12), bits(0, 2, 4, 6, 8, 10, 12, 14), bits(3, 10)], fx: [0.55, 0, 0.70, 0.50, 0.45, 0.30] },
];
/** A number in 0..1 that is always the same for the same step: loops breathe a little, and every device in the room hears the same breath. */
const hash = (n) => { const x = Math.sin(n * 12.9898 + 4.1414) * 43758.5453; return x - Math.floor(x); };
/** How far out a degree sits on its ring, as a share of the ring's radius: soft at the ends, so that no jewel ever reaches the next ring. */
const lean = (deg) => { const x = deg - 2.5; return 1 + x / (1 + Math.abs(x) * 0.09) * 0.034; };
const loud = (v) => 0.25 + 0.75 * Math.min(1, Math.max(0, (v - 0.15) / 1.45)) ** 0.6;

// ═══════════════════════════════════════════════════════════════ ♾️ the brain ═══
const BRAINS = new WeakMap(), brainOf = (kit, host) => { let b = BRAINS.get(host); if (!b) BRAINS.set(host, b = makeBrain(kit, host)); return b; };
const BASS = 5, DRUMS = 6;       // what can be on or off: rings 0 to 4, bass, drums

function makeBrain(kit, host) {
  const { clamp } = kit, seed = host.seed || (host.seed = { deg: Int8Array.from(PRESETS[0].deg), mute: Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 1]), rev: 0 });
  const on = Uint8Array.from([1, 1, 0, 0, 0, 0, 0]), old = new Uint8Array(7), at = new Float64Array(7), ends = new Float64Array(14), last = new Int32Array(LV);
  const b = { seed, on, at, run: false, preset: 0, iv: 7, n: 0, z: 1 + Math.floor(Math.random() * 9e6), rev: 0, own: seed.rev > 0, swarm: 0, swarmAt: 0, stutter: -1, news: 0, local: 0, bodies: [], rouse,
    s: new Float32Array(LV), swell: new Float32Array(LV), glow: 0, ripT: -9, ripHue: 0, pos: 0, heard: 0, most: 0, waiting: (i) => alive() && b.pos < at[i], lit: (i) => alive() && on[i] === 1, alive, touch, flip, sing, take, mutate, depth, setDepth, load, step, steps, get, set, stop, interval, changed, dna };
  let era = 0, done = 0, seen = seed.rev, stamp = -1, home = null, homeRank = -1, homeT = -9, kept = null, log = null, wasOn = false, tailSum = 0, takenSum = 0, tailT = 0, px = 0, py = 0, pz = 0, stutA = 0, stutB = 0, stutAt = 0;
  const V = () => kit.mods.voice, active = (i, p) => (p >= at[i] - 1e-6 ? on[i] : old[i]) === 1;
  function alive() { return b.run && era === V().era; }      // after a silence the loop is dead. Only a hand of one's own wakes it
  const ROUND = 2 ** 30; function changed() { b.n = b.n % ROUND + 1; b.rev++; b.local++; kept = null; }
  function seedChanged(mine = true) { seed.rev++; seen = seed.rev; b.own = true; if (mine) changed(); else { b.rev++; kept = null; } pictureSoon(); }

  /** A hand of one's own is on it. Asleep it wakes, in step with the beat, and the touch was only that: true = it slept. */
  function touch() {
    const v = V(); v.wake(); if (alive()) return false; b.run = true; era = v.era; done = v.beat.next(2); for (let i = 0; i < 7; i++) { at[i] = 0; old[i] = 0; }
    if (b.swarm <= 0 && b.stutter < 0 && !anyOn()) on[0] = on[1] = 1; b.ripT = clock(); changed(); return true;
  }
  function anyOn() { return (on[0] | on[1] | on[2] | on[3] | on[4] | on[5] | on[6]) === 1; }
  /** The buttons wake only what they stand for. Nothing given: only the hand itself plays (swarm, stutter), and it sleeps again when that lets go. */
  function rouse(first = -1, end = first) { if (alive()) return false; on.fill(0); old.fill(0); if (first < 0) b.stutter = 0; else for (let i = first; i <= end; i++) on[i] = 1; touch(); b.stutter = -1; if (first >= 0) for (let i = first; i <= end; i++) at[i] = V().beat.next(1); return true; }
  /** One body falls silent. Sent away alone it takes only itself: the music goes on as long as another nest, or its buttons, are in the room. */
  b.leave = (me) => { me.seen = -9; const now = clock(); for (const o of b.bodies) if (now - o.seen < 0.4) return; stop(); };
  function stop() { b.run = false; b.swarm = 0; b.stutter = -1; changed(); }
  /** One part in or out. From `when` on (a place on the beat): what is already on its way to the ear can not be called back. */
  function flip(i, want, when = b.pos) { if (on[i] === (want ? 1 : 0)) return; const p = Math.max(when, done); old[i] = active(i, b.pos) ? 1 : 0; on[i] = want ? 1 : 0; at[i] = p; changed(); }      // the last one out: step() puts the lights out behind it
  function depth() { let d = 0; for (let i = 0; i < LV; i++) if (on[i]) d = i + 1; return d; }
  function setDepth(d) { for (let i = 0; i < LV; i++) flip(i, i < d); }

  // ---- 💋 what one hears ----
  /** The pitch of a degree on a ring. The key gives the note, the ring lifts it by the interval as often as it is deep. Nothing below 41 Hz, nothing that whistles. */
  function pitch(v, deg, lv) { let hz = v.key.note(deg + PRESETS[b.preset].root, 3) * 2 ** (lv * b.iv / 12); while (hz < 46) hz *= 2; while (hz > 2700) hz /= 2; return hz; }
  /** The place in the room of a point of the instrument the music comes from. */
  function place(lx, ly, lz) { if (!home) { px = NaN; py = pz = 0; return; } const e = home.m.elements, q = 2 * home.hw / home.wide / (Math.hypot(e[0], e[1], e[2]) || 1); lx *= q; lz *= q; px = e[0] * lx + e[4] * ly + e[8] * lz + e[12]; py = e[1] * lx + e[5] * ly + e[9] * lz + e[13]; pz = e[2] * lx + e[6] * ly + e[10] * lz + e[14]; }
  function atJewel(lv, k) { const a = k * TAU / 8 + TWIST * lv, r = R0 * RATIO ** lv * lean(seed.deg[k]); place(Math.sin(a) * r * 2.2, 0.02, -Math.cos(a) * r * 2.2); }      // a little further apart than they lie: at arm's length the ear needs it
  const bus = (v) => (home && home.fx === false ? v.DRY : v.FX), low = () => (home && home.s && home.s.kind === 'floor' ? 0.7 : 1);
  /** One note of a ring. Rings 1 and 2 are two strands a hair apart, left and right: that is what makes sines wet. */
  function voiceOf(v, lv, deg, vel, len, when) {
    const P = PRESETS[b.preset], hz = pitch(v, deg, lv) * (low() < 1 && lv < 2 ? 0.5 : 1), w = P.wave[lv], cut = (w ? 1500 : 3200) * 2 ** (vel * 1.5) * low(), B = bus(v), x = px;
    if (lv === 1 || lv === 2) { v.pluck(B, hz * 1.0023, vel * 0.60, w, cut, len, 0.014, x + 0.24, py, pz, when); v.pluck(B, hz * 0.9977, vel * 0.60, w, cut, len, 0.020, x - 0.24, py, pz, when); }
    else v.pluck(B, hz, vel, w, cut, len, lv ? 0.022 : 0.010, x, py, pz, when);
  }
  function note(lv, cell, k, p, len, vel = 1) {
    if (log) { log.push([lv, cell, p]); return; }
    const v = V(), P = PRESETS[b.preset], when = v.beat.at(p); atJewel(lv, cell); vel *= P.vol[lv] * (cell === 0 ? 1 : cell === 4 ? 0.93 : 0.80 + 0.10 * hash(k * 7 + lv)); voiceOf(v, lv, seed.deg[cell], vel, len, when);
    if (cell === 0 && lv < 2) v.pluck(bus(v), pitch(v, seed.deg[0] + v.key.n, lv), vel * 0.22, 4, 2600, len * 0.6, 0.006, px, py, pz, when);      // the first step of each round has a spark on it: a sum of octaves, a fractal as a wave
  }
  function bassNote(cell, k, p, sec, sub) {
    if (log) { log.push([sub ? 7 : 5, cell, p]); return; }
    const v = V(), [l, w, f, m] = PRESETS[b.preset].bass, when = v.beat.at(p), len = (sub ? 1 : 0.5) * sec; let hz = v.key.note(seed.deg[cell] + PRESETS[b.preset].root, 1); while (hz < 41) hz *= 2; while (hz > 190) hz /= 2; place(0, 0, 0);
    if (sub) { v.pluck(v.DRY, hz / 2 < 41 ? hz : hz / 2, l * 0.62, 0, 400, len, 0.018, px, py, pz, when); return; }
    const cut = Math.max(230, 90 * 20 ** f) * (1 + 0.55 * m * Math.sin(TAU * 0.07 * p * sec)); v.pluck(v.DRY, hz, l * 0.80, w, cut, len, 0.012, px, py, pz, when); v.pluck(bus(v), hz * 2, l * 0.16, 1, 1400, len * 0.7, 0.008, px, py, pz, when);      // the octave above it is what small speakers can play
  }
  /** Everything that begins between two places on the beat. The same lines make the sound and answer the bench. */
  function walk(from, to) {
    if (!(to - from <= 64) || !(Math.abs(from) < 1e8)) return;      // so far from the beginning that one more is no longer more: these loops would never end
    const v = V(), sec = 60 / (v.beat.bpm || 84), S = b.stutter >= 0;
    for (let lv = 0; lv < LV; lv++) { const len = 2 ** lv / 2, end = Math.ceil(to / len - 1e-6); if (S && lv < 1) continue;
      for (let k = Math.ceil(from / len - 1e-6); k < end; k++) { const c = ((k % 8) + 8) % 8; if (active(lv, k * len) && !seed.mute[c]) note(lv, c, k, k * len, len * sec, S ? 0.4 : 1); } }
    if (S) { const h = from - stutAt, r = h < 1 ? 1 : h < 2 || kit.calm() ? 2 : 4, len = 0.5 / r, end = Math.ceil(to / len - 1e-6); for (let k = Math.ceil(from / len - 1e-6); k < end; k++) { const c = k & 1 ? stutB : stutA; note(0, c, k, k * len, len * sec, 1 - 0.12 * r + 0.1 * (k & 1)); } }      // the last beat again, and again twice as fast, and again
    for (let sub = 0; sub < 2; sub++) { const len = sub ? 1 : 0.5, end = Math.ceil(to / len - 1e-6); for (let k = Math.ceil(from / len - 1e-6); k < end; k++) { const c = ((k % 8) + 8) % 8; if (active(BASS, k * len) && !seed.mute[c]) bassNote(c, k, k * len, sec, sub); } }
    const D = PRESETS[b.preset].drums; for (let dl = 0; dl < D[0]; dl++) { const len = 0.25 * 2 ** dl, end = Math.ceil(to / len - 1e-6);
      for (let k = Math.ceil(from / len - 1e-6); k < end; k++) { if (!active(DRUMS, k * len)) continue; let c = ((k % 16) + 16) % 16; if (S && !dl) c = (Math.floor(stutAt) * 4 - 4 + (k & 3) + 1600) & 15; const p = (k + (c & 1 ? D[2] : 0)) * len;
        for (let d = 0; d < 4; d++) if (D[3 + d] >> c & 1) { if (log) { log.push([10 + d, c, p]); continue; } place((d - 1.5) * 0.12, 0, 0); v.drum(d, dl, D[1] * (0.88 + 0.12 * hash(k + d * 31)), px, py, pz, v.beat.at(p)); } } }
    if (b.swarm > 0) swarm(v, from, to, sec);
  }
  /** 🕷️ Black MIDI, let in only while a hand feeds it: up to sixteen threads that run through the melody at sixty-fourths. Never more than 14 of its voices at once: the bank has 32, and fingers need theirs. */
  function swarm(v, from, to, sec) {
    const grow = kit.ss(0, 2.2, from - b.swarmAt), dens = (0.10 + 0.42 * grow) * (kit.calm() ? 0.5 : 1), deep = Math.max(1, depth()), end = Math.ceil(to * 16 - 1e-6), N = v.key.n || 5;
    for (let k = Math.ceil(from * 16 - 1e-6); k < end; k++) for (let L = 0; L < 16; L++) {
      if ((k + L * 3) % (1 + (L & 3)) || hash(k * 17 + L * 131) > dens) continue; const c = (((k + L) % 8) + 8) % 8; if (seed.mute[c]) continue; const p = k / 16, s = p * sec; let slot = -1, busy = 0; for (let i = 0; i < 14; i++) if (ends[i] <= s || ends[i] > s + 9) { if (slot < 0) slot = i; } else busy++;
      if (slot < 0) break; const hz = pitch(v, seed.deg[c] + ((L & 3) - 1) * N, L % deep); if (hz < 90) continue; const len = 0.06 + (L % 7) * 0.018; ends[slot] = s + len; b.most = Math.max(b.most, busy + 1); if (log) { log.push([20 + L, c, p]); continue; }
      const a = k * 0.11 + L * 2.399; place(Math.sin(a) * 0.5, 0.06, Math.cos(a) * 0.3); v.pluck(bus(v), hz, (0.05 + (L % 5) * 0.010) * (0.55 + 0.45 * Math.sin(k * 0.35 + L)) / 0.22 * (0.5 + 0.5 * grow), L % 3 === 1 ? 1 : L & 1 ? 4 : 0, 1600 + (L & 7) * 420, len, 0.003, px, py, pz, v.beat.at(p)); }
  }
  /** A jewel under a finger: its own note, now. */
  function sing(I, lv, k, vel) { const v = V(), was = home; home = I; atJewel(lv, k); voiceOf(v, lv, seed.deg[k], vel * (seed.mute[k] ? 0.4 : 1) * (1 - lv * 0.08), 0.7 + lv * 0.2, 0); v.flush(); home = was || I; }
  b.sound = (I, deg, oct, vel, wave, len) => { const v = V(), was = home; home = I; place(0, 0.02, 0); v.pluck(bus(v), v.key.note(deg, oct), vel, wave, 2400, len, 0.006, px, py, pz, 0); v.flush(); home = was || I; };

  // ---- what changes the melody ----
  const sumTail = () => { const T = host.tail; if (!T || !T.length) return 0; let s = 0; for (let i = 0; i < T.length; i++) s = (s * 31 + (T[i] | 0) + 11) % 1000003; return s; };
  /** 💕 What was played last on the keys becomes the seed. */
  function take() { const s = sumTail(), r = seed.rev; if (!s) return false; if (host.take) host.take(); if (seed.rev === r) { for (let i = 0; i < 8; i++) { const d = host.tail[i]; seed.mute[i] = d === undefined ? 1 : 0; if (d !== undefined) seed.deg[i] = clamp(d, -7, 14); } } takenSum = s; b.news = 0; b.ripT = clock(); b.ripHue = 0.3; seedChanged(); return true; }
  /** 😈 Another melody of the same family: it walks where the owner's own Mutate button walks. Tempo and loudness stay. It turns round at the ends and never stands on one note. */
  function mutate() { const n = V().key.n || 5; let d = Math.floor(Math.random() * n), quiet = 0; for (let i = 0; i < 8; i++) { seed.deg[i] = d; seed.mute[i] = i && quiet < 3 && Math.random() < 0.14 ? (quiet++, 1) : 0; let e = d + Math.floor(Math.random() * 4.8 - 2.4); if (e === d && i && seed.deg[i - 1] === d) e += Math.random() < 0.5 ? 2 : -2; if (e < -2) e = -4 - e + 1; if (e > n * 2 - 1) e = n * 4 - 3 - e; d = clamp(e, -2, n * 2 - 1); } if (Math.random() < 0.3) b.iv = IVS[Math.floor(Math.random() * 3)]; b.ripT = clock(); b.ripHue = 0.8; seedChanged(); }
  /** 🌸 Every spot of a table has a melody of its own, as long as nobody has made one. From the synth's page: fractal DNA. */
  function dna(x, z) { if (b.own) return; const h = Math.abs(Math.sin(Math.round(x * 20) * 12.9898 + Math.round(z * 20) * 78.233) * 43758.5453) % 1, n = V().key.n || 5; for (let i = 0; i < 8; i++) { const v = Math.abs(Math.sin(h * 40 + i * 1.618) * 1000); seed.deg[i] = i ? Math.floor(v) % (n + 2) : 0; seed.mute[i] = i && v % 1 < 0.15 ? 1 : 0; } b.ripT = clock(); b.ripHue = 0.5; seedChanged(); b.own = false; }
  function interval(d) { const i = IVS.indexOf(b.iv); b.iv = IVS[(i + d + IVS.length) % IVS.length]; changed(); }
  /** A whole patch, by a press of one's own: melody, key, tempo, effects, bass and drums. */
  function load(i, play) {
    const P = PRESETS[i], v = V(); b.preset = i; b.iv = P.iv; for (let k = 0; k < 8; k++) { seed.deg[k] = P.deg[k]; seed.mute[k] = P.mute.includes(k) ? 1 : 0; } if (v.key.set) v.key.set(P.key); v.beat.set(P.bpm); for (let k = 0; k < 6; k++) v.fx.set(IN[k], P.fx[k]);
    const was = alive(); for (let k = 0; k < 7; k++) { old[k] = active(k, b.pos) ? 1 : 0; on[k] = k < P.depth || k > 4 ? 1 : 0; at[k] = Math.max(done, b.pos); } if (play && !was) touch(); b.ripT = clock(); b.ripHue = i / 4; seedChanged();
  }

  // ---- told and kept ----
  function get() { if (!kept) { let lv = 0; for (let i = 0; i < LV; i++) lv |= on[i] << i; kept = { deg: Array.from(seed.deg), mute: Array.from(seed.mute), lv, iv: b.iv, bass: on[BASS], drums: on[DRUMS], preset: b.preset, run: b.run ? 1 : 0, n: b.n, z: b.z }; } return kept; }
  /** From another device, from the store, or (with nothing but a preset in it) from the menu. `n` counts the changes, `z` settles a draw: two people who turn at the same time end up with the same nest. */
  function set(o) {
    if (!o || typeof o !== 'object') return; const whole = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
    if (!o.deg && whole(o.preset, 0, PRESETS.length - 1)) { load(o.preset, !!o.run); return; }
    if (b.n && whole(o.n, 0, ROUND)) { const d = ((o.n - b.n) % ROUND + ROUND) % ROUND; if (d > ROUND / 2 || !d && !(o.z > b.z)) return; }      // the count goes round like a clock: whatever number somebody sends, there is always a later one, so nobody can lock it
    let tune = false; if (Array.isArray(o.deg) && o.deg.length === 8 && o.deg.every((d) => whole(d, -7, 14))) for (let i = 0; i < 8; i++) { const m = o.mute && o.mute[i] ? 1 : 0; tune = tune || seed.deg[i] !== o.deg[i] || seed.mute[i] !== m; seed.deg[i] = o.deg[i]; seed.mute[i] = m; }
    if (IVS.includes(o.iv)) b.iv = o.iv; if (whole(o.preset, 0, PRESETS.length - 1)) b.preset = o.preset; for (let i = 0; i < 7; i++) { const w = i < LV ? (whole(o.lv, 0, 31) ? o.lv >> i & 1 : on[i]) : i === BASS ? (o.bass === undefined ? on[i] : o.bass ? 1 : 0) : o.drums === undefined ? on[i] : o.drums ? 1 : 0; if (w !== on[i]) { old[i] = on[i]; on[i] = w; at[i] = done; } }
    const v = V(); if (kit.net()) { const r = !!o.run; if (r && !b.run && (!v.on || !v.hushed)) { era = v.era; done = v.beat.next(2); } b.run = r; }      // alone, a nest that is put back stays asleep. In a shared room it runs where it runs, but never wakes a device that was silenced
    if (whole(o.n, 0, ROUND)) { b.n = o.n; b.z = o.z || b.z; } else b.n = b.n % ROUND + 1; if (tune) seedChanged(false); b.rev++; kept = null; b.own = true;
  }

  // ---- 💎 the picture of the melody ----
  // The Julia set of a point just outside the great heart of the Mandelbrot set; the melody says where on its shore. Half a picture is worked out, the other half is the same turned round.
  // In small pieces: a whole one at once would cost a headset ten frames
  const THREE = kit.THREE, SIDE = kit.light ? 256 : 512, data = [0, 1].map(() => new Uint8Array(SIDE * SIDE * 4)), tex = data.map((d) => { const t = new THREE.DataTexture(d, SIDE, SIDE, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; return t; });
  const pic = b.pic = { a: { value: tex[0] }, b: { value: tex[1] }, wipe: { value: 1 } }; let front = 0, row = -1, soon = 0, cx = -0.7, cy = 0.27;
  function pictureSoon() { soon = 0.35; }
  function aim() { if (seed.rev === 0) { cx = -0.7; cy = 0.27; return; } let x = 0.13; for (let i = 0; i < 8; i++) x += (seed.mute[i] ? 5.3 : seed.deg[i]) * 0.0371 * (1 + (i * 0.618) % 1); const a = 0.45 + (x - Math.floor(x)) * (TAU - 0.9); const o = 1.05 + 0.03 * Math.sin(a * 3); cx = o * (Math.cos(a) / 2 - Math.cos(2 * a) / 4); cy = o * (Math.sin(a) / 2 - Math.sin(2 * a) / 4); }
  function rows(ms) {
    const D = data[1 - front], t0 = performance.now(); while (row < SIDE / 2) {
      for (let x = 0; x < SIDE; x++) { let a = ((x + 0.5) / SIDE * 2 - 1) * 1.5, c = ((row + 0.5) / SIDE * 2 - 1) * 1.5, da = 1, dc = 0, trap = 9, i = 0, q = a * a + c * c; for (; i < 72 && q < 256; i++) { const e = 2 * (a * da - c * dc); dc = 2 * (a * dc + c * da); da = e; const y = 2 * a * c + cy; a = a * a - c * c + cx; c = y; q = a * a + c * c; if (q < trap) trap = q; }
        const s = i >= 72 ? 72 : Math.max(0, i + 1 - Math.log2(Math.max(1, Math.log2(q) / 2)) + 1), l = da * da + dc * dc || 1; let nx = (a * da + c * dc) / l, ny = (c * da - a * dc) / l; const h = Math.hypot(nx, ny) || 1; nx /= h; ny /= h;       // z / dz: the way uphill
        const A = 255 * Math.min(1, Math.sqrt(s / 72)), B = 255 * Math.exp(-Math.sqrt(trap) * 1.6), j = (row * SIDE + x) * 4, k = ((SIDE - 1 - row) * SIDE + SIDE - 1 - x) * 4; D[j] = D[k] = A; D[j + 1] = D[k + 1] = B; D[j + 2] = 127.5 + 127 * nx; D[j + 3] = 127.5 + 127 * ny; D[k + 2] = 127.5 - 127 * nx; D[k + 3] = 127.5 - 127 * ny; }
      row++; if (performance.now() - t0 > ms) return false; }
    front = 1 - front; tex[front].needsUpdate = true; pic.a.value = tex[1 - front]; pic.b.value = tex[front]; pic.wipe.value = 0; row = -1; return true;
  }
  aim(); row = 0; rows(1e9); data[1 - front].set(data[front]); tex[1 - front].needsUpdate = true; pic.wipe.value = 1;      // the first one while everything is made ready, behind the dark
  function picture(dt) { if (pic.wipe.value < 1.6) pic.wipe.value += dt * (kit.calm() ? 0.6 : 1.1); if (soon > 0 && (soon -= dt) <= 0) { aim(); row = 0; } if (row >= 0 && pic.wipe.value >= 1.3) rows(0.7); }

  const clock = () => performance.now() / 1000;
  /** Once a frame, whoever asks first. `rank`: a nest is where the music comes from, the buttons only if there is none. */
  function step(dt, t, I, rank) {
    if (rank > homeRank || I === home || homeT < t - 0.2) { home = I; homeRank = rank; homeT = t; }
    if (t === stamp) return; stamp = t; const v = V(), beat = v.beat, ahead = 0.12 * (beat.bpm || 84) / 60; b.pos = beat.pos(); b.heard = beat.heard();
    if (seed.rev !== seen) { seen = seed.rev; b.own = true; changed(); pictureSoon(); b.ripT = clock(); }      // somebody else gave it another melody
    if (b.run && era !== v.era) { if (!kit.net()) { b.run = false; changed(); } else if (v.on && !wasOn && !v.hushed) { era = v.era; done = beat.next(2); } b.swarm = 0; b.stutter = -1; } wasOn = v.on;
    if (alive()) { if (done > b.pos + ahead * 3 || done < b.pos - 0.05) done = Math.max(b.pos, 0); const to = b.pos + ahead; if (to > done) { if (v.on) walk(done, to); done = to; } }      // after a hitch nothing is caught up: late notes would come as one bang
    if (alive() && b.swarm <= 0 && b.stutter < 0 && !anyOn()) { let over = true; for (let i = 0; i < 7; i++) if (b.pos < at[i]) over = false; if (over) { b.run = false; changed(); } }
    const live = alive(); b.glow = kit.ease(b.glow, live ? 1 : 0, dt, live ? 0.25 : 0.5);
    for (let lv = 0; lv < LV; lv++) { const x = b.heard * 2 / 2 ** lv, k = Math.floor(x), c = ((k % 8) + 8) % 8, f = x - k; b.s[lv] = c + f; const want = live && on[lv] && b.heard >= at[lv] && !seed.mute[c] ? Math.exp(-f * 1.7) : 0; b.swell[lv] = kit.ease(b.swell[lv], want, dt, 0.06 + 0.05 * lv);
      if (k !== last[lv]) { last[lv] = k; if (live && lv > 1 && want > 0.3 && home && home.s && rank && !kit.calm()) kit.crest(home.s, home.x, home.z, 0.08 + 0.03 * lv); } }      // 💦 the slow rings mingle with the goo they stand on
    if ((tailT -= dt) < 0) { tailT = 0.25; tailSum = sumTail(); if (!takenSum) takenSum = b.first === undefined ? tailSum : 1; b.first = 1; } b.news = kit.ease(b.news, tailSum && tailSum !== takenSum ? 1 : 0, dt, 0.4);
    picture(dt);
  }
  b.stutterOn = () => { const p = b.pos, c = Math.floor(p) * 2 + 7; stutAt = Math.max(p, done); stutB = stutA = -1; for (let i = 0; i < 8; i++) { const k = ((c - i) % 8 + 8) % 8; if (seed.mute[k]) continue; if (stutB < 0) stutB = k; else { stutA = k; break; } } if (stutB < 0) stutB = 0; if (stutA < 0) stutA = stutB; b.stutter = p; };
  b.swarmOn = () => { b.swarmAt = Math.max(b.pos, done); b.swarm = 1; ends.fill(0); };
  /** What the formula says between two places on the beat, without a sound. */
  function steps(from, to) { log = []; walk(from, to); const l = log; log = null; return l; }
  return b;
}

// ═══════════════════════════════════════════════════════════════ 💎 what all three are made of ═══
// Wet goo under one lamp that hangs behind the viewer's left shoulder: a deep body, light that comes out at the far side, a thin film at the edge, one bright window in the skin
// uRich: 1, or 0 where the headset is busy: then the skin has its colour, its light and its one window, and the lesser gleams are left out
const lib = (kit) => `${kit.glsl.HEAD}${kit.glsl.PAL}
uniform float uRich;
const float HUE[5]=float[5](.30,.13,-.37,.13,-.20);      // the film at the edge of each colour: chosen so that the two never mix to brown
const vec3 LVC[5]=vec3[5](vec3(0.,.70,1.),vec3(.80,.16,1.),vec3(1.,.03,.55),vec3(.40,.08,1.),vec3(1.,.46,.10));
vec3 roll(vec3 C){ float m=max(C.r,max(C.g,C.b)); return m>.7?C*(.7+.30*(1.-exp(-(m-.7)*2.)))/m:C; }
vec3 wetter(vec3 n,vec3 v,vec3 c,float hue,float glow,float thick,float small){
  float nv=clamp(dot(n,v),0.,1.),f=1.-nv; vec3 S=cross(v,vec3(0.,1.,0.)),L=normalize(v*.50+vec3(0.,.80,0.)+S*.50),r=reflect(-v,n),film=pal(hue+.20+.50*f);
  float k=clamp(.40+.60*dot(n,L),0.,1.),out1=max(dot(n,normalize(v*.95-L*.80)),0.); out1*=out1;
  vec3 deep=c*c*.16+vec3(.045,.004,.095),C=mix(deep,c*.62,k*k*.78); C+=c*(out1*out1*1.35+.22*out1)*thick+mix(c,film,.6)*nv*nv*nv*.16; C+=c*glow*(.22+.95*nv*nv)+mix(c,vec3(1.,.78,.92),.62)*glow*pow(nv,4.)*.85;
  C=mix(roll(C),film*1.05,clamp(f*f*.55+f*f*f*f*.6,0.,.92)); if(uRich<.5){ float d=dot(r,L); return C+mix(film,vec3(1.,.93,.98),.78)*smoothstep(mix(.88,.962,small),mix(.945,.980,small),d)*mix(.86,.62,small); }
  float d=dot(r,L),win=smoothstep(mix(.88,.962,small),mix(.945,.980,small),small>0.?dot(r,normalize(v*.05+vec3(0.,.80,0.)+S*.62)):d),halo=pow(max(d,0.),7.),strip=smoothstep(.17,.0,abs(dot(r,normalize(S+vec3(1e-3)))+.60))*smoothstep(-.1,.5,r.y);
  return roll(C+film*strip*.34+film*halo*.16)+mix(film,vec3(1.,.93,.98),.78)*win*mix(.86,.62,small); }
vec3 wet(vec3 n,vec3 v,vec3 c,float hue,float glow,float thick){ return wetter(n,v,c,hue,glow,thick,0.); }
vec3 ramp(float t){ vec3 a=vec3(.030,.0,.12),b=vec3(.36,.0,.80),c=vec3(.94,.0,.60),d=vec3(1.,.36,.50),e=vec3(.05,.80,1.); t=fract(t); vec3 k=mix(a,b,smoothstep(0.,.28,t)); k=mix(k,c,smoothstep(.28,.55,t)); k=mix(k,d,smoothstep(.55,.72,t)); k=mix(k,e,smoothstep(.72,.90,t)); return mix(k,a,smoothstep(.93,1.,t)); }`;
const EYE = `vec3 eyeAt(){ return -(viewMatrix[3].xyz*mat3(viewMatrix)); }`;
/** The outline all three share: a ring that is round or nearly square, a rope of three wet strands. `gO` = half width, half depth, how square, how thick. */
const RIM = `uniform vec4 gO; uniform float gK;
float outline(float a){ float s=abs(sin(a))/gO.x,c=abs(cos(a))/gO.y; return pow(pow(s,gO.z)+pow(c,gO.z),-1./gO.z); }`;
const ROPE = `vec3 ropeAt(float a,float b){ float r=outline(a),w=gO.w*(1.+.17*cos(3.*b-a*12.+uT*.3)+.08*sin(a*5.+uT*.5)+BUMP); return vec3(sin(a)*(r+w*cos(b)),.0046+w*(.75+.95*sin(b)),-cos(a)*(r+w*cos(b))); }`;

/** The skin of the rope for each point of the picture: worked out for the corners alone, a reflection on it would be torn to pieces. Its frame (out, up, along) comes over ready. */
const ROPE_OUT = `vRx=vRy=vRz=vec3(0.); if(kind==3){ float a0=position.x,r0=outline(a0),r1=outline(a0+.01); vec3 g=normalize(vec3(sin(a0+.01)*r1-sin(a0)*r0,0.,-cos(a0+.01)*r1+cos(a0)*r0)); mat3 M=mat3(modelMatrix); vRx=M*vec3(-g.z,0.,g.x); vRy=M[1]; vRz=M*g; }`;
const ROPE_N = `vec3 ropeN(float a,float b){ float s=3.*b-a*12.+uT*.3,db=-.51*sin(s),da=.05*sin(s); vec3 n=vec3(cos(b),sin(b),0.),t=vec3(-sin(b),cos(b),0.); return normalize(n-t*db*.85-vec3(0.,0.,1.)*da); }`;

/** Collects what one draw holds. Every point carries four numbers of its own: what it belongs to. */
function heap() {
  const P = [], N = [], Q = [], I = [];
  return {
    P, N, Q, I,
    /** Rows of points round an axis, or along a tube: `at(u, w)` gives [x, y, z, nx, ny, nz]. closed: the last column is the first one again. */
    sheet(nu, nw, at, part, closed = false) { const o = P.length / 3, cols = closed ? nu : nu + 1; for (let w = 0; w <= nw; w++) for (let u = 0; u < cols; u++) { const q = at(u / nu, w / nw); P.push(q[0], q[1], q[2]); N.push(q[3] || 0, q[4] === undefined ? 1 : q[4], q[5] || 0); Q.push(...part); } for (let w = 0; w < nw; w++) for (let u = 0; u < nu; u++) { const a = o + w * cols + u, b = o + w * cols + (u + 1) % cols, c = a + cols, d = b + cols; I.push(a, b, c, b, d, c); } },
    /** A drop: a dome that is round outside and drawn out to a tail inside (`tail` 0 = a dome). Outward is +z. */
    drop(seg, rows, tail, part) { const f = (u, w) => { const a = u * TAU, th = w * Math.PI * 0.62, s = Math.sin(th), y = Math.cos(th) + 0.36, z = Math.cos(a) * s, x = Math.sin(a) * s, k = z < 0 ? z * z * tail : 0; return [x * (1 - 0.62 * k), y, z < 0 ? z * (1 + 0.95 * tail * -z) : z]; };
      this.sheet(seg, rows, (u, w) => { const p = f(u, Math.max(w, 0.001)), e = 1e-3, a = f(u + e, Math.max(w, 0.03)), b = f(u - e, Math.max(w, 0.03)), c = f(u, Math.min(1, w + 0.02)), d = f(u, Math.max(0.001, w - 0.02)); const x1 = a[0] - b[0], y1 = a[1] - b[1], z1 = a[2] - b[2], x2 = c[0] - d[0], y2 = c[1] - d[1], z2 = c[2] - d[2]; let nx = y2 * z1 - z2 * y1, ny = z2 * x1 - x2 * z1, nz = x2 * y1 - y2 * x1; const l = Math.hypot(nx, ny, nz) || 1; if (w < 0.02) { nx = 0; ny = l; nz = 0; } return [...p, nx / l, ny / l, nz / l]; }, part, true); },
    mark() { return I.length; },
    done(THREE) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(Q, 4)); g.setIndex(I); return g; },
  };
}
/** The floor of an instrument: fans out to its rim. x = angle, z = how far out. */
const floorOf = (THREE, seg, rows) => { const h = heap(); h.sheet(seg, rows, (u, w) => [u * TAU, 0, Math.max(0.0001, w ** 0.8)], [0, 0, 0, 0]); return h.done(THREE); };

/** What a part needs whoever it is: its two draws, true size, the fine and the plain form, and where each finger is. */
function bodyOf(kit, I, kind, { body, plate, cuts, own, order = 1.6 }) {
  const rich = own.uRich = { value: 1 }, { THREE } = kit, group = new THREE.Group(), inner = new THREE.Group(), side = { ...kit.over, depthWrite: true, side: THREE.DoubleSide };      // opaque, but painted among the see-through things: the sky of this room is one of those, and covers whatever came before it
    I.wide = kind.w; group.name = kind.id; group.add(inner);
  const A = new THREE.Mesh(body.geo, kit.raw(body.v, body.f, side, own)), B = new THREE.Mesh(plate.geo, kit.raw(plate.v, plate.f, side, own)); for (const m of [A, B]) { m.frustumCulled = false; inner.add(m); } A.renderOrder = order; B.renderOrder = order + 0.01;
  const grips = Array.from({ length: 12 }, () => ({ c: null, cell: -1, x: 0, z: 0, v: 0, a: 0, moved: false, fired: false, flipped: false, alone: true, woke: false }));
  let fine = null; const tris = cuts[0] / 3 + plate.geo.index.count / 3;
  return { group, inner, grips, tris,
    /** Metres of the kind's own drawing for one metre of the contact, whether the host puts the size into the frame or not. */
    q: () => { const e = I.m.elements; return (Math.hypot(e[0], e[1], e[2]) || 1) * kind.w / (2 * I.hw || kind.w); },
    grip(c, make) { let f = null; for (const g of grips) { if (g.c === c) return g; if (!g.c && !f) f = g; } if (!make) return null; f = f || grips[0]; f.c = c; f.moved = f.fired = f.flipped = f.woke = false; f.alone = true; f.a = f.v = 0; return f; },
    free(g) { g.c = null; g.cell = -1; },
    fit(level) { const e = group.matrixWorld.elements, s = Math.hypot(e[0], e[1], e[2]) || 1, want = 2 * I.hw / kind.w, k = s > 0.02 ? want / s : 1; if (Math.abs(inner.scale.x - k) > 1e-4) inner.scale.setScalar(k); rich.value = level > 1 ? 1 : 0; const f = level > 0; if (f !== fine) { fine = f; if (f) body.geo.setDrawRange(0, cuts[0]); else body.geo.setDrawRange(cuts[0], cuts[1] - cuts[0]); } } };
}
const fire = (part, cell, v = 0.9) => { const c = { on: true, who: 'bench', hand: -1, cell, x: 0, z: 0, depth: 0, v, u: 0, w: 0, age: 0, far: false }; part.on(c); part.off(c); };      // for the bench: one tap
const grown = (I) => (I.k === undefined ? 1 : I.k);
const v_ = { a: null };       // made at the first build: there is no THREE before
const feel = (kit, c, amp, ms) => { if (c.hand >= 0) kit.buzz(c.hand, amp, ms); };
const tipIn = (kit, I, h, j, q, out) => { out.set(h.j[j * 3], h.j[j * 3 + 1], h.j[j * 3 + 2]).applyMatrix4(I.inv); out.x *= q; out.z *= q; return out; };

// ═══════════════════════════════════════════════════════════════ 🌀 the nest ═══
// cells: 0-39 the jewels (ring * 8 + step), 40-44 the bands between them, 45 the heart, 46 the rim
const HEART = 45, EDGE = 46, HEART_R = 0.026, RIM_R = 0.190, JEWEL = 0.0172;
const ringR = Float64Array.from({ length: LV }, (_, i) => R0 * RATIO ** i);
const NEST_V = (kit) => `${lib(kit)}
in vec3 position,normal; in vec4 part; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform float uT,gRun,gPull; uniform float gS[5]; uniform vec4 gL[5]; uniform vec2 gSeed[8]; uniform vec4 gHot[12]; uniform vec4 gRim,gHeart;
out vec3 vN,vE,vL,vRx,vRy,vRz; flat out vec4 vK; out vec2 vG;
${EYE}${RIM}
#define BUMP pearl(a)*.42
float pearl(float a){ float x=(a+gRim.x)/TAU; vec2 m=abs(gRim.yz),d=abs(fract(x*m)-.5)*.2/m*TAU; vec2 p=exp(-d*d*5200.); return mix(p.x,p.y,gRim.w); }
${ROPE}
float hot(int c){ return gHot[c>>2][c&3]; }
float leanAt(float deg){ float x=deg-2.5; return 1.+x/(1.+abs(x)*.09)*.034; }
float bowl(float r){ return .0020+.0062*r*r/.0361; }
float unfold(int lv){ float x=clamp(gK*1.7-.14*float(4-lv),0.,1.); return x*x*(3.-2.*x); }
// a ring is the melody as a closed curve: between two jewels it goes over softly from one degree to the next
float ringAt(int lv,float x){ x=mod(x,8.); int k=int(x); float f=fract(x); return gL[lv].z*mix(leanAt(gSeed[k&7].x),leanAt(gSeed[(k+1)&7].x),f*f*(3.-2.*f)); }
float rise(int lv){ return gPull*float(lv)*.0085; }
vec3 bandAt(int lv,float a,float b){ float x=mod((a-TWISTED(lv))/TAU*8.,8.),r=ringAt(lv,x)*unfold(lv),op=gL[lv].x,nr=pow(.5+.5*cos(x*TAU),5.); float d=mod(gS[lv]-x,8.),s=gL[lv].z/${R0},head=exp(-d*1.6)+exp(-(8.-d)*7.); float w=s*(.0017+.0017*op+.0030*nr*op+.0020*head*gRun*op+.0016*gL[lv].y)*(1.+.5*hot(40+lv)); w=max(w,.00105*unfold(lv)); return vec3(sin(a)*(r+w*cos(b)),bowl(r)+rise(lv)*op+w*(.35+1.05*sin(b)),-cos(a)*(r+w*cos(b))); }
void main(){ int kind=int(part.x+.5),lv=int(part.y+.5),k=int(part.z+.5); vec3 p,n; vK=vec4(part.xyz,0.); vG=vec2(0.); vL=position;
  if(kind==0){ // 💎 a jewel
    float d=mod(gS[lv]-float(k),8.),op=gL[lv].x,sn=gSeed[k].y,h=hot(lv*8+k); float lit=clamp(smoothstep(7.45,8.,d)+1.-smoothstep(.10,1.25,d),0.,1.)*gRun*op, rip=exp(-pow((length(vec2(gL[lv].z))/1.414-gHeart.z)*26.,2.))*gHeart.w;
    float u=unfold(lv),r=ringAt(lv,float(k)),a=float(k)*TAU/8.+TWISTED(lv),s=gL[lv].w*mix(.46,1.,op)*mix(.60,1.,sn)*u*(1.+.13*lit*sn+.16*rip); vec3 q=position*s*vec3(1.+.14*h,(.92+.22*lit*sn)*(1.-.42*h),1.+.14*h);
    vec3 e=vec3(sin(a),0.,-cos(a)),t=vec3(-cos(a),0.,-sin(a)); p=e*(r*u+q.z)+t*q.x; p.y=bowl(r)+rise(lv)*op+q.y*.80-.001; n=normalize(e*normal.z+t*normal.x+vec3(0.,normal.y,0.)); vG=vec2(lit*mix(.14,1.,sn)+rip*.5+h*.45,sn); vK.w=op; }
  else if(kind==1){ float a=position.x,b=position.y,e=.004; p=bandAt(lv,a,b); n=normalize(cross(bandAt(lv,a,b+.02)-p,bandAt(lv,a+e,b)-p)); float x=mod((a-TWISTED(lv))/TAU*8.,8.),d=mod(gS[lv]-x,8.); vG=vec2((exp(-d*1.1)+exp(-(8.-d)*6.))*gRun*gL[lv].x+gL[lv].y*.35+hot(40+lv)*.6,x); vK.w=gL[lv].x; }
  else if(kind==2){ float h=hot(${HEART}),s=${HEART_R}*(.86+.05*gHeart.x)*unfold(4); p=position*s*vec3(1.+.10*h,.86*(1.-.35*h),1.+.10*h); p.y+=bowl(0.)-.002+gPull*.040; n=normalize(normal*vec3(1.,1.15,1.)); vG=vec2(gHeart.x,h); }
  else { float a=position.x,b=position.y; p=ropeAt(a,b); n=normalize(cross(ropeAt(a,b+.03)-p,ropeAt(a+.006,b)-p)); p.xz*=mix(.2,1.,unfold(0)); vG=vec2(pearl(a),a); }
  ${ROPE_OUT}
  vec4 w=modelMatrix*vec4(p,1.); vN=mat3(modelMatrix)*n; vE=eyeAt()-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; if(gK<.02) gl_Position=vec4(2.,2.,2.,1.); }`.replace(/TWISTED\(lv\)/g, `(${TWIST}+gPull*.10)*float(lv)`);
const NEST_F = (kit) => `${lib(kit)}
in vec3 vN,vE,vL,vRx,vRy,vRz; flat in vec4 vK; in vec2 vG; out vec4 o; uniform float uT,uLum,gRun; uniform vec4 gRim,gHeart; ${ROPE_N}
void main(){ vec3 n=normalize(vN),v=normalize(vE); if(dot(n,v)<0.) n=-n; int kind=int(vK.x+.5),lv=int(vK.y+.5); vec3 C;
  if(kind==0){ vec3 c=LVC[lv]; float on1=vK.w,sn=vG.y; vec3 full=wet(n,v,c,HUE[lv]+vL.y*.08,vG.x*1.1+.12*on1,1.),dim=wet(n,v,c*.16+vec3(.035,.0,.06),.7+.1*vL.y,vG.x*.35,.25); C=mix(dim,full,mix(.10,1.,on1)*mix(.12,1.,sn));
    float seedling=smoothstep(.42,.0,length(vL.xz-vec2(0.,.05)))*sn*on1; C+=mix(c,vec3(1.,.85,.95),.5)*seedling*(.10+.55*vG.x)*max(n.y,0.); }
  else if(kind==1){ vec3 c=mix(LVC[lv],pal(.5+.1*vG.y),.18); C=wet(n,v,c*mix(.32,1.,vK.w),HUE[lv],vG.x*1.25,.6); C=mix(c*.26+vec3(.03,0.,.06),C,.20+.80*vK.w); }
  else if(kind==2){ vec2 q=vL.xz-(v.xz/max(v.y,.35))*.20; float r=length(q),a=atan(q.y,q.x),sp=.5+.5*sin(a*2.+log(r+.06)*6.5-uT*.7*(.4+.6*gRun)),core=smoothstep(.75,.0,r); vec3 c=mix(vec3(1.,.05,.50),vec3(1.,.48,.16),clamp(.35+gHeart.y*.9,0.,1.)); C=wetter(n,v,c,-.37,.06+.45*vG.x,1.,1.); float arm=smoothstep(.35,.95,sp)*smoothstep(1.02,.7,r); C*=mix(.38,1.,max(arm,smoothstep(.7,1.,r))); C=roll(C+c*arm*(.45+.75*vG.x)+mix(c,vec3(1.,.38,.55),.7)*exp(-r*r*9.)*(.55+1.*vG.x)); }
  else { n=normalize(mat3(vRx,vRy,vRz)*ropeN(vG.y,vL.y)); vec3 c=mix(vec3(.34,.02,.75),vec3(.95,.0,.50),.5+.5*sin(vG.y*2.+uT*.15)); C=wet(n,v,c,.55+vG.y*.32+uT*.01,.04+.25*gHeart.w,.8); vec3 g=(gRim.w>.5?gRim.z:gRim.y)<0.?vec3(.0,.55,1.):vec3(1.,.50,.14);      // rose gold climbs, cyan goes down
     C=mix(C,wet(n,v,g,.33,.75,1.),smoothstep(.30,.42,vG.x*exp(-pow(vL.y-1.15,2.)*1.5))); }
  o=vec4(C*uLum,1.); }`;
const FLOOR_V = (kit, bowl) => `${lib(kit)}
in vec3 position; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform float uT; out vec3 vP,vE; ${EYE}${RIM}
void main(){ float a=position.x,r=outline(a)*position.z*mix(.2,1.,smoothstep(0.,.6,gK)); vP=vec3(sin(a)*r,${bowl},-cos(a)*r); vec4 w=modelMatrix*vec4(vP,1.); vE=(eyeAt()-w.xyz)*mat3(modelMatrix)/dot(modelMatrix[0].xyz,modelMatrix[0].xyz); gl_Position=projectionMatrix*viewMatrix*w; if(gK<.02) gl_Position=vec4(2.,2.,2.,1.); }`;
/** The picture of the melody, seen through a skin of water: `fractal(z)` = colour, `gN` its slope. A new one spreads from the middle. */
const JULIA = `uniform sampler2D gJa,gJb; uniform float gWipe; vec2 gN; float gH;
vec4 look(sampler2D s,vec2 z){ return texture(s,z/3.+.5); }
vec3 julia(vec2 z,float hue,float gain){ float r=length(z)/1.45; vec4 J=look(gJb,z); if(gWipe<1.3) J=mix(look(gJa,z),J,smoothstep(-.05,.10,gWipe*1.3-r)); gN=J.ba*2.-1.; gH=J.r; float edge=exp(-pow((gWipe*1.3-r)*9.,2.))*step(gWipe,1.4),l=dot(gN,vec2(-.55,-.83)),deep=smoothstep(.10,.62,J.r);
  float x=J.r+.05*sin(hue); vec3 C=mix(vec3(.028,.0,.10),vec3(.07,.09,.72),smoothstep(.12,.27,x)); C=mix(C,vec3(.46,.0,.98),smoothstep(.25,.38,x)); float g=J.g; vec3 I=mix(vec3(1.,.16,.24),vec3(1.,.0,.56),smoothstep(.45,.66,g)); I=mix(I,vec3(.56,.02,1.),smoothstep(.70,.83,g)); I=mix(I,vec3(.05,.26,1.),smoothstep(.84,.93,g)); I=mix(I,vec3(.0,.66,1.),smoothstep(.94,1.,g)); C=mix(C,I,smoothstep(.34,.54,x));      // one way only, from the void to rose gold: colours that go round and round turn to grey where the threads are finer than the eye
  C*=.72+.40*l; return C*gain+vec3(1.,.35,.7)*edge*.35; }`;
const NEST_FLOOR_F = (kit) => `${lib(kit)}
in vec3 vP,vE; out vec4 o; uniform float uT,uLum,gRun,gTurn; uniform float gS[5]; uniform vec4 gL[5]; uniform vec2 gSeed[8]; uniform vec4 gTip[2],gHeart; ${JULIA}
float leanAt(float deg){ float x=deg-2.5; return 1.+x/(1.+abs(x)*.09)*.034; }
void main(){ vec3 v=normalize(vE); vec2 p=vP.xz; float r=length(p),a=atan(p.x,-p.y); if(!gl_FrontFacing&&v.y<0.){ vec3 c=vec3(.05,.008,.10)+pal(.6+r*2.)*.16*smoothstep(.10,.19,r); o=vec4(c*uLum,1.); return; }
  float c1=cos(gTurn),s1=sin(gTurn),pass=max(v.y,.25); vec2 z=mat2(c1,s1,-s1,c1)*(p-v.xz/pass*.006)/.190*1.36; vec3 C=julia(z,uT*.21,.66);      // it lies a little below the skin
  float hum=0.; for(int i=0;i<5;i++) hum+=gL[i].y*exp(-pow((r-gL[i].z)*42.,2.)); C*=.70+.42*gRun+.75*hum;
  // each jewel darkens the water it stands in and throws its own colour into it. Only the nearest one is asked: which ring, which step
  float dark=1.; vec3 tint=vec3(0.); for(int i=0;i<5;i++){ if(abs(r-gL[i].z)>gL[i].z*.2+gL[i].w*5.5) continue; float x=mod((a-(${TWIST})*float(i))/TAU*8.+8.,8.),u=floor(x+.5); int k=int(u)&7; float R=gL[i].z*leanAt(gSeed[k].x); vec2 q=vec2(r-R,sqrt(r*R)*(x-u)*TAU/8.); float d=length(q)/gL[i].w; if(d>5.5) continue; float dl=mod(gS[i]-float(k),8.),lit=clamp(smoothstep(7.45,8.,dl)+1.-smoothstep(.10,1.4,dl),0.,1.)*gRun*gL[i].x*gSeed[k].y; dark*=mix(1.,smoothstep(.55,1.9,d),.80*mix(.5,1.,gL[i].x)); tint+=LVC[i]*(.16*gL[i].x*gSeed[k].y+1.9*lit)*exp(-max(d-.9,0.)*1.15); }
  dark*=smoothstep(.018,.040,r)*.75+.25; dark*=1.-.75*smoothstep(.176,.190,r); C=C*dark+tint*.62; C+=vec3(1.,.28,.35)*exp(-max(r-.024,0.)*70.)*(.10+.42*gHeart.x);
  C+=pal(gHeart.y*.3+.2)*exp(-pow((r-gHeart.z)*34.,2.))*gHeart.w*.55;       // the ripple of a new melody
  vec3 n=normalize(vec3(gN.x*.16+.05*sin(p.x*90.+uT*.8),1.,gN.y*.16+.05*sin(p.y*84.-uT*.7)));
  for(int i=0;i<2;i++){ if(gTip[i].w<.004) continue; vec2 q=p-gTip[i].xz; float d=length(q),w=gTip[i].w*smoothstep(.07,.0,gTip[i].y); C*=1.-.55*w*smoothstep(.012+gTip[i].y*.35,.0,d-.004); C+=vec3(1.,.30,.75)*w*exp(-d*d*2600.)*.22; }      // a finger over it throws a shadow: so one sees how high it is
  float f=1.-clamp(dot(n,v),0.,1.); vec3 film=pal(.58+.35*f+.4*r); vec3 rr=reflect(-v,n); C=roll(C)+film*(pow(f,3.)*.45+.10*smoothstep(.35,.9,rr.y)*(1.-.6*gRun));
  o=vec4(C*uLum,1.); }`;

const nest = {
  id: 'nest', word: 'Nest', hue: 0.86, w: 0.42, d: 0.42, row: 'steps', presets: PRESETS.map((p) => p.word),
  svg: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.200a4.800 4.800 0 1 0 0 9.600 4.800 4.800 0 0 0 0-9.600zM12 10.600a1.400 1.400 0 1 0 0 2.800 1.400 1.400 0 0 0 0-2.800zM12 1.600v2.800M12 19.600v2.800M1.600 12h2.800M19.600 12h2.800',
  cells: () => 47,
  cellAt(I, x, z, last = -1) {
    const e = I.m.elements, q = (Math.hypot(e[0], e[1], e[2]) || 1) * nest.w / (2 * I.hw); x *= q; z *= q; const r = Math.hypot(x, z), more = 0.005, b = I.part && I.part.brain, deg = b ? b.seed.deg : PRESETS[0].deg; if (r > (last === EDGE ? 0.236 : 0.216)) return -1;
    if (last === EDGE ? r > RIM_R - 0.026 : r > RIM_R - 0.005) return EDGE;
    if (last >= 0 && last < 40) { const i = last >> 3, k = last & 7; let da = Math.atan2(x, -z) - k * TAU / 8 - TWIST * i; da -= Math.round(da / TAU) * TAU; if (r > ringR[i] * 0.62 && r < ringR[i] * 1.36 && Math.abs(da) < TAU / 18) return last; }      // whoever pulls a jewel in or out keeps it, also over the next ring
    if (r < HEART_R + (last === HEART ? 0.008 : 0.002)) return HEART;
    let lv = -1, best = 9, step = 0; const a = Math.atan2(x, -z); for (let i = 0; i < LV; i++) { const f = ((a - TWIST * i) / TAU * 8 + 16) % 8, k = Math.round(f) % 8, R = ringR[i] * lean(deg[k]), b_ = k * TAU / 8 + TWIST * i, d = Math.hypot(x - Math.sin(b_) * R, z + Math.cos(b_) * R) - Math.max(JEWEL * RATIO ** i + 0.003, 0.0095) - (last === i * 8 + k ? more : 0); if (d < best) { best = d; lv = i; step = k; } }
    if (best <= 0) return lv * 8 + step; if (last >= 0 && last < 40 && best < more) return last;
    // the band between two jewels: only its own line counts. A whole ring must not go out because a finger missed a jewel
    let near = 9, band = -1; for (let i = 0; i < LV; i++) { const f = ((a - TWIST * i) / TAU * 8 + 16) % 8, k = Math.floor(f), g = f - k, w = g * g * (3 - 2 * g), R = ringR[i] * (lean(deg[k % 8]) * (1 - w) + lean(deg[(k + 1) % 8]) * w), d = Math.abs(r - R) - (last === 40 + i ? more : 0); if (d < near) { near = d; band = i; } }
    return near < Math.min(0.009, ringR[band] * 0.11) && best > 0.003 ? 40 + band : -1;
  },
  spot(I, cell, out) { const b = I.part && I.part.brain, deg = b ? b.seed.deg : PRESETS[0].deg; if (cell >= HEART) { out[0] = 0; out[1] = cell === HEART ? 0 : RIM_R + 0.007; return out; } const lv = cell < 40 ? cell >> 3 : cell - 40, k = cell < 40 ? cell & 7 : 2.5, d = cell < 40 ? lean(deg[k]) : (lean(deg[2]) + lean(deg[3])) / 2, a = k * TAU / 8 + TWIST * lv; out[0] = Math.sin(a) * ringR[lv] * d; out[1] = -Math.cos(a) * ringR[lv] * d; return out; },
  build(kit, I, host) {
    const { THREE, clamp, ease } = kit, b = brainOf(kit, host), h = heap(); v_.a = v_.a || new THREE.Vector3();
    const all = (seg, rows, along, rim, sides) => { for (let lv = 0; lv < LV; lv++) for (let k = 0; k < 8; k++) h.drop(lv > 2 && seg > 8 ? seg - 3 : seg, lv > 2 && rows > 3 ? rows - 1 : rows, 1, [0, lv, k, 0]); for (let lv = 0; lv < LV; lv++) h.sheet(along - lv * 6 * (along > 40 ? 1 : 0), 3, (u, w) => [u * TAU, w * Math.PI, 0], [1, lv, 0, 0]); h.drop(seg * 2, rows + 1, 0, [2, 0, 0, 0]); h.sheet(rim, sides, (u, w) => [u * TAU, -0.6 + w * (Math.PI + 1.2), 0], [3, 0, 0, 0]); return h.mark(); };
    const cut0 = all(12, 5, 80, 132, 6), cut1 = all(8, 3, 32, 60, 4), own = { gK: { value: 1 }, gRun: { value: 0 }, gPull: { value: 0 }, gTurn: { value: 0 }, gS: { value: b.s }, gL: { value: new Float32Array(20) }, gSeed: { value: new Float32Array(16) }, gHot: { value: new Float32Array(48) }, gRim: { value: new THREE.Vector4(0, 7, 7, 0) }, gHeart: { value: new THREE.Vector4(0, 0, 9, 0) }, gTip: { value: new Float32Array(8) }, gO: { value: new THREE.Vector4(0.1985, 0.1985, 2, 0.0070) }, gJa: b.pic.a, gJb: b.pic.b, gWipe: b.pic.wipe };
    const B = bodyOf(kit, I, nest, { body: { geo: h.done(THREE), v: NEST_V(kit), f: NEST_F(kit) }, plate: { geo: floorOf(THREE, 72, 4), v: FLOOR_V(kit, '.0012+.0062*r*r/.0361'), f: NEST_FLOOR_F(kit) }, cuts: [cut0, cut1], own });
    const L = own.gL.value, S = own.gSeed.value, hot = own.gHot.value, tip = own.gTip.value, rim = own.gRim.value, open = new Float32Array(LV), pull = { t: 0, on: false, d0: 0, was: 0, lift: 0 }; let q = 1, ivWas = b.iv, fill = 0, still = 0, sx = 0, sy = 0, sz = 0, lx = 0, lz = 0, set1 = false, cost = 0;
    for (let i = 0; i < LV; i++) { L[i * 4 + 2] = ringR[i]; L[i * 4 + 3] = JEWEL * RATIO ** i; open[i] = b.on[i]; } for (let k = 0; k < 8; k++) { S[k * 2] = b.seed.deg[k]; S[k * 2 + 1] = b.seed.mute[k] ? 0 : 1; }
    const swirl = (x, z) => Math.atan2(x, -z), me = { seen: -9 }; let told = b.local; b.bodies.push(me);

    /** 💕 Two palms that look at each other over the nest pull it apart: twelve centimetres a ring. */
    function stretch(dt, play) {
      const hs = kit.hands, a = hs[0], c = hs[1]; let good = !!(a && c && a.live && c.live && a.kind !== 'screen' && c.kind !== 'screen' && a.fist < 0.5 && c.fist < 0.5), d = 0;
      if (good) { d = a.palm.distanceTo(c.palm); const dx = (c.palm.x - a.palm.x) / (d || 1), dy = (c.palm.y - a.palm.y) / (d || 1), dz = (c.palm.z - a.palm.z) / (d || 1), fa = a.N.x * dx + a.N.y * dy + a.N.z * dz, fc = -(c.N.x * dx + c.N.y * dy + c.N.z * dz), lim = pull.on ? 0.25 : 0.62; v_.a.copy(a.palm).add(c.palm).multiplyScalar(0.5).applyMatrix4(I.inv); const y = v_.a.y, r = Math.hypot(v_.a.x, v_.a.z) * q; good = fa > lim && fc > lim && r < (pull.on ? 0.26 : 0.17) && y > 0.02 && y < (pull.on ? 0.55 : 0.34) && d < 0.95; }
      if (good && !pull.on) for (let i = 0; i < 2; i++) if ((kit.hold[i] && kit.hold[i] !== 'ins') || (!kit.hold[i] && play && play.toysHold && play.toysHold[i])) good = false;
      pull.t = good ? Math.min(0.3, pull.t + dt) : Math.max(0, pull.t - dt * 2); if (!pull.on && pull.t > 0.18 && good) { pull.on = true; b.touch(); pull.was = Math.max(1, b.depth()); pull.d0 = d - (pull.was - 1) * 0.12; } else if (pull.on && pull.t <= 0) pull.on = false;
      if (pull.on && good) { kit.hold[0] = kit.hold[0] || 'ins'; kit.hold[1] = kit.hold[1] || 'ins'; kit.mute.pair = 1; kit.mute.cross = Math.max(kit.mute.cross, 1); let x = (d - pull.d0) / 0.12 + 1; const past = x > LV + 0.2 ? x - LV - 0.2 : x < 0.8 ? x - 0.8 : 0; pull.d0 += past * 0.12; x -= past; let n = pull.was; while (n < LV && x > n + 0.625) n++; while (n > 1 && x < n - 0.625) n--; if (n !== pull.was) { const up = n > pull.was; pull.was = n; b.setDepth(n); b.sing(I, n - 1, 0, up ? 0.5 : 0.35); kit.buzz(0, 0.4, 18); kit.buzz(1, 0.4, 18); } }
      pull.lift = ease(pull.lift, pull.on ? clamp(0.35 + (d - 0.15) * 1.6) : 0, dt, 0.16);
    }

    const part = {
      group: B.group, tris: B.tris, brain: b, get rev() { return b.rev; }, get cost() { return cost; },
      on(c) {
        const g = B.grip(c, true); g.cell = c.cell; g.x = c.x * q; g.z = c.z * q; const vel = loud(c.v), cell = c.cell; if (cell < 0) return; if (cell < 48) hot[cell] = 1;
        if (c.far) { if (cell < 40) b.sing(I, cell >> 3, cell & 7, vel); return; }      // another person's hand: its note and its light. What it changed comes by itself
        const slept = b.touch(); g.alone = true; if (c.hand >= 0) for (const o of B.grips) if (o !== g && o.c && o.c.hand === c.hand) { g.alone = o.alone && o.cell < 40 && cell < 40; if (o.cell >= 40) o.alone = false; if (!g.alone) break; }      // a thumb or a curled finger that comes down beside the one that points: it sounds, but changes nothing
        if (cell < 40) { const k = cell & 7; g.v = b.seed.deg[k]; b.sing(I, cell >> 3, k, vel); if (!slept && g.alone) { b.seed.mute[k] ^= 1; g.flipped = true; b.seed.rev++; } }
        else if (cell < 45) { const lv = cell - 40; g.woke = slept && b.on[lv] === 1; b.sing(I, lv, 0, vel * (b.on[lv] ? 0.35 : 0.8)); }      // it sounds at once and turns when the finger leaves: then one knows that it was meant
        else if (cell === HEART) { if (!g.alone) return; if (!b.take()) { b.ripT = performance.now() / 1000; b.ripHue = 0.1; } b.sound(I, 0, 2, 0.45 * vel, 4, 1.4); }
        else { g.a = swirl(g.x, g.z); }
      },
      drag(c) {
        const g = B.grip(c, false); if (!g || c.far) return; const x = c.x * q, z = c.z * q, cell = g.cell; if (cell >= 0 && cell < 48) hot[cell] = 1;
        if (cell >= 0 && cell < 40) { const k = cell & 7, lv = cell >> 3, a = k * TAU / 8 + TWIST * lv, d = (x - g.x) * Math.sin(a) - (z - g.z) * Math.cos(a), want = clamp(Math.round(g.v + d / 0.0042), -7, 14); if (!g.moved && Math.abs(d) > 0.0055) { g.moved = true; if (g.flipped) { b.seed.mute[k] ^= 1; b.seed.rev++; } if (b.seed.mute[k]) { b.seed.mute[k] = 0; b.seed.rev++; } }
          if (g.moved && want !== b.seed.deg[k] && Math.abs(g.v + d / 0.0042 - b.seed.deg[k]) > 0.62) { b.seed.deg[k] = want; b.seed.rev++; b.sing(I, lv, k, 0.42); feel(kit, c, 0.22, 9); } }
        else if (cell === EDGE) { let d = swirl(x, z) - g.a; d -= Math.round(d / TAU) * TAU; if (Math.abs(d) > 0.02) g.moved = true; rim.x += (d - g.v) * -1; g.v = d; if (Math.abs(d) > 0.42) { g.a = swirl(x, z); g.v = 0; g.fired = true; b.interval(d > 0 ? 1 : -1); tell(c); } }
        else if (cell === HEART && !g.fired && g.alone) { if (c.age > 0.8) { g.fired = true; b.mutate(); b.sound(I, 4, 3, 0.5, 4, 1.6); feel(kit, c, 0.6, 40); } }
      },
      off(c) { const g = B.grip(c, false); if (!g) return; if (g.cell === EDGE && !g.moved && !g.fired && !c.far && c.age < 0.6) { b.interval(1); tell(c); } if (g.cell >= 40 && g.cell < HEART && g.alone && !g.woke && !c.far && c.age < 1.2 && c.ends !== 'hush' && c.ends !== 'gone') b.flip(g.cell - 40, !b.on[g.cell - 40]); B.free(g); },
      set: b.set, get: b.get, quiet() { b.leave(me); pull.on = false; for (const g of B.grips) B.free(g); },
      step(dt, t, play) {
        const t0 = performance.now(), calm = kit.calm(); me.seen = t0 / 1000; if (b.local !== told) { told = b.local; if (host.changed) host.changed(I); } q = B.q(); B.fit(play && play.level !== undefined ? play.level : 3); b.step(dt, t, I, 1); if (I.mineOwn !== false) stretch(dt, play || null);
        for (const g of B.grips) if (g.c && !g.c.on) B.free(g);      // a finger that was lost
        // set down somewhere else, and nobody has made a melody yet: the place has one
        if (!b.own && I.at) { const m = Math.hypot(I.at.x - sx, I.at.y - sy, I.at.z - sz); if (m > 0.002) { still = 0; sx = I.at.x; sy = I.at.y; sz = I.at.z; } else still += dt; if (still > 0.35) { if (!set1) { set1 = true; lx = sx; lz = sz; } else if (Math.hypot(sx - lx, sz - lz) > 0.15) { lx = sx; lz = sz; b.dna(sx, sz); } } }
        own.gK.value = grown(I); own.gRun.value = b.glow; own.gPull.value = pull.lift; if (!calm || b.glow > 0.5) own.gTurn.value = (own.gTurn.value + dt * (0.010 + 0.022 * b.glow) * (calm ? 0.5 : 1)) % TAU;
        for (let i = 0; i < LV; i++) { open[i] = ease(open[i], b.on[i] ? 1 : 0, dt, 0.13); L[i * 4] = open[i]; L[i * 4 + 1] = b.swell[i] * open[i]; } for (let k = 0; k < 8; k++) { S[k * 2] = ease(S[k * 2], b.seed.deg[k], dt, 0.055); S[k * 2 + 1] = ease(S[k * 2 + 1], b.seed.mute[k] ? 0 : 1, dt, 0.07); }
        for (let i = 0; i < 47; i++) hot[i] = ease(hot[i], 0, dt, 0.10); let holding = 0; for (const g of B.grips) if (g.c && g.cell >= 0) { hot[g.cell] = 1; if (g.cell === HEART) holding = Math.min(1, g.c.age / 0.8); }
        if (b.iv !== ivWas) { if (rim.w > 0.5) rim.y = rim.z; rim.z = b.iv; rim.w = 0; ivWas = b.iv; } rim.w = ease(rim.w, 1, dt, 0.16);
        const idle = calm ? 0.35 : 0.35 + 0.25 * Math.sin(t * 1.3), H = own.gHeart.value; fill = ease(fill, holding, dt, 0.05); H.x = ease(H.x, Math.max(b.swell[0] * 0.5 + b.swell[2] * 0.4, b.news * idle * 1.5, (1 - b.glow) * idle) + fill, dt, 0.09); H.y = b.ripHue + b.news * 0.5; const age = performance.now() / 1000 - b.ripT; H.z = 0.02 + age * (calm ? 0.12 : 0.26); H.w = age < 1.2 ? 1 - age / 1.2 : 0;
        for (let i = 0; i < 2; i++) { const hnd = kit.hands[i], o = i * 4; let w = 0; if (hnd && hnd.live && hnd.kind) { tipIn(kit, I, hnd, 9, q, v_.a); if (v_.a.y > -0.02 && v_.a.y < 0.09 && Math.hypot(v_.a.x, v_.a.z) < 0.24) { w = 1; tip[o] = v_.a.x; tip[o + 1] = Math.max(0, v_.a.y); tip[o + 2] = v_.a.z; if (v_.a.y < 0.045) { const cl = nest.cellAt(I, v_.a.x / q, v_.a.z / q, -1); if (cl >= 0) hot[cl] = Math.max(hot[cl], 0.32); } } } tip[o + 3] = ease(tip[o + 3], w, dt, 0.08); }
        cost += (performance.now() - t0 - cost) * 0.05;
      },
      bench: { steps: b.steps, fire: (cell, v) => fire(part, cell, v), brain: b, uniforms: own, pull },
    }; return part;
    function tell(c) { b.sound(I, 0, 3, 0.4, 1, 0.5); const v = kit.mods.voice, hz = v.key.note(0, 3) * 2 ** (b.iv / 12); v.pluck(I.fx === false ? v.DRY : v.FX, hz, 0.4, 0, 2400, 0.9, 0.01, NaN, 0, 0, 0); v.flush(); feel(kit, c, 0.4, 16); }
  },
};

// ═══════════════════════════════════════════════════════════════ 💎 the seed buttons ═══
// What each one does is drawn inside it, under the skin of the drop, with no word: the rings it lets in, a wave, four petals, a swarm, an echo, a spiral that takes something in
const COLS = 4, BX = 0.070, BZ = 0.035, BR = 0.0275, GROUP = [[0, 1], [2, 2], [3, 4], [BASS, BASS], [DRUMS, DRUMS]], SWARM = 5, STUTTER = 6, TAKE = 7;
const btnX = (i) => (i % COLS - 1.5) * BX, btnZ = (i) => (i < COLS ? -BZ : BZ);
const BTN = `const vec3 BC[8]=vec3[8](vec3(0.,.66,1.),vec3(1.,.02,.52),vec3(.42,.07,1.),vec3(1.,.03,.24),vec3(1.,.42,.08),vec3(.82,.10,1.),vec3(.04,.30,1.),vec3(1.,.28,.30)); const float BH[8]=float[8](.30,-.37,.13,.30,-.20,.13,.36,-.28);`;
const BTN_V = (kit) => `${lib(kit)}
in vec3 position,normal; in vec4 part; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform float uT; uniform vec4 gB[8]; out vec3 vN,vE,vL,vV,vRx,vRy,vRz; flat out vec4 vK; out vec2 vG; ${EYE}${RIM}
#define BUMP 0.
${ROPE}
void main(){ int kind=int(part.x+.5),i=int(part.y+.5); vec3 p,n; vK=vec4(part.xy,0.,0.); vG=vec2(0.); vL=position;
  if(kind==0){ vec4 b=gB[i]; float d=clamp(gK*1.9-.10*float(i),0.,1.),s=${BR}*d*d*(3.-2.*d); p=position*s*vec3(1.+.09*b.z,.60*(1.-.42*b.z)*(1.+.10*b.x),1.+.09*b.z); p+=vec3((float(i%4)-1.5)*${BX},.0004,i<4?-${BZ}:${BZ}); n=normalize(normal*vec3(1.,1.6,1.)); vK=vec4(float(kind),float(i),b.xy); vG=vec2(b.z,b.w); }
  else { float a=position.x,b=position.y; p=ropeAt(a,b); n=vec3(0.,1.,0.); p.xz*=mix(.3,1.,smoothstep(0.,.5,gK)); vG=vec2(0.,a); }
  ${ROPE_OUT.replace('kind==3', 'kind==1')}
  vec4 w=modelMatrix*vec4(p,1.); vN=mat3(modelMatrix)*n; vE=eyeAt()-w.xyz; vV=vE*mat3(modelMatrix); gl_Position=projectionMatrix*viewMatrix*w; if(gK<.02) gl_Position=vec4(2.,2.,2.,1.); }`;
const BTN_F = (kit) => `${lib(kit)}${BTN}
in vec3 vN,vE,vL,vV,vRx,vRy,vRz; flat in vec4 vK; in vec2 vG; out vec4 o; uniform float uT,uLum,gBeat,gHeld; uniform float gS[5]; ${ROPE_N}
float line(float d,float w){ return smoothstep(w,w*.25,abs(d))+.35*exp(-abs(d)*9.); }
/** the little thing in the drop: q is a place under its skin, y away from the player */
float thing(int i,vec2 q,float on){ float r=length(q),a=atan(q.x,q.y),v=0.;
  if(i<3){ int l0=i==0?0:i==1?2:3,l1=i==0?1:i==1?2:4; float R=.74; for(int k=0;k<5;k++){ float mine=k>=l0&&k<=l1?1.:0.,x=mod(a/6.2832*8.,8.),e=abs(fract(x+.5)-.5)/8.*6.2832*R,bead=length(vec2(e,r-R)); v+=(line(r-R,.022+.018*mine)*.55+smoothstep(.085,.045,bead)*.8*mine)*mix(.16,1.,mine); float dl=mod(gS[k]-x,8.); v+=mine*on*exp(-dl*1.1)*exp(-pow((r-R)*13.,2.))*1.5; R*=.72; } }
  else if(i==3){ float w=.30*sin(q.x*4.6-uT*2.2*on-.6),d=(q.y-w)/sqrt(1.+1.9*pow(cos(q.x*4.6-uT*2.2*on-.6),2.)); v=(line(d,.10)+smoothstep(.0,-.8,q.y-w)*.35*step(q.y,w))*smoothstep(.88,.6,abs(q.x)); }
  else if(i==4){ float c=abs(cos(a*2.)),R=.80*pow(c,.62),in_=smoothstep(.0,.16,R-r); v=in_*(.30+.7*smoothstep(.75,.1,r))+line(R-r,.05)*step(r,.9)*.55; v+=on*exp(-r*r*7.)*(1.-smoothstep(0.,.6,gBeat))*.9; }
  else if(i==5){ float t=uT*(.12+1.1*gHeld); for(int k=0;k<14;k++){ float f=float(k),R=.80*sqrt((f+.6)/14.),b=f*2.39996+t*(1.1-.5*R); vec2 d=q-vec2(sin(b),cos(b))*R; v+=exp(-dot(d,d)*(150.-60.*R)); } v*=1.25; }
  else if(i==6){ vec2 p=q+vec2(.62,0.); float R=length(p),b=abs(atan(p.y,p.x)); for(int k=0;k<4;k++){ float f=float(k),g=1.-f*.22; v+=line(R-.30-f*.30,.055)*smoothstep(1.02,.72,b)*g; } }
  else { float s=log(r+.05)*3.1+a-uT*(.35+1.3*gHeld),b=abs(fract(s/6.2832)-.5)*2.; v=smoothstep(.42,.12,1.-b)*smoothstep(.92,.55,r)*.9+exp(-r*r*16.)*1.3; }
  return v; }
void main(){ vec3 n=normalize(vN),v=normalize(vE); if(dot(n,v)<0.) n=-n; int kind=int(vK.x+.5),i=int(vK.y+.5); vec3 C;
  if(kind==0){ vec3 l=normalize(vV),c=BC[i]; float on=vK.z,wait=vK.w,press=vG.x; vec2 q=(vL.xz-l.xz/max(l.y,.42)*.30)*vec2(1.,-1.)*1.02; float r=length(vL.xz),a=atan(vL.x,-vL.z);
    float go=pow(.5+.5*cos(a-uT*4.4),3.)*smoothstep(.45,.95,r)*wait;       // it waits for the beat: a light goes round in it, less than once a second
    C=wetter(n,v,c*mix(.42,1.,max(on,wait*.6)),BH[i],.02+.20*on+.35*press+1.1*go,1.,1.); float t=clamp(thing(i,q,on),0.,1.8)*smoothstep(1.06,.80,length(q)); vec3 hot=mix(c*1.15,vec3(1.,.80,.95),smoothstep(.75,1.6,t)*(.35+.45*on));
    C=mix(C,C*(.42+.10*on),smoothstep(1.,.2,r)*.75); C=roll(C+hot*t*(.62+.75*on+.35*press+.25*vG.y)); }
  else { n=normalize(mat3(vRx,vRy,vRz)*ropeN(vG.y,vL.y)); vec3 c=mix(vec3(.30,.02,.78),vec3(.95,.0,.50),.5+.5*sin(vG.y*2.+1.+uT*.15)); C=wet(n,v,c,.55+vG.y*.32+uT*.01,.05,.8); }
  o=vec4(C*uLum,1.); }`;
const BTN_FLOOR_F = (kit) => `${lib(kit)}${BTN}
in vec3 vP,vE; out vec4 o; uniform float uT,uLum,gRun; uniform vec4 gB[8]; ${JULIA}
void main(){ vec3 v=normalize(vE); vec2 p=vP.xz; if(!gl_FrontFacing&&v.y<0.){ o=vec4(vec3(.06,.008,.12)*uLum,1.); return; }
  float s=sin(uT*.05)*.25; vec2 z=(p-v.xz/max(v.y,.25)*.006)/vec2(.142,.142)*1.18; z=mat2(cos(s),sin(s),-sin(s),cos(s))*z; vec3 C=julia(z,uT*.21,.42+.30*gRun);
  vec2 g=vec2(clamp(floor(p.x/${BX}+2.),0.,3.),p.y<0.?0.:1.); int i=int(g.x+4.*g.y); float d=length(p-vec2((g.x-1.5)*${BX},(g.y-.5)*${(BZ * 2).toFixed(3)}))/${BR}; C*=mix(.18,1.,smoothstep(.85,1.75,d)); for(int k=0;k<8;k++){ float e=length(p-vec2((float(k&3)-1.5)*${BX},k<4?-${BZ}:${BZ}))/${BR}; C+=BC[k]*(.10+.95*gB[k].x+.5*gB[k].z)*exp(-max(e-.95,0.)*4.2)*.75; }
  float f=1.-clamp(v.y,0.,1.); C=roll(C)+pal(.58+.35*f+p.x*2.)*pow(f,3.)*.40; o=vec4(C*uLum,1.); }`;

const buttons = {
  id: 'buttons', word: 'Seed Buttons', hue: 0.62, w: 0.30, d: 0.155, row: 'steps',
  svg: 'M6 6.200a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400zM12 6.200a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400zM18 6.200a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400zM6 13.400a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400zM12 13.400a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400zM18 13.400a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400z',
  cells: () => 8,
  cellAt(I, x, z, last = -1) { const e = I.m.elements, q = (Math.hypot(e[0], e[1], e[2]) || 1) * buttons.w / (2 * I.hw); x *= q; z *= q; const i = Math.min(3, Math.max(0, Math.floor(x / BX + 2))) + (z < 0 ? 0 : 4); if (last >= 0 && Math.hypot(x - btnX(last), z - btnZ(last)) < 0.038) return last; return Math.hypot(x - btnX(i), z - btnZ(i)) < 0.0325 ? i : -1; },
  spot(I, cell, out) { out[0] = btnX(cell); out[1] = btnZ(cell); return out; },
  uv(I, cell, x, z, c) { c.u = (x - btnX(cell)) / 0.03; c.w = (z - btnZ(cell)) / 0.03; },
  build(kit, I, host) {
    const { THREE, ease } = kit, b = brainOf(kit, host), h = heap(), me = { seen: -9 }; b.bodies.push(me); let told = b.local, q = 1, cost = 0;
    const all = (seg, rows, rim, sides) => { for (let i = 0; i < 8; i++) h.drop(seg, rows, 0, [0, i, 0, 0]); h.sheet(rim, sides, (u, w) => [u * TAU, -0.6 + w * (Math.PI + 1.2), 0], [1, 0, 0, 0]); return h.mark(); }, cut0 = all(28, 7, 132, 6), cut1 = all(14, 4, 60, 4);
    const own = { gK: { value: 1 }, gRun: { value: 0 }, gBeat: { value: 0 }, gHeld: { value: 0 }, gS: { value: b.s }, gB: { value: new Float32Array(32) }, gO: { value: new THREE.Vector4(0.1425, 0.0700, 6, 0.0058) }, gJa: b.pic.a, gJb: b.pic.b, gWipe: b.pic.wipe }, G = own.gB.value;
    const B = bodyOf(kit, I, buttons, { body: { geo: h.done(THREE), v: BTN_V(kit), f: BTN_F(kit) }, plate: { geo: floorOf(THREE, 72, 3), v: FLOOR_V(kit, '.0012'), f: BTN_FLOOR_F(kit) }, cuts: [cut0, cut1], own }), DEG = [0, 2, 4, 0, 1, 3, 2, 4];
    const isOn = (i) => { const g = GROUP[i]; for (let k = g[0]; k <= g[1]; k++) if (b.lit(k)) return true; return false; }, waits = (i) => { const g = GROUP[i]; for (let k = g[0]; k <= g[1]; k++) if (b.waiting(k)) return true; return false; };
    const part = {
      group: B.group, tris: B.tris, brain: b, glow: 0, tint: 0.62, get rev() { return b.rev; }, get cost() { return cost; },
      on(c) {
        const i = c.cell; if (!(i >= 0 && i < 8)) return; const g = B.grip(c, true), vel = loud(c.v); g.cell = i; G[i * 4 + 2] = 1; const hush = b.alive() ? 0.30 : 0.42;
        if (i !== STUTTER) b.sound(I, DEG[i], i === 3 ? 2 : 4, vel * hush, i === 4 ? 1 : 0, 0.5);       // a small drop at once: the answer is here before the beat is
        if (c.far && i < SWARM) return;
        if (i < SWARM) { const [a, z] = GROUP[i]; if (b.rouse(a, z)) return; const want = !isOn(i), when = kit.mods.voice.beat.next(1); for (let k = a; k <= z; k++) b.flip(k, want, when); }
        else if (i === SWARM || i === STUTTER) { if (c.far && !b.alive()) return; if (!c.far) { kit.mods.voice.wake(); b.rouse(); } if (i === SWARM) b.swarmOn(); else b.stutterOn(); }
        else if (!c.far && !b.take()) { b.ripT = performance.now() / 1000; b.ripHue = 0.1; }
      },
      drag(c) { const g = B.grip(c, false); if (g && g.cell >= 0) G[g.cell * 4 + 2] = 1; },
      off(c) { const g = B.grip(c, false); if (!g) return; const i = g.cell; B.free(g); if ((i === SWARM || i === STUTTER) && !B.grips.some((o) => o.c && o.cell === i)) { if (i === SWARM) b.swarm = 0; else b.stutter = -1; } },
      set: b.set, get: b.get, quiet() { for (const g of B.grips) if (g.c) { if (g.cell === SWARM) b.swarm = 0; if (g.cell === STUTTER) b.stutter = -1; B.free(g); } b.leave(me); },
      step(dt, t, play) {
        const t0 = performance.now(), calm = kit.calm(); me.seen = t0 / 1000; if (b.local !== told) { told = b.local; if (host.changed) host.changed(I); } q = B.q(); B.fit(play && play.level !== undefined ? play.level : 3); b.step(dt, t, I, 0);
        for (const g of B.grips) if (g.c) { if (!g.c.on) part.off(g.c); else if (g.cell === TAKE && !g.fired && !g.c.far && g.c.age > 0.8) { g.fired = true; b.mutate(); b.sound(I, 4, 3, 0.5, 4, 1.6); feel(kit, g.c, 0.6, 40); } }
        own.gK.value = grown(I); own.gRun.value = b.glow; const f = b.heard - Math.floor(b.heard); own.gBeat.value = calm ? 1 : f; let held = 0, sum = 0;
        for (let i = 0; i < 8; i++) { const o = i * 4; let on = 0, wait = 0, down = 0; for (const g of B.grips) if (g.c && g.cell === i) down = 1; if (i < SWARM) { on = isOn(i) ? 1 : 0; wait = waits(i) ? 1 : 0; if (wait) on *= 0.3; } else if (i === TAKE) on = b.news * (calm ? 0.6 : 0.5 + 0.2 * Math.sin(t * 2)); else { on = down; held = Math.max(held, down); }
          const breath = calm || i > 4 ? 1 : 0.80 + 0.20 * Math.exp(-f * 2.2) * Math.min(1, f * 9); G[o] = ease(G[o], on * breath, dt, 0.07); G[o + 1] = ease(G[o + 1], wait, dt, 0.05); G[o + 2] = ease(G[o + 2], down, dt, down ? 0.02 : 0.11); let near = 0; for (let k = 0; k < 2; k++) if (I.hover && I.hover[k] === i) near = 1; G[o + 3] = ease(G[o + 3], near, dt, 0.08); sum += G[o]; }
        own.gHeld.value = ease(own.gHeld.value, held, dt, 0.15); part.glow = Math.min(1, sum * 0.18); cost += (performance.now() - t0 - cost) * 0.05;
      },
      bench: { steps: b.steps, fire: (cell, v) => fire(part, cell, v), brain: b, uniforms: own },
    }; return part;
  },
};

// ═══════════════════════════════════════════════════════════════ 🌹 thorns and the fold pool ═══
// Four thorns stand in four furrows. Pushed away from you each one gives more of its effect, and its furrow fills with light that does what the effect does.
// The pool beside them is the picture of the melody, and everything the effects do to the sound they do to the picture: folded, mirrored, repeated, glittering
const LANE = [-0.170, -0.124, -0.078, -0.032], RUN = 0.078, POOL = 0.106, PH = 0.080, FOUR = ['bright', 'echo', 'kaleido', 'shimmer'], WORDS = ['Bright', 'Echo', 'Kaleido', 'Shimmer'], BY = ['bright', 'fold', 'echo', 'space', 'shimmer'], PIT = 4;
const THORN = `const vec3 TC[4]=vec3[4](vec3(1.,.40,.16),vec3(0.,.66,1.),vec3(1.,.03,.55),vec3(.50,.09,1.)); const float TH_[4]=float[4](-.20,.30,-.37,.13); const float LX[4]=float[4](${LANE.map((x) => x.toFixed(3)).join(',')});`;
const THORN_V = (kit) => `${lib(kit)}
in vec3 position,normal; in vec4 part; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform float uT; uniform vec4 gT[4],gP; out vec3 vN,vE,vL,vRx,vRy,vRz; flat out vec4 vK; out vec2 vG; ${THORN}${EYE}${RIM}
#define BUMP 0.
${ROPE}
void main(){ int kind=int(part.x+.5),i=int(part.y+.5); vec3 p,n; vK=vec4(part.xy,0.,0.); vG=vec2(0.); vL=position; float up=smoothstep(.15+.08*float(i),.65+.08*float(i),gK);
  if(kind==0){ // 🌹 a thorn: broad where it stands, bent over like a claw, and it leans back when it is pushed
    vec4 t=gT[i]; float h=position.y,H=(.026+.014*t.x)*(1.-.16*t.z)*up,R=.0118*(1.+.10*t.z)*up; float c=clamp(t.w,-1.,1.)*.010+.0075,k=h*h; p=vec3(position.x*R,h*H,position.z*R+c*k); p+=vec3(LX[i],.0005,mix(${RUN},-${RUN},t.x)); n=normalize(vec3(normal.x,normal.y*.75-normal.z*c*2.*h/max(H,.004),normal.z)); vK=vec4(0.,float(i),t.xz); vG=vec2(h,t.y); }
  else if(kind==1){ float s=.0125*(1.+.18*gP.z)*up; p=position*s*vec3(1.,.72,1.)+vec3(${POOL}+(gP.x-.5)*${(PH * 2 - 0.026).toFixed(4)},.0016,(.5-gP.y)*${(PH * 2 - 0.026).toFixed(4)}); n=normal; vG=vec2(gP.z,0.); }
  else { float a=position.x,b=position.y; p=ropeAt(a,b); n=vec3(0.,1.,0.); p.xz*=mix(.3,1.,smoothstep(0.,.5,gK)); vG=vec2(0.,a); }
  ${ROPE_OUT.replace('kind==3', 'kind==2')}
  vec4 w=modelMatrix*vec4(p,1.); vN=mat3(modelMatrix)*n; vE=eyeAt()-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; if(gK<.02) gl_Position=vec4(2.,2.,2.,1.); }`;
const THORN_F = (kit) => `${lib(kit)}${THORN}
in vec3 vN,vE,vL,vRx,vRy,vRz; flat in vec4 vK; in vec2 vG; out vec4 o; uniform float uT,uLum; ${ROPE_N}
void main(){ vec3 n=normalize(vN),v=normalize(vE); if(dot(n,v)<0.) n=-n; int kind=int(vK.x+.5),i=int(vK.y+.5); vec3 C;
  if(kind==0){ float h=vG.x,val=vK.z; vec3 c=mix(TC[i],mix(TC[i],vec3(1.,.30,.62),.55),h); C=wet(n,v,c,TH_[i]+h*.10,.05+.30*val+.45*vK.w,1.); C+=mix(c,vec3(1.,.80,.90),.6)*smoothstep(.66,1.,h)*(.18+.62*val+.4*vK.w); C+=TC[i]*exp(-h*9.)*(.20+.7*val); C=roll(C); vec3 S=cross(v,vec3(0.,1.,0.)); S/=max(length(S),.05); float nv=dot(n,v); vec3 g=normalize(n-v*nv+vec3(1e-4)); C+=vec3(1.,.90,.97)*smoothstep(.935,.985,dot(g,normalize(S*.8+cross(S,v)*.6)))*smoothstep(.10,.30,nv)*smoothstep(.99,.80,nv)*.85*smoothstep(.0,.16,h); }      // a wet edge that runs up to the point, on the side of the lamp, wherever one stands
  else if(kind==1){ C=wet(n,v,vec3(1.,.28,.55),.33,.75+.5*vG.x,1.); }
  else { n=normalize(mat3(vRx,vRy,vRz)*ropeN(vG.y,vL.y)); vec3 c=mix(vec3(.30,.02,.78),vec3(.95,.0,.50),.5+.5*sin(vG.y*2.+2.4+uT*.15)); C=wet(n,v,c,.55+vG.y*.32+uT*.01,.05,.8); }
  o=vec4(C*uLum,1.); }`;
const THORN_FLOOR_F = (kit) => `${lib(kit)}${THORN}
in vec3 vP,vE; out vec4 o; uniform float uT,uLum,gRun,gFold,gStir; uniform vec4 gT[4],gP; ${JULIA}
float box(vec2 p,vec2 h,float r){ p=abs(p)-h+r; return length(max(p,0.))+min(max(p.x,p.y),0.)-r; }
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){ vec3 v=normalize(vE); vec2 p=vP.xz; if(!gl_FrontFacing&&v.y<0.){ o=vec4(vec3(.06,.008,.12)*uLum,1.); return; } vec2 look_=v.xz/max(v.y,.25);
  vec3 C=mix(vec3(.030,.002,.085),vec3(.10,.004,.22),.5+.5*sin(p.x*40.+sin(p.y*50.+uT*.2)*1.4+1.)); vec2 slope=vec2(0.);
  float dp=box(p-vec2(${POOL},0.),vec2(${PH}),.022);
  if(dp<.0015){ vec2 u=(p-look_*.007-vec2(${POOL},0.))/${PH}; vec2 z=u*1.12; float fo=gFold,ka=gT[2].x,ec=gT[1].x,br=gT[0].x,sh=gT[3].x;
    z+=fo*.20*vec2(sin(z.y*2.6+uT*.35),sin(z.x*2.3-uT*.28)); z=mix(z,abs(z)*1.05-.30,smoothstep(.15,.85,fo)*.70);      // folded over on itself
    float r=length(z),a=atan(z.y,z.x)+uT*.03,s=6.2832/6.; vec2 m=vec2(cos(abs(mod(a,s)-s*.5)),sin(abs(mod(a,s)-s*.5)))*r; z=mix(z,m*1.05-vec2(.10,.02),smoothstep(0.,.75,ka)); vec3 J=julia(z,uT*.21,1.); slope=gN;
    vec2 off=vec2(.10,.07)*(.6+ec); J=max(J,ec*max(julia(z*1.12+off,1.6+uT*.21,1.)*vec3(.35,.60,1.)*.85,julia(z*1.27+off*2.,3.1+uT*.21,1.)*vec3(.10,.55,1.)*.65)); J*=.34+1.0*br; J=mix(J*vec3(.55,.30,1.1),J,.25+.75*br);
    vec2 c=vec2((gP.x-.5)*2.,(.5-gP.y)*2.)*${((PH - 0.013) / PH).toFixed(3)}; float d=length(u-c); J+=vec3(1.,.22,.60)*exp(-d*d*7.)*(.30+.55*gP.z); J+=vec3(1.,.50,.70)*exp(-pow((d-gStir*1.4)*11.,2.))*(1.-gStir)*.5*step(.001,gStir);      // its light, and a ring where it was let go
    vec2 g=u*13.,id=floor(g); float q=hash21(id),tw=pow(.5+.5*sin(uT*(1.2+2.6*q)+q*40.),6.); J+=mix(vec3(1.,.55,.85),vec3(.35,.80,1.),q)*tw*smoothstep(.30,.0,length(fract(g)-.5-.3*vec2(q-.5,fract(q*7.)-.5)))*step(1.-sh*.75,fract(q*13.7))*1.3;
    C=mix(C,J*smoothstep(.0,-.010,dp),smoothstep(.0015,-.0005,dp)); }
  C+=mix(vec3(.55,.05,1.),vec3(1.,.05,.55),.5+.5*sin(p.y*30.+uT*.3))*exp(-pow((dp-.001)*650.,2.))*.62;
  for(int i=0;i<4;i++){ vec2 q=p-vec2(LX[i],0.); if(abs(q.x)>.024) continue; vec4 t=gT[i]; float z=clamp(q.y,-${RUN},${RUN}),d=length(q-vec2(0.,z))-.0068,h=(${RUN}-q.y)/${(RUN * 2).toFixed(3)},full=smoothstep(.012,-.004,h-t.x),x=q.x/.0068; vec3 c=TC[i];
    float w= i==0 ? .55+.75*h : i==1 ? .35+.95*pow(.5+.5*cos((h*9.-uT*.35)*6.2832),2.) : i==2 ? .35+.95*smoothstep(.55,.95,fract(abs(x)*.5+h*11.+uT*.12)) : .30+1.7*exp(-pow((x-.55*sin(floor(h*26.)*2.4))*2.6,2.)-pow((fract(h*26.)-.5)*2.7,2.))*(.35+.65*pow(.5+.5*sin(uT*2.4+floor(h*26.)*1.9),2.));
    vec3 sap=c*(.18+w*.72)*(1.-.45*x*x)+mix(c,vec3(1.,.8,.9),.5)*exp(-x*x*7.)*w*.28; C=mix(C,mix(c*c*.10+vec3(.018,.0,.045),sap,full),smoothstep(.0008,-.0008,d)); C+=c*exp(-pow(d*900.,2.))*(.16+.40*full); C+=c*exp(-max(d,0.)*190.)*full*step(0.,d)*.30*(1.+t.z);
    float k=abs(fract(h*10.+.5)-.5)/10.*${(RUN * 2).toFixed(3)}; float mark=length(vec2(k,abs(q.x)-.0128)); C+=mix(c,vec3(1.,.8,.95),.4)*smoothstep(.0014,.0005,mark)*step(-.02,h)*step(h,1.02)*(.22+.75*smoothstep(.01,-.01,h-t.x));      // ten little pearls beside it: where the finger feels the ticks
    float th=length(q-vec2(0.,mix(${RUN},-${RUN},t.x))); C*=mix(1.,smoothstep(.006,.020,th),.55); }
  vec3 n=normalize(vec3(slope.x*.12+.05*sin(p.x*90.+uT*.8),1.,slope.y*.12+.05*sin(p.y*84.-uT*.7))),rr=reflect(-v,n); float f=1.-clamp(dot(n,v),0.,1.); vec3 film=pal(.58+.35*f+p.x*1.6); C=roll(C)+film*(pow(f,3.)*.42+.08*smoothstep(.35,.9,rr.y)); o=vec4(C*uLum,1.); }`;

const thorns = {
  id: 'thorns', word: 'Thorns', hue: 0.05, w: 0.40, d: 0.20, row: 'sliders',
  svg: 'M3.500 19.500C4 14 4.500 9 6.500 4c.8 5 1.300 10 1.500 15.500M9.500 19.500c.4-3 .8-6 2.300-9.500 1 3 1.500 6 1.700 9.500M16 12.500h4.500a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H16a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z',
  cells: () => 5,
  cellAt(I, x, z, last = -1) {
    const e = I.m.elements, q = (Math.hypot(e[0], e[1], e[2]) || 1) * thorns.w / (2 * I.hw); x *= q; z *= q; if (Math.abs(x) > 0.225 || Math.abs(z) > 0.125) return -1;      // whoever has one, has it: also past the end of the furrow, and a little beside it
    if (last === PIT) return Math.abs(x - POOL) < PH + 0.020 ? PIT : -1; if (last >= 0) return Math.abs(x - LANE[last]) < 0.034 ? last : -1; if (Math.abs(z) > 0.096) return -1;
    if (Math.abs(x - POOL) < PH + 0.002 && Math.abs(z) < PH + 0.002) return PIT; for (let i = 0; i < 4; i++) if (Math.abs(x - LANE[i]) < 0.0215) return i; return -1;
  },
  spot(I, cell, out) { const p = I.part; if (cell === PIT) { out[0] = POOL; out[1] = 0; } else { out[0] = LANE[cell]; out[1] = p ? RUN - 2 * RUN * (p.get()[FOUR[cell]] || 0) : 0; } return out; },
  build(kit, I, host) {
    const { THREE, clamp, ease, ss } = kit, b = brainOf(kit, host), h = heap(); v_.a = v_.a || new THREE.Vector3(); let q = 1, cost = 0, last = NaN, quietT = 0, sent = true, lastNote = 0, stir = 0;
    const thorn = (seg, rows, i) => h.sheet(seg, rows, (u, w) => { const a = u * TAU, f = (y) => (1.45 * Math.exp(-y * 7) * 0.32 + 0.86 * (1 - y) ** 0.72 * (1 - 0.25 * y)) * (y >= 1 ? 0 : 1), y = w ** 1.15, r = f(y), d = (f(Math.min(1, y + 0.02)) - f(Math.max(0, y - 0.02))) / 0.04, k = Math.hypot(1, d * 0.4) || 1; return [Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a) / k, w > 0.98 ? 1 : -d * 0.4 / k, Math.sin(a) / k]; }, [0, i, 0, 0], true);
    const all = (seg, rows, rim, sides) => { for (let i = 0; i < 4; i++) thorn(seg, rows, i); h.drop(seg, 5, 0, [1, 0, 0, 0]); h.sheet(rim, sides, (u, w) => [u * TAU, -0.6 + w * (Math.PI + 1.2), 0], [2, 0, 0, 0]); return h.mark(); }, cut0 = all(20, 10, 144, 6), cut1 = all(10, 6, 64, 4);
    const own = { gK: { value: 1 }, gRun: { value: 0 }, gFold: { value: 0 }, gStir: { value: 0 }, gT: { value: new Float32Array(16) }, gP: { value: new THREE.Vector4(0.5, 0.5, 0, 0) }, gO: { value: new THREE.Vector4(0.1935, 0.0940, 7, 0.0052) }, gJa: b.pic.a, gJb: b.pic.b, gWipe: b.pic.wipe }, G = own.gT.value, P = own.gP.value;
    const B = bodyOf(kit, I, thorns, { body: { geo: h.done(THREE), v: THORN_V(kit), f: THORN_F(kit) }, plate: { geo: floorOf(THREE, 72, 3), v: FLOOR_V(kit, '.0012'), f: THORN_FLOOR_F(kit) }, cuts: [cut0, cut1], own });
    const fx = () => kit.mods.voice.fx, now = (n) => { const v = +fx().get(n); return v >= 0 && v <= 1 ? v : 0; }, sum = () => { let s = 0; for (let i = 0; i < 6; i++) s = s * 1.7 + now(IN[i]); return s; }, r2 = (v) => Math.round(v * 1000) / 1000;
    const across = () => clamp((now('bright') - 0.22) / 0.78), deep = () => clamp((now('space') - 0.15) / 0.75), ground = new Float32Array(2), rise = new Float32Array(2);      // where the pool's light stands follows from what is heard: the stalk moves it too
    for (let i = 0; i < 4; i++) G[i * 4] = now(FOUR[i]); P.x = across(); P.y = deep(); last = sum(); let kept = null;
    function tone(c, v, vel) { const t = performance.now(); if (t - lastNote < 90) return; lastNote = t; b.sound(I, Math.round(v * 9), 3, vel, c.cell === PIT ? 0 : 1, 0.9); }      // with no music in the room one could not hear what one does: a drop runs through the effects
    // The light in the pool lies where the sound is, and it is taken from there: a first touch changes nothing. While the finger travels the light comes to it, and by half the pool's width it lies under it, with all five where the pool wants them
    const from = { x: 0, y: 0, bx: 0, by: 0, far: 0 }, had = new Float32Array(5), px_ = (x) => clamp((x - POOL) / (2 * PH - 0.026) + 0.5), py_ = (z) => clamp(0.5 - z / (2 * PH - 0.026));
    function dip(x, z) { const f = fx(); from.x = px_(x); from.y = py_(z); from.bx = across(); from.by = deep(); from.far = 0; for (let i = 0; i < 5; i++) had[i] = now(BY[i]); f.xy(from.bx, from.by); for (let i = 0; i < 5; i++) { const v = had[i]; had[i] = v - now(BY[i]); f.set(BY[i], v); } }
    function pool(c, x, z) {
      const f = fx(), px = px_(x), py = py_(z); from.far = Math.max(from.far, Math.hypot(px - from.x, py - from.y)); const k = 1 - ss(0.02, 0.5, from.far), X = clamp(px + (from.bx - from.x) * k), Y = clamp(py + (from.by - from.y) * k); f.xy(X, Y); let up = 0; for (let i = 0; i < 2; i++) up += rise[i]; if (Math.abs(up) <= 0.01) up = 0;
      for (let i = 0; i < 5; i++) { const more = had[i] * k + (i === 4 ? up : 0); if (more) f.set(BY[i], clamp(now(BY[i]) + more)); } tell(PIT); return X + Y;
    }
    /** Which one it is, and how far: the four look alike, and nobody has to learn them by heart. Not more often than one can read, in a headset not more often than its panel likes to be drawn */
    let toldAt = 0, later = -1, over = -1, overT = 0; const pc = (n) => Math.round(now(n) * 100);
    function tell(i) { const t = performance.now(); if (t - toldAt < (kit.presenting() ? 450 : 140)) { later = i; return; } toldAt = t; later = -1; kit.say(i === PIT ? `Fold ${pc('fold')}, Space ${pc('space')}` : `${WORDS[i]} ${pc(FOUR[i])}`, 2.5); }
    const part = {
      group: B.group, tris: B.tris, brain: b, glow: 0, tint: 0.05, chosen: -1, get cost() { return cost; },
      /** The one the arrow keys turn: it swells and says its name. */
      pick(i) { part.chosen = i; tell(i); },
      on(c) {
        const i = c.cell, g = B.grip(c, true); g.cell = i; g.x = c.x * q; g.z = c.z * q; if (c.far) return; const vel = loud(c.v);
        if (i === PIT) { ground.fill(-1); rise.fill(0); dip(g.x, g.z); g.a = Math.floor(pool(c, g.x, g.z) * 5); tone(c, g.a / 10, vel * (b.alive() ? 0.16 : 0.5)); }
        else if (i >= 0) { const at = RUN - 2 * RUN * now(FOUR[i]); g.v = Math.abs(g.z - at) < 0.016 ? at - g.z : 0; slide(c, g); tell(i); tone(c, now(FOUR[i]), vel * (b.alive() ? 0.12 : 0.45)); }      // taken at the thorn itself it does not jump, touched elsewhere it comes to the finger
      },
      drag(c) { const g = B.grip(c, false); if (!g || c.far) return; g.x = c.x * q; g.z = c.z * q; if (g.cell === PIT) { const k = Math.floor(pool(c, g.x, g.z) * 5); if (k !== g.a) { g.a = k; if (!b.alive()) tone(c, k / 10, 0.35); } } else if (g.cell >= 0) slide(c, g); },
      off(c) { const g = B.grip(c, false); if (!g) return; if (g.cell === PIT) stir = 0.001; B.free(g); },
      /** Whole (from the store, from another device) or a single one of them (an arrow key). Alone, x and y are the pool: brightness with fold, echo with space, each from where it is. */
      set(o) {
        if (!o || typeof o !== 'object') return; const f = fx(), ok = (v) => typeof v === 'number' && v >= 0 && v <= 1, whole = ok(o.bright) && ok(o.echo);
        if (!whole && (ok(o.x) || ok(o.y))) { const x = across(), y = deep(); for (let i = 0; i < 5; i++) had[i] = now(BY[i]); f.xy(x, y); for (let i = 0; i < 5; i++) had[i] -= now(BY[i]); f.xy(ok(o.x) ? o.x : x, ok(o.y) ? o.y : y); for (let i = 0; i < 5; i++) f.set(BY[i], clamp(now(BY[i]) + had[i])); tell(PIT); } else if (whole) { if (ok(o.fold)) f.set('fold', o.fold); if (ok(o.space)) f.set('space', o.space); else if (ok(o.y)) f.set('space', 0.15 + 0.75 * o.y); }
        for (const n of FOUR) if (ok(o[n])) f.set(n, o[n]); last = sum(); sent = true; kept = null;
      },
      get() { const s = sum(); if (!kept || s !== kept.s) kept = { s, o: { bright: r2(now('bright')), echo: r2(now('echo')), kaleido: r2(now('kaleido')), shimmer: r2(now('shimmer')), fold: r2(now('fold')), space: r2(now('space')), x: r2(across()), y: r2(deep()) } }; return kept.o; },
      quiet() { for (const g of B.grips) B.free(g); },
      step(dt, t, play) {
        const t0 = performance.now(), calm = kit.calm(); q = B.q(); B.fit(play && play.level !== undefined ? play.level : 3); b.step(dt, t, I, -1); own.gK.value = grown(I); own.gRun.value = b.glow; let held = 0, pit = null; for (const g of B.grips) if (g.c) { if (!g.c.on) { B.free(g); continue; } held |= 1 << g.cell; if (g.cell === PIT && !g.c.far) pit = g; }
        // 🌬️ while a finger lies in the pool, a hand that rises over it lets everything glitter. How high it is counts from where it was
        if (pit) { let moved = false; for (let i = 0; i < 2; i++) { const hnd = kit.hands[i]; let y = -1; if (hnd && hnd.live && hnd.kind && hnd.kind !== 'screen') { v_.a.copy(hnd.palm).applyMatrix4(I.inv); if (Math.abs(v_.a.x * q - POOL) < 0.17 && Math.abs(v_.a.z * q) < 0.20 && v_.a.y > 0 && v_.a.y * q < 0.40) y = v_.a.y * q; } if (y < 0) { ground[i] = -1; continue; } if (ground[i] < 0) ground[i] = y - rise[i] * 0.16; const w = clamp((y - ground[i]) / 0.16, -1, 1); if (Math.abs(w - rise[i]) > 0.012) { rise[i] = ease(rise[i], w, dt, 0.05); moved = true; } } if (moved) pool(pit.c, pit.x, pit.z); }
        const s = sum(); if (s !== last) { last = s; sent = false; quietT = 0; } else if (!sent && (quietT += dt) > 0.3) { sent = true; if (host.changed) host.changed(I); }      // turned at the palm, by a preset, by a spell: told on when it rests
        if (later >= 0) tell(later); if (part.chosen >= 0 && !(kit.mods.snap && kit.mods.snap.on)) part.chosen = -1; const at_ = I.hover && !held && !kit.presenting() ? I.hover[2] : -1; if (at_ !== over) { over = at_; overT = 0; } else if (at_ >= 0 && at_ <= PIT && overT < 0.2 && (overT += dt) >= 0.2) tell(at_);      // a mouse that rests over one asks for its name
        let glow = 0; for (let i = 0; i < 4; i++) { const o = i * 4, v = now(FOUR[i]), was = G[o], down = held >> i & 1; G[o] = ease(was, v, dt, down ? 0.018 : 0.10); G[o + 3] = ease(G[o + 3], calm ? 0 : clamp((G[o] - was) / Math.max(dt, 0.004) * 0.55, -1, 1), dt, 0.07); let near = part.chosen === i ? (calm ? 0.8 : 0.8 + 0.2 * Math.sin(t * 2.6)) : 0; for (let k = 0; k < 3; k++) if (I.hover && I.hover[k] === i) near = Math.max(near, 0.35); G[o + 2] = ease(G[o + 2], Math.max(near, down), dt, 0.06); G[o + 1] = v; glow += v; }
        const dn = held >> PIT & 1; P.x = ease(P.x, across(), dt, dn ? 0.02 : 0.12); P.y = ease(P.y, deep(), dt, dn ? 0.02 : 0.12); P.z = ease(P.z, dn, dt, 0.08); own.gFold.value = ease(own.gFold.value, now('fold'), dt, 0.08); if (stir > 0) { stir += dt * (calm ? 0.5 : 0.9); if (stir > 1) stir = 0; } own.gStir.value = stir; part.glow = 0.12 + glow * 0.08; cost += (performance.now() - t0 - cost) * 0.05;
      },
      bench: { steps: b.steps, fire: (cell, v) => fire(part, cell, v), brain: b, uniforms: own, ground, rise },
    }; return part;
    function slide(c, g) { const n = FOUR[g.cell], v = clamp((RUN - g.z - g.v) / (2 * RUN)), was = now(n); if (Math.abs(v - was) < 0.0015) return; fx().set(n, v); tell(g.cell); if (Math.floor(v * 10 + 1e-6) !== Math.floor(was * 10 + 1e-6)) { feel(kit, c, 0.18, 7); if (!b.alive()) tone(c, v, 0.30); } }
  },
};
export const KINDS = [nest, buttons, thorns];
