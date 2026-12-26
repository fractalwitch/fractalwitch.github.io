// 🔥 Eight ways to light a room. A rig is only colours, directions and levels; what they fall on is the place's business.
// Angles in degrees: `at` is where the light stands, 0 = ahead, 90 = to the right, then its height above the horizon.
//   zenith/horizon/ground  the air above, at eye level, and what the floor gives back
//   key, rim   [colour, strength, turn, height]   fill [colour, strength]
//   a, b       the two colours that things glow in by themselves (wall lines, caps, curtains, rings)
//   glow       how strongly they do     stars 0..1     uv 0..1  things drink the light and give it back in neon
//   orb        [radius in degrees, disc, halo, face]  the moon or the sun, standing where the key light comes from
//   beams      moving stage lights    shafts  still rays of the key light, where a place has a roof to let them through
//   drift      turns of the colour wheel per second     spread  how far the wheel also turns with the direction you look

export const RIGS = {
  midnight: { zenith: ['#0a0322', 0.8], horizon: ['#4a1a72', 0.55], ground: ['#1c0c2e', 0.6], key: ['#a08cff', 0.6, 24, 21], rim: ['#f000a8', 0.5, -128, 14], fill: ['#3b2166', 0.55],
    a: '#d9a5ff', b: '#f000a8', glow: 0.75, stars: 1, uv: 0, orb: [2.1, 0.75, 0.4, 1], beams: 0, shafts: 0.1, drift: 0, spread: 0 },
  neon: { zenith: ['#12042e', 1], horizon: ['#d1127f', 0.42], ground: ['#240a3c', 0.8], key: ['#25d9ff', 1, -38, 24], rim: ['#ff2d9b', 1.3, 118, 16], fill: ['#5a0fb0', 0.7],
    a: '#25d9ff', b: '#ff2fa8', glow: 1.5, stars: 0.35, uv: 0, orb: [3.2, 0.6, 0.55, 0.4], beams: 0, shafts: 0.15, drift: 0, spread: 0 },
  golden: { zenith: ['#46306e', 0.75], horizon: ['#ff9a4a', 0.85], ground: ['#5a2c1c', 0.8], key: ['#ffb45a', 2.1, 20, 9], rim: ['#ff5f7a', 0.8, -150, 20], fill: ['#8a4a6a', 0.7],
    a: '#ffcb37', b: '#ff6a5a', glow: 0.7, stars: 0.12, uv: 0, orb: [2.8, 2.6, 1.1, 0], beams: 0, shafts: 0.75, drift: 0, spread: 0 },
  blacklight: { zenith: ['#04001c', 1], horizon: ['#2a08c8', 0.42], ground: ['#0c0440', 0.7], key: ['#5a22ff', 1.1, 0, 62], rim: ['#7a00ff', 1, 180, 30], fill: ['#2404a0', 0.7],
    a: '#e8ff65', b: '#00f0c8', glow: 1.45, stars: 0.5, uv: 1, orb: [2.4, 0.35, 0.5, 0.6], beams: 0, shafts: 0.15, drift: 0, spread: 0 },
  stage: { zenith: ['#050308', 0.6], horizon: ['#1d1226', 0.45], ground: ['#120d18', 0.7], key: ['#ffe6d2', 0.5, 12, 70], rim: ['#7f9dff', 0.7, -160, 25], fill: ['#2a1c38', 0.4],
    a: '#ff4bbf', b: '#25d9ff', glow: 0.5, stars: 0.12, uv: 0, orb: [1.8, 0.25, 0.15, 1], beams: 1, shafts: 0, drift: 0, spread: 0 },
  moon: { zenith: ['#0a1a3a', 0.6], horizon: ['#5f86ae', 0.42], ground: ['#142236', 0.7], key: ['#cfe2ff', 1.25, 16, 25], rim: ['#7fb4e8', 0.6, -140, 18], fill: ['#3a5674', 0.55],
    a: '#bcd8ff', b: '#6fa8d8', glow: 0.5, stars: 0.75, uv: 0, orb: [3, 1.7, 0.7, 1], beams: 0, shafts: 0.35, drift: 0, spread: 0 },
  spectrum: { zenith: ['#2a0a5a', 0.7], horizon: ['#e03a78', 0.5], ground: ['#2c1040', 0.8], key: ['#ffd24a', 1.1, 32, 30], rim: ['#2af0d0', 1.1, -120, 20], fill: ['#5a2a90', 0.7],
    a: '#3affc0', b: '#ff5a3a', glow: 1.15, stars: 0.4, uv: 0, orb: [2.6, 0.9, 0.6, 0.3], beams: 0, shafts: 0.25, drift: 1 / 70, spread: 1 },
  day: { zenith: ['#3f7fd0', 0.75], horizon: ['#cfe4f4', 0.72], ground: ['#8fa09a', 0.7], key: ['#fff1d6', 2.4, -34, 42], rim: ['#bfe0ff', 0.8, 150, 30], fill: ['#9cc4ee', 0.9],
    a: '#ff9ed0', b: '#4ec6f0', glow: 0.4, stars: 0, uv: 0, orb: [2.2, 5, 1.2, 0], beams: 0, shafts: 0.55, drift: 0, spread: 0 }
};

const COLOURS = ['zenith', 'horizon', 'ground', 'key', 'rim', 'fill', 'a', 'b'], LEVELS = ['glow', 'stars', 'uv', 'beams', 'shafts', 'drift', 'spread'];
const bearing = (v, [, , turn, height]) => { const t = turn * Math.PI / 180, h = height * Math.PI / 180; return v.set(Math.sin(t) * Math.cos(h), Math.sin(h), -Math.cos(t) * Math.cos(h)); };

/** A rig in numbers that can be mixed. `over` lets a place bend a rig a little (where its moon hangs, how bright its air is). */
export function readRig(THREE, name, over) {
  const r = { ...(RIGS[name] || RIGS.midnight), ...(over?.all || {}), ...(over?.[name] || {}) }, out = blankRig(THREE);
  for (const k of COLOURS) { const c = r[k]; Array.isArray(c) ? out[k].set(c[0]).multiplyScalar(c[1]) : out[k].set(c); }
  for (const k of LEVELS) out[k] = r[k];
  bearing(out.keyDir, r.key); bearing(out.rimDir, r.rim);
  out.orb.set(r.orb[0] * Math.PI / 180, r.orb[1], r.orb[2], r.orb[3]);
  return out;
}

export function blankRig(THREE) {
  const r = { keyDir: new THREE.Vector3(0, 1, 0), rimDir: new THREE.Vector3(0, 1, 0), orb: new THREE.Vector4() };
  for (const k of COLOURS) r[k] = new THREE.Color(0, 0, 0);
  for (const k of LEVELS) r[k] = 0;
  return r;
}

export function mixRig(out, from, to, k) {
  for (const c of COLOURS) out[c].lerpColors(from[c], to[c], k);
  for (const l of LEVELS) out[l] = from[l] + (to[l] - from[l]) * k;
  out.keyDir.lerpVectors(from.keyDir, to.keyDir, k).normalize(); out.rimDir.lerpVectors(from.rimDir, to.rimDir, k).normalize(); out.orb.lerpVectors(from.orb, to.orb, k);
  return out;
}

export const copyRig = (out, r) => mixRig(out, r, r, 0);
