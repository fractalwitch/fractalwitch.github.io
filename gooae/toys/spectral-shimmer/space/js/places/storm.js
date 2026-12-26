// Storm Glass: a dome on a tower, higher than the weather. Clouds above and below, a bright slit of horizon between,
// lightning far off that swells and sinks inside the clouds and never strikes at the eyes.

import { clipAbove } from './furniture.js';

const DECK = 5.1, DOME = 5.0;

const CLOUDS = /* glsl */`
uniform vec4 uFlash[2]; // where it is lit from inside, and how much
vec3 clouds(vec3 d, float px){
  float up = d.y > 0. ? 1. : -1., h = abs(d.y); vec2 q = d.xz / (h + .14) * (up > 0. ? 1. : .72) + (up > 0. ? vec2(0.) : vec2(3.7, 1.9)), wind = uT * vec2(.011, .005) * up;
  float lod = clamp(1.2 - h * 2., 0., 3.); vec4 a = textureLod(uNoise, q * .062 + wind * .5, lod), b = textureLod(uNoise, q * .17 + (a.rg - .5) * .33 + wind, lod), e = uFine < .5 ? b.barg : textureLod(uNoise, q * .47 + (b.rg - .5) * .25 + wind * 1.6, lod + .5);
  float thick = a.r * .50 + b.g * .36 + e.r * .20, lit = smoothstep(.36, .72, thick), folds = b.b * .6 + e.b * .4;
  vec3 low = uZenith * .30 + uFill * .03, high = uHorizon * .60 + uFill * .30, c;
  float sun = pow(sat(dot(d, uKeyDir)), 6.);
  if (up > 0.) c = mix(high, low, lit) + (uKey * .12 * (.25 + 1.8 * sun) + uRim * .035) * pow(1. - lit, 2.) * (.4 + folds);
  else c = mix(low * .75, high, lit * lit) + (uKey * .24 * lit * lit * (.35 + uKeyDir.y) + uRim * .07 * lit) * (.25 + 1.15 * folds * folds);
  for (int i = 0; i < 2; i++) if (uFlash[i].w > .002) {
    float k = dot(d, uFlash[i].xyz), near = exp((k - 1.) * 11.);
    c += mix(uKey, uA, .45) * uFlash[i].w * near * (.10 + 1.7 * pow(folds, 3.) * (.35 + thick)) * 1.25;
  }
  float slit = exp(-h * 11.); c = mix(c, uHorizon * (1.5 + .4 * uHaze) + uKey * .20 * pow(sat(dot(normalize(vec3(d.x, uKeyDir.y * .3, d.z)), normalize(vec3(uKeyDir.x, uKeyDir.y * .3, uKeyDir.z)))), 5.), slit * .92);
  float bolt = uFlash[0].w * smoothstep(.02, .5, uFlash[0].w); // one thin fork, far away, under the ceiling
  if (bolt > .01 && d.y > -.03 && d.y < .24) {
    vec3 side = normalize(cross(uFlash[0].xyz, vec3(0., 1., 0.))); float x = dot(d, side), z = textureLod(uNoise, vec2(d.y * 1.1, uFlash[0].x * 7.), 0.).r - .5, z2 = textureLod(uNoise, vec2(d.y * 5., uFlash[0].z * 9.), 0.).r - .5;
    float path = x - z * .22 - z2 * .035, fork = path - max(.13 - d.y, 0.) * .55 * (1. + z2 * 2.), on = step(0., dot(d, uFlash[0].xyz)) * smoothstep(.24, .15, d.y) * smoothstep(-.03, .0, d.y);
    c += mix(uKey, vec3(1.), .55) * bolt * on * (line(path, .0011, px) * 2.6 + exp(-abs(path) * 60.) * .16 + line(fork, .0007, px) * 1.2 * step(d.y, .13));
  }
  return c;
}`;

