// The Paper Room: a page folded up into a room, bright enough for ink. Dots on the floor, ruled lines on the walls,
// a red margin, daylight falling in through a window that is behind you and four paper darts that never land.

const HALF = 4.6, TALL = 4.4, COVE = 0.55, DARTS = 4;

const FRAGMENT = /* glsl */`
varying vec3 vP, vN; varying vec2 vWall; uniform vec4 uDart[${DARTS}];
void main(){
  vec3 n = normalize(vN), d = normalize(vP - cameraPosition); lightTowards(d); float wall = smoothstep(.0, .02, vWall.y), roof = smoothstep(${(TALL - 0.5).toFixed(2)}, ${TALL.toFixed(2)}, vP.y);
  vec2 page = mix(vP.xz, vWall, wall); vec2 fw = fwidth(page) * .7; float f1 = max(fw.x, fw.y);
  vec4 g = texture2D(uNoise, page * .9), fibre = texture2D(uNoise, page * 4.1), large = texture2D(uNoise, page * .12);
  n = normalize(n + (fibre.rgb - .5) * .10 + (g.rgb - .5) * .05);
  float corner = min(${HALF.toFixed(2)} - max(abs(vP.x), abs(vP.z)), ${HALF.toFixed(2)}), fold = 1. - .34 * exp(-max(corner, 0.) * 1.8) * exp(-max(vP.y, 0.) * 1.1) - .16 * exp(-abs(length(max(abs(vP.xz) - 2.6, 0.)) - 2.4) * 2.) * wall;
  // the page is white in every light, only the light is not
  vec3 light = uFill * (.34 + .16 * n.y) + uHorizon * .26 + uZenith * (.12 + .10 * n.y) + uRim * .16 * sat(dot(n, uRimDir) * .6 + .4) + uKey * .10 * sat(dot(n, uKeyDir) * .6 + .4);
  // the window: follow the light back to its pane and see whether a bar was in the way
  vec3 sun = normalize(vec3(uKeyDir.x * .5 + .28, max(uKeyDir.y * .55, .30), .92)), w = vP + sun * ((5.4 - vP.z) / sun.z); vec2 pane = w.xy - vec2(1.5, 3.35); float blur = .035 + .035 * (5.4 - vP.z);
  float open = smoothstep(1.45 + blur, 1.45 - blur, abs(pane.x)) * smoothstep(1.25 + blur, 1.25 - blur, abs(pane.y)) * (1. - .92 * smoothstep(.06 + blur, max(.06 - blur, 0.), abs(pane.x))) * (1. - .92 * smoothstep(.06 + blur, max(.06 - blur, 0.), abs(pane.y - .25)));
  float shade = 1.; if (uFine > .5) for (int i = 0; i < ${DARTS}; i++) { vec3 to = uDart[i].xyz - vP; float k = max(dot(to, sun), 0.); vec3 q = to - sun * k; shade *= 1. - .62 * exp(-dot(q, q) / (.012 + .010 * k)) * smoothstep(2.6, .2, k) - .10 * exp(-dot(to.xz, to.xz) * 5.) * (1. - wall); }
  light += uKey * open * sat(dot(n, sun)) * .62 * shade; light *= fold * (.55 + .45 * shade);
  light += (uFill * .5 + uHorizon * .4 + uZenith * .3) * roof * 1.2;
  vec3 paper = vec3(.90, .885, .86) * (.95 + .07 * fibre.r + .05 * (large.r - .5));
  float dot_ = length(vec2(every(page.x, .25), every(page.y, .25))), dots = smoothstep(.011 + f1, max(.011 - f1, 0.), dot_) * min(1., .011 / f1 + .25) * (1. - wall);
  float rule = line(every(page.y - .14, .28), .0055, fw.y) * wall * step(.4, page.y) * step(page.y, 3.95) * (.8 + .3 * g.a);
  float margin = (line(page.x + 2.75, .004, fw.x) + line(page.x + 2.70, .003, fw.x) * .7) * wall * (.8 + .3 * g.a);
  // three punched holes in the margin, you see the dark behind and the paper's own edge
  vec2 hole = vec2(page.x + 3.35, abs(abs(page.y - 2.1) - .6) - .6); float hr = length(hole), punched = smoothstep(.10 + f1, .10 - f1, hr) * wall, lip = line(hr - .105, .006, f1) * wall;
  // somebody already doodled here: a spiral, a star, a wave
  float pencil = 0.; if (uFine > .5 && wall > 0.) {
  vec2 q = page - vec2(1.75, 2.15); float a = atan(q.y, q.x), r = length(q) + (g.r - .5) * .02; pencil = line(every(r - a / 6.2832 * .11, .11), .0045, f1) * smoothstep(.52, .50, r) * smoothstep(.03, .05, r);
  q = page - vec2(-1.25, 2.72); r = length(q); if (r < .40) for (int i = 0; i < 5; i++) { float k = float(i) * 1.25664 + .62832; pencil += line(q.x * sin(k) + q.y * cos(k) - .118 + (g.g - .5) * .02, .0045, f1) * smoothstep(.385, .375, r); }
  q = page - vec2(.35, 1.32); pencil += line(q.y - .10 * sin(q.x * 15.) * smoothstep(-.8, .6, q.x) + (g.r - .5) * .015, .006, f1) * smoothstep(.85, .8, abs(q.x)); pencil *= wall * (.55 + .6 * fibre.a); }
  vec3 blue = mix(vec3(.42, .62, .86), sat(uA * 1.2), .25), red = mix(vec3(.90, .30, .40), sat(uB * 1.2), .25);
  paper *= mix(vec3(1.), blue, sat(rule * 1.3)); paper *= mix(vec3(1.), red, sat(margin * 1.3)); paper *= mix(vec3(1.), vec3(.55, .60, .72), sat(dots * 1.2)); paper *= 1. - .55 * sat(pencil); paper = mix(paper, vec3(.03, .025, .04), punched); paper *= 1. + lip * .10;
  vec3 c = paper * light * 2.6 + paper * lampsOn(vP, n) * 1.15;
  c += uUv * (uA * (rule * .9 + dots * .8) + uB * (margin * 1.2 + pencil * .8)) * uGlow * .45; // optical whitener, and lines printed in neon
  float haze = uHaze * .10; finish(mix(c, (uFill * .5 + uHorizon * .4) * 1.6, haze));
}`;

