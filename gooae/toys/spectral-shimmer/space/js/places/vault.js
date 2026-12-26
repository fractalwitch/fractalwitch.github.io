// Mirror Vault: a hall between two mirrors. Every wall line is seen again a chamber further on, a little darker and
// turned a little, until both ends screw themselves into the dark. Sparks of light run along the lines.

const WIDE = 4.2, HIGH = 4.6, STEP = 5, REACH = 24;

const TURN = /* glsl */`float turnAt(float z){ float a = max(abs(z) - 5., 0.); return sign(z) * (a * a * .00060 + a * .004); }`;

const FRAGMENT = TURN + /* glsl */`
varying vec3 vBox, vSee; varying float vFaint;
const vec2 HALF = vec2(${WIDE.toFixed(2)}, ${(HIGH / 2).toFixed(2)}); const float STEP = ${STEP.toFixed(1)};

// All light on the wall at p (box space: x across, y from the middle, z along). fw: footprint
vec3 neon(vec3 p, float fw, float seenBefore){
  vec2 a = abs(p.xy) / HALF; bool side = a.x > a.y; float u = side ? p.y : p.x, half_ = side ? HALF.y : HALF.x, edge = half_ - abs(u);
  float z = every(p.z - STEP * .5, STEP), gen = floor(p.z / STEP + .0), deep = pow(.80, max(abs(p.z) / STEP - .5, 0.));
  float round_ = side ? (p.x > 0. ? HALF.x * 2. + (HALF.y - p.y) : HALF.x * 4. + HALF.y * 2. + p.y + HALF.y) : (p.y > 0. ? p.x + HALF.x : HALF.x * 2. + HALF.y * 2. + HALF.x - p.x), all_ = 4. * (HALF.x + HALF.y);
  float hue = .5 + .5 * sin(round_ / all_ * 6.2832 + p.z * .12 + uT * .07);
  vec3 c1 = mix(uA, uB, smoothstep(.2, .8, hue)), c2 = mix(uB, uA, smoothstep(.2, .8, hue));
  float w = .013, frame = line(z, w, fw), rail = line(edge, w, fw), halo = (exp(-z * 5.) + exp(-edge * 5.)) * .10 + (exp(-z * 1.3) + exp(-edge * 1.3)) * .022;
  // four sparks chase round every frame, each frame a beat behind the one before
  float run = fract((round_ / all_ - uT * .045 + floor((p.z - STEP * .0) / STEP) * .06) * 4.), spark = exp(-min(run, 1. - run) * 9.) , far_ = fract(p.z / 18. - uT * .05 + (side ? .3 : 0.) + (p.x > 0. ? .5 : 0.)), dart = exp(-min(far_, 1. - far_) * 22.);
  vec3 c = c1 * frame * (.55 + 3.4 * spark) + c2 * rail * (.40 + 3. * dart) + mix(c1, c2, .5) * halo * (.7 + 1.2 * spark);
  float inner = line(z - .16, .004, fw) * .30 + line(edge - .16, .004, fw) * .22; c += c1 * inner;
  return c * deep * (.10 + 1.15 * uGlow) * seenBefore;
}
void main(){
  vec3 p = vBox, d = normalize(vSee); lightTowards(d); vec2 a = abs(p.xy) / HALF; vec3 n = a.x > a.y ? vec3(-sign(p.x), 0., 0.) : vec3(0., -sign(p.y), 0.); bool floor_ = n.y > .5;
  float t = length(cameraPosition - vec3(p.x, p.y + HALF.y, p.z)), face = max(-dot(d, n), .02), fw = length(fwidth(p)) * .6; vec2 uv = floor_ || n.y < -.5 ? p.xz : p.yz;
  vec4 g = texture2D(uNoise, uv * .31); vec3 rough = (g.rgb - .5) * (floor_ ? .012 : .005), m = normalize(reflect(d, n) + rough - n * dot(rough, n)); float f = .30 + .70 * pow(1. - face, 3.);
  float deep = pow(.80, max(abs(p.z) / STEP - .5, 0.));
  vec3 up = uFill * .55 + uHorizon * .45, wall = (uGround * .22 + uZenith * .25) * (up + uKey * (.10 + .5 * sat(dot(n, uKeyDir))) + uRim * .25 * sat(dot(n, uRimDir))) * (.55 + .5 * g.r) * (.45 + .55 * deep);
  wall *= .72 + .28 * smoothstep(0., 1.2, HALF.x - abs(p.x)) * smoothstep(0., 1.2, HALF.y - abs(p.y));
  vec3 c = wall + neon(p, fw, 1.);
  // where the mirrored ray lands next: the opposite wall's lines, and the glass between them
  vec3 inv = 1. / (m + vec3(1e-5)), k = (sign(m) * vec3(HALF, 1e4) - p) * inv; float hop = min(k.x < .02 ? 1e4 : k.x, k.y < .02 ? 1e4 : k.y); vec3 q = p + m * hop; hop = min(hop, 60.);
  float more = fw * (1. + hop / max(t, .5)); c += neon(q, more, f * .78 * smoothstep(120., 40., abs(q.z)));
  c += (uFill * .25 + uHorizon * .22) * f * deep * .35;
  vec3 at = p + vec3(0., HALF.y, 0.); c += lampsOn(at, n) * (wall * .7 + .02) + lampsIn(at, m, floor_ ? .09 : .05) * f * .85;
  c += uKey * .06 * exp(-hop * .1) * f;
  // the panel seams of the floor and a brushed runner down the middle
  if (floor_) c *= 1. - .35 * line(every(p.x, HALF.x * .5), .006, fw);
  vec3 end = uHorizon * .30 + mix(uA, uB, .5) * uGlow * .05 + uKey * .05; c = mix(c, end, smoothstep(.15, 1., 1. - deep) * (.30 + .45 * uHaze) * smoothstep(8., 80., abs(p.z))); c = mix(c, end * 1.6, smoothstep(35., 105., abs(p.z)));
  finish(c);
}`;

