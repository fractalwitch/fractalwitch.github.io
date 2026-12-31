/** 🥁 Follow the music: what the page itself plays is listened to, its beat is found, and pictures, goo and creatures move with it.
 *
 *    makeBeat(kit) -> { on, bpm, sure, pos, phase, bass, mid, high, follow, lift, sway, lead, from, step, breath, flow, menu, ... }
 *
 *  on, bpm, sure      something is followed · its tempo, 0 when not known · 0..1, under 0.5 only the loudness counts
 *  pos, phase         beats since a bar began, on everybody's clock, NaN when not sure · pos % 1, 0 is on the beat
 *  bass, mid, high    0..1, eased
 *  follow, lift, sway what goes into `play`: how much of all this counts now · a soft hill, highest on the beat · -1..1 over four beats
 *  lead               { bpm, pos } while the clock of js/voice.js should lean on the music, else null
 *  from               'loops' | 'movie' | 'tab' | 'keys' | 'room' | ''
 *  step(dt, t, play)  once a frame, before the others ask. It writes `uBeat` of every picture that hangs or lies on a wall as paint, and the pace of every GIF
 *  breath(x)          the breath of the room with the music in it · flow(id): how fast a pattern with that answer drifts
 *  strength, setStrength(0..3)      Off, Soft, More, Most
 *  all, setAll(id), answer(o), setAnswer(o, id)      how pictures answer: ANSWERS below. '' for one picture: like all
 *  hear(q, m)         another device's word · quiet(): Stop · menu('follow' | 'answer'): the rows of its two pages · note: the line under them
 *  cost, tale         ms a frame · the last 24 things that happened, for whoever has to find out later
 *
 *  It listens to nothing but the page's own two sound desks, before any volume, and makes no sound. No microphone. To the others in the room goes: tempo, beat and three loudness numbers, four times a second.
 *  Nothing here is light: no brightness is taken from the music. The pulse always goes before it.
 */
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), ss = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2, N = 2048, fin = Number.isFinite;

// ═══════════════════════════════════════════════════════════════ 🔎 the beat ═══
/** Twenty bands, how much each has grown since the last look, eight seconds of that. Once a second: which spacing repeats best? Three answers in a row have to agree before it is sure, and then it holds on through a break.
 *  A song slower than 70 or faster than 140 is taken at double or half: for whoever dances that is the same song. */
