// Goo Garden: a clearing under caps as tall as houses. Everything here is soft, wet and lit from within; a slow wave
// of light walks outwards through all of it, ground and stems alike, as if the place had one pulse.

const PULSE = /* glsl */`
float pulse(vec2 p){ float w = fract(length(p) * .085 - uT * .055) - .5; return exp(-w * w * 70.); }
vec3 mistOf(vec3 d){ return mix(uHorizon, uFill, .35) * (.42 + .5 * uHaze) + (uA + uB) * uGlow * .012 + uKey * .10 * pow(sat(dot(d, uKeyDir)), 5.); }
float far(float t){ return (1. - exp(-max(t - 3.5, 0.) * (.026 + .055 * uHaze))); }
`;

const FRAGMENT = PULSE + /* glsl */`
void main(){
  Ray r = look(); vec3 d = r.d, c, mist = mistOf(d);
  if (d.y >= 0.) {
    float turn = atan(d.x, -d.z) / 6.2832; vec2 q = d.xz / (d.y + .45); vec4 n = textureLod(uNoise, q * .11 + uT * .0009, 1.), leaf = textureLod(uNoise, q * .38 + n.rg * .3, 1.);
    c = air(d) * .7 + orb(d, r.px) * .8;
    float roof = smoothstep(.40, .60, n.r * .55 + leaf.g * .45 + .10 * smoothstep(.9, .3, d.y)); // a canopy with holes
    c = mix(c, uZenith * .22 + uFill * .05 + uGround * .04, roof * .88 * smoothstep(.02, .5, d.y)); c += uKey * .10 * pow(1. - abs(n.r * .55 + leaf.g * .45 - .5) * 2., 14.) * smoothstep(.1, .5, d.y);
    if (uFine > 0.) for (int i = 0; i < 2; i++) { // stems far behind, one row paler than the other
      float k = float(i), u = turn * (11. + 6. * k) + k * .37, id = floor(u), rnd = fract(sin(id * 17.3 + k * 5.) * 143.7), x = (fract(u) - .5 + (rnd - .5) * .5) / (1. + d.y * 1.2) + .05 * sin(d.y * 7. + rnd * 9.), w = .05 + .07 * rnd + .05 * exp(-d.y * 16.);
      float stem = smoothstep(w + .02, w - .02, abs(x)) * smoothstep(.62, .30, d.y); c = mix(c, mix(mist * (.62 - .22 * k), uZenith * .3, .35), stem * (.45 + .25 * k)); c += mix(uA, uB, rnd) * uGlow * .035 * exp(-abs(abs(x) - w) * 45.) * stem;
    }
    c = mix(c, mist, exp(-d.y * mix(7., 2.6, uHaze)) * .9);
  } else {
    vec2 p = r.p.xz; vec4 g = cloth(uNoise, p, .17, r.lod), h = g.barg, e = g.abgr; if (uFine > .5) { h = cloth(uNoise, p + g.rg * .4, .61, r.lod); e = cloth(uNoise, p, 2.3, r.lod); }
    float clear = smoothstep(4.2, 1.2, length(p)), vein = pow(sat(h.b * 1.25 - .12), 9.) + pow(sat(g.b * 1.2 - .10), 12.) * .8, puddle = smoothstep(.58, .74, g.g + (h.r - .5) * .12);
    vec3 n = normalize(vec3((h.r - .5) * .55 + (e.r - .5) * .22, 1., (h.g - .5) * .55 + (e.g - .5) * .22) * vec3(1. - .93 * puddle, 1., 1. - .93 * puddle)), m = reflect(d, n); m.y = abs(m.y);
    float f = pow(1. - sat(-dot(d, n)), 4.), beat = pulse(p); vec3 moss = mix(uGround, mix(uA, uB, g.r) * .3, .22) * (.05 + .30 * h.r * h.r + .10 * e.a) * (1. - .5 * puddle);
    c = moss * (uFill * 1.3 + uHorizon * .8 + uKey * (.25 + 1.2 * sat(dot(n, uKeyDir))) + uRim * .2) + moss * lampsOn(r.p, n) * 2.6 + lampsOn(r.p, n) * .03;
    c += mix(uA, uB, smoothstep(.35, .65, h.g)) * uGlow * vein * (.10 + .75 * beat) * (1. - .6 * clear) * smoothstep(40., 8., r.t);
    c += (.03 + .97 * f) * (.12 + .55 * puddle) * (air(m) * .6 + mist * .4) + lampsIn(r.p, m, mix(.35, .06, puddle)) * (.10 + .6 * puddle) * (.3 + .7 * f) + uKey * pow(sat(dot(m, uKeyDir)), 30.) * (.04 + .3 * puddle);
    c = mix(c, mist, far(r.t) );
  }
  finish(c);
}`;

