// Aurora Shore: wet black sand, a slow tide, mountains across the water, and curtains of light overhead that hang in
// real depth: each is a long ribbon in space, so they slide over each other when you walk.

import { HILLS } from './lake.js';

/** Where the water ends, in metres before the origin; the tide breathes. Shared by the ground and by the curtains' reflection. */
const TIDE = /* glsl */`
float shore(vec2 p){ return p.y + 3.4 + .55 * sin(p.x * .31 + 1.) + .22 * sin(p.x * .83 - .6) + (textureLod(uNoise, p * .045, 2.).r - .5) * 2.2; } // > 0: land
float tide(float x){ return .34 * sin(uT * .42) + .13 * sin(uT * .31 + x * .22); }
`;

const FRAGMENT = HILLS + TIDE + /* glsl */`
vec3 above(vec3 d, float px, float moon){
  vec3 c = air(d); if (moon <= 0. && uFine < .5) return c;
  float veil = textureLod(uNoise, d.xz / (d.y + .3) * .05 + uT * .0008, 2.).r;
  c += (uA * .8 + uB * .2) * uGlow * .06 * exp(-abs(d.y - .34) * 4.) * (.3 + 1.3 * veil) * smoothstep(.9, -.7, d.z);
  if (moon > 0.) c += orb(d, px) * moon;
  return moon <= 0. && uFine < 1.5 ? c : hills(c, d, px);
}
void main(){
  Ray r = look(); vec3 d = r.d, c;
  if (d.y >= 0.) c = above(d, r.px, 1.);
  else {
    vec2 p = r.p.xz; float t = r.t, land = shore(p) - tide(p.x), fw = max(r.fw.y, .004);
    vec2 s = cloth(uWater, p + uT * vec2(.02, .07), .09, r.lod).rg * .022 + cloth(uWater, p.yx + uT * vec2(.05, .03), .33, r.lod).ba * .016; s /= 1. + t * .035;
    vec4 g = cloth(uNoise, p, .23, r.lod), fine = cloth(uNoise, p, 1.9, r.lod); float wet = smoothstep(2.6, .0, land + (g.r - .5) * 1.4), sea = smoothstep(.10, -.02, land);
    vec2 sand = (vec2(g.r, g.g) - .5) * .10 + (vec2(fine.a, fine.r) - .5) * .13 * (1. - .7 * wet);
    vec3 n = normalize(vec3(mix(sand, -s, sea).x, 1., mix(sand, -s, sea).y)), m = reflect(d, n); m.y = abs(m.y) + .002;
    float f = pow(1. - sat(-dot(d, n)), 3.), polish = mix(.05 + .55 * wet, 1., sea);
    vec3 up = air(vec3(0., 1., 0.)) + uFill * .5 + (uA + uB) * uGlow * .16, glow = above(m, r.px + mix(.05, .004, sea), 0.);
    float dune = cloth(uNoise, p, .031, r.lod).r; n = normalize(n + vec3(0., 0., .5) * (dune - .5) * (1. - wet)); vec3 ground = (uGround + uFill * .22) * (.20 + .38 * fine.a * fine.a + .30 * g.r + .55 * smoothstep(.4, .8, dune)) * (1. - .62 * wet), sun = uKey * sat(dot(n, uKeyDir));
    vec3 dry = ground * (up * 1.6 + sun * 1.1 + uRim * .12) + ground * lampsOn(r.p, n) * 1.6 + lampsOn(r.p, n) * .05;
    c = mix(dry, uGround * .06 + uZenith * .16, sea) + glow * polish * (.10 + .90 * f) * mix(.75, 1., sea);
    float glint = sat(dot(m, uKeyDir)); c += uKey * uOrb.y * (pow(glint, 700.) * 2.4 + pow(glint, 60.) * .28) * polish * (.4 + .6 * f);
    c += lampsIn(r.p, m, mix(.30, .07, max(sea, wet * .7))) * polish * (.3 + .7 * f);
    // the lip of the wave, a thin older line where it turned back, and foam drawn out behind it
    float lace = smoothstep(.35, .75, cloth(uNoise, p + vec2(0., uT * .03), .8, r.lod).b), foam = line(land - .02, .035, fw) * (.6 + .4 * lace) + smoothstep(-.9, 0., land) * smoothstep(.04, -.05, land) * lace * .32;
    foam += line(land + tide(p.x) - .55 + (g.g - .5) * .3, .02, fw) * .16;
    c += foam * (up * .9 + sun * .25 + uA * uGlow * .10 + lampsOn(r.p, vec3(0., 1., 0.)) * .25);
    // small lights that live in the wet sand and wake where somebody stands
    vec2 cell = floor(p * 7.); vec2 rnd = fract(sin(vec2(dot(cell, vec2(12.99, 78.2)), dot(cell, vec2(39.3, 11.1)))) * vec2(4375.5, 2371.1)); vec2 q = fract(p * 7.) - .2 - .6 * rnd;
    float wake = exp(-length(p - uHead.xz) * .55); c += mix(uA, uB, rnd.y) * uGlow * step(.80, rnd.x) * exp(-dot(q, q) * 900.) * (.03 + .9 * wake) * wet * (.5 + .5 * sin(uT * (.5 + rnd.y) + rnd.x * 60.));
    float fog = (1. - exp(-max(t - 8., 0.) * (.004 + .018 * uHaze * uHaze))) * .92; c = mix(c, mix(uHorizon, uFill, .25) * (.55 + .5 * uHaze), fog);
  }
  c = mix(c, mix(uHorizon, uFill, .25) * (.6 + .5 * uHaze), exp(-abs(d.y) * mix(90., 30., uHaze)) * (.45 + .4 * uHaze));
  finish(c);
}`;

