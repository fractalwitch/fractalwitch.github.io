// 🌙 THE WALLS: what the room is covered with when it is not goo. Here is what every cover stands on, and the quietest of them.
//
//   makeWalls(kit) -> { group, shell, calm, pins, step(F), warm(), hush(), free(), bench }
//     shell   every surface of the room in one piece of geometry, cut out where a door or a window lies on a wall, far to near. Film and splats are drawn on it
//     calm    no goo: Clear, Daylight, Dusk, Stars. In a real room Clear draws nothing at all
//     pins    the visitor's pins, drawn small, for as long as the goo that used to carry them is away
//
// It is fetched with the first cover that is not goo, and not a moment sooner. Lengths are metres, times are seconds, colours are premultiplied.
// A surface lies in its own plane: x and z in it, y out of it. On a wall +z points down.

const SLOTS = 16, HOLES = 8, TRIS = 6000, VERTS = 7000, RINGS = 12, TOUCH = 8, LIFE = 1.8, PINS = 8, TAU = Math.PI * 2;
const NUM = { wall: 0, floor: 1, ceiling: 2, door: 4, window: 5, screen: 5 };      // all the rest is furniture: 3
const RIM = 0.04;                                                                    // how wide the ribbon along every outline is

const clamp = (x, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// ═══════════════════════════════════════════════════════════════ 💦 what film, splats and calm read ═══
const SHELL_GLSL = `
uniform mat4 viewMatrix,projectionMatrix;
uniform mat4 sMat[${SLOTS}]; uniform vec4 sA[${SLOTS}],sB[${SLOTS}],sC[${SLOTS}],sHas[${SLOTS}],sRing[${RINGS}],sTouch[${TOUCH}],sPush[${TOUCH}];
uniform vec3 sLag; uniform float sVoid,sCalm,sLum,sPulse,sBreath,sBeat,sT;
vec4 shAt(vec3 p,float lift){ return projectionMatrix*viewMatrix*(sMat[int(p.z+.5)]*vec4(p.x,lift,p.y,1.)); }
vec3 shEye(vec3 p){ mat4 M=sMat[int(p.z+.5)]; return transpose(mat3(M))*(sLag-transpose(mat3(viewMatrix))*viewMatrix[3].xyz-(M*vec4(p.x,0.,p.y,1.)).xyz); }
// a ring is born small and soft, runs 1.1 m a second, and is gone after ${LIFE} s
float shRing(vec2 p,vec4 has,out vec2 dir){ float h=0.; dir=vec2(0.); for(int i=0;i<3;i++){ if(float(i)>=has.y) break; vec4 r=sRing[int(has.x+.5)+i]; vec2 d=p-r.xy; float l=length(d)+1e-4,x=(l-r.z*1.1)/.055,a=1.-r.z/${LIFE.toFixed(1)}; a=r.w*a*a*smoothstep(0.,.09,r.z)*exp(-x*x); if(a>h) dir=d/l; h=max(h,a); } return h; }
float shTouch(vec2 p,vec4 has,out vec2 to){ float h=0.; to=vec2(9.,0.); for(int i=0;i<2;i++){ if(float(i)>=has.w) break; vec4 t=sTouch[int(has.z+.5)+i]; vec2 d=t.xy-p; float l=dot(d,d),a=t.z*exp(-l/(t.w*t.w)); if(l<dot(to,to)) to=d; h=max(h,a); } return h; }
`;

/** 🧱 The surfaces of the room as one mesh. One draw is in the right order, because the far ones stand first in the index. */
function makeShell(kit) {
  const { THREE } = kit, v4s = (n) => Array.from({ length: n }, () => new THREE.Vector4()), list = [], rows = [];
  const U = { sMat: { value: Array.from({ length: SLOTS }, () => new THREE.Matrix4()) }, sA: { value: v4s(SLOTS) }, sB: { value: v4s(SLOTS) }, sC: { value: v4s(SLOTS) }, sHas: { value: v4s(SLOTS) }, sRing: { value: v4s(RINGS) }, sTouch: { value: v4s(TOUCH) }, sPush: { value: v4s(TOUCH) }, sLag: { value: new THREE.Vector3() } };
  for (const k of ['sVoid', 'sCalm', 'sLum', 'sPulse', 'sBreath', 'sBeat', 'sT']) U[k] = { value: 0 };
  const pos = new THREE.BufferAttribute(new Float32Array(VERTS * 3), 3).setUsage(THREE.DynamicDrawUsage), idx = new THREE.BufferAttribute(new Uint16Array(TRIS * 3), 1).setUsage(THREE.DynamicDrawUsage), geo = new THREE.BufferGeometry(); geo.setAttribute('position', pos); geo.setIndex(idx); geo.setDrawRange(0, 0);
  const EV = 2048, ePos = new THREE.BufferAttribute(new Float32Array(EV * 3), 3), eE = new THREE.BufferAttribute(new Float32Array(EV * 2), 2), eD = new THREE.BufferAttribute(new Float32Array(EV * 2), 2), eI = new THREE.BufferAttribute(new Uint16Array(EV * 3), 1), edge = new THREE.BufferGeometry(); edge.setAttribute('position', ePos); edge.setAttribute('e', eE); edge.setAttribute('d', eD); edge.setIndex(eI); edge.setDrawRange(0, 0);
  const known = Array.from({ length: SLOTS }, (_, slot) => ({ slot, s: null, rev: -1, poly: null, sum: NaN, cut: 0, cls: 0, age: 0, P: [], T: [], E: [], at: 0, n: 0, eye: 0, far: 0, box: new Float32Array(12), on: false, m: new THREE.Matrix4(), inv: new THREE.Matrix4(), rel: new THREE.Matrix4(), host: null, near: 9, coat: 1, go: false, open: false }));      // m: where it is drawn, which after a leap is not at once where it is
  const shell = { geo, edge, list, n: 0, rev: 0, turn: 0, U, GLSL: SHELL_GLSL, F: { dt: 0.016, t: 0, w: 0, out: 0, void: 1, calm: false, tier: 1, level: 3, eye: new THREE.Vector3(), look: new THREE.Vector3(0, 0, -1), presenting: false, rings: null, touches: null, play: null, surfaces: null, pins: null, pulse: 0, breath: 0, lum: 1, time: 0 }, ms: 0, known };
  const inv = new THREE.Matrix4(), v = new THREE.Vector3(), g = new THREE.Vector3(), seat = new THREE.Vector3(1e9, 0, 0), eyeSoft = new THREE.Vector3(1e9, 0, 0);

  // ---- which lies on which: the same rules the goo has, so that a door takes the same place out of a film ----
  const classOf = (s) => (s.kind === 'floor' || s.kind === 'ceiling' || s.kind === 'wall' ? 0 : s.kind === 'door' || s.kind === 'window' || s.kind === 'screen' || Math.abs(s.m.elements[5]) < 0.5 ? 1 : 2);
  const sumOf = (s) => { let x = s.hx * 3.1 + s.hz * 7.7 + s.poly.length; for (let i = 0; i < s.poly.length; i++) x += s.poly[i] * (1 + i * 0.37); return x; };
  const holes = [], opens = (s) => s.kind === 'door' || s.kind === 'window', most = (s) => (opens(s) ? 0.15 : 0.09);      // a headset puts a door a hand's breadth in front of its wall as easily as into it
  /** The guests of a surface as rectangles in its own plane. Number: tells whether anything about them has changed by more than half a centimetre.
   *  A door or a window is drawn in the plane of its wall, just as large as its hole: standing a little before it, it would show the dark behind its own edge. The wall stays whole until it is all there. */
  function guests(k, take) {
    let key = 0, n = 0; if (take) holes.length = 0; if (k.cls) return 0;
    for (const o of known) {
      if (n >= HOLES) break; if (!o.s || !o.on || o === k || o.cls === 0) continue;
      inv.copy(k.m).invert().multiply(o.m); const e = inv.elements, off = Math.abs(e[13]), lies = e[5] >= 0.97 && off <= most(o.s); if (!lies && o.host === k) o.host = null; if (!lies) continue; const l = Math.hypot(e[0], e[2]) || 1, cx = e[0] / l, cz = e[2] / l, a = o.s.hx - 0.0008, b = o.s.hz - 0.0008;      // a hair smaller than the door: two edges that only meet let single dots of the room through
      if (opens(o.s) && (!o.host || o.host === k || off < o.near)) { o.host = k; o.near = off; o.rel.set(cx, 0, -cz, e[12], 0, 1, 0, 0, cz, 0, cx, e[14], 0, 0, 0, 1); } if (!o.open) continue; n++;
      key = (key * 31 + (o.slot + 1) * 7919 + Math.round(e[12] * 200) * 3 + Math.round(e[14] * 200) * 5 + Math.round(a * 200) * 11 + Math.round(b * 200) * 17 + Math.round(cx * 100) * 23) % 1e9;
      if (take) holes.push([[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, z]) => [e[12] + cx * x - cz * z, e[14] + cz * x + cx * z]));
    } return key + n;
  }

  // ---- cutting ----
  /** The part of a convex polygon on one side of the line a-b. side 1: left of it. */
  function half(P, a, b, side) {
    const nx = -(b[1] - a[1]) * side, nz = (b[0] - a[0]) * side, out = [], l = Math.hypot(nx, nz) || 1, D = P.map((p) => { const d = ((p[0] - a[0]) * nx + (p[1] - a[1]) * nz) / l; return Math.abs(d) < 1e-6 ? 0 : d; });
    for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length, p = P[i], q = P[j]; if (D[i] >= 0) out.push(p); if (D[i] > 0 && D[j] < 0 || D[i] < 0 && D[j] > 0) { const t = D[i] / (D[i] - D[j]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return out;
  }
  const area2 = (P) => { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return a; };
  /** An outline without its holes, as convex pieces. A door stands on the edge of its wall, so its hole is a bite and not an island: that is why it is cut piece by piece, and not handed to a triangulator with a list of islands. */
  function cut(k) {
    const S = k.s.poly, C = []; for (let i = 0; i < S.length; i += 2) C.push(new THREE.Vector2(S[i], S[i + 1])); let parts;
    if (C.length === 4 && convex(C)) parts = [C.map((c) => [c.x, c.y])]; else parts = THREE.ShapeUtils.triangulateShape(C.slice(), []).map((t) => t.map((i) => [C[i].x, C[i].y]));
    parts = parts.map((P) => (area2(P) < 0 ? P.reverse() : P)).filter((P) => area2(P) > 1e-7);
    for (const h of holes) {
      const H = area2(h) < 0 ? h.slice().reverse() : h, next = [];
      for (let P of parts) {      // what lies outside of the first side of the hole is a piece of its own, then what is left outside of the second ... and what is still there at the end was the hole
        for (let i = 0; i < 4 && P.length > 2; i++) { const a = H[i], b = H[(i + 1) % 4], outside = half(P, a, b, -1); if (outside.length > 2 && area2(outside) > 1e-7) { const inside = half(P, a, b, 1); next.push(outside); P = inside; } }
        if (P.length > 2 && area2(P) > 1e-7 && !within(P, H)) next.push(P);
      } parts = next;
    }
    // pieces that touch must share their corners, or single dots of the room shine through where one has a corner and the other has not
    const V = [], find = (p) => { for (let i = 0; i < V.length; i++) if (Math.abs(V[i][0] - p[0]) < 2e-5 && Math.abs(V[i][1] - p[1]) < 2e-5) return i; V.push(p); return V.length - 1; };
    const Q = parts.map((P) => P.map(find).filter((x, i, A) => x !== A[(i + 1) % A.length])); k.P.length = k.T.length = 0;
    if (holes.length || parts.length > 1) for (const q of Q) for (let i = 0; i < q.length; i++) {
      const a = V[q[i]], b = V[q[(i + 1) % q.length]], dx = b[0] - a[0], dz = b[1] - a[1], ll = dx * dx + dz * dz; let best = -1, at = 1; for (let j = 0; j < V.length; j++) { if (q.includes(j)) continue; const t = ((V[j][0] - a[0]) * dx + (V[j][1] - a[1]) * dz) / ll; if (t > 1e-5 && t < at && Math.abs((V[j][0] - a[0]) * dz - (V[j][1] - a[1]) * dx) < 2e-5 * Math.sqrt(ll)) { at = t; best = j; } } if (best >= 0) q.splice(i + 1, 0, best); }      // the nearest first; the rest of this side comes in the next round
    for (const p of V) k.P.push(p[0], p[1]);
    for (const q of Q) { if (q.length < 3) continue; if (q.length < 5 && Q.length === 1) { for (let i = 1; i < q.length - 1; i++) k.T.push(q[0], q[i + 1], q[i]); continue; } let x = 0, z = 0; for (const i of q) { x += V[i][0]; z += V[i][1]; } const c = k.P.length >> 1; k.P.push(x / q.length, z / q.length); for (let i = 0; i < q.length; i++) k.T.push(c, q[(i + 1) % q.length], q[i]); }      // a fan from the middle: with corners in the middle of a side there is no other corner that sees them all
    // the ribbon along the outline: its inner side comes from the corner's own direction, so it meets itself without a gap
    k.E.length = 0; const n = C.length, turn = Math.sign(area2(C.map((c) => [c.x, c.y]))) || 1; let run = 0;
    for (let i = 0; i <= n; i++) { const a = C[(i + n - 1) % n], b = C[i % n], c = C[(i + 1) % n]; let ax = b.x - a.x, az = b.y - a.y, bx = c.x - b.x, bz = c.y - b.y; const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb; const m = 1 + ax * bx + az * bz, q = turn / Math.max(0.35, m), dx = -(az + bz) * q, dz = (ax + bx) * q; k.E.push(b.x, b.y, dx, dz, run); run += lb; }
  }
  const convex = (C) => { let s = 0; for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4], c = C[(i + 2) % 4], x = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x); if (Math.abs(x) < 1e-9) return false; if (s && Math.sign(x) !== s) return false; s = Math.sign(x); } return true; };
  const within = (P, H) => { let x = 0, z = 0; for (const p of P) { x += p[0]; z += p[1]; } x /= P.length; z /= P.length; for (let i = 0; i < 4; i++) { const a = H[i], b = H[(i + 1) % 4]; if ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) < -1e-7) return false; } return true; };

  /** Everybody's corners into the one buffer. The index comes after it, in the order of the eye. */
  function pack() {
    let n = 0, m = 0, ei = 0; for (const k of known) { k.at = n; k.n = 0; if (!k.s || !k.on) continue; const c = k.P.length >> 1; if (n + c > VERTS) continue; for (let i = 0; i < c; i++) pos.setXYZ(n + i, k.P[i * 2], k.P[i * 2 + 1], k.slot); k.n = k.T.length; n += c;
      const E = k.E, r = E.length / 5; if (m + r * 2 <= EV) for (let i = 0; i < r; i++) { for (let q = 0; q < 2; q++) { ePos.setXYZ(m + q, E[i * 5], E[i * 5 + 1], k.slot); eE.setXY(m + q, E[i * 5 + 4], q * 2 - 1); eD.setXY(m + q, E[i * 5 + 2], E[i * 5 + 3]); } if (i < r - 1) { eI.array[ei++] = m; eI.array[ei++] = m + 1; eI.array[ei++] = m + 2; eI.array[ei++] = m + 2; eI.array[ei++] = m + 1; eI.array[ei++] = m + 3; } m += 2; } }
    pos.needsUpdate = ePos.needsUpdate = eE.needsUpdate = eD.needsUpdate = eI.needsUpdate = true; edge.setDrawRange(0, ei);
  }

  // ---- order: of two planes the one that lies wholly beyond the other is painted first; what hangs on a wall comes over the wall ----
  const live = [], reach = new Int8Array(SLOTS * SLOTS), taken = new Uint8Array(SLOTS), was = [];
  const attached = (A, B) => { const e = A.m.elements, q = B.m.elements; return e[4] * q[4] + e[5] * q[5] + e[6] * q[6] > 0.97 && Math.abs((q[12] - e[12]) * e[4] + (q[13] - e[13]) * e[5] + (q[14] - e[14]) * e[6]) < Math.max(most(A.s), most(B.s)); };
  function side(A, B) { if (Math.abs(A.eye) < 0.02) return 0; const e = A.m.elements, q = A.eye > 0 ? 1 : -1; let lo = 1e9, hi = -1e9; for (let i = 0; i < 12; i += 3) { const d = q * ((B.box[i] - e[12]) * e[4] + (B.box[i + 1] - e[13]) * e[5] + (B.box[i + 2] - e[14]) * e[6]); if (d < lo) lo = d; if (d > hi) hi = d; } return lo > -0.04 ? 1 : hi < 0.04 ? -1 : 0; }
  function stack(eye, redo) {
    if (!redo && seat.distanceToSquared(eye) < 0.0009) return; seat.copy(eye); live.length = 0;
    for (const k of known) { if (!k.s || !k.on || !k.n) continue; live.push(k); const s = k.s; v.copy(eye).applyMatrix4(k.inv); k.eye = v.y; k.far = Math.hypot(Math.max(0, Math.abs(v.x) - s.hx), v.y, Math.max(0, Math.abs(v.z) - s.hz)); for (let c = 0; c < 4; c++) { v.set(c & 1 ? s.hx : -s.hx, 0, c & 2 ? s.hz : -s.hz).applyMatrix4(k.m); k.box[c * 3] = v.x; k.box[c * 3 + 1] = v.y; k.box[c * 3 + 2] = v.z; } }
    const n = live.length; for (let i = 0; i < n; i++) { taken[i] = 0; for (let j = i + 1; j < n; j++) { const A = live[i], B = live[j], w = A.cls !== B.cls && attached(A, B) ? Math.sign(B.cls - A.cls) : Math.sign(side(A, B) - side(B, A)); reach[i * SLOTS + j] = w; reach[j * SLOTS + i] = -w; } }
    rows.length = 0; for (let q = 0; q < n; q++) { let best = -1, any = -1; for (let i = 0; i < n; i++) { if (taken[i]) continue; const f = live[i].far; if (any < 0 || f > live[any].far) any = i; let free = true; for (let j = 0; free && j < n; j++) free = !!taken[j] || j === i || reach[j * SLOTS + i] !== 1; if (free && (best < 0 || f > live[best].far)) best = i; } if (best < 0) best = any; taken[best] = 1; rows.push(live[best]); }
    let same = !redo && was.length === n; for (let i = 0; same && i < n; i++) same = was[i] === rows[i].slot; if (same) return;
    let m = 0; was.length = list.length = 0; const I = idx.array; for (const k of rows) { was.push(k.slot); list.push(k.s); if (m + k.n > I.length) continue; const T = k.T; for (let i = 0; i < T.length; i++) I[m++] = T[i] + k.at; } idx.clearUpdateRanges(); idx.addUpdateRange(0, Math.max(3, m)); idx.needsUpdate = true; geo.setDrawRange(0, m); shell.n = list.length; shell.turn++;
  }

  // ---- hands and rings: few numbers, sorted by surface, and none of them ever jumps ----
  const rings = [], pool = Array.from({ length: RINGS + 4 }, () => ({ s: null, slot: -1, x: 0, z: 0, age: 0, amp: 0, k: 1, wait: 0 })), hold = Array.from({ length: TOUCH }, () => ({ s: null, slot: -1, x: 0, z: 0, tx: 0, tz: 0, press: 0, near: 0, r: 0.06, vx: 0, vz: 0, hue: 0, to: 0, tn: 0, tr: 0.06, w: 0, wx: 0, wz: 0, wr: 0, wvx: 0, wvz: 0, wh: 0, seen: 9 }));
  function ringIn(r) {
    if (!(r.slot >= 0 && r.slot < SLOTS) || !known[r.slot].s || !Number.isFinite(r.x + r.z + r.amp)) return; const amp = clamp(r.amp); let q = null, mine = 0, old = null; for (const o of rings) if (o.slot === r.slot) { if (o.age < 0.12 && Math.hypot(o.x - r.x, o.z - r.z) < 0.16) q = o; if (o.k === 1) { mine++; if (!old || o.age > old.age) old = o; } }
    if (q) { if (amp > q.amp) q.amp = amp; return; } q = null; for (const o of pool) if (!o.s) { q = o; break; } if (!q) return; if (mine > 2) old.k = 0.99;      // the oldest steps back, and the new one waits until it is gone
    q.s = known[r.slot].s; q.slot = r.slot; q.x = r.x; q.z = r.z; q.age = 0; q.amp = amp; q.k = 1; rings.push(q); }
  function feel(F) {
    const { dt } = F; for (const r of F.rings) ringIn(r); let n = 0, m = 0;
    for (let i = rings.length - 1; i >= 0; i--) { const o = rings[i]; if (o.k < 1) o.k -= dt / 0.14; o.age += dt; if (o.age > LIFE || o.k <= 0 || known[o.slot].s !== o.s) { o.s = null; rings[i] = rings[rings.length - 1]; rings.pop(); } }
    for (const h of hold) { h.to = h.tn = h.w = h.wx = h.wz = h.wr = h.wvx = h.wvz = 0; h.seen += dt; }
    for (let i = 0; i < F.touches.length; i++) { const c = F.touches[i]; if (!Number.isFinite(c.x + c.z + c.vx + c.vz + c.press + c.near) || !known[c.slot] || !known[c.slot].s) continue; let h = null, free = null, mine = 0;      // a palm and its fingers are one hand: whatever is within a hand's breadth goes together
      for (const q of hold) { if (q.s && q.slot === c.slot && q.s === known[c.slot].s) { mine++; if (Math.hypot(q.x - c.x, q.z - c.z) < 0.19) h = q; } else if (!q.s && !free) free = q; }
      if (!h) { if (!free || mine > 1) continue; h = free; h.s = known[c.slot].s; h.slot = c.slot; h.x = c.x; h.z = c.z; h.press = h.near = h.vx = h.vz = 0; h.r = c.r; h.hue = c.hue; } h.seen = 0; const w = c.press * c.press * 3 + c.near * 0.4 + 1e-4; h.w += w; h.wx += c.x * w; h.wz += c.z * w; h.wvx += c.vx * w; h.wvz += c.vz * w; h.wr += (c.r < 0.03 ? 0.045 : c.r + 0.02) * w; if (c.press > h.to) h.to = c.press; if (c.near > h.tn) h.tn = c.near; if (c.r > 0.03) h.wh = c.hue; }
    const quick = 1 - Math.exp(-dt / 0.035), slow = 1 - Math.exp(-dt / 0.17), glide = 1 - Math.exp(-dt / 0.05);
    for (const h of hold) { if (!h.s) continue; if (h.w > 0) { h.x += (h.wx / h.w - h.x) * glide; h.z += (h.wz / h.w - h.z) * glide; h.vx += (h.wvx / h.w - h.vx) * glide; h.vz += (h.wvz / h.w - h.vz) * glide; h.r += (h.wr / h.w - h.r) * glide; h.hue = h.wh || h.hue; } else { h.vx *= 1 - slow; h.vz *= 1 - slow; } h.press += (h.to - h.press) * (h.to > h.press ? quick : slow); h.near += (h.tn - h.near) * (h.tn > h.near ? quick : slow); if (h.seen > 0.05 && h.press + h.near < 0.012 || known[h.slot].s !== h.s) { h.s = null; h.slot = -1; } }
    const R = U.sRing.value, T = U.sTouch.value, P = U.sPush.value;
    for (let s = 0; s < SLOTS; s++) { const H = U.sHas.value[s]; H.set(n, 0, m, 0); if (!known[s].s) continue; for (let i = 0; i < rings.length && n < RINGS && H.y < 3; i++) { const o = rings[i]; if (o.slot !== s) continue; R[n++].set(o.x, o.z, o.age, o.amp * clamp(o.k)); H.y++; } for (const h of hold) if (h.s && h.slot === s && H.w < 2) { T[m].set(h.x, h.z, h.press, h.r); P[m++].set(h.vx, h.vz, h.near, h.hue); H.w++; } }
    shell.touched = m; shell.ringing = n;
  }

  let look = 0; const apart = (a, b) => { const e = a.elements, q = b.elements; return Math.hypot(e[12] - q[12], e[13] - q[13], e[14] - q[14]) > 0.06 || e[0] * q[0] + e[1] * q[1] + e[2] * q[2] < 0.97 * Math.hypot(e[0], e[1], e[2]) || e[4] * q[4] + e[5] * q[5] + e[6] * q[6] < 0.97; };
  /** Where each one is drawn, and how much of it. What leaps (the headset has found a door somewhere else) goes out where it was and comes up where it is, in half a second each. If a wall leaps the whole room has turned, and everything goes along at once. */
  function place(F) {
    let turned = false; for (const k of known) if (k.s && k.on && k.cls === 0 && k.age > 0 && apart(k.m, k.s.m)) turned = true;
    for (const k of known) {
      if (!k.s || !k.on) continue; const s = k.s, there = clamp(s.wake) * (1 - clamp(s.gone || 0));
      if (k.cls && k.age > 0 && !turned && !s.built && !k.go && there > 0.02 && apart(k.m, s.m)) k.go = true;
      if (k.go) { k.coat = Math.max(0, k.coat - F.dt / 0.5); if (k.coat <= 0 || turned) k.go = false; } else k.coat = Math.min(1, k.coat + F.dt / 0.5); if (!k.go) { k.m.copy(s.m); k.inv.copy(s.inv); }
      k.all = there * ss(0, 1, k.coat); const open = k.all >= 0.995 && !k.go; if (open !== k.open) { k.open = open; k.stir = true; }
    }
  }
  shell.step = function step(F) {
    const began = performance.now(); let redo = false, fresh = false; for (const k of known) k.on = false; look -= F.dt; const again = look <= 0; if (again) look = 0.25;
    for (const s of F.surfaces) { const k = known[s.slot]; if (!k || k.on) continue; k.on = true; if (k.s !== s) { k.s = s; k.rev = -1; k.age = 0; k.cls = classOf(s); k.host = null; k.coat = 1; k.go = k.open = false; k.m.copy(s.m); k.inv.copy(s.inv); fresh = true; } }
    for (const k of known) if (k.s && !k.on) { k.s = null; k.open = k.go = false; redo = fresh = true; } for (const k of known) if (k.host && !k.host.s) k.host = null; place(F); for (const k of known) if (k.stir) { k.stir = false; fresh = true; }
    for (const k of known) {
      if (!k.s) continue; const s = k.s, sum = k.rev === s.rev && k.poly === s.poly && !again ? k.sum : sumOf(s), old = k.rev !== s.rev || k.poly !== s.poly || k.sum !== sum; let key = k.cut; if (old || fresh || again) key = guests(k, false);
      if (old || key !== k.cut) { k.rev = s.rev; k.poly = s.poly; k.sum = sum; k.cls = classOf(s); guests(k, true); k.cut = key; cut(k); redo = true; }
      const e = s.m.elements, l = Math.hypot(e[1], e[9]), i = k.slot; U.sA.value[i].set(s.hx, s.hz, NUM[s.kind] === undefined ? 3 : NUM[s.kind], (s.id * 0.6180339) % 1); U.sB.value[i].set(l > 0.25 ? -e[1] / l : 0, l > 0.25 ? -e[9] / l : 1, l > 0.25 ? Math.min(1, l * 1.1) : 0, s.area || 4 * s.hx * s.hz); if (s.wake > 0.02) k.age = Math.min(9, k.age + F.dt); U.sC.value[i].set(k.all, k.age, 0, 0);
    }
    for (const k of known) if (k.s) { const M = U.sMat.value[k.slot]; if (k.host) M.multiplyMatrices(k.host.m, k.rel); else M.copy(k.m); }
    if (redo) { pack(); shell.rev++; } stack(F.eye, redo); feel(F);
    // what glitters follows the head a little late, so a jerk of the neck is no flash. A leap (somebody turned with a stick) is not followed at all
    if (eyeSoft.distanceToSquared(F.eye) > 0.36) eyeSoft.copy(F.eye); else eyeSoft.lerp(F.eye, 1 - Math.exp(-F.dt / 0.15)); U.sLag.value.copy(eyeSoft).sub(F.eye);
    U.sVoid.value = F.void; U.sCalm.value = F.calm ? 1 : 0; const d = clamp(F.lum, 0, 1.6) - U.sLum.value; U.sLum.value = U.sLum.value ? U.sLum.value + clamp(d, -1.1 * F.dt, 1.1 * F.dt) : F.lum; U.sPulse.value = F.pulse; U.sBreath.value = F.breath; U.sBeat.value = F.beat || 0; U.sT.value = F.time;
    const ms = performance.now() - began; if (redo) shell.built = ms; shell.ms += (ms - shell.ms) * 0.05;
  };
  shell.reset = () => { for (const o of pool) o.s = null; rings.length = 0; for (const h of hold) { h.s = null; h.press = h.near = 0; } eyeSoft.set(1e9, 0, 0); };      // the cover comes back after a while away: no light of an old touch comes with it
  shell.free = () => { geo.dispose(); edge.dispose(); };
  return shell;
}