export function makeFinder(sr = 48000) {
  const HZ = 50, LEN = 400, ring = new Float32Array(LEN), flat = new Float32Array(LEN), acf = new Float32Array(180), BANDS = 20, was = new Float32Array(BANDS), edge = new Uint16Array(BANDS + 1), C = 141, score = new Float32Array(C), sorted = new Float32Array(C);
  for (let i = 0; i <= BANDS; i++) edge[i] = Math.max(i + 1, Math.round(35 * Math.pow(9000 / 35, i / BANDS) * N / sr)); for (let i = 1; i <= BANDS; i++) if (edge[i] <= edge[i - 1]) edge[i] = edge[i - 1] + 1;
  const S = { bpm: 0, t0: 0, sure: 0, on: false, conf: 0, sharp: 0, cand: 0, same: 0, bad: 0 }; let top = 0, last = 0, mean = 0, thinkAt = 0, began = 0, job = -1, t0 = 0;
  const at = (lag) => { const i = lag | 0, f = lag - i; return acf[i] + (acf[i + 1] - acf[i]) * f; };
  function hear(t, b) {      // t: the middle of what was heard
    if (!began) { began = last = t; thinkAt = t + 1; top = Math.floor(t * HZ); }
    let flux = 0; for (let k = 0; k < BANDS; k++) { let s = 0; const e = edge[k + 1]; for (let i = edge[k]; i < e; i++) s += b[i]; s /= e - edge[k]; const d = s - was[k]; if (d > 4) flux += (d - 4) * (k < 6 ? 2 : 1); was[k] = s; }
    const dt = Math.min(0.2, t - last); last = t; mean += (flux - mean) * (1 - Math.exp(-dt / 0.5)); const o = Math.min(300, Math.max(0, flux - mean)), n = Math.floor(t * HZ); if (n - top > LEN) top = n - LEN; for (let i = top + 1; i <= n; i++) ring[i % LEN] = o * (n - top > 1 ? 0.8 : 1); if (n === top) ring[n % LEN] = Math.max(ring[n % LEN], o); top = Math.max(top, n);
    if (job < 0 && t > thinkAt) { thinkAt = t + 1; job = 0; t0 = top; let m = 0; for (let i = 0; i < LEN; i++) { flat[i] = ring[(t0 + 1 + i) % LEN]; m += flat[i]; } m /= LEN; for (let i = 0; i < LEN; i++) flat[i] -= m; } else if (job >= 0) think(t);
  }
  /** Twelve small pieces, one in each look: no frame carries all of it */
  function think(t) {
    if (job < 10) { for (let l = job * 18; l < job * 18 + 18; l++) { let s = 0; for (let i = l; i < LEN; i++) s += flat[i] * flat[i - l]; acf[l] = s / (LEN - l) * LEN; } job++; return; }
    if (job === 10) { const z = acf[0] || 1; let best = 0; for (let c = 0; c < C; c++) { const bpm = 70 * Math.pow(2, c / C), lag = 60 * HZ / bpm, pull = Math.exp(-0.5 * (Math.log2(bpm / 105) / 0.6) ** 2); score[c] = (0.5 * at(lag) + 0.3 * at(lag * 2) + 0.2 * (lag * 4 < 178 ? at(lag * 4) : at(lag * 3))) / z * (0.6 + 0.4 * pull); if (score[c] > score[best]) best = c; } sorted.set(score); sorted.sort(); S.conf = score[best]; S.sharp = score[best] - sorted[C >> 1]; S.best = best; job = 11; return; }
    job = -1; const c = S.best, a = score[Math.max(0, c - 1)], b = score[c], d = score[Math.min(C - 1, c + 1)], den = a - 2 * b + d, off = Math.abs(den) > 1e-6 ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - d) / den)) : 0, bpm = 70 * Math.pow(2, (c + off) / C), good = acf[0] > 4e5 && S.conf > 0.26 && S.sharp > 0.17 && t - began > 4;
    if (good && Math.abs(Math.log2(bpm / S.cand)) < 0.035) S.same++; else { S.same = good ? 1 : 0; S.cand = good ? bpm : S.cand; } if (good) S.cand += (bpm - S.cand) * 0.4;
    if (S.on) { const fits = good && Math.abs(Math.log2(bpm / S.bpm)) < 0.035, close = Math.abs(Math.log2(S.cand / S.bpm)) < 0.14; S.bad = fits ? 0 : S.bad + 1; if (S.bad > (close ? 11 : 6) || !fits && S.same > (close ? 9 : 4)) S.on = false; /* less than a tenth away is more often a line that caught up, too fast for some seconds, than another song: the old beat waits longer, and is not sure meanwhile */ } if (!S.on && S.same >= 3) { S.on = true; S.bad = 0; S.bpm = S.cand; phase(true); } else if (S.on && S.bad === 0) phase(false);
    S.sure += ((S.on ? Math.max(0, 1 - S.bad / 8) : 0) - S.sure) * 0.45;
  }
  /** Where the beats fall: the comb of that tempo which catches most. And from its slow drift the tempo itself, far finer than the grid could say */
  function phase(first) {
    const per = 60 / S.bpm, end = t0 / HZ, K = 32; let sx = 0, sy = 0, best = -1e9, bk = 0; const bin = new Float32Array(K);
    for (let i = 0; i < LEN; i++) { const t = (t0 - LEN + 1 + i) / HZ, p = ((t - S.t0) / per % 1 + 1) % 1; bin[p * K | 0] += Math.max(0, flat[i]) * (0.4 + 0.6 * i / LEN); }
    for (let k = 0; k < K; k++) { const v = bin[k] + 0.7 * (bin[(k + 1) % K] + bin[(k + K - 1) % K]) + 0.3 * bin[(k + (K >> 1)) % K] * 0; if (v > best) { best = v; bk = k; } } for (let j = -2; j <= 2; j++) { const v = bin[(bk + j + K) % K]; sx += v; sy += v * j; }
    let e = (bk + 0.5 + (sx ? sy / sx : 0)) / K; if (e > 0.5) e -= 1; S.err = e; if (first) { S.t0 += e * per; return; }
    if (Math.abs(e) > 0.3) { S.far = (S.far || 0) + 1; if (S.far > 5) { S.t0 += e * per; S.far = 0; } return; } S.far = 0; const now = end, k = Math.round((now - S.t0) / per); const anchor = S.t0 + k * per + e * per * 0.35; S.bpm *= 1 - Math.max(-0.004, Math.min(0.004, e * 0.03)); S.t0 = anchor;
  }
  /** What is heard was moved by `d` seconds, at the time `when`: a film that started over, or somebody leapt in it. The beat goes along with it, and so do the old eight seconds, by less than half a beat: then all of them say the same place again. While no beat is known they are forgotten instead */
  function moved(d, when) {
    if (!began) return; if (job >= 0) { job = -1; thinkAt = last + 0.4; } const b = S.on ? S.bpm : S.same ? S.cand : 0, per = b ? 60 / b : 0, n = b ? Math.round((d - Math.round(d / per) * per) * HZ) : LEN * 2, cut = Math.min(top, Math.floor(when * HZ)), old = ring.slice(), from = top - LEN; S.t0 += d; S.far = 0;
    for (let i = Math.max(from + 1, 0); i <= cut; i++) { const k = i - n; ring[i % LEN] = k > from && k >= 0 && k <= cut ? old[k % LEN] : 0; }
  }
  return { hear, moved, S, get job() { return job; } };
}