export const place = {
  radius: 3.8, roof: HIGH - 0.1, stars: { level: 0 }, motes: { count: 60, box: [8, 4.4, 0.1, 0], size: [0.004, 1, 0, 0.4], wind: [0.01, 0.006, 0.02, 0.4], look: [0.5, 0.5, 0.6, 0] },
  rigs: {
    midnight: { a: '#8a5bff', b: '#e2a6ff', glow: 0.8 }, neon: { a: '#25d9ff', b: '#ff2fa8', glow: 1.3 }, golden: { a: '#ffb43d', b: '#ff7a4a', glow: 1, horizon: ['#ff9a4a', 0.5] }, moon: { a: '#c4dcff', b: '#5f94d8', glow: 0.75 }, blacklight: { a: '#e8ff65', b: '#00f0c8', glow: 1.15 },
    stage: { glow: 0.55, key: ['#ffe6d2', 0.6, 12, 70] }, day: { a: '#ffffff', b: '#8fdcff', glow: 0.55, ground: ['#d8e4ee', 1], zenith: ['#b8d0ea', 0.9] }
  },
  build({ THREE, solid }) {
    const at = [], index = [], rows = REACH * 2 * 2, corner = [[-WIDE, 0], [WIDE, 0], [WIDE, HIGH], [-WIDE, HIGH]];
    for (let w = 0; w < 4; w++) for (let i = 0; i <= rows; i++) { const z = (i / rows * 2 - 1), far = Math.sign(z) * (Math.abs(z) * 30 + z * z * 90); for (const c of [corner[w], corner[(w + 1) % 4]]) at.push(c[0], c[1], far); }
    for (let w = 0; w < 4; w++) for (let i = 0; i < rows; i++) { const a = w * (rows + 1) * 2 + i * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    for (const end of [-120, 120]) { const a = at.length / 3; for (const [x, y] of corner) at.push(x, y, end); index.push(a, a + 1, a + 2, a, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index);
    // the box stays straight in vBox and vSee, only its picture in the world is twisted: lines and mirrors need no idea of it
    const object = solid(g, TURN + /* glsl */`
      varying vec3 vBox, vSee;
      void main(){ float a = turnAt(position.z), c = cos(a), s = sin(a), mid = ${(HIGH / 2).toFixed(2)}; vec2 q = position.xy - vec2(0., mid); vBox = vec3(q, position.z);
        vec3 p = vec3(c * q.x - s * q.y, s * q.x + c * q.y + mid, position.z), e = p - cameraPosition; vSee = vec3(c * e.x + s * e.y, -s * e.x + c * e.y, e.z); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        gl_Position.z = 0.; }`, FRAGMENT, {}, { side: THREE.DoubleSide, depthTest: false, depthWrite: false });
    object.renderOrder = -90;
    return { object };
  }
};
