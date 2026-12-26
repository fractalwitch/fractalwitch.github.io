// Prism Chamber: inside a cut stone. Every pane bends what is behind it, red, green and blue each by their own angle,
// so every bar of light out there arrives with a rainbow on its edges, and moves when you move.

import { clipAbove } from './furniture.js';

const OUTSIDE = /* glsl */`
// Tall soft lights standing outside the glass. x in colour a, y in colour b, z in white
vec3 bars(vec3 d){
  vec3 s = vec3(dot(d, vec3(4.1, 2.3, 1.2)), dot(d, vec3(-2.2, 1.6, 4.6)), dot(d, vec3(1.4, 5.2, -2.6))) + uT * vec3(.021, -.017, .013) + vec3(.4, 1.9, 3.3);
  s = .5 + .5 * sin(s * vec3(1.7, 1.6, 1.9)); s *= s; s *= s; s *= s; return s * s;
}
vec3 beyond(vec3 dr, vec3 dg, vec3 db){
  vec3 g = bars(dg), r = g, b = g, w = uKey * .55 + uFill * .35 + .06, A = uA * (.12 + .8 * uGlow), B = uB * (.12 + .8 * uGlow); if (uFine > .5) { r = bars(dr); b = bars(db); }
  return vec3(dot(r, vec3(A.r, B.r, w.r)), dot(g, vec3(A.g, B.g, w.g)), dot(b, vec3(A.b, B.b, w.b)));
}
vec3 through(vec3 d, vec3 n, float bend, float split){ return beyond(refract(d, n, bend - split), refract(d, n, bend), refract(d, n, bend + split)); }
vec3 calm(vec3 d){ return mix(uHorizon * .55, uZenith * .9, sat(d.y * .9 + .1)) + uFill * .10; }
`;

