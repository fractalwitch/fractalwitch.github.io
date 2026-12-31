/** 💦 The sound of the things that were already there: eight toys and their pearls, five oracles, paint in the air, the goo itself.
 *
 *  With closed eyes one should know WHICH thing it is and WHAT one is doing to it. So each has its own octave, its own way of being
 *  excited and its own envelope, and whatever is moved without a break is heard without a break:
 *    strikes   are edges of values that are there anyway (hitAt, glow, stuck, state, fed ...). A baked sound or a plucked note, at once
 *    voices    are wishes: every thing says each frame how it would sound now. The six best wishes get one of the lasting voices
 *  It reads, it never writes: nothing in the room can tell whether this file is here. No text, no light, no hands of its own.
 *  All pitches come from `voice.key`, so nobody can strike a wrong one. What glides is drawn to the nearest degree when it slows down. */
export function makeToySound(kit) {
  const { clamp, mix, ss } = kit, NAN = NaN, hyp = (x, y, z) => Math.sqrt(x * x + y * y + z * z), TAU = Math.PI * 2;
  const MOST = 24, FIRST = 24, CHEST = 29, MAW = 30, PAINT = 31, PALM = 34, STRAND = 36, PIN = 37, PANE = 39, PEARLS = 40, WISHES = 41;      // who may wish for a lasting voice: toys 0-23, oracles, then the rest
  const JELLY = 0, GLOBE = 1, SLIME = 2, PUFF = 3, GEM = 4, BELL = 5, SERPENT = 6, TENTACLE = 7, PEARL = 8, KINDS = ['jelly', 'globe', 'slime', 'puff', 'gem', 'bell', 'serpent', 'tentacle', 'pearl'];
  const EGG = 0, MOTH = 1, SEA = 2, SNAKE = 3, HYDRA = 4, WHO = ['egg', 'moth', 'jelly', 'serpent', 'hydra'], SEAT = 2, FREE = 3, OPEN = 6, OUT = 7, FOLD = 8;
  const ALONE = 0.25, STREAMS = 6;      // -12 dB: what a thing does by itself stays under what a hand does

  let V = null, now = 0, dt = 0.014, calm = false, era = -1, shut = true, baked = null, things = true, asked = 0, cost = 0, used = 0, eyeY = 1.6;
  const f64 = (n) => new Float64Array(n), f32 = (n) => new Float32Array(n);

  // ---- 🕸️ the last frame, one number per thing ---- typed arrays only: an edge is `is` against `was`
  const kindOf = new Int8Array(MOST).fill(-1), seen = new Uint8Array(MOST), HIT = f64(MOST), TWIN = f64(MOST), HITU = f64(MOST), KNOCK = f64(MOST), GLOW = f32(MOST), STATE = new Int8Array(MOST), HELD = new Int8Array(MOST), STUCK = new Uint8Array(MOST), LAST = f64(MOST), MINE = f32(MOST);
  let ux_ = 0, uy_ = 0, uz_ = 0;      // how fast the toy that is just looked at goes
  const PX = f32(MOST), PY = f32(MOST), PZ = f32(MOST), VX = f32(MOST), VY = f32(MOST), VZ = f32(MOST), SPEED = f32(MOST), QUAT = f32(MOST * 4), TURN = f32(MOST), GRAIN = f32(MOST), S1 = f32(MOST), ACT = f32(MOST);
  const JOINT = new Int16Array(MOST * 14), LAND = new Uint8Array(MOST * 14);
  const slosh = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, ringing = { hz: 392, a: 0 };
  const oSeen = new Uint8Array(5), oState = new Int8Array(5), oFed = f64(5), oHeld = new Int8Array(5), oFresh = new Uint8Array(5), oSpeak = f32(5), oGlide = f32(5).fill(9), oSyl = f32(5), oDeg = f32(5), oHz = f32(5), oTouch = f64(5), oNear = f32(5), oa = f64(5), ob = f64(5), oc = f64(5);
  const reeds = Array.from({ length: 6 }, () => ({ id: 0, level: 0, sent: 0, hz: 0, sentHz: 0, at: 0, low: 0, torn: NaN })), harp = f32(24 * 3), harpAt = f32(24 * 3);
  const strokes = [0, 1, 2].map(() => ({ on: false, x: 0, y: 0, z: 0, hue: 0, hz: 0, v: 0, len: 0, echo: 0, wait: 0, gone: 0, vel: 0 }));
  const tips = f32(10), palms = [0, 1].map(() => ({ press: 0, hold: 0, deg: 0, v: 0, tap: -9, hum: 0, speed: 0, near: -1 })), pane = f32(8), gesture = { mode: null, cover: null, load: 0, strand: 0, tight: 0, flow: 0, bloom: 0, vore: 0, byes: 0, pins: -1, run: 9, runN: 0 };
  let bubbles = 0, clicks = 0, ticks = 0, pops = 0, rising = 0, riseAt = -9, lidWas = 0, lidStep = 0, gulp = 0, spine = null, spineOf = null, spineMode = '', harmonic = 0, harmonicAt = 0, harmonicWay = 0, wub = 0, wubAt = -9, seeds = -1, poked = -1, pokedAt = -9, belly = 0, bubPop = -1, threads = -1, perched = false, wingRest = 0, wingNext = 9, strikes = 0, jawAt = -9;

  // ---- 📜 what was struck ---- for the bench: 64 records made once and written round and round
  const LOG = Array.from({ length: 64 }, () => ['', 0, 0, 0]); let logN = 0;
  const note = (what, hz, vel) => { const r = LOG[logN++ & 63]; r[0] = what; r[1] = hz; r[2] = vel; r[3] = now; };

  // ═══════════════════════════════════════════════════════════════ 🔔 baked sounds ═══
  // [name, seconds, pitch it was made at (0 = none), how loud it is played, how it is made]. The pitch lies in the middle of the register, so a transposition stays under an octave
  const osc = (c, f, t, end, type = 'sine') => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(end); return o; };
  const env = (c, t, peak, att, dec) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dec); g.connect(c.destination); return g; };
  const tone = (c, t, f, peak, att, dec, type) => { const o = osc(c, f, t, t + att + dec + 0.01, type); o.connect(env(c, t, peak, att, dec)); return o; };
  const slide = (o, t, f, sec) => { o.frequency.exponentialRampToValueAtTime(f, t + sec); return o; };
  function rush(c, t, peak, att, dec, type, f, q) {      // a breath of noise through one filter. Its own small random numbers: every device bakes the same sound
    const n = Math.ceil((att + dec + 0.02) * c.sampleRate), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let s = 1234567 + n; for (let i = 0; i < n; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; d[i] = s / 0x40000000 - 1; }
    const o = c.createBufferSource(), l = c.createBiquadFilter(); o.buffer = b; l.type = type; l.frequency.setValueAtTime(f, t); l.Q.value = q; o.connect(l); l.connect(env(c, t, peak, att, dec)); o.start(t); return l;
  }
  const BAKE = [
    ['t-bell', 2.9, 523.25, 0.80, (c, t) => { const f = 523.25, o = osc(c, f, t, t + 2.9), g = env(c, t, 0.62, 0.004, 2.8); o.connect(g);      // 1 : 2.76 is the body, 1 : 5.4 the clapper on the rim, gone after a tenth of a second
      const m = osc(c, f * 2.76, t, t + 2.9), a = c.createGain(); a.gain.setValueAtTime(f * 1.5, t); a.gain.exponentialRampToValueAtTime(f * 0.16, t + 0.7); a.gain.exponentialRampToValueAtTime(1, t + 2.6); m.connect(a); a.connect(o.frequency);
      const n = osc(c, f * 5.4, t, t + 0.5), b = c.createGain(); b.gain.setValueAtTime(f * 1.3, t); b.gain.exponentialRampToValueAtTime(1, t + 0.28); n.connect(b); b.connect(o.frequency);
      tone(c, t, f * 0.5, 0.16, 0.012, 2.6); tone(c, t, f * 1.0035, 0.20, 0.006, 2.3); tone(c, t, f * 2.005, 0.12, 0.003, 1.2); }],
    ['t-gem', 0.5, 783.99, 0.70, (c, t) => { const f = 783.99; tone(c, t, f, 0.50, 0.0015, 0.36); tone(c, t, f * 2.32, 0.32, 0.001, 0.24); tone(c, t, f * 4.25, 0.20, 0.001, 0.13); tone(c, t, f * 6.63, 0.12, 0.001, 0.08); rush(c, t, 0.25, 0.0008, 0.012, 'highpass', 5200, 0.7); }],
    ['t-tick', 0.09, 2093, 0.80, (c, t) => { const o = tone(c, t, 2093 * 1.12, 0.75, 0.0012, 0.052); slide(o, t, 2093, 0.008); tone(c, t, 2093 * 2.71, 0.16, 0.0008, 0.014); }],
    ['t-dunk', 0.85, 110, 0.95, (c, t) => { slide(tone(c, t, 190, 0.72, 0.003, 0.55), t, 110, 0.05); slide(tone(c, t, 330, 0.22, 0.003, 0.26), t, 223, 0.06); const l = rush(c, t + 0.015, 0.34, 0.03, 0.42, 'bandpass', 820, 2.2); l.frequency.exponentialRampToValueAtTime(330, t + 0.40);      // the water arrives a little after the glass
      slide(tone(c, t + 0.13, 300, 0.13, 0.008, 0.075), t + 0.13, 610, 0.07); slide(tone(c, t + 0.24, 380, 0.09, 0.008, 0.06), t + 0.24, 800, 0.06); }],
    ['t-slap', 0.30, 196, 0.80, (c, t) => { const l = rush(c, t, 0.95, 0.002, 0.085, 'bandpass', 1500, 1.1); l.frequency.exponentialRampToValueAtTime(420, t + 0.07); slide(tone(c, t, 330, 0.55, 0.002, 0.10, 'triangle'), t, 150, 0.06); const k = rush(c, t + 0.05, 0.22, 0.03, 0.17, 'bandpass', 620, 5); k.frequency.linearRampToValueAtTime(1050, t + 0.2); }],
    ['t-suck', 0.30, 262, 0.62, (c, t) => { const l = rush(c, t, 0.50, 0.15, 0.022, 'bandpass', 380, 4); l.frequency.exponentialRampToValueAtTime(1900, t + 0.165); slide(tone(c, t + 0.145, 262, 0.72, 0.006, 0.085), t + 0.145, 640, 0.05); }],      // the slap backwards: it swells, and lets go
    ['t-pop', 0.15, 340, 0.72, (c, t) => { const o = tone(c, t, 280, 0.85, 0.010, 0.115); o.frequency.exponentialRampToValueAtTime(920, t + 0.028); o.frequency.exponentialRampToValueAtTime(340, t + 0.10); }],
    ['t-click', 0.06, 294, 0.72, (c, t) => { tone(c, t, 294, 0.60, 0.0008, 0.034, 'triangle'); tone(c, t, 294 * 3.93, 0.30, 0.0006, 0.011); rush(c, t, 0.42, 0.0005, 0.006, 'bandpass', 3100, 1.2); }],
    ['t-wood', 0.32, 147, 0.90, (c, t) => { tone(c, t, 147, 0.66, 0.0015, 0.22); tone(c, t, 147 * 2.71, 0.30, 0.001, 0.085); tone(c, t, 147 * 5.15, 0.14, 0.001, 0.035); rush(c, t, 0.32, 0.001, 0.014, 'bandpass', 1300, 0.9); }],
    ['t-drop', 0.24, 523.25, 0.60, (c, t) => { slide(tone(c, t, 523.25, 0.72, 0.003, 0.15), t + 0.012, 960, 0.055); rush(c, t, 0.12, 0.001, 0.010, 'highpass', 3000, 0.7); }],
    ['t-flutter', 0.32, 0, 0.55, (c, t) => { for (let k = 0; k < 3; k++) { const l = rush(c, t + k * 0.062, 0.85 - 0.22 * k, 0.012, 0.075, 'bandpass', 2600 + 700 * k, 0.8); l.frequency.linearRampToValueAtTime(4300 + 500 * k, t + k * 0.062 + 0.06); } }],
    ['t-glass', 1.9, 587.33, 0.62, (c, t) => { const f = 587.33; tone(c, t, f, 0.46, 0.006, 1.8); tone(c, t, f * 1.004, 0.24, 0.02, 1.5); tone(c, t, f * 2.003, 0.20, 0.005, 1.1); tone(c, t, f * 3.01, 0.10, 0.004, 0.7); tone(c, t, f * 4.16, 0.07, 0.003, 0.42); tone(c, t, f * 5.43, 0.035, 0.003, 0.28); }],
    ['t-crack', 0.42, 0, 0.72, (c, t) => { const at = [0, 0.018, 0.047, 0.061, 0.103, 0.121, 0.166, 0.231]; for (let k = 0; k < 8; k++) { rush(c, t + at[k], (k ? 0.28 + 0.4 * ((k * 0.618) % 1) : 0.95), 0.0006, 0.011 + 0.008 * ((k * 0.37) % 1), 'bandpass', 1700 + 2600 * ((k * 0.618) % 1), 1.5); tone(c, t + at[k], 420 + 900 * ((k * 0.382) % 1), 0.16, 0.0008, 0.020, 'triangle'); } slide(tone(c, t, 210, 0.40, 0.002, 0.13), t, 96, 0.1); }],
    ['t-whistle', 0.62, 1568, 0.34, (c, t) => { const o = tone(c, t, 1250, 0.55, 0.05, 0.52); o.frequency.exponentialRampToValueAtTime(1568, t + 0.07); o.frequency.exponentialRampToValueAtTime(1180, t + 0.58); const v = osc(c, 9, t, t + 0.6), g = c.createGain(); g.gain.value = 26; v.connect(g); g.connect(o.frequency); rush(c, t, 0.09, 0.05, 0.4, 'bandpass', 3100, 2); }],
    // one more than the design names: the skin of the room is a drum of its own, round and wet, and neither a globe nor a drop
    ['t-goo', 0.46, 349.23, 0.85, (c, t) => { const f = 349.23; slide(tone(c, t, f * 1.62, 0.70, 0.003, 0.34), t, f, 0.045); slide(tone(c, t, f * 3.1, 0.18, 0.002, 0.10), t, f * 2.0, 0.05); const l = rush(c, t, 0.30, 0.002, 0.055, 'bandpass', 1900, 1.4); l.frequency.exponentialRampToValueAtTime(700, t + 0.05); slide(tone(c, t + 0.085, f * 1.0, 0.10, 0.01, 0.07), t + 0.085, f * 1.9, 0.06); }]
  ];
  const BELL_ = 0, GEM_ = 1, TICK = 2, DUNK = 3, SLAP = 4, SUCK = 5, POP = 6, CLICK = 7, WOOD = 8, DROP = 9, FLUTTER = 10, GLASS = 11, CRACK = 12, WHISTLE = 13, GOO = 14;
  function bake(v) { if (baked === v || !v || !v.bake) return; baked = v; for (const b of BAKE) v.bake(b[0], b[1], b[4]); }      // voice.js puts them in its queue and makes them one after the other

  // ═══════════════════════════════════════════════════════════════ 🎼 pitch and strikes ═══
  /** One of the five friendly degrees, running on over the octaves. note(0,1) is 49 Hz, so octave 3 starts at G3. */
  const five = (d, o) => { const k = Math.floor(d / 5); return V.key.five(d - k * 5, o + k) || 220; };
  /** Between two degrees. `speed` 0..: the slower it moves, the more it is drawn to the nearest one. */
  function glide(d, o, speed) { const k = Math.floor(d), a = five(k, o), f = d - k, hz = f > 0.001 ? a * Math.pow(five(k + 1, o) / a, f) : a, n = V.key.near(hz); return n > 0 ? mix(hz, n, ss(0.6, 0.05, speed)) : hz; }
  const loud = (u) => 0.06 + 0.94 * Math.pow(clamp(u / 4.5), 1.25);      // m/s -> how loud. A touch of half a metre a second is there, five are a blow
  /** A baked sound. hz 0 = `rate` is meant as it is. */
  function hit(n, what, hz, vel, x, y, z, wait = 0, rate = 1) {
    if (!(vel > 0.004) || strikes > 7) return; strikes++; const b = BAKE[n]; if (hz > 0 && b[2]) rate = hz / b[2]; rate = clamp(rate, 0.5, 2);
    V.hit(V.THINGS, b[0], clamp(vel) * b[3], rate, x, y, z, wait > 0 && V.context ? V.context.currentTime + wait : 0); note(what, hz || rate, clamp(vel));
  }
  /** A plucked one, from the bank. wave 0 sine 1 triangle 2 saw 3 square 4 Weierstrass */
  function pluck(what, hz, vel, wave, cut, len, att, x, y, z, wait = 0) { if (!(vel > 0.004) || strikes > 7) return; strikes++; V.pluck(V.THINGS, hz, clamp(vel), wave, cut, len, calm ? att * 2 : att, x, y, z, wait > 0 && V.context ? V.context.currentTime + wait : 0); note(what, hz, clamp(vel)); }
  /** After Stop everything is shut. Only the visitor's own hand, taking or striking something, opens it again. */
  const may = (own) => { if (V.hushed && own) V.wake(); return !V.hushed; };

  // ═══════════════════════════════════════════════════════════════ 🧵 lasting voices ═══
  // Each thing writes its wish: two tones, how much of the second, how much noise (0 only tone, 1 only noise), the filter, how loud, where, and whether a hand is on it
  const W = f32(WISHES * 11), level = f32(WISHES), owner = new Int8Array(WISHES).fill(-1), slots = Array.from({ length: STREAMS }, () => ({ s: null, who: -1, next: -1, fade: 0, low: 0, air: -1 }));
  function wish(id, a, b, more, noise, band, q, loudness, x, y, z, hand) { const o = id * 11; W[o] = a; W[o + 1] = b; W[o + 2] = clamp(more); W[o + 3] = clamp(noise); W[o + 4] = clamp(band, 60, 9000); W[o + 5] = q; W[o + 6] = loudness > 0 ? Math.min(1, loudness) : 0; W[o + 7] = x; W[o + 8] = y; W[o + 9] = z; W[o + 10] = hand; }
  const score = (id) => { const l = W[id * 11 + 6]; if (l < 0.02 && level[id] < 0.02) return 0; const o = id * 11, e = kit.camera.matrixWorld.elements, x = W[o + 7] - e[12], y = W[o + 8] - e[13], z = W[o + 9] - e[14], d = x === x ? x * x + y * y + z * z : 1; return W[o + 10] * 2 + Math.max(l, level[id]) + 0.12 / (1 + d); };      // held first, then the loudest, then the nearest
  function deal() {
    used = 0; const up = 1 - Math.exp(-dt / (calm ? 0.05 : 0.022)), down = 1 - Math.exp(-dt / 0.055); for (let i = 0; i < WISHES; i++) { const t = W[i * 11 + 6], l = level[i]; if (t || l) { level[i] = l + (t - l) * (t > l ? up : down); if (level[i] < 1e-4 && !t) level[i] = 0; } }
    // the best wish that has no voice yet: into a free one, or in place of the least. One in a frame is enough
    let best = -1, top = 0; for (let i = 0; i < WISHES; i++) if (owner[i] < 0 && W[i * 11 + 6] >= 0.02) { const s = score(i); if (s > top) { top = s; best = i; } }
    if (best >= 0) { let at = -1, least = 9; for (let k = 0; k < STREAMS; k++) { const c = slots[k]; if (c.who < 0 && c.next < 0) { at = k; least = -1; break; } if (c.next >= 0) continue; const s = score(c.who) + 0.15; if (s < least) { least = s; at = k; } }
      if (at >= 0 && least < top) { const c = slots[at]; if (c.who < 0) { if (!c.s) c.s = V.stream(top > 2 ? 2 : 1) || null; if (c.s) { c.who = best; owner[best] = at; c.low = 0; level[best] = 0; } } else { c.next = best; c.fade = 0.07; owner[best] = at; } } }
    for (let k = 0; k < STREAMS; k++) { const c = slots[k]; if (!c.s) continue; if (c.s.live === false) { drop(c); continue; }
      if (c.next >= 0) { c.fade -= dt; put(c, 0); used++; if (c.fade <= 0) { owner[c.who] = -1; c.who = c.next; c.next = -1; c.low = 0; c.air = -1; level[c.who] = 0; } continue; }      // it goes quiet first: a voice never leaps from one thing to another
      put(c, level[c.who]); c.low = level[c.who] < 0.02 && W[c.who * 11 + 6] < 0.02 ? c.low + dt : 0; if (c.low > 0.3) { c.s.free(); drop(c); } else used++; }
  }
  /** A stream lays its noise over its tone, and with nothing but noise it leaves the tone out. So a wish that is mostly air is sent as air alone, its tone keeps its place without being heard, and it is made louder: noise through a narrow filter is thin. */
  function put(c, l) {
    const o = c.who * 11, n = W[o + 3], wide = c.who === PUFF || c.who === FIRST + MOTH; if (c.air < 0) c.air = n > 0.7 ? 1 : 0; else if (c.air ? n < 0.62 : n > 0.72) c.air = 1 - c.air; const air = c.air > 0, hz = W[o] || 220;
    c.s.set(hz, W[o + 1] || hz, W[o + 2], air ? 1 : Math.min(0.8, 1.7 * n / Math.max(0.05, 1 - n)), air && !wide ? Math.min(2200, W[o + 4]) : W[o + 4], W[o + 5], Math.min(1, l * (air ? 2.3 : 1.35)), W[o + 7], W[o + 8], W[o + 9]);
  }
  function drop(c) { if (c.who >= 0) owner[c.who] = -1; if (c.next >= 0) owner[c.next] = -1; c.s = null; c.who = c.next = c.air = -1; c.low = c.fade = 0; }
  /** Everything of ours is over. `free`: the voices are still alive and want to be given back. */
  function clear(free) { for (const c of slots) { if (free && c.s && c.s.free) c.s.free(); drop(c); } for (const r of reeds) { if (free && r.id) V.free(r.id); r.id = 0; r.level = 0; r.low = 0; } level.fill(0); W.fill(0); for (const s of strokes) { s.on = false; s.echo = 0; } used = 0; }

  // ═══════════════════════════════════════════════════════════════ 🧸 the toys ═══
  /** What a toy says when it meets something at u metres a second. gain: whose doing it was, and how heavy the other one is. */
  function strike(i, T, u, gain, b) {
    const v = loud(u) * gain, x = b.x, y = b.y, z = b.z; LAST[i] = now;
    switch (kindOf[i]) {
      case JELLY: { const hz = five(u > 2.4 ? 1 : 0, 4); pluck('jelly', hz, v * 0.62, 0, 2600, 0.42, 0.012, x, y, z); pluck('jelly', hz * 2, v * 0.22, 0, 5000, 0.20, 0.008, x, y, z); ACT[i] = 1; break; }      // its wobble afterwards is the lasting voice: the ear hears the jelly come to rest
      case GLOBE: hit(DUNK, 'globe', five(u > 2 ? 0 : 1, 2), v, x, y, z); break;
      case SLIME: hit(SLAP, 'slime', five(0, 3), v * 0.8, x, y, z); break;
      case PUFF: hit(FLUTTER, 'puff', 0, v * 0.45, x, y, z, 0, 1.35); break;
      case GEM: { const d = corner(T, b, i); hit(GEM_, 'gem', five(d, 5), v, x, y, z); if (u > 2) hit(CLICK, 'gem-edge', 0, v * 0.35 * ss(2, 5, u), x, y, z, 0, 2); break; }
      case BELL: hit(CLICK, 'bell-body', five(3, 3), v * 0.3, x, y, z); break;      // the ring itself comes from `glow`
      case SERPENT: hit(WOOD, 'serpent', five(u > 2 ? 0 : 3, 3), v * 0.45, x, y, z); break;
      case TENTACLE: hit(POP, 'tentacle', five(0, 4), v * 0.5, x, y, z); break;
      case PEARL: if (ticks >= 1) { ticks -= 1; hit(TICK, 'pearl', five((i - 8) % 5, 6), Math.min(1, v * 1.5), x, y, z); } break;
    }
  }
  /** Which of a gem's corners came down: the one that lies furthest along the push it was given. So a rolling gem plays a tune by its shape. */
  function corner(T, b, i) {
    const P = T.pts; if (!P) return 0; let nx = ux_ - VX[i], ny = uy_ - VY[i], nz = uz_ - VZ[i]; const l = hyp(nx, ny, nz); if (l < 0.05) { nx = 0; ny = 1; nz = 0; } const { qx, qy, qz, qw } = b, tx = 2 * (ny * qz - nz * qy), ty = 2 * (nz * qx - nx * qz), tz = 2 * (nx * qy - ny * qx);
    const ax = nx + qw * tx + (ty * qz - tz * qy), ay = ny + qw * ty + (tz * qx - tx * qz), az = nz + qw * tz + (tx * qy - ty * qx); let best = 0, low = 1e9; for (let k = 0; k < P.length; k++) { const d = P[k][0] * ax + P[k][1] * ay + P[k][2] * az; if (d < low) { low = d; best = k; } } return best % 5;
  }
  /** How far a soft thing is out of round. >0 drawn long, <0 pressed flat: the determinant of its shape knows which. */
  function shapeOf(E) { const a = E[0], b = E[1], c = E[2], d = E[3], e = E[4], f = E[5], m = Math.sqrt((a * a + b * b + c * c + 2 * (d * d + e * e + f * f)) * 0.667); if (!(m > 1e-4)) return 0; const det = a * (b * c - f * f) - d * (d * c - f * e) + e * (d * f - b * e); return m * clamp(det * 4 / (m * m * m), -1, 1); }

  function toys(play, quiet) {
    const box = kit.toys, list = box && box.list; if (!list) return; const n = Math.min(MOST, list.length), hits = box.hits; let pearl = 0, px = NAN, py = 0, pz = 0, ph = 0, tock = 0;
    for (let i = 0; i < n; i++) {
      const T = list[i], b = T.balls[0], st = T.state; if (kindOf[i] < 0) kindOf[i] = Math.max(0, KINDS.indexOf(T.kind)); const kind = kindOf[i];
      // what sticks to a wall, and what somebody else moves, says no speed of its own: it is read off the way it went
      if (T.alien || T.stuck) { ux_ = (b.x - PX[i]) / dt; uy_ = (b.y - PY[i]) / dt; uz_ = (b.z - PZ[i]) / dt; if (!(Math.abs(ux_) + Math.abs(uy_) + Math.abs(uz_) < 14)) ux_ = uy_ = uz_ = 0; } else { ux_ = b.vx; uy_ = b.vy; uz_ = b.vz; }
      if (!seen[i]) { seen[i] = 1; keep(i, T, b, 0); HITU[i] = T.hitU; KNOCK[i] = T.knockAt || 0; continue; } if (T.off || st === 0 && !STATE[i]) { STATE[i] = st; HIT[i] = T.hitAt; TWIN[i] = T.twinAt; HELD[i] = T.held; W[i * 11 + 6] = 0; continue; }
      const v = hyp(ux_, uy_, uz_), dv = st === STATE[i] ? hyp(ux_ - VX[i], uy_ - VY[i], uz_ - VZ[i]) : 0, was = SPEED[i], held = T.held > 0, loose = st >= FREE || held;
      const handed = T.twinAt !== TWIN[i], struck = T.hitAt !== HIT[i], own = struck && handed, taken = T.held > HELD[i];
      if (own || held) MINE[i] = 1; else MINE[i] += (ALONE - MINE[i]) * (1 - Math.exp(-dt / 4));      // what I threw is mine until it comes to rest
      const gain = held || own ? 1 : MINE[i];
      if (taken && may(true)) grip(i, kind, b);
      if (kind === BELL) { if (T.glow > GLOW[i] + 0.25 && may(own || taken || held)) { const hz = five(T.tone || 0, 4), a = clamp((T.amp || 0.4) / 0.75); ringing.hz = hz; ringing.a = Math.max(ringing.a, a * gain); LAST[i] = now; hit(BELL_, 'bell', hz, (0.16 + 0.84 * a) * gain, b.x, b.y, b.z); } }
      // ---- 💥 a strike: said by the toy itself, else read off its flight. Fast bounces are closer together than `hitAt` can tell, and they are the best of a pearl ----
      let u = 0; if (T.alien) { if (dv > 0.8 && !held && now - LAST[i] > 0.12) u = -dv * 0.6; }
      else if (struck && !(T.L && !own && now - LAST[i] < 0.4)) { let of = null; if (hits) for (let k = 0; k < hits.length; k++) if (hits[k].T === T) of = hits[k]; u = own ? (T.hitU !== undefined && T.hitU !== HITU[i] ? T.hitU : Math.max(dv, 0.6)) : of && of.u > 0 ? of.u : Math.max(was, v, 0.5); }
      else if (T.knockAt !== undefined && T.knockAt !== KNOCK[i] && now - LAST[i] > 0.12) { const o = T.knockWith; u = (T.knockU || 0.5) * (o && o.weight < T.weight ? 0.55 : 1); if (o && (o.held || (o.i < MOST && MINE[o.i] > MINE[i]))) MINE[i] = 1; }      // the lighter one is the louder one
      else if (loose && !held && !handed && dv > (kind === PEARL ? 0.32 : 0.55) + 12 * dt && now - LAST[i] > (kind === PEARL ? 0.03 : 0.10) && !T.L && (b.on > 0 || kind === PEARL || kind === GEM)) u = dv * 0.6;
      if (u && (kind !== BELL || T.glow <= GLOW[i] + 0.25) && may(own || taken)) strike(i, T, Math.abs(u), T.alien ? 0.5 : u > 0 && struck ? gain : gain * 0.9, b);
      if (st !== STATE[i] && st === 1 && !quiet) { if (now - riseAt > 1.6) rising = 0; riseAt = now; pluck('rise', five(rising++, 4), 0.14, 1, 1800, 0.30, 0.02, b.x, b.y, b.z); }      // out of the box one after another: one degree each
      if (!quiet && loose && st !== 5) alive(i, T, b, kind, v, dv, gain, held, play); else if (!quiet) W[i * 11 + 6] = 0;
      if (kind === PEARL && loose && !quiet) { const w = hyp(b.wx, b.wy, b.wz), roll = b.on > 0 ? ss(0.04, 0.8, v) * 0.08 * gain : 0, fly = b.on > 0 ? 0 : ss(1.5, 7, v) * 0.07 * gain, a = held ? 0 : Math.max(roll, fly); if (a > pearl) { pearl = a; px = b.x; py = b.y; pz = b.z; ph = 0; tock = b.on > 0 ? 2400 + 60 * Math.min(40, w) : 400 + 350 * v; } }
      keep(i, T, b, v);
    }
    if (!quiet) wish(PEARLS, five(0, 6), five(3, 6), 0.4, 1, tock || 2400, 1.2, pearl, px, py, pz, ph);      // ten pearls share one voice for rolling and flying, or a handful would take them all
  }
  function keep(i, T, b, v) { VX[i] = ux_; VY[i] = uy_; VZ[i] = uz_; PX[i] = b.x; PY[i] = b.y; PZ[i] = b.z; SPEED[i] = v; HIT[i] = T.hitAt; TWIN[i] = T.twinAt; if (T.hitU !== undefined) HITU[i] = T.hitU; if (T.knockAt !== undefined) KNOCK[i] = T.knockAt; GLOW[i] = T.glow; STATE[i] = T.state; HELD[i] = T.held; STUCK[i] = T.stuck ? 1 : 0; }
  /** Taken in the hand: a very quiet touch of its own sound. */
  function grip(i, kind, b) {
    const x = b.x, y = b.y, z = b.z; if (kind === JELLY) pluck('grip', five(0, 4), 0.12, 0, 1600, 0.18, 0.02, x, y, z); else if (kind === GLOBE) hit(DUNK, 'grip', five(0, 2), 0.12, x, y, z); else if (kind === SLIME) hit(SUCK, 'grip', 0, 0.14, x, y, z, 0, 0.7); else if (kind === PUFF) hit(FLUTTER, 'grip', 0, 0.10, x, y, z); else if (kind === GEM) hit(GEM_, 'grip', five(0, 5), 0.10, x, y, z);
    else if (kind === BELL) hit(CLICK, 'grip', 0, 0.12, x, y, z, 0, 1.4); else if (kind === SERPENT) hit(CLICK, 'grip', five(0, 3), 0.16, x, y, z); else if (kind === TENTACLE) hit(SUCK, 'grip', 0, 0.13, x, y, z, 0, 1.3); else hit(TICK, 'grip', five((i - 8) % 5, 6), 0.12, x, y, z);
  }
  /** What a toy that is out of its box sounds like all the time. */
  function alive(i, T, b, kind, v, dv, gain, held, play) {
    const x = b.x, y = b.y, z = b.z, hand = held ? 1 : 0, fly = held || b.on > 0 ? 0 : ss(1.2, 6, v), maw = play && play.vore > 0.05 && !held ? Math.pow(2, -2 * ss(0.05, 0.9, play.vore)) : 1;
    // how fast it turns, read off the picture: a thing in the hand is turned without any spin of its own
    let turn = TURN[i]; if (!T.L) { const q = i * 4, c = Math.abs(QUAT[q] * b.qx + QUAT[q + 1] * b.qy + QUAT[q + 2] * b.qz + QUAT[q + 3] * b.qw), a = c < 1 ? 2 * Math.acos(c) / dt : 0; turn += (Math.min(a, 40) - turn) * 0.3; TURN[i] = turn; QUAT[q] = b.qx; QUAT[q + 1] = b.qy; QUAT[q + 2] = b.qz; QUAT[q + 3] = b.qw; }
    switch (kind) {
      case JELLY: { // stretched it rises, squeezed it falls, and what it does after a blow by itself is the vibrato: nothing is made up
        const S = shapeOf(T.e), dS = (S - S1[i]) / dt; S1[i] = S; const m = Math.abs(S); ACT[i] = Math.max(ACT[i] * Math.exp(-dt / 0.55), ss(0.02, 0.42, m), held ? 0.42 * ss(0.015, 0.7, v) : 0); const hz = glide((calm ? 2.4 : 4) * Math.sign(S) * Math.pow(Math.min(m, 1.6), 0.75), 4, Math.abs(dS)) * maw;
        wish(i, hz, hz * 2, 0.22 + 0.5 * Math.min(1, m), 0.55 * fly, hz * (2.2 + 5 * Math.min(1, m)), 1, (0.42 * ACT[i] + 0.12 * fly) * gain, x, y, z, hand);
        // its own swimming stroke: one soft wub each
        const at = kit.toys.now, beat = at !== undefined ? (at * 0.62) % 1 < 0.22 : uy_ - VY[i] > 0.012 * (dt / 0.014); if (beat && !wub && !held && !b.on && now - wubAt > 1) { wubAt = now; pluck('swim', five(0, 3), 0.42 * ALONE * (v < 1 ? 1 : 0), 0, 700, 0.34, 0.07, x, y, z); } wub = beat ? 1 : 0; break; }
      case GLOBE: { // a water inside, rebuilt from three lines of the picture's own: a spring that is left behind by the glass
        const s = slosh; const ax = -9 * (ux_ - VX[i]), ay = -9 * (uy_ - VY[i]), az = -9 * (uz_ - VZ[i]); s.vx += ax - (60 * s.x + 5 * s.vx) * dt; s.vy += ay - (60 * s.y + 5 * s.vy) * dt; s.vz += az - (60 * s.z + 5 * s.vz) * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (!(Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.z) < 20)) s.x = s.y = s.z = s.vx = s.vy = s.vz = 0;
        const a = hyp(s.x, s.y, s.z), w = hyp(s.vx, s.vy, s.vz), full = ss(0.03, 1.3, a), run = ss(0.3, 9, w), roll = b.on > 0 ? ss(0.05, 1, v) * 0.3 : 0;
        wish(i, five(0, 2) * maw, five(3, 2) * (1 + 0.02 * s.y) * maw, 0.30 + 0.3 * full, 0.25 + 0.55 * run, 300 + 620 * run + 160 * s.y, 2.2, (0.50 * Math.max(full * 0.8, run, roll) + 0.10 * fly) * gain, x + clamp(s.x, -1, 1) * 0.5, y, z + clamp(s.z, -1, 1) * 0.5, hand);
        if (w > 4.5 && bubbles >= 1 && Math.random() < dt * 10 * ss(4, 11, w)) { bubbles -= 1; hit(POP, 'bubble', 0, (0.10 + 0.20 * run) * gain, x, y, z, 0, 1.05 + 0.9 * Math.random()); } break; }
      case SLIME: { // 🐌 the bender: a voice behind lips that open when it is drawn out
        const S = shapeOf(T.e), dS = (S - S1[i]) / dt; S1[i] = S; const m = Math.abs(S), creep = T.stuck && !held; ACT[i] = Math.max(ACT[i] * Math.exp(-dt / 0.22), ss(0.05, 0.6, m), held ? 0.55 * ss(0.4, 5, Math.abs(dS)) + 0.60 * ss(0.03, 0.8, v) : 0);
        const hz = glide(S > 0 ? 3 * ss(0, 1.75, S) : 2.2 * Math.max(S, -1), 3, Math.abs(dS)) * maw, lips = 340 + 1900 * ss(0, 1.35, m) + (held ? 520 * ss(0.1, 2, v) : 0); wish(i, hz, hz * 1.007, 0.5, 0.10 + 0.4 * fly, lips, 4.5, (creep ? 0 : 0.64 * ACT[i] * (1 - 0.35 * ss(0.9, 1.9, S)) + 0.08 * fly) * gain, x, y, z, hand);
        if (!!T.stuck !== !!STUCK[i]) { if (T.stuck) hit(SLAP, 'stick', five(0, 3), 0.62 * gain, x, y, z); else hit(SUCK, 'peel', 0, 0.62 * Math.max(gain, 0.6), x, y, z, 0, 1.335); }
        if (creep) { GRAIN[i] += Math.min(v, 0.3) * dt / 0.009; if (GRAIN[i] > 1) { GRAIN[i] = Math.random() * 0.4; hit(CLICK, 'creep', 0, 0.16 * ALONE * 2, x, y, z, 0, 0.55 + 0.1 * Math.random()); } } break; }
      case PUFF: { const a = ss(0.06, 2.4, v); wish(i, 0, 0, 0, 1, 1500 + 4500 * ss(0, 3, v), 0.9, (0.50 * a + (held ? 0.05 : 0)) * Math.max(gain, 0.4), x, y, z, hand); break; }      // it answers to hands that never touch it, so it is not turned down as much
      case GEM: { const w = turn + (held ? 14 * ss(0.03, 0.9, v) : 0); GRAIN[i] += Math.min(w / TAU * 7, calm ? 7 : 14) * dt; if (w > 0.4 && GRAIN[i] > 1) { GRAIN[i] = 0; pluck('glitter', five((Math.random() * 5) | 0, 6), (0.32 + 0.44 * ss(0.5, 12, w)) * gain * (b.on ? 1.2 : 1), 0, 9000, 0.13, 0.002, x, y, z); } /* light running over its faces */ wish(i, five(0, 5), five(3, 5), 0.4, 1, 400 + 350 * v, 1, 0.13 * fly * gain, x, y, z, hand); break; }
      case BELL: { ringing.a *= Math.exp(-dt / 0.95); const up = 1 - 2 * (b.qx * b.qx + b.qz * b.qz), open = ss(-0.6, 1, up), hz = ringing.hz; if (ringing.a > 0.01) wish(i, hz, hz * 2.76, 0.10 + 0.25 * open, 0, hz * (0.8 + 5 * open), 1.4, 0.34 * ringing.a * (0.25 + 0.75 * open), x, y, z, hand); else if (held) wish(i, hz, hz * 2.76, 0.10, 0.12, hz * 2, 1.4, 0.13 * ss(0.05, 1.2, v), x, y, z, 1); else wish(i, hz, hz, 0, 1, 400 + 350 * v, 1, 0.13 * fly * gain, x, y, z, hand); break; }      // while it rings its tilt opens and shuts the sound, like a hand in the mouth of a bell
      case PEARL: { const hz = five((i - 8) % 5, 5); if (held) wish(i, hz, hz * 2, 0.12, 0.10, hz * (1.2 + 3 * ss(0.1, 2, v)), 1.2, 0.12 * ss(0.05, 1.2, v), x, y, z, 1); else W[i * 11 + 6] = 0; break; }      // between two fingers: the rim of a very small glass
      case SERPENT: case TENTACLE: links(i, T, kind, v, gain, held, fly, maw); break;
    }
  }
  /** 🪡 Chains. A joint that passes another step of its angle ticks: bent slowly a ratchet, whirled a rattle. */
  function links(i, T, kind, v, gain, held, fly, maw) {
    const B = T.balls, n = Math.min(14, B.length), snake = kind === SERPENT, step = snake ? 0.21 : 0.30, price = held || v > 1 ? 1 : snake ? 4 : 3; let longest = 0, rate = 0;
    for (let k = 1; k < n; k++) {
      const a = B[k - 1], b = B[k], ax = b.x - a.x, ay = b.y - a.y, az = b.z - a.z, la = hyp(ax, ay, az) || 1e-6; longest = Math.max(longest, la); const g = i * 14 + k, down = b.on > 1 ? 1 : 0; if (snake && down && !LAND[g] && clicks >= 1 && !held) { clicks -= 1; hit(CLICK, 'land', five(11 - k, 3), 0.13 * gain, b.x, b.y, b.z); } LAND[g] = down;
      if (k + 1 >= n) continue; const c = B[k + 1], cx = c.x - b.x, cy = c.y - b.y, cz = c.z - b.z, lc = hyp(cx, cy, cz) || 1e-6, angle = Math.acos(clamp((ax * cx + ay * cy + az * cz) / (la * lc), -1, 1)), at = JOINT[g] * step;
      if (Math.abs(angle - at) > step * 0.85) { JOINT[g] = Math.round(angle / step); rate++; if (snake ? clicks >= price : pops >= price) { if (snake) { clicks -= price; hit(CLICK, 'click', five(clamp(6 - k * 0.6, -1, 6) | 0, 3), (0.18 + 0.30 * ss(0.2, 3, v)) * gain, b.x, b.y, b.z); } else { pops -= price; hit(POP, 'sucker', 0, (0.24 + 0.26 * ss(0.1, 2, v)) * gain, b.x, b.y, b.z, 0, 0.62 + 0.09 * k); } } }
    }
    const b = B[0], hand = held ? 1 : 0; GRAIN[i] += (rate - GRAIN[i]) * (1 - Math.exp(-dt / 0.12));
    if (snake) wish(i, five(0, 3) * maw, five(0, 4) * maw, 0.3, 0.85, 900 + 420 * v, 1.6, (0.16 * ss(0.10, 1.2, GRAIN[i]) * (held ? ss(0.05, 0.6, v) : ss(0.4, 1.2, v)) + 0.14 * fly) * gain, b.x, b.y, b.z, hand);      // under a quick rattle the beads run together into a hiss
    else { const far = longest / (T.L * (kit.toys.size || 1)), pull = ss(1.08, 1.8, far), hz = glide(5 * pull, 3, Math.abs(pull - S1[i]) / dt) * maw; S1[i] = pull;
      ACT[i] += (Math.max(pull, held ? 0.52 * ss(0.04, 0.8, v) : 0) - ACT[i]) * (1 - Math.exp(-dt / 0.06)); wish(i, hz, hz * 1.5, 0.15 + 0.2 * pull, 0.45 * fly, 420 + 1500 * pull, 5, (0.42 * ACT[i] + 0.12 * fly) * gain, b.x, b.y, b.z, hand);
      if (!!T.stuck !== !!STUCK[i]) { if (T.stuck) for (let k = 0; k < 6; k++) { const c = B[Math.min(n - 1, 1 + k)]; hit(POP, k ? 'plant+' : 'plant', 0, (0.42 - 0.04 * k) * Math.max(gain, 0.5), c.x, c.y, c.z, k * 0.034, 0.62 + 0.13 * k); }
        else { hit(POP, 'plop', 0, 0.95 * Math.max(gain, 0.6), b.x, b.y, b.z, 0, 0.72); pluck('plop', five(3, 3), 0.40 * gain, 1, 900, 0.09, 0.004, b.x, b.y, b.z); pluck('plop', five(0, 3), 0.40 * gain, 1, 700, 0.20, 0.004, b.x, b.y, b.z, 0.085); } } }
  }
  function chest() {
    const c = kit.toys && kit.toys.chest; if (!c) return; const lid = c.lid || 0, lv = c.lidv || 0, mov = Math.abs(lid - lidWas) / dt, g = c.gulp || 0;
    wish(CHEST, five(0, 2), five(3, 2) * (1 + 0.5 * clamp(lid)), 0.45, 0.45, 260 + 900 * clamp(lid), 1.6, 0.24 * ss(0.05, 1.6, mov) * (lid > lidWas ? 1 : 0.55), c.x, c.y, c.z, 0);      // opening it breathes out, warm: G and D
    const step = Math.floor(lid / 0.07); if (step !== lidStep && mov > 0.02) { lidStep = step; hit(CLICK, 'lid', five(clamp(step >> 2, 0, 4), 2), 0.10 + 0.10 * ss(0.2, 3, mov), c.x, c.y, c.z); }
    if (lid <= 0.02 && lidWas > 0.02) hit(WOOD, 'shut', five(0, 2), clamp(0.25 + 0.2 * Math.abs(lv)), c.x, c.y, c.z); if (lid >= 1 && lidWas < 1 && lv > 0.5) hit(WOOD, 'open', five(3, 2), 0.22, c.x, c.y, c.z);
    if (g > gulp + 0.25 && g > 0.8) { hit(SUCK, 'gulp', 0, 0.34, c.x, c.y, c.z, 0, 0.6); pluck('gulp', five(2, 2), 0.30, 0, 900, 0.10, 0.012, c.x, c.y, c.z, 0.10); pluck('gulp', five(0, 2), 0.34, 0, 700, 0.20, 0.012, c.x, c.y, c.z, 0.20); } gulp = g; lidWas = lid;      // a swallow goes down a fourth
  }

  // ═══════════════════════════════════════════════════════════════ 🔮 the oracles ═══
  function creatures(play, quiet) {
    const host = kit.oracles, list = host && host.list; if (!list) return;
    for (let q = 0; q < list.length && q < 5; q++) {
      const o = list[q], j = WHO.indexOf(o.id), me = o.me; if (j < 0 || !me) continue; const st = o.state, p = st >= OUT ? me.p : o.p || me.p, held = me.held || o.held || 0, id = FIRST + j;
      if (!oSeen[j]) { oSeen[j] = 1; oState[j] = st; oFed[j] = me.fed || 0; oHeld[j] = held; continue; }
      if (held > oHeld[j] && may(true)) { oNear[j] = 1; if (st < OPEN) hit(GOO, 'egg-grip', five(j, 3), 0.20, p.x, p.y, p.z); } oHeld[j] = held;
      if (quiet) { oState[j] = st; oFed[j] = me.fed || 0; continue; }
      const was = oState[j]; oState[j] = st; if (st !== was) {
        if (st === OPEN) hit(CRACK, 'hatch', 0, 0.75, p.x, p.y, p.z); else if (st === FOLD && was === OUT) pluck('home', five(0, 2), 0.36, 1, 420, 1.5, 0.03, p.x, p.y, p.z); if (st === OUT) { oGlide[j] = 9; oNear[j] = 1; } if (st !== OUT && j === HYDRA) hush6(); }
      if (st !== OUT || !o.c || o.bad) { W[id * 11 + 6] = 0; if (st === OUT) continue; oGlide[j] = 9; continue; }
      let mood = me.mood; const fear = mood ? mood.fear || 0 : 0, joy = mood ? ss(0.45, 0.95, mood.joy || 0) : 0, awe = mood ? mood.awe || 0 : 0, open = ss(0, 1.2, me.t);
      const T = me.touches, touching = T && T.length ? T[0] : null; let fresh = 0; if (T) for (let k = 0; k < T.length; k++) if (T[k].fresh) fresh = 1;
      const busy = Math.max(held ? 1 : 0, touching ? 1 : 0, me.stroke || 0, me.feeding || 0, me.speak || 0); oNear[j] += (Math.max(busy, ALONE) - oNear[j]) * (1 - Math.exp(-dt / (busy > oNear[j] ? 0.05 : 2.5))); const gain = oNear[j];
      const tap = fresh && !oFresh[j] && now - oTouch[j] > 0.14; oFresh[j] = fresh; if (tap) oTouch[j] = now;
      if ((me.fed || 0) > oFed[j]) { oGlide[j] = 0; hit(TICK, 'fed', five(clamp(Math.floor(((me.ate && me.ate.hue) || 0) * 5), 0, 4), 6), 0.6, p.x, p.y, p.z); } oFed[j] = me.fed || 0; if (oGlide[j] < 9) oGlide[j] += dt; const g = oGlide[j];
      // 👄 it speaks: its own voice in syllables. No words: a rhythm, and a degree that changes with each
      const say = me.speak || 0; let syl = 1; if (say > 0.05) { oSyl[j] -= dt; if (oSyl[j] <= 0) { oSyl[j] = 0.20 + 0.26 * Math.random(); oDeg[j] = (Math.random() * 4 | 0) - 1; oSpeak[j] = 1; note('speak', five(oDeg[j] + 5, 2), say); } oSpeak[j] *= Math.exp(-dt / 0.13); syl = mix(1, 0.25 + 1.1 * oSpeak[j], say); } else { oDeg[j] = 0; oSpeak[j] = 0; }
      const shiver = fear > 0.1 ? 1 - 0.35 * fear * (0.5 + 0.5 * Math.sin(now * TAU * (calm ? 2.5 : 7))) : 1, dim = (1 - 0.45 * fear) * shiver * syl * open, dark = 1 - 0.55 * fear, third = awe > 0.5 && awe > joy ? 0.5 : 1.2;      // fear closes it and makes it softer, never louder. Awe lets in the octave below, joy a third above
      if (j === EGG) egg(o, me, p, id, gain, dim, dark, third, joy, awe, g, tap, touching, held); else if (j === MOTH) moth(o, me, p, id, gain, dim, dark, g, tap, touching, held); else if (j === SEA) sea(o, me, p, id, gain, dim, dark, joy, awe, third, g, tap, touching, held); else if (j === SNAKE) snake(o, me, p, id, gain, dim, dark, joy, awe, third, g, tap, touching, held); else hydra(o, me, p, id, gain, dim, dark, joy, g, tap, touching, held);
    }
  }
  /** A choir on its breath. In is "oo" with air in it, out is "ah". */
  function egg(o, me, p, id, gain, dim, dark, third, joy, awe, g, tap, touching, held) {
    const b = o.c.breath, s = o.c.state, w = o.c.wells, v = b && b.v !== undefined ? b.v : 0.7 * Math.cos(now * 0.8), full = b ? clamp((b.F || 0) / 1.4) : 0.5 + 0.4 * Math.sin(now * 0.8), inn = s && s.inh !== undefined ? clamp(s.inh) : ss(0.02, 0.6, v), out = s && s.exh !== undefined ? clamp(s.exh) : ss(0.02, 0.6, -v), sq = me.squeeze || 0;
    const lips = w ? 1 - 0.8 * Math.max(w[0] && w[0].w || 0, w[1] && w[1].w || 0) : 1, robbed = s ? s.robbed || 0 : 0; if (robbed > oa[EGG] + 0.4) { ob[EGG] = 1; note('robbed', five(1, 3), 1); } oa[EGG] = robbed; ob[EGG] *= Math.exp(-dt / 0.35);
    if (tap) { hit(GOO, 'egg', five(0, 3), 0.22 + 0.3 * (touching.press || 0), touching.x, touching.y, touching.z); }
    const breath = Math.max(inn * 0.62, out, sq * 0.7, me.speak || 0, (me.stroke || 0) * 0.55, ob[EGG]), slip = g < 1.4 ? -4 * ss(0, 1.4, g) : 0, d = oDeg[EGG] + 1.6 * sq * full + slip + 2.5 * ob[EGG] - (ob[EGG] > 0.02 ? 1.5 : 0), hz = glide(d, 3, 0.4), up = joy > 0.3 && third > 1 ? 1.2 : third < 1 ? 0.5 : 1.5;
    wish(id, hz, hz * up, 0.42, 0.50 * inn * (1 - out) + 0.06, mix(380, 940, Math.max(out, full * 0.5)) * (0.45 + 0.55 * lips) * dark, 4, 0.52 * breath * gain * dim * (0.35 + 0.65 * lips), p.x, p.y, p.z, held || touching ? 1 : 0);
  }
  /** Every beat of the wing one "fff": the ear hears exactly the wing the eye sees. Stroked it purrs. */
  function moth(o, me, p, id, gain, dim, dark, g, tap, touching, held) {
    const Z = o.c.live, z = Z && Z.vel !== undefined ? Z : null, vel = z ? Math.abs(z.vel) : 2.2 * Math.abs(Math.sin(now * TAU * 0.8)) * ss(0.02, 0.6, hyp(me.v.x, me.v.y, me.v.z) + 0.15), beat = ss(0.25, 7, vel), purr = Math.max(me.stroke || 0, z ? z.stroked || 0 : 0), tongue = z ? clamp(z.ext || 0) : me.feeding || 0, sleep = z ? z.sleep || 0 : 0;
    if (tap) { hit(FLUTTER, 'moth', 0, 0.5, touching.x, touching.y, touching.z, 0, 1.5); pluck('antenna', five(1, 6), 0.08, 0, 9000, 0.12, 0.004, p.x - 0.2, p.y, p.z); pluck('antenna', five(3, 6), 0.08, 0, 9000, 0.16, 0.004, p.x + 0.2, p.y, p.z, 0.07); }
    if (beat > 0.35 && oa[MOTH] <= 0.35 && now - ob[MOTH] > 0.12) { ob[MOTH] = now; note('wing', 0, beat); } oa[MOTH] = beat;
    const th = o.c.thread; if (th && th.length) { let n = 0; for (let k = 0; k < th.length; k++) if (th[k].pin) n++; if (threads >= 0 && n < threads) hit(DROP, 'thread', five(threads % 5, 5), 0.34 * gain, p.x, p.y, p.z); threads = n; }
    const pe = o.c.perch; if (pe) { const on = !!pe.on; if (on && !perched) hit(FLUTTER, 'perch', 0, 0.28 * gain, p.x, p.y, p.z, 0, 0.8); perched = on; }
    // 🌫️ A wing that beats for nobody is weather, and weather that never ends is a hiss. With no hand near it sinks to a breath in four seconds and to nothing in half a minute, stirs now and then, later and later, and is there again at once when somebody comes
    const at_ = play_ && play_.pointer; let far = 9; if (kit.presenting()) far = closest(p); else if (at_ && at_.d) { const x = p.x - at_.o.x, y = p.y - at_.o.y, z = p.z - at_.o.z, k = x * at_.d.x + y * at_.d.y + z * at_.d.z; far = Math.sqrt(Math.max(0, x * x + y * y + z * z - k * k)) + 0.35; }
    if (held || touching || purr > 0.05 || far < 0.70) { wingRest = 0; wingNext = 9; } else wingRest += dt; if (wingRest > wingNext + 1.4) wingNext = wingRest + Math.min(45, wingNext * 0.6 + 4); const stir = wingRest > wingNext ? Math.sin(Math.PI * clamp((wingRest - wingNext) / 1.4)) * 0.5 : 0, bed = Math.max(stir, Math.pow(10, -0.85 * ss(0.8, 4.8, wingRest)) * (1 - ss(14, 30, wingRest)));
    // three ways to be heard, one voice: it changes from one to the other only while it is quiet, or one would hear it slide
    const sing = Math.max(tongue * 0.8, me.speak || 0), way = sing > 0.25 ? 2 : purr > 0.3 ? 1 : 0; if (way !== oc[MOTH] && level[id] < 0.03) oc[MOTH] = way; const is = oc[MOTH], turn = way === is ? 1 : 0, hz = is === 2 ? glide(oDeg[MOTH] + 4 * tongue + (g < 1.2 ? 3 * ss(0, 1.2, g) : 0), 5, 0.5) : 44;      // 44 beats a second are a purr, and still a tone the voice may play
    const wing = (0.03 + 0.60 * beat) * (1 - 0.6 * sleep) * (calm ? 0.7 : 1) * bed; wish(id, hz, is === 2 ? hz * 1.012 : 88, 0.45, is ? 0.10 + 0.2 * beat * (is === 1 ? 1 : 0) : 1, (is === 2 ? 2300 : is ? 420 : 1700 + 2300 * beat) * dark, is === 2 ? 3 : 0.9, (is === 2 ? 0.34 * sing : is ? 0.50 * purr : wing) * turn * gain * dim, p.x, p.y, p.z, held || touching ? 1 : 0);
  }
  /** Glass under water. Each stroke of the bell slides down a fifth and is answered twice; the strings are a harp for a finger. */
  function sea(o, me, p, id, gain, dim, dark, joy, awe, third, g, tap, touching, held) {
    const S = o.c.live && o.c.live.st !== undefined ? o.c.live : null, doze = S ? S.doze || 0 : 0, oct = doze > 0.5 ? 3 : 4; let c, stroke = 0;
    if (S) { if (S.st < oa[SEA] - 0.02) stroke = clamp(S.str || 0.7); oa[SEA] = S.st; c = clamp(S.c); } else { const up = me.v.y - ob[SEA]; ob[SEA] = me.v.y; if (up > 0.05 && now - oa[SEA] > 1.4 || now - oa[SEA] > 2.6) { oa[SEA] = now; stroke = 0.7; } c = Math.exp(-(now - oa[SEA]) * 2.2); }
    if (stroke) { const v = (0.22 + 0.36 * stroke) * gain * dim; hit(GLASS, 'stroke', five(3, oct), v, p.x, p.y, p.z); hit(GLASS, 'stroke-echo', five(2, oct), v * 0.45, p.x + 0.4, p.y, p.z, 0.42); hit(GLASS, 'stroke-echo', five(1, oct), v * 0.22, p.x - 0.4, p.y, p.z, 0.84); }
    if (tap) pluck('sea', five(0, 4), 0.26, 0, 2200, 0.5, 0.012, touching.x, touching.y, touching.z);
    const R = o.c.strings && o.c.strings.ring; if (R) for (let k = 0; k < 24; k++) for (let e = 0; e < 3; e++) { const a = R[k * 9 + e * 3 + 1], age = R[k * 9 + e * 3 + 2], h = k * 3 + e; if (a >= 0.99 && (age < harpAt[h] - 1e-5 || harp[h] < 0.99) && age < 0.12) pluck('harp', five(k % 5, (k >= 20 ? 3 : 4) + (k % 10 > 4 ? 1 : 0)), 0.34 * Math.max(gain, 0.5), 1, 3200, 0.9, 0.004, p.x + 0.25 * Math.cos(k * 0.314), p.y, p.z); harp[h] = a; harpAt[h] = age; }
    const rub = me.stroke || 0, press = me.squeeze || 0, d = 3 - 3 * c + oDeg[SEA] + (g < 1.4 ? 5 * ss(0, 1.4, g) : 0) - 1.5 * press, hz = glide(d, oct, 0.4), up = third < 1 ? 0.5 : joy > 0.3 ? 1.2 : 2;
    wish(id, hz, hz * up, 0.30, 0.05, hz * (2.2 + 4 * c) * dark, 1.2, (0.06 + 0.24 * c + 0.30 * rub + 0.26 * press + 0.34 * (me.speak || 0)) * gain * dim, p.x, p.y, p.z, held || touching ? 1 : 0);
  }
  /** 🐍 A bow on one endless string. Its speed is the bow's speed; its back is a fingerboard. */
  function snake(o, me, p, id, gain, dim, dark, joy, awe, third, g, tap, touching, held) {
    if (spineOf !== o.c) { spineOf = o.c; spine = o.c.spine ? o.c.spine() : null; spineMode = ''; }      // it makes a new object each time: ask once, its arrays and its S stay the same
    const S = spine && spine.S, sp = S ? clamp((S.sp || 0) / (S.z || 1), 0, 3) : hyp(me.v.x, me.v.y, me.v.z), wave = S ? Math.sin(S.ph) : Math.sin(now * 2), mode = S ? S.mode : '';
    if (mode !== spineMode) { if (mode === 'ring') { harmonic = 1; harmonicWay = 1; harmonicAt = now; } else if (spineMode === 'ring') { harmonicWay = 0; harmonic = 0; } spineMode = mode; } if (S && S.shed >= 0 && oc[SNAKE] < 0) { harmonic = 8; harmonicWay = -1; harmonicAt = now; } oc[SNAKE] = S ? S.shed : -1;
    if (harmonicWay && now >= harmonicAt) { const h = harmonic; pluck(harmonicWay > 0 ? 'ring' : 'shed', five(0, 3) * h, 0.26 * Math.max(gain, 0.5) / Math.sqrt(h), 0, 6000, harmonicWay > 0 ? 2.2 : 0.7, 0.08, p.x, p.y, p.z); harmonic += harmonicWay; harmonicAt = now + (harmonicWay > 0 ? 0.5 : 0.17); if (harmonic > 8 || harmonic < 1) harmonicWay = 0; }      // biting its tail: the series fades in, one harmonic after the other. Shedding lets them go
    const on = touching && touching.part !== undefined, press = on ? clamp(touching.press || 0.4) : 0, deg = on ? clamp(touching.part / 15) * 10 : g < 5.3 ? 10 * g / 5.3 : 3 + oDeg[SNAKE], slow = 1 - Math.exp(-dt / 0.07); oa[SNAKE] += (deg - oa[SNAKE]) * slow; const moved = on ? hyp(touching.vx || 0, touching.vy || 0, touching.vz || 0) : 0;
    const hz = glide(oa[SNAKE], 3, on ? moved : 0.5) * Math.pow(2, wave * (on ? 0.25 : 1) * 2 / 12 * (calm ? 0.5 : 1)), bow = Math.max(0.16 + 0.6 * ss(0, 1.2, sp), on ? 0.45 + 0.4 * press + 0.3 * ss(0.05, 0.8, moved) : 0, g < 5.3 ? 0.7 : 0, (me.speak || 0) * 0.9), tight = S ? clamp(S.tight || 0) : 0;
    if (tap) { hit(CLICK, 'scale', hz, 0.20, touching.x, touching.y, touching.z); note('back', hz, press); }
    wish(id, hz, hz * (mode === 'ring' ? 2 : third < 1 ? 0.5 : joy > 0.3 ? 1.2 : 1.004), 0.40, 0.07 + 0.08 * press, (520 + 1900 * bow) * (1 - 0.3 * tight) * dark, 2, 0.44 * bow * gain * dim, on ? touching.x : p.x, on ? touching.y : p.y, on ? touching.z : p.z, held || touching ? 1 : 0);
  }
  /** 🌬️ Six reeds, one in each head. The wind of a hand decides which of them speak: a wave past it is a chord. */
  function hydra(o, me, p, id, gain, dim, dark, joy, g, tap, touching, held) {
    const B = o.c.bench, H = B && B.heads; if (!H) { wish(id, five(0, 3), five(3, 3), 0.4, 0.3, 900, 2, 0.25 * Math.max(me.stroke || 0, me.speak || 0) * gain * dim, p.x, p.y, p.z, held ? 1 : 0); return; }
    const S = B.S || null, talk = S ? S.talk : -1; if (S && S.pokedAt !== undefined && S.pokedAt !== oa[HYDRA]) { if (S.poked >= 0 && oSeen[HYDRA] > 1) { poked = S.poked; pokedAt = now; const h = H[poked]; hit(POP, 'poke', five(poked, 4), 0.55, h ? h.x : p.x, h ? h.y : p.y, h ? h.z : p.z); } oa[HYDRA] = S.pokedAt; } oSeen[HYDRA] = 2;
    const shy = poked >= 0 && now - pokedAt < 2.8, age = me.t < 3 ? me.t : 3; let blown = 0;      // new born, its throats open one after the other, and one hears how many there are
    for (let k = 0; k < 6 && k < H.length; k++) {
      const h = H[k], r = reeds[k], air = clamp((h.be || 0) / 1.2), sing = (me.speak || 0) * (k === talk ? 0.75 * oSpeak[HYDRA] + 0.2 : 0.10), x = h.x === h.x ? h.x : p.x, y = h.y, z = h.z; let a = Math.max(Math.pow(air, 0.8), sing, 0.45 * (me.squeeze || 0), 0.34 * (me.stroke || 0), h.pull ? 0.3 * clamp(h.pull) : 0, age < 3 ? 0.55 * ss(0.2 * k, 0.2 * k + 0.3, age) * ss(2.9, 1.6, age) : 0); if (shy && k === poked) a = 0; a *= dim * Math.max(gain, air > 0.05 ? 0.8 : 0); blown = Math.max(blown, air);
      r.level += (a - r.level) * (1 - Math.exp(-dt / (a > r.level ? (calm ? 0.12 : 0.05) : 0.16))); const deg = k + (shy ? 1 : 0) + (k === talk ? oDeg[HYDRA] : 0) + (g < 1.2 ? 2 * ss(0, 1.2, g) : 0), hz = glide(deg, 3, 0.3) * (joy > 0.6 && k === 4 && !shy ? 1 : 1), cut = (500 + 2100 * r.level) * dark;
      if (!r.id && r.level > 0.05) { r.id = V.hold(V.THINGS, hz, 0.62, 3, cut, 0.9, x, y, z) || 0; if (r.id) { note('reed', hz, r.level); r.sent = -1; r.at = now; r.low = 0; } }
      if (r.id) { if (Math.abs(r.level - r.sent) > 0.015 + 0.03 * r.level || Math.abs(hz / r.hz - 1) > 0.002 || now - r.at > 2.5) { if (now - r.at > 0.03) { V.bend(r.id, hz, Math.max(0.0001, r.level), cut); r.sent = r.level; r.hz = hz; r.at = now; } } r.low = r.level < 0.03 ? r.low + dt : 0; if (r.low > 0.3) { V.free(r.id); r.id = 0; } } else r.hz = hz;
      if (h.tornAt !== undefined) { if (r.torn === r.torn && h.tornAt > r.torn) pluck('petal', five(k, 4), 0.45, 1, 3000, 0.32, 0.004, x, y, z); r.torn = h.tornAt; }
    }
    if (B.free) { let n = 0; for (let k = 0; k < B.free.length; k++) if (B.free[k].on) n++; if (seeds >= 0 && n > seeds && now - jawAt > 0.09) { jawAt = now; hit(WHISTLE, 'seed', five((Math.random() * 5) | 0, 6), 0.30, p.x, p.y, p.z); } seeds = n; }
    if (S && S.glow !== undefined) { if (S.glow > belly + 0.3 && g < 6) pluck('belly', five(0, 2), 0.34, 0, 500, 0.9, 0.03, p.x, p.y, p.z); belly = S.glow; }
    if (B.bub && B.bub.pop !== undefined) { if (B.bub.pop >= 0 && bubPop < 0) hit(DROP, 'bubble-pop', five(0, 4), 0.5, p.x, p.y, p.z); bubPop = B.bub.pop; }
    if (tap && !(shy && now - pokedAt < 0.05)) hit(GOO, 'hydra', five(1, 3), 0.20 + 0.2 * (touching.press || 0), touching.x, touching.y, touching.z);
    wish(id, five(0, 4), five(3, 4), 0.4, 1, 700 + 1500 * blown, 0.8, 0.10 * blown * dim, p.x, p.y, p.z, touching || held ? 1 : 0);      // the air itself, under the reeds
  }
  function hush6() { for (const r of reeds) if (r.id) { V.free(r.id); r.id = 0; r.level = 0; } }

  // ═══════════════════════════════════════════════════════════════ 🎨 paint in the air ═══
  /** A filament that sings: how high the brush is, how fast it goes, which colour it has. The first lights in the list are the brushes, what trails behind them comes after. */
  function paint() {
    const air = kit.air, L = air && air.lights; let n = 0; if (air && air.painting && L) { const most = kit.presenting() ? (air.mine[0] ? 1 : 0) + (air.mine[1] ? 1 : 0) : 1; while (n < most && n < L.length && L[n].w >= 0.6) n++; }
    let used_ = 0; for (let k = 0; k < 3; k++) { const s = strokes[k]; if (!s.on) continue; let at = -1, best = 0.6; for (let i = 0; i < n; i++) { if (used_ >> i & 1) continue; const d = hyp(L[i].x - s.x, L[i].y - s.y, L[i].z - s.z); if (d < best) { best = d; at = i; } } if (at < 0) { s.on = false; s.gone = now; s.echo = s.len > 0.12 ? 2 : 0; s.wait = 0.21; s.vel = 0.10 + 0.16 * ss(0.1, 1.6, s.v); note('stroke-end', s.hz, s.v); } else { used_ |= 1 << at; s.at = at; } }
    for (let i = 0; i < n; i++) if (!(used_ >> i & 1)) for (let k = 0; k < 3; k++) { const s = strokes[k]; if (s.on) continue; s.on = true; s.at = i; s.x = L[i].x; s.y = L[i].y; s.z = L[i].z; s.v = 0; s.len = 0; s.echo = 0; s.hz = 0; folds = foldOf(air); break; }
    const voices = folds > 3 ? 2 : 1;
    for (let k = 0; k < 3; k++) {
      const s = strokes[k], id = PAINT + k; if (s.on) {
        const l = L[s.at], v = hyp(l.x - s.x, l.y - s.y, l.z - s.z) / dt; s.v += (Math.min(v, 6) - s.v) * (1 - Math.exp(-dt / 0.06)); s.x = l.x; s.y = l.y; s.z = l.z; s.len += dt; s.hue = l.hue - Math.floor(l.hue); const d = clamp((l.y - eyeY + 0.75) / 0.85, -0.1, 1.15) * 10, want = glide(d, 3, s.v * 0.7), first = !s.hz; s.hz = first ? want : s.hz + (want - s.hz) * (1 - Math.exp(-dt / 0.035)); if (first) note('stroke', want, 1);
        // colour is timbre: which partner sings along, and how far the filter opens. Cyan nearly a pure tone, magenta a warm pair, violet hollow, rose gold bright
        const h = s.hue, warm = Math.max(0, 1 - Math.abs(h - 0.12) * 5), hollow = Math.max(0, 1 - Math.abs(h - 0.40) * 5), pure = Math.max(0, 1 - Math.abs(h - 0.62) * 5), bright = ss(0.02, 2.4, s.v), fold = folds === 3 ? 1.5 : folds > 1 ? 2 : 0;
        wish(id, s.hz, s.hz * (fold || (warm > 0.3 ? 1.008 : hollow > 0.3 ? 1.5 : 2)), fold ? 0.5 : pure > 0.3 ? 0.08 : 0.42, 0.04 + 0.12 * bright, s.hz * (1.6 + (pure > 0.3 ? 1.5 : 5) * bright), 1.6, 0.13 + 0.30 * bright, s.x, s.y, s.z, 1);
        if (voices > 1 && k < 2 && !strokes[2].on) wish(PAINT + 2, s.hz * 1.5, s.hz * 3, 0.35, 0.05, s.hz * (3 + 4 * bright), 1.4, 0.06 + 0.14 * bright, s.x, s.y, s.z, 1);
      } else { if (!(voices > 1 && k === 2 && (strokes[0].on || strokes[1].on))) W[id * 11 + 6] = 0; if (s.echo) { s.wait -= dt; if (s.wait <= 0) { pluck('paint-echo', s.hz || five(0, 4), s.vel * (s.echo === 2 ? 1 : 0.45), 1, 2200, 0.34, 0.02, s.x, s.y, s.z); s.echo--; s.wait = 0.24; } } }
    }
  }
  /** How often the figure repeats itself. Looked up when a stroke begins: `bench` makes a new object each time it is asked. */
  let folds = 0; const foldOf = (air) => { const f = air.fold !== undefined ? air.fold : air.bench ? air.bench.fold : 0; return typeof f === 'number' ? Math.abs(f) : 0; };

  // ═══════════════════════════════════════════════════════════════ 🌊 the goo itself ═══
  /** Where on a plane is which note: ten steps along its longer side, over two octaves. */
  const place = (s, x, z) => clamp(Math.floor((s.hx >= s.hz ? x / s.hx * 0.5 + 0.5 : z / s.hz * 0.5 + 0.5) * 10), 0, 9), across = (s, x, z) => clamp(s.hx >= s.hz ? z / s.hz * 0.5 + 0.5 : x / s.hx * 0.5 + 0.5);
  const covered = (s, x, z) => { const m = kit.mods.instruments; return !!(m && m.covers && m.covers(s, x, z)); };
  const at = new kit.THREE.Vector3(), slotOf = (slot) => { const l = kit.room.surfaces; for (let i = 0; i < l.length; i++) if (l[i].slot === slot) return l[i]; return null; };
  // 🌈 what the walls are covered with decides how they answer. Bare: a dull knock at half the level. Film: a short glassy crinkle, higher where the hand is higher. Splats: a brush. Nothing wet anywhere but in the goo
  const cover = () => (kit.base ? kit.base() : 'goo');
  function drum(s, x, z, vel, what) {
    const c = cover(); if (c !== 'goo') { const d = place(s, x, z); kit.outOf(s, x, 0, z, at); if (c === 'calm') hit(WOOD, what, 0, vel * 0.34, at.x, at.y, at.z, 0, 0.62 + 0.03 * d); else if (c === 'rainbow') { hit(CRACK, what, 0, vel * 0.42, at.x, at.y, at.z, 0, d > 4 ? 1.9 : 1.45); hit(GEM_, what, five(d, 5), vel * 0.20, at.x, at.y, at.z); } else hit(FLUTTER, what, 0, vel * 0.46, at.x, at.y, at.z, 0, 0.66 + 0.03 * d); return; }
    const d = place(s, x, z), w = across(s, x, z), hz = five(d, 3); kit.outOf(s, x, 0, z, at); hit(GOO, what, hz, vel, at.x, at.y, at.z); if (what === 'tap' && V.things && strikes < 8) { strikes++; V.pluck(V.DRY, hz, clamp(vel * 1.5), 1, 2400, 0.60, 0.004, at.x, at.y, at.z, 0); } /* what the own finger strikes is an instrument, and as loud as one */ pluck(what + '', hz * 2, vel * 0.34 * w, 1, 900 + 4200 * w, 0.10, 0.003, at.x, at.y, at.z);
  }      // across it: from dull to bright
  function surfaces() {
    const skins = kit.skins, G = kit.G, rings = kit.env && kit.env.rings, xr = kit.presenting(), pulse = !!(kit.sub && kit.sub.running), T1 = kit.toys && kit.toys.hits, T2 = kit.oracles && kit.oracles.hits; let taps = 0, mineN = 0; const goo = cover() === 'goo', dry = goo ? 1 : 0.4;
    for (let i = 0; i < 2; i++) { const k = skins[i], h = kit.hands[i], ghost = !h || !h.live || h.kind === 'bones'; if (!k || !k.tips) continue; for (let f = 0; f < 5; f++) { const q = k.tips[f], a = i * 5 + f, r = q.rest || 0; if (r > tips[a] + 0.01 && k.s && !ghost && kit.hold[i]) mineN++; else if (r > tips[a] + 0.01 && k.s && !ghost) { let rung = false; if (rings) for (let n = 0; n < rings.length; n++) if (rings[n].slot === k.s.slot && Math.abs(rings[n].x - q.x) < 0.002 && Math.abs(rings[n].z - q.z) < 0.002) rung = true;
      if (!covered(k.s, q.x, q.z)) { const j = kit.TIPS[f] * 3, v = hyp(h.v[j], h.v[j + 1], h.v[j + 2]); if (rung || !rings) { drum(k.s, q.x, q.z, clamp(0.30 + 0.55 * v), 'tap'); mineN++; palms[i].tap = now; } else { kit.outOf(k.s, q.x, 0, q.z, at); hit(TICK, 'bead', 0, 0.10, at.x, at.y, at.z, 0, 0.75); } } } tips[a] = r; } }
    if (rings) for (let n = 0; n < rings.length && taps < 3; n++) { const o = rings[n]; if (T1 && T1.indexOf(o) >= 0 || T2 && T2.indexOf(o) >= 0) continue; const own = !xr && (Math.abs(o.amp - 0.8) < 1e-4 || Math.abs(o.amp - 0.096) < 1e-4); if (!own && (pulse || mineN)) continue;      // while the pulse runs it rings the planes itself, and it has its own voice
      let twice = false; for (let m = 0; m < n; m++) if (rings[m].slot === o.slot && rings[m].x === o.x && rings[m].z === o.z) twice = true; const s = twice ? null : slotOf(o.slot); if (!s || covered(s, o.x, o.z)) continue; taps++; drum(s, o.x, o.z, own ? 0.65 : 0.10 + 0.22 * clamp(o.amp), own ? 'tap' : 'far-tap'); }
    // 🫠 a palm in it: a low wet tone, and the rub of the skin. A finger that is drawn through it glides over the same ten steps
    for (let i = 0; i < 2; i++) {
      const k = skins[i], q = palms[i], id = PALM + i, h = kit.hands[i], s = k && k.s, idle = !s || !h || !h.live || h.kind === 'bones' || kit.hold[i] || play_ && (play_.toysHold[i] || play_.oraclesHold && play_.oraclesHold[i]) || covered(s, k.x, k.z), press = idle ? 0 : k.press || 0, v = idle ? 0 : Math.sqrt((k.vx || 0) ** 2 + (k.vz || 0) ** 2); q.speed += (v - q.speed) * (1 - Math.exp(-dt / 0.05));
      let tx = NAN, tz = 0, f0 = -1; if (!idle && press < 0.25 && xr) for (let f = 0; f < 5; f++) { const p = k.tips[f]; if (p && p.d < 0.022 && p.d > -0.09) { tx = p.x; tz = p.z; f0 = f; break; } }
      if (f0 >= 0) { const j = kit.TIPS[f0] * 3, w = hyp(h.v[j], h.v[j + 1], h.v[j + 2]); q.speed += (w - q.speed) * 0.2; const d = clamp((s.hx >= s.hz ? tx / s.hx : tz / s.hz) * 0.5 + 0.5) * 9.99, hz = glide(d - 0.5, 3, q.speed); kit.outOf(s, tx, 0, tz, at); wish(id, hz, hz * 2, 0.15, 0.22, hz * (1.8 + 4 * ss(0.05, 1, q.speed)), 2, 0.34 * dry * ss(0.03, 0.7, q.speed), at.x, at.y, at.z, 1); }
      else if (press > 0.02) { const wall = s.kind === 'wall', oct = wall ? 3 : 2, deg = s.kind === 'table' ? 3 : 0, rub = ss(0.05, 0.9, q.speed), hz = five(deg, oct); kit.outOf(s, k.x, 0, k.z, at); wish(id, hz, hz * 1.5 + 2.2 * (G.flow || 0), 0.3 + 0.2 * (G.flow || 0), 0.10 + 0.40 * rub, 260 + 1500 * rub + 200 * press, 2.4, (goo ? 0.13 * press + 0.24 * rub * Math.min(1, press * 2) : 0.10 * rub * Math.min(1, press * 2)), at.x, at.y, at.z, 1); }
      else { const near = idle ? 0 : (k.near || 0) * ss(0.02, 0.5, q.speed); if (near > 0.2 && goo) { kit.outOf(s, k.x, 0, k.z, at); wish(id, five(0, 6), five(3, 6), 0.5, 0.92, 2600 + 1800 * near, 1.4, 0.055 * near, at.x, at.y, at.z, 0); } else W[id * 11 + 6] = 0; }
      if (q.press > 0.35) q.hum = 1; if (q.hum && press < 0.08) { q.hum = 0; if (s && !idle && goo) { kit.outOf(s, k.x, 0, k.z, at); hit(SUCK, 'lift', 0, 0.20, at.x, at.y, at.z, 0, 0.85); } } q.press = press;
      // 📌 charging a pin: it climbs, and lands on the note that place has
      const c = idle ? 0 : clamp((k.hold || 0) / 0.8), pid = PIN + i; if (c > 0.05 && !k.pinned) { q.deg = place(s, k.x, k.z); const hz = glide(q.deg - 5 * (1 - c), 3, 0.5); kit.outOf(s, k.x, 0, k.z, at); wish(pid, hz, hz * 2, 0.3, 0.05, hz * (1.5 + 3 * c), 2, 0.30 * c, at.x, at.y, at.z, 1); } else W[pid * 11 + 6] = 0;
    }
  }
  /** Pins that open, let go, and glow when a hand comes by; windows; the gestures of the swarm. */
  function room() {
    const P = kit.room.pins, G = kit.G, g = gesture, hands = kit.hands, c = cover(), goo = c === 'goo'; if (P) { let byes = 0, lately = null; for (let i = 0; i < P.length; i++) if (P[i].bye) { byes++; lately = P[i]; }
      const open = P.length - byes; if (g.pins >= 0) { if (open > g.pins && open - g.pins < 2) { const p = P[P.length - 1]; if (p && p.p && closest(p.p) < 0.5) { const d = degree(p); for (let k = 0; k < 3; k++) pluck('pin', five(d + 2 * k, 3), 0.34 - 0.06 * k, 1, 2200, 1.3, 0.02, p.p.x, p.p.y, p.p.z, k * 0.055); } } else if (byes > g.byes && lately && lately.p && closest(lately.p) < 0.6) { const d = degree(lately); pluck('unpin', five(d, 3), 0.30, 1, 1500, 0.30, 0.01, lately.p.x, lately.p.y, lately.p.z); pluck('unpin', five(d - 2, 3), 0.26, 1, 1100, 0.5, 0.01, lately.p.x, lately.p.y, lately.p.z, 0.12); } } g.pins = open; g.byes = byes;
      for (let i = 0; i < 2; i++) { const h = hands[i], q = palms[i]; let near = -1, best = 0.14; if (h && h.live && h.kind !== 'bones' && !kit.hold[i]) for (let k = 0; k < P.length && k < 16; k++) { const p = P[k].p; if (!p || P[k].bye) continue; const d = hyp(p.x - h.palm.x, p.y - h.palm.y, p.z - h.palm.z); if (d < (k === q.near ? 0.20 : best)) { best = d; near = k; } } if (near >= 0 && near !== q.near && !(skinsHold(i) > 0.05)) { const p = P[near]; pluck('pin-near', five(degree(p), 3), 0.13, 0, 1500, 0.7, 0.05, p.p.x, p.p.y, p.p.z); } q.near = near; } }
    // 🪟 a window opens: an airy fifth that rises with it
    const O = kit.wins && kit.wins.panes; let rate = 0, k0 = 0, who = null; if (O) for (let i = 0; i < O.length && i < 8; i++) { const r = (O[i].k - pane[i]) / dt; pane[i] = O[i].k; if (Math.abs(r) > Math.abs(rate) && Math.abs(r) < 30) { rate = r; k0 = O[i].k; who = O[i]; } } if (O) for (let i = O.length; i < 8; i++) pane[i] = 0;
    if (who && Math.abs(rate) > 0.08) { const m = who.mesh && who.mesh.matrixWorld ? who.mesh.matrixWorld.elements : null, hz = five(0, 4) * Math.pow(2, clamp(k0) - 1); wish(PANE, hz, hz * 1.5, 0.5, 0.42, 700 + 2200 * clamp(k0), 1.2, 0.24 * ss(0.05, 1.2, Math.abs(rate)), m ? m[12] : NAN, m ? m[13] : 0, m ? m[14] : 0, 0); } else W[PANE * 11 + 6] = 0;
    // 🕷️ the thread between two hands: one string, an octave long
    const both = hands[0] && hands[1] && hands[0].live && hands[1].live && hands[0].kind !== 'bones', a = both ? hands[0].palm : null, b = both ? hands[1].palm : null, strand = both && goo ? G.strand || 0 : 0, tight = clamp(G.tight || 0), mx = both ? (a.x + b.x) / 2 : NAN, my = both ? (a.y + b.y) / 2 : 0, mz = both ? (a.z + b.z) / 2 : 0;
    if (strand > 0.05) { const hz = glide(5 * tight, 3, Math.abs(tight - g.tight) / dt); wish(STRAND, hz, hz * 1.003, 0.5, 0.05, 500 + 1800 * tight, 2.4, 0.30 * strand * (0.35 + 0.65 * tight), mx, my, mz, 1); } else W[STRAND * 11 + 6] = 0;
    if (g.strand > 0.4 && strand < g.strand - 0.02 && g.tight > 0.86 && !g.snapped) { g.snapped = 1; hit(CLICK, 'snap', 0, 0.55, mx, my, mz, 0, 1.8); pluck('snap', five(0, 5), 0.34, 2, 5200, 0.22, 0.002, mx, my, mz); } if (strand > 0.6 && tight < 0.8 || strand < 0.05) g.snapped = 0; g.strand = strand; g.tight = tight;
    // ⛲ what was held in the hands goes up, a hand is flung, two hands meet
    const load = G.load ? Math.max(G.load[0] || 0, G.load[1] || 0) : 0; if (g.load > 0.18 && load < 0.05 && both && goo && !kit.hold[0] && !kit.hold[1]) { g.run = 0; g.runN = 0; g.x = mx; g.y = my; g.z = mz; } g.load = load; if (g.runN < 7 && g.run < 2) { g.run += dt; if (g.run >= g.runN * 0.06) { pluck('fountain', five(g.runN, 4), 0.24, 0, 4000, 0.30, 0.006, g.x, g.y + 0.05 * g.runN, g.z); g.runN++; } }
    for (let i = 0; i < 2; i++) { const h = hands[i], q = palms[i], v = h && h.live && h.kind && h.kind !== 'bones' && !kit.hold[i] && !(play_ && (play_.toysHold[i] || play_.oraclesHold && play_.oraclesHold[i])) && !(kit.air && kit.air.mine[i]) ? h.speed : 0; if (goo && v > 1.5 && q.v <= 1.5 && now - (q.flung || -9) > 0.34 && (!kit.skins[i] || !(kit.skins[i].near > 0.3))) { q.flung = now; hit(FLUTTER, 'splash', 0, 0.26 + 0.22 * ss(1.5, 4, v), h.palm.x, h.palm.y, h.palm.z, 0, 0.8 + 0.5 * Math.random()); } q.v = v; }
    // other walls: one low soft note. Another mood of the goo: three
    if (g.cover !== null && c !== g.cover) pluck('cover', five(0, 2), 0.18, 0, 900, 1.6, 0.08, NAN, 0, 0);
    const m = kit.mode(); if (goo && g.cover === c && g.mode !== null && m !== g.mode) for (let k = 0; k < 3; k++) pluck('mode', five((((+m || 0) * 2) % 5 + 5) % 5 + 2 * k, 3), 0.24, 1, 1700, 1.1, 0.03, mx, my, mz, k * 0.02); g.mode = m; g.cover = c;
    // 🕳️ the mouth in the goo: one low voice that slides down two octaves while it opens, and up again when it lets go
    const vore = G.vore || 0, dv = Math.abs(vore - g.vore) / dt; g.vore = vore; wish(MAW, five(0, 4) * Math.pow(2, -2 * ss(0.02, 0.9, vore)), five(3, 4) * Math.pow(2, -2 * ss(0.02, 0.9, vore)), 0.35, 0.22, 900 - 600 * vore, 2, vore > 0.02 ? 0.10 * vore + 0.26 * ss(0.05, 0.8, dv) : 0, NAN, 0, 0, 0);
  }
  const skinsHold = (i) => (kit.skins[i] && kit.skins[i].hold) || 0;
  const closest = (p) => { let best = 9; for (let i = 0; i < 2; i++) { const h = kit.hands[i]; if (h && h.live && h.kind !== 'bones') best = Math.min(best, hyp(h.palm.x - p.x, h.palm.y - p.y, h.palm.z - p.z)); } return kit.presenting() ? best : 0; };
  const degree = (p) => { if (p.s) { kit.local(p.s, p.p, at); return place(p.s, at.x, at.z); } return Math.floor(((p.seed || 0) % 1) * 5); };

  // ═══════════════════════════════════════════════════════════════ ♾️ one frame ═══
  let play_ = null;
  const ON = (v) => !(v === false || v === 0 || v === '0');
  function step(d, t, play) {
    V = kit.mods.voice; if (!V || !V.on) { if (!shut) { shut = true; clear(false); seen.fill(0); oSeen.fill(0); } return; }
    const began = performance.now(); bake(V); now = t; dt = clamp(d || 0.014, 0.002, 0.04); play_ = play || null; strikes = 0; calm = !!kit.calm();
    if ((asked -= dt) <= 0) { asked = 0.4; const on = V.things !== undefined ? !!V.things : ON(kit.store.get('toysound')); if (on !== things) { things = on; if (!on) { clear(true); seen.fill(0); oSeen.fill(0); } } } if (!things) return;      // the bead Things, looked up now and then: the store is slow
    if (V.era !== era) { clear(false); era = V.era; } shut = false;
    // tokens: at most 14 pearl ticks, 30 clicks, 8 bubbles, 12 suckers a second, however wild it gets
    ticks = Math.min(6, ticks + dt * 14); clicks = Math.min(4, clicks + dt * 30); bubbles = Math.min(2, bubbles + dt * 8); pops = Math.min(3, pops + dt * 12); const e = kit.me && kit.me.eye || kit.camera.position; eyeY = e && e.y === e.y && e.y ? e.y : 1.6;
    // After Stop only one thing still goes on: watching whether the visitor's own hand takes or strikes something. If it does, that thing is heard, in this very frame
    const quiet = V.hushed; toys(play, quiet); creatures(play, quiet); if (V.hushed) { used = 0; cost += (performance.now() - began - cost) * 0.05; return; }
    chest(); paint(); surfaces(); room(); deal(); cost += (performance.now() - began - cost) * 0.05;
  }
  return {
    step,
    /** The baked sounds are asked for before the first strike, not at it. */
    warm() { bake(kit.mods.voice); return Promise.resolve(true); },
    get cost() { return cost; }, get active() { return used > 0; },
    bench: { get log() { const o = [], n = Math.min(64, logN); for (let i = logN - n; i < logN; i++) o.push(LOG[i & 63].slice()); return o; }, streams: () => { let n = 0; for (const c of slots) if (c.s) n++; return n; }, reeds: () => { let n = 0; for (const r of reeds) if (r.id) n++; return n; }, who: () => slots.map((c) => [c.who, c.who >= 0 ? +level[c.who].toFixed(3) : 0]), wish: (id) => Array.from(W.subarray(id * 11, id * 11 + 11)), BAKE }
  };
}
