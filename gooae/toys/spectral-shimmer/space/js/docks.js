// 🌀 The floating docks: a curved pill of dark glass under your gaze, panels that rise from it, a small palette on the wrist,
// and toasts. Where things sit and what a ray touches is docks.plan.js; the pictures are icons.js; this file is the glass itself.
//
// Each piece of glass is two draws. The first is the glass with its words and pictures, a canvas that is painted again only when
// something on it changed. The second is everything that moves (knobs, numbers, switches, the dial, hover light), drawn by a
// shader from one small instance buffer: dragging a slider or watching the trails breathe never touches a canvas.
import { knob, toSlider, fromSlider, show } from './state.js';
import { REST, EM, PAD, TABS, RIM, PANELS, SWEEP, WRIST, BAR_EL, INSET, layout, barLayout, wristLayout, handleLayout, sheetY, maxScroll, pick, onGlass, slideAt, dialAt, rayOnSheet, pointOnSheet, polar, turn, slots, strayed,
  flatPlan, lifeNow, lifeDial, lifeText } from './docks.plan.js';
import { icon, picture, lawGradient, C } from './icons.js';

const BODY = 'Nunito, ui-rounded, system-ui, sans-serif', PIXEL = 'Silkscreen, ui-monospace, monospace';
const PPM = [1300, 1700, 2100];          // canvas pixels per metre of glass, by quality
const MAX_BITS = 128, FLAT_D = 0.6, OVER = 1000;
const K = { glyph: 0, glow: 1, slider: 2, toggle: 3, dial: 4, grab: 5, bar: 6 }, CLIP = 16;

const BEND = `uniform float uBend;
vec3 bend(vec2 p,float lift){float a=p.x*uBend;return uBend<1e-4?vec3(p,lift):vec3(sin(a)*(1./uBend-lift),p.y,1./uBend-cos(a)*(1./uBend-lift));}`;
const GOO = `vec3 goo(float t){t=fract(t)*4.;vec3 a=vec3(1.,.294,.749),b=vec3(.69,0.,1.),c=vec3(.145,.85,1.),d=vec3(.91,1.,.396);
return t<1.?mix(a,b,t):t<2.?mix(b,c,t-1.):t<3.?mix(c,d,t-2.):mix(d,a,t-3.);}
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return min(max(q.x,q.y),0.)+length(max(q,0.))-r;}`;
// `o` is premultiplied and as it looks (sRGB); light may be brighter than it covers. Handed over in linear light, whatever the target wants
const OUT = `float m=max(o.a,max(o.r,max(o.g,max(o.b,1e-4))));gl_FragColor=vec4(sRGBTransferEOTF(vec4(o.rgb/m,1.)).rgb,1.);
#include <colorspace_fragment>
gl_FragColor=vec4(gl_FragColor.rgb*m,o.a);`;

const GLASS_V = `${BEND} uniform vec2 uHalf;uniform vec4 uRim;varying vec2 vP;varying vec3 vEye;
void main(){vP=mix(-uHalf-uRim.xy,uHalf+uRim.zw,position.xy+.5);vec3 q=bend(vP,0.);vEye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-q;gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}`;
const GLASS_F = `uniform sampler2D uMap;uniform vec2 uHalf,uSheet;uniform vec4 uBody;uniform float uRadius,uAlpha,uTime,uInk;varying vec2 vP;varying vec3 vEye;
${GOO}
void main(){
float d=box(vP,uHalf,uRadius),px=max(fwidth(d),1e-5),in_=clamp(.5-d/px,0.,1.),up=vP.y/uHalf.y*.5+.5;
vec3 e=normalize(vEye);float film=dot(e.xy,vec2(.8,.6))+vP.x*.7+vP.y*1.1+uTime*.015;vec3 rim=goo(film);
// the glass: dusk at the top, void below, a thin film of colour in it that slides as your head moves
vec3 g=mix(vec3(.052,.02,.085),vec3(.165,.05,.235),up*up);g+=goo(film*.6+.3)*.035;
g+=rim*exp(d*150.)*.2;
g+=vec3(1.)*.085*smoothstep(0.,.02,vP.y-uHalf.y+.026+vP.x*vP.x*.05/max(uHalf.x*uHalf.x,.01))*step(d,0.);
vec2 s=(vP-e.xy*vec2(.5,.3)-vec2(0.,uHalf.y*.4))/vec2(.3,.09);g+=vec3(.85,.7,1.)*.05*exp(-dot(s,s));
float line=smoothstep(.0011+px*.5,.0011-px*.5,abs(d+.0013));g=mix(g,rim*(.72+.28*up)+.12*up,line*.92);
float a=mix(.95,1.,line);
// its canvas: a fixed head, and under it a body that scrolls behind soft edges. Gradients come from vP, so the seam between them keeps its mip level
float sy=uHalf.y-vP.y,roll=step(uBody.x,sy)*step(sy,uBody.y),end=uBody.w;
vec2 uv=vec2((vP.x+uHalf.x)/uSheet.x,1.-(sy+roll*uBody.z)/uSheet.y);
vec4 t=textureGrad(uMap,uv,dFdx(vP)/uSheet,dFdy(vP)/uSheet)*uInk;
if(sy>uBody.y)t*=0.;
t*=mix(1.,clamp((sy-uBody.x)/.012,0.,1.),roll*clamp(uBody.z/.01,0.,1.))*mix(1.,clamp((uBody.y-sy)/.03,0.,1.),roll*clamp((end-uBody.z)/.01,0.,1.));
if(!gl_FrontFacing)t*=0.;
g=g*(1.-t.a)+t.rgb;a=mix(a,1.,t.a);
// round it: a soft dark breath, so it reads on white paper, with a rumour of its rim's colour
float out_=max(d,0.),edge=smoothstep(.033,.012,out_),sh=.42*exp(-out_*85.)*edge;
vec4 o=mix(vec4(mix(vec3(.05,.0,.09),rim,.34*exp(-out_*120.))*sh,sh),vec4(g*a,a),in_)*uAlpha;
if(o.a<.012)discard;
${OUT}}`;

