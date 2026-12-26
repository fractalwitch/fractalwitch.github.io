// Your Room. In a headset that can show it, the real one: nothing of ours is drawn but the paint. On a flat page and
// in a closed headset: a quiet studio, one lamp overhead, a floor that runs up into the wall without an edge.

const FRAGMENT = /* glsl */`
void main(){
  Ray r = look(); vec3 d = r.d, p = r.p; float rim = 6.5, soft = 0., R = length(p.xz);
  // where the sight line leaves the round studio
  float a = dot(d.xz, d.xz), b = dot(cameraPosition.xz, d.xz), t = (-b + sqrt(max(b * b - a * (dot(cameraPosition.xz, cameraPosition.xz) - rim * rim), 0.))) / max(a, 1e-4); vec3 w = cameraPosition + d * t; bool ground = d.y < 0. && w.y < 0.;
  float climb = ground ? smoothstep(rim - 2.6, rim + .9, R) * .5 : .5 + .5 * smoothstep(-.4, 1.9, w.y); if (!ground) p = w;
  vec3 n = normalize(mix(vec3(0., 1., 0.), vec3(-p.x, 0., -p.z) / rim, climb)), m = reflect(d, n); vec4 g = cloth(uNoise, ground ? p.xz : vec2(atan(p.x, p.z) * 3., p.y), .5, ground ? r.lod : 2.);
  float pool = exp(-dot(p.xz, p.xz) * .085) , f = pow(1. - sat(-dot(d, n)), 4.);
  vec3 skin = mix(uGround, vec3(dot(uGround, vec3(.33))), .4) * (.98 + .16 * (g.r - .5) * (1. - climb)) + .02, c = skin * (uFill * .75 + uHorizon * .5 * (1. - climb * .3));
  c += skin * uKey * (pool * 1.5 * (1. - climb) + .16 * exp(-p.y * .55) * climb) + skin * uRim * .22 * sat(dot(n, uRimDir) * .6 + .4) + (uA * sat(.5 + p.x * .1) + uB * sat(.5 - p.x * .1)) * uGlow * .035 * climb * exp(-abs(p.y - .2) * .7);
  c += skin * lampsOn(p, n) * 1.4 + lampsOn(p, n) * .03 + lampsIn(p, m, .30) * (.05 + .3 * f) * (ground ? 1. : .3);
  if (ground) { float fw = length(r.fw), cross_ = (line(p.x, .006, fw) * step(abs(p.z), .16) + line(p.z, .006, fw) * step(abs(p.x), .16)) + line(R - 2.4, .004, fw) * .4; c += cross_ * (uA * uGlow * .10 + uFill * .10); }
  float up = max(d.y, 0.); vec3 lamp = d * (4.6 - cameraPosition.y) / max(d.y, 1e-3) + cameraPosition; float square = max(abs(lamp.x), abs(lamp.z)); // a soft box over your head
  if (d.y > .02) { vec3 dark = uFill * .025 + uHorizon * .02; c = mix(c, dark, smoothstep(2.2, 5.2, w.y)); c += (uKey * .75 + uFill * .3) * (smoothstep(1.06, .94, square) + .06 * exp(-max(square - 1., 0.) * 1.1)); }
  finish(c);
}`;

export const place = {
  radius: 4.5, stars: { level: 0 }, motes: { count: 40, box: [8, 4, 0.1, 0], size: [0.004, 1, 0, 0.5], wind: [0.01, 0.005, 0.01, 0.4], look: [0.25, 0.5, 0.6, 0] },
  rigs: { all: { ground: ['#8a8494', 1] }, stage: { ground: ['#5a5660', 0.8] }, day: { ground: ['#b8bcc0', 0.8], zenith: ['#cfd8e4', 0.6], horizon: ['#e4e8f0', 0.6] } },
  build: ({ screen }) => ({ object: screen(FRAGMENT) })
};
