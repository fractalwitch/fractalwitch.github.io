// 🔮 THE PALM PANEL: hold a palm before your face and the menu stands on it, like a phone made of wet glass. The other hand's index finger works it.
//
//   makePalm(kit)        the panel in a headset: { group step upload warm call toggle show hide open hand free near bench cost }
//   makeSheet(kit, el)   the same pages as real buttons on a page: { open close toggle page refresh }
//
// It replaces a menu that floated. So three things come before everything else here: it stands still when a finger comes near, it can be read,
// and it is never pressed by accident. All pages come from kit.menu(); this file knows nothing about what a bead does.
// Lengths are metres, times are seconds. The face lies in the plane z = 0 of `group`, +z looks at the reader.

const W = 0.150, H = 0.216, HW = W / 2, HH = H / 2, ROUND = 0.022;        // the plate
const PITCH = 0.034, BEAD = 0.0128, TOP = 0.0895, SEEN = 5, FOOT = -0.0805, FOOTY = -0.0905;      // four in a row, five rows in sight, the foot under them
const TRAVEL = 0.122, LIFT = 0.0045;                                        // how far a slider goes, how far a bead stands out of the glass
const MOST = 88, SLOTS = 64, CAPS = 12, TIP = 9, TAU = Math.PI * 2;
const DEEP = Math.PI / 15, ROLL = Math.PI / 9;                              // tilted back 12 degrees, never rolled more than 20

const FACE = '700 40px Nunito, ui-rounded, "Segoe UI", Roboto, system-ui, sans-serif', LINE = '700 44px Nunito, ui-rounded, "Segoe UI", Roboto, system-ui, sans-serif';      // the lettering of the page's own cards. Its pixel face is far too wide for a bead of 34 mm
const EMPTY = 'Coming…';
/** What a bead is, in one line. A dim one leaves the line to the page: that knows why it is dim. */
const tells = (n) => (n && n.does && !(n.off && n.off()) ? n.does : '');
const FOOTS = [
  ['back', 'Back', '#12D4FF', 'M19.500 12H5M11 5.500L4.500 12l6.500 6.500'],
  ['loose', 'Let go', '#B04BFF', 'M12 3.500c3.600 4 5.200 6.500 5.200 9a5.200 5.200 0 0 1-10.400 0c0-2.500 1.600-5 5.200-9zM5.500 20.500c4-1.400 9-1.400 13 0'],
  ['stop', 'Stop', '#E0004F', 'M6.500 6.500h11v11h-11z'],
  ['close', 'Close', '#FF7A52', 'M6 6l12 12M18 6L6 18']];
const HOLD = ['Hold', 'M7.500 12.500V6.800a1.500 1.500 0 0 1 3 0V11M10.500 11V5a1.500 1.500 0 0 1 3 0v6M13.500 11V6.500a1.500 1.500 0 0 1 3 0V14c0 4-2.300 6.500-5.500 6.500-2.800 0-4.300-1.500-5.600-4.300l-1.400-3c-.6-1.400 1.100-2.200 2-1l1.500 2.300'];

/** Everything silent, whoever is playing. The page's own way comes first; without it each part is told by itself. */
function silence(kit) {
  const m = kit.mods || {}, page = kit.hush || kit.menu && kit.menu() && kit.menu().hush; if (page) { try { page(); return; } catch (e) { console.warn('[sensorium] stop', e); } }
  const ask = (o, f) => { try { if (o && o[f]) o[f](); } catch (e) { console.warn('[sensorium] stop', e); } };
  if (kit.sub && kit.sub.calibrating) try { kit.sub.calibrate(false); } catch { /* it was not tuning */ } ask(m.voice, 'silence'); ask(m.instruments, 'hush'); ask(m.spells, 'end'); ask(m.blowers, 'hush'); ask(m.tentacles, 'hush'); ask(m.scopes, 'hush'); ask(kit.sub, 'stop'); ask(kit, 'changed');
}
const isLeave = (n) => n.id === 'exit' || n.id === 'leave';
const truth = (n, f) => { try { return !!(n[f] && n[f]()); } catch { return false; } };
const share_ = (n) => { try { const v = +n.get(); return v > 0 ? Math.min(1, v) : 0; } catch { return 0; } };

// ═══════════════════════════════════════════════════════════════ 💦 shaders ═══
// The hand that points stands before the panel, but the panel is drawn over everything. So both draws leave out what the pointing hand covers, seen from this very eye:
// twelve capsules laid along its bones. Where the finger has gone through the face it is under the glass, and the face shows again. That is how depth is read here.
const VEIL = `
uniform vec4 uCa[${CAPS}],uCb[${CAPS}]; uniform int uCaps;
float veil(vec3 P,vec3 E){ float v=1.; if(uCaps<1) return v; vec3 u=P-E; float far=length(u); u/=far;
  for(int i=0;i<uCaps;i++){ vec3 a=uCa[i].xyz-E,b=uCb[i].xyz-E; float ka=dot(a,u),kb=dot(b,u); vec3 A=a-u*ka,B=b-u*kb,D=B-A; float s=clamp(-dot(A,D)/max(dot(D,D),1e-9),0.,1.),r=mix(uCa[i].w,uCb[i].w,s),d=length(A+D*s),k=mix(ka,kb,s);
    v*=1.-(1.-smoothstep(r*.92,r*.92+.0016,d))*smoothstep(-.0035,.0015,far-k); } return v; }`;
const EYE = 'vec3 eye(mat4 m){ return -(transpose(mat3(m))*m[3].xyz)/dot(m[0].xyz,m[0].xyz); }';      // the reader's eye in the frame of the panel, also while it still grows