// ═══════════════════════════════════════════════════════════════ 🌙 calm ═══
// Two draws at the most. The ground is the room itself where there is no real one: plain walls of matte plum. Over it lies what the look brings: a window of light, the evening, a few stars.
const GROUND_V = (HEAD) => `${HEAD}${SHELL_GLSL} in vec3 position; out highp vec2 p; out highp vec3 w; flat out vec4 vA,vB,vC,vH; flat out vec3 vN; flat out int vS;
void main(){ int S=int(position.z+.5); vA=sA[S]; vB=sB[S]; vC=sC[S]; vH=sHas[S]; vS=S; p=position.xy; w=(sMat[S]*vec4(p.x,0.,p.y,1.)).xyz; vN=sMat[S][1].xyz; gl_Position=shAt(position,.0004); }`;
const GROUND_F = (HEAD, PAL) => `${HEAD}${SHELL_GLSL}${PAL} in highp vec2 p; in highp vec3 w; flat in vec4 vA,vB,vC,vH; flat in vec3 vN; flat in int vS; out vec4 o;
uniform vec2 uW; uniform vec4 uL; uniform vec4 uSun; uniform vec3 uSunO,uSunX,uSunN; uniform float uDrift;      // uW: ground, calm. uL: how much of Clear, Daylight, Dusk, Stars. uSun: slot of its wall, half width, half height, how far it leans on the floor
float grain(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; }
vec4 h4(vec2 c,float s){ vec4 q=fract(vec4(c.xyx,c.y+s*17.3)*vec4(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33); return fract((q.xxyz+q.yzzw)*q.zywx); }
/** a window with a soft border and two thin bars, as the evening sun throws it */
float pane(vec2 q,vec2 h){ vec2 d=smoothstep(vec2(.10),vec2(-.13),abs(q)-h); float a=d.x*d.y,b=smoothstep(.0,.055,abs(q.x))*smoothstep(.0,.055,abs(q.y+.22)); return a*(.62+.38*b); }
void main(){
  float up=vN.y,floor_=smoothstep(.6,.9,up),top=smoothstep(.6,.9,-up),wall=1.-floor_-top,al=smoothstep(0.,.6,vC.x); o=vec4(0.); vec3 add=vec3(0.);
  if(uW.x>.003){ // 🧱 the painted room: light falls from above and dies away towards the floor. The slow change along the wall is what makes it a wall and not a sheet of paper
    float h=clamp(w.y/2.5,0.,1.),k=floor_*.92+top*.85+wall*mix(.88,1.13,h*h*(3.-2.*h)); k*=1.+.09*sin(w.x*.83+w.z*.71+1.2)*wall+.07*sin(w.x*1.1-w.z*.9)*floor_; vec2 m=p/max(vA.xy,.01); k*=1.-.16*smoothstep(.55,1.,max(abs(m.x),abs(m.y)))*step(vA.z,2.5);
    if(vA.z>2.5) k*=vA.z>3.5?1.22:1.12; k*=mix(1.,.62,uL.z*uW.y); vec3 c=mix(mix(vec3(.150,.072,.235),vec3(.255,.105,.345),wall*h),vec3(.225,.110,.330),top)*k; c+=vec3(.060,.022,.070)*wall*step(vA.z,.5)*smoothstep(.45,1.,h); o=vec4(c+grain()*.0045,1.)*uW.x*al; }
  if(uW.y>.003){
    if(uL.y>.003){ // ☀️ one large window of warm light on the largest wall, and where it falls on the floor
      vec3 d=w-uSunO; vec2 q=vec2(dot(d,uSunX),w.y-uSunO.y); float a=0.; if(vS==int(uSun.x+.5)) a=pane(vec2(q.x+uDrift,q.y),uSun.yz); else if(vA.z>.5&&vA.z<1.5){ float n=dot(d,uSunN),r=uSun.w; a=pane(vec2(q.x+uDrift-(n-.9)*.34,(n-.62-uSun.z*r)/r),uSun.yz)*.80*smoothstep(.0,.25,n); }
      add+=mix(mix(vec3(.160,.082,.066),vec3(.158,.094,.050),smoothstep(-.6,.8,q.y)),mix(vec3(.46,.150,.130),vec3(.58,.300,.060),smoothstep(-.7,.8,q.y)),uW.x)*a*uL.y; }
    if(uL.z>.003){ // 🌆 the evening: a thin violet shade on everything, thicker on the floor, and a hem of rose where the walls stand
      float a=(.18+.05*floor_)*uL.z*uW.y*al*(1.-.35*step(4.5,vA.z)); o=vec4(vec3(.055,.012,.120)*a,a)+o*(1.-a); float y=max(w.y,0.),hem=wall*step(vA.z,.5)*(exp(-y/.085)*.75+exp(-y/.30)*.25); add+=(vec3(.34,.050,.135)*hem*(1.+.7*uW.x)+vec3(.030,.006,.026)*(1.+3.2*uW.x)*wall*smoothstep(1.7,.1,y))*uL.z; }
    if(uL.w>.003){ // ✨ ninety of them, over the ceiling and the upper walls. The nearest lean a finger's breadth to a hand
      float open=step(3.5,vA.z),high=wall*smoothstep(1.05,2.25,w.y),sky=max(top,high*step(vA.z,.5))*(1.-open),shade=max(sky,max(top,high)*open*.55); if(shade>.004){ float a=mix(.22,.70,uW.x)*shade*uL.w*uW.y*al; o=vec4(mix(vec3(.022,.012,.090),vec3(.045,.022,.165),uW.x)*a,a)+o*(1.-a);
        vec2 to; shTouch(p,vH,to); float nr=0.; for(int i=0;i<2;i++) if(float(i)<vH.w) nr=max(nr,sPush[int(vH.z+.5)+i].z); float tl=length(to); vec2 s=p-to/max(tl,.02)*.020*nr*smoothstep(.30,.10,tl);
        const float G=.36; vec2 c=floor(s/G),f=s-(c+.5)*G; vec4 r=h4(c+vec2(vS)*7.,vA.w); float px=length(fwidth(p))*.62; if(r.x<.62){ f-=(r.yz-.5)*G*.72; float big=r.w*r.w*r.w,R=mix(.0011,.0027,big)*(1.25+.65*uW.x),q=max(R,px),l=length(f),tw=1.-(.06-.06*sCalm)*(.5+.5*sin(sT*.785+r.y*40.)),st=exp(-l*l/(q*q)*1.1)*(R*R)/(q*q)*1.5+exp(-l/(.006+.012*big))*(.05+.13*big);
          if(big>.45){ vec2 g=abs(f); st+=(exp(-g.x*520.-g.y*62.)+exp(-g.y*520.-g.x*62.))*.55*(big-.35)*min(1.,.0013/px); } vec3 k=r.z<.40?vec3(1.,.93,.98):r.z<.72?vec3(.45,.86,1.):vec3(1.,.56,.70); add+=k*st*tw*sky*uL.w*(1.25+.35*uW.x); }
        float m=dot(w,vec3(.62,.35,-.54))+.35*sin(w.x*.9+w.z*.6); add+=mix(vec3(.030,.010,.062),vec3(.006,.026,.052),.5+.5*sin(m*1.7+w.z))*exp(-m*m*1.3)*sky*uL.w*(1.+2.2*uW.x); } }
    // 🤍 where somebody touches there is a small light, and nothing else happens
    { vec2 to; float t=0.; if(vH.w>.5) for(int i=0;i<2;i++) if(float(i)<vH.w){ vec4 T=sTouch[int(vH.z+.5)+i],Q=sPush[int(vH.z+.5)+i]; vec2 d=p-T.xy; float e=dot(d,d); float a=max(T.z,.22*Q.z)*(exp(-e/(T.w*T.w*1.7))*.72+exp(-e/(T.w*T.w*9.))*.28); add+=mix(pal(Q.w+.06),vec3(1.,.70,.78),.45)*a*.17; t+=a; }
      if(vH.y>.5){ vec2 dir; add+=vec3(.46,.24,.62)*shRing(p,vH,dir)*.085*(1.-uL.x*.6); } }
    o.rgb+=add*(uW.y*al*clamp(sLum,.7,1.15)); if(uW.x<.003) o.rgb+=grain()*.003*step(.004,o.a+dot(add,vec3(1.)));
  }
  if(o.a+o.r+o.g+o.b<.0015) discard; }`;
