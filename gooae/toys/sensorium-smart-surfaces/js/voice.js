// 🔥 voice: the one mouth of the room. Keys, drums, loops, toys and spells all sing through here, so they share one key, one beat, one silence and one ceiling.
//
//   bank      32 notes and 8 lasting voices in an AudioWorklet. A live note is never made to wait behind a loop note that was sent before it
//   hits      baked little sounds (drums, bells), one new source node each and nothing else
//   rack      fold, low-pass, chorus, ping-pong echo, room, kaleido. Every knob is an AudioParam: nothing is rebuilt while a hand turns it
//   out       glue without look-ahead, gate, volume, a cap at .7, then the duck that makes room for the pulse: .7 * .6 + .294 = .714 < 1 whatever happens upstream
//   silence   gate, bank, loops, echoes: gone within a tenth of a second, and nothing comes back until somebody means it
//
// makeVoice(kit) is the live one. The second argument is for benches, as in makeSub: a context that is handed in (an OfflineAudioContext) is used as it is,
// its clock is the clock, and it is never resumed or suspended from here. bench.render() plays through the very same code that way.

const FX = 0, DRY = 1, THINGS = 2, CAST = 3, CAP = 0.7, DUCK = 0.6, WORDS = 11;      // WORDS: numbers in one message to the bank
const SCALES = [[0, 3, 5, 7, 10], [0, 2, 3, 5, 7, 9, 10], [0, 2, 3, 5, 7, 8, 11], [0, 2, 4, 6, 7, 9, 11]], NAMES = ['Five', 'Dorian', 'Harmonic', 'Lydian'];
const FRIENDS = [[0, 1, 2, 3, 4], [0, 2, 3, 4, 6], [0, 2, 3, 4, 5], [0, 1, 2, 4, 5]];                 // five degrees of each scale that never bite each other: for toys and spells
const ROOT = 49;                                                                                     // G1, where the pulse already lives (it glides 50 to 42 Hz)
const FXN = ['bright', 'fold', 'echo', 'space', 'kaleido', 'shimmer'], FX0 = [0.7, 0, 0.25, 0.3, 0, 0], FXW = ['Bright', 'Fold', 'Echo', 'Space', 'Kaleido', 'Shimmer'], FXH = ['#FF7A52', '#ff4fd8', '#22d3ee', '#8b5cf6', '#e879f9', '#fbbf24'];
const SVG = {
  sound: 'M4 10v4h3.500l4.500 4V6L7.500 10zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.300a8 8 0 0 1 0 11.400', things: 'M12 4l5.500 5L12 20 6.500 9zM6.500 9h11M3.300 13c-.9 1.800-.9 3.700 0 5.500M20.700 13c.9 1.800.9 3.700 0 5.500',
  volume: 'M5 19V14M9.700 19v-8M14.300 19V8M19 19V5', tempo: 'M8.500 4h7L18.500 20h-13zM12 15.500L17 6.500M7 15.500h10',
  five: 'M12 3.500l8 6-3 9.500H7L4 9.500z', dorian: 'M3.500 19h4v-4h4v-4h4V7h5', harmonic: 'M3 16c3 0 4-3.500 6-3.500s2 3.500 4 3.500 2-11 4-11 2 4 4 4', lydian: 'M3.500 18.500C11 18.500 16.500 14 18 5M14 8.500L18 5l3 4.500',
};

// ═══════════════════════════════════════════════════════════════ 🕷️ the bank ═══
/** Runs in the AudioWorklet, taken there as text: it may use nothing from outside itself.
 *  A message is eleven numbers [op, id, when, hz, peak, wave, cutoff, pan, length, attack, bus]; a negative op ends the list. when 0 = now.
 *  op 0 one-shot · 1 held · 2 let go · 3 bend (0 = leave) · 4 patch (hz = shimmer) · 5 silence · 6 lasting voice [6, lane, prompt, hzA, hzB, mixB, noise, band, q, level, pan] · 7 how many voices may sound */
