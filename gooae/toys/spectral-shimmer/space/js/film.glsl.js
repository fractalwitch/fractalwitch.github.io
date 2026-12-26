// 🔥 The two shaders of film.js. One vertex shader for all media, one short fragment shader per medium (#define MEDIUM).
// A piece of light is four texels of a uint texture and a quad without attributes: gl_VertexID says which piece and corner.
// Below them the small textures the media read from.

export const PER_ROW = 256;           // pieces in one row of the texture, four texels each
export const TICKS = 2 ** 20;         // steps of one trail life; ages are whole-number differences, so hours of running cost no precision
export const GONE = 1.6;              // trail lives after which nothing is left
export const MEDIA = Object.freeze({ light: 0, ink: 1, film: 2, foil: 3, membrane: 4, smoke: 5, glyph: 6 });
// what the low bits of a piece's last word mean; the twelve above them are its stroke, the upper sixteen its seed
export const BIT = Object.freeze({ joinA: 1, joinB: 2, spark: 4, white: 8 });

export const VERT = `
precision highp float;
precision highp int;
precision highp usampler2D;
uniform mat4 modelViewMatrix, modelMatrix, viewMatrix, projectionMatrix;
uniform usampler2D uLight;
uniform ivec4 uRing;     // first slot, pieces in the ring, slots in the ring, first live slot
uniform uint uTau;
uniform vec2 uEdge;      // the oldest light gives way to new light: where it has gone entirely, 1 / how many pieces that takes
uniform vec4 uGone[4];   // undone and cleared light on its way out: from, to, strength, and which stroke (0 = all)
uniform vec4 uShape;     // thin, drift, cool, shatter: how much of each
uniform vec3 uUp;        // the world's up, in the painting's own space
uniform float uTime, uPixel, uCell, uShimmer, uThermal, uLevel;
uniform vec4 uPen;       // half extent in line widths, prism offset, glow radius, glow strength
uniform vec4 uCopy;      // tint, dim
uniform vec4 uClip[4];

out vec4 vQ;             // across, past the start, past the end (see vWide), how far shattered
out vec4 vBody;          // colour, white heart (or, for ink, its cover)
out highp vec4 vClip;    // pixels inside the pane of a hand mirror
out vec4 vEdge;          // pixels inside the lines that halve the corners at both ends, one pixel (see vWide), age
out float vWide;         // the line's width, in the piece's own unit like the lengths above. Divided only in the fragment: on a tapering quad a quotient would bend
out highp vec4 vS;       // along and across in cells, along in metres, hue
flat out vec2 vPiece;    // seed, 1 for a spark
#if MEDIUM == 0
out vec3 vPlus, vMinus;
#elif MEDIUM == 2 || MEDIUM == 3 || MEDIUM == 4
out vec4 vLit;
#endif
const float TICK = 1. / ${TICKS}.;
vec3 unoct(uint u) {
  vec2 e = unpackSnorm2x16(u); vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.);
  n.xy += vec2(n.x >= 0. ? -t : t, n.y >= 0. ? -t : t); return normalize(n);
}
vec3 hash3(float n) { return fract(sin(vec3(n, n + 1.7, n + 3.1) * vec3(127.1, 311.7, 74.7)) * 43758.5453); }
vec3 hsl(float h, float s, float l) {
  vec3 k = clamp(abs(fract(h / 360. + vec3(0., 2. / 3., 1. / 3.)) * 6. - 3.) - 1., 0., 1.);
  return l + s * (k - .5) * (1. - abs(2. * l - 1.));
}
vec3 paint(float h) {
  if (uThermal > .5) { float t = fract(h / 360.); return hsl(t * 55., 1., .45 + t * .35); }
  return hsl(h, 1., .6);
}
// where smoke goes: a slow field that depends on place and age only, so neighbours stay joined
vec3 wander(vec3 p, float a) {
  vec3 f = vec3(sin(p.y * 5.1 + p.z * 3.3 + 1.7 * a), .5 * sin(p.x * 4.3 - p.z * 4.7 + a), sin(p.x * 3.9 + p.y * 4.5 - 1.3 * a))
    + .45 * vec3(sin(p.z * 11.3 - p.y * 9.1 + 2.3 * a), sin(p.x * 12.7 + 1.9 * a), sin(p.y * 10.9 + p.x * 8.3 - 2.1 * a));
  return uUp * .3 * a + f * .12 * a * sqrt(a);
}

// One end of a piece as this eye sees it. A joint is cut along the line that halves the corner, and both pieces work out the same
// line: the next piece's direction is our own, mirrored in the joint's. So bends neither gap nor glow, from wherever they are seen.
struct End { vec3 at, eye, across, ahead, cut; float lean, mode; };   // mode 0 round end, 1 the quads share the line, 2 the fragments are cut along it
vec3 side(vec3 d, vec3 eye, float mirrored, out float slant) {
  vec3 s = cross(d, eye); slant = length(s);
  return (slant < 1e-3 ? normalize(cross(eye, vec3(.43, .9, .08))) : s / slant) * mirrored;
}
// which way a line that ran along d runs now that the smoke has bent it
vec3 bent(vec3 J, vec3 d, float a, float drift) { return normalize(d * .004 + (wander(J + d * .004, a) - wander(J, a)) * drift); }
End look(vec3 J, vec3 now, bool joined, uint t, vec3 d, vec3 dv, float a, float drift, mat3 turn, float mirrored, out float slant) {
  End e; e.at = (modelViewMatrix * vec4(now, 1.)).xyz; e.eye = -normalize(e.at);
  e.across = e.cut = side(dv, e.eye, mirrored, slant); e.ahead = cross(e.eye, e.across) * mirrored; e.lean = e.mode = 0.;
  if (joined) {
    vec3 T = unoct(t), n = 2. * dot(T, d) * T - d; float s1, s2;
    if (drift * a > 0.) { d = bent(J, d, a, drift); n = bent(J, n, a, drift); }
    vec3 mine = side(turn * d, e.eye, mirrored, s1), next = side(turn * n, e.eye, mirrored, s2); if (s2 < 1e-3) next = mine; if (s1 < 1e-3) mine = next;
    float c = dot(mine, next); e.mode = c > -.1 ? 1. : c > -.95 ? 2. : 0.;
    if (e.mode > 0.) { e.cut = normalize(mine + next); e.lean = dot(e.cut, e.ahead) / max(dot(e.cut, e.across), .3); }
  }
  return e;
}

void main() {
  int i = gl_VertexID >> 2;
  bool end = (gl_VertexID & 2) != 0, live = i >= uRing.y;
  float hand = (gl_VertexID & 1) != 0 ? 1. : -1., fore = end ? 1. : -1.;
  int slot = live ? uRing.w + i - uRing.y : (uRing.x + i) % uRing.z;
  ivec2 at = ivec2((slot % ${PER_ROW}) * 4, slot / ${PER_ROW});
  uvec4 dA = texelFetch(uLight, at, 0), dB = texelFetch(uLight, at + ivec2(1, 0), 0), dL = texelFetch(uLight, at + ivec2(2, 0), 0), dJ = texelFetch(uLight, at + ivec2(3, 0), 0);

  float gain = 1., young = 0., age = 0.;
  if (!live) {
    young = float(uTau - dB.w) * TICK; age = end ? young : float(uTau - dA.w) * TICK;
    gain = smoothstep(0., 1., (float(i) - uEdge.x) * uEdge.y);
    for (int g = 0; g < 4; g++) if (float(i) >= uGone[g].x && float(i) < uGone[g].y && (uGone[g].w == 0. || uGone[g].w == float((dL.w >> 4) & 4095u))) gain *= uGone[g].z;
  }
  vec4 al = vec4((uvec4(dL.z) >> uvec4(0u, 8u, 16u, 24u)) & 255u) / 255.;
  gl_Position = vec4(2., 2., 2., 1.);
  // light that shrinks, glows or glitters can be brighter while it goes
  float fade = 1.9 * uShape.x + .8 * uShape.z + 1.5 * uShape.w - 3.;
#if MEDIUM == 4
  fade = 0.;
#endif
  // Nothing to see here. Always asked of the whole piece: a quad must never lose only some of its corners
  if (young >= ${GONE} || gain * max(al.x, al.y) * uCopy.a * exp(fade * young) < .003) return;

  uint bits = dL.w; float seed = float(bits >> 16) / 65535.; bool spark = (bits & ${BIT.spark}u) != 0u, white = (bits & ${BIT.white}u) != 0u;
  vec2 wide = unpackHalf2x16(dL.x), hues = unpackHalf2x16(dL.y);
  hues.y = hues.x + mod(hues.y - hues.x + 180., 360.) - 180.;
  vec3 a = uintBitsToFloat(dA.xyz), b = uintBitsToFloat(dB.xyz), D = b - a;
  float len = length(D), run = uintBitsToFloat(dJ.z) + (end ? len : 0.);
  bool dot0 = len < 1e-5;

  // how it goes: the light that is left, and what each trail shape makes of it
  float thin = uShape.x, drift = uShape.y, cool = uShape.z, shat = uShape.w * smoothstep(.04, .5, age);
#if MEDIUM == 5
  drift = max(drift, .8);
#endif
  float left = exp(fade * age) * (1. - smoothstep(1.15, ${GONE}, age)), w = end ? wide.y : wide.x;
  w *= mix(1., exp(-1.9 * age), thin);
#if MEDIUM == 5
  float puff = 1. + 1.1 * drift * age;          // fog starts wide: any wider and it would fill the headset with empty pixels
#else
  float puff = 1. + 1.9 * drift * age;
#endif
  w *= puff; left /= pow(puff, .55);
#if MEDIUM == 4
  w *= 1. - .93 * smoothstep(.3, 1.45, age);   // solid light can not fade, so it wastes away
  left = 1. - smoothstep(1.3, ${GONE}, age);
#endif
  float lum = (end ? al.y : al.x) * gain * left * uLevel;
  float ageA = live ? 0. : float(uTau - dA.w) * TICK; vec3 a1 = a, b1 = b;
  if (drift > 0. && !live) { a1 += wander(a, ageA) * drift; b1 += wander(b, young) * drift; }
  vec3 J = end ? b1 : a1, D1 = b1 - a1; float len1 = max(length(D1), 1e-6);
  if (shat > 0.) {
    vec3 r = hash3(seed * 91.7 + 1.) * 2. - 1.; float t = max(young - .04, 0.);
    J = mix(J, (a1 + b1) * .5, .5 * shat) + shat * (r * .32 * t - uUp * .16 * t * t);
    w *= 1. - .2 * shat;
  }

  // the quad: a ribbon that faces this eye
  float scale = length(modelMatrix[0].xyz);
  mat3 turn = mat3(modelViewMatrix) / scale;
  float mirrored = dot(cross(turn[0], turn[1]), turn[2]) < 0. ? -1. : 1., slantA, slantB;
  vec3 V = (modelViewMatrix * vec4(J, 1.)).xyz, dv = dot0 ? vec3(1., 0., 0.) : turn * (D1 / len1); float far = length(V);
  vec3 d = D / max(len, 1e-6);
  End A = look(a, a1, (bits & ${BIT.joinA}u) != 0u, dJ.x, d, dv, ageA, drift, turn, mirrored, slantA), B = look(b, b1, (bits & ${BIT.joinB}u) != 0u, dJ.y, d, dv, young, drift, turn, mirrored, slantB);
  End E = A; if (end) E = B;
  if (max(length(A.at), length(B.at)) < .05) return;   // light right at the eye: it would only fill the view with empty pixels
  vec3 so = E.across, ahead = E.ahead, eye = E.eye; float L = len1 * scale * .5 * (slantA + slantB);

  float px = uPixel * max(-V.z, .01), real = w * scale; w = max(real, 1.5 * px); lum *= min(real / w, 1.) * smoothstep(.05, .2, far);
  float reach = uPen.x;
#if MEDIUM == 5
  if (spark) reach = 1.7;
#elif MEDIUM == 6
  reach = spark ? 1. : max(uCell * scale * .5 / w, 1.15);
#else
#if MEDIUM == 0
  // the glow draws in as light fades: nobody sees the wide one any more, and its empty pixels are what a headset pays for
  float halo = mix(min(uPen.z, 1.1), uPen.z, smoothstep(.03, .4, lum * uCopy.a)); reach = min(reach, max(halo, uPen.y > .02 ? uPen.y + .46 : .74));
#endif
  if (spark) reach = 1.;
#endif
  float R = reach * w, Rm = reach * max(wide.x, wide.y) * scale;
  // on the inside of a bend tighter than the ribbon is wide the two cutting lines meet: the quad ends there instead of folding over
  float open = (A.mode == 1. ? 0. : Rm) + (B.mode == 1. ? 0. : Rm), close = ((A.mode == 1. ? A.lean : 0.) - (B.mode == 1. ? B.lean : 0.)) * hand;
  float strip = E.mode == 1. ? 1. - shat : 0., inner = close > 1e-4 ? min(R, (L + open) / close) : R;
  if (end && A.mode == 0.) strip *= smoothstep(.02, .12, slantB);   // a stroke seen end-on is still a round dot
  vec3 off = mix(so * hand * R + ahead * fore * R, E.cut * hand * inner / max(dot(E.cut, so), .3), strip);
  L *= 1. - .5 * shat; float x = dot(off, ahead), y = dot(off, so);
  float unit = max(max(wide.x, wide.y) * scale, 1e-4);
  vQ = vec4(vec3(y, end ? L + x : x, end ? -x : L - x) / unit, shat); vWide = w / unit;
  vS = vec4((run * scale + x) / (uCell * scale), y / (uCell * scale), run * scale + x, 0.);
  if (spark) vS.xy = vec2(x, y) / (2. * w) + .5;
  vPiece = vec2(seed, spark ? 1. : 0.);
  gl_Position = projectionMatrix * vec4(V + off, 1.);

  vEdge = vec4(1e3, 1e3, px / unit, age);
  if (shat < .5) {
    if (A.mode == 2.) vEdge.x = dot(E.at + off - A.at, cross(A.eye, A.cut) * mirrored) / (uPixel * max(-A.at.z, .01)) + .5;
    if (B.mode == 2.) vEdge.y = .5 - dot(E.at + off - B.at, cross(B.eye, B.cut) * mirrored) / (uPixel * max(-B.at.z, .01));
  }
  vec4 world = modelMatrix * vec4(J, 1.); world.xyz += transpose(mat3(viewMatrix)) * off;
  vClip = vec4(dot(uClip[0], world), dot(uClip[1], world), dot(uClip[2], world), dot(uClip[3], world)) / px + .5;

  // colour
  float hue = end ? hues.y : hues.x, core = end ? al.w : al.z;
  vec3 col = white ? vec3(1.) : paint(hue);
  float hot = cool * (1. - smoothstep(0., .22, age)), ember = cool * smoothstep(.25, .8, age);
  vec3 glowing = mix(vec3(1., .3, .06), vec3(.75, .05, .03), smoothstep(.7, 1.2, age));
  col = mix(mix(col, vec3(1., .97, .9), hot * .85), glowing, ember); core = mix(core, 1., hot) * (1. - ember) * (1. - .7 * drift * smoothstep(0., .3, age));
  lum *= 1. + uShimmer * sin(run * 23. - uTime * 3.7 + seed * .6);
#if MEDIUM == 0
  vS.w = halo;
#elif MEDIUM == 6
  vS.w = uCell * scale / w;
#else
  vS.w = white ? -1. : hue / 360. + 9.;   // positive and unwrapped: a stroke through red must not run back through the whole rainbow
#endif
#if MEDIUM == 0
  vBody = vec4(col, core) * lum; vBody.rgb *= uCopy.rgb * uCopy.a; vBody.a *= uCopy.a;
  float keep = white ? 1. : max(ember, hot * .7);
  vPlus = mix(paint(hue - 55.), col, keep) * uCopy.rgb * lum * uCopy.a;
  vMinus = mix(paint(hue + 55.), col, keep) * uCopy.rgb * lum * uCopy.a;
#elif MEDIUM == 1
  // pigment: the hue sunk into the indigo of the notebook's pen
  vec3 pig = white ? vec3(.12, .11, .28) : mix(hsl(hue, .85, .27), vec3(.12, .11, .28), .3);
  vBody = vec4(mix(pig, vec3(.55, .2, .06), ember) * mix(vec3(1.), uCopy.rgb, .5), clamp(lum * uCopy.a * 1.5, 0., 1.));
#elif MEDIUM == 4
  vBody = vec4(col * uCopy.rgb * exp(-.8 * age), clamp(lum * 1.4, 0., 1.) * uCopy.a);
  vec3 key = mat3(viewMatrix) * normalize(vec3(.35, .8, .45)), H = normalize(key + eye);
  vLit = vec4(dot(so, key), dot(eye, key), dot(so, H), dot(eye, H));
#else
  vBody = vec4(col, core) * lum; vBody.rgb *= uCopy.rgb * uCopy.a; vBody.a *= uCopy.a;
#endif
#if MEDIUM == 2 || MEDIUM == 3
  // A sheet needs a face: it turns slowly along the stroke, so the angle to the eye runs through the whole band. It leans on the stroke's
  // direction but is not built from it: a frame round the stroke would have to flip somewhere, and there the colour would break
  bool bound = (bits & (end ? ${BIT.joinB}u : ${BIT.joinA}u)) != 0u;
  vec3 lean = bound ? unoct(end ? dJ.y : dJ.x) : dot0 ? vec3(0.) : d, U = vec3(.84, .36, .41), W = vec3(-.21, .91, -.36); lean *= .5;
  float roll = run * 2.6 + .25 * sin(uTime * .5 + run * 9.);
  vLit = vec4(turn * normalize(cos(roll) * U + sin(roll) * W + lean), 0.); vLit.x = dot(vLit.xyz, eye); vLit.y = dot(turn * normalize(U + lean), eye); vLit.z = dot(turn * normalize(W + lean), eye);
#endif
}
`;

