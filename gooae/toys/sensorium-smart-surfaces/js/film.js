/** 🌈 Rainbow: every wall, table and ceiling papered with dichroic film.
 *
 *    makeFilm(kit) -> { group, LOOKS, show, look, step, warm, hush, end, free, rows, note, tris, draws, mb, cost, bench }
 *
 *  How it hangs together:
 *    light   A dichroic film sends one band of the spectrum back and lets the rest through, and that band slides towards the blue the flatter one looks at it. So there are two colours in every place, one the
 *            opposite of the other, and both change while one walks. The sums are those of Study 18 (Dichroic Cast), done once over 24 wavelengths and kept in a strip of 256 steps.
 *    room    What the film mirrors: a dark violet room with a few large lamps and windows, a tiny cube painted once. An even, bright room would make grey film. It is no camera picture, nothing of the real room is read.
 *    looks   How the film lies: six ways to bend it (`SL`), to make it thicker (`NM`, in nanometres of its band) and to cut it (`SE`). Everything else is shared. One program each, one draw for the whole room.
 *    change  A new look is rolled down from the ceiling over the old one. Only for those .8 seconds (1.4 to or from Sunlight, where the wall is nearly bare) are there two draws.
 *            Coming over the bare room it takes 1.4 s, whatever `F.w` says; going, it is gone when `F.w` is 0.
 *
 *  Surfaces, rings, touches and the eye come from the shell (walls.js): see kit.shell. In a real room we can only add light and cover some of what is behind, so a part of the wall always stays to be seen;
 *  in the invented room the film is a true filter over a painted wall. 💀 */
