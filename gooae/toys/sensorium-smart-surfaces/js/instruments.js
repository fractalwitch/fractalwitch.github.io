// 🎹 instruments.js: the host that every playable thing in the room stands on, and two of them: Goo Keys and Drum Lilies.
//
// FOR WHOEVER WRITES A KIND (fractal.js), the words of DESIGN 11 made exact:
//  - All places inside an instrument are metres AT SIZE 0: cellAt(I, x, z, last), c.x, c.z. I.m carries the size, so a part never multiplies by it. I.hw, I.hd are half sizes in the world (scaled), I.scale is the factor.
//  - The host lays part.group on I.m (with the unfolding in it). Build in metres at size 0, +Y out of the face, +Z toward the player, plate at y = 0. Two draws: cells and plate. The four jewels, the shadow and the light round it are the host's.
//  - Contact c: { n (0..31, for tables of your own), on, who, hand (0 1 -1), cell, x, z, depth (metres behind the plate, floating ones), v (m/s), u, w (-1..1, filled if the kind has uv()), age, far }.
//    on(c) at the strike, drag(c) in every frame in which a held one moved or went deeper, off(c) at the end. With `glide: true` on the kind a slide keeps its contact: c.cell changes and drag(c) is told; without it a slide is off and on.
//    c.far: played by somebody else. Show it and sound it, but leave `set` alone: that arrives by itself through part.set(o).
//  - host = { seed, tail, take(), played(deg), loud(v), changed(I), buzz(c, amp, ms) }. tail is an array of the last degrees played (none at first, eight at most).. After a contact the host asks part.get() by itself; a part that changes its settings at another moment says host.changed(I).
//  - Optional on a kind: glide, uv(I, cell, x, z, c), spot(I, cell, out) = middle of a cell, key(I, code, down, shift) -> used, rim = four [x, z] for the jewels, dry = starts beside the effects. On a part: glow (0..1) and tint (pal hue) = light it throws on what it lies on.
const TAU = Math.PI * 2, SIZES = [1, 1.35, 1.8], MOST = 6, TIPS_ = 5, CONTACTS = 32;
const KEYROW = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'], TOPROW = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP'];
const JEWELS = [[1, 0.50, 0.22], [0.02, 0.76, 1], [1, 0.03, 0.62], [0.42, 0.10, 1]], MOVE = 0, SIZE = 1, FX = 2, AWAY = 3;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// ═══════════════════════════════════════════════════════════════ 💦 one way of being wet ═══ the light of the toys: plum in the shade, colour in the light, and the lamps of that other room on top
const WET = (kit) => `${kit.glsl.HEAD}precision highp samplerCube;
uniform float uT,uLum,uVoid,uRich; uniform samplerCube fEnv;      // uRich: 1, or 0 where the headset is busy: then the colour, the light and one window stay, and the lesser gleams are left out
${kit.glsl.PAL}
vec3 studio(vec3 r,float l){ vec3 e=textureLod(fEnv,r,l).rgb; return e*e*4.; }
const vec3 L=vec3(-.36,.80,.48);
vec3 wet(vec3 n,vec3 v,vec3 c,vec3 film,float thick,float gloss,float blur){ float nv=clamp(dot(n,v),0.,1.),f=1.-nv,f2=f*f,nl=dot(n,L); vec3 dp=c*c*vec3(.46,.13,.60)+vec3(.075,0.,.13); vec3 C=mix(dp*.5,c*.96,smoothstep(-.45,.95,nl+.25*f)*(1.-.35*thick));
  if(uRich>.5) C+=mix(c,film,.4)*pow(max(dot(n,normalize(vec3(.42,-.66,.2)+v*.5)),0.),4.)*.60; C+=film*f2*.62; float m=max(C.r,max(C.g,C.b)); if(m>.66) C*=(.66+.34*(1.-exp(-(m-.66)*1.9)))/m; vec3 gl=studio(reflect(-v,n),blur)*mix(vec3(1.),film*1.25+.12,.35+.3*f)*(.16+.95*f2*f2*f)*gloss; float g=max(gl.r,max(gl.g,gl.b)); if(g>.8) gl*=(.8+.35*(1.-exp((.8-g)*2.)))/g; return C+gl; }
float h1(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 tone(vec3 C){ return C*mix(1.12,1.,uVoid)*clamp(.80+.20*uLum,.6,1.15); }`;

// ═══════════════════════════════════════════════════════════════ 🌑 the pool every plate is ═══
/** A flat dark pool with a wet lip. `far(a, r)` < 0 inside: its outline is found by walking in from outside, so any soft shape will do. */
function poolGeometry(THREE, field, reach, around = 112, z0 = 0, lip = 0.0085) {
  const p = [], n = [], k = [], ix = [], out = [], cut = [0.5, 0.96], fine = around * 12, ring = [];
  for (let i = 0; i < fine; i++) { const a = i / fine * TAU, c = Math.cos(a), s = Math.sin(a); let r = reach; for (let q = 0; q < 120 && r > 0.01; q++) { const d = field(c * r, z0 + s * r); if (d < 0.0001) break; r -= Math.max(0.0001, d * 0.6); } ring.push([c * r, z0 + s * r]); }
  // even steps along the lip, a little closer where it bends: a corner is round, and a straight edge costs nothing
  const at = [0]; for (let i = 1; i <= fine; i++) { const a = ring[(i + fine - 9) % fine], b = ring[i % fine], c = ring[(i + 8) % fine], ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1], turn = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)), p_ = ring[i - 1]; at.push(at[i - 1] + Math.hypot(b[0] - p_[0], b[1] - p_[1]) + turn * 0.010); }
  for (let i = 0, j = 0; i < around; i++) { const w = i / around * at[fine]; while (at[j + 1] < w) j++; const k = (w - at[j]) / (at[j + 1] - at[j] || 1), a = ring[j], b = ring[(j + 1) % fine]; out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
  const prof = [[0, 0, 0, 1], [0.24, 0.42, -0.62, 0.78], [0.55, 0.62, 0.05, 1], [0.84, 0.36, 0.72, 0.7], [1, -0.10, 1, 0.1], [0.94, -0.62, 0.9, -0.42]], rows = cut.length + prof.length;
  for (let r = 0; r < rows; r++) for (let i = 0; i < around; i++) {
    const [x, z] = out[i], a = out[(i + around - 1) % around], b = out[(i + 1) % around]; let nx = b[1] - a[1], nz = a[0] - b[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    if (r < cut.length) { p.push(x * cut[r], 0, z0 + (z - z0) * cut[r]); n.push(0, 1, 0); k.push(0); } else { const q = prof[r - cut.length]; p.push(x + nx * lip * q[0], lip * q[1], z + nz * lip * q[0]); n.push(nx * q[2], q[3], nz * q[2]); k.push(r === cut.length ? 0.15 : 1); }
    if (r < rows - 1) { const A = r * around + i, B = r * around + (i + 1) % around, C = A + around, D = B + around; ix.push(A, B, C, C, B, D); }
  }
  const mid = p.length / 3; p.push(0, 0, z0); n.push(0, 1, 0); k.push(0); for (let i = 0; i < around; i++) ix.push(mid, (i + 1) % around, i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('lip', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(ix); return g;
}
const POOL_V = (kit) => `${kit.glsl.HEAD} in vec3 position,normal; in float lip; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform float uT; out vec3 vP,vN,vE,vW; out float vL;
void main(){ vec3 p=position; float w=sin(p.x*61.+uT*.7)+sin(p.z*83.-uT*.5+p.x*37.); p+=normal*vec3(1.,.4,1.)*lip*w*.0007; vP=p; vL=lip; vec4 W=modelMatrix*vec4(p,1.); mat3 M=mat3(modelMatrix); vN=M*normal; vE=-(transpose(mat3(viewMatrix))*viewMatrix[3].xyz)-W.xyz; vW=M*vec3(0.,1.,0.); gl_Position=projectionMatrix*viewMatrix*W; }`;
/** Rings of light run through the pool from wherever it was struck, slowly, and lie down before they reach the rim. */
const POOL_F = (kit, own = '') => `${WET(kit)}
in vec3 vP,vN,vE,vW; in float vL; out vec4 o; uniform vec4 uHit[8]; uniform vec4 uTint[8]; uniform float uGlow;
${own}
void main(){ vec3 n=normalize(vN),v=normalize(vE); vec2 g=vec2(0.); vec3 ring=vec3(0.);
  for(int i=0;i<8;i++){ vec4 h=uHit[i]; if(h.w<.004) continue; vec2 d=vP.xz-h.xy; float r=length(d)+1e-4,R=h.z*.34,w=.007+.012*h.z,x=(r-R)/w,b=exp(-x*x)*h.w*exp(-r*7.); g+=d/r*x*b*.9; ring+=uTint[i].rgb*(b+.30*h.w*exp(-r*r*1400.)*exp(-h.z*5.)); }
  g+=.05*vec2(sin(vP.x*47.+uT*.6+2.*sin(vP.z*39.)),sin(vP.z*53.-uT*.5+2.*sin(vP.x*31.)))*(1.-vL); vec3 X=normalize(cross(vW,vec3(.13,.21,.97))),Z=cross(X,vW); n=normalize(n-X*g.x*.35-Z*g.y*.35);
  float nv=clamp(dot(n,v),0.,1.),f=1.-nv; vec3 film=pal(.10+.5*f+vP.x*.9+uT*.012); vec3 C=vec3(.030,.006,.052)+film*(.030+.16*f*f*f)+studio(reflect(-v,n),1.2+1.5*(1.-vL))*mix(vec3(1.),film*1.3,.55)*(.055+.75*f*f*f*f+.20*vL);
  if(vL>.02){ vec3 lip=wet(n,v,pal(.09+.06*sin(vP.x*19.+uT*.2)+.03*sin(vP.z*31.)),film,.25,.9,.6); C=mix(C,lip,vL*vL*.92); }      // the lip is a second skin: only where there is one
  C+=ring*(1.-.35*vL)+film*uGlow*.05; C+=pool(vP.xz)*(1.-.4*vL); o=vec4(tone(C),1.); }`;

// ═══════════════════════════════════════════════════════════════ 🎹 Goo Keys ═══
// Piano order starts at the root, and the root of this room is G: so the short ones lie after G, A, C, D and F
const WHITE = [0, 2, 4, 5, 7, 9, 10, 12, 14, 16, 17, 19, 21, 22, 24], BLACK = [1, 3, 6, 8, 11, 13, 15, 18, 20, 23], KEYS_W = 0.572, KEYS_D = 0.165, PITCH = 0.038, OCT = 25, JX = 0.270, JZ = -0.0790, KZ = 0.0080, KL = 0.0690;
const BLACK_X = BLACK.map((s) => { let i = 0; while (WHITE[i + 1] < s) i++; return (i + 0.5 - 7) * PITCH; }), BZ = -0.0240, BL = 0.0370, whiteX = (i) => (i - 7) * PITCH;
const keyAt = (I, x, z, last) => {
  if (Math.hypot(x - JX, z - JZ) < (last === OCT ? 0.021 : 0.016)) return OCT;
  if (Math.abs(x) > 0.293 || z < -0.071 || z > 0.092) return -1; const chrom = !!I.set.chrom, slack = 0.005;
  if (chrom && z < BZ + BL + (last >= 0 && BLACK.includes(last) ? slack : 0)) for (let b = 0; b < 10; b++) if (Math.abs(x - BLACK_X[b]) < (last === BLACK[b] ? 0.0125 + slack : 0.0125)) return BLACK[b];
  let w = Math.min(14, Math.max(0, Math.floor(x / PITCH + 7.5))); if (last >= 0 && last < OCT) { const l = chrom ? WHITE.indexOf(last) : last; if (l >= 0 && l < 15 && Math.abs(x - whiteX(l)) < PITCH / 2 + slack) w = l; } return chrom ? WHITE[w] : w;
};
const keyX = (I, cell) => (cell === OCT ? JX : !I.set.chrom ? whiteX(cell) : WHITE.includes(cell) ? whiteX(WHITE.indexOf(cell)) : BLACK_X[BLACK.indexOf(cell)]);

const KEY_V = (kit) => `${kit.glsl.HEAD}
in vec3 position; in vec4 iA,iB,iC,iD; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform float uT,uCalm_; out vec3 vO,vN,vE,vC; out vec4 vS; flat out float vK;
// one drop: a cap, a long back, a cap. q runs along it (-2..2), t across. It is fuller toward the player, like a drop that hangs from the far edge
vec3 S(float q,float t){ float hw=iA.z,hl=iA.w,dark=iD.y,H=mix(.0125,.0150,dark),r=hw*1.05,a=clamp(abs(q)-1.,0.,1.)*1.5708,m=clamp(q,-1.,1.),z=m*(hl-r)+sign(q)*r*sin(a),w=max(cos(a),1e-4),k=z/hl; hw*=mix(.80,1.,smoothstep(-1.,.7,k))*(1.+.05*iB.y);
  float c=cos(t),s=sin(t),p=pow(pow(abs(c),2.6)+pow(abs(s),2.6),-1./2.6); float x=c*p*hw*w,y=s*p*H*pow(w,.72)*mix(.80,1.10,smoothstep(-1.,.8,k));
  y*=1.+.22*iB.x; float calm=1.-.5*uCalm_; y+=max(s,0.)*w*iB.x*calm*.0011*(sin(z*150.-uT*13.*calm)+.6*sin(z*96.+uT*9.*calm+x*120.));      // it sounds, so it trembles like a string
  vec2 d=vec2(x-iC.x,(z-iC.y)*.80); float g=dot(d,d)/1.5e-4; y+=max(s,0.)*iB.y*(-.0088*exp(-g)+.0032*exp(-(sqrt(g)-1.75)*(sqrt(g)-1.75)*1.6));      // the finger sinks in, and what it pushes away stands round it
  return vec3(x,y,z); }
void main(){ float q=position.x,t=position.y; vec3 p=S(q,t),e=vec3(.02,.03,0.); float qn=clamp(q,-1.78,1.78); vec3 a=S(qn+e.x,t)-S(qn-e.x,t),b=S(qn,t+e.y)-S(qn,t-e.y),n=normalize(cross(b,a)+vec3(0.,1e-9,0.)); vO=vec3(p.x/iA.z,p.y/.0125,p.z/iA.w); float up=iB.w; p*=vec3(up,up,up); p+=vec3(iA.x,.0012+iD.y*.0075-.0016*iB.y,iA.y); vC=iD.x<1.?vec3(iD.x,0.,0.):vec3(0.); vS=vec4(iB.x,iB.y,iB.z,iC.z); vK=iD.y; vC=vec3(iD.x,iC.xy);
  vec4 W=modelMatrix*vec4(p,1.); vN=mat3(modelMatrix)*n; vE=-(transpose(mat3(viewMatrix))*viewMatrix[3].xyz)-W.xyz; gl_Position=projectionMatrix*viewMatrix*W; }`;
const KEY_F = (kit) => `${WET(kit)}
in vec3 vO,vN,vE,vC; in vec4 vS; flat in float vK; out vec4 o;
void main(){ vec3 n=normalize(vN),v=normalize(vE); float nv=clamp(dot(n,v),0.,1.),f=1.-nv,far=.5-.5*vO.z,e=vS.x,h=vC.x; vec3 c=pal(h+.05*far),film=uRich>.5?pal(h+.34+.5*f+.12*vO.z+uT*.01):mix(c.brg,vec3(.95,.25,1.),.45);
  c=mix(c*vec3(.92,.8,.96),c*1.06+vec3(.05,.03,.07),far*.8); c*=1.-.50*vK;      // near the player round and deep, far away bright: the colour shows where the sound changes
  // what is inside: slow silk, a few bubbles, and the thread of light that is the note
  vec3 q=vec3(vO.x*1.1,vO.y*.4,vO.z*4.4)+vec3(h*40.+vS.w*9.,-uT*.05,uT*.03)-v*.35; q+=.55*sin(q.yzx*1.7+uT*.10); q+=.5*sin(q.zxy*1.9); float vein=pow(.5+.5*sin(q.x*2.3+q.z*1.9),6.);
  vec3 bub=vec3(0.); if(uRich>.5){ vec3 g=vec3(vO.x*1.5,0.,vO.z*7.)+vec3(vS.w*31.,0.,-uT*.035)-v*.5; g.y=0.; vec3 i=floor(g),w=fract(g)-.5; w.y=0.; float r=.12+.24*h1(i+3.),m=1.-dot(w,w)/(r*r); if(m>0.&&h1(i+7.)>.60) bub=film*(pow(1.-m,3.)*.50+pow(max(dot(normalize(vec3(w.x,.35,w.z)),vec3(-.3,.8,-.5)),0.),9.)*.7); }
  float x=vO.x-v.x*.25,core=exp(-x*x*5.5),run=.72+.28*sin(vO.z*9.-uT*4.+vS.w*20.);
  vec3 C=wet(n,v,c,film,.25+.4*vein,1.05-.2*vK,.25)+c*vein*.42*(1.-.4*vK)+bub*nv*(1.-.6*vK);
  C+=(c*.75+film*.25+vec3(.16,.06,.12))*e*(core*run*.85+.22+.5*f*f); vec2 d=(vO.xz-vS.yz*0.)*1.; C*=mix(.55,1.,smoothstep(-.25,.75,vO.y)); C+=c*(.10+.35*f*f)*vS.z;
  float mx=max(C.r,max(C.g,C.b)); if(mx>1.05) C*=(1.05+.15*(1.-exp(1.05-mx)))/mx; C+=vec3(1.,.72,.92)*min(1.,e*1.7)*exp(-x*x*34.)*run*.62*smoothstep(.98,.55,abs(vO.z));      // the thread of light: a note is seen from anywhere
  o=vec4(tone(C),1.); }`;

function keyDrop(THREE, rows, cols) {      // rows along, more of them in the caps
  const p = [], ix = [], R = rows + 1, Q = cols + 1; for (let r = 0; r <= rows; r++) { const cap = Math.round(rows * 0.3), q = r < cap ? -1 - (1 - r / cap) : r > rows - cap ? 1 + (r - rows + cap) / cap : (r - cap) / (rows - 2 * cap) * 2 - 1; for (let c = 0; c <= cols; c++) p.push(q, -0.42 + c / cols * (Math.PI + 0.84), 0); }
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < Q - 1; c++) { const a = r * Q + c, b = a + Q; ix.push(a, a + 1, b, b, a + 1, b + 1); } return { p, ix };
}

const KEYS = {
  id: 'keys', word: 'Keys', hue: '#FF12A8', w: KEYS_W, d: KEYS_D, row: 'keys', glide: true, start: { oct: 3, chrom: 0 },
  svg: 'M4 5.500h16c.8 0 1.200.5 1.200 1.200v10.600c0 .7-.4 1.200-1.200 1.200H4c-.8 0-1.200-.5-1.200-1.200V6.700c0-.7.4-1.200 1.200-1.200zM7.400 13v5.500M12 13v5.500M16.600 13v5.500M6 5.500V11c0 2.600 2.800 2.600 2.800 0V5.500M10.600 5.500V11c0 2.600 2.800 2.600 2.800 0V5.500M15.200 5.500V11c0 2.600 2.800 2.600 2.800 0V5.500',
  cells: () => 26, cellAt: keyAt, rim: [[-0.268, -0.0800], [-0.226, -0.0805], [-0.184, -0.0805], [-0.142, -0.0805]],
  uv(I, cell, x, z, c) { const b = I.set.chrom && BLACK.includes(cell); c.u = (x - keyX(I, cell)) / (b ? 0.0115 : 0.017); c.w = (z - (b ? BZ : KZ)) / (b ? BL : KL); },
  spot(I, cell, out) { out[0] = keyX(I, cell); out[1] = cell === OCT ? JZ : I.set.chrom ? (BLACK.includes(cell) ? BZ : 0.050) : KZ + 0.012; return out; },
  key(I, code) { const a = KEYROW.indexOf(code), b = TOPROW.indexOf(code), n = a >= 0 ? a : b >= 0 ? b + 5 : -1; return n < 0 ? -1 : I.set.chrom ? WHITE[n] : n; },
  build(kit, I, host) {
    const { THREE, clamp, mix, ss } = kit, low = !!kit.light, group = new THREE.Group(), N = 26, set = { oct: 3, chrom: 0 };
    const drop = keyDrop(THREE, low ? 14 : 21, low ? 8 : 10), geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(drop.p, 3)); geo.setIndex(drop.ix);
    const A = new Float32Array(N * 4), B = new Float32Array(N * 4), C = new Float32Array(N * 4), D = new Float32Array(N * 4), at = {}; for (const [k, a] of [['iA', A], ['iB', B], ['iC', C], ['iD', D]]) geo.setAttribute(k, at[k] = new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage));
    const calm = { value: 0 }, rich = { value: 1 }, keys = new THREE.Mesh(geo, kit.raw(KEY_V(kit), KEY_F(kit), { ...kit.over, depthWrite: true }, { uCalm_: calm, uRich: rich })); keys.renderOrder = 1.5;      // the drops first and the pool after them: most of it lies hidden under them, and what is hidden costs nothing
    const uHit = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uTint = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uGlow = { value: 0 }, uE = { value: new Float32Array(32) };
    const box = (x, z) => { const a = Math.abs(x) - 0.272, b = Math.abs(z) - 0.066; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - 0.020; };
    // under every drop the pool is dark where it stands, and coloured by the note that is in it
    const pool = new THREE.Mesh(poolGeometry(THREE, box, 0.34, low ? 72 : 120), kit.raw(POOL_V(kit), POOL_F(kit, `uniform float uE[32]; vec3 pool(vec2 p){ float k=p.x/.038+7.,i=clamp(floor(k+.5),0.,14.),g=k-i,z=smoothstep(.090,.060,abs(p.y-.008)); return pal(mix(.02,.16,fract(i*.618)))*uE[int(i)]*z*(.10+.55*smoothstep(.36,.5,abs(g))); }`), { ...kit.over, depthWrite: true }, { uHit, uTint, uGlow, uE, uRich: rich })); pool.renderOrder = 1.6;
    for (const m of [pool, keys]) { m.frustumCulled = false; m.matrixAutoUpdate = false; group.add(m); }
    // per key: how loud its light is, how deep the finger is in it and how fast that changes, where it touches, who holds it
    const env = new Float32Array(N), dep = new Float32Array(N), spd = new Float32Array(N), near = new Float32Array(N), held = new Int8Array(N), want = new Float32Array(N), ha = new Int32Array(CONTACTS), hb = new Int32Array(CONTACTS), mix0 = new Float32Array(CONTACTS), mixR = new Float32Array(CONTACTS), hzNow = new Float32Array(CONTACTS), fresh = new Float32Array(CONTACTS), live = new Array(CONTACTS).fill(null);
    let hitN = 0, count = 15, rootN = -1, dirty = true, lift = -1, vib = 0, shimmer = 0, base = 0, long = false, glow = 0; const col = [0, 0, 0], voice = () => kit.mods.voice;
    const deg = (cell) => (set.chrom ? WHITE.reduce((b, s, i) => (Math.abs(s - cell) < Math.abs(WHITE[b] - cell) ? i : b), 0) : cell);
    /** The pitch of a key. On the floor everything lies an octave lower: that is what feet and big things sound like */
    const hz = (cell) => { const k = voice().key, o = set.oct - (I.s && I.s.kind === 'floor' ? 1 : 0); return set.chrom ? k.note(0, o) * 2 ** (cell / 12) : k.note(cell, o); };
    function lay() {      // which drops there are, and where. Only when the order or the scale changes
      const n = Math.max(1, voice().key.n | 0 || 5); rootN = n; count = set.chrom ? 25 : 15; for (let i = 0; i < count; i++) { const b = set.chrom && BLACK.includes(i), root = set.chrom ? i % 12 === 0 : i % n === 0; A[i * 4] = keyX(I, i); A[i * 4 + 1] = b ? BZ : KZ; A[i * 4 + 2] = b ? 0.0115 : 0.0168; A[i * 4 + 3] = b ? BL : KL; D[i * 4] = b ? 0.93 : root ? 0.335 : mix(0.005, 0.150, set.chrom ? i % 12 / 12 : i % n / n); D[i * 4 + 1] = b ? 1 : 0; C[i * 4 + 2] = (i * 0.618) % 1; }
      const j = count * 4; A[j] = JX; A[j + 1] = JZ; A[j + 2] = 0.0088; A[j + 3] = 0.0092; D[j] = 0.80 - 0.15 * (set.oct - 2); D[j + 1] = 0; C[j + 2] = 0.3; geo.instanceCount = count + 1; at.iA.needsUpdate = at.iD.needsUpdate = true; dirty = false;
    }
    const color = (c) => (c.w > 1 ? 0 : clamp(0.5 - c.w * 0.62)), cutOf = (v, bright) => 900 * 2 ** (2.6 * v) * 2 ** (1.7 * bright - 0.7) * (I.s && I.s.kind === 'floor' ? 0.7 : 1), bend = (c) => { const a = Math.max(0, Math.abs(c.u) - 0.6) / 0.4; return 2 ** (Math.sign(c.u) * clamp(a) * 30 / 1200); };
    function sing(c, v) {      // two voices for one key: a round one, and over it a fractal one that comes with the place along the key
      const V = voice(), vel = host.loud(v), b = color(c), f = hz(c.cell), p = I.at; mix0[c.n] = b; hzNow[c.n] = f; ha[c.n] = V.hold(I.fx ? V.FX : V.DRY, f, vel * (1 - 0.55 * b), 1, cutOf(vel, b), 1.9, p.x + (c.x * 0.8), p.y, p.z) | 0; hb[c.n] = 0; if (b > 0.10) over(c, f, vel, b);
    }
    /** The fractal voice starts with room to grow: a finger that slides to the far end finds it there */
    function over(c, f, vel, b) { const V = voice(), r = mixR[c.n] = Math.max(b, 0.45); hb[c.n] = V.hold(I.fx ? V.FX : V.DRY, f, vel * 0.62 * r, 4, cutOf(vel, b) * 1.15, 1.5, I.at.x + c.x * 0.8, I.at.y, I.at.z) | 0; if (hb[c.n] && b < r) V.bend(hb[c.n], 0, b / r, 0); }
    function ripple(c, v) { const h = uHit.value[hitN], q = uTint.value[hitN]; hitN = (hitN + 1) % 8; kit.pal(D[Math.min(c.cell, count) * 4], col); h.set(c.x, c.z, 0, kit.calm() ? 0.25 : 0.30 + 0.45 * v); q.set(col[0], col[1], col[2], 1); }
    const slot = (cell) => (cell === OCT ? count : cell);
    const part = {
      group, glow: 0, tint: 0.1, tris: 0,
      on(c) { live[c.n] = c; ha[c.n] = hb[c.n] = 0; fresh[c.n] = 0; if (c.cell === OCT) { long = false; dep[count] = Math.max(dep[count], 0.5); return; } sing(c, c.v); if (!c.far || true) host.played(deg(c.cell)); const i = slot(c.cell); env[i] = Math.max(env[i], kit.calm() ? 0.5 : 0.55 + 0.45 * host.loud(c.v)); spd[i] += 14 * host.loud(c.v); ripple(c, host.loud(c.v)); },
      drag(c) {
        if (live[c.n] !== c || c.cell === OCT) return; const V = voice(); if (c.moved >= 0) { if (c.cell === OCT) return; host.played(deg(c.cell)); const i = slot(c.cell); env[i] = Math.max(env[i], 0.6); spd[i] += 6; ripple(c, 0.4); }
        const vel = host.loud(c.v), b = color(c), f = hz(c.cell) * bend(c), depth = I.s ? 0 : clamp(c.depth / 0.024), lev = I.s ? 1 : 0.80 + 0.45 * depth, b0 = mix0[c.n]; hzNow[c.n] = f; if (!hb[c.n] && b > 0.14 && ha[c.n]) over(c, f, vel, b);
        if (ha[c.n]) V.bend(ha[c.n], f, lev * (1 - 0.55 * b) / (1 - 0.55 * b0), cutOf(vel, b)); if (hb[c.n]) V.bend(hb[c.n], f, Math.max(0.02, lev * b / mixR[c.n]), cutOf(vel, b) * 1.15); fresh[c.n] = 0;
      },
      off(c) { const V = voice(); if (ha[c.n]) V.free(ha[c.n]); if (hb[c.n]) V.free(hb[c.n]); ha[c.n] = hb[c.n] = 0; if (live[c.n] === c) live[c.n] = null; if (c.cell === OCT && !long && !c.far && c.age < 0.6 && c.ends !== 'hush') { set.oct = set.oct >= 4 ? 2 : set.oct + 1; I.set.oct = set.oct; dirty = true; host.changed(I); host.buzz(c, 0.4, 18); } },
      set(o) { if (Number.isFinite(o.oct)) set.oct = clamp(Math.round(o.oct), 1, 5); if (o.chrom !== undefined) set.chrom = o.chrom ? 1 : 0; I.set.oct = set.oct; I.set.chrom = set.chrom; dirty = true; }, get: () => ({ oct: set.oct, chrom: set.chrom }),
      quiet() { const V = voice(); for (let n = 0; n < CONTACTS; n++) { if (ha[n]) V.free(ha[n]); if (hb[n]) V.free(hb[n]); ha[n] = hb[n] = 0; } },
      step(dt, t, play) {
        const V = voice(), soft = kit.calm(); if (dirty || rootN !== (Math.max(1, V.key.n | 0 || 5))) { rootN = V.key.n | 0 || 5; lay(); }
        rich.value = play.level > 1 ? 1 : 0; want.fill(0); held.fill(0); vib += dt * (soft ? 3 : 5) * TAU; let any = 0, up = 0;
        for (let n = 0; n < CONTACTS; n++) { const c = live[n]; if (!c) continue; const i = slot(c.cell); held[i] = 1; want[i] = Math.max(want[i], I.s ? 1 : 0.62 + 0.38 * clamp(c.depth / 0.024)); C[i * 4] += (c.x - A[i * 4] - C[i * 4]) * (1 - Math.exp(-dt / 0.03)); C[i * 4 + 1] += (c.z - A[i * 4 + 1] - C[i * 4 + 1]) * (1 - Math.exp(-dt / 0.03)); any++;
          if (c.cell === OCT) { if (!long && c.age > 0.6 && !c.far) { long = true; set.chrom = set.chrom ? 0 : 1; I.set.chrom = set.chrom; part.quiet(); dirty = true; host.changed(I); host.buzz(c, 0.7, 40); } continue; }
          fresh[n] += dt; const deep = I.s ? 0 : ss(0.008, 0.022, c.depth); if (deep > 0.02 || fresh[n] > 4) { fresh[n] = 0; const f = hzNow[n] * (1 + 0.0069 * deep * Math.sin(vib)); if (ha[n]) V.bend(ha[n], f, 0, 0); if (hb[n]) V.bend(hb[n], f, 0, 0); } }
        // 🌬️ a hand that rises over what still sounds lets it bloom: shimmer. Whoever moves that effect elsewhere is right, and this takes it up from there
        for (let i = 0; i < 2; i++) if (I.over[i] > 0) up = Math.max(up, ss(0.07, 0.25, I.over[i]));
        if (I.fx && V.on) { const now = V.fx.get('shimmer') || 0, to = up * ss(0.02, 0.10, V.level) * 0.55; if (Math.abs(now - Math.min(1, base + shimmer)) > 0.02) { base = now; shimmer = 0; } const next = shimmer + (to - shimmer) * (1 - Math.exp(-dt / (to > shimmer ? 0.25 : 0.9))); if (Math.abs(next - shimmer) > 0.004 || to === 0 && shimmer > 0 && next < 0.004) { shimmer = next < 0.004 ? 0 : next; V.fx.set('shimmer', Math.min(1, base + shimmer)); } }
        let sum = 0; for (let i = 0; i <= count; i++) { const h = held[i], e = env[i]; env[i] = h ? e + ((i === count ? 0.35 : 0.42) - e) * (1 - Math.exp(-dt / (e > 0.42 ? 0.9 : 0.10))) : e * Math.exp(-dt / 0.42); sum += env[i];
          spd[i] += ((want[i] - dep[i]) * (h ? 1500 : 520) - spd[i] * (h ? 62 : 24)) * dt; dep[i] = clamp(dep[i] + spd[i] * dt, -0.35, 1.25); near[i] += ((I.hover[0] === i || I.hover[1] === i || I.hover[2] === i ? 1 : 0) - near[i]) * (1 - Math.exp(-dt / 0.07));
          const k = clamp(I.k * 1.9 - Math.abs(A[i * 4]) * 3.0), pop = k <= 0 ? 0.001 : k * k * (3 - 2 * k) * (1 + 0.16 * Math.sin(k * Math.PI)); B[i * 4] = env[i]; B[i * 4 + 1] = dep[i]; B[i * 4 + 2] = near[i] * 0.8; B[i * 4 + 3] = pop; }
        for (let i = 0; i < 15; i++) uE.value[i] = set.chrom ? env[WHITE[i]] : env[i]; at.iB.needsUpdate = at.iC.needsUpdate = true; glow += (Math.min(1, sum * 0.5) - glow) * (1 - Math.exp(-dt / 0.25)); part.glow = glow; uGlow.value = glow; calm.value = soft ? 1 : 0;
        for (const h of uHit.value) if (h.w > 0.003) { h.z += dt * (soft ? 0.5 : 1); h.w *= Math.exp(-dt / 0.55); }
      }
    }; part.tris = drop.ix.length / 3 * 16 + pool.geometry.index.count / 3; lay(); return part;
  }
};