const EDGE_V = (HEAD) => `${HEAD}${SHELL_GLSL} in vec3 position; in vec2 e,d; out vec2 q; flat out vec4 vA; flat out float vAl; void main(){ int S=int(position.z+.5); vA=sA[S]; vAl=smoothstep(0.,.6,sC[S].x); float wide=min(${RIM},.45*min(vA.x,vA.y)); q=vec2(e.x,(e.y*.5+.5)*wide); gl_Position=shAt(vec3(position.xy+d*q.y,position.z),.0014); }`;
const EDGE_F = (HEAD) => `${HEAD} in vec2 q; flat in vec4 vA; flat in float vAl; out vec4 o; uniform vec2 uW; uniform vec4 uL;
void main(){ float x=clamp(q.y/${RIM},0.,1.),k=(1.-x)*(1.-x),px=fwidth(q.y)*.75,line=smoothstep(.0020+px,.0020-px*.2,q.y)*min(1.,.0020/max(px,.0005)); float dark=k*(vA.z<2.5?.42:.16),a=.42*uW.y*(uL.x+.6*(uL.y+uL.w)); vec3 c=mix(vec3(.62,.24,1.),vec3(1.,.30,.62),.25); o=vec4(c*line*a*1.25,dark*(1.-line*a)+line*a*.4)*uW.x*vAl; }`;

