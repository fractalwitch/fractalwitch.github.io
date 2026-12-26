// 💕 The player's hands inside the exposure: two light wands (or your own bare hands), what they paint, what they pick up, and how
// they carry you through the room. The maths is in rig.plan.js. Everything drawn here lives in world space.
//
// Every pose from frame.getPose() is given in the reference space, and that is the rig's own space (three hangs its cameras under
// camera.parent the same way), so world = rig.matrixWorld * pose, taken AFTER this frame's walking and turning.
import { TOOLS } from './state.js';
import { PREFS, SNAP, TURN_SPEED, WALK_SPEED, HALF_STEP, JUMP_SPEED, FALL, clamp, ease, wrap, stick, makeButton, makeFlick, pressure, stretchOf, yawOf, inWorld, turnAbout, standAt,
  liftFor, STOOD_UP, stride, landing, makeWorldGrab, goHome, makeSteady } from './rig.plan.js';

/** Tools whose stroke is a path: after a jump they go on by themselves. The others were one gesture, and that one is over. */
export const PATHS = new Set(['streak', 'coil', 'comet', 'tide', 'myco']);
const WAND = 0.09;                       // from the origin of the pointing ray to the tip of the wand
const FAR = 5;                           // docks further away than this are scenery, not something one points at
const TOGETHER = 0.3, SOON = 0.1;        // two pinches this close in time are one grab; a pinch waits this long to see whether it is one
const BLINK_IN = 0.09, BLINK_OUT = 0.2;
const JOINTS = 25, WRIST = 0, THUMB = 4, KNUCKLE = 6, INDEX = 9;

// ---- 🔥 what is drawn: wands, glowing hands, beams, rings, the comfort vignette ----

const OUT = '\n#include <colorspace_fragment>\n', DOWN = 'float down(float a,float b,float x){return 1.-smoothstep(a,b,x);}\n';
const BEAM_V = `uniform vec3 uO,uV;uniform float uG,uT,uW;varying float vS,vE;
void main(){vS=position.x;vE=position.y;float t=vS*uT;vec3 p=uO+uV*t;p.y-=.5*uG*t*t;vec3 d=uV;d.y-=uG*t;
vec4 m=viewMatrix*vec4(p,1.);m.xyz+=normalize(cross(mat3(viewMatrix)*d,m.xyz)+1e-9)*vE*max(uW,-m.z*.0024);gl_Position=projectionMatrix*m;}`;
const BEAM_F = DOWN + `uniform vec3 uCore,uEdge;uniform float uA,uDash,uTime;varying float vS,vE;
void main(){float e=abs(vE),a=down(.55,1.,e)*smoothstep(0.,.06,vS)*mix(down(.8,1.02,vS),1.,step(.5,uDash));
if(uDash>0.)a*=.35+.65*smoothstep(.1,.35,abs(fract(vS*uDash-uTime*1.6)-.5)*1.4);
gl_FragColor=vec4(mix(uCore,uEdge,smoothstep(.2,.75,e)),a*uA);${OUT}}`;
const DOT_V = `uniform vec3 uP;uniform float uR,uMin;varying vec2 vQ;
void main(){vQ=position.xy;vec4 m=viewMatrix*vec4(uP,1.);m.xy+=position.xy*max(uR,-m.z*uMin);gl_Position=projectionMatrix*m;}`;
const DOT_F = DOWN + `uniform vec3 uC;uniform float uA,uRing,uSolid;varying vec2 vQ;
void main(){float r=length(vQ);if(r>1.)discard;float g=exp(-r*r*7.)*(1.-r),h=down(.05,.16,r),o=uRing*down(.02,.1,abs(r-.62));
float a=clamp(h+o,0.,1.);vec3 c=uC*(g*1.2+o)+mix(uC,vec3(1.),.75)*h;
gl_FragColor=vec4(c,1.);${OUT}gl_FragColor=vec4(gl_FragColor.rgb*uA,max(a*uSolid,g*.25)*uA);}`;
const RING_F = DOWN + `uniform vec3 uCore,uEdge;uniform float uA,uTime;varying vec2 vQ;
void main(){float r=length(vQ);if(r>1.)discard;float a=atan(vQ.y,vQ.x),ring=down(.05,.085,abs(r-.8)),core=down(.015,.045,abs(r-.8));
float petals=down(.0,.05,abs(r-.42-.14*cos(a*6.+uTime*1.4)))*.8,wave=fract(uTime*.7),w=down(.0,.06,abs(r-wave*.8))*(1.-wave)*.7,tip=down(.0,.03,abs(vQ.x)-(.98-vQ.y)*.55)*step(.84,vQ.y);
float al=clamp(ring+petals*.8+w+tip+.16*(1.-r),0.,1.);gl_FragColor=vec4(mix(uEdge,uCore,clamp(core+petals+w+tip,0.,1.)),al*uA);${OUT}}`;
const RING_V = 'varying vec2 vQ;void main(){vQ=vec2(position.x,-position.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const WAND_V = 'varying vec3 vN,vV;varying float vZ;void main(){vec4 m=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-m.xyz;vZ=position.z;gl_Position=projectionMatrix*m;}';
const WAND_F = DOWN + `uniform vec3 uBody,uRim,uLed,uTip;uniform float uPress,uTime;varying vec3 vN,vV;varying float vZ;
void main(){vec3 n=normalize(vN),v=normalize(vV);if(dot(n,v)<0.)n=-n;float nv=clamp(dot(n,v),0.,1.),f=pow(1.-nv,2.);
vec3 film=.5+.5*cos(6.2832*(vec3(.0,.36,.62)+nv*1.15+vZ*7.+n.x*.22+uTime*.03)),h=normalize(v+vec3(.25,.95,.35));
film*=film;vec3 c=uBody*(.3+.6*n.y*n.y)+film*(.1+.6*f)+uRim*f*.22+vec3(1.,.94,1.)*pow(clamp(dot(n,h),0.,1.),38.)*.75;
float heart=pow(nv,2.5)*(.5+.5*sin(vZ*260.+uTime*(2.+uPress*20.)));c+=uTip*heart*(.1+.75*uPress)*smoothstep(-.03,.03,-vZ+.02);
float led=down(.0021,.0025,abs(vZ+.024)),neck=down(-.036,-.029,vZ);
c=mix(c,uLed*(.75+.45*nv),led);c+=uTip*neck*(.25+.9*uPress)*(.35+.65*nv);
c=mix(c,mix(uTip,vec3(1.),.3+.55*uPress)*(.7+.5*nv),down(-.0862,-.0848,vZ));gl_FragColor=vec4(c,1.);${OUT}}`;
const HAND_V = `uniform vec4 uJ[${JOINTS}];attribute vec4 bone;varying vec3 vN,vV;varying float vTip;
void main(){int i=int(bone.x+.5),j=int(bone.y+.5);vec4 a=uJ[i],b=uJ[j];vec3 y=b.xyz-a.xyz;y=normalize(y+vec3(0.,1e-6,0.));vec3 x=normalize(cross(y,abs(y.x)<.8?vec3(1.,0.,0.):vec3(0.,0.,1.))),z=cross(x,y);
vec3 n=x*position.x+y*position.y+z*position.z;vec4 e=mix(a,b,bone.z);vTip=bone.w*step(.5,bone.z);
vec4 m=modelViewMatrix*vec4(e.xyz+n*e.w,1.);vN=normalMatrix*n;vV=-m.xyz;gl_Position=projectionMatrix*m;}`;
const HAND_F = `uniform vec3 uBody,uRim,uTip;uniform float uPress;varying vec3 vN,vV;varying float vTip;
void main(){vec3 n=normalize(vN);float nv=clamp(dot(n,normalize(vV)),0.,1.),f=pow(1.-nv,1.9);
vec3 film=.5+.5*cos(6.2832*(vec3(.0,.36,.62)+nv*1.1+n.x*.2));vec3 c=uBody*(.4+.6*(.5+.5*n.y))+film*film*(.05+.55*f)+uRim*f*.5;c+=uTip*vTip*(.18+.9*uPress)*(.4+.6*nv);gl_FragColor=vec4(c,1.);${OUT}}`;
// the vignette is laid out in angles from each eye's own axis, so both eyes see the very same ring at infinity
const VEIL_V = `uniform float uIn;varying float vA;void main(){vA=position.z;float r=position.z<.5?uIn:position.z<1.5?uIn+.42:9.;
vec4 p=projectionMatrix*vec4(position.xy*r,-1.,1.);gl_Position=vec4(p.xy,0.,p.w);}`;
const VEIL_F = `uniform vec3 uC;uniform float uA;varying float vA;void main(){gl_FragColor=vec4(uC,smoothstep(0.,1.,min(vA,1.))*uA);${OUT}}`;