export function makeFilm(kit) {
  const { THREE, renderer, raw, over, clamp, mix, ss, ease, store, glsl: { HEAD } } = kit, shell = kit.shell, group = new THREE.Group(); group.name = 'film';
  const LOOKS = [
    { id: 'film-sheets', word: 'Sheets', does: 'Smooth film. Walk, and its colours walk too', hue: '#B04BFF', svg: 'M4 4h5v16H4zM9 6h6v14H9zM15 4h5v16h-5M6.500 8c1 2-1 4 0 7M12 9c1 2-1 4 0 7' },
    { id: 'film-pleats', word: 'Pleats', does: 'A folded screen. Two colours that change places', hue: '#FF12A8', svg: 'M4 5l4 3 4-3 4 3 4-3v14l-4 3-4-3-4 3-4-3zM8 8v14M12 5v14M16 8v14' },
    { id: 'film-cut', word: 'Cut glass', does: 'Bright facets, each leaning its own way', hue: '#12D4FF', svg: 'M4 4h16v16H4zM4 12h16M12 4v16M4 12l8-8M12 12l8-8M4 20l8-8M12 20l8-8' },
    { id: 'film-cello', word: 'Cellophane', does: 'Crumpled sweet paper with long soft creases', hue: '#FF7A52', svg: 'M4 6c3-2 5 1 8-1s5 0 8-1v15c-3 1-5-1-8 1s-5 0-8 1zM5 9l6 4 3-7M11 13l-4 6M11 13l8 2M14 11l5-4' },
    { id: 'film-rose', word: 'Rosettes', does: 'Round windows of folded ribbon', hue: '#FF4FA3', svg: 'M12 3a9 9 0 1 0 .1 0M12 8.500a3.500 3.500 0 1 0 .1 0M12 3v5.500M12 15.500V21M3 12h5.500M15.500 12H21M5.600 5.600l3.900 3.900M14.500 14.500l3.900 3.900M18.400 5.600l-3.900 3.900M9.500 14.500l-3.900 3.900' },
    { id: 'film-sun', word: 'Sunlight', does: 'Bare walls with coloured light lying on them', hue: '#FFB35C', svg: 'M5 3h6v7H5zM8 3v7M5 6.500h6M13 12l6-1 2 5-6 1zM14 14.500l6-1M9 13l-3 1M10 16l-2 3M13 19l0 2' }
  ];

  // ═══════════════════════════════════════════════════════════════ 🌈 what the film does to white light ═══
  /** Two rows of 256 steps over the middle of the band, 340 to 780 nm. Above: what comes back. Below: what goes through, and in alpha how much of everything goes through. Stored as roots, so the darks stay smooth.
   *  A jeweller has been at both: greens lean to teal, mustard to rose gold. */
  function strip() {
    const L = Array.from({ length: 24 }, (_, i) => 395 + 12.5 * i), g = (l, m, a, b) => Math.exp(-0.5 * ((l - m) / (l < m ? a : b)) ** 2);
    const cmf = (l) => [1.056 * g(l, 599.8, 37.9, 31) + 0.362 * g(l, 442, 16, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2), 0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1), 1.217 * g(l, 437, 11.8, 36) + 0.681 * g(l, 459, 26, 13.8)];
    const W = [[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.204, 1.057]].map((m) => { const w = L.map((l) => { const x = cmf(l); return m[0] * x[0] + m[1] * x[1] + m[2] * x[2]; }), s = w.reduce((a, b) => a + b); return w.map((v) => v / s); });
    const rgb = (s) => W.map((w) => Math.max(0, w.reduce((a, v, i) => a + v * s[i], 0))), d = new Uint8Array(256 * 2 * 4);
    const jewel = ([r, G, b]) => { const green = Math.max(0, G - Math.max(r, b)), gold = Math.max(0, Math.min(r, G) - b); return [r + gold * 0.10, G - green * 0.10 - gold * 0.56, b + green * 1.15 + gold * 0.26]; };
    for (let x = 0; x < 256; x++) { const lc = 340 + 440 * x / 255, r = L.map((l) => 0.94 * Math.exp(-(((l - lc) / 82) ** 4))); [r, r.map((v) => 1 - v)].forEach((s, y) => { const c = jewel(rgb(s)), at = (y * 256 + x) * 4; for (let k = 0; k < 3; k++) d[at + k] = 255 * Math.sqrt(clamp(c[k])); d[at + 3] = 255 * Math.min(1, ...c); }); }
    const t = new THREE.DataTexture(d, 256, 2, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.needsUpdate = true; return t;
  }

  // ═══════════════════════════════════════════════════════════════ 🪟 the room in the mirror ═══
  /** Lamps by where they stand: way to the middle, half size (tangent), colour, bars. One look into this cube is cheaper than working out six lamps in every pixel, so the lowest rung has it too. */
  const LAMPS = [
    { d: [-0.42, 0.26, 0.87], s: [0.46, 0.60], c: [1.60, 1.20, 1.22], bars: 1 },      // warm window, behind whoever looks north
    { d: [0.48, 0.22, -0.85], s: [0.40, 0.56], c: [0.86, 1.18, 1.60], bars: 1 },      // cool window on the other side
    { d: [0.95, 0.10, 0.30], s: [0.34, 0.70], c: [1.30, 0.34, 0.92], bars: 0 },       // two tall coloured lamps between them
    { d: [-0.94, 0.06, -0.34], s: [0.30, 0.74], c: [0.50, 0.42, 1.50], bars: 0 },
    { d: [0.10, 0.99, -0.12], s: [0.62, 0.42], c: [1.36, 0.60, 1.22], bars: 0 },      // and one above, for floor and table
    { d: [-0.10, -0.98, 0.16], s: [0.80, 0.50], c: [1.05, 0.16, 0.62], bars: 0 }      // what the ceiling sees of a lit rug
  ].map((l) => { const n = new THREE.Vector3(...l.d).normalize(), x = new THREE.Vector3(0, 1, 0).cross(n); if (x.lengthSq() < 0.05) x.set(1, 0, 0); x.normalize(); return { ...l, n, x, y: n.clone().cross(x) }; }), TOP = 1.7, SIDE = 64;
  const dir = new THREE.Vector3(), soft = (e, w) => ss(w, -w, e);
  function sky(out) {
    const y = dir.y, a = dir.x * 0.8 + dir.z * 0.6, up = ss(-0.1, 1, y), low = Math.exp(-(((y + 0.40) / 0.26) ** 2)) * 0.34, k = 0.5 + 0.5 * Math.sin(a * 2.6 + 0.5);
    let r = 0.030 + 0.10 * up + low * mix(0.95, 0.16, k), g = 0.012 + 0.045 * up + low * mix(0.20, 0.52, k), b = 0.062 + 0.21 * up + low * mix(0.58, 1.0, k);
    for (const l of LAMPS) { const z = dir.dot(l.n); if (z < 0.15) continue; const u = dir.dot(l.x) / z, v = dir.dot(l.y) / z, e = Math.max(Math.abs(u) - l.s[0], Math.abs(v) - l.s[1]); let w = soft(e, l.bars ? 0.05 : 0.20); if (w <= 0) continue; if (l.bars) w *= (1 - 0.8 * soft(Math.abs(u) - 0.018, 0.03)) * (1 - 0.8 * soft(Math.abs(v - 0.12) - 0.018, 0.03)); w *= 0.72 + 0.28 * ss(-l.s[1], l.s[1], v); r += l.c[0] * w; g += l.c[1] * w; b += l.c[2] * w; }
    out[0] = r; out[1] = g; out[2] = b;
  }
  let cube = null;
  async function paint(rest) {
    const faces = [], c = [0, 0, 0];
    for (let f = 0; f < 6; f++) { const d = new Uint8Array(SIDE * SIDE * 4); for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const u = (i + 0.5) / SIDE * 2 - 1, v = (j + 0.5) / SIDE * 2 - 1; if (f === 0) dir.set(1, -v, -u); else if (f === 1) dir.set(-1, -v, u); else if (f === 2) dir.set(u, 1, v); else if (f === 3) dir.set(u, -1, -v); else if (f === 4) dir.set(u, -v, 1); else dir.set(-u, -v, -1); dir.normalize(); sky(c); const at = (j * SIDE + i) * 4; for (let k = 0; k < 3; k++) d[at + k] = 255 * Math.sqrt(clamp(c[k] / TOP)); d[at + 3] = 255; }
      const t = new THREE.DataTexture(d, SIDE, SIDE, THREE.RGBAFormat); t.needsUpdate = true; faces.push(t); await rest(); }
    const t = new THREE.CubeTexture(faces, THREE.CubeReflectionMapping, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.LinearMipmapLinearFilter, THREE.RGBAFormat, THREE.UnsignedByteType); t.generateMipmaps = true; t.flipY = false; t.needsUpdate = true; return t;
  }

  // ═══════════════════════════════════════════════════════════════ 🪡 how it lies on the wall ═══
  const own = { tFilm: { value: strip() }, tRoom: { value: null }, uKeep: { value: 0.30 }, uFlow: { value: 0 }, uMid: { value: new THREE.Vector3(0, 1.3, 0) }, uTier: { value: new THREE.Vector3() }, uW: { value: new THREE.Vector2(0, 1) } };
  const VERT = `${HEAD}${shell.GLSL}
in vec3 position; uniform vec3 uMid; uniform float uKeep;
out vec2 vP,vQ; out vec3 vE,vW; flat out vec4 vHas,vA,vK; flat out vec2 vU; flat out vec3 vX,vY,vN; flat out float vSeed;
void main(){ int s=int(position.z+.5); vec4 A=sA[s],B=sB[s]; mat4 M=sMat[s]; int kind=int(A.z+.5);
  vec2 q=position.xy,u=normalize(-B.xy+vec2(0.,1e-5)),r=vec2(-u.y,u.x); vec4 w=M*vec4(q.x,0.,q.y,1.);
  // patterns begin in the left corner of a wall and stand on the floor, so seams are level from wall to wall
  vP=vec2(dot(q,r),dot(q,u)); if(B.z>.5) vP=vec2(vP.x+abs(r.x)*A.x+abs(r.y)*A.y,w.y);
  vec3 e=shEye(position); vE=vec3(dot(e.xz,r),dot(e.xz,u),e.y); vQ=q; vU=u; vHas=sHas[s]; vA=A; vSeed=A.w;
  vX=normalize(M[0].xyz*r.x+M[2].xyz*r.y); vY=normalize(M[0].xyz*u.x+M[2].xyz*u.y); vN=normalize(M[1].xyz); vW=(w.xyz-uMid)*.30;
  // how much film a kind of thing gets, how much of it has to stay visible at least, and how its band is moved
  vK=kind==0?vec4(1.,0.,0.,1.):kind==1?vec4(.66,.28,78.,.80):kind==2?vec4(.90,0.,74.,.9):kind==3?vec4(.80,.12,70.,.95):kind==4?vec4(1.,0.,30.,1.):vec4(.45,.60,0.,.8); if(kind==1) vK.x*=1.-.62*smoothstep(.30,.55,uKeep)*(1.-sVoid); vK.x*=sC[s].x;      // Room shows at full: on the floor, where the things lie one could fall over, much more of it

  gl_Position=shAt(position,.0010+(kind>3?.0006:0.)); }`;

  const FRAG = `${HEAD}${shell.GLSL}
precision highp samplerCube; out vec4 o; uniform sampler2D tFilm; uniform samplerCube tRoom; uniform float uKeep,uFlow; uniform vec2 uRoll,uW; uniform vec3 uTier;
in vec2 vP,vQ; in vec3 vE,vW; flat in vec4 vHas,vA,vK; flat in vec2 vU; flat in vec3 vX,vY,vN; flat in float vSeed;
float h1(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float bump(float x,float w){ x/=w; return exp(-x*x); }
vec2 PX,SL; float NM,SE,LU,TW;      // one pixel in metres; how the film leans, how its band moves, a seam, light on it, a second layer
/** a line of half width w at distance d, never thinner than the screen can show */
float line(float d,float w,float px){ float k=max(w,px*.6); return (1.-smoothstep(k-px*.5,k+px*.8,d))*min(1.,w/k+.25); }
vec3 mirror(vec3 r,float lod){ vec3 a=textureLod(tRoom,r,lod).rgb; return a*a*${TOP.toFixed(2)}; }
LOOK_
void main(){
  vec2 p=vP; PX=max(fwidth(p),vec2(1e-5)); float far=length(vE); vec3 v=vE/far; SL=vec2(0.); NM=SE=TW=0.; LU=1.;
  // rolled out from the ceiling down: a look over the one before it, and the first one over the bare wall
  float t=.72*(1.-clamp((dot(vW,vec3(0.,1.,0.))/.30+1.3)/2.6,0.,1.))+.28*(.5+.5*sin(p.x*2.1+1.3*sin(p.y*1.7+p.x))),lead=mix(.15,.7,uW.y),w=clamp(uW.x*(1.+lead)-lead*t,0.,1.),x=clamp(uRoll.x*1.7-.7*t,0.,1.); w=mix(w,w*w*(3.-2.*w),uW.y); x*=x*(3.-2.*x); w*=uRoll.y>0.?x:1.-x; w*=vK.x; if(w<.003) discard;
  look(p);
  // ---- a finger dents it, a tap sends a slow ring through it, and at the border it is folded over ----
  vec2 to,d; float k=shTouch(vQ,vHas,to),c=0.,h=shRing(vQ,vHas,d); vec2 R=vec2(-vU.y,vU.x);
  if(k>.001){ to=vec2(dot(to,R),dot(to,vU)); float l=length(to)+1e-4; vec2 u=to/l; SL+=u*k*.22*min(1.,l/.02); NM-=45.*k; if(uTier.x>.5){ float a=atan(u.y,u.x)*2.+1.6*sin(l*31.)+vSeed*9.+vQ.x*3.,s=sin(a); SL+=vec2(-u.y,u.x)*k*.16*s/(abs(s)+.35)*smoothstep(.01,.04,l); } }
  if(h>.001){ d=vec2(dot(d,R),dot(d,vU)); SL+=d*h*.12; NM+=40.*h; }
  vec2 m=vA.xy-abs(vQ); bool side=m.x<m.y; float bd=min(m.x,m.y),be=1.-smoothstep(0.,.018,bd); if(be>0.){ vec2 q=side?vec2(sign(vQ.x),0.):vec2(0.,sign(vQ.y)); SL+=vec2(dot(q,R),dot(q,vU))*.25*be; NM-=50.*be; }
  NM+=vK.z+6.*sPulse+42.*sBeat;
  SHADE_
}`;
  const SHADE = `vec3 n=normalize(vec3(SL,1.)); float ci=clamp(dot(n,v),.02,1.),s=1.-ci*ci,lc=(612.+NM)*sqrt(1.-s*.416),u=(lc-340.)/440.;
  vec4 A=texture(tFilm,vec2(u,.25)),B=texture(tFilm,vec2(u,.75)); vec3 Rc=A.rgb*A.rgb,Tc=B.rgb*B.rgb; if(TW>0.) Tc*=mix(vec3(1.),Tc,TW);
  vec3 r=reflect(-v,n),q=vX*r.x+vY*r.y+vN*r.z+vW; float g=1.-ci; vec3 room=mirror(q,.6+2.6*smoothstep(1.1,.3,far)),bk=Rc*room*(.62+.5*g*g*g);
  // in the real room: its own colour as light, the mirror on top, and behind it what is left of the wall. In the invented one: a filter over a painted wall
  float lo=min(Tc.r,min(Tc.g,Tc.b)),keep=max(mix(B.a,uKeep,.65),vK.y); float mb=min(dot(bk,vec3(.66,.99,.55)),1.); mb=1.-.80*mb*(2.-mb);      // where a lamp stands in the mirror one sees the lamp: both colours at once would be grey
  vec3 real=(Tc-lo)*.44*LU*mb+bk*.95,wall=vec3(.42,.33,.50)*(.52+.48*smoothstep(-.2,.9,vW.y/.30*.5+.5))*vK.w,dream=Tc*wall*LU*mb+bk;
  vec3 C=mix(real,dream,sVoid)*(sLum*.96+.1); float al=mix(1.-keep,1.,sVoid);
  C=max(C-.5*min(C.r,min(C.g,C.b)),0.)*1.22; float Y=dot(C,vec3(.2126,.7152,.0722)); C=max(mix(vec3(Y),C,1.18),0.)/(1.+.80*Y);      // jewelled, never pale: the grey in it is taken out, and what is bright held back
  C=mix(C,C*.30,SE); C+=vec3(.62,.50,.80)*SE*.10; C+=Rc*be*.16;
  // on the best rung the walls throw thin fans of colour on the floor before them
  if(uTier.z>0.&&vA.z>.5&&vA.z<1.5&&bd<.9){ float a=(side?p.y:p.x)+.25*bd,f=.5+.5*sin(a*8.3+2.2*sin(a*2.1)); vec3 c=texture(tFilm,vec2(.18+.52*fract(a*.45+bd*.5),.75)).rgb; C+=c*c*.16*f*f*smoothstep(.85,.0,bd)*uTier.z; }
  C=pow(max(C,0.),vec3(.4545)); o=vec4(C,al)*w;`;

  /** The six. Each gives void look(vec2 p): p is metres along the wall and up from the floor. */
  const WAYS = [
    // smoothed on by hand, sheet beside sheet, a finger's breadth over the next, and here and there a bead of air that did not get out
    `void look(vec2 p){ float k=floor(p.x/.6),f=p.x-k*.6,a=h1(vec2(k,3.)),b=h1(vec2(k,8.)); vec2 q=p+vec2(k*1.7,b*3.);
  NM=(a-.5)*44.+26.*sin(q.y*1.35+1.2*sin(q.x*2.3+uFlow*.11)+a*6.)+11.*sin(q.y*3.7-q.x*3.1+uFlow*.07);
  SL=.040*vec2(sin(q.x*7.3+1.6*sin(q.y*1.7)),.7*sin(q.y*2.7+1.7*sin(q.x*4.1)))+.0035*uTier.y*vec2(sin(q.y*19.+3.*sin(q.x*5.)),sin(q.x*15.+2.*sin(q.y*6.)));
  float e=min(f,.6-f); SE=line(e,.0016,PX.x); TW=(1.-smoothstep(.016-PX.x,.016,f))*.9; SL.x+=.10*bump(f-.016,.006)-.06*bump(f-.590,.012);
  if(uTier.x>.5){ vec2 g=q/.27,i=floor(g),z=(g-i-.5)*.27-(vec2(h1(i+3.),h1(i+7.))-.5)*.2; float R=.005+.011*h1(i+1.),r=length(z)/R; if(h1(i+13.)<.42&&r<1.){ r=(1.-r*r)*(1.-smoothstep(.18,.40,PX.x/R)); SL+=z/R*.55*r; NM-=26.*r; } } }`,
    // a folded screen
    `void look(vec2 p){ float g=p.x/.11,k=floor(g),f=g-k,s=mod(k,2.)*2.-1.,e=min(f,1.-f)*.11,m=smoothstep(0.,max(PX.x*1.2,.0015),e),fade=1.-smoothstep(.25,.6,PX.x/.11);
  SL=vec2(.24*s*m*fade+.018*sin(p.y*5.+k*2.),.022*sin(p.y*3.1+k*1.3)); NM=(12.*sin(p.y*1.7+k*.7+uFlow*.09)+16.*sin(p.x*.9+p.y*.6))*1.; SE=line(e,.0010,PX.x)*.8*fade; LU=1.+.10*s*fade; }`,
    // triangles of ground glass with bevelled edges in a net of lead
    `void look(vec2 p){ vec2 g=p/.24,i=floor(g),f=g-i; float j=h1(i+9.),z=.24; if(h1(i+31.)<.22){ g=p/.12; i=floor(g); f=g-i; z=.12; j=h1(i+9.); } bool m=j>.5; if(m) f.x=1.-f.x; float s=step(f.x,f.y); vec2 id=i*2.+s*vec2(1.,3.)+z*70.;
  float a=h1(id)*TAU,px=max(PX.x,PX.y),dg=abs(f.x-f.y)*.7071,ex=s>.5?f.x:1.-f.x,ey=s>.5?1.-f.y:f.y,e=min(dg,min(ex,ey))*z; vec2 out_=dg<min(ex,ey)?vec2(s>.5?.7071:-.7071,s>.5?-.7071:.7071):ex<ey?vec2(s>.5?-1.:1.,0.):vec2(0.,s>.5?1.:-1.); if(m) out_.x=-out_.x;
  float bev=(1.-smoothstep(.009,.013,e))*smoothstep(0.,px*1.5,e-.002),on=smoothstep(.0,px*1.5+.001,e); SL=(.20*vec2(cos(a),sin(a))*(.35+.65*h1(id+5.))*(1.-.4*bev)+out_*.16*bev)*on; NM=(h1(id+2.)-.5)*76.*on+5.*sin(uFlow*.1+a); SE=line(e,.0022,px); LU=.86+.28*h1(id+7.); }`,
    // crumpled and smoothed again
    `void look(vec2 p){ vec2 q=p*1.55; float A=.092,z,w,s; NM=0.; for(int i=0;i<6;i++){ if(i>3&&uTier.x<=0.) break; s=1.1+2.4*float(i); vec2 d=vec2(cos(s),sin(s)); w=dot(q,d)*2.4+1.1*sin(dot(q,d.yx)*1.1+s)+.05*sin(uFlow*.1+s); z=sin(w); SL+=d*A*z/(abs(z)+.15); NM+=A*110.*cos(w); LU+=.34*A/.092*bump(z-.10*sign(cos(w)),.09)*sign(cos(w)); A*=i>2?.62*uTier.x:.68; q=q*1.62+1.7; } NM+=22.*sin(p.y*1.1+p.x*.8); float k=mix(.62,1.,smoothstep(.35,1.05,length(vE))); SL*=k; NM*=k; }`,      // close by one patch fills the view, and a step to the side would swap orange for blue: there they are less far apart
    // rose windows
    `void petal(float a,float n,float r1,float dr,float r,float id,inout float in_,inout vec4 P){ if(P.x>0.) return; float f=a*n+id*.37,k=floor(f); f-=k+.5; float A=r1-dr*4.*f*f; if(r<A){ P=vec4(id,f,k,A); } else in_=A; }
void look(vec2 p){ float row=floor(p.y/.47); vec2 z=vec2(.54,.47),g=vec2(p.x/z.x+.5*mod(row,2.),p.y/z.y),i=floor(g),q=(g-i-.5)*z-(vec2(h1(i),h1(i+4.))-.5)*.05; float R=.155+.085*h1(i+2.),r=length(q)/R,a=atan(q.y,q.x)/TAU+h1(i+6.),px=max(PX.x,PX.y)/R; vec2 u=q/max(length(q),1e-4),t=vec2(-u.y,u.x);
  // four crowns of petals, the inner ones over the outer ones. P: which crown, where across the petal, which petal, how far it reaches
  vec4 P=vec4(0.); float in_=0.; petal(a,1.,.17,0.,r,1.,in_,P); petal(a,7.,.47,.13,r,2.,in_,P); petal(a,11.,.76,.13,r,3.,in_,P); petal(a,16.,1.04,.11,r,4.,in_,P); vec2 flat_=.022*vec2(sin(p.x*6.+2.*sin(p.y*3.)),sin(p.y*5.+p.x*2.)); float N0=20.*sin(p.y*1.3+p.x*.9+uFlow*.1);
  if(P.x<.5){ SL=flat_; NM=N0; float e=(r-in_); SE=line(e*R,.0016,px*R)*.7; LU=.62+.30*smoothstep(0.,.16,e); return; }
  float n=P.x<1.5?1.:P.x<2.5?7.:P.x<3.5?11.:16.,e=P.w-r,l=P.x<1.5?1.:(.5-abs(P.y))*TAU/n*r,m=smoothstep(0.,px*1.5,min(e,l)),from=r-in_;
  SL=P.x<1.5?u*r*1.1:(t*P.y*.42+u*(.17-.30*smoothstep(0.,.32,from)))*m; NM=(P.x-2.5)*24.+(h1(i+11.)-.5)*50.+(h1(vec2(P.z,P.x)+i)-.5)*30.*m-16.*from; SE=max(line(e*R,.0014,px*R),line(l*R,.0008,px*R)*.8); LU=mix(.52,1.12,smoothstep(0.,.20,P.x<1.5?.2:from)); }`,
    // nothing on the wall at all: the light of a church window lies there and wanders with the sun
    `vec2 hx2(vec2 p,float n){ return vec2(h1(p+n),h1(p+n+17.)); }
vec4 glass(vec2 q,vec2 z,float n,float sf,float mv){ vec2 g=q/z,i=floor(g),f=abs(g-i-.5); vec2 e=(.5-f)*z; float m=smoothstep(0.,sf,min(e.x,e.y)),di=(g.x-i.x)-(g.y-i.y),s=step(0.,di)*step(.45,h1(i+n+3.)); m*=mix(1.,smoothstep(0.,sf,abs(di)*z.x*.6),step(.45,h1(i+n+3.))); float lc=458.+190.*h1(i+n+s*5.)+34.*(g.x-i.x-.5)+26.*(g.y-i.y)+mv; vec4 c=texture(tFilm,vec2((lc-340.)/440.,.75)); c.rgb*=c.rgb; return vec4(max(mix(vec3(dot(c.rgb,vec3(.3,.5,.2))),c.rgb,1.3),0.),m); }
void look(vec2 p){ }`
  ];
  const SUN = `float d0=uFlow*.0007; vec2 q=vec2(p.x+.34*p.y+d0,p.y*.94-.2*d0),z=q*.86+vec2(.13,.37)+d0*1.7; vec4 a=glass(q,vec2(.34,.42),2.,.030,60.*h-75.*k),b=glass(z,vec2(.58,.31),40.,.075,0.);
  // one pool of light in the middle of every wall, others beside it
  float mid=vA.z<.5?abs(vU.y)*vA.x+abs(vU.x)*vA.y:0.,pool=.5+.5*cos((p.x-mid)*2.05+.7*sin(p.y*.9+.4)-.5+(vSeed-.5)*1.3); pool=smoothstep(.10,.86,pool)*smoothstep(-.1,.5,p.y+(vA.z>.5?9.:0.)); vec3 L=a.rgb*mix(vec3(1.),b.rgb,.62)*a.w*mix(.55,1.,b.w)*pool*(1.+.30*h)*(1.-.55*k*k);      // a finger throws a shadow with a coloured hem
  vec3 C=L*.30*(sLum*.96+.1); float al=.42*a.w*pool*clamp(1.-1.8*(uKeep-.30),.5,1.3); vec3 wall=vec3(.060,.030,.105)*(.45+.55*smoothstep(-.2,.9,vW.y/.30*.5+.5))*vK.w; C=mix(C,wall+L*.42,sVoid); al=mix(al,1.,sVoid); C=pow(max(C,0.),vec3(.4545)); o=vec4(C,al)*w;`;

  const make = (i) => { const roll = { value: new THREE.Vector2(1, 1) }, m = raw(VERT, FRAG.replace('LOOK_', () => WAYS[i]).replace('SHADE_', () => (i === 5 ? SUN : SHADE)), { ...over, depthTest: true, depthWrite: false, side: THREE.DoubleSide }, { ...shell.U, ...own, uRoll: roll }); return { m, roll }; };
  const skins = LOOKS.map(() => null), good = new Uint8Array(6);      // good: its program is made
  const film = [0, 1].map((i) => { const o = new THREE.Mesh(shell.geo); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 0.85 + i * 0.001; o.visible = false; group.add(o); return o; });      // 0: what was there, 1: what is there or comes

  // ═══════════════════════════════════════════════════════════════ 🎞️ a frame ═══
  let look = 0, next = -1, roll = 1, sunny = false, cost = 0, flow = 0, speed = 1, rest = false, tier = 0, dropped = -9, clock = 0, dead = false, words = null, keep = clamp(+(store.get('film') ?? 0.5) || 0);
  const mid = new THREE.Vector3(), keepOf = (v) => (v < 0.5 ? mix(0.12, 0.30, v * 2) : mix(0.30, 0.55, v * 2 - 1));
  const wear = (o, i) => { o.material = skins[i].m; };
  function show(i, now = false) {
    i = clamp(i | 0, 0, 5); rest = false; if (!skins[i]) skins[i] = make(i);
    if (now) { look = i; next = -1; roll = 1; wear(film[1], i); return; }
    if (i === look && next < 0) return; next = i; if (!good[i]) ready(i).catch(() => {});      // one that this device cannot make: the old one stays
  }
  /** One program beside the running picture. The driver works on a thread of its own, we only ask now and then */
  const jobs = [];
  const ready = (i) => jobs[i] || (jobs[i] = (async () => { if (!skins[i]) skins[i] = make(i); const m = skins[i].m, gl = renderer.getContext(); try { await renderer.compileAsync(new THREE.Mesh(shell.geo, m), kit.camera); } catch { /* then it is made at the first draw */ } if (dead) return; const P = renderer.properties.get(m).currentProgram; if (P && P.program && !gl.getProgramParameter(P.program, gl.LINK_STATUS) && !gl.isContextLost()) { if (next === i) next = -1; throw Error('film: ' + LOOKS[i].word + ' does not run here'); } good[i] = 1; })());

  function step(F) {
    const began = performance.now(), dt = F.dt; clock += dt; for (const o of film) if (o.geometry !== shell.geo) o.geometry = shell.geo;
    // a lower rung at once, a higher one only after two quiet seconds; and what comes or goes with it does so in a second, not in a frame
    const T = clamp(F.tier | 0, 0, 3); if (T < tier) { tier = T; dropped = clock; } else if (T > tier && clock - dropped > 2) { tier = T; dropped = clock; }
    const q = own.uTier.value; q.x = clamp(q.x + (tier > 0 ? dt : -dt)); q.y = clamp(q.y + (tier > 1 ? dt : -dt)); q.z = clamp(q.z + (tier > 2 ? dt : -dt));
    // over a white wall in a sunny room the film is a big step down in brightness. So it takes its time to come, 1.4 seconds, and goes evenly in the .7 it is given
    { const w = own.uW.value, there = 0.5 - Math.sin(Math.asin(clamp(1 - 2 * F.w, -1, 1)) / 3), goes = there < w.x, k = goes ? 0 : 1; w.y = w.x <= 0 || w.x >= 1 ? k : ease(w.y, k, dt, 0.12); w.x = goes ? there : Math.min(there, w.x + dt / 1.4); }
    own.uKeep.value = ease(own.uKeep.value, keepOf(keep), dt, 0.15);
    // the colours crawl a little by themselves, unless somebody wants it quiet. Any touch wakes them again after a Stop
    if (rest && F.touches && F.touches.length) rest = false; speed = ease(speed, rest || F.calm ? 0 : 1, dt, 0.16); flow += dt * speed; own.uFlow.value = flow;
    // the middle of the room, for the lamps in the mirror: they stand in the room and do not run along with whoever looks
    { let n = 0; mid.set(0, 0, 0); const L = shell.list; for (let i = 0; i < shell.n; i++) { const s = L[i]; if (s.kind !== 'wall') continue; const e = s.m.elements; mid.x += e[12]; mid.y += e[13]; mid.z += e[14]; n++; } if (n) { mid.multiplyScalar(1 / n); if (own.uMid.seen) own.uMid.value.lerp(mid, 1 - Math.exp(-dt / 1.5)); else { own.uMid.seen = true; own.uMid.value.copy(mid); } } }
    if (next >= 0 && good[next] && roll >= 1) { if (next !== look) { sunny = next === 5 || look === 5; wear(film[0], look); wear(film[1], next); look = next; roll = 0; } next = -1; }
    if (roll < 1) { roll = Math.min(1, roll + dt / (sunny ? 1.4 : 0.8)); film[0].visible = roll < 1; const k = roll; skins[look].roll.value.set(k, 1); film[0].material.uniforms.uRoll.value.set(k, -1); } else film[0].visible = false;
    film[1].visible = !!skins[look] && F.w > 0; if (roll >= 1 && skins[look]) skins[look].roll.value.set(1, 1); cost = ease(cost, performance.now() - began, dt, 0.5);
  }

  async function warm() {
    let from = performance.now(); const breath = async () => { if (performance.now() - from > 8) { await new Promise((r) => setTimeout(r)); from = performance.now(); } };
    if (!own.tRoom.value) { cube = await paint(breath); if (dead) return; renderer.initTexture(own.tFilm.value); await breath(); renderer.initTexture(cube); own.tRoom.value = cube; await breath(); }
    await ready(look); wear(film[1], look);
    // the others once the picture stands, one after another
    setTimeout(async () => { for (let i = 0; i < 6 && !dead; i++) if (!good[i]) { await ready(i).catch((e) => console.warn('[sensorium]', e.message)); await new Promise((r) => setTimeout(r, 250)); } }, 900);
  }
  const hush = () => { rest = true; };
  function free() { dead = true; for (const s of skins) if (s) s.m.dispose(); own.tFilm.value.dispose(); if (cube) { cube.dispose(); for (const t of cube.images) t.dispose(); } group.clear(); own.tRoom.value = null; }
  const rows = () => words || (words = [{ t: 'slide', id: 'film-room', word: 'Room shows', hue: '#B04BFF', get: () => keep, set: (v, done) => { keep = clamp(+v || 0); if (done !== false) store.set('film', keep); } }]);

  return { group, LOOKS, show, get look() { return next >= 0 ? next : look; }, step, warm, hush, end: hush, free, rows, note: () => '', get tris() { const x = shell.geo.index, n = x ? Math.min(shell.geo.drawRange.count, x.count) / 3 : 0; return n * ((film[0].visible ? 1 : 0) + (film[1].visible ? 1 : 0)); }, get draws() { return (film[0].visible ? 1 : 0) + (film[1].visible ? 1 : 0); }, get mb() { return (256 * 2 * 4 + (cube ? SIDE * SIDE * 4 * 6 * 4 / 3 : 0)) / 1048576; }, get cost() { return cost; }, bench: { own, skins, good, film, get tier() { return tier; }, get roll() { return roll; }, set keep(v) { keep = v; own.uKeep.value = keepOf(v); } } };
}