/** Glass with cut edges. vFar: distance to each side of the face, in metres. */
const PANE_VERTEX = /* glsl */`attribute vec3 aFar, aFace; varying vec3 vFar, vFace, vP; void main(){ vFar = aFar; vFace = aFace; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const PANE = OUTSIDE + /* glsl */`
varying vec3 vFar, vFace, vP;
void main(){
  vec3 d = normalize(vP - cameraPosition), n = normalize(cross(dFdx(vP), dFdy(vP))); lightTowards(d); if (dot(n, d) > 0.) n = -n;
  float e = min(vFar.x, min(vFar.y, vFar.z)), fw = fwidth(e); vec3 lean = vFar.x == e ? vec3(1., .2, 0.) : vFar.y == e ? vec3(0., 1., .3) : vec3(.3, 0., 1.);
  float cut = smoothstep(.17 + fw, .17 - fw, e), seam = line(e, .012, fw), step_ = line(e - .17, .006, fw);
  vec3 k = normalize(n + (vFace - .5) * .34 + cut * (lean - .5) * .62), m = reflect(d, n); float f = pow(1. - sat(-dot(d, n)), 3.);
  vec3 glass = through(d, k, .72 + .12 * vFace.x, .035 + .03 * cut), back = uFine > 1.5 ? through(m, k, .80, .05) : vec3(0.);
  vec3 c = (calm(d) * (.45 + .55 * vFace.y) * (1. - .35 * cut) + glass * (.62 + .55 * cut) + back * (.12 + .5 * f)) * .16;   // the walls stay dusk: the light in the room is what is painted
  float glint = pow(sat(dot(refract(d, k, .7), uKeyDir) * .5 + .5), 70.); c += uKey * glint * .8 + uKey * pow(sat(dot(m, uKeyDir)), 60.) * .8;
  c += seam * (uKey * .22 + uFill * .3 + (uA + uB) * uGlow * .16 + .02) + step_ * (uKey * .08 + uA * uGlow * .10 + uFill * .08);
  c += lampsIn(vP, reflect(d, k), .045) * .28 + lampsOn(vP, n) * (.015 + .10 * seam);
  float up = smoothstep(.0, .9, vP.y); c *= .55 + .45 * up; finish(mix(c, uHorizon * .6 + uFill * .2, uHaze * .14));
}`;

const FLOOR = OUTSIDE + /* glsl */`
varying vec3 vP;
void main(){
  vec3 d = normalize(vP - cameraPosition), m; lightTowards(d); vec2 p = vP.xz, fw2 = fwidth(p); float fw = length(fw2) * .7, R = length(p);
  // triangles of 0.8 m, each laid a hair off level
  vec3 h = vec3(p.y, p.x * .8660254 - p.y * .5, -p.x * .8660254 - p.y * .5) / .7, id = floor(h), q = (abs(fract(h + .5) - .5)) * .7; float e = min(q.x, min(q.y, q.z));
  vec3 rnd = fract(sin(vec3(dot(id, vec3(12.9, 78.2, 37.7)), dot(id, vec3(93.9, 67.3, 11.1)), dot(id, vec3(26.6, 41.4, 89.1)))) * 437.585);
  vec3 n = normalize(vec3((rnd.x - .5) * .16, 1., (rnd.y - .5) * .16)); m = reflect(d, n); m.y = abs(m.y); float f = .08 + .92 * pow(1. - sat(-dot(d, n)), 3.), far = smoothstep(.05, .5, fw);
  vec3 seen = beyond(normalize(m + vec3(.05, 0., .03)), m, normalize(m - vec3(.05, 0., .03))) * .8 + calm(m) * .8;
  vec3 stone = uGround * (.10 + .14 * rnd.z) * (uFill + uHorizon * .7 + uKey * uKeyDir.y * .8);
  vec3 c = stone + seen * f * (.55 + .45 * rnd.z) + stone * lampsOn(vP, n) * 1.5 + lampsOn(vP, n) * .03 + lampsIn(vP, m, .06) * (.3 + .7 * f);
  // rainbows that the chamber throws on its floor: one crooked bright thread, seen three times
  vec4 w = texture2D(uNoise, p * .06 + uT * .0016); vec2 at = p * .115 + (w.rg - .5) * .55 + uT * vec2(.0021, -.0013), off = vec2(.0075, .0045) * (1. + R * .22); float soft = 5. + 9. * w.g;
  vec3 thread = vec3(texture2D(uNoise, at).b); if (uFine > .5) { thread.r = texture2D(uNoise, at - off).b; thread.b = texture2D(uNoise, at + off).b; } thread = pow(sat(thread * 1.22 - .10), vec3(soft + 6.));
  c += thread * (uKey * .60 + uFill * .3 + (uA + uB) * .5 * uGlow * .30 + .03) * smoothstep(6., 3., R);
  c *= 1. - .55 * line(e, .006, fw); c += line(e - .02, .003, fw) * (uA * uGlow * .10 + uKey * .05 + uFill * .05);
  finish(mix(c * (1. - .45 * smoothstep(2.5, 5.6, R)), uHorizon * .6 + uFill * .2, uHaze * .14));
}`;

const SHARD = OUTSIDE + /* glsl */`
varying vec3 vP, vOwn; flat varying vec4 vLook;
void main(){
  vec3 to = cameraPosition - vP; float t = length(to); vec3 e = to / t, n = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(n, e) < 0.) n = -n; lightTowards(-e);
  vec3 m = reflect(-e, n); float f = pow(1. - sat(dot(n, e)), 3.); vec3 deep = through(-e, normalize(n + vec3(vLook.x - .5, vLook.y - .5, .1) * .5), .62, .055), tint = mix(uA, uB, vLook.z);
  vec3 c = calm(-e) * .5 + deep * .95 + beyond(m, m, m) * (.18 + .8 * f) + tint * uGlow * (.03 + .16 * f + .10 * smoothstep(.55, .0, abs(vOwn.y)));
  c += uKey * pow(sat(dot(m, uKeyDir)), 40.) * 1.2 + uRim * pow(sat(dot(m, uRimDir)), 24.) * .5 + tint * lampsOn(vP, n) * .10 + lampsIn(vP, m, .10) * (.25 + .5 * f);
  finish(c * .45);
}`;

function chamber({ THREE, solid, random }) {
  const ball = new THREE.IcosahedronGeometry(5.3, 1), p = ball.attributes.position, moved = new Map(), v = new THREE.Vector3(), at = [], far = [], face = [];
  const corner = (i) => { v.fromBufferAttribute(p, i); const k = v.toArray().map((x) => x.toFixed(2)).join(); if (!moved.has(k)) moved.set(k, v.clone().multiplyScalar(0.9 + 0.22 * random()).add(new THREE.Vector3((random() - 0.5) * 0.9, 1.3, (random() - 0.5) * 0.9)).multiply(new THREE.Vector3(1.05, 0.92, 1.05))); return moved.get(k); };
  for (let i = 0; i < p.count; i += 3) {
    const t = [corner(i), corner(i + 1), corner(i + 2)], area = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).length(), own = [random(), random(), random()];
    const tri = t.map((q, j) => [q.x, q.y, q.z, ...[0, 1, 2].map((m) => m === j ? area / t[(j + 1) % 3].distanceTo(t[(j + 2) % 3]) : 0)]);
    for (const c of clipAbove(tri)) { at.push(c[0], c[1], c[2]); far.push(c[3], c[4], c[5]); face.push(...own); }
  }
  ball.dispose();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aFar', new THREE.Float32BufferAttribute(far, 3)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 3));
  const mesh = solid(g, PANE_VERTEX, PANE, {}, { side: THREE.DoubleSide, depthWrite: false }); mesh.renderOrder = -89;
  return mesh;
}

const SHARDS = 30;
function shards({ THREE, solid, random }) {
  const at = [], ring = (r, y) => Array.from({ length: 6 }, (_, i) => [Math.sin(i / 3 * Math.PI) * r, y, Math.cos(i / 3 * Math.PI) * r]), a = ring(0.17, -0.62), b = ring(0.2, 0.5), lo = [0, -1, 0], hi = [0.04, 1, 0.02];
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; for (const t of [[lo, a[j], a[i]], [a[i], a[j], b[i]], [b[i], a[j], b[j]], [b[i], b[j], hi]]) at.push(...t.flat()); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.instanceCount = SHARDS;
  const seat = new Float32Array(SHARDS * 4), look = new Float32Array(SHARDS * 4), lie = new Float32Array(SHARDS * 3);
  for (let i = 0; i < SHARDS; i++) { // half of them hang and turn, half grow out of the floor along the walls in clusters
    const grown = i % 2, bunch = Math.floor(i / 6), t = grown ? bunch * 1.27 + 0.5 + random() * 0.32 : i * 2.399 + 0.6, r = grown ? 4 + random() * 0.5 : 2.6 + 1.7 * random(), s = grown ? 0.35 + 0.75 * random() : 0.16 + 0.3 * random();
    seat.set([Math.sin(t) * r, grown ? s * 0.5 : 2.1 + 1.6 * random(), -Math.cos(t) * r, s], i * 4); look.set([random(), random(), random(), grown], i * 4); lie.set(grown ? [Math.sin(t) * 0.4 + (random() - 0.5) * 0.7, 1, -Math.cos(t) * 0.4 + (random() - 0.5) * 0.7] : [(random() - 0.5) * 0.7, 1, (random() - 0.5) * 0.7], i * 3);
  }
  g.setAttribute('aSeat', new THREE.InstancedBufferAttribute(seat, 4)); g.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4)); g.setAttribute('aLie', new THREE.InstancedBufferAttribute(lie, 3));
  const mesh = solid(g, /* glsl */`
    attribute vec4 aSeat, aLook; attribute vec3 aLie; varying vec3 vP, vOwn; flat varying vec4 vLook;
    void main(){ float a = aLook.x * 6.283 + (1. - aLook.w) * uT * (.08 + .14 * aLook.y), c = cos(a), s = sin(a); vec3 q = vec3(c * position.x + s * position.z, position.y, -s * position.x + c * position.z);
      vec3 y = normalize(aLie), x = normalize(cross(y, vec3(.01, .02, 1.))), z = cross(x, y); vP = aSeat.xyz + mat3(x, y, z) * (q * aSeat.w); vP.y += (1. - aLook.w) * .06 * sin(uT * .4 + aLook.y * 20.); vP.y = max(vP.y, 0.); 
      vOwn = position; vLook = aLook; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`, SHARD, {}, { side: THREE.DoubleSide });
 
  const grown = []; for (let i = 1; i < SHARDS; i += 2) grown.push([seat[i * 4], seat[i * 4 + 2]]);
  return { mesh, grown };
}

export const place = {
  radius: 3.7, roof: 4.8, shafts: 0.35, stars: { level: 0 }, motes: { count: 70, box: [9, 4.4, 0.1, 0], size: [0.0045, 1, 0, 0.4], wind: [0.01, 0.008, 0.012, 0.4], look: [0.7, 0.5, 0.85, 0] },
  rigs: { midnight: { glow: 0.95 }, stage: { glow: 0.45, horizon: ['#2c2038', 0.5] }, moon: { glow: 0.55 }, golden: { glow: 0.6, horizon: ['#ff9a4a', 0.5] }, day: { zenith: ['#8fb4e4', 0.6], horizon: ['#dfe8ff', 0.6], ground: ['#b8c8d8', 0.6], key: ['#fff1d6', 1.5, -34, 42], glow: 0.9 }, spectrum: { glow: 1.3 } },
  build(kit) {
    const { THREE, solid } = kit, object = new THREE.Group(), g = new THREE.CircleGeometry(6.6, 40).rotateX(-Math.PI / 2), { mesh, grown } = shards(kit);
    const floor = solid(g, 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', FLOOR, {}, { depthWrite: false }); floor.renderOrder = -90;
    object.add(floor, chamber(kit), mesh);
    return { object, solids: mesh, blocks: (x, z) => grown.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 0.16) };
  }
};