export const FRAG = `
precision mediump float;
precision mediump sampler2D;
in vec4 vQ, vBody, vEdge;
in highp vec4 vClip;               // without a hand mirror this is a million: too much for a 16-bit float
in float vWide;
in highp vec4 vS;
flat in vec2 vPiece;
#if MEDIUM == 0
in vec3 vPlus, vMinus;
#elif MEDIUM == 2 || MEDIUM == 3 || MEDIUM == 4
in vec4 vLit;
#endif
uniform highp vec4 uPen, uCopy;
uniform float uVeil;               // how much of what lies behind the light it hides: a little keeps colour from burning out
uniform float uBeat;               // fraction of a slow clock, small enough for mediump
uniform sampler2D uNoise, uThin, uThrough, uBack, uAtlas;
uniform highp float uTime;
layout(location = 0) out vec4 o;
const float TAU = 6.2831853;
float bell(float t) { t = max(1. - t * t, 0.); return t * t; }
float hash(highp vec2 p) { highp vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  float y = vQ.x / vWide, e = max(max(-vQ.y, -vQ.z), 0.) / vWide, r = length(vec2(y, e)), px = vEdge.z / vWide, spark = vPiece.y;   // in line widths
  float on = clamp(min(min(vClip.x, vClip.y), min(vClip.z, vClip.w)), 0., 1.) * clamp(vEdge.x, 0., 1.) * clamp(vEdge.y, 0., 1.);
  if (vQ.w > 0.) {
    // shattering: the ribbon is grains that wink out one after another; a few flare as they go
    highp vec2 q = vec2(vS.z * 210., y * 2.4) + vPiece.x * 77., g = floor(q); float n = hash(g), k = vQ.w;
    vec2 f = q - g - .5 + .55 * (vec2(fract(n * 91.), fract(n * 57.)) - .5);
    float grain = step(n, 1.02 - k * .7) * bell(length(f) * (1.4 + 1.7 * fract(n * 23.))), wink = .5 + .5 * sin(TAU * (uBeat + n * 7.));
    on *= mix(1., grain * (.9 + 5. * wink * wink * wink), k);
  }
  vec3 c = vec3(0.); float cover = 0.;

#if MEDIUM == 0
  if (spark > .5) {
    float s = max(1. - r, 0.); c = vBody.rgb * s * s * 1.5 + (.5 * vBody.rgb + .5 * max(max(vBody.r, vBody.g), vBody.b)) * bell(r / .3);
  } else {
    float o1 = uPen.y, fine = max(.28, px), g = max(1. - r / vS.w, 0.);
    c = vBody.rgb * (.66 * bell(r / .74) + uPen.w * g * g * (.3 + .7 * g));
    if (o1 > 0.) {      // the prism pair runs beside the line, and round its ends and corners
      float arc = bell((r - o1) / .46), way = y / max(r, .01);
      c += .44 * (vPlus * max(bell(length(vec2(y - o1, e)) / .46), arc * smoothstep(-.3, .3, way)) + vMinus * max(bell(length(vec2(y + o1, e)) / .46), arc * smoothstep(.3, -.3, way)));
    }
    c += .85 * vBody.a * bell(r / fine) * (.28 / fine);
  }

#elif MEDIUM == 1
  highp vec2 p = spark > .5 ? vS.xy * .3 + vPiece.x : vec2(vS.z * 9., y * .09 + vPiece.x * .02);
  vec4 n = texture(uNoise, p); float edge = (spark > .5 ? .42 : .39) + (n.r - .5) * .17, soft = .05 + px * .6;
  float wet = smoothstep(edge + soft, edge - soft, r), rim = smoothstep(edge - .2, edge - .02, r);
  cover = vBody.a * (wet * (.8 + .2 * rim + .22 * (n.g - .5)) + .16 * bell(r / .72) * (.4 + n.b));
  cover = clamp(cover, 0., 1.) * on; c = vBody.rgb * (1. - .3 * rim) * cover;

#elif MEDIUM == 2
  float ci = abs(vLit.x), tilt = vLit.y * .5, o2 = uPen.y * tilt / (abs(tilt) + .07) * (.55 + abs(tilt));   // the returned light slides across as the sheet turns
  float ripple = 34. * sin(vS.z * 21. + y * 2.2 + uTime * .7) + 40. * y;
  float lc = (560. + ripple + 55. * vLit.z) * sqrt(max(1. - (1. - ci * ci) * .3265, 0.));   // the band slides to blue as the sheet turns away
  vec2 at = vec2((lc - 380.) / 340., vS.w < 0. ? 1. : (fract(vS.w) * 62. + .5) / 64.);
  float lum = max(max(vBody.r, vBody.g), vBody.b);
  vec3 through = texture(uThrough, at).rgb, back = texture(uBack, at).rgb, sheen = texture(uBack, vec2(at.x, 1.)).rgb;
  if (spark > .5) c = (through * bell(r / .8) + back * bell(r) * .8) * lum;
  else {
    float body = bell(r / .8), lip = bell((r - .5) / .17), twin = bell(length(vec2(y - o2, e)) / .78);
    c = through * lum * (.85 * body + .55 * lip) + back * lum * twin * 1.05 + sheen * lum * (.16 * body + .5 * lip) + vBody.a * .6 * bell(r / max(.2, px));
  }
  c *= mix(vec3(1.), uCopy.rgb, .5);

#elif MEDIUM == 3
  float lum = max(max(vBody.r, vBody.g), vBody.b), face = spark > .5 ? bell(r) : smoothstep(.62, .5, r);
  highp vec2 q = spark > .5 ? vS.xy * 3. + vPiece.x * 50. : vec2(vS.z * 190., y * 2.); highp vec2 cell = floor(q);
  vec2 nf = (vec2(hash(cell), hash(cell + 7.3)) - .5) * smoothstep(.55, .12, px);   // facets too small to see would only be noise
  float ci = clamp(abs(vLit.x + nf.x * .3), 0., 1.), d = 300. + 330. * lum + 130. * sin(vS.z * 17. + y * 1.7 + uTime * .25) + 70. * y;
  vec3 ir = texture(uThin, vec2(2.76 * d * (.35 + .65 * ci) / 2600., .5)).rgb;
  // a facet flashes when it faces half way between lamp and eye: moving the head makes the foil glitter
  vec2 slope = vec2(vLit.y, vLit.z) + nf * 1.6; float glint = pow(max(1. - dot(slope, slope) * 1.3, 0.), 9.) * step(.55, hash(cell + 3.1));
  c = mix(ir, ir * vBody.rgb * 1.7, .45) * lum * face * 1.05 + vBody.rgb * (.3 * bell(r / .5) + .12 * bell(r / uPen.x));
  c += (vec3(.75) + .5 * ir) * glint * lum * face * 1.6;

#elif MEDIUM == 4
  float hw = spark > .5 ? .5 : .46, t = r / hw, aa = 1.2 * px / hw;
  cover = smoothstep(1. + aa, 1. - aa, t) * on * vBody.a;
  if (cover < .03) discard;
  t = min(t, 1.); float ny = clamp(y / hw, -1., 1.), nz = sqrt(max(1. - t * t, 0.));
  float dif = max(ny * vLit.x + nz * vLit.y, 0.), h = max(ny * vLit.z + nz * vLit.w, 0.), slope = 1. - nz;
  // satin: a wide soft sheen and a tight one, cold where it faces us, warm where it falls away, thin-film fringes on the shoulder
  vec3 temp = mix(vec3(.2, .45, 1.), vec3(1., .36, .2), smoothstep(.15, .85, slope));
  vec3 fringe = texture(uThin, vec2((900. + 760. * slope + 160. * sin(vS.z * 13. - uTime * .5)) * 1.38 * nz / 1300. + .08, .5)).rgb;
  c = vBody.rgb * (.13 + .72 * dif) + temp * slope * (.16 + .3 * dif) + fringe * .2 * smoothstep(.12, .5, slope) * (.35 + dif);
  c += vec3(1., .95, .9) * (.32 * pow(h, 9.) + .75 * pow(h, 70.));
  c *= smoothstep(-.1, .28, nz) * .75 + .25; c *= cover;

#elif MEDIUM == 5
  highp vec2 p = vec2(vS.z * 1.7, y * .085) + vPiece.y * vPiece.x; float a = vEdge.w;
  vec4 n = texture(uNoise, p + vec2(-uTime * .012, uTime * .009)), m = texture(uNoise, p * 2.7 + vec2(uTime * .017, vPiece.y * .3));
  float R = spark > .5 ? 1.7 : uPen.x, body = bell(clamp(r / R + (n.r - .5) * .55 * min(a * 3. + .35, 1.), 0., 1.));
  float dens = body * (.25 + 1.3 * smoothstep(.25, .8, .62 * n.g + .38 * m.b));
  c = vBody.rgb * dens * .42 + vBody.rgb * vBody.rgb * dens * dens * .3;
  c += (vBody.rgb * bell(r / .6) * .8 + vBody.a * bell(r / max(.25, px)) * .7) * exp(-a * 9.);   // the live line, before the fog has it

#elif MEDIUM == 6
  highp vec2 q = spark > .5 ? vS.xy : vec2(vS.x, vS.y + .5), dx = dFdx(q), dy = dFdy(q), cell = floor(q);
  float n = hash(cell + vPiece * 13.), lum = max(max(vBody.r, vBody.g), vBody.b);
  highp float turnOver = mod(floor(uTime * (.5 + n) + n * 9.), 512.); float pick = hash(cell + turnOver * 3.7);   // each cell changes its mind about once a second, also after hours: hence highp
  float row = abs(cell.y) * vS.w, in0 = spark > .5 || row == 0. ? 1. : smoothstep(1.2, .85, row + .5 * vS.w);
  float k = floor(clamp(clamp(lum * 1.15, 0., 1.) * 40. + pick * 26., 0., 63.));            // bright light speaks in dense glyphs
  vec2 f = clamp(q - cell, .02, .98); vec2 uv = (vec2(mod(k, 8.), floor(k / 8.)) + f) / 8.;
  float ink = textureGrad(uAtlas, uv, dx / 8., dy / 8.).a;
  c = (vBody.rgb * 1.25 + vBody.a * .55) * ink * in0 + vBody.rgb * .16 * bell(min(r, 1.));
  if (spark > .5) c = vBody.rgb * (1.4 * ink + .2 * bell(r));
#endif

#if MEDIUM != 1 && MEDIUM != 4
  if (uVeil > .5) {    // before a white wall light can only be seen by its colour: take the white out and stay below the brightest
    float k = smoothstep(.5, .85, uVeil); c -= .8 * k * min(min(c.r, c.g), c.b); c /= mix(1., max(max(max(c.r, c.g), c.b), 1.), k);
  }
  c *= on; cover = min(max(max(c.r, c.g), c.b), 1.) * uVeil;
#endif
  o = vec4(c, cover);
}
`;