function bankCode() {
  const SR = sampleRate, N = 128, W = 11, M = 32, LANES = 8, WAIT = 256, SZ = 2048, PI = Math.PI, f32 = (n) => new Float32Array(n), u8 = (n) => new Uint8Array(n);
  const sine = f32(SZ + 1), wei = [];
  for (let i = 0; i <= SZ; i++) sine[i] = Math.sin(i / SZ * 2 * PI);
  // Weierstrass, a fractal as a wave: partials 1 2 4 8 16. The higher the note the fewer it may keep, or they fold back as grit: so one table for each number of partials
  for (let k = 0; k < 6; k++) { const t = f32(SZ + 1); for (let i = 0; i <= SZ; i++) { let s = 0; for (let j = 0; j < Math.max(1, 5 - k); j++) s += Math.pow(2, -0.7 * j) * sine[(i << j) % SZ]; t[i] = s * 0.62; } wei.push(t); }
  const tab = (A, p) => { const x = p * SZ, i = x | 0; return A[i] + (A[i + 1] - A[i]) * (x - i); };
  const blep = (p, d) => { if (p < d) { p /= d; return p + p - p * p - 1; } if (p > 1 - d) { p = (p - 1) / d; return p * p + p + p + 1; } return 0; };      // takes the harsh folding out of saw and square
  const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const EVEN = [1, 1, 0.66, 0.42, 1.2], OUT = [0, 2, 3, 3], MOST = [32, 32, 10, 6], REL = 0.1, GUP = 1 - Math.exp(-1 / (0.03 * SR)), GDOWN = 1 - Math.exp(-1 / (0.55 * SR)), QUICK = Math.exp(-1 / (0.012 * SR));

  const id = new Int32Array(M).fill(-1), at = new Int32Array(M), idle = new Int32Array(M), st = u8(M), held = u8(M), bus = u8(M), wv = f32(M);      // st: 0 free 1 rising 2 falling 3 leaving 4 only its shimmer is left
  const ph = f32(M), f = f32(M), tf = f32(M), e = f32(M), pk = f32(M), up = f32(M), m1 = f32(M), m2 = f32(M), l = f32(M), tl = f32(M), cut = f32(M), tc = f32(M), z1 = f32(M), z2 = f32(M), pl = f32(M), pr = f32(M), g = f32(M), gd = f32(M), last = f32(M), lastG = f32(M), dew = f32(M), dp = f32(M), dr = f32(M), dd = f32(M), dt = u8(M);
  const rest = f32(8);      // what a stolen voice leaves behind, per output and side: it runs out in 3 ms, where a cut would click
  const q = new Float64Array(WAIT * W); let nq = 0, ghost = 0, most = M, told = 0, wait = 0;
  // the lasting voices: now and goal of [hzA hzB mixB noise band q level pan]
  const now = f32(LANES * 8), goal = f32(LANES * 8), pa = f32(LANES), pb = f32(LANES), s1 = f32(LANES), s2 = f32(LANES), n1 = f32(LANES), n2 = f32(LANES), age = new Int32Array(LANES), hurry = u8(LANES); let seed = 22222;

  function drop(v) { const o = OUT[bus[v]] * 2; rest[o] += last[v] * pl[v]; rest[o + 1] += last[v] * pr[v]; rest[2] += lastG[v]; st[v] = 0; id[v] = -1; g[v] = 0; }
  function start(j, off) {
    const b = q[j + 10] | 0; let free = -1, mine = 0, n = 0, v = -1, low = 9, own = -1, ownLow = 9;
    for (let i = 0; i < M; i++) { const s = st[i]; if (!s) { if (free < 0 && i < most) free = i; continue; } const x = s === 4 ? g[i] * 0.01 : s === 1 ? pk[i] : e[i] * l[i]; if (s < 4 && x > 0.012) n++; if (x < low) { low = x; v = i; } if (bus[i] === b && s < 4) { mine++; if (x < ownLow) { ownLow = x; own = i; } } }
    v = mine >= MOST[b] ? own : free >= 0 ? free : v; if (st[v]) drop(v);
    const hz = q[j + 3], len = Math.max(0.03, q[j + 8]), a = Math.max(0.0015, q[j + 9]), w = Math.min(5, Math.max(0, q[j + 5])), hold = q[j] === 1;
    // even loudness: many notes share the room, high ones are not shriller than low ones, bright waves not louder than round ones
    const p = q[j + 4] * Math.min(1, 1.6 / Math.sqrt(n + 1)) * Math.min(1.25, Math.max(0.6, Math.pow(330 / hz, 0.22))) * (w > 4 ? EVEN[4] + (EVEN[1] - EVEN[4]) * (w - 4) : EVEN[w | 0]);
    id[v] = hold ? q[j + 1] : -1; held[v] = hold ? 1 : 0; bus[v] = b; wv[v] = w; pk[v] = Math.max(1e-4, p); at[v] = off; idle[v] = 0; e[v] = z1[v] = z2[v] = g[v] = last[v] = lastG[v] = 0; ph[v] = w === 1 ? 0.25 : w === 2 ? 0.5 : 0; l[v] = tl[v] = 1; gd[v] = GDOWN;
    f[v] = tf[v] = hz * (1 + (rnd() - 0.5) * 0.0018); cut[v] = tc[v] = q[j + 6]; const x = Math.min(1, Math.max(-1, q[j + 7])); pl[v] = Math.sqrt(0.5 * (1 - x)); pr[v] = Math.sqrt(0.5 * (1 + x));      // a cent and a half of chance: no two strikes are the same
    // two things that make it wet: it slides up into its pitch like a drop, and a glassy partial glitters on it for a moment, more the harder it was struck. Toys and spells bring their own faces
    dew[v] = 0; if (b < 2) { f[v] *= 0.968; const near = q[j + 4] / 0.22; dr[v] = hz < 260 ? 8.02 : hz < 420 ? 5.013 : hz < 800 ? 4.008 : hz < 1500 ? 3.006 : 2.003; dew[v] = 0.42 * Math.min(1, near * near + 0.1) * smooth(5200, 2600, hz * dr[v] * 0.7) * (w < 1 ? 0.62 : 1) * smooth(90, 200, hz) * smooth(500, 2200, q[j + 6]); dp[v] = 0; { const top = hz * dr[v]; dt[v] = top * 4 < 10500 ? 2 : top * 2 < 9500 ? 3 : 4; } dd[v] = Math.exp(-1 / ((hold ? 0.17 : Math.min(0.17, 0.05 + 0.2 * len)) * Math.min(1.3, Math.sqrt(440 / hz)) * SR)); }
    st[v] = 1; up[v] = pk[v] / (a * SR); m1[v] = hold ? Math.exp(-1 / (len * SR)) : Math.pow(0.32, 1 / (Math.max(0.004, 0.55 * len - a) * SR)); m2[v] = hold ? Math.exp(-1 / (REL * SR)) : Math.pow(Math.min(0.5, 0.0008 / (pk[v] * 0.32)), 1 / (0.43 * len * SR));
  }
  function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
  const find = (k) => { for (let v = 0; v < M; v++) if (st[v] && id[v] === k) return v; return -1; };
  function hush() { nq = 0; for (let v = 0; v < M; v++) if (st[v]) { if (st[v] < 4) st[v] = 3; held[v] = 0; id[v] = -1; m2[v] = QUICK; gd[v] = 1 - QUICK; } for (let k = 0; k < LANES; k++) { goal[k * 8 + 6] = 0; hurry[k] = 1; } }
  function lane(j) {
    const k = q[j + 1] | 0, o = k * 8, fresh = now[o + 6] < 1e-5 && goal[o + 6] === 0; if (!(k >= 0 && k < LANES)) return;
    for (let i = 0; i < 8; i++) { goal[o + i] = q[j + 3 + i]; if (fresh && i !== 6) now[o + i] = goal[o + i]; } if (fresh) { s1[k] = s2[k] = n1[k] = n2[k] = 0; pa[k] = 0.25; pb[k] = 0.5; } age[k] = 0; hurry[k] = 0;
  }

  registerProcessor('goo-voices', class extends AudioWorkletProcessor {
    constructor() { super(); this.port.onmessage = (ev) => { const d = ev.data; for (let i = 0; i + W <= d.length && d[i] >= 0; i += W) { if (d[i] === 5) { hush(); continue; } if (nq < WAIT) { const j = nq++ * W; for (let k = 0; k < W; k++) q[j + k] = d[i + k]; } } }; }
    process(_, outs) {
      let keep = 0; const H = outs[1][0];
      for (let i = 0; i < nq; i++) {
        const j = i * W, op = q[j], when = q[j + 2], due = when > 0 && op < 2 ? Math.round(when * SR) - currentFrame : 0;      // every waiting note is looked at, so a loop never holds up a key
        if (due >= N) { if (keep !== i) for (let k = 0; k < W; k++) q[keep * W + k] = q[j + k]; keep++; continue; }
        if (op < 2) { if (op === 1 || due > -0.1 * SR) start(j, Math.max(0, due)); }                                           // a tenth of a second late: better not at all
        else if (op === 2) { const v = find(q[j + 1]); if (v >= 0) { st[v] = 3; held[v] = 0; id[v] = -1; } }
        else if (op === 3) { const v = find(q[j + 1]); if (v >= 0) { if (q[j + 3] > 0) tf[v] = q[j + 3]; if (q[j + 4] > 0) tl[v] = q[j + 4]; if (q[j + 6] > 0) tc[v] = q[j + 6]; idle[v] = 0; } }
        else if (op === 4) ghost = q[j + 3]; else if (op === 6) lane(j); else if (op === 7) most = q[j + 3];
      }
      nq = keep; let busy = 0;

      for (let v = 0; v < M; v++) {
        let s = st[v]; if (!s) continue; if (s < 4) busy++; if (held[v] && ++idle[v] > 12 * SR / N) { held[v] = 0; id[v] = -1; st[v] = s = 3; }      // nobody has touched it for twelve seconds: its finger is lost, not patient
        const o = outs[OUT[bus[v]]], L = o[0], R = o[1], hz = f[v] += (tf[v] - f[v]) * 0.35, c0 = cut[v] += (tc[v] - cut[v]) * 0.25, l0 = l[v], l1 = l[v] = l0 + (tl[v] - l0) * 0.24, dl = (l1 - l0) / N, p = pk[v], d = Math.min(0.45, hz / SR);
        const c = Math.min(0.42 * SR, Math.max(60, c0 * (0.45 + 0.85 * Math.min(1, e[v] / p)))), G = Math.tan(PI * c / SR), a1 = 1 / (1 + G * (G + 1)), a2 = G * a1, a3 = G * a2;      // the filter closes with the note: wet things are brightest when they are hit
        const w = wv[v], over = Math.max(0, Math.log2(hz * 16 / 13000)), ow = Math.min(4, over | 0), of = Math.min(1, over - ow), W0 = wei[ow], W1 = wei[ow + 1], bl = w > 4 ? w - 4 : 0;
        const low = hz < 190 ? 0.55 * (1 - hz / 190) : 0;      // small speakers cannot say the deepest notes: an octave on top says them
        const sus = p * 0.32, inc = up[v], k1 = m1[v], k2 = m2[v], hold = held[v], gl = pl[v], gr = pr[v], gh = bus[v] === 0 ? ghost * (1 - smooth(900, 2400, hz)) : 0, kd = gd[v];
        let x = ph[v], ev = e[v], q1 = z1[v], q2 = z2[v], lv = l0, gg = g[v], z = 0, y = 0, i = at[v], dw = dew[v], dx = dp[v]; const DT = wei[dt[v]], di = Math.min(0.4, d * dr[v]), dk = dd[v]; at[v] = 0;
        for (; i < N; i++) {
          x += d; if (x >= 1) x -= 1;
          if (s < 4) {
            if (s === 1) { ev += inc; if (ev >= p) { ev = p; s = 2; } } else if (s === 2) { if (hold) ev = sus + (ev - sus) * k1; else { ev *= k1; if (ev <= sus) s = 3; } } else { ev *= k2; if (ev < 6e-5) { ev = 0; s = 4; } }
            let u; if (w >= 4) { u = tab(W0, x); if (of > 0) u += (tab(W1, x) - u) * of; if (bl > 0) u += (1 - 4 * Math.abs(x - 0.5) - u) * bl; } else if (w < 1) u = tab(sine, x); else if (w < 2) u = 1 - 4 * Math.abs(x - 0.5); else if (w < 3) u = 2 * x - 1 - blep(x, d); else u = (x < 0.5 ? 1 : -1) + blep(x, d) - blep(x < 0.5 ? x + 0.5 : x - 0.5, d);
            if (low) { const t = x + x; u += low * tab(sine, t >= 1 ? t - 1 : t); }
            const v3 = u - q2, v1 = a1 * q1 + a2 * v3, v2 = q2 + a2 * q1 + a3 * v3; q1 = 2 * v1 - q1; q2 = 2 * v2 - q2; lv += dl; z = v2 * ev * lv; if (dw > 1e-4) { dx += di; if (dx >= 1) dx -= 1; z += tab(DT, dx) * dw * lv * (s === 1 ? ev : Math.min(p, ev * 2.2)); dw *= dk; } L[i] += z * gl; R[i] += z * gr;
          } else z = 0;
          // the signature of the house: an octave up (and a breath of two), a sine blooms out of the note, later than it and longer. It is heard only in echo and room
          if (gh > 0 || gg > 0) { const want = ev * lv * gh; gg += (want - gg) * (want > gg ? GUP : kd); let t = x + x; if (t >= 1) t -= 1; y = tab(sine, t); t += t; if (t >= 1) t -= 1; y = (y + tab(sine, t) * 0.75) * gg; H[i] += y; if (s === 4 && gg < 2e-4) { s = 0; break; } } else if (s === 4) { s = 0; break; }
        }
        if (!s) { id[v] = -1; ev = q1 = q2 = gg = z = y = 0; } st[v] = s; ph[v] = x; e[v] = ev; z1[v] = q1; z2[v] = q2; g[v] = gg; dew[v] = dw; dp[v] = dx; last[v] = z; lastG[v] = y;
      }

      for (let k = 0; k < LANES; k++) {
        const o = k * 8; if (goal[o + 6] > 0 && ++age[k] > 0.5 * SR / N) goal[o + 6] = 0;                       // whoever stops moving it (a lost frame loop too) stops it
        const l0 = now[o + 6]; if (l0 < 1e-5 && goal[o + 6] === 0) { now[o + 6] = 0; continue; } busy++;
        for (let i = 0; i < 6; i++) now[o + i] += (goal[o + i] - now[o + i]) * 0.14; const l1 = now[o + 6] += (goal[o + 6] - l0) * (hurry[k] ? 0.2 : goal[o + 6] > l0 ? 0.09 : 0.06), p0 = now[o + 7], p1 = now[o + 7] += (goal[o + 7] - p0) * 0.1;
        const L = outs[3][0], R = outs[3][1], da = Math.min(0.4, now[o] / SR), db = Math.min(0.4, now[o + 1] / SR), mb = now[o + 2], qq = Math.max(0.6, now[o + 5]), kk = 1 / qq, solid = 1 - smooth(0.86, 1, now[o + 3]), band = Math.min(0.4 * SR, Math.max(50, now[o + 4])), G = Math.tan(PI * band / SR), a1 = 1 / (1 + G * (G + kk)), a2 = G * a1, a3 = G * a2, res = smooth(1, 7, qq), nz = now[o + 3] * Math.min(4, Math.max(0.5, Math.sqrt(5000 * qq / band)));
        const g0 = Math.sqrt(0.5 * (1 - p0)), g1 = Math.sqrt(0.5 * (1 - p1)), r0 = Math.sqrt(0.5 * (1 + p0)), r1 = Math.sqrt(0.5 * (1 + p1)); let xa = pa[k], xb = pb[k], q1 = s1[k], q2 = s2[k], w1 = n1[k], w2 = n2[k];
        for (let i = 0; i < N; i++) {
          xa += da; if (xa >= 1) xa -= 1; xb += db; if (xb >= 1) xb -= 1; const u = ((1 - 4 * Math.abs(xa - 0.5)) * (1 - 0.6 * mb) + (2 * xb - 1 - blep(xb, db)) * 0.55 * mb) * solid;      // A round, B with teeth. A wish for nothing but air (noise 1) gets nothing but air: a tone that is only parked somewhere low still buzzes
          let v3 = u - q2, v1 = a1 * q1 + a2 * v3, v2 = q2 + a2 * q1 + a3 * v3; q1 = 2 * v1 - q1; q2 = 2 * v2 - q2; let y = v2 * (1 - 0.7 * res) + v1 * kk * 3.4 * res;                    // a wide filter is a lid, a narrow one a mouth
          if (nz > 1e-4) { v3 = (rnd() * 2 - 1) - w2; v1 = a1 * w1 + a2 * v3; v2 = w2 + a2 * w1 + a3 * v3; w1 = 2 * v1 - w1; w2 = 2 * v2 - w2; y += v1 * kk * nz; }
          const t = i / N; y *= (l0 + (l1 - l0) * t) * 0.3; L[i] += y * (g0 + (g1 - g0) * t); R[i] += y * (r0 + (r1 - r0) * t);
        }
        pa[k] = xa; pb[k] = xb; s1[k] = q1; s2[k] = q2; n1[k] = w1; n2[k] = w2;
      }

      for (let r = 0; r < 8; r++) { let x = rest[r]; if (x === 0) continue; const ch = outs[r >> 1][r & 1]; if (!ch) { rest[r] = 0; continue; } for (let i = 0; i < N; i++) { ch[i] += x; x *= 0.993; } rest[r] = Math.abs(x) < 1e-6 ? 0 : x; }
      if (--wait < 0 && busy !== told) { wait = 75; this.port.postMessage(told = busy); }      // five times a second at most, and only when it changed
      return true;
    }
  });
}