/** Every plant is one lathe profile, bent, dripped and beaten in the vertex shader. aPart: 0 stem, 1 cap, 2 underside. */
const PLANT = PULSE + /* glsl */`
attribute vec4 aSeat, aLook; attribute float aPart; uniform float uSoft;
varying vec3 vP, vN; flat varying vec4 vLook; varying vec3 vPart;
void main(){
  // aSeat: x, z, height, breadth · aLook: turn, bend, hue, phase
  vec3 q = position, n = normal; float a = atan(q.x, q.z), wave = uT * .5 + aLook.w * 6.283;
  if (uSoft < .5) { // the rim of a cap runs, and never evenly
    float rim = smoothstep(.20, .40, length(q.xz)) * step(.5, aPart), run = pow(.5 + .5 * sin(a * 6. + aLook.w * 40. + sin(a * 2. + aLook.w * 9.)), 2.) * (.6 + .4 * sin(a * 2. + aLook.w * 17.)); q.y -= rim * run * .13; q.xz *= 1. + rim * .10 * sin(a * 3. + aLook.w * 20.);
  } else q *= 1. + .05 * sin(q.y * 9. - uT * .9 + aLook.w * 20.);
  float up = q.y * q.y, sway = aLook.y + .035 * sin(wave); q.xz *= aSeat.w; q.x += up * sway / aSeat.z * min(aSeat.z, 2.5); n.y -= n.x * sway * q.y;
  float c = cos(aLook.x), s = sin(aLook.x); mat3 turn = mat3(c, 0., s, 0., 1., 0., -s, 0., c);
  vP = turn * (q * aSeat.z) + vec3(aSeat.x, -.02 * aSeat.z, aSeat.y); vP.y = max(vP.y, 0.);  vN = turn * normalize(n * vec3(1. / aSeat.w, 1., 1. / aSeat.w));
  vLook = aLook; vPart = vec3(aPart, a, position.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;

const FLESH = PULSE + /* glsl */`
varying vec3 vP, vN; flat varying vec4 vLook; varying vec3 vPart; uniform float uSoft;
void main(){
  vec3 to = cameraPosition - vP; float t = length(to); lightTowards(-to / t); vec3 e = to / t, n = normalize(vN); if (dot(n, e) < 0. && uSoft < .5) n = -n;
  vec4 skin = texture2D(uNoise, vec2(vPart.y * .31831 + vLook.w, vPart.z * .7)); n = normalize(n + (skin.rgb - .5) * .16);
  vec3 own = mix(uA, uB, vLook.z), other = mix(uB, uA, vLook.z), m = reflect(-e, n); float facing = sat(dot(n, e)), f = pow(1. - facing, 3.), beat = pulse(vP.xz);
  float cap = smoothstep(.5, 1., vPart.x) * (1. - smoothstep(1.2, 1.8, vPart.x)), under = smoothstep(1.2, 1.9, vPart.x), stem = 1. - max(cap, under);
  vec2 q = vec2(vPart.y * 1.43239 + 4.5, vPart.z * 9.), cell = floor(q); vec3 rnd = fract(sin(vec3(dot(cell, vec2(12.9, 78.2)), dot(cell, vec2(39.3, 11.1)), dot(cell, vec2(73.1, 52.2))) + vLook.w * 60.) * 4375.5); // pale warts on the cap, each its own size
  float wart = length(fract(q) - .5 - (rnd.xy - .5) * .45), size = .15 + .17 * rnd.z, spots = uSoft > 0. ? 0. : smoothstep(size, size * .45, wart) * cap * smoothstep(.985, .93, vPart.z);
  vec3 flesh = mix(uGround * .5 + own * .10, own * .55 + uGround * .2, cap * .75 + .1) * (.35 + .5 * skin.r);
  vec3 lit = uFill * (.7 + .5 * n.y) + uHorizon * .45 + uKey * (sat(dot(n, uKeyDir) * .7 + .3) * .9) + uRim * sat(dot(n, uRimDir) * .7 + .3) * .5;
  vec3 c = flesh * lit * .75 + flesh * lampsOn(vP, n) * 1.7 + lampsOn(vP, n) * .02;
  // light from within: gills under the cap, thin edges, the tip of a stalk
  float gills = .55 + .45 * sin(vPart.y * 46.), base = smoothstep(.5, .0, vPart.z);
  vec3 inside = other * under * gills * (.55 + .8 * beat) + own * f * (.30 + .5 * beat) * (cap + .5 * stem) + other * spots * (.22 + .5 * beat) + mix(own, other, .5) * step(.55, uSoft) * step(uSoft, .65) * pow(facing, 2.) * (.10 + .45 * beat) + other * stem * smoothstep(.35, 1., vPart.z) * (.10 + .35 * beat) + own * uSoft * smoothstep(.72, 1.02, vPart.z) * (.45 + .8 * beat);
  c += inside * uGlow * .8;
  c += (.035 + .8 * f) * (air(m) * .55 + uKey * .05) * (.35 + .65 * cap) + uKey * pow(sat(dot(m, uKeyDir)), 48.) * .55 + uRim * pow(sat(dot(m, uRimDir)), 28.) * .22 + lampsIn(vP, m, .22) * .16;
  c *= 1. - .55 * base * stem; finish(mix(c, mistOf(-e), far(t)));
}`;

function lathe(THREE, profile, segments) {
  const at = [], normal = [], part = [], index = [], n = profile.length;
  for (let j = 0; j < n; j++) {
    const [r, y, p] = profile[j], a = profile[Math.max(0, j - 1)], b = profile[Math.min(n - 1, j + 1)]; let nr = b[1] - a[1], ny = a[0] - b[0]; const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l;
    for (let i = 0; i <= segments; i++) { const t = i / segments * Math.PI * 2 - Math.PI, s = Math.sin(t), c = Math.cos(t); at.push(r * s, y, r * c); normal.push(nr * s, ny, nr * c); part.push(p); }
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < segments; i++) { const a = j * (segments + 1) + i, b = a + segments + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); g.setIndex(index);
  return g;
}

const CAP = [[0.11, 0, 0], [0.075, 0.06, 0], [0.058, 0.2, 0], [0.05, 0.42, 0], [0.047, 0.62, 0], [0.056, 0.74, 0], [0.09, 0.785, 2], [0.145, 0.786, 2], [0.2, 0.775, 2], [0.257, 0.753, 2], [0.31, 0.72, 2], [0.345, 0.69, 2], [0.375, 0.655, 2], [0.405, 0.65, 1], [0.41, 0.69, 1], ...Array.from({ length: 9 }, (_, i) => { const a = (i + 1) / 9 * Math.PI / 2; return [0.41 * Math.cos(a) + 0.0005, 0.69 + 0.313 * Math.sin(a), 1]; })];
const stalk = () => { const p = []; for (let i = 0; i <= 21; i++) { const v = 1 - Math.pow(1 - i / 21, 1.35), bead = Math.pow(Math.abs(Math.sin(v * Math.PI * 3.5)), 1.5), tip = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (v - 0.86) / 0.14), 2))); p.push([(0.105 * Math.exp(-v * 7) + 0.022 + bead * 0.030 * (0.5 + v) + 0.05 * Math.exp(-Math.pow((v - 0.88) / 0.09, 2))) * tip + 0.0005, v, 0]); } return p; };
const drop = (n) => { const p = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 0.62; p.push([Math.sin(a) || 0.001, Math.cos(a), i < n ? 1 : 0]); } return p.reverse(); };

export const place = {
  radius: 3.6, shafts: 0.8, stars: { level: 0 }, motes: { count: 220, box: [13, 4.5, 0, 0], size: [0.012, 1.2, 0, 0.75], wind: [0.015, 0.03, 0.01, 0.6], look: [1, 0.45, 0.75, 0] },
  rigs: {
    midnight: { a: '#7a5cff', b: '#ff3fc0', glow: 1 }, neon: {}, moon: { a: '#8fd8ff', b: '#5a86ff', glow: 0.8, key: ['#cfe2ff', 1.2, 24, 38] }, golden: { a: '#ffb84a', b: '#ff5a7a', glow: 0.75, key: ['#ffb45a', 2, 24, 26] }, stage: { glow: 0.8 },
    day: { a: '#ff8ac8', b: '#58c8e8', ground: ['#5c8a5a', 0.7], zenith: ['#5a9ad0', 0.7], horizon: ['#d8ecd8', 0.6], glow: 0.35 }, blacklight: { glow: 1.6 }
  },
  build(kit) {
    const { THREE, screen, solid, random, U } = kit, object = new THREE.Group(), solids = new THREE.Group(), stems = [];
    const caps = [], stalks = [], drops = [], ring = (r0, r1) => { const a = random() * 6.283, r = r0 + (r1 - r0) * random(); return [Math.sin(a) * r, -Math.cos(a) * r]; };
    const free = (x, z, r) => stems.every(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 > (c + r) ** 2);
    const grow = (list, [x, z], height, broad, hue, foot) => { if (foot && !free(x, z, foot)) return; if (foot) stems.push([x, z, foot]); list.push([x, z, height, broad, random() * 6.283, (random() - 0.5) * 0.5, hue, random()]); };
    // giants first: three that frame the view ahead, then the rest of the round
    for (const s of [[-4.6, -5.4, 4.6, 1.05, 0.15], [5.6, -7.2, 6.4, 0.95, 0.9], [-1.2, -11.5, 8.5, 0.9, 0.5], [-9, 1.5, 7, 1, 0.8], [6.8, 3.6, 5, 1.1, 0.25], [0.8, 8.6, 6.5, 1, 0.65], [12, -14, 11, 0.9, 0.3], [-13, -13, 12, 0.85, 0.7]]) grow(caps, s, s[2], s[3], s[4], s[2] * 0.11);
    for (let i = 0; i < 15; i++) { const h = 0.5 + 1.5 * random() * random(); grow(caps, ring(4.1, 7), h, 0.8 + 0.8 * random(), random(), h * 0.3); }
    for (let i = 0; i < 9; i++) { const [cx, cz] = ring(3.9, 7.5); for (let k = 0; k < 3 + random() * 3; k++) grow(stalks, [cx + (random() - 0.5) * 0.7, cz + (random() - 0.5) * 0.7], 0.5 + 1.7 * random(), 1 + 0.7 * random(), random(), 0.05); }
    for (let i = 0; i < 38; i++) { const big = i < 15; grow(drops, big ? ring(3.7, 9) : ring(1.6, 6), big ? 0.2 + 0.55 * random() : 0.02 + 0.05 * random(), 1 + 0.8 * random(), random(), 0); }
    const plant = (profile, segments, list, soft) => {
      const g = lathe(THREE, profile, segments); g.instanceCount = list.length;
      g.setAttribute('aSeat', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((p) => p.slice(0, 4))), 4)); g.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((p) => p.slice(4))), 4));
      return solid(g, PLANT, FLESH, { uSoft: { value: soft } }, { side: THREE.DoubleSide });
    };
    const giant = (p) => p[2] > 3, near = (p) => p[2] > 0.1;   // corners are for those that fill the view: at knee height a cap does with every other ring, and a droplet of 5 cm with next to none
    solids.add(plant(CAP, 56, caps.filter(giant), 0), plant(CAP.filter((_, i) => i < 3 || i & 1 || i === CAP.length - 1), 26, caps.filter((p) => !giant(p)), 0), plant(stalk(), 12, stalks, 1), plant(drop(9), 26, drops.filter(near), 0.6), plant(drop(4), 7, drops.filter((p) => !near(p)), 0.6));
    object.add(screen(FRAGMENT), solids);
    const blocks = (x, z) => stems.some(([a, b, r]) => (a - x) ** 2 + (b - z) ** 2 < (r * 0.4 + 0.25) ** 2);
    return { object, solids, blocks };
  }
};
