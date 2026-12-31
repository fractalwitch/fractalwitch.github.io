/** 🔭 Kaleidoscopes: four of the site's toys as things. One holds them in a fist, lifts them to an eye, turns the wrist; or they hang on a wall, lie on a table, stand in the air.
 *
 *  What is IN them is painted by optics.js (it is fetched from here): a View is one round, finished picture that is turned, tapped, shaken. This file is everything round it.
 *
 *    makeScopes(kit) -> { group, active, mine, grips, chosen, choose, hang, menu, step, point (= pointer), key, hear, left, hush, end, free, warm, panes, bench, cost }
 *
 *  TUBES  a tube has a place P and a turn Q. Its own +Z looks at whoever looks in, -Z is where the glass is. One draw for each: body, mirrors and glass are parts of one mesh.
 *         The inside is not built, it is reckoned: a ray goes in at the eyepiece, is thrown from wall to wall of six mirrors, and ends on the picture. So it has true depth, for each eye its own.
 *  VEIL   what one sees with the tube at the eye. Both eyes get the SAME round picture, as far away as a big window (1.4 m). One eye alone would be true to life, but then the brain has to choose
 *         between a bright pattern and a room, and that hurts after half a minute. It opens like an iris over a picture that stands still: nothing rushes at anybody.
 *         In a headset the picture itself is `eye` of optics.js, reckoned in the eye's own pixels; the sheet here is only the dark round it, and on a screen all of it.
 *  LID    while it fills the view nobody sees the goo, the film or the splats behind it. So they are not drawn: that is what pays for the sharpness. They go when it is wholly open and are back before it is shut.
 *  PANES  `panes` are four more kinds for the host of the instruments (instruments.js, `learn`). Carrying by jewels, sizes, tables and walls, Snap, the hub: all of it is the host's and was there already.
 *
 *  The picture never rolls with the thing it is shown on. It has a frame of its own (T.X) that is carried along without turning, and what the wrist turns is told to the View. So one turn is one turn. 🌀 */
// waited for HERE, before the page has a part at all: so a file that is slow, or does not come, is told of and asked for again like every other part. A menu without beads, for a whole visit, is what came of fetching it later
const here_ = new URL(import.meta.url), { makeOptics } = await import(new URL('optics.js' + here_.search, here_).href);
const TAU = Math.PI * 2, MM = 0.001, HOLE = 0.082, CELL = -0.112, EYEPIECE = 0.090, FAR_END = -0.134, BORE = 0.0168, SIZES = [1, 1.35, 1.8];      // SIZES: the three factors of the host, which are too close together for a picture. They are taken out again below
const KINDS = ['swirl', 'poly', 'fractal', 'deep'], PANE = 'k-';
// per body: three enamels and its light. In the order of KINDS
const COAT = [[[0.03, 0.62, 0.74], [1.0, 0.56, 0.16], [1.0, 0.16, 0.12]], [[0.30, 0.07, 0.92], [1.0, 0.05, 0.62], [0.02, 0.72, 1.0]], [[0.80, 0.02, 0.52], [0.36, 0.10, 1.0], [1.0, 0.42, 0.20]], [[0.09, 0.015, 0.24], [0.03, 0.66, 1.0], [0.55, 0.12, 1.0]]];
const WORDS = { swirl: ['Swirl', '#12D4FF'], poly: ['Polyrhythm', '#FF12A8'], fractal: ['Fractal', '#FF7A52'], deep: ['Deep', '#8A2BFF'] };      // the same as in optics.js, which may not be there yet when a pane is told of

const known = (id) => KINDS.includes(id);      // never WORDS[id]: 'constructor' is a word in there too, and somebody will send it

