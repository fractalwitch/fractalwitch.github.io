// 🕷️ What more than one place owns: stars, things that float in the air, beams with their pools, and the dark that a
// change of place breathes through. One draw call each, all of them quads, all moved by the graphics chip.

import { LIGHT, FINISH } from './glsl.js';

const QUAD = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], TWO = [0, 1, 2, 0, 2, 3];

function quads(THREE, count, attributes, quad = QUAD, index = TWO) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(quad, 3)); g.setIndex(index); g.instanceCount = count;
  for (const k of Object.keys(attributes)) g.setAttribute(k, new THREE.InstancedBufferAttribute(attributes[k], attributes[k].length / count));
  return g;
}

/** Light on top of what is there; the alpha of the picture stays as it was. */
export const adding = (THREE) => ({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });

/** Cuts a triangle at the floor and keeps what is above, corners carrying their values along. */
export function clipAbove(tri) {
  const out = [];
  for (let i = 0; i < 3; i++) { const a = tri[i], b = tri[(i + 1) % 3]; if (a[1] >= 0) out.push(a); if ((a[1] >= 0) !== (b[1] >= 0)) { const k = a[1] / (a[1] - b[1]); out.push(a.map((v, j) => v + (b[j] - v) * k)); } }
  const fan = []; for (let i = 1; i + 1 < out.length; i++) fan.push(out[0], out[i], out[i + 1]);
  return fan;
}

/** Stars stand at infinity: only the turn of the head counts, both eyes see the same sky. */
export function makeStars({ THREE, U, random, count }) {
  const dir = new Float32Array(count * 3), look = new Float32Array(count * 4), band = new THREE.Vector3(0.5, 0.62, 0.6).normalize(), v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    // two in five gather along a milky way
    do { v.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1); } while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
    v.normalize(); if (i % 5 < 2) v.addScaledVector(band, -v.dot(band) * (0.72 + random() * 0.25)).normalize();
    v.toArray(dir, i * 3);
    look[i * 4] = Math.pow(random(), 7) + 0.05; look[i * 4 + 1] = random(); look[i * 4 + 2] = random() * 6.283; look[i * 4 + 3] = 0.3 + random() * 1.4;
  }
  const uniforms = { ...U, uStars: { value: 0 }, uPond: { value: 0 }, uHide: { value: new THREE.Vector4(0, 1, 0, 2) } };
  const mesh = new THREE.Mesh(quads(THREE, count, { aDir: dir, aLook: look }), new THREE.ShaderMaterial({ uniforms, ...adding(THREE),
    vertexShader: LIGHT + /* glsl */`
      attribute vec3 aDir; attribute vec4 aLook; uniform float uStars, uPond; uniform vec4 uHide; varying vec2 vAt; varying vec3 vC; varying vec2 vR;
      void main(){
        lightTowards(normalize(aDir)); vec3 d = aDir; float shine = uStars * aLook.x * 3.2; if (uPond < 0.) { d.y = abs(d.y); shine *= smoothstep(.16, .34, d.y); } // uPond: < 0 there is ground, 0 there is nothing below, > 0 water
        // over water every star has a twin below the horizon, a little shaken
        if (uPond > 0.) { bool below = fract(aLook.y * 37.) > .5; d.y = abs(d.y) + .02; shine *= smoothstep(.02, .3, d.y);
          if (below) { float w = uT * .9 + aLook.z; d.y = -d.y; d += vec3(sin(w * 1.3), 1.6 * sin(w), cos(w * .9)) * .006; shine *= uPond * (.75 + .25 * sin(w * 2.1)); } }
        shine *= .78 + .22 * sin(uT * aLook.w + aLook.z);
        if (dot(normalize(d), uHide.xyz) > uHide.w) shine = 0.;
        float size = .0045 + .016 * aLook.x; vR = vec2(.0006 + .0011 * sqrt(aLook.x), size);
        vC = mix(vec3(1.), mix(uA, mix(vec3(1., .72, .5), vec3(.6, .78, 1.), aLook.y), .6), .55) * shine;
        vAt = position.xy * size;
        vec3 p = mat3(viewMatrix) * normalize(d); p.xy += vAt * -p.z; // stretched with the view, so a star is round at its edge too
        gl_Position = shine < .003 ? vec4(2., 2., 2., 1.) : projectionMatrix * vec4(p * 40., 1.);
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_Position.z = 1e-5 * gl_Position.w;
        #else
          gl_Position.z = .99999 * gl_Position.w;
        #endif
      }`,
    fragmentShader: LIGHT + FINISH + /* glsl */`
      varying vec2 vAt; varying vec3 vC; varying vec2 vR;
      void main(){
        float d = length(vAt), px = fwidth(vAt.x) * .8, s = max(vR.x, px), k = vR.x / s;
        finishAdd(vC * (exp(-d * d / (s * s)) * k * k * 2.6 + .0000016 / (d * d + .000006) * smoothstep(1., .2, d / vR.y) * .35));
      }` }));
  mesh.frustumCulled = false; mesh.renderOrder = -60;
  return { mesh, uniforms };
}

