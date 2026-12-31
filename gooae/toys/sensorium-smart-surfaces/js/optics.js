/** 🌀♾️ optics.js: the site's four kaleidoscope toys as living pictures, for a tube in the hand and for panes in the room.
 *
 *  Swirl Kaleidoscope, Polyrhythm Vortex, Fractal Vortex and Deep Kaleidoscope are pages of their own and stay as they are. Here are the same thirteen motifs, palettes, mirrors, rhythms and
 *  numbers, line by line, so that whoever knows a toy knows it again. What differs is who draws. The pages paint some thirty motifs a frame on a 2D canvas and copy it twenty-four times through clips.
 *  A headset has no time for that, so nothing is painted here:
 *    cell    every stroke of every motif is a thin quad that a vertex shader bends from the same formulas. One draw call. Each stroke lies at a depth of its own: where a line crosses itself the
 *            second piece fails the depth test, and that is just what a canvas does with one stroke(): one skin of colour, however often it folds over itself
 *    fold    one fragment shader looks through the mirrors into that cell and at the last picture, a little larger and turned: the trails
 *    copy    into the one texture that everybody shows, with its smaller sizes for a pane far away
 *
 *  👁️ Before the eye that is not good enough: spread over eighty degrees a picture of 512 is two or three of the headset's pixels to each of its own. There nothing is spread. `eye` holds a bowl of real triangles
 *  and its shaders ARE the mirrors: for every pixel of the eye it is reckoned where it looks to in the cell. So edges and seams are as sharp as the headset can show, at any size, and they turn with every picture
 *  of the headset and not only when something is painted. Fractal's coiled waves are drawn there as lines, not as a picture of lines. Only two things are still pictures: the cell itself, which is painted as fine as
 *  the eye can see it, and the trails, which are soft anyway. The cell in one frame, the trails in the next: never both.
 *
 *  The pages count in frames, sixty a second. So does this: time runs in ticks of 1/60 s. A headset paints only every second or third of them, and then the fold shader walks through all the ticks since
 *  the last picture, one behind the other. That is why the trails look the same at 24 pictures a second as at 60.
 *
 *  For whoever shows a picture:
 *    tex         ONE texture object for the whole life of a View, square, v up. It holds finished colour, just as a screen shows it (NoColorSpace, no tone mapping): put it out as it is
 *    turn(d)     radians, + is counter-clockwise as one looks at the picture. `rot` is all of it together. It answers one to one; nothing coasts, unless somebody sets `spin` (a flick, radians a second).
 *                What a hand turns, it turns whole, as mirrors in a tube. Only what the picture does by itself runs through the page's gears (in Swirl and Deep the inner rings go at a half and a quarter of the speed)
 *    want(p, hz) said by every place that shows it, in every frame, or once: the largest wish of the last frame in which anybody spoke counts. 0: nobody looks, it stands still and costs nothing
 *                want(p, hz, true): it is before somebody's eye and fills the view. In a headset it is then shown by `eye` (see above), and `bare` says that nobody sees `tex` meanwhile: then that is not painted at all
 *    keep        true: others see it too. Then its time goes on while nobody here looks, without a picture and without a sound, so that all have the same glass
 *    follow(pos) the house's beat in beats, every frame: Polyrhythm and Fractal then dance to it. Without it they keep their own 120
 *    on('turn')   { kind: 'glass', dir, v } every fifteen degrees, { kind: 'round', hz } at a whole turn, as Swirl and Deep sing it
 *    on('drop')   { u, v, s, hz, gap, long, bell }      what the toy plays at a tap
 *    on('beat')   { n: 3|4|5|7, j, down, V, hit, hz }     Polyrhythm and Fractal; V: 0..1, how far the vortex has wound up
 *    on('change') { what: 'motif'|'mirrors'|'ring'|'peak', hz }
 */
const TAU = Math.PI * 2, PI = Math.PI, TICK = 1 / 60, MOST = 48, RIPS = 4, SLOTS = 60, SEG = 64, BLOCKS = 800, TALL = 0.576, PAGE = 577, EASE = { lag: 0.45, slew: 1.0, on: 1 };      // PAGE: the radius of the pages' picture in a window of 800 x 800, in pixels: some of their lines are that many pixels thick, whatever the size
const RING = 0, SPINOR = 1, KNOT = 2, HARMO = 3, SEEDS = 4, FLAKE = 5, TREE = 6, LINKS = 7, MOIRE = 8, WAVES = 9, FLY = 10, GROOVE = 11, FWAVE = 12, RIPPLE = 13;
const FLAT = [RING, SPINOR, KNOT, HARMO, SEEDS, FLAKE, TREE, LINKS, MOIRE, WAVES, FLY, GROOVE], DEEP = [RING, SPINOR, KNOT, HARMO, SEEDS, FLAKE, TREE, LINKS, WAVES, FLY];
const LAYERS = [7, 5, 4, 3], RIDE = { poly: { 7: [8, 9, 10], 5: [4, 6, 7], 4: [2, 3, 5], 3: [0, 1, 11] }, fractal: { 7: [8, 9, 10, 12], 5: [4, 6, 7, 12], 4: [2, 3, 5, 12], 3: [0, 1, 11, 12] } }, LCOL = [3, 1, 0, 2], CYC = 2, PER = 24;
const HUSH = [[54, 201, 180], [244, 195, 79], [255, 91, 58], [255, 158, 196], [239, 231, 218]], NEON = [[61, 255, 240], [255, 225, 74], [255, 90, 46], [255, 79, 216], [190, 255, 120]];
const PENTA = [146.83, 164.81, 185, 220, 246.94, 293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77, 1174.66];
const TUNE = [[0, 2, 4], [5, 7, 6], [3, 8, 5, 9], [4, 6, 8, 6], [2, 5, 8, 11], [9, 7, 5], [6, 9, 12], [3, 7, 10, 7], [5, 6, 5, 6], [8, 5, 8, 5], [2, 9, 4, 11], [1, 5, 3, 7]], TOMS = [146.8, 123.5, 110, 98, 82.4, 73.4];
// edge: how much of the page's circle one sees, from the middle to the rim of the round picture. A square window of the page shows 0.69; a little more lets the outermost ring of mirrors in. t: where a new one begins, out of the hush
const KIND = {
  swirl: { word: 'Swirl', does: 'Rings, knots and snowflakes tumble between mirrors', hue: 0.48, css: '#12D4FF', edge: 0.72, seed: 9, t: 30, fams: FLAT, svg: 'M12 12c0-2.500 3.500-2.500 3.500.5 0 4-7 4-7-1 0-6 10.500-6 10.500 1.500 0 8-14 8-14-1C5 6 8 3.500 12 3.500M12 3.500l1.800-1.500M12 3.500l1.800 1.500' },
  poly: { word: 'Polyrhythm', does: 'Four rings of mirrors that snap in 3, 4, 5 and 7', hue: 0.88, css: '#FF12A8', edge: 0.78, seed: 9, t: 6, fams: FLAT, svg: 'M12 10.200a1.800 1.800 0 1 0 .1 0M12 6.500a5.500 5.500 0 1 0 .1 0M12 2.800a9.200 9.200 0 1 0 .1 0M12 2.800v3.700M20 16.600l-3.200-1.900M4 16.600l3.200-1.900' },
  fractal: { word: 'Fractal', does: 'Waves made of waves, coiled into a whirlpool', hue: 0.13, css: '#FF7A52', edge: 0.78, seed: 9, t: 6, fams: [...FLAT, FWAVE], svg: 'M3 13c1.500-4 3-4 4 0s2.300 4 3.300 0 2-8 3.700-4 1.500 9 3.500 4 2-5 3.500-1M12 21c-5 0-9-3.500-9-8M12 3c5 0 9 3.500 9 8' },
  deep: { word: 'Deep', does: 'Hold it, and dive through rings of mirrors without end', hue: 0.70, css: '#8A2BFF', edge: 0.5, seed: 11, t: 30, fams: DEEP, svg: 'M12 2.500l8.200 4.800v9.400L12 21.500l-8.200-4.800V7.300zM12 6.800l4.500 2.600v5.200L12 17.200l-4.500-2.600V9.400zM12 10.300l1.500.9v1.700l-1.500.9-1.500-.9v-1.700zM12 2.500v4.300M20.200 16.700l-3.700-2.100M3.800 16.700l3.700-2.100' },
};
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mod = (a, m) => ((a % m) + m) % m, sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;
const n1 = (a, t) => Math.sin(t * 1.3 + a * 1.7) * 0.5 + Math.sin(t * 0.71 + a * 3.1) * 0.3 + Math.sin(t * 0.37 + a * 5.3) * 0.2, back = (f) => { const x = f - 1; return 1 + 2.9 * x * x * x + 1.9 * x * x; };
/** Before the eye, from the least that still looks good to what a strong headset can do. cell: how wide the glass is painted, for the folded kinds and for Deep, back: the trails, far: Deep's tunnel and how many steps go into it, hz: how often each of them is painted. The mirrors themselves are never on this list: they are always as sharp as the eye's own pixels, and turn with every picture. */
const NEAR = [{ cell: [640, 512], back: 320, far: [160, 24], hz: 24 }, { cell: [832, 640], back: 448, far: [192, 28], hz: 36 }, { cell: [1024, 768], back: 512, far: [256, 32], hz: 36 }, { cell: [1280, 1024], back: 768, far: [320, 40], hz: 36 }];
const EACH = 18, pace = (v, most) => 128 + Math.round(Math.sign(v) * Math.sqrt(Math.min(1, Math.abs(v) / most)) * 127), paced = (b, most) => { const u = clamp((b - 128) / 127, -1, 1); return Math.sign(u) * u * u * most; };      // a speed in one letter, the slow ones finest: most of them are slow, and an error grows with every second
const next = (s) => s * 16807 % 2147483647, num = (x, a, b, or) => (typeof x === 'number' && x >= a && x <= b ? x : or);