export function makeScopes(kit) {
  const { THREE, room, hands, clamp, mix, ss, ease } = kit, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q4 = () => new THREE.Quaternion(), UP = V3(0, 1, 0), hyp = Math.hypot, low = !!kit.light;
  const a_ = V3(), b_ = V3(), c_ = V3(), d_ = V3(), x_ = V3(), y_ = V3(), z_ = V3(), n_ = V3(), q_ = Q4(), r_ = Q4(), m_ = new THREE.Matrix4(), s_ = V3(), out2 = [0, 0];
  const group = new THREE.Group(); group.matrixAutoUpdate = false;
  let optics = null, now = 0, dT = 0.016, play = null, presenting = kit.presenting(), cost = 0, way = 'hold', last = null, serial = 1, dead = false, learnt = null, learnAt = 0, turnN = room.turned ? room.turned.n : 0;
  const mine = [false, false], grips = [false, false], told = new Set(), voice = () => kit.mods.voice, host = () => kit.mods.instruments, net = () => kit.net(), r3 = (v) => Math.round(v * 1e3) / 1e3, once = (id, words, sec) => { if (!told.has(id)) { told.add(id); kit.say(words, sec); } }; let how = null; const LOST = 'Your hand is out of sight. Move it a little, and it turns again';
  const nix = new THREE.DataTexture(new Uint8Array([20, 6, 34, 255]), 1, 1); nix.needsUpdate = true;

  // ═══════════════════════════════════════════════════════════════ 💦 light ═══ the wet light of the toys and instruments, so that a tube lies among them as one of them
  const WET = `${kit.glsl.HEAD}precision highp samplerCube;
uniform float uT,uLum,uVoid,uRich; uniform samplerCube fEnv; uniform sampler2D uPic;
${kit.glsl.PAL}
vec3 studio(vec3 r,float l){ vec3 e=textureLod(fEnv,r,l).rgb; return e*e*4.; }
const vec3 L=vec3(-.36,.80,.48);
vec3 wet(vec3 n,vec3 v,vec3 c,vec3 film,float gloss,float blur){ float nv=clamp(dot(n,v),0.,1.),f=1.-nv,f2=f*f,nl=dot(n,L); vec3 dp=c*c*vec3(.46,.16,.60)+vec3(.060,0.,.105); vec3 C=mix(dp*.5,c*.96,smoothstep(-.45,.95,nl+.25*f)); C+=mix(c,film,.4)*pow(max(dot(n,normalize(vec3(.42,-.66,.2)+v*.5)),0.),4.)*.45*uRich; C+=film*f2*.45;
  float m=max(C.r,max(C.g,C.b)); if(m>.70) C*=(.70+.34*(1.-exp(-(m-.70)*1.9)))/m; vec3 gl=studio(reflect(-v,n),blur)*mix(vec3(1.),film*1.25+.12,.35+.3*f)*(.16+.95*f2*f2*f)*gloss; float g=max(gl.r,max(gl.g,gl.b)); if(g>.8) gl*=(.8+.35*(1.-exp((.8-g)*2.)))/g; return C+gl; }
vec3 gold(vec3 n,vec3 v){ float f=1.-clamp(dot(n,v),0.,1.); vec3 e=studio(reflect(-v,n),1.6); float d=.5+.5*dot(n,L); vec3 C=vec3(1.,.47,.25)*(.10+.42*d*d)+vec3(1.,.60,.40)*min(e,vec3(1.3))*(.55+.45*f)+vec3(1.,.30,.55)*f*f*.32; float m=max(C.r,max(C.g,C.b)); return m>.95?C*(.95+.15*(1.-exp(.95-m)))/m:C; }
float h1(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 tone(vec3 C){ return C*mix(1.12,1.,uVoid)*clamp(.80+.20*uLum,.6,1.15); }
// 🔥 on a page a white heart is a white spot. Spread over the whole view it is a lamp in the face: where a whole neighbourhood burns out it is laid down to half its light, in a deeper colour of its own and a little of the tube's, and what is fine in it stands out the more. So it stays glass and does not turn to chalk
vec3 soothed(vec3 c,vec2 u,vec3 own,float k){ const vec3 W=vec3(.2126,.7152,.0722); vec3 b=textureLod(uPic,u,4.).rgb; float m=dot(b,W),s=smoothstep(.36,.78,dot(textureLod(uPic,u,5.).rgb,W))*k; vec3 low=max(mix(vec3(m),b,2.1),0.); low*=.54*m/max(dot(low,W),.05); low=mix(low,own*m*.62,.26); return mix(c,max(low+(c-b)*1.55,0.),s); }`;

  // ═══════════════════════════════════════════════════════════════ 🔭 the tube ═══
  // rows of [z, r, what] in millimetres, from inside the eyepiece round its lip and along to the far glass. what: 0 enamel, 1 gold, 2 the soft lip for the eye, 3 the turning cell, 4 the hole one looks into, 5 the glass at the far end
  const lip = [[82, 17, 2], [86, 18.2, 2], [89, 20.5, 2], [90, 22.6, 2], [89, 24.6, 2], [86, 25.6, 2], [82, 24.8, 2], [78, 23.4, 2]], ringAt = (z, w, r) => [[z, r - 1.6, 1], [z - 0.4, r, 1], [z - w * 0.25, r + 0.8, 1], [z - w * 0.5, r + 1.1, 1], [z - w * 0.75, r + 0.8, 1], [z - w + 0.4, r, 1], [z - w, r - 1.6, 1]];
  /** The outline of each body, z in mm, a round it. This is what one tells them apart by, with the fingers too. */
  const FORM = [
    (z, a) => 23.4 + 1.7 * Math.pow(Math.abs(Math.cos(2.5 * a + z * 0.055)), 0.7),      // Swirl: five ribs that wind round it like a rope
    (z, a) => { const u = (68 - z) / 156 * 4, k = Math.min(3, u | 0), f = u - k, n = [3, 4, 5, 7][k]; return 22.2 + 2.0 * Math.pow(Math.sin(Math.PI * clamp(f, 0.02, 0.98)), 0.35) + [1.5, 1.2, 1.0, 0.8][k] * Math.cos(n * a); },      // Rhythm: four drums, of three, four, five and seven sides
    (z, a) => { const u = (68 - z) / 156; return 23.2 + 1.5 * Math.cos(3 * a) * (1 - 0.6 * u) + 1.1 * Math.cos(6 * a + 2.2 * u) * ss(0.05, 0.4, u) + 0.8 * Math.cos(12 * a + 5 * u) * ss(0.35, 0.7, u) + 0.4 * Math.cos(24 * a) * ss(0.65, 0.95, u); },      // Fractal: three folds become six, twelve, twenty-four
    (z, a) => { const u = (68 - z) / 156, k = u < 0.24 ? 0 : u < 0.56 ? 1 : 2, e = [0.24, 0.56, 1][k], s = [0, 0.24, 0.56][k]; return [20.4, 22.4, 24.4][k] + 1.1 * Math.exp(-(((u - s) * 156 - 3) ** 2) / 7) + 0.7 * Math.exp(-(((e - u) * 156 - 3) ** 2) / 7) - (k ? 0 : 0.2); }];      // Deep: drawn out like a spyglass, each part out of the next
  function tubeGeometry(kind) {
    const N = low ? 40 : 64, R = low ? 26 : 44, p = [], n = [], w = [], ix = []; const form = FORM[kind];
    const strip = (rows, what) => { const g0 = p.length / 3, M = rows.length, at = (r, i) => { const [z, q] = rows[r], a = i / N * TAU, k = typeof q === 'function' ? q(z, a) : q; return [Math.cos(a) * k, Math.sin(a) * k, z]; };
      for (let r = 0; r < M; r++) for (let i = 0; i < N; i++) { const c = at(r, i), l = at(r, (i + N - 1) % N), m = at(r, (i + 1) % N), u = at(Math.max(0, r - 1), i), d = at(Math.min(M - 1, r + 1), i), ex = m[0] - l[0], ey = m[1] - l[1], ez = m[2] - l[2], fx = d[0] - u[0], fy = d[1] - u[1], fz = d[2] - u[2]; let nx = fy * ez - fz * ey, ny = fz * ex - fx * ez, nz = fx * ey - fy * ex; const s = hyp(nx, ny, nz) || 1; p.push(c[0] * MM, c[1] * MM, c[2] * MM); n.push(nx / s, ny / s, nz / s); w.push(what); if (r < M - 1) { const A = g0 + r * N + i, B = g0 + r * N + (i + 1) % N, C = A + N, D = B + N; ix.push(A, C, B, B, C, D); } } };
    const disc = (z, r, what, bulge) => { const g0 = p.length / 3, M = 5; for (let k = 0; k <= M; k++) for (let i = 0; i < N; i++) { const a = i / N * TAU, q = k / M; p.push(Math.cos(a) * r * q * MM, Math.sin(a) * r * q * MM, (z + bulge * (1 - q * q)) * MM); const t = -2 * bulge * q / r, s = hyp(1, t), o = what === 4 ? 1 : -1; n.push(-Math.cos(a) * t / s * o, -Math.sin(a) * t / s * o, o / s); w.push(what); if (k < M) { const A = g0 + k * N + i, B = g0 + k * N + (i + 1) % N; if (what === 5) ix.push(A, B, A + N, B, B + N, A + N); else ix.push(A, A + N, B, B, A + N, B + N); } } };
    strip(lip.map((q) => [q[0], q[1]]), 2); strip(ringAt(78, 9, 25.2).map((q) => [q[0], q[1]]), 1); const body = []; for (let i = 0; i <= R; i++) body.push([69 - i / R * 158, form]); strip(body, 0); strip(ringAt(-88, 8, 26.2).map((q) => [q[0], q[1]]), 1);
    strip([[-96, 24.4], [-97, 25.4], [-101, 26.2], [-110, 26.5], [-119, 26.2], [-123, 25.4], [-124, 24.4]], 3); strip([[-123.5, 24.8], [-124, 26.4], [-126, 27.4], [-129, 27.2], [-131, 25.8], [-131.5, 24], [-130, 22.6]], 1); disc(82, 17.4, 4, 0); disc(-130.2, 23, 5, -3.6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(w, 1)); g.setIndex(ix); return g;
  }
  const TUBE_V = `${kit.glsl.HEAD} in vec3 position,normal; in float part; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform float uCell; out vec3 vP,vN,vE; flat out float vK; flat out vec3 vO;
void main(){ vec3 p=position,n=normal; vK=part; if(part>2.5&&part<3.5){ float c=cos(uCell),s=sin(uCell); p.xy=mat2(c,s,-s,c)*p.xy; n.xy=mat2(c,s,-s,c)*n.xy; }
  vP=position; vec4 W=modelMatrix*vec4(p,1.); mat3 M=mat3(modelMatrix); vec3 cam=-(transpose(mat3(viewMatrix))*viewMatrix[3].xyz); vN=M*n; vE=cam-W.xyz; vO=(cam-modelMatrix[3].xyz)*M/max(dot(M[0],M[0]),1e-9); gl_Position=projectionMatrix*viewMatrix*W; }`;
  const TUBE_F = `${WET}
in vec3 vP,vN,vE; flat in float vK; flat in vec3 vO; out vec4 o; uniform vec2 uX; uniform float uLit,uBeat; uniform int uKind; uniform vec3 uA,uB,uC;
vec3 look(vec2 q){ return texture(uPic,vec2(dot(q,uX),dot(q,vec2(-uX.y,uX.x)))*.5+.5).rgb; }
// 🌀 into the tube: six mirrors, up to thirteen bounces, so that it is still a kaleidoscope when it is held at fifty degrees to the gaze. What the straight way does not hit, the walls bring
vec3 inside(vec3 p,vec3 d){ const float A=${BORE.toFixed(4)},R=${(BORE * 1.1547).toFixed(5)}; const vec2 N0=vec2(1.,0.),N1=vec2(.5,.8660254),N2=vec2(-.5,.8660254); vec3 lost=vec3(1.),C=vec3(0.); float seam=0.; float far=${CELL.toFixed(3)};
  for(int i=0;i<14;i++){ vec3 e=vec3(dot(d.xy,N0),dot(d.xy,N1),dot(d.xy,N2)),s=vec3(dot(p.xy,N0),dot(p.xy,N1),dot(p.xy,N2)),t=(A-s*sign(e))/max(abs(e),1e-6); float w=min(t.x,min(t.y,t.z)),z=(far-p.z)/min(d.z,-1e-5);
    if(z<=w||i==13){ vec2 q=(p.xy+d.xy*z)/R; float r=length(q); if(r>1.){ q/=r; r=.95; } vec3 c=look(q*.985); float rim=smoothstep(1.02,.93,r); C=c*mix(.10,1.,rim)*lost; break; }
    p+=d*w; vec2 n=w==t.x?N0*sign(e.x):w==t.y?N1*sign(e.y):N2*sign(e.z); vec2 g=vec2(-n.y,n.x); float k=abs(dot(p.xy,g))/(A*.57735),near=1.-p.z/${HOLE.toFixed(3)}; seam+=(smoothstep(.93,.995,k)*.55+smoothstep(.985,1.,k))*dot(lost,vec3(.333))*.5; lost*=vec3(.93,.89,.95); lost*=1.-.55*smoothstep(.90,1.,k); d.xy-=2.*dot(d.xy,n)*n; }
  vec3 glow=textureLod(uPic,vec2(.5),6.).rgb; return C*1.12+(glow*.35+pal(.70+p.z*2.)*.035)*lost+pal(.10+p.z*3.)*seam*.10; }
void main(){ vec3 n=normalize(vN),v=normalize(vE); float a=atan(vP.y,vP.x),z=vP.z,f=1.-clamp(dot(n,v),0.,1.); vec3 film=pal(.08+.5*f+z*2.2+a*.0796+uT*.010),C;
  if(vK>3.5&&vK<4.5){ vec3 d=normalize(vP-vO); C=d.z<-.02?inside(vP,d):vec3(0.); float r=length(vP.xy)/.0174; C*=1.-.75*smoothstep(.80,1.,r); C+=film*pow(f,4.)*.10; o=vec4(C,1.); return; }
  if(vK>4.5){ vec3 d=normalize(vP-vO); vec2 q=vP.xy/.0232+d.xy*.24*smoothstep(1.,.5,length(vP.xy)/.0232); vec3 c=look(vec2(q.x,q.y)); float g=dot(c,vec3(.3,.5,.2)); C=c*(.80+.35*uLit)+c*c*.35*uLit; C+=studio(reflect(-v,n),.4)*(.05+.5*f*f*f)*mix(vec3(1.),film,.4); float r=length(vP.xy)/.0232; C*=1.-.5*smoothstep(.88,1.,r); o=vec4(tone(C),1.); return; }
  if(vK>2.5&&vK<3.5){ // shards of coloured glass, lit from inside by the picture itself
    vec2 g=vec2(a*3.8197,(z+.124)*150.); vec2 b=vec2(9.),id=vec2(0.); float d1=9.,d2=9.; vec2 i0=floor(g); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=i0+vec2(x,y); float cx=mod(c.x+24.,24.); vec2 h=vec2(h1(vec3(cx,c.y,1.)),h1(vec3(cx,c.y,7.))); vec2 r=c+.15+.7*h-g; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; b=r; id=vec2(cx,c.y); } else d2=min(d2,d); }
    float e=sqrt(d2)-sqrt(d1),k=h1(vec3(id,3.)),j=h1(vec3(id,5.)); vec3 X=normalize(vec3(-sin(a),cos(a),0.)); n=normalize(n+.55*(mat3(1.)*vec3(X.xy*(k-.5),(j-.5)))); vec2 at_=vec2(cos(a+k),sin(a+k))*(.35+.6*j); vec3 c=look(at_); c=mix(c,pal(k),.45+.25*(1.-uLit)); c=c*c*.55+c*.55;
    C=wet(n,v,c*.75,film,1.35,.2)+c*(.30+.55*uLit)*(1.-.6*f); C*=.35+.65*smoothstep(.02,.16,e); C+=film*smoothstep(.14,.05,e)*smoothstep(.0,.05,e)*.20; o=vec4(tone(C),1.); return; }
  if(vK>1.5){ C=wet(n,v,vec3(.10,.012,.17),film,.85,1.4)+look(vec2(cos(a),sin(a))*.8)*.22*smoothstep(.0245,.0175,length(vP.xy)); o=vec4(tone(C),1.); return; }
  if(vK>.5){ float m=abs(fract(a*15.915/6.2831853*2.)-.5); n=normalize(n+vec3(0.,0.,1.)*0.); C=gold(n,v)*(1.-.35*smoothstep(.40,.5,m)); o=vec4(tone(C),1.); return; }
  // enamel, each with a drawing of its own under the lacquer: it lies a little deeper than the skin
  float u=(.068-z)/.156,line=0.,gem=0.; vec3 c=uA,gl=vec3(0.); vec3 vt=v-n*dot(n,v); float az=a+dot(vt,normalize(vec3(-sin(a),cos(a),1e-5)))*.09, zz=z;
  if(uKind==0){ float s=5.*az+zz*110.; float w=abs(sin(s*.5)); line=smoothstep(.22,.10,w); c=mix(uA*.72,uA*1.15,smoothstep(0.,1.,w)); float q=5.*az+zz*110.+3.1416,t=abs(sin(q*.5)); vec2 p=vec2(fract(u*11.+az*.3978)-.5,(t-.0)*1.3); float dot_=length(vec2(p.x*1.05,p.y*2.2)); c=mix(c,uC,smoothstep(.34,.28,dot_)); gem=smoothstep(.34,.2,dot_); gl=uB*line; }
  else if(uKind==1){ float k=min(3.,floor(u*4.)),fz=u*4.-k; float N=k<.5?3.:k<1.5?4.:k<2.5?5.:7.; vec3 base=k<.5?uB:k<1.5?uA:k<2.5?uC:mix(uB,vec3(1.,.5,.15),.75); c=mix(base*.34,base*.85,smoothstep(.0,.6,sin(3.1416*fz)));
    float s=az*N/6.2831853,id=floor(s+.5),x=(s-id)/N*6.2831853*.0245,y=(fz-.5)*.039,r=length(vec2(x,y)),R=.0068; float beat=floor(mod(uBeat*N/4.,N)); float on=mod(id+N,N)==beat?1.-fract(uBeat*N/4.)*.8:0.; if(r<R){ float h=sqrt(1.-r*r/(R*R)); vec3 T=normalize(vec3(-sin(a),cos(a),0.)); n=normalize(n*(.35+h)+T*x/R+vec3(0.,0.,-1.)*(y/R)); c=mix(base*1.1,vec3(1.,.8,.95),.12); gem=.35+.65*on; } line=smoothstep(.0012,.0004,abs(r-R-.0006)); gl=vec3(1.,.55,.30)*line; }
  else if(uKind==2){ float y=0.,A=1.,F=3.,S=0.; for(int i=0;i<5;i++){ S+=A*cos(F*az+zz*30.*float(i)); A*=.55; F*=2.; } float q=u*9.+S*.42,b=abs(fract(q)-.5)*2.; c=mix(uA*.62,uB*.9,smoothstep(.1,.9,.5+.5*sin(q*1.047+1.)))*(.65+.5*b); line=smoothstep(.16,.05,1.-b); gl=uC*line; }
  else { float q=log2(1.02-u*.93+.02)*2.6,b=abs(fract(q)-.5)*2.; c=uA+uC*.10*b; line=smoothstep(.20,.07,1.-b); float s=fract(az*1.90986)-.5; float win=smoothstep(.30,.22,length(vec2(s,(b-.35)*.9))); c=mix(c,mix(uB,uC,fract(floor(q)*.37)),win*.9); gem=win*.8; gl=mix(uB,vec3(1.,.5,.3),.55)*line; }
  C=wet(n,v,c,film,1.25,.35+.8*gem); C=mix(C,gold(n,v),line*.92*step(.001,dot(gl,gl))); C+=c*gem*(.18+.55*uLit)*(1.-.5*f); C*=smoothstep(-.012,.02,u)*smoothstep(1.012,.98,u)*.45+.55; o=vec4(tone(C),1.); }`;

  // ═══════════════════════════════════════════════════════════════ 👁️ the veil ═══ one sheet over the view. Which way a point of it looks comes out of the projection, so it fits every eye and every screen
  const VEIL_V = `${kit.glsl.HEAD} in vec3 position; uniform mat4 projectionMatrix,viewMatrix; uniform float uFlat; out vec3 vD; flat out vec3 vC; void main(){ vec2 p=position.xy; vec3 d=vec3((p.x+projectionMatrix[2][0])/projectionMatrix[0][0],(p.y+projectionMatrix[2][1])/projectionMatrix[1][1],-1.); mat3 R=transpose(mat3(viewMatrix)); vD=R*d; vC=-(R*viewMatrix[3].xyz); gl_Position=vec4(p,uFlat>.5?-.998:0.,1.); }`;
  const VEIL_F = `${WET}
in vec3 vD; flat in vec3 vC; out vec4 o; uniform vec3 uMid,uDir,uX3,uA,uB,uC; uniform float uDist,uRad,uOpen,uK,uFrame,uIris,uFlat;
vec3 pic(vec2 q){ return texture(uPic,q*.5+.5).rgb; }
void main(){ vec3 d=normalize(vD),X=uX3,Y=cross(X,uDir); vec3 e=vC-uMid; float dn=dot(d,uDir); float A=0.; vec3 C=vec3(0.);
  if(dn<.05){ o=vec4(0.,0.,0.,.62*uK*(1.-uFrame)); return; }
  // a bowl, deeper in the middle than at its rim: with two eyes one looks INTO it
  vec3 P=e+d*((uDist-dot(e,uDir))/dn); vec2 q=vec2(dot(P,X),dot(P,Y))/uRad; float h=uDist*(1.+.30*max(0.,1.-dot(q,q))*(1.-uFrame)),s0=h/uDist; P=e+d*((h-dot(e,uDir))/dn); q=vec2(dot(P,X),dot(P,Y))/(uRad*s0); float r=length(q),px=max(fwidth(r),1e-4);
  if(uFrame>.5){ // on a screen: the tube seen from its end, a ring of jewels round the picture
    float R=r*mix(1.35,1.,uK); if(R<1.){ C=pic(q)*(1.-.55*smoothstep(.93,1.,R)); A=1.; } else { float w=(R-1.)/.135,a=atan(q.y,q.x); if(w<1.){ float b=w<.30?w/.30:w<.80?(w-.30)/.5:(w-.80)/.2; b=b*2.-1.; vec3 n=normalize(vec3(q/r*b*.95,sqrt(max(.02,1.-b*b)))),v=vec3(0.,0.,1.),film=pal(a*.318+uT*.012+.2*w); if(w>.30&&w<.80){ float N=24.,s=a*N/6.2831853,x=(fract(s)-.5)*2.,id=mod(floor(s)+N,N); vec3 c=mod(id,3.)<.5?uB:mod(id,3.)<1.5?uA:uC; n=normalize(vec3(q/r*b*.8+vec2(-q.y,q.x)/r*x*.8,.6)); C=wet(n,v,c,film,1.2,.4)+pic(q/r*.9)*.30; C*=.45+.55*smoothstep(1.,.80,abs(x)); } else C=gold(n,v); A=1.; C=tone(C); } else { A=.62*exp(-(w-1.)*2.2); } float edge=smoothstep(1.,1.-px*9.,w); if(w>1.-px*9.&&w<1.) A=mix(.62,1.,edge); }
    float gone=uK; o=vec4(C*A*step(R,1.135),A)*gone; return; }
  if(r<(uFlat>.5?.992:.9985)){ o=vec4(0.); return; }      // there the bowl stands: wholly open it hides the seam, until then they only meet
  A=mix(.97,.34,smoothstep(1.02,1.65,r)); C=pal(atan(q.y,q.x)*.159+uT*.01)*exp(-abs(r-1.07)*16.)*.05*smoothstep(1.,1.05,r);
  // the iris: from the middle outwards, straight in time. Any curve in it, or less than half a second, and some part of the view changes by more than a quarter of full brightness within a tenth of a second
  o=vec4(C,A)*clamp(uIris*1.35-min(r,1.)*.35,0.,1.); }`;

  // ═══════════════════════════════════════════════════════════════ 🌺 the pane ═══ a round window with a lip of goo, a hand's breadth deep
  const PETALS = [12, 7, 9, 16];
  function paneGeometry(n) {
    const N = low ? 96 : 168, prof = [[-0.2, 0.0, 0, 1, 0.1], [0.15, 0.55, -0.55, 0.83, 1], [0.5, 0.80, 0.02, 1, 1], [0.86, 0.50, 0.72, 0.7, 1], [1, -0.05, 1, 0.05, 1], [0.9, -0.6, 0.85, -0.5, 1]], p = [], e = [], ix = [], R = 2 + prof.length; for (let r = 0; r < R; r++) for (let i = 0; i < N; i++) { const a = i / N * TAU, rr = 1 + (n === 16 ? 0.034 : 0.062) * (Math.sqrt(Math.abs(Math.cos(n * a / 2)) + 0.02) - 0.62), q = r < 2 ? null : prof[r - 2]; p.push(Math.cos(a) * rr, r < 2 ? [0.0001, 0.6][r] : 1, Math.sin(a) * rr); e.push(...(q ? [q[0], q[1], q[4], Math.atan2(q[2], q[3])] : [0, 0, 0, 0])); if (r < R - 1) { const A = r * N + i, B = r * N + (i + 1) % N; ix.push(A, B, A + N, A + N, B, B + N); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('lip', new THREE.Float32BufferAttribute(e, 4)); g.setIndex(ix); return g;
  }
  const PANE_V = `${kit.glsl.HEAD} in vec3 position; in vec4 lip; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform float uR,uLip,uUp,uT; out vec3 vP,vN,vE,vO; out float vL; void main(){ vec2 e=normalize(position.xz); vec3 p=vec3(position.x*position.y*uR,uUp,position.z*position.y*uR); float a=atan(e.y,e.x),w=1.+.14*sin(a*5.+uT*.6)+.09*sin(a*11.-uT*.43); p+=vec3(e.x*lip.x,lip.y,e.y*lip.x)*uLip*w; vL=lip.z; vec3 n=vec3(e.x*sin(lip.w),cos(lip.w),e.y*sin(lip.w));
  vP=p; vec4 W=modelMatrix*vec4(p,1.); mat3 M=mat3(modelMatrix); vec3 cam=-(transpose(mat3(viewMatrix))*viewMatrix[3].xyz); vN=M*n; vE=cam-W.xyz; vO=(cam-modelMatrix[3].xyz)*M/max(dot(M[0],M[0]),1e-9); gl_Position=projectionMatrix*viewMatrix*W; }`;
  const PANE_F = `${WET}
in vec3 vP,vN,vE,vO; in float vL; out vec4 o; uniform float uR,uLip,uLive,uBig; uniform vec4 uTouch[4]; uniform vec3 uA,uB,uC;
vec3 pic(vec2 q){ return texture(uPic,vec2(q.x,-q.y)*.5+.5).rgb; }
void main(){ vec3 v=normalize(vE),n=normalize(vN); float f=1.-abs(dot(n,v)); vec3 C;
  if(vL<.98){ vec3 d=normalize(vO-vP); float side=sign(d.y); d.y=max(abs(d.y),.12); vec2 q=(vP.xz-d.xz/d.y*uR*.10)/uR*.985; float r=length(q),wall=0.; if(r>1.){ wall=min(1.,(r-1.)*4.); q=q/r*(2.-r); } C=soothed(pic(q),vec2(q.x,-q.y)*.5+.5,uC,uBig); C*=mix(1.,.34,wall); C*=1.-.45*smoothstep(.90,1.,r)*(1.-wall); C*=side<0.?.45:1.;
    vec2 p=vP.xz/uR; for(int i=0;i<4;i++){ vec4 h=uTouch[i]; if(h.w<.01) continue; float l=length(p-h.xy),x=(l-h.z*.5)/.035; C+=mix(uB,vec3(1.,.8,.95),.4)*exp(-x*x)*h.w*.22; }
    C+=studio(reflect(-v,n),1.8)*(.012+.35*pow(f,4.)); C=mix(C*.72,C,uLive); }
  else C=vec3(0.);
  if(vL>.02){ float a=atan(vP.z,vP.x); vec3 film=pal(.10+.5*f+a*.318+uT*.012),c=mix(mix(uA,uB,.5+.5*sin(a*3.+uT*.21)),uC,.25+.25*sin(a*5.-uT*.17)),g=wet(n,v,c,film,1.2,.3); g+=pic(normalize(vP.xz)*.93)*.32; C=mix(C,g,smoothstep(.1,.9,vL)); }
  o=vec4(tone(C),1.); }`;

  const mesh = (g, v, f, own, more = {}) => { const m = new THREE.Mesh(g, kit.raw(v, f, { ...kit.over, ...more }, own)); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; return m; }, col = (k, i) => ({ value: V3(...COAT[k][i]) }), geos = [], frames = [], frame = (k) => frames[k] || (frames[k] = paneGeometry(PETALS[k]));
  const tubeGeo = (k) => geos[k] || (geos[k] = tubeGeometry(k));
  function tubeMesh() { const own = { uPic: { value: nix }, uCell: { value: 0 }, uX: { value: new THREE.Vector2(1, 0) }, uLit: { value: 0 }, uBeat: { value: 0 }, uKind: { value: 0 }, uA: col(0, 0), uB: col(0, 1), uC: col(0, 2), uRich: { value: 1 } }, m = mesh(tubeGeo(0), TUBE_V, TUBE_F, own, { depthWrite: true }); m.renderOrder = 1.7; m.own = own; group.add(m); return m; }
  const dress = (m, k) => { m.geometry = tubeGeo(k); m.own.uKind.value = k; m.own.uA.value.set(...COAT[k][0]); m.own.uB.value.set(...COAT[k][1]); m.own.uC.value.set(...COAT[k][2]); };

  // ═══════════════════════════════════════════════════════════════ ♾️ records ═══
  // st: '' put away · 'wait' it hangs before the chest until a hand opens · 'offer' over an open palm · 'held' · 'float' where it was let go · 'home' at the belt · 'flat' on a screen
  const tube = (i) => ({ i, on: false, k: 0, id: '', kind: 0, view: null, st: '', t: 0, hand: -1, by: -1, P: V3(), Q: Q4(), tp: V3(), tq: Q4(), rq: Q4(), rp: V3(), pq: Q4(), X: V3(1, 0, 0), Z: V3(0, 0, 1), m: tubeMesh(), s: 0, eye: 0, at: 0, near: 0, rolled: 0, tick: 0, cell: 0, cellV: 0, hang: 0, hung: false, lost: 0, calm: 0, hp: V3(), hq: Q4(), hlook: V3(), born: 0, first: false, told: null, toldAt: -9, toldR: 0, allAt: -9, anew: 0, press: 0, off: [], shown: false });
  const T = [tube(0), tube(1)];
  /** What a hand does with tubes: closed round one, squeezing with the first finger, shaking it. */
  const palms = [0, 1].map(() => ({ shut: false, low: 0, peak: 0, open: 0, at: V3(), axis: V3(), q: Q4(), was: Q4(), T: null, turns: null, idle: 0, pinch: false, base: 0.05, down: 0, vel: V3(), dir: V3(), zigs: 0, zigT: 0, rest: 0, wand: false, grip: 0, since: 9, bent: 0.6, up: 0, gone: 0, lastDown: 0, had: null, hadWand: false, back: 0, nip: false, np: false }));
  const veil = { own: { uPic: { value: nix }, uMid: { value: V3() }, uDir: { value: V3(0, 0, -1) }, uX3: { value: V3(1, 0, 0) }, uDist: { value: 1.4 }, uRad: { value: 1 }, uOpen: { value: 0 }, uK: { value: 0 }, uFrame: { value: 0 }, uFlat: { value: 0 }, uIris: { value: 0 }, uA: col(0, 0), uB: col(0, 1), uC: col(0, 2), uRich: { value: 1 } }, k: 0, T: null, m: null, Z: V3(0, 0, 1) };
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); veil.m = mesh(g, VEIL_V, VEIL_F, veil.own, { depthTest: false }); veil.m.renderOrder = 100; group.add(veil.m); }      // under the menu on the palm (104), over all the rest: Stop is always in reach
  const eyes = [V3(), V3()], half = V3(0.032, 0, 0);

  // ═══════════════════════════════════════════════════════════════ 💋 sound ═══ the glass and the toy's own tones. Everything through voice.js, in the room's key, as quiet as a thing in the hand
  let baked = null; const clinkAt = { t: -9 };
  function bakes() {
    const v = voice(); if (baked === v || !v.on || !v.bake) return; baked = v;
    v.bake('k-glass', 0.32, (c, t) => { for (const [f, g, d] of [[2310, 0.30, 0.20], [3485, 0.22, 0.13], [5270, 0.12, 0.08], [1390, 0.12, 0.12]]) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = f; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.0015); a.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(a).connect(c.destination); o.start(t); o.stop(t + d + 0.02); } });
  }
  function clink(p, amt) { const v = voice(); if (!v.on || v.hushed || now - clinkAt.t < 0.05) return; clinkAt.t = now; v.hit(v.THINGS, 'k-glass', clamp(0.05 + 0.22 * amt), 0.72 + 0.9 * Math.random(), p.x, p.y, p.z); }
  /** What the toy would have sung now, in this room's scale. */
  function sing(e, o, p, own) {
    const v = voice(); if (!v.on || v.hushed || !o) return; const l = Array.isArray(o.hz) ? o.hz : Number.isFinite(o.hz) ? [o.hz] : null; if (!l) return;      // glass that falls has no tone: clink() is there for that
    const beat = e === 'beat', loud = (beat ? 0.05 + 0.07 * clamp(o.V || 0) : e === 'drop' ? 0.24 * clamp(o.s ?? 1, 0.3, 1) : 0.09) * (own ? 1 : 0.6), t0 = v.context ? v.context.currentTime : 0, gap = clamp(o.gap ?? 0.06, 0.03, 0.4), long = beat ? 0.4 : clamp(o.long ?? 1.4, 0.2, 2.2);
    for (let i = 0; i < Math.min(l.length, 6); i++) if (l[i] > 20) v.pluck(v.THINGS, v.key.near(clamp(l[i], 60, 1800)), loud * (1 - 0.1 * i), beat ? 1 : 0, 2400, long, 0.006, p.x, p.y, p.z, i && t0 ? t0 + i * gap : 0);
  }
  /** One's own hand does something with it: whoever pressed Stop and goes on playing wants to hear it again. The voice itself refuses for a moment after Stop. */
  const stirred = () => { const v = voice(); if (v.on && v.hushed) v.wake(); bakes(); };
  const listen = (view, p, own) => ['turn', 'drop', 'beat', 'change'].map((e) => view.on(e, (o) => sing(e, o, p, own)));
  const unlisten = (o) => { for (const f of o.off) if (typeof f === 'function') f(); o.off = []; };

  // ═══════════════════════════════════════════════════════════════ 🫱 in the hand ═══
  const out = (id) => T.find((q) => q.on && q.id === id) || null, any = () => T[0].on || T[1].on;
  function take(id, state = null) {
    if (!optics || !known(id)) return null; let q = T.find((o) => !o.on && o.k <= 0.01) || T.find((o) => !o.on); if (!q || !presenting && any()) { q = presenting ? T.reduce((a, b) => (a.st === 'held' && b.st !== 'held' ? b : b.st === 'held' && a.st !== 'held' ? a : a.born < b.born ? a : b)) : T[0]; }
    if (!presenting) for (const o of T) if (o !== q && o.on) lay(o); shut(q); q.id = id; q.kind = KINDS.indexOf(id); q.view = optics.open(id, (Math.random() * 1e6 | 0) + 1); if (state && q.view.set) q.view.set(state); q.off = listen(q.view, q.P, true); q.m.own.uPic.value = q.view.tex; dress(q.m, q.kind); q.on = true; q.born = ++serial; q.k = 0; q.hand = -1; q.eye = q.at = q.near = 0; q.first = true; q.lost = 0; q.hung = false; q.cell = q.cellV = q.rolled = 0;
    if (presenting) { if (optics.ready) optics.ready(id); go(q, 'wait'); before(q); q.P.copy(q.tp); q.Q.copy(q.tq); q.pq.copy(q.Q); } else { go(q, 'flat'); flat.turn = 0; } return q;
  }
  const go = (q, st) => { q.st = st; q.t = 0; if (st !== 'held') { for (const g of palms) if (g.T === q) g.T = null; q.hand = st === 'offer' ? q.hand : -1; if (q.press && q.view) { q.press = 0; q.view.press(0); } } };
  /** 🫥 The cameras lost the hand that holds it. It floats where it was; but nobody has let go, so when that hand is seen again and is still closed, it has it again. */
  const slipped = (q) => { const g = palms[q.hand]; if (g) { g.had = q; g.hadWand = g.wand; g.back = 0; } go(q, 'float'); };
  /** Puts it away: it shrinks, and its picture is closed when it is gone. */
  function lay(q) { if (!q.on) return; q.on = false; go(q, ''); for (const g of palms) if (g.turns === q) g.turns = null; }
  function shut(q) { unlisten(q); if (q.fed) unfeed(q); if (q.view) { q.view.want(0); q.view.close(); q.view = null; } q.m.own.uPic.value = nix; q.m.visible = false; if (veil.T === q) { veil.T = null; veil.k = 0; veil.m.visible = false; veil.own.uPic.value = nix; optics.eye.hide(); } q.k = 0; if (!T[0].view && !T[1].view && optics) optics.rest(); }
  // 🖼️ A picture, a GIF, a movie or a shared tab instead of the glass: chosen on the shelf (js/shelf.js). It stays on this device. The others see the kaleidoscope with its own glass, and so does whoever stands before one that hangs
  function unfeed(q) { const f = q.fed; if (!f) return; q.fed = null; if (q.view && q.view.glass) q.view.glass(null); if (f.m) { f.m.gone('scope' + q.i); f.m.let(); } else f.tex.dispose(); fill(); }
  /** k: { canvas, mover, w, h }. Into the one that is out; where none is, or only Deep, whose rings have no mirrors to fold a picture with, into a new one */
  function feed(k) {
    if (!k || !k.canvas && !k.mover) return false; const fits = (o) => o.on && o.view && o.id !== 'deep', at = () => T.find((o) => fits(o) && o.st === 'held') || T.find(fits); let q = at(); if (!q && optics && !dead) { choose('swirl'); q = at(); } const m = k.mover && !k.mover.dead ? k.mover.keep() : null; if (!q) { if (m) m.let(); return false; }
    unfeed(q); let tex = m && m.tex; if (!m) { const { THREE } = kit; tex = new THREE.Texture(k.canvas); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4; tex.premultiplyAlpha = true; tex.needsUpdate = true; kit.renderer.initTexture(tex); }
    const fresh = !!m && !m.at.size && !m.went; q.fed = { m, tex, w: m ? m.w : k.canvas.width, h: m ? m.h : k.canvas.height }; q.view.glass(q.fed); if (m) { m.place('scope' + q.i, q.P.x, q.P.y, q.P.z, 0.25); if (m.kind === 'movie') m.play(); if (fresh && m.hasSound && kit.house && kit.house.hear) kit.house.hear(m); } if (presenting && (q.st === 'home' || q.st === 'float')) { for (const g of palms) if (g.had === q) g.had = null; go(q, 'wait'); q.by = -1; }      /* at the belt nobody would see that anything happened */ kit.say(presenting ? how = 'Your picture is the glass now. Lift it to your eye and turn it' : 'Your picture is the glass now. Drag round it to turn it', 6); fill(); changed(); return true;
  }
  /** Only its own glass can hang: a picture that hangs is sent to everybody, and that is asked for elsewhere. */
  const plain = (q) => { if (q.fed) kit.say('Its own glass hangs there. Your picture stays in the tube', 6); };
  /** The frame of a tube from the way it looks: z towards the eye. */
  function aimed(z, q, up = UP) { z_.copy(z).normalize(); x_.crossVectors(up, z_); if (x_.lengthSq() < 0.01) x_.set(1, 0, 0).addScaledVector(z_, -z_.x); x_.normalize(); y_.crossVectors(z_, x_); return q.setFromRotationMatrix(m_.makeBasis(x_, y_, z_)); }
  const side = (q) => (T[0].on && T[1].on ? (q.i ? -1 : 1) : 1);
  /** 0 upright .. 1 on one's back: then the chest is not below the eyes but beside them, and "up" for a palm is towards the crown of the head. */
  const supine = () => ss(0.62, 0.86, kit.me.look.y);
  /** Before the chest, at arm's length, leaning like something on a counter: to be seen, and to be reached for. */
  function before(q) { const me = kit.me, f = me.fwd, s = side(q); q.tp.copy(me.eye).addScaledVector(f, 0.42).addScaledVector(c_.set(-f.z, 0, f.x), s * 0.15); q.tp.y = me.eye.y - 0.26 + 0.008 * Math.sin(now * 1.3 + q.i * 2); a_.copy(f).multiplyScalar(-0.75).addScaledVector(c_, -s * 0.22); a_.y = 0.62; const l = supine(); if (l > 0) { q.tp.lerp(b_.copy(me.eye).addScaledVector(me.look, 0.40).addScaledVector(f, 0.10).addScaledVector(c_, s * 0.15), l); a_.lerp(d_.copy(me.eye).sub(b_).normalize().addScaledVector(f, 0.5), l); } aimed(a_, q.tq); }
  /** At the belt: beside the hip, eyepiece up, where a hand finds it without looking. */
  function belt(q) { const me = kit.me, f = me.fwd, s = side(q); q.tp.copy(me.eye).addScaledVector(f, 0.16).addScaledVector(c_.set(-f.z, 0, f.x), s * 0.25); q.tp.y = Math.max(0.35, me.eye.y - 0.60); a_.set(-f.x * 0.25 + c_.x * s * 0.10, 1, -f.z * 0.25 + c_.z * s * 0.10); const l = supine(); if (l > 0) { q.tp.lerp(b_.copy(me.eye).addScaledVector(f, 0.42).addScaledVector(c_, s * 0.30).addScaledVector(UP, 0.12), l); a_.addScaledVector(f, -0.9 * l); } aimed(a_, q.tq, c_); }

  /** Where the hollow of the fist is, and along what a round thing lies in it: thumb to little finger, eyepiece on the side of the thumb. Held like that a hand can be raised before the eye with the elbow down. */
  function readPalm(h, i) {
    const g = palms[i]; g.wand = h.kind === 'wand'; const c = 1 - (h.ext[2] + h.ext[3] + h.ext[4]) / 3; g.axis.copy(h.A); if (g.wand) g.axis.multiplyScalar(0.978).addScaledVector(h.F, 0.208).normalize();      // the handle of a controller leans forward at its upper end. Only half of that is followed, or the elbow would have to come up too high before the eye
    g.at.copy(h.palm).addScaledVector(h.N, g.wand ? 0.026 : 0.036).addScaledVector(h.F, g.wand ? 0.0 : 0.012); z_.copy(g.axis); x_.copy(h.F).addScaledVector(z_, -h.F.dot(z_)).normalize(); y_.crossVectors(z_, x_); g.was.copy(g.q); g.q.setFromRotationMatrix(m_.makeBasis(x_, y_, z_));
    // closing and opening are told against what this hand did a moment ago: round a tube nobody's fingers close as far as round nothing
    if (g.wand) { const s = h.fist > 0.5; g.edge = s && !g.shut; g.off = !s && g.shut && g.grip > 0.3; g.grip = s ? g.grip + dT : 0; g.shut = s; } else if (g.nip) { g.edge = g.off = false; if (c > 0.55) { g.nip = false; g.peak = c; g.open = 0; } else { g.open = h.pinch < 0.3 ? g.open + dT : 0; if (g.open > 0.12) { g.off = true; g.shut = g.nip = false; g.low = c; } } } else { g.low = Math.min(c, g.low + dT * 0.25); if (!g.shut) { g.edge = c > 0.22 && c - g.low > 0.12 || c > 0.42; if (g.edge) { g.shut = true; g.peak = c; g.open = 0; } g.off = false; } else { g.edge = false; g.peak = Math.max(c, g.peak - dT * 0.02); g.open = c < Math.min(0.20, g.peak * 0.55) ? g.open + dT : 0; g.off = g.open > 0.07; if (g.off) { g.shut = false; g.low = c; } } }
    // squeezing: the trigger; or thumb and first finger that close round the tube, or the first finger that lifts and taps on it
    kit.jointAt(h, 4, a_); kit.jointAt(h, 9, b_); const d = a_.distanceTo(b_), was = g.pinch; if (g.wand) g.pinch = (h.trig || 0) > (was ? 0.3 : 0.55); else if (g.nip) { g.base = d; g.pinch = false; } else { g.base += (d - g.base) * (1 - Math.exp(-dT / (d > g.base ? 0.12 : 1.6))); g.pinch = was ? d < Math.min(0.030, g.base * 0.85) : d < 0.021 && g.base - d > 0.010; } g.down = g.pinch ? g.down + dT : 0; g.tap = g.pinch && !was; { const p = !g.wand && h.pinch > (g.np ? 0.4 : 0.6); g.nipped = p && !g.np; g.np = p; }
    if (!g.wand) { const x = h.ext[1]; if (!g.up) { if (x > g.bent + 0.10) g.up = 0.001; else g.bent += (x - g.bent) * (1 - Math.exp(-dT / 0.5)); } else { g.up += dT; if (x < g.bent + 0.05) { g.tap = g.tap || g.up < 0.6; g.up = 0; } else if (g.up > 1.2) { g.bent = x; g.up = 0; } } }      // the first finger went up and came down again, as on a flute: that is a tap on the tube
    g.since += dT; if (g.tap) { if (g.since < 0.3) g.tap = false; else g.since = 0; } return g;
  }
  /** Is this hand free for a tube? Whoever has it already, menu, instrument, toy, creature or light, keeps it. */
  const freeHand = (i) => { const h = hands[i]; return h.live && h.on > 0.6 && (h.kind === 'skin' || h.kind === 'wand') && !kit.hold[i] && !(play.toysHold && play.toysHold[i]) && !(play.oraclesHold && play.oraclesHold[i]) && !(kit.air && kit.air.mine && kit.air.mine[i]); };
  /** How far a point lies from the axis of a tube, and where along it. */
  let along_ = 0; const gap = (q, p) => { a_.copy(p).sub(q.P); along_ = a_.dot(q.Z); const l = clamp(along_, FAR_END, EYEPIECE); return a_.addScaledVector(q.Z, -l).length(); };
  function grab(q, g, i) {
    // turned so that its axis lies in the fist, the end that was nearer to the thumb stays there. It keeps its place along the axis, so it can be held near the eye or far out
    const same = q.Z.dot(g.axis) >= 0 || q.st === 'offer' || g.wand; gap(q, g.at); const slide = q.st === 'offer' || g.wand ? 0.0 : clamp(along_, -0.055, 0.045); z_.copy(g.axis).multiplyScalar(same ? 1 : -1); a_.set(1, 0, 0).applyQuaternion(q.Q); x_.copy(a_).addScaledVector(z_, -a_.dot(z_)).normalize(); y_.crossVectors(z_, x_); q_.setFromRotationMatrix(m_.makeBasis(x_, y_, z_)); q.rq.copy(g.q).invert().multiply(q_); q.rp.set(0, 0, -slide); go(q, 'held'); q.hand = i; g.T = q; g.zigs = 0; q.lost = 0; kit.buzz(i, 0.45, 26); stirred(); clink(q.P, 0.5);
    if (q.first) { q.first = false; once(g.wand ? 'wand' : 'skin', how = g.wand ? 'Lift it to your eye and turn your wrist. The trigger drops in glass' : 'Lift it to your eye and turn your wrist. Tap it with one finger, and glass drops in', 8); }
  }
  /** One turn of the wrist, seen from behind the eyepiece: + is counter-clockwise, as in the picture. */
  function twist(from, to, axis) { q_.copy(from).invert().premultiply(to); if (q_.w < 0) q_.set(-q_.x, -q_.y, -q_.z, -q_.w); return 2 * Math.atan2(q_.x * axis.x + q_.y * axis.y + q_.z * axis.z, q_.w); }
  function turned(q, d, i) { if (!q.view || Math.abs(d) < 1e-6) return; q.view.turn(d); q.rolled += d; q.tick += Math.abs(d); q.cellV += d * 0.6; if (q.tick > 0.13) { const v = Math.abs(d) / Math.max(dT, 0.004); q.tick = 0; if (i >= 0) kit.buzz(i, 0.08 + 0.10 * clamp(v / 4), 7); bakes(); clink(q.P, clamp(v / 5)); } }      // it never wakes the voice: a hand that only holds it trembles, and all the trembling added up is a turn. After Stop it takes a tap, a shake, a press or another grip
  function dropIn(q, s = 1) { const a = Math.random() * TAU, r = 0.12 + 0.30 * Math.random(); if (!q.view) return; q.anew = 2; stirred(); q.view.tap(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, s); clink(q.P, 0.7); q.cellV += 0.8; }
  function shaken(q, a) { if (!q.view) return; q.anew = 2; stirred(); q.view.shake(a); for (let k = 0; k < 3; k++) setTimeout(() => { if (q.view && !dead) { clinkAt.t = -9; clink(q.P, a); } }, k * 70); q.cellV += 4 * (Math.random() < 0.5 ? -1 : 1); if (q.hand >= 0) kit.buzz(q.hand, 0.5, 40); }
  /** To and fro three times within a moment is a shake. A swing up to the eye is one stroke, and a wave of the arm is too slow. */
  function rattle(g, h, q) { g.rest -= dT; g.zigT -= dT; if (g.zigT < 0) g.zigs = 0; const v = h.speed; if (v > 0.55) { a_.copy(h.vel).divideScalar(v); if (g.dir.dot(a_) < -0.55) { g.zigs++; g.zigT = 0.42; } if (g.dir.dot(a_) < 0.5) g.dir.copy(a_); } if (g.zigs > 2 && g.rest <= 0) { g.zigs = 0; g.rest = 0.7; shaken(q, clamp(0.4 + v * 0.35)); } }

  function handsOn(dt) {
    grips[0] = grips[1] = false;
    for (let i = 0; i < 2; i++) {
      const h = hands[i], g = palms[i]; const real = h.kind === 'skin' || h.kind === 'wand';
      if (!real || !h.live) { if (g.T && !real) slipped(g.T); if (g.T) { grips[i] = true; seize(i); } g.turns = null; g.pinch = false; g.idle = 0; g.edge = g.off = g.tap = false; g.gone = (g.gone || 0) + dt; continue; }
      const back = g.gone > 0.15; g.gone = 0; readPalm(h, i); if (back) g.was.copy(g.q);
      if (g.had) { const q = g.had; g.back += dt; const same = g.shut && g.wand === g.hadWand; if (!q.on || q.st !== 'float' || !same && g.back > 0.35) g.had = null; else if (same && g.back > 0.12 && freeHand(i)) { g.had = null; go(q, 'held'); q.hand = i; g.T = q; q.lost = 0; q.calm = 0.45; g.zigs = 0; kit.buzz(i, 0.25, 18); } }      // a tenth of a second first: a hand that comes back open is shown closed for a moment, and a grip that comes back closed is shown open
      const busy = kit.hold[i] || play.toysHold && play.toysHold[i]; if (busy && !g.T) { g.turns = null; g.idle = 0; if (kit.hold[i] === 'palm') for (const q of T) if (q.on && q.st === 'offer' && q.hand === i) go(q, 'home'); continue; }
      if (g.T) {      // it holds one
        const q = g.T; if (g.off) { go(q, 'float'); kit.buzz(i, 0.15, 12); continue; } grips[i] = true; seize(i); rattle(g, h, q); if (g.wand && kit.mods.palm && kit.mods.palm.aims && kit.mods.palm.aims(i)) g.tap = g.pinch = false;      /* that press was for the menu */ const deep = q.id === 'deep'; if (g.tap) { if (!deep) dropIn(q, g.wand ? 1 : 0.9); kit.buzz(i, 0.4, 16); }
        const p = g.pinch && (deep || g.down > 0.35) ? (g.wand ? clamp((h.trig || 0.6) * 1.1) : 1) : 0; if (p !== q.press) { if (deep && !p && g.lastDown < 0.28) dropIn(q); q.press = p; q.view.press(p); if (p) stirred(); } g.lastDown = g.down || g.lastDown; continue; }
      if (g.turns) { const q = g.turns; if (!q.on || g.off || gap(q, g.at) > 0.11) g.turns = null; else { grips[i] = true; seize(i); kit.mute.cross = Math.max(kit.mute.cross, 1); const d = twist(g.was, g.q, q.Z); if (Math.abs(d) < 0.6) { turned(q, d, i); q.cell += d; } continue; } }
      if (!freeHand(i)) { g.idle = 0; continue; }
      // it closes round one that floats, waits or hangs at the belt; or round the turning end of one that the other hand holds
      let best = null, near = 0.085; for (const q of T) { if (!q.on || q.st === 'flat' || q.st === '') continue; const held = q.st === 'held' || q.st === 'offer' && q.hand !== i, tip = !g.wand && !held && q.st !== 'offer' ? gap(q, h.pp) + 0.035 : 9, d = Math.min(tip, q.st === 'offer' && q.hand === i ? 0.01 : gap(q, g.at)); if (held && (along_ > -0.055 || d > 0.07)) continue; q.near = Math.max(q.near, ss(0.16, 0.05, d)); if (d < near) { near = d; best = q; } }
      if (best && g.nipped && !g.edge && best.st !== 'held' && best.st !== 'offer' && Math.min(gap(best, h.pp), gap(best, g.at) - 0.01) < 0.05) { grab(best, g, i); g.nip = g.shut = true; g.open = 0; g.tap = g.pinch = false; continue; }      // taken with thumb and first finger, as one picks up a small thing
      if (best && g.edge) { if (best.st === 'held' || best.st === 'offer' && best.hand !== i) { g.turns = best; grips[i] = true; seize(i); kit.buzz(i, 0.3, 18); } else grab(best, g, i); continue; }
      // 🫴 a quiet hand, held open like for a gift, where one can see it: here, take it. One that hangs at the hip asks for nothing, and one before the face opens the menu
      a_.copy(h.palm).sub(kit.me.eye); const seen = a_.y > -0.62 && a_.length() < 0.95 && a_.dot(kit.me.look) > 0.45 * a_.length(), open = seen && (g.wand || Math.max(h.N.y, -supine() * h.N.dot(kit.me.fwd)) > 0.35 && !g.shut && h.fist < 0.35 && h.pinch < 0.4 && (h.ext[2] + h.ext[3] + h.ext[4]) / 3 > 0.70); g.idle = open && h.speed < 0.7 ? g.idle + dt : 0;
      for (const q of T) { if (!q.on) continue; if (q.st === 'wait' && g.wand && q.by === 1 - i && q.t < 2 && freeHand(q.by)) continue; /* two controllers are both open hands: it comes to the one that chose it */ if (q.st === 'wait' && g.idle > (q.t < 0.6 ? 9 : 0.28) && !T.some((o) => o.on && o !== q && (o.st === 'offer' || o.st === 'held') && o.hand === i)) { q.hand = i; go(q, 'offer'); q.hand = i; if (g.wand) grab(q, g, i); else { kit.buzz(i, 0.2, 16); once('close', 'Close your hand round it', 5); } break; }
        if (q.st === 'offer' && q.hand === i && !g.wand) { if (!open && (h.speed > 1.4 || !seen)) go(q, 'home'); else kit.mute.hand[i] = Math.max(kit.mute.hand[i], 1); } }
    }
    if (palms[0].T && palms[1].T || palms[0].turns || palms[1].turns) kit.mute.pair = Math.max(kit.mute.pair, 1);
  }
  function seize(i) { mine[i] = true; kit.hold[i] = 'scope'; kit.mute.hand[i] = Math.max(kit.mute.hand[i], 1); }

  // ═══════════════════════════════════════════════════════════════ 👁️ at the eye ═══
  function eyesNow() { const c = kit.renderer.xr.getCamera && kit.renderer.xr.getCamera(), l = c && c.cameras; if (l && l.length > 1) { a_.setFromMatrixPosition(l[0].matrixWorld); b_.setFromMatrixPosition(l[1].matrixWorld).sub(a_).multiplyScalar(0.5); const d = b_.length(); if (d > 0.02 && d < 0.045) half.copy(b_); } eyes[0].copy(kit.me.eye).sub(half); eyes[1].copy(kit.me.eye).add(half); }
  /** Is it before an eye? In at 11 cm, out at 17: a trembling hand never opens and shuts it. */
  function lifted(q) {
    if (q.st !== 'held' && q.st !== 'float') return false; const was = q.eye > 0, alone = q.st === 'float', look = kit.me.look, al = -q.Z.dot(look); a_.copy(q.P).addScaledVector(q.Z, EYEPIECE); for (const e of eyes) { b_.copy(a_).sub(e); const d = b_.length(), fore = b_.dot(look), off = b_.addScaledVector(q.Z, -b_.dot(q.Z)).length(); if (d < (was ? 0.17 : 0.115) && fore > -0.03 && al > (was && !alone ? 0.64 : 0.80) && off < (was ? 0.10 : 0.055)) return true; } return false;
  }

  // ═══════════════════════════════════════════════════════════════ 🌀 one frame of the tubes ═══
  function moveTube(q, dt) {
    q.t += dt; q.k = clamp(q.k + dt * (q.on ? 2.4 : -4)); if (!q.on && q.k <= 0 && !(veil.T === q && veil.k > 0)) { /* put away while one looks in: the iris closes first */ if (q.view) shut(q); return; } if (!q.view) return; if (q.fed && q.fed.m) { const m = q.fed.m; if (m.dead || m.over && m.kind === 'cast') unfeed(q); else m.place('scope' + q.i, q.P.x, q.P.y, q.P.z, 0.25); } const me = kit.me; let tp = 0.05, tq = 0.05;
    if (q.st === 'held') {
      const h = hands[q.hand], g = palms[q.hand]; if (h.live) { if (q.lost > 0.15) q.calm = 0.45; q.lost = 0; q.tq.copy(g.q).multiply(q.rq); z_.set(0, 0, 1).applyQuaternion(q.tq); q.tp.copy(g.at).addScaledVector(z_, q.rp.z); q.hp.copy(q.tp).sub(me.eye); q.hq.copy(q.tq); q.hlook.copy(me.look); tp = mix(0.045, 0.012, ss(0.03, 0.35, h.speed)); tq = tp * 0.8; if (q.t < 0.2 && q.t >= 0) { tp = 0.05; tq = 0.06; } if ((q.calm -= dt) > 0) tp = tq = 0.14; }      // calm: the hand comes back turned by a quarter. The picture swings after it and does not jump

      else { q.lost += dt; if (q.at > 0.5) { q.tp.copy(me.eye).add(q.hp); if (q.lost > 2.5) once('unseen', LOST, 5); if (q.lost > 25 || me.look.dot(q.hlook) < 0.90) { slipped(q); q.t = 3; } } else if (q.lost > 1.2) slipped(q); }      // 🫥 so near to the face the cameras lose a hand easily, and not for a moment only: while one looks in, the tube stays before the eye. Whoever turns the head away is let out at once, and a hand that goes down is seen on its way and takes it along
    } else if (q.st === 'offer') { const h = hands[q.hand], g = palms[q.hand]; if (!h.live && (g.gone || 0) > 0.6 || q.t > 9) go(q, 'home'); else if (h.live) { q.tp.copy(g.at).addScaledVector(h.N, 0.030); aimed(g.axis, q.tq, h.F); tp = 0.09; tq = 0.12; } }
    else if (q.st === 'wait') { before(q); tp = 0.30; tq = 0.30; if (q.t > 14) { go(q, 'home'); once('hip', 'It hangs at your hip. Press it again, and it comes back', 6); } } else if (q.st === 'home') { belt(q); tp = 0.28; tq = 0.30; } else if (q.st === 'float') { q.tp.copy(q.P); q.tq.copy(q.Q); if (q.near > 0.3) q.t = Math.min(q.t, 5); if (q.t > 8 || q.P.distanceTo(me.eye) > 1.5) go(q, 'home'); } else if (q.st === 'flat') return;
    if (q.st !== 'float') { q.P.lerp(q.tp, 1 - Math.exp(-dt / tp)); q.pq.copy(q.Q); q.Q.slerp(q.tq, 1 - Math.exp(-dt / tq)); } else q.pq.copy(q.Q);
    q.Z.set(0, 0, 1).applyQuaternion(q.Q); q.X.addScaledVector(q.Z, -q.X.dot(q.Z)); if (q.X.lengthSq() < 0.02) q.X.set(1, 0, 0).applyQuaternion(q.Q); q.X.normalize();
    if (q.st === 'held' && q.t > 0.18) { const d = twist(q.pq, q.Q, q.Z); if (Math.abs(d) < 0.8) turned(q, d, q.hand); }
    q.cell += q.cellV * dt; q.cellV *= Math.exp(-dt / 0.35); q.near *= Math.exp(-dt / 0.12); q.eye = presenting && lifted(q) ? (q.eye || now) : 0;
    const m = q.m, o = m.own, s = ss(0, 1, q.k) * (q.st === 'home' ? 0.92 : 1) * (1 + 0.05 * q.near); m.matrix.compose(q.P, q.Q, s_.setScalar(Math.max(s, 1e-3))); m.matrixWorldNeedsUpdate = true; m.visible = presenting && q.k > 0.01 && !(veil.T === q && veil.k > 0.97); x_.set(1, 0, 0).applyQuaternion(q.Q); y_.set(0, 1, 0).applyQuaternion(q.Q); o.uX.value.set(q.X.dot(x_), q.X.dot(y_)); o.uCell.value = q.cell; o.uLit.value = ease(o.uLit.value, q.st === 'home' ? 0.35 : 0.75 + 0.25 * q.near, dt, 0.2); o.uBeat.value = voice().beat.heard() % 420; o.uRich.value = play.level > 1 ? 1 : 0;
    if (q.st === 'held') onto(q, dt);
  }
  /** 🖼️ Its far end laid against a wall, a table, whatever: the picture stays there. */
  function onto(q, dt) {
    a_.copy(q.P).addScaledVector(q.Z, FAR_END); let best = null, near = 0.030; for (const s of room.surfaces) { if (s.gone > 0.4) continue; b_.copy(a_).applyMatrix4(s.inv); if (Math.abs(b_.x) > s.hx || Math.abs(b_.z) > s.hz || b_.y > near || b_.y < -0.10) continue; n_.setFromMatrixColumn(s.m, 1).normalize(); if (n_.dot(q.Z) < 0.62) continue; best = s; near = b_.y; c_.copy(b_); } if (!best) { q.hang = 0; b_.copy(a_).sub(q.hungAt || a_); if (!q.hungAt || b_.length() > 0.10) q.hung = false; return; }
    if (q.hung) return; q.hang += dt; if (q.hang > 0.28 && hands[q.hand].speed < 0.35) { q.hung = true; q.hungAt = (q.hungAt || V3()).copy(a_); q.hang = 0; const A = host(); if (A) for (const I of A.list) if (!I.bye && I.kind === PANE + q.id && I.s === best && hyp(c_.x - I.x, c_.z - I.z) < I.hw) { I.part.renew(q.view.state()); kit.buzz(q.hand, 0.7, 45); clink(q.P, 1); return; }      /* its own picture hangs there: it is pressed anew. Over anything else it finds the next free place */ if (hang(q.id, best, c_.x, c_.z, q.view.state ? q.view.state() : null, 0)) { plain(q); kit.buzz(q.hand, 0.7, 45); clink(q.P, 1); } }
  }
  let lid = 0, dense = null, rim = 0;
  /** What covers the walls goes once the picture is wholly open, in a third of a second, and wells up again while the iris closes. And while it fills the view the headset spares nothing at the rim of the eye: folded lines would turn to blocks there. */
  function lids(dt) {
    const v = veil.T, full = presenting && veil.k >= 1 && !!v && v.on && !!v.eye; lid = presenting ? clamp(lid + (full ? dt / 0.35 : -dt / 0.45)) : 0; const xr = kit.renderer.xr;
    if (lid >= 1 && dense === null) { const f = xr.getFoveation ? xr.getFoveation() : undefined; if (f > 0) { dense = f; rim = f; } } if (lid >= 1 && dense !== null) { const to = Math.min(dense, optics.pace.tier > 0 ? 0 : 0.4); if (to !== rim) xr.setFoveation(rim = to); } else if (lid < 1 && dense !== null) { if (presenting) xr.setFoveation(dense); dense = null; }
  }
  function lookIn(dt) {
    let best = null; for (const q of T) if (q.on && (q.st === 'flat' || q.eye) && (!best || q.st === 'flat' || q.eye > best.eye)) best = q; const o = veil.own; if (best && veil.T !== best && veil.k < 0.02) { veil.T = best; veil.Z.copy(best.Z); o.uPic.value = best.view.tex; for (const [k, i] of [['uA', 0], ['uB', 1], ['uC', 2]]) o[k].value.set(...COAT[best.kind][i]); }
    const v = veil.T, on = v && v === best && v.on; veil.k = clamp(veil.k + (on ? dt : -dt) / (on ? 0.55 : 0.55)); if (v) v.at = veil.k; if (!v || veil.k <= 0) { veil.m.visible = false; if (optics.eye.of) optics.eye.hide(); if (v) { v.at = 0; veil.T = null; o.uPic.value = nix; } return; }
    const k = ss(0, 1, veil.k); o.uK.value = k; o.uRich.value = play.level > 1 ? 1 : 0; veil.m.visible = true;
    if (v.st === 'flat' || !presenting) { const c = kit.camera, e = c.matrixWorld.elements, H = Math.tan(c.fov * Math.PI / 360); flat.half = H * Math.min(1, c.aspect) * 0.80; flat.off = c.aspect < 0.8 ? -0.14 * H : 0; o.uFrame.value = 1; o.uFlat.value = 0; veil.m.material.depthTest = false; o.uMid.value.set(e[12] + e[4] * flat.off, e[13] + e[5] * flat.off, e[14] + e[6] * flat.off);      // on a phone a little lower, clear of the beads at the edge
      o.uDir.value.set(-e[8], -e[9], -e[10]).normalize(); o.uX3.value.set(e[0], e[1], e[2]).normalize(); o.uDist.value = 1; o.uRad.value = flat.half; return; }
    // the picture hangs where the tube looks, smoothed: at 4 cm from the eye a hand that trembles by a millimetre would shake it by more than a degree
    // and when the tube goes down the picture does not go with it: it closes where it stood. Else it would rush through the view, and all of it change within a tenth of a second
    if (on) veil.Z.lerp(v.Z, 1 - Math.exp(-dt / 0.09)).normalize(); o.uFrame.value = 0; o.uMid.value.copy(kit.me.eye); o.uDir.value.copy(veil.Z).negate(); if (on) o.uX3.value.copy(v.X).addScaledVector(veil.Z, -v.X.dot(veil.Z)).normalize(); o.uDist.value = 1.4; o.uRad.value = 1.4 * 0.86; o.uIris.value = veil.k;
    // wholly open the bowl is drawn first and hides what is behind it, and this sheet only fills what is left round it
    const solid = veil.k >= 1; o.uFlat.value = solid ? 1 : 0; veil.m.material.depthTest = solid; optics.eye.place(o.uMid.value, o.uDir.value, o.uX3.value, o.uDist.value, o.uRad.value); optics.eye.show(v.view, veil.k, solid, o.uC.value);
  }

  // ═══════════════════════════════════════════════════════════════ 🖱️ on a screen ═══
  const flat = { half: 0.5, off: 0, turn: 0, id: null, a: 0, moved: 0, t0: 0, v: 0, in_: false, x: 0, y: 0, fold: 0 }, spot = (d) => { const c = kit.camera, e = c.matrixWorld.elements, z = -(d.x * e[8] + d.y * e[9] + d.z * e[10]); flat.x = (d.x * e[0] + d.y * e[1] + d.z * e[2]) / z / flat.half; flat.y = ((d.x * e[4] + d.y * e[5] + d.z * e[6]) / z - flat.off) / flat.half; }, wrap = (a) => a - TAU * Math.round(a / TAU);
  const shown = () => (presenting ? null : T.find((q) => q.on && q.st === 'flat') || null);
  /** The same words as the instruments' point(): down, move, up, cancel, and a line from the eye. true: it is ours */
  function point(phase, id, o, d) {
    const q = shown(); if (phase === 'down') { if (!q || flat.id !== null) return !!q; spot(d); flat.id = id; flat.in_ = hyp(flat.x, flat.y) < 1.15; flat.a = Math.atan2(flat.y, flat.x); flat.moved = 0; flat.t0 = now; flat.v = 0; flat.long = false; if (flat.in_) stirred(); return true; }
    if (flat.id !== id) return !!q; if (phase === 'move') { const px = flat.x, py = flat.y; spot(d); flat.moved += hyp(flat.x - px, flat.y - py); if (q && flat.in_ && hyp(flat.x, flat.y) > 0.06) { const a = Math.atan2(flat.y, flat.x), w = wrap(a - flat.a); if (flat.moved > 0.05) { flat.a = a; flat.turn += w; } } return true; }
    flat.id = null; if (!q) return true; if (flat.long) { q.press = 0; q.view.press(0); return true; } if (phase !== 'up' || flat.moved > 0.06) return true; if (flat.in_) { const r = hyp(flat.x, flat.y), k = r > 0.96 ? 0.96 / r : 1; q.view.tap(0.5 + flat.x * k * 0.5, 0.5 + flat.y * k * 0.5, 1); clink(kit.me.eye, 0.6); } else { choose(null); } return true;
  }
  function key(e, down) {
    const q = shown(); if (!q || !down) return !!q && !down; if (e.code === 'Escape') { choose(null); return false; }      // the page hears it too: Escape is silence everywhere
    if (e.ctrlKey || e.altKey || e.metaKey || e.target && /^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(e.target.tagName || '') && !(/^Arrow(Left|Right)$/.test(e.code) && e.target.closest('#deck'))) return false; /* its own two buttons have no use for the arrows */ if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { flat.turn += e.code === 'ArrowLeft' ? 0.2618 : -0.2618; stirred(); return true; } if (e.repeat) return e.code === 'Space' || e.code === 'Enter'; if (e.code === 'Space') { shaken(q, 0.8); return true; } if (e.code === 'Enter') { dropIn(q); return true; } return false;
  }
  function flatStep(dt) { const q = shown(); if (!q) { flat.id = null; return; } if (Math.abs(flat.turn) > 1e-5) { const d = flat.turn * (1 - Math.exp(-dt / 0.035)); flat.turn -= d; q.P.copy(kit.me.eye); turned(q, d, -1); } if (flat.id !== null && flat.in_ && !flat.long && flat.moved < 0.05 && now - flat.t0 > 0.4) { flat.long = true; q.press = 1; q.view.press(1); } }

  // ═══════════════════════════════════════════════════════════════ 🖼️ panes ═══ four kinds more for the host of the instruments. Here is only what is behind their glass, and what a hand does to it
  const parts = [], WIDE = [0.34, 0.66, 0], fit = (I) => { const n = I.s ? I.s.kind === 'floor' ? Math.max(1, I.size) : I.size : I.size; if (n < 2) return I.s ? Math.min(WIDE[n] * (I.s.kind === 'floor' ? 1.5 : 1), 1.84 * Math.min(I.s.hx, I.s.hz)) : WIDE[n]; return I.s ? Math.min(2.6, 1.90 * Math.min(I.s.hx, I.s.hz), 2 * I.s.hx - 0.24) : 1.15; }, lipOf = (d) => 0.010 + 0.019 * Math.sqrt(d), beside = (d) => 0.012 * d + 1.23 * lipOf(d) + 0.014;      // the third size: as large as the wall is high
  const paneOf = (id, k) => ({
    id: PANE + id, word: WORDS[id][0], hue: WORDS[id][1], svg: '', w: WIDE[0], d: WIDE[0], glide: true, mute: true, sets: 4, start: { seed: 9, r: 0 }, cells: () => 1, cellAt: (I, x, z) => (hyp(x, z) < I.K.w / 2 * 1.01 ? 0 : -1), spot(I, c, o) { o[0] = 0; o[1] = I.K.w * 0.2; return o; },
    uv(I, c, x, z, q) { q.u = x / I.K.w * 2; q.w = z / I.K.w * 2; }, key(I, code, shift, down) { const p = I.part; if (code === 'ArrowLeft' || code === 'ArrowRight') { p.spin(code === 'ArrowLeft' ? 0.2618 : -0.2618); return true; } if (code === 'Space') { p.jolt(0.8); return true; } if (code === 'Enter') { p.drop(0.5 + 0.3 * (Math.random() - 0.5), 0.5 + 0.3 * (Math.random() - 0.5)); return true; } return -1; },
    build(kit_, I, host_) {
      const own = { uPic: { value: nix }, uR: { value: 0.17 }, uLip: { value: 0.011 }, uUp: { value: 0 }, uLive: { value: 1 }, uBig: { value: 0 }, uTouch: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uA: col(k, 0), uB: col(k, 1), uC: col(k, 2), uRich: { value: 1 } }, g = new THREE.Group(), m = mesh(frame(k), PANE_V, PANE_F, own, { depthWrite: true, side: THREE.DoubleSide }); m.visible = true; m.renderOrder = 1.6; g.add(m);
      // 🌀 its width is its own: the host's three sizes are factors, so they are taken out of it here. The four jewels stand in a row over its upper rim, and beside a wall-high one, a good metre above the floor. Outside the lip: on it they would drown in the goo. beside(d): so far from the edge of the picture
      const K = I.K, dia = { v: WIDE[0] }, rim = [[0, 0], [0, 0], [0, 0], [0, 0]], face = Object.create(K, { w: { get: () => dia.v / I.scale }, d: { get: () => dia.v / I.scale }, flank: { get: () => dia.v > 0.95 && Math.abs(I.n.y) < 0.7 }, brim: { get: () => 1.15 * lipOf(dia.v) / I.scale }, edge: { get: () => beside(dia.v) + 0.014 }, rim: { get() { const R = (dia.v / 2 + beside(dia.v)) / I.scale, st = 0.046 / R / I.scale, big = face.flank, side = big ? Math.asin(clamp((I.at.y - 1.15) / (R * I.scale), -0.9, 0.9)) : 0; for (let j = 0; j < 4; j++) { const a = big ? side + (j - 1.5) * st : -Math.PI / 2 + (j - 1.5) * st; rim[j][0] = Math.cos(a) * R; rim[j][1] = Math.sin(a) * R; } return rim; } } }); I.K = face;
      const live = [], wait = { t: 0 }, late = 21 + 6 * Math.random(); let view = null, turn = 0, hit = 0, sent = 0, stale = false, pressed = 0, was = null, told = 0, byHand = -9, again = 0;
      const open = (seed) => { if (view || !optics) return view; view = optics.open(id, seed || 9); own.uPic.value = view.tex; part.off_ = { off: listen(view, I.at, true) }; return view; };
      const touch = (x, z) => { const h = own.uTouch.value[hit]; hit = (hit + 1) % 4; h.set(x, z, 0, 1); };
      const part = {
        /** how wide it will be on that plane, jewels and all: the host's own sizes are not true for it, and it has to know before it grows */ span: (s) => { const d = fit({ s, size: I.size }); return d + 2 * beside(d); },
        group: g, glow: 0, tint: [0.88, 0.02, 0.17, 0.98][k], tris: m.geometry.index.count / 3, I, get view() { return view; }, get seen() { return part.look_; }, look_: 0,
        spin(d) { turn += d; stale = true; byHand = now; stirred(); }, renew(o) { if (!open()) return; view.set(o); stale = true; byHand = now; touch(0, 0); }, jolt(a) { if (!open()) return; stirred(); view.shake(a); clink(I.at, a); stale = true; byHand = now; }, drop(u, v) { if (!open()) return; stirred(); view.tap(u, v, 1); clink(I.at, 0.6); touch(u * 2 - 1, 1 - v * 2); stale = true; byHand = now; },
        on(c) { c.a0 = Math.atan2(-c.z, c.x); c.go = 0; c.sum = 0; c.done = c.far; c.x0 = c.x; c.z0 = c.z; if (!live.includes(c)) live.push(c); c.alone = live.length === 1; if (live.length > 1) for (const q of live) q.alone = false; if (c.far) touch(c.u, c.w); else stirred(); },
        drag(c) { if (c.far) return; const a = Math.atan2(-c.z, c.x); c.go += wrap(a - c.a0); c.a0 = a; },
        off(c) { const i = live.indexOf(c); if (i >= 0) live.splice(i, 1); if (!c.done && c.alone && c.age < 0.5 && c.ends !== 'hush' && hyp(c.x - c.x0, c.z - c.z0) * I.scale < Math.max(0.012, dia.v * 0.04)) { c.done = true; part.drop(clamp(0.5 + c.x0 / I.K.w), clamp(0.5 - c.z0 / I.K.w)); } },
        /** a small plain object: what the hub keeps for whoever comes later */
get() { if (!view) return was || { seed: 9, r: 0 }; const o = view.state(), n = net(); delete o.v; delete o.id; o.at = n && n.up ? r3(n.clock()) : 0; o.y = again; return o; },      // at: when it was so. y: nobody did anything, it is only told again
        set(o) { told = now; if (o.y === 1 && now - byHand < 1.5) return; if (I.k < 0.05) dia.v = fit(I); was = { ...o }; if (open(Number.isInteger(o.seed) && o.seed > 0 && o.seed < 2147483647 ? o.seed : 9)) { const n = net(); view.set(o, n && n.up && Number.isFinite(o.at) && o.at > 0 ? n.clock() - o.at : 0); } }, quiet() { if (pressed && view) { pressed = 0; view.press(0); } },
        close() { if (part.off_) unlisten(part.off_); if (view) { view.want(0); view.close(); view = null; } was = null; own.uPic.value = nix; live.length = 0; dia.v = WIDE[0]; turn = 0; stale = false; again = 0; byHand = -9; told = now; },
        step(dt, t, pl) {
          if (!view && !open(I.set.seed)) return; const to = fit(I); if (Math.abs(to - dia.v) > 0.002) { dia.v = I.k < 0.3 ? to : ease(dia.v, to, dt, 0.12); } if (I.s && !I.held) { const e = beside(dia.v), X = Math.max(0, I.s.hx - dia.v / 2 - (face.flank ? e : 0) - 0.012), Z = Math.max(0, I.s.hz - dia.v / 2 - (face.flank ? 0 : e) - 0.012); I.x = clamp(I.x, -X, X); I.z = clamp(I.z, -Z, Z); }      // with its jewels it stays on its plane
          own.uR.value = dia.v / 2 / I.scale; own.uUp.value = (0.007 * (1 - dia.v / 2.6) + 0.0009 * parts.indexOf(part)) / I.scale;      // two that overlap do not lie in one plane, and the smaller one is on top
          own.uLip.value = lipOf(dia.v) / I.scale; own.uBig.value = ss(0.5, 1.2, dia.v); own.uRich.value = pl.level > 1 ? 1 : 0;
          // a flat hand turns it, or one finger: all that touch it are asked, and what is far from the middle knows more about a turn than what is near
          let s = 0, w = 0, n = 0, still = 0; for (const c of live) { if (c.far) continue; n++; const r = hyp(c.x, c.z); if (r > I.K.w * 0.05) { s += c.go * r; w += r; } c.sum += Math.abs(c.go) * r * I.scale; c.go = 0; if (!c.done && c.alone && c.age > 0.5) still = c.sum < 0.02 ? 1 : 0; if (c.sum > 0.03) c.done = true; }
          if (w) turn += s / w; if (Math.abs(turn) > 1e-5) { const d = turn * (1 - Math.exp(-dt / 0.03)); turn -= d; view.turn(d); part.rolled = (part.rolled || 0) + d; part.tick = (part.tick || 0) + Math.abs(d); stale = true; byHand = now; if (part.tick > 0.16) { part.tick = 0; for (const c of live) if (c.hand >= 0) { kit.buzz(c.hand, 0.12, 7); break; } clink(I.at, 0.3); } }
          const p = id === 'deep' && (still || n === 2 && live[0].hand !== live[1].hand && live[0].who !== live[1].who) ? 1 : 0; if (p !== pressed) { pressed = p; if (p) for (const c of live) c.done = true; view.press(p); }
          if (n) wait.t = 3; else wait.t -= dt; for (const h of own.uTouch.value) if (h.w > 0.01) { h.z += dt; h.w *= Math.exp(-dt / 0.5); }
          part.awake = I.fx || wait.t > 0; own.uLive.value = ease(own.uLive.value, part.awake ? 1 : 0, dt, 0.4); part.glow = 0.35 * I.k; const n_ = net(), many = !!(n_ && n_.up && n_.others && n_.others()); view.keep = many && I.fx; if (stale && t - sent > 0.28) { sent = told = t; stale = false; again = 0; host_.changed(I); }
          else if (many && I.fx && !I.held && I.k > 0.9 && t - told > (I.mineOwn ? 9 : n_.isHost ? 15 : late)) { told = t; again = 1; host_.changed(I); }      // 🕰️ it goes on by itself, on every device a little differently. So now and then it is told again: by whoever hung it, else by the host, else by anybody. Whoever comes in late reckons on from there
        } };
      parts.push(part); return part;
    }
  });
  const panes = KINDS.map(paneOf), hungBy = () => { const A = host(), l = []; if (A) for (const I of A.list) if (!I.bye && I.kind.startsWith(PANE) && I.mineOwn) l.push(I); return l; };
  async function learn() { const A = host(); if (!A || learnt === A || typeof A.learn !== 'function') return !!A && learnt === A; learnt = A; await A.learn(panes); return true; }
  /** Hangs one: where it is told, else on the wall one stands before, at the height of the eyes; where there is no wall near, in the air. */
  function hang(id, s = null, x = 0, z = 0, state = null, size = 1) {      // s: that plane, there, or as near to it as there is room
    if (!known(id)) return null; const A = host(); if (!A || learnt !== A) { kit.load('instruments').then(learn).then((ok) => { if (ok && !dead) hang(id, s, x, z, state, size); else if (!ok) kit.say('Not ready yet. Try again in a moment', 4); }); return null; }
    if (hungBy().length > 3) { kit.say('Four hang already. Hold the violet jewel of one to send it away', 6); return null; } const set = { ...(state || {}), seed: state && Number.isFinite(state.seed) ? state.seed : (Math.random() * 1e6 | 0) + 1 }, opt = { quiet: true, size, set };
    if (s) Object.assign(opt, { s, x, z, free: true }); else if (presenting) { const f = kit.me.fwd; b_.copy(kit.me.eye); b_.y -= 0.08; const h = room.hit(b_, a_.set(f.x, 0, f.z).normalize(), 4.5); if (h && h.s && h.s.gone < 0.4) Object.assign(opt, { s: h.s, x: h.x, z: h.z, free: true }); else opt.on = 'air'; }
    const I = A.add(PANE + id, opt); if (!I) return null; once('hang', presenting ? 'Lay a hand on it and turn. The gold jewel moves it, the blue one makes it larger' : 'Drag to turn it, tap to drop in shapes. The gold jewel moves it', 8); kit.changed(); return I;
  }

  // ═══════════════════════════════════════════════════════════════ 🎞️ who is looked at ═══ a picture is painted only as large and as often as somebody sees it, and only the first few are painted at all
  const seen_ = Array.from({ length: 16 }, () => ({ v: null, px: 0, hz: 0, w: 0, on: false, near: false })); let seenN = 0;
  function sees(v, px, hz, w, near = false) { if (!v || seenN > 15) return; for (let i = 0; i < seenN; i++) if (seen_[i].v === v) { const o = seen_[i]; o.px = Math.max(o.px, px); o.hz = Math.max(o.hz, hz); o.w = Math.max(o.w, w); return; } const o = seen_[seenN++]; o.v = v; o.px = px; o.hz = hz; o.w = w; o.on = false; o.near = near; }
  /** pixels across for something of width d at p, and how much it lies in the view */
  function size_(p, d, out) { const cam = kit.camera, eye = presenting ? kit.me.eye : cam.position; a_.copy(p).sub(eye); const l = Math.max(0.05, a_.length()); let look; if (presenting) look = kit.me.look; else { const e = cam.matrixWorld.elements; look = b_.set(-e[8], -e[9], -e[10]); } const c = a_.dot(look) / l, per = presenting ? 1250 : (kit.canvas.clientHeight || 800) / (2 * Math.tan(cam.fov * Math.PI / 360)); out[0] = d / l * per; out[1] = c + Math.min(0.6, d / l * 0.5); }
  function deal() {
    seenN = 0; const v = veil.T, full = v && veil.k > 0.9 && presenting; for (const q of T) if (q.view) { if (v === q) sees(q.view, presenting ? 512 : Math.min(1024, (kit.canvas.clientHeight || 800) * Math.min(1, kit.camera.aspect) * 0.8 * (devicePixelRatio || 1)), presenting ? 36 : 60, 9, presenting); else if (full || !presenting) sees(q.view, 0, 0, 0); else { size_(q.P, 0.045, out2); sees(q.view, Math.max(96, out2[0]), 24, out2[1] > 0.55 ? 2 + (q.st === 'held' ? 1 : 0) : 0); } }
    for (const p of parts) if (p.view) { const I = p.I; size_(I.at, I.K.w * I.scale, out2); if (!(p.view.run > 24) && !full) { sees(p.view, out2[0], 24, 8); continue; }      /* a new one is dark until it was painted a few times: it goes first, also when nobody looks at it yet */ sees(p.view, out2[0], p.awake ? 24 : 0, full || !p.awake || !I.used ? 0 : out2[1] > 0.62 ? 0.3 + Math.min(1.5, out2[0] / 500) + out2[1] : 0); }
    for (const r of far) if (r.view) { size_(r.P, 0.05, out2); sees(r.view, Math.max(64, out2[0]), 15, r.on && r.k > 0 && !full && out2[1] > 0.6 ? 0.2 : 0); }
    const most = presenting ? 2 : low ? 2 : 4; for (let n = 0; n < most; n++) { let b = null; for (let i = 0; i < seenN; i++) { const o = seen_[i]; if (!o.on && o.w > 0 && (!b || o.w > b.w)) b = o; } if (!b) break; b.on = true; } for (let i = 0; i < seenN; i++) { const o = seen_[i]; o.v.want(o.on ? o.px : 0, o.on ? o.hz : 0, o.near); o.v = null; }
  }

  // ═══════════════════════════════════════════════════════════════ 🌍 others ═══ the tube in somebody else's hand: their hand is known already, so only what they hold and how far it is turned is told, and every eight seconds, which glass lies in it. When new glass fell in or it was shaken that is told soon, and once more when all has come to rest. `scope` is a word an older page does not listen to
  const far = Array.from({ length: 3 }, () => ({ on: false, who: null, h: 0, id: '', view: null, r: 0, k: 0, at: -9, P: V3(), Q: Q4(), Z: V3(), X: V3(1, 0, 0), m: tubeMesh(), kind: 0, off: [], seed: 0 }));
  function tell() {
    const n = net(); if (!n || !n.up || !presenting) return; for (const q of T) { const held = q.on && q.st === 'held', w = held ? q.id + q.hand : '', age = now - q.toldAt; if (w === (q.told || '') && (!w || age < (Math.abs(q.rolled - q.toldR) > 0.02 ? 1 / 6 : q.anew ? 0.8 : 2))) continue; if (age < 1 / 6) continue; const fresh = w !== q.told; q.told = w; q.toldAt = now; q.toldR = q.rolled; const all = held && (fresh || now - q.allAt > (q.anew === 2 ? 0.8 : q.anew ? 1.8 : 8)), o = { n: q.i, w: held ? q.id : '', h: q.hand < 0 ? 0 : q.hand, r: held ? r3(q.view.rot) : 0, c: held ? q.view.seed : 9 }; if (all) { q.allAt = now; if (q.anew) q.anew--; o.s = q.view.state(); } n.ev('scope', o); }
  }
  function hear(q, m) {
    const n = net(); if (!q || !m || !n || !(m.n === 0 || m.n === 1) || typeof m.w !== 'string' || m.w && !known(m.w) || !(m.h === 0 || m.h === 1) || !Number.isFinite(m.r) || Math.abs(m.r) > 1e6 || !Number.isFinite(m.c) || Math.abs(m.c) > 2147483646 || !n.few('scope' + q.id, 14)) return false;
    let o = far.find((x) => x.who === q.id && x.n === m.n); if (!m.w) { if (o) o.on = false; return true; } if (!o) { o = far.find((x) => !x.on && x.k <= 0) || null; if (!o || !optics) return false; o.who = q.id; o.n = m.n; } if (!o.view || o.id !== m.w || o.seed !== m.c) { if (o.view) { o.view.want(0); o.view.close(); } o.id = m.w; o.kind = KINDS.indexOf(m.w); o.seed = m.c; o.view = optics.open(m.w, Math.max(1, Math.abs(Math.round(m.c)) % 2147483647)); o.m.own.uPic.value = o.view.tex; dress(o.m, o.kind); o.shownR = m.r; o.view.rot = m.r; } if (m.s && typeof m.s === 'object' && !Array.isArray(m.s)) { const s = { ...m.s }; s.l = s.l - s.r + o.view.rot; s.r = o.view.rot;      /* how far it is turned came by itself (m.r). From here only how much of that hands have done */ delete s.s; o.view.set(s); } o.on = true; o.h = m.h; o.r = m.r; o.at = now; return true;
  }
  function others(dt) {
    for (const o of far) { if (!o.view) continue; let p = null; for (const q of kit.people.list) if (q.id === o.who) p = q; const h = p && p.hands[o.h]; if (now - o.at > 6 || !p || p.bye) o.on = false; const there = o.on && h.on > 0.3; o.k = clamp(o.k + dt * (there ? 3 : -3)); if (o.k <= 0) { o.m.visible = false; if (!o.on) { o.view.want(0); o.view.close(); o.view = null; o.m.own.uPic.value = nix; o.who = null; } continue; }
      if (there) { const j = h.j; x_.set(j[33], j[34], j[35]).sub(a_.set(j[0], j[1], j[2])).normalize(); b_.set(j[18] - j[63], j[19] - j[64], j[20] - j[65]).addScaledVector(x_, -(j[18] - j[63]) * x_.x - (j[19] - j[64]) * x_.y - (j[20] - j[65]) * x_.z).normalize(); n_.crossVectors(b_, x_).multiplyScalar(o.h ? 1 : -1); d_.set(j[30], j[31], j[32]).lerp(c_.set(j[33], j[34], j[35]), 0.62).addScaledVector(n_, 0.036).addScaledVector(x_, 0.012); c_.copy(b_); aimed(c_, q_, n_); if (o.k < 0.1) { o.P.copy(d_); o.Q.copy(q_); } o.P.lerp(d_, 1 - Math.exp(-dt / 0.06)); o.Q.slerp(q_, 1 - Math.exp(-dt / 0.07)); }
      const d = (o.r - o.shownR) * (1 - Math.exp(-dt / 0.12)); if (Math.abs(d) > 1e-5) { o.shownR += d; o.view.turn(d); } o.Z.set(0, 0, 1).applyQuaternion(o.Q); o.X.addScaledVector(o.Z, -o.X.dot(o.Z)).normalize(); x_.set(1, 0, 0).applyQuaternion(o.Q); y_.set(0, 1, 0).applyQuaternion(o.Q); const w = o.m.own; w.uX.value.set(o.X.dot(x_), o.X.dot(y_)); w.uCell.value = o.shownR; w.uLit.value = 1; w.uBeat.value = voice().beat.heard() % 420; const near = ss(0.22, 0.32, o.P.distanceTo(kit.me.eye)); o.m.matrix.compose(o.P, o.Q, s_.setScalar(Math.max(1e-3, ss(0, 1, o.k) * near))); o.m.matrixWorldNeedsUpdate = true; o.m.visible = near > 0.01; }
  }
  function left(id) { for (const o of far) if (o.who === id) o.on = false; }

  // ═══════════════════════════════════════════════════════════════ 🎛️ the menu ═══
  /** Puts one into the hand, or away again. null: all of them away. */
  function choose(id, i = -1) {
    if (!known(id)) { const had = any(); for (const q of T) lay(q); flat.id = null; if (had) kit.say(presenting ? 'Your hands are free again' : 'Put away', 3); changed(); return null; }
    if (presenting && !(out(id) && out(id).st === 'held')) room_(i); const q = out(id); if (q) { if (presenting && (q.st === 'wait' || q.st === 'home' || q.st === 'float')) { for (const g of palms) if (g.had === q) g.had = null; go(q, 'wait'); q.by = i; kit.say('Here it is again', 3); changed(); return id; } lay(q); changed(); return api.chosen; }      /* nobody has it in the hand: then whoever presses is looking for it */ last = id; way = 'hold'; const n = take(id); if (!n) { kit.say('Not ready yet. Try again in a moment', 4); return null; } n.by = i;
    if (kit.mods.spells && kit.mods.spells.active) kit.mods.spells.choose(null); if (!presenting) { if (kit.mods.sheet && kit.mods.sheet.close) kit.mods.sheet.close(); once('flat', typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'Drag round it to turn it, tap to drop in shapes. Tap beside it to put it down' : 'Drag round it to turn it, click to drop in shapes. Esc puts it down', 8); } else once('take', hands.some((h) => h.kind === 'wand' && h.live) ? 'It comes to your hand' : 'Hold a hand open, palm up, and it comes. Or just take it', 6); changed(); return id;
  }
  /** 🤝 The hand that presses puts away what blew bubbles in it. Pressed by nobody's hand, and both are full: then the right one, or the tube would wait before somebody who cannot take it. */
  const room_ = (i) => { const B = kit.mods.blowers, X = kit.mods.tentacles, has = (h) => !!(B && B.mine[h] || X && X.mine[h]), out = (h) => { if (B && B.mine[h]) B.empty(h); if (X && X.mine[h]) X.empty(h); }; if (i === 0 || i === 1) out(i); else if (has(0) && has(1)) out(1); };
  /** This hand is wanted for something that blows: its tube goes. One in the other hand stays. */
  function empty(i) { let had = false; for (const q of T) if (q.on && q.hand === i && (q.st === 'held' || q.st === 'offer')) { lay(q); had = true; } if (palms[i]) palms[i].had = null; if (had) changed(); }
  const changed = () => { page.rev++; if (kit.changed) kit.changed(); };
  function press(id, i) { if (way === 'hang') { last = id; hang(id); changed(); } else choose(id, i); }
  function hangNow() { const q = T.find((o) => o.on) || null; if (q) { const s = q.view.state ? q.view.state() : null, id = q.id; plain(q); if (!presenting) lay(q); hang(id, null, 0, 0, s); changed(); return; } way = way === 'hang' ? 'hold' : 'hang'; if (way === 'hang') kit.say('Now choose one. It hangs on the wall before you', 5); changed(); }
  const page = { id: 'scopes', word: 'Kaleidoscopes', hue: '#12D4FF', rev: 1, rows: [] };
  const bead = (id, word, hue, svg, does, lit, act, off) => ({ t: 'bead', id, word, hue, svg, does, lit, press: act, ...(off ? { off } : {}) });
  function fill() {
    if (!optics) return; page.rows = [...optics.kinds.filter((o) => known(o.id)).map((o) => bead('scope-' + o.id, o.word, o.css || WORDS[o.id][1], o.svg, o.does, () => !!out(o.id), (i) => press(o.id, i))), { t: 'gap' },
      bead('scope-hold', 'Hold', '#FF7A52', 'M9 3h6v4l-1 1v7l1 1v5H9v-5l1-1V8L9 7zM9 7h6M9 16h6', 'In your hand. Lift it to your eye', () => way === 'hold', () => { way = 'hold'; if (last && !any()) choose(last); changed(); }), bead('scope-hang', 'Hang', '#FF12A8', 'M12 7.500a6.500 6.500 0 1 0 .1 0M12 11a3 3 0 1 0 .1 0M6 7.500L12 3l6 4.500', 'On the wall. Turn it with a flat hand', () => way === 'hang', hangNow),
      ...(T.some((q) => q.fed) ? [bead('scope-glass', 'Its own glass', '#B04BFF', 'M12 4l7 4v8l-7 4-7-4V8zM12 4v16M5 8l14 8M19 8L5 16', 'Takes your picture out again', () => false, () => { for (const q of T) unfeed(q); changed(); })] : []), bead('scope-none', 'None', '#E0004F', 'M12 4a8 8 0 1 0 .1 0M6.400 6.400l11.200 11.200', 'Puts it away', () => !any(), () => choose(null)), bead('scope-clear', 'Take down', '#7A3BFF', 'M4 16.500L13 7.500l5 5-6 6H7zM9 11.500l5 5M12 18.500h8', 'Takes down what you hung', () => false, () => { for (const I of hungBy()) host().remove(I); changed(); }, () => !hungBy().length)]; page.rev++;
  }
  fill();

  // ═══════════════════════════════════════════════════════════════ 🔥 a frame ═══ after the menu on the palm and BEFORE the instruments: a hand that carries a tube plays no keys
  let scoped = false;
  function step(dt, t, pl) {
    now = t; dT = dt; play = pl; mine[0] = mine[1] = grips[0] = grips[1] = false; const seen = kit.presenting(); if (seen !== presenting) { presenting = seen; for (const q of T) lay(q); veil.k = 0; lid = 0; dense = null; for (const g of palms) { g.T = g.turns = g.had = null; g.shut = g.nip = false; g.idle = 0; } } if (!optics) return;
    if (!learnt && host() && now > learnAt) { learnAt = now + 2; learn(); }
    let busy = any() || T[0].view || T[1].view || far[0].view || far[1].view || far[2].view; for (const p of parts) { if (p.view && !p.I.used) p.close(); if (p.view) busy = true; } { const f = !!shown(); if (f !== scoped && typeof document === 'object') { scoped = f; document.documentElement.classList.toggle('scoped', f); } }      // while it fills the screen the docks step aside, as they do for Snap
    if (!busy) { if (veil.m.visible) veil.m.visible = false; if (lid > 0) lids(dt); cost *= 0.9; return; } const began = performance.now();
    if (room.turned && room.turned.n !== turnN) { turnN = room.turned.n; for (const q of T) { q.P.applyMatrix4(room.turned.m); q.Q.premultiply(r_.setFromRotationMatrix(room.turned.m)); } }
    if (presenting) { eyesNow(); handsOn(dt); } else flatStep(dt); for (const q of T) moveTube(q, dt); lookIn(dt); lids(dt); others(dt); tell(); deal(); { const b = voice().beat.heard(); for (const v of optics.views) if (v.follow) v.follow(b); } optics.step(dt, t); cost += (performance.now() - began - cost) * 0.05;
  }
  /** Stop: whatever dives or shakes is still. What one holds, one holds on to. */
  function hush() { for (const q of T) if (q.view && q.press) { q.press = 0; q.view.press(0); } for (const p of parts) p.quiet(); }
  /** Put away without a word: a spell wants the hand, or everything is forgotten. */
  function end() { if (scoped) { scoped = false; document.documentElement.classList.remove('scoped'); }      /* here and not a frame later: when this part breaks there is no later frame, and the docks would stay hidden */ if (!any()) return; for (const q of T) lay(q); flat.id = null; changed(); }
  function free() { dead = true; if (scoped) document.documentElement.classList.remove('scoped'); for (const q of T) { q.on = false; shut(q); } for (const o of far) if (o.view) { o.view.close(); o.view = null; } for (const p of parts) p.close(); if (optics && optics.free) optics.free(); if (dense !== null && kit.presenting()) kit.renderer.xr.setFoveation(dense); lid = 0; dense = null; }
  /** The pictures, then every shader once, small and out of sight, so that nothing is compiled in anybody's hand. */
  async function warm() {
    optics = makeOptics(kit); group.add(optics.eye.group); fill(); for (let k = 0; k < 4; k++) { tubeGeo(k); await new Promise((r) => setTimeout(r, 12)); } if (optics.warm) await optics.warm(kit.renderer);
    const all = [...T.map((q) => q.m), ...far.map((o) => o.m), veil.m, ...optics.eye.sheets]; const rest = (ms) => new Promise((r) => setTimeout(r, ms)); try { await Promise.race([kit.renderer.compileAsync(group, kit.camera, kit.scene), rest(9000)]); } catch (e) { console.warn('[scopes]', e.message); }
    for (const m of all) { m.visible = true; m.matrix.makeScale(0, 0, 0); m.matrixWorldNeedsUpdate = true; await rest(34); } for (const m of all) m.visible = false;      /* only now, one at a time: what is drawn before its program is done holds up the page until it is, and a PC's compiler takes four seconds for the tube */ veil.m.matrix.identity();
    if (!host()) await kit.load('instruments'); await learn();
  }

  const api = {
    group, mine, grips, panes, step, choose, feed, hang, key, point, pointer: point, hear, left, hush, end, free, shuffle() { const q = T.find((o) => o.on); if (q) shaken(q, 0.8); }, warm, menu: () => page, news() {}, get active() { return any(); }, get chosen() { const q = T.find((o) => o.on); return q ? q.id : null; }, get last() { return last; }, get cost() { return cost; }, holds: (i) => grips[i], empty, /** one lies there to be taken */ near(p, more = 0) { if (presenting) for (const q of T) if (q.on && /^(wait|float|home)$/.test(q.st) && gap(q, p) < 0.09 + more) return true; return false; }, /** the sentence that said how to lift it: whoever looks in has done it. And the only one that is worth its place in the middle of the picture */ get read() { return how; }, LOST, /** 0: the room is drawn as ever. 1: nothing of what covers its walls is seen, and it need not be drawn */ get lid() { return ss(0, 1, lid); }, /** the picture is before both eyes, and what hangs in the room is only a dim rim: js/cinema.js brings its films less often then, unless one of them is what is looked at */ get covers() { return api.filled && !(veil.T.fed && veil.T.fed.m); }, /** for the report: how fine the picture at the eye is (0 to 3), how many pixels wide, and what kind of own picture is its glass */ get tier() { return optics ? optics.pace.tier : 0; }, get across() { return optics ? optics.across : 0; }, get glass() { const f = veil.T && veil.T.fed; return !f ? '' : !f.m ? 'a still picture' : f.m.kind === 'anim' ? 'a GIF' : f.m.kind === 'movie' ? 'a movie' : 'a shared tab'; }, /** the same, whatever is in the glass: no sentence stands across it */ get filled() { return presenting && veil.k > 0.97 && !!veil.T && veil.T.on && !!veil.T.eye; },
    bench: { T, palms, veil, flat, far, parts, eyes, get optics() { return optics; }, set optics(o) { optics = o; }, seen: seen_, take, lay, twist, get way() { return way; }, state: () => T.map((q) => ({ on: q.on, id: q.id, st: q.st, k: r3(q.k), hand: q.hand, at: r3(q.at), rolled: r3(q.rolled), cell: r3(q.cell) })) }
  };
  return api;
}