/** Dust, spores, mist, embers, rain: points in a box that travels with the player without the points noticing. */
export function makeMotes({ THREE, U, random, count }) {
  const seat = new Float32Array(count * 4), look = new Float32Array(count * 4);
  for (let i = 0; i < count * 4; i++) { seat[i] = random(); look[i] = random(); }
  const uniforms = { ...U, uBox: { value: new THREE.Vector4(12, 5, 0, 0) }, uSize: { value: new THREE.Vector4(0.01, 0, 0, 1) }, uWind: { value: new THREE.Vector4() }, uMote: { value: new THREE.Vector4(1, 0, 0, 0) } };
  const mesh = new THREE.Mesh(quads(THREE, count, { aSeat: seat, aLook: look }), new THREE.ShaderMaterial({ uniforms, ...adding(THREE),
    vertexShader: LIGHT + /* glsl */`
      // uBox: width, height, floor, empty radius round the middle · uSize: size, spread, stretch, softness · uWind: drift per second, wander · uMote: level, how much of colour b, twinkle, only below this height
      attribute vec4 aSeat, aLook; uniform vec4 uBox, uSize, uWind, uMote; varying vec2 vAt; varying vec3 vC;
      void main(){
        vec3 box = vec3(uBox.x, uBox.y, uBox.x), own = aSeat.xyz * box + uWind.xyz * uT * (.6 + .8 * aLook.x);
        own += uWind.w * vec3(sin(uT * .31 + aLook.y * 40.), sin(uT * .23 + aLook.z * 40.), cos(uT * .27 + aLook.w * 40.));
        vec3 lo = vec3(uHead.x, uBox.z, uHead.z) - vec3(.5, 0., .5) * box, p = lo + mod(own - lo, box);
        vec3 rel = (p - lo) / box, edge = smoothstep(vec3(0.), vec3(.12), rel) * smoothstep(vec3(0.), vec3(.12), 1. - rel);
        lightTowards(normalize(p - cameraPosition)); vec3 v = (viewMatrix * vec4(p, 1.)).xyz; float far = -v.z;
        float shine = uMote.x * edge.x * edge.y * edge.z * smoothstep(.25, .9, far) * (1. - uMote.z * (.5 + .5 * sin(uT * (.4 + aLook.x) + aLook.y * 40.)));
        shine *= smoothstep(uBox.w, uBox.w + .4, length(p.xz) + step(uBox.w, 0.)); if (uMote.w > 0.) shine *= smoothstep(uMote.w, uMote.w * .4, p.y);
        if (uBox.w > 0. && p.y < 0.) shine *= step(uBox.w - 1.5, length(mix(cameraPosition.xz, p.xz, cameraPosition.y / max(cameraPosition.y - p.y, 1e-3)))); // not through the floor we stand on
        float size = uSize.x * (1. + uSize.y * (aLook.w * aLook.w * 2. - .5));
        vAt = position.xy;
        vec2 off = position.xy * size;
        if (uSize.z > 0.) { vec3 along = mat3(viewMatrix) * normalize(uWind.xyz); vec2 a = normalize(along.xy + vec2(0., 1e-4)); off = a * position.y * size * uSize.z + vec2(-a.y, a.x) * position.x * size; }
        v.xy += off;
        vec3 c = mix(uA, uB, step(1. - uMote.y, aLook.z)) * uGlow + (uKey + uFill) * .12;
        c += lampsOn(p, vec3(0., 1., 0.)) * .5;
        vC = c * shine * (.4 + aLook.y);
        gl_Position = shine < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * vec4(v, 1.);
      }`,
    fragmentShader: LIGHT + FINISH + /* glsl */`
      uniform vec4 uSize; varying vec2 vAt; varying vec3 vC;
      void main(){ float d = dot(vAt, vAt), e = sat(1. - d); finishAdd(vC * (e * e * uSize.w + exp(-d * 14.) * (1.4 - uSize.w))); }` }));
  mesh.frustumCulled = false; mesh.renderOrder = -20;
  return { mesh, uniforms };
}