// ═══════════════════════════════════════════════════════════════ 🕸️ the shaders ═══
const VS_FULL = 'in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const COLOURS = `const vec3 HU[5]=vec3[5](vec3(54,201,180),vec3(244,195,79),vec3(255,91,58),vec3(255,158,196),vec3(239,231,218)); const vec3 NE[5]=vec3[5](vec3(61,255,240),vec3(255,225,74),vec3(255,90,46),vec3(255,79,216),vec3(190,255,120));
vec3 col(int c){ c=c%5; return mix(HU[c],NE[c],uI)/255.; }`;
const VS_CELL = `precision highp float; precision highp int; precision highp sampler2D;
in vec3 position; in vec4 aB; uniform vec4 uO[${SLOTS * 3}]; uniform sampler2D tC; uniform float uT,uI,uPx,uTall,uDeep; uniform ivec4 uAt; uniform int uSkip; flat out vec4 vC; out vec3 vL;
#define TAU 6.28318530718
${COLOURS}
vec4 pick(int i){ return texelFetch(tC,ivec2(i&255,i>>8),0); }
vec2 dir(float a){ return vec2(cos(a),sin(a)); }
vec2 turn(vec2 p,float a){ float c=cos(a),s=sin(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }
float fw(float x,int k,float ph){ float y=0.,g=1.,f=1.; for(int j=0;j<=k;j++){ y+=g*sin(f*x*3.2+uT*(1.+float(j)*.7)+ph*float(j)); g*=.55; f*=2.1; } return y*.38; }
void main(){
  int ob=int(aB.x+.5),b=ob*3,i=int(aB.y+.5)*${SEG}+int(position.x+.5); vec4 O=uO[b],Q=uO[b+1],R=uO[b+2]; int fam=int(Q.x+.5),ci=int(Q.z+.5),c=ci; float a=Q.y,w=.05,lay=0.,dot_=0.,wide=1.; vec2 A=vec2(0.),B=vec2(0.);
  gl_Position=vec4(2.,2.,2.,1.); vC=vec4(0.); vL=vec3(0.); if(float(i)>=R.w) return; float x=float(i);
  if(fam==${RING}){ float p=uT*Q.w; if(i<53){ A=dir(x/53.*TAU); B=dir((x+1.)/53.*TAU); w=.03; a*=.35; } else if(i<63){ float k=x-53.; A=dir(p-(k+1.)*.12); B=dir(p-k*.12); w=.09; a*=1.-k/10.; c=ci+1; lay=1.+k; } else { A=B=dir(p); w=.28; c=ci+1; lay=11.; dot_=1.; } }
  else if(fam==${SPINOR}){ float p=uT*Q.w; if(i<3){ float r=1.-x*.28; B=dir(p/exp2(x))*r; c=cos(p/exp2(x+1.))>=0.?ci:2; w=mix(.07,.08,uDeep); lay=x*2.; } else if(i<63){ int j=(i-3)/20; float k=float((i-3)%20),r=1.-float(j)*.28; A=dir(k/20.*TAU)*r; B=dir((k+1.)/20.*TAU)*r; c=4; a*=.2; w=.02; lay=float(j)*2.+1.; } else return; }
  else if(fam==${KNOT}){ float d=uT*.3,h=x/192.*TAU,g=(x+1.)/192.*TAU; A=vec2(sin(R.x*h+d),sin(R.y*h)); B=vec2(sin(R.x*g+d),sin(R.y*g)); }
  else if(fam==${HARMO}||fam==${FLY}){ bool f=fam==${FLY}; i*=uSkip; int at=(f?uAt.y:uAt.x)+i; vec4 v=pick(at); if(uSkip>1) v.zw=pick(at+uSkip-1).zw; v*=f?1.1:1.8; A=v.xy; B=v.zw; w=f?mix(.022,.025,uDeep):.025; a*=f?mix(.75,.8,uDeep):mix(.7,.75,uDeep); }
  else if(fam==${SEEDS}){ if(i>88) return; x+=1.; float r=sqrt(x/90.); A=B=dir(x*2.39996)*r; w=mix(.09,.10,uDeep); a*=.4+.6*r; c=ci+((i+1)%13==0?1:0); dot_=1.; }
  else if(fam==${FLAKE}){ if(i<192){ vec4 v=pick(uAt.z+i); A=v.xy; B=v.zw; w=mix(.035,.04,uDeep); lay=1.; } else if(i<204){ i-=192; x=float(i); float h=x/12.*TAU-TAU/4.,g=h+TAU/12.; A=dir(h)*(i%2==0?1.:.577); B=dir(g)*(i%2==0?.577:1.); a*=mix(.08,.1,uDeep); wide=0.; } else return; }
  else if(fam==${TREE}){ vec4 v=pick(uAt.w+i); float d=floor((v.x+5.)/10.); v.x-=d*10.; A=v.xy; B=v.zw; a*=1.-d*.08; w=mix(.06,.065,uDeep)-d*.007; c=ci+(d>3.?1:0); }
  else if(fam==${LINKS}){ int k=i/42; if(k>5) return; float g=float(k)/12.*TAU+uT*.2,h=float(i%42)/42.*TAU,e=h+TAU/42.; vec2 m=dir(g)*.35; A=m+turn(vec2(cos(h)*.62,sin(h)*.24),g+TAU/4.); B=m+turn(vec2(cos(e)*.62,sin(e)*.24),g+TAU/4.); w=mix(.035,.04,uDeep); a*=.85; c=ci+k; lay=float(k); }
  else if(fam==${MOIRE}){ if(i>49) return; int g=i/25; float u=float(i%25-12)*.085,h=1.-u*u; if(h<=0.) return; h=sqrt(h); float r=g==0?0.:.12+.08*sin(uT*.5); A=turn(vec2(u,-h),r); B=turn(vec2(u,h),r); w=.04; a*=.6; c=ci+g; lay=float(g); }
  else if(fam==${WAVES}){ if(i>89) return; int j=i/30; float u=float(i%30)/30.,v=u+1./30.,y=float(j-1)*.42; A=vec2(-1.+2.*u,y+sin(u*TAU*1.5-uT*1.5)*.15); B=vec2(-1.+2.*v,y+sin(v*TAU*1.5-uT*1.5)*.15); w=mix(.09,.1,uDeep); c=ci+j; lay=float(j); }
  else if(fam==${GROOVE}){ if(i<252){ float h=x/36.*TAU,g=h+TAU/36.; A=dir(h+uT*Q.w)*(1.-x/252.*.7); B=dir(g+uT*Q.w)*(1.-(x+1.)/252.*.7); w=.03; a*=.75; } else if(i==252){ w=.52; c=2; a*=.8; lay=1.; dot_=1.; } else return; }
  else if(fam==${FWAVE}){ int k=i/64; float u=float(i%64)/32.-1.,v=u+1./32.; A=vec2(u,fw(u,k,R.z)); B=vec2(v,fw(v,k,R.z)); w=.075-float(k)*.015; a*=1.-float(k)*.12; c=ci+k; lay=float(k); }
  else { A=dir(x/64.*TAU); B=dir((x+1.)/64.*TAU); w=R.x; }
  // a line thinner than a pixel is a pixel wide and paler: else it would sparkle
  float s=O.w*uPx,px=w*s,h=max(px,1.15)*.5; if(dot_<.5&&wide>.5) a*=min(1.,px/1.15); vec2 P=turn(A,O.z)*O.w+O.xy,Z=turn(B,O.z)*O.w+O.xy,d=Z-P; float l=length(d); d=l>1e-6?d/l:vec2(1.,0.); vec2 n=vec2(-d.y,d.x); float e=position.y*2.-1.;
  vec2 g; if(wide<.5) g=position.z<0.?O.xy:(position.y<.5?P:Z); else { if(dot_>.5) h=px*.5+.6; g=(position.y<.5?P:Z)+(n*position.z*h+d*e*(dot_>.5?h:min(h,1.)))/uPx; vL=vec3(e*h,position.z*h,dot_>.5?px*.5:0.); }
  vC=vec4(col(c),clamp(a,0.,1.)); gl_Position=vec4(g.x*2.-1.,g.y/uTall*2.-1.,1.-2.*(float(ob)*13.+lay+1.)/${SLOTS * 13 + 2}.,1.); }`;
// one's own picture, GIF or film as the glass in the cell. It drifts and turns slowly behind the mirrors; where it ends it goes on mirrored, so there is never an edge
/** Whatever somebody's GIF does, before the eye nothing may flash. The picture on a stamp, left how light it is now, right how light it may be: that follows by six tenths of a full step in a second at the most. FS_OWN shows the sharp picture in the light of the right one. Both are of the same frame, so nothing slips through between them. A spot on the stamp is a quarter of the picture wide, some fifteen degrees: what only moves keeps its colours. */
const FS_TAME = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D tPic,tWas; uniform float uK,uMax; void main(){ vec2 u=vec2(fract(vUv.x*2.),vUv.y); vec3 n=vec3(0.); for(int y=0;y<6;y++) for(int x=0;x<6;x++) n+=textureLod(tPic,clamp(u+(vec2(x,y)-2.5)/18.,.01,.99),0.).rgb; n/=36.; if(vUv.x>.5){ vec3 w=texelFetch(tWas,ivec2(gl_FragCoord.xy),0).rgb; n=w+clamp((n-w)*uK,-uMax,uMax); } o=vec4(n,1.); }`;
const FS_OWN = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D tPic,tTame; uniform vec4 uM,uBy; uniform float uTall; void main(){ vec2 p=vec2(vUv.x,vUv.y*uTall)-uM.xy; p=vec2(uBy.x*p.x-uBy.y*p.y,uBy.y*p.x+uBy.x*p.y)*uM.zw+.5; p=abs(mod(p-1.,2.)-1.); if(uBy.w<=0.) p.y=1.-p.y; vec3 c=texture(tPic,p).rgb; vec2 h=vec2(clamp(p.x*.5,.5/64.,.5-.5/64.),p.y); vec3 n=textureLod(tTame,h,0.).rgb,s=textureLod(tTame,h+vec2(.5,0.),0.).rgb; c=mix(1.-(1.-c)*(1.-s)/max(1.-n,.004),c*s/max(n,.004),step(s,n)); o=vec4(clamp(c,0.,1.)*uBy.z,1.); }`;
const FS_CELL = 'precision highp float; flat in vec4 vC; in vec3 vL; uniform float uOver; out vec4 o; void main(){ float a=vC.a; if(vL.z>0.){ a*=clamp(vL.z+.5-length(vL.xy),0.,1.); if(a<=0.) discard; } o=vec4(vC.rgb*a,a*uOver); }';

const MIRRORS = `precision highp float; precision highp int; precision highp sampler2D;
out vec4 o; uniform sampler2D tPrev,tCell; uniform float uE,uPx,uTall,uFb,uScr,uN0,uN1,uFade,uZoom,uTurn,uLod; uniform vec3 uBg; uniform vec4 uRad,uAng,uAng0,uPop; uniform int uSub;
#define PI 3.14159265359
vec2 rot(vec2 p,float a){ float c=cos(a),s=sin(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }
vec4 cell(vec2 q){ return q.x>.999?vec4(0.):textureLod(tCell,vec2(q.x,q.y/uTall),uLod); }
vec4 look(float r,float g,float n,float k,int b){ float wa=PI/n,a=mod(g-mix(uAng[b],uAng0[b],k),2.*wa); a=a>wa?2.*wa-a:a; return cell(r/uPop[b]*vec2(cos(a),sin(a))); }
vec4 fold(vec2 p,float n,float k){ float r=length(p),g=atan(p.y,p.x); int b=r<uRad.x?0:r<uRad.y?1:r<uRad.z?2:3; vec4 c=look(r,g,n,k,b); if(b<3){ float e=(uRad[b]-r)*uPx; if(e<1.) c=mix(look(r,g,n,k,b+1),c,.5+.5*e); } return c; }      // the seam between two rings of mirrors is a pixel soft
vec3 prev(vec2 p){ return textureLod(tPrev,vec2(p.x,-p.y)/uE*.5+.5,0.).rgb; }
`;
const FS_FOLD = `${MIRRORS}in vec2 vUv;
#ifdef VORTEX
uniform float uTwist; uniform vec4 uOrb; uniform vec3 uNest,uFlash[4],uAll;
#define RR .98
vec2 warp(vec2 p){      // six rings, each turning a little less than the one inside it, and three small whirlpools that lie on top of them. Their edges are two hundredths soft: a sharp one grows teeth when it is copied again and again
  float x=6.*pow(length(p)/RR,.8),i=min(5.,floor(x)+smoothstep(.96,1.,fract(x))),f=1.-i/6.; vec2 q=rot(p,-(uTwist*f*f*3.+uTurn))/uZoom;
  if(uOrb.z>0.) for(int k=0;k<3;k++){ float a=uOrb.y+float(k)*2.0943951; vec2 c=uOrb.x*vec2(cos(a),sin(a)),d=p-c; float l=length(d)/uOrb.z; if(l<1.) q=mix(c+rot(d,k==1?-uOrb.w:uOrb.w)/1.01,q,smoothstep(.98,1.,l)); } return q; }
vec3 flash(float r){ int b=r<uRad.x?0:r<uRad.y?1:r<uRad.z?2:3; float a=b==0?0.:uRad[b-1],z=b==3?.99:uRad[b]; return uFlash[b]*max(0.,1.-abs(2.*(r-a)/(z-a)-1.))+uAll; }
#else
vec2 warp(vec2 p){ return rot(p,-uTurn)/uZoom; }
#endif
void main(){ vec2 p=vec2(vUv.x*2.-1.,1.-vUv.y*2.)*uE; vec3 acc=vec3(0.),T=vec3(1.);
#ifdef VORTEX
  vec4 n1=vec4(0.),n2=vec4(0.); if(uNest.x>.001){ vec2 q=rot(p,-uNest.y)*2.; float m=max(abs(q.x),abs(q.y))/uE; n1=vec4(prev(q),uNest.x*smoothstep(1.,.985,m)); q=rot(p,-uNest.z)*1.618; m=max(max(abs(q.x),abs(q.y))/uE,length(q)/(RR*.9)); n2=vec4(prev(q),uNest.x*.5*smoothstep(1.,.985,m)); }
#endif
  for(int j=0;j<uSub;j++){ float k=float(j)/float(uSub);      // from the newest tick back to the oldest: what lies in front first, T is what still shines through
#ifdef VORTEX
    acc+=T*flash(length(p));
#endif
    vec4 c=fold(p,uN0,k); if(uFade>0.){ vec4 d=fold(p,uN1,k)*uFade; c=d+c*(1.-uFade)*(1.-d.a); }
    acc+=T*c.rgb; T*=1.-mix(vec3(min(c.a,1.)),min(c.rgb,vec3(1.)),uScr);
#ifdef VORTEX
    acc+=T*n2.rgb*n2.a; T*=1.-n2.a; acc+=T*n1.rgb*n1.a; T*=1.-n1.a;
#endif
    acc+=T*(1.-uFb)*uBg; T*=uFb; p=warp(p); }
  o=vec4(min(acc+T*prev(p),vec3(1.)),1.); }`;

const ARM = 260, FALL = 0.18, FIRST = 3 / PAGE, REACH = Math.log(1 / FIRST) / FALL;
/** One text for two places: into the picture, and as real lines on the bowl before the eye. */
const VS_ARMS = (bowl) => `precision highp float; precision highp int; precision highp sampler2D; in vec3 position; uniform sampler2D tW; uniform float uI,uE,uPx,uArms,uBase,uGo,uGain; out vec3 vL; flat out vec4 vC;
${COLOURS}${bowl}
${bowl ? `// before the eye a piece of line is half as long, and the wave runs round between two of its numbers
float wv(int i,int lv){ return texelFetch(tW,ivec2(clamp(i,0,${ARM}),lv),0).r; }
float wave(float f,int lv){ int i=int(floor(f)); float t=f-float(i),a=wv(i-1,lv),b=wv(i,lv),c=wv(i+1,lv),d=wv(i+2,lv); return b+.5*t*(c-a+t*(2.*a-5.*b+4.*c-d+t*(3.*(b-c)+d-a))); }
#define STEP .5
#define IDX float` : `float wave(int i,int lv){ return texelFetch(tW,ivec2(i,lv),0).r; }
#define STEP 1
#define IDX int`}
vec2 at(IDX i,int lv,float base,float sg){ i=clamp(i,IDX(0),IDX(${ARM})); float th=${REACH.toFixed(6)}*float(i)/${ARM}.,r=${FIRST.toFixed(7)}*exp(${FALL}*th)*(1.+wave(i,lv)),a=base+sg*(th+uGo); return r*vec2(cos(a),sin(a)); }
void main(){ int id=gl_InstanceID,n=int(uArms+.5),lv=id/n,a=id%n; IDX i=IDX(${bowl ? 'position.x' : 'position.x+.5'}); float sg=a%2==1?-1.:1.,base=float(a)*6.28318530718/uArms+uBase,L=float(lv);
  vec2 P=at(i,lv,base,sg),A=at(i-STEP,lv,base,sg),B=at(i+STEP,lv,base,sg),d=B-A; float l=length(d); d=l>1e-7?d/l:vec2(1.,0.);
  float w=max(.6,(2.4-L*.55)*(.6+.4*uI))/${PAGE}.*uPx,h=w*.5+.7; P+=vec2(-d.y,d.x)*position.y*h/uPx; vL=vec3(position.y*h,w,0.); float al=(.16+.26*uI)*(1.-L*.12); vC=vec4(col(lv==0?1:lv==1?0:lv==2?3:2),1.-pow(1.-al,uGain)); gl_Position=${bowl ? 'bowl(vec2(P.x,-P.y)/uE)' : 'vec4(P.x/uE,-P.y/uE,0.,1.)'}; }`;
const FS_ARMS = 'precision highp float; in vec3 vL; flat in vec4 vC; uniform float uOver; out vec4 o; void main(){ float a=vC.a*clamp(vL.y*.5+.5-abs(vL.x),0.,1.); o=vec4(vC.rgb*a,a*uOver); }';

const EYE = 'const vec3 LU=vec3(.2126,.7152,.0722); vec3 eased(vec3 n,vec2 p){ vec2 u=vec2(clamp(p.x,.5/32.,31.5/32.)*.5,p.y); vec3 c=textureLod(tEye,u,0.).rgb; float a=dot(c,LU),s=dot(textureLod(tEye,u+vec2(.5,0.),0.).rgb,LU),k=min((s+.012)/(a+.012),1.8); c=max(vec3(0.),mix(vec3(a),c,1.7))/max(a,.02); return n*k+c*max(0.,s-a*k); }\n';
const FS_TUNNEL = `precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform float uTime,uI,uRot,uN,uFly,uFb,uZoom,uGain,uFar,uJit,uRim; uniform int uSteps; uniform sampler2D tPrev;
#define PI 3.14159265
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
vec3 pal(float t){ vec3 night=vec3(.015,.02,.04)+vec3(.08,.22,.28)*(.5+.5*cos(6.2831*(t+vec3(.0,.12,.25)))); vec3 neon=.5+.5*cos(6.2831*(t+vec3(.0,.33,.67))); neon=pow(neon,vec3(1.2)); return mix(night,neon,uI); }
float trapG; const float PW=PI;
float map(vec3 q){ float rr=length(q.xy); q.z=mod(q.z,6.)-3.; q.xy*=rot(q.z*.12+uTime*.04); float wa=PI/uN,a=atan(q.y,q.x); a=mod(a+wa,2.*wa)-wa; a=abs(a); q.xy=vec2(cos(a),sin(a))*rr;
  vec3 c=q,z=q; float dr=1.,S=-1.7-.35*uI; trapG=1e5;
  for(int i=0;i<7;i++){ z=clamp(z,-1.,1.)*2.-z; float r2=dot(z,z); if(r2<.3){ z*=3.333; dr*=3.333; } else if(r2<1.){ z/=r2; dr/=r2; } z=z*S+c; dr=dr*abs(S)+1.; trapG=min(trapG,r2); }
  return max(length(z)/abs(dr),.5-rr); }
void main(){ vec2 p=vUv-.5; vec2 pu=rot(.004*min(1.,uZoom*1e4))*p*(1.-uZoom)+.5; vec3 prev=textureLod(tPrev,pu,0.).rgb; if(dot(p,p)>uRim){ o=vec4(prev*.9,1.); return; }      // in a headset nobody pays for the corners of a round picture
  vec3 ro=vec3(0.,0.,uFly),rd=normalize(vec3(p*rot(uRot*.5),1.25)); float t=.05+uJit*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233))+uTime*7.)*43758.5453),n=float(uSteps); vec3 acc=vec3(0.);
  for(int i=0;i<uSteps;i++){ vec3 q=ro+rd*t; float d=map(q),tr=trapG; acc+=uGain*pal(tr*.35+q.z*.025+uTime*.01)*(.0024+.004*uI)/(.03+abs(d)*12.);
    if(d<.0015*t){ float ao=1.-float(i)/n; acc+=pal(tr*.6+.15)*ao*ao*(.7+.8*uI); break; } t+=max(d*uFar,.008); if(t>12.) break; }
  acc*=exp(-t*.09); o=vec4(1.-exp(-(acc+prev*uFb)),1.); }`;
const FS_DEEP = (near) => `precision highp float; precision highp int; precision highp sampler2D; out vec4 o; uniform sampler2D tPrev,tCell; uniform float uTime,uI,uRot,uLed,uN,uDive,uPx,uCell,uWide; uniform vec4 uRip[4];
#define PI 3.14159265
${near ? LIT + `// the far tunnel is painted small, because it is dear. Four looks in the right places make a smooth cloth of it, where one would show its threads
vec3 cloth(vec2 u){ vec2 x=u*uWide-.5,f=fract(x),i=x-f+.5,f2=f*f,f3=f2*f; vec2 w0=(1.-3.*f+3.*f2-f3)/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,w2=1.-w0-w1-w3,a=w0+w1,b=w2+w3; vec2 A=(i-1.+w1/a)/uWide,B=(i+1.+w3/b)/uWide; return (textureLod(tPrev,A,0.).rgb*a.x+textureLod(tPrev,vec2(B.x,A.y),0.).rgb*b.x)*a.y+(textureLod(tPrev,vec2(A.x,B.y),0.).rgb*a.x+textureLod(tPrev,B,0.).rgb*b.x)*b.y; }
` : 'in vec2 vUv; uniform sampler2D tEye;\n' + EYE}vec3 pal(float t){ vec3 night=vec3(.05,.08,.12)+vec3(.12,.3,.36)*(.5+.5*cos(6.2831*(t+vec3(.0,.12,.25)))),neon=.5+.5*cos(6.2831*(t+vec3(.0,.33,.67))); return mix(night,neon,uI); }
void main(){ ${near ? 'vec2 q=vQ.xy/vQ.z,vUv=q*.5+.5; Lit L=lit(vUv); vec3 base=cloth(vUv)*L.k+L.add;' : 'vec3 base=eased(textureLod(tPrev,vUv,0.).rgb,vUv);'} vec2 p=vUv-.5; base*=1.-.4*dot(p,p); float r=length(p),ang=atan(p.y,p.x),wa=PI/uN,K=1./(2.*wa),zz=log(max(r,1e-4))*K-uDive,cell=floor(zz),fz=fract(zz);
  float af=mod(ang+uLed+uRot*exp2(-mod(cell,3.)),2.*wa); af=af>wa?2.*wa-af:af; vec4 tx=textureLod(tCell,vec2(fz,af/wa),max(0.,log2(uCell*K/(max(r,.01)*uPx))-.5));      // toward the middle the rings grow small: smaller sizes of the cell, or they would crawl
  float rf=smoothstep(.01,.06,r); vec3 tint=mix(vec3(1.),pal(cell*.137+.2)*1.5,.25+.35*uI),m=tx.rgb*tint*rf*(.95+.4*uI); float edge=exp(-pow(fz*28.,2.))+exp(-pow((fz-1.)*28.,2.)); m+=pal(cell*.137)*edge*rf*.1*(.3+uI);
  vec3 ring=vec3(0.); for(int k=0;k<4;k++){ vec4 R=uRip[k]; if(R.w<=0.) continue; float age=uTime-R.z; if(age>0.&&age<3.){ float dd=length(p-R.xy); ring+=pal(age*.2+dd)*exp(-pow((dd-age*.45)*14.,2.))*smoothstep(0.,.28,age)*exp(-age*1.9)*R.w*1.2; } }      // a touch swells: at full strength from its first moment, as on the page, it is a flash in the dark. Gone sooner, too, or a fifth touch wipes out a ring that is still bright
  m+=ring/(1.+dot(ring,LU)*1.2);
  o=vec4(1.-(1.-base)*(1.-clamp(m,0.,1.)),1.);${near ? ' o=sheet(soothe(o.rgb,L),length(q));' : ''} }`;
// 🕷️ The pages may flash with every drum. In front of an eye nothing may: so there is a coarse map, 32 x 32, of how bright the picture is (left half) and of how bright it was shown (right half), and what is shown runs after what is at
// a limited speed. Lines, snaps, whirls and colours keep all their sharpness, only the light of a whole neighbourhood can not jump. This is the only place that has to be right for that, whatever the toys do.
const FS_EYE = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D tPrev,tEye; uniform float uK,uMax; void main(){ vec2 u=vec2(fract(vUv.x*2.),vUv.y); vec3 n=vec3(0.); for(int y=0;y<5;y++) for(int x=0;x<5;x++) n+=textureLod(tPrev,u+(vec2(x,y)-2.)/160.,0.).rgb; n/=25.;
  if(vUv.x>.5){ vec3 s=textureLod(tEye,vUv,0.).rgb; n=s+clamp((n-s)*uK,-uMax,uMax); } o=vec4(n,1.); }`;
