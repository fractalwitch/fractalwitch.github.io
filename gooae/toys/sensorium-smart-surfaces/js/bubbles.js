/** 🫧 Bubbles: soap film, and everything it does by itself: how it looks, flies, clings, rests, is carried and bursts. What blows them is js/blowers.js.
 *
 *  makeBubbles(kit) -> { group, count, cap, blow, film, seat, step, poke, ray, pop, hold, wind, on, hear, news, get, near, clear, warm, free, cost, bench }
 *
 *  blow({ x,y,z, dx,dy,dz, speed, r, hue, kind, note, seed, inside, by, lips }) -> id (1, 2, 3 …) or 0
 *      x,y,z middle of the bubble in metres; dx,dy,dz where to, speed in m/s; r radius in metres (0.004 to 0.45); hue 0..1 or undefined; kind 'ball' 'tiny' 'foam' 'giant' 'horn' 'nest';
 *      note any number, handed back at the pop; seed a whole number (left out: one is made); inside: the id of the bubble it is born in, or 'spark' / 'pearl' for a thing that floats in it; by: 0 or 1, the hand; lips: true when a breath makes it, so it may begin close to one's own face
 *  film(i, o | null)  i 0..15, whatever numbers the caller likes, each stays until it is set to null. o may be one object used again and again:
 *      { x,y,z, nx,ny,nz, ux,uy,uz, r, ry, shape, swell, bag, lx,ly,lz, hue, seed, a }
 *      middle of the loop, n = the way the wind goes, u = up in the plane of the loop, r half width, ry half height (= r), shape 'ring' 'heart' 'star' 'petal' 'rope' (a line above, a slack rope below),
 *      swell 0 flat … 1 about to let go, bag = radius of the bubble it will be (>= r), l = how far its tip is dragged along, in metres, a = 0..1 how much of it is there
 *  seat(o, out) -> out.x,y,z,r: where blow() has to put the bubble that leaves this film, so that nothing jumps
 *  step(dt, t, play)  reads play.hands itself: fingers pop, palms carry, wakes push. Nobody else has to call poke or hold for the visitor's own hands
 *  poke(x,y,z, r, vx,vy,vz) -> id that popped or 0      for a pointer, a wand, a toy
 *  ray(ox,oy,oz, dx,dy,dz, far, going) -> id or 0       what a pointer hits. going: it is still pressed from the last one, so what was inside that one is spared for a moment
 *  pop(id, by) -> bool      hold(k, x,y,z, nx,ny,nz, r, vx,vy,vz) a palm that is not one of play.hands: k 0..3, call it every frame while it is there
 *  wind(x,y,z, vx,vy,vz, r)     a breath of air there, for one frame
 *  on('born' | 'pop' | 'touch' | 'join', cb)  cb(e): ONE object used again: { id, x,y,z, r, hue, kind, note, by, mine, inside, who }. A listener of 'pop' that answers true has made the sound itself; else there is a small wet tick
 *  hear(q, m) = news(q, m)      the `ev` 'bubble' of somebody else. Births and pops of one's own are sent from step() through kit.net()
 *
 *  A frame: air, hands and walls push -> bubbles push each other and find the walls they share -> age -> sorted from far to near -> one buffer, one draw call. Films in loops and the drops of a pop share the second.
 *  A bubble is not a mesh: 80 triangles are its envelope, and in every pixel the ray of that eye is cut with the film itself, front and back. So two reflections of one window come out by themselves,
 *  upright on the near skin and upside down on the far one, the rim is as fine as the screen allows, and two that touch share one flat wall. 💀 */