export const place = {
  radius: 3.7, roof: 4.2, stars: { level: 0 }, motes: { count: 50, box: [8, 4, 0.1, 0], size: [0.004, 0.8, 0, 0.5], wind: [0.01, 0.006, 0.012, 0.4], look: [0.16, 0.5, 0.6, 0] },
  // white must stay white-ish even at midnight, or ink has nothing to stand on
  rigs: {
    midnight: { fill: ['#9a92c4', 0.9], horizon: ['#8f7cae', 0.7], zenith: ['#7f7cb4', 0.7], key: ['#cfc0ff', 0.85, 24, 40] }, neon: { fill: ['#a884d8', 1], horizon: ['#ff84c4', 0.6], key: ['#4adcff', 1.5, -38, 40] }, golden: { fill: ['#d8a090', 0.9], horizon: ['#ffb070', 0.75], zenith: ['#a080b0', 0.8], key: ['#ffb050', 3.4, 34, 26] },
    blacklight: { fill: ['#4a2ae0', 1.3], horizon: ['#3a18d0', 1.1], zenith: ['#3418c0', 1], key: ['#7a4aff', 0.9, 0, 62] }, stage: { fill: ['#7a7088', 0.9], horizon: ['#80708c', 0.7], zenith: ['#6a6480', 0.7], key: ['#ffe6d2', 0.25, 12, 70], beams: 1 },
    moon: { fill: ['#8aa8d0', 0.85], horizon: ['#8fb0d4', 0.6], zenith: ['#7090c0', 0.6], key: ['#d8e8ff', 1.8, -30, 40] }, spectrum: { fill: ['#c090f0', 1], horizon: ['#ff90b0', 0.7], zenith: ['#a090ff', 0.7] }, day: { fill: ['#e4eefc', 0.85], horizon: ['#f8f4ec', 0.66], zenith: ['#c8dcf8', 0.7], ground: ['#ffffff', 1], key: ['#fff0d0', 2.6, 30, 42] }
  },
  build({ THREE, solid }) {
    // footprint: a square with round corners, from the middle of the back wall once round; profile: floor, cove, wall, ceiling
    const side = HALF - COVE, seg = 6, foot = [[0, side, 0, 1]];
    for (const [quarter, sx, sz] of [[1, -1, 1], [2, -1, -1], [3, 1, -1], [4, 1, 1]]) for (let i = 0; i <= seg; i++) { const a = (quarter + i / seg) * Math.PI / 2; foot.push([sx * side, sz * side, Math.cos(a), Math.sin(a)]); }
    foot.push([0, side, 0, 1]);
    const profile = [[-COVE, 0, 0, 1]]; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; profile.push([-COVE + Math.sin(a) * COVE, COVE - Math.cos(a) * COVE, Math.sin(a), Math.cos(a)]); }
    profile.push([0, TALL - COVE, 1, 0]); for (let i = 1; i <= 5; i++) { const a = i / 5 * Math.PI / 2; profile.push([-COVE + Math.cos(a) * COVE, TALL - COVE + Math.sin(a) * COVE, Math.cos(a), -Math.sin(a)]); }
    const at = [], normal = [], wall = [], index = [], n = foot.length, m = profile.length, P = (f, r) => [f[0] + f[2] * (COVE + r), f[1] + f[3] * (COVE + r)];
    let run = 0; const along = foot.map((f, i) => { if (i) { const a = P(foot[i - 1], 0), b = P(f, 0); run += Math.hypot(a[0] - b[0], a[1] - b[1]); } return run; }); // 0 will be the middle of the page ahead
    for (const [r, y, nr, ny] of profile) foot.forEach((f, i) => { const [x, z] = P(f, r); at.push(x, y, z); normal.push(-f[2] * nr, ny, -f[3] * nr); wall.push(along[i] - run / 2, y); });
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; index.push(a, a + 1, b, b, a + 1, b + 1); }
    for (const [row, y, ny] of [[0, 0, 1], [m - 1, TALL, -1]]) { const mid = at.length / 3; at.push(0, y, 0); normal.push(0, ny, 0); wall.push(0, y); for (let i = 0; i < n - 1; i++) index.push(mid, row * n + i, row * n + i + 1); }
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', at, 3], ['normal', normal, 3], ['aWall', wall, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(index);
    const uDart = { value: Array.from({ length: DARTS }, () => new THREE.Vector4(0, 9, 0, 0)) }, page = solid(g, 'attribute vec2 aWall; varying vec3 vP, vN; varying vec2 vWall; void main(){ vP = position; vN = normal; vWall = aWall; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', FRAGMENT, { uDart }, { side: THREE.DoubleSide, depthTest: false, depthWrite: false });
    page.renderOrder = -90;

    const nose = [0, 0, -0.24], keel = [0, -0.055, 0.15], l = [-0.012, 0.012, 0.16], r = [0.012, 0.012, 0.16], wl = [-0.15, 0.03, 0.16], wr = [0.15, 0.03, 0.16];
    const dart = new THREE.InstancedBufferGeometry(); dart.setAttribute('position', new THREE.Float32BufferAttribute([nose, wl, l, nose, l, keel, nose, keel, r, nose, r, wr].flat(), 3)); dart.instanceCount = DARTS;
    const way = new THREE.InstancedBufferAttribute(new Float32Array(DARTS * 4), 4); way.setUsage(THREE.DynamicDrawUsage); dart.setAttribute('aWay', way);
    const flock = solid(dart, /* glsl */`uniform vec4 uDart[${DARTS}]; attribute vec4 aWay; varying vec3 vP;
      void main(){ vec3 f = normalize(aWay.xyz), r = normalize(cross(f, vec3(0., 1., 0.)) + vec3(0., aWay.w, 0.)), u = cross(r, f); vP = uDart[gl_InstanceID].xyz + r * position.x + u * position.y - f * position.z; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`, /* glsl */`
      varying vec3 vP;
      void main(){ vec3 n = normalize(cross(dFdx(vP), dFdy(vP))), e = normalize(cameraPosition - vP); if (dot(n, e) < 0.) n = -n; lightTowards(-e); vec3 sun = normalize(vec3(uKeyDir.x * .5 + .28, max(uKeyDir.y * .55, .30), .92));
        vec3 light = uFill * (.40 + .22 * n.y) + uHorizon * .26 + uZenith * (.12 + .1 * n.y) + uKey * (.42 * sat(dot(n, sun)) + .16 * sat(-dot(n, sun))) + lampsOn(vP, n) * .5; finish(vec3(.92, .90, .88) * light * 2.3); }`, { uDart }, { side: THREE.DoubleSide });
    const object = new THREE.Group(); object.add(page, flock);
    const course = (i, t, v) => { const w = t * (0.16 + 0.03 * i) * (i % 2 ? -1 : 1) + i * 1.7, r = 2.7 + 0.35 * Math.sin(w * 1.7 + i); return v.set(Math.sin(w) * r, 2.75 + 0.42 * Math.sin(w * 2.3 + i * 2) + 0.12 * i, -Math.cos(w) * r); }, a = new THREE.Vector3(), b = new THREE.Vector3(), fly = (t) => {
      for (let i = 0; i < DARTS; i++) { course(i, t, a); course(i, t + 0.05, b); uDart.value[i].set(a.x, a.y, a.z, 0); b.sub(a); way.setXYZW(i, b.x, b.y, b.z, i % 2 ? -0.42 : 0.42); }
      way.needsUpdate = true;
    };
    fly(0);
    return { object, update(dt, t) { fly(t); } };
  }
};