/** Parts shared by hands.js and flat.js. Geometry and programs exist once however many wands there are. */
export function makeGear(THREE) {
  const C = (h) => new THREE.Color(h), bin = [], keep = (g) => { bin.push(g); return g; };
  const LOOK = { lime: C('#E8FF65'), fae: C('#D9A5FF'), purple: C('#7200C9'), magenta: C('#F000A8'), cyan: C('#25D9FF'), night: C('#171020'), dark: C('#100817'), white: C('#ffffff') };
  function mesh(geometry, vertexShader, fragmentShader, uniforms, more, order) {
    const m = new THREE.Mesh(geometry, keep(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, toneMapped: false, ...more })));
    m.frustumCulled = false; m.renderOrder = order; return m;
  }
  const air = { transparent: true, depthWrite: false }, over = { ...air, depthTest: false };
  // light with a body: it adds, and where it is solid it covers, so it shows on white paper and over a real room as well
  const lit = { ...air, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

  const strip = keep(new THREE.BufferGeometry()); {
    const p = [], ix = [], n = 40;
    for (let i = 0; i <= n; i++) { p.push(i / n, -1, 0, i / n, 1, 0); if (i < n) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
    strip.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); strip.setIndex(ix);
  }
  const quad = keep(new THREE.PlaneGeometry(2, 2)), plate = keep(new THREE.PlaneGeometry(2, 2)); plate.rotateX(-Math.PI / 2);
  // a wand is a six-sided crystal in one hand's length, a thread of glass, and a bead of light at its tip
  const cut = (profile, sides) => { const g = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), sides), flat = g.toNonIndexed(); g.dispose(); flat.rotateX(Math.PI / 2); flat.deleteAttribute('uv'); return flat; };
  const crystal = cut([[0, .066], [.0044, .06], [.0088, .042], [.0098, .02], [.0082, -.008], [.0062, -.019], [.0084, -.0215], [.0084, -.0265], [.0056, -.029], [.0034, -.036], [.0017, -.06], [.0016, -.087]], 6), bead = cut([[0, -.0848], [.0026, -.0855], [.0045, -.0874], [.0052, -.09], [.0045, -.0926], [.0026, -.0945], [0, -.0952]], 14);
  crystal.computeVertexNormals();
  const rod = keep(new THREE.BufferGeometry()); for (const k of ['position', 'normal']) rod.setAttribute(k, new THREE.Float32BufferAttribute([...crystal.attributes[k].array, ...bead.attributes[k].array], 3));
  crystal.dispose(); bead.dispose();
  const bones = keep(new THREE.BufferGeometry()); {
    const pairs = [[1, 2], [2, 3], [3, 4]]; for (let f = 5; f < JOINTS; f += 5) for (let k = 0; k < 4; k++) pairs.push([f + k, f + k + 1]);
    const webs = pairs.length; pairs.push([0, 1], [0, 5], [0, 10], [0, 15], [0, 20], [6, 11], [11, 16], [16, 21]);   // the palm, and the skin between the knuckles
    const p = [], b = [], ix = [], around = 10, rows = [-1, -.72, 0, 0, .72, 1];
    pairs.forEach(([i, j], bone) => {
      const base = p.length / 3, thick = bone < webs ? 1 : 0.8;
      rows.forEach((y, row) => { const w = Math.sqrt(1 - y * y); for (let k = 0; k < around; k++) { const a = (k / around) * Math.PI * 2; p.push(Math.cos(a) * w * thick, y * thick, Math.sin(a) * w * thick); b.push(i, j, row > 2 ? 1 : 0, j === THUMB || j === INDEX ? 1 : 0); } });
      for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < around; k++) { const a = base + r * around + k, c = base + r * around + ((k + 1) % around); ix.push(a, a + around, c, c, a + around, c + around); }
    });
    bones.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); bones.setAttribute('bone', new THREE.Float32BufferAttribute(b, 4)); bones.setIndex(ix);
  }
  const ringed = keep(new THREE.BufferGeometry()); {
    const p = [], ix = [], n = 48;
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; for (let r = 0; r < 3; r++) p.push(Math.cos(a), Math.sin(a), r); if (i < n) for (let r = 0; r < 2; r++) { const k = i * 3 + r; ix.push(k, k + 1, k + 3, k + 3, k + 1, k + 4); } }
    ringed.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); ringed.setIndex(ix);
  }
  return {
    LOOK,
    /** A thrown or straight line of light: from uO, uV * t, falling with uG, drawn until uT. */
    beam: (width, dash) => mesh(strip, BEAM_V, BEAM_F, { uO: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector3(0, 0, -1) }, uG: { value: 0 }, uT: { value: 1 }, uW: { value: width }, uA: { value: 0 }, uDash: { value: dash }, uTime: { value: 0 },
      uCore: { value: LOOK.lime.clone() }, uEdge: { value: LOOK.purple.clone() } }, { ...over, side: THREE.DoubleSide }, 1200),
    /** A small light that turns to every eye. `min` keeps it visible from afar: its radius never gets under that share of the distance. */
    dot: (min, onTop) => mesh(quad, DOT_V, DOT_F, { uP: { value: new THREE.Vector3() }, uR: { value: 0.02 }, uMin: { value: min }, uC: { value: LOOK.lime.clone() }, uA: { value: 0 }, uRing: { value: 0 }, uSolid: { value: 1 } }, onTop ? { ...lit, depthTest: false } : lit, onTop ? 1210 : 60),
    ring: () => mesh(plate, RING_V, RING_F, { uCore: { value: LOOK.lime.clone() }, uEdge: { value: LOOK.purple.clone() }, uA: { value: 0 }, uTime: { value: 0 } }, { ...air, side: THREE.DoubleSide }, 58),
    wand: () => mesh(rod, WAND_V, WAND_F, { uBody: { value: C('#3A1468') }, uRim: { value: LOOK.fae.clone() }, uLed: { value: LOOK.lime.clone() }, uTip: { value: LOOK.lime.clone() }, uPress: { value: 0 }, uTime: { value: 0 } }, { side: THREE.DoubleSide }, 0),
    hand: () => mesh(bones, HAND_V, HAND_F, { uJ: { value: new Float32Array(JOINTS * 4) }, uBody: { value: C('#3A1468') }, uRim: { value: LOOK.fae.clone() }, uTip: { value: LOOK.lime.clone() }, uPress: { value: 0 } }, { side: THREE.DoubleSide }, 0),
    veil: () => mesh(ringed, VEIL_V, VEIL_F, { uIn: { value: 3 }, uA: { value: 1 }, uC: { value: LOOK.dark.clone() } }, { ...over, side: THREE.DoubleSide }, 1100),
    dispose() { for (const b of bin) b.dispose(); }
  };
}

