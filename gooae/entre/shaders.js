// The Long Melt: shaders. All simulation space is y-up; x is scaled by aspect so 1 unit = screen height.
const GLSL = {};
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
`;
const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;
GLSL.quadVS = HEAD + `in vec2 p; void main(){ gl_Position=vec4(p*2.-1.,0.,1.); }`;

// ---------- L1 void: nebula, stars ----------
GLSL.bgFS = HEAD + NOISE + `
uniform vec2 uRes; uniform float uT; uniform vec3 uA,uB; uniform float uDeep; uniform vec2 uCore; out vec4 o;
float stars(vec2 q,float d){ vec2 i=floor(q),f=fract(q)-.5; float h=hash(i); if(h<d) return 0.; vec2 c=(vec2(hash(i+3.),hash(i+9.))-.5)*.7; float r=length(f-c);
  return smoothstep(.09,.0,r)*(.45+.55*sin(uT*(1.+h*3.)+h*40.)); }
void main(){ vec2 u=gl_FragCoord.xy/uRes, q=(u-.5)*vec2(uRes.x/uRes.y,1.);
  vec2 c=(uCore-.5)*vec2(uRes.x/uRes.y,1.); float r=length(q-c);
  float n=fbm(q*3.2+vec2(uT*.012,-uT*.02)), m=fbm(q*5.5+n*1.8-uT*.015);
  vec3 col=vec3(.030,.012,.050);
  col+=uA*pow(n,1.7)*1.5; col+=uB*pow(m,2.4)*1.9;
  col*=mix(1.25,.35,smoothstep(.05,.75,r));
  float z=uDeep; // stars rush outward during the dive
  vec2 s=(q-c); float k=fract(z);
  for(int i=0;i<2;i++){ float f=fract(k+float(i)*.5); float sc=mix(46.,12.,f); col+=vec3(1.,.88,.98)*stars(s*sc+float(i)*17.3,.88)*sin(f*3.1416)*.9; }
  o=vec4(col,0.); }`;

// ---------- L2 body: the cutouts ----------
GLSL.sprVS = HEAD + `in vec2 p; uniform vec4 uBox; uniform vec4 uRot; uniform vec2 uView; out vec2 v;
void main(){ vec2 q=(p-.5)*1.24; v=q+.5; vec2 a=vec2(q.x*uRot.z,q.y)*uBox.zw; a=vec2(a.x*uRot.x-a.y*uRot.y,a.x*uRot.y+a.y*uRot.x)+uBox.xy;
  gl_Position=vec4(a.x/uView.x*2.-1.,1.-a.y/uView.y*2.,0.,1.); }`;
GLSL.sprFS = HEAD + `in vec2 v; uniform sampler2D uTex,uMap; uniform int uKind; uniform float uT,uAlpha,uSway,uOpen,uAsp,uDim,uBeat,uSpin; uniform vec3 uPtr,uHot; uniform vec3 uOrb[3]; uniform vec4 uOrbC[3]; uniform vec3 uRel; uniform vec2 uDelta; uniform vec4 uWhirl,uFx; /* uFx: flow (1 map, 2 lake), side feather, eyes, wing flap */ out vec4 o;
vec4 tx(vec2 u){ vec2 e=step(vec2(0.),u)*step(u,vec2(1.)); return texture(uTex,u)*e.x*e.y; }
vec2 sway(vec2 u,float w){ vec2 q=u*vec2(uAsp,1.);
  vec2 d=vec2(sin(q.y*7.+uT*1.1+q.x*3.),cos(q.x*6.-uT*.9+q.y*4.))*.62+vec2(sin(q.y*15.-uT*1.7+q.x*5.),cos(q.x*13.+uT*1.45))*.24;
  vec2 to=(uPtr.xy-u)*vec2(uAsp,1.); float r=length(to); d*=w*.022*uSway; d+=to/(r+.08)*w*.05*uPtr.z*exp(-r*r*3.)*uSway; return d/vec2(uAsp,1.); }