// 🕷️ Thin-film colours worked out once from the spectrum, a tileable noise, and the glyphs. The optics are those of the flat toy's medium-view.js: eight wavelengths, a colour made of three broad bands, a sheet that turns one band back.

const LAMBDA = [400, 440, 480, 520, 560, 600, 640, 680];
const lobe = (l, mu, a, b) => Math.exp(-0.5 * ((l - mu) / (l < mu ? a : b)) ** 2);
const eyeCurve = (l) => [1.056 * lobe(l, 599.8, 37.9, 31) + 0.362 * lobe(l, 442, 16, 26.7) - 0.065 * lobe(l, 501.1, 20.4, 26.2),
  0.821 * lobe(l, 568.8, 46.9, 40.5) + 0.286 * lobe(l, 530.9, 16.3, 31.1), 1.217 * lobe(l, 437, 11.8, 36) + 0.681 * lobe(l, 459, 26, 13.8)];
const XYZ = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.204, 1.057]];
const WEIGHT = XYZ.map((m) => { const w = LAMBDA.map((l) => { const x = eyeCurve(l); return m[0] * x[0] + m[1] * x[1] + m[2] * x[2]; }), sum = w.reduce((a, b) => a + b); return w.map((v) => v / sum); });
const toRgb = (spectrum) => WEIGHT.map((w) => w.reduce((sum, v, i) => sum + v * spectrum[i], 0));
const BANDS = [[610, 50], [545, 45], [455, 35]].map(([mu, s]) => LAMBDA.map((l) => Math.exp(-(((l - mu) / s) ** 2))));