function makeCalm(kit, shell) {
  const { THREE, U, raw, over } = kit, { HEAD, PAL } = kit.glsl, group = new THREE.Group(); group.name = 'calm';
  const own = { uW: { value: new THREE.Vector2() }, uL: { value: new THREE.Vector4(1, 0, 0, 0) }, uSun: { value: new THREE.Vector4(-1, 0.55, 0.8, 0.9) }, uSunO: { value: new THREE.Vector3() }, uSunX: { value: new THREE.Vector3(1, 0, 0) }, uSunN: { value: new THREE.Vector3(0, 0, 1) }, uDrift: { value: 0 } }, all = { ...shell.U, ...own };
  const ground = new THREE.Mesh(shell.geo, raw(GROUND_V(HEAD), GROUND_F(HEAD, PAL), { ...over, depthTest: true }, all)), lines = new THREE.Mesh(shell.edge, raw(EDGE_V(HEAD), EDGE_F(HEAD), { ...over, depthTest: true, side: THREE.DoubleSide }, all));
  ground.renderOrder = 0.8; lines.renderOrder = 0.9; for (const m of [ground, lines]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; group.add(m); }
  const LOOKS = [
    { id: 'clear', word: 'Clear', does: 'Nothing on the walls at all', hue: '#12D4FF', svg: 'M4.500 5h15v14h-15zM4.500 15l4 -4M4.500 19l8 -8' },
    { id: 'day', word: 'Daylight', does: 'A window of warm light on your wall', hue: '#FFB45C', svg: 'M12 8.200a3.800 3.800 0 1 0 0 7.600a3.800 3.800 0 1 0 0 -7.600zM12 2.500v2.500M12 19v2.500M2.500 12h2.500M19 12h2.500M5.300 5.300l1.700 1.700M17 17l1.700 1.700M5.300 18.700l1.700 -1.700M17 7l1.700 -1.700' },
    { id: 'dusk', word: 'Dusk', does: 'The evening comes in, and eyes rest', hue: '#FF4B8A', svg: 'M3 17.500h18M6.500 14a5.500 5.500 0 0 1 11 0M12 5v-2M5 8.500l-1.500 -1.200M19 8.500l1.500 -1.200M7 21h10' },
    { id: 'stars', word: 'Stars', does: 'A few small stars over your head', hue: '#8C6BFF', svg: 'M10 4l1.700 4.800l4.800 1.700l-4.800 1.700l-1.700 4.800l-1.700 -4.800l-4.800 -1.700l4.800 -1.700zM18 15l.900 2.200l2.200 .900l-2.200 .900l-.900 2.200l-.900 -2.200l-2.200 -.900l2.200 -.900z' }];
  let look = 0, k = 1, at = -1, lit = null, hushed = false, slow = 1, clock = 0; const from = [1, 0, 0, 0], now = [1, 0, 0, 0];

  const ahead = (s, F) => { const e = s.m.elements, x = e[12] - F.eye.x, z = e[14] - F.eye.z, l = Math.hypot(x, z) * Math.hypot(F.look.x, F.look.z); return !(l > 1e-3) || (x * F.look.x + z * F.look.z) / l > 0.5; };
  /** The largest wall that has nothing on it gets the window: 1.1 by 1.6 m, or what fits. Whoever has just asked for it wants to see it, so a wall behind the back counts for little. Then it stays where it is as long as its wall is there. */
  function sun(F) {
    let best = null, most = 0; for (let i = 0; i < shell.n; i++) if (shell.list[i] === lit && (lit.gone || 0) < 0.5) best = lit; if (!best) for (let i = 0; i < shell.n; i++) { const s = shell.list[i]; if (s.kind !== 'wall' || (s.gone || 0) > 0.5) continue; const a = s.hx * s.hz * (shell.known[s.slot].cut ? 0.7 : 1) * (ahead(s, F) ? 1 : 0.25); if (a > most) { most = a; best = s; } } const S = own.uSun.value; lit = best; if (!best) { S.x = -1; return; }
    const e = best.m.elements, X = own.uSunX.value.set(e[0], e[1], e[2]).normalize(), O = own.uSunO.value.set(e[12], e[13], e[14]); own.uSunN.value.set(e[4], e[5], e[6]).normalize(); S.x = best.slot; S.y = Math.min(0.55, best.hx * 0.7); S.z = Math.min(0.8, best.hz * 0.62); S.w = 0.9; O.addScaledVector(X, best.hx > 1.2 ? -best.hx * 0.22 : 0); O.y = clamp(1.5, e[13] - best.hz + S.z + 0.1, Math.max(e[13] - best.hz + S.z + 0.1, e[13] + best.hz - S.z - 0.1));
  }

  return {
    group, LOOKS, get look() { return look; }, rows: () => [], note: () => '', cost: 0, mb: 0.6, get draws() { return (ground.visible ? 1 : 0) + (lines.visible ? 1 : 0); }, get tris() { return ground.visible ? (shell.geo.drawRange.count / 3) | 0 : 0; },
    show(i, at_once = false) { i = clamp(i | 0, 0, 3); if (i === look && !at_once) return; look = i; if (i === 1 && now[1] < 0.01) { lit = null; at = -1; } for (let q = 0; q < 4; q++) { from[q] = now[q]; if (at_once) from[q] = now[q] = q === i ? 1 : 0; } k = at_once ? 1 : 0; },
    /** F.w: how much of calm there is. F.out: how much of the goo is gone, whatever is there instead; so much ground there is where no real room is seen. */
    step(F) {
      const g = F.void * F.out, L = own.uL.value; own.uW.value.set(g, F.w); if (k < 1) { k = Math.min(1, k + F.dt / 0.8); const e = ss(0, 1, k); for (let q = 0; q < 4; q++) now[q] = from[q] + ((q === look ? 1 : 0) - from[q]) * e; } L.set(now[0], now[1], now[2], now[3]);
      if (at !== shell.rev) { at = shell.rev; sun(F); } slow += ((F.calm || hushed ? 0 : 1) - slow) * (1 - Math.exp(-F.dt / 0.3)); clock += F.dt * slow; own.uDrift.value = 0.02 * Math.sin(clock * TAU / 60);
      const paints = F.w > 0.003 && (now[0] < 0.997 || shell.touched > 0 || shell.ringing > 0); ground.visible = shell.n > 0 && (g > 0.003 || paints); lines.visible = shell.n > 0 && g > 0.003;      // Clear in a real room: not one dot is drawn, until somebody touches
    },
    async warm() { try { await Promise.race([kit.renderer.compileAsync(group, kit.camera, kit.scene), new Promise((r) => setTimeout(r, 6000))]); } catch { /* then with the first picture */ } },
    hush() { hushed = true; setTimeout(() => { hushed = false; }, 4000); }, end() {}, free() { ground.material.dispose(); lines.material.dispose(); group.removeFromParent(); }, bench: { ground, lines, own, now }
  };
}