/** Where somebody's eyes are, in the world: position, quaternion, forward, yaw. An Object3D, so it goes wherever three wants one. */
export function makeHead(THREE) {
  const h = new THREE.Object3D(); h.matrixAutoUpdate = false; h.forward = new THREE.Vector3(0, 0, -1); h.yaw = 0;
  h.sync = () => { h.forward.set(0, 0, -1).applyQuaternion(h.quaternion); h.yaw = yawOf(h.quaternion); h.updateMatrix(); h.matrixWorld.copy(h.matrix); return h; };
  h.position.set(0, 1.6, 0); return h.sync();
}

/** The colour the pen would draw with now, for lights that show it before anything is painted. Hue in degrees. */
export const penHue = (P, t) => (P.colorLaw === 'laser' ? P.hue : P.colorLaw === 'gooae' ? [72, 316, 280, 172][Math.floor(t * 0.5) % 4] : (280 + t * 40 * (0.2 + P.spectral)) % 360);

/** Where a player stands to begin with, and comes back to: the painting is straight ahead of here in every place. */
export const HOME = Object.freeze({ x: 0, z: 0, yaw: 0 });

/** Next in the list of tools, from any of them. */
export const nextTool = (tool, step = 1) => { const n = TOOLS.length, i = TOOLS.findIndex((e) => e[0] === tool); return TOOLS[(((i + step) % n) + n) % n]; };