const FRAGMENT = CLOUDS + /* glsl */`
void main(){
  Ray r = look(); vec3 d = r.d, c; float R = length(r.p.xz), fr = length(r.fw), floor_ = d.y < 0. ? smoothstep(${DECK.toFixed(2)} + fr, ${DECK.toFixed(2)} - fr, R) : 0.;
  if (floor_ < 1.) c = clouds(d, r.px); else c = vec3(0.);
  if (floor_ > 0.) { // dark polished stone, a compass inlaid in brass and light
    vec4 g = cloth(uNoise, r.p.xz, .42, r.lod); vec3 n = normalize(vec3((g.r - .5) * .018, 1., (g.g - .5) * .018)), m = reflect(d, n); float f = .05 + .95 * pow(1. - sat(-dot(d, n)), 4.);
    float a = atan(r.p.x, -r.p.z), slab = (every(a, 6.2832 / 24.) < 1. ? line(every(a, 6.2832 / 24.) * R, .005, fr) : 0.) * smoothstep(1.5, 1.52, R) * smoothstep(4.2, 4.18, R) + line(R - 1.5, .006, fr) + line(R - 2.9, .005, fr) + line(R - 4.2, .006, fr);
    vec3 stone = uGround * (.10 + .10 * g.r + .05 * g.b), base = stone * (uFill * .9 + uHorizon * .8 + uKey * .8 * uKeyDir.y + uRim * .25) + stone * lampsOn(r.p, n) * 2. + lampsOn(r.p, n) * .03;
    base *= 1. - .75 * slab; base += lampsIn(r.p, m, .10) * (.2 + .8 * f) + uKey * pow(sat(dot(m, uKeyDir)), 40.) * .35;
    float s = sin(uT * .05), co = cos(uT * .05); vec2 q = abs(mat2(co, -s, s, co) * r.p.xz); if (q.y > q.x) q = q.yx; // a star that turns once in two minutes
    float star = line((q.x * .24 + q.y - .30) * .97, .005, fr) * step(q.x, 1.25) * step(q.y, q.x) , ring = line(R - 1.32, .008, fr) + line(R - 4.62, .012, fr);
    base += (uA * (star + ring) + uB * exp(-abs(R - 4.62) * 9.) * .12 + uA * exp(-abs(R - 1.32) * 7.) * .06) * (.08 + .8 * uGlow);
    c = mix(c, base + clouds(m, r.px + .02) * f * .8, floor_);
  }
  finish(c);
}`;