function inverse(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C);
  return [[A * k, (c * h - b * i) * k, (b * f - c * e) * k], [B * k, (a * i - c * g) * k, (c * d - a * f) * k], [C * k, (b * g - a * h) * k, (a * e - b * d) * k]];
}
const UNMIX = inverse([0, 1, 2].map((r) => BANDS.map((b) => toRgb(b)[r])));
/** A spectrum that looks like this linear colour. */
const spectrum = (rgb) => { const k = UNMIX.map((m) => m[0] * rgb[0] + m[1] * rgb[1] + m[2] * rgb[2]); return LAMBDA.map((_, i) => k[0] * BANDS[0][i] + k[1] * BANDS[1][i] + k[2] * BANDS[2][i]); };
const shown = (v) => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, v))));

export const LOOK = { bands: 128, hues: 64, thin: 512, from: 380, span: 340, path: 2600 };

/** [through, back]: what a dichroic sheet lets pass and what it returns, by where its band lies (x) and by hue (y; the last row is white light). */
export function dichroic() {
  const { bands, hues, from, span } = LOOK, through = new Uint8Array(bands * hues * 4), back = new Uint8Array(bands * hues * 4);
  for (let y = 0; y < hues; y++) {
    const h = y / (hues - 2) * 6, rgb = y === hues - 1 ? [1, 1, 1] : [0, 4, 2].map((o) => (0.2 + 0.8 * Math.min(1, Math.max(0, Math.abs(((h + o) % 6) - 3) - 1))) ** 2), S = spectrum(rgb);
    for (let x = 0; x < bands; x++) {
      const lc = from + span * (x + 0.5) / bands, R = LAMBDA.map((l) => 0.92 * Math.exp(-(((l - lc) / 44) ** 4))), at = (y * bands + x) * 4;
      const t = toRgb(S.map((s, i) => s * (1 - R[i]))), b = toRgb(S.map((s, i) => s * R[i]));
      for (let c = 0; c < 3; c++) { through[at + c] = shown(t[c]); back[at + c] = shown(b[c] * 1.4); }
      through[at + 3] = back[at + 3] = 255;
    }
  }
  return [through, back];
}

