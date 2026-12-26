// 🌀 Two small textures that every place is woven from. Made here instead of downloaded, tile without a seam,
// and half float on purpose: 8 bits stretched over a whole sky turn into stairs.

const N = 256;

/** Gradient noise on a lattice that closes on itself after `cells`. */
function perlin(random, cells) {
  const gx = new Float32Array(cells * cells), gy = new Float32Array(cells * cells);
  for (let i = 0; i < gx.length; i++) { const a = random() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const x0 = xi % cells, x1 = (x0 + 1) % cells, y0 = (yi % cells) * cells, y1 = ((yi + 1) % cells) * cells;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = gx[x0 + y0] * fx + gy[x0 + y0] * fy, b = gx[x1 + y0] * (fx - 1) + gy[x1 + y0] * fy;
    const c = gx[x0 + y1] * fx + gy[x0 + y1] * (fy - 1), d = gx[x1 + y1] * (fx - 1) + gy[x1 + y1] * (fy - 1);
    return a + (b - a) * u + (c + (d - c) * u - a - (b - a) * u) * v;
  };
}

/** Adds octaves of noise into one channel and stretches the result to 0..1. `fold` bends each octave (ridges). */
function weave(out, channel, random, { cells, octaves, gain, fold }) {
  let lo = Infinity, hi = -Infinity, amp = 1;
  for (let o = 0; o < octaves; o++, cells *= 2, amp *= gain) {
    const noise = perlin(random, cells), k = cells / N;
    for (let y = 0, i = channel; y < N; y++) for (let x = 0; x < N; x++, i += 4) { const n = noise(x * k, y * k); out[i] += amp * (fold ? 1 - Math.abs(n) * 2.4 : n); }
  }
  for (let i = channel; i < out.length; i += 4) { if (out[i] < lo) lo = out[i]; if (out[i] > hi) hi = out[i]; }
  for (let i = channel; i < out.length; i += 4) out[i] = (out[i] - lo) / (hi - lo);
}

/** The slope of open water: a crowd of small waves from everywhere, each a whole number of times round the tile. */
function ripple(out, channel, random, { waves, from, to }) {
  const sx = new Float32Array(N), cx = new Float32Array(N), sy = new Float32Array(N), cy = new Float32Array(N);
  let sum = 0;
  for (let w = 0; w < waves; w++) {
    const k = from * Math.pow(to / from, w / (waves - 1)), a = random() * Math.PI * 2, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), phase = random() * Math.PI * 2;
    const size = Math.hypot(kx, ky) || 1, slope = Math.pow(size, -0.45);
    for (let i = 0; i < N; i++) { const u = i / N * Math.PI * 2; sx[i] = Math.sin(u * kx + phase); cx[i] = Math.cos(u * kx + phase); sy[i] = Math.sin(u * ky); cy[i] = Math.cos(u * ky); }
    for (let y = 0, i = channel; y < N; y++) for (let x = 0; x < N; x++, i += 4) { const c = (cx[x] * cy[y] - sx[x] * sy[y]) * slope; out[i] += c * kx / size; out[i + 1] += c * ky / size; }
    sum += slope * slope / 4;
  }
  const even = 1 / Math.sqrt(sum);
  for (let i = channel; i < out.length; i += 4) { out[i] *= even; out[i + 1] *= even; }
}

function texture(THREE, base) {
  const half = THREE.DataUtils.toHalfFloat, levels = [];
  for (let n = N, data = base; ; n >>= 1) {
    const h = new Uint16Array(data.length); for (let i = 0; i < h.length; i++) h[i] = half(data[i]);
    levels.push({ data: h, width: n, height: n });
    if (n === 1) break;
    const m = n >> 1, next = new Float32Array(m * m * 4);
    for (let y = 0, o = 0; y < m; y++) for (let x = 0; x < m; x++) for (let c = 0; c < 4; c++, o++) {
      const i = ((y * 2) * n + x * 2) * 4 + c; next[o] = (data[i] + data[i + 4] + data[i + n * 4] + data[i + n * 4 + 4]) / 4;
    }
    data = next;
  }
  const t = new THREE.DataTexture(levels[0].data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mipmaps = levels; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  return t;
}

/** noise: r, g = two clouds, b = ridges, a = grain. water: rg, ba = slopes of long and of short waves. */
export function makeNoise(THREE, random) {
  const noise = new Float32Array(N * N * 4), water = new Float32Array(N * N * 4);
  weave(noise, 0, random, { cells: 4, octaves: 6, gain: 0.52 });
  weave(noise, 1, random, { cells: 4, octaves: 5, gain: 0.5 });
  weave(noise, 2, random, { cells: 5, octaves: 5, gain: 0.5, fold: true });
  weave(noise, 3, random, { cells: 40, octaves: 2, gain: 0.7 });
  ripple(water, 0, random, { waves: 34, from: 2, to: 14 });
  ripple(water, 2, random, { waves: 34, from: 6, to: 42 });
  return { noise: texture(THREE, noise), water: texture(THREE, water) };
}