float seg(vec2 p,vec2 a,vec2 b,out float t){ vec2 e=b-a; t=clamp(dot(p-a,e)/dot(e,e),0.,1.); return length(p-a-e*t); }
vec2 rot(vec2 p,float a){ float c=cos(a),s=sin(a); return vec2(p.x*c-p.y*s,p.x*s+p.y*c); }
void main(){ vec2 u=v; vec4 c; vec3 m=vec3(0.);
  if(uKind==4){ // galaxy core: rigid spin plus a slow winding
    vec2 q=u-vec2(.489,.5); float r=length(q); vec2 s=rot(q,uT*.10+.55*sin(uT*.13)*exp(-r*5.))+vec2(.489,.5);
    float k=smoothstep(.47,.16,r); vec3 g=pow(texture(uTex,s).rgb,vec3(1.45))*.86; g+=vec3(1.,.72,.9)*exp(-r*r*260.)*(.22+.2*uBeat);
    o=vec4(g*k*uAlpha,k*uAlpha*(uDim<.5?1.:.35)); return; }
  if(uKind==6){ // the spiral: winds, breathes, and lets go of its corners
    vec2 q=u-vec2(0.5119,0.5109); float r=length(q); vec2 s=vec2(0.5119,0.5109)+rot(q,.30*sin(uT*.23)*exp(-r*5.)*smoothstep(.03,.12,r))*(1.+.012*sin(r*46.-uT*1.6)*uSway);
    m=texture(uMap,clamp(s,0.,1.)).rgb; vec2 to=uPtr.xy-u; s-=to/(length(to)+.15)*m.b*.0085; c=tx(s); c*=smoothstep(.495,.41,r); c.rgb+=c.rgb*m.g*(.15+.2*sin(uT*2.+u.x*31.+u.y*23.)); c.rgb+=vec3(1.,.72,.36)*exp(-r*r*900.)*uBeat*.6; o=vec4(c.rgb*uDim,c.a)*uAlpha; return; }
  if(uKind==3){ // nested rings, each turning its own way
    vec2 q=(u-vec2(.506,.479))*vec2(1.,1./uAsp); float r=length(q);
    float a1=uSpin,a2=-uSpin*1.6,a3=uSpin*2.3,a4=-uSpin*3.;
    vec2 k=vec2(1.,uAsp),z=vec2(.506,.479);
    vec4 A=tx(z+rot(q,a1)*k),B=tx(z+rot(q,a2)*k),C=tx(z+rot(q,a3)*k),D=tx(z+rot(q,a4)*k);
    c=mix(A,B,smoothstep(.292,.284,r)); c=mix(c,C,smoothstep(.150,.144,r)); c=mix(c,D,smoothstep(.068,.064,r)); }
  else { if(uFx.w>0.){ float wy=smoothstep(.66,.44,u.y)*uFx.w; float s1=.5-.5*cos(uT*1.25); float k=1.-(.30*s1+.02)*wy; if(u.x<.30) u.x=.30-(.30-u.x)/k; if(u.x>.665) u.x=.665+(u.x-.665)/k; }
    vec3 m0=texture(uMap,clamp(u,0.,1.)).rgb;
    vec2 d=sway(u,m0.r);
    if(uFx.x>0.){ float f=uFx.x>1.5?smoothstep(.70,.88,u.y)*1.3:m0.b; vec2 q=u; d+=vec2(sin(q.y*21.-uT*1.3+q.x*9.),cos(q.x*17.+uT*1.1+q.y*8.))*.0075*f*uSway; } // rainbow undulation
    { vec2 to=(uPtr.xy-u)*vec2(uAsp,1.); d+=to/(length(to)+.15)*m0.b*uFx.z*vec2(1./uAsp,1.); // irises turn to the finger
      vec2 h=(u-uHot.xy)*vec2(uAsp,1.); float r=length(h); d+=h/vec2(uAsp,1.)*uBeat*uHot.z*.055*exp(-r*r*34.); } // the heart throbs
    vec2 s=u-d; m=texture(uMap,clamp(s,0.,1.)).rgb; c=tx(s);
    if(uKind==8){ // the breath streams, the wave sings, the glyph wheels turn
      float f=m.b; if(f>.01){ vec2 dir=vec2(.16*sin(s.y*24.-uT*1.4),1.)*f*.05; float a=fract(uT*.42),b=fract(a+.5); c=mix(tx(s-dir*a),tx(s-dir*b),abs(a*2.-1.)); c.rgb*=1.+f*(.28+.36*sin(s.y*64.-uT*6.5)+uBeat*uHot.z*.8); }
      float wy=s.y-.4785,win=smoothstep(.15,.23,s.x)*smoothstep(.85,.77,s.x)*smoothstep(.052,.034,abs(wy)); if(win>0.){ float amp=.95+.42*sin(uT*2.3-abs(s.x-.53)*17.)+uPtr.z*.25+uBeat*uHot.z*.4; vec4 k=tx(vec2(s.x,.4785+wy/max(amp,.45))); c=mix(c,vec4(k.rgb*(1.+.35*amp),k.a),win); }
      vec3 G[6]=vec3[6](vec3(.1214,.1024,.1038),vec3(.2351,.6941,.0971),vec3(.1402,.6076,.0662),vec3(.5298,.6782,.1236),vec3(.5298,.8353,.0861),vec3(.1082,.3737,.0497));
      for(int i=0;i<6;i++){ vec2 q=(s-G[i].xy)*vec2(1.,1./uAsp); float r=length(q)/G[i].z; if(r<1.){ vec2 z=G[i].xy+rot(q,uSpin*(i%2==0?2.2:-2.8))*vec2(1.,uAsp); c=mix(c,tx(z)*1.12,smoothstep(1.,.96,r)); } } }
    if(uKind==10){ // the devourer: jaw, and the meal that keeps streaming in
      vec2 k=vec2(uAsp,1.), h=(s-vec2(.562,.448))*k; float r=length(h*vec2(1.,.86)); vec2 q=s-h/k*clamp(uOpen,-.6,1.4)*.36*exp(-r*r*70.); c=tx(q); float f=texture(uMap,q).b;
      if(f>.01){ vec2 to=normalize(vec2(.60,.45)-q+1e-4)*.045, dn=vec2(.01*sin(q.y*30.-uT*2.),.040); vec2 dir=mix(to,dn,smoothstep(.50,.62,q.y))*f; float a=fract(uT*.55),b=fract(a+.5); c=mix(tx(q-dir*a),tx(q-dir*b),abs(a*2.-1.)); c.rgb*=1.+f*.35*sin(length(q-vec2(.6,.45))*70.+uT*7.); }
      c.rgb*=1.-.75*exp(-r*r*900.)*clamp(uOpen,0.,1.); }
    if(uKind==9&&m.b>.04){ float id=floor(m.b*13.+.5)-1.,d=id-mod(uT*2.2,16.)+1.5; c.rgb+=c.rgb*.75*exp(-d*d*.55); } // light walks round the moons
    if(uWhirl.z>0.){ vec2 q=(s-uWhirl.xy)*vec2(1.,uWhirl.w); float r=length(q); if(r<uWhirl.z){ vec2 z=uWhirl.xy+rot(q,uSpin)/vec2(1.,uWhirl.w); c=mix(c,tx(z),smoothstep(uWhirl.z,uWhirl.z*.86,r)); } }
    if(uKind==1){ c*=1.-m.b; // frame without its curtains
      float x=s.x-.5,hw=.213,D=abs(x),op=uOpen*smoothstep(.245,.66,s.y)*.88;
      float free=1.-op, D2=hw-(hw-D)/free, e=(hw-D)/free/hw;
      float pl=sin((hw-D)/free*95.+s.y*5.+uT*.5)*op; D2+=pl*.006+sin(s.y*16.-uT*1.2)*.004*uOpen*(1.-e*.3);
      vec2 cu=vec2(.5+sign(x)*D2,s.y+.012*op*sin(e*3.14)); 
      float aa=smoothstep(0.,fwidth(D)*1.6+.0008,D2); if(aa>0.&&D<.226){ vec4 k=tx(cu)*texture(uMap,cu).b*mix(1.,aa,smoothstep(0.,.03,uOpen)); k.rgb*=1.+pl*.42; float rim=smoothstep(.016,0.,D2)*uOpen; k.rgb+=vec3(1.,.62,.78)*rim*.75*k.a; c+=k*(1.-c.a); } }
    { vec2 h=(u-uHot.xy)*vec2(uAsp,1.); float r=length(h); c.rgb+=uHot.z*c.a*(vec3(1.,.55,.8)*exp(-r*r*26.)*.42+vec3(1.,.85,.7)*exp(-r*r*260.)*.5)*uBeat; }
    if(uKind==7){ // ∆ oracle: live spheres, live relations
      vec2 k=vec2(1.,1./uAsp), q=v*k; vec3 add=vec3(0.);
      for(int i=0;i<3;i++){ vec2 a=uOrb[i].xy*k,b=uOrb[i==2?2:i+1].xy*k; int e=i; if(i==0){ a=uOrb[0].xy*k; b=uOrb[1].xy*k; } if(i==1){ a=uOrb[0].xy*k; b=uOrb[2].xy*k; } if(i==2){ a=uOrb[1].xy*k; b=uOrb[2].xy*k; }
        float t,d=seg(q,a,b,t); vec3 ca=i==2?uOrbC[1].rgb:uOrbC[0].rgb, cb=i==0?uOrbC[1].rgb:uOrbC[2].rgb; float run=.55+.45*sin(t*26.-uT*7.);
        add+=mix(ca,cb,t)*(exp(-d*d*9000.)*.9+exp(-d*d*1100.)*.34*run)*uRel[i]; c.rgb*=1.-.68*exp(-d*d*1500.)*(1.-uRel[i])*smoothstep(.12,.24,t)*smoothstep(.88,.76,t); }
      for(int i=0;i<3;i++){ vec2 g=q-uOrb[i].xy*k; float R=uOrb[i].z, r=length(g)/R; vec3 cc=uOrbC[i].rgb; float call=.5+.5*sin(uT*2.1-float(i)*2.094), hold=float(int(uDelta.y+.5)==i&&uDelta.y>-.5);
        if(r<1.04){ float a=(1.-r)*(1.6+hold*2.)+uT*(.35+hold)*(i==1?-1.:1.); vec4 art=tx(uOrb[i].xy+rot(g,a*(1.-r*r))/k*(1.-.10*call*(1.-r))); float l=dot(art.rgb,vec3(.4,.4,.2)); float ny=-g.y/R;
          vec3 b=mix(art.rgb*1.12,cc*(l*1.5+.12)+pow(l,3.)*.7,uOrbC[i].a); b+=cc*pow(r,7.)*(.35+.55*call+hold); b+=cc*exp(-r*r*7.)*(.10+.30*hold+.25*uDelta.x); b+=vec3(1.)*smoothstep(.16,.0,length(g/R-vec2(-.34,-.46)))*.55; c=mix(c,vec4(b,1.),smoothstep(1.04,.97,r)); }
        else add+=cc*exp(-(r-1.)*5.)*(.22+.30*call+.5*hold); 
        float ring=fract(uT*.28+float(i)*.333); add+=cc*smoothstep(.09,0.,abs(r-1.-ring*1.3))*(1.-ring)*(1.-ring)*.42; } // a soft ring calls the finger
      vec2 z=q-vec2(600./888.,130./730.)*k; float zr=length(z)/(118./888.); add+=vec3(1.,.72,.96)*(exp(-zr*zr*4.)*.42+exp(-abs(zr-1.)*9.)*.42)*uDelta.x*(.7+.3*sin(uT*1.886)); c.rgb*=1.+uDelta.x*.6*smoothstep(1.05,.9,zr);
      c.rgb+=add; }
    c.rgb+=c.rgb*m.g*(.18+.22*sin(uT*2.2+u.x*31.+u.y*23.)); } // jewels and stars flash
  if(uFx.y>0.) c*=smoothstep(0.,uFx.y,v.x)*smoothstep(1.,1.-uFx.y,v.x)*(uFx.x>.5&&uFx.x<1.5?1.:smoothstep(-.002,.05,v.y)); c.rgb*=uDim; o=c*uAlpha; }`;

// ---------- light: moving pens on a fading exposure (light-paint, GPU port) ----------
GLSL.penVS = HEAD + `in vec2 p; in vec4 a0; in vec4 a1; uniform vec2 uView; out vec2 v; out float L; out vec4 k;
void main(){ vec2 d=a0.zw-a0.xy; L=length(d); vec2 t=L>.001?d/L:vec2(1.,0.),n=vec2(-t.y,t.x); float R=a1.x*4.5+2.;
  vec2 q=vec2(mix(-R,L+R,p.x),mix(-R,R,p.y)); v=q; k=a1; vec2 w=a0.xy+t*q.x+n*q.y; gl_Position=vec4(w.x/uView.x*2.-1.,1.-w.y/uView.y*2.,0.,1.); }`;
GLSL.penFS = HEAD + `in vec2 v; in float L; in vec4 k; out vec4 o;
vec3 hue(float h){ return clamp(abs(fract(h/360.+vec3(0.,.6667,.3333))*6.-3.)-1.,0.,1.); }
vec3 pas(float h){ return mix(vec3(1.),hue(h),.8); }
void main(){ float w=k.x,ax=v.x-clamp(v.x,0.,L); float y=v.y; float D=length(vec2(ax,y));
  float body=exp(-D*D/(w*w*.36)),core=exp(-D*D/(w*w*.05)),glow=exp(-D*D/(w*w*4.));
  float a=length(vec2(ax,y-w*.75)),b=length(vec2(ax,y+w*.75)); float s=w*w*.12;
  vec3 c=pas(k.y)*(body*.6+glow*.13)+(pas(k.y-55.)*exp(-a*a/s)+pas(k.y+55.)*exp(-b*b/s))*.34+vec3(1.)*core*.8*k.w;
  o=vec4(c*k.z,1.); }`;
GLSL.fadeFS = HEAD + `uniform vec4 uSuck; uniform float uAsp; uniform sampler2D uL,uS; uniform vec2 uPx,uRes; uniform float uKeep; out vec4 o;
void main(){ vec2 u=gl_FragCoord.xy/uRes; float thinr=1.; if(abs(uSuck.z)>1e-5){ vec2 m=uSuck.xy-vec2(u.x*uAsp,u.y); float L=length(m)+1e-4; u-=(m/L+vec2(-m.y,m.x)/L*.45)*vec2(1./uAsp,1.)*uSuck.z*.62*exp(-L*1.3)*smoothstep(0.,uSuck.w*1.5,L); if(uSuck.z<0.) thinr=clamp(1.+uSuck.z*(1.6+.62*exp(-L*1.3)*min(1./L,14.)),.5,1.); } float e=texture(uS,u+vec2(uPx.x,0.)).x-texture(uS,u-vec2(uPx.x,0.)).x,f=texture(uS,u+vec2(0.,uPx.y)).x-texture(uS,u-vec2(0.,uPx.y)).x;
  vec3 c=texture(uL,u+vec2(e,f)*uPx*.9).rgb; o=vec4(max(c*uKeep*thinr-.0006,0.),1.); }`;

// ---------- the surface: r = ripple height, g = its velocity, b = membrane memory, a = goo thickness ----------
GLSL.simFS = HEAD + NOISE + `
uniform sampler2D uS,uScene,uLight; uniform vec2 uN; uniform float uDt,uC2,uDamp,uTau,uGrav,uT,uAsp,uPool,uCouple,uDry,uRide; uniform vec4 uSuck; uniform vec4 uSeg[10],uAmt[10]; uniform int uCount; out vec4 o;
#define S(a) texelFetch(uS,clamp(ip+a,ivec2(0),ivec2(uN)-1),0)
float occ(ivec2 a){ return texture(uScene,(gl_FragCoord.xy+vec2(a)*1.6)/uN).a; }
float mob(float x,float y){ return .12+2.1*smoothstep(.42,.78,vn(vec2(x*.15,y*.010+uT*.015))); }
float dn(float h,float w){ float m=min(h,1.45); return min(uGrav*uDt*m*m*w,.18)*max(h-.0015,0.); } // capped creep, donor cap
vec2 pullAt(vec2 q){ vec2 m=uSuck.xy-q; float L=length(m)+1e-3; return clamp((m/L+vec2(-m.y,m.x)/L*.3)*uSuck.z*.42*exp(-L*1.4),-.24,.24); }
void main(){ ivec2 ip=ivec2(gl_FragCoord.xy); vec4 c=S(ivec2(0)),l=S(ivec2(-1,0)),r=S(ivec2(1,0)),u=S(ivec2(0,1)),d=S(ivec2(0,-1));
  vec2 g=gl_FragCoord.xy; vec4 lap=l+r+u+d-4.*c; vec2 uv=g/uN,q=vec2(uv.x*uAsp,uv.y);
  float below=smoothstep(.0,.01,uPool-uv.y);
  c.g+=(uC2*lap.r-14.*c.r)*uDt; c.g*=exp(-uDt*uDamp);
  float o0=occ(ivec2(0)),oL=occ(ivec2(-1,0)),oR=occ(ivec2(1,0)),oU=occ(ivec2(0,1));
  float sl=mix(1.5,.85,o0),su=mix(1.5,.85,oU); // goo clings to bodies, runs in open space
  float A=c.a; A+=dn(u.a,mob(g.x,g.y+1.)*su)-dn(c.a,mob(g.x,g.y)*sl);
  float kR=clamp((oR-o0)*70.*uDt,-.12,.12),kL=clamp((o0-oL)*70.*uDt,-.12,.12); // drawn back toward silhouettes
  if(uRide>.001){ kR=clamp(kR+clamp((c.r-r.r)*1.5,-.10,.10)*uRide,-.15,.15); kL=clamp(kL+clamp((l.r-c.r)*1.5,-.10,.10)*uRide,-.15,.15); float vU=clamp((c.r-u.r)*1.5,-.08,.08)*uRide,vD=clamp((d.r-c.r)*1.5,-.08,.08)*uRide; A+=max(vD,0.)*d.a+min(vD,0.)*c.a-max(vU,0.)*c.a-min(vU,0.)*u.a; }
  if(abs(uSuck.z)>.01){ float e=.5/uN.y,L=length(q-uSuck.xy); float r1=pullAt(q+vec2(e,0.)).x,l1=pullAt(q-vec2(e,0.)).x,u1=pullAt(q+vec2(0.,e)).y,d1=pullAt(q-vec2(0.,e)).y; // goo slides toward the mouth
    A+=max(l1,0.)*l.a+min(l1,0.)*c.a-max(r1,0.)*c.a-min(r1,0.)*r.a+max(d1,0.)*d.a+min(d1,0.)*c.a-max(u1,0.)*c.a-min(u1,0.)*u.a;
    if(uSuck.z>0.){ A*=exp(-uDt*20.*exp(-L*L/(uSuck.w*uSuck.w))); c.g+=sin(L*62.+uT*12.)*exp(-L*4.)*smoothstep(uSuck.w,uSuck.w*3.,L)*max(uSuck.z,0.)*2.2*uDt; c.g*=1.-uDt*5.*exp(-L*L/(uSuck.w*uSuck.w*14.)); c.b*=1.-uDt*2.*exp(-L*L/(uSuck.w*uSuck.w*14.)); } }
  A+=max(kL,0.)*l.a+min(kL,0.)*c.a-max(kR,0.)*c.a-min(kR,0.)*r.a;
  A+=lap.a*min(.16,8.*uDt)*min(max(c.a,.08),1.);
  A*=exp(-uDt*(uDry+below*3.5+1.1*smoothstep(.45,.10,A))); // it dissolves into the pool
  c.b+=lap.b*min(.12,14.*uDt); c.b*=exp(-uDt/uTau);
  for(int i=0;i<uCount;i++){ vec4 s=uSeg[i],a=uAmt[i]; vec2 e=s.zw-s.xy,p=q-s.xy; float t=clamp(dot(p,e)/max(dot(e,e),1e-9),0.,1.); float D=length(p-e*t),k=exp(-D*D/(a.w*a.w));
    c.g-=a.x*k*uDt; c.b+=a.y*k*uDt*max(1.25-c.b,0.); float room=max(1.-A/2.6,0.); A+=a.z*k*uDt*room*room; }
  float light=dot(texture(uLight,uv).rgb,vec3(.33)); c.g+=min(light,1.5)*min(A,1.45)*uCouple*uDt; // light and density make a wave
  c.r+=c.g*uDt; c.r=clamp(c.r*exp(-uDt*.35),-2.,2.); c.g=clamp(c.g,-60.,60.);
  o=vec4(c.rgb,clamp(A,0.,3.)); }`;

// ---------- drips: metaballs ----------
GLSL.dropVS = HEAD + `in vec2 p; in vec4 a0; uniform vec2 uView; out vec2 v; out float k; void main(){ v=p*2.-1.; k=a0.w; vec2 w=a0.xy+v*a0.z; gl_Position=vec4(w.x/uView.x*2.-1.,1.-w.y/uView.y*2.,0.,1.); }`;
GLSL.dropFS = HEAD + `in vec2 v; in float k; out vec4 o; void main(){ float d=max(1.-dot(v,v),0.); o=vec4(d*d*k,0.,0.,0.); }`;

// ---------- composite: core, body, surface, veil, aura ----------
GLSL.outFS = HEAD + NOISE + `
uniform sampler2D uScene,uL,uD; uniform vec4 uDel; /* light-goo, light-membrane, crystal, bubble */ uniform float uScl,uSub,uFade,uHold,uUnder; uniform vec2 uRes,uPx; uniform float uT,uAsp,uPool,uLead,uRip,uMem,uGoo,uAura,uFlash; uniform vec2 uCore;
uniform vec3 mBase,mTint,mGlow,qBase,qTint,qGlow; uniform float qIri; uniform vec4 mK; // mK: absorb, metal, iridescence, gloss
out vec4 o;
vec3 thin(float d,float c){ float p=2.*1.38*d*c*3.14159; vec3 s=sin(p/vec3(640.,540.,450.)),t=sin(p/vec3(600.,510.,420.)); return (s*s+t*t)*.75; }
float lum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float runs(vec2 q,float y,float n,float sd,float len,float fat){ float c0=floor(q.x*n),d=9.; // round-tipped runs, one per column
  for(int i=-1;i<=1;i++){ float c=c0+float(i),h=hash(vec2(c,sd)),x=(c+.5+(hash(vec2(c,sd+3.))-.5)*.6)/n; float r=(.35+.65*hash(vec2(c,sd+5.)))*fat/n; vec2 e=vec2(q.x-x,max(y-h*h*len,0.)); d=min(d,length(e)-r*(.72+.28*smoothstep(h*h*len-.12,h*h*len,y))); } return d; }