const BITS_V = `${BEND} attribute vec4 aRect,aData,aTint,aMore;uniform vec2 uClip;varying vec2 vQ,vUv;varying float vY;flat varying vec4 vRect,vData,vTint,vMore;
void main(){vec2 c=position.xy*2.;vQ=c*aRect.zw;vRect=aRect;vData=aData;vTint=aTint;vMore=aMore;vUv=mix(aMore.xy,aMore.zw,position.xy+.5);vec2 p=aRect.xy+vQ;vY=p.y;
gl_Position=projectionMatrix*modelViewMatrix*vec4(bend(p,.0016),1.);}`;
const BITS_F = `uniform sampler2D uAtlas;uniform vec2 uClip;uniform float uAlpha,uTime;varying vec2 vQ,vUv;varying float vY;flat varying vec4 vRect,vData,vTint,vMore;
${GOO}
vec4 over(vec4 a,vec4 b){return b+a*(1.-b.a);}
vec4 solid(vec3 c,float a){return vec4(c*a,a);}
void main(){
float kind=vData.x,val=vData.y,hot=vData.z,soft=1.;
if(kind>15.5){kind-=16.;soft=smoothstep(uClip.x+.002,uClip.x-.006,vY)*smoothstep(uClip.y-.002,uClip.y+.012,vY);}
vec2 q=vQ,h=vRect.zw;float px=max(fwidth(q.x),1e-5);vec4 o=vec4(0.);
#define AA(d) clamp(.5-(d)/px,0.,1.)
if(kind<.5){o=solid(vTint.rgb,texture2D(uAtlas,vUv).a*vTint.a);}
else if(kind<1.5){ // light under a hand
float d=box(q,h-.01,vData.w);o=solid(mix(vTint.rgb,vec3(1.),.4),AA(abs(d+.0009)-.0011)*.85);
o.rgb+=vTint.rgb*(.1+.16*val)*AA(d)+goo(q.x*1.6+q.y*2.+uTime*.12)*exp(-abs(d)*(d<0.?190.:260.))*.5;o*=hot;}
else if(kind<2.5){ // a slider: rail, light in it, a drop of milk glass on it
float half_=h.x-${INSET},x=(q.x+half_)/(2.*half_),r=.0052,dim=vTint.a,rail=box(q,vec2(h.x-.004,r),r);
o=solid(vec3(.03,.008,.055),AA(rail)*.9);o=over(o,solid(vec3(.96,.91,1.),AA(abs(rail+.0006)-.0007)*.24));
float lo=min(val,vMore.x),hi=max(val,vMore.x),in_=AA(rail+.0012);
if(vMore.y>.5)o=over(o,solid(clamp(abs(mod(x*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.)*.75+.25,in_));
else{float f=in_*smoothstep(lo-px/half_,lo,x)*smoothstep(hi+px/half_,hi,x);o=over(o,solid(mix(vec3(.45,0.,.79),vec3(1.,.294,.749),(x-lo)/max(hi-lo,.001))*(1.+.35*smoothstep(0.,.003,q.y)),f));}
if(vMore.x>.001)o=over(o,solid(vec3(.96,.91,1.),AA(box(q-vec2((vMore.x*2.-1.)*half_,0.),vec2(.0011,.0085),.001))*.75));
vec2 k=q-vec2((val*2.-1.)*half_,0.);float R=.0125+.0022*hot,b=length(k)-R;
o=over(o,solid(vec3(.02,0.,.05),.55*exp(-max(length(k+vec2(0.,.0015))-R,0.)*420.)*step(0.,b)));
vec3 milk=mix(vec3(.8,.62,.98),vec3(1.,.98,1.),smoothstep(-R,R*.7,k.y));if(vMore.y>.5)milk=mix(milk,clamp(abs(mod(val*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.),.0+.8*step(length(k),R*.55));
o=over(o,solid(milk,AA(b)));o=over(o,solid(vec3(.91,1.,.396),AA(abs(b-.0016)-.0013)*hot));
o.rgb+=vec3(.91,1.,.396)*.35*hot*exp(-max(b,0.)*330.)*(1.-AA(b));o*=dim;}
else if(kind<3.5){float r=h.y-.002,d=box(q,h-.002,r);
o=solid(mix(vec3(.04,.012,.07),vec3(.91,1.,.396),val),AA(d));o=over(o,solid(mix(vec3(.96,.91,1.),vec3(1.),val),AA(abs(d+.0008)-.0009)*mix(.5,.9,val)));
vec2 k=q-vec2(mix(-1.,1.,val)*(h.x-h.y),0.);float R=r-.0036;vec3 c=mix(mix(vec3(.62,.5,.75),vec3(.9,.82,.97),k.y/R*.5+.5),vec3(.06,.03,.09),val);o=over(o,solid(c,AA(length(k)-R)));o*=vTint.a;}
else if(kind<4.5){ // 🔥 the dial: how long light lives, set by the knob, breathing where it is right now
float r=length(q),a=atan(q.x,q.y)/${SWEEP.toFixed(5)}+.5,Rc=vMore.z,w=.0098,now=vMore.x,held=vMore.y;
float ae=clamp(a,0.,1.);vec2 cap=vec2(sin((ae-.5)*${SWEEP.toFixed(5)}),cos((ae-.5)*${SWEEP.toFixed(5)}))*Rc;float d=(a>0.&&a<1.?abs(r-Rc):length(q-cap))-w;
o=solid(vec3(.03,.008,.055),AA(d)*.92);o=over(o,solid(vec3(.96,.91,1.),AA(abs(d+.0006)-.0007)*.26));
float lit=mix(smoothstep(val+px*3.,val,a),1.,held),wave=.5+.5*sin(a*26.-uTime*2.2);vec3 c=mix(goo(.02+ae*.72),mix(vec3(.91,1.,.396),vec3(0.,.94,.78),wave),held);
o=over(o,solid(c*(.92+.2*smoothstep(0.,.004,Rc-r+.004)),AA(d+.0022)*lit));
o.rgb+=c*lit*.5*exp(-max(d,0.)*150.)*(1.-AA(d))*smoothstep(-.02,.03,ae)*step(-.02,a)*step(a,1.02);
if(held<.5){float na=(now-.5)*${SWEEP.toFixed(5)};vec2 n=q-vec2(sin(na),cos(na))*Rc;float nd=length(n);
if(abs(now-val)>.004){float in2=step(min(now,val),a)*step(a,max(now,val));o=over(o,solid(vec3(1.),AA(abs(r-Rc)-.0021)*in2*.75));o=over(o,solid(vec3(.91,1.,.396),AA(nd-.0062)));o.rgb+=vec3(.91,1.,.396)*.8*exp(-max(nd-.005,0.)*190.);}
float ka=(val-.5)*${SWEEP.toFixed(5)};vec2 k=q-vec2(sin(ka),cos(ka))*Rc;float R=.0145+.002*hot,b=length(k)-R;o=over(o,solid(vec3(.02,0.,.05),.5*exp(-max(b,0.)*380.)*step(0.,b)));
o=over(o,solid(mix(vec3(.8,.62,.98),vec3(1.,.98,1.),smoothstep(-R,R*.7,k.y)),AA(b)));o=over(o,solid(vec3(.91,1.,.396),AA(abs(b-.0016)-.0014)*hot));}}
else if(kind<5.5){float r=.0036+.0016*hot,d=box(q-vec2(0.,.006),vec2(mix(.052,.066,hot),r),r);vec3 c=mix(vec3(.96,.91,1.),vec3(.91,1.,.396),hot);
o=solid(vec3(.03,.0,.06),.6*exp(-max(d,0.)*300.));o=over(o,solid(c,AA(d)*mix(.8,1.,hot)));o.rgb+=c*.3*hot*exp(-max(d,0.)*170.)*(1.-AA(d));}
else{float d=box(q,h-.001,h.x-.001);o=solid(vTint.rgb,AA(d)*vTint.a);}
o*=soft*uAlpha;if(max(o.a,max(o.r,max(o.g,o.b)))<.004)discard;
${OUT}}`;