const GLASS_V = (HEAD) => `${HEAD} in vec3 position; uniform mat4 modelViewMatrix,projectionMatrix; out vec2 p; flat out vec3 vE; ${EYE} void main(){ p=position.xy; vE=eye(modelViewMatrix); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const GLASS_F = (HEAD, PAL) => `${HEAD} in vec2 p; flat in vec3 vE; out vec4 o; uniform float uT,uA,uLevel,uSlope,uLoud,uRich; uniform vec3 uHue; uniform vec4 uTip,uRipA,uRipB; ${PAL} ${VEIL}
float box(vec2 q,vec2 b,float r){ vec2 d=abs(q)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
float wave(float x){ return uLevel+uSlope*x+(.0010+.0012*uLoud)*sin(x*88.+uT*1.15)+.0007*sin(x*171.-uT*1.7); }
float drop(vec4 r){ if(r.w<=0.) return 0.; float a=1.-r.w,l=length(p-r.xy)-a*.085; return exp(-l*l*90000.)*r.w*r.w*r.z; }
void main(){ vec2 B=vec2(${HW},${HH}); float d=box(p,B,${ROUND}),px=max(fwidth(d),1e-5),in_=smoothstep(px*.6,-px*.6,d); if(in_<=0.) discard;
  float see=veil(vec3(p,0.),vE); if(see*uA<.004) discard; vec3 v=normalize(vE-vec3(p,0.)); vec2 lean=v.xy/max(v.z,.35);
  // void plum, and silk that hardly moves a finger's breadth behind the glass
  vec3 C=mix(vec3(.031,.014,.062),vec3(.058,.024,.140),smoothstep(-${HH},${HH},p.y+.35*p.x));
  vec2 q=p-lean*.013; { vec2 w=q*31.+vec2(uT*.035,-uT*.05); w+=.62*sin(w.yx*1.45+uT*.06); w+=.36*sin(w.yx*2.6-uT*.05); float s=.5+.5*sin(w.x+.6*w.y),t=s*s*s; C+=pal(.04+.18*s+q.y*1.4+uT*.004)*t*.17*uRich; }
  // goo stands in it like water in a glass: it stays level when the hand tilts. The front edge, the far edge a little higher, and the skin between them
  { float a=wave(q.x)-q.y; vec2 q2=p-lean*.030; float b=wave(q2.x+.02)-q2.y,f=smoothstep(-px,px,a),k=smoothstep(-px,px,b)*(1.-f),z=clamp(a/.075,0.,1.);
    vec2 c=q*52.+vec2(uT*.05,-uT*.09); c+=.75*sin(c.yx*1.3+uT*.11); c+=.45*sin(c.yx*2.3-uT*.08); float vein=pow(1.-abs(sin(c.x+.7*c.y)),5.),body=.5+.5*sin(c.y*.7-c.x*.4); vec3 goo=mix(vec3(.40,.018,.36),vec3(.055,.020,.25),smoothstep(0.,.8,z))+pal(.02+q.x*1.6+z*.35+uT*.006)*(.05+.13*body*body)*(1.-.55*z)+mix(uHue,vec3(1.,.45,.75),.35)*vein*.20*(1.-.75*z)*uRich;
    if(uRich>.7&&a>0.) for(int i=0;i<5;i++){ float k=float(i),s=fract(k*.381+uT*(.012+.004*k)),R=.0016+.0009*fract(k*.71); vec2 h=q-vec2(-.058+.029*k+.003*sin(uT*.5+k*2.),mix(-.106,wave(0.)-.004,s)); float l=length(h)/R; if(l<1.4) goo+=vec3(1.,.72,.95)*(smoothstep(.62,.95,l)*smoothstep(1.35,1.,l)*.30+smoothstep(.40,.0,length(h/R-vec2(-.35,.40)))*.75)*smoothstep(0.,.12,s)*smoothstep(1.,.93,s); }
    C=mix(C,goo,f*.95); C=mix(C,mix(vec3(.62,.05,.60),uHue,.35)*.58+.16*vec3(1.,.7,.9)*vein,k*.8); C+=vec3(1.,.74,.93)*(exp(-a*a*1.6e6)*.66+exp(-b*b*1.1e6)*.24)+pal(.02+uT*.01+q.x*2.)*exp(-abs(a)*230.)*(.17+.12*uLoud); }
  C+=uHue*(exp(-dot(p-uTip.xy,p-uTip.xy)*2600.)*uTip.z*.30); C+=mix(uHue,vec3(1.,.85,.95),.45)*(drop(uRipA)+drop(uRipB))*.55;
  // a lip of wet goo all round
  float ang=atan(p.y,p.x),t=-d,wide=.0040+.0006*sin(ang*3.+uT*.31)+.0004*sin(ang*7.-uT*.23),x=clamp(t/wide,0.,1.),lip=sin(3.1416*x),slope=cos(3.1416*x)*step(t,wide); vec2 e=vec2(.0006,0.),g=normalize(vec2(box(p+e.xy,B,${ROUND})-box(p-e.xy,B,${ROUND}),box(p+e.yx,B,${ROUND})-box(p-e.yx,B,${ROUND}))+1e-7);
  vec3 n=normalize(vec3(g*slope*1.15,.40+.75*lip)),film=pal(ang*.159+uT*.012+.12*v.x); float fr=pow(1.-max(dot(n,v),0.),2.3),gl=pow(max(dot(reflect(-v,n),normalize(vec3(-.42,.78,.52))),0.),46.)+.4*pow(max(dot(reflect(-v,n),normalize(vec3(.62,-.42,.62))),0.),20.);
  C+=film*exp(-t*170.)*.26; vec3 rim=vec3(.060,.014,.115)+film*(.34+.50*lip*max(.2,.5+.5*n.y))+film*fr*.85+mix(film,vec3(1.,.90,.97),.75)*gl*1.05; C=mix(C,rim,smoothstep(wide+.0009,wide-.0009,t));
  // one long soft reflection that slides over the glass when the head moves
  { float r=p.x*.8+p.y+.02-lean.x*.05-lean.y*.03; C+=vec3(.75,.55,1.)*exp(-r*r*1500.)*.030*smoothstep(0.,.02,t); }
  float A=mix(.90,1.,smoothstep(wide+.001,wide-.001,t)); o=vec4(C,A)*in_*see*uA; }`;

const CELL_V = (HEAD) => `${HEAD} in vec3 position; in vec4 iA,iB,iC,iD; uniform mat4 modelViewMatrix,projectionMatrix; out vec2 q; out vec3 vP; flat out vec4 vB,vC,vD; flat out vec2 vS; flat out vec3 vE; ${EYE}
void main(){ q=position.xy*2.; vB=iB; vC=iC; vD=iD; vS=iA.zw; vP=vec3(position.xy*iA.zw+iA.xy,iD.x); vE=eye(modelViewMatrix); gl_Position=projectionMatrix*modelViewMatrix*vec4(vP,1.); }`;
// iC.w: 0 a bead · 1 a word · 2 a slider · 3 a dot · 4 the light under a fingertip · 5 the long line of words.   iD: height, how much is there, whether the window of the rows cuts it, near
const CELL_F = (HEAD, PAL) => `${HEAD} in vec2 q; in vec3 vP; flat in vec4 vB,vC,vD; flat in vec2 vS; flat in vec3 vE; out vec4 o; uniform sampler2D tIcons,tWords,tNote; uniform float uT,uA; uniform vec2 uClip; ${PAL} ${VEIL}
const vec3 KEY=vec3(-.36,.72,.59);
float cap(vec2 p,float h){ p.x-=clamp(p.x,-h,h); return length(p); }
/** white with a dark edge: the sheet holds both in one channel, half is the edge */
vec4 ink(float s,vec3 c){ float w=max(fwidth(s)*.7,.10),l=smoothstep(.74-w,.74+w*.6,s),e=smoothstep(.04,.40,s); return vec4(mix(vec3(.030,.008,.060),c,l)*max(l,e*.86),max(l,e*.86)); }
/** A drop of jewel: dark plum inside, its own hue at the edge, filled when lit. n is its skin, r how far out */
vec3 jewel(vec3 n,float r,vec3 hue,float on,float near,vec3 v,float off){ float f=1.-n.z,L=dot(n,KEY),s=max(dot(reflect(-v,n),normalize(vec3(-.40,.76,.50))),0.),b=max(dot(reflect(-v,n),normalize(vec3(.55,-.55,.62))),0.);
  vec3 film=pal(.10*n.x+.14*n.y+uT*.010+dot(hue,vec3(.21,.07,.47))),deep=mix(vec3(.085,.016,.160),vec3(.15,.036,.24),.5+.5*n.y)*(1.-.35*max(hue.r-hue.b,0.))+hue*hue*vec3(.34,.16,.22)*(.6-.4*n.y)*(1.-.8*off),C=mix(deep,hue*.80+vec3(.06,0.,.05),on*.92)*(.58+.46*L);
  C+=mix(hue,film,.25)*(pow(max(0.,-n.y*.80-n.x*.22+.14),1.6)*(.95+.30*on)+.10)*(1.-.8*off); C+=mix(hue,film,.35)*(f*f*.95+.16*f+.24*near)*(1.-.55*off); return C+vec3(1.,.90,.98)*(pow(s,70.)*.95+pow(s,9.)*.10+pow(b,26.)*.22)*(1.-.5*off); }
void main(){ float A=vD.y*uA; if(vD.z>.5) A*=smoothstep(uClip.x-.0015,uClip.x+.0035,vP.y)*smoothstep(uClip.y+.0015,uClip.y-.0035,vP.y); if(A<.004) discard; vec3 v=normalize(vE-vP); A*=veil(vP,vE); if(A<.004) discard;
  if(vC.w<.5){ float R=length(q),r=R/.78,on=vB.y,near=vD.w,off=vB.z; if(r>1.){ float h=smoothstep(1.,.78,R),k=(.10+.55*near+.45*on)*(1.-off)*(1.-.75*on*smoothstep(.45,.9,q.y)); o=vec4(vC.rgb*h*h*k,h*(.30+.25*h))*A; return; }
    float z=sqrt(1.-r*r); vec3 n=vec3(q/.78,z),C=jewel(n,r,vC.rgb,on,near,v,off); vec2 p=(q/.78)*(1.-.10*z)*.62-v.xy*.05+.5; float s=texture(tIcons,(vec2(mod(vB.x,8.),floor(vB.x/8.))+clamp(vec2(p.x,1.-p.y),.02,.98))/vec2(8.,16.)).r; vec4 k=ink(s,mix(vec3(1.,.97,1.),vec3(.80,.60,.98),off)); k*=1.-.45*off; C=C*(1.-k.a)+k.rgb;
    float e=smoothstep(1.,.95,r); C=mix(C,vec3(1.,.93,.99),on*smoothstep(.84,.89,r)*smoothstep(.985,.94,r)*.85); o=vec4(C*e,e*.98)*A; return; }
  if(vC.w<1.5||vC.w>4.5){ vec2 uv=vec2(q.x*.5+.5,.5-q.y*.5); float s=vC.w<1.5?texture(tWords,vB.xy+uv*vB.zw).r:texture(tNote,uv).r; o=ink(s,vC.rgb)*A; return; }
  if(vC.w<2.5){ vec2 p=q*vS*.5; float h=${TRAVEL / 2},x=(vB.x*2.-1.)*h,near=vD.w,d=cap(p,h)-.0062,px=max(fwidth(d),1e-5); vec3 hue=vC.rgb; vec4 c=vec4(0.);
    { float a=smoothstep(px,-px,d-.0014),y=p.y/.0076; vec3 T=mix(vec3(.030,.008,.060),vec3(.10,.026,.19),smoothstep(.2,-1.,y)); float lip=smoothstep(-.0011,.0004,d); T+=pal(p.x*3.+uT*.012)*lip*(.34+.30*max(0.,-y)); float tick=abs(fract((p.x+h)/(2.*h)*10.+.5)-.5)*2.*h/10.; T+=hue*.45*smoothstep(.0009,.0004,length(vec2(tick,p.y)))*step(abs(p.x),h+.001); c=vec4(T,1.)*a*.96; }
    { float m=min(p.x,x),f=length(vec2(p.x-clamp(p.x,-h,x),p.y))-.0052,a=smoothstep(px,-px,f)*step(p.x,x+.002),y=clamp(p.y/.0052,-1.,1.),z=sqrt(max(0.,1.-y*y)),u=(m+h)/(2.*h); vec3 g=mix(hue*.55+vec3(.10,0.,.16),hue,u)*(.45+.55*z)+pal(u*.5+uT*.03)*.16*(.5+.5*sin(p.x*140.-uT*1.1+y*2.)); g+=vec3(1.,.88,.97)*pow(max(0.,1.-abs(y-.45)*2.6),3.)*.5; c=mix(c,vec4(g,1.),a); }
    { vec2 k=(p-vec2(x,0.))/(.0098*(1.+.10*near)); float r=length(k); float s=exp(-max(r-1.,0.)*3.2)*step(1.,r)*(.14+.5*near); c.rgb=c.rgb*(1.-.45*exp(-max(r-1.,0.)*7.)*step(1.,r))+hue*s; c.a=max(c.a,s*.45); if(r<1.){ float z=sqrt(1.-r*r); vec3 C=jewel(vec3(k,z),r,hue,.55+.45*near,near,v,0.); C+=mix(hue,vec3(1.,.85,.97),.6)*exp(-r*r*7.)*(.30+.35*near); c=mix(c,vec4(C,1.),smoothstep(1.,.93,r)); } }
    o=c*A; return; }
  float R=length(q); if(vC.w<3.5){ float r=length(vec2(max(abs(q.x*vS.x)-(vS.x-vS.y),0.),q.y*vS.y))/vS.y,a=smoothstep(1.,.70,r); o=vec4(mix(vC.rgb*.55,vec3(1.,.93,.99),vB.x)*a,a)*A; return; }
  // the ring closes round the place that will be touched, and is a full drop of light when it is
  float w=.16+.25*vB.y,r=mix(.80,.34,vB.x),l=(R-r)/w,g=exp(-l*l*2.6)*smoothstep(1.,.9,R),c=exp(-R*R*14.)*(.25+.75*vB.y)*vB.x; vec3 C=mix(vC.rgb,vec3(1.,.95,1.),.55*vB.x); o=vec4(C*(g*.95+c),(g+c)*.35)*A; }`;

/** 🕷️ Signs and words in two sheets of one channel each. 0 nothing, a half the dark edge, 1 the white: so one texture read gives white with an edge. A word lies in as many cells of 128 x 48 as it needs. */
function makeSheets(THREE) {
  const S = 1024, CW = 128, CH = 48, COLS = 8, ROWS = 21, take = new Uint8Array(COLS * ROWS), words = new Map(), signs = new Map();
  const sheet = (w, h, mips = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { alpha: false, willReadFrequently: false }); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round'; const t = new THREE.CanvasTexture(c); t.flipY = false; t.format = THREE.RedFormat; t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = mips ? 4 : 1; t.unpackAlignment = 1; return { c, g, t, w, h, dirty: true }; };
  const I = sheet(S, S * 2), T = sheet(S, S), N = sheet(1024, 192); let signN = 0, line = null, full = 0, turn = 0;      // 127 signs and an empty one: with the bubbles the menu has more than the 63 one square held
  const put = (g, s, x, y, most, font) => { g.font = font; g.textBaseline = 'alphabetic'; g.strokeStyle = '#808080'; g.lineWidth = 9; g.strokeText(s, x, y, most); g.fillStyle = '#fff'; g.fillText(s, x, y, most); };
  /** -> { u, v, du, dv, w } or null. w: width in pixels of 40 px lettering, of which 28 are the height of a capital */
  function word(s) {
    s = String(s || ''); let o = words.get(s); if (o) return o; const g = T.g; g.font = FACE; const real = Math.ceil(g.measureText(s).width), w = Math.min(real, 236), n = Math.min(COLS, Math.ceil((w + 12) / CW));
    let at = -1; for (let r = 0; r < ROWS && at < 0; r++) for (let c = 0; c + n <= COLS; c++) { let free = true; for (let k = 0; k < n; k++) if (take[r * COLS + c + k]) free = false; if (free) { at = r * COLS + c; break; } }
    if (at < 0) { if (full > 40) return null; full++; take.fill(0); words.clear(); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); return word(s); }      // all cells taken by words nobody shows any more: begin again. What is on show asks for its word in every frame, and gets it
    for (let k = 0; k < n; k++) take[at + k] = 1; const x = at % COLS * CW, y = (at / COLS | 0) * CH; g.save(); g.beginPath(); g.rect(x, y, n * CW, CH); g.clip(); g.textAlign = 'center'; put(g, s, x + n * CW / 2, y + 36, w, FACE); g.restore();
    const box = w + 12, x0 = x + (n * CW - box) / 2; o = { u: x0 / S, v: y / S, du: box / S, dv: CH / S, w: box }; words.set(s, o); T.dirty = true; return o;
  }
  /** -> number of the cell. The same drawing is kept once, whoever asks. */
  function sign(d) {
    if (!d) return 127; let n = signs.get(d); if (n !== undefined) return n; if (signN > 126) { signs.clear(); signN = 0; turn++; I.g.fillStyle = '#000'; I.g.fillRect(0, 0, S, S * 2); } n = signN++; signs.set(d, n); const g = I.g; g.save(); g.translate((n % 8) * 128, (n >> 3) * 128); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); g.translate(10, 10); g.scale(4.5, 4.5);
    try { const p = new Path2D(d); g.strokeStyle = '#808080'; g.lineWidth = 3.3; g.stroke(p); g.strokeStyle = '#fff'; g.lineWidth = 1.75; g.stroke(p); } catch { /* a bead without a sign still has its word */ } g.restore(); I.dirty = true; return n;
  }
  /** The one text that changes while somebody reads it has a small sheet of its own: up to three lines. */
  function note(s) { if (s === line) return; line = s; const g = N.g; g.fillStyle = '#000'; g.fillRect(0, 0, N.w, N.h); g.font = LINE; g.textAlign = 'center'; const all = String(s).split(/\s+/), full = g.measureText(s).width, n = Math.min(3, Math.ceil(full / (N.w - 60))), l = [''];
    for (const w of all) { const k = l[l.length - 1], t = k ? k + ' ' + w : w; if (k && l.length < n && g.measureText(t).width > Math.min(N.w - 24, full / n + g.measureText(w).width * 0.5)) l.push(w); else l[l.length - 1] = t; }      // lines of about one length, so that no word is left alone
    l.forEach((t, i) => put(g, t, N.w / 2, N.h / 2 + 15 + (i - (l.length - 1) / 2) * 60, N.w - 24, LINE)); N.dirty = true; }
  return { I, T, N, word, sign, note, get full() { return full; }, /** goes up when the signs began again: who shows one asks anew */ get turn() { return turn; }, get signs() { return signN; } };
}

// ═══════════════════════════════════════════════════════════════ 🔮 in the headset ═══
export function makePalm(kit) {
  const { THREE, renderer, room, raw, over, jointAt, clamp, mix, ss, ease, hands, G } = kit, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UPV = V(0, 1, 0);
  const a_ = V(), b_ = V(), c_ = V(), d_ = V(), n_ = V(), u_ = V(), r_ = V(), m_ = new THREE.Matrix4(), back = new THREE.Matrix4(), q_ = new THREE.Quaternion(), qi = new THREE.Quaternion(), hueC = new THREE.Color();
  const group = new THREE.Group(), sheets = makeSheets(THREE); group.visible = false; group.name = 'palm';

  // ---- two draws ----
  const vec4s = () => Array.from({ length: CAPS }, () => new THREE.Vector4()), caps = { uCa: { value: vec4s() }, uCb: { value: vec4s() }, uCaps: { value: 0 } }, uA = { value: 0 };
  const own = { ...caps, uA, uLevel: { value: FOOT }, uSlope: { value: 0 }, uLoud: { value: 0 }, uRich: { value: 1 }, uHue: { value: V(1, 0.07, 0.66) }, uTip: { value: new THREE.Vector4() }, uRipA: { value: new THREE.Vector4() }, uRipB: { value: new THREE.Vector4() } };
  const cellOwn = { ...caps, uA, tIcons: { value: sheets.I.t }, tWords: { value: sheets.T.t }, tNote: { value: sheets.N.t }, uClip: { value: new THREE.Vector2(FOOT, TOP) } };
  const add = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; group.add(o); return o; }, { HEAD, PAL } = kit.glsl;
  add(new THREE.PlaneGeometry(W + 0.004, H + 0.004), raw(GLASS_V(HEAD), GLASS_F(HEAD, PAL), { ...over, depthTest: false }, own), 104);
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0]), 3)); geo.setIndex([0, 1, 2, 2, 1, 3]);
  const [A, B, C, D] = ['iA', 'iB', 'iC', 'iD'].map((k) => { const x = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, x); return x; }); geo.instanceCount = 0;
  add(geo, raw(CELL_V(HEAD), CELL_F(HEAD, PAL), { ...over, depthTest: false }, cellOwn), 105);

  // ---- what is on it ----
  const slot = () => ({ node: null, x: 0, y: 0, row: 0, slide: false, foot: -1, sign: 127, r: 1, g: 0, b: 1, on: 0, near: 0, want: 0, want2: 0, sink: 0, lit: false, off: 0, value: 0, held: false, sure: 0, pop: 0 });
  const cells = Array.from({ length: SLOTS }, slot), foots = FOOTS.map((f, i) => { const s = slot(); s.foot = i; s.x = (i - 1.5) * PITCH; s.y = FOOTY; return s; }); let used = 0, rows = 0, noteRow = -1, noteSay = null, about = null;      // about: the bead a finger was at last. What it is stands in the line under the beads
  let tree = null, rev = NaN, page = null, pageRev = NaN, title = '', asked = 9, polled = 9, queue = [];
  const trail = [];      // the pages one came through, for Back
  // ---- where it is ----
  const P = V(), Q = new THREE.Quaternion(), aP = V(), aQ = new THREE.Quaternion(), root = V(), was = V(), vel = V(), off = V(); let far = 9, look3 = 0, slope = 0, slopeV = 0, level = FOOT, loud = 0;
  let open = false, hand = -1, free = false, a = 0, openT = 0, bad = 0, lost = 0, rest = 0, spent = [false, false], down = [0, 0], up = [0, 0], stray = 0, grace = 0, grab = -1, grabFar = 0, homeSick = 99, fresh = true, near = 0, cost = 0, floats = false, scroll = 0, run = 0, slide = 0, slideA = 1, ripN = 0, ticked = false;
  // ---- the two hands that may press ----
  const pen = () => ({ ok: false, seen: false, x: 0, y: 0, d: 9, dist: 9, armed: false, on: false, cell: null, last: null, t: 0, still: 0, sx: 0, sy: 0, ax: 0, ay: 0, moved: 0, way: 0, done: false, caught: false, v0: 0, y0: 0, vy: 0, py: 0, gone: 0, wand: false, trig: false, speed: 0 }), pens = [pen(), pen()]; let lastTap = 9;
  const pads = [{ o: V(), d: V(0, 0, -1), ok: false }, { o: V(), d: V(0, 0, -1), ok: false }];

  // ═══════════════════════════════════════════════════════════════ pages ═══
  const hueOf = (s, hue) => { hueC.setStyle(hue || '#B04BFF', THREE.LinearSRGBColorSpace); s.r = hueC.r; s.g = hueC.g; s.b = hueC.b; };
  function read() { asked = 0; try { const m = kit.menu(); if (m && m.pages) { tree = m; if (m.rev !== rev) { rev = m.rev; queue = []; for (const k in m.pages) { const p = m.pages[k]; if (!p) continue; queue.push(p); for (const n of p.rows || []) if (n && n.t !== 'gap') queue.push(n); } } } } catch (e) { console.warn('[sensorium] menu', e); } }
  /** Puts a page on the glass. way: 1 it comes from the right, -1 one goes back, 0 it is simply there */
  function lay(id, way = 0) {
    if (!tree) read(); const p = tree && (tree.pages[id] || tree.pages[tree.home]); if (!p) return false; const same = page === p.id && way === 0; if (!same) { scroll = run = 0; for (const c of cells) { c.on = c.near = c.want = c.want2 = c.sink = c.pop = c.sure = 0; } about = null; } page = p.id; pageRev = p.rev; title = p.word || ''; used = 0; let c = 0, r = 0;
    for (const n of p.rows || []) { if (!n) continue; if (n.t === 'gap') { if (c) { c = 0; r++; } continue; } if (used >= SLOTS) break; const s = cells[used++], wide = n.t === 'slide'; if (wide && c || c > 3) { c = 0; r++; } if (s.node !== n) { s.node = n; s.sure = 0; } s.slide = wide; s.row = r; s.x = wide ? 0 : (c - 1.5) * PITCH; s.y = TOP - PITCH * (r + 0.5); s.sign = wide ? 127 : sheets.sign(n.svg); hueOf(s, n.hue); s.lit = truth(n, 'lit'); s.off = truth(n, 'off') ? 1 : 0; if (wide) s.value = share_(n); if (!same) s.on = s.lit ? 1 : 0; if (wide) r++; else c++; }
    for (let i = used; i < SLOTS; i++) cells[i].node = null; if (c) r++; const say = p.note || ((p.rows || []).some((n) => n && n.does) ? '' : used ? null : EMPTY); noteRow = say !== null ? r++ : -1; noteSay = say; rows = r; if (way) { slide = way * 0.013; slideA = 0; } hueC.setStyle(p.hue || '#B04BFF', THREE.LinearSRGBColorSpace); polled = 9; lead.set(hueC.r, hueC.g, hueC.b); scroll = clamp(scroll, 0, most()); return true;
  }
  const lead = V(1, 0.07, 0.66), most = () => Math.max(0, rows - SEEN) * PITCH;
  function go(id) { if (!tree || !tree.pages[id] || id === page) return; trail.push(page); if (trail.length > 12) trail.shift(); lay(id, 1); }
  function goBack() { if (!tree) return false; const to = trail.pop() || (page !== tree.home ? tree.home : null); if (!to) return false; lay(to, -1); return true; }
  /** Five times a second it asks what is lit; what changed eases there. */
  function poll(dt) {
    asked += dt; polled += dt; if (asked > 0.25) read(); if (!page) { if (tree) lay(tree.home); return; } const p = tree && tree.pages[page]; if (!p) { if (tree) { trail.length = 0; lay(tree.home); } return; } if (p.rev !== pageRev) { lay(page); }
    if (polled > 0.2) { polled = 0; for (let i = 0; i < used; i++) { const s = cells[i], n = s.node; s.lit = truth(n, 'lit'); s.off = n.off && truth(n, 'off') ? 1 : 0; if (s.slide && !s.held) s.want = share_(n); } if (noteRow >= 0) { let w = tells(about); if (!w) try { w = typeof noteSay === 'function' ? noteSay() : noteSay; } catch { /* no words then */ } sheets.note(w || ''); } }
    for (let i = 0; i < used; i++) { const s = cells[i]; if (s.slide && !s.held) s.value = ease(s.value, s.want, dt, 0.09); if (s.sure > 0) s.sure -= dt; }
  }
  /** Words and signs of pages nobody has opened yet are drawn one a frame, so that no page costs anything when it comes. */
  function ahead(n = 1) { while (n-- > 0 && queue.length) { const o = queue.shift(); if (o.word) sheets.word(o.word); if (o.svg) sheets.sign(o.svg); } }

  // ═══════════════════════════════════════════════════════════════ where it stands ═══
  const eye = () => play.eye, aims = (i) => { if (!open || i === hand || hands[i].kind !== 'wand' || !pads[i].ok) return false; a_.copy(pads[i].o).applyMatrix4(back); b_.copy(pads[i].d).transformDirection(back); const k = b_.z < -0.05 ? -a_.z / b_.z : -1; return k > 0 && k < 1.8 && Math.abs(a_.x + b_.x * k) < HW + 0.012 && Math.abs(a_.y + b_.y * k) < HH + 0.012; }, held = (i) => !!(kit.mods.scopes && kit.mods.scopes.grips[i] && !aims(i) || play.toysHold && play.toysHold[i] || play.oraclesHold && play.oraclesHold[i] || kit.air && kit.air.mine && kit.air.mine[i]); let play = null, now = 0;
  /** A palm before the face with the fingers up, and looked at: the one gesture that means the menu. Hands that talk come close to it, but nobody looks at them, and they do not rest.
   *  The page has the rule (kit.raised), it asks the same for the menu that floats. 1: upright. 2: as one holds a phone, lower and laid back */
  let gaze = 0; const quick = [0, 0], sure = [false, false]; function raised(h) { if (!h.live || h.kind !== 'skin' || h.fist > 0.4) return 0; gaze = a_.copy(h.palm).sub(eye()).normalize().dot(play.look); if (kit.raised) return kit.raised(h, eye(), play.look); const d = a_.copy(h.palm).sub(eye()).length(); return d > 0.16 && d < 0.62 && -a_.divideScalar(d).dot(h.N) > 0.74 && gaze > 0.80 && h.F.y > 0.5 && h.N.y < 0.5 ? 1 : 0; }
  /** The other palm looks at the face as well: that is a book, or two hands that offer, and no menu. */
  const beside = (o) => -a_.copy(o.palm).sub(eye()).normalize().dot(o.N) > 0.45;
  function calls(dt) {
    const L = raised(hands[0]), gazeL = gaze, R = raised(hands[1]), gazeR = gaze, two = G && (G.heart > 0.3 || G.flower > 0.3 || G.press > 0.3 || G.strand > 0.3 || G.touch > 0.3), skin = kit.skins, on = skin && (skin[0].press > 0.3 || skin[1].press > 0.3), ins = kit.mods.instruments;
    for (let i = 0; i < 2; i++) { const h = hands[i]; quick[i] = h.live ? Math.max(h.speed, quick[i] * Math.exp(-dt / 0.9)) : 0; }
    for (let i = 0; i < 2; i++) {
      const h = hands[i], o = hands[1 - i], me = i ? R : L; down[i] = me ? 0 : down[i] + dt; if (down[i] > 0.25) spent[i] = false;
      // the other hand moves up here too: somebody talks, dances or reaches for something. Then, and when the head looks past the hand, this one has to stand longer and stiller
      const about = o.live && o.kind === 'skin' && o.palm.y > eye().y - 0.62, stirs = about && quick[1 - i] > 0.20, vague = stirs || (i ? gazeR : gazeL) < 0.87 || me === 1 && h.F.y < 0.68;
      const yes = me && (!open || free) && !floats && !(L && R) && !two && !on && !(about && o.speed > 0.6) && h.speed < (stirs ? 0.18 : me === 2 ? 0.15 : 0.32) && !(me === 2 && (stirs || about && beside(o))) && h.pinch < 0.5 && !held(i) && !(ins && ins.mine && ins.mine[i]) && !spent[i];
      up[i] = yes ? up[i] + dt : Math.max(0, up[i] - dt * 4); sure[i] = up[i] > (vague ? 0.62 : me === 2 ? 0.42 : 0.30); if (sure[i] && rest <= 0) { up[i] = 0; carry(i); }
    }
  }
  function carry(i) { if (!open || a < 0.02) begin(); hand = i; free = false; grab = -1; bad = lost = 0; grace = 0; label(); }
  function begin() { if (!tree) read(); if (homeSick > 20 || !page) { trail.length = 0; page = null; lay(tree ? tree.home : 'home'); } else lay(page); open = true; openT = 0; fresh = true; bad = lost = stray = 0; for (const p of pens) { p.armed = p.on = false; p.cell = p.last = null; } sound('open'); }
  /** sent: a bead sent it away. Then a palm that is still up does not get it back, it has to come down first */
  function hide(sent = true) { if (!open) return; letGo(); open = false; rest = 0.5; if (sent) spend(); hand = free ? -1 : hand; grab = -1; homeSick = 0; }
  const spend = () => { for (let i = 0; i < 2; i++) { spent[i] = true; up[i] = down[i] = 0; } };
  let turned = 0; const again = () => { turned = sheets.turn; for (let i = 0; i < used; i++) if (cells[i].node && !cells[i].slide) cells[i].sign = sheets.sign(cells[i].node.svg); foots.forEach((s, i) => { s.sign = sheets.sign(FOOTS[i][3]); }); label(); };
  const label = () => { foots[1].sign = sheets.sign(free ? HOLD[1] : FOOTS[1][3]); };

  // ---- 🎹 it makes room ---- a panel that hangs by itself stands neither before something that is played nor in it, but over it like a sheet of music, or beside it.
  // It looks again when something new was hung up, or was moved, or it has come along itself. Where somebody has put it by hand it stays until then
  const box = { a0: 0, a1: 0, b0: 0, b1: 0, d: 0 }, x_ = V(), z_ = V(), wrap = (a) => a - TAU * Math.round(a / TAU), played = () => { const A = kit.mods.instruments; return A && A.list || null; }; let seen_ = NaN;
  /** Where all of them are, as one number: another one means that something changed. NaN while somebody carries one */
  function census(l) { let s = 1; for (const I of l) { if (I.bye || !I.m || !(I.hw > 0)) continue; if (I.held) return NaN; s = (s * 31 + Math.round(I.at.x * 20) * 7 + Math.round(I.at.y * 20) * 131 + Math.round(I.at.z * 20) * 1031 + 1) % 1000003; } return s; }
  /** What an instrument covers, seen from the eye: turned from the way ahead, and up. false: out of reach */
  function covers(I, e, fx, fz) {
    if (I.bye || !I.m || !(I.hw > 0) || (box.d = d_.copy(I.at).sub(e).length()) > 1.4) return false; x_.setFromMatrixColumn(I.m, 0).normalize().multiplyScalar(I.hw); z_.setFromMatrixColumn(I.m, 2).normalize().multiplyScalar(I.hd); box.a0 = box.b0 = 9; box.a1 = box.b1 = -9;
    for (let k = 0; k < 4; k++) { d_.copy(I.at).addScaledVector(x_, k & 1 ? 1 : -1).addScaledVector(z_, k & 2 ? 1 : -1).sub(e); const a = Math.atan2(d_.z * fx - d_.x * fz, d_.x * fx + d_.z * fz), b = Math.atan2(d_.y, Math.hypot(d_.x, d_.z)); box.a0 = Math.min(box.a0, a); box.a1 = Math.max(box.a1, a); box.b0 = Math.min(box.b0, b); box.b1 = Math.max(box.b1, b); }
    return box.a1 - box.a0 < 3;
  }
  /** Is the place free for the panel, a: turned, b: up, at the distance k? The air between is a hand's breadth when both are equally far, less when the thing stands behind */
  const air_ = (k) => (Math.abs(box.d - k) < 0.25 ? 0.13 : 0.06), clear = (l, e, fx, fz, a, b, k) => { const w = HW / k, h = HH / k; for (const I of l) if (covers(I, e, fx, fz)) { const m = air_(k) - 0.01; if (a + w > box.a0 - m && a - w < box.a1 + m && b + h > box.b0 - m && b - h < box.b1 + m) return false; } return true; };
  /** Moves the wished place (c_) to the nearest free one. */
  function yieldTo(l, e) {
    const L_ = Math.hypot(play.look.x, play.look.z) || 1, fx = play.look.x / L_, fz = play.look.z / L_, k = clamp(x_.copy(c_).sub(e).length(), 0.40, 0.55), a = wrap(Math.atan2(x_.z * fx - x_.x * fz, x_.x * fx + x_.z * fz)), b = Math.atan2(x_.y, Math.hypot(x_.x, x_.z)); if (clear(l, e, fx, fz, a, b, k)) return;
    const w = HW / k, h = HH / k; let best = 9, A_ = a < 0 ? -0.95 : 0.95, B_ = 0.1; for (const I of l) { if (!covers(I, e, fx, fz)) continue; const m = air_(k), l_ = box.a0 - m - w, r = box.a1 + m + w, o = box.b1 + m + h; for (let q = 0; q < 5; q++) { const a2 = q === 0 ? a : q === 1 || q === 3 ? l_ : r, b2 = q === 0 ? o : q < 3 ? b : Math.min(o, b + 0.25); if (Math.abs(a2) > 1.0 || b2 > 0.30) continue; const cost_ = Math.abs(a2 - a) + 1.3 * Math.abs(b2 - b); if (cost_ < best && clear(l, e, fx, fz, a2, b2, k)) { best = cost_; A_ = a2; B_ = b2; } } }
    const c = Math.cos(B_) * k, s = Math.sin(A_), o = Math.cos(A_); c_.set(e.x + (fx * o - fz * s) * c, e.y + Math.sin(B_) * k, e.z + (fz * o + fx * s) * c);
  }
  /** A tip over something that is played, and beside the glass: that finger plays, however near the panel hangs. */
  function plays_(h) { const l = played(); if (!l) return false; for (const I of l) { if (I.bye || !I.inv || !(I.hw > 0)) continue; jointAt(h, TIP, x_).applyMatrix4(I.inv); const k = I.scale || 1; if (Math.abs(x_.x) * k < I.hw + 0.01 && Math.abs(x_.z) * k < I.hd + 0.01 && x_.y * k < 0.12 && x_.y * k > -0.05) return true; } return false; }

  /** Where it wants to be. On a hand: over the fingers and to the inside, so that the other index finger never reaches across the wrist that carries it. */
  function goal(dt) {
    const e = eye(); let tilt = DEEP;
    if (hand >= 0) {
      const h = hands[hand]; root.copy(h.palm); a_.copy(e).sub(h.palm).normalize();
      if (h.kind === 'wand') { c_.copy(h.palm).addScaledVector(UPV, 0.12 + HH * 0.35).addScaledVector(a_, 0.02); n_.copy(e).sub(c_).normalize(); u_.copy(UPV); }
      else { r_.set(-play.look.z, 0, play.look.x); if (r_.lengthSq() < 1e-4) r_.set(1, 0, 0); r_.normalize(); c_.copy(h.palm).addScaledVector(h.F, 0.055).addScaledVector(r_, -h.sgn * 0.045).addScaledVector(a_, 0.035); n_.copy(e).sub(c_).normalize().multiplyScalar(0.6).addScaledVector(h.N, 0.4).normalize(); u_.copy(h.F); }
    } else {
      c_.copy(aP); a_.copy(c_).sub(e); const d = a_.length(), behind = a_.dot(play.look) < 0; stray = grab < 0 && (d > 0.9 || behind) && !(near > 0) ? stray + dt : 0;
      if (stray > 1) { stray = 0; b_.set(play.look.x, 0, play.look.z); if (b_.lengthSq() < 1e-4) b_.set(0, 0, -1); b_.normalize(); c_.copy(e).addScaledVector(b_, 0.45); c_.x += -b_.z * 0.10; c_.z += b_.x * 0.10; c_.y = e.y - 0.17; seen_ = NaN; }
      else if (grab < 0 && d < 0.85) { const k = clamp(d, 0.40, 0.55); c_.copy(e).addScaledVector(a_, k / Math.max(d, 1e-3)); }
      const l = played(); if (l && l.length) { const s = census(l); if (grab >= 0) seen_ = s; else if (s === s && s !== seen_ && !(near > 0.02)) { yieldTo(l, e); seen_ = s; } } root.copy(c_); n_.copy(e).sub(c_).normalize(); u_.copy(UPV); tilt = DEEP * 0.5;
    }
    // never at the nose, never in the wall: along the line of sight, so that it stands where it is looked for
    a_.copy(c_).sub(e); let d = a_.length(); a_.divideScalar(d || 1); if (d < 0.28) { d = 0.28; if (a_.lengthSq() < 0.5) a_.copy(play.look); } if (look3++ % 3 === 0 || fresh) { const q = room.hit(e, a_, d + 0.12); far = q ? Math.max(0.20, q.d - 0.05) : 9; } if (d > far) d = far; c_.copy(e).addScaledVector(a_, d);
    // its face: its rows lie level for the eye that looks down on them (a level line in the room would look tilted from there), with a little of the hand's own lean in it. Only the way to it counts, not where the head turns, or the panel would roll with every glance
    b_.copy(UPV).addScaledVector(a_, -a_.y); if (b_.lengthSq() < 0.02) b_.set(play.look.x, 0, play.look.z); r_.crossVectors(b_, n_); if (r_.lengthSq() < 0.02) r_.set(-play.look.z, 0, play.look.x); r_.normalize(); b_.crossVectors(n_, r_); n_.multiplyScalar(Math.cos(tilt)).addScaledVector(b_, Math.sin(tilt)).normalize(); b_.crossVectors(n_, r_).normalize();
    d_.copy(u_).addScaledVector(n_, -u_.dot(n_)); let roll = d_.lengthSq() > 0.05 ? Math.atan2(-d_.dot(r_), d_.dot(b_)) * 0.35 : 0; roll = clamp(roll, -ROLL, ROLL); const cs = Math.cos(roll), sn = Math.sin(roll); d_.copy(b_).multiplyScalar(cs).addScaledVector(r_, -sn); r_.crossVectors(d_, n_).normalize(); m_.makeBasis(r_, d_, n_); q_.setFromRotationMatrix(m_);
  }
  /** It hangs on a short lead: 3 mm and a degree and a half of trembling never reach it, and what does reach it arrives without a jerk. Near a finger it is slower still, the beads stand for whoever aims. */
  function stand(dt, close) {
    goal(dt); if (fresh) { aP.copy(c_); aQ.copy(q_); P.copy(c_); Q.copy(q_); vel.set(0, 0, 0); was.copy(c_); slope = slopeV = 0; fresh = false; }
    if (hand >= 0 && lost > 0) { /* nobody sees the hand: it stays where it was */ } else { const l = a_.copy(c_).sub(aP).length(); if (l > 0.003) aP.addScaledVector(a_, 1 - 0.003 / l); const w = aQ.angleTo(q_); if (w > 0.026) aQ.slerp(q_, 1 - 0.026 / w); }
    const quick = grab >= 0, slow = close && !quick, k = 1 - Math.exp(-dt / (slow ? 0.26 : quick ? 0.03 : free ? 0.20 : 0.07)), kq = 1 - Math.exp(-dt / (slow ? 0.26 : quick ? 0.06 : 0.12)); P.lerp(aP, k); Q.slerp(aQ, kq);
    // grown out of the palm in 0.16 s
    const e = a * a * (3 - 2 * a), s = kit.calm() ? 1 : mix(0.42, 1, e); group.position.copy(kit.calm() ? P : a_.copy(root).lerp(P, mix(0.35, 1, e))); group.quaternion.copy(Q); group.scale.setScalar(s); group.updateMatrixWorld(true); back.copy(group.matrixWorld).invert();
    // the goo in it keeps level, late and a little too far, as goo does
    r_.set(1, 0, 0).applyQuaternion(Q); u_.set(0, 1, 0).applyQuaternion(Q); a_.copy(P).sub(was).divideScalar(dt); was.copy(P); const push = clamp(a_.sub(vel).dot(r_) / dt, -6, 6) * 0.05; vel.addScaledVector(a_, 1 - Math.exp(-dt / 0.05)); const want = clamp(-r_.y / Math.max(0.35, u_.y) - push, -0.55, 0.55);
    if (kit.calm()) { slope = ease(slope, want, dt, 0.4); slopeV = 0; } else { slopeV += ((want - slope) * 95 - slopeV * 5.5) * dt; slope = clamp(slope + slopeV * dt, -0.7, 0.7); }
  }

  // ═══════════════════════════════════════════════════════════════ touch ═══
  /** Where the wands point, straight from the session: a posed glove would be a frame late. */
  function wands() { pads[0].ok = pads[1].ok = false; if (hands[0].kind !== 'wand' && hands[1].kind !== 'wand') return; const s = renderer.xr.getSession(), f = renderer.xr.getFrame(), space = renderer.xr.getReferenceSpace(); if (!s || !f || !space) return;
    for (const src of s.inputSources) { const i = src.handedness === 'left' ? 0 : src.handedness === 'right' ? 1 : -1; if (i < 0 || src.hand || pads[i].ok) continue; let t = null; try { t = f.getPose(src.targetRaySpace, space); } catch { /* not in this frame */ } if (!t) continue; const o = t.transform.position, r = t.transform.orientation; pads[i].o.set(o.x, o.y, o.z); pads[i].d.set(0, 0, -1).applyQuaternion(qi.set(r.x, r.y, r.z, r.w)); pads[i].ok = true; } }
  const gap = (s, x, y) => { const cy = s.foot >= 0 ? s.y - 0.003 : s.y + scroll, dx = Math.max(0, Math.abs(x - s.x) - (s.slide ? TRAVEL / 2 + 0.01 : 0.0135)), dy = Math.max(0, Math.abs(y - cy) - (s.foot >= 0 ? 0.0105 : 0.0145)); return Math.hypot(dx, dy); };
  /** The cell a finger means: the nearest, up to 6 mm beside it; the one it already has keeps it for 5 mm more. The foot belongs to the foot, the rows to the rows. */
  function under(x, y, last) { let best = null, d0 = 0.006; if (y > FOOT) { for (let i = 0; i < used; i++) { const s = cells[i]; if (!s.node) continue; const cy = s.y + scroll; if (cy < FOOT + 0.004 || cy > TOP - 0.004) continue; const d = gap(s, x, y) - (s === last ? 0.005 : 0); if (d < d0) { d0 = d; best = s; } } } else for (const s of foots) { const d = gap(s, x, y) - (s === last ? 0.005 : 0); if (d < d0) { d0 = d; best = s; } } return best; }
  function ripple(x, y, w) { const r = ripN++ & 1 ? own.uRipB.value : own.uRipA.value; r.set(x, y, kit.calm() ? w * 0.4 : w, 1); }
  /** A drop that falls: one sound, higher when something has been done. */
  function sound(what) { const v = kit.mods.voice; if (!v || !v.on || v.hushed) { if (!v || !v.on) ticked = false; return; } try { if (!ticked) { ticked = true; v.bake('p-drop', 0.09, (ctx, t = 0) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(1250, t + 0.030); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.8, t + 0.003); g.gain.exponentialRampToValueAtTime(0.001, t + 0.085); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.09); }); } v.hit('DRY' in v ? v.DRY : 1, 'p-drop', what === 'done' ? 0.26 : 0.13, what === 'done' ? 1.33 : what === 'open' ? 0.75 : 1, P.x, P.y, P.z); } catch { ticked = false; } }
  /** Something has been pressed, once. */
  function fire(s, i) {
    lastTap = 0; s.pop = 1; kit.buzz(i, 0.6, 25); sound('done'); if (s.foot >= 0) { if (s.foot === 0) goBack(); else if (s.foot === 1) { if (free) holdOn(i); else loose(); } else if (s.foot === 2) silence(kit); else hide(true); return; }
    const n = s.node; if (!n) return; if (n.t === 'go') { go(n.page); return; } if (n.t !== 'bead') return; if (isLeave(n) && !(s.sure > 0)) { s.sure = 3; return; } s.sure = 0;
    try { n.press(i); } catch (e) { console.warn('[sensorium] ' + n.id, e); } polled = asked = 9;
  }
  function loose() { seen_ = NaN; spend(); free = true; hand = -1; grab = -1; stray = 0; label(); }
  /** Back onto a palm: the one that did not press. Without a hand to stand on it goes, and a raised palm brings it. */
  function holdOn(i) { const o = i >= 0 ? 1 - i : hands[0].live ? 0 : 1, h = hands[o]; if (!h.live) { hide(false); return; } free = false; hand = o; bad = lost = 0; grace = 1.5; label(); }
  /** Whatever is being pressed is let go of, without doing anything. */
  function letGo() { for (const p of pens) { if (p.on && p.cell && p.cell.held) { p.cell.held = false; try { p.cell.node.set(p.cell.value, true); } catch { /* it is gone */ } } p.on = p.armed = false; p.cell = null; } }

  function start(p, i, x, y) { p.on = true; p.t = p.still = p.moved = 0; p.sx = p.ax = x; p.sy = p.ay = p.py = y; p.vy = 0; p.way = 0; p.done = false; p.y0 = scroll; p.caught = Math.abs(run) > 0.04; run = 0; p.cell = under(x, y, p.last); ripple(x, y, 0.8); kit.buzz(i, 0.35, 20); sound('touch'); if (p.cell && p.cell.foot === 2) { p.done = true; fire(p.cell, i); } }      // Stop does not wait for the finger to leave
  function drag(p, i, dt) {
    const dx = p.x - p.sx, dy = p.y - p.sy, l = Math.hypot(dx, dy), s = p.cell; p.t += dt; p.moved = Math.max(p.moved, l); if (dt > 0) p.vy = ease(p.vy, (p.y - p.py) / dt, dt, 0.045); p.py = p.y;
    if (!p.way && !(p.done && s && !s.slide)) { if (s && s.slide && Math.abs(dx) > 0.005 && Math.abs(dx) > Math.abs(dy) * 0.8) { p.way = 3; p.v0 = s.value; s.held = true; } else if (l > 0.009) { p.way = Math.abs(dx) > Math.abs(dy) * 1.1 ? 2 : 1; p.sx = p.x; p.sy = p.y; p.y0 = scroll; } }
    if (p.way === 1) { const m = most(); let to = p.y0 + (p.y - p.sy); if (to < 0) to *= 0.35; else if (to > m) to = m + (to - m) * 0.35; scroll = to; }
    else if (p.way === 2) { if (!p.done && p.x - p.sx > 0.026) { p.done = true; if (goBack()) { lastTap = 0; kit.buzz(i, 0.5, 22); sound('done'); } } }
    else if (p.way === 3) { const v = ease(s.value, clamp(p.v0 + (p.x - p.sx) / TRAVEL), dt, 0.028); if (Math.abs(v - s.value) > 1e-4) { if (Math.floor(v * 10 + 1e-6) !== Math.floor(s.value * 10 + 1e-6)) kit.buzz(i, 0.2, 10); s.value = s.want = v; try { s.node.set(v, false); } catch (e) { console.warn('[sensorium] ' + s.node.id, e); } } }
    else if (!p.done && !p.caught && s && !s.slide) { if (Math.hypot(p.x - p.ax, p.y - p.ay) > 0.0045) { p.ax = p.x; p.ay = p.y; p.still = 0; } else p.still += dt; if (p.still > 0.14) { p.done = true; fire(s, i); } }
  }
  function finish(p, i, good) { const s = p.cell; p.on = false; if (p.way === 1) run = clamp(p.vy, -1.6, 1.6); else if (p.way === 3) { s.held = false; try { s.node.set(s.value, true); } catch (e) { console.warn('[sensorium]', e); } lastTap = 0; } else if (good && !p.way && !p.done && !p.caught && s && !s.slide && p.moved < 0.009) { p.done = true; fire(s, i); } p.cell = null; }

  function touch(dt) {
    lastTap += dt; near = 0; own.uTip.value.z = ease(own.uTip.value.z, 0, dt, 0.08); let close = 9; for (let i = 0; i < used; i++) cells[i].want2 = 0; for (const s of foots) s.want2 = 0; const ready = open && a > 0.9 && openT > 0.30; wands();
    for (let i = 0; i < 2; i++) {
      const p = pens[i], h = hands[i]; p.ok = false; p.dist = 9; if (!open || i === hand || h.kind !== 'skin' && h.kind !== 'wand' || held(i) && !kit.hold[i] && !p.on) { if (p.on) finish(p, i, false); p.armed = false; p.seen = false; p.last = null; continue; }
      if (!h.live) { p.gone += dt; if (p.on && p.gone > 0.12) finish(p, i, false); if (p.gone > 0.12) { p.armed = false; p.seen = false; } if (p.gone < 0.6) { p.dist = p.kept || 9; close = Math.min(close, p.dist); } continue; } p.gone = 0; let x, y, d, press, over_ = false;
      p.wand = h.kind === 'wand'; if (p.wand) {
        if (!pads[i].ok) { if (p.on) finish(p, i, false); continue; } a_.copy(pads[i].o).applyMatrix4(back); b_.copy(pads[i].d).transformDirection(back); const k = b_.z < -0.05 ? -a_.z / b_.z : -1; if (!(k > 0 && k < 1.8)) { if (p.on) finish(p, i, false); p.seen = false; continue; } x = a_.x + b_.x * k; y = a_.y + b_.y * k; d = 0; const pull = h.trig || 0, was_ = p.trig; p.trig = was_ ? pull > 0.4 : pull > 0.6; const inside = Math.abs(x) < HW + 0.012 && Math.abs(y) < HH + 0.012; p.dist = inside ? 0 : 9; press = p.trig; over_ = inside; if (!p.trig) p.armed = inside; p.reach = k;
      } else {
        jointAt(h, TIP, a_).applyMatrix4(back); x = a_.x; y = a_.y; d = a_.z; p.dist = Math.hypot(Math.max(0, Math.abs(x) - HW), Math.max(0, Math.abs(y) - HH), d > 0 ? d : Math.max(0, -d - 0.040)); p.speed = Math.hypot(h.v[TIP * 3], h.v[TIP * 3 + 1], h.v[TIP * 3 + 2]); over_ = Math.abs(x) < HW + 0.006 && Math.abs(y) < HH + 0.006; }
      const else_ = free && !p.wand && !over_ && !p.on && grab !== i && p.dist < 0.4 && plays_(h); if (else_) p.dist = 9; p.over = over_;
      // a finger trembles, and more so for a camera: calm when it is slow, close behind when it is quick
      if (!p.seen) { p.x = x; p.y = y; p.d = d; p.seen = true; } else { const v = Math.hypot(x - p.x, y - p.y) / dt, k = 1 - Math.exp(-dt / mix(0.045, 0.012, ss(0.10, 0.55, v))); p.x += (x - p.x) * k; p.y += (y - p.y) * k; p.d += (d - p.d) * (1 - Math.exp(-dt / 0.010)); } p.ok = true; p.kept = p.dist; close = Math.min(close, p.dist); d = p.d;
      const finger = p.wand || h.ext[1] > 0.6 && h.fist < 0.6;
      if (!p.wand) { if (over_ && d > 0.010 && finger) p.armed = true; else if (p.dist > 0.05 && !p.on) p.armed = false; press = d < 0.004; }
      if (p.on) { const out = Math.abs(p.x) > HW + 0.02 || Math.abs(p.y) > HH + 0.02; if (p.wand ? !press : d > 0.0075) finish(p, i, !out); else if (out || !p.wand && d < -0.040) finish(p, i, false); else drag(p, i, dt); }
      else if (press && p.armed && over_) { p.armed = false; const halt = under(x, y, null) === foots[2], still = hand < 0 || hands[hand].speed < 0.6, rested = lastTap > 0.18; if (halt ? open && a > 0.5 && (p.wand || finger && d > -0.120) && grab !== i : ready && still && rested && (p.wand || finger && p.speed < 1.4 && d > -0.030) && grab !== i) start(p, i, halt ? x : p.x, halt ? y : p.y); }      // whoever comes too fast, from behind or before it stands has to come again. Not for Stop: that is hit in a hurry, and a wrong one costs nothing
      // the light under the finger
      if (over_ && finger && (p.wand || d < 0.045 && d > -0.040) && ready) { const w = p.wand ? 1 : 1 - ss(0.006, 0.045, d), s = p.on ? p.cell : under(p.x, p.y, p.last); p.last = s; if (s) { s.want2 = Math.max(s.want2, p.on ? 1 : 0.35 + 0.55 * w); if (s.node && s.node !== about) { about = s.node; polled = 9; } } const T = own.uTip.value; T.x = p.x; T.y = p.y; T.z = Math.max(T.z, w); T.w = p.on ? 1 : 0; } else if (!p.on) p.last = null;
      // taking it by the rim, when it hangs in the air
      if (free && !p.on) { const pinch = p.wand ? h.trig > 0.6 : h.pinch > 0.62; let rim = false; if (p.wand) { const e = Math.max(Math.abs(x) - HW, Math.abs(y) - HH); rim = e > -0.004 && e < 0.02; } else { b_.copy(h.pp).applyMatrix4(back); const e = Math.max(Math.abs(b_.x) - HW, Math.abs(b_.y) - HH); rim = e > -0.014 && e < 0.022 && Math.abs(b_.z) < 0.045; if (rim && !else_) p.dist = Math.min(p.dist, 0.02); } if (grab < 0 && pinch && rim && !p.pin) { grab = i; grabFar = p.reach || 0.4; hold_(i, h); off.copy(aP).sub(d_); kit.buzz(i, 0.4, 20); } p.pin = pinch; if (grab === i && !(p.wand ? h.trig > 0.4 : h.pinch > 0.42)) grab = -1; }
    }
    if (grab >= 0) { const h = hands[grab]; if (!h.live && pens[grab].gone > 0.25 || !free) grab = -1; else if (h.live) { hold_(grab, h); aP.copy(d_).add(off); } }
    for (const s of foots) glow(s, dt); foots[2].on = 0.9; for (let i = 0; i < used; i++) glow(cells[i], dt); return close;
  }
  const hold_ = (i, h) => { if (h.kind === 'wand' && pads[i].ok) d_.copy(pads[i].o).addScaledVector(pads[i].d, grabFar); else d_.copy(h.pp); };
  function glow(s, dt) { s.near = ease(s.near, s.want2, dt, s.want2 > s.near ? 0.05 : 0.12); s.on = ease(s.on, s.lit ? 1 : 0, dt, 0.12); s.pop = Math.max(0, s.pop - dt / 0.32); let k = 0; for (const p of pens) if (p.on && p.cell === s && !p.way) k = p.wand ? 1 : clamp((LIFT - p.d) / LIFT); s.sink = ease(s.sink, k, dt, k > s.sink ? 0.02 : 0.09); }
  /** The bones of whoever points, in the panel's own frame, for the cut-out. */
  const BONES = [[7, 8], [8, 9], [6, 7], [3, 4], [2, 3], [11, 12], [16, 17], [0, 6], [0, 11], [0, 16], [0, 21], [12, 13]];
  function shade() { let n = 0; const m = play.level > 0 ? CAPS : 4; for (let i = 0; i < 2; i++) { const h = hands[i]; if (i === hand || n >= m || h.kind !== 'skin' || !(h.on > 0.3) || !(pens[i].dist < 0.32)) continue; for (let k = 0; k < BONES.length && n < m; k++, n++) { const [x, y] = BONES[k]; jointAt(h, x, a_).applyMatrix4(back); jointAt(h, y, b_).applyMatrix4(back); const w = x === 0 ? 1.0 : 1.12; caps.uCa.value[n].set(a_.x, a_.y, a_.z, h.r[x] * (x === 0 ? 0.8 : w)); caps.uCb.value[n].set(b_.x, b_.y, b_.z, h.r[y] * w * (x === 0 ? 1.25 : 1)); } } caps.uCaps.value = n; }

  // ═══════════════════════════════════════════════════════════════ what is drawn ═══
  let n = 0; function put(x, y, w, h, z, b0, b1, b2, b3, r, g, b, kind, alpha, clip, nr) { if (n >= MOST) return; const k = n++ * 4; A.array[k] = x; A.array[k + 1] = y; A.array[k + 2] = w; A.array[k + 3] = h; B.array[k] = b0; B.array[k + 1] = b1; B.array[k + 2] = b2; B.array[k + 3] = b3; C.array[k] = r; C.array[k + 1] = g; C.array[k + 2] = b; C.array[k + 3] = kind; D.array[k] = z; D.array[k + 1] = alpha; D.array[k + 2] = clip; D.array[k + 3] = nr; }
  /** cap: how high a capital stands. side: -1 begins at x, 0 around x. wide: no wider than this, the letters move together first */
  function text(s, x, y, cap, side, wide, r, g, b, alpha, clip, z = 0.002) { const w = sheets.word(s); if (!w) return; const k = cap / 28, l = Math.min(w.w * k, wide), h = 48 * k; put(x - (side < 0 ? 6 * k - l / 2 : 0), y, l, h, z, w.u, w.v, w.du, w.dv, r, g, b, 1, alpha, clip, 0); }
  function bead(s, x, y, size, alpha, clip) { const k = size * (1 + 0.10 * s.near + 0.10 * Math.sin(s.pop * Math.PI) - 0.07 * s.sink); put(x, y, k * 2 / 0.78, k * 2 / 0.78, mix(LIFT, 0.0005, s.sink), s.sign, Math.min(1, s.on + s.pop * 0.6), s.off, 0, s.r, s.g, s.b, 0, alpha, clip, s.near); }
  function paint(dt) {
    if (turned !== sheets.turn) again(); n = 0; slide = ease(slide, 0, dt, 0.05); slideA = Math.min(1, slideA + dt / 0.15); const at = slideA;
    for (let i = 0; i < 4; i++) { const s = foots[i], dim = i === 0 && !trail.length && tree && page === tree.home ? 1 : 0; s.off = ease(s.off, dim, dt, 0.1); bead(s, s.x, s.y + 0.0005, 0.0088, 1, 0); }
    for (let i = 0; i < 4; i++) { const s = foots[i]; text(i === 1 && free ? HOLD[0] : FOOTS[i][1], s.x, FOOTY - 0.0125, 0.0040, 0, PITCH - 0.003, 1, mix(0.90, 0.80, s.off), 1, 1 - 0.45 * s.off, 0); }
    for (let i = 0; i < used; i++) { const s = cells[i], y = s.y + scroll; if (y < FOOT - PITCH || y > TOP + PITCH) continue; if (s.slide) put(slide, y - 0.0050, TRAVEL + 0.028, 0.026, 0.0015, s.value, 0, 0, 0, s.r, s.g, s.b, 2, at, 1, s.near); else bead(s, s.x + slide, y + 0.0038, BEAD, at, 1); }
    for (let i = 0; i < used; i++) { const s = cells[i], y = s.y + scroll; if (y < FOOT - PITCH || y > TOP + PITCH) continue; const w = s.sure > 0 ? 'Sure?' : s.node.word, c = s.sure > 0 ? 0.62 : 1; if (s.slide) text(w, slide - TRAVEL / 2 - 0.004, y + 0.0098, 0.0043, -1, 0.09, 1, c, 1, at, 1); else text(w, s.x + slide, y - 0.0136, s.sure > 0 ? 0.0048 : 0.0042, 0, PITCH - 0.0012, 1, c, 1, at * (1 - 0.35 * s.off), 1); }
    if (noteRow >= 0) put(slide, TOP - PITCH * (noteRow + 0.5) + scroll, 0.138, 0.138 * 192 / 1024, 0.001, 0, 0, 0, 0, 1, 0.92, 1, 5, at, 1, 0);
    text(title, -0.0625 + slide, 0.0985, 0.0050, -1, 0.09, mix(1, lead.x, 0.25), mix(1, lead.y, 0.25), mix(1, lead.z, 0.25), at, 0);
    if (rows > SEEN) { const k = Math.min(8, rows - SEEN + 1), w = clamp(scroll / PITCH, 0, k - 1); for (let i = 0; i < k; i++) { const on = clamp(1 - Math.abs(w - i)); put(0.0610 - (k - 1 - i) * 0.0068, 0.0985, 0.0032 + 0.0030 * on, 0.0032, 0.0015, on, 0, 0, 0, 0.72, 0.36, 1, 3, 1, 0, 0); } }
    for (let i = 0; i < 2; i++) { const p = pens[i]; if (!p.ok || !open || openT < 0.3 || Math.abs(p.x) > HW || Math.abs(p.y) > HH || !p.wand && (p.d > 0.045 || p.d < -0.02 || hands[i].ext[1] < 0.6)) continue; const k = p.wand ? p.on ? 1 : 0.75 : 1 - clamp((p.d - 0.002) / 0.043), size = p.wand ? 0.016 : mix(0.036, 0.015, k); put(p.x, p.y, size, size, p.wand ? 0.006 : 0.0052, k, p.on ? 1 : 0, 0, 0, mix(lead.x, 1, 0.3), mix(lead.y, 1, 0.3), mix(lead.z, 1, 0.3), 4, ss(0, 0.35, k), 0, 0); }
    geo.instanceCount = n; A.needsUpdate = B.needsUpdate = C.needsUpdate = D.needsUpdate = true;
    const o = own, low = TOP - Math.min(rows, SEEN) * PITCH; level = ease(level, clamp(low - 0.022, FOOT - 0.002, -0.034), dt, 0.35); const v = kit.mods.voice; loud = ease(loud, v && v.on ? clamp(v.level || 0) : 0, dt, 0.15); o.uLevel.value = level + 0.004 * loud; o.uSlope.value = slope; o.uLoud.value = kit.calm() ? loud * 0.3 : loud; o.uRich.value = play.level > 0 ? 1 : 0.6; o.uHue.value.lerp(lead, 1 - Math.exp(-dt / 0.2)); for (const r of [o.uRipA.value, o.uRipB.value]) r.w = Math.max(0, r.w - dt / 0.55); uA.value = a;
  }

  // ═══════════════════════════════════════════════════════════════ one frame ═══
  function step(dt, t, play_) {
    const t0 = performance.now(); play = play_; now = t; if (!play.eye || !play.look) return; rest -= dt; homeSick += dt; const s = play.presenting ? renderer.xr.getSession() : null;
    if (!play.presenting) { if (open || a > 0) { open = false; a = 0; hand = -1; free = false; letGo(); group.visible = false; near = 0; } up[0] = up[1] = 0; if (queue.length) ahead(); return; }
    if (s && s.visibilityState && s.visibilityState !== 'visible') { letGo(); up[0] = up[1] = 0; group.visible = false; near = 0; return; }      // the headset shows its own menu: no finger reaches this one
    if ((look3 & 31) === 0) floats = play.noRide === undefined ? kit.store.get('menu') === 'float' : !play.noRide; if (!open) look3++; calls(dt);
    if (open) {
      openT += dt; homeSick = 0; grace -= dt; const f = Math.min(hands[0].fist, hands[1].fist); if (hands[0].live && hands[1].live && f > 0.7) { hide(false); }      // both fists mean stop, and the menu goes with everything else
      else if (hand >= 0) { const h = hands[hand], pinned = pens[1 - hand].dist < 0.06; lost = h.live ? 0 : lost + dt; if (h.kind === 'wand') { if (lost > 1.2) hide(false); } else { let turned = false; if (h.live) { a_.copy(h.palm).sub(eye()); const l = a_.length() || 1; turned = -a_.dot(h.N) / l < 0.45 || h.palm.y < eye().y - 0.62; } bad = turned && grace <= 0 ? bad + dt : Math.max(0, bad - dt * 2); if (pinned) { bad = Math.min(bad, 0.1); lost = Math.min(lost, 0.05); } else if (bad > 0.35 || lost > 0.6) hide(false); } }
    }
    a = clamp(a + (open ? dt / 0.16 : -dt / 0.13)); group.visible = a > 0.004; if (!group.visible) { if (!open) { hand = -1; free = false; } near = 0; caps.uCaps.value = 0; if (queue.length) ahead(); cost += (performance.now() - t0 - cost) * 0.05; return; }
    const close = Math.min(pens[0].dist, pens[1].dist); stand(dt, close < 0.05); poll(dt); if (!open) { for (const p of pens) p.ok = false; } const d = touch(dt); near = open ? 1 - ss(0.05, 0.16, d) : 0;
    if (Math.abs(run) > 0.0005 || scroll < 0 || scroll > most() || scroll % PITCH) { if (!pens.some((p) => p.on && p.way === 1)) { scroll += run * dt; run *= Math.exp(-dt / 0.32); const m = most(), to = scroll < 0 ? 0 : scroll > m ? m : Math.abs(run) < 0.09 ? Math.round(scroll / PITCH) * PITCH : -1; if (to >= 0) { run *= Math.exp(-dt / 0.05); scroll = ease(scroll, to, dt, 0.08); if (Math.abs(scroll - to) < 1e-4) { scroll = to; run = 0; } } } }
    shade(); paint(dt);
    // whose hands these are for the rest of this frame. A hand that carries the panel takes part in nothing that needs two: with the other one in the lap the tide would run
    if (open) { const M = kit.mute; if (hand >= 0) { kit.hold[hand] = 'palm'; M.hand[hand] = Math.max(M.hand[hand], 1); M.pair = 1; } for (let i = 0; i < 2; i++) { const p = pens[i]; if (i === hand || !(p.dist < 0.16) && grab !== i) continue; M.hand[i] = Math.max(M.hand[i], 1); M.pair = 1; const e_ = hands[i].ext, aims = p.on || grab === i || p.over && e_[1] - (e_[2] + e_[3] + e_[4]) / 3 > 0.3; M.cross = Math.max(M.cross, hand >= 0 || aims ? 2 : 1); if ((p.dist < 0.10 || p.on || grab === i) && !held(i)) kit.hold[i] = 'palm'; } }
    cost += (performance.now() - t0 - cost) * 0.05;
  }
  /** At most one sheet goes to the graphics chip in a frame. -> true when one did, so that nobody else sends one now */
  function upload() { if (!group.visible && !(sheets.I.dirty && !queue.length || sheets.T.dirty && !queue.length)) return false; for (const s of [sheets.T, sheets.I, sheets.N]) if (s.dirty) { s.dirty = false; s.t.needsUpdate = true; renderer.initTexture(s.t); return true; } return false; }
  async function warm() {
    const nap = () => new Promise((r) => setTimeout(r, 20)); if (document.fonts && document.fonts.load) await Promise.race([Promise.all([document.fonts.load(FACE, 'Aa'), document.fonts.load(LINE, 'Aa')]).catch(() => {}), new Promise((r) => setTimeout(r, 1200))]);
    read(); for (const f of FOOTS) { sheets.word(f[1]); } FOOTS.forEach((f, i) => { foots[i].sign = sheets.sign(f[3]); hueOf(foots[i], f[2]); }); sheets.word(HOLD[0]); sheets.sign(HOLD[1]); sheets.word('Sure?'); while (queue.length) { ahead(6); await nap(); }
    const was_ = group.visible; group.visible = true; geo.instanceCount = 1; try { if (renderer.compileAsync) await Promise.race([renderer.compileAsync(group, kit.camera, kit.scene), new Promise((r) => setTimeout(r, 4000))]); } catch (e) { console.warn('[sensorium] palm', e.message); } group.visible = was_; for (const s of [sheets.I, sheets.T, sheets.N]) { s.dirty = false; s.t.needsUpdate = true; renderer.initTexture(s.t); await nap(); }
  }

  const find = (id) => { for (let i = 0; i < used; i++) if (cells[i].node && cells[i].node.id === id) return cells[i]; const k = FOOTS.findIndex((f) => f[0] === id); return k < 0 ? null : foots[k]; };
  const api = { group, step, upload, warm, hide: () => hide(true),
    /** A palm asked for it (the page may also have seen one). It does not come back to a palm that has just sent it away. */
    /** For somebody who saw a palm go up. A bare hand is judged here all the same (calls): a gesture that opens on a talking hand is worse than one that comes a moment later */
    call(i) { if (!kit.presenting() || open && !free || rest > 0 || spent[i] || hands[i].kind === 'skin' && !sure[i]) return false; carry(i); return true; },
    toggle(i) { if (!kit.presenting()) return false; if (open) { hide(true); spent[0] = spent[1] = false; return false; } rest = 0; carry(i); return true; },
    /** Shows a page. i: the hand that carries it, or -1: it hangs in the air, and stays on the hand it is on */
    show(id, i = -1) { if (!kit.presenting()) return false; read(); if (!tree) return false; if (!open) { if (i >= 0) carry(i); else { begin(); seen_ = NaN; hand = -1; free = true; grab = -1; const e = kit.me.eye || kit.me.p, l = kit.me.look; b_.set(l.x, 0, l.z); if (b_.lengthSq() < 1e-4) b_.set(0, 0, -1); b_.normalize(); aP.copy(e).addScaledVector(b_, 0.46); aP.y = e.y - 0.15; P.copy(aP); play = play || { eye: e, look: l, level: 3 }; label(); } trail.length = 0; } else if (i >= 0 && i !== hand) carry(i); if (id && tree.pages[id]) { if (page !== id) { if (page) trail.push(page); lay(id, 1); } } return true; },
    get open() { return open; }, get hand() { return open ? hand : -1; }, get free() { return open && free; }, get near() { return near; },
    /** Does this controller point at the glass? Then whatever its hand holds gives way, as it does for a finger that comes close. */
    aims, get cost() { return cost; }, get page() { return page; },
    bench: {
      press(id) { const s = find(id); if (!s) return false; fire(s, -1); return true; }, page(id) { if (!tree) read(); return lay(id); }, scroll(r) { scroll = clamp(r * PITCH, 0, most()); run = 0; },
      cell(id) { const s = find(id); if (!s) return null; const y = s.foot >= 0 ? s.y : s.y + scroll; return V(s.x, y, 0).applyMatrix4(group.matrixWorld); }, at(x, y, z) { return V(x, y, z).applyMatrix4(group.matrixWorld); },
      state() { return { open, hand, free, page, a: +a.toFixed(2), openT, near, scroll: +scroll.toFixed(4), rows, trail: [...trail], cells: cells.slice(0, used).map((s) => s.node.id), draws: n, full: sheets.full, pens: pens.map((p) => ({ ok: p.ok, on: p.on, way: p.way, x: +p.x.toFixed(4), y: +p.y.toFixed(4), d: +p.d.toFixed(4), dist: +p.dist.toFixed(3), armed: p.armed, cell: p.cell && (p.cell.node ? p.cell.node.id : FOOTS[p.cell.foot][0]) })), P: P.toArray(), Q: Q.toArray(), slope, up: [...up], floats }; }, sheets
    } };
  return api;
}

// ═══════════════════════════════════════════════════════════════ 💋 the same pages on a page ═══
const CSS = `.gooplay { display: flex; flex-direction: column; gap: 10px; padding: 12px 14px 16px; border-radius: 28px; color: var(--milk, #F6E9FF); background: radial-gradient(130% 80% at 8% 0%, rgba(176, 75, 255, .26), rgba(176, 75, 255, 0) 60%), radial-gradient(120% 70% at 100% 100%, rgba(255, 18, 168, .20), rgba(255, 18, 168, 0) 62%), rgba(12, 5, 28, .94); border: 1.5px solid transparent; background-clip: padding-box; box-shadow: 0 0 0 1.5px rgba(214, 92, 255, .55), 0 0 26px rgba(138, 43, 255, .35), inset 0 0 22px rgba(18, 212, 255, .10); overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #B04BFF transparent; }
:is(#sheet, .gooplay) header { position: sticky; top: -12px; z-index: 2; margin: -12px -14px 0; padding: 12px 14px 8px; display: flex; align-items: center; gap: 8px; background: linear-gradient(rgba(16, 6, 36, .98) 76%, rgba(16, 6, 36, 0)); }
:is(#sheet, .gooplay) h2 { flex: 1; margin: 0; font: 700 19px/1.2 var(--body, system-ui); color: #FFE6FA; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
:is(#sheet, .gooplay) header button { flex: none; min-width: 44px; height: 44px; padding: 0; display: grid; place-items: center; border-radius: 999px; border: 0; cursor: pointer; color: #fff; font: 700 14px/1 var(--body, system-ui); background: radial-gradient(circle at 30% 22%, rgba(255, 255, 255, .42), rgba(255, 255, 255, 0) 28%), rgba(56, 16, 92, .95); box-shadow: inset 0 0 0 1.5px var(--hue, #B04BFF), inset 0 -8px 14px color-mix(in srgb, var(--hue, #B04BFF) 40%, transparent); }
:is(#sheet, .gooplay) header .halt { --hue: #FF2A73; padding: 0 16px; background: radial-gradient(circle at 24% 18%, rgba(255, 255, 255, .5), rgba(255, 255, 255, 0) 26%), #C4004A; } :is(#sheet, .gooplay) header svg { width: 22px; height: 22px; fill: none; stroke: #fff; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
:is(#sheet, .gooplay) .rows { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px 6px; align-items: start; } :is(#sheet, .gooplay) .rows > .br { grid-column: 1; }
:is(#sheet, .gooplay) .bead { width: 100%; min-height: 72px; font: 700 13px/1.15 var(--body, system-ui); text-transform: none; letter-spacing: 0; align-content: start; } :is(#sheet, .gooplay) .bead i { width: 50px; height: 50px; } :is(#sheet, .gooplay) .bead svg { width: 28px; height: 28px; } :is(#sheet, .gooplay) .bead span { display: block; max-width: none; overflow-wrap: normal; } :is(#sheet, .gooplay) .bead[data-off] { opacity: .5; } :is(#sheet, .gooplay) .bead[data-go] i::after { content: ''; position: absolute; } :is(#sheet, .gooplay) .bead[data-sure] span { color: #FF9CCB; }
:is(#sheet, .gooplay) .draw { grid-column: 1 / -1; display: grid; gap: 2px; font: 700 14px/1.2 var(--body, system-ui); } :is(#sheet, .gooplay) input[type=range] { --v: 50%; -webkit-appearance: none; appearance: none; width: 100%; height: 44px; margin: 0; background: none; cursor: pointer; touch-action: pan-y; }
:is(#sheet, .gooplay) input[type=range]::-webkit-slider-runnable-track { height: 16px; border-radius: 99px; background: linear-gradient(rgba(255, 255, 255, .30), rgba(255, 255, 255, 0) 45%), linear-gradient(90deg, color-mix(in srgb, var(--hue) 45%, #2A0B55), var(--hue) var(--v), #1A0935 var(--v)); box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--hue) 70%, #6A2BFF); } :is(#sheet, .gooplay) input[type=range]::-moz-range-track { height: 16px; border-radius: 99px; background: linear-gradient(90deg, color-mix(in srgb, var(--hue) 45%, #2A0B55), var(--hue) var(--v), #1A0935 var(--v)); box-shadow: inset 0 0 0 1.5px var(--hue); }
:is(#sheet, .gooplay) input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 30px; height: 30px; margin-top: -7px; border-radius: 50%; border: 0; background: radial-gradient(circle at 32% 24%, #fff, rgba(255, 255, 255, 0) 30%), radial-gradient(circle at 50% 60%, var(--hue), color-mix(in srgb, var(--hue) 45%, #1B0A2A)); box-shadow: 0 0 14px var(--hue), inset 0 0 0 2px rgba(255, 255, 255, .8); } :is(#sheet, .gooplay) input[type=range]::-moz-range-thumb { width: 28px; height: 28px; border: 2px solid #fff; border-radius: 50%; background: var(--hue); }
:is(#sheet, .gooplay) { scroll-padding: 64px 0 74px; } :is(#sheet, .gooplay) .note { position: sticky; bottom: -16px; z-index: 1; margin: 0 -14px -16px; padding: 10px 16px 14px; min-height: 38px; box-sizing: content-box; display: grid; place-items: center; font-size: 14px; line-height: 1.35; text-align: center; text-wrap: balance; color: #FFE0FA; background: linear-gradient(rgba(14, 5, 32, 0), rgba(14, 5, 32, .97) 22%); } :is(#sheet, .gooplay) .note:empty { display: none; } :is(#sheet, .gooplay) :focus-visible { outline: 3px solid var(--cyan, #12D4FF); outline-offset: 2px; border-radius: 16px; } :is(#sheet, .gooplay) h2:focus-visible { outline: none; }
@media (prefers-reduced-motion: reduce) { :is(#sheet, .gooplay) * { transition: none !important; } }`;

export function makeSheet(kit, el) {
  if (!document.getElementById('gooplay-css')) { const s = document.createElement('style'); s.id = 'gooplay-css'; s.textContent = CSS; document.head.append(s); } el.classList.add('gooplay');
  const make = (tag, more = {}, ...inside) => { const o = Object.assign(document.createElement(tag), more); o.append(...inside); return o; }, svg = (d) => { const N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg'), p = document.createElementNS(N, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d || ''); s.append(p); return s; };
  const icon = (label, d, act) => { const b = make('button', { type: 'button', title: label, onclick: act }, svg(d)); b.setAttribute('aria-label', label); return b; };
  let page = null, rev = NaN, open_ = false, timer = 0, bits = [], from = null, about = null, noteSay = null, told = '', toldT = 0, parked = false; const trail = [], tree = () => { try { return kit.menu(); } catch { return null; } };
  const back = icon('Back', FOOTS[0][3], () => { const m = tree(), to = trail.pop() || m && m.home; if (to) build(to, true); }), head = make('h2', { tabIndex: -1 }), halt = make('button', { type: 'button', className: 'halt', textContent: 'Stop', onclick: () => { silence(kit); refresh(); } }), shut = icon('Close', FOOTS[3][3], () => api.close()), rows = make('div', { className: 'rows' }); halt.setAttribute('aria-label', 'Stop all sound'); const line = make('p', { className: 'note' }); line.setAttribute('role', 'status'); line.onclick = () => { el.scrollTop = el.scrollHeight; };      // it lies over the last beads while the sheet is short: a press meant for one of them brings them up
  el.replaceChildren(make('header', {}, back, head, halt, shut), rows, line);
  /** What was said has the line first, then the bead under the pointer or the focus, then what the page itself has to say. A reader hears of the bead by its description, so then the line keeps still. */
  function speak() { const said_ = toldT > performance.now(); let w = said_ ? told : tells(about); const own = !!w && !said_; if (!w) try { w = typeof noteSay === 'function' ? noteSay() : noteSay; } catch { /* no words then */ } attr(line, 'aria-live', own ? 'off' : 'polite'); words(line, w || ''); }
  let still = false; const aim = (n) => { if (!n.does || about === n || still) return; about = n; speak(); };
  const attr = (o, k, v) => { if (v === null) { if (o.hasAttribute(k)) o.removeAttribute(k); } else if (o.getAttribute(k) !== v) o.setAttribute(k, v); }, words = (o, s) => { if (o.textContent !== s) o.textContent = s; };
  function build(id, focus) {
    const m = tree(), p = m && (m.pages[id] || m.pages[m.home]); if (!p) return false; const had = document.activeElement && rows.contains(document.activeElement) ? document.activeElement.dataset.id : null, top = page === p.id ? el.scrollTop : 0; if (page !== p.id) { about = null; toldT = 0; } page = p.id; rev = p.rev; bits = []; const out = []; let c = 0, br = false;
    for (const n of p.rows || []) { if (!n) continue; if (n.t === 'gap') { br = c > 0; c = 0; continue; }
      if (n.t === 'slide') { const r = make('input', { type: 'range', min: 0, max: 1, step: 0.01 }), l = make('label', { className: 'draw' }, make('span', { textContent: n.word }), r); r.dataset.id = n.id; r.style.setProperty('--hue', n.hue || '#B04BFF'); const say = (done) => { r.style.setProperty('--v', r.value * 100 + '%'); try { n.set(+r.value, done); } catch (e) { console.warn('[sensorium] ' + n.id, e); } }; r.addEventListener('input', () => { bit.held = true; say(false); }); r.addEventListener('change', () => { bit.held = false; say(true); }); const bit = { n, r, held: false }; bits.push(bit); out.push(l); c = 0; br = false; continue; }
      const word = make('span', { textContent: n.word }), b = make('button', { type: 'button', className: 'bead' + (br ? ' br' : '') }, make('i', {}, svg(n.svg)), word), bit = { n, b, word, sure: 0 }; br = false; c = (c + 1) % 4 || 4; b.dataset.id = n.id; if (n.t === 'go') b.dataset.go = ''; b.style.setProperty('--hue', n.hue || '#B04BFF'); if (n.does) { b.title = n.does; b.setAttribute('aria-description', n.does); for (const k of ['pointerenter', 'focus', 'click']) b.addEventListener(k, () => aim(n)); }
      b.addEventListener('click', (ev) => { if (n.t === 'go') { trail.push(page); build(n.page, true); return; } if (isLeave(n) && !(bit.sure > performance.now())) { bit.sure = performance.now() + 3000; refresh(); return; } bit.sure = 0; try { n.press(-1); } catch (e) { console.warn('[sensorium] ' + n.id, e); } refresh(); if (ev.detail && kit.canvas) kit.canvas.focus({ preventScroll: true }); /* whoever came with a mouse or a finger plays on in the room: left on the bead, the next Enter would send the instrument away again */ }); bits.push(bit); out.push(b); }
    noteSay = p.note || (bits.length ? '' : EMPTY); if (about) about = (p.rows || []).find((n) => n && n.id === about.id) || null;
    rows.replaceChildren(...out); words(head, p.word || ''); head.style.fontSize = (p.word || '').length > 11 ? 'min(14px, 3.9vw)' : ''; back.style.visibility = p.id === m.home && !trail.length ? 'hidden' : ''; el.scrollTop = top; refresh(true); if (had || focus || parked && document.activeElement === shut) { const o = had && [...rows.querySelectorAll('[data-id]')].find((q) => q.dataset.id === had) || rows.querySelector('button, input'); parked = !o; still = !had && !!p.still; (o || shut).focus({ preventScroll: true }); still = false; }      /* a page may ask that its first bead, only because the focus has to begin somewhere, does not speak over what the page itself has to say */ return true;
  }
  function refresh(once) {
    if (!open_) return; const m = tree(), p = m && m.pages[page]; if (!p) { if (m) build(m.home); return; } if (p.rev !== rev && !once) { build(page); return; }
    speak(); for (const q of bits) { const n = q.n; if (q.r) { if (!q.held) { const v = String(Math.round(share_(n) * 100) / 100); if (q.r.value !== v) q.r.value = v; q.r.style.setProperty('--v', q.r.value * 100 + '%'); } continue; } const sure = q.sure > performance.now(); words(q.word, sure ? 'Sure?' : n.word); attr(q.b, 'aria-label', sure ? `${n.word}: press again to be sure` : null); attr(q.b, 'aria-pressed', n.t === 'bead' || n.lit ? String(truth(n, 'lit')) : null); attr(q.b, 'data-off', truth(n, 'off') ? '' : null); attr(q.b, 'data-sure', sure ? '' : null); }
  }
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); silence(kit); api.close(); const s = kit.mods.snap; if (s && s.on) { s.free(); kit.changed(); } } });      // Escape is silence wherever it is pressed, and closes this as well
  const api = { get page() { return open_ ? page : null; }, get isOpen() { return open_; }, refresh, /** the page has something to say, and its own line is behind this sheet */ said(text, sec = 6) { told = text; toldT = performance.now() + sec * 1000; if (open_) speak(); },
    open(id) { const m = tree(); if (!m) return false; if (!open_) { from = document.activeElement; trail.length = 0; about = null; } else if (page && page !== id) trail.push(page); open_ = true; toldT = 0; el.hidden = false; build(id || m.home, true); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) refresh(); }, 250); if (kit.changed) kit.changed(); return true; },
    close() { if (!open_) return; const mine = el.contains(document.activeElement); open_ = false; el.hidden = true; clearInterval(timer); if (mine) (from && from.isConnected && from !== document.body && from.offsetParent ? from : kit.canvas).focus({ preventScroll: true }); from = null; if (kit.changed) kit.changed(); },
    toggle(id) { if (open_ && (!id || page === id)) api.close(); else api.open(id); return open_; } };
  return api;
}
