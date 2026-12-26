// Mirror Lake: black water out to the hills, a moon with its road of light, mist that lies down on both.

/** Hills and their mist, also the far shore of the aurora place. uRidge: height, 0 hills to 1 peaks, snow, seed. */
export const HILLS = /* glsl */`
uniform vec4 uRidge;
float ridge(float turn, float many, float seed){ // round hills or folded peaks, with finer crests riding on them
  vec4 a = textureLod(uNoise, vec2(turn * many + seed, seed * 1.7), 3.), b = textureLod(uNoise, vec2(turn * many * 5. - seed, seed * 2.3), 1.);
  return smoothstep(.22, .95, mix(a.r, a.b, uRidge.y)) + (mix(b.r, b.b, uRidge.y) - .5) * mix(.10, .30, uRidge.y);
}
vec3 hills(vec3 c, vec3 d, float px){
  if (d.y > uRidge.x * 1.3) return c;
  float turn = atan(d.x, -d.z) / 6.2832, e = px * 1.2, sun = pow(sat(dot(d, uKeyDir)), 4.);
  vec3 mist = mix(uHorizon, uFill, .25) * (.75 + .45 * uHaze) + uKey * .10 * sun;
  for (int i = 0; i < 3; i++) { if (float(i) > uFine) break;
    float k = float(i), h = uRidge.x * (1. - k * .33) * (.10 + ridge(turn, 2. + k, uRidge.w + k * .31)), in_ = smoothstep(h + e, h - e, d.y); if (in_ <= 0.) continue;
    float up = sat(d.y / max(h, .003)); vec4 skin = textureLod(uNoise, vec2(turn * 26. + d.y * 3.5 * (1. - 2. * mod(k, 2.)), d.y * 5. + k * .3), clamp(log2(px * 2600.), 0., 3.));
    vec3 rock = mix(uZenith * .12 + uFill * .02, mist, .34 - k * .17);
    float snow = uRidge.z * smoothstep(.50, .80, skin.b * .62 + up * .42); rock = mix(rock, (uKey * .30 + uFill * .45 + uHorizon * .25) * (.35 + .5 * smoothstep(.35, .7, skin.g)), snow * (.75 - .2 * k));
    rock += uKey * .03 * exp(-(1. - up) * 14.) * (.4 + 6. * sun); // the crest catches the light behind it
    rock = mix(rock, mist * (1.05 - k * .10), exp(-up * (2.4 + k * .9)) * (.60 + .40 * uHaze)); c = mix(c, rock, in_);
  }
  return c;
}`;