// ═══════════════════════════════════════════════════════════════ 🌺 Drum Lilies ═══
const BED = [[-0.1905, 0.030], [-0.0635, 0.002], [0.0635, 0.002], [0.1905, 0.030]], PETAL = 0.0480, LILY = ['#FF12A8', '#12D4FF', '#7A3BFF', '#FF9A1E'].map(rgb), LOOK = [0.02, 0.62, 0.90, 0.36];
const LILY_V = (kit) => `${kit.glsl.HEAD}
in vec3 position; in vec4 iA,iB,iC,iD; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform float uT; out vec3 vN,vE,vC; out vec4 vQ,vS; flat out float vK;
// r from the heart to the tips, a round. iB.y: 0 the upper petals, 1 the lower ones that look out between them
vec3 S(float r,float a){ float low=iB.y,open=iB.w,c=cos(3.*a),pet=abs(c),tip=pow(pet,.55),rim=mix(1.,.60+.42*tip,smoothstep(.36,.80,r)),R=iA.z*mix(1.,1.10,low)*rim*mix(.62,1.,open);
  float dome=r<.34?.0128*sqrt(max(0.,1.-r*r/.1156)):0.,cup=smoothstep(.30,.74,r),curl=smoothstep(.74,1.,r),y=dome+mix(.0030,.0145,cup)*mix(1.,.55,low)-.0085*curl*curl*(1.2-.4*tip)+.0030*cup*(1.-curl)*(1.-2.*pow(1.-pet,1.5))+.0016*sin(uT*.9+iA.x*30.+a*2.)*curl; y=mix(y+.030*r*(1.-low*.3),y,open);
  y+=iB.z*.0030*cup*(1.+sin(r*16.-uT*8.)*.35); vec2 p=vec2(cos(a),sin(a))*r*R; vec2 d=p-iC.xy; float g=dot(d,d)/2.4e-4; y+=iC.z*(-.0100*exp(-g)+.0040*exp(-(sqrt(g)-1.7)*(sqrt(g)-1.7)*1.5))*(1.-.5*low); return vec3(p.x,max(y,.0006)-.0022*low,p.y); }
void main(){ float r=position.x,a=position.y; vec3 p=S(r,a),u=S(r+.012,a)-S(max(r-.012,0.),a),w=S(r+1e-3,a+.03)-S(r+1e-3,a-.03),n=normalize(cross(w,u)+vec3(0.,1e-9,0.)); float s=iA.w,cs=cos(s),sn=sin(s); mat2 M=mat2(cs,sn,-sn,cs); p.xz=M*p.xz; n.xz=M*n.xz; float k=clamp(iB.w,0.,1.); p*=mix(.05,1.,k); p+=vec3(iA.x,.0010,iA.y);
  vQ=vec4(r,a,p.xz-iA.xy); vS=vec4(iB.z,iC.zw,iB.y); vC=iD.rgb; vK=iD.w; vec4 W=modelMatrix*vec4(p,1.); vN=mat3(modelMatrix)*n; vE=-(transpose(mat3(viewMatrix))*viewMatrix[3].xyz)-W.xyz; gl_Position=projectionMatrix*viewMatrix*W; }`;
const LILY_F = (kit) => `${WET(kit)}
in vec3 vN,vE,vC; in vec4 vQ,vS; flat in float vK; out vec4 o;
void main(){ vec3 n=normalize(vN),v=normalize(vE); if(dot(n,v)<0.) n=-n; float nv=clamp(dot(n,v),0.,1.),f=1.-nv,r=vQ.x,a=vQ.y,e=vS.x,low=vS.w; vec3 film=pal(vK+.30+.45*f+.10*r+uT*.012),c=vC;
  float s=a*3.,pet=abs(cos(s)),mid=smoothstep(.93,1.,pet),v0=acos(clamp(pet,0.,1.)),fan=pow(.5+.5*cos(v0*34.*(1.-.35*r)),5.)*smoothstep(.34,.5,r)*smoothstep(1.02,.7,r);
  vec3 throat=mix(c*.35+vec3(.10,.0,.16),c,smoothstep(.34,.72,r)); vec3 edge=mix(c,film,.45)+.06; vec3 b=mix(throat,edge,smoothstep(.72,1.,r)); b=mix(b,b*b*.75,.55*fan+.35*mid*smoothstep(1.,.6,r)); b*=1.-.42*low;
  if(uRich>.5&&r>.40&&r<.80){ vec2 g=vec2(v0*9./(.35+r),r*13.); vec2 i=floor(g),w=fract(g)-.5; float h=h1(vec3(i,floor(a/1.0472)+vK*9.)); float d=length(w-(h-.5)*.5); b=mix(b,vec3(.16,.0,.17)+c*.12,smoothstep(.24,.12,d)*step(.52,h)*smoothstep(.40,.50,r)*smoothstep(.80,.68,r)*.85); }      // freckles, as lilies have them
  float heart=smoothstep(.350,.325,r); vec3 C=heart<1.?wet(n,v,b,film,.15,1.,.35):vec3(0.);
  if(heart>0.){ vec3 q=vec3(vQ.zw*95.,uT*.12)-v*.9; q+=.6*sin(q.yzx*1.6+uT*.2); float w=pow(.5+.5*sin(q.x+q.y),3.); vec3 g=mix(c*1.05,film,.35*w+.2*f); vec3 H=wet(n,v,g,film,.1,1.35,0.)+g*w*.45+c*(.14+.75*e)*exp(-r*r*9.); C=mix(C,H,heart); }
  float seam=smoothstep(.05,.0,abs(r-.355)); C*=1.-.55*seam; C+=c*seam*e*.8; C*=mix(.50,1.,smoothstep(.0,.30,pet+smoothstep(.75,.5,r)));      // where two petals meet it is dark
  C+=(c*.8+film*.25)*e*(.20+.45*f*f+.35*smoothstep(.62,1.,r)); float w=(r-vS.z)/.13; if(vS.z>.001) C+=(c+.12)*exp(-w*w)*smoothstep(1.25,.45,vS.z)*.55*(1.-.4*low);      // one soft ring walks out over its own petals
  float mx=max(C.r,max(C.g,C.b)); if(mx>1.05) C*=(1.05+.15*(1.-exp(1.05-mx)))/mx; o=vec4(tone(C),1.); }`;