const CURTAINS = 4, FOLDS = 80;

function curtain({ THREE, U, FINISH, LIGHT, adding }) {
  const at = [], index = [], g = new THREE.InstancedBufferGeometry();
  for (let i = 0; i <= FOLDS; i++) for (let j = 0; j < 3; j++) at.push(i / FOLDS, j / 2, 0);
  for (let i = 0; i < FOLDS; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.instanceCount = CURTAINS * 2;
  const own = new Float32Array(CURTAINS * 4); // each hangs once in the sky and once in the water
  for (let i = 0; i < CURTAINS * 2; i++) { own[i * 2] = i >> 1; own[i * 2 + 1] = i & 1; }
  g.setAttribute('aOwn', new THREE.InstancedBufferAttribute(own, 2));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U }, ...adding(THREE),
    vertexShader: LIGHT + /* glsl */`
      attribute vec2 aOwn; varying vec2 vAt; varying vec3 vPlace; varying vec2 vOwn;
      void main(){
        float k = aOwn.x, u = position.x, x = (u - .5) * (170. + k * 30.), w = uT * .05;
        vec4 bend = textureLod(uNoise, vec2(u * .55 + k * .23 + w * .035, k * .37 + w * .05), 2.), curl = textureLod(uNoise, vec2(u * 2.4 - w * .06, k * .61 + .2), 1.);
        float z = -34. - k * 17. - (bend.r - .5) * 46. + (curl.g - .5) * 9. + abs(x) * abs(x) * .0042;
        float low = 13. + k * 5.5 + (bend.g - .5) * 13., tall = 25. + 26. * bend.b + k * 4.;
        vec3 p = vec3(x + (curl.r - .5) * 14., low + tall * position.y, z + position.y * 5.);
        if (aOwn.y > .5) p.y = -p.y;
        vAt = vec2(u, position.y); vOwn = aOwn; vPlace = p - vec3(0., cameraPosition.y, 0.); // the picture in the water keeps the height of the eye
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_Position.z = 2e-5 * gl_Position.w;
        #else
          gl_Position.z = min(gl_Position.z, .99998 * gl_Position.w);
        #endif
      }`,
    fragmentShader: LIGHT + TIDE + FINISH + /* glsl */`
      varying vec2 vAt; varying vec3 vPlace; varying vec2 vOwn;
      void main(){
        lightTowards(normalize(vPlace)); vec3 face = normalize(cross(dFdx(vPlace), dFdy(vPlace))); float k = vOwn.x, u = vAt.x, v = vAt.y, w = uT * .05, seen = smoothstep(.0, .30, abs(dot(face, normalize(vPlace - vec3(cameraPosition.x, 0., cameraPosition.z))))); // a fold seen from its edge would be a hard bright stripe
        if (vOwn.y > .5) { // only wet ground gives it back, trembling
          vec3 d = normalize(vPlace - vec3(cameraPosition.x, 0., cameraPosition.z)); vec2 p = cameraPosition.xz + d.xz * cameraPosition.y / max(-d.y, .001); float land = shore(p) - tide(p.x);
          seen *= mix(.42 * smoothstep(2.4, .0, land), .85, smoothstep(.10, -.02, land)) * (.18 + .82 * pow(1. + d.y, 2.)) * smoothstep(-.005, -.03, d.y);
          vec2 tremble = textureLod(uWater, p * .09 + uT * vec2(.02, .07), clamp(log2(-1. / d.y) - .5, 0., 6.)).rg; u += tremble.x * .0035; v += tremble.y * .05;
        }
        vec4 n = texture2D(uNoise, vec2(u * 2.1 + k * .31 + w * .16, k * .2 + w * .11)), rays = texture2D(uNoise, vec2(u * 9.5 + n.r * .35 - w * .22, k * .43 + v * .025 + w * .10));
        float hang = smoothstep(.0, .055 + .05 * n.g, v - .06 * n.r), body = exp(-v * (2.6 + 2.4 * n.g)) * smoothstep(1., .55, v);
        float light = hang * body * (.22 + 1.5 * smoothstep(.35, .85, rays.b * .7 + rays.r * .4)) * smoothstep(.34, .78, n.r * .75 + n.b * .35) * smoothstep(.0, .14, vAt.x) * smoothstep(1., .86, vAt.x);
        vec3 c = mix(uA, uB, smoothstep(.10, .62, v + (rays.r - .5) * .25)); c = mix(c, uB * 1.2 + uA * .2, smoothstep(.07, .0, v - .06 * n.r) * .75);
        c += vec3(.35) * dot(c, vec3(.33)) * smoothstep(.55, .9, light);
        finishAdd(c * light * seen * (.03 + .115 * uGlow) * (1.05 - k * .12));
      }` }));
  mesh.frustumCulled = false; mesh.renderOrder = -50;
  return mesh;
}

