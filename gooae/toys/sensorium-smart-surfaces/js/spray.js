/** 💦 The fractal spray: sweep a hand over a wall, and the wall is covered with a picture that is folded into itself.
 *
 *    makeSpray(kit) -> { group, active, open, choose, patterns, sizes, widths, chosen, step, pointer, undo, wipe, hush, free, warm, menu, news, no, left, welcome, pack, end, ready, spraying, count, cost, bench }
 *
 *  How it hangs together:
 *    sheet   the picture, the GIF or the movie, drawn into ONE square texture with all its smaller sizes. Every tile of every layer reads it, so a movie moves in a thousand tiles for one upload.
 *    layer   one surface, one picture, one pattern. The pattern is no picture of tiles: each pixel folds its own place on the wall until it lands in the one tile there is. So it is sharp at every size and has no end.
 *    puff    what is remembered of a stroke: 36 bits, place, breadth, and which of 24 splashes it is. Everybody makes the same wet edge out of the same puffs, and undoing is leaving some out.
 *    mask    how thick the paint lies, one small texture for each layer. Puffs that are still creeping are drawn over a copy of it (`wet`), and once they are done they are put into it for good.
 *    drops   what flies. Each is told once where it starts and where it lands; the way there is the graphics card's business.
 *
 *  A picture for choose({ pic }) is { id, ref, w, h } and one of: canvas (a still), tex (any texture, drawn again whenever its version goes up), mover (cinema.js). A Mover itself will do as well.
 *  ref is what the others in the room find it by: { k: 'pic' | 'clip', id: name }, null: nobody can. Theirs are asked for through kit.sprayPic(ref) -> picture, null (not yet) or a promise. 🌀 */
