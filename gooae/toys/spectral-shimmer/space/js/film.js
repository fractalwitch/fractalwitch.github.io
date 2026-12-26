// 🌀 The film: everything that is painted. A ring of light pieces in one texture, an exposure clock, and a quad per piece.
// A piece is written once and never touched again. How bright it is, where its smoke has gone and how far it has shattered
// follow in the shader from `tau - born`, so one turn of the persistence knob slows or hurries all the light in the air.
import { PER_ROW, TICKS, GONE, MEDIA, BIT, VERT, FRAG, makeLooks } from './film.glsl.js';

const LIVE = 3072;           // pieces that may be shown for one frame only
const SLACK = 768;           // slots beyond the budget, so that the oldest light has time to leave before its slot is needed
const TABLE = 8192;          // open ends that wait for the next piece of their stroke
const NAMES = Object.keys(MEDIA), SHAPES = ['thin', 'drift', 'cool', 'shatter'];
const HALO = 0.6;            // brightness of the glow next to the line, per unit of P.glow
const WORDS = 16;            // 32-bit words of one piece

/** How long light lives now, in seconds: the knob, its breath, and the hand that stretches time. Infinity = held. */
export function trailLife(P, phase, stretch) {
  if (P.hold || stretch === Infinity) return Infinity;
  return P.trail * Math.pow(2, P.trailBreath * 2.5 * Math.sin(phase * 2 * Math.PI)) * Math.max(1, stretch || 1);
}

/**
 * The ring itself, without three: slots, the clock, joints between pieces, undo. `half` turns a number into its 16-bit float.
 * Pieces have a running number; slot = number % size. The ring keeps `capacity` of them whatever the quality ladder says: how many of
 * the newest are drawn is only a window over it, one for the painting and one for its images, and light outside comes back when it opens again.
 */