export function makeHands({ THREE, renderer, scene, rig, paint, pens, docks, mirrors = null, places, state, still: calm = false, prefs = { ...PREFS }, actions = {} }) {
  const P = state.P, gear = makeGear(THREE), { LOOK } = gear, object = new THREE.Group(), front = new THREE.Group(); object.name = 'hands'; object.matrixAutoUpdate = front.matrixAutoUpdate = false;
  object.renderOrder = 20; front.renderOrder = 2000; object.add(front); scene.add(object);   // three sorts by group first: tips over the paint (10), beams and the vignette over the docks
  const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), a3 = V(), b3 = V(), c3 = V(), q1 = Q(), m1 = new THREE.Matrix4(), unpaint = new THREE.Matrix4(), unturn = Q();
  const head = makeHead(THREE), headL = { x: 0, y: 0, z: 0 }, headQ = Q(), now = { x: 0, y: 0, z: 0, yaw: 0 }, eye = { x: 0, y: 0, z: 0 }, spot = { x: 0, z: 0 }, push = { x: 0, y: 0 }, going = { x: 0, z: 0 };
  const grabbed = makeWorldGrab(), veil = gear.veil(), arc = gear.beam(0.011, 9), ring = gear.ring(), land = { ok: false, x: 0, y: 0, z: 0, t: 0 }, thrown = V();
  let session = null, space = null, ground = 0, lift = 0, liftGoal = 0, seatWas = null, settled = 0, flow = 0, flowGoal = 0, jump = null, aim = null, placeT = 0, homing = false, stretch = 1, idle = 0, probeAt = 0, dt = 0, t = 0, lone = false, still = calm, tall = 0, fresh = false, summon = false, gazing = null;
  veil.visible = arc.visible = ring.visible = false; front.add(veil, arc); object.add(ring);

  // ---- one hand ----
  function makeSide(id) {
    const s = {
      id, source: null, kind: null, seen: false, blind: 0, sure: false, role: null,
      does: 'idle',                    // what the trigger or pinch is doing: idle | soon | paint | again | dock | stretch | world | carry | spent
      holds: null, world: false,       // what the grip (or a pinch) has: a thing { move(), end() }, or the painting
      rayP: V(), rayQ: Q(), gripP: V(), gripQ: Q(),                     // in the rig
      tip: V(), at: { position: V(), quaternion: Q() }, dir: V(), up: V(), finger: V(), palm: V(), ray: { origin: V(), direction: V() }, last: V(), speed: 0,
      trigger: makeButton({ on: 0.12, off: 0.06 }), grip: makeButton({ on: 0.5, off: 0.3 }), one: makeButton(), two: makeButton({ hold: 0.8 }), click: makeButton(), menu: makeButton(), flick: makeFlick(), sx: 0, sy: 0,
      hit: null, near: 0, touching: null, poked: false, byTip: false, calm: 0, scrolls: false, since: 0, menuAt: -9, buzzT: 0, shine: 0, len: 0.5, gap: 0.1, pull: 0, squeeze: 0,
      joints: null, poses: new Float32Array(JOINTS * 16), radii: new Float32Array(JOINTS), steady: makeSteady(),
      pen: { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: -1, ux: 0, uy: 1, uz: 0, press: 0, size: 1, t: 0 }, waiting: [], waits: 0,
      wand: gear.wand(), glove: gear.hand(), glow: gear.dot(0.004), beam: gear.beam(0.0022, 0), mark: gear.dot(0.007, true), hue: 0
    };
    for (let i = 0; i < 16; i++) s.waiting.push({ ...s.pen });
    s.mark.material.uniforms.uRing.value = 1;
    for (const m of [s.wand, s.glove, s.glow, s.beam, s.mark]) { m.visible = false; (m === s.beam || m === s.mark ? front : object).add(m); }
    return s;
  }
  const left = makeSide('left'), right = makeSide('right'), sides = [left, right], other = (s) => (s === left ? right : left);

  const buzz = (s, strength, ms) => {
    const g = s.source && s.source.gamepad, a = g && ((g.hapticActuators && g.hapticActuators[0]) || g.vibrationActuator); if (!a) return;
    try { const p = a.pulse ? a.pulse(strength, ms) : a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength }); if (p && p.catch) p.catch(() => {}); } catch { /* a controller that cannot shake is still a controller */ }
  };
  const say = (text) => { if (docks.say) docks.say(text); };

  // ---- 🌀 strokes: every one that begins here ends here, once ----
  /** The pen of this hand, in the painting's own space, into `out`. */
  function penAt(s, out) {
    a3.copy(s.tip).applyMatrix4(unpaint); out.x = a3.x; out.y = a3.y; out.z = a3.z;
    a3.copy(s.dir).applyQuaternion(unturn); out.dx = a3.x; out.dy = a3.y; out.dz = a3.z;
    a3.copy(s.up).applyQuaternion(unturn); out.ux = a3.x; out.uy = a3.y; out.uz = a3.z;
    out.press = s.kind === 'wand' && s.source.gamepad ? pressure(s.trigger.value) : 0.6; out.size = 1 / paint.scale.x; out.t = t; return out;
  }
  const paints = (s) => s.does === 'paint';
  function start(s) {
    s.does = 'paint'; s.since = t; s.buzzT = 0; homing = false; did.add('paint');
    if (s.waits) { pens.down(s.id, s.waiting[0]); for (let i = 1; i < s.waits; i++) pens.move(s.id, s.waiting[i]); s.waits = 0; } else pens.down(s.id, penAt(s, s.pen));
    buzz(s, 0.25, 18);
  }
  function stop(s) { if (!paints(s)) return; s.does = 'spent'; pens.up(s.id); }
  /** The ground moved under a stroke, or the tool changed in the middle of it: it ends here, and a path goes on from where the hand is next. */
  function cut(s) { if (!paints(s)) return; stop(s); if (PATHS.has(P.tool)) s.does = 'again'; }
  const cutAll = () => { cut(left); cut(right); };

  /** Lets go of everything a hand has, without firing any button it was on: tracking went, the session ended, the hand became a controller. */
  function drop(s, goesOn = false) {
    const path = goesOn && (paints(s) || s.does === 'again') && PATHS.has(P.tool);      // out of sight for a moment with the trigger held: the path goes on where the hand comes back
    stop(s); letGo(s);
    if (s.does === 'dock' || s.touching) { if (docks.cancel) docks.cancel(s.id); else docks.release(s.id); }
    if (docks.hover) docks.hover(s.id, null);
    s.does = 'idle'; s.touching = s.hit = null; s.near = 0; s.waits = 0; s.scrolls = false; s.speed = 0; s.steady.reset();
    for (const b of [s.trigger, s.grip, s.one, s.two, s.click, s.menu]) if (b === s.trigger && path) b.reset(); else b.mute();
    s.flick.mute(); s.sx = s.sy = 0;
    if (aim === s) aim = null;
  }
  function letGo(s) {
    if (s.holds) { const h = s.holds; s.holds = null; h.end(); }
    s.world = false;
  }

  // ---- what a hand can pick up ----
  function seize(s) {
    if (paints(s) || s.does === 'dock' || s.touching) return false;
    const hit = s.hit, mirror = mirrors && P.mirror === 'hand' && mirrors.hand, p = s.at.position, q = s.at.quaternion;
    if (mirror && !s.byTip) for (const from of [p, s.tip]) {     // what is in the hand comes before what the ray behind it points at
      const h = !s.holds && mirror.grab(from.x, from.y, from.z, q.x, q.y, q.z, q.w); if (h) s.holds = { move() { h.turn(q.x, q.y, q.z, q.w); h.move(from); }, end: () => h.release() };
    }
    if (s.holds) { buzz(s, 0.5, 28); return true; }
    if (hit && hit.kind === 'grab') { docks.press(hit, s.id); s.holds = { dock: true, move: () => haul(s), end: () => docks.release(s.id) }; }
    else if (hit) return false;                     // a hand closing on a button is not a wish to throw the painting about
    if (!s.holds && pens.grabHolo && (P.tool === 'holo' || s.kind === 'wand')) {
      penAt(s, s.pen); const h = pens.grabHolo(s.pen.x, s.pen.y, s.pen.z), move = () => { q1.copy(unturn).multiply(q); h.turn(q1.x, q1.y, q1.z, q1.w); h.move(penAt(s, s.pen)); };
      if (h) { move(); s.holds = { move, end: () => h.release() }; }
    }
    if (!s.holds) { if (s.kind !== 'wand') return false; s.world = true; homing = false; did.add('grab'); }
    buzz(s, 0.5, 28); return true;
  }
  /** Drags on a dock what was pressed: by the finger that touched it, else by the pointing ray. */
  const haul = (s) => docks.drag(s.id, s.byTip ? (s.kind === 'hand' ? s.finger : s.tip) : s.ray);

  // ---- buttons ----
  const isOff = (s) => s.role === 'off';
  function summonOrHide() { did.add('dock'); if (docks.visible) docks.toggle(); else { docks.toggle(); if (docks.summon) docks.summon(head); } }
  function begin(s) {
    if (s.holds || s.world || s.touching) { s.does = 'spent'; return; }
    if (s.hit) { docks.press(s.hit, s.id); s.does = 'dock'; buzz(s, 0.55, 22); return; }
    const o = other(s);
    if (P.trailTouch && isOff(s) && paints(o)) { s.does = 'stretch'; return; }
    if (s.kind !== 'hand') { start(s); return; }
    if ((isOff(s) || lone) && palmed(s)) { if (t - s.menuAt > 0.6) summonOrHide(); s.does = 'spent'; return; }
    if (seize(s)) { s.does = 'carry'; return; }
    if (o.kind === 'hand' && o.world) { s.does = 'world'; s.world = true; return; }       // the other one never let go of the painting: this one takes it again
    if (o.kind === 'hand' && (o.does === 'soon' || (paints(o) && t - o.since < TOGETHER))) {
      const speck = paints(o) && (pens.stroke ? pens.stroke(o.id) : true); stop(o); o.waits = 0; if (speck && actions.undo) actions.undo(speck === true ? undefined : speck);   // the first of two pinches was never meant to paint
      s.does = o.does = 'world'; s.world = o.world = true; homing = false; did.add('grab'); return;
    }
    s.does = 'soon'; s.since = t; s.waits = 0;
  }
  const palmed = (s) => { a3.copy(head.position).sub(s.at.position); const d = a3.length(); return d > 0.12 && d < 0.75 && a3.dot(s.palm) / d > 0.72; };

  function act(s) {
    const edge = s.trigger.update(s.pull, dt);
    if (paints(s) && pens.stroke && pens.stroke(s.id) === undefined) s.does = PATHS.has(P.tool) ? 'again' : 'spent';      // Clear or Undo took the stroke out of this hand
    if (edge === 1) begin(s);
    if (s.does === 'soon') {
      if (s.waits < s.waiting.length) penAt(s, s.waiting[s.waits++]);
      if (!s.trigger.down || t - s.since >= SOON) start(s);
    } else if (s.does === 'again') { if (s.trigger.down && !homing) start(s); }     // while the painting is still gliding home it would draw a line nobody made
    else if (paints(s) && s.trigger.down) {
      pens.move(s.id, penAt(s, s.pen)); s.buzzT += dt;
      if (s.buzzT > 0.05) { s.buzzT = 0; if (s.speed > 0.06) buzz(s, Math.min(0.3, 0.03 + s.speed * 0.11 * (0.4 + s.pen.press)), 45); }
    } else if (s.does === 'dock') haul(s);
    if (edge === -1) {
      if (paints(s)) stop(s); else if (s.does === 'dock') { docks.release(s.id); buzz(s, 0.3, 14); } else if (s.does === 'world' || s.does === 'carry') letGo(s);
      s.does = 'idle';
    }

    const g = s.grip.update(s.squeeze, dt);
    if (g === 1 && s.kind === 'wand') seize(s); else if (g === -1 && s.kind === 'wand' && (s.holds || s.world)) { letGo(s); buzz(s, 0.2, 14); }
    if (s.holds) s.holds.move();

    s.one.update(s.b1, dt); s.two.update(s.b2, dt); s.click.update(s.b3, dt);
    if (s.menu.update(s.b4, dt) === 1 && s.does !== 'spent') { s.menuAt = t; summonOrHide(); }     // Quest's own palm pinch, when the browser passes it on
    if (s.one.down && s.one.held === 0) { if (isOff(s)) { const n = nextTool(P.tool); state.set({ tool: n[0] }); say(n[1]); } else { if (actions.undo) actions.undo(); say('Undo'); } buzz(s, 0.35, 16); }
    if (s.click.down && s.click.held === 0) { if (isOff(s)) { state.set({ hold: !P.hold }); say(P.hold ? 'Light stays' : 'Light goes on'); } else say(state.nextWorld()); buzz(s, 0.4, 20); }
    if (s.two.long) { (actions.recentre || recentre)(); buzz(s, 0.6, 60); } else if (s.two.tap) { summonOrHide(); buzz(s, 0.35, 16); }
  }

  // ---- docks: what each hand points at or touches ----
  function reach(s) {
    const busy = paints(s) || s.does === 'soon' || s.does === 'again' || s.does === 'world' || s.does === 'carry' || s.does === 'stretch' || s.holds || s.world;
    if (busy) { if (s.touching) { docks.release(s.id); s.touching = null; } if (s.hit || s.near > 0) docks.hover(s.id, null); s.hit = null; s.near = 0; return; }
    const tip = s.kind === 'hand' ? s.finger : s.tip, wide = s.kind === 'hand' ? 0.008 : 0.006;
    if (s.touching) {
      if (docks.poke(tip, wide + 0.012)) docks.drag(s.id, tip); else { docks.release(s.id); s.touching = null; s.calm = 0.15; buzz(s, 0.25, 12); }
      s.hit = s.touching; return;
    }
    s.calm = Math.max(0, s.calm - dt);
    const poke = s.does === 'idle' && !s.gaze && docks.poke(tip, wide);
    if (poke && !s.calm && !s.poked && poke.kind !== 'grab') { s.touching = s.hit = poke; docks.press(poke, s.id); buzz(s, 0.6, 24); }
    else { const h = poke || docks.hit(s.ray); s.hit = h && (poke || h.distance < FAR) ? h : null; }
    s.poked = !!poke; if (s.does !== 'dock') s.byTip = !!poke;
    if (docks.hover(s.id, s.hit)) buzz(s, 0.16, 9);
    // one feeler a frame, 5° beside the ray, so the beam already glimmers when it comes near a dock
    if (s.hit) s.near = 1; else {
      const a = probeAt * 2.4; c3.crossVectors(s.dir, s.up); b3.copy(s.ray.direction); s.ray.direction.addScaledVector(s.up, Math.sin(a) * 0.09).addScaledVector(c3, Math.cos(a) * 0.09).normalize();
      const h = docks.hit(s.ray); s.ray.direction.copy(b3); s.near = h && h.distance < FAR ? Math.max(s.near, 0.5) : Math.max(0, s.near - dt * 3);
    }
  }

  // ---- reading the headset ----
  function connect(s, source) {
    if (s.source) drop(s);
    s.source = source; s.kind = !source ? null : source.hand ? 'hand' : source.targetRayMode === 'tracked-pointer' ? 'wand' : 'touch';
    s.joints = s.kind === 'hand' ? [...source.hand.values()] : null; s.seen = s.sure = false; s.blind = 0; s.flick.mute(); s.gaze = !!source && source.targetRayMode === 'gaze';
    // the trigger that pressed "Enter VR" is still down when the room opens. A finger on a screen only exists while it presses
    for (const b of [s.trigger, s.grip, s.one, s.two, s.click, s.menu]) if (s.kind === 'touch') b.reset(); else b.mute();
  }
  function assign() {
    const wants = { left: null, right: null }, list = session.inputSources;
    for (let i = 0; i < list.length; i++) { const c = list[i], h = c.handedness; if (h === 'left' || h === 'right') wants[h] = wants[h] && wants[h].targetRayMode === 'tracked-pointer' ? wants[h] : c; }
    for (let i = 0; i < list.length; i++) { const c = list[i]; if (c.handedness === 'none') { if (!wants.right || wants.right === c) wants.right = c; else if (!wants.left) wants.left = c; } }   // fingers on a phone's screen, and the one button of a cardboard viewer
    for (const s of sides) if (s.source !== wants[s.id]) {
      if (!wants[s.id] && s.kind === 'touch') { s.pull = 0; act(s); }        // a finger that leaves the screen has let go, it was not lost
      connect(s, wants[s.id]);
    }
    const main = prefs.lefty ? left : right, back = other(main), first = main.source ? main : back; lone = !(left.source && right.source);
    for (const s of sides) { const role = !s.source ? null : s === first ? 'main' : 'off'; if (s.role !== role) { s.role = role; s.flick.mute(); if (aim === s) aim = null; } }
  }
  const setPose = (pose, p, q) => { const o = pose.transform.position, r = pose.transform.orientation; p.set(o.x, o.y, o.z); q.set(r.x, r.y, r.z, r.w); };

  /** Buttons and poses of one hand, still in the rig's space. */
  function read(s, frame) {
    const c = s.source; s.pull = s.squeeze = 0; s.b1 = s.b2 = s.b3 = s.b4 = false; s.sx = s.sy = 0;
    if (!c) return;
    const pose = frame.getPose(c.targetRaySpace, space); let ok = !!pose;
    if (pose) {
      setPose(pose, s.rayP, s.rayQ);
      // a controller out of the cameras' sight goes on by dead reckoning: good for a moment, then it drifts through the room
      if (!pose.emulatedPosition) { s.sure = true; s.blind = 0; } else if (s.sure && (s.blind += dt) > 0.5) ok = false;
      const g = s.kind !== 'hand' && c.gripSpace && frame.getPose(c.gripSpace, space); if (g) setPose(g, s.gripP, s.gripQ); else { s.gripP.copy(s.rayP); s.gripQ.copy(s.rayQ); }
    }
    const pad = c.gamepad, b = pad && pad.buttons, on = (i) => !!(b && b[i] && b[i].pressed);
    if (s.kind === 'hand') ok = readFingers(s, frame, on(0)) && ok;
    else if (s.kind === 'touch') s.pull = s.gaze && gazing !== c ? 0 : 1;
    else if (b) {
      s.pull = b[0] ? b[0].value : 0; s.squeeze = b[1] ? b[1].value : 0; s.b1 = on(4); s.b2 = on(5); s.b3 = on(3);
      const x = pad.axes, k = x.length > 3 ? 2 : 0; s.sx = x[k] || 0; s.sy = x[k + 1] || 0;
    }
    if (s.kind === 'hand') s.b4 = on(4);
    if (!ok) { if (s.seen) drop(s, true); s.seen = false; return; }
    if (!s.seen) { s.seen = true; s.last.set(NaN, 0, 0); }
  }
  function readFingers(s, frame, pressed) {
    const j = s.poses;
    if (!frame.fillPoses(s.joints, space, j) && !(Number.isFinite(j[INDEX * 16 + 12]) && Number.isFinite(j[THUMB * 16 + 12]) && Number.isFinite(j[12]))) return false;
    frame.fillJointRadii(s.joints, s.radii);
    const at = (i, k) => j[i * 16 + 12 + k], gap = Math.hypot(at(INDEX, 0) - at(THUMB, 0), at(INDEX, 1) - at(THUMB, 1), at(INDEX, 2) - at(THUMB, 2));
    s.pull = pressed || gap < 0.013 ? 1 : gap > 0.027 ? 0 : s.trigger.down ? 0.5 : 0;
    s.gap = gap; return true;
  }

  /** The same hand in the world, once the player has been moved. */
  function placeHand(s) {
    if (!s.seen) return;
    const W = rig.matrixWorld, turn = rig.quaternion;
    s.ray.origin.copy(s.rayP).applyMatrix4(W); q1.copy(turn).multiply(s.rayQ); s.ray.direction.set(0, 0, -1).applyQuaternion(q1); s.at.quaternion.copy(q1);
    if (s.kind === 'hand') {
      const j = s.poses, at = (i, v) => v.set(j[i * 16 + 12], j[i * 16 + 13], j[i * 16 + 14]);
      at(INDEX, s.finger); at(THUMB, a3); s.tip.copy(s.finger).add(a3).multiplyScalar(0.5); s.steady.update(s.tip, dt); s.tip.applyMatrix4(W); s.finger.applyMatrix4(W);
      at(KNUCKLE, a3).applyMatrix4(W); s.dir.copy(s.tip).sub(a3).normalize();
      m1.fromArray(j, WRIST); s.at.quaternion.setFromRotationMatrix(m1).premultiply(turn); s.at.position.copy(s.tip);
      s.up.set(0, 1, 0).applyQuaternion(s.at.quaternion); s.palm.copy(s.up).negate(); s.up.addScaledVector(s.dir, -s.up.dot(s.dir)).normalize();
    } else {
      s.dir.copy(s.ray.direction); s.up.set(0, 1, 0).applyQuaternion(q1); s.palm.set(0, 0, 0);
      if (s.kind === 'touch') { if (s.source.gripSpace) s.tip.copy(s.gripP).applyMatrix4(W); else s.tip.copy(s.ray.origin).addScaledVector(s.dir, 0.9); s.at.position.copy(s.tip); }
      else { s.tip.copy(s.ray.origin).addScaledVector(s.dir, WAND); s.at.position.copy(s.gripP).applyMatrix4(W); }
    }
    s.speed = Number.isFinite(s.last.x) && dt > 0 ? ease(s.speed, s.tip.distanceTo(s.last) / dt, dt, 0.05) : 0; s.last.copy(s.tip);
  }

  // ---- 🕷️ moving the player ----
  const floorAt = (x, z) => { const y = places && places.floor ? places.floor(x, z) : 0; return y === undefined ? null : y; };
  const radius = () => (places && places.bounds ? places.bounds.radius : 8);
  const seeThrough = () => !!session && !!session.environmentBlendMode && session.environmentBlendMode !== 'opaque' && P.place === 'room';
  function readRig() { now.x = rig.position.x; now.y = rig.position.y; now.z = rig.position.z; now.yaw = yawOf(rig.quaternion); }
  function writeRig() { rig.position.set(now.x, now.y, now.z); rig.rotation.set(0, now.yaw, 0); }
  /** A leap to a spot. With a blink of the eyes over a virtual floor, at once in a real room, which does not move with us. */
  function leap(x, z, yaw) { if (jump) return; jump = { x, z, yaw, t: seeThrough() ? BLINK_IN : 0, done: false }; }
  function arrive(x, z, yaw) {
    cutAll(); if (yaw !== null) now.yaw = wrap(yaw - yawOf(headQ)); standAt(now, headL, x, z); going.x = going.z = 0;
    const y = floorAt(x, z); if (y !== null) ground = y; now.y = ground + lift;
  }
  /** Back to the middle, facing the painting, and the painting back to where it began. */
  function recentre() { if (!session) return; cutAll(); jump = null; leap(HOME.x, HOME.z, HOME.yaw); jump.home = true; measureSeat(); homing = !left.world && !right.world; }
  function measureSeat() { liftGoal = liftFor(headL.y, prefs.seat); seatWas = prefs.seat; tall = 0; }
  /**
   * The headset's own "reset view": the rig's space lies elsewhere from the next pose on. 💀 Left alone that throws the player to wherever walking
   * and turning have put the rig's origin, and whatever a hand holds along with them. So it is our own recentre, only without the blink.
   */
  function reset() {
    cutAll();
    for (const s of sides) { if (s.does === 'dock' || s.touching) { if (docks.cancel) docks.cancel(s.id); else docks.release(s.id); } letGo(s); s.touching = s.hit = null; if (s.does !== 'idle' && s.does !== 'again') s.does = 'spent'; s.waits = 0; s.steady.reset(); s.last.set(NaN, 0, 0); }
    grabbed.release(); aim = jump = null; if (settled > 0) fresh = homing = true;
  }

  function move() {
    readRig(); flowGoal = 0;
    if (settled === 0) arrive(now.x, now.z, now.yaw);     // wherever the headset woke up in the real room: you go on where the flat screen was
    else if (fresh) { arrive(HOME.x, HOME.z, HOME.yaw); settled = 0.01; summon = docks.visible; }
    fresh = false;
    if (settled < 0.6) {                                  // the height of the first poses can still be from nowhere
      settled += dt;
      if (settled >= 0.6) measureSeat();
    } else if (prefs.seat !== seatWas) measureSeat();
    else if (liftGoal > 0 && headL.y > STOOD_UP) { if ((tall += dt) > 1) { liftGoal = 0; tall = 0; } } else tall = 0;     // up from the chair: no longer a giant
    lift = Math.abs(liftGoal - lift) < 0.001 ? liftGoal : ease(lift, liftGoal, dt, 0.25);

    inWorld(now, headL, eye); going.goalX = going.goalZ = 0;
    for (const s of sides) {
      if (!s.seen || s.kind !== 'wand') { if (aim === s) aim = null; continue; }
      const over = s.holds ? s.holds.dock : s.hit && !s.world && (!docks.scrolls || docks.scrolls(s.id)); // over a long panel the stick scrolls; carrying one it brings it nearer or further
      if (Math.hypot(s.sx, s.sy) < 0.2) s.scrolls = false; else if (over && s.flick.at === null && Math.abs(s.sy) > 0.35) { s.scrolls = true; s.flick.mute(); }
      if (s.scrolls) { if (docks.scroll) docks.scroll(s.id, s.sy * dt * 0.9); continue; }
      const walks = isOff(s) && prefs.move !== 'teleport', pushed = s.flick.update(s.sx, s.sy);
      if (walks) {
        stick(s.sx, s.sy, push); const yaw = now.yaw + yawOf(headQ), c = Math.cos(yaw), n = Math.sin(yaw);
        going.goalX = (c * push.x + n * push.y) * WALK_SPEED; going.goalZ = (c * push.y - n * push.x) * WALK_SPEED; continue;
      }
      if (pushed === 'forward' && !aim) aim = s;
      if (pushed === 'back') { const yaw = now.yaw + yawOf(headQ); step(Math.sin(yaw) * HALF_STEP, Math.cos(yaw) * HALF_STEP); buzz(s, 0.3, 14); }
      if (prefs.turn === 'smooth') { if (s.flick.at === 'left' || s.flick.at === 'right') { const v = clamp((Math.abs(s.sx) - 0.35) / 0.6, 0, 1); turnAbout(now, headL, -Math.sign(s.sx) * v * TURN_SPEED * dt); flowGoal = Math.max(flowGoal, 0.35 + 0.5 * v); } }
      else if (pushed === 'left' || pushed === 'right') { cutAll(); turnAbout(now, headL, pushed === 'left' ? SNAP : -SNAP); buzz(s, 0.3, 14); }
      if (aim === s && s.flick.gone === 'forward') { if (land.ok) { leap(land.x, land.z, null); buzz(s, 0.55, 30); did.add('go'); } aim = null; }
    }
    going.x = ease(going.x, going.goalX, dt, 0.08); going.z = ease(going.z, going.goalZ, dt, 0.08);
    const v = Math.hypot(going.x, going.z); if (v > 0.01) { walk(going.x * dt, going.z * dt); flowGoal = Math.max(flowGoal, Math.min(1, v / WALK_SPEED + 0.25)); did.add('go'); }

    if (placeT > 0 && (placeT -= dt) <= 0) {              // a new world under our feet: is there anything to stand on?
      inWorld(now, headL, eye); if (floorAt(eye.x, eye.z) === null || Math.hypot(eye.x, eye.z) > radius()) { leap(HOME.x, HOME.z, HOME.yaw); }
    }
    if (jump) {
      jump.t += dt; if (!jump.done && jump.t >= BLINK_IN) { jump.done = true; arrive(jump.x, jump.z, jump.yaw); if (jump.home) summon = docks.visible; }
    }
    inWorld(now, headL, eye); const y = floorAt(eye.x, eye.z); if (y !== null) ground = y;
    now.y = ease(now.y, ground + lift, dt, 0.1); if (Math.abs(now.y - ground - lift) < 0.0005) now.y = ground + lift;
    writeRig(); rig.updateMatrixWorld(true);
  }
  function walk(dx, dz) { inWorld(now, headL, eye); stride(eye, dx, dz, floorAt, radius(), spot); standAt(now, headL, spot.x, spot.z); }
  function step(dx, dz) { cutAll(); walk(dx, dz); }

  function readHead() {
    const eyes = renderer.xr.getCamera().cameras; if (!eyes.length) return false;
    // this frame's eyes in rig space; `camera` itself is only brought up to date when three renders
    const e = eyes[0].position, f = eyes[eyes.length - 1].position; headL.x = (e.x + f.x) / 2; headL.y = (e.y + f.y) / 2; headL.z = (e.z + f.z) / 2; headQ.copy(eyes[0].quaternion); return true;
  }

  // ---- showing it ----
  function show() {
    const bare = seeThrough();
    for (const s of sides) {
      const on = s.seen && !!s.source; s.wand.visible = on && s.kind === 'wand'; s.glove.visible = on && s.kind === 'hand' && !bare; s.glow.visible = on && s.kind !== 'touch';
      if (!on) { s.beam.visible = s.mark.visible = false; continue; }
      const tip = paints(s) && pens.tip ? pens.tip(s.id) : null, pull = s.kind === 'hand' ? clamp(1 - (s.gap - 0.013) / 0.05, 0, 1) : s.trigger.value;
      s.hue = tip && Number.isFinite(tip.hue) ? tip.hue : penHue(P, still ? 0 : t);
      const g = s.glow.material.uniforms; g.uC.value.setHSL((((s.hue % 360) + 360) % 360) / 360, 1, 0.6); g.uP.value.copy(s.tip);
      g.uR.value = s.kind === 'hand' ? 0.004 + 0.022 * pull : 0.018 + 0.03 * pull * (s.does === 'paint' ? 1 : 0.4); g.uA.value = s.kind === 'hand' ? pull * pull : 0.75 + 0.25 * pull; g.uSolid.value = bare ? 0.6 : 1;
      const w = (s.kind === 'wand' ? s.wand : s.glove), u = w.material.uniforms; u.uTip.value.copy(g.uC.value); u.uPress.value = pull;
      if (s.kind === 'wand') {
        w.position.copy(s.ray.origin); q1.copy(rig.quaternion).multiply(s.rayQ); w.quaternion.copy(q1); u.uTime.value = still ? 0 : t % 1000;
        u.uLed.value.copy(s.does === 'stretch' ? LOOK.cyan : s.world || s.holds ? LOOK.magenta : P.hold ? LOOK.cyan : LOOK.lime);
      } else {
        w.position.copy(rig.position); w.quaternion.copy(rig.quaternion); const J = u.uJ.value, j = s.poses;
        for (let i = 0; i < JOINTS; i++) { const k = i * 16 + 12; if (Number.isFinite(j[k])) { J[i * 4] = j[k]; J[i * 4 + 1] = j[k + 1]; J[i * 4 + 2] = j[k + 2]; J[i * 4 + 3] = (s.radii[i] > 0 ? s.radii[i] : 0.008) * 0.94; } }
        w.material.uniformsNeedUpdate = true;
      }
      // the pointing beam: faint near a dock, clear on it, never while something else is going on
      const b = s.beam.material.uniforms, held = !s.byTip && (s.does === 'dock' || !!(s.holds && s.holds.dock)), far = s.hit && !s.touching && !s.poked && s.hit.point; s.shine = ease(s.shine, held || far ? 1 : s.near * 0.55, dt, 0.06);
      s.beam.visible = s.shine > 0.02 && !s.touching; b.uA.value = s.shine * 0.85; b.uO.value.copy(s.tip); if (far) b.uV.value.copy(s.hit.point).sub(s.tip).normalize(); else b.uV.value.copy(s.ray.direction);
      const reachTo = far ? s.tip.distanceTo(s.hit.point) : 0.55; if (!held || far) s.len = ease(s.len, reachTo, dt, 0.04); b.uT.value = far ? reachTo : s.len;
      s.mark.visible = !!far; if (far) { const k = s.mark.material.uniforms; k.uP.value.copy(s.hit.point); k.uR.value = 0.013; k.uA.value = 0.9; }
    }
    const a = arc.material.uniforms, r = ring.material.uniforms; arc.visible = !!aim; ring.visible = !!aim && land.ok;
    if (aim) {
      a.uO.value.copy(aim.tip); a.uV.value.copy(thrown); a.uG.value = FALL; a.uT.value = land.t; a.uA.value = land.ok ? 0.95 : 0.5; a.uCore.value.copy(land.ok ? LOOK.lime : LOOK.magenta); a.uTime.value = r.uTime.value = still ? 0 : t % 1000;
      ring.position.set(land.x, land.y + 0.012, land.z); ring.rotation.set(0, head.yaw, 0); ring.scale.setScalar(0.4); r.uA.value = 1;
    }
    flow = ease(flow, flowGoal, dt, flowGoal > flow ? 0.1 : 0.28);
    const shut = !jump ? 0 : jump.t < BLINK_IN ? jump.t / BLINK_IN : 1 - (jump.t - BLINK_IN) / BLINK_OUT; if (jump && jump.t > BLINK_IN + BLINK_OUT) jump = null;
    const around = prefs.vignette && !bare ? flow : 0, v = veil.material.uniforms; veil.visible = around > 0.01 || (shut > 0 && !bare);
    v.uIn.value = shut > 0 ? 1.7 * (1 - clamp(shut * 1.25, 0, 1)) - 0.42 * clamp(shut * 1.25, 0, 1) : 1.9 - (still ? 1.5 : 1.3) * around; v.uA.value = shut > 0 ? 1 : Math.min(1, around * 3);
  }

  // ---- 💕 the first half minute: what these hands can do, one thing at a time, and never what they have found out by themselves ----
  const did = new Set(); let coachT = 0, coachAt = 0;
  function coach() {
    const s = main(); if (coachAt >= 4 || !s || s.kind === 'touch') return;
    coachT += dt; if (coachT < (coachAt ? 7 : 1.2) || (coachAt && (paints(left) || paints(right)))) return;
    const bare = s.kind === 'hand', walk = other(s).id === 'left' ? 'Left' : 'Right', turn = s.id;
    const line = [
      ['paint', bare ? 'Pinch and draw: light stays' : 'The trigger paints'],
      ['grab', bare ? 'Pinch with both hands: hold the painting' : 'The grip takes hold of the painting'],
      ['go', bare ? null : prefs.move === 'teleport' ? 'Stick forward: jump. Sideways: turn' : `${walk} stick walks, ${turn} stick turns and jumps`],
      ['dock', bare ? 'Pinch while you look at your palm: the dock' : s.id === 'left' ? 'X undoes, Y hides the dock' : 'A undoes, B hides the dock']
    ][coachAt++];
    if (line[1] && !did.has(line[0])) { did.add(line[0]); coachT = 0; say(line[1]); }
  }
  const main = () => (left.role === 'main' && left.seen ? left : right.role === 'main' && right.seen ? right : null);

  // ---- one frame ----
  function update(step, time, frame) {
    dt = clamp(step, 0, 0.1); t = time;
    if (!session || !frame) return;
    const ref = renderer.xr.getReferenceSpace();
    if (ref !== space) { if (space && space.removeEventListener) space.removeEventListener('reset', reset); space = ref; if (space && space.addEventListener) space.addEventListener('reset', reset); }
    if (!space) return;
    if (!readHead()) return;
    assign();
    const seen = session.visibilityState === undefined || session.visibilityState === 'visible';
    for (const s of sides) if (seen) read(s, frame); else { if (s.seen) drop(s); s.seen = false; }
    move();
    inWorld(now, headL, eye); head.position.set(eye.x, eye.y, eye.z); head.quaternion.copy(rig.quaternion).multiply(headQ); head.sync();
    if (summon) { summon = false; if (docks.summon) docks.summon(head); }
    for (const s of sides) placeHand(s);

    paint.updateMatrixWorld(true); lookIntoPaint(); probeAt++;
    for (const s of sides) if (s.seen) { reach(s); act(s); }
    if (left.world || right.world || grabbed.hands) { grabbed.update(paint, left.world && left.seen ? left.at : null, right.world && right.seen ? right.at : null); paint.updateMatrixWorld(true); }
    else if (homing) { homing = !goHome(paint, dt); paint.updateMatrixWorld(true); }
    const pulls = left.does === 'stretch' ? left : right.does === 'stretch' ? right : null; stretch = pulls ? stretchOf(pulls.trigger.value) : 1;

    if (aim) { thrown.copy(aim.dir).multiplyScalar(JUMP_SPEED); landing(aim.tip, thrown, floorAt, radius(), land); }
    show(); coach();
    const live = sides.some((s) => s.does !== 'idle' || s.holds || s.world || s.grip.down || s.one.down || s.two.down || s.click.down || (s.touching) || Math.hypot(s.sx, s.sy) > 0.2 || (s.hit && s.near === 1 && s.speed > 0.05)); idle = live ? 0 : idle + dt;
  }
  function lookIntoPaint() { unpaint.copy(paint.matrixWorld).invert(); unturn.copy(paint.quaternion).invert(); }

  function onSessionStart(next) {
    onSessionEnd(); session = next; settled = tall = coachT = coachAt = 0; fresh = summon = false; gazing = null; lift = liftGoal = 0; seatWas = prefs.seat; idle = 0; jump = null; flow = 0; stretch = 1; going.x = going.z = 0;
    readRig(); ground = floorAt(now.x, now.z) ?? 0;
    session.addEventListener('visibilitychange', hidden); session.addEventListener('end', onSessionEnd); session.addEventListener('selectstart', press); session.addEventListener('selectend', press);
  }
  /** A viewer that one looks through has no buttons to read, only this. */
  const press = (e) => { const c = e.inputSource; if (c && c.targetRayMode === 'gaze') gazing = e.type === 'selectstart' ? c : null; };
  const hidden = () => { if (session && session.visibilityState !== 'visible') for (const s of sides) { drop(s); s.seen = false; } };
  function onSessionEnd() {
    for (const s of sides) { if (s.source || s.does !== 'idle' || s.holds) connect(s, null); for (const m of [s.wand, s.glove, s.glow, s.beam, s.mark]) m.visible = false; s.role = null; }
    grabbed.release(); aim = jump = null; stretch = 1; veil.visible = arc.visible = ring.visible = false;
    if (space && space.removeEventListener) space.removeEventListener('reset', reset); space = null;
    if (session) { session.removeEventListener('visibilitychange', hidden); session.removeEventListener('end', onSessionEnd); session.removeEventListener('selectstart', press); session.removeEventListener('selectend', press); session = null; }
  }
  const deaf = state.on((keys) => { if (keys.includes('tool')) cutAll(); if (keys.includes('place')) placeT = 0.45; });

  return {
    update, object, head, onSessionStart, onSessionEnd, recentre,
    /** For film.step(): 1 as a rule, up to 60, Infinity while time stands still. */
    get stretch() { return stretch; },
    get painting() { return paints(left) || paints(right); },
    /** A jump is being aimed. */
    get aiming() { return !!aim; },
    get still() { return still; }, set still(v) { still = !!v; },
    /** Seconds since a hand last did anything on purpose. */
    get idle() { return idle; },
    /** Per side, for the wrist palette: { id, kind, seen, role, at: { position, quaternion }, tip, ray, up, palm } in the world. */
    left, right,
    get off() { return left.role === 'off' ? left : right.role === 'off' ? right : null; },
    /** Lights being made right now, in the world: fills and returns `out`. */
    tips(out) {
      out.length = 0;
      for (const s of sides) if (paints(s)) { const p = pens.tip && pens.tip(s.id); if (p) { a3.set(p.x, p.y, p.z).applyMatrix4(paint.matrixWorld); const o = s.lamp || (s.lamp = { x: 0, y: 0, z: 0, hue: 0, power: 0 }); o.x = a3.x; o.y = a3.y; o.z = a3.z; o.hue = p.hue; o.power = p.power; out.push(o); } }
      return out;
    },
    dispose() { onSessionEnd(); deaf(); scene.remove(object); gear.dispose(); }
  };
}