export function makeSpray(kit) {
  const { THREE, renderer, room, U, raw, over, clamp, mix, ss, ease, glsl: { HEAD, PAL } } = kit, TAU = Math.PI * 2, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), light = !!kit.light;
  const SIZES = [['Small', 0.17], ['Medium', 0.28], ['Large', 0.46], ['Huge', 0.80]], WIDTHS = [['Thin', 0.10], ['Middle', 0.21], ['Wide', 0.38]];
  const CAP = 3100, KEEP = 24, SIDE = light ? 512 : 1024, STILL = 1024, MOVES = light ? 512 : 1024, DROPS = light ? 200 : 420, LIFE = 1.15, RUN = 2.6, TH = 0.42, WALLS = 24, MINE = 6;      // CAP * 6 letters is 18.6 KB, and the room takes 24 for one key
  const group = new THREE.Group(); group.name = 'spray';

  // ═══════════════════════════════════════════════════════════════ 🕸️ the patterns ═══
  /** Every one of them is tile(p): p is the place on the wall in sizes, y up, and D0 how p changes from one pixel to the next. It leaves behind
   *    UV  where in the picture (-.5 to .5), DU how UV changes, E how far it is to the next seam, SC how large this tile is (both in sizes), HU its hue, LV how deep in the fractal it lies.
   *  All folds are turns, mirrors, scalings and conformal maps, so DU is carried along exactly. The picture is always read at the size it really has: no seam of a wrong mip anywhere, and nothing to shimmer.
   *  DIM 1: behind the tiles, the large picture in the dark. MX below 1: the tile is as small as a pixel and goes over into what is behind it (UV2, DU2). */
  const FOLDS = {
    // 🪞 octagons that mirror each other, a diamond at every corner, a square at every corner of that, and so on
    mirror: `void tile(vec2 p){ vec2 i=floor(p+.5),q=p-i,m=1.-2.*abs(mod(i,2.)); q*=m; UV=q; DU=mat2(m.x,0.,0.,m.y)*D0; E=.5-max(abs(q.x),abs(q.y)); SC=1.; HU=.5*abs(mod(i.x+i.y,2.));
  vec2 a=p-(floor(p)+.5); float k=.265; mat2 M=mat2(1.); for(int j=0;j<uN;j++){ bool dia=(j&1)==0; float d=dia?(k-abs(a.x)-abs(a.y))*.70711:k-max(abs(a.x),abs(a.y));
    if(d>0.){ E=d; SC=2.*k; UV=(a*M)/(2.*k); DU=D0/(2.*k); LV=float(j+1); HU=.17*LV; } else E=min(E,-d);
    vec2 s=vec2(a.x<0.?-1.:1.,a.y<0.?-1.:1.); a*=s; M=mat2(s.x,0.,0.,s.y)*M; if(dia){ if(a.y>a.x){ a=a.yx; M=mat2(0.,1.,1.,0.)*M; } a.x-=k; k*=.40; } else { a-=k; k*=.52; } if(k*2.<PX*9.) break; } }`,

    // 🐝 a hexagon that holds the picture, and round it six mirrors that hold it again
    honey: `void tile(vec2 p){ const float R=.90,C=.56; vec2 s=vec2(2.*R,3.4641016*R),h=s*.5,q=p.yx,a=mod(q,s)-h,b=mod(q-h,s)-h,g=dot(a,a)<dot(b,b)?a:b; vec2 v=abs(g); float H=max(v.x,.5*v.x+.8660254*v.y),c=C*R; SC=2.*c;
  if(H<c){ UV=g.yx/(2.06*c); DU=D0/(2.06*c); E=c-H; LV=1.; HU=.33; WW=1.5; return; }
  float n=floor(atan(g.y,g.x)/1.0471976+.5),m=mod(abs(n),2.)<.5?1.:-1.; mat2 L=mat2(1.,0.,0.,m)*rot(-n*1.0471976); vec2 w=L*g; float W=1.12*(R-c)*1.45,sw=.30*sin(uF*.7); mat2 S=rot(sw)*mat2(0.,1.,1.,0.);
  UV=S*(w-vec2((R+c)*.5,0.))/W; DU=S*L*mat2(0.,1.,1.,0.)*D0/W; float o=R-H,sp=min(H-c,w.x*.5-abs(w.y)*.8660254); E=o; WW=2.; if(sp<o){ E=sp; WW=sp==H-c?1.5:.6; } HU=0.; SC=(1.-C)*R*1.6; }`,

    // 🎡 wheels whose blades turn, each with a smaller wheel in its hub that turns the other way. Turned, never mirrored
    pinwheel: `void tile(vec2 p){ const float R=.92,W6=1.0471976; vec2 s=vec2(2.*R,3.4641016*R),h=s*.5,a=mod(p,s)-h,b=mod(p-h,s)-h,g=dot(a,a)<dot(b,b)?a:b;
  vec3 d=vec3(g.x,dot(g,vec2(.5,.8660254)),dot(g,vec2(-.5,.8660254))),e=abs(d); vec2 n=e.x>=max(e.y,e.z)?vec2(sign(d.x),0.):e.y>=e.z?vec2(.5,.8660254)*sign(d.y):vec2(-.5,.8660254)*sign(d.z);
  float u=dot(g,vec2(-n.y,n.x)),f=.115*R*sin(TAU*u/(1.1547005*R)),z=R-dot(g,n)+f; if(z<0.) g-=2.*R*n; E=abs(z)*.86; float Q=R,dir=1.;
  for(int j=0;j<uN;j++){ float o=length(g)-.35*Q; if(o<0.&&.35*Q>PX*3.){ E=-o; Q*=.35; dir=-dir; LV+=1.; } else { if(.35*Q>PX*3.) E=min(E,o); break; } }
  float r=length(g),sp=dir*uF*.35,tw=1.35*dir,A=atan(g.y,g.x)+tw*r/Q+sp,k=floor(A/W6+.5),es=(.5235988-abs(A-k*W6))*r/sqrt(1.+1.82*r*r/(Q*Q)); E=min(E,es);
  mat2 L=rot(1.5707963-k*W6+tw*.70+sp); SC=.86*Q; UV=(L*g-vec2(0.,.70*Q))/SC; DU=L*D0/SC; HU=mod(k,6.)*.1667+LV*.1; }`,

    // 🌀 the picture on five and three spiral arms, every ring of it smaller, for ever. exp() of a turned square lattice
    droste: `void tile(vec2 p){ const float H=2.7; vec2 i=floor(p/(2.*H)+.5),q=p-2.*H*i,m=1.-2.*abs(mod(i,2.)); q*=m; float r2=dot(q,q)+1e-8,l=.5*log(r2),th=atan(q.y,q.x);
  vec2 z=vec2(7.*l+4.*th,7.*th-4.*l)/TAU; z.x+=uF*.16; vec2 c=floor(z),f=z-c-.5; UV=vec2(-f.y,f.x); vec2 B=cmul(vec2(7.,-4.)/TAU,vec2(q.x,-q.y))/r2; mat2 J=mat2(B.x,B.y,-B.y,B.x); DU=mat2(0.,1.,-1.,0.)*J*mat2(m.x,0.,0.,m.y)*D0;
  SC=TAU*sqrt(r2)/8.0622577; E=(.5-max(abs(f.x),abs(f.y)))*SC; HU=fract((c.x*2.+c.y*3.)*.125); LV=clamp(-l,0.,9.); }`,

    // 🐚 the whole hyperbolic plane in a drop: six-sided tiles, four at every corner, all of one size to whoever lives there. A smaller drop sits between any three
    hyper: `void tile(vec2 p){ const float R=1.22,P=1.012; vec2 s=vec2(2.*R*P,3.4641016*R*P),h=s*.5,a=mod(p,s)-h,b=mod(p-h,s)-h,q=(dot(a,a)<dot(b,b)?a:b)/R; float k=1./R,r=dot(q,q); BALL=vec4(q,1.,1.);
  if(r>1.){ float n=floor((atan(q.y,q.x)-.5235988)/1.0471976+.5)*1.0471976+.5235988; q=(q-1.1547005*P*vec2(cos(n),sin(n)))/.158; k/=.158; r=dot(q,q); HU=.4; BALL=vec4(q,1.,1.); if(r>1.){ GAP=1.; E=(sqrt(r)-1.)*.158*R; SC=.3; UV=p*.1; DU=D0*.1; return; } }
  float rim=1.-sqrt(r); vec2 o=.40*vec2(sin(uF*.31),sin(uF*.23)),d=vec2(1.,0.)+cmul(vec2(o.x,-o.y),q); float dd=dot(d,d); q=cmul(q+o,vec2(d.x,-d.y))/dd; vec2 J=cmul(vec2(d.x,-d.y),vec2(d.x,-d.y))*(1.-dot(o,o))/(dd*dd); DU=mat2(J.x,J.y,-J.y,J.x)*D0*k; float S=k*(1.-dot(o,o))/dd,far=9.;
  for(int j=0;j<uN+4;j++){ vec3 g=vec3(q.x,dot(q,vec2(.5,.8660254)),dot(q,vec2(-.5,.8660254))),e=abs(g); vec2 n=e.x>=max(e.y,e.z)?vec2(sign(g.x),0.):e.y>=e.z?vec2(.5,.8660254)*sign(g.y):vec2(-.5,.8660254)*sign(g.z);
    vec2 v=q-1.4142136*n; float l=dot(v,v); far=sqrt(l)-1.; if(l>=1.) break; q=1.4142136*n+v/l; DU=mat2((DU[0]-2.*v*dot(v,DU[0])/l)/l,(DU[1]-2.*v*dot(v,DU[1])/l)/l); S/=l; LV+=1.; }
  UV=q*.97; DU*=.97; SC=1./S; E=min(max(far,0.)/S,rim/k); HU+=.13*LV; }`,

    // 🧿 a hole in the middle of every square, and in every hole the whole picture. Behind it the same picture again, large and dark
    sierpinski: `void tile(vec2 p){ p/=3.; vec2 i=floor(p+.5); p-=i; vec2 big=p; float s=3.; E=(.5-max(abs(p.x),abs(p.y)))*3.; UV=UV2=big; DU=DU2=D0/3.; SC=3.; DIM=1.;
  for(int j=0;j<uN;j++){ float t=s/3.; if(t<PX*4.) break; float m=max(abs(p.x),abs(p.y)),d=(m-.1666667)*s; if(d<0.){ E=-d; SC=t; UV=p*3.; DU=D0/t; DIM=0.; LV=float(j)+1.; HU=.17*LV; MX=smoothstep(4.,9.,t/PX); WW=1.5; return; } E=min(E,d); p*=3.; p-=floor(p+.5); s=t; } }`,

    // ❄️ Penrose's rhombs, found by cutting triangles in the golden ratio. It never comes back to itself
    quasi: `void tile(vec2 p){ const float G=.6180340; float r=length(p),an=atan(p.y,p.x),k=floor(an/.6283185+.5); vec2 A=vec2(0.),B=vec2(cos((k-.5)*.6283185),sin((k-.5)*.6283185)),C=vec2(cos((k+.5)*.6283185),sin((k+.5)*.6283185)); if(mod(abs(k),2.)<.5){ vec2 t=B; B=C; C=t; }
  float S=uK; A*=S; B*=S; C*=S; bool fat=false; for(int j=0;j<12;j++){ if(S<1.3) break; S*=G; if(!fat){ vec2 Q=A+(B-A)*G; if(side(p,C,Q)*side(B,C,Q)>0.){ A=C; C=B; B=Q; } else { B=C; C=A; A=Q; fat=true; } }
    else { vec2 Q=B+(A-B)*G,W=B+(C-B)*G; if(side(p,W,A)*side(C,W,A)>0.){ B=C; C=A; A=W; } else if(side(p,Q,W)*side(B,Q,W)>0.){ A=Q; C=B; B=W; } else { C=A; A=W; B=Q; fat=false; } } }
  vec2 o=(B+C)*.5,x=normalize(C-B),y=vec2(-x.y,x.x); float W=S*(fat?1.24:1.0); mat2 L=mat2(x.x,y.x,x.y,y.y); UV=L*(p-o)/W; UV+=.05*vec2(sin(uF*.5+o.x),sin(uF*.4+o.y)); DU=L*D0/W; SC=S*(fat?.95:.60); E=min(line(p,A,B),line(p,A,C)); HU=fat?.0:.42; LV=fat?0.:1.; }`,

    // 🌺 a flower, in every gap between its petals a smaller flower, and so on. Where there is no petal the nearest one spreads
    fold: `void tile(vec2 p){ const float R=1.30,W6=1.0471976; vec2 s=vec2(2.*R,3.4641016*R),h=s*.5,a=mod(p,s)-h,b=mod(p-h,s)-h,g=dot(a,a)<dot(b,b)?a:b; vec2 q=g/(R*1.06); float S=R*1.06; mat2 M=mat2(1.); float best=length(q)-.215,next=9.,bs=S; UV=q/.45; DU=D0/(S*.45); SC=.45*S; LV=-1.; HU=.5;
  if(best<0.){ E=-best*S; return; }
  for(int j=0;j<uN+1;j++){ float sw=j==0?0.:.12*sin(uF*.5+float(j)),k=floor((atan(q.y,q.x)-sw)/W6+.5); mat2 T=rot(-k*W6-sw); q=T*q; M=T*M; vec2 c=vec2(q.x-.605,abs(q.y)),c2=vec2(.5*q.x+.8660254*c.y-.605,abs(.5*c.y-.8660254*q.x)); float d=length(c+vec2(0.,.24))-.47,d2=length(c2+vec2(0.,.24))-.47;
    if(d<best){ next=best; best=d; bs=S; mat2 Y=mat2(0.,1.,-1.,0.); UV=Y*(q-vec2(.605,0.))/.74; DU=Y*M*D0/(S*.74); SC=.60*S; LV=float(j); HU=.16*k+.3*float(j); } else next=min(next,d); next=min(next,d2);
    if(d<0.||S*.36<PX*9.) break; if(q.y<0.){ q.y=-q.y; M=mat2(1.,0.,0.,-1.)*M; } mat2 Z=rot(-.5235988); q=(Z*q-vec2(.83,0.))/.36; M=Z*M; S*=.36; }
  E=best<0.?-best*bs:min(best*bs,(next-best)*bs*.5); DIM=best<0.?0.:.42; }`
  };
  const PATTERNS = [
    ['mirror', 'Mirror squares', 'Mirrors, and small ones at every corner', '#12D4FF', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7zM12 9.500l2.500 2.500-2.500 2.500L9.500 12z'],
    ['honey', 'Honeycomb', 'Six mirrors round each picture', '#FF9A2E', 'M12 3l7.800 4.500v9L12 21l-7.800-4.500v-9zM12 8l3.500 2v4L12 16l-3.500-2v-4zM12 3v5M19.800 7.500L15.500 10M19.800 16.500L15.500 14M12 21v-5M4.200 16.500L8.500 14M4.200 7.500L8.500 10'],
    ['pinwheel', 'Pinwheel', 'Wheels in the hubs of wheels', '#FF12A8', 'M12 12c0-5 3-8 7-8-1 4-3 7-7 8zM12 12c5 0 8 3 8 7-4-1-7-3-8-7zM12 12c0 5-3 8-7 8 1-4 3-7 7-8zM12 12C7 12 4 9 4 5c4 1 7 3 8 7z'],
    ['droste', 'Droste', 'A whirlpool: every ring is smaller', '#B04BFF', 'M12 12c0-1.500 2-1.500 2 .3 0 2.200-3.800 2.400-4.300-.6C9.200 8 14 6.500 16.300 9.800c2.500 4-1.300 8.700-6 7.700C4.500 16 3.300 9 7.500 5.600 11 3 16 3.500 19 6.500'],
    ['hyper', 'Hyperbolic', 'Endless tiles inside a drop', '#7A3BFF', 'M12 3a9 9 0 1 0 .1 0M8 5c1 4 1 10 0 14M16 5c-1 4-1 10 0 14M3.500 9.500c5 1.500 12 1.500 17 0M3.500 14.500c5-1.500 12-1.500 17 0'],
    ['sierpinski', 'Sierpinski', 'A picture in every hole', '#12D4FF', 'M4 4h16v16H4zM9.300 9.300h5.400v5.400H9.300zM6 6h1.500v1.500H6zM11.300 6h1.500v1.500h-1.500zM16.500 6H18v1.500h-1.500zM6 11.300h1.500v1.500H6zM16.500 11.300H18v1.500h-1.500zM6 16.500h1.500V18H6zM11.300 16.500h1.500V18h-1.500zM16.500 16.500H18V18h-1.500z'],
    ['quasi', 'Quasi', 'Five ways round, and it never repeats', '#FF7A52', 'M12 12l0-7 4.500-1.500L16.500 10zM12 12l6.600-2.200 2.800 3.900-6.600 2.100zM12 12l4.100 5.700-2.800 3.900-4.100-5.700zM12 12l-4.100 5.700-4.600-1.500 4.100-5.600zM12 12L5.400 9.800 5.400 5l6.600 2.200'],
    ['fold', 'Fold', 'Flowers between the petals of flowers', '#FF3CC0', 'M12 10c-3-3-2-6 0-7 2 1 3 4 0 7zM12 14c3 3 2 6 0 7-2-1-3-4 0-7zM10.300 11c-4 1-6-1-6-3.300 2-1 5 0 6 3.300zM13.700 13c4-1 6 1 6 3.300-2 1-5 0-6-3.300zM10.300 13c-1 4-4 4.500-6 3.300 0-2.300 2-4.300 6-3.300zM13.700 11c1-4 4-4.500 6-3.300 0 2.300-2 4.300-6 3.300z']
  ].map(([id, word, says, hue, svg]) => ({ id, word, says, hue, svg })), DEEP = { mirror: [2, 4], honey: [1, 1], pinwheel: [2, 4], droste: [1, 1], hyper: [4, 9], sierpinski: [3, 5], quasi: [1, 1], fold: [2, 3] }, GROW = [1.75, 1.45, 1.35, 1.05, 1.15, 1.25, 1.25, 1.5], tileOf = (pat, size) => SIZES[size][1] * GROW[pat];      // how many levels: on the lowest rung, and on the highest

  // ═══════════════════════════════════════════════════════════════ 🔥 how paint looks ═══
  const SKIN_V = `${HEAD}
in vec2 position; uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform float uLift,fN; uniform int uSlot; uniform vec4 fSA[16]; out vec2 vP,vG; out vec3 vE; flat out vec3 vL;
void main(){ vec4 w=modelMatrix*vec4(position.x,uLift,position.y,1.); gl_Position=projectionMatrix*viewMatrix*w; mat3 I=transpose(mat3(modelMatrix)); vec3 e=I*(-(transpose(mat3(viewMatrix))*viewMatrix[3].xyz)-w.xyz),l=I*vec3(-.42,.80,.10);
  vP=vec2(position.x,-position.y); vE=vec3(e.x,-e.z,e.y); vL=normalize(vec3(l.x,-l.z,max(l.y,0.)+.62)); vG=(vec2(uSlot&3,uSlot>>2)+.5)*.25+position*(.25/(fN*max(fSA[uSlot].z,1e-4))); }`;
  const skinF = (id) => `${HEAD}
in vec2 vP,vG; in vec3 vE; flat in vec3 vL; out vec4 o; uniform sampler2D tPic,tMask,fG; uniform vec4 uMap,uAt; uniform float uS,uA,uF,uT,uLum,uPulse,uK,uBig,uDull; uniform vec4 uBeat; uniform int uN,uQ;
vec2 UV,UV2; mat2 D0,DU,DU2; float E=9.,SC=1.,HU=0.,LV=0.,DIM=0.,MX=1.,GAP=0.,PX=0.,WW=1.; vec4 BALL=vec4(0.);
${PAL}
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
vec2 cmul(vec2 a,vec2 b){ return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x); }
float side(vec2 p,vec2 a,vec2 b){ vec2 u=b-a,v=p-a; return u.x*v.y-u.y*v.x; }
float line(vec2 p,vec2 a,vec2 b){ return abs(side(p,a,b))/length(b-a); }
${FOLDS[id]}
// 🥁 every tile answers the music (js/beat.js) inside itself: larger, turned, slid. Its neighbours are its mirrors, so at the seam both still show the same, and the sheet goes on mirrored beyond its edge
vec3 look(vec2 u,mat2 d){ vec3 c; if(uBeat.x+abs(uBeat.y)+abs(uBeat.z)>0.){ u=rot(uBeat.y)*u*(1.-uBeat.x)+vec2(uBeat.z,0.); d*=1.-uBeat.x; } if(uQ>0) c=textureGrad(tPic,u+.5,d[0]*.80,d[1]*.80).rgb; else c=textureLod(tPic,u+.5,.5*log2(max(dot(d[0],d[0]),dot(d[1],d[1]))*uBig*uBig+1e-9)-.35).rgb; if(uBeat.w!=0.){ float a=cos(uBeat.w),b=sin(uBeat.w)*.57735; c=max(c*a+vec3(c.b-c.g,c.r-c.b,c.g-c.r)*b+(c.r+c.g+c.b)*(1.-a)/3.,0.); } return c; }
/** The mask is coarse, and somebody may stand a hand's breadth away: a round (cubic) look at it, made of four plain ones */
vec2 paint(vec2 u){ vec2 r; if(uQ<1) r=textureLod(tMask,u,0.).rg; else { vec2 n=vec2(textureSize(tMask,0)),x=u*n-.5,f=fract(x); x-=f; vec2 a=f*f,b=a*f,w0=(1.-3.*f+3.*a-b)/6.,w1=(4.-6.*a+3.*b)/6.,w3=b/6.,g0=w0+w1,g1=1.-g0,h0=(x-.5+w1/g0)/n,h1=(x+1.5+w3/g1)/n;
  r=g0.y*(g0.x*textureLod(tMask,h0,0.).rg+g1.x*textureLod(tMask,vec2(h1.x,h0.y),0.).rg)+g1.y*(g0.x*textureLod(tMask,vec2(h0.x,h1.y),0.).rg+g1.x*textureLod(tMask,h1,0.).rg); } return r; }
void main(){
  mat2 J=mat2(dFdx(vP),dFdy(vP)); float j0=dot(J[0],J[0]),j1=dot(J[1],J[1]); if(j0<=j1*1e-7) J[0]=vec2(J[1].y,-J[1].x); if(j1<=j0*1e-7) J[1]=vec2(-J[0].y,J[0].x);      // in the last row of a surface some cards say that nothing changes downwards, and dividing by that leaves holes in the picture
  vec2 K=min(paint((vP-uMap.xy)*uMap.zw),vec2(3.,1.)); float h=K.r,near=1.-smoothstep(.0012,.006,length(J[0]));
  // the rim: what the mask is too coarse for is made here, so that it stays wet and uneven from a hand's breadth away
  float n1=sin(vP.x*37.+2.*sin(vP.y*23.+vP.x*9.))*sin(vP.y*41.+2.*sin(vP.x*29.)),n2=sin(vP.x*131.+3.*sin(vP.y*97.))*sin(vP.y*143.+3.*n1); float F=h+(n1*.075+n2*.030*near)*smoothstep(.12,.34,h)*smoothstep(.74,.44,h);
  vec2 dF=vec2(dFdx(F),dFdy(F)); float wd=clamp(length(dF)*.75,.004,.35),cov=smoothstep(${TH}-wd,${TH}+wd,F),sh=smoothstep(.08,${TH},F); sh*=sh*(1.-cov)*.62; if(cov+sh<.004||uA<.004){ o=vec4(0.); return; }
  float det=J[0].x*J[1].y-J[1].x*J[0].y; mat2 I=mat2(J[1].y,-J[1].x,-J[0].y,J[0].x)/(abs(det)<1e-14?1e-14:det); vec2 gF=I*dF; float lf=length(gF)+1e-4,ds=max(F-${TH},0.)/lf,lw=max(.0135,length(J[0])*1.6),lip=1.-smoothstep(0.,lw,ds); vec2 rim=-gF/lf*lip*(1.-.35*smoothstep(0.,lw*.5,ds))*1.25;      // a rounded bead of wet paint, as broad as a finger's edge
  vec3 v=normalize(vE); vec2 tide=vec2(0.); if(uQ>0){ vec3 g=textureLod(fG,vG,0.).xyz; tide=vec2(g.y,-g.z)*smoothstep(.02,.6,g.x); tide/=1.+.55*length(tide); }      // the goo is still there underneath: its swell lifts the paint and bends the picture a little
  // the paint is a finger thick, and the picture lies at its ground: it shifts a little behind the lip
  vec2 p=vP-uAt.xy+(rim*.010+tide*.0022)-v.xy/max(v.z,.35)*.004*lip; mat2 Rt=mat2(uAt.z,uAt.w,-uAt.w,uAt.z); p=Rt*p/uS; D0=Rt*J/uS; PX=max(length(D0[0]),length(D0[1])); DU=DU2=D0; UV=UV2=p; tile(p);
  float e=max(E,0.); vec2 dE=vec2(dFdx(E),dFdy(E)),gE=I*dE; gE/=length(gE)+1e-4; float bev=min(.055,SC*.13),t=clamp(e/bev,0.,1.),fine=smoothstep(1.2,4.,bev/PX); vec2 cut=-gE*(1.-t)*(1.-t)*fine*.95*(1.-GAP); if(SC*.5>PX*4.) cut-=gE*(1.-smoothstep(0.,SC*.42,e))*.10;
  if(BALL.w>.5&&GAP<.5){ float b=dot(BALL.xy,BALL.xy); cut+=BALL.xy*Rt*(.16+.75*b*b*b)*smoothstep(3.,14.,1./PX); }
  vec3 N=normalize(vec3(cut+rim+tide*.26,1.)),R=reflect(-v,N); float nv=clamp(dot(N,v),0.,1.),f=1.-nv,f2=f*f,hue=HU*.5+uT*.008+.10*vP.x+.13*vP.y;
  vec3 wire=pal(hue+.06*LV),T=look(UV,DU); if(MX<1.){ vec3 B=look(UV2,DU2); T=mix(B*(.34+.36*B)+wire*.05,T,MX); } if(DIM>0.&&MX>=1.) T=mix(T,T*(.34+.36*T)+wire*.05,DIM);
  if(GAP>.5) T=wire*wire*.16+vec3(.035,.004,.060);
  float dif=dot(N,vL),lum=max(T.r,max(T.g,T.b)); T*=mix(vec3(1.),.62+.80*wire,.30*(1.-DIM)); vec3 C=T*(.98+.40*(dif-vL.z)+.20*max(dif,0.)); vec3 film=pal(hue+.30+.55*f+.12*N.y);
  // the seam: a wire of molten jewel in a dark groove. Narrower than a pixel it grows faint and not ragged
  float w=min(.0095,SC*.022)*mix(1.,.72,DIM)*WW,line_=(1.-smoothstep(max(w-PX*.55,0.),w+PX*.70,e))*min(1.,1.25*w/PX+.05)*(1.-uDull*.6),groove=exp(-e*e/(w*w*7.+PX*PX*.4))*min(1.,1.6*w/PX); if(GAP>.5) groove=line_=0.;
  C*=1.-.62*groove; if(line_>.004){ vec3 Nw=normalize(vec3(gE*1.5*clamp(e/w,0.,1.)*smoothstep(1.2,4.,w/PX)+tide*.2,1.)); float wl=max(dot(Nw,vL),0.),wh=max(dot(reflect(-v,Nw),vL),0.),w5=wh*wh*wh*wh*wh; C=mix(C,wire*(.38+.62*wl+.22*uPulse)+mix(wire,vec3(1.,.90,.96),.72)*(w5*w5*w5*w5*.95+w5*.14),line_*.92); }      // round like a rod, as soon as it is broad enough to be seen so
  // wet: one sharp lamp, one wide one, and a film that turns its colour at a slant
  float s1=log2(max(dot(R,vL),.01)),s2=max(dot(R,vec3(.549,-.249,.798)),0.); s2*=s2; s2*=s2; s2*=s2; s2*=s2; float hot=exp2(s1*70.)*.62+exp2(s1*11.)*.10,back=s2*.10; C+=mix(film,vec3(1.,.88,.97),.62)*hot*(.45+.55*lum+.5*lip)+film*back*(.3+lum)+film*f2*f*(.30+.35*lum);
  if(lip>.004){ vec3 goo=pal(hue*.6+.52+.25*N.x+.10*N.y); C=mix(C,goo*(.30+.75*max(dif,0.))+T*.22+film*.20*f,lip*.86); C+=mix(film,vec3(1.,.92,.98),.7)*(exp2(s1*24.)*.85+s2*.25)*lip; }      // the lip itself: goo with the light in it
  float wet=K.g; C+=(film*.10+T*.22)*wet; C*=uLum*(1.+.035*uPulse); float m=max(C.r,max(C.g,C.b)); if(m>.80) C*=(.80+.20*(1.-exp(-(m-.80)*3.)))/m; C+=vec3(1.,.93,.98)*exp2(s1*130.)*(.16+.35*lip);
  float a=cov*.985; o=vec4(C*a+vec3(.05,.004,.09)*sh,a+sh)*uA; }`;

  /** A puff is one body of paint and thirteen splashes round it, all from one number: everybody who has the number has the same splash. A run is one long drop on its way down. */
  const PUFF_V = `${HEAD}
in vec3 position; in vec4 aA,aB; uniform vec4 uMap; uniform vec2 uCell; uniform float uNow; out vec2 q; flat out vec4 vH; flat out float vRun;
uvec4 pcg(uvec4 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.w; v.y+=v.z*v.x; v.z+=v.x*v.y; v.w+=v.y*v.z; v^=v>>16u; v.x+=v.y*v.w; v.y+=v.z*v.x; v.z+=v.x*v.y; v.w+=v.y*v.z; return v; }
void main(){ int k=int(position.z+.5); float R=aA.z; vec4 r=vec4(pcg(uvec4(uint(aB.x),uint(k),uint(aA.w),7u)))*(1./4294967296.),z=vec4(pcg(uvec4(uint(aB.x),uint(k),uint(aA.w),23u)))*(1./4294967296.); vec2 c=aA.xy; vRun=aB.z;
  if(aB.z<.5){ float age=clamp((uNow-aB.y)/${LIFE.toFixed(2)},0.,1.); if(uNow<aB.y){ gl_Position=vec4(2.); return; }
    float an=r.x*TAU,s,d,hi; if(k==0){ s=.60+.10*r.y; d=.05; hi=.76; } else if(k<5){ s=.22+.22*r.y; d=.28+.52*r.z; hi=.60; } else { s=.045+.115*r.y*r.y; d=.50+.95*r.z*r.w+.10*r.z; hi=.95; }
    float g=1.-exp(-age*(k==0?4.6:k<5?5.6:9.)); g/=1.-exp(-(k==0?4.6:k<5?5.6:9.)); s=max(s*R,max(uCell.x,uCell.y)*1.5)*mix(k==0?.52:.42,1.,g); c+=d*R*vec2(cos(an),sin(an))*mix(.86,1.,g); q=position.xy*1.36; vH=vec4(hi,1.-age,z.x*TAU,z.y); gl_Position=vec4((c+q*s-uMap.xy)*uMap.zw*2.-1.,0.,1.); }
  else { if(k>0||uNow<aB.y){ gl_Position=vec4(2.); return; } float age=clamp((uNow-aB.y)/${RUN.toFixed(2)},0.,1.),g=(1.-pow(1.-age,2.6)),w=max(R,max(uCell.x,uCell.y)*1.25),l=aB.w*g; vec2 b=c+vec2(.05*l*sin(z.x*TAU+1.),0.); q=vec2(position.x*2.2,position.y*.5+.5); float y=mix(w*2.,-l-w*2.6,q.y); vH=vec4(.92,(1.-age)*.8,l/w,2.+(l+w*2.6+w*2.)/w); vRun=1.; q.y=y/w; gl_Position=vec4((mix(c,b,clamp(-y/max(l,.001),0.,1.))+vec2(q.x*w,y)-uMap.xy)*uMap.zw*2.-1.,0.,1.); } }`;
  const PUFF_F = `${HEAD} in vec2 q; flat in vec4 vH; flat in float vRun; out vec4 o;
void main(){ float f; if(vRun<.5){ float a=atan(q.y,q.x),r=length(q)*(1.+.13*sin(a*2.+vH.z)+.10*sin(a*3.-vH.z*1.7)+.06*sin(a*5.+vH.z*3.1)+.035*sin(a*9.-vH.z*2.3)); f=max(0.,1.-r*r); f*=f; } else { float y=clamp(q.y,-vH.z,0.),t=vH.z>.01?clamp(-q.y/vH.z,0.,1.2):1.,w=mix(1.15,.62,smoothstep(0.,.35,t))+.72*smoothstep(.72,1.,t); float r=length(vec2(q.x,q.y-y))/w; f=max(0.,1.-r*r*.55); f*=f; }
  f*=vH.x; o=vec4(f,f*vH.y,0.,1.); }`;
  const FLAT_V = `${HEAD} in vec3 position; out vec2 q; void main(){ q=position.xy; gl_Position=vec4(position,1.); }`;
  const COPY_F = `${HEAD} in vec2 q; out vec4 o; uniform sampler2D tFrom; void main(){ o=vec4(texelFetch(tFrom,ivec2(gl_FragCoord.xy),0).r,0.,0.,1.); }`;
  /** The picture on its way into the sheet: cut to a square, see-through places filled with dark plum, its greys pulled apart into colour. Once here instead of in every tile. */
  const SHEET_F = `${HEAD} in vec2 q; out vec4 o; uniform sampler2D tFrom; uniform vec4 uCut; uniform vec2 uStep; uniform float uFlip,uPre,uLin; uniform int uTap;
void main(){ vec2 u=uCut.xy+q*uCut.zw; vec4 c=vec4(0.); float n=float(uTap); for(int y=0;y<uTap;y++) for(int x=0;x<uTap;x++){ vec2 p=u+((vec2(x,y)+.5)/n-.5)*uStep; if(uFlip>.5) p.y=1.-p.y; vec4 t=textureLod(tFrom,p,0.); if(uPre<.5) t.rgb*=t.a; c+=t; } c/=n*n;
  if(uLin>.5){ vec3 s=clamp(c.rgb,0.,1.); c.rgb=mix(s*12.92,1.055*pow(max(s,1e-5),vec3(1./2.4))-.055,step(.0031308,s)); } vec3 C=c.rgb+vec3(.10,.018,.17)*(1.-c.a);
  float l=dot(C,vec3(.30,.59,.11)); C=clamp(mix(vec3(l),C,1.34),0.,1.); C=pow(C,vec3(.84)); C=mix(C,C*C*(3.-2.*C),.40); l=dot(C,vec3(.30,.59,.11)); C+=vec3(.050,.006,.085)*(1.-l)*(1.-l); o=vec4(min(C,1.),1.); }`;
  /** What flies: small round lenses with the picture in them, and between them a mist of its colours. */
  const DROP_V = `${HEAD}
in vec2 position; in vec4 aS,aE,aC; uniform mat4 viewMatrix,projectionMatrix; uniform float uNow,uPx; out vec2 q; flat out vec4 vC; flat out vec2 vD;
void main(){ float t=(uNow-aS.w)/aE.w; if(t<0.||t>1.||aE.w<=0.){ gl_Position=vec4(2.); return; } vec3 way=aE.xyz-aS.xyz; float l=length(way); vec3 d=way/max(l,1e-4),u=abs(d.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.),s=normalize(cross(d,u)); u=cross(s,d); float a=aC.y*TAU+t*3.*(aC.z-.5),bow=aC.w*sin(t*3.1416)*l*.045;
  vec3 p=aS.xyz+way*(1.-pow(1.-t,1.35))+(s*cos(a)+u*sin(a))*bow-vec3(0.,.02,0.)*l*t*(1.-t); vec4 m=viewMatrix*vec4(p,1.); vec2 w=(mat3(viewMatrix)*d).xy; float z=-m.z,sp=length(w)+1e-4,mist=step(aC.x,.0055); w/=sp; float r=aC.x*smoothstep(0.,.12,t)*(1.-.35*smoothstep(.86,1.,t))*smoothstep(.10,.38,z),thin=min(1.,r/max(z*uPx*1.2,1e-5)); r=max(r,z*uPx*1.2); q=position; float st=1.+sp*(mist>.5?1.9:.34);
  m.xy+=(w*q.x*st+vec2(-w.y,w.x)*q.y/sqrt(st))*r; gl_Position=projectionMatrix*m; vC=vec4(aC.y,mist,thin*smoothstep(0.,.05,t),aC.w); vD=mat2(w.x,-w.y,w.y,w.x)*vec2(0.,1.); }`;
  const DROP_F = `${HEAD} in vec2 q; flat in vec4 vC; flat in vec2 vD; out vec4 o; uniform sampler2D tPic; uniform float uLum,uT;
${PAL}
void main(){ float r=dot(q,q); if(r>1.) discard; if(vC.y>.5){ vec3 c=textureLod(tPic,vec2(vC.x,vC.w),5.).rgb; c=mix(c,pal(vC.x+uT*.01),.35)*1.35; float g=(1.-r)*(1.-r); o=vec4(c*uLum*g,g*.30)*vC.z; return; }
  float z=sqrt(1.-r),f=1.-z; vec2 u=vec2(q.x*vD.y-q.y*vD.x,q.x*vD.x+q.y*vD.y); vec3 n=vec3(u,z),c=texture(tPic,u*(.36+.13*r)+.5).rgb; float L=max(dot(n,vec3(-.36,.72,.59)),0.); vec3 film=pal(vC.x+.3+.4*f); vec3 C=c*(.72+.45*L)+c*.5*pow(max(dot(n,vec3(.30,-.62,.72)),0.),3.)*1.1+film*(f*f*1.9+f*.22)+vec3(1.,.9,.98)*(pow(L,34.)*1.3+pow(1.-z,5.)*.5);
  float w=fwidth(r)+1e-4,A=smoothstep(1.,1.-2.*w,r)*vC.z; o=vec4(C*uLum*A,A*.94); }`;

  // ═══════════════════════════════════════════════════════════════ 🧪 the workbench ═══ masks and sheets are drawn here, off to the side
  const lab = new THREE.Scene(), labCam = new THREE.Camera(), page_ = new THREE.BufferGeometry(); page_.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const off = { depthTest: false, depthWrite: false }, plain = { ...off, blending: THREE.NoBlending }, BATCH = 256, SPLASH = 14;
  const bench_ = new THREE.Mesh(page_, null); bench_.frustumCulled = false; lab.add(bench_); lab.matrixWorldAutoUpdate = false;
  const copier = raw(FLAT_V, COPY_F, plain, { tFrom: { value: null } }), sheeter = raw(FLAT_V, SHEET_F, plain, { tFrom: { value: null }, uCut: { value: new THREE.Vector4() }, uStep: { value: new THREE.Vector2() }, uFlip: { value: 0 }, uPre: { value: 0 }, uLin: { value: 0 }, uTap: { value: 1 } });
  const puffer = raw(PUFF_V, PUFF_F, { ...off, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, { uMap: { value: new THREE.Vector4() }, uCell: { value: new THREE.Vector2() }, uNow: { value: 0 } });
  const puffs = new THREE.InstancedBufferGeometry(), pA = new THREE.InstancedBufferAttribute(new Float32Array(BATCH * 4), 4).setUsage(THREE.DynamicDrawUsage), pB = new THREE.InstancedBufferAttribute(new Float32Array(BATCH * 4), 4).setUsage(THREE.DynamicDrawUsage);
  { const p = [], ix = []; for (let k = 0; k < SPLASH; k++) { p.push(-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k); ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); } puffs.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); puffs.setIndex(ix); puffs.setAttribute('aA', pA); puffs.setAttribute('aB', pB); puffs.instanceCount = 0; }
  function draw(geometry, material, to, clear) { bench_.geometry = geometry; bench_.material = material; renderer.setRenderTarget(to); if (clear) renderer.clear(true, false, false); renderer.render(lab, labCam); }
  let wasTarget = null, wasFace = 0, wasMip = 0, wasXR = false, wasAuto = false, away = false;
  const zero = new THREE.Color(0), wasClear = new THREE.Color(); let wasAlpha = 0;
  function leave() { if (away) return; away = true; wasTarget = renderer.getRenderTarget(); wasFace = renderer.getActiveCubeFace(); wasMip = renderer.getActiveMipmapLevel(); wasXR = renderer.xr.enabled; wasAuto = renderer.autoClear; renderer.getClearColor(wasClear); wasAlpha = renderer.getClearAlpha(); renderer.xr.enabled = false; renderer.autoClear = false; renderer.setClearColor(zero, 0); }
  function back() { if (!away) return; away = false; renderer.setRenderTarget(wasTarget, wasFace, wasMip); renderer.xr.enabled = wasXR; renderer.autoClear = wasAuto; renderer.setClearColor(wasClear, wasAlpha); }

  // ---- the plates of the masks go from hand to hand: none is made while somebody sprays, if it can be helped ----
  const spare = []; let plates = 0; const SOFT = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;      // in 256 steps the flat places would lie in terraces, and the wet rim shows every one
  function plate() { if (spare.length) return spare.pop(); plates++; return new THREE.WebGLRenderTarget(SIDE, SIDE, { format: THREE.RGFormat, type: SOFT, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }); }
  function giveBack(p) { if (!p) return; if (spare.length < 3) spare.push(p); else { plates--; p.dispose(); } }

  // ═══════════════════════════════════════════════════════════════ 🎞️ sheets ═══
  const sheets = new Map(), GOO = { id: '-goo' }; let sheetsMade = 0;
  const lone = (r) => (r && (r.k === 'pic' || r.k === 'clip') && typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(r.id) ? { k: r.k, id: r.id, ...(r.k === 'pic' && typeof r.tab === 'string' && /^win\/[a-z0-9-]{1,40}$/.test(r.tab) ? { tab: r.tab } : {}) } : null);
  /** Under which name a picture lies here. `tab`: it is a tab that somebody shares, and that frame on the wall is where it moves. An older page does not know the word and shows its still picture */
  const nameOf = (r) => (r.tab ? 'tab/' + r.tab : r.k + '/' + r.id);
  function sheetOf(pic) {
    if (pic && !pic.mover && typeof pic.keep === 'function') pic = { id: pic.id || pic.name || 'mover' + (pic.sprayId || (pic.sprayId = ++serial)), ref: pic.ref, mover: pic, w: pic.w, h: pic.h };
    const ref = lone(pic.ref), id = ref ? nameOf(ref) : String(pic.id || (pic.canvas || pic.tex || pic).uuid || 'x' + ++serial), had = sheets.get(id); if (had) return had;
    const q = { id, ref, name: typeof pic.name === 'string' ? pic.name.slice(0, 60) : '', mover: pic.mover || null, tex: pic.tex || null, w: pic.w || 0, h: pic.h || 0, own: null, still: !pic.mover && !pic.tex, plate: null, ver: -1, src: null, users: 0, seen: false, side: 0, dead: false, n: 0, turn: 0, cut: new THREE.Vector4(), lastUse: 0 };
    if (q.still) { const c = pic.canvas; if (c) { q.own = new THREE.Texture(c); q.own.generateMipmaps = false; q.own.minFilter = q.own.magFilter = THREE.LinearFilter; q.own.flipY = true; q.own.needsUpdate = true; q.w = c.width; q.h = c.height; } }
    if (q.mover && q.mover.keep) try { q.mover.keep(); } catch (e) { console.warn('[spray]', e.message); }
    q.side = q.still ? STILL : MOVES; q.plate = new THREE.WebGLRenderTarget(q.side, q.side, { depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, anisotropy: light ? 2 : 4 }); sheetsMade++; sheets.set(id, q); return q;
  }
  /** One look at the picture. Only when it has changed, and once for all its tiles. */
  function print(q) {
    const t = q.own || (q.mover ? q.mover.tex : q.tex); if (!t || !t.image && !t.isRenderTargetTexture && !t.isVideoTexture) return false; if (t.isVideoTexture && t.update) t.update(); if (t === q.src && t.version === q.ver) return false; if (!t.version && !t.isRenderTargetTexture) return false;
    const m = t.image, w = q.mover ? q.mover.w || m && (m.videoWidth || m.width) : q.w || m && (m.videoWidth || m.width) || 1, h = q.mover ? q.mover.h || m && (m.videoHeight || m.height) : q.h || m && (m.videoHeight || m.height) || 1; q.src = t; q.ver = t.version; q.n++;
    const a = w / h, k = 1.16, cx = a > k ? k / a : 1, cy = a < 1 / k ? a * k : 1, u = sheeter.uniforms, taps = clamp(Math.ceil(Math.max(cx * w, cy * h) / q.side / 1.6), 1, 4);      // a wide picture loses its sides, as little as can be: it is pressed together by a sixth first
    u.uCut.value.set(0.5, cy < 1 ? 0.5 + (1 - cy) * 0.14 : 0.5, cx * 0.5, cy * 0.5); u.uStep.value.set(cx / q.side, cy / q.side); u.uTap.value = taps; u.uFlip.value = t.flipY || t.isRenderTargetTexture ? 0 : 1; u.uPre.value = t.premultiplyAlpha ? 1 : 0; u.uLin.value = t.colorSpace === 'srgb' ? 1 : 0; u.tFrom.value = t;
    leave(); draw(page_, sheeter, q.plate, false); u.tFrom.value = null; if (q.own) { q.own.dispose(); q.own.image = null; q.own = { version: q.ver, image: null, gone: true }; q.src = q.own; } return true;
  }
  function tear(q) { if (q.dead || q === goo) return; q.dead = true; sheets.delete(q.id); sheetsMade--; q.plate.dispose(); if (q.own && q.own.dispose) q.own.dispose(); if (q.mover && q.mover.let) try { q.mover.let(); } catch (e) { console.warn('[spray]', e.message); } }
  /** 📺 Whoever takes a shared tab down has ended it: nobody's paint may keep the look into their computer open. Its last picture stays on the walls. Somebody else's frame may be away for a moment when a line breaks, so there it is waited longer */
  let tabsAt = 0; function untab(q) { const m = q.mover; let up = false; if (!m.dead && !m.over) for (const k of m.at.keys()) if (!/^(spray|shelf)/.test(k)) { up = true; break; } if (up) { q.lost = 0; return; } q.lost = q.lost || T; if (!m.dead && !m.over && T - q.lost < (m.mine ? 3 : 14)) return; if (can === m) can = null; for (const k of [...m.at.keys()]) if (k.startsWith('spray')) m.gone(k); q.mover = null; q.still = true; q.src = null; try { m.let(); } catch (e) { console.warn('[spray]', e.message); } }
  const use = (q) => { q.users++; return q; }, unuse = (q) => { q.users--; if (q.users <= 0 && q !== now_.src) { q.users = 0; q.lastUse = T; tear(q); } };
  let goo = null, serial = 0;      // goo: what somebody else's spray shows until its picture has come
  function gooSheet() {
    const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#1a0530'; g.fillRect(0, 0, n, n); const L = [['#FF12A8', 0.32, 0.36, 0.42], ['#7A3BFF', 0.72, 0.30, 0.40], ['#12D4FF', 0.66, 0.74, 0.34], ['#FF7A52', 0.28, 0.78, 0.30], ['#FF3CC0', 0.52, 0.52, 0.22]];
    for (const [k, x, y, r] of L) { const q = g.createRadialGradient(x * n, y * n, 0, x * n, y * n, r * n); q.addColorStop(0, k); q.addColorStop(0.55, k + 'aa'); q.addColorStop(1, k + '00'); g.fillStyle = q; g.fillRect(0, 0, n, n); } goo = sheetOf({ id: GOO.id, canvas: c }); goo.users = 1; goo.goo = true;
  }

  // ═══════════════════════════════════════════════════════════════ 💧 layers ═══
  const layers = [], now_ = { src: null, pat: 0, size: 1, width: 1, drift: 1 }, RAD = Float32Array.from({ length: 32 }, (_, i) => 0.0125 * Math.pow(1.129, i)), LEN = Float32Array.from({ length: 8 }, (_, i) => 0.05 + 0.032 * i), ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', CBA = new Int8Array(128).fill(-1); for (let i = 0; i < 64; i++) CBA[ABC.charCodeAt(i)] = i;
  const rad5 = (r) => clamp(Math.round(Math.log(Math.max(r, 0.0125) / 0.0125) / Math.log(1.129)), 0, 31), STEP = 0.002, HALF = 4096, CELL = 0.035, TILE = CELL * 6;      // places are kept in steps of 2 mm, 8 m to each side
  const materials = {}, make = (i) => { const id = PATTERNS[i].id; return raw(SKIN_V, materials[id] || (materials[id] = skinF(id)), { ...over, side: THREE.DoubleSide }, { tPic: { value: null }, tMask: { value: null }, uMap: { value: new THREE.Vector4(0, 0, 1, 1) }, uAt: { value: new THREE.Vector4(0, 0, 1, 0) }, uS: { value: 0.28 }, uA: { value: 0 }, uF: { value: 0 }, uK: { value: 29 }, uBig: { value: STILL }, uDull: { value: 0 }, uLift: { value: 0.004 }, uN: { value: 3 }, uQ: { value: 1 }, uSlot: { value: 0 }, uBeat: { value: new THREE.Vector4(0, 0, 0, 0) } }); };
  const cloth = (n = 1200) => { const g = new THREE.BufferGeometry(), a = new THREE.BufferAttribute(new Float32Array(n), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', a); g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(V3(), 1); return g; };
  let T = 0, dT = 0.016, on = false, ready = false, dead = false, play = null, cost = 0, turnedN = room.turned ? room.turned.n : 0, level = 3, gen = 0, toldFull = false; const cm = new THREE.Matrix4(), a_ = V3(), b_ = V3(), c_ = V3(), d_ = V3(), n_ = V3();
  const isFlat = (s) => Math.abs(s.m.elements[5]) > 0.7;

  function newLayer(s, src, pat, size, drift, ox, oz, turn, mine) {
    const m = new THREE.Mesh(cloth(9600), make(pat)); m.matrixAutoUpdate = false; m.visible = false; m.frustumCulled = true; group.add(m); const u = m.material.uniforms, gx = Math.ceil(2 * s.hx / CELL) + 2, gz = Math.ceil(2 * s.hz / CELL) + 2;
    const L = { id: '', s, sid: s.id, src: use(src), ref: src.ref, pat, size, drift, ox, oz, turn, mine, own: '', by: null, mesh: m, u, P: new Int16Array(CAP * 2), K: new Uint8Array(CAP * 2), born: new Float32Array(CAP), n: 0, done: 0, S: new Int32Array(CAP), top: 0, str: '', grid: new Uint8Array(gx * gz), gx, gz, touch: new Uint8Array(Math.ceil(gx / 6) * Math.ceil(gz / 6)), geo: true, sig: 0, hx: s.hx, hz: s.hz, rev: s.rev, tri: null, box: [9, 9, -9, -9], dry: null, wet: null, next: null, build: -1, a: 0, show: 1, rank: 0, dirty: false, told: null, sentAt: -9, local: false, bye: false, runs: 0, last: T, seen: false, f: 0, placed: -9, b: src.b || '', world: new THREE.Matrix4().copy(s.m), nr: ++gen, at: 0, o: 0, late: 0, lifeEnd: 0 };
    L.dry = plate(); leave(); renderer.setRenderTarget(L.dry); renderer.clear(true, false, false);
    const pad = 0.02, ex = 2 * (s.hx + pad), ez = 2 * (s.hz + pad); u.uMap.value.set(-s.hx - pad, -s.hz - pad, 1 / ex, 1 / ez); L.cell = [ex / SIDE, ez / SIDE]; const an = turn / 64 * TAU; u.uAt.value.set(ox, -oz, Math.cos(an), Math.sin(an)); u.uS.value = tileOf(pat, size); u.tPic.value = src.plate.texture; u.uBig.value = src.side; u.tMask.value = L.dry.texture;
    { let S = 1; while (S * tileOf(pat, size) < 2.2 * Math.hypot(s.hx, s.hz) + 1) S /= 0.6180339887; u.uK.value = S; }      // how large the first triangle of the Penrose tiling must be to hold the whole surface. Steps of the golden ratio: the tiles are the same for everybody
    m.renderOrder = 1.5; L.dT = 0; L.at = above(); layers.push(L); order(); if (src.mover && src.mover.place) L.placed = -9; return L;
  }
  /** What is begun later lies higher. `at` counts on from the highest there is, and it goes with the layer: so whoever comes in late sees the same one on top as everybody else. */
  const above = () => { let n = 0; for (const L of layers) if (L.at > n) n = L.at; for (const w of waiting.values()) if (w.v.at > n) n = w.v.at; return Math.min(1e9, n + 1); };
  function order() { layers.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : a.nr - b.nr)); for (let i = 0; i < layers.length; i++) { const L = layers[i]; L.o = i; L.mesh.renderOrder = 1.5 + 0.02 * i; L.u.uLift.value = 0.0035 + 0.00012 * i; } }
  function drop(L) { if (L.dead) return; L.dead = true; const i = layers.indexOf(L); if (i >= 0) layers.splice(i, 1); stir(L.s); group.remove(L.mesh); L.mesh.geometry.dispose(); L.mesh.material.dispose(); giveBack(L.dry); giveBack(L.wet); giveBack(L.next); L.dry = L.wet = L.next = null; if (L.src.mover && L.src.mover.gone) try { L.src.mover.gone('spray' + L.nr); } catch { /* it is going */ } unuse(L.src); for (const g of guns) if (g.L === L) g.L = null; }

  /** The surface's own outline, cut into tiles of a hand's breadth. Only those are drawn which have paint of this layer in them that is not hidden under somebody's fresh paint: six layers over each other cost hardly more than one. No lists are made. */
  const pX = new Float64Array(24), pY = new Float64Array(24), qX = new Float64Array(24), qY = new Float64Array(24);
  function clip(tri, x0, z0, x1, z1, out, at) {
    for (let t = 0; t + 5 < tri.length && at < out.length - 60; t += 6) {
      if (Math.min(tri[t], tri[t + 2], tri[t + 4]) >= x1 || Math.max(tri[t], tri[t + 2], tri[t + 4]) <= x0 || Math.min(tri[t + 1], tri[t + 3], tri[t + 5]) >= z1 || Math.max(tri[t + 1], tri[t + 3], tri[t + 5]) <= z0) continue;
      let n = 3; for (let k = 0; k < 3; k++) { pX[k] = tri[t + k * 2]; pY[k] = tri[t + k * 2 + 1]; }
      for (let side = 0; side < 4 && n; side++) { let m = 0; for (let k = 0; k < n; k++) { const j = (k + 1) % n, ax = pX[k], ay = pY[k], bx = pX[j], by = pY[j], da = side === 0 ? ax - x0 : side === 1 ? x1 - ax : side === 2 ? ay - z0 : z1 - ay, db = side === 0 ? bx - x0 : side === 1 ? x1 - bx : side === 2 ? by - z0 : z1 - by; if (da >= 0) { qX[m] = ax; qY[m++] = ay; } if (da >= 0 !== db >= 0) { const f = da / (da - db); qX[m] = ax + (bx - ax) * f; qY[m++] = ay + (by - ay) * f; } } n = m; for (let k = 0; k < n; k++) { pX[k] = qX[k]; pY[k] = qY[k]; } }
      for (let k = 1; k + 1 < n; k++) { out[at++] = pX[0]; out[at++] = pY[0]; out[at++] = pX[k]; out[at++] = pY[k]; out[at++] = pX[k + 1]; out[at++] = pY[k + 1]; }
    } return at;
  }
  const cuts = new WeakMap();
  function triangles(s) { let c = cuts.get(s); if (c && c.rev === s.rev && c.poly === s.poly) return c.t; const v = []; for (let i = 0; i + 1 < s.poly.length; i += 2) v.push(new THREE.Vector2(s.poly[i], s.poly[i + 1])); const f = THREE.ShapeUtils.triangulateShape(v, []), t = new Float32Array(f.length * 6); f.forEach((q, i) => { for (let k = 0; k < 3; k++) { t[i * 6 + k * 2] = v[q[k]].x; t[i * 6 + k * 2 + 1] = v[q[k]].y; } }); c = { rev: s.rev, poly: s.poly, t }; cuts.set(s, c); return t; }
  function shape(L) {
    L.geo = false; const g = L.mesh.geometry, a = g.attributes.position, b = L.box, s = L.s, x0 = Math.max(b[0], -s.hx), x1 = Math.min(b[2], s.hx), z0 = Math.max(b[1], -s.hz), z1 = Math.min(b[3], s.hz); if (!s.poly) return; let at = 0;
    if (x1 > x0 && z1 > z0) { const tri = triangles(s), w = Math.ceil(L.gx / 6), h = Math.ceil(L.gz / 6); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (L.touch[j * w + i] && !hidden(L, i, j)) at = clip(tri, i * TILE - L.hx, j * TILE - L.hz, (i + 1) * TILE - L.hx, (j + 1) * TILE - L.hz, a.array, at); if (at >= a.array.length - 60) at = clip(tri, x0, z0, x1, z1, a.array, 0); }
    a.clearUpdateRanges(); a.addUpdateRange(0, at); a.needsUpdate = true; g.setDrawRange(0, at / 2); g.boundingSphere.center.set((x0 + x1) / 2, 0, (z0 + z1) / 2); g.boundingSphere.radius = Math.max(0.01, Math.hypot(x1 - x0, z1 - z0) / 2);
  }
  const lies = (Q, L) => Q !== L && Q.s === L.s && Q.o > L.o && Q.show > 0 && Q.a > 0.97 && !Q.bye && Q.build < 0 && Q.gx === L.gx && Q.gz === L.gz;
  function hidden(L, i, j) { for (const Q of layers) { if (!lies(Q, L) || Q.done < Q.n) continue; let all = true; for (let b = j * 6 + 1; b < j * 6 + 7 && all; b++) for (let a = i * 6 + 1; a < i * 6 + 7; a++) if (a < Q.gx - 1 && b < Q.gz - 1 && Q.grid[b * Q.gx + a] < 64) { all = false; break; } if (all) return true; } return false; }
  /** What lies above has changed: what lies below may come to light. */
  const stir = (s) => { for (const L of layers) if (L.s === s) L.geo = true; };
  function widen(L, x, z, r) { const b = L.box; if (x - r < b[0]) b[0] = x - r; if (z - r < b[1]) b[1] = z - r; if (x + r > b[2]) b[2] = x + r; if (z + r > b[3]) b[3] = z + r;
    const w = Math.ceil(L.gx / 6), h = Math.ceil(L.gz / 6), i0 = Math.max(0, Math.floor((x - r + L.hx) / TILE)), i1 = Math.min(w - 1, Math.floor((x + r + L.hx) / TILE)), j0 = Math.max(0, Math.floor((z - r + L.hz) / TILE)), j1 = Math.min(h - 1, Math.floor((z + r + L.hz) / TILE)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!L.touch[j * w + i]) { L.touch[j * w + i] = 1; L.geo = true; } }

  // ---- puffs ---- x z in steps of 2 mm from the middle of the surface, r: one of 32 radii, k: 0 to 23 which splash, 24 to 31 a run and how long it is
  const cellAt = (L, x, z) => { const i = Math.floor((x + L.hx) / CELL) + 1, j = Math.floor((z + L.hz) / CELL) + 1; return i < 0 || j < 0 || i >= L.gx || j >= L.gz ? -1 : j * L.gx + i; };
  const lain = (L, x, z) => { const c = cellAt(L, x, z); return c < 0 ? 250 : L.grid[c]; };
  /** How thick it lies, in hundredths, and rather too little than too much: what counts as covered has to be covered. */
  function count(L, i) {
    const x = L.P[i * 2] * STEP + L.hx, z = L.P[i * 2 + 1] * STEP + L.hz; if (L.K[i * 2 + 1] > 23) return; const r = RAD[L.K[i * 2]] * 0.50, k = 62 * Math.min(1, r * r / (CELL * CELL)), i0 = Math.max(0, Math.floor((x - r) / CELL)), i1 = Math.min(L.gx - 2, Math.ceil((x + r) / CELL)), j0 = Math.max(0, Math.floor((z - r) / CELL)), j1 = Math.min(L.gz - 2, Math.ceil((z + r) / CELL));
    for (let j = j0; j <= j1; j++) for (let a = i0; a <= i1; a++) { const u = (a + 0.5) * CELL - x, v = (j + 0.5) * CELL - z, f = 1 - (u * u + v * v) / (r * r); if (f > 0) { const c = (j + 1) * L.gx + a + 1; L.grid[c] = Math.min(250, L.grid[c] + k * f * f); } }
  }
  function letters(xi, zi, r, k) { const X = xi + HALF, Z = zi + HALF; return ABC[X >> 7] + ABC[(X & 127) >> 1] + ABC[(X & 1) << 5 | Z >> 8] + ABC[(Z & 255) >> 2] + ABC[(Z & 3) << 4 | r >> 1] + ABC[(r & 1) << 5 | k]; }
  function add(L, xi, zi, r, k, born, quiet = false, stroke = strokes) {
    if (L.n >= CAP) return -1; const i = L.n++; L.P[i * 2] = xi; L.P[i * 2 + 1] = zi; L.K[i * 2] = r; L.K[i * 2 + 1] = k; L.born[i] = born; L.S[i] = stroke; if (stroke > L.top) L.top = stroke; L.lifeEnd = Math.max(L.lifeEnd, born + (k > 23 ? RUN : LIFE)); count(L, i); if (!quiet) L.dirty = true; reach(L, i); L.last = T; return i;
  }
  /** All puffs as letters. Only somebody who has company needs them, and only what is new is written. */
  function letter(L) { for (let i = L.str.length / 6; i < L.n; i++) L.str += letters(L.P[i * 2], L.P[i * 2 + 1], L.K[i * 2], L.K[i * 2 + 1]); return L.str; }
  /** Fills the batch with puffs from..to and stamps them. */
  function stamp(L, from, to, now, target) {
    for (let at = from; at < to;) { let n = 0; const A = pA.array, B = pB.array; for (; at < to && n < BATCH; at++) { const o = n * 4, xi = L.P[at * 2], zi = L.P[at * 2 + 1], k = L.K[at * 2 + 1], run = k > 23; if (now < 1e8 && now < L.born[at]) continue; A[o] = xi * STEP; A[o + 1] = -zi * STEP; A[o + 2] = RAD[L.K[at * 2]]; A[o + 3] = k; B[o] = (Math.imul(xi + HALF, 73856093) ^ Math.imul(zi + HALF, 19349663)) & 0x3fffff; B[o + 1] = now < 1e8 ? L.born[at] - now : -99; B[o + 2] = run ? 1 : 0; B[o + 3] = run ? LEN[k - 24] : 0; n++; } if (!n) continue;
      pA.clearUpdateRanges(); pB.clearUpdateRanges(); pA.addUpdateRange(0, n * 4); pB.addUpdateRange(0, n * 4); pA.needsUpdate = pB.needsUpdate = true; puffs.instanceCount = n; const u = puffer.uniforms; u.uMap.value.set(L.u.uMap.value.x, L.u.uMap.value.y, L.u.uMap.value.z, L.u.uMap.value.w); u.uCell.value.set(L.cell[0], L.cell[1]); u.uNow.value = 0; draw(puffs, puffer, target, false); if (at < to) return at; }      // one batch in one go: the buffer is filled again for the next, and not twice in a frame
    return to;
  }
  /** Everything again from the first puff: after an undo, or when a surface has another size. It is made on a fresh plate over some frames, and only then shown. */
  function rebuild(L, still = true) { if (L.next) giveBack(L.next); L.next = plate(); leave(); renderer.setRenderTarget(L.next); renderer.clear(true, false, false); L.build = 0; if (still) for (let i = 0; i < L.n; i++) L.born[i] = -1e4; }
  function regrid(L) { L.grid.fill(0); L.touch.fill(0); L.box[0] = L.box[1] = 9; L.box[2] = L.box[3] = -9; for (let i = 0; i < L.n; i++) { count(L, i); reach(L, i); } stir(L.s); }
  function reach(L, i) { const x = L.P[i * 2] * STEP, z = L.P[i * 2 + 1] * STEP, k = L.K[i * 2 + 1], R = RAD[L.K[i * 2]]; if (k > 23) { widen(L, x, z, R * 3); widen(L, x, z + LEN[k - 24] * 0.5, LEN[k - 24] * 0.5); widen(L, x, z + LEN[k - 24], R * 4); } else widen(L, x, z, R * 1.75 + 0.02); }
  function cook(L) {
    if (L.build >= 0) { const stop = L.n; leave(); L.build = stamp(L, L.build, Math.min(stop, L.build + BATCH), 1e9, L.next); if (L.build >= stop) { giveBack(L.dry); L.dry = L.next; L.next = null; L.build = -1; L.done = stop; } else if (!L.wet) { L.u.tMask.value = L.dry.texture; return; } if (L.build >= 0) return; }
    if (L.done >= L.n) { if (L.wet) { giveBack(L.wet); L.wet = null; } L.u.tMask.value = L.dry.texture; return; }
    let to = L.done; while (to < L.n && to - L.done < BATCH && T - L.born[to] >= (L.K[to * 2 + 1] > 23 ? RUN : LIFE)) to++; if (to > L.done) { leave(); stamp(L, L.done, to, 1e9, L.dry); L.done = to; return cook2(L); } cook2(L);
  }
  function cook2(L) { if (L.done >= L.n) { L.u.tMask.value = L.dry.texture; if (L.wet) { giveBack(L.wet); L.wet = null; } return; } if (!L.wet) L.wet = plate(); leave(); copier.uniforms.tFrom.value = L.dry.texture; draw(page_, copier, L.wet, false); stampWet(L); L.u.tMask.value = L.wet.texture; }
  function stampWet(L) { let at = L.done; while (at < L.n) { const was = at; at = stamp(L, at, Math.min(L.n, at + BATCH), T, L.wet); if (at === was) break; } }

  // ═══════════════════════════════════════════════════════════════ 🔫 the hands that spray ═══
  const gun = (i) => ({ i, on: false, was: false, live: false, press: 0, flow: 0, acc: 0, from: V3(), o: V3(), d: V3(0, 0, -1), po: V3(), pd: V3(0, 0, -1), smooth: V3(0, 0, -1), nose: V3(), hand: i < 2, id: null, x: 0, y: 0, type: '', reach: 5, dwell: 0, lx: 0, lz: 0, L: null, ls: null, stroke: 0, shown: 0, tone: null, buzz: 0, dist: 1, hit: false, hs: null, hx: 0, hz: 0, R: 0.1, path: new Float32Array(48), pn: 0, runAt: 0, ghost: null, ga: 0, began: false, far: 1 });
  const guns = [gun(0), gun(1), gun(2), gun(3), gun(4)]; let strokes = 0; const hover = { x: 0, y: 0, on: false, at: -9 };
  const rnd = () => Math.random(), bell = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1;
  /** Whose layer a stroke goes into. What is sprayed with the same picture, pattern and size on the same surface grows together, also with what somebody else has begun there. */
  function layerFor(s, x, z, g) {
    let old = null; for (let i = layers.length - 1; i >= 0; i--) { const L = layers[i]; if (L.s !== s || L.bye || L.pat !== now_.pat || L.size !== now_.size || L.src !== now_.src) continue; if (L.mine && L.n < CAP) { if (layers.indexOf(L) < layers.length - 1 && covers(layers, i, s)) { old = L; break; } return L; } if (!old) old = L; }
    while (layers.length >= KEEP) { const q = layers.find((L) => L.mine) || layers[0]; tellGone(q); drop(q); if (!toldFull) { toldFull = true; kit.say('That is as much as the walls hold. The oldest spray made room', 7); } }
    let turn = 0; if (isFlat(s)) { kit.dirIn(s, g.d, a_); turn = ((Math.round(Math.atan2(a_.x, -a_.z) / TAU * 24) % 24 + 24) % 24) * 64 / 24; turn = Math.round(turn) % 64; } let ox = Math.round(x / STEP) * STEP, oz = Math.round(z / STEP) * STEP; if (old) { ox = old.ox; oz = old.oz; turn = old.turn; }
    const L = newLayer(s, now_.src, now_.pat, now_.size, now_.drift, ox, oz, turn, true); L.id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); L.own = seal(L.id); order(); return L;
  }
  /** Somebody painted something else over it since: going on underneath would do nothing to be seen. */
  const covers = (l, i, s) => { for (let k = i + 1; k < l.length; k++) if (l[k].s === s && !l[k].bye) { const a = l[k].box, b = l[i].box; if (a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]) return true; } return false; };
  /** Whether it lies thick there already, in any layer of the same kind that nothing else lies on. */
  function thick(s, x, z, q) { for (let i = layers.length - 1; i >= 0; i--) { const L = layers[i]; if (L.s !== s || L.bye) continue; if (L.pat === now_.pat && L.size === now_.size && L.src === now_.src) { if (lain(L, x, z) >= 80 && lain(L, x + q, z) >= 80 && lain(L, x - q, z) >= 80 && lain(L, x, z + q) >= 80 && lain(L, x, z - q) >= 80) return true; } else { const c = cellAt(L, x, z); if (c >= 0 && L.grid[c] > 30) return false; } } return false; }
  const cone = (dist) => clamp(0.028 + dist * WIDTHS[now_.width][1], 0.03, 0.42);

  // ---- 💦 what flies ----
  const drops = new THREE.InstancedBufferGeometry(), dS = new THREE.InstancedBufferAttribute(new Float32Array(DROPS * 4), 4).setUsage(THREE.DynamicDrawUsage), dE = new THREE.InstancedBufferAttribute(new Float32Array(DROPS * 4), 4).setUsage(THREE.DynamicDrawUsage), dC = new THREE.InstancedBufferAttribute(new Float32Array(DROPS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  drops.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); drops.setIndex([0, 1, 2, 0, 2, 3]); drops.setAttribute('aS', dS); drops.setAttribute('aE', dE); drops.setAttribute('aC', dC); drops.instanceCount = DROPS; drops.boundingSphere = new THREE.Sphere(V3(), 99);
  const dropMat = raw(DROP_V, DROP_F, over, { tPic: { value: null }, uNow: { value: 0 } }), rain = new THREE.Mesh(drops, dropMat); rain.frustumCulled = false; rain.renderOrder = 3; rain.visible = false; rain.matrixAutoUpdate = false; group.add(rain); let dropAt = 0, rainEnd = -1, dLow = 0, dN = 0, epoch = 0;      // epoch: times are told from here, or a page that is open for hours would run out of digits
  function fly(from, to, at, time, size, hue) { const o = dropAt * 4; dS.array[o] = from.x; dS.array[o + 1] = from.y; dS.array[o + 2] = from.z; dS.array[o + 3] = at - epoch; dE.array[o] = to.x; dE.array[o + 1] = to.y; dE.array[o + 2] = to.z; dE.array[o + 3] = time; dC.array[o] = size; dC.array[o + 1] = hue; dC.array[o + 2] = rnd(); dC.array[o + 3] = rnd(); if (!dN) dLow = dropAt; dropAt = (dropAt + 1) % DROPS; dN++; rainEnd = Math.max(rainEnd, at + time); }

  /** One breath of the can: a body of paint on whatever the cone meets, and what is seen of it in the air. */
  function puff(g, o, d, when) {
    const wide = WIDTHS[now_.width][1] * 0.42; b_.set(d.x + bell() * wide, d.y + bell() * wide, d.z + bell() * wide).normalize(); const h = room.hit(o, b_, g.reach); if (!h || !h.s) { spit(g, o, b_, when); return; }
    const s = h.s, dist = h.d, x = h.x, z = h.z, Rc = cone(dist * g.far), land = when + 0.05 + dist / 5.2; if (g.ls !== s) { g.ls = s; g.dwell = 0; g.lx = x; g.lz = z; }
    let L = g.L; if (L && (L.dead || L.bye || L.s !== s || L.n >= CAP || L.src !== now_.src || L.pat !== now_.pat || L.size !== now_.size)) L = g.L = null;
    const r = rad5(Rc * (0.62 + 0.24 * rnd()) * (1 + 0.5 * ss(0.5, 2.2, g.dwell))), R = RAD[r], q = R * 0.5, full = thick(s, x, z, q), runs = full && g.dwell > 0.45 && !isFlat(s) && T > g.runAt && (!L || L.runs < 90), xi = clamp(Math.round(x / STEP), -HALF, HALF - 1), zi = clamp(Math.round(z / STEP), -HALF, HALF - 1);
    if (!full || runs) { if (!L) L = g.L = layerFor(s, x, z, g); }
    if (!full) add(L, xi, zi, r, Math.floor(rnd() * 24), land, false, g.stroke);      // where it lies thick already another one would change nothing: it is seen to fly, and it is not kept
    else if (runs) { g.runAt = T + 0.30 + 0.5 * rnd(); L.runs++; add(L, clamp(xi + Math.round(bell() * Rc * 0.8 / STEP), -HALF, HALF - 1), clamp(zi + Math.round(Rc * (0.25 + 0.4 * rnd()) / STEP), -HALF, HALF - 1), rad5(0.0125 + 0.008 * rnd()), 24 + Math.min(7, Math.floor(rnd() * 5 + 3 * ss(0.5, 3, g.dwell))), land, false, g.stroke); }      // held still for too long, and it runs down
    g.dist = dist; c_.copy(h.p); for (let k = 0, n = light ? 6 : 9; k < n; k++) { const big = k < 2, a = rnd() * TAU, e = Math.sqrt(rnd()) * Rc * (big ? 0.75 : 1.15); kit.outOf(s, x + Math.cos(a) * e, 0.004, z + Math.sin(a) * e, d_); a_.copy(g.nose); a_.x += bell() * 0.012; a_.y += bell() * 0.012; a_.z += bell() * 0.012; fly(a_, d_, when + rnd() * 0.03, (0.05 + dist / 5.2) * (big ? 1 : 0.8 + 0.5 * rnd()), big ? 0.0105 + 0.0125 * rnd() * Math.min(1, 0.5 + dist * 0.5) : 0.0018 + 0.0036 * rnd(), rnd()); }
    if (T > g.buzz) { g.buzz = T + 0.09; if (crestN < 8) { const c = crests[crestN++]; c.at = land; c.s = s; c.x = x; c.z = z; c.a = 0.10 + 0.10 * Math.min(1, Rc * 5); } if (g.hand) kit.buzz(g.i, 0.10 + 0.12 * g.flow, 24); }
  }
  function spit(g, o, d, when) { for (let k = 0; k < 4; k++) { d_.copy(o).addScaledVector(d, 1.1 + rnd() * 0.7); d_.x += bell() * 0.12; d_.y += bell() * 0.12 - 0.12; d_.z += bell() * 0.12; fly(g.nose, d_, when + rnd() * 0.03, 0.34 + 0.2 * rnd(), k ? 0.0022 : 0.010, rnd()); } }      // nothing there to land on
  const crests = Array.from({ length: 8 }, () => ({ at: 0, s: null, x: 0, z: 0, a: 0 })); let crestN = 0;

  /** One hand, one frame. The way between two frames is filled in, however fast somebody sweeps. */
  function pull(g, dt) {
    if (g.on && !g.was) { g.stroke = ++strokes; g.acc = 0.7; g.po.copy(g.o); g.pd.copy(g.d); g.dwell = 0; g.L = null; g.ls = null; g.runAt = T + 0.5; g.pn = 0; }
    if (!g.on) { if (g.was) { g.L = null; quietly(g); } g.was = false; g.flow = ease(g.flow, 0, dt, 0.05); return; } g.was = true;
    const h = room.hit(g.o, g.d, g.reach); let run = 0, R = 0.1; if (h && h.s) { R = cone(h.d * g.far); g.dist = h.d; const e = kit.outOf(h.s, h.x, 0, h.z, a_); n_.copy(g.po).addScaledVector(g.pd, h.d); run = e.distanceTo(n_); if (g.ls === h.s && Math.hypot(h.x - g.lx, h.z - g.lz) < R * 0.5) g.dwell += dt; else { g.dwell = Math.max(0, g.dwell - 4 * dt); g.lx += (h.x - g.lx) * 0.3; g.lz += (h.z - g.lz) * 0.3; } }
    g.flow = ease(g.flow, g.press, dt, 0.035); g.acc += Math.max(dt * 26 * g.flow, Math.min(6, run / (R * 0.30)) * g.flow); let n = Math.min(8, Math.floor(g.acc)); g.acc -= n; if (g.acc > 1) g.acc = 1;
    for (let k = 0; k < n; k++) { const f = (k + 1) / n; c_.copy(g.po).lerp(g.o, f); d_.copy(g.pd).lerp(g.d, f).normalize(); dir_.copy(d_); at_.copy(c_); puff(g, at_, dir_, T - dt * (1 - f)); }
    g.po.copy(g.o); g.pd.copy(g.d); hiss(g);
  }
  const dir_ = V3(), at_ = V3();
  // ---- 🔊 a breath of wet air, if the sound of the page is on. It never switches it on ----
  function hiss(g) { const v = kit.mods.voice; if (!v || !v.on || v.hushed || !v.stream) { quietly(g); return; } if (g.tone && !g.tone.live) g.tone = null; if (!g.tone) { if (T < g.shown) return; g.shown = T + 0.4; g.tone = v.stream(0); if (!g.tone) return; } const near = 1 - ss(0.1, 1.8, g.dist); g.tone.set(110, 165, 0, 1, 1500 + 2600 * near + 500 * Math.sin(T * 31 + g.i) * g.flow, 1.1, 0.085 * g.flow, g.nose.x, g.nose.y, g.nose.z); }
  function quietly(g) { if (g.tone) { try { g.tone.free(); } catch { /* its lane is gone */ } g.tone = null; } }

  // ---- 👁️ where it would land: a small round window through which the pattern is already seen ----
  const ghosts = []; let lens = null;
  function ghost(k) { const mats = PATTERNS.map((_, i) => make(i)), m = new THREE.Mesh(cloth(), mats[0]); m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = 2.04 + k * 0.01; m.frustumCulled = false; for (const q of mats) { q.uniforms.tMask.value = lens.texture; q.uniforms.uLift.value = 0.0068; } group.add(m); return { m, mats, a: 0, s: null, x: 0, z: 0, R: 0.1, ox: 0, oz: 0, turn: 0, pat: -1, f: 0 }; }
  function peek(G, g, show, dt) {
    const h = show ? room.hit(g.o, g.d, g.reach) : null, there = h && h.s && now_.src; let to = there ? g.on ? 0 : 0.80 : 0; if (there) { if (G.s !== h.s) { G.s = h.s; G.a = 0; G.x = h.x; G.z = h.z; } const k = 1 - Math.exp(-dt / 0.03); G.x += (h.x - G.x) * k; G.z += (h.z - G.z) * k; G.R = cone(h.d * g.far) * 1.25; }
    G.a = ease(G.a, to, dt, to ? 0.12 : 0.06); if (!(G.a > 0.02) || !G.s || G.s.gone > 0.5) { G.m.visible = false; return; }
    let ox = null, oz = 0, turn = 0; for (let i = layers.length - 1; i >= 0; i--) { const L = layers[i]; if (L.s === G.s && L.pat === now_.pat && L.size === now_.size && L.src === now_.src) { ox = L.ox; oz = L.oz; turn = L.turn; break; } } if (ox === null) { if (G.pat !== now_.pat || Math.hypot(G.ox - G.x, G.oz - G.z) > 1.4 * tileOf(now_.pat, now_.size)) { G.ox = G.x; G.oz = G.z; } ox = G.ox; oz = G.oz; if (isFlat(G.s)) { kit.dirIn(G.s, g.d, a_); turn = Math.round(((Math.round(Math.atan2(a_.x, -a_.z) / TAU * 24) % 24 + 24) % 24) * 64 / 24) % 64; } } G.pat = now_.pat;
    const m = G.m, q = m.material = G.mats[now_.pat], u = q.uniforms, R = G.R, g_ = m.geometry; m.matrix.copy(G.s.m); m.matrixWorldNeedsUpdate = true; const nV = clip(triangles(G.s), G.x - R, G.z - R, G.x + R, G.z + R, g_.attributes.position.array, 0); g_.attributes.position.clearUpdateRanges(); g_.attributes.position.addUpdateRange(0, nV); g_.attributes.position.needsUpdate = true; g_.setDrawRange(0, nV / 2);
    u.uMap.value.set(G.x - R, -G.z - R, 0.5 / R, 0.5 / R); const an = turn / 64 * TAU; u.uAt.value.set(ox, -oz, Math.cos(an), Math.sin(an)); u.uS.value = tileOf(now_.pat, now_.size); u.uA.value = G.a; u.tPic.value = now_.src.plate.texture; u.uBig.value = now_.src.side; u.uSlot.value = G.s.slot; { let S = 1; while (S * tileOf(now_.pat, now_.size) < 2.2 * Math.hypot(G.s.hx, G.s.hz) + 1) S /= 0.6180339887; u.uK.value = S; } tune(q, now_.pat, now_.drift && !(play && play.calm) ? (G.f += dt) : G.f); m.visible = true;
  }
  function tune(q, pat, f) { const u = q.uniforms, d = DEEP[PATTERNS[pat].id]; u.uF.value = f; u.uN.value = level >= 3 ? d[1] : level === 2 ? Math.max(d[0], d[1] - 1) : level === 1 ? Math.min(d[1], d[0] + (light ? 0 : 1)) : d[0]; u.uQ.value = level >= 1 ? 1 : 0; }

  // ═══════════════════════════════════════════════════════════════ 🎬 a frame ═══
  const shoulder = V3(), right = V3(); let rankAt = 0, sentAt = 0, laterAt = 0, beforeId = null;
  function aim(g, i, dt) {
    const h = kit.hands[i], busy = !on || !play.presenting || !h || !h.live || h.on < 0.5 || kit.hold[i] || play.toysHold && play.toysHold[i] || play.oraclesHold && play.oraclesHold[i] || kit.air && kit.air.mine && kit.air.mine[i] || kit.builder && kit.builder.mine && kit.builder.mine[i] || h.fist > 0.6 && h.kind !== 'wand' ; g.live = !busy; if (busy) { g.on = false; g.press = 0; g.began = false; g.shownHand = false; return; }
    const e = kit.me.eye, L = kit.me.look; let want = false, near = false;
    if (h.kind === 'wand') { g.d.copy(h.F); g.o.copy(h.palm).addScaledVector(g.d, 0.02); g.nose.copy(h.palm).addScaledVector(g.d, 0.09); want = h.trig > (g.on ? 0.10 : 0.22); g.press = want ? 0.35 + 0.65 * ss(0.15, 0.95, h.trig) : 0; g.reach = 5; g.shownHand = true;
      // the trigger presses beads as well: what begins on one is no spray, until it is let go
      if (want && !g.on && !g.tired) { let bead = !!(kit.docked && kit.docked(g.o, g.d)); if (!bead && kit.wins && kit.wins.beadAt) { const q = room.hit(g.o, g.d, g.reach); bead = !!(q && q.s) && kit.wins.beadAt(q.s, q.x, q.z); } if (bead) g.tired = true; } }
    else {
      const pinch = h.pinch > (g.on && !g.palm ? 0.42 : 0.80);
      // the open palm, held toward a surface like somebody who pushes a door. It has to be meant: up, before the body, and flat towards it
      const q = pinch || h.fist > 0.25 || h.ext[1] < 0.72 || h.ext[2] < 0.72 || h.ext[3] < 0.70 ? null : room.hit(at_.copy(h.palm).addScaledVector(h.N, -0.12), h.N, g.palm ? 1.15 : 1.0); let flatTo = 0; if (q && q.s) { kit.normalOf(q.s, n_); flatTo = -n_.dot(h.N); } // Floor, tables and seats are for the pinch: a hand that rests on a knee or a table lies just as flat towards them. And a palm that looks its own visitor in the eye calls the menu
      const up = h.palm.y > e.y - 0.62 && !(q && q.s && isFlat(q.s)), out_ = Math.hypot(h.palm.x - e.x, h.palm.z - e.z) > 0.24, own_ = b_.copy(e).sub(h.palm).normalize().dot(h.N) > 0.45, meant = flatTo > (g.palm ? 0.70 : 0.82) && up && out_ && !own_;
      // it begins with a sweep along the wall or a push towards it, as seen from the head: hands that talk, or only hang there, do neither
      b_.copy(h.palm).sub(e); if (!meant || !g.hold) g.from.copy(b_); else g.from.lerp(b_, 1 - Math.exp(-dt)); g.hold = meant ? (g.hold || 0) + dt : 0; let sweeps = false; if (meant) { b_.sub(g.from); const push = -b_.dot(n_); sweeps = push > 0.06 || Math.sqrt(Math.max(0, b_.lengthSq() - push * push)) > 0.10; } g.palm = !pinch && meant && g.hold > 0.14 && (g.palm || sweeps); near = g.palm;
      if (near) { g.smooth.lerp(h.N, 1 - Math.exp(-dt / 0.05)).normalize(); g.d.copy(g.smooth); g.o.copy(at_); g.nose.copy(h.palm).addScaledVector(h.N, 0.025); want = true; g.press = 0.55 + 0.45 * ss(0.9, 0.35, q.d); g.reach = 1.3; }
      else { right.set(-L.z, 0, L.x); if (right.lengthSq() > 1e-4) right.normalize(); shoulder.copy(e).addScaledVector(right, h.sgn * 0.16); shoulder.y -= 0.20; b_.copy(h.pp).sub(shoulder); if (b_.lengthSq() > 1e-4) { b_.normalize(); if (g.smooth.dot(b_) < 0.5) g.smooth.copy(b_); g.smooth.lerp(b_, 1 - Math.exp(-dt / (g.on ? 0.045 : 0.09))).normalize(); } g.d.copy(g.smooth); g.o.copy(h.pp); g.nose.copy(h.pp); want = pinch; g.press = pinch ? 1 : 0; g.reach = 5; }
      g.shownHand = h.palm.y > e.y - 0.55 && !near;
    }
    if (g.tired) { if (!want) g.tired = false; want = false; g.press = 0; }      // after Stop, and after the press that has opened it, a hand has to let go once
    g.far = 1; g.on = want; if (want) { kit.hold[i] = 'spray'; kit.mute.hand[i] = Math.max(kit.mute.hand[i], 1); }
  }
  const onScreen = (g) => { const c = kit.camera; g.d.set(g.x * c.aspect, g.y, -1 / Math.tan(c.fov * Math.PI / 360)).normalize().applyQuaternion(c.quaternion); g.o.copy(c.position); g.nose.set(0.16, -0.20, -0.42).applyQuaternion(c.quaternion).add(c.position); g.far = 0.42; g.reach = 12; };

  function step(dt, t, p) {
    if (dead || !ready) return; const c0 = performance.now(); T = t; dT = dt; play = p; level = p.level === undefined ? 3 : p.level; if (epoch === 0 || !rain.visible && T - epoch > 600) epoch = T - 1;
    if (room.turned && room.turned.n !== turnedN) turnedN = room.turned.n;      // a new middle of the world: the matrices of the surfaces have it already, and the paint sticks to them
    // --- the hands
    if (on || guns[0].was || guns[1].was) { for (let i = 0; i < 2; i++) aim(guns[i], i, dt); } for (let i = 2; i < 5; i++) { const g = guns[i]; if (g.id === null && !g.was) continue; if (p.presenting || !on) { g.id = null; g.on = false; } if (g.id !== null) { onScreen(g); if (!g.began) { g.began = true; } g.on = true; g.press = 1; } else g.on = false; }
    if (on && now_.src) for (const g of guns) { if (g.on || g.was) { g.d.normalize(); if (g.id !== null && g.pn > 1) sweep(g, dt); else pull(g, dt); } } else for (const g of guns) if (g.was) { g.on = false; pull(g, dt); }
    if (dN) { if (dN >= DROPS || dLow + dN > DROPS) for (let k = 0; k < 3; k++) { A3[k].clearUpdateRanges(); A3[k].needsUpdate = true; } else for (let k = 0; k < 3; k++) { A3[k].clearUpdateRanges(); A3[k].addUpdateRange(dLow * 4, dN * 4); A3[k].needsUpdate = true; } dN = 0; } rain.visible = T < rainEnd && !!now_.src; if (rain.visible) { dropMat.uniforms.uNow.value = T - epoch; dropMat.uniforms.tPic.value = now_.src.plate.texture; }
    for (let k = crestN - 1; k >= 0; k--) { const c = crests[k]; if (T >= c.at) { if (c.s && !(c.s.gone > 0.5)) kit.crest(c.s, c.x, c.z, c.a); crestN--; crests[k] = crests[crestN]; crests[crestN] = c; } }
    // --- the window before the hand
    if (ghosts.length) { const flat = !p.presenting; if (flat && on && hover.on && guns[2].id === null) { const g = guns[2]; g.x = hover.x; g.y = hover.y; onScreen(g); } peek(ghosts[0], flat ? guns[2] : guns[0], on && (flat ? hover.on : guns[0].live && guns[0].shownHand), dt); peek(ghosts[1], guns[1], on && !flat && guns[1].live && guns[1].shownHand, dt); }
    // --- which of them are seen, and how many may be
    if (T > rankAt) { rankAt = T + 0.25; rank(); inCan(); for (const L of layers) { let q = 0; for (const Q of layers) if (lies(Q, L) && Q.done >= Q.n) q += Q.nr * 4001 + Q.n; if (q !== L.sig) { L.sig = q; L.geo = true; } } }
    for (const q of sheets.values()) q.seen = false; if (on && now_.src) now_.src.seen = true;
    for (let i = layers.length - 1; i >= 0; i--) { const L = layers[i], s = L.s; if (s.gone >= 1 || room.surfaces.indexOf(s) < 0) { if (!s.gone || s.gone >= 1) { L.late += dt; if (L.late > 0.5 || s.gone >= 1) { goneWith(L); continue; } } } else L.late = 0;
      if (L.bye) { L.a = ease(L.a, 0, dt, 0.12); if (L.a < 0.01) { drop(L); continue; } } else L.a = ease(L.a, L.show * (1 - (s.gone || 0)), dt, L.show ? 0.07 : 0.25);
      if (s.rev !== L.rev || s.hx !== L.hx || s.hz !== L.hz) moved(L); const m = L.mesh; if (!same(m.matrix, s.m)) { m.matrix.copy(s.m); m.matrixWorldNeedsUpdate = true; } L.world.copy(s.m); if (L.build >= 0 || L.done < L.n || L.wet) cook(L); if (L.geo) shape(L); m.visible = L.a > 0.01 && L.n > 0; if (!m.visible) continue; L.src.seen = L.src.seen || L.show > 0; if (L.drift && !p.calm) L.f += dt * (kit.beat ? kit.beat.flow(L.b) : 1); L.u.uA.value = L.a; L.u.uSlot.value = s.slot; L.u.uDull.value = L.src.goo ? 1 : 0; tune(m.material, L.pat, L.f);
      if (L.src.mover && L.src.mover.place && T - L.placed > 0.5) { L.placed = T; const b = L.box; kit.outOf(s, (b[0] + b[2]) / 2, 0.05, (b[1] + b[3]) / 2, a_); try { L.src.mover.place('spray' + L.nr, a_.x, a_.y, a_.z, Math.max(b[2] - b[0], b[3] - b[1]) / 2); } catch { /* a silent one */ } } }
    // --- the pictures that move. One look each, and on the lowest rung only every other frame
    if (T > tabsAt) { tabsAt = T + 0.5; for (const q of sheets.values()) if (q.mover && q.mover.kind === 'cast') untab(q); }
    for (const q of sheets.values()) if (q.seen && !(level === 0 && !q.still && (q.turn ^= 1))) print(q);
    back(); talk(); cost += (performance.now() - c0 - cost) * 0.05;
  }
  const A3 = [dS, dE, dC], same = (a, b) => { const x = a.elements, y = b.elements; for (let i = 0; i < 16; i++) if (x[i] !== y[i]) return false; return true; };
  /** A mouse has been to many places since the last frame: all of them are painted. */
  function sweep(g, dt) { const n = g.pn; g.pn = 0; const m = Math.min(n, 24), X = g.x, Y = g.y; for (let k = 0; k < m; k++) { g.x = g.path[k * 2]; g.y = g.path[k * 2 + 1]; onScreen(g); g.d.normalize(); pull(g, dt / m); } g.x = X; g.y = Y; }
  const eye = V3(), see = V3();
  function rank() {
    const c = play.presenting ? kit.me.eye : kit.camera.position; eye.copy(c); if (play.presenting) see.copy(kit.me.look); else see.set(0, 0, -1).applyQuaternion(kit.camera.quaternion); let n = 0; const most = play.presenting ? level >= 3 ? 6 : level >= 1 ? 4 : 3 : 12;
    for (const L of layers) { const g = L.mesh.geometry.boundingSphere; a_.copy(g.center).applyMatrix4(L.s.m); b_.copy(a_).sub(eye); const d = b_.length(), r = g.radius, ahead = b_.dot(see); kit.normalOf(L.s, n_); const front = -b_.dot(n_) > -0.01; L.rank = front && (d < r * 1.1 || ahead > d * 0.45 - r) ? r / Math.max(0.3, d) + 0.001 * L.o + (T - L.last < 3 ? 9 : 0) : 0; if (L.rank > 0) n++; }
    if (n <= most) { for (const L of layers) if (!L.show) { L.show = 1; stir(L.s); } return; } if (play.presenting) once('most', `${most > 5 ? 'Six' : most > 3 ? 'Four' : 'Three'} sprays are seen at a time in here, the nearest first`); for (const L of layers) { let better = 0; if (L.rank > 0) for (const q of layers) if (q.rank > L.rank) better++; const v = better < most ? 1 : 0; if (v !== L.show) { L.show = v; stir(L.s); } }
  }
  /** The outline of the surface has changed, and maybe its middle: what is painted stays where it is in the room. */
  function moved(L) {
    const s = L.s; if (L.rev !== s.rev || L.hx !== s.hx || L.hz !== s.hz) { cm.copy(s.inv).multiply(L.world); const p0 = a_.set(0, 0, 0).applyMatrix4(cm), ang = Math.atan2(cm.elements[2], cm.elements[0]); const shift = Math.hypot(p0.x, p0.z) > 0.004 || Math.abs(ang) > 0.004, grew = Math.abs(L.hx - s.hx) + Math.abs(L.hz - s.hz) > 0.002; const dx = p0.x, dz = p0.z; L.rev = s.rev;
      if (shift && Math.abs(p0.y) < 0.3 && Math.hypot(dx, dz) < 6) { const c = Math.cos(ang), n = Math.sin(ang); for (let i = 0; i < L.n; i++) { const x = L.P[i * 2] * STEP, z = L.P[i * 2 + 1] * STEP; L.P[i * 2] = clamp(Math.round((x * c - z * n + dx) / STEP), -HALF, HALF - 1); L.P[i * 2 + 1] = clamp(Math.round((x * n + z * c + dz) / STEP), -HALF, HALF - 1); } const x = L.ox * c - L.oz * n + dx, z = L.ox * n + L.oz * c + dz; L.ox = x; L.oz = z; L.turn = ((Math.round(L.turn - ang / TAU * 64) % 64) + 64) % 64; const an = L.turn / 64 * TAU; L.u.uAt.value.set(x, -z, Math.cos(an), Math.sin(an)); L.str = ''; if (L.mine) L.dirty = true; }
      if (shift || grew) { L.hx = s.hx; L.hz = s.hz; const pad = 0.02, ex = 2 * (s.hx + pad), ez = 2 * (s.hz + pad); L.gx = Math.ceil(2 * s.hx / CELL) + 2; L.gz = Math.ceil(2 * s.hz / CELL) + 2; L.grid = new Uint8Array(L.gx * L.gz); L.touch = new Uint8Array(Math.ceil(L.gx / 6) * Math.ceil(L.gz / 6)); L.u.uMap.value.set(-s.hx - pad, -s.hz - pad, 1 / ex, 1 / ez); L.cell[0] = ex / SIDE; L.cell[1] = ez / SIDE; regrid(L); if (L.wet) { giveBack(L.wet); L.wet = null; } L.done = L.n; leave(); renderer.setRenderTarget(L.dry); renderer.clear(true, false, false); let at = 0; while (at < L.n) at = stamp(L, at, Math.min(L.n, at + BATCH), 1e9, L.dry); for (let i = 0; i < L.n; i++) L.born[i] = -1e4; } else stir(s); }
  }

  // ═══════════════════════════════════════════════════════════════ 🫂 the room ═══
  const net = () => kit.net(), said = {}, once = (k, w, sec = 7) => { if (said[k]) return; said[k] = true; kit.say(w, sec); }, waiting = new Map(), asked = new Map(), FOREIGN = 12; let mark = '';
  /** Whose layer it is, is known by this tab alone: it has to outlive a reload, but a second tab and a projected wall are somebody else. What travels is a seal made of the secret and the layer's own name, so nobody can put it on another one. */
  function seal(id) { if (kit.wall) return ''; if (!mark) { const k = 'sensorium-spray'; try { mark = sessionStorage.getItem(k) || ''; } catch { mark = ''; } if (!/^[0-9a-f]{16}$/.test(mark)) { mark = Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => (x + 256).toString(16).slice(1)).join(''); try { sessionStorage.setItem(k, mark); } catch { /* then until the reload */ } } }
    let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of mark + id) { const n = c.charCodeAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); } a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0'); }
  /** p r n: where in the room it was begun, and how the plane lay (its right, its normal). When the room of a headset takes the place of this one every plane has a new name, and only this says which of them it belongs to */
  const pack = (L) => ({ p: a_.set(L.ox, 0, L.oz).applyMatrix4(L.world).toArray().map(r3), r: a_.setFromMatrixColumn(L.world, 0).normalize().toArray().map(r3), n: a_.setFromMatrixColumn(L.world, 1).normalize().toArray().map(r3), sid: L.sid, pic: L.ref ? { ...L.ref } : null, pat: PATTERNS[L.pat].id, size: L.size, drift: L.drift ? 1 : 0, x: Math.round(L.ox * 1e3) / 1e3, z: Math.round(L.oz * 1e3) / 1e3, turn: L.turn, own: L.own, at: L.at, ...(L.b ? { b: L.b } : {}), s: letter(L) });
  /** Nothing of it is believed: every field has to be what it says, and as large as it may be. */
  function good(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null; const pat = PATTERNS.findIndex((p) => p.id === v.pat), num = (x, m) => typeof x === 'number' && Math.abs(x) <= m, int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b; if (pat < 0 || !int(v.sid, 0, 1e9) || !int(v.size, 0, SIZES.length - 1) || !(v.drift === 0 || v.drift === 1) || !num(v.x, 9) || !num(v.z, 9) || !int(v.turn, 0, 63) || typeof v.own !== 'string' || !/^[0-9a-f]{0,16}$/.test(v.own) || typeof v.s !== 'string' || v.s.length % 6 || !v.s.length || v.s.length > CAP * 6) return null;
    let ref = null; if (v.pic !== null) { ref = lone(v.pic); if (!ref) return null; } for (let i = 0; i < v.s.length; i++) { const c = v.s.charCodeAt(i); if (c > 127 || CBA[c] < 0) return null; } return { sid: v.sid, ref, pat, size: v.size, drift: v.drift, x: v.x, z: v.z, turn: v.turn, own: v.own, at: int(v.at, 0, 1e9) ? v.at : -1, b: typeof v.b === 'string' && /^[a-z]{2,9}$/.test(v.b) ? v.b : '', s: v.s, ...(three_(v.p, 60) && three_(v.r, 1.01) && three_(v.n, 1.01) ? { p: v.p, r: v.r, n: v.n } : {}) };
  }
  const r3 = (x) => Math.round(x * 1e3) / 1e3, three_ = (l, m) => Array.isArray(l) && l.length === 3 && l.every((x) => typeof x === 'number' && Math.abs(x) <= m);
  /** 🧭 The plane it is painted on. The one with its name, if that still lies where it lay; else, after a moment for the old one to come back, the nearest that looks the same way. The windows go by the same rule. */
  function wallOf(w) {
    const v = w.v, open = (q) => q.poly && !(q.gone > 0.5), own = room.surfaces.find((q) => q.id === v.sid && open(q)) || null; if (!v.p) return own; w.since = w.since || T; const long = T - w.since > 4; n_.fromArray(v.n); let best = null, near = long ? 3 : 0.15;
    for (const s of room.surfaces) { if (!open(s) || s.gone > 0.1 || s !== own && (s.wake < 0.6 || s.area < 0.3)) continue; b_.setFromMatrixColumn(s.m, 1); if (b_.dot(n_) < (long ? 0.7 : 0.96)) continue; c_.fromArray(v.p).applyMatrix4(s.inv); const d = Math.hypot(Math.max(0, Math.abs(c_.x) - s.hx), c_.y, Math.max(0, Math.abs(c_.z) - s.hz)) - (s === own ? 0.15 : 0); if (d < near) { near = d; best = s; } } return best || (long ? own : null);
  }
  /** The same paint for another plane: it turns round the place where it was begun, and that place stays where it is in the room. */
  function onto(v, s) {
    a_.fromArray(v.p).applyMatrix4(s.inv); b_.fromArray(v.r).transformDirection(s.inv); const l = Math.hypot(b_.x, b_.z), c = l > 0.2 ? b_.x / l : 1, n = l > 0.2 ? b_.z / l : 0, x = clamp(a_.x, -s.hx, s.hx), z = clamp(a_.z, -s.hz, s.hz); if (Math.abs(n) < 0.004 && c > 0 && Math.abs(x - v.x) + Math.abs(z - v.z) < 0.004) return s.id === v.sid ? v : { ...v, sid: s.id };
    let t = ''; const at = (q) => clamp(Math.round(q / STEP), -HALF, HALF - 1); for (let o = 0; o < v.s.length; o += 6) { const [X, Z, r, k] = read_(v.s, o), dx = X * STEP - v.x, dz = Z * STEP - v.z; t += letters(at(x + dx * c - dz * n), at(z + dx * n + dz * c), r, k); }
    return { ...v, sid: s.id, x: r3(x), z: r3(z), turn: ((Math.round(v.turn - Math.atan2(n, c) / TAU * 64) % 64) + 64) % 64, s: t };
  }
  const read_ = (s, o) => { const a = CBA[s.charCodeAt(o)], b = CBA[s.charCodeAt(o + 1)], c = CBA[s.charCodeAt(o + 2)], d = CBA[s.charCodeAt(o + 3)], e = CBA[s.charCodeAt(o + 4)], f = CBA[s.charCodeAt(o + 5)]; return [(a << 7 | b << 1 | c >> 5) - HALF, ((c & 31) << 8 | d << 2 | e >> 4) - HALF, (e & 15) << 1 | f >> 5, f & 31]; };
  function unpack(L, s, from, at) { const n = s.length / 6, span = Math.min(0.5, (n - from) * 0.02); for (let i = from; i < n; i++) { const o = i * 6, a = CBA[s.charCodeAt(o)], b = CBA[s.charCodeAt(o + 1)], c = CBA[s.charCodeAt(o + 2)], d = CBA[s.charCodeAt(o + 3)], e = CBA[s.charCodeAt(o + 4)], f = CBA[s.charCodeAt(o + 5)], X = a << 7 | b << 1 | c >> 5, Z = (c & 31) << 8 | d << 2 | e >> 4, r = (e & 15) << 1 | f >> 5; add(L, X - HALF, Z - HALF, r, f & 31, at === null ? -1e4 : at + span * (i - from) / Math.max(1, n - from), true); } L.str = s; }
  /** A spray of somebody else has come, or grown, or gone. */
  function news(key, val, by) {
    const id = String(key).slice(6); if (!/^[A-Za-z0-9-]{1,40}$/.test(id)) return; const L = layers.find((q) => q.id === id && !q.bye); if (!val) { if (!(waiting.get(id) || {}).gave) stay(id); if (L) { L.told = null; L.bye = true; stir(L.s); } return; } const line = net(); if (L && L.mine && line && by === line.id) { L.told = val; return; }
    const v = good(val); if (!v) return; if (L && L.mine && L.dirty && !v.s.startsWith(L.str)) return;      // the same tab twice (a tab that was copied): what is new here goes out in a moment, and is not pushed aside by what is older
    const a = { v, by }, had = waiting.get(id); if (had && had.v.s.length > v.s.length && had.mine && had.v.s.startsWith(v.s)) return; if (had) { a.S = had.S; a.mine = had.mine; a.again = had.again; if (had.src) { if (JSON.stringify(had.v.ref) === JSON.stringify(v.ref)) a.src = had.src; else unuse(had.src); } } if (!L) { if (!waiting.has(id) && [...waiting.values(), ...layers].filter((q) => !q.mine).length >= FOREIGN) return; waiting.set(id, a); arrive(id); return; }
    if (v.sid !== L.sid || v.pat !== L.pat || v.size !== L.size || v.turn !== L.turn || Math.abs(v.x - L.ox) + Math.abs(v.z - L.oz) > 0.003 || (v.ref ? nameOf(v.ref) : '') !== (L.ref ? nameOf(L.ref) : '')) { drop(L); waiting.set(id, a); arrive(id); return; }
    L.drift = v.drift; L.b = v.b; L.by = by; L.lone = false; L.told = v; if (v.at >= 0 && v.at !== L.at) { L.at = v.at; order(); } if (v.s === L.str) return; if (v.s.startsWith(L.str)) { unpack(L, v.s, L.n, T); return; } let k = 0; const m = Math.min(v.s.length, L.str.length); while (k < m && v.s[k] === L.str[k]) k++; L.n = 0; L.done = 0; L.grid.fill(0); L.touch.fill(0); L.box[0] = L.box[1] = 9; L.box[2] = L.box[3] = -9; stir(L.s); if (L.wet) { giveBack(L.wet); L.wet = null; } unpack(L, v.s, 0, null); rebuild(L); back();
  }
  /** It is not waited for any longer. */
  function stay(id) { const w = waiting.get(id); waiting.delete(id); if (w && w.src) unuse(w.src); }
  function arrive(id) {
    const w = waiting.get(id); if (!w || !ready) return; const s = wallOf(w); if (!s) return; waiting.delete(id); const v = w.v.p ? onto(w.v, s) : w.v, went = v.sid !== w.v.sid, src = w.src || found(v.ref), L = newLayer(s, src, v.pat, v.size, v.drift, v.x, v.z, v.turn, false); L.id = id; L.by = w.by; L.own = v.own; L.b = v.b; L.ref = v.ref; L.mine = !!v.own && v.own === seal(id); L.told = w.v; if (v.at >= 0) L.at = v.at; order(); if (L.mine) strokes++; unpack(L, v.s, 0, null); if (L.mine && w.S && w.S.length <= L.n) { L.S.set(w.S); L.top = 0; for (let i = 0; i < L.n; i++) if (L.S[i] > L.top) L.top = L.S[i]; } if (L.mine && (w.again || went)) { L.dirty = true; if (w.again) L.told = w.told || null; } if (w.src) unuse(w.src); rebuild(L); back();
  }
  /** The picture somebody else sprays with. Until it is here their walls are covered with goo. */
  function found(ref) {
    if (!ref) return goo; const id = nameOf(ref), had = sheets.get(id); if (had) return had; const a = asked.get(id) || { at: -9, busy: false, n: 0 }; asked.set(id, a); if (a.busy || T < a.at || typeof kit.sprayPic !== 'function') return goo; a.at = T + Math.min(20, 1 + a.n++); let got = null; try { got = kit.sprayPic(ref.tab ? { ...ref, tries: a.n } : ref); } catch (e) { console.warn('[spray]', e && e.message); }
    if (got && typeof got.then === 'function') { a.busy = true; got.then((x) => { a.busy = false; if (x && !dead) { dress(id, sheetOf({ ...asPic(x), ref })); } }, () => { a.busy = false; }); return goo; } return got ? sheetOf({ ...asPic(got), ref }) : goo;
  }
  const asPic = (x) => (typeof x.keep === 'function' && !x.mover ? { mover: x, w: x.w, h: x.h } : { canvas: x.canvas, tex: x.tex, mover: x.mover, w: x.w, h: x.h, name: x.name });
  function dress(id, q) { if (q === goo) return; let n = 0; for (const L of layers) if (L.src === goo && L.ref && nameOf(L.ref) === id) { unuse(L.src); L.src = use(q); L.u.tPic.value = q.plate.texture; L.u.uBig.value = q.side; n++; } if (n) { leave(); print(q); back(); } else if (!q.users && q !== now_.src) tear(q); }
  /** Somebody has gone. What they sprayed stays, and from now on anybody may wipe it. */
  function left(id) { for (const L of layers) if (!L.mine && L.by === id) L.lone = true; }
  /** The line to the room is back. has(key): whether the room still has it. What it has lost of the others goes, what is ours is told again. */
  function welcome(has) { for (const w of waiting.values()) if (w.mine) w.again = true; if (typeof has === 'function') for (const L of layers) if (!L.mine && !L.bye && !has('spray/' + L.id)) { L.told = null; L.bye = true; stir(L.s); } for (const L of layers) if (L.mine) { L.dirty = true; L.local = false; } }
  function talk() {
    if (waiting.size && T > laterAt) { laterAt = T + 0.7; for (const id of [...waiting.keys()]) arrive(id); const n = net(); if (n && n.up) for (const [id, w] of waiting) if (w.mine && !w.gave && w.since && T - w.since > 12 && n.set('spray/' + id, null)) { w.gave = w.again = true; w.told = null; } /* ours, and nowhere here is a plane like it: the room holds only twelve, so its place is given back, and it is told again when it finds one */ } if (T > sentAt) { sentAt = T + 0.1; for (const L of layers) if (L.src === goo && L.ref) { const id = nameOf(L.ref), a = asked.get(id); if (!a || !a.busy && T >= a.at) { const q = found(L.ref); if (q !== goo) { dress(id, q); break; } } } }
    const n = net(); if (!n || !n.up) { beforeId = null; return; } if (beforeId !== n.id) { beforeId = n.id; for (const L of layers) if (L.mine) L.dirty = true; } let k = 0; for (const L of layers) { if (!L.mine || L.bye) continue; if (++k > MINE && !L.told) { if (!L.local) { L.local = true; once('full', 'The room holds six of your sprays. This one is here only'); } } if (L.local || !L.dirty || !L.n || T - L.sentAt < 0.30 + L.str.length / 24000) continue; if (!L.ref && !L.warned) { L.warned = true; once('pic', 'This picture is not shared. The others see goo in its place'); } const v = pack(L); L.sentAt = T; if (n.set('spray/' + L.id, v)) { L.dirty = false; L.told = v; } return; }      // one in a frame
  }
  function tellGone(L) { const n = net(); if (L.told && !L.local && n && n.up) n.set('spray/' + L.id, null); }
  /** Its wall is not there any more. In a room with others walls go for a moment whenever a line breaks or somebody loads the page again, and come back: what was sprayed waits for that, one's own like theirs, and nobody is told that it had gone. */
  function goneWith(L) { const n = net(); if (L.mine && n) { const v = good(pack(L)); if (v) waiting.set(L.id, { v, by: n.id, mine: true, src: use(L.src), S: L.S.slice(0, L.n), told: L.told, again: L.dirty || !L.told }); } else if (!L.mine && L.told) waiting.set(L.id, { v: L.told, by: L.by }); drop(L); }
  /** What moves in the picture has only now arrived at the hub: it is told again, with that. */
  function retell(id) { for (const L of layers) if (L.mine && L.ref && L.ref.id === id) L.dirty = true; }
  /** While the spray is in the hand, what is in the can moves, also when it hangs nowhere: the window before the hand shows it. Put away, only its paint and its frames keep it going. */
  let can = null; function inCan() { const m = on && now_.src ? now_.src.mover : null; if (can && can !== m && can.gone) can.gone('spray-can', true); can = m; if (m && m.place) m.place('spray-can', eye.x + see.x, eye.y + see.y, eye.z + see.z, 0.01); }
  /** The hub would not take it: an older one, or a full one. It hangs here all the same. */
  function no(key, why) { const L = layers.find((q) => 'spray/' + q.id === key); if (!L || !L.mine) return; L.local = true; once(why === 'many' ? 'many' : 'old', why === 'many' ? 'The room holds no more sprays. This one is here only' : 'The hub is older. Your spray stays on this device'); }

  // ═══════════════════════════════════════════════════════════════ 🫦 what somebody can press ═══
  function choose(o = {}) {
    if (o.pic) { const q = sheetOf(o.pic), old = now_.src; if (o.pic.b !== undefined) q.b = o.pic.b; if (q !== old) { now_.src = q; if (old && old.users <= 0) tear(old); if (ready) { leave(); print(q); back(); } } }
    if (o.pattern !== undefined) { const i = typeof o.pattern === 'number' ? o.pattern : PATTERNS.findIndex((p) => p.id === o.pattern); if (PATTERNS[i]) now_.pat = i; } if (Number.isInteger(o.size) && SIZES[o.size]) now_.size = o.size; if (Number.isInteger(o.width) && WIDTHS[o.width]) now_.width = o.width; if (o.drift !== undefined) { now_.drift = o.drift ? 1 : 0; for (const L of layers) if (L.mine && !L.bye) { L.drift = now_.drift; L.dirty = true; } }
    for (const g of guns) if (g.was) g.L = null; kit.store.set('spray', { p: PATTERNS[now_.pat].id, s: now_.size, w: now_.width, d: now_.drift }); if (words) words.rev++; kit.changed(); return api.chosen;
  }
  { const k = kit.store.get('spray'); if (k && typeof k === 'object') { const i = PATTERNS.findIndex((p) => p.id === k.p); if (i >= 0) now_.pat = i; if (SIZES[k.s]) now_.size = k.s; if (WIDTHS[k.w]) now_.width = k.w; if (k.d === 0) now_.drift = 0; } }
  function open(v = !on) { v = !!v; if (v === on) return on; on = v; sure = 0; letGo(); kit.changed(); return on; }
  function letGo() { for (const g of guns) { g.id = null; g.on = g.was = false; g.press = g.flow = 0; g.L = null; g.pn = 0; g.tired = g.hand; quietly(g); } hover.on = false; }
  /** The last stroke, on however many walls it lies. -> whether there was one */
  function undo() {
    let last = 0; for (const L of layers) if (L.mine && !L.bye) last = Math.max(last, L.top); if (!last) return false;
    for (const L of [...layers]) { if (!L.mine || L.bye || L.top !== last) continue; let n = 0, tail = true; L.top = 0; for (let i = 0; i < L.n; i++) { const k = L.S[i]; if (k === last) continue; if (k > L.top) L.top = k; if (n !== i) { tail = false; L.P[n * 2] = L.P[i * 2]; L.P[n * 2 + 1] = L.P[i * 2 + 1]; L.K[n * 2] = L.K[i * 2]; L.K[n * 2 + 1] = L.K[i * 2 + 1]; L.S[n] = k; } n++; }      // two hands spray at the same time: the puffs of one stroke need not lie together
      if (!n) { tellGone(L); L.told = null; L.bye = true; stir(L.s); continue; } L.n = n; L.str = tail ? L.str.slice(0, Math.min(L.str.length, n * 6)) : ''; L.dirty = true; if (L.wet) { giveBack(L.wet); L.wet = null; } L.done = n; rebuild(L); regrid(L); L.lifeEnd = T + RUN; }
    back(); if (words) words.rev++; kit.changed(); return true;
  }
  let sure = 0;
  /** Yours, and what somebody left behind who is not here any more. Twice, unless `now`. */
  function wipe(now = false) { const l = layers.filter((L) => !L.bye && (L.mine || gone_(L))); if (!l.length && ![...waiting.values()].some((w) => w.mine)) return false; if (now !== true && !(T < sure)) { sure = T + 4; kit.say('Press Wipe again to clean the walls', 4); kit.changed(); return false; } sure = 0; for (const L of l) { tellGone(L); L.told = null; L.bye = true; stir(L.s); } for (const g of guns) g.L = null; for (const [id, w] of [...waiting]) if (w.mine) { stay(id); const n = net(); if (n && n.up) n.set('spray/' + id, null); } if (words) words.rev++; kit.changed(); return true; }
  const gone_ = (L) => { const n = net(); if (!n) return true; return typeof n.here === 'function' ? !n.here(L.by) : !!L.lone; };
  function pointer(kind, e, x, y) {
    if (!on || !ready || dead || !now_.src || play && play.presenting) return false; const id = e && e.pointerId !== undefined ? e.pointerId : 0, g = guns.find((q) => q.id === id && !q.hand);
    if (kind === 'move' && !g) { if (!e || e.pointerType !== 'touch') { hover.x = x; hover.y = y; hover.on = true; hover.at = T; } return false; } if (kind === 'leave') { hover.on = false; return false; }
    if (kind === 'down') { if (g) return true; const f = guns.find((q) => !q.hand && q.id === null && !q.was); if (!f) return false; f.id = id; f.x = x; f.y = y; f.pn = 0; f.was = f.on = false; hover.x = x; hover.y = y; hover.on = !e || e.pointerType !== 'touch'; onScreen(f); if (!room.hit(f.o, f.d, f.reach)) { f.id = null; return false; } return true; }
    if (!g) return false; if (kind === 'move') { if (g.pn < 24) { g.path[g.pn * 2] = x; g.path[g.pn * 2 + 1] = y; g.pn++; } g.x = x; g.y = y; hover.x = x; hover.y = y; return true; } g.id = null; return true;
  }
  /** Everybody's Stop: no hand sprays any more, nothing flies, nothing hisses. What lies on the walls stays, and stands still for a moment. */
  function hush() { letGo(); rainEnd = -1; rain.visible = false; crestN = 0; for (const g of ghosts) g.m.visible = false; }
  function free() { if (dead) return; hush(); dead = true; on = false; for (const L of [...layers]) drop(L); for (const q of [...sheets.values()]) { if (q === goo) goo = null; now_.src = null; tear(q); } for (const p of spare) p.dispose(); spare.length = 0; plates = 0; if (lens) lens.dispose(); for (const G of ghosts) { for (const q of G.mats) q.dispose(); G.m.geometry.dispose(); } for (const x of [page_, puffs, drops, copier, sheeter, puffer, dropMat]) x.dispose(); group.clear(); group.removeFromParent(); waiting.clear(); }

  /** Everything that would hold up the first stroke is done now: all programs, a plate for a mask and one for the wet, one drop of each kind. */
  async function warm() {
    const nap = (ms = 16) => new Promise((r) => setTimeout(r, ms)); leave(); lens = new THREE.WebGLRenderTarget(128, 128, { format: THREE.RGFormat, type: SOFT, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
    const lensMat = raw(FLAT_V, `${HEAD} in vec2 q; out vec4 o; void main(){ float a=atan(q.y,q.x),r=length(q)*(1.08+.07*sin(a*3.+1.)+.05*sin(a*5.+4.)+.03*sin(a*8.)); float f=max(0.,1.-r*r); o=vec4(min(1.,f*1.5),0.,0.,1.); }`, plain, {}); draw(page_, lensMat, lens, true); lensMat.dispose(); gooSheet(); print(goo); const p1 = plate(), p2 = plate(); draw(page_, copier, p1, true); copier.uniforms.tFrom.value = p1.texture; draw(page_, copier, p2, true); puffs.instanceCount = 1; draw(puffs, puffer, p2, false); renderer.setRenderTarget(p2); renderer.clear(true, false, false); giveBack(p1); giveBack(p2); back(); await nap();
    ghosts.push(ghost(0)); ghosts.push(ghost(1)); const G = ghosts[0], M = PATTERNS.map((_, i) => { const m = new THREE.Mesh(G.m.geometry, G.mats[i]); m.frustumCulled = false; m.matrixAutoUpdate = false; const u = G.mats[i].uniforms; u.tPic.value = goo.plate.texture; return m; }), stage = new THREE.Group(); for (const m of M) stage.add(m); const r = new THREE.Mesh(drops, dropMat); r.frustumCulled = false; dropMat.uniforms.tPic.value = goo.plate.texture; stage.add(r); group.add(stage); G.m.geometry.setDrawRange(0, 3);
    try { if (renderer.compileAsync) await Promise.race([renderer.compileAsync(stage, kit.camera, kit.scene), nap(8000)]); } catch (e) { console.warn('[spray]', e.message); }
    // compiled is not drawn: some drivers finish a program only at its first triangle. So each of them draws one, off to the side, and never two in a frame
    leave(); const tiny = new THREE.WebGLRenderTarget(4, 4, { samples: 0 }); back(); for (const m of [...M, r]) { stage.remove(m); leave(); const s = new THREE.Scene(); s.add(m); renderer.setRenderTarget(tiny); renderer.render(s, kit.camera); s.remove(m); back(); await nap(); } tiny.dispose(); group.remove(stage); G.m.geometry.setDrawRange(0, 0); ready = true; if (now_.src) { leave(); print(now_.src); back(); } for (const id of [...waiting.keys()]) arrive(id); kit.changed();
  }

  // ---- 🥁 how a picture answers the music ---- js/beat.js asks who is there and writes `uBeat`; here is only whose answer it is
  const answering = []; function painted() { answering.length = 0; for (const L of layers) if (L.a > 0.01) answering.push(L); if (now_.src) for (const G of ghosts) if (G.m.visible) { G.b = now_.src.b || ''; G.src = now_.src; G.u = G.m.material.uniforms; answering.push(G); } return answering; }
  /** Another answer for the picture `o`: all that is painted with it here, and the can. The others are told with the layer. chosen: it was pressed on this device, then what somebody has left behind who is gone takes it from here too.
   *  -> whether somebody else has painted with it, who has to be asked */
  function answer(o, b, chosen = false) {
    const is = (ref) => !!ref && (!!o.hash && ref.id === o.hash || !!o.clip && ref.id === o.clip); let far = false; for (const q of sheets.values()) if (is(q.ref) || o.id !== undefined && q.id === String(o.id)) q.b = b;
    for (const L of layers) { if (L.bye || L.b === b || !(is(L.ref) || o.id !== undefined && L.src.id === String(o.id))) continue; if (L.mine) { L.b = b; L.dirty = true; } else if (chosen && L.lone && L.told) { const n = net(), v = { ...L.told, b }; if (n && n.up && n.set('spray/' + L.id, v)) { L.told = v; L.b = b; } } else far = true; } return far;
  }
  const mine_ = [false, false];
  let words = null; const cycle = (l, i) => (i + 1) % l.length;
  /** The page of the menu. `spraypic` is the page's own business: it knows the pictures (kit.sprayNext, if it is there). */
  function menu() {
    if (words) return words; const bead = (id, word, hue, svg, press, lit = () => false, off = () => false) => ({ t: 'bead', id, word, hue, svg, lit, off, press });
    const rows = PATTERNS.map((p, i) => bead('spray-' + p.id, p.word, p.hue, p.svg, () => choose({ pattern: i }), () => now_.pat === i)); rows.push({ t: 'gap' });
    rows.push(bead('spray-undo', 'Undo', '#B04BFF', 'M8.500 5L4 9.500 8.500 14M4 9.500h10a5.500 5.500 0 0 1 0 11H9', () => { undo(); }, () => false, () => !layers.some((L) => L.mine && !L.bye && L.n)), bead('spray-wipe', 'Wipe', '#E0004F', 'M4 16.500L13 7.500l5 5-6 6H7zM9 11.500l5 5M12 18.500h8', () => { wipe(); }, () => T < sure, () => !layers.some((L) => !L.bye)), bead('spray-close', 'Put it away', '#FF7A52', 'M6 6l12 12M18 6L6 18', () => open(false)));
    rows.push(bead('spray-pic', 'Next picture', '#FF7A52', 'M3.500 5.500h17v13h-17zM3.500 15.500l5-5 4 4 3-2.800 5 4.300M15.800 8a1.300 1.300 0 1 0 .1 0', () => { if (typeof kit.sprayNext === 'function') kit.sprayNext(); }, () => false, () => typeof kit.sprayNext !== 'function'));
    rows.push(bead('spray-size', 'Tile size', '#12D4FF', 'M9 4H4v5M15 20h5v-5M4 4l6 6M20 20l-6-6', () => { choose({ size: cycle(SIZES, now_.size) }); kit.say('Tiles: ' + SIZES[now_.size][0].toLowerCase(), 2.5); })); rows.push(bead('spray-width', 'Spray width', '#7A3BFF', 'M4 12L20 5M4 12l16 7M4 12h16', () => { choose({ width: cycle(WIDTHS, now_.width) }); kit.say('Spray: ' + WIDTHS[now_.width][0].toLowerCase(), 2.5); }));
    rows.push(bead('spray-drift', 'Slow flow', '#B04BFF', 'M3 8c3-3 6 3 9 0s6-3 9 0M3 14c3-3 6 3 9 0s6-3 9 0', () => choose({ drift: !now_.drift }), () => !!now_.drift)); return words = { id: 'spray', word: 'Fractal spray', hue: '#FF3CC0', rows, rev: 1 };
  }

  const api = {
    group, step, warm, open, choose, pointer, undo, wipe, hush, free, menu, news, no, left, welcome, retell, painted, answer, patterns: PATTERNS, sizes: SIZES.map((s) => s[0]), widths: WIDTHS.map((s) => s[0]), /** what lies on the walls, for the room */ pack: () => layers.filter((L) => L.mine && !L.bye).map((L) => ['spray/' + L.id, pack(L)]), end: hush,
    /** whose stroke goes on: nobody else gets that hand before it ends */ get mine() { mine_[0] = guns[0].on; mine_[1] = guns[1].on; return mine_; },
    get active() { return on; }, get ready() { return ready; }, get spraying() { return guns.some((g) => g.on); }, get count() { return layers.length; }, get cost() { return cost; }, get chosen() { return { src: now_.src, pattern: PATTERNS[now_.pat].id, size: now_.size, width: now_.width, drift: now_.drift }; },
    bench: { layers, sheets, guns, ghosts, spare, now: now_, good, letters, unpack, rain, drops, SIZES, get plates() { return plates; }, get sheetsMade() { return sheetsMade; }, get goo() { return goo; },
      /** covers a surface at once, for pictures: every so many metres one puff */ cover(s, x0 = -s.hx, z0 = -s.hz, x1 = s.hx, z1 = s.hz, gap = 0.09, r = 0.21) { const g = guns[2]; g.stroke = ++strokes; const L = layerFor(s, (x0 + x1) / 2, (z0 + z1) / 2, g); for (let x = x0; x <= x1; x += gap) for (let z = z0; z <= z1; z += gap) add(L, Math.round(x / STEP), Math.round(z / STEP), rad5(r), Math.floor(rnd() * 24), -1e4); rebuild(L); back(); return L; } }
  };
  return api;
}