export function makeRing({ capacity, half }) {
  const size = Math.ceil((capacity + SLACK) / PER_ROW) * PER_ROW, liveRow = size / PER_ROW, rows = liveRow + 2 * Math.ceil(LIVE / PER_ROW);
  const u32 = new Uint32Array(rows * PER_ROW * WORDS), f32 = new Float32Array(u32.buffer);
  const born = new Float64Array(size);                    // of a piece's end: grows along the ring, so the dead are always at its tail
  const ends = new Float64Array(TABLE).fill(-1), starts = new Float64Array(TABLE).fill(-1);
  const liveEnds = new Float64Array(TABLE).fill(-1), liveStarts = new Float64Array(TABLE).fill(-1);
  const owner = new Int32Array(size), out = new Uint8Array(size);   // the stroke a piece belongs to; 1 = undone, cleared or already erased
  const lo = new Int32Array(rows).fill(PER_ROW), hi = new Int32Array(rows).fill(-1);   // what is new in every row
  const gone = Array.from({ length: 4 }, () => ({ from: 0, to: 0, k: 1, rate: 0, stroke: 0 })), shows = [capacity, capacity], edges = new Float64Array(2).fill(-capacity);
  let tau = 0, head = 0, tail = 0, wrote = 0, holes = 0, brink = -capacity, liveSide = 0, liveCount = 0, liveShown = 0, liveEpoch = 0, liveRun = 0, lost = 0;

  const liveBase = (side) => (liveRow + side * Math.ceil(LIVE / PER_ROW)) * PER_ROW;
  const touch = (slot) => { const r = (slot / PER_ROW) | 0, c = slot - r * PER_ROW; if (c < lo[r]) lo[r] = c; if (c > hi[r]) hi[r] = c; };
  const cell = (x, y, z) => (Math.imul(Math.round(x * 1024), 73856093) ^ Math.imul(Math.round(y * 1024), 19349663) ^ Math.imul(Math.round(z * 1024), 83492791)) & (TABLE - 1);
  const near = (w, x, y, z) => Math.abs(f32[w] - x) + Math.abs(f32[w + 1] - y) + Math.abs(f32[w + 2] - z) < 1e-4;
  const slotOf = (n, live) => live ? liveBase(liveSide) + (n % LIVE) : n % size;
  const usable = (n, live) => live ? n >= liveRun : n >= tail && n < head && u32[(n % size) * WORDS + 10] !== 0 && tau - born[n % size] < 0.6;

  /** A direction in 32 bits: folded onto an octahedron. */
  function oct(x, y, z) {
    const s = Math.abs(x) + Math.abs(y) + Math.abs(z); let u = x / s, v = y / s;
    if (z < 0) { const a = (1 - Math.abs(v)) * (u >= 0 ? 1 : -1); v = (1 - Math.abs(u)) * (v >= 0 ? 1 : -1); u = a; }
    return ((Math.round(u * 32767) & 0xffff) | (Math.round(v * 32767) << 16)) >>> 0;
  }
  const pack = (a, b) => (half(a) | (half(b) << 16)) >>> 0;
  const tag = (stroke) => stroke > 0 ? 1 + (stroke - 1) % 4095 : 0;   // a stroke's number in the 12 bits a piece has left for it
  const byte = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255);

  /** Makes piece q (its end) and piece w (its start) share a joint. Returns false when they turn back on themselves. */
  function join(q, w, dx, dy, dz, ex, ey, ez) {
    const cos = dx * ex + dy * ey + dz * ez; if (cos < -0.98) return false;
    const s = 1 / Math.sqrt(2 + 2 * cos), t = oct((dx + ex) * s, (dy + ey) * s, (dz + ez) * s);
    u32[q + 13] = t; u32[w + 12] = t;
    u32[q + 11] |= BIT.joinB; u32[w + 11] |= BIT.joinA;
    return true;
  }

  function put(n, live, ax, ay, az, bx, by, bz, width, hue, alpha, core, seed, spark, stroke) {
    const slot = slotOf(n, live), w = slot * WORDS, white = hue === null || hue === undefined, h = white ? 0 : ((hue % 360) + 360) % 360, now = live ? 0 : Math.floor(tau * TICKS) >>> 0;
    f32[w] = ax; f32[w + 1] = ay; f32[w + 2] = az; u32[w + 3] = now;
    f32[w + 4] = bx; f32[w + 5] = by; f32[w + 6] = bz; u32[w + 7] = now;
    const a8 = byte(alpha), c8 = byte(core);
    u32[w + 8] = pack(width, width); u32[w + 9] = pack(h, h); u32[w + 10] = (a8 | (a8 << 8) | (c8 << 16) | (c8 << 24)) >>> 0;
    u32[w + 11] = ((Math.floor((seed - Math.floor(seed)) * 65535.99) << 16) | (tag(stroke) << 4) | (spark ? BIT.spark : 0) | (white ? BIT.white : 0)) >>> 0;
    u32[w + 12] = u32[w + 13] = 0; f32[w + 14] = 0; u32[w + 15] = 0;
    touch(slot);
    if (spark) return;

    let dx = bx - ax, dy = by - ay, dz = bz - az; const len = Math.hypot(dx, dy, dz);
    if (len < 1e-5) return;
    dx /= len; dy /= len; dz /= len; f32[w + 15] = len;
    const E = live ? liveEnds : ends, S = live ? liveStarts : starts;

    // the piece that ended here: carry on from it, with its width, colour and age, so that a stroke has no steps in it
    const at = cell(ax, ay, az), p = E[at];
    if (p >= 0 && usable(p, live)) {
      const ps = slotOf(p, live), q = ps * WORDS;
      if (!(u32[q + 11] & BIT.joinB) && near(q + 4, ax, ay, az)) {
        const l = 1 / f32[q + 15];
        if (join(q, w, (f32[q + 4] - f32[q]) * l, (f32[q + 5] - f32[q + 1]) * l, (f32[q + 6] - f32[q + 2]) * l, dx, dy, dz)) {
          for (let k = 0; k < 4; k++) u32[w + k] = u32[q + 4 + k];
          u32[w + 8] = ((u32[q + 8] >>> 16) | (u32[w + 8] & 0xffff0000)) >>> 0; u32[w + 9] = ((u32[q + 9] >>> 16) | (u32[w + 9] & 0xffff0000)) >>> 0;
          const s = u32[q + 10]; u32[w + 10] = (((s >>> 8) & 255) | (u32[w + 10] & 0xff00ff00) | (((s >>> 24) & 255) << 16)) >>> 0;
          f32[w + 14] = f32[q + 14] + f32[q + 15]; touch(ps);
        }
      }
    }
    // a piece that begins where this one ends closes a ring
    const to = cell(bx, by, bz), c = S[to];
    if (c >= 0 && c !== n && usable(c, live)) {
      const cs = slotOf(c, live), q = cs * WORDS;
      if (!(u32[q + 11] & BIT.joinA) && near(q, bx, by, bz)) {
        const l = 1 / f32[q + 15];
        if (join(w, q, dx, dy, dz, (f32[q + 4] - f32[q]) * l, (f32[q + 5] - f32[q + 1]) * l, (f32[q + 6] - f32[q + 2]) * l)) {
          for (let k = 0; k < 3; k++) u32[w + 4 + k] = u32[q + k];
          touch(cs);
        }
      }
    }
    E[to] = n; S[at] = n;
  }

  /** Lets go of the oldest pieces, up to number `to`. */
  function drop(to) { for (; tail < to; tail++) { const s = tail % size; if (out[s]) { out[s] = 0; holes--; } } }
  function settle(g) {                                    // an undone stroke has faded: wipe it, and give slots back if nothing came after them
    for (let n = Math.max(g.from, tail); n < g.to; n++) { const s = n % size; if (!g.stroke || owner[s] === g.stroke) { u32[s * WORDS + 10] = 0; touch(s); } }
    while (head > tail && u32[((head - 1) % size) * WORDS + 10] === 0) { const s = --head % size; if (out[s]) { out[s] = 0; holes--; } }
    g.from = g.to = g.stroke = 0; g.k = 1; g.rate = 0;
    for (const q of gone) q.to = Math.min(q.to, head);    // what is written there next is new light
  }
  /** Fades what one stroke has left, wherever it lies between the others' light, or with 0 everything. False when there was nothing. */
  function leave(stroke, seconds) {
    let from = -1, to = 0;
    for (let n = tail; n < head; n++) { const s = n % size; if (!out[s] && (!stroke || owner[s] === stroke)) { if (u32[s * WORDS + 10] === 0) { if (!stroke) { out[s] = 1; holes++; } continue; } if (from < 0) from = n; to = n + 1; out[s] = 1; holes++; } }
    if (from < 0) return false;
    let g = gone[0]; for (const q of gone) { if (!q.rate) { g = q; break; } if (q.k < g.k) g = q; }
    if (g.rate) { settle(g); to = Math.min(to, head); }
    g.from = from; g.to = to; g.k = 1; g.rate = 1 / seconds; g.stroke = stroke; return true;
  }

  return {
    size, rows, u32, lo, hi, gone,
    get tau() { return tau; }, get head() { return head; }, get tail() { return tail; }, get wrote() { return wrote; },
    /** 0 is the painting, 1 its images: how many pieces that window shows, the oldest number in it (a fraction, it glides), and over how many light fades in from there. */
    shows, edges, margin: (k) => Math.max(48, shows[k] * 0.16), get liveBase() { return liveBase(1 - liveSide); }, get liveShown() { return liveShown; }, get lost() { return lost; },
    ticks: () => Math.floor(tau * TICKS) >>> 0,
    add(ax, ay, az, bx, by, bz, width, hue, alpha, core, seed, spark, stroke = 0) {
      if (!Number.isFinite(ax + ay + az + bx + by + bz + width)) return;   // a tracking glitch must not poison the ring
      if (head - tail >= size) drop(head - size + 1);     // a flood in one frame: only now light may vanish at once
      const s = head % size; born[s] = tau; owner[s] = stroke; out[s] = 0; put(head, false, ax, ay, az, bx, by, bz, width, hue, alpha, core, seed, spark, stroke); head++; wrote++;
    },
    addLive(ax, ay, az, bx, by, bz, width, hue, alpha, core, seed, spark) {
      if (!Number.isFinite(ax + ay + az + bx + by + bz + width)) return;
      if (liveCount >= LIVE) { lost++; return; }
      put(liveRun + liveCount, true, ax, ay, az, bx, by, bz, width, hue, alpha, core, seed, spark, 0); liveCount++;
    },
    /** `lives`: how much of a trail life went by. `dt` seconds only move what is not light: budgets and undo. */
    step(lives, dt) {
      tau += lives;
      let old = tail; while (old < head && tau - born[old % size] >= GONE) old++; drop(old);
      for (const g of gone) if (g.rate && (g.k -= dt * g.rate) <= 0) settle(g);
      const k = 1 - Math.exp(-dt * 7); brink = Math.max(brink + (head - capacity - brink) * k, head - size);
      for (let i = 0; i < 2; i++) edges[i] = Math.max(edges[i] + (head - shows[i] - edges[i]) * k, head - size);
      if (brink > tail) drop(Math.min(head, Math.floor(brink)));   // a window is never wider than the ring, so what goes here has faded
      liveShown = liveCount; liveCount = 0; liveSide = 1 - liveSide; liveEpoch++; liveRun = liveEpoch * LIVE;
    },
    undo: (stroke) => stroke > 0 && leave(stroke, 0.22),
    clear() { leave(0, 0.35); },
    /** How many of the newest pieces the painting shows, and each of its images. */
    show(painting, images) { shows[0] = Math.max(64, Math.min(capacity, Math.floor(painting))); shows[1] = Math.max(64, Math.min(shows[0], Math.floor(images))); },
    /** Pieces whose light has not gone yet. */
    alive: () => head - tail - holes
  };
}

