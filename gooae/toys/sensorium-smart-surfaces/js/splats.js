/** 🎨 Splats: the room as soft blots of paint, and one's own scan standing in it.
 *
 *  makeSplats(kit) -> { group, LOOKS, look, show(i, now), step(F), warm(), hush(), end(), free(), rows(), note(), open(file, at), scan, tris, draws, mb, cost, bench }      as in DESIGN 3.4 and 6
 *      open(File, at | null) -> Promise<bool>      at = { s, x, z } where it was dropped. The file is read here, in a worker, and goes nowhere: not to a server, not to a store, not to the others in the room
 *  What has come to that (the page has to call it, or the scan can be seen but not be moved):
 *      hands(dt, t, play)              in the part of the frame where hands are given away, after `carry`: a scan that is held has to say so before the gestures are read. If nobody calls it, step() does, only too late for them
 *      mine[i], grips[i]               this hand has the scan; it is shut round it, so it is no fist
 *      point(phase, id, o, d, p)       a mouse or a finger, like the other parts: true = taken. Offered last, after the blowers. Shift is listened for in here
 *      wheel(o, d, dy) -> bool         the wheel over the scan makes it larger
 *      look 4 is `My scan`; its LOOKS entry has off() -> true while there is none. kit.setBase(3, l), if the page has it, is asked whenever a look changes from in here
 *
 *  Two drawings, which share nothing but the soft ellipse.
 *  The room: under everything lies one thin even coat of colour (`veil`), and on it the blots. Every blot is eight numbers in a texture, sown once, and all that moves is a formula in the vertex shader: nothing is simulated and nothing is read back. No sorting either, because on one plane the order
 *  never changes: large under small, low under high. Only the planes change places, and that is a new list of numbers now and then.
 *  The scan: each splat is a tilted ellipsoid; what an eye sees of it is an ellipse, and that is worked out for each eye by itself. A worker puts them in order, far to near, when the head has moved.
 *  It has a group of its own (`stand`, put into kit.scene in here): a bright scan as large as a room needs longer to go than the .7 s a change of walls gives it, so it fades out by itself after `group` is hidden. hands() is what drives it then. 💀 */