// ═══════════════════════════════════════════════════════════════ 💎 pins without goo ═══
const PIN_V = (HEAD) => `${HEAD}${SHELL_GLSL} in vec3 position; in vec4 iA,iB; out vec2 q; flat out vec4 vB; flat out vec3 vE; out vec3 vR; void main(){ int S=int(iA.x+.5); q=position.xy; vB=iB; vec4 B=sB[S]; vec2 dn=B.xy,ac=vec2(dn.y,-dn.x);
  float R=.145*(.6+.4*iA.w); vec2 l=iA.yz+(ac*q.x-dn*q.y)*R; vec3 e=shEye(vec3(iA.yz,iA.x)); if(B.z<.4){ vec2 f=normalize(e.xz+1e-4); l=iA.yz+(vec2(-f.y,f.x)*-q.x-f*q.y)*R; } vE=normalize(e); vR=vec3(dot(vE.xz,ac),-dot(vE.xz,dn),vE.y); gl_Position=shAt(vec3(l,iA.x),.0025); }`;
const PIN_F = (HEAD, PAL) => `${HEAD}${PAL} in vec2 q; flat in vec4 vB; flat in vec3 vE; in vec3 vR; out vec4 o; uniform float uA,sPulse,sBreath,sT,sCalm;
// a cut stone as wide as a plum, on two soft fins, and a thin ring that takes twenty seconds to go round
void main(){ float r=length(q),px=fwidth(q.x)+1e-4,on=vB.z*uA; if(r>1.||on<.004) discard; vec3 v=normalize(vR); float hue=vB.x,beat=1.+.035*sPulse+.015*sBreath; vec3 c=vec3(0.); float a=0.;
  { vec2 f=vec2(abs(q.x),q.y); f=vec2(f.x*.92+f.y*.38,f.y*.92-f.x*.38); float w=.16*sin(clamp(f.x/.86,0.,1.)*3.1416)*(1.+.25*sin(f.x*9.+vB.y*9.)),d=abs(f.y+.06)-w,fin=smoothstep(px*1.5,-px*1.5,d)*smoothstep(.18,.34,f.x)*smoothstep(.88,.74,f.x); float vein=.55+.45*sin(f.x*26.+f.y*10.); vec3 k=mix(pal(hue+.04),pal(hue+.22),f.x)*(.34+.34*vein*smoothstep(0.,w+.001,w-abs(f.y+.06))); c+=k*fin*.85; a+=fin*.72; }      // fins
  { float t=(1.-sCalm)*sT*TAU/20.+vB.y*6.,an=atan(q.y,q.x)-t,R=.56*beat,w=.022+.014*(.5+.5*cos(an)),d=abs(r-R)-w,k=smoothstep(px,-px,d)*(.55+.45*cos(an)*.9); vec3 m=mix(pal(hue+.35),vec3(1.,.82,.92),.35); c=mix(c,m*(.55+.5*k),k); a=max(a,k); }      // ring
  { vec2 s=q/beat; float an=atan(s.y,s.x)+.2618,n=floor(an/1.0472*2.)*.5236,m=length(s)*cos(mod(an,.5236)-.2618),R=.285,d=m-R,in_=smoothstep(px,-px,d); vec2 fd=vec2(cos(n),sin(n)); vec3 N=normalize(vec3(fd*(m>.15?.62:.0),1.)); float sp=pow(max(dot(reflect(-v,N),normalize(vec3(-.35,.72,.60))),0.),22.),dp=dot(N,normalize(vec3(-.35,.72,.60))); float star=.5+.5*cos(an*6.+dot(v.xy,vec2(5.,7.))); vec3 k=pal(hue+.10*star-.05)*(.36+.62*max(dp,0.)*star)+pal(hue+.45)*.22*(1.-star)*smoothstep(.02,.28,m)+vec3(1.,.93,.98)*(sp*.75+smoothstep(px*2.,0.,abs(m-.15))*.20+smoothstep(px*2.5,0.,abs(d+px))*.30); k+=pal(hue)*.10*sPulse; c=mix(c,k,in_); a=max(a,in_);
    float gl=exp(-max(d,0.)*7.)*(1.-in_)*.20*smoothstep(1.,.7,r); c+=pal(hue)*gl; float rim=smoothstep(px*2.,0.,abs(d-.030)-.008); c=mix(c,vec3(1.,.93,.98)*.86,rim); a=max(a,rim); }
  a+=(1.-a)*.34*smoothstep(1.,.40,r);      // a shade behind it and a light line round it: it has to be found on bright film and on a dark evening
  o=vec4(c,a)*on; }`;