float fallD(vec2 u){ float x=u.x*uAsp; vec2 q=vec2(x,u.y); float a=uLead+.022*sin(x*9.+uT*.6)-u.y; // under the leading edge
  a=smin(a,runs(q,a,8.,1.,.42,.34),.07); a=smin(a,runs(q,a+.0,17.,4.,.20,.36),.03);
  float t=uLead+1.04+.03*sin(x*7.-1.), b=u.y-t; b=smin(b,runs(q,b,7.,8.,.46,.16),.10); return max(a,b); }
float folds(vec2 u){ float x=u.x*uAsp,y=u.y-uLead; float w=fbm(vec2(x*3.,y*1.6)); return fbm(vec2(x*9.+w*3.2,y*1.5+w*1.2-uT*.05))+.45*sin(x*22.+w*9.+y*2.)*.5; }
float fall(vec2 u){ if(uLead>1.55||uLead<-1.75||u.y<uLead-.72||u.y>uLead+1.62) return 0.; if(u.y>uLead+.14&&u.y<uLead+.92) return 1.5; float d=fallD(u); return smoothstep(.0,-.042,d)*1.5; }
float field(vec2 u){ return min(texture(uD,u).r,3.2)*uGoo+fall(u); }
vec3 env(vec3 r){ // the studio: a rose softbox above, a gold lamp low, an opal strip at the side
  vec3 c=mix(vec3(.05,.01,.09),vec3(.34,.07,.42),smoothstep(-.6,.9,r.y));
  c+=vec3(1.,.93,1.)*smoothstep(.46,.62,r.y)*smoothstep(.62,.38,abs(r.x+.12))*1.35;
  c+=vec3(1.,.55,.22)*smoothstep(-.35,-.75,r.y)*smoothstep(.8,.2,abs(r.x-.2))*.8;
  c+=vec3(.35,.8,1.)*smoothstep(.62,.8,r.x)*smoothstep(.5,.0,abs(r.y))*.9; return c; }