export const ANSWERS = [
  ['as', 'As it is', 'It stays as it is', '#7A3BFF', 'M4 5h16v14H4z'],
  ['time', 'In time', 'A GIF moves in step', '#12D4FF', 'M12 4a8.500 8.500 0 1 0 .1 0M12 7.500V13l4 2.500'],
  ['breathe', 'Breathe', 'It grows with the bass', '#FF12A8', 'M8.500 8.500h7v7h-7zM4 4l2.500 2.500M20 4l-2.500 2.500M4 20l2.500-2.500M20 20l-2.500-2.500'],
  ['turn', 'Turn', 'It rocks over four beats', '#FF7A52', 'M6.500 8.500l10-3 2.500 9.500-10 3zM4 12.500a8.500 8.500 0 0 0 3 6M20.500 11a8.500 8.500 0 0 0-3.500-6'],
  ['fold', 'Fold', 'A mirror slides through it', '#B04BFF', 'M12 3v18M9.500 6L4 8.500v8L9.500 19M14.500 6L20 8.500v8L14.500 19'],
  ['colour', 'Colour', 'The high notes move its colours', '#FF3CC0', 'M12 3.500c3.500 4.500 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.500 5.500-10zM9.500 14a2.500 2.500 0 0 0 2.500 2.500'],
].map(([id, word, does, hue, svg]) => ({ id, word, does, hue, svg })), IDS = new Set(ANSWERS.map((a) => a.id));
const LEVELS = [['off', 'Off', 0, '#7A3BFF', 'M6 6l12 12M18 6L6 18'], ['soft', 'Soft', 0.35, '#12D4FF', 'M4 10.500v3M8 9v6M12 7.500v9M16 9v6M20 10.500v3'], ['more', 'More', 0.65, '#B04BFF', 'M4 9.500v5M8 7v10M12 5v14M16 7v10M20 9.500v5'], ['most', 'Most', 1, '#FF12A8', 'M4 8v8M8 4.500v15M12 2.500v19M16 4.500v15M20 8v8']];
const LOOPS = [0.25, 0.5, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32], ROUND = 96, FASTEST = 1.25;      // how many beats one round of a GIF may last, a part of one for the very short ones. After 96 beats all of them begin together, so 96 is what the devices of a room agree on
const RING = [0, 0.10, 0.18, 0.28], FADE = 1, LONG = 1.5, SEEN = 0.018;      // what is drawn now is seen a frame later: so much ahead of the ear the pictures go

