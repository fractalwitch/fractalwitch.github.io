// The Void: a disc of black glass in the middle of everything. A ringed world hangs beside it, its night side to you.

const FRAGMENT = /* glsl */`
uniform vec4 uWorld;

vec4 all3(vec3 d, float s, vec3 o){
  vec3 w = d * d; w *= w * w; w /= w.x + w.y + w.z;
  return texture2D(uNoise, d.yz * s + o.xy) * w.x + texture2D(uNoise, d.zx * s + o.yz) * w.y + texture2D(uNoise, d.xy * s + o.zx) * w.z;
}
vec3 nebula(vec3 d){
  float slow = uT * .0011;
  vec4 n = all3(d, .31, vec3(.13, .57, .29) + slow), m = uFine < .5 ? n.barg : all3(d, .83, vec3(n.r * .22 - slow * 2., n.g * .22, n.b * .14));
  float path = dot(d, normalize(vec3(.5, .62, .6))), milk = exp(-path * path * 7.);
  float gas = smoothstep(.42, .86, n.r * .62 + m.r * .42 + milk * .13), veil = smoothstep(.45, .9, n.g * .7 + m.g * .35), dark = smoothstep(.5, .82, m.b * .6 + n.b * .5);
  vec3 c = mix(uZenith, uHorizon, .10 + .22 * milk) * .55;
  c += mix(uHorizon, uB, .45 + .4 * m.g) * gas * gas * (.34 + .5 * uHaze) * (1. - .75 * dark);
  c += mix(uA, uZenith * 2., .35) * veil * veil * gas * .34 * (.6 + uHaze);
  c += (uFill + uKey * .12) * milk * (.07 + .22 * m.r * m.r) * (1. - .7 * dark);
  return c;
}
// uWorld: where it hangs, and the sine of its size
vec4 world(vec3 d, float px){
  float R = uWorld.w, c = dot(d, uWorld.xyz); vec3 off = d - uWorld.xyz * c; float m = length(off) / R; if (c < 0. || m > 3.) return vec4(0.);
  vec3 sun = normalize(uWorld.xyz * .62 + vec3(.62, .5, .1)), up = normalize(vec3(-.30, .92, .24)), glow = mix(uKey, uA, .35) + uFill * .3;
  float body = 1. - smoothstep(1. - px / R, 1. + px / R, m); vec3 n = off / R - uWorld.xyz * sqrt(max(1. - m * m, 0.));
  float day = dot(n, sun), bands = texture2D(uNoise, vec2(dot(n, up) * .9, dot(n, vec3(.3)) * .06)).r;
  vec3 col = glow * (smoothstep(-.12, .8, day) * (.35 + .9 * bands) + pow(sat(m), 14.) * smoothstep(-.45, .5, day) * 1.4) * 1.1 + uZenith * .25;
  vec4 o = vec4(col * body, body);
  float edge = dot(normalize(off + 1e-5), sun); // air scatters past the limb
  o.rgb += (1. - body) * glow * exp(-(m - 1.) * 15.) * smoothstep(-.5, .9, edge) * .75;
  float dn = dot(d, up), t = dot(uWorld.xyz, up) / dn; vec3 q = d * t - uWorld.xyz; float r = length(q) / R;
  if (t > 0. && r > 1.25 && r < 2.35 && (m > 1. || t < c)) {
    float g = texture2D(uNoise, vec2(r * 1.05, .31)).r * .7 + texture2D(uNoise, vec2(r * 3.1, .77)).r * .5, ring = smoothstep(1.25, 1.36, r) * smoothstep(2.35, 2.2, r) * (1. - .85 * smoothstep(.035, .02, abs(r - 1.86)));
    vec3 lit = q - sun * dot(q, sun); float shade = dot(q, sun) < 0. && length(lit) < R ? .06 : 1.; // the world's shadow lies across them
    ring *= sat(g * 1.5 - .25) * shade; o.rgb = mix(o.rgb, (mix(glow, uB, .3) * .85 + uFill * .1) * ring, ring * .75); o.a = max(o.a, ring * .7);
  }
  return o;
}
void main(){
  Ray r = look(); vec3 d = r.d, c, down = vec3(0.); float glass = 0., R = length(r.p.xz), fr = length(r.fw);
  if (d.y < 0. && R < 5.4) { glass = smoothstep(5.2 + fr, 5.2 - fr, R); if (R < 5.2) d.y = -d.y; }
  vec4 w = world(d, r.px); c = nebula(d) * (1. - w.a) + w.rgb;
  if (glass > 0.) {
    vec2 slope = (cloth(uNoise, r.p.xz, .35, r.lod).rg - .5) * .02; vec3 up = vec3(0., 1., 0.), n = normalize(vec3(slope.x, 1., slope.y)), m = reflect(r.d, n);
    float f = pow(1. + r.d.y, 4.); c *= .10 + .75 * f;
    float ang = atan(r.p.x, r.p.z), tick = every(ang, 6.2832 / 72.) * R, big = every(ang, 6.2832 / 12.) * R;
    float band = smoothstep(2.86, 2.9, R) * smoothstep(3.14, 3.1, R);
    vec3 l = uA * (line(R - 3., .010, fr) * 1.5 + line(R - 1.2, .004, fr) * .35 + line(R - 4.4, .004, fr) * .35 + line(tick, .004, fr) * band * .55 + line(big, .006, fr) * smoothstep(3.1, 3.14, R) * smoothstep(4.4, 4.36, R) * .3);
    l += mix(uA, uB, .6) * exp(-abs(R - 3.) * 2.6) * .10 + uB * (line(R - 5.17, .014, fr) * 2. + exp(-(5.2 - R) * 5.) * .22);
    float pulse = exp(-pow(fract(R * .12 - uT * .035) - .5, 2.) * 90.); l *= .75 + .7 * pulse;
    c += l * (uGlow * .8 + .12) + lampsOn(r.p, up) * vec3(.05, .045, .06) + lampsIn(r.p, m, .10) * (.25 + .75 * f) + uKey * pow(sat(dot(m, uKeyDir)), 60.) * .12;
  } else if (r.d.y < 0.) c += uB * exp(-abs(R - 5.2) * 3.5) * .10 * uGlow * step(5.2, R);
  finish(c);
}`;

export const place = {
  radius: 4.6, stars: { level: 1 }, motes: { count: 90, box: [11, 5, -1, 0], size: [0.007, 1, 0, 0.6], wind: [0.02, 0.012, 0.01, 0.35], look: [0.5, 0.4, 0.5, 0] },
  rigs: { day: { zenith: ['#5a6fc8', 0.55], horizon: ['#e6c4ee', 0.6], a: '#fff0fb', b: '#ff9ed0', glow: 0.7 }, golden: { horizon: ['#ff8a4a', 0.6] }, stage: { horizon: ['#3a2a4c', 0.45] } },
  build({ THREE, screen }) {
    const at = new THREE.Vector3(-0.62, 0.30, -0.86).normalize(), size = 0.235;
    return { object: screen(FRAGMENT, { uWorld: { value: new THREE.Vector4(at.x, at.y, at.z, size) } }), hide: new THREE.Vector4(at.x, at.y, at.z, Math.cos(Math.asin(size))) }; // no stars through the world
  }
};
