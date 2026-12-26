// 🌀 Mirrors that are not pictures. An image here is the whole painting once more, standing where a real mirror would
// put it, so it is right for both eyes and from every side. This file says where the copies stand, how much light each
// has left, and draws the mirrors themselves: glowing wall lines, and one mirror to carry in the hand.
//
//   makeMirrors({ THREE, P }) -> { copies(budget, t, head), update(dt, t, head, low), frames, hand, middle, dispose() }     low: how high over the floor the painting begins
//
// `frames` belongs at the root of the scene. A clip plane keeps the points with dot(xyz, p) + w >= 0, in world space.

const TAU = Math.PI * 2, MAX_COPIES = 64, MAX_LINES = 400;
const LOST = 0.02;                   // light below this is not worth a copy
const SPIN = 0.22;                   // rad/s at full `mirrorSpin`: slow enough for a stomach in a headset
const SILVER = [0.955, 0.935, 1];    // what one bounce does to the colour: old glass, a little violet
export const CORRIDOR = Object.freeze({ half: 1.4, vault: 2.5, near: 1.3, width: 3.1, height: 2.6, axis: 1.35, twist: 0.035 }); // its two mirrors stand `half` before and behind the middle of the cell, in the Mirror Vault where its own walls have them. near: that middle lies this much nearer to the player than the axis
export const HALL = Object.freeze({ x: 1.18, z: 1.18, height: 2.9, near: 0.6 });   // tight enough for the images beside one to stand in the picture
// The lake. A true reflection of what hangs at arm's length lies at one's feet, 70 degrees under the eyes, where nobody looks. So there is a second one far
// out: the painting six times as big and six times as far, which looks the same size from where one stands, upside down with its foot on the water.
export const FAR = Object.freeze({ big: 6, squash: 0.6 });

/** Writes the reflection in the plane through (px,py,pz) with the unit normal (nx,ny,nz) into a Matrix4. */
export function reflect(m, nx, ny, nz, px = 0, py = 0, pz = 0) {
  const d = 2 * (nx * px + ny * py + nz * pz);
  return m.set(1 - 2 * nx * nx, -2 * nx * ny, -2 * nx * nz, d * nx, -2 * nx * ny, 1 - 2 * ny * ny, -2 * ny * nz, d * ny, -2 * nx * nz, -2 * ny * nz, 1 - 2 * nz * nz, d * nz, 0, 0, 0, 1);
}

/** Turns about the vertical line through (cx, cz) by `a`; `flipped` mirrors in the upright plane at angle a/2 instead (angles from +z towards +x). */
export function whirl(m, a, flipped, cx = 0, cz = 0) {
  const c = Math.cos(a), s = Math.sin(a), k = flipped ? -1 : 1;
  return m.set(k * c, 0, s, cx - k * c * cx - s * cz, 0, 1, 0, 0, -k * s, 0, c, cz + k * s * cx - c * cz, 0, 0, 0, 1);
}

/** The same about the line along z through (cx, cy), as one looks at it: turns by `a` against the clock, or mirrors in the plane at angle a/2 (angles from +x towards +y). */
export function wheel(m, a, flipped, cx = 0, cy = 0) {
  const c = Math.cos(a), s = Math.sin(a), k = flipped ? -1 : 1;
  return m.set(c, -k * s, 0, cx - c * cx + k * s * cy, s, k * c, 0, cy - s * cx - k * c * cy, 0, 0, 1, 0, 0, 0, 0, 1);
}

// The hall's images in the order they are worth having: by bounces, walls before floor and ceiling, and always all the
// sign twins of a cell together, so that no cut ever leaves the hall lopsided, however far it has turned. `ends` are the allowed cuts.
const hallCells = (() => {
  const orbits = [], cells = [], ends = [];
  for (let x = 0; x < 6; x++) for (let y = 0; y < 6; y++) for (let z = 0; z < 6; z++) if (x + y + z < 6) orbits.push([x, y, z, (x + y + z) * 100 + y * 10 + x * x + z * z]);
  for (const [x, y, z] of orbits.sort((a, b) => a[3] - b[3])) {
    for (const i of x ? [-x, x] : [0]) for (const j of y ? [-y, y] : [0]) for (const k of z ? [-z, z] : [0]) cells.push(i, j, k);
    if (cells.length / 3 > MAX_COPIES) break;
    ends.push(cells.length / 3);
  }
  return { cells: Int8Array.from(cells), ends };
})();
const hallBounces = (i) => Math.abs(hallCells.cells[i * 3]) + Math.abs(hallCells.cells[i * 3 + 1]) + Math.abs(hallCells.cells[i * 3 + 2]);

// The wall lines take the flat vault's palettes, by the light that is on: [line, pulse]
const LINES = { midnight: ['#8a5bff', '#e2a6ff'], neon: ['#ff3fb4', '#a6ff3a'], golden: ['#ffb43d', '#ffe39a'], blacklight: ['#7200c9', '#25d9ff'], stage: ['#1fd69c', '#9dffd6'], moon: ['#3d8bff', '#79c6ff'],
  spectrum: ['#8a5bff', '#e8ff65'], day: ['#b48cff', '#fff3d0'] };
const GLASS = { dark: ['#0b0512', '#2a0c3c'], pale: ['#a99bbb', '#efe8f6'] };           // what the hand mirror's glass holds when it holds no light: [below, above]