const FS_SHOW = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D tPrev,tEye; ${EYE}uniform float uRich; void main(){ vec3 c=eased(textureLod(tPrev,vUv,0.).rgb,vUv); o=vec4(max(vec3(0.),mix(vec3(dot(c,LU)),c,uRich)),1.); }`;

// ═══════════════════════════════════════════════════════════════ 👁️ before the eye ═══
/** A point of the round picture on a bowl that is deeper in its middle than at its rim: with two eyes one looks INTO it. uFlat: it stands before everything else in the depth, so that what it hides is never shaded. */
const BOWL = `uniform mat4 projectionMatrix,viewMatrix; uniform vec3 uMid,uDir,uX3; uniform float uDist,uHalf,uFlat; out vec3 vQ;
vec4 bowl(vec2 q){ float h=uDist*(1.+.30*(1.-min(dot(q,q),1.))); vec3 P=uMid+uDir*h+(uX3*q.x+cross(uX3,uDir)*q.y)*uHalf*h/uDist; vQ=vec3(q,1.)*h; vec4 c=projectionMatrix*viewMatrix*vec4(P,1.); if(uFlat>.5) c.z=-.9995*c.w; return c; }`;
const VS_BOWL = `precision highp float; in vec3 position; ${BOWL}\nvoid main(){ gl_Position=bowl(position.xy); }`;
/** The light that every picture is given at last, here for a pixel of the eye: the same slowness as FS_SHOW (see FS_EYE), and the calming of white hearts that js/scopes.js does with its `soothed`. Both only need the coarse map. */
const LIT = `in vec3 vQ; uniform sampler2D tEye; uniform vec3 uOwn; uniform float uRich,uIris; const vec3 LU=vec3(.2126,.7152,.0722); struct Lit { float k,s; vec3 add,low,b; };
Lit lit(vec2 p){ vec2 u=vec2(clamp(p.x,.5/32.,31.5/32.)*.5,p.y); vec3 c=textureLod(tEye,u,0.).rgb; float a=dot(c,LU),s=dot(textureLod(tEye,u+vec2(.5,0.),0.).rgb,LU); Lit L; L.k=min((s+.012)/(a+.012),1.8); L.add=max(vec3(0.),mix(vec3(a),c,1.7))/max(a,.02)*max(0.,s-a*L.k);
  vec3 b=c*L.k+L.add; b=max(vec3(0.),mix(vec3(dot(b,LU)),b,uRich)); float m=dot(b,LU); vec3 w=max(mix(vec3(m),b,2.1),0.); w*=.54*m/max(dot(w,LU),.05); L.b=b; L.s=smoothstep(.36,.78,m); L.low=mix(w,uOwn*m*.62,.26); return L; }
