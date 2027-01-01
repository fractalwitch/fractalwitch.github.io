/** 🎞️ Cinema: everything on the walls that moves by itself. Animated pictures, movies with their sound, a tab that somebody shares, and YouTube.
 *
 *    makeCinema(kit) -> { sniff, clean, open, share, tube, line, heir, tale, step, silence, hush, wake, unlock, warm, free, active, movers, volume, setVolume, cost, bytes, bench }
 *    Mover           =  { kind 'anim'|'movie'|'cast'|'tube', w, h, tex, poster, live, dur, time, playing, loud, hasSound, refused, mine, over, dead,
 *                         play(), pause(), seek(s), sync(s), setLoud(on), place(id, x, y, z, half), lay(id, matrix, hw, hh), gone(id), keep(), let() }
 *
 *  One Mover is one moving picture and ONE texture, however many frames, tiles and people show it. keep() and let() are counted: the last let() gives back decoder, element, texture and address.
 *  A frame:  step(dt, t, play)  before the page renders. It runs on the frame of whoever draws (the headset's, once somebody is inside): no requestAnimationFrame here, no timer that a picture waits for.
 *
 *  Animated pictures are decoded in a worker, a little ahead, and brought to size there: on the thread that draws, a frame costs one upload. Never are all frames kept, unless they are few.
 *  YouTube is never a texture: no browser gives a page the picture of its player. On a screen the real player lies over its frame on the wall; in a headset there is `share()` at the PC, and `line()` to carry it. 💀 */