export function makeBubbles(kit) {
  const { THREE, room, clamp, mix, ss, ease, U, light } = kit, TAU = Math.PI * 2, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), hyp = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);
  const MAX = 184, STRIDE = 48, FILMS = 16, FU = 12, FV = 32, RECS = 24, DROPS = 26, FACE = 0.35;
  const KINDS = ['ball', 'tiny', 'foam', 'giant', 'horn', 'nest'], SHAPES = { ring: 0, heart: 1, star: 2, petal: 3, rope: 4 };
  const rnd = (s, k) => { const x = Math.sin(s * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }, back = (x) => { x = clamp(x) - 1; return 1 + x * x * (2.6 * x + 1.6); };

  // ═══════════════════════════════════════════════════════════════ 🌈 the colours of a thin film ═══
  /** What white light is after a soap film has sent part of it back, for every way through it from 0 to 1600 nanometres: worked out over the whole spectrum, so the orders come as they do in a real one:
   *  black, silver, bronze, magenta, blue, teal, gold, magenta. Then a jeweller has been at it: greens lean to teal, yellows to rose gold, and what a real eye sees as washed out keeps its fire. */
  function colours() {
    const N = 256, d = new Uint8Array(N * 4), g = (l, m, a, b) => Math.exp(-0.5 * ((l - m) * (l < m ? a : b)) ** 2);
    for (let i = 0; i < N; i++) {
      const path = i / (N - 1) * 1600; let X = 0, Y = 0, Z = 0, W = 0;
      for (let l = 390; l <= 730; l += 5) { const s = Math.sin(Math.PI * path / l) ** 2, y = 0.821 * g(l, 568.8, 0.0213, 0.0247) + 0.286 * g(l, 530.9, 0.0613, 0.0322); X += s * (0.362 * g(l, 442, 0.0624, 0.0374) + 1.056 * g(l, 599.8, 0.0264, 0.0323) - 0.065 * g(l, 501.1, 0.0490, 0.0382)); Y += s * y; Z += s * (1.217 * g(l, 437, 0.0845, 0.0278) + 0.681 * g(l, 459, 0.0385, 0.0725)); W += y; }
      X /= W; Y /= W; Z /= W; let c = [3.24 * X - 1.54 * Y - 0.50 * Z, -0.97 * X + 1.88 * Y + 0.04 * Z, 0.056 * X - 0.20 * Y + 1.057 * Z];
      const lum = clamp(Y), fire = mix(1.15, 2.1, ss(200, 1000, path)); c = c.map((v) => Math.max(0, lum + (v - lum) * fire)); let [r, G, b] = c;
      const green = Math.max(0, G - Math.max(r, b)), gold = Math.max(0, Math.min(r, G) - b); b += green * 1.15; G -= green * 0.10; G -= gold * 0.26; r += gold * 0.14; b += gold * 0.30; { const red = Math.max(0, r - Math.max(G, b)); b += red * 0.24; G += red * 0.05; }
      const top = Math.max(r, G, b, 1e-4), k = Math.min(1, 1 / top) * mix(1, 1.12, ss(300, 900, path)); d[i * 4] = 255 * clamp((r * k) ** 0.62); d[i * 4 + 1] = 255 * clamp((G * k) ** 0.72); d[i * 4 + 2] = 255 * clamp((b * k) ** 0.62); d[i * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(d, N, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.needsUpdate = true; return t;
  }
  const v3 = (v) => `vec3(${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)})`, frame = (x, y, z) => { const A = V3(x, y, z).normalize(), X = V3().crossVectors(V3(0, 1, 0), A).normalize(), Y = V3().crossVectors(A, X); return `${v3(A)},${v3(X)},${v3(Y)}`; };
  const LOOK = `${kit.glsl.PAL}
uniform float uT,uVoid,uFine,uRun; uniform sampler2D tL;
vec3 thin(float th,float c){ return texture(tL,vec2(th*sqrt(1.-(1.-c*c)*.565),.5)).rgb; }
// an arched window with a cross in it: everybody has seen that one in a soap bubble
float pane(vec3 r,vec3 A,vec3 X,vec3 Y,vec2 s,float soft){ float k=dot(r,A); if(k<.08) return 0.; vec2 p=vec2(dot(r,X),dot(r,Y))/k; float y0=s.y-s.x,e=p.y>y0?length(vec2(p.x,p.y-y0))-s.x:max(abs(p.x)-s.x,abs(p.y)-s.y); if(e>soft) return 0.;
  return smoothstep(soft,-soft,e)*(1.-.72*(1.-smoothstep(.012,.012+soft,abs(p.x))))*(1.-.72*(1.-smoothstep(.012,.012+soft,abs(p.y-.02)))); }
// the light of the room as a bubble sees it: goo that glows round the horizon, violet above, and two windows on opposite sides, so there is one from wherever one looks
vec3 lights(vec3 r,float soft){ float y=r.y,a=r.x*.8+r.z*.6; vec3 C=mix(vec3(.10,.018,.17),vec3(.34,.20,.72),smoothstep(-.35,1.,y)); C+=mix(vec3(.95,.10,.56),vec3(.12,.56,.98),.5+.5*sin(a*2.2+.6))*exp(-pow((y+.10)*3.1,2.))*.72;
  C=mix(C*1.15+vec3(.10,.09,.11),C,uVoid);
  float w=pane(r,${frame(-0.55, 0.62, -0.62)},vec2(.34,.50),soft); if(w>0.) C+=vec3(1.,.93,.92)*w*3.5;
  w=pane(r,${frame(0.70, 0.42, 0.60)},vec2(.26,.36),soft); if(w>0.) C+=vec3(.66,.92,1.)*w*2.8;
  return C; }
/** How thick the film is at a place of the unit ball: it runs down, so it is thin above and thick below, and warm air stirs it into scrolls. k: thickness, spot, seed, turn */
float flows(vec3 u,vec4 k){ float s=.5-.5*u.y,a=k.w+1.15*sin(u.y*2.2+k.z)*(.4+s),ca=cos(a),sa=sin(a),t=uT*.26*uRun+k.z*3.; vec3 q=vec3(u.x*ca-u.z*sa,u.y*1.25,u.x*sa+u.z*ca)*1.25+k.z*vec3(1.,2.7,4.1);
  q+=.80*sin(q.yzx*1.5+vec3(t,t*.8,-t*.6)); q+=.46*sin(q.zxy*2.7-vec3(t*.7,-t*.5,t)); float f=0.; if(uFine>.5){ q+=.21*sin(q.yzx*5.3+vec3(-t,t*1.3,t*.9)); q+=.10*sin(q.zxy*9.7+vec3(t*1.6,-t,t*1.2)); f=.17*sin(q.x*5.3+q.z*4.1-q.y*2.)+.07*sin(q.y*13.+q.x*8.); }
  float n=.62*sin(q.x*1.6+q.y*2.1)+.38*sin(q.z*2.9-q.x*1.9)+f; float th=k.x*(.10+.90*pow(s,.72))*(1.+.42*n*(.30+.70*s))+.045*n*k.x;
  return max(th,0.)*smoothstep(k.y*.62,k.y*1.12+.012,s+.035*n+step(k.y,.001)); }
/** One skin of film: n to whoever looks, v the way of the look. rgb is light that comes back, a what is lost of the light behind it. Hardly anything in the middle, nearly everything at the rim. */
vec4 skin(vec3 n,vec3 v,float th,float hue,float soft){ float c=clamp(-dot(n,v),0.,1.),g=1.-c,g3=g*g*g; vec3 C=thin(th,c); if(hue>=0.) C=mix(C,C*(.35+1.5*pal(hue+.25*th)),.45);
  vec3 L=lights(reflect(v,n),soft); float lit=max(max(C.r,C.g),C.b); vec3 rgb=C*(L*(.19+1.35*g3)+vec3(.085,.07,.105)+vec3(.46,.40,.54)*g*g)+vec3(.17,.11,.26)*g3*g;
  return vec4(rgb,clamp(lit*(.05+.18*g+.55*g3)+.10*g*g*g3,0.,.92)); }
vec4 on(vec4 a,vec4 b){ return a+b*(1.-a.a); }`;

  // ═══════════════════════════════════════════════════════════════ 💕 the bubble ═══
  const VERT = `${kit.glsl.HEAD}
in vec3 position; in vec4 iA,iB,iC,iW,iT,iH,iP0,iP1,iP2,iP3,iP4,iP5; uniform mat4 viewMatrix,projectionMatrix;
out vec3 vD,vE; flat out vec4 vO,vI0,vI1,vI2,vW,vT,vH,vP0,vP1,vP2,vP3,vP4,vP5;
vec4 wall(vec4 p,mat3 S){ if(dot(p.xyz,p.xyz)<.5) return vec4(0.,0.,0.,9.); vec3 n=S*p.xyz*iA.w; float l=length(n); return vec4(n/l,p.w/l); }
void main(){ mat3 S=mat3(1.+iB.x,iB.w,iC.x,iB.w,1.+iB.y,iC.y,iC.x,iC.y,1.+iB.z),I=inverse(S); vec3 e=-(transpose(mat3(viewMatrix))*viewMatrix[3].xyz),p=iA.xyz+S*position*(iA.w*(1.075+1.15*length(iW.xyz)));
  vD=I*(p-e)/iA.w; vE=p-e; vO=vec4(I*(e-iA.xyz)/iA.w,iC.z); vI0=vec4(I[0],iC.w); vI1=vec4(I[1],iA.w); vI2=vec4(I[2],0.); vW=iW; vT=iT; vH=iH; vP0=wall(iP0,S); vP1=wall(iP1,S); vP2=wall(iP2,S); vP3=wall(iP3,S); vP4=wall(iP4,S); vP5=wall(iP5,S); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
  const FRAG = `${kit.glsl.HEAD}
in vec3 vD,vE; flat in vec4 vO,vI0,vI1,vI2,vW,vT,vH,vP0,vP1,vP2,vP3,vP4,vP5; out vec4 o;
${LOOK}
vec4 P[6];
/** how far a place is on this side of the walls it shares with others; the nearest counts */
float inside(vec3 u,int but){ float k=9.; for(int i=0;i<6;i++) if(i!=but) k=min(k,P[i].w-dot(P[i].xyz,u)); return k; }
void main(){ vec3 d=normalize(vD),q=vO.xyz-d*dot(vO.xyz,d); float q2=dot(q,q),w2=dot(vW.xyz,vW.xyz),c=dot(q,vW.xyz),R=1.+(w2>1e-7?2.5*c*c*c/w2-1.5*c*q2:0.),b=sqrt(q2),px=max(fwidth(b),1e-4)*1.4;
  if(b>R) discard; float cover=smoothstep(R,R-px,b),h=sqrt(max(R*R-q2,1e-6)),soft=clamp(px*2.6,.035,.30); P[0]=vP0; P[1]=vP1; P[2]=vP2; P[3]=vP3; P[4]=vP4; P[5]=vP5;
  mat3 I=mat3(vI0.xyz,vI1.xyz,vI2.xyz); vec3 v=normalize(vE),uF=q-d*h,uB=q+d*h; int bits=int(vH.w+.5),thing=bits&3; bits>>=2; vec4 k=vec4(vT.xy,vI0.w,vO.w); float open=cos(3.1416*vT.w),tear=step(.0005,vT.w),lw=max(.020,px*1.1);
  // a film that tears runs back from the hole in one breath, and its edge gathers all the light
  vec4 S=vec4(0.); { float e=inside(uB,-1),z=open-dot(uB,vH.xyz)+(.022*sin(dot(uB,vec3(5.,-4.,6.)))+.011*sin(dot(uB,vec3(-13.,11.,9.))))*tear,a=smoothstep(0.,px*1.5,e)*mix(1.,smoothstep(0.,.05,z),tear); if(a>.003){ vec3 n=-normalize(I*uB); vec4 s=skin(n,v,flows(uB,k),vT.z,soft); float m=exp(-e*e/(lw*lw))*.75+tear*exp(-z*z*260.)*.8; s.rgb*=1.+1.6*m; s+=vec4(vec3(.95,.72,1.)*.42,.30)*m; S=s*a*.92; } }
  if(thing>0){ float r=vI1.w,sz=clamp((thing==1?.021:.0125)/r,.12,.40); vec3 at=vec3(sin(uT*.7+k.z),.8*sin(uT*.9+k.z*2.),cos(uT*.6+k.z))*.17-vO.xyz; float t=dot(at,d); vec3 m=at-d*t; float l=length(m);
    if(thing==1){ float g=exp(-l*l/(sz*sz)*1.1),x=max(0.,1.-abs(l)/sz*.6); vec3 C=pal(vT.z>=0.?vT.z:k.z+uT*.03); S=on(vec4(C*g*.9+vec3(1.,.86,.95)*exp(-l*l/(sz*sz)*14.)+C*x*x*x*.35,g*.55),S); }
    else if(l<sz){ vec3 n=normalize(-m/sz-d*sqrt(max(0.,1.-l*l/(sz*sz)))); n=normalize(I*n); float f=1.-max(0.,-dot(n,v)); vec3 C=mix(vec3(1.,.84,.90),pal(.30+.55*f+.25*n.y),.30+.45*f)*(.62+.42*max(0.,n.y*.7+.4))+lights(reflect(v,n),.12)*(.10+.5*f*f*f); S=on(vec4(C,1.)*smoothstep(sz,sz-px*1.5,l),S); } }
  if(bits>0) for(int i=0;i<6;i++){ if((bits>>i&1)==0) continue; float f=dot(P[i].xyz,d); if(abs(f)<1e-3) continue; float t=(P[i].w-dot(P[i].xyz,vO.xyz))/f; vec3 u=vO.xyz+d*t; float l=length(u),e=min(inside(u,i),1.-l),a=smoothstep(0.,px*1.5,e)*(1.-tear); if(t<0.||a<.003) continue;
    vec3 n=normalize(I*P[i].xyz); if(dot(n,v)>0.) n=-n; vec4 s=skin(n,v,flows(vec3(u.x,u.y*.8,u.z),vec4(k.x*.8,k.yzw)),vT.z,soft); s.rgb*=1.15; S=on(s*a,S); }
  { float e=inside(uF,-1),z=open-dot(uF,vH.xyz)+(.022*sin(dot(uF,vec3(5.,-4.,6.)))+.011*sin(dot(uF,vec3(-13.,11.,9.))))*tear,a=smoothstep(0.,px*1.5,e)*mix(1.,smoothstep(0.,.05,z),tear); if(a>.003){ vec3 n=normalize(I*uF); vec4 s=skin(n,v,flows(uF,k),vT.z,soft); float m=exp(-e*e/(lw*lw))+tear*exp(-z*z*260.); s.rgb*=1.+1.6*m; s+=vec4(vec3(.95,.72,1.)*.50,.34)*m; S=on(s*a,S); } }
  o=S*cover*vW.w; }`;

  // ═══════════════════════════════════════════════════════════════ 🌀 the film in a loop, and the drops of a pop ═══ one mesh for both: whoever is not there takes no part in the drawing
  const FVERT = `${kit.glsl.HEAD}
in vec4 position; uniform mat4 viewMatrix,projectionMatrix; uniform float uT,uPx; uniform vec4 uF[${FILMS * 5}],uQ[${RECS * 3}]; out vec3 vN,vE,vU; out vec2 vC; flat out vec4 vK; flat out float vA,vHue;
float hash(float n){ return fract(sin(n*12.9898)*43758.5453); }
vec2 rim(float t,float s){ float c=cos(t),z=sin(t); if(s<.5) return vec2(c,z); if(s<1.5){ float a=1.5708-t,m=sin(a); return vec2(m*m*m,(13.*cos(a)-5.*cos(2.*a)-2.*cos(3.*a)-cos(4.*a))*.0625+.06); }
  if(s<2.5){ float k=cos(5.*t-1.5708); return vec2(c,z)*(.68+.32*k*abs(k)); } if(s<3.5) return vec2(c,z)*(.82+.18*cos(5.*t-1.5708)); return z>0.?vec2(c,-.07*z):vec2(sign(c)*pow(abs(c),.9),-pow(-z,.85)); }
vec3 cap(float u,float t,vec4 A,vec4 B,vec4 C,vec4 D,out float up){ vec3 X=normalize(cross(C.xyz,B.xyz)); float h=B.w,a,rad; if(h<.03){ rad=1.-u; up=h*(1.-rad*rad); } else { float q=(1.+h*h)/(2.*h),s=asin(min(1.,1./q)); a=(h>1.?3.14159-s:s)*(1.-u); rad=q*sin(a); up=h-q*(1.-cos(a)); }
  float k=smoothstep(0.,.8,up); vec2 e=mix(rim(t,D.w),vec2(cos(t),sin(t)),k)*rad; float ry=mix(C.w,mix(A.w,C.w,.25),k); float z=up/max(h,.2); vec3 p=A.xyz+X*(e.x*A.w)+C.xyz*(e.y*ry)+B.xyz*(up*A.w)+D.xyz*z*sqrt(max(z,0.));
  return p+B.xyz*A.w*.035*(1.-rad*rad)*sin(uT*5.+e.x*3.+e.y*2.)*(1.-k); }
void main(){ vec3 e=-(transpose(mat3(viewMatrix))*viewMatrix[3].xyz); vC=vec2(0.); vK=vec4(0.); vN=vE=vec3(0.,1.,0.); vU=vec3(0.); vA=0.; vHue=-1.;
  if(position.x<99.5){ int i=int(position.x+.5)*5; vec4 A=uF[i],B=uF[i+1],C=uF[i+2],D=uF[i+3],E=uF[i+4]; if(E.z<.004){ gl_Position=vec4(2.,2.,2.,1.); return; } float z,t=position.z*TAU,u=position.y; vec3 p=cap(u,t,A,B,C,D,z),a=cap(u+.02,t,A,B,C,D,z)-cap(u-.02,t,A,B,C,D,z),b=cap(u,t+.06,A,B,C,D,z)-cap(u,t-.06,A,B,C,D,z);
    vec3 n=cross(b,a); float l=length(n); vN=u>.985?B.xyz:l>1e-12?n/l:B.xyz; vE=p-e; vU=(p-A.xyz)/max(A.w,C.w); vU/=1.+.45*max(0.,length(vU)-1.); vK=vec4(E.w,smoothstep(.9,.0,B.w),E.y,0.); vA=E.z; vHue=E.x; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }
  else { int i=int(position.x-99.5)*3; vec4 A=uQ[i],B=uQ[i+1],C=uQ[i+2]; float j=position.y,s=B.z*7.+j,t=B.x,life=.34+.40*hash(s+3.),q=t/life; if(B.w<.004||q>=1.||t<0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
    // most of them leave in the ring where the film ended, the rest all round. They fly out, the air stops them at once, and they sink as mist does
    float y=1.-2.*(j+.5)/${DROPS}.,a=j*2.39996+B.z; y=mix(y,y*.22,step(hash(s),.62)); vec3 H=normalize(C.w>0.?vec3(.31,.86,.40):vec3(-.52,.70,.49)),X=normalize(cross(H,vec3(0.,0.,1.))),Y=cross(H,X),dir=H*y+(X*cos(a)+Y*sin(a))*sqrt(max(0.,1.-y*y));
    float f=1.-exp(-t*9.),v0=(.055+.11*hash(s+1.))*(.45+A.w*9.); vec3 p=A.xyz+dir*(A.w+min(v0,.22)*f)+C.xyz*f*.10; p.y-=.55*t*t*(.5+hash(s+5.)); vec4 m=viewMatrix*vec4(p,1.); float d=-m.z,z=(.0009+.0015*hash(s+2.))*(.7+min(A.w*8.,1.5))*(1.-.5*q),least=max(d*uPx*1.15,1e-5); vA=B.w*min(1.,z/least)*(1.-q*q)*smoothstep(.12,.30,d); z=max(z,least);
    vC=position.zw; vHue=B.y; vK=vec4(0.,0.,0.,1.+hash(s+4.)); m.xy+=position.zw*z; gl_Position=projectionMatrix*m; } }`;
  const FFRAG = `${kit.glsl.HEAD}
in vec3 vN,vE,vU; in vec2 vC; flat in vec4 vK; flat in float vA,vHue; out vec4 o;
${LOOK}
void main(){ if(vK.w>.5){ float r=dot(vC,vC); if(r>1.) discard; float g=1.-r; vec3 C=mix(pal(vHue+vK.w*.4),vec3(1.,.92,.98),.45*g); float a=(g*g*.55+smoothstep(.5,0.,length(vC-vec2(-.25,.3)))*.55)*vA; o=vec4(C*a,a*.7); return; }
  vec3 v=normalize(vE),n=normalize(vN); if(dot(n,v)>0.) n=-n; vec4 s=skin(n,v,flows(vec3(vU.x,clamp(vU.y,-1.,1.),vU.z),vec4(vK.x,0.,vK.z,0.)),vHue,.07); s*=1.+1.5*vK.y; o=s*vA; }      // a flat film shows its whole colour at once: that is what one looks at before one blows`;

  // ---- what is handed to the graphics ----
  const data = new Float32Array(MAX * STRIDE), geo = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1).setUsage(THREE.DynamicDrawUsage), some = { start: 0, count: 0 };
  { const s = new THREE.IcosahedronGeometry(1, 1), p = s.attributes.position; geo.setAttribute('position', p); ['iA', 'iB', 'iC', 'iW', 'iT', 'iH', 'iP0', 'iP1', 'iP2', 'iP3', 'iP4', 'iP5'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); geo.instanceCount = 0; }
  const own = { tL: { value: colours() }, uFine: { value: 1 }, uRun: { value: 1 } }, fF = new Float32Array(FILMS * 20), fQ = new Float32Array(RECS * 12), geo2 = new THREE.BufferGeometry(), filmI = FU * FV * 6;
  { const p = [], ix = []; for (let f = 0; f < FILMS; f++) { const b = p.length / 4; for (let i = 0; i <= FU; i++) for (let j = 0; j <= FV; j++) p.push(f, i / FU, j / FV, 0); for (let i = 0; i < FU; i++) for (let j = 0; j < FV; j++) { const a = b + i * (FV + 1) + j, c = a + FV + 1; ix.push(a, a + 1, c, c, a + 1, c + 1); } }
    for (let k = 0; k < RECS; k++) for (let j = 0; j < DROPS; j++) { const b = p.length / 4; p.push(100 + k, j, -1, -1, 100 + k, j, 1, -1, 100 + k, j, 1, 1, 100 + k, j, -1, 1); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } geo2.setAttribute('position', new THREE.Float32BufferAttribute(p, 4)); geo2.setIndex(ix); }
  const group = new THREE.Group(), add = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; o.visible = false; group.add(o); return o; };
  const wet = add(geo, kit.raw(VERT, FRAG, { ...kit.over, side: THREE.FrontSide }, own), 5.5), loops = add(geo2, kit.raw(FVERT, FFRAG, { ...kit.over, side: THREE.DoubleSide, forceSinglePass: true }, { ...own, uF: { value: fF }, uQ: { value: fQ } }), 5.6);

  // ═══════════════════════════════════════════════════════════════ ♾️ records ═══ all made now
  const make = () => ({ id: 0, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.03, R: 0.03, g: 1, gv: 0, t: 0, age: 0, life: 15, seed: 1, hue: -1, kind: 0, note: 0, by: -1, who: '', mine: true, S: new Float32Array(6), dS: new Float32Array(6), w: new Float32Array(3), dw: new Float32Array(3), om: 20, tau: 0.4, th: 0.8, spin: 0, turn: 0.1,
    out: null, outId: 0, thing: 0, s: null, rest: 0, hops: 0, still: 0, held: 0, squeeze: 0, a: 1, spare: 0, lips: false, burst: -1, hx: 0, hy: 1, hz: 0, doom: -1, pl: new Float32Array(24), np: 0, wall: 0, key: 0, mates: 0, had: 0, joined: 0, told: 0, full: true, sx: 0, sz: 0, flat: 1 });
  const POOL = Array.from({ length: MAX }, make), L = [], F = Array.from({ length: FILMS }, () => ({ on: false, a: 0, want: 0, x: 0, y: 0, z: 0, r: 0.03, px: 0, py: 0, pz: 0, lx: 0, ly: 0, lz: 0, vx: 0, vy: 0, vz: 0, fresh: true, swell: 0, seenAt: -9 })), Q = Array.from({ length: RECS }, () => ({ t: 9, on: false }));
  const ears = { born: [], pop: [], touch: [], join: [] }, E = { id: 0, x: 0, y: 0, z: 0, r: 0, hue: 0, kind: 'ball', note: 0, by: -1, mine: true, inside: 0, who: '' };
  const winds = new Float32Array(8 * 7), palms = Array.from({ length: 6 }, () => ({ on: 0, i: -1, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, r: 0.07, vx: 0, vy: 0, vz: 0 })), HD = new Float32Array(17 * 3), HV = new Float32Array(17 * 3), balls = new Float32Array(48 * 7), planes = Array.from({ length: 16 }, () => ({ s: null, nx: 0, ny: 1, nz: 0, o: 0 }));
  let windN = 0, HN = 0, ballN = 0, planeN = 0, ids = 0, serial = 1 + Math.floor(Math.random() * 900000), qAt = 0, recent = 0, now = 0, cost = 0, cap = light ? 60 : 160, calm = false, play = null, turnN = room.turned ? room.turned.n : 0, fine = 1, sayAt = 0, waves = null, waveN = 0, dirtyF = true, ticks = 4, baked = null, crests = 0, lastPop = -9, lookT = -9;
  const _a = V3(), _b = V3(), flown = new WeakMap();

  // ---- telling ----
  function emit(what, b, by = -1) { E.id = b.id; E.x = b.x; E.y = b.y; E.z = b.z; E.r = b.R; E.hue = b.hue; E.kind = KINDS[b.kind]; E.note = b.note; E.by = by; E.mine = b.mine; E.inside = b.outId || (b.thing === 1 ? 'spark' : b.thing === 2 ? 'pearl' : 0); E.who = b.who; let done = false; for (const f of ears[what]) if (f(E) === true) done = true; return done; }
  const on = (e, f) => { if (ears[e] && typeof f === 'function') ears[e].push(f); };
  const get = (id) => { for (let i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; };

  // ---- wobbling ---- the second mode of a drop as a matrix (how much it is stretched, and where to), the third as one arrow (a pear). Both swing back, slowly in a large bubble and fast in a small one
  function kick(b, x, y, z, k) { const l = hyp(x, y, z); if (l < 1e-6) return; x /= l; y /= l; z /= l; const D = b.dS, m = k * b.om; D[0] += m * (x * x - 1 / 3); D[1] += m * (y * y - 1 / 3); D[2] += m * (z * z - 1 / 3); D[3] += m * x * y; D[4] += m * x * z; D[5] += m * y * z; b.dw[0] += x * m * 0.35; b.dw[1] += y * m * 0.35; b.dw[2] += z * m * 0.35; }
  function wobble(b, dt, wx, wy, wz) {
    const S = b.S, D = b.dS, w = b.w, dw = b.dw, k = b.om * b.om * dt, c = Math.exp(-dt * b.om * 0.105), c3 = Math.exp(-dt * b.om * 0.26), most = b.kind === 3 ? 0.60 : 0.42, hang = b.s ? 0 : clamp((b.r - 0.07) * 0.9, 0, 0.16), q = b.s ? 0 : 0.10 * clamp(b.r * 12, 0.2, 1);
    // what blows past flattens it a little, its own weight lets a large one hang
    const gx = -q * wx * wx * 2, gy = -q * wy * wy * 2, gz = -q * wz * wz * 2, m = (gx + gy + gz) / 3;
    D[0] = (D[0] + ((gx - m) - hang * 0.5 - S[0]) * k) * c; D[1] = (D[1] + ((gy - m) + hang - S[1]) * k) * c; D[2] = (D[2] + ((gz - m) - hang * 0.5 - S[2]) * k) * c; D[3] = (D[3] - (q * wx * wy * 2 + S[3]) * k) * c; D[4] = (D[4] - (q * wx * wz * 2 + S[4]) * k) * c; D[5] = (D[5] - (q * wy * wz * 2 + S[5]) * k) * c;
    for (let i = 0; i < 6; i++) S[i] = clamp(S[i] + D[i] * dt, -most, most * 1.4); const e = (S[0] + S[1] + S[2]) / 3; S[0] -= e; S[1] -= e; S[2] -= e;
    const k3 = k * 3.2; dw[0] = (dw[0] - w[0] * k3) * c3; dw[1] = (dw[1] - (w[1] + hang * 0.45) * k3) * c3; dw[2] = (dw[2] - w[2] * k3) * c3; let l = 0; for (let i = 0; i < 3; i++) { w[i] += dw[i] * dt; l += w[i] * w[i]; } if (l > 0.0256) { l = 0.16 / Math.sqrt(l); w[0] *= l; w[1] *= l; w[2] *= l; }
  }

  // ═══════════════════════════════════════════════════════════════ 💋 birth ═══
  const fin = Number.isFinite;
  function blow(o, far = null) {
    if (!o || !fin(o.x + o.y + o.z)) return 0; if (far && (L.length > cap + 6 || !pays(far.who))) return 0; const n = lasting(); let b = null; if (n >= cap) oldest(1 + n - cap, far ? far.who : ''); for (let i = 0; i < MAX; i++) if (!POOL[i].on) { b = POOL[i]; break; } if (!b) return 0;
    let seed = fin(o.seed) ? Math.abs(Math.round(o.seed)) % 1e6 : 0; if (!seed) seed = serial = serial % 999999 + 1; if (!far) for (let i = 0; i < L.length; i++) if (L[i].mine && L[i].seed === seed) { seed = seed % 999999 + 1; i = -1; }
    const kind = Math.max(0, typeof o.kind === 'number' ? (KINDS[o.kind] ? o.kind : 0) : KINDS.indexOf(o.kind)), q = (k) => rnd(seed, k); let r = clamp(fin(o.r) ? o.r : 0.03, 0.004, 0.45), dx = fin(o.dx) ? o.dx : 0, dy = fin(o.dy) ? o.dy : 0, dz = fin(o.dz) ? o.dz : 0; const l = hyp(dx, dy, dz) || 1, sp = clamp(fin(o.speed) ? o.speed : 0, 0, 4); dx /= l; dy /= l; dz /= l;
    b.on = true; b.id = ++ids; b.seed = seed; b.kind = kind; b.x = o.x; b.y = o.y; b.z = o.z; b.vx = dx * sp; b.vy = dy * sp; b.vz = dz * sp; b.t = b.age = 0; b.hue = fin(o.hue) ? o.hue - Math.floor(o.hue) : -1; b.note = fin(o.note) ? o.note : 0; b.by = o.by === 0 || o.by === 1 ? o.by : -1; b.mine = !far; b.who = far ? far.who : ''; b.s = null; b.rest = 0; b.hops = 0; b.held = b.squeeze = 0; b.a = 1; b.spare = 0; b.lips = !far && !!o.lips; b.burst = -1; b.doom = -1; b.np = 0; b.wall = 0; b.mates = b.had = 0; b.joined = 0; b.told = 0; b.flat = 1; b.still = 0;
    b.out = null; b.outId = 0; b.thing = o.inside === 'spark' ? 1 : o.inside === 'pearl' ? 2 : 0; if (typeof o.inside === 'number' && o.inside > 0) { const O = get(o.inside); if (O && O.burst < 0) { b.out = O; b.outId = O.id; r = Math.min(r, O.r * 0.74); b.vx = O.vx + b.vx * 0.15; b.vy = O.vy + b.vy * 0.15; b.vz = O.vz + b.vz * 0.15; } }
    b.r = r; b.om = TAU * Math.min(6.5, 0.26 * r ** -0.9) * (kind === 2 ? 1.2 : 1); b.tau = 0.24 + 3 * r; b.life = clamp(mix(20, 10, ss(0.03, 0.30, r)) * (0.75 + 0.5 * q(1)) + (kind === 2 ? 4 : 0), 8, 25); b.th = (0.62 + 0.42 * q(2)) * (kind === 2 ? 0.8 : 1); b.spin = q(3) * TAU; b.turn = (q(4) - 0.5) * 0.5;
    // a bubble that comes out of a film we have shown is as large as that already. One out of a blaster swells within a tenth of a second
    let shown = !!o.full; for (const f of F) if (now - f.seenAt < 0.12 && hyp(f.x - o.x, f.y - o.y, f.z - o.z) < r * 2 + f.r) shown = true; b.g = shown ? 0.96 : 0.35; b.gv = shown ? 0.6 : 5; b.S.fill(0); b.dS.fill(0); b.w.fill(0); b.dw.fill(0); const long = kind === 3 ? 0.52 : (0.13 + 0.16 * q(5)) * (0.6 + Math.min(0.8, sp)); if (l > 0.5 || sp) { const S = b.S; S[0] = long * (dx * dx - 1 / 3) * 1.5; S[1] = long * (dy * dy - 1 / 3) * 1.5; S[2] = long * (dz * dz - 1 / 3) * 1.5; S[3] = long * dx * dy * 1.5; S[4] = long * dx * dz * 1.5; S[5] = long * dy * dz * 1.5; const p = kind === 3 ? -0.12 : -0.05 - 0.05 * q(6); b.w[0] = dx * p; b.w[1] = dy * p; b.w[2] = dz * p; }
    b.R = b.r * b.g; L.push(b); if (far && far.age > 0) { const T = U.uT.value; for (let a = Math.min(far.age, 1.6); a > 0.004; a -= 0.025) fly(b, Math.min(a, 0.025), T - a, true); } if (!far) tell(b); emit('born', b, b.by); return b.id;
  }
  /** What one visitor may have in another's room: 40 at a time, and 20 a second after a first handful. Who has 40 and blows on loses the oldest of those, so a stream stays a stream. And while the pops lag behind, as they do in calm, nobody else's come in at all. */
  const purses = new Map(); function pays(who) { let p = purses.get(who); if (!p) { if (purses.size > 31) purses.delete(purses.keys().next().value); purses.set(who, p = { has: 48, at: now }); } p.has = Math.min(48, p.has + clamp(now - p.at, 0, 9) * 20); p.at = now; if (p.has < 1) return false; p.has--; let k = 0, old = null; for (const q of L) if (q.who === who && q.burst < 0 && q.doom < 0) { k++; if (!old || q.t > old.t) old = q; } if (k >= 40) old.doom = now + 0.03; return true; }
  /** Too many: the oldest goes, one after another, and as prettily as any. Not the oldest of all, but of whoever has the most of them just now: somebody who blows a stream must not blow away the three that another one is looking at. One's own count a little less. */
  const lasting = () => { let n = 0; for (const b of L) if (b.burst < 0 && b.doom < 0) n++; return n; };      // whoever is already to go must not be counted, or one too many would take all the others along
  const folk = [], many = []; function oldest(n, who = null) { for (; n > 0; n--) { folk.length = many.length = 0; for (const q of L) if (q.burst < 0 && q.doom < 0) { let i = folk.indexOf(q.who); if (i < 0) { i = folk.push(q.who) - 1; many.push(0); } many[i]++; } if (!folk.length) return; let v = 0, most = -1; for (let i = 0; i < folk.length; i++) { const k = (many[i] + (folk[i] === who ? 1 : 0)) * (folk[i] === '' ? 0.6 : 1); if (k > most) { most = k; v = i; } } let b = null; for (const q of L) if (q.who === folk[v] && q.burst < 0 && q.doom < 0 && (!b || q.t > b.t)) b = q; b.doom = now + 0.03 * n; } }

  // ═══════════════════════════════════════════════════════════════ 🔥 a pop ═══
  function pop_(b, by = -1, x = 0, y = 0, z = 0) {
    if (!b || !b.on || b.burst >= 0) return false; b.burst = 0; b.doom = -1; const l = hyp(x, y, z); if (l > 1e-5) { b.hx = x / l; b.hy = y / l; b.hz = z / l; } else { const a = rnd(b.seed, 8) * TAU, u = 0.35 + 0.6 * rnd(b.seed, 9), s = Math.sqrt(1 - u * u); b.hx = Math.cos(a) * s; b.hy = u; b.hz = Math.sin(a) * s; }
    recent += 1; const q = Q[qAt], i = qAt * 12; qAt = (qAt + 1) % RECS; q.on = true; q.t = 0; fQ[i] = b.x; fQ[i + 1] = b.y; fQ[i + 2] = b.z; fQ[i + 3] = b.R; fQ[i + 5] = b.hue >= 0 ? b.hue : rnd(b.seed, 10); fQ[i + 6] = rnd(b.seed, 11) * 60; fQ[i + 7] = (calm ? 0.6 : 1) / (1 + Math.max(0, recent - 3) * 0.22); fQ[i + 8] = b.vx; fQ[i + 9] = b.vy; fQ[i + 10] = b.vz; fQ[i + 11] = rnd(b.seed, 12) - 0.5;      // many at once: each a little fainter, so a cloud that goes is a shimmer and never a flash
    if (crests < 3 && kit.crest) { let s = b.s, d = 0.6; if (!s) for (let k = 0; k < planeN; k++) { const P = planes[k], h = P.nx * b.x + P.ny * b.y + P.nz * b.z - P.o; if (h > 0 && h < d && P.ny > 0.5 && over_(P.s, b.x, b.y, b.z)) { d = h; s = P.s; } } if (s) { over_(s, b.x, b.y, b.z); crests++; kit.crest(s, lx, lz, clamp((b.s ? 0.10 : 0.07) + b.R * 0.9, 0, 0.30)); } }
    for (const o of L) if (o !== b && o.burst < 0) { const dx = o.x - b.x, dy = o.y - b.y, dz = o.z - b.z, d = hyp(dx, dy, dz) || 1, k = Math.exp(-(((d - b.R - o.R) / 0.05) ** 2)); if (d < b.R + o.R + 0.1) { kick(o, dx, dy, dz, -0.10 * k); const a = 0.10 * k * b.R / (b.R + o.R); if (!o.s && o.out !== b) { o.vx += dx / d * a; o.vy += dy / d * a; o.vz += dz / d * a; } } }
    if (by >= 0 || by === 'me') tellPop(b); lastPop = now; if (!emit('pop', b, typeof by === 'number' ? by : -1)) tick(b); return true;
  }
  /** The sound of a pop when nobody else makes one: a drop that lets go, higher the smaller it was. A handful a second and no more. */
  function tick(b) {
    const v = kit.mods.voice; if (!v || !v.on || v.hushed || ticks < 1) return; ticks -= 1;
    if (baked !== v && v.bake) { baked = v; v.bake('b-pop', 0.12, (c, t) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(950, t); o.frequency.exponentialRampToValueAtTime(2300, t + 0.018); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.55, t + 0.003); g.gain.exponentialRampToValueAtTime(1e-3, t + 0.05); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.07); }); }
    v.hit(v.THINGS, 'b-pop', (0.10 + Math.min(0.25, b.R * 2.5)) / (1 + recent * 0.12), clamp(1.5 - Math.log2(b.R / 0.02) * 0.28, 0.5, 2), b.x, b.y, b.z);
  }
  const pop = (id, by = 'me') => pop_(get(id), by);

  // ═══════════════════════════════════════════════════════════════ 🌀 one bubble in the air of the room ═══
  let lx = 0, lz = 0, lin = 0;
  /** Is it over this surface? Its place there in lx, lz, and in lin how far inside the edge. */
  function over_(s, x, y, z) { const e = s.inv.elements; lx = e[0] * x + e[4] * y + e[8] * z + e[12]; lz = e[2] * x + e[6] * y + e[10] * z + e[14]; lin = Math.min(s.hx - Math.abs(lx), s.hz - Math.abs(lz)); if (lin < 0) return false; const p = s.poly; if (!p || p.length <= 8) return true; let c = false; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) if ((p[i + 1] > lz) !== (p[j + 1] > lz) && lx < (p[j] - p[i]) * (lz - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; }
  function plane(b, nx, ny, nz, d, wall) {      // six walls at most, the nearest ones: nobody sees the seventh
    let k = b.np; if (k > 5) { k = -1; let far = d; for (let i = 0; i < 6; i++) if (b.pl[i * 4 + 3] > far) { far = b.pl[i * 4 + 3]; k = i; } if (k < 0) return; b.wall &= ~(1 << k); } else b.np++; b.pl[k * 4] = nx; b.pl[k * 4 + 1] = ny; b.pl[k * 4 + 2] = nz; b.pl[k * 4 + 3] = d; if (wall) b.wall |= 1 << k; }
  /** How much air a hand takes along: all of it with the flat side ahead, little of it with the fingers ahead, and a single finger next to none. Else a small bubble would flee from every finger that is slow. */
  const thin = (h) => { const e = h.speed > 0.03 ? Math.max(0, h.vel.x * h.F.x + h.vel.y * h.F.y + h.vel.z * h.F.z) / h.speed : 0; return (1 - 0.8 * e * e) * (h.point > 0.5 ? 0.3 : 1); };
  function fly(b, dt, T, alone) {
    const g = b.g; b.gv = (b.gv + (1 - g) * 700 * dt) * Math.exp(-dt * 22); b.g = clamp(g + b.gv * dt, 0.2, 1.15); b.t += dt; const x = b.x, y = b.y, z = b.z, R = b.R = b.r * b.g * (1 + 0.20 * b.rest), slow = calm ? 0.55 : 1;
    // the drift of the room: the same for everybody who looks at the same clock, so two pages see nearly the same flight
    const f = b.seed % 97; let ux = 0.050 * (Math.sin(1.9 * z + 0.37 * T + 1.3) + 0.6 * Math.cos(2.7 * y - 0.29 * T)) + 0.014 * Math.sin(0.9 * T + f), uy = 0.030 * (Math.sin(1.6 * x - 0.33 * T) + 0.6 * Math.cos(2.3 * z + 0.21 * T + 2)) + 0.012 * Math.sin(1.1 * T + f * 2.1), uz = 0.050 * (Math.sin(2.1 * y + 0.31 * T + 4) + 0.6 * Math.cos(1.8 * x + 0.27 * T)) + 0.014 * Math.cos(0.8 * T + f * 1.7);
    ux *= slow; uy *= slow; uz *= slow; uy += b.kind === 2 ? -0.16 : 0.060 * Math.exp(-b.t / 2.4) - 0.022 - 0.10 * Math.max(0, b.r - 0.05); let tau = b.tau, ax = 0, ay = 0, az = 0;
    if (!alone) {
      for (let i = 0; i < 2; i++) { const h = play.hands && play.hands[i]; if (!h || !h.live || !(h.on > 0.3)) continue; const dx = x - h.palm.x, dy = y - h.palm.y, dz = z - h.palm.z, d2 = Math.max(0, hyp(dx, dy, dz) - R * 0.7), w = Math.exp(-d2 * d2 * 34) * Math.min(1, h.speed * 2) * (b.by === i && b.t < 0.5 ? 0.15 : 1) * thin(h); if (w > 0.01) { ux += h.vel.x * w * 0.95; uy += h.vel.y * w * 0.95; uz += h.vel.z * w * 0.95; tau = Math.min(tau, mix(tau, 0.12, w)); } }
      for (let i = 0; i < windN; i++) { const k = i * 7, dx = x - winds[k], dy = y - winds[k + 1], dz = z - winds[k + 2], rr = winds[k + 6] + R * 0.6, w = Math.exp(-(dx * dx + dy * dy + dz * dz) / (rr * rr)); ux += winds[k + 3] * w; uy += winds[k + 4] * w; uz += winds[k + 5] * w; if (w > 0.3) tau = Math.min(tau, 0.25); }
      // pressure waves and whirls are read where the swarm reads them: a clap, a splash, a spell push drops and bubbles alike
      for (let i = 0; i < waveN; i++) { const k = i * 12, dx = x - waves[k], dy = y - waves[k + 1], dz = z - waves[k + 2], l = hyp(dx, dy, dz) + 1e-4, q = (l - waves[k + 3] * waves[k + 4]) / waves[k + 6]; let w = Math.exp(-q * q - waves[k + 3] * waves[k + 4] * waves[k + 7]); if (w < 0.02) continue; if (waves[k + 11] > 0) { const c = dx * waves[k + 8] + dy * waves[k + 9] + dz * waves[k + 10]; w *= Math.exp(-((c / (0.10 + l * 0.3)) ** 2) * waves[k + 11]); } w *= waves[k + 5] * 0.55; ax += dx / l * w; ay += dy / l * w; az += dz / l * w; }
      for (let i = 0; i < 2; i++) { const A = U.uVortA.value[i], B = U.uVortB.value[i], s = B.w; if (Math.abs(s) < 0.15) continue; const dx = x - A.x, dy = y - A.y, dz = z - A.z, al = dx * B.x + dy * B.y + dz * B.z, qx = dx - B.x * al, qy = dy - B.y * al, qz = dz - B.z * al, l = hyp(qx, qy, qz) + 1e-4, w = Math.exp(-l * l * 3.5 - al * al * 2.2) * s * 1.6; ax += (B.y * qz - B.z * qy) / l * w; ay += (B.z * qx - B.x * qz) / l * w; az += (B.x * qy - B.y * qx) / l * w; }
      const lift = Math.max(play.pulse, (play.beat || 0) * (play.follow || 0) * 0.5); if (lift > 0.05 && play.chest) { const dx = x - play.chest.x, dz = z - play.chest.z, l = hyp(dx, dz) + 0.2; ax += dx / l * lift * 0.05; az += dz / l * lift * 0.05; ay += lift * 0.03; }
    }
    const wx = ux - b.vx, wy = uy - b.vy, wz = uz - b.vz, k = 1 - Math.exp(-dt / tau); b.vx += wx * k + ax * dt; b.vy += wy * k + ay * dt; b.vz += wz * k + az * dt; if (kinder(b)) return; wobble(b, dt, wx, wy, wz); b.spin += b.turn * dt * slow;
    const v = hyp(b.vx, b.vy, b.vz); if (v > 3.5) { const q = 3.5 / v; b.vx *= q; b.vy *= q; b.vz *= q; } b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  }
  const kinder = (b) => { if (fin(b.x + b.y + b.z + b.vx + b.vy + b.vz)) return false; b.on = false; b.vx = b.vy = b.vz = 0; b.x = b.z = 0; b.y = -50; return true; };      // a number that is none must not reach the others

  // ---- what stands in its way ----
  function walls(b, dt) {
    const R = b.R; if (b.s && (b.s.gone > 0.5 || b.out)) b.s = null; let rest = false;
    for (let i = 0; i < planeN; i++) {
      const P = planes[i], h = P.nx * b.x + P.ny * b.y + P.nz * b.z - P.o; if (h > R * 1.04 && b.s !== P.s || h < -0.25 - R) continue; if (!over_(P.s, b.x, b.y, b.z)) { if (b.s === P.s) { b.s = null; b.hops = 0; } continue; }
      if (b.s && b.s !== P.s) { const n = h - R; if (n < 0) { b.x -= P.nx * n; b.y -= P.ny * n; b.z -= P.nz * n; plane(b, -P.nx, -P.ny, -P.nz, Math.max(h, R * 0.7), false); } continue; }      // already at rest somewhere: here it only leans
      const up = P.ny > 0.5, vn = P.nx * b.vx + P.ny * b.vy + P.nz * b.vz;
      if (b.s === P.s) {
        rest = true; const want = R * (1 - ss(0, 1, b.rest) * 0.96), q = (want - h) * Math.min(1, dt * 12) ; b.x += P.nx * q; b.y += P.ny * q; b.z += P.nz * q; b.vx -= P.nx * vn; b.vy -= P.ny * vn; b.vz -= P.nz * vn; const c = Math.exp(-dt / (up ? 0.55 : 0.18)); b.vx *= c; b.vy *= c; b.vz *= c; if (!up && P.ny > -0.5) b.vy -= dt * (b.kind === 2 ? 0.10 : 0.03);
        plane(b, -P.nx, -P.ny, -P.nz, Math.max(0, h), false); continue;
      }
      if (vn < 0) {
        const fast = -vn, stays = !b.held && (up ? fast < 0.45 || b.hops > 1 || b.kind === 2 : b.kind === 2 || fast < 0.13 && rnd(b.seed, 13) > 0.5);
        if (stays) { b.s = P.s; b.rest = 0; kick(b, P.nx, P.ny, P.nz, -0.20); if (kit.crest && crests < 3) { crests++; kit.crest(P.s, lx, lz, clamp(0.04 + R * 0.6, 0, 0.18)); } emit('touch', b); } else { const e = up ? 1.55 : 1.62; b.vx -= P.nx * vn * e; b.vy -= P.ny * vn * e; b.vz -= P.nz * vn * e; b.hops++; kick(b, P.nx, P.ny, P.nz, -clamp(fast * 0.6, 0.06, 0.30)); emit('touch', b); }
      }
      const q = (R * 1.0 - h) * Math.min(1, dt * 16); if (q > 0) { b.x += P.nx * q; b.y += P.ny * q; b.z += P.nz * q; plane(b, -P.nx, -P.ny, -P.nz, Math.max(R * 0.62, h), false); }
    }
    b.rest = clamp(b.rest + (rest ? dt / 0.55 : -dt / 0.3));
  }
  /** 🤲 A palm is a cushion: it holds from below, two of them hold a large one between them, and whoever gives slowly gives it over. What is too quick, or presses too hard, bursts it. */
  const lies_ = (b, H) => { const x = b.x - H.x, y = b.y - H.y, z = b.z - H.z, h = x * H.nx + y * H.ny + z * H.nz; return h > -0.03 && h < b.R + 0.03 && hyp(x - H.nx * h, y - H.ny * h, z - H.nz * h) < H.r + b.R * 0.35; }; let palmN = 0;
  function palms_(b, dt) {
    let pen = 0, held = 0, calm_ = 9; if (palmN > 1) { let n = 0; for (const H of palms) if (H.on && lies_(b, H)) { n++; calm_ = Math.min(calm_, hyp(H.vx, H.vy, H.vz)); } if (n < 2) calm_ = 9; }      // on two palms at once: it stays with the quieter one, and whoever draws a hand away has given it over
    for (const H of palms) {
      if (!H.on) continue; const lets = calm_ < 9 && hyp(H.vx, H.vy, H.vz) > calm_ + 0.07 ? 0.04 : 1, qx = b.x - H.x, qy = b.y - H.y, qz = b.z - H.z, h = qx * H.nx + qy * H.ny + qz * H.nz, R = b.R; const lies = H.ny > 0.45; if (h < -0.03 || h > R + (lies ? 0.045 : 0.016)) continue; const tx = qx - H.nx * h, ty = qy - H.ny * h, tz = qz - H.nz * h, side = hyp(tx, ty, tz); if (side > H.r + R * 0.35) continue; if (b.by === H.i && b.t < 0.4) continue;
      const rx = b.vx - H.vx, ry = b.vy - H.vy, rz = b.vz - H.vz, vn = rx * H.nx + ry * H.ny + rz * H.nz; if (vn < -1.25 && b.t > 0.4 && !b.spare) { pop_(b, H.i, -H.nx, -H.ny, -H.nz); return; }
      const p = clamp((R * 0.93 + 0.010 - h) / R, 0, 1); if (p > 0) { pen += p; const a = Math.min(60, 420 * p * R / 0.05) * dt * 0.55; const k = 1 - Math.exp(-dt * 16), c = vn < 0 ? vn * k * 1.6 : vn * k * 0.7; b.vx += H.nx * (a * 0.12 - c); b.vy += H.ny * (a * 0.12 - c); b.vz += H.nz * (a * 0.12 - c); const q = p * R * Math.min(1, dt * 14); b.x += H.nx * q; b.y += H.ny * q; b.z += H.nz * q; if (b.s && H.ny > 0.3) { b.s = null; } }
      // an open palm that lies flat is damp ground: what hovers over it a finger's breadth is drawn down onto it, or the drift of the room would lift every bubble off again
      if (lies) { const gap = h - (R * 0.93 + 0.006), k = (1 - Math.exp(-dt * 10)) * lets, want = clamp(-gap * 7, -0.22, 0.05); if (gap > -0.004 && vn > want && vn < 0.6) { const q = (vn - want) * k; b.vx -= H.nx * q; b.vy -= H.ny * q; b.vz -= H.nz * q; } }
      // it clings a little: it goes with the hand, and slips to the middle of a palm that lies open
      const k = (1 - Math.exp(-dt * 11)) * lets, hn = (rx * H.nx + ry * H.ny + rz * H.nz); b.vx -= (rx - H.nx * hn) * k; b.vy -= (ry - H.ny * hn) * k; b.vz -= (rz - H.nz * hn) * k; if (H.ny > 0.3) { const m = dt * 7 * lets; b.vx -= tx * m; b.vy -= ty * m; b.vz -= tz * m; }
      held = 1; if (h < R) plane(b, -H.nx, -H.ny, -H.nz, Math.max(R * 0.55, h - 0.010), false); if (now - b.held > 0.4) { kick(b, H.nx, H.ny, H.nz, -0.10); emit('touch', b, H.i); }
    }
    if (held) b.held = now; b.squeeze = ease(b.squeeze, pen, dt, 0.05); if (b.squeeze > 0.86) pop_(b, 0);
  }
  /** 🌀 What was inside another one is spared by the finger that burst that one, for as long as the finger is still in there. It has to come out and go in again. */
  function spared(b) { const H = play.hands; for (let i = 0; i < 2; i++) { const h = H[i]; if (!h || !h.live || h.kind === 'screen') continue; for (let f = 0; f < 5; f++) { const j = kit.TIPS[f] * 3; if (hyp(b.x - h.j[j], b.y - h.j[j + 1], b.z - h.j[j + 2]) < b.R + 0.010) { b.spare = Math.max(b.spare, now - 0.13); break; } } } if (now - b.spare < 0.25) return true; b.spare = 0; return false; }
  function fingers(b) {
    const H = play.hands; if (!H || b.out || b.spare && spared(b)) return; for (let i = 0; i < 2; i++) {
      const h = H[i]; if (!h || !h.live || h.kind === 'screen' || !(h.on > 0.5) || h.fist > 0.75) continue; const dx = b.x - h.palm.x, dy = b.y - h.palm.y, dz = b.z - h.palm.z, far = b.R + 0.20; if (dx * dx + dy * dy + dz * dz > far * far || b.by === i && b.t < 0.45) continue; const busy = !!(kit.hold && kit.hold[i]), open_ = h.point > 0.5 ? 0.09 : busy ? 0.9 : 0.42, tip = h.point > 0.5 || h.kind === 'wand' && !busy && now - b.held > 0.3;      // the hand of a controller cannot point, it is always open: its first finger pops all the same, unless it carries that bubble. The joint lies a fingertip's half behind the skin, and with a small bubble that is half of it
      for (let f = 0; f < 5; f++) { const one = tip && f === 1; if (h.ext[f] < (one ? 0.4 : 0.6)) continue; const j = kit.TIPS[f] * 3, qx = b.x - h.j[j], qy = b.y - h.j[j + 1], qz = b.z - h.j[j + 2], d = hyp(qx, qy, qz); if (d > b.R + (one ? 0.009 : 0.003)) continue; const c = ((h.v[j] - b.vx) * qx + (h.v[j + 1] - b.vy) * qy + (h.v[j + 2] - b.vz) * qz) / (d || 1); if (c > (one ? 0.09 * ss(0.006, 0.020, b.R) : open_) || one && d < b.R * 0.72) { pop_(b, i, -qx, -qy, -qz); return; } }
    }
  }
  /** Never at anybody's face: it slips aside, and what comes too near all the same grows thin. Whoever walks into them parts them like a curtain: what counts is where the two will be in a moment. Only a bubble that somebody has just blown, at their own lips, is given the time to leave. */
  function faces(b, dt) {
    let want = 1; for (let k = 0; k < HN; k++) { const dx = b.x - HD[k * 3], dy = b.y - HD[k * 3 + 1], dz = b.z - HD[k * 3 + 2], d = hyp(dx, dy, dz) || 1e-3, gap = d - b.R; if (gap > 1.2) continue; const young = k === 0 && b.lips ? ss(2.2, 0.8, b.t) : 0, c = clamp(((HV[k * 3] - b.vx) * dx + (HV[k * 3 + 1] - b.vy) * dy + (HV[k * 3 + 2] - b.vz) * dz) / d, 0, 2) * (1 - young), far = FACE + 0.22 + c * 0.15; want = Math.min(want, ss(mix(0.16, 0.04, young), mix(FACE, 0.12, young), gap - c * 0.17)); if (gap < far && !b.s) { const w = ss(far, FACE - 0.12, gap) * dt * (1 + 5 * c), side = dx * b.vz - dz * b.vx > 0 ? 1 : -1; b.vx += (dx / d * 1.3 - dz / d * 0.5 * side) * w; b.vy += dy / d * 1.0 * w; b.vz += (dz / d * 1.3 + dx / d * 0.5 * side) * w; } }
    b.a = ease(b.a, want, dt, want < b.a ? 0.05 : 0.15);
  }

  // ═══════════════════════════════════════════════════════════════ 💕 two that meet ═══
  /** Soap films meet at 120 degrees, whatever their size: that is what the distance of two middles comes to. In a crowd each has less of the other, or the third would sit in the first. The wall between them is a plane through the ring in which the two balls cut each other, and only one of the two draws it. */
  function pairs(dt) {
    const n = L.length; for (let i = 0; i < n; i++) L[i].mates = 0;
    for (let i = 0; i < n; i++) {
      const a = L[i]; if (a.burst >= 0) continue; for (let j = i + 1; j < n; j++) {
        const b = L[j]; if (b.burst >= 0 || a.out !== b.out) continue; const reach = a.R + b.R, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, more = reach + 0.055; if (dx > more || dx < -more || dy > more || dy < -more || dz > more || dz < -more) continue; const d2 = dx * dx + dy * dy + dz * dz; if (d2 > more * more) continue;
        const d = Math.sqrt(d2) || 1e-4, x = dx / d, y = dy / d, z = dz / d, ma = a.r * a.r, mb = b.r * b.r, wa = mb / (ma + mb), wb = 1 - wa, foam = a.kind === 2 && b.kind === 2, vr = (b.vx - a.vx) * x + (b.vy - a.vy) * y + (b.vz - a.vz) * z, fresh = !foam && Math.min(a.t, b.t) < 0.8;
        if (d > reach) { if (fresh) continue; const k = (foam ? 0.5 : 0.16) * (1 - (d - reach) / 0.055) * dt; a.vx += x * k * wa * 2; a.vy += y * k * wa * 2; a.vz += z * k * wa * 2; b.vx -= x * k * wb * 2; b.vy -= y * k * wb * 2; b.vz -= z * k * wb * 2; continue; }      // they creep up to each other, the small one more than the large
        const crowd = foam ? 1 : ss(1, 3.5, Math.min(a.had, b.had)), want = fresh || vr < -0.7 ? reach * 1.02 : mix(Math.sqrt(Math.max(1e-6, a.R * a.R + b.R * b.R - a.R * b.R)), reach * 0.79, crowd), pull = clamp((d - want) * 30, -0.6, 0.7) * dt, c = vr * (1 - Math.exp(-dt * 9)), k = pull + c; a.vx += x * k * wa; a.vy += y * k * wa; a.vz += z * k * wa; b.vx -= x * k * wb; b.vy -= y * k * wb; b.vz -= z * k * wb;
        if (d < want) { const q = (want - d) * Math.min(0.6, dt * 24);      // they give way at once and draw near slowly: so a heap stays a heap and does not fall into one place
          a.x -= x * q * wa; a.y -= y * q * wa; a.z -= z * q * wa; b.x += x * q * wb; b.y += y * q * wb; b.z += z * q * wb; }
        // drifting together they come to one speed
        const t = 1 - Math.exp(-dt * 3.5), tx = b.vx - a.vx, ty = b.vy - a.vy, tz = b.vz - a.vz; a.vx += tx * t * wa; a.vy += ty * t * wa; a.vz += tz * t * wa; b.vx -= tx * t * wb; b.vy -= ty * t * wb; b.vz -= tz * t * wb; a.mates++; b.mates++;
        const da = (d2 + a.R * a.R - b.R * b.R) / (2 * d); plane(a, x, y, z, da, true); plane(b, -x, -y, -z, d - da, false);
      }
    }
    for (let i = 0; i < n; i++) { const b = L[i]; if (b.mates > b.had && now - b.joined > 0.35 && b.burst < 0) { b.joined = now; kick(b, b.vx + 1e-3, b.vy, b.vz, 0.07); if (b.t > 0.3) emit('join', b); } b.had = b.mates; }
  }
  /** A bubble in a bubble drifts about in there and never touches the outer skin. When that is gone it goes on alone. */
  function within(b, dt) { const O = b.out; if (!O) return; if (!O.on || O.id !== b.outId || O.burst >= 0) { b.out = null; b.outId = 0; b.spare = now; kick(b, 0.3, 1, 0.2, 0.18); return; } const lim = Math.max(0.0005, O.R * 0.94 - b.R), k = 1 - Math.exp(-dt * 7); b.vx += (O.vx - b.vx) * k; b.vy += (O.vy - b.vy) * k; b.vz += (O.vz - b.vz) * k; let x = b.x - O.x, y = b.y - O.y, z = b.z - O.z; const l = hyp(x, y, z), q = l > lim ? lim / l : 1 - dt * 0.4; b.x = O.x + x * q; b.y = O.y + y * q; b.z = O.z + z * q; if (O.s && O.rest > 0.1) { const e = O.s.m.elements, u = O.rest * Math.min(b.R * 1.05, O.R * 0.45), h = (b.x - O.x) * e[4] + (b.y - O.y) * e[5] + (b.z - O.z) * e[6]; if (h < u) { b.x += e[4] * (u - h); b.y += e[5] * (u - h); b.z += e[6] * (u - h); } } }

  // ═══════════════════════════════════════════════════════════════ 💦 one frame ═══
  function look(dt) {
    HN = 0; const k_ = now - lookT < 0.15 ? 1 - Math.exp(-dt / 0.06) : 0, one = (i, x) => { const v = (x - HD[i]) / dt; HV[i] = k_ && Math.abs(v) < 4 ? HV[i] + (v - HV[i]) * k_ : 0; HD[i] = x; }; lookT = now; const put = (p) => { if (p && HN < 17) { const i = HN++ * 3; one(i, p.x); one(i + 1, p.y); one(i + 2, p.z); } }; put(play.presenting || !kit.camera ? play.eye || kit.me.eye : kit.camera.position); const l = kit.people && kit.people.list; if (l) for (let i = 0; i < l.length; i++) if (l[i].on > 0.05) put(l[i].head);
    planeN = 0; for (const s of room.surfaces) { if (s.gone > 0.5 || s.kind === 'door' || s.kind === 'window' || s.kind === 'screen' || planeN > 15) continue; const P = planes[planeN++], e = s.m.elements; P.s = s; P.nx = e[4]; P.ny = e[5]; P.nz = e[6]; P.o = e[4] * e[12] + e[5] * e[13] + e[6] * e[14]; }
    for (let i = 0; i < 2; i++) { const H = palms[i], h = play.hands && play.hands[i]; H.on = h && h.live && h.on > 0.5 && h.kind !== 'screen' && h.fist < 0.4 && h.ext[1] > 0.6 && h.point < 0.5 && !(kit.hold && kit.hold[i]) && !(play.toysHold && play.toysHold[i]) && !(play.oraclesHold && play.oraclesHold[i]) ? 1 : 0; if (H.on) { H.i = i; H.x = h.palm.x + h.F.x * 0.02; H.y = h.palm.y + h.F.y * 0.02; H.z = h.palm.z + h.F.z * 0.02; H.nx = h.N.x; H.ny = h.N.y; H.nz = h.N.z; H.r = 0.075; H.vx = h.vel.x; H.vy = h.vel.y; H.vz = h.vel.z; } }
    ballN = 0; const T = kit.toys; if (T && T.active && T.list) for (const q of T.list) { if (q.off || !(q.a > 0.5) || !q.balls) continue; for (const b of q.balls) { if (ballN > 47) break; const k = ballN++ * 7; balls[k] = b.x; balls[k + 1] = b.y; balls[k + 2] = b.z; balls[k + 3] = b.r; balls[k + 4] = b.vx || 0; balls[k + 5] = b.vy || 0; balls[k + 6] = b.vz || 0; } }
    // 🔮 what flies from a palm takes the air along: its light says where it is, and where that was a moment ago says how fast
    const M = kit.mods.spells, lit = M && M.lights; if (lit) for (let i = 0; i < lit.length; i++) { const l = lit[i]; let w = flown.get(l); if (!w) flown.set(l, w = { x: 0, y: 0, z: 0, at: -9 }); const q = 0.85 / dt, vx = (l.x - w.x) * q, vy = (l.y - w.y) * q, vz = (l.z - w.z) * q; if (now - w.at < 0.1 && hyp(vx, vy, vz) < 9) wind(l.x, l.y, l.z, vx, vy, vz, 0.17); w.x = l.x; w.y = l.y; w.z = l.z; w.at = now; }
    waveN = 0; if (U.tB && U.uWaves) { waves = waves || U.tB.value.image.data.subarray(8 * U.tB.value.image.width * 4); waveN = Math.min(9, U.uWaves.value); }
  }
  function things(b) { if (b.spare) return; for (let i = 0; i < ballN; i++) { const k = i * 7, dx = b.x - balls[k], dy = b.y - balls[k + 1], dz = b.z - balls[k + 2], r = b.R + balls[k + 3]; if (dx > r || dx < -r || dy > r || dy < -r || dz > r || dz < -r) continue; const d = hyp(dx, dy, dz) || 1e-3; if (d > r) continue; const v = ((balls[k + 4] - b.vx) * dx + (balls[k + 5] - b.vy) * dy + (balls[k + 6] - b.vz) * dz) / d; if (v > 0.55) { pop_(b, -1, -dx, -dy, -dz); return; } b.vx += dx / d * 0.05; b.vy += dy / d * 0.05; b.vz += dz / d * 0.05; if (d > balls[k + 3]) plane(b, -dx / d, -dy / d, -dz / d, Math.max(b.R * 0.5, d - balls[k + 3]), false); } }
  function step(dt, t, p) {
    const t0 = performance.now(); play = p || play; if (!play) return; dt = clamp(dt || 0.014, 0.001, 0.05); now = t; calm = !!play.calm; crests = 0; ticks = Math.min(5, ticks + dt * 9); recent *= Math.exp(-dt / 0.35);
    const lv = play.level ?? 3; cap = Math.round((play.presenting ? (lv >= 3 ? 60 : lv === 2 ? 45 : 30) : light ? 60 : 160) * (calm ? 0.6 : 1)); fine = play.presenting ? (lv >= 2 ? 1 : 0) : 1; own.uFine.value = fine; own.uRun.value = calm ? 0.4 : 1;
    if (room.turned && room.turned.n !== turnN) { turnN = room.turned.n; const m = room.turned.m; for (const b of L) { _a.set(b.x, b.y, b.z).applyMatrix4(m); _b.set(b.vx, b.vy, b.vz).transformDirection(m).multiplyScalar(hyp(b.vx, b.vy, b.vz)); b.x = _a.x; b.y = _a.y; b.z = _a.z; b.vx = _b.x; b.vy = _b.y; b.vz = _b.z; b.s = null; } }
    if (!L.length && !films(dt) && !mist(dt)) { if (group.visible) group.visible = false; wet.visible = loops.visible = false; windN = 0; send(); cost = ease(cost, 0, dt, 0.5); return; }
    if (L.length) {
      look(dt); if (L.length > cap) { const n = lasting() - cap; if (n > 0) oldest(Math.min(2, n)); } const T = U.uT.value;
      for (let i = L.length - 1; i >= 0; i--) { const b = L[i]; if (b.burst >= 0) { b.burst += dt / (0.075 + 0.55 * b.R); b.x += b.vx * dt * 0.4; b.y += b.vy * dt * 0.4; b.z += b.vz * dt * 0.4; if (b.burst >= 1) { b.on = false; b.out = null; b.s = null; L.splice(i, 1); } continue; } b.np = 0; b.wall = 0; fly(b, dt, T, false); if (!b.on) { L.splice(i, 1); continue; } }
      palmN = 0; for (const H of palms) if (H.on) palmN++;
      for (let i = 0; i < L.length; i++) { const b = L[i]; if (b.burst >= 0) continue; if (b.out) { within(b, dt); continue; } walls(b, dt); palms_(b, dt); if (b.burst < 0 && ballN) things(b); if (b.burst < 0) { fingers(b); faces(b, dt); } }
      pairs(dt);
      for (let i = 0; i < L.length; i++) { const b = L[i]; if (b.burst >= 0) continue; b.age += dt * (b.s ? 0.55 : now - b.held < 0.2 ? 0.4 : b.out ? 0.35 : 1); if (b.age > b.life && b.doom < 0) b.doom = now; if (b.y < -0.5 || Math.abs(b.x) > 40 || Math.abs(b.z) > 40 || b.y > 12) b.doom = now; if (b.doom >= 0 && now >= b.doom && recent < (calm ? 3 : 14)) pop_(b, -1); if (b.out) b.a = b.out.a; }
      write();
    } else { geo.instanceCount = 0; }
    windN = 0; for (let i = 2; i < 6; i++) if (palms[i].on > 0) palms[i].on--; if (filmed !== now) films(dt); if (misted !== now) mist(dt); wet.visible = L.length > 0; loops.visible = filmN > 0 || mistN > 0; if (loops.visible) { const a = filmN ? 0 : FILMS * filmI, b = mistN ? FILMS * filmI + RECS * DROPS * 6 : filmN * filmI; geo2.setDrawRange(a, b - a); } group.visible = wet.visible || loops.visible; send(); cost = ease(cost, performance.now() - t0, dt, 0.5);
  }
  const key = (b, n = 0) => (b.out && n < 8 ? key(b.out, n + 1) + 1e-3 : (b.x - HD[0]) ** 2 + (b.y - HD[1]) ** 2 + (b.z - HD[2]) ** 2);
  /** From far to near, and what is inside another before that one. Between two frames hardly anybody changes places, so a sorting that goes through once is enough. */
  function write() {
    const n = L.length; for (let i = 0; i < n; i++) L[i].key = key(L[i]); for (let i = 1; i < n; i++) { const b = L[i]; let j = i - 1; while (j >= 0 && L[j].key < b.key) { L[j + 1] = L[j]; j--; } L[j + 1] = b; }
    for (let i = 0; i < n; i++) {
      const b = L[i], o = i * STRIDE, k = b.age / b.life, S = b.S, c = mix(1, 0.35, b.rest), late = ss(0.80, 1, k); data[o] = b.x; data[o + 1] = b.y; data[o + 2] = b.z; data[o + 3] = b.R; data[o + 4] = S[0] * c; data[o + 5] = S[1] * c; data[o + 6] = S[2] * c; data[o + 7] = S[3] * c; data[o + 8] = S[4] * c; data[o + 9] = S[5] * c; data[o + 10] = b.spin; data[o + 11] = (b.seed % 251) * 0.173; data[o + 12] = b.w[0] * c; data[o + 13] = b.w[1] * c; data[o + 14] = b.w[2] * c; data[o + 15] = b.a * ss(0, 0.05, b.t);
      data[o + 16] = b.th * mix(1, 0.40, Math.pow(clamp(k), 0.7)); data[o + 17] = late * 0.46; data[o + 18] = b.hue; data[o + 19] = Math.max(0, b.burst); data[o + 20] = b.hx; data[o + 21] = b.hy; data[o + 22] = b.hz; data[o + 23] = b.thing + 4 * b.wall; const m = b.np * 4; for (let j = 0; j < 24; j++) data[o + 24 + j] = j < m ? b.pl[j] : 0;
    }
    geo.instanceCount = n; some.start = 0; some.count = n * STRIDE; if (!buf.updateRanges.length) buf.updateRanges.push(some); buf.needsUpdate = true;
  }

  // ---- films in loops ---- the caller says where the loop is and how far it has swollen; that the skin lags behind and trembles is done here
  let filmN = 0, mistN = 0, filmed = -1, misted = -1;
  function film(i, o) {
    const f = F[i]; if (!f) return; if (!o || !(o.a === undefined || o.a > 0) || !fin(o.x + o.y + o.z)) { if (f.on) { f.on = false; f.seenAt = now; } return; } const k = i * 20, r = clamp(fin(o.r) ? o.r : 0.03, 0.003, 1.2); if (!f.on && f.a < 0.01) { f.fresh = true; } f.on = true; f.want = o.a === undefined ? 1 : clamp(o.a); f.x = o.x; f.y = o.y; f.z = o.z; f.r = r; f.seenAt = now;
    let nx = o.nx || 0, ny = o.ny || 0, nz = fin(o.nz) ? o.nz : -1, l = hyp(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; let ux = o.ux || 0, uy = fin(o.uy) ? o.uy : 1, uz = o.uz || 0; l = ux * nx + uy * ny + uz * nz; ux -= nx * l; uy -= ny * l; uz -= nz * l; l = hyp(ux, uy, uz); if (l < 1e-3) { ux = 1 - nx * nx; uy = -nx * ny; uz = -nx * nz; l = hyp(ux, uy, uz) || 1; } ux /= l; uy /= l; uz /= l;
    const q = Math.max(1, (fin(o.bag) ? o.bag : r * 1.35) / r); f.swell = clamp(fin(o.swell) ? o.swell : 0, 0, 1.1); fF[k] = o.x; fF[k + 1] = o.y; fF[k + 2] = o.z; fF[k + 3] = r; fF[k + 4] = nx; fF[k + 5] = ny; fF[k + 6] = nz; fF[k + 7] = f.swell * (q + Math.sqrt(q * q - 1)); fF[k + 8] = ux; fF[k + 9] = uy; fF[k + 10] = uz; fF[k + 11] = fin(o.ry) ? o.ry : r;
    f.ox = o.lx || 0; f.oy = o.ly || 0; f.oz = o.lz || 0; fF[k + 15] = typeof o.shape === 'number' ? o.shape : SHAPES[o.shape] || 0; fF[k + 16] = fin(o.hue) ? o.hue : -1; fF[k + 17] = ((o.seed || i + 1) % 251) * 0.173; fF[k + 19] = mix(0.95, 0.70, clamp(f.swell));
  }
  function films(dt) {
    filmed = now; filmN = 0; for (let i = 0; i < FILMS; i++) {
      const f = F[i], k = i * 20; f.a = f.on ? Math.min(f.want, f.a + dt / 0.10) : Math.max(0, f.a - dt / 0.05); fF[k + 18] = f.a; if (f.a <= 0) continue; filmN = i + 1; if (f.fresh) { f.fresh = false; f.px = f.x; f.py = f.y; f.pz = f.z; f.lx = f.ly = f.lz = f.vx = f.vy = f.vz = 0; }
      const mx = (f.x - f.px) / dt, my = (f.y - f.py) / dt, mz = (f.z - f.pz) / dt, s = 0.035 * (0.35 + f.swell) * Math.min(1, f.r / 0.03), w = clamp(8 * (0.03 / f.r) ** 0.5, 2, 9) * TAU * 0.5, q = w * w * dt, c = Math.exp(-dt * w * 0.35), lim = f.r * (0.5 + f.swell * 0.9); f.px = f.x; f.py = f.y; f.pz = f.z; f.vx = (f.vx + (-clamp(mx, -3, 3) * s - f.lx) * q) * c; f.vy = (f.vy + (-clamp(my, -3, 3) * s - f.ly) * q) * c; f.vz = (f.vz + (-clamp(mz, -3, 3) * s - f.lz) * q) * c; f.lx = clamp(f.lx + f.vx * dt, -lim, lim); f.ly = clamp(f.ly + f.vy * dt, -lim, lim); f.lz = clamp(f.lz + f.vz * dt, -lim, lim);
      fF[k + 12] = f.lx + (f.ox || 0); fF[k + 13] = f.ly + (f.oy || 0); fF[k + 14] = f.lz + (f.oz || 0);
    } return filmN;
  }
  function mist(dt) { misted = now; mistN = 0; for (let i = 0; i < RECS; i++) { const q = Q[i]; if (!q.on) { fQ[i * 12 + 7] = 0; continue; } fQ[i * 12 + 4] = q.t; q.t += dt; if (q.t > 0.78) q.on = false; else mistN++; } return mistN; }
  /** Where the bubble leaves a film that is about to let go, and how large it is then. */
  function seat(o, out = {}) { const r = o.r || 0.03, R = Math.max(r, fin(o.bag) ? o.bag : r * 1.35), h = Math.sqrt(R * R - r * r), l = hyp(o.nx || 0, o.ny || 0, o.nz || 0) || 1; out.x = o.x + (o.nx || 0) / l * h + (o.lx || 0) * 0.6; out.y = o.y + (o.ny || 0) / l * h + (o.ly || 0) * 0.6; out.z = o.z + (o.nz || 0) / l * h + (o.lz || 0) * 0.6; out.r = R; return out; }

  // ═══════════════════════════════════════════════════════════════ 😈 from outside ═══
  function wind(x, y, z, vx, vy, vz, r = 0.2) { if (windN > 7 || !fin(x + y + z + vx + vy + vz)) return; const k = windN++ * 7; winds[k] = x; winds[k + 1] = y; winds[k + 2] = z; winds[k + 3] = clamp(vx, -4, 4); winds[k + 4] = clamp(vy, -4, 4); winds[k + 5] = clamp(vz, -4, 4); winds[k + 6] = clamp(r, 0.02, 3); }
  function hold(k, x, y, z, nx = 0, ny = 1, nz = 0, r = 0.075, vx = 0, vy = 0, vz = 0) { const H = palms[2 + (k & 3)]; if (!fin(x + y + z + nx + ny + nz)) return; const l = hyp(nx, ny, nz) || 1; H.on = 2; H.i = -1; H.x = x; H.y = y; H.z = z; H.nx = nx / l; H.ny = ny / l; H.nz = nz / l; H.r = r; H.vx = vx; H.vy = vy; H.vz = vz; }
  function poke(x, y, z, r = 0.01, vx = 0, vy = 0, vz = 0) { let b = null, best = 9; for (const q of L) { if (q.burst >= 0 || q.out) continue; const d = hyp(q.x - x, q.y - y, q.z - z) - q.R - r; if (d < 0 && d < best) { best = d; b = q; } } if (!b) return 0; pop_(b, 'me', x - b.x || 0, y - b.y || 0, z - b.z || 0); return b.id; }
  function ray(ox, oy, oz, dx, dy, dz, far = 20, going = false) { const l = hyp(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let id = 0; for (const b of L) { if (b.burst >= 0 || b.out || going && b.spare) continue; const x = b.x - ox, y = b.y - oy, z = b.z - oz, t = x * dx + y * dy + z * dz; if (t < 0 || t > far) continue; const m = hyp(x - dx * t, y - dy * t, z - dz * t); if (m < b.R + 0.006 + t * 0.004) { far = t; id = b.id; } } return id; }
  const near = (x, y, z, r = 0.1) => { let id = 0; for (const b of L) { if (b.burst >= 0) continue; const d = hyp(b.x - x, b.y - y, b.z - z) - b.R; if (d < r) { r = d; id = b.id; } } return id; };
  /** All of them, one after another like a string of beads, and in a shared room for everybody: one word says so, for not everybody sees the same ones. clear(true): at once and without a sound, for whoever closes the door. lag: the word came from somebody else, that long ago, and what is younger is not meant. */
  function clear(hard = false, lag = -1) { if (hard) { for (const b of L) { b.on = false; b.out = null; b.s = null; b.burst = -1; } L.length = 0; for (const q of Q) q.on = false; for (const f of F) { f.on = false; f.a = 0; } geo.instanceCount = 0; wet.visible = loops.visible = group.visible = false; out.length = outP.length = 0; return; } let k = 0; for (const b of L) if (b.burst < 0 && !(b.t < lag)) b.doom = now + Math.min(1.6, 0.028 * k++); if (lag < 0) { const n = net_(); if (up_(n)) { out.length = outP.length = 0; sweeps = swept = r3(n.clock()); } } }

  // ═══════════════════════════════════════════════════════════════ 🕸️ others ═══
  // A birth is told once, with the clock of the room: from its seed everybody reckons the same bubble. After that nobody speaks of it again until somebody pops it. Message: ev 'bubble' { b: [births], p: [[whose, seed], …], c: 'Pop all', and when that was }
  let sweeps = null, swept = -Infinity; const out = [], outP = [], r3 = (v) => Math.round(v * 1e3) / 1e3, net_ = () => (kit.net ? kit.net() : null), up_ = (n) => n && n.up && (typeof n.others !== 'function' || n.others());
  function tell(b) { const n = net_(); if (!up_(n) || out.length > 47) return; const O = b.out; out.push([b.seed, r3(b.x), r3(b.y), r3(b.z), r3(b.vx), r3(b.vy), r3(b.vz), r3(b.r), b.hue < 0 ? -1 : r3(b.hue), b.kind, r3(b.note), O && O.mine ? O.seed : -b.thing, r3(n.clock())]); }
  function tellPop(b) { const n = net_(); if (!up_(n) || outP.length > 159) return; for (let i = out.length - 1; i >= 0; i--) if (b.mine && out[i][0] === b.seed) { out.splice(i, 1); return; } outP.push([b.mine ? n.id : b.who, b.seed]); }
  function send() { if (!out.length && !outP.length && sweeps === null || now < sayAt && sayAt - now < 1) return; const n = net_(); if (!up_(n)) { out.length = outP.length = 0; sweeps = null; return; } sayAt = now + 0.24; const m = {}; if (sweeps !== null) { m.c = sweeps; sweeps = null; } if (out.length) m.b = out.splice(0, 16); if (outP.length) m.p = outP.splice(0, 16); n.ev('bubble', m); }
  const num = (x, a, b) => typeof x === 'number' && fin(x) && x >= a && x <= b;
  function hear(q, m) {
    const n = net_(); if (!n || !q || !m || m.e !== undefined && m.e !== 'bubble' || (typeof q.id !== 'number' && typeof q.id !== 'string') || n.few && !n.few('bubble' + q.id, 8)) return false; const who = q.id, c = n.clock();
    if (num(m.c, -1e12, 1e12) && (!n.few || n.few('sweep' + who, 1))) { swept = Math.max(swept, Math.min(c, m.c)); clear(false, clamp(c - m.c, 0, 2)); }
    if (Array.isArray(m.b) && m.b.length <= 16) for (const a of m.b) {
      if (!Array.isArray(a) || a.length !== 13 || !num(a[0], 1, 1e6) || !Number.isInteger(a[0]) || !num(a[1], -60, 60) || !num(a[2], -5, 20) || !num(a[3], -60, 60) || !num(a[4], -4.1, 4.1) || !num(a[5], -4.1, 4.1) || !num(a[6], -4.1, 4.1) || !num(a[7], 0.004, 0.45) || !num(a[8], -1, 1) || !Number.isInteger(a[9]) || !KINDS[a[9]] || !num(a[10], -1e4, 1e4) || !num(a[11], -2, 1e6) || !num(a[12], -1e12, 1e12) || a[12] < swept) continue;      // the last one: 'Pop all' was quicker than the word of its birth
      if (L.some((b) => b.who === who && b.seed === a[0])) continue; const v = hyp(a[4], a[5], a[6]), O = a[11] > 0 ? L.find((b) => b.who === who && b.seed === a[11]) : null;
      blow({ seed: a[0], x: a[1], y: a[2], z: a[3], dx: a[4], dy: a[5], dz: a[6], speed: v, r: a[7], hue: a[8] < 0 ? undefined : a[8], kind: a[9], note: a[10], inside: O ? O.id : a[11] === -1 ? 'spark' : a[11] === -2 ? 'pearl' : 0 }, { who, age: clamp(c - a[12], 0, 1.6) });
    }
    if (Array.isArray(m.p) && m.p.length <= 16) for (const a of m.p) { if (!Array.isArray(a) || a.length !== 2 || !num(a[1], 1, 1e6)) continue; const b = L.find((o) => o.seed === a[1] && (o.mine ? a[0] === n.id : a[0] === o.who)); if (b && b.burst < 0 && b.doom < 0) b.doom = now; }
    return true;
  }

  const api = {
    group, get count() { let n = 0; for (const b of L) if (b.burst < 0) n++; return n; }, get cap() { return cap; }, get cost() { return cost; }, blow: (o) => blow(o), film, seat, step, poke, ray, pop, hold, wind, on, hear, news: hear, get, near, clear,
    /** Compiled while nobody looks, with one bubble too thin to be seen: the first real one must not cost a frame. */
    async warm(renderer = kit.renderer) { renderer.initTexture(own.tL.value); data.fill(0, 0, STRIDE); data[1] = -40; data[3] = 0.01; geo.instanceCount = 1; buf.needsUpdate = true; geo2.setDrawRange(0, 6); wet.visible = loops.visible = group.visible = true; try { const c = renderer.compileAsync(group, kit.camera, kit.scene); group.visible = false; /* a picture drawn meanwhile would stand still until the chip is done */ await Promise.race([c, new Promise((r) => setTimeout(r, 4000))]); } catch { /* it is compiled at the first bubble then */ } wet.visible = loops.visible = false; geo.instanceCount = 0; },
    free() { clear(true); for (const m of [wet, loops]) { m.geometry.dispose(); m.material.dispose(); } own.tL.value.dispose(); for (const k in ears) ears[k].length = 0; },
    bench: { list: L, POOL, F, Q, palms, own, wet, loops, get recent() { return recent; }, get planes() { return planeN; }, kick, set cap_(v) { cap = v; } }
  };
  return api;
}