// ═══════════════════════════════════════════════════════════════ 💦 the voice ═══
export function makeVoice(kit, given = null) {
  const { clamp, ss, store } = kit, fin = Number.isFinite, calm = () => !!(kit.calm && kit.calm()), clock = given ? () => given.currentTime : () => performance.now() / 1000;
  const keep = (k, v) => { try { store.set(k, v); } catch (e) { /* a private window: it holds for this visit */ } }, kept = (k) => { try { return store.get(k); } catch (e) { return null; } }, num = (v, a, b, or) => (typeof v === 'number' && fin(v) ? clamp(v, a, b) : or);
  const say = (w, s) => { if (kit.say) kit.say(w, s); }, dress = () => { if (kit.changed) kit.changed(); };
  let X = null, V = null, on = false, hushed = false, era = 0, ready = false, readyP = null, asked = kept('sound'), told = false, things = kept('toysound') !== '0', cost = 0, busy = 0;
  // what changes with every frame lives in typed arrays and one object: loose variables of this kind cost garbage at each write
  const at = { used: -99, shut: -99, shutX: -99, wet: 0, open: 0, level: 0, peak: 0, fxT: -9, save: 0, look: 0, sagP: 0, sagX: 0, sag: 0, sagOk: 0, sagWait: 25, fair: 0, parts: 0, nudge: -9, dip: 0, dipT: 0, spb: 0, spbT: -9, spbFrom: -9, lift: 1, verb: 1, verbT: -99, lim: 32, pan: 0, near: 1, duck: -1, hp: -1, music: -99 };

  // ── the graph ──
  let nodes = 0; const N_ = (n) => { nodes++; return n; };
  const gain = (v, ...to) => { const a = N_(X.createGain()); a.gain.value = v; for (const t of to) a.connect(t); return a; };
  const filt = (type, hz, db, ...to) => { const a = N_(X.createBiquadFilter()); a.type = type; a.frequency.value = hz; a.Q.value = db; for (const t of to) a.connect(t); return a; };      // for low- and high-pass Q is in dB
  const pans = (x, to) => { if (!X.createStereoPanner) return gain(1, to); const a = N_(X.createStereoPanner()); a.pan.value = x; a.connect(to); return a; };
  const shape = (n, fn, to) => { const a = N_(X.createWaveShaper()), c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = fn(i / (n - 1) * 2 - 1); a.curve = c; if (to) a.connect(to); return a; };
  const line = (max, d, ...to) => { const a = N_(X.createDelay(max)); a.delayTime.value = d; for (const t of to) a.connect(t); return a; };
  const to_ = (p, v, tau = 0.03, t = 0) => p.setTargetAtTime(v, t || X.currentTime, tau);

  /** The room: noise that gets duller while it dies, a handful of early walls before it. Drawn once, ahead of time, because it is 134 000 numbers. */
  let air = null; const VERB = 1.4;
  function room_(sr) {
    if (air && air.sr === sr) return air; const n = Math.floor(sr * VERB), ch = [new Float32Array(n), new Float32Array(n)];
    ch.forEach((d, c) => {
      let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / n, k = 0.32 + 0.56 * Math.sqrt(t); a = a * k + (Math.random() * 2 - 1) * (1 - k); b += (a - b) * 0.8; d[i] = b / Math.sqrt((1 - k) / (1 + k)) * Math.pow(10, -2.7 * t) * Math.min(1, i / (0.012 * sr)) * Math.min(1, (1 - t) * 8); }
      for (const [ms, g] of c ? [[9, 1.7], [17, -1.4], [29, 1.2], [41, -0.9]] : [[7, 1.8], [21, 1.4], [26, -1.1], [47, 0.9]]) { const o = Math.floor(ms / 1000 * sr); for (let i = 0; i < 40; i++) d[o + i] += g * Math.sin(Math.PI * i / 40) * (Math.random() * 0.4 + 0.8); }
    }); return air = { sr, ch };
  }

  function graph() {
    const v = V = {}, spb = 60 / beat.bpm; at.duck = at.hp = -1; at.lift = at.verb = 1; at.sag = 0; at.lim = 32;      // a new graph stands at its first values: what was remembered of the last one is not true of it
    v.ear = N_(X.createAnalyser()); v.ear.fftSize = 2048; v.wave = new Float32Array(2048);
    v.duck = gain(1, X.destination, v.ear);
    const top = CAP / Math.tanh(1.6), cap = shape(4097, (x) => top * Math.tanh(1.6 * x), v.duck);                // the ceiling: a shaper clamps what it is given, so .7 is all that can leave here
    v.vol = gain(vol * vol, cap); v.gate = gain(0, v.vol);
    // glue, by hand: the compressor of the browser looks 6 ms ahead (that is latency under every key) and lifts quiet things by itself. |x| -> slow -> how much less
    const squeeze = gain(1, v.gate), makeup = gain(2.1, squeeze);
    const less = shape(2049, (x) => (x <= 0 ? 0 : Math.pow(1 + Math.pow(x / 0.13, 3), -0.2) - 1), squeeze.gain), slow = filt('lowpass', 13, -6, less), abs = shape(2049, Math.abs, slow);
    v.hp = filt('highpass', 70, -3, makeup, abs); const mix = v.mix = gain(1, v.hp);

    // returns. They are shut in silence and stay so until the lines behind them have run empty: no echo of before Stop ever comes back
    v.eRet = gain(1, mix); v.rRet = gain(1, mix); v.kRet = gain(1, mix);
    // the room: one for everything
    const rv = v.rv = N_(X.createConvolver()), a = room_(X.sampleRate), ir = X.createBuffer(2, a.ch[0].length, X.sampleRate); ir.getChannelData(0).set(a.ch[0]); ir.getChannelData(1).set(a.ch[1]); const fill = () => { rv.buffer = ir; }; if (given) fill(); else setTimeout(fill, 250); rv.connect(v.rRet);      // handing it over costs a transform of the whole room: not in the very press that wants a note
    const rHp = v.rHp = filt('highpass', 190, -3, rv); rHp.channelCount = 1; rHp.channelCountMode = 'explicit'; v.rIn = gain(1, rHp);
    // the echo goes from side to side and gets darker on the way, like a call over water
    const eL = v.eL = line(2, spb * 0.75), eR = v.eR = line(2, spb * 0.75), dampL = filt('lowpass', 3400, -5, pans(-0.62, v.eRet)), dampR = filt('lowpass', 2900, -5, pans(0.62, v.eRet));
    eL.connect(dampL); eR.connect(dampR); v.fbA = gain(0, eR); v.fbB = gain(0, eL); dampL.connect(v.fbA); dampR.connect(v.fbB); const eHp = filt('highpass', 170, -3, eL); eHp.channelCount = 1; eHp.channelCountMode = 'explicit'; v.eIn = gain(1, eHp);
    // kaleido: three mirrors at golden distances. Fed back before the send, and divided by 1 + .7 + .49, so it can never run away
    v.kFb = gain(0); const kSum = gain(1, v.kFb), kIn = v.kIn = gain(1), kHp = filt('highpass', 240, -3), kLp = filt('lowpass', 5200, -5); kIn.connect(kHp); kHp.connect(kLp); v.taps = [0, 1, 2].map((i) => { const g = gain(Math.pow(0.7, i), kSum, pans([-0.8, 0.8, 0.15][i], v.kRet)), d = line(3, tap(i, spb), g); kLp.connect(d); return d; }); v.kFb.connect(kIn);

    // what goes through the effects: fold beside itself, then the low-pass, then a slow chorus that makes it wet
    const wide = v.wide = gain(1, mix); v.eSend = gain(0, v.eIn); v.rSend = gain(0, v.rIn); v.kSend = gain(0, kIn); for (const s of [v.eSend, v.rSend, v.kSend]) wide.connect(s);
    for (const [d, hz, dep, p] of [[0.0131, 0.27, 0.0016, -0.75], [0.0193, 0.19, 0.0023, 0.75]]) { const c = line(0.05, d, gain(0.3, pans(p, wide))), lfo = N_(X.createOscillator()); lfo.frequency.value = hz; lfo.connect(gain(dep, c.delayTime)); lfo.start(); v[p < 0 ? 'chA' : 'chB'] = c; }
    v.low = filt('lowpass', 4000, 2, wide, v.chA, v.chB);
    v.wet = gain(0, v.low); v.dry = gain(1, v.low); const soft = filt('lowpass', 7500, -4, v.wet), fold = shape(4097, (x) => { let y = ((x * 10 + 1) % 4 + 4) % 4; if (y > 2) y = 4 - y; return y - 1; }, soft); v.pre = gain(0.1, filt('lowpass', 2600, -5, fold));      // one curve for every drive: the drive is the gain before it. What is folded is dulled first, or the top turns to sand
    v.fx = gain(0.95, v.dry, v.pre); v.ghost = gain(1); { const g = gain(1.3, v.eIn, v.rIn); v.ghost.connect(g); v.ghost.connect(gain(0.9, kIn)); }
    v.plain = gain(1, mix); v.world = gain(1, mix, gain(0.18, v.rIn), gain(0.1, v.eIn)); v.kit = gain(1, mix, gain(0.13, v.rIn), gain(0.04, v.eIn));      // toys, spells and drums stand in the same room, with a fixed share of it
    v.tap = N_(X.createAnalyser()); v.tap.fftSize = 2048; v.tap.smoothingTimeConstant = 0; v.tap.minDecibels = -80; v.tap.maxDecibels = -10; for (const s of [v.wide, v.plain, v.kit]) s.connect(v.tap);      // 🥁 for js/beat.js: what is played, before any volume. Toys and spells are no music
    v.ins = [v.fx, v.plain, v.world, v.world];
    v.slots = Array.from({ length: 16 }, () => { const p = pans(0, v.kit), g = gain(0, p); return { g, p, to: v.kit, src: null, end: -1, from: 0 }; });
    fxPut(true); busyT = -9;
  }
  const tap = (i, spb) => Math.min(2.9, spb * 0.375 * Math.pow(1.6180339887, i));

  // ── the way to the bank: one buffer for ever, sent once a frame, or at the end of the event that struck ──
  const MANY = 24, M = new Float64Array(MANY * WORDS + 1), few = new Float64Array(5 * WORDS + 1), log = new Float64Array(64 * WORDS); let nM = 0, nLog = 0, ids = 0, asap = false, bank = null, busyT = -9;
  function put(op, id, when, hz, peak, wave, cut, pan, len, att, bus) {
    if (nM === MANY) { if (ready) post(); else { M.copyWithin(0, WORDS); nM--; } }
    const j = nM++ * WORDS; M[j] = op; M[j + 1] = id; M[j + 2] = when; M[j + 3] = hz; M[j + 4] = peak; M[j + 5] = wave; M[j + 6] = cut; M[j + 7] = pan; M[j + 8] = len; M[j + 9] = att; M[j + 10] = bus;
    const k = nLog++ % 64 * WORDS; for (let i = 0; i < WORDS; i++) log[k + i] = M[j + i];
    if (!asap && !given) { asap = true; queueMicrotask(soon); }                       // a mouse, a finger on glass, a computer key: they strike between two frames and must not wait for the next one
  }
  function soon() { asap = false; flush(); }
  function post() { if (!nM) return; let b = M; if (nM <= 5) { b = few; for (let i = nM * WORDS - 1; i >= 0; i--) b[i] = M[i]; } b[nM * WORDS] = -1; nM = 0; bank(b); }
  function flush() { if (!X || !ready) return; if (on && !hushed) lanes(); post(); }

  function build() {
    try { X = given || new (globalThis.AudioContext || globalThis.webkitAudioContext)({ latencyHint: 'interactive' }); } catch (e) { console.warn('[voice]', e.message); X = null; return false; }
    graph(); readyP = open_().then(() => { ready = true; post(); return true; }, (e) => { console.warn('[voice]', e && e.message); return false; }); drums(); return true;
  }
  async function open_() {
    if (X.audioWorklet && typeof AudioWorkletNode !== 'undefined') try {
      const url = URL.createObjectURL(new Blob([`(${bankCode})()`], { type: 'application/javascript' })); try { await X.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
      const n = N_(new AudioWorkletNode(X, 'goo-voices', { numberOfInputs: 0, numberOfOutputs: 4, outputChannelCount: [2, 1, 2, 2] })); n.connect(V.fx, 0); n.connect(V.ghost, 1); n.connect(V.plain, 2); n.connect(V.world, 3);
      n.port.onmessage = (e) => { busy = e.data; }; n.onprocessorerror = () => { console.warn('[voice] the bank fell over, plain notes from here on'); n.disconnect(); bank = plain(); }; bank = (b) => n.port.postMessage(b); V.bank = n; return;
    } catch (e) { console.warn('[voice] no worklet, plain notes:', e && e.message); }
    bank = plain();
  }

  /** Without an AudioWorklet (an old browser, a hub without https): twelve notes made of ordinary nodes, the same messages, the same shapes. No shimmer. */
  function plain() {
    const R = 12, im = new Float32Array(17); [1, 2, 4, 8, 16].forEach((p, i) => { im[p] = 0.62 * Math.pow(2, -0.7 * i); }); const wave = X.createPeriodicWave(new Float32Array(17), im, { disableNormalization: true }), pool = Array.from({ length: R }, () => ({ o: null, g: null, l: null, f: null, id: -1, end: -1, from: 0 })), lanes_ = []; let hiss = null;
    const end = (q, T, tau) => { if (q.g) { to_(q.g.gain, 0, tau, T); try { q.o.stop(T + tau * 8); } catch (e) { /* it has stopped */ } } q.id = -1; q.end = T + tau * 8; };
    return (b) => {
      const T = X.currentTime; for (let j = 0; b[j] >= 0; j += WORDS) {
        const op = b[j], id = b[j + 1];
        if (op < 2) {
          let q = pool.find((p) => p.end <= T); if (!q) { q = pool.reduce((a, p) => (p.from < a.from ? p : a)); end(q, T, 0.004); } const t = Math.max(T, b[j + 2]), len = Math.max(0.03, b[j + 8]), a = Math.max(0.002, b[j + 9]), w = Math.round(b[j + 5]), pk = b[j + 4] * [1, 1, 0.6, 0.42, 0.86, 1][w];
          const o = X.createOscillator(), f = X.createBiquadFilter(), g = X.createGain(), l = X.createGain(), p = X.createStereoPanner ? X.createStereoPanner() : X.createGain(); if (w === 4) o.setPeriodicWave(wave); else o.type = ['sine', 'triangle', 'sawtooth', 'square', 'sine', 'triangle'][w]; o.frequency.value = b[j + 3]; f.type = 'lowpass'; f.frequency.value = b[j + 6]; f.Q.value = -2; if (p.pan) p.pan.value = clamp(b[j + 7], -1, 1);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + a); o.connect(f); f.connect(g); g.connect(l); l.connect(p); p.connect(V.ins[b[j + 10] | 0]); o.onended = () => p.disconnect(); o.start(t); q.o = o; q.f = f; q.g = g; q.l = l; q.from = t;
          if (op === 1) { g.gain.setTargetAtTime(pk * 0.32, t + a, len); q.id = id; q.end = T + 12; o.stop(T + 12); } else { g.gain.setTargetAtTime(0, t + a, len * 0.3); q.id = -1; q.end = t + len * 1.6; o.stop(q.end); }
        } else if (op === 2) { const q = pool.find((p) => p.id === id); if (q) end(q, T, 0.1); }
        else if (op === 3) { const q = pool.find((p) => p.id === id); if (q) { if (b[j + 3] > 0) to_(q.o.frequency, b[j + 3], 0.008); if (b[j + 4] > 0) to_(q.l.gain, b[j + 4], 0.02); if (b[j + 6] > 0) to_(q.f.frequency, b[j + 6], 0.02); } }
        else if (op === 5) { for (const q of pool) if (q.end > T) end(q, T, 0.012); for (const q of lanes_) if (q) to_(q.g.gain, 0, 0.012); }
        else if (op === 6) {
          if (!hiss) { hiss = X.createBufferSource(); const n = X.createBuffer(1, X.sampleRate, X.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; hiss.buffer = n; hiss.loop = true; hiss.start(); }
          let q = lanes_[id]; if (!q) { q = lanes_[id] = { g: gain(0), a: X.createOscillator(), b: X.createOscillator(), m: null, n: null, f: null }; const p = q.p = pans(0, V.world); q.g.connect(p); q.t = gain(1, q.g); q.f = filt('lowpass', 800, 0, q.t); q.h = filt('bandpass', 800, 1, q.g); q.a.type = 'triangle'; q.b.type = 'sawtooth'; q.a.connect(q.f); q.m = gain(0, q.f); q.b.connect(q.m); q.n = gain(0, q.h); hiss.connect(q.n); q.a.start(); q.b.start(); }
          to_(q.a.frequency, b[j + 3], 0.02); to_(q.b.frequency, b[j + 4], 0.02); to_(q.m.gain, b[j + 5] * 0.5, 0.03); to_(q.t.gain, 1 - ss(0.86, 1, b[j + 6]), 0.02); to_(q.n.gain, b[j + 6] * 1.5, 0.03); to_(q.f.frequency, b[j + 7], 0.02); to_(q.h.frequency, b[j + 7], 0.02); to_(q.h.Q, b[j + 8], 0.03); to_(q.f.Q, Math.min(12, b[j + 8]), 0.03); to_(q.g.gain, b[j + 9] * 0.28, 0.025); if (q.p.pan) to_(q.p.pan, b[j + 10], 0.03);
        }
      }
    };
  }

  // ── where a sound stands ── a pan and a distance, taken once: a strike does not move
  function place(x, y, z) {
    at.pan = 0; at.near = 1; if (!fin(x) || !fin(y) || !fin(z) || !kit.camera) return; const m = kit.camera.matrixWorld.elements, dx = x - m[12], dy = y - m[13], dz = z - m[14], d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) + 1e-4;
    at.pan = 0.85 * (dx * m[0] + dy * m[1] + dz * m[2]) / d * (d / (d + 0.12)); at.near = 1 / (1 + d2 / 35);
  }
  const deep = (hz) => { while (hz < 41) hz *= 2; return Math.min(hz, 9000); };              // under 41 Hz there is only headroom to lose
  const share = [1, 1, 0.85, 0.9], may = (bus) => { if (!on || hushed || !X || bus === THINGS && !things) return false; at.used = clock(); if (bus <= DRY) at.music = at.used; if (bus <= DRY && at.open > 0) quickly(); if (!given && X.state !== 'running') rouse(); return true; };
  /** Bright opens the notes themselves too: the low-pass of the rack alone lies above most of them, and the slider then does nothing over the larger half of its way. 1 at the place where it starts */
  const airy = (bus) => (bus === FX ? Math.pow(2, (F[0] > 0.7 ? 4 : 1.5) * (F[0] - 0.7)) : 1);
  /** Something that goes on for longer than the sleep of the context: whoever draws one long stroke strikes nothing, and nothing else would wake it */
  function nudge() { if (given || !X || !on || hushed || X.state === 'running') return; const t = clock(); if (t - at.nudge < 0.25) return; at.nudge = t; rouse(); }
  // a toy is never the loudest thing out of nowhere: twelve decibels over what sounds, and half of full when nothing does
  const meek = (bus, vel) => { vel = clamp(vel, 0, 1); return bus >= THINGS ? Math.min(vel, Math.max(0.55, at.level * 4)) : vel; };
  const rise = (bus, att) => { att = att > 0 ? att : 0.006; if (bus >= THINGS) att = Math.max(att, 0.003); return calm() ? att * 2 : att; };

  function pluck(bus, hz, vel, wave, cut, len, att, x, y, z, when = 0) {
    if (!(hz > 0 && vel > 0) || !may(bus)) return 0; place(x, y, z); put(0, 0, when > 0 ? when : 0, deep(hz), 0.22 * meek(bus, vel) * share[bus] * at.near, fin(wave) ? wave : 1, clamp((cut > 0 ? cut : 2400) * airy(bus), 80, 14000) * (0.6 + 0.4 * at.near), at.pan, len > 0 ? Math.min(len, 8) : 0.4, rise(bus, att), bus); return 1;
  }
  const fxOf = new Float64Array(64);      // which of the held ones go through the rack: a bend must turn the same filter the same way
  function hold(bus, hz, vel, wave, cut, decay, x, y, z) {
    if (!(hz > 0 && vel > 0) || !may(bus)) return 0; place(x, y, z); if (++ids > 1e9) ids = 1; fxOf[ids & 63] = bus === FX ? ids : 0; put(1, ids, 0, deep(hz), 0.22 * meek(bus, vel) * share[bus] * at.near, fin(wave) ? wave : 1, clamp((cut > 0 ? cut : 2400) * airy(bus), 80, 14000) * (0.6 + 0.4 * at.near), at.pan, decay > 0 ? decay : 0.9, rise(bus, 0.005), bus); return ids;
  }
  function bend(id, hz, level, cut) { if (!(id > 0) || !on || hushed) return; at.used = clock(); put(3, id, 0, hz > 0 ? deep(hz) : 0, level > 0 ? Math.min(level, 1.5) : 0, 0, cut > 0 ? clamp(cut * airy(fxOf[id & 63] === id ? FX : DRY), 80, 14000) : 0, 0, 0, 0, 0); if (X && X.state !== 'running') nudge(); }
  function free(id) { if (id > 0 && X) put(2, id, 0, 0, 0, 0, 0, 0, 0, 0, 0); }

  // ── 8 lasting voices ── a handle that lost its lane says live = false; each lane deals its handles in turn, so an old owner cannot reach the new one
  const lane = Array.from({ length: 8 }, (_, i) => { const o = { i, prio: 0, own: null, dirty: false, sent: -9, v: new Float64Array(8), was: new Float64Array(8), deal: 0, left: 0, hands: null }; o.hands = Array.from({ length: 4 }, () => { const h = { live: false, set(a, b, m, n, band, q, level, x, y, z) { if (!h.live) return; place(x, y, z); const v = o.v; v[0] = clamp(a > 0 ? a : 110, 30, 9000); v[1] = clamp(b > 0 ? b : v[0], 30, 9000); v[2] = clamp(m || 0); v[3] = clamp(n || 0); v[4] = clamp(band > 0 ? band : 1200, 60, 12000); v[5] = clamp(q || 0, 0, 18); v[6] = level > 0 ? Math.min(1, level) * at.near : 0; v[7] = at.pan; o.dirty = true; if (v[6] > 0.001) { at.used = clock(); if (X.state !== 'running') nudge(); } }, free() { if (h.live) { h.live = false; o.own = null; hold_(o); } } }; return h; }); return o; });
  function hold_(o) { if (X) put(6, o.i, 0, o.v[0] || 110, o.v[1] || 110, o.v[2], o.v[3], o.v[4] || 800, o.v[5], 0, o.v[7]); o.v[6] = o.was[6] = 0; o.dirty = false; o.left = clock(); }
  function stream(prio = 0) {
    if (!on || hushed || !X) return null; let o = null; for (const q of lane) if (!q.own && (!o || q.left < o.left)) o = q;      // the one that has been still for longest, so that nobody starts inside another's last breath
     if (!o) { for (const q of lane) if (q.prio < prio && (!o || q.prio < o.prio)) o = q; if (!o) return null; o.own.live = false; }
    o.prio = prio; o.v[6] = 0; o.sent = -9; const h = o.own = o.hands[o.deal = (o.deal + 1) % 4]; h.live = true; return h;
  }
  function lanes() {
    const now = clock(); for (const o of lane) { if (!o.dirty) continue; const v = o.v, w = o.was; let far = now - o.sent > 0.2; if (!far) for (let i = 0; i < 8; i++) if (Math.abs(v[i] - w[i]) > (i < 6 ? 0.004 * Math.abs(w[i]) + 1e-4 : 0.002)) { far = true; break; }
      if (!far) continue; for (let i = 0; i < 8; i++) w[i] = v[i]; o.sent = now; o.dirty = false; put(6, o.i, 0, v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7]); }
  }

  // ── baked sounds ── drawn off to the side, one after another. They need no permission and no context, so the very first touch already finds its sound
  const baked = new Map(), jobs = []; let oven = false; const rest_ = (ms) => new Promise((r) => setTimeout(r, ms));
  function bake(name, sec, draw) { const had = baked.get(name); if (had) return had.p; const o = { buf: null, sec, p: null }; baked.set(name, o); o.p = new Promise((done) => jobs.push({ name, sec, draw, o, done })); heat(); return o.p; }
  async function heat() {
    if (oven) return; oven = true; await null;
    while (jobs.length) {
      const j = jobs.shift(); try {
        const sr = X ? X.sampleRate : 48000, C = new (globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext)(1, Math.ceil(j.sec * sr), sr); j.draw(C, 0); const b = await C.startRendering(), d = b.getChannelData(0), n = d.length, f = Math.min(n, Math.floor(sr * 0.006)); let top = 0;
        for (let i = 0; i < n; i++) { if (!fin(d[i])) d[i] = 0; top = Math.max(top, Math.abs(d[i])); } if (top > 1) for (let i = 0; i < n; i++) d[i] /= top; for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f;      // whatever was drawn: no louder than one, and it ends in nothing
        j.o.buf = b; j.done(true);
      } catch (e) { console.warn('[voice] bake', j.name, e && e.message); j.done(false); } if (!given && jobs.length) await rest_(20);
    } oven = false;
  }
  function shoot(b, to, vel, rate, x, y, z, when, att) {
    const T = X.currentTime, t = when > T ? when : T; if (when > 0 && when < T - 0.1) return 0; let s = null, old = null, n = 0; for (const q of V.slots) { if (q.end <= T) { if (!s) s = q; } else { n++; if (!old || q.from < old.from) old = q; } }
    if (n >= 12 && old) { old.g.gain.cancelScheduledValues(T); old.g.gain.setTargetAtTime(0, T, 0.004); try { old.src.stop(T + 0.03); } catch (e) { /* over already */ } old.end = T + 0.03; } if (!s) return 0;      // twelve sound, four more stand by so that the thirteenth need not cut the first one off
    place(x, y, z); if (s.to !== to) { s.p.disconnect(); s.p.connect(s.to = to); } if (s.p.pan) s.p.pan.value = at.pan; const a = X.createBufferSource(); a.buffer = b; a.playbackRate.value = clamp(rate > 0 ? rate : 1, 0.2, 5); a.connect(s.g); const g = s.g.gain, v = 0.5 * vel * at.near;
    g.cancelScheduledValues(0); if (att > 0) { g.setValueAtTime(0, t); g.linearRampToValueAtTime(v, t + att); } else g.setValueAtTime(v, t); a.start(t); s.src = a; s.from = t; s.end = t + b.duration / a.playbackRate.value + 0.01; return 1;
  }
  function hit(bus, name, vel, rate, x, y, z, when = 0) { const b = baked.get(name); if (!b || !b.buf || !(vel > 0) || !may(bus)) return 0; return shoot(b.buf, V.ins[bus], meek(bus, vel) * share[bus], rate, x, y, z, when, bus >= THINGS ? (calm() ? 0.006 : 0.003) : 0); }

  // ── drums ── four sounds at three depths: the middle, the petals, the rim
  const DRUM = [0, 1, 2, 3].map((k) => [0, 1, 2].map((r) => 'd' + k + r));
  function drawDrum(k, r) {
    const pm = [1, 0.85, 0.72][r], gm = [1, 0.6, 0.38][r]; return (C, t) => {
      const G = (v, to) => { const g = C.createGain(); g.gain.value = v; g.connect(to); return g; }, tone = (type, to) => { const o = C.createOscillator(); o.type = type; o.connect(to); o.start(t); return o.frequency; }, hiss = (to) => { const n = C.createBufferSource(), b = C.createBuffer(1, C.length, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; n.buffer = b; n.connect(to); n.start(t); }, band = (type, hz, q, to) => { const f = C.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; };
      const fall = (g, v, s, up = 0.0012) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + up); g.gain.exponentialRampToValueAtTime(0.0008, t + s); return g; }, warm = C.createWaveShaper(); { const c = new Float32Array(1025); for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * 1.7) / Math.tanh(1.7); warm.curve = c; warm.connect(C.destination); }
      if (k === 0) { const g = fall(G(0, warm), 0.8 * gm, 0.34), f = tone('sine', g); f.setValueAtTime(165 * pm, t); f.exponentialRampToValueAtTime(49 * pm, t + 0.11); const g2 = fall(G(0, warm), 0.16 * gm, 0.12), f2 = tone('triangle', g2); f2.setValueAtTime(330 * pm, t); f2.exponentialRampToValueAtTime(98 * pm, t + 0.09); hiss(band('lowpass', 1900, 0, fall(G(0, C.destination), 0.1 * gm, 0.018))); }     // the body, an octave for small speakers, and the finger that lands
      else if (k === 1) { const lp = band('lowpass', 6200, -3, C.destination); hiss(band('bandpass', 1750 * pm, 0.8, fall(G(0, lp), 0.62 * gm, 0.15))); hiss(band('bandpass', 4200 * pm, 0.9, fall(G(0, lp), 0.2 * gm, 0.2, 0.004))); const f = tone('triangle', fall(G(0, warm), 0.34 * gm, 0.1)); f.setValueAtTime(228 * pm, t); f.exponentialRampToValueAtTime(186 * pm, t + 0.05); }
      else if (k === 2) { const lp = band('lowpass', 10500, -3, C.destination); hiss(band('highpass', 6800, 0, fall(G(0, lp), 0.34 * gm, [0.055, 0.09, 0.2][r], 0.0016))); for (const hz of [5230, 6710]) tone('sine', fall(G(0, lp), 0.022 * gm, [0.05, 0.09, 0.22][r], 0.002)).value = hz * pm; }      // two thin glasses in the breath of it: the rim rings longer
      else { const g = G(0, C.destination); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.6 * gm, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13); for (const [type, m, v] of [['sine', 1, 1], ['triangle', 2, 0.12]]) { const f = tone(type, G(v, g)); f.setValueAtTime(280 * pm * m, t); f.exponentialRampToValueAtTime(920 * pm * m, t + 0.028); f.exponentialRampToValueAtTime(340 * pm * m, t + 0.1); } }
    };
  }
  function drums() { for (let k = 0; k < 4; k++) for (let r = 0; r < 3; r++) bake(DRUM[k][r], [0.36, 0.24, 0.24, 0.15][k], drawDrum(k, r)); }
  /** bus is optional: drums stand dry with a little of the room round them; with FX they go through the effects like the keys. */
  function drum(k, ring, vel, x, y, z, when = 0, bus = DRY) { if (!(k >= 0 && k < 4) || !(vel > 0) || !may(bus)) return 0; const b = baked.get(DRUM[k | 0][clamp(ring | 0, 0, 2)]); if (!b || !b.buf) return 0; const v = clamp(vel); return shoot(b.buf, bus === FX ? V.fx : V.kit, [1.45, 1.6, 2.3, 1.7][k | 0] * v, 0.985 + Math.random() * 0.03, x, y, z, when, v < 0.4 && k < 2 ? 0.0025 : 0); }

  // ── the key ── everybody's notes come from this one table
  const key = {
    words: NAMES, i: 0, n: 5, semis: SCALES[0],
    set(i, own = true) { i = clamp(Math.round(+i || 0), 0, 3); if (i === key.i) return; key.i = i; key.semis = SCALES[i]; key.n = key.semis.length; if (own) { later(); clockTold = false; } dress(); },
    note(deg, oct = 0) { deg = Math.round(deg); const n = key.n, o = Math.floor(deg / n); return deep(ROOT * Math.pow(2, key.semis[deg - o * n] / 12 + o + oct - 1)); },
    five(d, oct = 0) { d = Math.round(d); const o = Math.floor(d / 5); return key.note(FRIENDS[key.i][d - o * 5], o + oct); },
    near(hz) { if (!(hz > 0)) return ROOT; const s = 12 * Math.log2(hz / ROOT), o = Math.floor(s / 12), r = s - 12 * o; let best = 12, far = 12 - r; for (let i = 0; i < key.n; i++) { const d = Math.abs(key.semis[i] - r); if (d < far) { far = d; best = key.semis[i]; } } return deep(ROOT * Math.pow(2, o + best / 12)); },
  };

  // ── 🌀 the beat ── a line through time: p beats at the moment c (audio) and s (page). It is drawn anew every frame, so it can lean without ever jumping
  const B = { want: 84, rate: 84, p: 0, c: 0, s: 0, live: false, top: 0, skew: 0, fresh: true, delay: 0.02, asked: -99, lent: false, stay: false, up: -1, song: 0, off: 0 }, shared = { on: false, bpm: 84, t0: 0, mine: 0, song: false }, pend = { on: false, bpm: 84, key: 0, t0: 0, song: false }; let clockTold = true, clockT = -9;
  const live = () => !!X && (!!given || X.state === 'running'), lag = () => (given ? 0 : clamp(X.baseLatency || 0.01, 0, 0.2) + (X.outputLatency > 0 && X.outputLatency < 1 ? X.outputLatency : 0.02));
  const beat = {
    get bpm() { return B.rate; }, get lent() { return B.lent; },
    set(bpm) { bpm = clamp(+bpm || 84, 60, 160); B.want = bpm; if (!B.lent) { move(); B.rate = bpm; shared.on = pend.on = shared.song = false; clockTold = false; } later(); },
    pos() { return B.p + B.rate / 60 * (B.live && live() ? X.currentTime - B.c : clock() - B.s); },
    heard() { return B.live && live() ? B.p + B.rate / 60 * (clock() + B.skew - B.delay - B.c) : beat.pos(); },
    at(pos) { B.asked = clock(); if (X) at.used = B.asked; return (B.live && live() ? B.c : B.s) + (pos - B.p) * 60 / B.rate; },
    next(div = 1) { return Math.ceil(beat.pos() * div - 1e-6) / div; },
  };
  function move() { let p = beat.pos(); if (!(Math.abs(p) < 1e8)) { p = B.top = 0; shared.on = pend.on = false; } if (p < B.top) p = B.top; B.top = B.p = p; B.s = clock(); B.live = live(); if (X) B.c = X.currentTime; }
  const net = () => (kit.net ? kit.net() : null), near = (x) => x - Math.round(x);
  function step_(dt) {
    move(); const sub = kit.sub, N = net(), now = B.s, looping = now - B.asked < 1; let goal = B.want, err = 0, leans = false, snap = false;
    if (B.live) { const raw = B.c - now; B.skew = B.fresh || Math.abs(raw - B.skew) > 0.15 ? raw : B.skew + (raw - B.skew) * (1 - Math.exp(-dt / 1.5)); B.fresh = false; const d = lag(); B.delay += clamp(d - B.delay, -dt * 0.1, dt * 0.1); } else B.fresh = true;
    if (N) {      // several devices, one bar: it hangs on the clock of the hub
      if (B.up < 0) B.up = now; if (pend.on && (!looping || Math.floor(B.p / 4) !== Math.floor((B.p + B.rate / 60 * dt) / 4))) { pend.on = false; snap = true; shared.on = true; shared.bpm = pend.bpm; shared.song = pend.song; if (!pend.song) B.want = pend.bpm; shared.t0 = pend.t0; key.set(pend.key, false); later(); }
      if (shared.on) { goal = shared.bpm; err = (N.clock() - shared.t0) * goal / 60 - B.p; }
      // 🥁 a loop that begins over a song joins the song: then the room's clock is the song's, with an `m` in it, and nobody keeps that tempo as their own. When both are over, whoever told it tells their own again
      const M = kit.beat && kit.beat.lead; if (M) B.song = now; const off = M && shared.song ? Math.abs(near(M.pos - beat.heard())) : 0; B.off = off > 0.04 || M && looping && !shared.song ? B.off + dt : 0; const join = !!M && looping && !pend.on && now - B.up > 1.5 && (shared.song ? kit.beat.sends && now - clockT > 8 && B.off > 0.5 : B.off > 0.1 + 0.2 * ((N.id | 0) % 4)), over = shared.song && !looping && !pend.on && now - B.song > (shared.t0 === shared.mine ? 2 : 5); if (over) { clockTold = shared.song = false; clockT = -9; }
      if ((!clockTold || join || !shared.on && !pend.on && looping && now - B.up > 1.5) && now - clockT > 0.5) { clockTold = true; clockT = now; shared.on = true; shared.song = join; shared.bpm = goal = Math.round((join ? M.bpm : B.want) * 100) / 100; if (!join) B.want = goal; shared.t0 = shared.mine = N.clock() - (B.p + (join ? near(M.pos - beat.heard()) : 0)) * 60 / goal; err = join ? (N.clock() - shared.t0) * goal / 60 - B.p : 0; try { N.set('ins/clock', { v: 1, bpm: goal, key: key.i, t0: shared.t0, by: N.id, ...(join ? { m: 1 } : {}) }); } catch (e) { /* it stays here */ } }
    } else { shared.on = pend.on = shared.song = false; B.up = -1; clockTold = true; }
    if (!shared.on && clockTold && sub && sub.running && !sub.calibrating && sub.rate > 0) {      // the pulse leads, always, and never learns that it is followed
      const m = 60 * sub.rate, n = clamp(Math.round(B.want / m), Math.ceil(60 / m - 1e-9), Math.floor(160 / m + 1e-9)), f = sub.felt ? sub.felt(performance.now()) : null; if (n >= 1) { leans = true; goal = n * m; if (f) { err = (f.phase - 0.5) * n - beat.heard(); err -= Math.round(err); } }      // its fullest moment falls on a beat
    }
    { const M = kit.beat && kit.beat.lead; if (!leans && M && !(shared.on && shared.song && looping)) { leans = true; goal = M.bpm; err = near(M.pos - beat.heard()); } }      // 🥁 and after the pulse the music that is heard: js/beat.js. Which beat of it begins a bar nobody knows, so to the nearest beat is near enough
    if (B.lent !== leans) { B.lent = leans; B.stay = !leans; }
    if (!looping || snap || Math.abs(err) > 4) { B.rate = goal; B.stay = false; if (Math.abs(err) < 0.03) err *= 0.1; else if (err < 0 && leans) err += 1; B.p += err; B.top = B.p; }      // nobody hears the grid: it may simply be right
    else if (leans || shared.on || B.stay) { const r = goal * (1 + clamp(err * 0.25, -0.04, 0.04)), most = B.rate * 0.02 * dt; B.rate += clamp(r - B.rate, -most, most); if (B.stay && Math.abs(goal - B.rate) < 0.01) B.stay = false; } else B.rate = goal;
  }
  const FAR = 1e6;      // eleven days: no evening is that long
  /** `ins/clock` from the hub: taken at the next bar. Whoever drags a slider hears their own older words come back: those are not news. */
  function news(v, by) { const N = net(); if (v && N && (by ?? v.by) === N.id && (v.t0 !== shared.mine || !clockTold)) return; if (!v || v.v !== 1 || !fin(v.bpm) || !fin(v.t0) || !fin(v.key) || v.bpm < 60 || v.bpm > 160 || v.key < 0 || v.key > 3) return;
    if (N && !(Math.abs(v.t0 - N.clock()) < FAR)) return;      // a bar that began before there were people: beyond a certain size counting by one stands still, and whoever counts never comes home. Not taken, so the first of us who plays gives the room a clock that can be read
    if (shared.on && Math.abs(v.t0 - shared.t0) < 1e-4 && Math.abs(v.bpm - shared.bpm) < 0.02 && v.key === key.i) { pend.on = false; return; } pend.on = true; pend.bpm = v.bpm; pend.key = Math.round(v.key); pend.t0 = v.t0; pend.song = v.m === 1; }

  // ── the rack's knobs ──
  const F = new Float64Array(FX0), sent = new Float64Array(6).fill(-9); let spbSent = 0;
  const fx = {
    get(name) { const i = FXN.indexOf(name); return i < 0 ? 0 : F[i]; },
    set(name, v) { const i = FXN.indexOf(name); if (i < 0 || !fin(v)) return; v = clamp(v); if (v === F[i]) return; F[i] = v; later(); },
    /** The pool: across is brightness and fold, deep is space. The numbers of the page's own pad, with soft edges instead of switches. */
    xy(x, y) { x = clamp(x); y = clamp(y); const k = ss(0.15, 0.25, y); fx.set('bright', 0.22 + 0.78 * x); fx.set('fold', clamp((x - 0.18) / 0.82) * 0.85); fx.set('echo', 0.12 + 0.72 * y); fx.set('space', 0.15 + 0.75 * y); fx.set('shimmer', 0.82 * y * k); },
  };
  function fxPut(now = false) {
    const T = X.currentTime, set = (p, v, tau = 0.03) => { if (now) p.value = v; else p.setTargetAtTime(v, T, tau); }; let any = false;
    for (let i = 0; i < 6; i++) { if (!now && Math.abs(F[i] - sent[i]) <= 0.004 && !(F[i] !== sent[i] && (F[i] === 0 || F[i] === 1))) continue; const v = sent[i] = F[i]; any = true;
      if (i === 0) set(V.low.frequency, 210 * Math.pow(18000 / 210, v < 0.7 ? 0.7 * Math.pow(v / 0.7, 1.35) : v));      // a little more of its way is spent down there, where one hears it
      else if (i === 1) { const k = 1 + 15 * v, m = at.sag > 2 ? 0 : 0.6 * ss(0, 0.2, v); set(V.pre.gain, k / 10); set(V.wet.gain, m * 1.15 / Math.pow(k, 0.72)); set(V.dry.gain, 1 - 0.8 * m); }
      else if (i === 2) { set(V.eSend.gain, 0.12 * ss(0, 0.1, v) + 0.5 * v); if (!hushed && !at.wet && !at.dip) { set(V.fbA.gain, 0.2 + 0.58 * v); set(V.fbB.gain, 0.2 + 0.58 * v); } }
      else if (i === 3) set(V.rSend.gain, 0.85 * v * (1 + ss(0.25, 1, v))); else if (i === 4) { set(V.kSend.gain, 0.8 * v); if (!hushed && !at.wet && !at.dip) set(V.kFb.gain, 0.72 * v / 2.19); } else put(4, 0, 0, 0.25 * v, 0, 0, 0, 0, 0, 0, 0); }
    if (any && (sent[0] >= 0)) set(V.low.Q, Math.min(9, 1.2 + 3.2 * F[1]));
    tune(now);
  }
  /** The echoes learn a new tempo all at once and out of hearing. Pulled along behind a slider they would crackle: five lines, read faster or slower than they are written.
   *  So: wait until the tempo stands still (or for four seconds, when it leans and leans), shut mouth and memory of the lines for a blink, set them, open again. While the returns are shut after a silence nobody hears it anyway */
  const jump = (p, v) => { p.cancelScheduledValues(X.currentTime); p.setValueAtTime(v, X.currentTime); };
  function tune(now) {
    const spb = 60 / B.rate, t = clock(), T = X.currentTime; if (hushed || at.wet) at.dip = 0;
    if (at.dip) { if (T - at.dipT < 0.055) return; at.dip = 0; lines(spb, false); for (const g of [V.eRet, V.kRet]) to_(g.gain, 1, 0.02); sent[2] = sent[4] = -9; return; }
    if (Math.abs(spb - at.spb) > 0.002 * spb) { at.spb = spb; at.spbT = t; } if (Math.abs(spb - spbSent) <= 0.004 * spb && !now) { at.spbFrom = t; return; } if (now || hushed || at.wet) { lines(spb, now); return; }
    if (t - at.spbT < 0.2 && t - at.spbFrom < 4) return; at.dip = 1; at.dipT = T; for (const g of [V.eRet, V.kRet, V.fbA, V.fbB, V.kFb]) to_(g.gain, 0, 0.011);
  }
  function lines(spb, now) { spbSent = spb; at.spbFrom = clock(); for (const [p, v] of [[V.eL.delayTime, spb * 0.75], [V.eR.delayTime, spb * 0.75], [V.taps[0].delayTime, tap(0, spb)], [V.taps[1].delayTime, tap(1, spb)], [V.taps[2].delayTime, tap(2, spb)]]) if (now) p.value = v; else jump(p, v); }

  // ── loudness and what is remembered ──
  let vol = 0.6, dirty = false; function later() { dirty = true; at.save = clock() + 1; }
  function setVolume(v) { if (!fin(v)) return; vol = clamp(v); if (X) to_(V.vol.gain, vol * vol, 0.027); later(); }
  function save() { dirty = false; keep('volume', vol); keep('bpm', B.want); keep('key', key.i); const o = {}; FXN.forEach((n, i) => { o[n] = Math.round(F[i] * 1000) / 1000; }); keep('fx', o); }
  /** Until edition 3 a pair of sinking arms took twelve points off the volume, each time, for good. What is kept from then under the usual value says nothing about what anybody wanted: once, it is put back */
  let healed = false;      // only the arms made steps of twelve points down from sixty. Any other number was chosen, and stays
  function mended() { const v = kept('volume'); if (kept('volumeOk')) return v; keep('volumeOk', 1); if (typeof v === 'number' && v < 0.599) { const n = (0.6 - v) / 0.12; if (Math.abs(n - Math.round(n)) < 1e-6) { keep('volume', 0.6); healed = true; return 0.6; } } return v; }
  function load() { vol = num(given ? kept('volume') : mended(), 0, 1, 0.6); B.want = B.rate = num(kept('bpm'), 60, 160, 84); const k = num(kept('key'), 0, 3, 0) | 0; key.i = k; key.semis = SCALES[k]; key.n = key.semis.length; const f = kept('fx'); FXN.forEach((n, i) => { F[i] = num(f && f[n], 0, 1, FX0[i]); }); }
  load(); B.s = clock();

  // ── on, off, silence ──
  let nap = 0; function rouse() { if (given || !X || X.state === 'running' || X.state === 'closed') return; const p = X.resume(); if (p && p.catch) p.catch(() => {}); }
  function doze(ms) { if (given) return; clearTimeout(nap); nap = setTimeout(() => { if (X && (!on || hushed) && X.state === 'running') { const p = X.suspend(); if (p && p.catch) p.catch(() => {}); } }, ms); }
  function open(tau) {      // the lines may still hold what was cut off: their returns wait until they have run dry, the dry sound does not
    const T = X.currentTime, wet = Math.max(T, at.shutX + 1.7); clearTimeout(nap); at.dip = 0; at.fair = clock() + 3; rouse(); to_(V.gate.gain, 1, tau); at.open = tau > 0.05 ? T + tau * 3 : 0;
    for (const g of [V.eIn, V.rIn, V.kIn]) to_(g.gain, 1, 0.01); for (const g of [V.eRet, V.rRet, V.kRet]) to_(g.gain, 1, 0.08, wet); at.wet = wet; at.used = clock();
  }
  function quickly() { if (at.level < 0.01 || X.currentTime > at.open) { if (X.currentTime < at.open) to_(V.gate.gain, 1, 0.01); at.open = 0; } }      // somebody plays while the gate still rises, and nothing else sounds: then it need not rise slowly
  function unlock() { if (!X && !build()) return Promise.resolve(false); rouse(); if (!on) { if (asked === '1') return start(); doze(1500); } return readyP; }
  function start() {
    asked = '1'; keep('sound', '1'); try { if (!given && navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* iPhones: otherwise the mute switch silences it */ }
    if (X && X.state === 'closed') { X = null; ready = false; } if (!X && !build()) return Promise.resolve(false); if (on && !hushed) { rouse(); return readyP; } on = true; hushed = false; at.sagWait = 25; if (at.sag) { at.sag = 0; eased(); } open(0.13); dress(); if (healed) { healed = false; setTimeout(() => say('The volume is back to its usual 60 %. Sinking arms had lowered it', 7), 2500); } return readyP;
  }
  /** true when something was sounding: then the page may say so. */
  function silence() {
    era++; const was = on && !hushed && at.level > 0.004; if (!X) { hushed = on; return false; } if (hushed || !on) return was; hushed = true; const T = X.currentTime; at.shut = clock(); at.shutX = T; at.open = 0;
    to_(V.gate.gain, 0, 0.012); for (const g of [V.eIn, V.rIn, V.kIn, V.eRet, V.rRet, V.kRet, V.fbA, V.fbB, V.kFb]) to_(g.gain, 0, 0.012);
    for (const s of V.slots) if (s.end > T) { try { s.src.stop(T + 0.15); } catch (e) { /* over already */ } s.end = T + 0.15; } for (const o of lane) { if (o.own) o.own.live = false; o.own = null; o.dirty = false; o.v[6] = 0; }
    nM = 0; put(5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0); if (ready) post(); doze(1200); dress(); return was;
  }
  function wake() { if (!on) return false; if (!hushed) { at.used = clock(); if (at.open > 0) quickly(); rouse(); return true; } if (clock() - at.shut < 0.6) return false; hushed = false; open(0.01); dress(); return true; }
  function stop() { silence(); if (on) { on = hushed = false; } asked = '0'; keep('sound', '0'); doze(400); dress(); }
  function toggle() { if (on && !hushed) { stop(); say('Sound is off'); return false; } if (on) { at.shut = -99; wake(); } else start(); say('Sound is on'); return true; }
  /** A finger on an instrument: it may ask for sound, a toy may not. true = play, the note will be heard. */
  function press() { if (on) return wake(); if (asked === '0') { if (!told) { told = true; say('Sound is off. Turn it on in the menu'); } return false; } start(); quickly(); return on; }
  function forget() { stop(); asked = null; told = false; dirty = false; for (const k of ['sound', 'toysound', 'volume', 'volumeOk', 'bpm', 'key', 'fx']) keep(k, null); things = true; load(); if (X) { setVolume(vol); dirty = false; } dress(); }

  // ── one frame ──
  function listen(dt) {
    if (at.look ^= 1) return; V.ear.getFloatTimeDomainData(V.wave); const w = V.wave; let top = 0, sum = 0; for (let i = 0; i < 2048; i++) { const a = w[i]; sum += a * a; if (a > top) top = a; else if (-a > top) top = -a; }
    if (top > at.peak) at.peak = top; const v = Math.min(1, Math.sqrt(sum / 2048) * 4); at.level += (v - at.level) * (1 - Math.exp(-2 * dt / (v > at.level ? 0.03 : 0.16))); if (at.level < 1e-4) at.level = 0;
  }
  /** The headset gets tired before the ear does: when the audio clock falls behind, voices go first, then the room, then the fold. */
  function eased() { at.lim = at.sag > 0 ? 24 : 32; put(7, 0, 0, at.lim, 0, 0, 0, 0, 0, 0, 0); sent[1] = -9; }
  /** And it recovers: a stumble while something was being loaded must not cost the reverb for the rest of the visit. The first seconds after a start, and after a part has arrived, count for nothing. Whoever stumbles again waits twice as long */
  function tired(now) {
    const p = now - at.sagP, x = X.currentTime - at.sagX; if (p < 2) return; let n = 0; if (kit.mods) for (const k in kit.mods) if (kit.mods[k]) n++; if (n !== at.parts) { at.parts = n; at.fair = now + 3; }
    const late = p < 2.6 && at.sagX > 0 && now > at.fair && p - x > 0.04; at.sagP = now; at.sagX = X.currentTime;
    if (late) { if (at.sag && now - at.sagOk < 60 && now - at.sagOk > 2.5) at.sagWait = Math.min(200, at.sagWait * 2); at.sagOk = now; if (at.sag < 3) { at.sag++; eased(); } } else if (at.sag && now - at.sagOk > at.sagWait) { at.sag--; at.sagOk = now; eased(); }
  }
  function step(dt, t, play) {
    const began = performance.now(); dt = clamp(dt || 0, 0, 0.1); step_(dt); if (dirty && clock() > at.save) save(); if (!X) { cost += (performance.now() - began - cost) * 0.05; return; }
    const now = clock(), sub = kit.sub, pulse = !!(sub && sub.running && sub.level !== 0), want = sub && sub.calibrating ? 0 : pulse ? DUCK : 1, hp = pulse ? 110 : 70;
    if (want !== at.duck) { at.duck = want; to_(V.duck.gain, want, 0.3); } if (hp !== at.hp) { at.hp = hp; to_(V.hp.frequency, hp, 0.25); }      // the pulse owns the ground floor: with it in the room everybody else moves up a little. A pulse that rests at step 0 makes no sound and gets no room
    const lift = (pulse ? 1.7 : 1) * (now - B.asked < 1 ? 1.35 : 1); if (lift !== at.lift) { at.lift = lift; to_(V.world.gain, lift, 0.4); }      // what one has in the hand is heard over the pulse and over a loop as well: before the ceiling, so it never gets louder than that
    if (live()) {
      listen(dt); if (at.wet && X.currentTime >= at.wet) { at.wet = 0; sent[2] = sent[4] = -9; } if (now - at.fxT > 0.033) { at.fxT = now; fxPut(); } if (!given) tired(now);
      const verb = at.sag > 1 || play && play.level === 0 ? 0 : 1; if (verb !== at.verb && now - at.verbT > 5) { at.verb = verb; at.verbT = now; if (verb) { V.rHp.connect(V.rv); } else V.rHp.disconnect(); }
      if (at.open > 0 && X.currentTime > at.open) at.open = 0;
      if (!given && at.level < 2e-4 && now - at.used > 20 && now - at.shut > 2) { const p = X.suspend(); if (p && p.catch) p.catch(() => {}); at.used = now; }
    } else { at.level = 0; at.sagX = 0; at.fair = now + 3; }
    flush(); cost += (performance.now() - began - cost) * 0.05;
  }

  // ── the pages of the menu ──
  let pages = null; function menu(which = 'sound') {
    if (!pages) {
      const bead = (id, word, hue, svg, lit, press_) => ({ t: 'bead', id, word, hue, svg, lit, press: press_ }), hues = ['#FF7A52', '#22d3ee', '#8b5cf6', '#e879f9'];
      pages = { sound: { id: 'sound', word: 'Sound', hue: '#22d3ee', rev: 1, rows: [bead('sound', 'Sound', '#22d3ee', SVG.sound, () => on && !hushed, () => toggle()), bead('things', 'Things', '#ff4fd8', SVG.things, () => things, () => setThings(!things)), { t: 'gap' },
        { t: 'slide', id: 'volume', word: 'Volume', hue: '#e879f9', get: () => vol, set: (v) => setVolume(v) }, { t: 'slide', id: 'tempo', word: 'Tempo', hue: '#fbbf24', get: () => clamp((B.rate - 60) / 100), set: (v) => beat.set(60 + 100 * clamp(v)) }, { t: 'gap' },
        ...NAMES.map((w, i) => bead('key' + i, w, hues[i], SVG[w.toLowerCase()], () => key.i === i, () => key.set(i)))] },
      fx: { id: 'fx', word: 'Effects', hue: '#ff4fd8', rev: 1, rows: FXN.map((n, i) => ({ t: 'slide', id: 'fx-' + n, word: FXW[i], hue: FXH[i], get: () => F[i], set: (v) => fx.set(n, v), ...(n === 'shimmer' ? { off: () => ready && !!V && !V.bank } : null) })) } };      // the bank makes the shimmer: without it that slider moves nothing, and says so
    } return pages[which] || null;
  }
  function setThings(v) { things = !!v; keep('toysound', things ? '1' : '0'); dress(); }
  /** Before anybody presses anything: the room's noise and the drums. No context is made. */
  async function warm() { room_(48000); await rest_(20); drums(); }

  // ── the bench ──
  const bench = {
    get sent() { const out = []; for (let i = Math.max(0, nLog - 64); i < nLog; i++) { const j = i % 64 * WORDS; out.push(Array.from(log.subarray(j, j + WORDS))); } return out; }, voices: () => busy, peak() { const p = at.peak; at.peak = 0; return p; }, rested: async () => { while (oven || jobs.length) await rest_(5); },
    graph: () => ({ nodes, rate: X ? X.sampleRate : 0, state: X ? X.state : 'none', base: X ? X.baseLatency : 0, out: X ? X.outputLatency : 0, bank: V && V.bank ? 'worklet' : ready ? 'plain' : 'none', most: at.lim, tired: at.sag, verb: at.verb }), V: () => V, at, plain() { if (V.bank) V.bank.disconnect(); V.bank = null; bank = plain(); },
    /** Plays `play(voice, t, frame)` 75 times a second through an OfflineAudioContext with this very code. o: { sub, volume, fx, key, bpm, plain, raw } */
    async render(sec, play, o = {}) {
      const C = new OfflineAudioContext(2, Math.ceil(sec * 48000), 48000), mem = { volume: o.volume, fx: o.fx, key: o.key, bpm: o.bpm }, v = makeVoice({ ...kit, store: { get: (k) => mem[k] ?? null, set: () => true }, sub: o.sub || null, net: o.net || (() => null), calm: () => !!o.calm, say() {}, changed() {} }, C), hop = 640 / 48000; let n = 0;
      await v.start(); if (o.plain) v.bench.plain(); await v.bench.rested(); await rest_(0); const frame = () => { const t = n * hop; play(v, t, n); v.flush(); v.step(hop, t, null); if (++n * hop < sec - 0.02) C.suspend(n * hop).then(frame); if (n > 1) C.resume(); }; frame();
      const b = await C.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1); let peak = 0, jump = 0, end = 0; const tail = L.length - 2400; for (const d of [L, R]) for (let i = 1; i < d.length; i++) { const a = Math.abs(d[i]), j = Math.abs(d[i] - d[i - 1]); if (a > peak) peak = a; if (j > jump) jump = j; if (i > tail && a > end) end = a; }
      const r = { peak, jump, end }; Object.defineProperty(r, 'buffer', { value: b }); Object.defineProperty(r, 'voice', { value: v }); return r;
    },
  };

  return {
    FX, DRY, THINGS, CAST, get on() { return on; }, get hushed() { return hushed; }, get context() { return X; }, get era() { return era; }, get level() { return on && !hushed ? at.level : 0; }, get asked() { return asked; }, get things() { return things; }, get volume() { return vol; },
    unlock, start, stop, toggle, silence, wake, press, forget, setVolume, setThings, pluck, hold, bend, free, bake, hit, drum, stream, key, beat, fx, news, flush, step, menu, warm, bench, get cost() { return cost; },
    /** for js/beat.js: what is played, before any volume, and whether something is: 2 a loop that goes by the beat, 1 what hands play, 0 nothing for two seconds */ get tap() { return V && X ? V.tap : null; }, get music() { return !on || hushed || !live() ? 0 : clock() - B.asked < 2 ? 2 : clock() - at.music < 2 ? 1 : 0; },
  };
}