// ═══════════════════════════════════════════════════════════════ 🐌 the reel ═══ runs in a worker; where there is none, on the page. It must stand alone: only its text goes over
function reelRoom(post) {
  const all = new Map();
  /** A GIF by hand, for browsers without ImageDecoder and for a page that came over plain http (there the browser hides it): blocks, LZW, and what each frame leaves behind. */
  function byHand(u) {
    const le = (p) => u[p] | u[p + 1] << 8, W = le(6), H = le(8), L = []; if (u[0] !== 71 || !W || !H || W * H > 4e7) throw Error('no gif'); let p = 13, all_ = -1, dis = 0, tr = -1; if (u[10] & 128) { all_ = p; p += 3 * (2 << (u[10] & 7)); }
    while (p < u.length) { const c = u[p++]; if (c === 0x21) { if (u[p] === 0xf9) { dis = u[p + 2] >> 2 & 7; tr = u[p + 2] & 1 ? u[p + 5] : -1; } p++; while (u[p]) p += u[p] + 1; p++; } else if (c === 0x2c) { const f = { x: le(p), y: le(p + 2), w: le(p + 4), h: le(p + 6), dis, tr, weave: u[p + 8] & 64, pal: all_ }; if (u[p + 8] & 128) { f.pal = p + 9; p += 3 * (2 << (u[p + 8] & 7)); } p += 9; f.at = p++; while (u[p]) p += u[p] + 1; p++; if (f.pal >= 0) L.push(f); dis = 0; tr = -1; } else break; }
    const px = new Uint32Array(W * H), pre = new Uint16Array(4096), suf = new Uint8Array(4096), pile = new Uint8Array(4098), pal = new Uint32Array(256); let done = -1, kept = null;
    const clear = (f) => { for (let y = f.y; y < Math.min(H, f.y + f.h); y++) px.fill(0, y * W + Math.min(W, f.x), y * W + Math.min(W, f.x + f.w)); };
    function paint(f) {
      for (let i = 0; i < 256; i++) { const q = f.pal + i * 3; pal[i] = 0xff000000 | u[q + 2] << 16 | u[q + 1] << 8 | u[q]; } const min = Math.min(11, u[f.at]), top = 1 << min, end = top + 1, total = f.w * f.h; let q = f.at + 1, left = u[q++], bits = 0, val = 0, size = min + 1, next = end + 1, old = -1, first = 0, n = 0, x = 0, y = 0, pass = 0;
      const GO = [8, 8, 4, 2], AT = [0, 4, 2, 1], out = (c) => { if (c !== f.tr && f.x + x < W && f.y + y < H) px[(f.y + y) * W + f.x + x] = pal[c]; n++; if (++x >= f.w) { x = 0; if (!f.weave) y++; else { y += GO[pass]; while (y >= f.h && pass < 3) y = AT[++pass]; } } };
      while (n < total) {
        while (bits < size) { if (!left) { left = u[q++]; if (!left) return; } val |= u[q++] << bits; bits += 8; left--; if (q > u.length) return; }
        const code = val & (1 << size) - 1; val >>>= size; bits -= size; if (code === top) { size = min + 1; next = end + 1; old = -1; continue; } if (code === end) return; if (old < 0) { if (code >= top) return; out(code); old = first = code; continue; }
        let c = code, s = 0; if (c >= next) { if (c > next) return; pile[s++] = first; c = old; } while (c >= top) { if (s > 4096) return; pile[s++] = suf[c]; c = pre[c]; } first = c; pile[s++] = c; if (next < 4096) { pre[next] = old; suf[next++] = first; if (next === 1 << size && size < 12) size++; } old = code; while (s) out(pile[--s]);
      }
    }
    return { n: L.length, at: -1, back() { done = this.at = -1; px.fill(0); kept = null; }, next() { const a = L[done], f = L[++done]; this.at = done; if (a) { if (a.dis === 2) clear(a); else if (a.dis === 3 && kept) px.set(kept); } if (f.dis === 3) kept = px.slice(); else if (!a || a.dis === 3) kept = null; paint(f); return new ImageData(new Uint8ClampedArray(px.buffer), W, H); }, end() {} };
  }
  /** The browser's decoder. It keeps every frame it has made, and never lets go of one again, from the moment on when it is asked for them out of their order: 3 GB after six seconds of a few GIFs of 1080 lines.
   *  So it only ever hears "the next one", and the first again after the last. For a leap back it is thrown away and a new one made. */
  async function byBrowser(m) {
    let d = null; const o = { n: 0, at: -1, async back() { if (d) d.close(); const data = await m.data.arrayBuffer(); d = new ImageDecoder({ type: m.type, data, transfer: [data], preferAnimation: true }); await d.tracks.ready; await d.completed; const s = d.tracks.selectedTrack; if (!s || !s.frameCount) throw Error('no frames'); o.n = s.frameCount; o.at = -1; }, async next() { return (await d.decode({ frameIndex: ++o.at })).image; }, end() { if (d) d.close(); d = null; } }; await o.back(); return o;
  }
  async function open(m) {
    let o = null; if (!m.hand && typeof ImageDecoder !== 'undefined' && await ImageDecoder.isTypeSupported(m.type).catch(() => false)) o = await byBrowser(m); else if (m.type === 'image/gif') { o = byHand(new Uint8Array(await m.data.arrayBuffer())); o.hand = true; } else throw Error('no decoder');
    o.max = m.max; o.jobs = []; all.set(m.id, o); post({ id: m.id, ev: 'open', n: o.n });
  }
  async function hand(id, i, f) {
    const o = all.get(id); if (!o) return; const W = f.displayWidth || f.width, H = f.displayHeight || f.height, k = Math.min(1, o.max / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k)), ms = f.duration ? f.duration / 1000 : 0;
    // turned upside down and multiplied by its own alpha here: what WebGL would have to do at every upload on the page's own thread
    const bm = await createImageBitmap(f, { ...(k < 1 ? { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' } : {}), imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' }); if (all.has(id)) post({ id, ev: 'frame', i, ms, w, h, raw: W * H * 4, bm }, [bm]); else bm.close();
  }
  // One frame of one picture, then one of the next: so there is never more than one of full size, and a picture that has a long way to walk keeps nobody waiting
  let busy = false; async function run() {
    if (busy) return; busy = true; for (let some = true; some;) { some = false; for (const [id, o] of [...all]) { const i = o.jobs[0]; if (i === undefined || !all.has(id)) continue; some = true; let f = null; try { if (i <= o.at) { if (o.at === o.n - 1) o.at = -1; else await o.back(); } if (o.at < 0 && o.hand) o.back(); f = await o.next(); if (o.at >= i) { o.jobs.shift(); await hand(id, i, f); } } catch (e) { o.jobs.shift(); post({ id, ev: 'bad', i, why: String(e && e.message || e) }); } finally { if (f && f.close) f.close(); } } } busy = false;
  }
  return (m) => { const o = all.get(m.id); if (m.do === 'end') { all.delete(m.id); if (o) o.end(); } else if (m.do === 'get') { if (o) { o.jobs.push(m.i); run(); } } else open(m).catch((e) => post({ id: m.id, ev: 'bad', why: String(e && e.message || e) })); };
}

// ═══════════════════════════════════════════════════════════════ 👃 reading bytes ═══ what a file is, is in its first bytes; its name and what its sender says of it are not asked
/** A blob, or an address of this house, read in windows: a movie of 400 MB is never fetched to learn that it is one. */
function reader(src) {
  let far = typeof src === 'string' ? src : '', size = far ? Infinity : src.size, at = 0, b = new Uint8Array(0), V = new DataView(b.buffer);
  async function load(p, n) {
    let a; if (far) { const r = await fetch(far, { headers: { Range: `bytes=${p}-${p + n - 1}` }, credentials: 'same-origin' });
      if (r.status === 206) { const m = /\/(\d+)$/.exec(r.headers.get('content-range') || ''); if (m) size = +m[1]; a = await r.arrayBuffer(); } else if (r.status === 416) { size = Math.min(size, p); a = new ArrayBuffer(0); } else if (r.ok) { src = await r.blob(); far = ''; size = src.size; } else throw Error(`not there (${r.status})`); }
    if (!a) a = await src.slice(p, Math.min(size, p + n)).arrayBuffer(); at = p; b = new Uint8Array(a); V = new DataView(a);
  }
  return {
    get size() { return size; }, /** the whole thing, for what has to be in one piece */ async whole() { if (far) { const r = await fetch(far, { credentials: 'same-origin' }); if (!r.ok) throw Error(`not there (${r.status})`); src = await r.blob(); far = ''; size = src.size; } return src; },
    /** false: the file ends before that */
    async need(p, n = 1, win = 262144) { if (p >= at && p + n <= at + b.length) return true; if (p >= size) return false; await load(p, Math.max(n, win)); return p + n <= at + b.length; },
    has: (p, n = 1) => p >= at && p + n <= at + b.length, u8: (p) => b[p - at], be16: (p) => V.getUint16(p - at), be32: (p) => V.getUint32(p - at), be64: (p) => Number(V.getBigUint64(p - at)), le16: (p) => V.getUint16(p - at, true), le24: (p) => V.getUint16(p - at, true) | V.getUint8(p - at + 2) << 16, le32: (p) => V.getUint32(p - at, true), f: (p, n) => (n === 8 ? V.getFloat64(p - at) : V.getFloat32(p - at)),
    is: (p, s) => { for (let i = 0; i < s.length; i++) if (b[p - at + i] !== s.charCodeAt(i)) return false; return true; }, cc: (p) => String.fromCharCode(b[p - at], b[p - at + 1], b[p - at + 2], b[p - at + 3]), cut: (p, n) => b.slice(p - at, p - at + n),
  };
}
const LONG = (ms) => (ms > 10 ? ms : 100);      // a frame of a hundredth or less is a hundred milliseconds long: every browser has done so for twenty years, and GIFs count on it
/** Goes once through a GIF. `keep`: a list that gets the pieces [from, to] that are the picture; what is left out are remarks. */
async function walkGif(r, keep) {
  if (!await r.need(0, 13)) return null; const w = r.le16(6), h = r.le16(8), fl = r.u8(10), times = []; let p = 13 + (fl & 128 ? 3 * (2 << (fl & 7)) : 0), from = 0, wait = 0, loops = 1;
  const past = async (q) => { for (;;) { if (!r.has(q) && !await r.need(q)) return r.size; const n = r.u8(q); q += n + 1; if (!n) return q; } };
  while (r.has(p, 16) || await r.need(p, 1)) {
    const c = r.u8(p); if (c === 0x3b) { p++; break; } await r.need(p, 20);
    if (c === 0x21 && r.has(p, 3)) { const k = r.u8(p + 1), q = await (async () => { if (k === 0xf9 && r.has(p, 8)) wait = r.le16(p + 4) * 10; let ours = k === 0xf9; if (k === 0xff && r.has(p, 19)) { const net = r.is(p + 3, 'NETSCAPE2.0') || r.is(p + 3, 'ANIMEXTS1.0'); ours = net || r.is(p + 3, 'ICCRGBG1'); if (net && r.u8(p + 14) === 3 && r.u8(p + 15) === 1) { const n = r.le16(p + 16); loops = n ? n + 1 : 0; } } const e = await past(p + 2); if (!ours && keep) { keep.push([from, p]); from = e; } return e; })(); p = q; }
    else if (c === 0x2c && r.has(p, 10)) { const f = r.u8(p + 9); p = await past(p + 11 + (f & 128 ? 3 * (2 << (f & 7)) : 0)); times.push(LONG(wait)); wait = 0; }
    else break;
  }
  if (keep) keep.push([from, Math.min(p, r.size)]); return { w, h, times, loops };
}
const VEIL = { webp: new Set(['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ANIM', 'ANMF', 'ICCP']), png: new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'cICP', 'mDCV', 'cLLI', 'sBIT', 'bKGD', 'pHYs', 'hIST', 'acTL', 'fcTL', 'fdAT']) };
async function walkWebp(r, keep) {
  if (!await r.need(0, 20)) return null; const end = Math.min(r.size, 8 + r.le32(4)); let p = 12, w = 0, h = 0, moves = false, loops = 0, flags = -1; const times = [];
  while (p + 8 <= end && await r.need(p, 8)) {
    const c = r.cc(p), n = r.le32(p + 4), q = Math.min(end, p + 8 + n + (n & 1)); if (n < 30 || !r.has(p, 40)) await r.need(p, Math.min(40, end - p));
    if (c === 'VP8X') { flags = p + 8; w = r.le24(p + 12) + 1; h = r.le24(p + 15) + 1; } else if (c === 'ANIM') { moves = true; loops = r.le16(p + 12); } else if (c === 'ANMF') times.push(LONG(r.le24(p + 20)));
    else if (!w && c === 'VP8L') { const b = r.le32(p + 9); w = (b & 0x3fff) + 1; h = (b >>> 14 & 0x3fff) + 1; } else if (!w && c === 'VP8 ') { w = r.le16(p + 14) & 0x3fff; h = r.le16(p + 16) & 0x3fff; }
    if (keep && VEIL.webp.has(c)) keep.push([p, q]); p = q;
  }
  return { w, h, times: moves ? times : [], loops, flags };
}
async function walkPng(r, keep) {
  let p = 8, w = 0, h = 0, loops = 1, moves = false; const times = []; if (keep) keep.push([0, 8]);
  while (await r.need(p, 12, 65536)) {
    const n = r.be32(p), c = r.cc(p + 4), q = p + 12 + n; if (q > r.size) break; if (n < 40) await r.need(p, 12 + n);
    if (c === 'IHDR') { w = r.be32(p + 8); h = r.be32(p + 12); } else if (c === 'acTL' && n >= 8) { moves = true; loops = r.be32(p + 12); } else if (c === 'fcTL' && n >= 26) { const a = r.be16(p + 28), b = r.be16(p + 30) || 100; times.push(LONG(a / b * 1000)); }
    if (keep && VEIL.png.has(c)) keep.push([p, q]); p = q; if (c === 'IEND') break; if (!keep && !moves && c === 'IDAT') break;      // the word for moving comes before the first picture, or not at all
  }
  return { w, h, times: moves ? times : [], loops };
}
/** Boxes of an MP4 or MOV inside bytes we have. fn(name, first byte of its contents, end, first byte of the box) */
function boxes(r, a, b, fn) { let p = a, n = 0; while (p + 8 <= b && n++ < 4096) { let s = r.be32(p), k = 8; const t = r.cc(p + 4); if (s === 1 && p + 16 <= b) { s = r.be64(p + 8); k = 16; } else if (s === 0) s = b - p; if (s < k || p + s > b) return; fn(t, p + k, p + s, p); p += s; } }
async function tops(r) { const l = []; let p = 0; while (l.length < 100000 && await r.need(p, 8, 4096)) { let s = r.be32(p), k = 8; const t = r.cc(p + 4); if (s === 1) { if (!await r.need(p, 16, 4096)) break; s = r.be64(p + 8); k = 16; } else if (s === 0) s = r.size - p; if (s < k || !/^[\x20-\x7e\xa9]{4}$/.test(t)) break; l.push({ t, p, k, e: Math.min(p + s, r.size) }); p += s; } return l; }
async function walkMovie(r, holes) {
  const l = await tops(r), m = l.find((x) => x.t === 'moov'); if (!m || m.e - m.p > 1e8 || !await r.need(m.p, m.e - m.p)) return null; let w = 0, h = 0, sound = false, picture = false, dur = 0; const blank = (a, b, with_) => { if (holes && b > a) holes.push([a, b, with_ || null]); }, free = (o, a, e) => { blank(o + 4, o + 8, [102, 114, 101, 101]); blank(a, e); };
  const VIS = new Set(['tkhd', 'edts', 'mdia', 'tref', 'tapt', 'trgr', 'clip', 'matt', 'load', 'free', 'skip']), MOV = new Set(['mvhd', 'trak', 'mvex', 'pssh', 'iods', 'clip', 'ctab', 'free', 'skip']), STAY = new Set(['ftyp', 'styp', 'moov', 'mdat', 'wide', 'sidx', 'moof', 'mfra', 'free', 'skip', 'emsg', 'pdin', 'ssix', 'mfro']), when = (a) => { const v = r.u8(a); blank(a + 4, a + (v === 1 ? 20 : 12)); };      // when it was filmed is a remark too
  boxes(r, m.p + m.k, m.e, (t, a, e, o) => {
    if (t === 'mvhd') { const v = r.u8(a), s = v === 1 ? r.be32(a + 20) : r.be32(a + 12), d = v === 1 ? r.be64(a + 24) : r.be32(a + 16); if (s && d < 4e9 * 4) dur = d / s; when(a); }
    if (!MOV.has(t)) return free(o, a, e); if (t === 'free' || t === 'skip') return blank(a, e); if (t !== 'trak') return;
    let kind = '', W = 0, H = 0, tab = null; boxes(r, a, e, (t, a, e, o) => {
      if (!VIS.has(t)) return free(o, a, e); if (t === 'tkhd') { const v = r.u8(a), z = e - 8, mx = z - 36; when(a); if (e - a >= (v === 1 ? 96 : 84)) { W = r.be32(z) / 65536; H = r.be32(z + 4) / 65536; if (!r.be32(mx) && r.be32(mx + 4)) [W, H] = [H, W]; } }
      if (t === 'mdia') boxes(r, a, e, (t, a, e, o) => {
        if (t === 'mdhd') when(a); else if (t === 'hdlr') { kind = r.cc(a + 8); blank(a + 24, e); } else if (t === 'udta' || t === 'meta' || t === 'uuid') free(o, a, e);
        else if (t === 'minf') boxes(r, a, e, (t, a, e) => { if (t === 'stbl') { tab = [a, e]; boxes(r, a, e, (t, a, e) => { if (t === 'stsd') boxes(r, a + 8, e, (t, a, e) => { if (kind === 'vide' && e - a >= 78) blank(a + 42, a + 74); }); }); } });      // the camera signs its name there as well
      });
    });
    if (kind === 'vide') { picture = true; if (W * H > w * h) { w = Math.round(W); h = Math.round(H); } } else if (kind === 'soun') sound = true;
    else if (holes) { if (kind !== 'auxv' && kind !== 'tmcd' && tab) for (const q of samples(r, tab[0], tab[1])) blank(q[0], q[1]); if (kind !== 'auxv') free(o, a, e); }      // 🕷️ a third track is where action cameras and phones write down the way they went, second by second
  });
  if (holes) for (const x of l) { if (!STAY.has(x.t)) free(x.p, x.p + x.k, x.e); else if (x.t === 'free' || x.t === 'skip') blank(x.p + x.k, x.e); }
  return picture ? { w, h, sound, dur } : null;
}
/** Where the bytes of one track lie: [[from, to], ...] */
function samples(r, a, b) {
  const T = {}; boxes(r, a, b, (t, a, e) => { T[t] = [a, e]; }); const co = T.stco || T.co64, wide = !T.stco, out = []; if (!co || !T.stsz || !T.stsc) return out; const n = Math.min(r.be32(co[0] + 4), (co[1] - co[0] - 8) / (wide ? 8 : 4) | 0), one = r.be32(T.stsz[0] + 4), many = r.be32(T.stsz[0] + 8), runs = Math.min(r.be32(T.stsc[0] + 4), (T.stsc[1] - T.stsc[0] - 8) / 12 | 0); let s = 0, k = 0;
  for (let c = 0; c < n && s < many; c++) { while (k + 1 < runs && r.be32(T.stsc[0] + 8 + (k + 1) * 12) <= c + 1) k++; const per = runs ? r.be32(T.stsc[0] + 8 + k * 12 + 4) : 0, o = wide ? r.be64(co[0] + 8 + c * 8) : r.be32(co[0] + 8 + c * 4); let len = 0; for (let i = 0; i < per && s < many; i++, s++) { if (one) len += one; else { const q = T.stsz[0] + 12 + s * 4; if (q + 4 > T.stsz[1]) return out; len += r.be32(q); } } if (len) out.push([o, o + len]); }
  return out;
}
/** WebM and Matroska: one flat walk, stepping into the few boxes that matter. */
async function walkWebm(r, holes) {
  const INTO = new Set([0x18538067, 0x1549a966, 0x1654ae6b, 0xae, 0xe0]), DROP = new Set([0x1254c367, 0x1941a469, 0x7ba9, 0x4461, 0x7384, 0x3c83ab, 0x3eb923, 0x536e, 0xbf]), EMPTY = new Set([0x4d80, 0x5741]); let p = 0, w = 0, h = 0, W = 0, H = 0, type = 0, sound = false, picture = false, dur = 0, scale = 1e6, doc = '';
  const seal = () => { if (type === 1) { picture = true; if (W * H > w * h) { w = W; h = H; } } else if (type === 2) sound = true; type = W = H = 0; };
  while (p < r.size && await r.need(p, 2, 16384)) {
    await r.need(p, 14, 16384); const a = r.u8(p), il = a ? Math.clz32(a) - 23 : 9; if (il > 4 || !r.has(p, il + 1)) break; let id = 0; for (let i = 0; i < il; i++) id = id * 256 + r.u8(p + i); const c = r.u8(p + il), sl = c ? Math.clz32(c) - 23 : 9; if (sl > 8 || !r.has(p, il + sl)) break; let n = c & (1 << 8 - sl) - 1, open = n === (1 << 8 - sl) - 1; for (let i = 1; i < sl; i++) { const x = r.u8(p + il + i); n = n * 256 + x; if (x !== 255) open = false; }
    const q = p + il + sl, e = open ? r.size : q + n, num = async () => { if (n > 8 || !await r.need(q, n)) return 0; let v = 0; for (let i = 0; i < n; i++) v = v * 256 + r.u8(q + i); return v; };
    if (id === 0x4282 && n < 32 && await r.need(q, n)) doc = String.fromCharCode(...r.cut(q, n)).replace(/\0+$/, ''); else if (id === 0xae) seal(); else if (id === 0x83) type = await num(); else if (id === 0xb0) W = await num(); else if (id === 0xba) H = await num(); else if (id === 0x2ad7b1) scale = await num(); else if (id === 0x4489 && (n === 4 || n === 8) && await r.need(q, n)) dur = r.f(q, n);
    else if (id === 0x1f43b675) { seal(); if (!holes) break; if (open) { p = q; continue; } }
    if (holes && !open && e <= r.size) { if (DROP.has(id)) { const L = e - p, head = L >= 9 ? [0xec, 1] : [0xec, 0x80 | L - 2]; if (L >= 9) for (let i = 6; i >= 0; i--) head.push(Math.floor((L - 9) / 256 ** i) % 256); holes.push([p, p + head.length, head], [p + head.length, e, null]); } else if (EMPTY.has(id)) holes.push([q, e, null]); }
    if (id === 0x1a45dfa3) { p = q; continue; } p = INTO.has(id) ? q : e;
  }
  seal(); return picture ? { w, h, sound, dur: dur * scale / 1e9, doc } : null;
}
/** Pictures of the AVIF and HEIC kind keep their remarks as items of the same file: where they lie is written in `meta`. */
async function walkAvif(r, holes) {
  const l = await tops(r), m = l.find((x) => x.t === 'meta'), moves = l.some((x) => x.t === 'moov'); let w = 0, h = 0; if (moves) { const g = await walkMovie(r, null); if (g) { w = g.w; h = g.h; } if (holes) for (const x of l) if (x.t === 'moov' && await r.need(x.p, x.e - x.p)) boxes(r, x.p + x.k, x.e, (t, a, e, o) => { const drop = (t, a, e, o) => { if (t === 'udta' || t === 'meta' || t === 'uuid') holes.push([o + 4, o + 8, [102, 114, 101, 101]], [a, e, null]); }; if (t === 'trak') boxes(r, a, e, drop); else drop(t, a, e, o); }); }
  if (m && m.e - m.p < 4e6 && await r.need(m.p, m.e - m.p)) { const notes = new Set(); let loc = null; boxes(r, m.p + m.k + 4, m.e, (t, a, e) => {
    if (t === 'iinf') boxes(r, a + (r.u8(a) ? 8 : 6), e, (t, a, e) => { const v = r.u8(a); if (t !== 'infe' || v < 2) return; const c = r.cc(a + (v === 2 ? 8 : 10)); if (c === 'Exif' || c === 'mime' || c === 'uri ') notes.add(v === 2 ? r.be16(a + 4) : r.be32(a + 4)); });
    else if (t === 'iloc') loc = [a, e]; else if (t === 'iprp') boxes(r, a, e, (t, a, e) => { if (t === 'ipco') boxes(r, a, e, (t, a) => { if (t === 'ispe') { const W = r.be32(a + 4), H = r.be32(a + 8); if (W * H > w * h) { w = W; h = H; } } }); }); });
    if (holes && loc && notes.size) { const v = r.u8(loc[0]), s = r.u8(loc[0] + 4), s2 = r.u8(loc[0] + 5), num = (n) => { const x = n === 8 ? r.be64(p) : n === 4 ? r.be32(p) : 0; p += n; return x; }; let p = loc[0] + 6, n = v < 2 ? (p += 2, r.be16(p - 2)) : (p += 4, r.be32(p - 4));
      while (n-- > 0 && p + 8 < loc[1]) { const id = v < 2 ? (p += 2, r.be16(p - 2)) : (p += 4, r.be32(p - 4)); let how = 0; if (v) { how = r.be16(p) & 15; p += 2; } p += 2; const base = num(s2 >> 4); let k = r.be16(p); p += 2; while (k-- > 0 && p < loc[1]) { if (v) num(s2 & 15); const o = num(s >> 4), len = num(s & 15); if (notes.has(id) && !how) holes.push([base + o, Math.min(r.size, base + o + len), null]); else if (notes.has(id)) holes.deep = true; } } } }
  return { w, h };
}
const NONE = { kind: null, type: '', w: 0, h: 0 };
/** What is it? Looks at the bytes, not at the name. More than asked for, where the walk passes it anyway: times (ms of every frame), loops (0: for ever), sound, dur. */
async function look(r) {
  if (!await r.need(0, 12)) return { ...NONE }; const still = (type, g) => ({ kind: 'still', type, w: g ? g.w : 0, h: g ? g.h : 0 }), pic = (type, g) => (!g || !g.w || !g.h ? { ...NONE } : g.times.length > 1 ? { kind: 'anim', type, w: g.w, h: g.h, times: g.times, loops: g.loops, dur: g.times.reduce((a, b) => a + b, 0) / 1000 } : still(type, g));
  if (r.is(0, 'GIF87a') || r.is(0, 'GIF89a')) { await r.whole(); return pic('image/gif', await walkGif(r)); } if (r.is(0, 'RIFF') && r.is(8, 'WEBP')) { await r.whole(); return pic('image/webp', await walkWebp(r)); } if (r.be32(0) === 0x89504e47 && r.be32(4) === 0x0d0a1a0a) { await r.whole(); return pic('image/png', await walkPng(r)); }
  if (r.be16(0) === 0xffd8) { let p = 2; while (await r.need(p, 10, 65536)) { if (r.u8(p) !== 255) break; const c = r.u8(p + 1); if (c >= 0xc0 && c <= 0xcf && c !== 0xc4 && c !== 0xc8 && c !== 0xcc) return still('image/jpeg', { w: r.be16(p + 7), h: r.be16(p + 5) }); if (c === 0xda) break; p += c === 255 ? 1 : 2 + r.be16(p + 2); } return still('image/jpeg'); }
  if (r.is(0, 'BM') && r.has(0, 26)) return still('image/bmp', { w: r.le32(18), h: Math.abs(r.le32(22) | 0) });
  if (r.is(4, 'ftyp')) { const n = Math.min(r.be32(0), 256); await r.need(0, n); let b = ''; for (let p = 8; p + 4 <= n && r.has(p, 4); p += 4) if (p !== 12) b += r.cc(p) + ','; if (/^(avif|avis|mif1|msf1|miaf|hei[cxs]|hev[cx])/.test(b)) { const g = await walkAvif(r), film = /avis/.test(b), type = /avi[fs]/.test(b) ? 'image/avif' : 'image/heic'; return film ? { kind: 'anim', type, w: g.w, h: g.h, times: [], loops: 0, dur: 0 } : still(type, g); } const g = await walkMovie(r, null); return g ? { kind: 'movie', type: /^qt /.test(b) ? 'video/quicktime' : 'video/mp4', ...g } : { ...NONE }; }
  if (['moov', 'mdat', 'wide', 'free', 'skip'].some((t) => r.is(4, t))) { const g = await walkMovie(r, null); return g ? { kind: 'movie', type: 'video/quicktime', ...g } : { ...NONE }; }
  if (r.be32(0) === 0x1a45dfa3) { const g = await walkWebm(r, null); if (!g) return { ...NONE }; const { doc, ...q } = g; return { kind: 'movie', type: doc === 'webm' ? 'video/webm' : 'video/x-matroska', ...q }; }
  return { ...NONE };
}
/** The same file with holes in it: nothing moves by a byte, so no table inside has to be written anew. */
function punch(blob, holes, type) {
  const out = [], none = new Uint8Array(65536); let at = 0; holes.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [a, b, w] of holes) { const from = Math.max(at, a), to = Math.min(blob.size, b); if (to <= from) continue; if (from > at) out.push(blob.slice(at, from)); if (w && from === a) out.push(new Uint8Array(w).subarray(0, to - from)); else if (w) out.push(new Uint8Array(w).subarray(from - a, to - a)); else for (let p = from; p < to; p += none.length) out.push(none.subarray(0, Math.min(none.length, to - p))); at = to; }
  if (at < blob.size) out.push(blob.slice(at)); return new Blob(out, { type });
}