// ---- painting a sheet ---- all text goes through here, so nothing can be cut off or fall under its size
/** `prints` keeps every little picture once it has been drawn: choosing a world must not paint 28 landscapes again. */
function painter(c, k, prints) {
  const X = (v) => v * k;
  const scene = (e, x, y, w, h, r) => {
    const W = Math.round(X(w)), H = Math.round(X(h)), key = e.v === 'laser' ? '' : e.art + '/' + e.v + '/' + W + 'x' + H; let p = key && prints.get(key);
    if (!p) { p = document.createElement('canvas'); p.width = W; p.height = H; picture(p.getContext('2d'), e.art, e.v, 0, 0, W, H, X(r), e.hue); if (key) prints.set(key, p); }
    c.drawImage(p, Math.round(X(x)), Math.round(X(y)));
  };
  const text = (s, x, y, size, colour, { font = BODY, weight = 700, align = 'left', max = 9 } = {}) => {
    c.font = `${weight} ${X(size)}px ${font}`; c.fillStyle = colour; c.textBaseline = 'middle'; c.textAlign = align;
    let w = c.measureText(s).width, q = Math.min(1, X(max) / w);
    if (q < 0.78) { while (s.length > 2 && (w = c.measureText(s + '…').width) > X(max) / 0.78) s = s.slice(0, -1); s += '…'; q = Math.min(1, X(max) / w); }
    c.save(); c.translate(X(x), X(y)); c.scale(q, 1); c.fillText(s, 0, 0); c.restore(); return w * q / k;
  };
  const round = (x, y, w, h, r) => { c.beginPath(); c.roundRect(X(x), X(y), X(w), X(h), X(Math.min(r, w / 2, h / 2))); };
  const sign = (name, x, y, s, colour) => icon(c, name, X(x), X(y), X(s), colour);
  /** Quiet glass, or lime when chosen: nothing says "this one" louder in a dark room. */
  const button = (x, y, w, h, r, on) => {
    round(x, y, w, h, r);
    if (on) { const g = c.createLinearGradient(0, X(y), 0, X(y + h)); g.addColorStop(0, '#F6FFB8'); g.addColorStop(0.42, C.lime); g.addColorStop(1, '#C9EE2E'); c.fillStyle = g; c.fill(); return; }
    const g = c.createLinearGradient(0, X(y), 0, X(y + h)); g.addColorStop(0, 'rgba(244,233,255,.17)'); g.addColorStop(0.5, 'rgba(217,165,255,.09)'); g.addColorStop(1, 'rgba(217,165,255,.05)'); c.fillStyle = g; c.fill();
    round(x + 0.0006, y + 0.0006, w - 0.0012, h - 0.0012, r); c.strokeStyle = 'rgba(244,233,255,.2)'; c.lineWidth = X(0.0009); c.stroke();
  };
  /** The site's pink jelly button. */
  const jelly = (x, y, w, h, r) => {
    round(x, y + 0.003, w, h - 0.003, r); c.fillStyle = C.purple; c.fill(); round(x, y, w, h - 0.004, r); const g = c.createLinearGradient(X(x), X(y), X(x + w * 0.3), X(y + h)); g.addColorStop(0, C.pink); g.addColorStop(1, C.magenta); c.fillStyle = g; c.fill();
    c.save(); c.clip(); const q = c.createLinearGradient(0, X(y), 0, X(y + h * 0.5)); q.addColorStop(0, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); round(x + 0.004, y + 0.002, w - 0.008, h * 0.42, r); c.fillStyle = q; c.fill(); c.restore();
  };
  const DRAW = {
    word(e, y) { text(e.label, e.x + 0.002, y + 0.013, EM, C.fae, { max: e.w }); },
    title(e, y) { text(e.label.toUpperCase(), e.x + 0.004, y + e.h / 2, 0.029, C.lime, { font: PIXEL, weight: 400, max: e.w }); },
    tab(e, y) { button(e.x, y, e.w, e.h, 1, e.on); text(e.label.toUpperCase(), e.x + e.w / 2, y + e.h / 2, EM, e.on ? C.void : C.milk, { font: PIXEL, weight: 400, align: 'center', max: e.w - 0.02 }); },
    close(e, y) { button(e.x, y, e.w, e.h, 1); sign('close', e.x + e.w / 2, y + e.h / 2, 0.024, C.milk); },
    tile(e, y) {
      const ink = e.on ? C.void : C.milk, mid = e.x + e.w / 2;
      if (e.art === 'tool') { button(e.x, y, e.w, e.h, 0.014, e.on); sign(e.v, mid, y + 0.0275, 0.04, ink); text(e.label, mid, y + e.h - 0.0165, EM, ink, { align: 'center', max: e.w - 0.01 }); return; }
      const parts = e.art === 'world' ? wrap(e.label, e.w - 0.012) : [e.label], low = 0.0245 * parts.length + 0.0065, b = 0.0035;
      round(e.x, y, e.w, e.h, 0.014); c.fillStyle = e.on ? C.lime : 'rgba(244,233,255,.1)'; c.fill();
      scene(e, e.x + b, y + b, e.w - 2 * b, e.h - low - b, 0.0105);
      if (!e.on) { round(e.x + 0.0006, y + 0.0006, e.w - 0.0012, e.h - 0.0012, 0.0136); c.strokeStyle = 'rgba(244,233,255,.22)'; c.lineWidth = X(0.0009); c.stroke(); }
      parts.forEach((s, i) => text(s, mid, y + e.h - low + 0.0125 + i * 0.0245, EM, ink, { align: 'center', max: e.w - 0.01 }));
    },
    chip(e, y) {
      button(e.x, y, e.w, e.h, 0.014, e.on); const ink = e.on ? C.void : C.milk, cy = y + e.h / 2;
      if (e.art === 'law') { scene(e, e.x + 0.007, cy - 0.0135, 0.027, 0.027, 0.0135); text(e.label, e.x + 0.041, cy, EM, ink, { max: e.w - 0.046 }); }
      else if (e.art === 'trail') { round(e.x + 0.004, y + 0.004, 0.096, e.h - 0.008, 0.0105); c.fillStyle = '#12061d'; c.fill(); scene(e, e.x + 0.004, y + 0.004, 0.096, e.h - 0.008, 0.0105); text(e.label, e.x + 0.108, cy, EM, ink, { max: e.w - 0.114 }); }
      else text(e.label, e.x + e.w / 2, cy, EM, ink, { align: 'center', max: e.w - 0.012 });
    },
    more(e, y) { jelly(e.x, y, e.w, e.h, 0.02); sign('knobs', e.x + 0.052, y + e.h / 2, 0.036, '#fff'); text(e.label, e.x + 0.088, y + e.h / 2, 0.028, '#fff', { weight: 800, max: e.w - 0.13 }); sign('next', e.x + e.w - 0.03, y + e.h / 2, 0.022, '#fff'); },
    slider(e, y) { text(e.label, e.x + 0.004, y + 0.0145, EM, C.milk, { max: e.w - 0.13 }); },
    toggle(e, y) { const a = e.art ? 0.036 : 0; if (a) sign(e.art, e.x + 0.018, y + e.h / 2, 0.028, C.fae); text(e.label, e.x + 0.004 + a, y + e.h / 2, EM, C.milk, { max: e.w - 0.078 - a }); },
    choice(e, y) { sign(e.art, e.x + 0.018, y + e.h / 2, 0.028, C.fae); text(e.label, e.x + 0.04, y + e.h / 2, EM, C.milk, { max: 0.24 }); button(e.x + e.w - 0.17, y + 0.003, 0.17, e.h - 0.006, 1); text(e.value, e.x + e.w - 0.085, y + e.h / 2, EM, C.lime, { align: 'center', max: 0.15 }); },
    act(e, y) { button(e.x, y, e.w, e.h, 0.02, e.on); const s = Math.min(0.03, e.h * 0.62), ink = e.on ? C.void : C.milk; sign(e.art, e.x + 0.012 + s / 2, y + e.h / 2, s, e.on ? C.void : C.fae); text(e.label, e.x + 0.02 + s, y + e.h / 2, EM, ink, { max: e.w - s - 0.028 }); },
    hold(e, y) {
      const x = e.x + e.w / 2, m = y + e.h / 2, r = 0.063; button(x - r, m - r, 2 * r, 2 * r, 1, e.on);
      if (e.on) { sign('hold', x, m - 0.012, 0.062, C.void); text('HELD', x, m + 0.029, EM, C.void, { font: PIXEL, weight: 400, align: 'center' }); } else text('HOLD', x, m + 0.029, EM, C.fae, { font: PIXEL, weight: 400, align: 'center' });
    },
    dial(e, y) { // small marks at one second, ten, a minute
      const x = e.x + e.w / 2, m = y + e.h / 2; c.fillStyle = 'rgba(244,233,255,.55)';
      for (const s of [1, 10, 60]) { const a = (toSlider('trail', s) - 0.5) * SWEEP; c.beginPath(); c.arc(X(x + Math.sin(a) * 0.0755), X(m - Math.cos(a) * 0.0755), X(0.0017), 0, 7); c.fill(); }
    },
    bar(e, y) {
      const x = e.x + e.w / 2; if (e.on) { round(e.x + 0.002, y + 0.002, e.w - 0.004, e.h - 0.004, 0.022); c.fillStyle = 'rgba(244,233,255,.13)'; c.fill(); c.strokeStyle = 'rgba(232,255,101,.75)'; c.lineWidth = X(0.0013); c.stroke(); }
      const quiet = !!(e.do.act || e.do.pin || e.do.hide); sign(e.art, x, y + 0.032, 0.041, e.on ? C.lime : e.id === 'mutate' ? C.pink : quiet ? C.fae : C.milk); text(e.label, x, y + e.h - 0.0165, EM, e.on ? C.lime : C.milk, { align: 'center', max: e.w - 0.001 });
    },
    rule(e, y) { const g = c.createLinearGradient(0, X(y), 0, X(y + e.h)); g.addColorStop(0, 'rgba(217,165,255,0)'); g.addColorStop(0.5, 'rgba(217,165,255,.6)'); g.addColorStop(1, 'rgba(217,165,255,0)'); c.fillStyle = g; c.fillRect(X(e.x - 0.0007), X(y), X(0.0014), X(e.h)); },
    swatch(e, y) {
      const x = X(e.x + e.w / 2), m = X(y + e.h / 2), r = X(e.w / 2 - 0.007); c.save(); c.beginPath(); c.arc(x, m, r, 0, 7); c.clip(); c.fillStyle = lawGradient(c, e.law, e.hue, x - r, m - r, x + r, m + r); c.fillRect(x - r, m - r, 2 * r, 2 * r);
      const g = c.createRadialGradient(x - r * 0.35, m - r * 0.5, 0, x - r * 0.35, m - r * 0.5, r); g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - r, m - r, 2 * r, 2 * r); c.restore();
      c.beginPath(); c.arc(x, m, r + X(e.on ? 0.004 : 0), 0, 7); c.strokeStyle = e.on ? C.lime : 'rgba(255,255,255,.35)'; c.lineWidth = X(e.on ? 0.0035 : 0.001); c.stroke();
    },
    note(e, y) { text(e.label, e.x + e.w / 2, y + e.h / 2, 0.027, C.milk, { weight: 700, align: 'center', max: e.w }); }
  };
  /** Two lines where a name wants two: at its own dot, else at the space nearest the middle. */
  const wrap = (s, max) => {
    if (s.includes(' · ')) return s.split(' · ');
    c.font = `700 ${X(EM)}px ${BODY}`; if (c.measureText(s).width <= X(max) * 1.04) return [s];
    const at = [...s].map((ch, i) => (ch === ' ' ? i : -1)).filter((i) => i > 0).sort((a, b) => Math.abs(a - s.length / 2) - Math.abs(b - s.length / 2))[0]; return at ? [s.slice(0, at), s.slice(at + 1)] : [s];
  };
  const one = (e, y) => { if (!DRAW[e.kind]) return; c.globalAlpha = e.dim ? 0.42 : 1; DRAW[e.kind](e, y); c.globalAlpha = 1; };
  return { one, sheet(lay) { for (const e of lay.items) one(e, e.s ? lay.head + e.y : e.y); }, width(s, size, weight = 700, font = BODY) { c.font = `${weight} ${X(size)}px ${font}`; return c.measureText(s).width / k; } };
}

const COMFORT = [['seat', 'Seated height', 1], ['turnStyle', 'Turning', 1], ['moveStyle', 'Walking', 1], ['swapHands', 'Left-handed', 1], ['vignette', 'Comfort vignette', 1],
  ['enterVR', 'Enter VR'], ['enterAR', 'Your Room (AR)'], ['recentre', 'Recentre'], ['copyRecipe', 'Copy recipe']];

/** The docks. An action is a function, or { now, press }: `now` (a value or a function giving one) is shown beside it, true/false as a
 *  switch and text as it is. An action that is not there is not shown. */