vec3 soothe(vec3 c,Lit L){ return mix(c,max(L.low+(c-L.b)*1.55,0.),L.s); }
vec3 last(vec3 c,Lit L){ c=c*L.k+L.add; return soothe(max(vec3(0.),mix(vec3(dot(c,LU)),c,uRich)),L); }
float iris(float r){ return clamp(uIris*1.35-min(r,1.)*.35,0.,1.); }
vec4 sheet(vec3 c,float r){ c*=1.-smoothstep(.80,1.,r); return vec4(c,.97)*iris(r); }
`;
/** The mirrors themselves. The newest sixtieth of a second is looked up here, sharp, and what is older lies under it as the painted picture has it, one tick further on. */
const FS_NEAR = `${MIRRORS}${LIT}uniform float uTwist; void main(){ vec2 q=vQ.xy/vQ.z; float r=length(q); vec2 p=vec2(q.x,-q.y)*uE; vec4 c=fold(p,uN0,0.); if(uFade>0.){ vec4 d=fold(p,uN1,0.)*uFade; c=d+c*(1.-uFade)*(1.-d.a); }
  float w=uTurn; if(uTwist!=0.){ float f=1.-clamp(6.*pow(length(p)/.98,.8)-.5,0.,5.)/6.; w+=uTwist*f*f*3.; }      // six rings in the picture, but one smooth turn here: their edges would be seen as fine circles
 vec3 b=mix(uBg,prev(rot(p,-w)/uZoom),uFb); b=min(c.rgb+(1.-mix(vec3(min(c.a,1.)),min(c.rgb,vec3(1.)),uScr))*b,vec3(1.)); o=sheet(last(b,lit(q*.5+.5)),r); }`;
const FS_NEAR_ARMS = `precision highp float; precision highp sampler2D; in vec3 vL; flat in vec4 vC; out vec4 o; uniform float uOver; ${LIT}void main(){ vec2 q=vQ.xy/vQ.z; float r=length(q),a=vC.a*clamp(vL.y*.5+.5-abs(vL.x),0.,1.)*step(r,1.)*iris(r); if(a<=0.) discard; o=vec4(last(vC.rgb,lit(q*.5+.5))*(1.-smoothstep(.80,1.,r))*a,a*uOver); }`;
const FS_COPY = 'precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D tPrev; void main(){ o=vec4(textureLod(tPrev,vUv,0.).rgb,1.); }';

// ═══════════════════════════════════════════════════════════════ 💎 shapes that are worked out once ═══
/** Three curves and two little trees as pairs of points, one texel for each piece of line. The seeds are the pages' own, so the first cell of a new View with the page's seed is the page's first cell. */
function curves() {
  const all = [], put = (list) => { const at = all.length / 4; for (const q of list) all.push(q[0], q[1], q[2], q[3]); return at; }, chain = (P) => P.slice(1).map((p, i) => [P[i][0], P[i][1], p[0], p[1]]);
  const H = []; for (let t = 0; t < 120.05; t += 0.12) { const a = Math.exp(-0.012 * t), b = Math.exp(-0.016 * t); H.push([(a * Math.cos(2 * t) + b * Math.cos(3.006 * t)) * 0.5, (a * Math.sin(2.003 * t) - b * Math.sin(3 * t)) * 0.5]); }
  let K = [0, 1, 2, 0].map((i) => { const a = -PI / 2 + i * TAU / 3; return [Math.cos(a), Math.sin(a)]; });
  for (let l = 0; l < 3; l++) { const Q = []; for (let i = 0; i < K.length - 1; i++) { const a = K[i], b = K[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], k = Math.sqrt(3) / 6; Q.push(a, [a[0] + dx / 3, a[1] + dy / 3], [a[0] + dx / 2 + dy * k, a[1] + dy / 2 - dx * k], [a[0] + dx * 2 / 3, a[1] + dy * 2 / 3]); } Q.push(K[K.length - 1]); K = Q; }
  const L = []; { let p = [0.1, 0, 0]; for (let i = 0; i < 5200; i++) { const [x, y, z] = p, h = 0.006; p = [x + 10 * (y - x) * h, y + (x * (28 - z) - y) * h, z + (x * y - 8 / 3 * z) * h]; if (i > 200 && i % 6 === 0) L.push([p[0] / 22, (p[2] - 25) / 22]); } }
  const tree = (seed) => { let s = seed; const rnd = () => (s = next(s)) / 2147483647, out = [], grow = (x, y, a, l, d) => { if (d > 6 || l < 0.03) return; const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; out.push([x + d * 10, y, x2, y2]); grow(x2, y2, a + (rnd() - 0.5) * 0.4, l * 0.78, d + 1); if (rnd() < 0.6) grow(x2, y2, a + (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.4), l * 0.6, d + 1); }; for (let i = 0; i < 6; i++) grow(0, 0, i / 6 * TAU, 0.28, 0); return { list: out, seed: s }; };
  const h = chain(H), l = chain(L), k = chain(K), a = tree(9), b = tree(11), C = { harmo: put(h), harmoN: h.length, fly: put(l), flyN: l.length, flake: put(k), tree: put(a.list), treeN: a.list.length, seed: a.seed, tree2: put(b.list), tree2N: b.list.length, seed2: b.seed };
  C.rows = Math.ceil(all.length / 1024); C.data = new Float32Array(C.rows * 1024); C.data.set(all); return C;
}

// ═══════════════════════════════════════════════════════════════ 🌀 the pictures ═══
export function makeOptics(kit) {
  const { THREE, renderer } = kit, calm = () => !!(kit.calm && kit.calm()), inside = () => !!(kit.presenting && kit.presenting()), level = () => (kit.play && Number.isFinite(kit.play.level) ? kit.play.level : 7);
  const C = curves(), views = [], spare = [], kinds = Object.keys(KIND).map((id) => ({ id, word: KIND[id].word, does: KIND[id].does, hue: KIND[id].hue, css: KIND[id].css, svg: KIND[id].svg }));
  const F = new Float32Array(SLOTS * 12), blocks = new Uint8Array(BLOCKS * 4), W = new Float32Array((ARM + 1) * 4), sum = new Float64Array(ARM + 1), clear_ = new THREE.Color(), stats = { renders: 0, pixels: 0, steps: 0, segments: 0, skipped: 0 };
  let cost = 0, dead = false, turnOf = 0, looks = false;

  // ---- one small stage for everything ----
  const curve = new THREE.DataTexture(C.data, 256, C.rows, THREE.RGBAFormat, THREE.FloatType), wave = new THREE.DataTexture(W, ARM + 1, 4, THREE.RedFormat, THREE.FloatType); curve.needsUpdate = wave.needsUpdate = true;
  const strip = new THREE.InstancedBufferGeometry(), full = new THREE.BufferGeometry(), arms = new THREE.InstancedBufferGeometry(), threads = new THREE.InstancedBufferGeometry();
  { const p = [], ix = []; for (let i = 0; i < SEG; i++) { const n = i * 4; p.push(i, 0, -1, i, 1, -1, i, 0, 1, i, 1, 1); ix.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); } strip.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); strip.setIndex(ix); }
  const aB = new THREE.InstancedBufferAttribute(blocks, 4, false); aB.setUsage(THREE.DynamicDrawUsage); strip.setAttribute('aB', aB); strip.instanceCount = 0;
  full.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  for (const [g, k] of [[arms, 1], [threads, 2]]) { const p = [], ix = [], M = ARM * k; for (let i = 0; i <= M; i++) { p.push(i / k, -1, 0, i / k, 1, 0); if (i < M) { const n = i * 2; ix.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = 32; }
  const make = (v, f, u, more = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: v, fragmentShader: f, uniforms: Object.fromEntries(Object.entries(u).map(([k, x]) => [k, { value: x }])), depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...more });
  const V4 = () => new THREE.Vector4(), V3 = () => new THREE.Vector3(), skin = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const mCell = make(VS_CELL, FS_CELL, { uO: F, tC: curve, uT: 0, uI: 0, uPx: 1, uTall: TALL, uDeep: 0, uAt: new Int32Array(4), uSkip: 1, uOver: 1 }, { ...skin, depthTest: true, depthWrite: true, depthFunc: THREE.LessDepth });
  const uFold = { tPrev: null, tCell: null, uE: 1, uPx: 1, uTall: TALL, uLod: 0, uFb: 0.7, uScr: 0, uN0: 8, uN1: 8, uFade: 0, uZoom: 1, uTurn: 0, uBg: V3(), uRad: V4(), uAng: V4(), uAng0: V4(), uPop: V4(), uSub: 1 };
  const mSwirl = make(VS_FULL, FS_FOLD, { ...uFold, uBg: V3(), uRad: new THREE.Vector4(0.3, 0.62, 9, 9), uAng: V4(), uAng0: V4(), uPop: new THREE.Vector4(1, 1, 1, 1) });
  const mVortex = make(VS_FULL, FS_FOLD, { ...uFold, uRad: new THREE.Vector4(0.2, 0.42, 0.68, 9), uTwist: 0, uOrb: V4(), uNest: V3(), uFlash: [V3(), V3(), V3(), V3()], uAll: V3() }, { defines: { VORTEX: 1 } });
  const mArms = make(VS_ARMS(''), FS_ARMS, { tW: wave, uI: 0, uE: 1, uPx: 1, uArms: 8, uBase: 0, uGo: 0, uGain: 1, uOver: 1 }, skin);
  const mTunnel = make(VS_FULL, FS_TUNNEL, { tPrev: null, uTime: 0, uI: 0, uRot: 0, uN: 8, uFly: 0, uFb: 0.6, uZoom: 0.006, uGain: 1, uFar: 0.85, uJit: 0, uRim: 1, uSteps: 56 });
  const mDeep = make(VS_FULL, FS_DEEP(false), { tPrev: null, tCell: null, tEye: null, uTime: 0, uI: 0, uRot: 0, uLed: 0, uN: 8, uDive: 0, uPx: 1, uCell: 1, uRip: [V4(), V4(), V4(), V4()] });
  const mCopy = make(VS_FULL, FS_COPY, { tPrev: null }), mEye = make(VS_FULL, FS_EYE, { tPrev: null, tEye: null, uK: 1, uMax: 1 }), mShow = make(VS_FULL, FS_SHOW, { tPrev: null, tEye: null, uRich: 1 }), mTame = make(VS_FULL, FS_TAME, { tPic: null, tWas: null, uK: 1, uMax: 1 }), mOwn = make(VS_FULL, FS_OWN, { tPic: null, tTame: null, uM: V4(), uBy: V4(), uTall: TALL }), mats = [mCell, mSwirl, mVortex, mArms, mTunnel, mDeep, mCopy, mEye, mShow, mTame, mOwn];
  // ---- 👁️ what stands before the eye ----
  const eyeU = { uMid: { value: V3() }, uDir: { value: new THREE.Vector3(0, 0, -1) }, uX3: { value: new THREE.Vector3(1, 0, 0) }, uDist: { value: 1.4 }, uHalf: { value: 1.2 }, uFlat: { value: 0 }, uIris: { value: 0 }, uOwn: { value: V3() }, uRich: { value: 1 }, tEye: { value: null } }, onEye = (v, f, u) => { const m = make(v, f, u, skin); Object.assign(m.uniforms, eyeU); return m; };
  const nFold = onEye(VS_BOWL, FS_NEAR, { ...uFold, uTwist: 0, uBg: V3(), uRad: V4(), uAng: V4(), uAng0: V4(), uPop: V4() }), nArms = onEye(VS_ARMS(BOWL), FS_NEAR_ARMS, { tW: wave, uI: 0, uE: 1, uPx: 1, uArms: 8, uBase: 0, uGo: 0, uGain: 1, uOver: 1 }), nDeep = onEye(VS_BOWL, FS_DEEP(true), { tPrev: null, tCell: null, uTime: 0, uI: 0, uRot: 0, uLed: 0, uN: 8, uDive: 0, uPx: 1, uCell: 1, uWide: 1, uRip: [V4(), V4(), V4(), V4()] });
  const disc = new THREE.BufferGeometry(); { const p = [], ix = [], R = 12, N = 56; for (let r = 0; r <= R; r++) for (let i = 0; i < N; i++) { p.push(Math.cos(i / N * TAU) * r / R, Math.sin(i / N * TAU) * r / R, 0); if (r < R) { const a = r * N + i, b = r * N + (i + 1) % N; ix.push(a, a + N, b, b, a + N, b + N); } } disc.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); disc.setIndex(ix); }
  const sheets = [[disc, nFold], [threads, nArms], [disc, nDeep]].map(([g, m]) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.matrixAutoUpdate = false; q.visible = false; return q; }), eyeGroup = new THREE.Group(); eyeGroup.matrixAutoUpdate = false; eyeGroup.add(...sheets);
  /** One cell, as fine as the eye can see it, for the one picture that is before it. It is made when a kaleidoscope is taken, not when it is lifted, and given back when it is put away. */
  const big = { cell: null, of: null, w: 0, deep: false };
  /** How much there is time for, by the pictures the headset missed while this one filled the view: less at once, more only after a while, and each time it was wrong after twice as long. */
  const pace_ = { tier: 2, sum: 0, n: 0, bad: 0, good: 0, hold: 5, own: 0, stuck: 0, max: 0, wait: 0, frozen: false, top: () => (level() > 3 ? 3 : 2),
    /** A look begins. For a third of a second the room is still drawn behind it, and what is lost then, and shortly after, says nothing about this picture. What is counted after it goes on from look to look: whoever only looks in shortly is heard as well */
    look() { this.wait = 0.65; },
    step(dt) { if (this.frozen) return; if (this.wait > 0) { this.wait -= dt; return; } const s = renderer.xr.getSession && renderer.xr.getSession(), beat = Math.max(1 / (s && s.frameRate || 72), this.own); this.sum += dt; this.n++; this.max = Math.max(this.max, dt); if (this.sum < 0.5) return; const took = this.sum / this.n, lost = this.sum / beat - this.n, even = this.max < took * 1.3; this.sum = this.n = this.max = 0;
      if (lost > 2) { this.good = 0; if (++this.bad > 1) { this.bad = 0; if (this.tier > 0) { this.tier--; this.hold = Math.min(80, this.hold * 2); } else if (even && ++this.stuck > 2) { this.stuck = 0; if (Math.abs(took * 60 - 1) < 0.03) this.own = took; /* a headset that is set to sixty misses nothing at sixty. Anything slower is not its own pace but too much work */ } } } else { this.bad = 0; this.good = lost < 0.7 ? this.good + 0.5 : 0; if (this.good >= this.hold && this.tier < this.top()) { this.tier++; this.good = 0; } } } };
  const scene = new THREE.Scene(), camera = new THREE.Camera(), mesh = new THREE.Mesh(full, mCopy); scene.matrixWorldAutoUpdate = false; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; scene.add(mesh);
  /** A picture is made in the middle of a frame, also of a headset's: whatever the renderer was busy with, it finds it again. */
  function quietly(fn) {
    const was = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), xr = renderer.xr.enabled, auto = renderer.autoClear, shadow = renderer.shadowMap.autoUpdate, alpha = renderer.getClearAlpha(); renderer.getClearColor(clear_);
    renderer.xr.enabled = false; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 0); try { fn(); } finally { renderer.setClearColor(clear_, alpha); renderer.setRenderTarget(was, face, mip); renderer.xr.enabled = xr; renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadow; }
  }
  function pass(geometry, material, to, wipe = false) { mesh.geometry = geometry; mesh.material = material; renderer.setRenderTarget(to); if (wipe) renderer.clear(true, true, false); renderer.render(scene, camera); stats.pixels += to.width * to.height; }

  // ---- what a picture is painted on ----
  const target = (w, h, more = {}) => { const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...more }); t.texture.colorSpace = THREE.NoColorSpace; return t; };
  /** cell with four samples and a depth, two for the trails, one that is shown. Whoever closes a View leaves its set for the next one: nothing is made in front of somebody's eyes if it can be helped. */
  function board() { const b = spare.pop(); if (b) return b; return { cell: target(256, 148, { samples: 4, depthBuffer: true, resolveDepthBuffer: false }), a: target(256, 256), b: target(256, 256), out: target(256, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 2 }), e0: target(64, 32), e1: target(64, 32), px: 0, deep: false, near: false, flip: 0 }; }
  function wipe(b) { quietly(() => { for (const t of [b.a, b.b, b.out, b.e0, b.e1]) { renderer.setRenderTarget(t); renderer.clear(true, false, false); } }); b.px = 0; }
  function scrap(b) { for (const t of [b.cell, b.a, b.b, b.out, b.e0, b.e1]) t.dispose(); }
  /** Another size. The last picture is carried over, else every change of size would be a blink. */
  function fit(b, px, deep, edge, near) {      // near: only the trails, all the rest is somewhere else then
    if (b.px === px && b.deep === deep && b.near === near) return; b.near = near; const small = near ? px : deep ? (inside() ? Math.min(192, px >> 1) : Math.round(px * 0.55)) : px, had = b.px > 0, cw = deep ? Math.max(192, Math.round(px / 6) * 4) : Math.round(px / (2 * edge) * 1.2);
    if (!near) b.cell.setSize(cw, deep ? cw >> 1 : Math.round(cw * TALL)); if (deep !== b.deep) { b.cell.texture.generateMipmaps = deep; b.cell.texture.minFilter = deep ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; b.cell.dispose(); }
    if (small !== b.a.width) { const old = b.flip ? b.b : b.a, neu = b.flip ? b.a : b.b; neu.setSize(small, small); if (had) { mCopy.uniforms.tPrev.value = old.texture; pass(full, mCopy, neu); } else { renderer.setRenderTarget(neu); renderer.clear(true, false, false); } b.flip ^= 1; old.setSize(small, small); }
    if (!near) b.out.setSize(px, px); b.px = px; b.deep = deep;
  }

  // ═════════════════════════════════════════════════════════════ 🔮 one kaleidoscope ═══
  function makeView(id, seed, o) {
    const K = KIND[id], deep = id === 'deep', vortex = id === 'poly' || id === 'fractal', flat = !deep, NF = K.fams.length, X = {}; for (const f of ['f', 'x', 'y', 'vx', 'vy', 'sz', 'sp', 'spv', 'ci', 'w', 'k1', 'k2', 'ph', 'life', 'max', 'lay']) X[f] = new Float64Array(MOST);      // the motifs, as columns: nothing is made or thrown away while it runs
    const cols = Object.values(X), w = new Float64Array(16), ears = { turn: [], drop: [], beat: [], change: [] }, rip = Array.from({ length: RIPS }, () => ({ x: 0, y: 0, t: -99, k: 0 })), ang = new Float64Array(4), ang0 = new Float64Array(4), f4 = new Float64Array(4), i4 = new Int32Array(4).fill(-1);
    let s = 1, n = 0, T = 0, I = 0, rot = 0, rotV = deep ? 0.05 : vortex ? 0.05 : 0.06, led = 0, aimL = 0, aim = null, own = 0, speed = 0, N = 8, N1 = 8, fade = 1, timer = 0, whirl = 0, V = 0, rel = 0, cyc = -1, down = 0, dive = 0, fly = 0, hold = 0, press_ = 0, touchI = 0, at = 0, lastDom = -1, lastRing = 0, lastRound = 0, glass = 0, ripN = 0;
    let wantPx = 0, wantHz = 0, askPx = 0, askHz = 0, askNear = false, wantNear = false, asked = false, pic = null, picA = 0, picTo = 0, mute_ = false, less = 0, beatPos = NaN, beatRate = 1, beatWas = NaN, fresh = true, B = board(), goes = 1, whirls = 0, dives = 0; const nr = { on: false, acc: 0, sub: 0, tc: 0, tf: 0 }, g4 = new Float64Array(4); wipe(B);
    const rnd = () => (s = next(s)) / 2147483647, tell = (e, x) => { if (!mute_) for (const f of ears[e]) f(x); }, fam = () => RIDE[id];
    // ---- motifs ----
    function lose(i) { for (const c of cols) c.copyWithin(i, i + 1, n); n--; }      // the order stays, as on the page: who came later lies on top
    function spawn(f, x, y, big, lay = 0) {
      let px, py; if (flat) { const r = 0.08 + rnd() * 0.45, a = rnd() * PI / Math.max(N, N1) * 0.95; px = x ?? Math.cos(a) * r; py = y ?? Math.sin(a) * r; } else { px = x ?? rnd() * 512; py = y ?? rnd() * 256; }
      if (n >= MOST) lose(0); const i = n++; X.f[i] = f; X.x[i] = px; X.y[i] = py; X.lay[i] = lay; if (deep) { X.vx[i] = (rnd() - 0.5) * 20; X.vy[i] = (rnd() - 0.5) * 14; X.sz[i] = big ? 34 + rnd() * 26 : 16 + rnd() * 30; } else { X.vx[i] = X.vy[i] = 0; X.sz[i] = big ? 0.07 + rnd() * 0.05 : 0.03 + rnd() * 0.06; }
      X.sp[i] = rnd() * TAU; X.spv[i] = (rnd() - 0.5) * (deep ? 0.8 : 0.6); X.ci[i] = Math.floor(rnd() * 5); X.w[i] = 0.5 + rnd() * 1.2; X.k1[i] = 1 + Math.floor(rnd() * 4); X.k2[i] = 1 + Math.floor(rnd() * 4); X.ph[i] = rnd() * TAU; X.life[i] = 0; X.max[i] = Math.round((vortex ? 8 + rnd() * 14 : deep ? 12 + rnd() * 22 : 14 + rnd() * 24) * 4) / 4; return i;      // whole quarters: they are told like that, and two devices have to lose it in the same tick
    }
    /** Which motifs are in fashion now. They drift, and every 47 seconds one of them has the cell almost to itself. */
    function weigh() { const p = 1 + 6 * (0.5 + 0.5 * Math.sin(T * TAU / 47)); let all = 0; for (let f = 0; f < NF; f++) all += w[f] = Math.pow(clamp(0.5 + 0.6 * n1(f * 2.3, T * 0.05), 0.02, 1), p); for (let f = 0; f < NF; f++) w[f] /= all; }
    function draw() { const r = rnd(); let a = 0; for (let i = 0; i < NF; i++) { a += w[i]; if (r < a) return i; } return NF - 1; }
    const ride = (l) => { const m = fam()[l]; return m[Math.floor(rnd() * m.length)]; }, pop = (l) => Math.exp(-7 * f4[l === 7 ? 0 : l === 5 ? 1 : l === 4 ? 2 : 3]),
      /** The same beat for everything that is light: it swells within a tenth of a second instead of being there at once. */
      swell = (l) => { const f = f4[l === 7 ? 0 : l === 5 ? 1 : l === 4 ? 2 : 3], r = 0.05 * l; return sm(0, r, f) * Math.exp(-5 * Math.max(0, f - r * 0.6)); };
    function begin() {
      seed = num(Math.floor(seed), 1, 2147483646, K.seed); s = seed === K.seed ? (deep ? C.seed2 : C.seed) : next(next(seed)); n = 0; const start = num(o.t, 0, 1e6, K.t), ahead = num(o.ahead, 0, 600, o.t === undefined ? 120 : 0); T = Math.max(0, start - ahead * TICK);
      if (vortex) for (let i = 0; i < 18; i++) { const l = LAYERS[i % 4]; spawn(ride(l), null, null, false, l); } else for (let i = 0; i < (deep ? 26 : 22); i++) spawn(Math.floor(rnd() * NF)); const quiet = calm(); for (let i = 0; i < ahead; i++) tick(quiet); at = 0; lastRound = Math.floor(rot / TAU); lastRing = Math.floor(dive);
    }
    const windUp = (t) => { const p = mod(t, PER) / PER; return p < 0.67 ? Math.pow(p / 0.67, 1.6) : p < 0.83 ? 1 : 1 - sm(0.83, 0.9, p); }, letGo = (t) => { const p = mod(t, PER) / PER; return p >= 0.83 ? sm(0.83, 0.86, p) * (1 - sm(0.94, 1, p)) : 0; };

    // ---- one sixtieth of a second, just as the page does it ----
    function tick(soft) {
      const dt = TICK; own = Math.max(0, own - dt); if (pic) picA += (picTo - picA) * (1 - Math.exp(-dt / 0.35)); if (aim !== null) { const d = aim - rot; if (Math.abs(d) < 0.002 || own > 0) { if (!(own > 0)) { rot = aim; led = aimL; } aim = null; } else { const go = rotV * dt, k = 1 - Math.exp(-dt / 0.09); aim += go; rot += go + d * k; led += (aimL - led) * k; } }
      if (vortex) {
        let go = soft ? 0.5 : 1; if (beatPos === beatPos) { const e = mod(beatPos * 0.5 - T + CYC / 2, CYC) - CYC / 2; go = beatRate + clamp(e * 0.8, -0.15, 0.15); beatPos += beatRate * dt * 2; } goes = go; T += dt * go; V = windUp(T); rel = letGo(T);
        for (let b = 0; b < 4; b++) { const p = T / CYC * LAYERS[b], i = Math.floor(p); f4[b] = p - i; if (i !== i4[b]) { const l = LAYERS[b], first = i4[b] < 0; i4[b] = i; if (rnd() < 0.18 + 0.6 * V && n < 20 + 16 * V) spawn(ride(l), null, null, l === 4 && i % 4 === 0, l); if (!first && ears.beat.length) strike(l, i); } }
        const c = T / CYC, k = Math.floor(c); down = c - k; I = sm(0, 1, 0.15 + 0.85 * V) * (1 - rel * 0.6);
        if (k !== cyc) { cyc = k; if (rel > 0.5 && rnd() < 0.5) { const was = N; N = N1 = [6, 8, 10, 12][Math.floor(rnd() * 4)]; if (was !== N) tell('change', { what: 'mirrors', n: N, hz: [] }); } }
        if (!(own > 0) && aim === null) { rotV += (0.04 - rotV) * (1 - Math.exp(-0.7 * dt)); rot += rotV * dt; } /* the page: 2.6. A third slower, or eight arms pass the same place more than three times a second */ whirls = (soft ? 0.6 : 1) * go * (0.04 + 2.0 * V * V * V - rel * 2.7); whirl += dt * whirls;
      } else {
        goes = soft ? (deep ? 0.5 : 0.4) : 1; T += dt * goes; if (deep) { hold = press_ > 0.02 ? Math.min(press_, hold + dt * 0.5) : Math.max(0, hold - dt * 0.25); touchI = Math.max(touchI * Math.exp(-dt * 0.15), hold); } I = sm(0.08, 0.92, 0.5 - 0.5 * Math.cos(T * TAU / 150)); if (deep) I = 1 - (1 - I) * (1 - touchI * 0.95);
        const drift = (deep ? 0.05 : 0.06) * (soft ? 0.4 : 1); if (!(own > 0) && aim === null) { rotV += (drift - rotV) * (1 - Math.exp(-0.6 * dt)); rot += rotV * dt; }
        if (deep) { const go = (soft ? 0.4 : 1) * (0.1 + 0.35 * I + 0.6 * hold); dives = go; dive += dt * go; fly += dt * go * 2.2; const c = Math.floor(dive); if (c !== lastRing) { lastRing = c; tell('change', { what: 'ring', hz: [PENTA[5 + mod(c, 6)]] }); } }
        timer += dt; if (timer > (deep ? 40 : 38) && fade >= 1) { timer = 0; N1 = [6, 8, 10, 12][Math.floor(rnd() * 4)]; if (N1 !== N) { fade = 0; tell('change', { what: 'mirrors', n: N1, hz: [] }); } } if (fade < 1) { fade = Math.min(1, fade + dt / (deep ? 5 : 4)); if (fade >= 1) N = N1; }
        if (n < Math.round(deep ? 20 + 20 * I : 14 + 16 * I) && rnd() < (deep ? 0.3 : 0.25)) { weigh(); spawn(draw()); }
      }
      const turned = rot + whirl, gx = Math.sin(turned) * 0.05, gy = Math.cos(turned) * 0.05, am = PI / Math.max(N, N1) * 0.97, nx = -Math.sin(am), ny = Math.cos(am), RM = 0.97, t4 = T * 0.4, drag = 1 - 1.4 * dt, { x, y, vx, vy, sp, spv, life, max, ph, lay } = X;
      if (deep) for (let i = 0; i < n; i++) { life[i] += dt; x[i] = mod(x[i] + vx[i] * dt, 512); y[i] += vy[i] * dt; if (y[i] < 0) { y[i] = -y[i]; vy[i] = Math.abs(vy[i]); } if (y[i] > 256) { y[i] = 512 - y[i]; vy[i] = -Math.abs(vy[i]); } sp[i] += spv[i] * dt; }
      else for (let i = 0; i < n; i++) {
        life[i] += dt; vx[i] = (vx[i] + (gx + n1(ph[i], t4) * 0.09) * dt) * drag; vy[i] = (vy[i] + (gy + n1(ph[i] + 5, t4) * 0.09) * dt) * drag; x[i] += vx[i] * dt; y[i] += vy[i] * dt; sp[i] += (spv[i] + (lay[i] ? pop(lay[i]) * 1.2 : 0)) * dt;
        if (y[i] < 0) { y[i] = -y[i]; vy[i] = Math.abs(vy[i]); } const dn = x[i] * nx + y[i] * ny; if (dn > 0) { x[i] -= 2 * dn * nx; y[i] -= 2 * dn * ny; const vn = vx[i] * nx + vy[i] * ny; if (vn > 0) { vx[i] -= 2 * vn * nx; vy[i] -= 2 * vn * ny; } }      // off the second mirror
        const r = Math.hypot(x[i], y[i]); if (r > RM) { x[i] *= RM / r; y[i] *= RM / r; const ux = x[i] / RM, uy = y[i] / RM, vr = vx[i] * ux + vy[i] * uy; if (vr > 0) { vx[i] -= 2 * vr * ux; vy[i] -= 2 * vr * uy; } } if (r < 0.02) x[i] += 0.01;
      }
      for (let i = n - 1; i >= 0; i--) if (life[i] > max[i] - 0.004) lose(i); at++;
    }
    /** What the page's drums do at this step. */
    function strike(l, i) {
      const j = mod(i, l), low = j === 0, tt = i * CYC / l, o_ = { n: l, j, down: low, V, hit: '', hz: 0 }; if (l === 4) { o_.hit = 'kick'; o_.hz = [36.71, 36.71, 43.65, 32.7][mod(Math.floor(tt / CYC / 2), 4)] * 2; if (low && mod(Math.floor(tt / CYC + 0.01), 2) === 0) o_.bell = [293.66, 440, 369.99, 587.33][mod(Math.floor(tt / CYC / 2), 4)]; }
      else if (l === 3) { if (V <= 0.15) return; o_.hit = 'tom'; o_.hz = [98, 82.4, 73.4][j]; } else if (l === 5) { if (V <= 0.38) return; o_.hit = 'rim'; o_.hz = 2200 + j * 180; } else { if (V <= 0.58) return; o_.hit = 'tick'; o_.hz = 7800; } tell('beat', o_); if (l === 4 && low && Math.abs(mod(tt, PER) / PER - 0.833) < 0.05) tell('change', { what: 'peak', hz: [73.42] });
    }

    // ---- painting ----
    /** Everything that lies in the cell, as numbers for the vertex shader. */
    function lay_(lean) {
      let q = 0, m = 0, segs = 0; const NB = (k) => Math.ceil(k / SEG), put = (f, x, y, sp, sz, a, ci, wv, k1, k2, ph, count) => { if (m + NB(count) > BLOCKS || q >= SLOTS) { stats.skipped++; return; } const i = q * 12; F[i] = x; F[i + 1] = y; F[i + 2] = sp; F[i + 3] = sz; F[i + 4] = f; F[i + 5] = a; F[i + 6] = ci; F[i + 7] = wv; F[i + 8] = k1; F[i + 9] = k2; F[i + 10] = ph; F[i + 11] = count; for (let b = 0; b < NB(count); b++) { blocks[m * 4] = q; blocks[m * 4 + 1] = b; m++; } segs += count; q++; };
      if (!vortex) weigh(); const treeN = deep ? C.tree2N : C.treeN;
      for (let i = 0; i < n; i++) {
        const f = X.f[i], g = K.fams[f], L = X.life[i], M = X.max[i], k = X.lay[i] ? swell(X.lay[i]) : 0, a = vortex ? Math.min(1, L / 1.2, (M - L) / 2) * (0.46 + 0.12 * I + 0.16 * k) : Math.min(1, L / 2, (M - L) / 3) * (deep ? clamp(w[f] * NF * 0.9, 0.15, 1.3) * (0.6 + 0.3 * I) : clamp(w[f] * NF * 0.9, 0.12, 1.4) * (0.5 + 0.25 * I)); if (a <= 0.01) continue;
        const ph = X.ph[i], sw = (r) => 0.5 + 0.5 * Math.sin(T * r + ph); let c = 64; if (g === KNOT) c = 192; else if (g === HARMO) c = Math.floor(C.harmoN / lean * (0.4 + 0.6 * sw(0.4))); else if (g === SEEDS) c = 89; else if (g === FLAKE) c = 204; else if (g === TREE) c = Math.floor(treeN * (0.5 + 0.5 * Math.sin(T * 0.5 + ph) ** 2)); else if (g === LINKS) c = 252; else if (g === MOIRE) c = 50; else if (g === WAVES) c = 90; else if (g === FLY) c = Math.floor(C.flyN / lean * (0.3 + 0.7 * sw(0.3))); else if (g === GROOVE) c = 253; else if (g === FWAVE) c = 256;
        const D = deep ? 1 / 512 : 1, z = X.sz[i] * D * (1 + (vortex ? 0.35 * k : 0)), al = clamp(a); if (!deep) { put(g, X.x[i], X.y[i], X.sp[i], z, al, X.ci[i], X.w[i], X.k1[i], X.k2[i], ph, c); continue; }
        for (let side = -1; side <= 1; side++) { const x = X.x[i] * D + side; if (x > -z * 1.3 && x < 1 + z * 1.3) put(g, x, X.y[i] * D, X.sp[i], z, al, X.ci[i], X.w[i], X.k1[i], X.k2[i], ph, c); }      // Deep's cell is a ring: what leaves at one end comes in at the other
      }
      if (!deep) { const long = vortex ? 2 : 2.5; for (const r of rip) { const k = (T - r.t) / long; if (k < 0 || k >= 1) continue; const R = 0.02 + k * (vortex ? 0.3 : 0.25); put(RIPPLE, r.x, r.y, 0, R, (1 - k) * 0.9 * r.k, 4, 0, (3 + 6 * I) / PAGE / R, 0, 0, 64); } }
      aB.needsUpdate = true; strip.instanceCount = m; stats.segments = segs; const u = mCell.uniforms; u.uT.value = T; u.uI.value = I; u.uTall.value = deep ? 0.5 : TALL; u.uDeep.value = deep ? 1 : 0; u.uSkip.value = lean; const A = u.uAt.value; A[0] = C.harmo; A[1] = C.fly; A[2] = C.flake; A[3] = deep ? C.tree2 : C.tree;
      u.uOver.value = deep ? 0 : 1 - (vortex ? sm(0.84, 0.92, I) : sm(0.66, 0.78, I)); u.uPx.value = B.cell.width; return m;
    }
    /** Fractal's coiled wave, seven waves in one another. The sines run on by turning a pointer, two multiplications a step, instead of eighteen hundred calls. */
    function coil(T = view.time, whirl = view.whirl, rot = view.turnt) {
      const zoom = mod(T / PER + whirl * 0.05, 1), ds = REACH / ARM * 1.6, k7 = Math.exp(-down * 4) * 0.15; sum.fill(0); let lv = 0;
      for (let k = 0; k < 7; k++) {
        const p = k + zoom, g = Math.exp(-(((p - 3) / 1.6) ** 2)) * Math.pow(0.62, p), r = k % 4, l = r === 0 ? 2 : r === 1 ? 3 : r === 2 ? 1 : 0, amp = g * (1 + 0.7 * Math.exp(-7 * f4[l])), ph = i4[l] * (r === 0 ? 1.3 : r === 1 ? 1.7 : r === 2 ? 1.1 : 0.9) + k * 1.7, d = Math.pow(2, p) * ds, cd = Math.cos(d), sd = Math.sin(d); let si = Math.sin(ph), co = Math.cos(ph);
        for (let i = 0; i <= ARM; i++) { sum[i] += amp * si; const c = co * cd - si * sd; si = si * cd + co * sd; co = c; }
        if (k === 0 || k === 2 || k === 4 || k === 6) { const o_ = lv * (ARM + 1), q = lv === 3 ? 1.4 : 0.4; for (let i = 0; i <= ARM; i++) W[o_ + i] = (sum[i] * 0.9 + k7 * Math.sin(Math.floor(i / ARM * 255) * 0.31 + T * 6) * q) * 0.24; lv++; }
      }
      wave.needsUpdate = true; const u = mArms.uniforms; u.uI.value = I; u.uE.value = K.edge; u.uArms.value = N; u.uBase.value = whirl * 0.7 + rot; u.uGo.value = -zoom * Math.LN2 / FALL; u.uOver.value = 1 - sm(0.78, 0.86, I); arms.instanceCount = threads.instanceCount = N * 4;
    }
    function glass_(to, lean) {
      // 🖼️ one's own picture instead of the glass: it lies in the cell at its own sharpness, drifts there, and turns against the mirrors. A tap or a shake gives it a push
      if (pic) { const u = mOwn.uniforms, a = -0.6 * rot - 0.15 * whirl + 0.3 * Math.sin(T * 0.04) + picA, A = pic.w / Math.max(1, pic.h), k = 1 / 0.9; u.tPic.value = pic.tex; u.uM.value.set(0.5 + 0.18 * Math.cos(T * 0.07), 0.18 + 0.12 * Math.sin(T * 0.093), A > 1 ? k / A : k, A > 1 ? k : k * A); u.uBy.value.set(Math.cos(a), Math.sin(a), 0.92, 0);
        const w = mTame.uniforms, t = performance.now() / 1000, gone = clamp(t - pic.at, 0, 0.1), into = pic.b; pic.at = t; w.tPic.value = pic.tex; w.tWas.value = pic.a.texture; w.uK.value = 1 - Math.exp(-gone / 0.3); w.uMax.value = gone * 0.6; pass(full, mTame, into); pic.b = pic.a; pic.a = into; u.tTame.value = into.texture; pass(full, mOwn, to); return; }
      const m = lay_(lean); mCell.uniforms.uPx.value = to.width; if (m) pass(strip, mCell, to, true); else { renderer.setRenderTarget(to); renderer.clear(true, true, false); } }
    function paint(px, sub, soft) { const lean = inside() && (level() < 2 || px < 320) || px < 256 ? 2 : 1; fit(B, px, deep, K.edge, false); glass_(B.cell, lean); trail(px, sub, soft, B.cell, 0, true); }
    /** Where the four rings of mirrors stand, `on` seconds after the last tick, and how far each of them has just jumped open. */
    function bend(on, soft) { const r = rot + (own > 0 ? 0 : rotV * on); if (vortex) { const t = T + on * goes, step_ = TAU / N * (soft ? 0.3 : 1); for (let b = 0; b < 4; b++) { const p = t / CYC * LAYERS[b], i = Math.floor(p), f = p - i; g4[b] = f; ang[b] = r + whirl + on * whirls + step_ * (i + (soft ? sm(0, 1, f) : clamp(back(clamp(f * 2.4)), 0, 1.15))); } } else { ang[0] = led + (r - led) / 4; ang[1] = led + (r - led) / 2; ang[2] = ang[3] = r; } return r; }
    /** What one tick does to what is there already: how much of it stays, how far it grows and turns. */
    function wind(u, soft) {
      if (vortex) { const e4 = pop(4), dn = Math.exp(-down * 9); u.uFb.value = (soft ? 0.5 : 0.66) + 0.11 * I; u.uScr.value = sm(0.76, 0.84, I); u.uBg.value.set((7 + 12 * I) / 255, (6 + 3 * I) / 255, (11 + 14 * I) / 255); u.uZoom.value = soft ? 1 : (1.006 + 0.014 * I + 0.03 * dn * (0.4 + V) + 0.012 * e4) * (1 - rel * 0.004); u.uTwist.value = soft ? 0 : (0.004 + 0.05 * V * V + 0.02 * dn * V) * (1 - rel * 2.6); u.uTurn.value = soft ? 0 : 0.002; }
      else { const v = own > 0 ? speed : rotV; u.uFb.value = (soft ? 0.5 : 0.68) + 0.14 * I; u.uScr.value = sm(0.54, 0.66, I); u.uBg.value.set((7 + 10 * I) / 255, (6 + 3 * I) / 255, (11 + 12 * I) / 255); u.uZoom.value = soft ? 1 : 1.006 + 0.012 * I + Math.min(4, Math.abs(v)) * 0.004; u.uTurn.value = soft ? 0 : 0.0025 + clamp(v, -4, 4) * 0.01; }
      if (pic) u.uScr.value = 0;      // light upon light is for thin lines. A photo would go white
    }
    /** The trails go on by `sub` ticks, and whoever shows the finished picture (`whole`) gets a new one. */
    function trail(px, sub, soft, glass, lod, whole, far = null) {
      const prev = B.flip ? B.b : B.a, to = B.flip ? B.a : B.b; B.flip ^= 1;
      if (deep) {
        const u = mTunnel.uniforms, head = inside(), few = far ? far[1] : head ? (level() < 2 ? 24 : 32) : 56, nn = N + (N1 - N) * sm(0, 1, fade); u.tPrev.value = prev.texture; u.uTime.value = T; u.uI.value = I; u.uRot.value = rot + led; u.uN.value = nn; u.uFly.value = fly % 600; u.uFb.value = (soft ? 0.5 : 0.6) + 0.2 * I; u.uZoom.value = soft ? 0 : 0.006 + 0.02 * I + 0.02 * hold; u.uSteps.value = few; u.uGain.value = head ? 56 / few * 0.8 : 1; u.uFar.value = head ? 1.05 : 0.85; u.uJit.value = head ? 0.05 : 0; u.uRim.value = head ? 0.262 : 1; pass(full, mTunnel, to); look(to, sub, soft); if (!whole) return;
        const v = mDeep.uniforms; v.tEye.value = B.e1.texture; v.tPrev.value = to.texture; v.tCell.value = glass.texture; dive_(v, 0, B.out.width, glass.width); pass(full, mDeep, B.out); return;
      }
      const M = vortex ? mVortex : mSwirl, u = M.uniforms; u.tPrev.value = prev.texture; u.tCell.value = glass.texture; u.uLod.value = lod; bend(0, soft); wind(u, soft); u.uE.value = K.edge; u.uPx.value = px / (2 * K.edge); u.uSub.value = sub; u.uN0.value = N; u.uN1.value = N1; u.uFade.value = fade < 1 ? fade : 0;
      if (vortex) {
        const dn = Math.exp(-down * 9); for (let b = 0; b < 4; b++) if (fresh || Math.abs(ang[b] - ang0[b]) > 1.6) ang0[b] = ang[b];
        u.uOrb.value.set(0.98 * (0.38 * (1 - V) + 0.5 * rel), T * (0.4 + 0.8 * V) % TAU, soft ? 0 : 0.98 * (0.16 + 0.14 * V), -(0.05 + 0.1 * V) * (1 - rel)); if (id === 'fractal') u.uNest.value.set(soft ? 0.06 : 0.1 + 0.14 * V + 0.05 * dn, soft ? 0 : -whirl * 0.5 + u.uTwist.value * 4, soft ? 0 : whirl * 0.25); else u.uNest.value.set(0, 0, 0);
        for (let b = 0; b < 4; b++) { const e = Math.exp(-7 * f4[b]), c = LCOL[b], a = soft ? 0 : [0.03, 0.045, 0.06, 0.07][b] * swell(LAYERS[b]) * (0.4 + 0.6 * V) / 255; u.uPop.value.setComponent(b, soft ? 1 : 1 + 0.06 * e); u.uFlash.value[b].set(mix(HUSH[c][0], NEON[c][0], I) * a, mix(HUSH[c][1], NEON[c][1], I) * a, mix(HUSH[c][2], NEON[c][2], I) * a); }
        const all = soft ? 0 : 0.010 * swell(4) * (i4[2] % 4 === 0 ? 1 : 0) * (0.3 + V) / 255, wh = soft || !rel ? 0 : 0.10 * Math.exp(-(mod(T, PER) / PER - 0.83) * 60) * rel; u.uAll.value.set(mix(239, 190, I) * all + wh, mix(231, 255, I) * all + wh * 0.98, mix(218, 120, I) * all + wh * 0.94);
      } else if (fresh) ang0.set(ang);
      for (let b = 0; b < 4; b++) { u.uAng.value.setComponent(b, ang[b]); u.uAng0.value.setComponent(b, ang0[b]); } ang0.set(ang); pass(full, M, to); if (id === 'fractal') { coil(); mArms.uniforms.uPx.value = px / (2 * K.edge); mArms.uniforms.uGain.value = sub; pass(arms, mArms, to); } look(to, sub, soft); if (!whole) return; mShow.uniforms.tPrev.value = to.texture; mShow.uniforms.tEye.value = B.e1.texture; mShow.uniforms.uRich.value = vortex ? 1.28 : 1;      /* what is evened out loses a little colour: here it comes back */ pass(full, mShow, B.out);
    }
    /** Deep's rings, `on` seconds after the last tick: into the picture, or straight before the eye. */
    function dive_(v, on, px, wide) { const r = rot + (own > 0 ? 0 : rotV * on); v.uTime.value = T; v.uI.value = I; v.uRot.value = r - led; v.uLed.value = led; v.uN.value = N + (N1 - N) * sm(0, 1, fade); v.uDive.value = dive + on * dives; v.uPx.value = px; v.uCell.value = wide; for (let i = 0; i < 4; i++) v.uRip.value[i].set(rip[i].x, rip[i].y, rip[i].t, T - rip[i].t < 3 ? rip[i].k : 0); }
    /** 👁️ One picture of the headset with this one before the eye. Time goes on in every one of them. The cell is painted in one, the trails in another: a frame that has both is the one that comes too late. -> was anything painted */
    function near_(dt, G, px, bare, skip) {
      const soft = calm(), w = G.cell[deep ? 1 : 0], first = !nr.on || big.of !== view; if (first) { nr.on = true; nr.acc = 1; nr.sub = 0; nr.tc = nr.tf = 9; big.of = view; } nr.acc += dt * 60; const k = Math.min(6, Math.floor(nr.acc)); nr.acc = Math.min(0.999, nr.acc - k); for (let i = 0; i < k; i++) tick(soft); nr.sub += k; clink(); fashion(); nr.tc += dt; nr.tf += dt;
      const per = 1 / G.hz - dt * 0.5, size_ = first || big.w !== w || big.deep !== deep, c = size_ ? 99 : nr.tc - per, f = nr.sub > 0 ? nr.tf - per : -1; let did = false; if (size_ || !skip && (c >= 0 || f >= 0)) { did = true; quietly(() => { if (c >= 0 && c >= f) { cut(w, deep); glass_(big.cell, 1); nr.tc = 0; } else { const s = deep ? G.far[0] : G.back; fit(B, s, deep, K.edge, true); trail(s, clamp(nr.sub, 1, 3), soft, big.cell, deep ? 0 : Math.max(0, Math.log2(big.w * 2 * K.edge / s) - 0.2), !bare, G.far); nr.sub = 0; nr.tf = 0; fresh = false; view.run++; } }); }
      // and what the eye sees of it now
      const on = nr.acc * TICK, r = bend(on, soft), now = (B.flip ? B.b : B.a).texture; eyeU.tEye.value = B.e1.texture; eyeU.uRich.value = vortex ? 1.28 : 1; sheets[0].visible = !deep; sheets[1].visible = id === 'fractal'; sheets[2].visible = deep;
      if (deep) { const v = nDeep.uniforms; v.tPrev.value = now; v.tCell.value = big.cell.texture; v.uWide.value = B.a.width; dive_(v, on, px * 2, big.w); return did; }
      const u = nFold.uniforms, n_ = nr.sub + nr.acc; u.tPrev.value = now; u.tCell.value = big.cell.texture; u.uE.value = K.edge; u.uPx.value = px / K.edge; u.uN0.value = N; u.uN1.value = N1; u.uFade.value = fade < 1 ? fade : 0; wind(u, soft); u.uZoom.value = Math.pow(u.uZoom.value, n_); u.uTurn.value *= n_; u.uTwist.value = vortex ? u.uTwist.value * n_ : 0; if (vortex) u.uRad.value.set(0.2, 0.42, 0.68, 9); else u.uRad.value.set(0.3, 0.62, 9, 9);
      for (let b = 0; b < 4; b++) { u.uAng.value.setComponent(b, ang[b]); u.uPop.value.setComponent(b, vortex && !soft ? 1 + 0.06 * Math.exp(-7 * g4[b]) : 1); }
      if (id === 'fractal') { coil(T + on * goes, whirl + on * whirls, r); const a = nArms.uniforms, m = mArms.uniforms; for (const k of ['uI', 'uE', 'uArms', 'uBase', 'uGo', 'uOver']) a[k].value = m[k].value; a.uPx.value = px / K.edge; } return did;
    }
    /** The coarse map of light goes one step on. e1 is the new one. */
    function look(to, sub, soft) { const e = B.e1, f = B.e0, u = mEye.uniforms, dt = sub * TICK; B.e0 = e; B.e1 = f; u.tPrev.value = to.texture; u.tEye.value = e.texture; u.uK.value = 1 - Math.exp(-dt / (soft ? 0.4 : EASE.lag) / EASE.on); u.uMax.value = EASE.slew * dt / EASE.on; pass(full, mEye, f); }

    // ---- what goes on every fifteen degrees, and at every whole turn ----
    function clink() { const g = Math.floor(rot / (TAU / 24)); if (g !== glass) { const dir = g > glass ? -1 : 1; glass = g; if (own > 0 || Math.abs(rotV) > 0.4) tell('turn', { kind: 'glass', dir, v: Math.abs(own > 0 ? speed : rotV) }); } const r = Math.floor(rot / TAU); if (r !== lastRound) { lastRound = r; if (!vortex) tell('turn', { kind: 'round', dir: 1, v: 0, hz: mod(r, 2) ? [622.25, 587.33] : [587.33, 440] }); } }
    function fashion() { if (vortex) return; let d = 0; for (let f = 1; f < NF; f++) if (w[f] > w[d]) d = f; if (d !== lastDom && w[d] > 0.2) { const first = lastDom < 0; lastDom = d; if (!first) tell('change', { what: 'motif', hz: TUNE[K.fams[d]].map((k) => PENTA[k + 2]), gap: 0.32 }); } }

    const view = {
      id, get seed() { return seed; }, get tex() { return B.out.texture; }, get rot() { return -rot; }, set rot(v) { if (Number.isFinite(v)) { rot = -v; aim = null; } }, get spin() { return -rotV; }, set spin(v) { if (Number.isFinite(v)) { rotV = -clamp(v, -5, 5); own = 0; } },
      /** { tex, w, h }: that picture is its glass from now on. null: its own again. Only for the three that fold */
      glass(o_) { if (deep || dead) return false; if (pic) { pic.a.dispose(); pic.b.dispose(); } pic = o_ && o_.tex ? { tex: o_.tex, w: o_.w, h: o_.h, a: target(64, 32), b: target(64, 32), at: 0 } : null; if (pic) quietly(() => { renderer.setClearColor(0x404040, 1); renderer.setRenderTarget(pic.a); renderer.clear(true, false, false); }); picA = picTo = 0; nr.tc = 9; return true; }, get own() { return !!pic; },
      get time() { return T; }, get whirl() { return whirl; }, get turnt() { return rot; }, bare: false, _near: near_, _far() { nr.on = false; },
      get bright() { return I; }, get vortex() { return V; }, get alive() { return wantPx > 0; }, get px() { return B.px; }, get mirrors() { return N; }, get motifs() { return n; },
      turn(d) { if (!Number.isFinite(d) || dead) return; d = clamp(d, -TAU, TAU); rot -= d; led -= d; at_ -= d; own = 0.3; aim = null; rotV = 0; },
      tap(u, v, k = 1) {
        if (!Number.isFinite(u + v) || dead) return; if (pic) picTo += Math.random() < 0.5 ? -0.5 : 0.5; k = clamp(Number.isFinite(k) ? k : 1, 0.1, 2); u = clamp(u); v = clamp(v); let hz; const r_ = rip[ripN++ % RIPS];
        if (deep) { const x = u - 0.5, y = v - 0.5; r_.x = x; r_.y = y; r_.t = T; r_.k = Math.min(1, k); weigh(); const f = draw(); for (let i = 0; i < 3; i++) spawn(i ? draw() : f, rnd() * 512, rnd() * 256, true); const b = Math.floor(clamp(10 - Math.hypot(x, y) * 14, 0, 9)); hz = [PENTA[b], PENTA[b + 2], PENTA[b + 4]]; tell('drop', { u, v, s: k, hz, gap: 0.06, long: 2.6, bell: PENTA[b] / 2 }); return; }
        const X_ = (u * 2 - 1) * K.edge, Y = (1 - v * 2) * K.edge, r = Math.min(0.95, Math.hypot(X_, Y)), wa = PI / N; let a = mod(Math.atan2(Y, X_) - (vortex ? rot + whirl : r < 0.3 ? led + (rot - led) / 4 : r < 0.62 ? led + (rot - led) / 2 : rot), 2 * wa); if (a > wa) a = 2 * wa - a; if (!vortex) a = a / wa * Math.min(wa, PI / Math.max(N, N1) * 0.95); const x = Math.cos(a) * r, y = Math.sin(a) * r;
        if (vortex) { for (let i = 0; i < 4; i++) { const l = LAYERS[i], f = ride(l), jx = (rnd() - 0.5) * 0.05, jy = (rnd() - 0.5) * 0.05; spawn(f, x + jx, y + jy, true, l); } } else { weigh(); const f = draw(); for (let i = 0; i < 3; i++) { const g = i ? draw() : f, jx = (rnd() - 0.5) * 0.05, jy = (rnd() - 0.5) * 0.05; spawn(g, x + jx, y + jy, true); } }
        r_.x = x; r_.y = y; r_.t = T; r_.k = Math.min(1, k); if (vortex) tell('drop', { u, v, s: k, hz: TOMS, gap: CYC / 14, long: 0.35, bell: 587.33 }); else { const b = Math.floor(clamp(10 - r * 10, 0, 9)); tell('drop', { u, v, s: k, hz: [PENTA[b], PENTA[b + 2], PENTA[b + 4]], gap: 0.06, long: 2.6, bell: PENTA[b] / 2 }); }
      },
      /** The whole cell jumps, and some of the pieces are others afterwards. */
      shake(a = 1) { if (dead) return; a = clamp(Number.isFinite(a) ? a : 1); if (pic) picTo += (Math.random() < 0.5 ? -2 : 2) * a; const j = deep ? 160 : 0.9; for (let i = 0; i < n; i++) { X.vx[i] += (rnd() - 0.5) * j * a; X.vy[i] += (rnd() - 0.5) * j * a; X.spv[i] = clamp(X.spv[i] + (rnd() - 0.5) * 5 * a, -4, 4); if (rnd() < 0.3 * a) X.life[i] = Math.max(X.life[i], X.max[i] - 1.2); } for (let i = 0; i < 5 * a; i++) { if (vortex) { const l = LAYERS[i % 4]; spawn(ride(l), null, null, false, l); } else { weigh(); spawn(draw()); } } tell('turn', { kind: 'glass', dir: 1, v: 3 * a }); },
      press(k) { press_ = clamp(Number.isFinite(k) ? k : 0); },
      want(px, hz = 30, near = false) { px = Number.isFinite(px) ? clamp(px, 0, 1024) : 0; hz = Number.isFinite(hz) ? clamp(hz, 0, 60) : 30; if (!asked) { asked = true; askPx = askHz = 0; askNear = false; } if (px > 0 && hz > 0) { if (near) askNear = true; askPx = Math.max(askPx, px); askHz = Math.max(askHz, hz); } },
      follow(pos) { if (!Number.isFinite(pos)) { beatPos = beatWas = NaN; beatRate = 1; return; } beatPos = pos; },
      /** All of it in about a thousand letters: whoever gets it sees the same glass at the same place. */
      state() { const b = new Uint8Array(n * EACH); for (let i = 0; i < n; i++) { const q = i * EACH, D = deep ? 1 / 512 : 1, two = (k, v) => { const z = Math.round(clamp(v) * 65535); b[q + k] = z >> 8; b[q + k + 1] = z & 255; }; b[q] = X.f[i] | X.ci[i] << 4; b[q + 1] = X.k1[i] | X.k2[i] << 4; two(2, X.x[i] * D); two(4, X.y[i] * D); two(6, mod(X.sp[i], TAU) / TAU); b[q + 8] = Math.round(X.sz[i] * D / 0.14 * 255); b[q + 9] = Math.round((X.w[i] - 0.5) / 1.2 * 255); b[q + 10] = Math.round(X.ph[i] / TAU * 255); two(11, X.life[i] / 64); b[q + 13] = Math.round(X.max[i] * 4); b[q + 14] = X.lay[i]; b[q + 15] = pace(X.vx[i], deep ? 90 : 0.6); b[q + 16] = pace(X.vy[i], deep ? 90 : 0.6); b[q + 17] = pace(X.spv[i], 4); } let m = ''; for (let i = 0; i < b.length; i++) m += String.fromCharCode(b[i]); const r = (x, k = 1e4) => Math.round(x * k) / k; return { v: 1, id, seed, t: r(T), r: r(-rot), l: r(-led), s: r(-rotV, 1e3), n: N, o: N1, i: r(timer, 1e3), k: r(fade, 1e3), q: s, w: r(whirl), d: r(dive), f: r(fly % 600), h: r(touchI, 1e2), m: btoa(m) }; },
      /** From somebody else, over the network: nothing in it is believed. A small turn is followed softly, a new cell is there at once. late: so many seconds ago it was like that. They are made up for here, tick by tick, as they went by over there. */
      set(o_, late = 0) {
        if (!o_ || typeof o_ !== 'object' || dead) return false; const r = num(o_.r, -1e5, 1e5, null); if (r !== null) { aimL = -num(o_.l, -1e5, 1e5, -led); if (Math.abs(-r - rot) > TAU) { rot = -r; led = aimL; aim = null; } else aim = -r; own = 0; } rotV = -num(o_.s, -5, 5, -rotV); if (o_.id !== undefined && o_.id !== id) return false;
        const t = num(o_.t, 0, 1e7, null); if (t !== null) { const far = Math.abs(t - T) > 0.15; for (const q of rip) if (far) { if (q.t > t) q.t = -99; } else q.t += t - T; T = t; if (far) { cyc = Math.floor(T / CYC); fresh = true; } if (vortex) for (let b = 0; b < 4; b++) i4[b] = Math.floor(T / CYC * LAYERS[b]); } if ([6, 8, 10, 12].includes(o_.n)) { const to = [6, 8, 10, 12].includes(o_.o) ? o_.o : o_.n; if (o_.n !== N || to !== N1) { N = o_.n; N1 = to; } fade = num(o_.k, 0, 1, 1); if (fade >= 1) N = N1; } timer = Math.round(num(o_.i, 0, 60, timer) * 60) / 60; whirl = num(o_.w, -1e6, 1e6, whirl); dive = num(o_.d, 0, 1e6, dive); fly = num(o_.f, 0, 600, fly); touchI = num(o_.h, 0, 1, touchI); lastRing = Math.floor(dive); if (Number.isInteger(o_.q) && o_.q > 0 && o_.q < 2147483647) s = o_.q;
        if (typeof o_.m === 'string' && o_.m.length <= Math.ceil(MOST * EACH / 3) * 4) { let m; try { m = atob(o_.m); } catch { return false; } if (m.length % EACH) return false; const c = m.length / EACH, D = deep ? 512 : 1; n = 0;
          for (let i = 0; i < c; i++) { const g = (k) => m.charCodeAt(i * EACH + k), two = (k) => (g(k) << 8 | g(k + 1)) / 65535, f = g(0) & 15; if (f >= NF) continue; const j = n++; X.f[j] = f; X.ci[j] = Math.min(4, g(0) >> 4); X.k1[j] = clamp(g(1) & 15, 1, 4); X.k2[j] = clamp(g(1) >> 4, 1, 4); X.x[j] = two(2) * D; X.y[j] = two(4) * D; X.vx[j] = paced(g(15), deep ? 90 : 0.6); X.vy[j] = paced(g(16), deep ? 90 : 0.6); X.sp[j] = two(6) * TAU; X.sz[j] = Math.max(0.01, g(8) / 255 * 0.14) * D; X.w[j] = 0.5 + g(9) / 255 * 1.2; X.ph[j] = g(10) / 255 * TAU; X.life[j] = Math.round(two(11) * 64 * 60) / 60; X.max[j] = g(13) / 4; const l = g(14) & 15; X.lay[j] = vortex && LAYERS.includes(l) ? l : 0; X.spv[j] = paced(g(17), 4); } }
        late = Math.round(clamp(Number.isFinite(late) ? late : 0, 0, 30) * 60); if (late > 1) { if (beatPos === beatPos) beatPos -= late * TICK * beatRate * 2; view._drift(late); fresh = false; }      /* half a minute at the most: older than that nothing is, as long as anybody is there */ return true;
      },
      on(e, cb) { const l = ears[e]; if (!l || typeof cb !== 'function') return () => {}; l.push(cb); return () => { const i = l.indexOf(cb); if (i >= 0) l.splice(i, 1); }; },
      close() { const i = views.indexOf(view); if (i < 0) return; if (pic) view.glass(null); views.splice(i, 1); for (const e in ears) ears[e].length = 0; wipe(B); if (spare.length < 2) spare.push(B); else scrap(B); wantPx = askPx = 0; if (big.of === view) big.of = null; },
      // ---- for step() below ----
      _wish() { if (asked) { wantPx = askPx; wantHz = askHz; wantNear = askNear; asked = false; } return wantPx > 0 ? wantPx * wantHz : 0; }, wait: 0, run: 0, due: 0,
      _speed(dt) { speed = mix(speed, clamp(-at_ / Math.max(dt, 1e-3), -12, 12), 0.3); at_ = 0; if (beatPos === beatPos) { if (beatWas === beatWas && dt > 0) beatRate = mix(beatRate, clamp((beatPos - beatWas) / dt / 2, 0.3, 1.6), 0.1); beatWas = beatPos; } },
      get hz() { return wantHz; }, get near() { return wantNear; }, keep: false, gone: 0,
      /** Time goes by, unseen. */
      _drift(k) { const soft = calm(); mute_ = true; for (let i = 0; i < k; i++) tick(soft); mute_ = false; fresh = true; lastRound = Math.floor(rot / TAU); glass = Math.floor(rot / (TAU / 24)); }, get wish() { return wantPx; }, _paint(px, ticks) { const soft = calm(); for (let i = 0; i < ticks; i++) tick(soft); clink(); fashion(); const now_ = B.px, down_ = px < now_; if (down_ && ++less < 60) px = now_; else less = 0; paint(px, clamp(ticks, 1, 3), soft); fresh = false; view.run++; }, _drop() { scrap(B); },
    };
    let at_ = 0; begin(); return view;
  }

  // ═════════════════════════════════════════════════════════════ 🕰️ whose turn it is ═══
  /** The page's ladder says how large and how often: smaller first, then slower. -> a size from a short list, or every step of somebody's head would make a new one */
  const SIZES = [192, 256, 320, 384, 512, 640, 768, 1024];
  function limits() { const l = level(); if (inside()) return l >= 5 ? [768, 36] : l >= 4 ? [640, 36] : l >= 3 ? [512, 36] : l === 2 ? [384, 36] : l === 1 ? [320, 30] : [256, 24]; return l >= 6 ? [1024, 60] : l >= 5 ? [768, 60] : l >= 3 ? [640, 60] : l >= 1 ? [512, 36] : [384, 30]; }
  const size = (px, top) => { for (const s of SIZES) if (s >= px * 0.9 || s >= top) return Math.min(s, top); return top; };
  /** The cell before the eye gets its size. */
  function cut(w, deep) { if (!big.cell) big.cell = target(w, w, { samples: 4, depthBuffer: true, resolveDepthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); big.w = w; big.deep = deep; big.cell.setSize(w, deep ? w >> 1 : Math.round(w * TALL)); }
  /** One was taken in the hand: what it will need before the eye is made now, while it is still on its way. */
  function ready(id) { if (dead || !KIND[id] || !inside()) return; cut(NEAR[pace_.tier].cell[id === 'deep' ? 1 : 0], id === 'deep'); big.of = null; if (renderer.initRenderTarget) quietly(() => renderer.initRenderTarget(big.cell)); }
  /** Nobody holds one any more: that room is given back. */
  function rest() { if (big.cell) big.cell.dispose(); big.cell = null; big.of = null; big.w = 0; }
  /** How many of the eye's pixels lie between the middle of the picture and its rim. */
  function reach() { const c = renderer.xr.getCamera && renderer.xr.getCamera(), l = c && c.cameras && c.cameras[0], h = l && l.viewport ? l.viewport.w : 0; return h > 0 ? l.projectionMatrix.elements[5] * h / 2 * eyeU.uHalf.value / eyeU.uDist.value : 513; }
  function step(dt, t) {
    if (dead || !views.length) { cost *= 0.98; looks = false; if (eye.on) eye.hide(); return; } const t0 = performance.now(), many = inside() ? 2 : 4, plain = limits(), fast = (v) => Math.min(plain[1], v.hz); dt = clamp(dt || 0, 0, 0.1); let on = 0, before = null, did = false;
    for (const v of views) { v.due = v._wish(); v._speed(dt); if (v.due > 0 && v.near && inside() && eye.of === v) { before = v; v.due = 0; v.wait = 0; v.gone = 0; } else { v._far(); if (v.due > 0) on++; } }
    { const bare = !!before && before.bare; if (bare && !looks) pace_.look(); looks = bare; } if (before) { if (before.bare) pace_.step(dt); if (before._near(dt, NEAR[Math.min(pace_.tier, pace_.top())], reach(), before.bare, !!kit.filmTurn)) { stats.renders++; did = kit.painted = true; } kit.filmTurn = false; eye.on = true; } else if (eye.on) eye.hide();
    if (on && !did) {
      if (on > many) { const l = views.map((v) => v.due).sort((a, b) => b - a)[many - 1]; let k = 0; for (const v of views) if (v.due < l || v.due > 0 && ++k > many) v.due = 0; }      // too many at once: the ones looked at least hold still
      let left = inside() ? kit.filmTurn ? 0 : 1 : 4; kit.filmTurn = false; for (const v of views) if (v.due > 0) v.wait += dt; else v.wait = Math.min(v.wait, 0.05);
      while (left-- > 0) { let best = null, late = 0; for (const v of views) if (v.due > 0) { const l = (v.wait + dt * 0.5) * fast(v); if (!v.run) { best = v; late = 1e9; } else if (l >= 1 && l > late) { late = l; best = v; } } if (!best) break; let n = Math.min(6, Math.floor(best.wait * 60 + 0.25)); if (n < 1) { if (best.run) break; n = 1; } best.wait = Math.max(0, Math.min(0.02, best.wait - n / 60)); quietly(() => best._paint(size(best.wish, plain[0]), n)); best.due = 0; best.gone = 0; stats.renders++; kit.painted = true;      /* js/cinema.js asks for it: one of the two in a frame, in turn */ }
    }
    for (const v of views) if (v.keep && v !== before && !(v._wish() > 0)) { v.gone += dt * 60; const k = Math.min(12, Math.floor(v.gone)); if (k > 0) { v.gone = Math.min(60, v.gone - k); v._drift(k); } }
    const ms = performance.now() - t0; cost += (ms - cost) * 0.05; if (ms > api.worst) api.worst = ms;
  }

  /** Every shader is made and drawn with once, as small as a stamp, with a breath between two: a chip finishes a program only when it is used, and that must not happen while somebody lifts a kaleidoscope to the eye. */
  async function warm() {
    const nap = () => new Promise((r) => setTimeout(r, 20)), t = target(8, 8), old = scene.children.slice(); if (renderer.compileAsync) try { const all = mats.map((m) => { const q = new THREE.Mesh(m === mCell ? strip : m === mArms ? arms : full, m); q.frustumCulled = false; scene.add(q); return q; }); const p = renderer.compileAsync(scene, camera); for (const q of all) scene.remove(q); await Promise.race([p, new Promise((r) => setTimeout(r, 4000))]); } catch (e) { console.warn('[optics]', e.message); } scene.children.length = 0; scene.add(...old);
    for (const id of Object.keys(KIND)) { if (dead) break; const v = makeView(id, 0, { t: 20 }); quietly(() => v._paint(192, 2)); wipeInto(v); await nap(); } mOwn.uniforms.tPic.value = mOwn.uniforms.tTame.value = mTame.uniforms.tPic.value = mTame.uniforms.tWas.value = curve; quietly(() => { pass(full, mTame, t); pass(full, mOwn, t); }); t.dispose();
  }
  const wipeInto = (v) => { views.push(v); v.close(); };

  /** What js/scopes.js puts before the eye. place: where the bowl stands. of: whose picture. iris: how far it is open. solid: it is wholly open. Then it is drawn before all but the sky, which looks at no depth, and stands before everything in the depth, and of all that lies behind it not one pixel is shaded. Until then it is drawn last, over the room. */
  const eye = { group: eyeGroup, sheets, U: eyeU, of: null, on: false,
    place(mid, dir, x3, dist, rad) { eyeU.uMid.value.copy(mid); eyeU.uDir.value.copy(dir); eyeU.uX3.value.copy(x3); eyeU.uDist.value = dist; eyeU.uHalf.value = rad; },
    show(view, iris, solid, own) { eye.of = view; view.bare = solid; eyeU.uIris.value = iris; eyeU.uOwn.value.copy(own); eyeU.uFlat.value = solid ? 1 : 0; for (let i = 0; i < 3; i++) { const q = sheets[i], m = q.material; m.depthTest = solid && i !== 1; m.depthWrite = solid && i !== 1; q.renderOrder = (solid ? -10 : 100.5) + (i === 1 ? 0.2 : 0); } },
    hide() { eye.of = null; eye.on = false; for (const q of sheets) q.visible = false; } };
  const api = {
    kinds, views, step, warm, eye, ready, rest, pace: pace_, /** how many of an eye's pixels the picture before it is wide */ get across() { return Math.round(2 * reach()); }, worst: 0, get cost() { return cost; }, bench: { EASE, stats, spare, mats, curves: C, KIND },
    open(id, seed, o = {}) { if (dead || !KIND[id]) return null; const v = makeView(id, seed ?? 1 + Math.floor(Math.random() * 2147483000), o || {}); views.push(v); return v; },
    free() { while (views.length) views[0].close(); for (const b of spare) scrap(b); spare.length = 0; for (const m of [...mats, nFold, nArms, nDeep]) m.dispose(); rest(); eyeGroup.removeFromParent(); for (const g of [strip, full, arms, threads, disc]) g.dispose(); curve.dispose(); wave.dispose(); dead = true; },
  };
  return api;
}