/** Interference colours by optical path, 0 to 2600 nm. */
export function thinFilm() {
  const out = new Uint8Array(LOOK.thin * 4);
  for (let x = 0; x < LOOK.thin; x++) {
    const path = LOOK.path * (x + 0.5) / LOOK.thin, rgb = toRgb(LAMBDA.map((l) => Math.sin(Math.PI * path / l) ** 2));
    for (let c = 0; c < 3; c++) out[x * 4 + c] = shown(rgb[c]);
    out[x * 4 + 3] = 255;
  }
  return out;
}

/** Four different value noises of three octaves that tile. */
export function noise(random, n = 128) {
  const out = new Uint8Array(n * n * 4), fade = (t) => t * t * (3 - 2 * t);
  for (let c = 0; c < 4; c++) {
    const sum = new Float32Array(n * n); let low = 9, high = -9;
    for (const [cells, amp] of [[6, 1], [13, 0.55], [29, 0.3]]) {
      const grid = Float32Array.from({ length: cells * cells }, random);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = x / n * cells, v = y / n * cells, i = Math.floor(u), j = Math.floor(v), a = fade(u - i), b = fade(v - j), i1 = (i + 1) % cells, j1 = ((j + 1) % cells) * cells, j0 = j * cells;
        sum[y * n + x] += amp * ((grid[j0 + i] * (1 - a) + grid[j0 + i1] * a) * (1 - b) + (grid[j1 + i] * (1 - a) + grid[j1 + i1] * a) * b);
      }
    }
    for (const v of sum) { low = Math.min(low, v); high = Math.max(high, v); }
    for (let i = 0; i < n * n; i++) out[i * 4 + c] = 255 * (sum[i] - low) / (high - low);
  }
  return out;
}

