// ♾️ What all shaders of the places share: the light of the rig, the brush lamps, lines that stay lines at any distance,
// and the last step to the screen. Colours are linear until finish().

export const LIGHT = /* glsl */`
uniform float uT, uBreath, uHaze, uGlow, uUv;
uniform vec3 cZenith, cHorizon, cGround, cKey, cRim, cFill, cA, cB, uKeyDir, uRimDir, uHead;
uniform float uSpread, uFine; // uFine: how rich the place may be, 0 to 2. At 0 second looks into glass, mist and hills are left out, at 1 the third ones
uniform vec4 uOrb;
uniform vec3 uLampAt[4], uLampLight[4];
uniform int uLamps;
uniform sampler2D uNoise, uWater;

// The colours of the rig as seen towards d. In most rigs they are the same everywhere; under a drifting spectrum the
// colour wheel turns with the direction as well, so the whole wheel stands round you at once. Every main() starts here.
vec3 uZenith, uHorizon, uGround, uKey, uRim, uFill, uA, uB;
void lightTowards(vec3 d){
  uZenith = cZenith; uHorizon = cHorizon; uGround = cGround; uKey = cKey; uRim = cRim; uFill = cFill; uA = cA; uB = cB;
  if (uSpread <= 0.) return;
  float a = 6.2832 * uSpread * (.24 * d.x + .13 * d.z + .20 * abs(d.y)), c = cos(a), s = sin(a) * .57735, k = (1. - c) / 3.; mat3 h = mat3(c + k, k + s, k - s, k - s, c + k, k + s, k + s, k - s, c + k);
  uZenith = max(h * cZenith, 0.); uHorizon = max(h * cHorizon, 0.); uGround = max(h * cGround, 0.); uKey = max(h * cKey, 0.); uRim = max(h * cRim, 0.); uFill = max(h * cFill, 0.); uA = max(h * cA, 0.); uB = max(h * cB, 0.);
}

float sat(float x){ return clamp(x, 0., 1.); }
vec3 sat(vec3 x){ return clamp(x, 0., 1.); }

// A glowing line at distance d, half as wide as w. fw is what one pixel covers there: thinner than that it gets
// paler instead of thinner, so far lines neither crawl nor sparkle.
float line(float d, float w, float fw){ float s = max(w, fw * .75); d /= s; return exp(-d * d) * w / s; }
float every(float x, float step){ return abs(fract(x / step + .5) - .5) * step; }

// Light from the brushes on a surface...
vec3 lampsOn(vec3 p, vec3 n){
  vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) { if (i >= uLamps) break; vec3 l = uLampAt[i] - p; float d = dot(l, l) + .04; c += uLampLight[i] * max(dot(n, l) / sqrt(d) * .8 + .2, 0.) / d; }
  return c;
}
// ...and their image in a polished one: how close does the mirrored ray pass by the lamp?
vec3 lampsIn(vec3 p, vec3 r, float rough){
  vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) { if (i >= uLamps) break; vec3 l = uLampAt[i] - p; float k = max(dot(l, r), 0.); vec3 q = l - r * k; float s = .035 + rough * k, a = dot(q, q) / (s * s); c += uLampLight[i] * (.16 / (s + .05)) / (1. + a * a); }
  return c;
}

vec3 air(vec3 d){
  float h = max(d.y, 0.), s = max(dot(d, uKeyDir), 0.);
  vec3 c = mix(uZenith, uHorizon, exp(-h * 4.2));
  s *= s; s *= s;
  return c + uKey * uOrb.z * (s * s * .10 + pow(s, 12.) * .25) * (.35 + .65 * exp(-h * 2.));
}
// The moon or the sun itself. px = size of a pixel in radians
vec3 orb(vec3 d, float px){
  float c = dot(d, uKeyDir); if (c < .93) return vec3(0.);
  vec3 off = d - uKeyDir * c; float r = length(off), R = uOrb.x, disc = 1. - smoothstep(R - px, R + px, r);
  vec3 side = normalize(cross(vec3(0., 1., 0.), uKeyDir)); vec2 q = vec2(dot(off, side), off.y) / R;
  float m = texture2D(uNoise, q * .11 + .37).r, face = mix(1., (.42 + .75 * smoothstep(.3, .62, m)) * sqrt(max(1. - dot(q, q) * .55, 0.)), uOrb.w);
  return uKey * uOrb.y * (disc * face * 2.2 + exp(-max(r - R, 0.) * 26.) * .10 + exp(-max(r - R, 0.) * 90.) * .16);
}
`;

export const FINISH = /* glsl */`
float grainAt(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 dither(vec3 c, float lsb){ float g = grainAt(gl_FragCoord.xy); return c + (vec3(g, fract(g + .37), fract(g + .71)) - .5) * (lsb / 255.); }
// Soft shoulder, screen encoding, then a grain below one step of the screen: dark gradients must not show stairs.
void finish(vec3 c){
  gl_FragColor = linearToOutputTexel(vec4(1. - exp(-max(c, 0.) * uBreath), 1.));
  gl_FragColor.rgb = dither(gl_FragColor.rgb, 1.7);
}
// Things that only add light. Alpha is left alone, the headset's compositor may need it.
void finishAdd(vec3 c){
  c = pow(1. - exp(-max(c, 0.) * uBreath), vec3(.55));
  gl_FragColor = vec4(dither(c, 1.) * step(.0015, max(c.r, max(c.g, c.b))), 0.);
}
`;

// One triangle over the whole view; vDir is the true direction of each pixel for whichever eye is drawing.
export const SCREEN = /* glsl */`
varying vec3 vDir;
void main(){
  vec4 v = inverse(projectionMatrix) * vec4(position.xy, .5, 1.);
  vDir = transpose(mat3(viewMatrix)) * (v.xyz / v.w);
  // as far as far goes: solids of the place are drawn first and hide what is behind them before it costs anything
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_Position = vec4(position.xy, 1e-6, 1.);
  #else
    gl_Position = vec4(position.xy, .999999, 1.);
  #endif
}`;

// Where the ray through this pixel meets the floor, and how much floor the pixel covers there. Taken before any
// branch, because derivatives inside one are undefined.
export const SCREEN_IN = /* glsl */`
varying vec3 vDir;
struct Ray { vec3 d; float px; vec3 p; float t; vec2 fw; float lod; };
Ray look(){
  Ray r; r.d = normalize(vDir); lightTowards(r.d); r.px = length(fwidth(r.d)) * .7;
  r.t = cameraPosition.y / max(-r.d.y, 2e-4); r.p = cameraPosition + r.d * r.t; r.p.y = 0.;
  r.fw = vec2(length(vec2(dFdx(r.p.x), dFdy(r.p.x))), length(vec2(dFdx(r.p.z), dFdy(r.p.z))));
  // between the sharp and the blurred axis: all blur kills far detail, all sharp makes it boil
  r.lod = log2(r.t * r.px / pow(max(-r.d.y, .004), .6) * 256.);
  return r;
}
vec4 cloth(sampler2D s, vec2 uv, float scale, float lod){ return textureLod(s, uv * scale, max(lod + log2(scale), 0.)); }
`;