export function makeBeat(kit) {
  const clock = () => performance.now() / 1000, mod = (a, b) => ((a % b) + b) % b, near = (x, b = 1) => x - Math.round(x / b) * b, store = kit.store, tale = [], tell = (w) => { tale.push([Math.round(clock()), w]); if (tale.length > 24) tale.shift(); };
  let level = 1, all = 'time'; { const k = store.get('follow'); if (k && typeof k === 'object') { if (Number.isInteger(k.s) && k.s >= 0 && k.s <= 3) level = k.s; if (IDS.has(k.a)) all = k.a; } }
  const save = () => { store.set('follow', { s: level, a: all }); if (kit.changed) kit.changed(); };
  const line = () => (kit.beatNet ? kit.beatNet() : null);      // the room: a projected wall has it too, but only listens

  // what changes with every frame lives in one object of numbers: loose variables of this kind cost garbage at each write
  const S = { last: 0, look: 0, turn: 0, W: 0, dip: 1, sw: 0, P: 0, bpm: 0, off: 0, locked: 0, bar: -1, sent: -9, heardAt: -99, since: -99, stop: 0, cost: 0, hue: 0, drift: 0, slide: 0, amp: 0, rest: 99, stopT: 0, mine: 0, pulse: 0, follow: 0, lift: 0, sway: 0, sure: 0, said: 0, busy: 0 };
  const L3 = new Float64Array(3), raw = new Float64Array(3), top = new Float64Array(3).fill(60), low = new Float64Array(3), LATE = 32, late = new Float64Array(LATE * 4), told3 = new Float64Array(3); let lateN = 0;
  const bytes = new Uint8Array(N / 2); let from = '', tap = null, F = null, rate = 0, singer = null, bass = null, dead = false, lead = null; const leadO = { bpm: 0, pos: 0 }, goal = { ok: false, pos: 0, bpm: 0, label: 1 }, words = new Map(); let best = null;      // words: what the others said last

  // ═══════════════════════════════════════════════════════════════ 👂 what sounds ═══
  /** Four times a second: who plays? A loop knows its own beat, so it goes first. Then a movie or a tab that is heard, and before the loop if its beat was sure already, for then the loop has joined it. Then what hands play. A tab that is shared from here is heard past this page: its sound is only looked at. */
  function sources(now) {
    const V = kit.mods.voice, C = kit.mods.cinema, on = level > 0, was = from; singer = null; const m = on && C ? C.sings || null : null, music = on && V ? V.music || 0 : 0; let is = '', a = null;
    const sung = m && (from === 'movie' || from === 'tab') && S.locked && S.sure > 0.5; if (music === 2 && !sung) { is = 'loops'; a = V.tap; } else if (m) { is = m.kind === 'cast' ? 'tab' : 'movie'; a = C.tap; singer = m; } else if (music === 1) { is = 'keys'; a = V.tap; }
    if (is) S.stop = 0; if (C && C.ears) { const own = C.ears(on && !S.stop); if (!is && own) { is = 'tab'; a = C.tap; singer = own; S.mine = 1; } else S.mine = 0; }      // after Stop only what somebody starts anew is followed: the tab in the other window did not stop
    if (is === was && a === tap) return; if (a !== tap || !was && now - S.heardAt > 4) { F = null; lateN = 0; } if (a !== tap && a) edges(a.context.sampleRate); if (is && !was) S.since = now; from = is; tap = a; tell(is ? 'hears ' + is : 'hears nothing');
  }
  function edges(sr) { rate = sr; const k = N / sr, r = (hz) => Math.max(1, Math.round(hz * k)); bass = [r(40), r(150) + 1, r(250), r(2000), r(3500), r(9000)]; }
  /** One look: the bytes the browser has ready, three sums, a twelfth of a thought. `mid`: when the middle of it is at the ear, on the clock of the page */
  function hear(now) {
    const X = tap.context; if (X.state !== 'running') return; tap.getByteFrequencyData(bytes); const lag = S.mine ? 0 : clamp(X.baseLatency || 0.01, 0, 0.2) + (X.outputLatency > 0 && X.outputLatency < 1 ? X.outputLatency : 0.02); feed(bytes, now + lag - N / 2 / rate); if (singer && singer.v && !singer.stream && !S.mine) reel(singer, now);
  }
  /** A film knows its own time. When that has leapt against the clock (it begins again at its end, somebody moved it, the line was slow), and has gone on evenly for a quarter of a second, the beat leaps with it: else a short film would be off the beat for most of its round */
  const tape = { m: null, F: null, off: 0, next: 0, at: 0 };
  function reel(m, now) {
    const v = m.v, off = now - v.currentTime; if (tape.m !== m || tape.F !== F) { tape.m = m; tape.F = F; tape.off = tape.next = off; tape.at = 0; return; } if (v.seeking || v.paused) { tape.at = tape.at || now; tape.next = 1e9; return; }
    if (Math.abs(off - tape.off) < 0.07) { tape.off += (off - tape.off) * 0.15; tape.at = 0; return; } if (!tape.at) tape.at = now; if (Math.abs(off - tape.next) > 0.045) { tape.next = off; tape.since = now; return; } tape.next += (off - tape.next) * 0.3; if (now - tape.since < 0.25) return;
    const d = tape.next - tape.off; tape.off = tape.next; if (F.moved) F.moved(d, tape.at); tape.at = 0; tell(`the film leapt ${d.toFixed(2)} s`);
  }
  function feed(b, mid) {
    S.heardAt = clock(); if (!rate) edges(48000); if (!F) F = makeFinder(rate); if (from !== 'loops') F.hear(mid, b); const o = lateN++ % LATE * 4; late[o + 3] = mid + N / 2 / rate * 0.6; for (let k = 0; k < 3; k++) { let s = 0; const z = bass[k * 2 + 1]; for (let i = bass[k * 2]; i < z; i++) s += b[i]; late[o + k] = s / (z - bass[k * 2]); }      // the middle of the window hears a blow late, its newer half at once: loudness goes by that
  }
  /** Loudness against its own last eight seconds, so a quiet song dances like a loud one, and a hum that never changes is no reason to move. What was looked at early waits until the ear has it. */
  function loud(now, gap) {
    const heard = from && now - S.heardAt < 0.3; if (heard) { let i = -1, at = -1e9; for (let k = Math.max(0, lateN - LATE); k < lateN; k++) { const o = k % LATE * 4; if (late[o + 3] <= now && late[o + 3] > at) { at = late[o + 3]; i = o; } } if (i >= 0) for (let k = 0; k < 3; k++) raw[k] = late[i + k]; }
    const up = 1 - Math.exp(-gap / 0.09), down = 1 - Math.exp(-gap / 0.35); for (let k = 0; k < 3; k++) { let x = 0; if (heard) { const v = raw[k]; top[k] = v > top[k] ? v : top[k] + (v - top[k]) * (1 - Math.exp(-gap / 8)); low[k] = v < low[k] ? low[k] + (v - low[k]) * (1 - Math.exp(-gap / 0.2)) : low[k] + (v - low[k]) * (1 - Math.exp(-gap / 6)); x = v < 6 ? 0 : clamp((v - low[k]) / Math.max(48, top[k] - low[k])); } else if (best) x = told3[k]; L3[k] += (x - L3[k]) * (x > L3[k] ? up : down); }
  }

  // ═══════════════════════════════════════════════════════════════ 🫂 the room ═══
  const rank = () => (!from ? 0 : S.mine ? 1 : kit.presenting() ? 3 : 2), num = (x, a, b) => typeof x === 'number' && x >= a && x <= b;
  /** `beat` from somebody else. Nothing of it is believed: every number has to be one, and of a size that music has. The pages here say 160 at the most; faster than that things would move more than three times a second. */
  function hearOne(q, m) {
    if (!q || !fin(q.id) && typeof q.id !== 'string') return; if (m.on !== 1) { words.delete(q.id); return; } const n = line(), l = m.l; if (!n || !num(m.b, 0, 165) || !num(m.u, 0, 1) || !num(m.r, 1, 3) || !Array.isArray(l) || l.length !== 3 || !l.every((x) => num(x, 0, 1)) || m.u > 0 && (m.b < 40 || !num(m.z - n.clock(), -150, 1))) return;
    let w = words.get(q.id); if (!w) { if (words.size > 30) return; words.set(q.id, w = { l: new Float64Array(3) }); } w.id = q.id; w.r = m.r; w.b = m.b; w.z = m.z; w.u = m.u; w.at = clock(); w.l[0] = l[0]; w.l[1] = l[1]; w.l[2] = l[2];
  }
  /** Whose word counts: one that is sure of the beat before one that is still listening, so nobody loses it while a second one turns the song on. Among those a headset that hears it before a screen that does, that before a computer that only shares it, and among equals the lower number. After a second and a half of quiet it is the next one's turn. */
  function room(now, n) {
    const was = best; best = null; const own = from === 'loops' ? 1 : from && F ? F.S.sure : 0, mine = rank() && rank() + (own > 0.5 ? 10 : 0), of = (w) => w.r + (w.u > 0.5 ? 10 : 0), me = n ? n.id : 0; for (const [id, w] of words) { if (!n || now - w.at > LONG) { words.delete(id); continue; } if (now < S.stopT) continue; if (!best || of(w) > of(best) || of(w) === of(best) && w.id < best.id) best = w; } if (best && mine && (mine > of(best) || mine === of(best) && me < best.id)) best = null; if (best) { told3.set(best.l); if (S.stop) S.stop = 0; } if (!!was !== !!best) tell(best ? 'the room says it' : 'on its own again');
  }
  function send(now, n) {
    if (!n || kit.wall) return; const talk = !!from && !best; if (!talk) { if (S.said) { S.said = 0; n.st('beat', { on: 0 }); } return; } if (now - S.sent < 0.25) return; S.sent = now; S.said = 1; const r = (x) => Math.round(x * 100) / 100, u = S.locked && S.sure > 0.5 ? r(S.sure) : 0, b = Math.round(S.bpm * 1e3) / 1e3;
    n.st('beat', { on: 1, b: u ? b : 0, z: u ? Math.round((n.clock() - mod(S.P, ROUND) * 60 / b) * 1e4) / 1e4 : 0, u, l: [r(L3[0]), r(L3[1]), r(L3[2])], r: rank() });
  }

  // ═══════════════════════════════════════════════════════════════ 🧭 where in the bar ═══
  /** What it should be now, by whoever knows. label: how far apart two places are that mean the same: a beat that was found has no number, a loop knows its bar, the room counts to 96. */
  function aim(now, n) {
    goal.ok = false; if (best && n) { S.sure = best.u; if (best.u > 0.5) { goal.ok = true; goal.bpm = best.b; goal.pos = (n.clock() - best.z) * best.b / 60; goal.label = ROUND; return; } if (!from) return; }
    if (from === 'loops') { const b = kit.mods.voice.beat; S.sure = 1; goal.ok = true; goal.bpm = b.bpm; goal.pos = b.heard() + SEEN * b.bpm / 60; goal.label = 4; return; }
    const s = F && from ? F.S : null; S.sure = s ? s.sure : 0; if (s && s.on && s.sure > 0.5) { goal.ok = true; goal.bpm = s.bpm; goal.pos = (now + SEEN - s.t0) * s.bpm / 60; goal.label = 1; }
  }
  /** Its own beat runs by itself and leans on that, at 4 % at the most. What is further off than a quarter of a beat is no lean: then everything comes to rest for half a second, and goes on in the new place. */
  function walk(gap) {
    if (S.sw <= 0 && !goal.ok) { S.locked = 0; S.bpm = 0; }
    if (goal.ok) { const go = S.locked ? gap * S.bpm / 60 : 0, e = near(goal.pos - S.P - go, goal.label); if (!S.locked) { S.locked = 1; S.P = goal.label === 1 ? S.P + mod(near(goal.pos - S.P), 1) : goal.label === 4 ? S.P + mod(e, 4) : mod(goal.pos, ROUND); S.bpm = goal.bpm; S.off = 0; S.bar = Math.floor(S.P / 4); tell(`sure: ${goal.bpm.toFixed(1)}`); }
      else { S.off = Math.abs(e) > 0.25 ? S.off + gap : 0; S.bpm = goal.bpm; if (S.off > 0.3 && S.dip <= 0) { S.P += e + go; S.off = 0; S.bar = Math.floor(S.P / 4); tell('another beat'); } else S.P += go * (1 + (S.off ? 0 : clamp(e * 3, -0.04, 0.04))); } } else if (S.locked) S.P += gap * S.bpm / 60;
    if (S.P > ROUND * 4 || S.P < 0) { const p = mod(S.P, ROUND); S.bar += Math.round((p - S.P) / 4); S.P = p; }
    S.dip = clamp(S.dip + gap * 2 * (S.off > 0.3 ? -1 : 1)); S.sw = clamp(S.sw + gap * 1.5 * (goal.ok && S.locked ? 1 : -1));
  }

  // ═══════════════════════════════════════════════════════════════ 🖼️ how pictures answer ═══
  const answerOf = (b) => (IDS.has(b) ? b : all);
  /** One vec4 a picture: larger, turned, slid, coloured. Each answer comes and goes in 0.7 s, so nothing jumps when somebody chooses another. A GIF that goes in step grows a little on the beat too, or nobody would see that it does. Zero is the picture as it is. */
  function dress(u, b, paint, box, gap, gif, half = 0.3) {
    const v = u.value, a = answerOf(b), k = u.k || (u.k = new Float64Array(4)), d = gap / 0.7; let any = paint ? 0 : v.z; for (let i = 0; i < 4; i++) { const to = S.follow > 0.004 ? (a === ANSWERS[i + 2].id ? 1 : !i && gif && a === 'time' ? 0.5 : 0) : 0; k[i] += clamp(to - k[i], -d, d); any += k[i]; } if (!any) { if (v.x || v.y || v.z || v.w) v.set(0, 0, 0, 0); return; } S.busy = 1;
    const f = S.amp, still = kit.calm(); let zoom = 0.16 * f * (0.65 * S.lift + 0.35 * L3[0]) * ss(k[0]), turn = 0, slide = 0;
    if (k[1] && !still) { const most = (paint ? 0.35 : 0.122) * f * ss(k[1]); turn = most * S.sway; if (!paint) { const r = Math.max(box.x / box.y, box.y / box.x); zoom += 1 - 1 / (Math.cos(most) + r * Math.sin(most)); } }      // in a frame it has to be so much larger that no edge comes into it. A tile has none: it goes on, mirrored
    if (paint) { if (k[2] && !still) slide = 0.45 * f * S.slide * ss(k[2]); }
    else { const on = S.follow > 0.004 && a === 'fold' && !still, wide = clamp((half - 0.75) / 0.75), way = 0.5 + 0.5 * (0.3 + 0.3 * f) * (1 - 0.5 * wide) * S.slide, to = on ? 1 + way : v.z > 1 ? 1 : 0, go = gap * (v.z > 1 || on && v.z === 1 ? Math.min(1.6, 0.8 / half) : 0.75); slide = v.z + clamp((on && v.z < 1 ? 1 : to) - v.z, -go, go); }      // in a frame: up to 1 the folded picture comes up through the other one, in a bit over a second. From there to 2 its mirror wanders, never faster than 0.8 m a second and half as far on a picture as large as a wall: there its edges are large things. How strong the music is does not move it, so nothing snaps home when the music ends
    v.set(zoom, turn, slide, 0.6 * f * S.hue * ss(k[3]));
  }
  /** A round of the GIF lasts a whole number of beats. The nearest that does not make it more than a quarter faster, and the one it has stays as long as it is not much worse. */
  function rounds(m) { const beat = 60 / S.bpm, of = (n) => m.dur / (n * beat); if (m.beats && of(m.beats) <= FASTEST && of(m.beats) > 0.6) return m.beats; let b = LOOPS[LOOPS.length - 1], d = 9; for (const n of LOOPS) { const r = of(n), x = Math.abs(Math.log(r)); if (r <= FASTEST && x < d) { d = x; b = n; } } return b; }
  function pace(m, gap) {
    const r = (m.dur / (m.beats = rounds(m))) * S.bpm / 60, e = near(mod(S.P / m.beats, 1) - (m.clock + gap * r) / m.dur % 1) * m.beats, w = r * (1 + clamp(e * 0.6, -0.2, 0.2)); m.drive = clamp(w, 0.05, FASTEST);      // it walks to its place in the bar, it is never set there
  }
  function pictures(gap) {
    const C = kit.mods.cinema, go = S.follow > 0.004 && S.locked && S.sw > 0.5 && S.dip > 0.5; if (C) for (const m of C.movers) m.step_ = 0;
    S.busy = 0; for (const p of kit.wins.panes) { if (!p.pic || !p.mesh) continue; const u = p.mesh.material.uniforms, m = p.mover; if (m) m.step_ = answerOf(p.pic.b) === 'as' ? m.step_ || -1 : 1; if (u.uBeat && !(m && m.kind === 'tube')) dress(u.uBeat, p.pic.b, false, u.uBox.value, gap, m && m.kind === 'anim', Math.max(p.hw || 0, 0.1)); }
    const Q = kit.mods.spray; if (Q && Q.painted) for (const q of Q.painted()) { const m = q.src && q.src.mover; if (m) m.step_ = answerOf(q.b) === 'as' ? m.step_ || -1 : 1; dress(q.u.uBeat, q.b, true, null, gap, m && m.kind === 'anim'); }
    if (C) for (const m of C.movers) if (m.kind === 'anim' && m.clock !== undefined && m.pace && m.dur > 0) { if (go && m.live && (m.step_ > 0 || !m.step_ && all !== 'as')) pace(m, gap); else if (m.drive) { m.drive = 0; m.beats = 0; } }
  }
  /** Out of what sounds, or out of the largest wall: one soft ring in a bar. */
  function ring(poor) {
    const bar = Math.floor(S.P / 4); if (bar === S.bar) return; S.bar = bar; if (poor || kit.calm() || S.pulse || S.sw < 0.5 || S.follow < 0.05 || S.off) return; let s = null, x = 0, z = 0; if (singer) for (const p of kit.wins.panes) if (p.mover === singer && !p.bye) { s = p.s; x = p.X; z = p.Z; break; }
    if (!s) for (const q of kit.room.surfaces) if (q.kind === 'wall' && !(q.gone > 0.1) && !(q.wake < 0.9) && (!s || q.area > s.area)) s = q; if (s) kit.crest(s, x, z, RING[level] * (kit.base() === 'calm' ? 0.33 : 1));
  }

  // ═══════════════════════════════════════════════════════════════ 💃 a frame ═══
  function step(dt, t, play) {
    if (dead) return; const now = clock(), gap = clamp(now - S.last, 0, 0.25), n = line(); S.last = now; if (now > S.look) { S.look = now + 0.25; sources(now); if (level) room(now, n); else best = null; }
    const poor = S.cost > 0.25, every = play.level === 0 ? 4 : poor ? 3 : 2; if (from && tap && ++S.turn % every === 0) hear(now);
    if (from || best || S.W || S.sw) S.rest = 0; else { if (S.said) send(now, n); if ((S.rest += gap) > 1 && !S.busy) { if (S.rest < 9) { S.rest = 99; settle(play); } return; } }      // nothing plays, and what was turned or folded has come home: nothing more is done
    loud(now, gap); aim(now, n); walk(gap); const calm = kit.calm(), on = from || best, want = on ? LEVELS[level][2] * (calm ? 0.35 : 1) : 0, w = gap / FADE; S.W += clamp(want - S.W, -w, w);
    S.pulse = play.pulsed ? 1 : 0; S.follow = S.W * ss(S.dip) * (S.pulse ? 0.5 : 1); const ph = mod(S.P, 1), sw = ss(S.sw), vol = Math.max(L3[0], 0.7 * L3[1]); S.lift = (1 - sw) * L3[0] + sw * Math.pow(0.5 + 0.5 * Math.cos(TAU * ph), 1.5) * (0.35 + 0.65 * vol); S.drift += gap * 0.12 * (0.4 + vol);      // drift: where there is no beat the slow things go on by themselves, the louder the further
    S.sway = sw * Math.sin(TAU * S.P / 4) + (1 - sw) * Math.sin(TAU * S.drift) * vol; const slide = sw * Math.sin(TAU * S.P / 8) + (1 - sw) * Math.sin(TAU * S.drift / 2); S.slide += (slide - S.slide) * (1 - Math.exp(-gap / 0.12)); S.amp = Math.pow(S.follow, 0.6);      // for pictures: a small part of what is on a wall is not seen at all, so Soft gives them a little over half of Most
    const h = clamp((L3[2] - 0.35) * 0.8 + slide * (0.35 + 0.65 * L3[2]), -1, 1); S.hue += clamp((h - S.hue) * (1 - Math.exp(-gap / 0.3)), -0.85 * gap, 0.85 * gap);      // to and fro over eight beats, the further the more high notes. 0.85 * 0.6: half a radian a second at the most, and brightness hardly changes with it
    pictures(gap); ring(poor); lead = S.locked && goal.ok && (best || from !== 'loops') && S.W > 0 && !S.pulse && S.sw > 0.3 && !S.off ? leadO : null; if (lead) { leadO.bpm = S.bpm; leadO.pos = S.P - SEEN * S.bpm / 60; } send(now, n); settle(play); S.cost += (performance.now() - now * 1000 - S.cost) * 0.05;
  }
  function settle(play) { const o = S.pulse ? 0 : 1; play.follow = S.follow; play.beat = S.lift; play.sway = S.sway; play.bpm = S.sw > 0.5 ? S.bpm : 0; play.pos = S.P; play.house = S.follow * o; }      // house: what goo and walls may take of it. Beside a pulse that is nothing
  /** The breath of the room, up to 0.35 more or less. */
  const breath = (x) => { const f = S.pulse ? 0 : S.follow; return f > 0 ? clamp(x + f * 0.7 * (S.lift - 0.45)) : x; };
  /** Stop. The sound is gone, so the beat is: loudness falls by itself, and all comes home in a second. */
  function quiet() { S.stop = 1; S.stopT = clock() + LONG; from = ''; tap = F = singer = null; best = null; words.clear(); lead = null; S.look = clock() + 0.25; tell('Stop'); }

  // ═══════════════════════════════════════════════════════════════ 🫦 what somebody can press ═══
  const node = (id, word, hue, svg, press, lit, does) => ({ t: 'bead', id, word, hue, svg, press, lit, does }), GAP = { t: 'gap' };
  function setStrength(i) { if (!LEVELS[i]) return; level = i; S.stop = 0; S.look = 0; tell(LEVELS[i][1]); save(); } function setAll(id) { if (IDS.has(id)) { all = id; save(); } }
  /** The answer belongs to the picture: every frame that shows it has the same, and so has everybody in the room. Paint is told by whoever made it, so where somebody else has painted with this picture they are asked to. */
  function setAnswer(o, id) { if (!o) return; o.b = IDS.has(id) ? id : ''; const Q = kit.mods.spray; const n = line(), far = Q && Q.answer && Q.answer(o, o.b, true); if (far && n && n.up && n.ev) n.ev('paint', { id: String(o.clip || o.hash), pic: String(o.hash || ''), b: o.b }); if (kit.changed) kit.changed(); }
  const picked = () => { const P = kit.photos, H = kit.mods.shelf; try { return P && H && P.id ? H.of(P.id) : null; } catch { return null; } };
  function menu(which) {
    if (which === 'answer') return [...ANSWERS.map((a) => node('answer-' + a.id, a.word, a.hue, a.svg, () => setAnswer(picked(), a.id), () => { const o = picked(); return !!o && o.b === a.id; }, a.does)), node('answer-all', 'Like all', '#7A3BFF', 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z', () => setAnswer(picked(), ''), () => { const o = picked(); return !!o && !o.b; }, 'It does what all pictures do')];
    return [...LEVELS.map(([id, word, , hue, svg], i) => node('follow-' + id, word, hue, svg, () => setStrength(i), () => level === i)), GAP, ...ANSWERS.map((a) => node('all-' + a.id, a.word, a.hue, a.svg, () => setAll(a.id), () => all === a.id, a.does))];
  }
  const says = () => { if (!level) return 'Off. Nothing follows'; if (best && !(from && S.sure > 0.5)) return best.u > 0.5 ? `${Math.round(best.b)} beats a minute, told by somebody in the room` : 'Told by somebody in the room'; if (!from) { for (const p of kit.wins.panes) if (p.mover && p.mover.kind === 'tube' && p.mover.playing) return 'YouTube cannot be heard here. Share its tab'; return 'Nothing plays'; } if (S.locked && S.sure > 0.5) return `${Math.round(S.bpm)} beats a minute`; return clock() - S.since < 10 ? 'Listening' : 'No clear beat. It follows how loud it is'; };
  function off() { const play = kit.play; S.W = S.follow = S.lift = S.sway = S.sw = 0; S.rest = 99; lead = null; for (const p of kit.wins.panes) { const u = p.mesh && p.mesh.material.uniforms.uBeat; if (u) u.value.set(0, 0, 0, 0); } const Q = kit.mods.spray, C = kit.mods.cinema; if (Q && Q.painted) for (const q of Q.painted()) q.u.uBeat.value.set(0, 0, 0, 0); if (C) { for (const m of C.movers) if (m.drive) m.drive = 0; if (C.ears) C.ears(false); } settle(play); }

  return {
    step, breath, quiet, silence: quiet, menu, setStrength, setAll, setAnswer, answer: (o) => (o && o.b) || '', hear: hearOne, says, tale,
    flow: (b) => (S.follow > 0.004 && answerOf(b) === 'fold' && !kit.calm() ? 1 + 2.5 * S.follow * (0.3 + 0.7 * L3[0]) : 1),
    get on() { return !!(from || best) && S.W > 0; }, get bpm() { return S.locked ? S.bpm : 0; }, get sure() { return S.sure; }, get pos() { return S.locked && S.sure > 0.5 ? S.P : NaN; }, get phase() { return S.locked && S.sure > 0.5 ? mod(S.P, 1) : NaN; }, get bass() { return L3[0]; }, get mid() { return L3[1]; }, get high() { return L3[2]; },
    get follow() { return S.follow; }, get lift() { return S.lift; }, get sway() { return S.sway; }, /** how far the goo swells over its edges, 0..1. Beside a pulse not at all */ get swell() { return S.pulse ? 0 : S.amp * S.lift; }, get lead() { return lead; }, get sends() { return !!S.said; }, get from() { return best && !from ? 'room' : from; }, get all() { return all; }, get strength() { return level; }, get note() { return says(); }, get cost() { return S.cost; },
    forget() { level = 1; all = 'time'; store.set('follow', null); }, end() { try { off(); } catch { /* it is going anyway */ } }, free() { dead = true; words.clear(); tap = F = null; },
    bench: { S, L3, words, feed, get finder() { return F; }, get best() { return best; }, get singer() { return singer; }, set from(v) { from = v; } },
  };
}