const RING = (r, x = 0, y = 0, a = 0, b = Math.PI * 2) => (g) => { g.moveTo(x + r * Math.cos(a), y + r * Math.sin(a)); g.arc(x, y, r, a, b); };
const LINE = (...p) => (g) => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); };
const STAR = (n, r, q, turn = 0) => (g) => { for (let i = 0; i <= n * 2; i++) { const a = Math.PI * i / n - Math.PI / 2 + turn, s = i % 2 ? q : r; g[i ? 'lineTo' : 'moveTo'](s * Math.cos(a), s * Math.sin(a)); } };
const DOT = (x, y) => (g) => { g.moveTo(x, y); g.lineTo(x + 0.001, y); };
const TRI = (s) => LINE(0, -0.72 * s, 0.7, 0.55 * s, -0.7, 0.55 * s, 0, -0.72 * s);
const MOON = (g) => { g.moveTo(0.28, -0.66); g.arc(0, 0, 0.72, -1.17, 1.17, true); g.arc(0.38, 0, 0.67, 1.75, -1.75, false); };
const WAVE = (y) => (g) => { g.moveTo(-0.7, y); g.quadraticCurveTo(-0.35, y - 0.4, 0, y); g.quadraticCurveTo(0.35, y + 0.4, 0.7, y); };
const EYE = (g) => { g.moveTo(-0.78, 0); g.quadraticCurveTo(0, -0.8, 0.78, 0); g.quadraticCurveTo(0, 0.8, -0.78, 0); };
const LOOP = (g) => { for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; g[i ? 'lineTo' : 'moveTo'](0.78 * Math.sin(a), 0.62 * Math.sin(a) * Math.cos(a)); } };
// Drawn, not typed: a headset's fonts know few sigils and would show empty boxes instead
const SIGILS = [[DOT(0, 0)], [DOT(-0.3, 0), DOT(0.3, 0)], [DOT(0, -0.35), DOT(-0.35, 0.3), DOT(0.35, 0.3)], [LINE(-0.45, 0, 0.45, 0)], [LINE(0, -0.5, 0, 0.5), LINE(-0.5, 0, 0.5, 0)], [WAVE(0)], [RING(0.42)], [LINE(0, -0.7, 0, 0.7)],
  [LINE(-0.5, -0.5, 0.5, 0.5), LINE(0.5, -0.5, -0.5, 0.5)], [RING(0.42), DOT(0, 0)], [MOON], [TRI(1)], [TRI(-1)], [LINE(0, -0.7, 0.55, 0, 0, 0.7, -0.55, 0, 0, -0.7)], [STAR(4, 0.78, 0.2)], [WAVE(-0.25), WAVE(0.25)],
  [LOOP], [STAR(3, 0.8, 0.22)], [LINE(-0.55, -0.65, 0.55, -0.65, -0.55, 0.65, 0.55, 0.65, -0.55, -0.65)], [EYE, DOT(0, 0)], [RING(0.68), LINE(0, -0.68, 0, 0.68)], [STAR(6, 0.78, 0.36)], [TRI(1), DOT(0, 0.12)], [LINE(0, -0.7, 0.55, 0, 0, 0.7, -0.55, 0, 0, -0.7), DOT(0, 0)],
  [RING(0.7), RING(0.34)], [STAR(5, 0.8, 0.33)], [RING(0.68), LINE(-0.48, -0.48, 0.48, 0.48), LINE(0.48, -0.48, -0.48, 0.48)], [TRI(1), TRI(-1)], [EYE, RING(0.26), DOT(0, 0)], [STAR(8, 0.8, 0.42), DOT(0, 0)], [RING(0.34, 0, -0.38), LINE(0, -0.04, 0, 0.78), LINE(-0.42, 0.3, 0.42, 0.3)], [MOON, STAR(4, 0.3, 0.1)]];