export function makeSplats(kit) {
  const { THREE, renderer, raw, over, U, light, clamp, mix, ss, ease } = kit, S = kit.shell, TAU = Math.PI * 2, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q4 = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4();
  const TIER = [{ n: 9000, layers: 1.6, scan: 60000 }, { n: 16000, layers: 2.2, scan: 100000 }, { n: 36000, layers: 2.6, scan: 220000 }, { n: 90000, layers: 3.2, scan: 800000 }], MOST = light ? 220000 : 800000, MINE = 4, REACH = Math.sqrt(5);
  const group = new THREE.Group(), pal = (t, o) => (kit.pal(t, o), o), dice = (seed) => { let s = seed | 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

  // ═══════════════════════════════════════════════════════════════ 🌀 what the shaders are ═══
  const ROW = 512;      // splats in a row of the texture, two texels each
  /** A blot of the room. A: x, z, slot + how early it may go (0..1), height. B: half length, half width, turn + 10 * tilt in tenths + 100 * shape, colour as one number. */
  const ROOM_V = `${kit.glsl.HEAD}${S.GLSL}
in vec2 position; in uint i; uniform highp sampler2D tD; uniform vec4 uSl[16]; uniform float uBig,uKeep,uFlow,uSway,uW,uPx; uniform int uLook;
flat out vec4 vC; flat out vec4 vK; out vec2 vQ;
void main(){
  int n=int(i); ivec2 at=ivec2((n%${ROW})*2,n/${ROW}); vec4 A=texelFetch(tD,at,0),B=texelFetch(tD,at+ivec2(1,0),0);
  float sl=floor(A.z),rank=A.z-sl,seed=fract(float(n)*.61803399),two=fract(seed*17.31+rank*3.7),shape=floor(B.z*.01),tl=floor((B.z-shape*100.)*.1),an=B.z-shape*100.-tl*10.; int s=int(sl+.5); tl*=.1745;
  vec2 dir=vec2(cos(an),sin(an)),p=A.xy; float h=A.w,L=B.x,W=B.y,spin=0.,lit=1.,alive=sC[s].x*uW;
  // one after the other they come and go, so nothing appears and nothing is missing all at once
  float g=clamp(uSl[s].x*1.7-two*.7,0.,1.); g=g*g*(3.-2.*g)*smoothstep(0.,.08,uKeep*1.08-rank)*uBig;
  if(uLook==0&&shape<.5||uLook==3&&shape<.5){ // 🌊 paint that runs: a stroke swells, slides along its own stream and thins out, and by then its neighbours are there
    float u=fract(uFlow*(uLook==0?.085:.03)*(.7+.6*two)+seed); p+=dir*(u-.5)*L*(uLook==0?2.6:1.4); g*=smoothstep(0.,.24,u)*(1.-smoothstep(.76,1.,u)); }
  else if(uLook==1){ float b=sin(sT*.55+dot(p,vec2(1.7,2.3))+two*.8); h*=1.+.22*b*uSway; tl+=.10*b*uSway*step(.5,shape); }
  else if(uLook==2){ float k=h*h*55.; p+=vec2(sin(sT*.9+p.y*3.+p.x*1.3),cos(sT*.7+p.x*2.6))*k*.030*uSway; }
  // what a hand does: they part before it, along the wall and off it, and lean the way it goes
  vec4 has=sHas[s]; for(int j=0;j<2;j++){ if(float(j)>=has.w) break; int k=int(has.z+.5)+j; vec4 T=sTouch[k],P=sPush[k]; vec2 d=p-T.xy; float r=length(d)+1e-4,q=max(T.z,.55*P.z)*(1.-smoothstep(.02,.16+T.w,r)); vec2 v=P.xy; v*=min(1.,.06/(length(v)*.07+1e-4))*.07;
    p+=(d/r*.052*(.7+.6*two)+v*.7)*q; h+=.040*q*(.35+.65*two); spin+=q*(two-.5)*1.8; tl+=q*.7*two; lit+=.22*q; }
  // a ring lifts them as it passes. A knock throws them up, and each finds home by itself, most of a second and a half later
  for(int j=0;j<3;j++){ if(float(j)>=has.y) break; vec4 R=sRing[int(has.x+.5)+j]; vec2 d=p-R.xy; float r=length(d)+1e-4,x=(r-R.z*1.1)/.085,c=exp(-x*x)*R.w*(1.-R.z/1.8)*smoothstep(0.,.1,R.z); h+=.030*c; lit+=.25*c;
    float hit=smoothstep(.45,.95,R.w)*(1.-smoothstep(.10,.50,r)); if(hit>0.){ float a=max(0.,R.z-r*.22),f=(a/.21)*exp(1.-a/.21)*(1.-smoothstep(1.15,1.65,a)),b=exp(-3.4*a)*sin(a*9.)*(1.-smoothstep(1.,1.6,a)); h+=hit*(.180*f*(.30+.70*two)+.012*max(0.,b)); p+=d/r*hit*(.10*f*(.4+.6*seed)-.012*b); spin+=hit*f*(seed-.5)*5.; tl+=hit*f*two*1.3; lit+=.15*hit*f; } }
  vec3 E=shEye(vec3(A.xy,sl)); float D=length(E); h=min(h,max(min(A.w,.004),D-.42));      // nothing flies in anybody's face
  an+=spin; dir=vec2(cos(an),sin(an)); L*=g*(1.+.03*sPulse+.24*sBeat); W*=g*(1.+.03*sPulse+.16*sBeat); float px=uPx*D*.55,thin=min(1.,L/px)*min(1.,W/px); L=max(L,px); W=max(W,px);
  float ct=cos(tl),st=sin(tl); vec3 a=vec3(dir.x*ct,st,dir.y*ct),b=vec3(-dir.y,0.,dir.x); if(tl>.9){ vec3 c=cross(a,E-vec3(0.,h,0.)); b=mix(b,c/max(length(c),1e-4),smoothstep(.9,1.2,tl)); b/=max(length(b),1e-4); }
  float k=fract(B.w/256.)*256.; vec3 rgb=vec3(k,fract(floor(B.w/256.)/256.)*256.,floor(B.w/65536.))/255.;
  float solid=shape>1.5&&shape<2.5?.12:1.; if(abs(sA[s].z-1.)<.5) alive*=mix((uLook==3?.66:.78),1.,sVoid);      // on a real floor lie real things, and nobody has told us of them: there more of the room comes through
  alive*=thin*(shape>1.5&&shape<2.5?.86+.10*sin(sT*.5+two*TAU)*(1.-sCalm):1.);
  if(alive<.004||g<.02){ gl_Position=vec4(2.,2.,2.,1.); vC=vK=vec4(0.); vQ=vec2(0.); return; }
  vC=vec4(rgb*clamp(.40+.62*sLum,.55,1.12)*min(lit,1.5),alive); vK=vec4(two*TAU,seed*TAU,shape,solid); vQ=position*${REACH.toFixed(5)}; vec3 o=a*vQ.x*L+b*vQ.y*W; if(tl<.9) o.y+=.0008*step(0.,o.y); gl_Position=shAt(vec3(p+o.xz,sl),max(.001,h+o.y)); }`;
  const ROOM_F = `precision mediump float; flat in vec4 vC; flat in vec4 vK; in vec2 vQ; out vec4 o;
void main(){ float r2=dot(vQ,vQ); if(r2>5.) discard; float a; vec3 c=vC.rgb;
  if(vK.z<.5){ // a stroke: firm in the middle, with the marks of the hairs, and lit from one side as thick paint is
    float hair=sin(vQ.y*5.2+vK.x+.7*sin(vQ.x*1.1+vK.y)); a=min(1.,1.55*exp(-.5*r2)-.127); a*=1.-.22*(1.-a)*(1.+hair); c*=1.+.13*hair+.17*vQ.y; }
  else if(vK.z<1.5){ // a petal: narrow where it is held, wide and light at its end
    float y=vQ.y*(1.36-.24*vQ.x); r2=vQ.x*vQ.x+y*y; a=clamp(2.3*exp(-.62*r2)-.103,0.,1.); a*=a*(1.8-.8*a); float t=smoothstep(-1.9,1.5,vQ.x); c*=.30+.86*t+.10*exp(-y*y*22.)*(1.-t); }
  else if(vK.z<2.5){ a=exp(-1.5*r2)+.30*exp(-.55*r2)-.019; c=mix(c,vec3(1.,.95,.98),.75*exp(-3.*r2)); }      // a star
  else if(vK.z<3.5){ a=exp(-.5*r2)-.082; a*=1.05; }      // a cloud
  else { a=min(1.,1.9*exp(-.5*r2)-.156); c*=.80+.24*vQ.x/${REACH.toFixed(2)}+.20*exp(-vQ.y*vQ.y*1.6); }      // a blade: round, with a wet light down its middle
  a*=vC.a; o=vec4(c*a,a*vK.w); }`;
  /** What lies under them: one thin even coat, darker than anything on it. Large soft splats would need five layers to look even, this needs one. */
  const VEIL_V = `${kit.glsl.HEAD}${S.GLSL} in vec3 position; uniform vec4 uMix; uniform float uW,uCoat; flat out vec4 vA; out vec3 vP; void main(){ int s=int(position.z+.5); float g=uCoat; vA=vec4(sC[s].x*uW*g*(sA[s].z>4.5?.6:abs(sA[s].z-1.)<.5?mix((.62-.17*uMix.w),1.,sVoid):1.),sB[s].z,clamp(.40+.62*sLum,.55,1.12),sA[s].z); vP=(sMat[s]*vec4(position.x,0.,position.y,1.)).xyz; gl_Position=g<.004?vec4(2.,2.,2.,1.):shAt(position,.0006); }`;
  const VEIL_F = `precision highp float; ${kit.glsl.PAL} flat in vec4 vA; in vec3 vP; uniform vec4 uMix; uniform float sT,sCalm,sVoid; out vec4 o;
void main(){ vec3 p=vP; float f=sin(1.75*p.x+1.2*sin(1.35*p.y+.6*p.z)+.3)+sin(1.95*p.z-1.2*sin(1.1*p.x+.9*p.y)+2.1)+sin(2.15*p.y+1.1*sin(1.5*p.x-1.2*p.z)+4.),q=sin(4.3*p.x+2.1*sin(3.1*p.y-1.7*p.z))*sin(4.7*p.z-1.9*sin(3.7*p.x+2.3*p.y)+1.1); vec4 k=vec4(0.);      // from one look to the next it changes its colour and never opens: a white wall behind it would be a flash
  if(uMix.x>0.){ vec3 c=mix(vec3(.30,.0,.80),pal(f*.27),.60)*.62; k+=vec4(c,1.)*.56*uMix.x; }
  if(uMix.y>0.){ float w=.5+.5*sin(f*1.5+q*.6); vec3 c=mix(vec3(.36,.0,.72),pal(f*.16+.24),.22+.30*w)*(.62-.10*w); k+=vec4(c,1.)*(.58+.12*w)*uMix.y; }
  if(uMix.z>0.){ float up=smoothstep(.2,1.9,p.y),s=.5+.5*sin(f*1.3+q*.5+sT*.12*(1.-sCalm)); vec3 c=mix(vec3(.42,.0,.52),mix(vec3(.0,.26,.85),vec3(.26,.0,.90),s),up)*.60; c+=vec3(.0,.12,.12)*s*s*up; k+=vec4(c,1.)*(.66+.05*q*(1.-up))*uMix.z; }
  if(uMix.w>0.){ vec3 c=mix(vec3(.16,.0,.56),pal(f*.17+.85),.16+.10*q)*.52; k+=vec4(c,1.)*.66*uMix.w; }
  o=vec4(k.rgb*vA.z*mix(.86,.34,sVoid),k.a*mix(1.12,1.,sVoid))*vA.x; }`;      // a white wall through a thin coat is candy: rather deep, and a quarter of the room still comes through      // over a real wall it has to colour what comes through, alone it only has to be deep
  /** One splat of the scan. Its place and colour in the first texel, its covariance as six half floats in the second. */
  const COV = 131072;      // sizes squared are tiny numbers, and a half float has no room for them
  const SCAN_V = `precision highp float; precision highp int; precision highp usampler2D;
in vec2 position; in uint i; uniform mat4 viewMatrix,projectionMatrix,uM; uniform usampler2D tS; uniform float uN,uA,uCome,uPx,uHum; uniform vec4 uTip[4]; flat out vec4 vC; out vec2 vQ;
void main(){
  int n=int(i); ivec2 at=ivec2((n&1023)*2,n>>10); uvec4 A=texelFetch(tS,at,0),B=texelFetch(tS,at+ivec2(1,0),0); vec4 c=vec4(uvec4(A.w,A.w>>8,A.w>>16,A.w>>24)&255u)/255.; vec3 p=uintBitsToFloat(A.xyz); float seed=fract(float(n)*.61803399),two=fract(seed*31.7);
  gl_Position=vec4(2.,2.,2.,1.); vC=vec4(0.); vQ=vec2(0.);
  // it comes as a small whirl of blots that settle, each in its own time
  float g=clamp(uCome*1.9-seed*.9,0.,1.),far=1.-g; far*=far*far; if(g<=0.) return; float w=far*(2.2+2.*two),cw=cos(w),sw=sin(w); p=mix(p,vec3(p.x*cw-p.z*sw,p.y+.10*(two-.3),p.x*sw+p.z*cw)*(1.+.55*two),step(1e-4,far)*smoothstep(0.,.6,far)); float size=mix(1.,.45,far);
  float most=smoothstep(0.,.06,1.-float(n)/uN); c.a*=g*most; if(c.a<.02) return;
  // uA is how solid each of them is, see solid(). The first three hundredths of it are not given to all but to more and more of them: the screen knows no step as small as a thousandth
  float seen=max(uA,.03); if(uA<.03&&fract(float(n)*.75487767)*.03>=uA) return;
  vec3 W=(uM*vec4(p,1.)).xyz; for(int j=0;j<4;j++){ vec4 T=uTip[j]; if(T.w==0.) continue; vec3 d=W-T.xyz; float r=length(d)+1e-4,q=T.w*(1.-smoothstep(.02,.15,r)); W+=d/r*q*.058*(.6+.8*two); size*=1.-.25*abs(q); }
  vec3 v=(viewMatrix*vec4(W,1.)).xyz; float D=length(v),z=-v.z; c.a*=smoothstep(.35,.5,D); if(z<.03||c.a<.02) return;
  vec2 s0=unpackHalf2x16(B.x),s1=unpackHalf2x16(B.y),s2=unpackHalf2x16(B.z); mat3 M=mat3(viewMatrix)*mat3(uM); M=M*mat3(s0.x,s0.y,s1.x,s0.y,s1.y,s2.x,s1.x,s2.x,s2.y)*transpose(M);
  float iz=1./z,k=size*size*iz*iz*${(1 / COV).toExponential(6)}; vec2 t=v.xy*iz; vec3 jx=vec3(1.,0.,t.x),jy=vec3(0.,1.,t.y),mx=M*jx,my=M*jy; float a=dot(jx,mx)*k,b=dot(jy,mx)*k,d=dot(jy,my)*k;
  // what is smaller than a dot of the screen becomes one, and as much fainter: left out it would leave holes, left alone it would glitter
  float dot_=.32*uPx*uPx,was=max(a*d-b*b,1e-20); a+=dot_; d+=dot_; float now=a*d-b*b; c.a*=clamp(sqrt(was/now)*1.35,0.,1.); if(c.a<.02) return;
  float m=.5*(a+d),e=sqrt(max(0.,.25*(a-d)*(a-d)+b*b)),l1=m+e,l2=max(m-e,dot_*.7); vec2 x=abs(b)>1e-12?normalize(vec2(b,l1-a)):a>=d?vec2(1.,0.):vec2(0.,1.); float cap=.35*2./projectionMatrix[1][1]*.5; vec2 r=min(sqrt(vec2(l1,l2)*5.),vec2(cap));
  vec4 q=projectionMatrix*vec4(v,1.); if(any(greaterThan(abs(q.xy),vec2(q.w*1.1)+r.x*max(projectionMatrix[0][0],projectionMatrix[1][1])*q.w))) return; q.xy+=(x*position.x*r.x+vec2(-x.y,x.x)*position.y*r.y)*vec2(projectionMatrix[0][0],projectionMatrix[1][1])*q.w; gl_Position=q; vC=vec4(c.rgb*(1.+.05*uHum),c.a*seen); vQ=position; }`;
  /** Over a real room a scan of life size hides everything one could fall over. So round the feet the finished picture of it is made half as strong: what is drawn is multiplied, colour and cover alike, and the real floor comes through. */
  // It lies on every known surface, because a table hides the floor behind it, and how strong it is goes by where the line of sight would meet the floor: so it runs on over table and seat without an edge, and toys standing before them stay whole.
  const WELL_V = `${kit.glsl.HEAD}${S.GLSL} in vec3 position; uniform vec4 uFoot; out vec3 vD; flat out float vA; void main(){ int s=int(position.z+.5); vA=sC[s].x; vD=(sMat[s]*vec4(position.x,0.,position.y,1.)).xyz-uFoot.xyz; gl_Position=abs(sA[s].z-2.)<.5?vec4(2.,2.,2.,1.):shAt(position,.003); }`;
  const WELL_F = `precision highp float; in vec3 vD; flat in float vA; uniform vec4 uFoot; uniform float uDeep; out vec4 o; void main(){ float k=uDeep*vA*(1.-smoothstep(1.9,3.3,length(vD.xz)/max(.02,-vD.y)*uFoot.w)); if(k<.004) discard; o=vec4(0.,0.,0.,1.-k); }`;
  const SCAN_F = `precision mediump float; flat in vec4 vC; in vec2 vQ; out vec4 o; void main(){ float r2=dot(vQ,vQ); if(r2>1.) discard; float a=(exp(-2.5*r2)-.082)*1.0894*vC.a; o=vec4(vC.rgb*a,a); }`;

  // ═══════════════════════════════════════════════════════════════ 🌱 sowing ═══
  /** A slow landscape of hills that goes through the whole room. Paint runs along its contour lines, so a stream goes on from one wall to the next, and round every hill there is a whirl. */
  const hills = (x, y, z) => Math.sin(1.75 * x + 1.2 * Math.sin(1.35 * y + 0.6 * z) + 0.3) + Math.sin(1.95 * z - 1.2 * Math.sin(1.1 * x + 0.9 * y) + 2.1) + Math.sin(2.15 * y + 1.1 * Math.sin(1.5 * x - 1.2 * z) + 4), small = (x, y, z) => Math.sin(4.3 * x + 2.1 * Math.sin(3.1 * y - 1.7 * z)) * Math.sin(4.7 * z - 1.9 * Math.sin(3.7 * x + 2.3 * y) + 1.1) * 0.6 + 0.4 * Math.sin(5.9 * y + 1.7 * Math.sin(4.1 * z + x));
  const deep = [0.075, 0.018, 0.13], sea = [0.015, 0.06, 0.13], gold = [1, 0.42, 0.20], rose = [1, 0.10, 0.55], cyan = [0.02, 0.80, 1], violet = [0.42, 0.08, 1], C = [0, 0, 0], C2 = [0, 0, 0];
  const lerp3 = (a, b, k, o) => { o[0] = a[0] + (b[0] - a[0]) * k; o[1] = a[1] + (b[1] - a[1]) * k; o[2] = a[2] + (b[2] - a[2]) * k; return o; };
  /** How much wall one splat covers on the average, in m2, when the size is 1: with it the number of layers comes out the same in a cupboard and in a hall. Measured, not worked out: every look says for itself how many small ones it throws in.
   *  One layer more is the veil, which every look has. */
  const FEW = [0.8, 0.5, 1, 1];      // flowers want to be large, and strokes a little: so fewer of them
  const CELL = [0.0070, 0.0050, 0.0023, 0.0165];

  const wind = (f, q) => 0.5 + 0.5 * Math.sin(f * 1.5 + q), tone = (x, y, z) => hills(x * 0.8 + 3, y * 0.8, z * 0.8) * 0.16 + 0.24;
  const netA = (x, y, z) => Math.sin(2.6 * x + 1.9 * Math.sin(2.1 * y + 1.7 * z)) + Math.sin(2.9 * z - 1.6 * Math.sin(2.3 * x - 1.4 * y)), netB = (x, y, z) => Math.sin(5.1 * x - 1.4 * Math.sin(3.7 * z + 2 * y)) + Math.sin(4.7 * y + 5.3 * z + 1.8 * Math.sin(3.1 * x));
  /** Where on a wall there is the most room for a whirl: no door in it, no border through it. */
  function whirlOf(p) { const size = Math.min(1.35, Math.min(p.hx, p.hz) * 0.95); let best = -1, out = null; for (let i = 0; i < 15; i++) { const x = (i % 5 - 2) * 0.3 * p.hx, z = ((i / 5 | 0) - 1) * 0.28 * p.hz; let n = 0; for (let k = 0; k < 24; k++) { const w = k / 24 * TAU * 3, r = size * (0.35 + 0.65 * k / 24); if (inside(p, x + Math.cos(w) * r, z + Math.sin(w) * r / 1.3)) n++; } n += ((p.id * 7 + i * 5) % 11) * 0.12; if (n > best) { best = n; out = { x, z, r: size }; } } return out; }
  /** What a surface looks like to whoever sows on it: its triangles (so a door leaves its place free), its size and which way is down. */
  function plots() {
    const g = S.geo, I = g.index, P = g.attributes.position, many = Math.min(I ? I.count : 0, g.drawRange.count), by = new Map(), out = [];
    for (let i = 0; i + 2 < many; i += 3) { const a = I.array[i] * 3, b = I.array[i + 1] * 3, c = I.array[i + 2] * 3, slot = P.array[a + 2] | 0; let t = by.get(slot); if (!t) by.set(slot, t = []); t.push(P.array[a], P.array[a + 1], P.array[b], P.array[b + 1], P.array[c], P.array[c + 1]); }
    let all = 0, sum = V3(), w = 0, top = 2.6;
    for (let i = 0; i < S.n; i++) { const s = S.list[i], T = by.get(s.slot); if (!T) continue; let area = 0, key = 0; for (let k = 0; k < T.length; k += 6) area += Math.abs((T[k + 2] - T[k]) * (T[k + 5] - T[k + 1]) - (T[k + 4] - T[k]) * (T[k + 3] - T[k + 1])) / 2; for (let k = 0; k < T.length; k++) key = (key * 33 + Math.round(T[k] * 250) + 7919) % 2147483647; if (area < 1e-4) continue;
      const e = s.m.elements, l = Math.hypot(e[1], e[9]), up = e[5], glass = s.kind === 'window' || s.kind === 'screen', p = { s, slot: s.slot, id: s.id, T: Float32Array.from(T), area, key, e: Float32Array.from(e), poly: s.poly, hx: s.hx, hz: s.hz, wall: l > 0.5, floor: up > 0.7, ceil: up < -0.7, low: s.kind === 'floor', dx: l > 0.25 ? -e[1] / l : 0, dz: l > 0.25 ? -e[9] / l : 1, share: area * (glass ? 0.45 : 1), last: 0, off: 0, n: 0 };
      if (s.kind === 'floor') { sum.x += e[12] * area; sum.z += e[14] * area; sum.y += e[13] * area; w += area; } if (p.ceil) top = e[13]; all += p.share; out.push(p); }
    if (w) sum.divideScalar(w); else if (out.length) { for (const p of out) sum.add(V3(p.e[12], 0, p.e[14])); sum.divideScalar(out.length); } sum.y += Math.min(2, top * 0.6); return { list: out, all, mid: sum };
  }
  const inside = (p, x, z) => { const T = p.T, n = T.length; for (let c = 0; c < n; c += 6) { const k = (p.last + c) % n, ax = T[k], az = T[k + 1], bx = T[k + 2], bz = T[k + 3], cx = T[k + 4], cz = T[k + 5], a = (bx - ax) * (z - az) - (bz - az) * (x - ax), b = (cx - bx) * (z - bz) - (cz - bz) * (x - bx), d = (ax - cx) * (z - cz) - (az - cz) * (x - cx); if (a >= 0 && b >= 0 && d >= 0 || a <= 0 && b <= 0 && d <= 0) { p.last = k; return true; } } return false; };
  const rim = (P, x, z) => { let d = 1e9; for (let i = 0, n = P.length, j = n - 2; i < n; j = i, i += 2) { const ex = P[i] - P[j], ez = P[i + 1] - P[j + 1], t = clamp(((x - P[j]) * ex + (z - P[j + 1]) * ez) / (ex * ex + ez * ez || 1)), qx = P[j] + ex * t - x, qz = P[j + 1] + ez * t - z; d = Math.min(d, qx * qx + qz * qz); } return Math.sqrt(d); };

  /** A whole room of splats, a little at a time: whoever runs this stops it when the time of the frame is used up. The same surface gets the same splats every time, so a wall that did not change does not blink when another one is found. */
  function* sow(look, tier) {
    const rev = S.rev, T = TIER[tier], land = plots(), { list, all, mid } = land; if (!list.length) return null;
    const step = Math.pow(1.1, Math.ceil(Math.log(all) / Math.log(1.1) - 1e-6)), per = T.n * FEW[look] / Math.max(step, 1.5), z = clamp(Math.sqrt((T.layers - (tier ? 0.9 : 0.65)) / (per * CELL[look])), 0.25, 3.2); let N = 0; for (const p of list) { p.off = N; p.n = Math.max(6, Math.round(per * p.share)); N += p.n; }
    const rows = Math.ceil(N / ROW), data = new Float32Array(rows * ROW * 8), tmp = new Float32Array(Math.max(...list.map((p) => p.n)) * 8), bin = new Uint8Array(tmp.length / 8), count = new Uint32Array(65); let cover = 0;
    for (const p of list) {
      const r = dice(p.id * 7919 + look * 31337 + 5), e = p.e, ox = r(), oz = r(); let n = 0, tries = 0, wx = 0, wy = 0, wz = 0, edge = 0, x = 0, zz = 0;
      const put = (dx, dz, h, len, wid, turn, tilt, c, k, shape, layer) => { if (n >= p.n) return; const o = n * 8; tmp[o] = x + dx; tmp[o + 1] = zz + dz; tmp[o + 2] = p.slot; tmp[o + 3] = h; tmp[o + 4] = len; tmp[o + 5] = wid; tmp[o + 6] = ((turn % TAU) + TAU) % TAU + 10 * Math.round(clamp(tilt / 0.1745, 0, 9)) + 100 * shape; tmp[o + 7] = Math.round(clamp(c[0] * k) * 255) + 256 * Math.round(clamp(c[1] * k) * 255) + 65536 * Math.round(clamp(c[2] * k) * 255); bin[n] = clamp(Math.round(layer * 16 + Math.min(12, h * 90) + 3 - Math.min(3, wid * 60)), 0, 63); cover += 20 * len * wid; n++; };
      // where the stream runs here, as a turn in the plane
      const along = () => { const q = 0.02, f = hills(wx, wy, wz), gx = (hills(wx + q, wy, wz) - f) / q, gy = (hills(wx, wy + q, wz) - f) / q, gz = (hills(wx, wy, wz + q) - f) / q, a = gx * e[0] + gy * e[1] + gz * e[2], b = gx * e[8] + gy * e[9] + gz * e[10]; along.f = f; along.g = Math.hypot(a, b); return Math.atan2(a, -b); };
      const eddy = look === 3 && (p.wall && p.area > 2 || p.ceil) ? whirlOf(p) : null;
      while (n < p.n && tries < p.n * 60 + 400) {
        const j = tries++; x = (((ox + j * 0.7548776662466927) % 1) * 2 - 1) * p.hx; zz = (((oz + j * 0.5698402909980532) % 1) * 2 - 1) * p.hz; const a = r(), b = r(), c = r(), d = r(); if ((j & 63) === 63) yield; if (!inside(p, x, zz)) continue;
        wx = e[0] * x + e[8] * zz + e[12]; wy = e[1] * x + e[9] * zz + e[13]; wz = e[2] * x + e[10] * zz + e[14]; edge = rim(p.poly, x, zz);
        const near = Math.min(1, (edge + 0.012) / (0.085 * z));      // at a border everything becomes small, so a table has an edge and a corner is a corner
        if (look === 0) {      // 🌊 STROKES
          const turn = along() + (c - 0.5) * 0.30, f = along.f, still = 1 - ss(0, 0.9, along.g), t = f * 0.27 + 0.06 * small(wx, wy, wz) + 0.03 * (d - 0.5), l = 1 - 0.35 * still; pal(t, C);
          if (a < 0.16) { lerp3(deep, C, 0.24 + 0.26 * b, C2); put(0, 0, 0.001 + 0.004 * b, 0.060 * z * near * l, 0.0225 * z * near, turn, 0, C2, 1, 0, 0); }
          else if (a < 0.68) { const k = 0.60 + 0.40 * ss(-0.9, 0.9, Math.sin(f * 9 + 2 * small(wz, wx, wy))) - 0.12 * b; put(0, 0, 0.005 + 0.009 * b, (0.036 + 0.018 * d) * z * near * l, (0.0075 + 0.004 * c) * z * near, turn, 0, C, k, 0, 1); }
          else { const o = d < 0.42 ? gold : d < 0.62 ? cyan : d < 0.82 ? rose : C; lerp3(C, o, 0.78, C2); if (d > 0.93) lerp3(C2, [1, 0.86, 0.80], 0.55, C2); put(0, 0, 0.012 + 0.014 * b, (0.017 + 0.013 * c) * z * near * l, (0.0036 + 0.0022 * b) * z * near, turn + (c - 0.5) * 0.2, 0, C2, 0.86 + 0.14 * b, 0, 2); }
        } else if (look === 1) {      // 🌸 PETALS
          const drift = wind(hills(wx, wy, wz), small(wx, wy, wz)); pal(tone(wx, wy, wz) + 0.05 * (c - 0.5), C);
          if (a < 0.115 * (0.04 + drift * drift) && near > 0.5) {      // a flower: two wreaths and a heart
            const R = (0.022 + 0.034 * b * b) * Math.pow(z, 0.7) * near, tilt0 = c * TAU, five = 5 + (d * 3 | 0), hi = 0.006 + 0.007 * b; lerp3(C, rose, 0.25, C2); for (let q = 0; q < five; q++) { const w = tilt0 + q / five * TAU + (r() - 0.5) * 0.16, m = 0.92 + 0.16 * r(); put(Math.cos(w) * R * m, Math.sin(w) * R * m, hi, R * 0.53, R * 0.44, w, 0.26, C2, 0.62 + 0.22 * r(), 1, 1); }
            lerp3(C, b < 0.5 ? gold : rose, 0.50, C2); for (let q = 0; q < five; q++) { const w = tilt0 + (q + 0.5) / five * TAU; put(Math.cos(w) * R * 0.52, Math.sin(w) * R * 0.52, hi + 0.010, R * 0.36, R * 0.28, w, 0.62, C2, 0.92, 1, 2); } put(0, 0, hi + 0.013, R * 0.17, R * 0.17, 0, 0, gold, 1, 4, 3); }
          else if (a > 0.94 - 0.60 * drift) { const o = d > 0.90 ? cyan : d > 0.72 ? gold : C; lerp3(C, o, 0.7, C2); put(0, 0, 0.004 + 0.024 * b * b, (0.0165 + 0.012 * c) * z * near, (0.0120 + 0.008 * c) * z * near, d * 37, 0.12 + 0.5 * b, C2, 0.55 + 0.45 * b, 1, 1); }
        } else if (look === 2) {      // 🪸 REEF
          const high = wy - (p.low ? wy : mid.y - 1.5), bed = p.low || p.floor, foot = p.wall ? 1 - ss(0.12, 0.62, high) : 0, nook = bed ? 0.10 + 0.90 * (1 - ss(0.10, p.low ? 0.70 : 0.28, edge)) : foot, f = hills(wx, wy, wz), q = small(wx, wy, wz);
          if (nook > 0.03 && near > 0.35 && a < 0.30 * nook * ss(-0.55, 0.35, q)) {      // a plant: ribs that rise from one root, as a fan, a tuft or fingers
            const kind = (f * 0.31 + 3 + 0.25 * b) % 1, fan = kind < 0.40, finger = kind > 0.74, ribs = fan ? 6 : finger ? 3 : 5, joints = finger ? 3 : 4, H = (finger ? 0.052 : 0.074) * (0.62 + 0.62 * c) * (0.55 + 0.45 * nook), face = d * TAU, up = p.wall ? Math.atan2(p.dz, p.dx) + Math.PI : 0; pal(f * 0.21 + 0.12 * q + (fan ? 0.30 : finger ? 0.62 : 0.05), C); const tip = fan ? gold : finger ? cyan : b < 0.5 ? rose : gold;
            for (let i = 0; i < ribs; i++) { const v = ribs > 1 ? i / (ribs - 1) - 0.5 : 0, w = p.wall ? up + v * (fan ? 1.5 : 1.0) : fan ? face + (v < 0 ? Math.PI : 0) : face + i / ribs * TAU + r(), lean = p.wall ? 1.02 : fan ? Math.abs(v) * 1.5 : 0.18 + 0.36 * r(); for (let k = 0; k < joints; k++) { const u = (k + 0.5) / joints, len = H * u * (1 - 0.14 * Math.abs(v)), bow = lean * (0.75 + 0.5 * u); lerp3(C, tip, u * u * 0.9, C2); const R = Math.sin(bow) * len, hh = Math.cos(bow) * len; put(Math.cos(w) * R, Math.sin(w) * R, 0.004 + hh, H / joints * 0.50, H * (finger ? 0.085 : 0.045) * (1.25 - 0.5 * u), w, Math.PI / 2 - bow, C2, 0.42 + 0.58 * u, 4, 1 + u); } if (!fan && b > 0.4) { const bow = lean * 1.25, R = Math.sin(bow) * H, hh = Math.cos(bow) * H; put(Math.cos(w) * R, Math.sin(w) * R, 0.004 + hh, H * 0.10, H * 0.10, 0, 0.9, tip, 1, 4, 2.4); } } }
          else if (p.ceil || !bed && high > 0.4) {      // above: the light that the water throws, a net of thin bright lines
            // two nets of different size, and where they cross it is brightest
            const g = b < 0.62 ? netA : netB, h = 0.015, o = g(wx, wy, wz), gx = (g(wx + e[0] * h, wy + e[1] * h, wz + e[2] * h) - o) / h, gz = (g(wx + e[8] * h, wy + e[9] * h, wz + e[10] * h) - o) / h, far = Math.abs(o) / (Math.hypot(gx, gz) + 1.1), wide = b < 0.62 ? 0.030 : 0.017, net = Math.exp(-far * far / (wide * wide)) * (0.40 + 0.60 * ss(-0.6, 0.7, f * 0.5 + q)), t = Math.atan2(gx, -gz); if (d > net * 1.25) continue;
            lerp3(violet, cyan, clamp(0.05 + 1.1 * net + 0.3 * (c - 0.5)), C2); if (net > 0.82 && a > 0.6) lerp3(C2, [0.70, 1, 0.98], 0.55, C2); else if (a < 0.08) lerp3(C2, rose, 0.8, C2); put(0, 0, 0.005 + 0.008 * c, (0.022 + 0.020 * c) * z * near, (0.0034 + 0.0042 * net) * z * near, t + (a - 0.5) * 0.14, 0, C2, 0.40 + 0.60 * net, 0, 1 + net); }
          else { x += (r() - 0.5) * 0.05; zz += (r() - 0.5) * 0.05; if (!inside(p, x, zz) || c > 0.35 + 0.65 * ss(-0.5, 0.5, q)) continue; pal(f * 0.25 + 0.4 * q, C); const o = d > 0.86 ? gold : d > 0.74 ? cyan : C; lerp3(deep, o, 0.28 + 0.62 * c * c, C2); put(0, 0, 0.002 + 0.006 * b, (0.0100 + 0.012 * c * b) * z * near, (0.0085 + 0.008 * c * b) * z * near, d * TAU, 0, C2, 1, 4, 1); }
        } else {      // 🌌 GALAXY
          const X = wx - mid.x, Y = wy - mid.y, Z = wz - mid.z, R = Math.hypot(X, Y, Z) || 1, band = (X * 0.42 + Y * 0.58 + Z * -0.70) / R + 0.05 * small(wx, wy, wz) + 0.05 * Math.sin(hills(wx, wy, wz)), way = Math.exp(-band * band * 26), lane = Math.exp(-Math.pow(band * 15 - 0.6 * small(wy, wz, wx), 2)), f = hills(wx, wy, wz); let whirl = 0, twist = 0, core = 0;
          if (eddy) { const qx = x - eddy.x, qz = (zz - eddy.z) * 1.3, rr = Math.hypot(qx, qz), size = eddy.r, th = Math.atan2(qz, qx); whirl = (1 - ss(size * 0.45, size, rr)) * (0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.cos(2 * (th - 2.6 * Math.log(rr / size + 0.10))), 2)); core = Math.exp(-rr * rr / (size * size * 0.030)); twist = th + Math.PI / 2 - 0.35; }
          const glow = clamp(way * (1 - 0.72 * lane) + whirl * 0.95 + core), t = whirl + core > way ? twist : along();
          if (a < 0.94) { if (b > 0.05 + 1.1 * glow) continue; pal(f * 0.20 + 0.10 * band + 0.55 * whirl + 0.05 * c, C); lerp3(C, core > 0.4 || lane > 0.6 && c > 0.5 ? gold : C, 0.75, C2); lerp3(deep, C2, clamp(0.22 + 1.05 * glow * (0.5 + 0.5 * c)), C2); put(0, 0, 0.004 + 0.012 * c, (0.050 - 0.026 * glow + 0.02 * d) * z * near, (0.021 - 0.010 * glow + 0.008 * c) * z * near, t + (d - 0.5) * 0.4, 0, C2, 0.95, c < 0.55 ? 3 : 0, 1 + 0.4 * c); }
          else { const big = Math.pow(c, 7), o = d < 0.3 ? cyan : d < 0.5 ? rose : d < 0.62 ? gold : [0.80, 0.82, 1]; const q = 0.0022 + 0.0022 * c + 0.0070 * big; put(0, 0, 0.010 + 0.022 * b, q, q, 0, 0, o, 0.55 + 0.45 * Math.max(c, glow), 2, 3); } }
      }
      p.n = n; yield;
      // under to over, once and for all: 64 heaps are fine enough, and nothing has to be compared
      count.fill(0); for (let i = 0; i < n; i++) count[bin[i] + 1]++; for (let i = 0; i < 64; i++) count[i + 1] += count[i]; for (let i = 0; i < n; i++) { const to = (p.off + count[bin[i]]++) * 8, o = i * 8; for (let k = 0; k < 8; k++) data[to + k] = tmp[o + k]; data[to + 2] = p.slot + Math.min(0.998, (i + 0.5) / n); if ((i & 2047) === 2047) yield; }
    }
    return { look, tier, N, rows, data, list, z, cover: cover / Math.max(land.all, 1e-3), rev, tex: null };
  }
  /** Works on something for a few milliseconds. -> what came out of it, undefined as long as it is not done */
  const work = (g, ms) => { const end = performance.now() + ms; for (;;) { const q = g.next(); if (q.done) return q.value; if (performance.now() > end) return undefined; } };

  // ---- the one mesh ----
  const quad = new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(quad, 2)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.instanceCount = 0; geo.boundingSphere = new THREE.Sphere();      // three.js would measure the corners, and they have no z
  let iA = new THREE.InstancedBufferAttribute(new Uint32Array(TIER[light ? 1 : 3].n), 1).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('i', iA);
  const own = { ...S.U, tD: { value: null }, uSl: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, uBig: { value: 1 }, uKeep: { value: 1 }, uFlow: { value: 0 }, uSway: { value: 1 }, uW: { value: 0 }, uLook: { value: 0 }, uCoat: { value: 0 }, uMix: { value: new THREE.Vector4(1, 0, 0, 0) } };
  const blots = new THREE.Mesh(geo, raw(ROOM_V, ROOM_F, { ...over, side: THREE.DoubleSide }, own)); blots.frustumCulled = false; blots.renderOrder = 0.86; blots.visible = false; group.add(blots);
  const veil = new THREE.Mesh(S.geo, raw(VEIL_V, VEIL_F, { ...over, side: THREE.DoubleSide }, own)); veil.frustumCulled = false; veil.renderOrder = 0.855; veil.visible = false; group.add(veil);
  const G = own.uSl.value, coat = [1, 0, 0, 0]; let bank = null, next = null, job = null, jobIs = '', roomLook = 0, look = 0, tier = -1, keep = 1, keepTo = 1, lowT = 0, highT = 0, W = 0, listed = -9, turned = -1, changedAt = 0, revSeen = -1, now = 0, rest = false, move = 1, cover = 0, F = null, ms = 0, freed = false, compiled = false;
  const texOf = (b) => { const t = new THREE.DataTexture(b.data, ROW * 2, b.rows, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; b.tex = t; return b; };
  const toss = (b) => { if (b && b.tex) { b.tex.dispose(); b.tex = null; } };
  /** Which splats are drawn, plane after plane from far to near. */
  function enlist() {
    if (!bank) { geo.instanceCount = 0; return; } listed = now; turned = S.turn; if (iA.array.length < bank.N) { geo.dispose(); geo.deleteAttribute('i'); iA = new THREE.InstancedBufferAttribute(new Uint32Array(bank.N), 1).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('i', iA); }
    let n = 0; const I = iA.array, D = bank.data, k = Math.max(keep, keepTo) * 1.08; for (let q = 0; q < S.n; q++) { const s = S.list[q]; for (const p of bank.list) { if (p.slot !== s.slot || p.id !== s.id) continue; for (let i = p.off, e = p.off + p.n; i < e; i++) { const r = D[i * 8 + 2] - p.slot; if (r <= k) I[n++] = i; } } }
    iA.clearUpdateRanges(); iA.addUpdateRange(0, Math.max(1, n)); iA.needsUpdate = true; geo.instanceCount = n;
  }
  function swap() { toss(bank); bank = next; next = null; if (!bank.tex) texOf(bank); own.tD.value = bank.tex; own.uLook.value = bank.look; keep = keepTo = Math.min(1, TIER[Math.min(tier, bank.tier)].n / TIER[bank.tier].n); own.uKeep.value = keep; enlist(); }
  /** Has this surface the same splats in both? Then it need not go dark for the change. */
  const same = (slot) => { if (!bank || !next || bank.look !== next.look || Math.abs(bank.z - next.z) > 1e-6 || bank.tier !== next.tier) return false; let a = null, b = null; for (const p of bank.list) if (p.slot === slot) a = p; for (const p of next.list) if (p.slot === slot) b = p; return !a && !b || !!a && !!b && a.key === b.key && a.id === b.id && a.n === b.n; };
  function stepRoom(dt) {
    const want = roomLook, show = look !== MINE && W > 0, t = tier, goal = Math.max(t, now - lowT > 2 || F.w < 1 ? clamp(F.level >> 1, 0, light ? 2 : 3) : 0);      // while one cover follows another few are drawn, but as many are sown as will be wanted in a second
    if (S.rev !== revSeen) { revSeen = S.rev; changedAt = now; }
    // sown anew for another look, for a surface that has come or changed, and when there is room for more of them for a while
    const newer = bank && !next && t > bank.tier && highT > 5, stale = bank && bank.rev !== S.rev && now - changedAt > 0.25, is = `${want}/${newer ? 'more' : ''}`;
    if (show && (!bank || bank.look !== want || stale || newer) && !(next && next.look === want && next.rev === S.rev) && !(job && jobIs === is)) { job = sow(want, newer || !bank || bank.look !== want ? goal : bank.tier); jobIs = is; }
    if (job) { const got = work(job, F.presenting ? 2.5 : 4); if (got !== undefined) { job = null; if (got) { toss(next); next = got; } } }
    if (next && next.look !== want) { toss(next); next = null; }
    if (next && !next.tex) { texOf(next); renderer.initTexture(next.tex); }      // it goes up in this frame, and is shown in a later one
    else if (next) { let still = true; for (let i = 0; i < 16; i++) { const keepIt = same(i); if (!keepIt && G[i].x > 0.001) still = false; } if (still || !show) { for (let i = 0; i < 16; i++) if (!same(i)) G[i].x = 0; swap(); } }
    for (let i = 0; i < 16; i++) { const up = show && bank && bank.look === want && !(next && !same(i)) ? 1 : 0; G[i].x = up ? Math.min(1, G[i].x + dt / 0.62) : Math.max(0, G[i].x - dt / 0.38); }
    if (bank) { const k = Math.min(1, TIER[Math.min(t, bank.tier)].n / TIER[bank.tier].n); if (k !== keepTo) { keepTo = k; if (keepTo > keep) enlist(); } if (keep !== keepTo) { keep = keep < keepTo ? Math.min(keepTo, keep + dt / 1.4) : Math.max(keepTo, keep - dt / 1.4); if (keep === keepTo) enlist(); } own.uKeep.value = keep;
      const T = TIER[Math.min(t, bank.tier)]; own.uBig.value = ease(own.uBig.value, clamp(Math.sqrt(T.layers / TIER[bank.tier].layers / k), 1, 1.8), dt, 0.4); if (S.turn !== turned && now - listed > 0.25) enlist(); }
    const any = show && bank || !show && bank && G.some((g) => g.x > 0.002); blots.visible = !!any && W > 0.002 && geo.instanceCount > 0;
    let sum = 0; for (let q = 0; q < 4; q++) sum += coat[q] = clamp(coat[q] + (q === want ? dt / 0.7 : -dt / 0.7)); own.uMix.value.set(coat[0], coat[1], coat[2], coat[3]).divideScalar(sum || 1); const u = own.uCoat; cover = show ? Math.min(1, cover + dt / 0.9) : Math.max(0, cover - dt / 0.9); u.value = ss(0, 1, cover); veil.visible = u.value > 0.002 && W > 0.002 && S.n > 0;
    if (rest && (S.touched > 0 && S.U.sTouch.value[0].z > 0.3 || W < 0.01)) rest = false; move = ease(move, rest || F.calm ? 0 : 1, dt, 0.16); own.uFlow.value += dt * move; own.uSway.value = rest ? move : F.calm ? 0.12 + 0.88 * move : move; own.uW.value = W;
  }

  // ═══════════════════════════════════════════════════════════════ 📦 reading a scan ═══ in a worker, so the room goes on breathing
  /** This whole function is the worker: it is turned into text and runs by itself, so nothing from outside can be used in it. */
  function labour() {
    const bad = (word, more) => { throw Object.assign(Error(word), { word, more }); }, F32 = new Float32Array(1), U32 = new Uint32Array(F32.buffer), COV = 131072; let P = null, N = 0, dist = null, keys = null, count = null;
    const half = (v) => { F32[0] = v; const x = U32[0], s = x >>> 16 & 0x8000, e = (x >>> 23 & 255) - 112, m = x & 0x7fffff; if (e >= 31) return s | 0x7bff; if (e > 0) return (s | e << 10 | m >>> 13) + (m >>> 12 & 1); if (e < -10) return s; return s | ((m | 0x800000) >>> 14 - e) + ((m | 0x800000) >>> 13 - e & 1); };

    /** Keeps the most visible ones of however many come. Never more than twice as many are in memory, and then half of them go. */
    function sieve(most, total) {
      const room = Math.min(most * 2, total), A = new Float32Array(room * 10), col = new Uint32Array(room), score = new Float32Array(room), bits = new Uint32Array(score.buffer), heap = new Uint32Array(65537); let n = 0, least = 0, seen = 0, good = 0;
      const squeeze = () => { if (n <= most) return; heap.fill(0); for (let i = 0; i < n; i++) heap[bits[i] >>> 15]++; let b = 65536, sum = 0; while (b > 0 && sum + heap[b - 1] <= most) sum += heap[--b]; let spare = most - sum, k = 0; const edge = b - 1; for (let i = 0; i < n; i++) { const q = bits[i] >>> 15; if (q < edge || q === edge && spare-- <= 0) continue; if (k !== i) { A.copyWithin(k * 10, i * 10, i * 10 + 10); col[k] = col[i]; score[k] = score[i]; } k++; } n = k; U32[0] = edge << 15; least = F32[0]; };
      return { put(x, y, z, a, b, c, qw, qx, qy, qz, r, g, bl, al) {
        seen++; const l = Math.sqrt(qw * qw + qx * qx + qy * qy + qz * qz); if (!(Math.abs(x) + Math.abs(y) + Math.abs(z) < 1e7) || !(a + b + c < 1e7) || !(a + b + c >= 0) || !(al >= 0) || !(r + g + bl < 1e9) || !(l < 1e7)) return; good++; if (al < 0.02) return; const lo = Math.min(a, b, c), s = a * b * c / (lo || 1e-12) * al; if (!(s >= least) || !(s > 0)) return; if (n >= room) { squeeze(); if (s < least) return; if (n >= room) return; }
        const o = n * 10, k = l > 1e-9 ? 1 / l : 0; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = a; A[o + 4] = b; A[o + 5] = c; A[o + 6] = k ? qw * k : 1; A[o + 7] = qx * k; A[o + 8] = qy * k; A[o + 9] = qz * k; const u = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255)); col[n] = (u(r) | u(g) << 8 | u(bl) << 16 | u(al) << 24) >>> 0; score[n++] = s; },
      get n() { return n; }, get seen() { return seen; }, get good() { return good; },
      /** The most visible first, everything in a box of 0.9 m round the middle nine tenths of it. */
      done(flip) {
        squeeze(); if (!n) bad('empty'); if (good < seen * 0.5) bad('damaged'); const lo = [0, 0, 0], hi = [0, 0, 0], step = Math.max(1, Math.floor(n / 60000)), m = Math.ceil(n / step), L = new Float32Array(m); let mid = 0; for (let k = 0; k < 3; k++) { for (let i = 0; i < m; i++) L[i] = A[Math.min(n - 1, i * step) * 10 + k]; L.sort(); lo[k] = L[Math.floor(m * 0.05)]; hi[k] = L[Math.min(m - 1, Math.floor(m * 0.95))]; } for (let i = 0; i < m; i++) L[i] = Math.max(A[Math.min(n - 1, i * step) * 10 + 3], A[Math.min(n - 1, i * step) * 10 + 4]); L.sort(); mid = L[m >> 1];
        const wide = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], mid * 6, 1e-9), fit = 0.9 / wide, cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, cz = (lo[2] + hi[2]) / 2, f = flip ? -1 : 1, rows = Math.ceil(n / 1024), out = new Uint32Array(rows * 8192), of = new Float32Array(out.buffer);
        heap.fill(0); for (let i = 0; i < n; i++) heap[65536 - (bits[i] >>> 15)]++; for (let i = 0, s = 0; i <= 65536; i++) { const c = heap[i]; heap[i] = s; s += c; } P = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const to = heap[65536 - (bits[i] >>> 15)]++, o = i * 10, t = to * 8, x = (A[o] - cx) * fit, y = (A[o + 1] - cy) * fit * f, z = (A[o + 2] - cz) * fit * f; P[to * 3] = of[t] = x; P[to * 3 + 1] = of[t + 1] = y; P[to * 3 + 2] = of[t + 2] = z; out[t + 3] = col[i];
          const w = A[o + 6], qx = A[o + 7], qy = A[o + 8], qz = A[o + 9], lim = (v) => { v = Math.min(0.7, Math.max(6e-5, v * fit)); return v * v * COV; }, a = lim(A[o + 3]), b = lim(A[o + 4]), c = lim(A[o + 5]);
          const r0 = 1 - 2 * (qy * qy + qz * qz), r1 = 2 * (qx * qy - w * qz), r2 = 2 * (qx * qz + w * qy), r3 = 2 * (qx * qy + w * qz), r4 = 1 - 2 * (qx * qx + qz * qz), r5 = 2 * (qy * qz - w * qx), r6 = 2 * (qx * qz - w * qy), r7 = 2 * (qy * qz + w * qx), r8 = 1 - 2 * (qx * qx + qy * qy);
          const xx = r0 * r0 * a + r1 * r1 * b + r2 * r2 * c, xy = (r0 * r3 * a + r1 * r4 * b + r2 * r5 * c) * f, xz = (r0 * r6 * a + r1 * r7 * b + r2 * r8 * c) * f, yy = r3 * r3 * a + r4 * r4 * b + r5 * r5 * c, yz = r3 * r6 * a + r4 * r7 * b + r5 * r8 * c, zz = r6 * r6 * a + r7 * r7 * b + r8 * r8 * c; out[t + 4] = half(xx) | half(xy) << 16; out[t + 5] = half(xz) | half(yy) << 16; out[t + 6] = half(yz) | half(zz) << 16; }
        N = n; dist = new Float32Array(n); keys = new Uint16Array(n); count = new Uint32Array(65537); return { n, total: seen, fit, box: [(hi[0] - lo[0]) / 2 * fit, (hi[1] - lo[1]) / 2 * fit, (hi[2] - lo[2]) / 2 * fit], tex: out.buffer, rows }; } };
    }
    const bytes = async (file, a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer()), tell = (p) => postMessage({ part: p });

    async function ply(file, most) {
      let head = await bytes(file, 0, 65536), text = new TextDecoder('latin1').decode(head), at = text.search(/end_header\r?\n/); if (at < 0 && file.size > 65536) { head = await bytes(file, 0, 1 << 20); text = new TextDecoder('latin1').decode(head); at = text.search(/end_header\r?\n/); } if (at < 0) bad('damaged');
      const start = at + 11 + (text[at + 10] === '\r' ? 1 : 0), SIZE = { char: 1, uchar: 1, int8: 1, uint8: 1, short: 2, ushort: 2, int16: 2, uint16: 2, int: 4, uint: 4, int32: 4, uint32: 4, float: 4, float32: 4, double: 8, float64: 8 }, parts = []; let form = '', el = null; if (/packed_position/.test(text.slice(0, at))) bad('packed');
      for (const line of text.slice(0, at).split(/\r?\n/)) { const w = line.trim().split(/\s+/); if (w[0] === 'format') form = w[1]; else if (w[0] === 'element') parts.push(el = { name: w[1], n: +w[2], size: 0, p: {}, list: false }); else if (w[0] === 'property' && el) { if (w[1] === 'list') { el.list = true; continue; } const s = SIZE[w[1]]; if (!s) bad('damaged'); el.p[w[2]] = { at: el.size, t: w[1] }; el.size += s; } }
      let off = start, v = null; for (const e of parts) { if (e.name === 'vertex') { v = e; break; } if (e.list) bad('plain'); off += e.n * e.size; } if (!v) bad('plain'); const p = v.p, need = ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'scale_0', 'scale_1', 'rot_0', 'rot_1', 'rot_2', 'rot_3']; if (need.some((k) => !p[k])) bad('plain'); if (form !== 'binary_little_endian') bad('text');
      if (v.n === 0) bad('empty'); if (!Number.isInteger(v.n) || v.n < 0 || v.list || off + v.n * v.size > file.size) bad('damaged'); const R = sieve(most, v.n), names = [...need, 'scale_2'], flat = p.scale_2 ? 0 : 1, stride = v.size, whole = names.every((k) => !p[k] || /^float(32)?$/.test(p[k].t) && p[k].at % 4 === 0) && stride % 4 === 0, o = names.map((k) => (p[k] ? p[k].at : 0)), lump = Math.max(1, Math.floor(8e6 / stride)), q = new Float64Array(14), C0 = 0.28209479177387814;
      const GET = { float: 'getFloat32', float32: 'getFloat32', double: 'getFloat64', float64: 'getFloat64', char: 'getInt8', int8: 'getInt8', uchar: 'getUint8', uint8: 'getUint8', short: 'getInt16', int16: 'getInt16', ushort: 'getUint16', uint16: 'getUint16', int: 'getInt32', int32: 'getInt32', uint: 'getUint32', uint32: 'getUint32' }, get = names.map((k) => (p[k] ? GET[p[k].t] : null));
      for (let i = 0; i < v.n; i += lump) { const m = Math.min(lump, v.n - i), b = await file.slice(off + i * stride, off + (i + m) * stride).arrayBuffer(); if (b.byteLength < m * stride) bad('damaged'); const f = whole ? new Float32Array(b) : null, d = whole ? null : new DataView(b), w = stride / 4;
        for (let k = 0; k < m; k++) { if (f) for (let j = 0; j < 14; j++) q[j] = f[k * w + o[j] / 4]; else for (let j = 0; j < 14; j++) q[j] = get[j] ? d[get[j]](k * stride + o[j], true) : 0; R.put(q[0], q[1], q[2], Math.exp(q[7]), Math.exp(q[8]), flat ? 1e-6 : Math.exp(q[13]), q[9], q[10], q[11], q[12], 0.5 + C0 * q[3], 0.5 + C0 * q[4], 0.5 + C0 * q[5], 1 / (1 + Math.exp(-q[6]))); } tell((i + m) / v.n); }
      return R.done(true);
    }
    async function splat(file, most) {
      if (!file.size || file.size % 32) bad('damaged'); const n = file.size / 32, R = sieve(most, n), lump = 262144; for (let i = 0; i < n; i += lump) { const m = Math.min(lump, n - i), b = await file.slice(i * 32, (i + m) * 32).arrayBuffer(), f = new Float32Array(b), u = new Uint8Array(b); for (let k = 0; k < m; k++) { const a = k * 8, c = k * 32; R.put(f[a], f[a + 1], f[a + 2], f[a + 3], f[a + 4], f[a + 5], (u[c + 28] - 128) / 128, (u[c + 29] - 128) / 128, (u[c + 30] - 128) / 128, (u[c + 31] - 128) / 128, u[c + 24] / 255, u[c + 25] / 255, u[c + 26] / 255, u[c + 27] / 255); } tell((i + m) / n); }
      return R.done(true);
    }
    async function spz(file, most, small) {
      if (typeof DecompressionStream !== 'function') bad('browser'); const rd = file.stream().pipeThrough(new DecompressionStream('gzip')).getReader(); let head = new Uint8Array(16), got = 0, B = null, need = 16, h = null;
      // the header says how long it is, and not a byte more than that is ever taken out of it: a small file that unpacks without an end stays small here
      const take = async () => { for (;;) { let r; try { r = await rd.read(); } catch { bad('damaged'); } if (r.done) { if (got < need) bad('damaged'); return; } let c = r.value, k = 0; if (!h) { k = Math.min(16 - got, c.length); head.set(c.subarray(0, k), got); got += k; if (got < 16) continue; const d = new DataView(head.buffer); if (d.getUint32(0, true) !== 0x5053474e) bad('damaged'); h = { v: d.getUint32(4, true), n: d.getUint32(8, true), sh: head[12], bits: head[13] }; if (h.v > 3) bad('newer'); if (h.v > 0 && !h.n) bad('empty'); if (h.v < 1 || h.sh > 4 || h.bits > 30) bad('damaged'); if (h.n > 1e7 || small && h.n > 3.5e6) { if (h.n > 1e7 && h.n * 16 > file.size * 60) bad('damaged'); bad('large'); } if (h.n * 16 > file.size * 1100) bad('damaged'); need = h.n * ((h.v === 1 ? 6 : 9) + 1 + 3 + 3 + (h.v === 3 ? 4 : 3)); B = new Uint8Array(need); got = 0; }
        const m = Math.min(c.length - k, need - got); B.set(c.subarray(k, k + m), got); got += m; tell(0.7 * got / need); if (got >= need) return; } };
      await take(); rd.cancel().catch(() => {}); const { n, v, bits } = h, R = sieve(most, n), pb = v === 1 ? 6 : 9, a = n * pb, c = a + n, s = c + n * 3, q = s + n * 3, one = 1 / (1 << bits), D = new DataView(B.buffer), i24 = (o) => (B[o] | B[o + 1] << 8 | B[o + 2] << 16) << 8 >> 8, f16 = (o) => { const x = D.getUint16(o, true), e = x >> 10 & 31, m = x & 1023, g = x & 0x8000 ? -1 : 1; return e === 31 ? NaN : e ? g * 2 ** (e - 15) * (1 + m / 1024) : g * 2 ** -14 * (m / 1024); }, r = [0, 0, 0, 0], C0 = 0.28209479177387814 / 0.15;
      for (let i = 0; i < n; i++) { const o = i * pb, t = i * 3; if (v === 3) { let w = D.getUint32(q + i * 4, true), big = w >>> 30, sum = 0; for (let k = 3; k >= 0; k--) if (k !== big) { let x = (w & 511) / 511 * Math.SQRT1_2; if (w >>> 9 & 1) x = -x; w >>>= 10; r[k] = x; sum += x * x; } r[big] = Math.sqrt(Math.max(0, 1 - sum)); } else { for (let k = 0; k < 3; k++) r[k] = B[q + t + k] / 127.5 - 1; r[3] = Math.sqrt(Math.max(0, 1 - r[0] * r[0] - r[1] * r[1] - r[2] * r[2])); }
        R.put(v === 1 ? f16(o) : i24(o) * one, v === 1 ? f16(o + 2) : i24(o + 3) * one, v === 1 ? f16(o + 4) : i24(o + 6) * one, Math.exp(B[s + t] / 16 - 10), Math.exp(B[s + t + 1] / 16 - 10), Math.exp(B[s + t + 2] / 16 - 10), r[3], r[0], r[1], r[2], 0.5 + C0 * (B[c + t] / 255 - 0.5), 0.5 + C0 * (B[c + t + 1] / 255 - 0.5), 0.5 + C0 * (B[c + t + 2] / 255 - 0.5), B[a + i] / 255); }
      B = null; return R.done(false);      // these stand upright already
    }
    /** Far to near, by the distance from between the eyes: turning the head changes nothing about that, only moving does. Only the first `n` are put in order, and they are the most visible ones. */
    function order(m) { const n = Math.min(m.n, N), out = new Uint32Array(m.buf), { x, y, z } = m; let lo = 1e9, hi = 0; for (let i = 0, k = 0; i < n; i++, k += 3) { const a = P[k] - x, b = P[k + 1] - y, c = P[k + 2] - z, d = Math.min(60, Math.sqrt(a * a + b * b + c * c)); dist[i] = d; if (d < lo) lo = d; if (d > hi) hi = d; } const s = 65535 / Math.max(1e-9, hi - lo); count.fill(0); for (let i = 0; i < n; i++) { const q = (hi - dist[i]) * s | 0; keys[i] = q; count[q + 1]++; } for (let i = 0; i < 65536; i++) count[i + 1] += count[i]; for (let i = 0; i < n; i++) out[count[keys[i]]++] = i; return out.buffer; }
    onmessage = async (e) => { const m = e.data; try {
      if (m.sort) { const t = performance.now(), buf = order(m); postMessage({ sorted: buf, n: Math.min(m.n, N), ms: performance.now() - t }, [buf]); return; }
      const { file, most, small } = m, b = await bytes(file, 0, 16), tag = String.fromCharCode(...b.subarray(0, 4)), end = (/\.([a-z0-9]+)$/i.exec(m.name || '') || [])[1] || ''; if (!file.size) bad('damaged'); if (file.size > (small ? 1.5e9 : 6e9)) bad('large');
      let got; if (/^ply[\r\n]/.test(tag)) got = await ply(file, most); else if (b[0] === 0x1f && b[1] === 0x8b) got = await spz(file, most, small); else if (tag === 'NGSP') bad('newer'); else if (/^ksplat$/i.test(end)) bad('ksplat'); else if (/^(ply|spz)$/i.test(end)) bad('damaged'); else got = await splat(file, most); postMessage({ done: got }, [got.tex]);
    } catch (x) { postMessage({ bad: x.word || (x instanceof RangeError ? 'large' : 'damaged'), why: String(x && x.message || x) }); } };
  }
  let falling = false;      // other walls are coming
  const SORRY = { plain: 'This is a PLY without splats: a plain mesh or point cloud', newer: 'This newer kind of spz cannot be opened yet. Save it as ply or an older spz', ksplat: 'ksplat files cannot be opened yet. Save it as ply, splat or spz', damaged: 'This file is damaged or cut off', empty: 'There is nothing to see in this file', large: 'This scan is too large for this device', packed: 'This packed PLY cannot be opened yet. Save it as a plain ply or as splat', text: 'This PLY is written as text. Save it as a binary PLY', browser: 'This browser cannot unpack spz. Save it as ply or splat', idle: 'Scans cannot be opened in this browser' };
  const many = (n) => Math.round(n).toLocaleString('en-US'), short = (s) => { s = String(s || 'scan').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ''); return s.length > 24 ? s.slice(0, 15) + '…' + s.slice(-8) : s; };

  // ═══════════════════════════════════════════════════════════════ 🪆 the scan ═══
  let jump = null;      // 🌫️ something that is too large to be seen moving: it fades, is elsewhere, and comes again
  const box = V3(0.45, 0.45, 0.45), P = { p: V3(0, 1, -1), q: Q4(), up: Q4(), s: 1, tp: V3(0, 1, -1), tq: Q4(), tup: Q4(), ts: 1, high: 1.5, way: 0, life: null, settle: false }, sM = M4(), sInv = M4(), a_ = V3(), b_ = V3(), c_ = V3(), d_ = V3(), q_ = Q4(), r_ = Q4(), m_ = M4(), UP = V3(0, 1, 0);
  const sOwn = { tS: { value: null }, uM: { value: sM }, uN: { value: 1 }, uA: { value: 0 }, uCome: { value: 0 }, uHum: { value: 0 }, uTip: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) } }, tips = Array.from({ length: 4 }, () => ({ k: 0, v: 0, on: false, p: V3() }));
  const stand = new THREE.Group(), wOwn = { ...S.U, uFoot: { value: new THREE.Vector4() }, uDeep: { value: 0 } }; stand.name = 'scan'; (kit.scene || group).add(stand); let well = null;
  const sGeo = new THREE.InstancedBufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(quad, 2)); sGeo.setIndex([0, 1, 2, 0, 2, 3]); sGeo.instanceCount = 0; sGeo.boundingSphere = new THREE.Sphere(); let scanMat = null, cloud = null, sA = null, scan = null, busy = null, ticket = 0, part = 0, sA_ = 0, come = 0, before = 0, asked_ = 0;
  // six ways up: whichever axis of the file the maker of it thought was up
  const WAYS = [[0, 0, 0], [Math.PI / 2, 0, 0], [Math.PI, 0, 0], [-Math.PI / 2, 0, 0], [0, 0, Math.PI / 2], [0, 0, -Math.PI / 2]].map(([x, y, z]) => Q4().setFromEuler(new THREE.Euler(x, y, z)));
  /** Half of how high it stands, turned as it is. */
  const tall = (q, up, s) => { m_.makeRotationFromQuaternion(q_.copy(q).multiply(up)); const e = m_.elements; return s * (Math.abs(e[1]) * box.x + Math.abs(e[5]) * box.y + Math.abs(e[9]) * box.z); };
  function pose(dt) {
    const held = grab[0].on || grab[1].on || drag.n > 0, k = 1 - Math.exp(-dt / (held ? 0.035 : 0.13)), sl = 1 - Math.exp(-dt / 0.16); P.p.lerp(P.tp, k); P.q.slerp(P.tq, k); P.up.slerp(P.tup, sl); P.s *= Math.pow(P.ts / P.s, held ? k : sl); sM.compose(P.p, q_.copy(P.q).multiply(P.up), a_.setScalar(P.s)); sInv.copy(sM).invert(); }
  /** Where a new one stands: on the table before the visitor, or on the floor, near enough to touch and not in the way. */
  function seat(at) {
    const eye = F ? F.eye : kit.me.eye, dir = d_.copy(F ? F.look : kit.me.look).setY(0); if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize(); let s = null, y = 0, size = 1; const worn = kit.presenting(), spot = a_.copy(eye).addScaledVector(dir, worn ? 1.25 : 1.55); let air = !worn;
    if (at && at.s && at.s.gone < 0.5 && Number.isFinite(at.x + at.z)) { spot.set(at.x, 0, at.z).applyMatrix4(at.s.m); const e = at.s.m.elements; if (e[5] > 0.7) { s = at.s; air = false; } else { P.high = spot.y; spot.x += e[4] * 0.55; spot.z += e[6] * 0.55; } }
    if (!s && !air) { let best = 9; for (const t of kit.room.surfaces) { const e = t.m.elements; if (t.gone > 0.5 || t.wake < 0.3 || e[5] < 0.9 || t.kind === 'floor' || t.kind === 'seat' || e[13] < 0.35 || e[13] > 1.3 || Math.min(t.hx, t.hz) < 0.2 || at) continue; b_.set(e[12] - eye.x, 0, e[14] - eye.z); const d = b_.length(), c = b_.dot(dir) / (d || 1); if (d < 0.75 || d > 2.6 || c < 0.72) continue; if (d + (1 - c) * 3 < best) { best = d + (1 - c) * 3; s = t; } } if (s) spot.set(s.m.elements[12], 0, s.m.elements[14]); }
    if (!s) for (const t of kit.room.surfaces) if (t.kind === 'floor' && t.gone < 0.5 && !t.built) { s = t; break; } if (s) y = s.m.elements[13]; const floor = y; if (s && s.kind !== 'floor') size = clamp(2.1 * Math.min(s.hx, s.hz) / Math.max(0.2, 2 * Math.min(box.x, box.z)), 0.45, 1);
    c_.set(spot.x - eye.x, 0, spot.z - eye.z); const d = c_.length(), least = 0.8 + Math.min(0.3, Math.max(box.x, box.z) * size * 0.6); if (d < least) { if (d < 0.05) c_.copy(dir); spot.set(eye.x, 0, eye.z).addScaledVector(c_.normalize(), least); }
    P.way = 0; P.tup.identity(); P.tq.setFromAxisAngle(UP, Math.atan2(eye.x - spot.x, eye.z - spot.z)); P.ts = size; P.life = null; const up = tall(P.tq, P.tup, size); P.tp.set(spot.x, air ? Math.max(floor + up, (at ? P.high : eye.y) - 0.06) : y + up + 0.004, spot.z);      // on a screen the menu is where the floor is, so there it hangs before the eyes
    P.p.copy(P.tp); P.q.copy(P.tq); P.up.copy(P.tup); P.s = size;
  }
  let leaving = 0, ran = false;      // leaving: 1 it is to be forgotten, 2 another one takes its place. Either way it fades first
  const away = () => { ticket++; stop(); release(); }, leave = () => { ticket++; stop(); if (scan) { if (sA_ > 0) leaving = 1; else release(); } };
  /** How solid each splat is, when `k` runs evenly from 0 to 1. Many lie behind one another, and nobody knows how many: a hundredth of each of thirty is a third of the picture already. So their thickness grows by the same factor in the same time, from a thousandth to three.
   *  Then the picture as a whole rises at the same pace whether one lies there or fifty, only sooner or later: never more than a fifth of it in a tenth of a second. */
  const FULL = 0.001 * (Math.exp(8) - 1), solid = (k) => (1 - Math.exp(-0.001 * (Math.exp(8 * k) - 1))) / (1 - Math.exp(-FULL));
  /** Comes in 1.8 s and goes in 1.5, whatever the walls do meanwhile. */
  function fade(dt, on) {
    if (jump && !scan) jump = null; if (jump && sA_ <= 0) { const j = jump; jump = null; j(); P.p.copy(P.tp); P.q.copy(P.tq); P.up.copy(P.tup); P.s = P.ts; scan.ex = 1e9; }
    sA_ = on && scan.ready && scan.drawn && !jump && !leaving ? Math.min(1, sA_ + dt / 1.8) : Math.max(0, sA_ - dt / 1.5); if (leaving === 1 && sA_ <= 0) release(); sOwn.uA.value = solid(sA_); if (!cloud) return; cloud.visible = !!scan && sA_ > 0 && scan.drawn > 0;
    const real = 1 - S.U.sVoid.value, big = scan ? ss(0.5, 0.8, Math.max(box.x, box.z) * P.s) * ss(1.2, 0.4, apart()) : 0; wOwn.uDeep.value = 0.55 * real * big * ss(0.3, 1, sA_); well.visible = cloud.visible && wOwn.uDeep.value > 0.004; if (well.visible) { if (well.geometry !== S.geo) well.geometry = S.geo; wOwn.uFoot.value.set(F.eye.x, F.eye.y, F.eye.z, Math.max(0.3, F.eye.y - ground())); } }
  /** How far the eyes are from the box of the scan, in metres; 0 inside. */
  const apart = () => { a_.copy(F.eye).applyMatrix4(sInv); return Math.hypot(Math.max(0, Math.abs(a_.x) - box.x), Math.max(0, Math.abs(a_.y) - box.y), Math.max(0, Math.abs(a_.z) - box.z)) * P.s; };
  const ground = () => { for (const s of kit.room.surfaces) if (s.kind === 'floor' && s.gone < 0.5 && !s.built) return s.m.elements[13]; return 0; };
  function release() {
    if (!scan) return; if (cloud) { cloud.visible = well.visible = false; } scan.w.terminate(); scan.tex.dispose(); sGeo.dispose(); sGeo.deleteAttribute('i'); sA = null; sOwn.tS.value = null; sGeo.instanceCount = 0; scan = null; leaving = 0; jump = null; come = 0; sA_ = 0; sOwn.uA.value = 0; let_(0); let_(1); drag.n = 0; drag.a = drag.b = null;
  }
  /** The look is changed from in here: the page has to know, because it keeps it, sends it and lights the bead. */
  const goTo = (l) => { if (typeof kit.setBase === 'function') kit.setBase(3, l); else show(l); };
  /** Another file, or none: the one that was being read is let go, and whoever waits for it hears so. */
  const stop = () => { if (!busy) return; const b = busy; busy = null; b.w.terminate(); if (b.gone) b.gone({ bad: 'gone' }); };
  async function open(file, at = null) {
    if (freed || !file || typeof file.slice !== 'function') return false; const mine_ = ++ticket; stop(); if (leaving === 2) leaving = 0; let w = null, url = ''; part = 0;
    try { url = URL.createObjectURL(new Blob([`(${labour})()`], { type: 'text/javascript' })); w = new Worker(url); } catch { kit.say(SORRY.idle, 8); return false; } finally { if (url) setTimeout(() => URL.revokeObjectURL(url), 4000); }
    busy = { w }; const slow = setTimeout(() => { if (busy && busy.w === w) kit.say('Opening the scan', 6); }, 500); kit.changed && kit.changed();
    const got = await new Promise((r) => { busy.gone = r; w.onmessage = (e) => { if (e.data.part !== undefined) part = e.data.part; else r(e.data); }; w.onerror = (e) => { e.preventDefault && e.preventDefault(); r({ bad: 'damaged', why: e.message }); }; w.postMessage({ file, name: file.name, most: MOST, small: light }); }); clearTimeout(slow);
    if (mine_ !== ticket || freed) { w.terminate(); return false; } if (got.bad) { busy = null; w.terminate(); kit.say(SORRY[got.bad] || SORRY.damaged, 9); kit.changed && kit.changed(); return false; }
    if (scan && sA_ > 0) { if (!leaving) leaving = 2; const from = performance.now(); while (scan && sA_ > 0 && performance.now() - from < 2600) await new Promise((r) => setTimeout(r, 50)); if (mine_ !== ticket || freed) { w.terminate(); return false; } }      // the one that stands there goes first. In a hidden page nothing fades, so there is an end to waiting
    busy = null; release(); const d = got.done; const tex = new THREE.DataTexture(new Uint32Array(d.tex), 2048, d.rows, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); tex.internalFormat = 'RGBA32UI'; scan = { w, n: d.n, total: d.total, fit: d.fit, name: short(file.name), tex, rows: d.rows, up: 0, ready: false, spare: new ArrayBuffer(d.n * 4), out: false, want: 0, drawn: 0, ex: 1e9, ey: 0, ez: 0, ms: 0, born: performance.now(), sorts: 0 }; box.fromArray(d.box); box.x = Math.max(0.02, box.x); box.y = Math.max(0.02, box.y); box.z = Math.max(0.02, box.z);
    w.onmessage = (e) => sorted(e.data); w.onerror = () => {}; sA = new THREE.InstancedBufferAttribute(new Uint32Array(d.n), 1).setUsage(THREE.DynamicDrawUsage); sGeo.setAttribute('i', sA); sGeo.instanceCount = 0; sOwn.tS.value = tex;
    if (!cloud) { scanMat = raw(SCAN_V, SCAN_F, { ...over, side: THREE.DoubleSide }, sOwn); cloud = new THREE.Mesh(sGeo, scanMat); cloud.frustumCulled = false; cloud.renderOrder = 2.40; well = new THREE.Mesh(S.geo, raw(WELL_V, WELL_F, { ...over, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor, side: THREE.DoubleSide }, wOwn)); well.frustumCulled = false; well.renderOrder = 2.41; stand.add(cloud, well); } cloud.visible = well.visible = true; let c = null; try { c = renderer.compileAsync(stand, kit.camera, kit.scene); } catch { /* at the first picture then */ } cloud.visible = well.visible = false;
    seat(at); if (look !== MINE) before = look; for (const T of tips) T.k = T.v = 0; try { await Promise.race([c, new Promise((r) => setTimeout(r, 4000))]); } catch { /* the same */ } if (!scan || scan.w !== w) return false; scan.made = true; goTo(MINE); if (look !== MINE) show(MINE);
    if (d.total > d.n && d.n >= MOST) kit.say(`Large scan: the ${many(d.n)} most visible of ${many(d.total)} splats are shown`, 9); kit.changed && kit.changed(); return true;
  }
  function sorted(m) { if (!scan || !m.sorted || !sA) return; const now_ = new Uint32Array(m.sorted), old = sA.array; if (now_.length !== old.length) return; sA.array = now_; sA.clearUpdateRanges(); sA.addUpdateRange(0, m.n); sA.needsUpdate = true; scan.spare = old.buffer; scan.out = false; scan.drawn = m.n; scan.ms = m.ms; scan.sorts++; sGeo.instanceCount = m.n; }
  function stepScan(dt) {
    const on = look === MINE && !!scan && !falling; ran = true; fade(dt, on); if (!scan) return;
    if (!scan.ready && scan.made) {      // a megabyte in a frame: all at once would be a jolt
      const rows = Math.min(light ? 24 : 64, scan.rows - scan.up), t = scan.tex; for (let i = 0; i < rows; i++) t.addUpdateRange((scan.up + i) * 8192, 8192); t.needsUpdate = true; renderer.initTexture(t); scan.up += rows; if (scan.up >= scan.rows) { scan.ready = true; t.image.data = null; } }
    const most = Math.min(scan.n, TIER[clamp(tier, 0, 3)].scan); scan.want = most; pose(dt); if (P.settle && !grab[0].on && !grab[1].on) settle(); a_.copy(F.eye).applyMatrix4(sInv);
    if (on && scan.ready && !scan.out) { const d = Math.hypot(a_.x - scan.ex, a_.y - scan.ey, a_.z - scan.ez) * P.s; if (d > (P.s > 1.5 || grab[0].on || grab[1].on ? 0.03 : 0.02) || most > scan.drawn || most < scan.drawn && now - lowT > 1.2) { scan.ex = a_.x; scan.ey = a_.y; scan.ez = a_.z; scan.out = true; scan.w.postMessage({ sort: 1, n: most, x: a_.x, y: a_.y, z: a_.z, buf: scan.spare }, [scan.spare]); scan.spare = null; } }
    // a smaller number first fades and is then left out, a larger one is put in order first and then fades in
    const all = most >= scan.n && scan.drawn >= scan.n, to = all ? scan.n * 40 : Math.min(most, scan.drawn || most); sOwn.uN.value = !sOwn.uN.value || !scan.drawn || sA_ < 0.01 ? to : ease(Math.min(sOwn.uN.value, scan.n * 40), to, dt, 0.45); if (on && scan.drawn && come < 1 && (F.calm || sA_ > 0.3)) come = Math.min(1, come + dt / (F.calm ? 0.01 : 2.1)); if (!on && sA_ === 0) come = Math.max(come, 0.999); sOwn.uCome.value = F.calm ? 1 : 1 - Math.pow(1 - come, 1.6); sOwn.uHum.value = F.pulse || 0;
    push(dt, on);
  }
  /** Set down within a hand's breadth of a table or the floor it means that place. */
  function settle() { P.settle = false; const h = tall(P.tq, P.tup, P.ts), foot = P.tp.y - h; for (const s of kit.room.surfaces) { const e = s.m.elements; if (s.gone > 0.5 || e[5] < 0.9 || Math.abs(foot - e[13]) > 0.07) continue; a_.copy(P.tp).applyMatrix4(s.inv); if (Math.abs(a_.x) < s.hx && Math.abs(a_.z) < s.hz) { P.tp.y = e[13] + h + 0.004; return; } } }

  // ---- 👉 fingers in it: the splats give way, and come home ----
  const TIP = [9, 14];
  function push(dt, on) {
    for (let j = 0; j < 4; j++) { const T = tips[j], u = sOwn.uTip.value[j], i = j >> 1, h = kit.hands[i]; let go = false; if (on && drag.poke > 0 && j === 3) { a_.copy(drag.at); go = true; } else if (on && h && h.live && h.on > 0.5 && h.kind !== 'screen' && !grab[i].on) { const o = TIP[j & 1] * 3; a_.set(h.j[o], h.j[o + 1], h.j[o + 2]); b_.copy(a_).applyMatrix4(sInv); const pad = 0.12 / P.s; go = Math.abs(b_.x) < box.x + pad && Math.abs(b_.y) < box.y + pad && Math.abs(b_.z) < box.z + pad; }
      if (go) { if (!T.on && Math.abs(T.k) < 0.15) T.p.copy(a_); else T.p.lerp(a_, 1 - Math.exp(-dt / 0.045)); T.v += (1 - T.k) * 260 * dt - T.v * Math.min(1, 26 * dt); } else T.v += -T.k * 46 * dt - T.v * Math.min(1, 5.6 * dt); T.on = go; T.k = clamp(T.k + T.v * dt, -0.6, 1.2); if (!go && Math.abs(T.k) + Math.abs(T.v) < 0.004) T.k = T.v = 0; u.set(T.p.x, T.p.y, T.p.z, T.k); } if (drag.poke > 0) drag.poke -= dt;
  }

  // ---- 🤏 hands that take it ----
  const mine = [false, false], grips = [false, false], grab = [0, 1].map(() => ({ on: false, armed: false, lost: 0, p: V3(), q: Q4(), rp: V3(), rq: Q4() })), two = { d: 1, s: 1, q: Q4(), dir: V3(), rel: V3() }; let handled = -1;
  const let_ = (i) => { const g = grab[i]; if (!g.on) return; g.on = false; g.armed = false; mine[i] = grips[i] = false; const o = grab[1 - i]; if (o.on) hang(o); else P.settle = true; };
  /** From here on the scan hangs on this hand as it is now. */
  function hang(g) { r_.copy(g.q).invert(); g.rp.copy(P.tp).sub(g.p).applyQuaternion(r_); g.rq.copy(r_).multiply(P.tq); }
  function pair() { a_.subVectors(grab[1].p, grab[0].p); two.d = Math.max(0.03, a_.length()); two.dir.copy(a_).normalize(); two.s = P.ts; two.q.copy(P.tq); two.rel.copy(P.tp).sub(b_.addVectors(grab[0].p, grab[1].p).multiplyScalar(0.5)); }
  function hands(dt, t, play) {
    if (!ran && F && (sA_ > 0 || leaving)) fade(Math.min(dt, 0.05), false); ran = false;      // other walls stand there by now and step() is not called any more
    handled = now; const own0 = mine[0], own1 = mine[1]; mine[0] = mine[1] = grips[0] = grips[1] = false; if (!scan || look !== MINE || jump || leaving || W < 0.4 || !play || !play.presenting) { if (grab[0].on) let_(0); if (grab[1].on) let_(1); return; }
    for (let i = 0; i < 2; i++) {
      const g = grab[i], h = kit.hands[i], /* the page counts our own hold among the toys */ wand = h.kind === 'wand', M = kit.mods && kit.mods.palm, taken = kit.hold[i] || play.toysHold[i] && !(i ? own1 : own0) || play.free < 0.4 || M && M.open && (M.hand === i || h.palm.distanceTo(M.group.position) < 0.16); if (taken || !(h.kind === 'skin' || wand)) { let_(i); g.armed = false; continue; }
      if (!h.live) { g.lost += dt; if (g.on && g.lost < 0.4) { claim(i, false); continue; } let_(i); g.armed = false; continue; } g.lost = 0;
      const c = Math.max(h.pinch, h.fist, wand ? h.trig || 0 : 0), fist = h.fist > h.pinch; a_.copy(fist || wand ? h.palm : h.pp); if (!g.on) g.p.copy(a_); else g.p.lerp(a_, 1 - Math.exp(-dt / 0.03)); m_.makeBasis(h.A, b_.crossVectors(h.F, h.A).normalize(), h.F); q_.setFromRotationMatrix(m_); if (!g.on) g.q.copy(q_); else g.q.slerp(q_, 1 - Math.exp(-dt / 0.05));
      if (c < 0.35) { g.armed = true; if (g.on) let_(i); } else if (c > 0.62 && g.armed && !g.on) { g.armed = false; b_.copy(a_).applyMatrix4(sInv); const pad = 0.05 / P.s; if (Math.abs(b_.x) < box.x + pad && Math.abs(b_.y) < box.y + pad && Math.abs(b_.z) < box.z + pad && !(kit.tool && kit.tool())) { g.on = true; P.settle = false; hang(g); if (grab[1 - i].on) pair(); kit.buzz(i, 0.4, 22); } }
      if (g.on) claim(i, fist);
    }
    const A = grab[0], B = grab[1]; if (A.on && B.on) { kit.mute.pair = 1; a_.subVectors(B.p, A.p); const d = Math.max(0.03, a_.length()); a_.divideScalar(d); const s = clamp(two.s * d / two.d, 0.05, 40); r_.setFromUnitVectors(two.dir, a_); P.tq.copy(r_).multiply(two.q); b_.addVectors(A.p, B.p).multiplyScalar(0.5); P.tp.copy(two.rel).multiplyScalar(s / two.s).applyQuaternion(r_).add(b_); P.ts = s; P.life = null; }
    else if (A.on || B.on) { const g = A.on ? A : B; P.tq.copy(g.q).multiply(g.rq); P.tp.copy(g.rp).applyQuaternion(g.q).add(g.p); P.life = null; }
  }
  const claim = (i, fist) => { mine[i] = true; grips[i] = fist; kit.hold[i] = 'scan'; kit.mute.hand[i] = Math.max(kit.mute.hand[i], 1); };

  // ---- 🖱️ a mouse, or fingers on glass ----
  const drag = { n: 0, a: null, b: null, y: 0, hit: V3(), rel: V3(), yaw0: 0, q0: Q4(), far: 1, moved: 0, wide: 1, s0: 1, tilt: 0, poke: 0, at: V3(), air: false, fwd: V3(0, 0, -1), deep: 1, turn: false }; let shift = false; const onKey = (e) => { shift = e.shiftKey; }; if (typeof addEventListener === 'function') { addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true); }
  /** Where a line meets the box of the scan, in metres along it, or -1. From inside of it nothing is hit: whoever stands in a scan wants to look round. */
  function meet(o, d) { a_.copy(o).applyMatrix4(sInv); b_.copy(o).add(d).applyMatrix4(sInv).sub(a_); let lo = 0, hi = 1e9; for (let k = 0; k < 3; k++) { const x = a_.getComponent(k), v = b_.getComponent(k), h = box.getComponent(k) * 1.04; if (Math.abs(v) < 1e-9) { if (Math.abs(x) > h) return -1; continue; } const p = (-h - x) / v, q = (h - x) / v; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); } return lo > 0 && lo < hi ? lo : -1; }
  const flat = (r, out) => { if (drag.air) return out.copy(r.o).addScaledVector(r.d, drag.far * drag.deep / Math.max(0.15, r.d.dot(drag.fwd))); const y = r.d.y, k = Math.abs(y) > 0.02 ? (drag.y - r.o.y) / y : -1, l = k > 0.2 ? Math.min(k, 7 / Math.max(0.2, Math.hypot(r.d.x, r.d.z))) : drag.far; return out.copy(r.o).addScaledVector(r.d, Math.min(l, 8)); }, side = (r) => Math.atan2(-r.d.x, -r.d.z), gap = () => Math.max(0.01, drag.a.d.angleTo(drag.b.d));
  const floats = (foot = P.tp.y - tall(P.tq, P.tup, P.ts)) => !kit.room.surfaces.some((s) => s.gone < 0.5 && s.m.elements[5] > 0.9 && Math.abs(foot - s.m.elements[13]) < 0.03);
  /** What stands on something is pushed about on it, what hangs in the air goes where the finger goes. */
  function begin() { const r = drag.a, foot = P.tp.y - tall(P.tq, P.tup, P.ts); drag.air = floats(foot); drag.fwd.copy(kit.camera.getWorldDirection(b_)); drag.deep = Math.max(0.15, r.d.dot(drag.fwd)); flat(r, a_); drag.rel.copy(P.tp).sub(a_); drag.yaw0 = side(r); drag.q0.copy(P.tq); drag.turn = shift; }
  function point(phase, id, o, d) {
    if (phase === 'down') {
      if (!scan || look !== MINE || leaving || W < 0.4 || sA_ < 0.5 || kit.presenting() || drag.n > 1 || kit.mods && kit.mods.snap && kit.mods.snap.on) return false; const l = meet(o, d); if (l < 0 && !drag.n || drag.n && l < 0 && drag.a.d.angleTo(d) > 0.5) return false; if (!drag.n) { const wall = kit.room.hit && kit.room.hit(o, d, 12); if (wall && wall.s && wall.s.kind !== 'floor' && wall.s.kind !== 'table' && wall.d < l - 0.05) return false; }
      const r = { id, o: V3().copy(o), d: V3().copy(d) }; if (!drag.n) { drag.a = r; drag.n = 1; drag.far = l; drag.hit.copy(o).addScaledVector(d, l); drag.y = drag.hit.y; drag.moved = 0; drag.d0 = V3().copy(d); P.settle = false; begin(); } else { drag.b = r; drag.n = 2; drag.wide = gap(); drag.s0 = P.ts; drag.moved = 1; } return true; }
    const r = drag.a && drag.a.id === id ? drag.a : drag.b && drag.b.id === id ? drag.b : null; if (!r) return false; if (d && phase !== 'cancel') { r.o.copy(o); r.d.copy(d); }
    if (phase === 'move') { if (drag.n === 1) { drag.moved = Math.max(drag.moved, drag.d0.angleTo(r.d) > 0.012 ? 1 : 0); if (!drag.moved) return true; if (shift !== drag.turn) begin(); if (shift) P.tq.setFromAxisAngle(UP, (side(r) - drag.yaw0) * 3.2).multiply(drag.q0); else { flat(r, a_).add(drag.rel); P.tp.x = clamp(a_.x, o.x - 8, o.x + 8); P.tp.z = clamp(a_.z, o.z - 8, o.z + 8); if (drag.air) P.tp.y = clamp(a_.y, 0.05, 3); } P.life = null; } else size(drag.s0 * gap() / drag.wide); return true; }
    if (drag.n === 2) { drag.a = r === drag.a ? drag.b : drag.a; drag.b = null; drag.n = 1; drag.d0.copy(drag.a.d); drag.y = Math.min(drag.y, P.tp.y); drag.far = Math.max(0.3, a_.copy(P.tp).sub(o).length()); begin(); return true; }
    if (phase === 'up' && !drag.moved) { drag.at.copy(drag.hit).addScaledVector(r.d, 0.06 * Math.min(1, P.s)); drag.poke = 0.16; } drag.n = 0; drag.a = null; P.settle = true; return true;
  }
  /** Larger or smaller: from the foot if it stands on something, from the middle if it hangs in the air. */
  function size(s) { const air = floats(), was = tall(P.tq, P.tup, P.ts); P.ts = clamp(s, 0.05, 40); if (!air) P.tp.y += tall(P.tq, P.tup, P.ts) - was; P.life = null; }
  function wheel(o, d, dy) { if (!scan || look !== MINE || W < 0.4 || kit.presenting() || meet(o, d) < 0) return false; size(P.ts * Math.exp(-clamp(dy, -150, 150) * 0.0014)); return true; }

  // ---- the three beads ----
  function upright() { if (!scan) return; const foot = P.tp.y - tall(P.tq, P.tup, P.ts); P.way = (P.way + 1) % 6; P.tup.copy(WAYS[P.way]); if (P.life) { P.life.way = P.way; } P.tp.y = foot + tall(P.tq, P.tup, P.ts); }
  function life() { if (!scan || leaving) return; if (jump) { jump = null; return; } jump = lifeNow; if (!P.life && F && S.U.sVoid.value < 0.5 && Math.max(box.x, box.z) / scan.fit > 0.5) kit.say('The real room is still there. It shows through on the floor', 7); }
  function lifeNow() { if (!scan) return; if (P.life) { const l = P.life; P.life = null; P.tp.copy(l.p); P.tq.copy(l.q); P.ts = l.s; P.tp.y = l.foot + tall(P.tq, P.tup, P.ts); return; } const l = { p: P.tp.clone(), q: P.tq.clone(), s: P.ts, foot: P.tp.y - tall(P.tq, P.tup, P.ts) }; let y = 0; for (const s of kit.room.surfaces) if (s.kind === 'floor' && s.gone < 0.5 && !s.built) { y = s.m.elements[13]; break; }
    a_.set(0, 0, 1).applyQuaternion(P.tq); P.tq.setFromAxisAngle(UP, Math.atan2(a_.x, a_.z)); P.ts = 1 / scan.fit; P.tp.set(F ? F.eye.x : 0, y + tall(P.tq, P.tup, P.ts), F ? F.eye.z : 0); P.life = l; }      // whoever stood a scan at an angle in the hand wants its floor level under the feet
  let input = null; const ENDS = '.ply,.splat,.spz,.ksplat';
  function ask() {
    if (kit.presenting()) { kit.say('Open the file on the page first, then come back in', 8); return; } if (!input) { input = document.createElement('input'); input.type = 'file'; input.accept = ENDS; input.hidden = true; input.setAttribute('aria-label', 'Open a scan'); input.addEventListener('change', () => { const f = input.files && input.files[0]; if (f) open(f, null); input.value = ''; }); document.body.appendChild(input); } input.click(); }
  const ART = { open: 'M4 19.500V6.500h5.500l2 2.500H20v10.500zM12 17v-5M9.500 14.200L12 11.700l2.500 2.500', up: 'M12 20.500V4M7.500 8.500L12 4l4.500 4.500M5 20.500h14', life: 'M12 3a2 2 0 1 0 .1 0M12 7.500v7M8 10h8M12 14.500L9 21M12 14.500l3 6.500M3.500 3v18M2 3h3M2 21h3', away: 'M5 7h14M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10 10.500v6M14 10.500v6' };
  const bead = (id, word, hue, svg, does, press, lit = () => false) => ({ t: 'bead', id, word, hue, svg, does, press, lit }), B1 = bead('splat-open', 'Open a scan', '#FF7A52', ART.open, 'A ply, splat or spz file. It stays on your device', () => ask(), () => !!busy), B2 = [bead('splat-up', 'Turn upright', '#12D4FF', ART.up, 'The next of six ways up', upright), bead('splat-life', 'Life size', '#B04BFF', ART.life, 'As large as it was. Press again to shrink it', life, () => !!P.life !== !!jump), bead('splat-away', 'Take away', '#E0004F', ART.away, 'It is forgotten here. The file stays where it is', () => { const to = before < MINE ? before : 0; leave(); if (look === MINE) goTo(to); if (look === MINE) show(to); kit.changed && kit.changed(); })], R1 = [B1], R2 = [B1, ...B2];
  const there = () => !!scan && leaving !== 1, rows = () => (there() ? R2 : R1).slice();      // a list of its own for whoever asks: the page takes a bead out of it
  const note = () => (busy ? `Opening. ${Math.round(part * 100)} %` : look === MINE && there() ? `${scan.name}. ${scan.drawn && scan.drawn < scan.total ? `${many(scan.drawn)} of ${many(scan.total)}` : many(scan.n)} splats` : '');

  // ═══════════════════════════════════════════════════════════════ 💕 what the page calls ═══
  const LOOKS = [
    { id: 'strokes', word: 'Strokes', does: 'Thick paint that runs in long streams', hue: '#FF12A8', svg: 'M3 8c4-5 8 3 12-1 2-2 4-2 6-1M3 13.500c4-5 8 3 12-1 2-2 4-2 6-1M3 19c4-5 8 3 12-1 2-2 4-2 6-1' },
    { id: 'petals', word: 'Petals', does: 'Drifts of flowers. They part before your hand', hue: '#FF7A52', svg: 'M12 10.500c-3-2-3-6 0-7.500 3 1.500 3 5.500 0 7.500zM12 13.500c3 2 3 6 0 7.500-3-1.500-3-5.500 0-7.500zM10.500 12c-2 3-6 3-7.500 0 1.500-3 5.500-3 7.500 0zM13.500 12c2-3 6-3 7.500 0-1.500 3-5.500 3-7.500 0z' },
    { id: 'reef', word: 'Reef', does: 'Small plants along the floor, light of water above', hue: '#12D4FF', svg: 'M12 21v-7M12 14c-1-4-5-3-6-8M12 14c1-4 5-3 6-8M12 14V4M8.500 10.500C8 8 9 6 8.500 3.500M15.500 10.500C16 8 15 6 15.500 3.500M4 21h16' },
    { id: 'galaxy', word: 'Galaxy', does: 'Dark clouds, a band of light and slow stars', hue: '#7A3BFF', svg: 'M12 12c1-2 4-1 4 1.500 0 3.500-5 4.500-7.500 2C5 12 7.500 6 13 6c4 0 7 2.500 7.500 5.500M12 12c-1 2-4 1-4-1.500M5 4.500h.1M19 19h.1M4.500 18h.1M12 12h.1' },
    { id: 'scan', word: 'My scan', does: 'The scan you opened. Take it in your hands', hue: '#FF4BBF', svg: 'M12 3.500l7.500 4.200v8.600L12 20.500l-7.500-4.200V7.700zM12 8.500h.1M9 11h.1M15 11h.1M12 13h.1M9 15h.1M15 15h.1M12 17.300h.1', off: () => !there() }];
  function show(i, at = false) { i = clamp(i | 0, 0, MINE); if (i === MINE && !there()) return false; rest = false; if (i === MINE && look !== MINE) before = look; look = i; if (i !== MINE) { roomLook = i; if (at && bank && bank.look !== i) for (const g of G) g.x = 0; } if (at) { cover = i !== MINE ? 1 : 0; if (i !== MINE) for (let q = 0; q < 4; q++) coat[q] = q === i ? 1 : 0; for (const g of G) g.x = i !== MINE && bank && bank.look === i ? 1 : 0; } return true; }      // the scan takes its own time, also when nobody can see the change
  function step(f) {
    const began = performance.now(), dt = clamp(f.dt || 0.016, 0.001, 0.05); F = f; now += dt; const w_ = clamp(f.w || 0); falling = w_ < W || w_ <= 0; W = w_; const T = clamp(f.tier | 0, 0, light ? 2 : 3); if (tier < 0) tier = T; if (T < tier) { tier = T; lowT = now; highT = 0; } else if (T > tier) { highT += dt; if (now - lowT > 2 && highT > 0.5 || lowT === 0) tier = T; } else highT += dt;
    if (handled !== now - dt && now - handled > 0.2 && scan && f.play) { hands(dt, f.t, f.play); handled = -1; } stepRoom(dt); stepScan(dt); ms = ease(ms, performance.now() - began, dt, 0.4);
  }
  /** Before anybody sees it: the first look is sown and its colours are translated for the chip, a few milliseconds at a time. */
  async function warm() {
    if (freed) return; const breath = () => new Promise((r) => setTimeout(r, 0)); const lv = kit.play ? kit.play.level | 0 : 3; if (tier < 0) tier = clamp(lv >> 1, 0, light ? 2 : 3);
    if (!compiled) { compiled = true; blots.visible = veil.visible = true; const was = group.visible; group.visible = true; let c = null; try { c = renderer.compileAsync(group, kit.camera, kit.scene); } catch { /* at the first picture then */ } blots.visible = veil.visible = false; group.visible = was; try { await Promise.race([c, new Promise((r) => setTimeout(r, 6000))]); } catch { /* the same */ } }
    if (!S.n || bank && bank.look === roomLook || freed) return; const g = sow(roomLook, tier); for (;;) { const got = work(g, 8); if (got !== undefined) { if (got && !bank && !freed) { next = got; texOf(next); renderer.initTexture(next.tex); swap(); revSeen = got.rev; } return; } await breath(); if (freed) return; }
  }
  function free() { freed = true; away(); toss(bank); toss(next); bank = next = job = null; own.tD.value = null; geo.dispose(); sGeo.dispose(); blots.material.dispose(); veil.material.dispose(); if (scanMat) scanMat.dispose(); if (well) well.material.dispose(); stand.clear(); stand.removeFromParent(); group.clear(); if (input) { input.remove(); input = null; } if (typeof removeEventListener === 'function') { removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); } }
  return { group, LOOKS, show, step, warm, free, rows, note, open, hands, mine, grips, point, wheel, hush() { rest = true; }, end() { let_(0); let_(1); drag.n = 0; drag.a = drag.b = null; }, away: leave, get look() { return look; }, get scan() { return there() ? { n: scan.n, total: scan.total, drawn: scan.drawn, name: scan.name } : null; }, get busy() { return !!busy; },
    get tris() { return 2 * ((blots.visible ? geo.instanceCount : 0) + (veil.visible ? S.geo.drawRange.count / 6 : 0) + (cloud && cloud.visible ? sGeo.instanceCount : 0) + (well && well.visible ? S.geo.drawRange.count / 6 : 0)); }, get draws() { return (blots.visible ? 1 : 0) + (veil.visible ? 1 : 0) + (cloud && cloud.visible ? 1 : 0) + (well && well.visible ? 1 : 0); }, get mb() { return ((bank ? bank.data.byteLength * 2 : 0) + (next && next !== bank ? next.data.byteLength * 2 : 0) + iA.array.byteLength * 2 + (scan ? scan.rows * 32768 + scan.n * 12 : 0)) / 1048576; }, get cost() { return ms; },
    get bench() { return { get bank() { return bank; }, get next() { return next; }, get job() { return !!job; }, G, own, blots, veil, stand, solid, get well() { return well; }, get seen() { return sA_; }, get cloud() { return cloud; }, P, box, tips, grab, drag, get scan() { return scan; }, get tier() { return tier; }, get keep() { return keep; }, sow, work, labour, sM, sOwn, sA: () => sA, get part() { return part; }, upright, life, SORRY, COV, meet, WAYS, TIER }; } };
}