const FRAGMENT = HILLS + /* glsl */`
vec3 above(vec3 d, float px, float moon){
  vec3 c = air(d);
  if (moon <= 0. && uFine < .5) return c; // the water gives back the sky without its small things
  vec2 q = d.xz / (d.y + .16); float path = dot(d, vec3(.52, .60, -.61)); c += (uFill * .7 + uKey * .12 + uB * .06 * uGlow) * exp(-path * path * 14.) * (.10 + .9 * pow(textureLod(uNoise, d.xy * .5 + .2, 0.).r, 2.)) * smoothstep(.05, .4, d.y) * min(uOrb.w + .2, 1.); // milky way
  float w = textureLod(uNoise, q * .055 + uT * .0007, 1.5).r, s = textureLod(uNoise, q * vec2(.16, .05) + w * .3, 1.5).g;
  float cloud = smoothstep(.45, .85, w * .55 + s * .5) * smoothstep(.02, .25, d.y) * smoothstep(1., .45, d.y);
  c = mix(c, uHorizon * .55 + uFill * .12 + uKey * (.05 + .32 * pow(sat(dot(d, uKeyDir)), 14.)), cloud * .55);
  if (moon > 0.) c += orb(d, px) * moon * (1. - cloud * .55);
  return moon <= 0. && uFine < 1.5 ? c : hills(c, d, px);
}
void main(){
  Ray r = look(); vec3 d = r.d, c;
  if (d.y >= 0.) c = above(d, r.px, 1.);
  else {
    float t = r.t; vec2 p = r.p.xz, feet = p - uHead.xz; float calm = 1. / (1. + t * .035), near = length(feet);
    vec2 s = cloth(uWater, p + uT * vec2(.045, .02), .085, r.lod).rg * .017 + cloth(uWater, p.yx - uT * vec2(.03, .06), .31, r.lod).ba * .013;
    s += normalize(feet + 1e-4) * cos(near * 7. - uT * 1.7) * exp(-near * 1.0) * .024; // you are standing on it
    vec3 n = normalize(vec3(-s.x * calm, 1., -s.y * calm)), m = reflect(d, n); m.y = abs(m.y) + .001;
    float f = .16 + .84 * pow(1. - sat(-dot(d, n)), 3.);
    vec3 body = uGround * .10 + uZenith * .16;
    c = mix(body, above(m, r.px + .004, 0.), f);
    float glint = sat(dot(m, uKeyDir)), road = pow(glint, 900.) * 3.2 + pow(glint, 110.) * .55 + pow(glint, 14.) * .06;
    vec2 to = normalize(uKeyDir.xz); float lane = dot(normalize(d.xz), to), flash = smoothstep(.55, 2.2, dot(cloth(uWater, p + uT * vec2(.05, .11), .23, max(r.lod - 1.5, 0.)).ba, to) + .4 * dot(s, to) * 40.); // far off the road is only sparks, thrown up by single waves
    road += (pow(sat(lane), 260.) * 1.1 * flash + pow(sat(lane), 40.) * .10) * smoothstep(-uKeyDir.y - .02, -.02, d.y);
    c += uKey * uOrb.y * road * (.35 + .65 * f) * .9;
    vec4 drift = cloth(uNoise, p + s * 6., .12, r.lod); float spark = textureLod(uNoise, p * 1.7, max(r.lod - 1., 0.)).a, stir = pow(sat(cos(near * 7. - uT * 1.7 + drift.r * 9.)), 5.) * exp(-near * .8) * smoothstep(.35, .75, drift.g), swarm = smoothstep(.50, 1.0, drift.b) * exp(-near * .16);
    c += mix(uA, uB, drift.r) * uGlow * ((stir * .8 + swarm * swarm * .55) * smoothstep(.62, .95, spark) + stir * .05 + swarm * swarm * .05); // what lives in the water lights up where it is moved
    c += lampsIn(r.p, m, .07) * (.35 + .65 * f) + lampsOn(r.p, n) * vec3(.018, .02, .03);
    float bank = cloth(uNoise, p + uT * vec2(.11, .03), .013, r.lod).r, fog = (1. - exp(-max(t - 5., 0.) * (.004 + .020 * uHaze * uHaze + .012 * smoothstep(.45, .8, bank)))) * .92;
    c = mix(c, (mix(uHorizon, uFill, .25) * (.65 + .5 * uHaze) + uKey * .09 * pow(glint, 8.)) * 1.02, fog * smoothstep(-.0, -.02, d.y + .0) );
  }
  // where water and hills meet there is only mist
  c = mix(c, (mix(uHorizon, uFill, .25) + uKey * .10 * pow(sat(dot(normalize(vec3(d.x, uKeyDir.y, d.z)), uKeyDir)), 8.)) * (.6 + .55 * uHaze), exp(-abs(d.y) * mix(60., 17., uHaze)) * (.62 + .33 * uHaze));
  finish(c);
}`;

export const place = {
  radius: 12, stars: { level: 0.9, pond: 0.55 }, motes: { count: 80, box: [12, 3.5, 0, 0], size: [0.006, 1, 0, 0.6], wind: [0.03, 0.01, 0.015, 0.5], look: [0.6, 0.3, 0.8, 0] },
  rigs: { midnight: { orb: [3.4, 1.05, 0.5, 1], key: ['#a894ff', 0.7, 13, 17] }, moon: { key: ['#cfe2ff', 1.25, 13, 21], orb: [3.8, 1.3, 0.7, 1] }, spectrum: { key: ['#ffd24a', 1.1, 18, 20] }, blacklight: { key: ['#5a22ff', 1.1, 14, 30] }, stage: { key: ['#ffe6d2', 0.5, 14, 26] }, day: { key: ['#fff1d6', 1.7, 26, 24], horizon: ['#cfe4f4', 0.55] }, neon: { key: ['#25d9ff', 1, -16, 17] }, golden: { key: ['#ffb45a', 2.1, 14, 7.5] } },
  build: ({ THREE, screen }) => ({ object: screen(FRAGMENT, { uRidge: { value: new THREE.Vector4(0.19, 0.45, 0.12, 0.13) } }) })
};