const LILIES = {
  id: 'lilies', word: 'Drums', hue: '#B04BFF', w: 0.52, d: 0.21, row: 'pads', dry: true, start: {}, rim: [[-0.060, -0.0980], [-0.020, -0.1000], [0.020, -0.1000], [0.060, -0.0980]],
  svg: 'M12 12.200c-1.800-2.600-1.800-6.200 0-8.700 1.800 2.500 1.800 6.100 0 8.700zM11.900 12.400c-3.100.5-6.300-1-7.900-3.700 3-.8 6.400.8 7.900 3.700zM12.100 12.400c3.100.5 6.300-1 7.900-3.700-3-.8-6.400.8-7.900 3.700zM11.900 12.600c-1.100 3-4 5-7.100 5.100.8-3 3.800-5.200 7.100-5.100zM12.100 12.600c1.100 3 4 5 7.100 5.100-.8-3-3.800-5.200-7.100-5.100zM12 14.500v6',
  cells: () => 12,
  cellAt(I, x, z, last) { let b = -1, near = 1e9; for (let i = 0; i < 4; i++) { const d = Math.hypot(x - BED[i][0], z - BED[i][1]) - (last >= 0 && (last / 3 | 0) === i ? 0.005 : 0); if (d < near) { near = d; b = i; } } if (near > 0.058) return -1; if (last >= 0 && (last / 3 | 0) === b) return last; return b * 3 + (near < 0.0175 ? 0 : near < 0.0385 ? 1 : 2); },
  uv(I, cell, x, z, c) { const p = BED[cell / 3 | 0]; c.u = (x - p[0]) / PETAL; c.w = (z - p[1]) / PETAL; }, spot(I, cell, out) { const p = BED[cell / 3 | 0], k = cell % 3; out[0] = p[0]; out[1] = p[1] + [0, 0.028, 0.043][k]; return out; },
  key(I, code, shift) { const n = 'Digit1 Digit2 Digit3 Digit4'.split(' ').indexOf(code); return n < 0 ? -1 : n * 3 + (shift ? 1 : 0); },
  build(kit, I, host) {
    const { THREE, clamp, ss } = kit, low = !!kit.light, group = new THREE.Group(), RAD = [0, 0.21, 0.31, 0.345, 0.52, 0.72, 0.89, 1], RINGS = 7, PER = low ? 7 : 11, AROUND = PER * 6, p = [], ix = [];
    for (let r = 0; r <= RINGS; r++) { for (let a = 0; a <= AROUND; a++) { const w = a % PER / PER * 2 - 1, e = Math.sign(w) * (1 - (1 - Math.abs(w)) ** 1.12); p.push(RAD[r], ((a / PER | 0) + 0.5 * e) * TAU / 6, 0); if (r < RINGS && a < AROUND) { const A = r * (AROUND + 1) + a, B = A + AROUND + 1; ix.push(A, A + 1, B, B, A + 1, B + 1); } } }
    const geo = new THREE.InstancedBufferGeometry(), N = 8, A = new Float32Array(N * 4), B = new Float32Array(N * 4), C = new Float32Array(N * 4), D = new Float32Array(N * 4), at = {}; geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setIndex(ix); for (const [k, a] of [['iA', A], ['iB', B], ['iC', C], ['iD', D]]) geo.setAttribute(k, at[k] = new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage)); geo.instanceCount = N;
    for (let i = 0; i < N; i++) { const f = i & 3, lo = i < 4 ? 0 : 1, b = BED[f]; A.set([b[0], b[1], PETAL, f * 0.4 + (lo ? Math.PI / 6 : 0)], i * 4); B[i * 4 + 1] = lo; D.set([...LILY[f], LOOK[f]], i * 4); }
    const rich = { value: 1 }, flowers = new THREE.Mesh(geo, kit.raw(LILY_V(kit), LILY_F(kit), { ...kit.over, depthWrite: true, side: THREE.DoubleSide }, { uRich: rich })); flowers.renderOrder = 1.5;
    const uHit = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uTint = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uGlow = { value: 0 }, uF = { value: Array.from({ length: 4 }, () => new THREE.Vector4()) };
    const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, bed = (x, z) => { let d = 9; for (const b of BED) d = smin(d, Math.hypot(x - b[0], z - b[1]) - 0.0600, 0.075); for (let i = 0; i < 3; i++) { const a = BED[i], b = BED[i + 1], ux = b[0] - a[0], uz = b[1] - a[1], k = clamp(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz)); d = smin(d, Math.hypot(x - a[0] - ux * k, z - a[1] - uz * k) - 0.047, 0.03); } return smin(d, Math.hypot(Math.max(Math.abs(x) - 0.075, 0), z + 0.070) - 0.022, 0.06); };
    const pool = new THREE.Mesh(poolGeometry(THREE, bed, 0.33, low ? 84 : 110, -0.045), kit.raw(POOL_V(kit), POOL_F(kit, `uniform vec4 uF[4]; const vec2 K[4]=vec2[4](${BED.map((b) => `vec2(${b[0]},${b[1].toFixed(4)})`).join(',')}); vec3 pool(vec2 p){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ float r=length(p-K[i]); c+=uF[i].rgb*uF[i].w*(.55*smoothstep(.075,.046,r)); c-=vec3(.03,.012,.045)*smoothstep(.058,.040,r); } return c; }`), { ...kit.over, depthWrite: true }, { uHit, uTint, uGlow, uF, uRich: rich })); pool.renderOrder = 1.6;
    for (const m of [pool, flowers]) { m.frustumCulled = false; m.matrixAutoUpdate = false; group.add(m); }
    const env = new Float32Array(4), dep = new Float32Array(4), spd = new Float32Array(4), walk = new Float32Array(4), last = new Float32Array(4).fill(-9), dx = new Float32Array(4), dz = new Float32Array(4), want = new Float32Array(4), live = new Array(CONTACTS).fill(null), next = new Float64Array(CONTACTS), every = new Float32Array(CONTACTS), seen = new Float64Array(CONTACTS), era = new Float64Array(CONTACTS); let hitN = 0, now = 0, glow = 0;
    const voice = () => kit.mods.voice;
    function flash(f, v, x, z, ring) {      // the ring of light: one at a time for each flower, at most three a second. A hat is only a spark
      env[f] = Math.max(env[f], (f === 2 ? 0.45 : 0.75) * (kit.calm() ? 0.6 : 1) * (0.5 + 0.5 * v)); if (now - last[f] < 0.34) return; last[f] = now; walk[f] = 0.02; if (f === 2 && ring !== 9) return; const h = uHit.value[hitN], q = uTint.value[hitN], c = LILY[f]; hitN = (hitN + 1) % 8; h.set(x, z, 0.06, (kit.calm() ? 0.3 : 0.7) * v); q.set(c[0], c[1], c[2], 1);
    }
    const part = {
      group, glow: 0, tint: 0, tris: ix.length / 3 * N + pool.geometry.index.count / 3,
      on(c) { live[c.n] = c; every[c.n] = 0; const f = c.cell / 3 | 0, k = c.cell % 3, v = host.loud(c.v), V = voice(), floor = I.s && I.s.kind === 'floor'; era[c.n] = V.era; V.drum(f, k, v * (floor ? 0.9 : 1), I.at.x + c.x * 0.8, I.at.y, I.at.z, 0, I.fx ? V.FX : V.DRY); spd[f] += 16 * v; dx[f] = c.x - BED[f][0]; dz[f] = c.z - BED[f][1]; flash(f, v, c.x, c.z, k); if (f === 0 && I.s && !c.far) { const q = c.x * I.scale, w = c.z * I.scale; kit.crest(I.s, I.x + q * I.ux - w * I.uz, I.z + q * I.uz + w * I.ux, 0.25 * v); } },
      drag() {}, off(c) { if (live[c.n] === c) live[c.n] = null; }, set() {}, get: () => ({}), quiet() { for (let i = 0; i < CONTACTS; i++) every[i] = 0; },
      step(dt, t, play) {
        const V = voice(), b = V.beat, soft = kit.calm(); now = t; want.fill(0); rich.value = play.level > 1 ? 1 : 0;
        for (let n = 0; n < CONTACTS; n++) { const c = live[n]; if (!c) continue; const f = c.cell / 3 | 0; want[f] = 1; dx[f] += (c.x - BED[f][0] - dx[f]) * (1 - Math.exp(-dt / 0.04)); dz[f] += (c.z - BED[f][1] - dz[f]) * (1 - Math.exp(-dt / 0.04));
          // 🥁 a finger that stays makes it roll, on the grid of the room. Nearer to the heart twice as fast. Worked out from the beat each time, never counted
          if (c.age < 0.35 || c.far || !V.on || V.era !== era[n]) continue; const e = Math.hypot(c.u, c.w) < (every[n] === 0.25 ? 0.46 : 0.38) ? 0.25 : 0.5, p0 = b.pos(); if (every[n] !== e) { every[n] = e; next[n] = Math.ceil((p0 + 0.02) / e - 1e-6); seen[n] = Math.floor(b.heard() / e); }
          const to = p0 + 0.12 * b.bpm / 60; for (let g = 0; g < 4 && next[n] * e < to; g++, next[n]++) { if (next[n] * e < p0 - 0.02) { next[n] = Math.ceil(p0 / e); continue; } V.drum(f, c.cell % 3, host.loud(c.v) * (next[n] % (0.5 / e) ? 0.44 : 0.62), I.at.x + c.x * 0.8, I.at.y, I.at.z, b.at(next[n] * e), I.fx ? V.FX : V.DRY); }
          const s = Math.floor(b.heard() / e); if (s !== seen[n]) { seen[n] = s; spd[f] += 5; flash(f, 0.5, c.x, c.z, 9); } }
        let sum = 0; for (let f = 0; f < 4; f++) { env[f] *= Math.exp(-dt / (soft ? 0.7 : 0.38)); sum += env[f]; spd[f] += ((want[f] * 0.8 - dep[f]) * 700 - spd[f] * (want[f] ? 40 : 20)) * dt; dep[f] = clamp(dep[f] + spd[f] * dt, -0.5, 1.3); if (walk[f] > 0) { walk[f] += dt * (soft ? 1.1 : 2.3); if (walk[f] > 1.25) walk[f] = 0; } const c = LILY[f], q = uF.value[f]; q.set(c[0], c[1], c[2], env[f]);
          const near = I.hover[0] / 3 === f || I.hover[0] >= f * 3 && I.hover[0] < f * 3 + 3 || I.hover[1] >= f * 3 && I.hover[1] < f * 3 + 3 || I.hover[2] >= f * 3 && I.hover[2] < f * 3 + 3 ? 0.10 : 0, k = clamp(I.k * 2.2 - Math.abs(f - 1.5) * 0.5), open = k * k * (3 - 2 * k) * (1 + 0.12 * Math.sin(k * Math.PI)) - 0.10 * dep[f] + near;
          for (let i = f; i < 8; i += 4) { const a = A[i * 4 + 3], cs = Math.cos(a), sn = Math.sin(a); B[i * 4 + 2] = env[f]; B[i * 4 + 3] = open; C[i * 4] = dx[f] * cs + dz[f] * sn; C[i * 4 + 1] = -dx[f] * sn + dz[f] * cs; C[i * 4 + 2] = dep[f]; C[i * 4 + 3] = walk[f]; } }
        at.iB.needsUpdate = at.iC.needsUpdate = true; glow += (Math.min(1, sum * 0.6) - glow) * (1 - Math.exp(-dt / 0.2)); part.glow = glow; uGlow.value = glow; for (const h of uHit.value) if (h.w > 0.003) { h.z += dt * (soft ? 0.5 : 1); h.w *= Math.exp(-dt / 0.55); }
      }
    }; return part;
  }
};
export const KINDS = [KEYS, LILIES];

// ═══════════════════════════════════════════════════════════════ 🕷️ the host ═══
const GEM_V = (kit) => `${kit.glsl.HEAD}
in vec3 position,normal; in vec4 jP,jX,jY,jS; uniform mat4 viewMatrix,projectionMatrix; out vec3 vO,vN,vE; flat out vec4 vS; flat out vec3 vC;
void main(){ vec3 X=jX.xyz,Y=jY.xyz,Z=cross(X,Y); float r=jP.w*(1.+.16*jS.y); vec3 p=position*vec3(1.,1.-.25*jS.w,1.); vO=position; vN=X*normal.x+Y*normal.y+Z*normal.z; vec3 W=jP.xyz+(X*p.x+Y*p.y+Z*p.z)*r; vS=vec4(jX.w,jS.yzw); int k=int(jX.w+.5); vC=${JEWELS.map((c, i) => `${i < 3 ? `k==${i}?` : ''}vec3(${c})`).join(':')};
  vS.w=jY.w; vE=-(transpose(mat3(viewMatrix))*viewMatrix[3].xyz)-W; gl_Position=projectionMatrix*viewMatrix*vec4(W,1.); }`;
/** 💎 A cut stone with its deed scratched into the table: four ways, growing, a wave, closing. Signs, no letters. */
const GEM_F = (kit) => `${WET(kit)}
in vec3 vO,vN,vE; flat in vec4 vS; flat in vec3 vC; out vec4 o;
float ln(vec2 p,vec2 a,vec2 b){ vec2 d=b-a; float h=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*h); }
void main(){ vec3 n=normalize(vN),v=normalize(vE); int k=int(vS.x+.5); float near=vS.y,go=vS.z,on=vS.w,r=length(vO.xz),a=atan(vO.z,vO.x),nv=clamp(dot(n,v),0.,1.),f=1.-nv; vec2 p=vO.xz*1.35;
  float fac=cos(a*8.)*step(.62,r); vec3 c=vC*(.80+.16*fac); float lit=k==2?on:1.; c=mix(c*.34+vec3(.05,.0,.09),c,lit); vec3 film=pal(.1+.6*f+.05*fac+uT*.02); vec3 C=wet(normalize(n+.18*fac*normalize(cross(n,v)+1e-4)),v,c,film,0.,1.35,0.);
  C+=c*(.30+.10*sin(uT*1.1+float(k)*1.7))*exp(-r*r*2.2)*lit+c*near*.35; float d=9.;
  if(k==0){ vec2 q=abs(p); if(q.y>q.x) q=q.yx; d=min(ln(q,vec2(.16,0.),vec2(.60,0.)),ln(q,vec2(.60,0.),vec2(.42,.17))); }
  else if(k==1){ vec2 q=abs(p); float e=max(q.x,q.y); d=min(abs(e-.18),abs(e-.52)+step(min(q.x,q.y),.22)*.3); }
  else if(k==2){ d=min(abs(p.y+.17-.13*sin(p.x*6.5)),abs(p.y-.17-.13*sin(p.x*6.5+1.)))+step(.62,abs(p.x))*.5; }
  else { vec2 q=vec2(abs(p.x),abs(p.y)); d=min(ln(q,vec2(.12,.14),vec2(.50,.14)),min(ln(q,vec2(.12,.14),vec2(.30,.34)),9.)); }
  float s=smoothstep(.095,.045,d)*step(.30,vO.y); C=mix(C,vec3(1.,.93,.98),s*(.80+.2*near)*mix(.45,1.,lit)); if(go>0.){ float w=fract(a/TAU+.75),e=smoothstep(.70,.74,r)*smoothstep(.98,.94,r); C=mix(C,vec3(1.,.85,.97),e*step(w,go)); } o=vec4(tone(C),1.); }`;
const PAD_V = (kit) => `${kit.glsl.HEAD} in vec3 position; in vec4 jP,jX,jY,jS; uniform mat4 viewMatrix,projectionMatrix; out vec2 q; flat out vec4 vP,vS; void main(){ vec3 X=jX.xyz,Z=cross(X,jY.xyz); vec2 h=vec2(jP.w,jX.w)+jY.w; q=position.xz*h; vP=vec4(jP.w,jX.w,jY.w,0.); vS=jS; gl_Position=projectionMatrix*viewMatrix*vec4(jP.xyz+X*q.x+Z*q.y,1.); }`;
/** 🌑 What it lies on: a soft shadow, and the light of what is being played. jS.x: how dark, y: how much light, z: its hue, w: 1 = the place where it would sit. */
const PAD_F = (kit) => `${kit.glsl.HEAD} in vec2 q; flat in vec4 vP,vS; out vec4 o; uniform float uT; ${kit.glsl.PAL}
void main(){ float r=vS.w<-.5?min(vP.x,vP.y):.03; vec2 d=abs(q)-vP.xy+r; float s=length(max(d,0.))+min(max(d.x,d.y),0.)-r,m=vP.z; if(vS.w>.5){ float e=exp(-s*s*9e4),in_=smoothstep(.0,-.05,s)*.0+.16*step(s,0.),w=.75+.25*sin((q.x+q.y)*60.-uT*2.4); vec3 c=pal(.33+.10*sin(q.x*9.+uT*.5)); float a=(e*w+in_)*vS.x; o=vec4(c*a,a*.55); return; }
  float k=clamp(1.-max(s,-.02)/m,0.,1.); k*=k; float a=k*.62*vS.x; vec3 c=pal(vS.z+.12*sin(q.x*7.+uT*.3))*k*k*vS.y; if(a+vS.y*k<.004) discard; o=vec4(vec3(.05,.0,.09)*a*.4+c*.62,a); }`;