/** 64 glyphs in an 8 x 8 atlas, faint ones first: half are sigils, half are runes grown from a mirrored lattice. */
function drawGlyphs(random) {
  const S = 64, canvas = document.createElement('canvas'); canvas.width = canvas.height = S * 8;
  const one = document.createElement('canvas'); one.width = one.height = S; const g = one.getContext('2d', { willReadFrequently: true });
  const runes = Array.from({ length: 64 - SIGILS.length }, () => {
    const P = [-0.68, 0, 0.68], parts = [], n = 2 + Math.floor(random() * 3), pick = () => P[Math.floor(random() * 3)];
    if (random() < 0.7) parts.push(LINE(0, -0.72, 0, 0.72));
    for (let i = 0; i < n; i++) { const x0 = 0.55 * Math.floor(random() * 2), y0 = pick(), x1 = 0.55, y1 = pick(); parts.push(LINE(x0, y0, x1, y1)); if (random() < 0.62) parts.push(LINE(-x0, y0, -x1, y1)); }
    return parts;
  });
  const drawn = [...SIGILS, ...runes].map((parts) => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.setTransform(S * 0.41, 0, 0, S * 0.41, S / 2, S / 2);
    g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 0.2;
    for (const part of parts) { g.beginPath(); part(g); g.stroke(); }
    const image = g.getImageData(0, 0, S, S); let ink = 0; for (let i = 3; i < image.data.length; i += 4) ink += image.data[i];
    return { image, ink };
  }).sort((a, b) => a.ink - b.ink);
  const sheet = canvas.getContext('2d'); drawn.forEach((d, i) => sheet.putImageData(d.image, (i % 8) * S, Math.floor(i / 8) * S));
  return canvas;
}

export function makeLooks({ THREE, random }) {
  const table = (data, w, h) => { const t = new THREE.DataTexture(data, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const [through, back] = dichroic(), n = table(noise(random), 128, 128);
  n.wrapS = n.wrapT = THREE.RepeatWrapping; n.minFilter = THREE.LinearMipmapLinearFilter; n.generateMipmaps = true;
  let atlas;
  if (typeof document === 'undefined') atlas = table(new Uint8Array(4), 1, 1);
  else { atlas = new THREE.CanvasTexture(drawGlyphs(random)); atlas.flipY = false; atlas.anisotropy = 4; }
  const looks = { noise: n, thin: table(thinFilm(), LOOK.thin, 1), through: table(through, LOOK.bands, LOOK.hues), back: table(back, LOOK.bands, LOOK.hues), atlas };
  return { ...looks, dispose() { for (const t of Object.values(looks)) t.dispose(); } };
}