/** Panes of a geodesic dome; every corner knows its distance to the opposite side, in metres, so the ribs are drawn, not modelled. */
function dome({ THREE, solid }, flash) {
  const ball = new THREE.IcosahedronGeometry(DOME, 1), p = ball.attributes.position, at = [], far = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const area = b.clone().sub(a).cross(c.clone().sub(a)).length(), tri = [[a, b, c], [b, c, a], [c, a, b]].map(([q, o1, o2], j) => [q.x, q.y + 0.9, q.z, ...[0, 1, 2].map((m) => m === j ? area / o1.distanceTo(o2) : 0)]);
    for (const k of clipAbove(tri)) { at.push(k[0], k[1], k[2]); far.push(k[3], k[4], k[5]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aFar', new THREE.Float32BufferAttribute(far, 3)); ball.dispose();
  const mesh = solid(g, /* glsl */`attribute vec3 aFar; varying vec3 vFar, vP; void main(){ vFar = aFar; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, /* glsl */`
    uniform vec4 uFlash[2]; varying vec3 vFar, vP;
    void main(){
      lightTowards(normalize(vP - cameraPosition)); float e = min(vFar.x, min(vFar.y, vFar.z)), fw = fwidth(e); vec3 d = normalize(vP - cameraPosition), n = -normalize(cross(dFdx(vP), dFdy(vP))); if (dot(n, d) > 0.) n = -n;
      float rib = smoothstep(.034 + fw, .034 - fw, e), side = sat(e / .034);
      // rain that runs down outside: beads on slow tracks
      float a = atan(vP.x, vP.z) * 15.915, lane = floor(a), rnd = fract(sin(lane * 91.7) * 437.5), x = fract(a) - .5 + (.05 + .10 * rnd) * sin(vP.y * 2.1 + rnd * 40.) + .03 * sin(vP.y * 9. + rnd * 7.), y = vP.y * (.8 + rnd) + uT * (.10 + .20 * rnd) + rnd * 9.;
      float drop = fract(y), wide = .05 + .05 * rnd, streak = smoothstep(wide, wide * .3, abs(x)) * (smoothstep(.0, .06, drop) * exp(-drop * (5. + 9. * rnd))) * step(.62, rnd) * smoothstep(5.6, 4.4, vP.y);
      vec3 flash = (uFlash[0].w * uFlash[0].xyz + uFlash[1].w * uFlash[1].xyz); float f = pow(1. - sat(-dot(d, n)), 4.);
      vec3 glass = (uHorizon * .5 + uKey * .16 + uKey * .5 * max(dot(d, flash), 0.)) * streak * .55 + (uFill * .10 + uHorizon * .10) * f;
      glass += mix(uKey, uB, .3) * smoothstep(.055, .032, e) * (1. - rib) * .06;
      vec3 metal = uGround * .05 + uFill * .03 + (uKey * .16 * pow(sat(dot(d, uKeyDir)) , 3.) + uRim * .10 * pow(sat(dot(d, uRimDir)), 2.) + uKey * .3 * max(dot(d, flash), 0.)) * smoothstep(.45, 1., side) + lampsOn(vP, n) * .10 * (.4 + side);
      vec3 c = mix(glass, metal, rib); gl_FragColor = linearToOutputTexel(vec4(1. - exp(-max(c, 0.) * uBreath), max(rib, streak * .10))); gl_FragColor.rgb = dither(gl_FragColor.rgb, 1.);
    }`, { uFlash: flash }, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  mesh.renderOrder = -40;
  return mesh;
}

export const place = {
  radius: 3.9, stars: { level: 0 }, motes: { count: 260, box: [26, 13, -4, 6.6], size: [0.007, 0.6, 46, 0.7], wind: [0.9, -8.5, 0.4, 0], look: [0.22, 0.2, 0, 0] },
  rigs: { all: {}, midnight: { horizon: ['#6a2a8a', 0.5], zenith: ['#1a0c34', 0.9] }, neon: { zenith: ['#26084a', 1] }, golden: { horizon: ['#ffa050', 0.95] }, moon: { horizon: ['#7fa8d0', 0.42], zenith: ['#16263e', 0.8] }, stage: { horizon: ['#46324e', 0.4], zenith: ['#120c18', 0.8] }, blacklight: { zenith: ['#0c0238', 1] }, day: { zenith: ['#7f98b4', 0.6], horizon: ['#e4ecf4', 0.6], key: ['#fff1d6', 1.5, -34, 42] } },
  build(kit) {
    const { THREE, screen, random, still } = kit, uFlash = { value: [new THREE.Vector4(0, 0.1, -1, 0), new THREE.Vector4(0, 0.1, 1, 0)] }, object = new THREE.Group();
    const cells = [{ wait: 2.5, age: 99, size: 0 }, { wait: 6, age: 99, size: 0 }];
    object.add(screen(FRAGMENT, { uFlash }), dome(kit, uFlash));
    return { object, update(dt) {
      cells.forEach((c, i) => {
        c.age += dt; c.wait -= dt;
        if (c.wait <= 0) { // the next one, somewhere else: at the soonest three seconds later, so it can never flicker
          const a = (i ? random() * 6.283 : (random() - 0.5) * 2.4), h = 0.05 + random() * 0.14; uFlash.value[i].set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h), 0);
          c.age = 0; c.size = (0.45 + 0.55 * random()) * (still() ? 0.3 : 1); c.wait = 4 + random() * 7;
        }
        const up = Math.min(1, c.age / (still() ? 1.2 : 0.28)); uFlash.value[i].w = c.size * up * up * (3 - 2 * up) * Math.exp(-Math.max(0, c.age - 0.3) * 1.5);
      });
    } };
  }
};