vec3 scene(vec2 u,vec2 s){ return vec3(texture(uScene,u+s).r,texture(uScene,u).g,texture(uScene,u-s).b); }
void main(){ vec2 u=gl_FragCoord.xy/uRes, A=vec2(1./uAsp,1.);
  vec2 su=u; vec2 facet=vec2(0.); float rim=0.; if(uDel.z>.01){ // crystal: each facet holds one slope
    vec2 q=u*vec2(uAsp,1.)*17.,ip=floor(q),fp=q-ip,best=vec2(0.); float d1=9.,d2=9.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),o=vec2(hash(ip+g),hash(ip+g+31.)); vec2 r=g+o-fp; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; best=ip+g+o; } else if(d<d2) d2=d; }
    su=mix(u,best/17./vec2(uAsp,1.),uDel.z); facet=vec2(hash(best*3.1),hash(best*5.7))-.5; rim=smoothstep(.10,.0,sqrt(d2)-sqrt(d1))*uDel.z; }
  vec2 sf=vec2(0.); float srim=0.,sarg=0.,scid=0.; if(uScl>.01){ // scales: overlapping plates, each embossed with a spiral
    const mat2 M=mat2(.7071,.7071,-.7071,.7071); vec2 q=M*(u*vec2(uAsp,1.))*8.; vec2 ip=floor(q),fp=q-ip-.5; float r=length(fp); scid=hash(ip); sarg=atan(fp.y,fp.x)*2.+log(r+.03)*7.-uT*.35;
    sf=transpose(M)*(normalize(fp+1e-4)*cos(sarg)*.42*smoothstep(.54,.36,r)*smoothstep(.0,.06,r)+vec2(.34)*(fp.x+fp.y+.25)); srim=smoothstep(.10,.0,min(.5-abs(fp.x),.5-abs(fp.y))); su=mix(su,transpose(M)*(ip+.5)/8./vec2(uAsp,1.),uScl*.5); }
  vec3 s0=texture(uD,su).grb; vec2 e=uPx*mix(1.25,3.,uDel.z); // r ripple, b membrane
  vec3 sx=texture(uD,su+vec2(e.x,0.)).grb-texture(uD,su-vec2(e.x,0.)).grb, sy=texture(uD,su+vec2(0.,e.y)).grb-texture(uD,su-vec2(0.,e.y)).grb;
  vec2 gr=vec2(sx.r,sy.r)*uRip, gm=vec2(sx.b,sy.b)*uMem, g=gr*.9+gm*1.5; float act=clamp(s0.b*uMem*.9+abs(s0.r)*uRip*1.1,0.,1.); g+=facet*uDel.z*act*.75; g*=1.+uDel.w*.7; g+=sf*uScl*smoothstep(.04,.4,act)*.8;
  vec3 n=normalize(vec3(-g*3.2,1.)); vec2 bend=n.xy*.034*A, split=n.xy*.0055*A+(u-.5)*.0011;
  vec2 ru=u+bend; ru.y=max(ru.y,uHold);
  // pool: the world mirrored in goo, seen through its ripples
  float line=uPool+clamp(s0.r*.016*uRip,-.045,.045)+.0022*sin(u.x*uAsp*26.+uT*1.4)*step(.01,uPool); float dp=line-u.y, pool=smoothstep(0.,.0022,dp);
  vec3 col; float occ=0.;
  if(pool>0.){ float z=dp/max(uPool,.05); float wv=sin(u.y*150./(1.+z*3.)-uT*1.7+sin(u.x*uAsp*11.+uT*.5)*2.2)*.5+sin(u.x*uAsp*19.+u.y*90./(1.+z*3.)+uT*1.1)*.35;
    vec2 m=vec2(u.x,line+dp*1.12)+vec2(wv*.006+n.x*.06,wv*.012+n.y*.09)*(.25+z*1.6)*A;
    float cl=1.-uFade; m.y=max(m.y,uHold+.002); vec3 rf=vec3(0.); float fr=mix(.92,.42,smoothstep(0.,.9,z));
    if(uSub<1.) rf=scene(m,split+vec2(.0015,0.)*z);
    if(uSub>0.){ vec2 w=u+bend+vec2(wv*.0045,wv*.006)*cl*A; w.y=min(w.y,uHold-.003); float dd=uUnder-w.y; if(dd>0.) w=vec2(w.x+wv*.006*(.25+dd*8.),uUnder+dd*1.12+wv*.012*(.25+dd*8.)); w.y=uHold-.003-abs(uHold-.003-w.y); vec3 un=scene(w,split); if(dd>0.) un=mix(qBase*(.38+.2*wv)+qTint*.1,un*mix(vec3(1.),qTint*1.25+.12,.42),mix(.79,.40,clamp(dd/max(uUnder,.05),0.,1.))); rf=mix(rf,un,uSub); fr=mix(fr,mix(.84,1.,uFade),uSub); } // the mirror clears and you go under
    vec3 lt=textureLod(uL,m,2.).rgb*1.1+textureLod(uL,u+bend,3.).rgb*1.3;
    float tn=cl; vec3 body=qBase*(.38+.22*wv*(1.-z*.5))+qTint*.10;
    col=mix(body,rf*mix(vec3(1.),qTint*1.25+.12,.42*mix(1.,tn*.7,uSub)),fr*mix(.86,1.,uSub*uFade));
    float cr=smoothstep(.72,1.,wv+length(gr)*1.4)*(1.-z*.35); col+=(qGlow*.28+thin(420.+wv*160.+s0.r*260.,.9)*qIri*.35)*cr*tn;
    float sp=pow(max(dot(reflect(vec3(0.,-.45,-.9),normalize(vec3(-gr*6.+vec2(wv*.12,0.),1.))),vec3(0.,.35,.94)),0.),70.); col+=vec3(1.,.9,.97)*sp*.35*step(.02,length(gr));
    col+=lt*(qTint*.7+.3); col+=vec3(1.,.78,.9)*smoothstep(.006,0.,abs(dp-.002))*.42; }
  if(pool<1.){ vec4 a=texture(uScene,ru); occ=a.a; vec3 b=scene(ru,split); col=mix(b,col,pool); }
  // light falls on the art as well as over it
  vec3 l0=texture(uL,u+bend*1.4).rgb,l3=textureLod(uL,u+bend,3.).rgb,l5=textureLod(uL,u,5.).rgb; vec3 wash=l3*.7+l5*1.5;
  col+=col*wash*1.5*uAura;
  // L3 surface: goo
  float F=field(u); float th=max(F-.12,0.);
  if(th>0.){ vec2 h=vec2(.0032,.0032)*A; float fx=field(u+vec2(h.x,0.))-field(u-vec2(h.x,0.)),fy=field(u+vec2(0.,h.y))-field(u-vec2(0.,h.y));
    float hh=sqrt(th),inn=0.; vec2 gg=vec2(fx,fy)/(hh+.10)*2.9+gr*.55+gm*.8; inn=fall(u)/1.5; if(inn>.01){ float f0=folds(u); gg+=vec2(folds(u+vec2(.006/uAsp,0.))-f0,folds(u+vec2(0.,.006))-f0)*40.*inn; } vec3 N=normalize(vec3(-gg,1.)); float k=clamp(th,0.,1.45);
    vec2 bu=u-N.xy*(.02+.03*k)*A; vec3 back=pool>.5?col:scene(bu,N.xy*.004*A);
    vec3 T=exp(-mK.x*(1.-mTint*.92)*k*2.6); float cov=smoothstep(.55,1.,inn); T*=1.-cov; float dens=mix(1.-exp(-k*mK.x*1.5),1.,cov);
    vec3 R=reflect(vec3(0.,0.,-1.),N); float fz=pow(1.-N.z,3.); vec3 ev=env(R);
    vec3 sss=mix(mBase,mTint,.34)*(.95+.65*N.y+.35*(1.-dens))+mGlow*.22*pow(1.-dens,2.)+mGlow*uDel.x*(.34+.16*sin(uT*1.9+u.y*13.+u.x*5.))+mTint*wash*(1.2+2.4*k)*uAura; // light needs a medium
    vec3 jelly=back*T*(1.-dens*.55)+max(sss,0.)*dens*mix(1.,.80+.70*smoothstep(-.5,.7,N.y+N.x*.5),cov);
    float v=clamp(.455+R.y*.44+R.x*.20+.05*sin(R.x*9.+R.y*5.),0.,1.); // liquid metal: void, crimson, rose gold, molten gold, starlight
    vec3 me=mix(vec3(.045,.008,.04),vec3(.34,.06,.10),smoothstep(0.,.24,v)); me=mix(me,vec3(.80,.34,.17),smoothstep(.22,.44,v)); me=mix(me,vec3(1.,.66,.30),smoothstep(.42,.60,v)); me=mix(me,vec3(1.,.90,.68),smoothstep(.62,.80,v)); me*=1.-.55*smoothstep(.05,0.,abs(v-.60)); me=mix(me,vec3(1.,.97,.93),smoothstep(.84,.95,v));
    me=mix(me,vec3(1.,.42,.55),smoothstep(.45,.9,-R.x)*.45);
    vec3 metal=me*(.90+.25*N.z)+back*.05+mTint*wash*1.2+mGlow*uDel.x*(.20+.10*sin(uT*1.9+u.y*13.));
    vec3 gc=mix(jelly+ev*(.16+.75*fz)*mK.w,metal,mK.y);
    float oil=step(1.,mK.z)*step(1.5,mK.x); vec3 ti=thin(300.+k*420.+N.x*mix(160.,620.,oil)+N.y*oil*380.+uT*8.,N.z); ti=mix(ti,ti*ti*vec3(.95,.62,1.05)*1.15,oil); gc+=ti*mK.z*(.16+.6*fz)*(.35+lum(ev)+.9*cov); gc*=1.-oil*.62*smoothstep(.25,-.35,N.y+N.x*.6)*mix(.5,1.,cov);
    float sp=pow(max(dot(N,normalize(vec3(-.32,.52,.8))),0.),150.)+.45*pow(max(dot(N,normalize(vec3(.42,.3,.86))),0.),70.)*mK.w; gc+=vec3(1.,.96,1.)*sp*.95;
    float edge=smoothstep(0.,mix(.05,.07,mK.y),th); gc*=mix(.74,1.,smoothstep(0.,.12,th)); // a dark contact line gives it weight
    col=mix(col,gc,edge*mix(.93,.99,mK.y)); }
  else if(uDel.x>.01) col+=mGlow*smoothstep(.0,.12,F)*.35*uDel.x;
  // L4 veil: the membrane keeps the press
  float B=s0.b*uMem; if(B>.004||abs(s0.r)>.004){
    float sl=clamp(length(gm)*2.3+length(gr)*.7,0.,1.); vec3 Ld=normalize(vec3(-.45,.5,.75)); float dif=max(dot(n,Ld),0.),sp=pow(max(dot(reflect(-Ld,n),vec3(0.,0.,1.)),0.),36.);
    vec3 temp=mix(vec3(.42,.28,1.),vec3(1.,.42,.36),smoothstep(.15,.85,sl)); float up=smoothstep(.01,.10,B);
    col+=temp*sl*.22*(.35+dif)*up; col+=thin(470.+B*900.,n.z)*up*(.055+.05*sin(B*34.-uT*.7))*(.4+sl);
    col+=vec3(1.,.93,.97)*sp*(up*.26+min(abs(s0.r)*uRip,.5)*.35)*smoothstep(.02,.2,sl); col*=1.-.13*up*(1.-dif); }
  if(uDel.z>.01){ float gl=pow(max(dot(normalize(vec3(facet*1.6+g*.5,1.)),normalize(vec3(-.3,.42,.85))),0.),26.); col+=(vec3(1.,.96,1.)*gl*.42+thin(380.+hash(facet)*420.,.9)*.055+vec3(.85,.80,1.)*rim*.40)*act*uDel.z; }
  if(uDel.w>.01){ float b=smoothstep(.03,.35,act); float fr=pow(1.-n.z,1.5); vec3 ir=thin(260.+s0.b*uMem*620.+n.x*420.+n.y*260.+sin(u.y*9.+uT*.6)*60.,n.z); col+=ir*(.05+.85*fr+.35*smoothstep(.10,.04,abs(act-.16)))*b*uDel.w; col+=vec3(1.)*pow(max(dot(n,normalize(vec3(-.42,.5,.75))),0.),60.)*b*.5*uDel.w; }
  if(uScl>.01){ float k=smoothstep(.04,.4,act)*uScl; vec3 ir=thin(330.+scid*230.+sin(sarg)*70.+n.x*430.+n.y*300.+uT*6.,n.z); float sp=pow(max(dot(n,normalize(vec3(-.38,.48,.8))),0.),34.); vec3 pl=col*(.50+.35*sin(sarg))+ir*ir*(.13+.24*(.5+.5*sin(sarg)))+vec3(1.,.95,.98)*sp*.45; col=mix(col,pl*(1.-srim*.72)+ir*srim*.10,k*.92); }
  if(uDel.y>.01){ float cr=smoothstep(.05,.42,abs(s0.r)*uRip)+smoothstep(.04,.30,length(gr)); vec3 h=.55+.45*cos(6.2832*(s0.r*.8+u.y*.7+vec3(.92,.62,.15)+uT*.05)); cr=cr/(1.+cr*.55); col+=h*h*cr*.30*uDel.y*mix(1.,.10+rim*1.6,uDel.z); } // light rides the crests
  // L5 aura
  col+=(l0+l3*.45+l5*.5)*(.62+.5*min(F,1.))*uAura;
  float fc=length((u-uCore)*vec2(uAsp,1.)); col+=(vec3(1.,.82,.9)*exp(-fc*fc*5.)*1.7+vec3(1.,.5,.8)*exp(-fc*1.6)*.8)*uFlash;
  vec2 q=(u-.5)*vec2(.9,1.); col*=1.-dot(q,q)*.75; col=max(col,0.); col=mix(col,1.-exp(-col*1.25),smoothstep(.75,1.7,max(col.r,max(col.g,col.b))));
  col+=(hash(gl_FragCoord.xy+fract(uT)*61.)-.5)*.014; o=vec4(col,1.); }`;

GLSL.gooFS = HEAD + `uniform sampler2D uS; uniform vec2 uN,uRes; out vec4 o;
void main(){ vec2 p=gl_FragCoord.xy/uRes*uN-.5,i=floor(p),f=p-i; vec2 a=f*f*f,w3=a/6.,w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f*f+3.*a)/6.,w2=1.-w0-w1-w3;
  vec2 g0=w0+w1,g1=w2+w3,h0=(i-.5+w1/g0)/uN,h1=(i+1.5+w3/g1)/uN;
  vec4 c=(texture(uS,h0)*g0.x+texture(uS,vec2(h1.x,h0.y))*g1.x)*g0.y+(texture(uS,vec2(h0.x,h1.y))*g0.x+texture(uS,h1)*g1.x)*g1.y; o=vec4(c.a*1.05,c.r,c.b,1.); }`;