// ---- the hand mirror's body ----
// A film copy can be cut by four planes: one is the glass, so three sides are left. That is why this mirror is a
// triangle with soft sides and corners: what three planes can cut, in one copy. What the opening leaves of the
// triangle lies under the rim, which is why the rim runs out into three points.
const CUT = 0.129;                                   // from the middle of the glass to each side of the cut, 4 mm under the rim
const SIDES = [[0, 1], [-Math.sqrt(3) / 2, -0.5], [Math.sqrt(3) / 2, -0.5]]; // outward: one side up, one point down
const OPENING = [0.107, 0.040, 0.018], POINTS = [0.142, 0.020, 0.008];       // [inner radius, corner radius, swell of the sides] of the opening and of the rim's outer edge
const TIP = 2 * POINTS[0] - POINTS[1], HANDLE = 0.004 - TIP;                 // the rim's points; where the handle leaves the lower one
const STEPS = 9, RING = 6 * STEPS;
const wider = ([inner, corner, swell], d) => [inner + d, corner + d, swell];   // the same outline, d metres further out all the way round

/** One ring of points: a triangle with rounded corners whose sides swell a little, without a kink where the two meet. */
function outline([inner, corner, swell], z, out) {
  const reach = 2 * (inner - corner), flat = Math.sqrt(3) * (inner - corner); let lean = 0, half = flat, rise = swell;
  for (let i = 0; i < 12; i++) { half = flat + corner * Math.sin(lean); rise = swell + corner * (1 - Math.cos(lean)); lean = Math.atan(2 * rise / Math.max(1e-6, half)); }
  const open = TAU / 6 - lean;
  for (let k = 0; k < 3; k++) {
    const at = Math.PI / 6 + k * TAU / 3, on = at + TAU / 6, nx = Math.cos(on), ny = Math.sin(on);
    for (let i = 0; i < STEPS; i++) { const a = at + (2 * i / STEPS - 1) * open; out.push(Math.cos(at) * reach + Math.cos(a) * corner, Math.sin(at) * reach + Math.sin(a) * corner, z); }
    for (let i = 0; i < STEPS; i++) { const u = 1 - 2 * i / STEPS, far = inner + swell - rise * u * u; out.push(nx * far + ny * u * half, ny * far - nx * u * half, z); }
  }
  return out;
}
function loft(THREE, profile) { // [outline, z] from ring to ring; a hard edge is a new loft
  const p = [], index = [];
  for (const [shape, z] of profile) outline(shape, z, p);
  for (let r = 0; r + 1 < profile.length; r++) for (let i = 0; i < RING; i++) { const a = r * RING + i, b = r * RING + (i + 1) % RING; index.push(a, a + RING, b, b, a + RING, b + RING); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}

function mirrorBody(THREE) {
  const GOLD = '#F2C46A', VIOLET = '#6A2FC0', NIGHT = '#35105F', MAGENTA = '#F000A8', LIME = '#E8FF65', TOXIC = '#00F0C8';
  const parts = [], add = (g, color, gem, x = 0, y = 0, z = 0) => { parts.push([g.translate(x, y, z), new THREE.Color(color), gem]); };
  const lip = wider(OPENING, 0.0065), field = wider(POINTS, -0.0055), back = (k) => [field[0] - k, Math.max(0.006, field[1] - k * 0.12), field[2]], eye = [0.0002, 0.0001, 0];
  add(loft(THREE, [[OPENING, 0], [wider(OPENING, 0.0008), 0.0055], [wider(OPENING, 0.0026), 0.0085], [wider(OPENING, 0.0045), 0.0085], [lip, 0.0055]]), GOLD, false);
  add(loft(THREE, [[lip, 0.0055], [wider(lip, 0.002), 0.0048], [wider(field, -0.002), 0.0062], [field, 0.007]]), VIOLET, false);
  add(loft(THREE, [[field, 0.007], [wider(field, 0.0014), 0.0092], [wider(field, 0.0036), 0.0088], [POINTS, 0.004], [POINTS, -0.004], [wider(field, 0.002), -0.0085], [field, -0.0085]]), GOLD, false);
  add(loft(THREE, [[field, -0.0085], [back(0.004), -0.0085], [back(0.018), -0.0135], [back(0.03), -0.0145]]), VIOLET, false); // the back is closed and slightly domed
  add(loft(THREE, [[back(0.03), -0.0145], [back(0.0305), -0.0165], [back(0.0335), -0.0165], [back(0.034), -0.0148]]), GOLD, false);
  add(loft(THREE, [[back(0.034), -0.0148], [back(0.06), -0.017], [[0.05, 0.03, 0.004], -0.018], [eye, -0.019]]), NIGHT, false);
  const stem = [[0, -0.186], [0.006, -0.1845], [0.0115, -0.178], [0.0125, -0.171], [0.009, -0.163], [0.0075, -0.159], [0.0095, -0.153], [0.0125, -0.13], [0.0135, -0.105], [0.0118, -0.072], [0.0085, -0.041], [0.0082, -0.034], [0.0125, -0.03], [0.0125, -0.025], [0.0085, -0.021], [0.0095, 0], [0.0085, 0.008], [0.003, 0.014]];
  add(new THREE.LatheGeometry(stem.map(([x, y]) => new THREE.Vector2(x, y)), 18), GOLD, false, 0, HANDLE, 0);
  add(new THREE.OctahedronGeometry(0.0095, 1), LIME, true, 0, HANDLE - 0.193, 0);
  for (let k = 0; k < 3; k++) { // three stones in every point
    const a = Math.PI / 6 + k * TAU / 3, set = (g, color, gem, d, z) => add(g, color, gem, Math.cos(a) * d, Math.sin(a) * d, z);
    set(new THREE.CylinderGeometry(0.0145, 0.0168, 0.005, 20).rotateX(Math.PI / 2), GOLD, false, 0.211, 0.0085);
    set(new THREE.OctahedronGeometry(0.0124, 1).scale(1, 1, 0.75), k === 2 ? TOXIC : MAGENTA, true, 0.211, 0.0115);
    set(new THREE.OctahedronGeometry(0.0048, 1), LIME, true, 0.1865, 0.007); set(new THREE.OctahedronGeometry(0.0042, 1), LIME, true, 0.2355, 0.008);
  }
  // 🌙 the crest: a moon lying on its back with a star in its arms
  const moon = new THREE.Shape(), R = 0.043, r = 0.0365, up = 0.0165, u = (R * R - r * r + up * up) / (2 * up), wide = Math.atan2(u, Math.sqrt(R * R - u * u)), slim = Math.atan2(u - up, Math.sqrt(r * r - (u - up) * (u - up)));
  moon.absarc(0, 0, R, Math.PI - wide, TAU + wide, false); moon.absarc(0, up, r, slim, Math.PI - slim, true);
  const crest = POINTS[0] + POINTS[2] + R - 0.004;
  add(new THREE.ExtrudeGeometry(moon, { depth: 0.005, bevelThickness: 0.003, bevelSize: 0.0022, bevelSegments: 2, curveSegments: 22 }), GOLD, false, 0, crest, -0.0025);
  add(new THREE.OctahedronGeometry(0.0125, 0).scale(0.8, 1.25, 0.6), MAGENTA, true, 0, crest + 0.004, 0);
  add(new THREE.TorusGeometry(0.021, 0.0026, 6, 28), GOLD, false, 0, 0, -0.019);
  add(new THREE.OctahedronGeometry(0.017, 1).scale(1, 1, 0.6), LIME, true, 0, 0, -0.0185);

  const position = [], normal = [], color = [], heart = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const [g, tint, gem] of parts) {
    const flat = g.index ? g.toNonIndexed() : g; if (gem) flat.computeVertexNormals(); // stones have facets
    const at = flat.attributes.position, n = flat.attributes.normal;
    for (let i = 0; i < at.count; i += 3) {
      a.fromBufferAttribute(at, i); b.fromBufferAttribute(at, i + 1); c.fromBufferAttribute(at, i + 2);
      // Through the glass one looks past the back, so nothing back there may show its face to the front: it would stand before the image
      if (a.z < -0.001 && b.z < -0.001 && c.z < -0.001 && Math.max(Math.abs(a.x), Math.abs(a.y)) < 0.05 && (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0) continue;
      for (let k = 0; k < 9; k++) { position.push(at.array[i * 3 + k]); normal.push(n.array[i * 3 + k]); }
      for (let k = 0; k < 3; k++) { color.push(tint.r, tint.g, tint.b); heart.push(gem ? 1 : 0); }
    }
    flat.dispose(); g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setAttribute('gem', new THREE.Float32BufferAttribute(heart, 1));
  return g;
}
function mirrorGlass(THREE) { // flat, and every point knows how far the rim is
  const rings = [-0.002, 0.007, 0.009, 0.035], g = loft(THREE, [...rings.map((d) => [wider(OPENING, -d), 0]), [[0.0002, 0.0001, 0], 0]].reverse()), rim = [];
  for (const d of [0.1, ...rings.slice().reverse()]) for (let i = 0; i < RING; i++) rim.push(d);
  g.setAttribute('rim', new THREE.Float32BufferAttribute(rim, 1)); return g;
}

export function makeMirrors({ THREE, P }) {
  const frames = new THREE.Group(), walls = new THREE.Group(); frames.name = 'mirrors'; frames.add(walls);
  const middle = new THREE.Vector3(0, 1.5, -1.3); // what everything folds about: an arm's length past the painting. The kaleidoscope turns about the line towards the player through it, the others about the upright one
  const turned = new THREE.Matrix4(), back = new THREE.Matrix4(), m1 = new THREE.Matrix4();
  const eye = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion();

  const pool = Array.from({ length: MAX_COPIES }, () => ({ matrix: new THREE.Matrix4(), dim: 1, tint: [1, 1, 1], clip: null }));
  const out = [pool[0]], lit = new Float64Array(MAX_COPIES).fill(1);
  const live = { level: 0.5, angle: 0.5, ease: 0.5 }; live.level = live.ease = 1; live.angle = 0; // numbers in an object are written in place; in a closure's variables each write would be garbage
  const lake = { low: 1.2 };
  let shown = '', folds = 0, near = 0, half = CORRIDOR.half, fresh = true; // near: how far before the axis a cell of mirrors has its middle, about which it also turns

  // Turns of the mirrors after which everything looks the same: the way home is never longer than half of this
  const period = () => shown === 'kaleido' ? Math.PI / folds : shown === 'quad' || shown === 'hall' ? Math.PI / 2 : Math.PI;

  // One image: rank i in the list, how many bounces its light took, and what is left at the ragged end of a set that was cut
  function image(i, bounces, depth, fade) {
    const c = pool[i], want = Math.pow(depth, bounces) * fade;
    lit[i] = fresh ? want : lit[i] + (want - lit[i]) * live.ease;
    c.dim = lit[i] * live.level; c.clip = null;
    for (let k = 0; k < 3; k++) c.tint[k] = Math.pow(SILVER[k], bounces);
    return c.matrix;
  }
  const fading = (ring, last) => 1 - Math.pow(ring / (last + 1), 1.3); // no set of images just stops: its last ring is almost gone

  /** Where the painting stands: itself first, then its images, the nearest first. The same array and objects every time. */
  function copies(budget, t, head) {
    const room = Math.max(1, Math.min(MAX_COPIES, Math.floor(budget) || 1)), depth = Math.min(0.95, Math.max(0, P.mirrorDepth)), x = middle.x, z = middle.z;
    let n = 1;
    if (live.level > 0.004 && room > 1) {
      if (shown === 'floor') {
        reflect(image(1, 1, depth, 1), 0, 1, 0); pool[1].clip = under; n = 2;
        if (room > 2) { // about the point of the water under the player, so that it goes along and always lies right under the painting
          seen(head, eye); const { big, squash } = FAR, tall = big * squash;
          image(2, 0.5, depth, 1).set(big, 0, 0, eye.x * (1 - big), 0, -tall, 0, tall * lake.low, 0, 0, big, eye.z * (1 - big), 0, 0, 0, 1); pool[2].clip = under; n = 3;
        }
      }
      else if (shown === 'twin') { whirl(image(1, 1, depth, 1), 2 * live.angle, true, x, z); n = 2; }
      else if (shown === 'quad') {
        n = Math.min(4, room); const fade = n === 3 ? fading(1, 1) : 1;
        whirl(image(1, 1, depth, fade), 2 * live.angle, true, x, z);
        if (n > 2) whirl(image(2, 1, depth, fade), 2 * live.angle + Math.PI, true, x, z);
        if (n > 3) whirl(image(3, 2, depth, 1), Math.PI, false, x, z);
      } else if (shown === 'kaleido') {
        // A real kaleidoscope loses light with every one of up to twelve bounces and its far side is black. A mandala
        // must not be: half way round counts as two bounces, whatever the number of folds.
        const full = room >= 2 * folds, step = 2 / folds, pairs = room === 2 ? 0 : full ? folds - 1 : Math.min(folds - 1, (room - 1) >> 1);
        for (let k = 1; k <= pairs; k++) { const fade = full ? 1 : fading(k, pairs); wedge(image(n++, k * step, depth, fade), k); wedge(image(n++, k * step, depth, fade), -k); }
        if (full || room === 2) wedge(image(n++, 2, depth, 1), folds); // alone with the painting the opposite one is a symmetric set too
      } else if (shown === 'corridor') {
        const rings = Math.min(Math.floor(Math.log(LOST) / Math.log(Math.max(0.05, depth))), (room - 1) >> 1);
        n = room === 2 ? 2 : 1 + 2 * rings; box();
        for (let i = 1; i < n; i++) { const b = (i + 1) >> 1; corridorCell(image(i, b, depth, fading(b, Math.max(1, rings))), i & 1 ? -b : b); }
      } else if (shown === 'hall') {
        const { cells, ends } = hallCells;
        if (room === 2) n = 2; else for (let e = 0; e < ends.length && ends[e] <= room && Math.pow(depth, hallBounces(ends[e] - 1)) > LOST; e++) n = ends[e];
        const last = Math.max(1, hallBounces(n - 1)); box();
        for (let i = 1; i < n; i++) { const b = hallBounces(i); hallCell(image(i, b, depth, fading(b, last)), cells[i * 3], cells[i * 3 + 1], cells[i * 3 + 2]); }
      } else if (shown === 'hand') {
        seen(head, eye); v1.setFromMatrixColumn(pane.matrixWorld, 2).normalize(); v2.setFromMatrixPosition(pane.matrixWorld);
        // an eye may peep round the edge while the middle of the head is still just behind the glass
        if (v1.dot(eye) - v1.dot(v2) > -0.05) { reflect(image(1, 1, depth, 1), v1.x, v1.y, v1.z, v2.x, v2.y, v2.z); aim(eye); pool[1].clip = clip; n = 2; }
      }
    }
    for (let i = n; i < MAX_COPIES && lit[i] !== 0; i++) lit[i] = 0; // an image that comes back later comes back softly
    if (out.length !== n) { out.length = n; for (let i = 0; i < n; i++) out[i] = pool[i]; }
    fresh = false;
    return out;
  }

  // Sector k of a kaleidoscope with 2n of them, counted from the painter's own: even ones are turned, odd ones mirrored
  function wedge(m, k) { wheel(m, (k & 1 ? 2 * live.angle : 0) + k * Math.PI / folds, (k & 1) === 1, middle.x, middle.y); }
  /** The two frames of reference the box mirrors need: into the turned cell, and back out of it. */
  function box() { whirl(turned, live.angle); turned.setPosition(middle.x, 0, middle.z + near); back.copy(turned).invert(); }
  function corridorCell(m, i) { // cell i lies i lengths down +z, every other one the wrong way round, each turned a little further about the axis
    const a = i * CORRIDOR.twist, c = Math.cos(a), s = Math.sin(a), h = CORRIDOR.axis;
    m.set(c, -s, 0, s * h, s, c, 0, h - c * h, 0, 0, i & 1 ? -1 : 1, i * 2 * half, 0, 0, 0, 1);
    m.premultiply(turned).multiply(back);
  }
  function hallCell(m, i, j, k) {
    const H = HALL.height, fx = i & 1 ? -1 : 1, fy = j & 1 ? -1 : 1, fz = k & 1 ? -1 : 1;
    m.set(fx, 0, 0, i * 2 * HALL.x, 0, fy, 0, j * H + (fy < 0 ? H : 0), 0, 0, fz, k * 2 * HALL.z, 0, 0, 0, 1);
    m.premultiply(turned).multiply(back);
  }

  // ---- wall lines: one draw call, every line a ribbon that turns to each eye by itself ----
  const lineA = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LINES * 3), 3), lineB = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LINES * 3), 3);
  const lineL = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LINES * 4), 4), lineW = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LINES * 2), 2);
  const ribbons = new THREE.InstancedBufferGeometry();
  ribbons.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); ribbons.setIndex([0, 1, 2, 0, 2, 3]);
  ribbons.setAttribute('a', lineA); ribbons.setAttribute('b', lineB); ribbons.setAttribute('l', lineL); ribbons.setAttribute('w', lineW); ribbons.instanceCount = 0;
  const lineLook = { t: { value: 0 }, pixel: { value: 0.001 }, power: { value: 0 }, depth: { value: 0.7 }, ink: { value: 0 }, tone: { value: new THREE.Color(LINES.midnight[0]) }, pulse: { value: new THREE.Color(LINES.midnight[1]) } };
  const premultiplied = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false };
  const lineStuff = new THREE.ShaderMaterial({ ...premultiplied, uniforms: lineLook,
    vertexShader: `attribute vec3 a, b; attribute vec4 l; attribute vec2 w; uniform float pixel;
varying float vAcross, vLevel, vAt, vNear, vCore, vThin, vPower, vGap;
void main() {
  vec3 A = (modelViewMatrix * vec4(a, 1.0)).xyz, B = (modelViewMatrix * vec4(b, 1.0)).xyz, p = mix(A, B, position.x), side = cross(B - A, p);
  float far = max(0.05, -p.z), line = max(0.0021, pixel * far * 0.75), wide = max(0.034, line * 5.0);
  side *= inversesqrt(max(1e-10, dot(side, side)));
  vAcross = position.y * wide; vCore = line; vThin = 0.0021 / line; vNear = length(p);
  vLevel = mix(l.x, l.y, position.x); vAt = w.y < 0.0 ? 1.0 - position.x : mix(l.z, l.w, position.x); vPower = w.x; vGap = w.y;
  gl_Position = projectionMatrix * vec4(p + side * vAcross, 1.0);
}`,
    fragmentShader: `uniform float t, power, depth, ink; uniform vec3 tone, pulse;
varying float vAcross, vLevel, vAt, vNear, vCore, vThin, vPower, vGap;
void main() {
  float d = abs(vAcross), core = exp(-d * d / (vCore * vCore)) * vThin, soft = max(0.0, 1.0 - d / max(0.034, vCore * 5.0)), halo = soft * soft * soft * 0.13;
  float run = 0.0;
  if (vGap > 0.0) { float u = fract((vAt - t * 0.55) / vGap); run = exp(-(1.0 - u) * vGap * 5.0) + exp(-u * vGap * 26.0); } // a head with a long tail behind it
  // nothing glows into the face of somebody who stands in the line
  float light = power * vPower * pow(depth, max(0.0, vLevel)) * smoothstep(0.3, 1.1, vNear) * (vGap < 0.0 ? vAt * vAt : 1.0);
  vec3 c = tone * (core * 0.5 + halo) + pulse * run * (core * 1.5 + soft * soft * 0.4);
  float cover = min(1.0, core * 0.75 + halo * 0.6 + run * (core + soft * soft * 0.3)) * light;
  // light adds itself and covers nothing; on white paper a line of light has to be a line of ink
  gl_FragColor = mix(vec4(linearToOutputTexel(vec4(c * light, 1.0)).rgb, 0.0), vec4(linearToOutputTexel(vec4(tone * tone * 0.22, 1.0)).rgb * cover, cover), ink);
}` });
  const wallLines = new THREE.Mesh(ribbons, lineStuff); wallLines.frustumCulled = false; wallLines.renderOrder = -2; wallLines.name = 'mirror lines'; walls.add(wallLines);
  wallLines.onBeforeRender = (renderer, scene, camera) => {
    const tall = camera.viewport ? camera.viewport.w : renderer.domElement.height;
    lineLook.pixel.value = 2 / (camera.projectionMatrix.elements[5] * Math.max(1, tall)); lineStuff.uniformsNeedUpdate = true;
  };
  const DYING = -1; let lines = 0, path = 0;
  function line(ax, ay, az, bx, by, bz, la = 0, lb = la, power = 1, gap = 0) { // gap: metres between the pulses that run along; 0 = none, DYING = the line goes out towards b
    if (lines >= MAX_LINES) return;
    const long = Math.hypot(bx - ax, by - ay, bz - az), i = lines++;
    lineA.array.set([ax, ay, az], i * 3); lineB.array.set([bx, by, bz], i * 3); lineL.array.set([la, lb, path, path + long], i * 4); lineW.array.set([power, gap], i * 2); path += long;
  }
  const inVault = () => P.place === 'vault';
  function ringLine(r, y, power, pulses, parts = 64) { path = 0; const gap = pulses ? parts * 2 * r * Math.sin(Math.PI / parts) / pulses : 0; for (let i = 0; i < parts; i++) { const a = i / parts * TAU, b = (i + 1) / parts * TAU; line(Math.sin(a) * r, y, Math.cos(a) * r, Math.sin(b) * r, y, Math.cos(b) * r, 0, 0, power, gap); } }
  function gate(a, r = 2.5, tall = 2.1, rise = 0.42) { // one standing mirror through the axis: its seam in the floor, two posts, a low arch
    const x = Math.sin(a), z = Math.cos(a), around = [], n = 20; path = 0;
    for (let i = 0; i <= n; i++) { const u = Math.PI * (i / n); around.push(Math.cos(u) * r, tall + Math.sin(u) * rise); }
    around.push(-r, 0.006, r, 0.006, r, tall);
    let long = 0; for (let i = 2; i < around.length; i += 2) long += Math.hypot(around[i] - around[i - 2], around[i + 1] - around[i - 1]);
    for (let i = 2; i < around.length; i += 2) line(x * around[i - 2], around[i - 1], z * around[i - 2], x * around[i], around[i + 1], z * around[i], 0, 0, 1, long / 4);
  }

  function build() { // the visible mirrors of this mode, about the axis; `walls` turns with the mirrors
    lines = path = near = 0;
    if (shown === 'floor') { ringLine(2.75, 0.006, 1, 5); ringLine(2.68, 0.006, 0.45, 0); ringLine(1.75, 0.006, 0.16, 0); ringLine(0.95, 0.006, 0.1, 0); }
    else if (shown === 'twin') gate(0);
    else if (shown === 'quad') { gate(0); gate(Math.PI / 2); }
    else if (shown === 'kaleido') {
      // a rose window that stands behind the painting: its corners are where the mirrors meet the rim, and their edges die away towards the middle
      const n = 2 * folds, r = 1.2, x = (i) => Math.cos((i + 0.5) * TAU / n), y = (i) => Math.sin((i + 0.5) * TAU / n), side = 2 * r * Math.sin(Math.PI / n); path = 0;
      for (let i = 0; i < n; i++) line(x(i) * r, y(i) * r, 0, x(i + 1) * r, y(i + 1) * r, 0, 0, 0, 0.7, side * n / 3);
      for (let i = 0; i < n; i++) { line(x(i) * (r + 0.05), y(i) * (r + 0.05), 0, x(i + 1) * (r + 0.05), y(i + 1) * (r + 0.05), 0, 0, 0, 0.25); path = 0; line(x(i) * r, y(i) * r, 0, x(i) * r * 0.72, y(i) * r * 0.72, 0, 0, 0, 0.6, DYING); }
    } else if (shown === 'corridor') {
      near = CORRIDOR.near;
      const at = (way, j, k) => { // corner k of frame j on that side: every frame is the picture of the one before, a little further turned
        const { width, height, axis, twist } = CORRIDOR, a = way * (j + 0.5) * twist, X = k === 0 || k === 3 ? -width / 2 : width / 2, Y = (k > 1 ? height : 0) + 0.02 - axis;
        return [Math.cos(a) * X - Math.sin(a) * Y, Math.sin(a) * X + Math.cos(a) * Y + axis, way * (2 * j + 1) * half];
      };
      for (let k = 0; k < 4; k++) line(...at(-1, 0, k), ...at(1, 0, k), 0, 0, 0.3);
      for (const way of [-1, 1]) for (let j = 0; j < 14; j++) {
        path = 0; for (let k = 0; k < 4; k++) line(...at(way, j, k), ...at(way, j, (k + 1) % 4), j, j, 1, (CORRIDOR.width + CORRIDOR.height) / 2);
        if (j) for (let k = 0; k < 4; k++) line(...at(way, j - 1, k), ...at(way, j, k), j - 0.5, j, 0.3);
      }
    } else if (shown === 'hall') {
      const { x, z, height: H } = HALL, N = 3; near = HALL.near;
      // every edge runs right through the room, bright and with a pulse, and goes out into its images on both sides
      const edge = (alongX, at, y, level, power) => { const side = alongX ? x : z, far = side * (2 * N - 1), put = (a, b, la, lb, gap) => { path = 0; if (alongX) line(a, y, at, b, y, at, la, lb, power, gap); else line(at, y, a, at, y, b, la, lb, power, gap); };
        put(-side, side, level, level, level ? 0 : 2 * side); put(side, far, level, level + N - 1, DYING); put(-side, -far, level, level + N - 1, DYING); };
      for (let k = 0; k < N; k++) for (const s of [-1, 1]) {
        const X = s * (2 * k + 1) * x, Z = s * (2 * k + 1) * z;
        for (const y of [0.01, H]) { edge(true, Z, y, k, 0.8); edge(false, X, y, k, 0.8); }
        if (k < 2) for (const y of [-H, 2 * H]) { edge(true, Z, y, k + 1, 0.35); edge(false, X, y, k + 1, 0.35); }
        for (let j = 0; j < N; j++) for (const u of [-1, 1]) { path = 0; line(X, 0, u * (2 * j + 1) * z, X, H, u * (2 * j + 1) * z, k + j, k + j, 1, k + j ? 0 : H); }
      }
    }
    ribbons.instanceCount = lines; wallLines.visible = lines > 0;
    lineA.needsUpdate = lineB.needsUpdate = lineL.needsUpdate = lineW.needsUpdate = true;
  }

  // ---- 🕷️ the hand mirror ----
  const pane = new THREE.Group(); pane.name = 'hand mirror'; pane.visible = false; pane.matrixAutoUpdate = false; frames.add(pane);
  const planes = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()], clip = { planes }, under = { planes: [new THREE.Vector4(0, -1, 0, 0)] }; // water shows nothing of what is under it
  const corners = [2, 1, 0].map((k) => { const a = Math.PI / 6 + k * TAU / 3, d = 2 * CUT; return new THREE.Vector3(Math.cos(a) * d, Math.sin(a) * d, 0); }), worldCorner = corners.map(() => new THREE.Vector3());

  /** The four planes for one eye: behind the glass, and inside the three sides of the view through it. No light gets past an eye that is behind it. */
  function aim(from) {
    const e = pane.matrixWorld.elements, scale = 1 / Math.hypot(e[8], e[9], e[10]), nx = e[8] * scale, ny = e[9] * scale, nz = e[10] * scale, d = nx * e[12] + ny * e[13] + nz * e[14];
    planes[0].set(-nx, -ny, -nz, d);
    if (nx * from.x + ny * from.y + nz * from.z - d < 1e-4) { planes[0].set(0, 0, 0, -1); return; }
    for (let i = 0; i < 3; i++) worldCorner[i].copy(corners[i]).applyMatrix4(pane.matrixWorld);
    for (let i = 0; i < 3; i++) {
      v1.subVectors(worldCorner[i], from); v2.subVectors(worldCorner[(i + 1) % 3], from); v1.cross(v2).normalize();
      planes[i + 1].set(v1.x, v1.y, v1.z, -v1.dot(from));
    }
  }

  const glassLook = { night: { value: new THREE.Color() }, dusk: { value: new THREE.Color() }, edge: { value: new THREE.Color() }, room: { value: 1 } };
  const bodyShape = mirrorBody(THREE), glassShape = mirrorGlass(THREE);
  const bodyStuff = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.36 });
  // Metal needs something to mirror, and there is no environment map here: it gets a painted one, a window high up, a bright
  // horizon and violet from below, as bright as the room's light. The stones glow by themselves, so the mirror can always be found.
  bodyStuff.onBeforeCompile = (s) => {
    s.uniforms.edge = glassLook.edge; s.uniforms.room = glassLook.room;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float gem; varying float vGem;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGem = gem;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 edge; uniform float room; varying float vGem;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
vec3 toEye = normalize(vViewPosition), seen = (vec4(reflect(-toEye, normal), 0.0) * viewMatrix).xyz; float graze = pow(1.0 - clamp(dot(normal, toEye), 0.0, 1.0), 3.0);
vec3 sky = vec3(1.0, 0.94, 0.98) * smoothstep(0.35, 0.95, seen.y) * 0.8 + mix(edge, vec3(1.0), 0.4) * exp(-pow(seen.y * 4.5 - 0.4, 2.0)) * 0.62 + vec3(0.42, 0.2, 0.62) * smoothstep(0.0, -0.9, seen.y) * 0.4 + 0.16;
totalEmissiveRadiance += mix(diffuseColor.rgb * sky * room * (0.8 + 1.2 * graze), diffuseColor.rgb * (0.3 + 0.5 * sky + 0.6 * graze), vGem);`);
  };
  const body = new THREE.Mesh(bodyShape, bodyStuff); body.name = 'rim'; body.frustumCulled = false; pane.add(body);
  // three draws the whole scene for one eye and then for the other, solids first. So here, before any light is drawn, the
  // planes are aimed at the very eye that is looking: from the middle of the head they would be up to 3 cm wrong at the rim.
  body.onBeforeRender = (renderer, scene, camera) => { eye.setFromMatrixPosition(camera.matrixWorld); aim(eye); };

  const glassStuff = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: glassLook,
    vertexShader: `attribute float rim; varying float vRim; varying vec2 vAt; varying vec3 vWorld, vFace;
void main() { vRim = rim; vAt = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; vFace = mat3(modelMatrix) * vec3(0.0, 0.0, 1.0); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 night, dusk, edge; varying float vRim; varying vec2 vAt; varying vec3 vWorld, vFace;
void main() {
  vec3 look = normalize(vWorld - cameraPosition), n = normalize(vFace), r = reflect(look, n); float d = max(0.0, vRim), pale = pow(1.0 - clamp(-dot(look, n), 0.0, 1.0), 4.0);
  float streak = r.x * 3.7 + r.y * 5.1 + (vAt.x + vAt.y) * 6.6, sheen = smoothstep(0.86, 1.0, sin(streak)) * 0.5 + smoothstep(0.93, 1.0, sin(streak + 0.9)) * 0.35; // two window streaks that slide as the head moves
  vec3 c = mix(night, dusk, smoothstep(-0.7, 0.9, r.y)) + edge * (sheen * 0.05 + pale * 0.35);
  c = mix(c, c * 1.5 + edge * 0.05, smoothstep(0.0086, 0.0074, d)) + edge * (exp(-abs(d - 0.008) * 2600.0) * 0.4 + exp(-d * 190.0) * 0.16); // the cut edge of the glass
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}` });
  // Order is what makes it a mirror and not a window. The film draws its images first and the painting itself last (group 10,
  // orders 63 and 64). Before them the glass covers the room behind it, without depth, because the image has to stand there;
  // between them the seal writes the glass into the depth, and what is really painted behind the mirror stays behind it.
  const layer = new THREE.Group(); layer.renderOrder = 10; pane.add(layer);
  const glass = new THREE.Mesh(glassShape, glassStuff); glass.name = 'glass'; glass.renderOrder = -1;
  const sealStuff = new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false }), seal = new THREE.Mesh(glassShape, sealStuff); seal.name = 'seal'; seal.renderOrder = 63.5; layer.add(glass, seal);

  let holder = null, placed = false;
  const settle = () => { pane.matrix.compose(pane.position, pane.quaternion, pane.scale); pane.matrixWorld.copy(pane.matrix); pane.matrixWorldNeedsUpdate = true; };
  const hand = { object: pane, get held() { return holder !== null; },
    /** A hand closes at a world point, turned like (qx,qy,qz,qw). Null when the mirror is out of reach; else a handle, and the mirror goes along with its turn() and move() until release(). The newer hand wins. */
    grab(x, y, z, qx = 0, qy = 0, qz = 0, qw = 1) {
      if (shown !== 'hand' || live.level < 0.5) return null;
      v1.set(x, y, z).applyMatrix4(m1.copy(pane.matrixWorld).invert());
      const plate = Math.max(...SIDES.map(([a, b]) => a * v1.x + b * v1.y)) - POINTS[0] - POINTS[2], stem = Math.hypot(v1.x, v1.y - Math.min(HANDLE, Math.max(HANDLE - 0.19, v1.y))) - 0.014;
      if (Math.hypot(Math.max(0, Math.min(plate, stem)), Math.max(0, Math.abs(v1.z) - 0.02)) > 0.07) return null;
      const at = new THREE.Vector3(x, y, z), turn = new THREE.Quaternion(qx, qy, qz, qw).normalize(), back = turn.clone().invert();
      const off = pane.position.clone().sub(at).applyQuaternion(back), rest = back.multiply(pane.quaternion); // the mirror as this hand holds it
      const carry = () => { if (holder !== handle) return; pane.position.copy(off).applyQuaternion(turn).add(at); pane.quaternion.multiplyQuaternions(turn, rest).normalize(); settle(); };
      const handle = { move(p) { at.set(p.x, p.y, p.z); carry(); }, turn(a, b, c, d) { turn.set(a, b, c, d).normalize(); carry(); }, release() { if (holder === handle) holder = null; } };
      return (holder = handle);
    },
    /** Where it comes to hang: metres ahead, to the right and under the eyes, how big, and how far ahead the painting is that it should show.
     *  Glass and cut are the same after a third of a turn, so it hangs with its handle up and outwards: there a hand takes it, and hanging down it would cover the dock. */
    stance: { ahead: 0.78, side: 0.44, low: 0.06, size: 1, paint: 0.5 },
    summon(head) {
      if (!head || holder) return;
      seen(head, eye); gaze(head, v1); const long = Math.hypot(v1.x, v1.z) || 1, fx = v1.x / long, fz = v1.z / long;
      const { ahead, side, low, paint } = hand.stance; pane.position.set(eye.x + fx * ahead - fz * side, Math.max(0.75, eye.y - low), eye.z + fz * ahead + fx * side);
      v1.subVectors(eye, pane.position).setY(0); v2.set(v1.x + fx * paint, 0, v1.z + fz * paint).normalize(); v1.normalize().add(v2); // half way between the eye and the painting
      pane.quaternion.setFromAxisAngle(v2.set(0, 1, 0), Math.atan2(v1.x, v1.z)); pane.quaternion.multiply(q1.setFromAxisAngle(v2.set(0, 0, 1), Math.sign(side || 1) * TAU / 3)); settle(); placed = true;
    } };

  // `head` may be the camera, any object with a position, or just a point
  function seen(head, to) { if (!head) return to.copy(middle); if (head.isObject3D) return to.setFromMatrixPosition(head.matrixWorld); const p = head.position || head; return to.set(p.x, p.y, p.z); }
  function gaze(head, to) { to.set(0, 0, -1); if (head.isObject3D) return to.transformDirection(head.matrixWorld); const q = head.quaternion; return q ? to.applyQuaternion(q) : to; }

  const ready = ([a, b]) => [new THREE.Color(a), new THREE.Color(b)], palettes = Object.fromEntries(Object.entries(LINES).map(([k, v]) => [k, ready(v)])), dark = ready(GLASS.dark), pale = ready(GLASS.pale), shade = new THREE.Color();
  function colours(k) {
    const pair = palettes[P.light] || palettes.midnight, held = P.light === 'day' || P.place === 'paper' ? pale : dark, dim = 0.35 + 0.65 * Math.min(1.5, P.lightLevel);
    lineLook.tone.value.lerp(pair[0], k); lineLook.pulse.value.lerp(pair[1], k); glassLook.edge.value.lerp(pair[1], k);
    lineLook.ink.value += ((P.place === 'paper' ? 1 : 0) - lineLook.ink.value) * k;
    glassLook.room.value += (dim - glassLook.room.value) * k;
    glassLook.night.value.lerp(shade.copy(held[0]).multiplyScalar(dim), k); glassLook.dusk.value.lerp(shade.copy(held[1]).multiplyScalar(dim), k);
  }

  function put() { shown = P.mirror; folds = Math.max(2, Math.min(12, Math.round(P.mirrorFolds))); half = inVault() ? CORRIDOR.vault : CORRIDOR.half; fresh = true; holder = null; build(); pane.visible = shown === 'hand'; }
  function update(dt, t, head, low = 1.2) {
    const step = Math.min(0.1, Math.max(0, dt)), k = 1 - Math.exp(-step * 7), foot = Math.max(0, low - 0.03), fixed = shown === 'corridor' && inVault(); live.ease = k; // the vault's walls are built: mirrors that stand in them can not turn
    lake.low += (foot - lake.low) * (shown === 'floor' && live.level > 0.02 ? 1 - Math.exp(-step / 0.3) : 1);
    // Another mirror: the images go out, the mirrors change in the dark, the new ones light up. Never a jump.
    if (P.mirror !== shown || (shown === 'kaleido' && Math.round(P.mirrorFolds) !== folds) || (shown === 'corridor' && half !== (inVault() ? CORRIDOR.vault : CORRIDOR.half))) {
      live.level = shown === 'none' ? 0 : live.level - step / 0.22;
      if (live.level <= 0) { live.level = 0; put(); if (shown === 'hand') { seen(head, eye); if (!placed || eye.distanceTo(pane.position) > 2.2 * hand.stance.size) hand.summon(head); } }
    } else live.level = Math.min(1, live.level + step / 0.5);
    if (Math.abs(P.mirrorSpin) > 1e-3 && !fixed) live.angle += P.mirrorSpin * SPIN * step;
    else { const p = period(), home = Math.round(live.angle / p) * p; live.angle += (home - live.angle) * (1 - Math.exp(-step * 1.6)); if (Math.abs(live.angle - home) < 1e-5) live.angle = home; } // let go, they come square with the room again
    if (Math.abs(live.angle) > TAU) live.angle -= Math.sign(live.angle) * TAU;
    const upright = shown !== 'kaleido'; walls.position.set(middle.x, upright ? 0 : middle.y, middle.z + near); walls.rotation.set(0, upright ? live.angle : 0, upright ? 0 : live.angle); lineLook.t.value = t % 3600; lineLook.depth.value = P.mirrorDepth; colours(k);
    lineLook.power.value = fixed ? 0 : live.level * live.level; // the vault has these very lines in its own walls
    if (shown === 'hand') {
      if (!holder && Math.abs(P.mirrorSpin) > 1e-3) { q1.setFromAxisAngle(v1.set(0, 1, 0), P.mirrorSpin * SPIN * step); pane.quaternion.premultiply(q1).normalize(); }
      const u = 1 - live.level; pane.scale.setScalar(Math.max(0.01, 1 - u * u * u) * hand.stance.size); settle();
    }
  }
  function dispose() { for (const g of [ribbons, bodyShape, glassShape]) g.dispose(); for (const m of [lineStuff, bodyStuff, glassStuff, sealStuff]) m.dispose(); frames.removeFromParent(); }

  put(); colours(1); pane.position.set(0.35, 1.45, -0.85); settle();
  return { copies, update, frames, hand, middle, dispose };
}