function makePins(kit, shell) {
  const { THREE, raw, over } = kit, { HEAD, PAL } = kit.glsl, geo = new THREE.InstancedBufferGeometry(), iA = new THREE.InstancedBufferAttribute(new Float32Array(PINS * 4), 4).setUsage(THREE.DynamicDrawUsage), iB = new THREE.InstancedBufferAttribute(new Float32Array(PINS * 4), 4).setUsage(THREE.DynamicDrawUsage), uA = { value: 0 };
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute('iA', iA); geo.setAttribute('iB', iB); geo.instanceCount = 0;
  const mesh = new THREE.Mesh(geo, raw(PIN_V(HEAD), PIN_F(HEAD, PAL), { ...over, depthTest: true, side: THREE.DoubleSide }, { ...shell.U, uA })); mesh.renderOrder = 1.2; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false;
  return { mesh, step(F) { let n = 0; const A = iA.array, B = iB.array; if (F.out > 0.003 && F.pins) for (let i = 0; i < F.pins.length && n < PINS; i++) { const p = F.pins[i]; if (!(p.on > 0.004) || !shell.known[p.slot] || !shell.known[p.slot].s) continue; const o = n++ * 4; A[o] = p.slot; A[o + 1] = p.x; A[o + 2] = p.z; A[o + 3] = p.on; B[o] = p.hue; B[o + 1] = (Math.abs(p.seed) * 0.6180339) % 1; B[o + 2] = p.on; B[o + 3] = 0; } geo.instanceCount = n; mesh.visible = n > 0; uA.value = F.out; if (n) iA.needsUpdate = iB.needsUpdate = true; },
    free() { geo.dispose(); mesh.material.dispose(); mesh.removeFromParent(); } };
}

export function makeWalls(kit) {
  const group = new kit.THREE.Group(); group.name = 'walls'; const shell = makeShell(kit), calm = makeCalm(kit, shell), pins = makePins(kit, shell); group.add(calm.group, pins.mesh); let cost = 0;
  return {
    group, shell, calm, pins,
    /** The surfaces first: whoever comes after in this frame stands on them. */
    step(F) { const began = performance.now(); shell.step(F); calm.step(F); pins.step(F); cost += (performance.now() - began - cost) * 0.05; },
    async warm() { const was = pins.mesh.visible; try { await Promise.race([kit.renderer.compileAsync(group, kit.camera, kit.scene), new Promise((r) => setTimeout(r, 6000))]); } catch { /* then with the first picture */ } pins.mesh.visible = was; },
    hush() { calm.hush(); }, rest() { group.visible = false; shell.reset(); }, free() { calm.free(); pins.free(); shell.free(); group.removeFromParent(); }, get cost() { return cost; }, get tris() { return calm.tris; }, get draws() { return calm.draws + (pins.mesh.visible ? 1 : 0); }, bench: { shell, calm, pins }
  };
}