export function makeInstruments(kit, kinds) {
  const { THREE, room, clamp, ss, hands } = kit, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), byKind = new Map(kinds.map((k) => [k.id, k]));
  const a_ = V3(), b_ = V3(), c_ = V3(), d_ = V3(), e_ = V3(), x_ = V3(), y_ = V3(), z_ = V3(), p_ = V3(), n_ = V3(), UP = V3(0, 1, 0), q_ = new THREE.Quaternion(), r_ = new THREE.Quaternion(), m_ = new THREE.Matrix4(), s_ = V3(), out2 = [0, 0];
  const group = new THREE.Group(); group.matrixAutoUpdate = false; const list = [], pool = [], log = [], api = { group, mine: [false, false], active: false, list, cost: 0 };
  let now = 0, canvas_ = kit.presenting(), presenting = false, moved = 0, turnN = room.turned ? room.turned.n : 0, saved = 0, storeAt = 0, said = {}, starting = 0, ready = false, silent = false, warming = false, fresh = 0, kept = null;
  const once = (id, text, sec) => { if (said[id]) return; said[id] = true; kit.say(text, sec); }, net = () => kit.net(), voice = () => kit.mods.voice, r3 = (v) => Math.round(v * 1e3) / 1e3, loud = (v) => 0.25 + 0.75 * clamp((v - 0.15) / 1.45) ** 0.6;

  // ---- 🌀 what all of them remember together ---- what you play becomes the seed
  const seed = api.seed = { deg: Int8Array.from([0, 2, 1, 3, 2, 1, 0, 0]), mute: Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 1]), rev: 0 }, tail = api.tail = [];
  const host = {
    seed, tail, loud,
    /** The last notes from the keys become the melody of the nest. Fewer than eight: it repeats what there is. false: nobody has played yet */
    take() { const n = tail.length; if (!n) return false; for (let i = 0; i < 8; i++) { seed.deg[i] = tail[i % n]; seed.mute[i] = 0; } seed.rev++; return true; },
    played(d) { if (tail.length < 8) tail.push(0); else for (let i = 0; i < 7; i++) tail[i] = tail[i + 1]; tail[tail.length - 1] = clamp(d, -7, 14); },
    /** For a part that changed its settings by itself: they are kept, and told to the others */
    changed(I) { I.look = 0.001; I.stale = true; }, buzz(c, amp, ms) { if (c && c.hand >= 0) kit.buzz(c.hand, amp, ms); }
  };

  // ---- records ---- one built part for each kind waits, two for keys: in a headset nothing is ever built in front of somebody's eyes
  function build(K) {
    const I = { id: '', kind: K.id, K, m: new THREE.Matrix4(), inv: new THREE.Matrix4(), hw: K.w / 2, hd: K.d / 2, scale: 1, size: 0, base: 0, k: 0, s: null, x: 0, z: 0, ux: 1, uz: 0, at: V3(), n: V3(0, 1, 0), set: { ...(K.start || {}) }, fx: !K.dry, by: null, mineOwn: true, rev: 0, part: null, cells: 0,
      used: false, bye: false, P: V3(), Q: new THREE.Quaternion(), tp: V3(), tq: new THREE.Quaternion(), snap: true, slip: 0, held: null, sit: null, sitAt: { s: null, x: 0, z: 0, ux: 1, uz: 0 }, was: '', lost: 0, home: 0, over: [0, 0], hover: [-1, -1, -1], near: [0, 0, 0, 0], lit: 0, shade: 0, away: 0, struck: new Float32Array(K.cells({ set: K.start || {} }) + 1).fill(-9), look: 0, dirty: false, sent: -9, moving: false, local: false, told: null, wait: 0, val: null, target: { kind: K.id, ref: null, word: K.word, c: V3(), n: V3(), up: V3(), hw: 0, hh: 0 } };
    I.target.ref = I; I.part = K.build(kit, I, host); I.cells = K.cells(I); const g = I.part.group; g.matrixAutoUpdate = false; g.visible = false; group.add(g); pool.push(I); return I;
  }
  const spare = (kind) => pool.find((I) => I.kind === kind && !I.used), many = (kind) => list.reduce((n, I) => n + (I.kind === kind && !I.bye ? 1 : 0), 0), name = () => { const b = crypto.getRandomValues(new Uint8Array(8)); let s = ''; for (const v of b) s += v.toString(16).padStart(2, '0'); return s; };
  function take(kind, most = 2) {      // a free part of that kind. On a page another one may be made; in a headset only what stands ready
    const K = byKind.get(kind); if (!K) return null; let I = spare(kind); if (!I && !kit.presenting() && pool.filter((q) => q.kind === kind).length < most) I = build(K); if (!I) return null;
    I.full = false; I.owe = 0; I.land = 0.006; I.sure = 0; I.seek = null; I.maker = ''; I.used = true; I.bye = false; I.k = 0; I.size = I.base = 0; I.scale = 1; I.fx = !K.dry; I.s = null; I.snap = true; I.slip = 0; I.held = I.sit = null; I.lost = I.home = I.away = I.lit = I.shade = I.look = 0; I.dirty = I.moving = I.local = I.stale = false; I.told = null; I.sent = -9; I.by = null; I.rev = 0; I.val = null; I.over[0] = I.over[1] = 0; I.near.fill(0); I.struck.fill(-9); return I;
  }
  function drop(I) { quietOne(I, 'gone'); I.used = false; I.part.group.visible = false; const i = list.indexOf(I); if (i >= 0) list.splice(i, 1); for (const P of presses) if (P.on && P.I === I) P.on = false; retry = 0; }

  // ---- 🏠 where one stands ----
  const flat = (s) => Math.abs(s.m.elements[5]) > 0.7, alive = (s) => !!s && s.gone < 0.5 && room.surfaces.includes(s), wide = (I, s) => SIZES[s.kind === 'floor' ? 2 : I.size];
  /** Its own right on a plane, so that the near edge looks to whoever stands at `eye`; on a wall it is simply upright. Close to straight counts as straight: it lies along the edge of a table */
  function face(s, x, z, eye, o, neat = 0.30) { o.ux = 1; o.uz = 0; if (!flat(s)) return o; a_.copy(eye).applyMatrix4(s.inv); const dx = a_.x - x, dz = a_.z - z, l = Math.hypot(dx, dz); if (l > 0.05) { o.ux = dz / l; o.uz = -dx / l; } return straight(o, neat); }
  function straight(o, neat) { if (Math.abs(o.uz) < neat) { o.ux = Math.sign(o.ux); o.uz = 0; } else if (Math.abs(o.ux) < neat) { o.uz = Math.sign(o.uz); o.ux = 0; } return o; }
  /** Half its width and half its depth on that plane. The kaleidoscopes of js/scopes.js say it themselves (`span`) */
  const half_ = [0, 0], half = (I, s) => { if (I.part && I.part.span) half_[0] = half_[1] = I.part.span(s) / 2; else { const k = wide(I, s); half_[0] = I.K.w / 2 * k; half_[1] = I.K.d / 2 * k; } return half_; };
  function tuck(I, s, o) { const [w, d] = half(I, s), X = Math.max(0, s.hx - Math.abs(o.ux) * w - Math.abs(o.uz) * d - 0.012), Z = Math.max(0, s.hz - Math.abs(o.uz) * w - Math.abs(o.ux) * d - 0.012); o.x = clamp(o.x, -X, X); o.z = clamp(o.z, -Z, Z); return o; }
  function crowd(I, s, o) {      // whoever hangs on another plane that lies in this one, or has lost its own a moment ago, takes up its place as well: the room of a host replaces every plane at once
    const [w, d] = half(I, s); for (const q of list) { if (q === I || q.bye) continue; let x = q.x, z = q.z, ux = q.ux, uz = q.uz; if (q.s !== s) { e_.copy(q.P).applyMatrix4(s.inv); if (Math.abs(e_.y) > 0.12) continue; x = e_.x; z = e_.z; const m = q.m.elements, e = s.m.elements; ux = (m[0] * e[0] + m[1] * e[1] + m[2] * e[2]) / q.scale; uz = (m[0] * e[8] + m[1] * e[9] + m[2] * e[10]) / q.scale; const l = Math.hypot(ux, uz); if (l < 0.2) { ux = 1; uz = 0; } else { ux /= l; uz /= l; } }
      const dx = o.x - x, dz = o.z - z; if (Math.abs(dx * ux + dz * uz) < w + q.hw + 0.02 && Math.abs(-dx * uz + dz * ux) < d + q.hd + 0.03) return true; }
    if (I.part && I.part.span && kit.wins) for (const p of kit.wins.panes) { if (p.s !== s || p.bye || p.fill) continue; const dx = o.x - p.X, dz = o.z - p.Z; if (Math.abs(dx * p.ux + dz * p.uz) < p.W + w && Math.abs(-dx * p.uz + dz * p.ux) < p.H + d) return true; }      // these are as large as a picture: beside it, not half on it
    return !!(kit.wins && kit.wins.find && kit.wins.find(s, o.x, o.z)); }
  /** The nearest free place on that plane: here, then beside it, then nearer or further. */
  function free_(I, s, o) { tuck(I, s, o); const x0 = o.x, z0 = o.z, [w2, d2] = half(I, s), w = w2 * 1.1, d = d2 * 1.24, far = I.part && I.part.span ? 7 : 5; for (let r = 0; r < far * far; r++) { const i = [0, 1, -1, 2, -2, 3, -3][r % far] * w, j = [0, 1, -1, 2, -2, 3, -3][r / far | 0] * d; o.x = x0 + o.ux * i - o.uz * j; o.z = z0 + o.uz * i + o.ux * j; tuck(I, s, o); if (!crowd(I, s, o)) return true; } o.x = x0; o.z = z0; return false; }
  function seat(I, s, o) { if (s !== I.s) { I.land = 0.006; I.sure = 0; } I.s = s; I.x = o.x; I.z = o.z; I.ux = o.ux; I.uz = o.uz; I.was = s.kind; I.rev_ = s.rev; I.lost = 0; I.sit = null; }
  /** Turns what lies askew upright again: it may lean and look wherever it likes, but its long edge stays level */
  function level(q) { n_.set(0, 1, 0).applyQuaternion(q); x_.set(1, 0, 0).applyQuaternion(q); if (Math.abs(n_.y) < 0.985) { a_.crossVectors(UP, n_).normalize(); if (a_.dot(x_) < 0) a_.negate(); x_.copy(a_); } else { x_.addScaledVector(n_, -x_.dot(n_)); x_.y *= 0.2; x_.addScaledVector(n_, -x_.dot(n_)).normalize(); } z_.crossVectors(x_, n_); return q.setFromRotationMatrix(m_.makeBasis(x_, n_, z_)); }
  const lean = (toward, tilt, q) => { b_.copy(toward).setY(0); if (b_.lengthSq() < 1e-6) b_.set(0, 0, 1); b_.normalize(); n_.copy(UP).multiplyScalar(Math.cos(tilt)).addScaledVector(b_, Math.sin(tilt)); x_.crossVectors(UP, b_).normalize(); z_.crossVectors(x_, n_); return q.setFromRotationMatrix(m_.makeBasis(x_, n_, z_)); };
  const PLACES = [[0, 0], [0, 1], [-0.6, 0], [0.6, 0], [-0.6, 1], [0.6, 1], [-1.2, 0], [1.2, 0], [-1.75, 0], [1.75, 0]];
  /** In front of the chest, leaning to the face. If a table lies there, on the table. The next one beside the first, as on an arc round whoever plays. */
  function chest(I, on = '') {
    const me = kit.me, eye = me.eye, f = me.fwd; let turn = 0, high = 0; const fits = (ang) => { for (const q of list) { if (q === I || q.bye) continue; const dx = q.P.x - eye.x, dz = q.P.z - eye.z, l = Math.hypot(dx, dz); if (l > 1.2 || Math.abs(q.P.y - eye.y + (high ? 0.11 : 0.30)) > 0.12 && (high || !q.s)) continue; const at = Math.atan2(-dx, -dz), mine = Math.atan2(-f.x, -f.z) + ang, gap = Math.abs(Math.atan2(Math.sin(at - mine), Math.cos(at - mine))); if (gap * 0.5 < q.hw + I.K.w / 2 + 0.03) return false; } return true; };
    // straight ahead; else straight ahead behind the first and higher, like the second manual of an organ; and only then to the sides, where one has to turn for it
    let ok = false; for (const [k, h] of PLACES) { turn = k; high = h; if (ok = fits(k)) break; } if (!ok) { turn = 2.5; high = 0; } const c = Math.cos(turn), s = Math.sin(turn), dx = f.x * c + f.z * s, dz = f.z * c - f.x * s; let far = high ? 0.63 : 0.46; const down = high ? 0.11 : 0.30; d_.set(dx, 0, dz).normalize(); p_.copy(eye).addScaledVector(d_, far); p_.y = Math.max(0.30, eye.y - down);
    if (kit.within(p_, 0.6) < 0.3) { d_.copy(f); far = 0.40; p_.copy(eye).addScaledVector(f, far); p_.y = eye.y - down; }
    // 🧱 a wall that is nearer than that: it hangs on the wall, at the same height. One that stands askew or too narrow: it stops a hand's breadth before it
    const o = I.sitAt; let best = null, near = 0.30, wall = null; for (const side of [0, -1, 1]) { a_.copy(eye).setY(p_.y); a_.x -= d_.z * side * I.K.w * 0.45; a_.z += d_.x * side * I.K.w * 0.45; const q = room.hit(a_, d_, far + I.K.d / 2 + 0.12); if (!q || !q.s || flat(q.s) || q.s.gone > 0.4) continue; if (!side) { wall = q.s; o.x = q.x; o.z = q.z; } far = Math.min(far, q.d - 0.12 - I.K.d / 2); }
    if (wall && (on !== 'air' || far < 0.36)) { face(wall, o.x, o.z, eye, o); if (free_(I, wall, o)) { seat(I, wall, o); return true; } }
    p_.copy(eye).addScaledVector(d_, Math.max(0.36, far)).setY(Math.max(0.30, eye.y - down));
    if (on !== 'air' && !high) for (const w of room.surfaces) { if (w.gone > 0.4 || w.kind !== 'table' && w.kind !== 'other' || !flat(w)) continue; a_.copy(p_).applyMatrix4(w.inv); const X = Math.max(0, w.hx - 0.02), Z = Math.max(0, w.hz - 0.02), far = Math.hypot(Math.max(0, Math.abs(a_.x) - X), Math.max(0, Math.abs(a_.z) - Z)); if (Math.abs(a_.y) < near && far < 0.18) { near = Math.abs(a_.y); best = w; } }
    if (best) { a_.copy(p_).applyMatrix4(best.inv); o.x = a_.x; o.z = a_.z; face(best, o.x, o.z, eye, o); if (free_(I, best, o)) { seat(I, best, o); return true; } }
    I.s = null; I.was = 'air'; I.tp.copy(p_); lean(d_.negate(), 0.49, I.tq); I.P.copy(I.tp); I.Q.copy(I.tq); return true;
  }
  // ---- 🖥️ where a screen can still see one ---- a new one hangs in the free view, not under the docks that lie over the lower part of the picture. Asked once when a bead is pressed, never in a frame
  const lids = Array.from({ length: 6 }, () => [0, 0, 0, 0]); let lidN = 0;
  function cover() { const r = document.documentElement, was = r.className, el = kit.canvas.getBoundingClientRect(); r.classList.remove('snapped', 'sheeted'); lidN = 0; for (const q of ['#dock', '#chest', '#deck', '#band', '.gs-bar', '#pics']) { const e = document.querySelector(q), b = e && e.getBoundingClientRect(); if (!b || b.width < 4 || b.height < 4) continue; const o = lids[lidN++]; o[0] = b.left - el.left; o[1] = b.top - el.top; o[2] = b.right - el.left; o[3] = b.bottom - el.top; } r.className = was; }
  /** Would a screen that stands where it always stands see all of it, with nothing of the page in front? */
  function inView(I, s, o, eye, turn, fov) {
    const [w, d] = half(I, s), W = kit.canvas.clientWidth, H = kit.canvas.clientHeight, f = H / 2 / Math.tan(fov * Math.PI / 360); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 4; i++) { const u = i & 1 ? w : -w, v = i & 2 ? d : -d; a_.set(o.x + u * o.ux - v * o.uz, 0, o.z + u * o.uz + v * o.ux).applyMatrix4(s.m).sub(eye).applyQuaternion(turn); if (a_.z > -0.2) return false; const x = W / 2 - a_.x / a_.z * f, y = H / 2 + a_.y / a_.z * f; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x0 < 6 || y0 < 6 || x1 > W - 6 || y1 > H - 6) return false; for (let i = 0; i < lidN; i++) { const l = lids[i]; if (x0 < l[2] + 4 && x1 > l[0] - 4 && y0 < l[3] + 4 && y1 > l[1] - 4) return false; } return true;
  }
  function onScreen_(I) {
    const home = kit.mods.snap && kit.mods.snap.home, cam = kit.camera, eye = home ? home.p : cam.position; if (home) b_.copy(home.look); else cam.getWorldDirection(b_); const h = room.hit(eye, b_, 9); if (!h || !h.s || h.s.kind === 'ceiling' || h.s.gone > 0.4) return false; const s = h.s, x = h.x, z = h.z, o = I.sitAt; q_.copy(home ? home.q : cam.quaternion).invert(); cover(); face(s, x, z, eye, o); const ux = o.ux, uz = o.uz, w = I.K.w * wide(I, s) * 0.3, d = I.K.d * wide(I, s) * 0.55; let best = 1e9, bx = 0, bz = 0;
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { o.x = x + ux * i * w - uz * j * d; o.z = z + uz * i * w + ux * j * d; o.ux = ux; o.uz = uz; tuck(I, s, o); const far = Math.hypot(o.x - x, (o.z - z) * 1.4); if (far >= best || !inView(I, s, o, eye, q_, home ? home.fov : cam.fov) || crowd(I, s, o)) continue; best = far; bx = o.x; bz = o.z; }
    if (best > 1e8) return false; o.x = bx; o.z = bz; o.ux = ux; o.uz = uz; seat(I, s, o); return true;
  }
  /** On the plane somebody looks at; without one, on the best there is. */
  function ahead(I, kind = '') {
    if (!kind && !kit.presenting() && !kit.wall && onScreen_(I)) return true;
    const o = I.sitAt, eye = kit.me.eye; let c = null; if (!kind) { const q = kit.chosen(); if (q && q.s && q.s.kind !== 'ceiling' && q.s.gone < 0.5) { c = q.s; o.x = q.x; o.z = q.z; } }
    if (!c) { let near = 1e9; for (const s of room.surfaces) { if (s.gone > 0.4 || s.kind === 'ceiling' || kind && s.kind !== kind || s.area < 0.12) continue; a_.copy(eye).addScaledVector(kit.me.fwd, 0.7).applyMatrix4(s.inv); const x = clamp(a_.x, -s.hx, s.hx), z = clamp(a_.z, -s.hz, s.hz), d = Math.hypot(a_.x - x, a_.y, a_.z - z) + (s.kind === 'floor' ? 0.8 : 0); if (d < near) { near = d; c = s; o.x = x; o.z = z; } } } if (!c) return false;
    if (!flat(c) && I.K) o.z = clamp(o.z, -Math.max(0, c.hz - 0.3), Math.max(0, c.hz - 0.3)); face(c, o.x, o.z, eye, o); if (!free_(I, c, o) && !kind) { for (const s of room.surfaces) if (s !== c && s.gone < 0.4 && s.kind !== 'ceiling' && s.kind !== 'floor' && s.area > 0.2) { a_.copy(eye).applyMatrix4(s.inv); o.x = a_.x; o.z = a_.z; face(s, o.x, o.z, eye, o); if (free_(I, s, o)) { c = s; break; } } } seat(I, c, o); return true;
  }

  /** Where it is in this frame. A plane moves, turns and is measured anew; what lies on it comes along. */
  function pose(I, dt) {
    const s = I.s; if (s && alive(s)) {
      if (I.rev_ !== s.rev && !I.held) { I.rev_ = s.rev; a_.copy(I.P).applyMatrix4(s.inv); I.sitAt.x = a_.x; I.sitAt.z = a_.z; I.sitAt.ux = I.ux; I.sitAt.uz = I.uz; tuck(I, s, I.sitAt); I.x = I.sitAt.x; I.z = I.sitAt.z; }
      I.lost = 0; I.slip += ((s.slip || 0) - I.slip) * (I.snap ? 1 : 1 - Math.exp(-dt / 0.4)); const e = s.m; y_.setFromMatrixColumn(e, 1).normalize(); x_.setFromMatrixColumn(e, 0).normalize(); z_.setFromMatrixColumn(e, 2).normalize(); x_.multiplyScalar(I.ux).addScaledVector(z_, I.uz).normalize(); z_.crossVectors(x_, y_); I.tq.setFromRotationMatrix(m_.makeBasis(x_, y_, z_)); I.tp.set(I.x, I.slip + 0.005, I.z).applyMatrix4(e);
    } else if (s) I.lost += dt;
    else if (I.far_ && !I.held && !I.snap) {      // 👁️ what somebody else hung up floats aside before it stands in these eyes. Only here: for the others it hangs where it was
      const eye = kit.me.eye; a_.copy(eye).applyMatrix4(I.inv); a_.set(clamp(a_.x, -I.K.w / 2, I.K.w / 2), 0, clamp(a_.z, -I.K.d / 2, I.K.d / 2)).applyMatrix4(I.m).sub(I.P).add(I.tp).sub(eye); const l = a_.length(); if (l < 0.35) { if (l < 0.01) a_.copy(kit.me.fwd); else a_.multiplyScalar(1 / l); I.tp.addScaledVector(a_, 0.36 - l); }
    }
    const full = SIZES[s && s.kind === 'floor' ? 2 : I.size], k = I.snap ? 1 : 1 - Math.exp(-dt / (I.held ? 0.06 : I.far_ ? 0.15 : 0.07)); I.scale += (full - I.scale) * (I.snap ? 1 : 1 - Math.exp(-dt / 0.10)); I.P.lerp(I.tp, k); I.Q.slerp(I.tq, k); I.snap = false; I.hw = I.K.w / 2 * I.scale; I.hd = I.K.d / 2 * I.scale;
    I.m.compose(I.P, I.Q, s_.setScalar(I.scale)); I.inv.copy(I.m).invert(); I.at.copy(I.P); I.n.setFromMatrixColumn(I.m, 1).normalize();
    I.k = clamp(I.k + dt * (I.bye || I.home > 0 ? -3.2 : 2)); const g = I.part.group, z = 0.72 + 0.28 * ss(0, 0.7, I.k); g.visible = I.k > 0.002; g.matrix.copy(I.m).scale(s_.set(z, z, z)); g.matrixWorldNeedsUpdate = true;
  }

  // ---- 💋 contacts ----
  const contacts = Array.from({ length: CONTACTS }, (_, n) => ({ n, on: false, who: '', hand: -1, cell: -1, x: 0, z: 0, depth: 0, v: 0, u: 0, w: 0, age: 0, far: false, moved: -1, ends: '', I: null, tip: null, low: 0, px: 0, pz: 0, pd: 0, end: 0, told: 0 }));
  const note = (on, I, cell, v, who) => { if (log.length > 63) log.shift(); log.push([on, I.kind, cell, Math.round(v * 1000) / 1000, Math.round(now * 1000) / 1000, who]); };
  /** An own touch asks for sound. The very first one with a finger that may switch it on does; in a headset the click that opened it has already allowed that. */
  function hearing() {
    const v = voice(); if (v.on) { v.wake(); return; } if (String(kit.store.get('sound')) === '0') { once('off', 'Sound is off. Turn it on in the menu', 6); return; } const at = performance.now(); if (at < starting) return; starting = at + 1500;
    Promise.resolve(v.start()).then((ok) => { if (!ok) return; v.wake(); kit.changed(); for (const c of contacts) if (c.on && !c.far && c.age < 1 && c.I.K.row === 'keys') { c.I.part.off(c); c.ends = ''; c.I.part.on(c); } v.flush(); }, () => {});      // the note that woke it is still held: now it can be heard
  }
  const uv = (c) => { c.u = c.w = 0; if (c.I.K.uv && c.cell >= 0) c.I.K.uv(c.I, c.cell, c.x, c.z, c); };
  function strike(I, cell, x, z, v, who, hand = -1, far = false) {
    const c = contacts.find((q) => !q.on); if (!c || cell < 0 || cell >= I.cells) return null; if (!far && !I.K.mute) hearing(); c.on = true; c.I = I; c.who = who; c.hand = hand; c.cell = cell; c.x = c.px = x; c.z = c.pz = z; c.v = v; c.depth = c.pd = 0; c.age = 0; c.low = 9; c.far = far; c.moved = -1; c.ends = ''; c.tip = null; c.end = 0; c.told = now; uv(c); if (!far) I.struck[cell] = now; I.part.on(c); note(1, I, cell, v, who); if (hand >= 0) kit.buzz(hand, 0.18 + 0.4 * loud(v), 14); if (!far) send(I, 1, c); return c;
  }
  function lift(c, why = '') { if (!c || !c.on) return; const I = c.I; c.on = false; c.ends = why; I.part.off(c); note(0, I, c.cell, 0, c.who); if (!c.far) { send(I, 0, c); I.look = 0.001; } if (c.tip) c.tip.c = null; c.tip = null; }
  /** A held one goes somewhere else: over the edge of its cell, along it, deeper. -> false when it left the instrument */
  function carry(c, x, z, depth) {
    const I = c.I, cell = I.K.cellAt(I, x, z, c.cell); c.moved = -1; if (cell !== c.cell) { if (cell < 0) { lift(c); return false; }
      if (I.K.glide && c.cell !== OCT && cell !== OCT) { send(I, 0, c); c.moved = c.cell; c.cell = cell; if (!c.far) I.struck[cell] = now; note(1, I, cell, c.v, c.who); } else { const { tip, who, hand, far, v } = c; if (c.cell === OCT || cell === OCT) return true; lift(c); const q = strike(I, cell, x, z, Math.max(0.35, v * 0.8), who, hand, far); if (q) { q.tip = tip; if (tip) tip.c = q; q.low = 0; } return !!q; } }
    if (c.moved >= 0 || Math.abs(x - c.px) + Math.abs(z - c.pz) > 0.0006 || Math.abs(depth - c.pd) > 0.0008) { c.x = c.px = x; c.z = c.pz = z; c.depth = c.pd = depth; uv(c); I.part.drag(c); if (c.moved >= 0) { if (!c.far) send(I, 1, c); } else if (!c.far) slide(c); c.moved = -1; } return true;
  }

  // ---- 💎 the four jewels ---- pinch, poke, trigger or pointer: whatever reaches one may use it
  const presses = Array.from({ length: 6 }, () => ({ on: false, how: '', hand: -1, id: null, I: null, j: 0, age: 0, done: false, off: V3(), q0: new THREE.Quaternion(), h0: new THREE.Quaternion(), reach: 0.6, o: V3(), d: V3(0, 0, -1) }));
  const rimAt = (I, j, out) => { const r = I.K.rim; if (r) { out[0] = r[j][0]; out[1] = r[j][1]; } else if (Math.abs(I.K.w - I.K.d) < 0.03) { const a = (j < 2 ? -2.62 + j * 0.24 : -0.76 + (j - 2) * 0.24); out[0] = Math.cos(a) * I.K.w * 0.55; out[1] = Math.sin(a) * I.K.w * 0.55; } else { out[0] = (j - 1.5) * 0.040; out[1] = -I.K.d / 2 + 0.002; } return out; };      // on a round one they stand on the far arc
  function jewelAt(I, x, z, r) { let b = -1, near = r; for (let j = 0; j < 4; j++) { rimAt(I, j, out2); const d = Math.hypot(x - out2[0], z - out2[1]) * I.scale; if (d < near) { near = d; b = j; } } return b; }
  /** A round one that brings its own jewels outside its rim (scopes.js): is this place on it, or on one of them? The corners of its square belong to what lies behind. */
  const onIt = (I, x, z) => Math.hypot(x, z) < I.K.w / 2 + I.K.brim || jewelAt(I, x, z, 0.026) >= 0;
  const basis = (h, q) => q.setFromRotationMatrix(m_.makeBasis(x_.crossVectors(h.F, h.N).normalize(), h.F, z_.crossVectors(x_, h.F)));
  function press(I, j, how, hand, id) {
    const P = presses.find((q) => !q.on); if (!P || I.bye || j === MOVE && I.held) return null; P.on = true; P.how = how; P.hand = hand; P.id = id; P.I = I; P.j = j; P.age = 0; P.done = false; I.near[j] = 1; if (hand >= 0) kit.buzz(hand, 0.4, 20);
    if (j === SIZE) { if (!(I.s && I.s.kind === 'floor')) { I.size = (I.size + 1) % 3; if (I.s) { I.sitAt.x = I.x; I.sitAt.z = I.z; I.sitAt.ux = I.ux; I.sitAt.uz = I.uz; tuck(I, I.s, I.sitAt); I.x = I.sitAt.x; I.z = I.sitAt.z; } touched(I); } P.done = true; } else if (j === FX) { I.fx = !I.fx; for (const c of contacts) if (c.on && c.I === I) lift(c); touched(I); P.done = true; }
    else if (j === MOVE) { I.held = P; I.moving = true; for (const c of contacts) if (c.on && c.I === I) lift(c); P.q0.copy(I.Q); if (hand >= 0) basis(hands[hand], P.h0); } return P;
  }
  function release(P) { if (!P.on) return; P.on = false; const I = P.I; if (P.j === AWAY) I.away = 0; if (P.j !== MOVE || I.held !== P) return; I.held = null; I.moving = false; if (I.sit) { seat(I, I.sit, I.sitAt); if (P.hand >= 0) kit.buzz(P.hand, 0.6, 30); } else if (!I.s) I.was = 'air'; I.sit = null; if (I.s && I.s.kind === 'floor') kit.buzz(P.hand, 0.3, 20); touched(I); }
  /** Is there a plane under it that it would lie down on? */
  function lure(I) {
    let best = null, near = 0.07; I.sit = null; n_.set(0, 1, 0).applyQuaternion(I.tq); for (const s of room.surfaces) { if (s.gone > 0.4 || s.kind === 'ceiling') continue; if (y_.setFromMatrixColumn(s.m, 1).normalize().dot(n_) < 0.82) continue; a_.copy(I.tp).applyMatrix4(s.inv); const d = Math.abs(a_.y - (s.slip || 0)); if (d < near && Math.abs(a_.x) < s.hx + 0.03 && Math.abs(a_.z) < s.hz + 0.03) { near = d; best = s; } } if (!best) return;
    const o = I.sitAt; a_.copy(I.tp).applyMatrix4(best.inv); o.x = a_.x; o.z = a_.z; o.ux = 1; o.uz = 0; if (flat(best)) { x_.set(1, 0, 0).applyQuaternion(I.tq); const e = best.m.elements, u = e[0] * x_.x + e[1] * x_.y + e[2] * x_.z, w = e[8] * x_.x + e[9] * x_.y + e[10] * x_.z, l = Math.hypot(u, w) || 1; o.ux = u / l; o.uz = w / l; straight(o, 0.2); } tuck(I, best, o); I.sit = best;
  }
  function pull(P, dt) {
    const I = P.I; if (P.hand >= 0 && (P.how === 'pinch' || P.how === 'tip') && !hands[P.hand].live) return;      // the cameras lost that hand: it stands still until the hand is back
    P.age += dt; if (P.j === AWAY) { if (!P.done) { I.away = clamp(P.age / 0.6); if (P.age >= 0.6) { P.done = true; if (P.hand >= 0) kit.buzz(P.hand, 0.7, 60); away(I); } } return; } if (P.j !== MOVE) return;
    if (P.how === 'pinch') { const h = hands[P.hand]; I.s = null; r_.copy(P.h0).invert(); basis(h, q_).multiply(r_).multiply(P.q0); I.tq.copy(level(q_)); a_.copy(P.off).multiplyScalar(I.scale).applyQuaternion(I.tq); I.tp.copy(h.pp).sub(a_); keepOff(I); const had = I.sit; lure(I); if (I.sit && !had) kit.buzz(P.hand, 0.3, 16); }
    else if (P.how === 'tip') { const h = hands[P.hand]; kit.jointAt(h, 9, a_); if (I.s) { a_.applyMatrix4(I.s.inv); const o = I.sitAt; o.ux = I.ux; o.uz = I.uz; o.x = a_.x - (P.off.x * I.ux - P.off.z * I.uz) * I.scale; o.z = a_.z - (P.off.x * I.uz + P.off.z * I.ux) * I.scale; tuck(I, I.s, o); I.x = o.x; I.z = o.z; } }
    else {      // along a ray: it slides over whatever the ray meets. Nothing there: it hangs where it was, at arm's length
      const q = room.hit(P.o, P.d, P.how === 'ray' ? 4 : 12), s = q && q.s && q.s.kind !== 'ceiling' && q.s.gone < 0.5 ? q.s : null, qx = q ? q.x : 0, qz = q ? q.z : 0; if (s) { const o = I.sitAt; o.x = qx; o.z = qz; if (s === I.s) { o.ux = I.ux; o.uz = I.uz; } else face(s, qx, qz, kit.me.eye, o); const k = wide(I, s); o.x -= (P.off.x * o.ux - P.off.z * o.uz) * k; o.z -= (P.off.x * o.uz + P.off.z * o.ux) * k; tuck(I, s, o); seat(I, s, o); }
      else if (P.how === 'ray') { I.s = null; a_.copy(P.off).multiplyScalar(I.scale).applyQuaternion(I.Q); I.tp.copy(P.o).addScaledVector(P.d, P.reach).sub(a_); b_.copy(kit.me.eye).sub(I.tp); lean(b_, 0.49, I.tq); keepOff(I); }
    } I.look = 0.001;
  }
  /** Never closer to the eyes than 0.35 m */
  function keepOff(I) { a_.copy(I.tp).sub(kit.me.eye); const l = a_.length(); if (l < 0.36) I.tp.copy(kit.me.eye).addScaledVector(l > 0.01 ? a_.multiplyScalar(1 / l) : a_.copy(kit.me.fwd), 0.36); }
  function away(I) { if (I.bye) return; quietOne(I, 'gone'); I.bye = true; const n = net(); if (I.told && !I.local && !(n && n.up && !gap && n.set('ins/' + I.id, null))) goners.add(I.id); if (!I.local) room_again(); storeAt = now + 2; kit.changed(); }
  /** The hub had no place for one of ours, and now something has gone: it is asked again. */
  function room_again() { for (const I of list) if (I.full && I.local && !I.bye) { I.full = I.local = false; I.told = null; I.sent = now; } }
  function touched(I) { I.dirty = true; storeAt = now + 2; kit.changed(); }

  const wore = ['', ''];
  // ---- 🖐️ ten fingers ----
  const tips = hands.map((_, i) => Array.from({ length: 6 }, (_, f) => ({ i, f, I: null, y: 9, vy: 0, arm: false, peak: 0, low: 9, top: -9, at: -9, run: 0, hi: 0, fall: 0, c: null, P: null, x: 0, z: 0, was: 9, gone: 0 }))), after = [0, 0], unseen = [0, 0], gap_ = [0, 0], squeezed = [false, false], pads = [{ o: V3(), d: V3(0, 0, -1), ok: false, I: null, c: null, P: null, trig: 0, x: 0, z: 0, t: 0 }, { o: V3(), d: V3(0, 0, -1), ok: false, I: null, c: null, P: null, trig: 0, x: 0, z: 0, t: 0 }];
  function letGo(T) { if (T.c) lift(T.c); if (T.P) { release(T.P); T.P = null; } T.I = null; T.arm = false; T.y = 9; T.low = 9; T.top = -9; }
  /** One fingertip and the instruments. A strike is told before it lands, by as much as the sound needs; and a finger that stops short of the plane has landed, too: planes of a headset are often a finger's breadth off. */
  function finger(T, h, dt, fist) {
    if (fist) { let b = 6, low = 1e9; for (const j of [6, 7, 11, 12, 16, 17, 21, 22]) { const I = T.I; a_.set(h.j[j * 3], h.j[j * 3 + 1], h.j[j * 3 + 2]); const y = I ? b_.copy(a_).applyMatrix4(I.inv).y : a_.y; if (y < low) { low = y; b = j; } } kit.jointAt(h, b, p_); } else kit.jointAt(h, kit.TIPS[T.f], p_);
    let I = T.c ? T.c.I : T.P ? T.P.I : null; if (I) d_.copy(p_).applyMatrix4(I.inv); else { let near = 1e9; for (const q of list) { if (q.bye || q.k < 0.25 || q.held && !q.s) continue; a_.copy(p_).applyMatrix4(q.inv); const y = a_.y * q.scale; if (y > 0.26 || y < -0.06 || (q.K.mute ? !onIt(q, a_.x, a_.z) : Math.abs(a_.x) * q.scale > q.hw + 0.02 || Math.abs(a_.z) * q.scale > q.hd + 0.02)) continue; if (Math.abs(y) < near) { near = Math.abs(y); I = q; d_.copy(a_); } } }
    if (!I) { if (T.I) { T.I = null; T.arm = false; } return; } const lift_ = I.s ? 0.005 : 0, y = d_.y * I.scale + lift_ - (fist ? 0.012 : 0), x = d_.x, z = d_.z; if (T.I !== I) { T.I = I; T.arm = false; T.y = y; T.vy = 0; T.peak = 0; T.low = 9; T.top = y; T.seen = 0; T.fall = 0; }      // a hand that has just been found flies in from nowhere: its first moments say nothing
    T.seen += dt;
    const raw = clamp((T.y - y) / Math.max(dt, 0.004), -6, 6), j = (fist ? 11 : kit.TIPS[T.f]) * 3; n_.copy(I.n); const smooth = -(h.v[j] * n_.x + h.v[j + 1] * n_.y + h.v[j + 2] * n_.z), now_ = (raw + T.vy) * 0.5, v = Math.max(I.held ? 0 : smooth, now_); T.vy = raw; T.fall = Math.max(now_, (T.fall || 0) * Math.exp(-dt / 0.09)); T.y = y; T.x = x; T.z = z; T.peak = Math.max(v, T.peak * Math.exp(-dt / 0.05));
    // floating ones have no hard floor under the goo: there the finger has arrived when it is seen to touch the drop
    const air = I.s ? 0 : 0.006, on = 0.010 + air, ready_ = 0.018 + air, open = 0.022 + air;
    if (T.P) { if (y > 0.030 || Math.hypot(x - T.px, z - T.pz) * I.scale > 0.05 && T.P.j !== MOVE) { release(T.P); T.P = null; T.arm = false; T.low = y; } return; }
    if (T.c) { const c = T.c; c.low = Math.min(c.low, y); T.low = Math.min(T.low, y); T.top = y; const up = y > open && (c.low < open - 0.003 || c.age > 0.09) || h.on < 0.3 || y < -0.07; T.hi = (I.s ? y > 0.016 && y > c.low + 0.012 : y > 0.004 && y > c.low + 0.014) ? T.hi + 1 : 0; if (up || T.hi > 1) { /* a finger lifted by its own breadth has left the key, or a small lift would slide over all the keys between. In the air too: a middle finger hangs lower than the one that points, and would never come out of the plate */ if (I.s && T.f === 1 && c.age > 0.06) { I.land = c.low < I.land ? Math.max(0, c.low) : I.land + Math.min(0.003, (c.low - I.land) * 0.4); if (c.low < 0.010) I.sure++; } lift(c); T.arm = y > ready_; T.low = y; T.fall = T.peak = 0; return; }
      if (T.rise === undefined) T.rise = y; T.rise = Math.max(y, T.rise - dt * 0.05); if (y < c.low + 0.002) T.rise = y; const back = T.rise > c.low + 0.010 && T.rise > 0.004 && v > 0.22 && y < T.rise - 0.004; if (back && c.age > 0.07) { const cell = c.cell; lift(c); T.arm = true; hitIt(T, I, h, cell, x, z, v); return; } carry(c, x, z, Math.max(0, -y + (I.s ? 0 : air))); return; }
    T.low = Math.min(T.low, y); if (y > ready_ || y > T.low + 0.009) { if (!T.arm && T.seen > 0.045) { T.arm = true; T.peak = Math.max(0, v); } } if (!T.arm) return; if (y < -0.03) { T.arm = false; T.low = y; return; }
    // Where the plane is: as it was measured, or where the last landings on it ended. A finger that was really lifted needs no haste to be meant; one that only trembles over the keys does
    T.top = Math.max(y, T.top - dt * 0.012); let under = false, just = false, deep = false, most = 0; if (!fist) for (const q of tips[T.i]) if (q !== T && q.f < 5 && q.I === I) { if (q.y < y - 0.005) under = true; if (!I.s && q.y < y - 0.012) deep = true; const fresh = now - q.at < 0.08; if (fresh) just = true; most = Math.max(most, fresh ? q.run : q.top - q.y); }
    const land = I.s ? clamp(I.land + 0.004, on, 0.021) : on, near = under && T.f !== 1 ? land - 0.006 : land, lifted = T.top - y, ghost = T.f !== 1 && !fist, with_ = lifted > 0.016 && lifted > most * 0.75;      // with_: it came down as far as the one that leads. So it belongs to a chord; what only comes along with a neighbour goes half the way
    if (deep && ghost) return;      // in the air nothing stops the others from following one finger through the plate
    const lead = tips[T.i][1], led = !I.s && ghost && lead.I === I && h.ext[1] > 0.6 && !lead.c && lead.y - (T.f ? 0 : lead.vy * dt) > y + 0.007 && lead.vy > 0.04 && lead.vy > raw * 0.5;      // nor from going through it first, when the whole hand comes down and the pointing finger is still above. Fingers of one height are a chord, and a finger that moves by itself is meant. (The thumb is asked before the pointing finger, so that one's place is still from the last picture.)
    const early = v > 0.12 && (y - 0.003) / v < 0.024 && !(under && ghost), still = raw < T.fall * (I.sure < 3 ? 0.45 : 0.30) && raw > -0.16, stop = still && !under && (!just || with_) && lifted > 0.010 && (ghost ? (y < land || with_ && y < ready_ + 0.006) && T.fall > 0.22 : y < ready_ + 0.006 && T.fall > 0.22 || I.sure < 3 && lifted > 0.015 && y < ready_ && T.fall > 0.065 && raw < 0.05), hit = v > (lifted < 0.012 ? 0.16 : 0.04) && (y < near || early) || stop; if (!hit) return; if (led) { T.arm = false; T.low = y; T.fall = 0; return; } const vel = Math.max(v, stop ? T.fall : 0, T.peak * 0.92); T.fall = 0;
    if (ghost && (T.f === 0 || T.f === 4) && (vel < (!under && lifted > 0.018 ? 0.04 : 0.22) || h.ext[T.f] < 0.6)) { if (y < on - 0.004) { T.arm = false; T.low = y; } return; } if (!fist && h.ext[T.f] < 0.4) return; if (h.pinch > 0.45 && T.f < 2) return;
    const J = T.f === 1 || fist ? jewelAt(I, x, z, 0.0125 * Math.max(1, I.scale)) : -1; if (J >= 0) { T.arm = false; T.low = y; if (J === MOVE && !I.s) return; T.P = press(I, J, 'tip', T.i, null); if (T.P) { T.P.off.set(x, 0, z); T.px = x; T.pz = z; } return; }
    if (fist && I.K.row !== 'pads') return; const cell = I.K.cellAt(I, x, z, -1); T.arm = false; T.low = y; if (cell < 0) return; hitIt(T, I, h, cell, x, z, vel);
  }
  function hitIt(T, I, h, cell, x, z, v) {      // the same key again after 70 ms at the earliest; two fingers that land on one key together are one note
    T.at = now; T.run = T.top - T.y; T.top = T.y; if (now - I.struck[cell] < 0.07) { T.arm = false; return; } const c = strike(I, cell, x, z, v, 'hand', T.i); if (!c) return; c.tip = T; T.c = c; T.rise = T.y; T.arm = false; c.low = T.y;
  }
  function wands(play) {
    pads[0].ok = pads[1].ok = false; if (hands[0].kind !== 'wand' && hands[1].kind !== 'wand') return; const xr = kit.renderer.xr, s = xr.getSession && xr.getSession(), f = xr.getFrame && xr.getFrame(), space = xr.getReferenceSpace && xr.getReferenceSpace(); if (!s || !f || !space) return;
    for (const src of s.inputSources) { const i = src.handedness === 'left' ? 0 : src.handedness === 'right' ? 1 : -1; if (i < 0 || src.hand || pads[i].ok) continue; let q = null; try { q = f.getPose(src.targetRaySpace, space); } catch { /* not this frame */ } if (!q) continue; const o = q.transform.position, r = q.transform.orientation; pads[i].o.set(o.x, o.y, o.z); pads[i].d.set(0, 0, -1).applyQuaternion(q_.set(r.x, r.y, r.z, r.w)); pads[i].ok = true; }
  }
  /** Where a line meets the instruments: on the backs of the drops, so that what is clicked is what is seen. -> I, and the place in cross */
  const cross = { x: 0, z: 0, d: 0 }; function meet(o, d, most, only = null) {
    let best = null; cross.d = most; for (const I of list) { if (I.bye || I.k < 0.25 || only && I !== only) continue; a_.copy(o).applyMatrix4(I.inv); b_.copy(d).transformDirection(I.inv); if (b_.y > -0.02) { if (!only) continue; } const top = 0.009, k = (top - a_.y) / (b_.y || -1e-6), x = a_.x + b_.x * k, z = a_.z + b_.z * k, far = k * I.scale; if (k < 0 || far > cross.d) continue; if (!only && (I.K.mute ? !onIt(I, x, z) : Math.abs(x) > I.K.w / 2 + 0.010 || Math.abs(z) > I.K.d / 2 + 0.012)) continue; cross.d = far; cross.x = x; cross.z = z; best = I; } return best;
  }
  function wand(i, h, dt, play) {
    const w = pads[i], trig = h.trig || 0, was = w.trig, rise = Math.max(0, trig - was) / Math.max(dt, 0.004); w.trig = trig; if (!w.ok) { if (w.c) lift(w.c); w.c = null; if (w.P) release(w.P); w.P = null; w.I = null; return false; }
    if (w.P) { w.P.o.copy(w.o); w.P.d.copy(w.d); if (trig < 0.25) { release(w.P); w.P = null; } return true; } if (w.c && !w.c.on) w.c = null;
    const I = meet(w.o, w.d, 2, w.c ? w.c.I : null); w.I = I; if (!I) { if (w.c) lift(w.c); w.c = null; return false; } const x = cross.x, z = cross.z, J = w.c ? -1 : jewelAt(I, x, z, 0.018); if (J >= 0) I.near[J] = Math.max(I.near[J], 0.8); I.hover[i] = J >= 0 ? -1 : I.K.cellAt(I, x, z, -1);
    if (w.c) { if (trig < 0.15) { lift(w.c); w.c = null; } else { const c = w.c; if (!carry(c, x, z, 0.010 * clamp((trig - 0.3) / 0.6))) { w.c = null; w.t = now; } else if (!c.on) w.c = contacts.find((q) => q.on && q.who === 'wand' + i) || null; } return true; }
    if (J >= 0) { if (trig > 0.5 && was <= 0.5) { w.P = press(I, J, 'ray', i, null); if (w.P) { w.P.off.set(x, 0, z); w.P.o.copy(w.o); w.P.d.copy(w.d); w.P.reach = cross.d; } } return true; }
    if (trig > 0.2 && was <= 0.2 || trig > 0.3 && I.hover[i] >= 0 && was > 0.2 && now - w.t < 2 && w.t > 0) { const cell = I.hover[i]; w.t = 0; if (cell >= 0) { const c = strike(I, cell, x, z, clamp(0.25 + rise * 0.045, 0.25, 1.6), 'wand' + i, i); w.c = c; } } return true;
  }

  // ---- 🖱️ pointers and letters ----
  const fingers = new Map();
  function mayOf(id) { return fingers.get(id) || null; }
  /** H12. ox, dx: a line from the eye. -> true: it is ours, and nobody else hears of it */
  function point(phase, id, o, d, pressure = 0) {
    if (phase === 'down') {
      if (presenting || !list.length || fingers.size > 9) return false; const I = meet(o, d, 14); if (!I) return false; const x = cross.x, z = cross.z, near = kit.room.hit(o, d, 14); if (near && near.s && near.s !== I.s && near.d < cross.d - 0.04) return false;      // something of the room stands before it
      const F = { I, c: null, P: null, cell: -1, x, z, o: o.clone(), d: d.clone() }; fingers.set(id, F); const J = jewelAt(I, x, z, 0.017 * Math.max(1, 0.8 + cross.d * 0.25)); if (J >= 0) { F.P = press(I, J, 'pointer', -1, id); if (F.P) { F.P.off.set(x, 0, z); F.P.o.copy(o); F.P.d.copy(d); } return true; }
      const cell = I.K.cellAt(I, x, z, -1); if (cell >= 0 && now - I.struck[cell] > 0.05) F.c = strike(I, cell, x, z, pressure > 0.52 ? 0.7 + (pressure - 0.5) * 1.8 : 0.7, 'p' + id); voice().flush(); api.active = true; return true;
    }
    const F = mayOf(id); if (!F) return false; if (phase === 'move') {
      F.o.copy(o); F.d.copy(d); if (F.P) { F.P.o.copy(o); F.P.d.copy(d); return true; } if (F.I.bye) return true; const I = meet(o, d, 20, F.I); if (!I) return true; const x = cross.x, z = cross.z; if (F.c && F.c.on) { const c = F.c; if (!carry(c, x, z, 0)) F.c = null; else if (!c.on) F.c = contacts.find((q) => q.on && q.who === 'p' + id) || null; } else { const cell = F.I.K.cellAt(F.I, x, z, -1); F.c = cell >= 0 && F.I.K.row !== 'sliders' ? strike(F.I, cell, x, z, 0.6, 'p' + id) : null; } voice().flush(); return true; }
    if (F.c) lift(F.c); if (F.P) { if (phase === 'cancel' && F.P.j === AWAY) F.P.done = true; release(F.P); } fingers.delete(id); voice().flush(); return true;
  }
  const typed = new Map(); let choice = 0; const snapped = () => { const s = kit.mods.snap, t = s && s.on && s.target; return t && t.ref && list.includes(t.ref) && !t.ref.bye ? t.ref : null; };
  /** The middle of a cell. A kind that does not say it is asked on a grid: the place of that cell nearest to the middle of all its places */
  function spot(I, cell, out) {
    if (I.K.spot) return I.K.spot(I, cell, out); let n = 0, X = 0, Z = 0, near = 1e9; const w = I.K.w, d = I.K.d; for (let k = 0; k < 2; k++) for (let i = 0; i < 64; i++) for (let j = 0; j < 48; j++) { const x = ((i + 0.5) / 64 - 0.5) * w, z = ((j + 0.5) / 48 - 0.5) * d; if (I.K.cellAt(I, x, z, -1) !== cell) continue; if (!k) { n++; X += x; Z += z; } else { const q = (x - X / n) ** 2 + (z - Z / n) ** 2; if (q < near) { near = q; out[0] = x; out[1] = z; } } } return out;
  }
  function key(e, down) {
    const code = e.code; if (!down) { const c = typed.get(code); if (!c) return false; typed.delete(code); if (c.on !== undefined) { if (c.on && c.code === code) lift(c); voice().flush(); } return true; }
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || code === 'KeyX' || code === 'Escape') return false; const I = snapped(); if (!I) return false; const K = I.K; let cell = -1;
    if (K.id === 'nest' && /^(Enter|NumpadEnter|Space)$/.test(code) && !(e.target && /^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(e.target.tagName))) cell = 45;      // its heart: it takes the melody that was played last
    else if (K.key) cell = K.key(I, code, e.shiftKey, down); else if (K.row === 'sliders') { const n = 'Digit1 Digit2 Digit3 Digit4'.split(' ').indexOf(code), up = code === 'ArrowUp' ? 1 : code === 'ArrowDown' ? -1 : 0, side = code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0; if (n >= 0) { choice = n; if (I.part.pick) I.part.pick(n); return true; } if (!up && !side || e.shiftKey) return false; const o = I.part.get(), k = ['bright', 'echo', 'kaleido', 'shimmer'][choice]; I.part.set(up ? { [k]: clamp((+o[k] || 0) + up * 0.1) } : { x: clamp((+o.x || 0) + side * 0.1) }); if (up && I.part.pick) I.part.pick(choice); I.look = 0.001; return true; }
    else if (/^Digit[1-8]$/.test(code) && (K.row === 'steps' || K.row === 'pads')) cell = +code[5] - 1; if (cell === true) return true; if (!(cell >= 0) || cell >= I.cells) return false; if (typed.has(code)) return true; spot(I, cell, out2); const c = strike(I, cell, out2[0], out2[1], e.shiftKey ? 0.35 : 0.75, 'key'); if (c) { c.code = code; typed.set(code, c); } voice().flush(); return true;
  }

  // ---- 🌍 several devices ---- the last word counts, for everybody. Every number that comes in is looked at
  const out = [], ins = new Map(), heard = new Set(), goners = new Set(); let flushAt = 0, slideAt = 0, retry = 0, gap = false, goneAt = 0, mark = '';      // heard: whatever the hub has told since the line came back. goners: sent away while there was no line
  function send(I, on, c) { const n = net(); if (!n || !n.up || I.local || !I.told || c.who === 'far' || out.length > (on ? 47 : 95)) return; out.push([I.id, on, c.cell, r3(c.v), r3(c.x), r3(c.z), r3(n.clock())]); if (!flushAt) flushAt = now + 0.035; }
  function slide(c) { const n = net(), I = c.I; if (!n || !n.up || I.local || !I.told || now - c.told < 1 / 12 || now < slideAt || !(I.K.row === 'sliders' || I.K.row === 'steps' || I.K.row === 'keys')) return; c.told = now; slideAt = now + 1 / 30; n.ev('slide', { i: I.id, c: c.cell, v: r3(c.x), w: r3(c.z) }); }
  /** One parcel at a time, the oldest instrument first; the rest stays in line for the next. Nothing is thrown away because the line is busy, only a strike that would come too late to be heard. An end is always told. */
  function sendNotes() {
    flushAt = 0; const n = net(); if (!n) { out.length = 0; return; } const c = n.clock(); for (let i = out.length - 1; i >= 0; i--) if (out[i][1] && c - out[i][6] > 0.45) out.splice(i, 1); if (!out.length) return; if (!n.due('note', 28)) { flushAt = now + 0.012; return; }
    const id = out[0][0], l = []; for (let i = 0; i < out.length && l.length < 12;) if (out[i][0] === id) l.push(out.splice(i, 1)[0].slice(1)); else i++; n.ev('note', { i: id, n: l }); if (out.length) flushAt = now + 0.012;
  }
  /** It hangs on a plane that is not known here: not yet, or no more since the room of a headset took the place of another */
  const astray = (I) => !I.s && !I.held && I.seek !== null && I.seek !== undefined && I.was !== 'air' && !!I.told;
  const valOf = (I) => ({ v: 1, kind: I.kind, ...(astray(I) ? { sid: I.told.sid, x: I.told.x, z: I.told.z, ux: I.told.ux, uz: I.told.uz, p: I.told.p, q: I.told.q } /* only its settings are news. "no plane" would tear it off the wall for everybody */ : { sid: I.s ? I.s.id : null, x: r3(I.x), z: r3(I.z), ux: r3(I.ux), uz: r3(I.uz), p: [r3(I.tp.x), r3(I.tp.y), r3(I.tp.z)], q: [I.tq.x, I.tq.y, I.tq.z, I.tq.w].map((v) => Math.round(v * 1e4) / 1e4) }), size: I.size, fx: I.fx ? 1 : 0, set: I.part.get(), by: I.by, own: I.mineOwn ? own() : I.maker });
  /** This page is the same one after it was loaded again: a number out of thin air, that says nothing about anybody, and that Forget throws away. So what hangs on the hub is still yours. */
  const own = () => { if (!mark) { const s = kit.store.get('maker'); mark = typeof s === 'string' && /^[0-9a-f]{16}$/.test(s) ? s : name(); if (s !== mark) kit.store.set('maker', mark); } return mark; };
  const num = (v, most) => typeof v === 'number' && Math.abs(v) <= most, small = (o, long = 24) => { if (o === null || typeof o !== 'object') return false; for (const k of Object.keys(o).slice(0, 24)) { const v = o[k]; if (Array.isArray(v) ? v.length > 16 || !v.every((q) => num(q, 1e4)) : !(num(v, long > 24 ? 4294967296 : 1e9) || typeof v === 'boolean' || typeof v === 'string' && v.length < long)) return false; } return Object.keys(o).length <= 24; };
  const good = (v) => v && typeof v === 'object' && v.v === 1 && byKind.has(v.kind) && (v.sid === null || typeof v.sid === 'number' || typeof v.sid === 'string') && num(v.x, 60) && num(v.z, 60) && num(v.ux, 1.01) && num(v.uz, 1.01) && Math.abs(Math.hypot(v.ux, v.uz) - 1) < 0.05 && Array.isArray(v.p) && v.p.length === 3 && v.p.every((q) => num(q, 60)) && Array.isArray(v.q) && v.q.length === 4 && v.q.every((q) => num(q, 1.01)) && Math.hypot(...v.q) > 0.5 && (v.size === 0 || v.size === 1 || v.size === 2) && small(v.set || {}, byKind.get(v.kind).mute ? 1200 : 24);
  function news(key, val, by, rev) {
    const id = String(key).slice(4); if (!/^[a-z0-9-]{1,40}$/.test(id) || id === 'clock') return; if (val) heard.add(id); if (val && goners.has(id)) return; let I = list.find((q) => q.id === id && !q.bye); if (!val) { ins.delete(id); heard.delete(id); goners.delete(id); room_again(); if (I) { quietOne(I, 'gone'); I.told = null; I.bye = true; } return; } if (!good(val)) return; const n = net(); if (I && I.told && n && by === n.id) { I.rev = rev || 0; if (gap && JSON.stringify(val) !== JSON.stringify(I.told)) I.dirty = true; return; }
    if (I && gap && I.dirty && I.told && rev === I.rev) return;      // the hub still has what it had, and here it was changed since
    if (I && I.held) { I.fx = !!val.fx; try { I.part.set(val.set || {}); } catch { /* of another build */ } I.set = { ...I.set, ...I.part.get() }; I.told = val; I.rev = rev || 0; return; }      // while it is carried here its place is this hand's business, its settings are everybody's
    if (!I) { ins.set(id, { val, by, rev }); arrive(id); return; } apply(I, val, by, rev);
  }
  function arrive(id) {
    const w = ins.get(id); if (!w) return; const I = list.length < MOST + 6 && take(w.val.kind, 4); if (!I) { if (ready && !w.said) { w.said = true; if (kit.presenting()) once('later', 'One more hangs here. You see it when you leave the headset', 7); } return; }
    ins.delete(id); I.id = id; I.maker = typeof w.val.own === 'string' ? w.val.own.slice(0, 16) : ''; I.mineOwn = !!I.maker && I.maker === own(); I.told = w.val; I.set = { ...(I.K.start || {}) }; list.push(I); apply(I, w.val, w.by, w.rev); I.snap = true; }
  function apply(I, v, by, rev) {
    I.by = typeof v.by === 'string' || typeof v.by === 'number' ? v.by : by; I.rev = rev || 0; I.told = v; I.far_ = true; I.size = v.size; I.fx = !!v.fx; const s = v.sid !== null && net() ? net().byId(v.sid) : null; I.tp.fromArray(v.p); I.tq.fromArray(v.q).normalize(); if (s && s.kind !== 'ceiling') { I.sitAt.x = clamp(v.x, -s.hx, s.hx); I.sitAt.z = clamp(v.z, -s.hz, s.hz); I.sitAt.ux = v.ux; I.sitAt.uz = v.uz; seat(I, s, I.sitAt); } else { I.s = null; I.seek = v.sid; I.was = v.sid === null ? 'air' : 'wall'; } try { I.part.set(v.set || {}); } catch { /* of another build */ } I.set = { ...I.set, ...I.part.get() }; I.dirty = false;
  }
  const queue = Array.from({ length: 96 }, () => ({ at: -1, I: null, on: 0, cell: 0, v: 0, x: 0, z: 0, who: '' }));
  /** H23. What somebody else plays: a little late, but in their own time. */
  function hear(q, m) {
    const n = net(); if (!n || !q || typeof m.i !== 'string') return; const I = list.find((o) => o.id === m.i && !o.bye), kind = m.e; if (!I) return; if (kind === 'slide') { if (!n.few('slide' + q.id, 30) || !Number.isInteger(m.c) || m.c < 0 || m.c >= I.cells || !num(m.v, 60) || !num(m.w, 60)) return; const x = clamp(m.v, -I.K.w, I.K.w), z = clamp(m.w, -I.K.d, I.K.d); let c = theirs_(I, m.c, q.id); if (!c && I.K.row !== 'keys') { room_(q.id); c = strike(I, m.c, x, z, 0.4, 'far', -1, true); if (c) { c.by = q.id; c.end = 0.5; } } if (c) { if (c.end) c.end = c.age + 0.5; const cell = I.K.cellAt(I, x, z, c.cell); if (cell === c.cell) carry(c, x, z, 0); } return; }
    if (!Array.isArray(m.n) || m.n.length > 12) return; const all = n.few('note' + q.id, 30), c = n.clock(); let mine = 0; for (const w of queue) if (w.at >= 0 && w.who === q.id) mine++;
    // a strike that comes too late is let go. An end never is, or the note would go on for whoever sits behind a slow line: then it ends now. And one guest fills a quarter of the line and no more
    for (const o of m.n) {
      if (!Array.isArray(o) || !Number.isInteger(o[1]) || o[1] < 0 || o[1] >= I.cells || !num(o[2], 9) || !num(o[3], 60) || !num(o[4], 60) || !num(o[5], 1e12) || ![0, 1, 2].includes(o[0])) continue; let at = o[5] + 0.12; if (o[0]) { if (!all || mine >= 24 || at < c - 0.5 || at > c + 0.6) continue; } else at = clamp(at, c, c + 0.6);
      const w = mine < 24 ? queue.find((k) => k.at < 0) : null; if (!w) { if (!o[0]) { for (const k of queue) if (k.at >= 0 && k.on && k.who === q.id && k.I === I && k.cell === o[1]) { k.at = -1; mine--; } const old = theirs_(I, o[1], q.id); if (old) lift(old); } continue; }
      mine++; w.at = at; w.I = I; w.on = o[0]; w.cell = o[1]; w.v = clamp(o[2], 0, 3); w.x = clamp(o[3], -I.K.w, I.K.w); w.z = clamp(o[4], -I.K.d, I.K.d); w.who = q.id; }
  }
  const theirs_ = (I, cell, who) => contacts.find((q) => q.on && q.far && q.I === I && q.cell === cell && q.by === who);
  /** Two hands for everybody who is far away, and never so many that there is none left for the fingers that are here. */
  function room_(who) { let own = 0, all = 0, a = null, b = null; for (const q of contacts) { if (!q.on || !q.far) continue; all++; if (!b || q.age > b.age) b = q; if (q.by === who) { own++; if (!a || q.age > a.age) a = q; } } if (own >= 10) lift(a); else if (all >= 20) lift(b); }
  function due() { const n = net(); if (!n) { for (const w of queue) w.at = -1; return; } const c = n.clock(); for (;;) { let b = null; for (const w of queue) if (w.at >= 0 && w.at <= c && (!b || w.at < b.at)) b = w; if (!b) return; b.at = -1; const I = b.I; if (I.bye || !list.includes(I)) continue; const old = theirs_(I, b.cell, b.who); if (old) lift(old); if (b.on) { room_(b.who); const q = strike(I, b.cell, b.x, b.z, b.v, 'far', -1, true); if (q) { q.by = b.who; q.end = b.on === 2 ? 0.15 : 8; } } } }
  function tidy() { const n = net(); if (!goners.size || gap || !n || !n.up || now < goneAt) return; goneAt = now + 0.5; for (const id of goners) if (n.set('ins/' + id, null)) goners.delete(id); }
  function share(I) {
    const n = net(); if (!n || !n.up || I.bye) return; if (I.local || gap) return; if (I.owe && now > I.owe) { I.owe = heard.has(I.id) || !n.isHost ? 0 : now + 1; if (I.owe) { const v = I.told; if (v && n.set('ins/' + I.id, v)) I.owe = 0; } }      // after the hub was started anew: whoever left something hanging here and is not here now has a host who hangs it up again
    if (!I.told) { if (!I.mineOwn) return; I.by = n.id; } else if (!I.dirty && !(I.moving && now - I.sent > 0.25)) return; if (now - I.sent < 0.25) return; const v = valOf(I); I.sent = now; I.dirty = false; if (n.set('ins/' + I.id, v)) I.told = v; else I.dirty = true;
  }

  // ---- in and out ----
  const ENOUGH = 'That is enough of these. Hold the violet jewel to send one away'; let latest = '';
  /** Is it where one can play it at once? */
  function handy(I) { a_.copy(I.at).sub(kit.me.eye); const l = a_.length(); if (l > (kit.presenting() ? 0.95 : 3)) return false; a_.y = 0; const w = a_.length(); return w < 0.15 || a_.dot(kit.me.fwd) / w > 0.72; }
  /** 📿 A bead. Nothing of the kind is out: here it comes. One is out: it comes before you, on a screen the camera goes to it; and when it already lies there, the bead folds it up again. What somebody else hung up is only looked at. */
  function call(kind) {
    latest = kind; let I = null; for (const q of list) if (q.kind === kind && !q.bye && yours(q)) I = q; if (!I) return add(kind); const snap = kit.mods.snap, there = snap && snap.on && snap.target && snap.target.ref === I;
    if (kit.presenting() ? handy(I) : there || !snap && handy(I)) { away(I); return null; }
    if (!kit.presenting() && snap && !I.held && snap.to(I)) return I; if (I.held) return I; if (kit.presenting() || !ahead(I)) chest(I); I.lost = 0; I.snap = true; I.k = 0; touched(I); if (kit.presenting()) once('back' + kind, 'Here it is again. Press the bead once more and it folds up', 6); return I;
  }
  function add(kind, opt = {}) {
    const K = byKind.get(kind); if (!K) return null; if (K.mute ? list.filter((I) => !I.bye && I.K.mute).length > 3 : list.filter((I) => !I.bye && !I.K.mute).length >= MOST) { kit.say('Six are out. Send one away first: hold its violet jewel', 7); return null; } if (many(kind) >= (K.sets || 2)) { kit.say(ENOUGH, 6); return null; } const I = take(kind); if (!I) { kit.say(ENOUGH, 6); return null; }
    if (!K.mute) latest = kind; I.id = name(); I.mineOwn = true; I.far_ = false; I.by = net() ? net().id : null; I.size = opt.size !== undefined ? clamp(opt.size | 0, 0, 2) : kit.presenting() ? 0 : 1; I.base = I.size; if (opt.fx !== undefined) I.fx = !!opt.fx; I.set = { ...(K.start || {}) }; if (opt.set) try { I.part.set(opt.set); } catch { /* from an older build */ } else if (K.start) I.part.set(K.start); I.set = { ...I.set, ...I.part.get() }; list.push(I); api.active = true;
    if (opt.s) { const o = I.sitAt; o.x = opt.x || 0; o.z = opt.z || 0; face(opt.s, o.x, o.z, kit.me.eye, o); if (!opt.free || !free_(I, opt.s, o)) tuck(I, opt.s, o); seat(I, opt.s, o); } else if (kit.presenting()) { if (!opt.on || opt.on === 'air' || !ahead(I, opt.on)) chest(I, opt.on); } else if (!(opt.on && opt.on !== 'air' && ahead(I, opt.on)) && !ahead(I)) chest(I);
    pose(I, 0.016); I.k = 0; storeAt = now + 2; if (!opt.quiet) { if (kit.presenting()) { if (!said.play) { said.play = true; kit.say(hands.some((h) => h.kind === 'wand' && h.live) ? 'Play it. The trigger on the gold jewel moves it' : 'Play it. Pinch the gold jewel to move it', 7); } } } kit.changed(); return I;
  }
  const quietOne = (I, why = 'hush') => { for (const c of contacts) if (c.on && c.I === I) lift(c, why); I.part.quiet(); };
  function hush() { silent = true; for (const c of contacts) if (c.on) lift(c, 'hush'); for (const w of queue) w.at = -1; for (const I of pool) if (I.used) I.part.quiet(); typed.clear(); for (const l of tips) for (const T of l) T.arm = false; silent = false; }
  function keep_() { kept = []; for (const I of list) if (I.mineOwn && !I.bye && !I.K.mute && kept.length < MOST) kept.push({ kind: I.kind, size: I.size, fx: I.fx ? 1 : 0, set: I.part.get(), on: !I.s ? 'air' : I.s.kind === 'wall' || I.s.kind === 'floor' ? I.s.kind : flat(I.s) ? 'table' : 'wall' }); const s = JSON.stringify(kept); if (s.length < 4096 && s !== saved) { saved = s; kit.store.set('instruments', kept.length ? kept : null); } }
  let back = false;
  /** They come back when Music is pressed, not before: the page asks for it then. On a hub they are still hanging there, and a second set beside them would grow by one with every reload. -> how many */
  function restore() { if (back || kit.preview || kit.wall) return 0; back = true; if (list.some((I) => I.mineOwn) || net() && (list.length || ins.size)) return 0; const l = kit.store.get('instruments'); if (!Array.isArray(l)) return 0; let n = 0; for (const o of l.slice(0, MOST)) if (o && byKind.has(o.kind) && small(o.set || {}) && add(o.kind, { size: o.size, fx: o.fx, set: o.set || {}, on: ['table', 'wall', 'floor', 'air'].includes(o.on) ? o.on : '', quiet: true })) n++; if (n) kit.say('Your instruments are back', 5); return n; }

  // ---- drawing what is the host's ---- the jewels of all of them in one go, and under them the shadows in another
  const G = 12 * 4, dome = () => { const p = [], n = [], ix = [], A = 16, R = [[0, 0.60, 0, 1], [0.40, 0.60, 0, 1], [0.60, 0.59, 0.12, 0.99], [0.70, 0.52, 0.62, 0.78], [0.90, 0.26, 0.80, 0.60], [1, 0.05, 1, 0.05], [0.90, -0.22, 0.8, -0.6]]; for (const r of R) for (let a = 0; a < A; a++) { const c = Math.cos(a / A * TAU), s = Math.sin(a / A * TAU); p.push(c * r[0], r[1], s * r[0]); n.push(c * r[2], r[3], s * r[2]); } for (let r = 0; r < R.length - 1; r++) for (let a = 0; a < A; a++) { const i = r * A + a, j = r * A + (a + 1) % A; ix.push(i, j, i + A, i + A, j, j + A); } return { p, n, ix }; };
  const inst = (count, base, idx, normals) => { const g = new THREE.InstancedBufferGeometry(), o = { g }; g.setAttribute('position', new THREE.Float32BufferAttribute(base, 3)); if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3)); g.setIndex(idx); for (const k of ['jP', 'jX', 'jY', 'jS']) { o[k] = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, o[k]); } g.instanceCount = 0; return o; };
  const D0 = dome(), rich = { value: 1 }, gems = inst(G, D0.p, D0.ix, D0.n), beds = inst(24, [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], [0, 2, 1, 0, 3, 2]), gemM = new THREE.Mesh(gems.g, kit.raw(GEM_V(kit), GEM_F(kit), { ...kit.over, depthWrite: true }, { uRich: rich })), bedM = new THREE.Mesh(beds.g, kit.raw(PAD_V(kit), PAD_F(kit), { ...kit.over, side: THREE.DoubleSide })); gemM.renderOrder = 1.62; bedM.renderOrder = 1.41; for (const m of [gemM, bedM]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; group.add(m); }
  const put = (o, i, k, a, b, c, d) => { const v = o[k].array; i *= 4; v[i] = a; v[i + 1] = b; v[i + 2] = c; v[i + 3] = d; };
  function draw(dt, play) {
    let g = 0, b = 0; rich.value = play.level > 1 ? 1 : 0; for (const I of list) {
      if (I.k <= 0.002 || g > G - 4 || b > 21) continue; x_.setFromMatrixColumn(I.m, 0).normalize(); const Y = I.n;
      for (let j = 0; j < 4; j++) { rimAt(I, j, out2); const pop = ss(0.35 + j * 0.08, 0.75 + j * 0.08, I.k), near = I.near[j]; I.near[j] = near * Math.exp(-dt / 0.12); p_.set(out2[0], 0.0035, out2[1]).applyMatrix4(I.m); put(gems, g, 'jP', p_.x, p_.y, p_.z, Math.max(1e-4, 0.0098 * Math.min(I.scale, 1.5) * pop)); put(gems, g, 'jX', x_.x, x_.y, x_.z, j); put(gems, g, 'jY', Y.x, Y.y, Y.z, j === FX ? (I.fx ? 1 : 0) : 1); put(gems, g, 'jS', 0, near, j === AWAY ? I.away : 0, near > 0.95 ? 0.6 : 0); g++; }
      const K = I.K, glow = I.part.glow || 0, tint = I.part.tint || 0, z = 0.72 + 0.28 * ss(0, 0.7, I.k); I.shade += ((I.s ? 1 : 0) - I.shade) * (1 - Math.exp(-dt / 0.12)); if (I.shade > 0.02) { p_.copy(I.P).addScaledVector(Y, -0.0022); put(beds, b, 'jP', p_.x, p_.y, p_.z, I.hw * z * 0.985); put(beds, b, 'jX', x_.x, x_.y, x_.z, I.hd * z * 0.97); put(beds, b, 'jY', Y.x, Y.y, Y.z, 0.055 * I.scale); put(beds, b, 'jS', I.shade * I.k, glow * 0.85 * I.k, tint, K.mute ? -1 : 0); b++; }
      if (I.sit && I.held) { const s = I.sit, o = I.sitAt, k = wide(I, s), e = s.m; y_.setFromMatrixColumn(e, 1).normalize(); a_.setFromMatrixColumn(e, 0).normalize(); z_.setFromMatrixColumn(e, 2).normalize(); a_.multiplyScalar(o.ux).addScaledVector(z_, o.uz); p_.set(o.x, (s.slip || 0) + 0.004, o.z).applyMatrix4(e); put(beds, b, 'jP', p_.x, p_.y, p_.z, K.w / 2 * k); put(beds, b, 'jX', a_.x, a_.y, a_.z, K.d / 2 * k); put(beds, b, 'jY', y_.x, y_.y, y_.z, 0.02); put(beds, b, 'jS', 1, 0, 0, 1); b++; }
    }
    gems.g.instanceCount = g; beds.g.instanceCount = b; gemM.visible = g > 0; bedM.visible = b > 0; for (const o of [gems, beds]) for (const k of ['jP', 'jX', 'jY', 'jS']) o[k].needsUpdate = true;
  }

  // ---- 🔥 one frame ----
  function step(dt, t, play) {
    now = t; api.mine[0] = api.mine[1] = false; const seen = kit.presenting(); if (seen !== canvas_) { canvas_ = seen; if (seen) veil(); } if (veiled.length || bare) unveil(); if (goners.size) tidy(); if (!list.length) { api.active = false; presenting = seen; if (ins.size && now > retry) { retry = now + 1; for (const id of ins.keys()) { arrive(id); break; } } if (storeAt && now > storeAt) { storeAt = 0; keep_(); } return; } const began = performance.now(); api.active = list.length > 0;
    if (seen !== presenting) { presenting = seen; hush(); for (const P of presses) if (P.on) release(P); fingers.clear(); for (const l of tips) for (const T of l) letGo(T); for (const I of list) if (I.mineOwn || !net()) { I.home = 4; I.s = null; I.lost = 0; } moved = now; }      // another room: each looks for the kind of plane it had
    if (room.turned && room.turned.n !== turnN) { turnN = room.turned.n; for (const I of list) if (!I.s) { I.tp.applyMatrix4(room.turned.m); I.tq.premultiply(q_.setFromRotationMatrix(room.turned.m)); I.snap = true; } }
    for (let i = list.length - 1; i >= 0; i--) { const I = list[i]; I.hover[0] = I.hover[1] = I.hover[2] = -1; I.over[0] = I.over[1] = 0;
      if (I.home > 0) { const was = I.home; I.home -= dt; if (now - moved > (seen ? 1.4 : 0.5) && Math.floor(was * 4) !== Math.floor(I.home * 4)) { const k = I.was; if (k !== 'air' && k && ahead(I, k) && kit.within(I.tp.set(I.x, 0, I.z).applyMatrix4(I.s.m), 0.8) > 0.2) I.home = 0; else { I.s = null; if (k === 'air' || I.home < 1.2) { chest(I); I.home = 0; } } if (!I.home) { I.snap = true; I.k = 0; if (I.mineOwn) touched(I); } } }
      const n = net(); if (I.seek !== undefined && I.seek !== null && !I.s && !I.held) { const s = n && n.byId(I.seek); if (s && I.told && s.kind !== 'ceiling') { I.sitAt.x = I.told.x; I.sitAt.z = I.told.z; I.sitAt.ux = I.told.ux; I.sitAt.uz = I.told.uz; seat(I, s, I.sitAt); I.seek = null; } }
      if (I.s && I.lost > 0 && !I.held && !I.dirty && n && n.up && I.told && I.told.sid !== null) { const s = n.byId(I.told.sid); if (s && s !== I.s && s.kind !== 'ceiling' && alive(s)) { const o = I.sitAt; o.x = clamp(I.told.x, -s.hx, s.hx); o.z = clamp(I.told.z, -s.hz, s.hz); o.ux = I.told.ux; o.uz = I.told.uz; seat(I, s, o); I.snap = true; } }      // the room of the host took the place of this one: the same plane under its new name
      const stray = astray(I); if (stray) I.lost += dt; if ((I.s || stray) && I.lost > 4 && (!n || !n.up || n.isHost || I.local || I.mineOwn && I.lost > 6) && (I.lost > 30 || room.surfaces.some((s) => !(s.gone > 0.4)))) { /* while a new room is still on its way there is no plane at all: it waits where it hung, or it would hang in the air for good */ const k = I.was; I.lost = 0; I.s = null; if (!ahead(I, k)) { I.s = null; I.was = 'air'; } touched(I); }
      pose(I, dt); if (I.bye && I.k <= 0.002) drop(I); }
    // hands
    wands(play); let both = 0; for (let i = 0; i < 2; i++) {
      const h = hands[i], busy = kit.hold[i] && kit.hold[i] !== 'ins' || play.toysHold && play.toysHold[i] || play.oraclesHold && play.oraclesHold[i] || kit.air && kit.air.mine && kit.air.mine[i], real = h.kind === 'skin' || h.kind === 'wand'; gap_[i] = h.live ? Math.max(0, gap_[i] - dt) : 0.15; unseen[i] = h.live ? 0 : unseen[i] + dt; let hot = false;
      const mineP = presses.find((P) => P.on && P.hand === i && P.how === 'pinch') || null;
      if (real && wore[i] !== h.kind) { const was = wore[i]; wore[i] = h.kind; if (was) { for (const T of tips[i]) letGo(T); if (pads[i].c) lift(pads[i].c); pads[i].c = pads[i].P = null; for (const P of presses) if (P.on && P.hand === i) release(P); } }      // a hand has become a controller, or the other way round: what the one held the other cannot let go of
      if (!real || busy || unseen[i] > 0.12) {
        // 🫱 whoever carries an instrument and is lost by the cameras for a moment has not let go of it
        const hold = real && !busy && unseen[i] < 0.8 ? presses.find((P) => P.on && P.hand === i && P.j === MOVE && (P.how === 'pinch' || P.how === 'tip')) || null : null; if (hold) { for (const T of tips[i]) if (T.P !== hold && (T.c || T.P || T.I)) letGo(T); if (mineP && mineP !== hold) release(mineP); both++; api.mine[i] = true; kit.hold[i] = 'ins'; kit.mute.hand[i] = Math.max(kit.mute.hand[i], 1); after[i] = 0.25; continue; }
        for (const T of tips[i]) if (T.c || T.P || T.I) letGo(T); if (mineP) release(mineP); if (pads[i].c || pads[i].P) { if (pads[i].c) lift(pads[i].c); if (pads[i].P) release(pads[i].P); pads[i].c = pads[i].P = null; } squeezed[i] = h.pinch > 0.5; after[i] = Math.max(0, after[i] - dt); continue; }
      // a hand over a plate belongs to it, and for a quarter of a second after
      for (const I of list) { if (I.bye || I.held && !I.s) continue; a_.copy(h.palm).applyMatrix4(I.inv); const y = a_.y * I.scale; if (Math.abs(a_.x) * I.scale > I.hw + 0.05 || Math.abs(a_.z) * I.scale > I.hd + (h.kind === 'wand' ? 0.05 : 0.09) || y < -0.05) continue; if (y < 0.30) I.over[i] = Math.max(0.001, y); if (y < 0.16 && (h.kind === 'wand' || h.N.dot(I.n) < 0.35)) hot = true; }      // a palm that shows itself to the face has its back to the plate: it wants the menu, or silence
      if (h.live) { // the pinch, at a jewel
        const p = h.pinch > (squeezed[i] ? 0.4 : 0.62); let J = -1, W = null; if (!mineP) { let near = 0.032; for (const I of list) { if (I.bye || I.held) continue; a_.copy(h.pp).applyMatrix4(I.inv); if (Math.abs(a_.y) * I.scale > 0.045) continue; for (let j = 0; j < 4; j++) { rimAt(I, j, out2); const d = Math.hypot(a_.x - out2[0], a_.z - out2[1], a_.y * 0.7) * I.scale; if (d < 0.06) I.near[j] = Math.max(I.near[j], 0.7 * (1 - d / 0.06)); if (d < near) { near = d; J = j; W = I; c_.copy(a_); } } } if (W) hot = true; if (p && !squeezed[i] && W && h.kind === 'skin') { const P = press(W, J, 'pinch', i, null); if (P) { P.off.copy(c_); hot = true; } } } else { hot = true; if (!p && gap_[i] <= 0) release(mineP); } squeezed[i] = p;
        const held = presses.some((P) => P.on && P.hand === i && P.how === 'pinch'), fist = h.fist > 0.6 && hands[1 - i].fist < 0.6; if (held) for (const T of tips[i]) { if (T.c || T.I) letGo(T); } else if (h.kind === 'wand') { if (wand(i, h, dt, play)) hot = true; finger(tips[i][1], h, dt, false); } else { if (h.fist > 0.6) { for (let f = 0; f < 5; f++) if (tips[i][f].I) letGo(tips[i][f]); if (fist) finger(tips[i][5], h, dt, true); else if (tips[i][5].I) letGo(tips[i][5]); } else { if (tips[i][5].I) letGo(tips[i][5]); for (let f = 0; f < 5; f++) finger(tips[i][f], h, dt, false); } }
      }
      for (const T of tips[i]) { if (T.c || T.P) hot = true; if (T.I && T.y < 0.05 && T.f === 1 && !T.c) T.I.hover[i] = T.I.K.cellAt(T.I, T.x, T.z, -1); }
      if (hot) after[i] = 0.25; else after[i] = Math.max(0, after[i] - dt); if (after[i] > 0) { both++; api.mine[i] = true; kit.hold[i] = 'ins'; kit.mute.hand[i] = Math.max(kit.mute.hand[i], 1); }
    }
    if (both > 1) { kit.mute.pair = Math.max(kit.mute.pair, 1); kit.mute.cross = Math.max(kit.mute.cross, 1); }
    if (!seen && play.pointer && !fingers.size && list.length) { const I = meet(play.pointer.o, play.pointer.d, 14); if (I) { const J = jewelAt(I, cross.x, cross.z, 0.02); if (J >= 0) I.near[J] = Math.max(I.near[J], 0.7); else I.hover[2] = I.K.cellAt(I, cross.x, cross.z, -1); } }
    for (const P of presses) if (P.on) pull(P, dt); due(); let glow = 0;
    for (const c of contacts) { if (!c.on) continue; c.age += dt; if (c.end && c.age > c.end) { lift(c); continue; } if (c.I.s && glow < 4) { const I = c.I, x = c.x * I.scale, z = c.z * I.scale; kit.giveTouch(I.s, I.x + x * I.ux - z * I.uz, I.z + x * I.uz + z * I.ux, 0, 0, 0.25, 0.7, 0.05, 0.1); glow++; } }
    for (const I of list) { I.part.step(dt, t, play); if (I.look && !I.bye) { I.look += dt; if (I.look > 0.12) { I.look = 0; const o = I.part.get(); let same = true; for (const k in o) if (Array.isArray(o[k]) || ArrayBuffer.isView(o[k]) ? String(o[k]) !== String(I.set[k]) : o[k] !== I.set[k]) same = false; if (!same || I.stale) { I.stale = false; I.set = { ...I.set, ...o }; for (const k in o) if (typeof o[k] === 'object' && o[k]) I.set[k] = Array.from(o[k]); touched(I); } } } share(I); }
    if (flushAt && now > flushAt) sendNotes(); if (storeAt && now > storeAt) { storeAt = 0; keep_(); } if (ins.size && now > retry) { retry = now + 1; for (const id of ins.keys()) { arrive(id); break; } } draw(dt, play); api.cost += (performance.now() - began - api.cost) * 0.1;
  }

  // 🫥 a graphics chip finishes a shader only when it draws with it for the first time, and that can take a second. So each part is drawn once as small as nothing: when it is made, and again behind the dark when a headset is put on, because its two pictures are another kind of canvas
  const veiled = []; let bare = null; const veil = () => { veiled.length = 0; gems.g.instanceCount = Math.max(1, gems.g.instanceCount); beds.g.instanceCount = Math.max(1, beds.g.instanceCount); for (const o of [gemM, bedM, ...pool.map((I) => I.part.group)]) if (!o.visible) veiled.push(o); };
  function unveil() { if (bare) { if (!pool.some((I) => I.part.group === bare && I.used)) bare.visible = false; bare = null; } const o = veiled.shift(); if (!o || pool.some((I) => I.part.group === o && I.used)) return; bare = o; o.matrix.makeScale(0, 0, 0); if (o === gemM || o === bedM) o.matrix.identity(); o.matrixWorldNeedsUpdate = true; o.visible = true; }
  /** Everything is built and compiled before anybody presses a bead. */
  async function warm() {
    if (ready) return; const rest = (ms = 20) => new Promise((r) => setTimeout(r, ms)); for (const K of kinds) { try { build(K); } catch (e) { console.warn('[instruments]', K.id, e); byKind.delete(K.id); } await rest(); } const K = byKind.get('keys'); if (K) { build(K); await rest(); }
    try { await Promise.race([kit.renderer.compileAsync(group, kit.camera, kit.scene), rest(4000)]); } catch (e) { console.warn('[instruments]', e.message); } veil(); while (veiled.length) { unveil(); await rest(34); } unveil(); ready = true;
    // and in the quiet after that a second one of each, so that in a headset nobody has to do without what a friend hangs up beside it
    for (const k of [...byKind.values()]) { await rest(400); if (pool.filter((I) => I.kind === k.id).length > 1) continue; try { const g = build(k).part.group; if (!veiled.includes(g)) veiled.push(g); } catch (e) { console.warn('[instruments]', k.id, e); } }
  }
  const css = (h) => { if (typeof h === 'string') return h; const c = kit.pal(h, [0, 0, 0]); return '#' + c.slice(0, 3).map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join(''); }, bead = (K) => ({ t: 'bead', id: K.id, word: K.word, hue: css(K.hue), svg: K.svg, lit: () => many(K.id) > 0, press: () => call(K.id) }), words = { id: 'music', rev: 1, page: null };
  function menu() {
    if (words.page) return words.page; const rows = kinds.map(bead); rows.push({ t: 'bead', id: 'more', word: 'One more', hue: '#FF7A52', svg: 'M12 5v14M5 12h14', lit: () => false, off: () => !byKind.has(latest) || many(latest) !== 1 || !list.some((I) => I.kind === latest && yours(I)), press: () => { if (byKind.has(latest)) add(latest); } }, { t: 'go', id: 'fx', word: 'Effects', hue: '#7A3BFF', svg: 'M5 20V4M12 20V4M19 20V4M3 9h4M10 15h4M17 7h4', page: 'fx' }, { t: 'go', id: 'sound', word: 'Sound', hue: '#12D4FF', svg: 'M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.500a8 8 0 0 1 0 11', page: 'sound' }, { t: 'bead', id: 'clear', word: 'Clear', hue: '#E0004F', svg: 'M4 16.500L13 7.500l5 5-6 6H7zM9 11.500l5 5M12 18.500h8', lit: () => false, off: () => !list.some(yours), press: clear });
    const four = byKind.has('nest') && byKind.get('nest').presets || ['First Taste', 'Venus Fold', 'Still Water', 'Meltwave'], dots = ['M5 15a2 2 0 1 0 .1 0M12 7a2 2 0 1 0 .1 0M19 11a2 2 0 1 0 .1 0', 'M12 20C4 16 4 8 12 4c8 4 8 12 0 16zM12 16c-3-2-3-6 0-8 3 2 3 6 0 8z', 'M3 10c3-2 6 2 9 0s6-2 9 0M3 15c3-2 6 2 9 0s6-2 9 0', 'M4 5c5 0 4 7 8 7s3 7 8 7M4 11c4 0 3 7 7 7']; if (byKind.has('nest')) { rows.push({ t: 'gap' }); four.forEach((w, i) => rows.push({ t: 'bead', id: 'taste' + i, word: w, hue: ['#22d3ee', '#ff4fd8', '#7A3BFF', '#FF7A52'][i], svg: dots[i], lit: () => { const I = list.find((q) => q.kind === 'nest' && !q.bye); return !!I && I.set.preset === i; }, press: () => { const I = list.find((q) => q.kind === 'nest' && !q.bye) || add('nest'); if (I) { I.part.set({ preset: i, run: 1 }); I.look = 0.001; hearing(); } } })); }
    return words.page = { id: 'music', word: 'Music', hue: '#FF12A8', rows, rev: 1 };
  }
  /** Yours: made here, or made here before this page was loaded again. What somebody else hung up is theirs, its own jewel sends it away */
  const yours = (I) => { const n = net(); return !I.bye && (I.mineOwn || !n || I.local || I.by === n.id); };
  function clear(all = false) { for (const I of [...list]) if (yours(I) && (all === true || !I.K.mute)) away(I); }

  /** More kinds, from another part (scopes.js). They are carried, sized, shared and snapped like the rest, but they are no instruments: `mute` keeps them off the Music page, out of its count and away from the Sound button. */
  async function learn(more) {
    const rest = (ms = 20) => new Promise((r) => setTimeout(r, ms)), had = pool.length; for (let i = 0; i < 1000 && !ready; i++) await rest(30); for (const K of more) if (!byKind.has(K.id)) try { byKind.set(K.id, K); for (let n = 0; n < (K.sets || 2); n++) build(K); } catch (e) { console.warn('[instruments]', K.id, e); byKind.delete(K.id); } const come = pool.slice(had).map((I) => I.part.group); if (!come.length) return;
    try { await Promise.race([kit.renderer.compileAsync(group, kit.camera, kit.scene), rest(4000)]); } catch (e) { console.warn('[instruments]', e.message); } for (const g of come) if (!g.visible && !veiled.includes(g)) veiled.push(g);
  }

  const bench = { log, tap(I, cell, vel = 0.7) { spot(I, cell, out2); const c = strike(I, cell, out2[0], out2[1], vel, 'bench'); lift(c); return c; }, hold(I, cell, vel = 0.7) { spot(I, cell, out2); return strike(I, cell, out2[0], out2[1], vel, 'bench'); }, up() { for (const c of contacts) if (c.on && c.who === 'bench') lift(c); }, add: (kind, opt) => add(kind, opt), place(I, s, x = 0, z = 0) { const o = I.sitAt; if (!s) { chest(I, 'air'); I.snap = true; return I; } o.x = x; o.z = z; face(s, x, z, kit.me.eye, o); tuck(I, s, o); seat(I, s, o); I.snap = true; return I; }, spot: (I, cell) => spot(I, cell, [0, 0]).slice(), contacts, presses, pool, tips, queue, ins, host, sent: () => out.length };
  return Object.assign(api, {
    step, upload() {}, warm, learn, add, clear, restore, point, key, hear, news, hush, menu, bench, host,
    remove(I) { away(I); }, yours: (I) => yours(I),
    /** Does one lie there? Two centimetres round it count as well, so no ring is struck under a finger that missed */
    covers(s, x, z) { for (const I of list) { if (I.s !== s || I.bye) continue; const dx = x - I.x, dz = z - I.z; if (I.K.mute && jewelAt(I, (dx * I.ux + dz * I.uz) / I.scale, (-dx * I.uz + dz * I.ux) / I.scale, 0.04) >= 0) return true; if (Math.abs(dx * I.ux + dz * I.uz) < I.hw + 0.02 && Math.abs(-dx * I.uz + dz * I.ux) < I.hd + 0.02) return true; } return false; },
    targets() { const l = []; for (const I of list) { if (I.bye) continue; const o = I.target; o.c.copy(I.at); o.n.copy(I.n); o.up.setFromMatrixColumn(I.m, 2).normalize().negate(); o.hw = I.hw; o.hh = I.hd; if (I.K.edge) { const e = I.K.edge / 2; if (I.K.flank) { o.hw += e; o.c.addScaledVector(a_.setFromMatrixColumn(I.m, 0).normalize(), e); } else { o.hh += e; o.c.addScaledVector(o.up, e); } } l.push(o); } return l; },
    left(id) { for (const c of contacts) if (c.on && c.far && c.by === id) lift(c); for (const w of queue) if (w.who === id) w.at = -1; }, down() { for (const c of contacts) if (c.on && c.far) lift(c); for (const w of queue) w.at = -1; out.length = 0; gap = true; heard.clear(); },
    /** The line is there again, and everything the hub has was told a moment ago. What it no longer has was sent away meanwhile, unless the hub itself began anew: then everybody brings back what is theirs. */
    welcome(restarted) {
      const was = gap; gap = false; for (const I of [...list]) { if (!I.told || I.bye || I.local) continue; if (heard.has(I.id)) continue; if (restarted) { if (I.mineOwn) { I.told = null; I.sent = -9; } else I.owe = now + 1.5; } else if (was) { quietOne(I, 'gone'); I.told = null; I.bye = true; storeAt = now + 2; kit.changed(); } } if (was && !restarted) for (const id of [...ins.keys()]) if (!heard.has(id)) ins.delete(id); goneAt = 0; tidy();
    },
    no(key_, why) { const I = list.find((q) => 'ins/' + q.id === key_); if (!I) return; if (why === 'many' && !I.mineOwn) return; I.local = true; I.full = why === 'many'; if (why === 'key') once('old', 'The hub is older. Instruments stay on this device', 8); else if (why === 'many') once('full', 'The hub holds no more. This one is here only', 8); }, forget() { clear(true); kit.store.set('instruments', null); kit.store.set('maker', null); mark = ''; saved = '[]'; storeAt = 0; back = true; }
  });
}