/**
 * makeFilm(...) draws the ring. Order in a frame: pens → step → setPaint / setCopies → render.
 * `object` may hang anywhere in the scene: its meshes get their world matrices from setCopies and setPaint alone.
 */
export function makeFilm({ THREE, P, capacity = 8192, random = Math.random }) {
  const ring = makeRing({ capacity, half: THREE.DataUtils.toHalfFloat }), quads = ring.size + LIVE;
  const looks = makeLooks({ THREE, random });
  const data = new THREE.DataTexture(ring.u32, PER_ROW * 4, ring.rows, THREE.RGBAIntegerFormat, THREE.UnsignedIntType);
  data.internalFormat = 'RGBA32UI'; data.unpackAlignment = 4; data.needsUpdate = true;

  const index = quads * 4 > 65535 ? new Uint32Array(quads * 6) : new Uint16Array(quads * 6);
  for (let i = 0, k = 0, v = 0; i < quads; i++, v += 4) { index[k++] = v; index[k++] = v + 1; index[k++] = v + 2; index[k++] = v + 2; index[k++] = v + 1; index[k++] = v + 3; }
  const geometry = new THREE.BufferGeometry(); geometry.setIndex(new THREE.BufferAttribute(index, 1)); geometry.setDrawRange(0, 0);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);

  const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const OPEN = v4(4); for (const p of OPEN) p.set(0, 0, 0, 1e3);
  const U = {
    uLight: { value: data }, uRing: { value: new THREE.Vector4() }, uTau: { value: 0 }, uEdge: { value: new THREE.Vector2() }, uGone: { value: v4(4) }, uShape: { value: new THREE.Vector4() },
    uUp: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 }, uPixel: { value: 0.001 }, uCell: { value: 0.0145 }, uShimmer: { value: 0 }, uThermal: { value: 0 }, uLevel: { value: 1 },
    uPen: { value: new THREE.Vector4(1, 0, 1, 0) }, uCopy: { value: new THREE.Vector4(1, 1, 1, 1) }, uClip: { value: OPEN }, uVeil: { value: 0 }, uBeat: { value: 0 },
    uNoise: { value: looks.noise }, uThin: { value: looks.thin }, uThrough: { value: looks.through }, uBack: { value: looks.back }, uAtlas: { value: looks.atlas }
  };

  // one material per medium; the ones not in use are compiled in the background, so that changing the medium never stalls a headset
  const materials = {}, ready = new Set(), shelf = new THREE.Mesh(geometry), lens = new THREE.Camera(); let renderer = null, baking = null, rest = 0;
  function material(name) {
    if (materials[name]) return materials[name];
    return (materials[name] = new THREE.RawShaderMaterial({
      name: 'spectral ' + name, glslVersion: THREE.GLSL3, defines: { MEDIUM: MEDIA[name] }, uniforms: U, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthTest: true, depthWrite: name === 'membrane', side: THREE.DoubleSide, toneMapped: false,
      // colours are premultiplied. Light covers nothing (alpha 0, or a touch over a real room); ink and satin cover what is behind them
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor
    }));
  }
  const unready = (name) => !ready.has(name);
  function bake(name) {
    baking = name; shelf.material = material(name);
    renderer.compileAsync(shelf, lens).then(() => { ready.add(name); baking = null; }, () => { ready.add(name); baking = null; });
  }

  const object = new THREE.Group(); object.name = 'film'; object.renderOrder = 10;
  const paint = new THREE.Matrix4(), turn = new THREE.Matrix4(), sheets = [];
  let worn = P.medium in MEDIA ? P.medium : 'light', passthrough = false, copyBudget = 64, given = 1, time = 0, phase = 0, life = P.trail, drawn = 0, pieces = 0, split = 0, share = 1;
  function sheet(i) {
    const mesh = new THREE.Mesh(geometry, material(worn)); mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false; mesh.renderOrder = 64 - i; mesh.visible = i === 0;
    const s = { mesh, copy: new THREE.Matrix4(), dim: 1, tint: [1, 1, 1], planes: null, here: i === 0 ? 1 : 0 };
    mesh.onBeforeRender = (r, scene, camera) => {
      renderer = r; ready.add(worn);
      const target = r.getRenderTarget(), high = camera.viewport ? camera.viewport.w : target ? target.height : r.domElement.height;
      U.uPixel.value = 2 / (camera.projectionMatrix.elements[5] * Math.max(1, high));
      const dim = s.dim * s.here * share; U.uCopy.value.set(s.tint[0], s.tint[1], s.tint[2], dim);
      // an image may show less of the painting than the painting itself: its window opens later
      const w = i ? 1 : 0, edge = ring.edges[w] - ring.tail, from = Math.min(pieces, Math.max(0, Math.floor(edge)));
      U.uEdge.value.set(edge, 1 / ring.margin(w)); geometry.drawRange.start = from * 6; geometry.drawRange.count = (pieces - from + ring.liveShown) * 6; drawn += pieces - from + ring.liveShown;
      if (s.planes) for (let k = 0; k < 4; k++) if (k < s.planes.length) clip[k].copy(s.planes[k]); else clip[k].copy(OPEN[k]);
      U.uClip.value = s.planes ? clip : OPEN;
      mesh.material.uniformsNeedUpdate = true;    // the copies share one material: without this only the first would get its own dim
    };
    object.add(mesh); return s;
  }
  const clip = v4(4);
  sheets.push(sheet(0));

  function hang() {
    for (let i = 0; i < sheets.length; i++) if (i < given || sheets[i].here > 0) sheets[i].mesh.matrixWorld.multiplyMatrices(sheets[i].copy, paint);
    turn.copy(paint).invert(); U.uUp.value.set(turn.elements[4], turn.elements[5], turn.elements[6]).normalize();
  }

  // where the painting is, so that whole mirror images behind the player's back cost nothing. Grown by every piece, and measured anew
  // a bit per frame so that it shrinks again when old light is gone
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], next = box.slice(), f32 = new Float32Array(ring.u32.buffer); let sweep = 0;
  function grow(b, x, y, z, w) { if (x - w < b[0]) b[0] = x - w; if (y - w < b[1]) b[1] = y - w; if (z - w < b[2]) b[2] = z - w; if (x + w > b[3]) b[3] = x + w; if (y + w > b[4]) b[4] = y + w; if (z + w > b[5]) b[5] = z + w; }
  // how low the painting hangs in the room, for the lake: from the middle and the scatter of its lines. The lowest piece of all would be a spark that fell
  const heights = [0, 0, 0]; let low = 1.2;
  const weigh = (x, y, z) => { const e = paint.elements, h = e[1] * x + e[5] * y + e[9] * z + e[13]; heights[0]++; heights[1] += h; heights[2] += h * h; };
  const spread = (ax, ay, az, bx, by, bz, w) => { if (Number.isFinite(ax + ay + az + bx + by + bz + w)) { grow(box, ax, ay, az, w); grow(box, bx, by, bz, w); grow(next, ax, ay, az, w); grow(next, bx, by, bz, w); } };
  function measure() {
    if (sweep < ring.tail) sweep = ring.tail;
    for (const stop = Math.min(ring.head, sweep + 512); sweep < stop; sweep++) { const w = (sweep % ring.size) * WORDS; if (ring.u32[w + 10] === 0) continue; if (!(ring.u32[w + 11] & BIT.spark)) weigh(f32[w + 4], f32[w + 5], f32[w + 6]); grow(next, f32[w], f32[w + 1], f32[w + 2], 0.05); grow(next, f32[w + 4], f32[w + 5], f32[w + 6], 0.05); }
    if (sweep >= ring.head) { for (let k = 0; k < 6; k++) { box[k] = next[k]; next[k] = k < 3 ? Infinity : -Infinity; } sweep = ring.tail;
      const [n, sum, squares] = heights; if (n) { const mean = sum / n; low = mean - 1.75 * Math.sqrt(Math.max(0, squares / n - mean * mean)); } heights[0] = heights[1] = heights[2] = 0; }
    const s = geometry.boundingSphere;
    if (box[0] > box[3]) { s.center.set(0, 0, 0); s.radius = 0.1; return; }
    s.center.set((box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2);
    s.radius = Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / 2 + 0.7;    // smoke and shards wander off
  }

  // three uploads the ranges at the next render and empties the list. If nothing was rendered in between, they are sent again with the new ones
  const sentLo = new Int32Array(ring.rows).fill(PER_ROW), sentHi = new Int32Array(ring.rows).fill(-1), spans = Array.from({ length: ring.rows }, () => ({ start: 0, count: 0 })); let first = true;
  function upload() {
    const seen = data.updateRanges.length === 0; let any = false;
    data.updateRanges.length = 0;
    for (let r = 0; r < ring.rows; r++) {
      if (seen) { sentLo[r] = PER_ROW; sentHi[r] = -1; }
      if (ring.lo[r] < sentLo[r]) sentLo[r] = ring.lo[r]; if (ring.hi[r] > sentHi[r]) sentHi[r] = ring.hi[r];
      ring.lo[r] = PER_ROW; ring.hi[r] = -1;
      if (sentHi[r] < 0) continue;
      const s = spans[r]; s.start = (r * PER_ROW + sentLo[r]) * WORDS; s.count = (sentHi[r] - sentLo[r] + 1) * WORDS; data.updateRanges.push(s); any = true;
    }
    if (any || first) data.needsUpdate = true;
    first = false;
  }

  /** Everything the look depends on. Knobs glide, so that light in the air changes with them instead of jumping. */
  function dress(dt) {
    const want = P.medium in MEDIA ? P.medium : 'light', k = first ? 1 : 1 - Math.exp(-dt * 9), glide = (a, b) => a + (b - a) * k;
    if (want !== worn && (!renderer || ready.has(want))) { worn = want; for (const s of sheets) s.mesh.material = material(worn); }
    if (renderer && !baking && ready.size < NAMES.length && ((rest -= dt) < 0 || !ready.has(want))) { bake(ready.has(want) ? NAMES.find(unready) : want); rest = 0.5; }
    const S = U.uShape.value, i = SHAPES.indexOf(P.trailShape);
    S.set(glide(S.x, i === 0 ? 1 : 0), glide(S.y, i === 1 ? 1 : 0), glide(S.z, i === 2 ? 1 : 0), glide(S.w, i === 3 ? 1 : 0));
    const pen = U.uPen.value, glow = glide(pen.w / HALO, P.glow), prism = split = glide(split, P.dispersion);
    const halo = 1 + 2.5 * glow, wide = glow > 0.02 ? halo : 0.74; let off = 0.7 * prism, reach = Math.max(wide, prism > 0.02 ? off + 0.46 : 0.74);
    if (worn === 'ink') reach = 0.74; else if (worn === 'film') { off = 0.34 + 0.3 * prism; reach = 1.05 * off + 0.78; }
    else if (worn === 'foil') reach = 0.64 + 0.7 * glow; else if (worn === 'membrane') reach = 0.58; else if (worn === 'smoke') reach = 2.4;
    pen.set(reach, off, halo, HALO * glow);
    U.uThermal.value = P.colorLaw === 'thermal' ? 1 : 0; U.uShimmer.value = 0.22 * P.twinkle;
    // the hologram's bad contact: two short dips in five seconds, as in the flat toy
    const f = (time % 5) / 5; U.uLevel.value = !P.flicker ? 1 : f > 0.37 && f < 0.38 ? 0.86 : f > 0.71 && f < 0.72 ? 0.93 : 1;
    U.uVeil.value = glide(U.uVeil.value, passthrough ? 0.6 : P.place === 'paper' ? 0.85 : 0.4);
    U.uTime.value = time; U.uBeat.value = time * 1.3 % 1;
  }

  const stats = { alive: 0, kept: 0, segments: capacity, drawn: 0, copies: 1, wrote: 0, live: 0, lost: 0, medium: worn };
  return {
    object, stats,
    get tau() { return ring.tau; },
    /** Seconds light lives at this moment, breath and stretch included. */
    get life() { return life; },
    /** Metres over the floor where the painting begins, the odd spark left aside. */
    get low() { return low; },
    /** `stroke`: the number of the stroke this belongs to, for undo(). 0 = nobody's. */
    pen(ax, ay, az, bx, by, bz, width, hue, alpha, core = 0, seed = 0, stroke = 0) { spread(ax, ay, az, bx, by, bz, width); ring.add(ax, ay, az, bx, by, bz, width, hue, alpha, core, seed, false, stroke); },
    /** size = radius of the glow */
    spark(x, y, z, size, hue, alpha, stroke = 0) { spread(x, y, z, x, y, z, size); ring.add(x, y, z, x, y, z, size, hue, alpha, 0, random(), true, stroke); },
    live(ax, ay, az, bx, by, bz, width, hue, alpha, core = 0, seed = 0) { spread(ax, ay, az, bx, by, bz, width); if (Number.isFinite(bx + by + bz)) weigh(bx, by, bz); ring.addLive(ax, ay, az, bx, by, bz, width, hue, alpha, core, seed, false); },
    liveSpark(x, y, z, size, hue, alpha) { spread(x, y, z, x, y, z, size); ring.addLive(x, y, z, x, y, z, size, hue, alpha, 0, 0.5, true); },

    step(dt, { stretch = 1 } = {}) {
      dt = dt > 0 ? Math.min(dt, 60) : 0; time += dt; phase = (phase + dt * P.trailBreathRate) % 1; life = trailLife(P, phase, stretch);
      ring.step(life === Infinity ? 0 : dt / life, dt); dress(dt); upload(); measure();
      const count = pieces = ring.head - ring.tail;
      U.uRing.value.set(ring.tail % ring.size, count, ring.size, ring.liveBase); U.uTau.value = ring.ticks();
      for (let i = 0; i < 4; i++) { const g = ring.gone[i]; U.uGone.value[i].set(g.from - ring.tail, g.to - ring.tail, g.rate ? g.k * g.k : 1, g.stroke ? 1 + (g.stroke - 1) % 4095 : 0); }
      geometry.setDrawRange(0, (count + ring.liveShown) * 6);
      let shown = 0;
      for (let i = 0; i < sheets.length; i++) {
        const s = sheets[i], to = i < given && i < copyBudget ? 1 : 0;
        s.here += (to - s.here) * (1 - Math.exp(-dt * 11)); if (Math.abs(to - s.here) < 0.004) s.here = to;
        s.mesh.visible = s.here * s.dim > 0.003 && count + ring.liveShown > 0; if (s.mesh.visible) shown++;
      }
      stats.kept = ring.alive(); stats.segments = ring.shows[0]; stats.alive = Math.min(stats.kept, stats.segments); stats.copies = shown; stats.drawn = drawn; stats.wrote = ring.wrote; stats.live = ring.liveShown; stats.lost = ring.lost; stats.medium = worn; drawn = 0;
    },

    /** `gain`: images that overlap share the light, so that a mandala keeps its colours instead of burning white. */
    setCopies(copies, gain = 1) {
      share = gain;
      given = Math.max(1, copies.length);
      for (let i = 0; i < copies.length && i < 64; i++) {
        const s = sheets[i] || (sheets[i] = sheet(i)), c = copies[i]; s.copy.copy(c.matrix); s.dim = c.dim; s.planes = c.clip ? c.clip.planes : null;
        s.tint[0] = c.tint ? c.tint[0] : 1; s.tint[1] = c.tint ? c.tint[1] : 1; s.tint[2] = c.tint ? c.tint[2] : 1;
      }
      hang();
    },
    setPaint(matrixWorld) { paint.copy(matrixWorld); hang(); },
    setPassthrough(on) { passthrough = !!on; },
    /** Pieces to draw of the painting, pieces of each image, and images. It is only about drawing: no light is lost by a smaller one. */
    setBudget({ segments, images = segments, copies } = {}) { if (segments > 0) ring.show(segments, images); if (copies > 0) copyBudget = Math.max(1, Math.floor(copies)); },
    undo: ring.undo, clear: ring.clear,
    dispose() { object.removeFromParent(); geometry.dispose(); data.dispose(); looks.dispose(); for (const m of Object.values(materials)) m.dispose(); }
  };
}