const BEAMS = 6;
/** Six shafts of light and the pools they make on the floor. On stage they wander; otherwise they are still rays of the key light. */
export function makeBeams({ THREE, U, random }) {
  const seat = new Float32Array(BEAMS * 4);
  for (let i = 0; i < BEAMS; i++) { seat[i * 4] = i / BEAMS; seat[i * 4 + 1] = random(); seat[i * 4 + 2] = random(); seat[i * 4 + 3] = random(); }
  // two quads in one piece: z = 0 the shaft, z = 1 the pool
  const quad = [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], index = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
  const uniforms = { ...U, uStage: { value: 0 }, uShafts: { value: 0 }, uRoof: { value: 7 } };
  const mesh = new THREE.Mesh(quads(THREE, BEAMS, { aSeat: seat }, quad, index), new THREE.ShaderMaterial({ uniforms, ...adding(THREE),
    vertexShader: LIGHT + /* glsl */`
      attribute vec4 aSeat; uniform float uStage, uShafts, uRoof; varying vec4 vAt; varying vec3 vC; varying vec2 vDust;
      void main(){
        float i = aSeat.x * 6.2832, w = uT * .16; lightTowards(vec3(sin(i), 0., cos(i))); bool stage = uStage > uShafts;
        vec3 foot, top; float wide, power;
        if (stage) {
          foot = vec3(sin(i + sin(w + aSeat.y * 6.) * 1.1), 0., cos(i + sin(w * .8 + aSeat.y * 6.) * 1.1)) * (2.1 + 1.5 * sin(w * 1.3 + aSeat.z * 6.28));
          top = vec3(sin(i * 1.0 + .4) * 4.6, uRoof, cos(i + .4) * 4.6); wide = .50; power = uStage;
          float c = aSeat.x * 6.; vC = c < 1.5 ? uA : c < 3.5 ? uB : c < 4.5 ? vec3(1., .62, .16) : vec3(.85, .9, 1.);
        } else {
          foot = vec3((aSeat.x - .42) * 7.5, 0., (aSeat.z - .62) * 6.) ; top = foot + uKeyDir * (uRoof / max(uKeyDir.y, .25)); wide = .22 + .5 * aSeat.w; power = uShafts * (.75 + .25 * sin(uT * .21 + aSeat.y * 6.28)); vC = uKey * .5;
        }
        vAt = vec4(position, 1.); vDust = vec2(aSeat.y * 7. + uT * .008, position.y * 1.3 - uT * .012);
        vec3 p, axis = normalize(foot - top);
        if (position.z < .5) {
          vec3 at = mix(top, foot, position.y), see = cameraPosition - at, side = cross(axis, see); float s = length(side);
          float w = wide * (stage ? mix(.14, 1.15, position.y) : 1.15); vAt.x *= w; vAt.w = w; // across a cone only metres run straight, so the ratio is taken per pixel
          p = at + side / max(s, 1e-3) * position.x * w;
          vC *= power * .11 * smoothstep(.3, 1.8, s); // looking straight up a shaft its card would be seen edge on
        } else {
          vec2 lean = -axis.xz / max(-axis.y, .25); float far = length(lean); lean = far > .01 ? lean / far : vec2(1., 0.);
          vec2 q = position.x * lean * sqrt(1. + far * far) + position.y * vec2(-lean.y, lean.x);
          p = foot + vec3(q.x, .004 + aSeat.x * .003, q.y) * wide * 1.35; vC *= power * (stage ? .42 : .16);
        }
        gl_Position = power < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: LIGHT + FINISH + /* glsl */`
      varying vec4 vAt; varying vec3 vC; varying vec2 vDust;
      void main(){
        float dust = texture2D(uNoise, vDust * .35 + vAt.xy * vec2(.05, .0)).r, k;
        if (vAt.z < .5) { float x = vAt.x / vAt.w; x *= x; float e = exp(-x * 7.) * sat(1. - x * x); k = e * e * (.45 + .9 * dust) * smoothstep(0., .08, vAt.y) * smoothstep(1., .72, vAt.y) * (.35 + .65 * uHaze) * 1.7; }
        else { float r = dot(vAt.xy, vAt.xy); k = exp(-r * r * 6.) * sat(1. - r) * (.8 + .4 * dust); }
        finishAdd(vC * k);
      }` }));
  mesh.frustumCulled = false; mesh.renderOrder = -15;
  return { mesh, uniforms };
}

/** Black over everything behind the paint, from full to nothing: the way from a place into the real room and back. */
export function makeVeil({ THREE }) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const uniforms = { uVeil: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform float uVeil; void main(){ gl_FragColor = vec4(0., 0., 0., uVeil); }' }));
  mesh.frustumCulled = false; mesh.renderOrder = -100; mesh.visible = false;
  return { mesh, uniforms };
}