const BOULDERS = [[-6.4, -5.2, 1.15], [-7.6, -4.0, 0.7], [-5.2, -6.6, 0.42], [7.3, -7.8, 1.6], [8.9, -6.0, 0.8], [5.2, -7.8, 0.6], [-8.8, 1.8, 1.4], [-7.9, 3.0, 0.5], [8.6, 3.6, 1.1], [3.8, 6.8, 0.75], [4.7, 7.3, 0.35], [-3.4, 7.6, 1.0], [-15, -15, 4.2], [-19, -13, 2.4], [21, -23, 6.0], [16, -26, 2.8], [2.6, -5.4, 0.3], [-1.9, -4.9, 0.2], [1.5, 5.2, 0.22], [-2.6, 4.4, 0.18]];

function boulders({ THREE, solid, random }) {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, v = new THREE.Vector3(), o = [0, 0, 0].map(() => random() * 9);
  for (let i = 0; i < p.count; i++) { // chipped by planes: worn basalt, not potatoes
    v.fromBufferAttribute(p, i); let r = 1;
    for (let k = 0; k < 9; k++) { const a = k * 2.4 + o[0], y = 1 - 2 * ((k + 0.5) / 9), s = Math.sqrt(1 - y * y), dot = v.x * Math.cos(a) * s + v.y * y + v.z * Math.sin(a) * s; if (dot > 0.1) r = Math.min(r, (0.74 + 0.16 * Math.sin(k * 5.1 + o[1])) / dot); }
    r += 0.03 * Math.sin(v.x * 7 + o[2]) * Math.sin(v.y * 6) * Math.sin(v.z * 8); v.multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const seat = new Float32Array(BOULDERS.length * 4); BOULDERS.forEach(([x, z, s], i) => seat.set([x, z, s, random() * 6.283], i * 4));
  const many = new THREE.InstancedBufferGeometry(); many.setAttribute('position', p); many.setAttribute('normal', g.attributes.normal); many.setIndex(g.index); many.instanceCount = BOULDERS.length; many.setAttribute('aSeat', new THREE.InstancedBufferAttribute(seat, 4));
  return solid(many, /* glsl */`
    attribute vec4 aSeat; varying vec3 vP, vN, vO;
    void main(){ float c = cos(aSeat.w), s = sin(aSeat.w); mat3 turn = mat3(c, 0., s, 0., 1., 0., -s, 0., c); vec3 q = turn * (position * vec3(1., .72, .85));
      vP = vec3(aSeat.x, -aSeat.z * .16, aSeat.y) + q * aSeat.z; vP.y = max(vP.y, 0.); /* floors write no depth, so nothing of ours may reach below them */ vN = turn * (normal / vec3(1., .72, .85)); vO = position + aSeat.w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`, TIDE + /* glsl */`
    varying vec3 vP, vN, vO;
    void main(){
      lightTowards(normalize(vP - cameraPosition)); vec3 w = abs(vN); vec4 a = texture2D(uNoise, vO.xz * .55) * w.y + texture2D(uNoise, vO.xy * .55) * w.z + texture2D(uNoise, vO.yz * .55) * w.x;
      vec3 n = normalize(normalize(vN) + (vec3(a.r, a.g, a.b) - .5) * .7), e = normalize(cameraPosition - vP), m = reflect(-e, n);
      float wet = smoothstep(.55, .0, vP.y - .10 * a.r), f = pow(1. - sat(dot(n, e)), 4.);
      vec3 stone = (uGround + uFill * .25) * (.22 + .45 * a.a * a.r) * (1. - .5 * wet), sky = mix(uHorizon, uZenith, sat(n.y * .5 + .5)) + uFill * .5;
      vec3 c = stone * (sky * 1.5 + uKey * max(dot(n, uKeyDir), 0.) * 1.5 + uRim * max(dot(n, uRimDir), 0.) * .8);
      c += (.03 + .97 * f) * (.10 + .5 * wet) * (air(vec3(m.x, abs(m.y), m.z)) + (uA + uB) * uGlow * .14 * smoothstep(-.2, .8, m.y));
      c += uKey * pow(sat(dot(m, uKeyDir)), 24.) * (.05 + .25 * wet) + stone * lampsOn(vP, n) * 2.4 + lampsOn(vP, n) * .035 + lampsIn(vP, m, .5) * (.05 + .15 * wet);
      c *= smoothstep(-.12, .35, vP.y / max(length(vP.xz) * .1, .5)) * .6 + .4;
      float far = 1. - exp(-max(length(cameraPosition - vP) - 8., 0.) * (.004 + .012 * uHaze)); finish(mix(c, mix(uHorizon, uFill, .25) * (.55 + .5 * uHaze), far));
    }`);
}

export const place = {
  radius: 7.5, stars: { level: 0.8, pond: -1 }, motes: { count: 50, box: [12, 3, 0, 0], size: [0.006, 1, 0, 0.5], wind: [0.06, 0.01, 0.03, 0.4], look: [0.5, 0.4, 0.6, 0] },
  rigs: {
    midnight: { a: '#4dffb8', b: '#b04dff', glow: 1, horizon: ['#33205e', 0.45] }, neon: { a: '#25d9ff', b: '#ff2fa8' }, golden: { a: '#ffd86a', b: '#ff5f8a', glow: 0.7, key: ['#ffb45a', 1.9, 14, 7] },
    blacklight: { key: ['#5a22ff', 1.1, 14, 32], a: '#c8ff4a', b: '#4a30ff' }, stage: { key: ['#ffe6d2', 0.5, 14, 26], glow: 0.6 }, moon: { a: '#a8f0e0', b: '#7a9cff', glow: 0.7, stars: 0.5 }, day: { key: ['#fff1d6', 1.8, 28, 24], horizon: ['#cfe4f4', 0.5], glow: 0.35 }
  },
  build(kit) {
    const { THREE, screen } = kit, object = new THREE.Group(), solids = boulders(kit), curtains = curtain(kit);
    object.add(screen(FRAGMENT, { uRidge: { value: new THREE.Vector4(0.21, 0.9, 1, 0.57) } }), curtains, solids);
    return { object, solids, blocks: (x, z) => BOULDERS.some(([bx, bz, s]) => (x - bx) ** 2 + (z - bz) ** 2 < (s * 0.95 + 0.2) ** 2), update() { curtains.geometry.instanceCount = 2 * (2 + kit.quality()); } }; // the farthest ones are the first to go
  }
};