// ═══════════════════════════════════════════════════════════════ 📼 links ═══
const TUBES = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be', 'www.youtu.be']);
/** Out of a pasted link come eleven letters and a number, and nothing else of it is ever used. */
function tube(link) {
  if (typeof link !== 'string') return null; let s = link.trim().replace(/^[<([{"'`\u201c\u00ab]+|[>)\]}"'`\u201d\u00bb.,;:!?]+$/g, ''); if (!s || s.length > 2000 || /[\s\\<>"'`]/.test(s)) return null; if (!/^https?:\/\//i.test(s)) { if (!/^(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)\//i.test(s)) return null; s = 'https://' + s; }
  let u; try { u = new URL(s); } catch { return null; } if (!/^https?:$/.test(u.protocol) || !TUBES.has(u.hostname) || u.username || u.password || u.port) return null; const way = u.pathname.split('/').filter(Boolean); let id = '';
  if (/youtu\.be$/.test(u.hostname)) id = way.length === 1 ? way[0] : ''; else if (way.length === 1 && way[0] === 'watch') id = u.searchParams.get('v') || ''; else if (way.length === 2 && /^(shorts|live|embed|v|e|watch)$/.test(way[0])) id = way[1]; id = (/^([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/.exec(id) || [])[1]; if (!id) return null;
  const t = u.searchParams.get('t') || u.searchParams.get('start') || (/^#t=(.*)$/.exec(u.hash) || [])[1] || '', m = /^(?:(\d{1,3})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s?)?$/.exec(t); return { id, start: m ? Math.min(359999, (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0)) : 0 };
}

/** The live one. `o` is for benches: o.home an address of the own house in place of the player's, o.hand GIFs by hand, o.inline no worker, o.plain neither ImageDecoder nor own GIFs. */
export function makeCinema(kit, o = {}) {
  const { THREE, renderer } = kit, V3 = () => new THREE.Vector3(), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), clock = () => performance.now() / 1000, worn = () => !!(kit.presenting && kit.presenting()), light = !!kit.light, say = kit.say || (() => {});
  const HOME = 'https://www.youtube-nocookie.com', FROM = new Set([HOME, 'https://www.youtube.com']), SIDE = light ? 1024 : 1600, BIG = light ? 1920 : 2560, movers = new Set(), told = new Set(), once = (k, words, sec) => { if (!told.has(k)) { told.add(k); say(words, sec); } };
  const small = () => light || worn(), MOST = () => (small() ? 48e6 : 160e6), FILMS = () => (small() ? 2 : 4);      // decoded pictures kept, all together · movies that run at once
  let dead = false, resting = false, restAt = 0, last = clock(), rung = 3, serial = 0, turnAt = 0, raw = 0, eased = 0, uploads = 0, volume = 0.85;

  // ═════════════════════════════════════════════════════════════ 🔊 sound ═══ a desk of its own
  // Not the desk of js/voice.js: that one goes to sleep after twenty quiet seconds and at every Sound off, and a movie that is led into a sleeping context stands still with it. So there is a second ceiling, and this one ducks under the other two.
  let snd = null;
  function desk() {
    if (snd || kit.preview) return snd; const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return null; let X; try { X = new C({ latencyHint: 'interactive' }); } catch (e) { console.warn('[cinema]', e.message); return null; }
    // straight up to .62, then it bends, and .7 is all that can come out: a wave shaper clamps what it is given. One movie at full scale stays under the bend, so nothing is bent that did not have to be
    const out = X.createGain(), cap = X.createWaveShaper(), bus = X.createGain(), c = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = i / 2048 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.62 ? a : 0.62 + 0.08 * Math.tanh((a - 0.62) / 0.08)); } cap.curve = c; bus.gain.value = 0.62 * volume; bus.connect(cap); cap.connect(out); out.connect(X.destination);
    const tap = X.createAnalyser(); tap.fftSize = 2048; tap.smoothingTimeConstant = 0; tap.minDecibels = -80; tap.maxDecibels = -10;      // 🥁 for js/beat.js: every film before its volume and its distance. Nothing hangs behind it
    snd = { X, out, cap, bus, tap, duck: 1, n: 1, at: clock(), nap: false, ran: X.state === 'running', ct: 0, moved: clock(), askAt: 0, fails: 0 };
    // a phone call, a pulled plug: the system stops the desk, and a film that is led through it would stand still. Mute it runs on, and is let in again when the desk is back
    X.onstatechange = () => { if (dead || !snd || snd.X !== X || X.state === 'closed') return; if (X.state === 'running') { snd.ran = true; snd.moved = clock(); if (snd.cut) { snd.cut = false; note('the desk is back'); } if (!resting) for (const m of movers) if (m.src && !m.stream && m.loud) m.v.muted = false; return; } if (resting || snd.nap) return;      // it sleeps because it was told to
      snd.cut = true; note('the system stopped the desk: ' + X.state); setTimeout(() => { if (!snd || snd.X !== X || dead || resting || snd.nap || X.state === 'running') return; for (const m of movers) if (m.src && !m.stream) m.v.muted = true; rouse(); }, 200); }; return snd;
  }
  /** Wakes the desk, or sends it to sleep. While the system holds it, resume() is refused: then `guard` goes on asking, once a second, for as long as something should be heard. Asked only once, a shared tab stayed silent for good while its picture went on. */
  const rouse = () => { if (!snd) return Promise.resolve(); snd.nap = false; snd.askAt = clock(); const p = snd.X.resume(); p.catch(() => {}); return p; }, doze = () => { if (!snd) return; snd.nap = true; snd.X.suspend().catch(() => {}); };
  /** The last things that happened to the sound, for whoever has to find out later why it was silent. It stays in this page. */
  const tale = [], note = (words) => { tolds++; tale.push([Math.round(clock()), words]); if (tale.length > 24) tale.shift(); }; let tolds = 0;      // tolds: how many there ever were, so that whoever reads along sees what is new
  /** Where the sound is that somebody switched on: '' (none is), 'heard', 'silent' (it comes, and is silence), 'nothing came' (over the line), 'lost here' (it came, and is not at the desk), 'held' (the desk does not run). What lasts longer than three seconds is told */
  let where = '', whereAt = 0, whereTold = false; const WHERE = { silent: 'the tab itself is silent', 'nothing came': 'nothing comes over the line', 'lost here': 'it comes, but not to the ear', held: 'the system holds the desk' };
  const stands = (w, now) => { if (w !== where) { if (w === 'heard' && whereTold) note('it sounds again'); if (w === 'heard' || !w) whereTold = false; where = w; whereAt = now; } else if (WHERE[w] && !whereTold && now - whereAt > 3) { whereTold = true; note(WHERE[w]); } };
  const glide = (p, v, tau) => { const t = snd.X.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tau); };
  /** from what is heard now, in a straight line: 0.4 s, no jump */
  const rise = (p, v, sec) => { const t = snd.X.currentTime, now = p.value; p.cancelScheduledValues(t); p.setValueAtTime(now, t); p.linearRampToValueAtTime(v, t + sec); };
  function wire(m) {
    if (m.src || !snd) return !!m.src; const X = snd.X; try { m.src = m.stream ? X.createMediaStreamSource(m.cures ? new MediaStream(m.stream.getAudioTracks()) : m.stream) : X.createMediaElementSource(m.v); } catch (e) { console.warn('[cinema] sound', e.message); return false; }
    m.fade = X.createGain(); m.fade.gain.value = 0; m.far = X.createGain(); m.far.gain.value = m.near; m.pan = X.createStereoPanner ? X.createStereoPanner() : X.createGain(); m.src.connect(m.fade); m.fade.connect(m.far); m.fade.connect(snd.tap); m.far.connect(m.pan); m.pan.connect(snd.bus); if (m.level) { m.probe = X.createAnalyser(); m.probe.fftSize = 1024; m.src.connect(m.probe); } return true;
  }
  const sounds = (m) => m.loud && m.runs && !resting && m.playing;
  function refuse(m) { note('the browser refused the sound'); m.loud = false; m.refused = true; if (m.v) m.v.muted = true; go(m); }
  /** Opens or shuts one movie's sound, whatever it should be now. */
  function voice(m, sec = 0.4) {
    if (!m.v) return; if (m.bare) { bare(m); return; } if (!sounds(m)) { if (m.fade) glide(m.fade.gain, 0, 0.012); return; }
    const s = desk(); if (!s) { m.v.muted = !!kit.preview; m.v.volume = 0.6 * volume; return; }
    const on = () => { if (!sounds(m) || m.dead || !wire(m)) return; if (!m.stream) { m.v.muted = false; setTimeout(() => { if (!m.dead && m.runs && m.playing && m.v.paused && !resting) refuse(m); }, 250); } rise(m.fade.gain, 1, sec); };      // a browser that will not have it stops the picture at that moment: then it goes on mute, and the bead says why
    // a desk that has run before is held by the system, not by the browser's rule about clicks: that passes, and `guard` lets the sound in then
    if (s.X.state === 'running') on(); else { const no = () => { if (s.X.state !== 'running' && sounds(m) && !s.ran) refuse(m); }, t = setTimeout(no, 1200); rouse().then(() => { clearTimeout(t); on(); }, () => { clearTimeout(t); no(); }); }
  }
  /** The film's own voice, past the desk: the last way when the desk stays deaf to a line that brings sound. Near and far as before, no left and right, and never louder than the desk would be. */
  function bare(m) { const on = sounds(m) && !m.dead; m.v.volume = on ? clamp(0.62 * volume * m.near * (snd ? snd.duck : 1)) : 0; if (m.v.muted === on) m.v.muted = !on; }
  /** Twice a second, and only while something should be heard: is it? What others switch off (the system, the browser, a dead line) is put right here; what a person switched off is not `sounds` and stays off. */
  let guardAt = 0;
  function guard(now) {
    guardAt = now + 0.5; for (const m of movers) if (m.v && m.playing && m.runs && !resting && !m.over && m.v.paused && !m.v.seeking) { if (!m.stood) m.stood = now; else if (now - m.stood > 0.8) { m.stood = now; note('the browser held a film'); go(m); } } else m.stood = 0;
    if (!snd || resting) { stands('', now); return; } const X = snd.X; let any = false, past = false; for (const m of movers) if (m.v && sounds(m)) { if (m.bare) past = true; else any = true; } if (!any) { stands(past ? 'heard' : '', now); snd.moved = now; return; }
    if (X.state === 'closed') { again('closed'); return; } if (X.state !== 'running') { stands('held', now); snd.moved = now; if (now - snd.askAt >= 1) rouse().then(() => { for (const m of movers) if (m.v && sounds(m) && !m.src) voice(m); }, () => {}); return; }
    // it says that it runs, but its clock stands: the way out has broken off under it. A short sleep brings a new one, and if not, a new desk does
    if (X.currentTime > snd.ct) { snd.ct = X.currentTime; snd.moved = now; if (snd.fails && now - snd.failAt > 10) snd.fails = 0; } else if (now - snd.moved > 1.5) { snd.moved = now; snd.failAt = now; note('the desk stood still'); if (snd.fails++ < 2) { X.suspend().catch(() => {}); snd.nap = false; } else again('it stood still'); return; }
    let is = ''; for (const m of movers) if (!m.probe && m.v && sounds(m) && !m.stream) is = 'heard'; for (const m of movers) if (m.probe && sounds(m) && m.fade) {
      if (!ear || ear.length !== m.probe.fftSize) ear = new Float32Array(m.probe.fftSize); m.probe.getFloatTimeDomainData(ear); let top = 0; for (let i = 0; i < ear.length; i++) { const a = Math.abs(ear[i]); if (a > top) top = a; }
      const lv = top > 1e-4 ? 1 : m.level(); if (is !== 'heard') is = top > 1e-4 ? 'heard' : lv > 0.004 ? 'lost here' : lv < 0 ? 'nothing came' : 'silent'; if (top > 1e-4 || !(lv > 0.004)) { m.deaf = 0; if (top > 1e-4 && m.cures && now - m.curedAt > 15) m.cures = 0; continue; } if (++m.deaf < 4) continue; m.deaf = 0; m.curedAt = now; const n = m.cures = (m.cures || 0) + 1; note('sound on the line, none at the desk: cure ' + n);
      if (n < 3) { if (n === 2) { m.v.pause(); m.v.play().catch(() => {}); } loose(m); if (wire(m)) rise(m.fade.gain, 1, 0.4); } else { loose(m); m.bare = true; bare(m); }
    }
    stands(is, now);
  }
  /** 🥁 A tab that is shared from here is heard past this page, and its picture on the wall stays mute. Its sound is led to where js/beat.js looks, and nowhere else. -> the tab, or null */
  function ears(on) { let got = null; for (const m of movers) if (m.mine && m.stream) { const t = m.stream.getAudioTracks()[0]; if (!on || !t || t.readyState !== 'live' || !m.playing || m.over || resting) { deafen(m); continue; } const s = desk(); if (!s) return null; if (s.X.state !== 'running') { if (clock() - s.askAt > 2) rouse(); continue; } if (!m.inner) try { m.inner = s.X.createMediaStreamSource(new MediaStream([t])); m.inner.connect(s.tap); } catch (e) { continue; } got = m; } return got; }
  const deafen = (m) => { if (m.inner) { try { m.inner.disconnect(); } catch { /* it hung nowhere */ } m.inner = null; } };
  /** what is heard now and can be looked at: the one that is nearest */
  const singer = () => { let q = null; if (snd && !resting) for (const m of movers) if (m.fade && m.v && sounds(m) && !m.bare && (!q || m.near > q.near)) q = m; return q; };
  let ear = null; const loose = (m) => { for (const n of [m.src, m.fade, m.far, m.pan, m.probe]) if (n) try { n.disconnect(); } catch { /* it hung nowhere */ } m.src = m.fade = m.far = m.pan = m.probe = null; deafen(m); m.nearWas = m.sideWas = undefined; };
  /** A new desk for the old one. A film with a file behind it is tied to the desk it was led into, so where one of those is, the old desk is only asked again. */
  function again(why) { const old = snd; if (!old) return; old.fails = 0; old.failAt = clock(); if (old.X.state !== 'closed') for (const m of movers) if (m.src && !m.stream) return; note('a new desk: ' + why); for (const m of movers) if (m.stream) loose(m); snd = null; if (old.X.state !== 'closed') old.X.close().catch(() => {}); if (desk()) for (const m of movers) if (m.v && sounds(m)) voice(m); }
  // who wanted to hear what: when a line breaks or a wall is away for a moment, the same frame comes back with a new mover, and it was silent then. A wish lives as long as a pause may be, and any Stop ends all of them
  const wishes = new Map(), wish = (m) => { if (m.tag && m.loud && !resting) { wishes.set(m.tag, m.went || clock()); note('its frame or its line is away'); } };
  /** This mover hangs in the frame `tag` now. -> true: it is heard again, because the one before it was */
  function heir(m, tag) { m.tag = tag; const at = wishes.get(tag); wishes.delete(tag); if (at === undefined || clock() - at > 20 || resting || !m.hasSound || m.loud) return false; note('heard again'); m.setLoud(true); return true; }
  /** Everything silent at once. The pictures go on; sound comes back only where somebody presses for it. */
  function silence() { wishes.clear(); note('Stop'); for (const m of movers) { if (m.kind === 'tube') m.quiet(); else if (m.v) { m.loud = false; if (m.bare) bare(m); if (m.fade) glide(m.fade.gain, 0, 0.012); setTimeout(() => { if (!m.loud && !m.dead) m.v.muted = true; }, 90); } } }
  /** A menu over the headset, a hidden page: everything holds still. */
  function hush() { if (resting) return; resting = true; restAt = Date.now(); note('away'); for (const m of movers) { if (m.kind === 'tube') m.rest(true); else if (m.v) { if (m.bare) bare(m); if (m.fade) glide(m.fade.gain, 0, 0.012); } } setTimeout(() => { if (!resting) return; for (const m of movers) if (m.v) m.v.pause(); doze(); }, 80); }
  /** And on again. After more than twenty seconds sound waits to be asked for, as the pulse does: somebody else may be wearing the headset. */
  function wake() { if (!resting) return; resting = false; last = clock(); const long = Date.now() - restAt > 20000; note(long ? 'back after long: silent' : 'back'); if (long) wishes.clear(); for (const m of movers) { if (long && m.v) { m.loud = false; m.v.muted = true; } if (m.kind === 'tube') m.rest(false); else go(m); } if (snd && !long) rouse(); }
  /** Inside a click, so that sound may come later, in the headset, where nothing counts as one. */
  function unlock() { const s = desk(); if (s && s.X.state !== 'running') { s.at = clock(); rouse(); } }

  // ═════════════════════════════════════════════════════════════ 👁️ where it hangs, and who looks ═══
  const eye = V3(), right = V3(), ahead = V3();
  function senses() { const e = kit.camera.matrixWorld.elements; eye.set(e[12], e[13], e[14]); right.set(e[0], e[1], e[2]).normalize(); ahead.set(-e[8], -e[9], -e[10]).normalize(); }
  function regard(m, wide) {
    let best = 0, near = 0, pan = 0, seen = !m.at.size; for (const p of m.at.values()) {
      const x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z, d = Math.sqrt(x * x + y * y + z * z) + 1e-4, off = Math.acos(clamp((x * ahead.x + y * ahead.y + z * ahead.z) / d, -1, 1)), big = Math.atan(p.half / d), in_ = off - big * 1.3 < wide, s = (in_ ? 1 : 0.03) * big / (0.2 + off * off);
      if (in_) seen = true; if (s > best) best = s; const r = 1.6 + p.half * 2, q = d / r, g = p.mute ? 0 : 1 / (1 + q * q); if (g > near) { near = g; pan = 0.85 * (x * right.x + y * right.y + z * right.z) / d; }
    }
    m.look = best || 1e-4; m.seen = seen; m.near = near; m.side = pan;      // nowhere: no sound, for it would come from nowhere
  }
  /** It hung or was painted somewhere, and does nowhere any more: its wall is gone, or somebody left the room it hung in. For two seconds it goes on, a wall may only flicker. Then it stands still, and goes on where it stopped as soon as it hangs again. What never hung yet is left alone, and so is a shared tab. */
  const lost = (m) => m.went > 0 && !m.stream && clock() - m.went > 2;
  /** Who may run: a few movies, and as many animated pictures as the memory holds. Whoever runs already keeps it unless another is clearly more looked at. */
  function turns() {
    const films = [], reels = []; for (const m of movers) if (m.v) { if (lost(m)) { if (m.runs) { m.runs = false; go(m); } if (m.loud && clock() - m.went > 20) m.setLoud(false); /* as after a long menu: sound waits to be asked for */ } else if (m.playing) films.push(m); else m.runs = false; } else if (m.kind === 'anim') reels.push(m); const now = clock(), want = (m) => m.look * (m.runs ? 1.5 : 1) + (now - m.asks < 30 ? 1e3 + m.asks - now : 0), by = (a, b) => want(b) - want(a);
    films.sort(by); const n = FILMS(); if (films.length > n && !kit.preview && !kit.wall) once('few', `${n > 2 ? 'Four' : 'Two'} movies run at a time. Press play on the one you want`, 8); for (let i = films.length - 1; i >= 0; i--) { const m = films[i], on = i < n; if (on !== m.runs) { m.runs = on; go(m); } }
    // first two frames for each, the one that is seen and the next. Then the short ones whole, if there is room. What is left is a longer lead for the others, the same for all: a share that changes with every glance would throw away what was just made
    reels.sort(by); let left = MOST() - raw; const ring = [], heavy = MOST() / 3; for (const m of reels) { const need = 2 * m.fb; m.may = 0; if (m.playing && !m.over && left >= need && !(m.raw > heavy) && !lost(m)) { m.may = need; left -= need; ring.push(m); } m.runs = m.may > 0; }
    ring.sort((a, b) => a.n * a.fb - b.n * b.fb || a.id - b.id); while (ring.length) { const m = ring[0], all = m.n * m.fb; if (all > MOST() / 2 || all - m.may > left) break; left -= all - m.may; m.may = all; ring.shift(); }
    for (let k = 3, sum = 0; k < 7 && ring.length; k++) { sum = 0; for (const m of ring) sum += m.fb; if (sum > left) break; left -= sum; for (const m of ring) m.may = k * m.fb; } for (const m of reels) { const full = whole(m); if (m.full && !full) m.asked = m.a; m.full = full; trim(m); }
  }

  // ═════════════════════════════════════════════════════════════ 🫧 one mover ═══
  function mover(kind, w, h) {
    const m = {
      kind, w, h, tex: null, poster: null, dur: 0, playing: true, loud: false, hasSound: false, refused: false, mine: false, over: false, dead: false, live: false, went: 0, held: 0, at: new Map(), look: 0, seen: true, near: 0, side: 0, runs: true, asks: -99, fresh: false, upAt: -9, v: null, stream: null, src: null, fade: null, far: null, pan: null,
      place(id, x, y, z, half = 0.3) { if (!(x + y + z + half < 1e6)) return; const p = m.at.get(id) || { mute: String(id).startsWith('spray') }; p.x = x; p.y = y; p.z = z; p.half = half; m.at.set(id, p); if (m.went) { m.went = 0; turnAt = 0; } }, lay() {},
      /** It hangs there no more. When the last frame has gone the sound goes with it, although paint on a wall may still show the picture. back: it is only on its way to another wall */
      gone(id, back = false) { const was = m.went; m.at.delete(id); if (!m.at.size && !m.went) m.went = clock();      // went: since when nobody shows it. See `lost`
        if (back || !m.loud) return; for (const p of m.at.values()) if (!p.mute) return; if (m.over || was) wish(m); /* nobody took it down: its line broke, or its wall stayed away */ m.setLoud(false); },
      /** Somebody pressed play on just this one, while others run in its place: for half a minute it goes before them. */
      first() { m.asks = clock(); turnAt = 0; }, keep() { m.held++; return m; }, let() { if (--m.held <= 0) end(m); },
      play() {}, pause() {}, seek() {}, sync() {}, setLoud() {}, time: 0, drop() {},
    }; movers.add(m); return m;
  }
  const empty = canvas(1, 1);      // what a plane shows that still holds the texture of a mover that is gone
  function sheet(m, image) { const t = m.tex = new THREE.Texture(image); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.premultiplyAlpha = true; t.flipY = true; pour(m, image); return t; }
  function pour(m, image) { const t = m.tex; t.image = image; t.needsUpdate = true; renderer.initTexture(t); m.upAt = clock(); m.fresh = false; uploads++; }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function end(m) { if (m.dead) return; if (m.stream && m.over) wish(m); m.dead = true; m.live = m.playing = m.runs = false; movers.delete(m); m.at.clear(); try { m.drop(); } catch (e) { console.warn('[cinema]', e.message); } loose(m); if (m.poster) m.poster.width = m.poster.height = 1;      // Chrome keeps canvases long after everybody forgot them, about 1 MB a film: give the pixels back by hand
    if (m.tex) { m.tex.dispose(); m.tex.image = empty; } if (m.key) alive.delete(m.key); }

  // ---- 🌀 animated pictures ----
  const reels = new Map(); let room = null;
  function answer(q) { const m = reels.get(q.id); if (!m) { if (q.bm) q.bm.close(); return; } m.hear(q); }
  function reel(msg, move) {
    if (!room) { if (!o.inline) try { const url = URL.createObjectURL(new Blob([`const work=(${reelRoom})((m,t)=>postMessage(m,t||[]));onmessage=(e)=>work(e.data)`], { type: 'text/javascript' })), W = new Worker(url); W.onmessage = (e) => answer(e.data); W.onerror = (e) => { console.warn('[cinema] worker', e.message); }; room = (q, t) => W.postMessage(q, t || []); room.end = () => { W.terminate(); URL.revokeObjectURL(url); }; } catch (e) { console.warn('[cinema] no worker', e.message); } if (!room) { room = reelRoom((q) => answer(q)); room.end = () => {}; } } room(msg, move);
  }
  const whole = (m) => m.n * m.fb <= m.may;
  /** What has been shown goes; what was made ahead stays, or it would have to be made again. Whoever holds still keeps nothing: its last picture is on the card already. */
  function trim(m) { if (!m.may) { for (const f of m.got.values()) f.bm.close(); if (m.shown) m.shown.bm.close(); m.got.clear(); m.shown = m.next = null; return; } if (!whole(m)) for (const [i, f] of m.got) if (f !== m.shown && f !== m.next && f.a < m.a) { f.bm.close(); m.got.delete(i); } }
  async function openAnim(blob, info) {
    if (o.plain || !(info.type === 'image/gif' || typeof ImageDecoder !== 'undefined')) return openPlain(blob, info); if (blob.size > (small() ? 64e6 : 200e6) || info.w * info.h * 4 > MOST() / 3) throw Error('That picture is too heavy to move here');      // one that takes a third of the memory for each of its frames would stop all others
    const m = mover('anim', info.w, info.h), id = ++serial, known = Array.isArray(info.times) && info.times.length > 1 && info.times.every((x) => x > 0 && x < 1e7); let bad = null, opened = null, first = null; const out = new Map(), times = known ? info.times.slice() : [], ends = []; let total = 0;
    Object.assign(m, { id, n: 0, i: 0, a: 0, asked: 0, fb: 4, may: 0, got: new Map(), shown: null, next: null, clock: 0, pace: 1, loops: info.loops || 0 });      // a: which frame it is, counted from the beginning and through all its rounds. asked: the furthest that was asked for
    const sum = () => { total = 0; for (let i = 0; i < m.n; i++) { total += (times[i] || 100) / 1000; ends[i] = total; } m.dur = total; };
    reels.set(id, m); m.hear = (q) => {
      if (q.ev === 'bad') { out.delete(q.i); bad = q.why; if (first) first(); else if (q.i > 0) { m.n = q.i; times.length = Math.min(times.length, m.n); sum(); m.seek(0); } return; }      // a file that breaks off: what there is goes round
      if (q.ev === 'open') { m.n = q.n; if (times.length !== q.n) times.length = 0; sum(); return opened(); }
      const a = out.get(q.i) || 0; out.delete(q.i); const was = m.got.get(q.i); if (was && was !== m.shown) was.bm.close(); m.got.set(q.i, { bm: q.bm, i: q.i, a }); m.fb = q.w * q.h * 4; m.W = q.w; m.H = q.h; raw = Math.max(raw, q.raw); m.raw = q.raw; if (!times[q.i] && q.ms) { times[q.i] = LONG(q.ms); sum(); } if (first) first(); else trim(m);
    };
    const wait = (arm) => new Promise((yes, no) => { const t = setTimeout(() => no(Error('no answer')), 15000); arm(() => { clearTimeout(t); if (bad) no(Error(bad)); else yes(); }); });
    try { const p = wait((f) => { opened = first = f; }); reel({ do: 'open', id, type: info.type, data: blob, max: SIDE, hand: !!o.hand }); await p; const q = wait((f) => { first = f; }); reel({ do: 'get', id, i: 0 }); await q; } catch (e) { first = null; m.drop = () => { reels.delete(id); reel({ do: 'end', id }); }; end(m); if (info.type !== 'image/gif' || /decoder/.test(e.message)) return openPlain(blob, info); throw Error('That picture cannot be read'); }
    first = null; const f = m.got.get(0); { const k = Math.min(1, 1024 / Math.max(m.W, m.H)), c = m.poster = canvas(m.W * k, m.H * k), g = c.getContext('2d'); g.translate(0, c.height); g.scale(1, -1); g.drawImage(f.bm, 0, 0, c.width, c.height); } m.w = info.w || m.W; m.h = info.h || m.H; m.shown = f; sheet(m, f.bm); m.may = 2 * m.fb; turnAt = 0;
    const whichAt = (t) => { let a = 0, b = m.n - 1; while (a < b) { const c = a + b >> 1; if (ends[c] > t) b = c; else a = c + 1; } return a; };
    Object.defineProperty(m, 'time', { get: () => (m.over ? m.dur : m.dur ? m.clock % m.dur : 0) });
    m.play = () => { if (m.over) { m.over = false; m.clock = 0; } m.playing = true; turnAt = 0; }; m.pause = () => { m.playing = false; }; m.seek = (t) => { m.over = false; m.clock = m.dur ? ((+t || 0) % m.dur + m.dur) % m.dur : 0; m.pace = 1; m.a = whichAt(m.clock); m.asked = m.a - 1; if (!whole(m)) for (const [i, f] of m.got) if (f !== m.shown) { f.bm.close(); m.got.delete(i); } m.next = null; if (m.shown) m.shown.a = -1; };
    m.sync = (t) => { if (!m.dur || !(Math.abs(t) < 1e9)) return; let d = (t - m.clock) % m.dur; if (d > m.dur / 2) d -= m.dur; if (d < -m.dur / 2) d += m.dur; if (Math.abs(d) > 0.6) m.seek(t); else m.pace = Math.abs(d) < 0.03 ? 1 : 1 + clamp(d * 0.5, -0.03, 0.03); };
    m.step = (gap) => {
      m.live = m.playing && !m.over && m.runs && !resting && m.n > 1; if (!m.live) return; m.clock += gap * (m.drive || m.pace); const end_ = m.loops ? m.n * m.loops - 1 : Infinity; m.a = Math.floor(m.clock / m.dur) * m.n + whichAt(m.clock % m.dur); if (m.a >= end_) m.a = end_; if (m.loops && m.clock >= m.dur * m.loops) m.over = true; m.i = m.a % m.n; if (!m.seen) return;
      // the newest that is due and there. One that comes late is still shown if nothing newer is: a slow device shows fewer pictures, never a standing one
      let f = m.got.get(m.i); if (!f || !whole(m) && f.a > m.a) { f = null; for (const g of m.got.values()) if (g.a <= m.a && g.a > (f || m.shown || { a: -1 }).a) f = g; } if (f && f !== m.shown) { m.next = f; m.fresh = true; }
      const lead = Math.max(1, Math.floor(m.may / m.fb) - 1), to = Math.min(end_, m.a + Math.min(lead, m.n - 1)); let room_ = whole(m) ? 2 : lead + 1 - m.got.size - out.size; for (let a = Math.max(m.a, m.asked + 1); a <= to && out.size < 2 && room_ > 0; a++) { const i = a % m.n; if (out.has(i)) break; m.asked = a; if (m.got.has(i) && whole(m)) continue; out.set(i, a); room_--; reel({ do: 'get', id, i }); }
    };
    m.push = () => { const f = m.next; m.fresh = false; m.next = null; if (!f || m.got.get(f.i) !== f) return; const was = m.shown; m.shown = f; pour(m, f.bm); if (was && was !== f && m.got.get(was.i) !== was) was.bm.close(); trim(m); };
    m.drop = () => { reels.delete(id); reel({ do: 'end', id }); for (const f of m.got.values()) f.bm.close(); if (m.shown) m.shown.bm.close(); m.got.clear(); m.shown = m.next = null; }; m.bytes = () => m.got.size * m.fb; return m;
  }
  /** No decoder: the picture itself, all but unseen in the page, and drawn from there. Some browsers hand out its first frame for ever. Then it is a still, and says so. */
  async function openPlain(blob, info) {
    const url = URL.createObjectURL(blob), img = new Image(); img.alt = ''; img.setAttribute('aria-hidden', 'true'); img.style.cssText = 'position:fixed;left:0;top:0;width:8px;height:8px;opacity:.01;pointer-events:none;z-index:-1'; img.src = url; const bye = () => { img.remove(); URL.revokeObjectURL(url); }; try { await img.decode(); } catch { bye(); throw Error('That picture cannot be read'); } document.body.append(img);
    const m = mover('anim', img.naturalWidth || info.w, img.naturalHeight || info.h), k = Math.min(1, Math.min(SIDE, 1024) / Math.max(m.w, m.h)), c = canvas(m.w * k, m.h * k), g = c.getContext('2d'), eye_ = canvas(12, 12), ge = eye_.getContext('2d', { willReadFrequently: true }), draw = () => { g.clearRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); }; let was = '', same = 0, n = 0, moved = false, stands = false;
    draw(); m.poster = canvas(c.width, c.height); m.poster.getContext('2d').drawImage(c, 0, 0); sheet(m, c); m.dur = info.dur || 0; m.loops = info.loops || 0; m.n = 2; m.fb = c.width * c.height * 4; m.may = 0; m.got = new Map(); m.slots = () => 1; m.play = () => { m.playing = true; }; m.pause = () => { m.playing = false; };
    m.step = () => { m.live = m.playing && !resting && !stands; if (m.live && m.seen && clock() - m.upAt > 0.08) m.fresh = true; };
    m.push = () => { draw(); pour(m, c); if (!moved && n++ % 4 === 0) { ge.drawImage(c, 0, 0, 12, 12); const now = ge.getImageData(0, 0, 12, 12).data.join(); if (was && now !== was) moved = true; was = now; if (++same > 14 && !moved) { stands = true; once('stands', 'This browser holds some moving pictures still. Chrome lets them move', 9); } } }; m.drop = bye; m.bytes = () => m.fb; return m;
  }

  // ---- 🎬 movies, and tabs that are shared ----
  /** Runs it, or holds it, whatever it should be now. */
  function go(m) { if (!m.v || m.dead) return; const on = m.playing && m.runs && !resting; if (on) { if (m.src && !m.stream && snd && snd.X.state !== 'running') rouse(); if (m.v.paused) { const p = m.v.play(); if (p) p.catch((e) => { if (e && e.name === 'NotAllowedError' && !m.v.muted) refuse(m); }); } voice(m); } else { if (m.fade) glide(m.fade.gain, 0, 0.012); setTimeout(() => { if (!m.dead && !(m.playing && m.runs && !resting)) m.v.pause(); }, m.fade && m.loud ? 80 : 0); } }
  async function openFilm(src, info, kind) {
    const v = document.createElement('video'), url = src instanceof Blob ? URL.createObjectURL(src) : ''; v.muted = v.defaultMuted = v.playsInline = v.loop = true; v.preload = 'auto'; v.disablePictureInPicture = true; v.disableRemotePlayback = true; v.setAttribute('playsinline', ''); const m = mover(kind, info.w || 0, info.h || 0); m.v = v; m.runs = false; m.near = 0;
    m.drop = () => { v.onresize = v.onseeked = v.onerror = null; if (m.cb) v.cancelVideoFrameCallback(m.cb); v.pause(); if (m.stream) { if (m.mine) for (const t of m.stream.getTracks()) t.stop(); v.srcObject = null; } else { v.removeAttribute('src'); v.load(); if (url) URL.revokeObjectURL(url); } m.half = null; };
    const until = (name, ok, sec) => new Promise((yes, no) => { if (ok()) return yes(); const t = setTimeout(() => done(Error('late')), sec * 1000), hear = () => { if (ok()) done(); else if (name === 'loadeddata' && !v.videoWidth) done(Error('error')); }, err = () => done(Error('error')), done = (e) => { clearTimeout(t); v.removeEventListener(name, hear); v.removeEventListener('error', err); if (e) no(e); else yes(); }; v.addEventListener(name, hear); v.addEventListener('error', err); });
    try { if (src instanceof Blob || typeof src === 'string') v.src = url || src; else { v.srcObject = m.stream = src; v.play().catch(() => {}); } await until(m.stream ? 'resize' : 'loadeddata', () => v.videoWidth > 0 && v.readyState > 1, m.stream ? 20 : 25); } catch (e) { end(m); throw Error(m.stream ? 'Nothing came over the line' : e.message === 'late' ? 'That movie did not load' : 'This browser cannot play that movie'); }
    const size = () => { m.w = v.videoWidth; m.h = v.videoHeight; v.width = m.w; v.height = m.h; const k = Math.min(1, BIG / Math.max(m.w, m.h)); m.half = k < 1 ? canvas(m.w * k, m.h * k) : null; }, image = () => { if (!m.half) return v; m.half.getContext('2d').drawImage(v, 0, 0, m.half.width, m.half.height); return m.half; }; size();
    m.dur = Number.isFinite(v.duration) ? v.duration : info.dur || 0; m.hasSound = m.stream ? m.stream.getAudioTracks().length > 0 : info.sound !== undefined ? !!info.sound : v.mozHasAudio || !!(v.audioTracks && v.audioTracks.length) || v.webkitAudioDecodedByteCount > 0;
    // a face for the tray: movies like to begin with black, so a dark first picture is not taken for one
    { const k = Math.min(1, 960 / Math.max(m.w, m.h)), c = m.poster = canvas(m.w * k, m.h * k), g = c.getContext('2d'), t = canvas(8, 8), q = t.getContext('2d', { willReadFrequently: true }), draw = () => g.drawImage(v, 0, 0, c.width, c.height), dark = () => { q.drawImage(c, 0, 0, 8, 8); const d = q.getImageData(0, 0, 8, 8).data; let s = 0; for (let i = 0; i < 256; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s < 64 * 3 * 14; }; draw(); if (!m.stream && m.dur > 0.5 && dark()) for (const at of [Math.min(1.5, m.dur * 0.2), m.dur * 0.4]) { v.currentTime = at; try { await until('seeked', () => !v.seeking && Math.abs(v.currentTime - at) < 0.3, 4); } catch { break; } draw(); if (!dark()) break; } if (v.currentTime > 0 && !m.stream) { v.currentTime = 0; await until('seeked', () => !v.seeking, 4).catch(() => {}); } }
    if (m.dead) throw Error('gone'); if (v.error || v.readyState < 2) { end(m); throw Error('This browser cannot play that movie'); } sheet(m, image()); v.onerror = () => { m.over = true; m.playing = m.live = false; once('film', 'A movie broke off. The rest works', 6); }; const FPS = { gap: 1 / 30, at: 0, cb: -9 }; let was = v.currentTime, jumped = -9, lag = 0.08;
    // every new picture of the film rings here. In a headset the flat page's bell may stand still: then the film's own time is read instead, in the headset's frame (see step)
    const ring = v.requestVideoFrameCallback ? (now, d) => { m.cb = v.requestVideoFrameCallback(ring); const g = d.mediaTime - FPS.at; if (g > 0.004 && g < 0.2) FPS.gap += (g - FPS.gap) * 0.1; FPS.at = d.mediaTime; FPS.cb = clock(); m.fresh = true; } : null; if (ring) m.cb = v.requestVideoFrameCallback(ring);
    v.onresize = () => { if (!v.videoWidth || v.videoWidth === m.w && v.videoHeight === m.h) return; size(); if (m.tex) m.tex.dispose(); m.fresh = true; };      // a shared tab changes its shape whenever its window does
    v.onseeked = () => { m.fresh = true; }; if (m.stream) { for (const t of m.stream.getTracks()) t.addEventListener('ended', () => { if (!m.mine && !m.over) note(t.kind === 'audio' ? 'the sound of the tab ended' : 'the tab ended'); if (t.kind === 'video' && !m.over) { m.over = true; m.playing = false; if (m.onend) m.onend(); } }); }
    Object.defineProperty(m, 'time', { get: () => v.currentTime }); m.play = () => { m.playing = true; m.over = false; if (m.runs) go(m); else { turnAt = 0; let n = 0; for (const q of movers) if (q.v && q.runs) n++; if (n < FILMS()) { m.runs = true; go(m); } } }; m.pause = () => { m.playing = false; go(m); }; m.seek = (t) => { if (m.stream || !m.dur) return; v.playbackRate = 1; v.currentTime = clamp(+t || 0, 0, Math.max(0, m.dur - 0.05)); };
    m.setLoud = (on) => { on = !!on && !kit.preview && !m.mine && m.hasSound; m.refused = false; if (on !== m.loud) note(m.kind + (on ? ' on' : ' off')); m.loud = on; if (on) voice(m); else if (m.bare) bare(m); else if (m.fade) { glide(m.fade.gain, 0, 0.02); setTimeout(() => { if (!m.loud && !m.dead) v.muted = true; }, 130); } else v.muted = true; };
    /** Where everybody else is. A little off is walked, far off is jumped, and a jump aims at where the film will be when it has landed. */
    m.sync = (t) => { if (m.stream || !m.dur || v.seeking || v.readyState < 2 || !(Math.abs(t) < 1e9)) return; let d = (t - v.currentTime) % m.dur; if (d > m.dur / 2) d -= m.dur; if (d < -m.dur / 2) d += m.dur; const now = clock(); if (Math.abs(d) > 0.6 || v.paused && Math.abs(d) > 0.1) { if (now - jumped < 1.2) return; jumped = now; v.playbackRate = 1; const to = ((t + (v.paused ? 0 : lag)) % m.dur + m.dur) % m.dur; v.currentTime = to; v.addEventListener('seeked', () => { lag += (Math.min(0.8, clock() - now) - lag) * 0.5; }, { once: true }); return; } const r = Math.abs(d) < 0.03 ? 1 : 1 + clamp(d * 0.5, -0.03, 0.03); if (Math.abs(v.playbackRate - r) > 0.004 || r === 1 && v.playbackRate !== 1) v.playbackRate = r; };
    m.step = () => { const now = clock(), t = v.currentTime; m.live = !v.paused && v.readyState > 2 && !m.over; if (m.live && !m.fresh && now - FPS.cb > 0.12 && t !== was && now - m.upAt >= FPS.gap * 0.9) { m.fresh = true; m.polled = (m.polled || 0) + 1; } };
    m.push = () => { was = v.currentTime; if (v.onresize) v.onresize(); /* the event may come a frame after the new shape */ if (v.readyState > 1) pour(m, image()); m.fresh = false; }; turnAt = 0; { let n = 0; for (const q of movers) if (q.v && q.runs) n++; if (n < FILMS()) { m.runs = true; go(m); } } return m;
  }

  // ---- 📺 YouTube ---- a frame on the wall that is dark until somebody presses it, and on a screen the real player, laid exactly on it
  function openTube(id, start = 0) {
    const m = mover('tube', 16, 9), c = m.poster = canvas(960, 540), g = c.getContext('2d'); m.id = id; m.start = start; m.playing = false; m.runs = false; m.hasSound = true; m.loud = false; m.runs = false; let box = null, f = null, link = null, saw = null, W = 0, H = 0, sizeAt = -9, off = null, heard = -9, knock = 0, wasOn = false, state = -1, t0 = 0, tAt = 0, away = false, why = '', hushed = false, stood = false; const lays = new Map();
    const face = () => { const inside = worn(), NO = ['YouTube plays on a flat screen only', kit.net && kit.net() ? 'On the PC press Share a tab' : 'It cannot be drawn in here'], k = g.createLinearGradient(0, 0, 960, 540); g.setTransform(1, 0, 0, 1, 0, 0); k.addColorStop(0, '#1c0733'); k.addColorStop(0.55, '#0a0214'); k.addColorStop(1, '#2a0530'); g.fillStyle = k; g.fillRect(0, 0, 960, 540); g.strokeStyle = '#B04BFF'; g.lineWidth = 6; g.strokeRect(9, 9, 942, 522); g.strokeStyle = '#FF12A8'; g.lineWidth = 5; g.beginPath(); g.arc(480, 210, 82, 0, 7); g.stroke(); const l = g.createLinearGradient(440, 160, 540, 260); l.addColorStop(0, '#12D4FF'); l.addColorStop(1, '#FF12A8'); g.fillStyle = g.strokeStyle = l; g.beginPath(); if (inside) { g.lineWidth = 9; g.roundRect(430, 172, 100, 64, 9); g.moveTo(452, 256); g.lineTo(508, 256); g.stroke(); } else { g.moveTo(455, 165); g.lineTo(535, 210); g.lineTo(455, 255); g.closePath(); g.fill(); }      // in a headset a screen, for there is nothing to play
      g.textAlign = 'center'; g.fillStyle = '#FFE9FB'; g.font = '600 38px system-ui,sans-serif'; const [a, b] = inside ? NO : why ? [why, /answer/.test(why) ? 'Press play to try again' : 'Its own page still has it'] : ['A YouTube video', 'Press play: it is asked from YouTube then']; g.fillText(a, 480, 378); g.font = '400 30px system-ui,sans-serif'; g.fillStyle = '#E9B8FF'; g.fillText(b, 480, 430); g.font = '400 22px ui-monospace,monospace'; g.fillStyle = '#A98BC9'; g.fillText(`youtu.be/${id}`, 480, 486); m.inside = inside; if (m.tex) pour(m, c); };
    const tell = (func, ...args) => { if (f && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), o.home ? location.origin : HOME); };
    const hear = (e) => { if (!f || e.source !== f.contentWindow || !(o.home ? e.origin === location.origin : FROM.has(e.origin)) || typeof e.data !== 'string' || e.data.length > 60000) return; let d; try { d = JSON.parse(e.data); } catch { return; } if (!d || typeof d !== 'object') return; heard = clock(); const i = d.info; if (d.event === 'onError') { const n = +(i && typeof i === 'object' ? i.errorCode : i); return fail(n === 101 || n === 150 ? 'Its owner shows it only on YouTube' : n === 100 ? 'That video is gone' : 'YouTube did not play it here'); } if (!i || typeof i !== 'object') return;
      if (Number.isFinite(i.currentTime)) { t0 = i.currentTime; tAt = clock(); } if (Number.isFinite(i.duration) && i.duration > 0) m.dur = i.duration; if (Number.isFinite(i.playerState)) { state = i.playerState; m.playing = state === 1 || state === 3; } if (typeof i.muted === 'boolean') m.muted = i.muted; if (typeof i.muted === 'boolean' && !off) m.loud = !i.muted; };
    const fail = (words) => { why = words; shut(); face(); link = document.createElement('a'); link.href = `https://www.youtube.com/watch?v=${id}`; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Open it on YouTube'; link.style.cssText = 'position:absolute;left:50%;bottom:3%;transform:translateX(-50%);padding:10px 20px;border-radius:999px;background:#FF12A8;color:#fff;font:600 16px system-ui,sans-serif;text-decoration:none;white-space:nowrap;box-shadow:0 0 0 2px #12D4FF'; stage(); box.append(link); };
    // A click into the player gives it the keyboard, and then X and Esc would reach nobody: Stop has to work always. So the room takes the keys back. Whoever came in with Tab wants the player's own buttons, and keeps them
    let tabAt = -9; const tabbed = (e) => { if (e.key === 'Tab') tabAt = clock(); }, lent = () => { if (clock() - tabAt < 0.5) return; setTimeout(() => { if (f && document.activeElement === f && !document.fullscreenElement) kit.canvas.focus({ preventScroll: true }); }, 250); };
    // and while something is held in the room, the player lets the pointer through: else it would swallow the letting go, and the frame would stick to the mouse
    const hold_ = (e) => { if (box) box.style.pointerEvents = e.type === 'pointerdown' ? 'none' : ''; }, holds = (on) => { const f_ = on ? 'addEventListener' : 'removeEventListener'; kit.canvas[f_]('pointerdown', hold_, true); kit.canvas[f_]('lostpointercapture', hold_); window[f_]('pointerup', hold_, true); window[f_]('pointercancel', hold_, true); };
    const stage = () => { if (box) return; holds(true); addEventListener('blur', lent); addEventListener('keydown', tabbed, true); box = document.createElement('div'); box.className = 'cinema-tube'; box.style.cssText = 'position:fixed;left:0;top:0;transform-origin:0 0;visibility:hidden;overflow:hidden;will-change:transform'; W = 0; kit.canvas.after(box); };      // right behind the picture of the room: everything the page lays over it lies over this too
    function shut() { clearInterval(knock); clearTimeout(off); off = null; if (saw) removeEventListener('message', saw); saw = null; holds(false); removeEventListener('blur', lent); removeEventListener('keydown', tabbed, true); if (box) box.remove(); box = f = link = null; m.live = m.playing = m.loud = hushed = stood = false; state = -1; }
    m.play = () => { if (worn()) { say(kit.net && kit.net() ? 'YouTube cannot be drawn in here. On the PC press Share a tab' : 'YouTube plays on a flat screen only', 6); return; } if (kit.preview || kit.wall) return; m.playing = true; if (f) { tell('playVideo'); return; } why = ''; shut(); m.playing = true; stage(); saw = hear; addEventListener('message', hear); f = document.createElement('iframe'); f.title = 'YouTube player'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox');
      f.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;background:#0a0214'; f.src = o.home || `${HOME}/embed/${id}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}${start || t0 ? `&start=${Math.floor(t0 || start)}` : ''}`; box.append(f); m.loud = true; heard = -9; const silent = () => { if (f && heard < 0) fail('YouTube did not answer'); }; clearInterval(knock); knock = setTimeout(silent, 30000);
      f.onload = () => { clearInterval(knock); const at = clock(); if (heard < 0) knock = setInterval(() => { if (heard > 0) return clearInterval(knock); if (clock() - at > 8) return silent(); /* without a line the browser's own grey page has loaded there, and it says nothing */ if (f && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), o.home ? location.origin : HOME); }, 200); }; };
    m.pause = () => { m.playing = false; tell('pauseVideo'); }; m.seek = (t) => { t0 = clamp(+t || 0, 0, 359999); tAt = clock(); tell('seekTo', t0, true); }; m.setLoud = (on) => { if (!f) return; m.loud = !!on; if (on && off) { clearTimeout(off); off = null; } tell(on ? 'unMute' : 'mute'); }; m.sync = (t) => { if (f && state === 1 && Math.abs(t - m.time) > 1.5 && clock() - (m.jump || -9) > 4) { m.jump = clock(); m.seek(t); } };
    /** Told to be mute, and given 80 ms to say that it is. A player that does not answer is taken away: Stop means silence, not a request. It begins again where it was. */
    m.quiet = () => { if (!f) return; hushed = false; m.loud = false; m.muted = false; tell('mute'); clearTimeout(off); off = setTimeout(() => { off = null; if (f && !m.muted) { if (tAt) t0 = m.time; shut(); } }, 80); }; m.rest = (on) => { if (on) { wasOn = m.playing; if (f) { m.pause(); m.quiet(); } } else if (wasOn && f) m.play(); };
    Object.defineProperty(m, 'time', { get: () => (tAt ? t0 + (state === 1 ? clock() - tAt : 0) : start) }); Object.defineProperty(m, 'open', { get: () => !!f });
    /** Its frame in the room: a matrix (x to the right, y up, z out of the wall, middle of the frame) and half its size. Asked for at every move of the frame, not of the camera. */
    m.lay = (key, M, hw, hh) => { let l = lays.get(key); if (!l) lays.set(key, l = { M: new THREE.Matrix4(), hw, hh }); l.M.copy(M); l.hw = hw; l.hh = hh; const e = M.elements; m.place(key, e[12], e[13], e[14], Math.max(hw, hh)); if (hushed) { hushed = false; m.setLoud(true); } if (stood && !worn()) { stood = false; m.play(); } };
    /** The last of its frames is gone, or only its wall for a moment: mute at once. The player itself goes when nobody keeps it. */
    m.gone = (key) => { lays.delete(key); m.at.delete(key); if (lays.size) return; if (!m.went) m.went = clock(); if (f && m.loud) { m.setLoud(false); hushed = true; } };
    m.step = () => {
      if (m.inside !== worn()) face(); m.live = !!f && state === 1; if (!box) return; if (f && m.playing && lost(m)) { m.pause(); stood = true; } if (worn()) { if (!away) { away = true; box.style.visibility = 'hidden'; if (f) { m.pause(); m.quiet(); } } return; } away = false;
      let best = null, big = 0; for (const l of lays.values()) { const q = lie(l); if (q && q.big > big) { big = q.big; best = { ...q, l }; } } m.seen = !!best; const K = kit.mods.scopes, see = best && !(K && K.active) ? 'visible' : 'hidden';      /* 🔭 a kaleidoscope fills the picture, and this frame lies over the picture: it would be in front, and take the taps. It is heard as before */ if (box.style.visibility !== see) box.style.visibility = see; if (!best) return;
      const now = clock(), long = best.long, want = clamp(long, 480, 1600); if (!W || (want / W > 1.35 || want / W < 0.74) && now - sizeAt > 0.5) { W = Math.round(want); sizeAt = now; } H = Math.round(W * best.l.hh / best.l.hw); const px = W + 'x' + H; if (m.px !== px || !box.style.width) { m.px = px; box.style.width = W + 'px'; box.style.height = H + 'px'; box.style.borderRadius = Math.round(W * 0.018) + 'px'; } const s = css(best.l, W, H); if (s !== m.css) { m.css = s; box.style.transform = s; }
    };
    m.push = () => {}; m.drop = () => { shut(); lays.clear(); }; m.box = () => box; face(); sheet(m, c); return m;
  }
  // The way of a point: the frame's own pixels -> the wall -> the camera -> the window. All of it is one matrix, and CSS takes it as it is, division by depth included; so the player lies on the wall for the same reason the wall does.
  const PV = new THREE.Matrix4(), LM = new THREE.Matrix4(); let rect = null, rectAt = -9;
  function lens() { kit.camera.updateMatrixWorld(); PV.multiplyMatrices(kit.camera.projectionMatrix, LM.copy(kit.camera.matrixWorld).invert()); if (clock() - rectAt > 0.25) { rectAt = clock(); rect = kit.canvas.getBoundingClientRect(); } }
  function lie(l) {
    const e = l.M.elements, n = e[8] * (eye.x - e[12]) + e[9] * (eye.y - e[13]) + e[10] * (eye.z - e[14]); if (n < 0.02 || !rect) return null; const p = PV.elements; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, some = false; const X = [], Y = [];
    for (let i = 0; i < 4; i++) { const a = (i === 1 || i === 2 ? 1 : -1) * l.hw, b = (i < 2 ? 1 : -1) * l.hh, x = e[12] + e[0] * a + e[4] * b, y = e[13] + e[1] * a + e[5] * b, z = e[14] + e[2] * a + e[6] * b, w = p[3] * x + p[7] * y + p[11] * z + p[15]; if (w < 0.02) { some = true; continue; } const u = (p[0] * x + p[4] * y + p[8] * z + p[12]) / w, v = (p[1] * x + p[5] * y + p[9] * z + p[13]) / w; X[i] = u * rect.width / 2; Y[i] = v * rect.height / 2; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    if (p[3] * e[12] + p[7] * e[13] + p[11] * e[14] + p[15] < 0.02 && x1 < x0) return null; if (!some && (x0 > 1 || x1 < -1 || y0 > 1 || y1 < -1)) return null; const long = some ? 960 : Math.max(Math.hypot(X[1] - X[0], Y[1] - Y[0]), Math.hypot(X[2] - X[3], Y[2] - Y[3])); return { long, big: (x1 - x0) * (y1 - y0) || 0.01 };
  }
  const NUM = (x) => (Math.abs(x) < 1e-12 ? '0' : x.toPrecision(10)), cols = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  function css(l, W, H) {
    const e = l.M.elements, p = PV.elements, a = 2 * l.hw / W, b = -2 * l.hh / H, put = (c, x, y, z, w) => { const cx = p[0] * x + p[4] * y + p[8] * z + p[12] * w, cy = p[1] * x + p[5] * y + p[9] * z + p[13] * w, cw = p[3] * x + p[7] * y + p[11] * z + p[15] * w, r = rect.width / 2, s = rect.height / 2; c[0] = r * cx + (r + rect.left) * cw; c[1] = -s * cy + (s + rect.top) * cw; c[3] = cw; };
    put(cols[0], e[0] * a, e[1] * a, e[2] * a, 0); put(cols[1], e[4] * b, e[5] * b, e[6] * b, 0); put(cols[2], e[12] - e[0] * l.hw + e[4] * l.hh, e[13] - e[1] * l.hw + e[5] * l.hh, e[14] - e[2] * l.hw + e[6] * l.hh, 1); const k = 1 / Math.max(1e-3, p[3] * e[12] + p[7] * e[13] + p[11] * e[14] + p[15]), c = cols;
    return `matrix3d(${NUM(c[0][0] * k)},${NUM(c[0][1] * k)},0,${NUM(c[0][3] * k)},${NUM(c[1][0] * k)},${NUM(c[1][1] * k)},0,${NUM(c[1][3] * k)},0,0,1,0,${NUM(c[2][0] * k)},${NUM(c[2][1] * k)},0,${NUM(c[2][3] * k)})`;
  }

  // ═════════════════════════════════════════════════════════════ 🚪 the doors ═══
  const alive = new Map();      // the same file twice is one mover: address or blob -> Promise of it
  const own = (u) => { try { const x = new URL(u, location.href); return x.origin === location.origin && /^(https?|blob):$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
  async function sniff(src) { try { return await look(reader(typeof src === 'string' ? own(src) || (() => { throw Error('not of this house'); })() : src)); } catch (e) { console.warn('[cinema] sniff', e.message); return { ...NONE }; } }
  /** -> the same picture without its hidden notes, or null: this one cannot be cleaned that way (a JPEG, a BMP, a HEIC; the page draws those anew), or it is broken. Null is never to be shared as it is. */
  async function clean(blob, info) {
    try {
      info = info && info.type && info.kind ? info : await sniff(blob); const r = reader(blob), keep = [], holes = [], glue = () => new Blob(keep.filter((q) => q[1] > q[0]).map((q) => blob.slice(q[0], q[1])), { type: info.type });
      if (info.type === 'image/gif') return await walkGif(r, keep) ? glue() : null; if (info.type === 'image/png') return await walkPng(r, keep) ? glue() : null;
      if (info.type === 'image/webp') { const g = await walkWebp(r, keep); if (!g) return null; let n = 4; for (const q of keep) n += q[1] - q[0]; const parts = [new Uint8Array([82, 73, 70, 70, n & 255, n >> 8 & 255, n >> 16 & 255, n >>> 24, 87, 69, 66, 80])]; for (const [a, b] of keep) if (g.flags >= a && g.flags < b && await r.need(g.flags)) parts.push(blob.slice(a, g.flags), new Uint8Array([r.u8(g.flags) & ~12]), blob.slice(g.flags + 1, b)); else parts.push(blob.slice(a, b)); return new Blob(parts, { type: info.type }); }
      if (info.type === 'image/avif') { await walkAvif(r, holes); return holes.deep ? null : punch(blob, holes, info.type); } if (/^video\/(mp4|quicktime)$/.test(info.type)) return await walkMovie(r, holes) ? punch(blob, holes, info.type) : null; if (/^video\/(webm|x-matroska)$/.test(info.type)) return await walkWebm(r, holes) ? punch(blob, holes, info.type) : null; return null;
    } catch (e) { console.warn('[cinema] clean', e.message); return null; }
  }
  async function make(src, info) {
    if (typeof MediaStream !== 'undefined' && src instanceof MediaStream) return openFilm(src, {}, 'cast'); let r = null; if (!info || !info.kind || !info.type) { r = reader(src); info = await look(r); } if (dead) throw Error('gone');
    if (info.kind === 'anim') return openAnim(typeof src === 'string' ? await (r || reader(src)).whole() : src, info); if (info.kind === 'movie') return openFilm(src, info, 'movie'); throw Error(info.kind === 'still' ? 'That picture does not move' : 'That is no picture this page can read');
  }
  /** src: a Blob, an address of this house, a MediaStream, or what tube() gave back. Throws an Error whose message is meant for people. */
  function open(src, info) {
    if (dead) return Promise.reject(Error('gone')); if (src && typeof src === 'object' && typeof src.id === 'string' && !(src instanceof Blob) && !(typeof MediaStream !== 'undefined' && src instanceof MediaStream)) return /^[A-Za-z0-9_-]{11}$/.test(src.id) ? Promise.resolve(openTube(src.id, clamp(+src.start || 0, 0, 359999))) : Promise.reject(Error('That is no YouTube video')); if (typeof src === 'string') { src = own(src); if (!src) return Promise.reject(Error('That is not on this page')); } else if (!(src instanceof Blob) && !(typeof MediaStream !== 'undefined' && src instanceof MediaStream)) return Promise.reject(Error('That is no picture this page can read'));
    if (alive.has(src)) return alive.get(src); const p = make(src, info); alive.set(src, p); p.then((m) => { m.key = src; if (m.dead) alive.delete(src); }, () => alive.delete(src)); return p;
  }
  const shares = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !kit.preview && !/Android|Mobile|Quest/.test(navigator.userAgent);
  /** Straight from a click, with nothing awaited before it: the browser asks which tab, and that question is the only permission there is. */
  function share() {
    if (!shares()) return Promise.reject(Error('This browser cannot share a tab')); let ask, stay = null; try { stay = new CaptureController(); stay.setFocusBehavior('no-focus-change'); } catch { stay = null; }      // the room stays in front: hidden, it would stand still before the tab hangs anywhere
    try { ask = navigator.mediaDevices.getDisplayMedia({ ...(stay ? { controller: stay } : {}), video: { displaySurface: 'browser', frameRate: { ideal: 30, max: 30 }, width: { max: 1920 }, height: { max: 1080 } }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false }, preferCurrentTab: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'include', systemAudio: 'include' }); } catch (e) { return Promise.reject(e); }
    return ask.then(async (s) => { for (const t of s.getVideoTracks()) t.contentHint = 'motion'; const m = await openFilm(s, {}, 'cast'); m.mine = true; return m; });      // whoever shares it hears the tab itself: their own copy on the wall stays mute
  }

  // ---- 🕸️ a line between two devices of one room ---- no STUN, no TURN: it knows no address outside the house, and takes none
  const near_ = (a) => /^[0-9a-z-]{1,60}\.local$/i.test(a) || /^(10|127)\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(a) || /^192\.168\.\d{1,3}\.\d{1,3}$/.test(a) || /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(a) || /^169\.254\.\d{1,3}\.\d{1,3}$/.test(a) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}$/.test(a) || /^(::1|fe[89ab][0-9a-f]:[0-9a-f:]+|f[cd][0-9a-f]{2}:[0-9a-f:]+)$/i.test(a);
  const mayGo = (c) => { const m = typeof c === 'string' && c.length < 400 && !/[\r\n]/.test(c) && /^(?:a=)?candidate:\S{1,40} [12] (?:udp|tcp) \d{1,10} (\S{1,64}) \d{1,5} typ host/i.exec(c); return !!m && near_(m[1]); };
  /** One end of it. With `stream` it is the end that shares and speaks first; without, it waits for an offer.
   *  send(words) is to bring a small plain object to the other end's hear(words); got(mover) when the picture is there; lost() when the line is dead. -> { hear, end, pc } */
  function line({ stream = null, send, got = () => {}, lost = () => {} }) {
    const pc = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' }), wait = []; let mute_ = false, gone = false, set = false, m = null, t = 0, stage = 0, chain = Promise.resolve(); const end_ = (say_ = true) => { if (gone) return; if (!say_ && !mute_) try { send({ k: 'bye' }); } catch { /* nobody there to tell */ } gone = true; clearTimeout(t); pc.onicecandidate = pc.ontrack = pc.onconnectionstatechange = null; pc.close(); if (m && !m.dead) { m.over = true; m.live = m.playing = false; } if (say_) lost(); };
    pc.onicecandidate = (e) => { const c = e.candidate; if (c && mayGo(c.candidate)) send({ k: 'ice', c: c.candidate, i: c.sdpMLineIndex || 0 }); };
    pc.onconnectionstatechange = () => { const is = pc.connectionState; if (is === 'connected' || is === 'disconnected' || is === 'failed') note(is === 'connected' ? 'a line stands' : is === 'failed' ? 'a line broke' : 'a line stutters'); clearTimeout(t); if (pc.connectionState === 'failed') end_(); else if (pc.connectionState === 'disconnected') t = setTimeout(end_, 6000); };
    const wide = (s) => s.replace(/(a=fmtp:\d+ (?=[^\r\n]*useinbandfec=1)[^\r\n]*)/g, (x) => (/stereo=1/.test(x) ? x : x + ';stereo=1;sprop-stereo=1;maxaveragebitrate=160000'));      // music, not a telephone
    const best = (tr) => { try { const l = RTCRtpReceiver.getCapabilities('video').codecs, score = (c) => (/h264/i.test(c.mimeType) ? 0 : /vp8/i.test(c.mimeType) ? 1 : /vp9/i.test(c.mimeType) ? 2 : /rtx|red|ulpfec/i.test(c.mimeType) ? 3 : 9); tr.setCodecPreferences(l.filter((c) => score(c) < 9 && !(/h264/i.test(c.mimeType) && !/packetization-mode=1/.test(c.sdpFmtpLine || ''))).sort((a, b) => score(a) - score(b))); } catch { /* then the browser's own order */ } };      // what a headset can decode without its processor comes first
    async function offer() { for (const x of stream.getTracks()) { const s = pc.addTrack(x, stream); if (x.kind === 'video') { best(pc.getTransceivers().find((q) => q.sender === s)); const p = s.getParameters(); if (p.encodings && p.encodings[0]) { p.encodings[0].maxBitrate = 6e6; p.degradationPreference = 'maintain-resolution'; /* any other wish, and Chrome makes the tab itself tiny while the line is still finding its pace; a tiny picture needs no more of the line, so it stays tiny */ s.setParameters(p).catch(() => {}); } } } await pc.setLocalDescription(await pc.createOffer()); send({ k: 'offer', s: pc.localDescription.sdp }); }
    if (stream) chain = offer().catch((e) => { console.warn('[cinema] line', e.message); end_(); }); else { let opening = false; pc.ontrack = (e) => { const s = e.streams[0]; if (opening || !s || e.track.kind !== 'video') return; opening = true; setTimeout(() => open(s).then((x) => { if (gone) return end(x); m = x; m.level = lineLevel; got(x); }, (er) => { console.warn('[cinema] line', er.message); end_(); }), 60); }; }
    /** How loud the other end says its sound is, 0 to 1: it stands in every packet, so it is known even where nothing of it is heard. -1: nothing came for a second */
    const lineLevel = () => { try { const r = pc.getReceivers().find((x) => x.track && x.track.kind === 'audio'), s = r && r.getSynchronizationSources()[0]; return s && s.audioLevel !== undefined && performance.timeOrigin + performance.now() - s.timestamp < 1000 ? s.audioLevel : -1; } catch { return -1; } };
    async function hear(q) {
      if (gone || !q || typeof q !== 'object') return; if (q.k === 'bye') { if (stream || stage) { note('the other end hung up'); end_(); } return; }      /* before any offer it is meant for the line before this one: taken for its own, no line ever came up again after one had broken */ if (q.k === 'ice') { if (!mayGo(q.c) || !(q.i >= 0 && q.i < 8) || wait.length > 60) return; const c = { candidate: q.c, sdpMLineIndex: q.i | 0 }; if (set) await pc.addIceCandidate(c).catch(() => {}); else wait.push(c); return; }
      if (typeof q.s !== 'string' || q.s.length > 16000 || !/^v=0\r?\n/.test(q.s) || q.k !== (stream ? 'answer' : 'offer') || stage) return; stage = 1; const sdp = wide(q.s.replace(/^a=candidate:.*\r?\n/gm, '').replace(/^c=IN IP[46] .*$/gm, 'c=IN IP4 0.0.0.0'));
      await pc.setRemoteDescription({ type: q.k, sdp }); if (!stream) { const a = await pc.createAnswer(); await pc.setLocalDescription({ type: 'answer', sdp: wide(a.sdp) }); send({ k: 'answer', s: pc.localDescription.sdp }); } set = true; for (const c of wait.splice(0)) await pc.addIceCandidate(c).catch(() => {});
    }
    return { hear: (q) => (chain = chain.then(() => hear(q)).catch((e) => { console.warn('[cinema] line', e.message); end_(); })), /** still: a new line takes its place, so the other end is not told: it would hang up the new one */ end: (still = false) => { mute_ = still; end_(false); }, pc, get up() { return pc.connectionState === 'connected'; } };
  }

  // ═════════════════════════════════════════════════════════════ ⏱️ one frame ═══
  const due = []; let hearAt = 0;
  function step(dt, t, play) {
    if (dead) return; const began = performance.now(), now = began / 1000, gap = clamp(now - last, 0, 0.5); last = now; if (!movers.size) return; if (play && play.level !== undefined) rung = play.level; let flat = false; for (const m of movers) if (m.kind === 'tube' && m.box()) flat = true;
    if (flat) lens(); senses(); const c = kit.camera, wide = worn() ? 1.0 : Math.atan(Math.tan((c.fov || 60) * Math.PI / 360) * Math.hypot(1, c.aspect || 1)); for (const m of movers) if (m.kind !== 'tube') regard(m, wide);
    if (now > turnAt) { turnAt = now + 0.25; raw = 0; for (const m of movers) if (m.raw && m.runs && !(m.raw > MOST() / 3)) raw = Math.max(raw, m.raw); turns(); }
    const eye = worn() && kit.mods.scopes && kit.mods.scopes.covers, least = eye ? 0.12 : worn() ? rung ? 0.024 : 0.06 : rung ? 0.011 : 0.03;      // eye: a kaleidoscope is before both eyes, and the wall behind it only a dim rim
        // at the foot of the page's ladder moving pictures come half as often, before anything else gets poorer
    due.length = 0; for (const m of movers) if (m.step) { m.step(gap); if (m.fresh && now - m.upAt >= least && (m.seen || m.upAt < 0)) due.push(m); }
    // in a headset one picture goes over in a frame, the one that waited longest, so that no frame carries two
    if (worn() && due.length && kit.painted) { due.length = 0; kit.filmTurn = true; } kit.painted = false;      // ... and none that carries a picture and a freshly painted kaleidoscope. The film has the next one: optics.js leaves it free
    if (due.length > 1) due.sort((a, b) => a.upAt - b.upAt); for (let i = 0, n = 0, most = worn() ? 1 : o.mb || 3e6; i < due.length && n < most; i++) try { n += due[i].w * due[i].h * 4; due[i].push(); } catch (e) { due[i].fresh = false; once('up', 'A moving picture stopped. The rest works', 6); console.warn('[cinema]', e.message); }
    if (snd && now > hearAt) { hearAt = now + 0.04; mixdown(); } if (now > guardAt) guard(now); eased += (performance.now() - began - eased) * 0.05;
  }
  function mixdown() {
    let n = 0, heard = 0; for (const m of movers) if (m.bare) { if (m.loud) { n++; bare(m); } } else if (m.far && m.loud && m.runs) { n++; heard += m.near * m.near; if (Math.abs(m.near - (m.nearWas ?? -1)) > 0.006) { m.nearWas = m.near; m.far.gain.setTargetAtTime(m.near, snd.X.currentTime, 0.08); } if (m.pan.pan && Math.abs(m.side - (m.sideWas ?? 9)) > 0.01) { m.sideWas = m.side; m.pan.pan.setTargetAtTime(m.side, snd.X.currentTime, 0.08); } }
    const v = kit.mods && kit.mods.voice, duck = (v && v.level > 0.01 ? 0.55 : 1) * (kit.sub && kit.sub.running ? 0.42 : 1), many = 0.62 * volume / Math.sqrt(Math.max(1, Math.round(heard * 20) / 20)); if (duck !== snd.duck) { snd.out.gain.setTargetAtTime(duck, snd.X.currentTime, duck < snd.duck ? 0.03 : 0.4); snd.duck = duck; } if (many !== snd.n) { snd.n = many; snd.bus.gain.setTargetAtTime(many, snd.X.currentTime, 0.1); }
    // nothing sounds for a while: the desk sleeps. Only when no film is led through it, for that would stand still
    if (n || [...movers].some((m) => m.inner || m.src && !m.stream && m.runs)) snd.at = clock(); else if (snd.X.state === 'running' && !snd.nap && clock() - snd.at > 20) doze();
  }
  const bytes = () => { let n = 0; for (const m of movers) if (m.bytes) n += m.bytes(); return n; };

  return {
    sniff, clean, open, share, tube, line, step, silence, hush, wake, unlock, heir, get tale() { return tale; }, get told() { return tolds; }, /** how many pictures of films went up so far */ get uploads() { return uploads; }, get where() { return movers.size ? where : ''; }, get shares() { return shares(); }, get active() { for (const m of movers) if (m.live) return true; return false; }, movers, get resting() { return resting; }, ears, get tap() { return snd ? snd.tap : null; }, get sings() { return singer(); }, get tabbed() { for (const m of movers) if (m.mine && m.stream && m.hasSound && m.playing && !m.over) return true; return false; }, get volume() { return volume; }, setVolume(v) { volume = clamp(+v || 0); },
    /** Before the headset opens: everything that hangs has its first picture and its texture already (open() sees to that), so there is only the desk and the worker to wake. */
    async warm() { reel({ do: 'end', id: -1 }); }, free() { for (const m of [...movers]) end(m); dead = true; if (room) room.end(); if (snd) snd.X.close().catch(() => {}); snd = null; },
    get cost() { return eased; }, bytes, get ceiling() { return MOST(); }, bench: { desk, get snd() { return snd; }, get raw() { return raw; }, get uploads() { return uploads; }, reels, alive, mayGo, reader, look, home(u) { o.home = u; } },
  };
}