export function makeDocks({ THREE, state, actions = {}, quality = 1, still: calm = false }) {
  let still = calm;
  const { P } = state, ppm = PPM[Math.max(0, Math.min(2, Math.round(quality)))], V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
  const object = new THREE.Group(); object.name = 'docks';
  const plane = new THREE.PlaneGeometry(1, 1, 36, 1), share = { uTime: { value: 0 }, uBend: { value: 1 / REST } }, trash = [plane];
  const head = { p: V(), q: Q(), yaw: 0, known: false }, last = V(), e1 = new THREE.Euler(), v1 = V(), v2 = V(), v3 = V(), q1 = Q(), q2 = Q(), m1 = new THREE.Matrix4(), on1 = { t: 0, x: 0, y: 0 };
  let now = 0, flat = null, wasFlat = null, shown = true, pinned = false, moving = false, waiting = 0, pace = 0, stale = true, soft = false, polled = 0, life = 3, saidUntil = 0, regroup = false;

  // ---- numbers: one small atlas for every value that changes while you watch ----
  const GLYPHS = '0123456789.-skHz', atlas = (() => {
    const c = document.createElement('canvas'), g = c.getContext('2d'), at = new Map(), px = 60, tex = new THREE.CanvasTexture(c); c.width = 1024; c.height = 80;
    tex.colorSpace = THREE.NoColorSpace; tex.premultiplyAlpha = true; tex.anisotropy = 4;
    const draw = () => { g.clearRect(0, 0, 1024, 80); g.font = `400 ${px}px ${PIXEL}`; g.fillStyle = '#fff'; g.textBaseline = 'middle'; let x = 6;
      for (const ch of GLYPHS) { const w = g.measureText(ch).width; g.fillText(ch, x, 42); at.set(ch, { u0: (x - 3) / 1024, u1: (x + w + 3) / 1024, w: w / px, over: 3 / px }); x += w + 12; } tex.needsUpdate = true; };
    draw(); return { tex, at, draw, tall: 80 / px };
  })(); trash.push(atlas.tex);

  // ---- one piece of glass ----
  function makeSheet(name) {
    const root = new THREE.Group(), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'); canvas.width = canvas.height = 8;
    root.renderOrder = OVER;               // three sorts by the nearest group first: without this the paint (10) would run over the words
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.NoColorSpace; tex.premultiplyAlpha = true; tex.anisotropy = 4;
    const blend = { transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, depthWrite: false, depthTest: !flat };
    const alpha = { value: 0 }, clip = { value: new THREE.Vector2() };
    const glass = new THREE.Mesh(plane, new THREE.ShaderMaterial({ ...blend, side: THREE.DoubleSide, vertexShader: GLASS_V, fragmentShader: GLASS_F,
      uniforms: { ...share, uAlpha: alpha, uMap: { value: tex }, uHalf: { value: new THREE.Vector2(0.1, 0.1) }, uSheet: { value: new THREE.Vector2(1, 1) }, uBody: { value: new THREE.Vector4() }, uRim: { value: new THREE.Vector4(RIM.side, RIM.side, RIM.side, RIM.top) }, uRadius: { value: 0.03 }, uInk: { value: 0 } } }));
    const geo = new THREE.InstancedBufferGeometry(); geo.index = plane.index; geo.setAttribute('position', plane.getAttribute('position'));
    const bits = ['aRect', 'aData', 'aTint', 'aMore'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BITS * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; }); geo.instanceCount = 0;
    const lively = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...blend, vertexShader: BITS_V, fragmentShader: BITS_F, uniforms: { ...share, uAlpha: alpha, uClip: clip, uAtlas: { value: atlas.tex } } }));
    glass.frustumCulled = lively.frustumCulled = false; root.add(glass, lively); root.visible = false; object.add(root); trash.push(tex, glass.material, lively.material, geo);
    return { name, root, canvas, ctx, tex, glass, lively, bits, alpha, clip, lay: null, sig: '', tab: null, dirty: true, busy: true, scroll: 0, speed: 0, want: false, ease: 0, hush: 1, texts: new Map(), glows: [], switches: new Map(),
      // where it wants to stand; `offP/offQ/offS` is what is left of the last sudden change of mind, melting away
      toP: V(), toQ: Q(), toS: 1, atP: V(), atQ: Q(), atS: 1, offP: V(), offQ: Q(), offS: 1, melt: false, slot: { az: 0, el: 0 }, spot: { x: 0, y: 0 }, free: null, inverse: new THREE.Matrix4(), size: 1 };
  }
  const bar = makeSheet('bar'), wrist = makeSheet('wrist'), toast = makeSheet('toast'), handle = makeSheet('handle'), sheets = [bar, wrist, toast, handle], panels = new Map(); let opened = [];
  const panel = (name) => { let s = panels.get(name); if (!s) { s = makeSheet(name); panels.set(name, s); sheets.push(s); } return s; };

  // ---- what is on them ----
  const read = (a) => (a && typeof a === 'object' ? (typeof a.now === 'function' ? a.now() : a.now) : a && typeof a.now === 'function' ? a.now() : undefined);
  const comfort = () => COMFORT.filter(([k]) => actions[k]).map(([k, label, flips]) => { const value = read(actions[k]); return { k, label, flips: !!flips && value !== undefined, value }; });
  const act = (k) => { const a = actions[k]; if (typeof a === 'function') a(); else if (a && a.press) a.press(); else if (k === 'mutate') state.mutate(); };
  const lawsSeen = ['path', 'gooae', 'angle'].map((law) => ({ law, hue: 0 })).concat([85, 190, 320].map((hue) => ({ law: 'laser', hue }))); let lawAt = 0;
  function rememberLaw() { // the newest colour goes in front, and what it was already on the palette moves up
    const c = { law: P.colorLaw, hue: P.colorLaw === 'laser' ? Math.round(P.hue) : 0 }, i = lawsSeen.findIndex((e) => e.law === c.law && Math.abs(e.hue - c.hue) < 8);
    if (i >= 0) { lawsSeen[i].hue = c.hue; return; } lawsSeen.unshift(c); lawsSeen.length = 6;
  }
  function lay(s) {
    const plan = flat && flat.plan;
    s.lay = s === bar ? barLayout({ open: opened, pinned, rows: plan ? plan.rows : 1, acts: ['undo', 'clear', 'mutate', flat ? 'hide' : 'pin', 'exit'].filter((k) => k === 'pin' || k === 'hide' || k === 'mutate' || actions[k]) }) : s === wrist ? wristLayout({ P, last: lawsSeen })
      : s === toast ? s.lay : s === handle ? handleLayout() : layout(s.name, { P, world: state.world, tab: s.tab, comfort: s.name === 'room' ? comfort() : [], view: plan && plan.view });
    if (!s.lay) return;
    let sig = s.lay.h.toFixed(4) + s.lay.w.toFixed(4) + s.lay.content.toFixed(4);
    for (const e of s.lay.items) { if (e.v === 'laser') e.hue = P.hue; sig += '|' + e.id + (e.on ? '+' : '') + (e.dim ? '-' : '') + (e.value || '') + (e.label || '') + (e.hue !== undefined ? Math.round(e.hue) : ''); }
    if (sig !== s.sig) { s.sig = sig; s.dirty = true; } s.busy = true; s.scroll = Math.min(s.scroll, maxScroll(s.lay));
    const u = s.glass.material.uniforms, l = s.lay; u.uHalf.value.set(l.w / 2, l.h / 2); u.uRadius.value = s === bar ? Math.min(0.05, l.h / 2) : s === toast || s === handle ? l.h / 2 : 0.03; u.uRim.value.y = s === wrist || s === toast || s === handle ? RIM.side : RIM.under;
    s.clip.value.set(l.h / 2 - l.head, l.h / 2 - l.head - l.view);
  }
  // while nothing else is to be painted, one picture a frame is made ready for panels nobody has opened yet
  const prints = new Map(), nook = document.createElement('canvas').getContext('2d'); let ahead = null, readied = 0;
  function prepare() {
    if (!ahead) ahead = PANELS.flatMap((name) => (TABS[name] || [[null]]).flatMap(([tab]) => layout(name, { P, world: -1, tab }).items.filter((e) => e.art && e.art !== 'tool' && (e.kind === 'tile' || e.kind === 'chip'))));
    if (readied < ahead.length) painter(nook, ppm, prints).one(ahead[readied++], 0);
  }
  function paint(s) {
    const l = s.lay, tall = l.head ? l.head + l.content + PAD : l.h, k = Math.min(ppm, 4000 / tall), w = Math.ceil(l.w * k), h = Math.ceil(tall * k), c = s.ctx;
    if (s.canvas.width !== w || s.canvas.height !== h) { s.tex.dispose(); s.canvas.width = w; s.canvas.height = h; } else c.clearRect(0, 0, w, h);   // a texture's size is fixed at birth
    painter(c, k, prints).sheet(l); s.tex.needsUpdate = true; s.dirty = false;
    const u = s.glass.material.uniforms; u.uSheet.value.set(w / k, h / k); u.uInk.value = 1;
  }

  // ---- everything that moves ----
  let n = 0, target = null;
  function bit(x, y, hw, hh, kind, value, hot, extra, r = 1, g = 1, b = 1, a = 1, u = 0, v = 0, m = 0, w = 0) {
    if (n >= MAX_BITS) return; const o = n++ * 4, l = target.lay, [A, B, D, E] = target.bits, p = A.array, q = B.array, c = D.array, d = E.array;
    p[o] = x - l.w / 2; p[o + 1] = l.h / 2 - y; p[o + 2] = hw; p[o + 3] = hh; q[o] = kind; q[o + 1] = value; q[o + 2] = hot; q[o + 3] = extra; c[o] = r; c[o + 1] = g; c[o + 2] = b; c[o + 3] = a; d[o] = u; d[o + 1] = v; d[o + 2] = m; d[o + 3] = w;
  }
  /** Numbers, `size` high. align: 1 = ends at x, 0.5 = middle at x. */
  function figures(str, x, y, size, align, clip, lime, a) {
    let w = 0; for (let i = 0; i < str.length; i++) { const g = atlas.at.get(str[i]); w += g ? g.w * size : size * 0.3; }
    x -= w * align;
    for (let i = 0; i < str.length; i++) { const g = atlas.at.get(str[i]); if (!g) { x += size * 0.3; continue; }
      bit(x + g.w * size / 2, y, (g.w / 2 + g.over) * size, atlas.tall * size / 2, K.glyph + clip, 0, 0, 0, lime ? 0.91 : 0.851, lime ? 1 : 0.647, lime ? 0.396 : 1, a, g.u0, 0, g.u1, 1); x += g.w * size; }
  }
  const glowOf = (s, id) => { for (const g of s.glows) if (g.id === id) return g.v; return 0; };
  function write(s) {
    target = s; n = 0; const l = s.lay;
    for (const e of l.items) {
      const y = sheetY(l, e, s.scroll); if (e.s && (y > l.head + l.view || y + e.h < l.head)) continue;
      const clip = e.s ? CLIP : 0, mid = e.x + e.w / 2, dim = e.dim ? 0.42 : 1;
      if (e.kind === 'slider') {
        const v = P[e.k], t = toSlider(e.k, v), k = knob(e.k); let str = s.texts.get(e.k); if (!str || str.v !== v) { str = { v, s: show(e.k, v) }; s.texts.set(e.k, str); }
        bit(mid, y + e.h - 0.0165, e.w / 2, 0.02, K.slider + clip, t, glowOf(s, e.id), 0, 1, 1, 1, dim, k.min < 0 ? toSlider(e.k, 0) : 0, e.k === 'hue' ? 1 : 0); figures(str.s, e.x + e.w - 0.004, y + 0.0145, EM, 1, clip, false, dim);
      } else if (e.kind === 'toggle') bit(e.x + e.w - 0.034, y + e.h / 2, 0.03, 0.0165, K.toggle + clip, s.switches.get(e.id) ?? (e.on ? 1 : 0), 0, 0, 1, 1, 1, dim);
      else if (e.kind === 'dial') bit(mid, y + e.h / 2, 0.134, 0.134, K.dial + clip, toSlider('trail', P.trail), glowOf(s, e.id), 0, 1, 1, 1, 1, lifeDial(life), P.hold ? 1 : 0, 0.0975);
      else if (e.kind === 'hold') { if (!P.hold) figures(lifeText(life) + ' s', mid, y + e.h / 2 - 0.0085, 0.03, 0.5, clip, true, 1); }
      else if (e.kind === 'grab') bit(mid, y + e.h / 2, e.w / 2, e.h / 2, K.grab, 0, glowOf(s, 'grab'), 0);
    }
    for (const g of s.glows) { const e = l.items.find((i) => i.id === g.id); if (!e || g.v < 0.01 || e.kind === 'grab' || e.kind === 'slider' || e.kind === 'dial') continue;
      const lit = e.on && e.kind !== 'bar' && e.kind !== 'toggle' && e.kind !== 'swatch', r = e.kind === 'bar' ? 0.022 : e.r ? 0.063 : e.kind === 'tab' || e.kind === 'close' || e.kind === 'swatch' ? 9 : e.kind === 'act' || e.kind === 'more' ? 0.02 : 0.014, hw = e.r ? 0.063 : e.w / 2, hh = e.r ? 0.063 : e.h / 2;
      bit(e.x + e.w / 2, sheetY(l, e, s.scroll) + e.h / 2, hw + 0.01, hh + 0.01, K.glow + (e.s ? CLIP : 0), g.press ? 1 : 0, g.v, Math.min(r, hw, hh), lit ? 1 : 0.91, 1, lit ? 1 : 0.6); }
    const far = maxScroll(l); if (far > 0) { const h = l.view * l.view / l.content, y = l.head + (l.view - h) * (s.scroll / far); bit(l.w - 0.0075, y + h / 2, 0.0028, h / 2, K.bar, 0, 0, 0, 0.85, 0.65, 1, 0.75); }
    s.lively.geometry.instanceCount = n; for (const a of s.bits) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } s.busy = false;
  }

  // ---- standing ----
  const dock = { E: V(), az: 0, el: BAR_EL, s: 1, home: 0, rest: BAR_EL };
  const pose = (s, E, az, el, k) => { const c = Math.cos(el) * k * REST; s.toP.set(E.x + Math.sin(az) * c, E.y + Math.sin(el) * k * REST, E.z - Math.cos(az) * c); s.toQ.setFromEuler(e1.set(el, -az, 0, 'YXZ')); s.toS = k; };
  const attached = () => PANELS.filter((k) => opened.includes(k) && !panel(k).free);
  function arrange() {
    const line = attached().map(panel); for (const s of line) if (!s.lay) lay(s);
    const at = flat ? [] : slots(line.map((s) => s.lay), bar.lay);
    line.forEach((s, i) => { s.melt = s.ease > 0.02; if (!flat) Object.assign(s.slot, at[i]); });
    if (flat) flat.key = '';
  }
  function here(h) { // whatever the caller calls a head: an Object3D, { position, quaternion } or a plain point
    const p = h.position || h, q = h.quaternion; if (h.isObject3D && h.parent) { h.updateWorldMatrix(true, false); h.matrixWorld.decompose(head.p, head.q, v1); } else { head.p.set(p.x, p.y, p.z); if (q) head.q.copy(q); }
    v1.set(0, 0, -1).applyQuaternion(head.q); if (Math.abs(v1.y) > 0.92) v1.set(0, v1.y > 0 ? -1 : 1, 0).applyQuaternion(head.q); head.yaw = Math.atan2(v1.x, -v1.z); head.known = true;
  }
  function settle() { dock.E.copy(head.p); dock.az = head.yaw + dock.home; dock.el = dock.rest; moving = false; waiting = 0; }
  function follow(dt) {
    const far = Math.hypot(head.p.x - dock.E.x, head.p.z - dock.E.z), yaw = turn(dock.az - dock.home - head.yaw), rise = head.p.y - dock.E.y, jumped = last.distanceToSquared(head.p) > 1.2 * 1.2; last.copy(head.p);
    if (pinned || held.size || !shown) { moving = false; waiting = 0; return; }
    if (jumped) { settle(); for (const s of [bar, ...attached().map(panel)]) s.ease = Math.min(s.ease, 0.01); return; }   // after a leap across the room it is simply there
    if (!moving) { waiting = strayed(false, far, yaw, rise) && ![...hovers.values()].some((h) => h.s) ? waiting + dt : 0; if (waiting > 0.35) { moving = true; pace = 0; } else return; }
    pace += (1 - pace) * (1 - Math.exp(-dt * 4)); const k = 1 - Math.exp(-dt * 3.4 * pace);
    dock.E.lerp(head.p, k); dock.az += turn(head.yaw + dock.home - dock.az) * k; if (!strayed(true, far, yaw, rise)) { moving = false; waiting = 0; }
  }
  /** A flat screen: everything lies on a plane before the camera, so the docks belong to the glass of the screen, not to the room. */
  function readFlat(f, h) {
    if (!f) { if (flat) { flat = null; reset(); } return; }
    const first = !flat; if (first) { flat = { W: 0, H: 0, fov: 0, bottom: 14, top: 0, plan: null, key: '', x: 0, y: 0 }; reset(); }
    const cam = f.isCamera ? f : f.camera || (h && h.isCamera ? h : null), W = f.width || window.innerWidth, H = f.height || window.innerHeight, fov = (cam && cam.fov ? cam.fov : f.fov || 70) * Math.PI / 180, bottom = f.bottom ?? 14, top = f.top ?? 62;
    if (first || W !== flat.W || H !== flat.H || Math.abs(fov - flat.fov) > 1e-4 || bottom !== flat.bottom || top !== flat.top) { Object.assign(flat, { W, H, fov, bottom, top, plan: flatPlan({ W, H, fov, d: FLAT_D, bottom, top }), key: '' }); flat.x = flat.y = 0; crowd(); stale = true; }
  }
  function reset() { for (const s of sheets) { s.free = null; s.scroll = 0; s.offP.set(0, 0, 0); s.offQ.identity(); s.offS = 1; s.melt = false; s.sig = ''; } dock.home = 0; dock.rest = BAR_EL; dock.s = 1; if (head.known) settle(); held.clear(); hovers.clear(); stale = regroup = true;
    const xr = !flat; for (const s of sheets) { s.glass.material.depthTest = s.lively.material.depthTest = xr; } share.uBend.value = xr ? 1 / REST : 0; }
  function layFlat() {
    const line = attached().map(panel), key = line.map((s) => s.name + s.lay.h.toFixed(3)).join() + bar.lay.h; if (key !== flat.key) { flat.key = key; Object.assign(flat, { plan: flatPlan({ W: flat.W, H: flat.H, fov: flat.fov, d: FLAT_D, bottom: flat.bottom, top: flat.top, sizes: line.map((s) => s.lay) }) }); }
    const p = flat.plan, halfW = flat.W / 2 * p.mpp, halfH = flat.H / 2 * p.mpp, roof = halfH - flat.top * p.mpp,     // under the shell's own bar
      put = (s, x, y) => { s.toP.set(x, y, -FLAT_D); s.toQ.identity(); s.toS = p.k; };
    const bw = bar.lay.w / 2 * p.k, bh = bar.lay.h / 2 * p.k, bx = Math.max(-halfW + bw, Math.min(halfW - bw, flat.x)), by = Math.max(-halfH + bh + 0.04 * p.k, Math.min(halfH - bh - 0.01, p.bar.y + flat.y)); flat.x = bx; flat.y = by - p.bar.y; put(bar, bx, by);
    line.forEach((s, i) => { const hw = s.lay.w / 2 * p.k, hh = s.lay.h / 2 * p.k; let y = p.slots[i] ? p.slots[i].y + flat.y : by; if (y + hh > roof + 0.002) y = by - bh - hh - 0.066 * p.k; put(s, Math.max(-halfW + hw, Math.min(halfW - hw, (p.slots[i] ? p.slots[i].x : 0) + bx)), y); });
    for (const k of opened) { const s = panel(k); if (s.free) { const hw = s.lay.w / 2 * p.k, hh = s.lay.h / 2 * p.k; s.spot.x = Math.max(-halfW + hw * 0.3, Math.min(halfW - hw * 0.3, s.spot.x)); s.spot.y = Math.max(-halfH + hh + 0.05 * p.k, Math.min(halfH - hh * 0.3, s.spot.y)); put(s, s.spot.x, s.spot.y); } }
    let top = shown ? by + bh : -halfH; for (const s of line) if (s.want) top = Math.max(top, s.toP.y + s.lay.h / 2 * p.k); if (toast.lay) put(toast, shown ? bx : 0, Math.min(roof - 0.03 * p.k, top + (shown ? 0.05 : 0.13) * p.k)); if (handle.lay) put(handle, 0, -halfH + (flat.bottom + 0.034 * p.ppm) * p.mpp);
  }
  function layRoom() {
    pose(bar, dock.E, dock.az, dock.el, dock.s); let top = bar.lay.h / 2 / REST;
    for (const k of opened) { const s = panel(k); if (s.free) pose(s, s.free.E, s.free.az, s.free.el, s.free.s); else { pose(s, dock.E, dock.az + s.slot.az, dock.el + s.slot.el, dock.s); top = Math.max(top, s.slot.el + s.lay.h / 2 / REST); } }
    if (toast.lay && !toast.free) { if (shown) pose(toast, dock.E, dock.az, dock.el + top + 0.05, dock.s); else { toast.free = true; pose(toast, head.p, head.yaw, -0.24, 1); } }
  }
  function stand(s, dt) { // the last change of mind melts, and the piece comes up out of the dark or sinks back
    if (s.melt) { s.melt = false; s.offP.copy(s.atP).sub(s.toP); s.offQ.copy(s.atQ).multiply(q1.copy(s.toQ).invert()); s.offS = s.atS / s.toS; }
    const k = Math.exp(-dt * 11), goal = +s.want; s.offP.multiplyScalar(k); s.offQ.slerp(q2.identity(), 1 - k); s.offS = 1 + (s.offS - 1) * k;
    if (s.ease !== goal) s.ease = goal ? Math.min(1, s.ease + dt / (still ? 0.05 : 0.2)) : Math.max(0, s.ease - dt / (still ? 0.05 : 0.13));
    s.root.visible = s.ease > 0; if (!s.root.visible) return;
    s.atP.copy(s.toP).add(s.offP); s.atQ.copy(s.offQ).multiply(s.toQ); s.atS = s.toS * s.offS;
    const u = 1 - s.ease, rise = u * u * u; s.alpha.value = (1 - u * u) * s.hush; s.root.position.copy(s.atP).addScaledVector(v1.set(0, 1, 0).applyQuaternion(s.atQ), -0.045 * rise * s.atS); s.root.quaternion.copy(s.atQ); s.root.scale.setScalar(s.atS * (1 - 0.1 * rise));
    s.root.updateMatrixWorld(true); s.inverse.copy(s.root.matrixWorld).invert(); s.size = s.root.matrixWorld.getMaxScaleOnAxis();
  }
  /**
   * 💕 While a hand paints, the picture belongs to the painter: the dock hangs right where the light is being drawn, so it goes nearly out,
   * and comes back a moment after the last stroke, or at once when a hand points its way. What was hung somewhere on purpose only dims.
   */
  let quietT = 9;
  function hush(hands, dt) {
    let over = held.size > 0;
    if (!flat && hands && (hands.painting || hands.aiming)) quietT = 0;      // the other hand's ray rests on the dock most of the time: while one paints only a press counts
    else { quietT += dt; if (hands && (hands.left.near > 0 || hands.right.near > 0)) over = true; for (const h of hovers.values()) if (h.s && h.s !== wrist) over = true; if (over) quietT = 9; }
    const quiet = !flat && !over && quietT < 0.6;
    for (const s of sheets) {
      const to = !quiet || s === wrist || s === handle ? 1 : s === toast || s.free || pinned ? 0.35 : 0.1, by = dt / (to < s.hush ? 0.15 : 0.35);
      s.hush = to < s.hush ? Math.max(to, s.hush - by) : Math.min(to, s.hush + by);
    }
  }
  /** The palette floats over the inside of the off hand while that is turned to the eyes. */
  function wear(hands, dt) {
    const h = !flat && hands && (hands.off && typeof hands.off === 'object' ? hands.off : hands[hands.off]); let see = false;
    if (h && h.seen !== false) {
      const at = h.at || h, p = at.position, palm = v2; if (h.palm && h.palm.lengthSq() > 0.5) palm.copy(h.palm); else palm.set((h.id || hands.off) === 'right' ? -1 : 1, 0, 0).applyQuaternion(at.quaternion);
      v1.copy(head.p).sub(p); const d = v1.length(), facing = v1.dot(palm) / d, k = wrist.ease > 0 ? 1 - Math.exp(-dt * 16) : 1; v1.divideScalar(-d); const looked = -v1.dot(v3.set(0, 0, 1).applyQuaternion(head.q));
      see = d > 0.12 && d < 0.8 && facing > (wrist.want ? 0.42 : 0.64) && looked > (wrist.want ? 0.55 : 0.72);
      if (see || wrist.ease > 0) { // beside the wrist and a little nearer to the eyes, so the hand never covers it
        v3.copy(p).addScaledVector(palm, 0.05); v3.y += 0.115; wrist.toP.lerp(v3, k); wrist.toQ.setFromRotationMatrix(m1.lookAt(head.p, wrist.toP, v1.set(0, 1, 0).applyQuaternion(head.q))); wrist.toS = WRIST;
      }
    }
    if (!see && wrist.want) for (const [who, g] of held) if (g.s === wrist) held.delete(who);
    wrist.want = see;
  }

  // ---- touching ----
  const held = new Map(), hovers = new Map(), hits = Array.from({ length: 32 }, () => ({ distance: 0, point: V(), id: '', dock: '', kind: '', x: 0, y: 0, item: null, sheet: null })); let hitAt = 0;
  const ro = V(), rd = V();
  /** Where a ray or a fingertip is on a sheet, in sheet coordinates, however far beside it. */
  function aim(s, what) {
    const R = share.uBend.value ? REST : 0; let ok;
    if (what.direction) { ro.copy(what.origin).applyMatrix4(s.inverse); rd.copy(what.direction).transformDirection(s.inverse); ok = rayOnSheet(ro.x, ro.y, ro.z, rd.x, rd.y, rd.z, R, on1); on1.t *= s.size; }
    else { ro.copy(what).applyMatrix4(s.inverse); ok = pointOnSheet(ro.x, ro.y, ro.z, R, on1); on1.t *= s.size; }
    if (ok) { on1.x += s.lay.w / 2; on1.y = s.lay.h / 2 - on1.y; } return ok;
  }
  function find(what, reach) {
    let best = null, near = Infinity, x = 0, y = 0, item = null;
    for (const s of sheets) {
      if (s === toast || !s.want || s.ease < 0.5 || !s.lay || !aim(s, what)) continue;
      const d = reach === undefined ? on1.t : Math.abs(on1.t); if (reach !== undefined && (on1.t > reach || on1.t < -0.05)) continue;
      if (d >= near) continue; const it = pick(s.lay, on1.x, on1.y, s.scroll); if (!it && !onGlass(s.lay, on1.x, on1.y)) continue;
      best = s; near = d; x = on1.x; y = on1.y; item = it;
    }
    if (!best) return null;
    const h = hits[hitAt = (hitAt + 1) % hits.length]; h.distance = near; h.sheet = best; h.item = item; h.x = x; h.y = y; h.dock = best.name; h.kind = item ? item.kind : 'panel'; h.id = item ? best.name + '/' + item.id : best.name;
    if (what.direction) h.point.copy(what.origin).addScaledVector(what.direction, near); else h.point.copy(what); return h;
  }
  const slide = (g, x) => { const v = fromSlider(g.item.k, slideAt(g.item, x)); if (v !== P[g.item.k]) state.set({ [g.item.k]: v }); };
  function wind(g, x, y) { g.was = dialAt(g.item, x, y - g.s.lay.head + g.s.scroll, g.was); const v = fromSlider('trail', g.was); if (v !== P.trail || P.hold) state.set({ trail: v, hold: false }); }

  function press(hit, who) {
    if (!hit || !hit.sheet) return false; const s = hit.sheet, item = hit.item, g = { s, item, kind: 'button', x0: hit.x, y0: hit.y, x: hit.x, y: hit.y, lastY: hit.y, since: now, over: true };
    if (held.has(who)) release(who); s.speed = 0;
    if (item) {
      if (item.kind === 'slider') { g.kind = maxScroll(s.lay) > 0 ? 'maybe' : 'slider'; if (g.kind === 'slider') slide(g, hit.x); }
      else if (item.kind === 'dial') { g.kind = 'dial'; wind(g, hit.x, hit.y); }
      else if (item.kind === 'grab') { g.kind = 'carry'; g.dist = hit.distance; g.off = V(); g.moved = false; lift(g, hit); }
    } else g.kind = maxScroll(s.lay) > 0 ? 'scroll' : 'glass';
    held.set(who, g); return true;
  }
  /** Takes the dock or a panel by its bar. What is carried hangs from the hand by the point where it was taken. */
  function lift(g, hit) {
    const s = g.s;
    if (flat) { screen(hit.point, v1); g.off.set(s.atP.x - v1.x, s.atP.y - v1.y, 0); return; }
    g.off.copy(s.atP).sub(hit.point).applyQuaternion(q1.copy(s.atQ).invert()); g.to = s.atP.clone();
    if (s === bar) { polar(head.p.x, head.p.y, head.p.z, s.atP.x, s.atP.y, s.atP.z, dock); dock.E.copy(head.p); for (const e of [bar, ...attached().map(panel)]) e.melt = true; }
  }
  const screen = (p, out) => out.copy(p).applyMatrix4(m1.copy(object.matrixWorld).invert());
  function carry(g, what) {
    const s = g.s;
    if (flat) {
      if (what.direction) { screen(v1.copy(what.origin).add(what.direction), rd); screen(what.origin, ro); rd.sub(ro); if (rd.z > -1e-4) return; v1.copy(ro).addScaledVector(rd, (-FLAT_D - ro.z) / rd.z); } else screen(what, v1);
      const x = v1.x + g.off.x, y = v1.y + g.off.y; if (s === bar) { flat.x = x; flat.y = y - flat.plan.bar.y; return; }
      if (!s.free) { if (Math.hypot(x - s.toP.x, y - s.toP.y) < 0.05 * flat.plan.k) return; s.free = {}; s.melt = true; arrange(); } s.spot.x = x; s.spot.y = y; return;
    }
    if (what.direction) v1.copy(what.origin).addScaledVector(what.direction, g.dist); else v1.copy(what);
    v2.copy(g.off).applyQuaternion(s.atQ).add(v1); if (!Number.isFinite(v2.x)) return;
    if (s !== bar && !s.free) { if (v2.distanceTo(s.toP) < 0.07) return; s.free = { E: V(), az: 0, el: 0, s: 1 }; s.melt = true; arrange(); }
    g.to.lerp(v2, 1 - Math.exp(-step * 26)); const o = s === bar ? dock : s.free; polar(head.p.x, head.p.y, head.p.z, g.to.x, g.to.y, g.to.z, o); o.E.copy(head.p);
    if (s === bar) { dock.el = Math.min(0.12, Math.max(-1, dock.el)); dock.home = turn(dock.az - head.yaw); dock.rest = dock.el; }
  }
  let step = 1 / 72;
  function drag(who, what) {
    const g = held.get(who); if (!g || !what) return; if (g.kind === 'carry') { carry(g, what); return; }
    if (!aim(g.s, what)) return; const { x, y } = on1; g.x = x; g.y = y;
    if (g.kind === 'maybe') { if (Math.abs(y - g.y0) > 0.014 && Math.abs(y - g.y0) > Math.abs(x - g.x0)) g.kind = 'scroll'; else if (Math.abs(x - g.x0) > 0.006 || now - g.since > 0.18) g.kind = 'slider'; }
    if (g.kind === 'button') { const it = pick(g.s.lay, x, y, g.s.scroll); g.over = !!it && it.id === g.item.id; if (g.item.s && maxScroll(g.s.lay) > 0 && Math.abs(y - g.y0) > 0.016) { g.kind = 'scroll'; g.lastY = y; } }
    if (g.kind === 'slider') slide(g, x); else if (g.kind === 'dial') wind(g, x, y);
    else if (g.kind === 'scroll') { const d = g.lastY - y; g.lastY = y; roll(g.s, d); g.s.speed = g.s.speed * 0.6 + d / Math.max(step, 0.004) * 0.4; }
  }
  /** Lets go. Gives the id of the button it fired, or null. */
  function release(who) {
    const g = held.get(who); if (!g) return null; held.delete(who); const s = g.s; if (g.kind !== 'scroll') s.speed = 0;
    if (g.kind === 'maybe') slide(g, g.x0); if (g.kind === 'slider' || g.kind === 'maybe' || g.kind === 'dial') { stale = true; if (g.item.k === 'hue') rememberLaw(); }
    if (g.kind === 'carry') { if (s !== bar && s.free) comeBack(s); return null; }
    if (g.kind !== 'button' || !g.over || !s.want || !s.lay.items.some((e) => e.id === g.item.id)) return null;
    fire(g.item, s); return s.name + '/' + g.item.id;
  }
  /** A torn panel dropped near its old place over the bar is part of the dock again. */
  function comeBack(s) {
    if (!opened.includes(s.name)) { s.free = null; return; }        // it was closed out of the hand that carried it: there is no place to go back to
    const was = s.free; s.free = null; const line = attached().map(panel), i = line.indexOf(s); let near;
    if (flat) { const p = flatPlan({ W: flat.W, H: flat.H, fov: flat.fov, d: FLAT_D, bottom: flat.bottom, top: flat.top, sizes: line.map((e) => e.lay) }), at = p.slots[i]; near = at && Math.hypot(at.x + flat.x - s.spot.x, at.y + flat.y - s.spot.y) < 0.12 * p.k; }
    else { const at = slots(line.map((e) => e.lay), bar.lay)[i]; if (at) pose(spareSheet, dock.E, dock.az + at.az, dock.el + at.el, dock.s); near = !!at && spareSheet.toP.distanceTo(s.atP) < 0.2; }
    if (near && shown) { s.melt = true; crowd(s.name); } else s.free = was; arrange();
  }
  const spareSheet = { toP: V(), toQ: Q(), toS: 1 };
  const roll = (s, d) => { const to = Math.min(maxScroll(s.lay), Math.max(0, s.scroll + d)); if (to !== s.scroll) { s.scroll = to; s.busy = true; return true; } return false; };

  function fire(e, s) {
    const d = e.do; if (!d) return;
    if (d.set) state.set(d.set); if (d.flip) state.set({ [d.flip]: !P[d.flip] }); if (d.world !== undefined) state.setWorld(d.world);
    if (d.tab) { s.tab = d.tab; s.scroll = 0; s.switches.clear(); lay(s); arrange(); }
    if (d.open) opened.includes(d.open) ? shut(d.open) : open(d.open);
    if (d.close) shut(d.close); if (d.pin) { pinned = !pinned; say(pinned ? 'Stays here' : 'Comes along'); } if (d.act) act(d.act); if (d.summon) summon(); if (d.hide) visibility(false);
    stale = true;
  }
  function shut(name) { const s = panels.get(name); opened = opened.filter((k) => k !== name); if (s) { s.want = false; for (const [who, g] of held) if (g.s === s) held.delete(who); } stale = true; arrange(); }
  /** Too many panels for the bar, or for the screen: the one opened first goes. */
  function crowd(keep) { const most = flat && flat.plan ? flat.plan.fit : 3; for (;;) { const line = opened.filter((k) => !panel(k).free); if (line.length <= most) break; shut(line.find((k) => k !== keep)); } }
  function open(name) {
    if (!name) { for (const k of attached()) shut(k); return; }
    let tab = null; if (name === 'pen') { name = 'tools'; tab = 'knobs'; } if (name === 'comfort') { name = 'room'; tab = 'comfort'; } if (!PANELS.includes(name)) return;
    const s = panel(name); if (tab) s.tab = tab; if (!shown) summon(); if (!opened.includes(name)) { opened.push(name); s.free = null; s.scroll = s.speed = 0; s.want = true; s.ease = 0; s.sig = ''; } lay(s); crowd(name); arrange(); stale = true;
  }
  function visibility(v) { shown = v; for (const k of attached()) panel(k).want = v; bar.want = v; if (!v) for (const [who, g] of held) if (g.s === bar || !g.s.free) held.delete(who); }
  function summon(h) {
    if (h) here(h); dock.home = 0; dock.rest = BAR_EL; dock.s = 1; if (flat) flat.x = flat.y = 0; const far = !shown || bar.ease < 0.5 || Math.abs(turn(dock.az - head.yaw)) > 0.7 || dock.E.distanceTo(head.p) > 0.8; settle();
    for (const s of [bar, ...attached().map(panel)]) if (far) s.ease = Math.min(s.ease, 0.02); else s.melt = true; visibility(true); stale = true;
  }
  function say(text) {
    const w = Math.min(0.62, painter(toast.ctx, 1000, prints).width(text, 0.027) + 0.064); toast.lay = { name: 'toast', w, h: 0.058, head: 0, view: 0.058, content: 0.058, items: [{ kind: 'note', id: 'note', label: text, x: 0.028, y: 0, w: w - 0.056, h: 0.058 }] };
    toast.free = null; toast.want = true; toast.ease = Math.min(toast.ease, 0.4); toast.sig = ''; lay(toast); saidUntil = now + 1.7 + text.length * 0.045;
  }

  const deaf = state.on((keys) => {
    if (keys.includes('world')) say(state.worldName);
    if (keys.includes('colorLaw')) rememberLaw(); else if (keys.includes('hue')) lawAt = now + 0.8;
    // plain numbers only move knobs; anything else may change what a panel looks like
    if (keys.every((k) => { const e = knob(k); return e && !e.type; })) soft = true; else stale = true;
    for (const s of sheets) s.busy = true;
  });
  // the panels are lettered in the site's own fonts; whatever was painted before they arrived is painted again
  if (document.fonts && document.fonts.load) Promise.all([`700 24px Nunito`, `800 24px Nunito`, `400 24px Silkscreen`].map((f) => document.fonts.load(f))).then(() => { atlas.draw(); for (const s of sheets) { s.dirty = s.busy = true; } }, () => {});

  for (const s of [bar, wrist, handle]) lay(s);

  /** Once a frame, after the player has moved. `flat`: a camera, or { camera, width, height, bottom, top } while the page is a plain screen (pixels to keep free below and above). `hands.off` wears the palette. */
  function update(dt, t, { head: h, hands = null, flat: f = null, stretch = 1, life: real } = {}) {
    step = Math.min(dt, 0.05); now = t; share.uTime.value = still ? 0 : t % 3600; if (h) here(h); if (!head.known) return;
    readFlat(f, h);
    if (wasFlat !== !!flat) { wasFlat = !!flat; reset(); last.copy(head.p); }
    if (flat) { object.position.copy(head.p); object.quaternion.copy(head.q); } else { object.position.set(0, 0, 0); object.quaternion.identity(); follow(step); } object.updateMatrixWorld();
    if (lawAt && now > lawAt) { lawAt = 0; if (P.colorLaw === 'laser') { rememberLaw(); stale = true; } }
    let sliding = false; for (const g of held.values()) if (g.kind === 'slider' || g.kind === 'dial') sliding = true;
    if (soft && !sliding) { soft = false; stale = true; }
    if (opened.includes('room') && panel('room').tab === 'comfort' && now - polled > 0.3) { polled = now; stale = true; }
    if (stale) { stale = false; for (const s of sheets) if (s === bar || s === wrist || s === handle || s.want) { const tall = s.lay && s.lay.h; lay(s); if (tall && tall !== s.lay.h && panels.has(s.name)) regroup = true; } if (regroup) { regroup = false; arrange(); } }

    const l = real !== undefined ? real : lifeNow(P, t, stretch); if (l !== life) { life = l; const s = panels.get('trails'); if (s) s.busy = true; }
    bar.want = shown; if (toast.want && now > saidUntil) toast.want = false; wear(hands, step); hush(hands, step);
    handle.want = !!flat && !shown; flat ? layFlat() : layRoom();
    let painted = false;
    for (const s of sheets) {
      stand(s, step); if (!s.root.visible) continue;
      if (Math.abs(s.speed) > 0.01 && ![...held.values()].some((g) => g.s === s)) { if (!roll(s, s.speed * step)) s.speed = 0; s.speed *= Math.exp(-step * 4.2); }
      s.glass.material.uniforms.uBody.value.set(s.lay.head, s.lay.head + s.lay.view, s.scroll, maxScroll(s.lay));
      glow(s);
      if (s.dirty && !painted) { paint(s); painted = true; }
      if (s.busy) write(s);
    }
    if (!painted && !held.size && now > 1.5) prepare(); order();
  }
  /** Hover light fades in and out by itself, switches glide: both only cost anything while they move. */
  function glow(s) {
    for (const g of s.glows) { g.to = 0; g.press = false; }
    for (const h of hovers.values()) if (h.s === s && h.id) lightUp(s, h.id, false); for (const g of held.values()) if (g.s === s && g.item && g.kind !== 'scroll') lightUp(s, g.item.id, g.over);
    let i = 0; for (const g of s.glows) { const v = g.v + (g.to - g.v) * (1 - Math.exp(-step * 20)), w = Math.abs(v - g.to) < 0.01 ? g.to : v; if (w !== g.v || g.press !== g.pressed) s.busy = true; g.v = w; g.pressed = g.press; if (w > 0 || g.to > 0) s.glows[i++] = g; } s.glows.length = i;
    for (const e of s.lay.items) if (e.kind === 'toggle') { const to = e.on ? 1 : 0, v = s.switches.get(e.id); if (v === undefined) s.switches.set(e.id, to); else if (v !== to) { const u = v + (to - v) * (1 - Math.exp(-step * 18)); s.switches.set(e.id, still || Math.abs(u - to) < 0.01 ? to : u); s.busy = true; } }
  }
  function lightUp(s, id, pressed) { let g = s.glows.find((e) => e.id === id); if (!g) { g = { id, v: 0, to: 0, press: false, pressed: false }; s.glows.push(g); } g.to = 1; g.press = g.press || pressed; }
  /** Glass over glass is drawn from far to near. The dock is one thing: its bar lies over its panels, whatever the last decimals say. */
  const byFar = []; function order() {
    byFar.length = 0; const own = flat ? 1 : bar.atP.distanceTo(head.p); let i = 0;
    for (const s of sheets) if (s.root.visible) { s.far = s === toast ? own - 0.03 : s === bar ? own - 0.02 : s === wrist || (s.free && !flat) ? s.atP.distanceTo(head.p) : (s.free ? 0.99 : own) - i++ * 1e-5; byFar.push(s); }
    byFar.sort((a, b) => b.far - a.far); for (i = 0; i < byFar.length; i++) { byFar[i].glass.renderOrder = OVER + i * 2; byFar[i].lively.renderOrder = OVER + i * 2 + 1; }
  }

  return {
    object, press, drag, release, open, summon, say, update,
    hit: (ray) => find(ray), poke: (point, radius = 0.01) => find(point, radius),
    /** Drops whatever `who` was holding without firing it: tracking was lost, the session ended. */
    cancel(who) { const g = held.get(who); if (g) { held.delete(who); g.s.speed = 0; if (g.kind === 'carry' && g.s !== bar && g.s.free) comeBack(g.s); } },
    /** True when `who` has come onto something new that can be pressed: time for a small tick in the hand. */
    hover(who, hit) {
      let h = hovers.get(who); if (!h) { h = { s: null, id: null }; hovers.set(who, h); } const s = hit ? hit.sheet : null, id = hit && hit.item ? hit.item.id : null, fresh = !!id && (s !== h.s || id !== h.id); h.s = s; h.id = id; return fresh;
    },
    /** Is there anything to scroll where `who` points? If not, the stick is free for other things. */
    scrolls(who) { const h = hovers.get(who); return !!(h && h.s && h.s.lay) && maxScroll(h.s.lay) > 0; },
    /** Metres of content, positive = further down (a wheel's pixels are understood too). While something is carried it goes nearer or further instead. */
    scroll(who, dy) {
      const g = held.get(who), d = Math.abs(dy) > 1 ? dy / 1000 : dy; if (g && g.kind === 'carry') { if (!flat && g.dist) g.dist = Math.min(2.8, Math.max(0.35, g.dist * Math.exp(-d * 1.6))); return true; }
      const h = hovers.get(who), s = g ? g.s : h && h.s; return !!s && s.want && roll(s, d);
    },
    /** Shows or hides the dock. Panels that were torn off stay where they were put. */
    toggle() { if (shown) visibility(false); else summon(); },
    get still() { return still; }, set still(v) { still = !!v; },
    get visible() { return shown; }, get pinned() { return pinned; }, get opened() { return [...opened]; },
    dispose() { deaf(); object.removeFromParent(); for (const d of trash) d.dispose(); }
  };
}
