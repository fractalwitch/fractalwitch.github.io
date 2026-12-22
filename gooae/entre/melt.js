{
'use strict';
const $=id=>document.getElementById(id), cv=$('gl'), TAU=Math.PI*2;
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v, mix=(a,b,t)=>a+(b-a)*t, ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)}, rand=(a,b)=>a+Math.random()*(b-a);
const calm=matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- knobs ---------- */
const KNOBS={ // label, min, max, default
  ripple:['Ripple height',0,3.2,2], ripmem:['Ripple memory',.2,5,3], press:['Membrane height',0,3.2,2], presmem:['Membrane memory',.4,16,9],
  pour:['Goo pour',0,3.5,2], flow:['Goo flow',.1,4,2.5], drips:['Drips',0,3.2,2], light:['Light',0,3,2], glowmem:['Light memory',.2,5,3], undul:['Undulation',0,2.5,1], volume:['Sound volume',0,1.4,1]};
const K=Object.fromEntries(Object.entries(KNOBS).map(([k,v])=>[k,v[3]]));
const LAYERS={ripple:'Ripple',membrane:'Membrane',goo:'Goo',light:'Light'}, on={ripple:1,membrane:1,goo:1,light:1};
// materials from the texture atlas: base, tint, glow, [absorb, metal, iridescence, gloss]
const MATS={
  'Rose goo':[[.46,.02,.24],[1,.20,.62],[1,.56,.70],[1.0,0,.30,1]],
  'Amethyst jelly':[[.19,.03,.42],[.62,.30,1],[.86,.50,1],[.75,0,.42,1]],
  'Molten gold':[[.44,.15,.05],[1,.66,.34],[1,.80,.52],[1.4,.86,.12,1]],
  'Holo opal':[[.66,.36,.78],[1,.80,1],[1,.86,.96],[.45,.10,1.25,1.1]],
  'Jade':[[.03,.26,.15],[.30,1,.62],[.62,1,.74],[1.0,0,.40,1.05]],
  'Oil slick':[[.030,.012,.055],[.62,.36,.80],[.35,.95,.80],[1.7,.08,1.75,1.0]],
  'Vinyl void':[[.020,.004,.032],[.42,.14,.56],[.62,.20,.62],[2.0,.18,.22,1.35]]};
const snd=makeSound(); // silent until someone turns it on
let matPick='Auto';
const LIGHTS=['Ribbon','Storm','Rosette','Breath'], SKINS=['Jelly','Crystal','Bubble','Scales'], RELS=['Light ≋ Goo','Light ≋ Membrane','Goo ≋ Membrane'];
let lightMode='Ribbon', skin='Jelly', rel=[0,0,0]; const relE=[0,0,0]; let cry=0, bub=0, scl=0, delta=0;
const ORBS=[[397/888,402/730,60/888],[259/888,636/730,55/888],[533/888,636/730,55/888]]; // violet holds light, green holds goo, orange holds the membrane
const LINK={'01':0,'02':1,'12':2}, link=(a,b)=>LINK[a<b?''+a+b:''+b+a];
const TINTL={Ribbon:[.72,.34,1,0],Storm:[.45,.85,1,.85],Rosette:[1,.70,.36,.85],Breath:[1,.38,.56,.85]}, TINTS={Jelly:[1,.45,.12,0],Crystal:[.70,.86,1,.85],Bubble:[1,.52,.86,.85],Scales:[.25,.95,.80,.85]};

/* ---------- GL ---------- */
const gl=cv.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
const okFloat=gl&&(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
if(!gl||!okFloat){ $('load').remove(); $('dev').remove(); cv.remove(); const s=$('stop'); s.style.display='block'; for(const n of ['gate','goddess','dreamer']){ const i=new Image(); i.src='art/'+n+'.webp'; i.alt=n; s.append(i); } }
else start();

function start(){
const prog=(vs,fs,attr)=>{ const p=gl.createProgram(); for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){ const h=gl.createShader(t); gl.shaderSource(h,s); gl.compileShader(h); if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p,h); }
  (attr||['p']).forEach((a,i)=>gl.bindAttribLocation(p,i,a)); gl.linkProgram(p); if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS); for(let i=0;i<n;i++){ const a=gl.getActiveUniform(p,i); u[a.name.replace('[0]','')]=gl.getUniformLocation(p,a.name); } return {p,u}; };
let P,vaoQ,vaoPen,vaoDrop,bufPen,bufDrop; const PEN=4200,DROP=1500, penA=new Float32Array(PEN*8), dropA=new Float32Array(DROP*4);
function build(){
  P={bg:prog(GLSL.quadVS,GLSL.bgFS),spr:prog(GLSL.sprVS,GLSL.sprFS),pen:prog(GLSL.penVS,GLSL.penFS,['p','a0','a1']),fade:prog(GLSL.quadVS,GLSL.fadeFS),sim:prog(GLSL.quadVS,GLSL.simFS),goo:prog(GLSL.quadVS,GLSL.gooFS),drop:prog(GLSL.dropVS,GLSL.dropFS,['p','a0']),out:prog(GLSL.quadVS,GLSL.outFS)};
  const q=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,q); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
  const vao=(n,buf,size)=>{ const v=gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER,q); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    if(buf){ gl.bindBuffer(gl.ARRAY_BUFFER,buf); gl.bufferData(gl.ARRAY_BUFFER,size,gl.DYNAMIC_DRAW); for(let i=0;i<n;i++){ gl.enableVertexAttribArray(1+i); gl.vertexAttribPointer(1+i,4,gl.FLOAT,false,n*16,i*16); gl.vertexAttribDivisor(1+i,1); } } return v; };
  vaoQ=vao(0); bufPen=gl.createBuffer(); vaoPen=vao(2,bufPen,penA.byteLength); bufDrop=gl.createBuffer(); vaoDrop=vao(1,bufDrop,dropA.byteLength);
}
const target=(w,h,half,mip,near)=>{ const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); if(half) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,null); else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE); if(mip) gl.generateMipmap(gl.TEXTURE_2D);
  const f=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,f); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); return {t,f,w,h}; };
const drop=x=>{ if(x){ gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } };
const use=(p,dst)=>{ gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER,dst?dst.f:null); gl.viewport(0,0,dst?dst.w:cv.width,dst?dst.h:cv.height); };
const bind=(p,name,t,i)=>{ gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,t); gl.uniform1i(p.u[name],i); };
const quad=()=>{ gl.bindVertexArray(vaoQ); gl.drawArrays(gl.TRIANGLE_STRIP,0,4); };

/* ---------- size ---------- */
let W=1,H=1,asp=1,scale=1,quality=1,scn,simA,simB,litA,litB,drp;
const SCREENS=41.8;
function size(force){
  const w=innerWidth,h=innerHeight; if(!w||!h) return; if(!force&&w===W&&Math.abs(h-H)<130&&h<=H) return; // a phone's address bar must not reset the goo
  const at=scrollY/(H||1), turned=w!==W; W=w; H=h; asp=W/H; cv.style.height=H+'px'; $('track').style.height=(SCREENS+1)*H+'px'; if(force!==2&&turned) scrollTo(0,at*H); alloc();
}
function alloc(){
  const dpr=Math.min(devicePixelRatio||1,2); scale=Math.min(dpr,Math.sqrt(1.5e6/(W*H)))*quality;
  cv.width=Math.round(W*scale); cv.height=Math.round(H*scale); [scn,simA,simB,litA,litB,drp].forEach(drop);
  scn=target(cv.width,cv.height); const k=210/Math.min(W,H), sw=Math.round(W*k),sh=Math.round(H*k); simA=target(sw,sh,1); simB=target(sw,sh,1);
  const lk=Math.min(1.15,scale), lw=Math.round(W*lk),lh=Math.round(H*lk); litA=target(lw,lh,1,1); litB=target(lw,lh,1,1); const gk=Math.min(1.5,scale*.8); drp=target(Math.round(W*gk),Math.round(H*gk),1);
}

/* ---------- art ---------- */
const tex={}, solid=c=>{ const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(c)); return t; };
let blank;
const upload=(k,im,bitmap)=>{ const map=k.endsWith('-map'), t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!map&&!bitmap); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR); gl.generateMipmap(gl.TEXTURE_2D); tex[k]=t; };
const fetching=new Map(), ready=[]; // decoded off the main thread, uploaded one a frame
const decode=async k=>{ const url='art/'+k+(k.endsWith('-map')?'.png':'.webp'); try{ const r=await fetch(url); if(!r.ok) throw 0; return [await createImageBitmap(await r.blob(),{premultiplyAlpha:k.endsWith('-map')?'none':'premultiply',colorSpaceConversion:'none'}),true]; }catch{ const im=new Image(); im.src=url; await im.decode(); return [im,false]; } };
const want=k=>{ if(tex[k]||fetching.has(k)) return fetching.get(k); const p=decode(k).then(([im,b])=>{ ready.push([k,im,b]); }).catch(()=>{ setTimeout(()=>fetching.delete(k),3000); }); fetching.set(k,p); return p; };
const settle=n=>{ while(ready.length&&n--){ const [k,im,b]=ready.shift(); if(!tex[k]) upload(k,im,b); im.close?.(); fetching.delete(k); } };
const PLAIN=new Set(['phone','bubble','rings','galaxy','shoe','mirror','disc','table']);
const CAST=[ // which pieces each stretch of the fall needs
  [-1,2.2,['gate','galaxy','hand','curl','swimmer']],[1.5,4.5,['goddess','rings']],[3.4,6,['spiral']],[5.4,8.8,['honey','galaxy']],[7.2,10.9,['dreamer','hand']],[9.9,13.8,['queen','jester']],[12.2,17.0,['oracle','jade']],[15.9,21.2,['seated','gowns','shoe','mirror','disc','table']],[20.1,24.2,['tree','flower','sprout']],[22.6,27.1,['wings','swimmer']],[22.6,36,['galaxy']],[25.6,29.8,['star']],[28.4,33,['breath']],[31.4,36,['kiss','moons']],[34.2,40,['devour','phone','shoe','mirror','jade']],[34.2,45,['mass']],[37.4,45,['crowneye','serpent','bubble']]];
function stage(all){ const need=new Set(),far=new Set(); for(const [a,b,l] of CAST){ const d=pg<a?a-pg:pg>b?pg-b:0; for(const k of l){ if(d<1.7) need.add(k); else if(d>3.2) far.add(k); } }
  const jobs=[]; for(const k of need){ for(const q of PLAIN.has(k)?[k]:[k,k+'-map']) if(!tex[q]) jobs.push(want(q)); } for(const k of far) if(!need.has(k)) for(const q of [k,k+'-map']) if(tex[q]){ gl.deleteTexture(tex[q]); delete tex[q]; } return all?Promise.all(jobs):0; }

/* ---------- the journey ---------- */
let T=0,pg=0,open=0,openTo=0,openHold=0,beat=0,excite=0,spin=0,core=[.5,.5],poolY=.2,lead=9,flash=0,deep=0,sub=0,fade=0,hold=-9,under=-.2,twirl=0,twirlV=0; let list=[];
let split={top:[0],bot:null,cut:0,id:0,g:0,t:0,kind:''};
const kick={disc:0,mirror:0,shoe:0,table:0,jade:0,jester:0,moons:0}, kickV={...kick};
const ptr={x:-999,y:-999,z:0};
const NAMES=['Gate','Goddess','Spiral','Honey','Dreamer','Carnival queen','∆ Oracle','Wardrobe','Eye garden','Wings','Vortex','Breath','Kiss','Devourer','Crowned eye'];
// groups of scenes that dissolve into each other, and the way each group gives way to the next
const GROUPS=[[0,1],[2,3],[4],[5],[6],[7],[8],[9,10,11],[12],[13,14]];
const TURNS=[['plunge',3.45,4.35],['fall',7.45,8.80],['plunge',10.05,10.95],['fall',12.35,13.70],['plunge',16.05,16.95],['plunge',20.2,21.1],['fall',22.7,24.05],['plunge',31.95,32.85],['fall',34.7,36.05]];
const LEVEL=[p=>mix(mix(.20,-.12,ss(.55,1.2,p)),.20,ss(1.95,2.5,p)),p=>mix(-.12,.19,ss(6.15,6.75,p)),()=>.075,()=>.115,()=>.16,()=>G.runLevel,()=>.15,p=>mix(mix(.13,-.12,ss(25.7,26.6,p)),.15,ss(29.75,30.5,p)),()=>.115,p=>mix(mix(.12,-.12,ss(38.4,39.2,p)),.12,ss(40,40.8,p))];
const HOT={1:['goddess',.570,.727,1],3:['honey',.387,.325,.75],4:['dreamer',.505,.285,.4],5:['queen',.5,.292,.7],6:['jade',.60,.53,.9],8:['tree',.462,.462,.8],9:['wings',.512,.606,.8],10:['star',.486,.509,.9],11:['breath',.531,.175,.55],12:['kiss',.522,.189,.8],13:['devour',.562,.448,.45],14:['crowneye',.503,.542,.9]};
const gulp=()=>pg<39.72?13:14; // her throat becomes the pupil
const voyage=()=>pg<26.85?9:pg<29.62?10:11; // wings, vortex and breath are one long zoom // where touch wakes a scene
const FX={goddess:[0,0,.0078,0],honey:[0,0,.0072,0],dreamer:[1,.075,0,0],queen:[2,.07,.0085,0],seated:[0,0,.0075,0],tree:[0,0,.0095,0],flower:[0,0,.012,0],wings:[0,.012,.0085,1],crowneye:[2,.02,.0095,0],devour:[0,0,0,0]};
const WHIRL={disc:[.4965,.482,.40,.93],flower:[.289,.43,.052,.4638],sprout:[.5105,.2986,.225,1.519],star:[.486,.5086,.142,1.0533],crowneye:[.503,.5425,.078,.98]};
const G={runLevel:.15}; // geometry that scenes share so one can hand its shape to the next
const seen=(id)=>split.top.includes(id)||!!(split.bot&&split.bot.includes(id));
// box: centre and size in css px. order is back to front
function journey(){
  list=[]; const p=pg, tall=H>W, bob=calm.matches?0:1, M=Math.min(W,H);
  const S=(k,kind,cx,cy,w,o={})=>{ const a=ART[k], s={k,kind,cx,cy,w,h:w*a.h/a.w,rot:0,flip:1,alpha:1,sway:1,dim:1,scene:0,...o}; if(s.alpha>.003&&tex[k]&&cx+w*.75>0&&cx-w*.75<W) list.push(s); return s; };
  // which scenes are on screen, and where the seam is
  let g=0; while(g<TURNS.length&&p>=TURNS[g][2]) g++; const tr=TURNS[g], t=tr&&p>tr[1]?(p-tr[1])/(tr[2]-tr[1]):0, was=g?TURNS[g-1]:null;
  lead=9; sub=fade=0; hold=-9; poolY=LEVEL[g](p); under=-.2;
  split={top:GROUPS[g],bot:null,cut:0,g,t,kind:t?tr[0]:''};
  if(t&&tr[0]==='fall'){ lead=mix(1.5,-1.55,t); poolY=mix(poolY,LEVEL[g+1](p),ss(.60,.78,t)); split.top=GROUPS[g+1]; split.bot=GROUPS[g]; split.cut=clamp(lead+.55); }
  if(t&&tr[0]==='plunge'){ const e=t*t*(3-2*t); poolY=mix(poolY,1.09,e); sub=ss(0,.12,t); fade=ss(.5,.97,t); split.bot=GROUPS[g+1]; split.cut=clamp(poolY); hold=split.cut; under=LEVEL[g+1](p); }
  core=[.5,.55]; flash=0; deep=T*.018+p*1.9;

  if(seen(0)&&p<4.4){
    const z=Math.exp(Math.pow(ss(.35,1.85,p),1.45)*2.25), gw=Math.min(W*2,H*1.6), gh=gw*830/1672, base=H*.80, gy0=base-gh*.47, sy=gh*.127;
    const dw=Math.min(H*(tall?.76:.83)*1467/1391,W*1.42), dh=dw*1391/1467, dyc=H*.80-dh*.485, hx=W/2, hy=dyc+dh*.227, dxc=W/2-dw*.07;
    const go=ss(.9,1.75,p), coreX=mix(W/2,hx,go), coreY=mix(gy0+sy,hy,go); core=[coreX/W,1-coreY/H]; flash=Math.exp(-Math.pow((p-1.80)/.15,2))*1.15;
    if(p<2.1){
      S('galaxy',4,coreX,coreY,mix(gw*.50,Math.max(W,H)*1.9,ss(.3,1.8,p)),{alpha:mix(.95,1,go)*(1-ss(1.85,2.1,p)),sway:0});
      const sw=ss(.75,1.75,p); if(p>.7&&p<1.8){ const k=Math.pow(sw,2.2); S('swimmer',0,coreX+mix(-.06,.62,k)*W*(tall?1.1:.8),coreY+mix(-.02,.20,k)*H,mix(.05,1.25,k)*Math.min(W,H*.8),{rot:mix(-.5,.25,sw),alpha:ss(.02,.18,sw)*(1-ss(.9,1,sw)),sway:1.5}); }
      const ga=1-ss(1.35,1.62,p); if(ga>0){ S('gate',1,coreX,coreY-sy*z,gw*z,{alpha:ga,sway:.9});
        const away=ss(.15,.95,p), hw=tall?W*1.02:H*.62;
        S('hand',0,tall?W*.20:W*.13,hw*(tall?.19:.26)-away*hw*1.25+Math.sin(T*.5)*3*bob,hw,{flip:-1,sway:1.35,rot:.06*Math.sin(T*.37)*bob});
        const cw=tall?W*.46:H*.36; S('curl',0,W-cw*.48+away*cw*1.2,cw*.36-away*cw*.6,cw,{sway:1.4}); } }
    if(p>1.68){ const q=ss(1.72,2.5,p), gz=mix(3.6,1,Math.pow(q,.6))*(1+.05*ss(2.5,3.5,p)), al=ss(1.70,1.84,p), rw=Math.max(dw*1.22,M*1.05)*mix(1.6,1,q);
      S('rings',3,W/2,hy-dh*.27*gz,rw,{alpha:al*ss(1.8,2.3,p),sway:0,dim:.56,scene:1}); S('goddess',2,hx+(dxc-hx)*gz,hy-(hy-dyc)*gz,dw*gz,{alpha:al,sway:1.05,scene:1}); }
  }
  if(seen(2)){
    const hw=Math.min(H*.78*1349/1006,W*1.95), hh=hw*1006/1349, pan=clamp((hw-W)/hw)*.5, u0=mix(.5,mix(.40,.60,ss(6.7,7.5,p)),ss(0,.25,pan)); // drift across her when the screen is narrow
    const by=H*.81-hh*(.875-.5), heartX=mix(W/2,W/2+(.387-u0)*hw,ss(5.8,6.6,p)), q=ss(5.72,6.6,p), gz=mix(3.4,1,Math.pow(q,.6)), hy=by+(.325-.5)*hh, gH=Math.min(H*(tall?.76:.83)*1467/1391,W*1.42)*1391/1467, gHeart=H*.80-gH*.485+gH*.227, my=mix(mix(gHeart,H*.47,ss(4.3,4.8,p)),hy,ss(4.9,5.7,p)); // opens on the goddess's own heart
    core=[heartX/W,1-my/H]; flash=Math.exp(-Math.pow((p-5.74)/.13,2))*1.2;
    if(p<5.95){ const w0=2*Math.hypot(W/2,H*.53)/.94*1.04, z=Math.exp(Math.pow(ss(4.45,5.74,p),1.7)*2.3); const wound=((twirl+Math.PI)%TAU+TAU)%TAU-Math.PI, sw=w0*z, ro=wound*(1-ss(4.7,5.6,p))+(p-5.72)*.95, ox=(.5119-.5)*sw, oy=(.5109-.5)*sw; S('spiral',6,W/2-ox*Math.cos(ro)+oy*Math.sin(ro),my-ox*Math.sin(ro)-oy*Math.cos(ro),sw,{rot:ro,alpha:1-ss(5.70,5.86,p),scene:2,sway:1}); }
    if(p>5.6){ const al=ss(5.62,5.76,p); S('galaxy',4,W/2,H*.40,Math.max(W*1.9,H*1.15),{alpha:.55*al,sway:0,scene:3}); S('honey',0,heartX-(.387-.5)*hw*gz,hy-(.325-.5)*hh*gz,hw*gz,{alpha:al,sway:.85,scene:3}); }
  }
  if(seen(4)||seen(5)){
    const q=ss(8.3,9.3,p), wd=Math.max(Math.min(H*.80,W*1.5),W*(tall?1.42:.62)), hd=wd*1525/1600, wq=Math.min(W*1.86,H*1.02), near=1+.07*ss(11.4,12.3,p);
    const yd=H-hd*.44+(1-q)*H*.05-.1*hd, yq=H*.885-wq*.36*near-.1*wq*near, m=ss(9.65,11.25,p), eye=mix(yd,yq,m)+Math.sin(T*.42)*3*bob, unit=wd/.97*Math.pow(wq*near/(wd/.97),m);
    if(seen(4)){ const w=unit*.97, h=w*1525/1600*mix(1,.93,ss(9.5,10.1,p)); S('dreamer',5,W/2,eye+.1*h,w,{h,sway:.9,scene:4});
      const hw=tall?W*.84:H*.60; S('hand',0,W-hw*.455,hw*mix(.05,.36,q)-ss(9.7,10.8,p)*hw*.5+Math.sin(T*.45)*4*bob,hw,{sway:1.3,scene:4,rot:.05*Math.sin(T*.33)*bob}); }
    if(seen(5)){ const w=unit, h=w*mix(1.09,1,ss(10.95,11.6,p)); S('queen',0,W/2+w*.0006,eye+.1*h,w,{h,sway:.95,scene:5});
      const lean=ss(11.05,11.6,p), jw=tall?W*.56:H*.44; if(lean>0) S('jester',0,W-jw*.40+(1-lean)*jw,H*(tall?.095:.20)+Math.sin(T*.8)*4*bob,jw,{sway:1.1,scene:5,rot:.10*Math.sin(T*1.3)*bob+kick.jester}); }
  }
  // ∆ oracle, and the runway that opens on her face
  { const ow=tall?Math.min(H*.80*888/730,W*1.6):H*.74*888/730, oh=ow*730/888, oy=H*.842-oh*(.962-.5), ox=W/2-(.512-.5)*ow; G.face=[ox+(375/888-.5)*ow,oy+(165/730-.5)*oh]; G.o=[ox,oy,ow,oh]; }
  if(seen(6)){ const [ox,oy,ow]=G.o, r=ss(13.2,14.2,p), jw=tall?W*.40:H*.27;
    S('jade',0,W*(tall?.225:.27),H*(tall?.155:.24)-(1-r)*H*.1+Math.sin(T*.55)*6*bob,jw,{sway:.8,scene:6,rot:.06*Math.sin(T*.37)*bob+kick.jade});
    S('oracle',7,ox,oy,ow,{sway:1.1,scene:6}); }
  if(seen(7)){ // the runway: one black mirror, and the camera walks along it
    const sh=Math.min(H*.76,W*1.95), sw=sh*1218/1686, gh=Math.min(H*.66,W*1.5), gw=gh*1911/1099, fl=H*.853, x0=tall?W*.52:W*.30, xg=x0+sw*.56+gw*.5+W*.06, end=Math.max(0,xg+gw*.5-W*(tall?.94:.98)), cam=end*ss(17.95,19.35,p);
    const m=ss(16.85,17.75,p), z1=1.7, F=[x0+(645/1218-.5)*sw,fl-sh*(.965-150/1686)], o=[mix(G.face[0],F[0],m),mix(G.face[1],F[1],m)], zi=z1*Math.pow(1/z1,m); // starts on the oracle's face, then pulls back
    const e=ss(19.4,20.15,p), zt=mix(1,Math.min(1,W*1.5/gw),e), bx=xg-cam+(958/1911-.5)*gw, px=mix(bx,W/2,e); // ends with all five looks and the ballgown dead center
    const fx=x=>px+(o[0]+(x-F[0])*zi-bx)*zt, fy=y=>fl+(o[1]+(y-F[1])*zi-fl)*zt, z=zi*zt, A=(k,x,q,y,w,oo)=>S(k,0,fx(x-cam*q),fy(y),w*z,{scene:7,...oo});
    G.runLevel=clamp(1-(fy(fl)+H*.0035)/H,-.2,.5); G.gownHeart=[fx(bx),fy(fl-gh*(.975-540/1099))];
    const dy=fl-sh*.895; A('disc',x0+sw*.03,.92,dy+sh*.05,Math.min(sw*.98,W*.86),{sway:0,dim:.72,spin:spin*2.2+kick.disc});
    A('gowns',xg,1,fl-gh*(.975-.5),gw,{sway:.7}); A('seated',x0,1,fl-sh*(.965-.5),sw,{sway:.8});
    const pw=tall?W:H*.62, float=(i,a)=>Math.sin(T*(.5+i*.07)+i*2.1)*a*bob;
    A('table',xg+gw*.24,.86,H*.16+float(1,7),pw*.56,{sway:0,rot:.05*Math.sin(T*.4)*bob+kick.table}); A('mirror',xg-gw*.30,1.12,H*(tall?.17:.20)+float(2,8),pw*.27,{sway:0,rot:.22+.10*Math.sin(T*.46)*bob+kick.mirror});
    A('shoe',xg-gw*.46,1.35,H*.80+float(3,5),pw*.50,{sway:0,rot:-.05+.04*Math.sin(T*.5)*bob+kick.shoe}); }
  if(seen(8)){ // the tree begins on the ballgown's heart and footprint, then grows
    const w=Math.min(H*.78*1519/1578,W*1.48), h=w*1578/1519, base=H*.862, fw=tall?W*.86:H*.72, tw=tall?W*.34:H*.26, r=ss(21.0,22.0,p), g=ss(20.95,21.95,p);
    const ax=702/1519-.5, ay=728/1578-.5, at=G.gownHeart||[W/2,H*.68], s0=clamp((base-at[1])/((.945-728/1578)*h),.35,1), s=s0*Math.pow(1/s0,g), hx=mix(at[0],W/2+ax*w,g), hy=base-(.945-728/1578)*h*s;
    S('flower',0,W-fw*.10+(1-r)*W*.6,H*.115+Math.sin(T*.5)*4*bob,fw,{sway:1.2,scene:8,rot:-.22+.05*Math.sin(T*.4)*bob,spin:-spin*3}); S('tree',0,hx-ax*w*s,hy-ay*h*s,w*s,{sway:.9,scene:8});
    const th=tw*720/474; S('sprout',0,W*(tall?.13:.20)-(1-r)*W*.4,base+H*.035-th*.47,tw,{sway:.9,scene:8,spin:spin*3}); S('sprout',0,W*(tall?.90:.80)+(1-r)*W*.4,base+H*.02-th*.36,tw*.78,{sway:.9,scene:8,flip:-1,spin:spin*3}); }
  // one breath: her mouth and the kiss share a point, so the water can pass between them
  const bh=Math.min(H*.84,W*1.27*1445/906), bw=bh*906/1445, bcy=H*.85-(.925-.5)*bh, mouth=bcy+(252/1445-.5)*bh, kh=Math.min(H*.87,W*2.02), kw=kh*738/1510, kcy=H*.885-(.955-.5)*kh, lips=kcy+(285/1510-.5)*kh, lip=mix(mouth,lips,ss(31.5,33.2,p));
  if(seen(9)){
    const w=Math.min(W*1.62,H*1.02), h=w*1305/1561, cy=H*.455+Math.sin(T*.6)*6*bob, z=mix(1.25,1,ss(23.55,24.7,p)), Q=z*Math.exp(Math.pow(ss(25.6,26.85,p),1.5)*2.1), a=ss(25.7,26.7,p), vy=H*.46;
    const cx=mix(W/2+.0125*w*z,W/2,a), cY=mix(cy+.106*h*z,vy,a); core=[cx/W,1-cY/H]; flash=1.2*Math.max(Math.exp(-(((p-26.85)/.13)**2)),Math.exp(-(((p-29.62)/.13)**2)));
    if(p<27.1){ S('wings',0,cx-.0125*w*Q,cY-.106*h*Q,w*Q,{sway:1.1,alpha:1-ss(26.35,26.85,p),scene:9}); S('galaxy',4,cx+.0083*w*Q,cY,w*Q*.461,{alpha:.9*(1-ss(26.82,27.02,p)),sway:0,dim:.4,scene:9});
      const o=T*.16; S('swimmer',0,W/2+Math.cos(o)*W*.36,H*.755+Math.sin(o)*H*.03,M*.27,{flip:Math.sin(o)<0?1:-1,alpha:1-ss(25.6,26.1,p),sway:1.5,scene:9,rot:.12*Math.sin(T*.5)}); }
    if(p>26.7&&p<29.75){ // the wings' galaxy tightens into the vortex, and the vortex swallows you
      const g=mix(3.2,1,Math.pow(ss(26.8,27.8,p),.6))*Math.exp(Math.pow(ss(28.3,29.62,p),1.6)*2.2), sw=Math.min(W*1.5,H*.98)*g; core=[.5,1-vy/H];
      S('star',0,W/2+.014*sw,vy-.0086*sw*1799/1708,sw,{sway:1.5,alpha:ss(26.72,26.92,p)*(1-ss(29.52,29.68,p)),scene:10,spin:spin*4.5+Math.pow(ss(28.3,29.6,p),2)*7}); }
    if(p>29.4){ // and breathes you out
      const al=ss(29.5,29.66,p), g=mix(3.4,1,Math.pow(ss(29.6,30.7,p),.6)), W1=bw*g, H1=bh*g; core=[.5,1-lip/H];
      S('galaxy',4,W/2,lip,Math.max(W*1.8,H*1.1),{alpha:.42*al,sway:0,scene:11}); S('breath',8,W/2-(480/906-.5)*W1,lip-(252/1445-.5)*H1,W1,{sway:1,alpha:al,scene:11}); }
  }
  if(seen(12)){
    const g=mix(1.3,1,ss(32.3,33.5,p)); core=[.5,1-lip/H];
    S('galaxy',4,W/2,lip,Math.max(W*1.15,H*.62)*g,{alpha:.95,sway:0,dim:.8,scene:12}); S('kiss',0,W/2-(385/738-.5)*kw*g,lip-(285/1510-.5)*kh*g,kw*g,{sway:.9,scene:12});
    const mw=tall?W*.47:H*.40, r=ss(32.7,33.6,p); S('moons',9,(tall?W*.76:W*.5+H*.42)+(1-r)*W*.5,H*.625+Math.sin(T*.5)*6*bob,mw,{sway:1.3,scene:12,rot:.10*Math.sin(T*.43)*bob+kick.moons});
  }
  if(seen(13)){ // the devourer: her mouth waits where the kiss was
    const w=tall?W*1.34:H*1.04, h=w*778/1042, mx=tall?W*.57:W/2, my=mix(lip,h*.448-H*.012,ss(35.6,36.6,p)), dv=ss(38.45,39.72,p), Z=Math.exp(Math.pow(dv,1.5)*3), al=1-ss(39.62,39.76,p); maw.x=mx; maw.y=my; maw.r=w*.052;
    core=[mx/W,1-my/H]; 
    if(al>0){ const B=(x)=>mx+(x-mx)*Z, C=(y)=>my+(y-my)*Z, jaw=maw.jaw;
      S('mass',0,B(W/2),C(H*(tall?.70:.74)),Math.max(W*1.5,H*.62)*Z,{sway:2.1,dim:.44,alpha:al*(1-ss(.35,.8,dv)),scene:13});
      S('devour',10,mx-(.562-.5)*w*Z,my-(.448-.5)*h*Z+Math.sin(T*.6)*3*bob*(1-dv),w*Z,{sway:1.15,alpha:al,open:jaw+dv*.5,dim:1-.94*ss(.62,.97,dv),scene:13});
      for(const f of food) if(f.s>.03&&dv<.5) S(f.k,0,f.x,f.y,f.w*(tall?W:H*.62)*f.s*(1-dv*2),{sway:0,rot:f.a,scene:13}); }
  }
  if(seen(14)&&p>39.5){
    const al=ss(39.6,39.76,p), gz=Math.exp((1-Math.pow(ss(39.66,41.0,p),.55))*2.9);
    const cw=Math.min(W*1.52,H*.86)*(1+.05*ss(41,41.8,p)), ch=cw*.98, fl=H*.885, q=ss(40.3,41.4,p), sw=Math.min(W*1.12,H*.62); 
    S('mass',0,W/2,H*.40,Math.max(W*1.75,H*.84)*mix(1.12,1,q),{sway:1.7,dim:.40,alpha:al*q,scene:14}); S('serpent',0,W/2,mix(-sw*.45,tall?H*.185:H*.17,q)+Math.sin(T*.5)*5*bob,sw,{sway:1.1,scene:14,dim:.95});
    const ex=mix(maw.x,W/2,ss(39.7,40.8,p)), ey=mix(maw.y,fl-ch*(.97-.542),ss(39.7,40.8,p)); core=[ex/W,1-ey/H];
    S('crowneye',0,ex-(.503-.5)*cw*gz,ey-(.542-.5)*ch*gz,cw*gz,{sway:.8,alpha:al,scene:14,spin:spin*3.2});
    G.bub=[]; [[.12,.27],[.90,.23],[.64,.15]].forEach(([u,k],i)=>{ const age=T-popped[i]-1.1, s=(age<0?0:1-Math.exp(-age*3.2)*Math.cos(age*8))*ss(40.6,41.2,p), b=(tall?W:H*.85)*k*s, x=tall?u*W:W/2+(u-.5)*cw*1.12; if(s>.02) S('bubble',0,x,fl+H*.004-b*346/428*.44,b,{sway:0,scene:14}); G.bub.push([x,fl-b*.45,s>.6?b*.45:0]); });
  }
}
/* the devourer: everything loose on the surface falls toward her mouth, and when she is full it all comes back up */
const maw={x:0,y:0,r:20,jaw:.2,suck:0,belly:0,burp:-9,bite:0};
const food=[['phone',.20,.18,.55],['shoe',.27,.80,.60],['mirror',.145,.38,.76],['jade',.19,.72,.81]].map(([k,w,u,v],i)=>({k,w,u,v,x:-1,y:0,vx:0,vy:0,a:0,s:0,st:'home',t:-9,i}));
let grab=null;
function bite(f){ snd.chomp(maw.x/W,clamp(maw.belly)); f.st='eaten'; f.t=T; f.s=0; maw.bite=1; maw.belly+=.27; press(maw.x,maw.y,maw.x+1,maw.y,55,0,0,maw.r); burst(maw.x,maw.y,.4,T*150); }
function burp(){ snd.burp(maw.x/W); maw.burp=T; maw.belly=0; for(let i=0;i<40;i++){ const a=rand(-.5,2.6),v=rand(200,760); wisp(maw.x+rand(-6,6),maw.y+rand(-6,6),Math.cos(a)*v,Math.sin(a)*v); }
  burst(maw.x,maw.y,.8,T*120); press(maw.x-maw.r,maw.y+4,maw.x+maw.r,maw.y+10,130,5,80,maw.r*1.5); for(let i=0;i<9;i++) newDrip();
  for(const f of food){ if(f.st!=='eaten') continue; const a=rand(.4,2.7); f.st='home'; f.t=T; f.x=maw.x; f.y=maw.y; f.s=.05; f.vx=Math.cos(a)*900; f.vy=Math.sin(a)*900; f.spin=rand(-9,9); } }
function stepMaw(dt){
  const here=split.id===13&&pg>35.9&&pg<39.8, b=T-maw.burp, out=b<1.3; if(!here){ grab=null; }
  maw.suck+=((here?(out?-1.7*(1-b/1.3):1+.35*Math.sin(T*1.6)+ss(38.4,39.6,pg)*1.2):0)-maw.suck)*(1-Math.exp(-dt*(out?14:3))); maw.bite*=Math.exp(-dt*4.5);
  const near=1-clamp(Math.hypot(ptr.x-maw.x,ptr.y-maw.y)/(Math.min(W,H)*.7)); maw.jaw+=((here?(out?.85:.08+.08*Math.sin(T*1.9)+near*ptr.z*.30+(grab?.28:0)-maw.bite*.62+maw.belly*.16):0)-maw.jaw)*(1-Math.exp(-dt*13));
  if(!here) return; if(maw.belly>=1&&T-maw.burp>2.5) burp();
  const U=Math.min(W,H);
  for(const f of food){ const hx=(H>W?f.u:.5+(f.u-.5)*.62)*W+Math.sin(T*.5+f.i*2)*U*.03, hy=f.v*H+Math.cos(T*.43+f.i*1.7)*U*.035;
    if(f.st==='eaten'){ if(T-f.t>7){ f.st='home'; f.t=T; f.x=hx; f.y=H*1.1; f.vx=0; f.vy=-200; } else continue; }
    if(f.x<0&&f.t<0){ f.x=hx; f.y=H*1.15; f.t=T; }
    const dx=maw.x-f.x,dy=maw.y-f.y,L=Math.hypot(dx,dy)||1; f.s+=((f.st==='fed'?clamp(L/(U*.42),.10,1):1)-f.s)*(1-Math.exp(-dt*(f.st==='fed'?12:3)));
    if(f.st==='held'){ const h=hands.get(grab&&grab.id); if(!h){ f.st='home'; continue; } const vx=(h.x-f.x)*13,vy=(h.y-f.y)*13; f.x+=vx*dt; f.y+=vy*dt; f.vx=vx; f.vy=vy; f.a+=(clamp(vx/900,-.6,.6)-f.a)*dt*8; if(L<maw.r*1.9){ grab=null; bite(f); } continue; }
    if(f.st==='fed'){ const p=1500+2600*(1-clamp(L/U)); f.vx+=(dx/L*p-dy/L*380)*dt; f.vy+=(dy/L*p+dx/L*380)*dt; const q=Math.exp(-dt*2.6); f.vx*=q; f.vy*=q; f.a+=dt*7; if(L<maw.r*1.5){ bite(f); continue; } }
    else { f.vx+=(hx-f.x)*9*dt+dx/L*maw.suck*34*dt; f.vy+=(hy-f.y)*9*dt+dy/L*maw.suck*34*dt; const q=Math.exp(-dt*2.2); f.vx*=q; f.vy*=q; f.spin=(f.spin||0)*q; f.a+=f.spin*dt; f.a+=(.14*Math.sin(T*.6+f.i*2)-f.a)*dt*2.2; }
    f.x+=f.vx*dt; f.y+=f.vy*dt; } }
const foodAt=(x,y)=>split.id===13&&pg<38.6?food.find(f=>(f.st==='home')&&f.s>.5&&Math.abs(x-f.x)<Math.max(30,f.w*(H>W?W:H*.62)*.55)&&Math.abs(y-f.y)<Math.max(34,f.w*(H>W?W:H*.62)*(f.k==='phone'||f.k==='mirror'?.85:.6))):null;
function letGo(h){ const f=grab.f,m=grab; grab=null; const dx=maw.x-f.x,dy=maw.y-f.y,L=Math.hypot(dx,dy)||1,v=Math.hypot(f.vx,f.vy); f.st=m.far<14||(v>110&&(f.vx*dx+f.vy*dy)/(v*L)>.3)||L<Math.min(W,H)*.36?'fed':'home'; if(f.st==='home') f.spin=clamp(f.vx/160,-7,7); }
const popped=[-9,-9,-9]; // foam domes: tap one and it bursts, then regrows
function pop(x,y){ if(split.id===14&&G.bub) G.bub.forEach(([a,b,r],i)=>{ if(r&&Math.hypot(x-a,y-b)<r){ popped[i]=T; snd.pop(a/W,r); press(a,b,a+1,b,170,3,10,r*.8); burst(a,b,.8,T*120); for(let k=0;k<26;k++){ const q=rand(0,TAU),v=rand(60,340); spark(a+Math.cos(q)*r*.7,b+Math.sin(q)*r*.7,Math.cos(q)*v,Math.sin(q)*v-60,rand(0,360),rand(1,2.6),rand(.5,1.3)); } } }); }
const place=(s,u,v)=>{ let x=(u-.5)*s.flip*s.w,y=(v-.5)*s.h; const c=Math.cos(s.rot),n=Math.sin(s.rot); return [s.cx+x*c-y*n,s.cy+x*n+y*c]; };
const unplace=(s,x,y)=>{ x-=s.cx;y-=s.cy; const c=Math.cos(s.rot),n=Math.sin(s.rot); return [(x*c+y*n)/s.w*s.flip+.5,(-x*n+y*c)/s.h+.5]; };

/* ---------- material: follows the journey unless one is chosen ---------- */
const mat=MATS['Rose goo'].map(a=>[...a]), poolMat=MATS['Rose goo'].map(a=>[...a]);
function stepMat(dt){ const k=1-Math.exp(-dt*3.2), to=(m,want)=>m.forEach((a,i)=>a.forEach((v,j)=>a[j]=mix(v,want[i][j],k)));
  const g=split.g,t=split.t,k2=split.kind==='fall'&&t>.72?g+1:split.kind==='plunge'&&t>.5?g+1:g, id=k2===0?(pg<1.55?0:1):k2===1?(pg<5.8?2:3):k2===7?voyage():k2===9?gulp():k2>7?k2+4:k2+2; split.id=id;
  to(mat,MATS[matPick]||MATS[['Rose goo','Molten gold','Molten gold','Molten gold','Holo opal','Rose goo','Molten gold','Molten gold','Holo opal','Molten gold','Amethyst jelly','Rose goo','Oil slick','Oil slick','Rose goo'][id]]);
  const b=k2, q=b===0?(pg<1.55?0:1):b===1?3:b===7?voyage():b===9?gulp():b>7?b+4:b+2; to(poolMat,MATS[matPick]||MATS[['Rose goo','Amethyst jelly','Amethyst jelly','Molten gold','Holo opal','Rose goo','Jade','Vinyl void','Holo opal','Amethyst jelly','Vinyl void','Amethyst jelly','Oil slick','Vinyl void','Oil slick'][q]]); }

/* ---------- light: every mark is a moving pen ---------- */
let pens=0; const pen=(x0,y0,x1,y1,w,h,a,c)=>{ if(pens>=PEN||a<.004||!on.light) return; const i=pens++*8; penA[i]=x0;penA[i+1]=y0;penA[i+2]=x1;penA[i+3]=y1;penA[i+4]=w;penA[i+5]=h;penA[i+6]=a;penA[i+7]=c; };
const HUES=[326,312,288,272,300,334,20,38,346]; // rose, magenta, amethyst, back through blush to rose gold
const hueAt=d=>{ const x=((d/150)%HUES.length+HUES.length)%HUES.length,i=Math.floor(x),a=HUES[i]; let b=HUES[(i+1)%HUES.length]; if(b-a>180)b-=360; if(a-b>180)b+=360; return mix(a,b,ss(0,1,x-i)); };
let rays=[],sparks=[];
const ray=(x,y,a,len,w,h,grow)=>{ if(rays.length<420) rays.push({x,y,a,len,w,h,grow,t:0,d:0}); };
const spark=(x,y,vx,vy,h,s,life)=>{ if(sparks.length<420) sparks.push({x,y,vx,vy,h,s,life,t:0,tw:rand(0,TAU)}); };
function burst(x,y,k,base){ const n=Math.round(26*k); for(let i=0;i<n;i++){ const a=Math.random()<.4?(i%2?0:Math.PI)+rand(-.3,.3):rand(0,TAU), hz=Math.abs(Math.cos(a)); ray(x,y,a,(26+50*Math.random()+130*hz**3*Math.random())*k,rand(.8,2.1),hueAt(base+rand(-160,160)),rand(.3,.7)); }
  for(let i=0;i<20*k;i++){ const a=rand(0,TAU),v=rand(50,300)*k; spark(x,y,Math.cos(a)*v,Math.sin(a)*v,hueAt(base+i*30),rand(1,2.4),rand(.5,1.3)); } }
function stepLight(dt){
  rays=rays.filter(r=>{ r.t+=dt; const k=Math.min(1,r.t/r.grow),L=r.len*(1-(1-k)**3); if(L>r.d+.3){ const c=Math.cos(r.a),s=Math.sin(r.a),m=(r.d+L)/2/r.len; pen(r.x+c*r.d,r.y+s*r.d,r.x+c*L,r.y+s*L,r.w*(1-.6*m),r.h+m*25,.62*(1-m)**1.1,clamp(1-m*3)); r.d=L; } return k<1; });
  stepRoses(dt); stepWisps(dt);
  const pull=(o,k)=>{ if(Math.abs(maw.suck)<.02) return; const dx=maw.x-o.x,dy=maw.y-o.y,L=Math.hypot(dx,dy)+20,f=maw.suck*k*dt*Math.exp(-L/(Math.min(W,H)*.9)); o.vx+=(dx-dy*.35)/L*f; o.vy+=(dy+dx*.35)/L*f; if(maw.suck>0&&L<maw.r+22) o.t+=dt*6; };
  for(const o of wisps) pull(o,2600);
  sparks=sparks.filter(s=>{ s.t+=dt; pull(s,1900); if(s.t>s.life) return false; const x=s.x,y=s.y,f=Math.pow(.95,dt*60); s.x+=s.vx*dt;s.y+=s.vy*dt;s.vx*=f;s.vy=s.vy*f+70*dt; pen(x,y,s.x,s.y,s.s,s.h,(1-s.t/s.life)*.62*(.65+.35*Math.sin(s.tw+s.t*17)),.9); return true; });
}

/* light as a storm: midpoint-displaced bolts. light as a rosette: a beam orbiting the finger */
function bolt(x0,y0,x1,y1,pw,h,n=5){ if(n>4) snd.zap(x1/W,pw); let P=[[x0,y0],[x1,y1]], d=Math.hypot(x1-x0,y1-y0)*.17; for(let l=0;l<n;l++){ const q=[P[0]]; for(let i=0;i<P.length-1;i++){ const a=P[i],b=P[i+1],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,o=rand(-1,1)*d; q.push([(a[0]+b[0])/2-dy/L*o,(a[1]+b[1])/2+dx/L*o],b); } P=q; d*=.55; }
  for(let i=1;i<P.length;i++){ pen(P[i-1][0],P[i-1][1],P[i][0],P[i][1],1.7*pw,h,.75*pw,1); if(pw>.5&&i>2&&Math.random()<.055){ const a=Math.atan2(P[i][1]-P[i-1][1],P[i][0]-P[i-1][0])+(Math.random()<.5?-1:1)*rand(.4,.9),L=Math.hypot(x1-x0,y1-y0)*rand(.12,.32); bolt(P[i][0],P[i][1],P[i][0]+Math.cos(a)*L,P[i][1]+Math.sin(a)*L,pw*.5,h+20,3); } } }
let wisps=[],wn=0; // light as breath: rainbow strands that leave the finger and curl upward
const wisp=(x,y,vx,vy)=>{ if(wisps.length<170) wisps.push({x,y,vx,vy,h:(wn+=47)%360,t:0,l:rand(.8,1.7),s:rand(0,TAU)}); };
function stepWisps(dt){ if(lightMode==='Breath') for(const [id,h] of hands) if(!h.soft&&!(held&&held.id===id)&&!(grab&&grab.id===id)) for(let i=0;i<1;i++) wisp(h.x+rand(-3,3),h.y+rand(-3,3),rand(-70,70),rand(-190,-60));
  wisps=wisps.filter(o=>{ o.t+=dt; const k=o.t/o.l; if(k>=1) return false; const x=o.x,y=o.y,c=Math.sin(y*.021+T*1.8+o.s*.35)+Math.cos(x*.017-T*1.1+y*.009), e=1-Math.exp(-dt*3.4); o.vx+=(c*125-o.vx)*e; o.vy+=(-175-60*Math.sin(x*.02+T+o.s*.3)-o.vy)*e; o.x+=o.vx*dt; o.y+=o.vy*dt; pen(x,y,o.x,o.y,mix(3.1,.9,k),o.h,.34*(1-k)*Math.min(1,o.t*5),.12); return true; }); }
let roses=[]; const RATIO=[[5,4],[3,2],[4,3],[5,3],[3,4]];
function rose(x,y,R,life,key){ if(roses.length<4) roses.push({x,y,R,life,key,g:0,t:rand(0,TAU),d:rand(0,TAU),r:RATIO[Math.floor(Math.random()*RATIO.length)],h:rand(0,900),p:null}); }
function stepRoses(dt){ roses=roses.filter(o=>{ const h=o.key!==undefined&&hands.get(o.key); if(h){ o.x+=(h.x-o.x)*Math.min(1,dt*11); o.y+=(h.y-o.y)*Math.min(1,dt*11); } else o.life-=dt; o.g+=((o.life>0?1:0)-o.g)*(1-Math.exp(-dt*5)); o.d+=dt*.4; const n=30,st=dt*26/n;
  for(let i=0;i<n;i++){ o.t+=st; const rx=o.R*o.g*Math.sin(o.r[0]*o.t+o.d),ry=o.R*o.g*Math.sin(o.r[1]*o.t); const q=[0,1,2].map(k=>{ const c=Math.cos(k*TAU/3),s=Math.sin(k*TAU/3); return [o.x+rx*c-ry*s,o.y+rx*s+ry*c]; }); if(o.p) q.forEach((v,k)=>pen(o.p[k][0],o.p[k][1],v[0],v[1],1.5,hueAt(o.h),.20*o.g,.5)); o.p=q; o.h+=3; } return o.life>0||h||o.g>.03; }); }

/* ---------- surface presses ---------- */
let segs=[]; const press=(x0,y0,x1,y1,wave,mem,goo,r)=>{ if(segs.length<40) segs.push([x0/H,1-y0/H,x1/H,1-y1/H,on.ripple*wave,on.membrane*mem,on.goo*goo*K.pour,r/H]); };

/* ---------- drips that hang from the real silhouettes ---------- */
const mine=(id,y)=>{ const v=1-y/H; if(lead<5&&v>lead-.05&&v<lead+1.1) return false; return (split.bot&&v<split.cut?split.bot:split.top).includes(id); };
let drips=[],dripT=0,nb=0; const ball=(x,y,r,k=1)=>{ if(nb<DROP){ const i=nb++*4; dropA[i]=x;dropA[i+1]=y;dropA[i+2]=r;dropA[i+3]=k; } };
function newDrip(near){
  const c=list.filter(s=>s.kind!==4&&s.kind!==3&&s.kind!==6&&s.alpha>.95&&ART[s.k].drips.length&&s.w<W*4&&s.k!=='dreamer'&&s.k!=='swimmer'); if(!c.length) return; let best=null,bd=1e9;
  for(let i=0;i<(near?60:8);i++){ const s=c[Math.floor(Math.random()*c.length)],d=ART[s.k].drips,a=d[Math.floor(Math.random()*d.length)],[x,y]=place(s,a[0],a[1]); if(x<8||x>W-8||y<20||1-y/H<poolY+.05||!mine(s.scene,y)) continue; if(drips.some(q=>q.on&&Math.hypot(q.x-x,q.y-y)<16)) continue; const v=near?Math.hypot(x-near[0],y-near[1]):Math.random(); if(v<bd){bd=v;best={s,a,x,y};} }
  if(!best||(near&&bd>150)) return; const r=rand(2.5,5.6)*Math.min(1.35,Math.max(.8,Math.min(W,H)/420)); drips.push({k:best.s.k,scene:best.s.scene,a:best.a,x:best.x,y:best.y,ox:0,vx:0,len:0,max:rand(26,110)*(.7+r/7),r,on:true,t:0,rate:rand(.5,1.1)});
}
function stepDrips(dt){
  nb=0; if(!on.goo){ drips=[]; return; } dripT-=dt; const cap=Math.round((split.id===3?24:18)*K.drips); if(dripT<0&&drips.length<cap){ newDrip(); dripT=rand(.10,.42)/Math.max(.6,K.drips*.7); }
  const py=H*(1-poolY);
  drips=drips.filter(d=>{ d.t+=dt;
    if(d.on){ const s=list.find(q=>q.k===d.k&&q.scene===d.scene&&q.alpha>.9); if(!s) return false; const [x,y]=place(s,d.a[0],d.a[1]); if(!mine(d.scene,y)) return false; const mv=x-d.x; d.x=x;d.y=y; d.vx+=(-d.ox*40-d.vx*4)*dt-mv*.5; d.ox+=d.vx*dt; // a lagging pendulum
      const q=d.len/d.max; d.len+=dt*(7+46*q*q+ (q>.8?150*(q-.8)*5:0))*d.rate*K.flow; if(d.y+d.len>py){ d.len=py-d.y; press(d.x-2,py+2,d.x+2,py+2,16*dt*60*.05,0,0,9); if(d.t>7) return false; }
      const n=Math.max(4,Math.min(12,Math.round(d.len/(d.r*1.1)))); for(let i=0;i<=n;i++){ const u=i/n; const w=mix(d.r*.80,d.r*.46,ss(0,.5,u))*(1-.45*ss(.75,1,q)*ss(.1,.6,u)); ball(d.x+d.ox*u*u,d.y-3+d.len*u,w*2.5,.62); } ball(d.x+d.ox,d.y+d.len,d.r*(1.35+.75*q)*1.95,1.05);
      if(d.len>=d.max&&d.y+d.len<py-6){ d.on=false; d.fy=d.y+d.len; d.fx=d.x+d.ox; d.v=70; d.neck=d.len*.9; } }
    else { d.v+=1000*dt; if(maw.suck>.05){ d.fx+=clamp((maw.x-d.fx)*2.2,-260,260)*maw.suck*dt; if(d.fy>maw.y) d.v-=1500*maw.suck*dt*(1-clamp((d.fy-maw.y)/(H*.45))); if(Math.hypot(d.fx-maw.x,d.fy-maw.y)<maw.r) return false; } const y0=d.fy; d.fy+=d.v*dt; const st=clamp(d.v/900,0,.9); for(let i=0;i<4;i++) ball(d.fx,d.fy-i*d.r*(1.0+st),d.r*(2.5-i*.55)*1.5,1); d.neck*=Math.exp(-dt*7); if(d.neck>3) for(let i=0;i<5;i++) ball(d.x,d.y-3+d.neck*i/5,d.r*1.7,.6);
      if(y0<py&&d.fy>=py&&poolY>0){ snd.drip(d.r,d.fx/W); press(d.fx-1,py+5,d.fx+1,py+5,190,0,0,d.r*2.6); for(let i=0;i<5;i++) spark(d.fx,py-2,rand(-60,60),rand(-150,-60),hueAt(d.fx+i*40),rand(.8,1.6),rand(.3,.7)); return false; }
      if(d.fy>H+60) return false; }
    return true; });
}

/* ---------- touch ---------- */
const hands=new Map(); let last=0,ghost=null,ghostT=3.2,touched=false;
function down(id,x,y,soft){ if(!soft&&id!=='ghost'){ const o=orbAt(x,y); if(o>=0) held={id,i:o,x,y,far:0}; const f=foodAt(x,y); if(f){ f.st='held'; grab={id,f,x,y,far:0}; } } const h={x,y,sx:x,sy:y,t:performance.now(),d:rand(0,900),sp:0,soft,moved:0,held:0}; hands.set(id,h); ptr.x=x;ptr.y=y; if(id!=='ghost'){ last=T; touched=true; ghost=null; hands.delete('ghost'); }
  if((held&&held.id===id)||(grab&&grab.id===id)){ press(x,y,x+.5,y,60,2,0,16); return h; }
  if(!soft){ snd.tap(x/W,y/H,id==='ghost'); press(x,y,x+.5,y,105,9,34,15); if(lightMode==='Storm') for(let i=0;i<2;i++) bolt(x+rand(-.2,.2)*W,-8,x,y,1.1,262+i*20,6); if(lightMode==='Breath') for(let i=0;i<16;i++) wisp(x,y,rand(-150,150),rand(-260,20)); if(lightMode==='Rosette') rose(x,y,Math.min(W,H)*.17,.9,id); burst(x,y,lightMode==='Ribbon'?.55:.32,h.d); near(x,y); toss(x,y,(Math.random()<.5?-1:1)*3.2); pop(x,y); for(let i=0;i<2;i++) newDrip([x,y]); } return h; }
function near(x,y){ if(pg<1.25){ const s=list.find(q=>q.k==='gate'); if(s){ const [u,v]=unplace(s,x,y); if(u>.27&&u<.73&&v>.2&&v<1.05){ openTo=1; openHold=T+7; } } }
  const h=hotAt(); if(h&&Math.hypot(x-h[0],y-h[1])<Math.min(W,H)*.22){ if(excite<.4&&(split.id===3||split.id===6)) for(let i=0;i<8;i++) newDrip(); excite=1.6; } }
function hotAt(){ const h=HOT[split.id]; if(!h||(split.id===1&&pg<1.9)||(split.id===3&&pg<6.2)) return null; const s=list.find(q=>q.k===h[0]&&q.alpha>.9); if(!s) return null; const q=place(s,h[1],h[2]); return mine(split.id,q[1])?q:null; }
let held=null; // the sphere under the finger
const orbXY=i=>{ const s=list.find(q=>q.k==='oracle'); if(!s||split.id!==6) return null; const q=place(s,ORBS[i][0],ORBS[i][1]); return mine(6,q[1])?[...q,ORBS[i][2]*s.w]:null; };
const orbAt=(x,y,k=1.45)=>{ for(let i=0;i<3;i++){ const o=orbXY(i); if(o&&Math.hypot(x-o[0],y-o[1])<Math.max(26,o[2]*k)) return i; } return -1; };
const next=(l,v)=>l[(l.indexOf(v)+1)%l.length];
function turnOrb(i,to){ if(i===0) lightMode=to||next(LIGHTS,lightMode); if(i===1) matPick=to||next(['Auto','Jade','Rose goo','Amethyst jelly','Molten gold','Holo opal','Oil slick','Vinyl void'],matPick); if(i===2) skin=to||next(SKINS,skin); announce(i); }
function relate(i){ rel[i]=+!rel[i]; snd.relate(i,rel[i]); const [a,b]=[[0,1],[0,2],[1,2]][i], A=orbXY(a),B=orbXY(b); if(A&&B&&rel[i]) for(let k=0;k<2;k++) bolt(A[0],A[1],B[0],B[1],.7,250+k*40,6); announce(a); if(rel.every(Boolean)) for(let k=0;k<3;k++) announce(k); }
function announce(i){ snd.orb(i); const o=orbXY(i)||[W/2,H/2,30]; press(o[0],o[1],o[0]+1,o[1],150,4,0,o[2]*1.2); burst(o[0],o[1],.65,i*300+T*40); syncDev(); keep(); } // the change leaves the sphere as a wave
const PROPS=['mirror','table','shoe','jade','jester','moons','disc'];
function toss(x,y,v){ if(![5,6,7,12].includes(split.id)) return; for(const k of PROPS){ const s=list.find(q=>q.k===k); if(s&&Math.abs(x-s.cx)<s.w*.42&&Math.abs(y-s.cy)<s.h*.42){ if(k==='disc'&&list.some(q=>q.k==='seated'&&Math.abs(x-q.cx)<q.w*.16&&y>s.cy)) continue; kickV[k]+=v; if(Math.abs(v)>2) snd.toss(k,x/W); return; } } }
function move(id,x,y){ const h=hands.get(id); if(!h) return; const now=performance.now(),dt=Math.max(.008,(now-h.t)/1000),dx=x-h.x,dy=y-h.y,d=Math.hypot(dx,dy); if(d<1.2) return; const sp=d/dt; h.sp=h.sp*.6+sp*.4; h.t=now; h.moved+=d; h.d+=d*1.15; ptr.x=x;ptr.y=y; if(id!=='ghost') last=T; if(held&&held.id===id) { held.far=Math.max(held.far,Math.hypot(x-held.x,y-held.y)); h.x=x; h.y=y; return; }
  if(grab&&grab.id===id){ grab.far=Math.max(grab.far,Math.hypot(x-grab.x,y-grab.y)); h.x=x; h.y=y; return; }
  if(split.id===13&&!h.soft&&id!=='ghost'){ maw.belly+=d/2800; }
  const k=h.soft?.34:1, pw=clamp(d/16,.35,2.2); press(h.x,h.y,x,y,54*k*pw,h.soft?1.2:11*Math.min(1.4,pw),h.soft?0:(id==='ghost'?20:36)*(1.35-clamp(h.sp/2200)),h.soft?11:18);
  const lm=h.soft?'Ribbon':lightMode; if(lm==='Storm'&&T-(h.arc||0)>.055){ h.arc=T; bolt(h.sx2??h.sx,h.sy2??h.sy,x,y,.72,250+Math.random()*40,5); h.sx2=h.x; h.sy2=h.y; }
  const w=clamp(1.7+h.sp*.0022,1.7,5)*(h.soft?.55:lm==='Ribbon'?1:.5), ga=lm==='Breath'?.3:1, n=Math.max(1,Math.ceil(d/22)); for(let i=0;i<n;i++) pen(h.x+dx*i/n,h.y+dy*i/n,h.x+dx*(i+1)/n,h.y+dy*(i+1)/n,w,hueAt(h.d-d*(1-i/n)),(h.soft?.32:.62)*ga,.75*ga);
  const a=Math.atan2(dy,dx); if(!h.soft){ const nr=h.sp>1100?3:h.sp>380?2:Math.random()<.55?1:0; for(let i=0;i<nr;i++) ray(x,y,a+(Math.random()<.5?1:-1)*Math.PI/2+rand(-.7,.7),18+Math.min(120,h.sp*.07)*Math.random(),rand(.9,2.2),hueAt(h.d+rand(-60,60)),rand(.25,.55)); }
  if(Math.random()<(h.soft?.25:.8)){ const b=a+Math.PI+rand(-1.2,1.2),v=rand(30,130)+h.sp*.05; spark(x,y,Math.cos(b)*v,Math.sin(b)*v,hueAt(h.d),rand(.8,1.9),rand(.5,1.2)); }
  if(!h.soft){ near(x,y); toss(x,y,clamp(dx/60,-.6,.6)); if(split.id===2){ const cx=x-W/2,cy=y-H*.47; twirlV+=clamp((cx*dy-cy*dx)/(cx*cx+cy*cy+4000)*2.4,-.5,.5); } if(Math.random()<.05*pw) newDrip([x,y]); } h.x=x;h.y=y; }
function up(id){ const h=hands.get(id); if(!h) return; if(held&&held.id===id){ const j=orbAt(h.x,h.y,1.9); if(held.far<16) turnOrb(held.i); else if(j>=0&&j!==held.i) relate(link(held.i,j)); held=null; } if(grab&&grab.id===id) letGo(h); if(!h.soft&&h.sp>900&&performance.now()-h.t<80) burst(h.x,h.y,.5,h.d); hands.delete(id); }
const ui=e=>e.target.closest&&e.target.closest('#dev');
// touch: a swipe scrolls and paints together. hold first, or go sideways, and it only paints
let lock=null,sc0=0,t0=0;
addEventListener('touchstart',e=>{ if(ui(e)) return; for(const t of e.changedTouches) down(t.identifier,t.clientX,t.clientY); if(e.touches.length===1){ lock=held||grab?'paint':null; sc0=scrollY; t0=e.timeStamp; } },{passive:true});
addEventListener('touchmove',e=>{ if(ui(e)||!hands.size) return; const t=e.changedTouches[0],h=hands.get(t.identifier); if(h&&lock===null){ const dx=Math.abs(t.clientX-h.sx),dy=Math.abs(t.clientY-h.sy); if(dx+dy>5) lock=e.timeStamp-t0>260||dx>dy*1.15?'paint':'scroll'; } if(lock==='paint'&&e.cancelable) e.preventDefault(); for(const q of e.changedTouches) move(q.identifier,q.clientX,q.clientY); },{passive:false});
for(const n of ['touchend','touchcancel']) addEventListener(n,e=>{ for(const t of e.changedTouches) up(t.identifier); });
addEventListener('scroll',()=>{ if(lock==='scroll'&&hands.size===1){ const [id,h]=[...hands][0]; if(id!=='ghost'&&id!=='mouse') move(id,h.x,h.sy-(scrollY-sc0)); } last=Math.max(last,T-4); },{passive:true});
addEventListener('pointerdown',e=>{ if(e.pointerType==='touch'||ui(e)) return; hands.delete('mouse'); down('mouse',e.clientX,e.clientY); });
addEventListener('pointermove',e=>{ if(e.pointerType==='touch'||ui(e)) return; if(!hands.has('mouse')) down('mouse',e.clientX,e.clientY,true); move('mouse',e.clientX,e.clientY); });
addEventListener('pointerup',e=>{ if(e.pointerType!=='touch') up('mouse'); });
document.addEventListener('mouseleave',()=>hands.delete('mouse'));
// a ghost hand shows that the surface answers, then stays out of the way
function haunt(dt){ if(calm.matches||hands.size){ if(!hands.has('ghost')) return; }
  if(!ghost){ if(T-last<(touched?14:0)) return; ghostT-=dt; if(ghostT>0) return; const l=Math.random()<.5; ghost={t:0,x0:W*(l?.16:.84),x1:W*(l?.80:.20),y:H*rand(.42,.66),a:H*rand(.05,.10),d:rand(1.5,2.1)}; down('ghost',ghost.x0,ghost.y); return; }
  ghost.t+=dt/ghost.d; const u=ss(0,1,ghost.t); move('ghost',mix(ghost.x0,ghost.x1,u),ghost.y+Math.sin(u*TAU*.9)*ghost.a); if(ghost.t>=1){ up('ghost'); ghost=null; ghostT=rand(5,8); } }

/* ---------- frame ---------- */
let tick=0,chime=0; const C3=(l,a)=>gl.uniform3f(l,a[0],a[1],a[2]);
const SKY=[[[.36,.05,.46],[.80,.12,.42]],[[.40,.05,.36],[.55,.10,.62]],[[.20,.02,.34],[.30,.05,.42]],[[.42,.10,.20],[.80,.32,.20]],[[.16,.10,.42],[.75,.30,.62]],[[.14,.06,.50],[.85,.10,.55]],[[.05,.17,.26],[.62,.12,.46]],[[.16,.03,.26],[.42,.08,.44]],[[.10,.16,.40],[.85,.14,.56]],[[.26,.04,.46],[.55,.14,.75]],[[.20,.02,.42],[.50,.05,.55]],[[.14,.03,.40],[.60,.12,.40]],[[.10,.03,.34],[.55,.06,.42]],[[.22,.02,.44],[.70,.05,.45]],[[.10,.10,.36],[.75,.12,.52]]];
function drawScene(ids){
  const lead=ids[0]===0?(pg<1.75?0:1):ids[0]===2?(pg<5.74?2:3):ids[0]===9?voyage():ids[0]===13?gulp():ids[0]; gl.disable(gl.BLEND); let p=P.bg; use(p,scn); gl.uniform2f(p.u.uRes,cv.width,cv.height); gl.uniform1f(p.u.uT,T); gl.uniform1f(p.u.uDeep,deep); gl.uniform2f(p.u.uCore,core[0],core[1]); C3(p.u.uA,SKY[lead][0]); C3(p.u.uB,SKY[lead][1]); quad();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); p=P.spr; gl.useProgram(p.p); gl.uniform2f(p.u.uView,W,H); gl.uniform1f(p.u.uT,calm.matches?T*.25:T);
  for(const s of list){ if(!ids.includes(s.scene)) continue; const a=ART[s.k], h=HOT[s.scene], hot=h&&h[0]===s.k, f=FX[s.k]||[0,0,0,0], w=WHIRL[s.k]||[0,0,0,1]; gl.uniform4f(p.u.uFx,...f); gl.uniform4f(p.u.uWhirl,...w); gl.uniform3f(p.u.uHot,hot?h[1]:.5,hot?h[2]:.5,hot?h[3]*(s.scene===1?1:clamp(excite)):0); gl.uniform1i(p.u.uKind,s.kind); bind(p,'uTex',tex[s.k],0); bind(p,'uMap',tex[s.k+'-map']||blank,1);
    gl.uniform4f(p.u.uBox,s.cx,s.cy,s.w,s.h); gl.uniform4f(p.u.uRot,Math.cos(s.rot),Math.sin(s.rot),s.flip,0); gl.uniform1f(p.u.uAsp,a.w/a.h); gl.uniform1f(p.u.uAlpha,s.alpha); gl.uniform1f(p.u.uDim,s.dim);
    gl.uniform1f(p.u.uSway,s.sway*K.undul*(calm.matches?.35:1)); gl.uniform1f(p.u.uOpen,s.open??open); gl.uniform1f(p.u.uBeat,beat); gl.uniform1f(p.u.uSpin,s.spin??spin); if(s.kind===7){ const m=matPick==='Auto'?[.2,1,.45,0]:[...MATS[matPick][1],.88]; ORBS.forEach((o,i)=>gl.uniform3f(p.u['uOrb['+i+']']||(p.u['uOrb['+i+']']=gl.getUniformLocation(p.p,'uOrb['+i+']')),...o)); [TINTL[lightMode],m,TINTS[skin]].forEach((c,i)=>gl.uniform4f(p.u['uOrbC['+i+']']||(p.u['uOrbC['+i+']']=gl.getUniformLocation(p.p,'uOrbC['+i+']')),...c)); gl.uniform3f(p.u.uRel,...relE); gl.uniform2f(p.u.uDelta,delta,held?held.i:-1); }
    const [u,v]=unplace(s,ptr.x,ptr.y); gl.uniform3f(p.u.uPtr,u,v,ptr.z); quad(); }
  gl.disable(gl.BLEND);
}
function frame(dt){
  dt=Math.min(dt,.033); T+=dt; const py=scrollY/H; pg+=(py-pg)*(1-Math.exp(-dt*9)); if(Math.abs(py-pg)<.0004) pg=py;
  const act=hands.size&&![...hands.values()][0].soft; settle(1); if(!(tick++%15)) stage(); twirlV*=Math.exp(-dt*1.1); twirl+=(twirlV+(calm.matches?.01:.05))*dt; for(const k in kick){ kickV[k]*=Math.exp(-dt*.9); if(k!=='disc') kickV[k]-=(((kick[k]+Math.PI)%TAU+TAU)%TAU-Math.PI)*dt*7; kick[k]+=kickV[k]*dt; }
  ptr.z+=((act?1:hands.has('mouse')?.55:0)-ptr.z)*(1-Math.exp(-dt*4));
  haunt(dt); if(openTo&&T>openHold) openTo=0; const want=Math.max(openTo,ss(.05,.85,pg)); open+=(want-open)*(1-Math.exp(-dt*(want>open?2.4:1.1)));
  excite*=Math.exp(-dt*.9); const ph=(T*1.02)%1; beat=(calm.matches?.4:Math.exp(-(((ph-.12)/.06)**2))+.65*Math.exp(-(((ph-.33)/.07)**2)))*(1+excite)+.12; spin+=dt*(calm.matches?.01:.055)*(1+excite*2);
  for(let i=0;i<3;i++) relE[i]+=(rel[i]-relE[i])*(1-Math.exp(-dt*3)); const ke=1-Math.exp(-dt*3.5); cry+=((skin==='Crystal')-cry)*ke; bub+=((skin==='Bubble')-bub)*ke; scl+=((skin==='Scales')-scl)*ke; const all=rel.every(Boolean); delta+=(all-delta)*(1-Math.exp(-dt*2));
  if(all&&(chime+=dt)>3.33){ chime=0; snd.pulse(); press(core[0]*W,(1-core[1])*H,core[0]*W+1,(1-core[1])*H,170,0,0,30); burst(core[0]*W,(1-core[1])*H,.6,T*90); } // whole ∆: a pulse every 3.33 s, in every scene
  if(held&&held.far>10){ const o=orbXY(held.i),h=hands.get(held.id); if(o&&h&&Math.random()<dt*42) bolt(o[0],o[1],h.x,h.y,.72,250+held.i*45,5); }
  journey(); stepMat(dt); stepMaw(dt); // after stepMat: that is what names the current scene
  if(excite>.3&&ph<dt*1.1){ const h=hotAt(); if(h){ snd.ripple(h[0]/W); press(h[0],h[1],h[0]+1,h[1],90*excite,0,0,W<H?38:52); burst(h[0],h[1],.7,T*200); } } // each excited beat ripples outward
  stepLight(dt); stepDrips(dt);
  // sound: heartbeats land on the same two peaks the art throbs on, and the slow voices read the same state
  if(snd.on){ const lub=ph>=.08&&ph-dt*1.02<.08, dub=ph>=.29&&ph-dt*1.02<.29; if(lub||dub) snd.beat(excite,dub); let speed=0,px=.5,touch=1; const t0=performance.now(); for(const [id,h] of hands) if(!h.soft&&t0-h.t<90&&h.sp>speed){ speed=h.sp; px=h.x/W; touch=id==='ghost'?.35:1; }
    snd.tick({id:split.id,T,pg,skin,mk:mat[3],speed,px,touch,gooOn:on.goo,fall:lead<5?Math.max(0,1-Math.abs(lead)/1.5):0,under:split.kind==='plunge'?Math.pow(Math.sin(Math.PI*split.t),.7):0,suck:maw.suck,jaw:maw.jaw,mx:maw.x/W,twirl:split.id===2?twirlV:0,delta,light:on.light?clamp(roses.length*.3+wisps.length/170):0}); }
  // surface
  const N=5,sd=Math.min(dt,.033)/N; let p=P.sim; gl.disable(gl.BLEND); use(p,simB); gl.uniform2f(p.u.uN,simA.w,simA.h); const tx=simA.h; // texels per screen height
  gl.uniform1f(p.u.uDt,sd); gl.uniform1f(p.u.uC2,Math.min((.40*tx)**2,.40/(sd*sd))); gl.uniform1f(p.u.uDamp,1.5/K.ripmem); gl.uniform1f(p.u.uTau,K.presmem); gl.uniform1f(p.u.uGrav,62*K.flow); gl.uniform1f(p.u.uT,T); gl.uniform1f(p.u.uAsp,asp); gl.uniform1f(p.u.uPool,poolY); gl.uniform1f(p.u.uCouple,on.light*5); gl.uniform1f(p.u.uDry,.10); gl.uniform1f(p.u.uRide,relE[2]); gl.uniform4f(p.u.uSuck,maw.x/H,1-maw.y/H,maw.suck,Math.max(.01,maw.r/H));
  const now=segs.splice(0,10), a=new Float32Array(40),b=new Float32Array(40); now.forEach((s,i)=>{ a.set(s.slice(0,4),i*4); b.set(s.slice(4),i*4); }); gl.uniform1i(p.u.uCount,now.length); if(now.length){ gl.uniform4fv(p.u.uSeg,a); gl.uniform4fv(p.u.uAmt,b); }
  bind(p,'uScene',scn.t,1); bind(p,'uLight',litA.t,2);
  for(let i=0;i<N;i++){ gl.bindFramebuffer(gl.FRAMEBUFFER,simB.f); bind(p,'uS',simA.t,0); quad(); [simA,simB]=[simB,simA]; }
  // light
  p=P.fade; use(p,litB); bind(p,'uL',litA.t,0); bind(p,'uS',simA.t,1); gl.uniform2f(p.u.uPx,1/simA.w,1/simA.h); gl.uniform2f(p.u.uRes,litB.w,litB.h); gl.uniform4f(p.u.uSuck,maw.x/H,1-maw.y/H,maw.suck*dt,Math.max(.01,maw.r/H)); gl.uniform1f(p.u.uAsp,asp); gl.uniform1f(p.u.uKeep,Math.exp(-dt*1.9/K.glowmem)); quad(); [litA,litB]=[litB,litA];
  if(pens){ p=P.pen; use(p,litA); gl.uniform2f(p.u.uView,W,H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE); gl.bindVertexArray(vaoPen); gl.bindBuffer(gl.ARRAY_BUFFER,bufPen); gl.bufferSubData(gl.ARRAY_BUFFER,0,penA,0,pens*8); gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,pens); gl.disable(gl.BLEND); pens=0; }
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,litA.t); gl.generateMipmap(gl.TEXTURE_2D);
  // drips
  p=P.goo; use(p,drp); bind(p,'uS',simA.t,0); gl.uniform2f(p.u.uN,simA.w,simA.h); gl.uniform2f(p.u.uRes,drp.w,drp.h); quad(); p=P.drop; use(p,drp); if(nb){ gl.uniform2f(p.u.uView,W,H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE); gl.bindVertexArray(vaoDrop); gl.bindBuffer(gl.ARRAY_BUFFER,bufDrop); gl.bufferSubData(gl.ARRAY_BUFFER,0,dropA,0,nb*4); gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,nb); gl.disable(gl.BLEND); }
  // body: during the fall the next scene is revealed behind the pour
  if(!split.bot) drawScene(split.top);
  else { const cut=Math.round(split.cut*cv.height); gl.enable(gl.SCISSOR_TEST); if(cut>0){ gl.scissor(0,0,cv.width,cut); drawScene(split.bot); } if(cut<cv.height){ gl.scissor(0,cut,cv.width,cv.height-cut); drawScene(split.top); } gl.disable(gl.SCISSOR_TEST); }
  // composite
  p=P.out; use(p,null); bind(p,'uScene',scn.t,0); bind(p,'uL',litA.t,1); bind(p,'uD',drp.t,2); gl.uniform1f(p.u.uSub,sub); gl.uniform1f(p.u.uFade,fade); gl.uniform1f(p.u.uHold,hold); gl.uniform1f(p.u.uUnder,under); gl.uniform4f(p.u.uDel,relE[0],relE[1],cry,bub); gl.uniform1f(p.u.uScl,scl); gl.uniform2f(p.u.uRes,cv.width,cv.height); gl.uniform2f(p.u.uPx,1/simA.w,1/simA.h); gl.uniform1f(p.u.uT,T); gl.uniform1f(p.u.uAsp,asp); gl.uniform1f(p.u.uPool,poolY); gl.uniform1f(p.u.uLead,lead);
  gl.uniform1f(p.u.uRip,K.ripple*on.ripple); gl.uniform1f(p.u.uMem,K.press*on.membrane); gl.uniform1f(p.u.uGoo,on.goo); gl.uniform1f(p.u.uAura,K.light*on.light); gl.uniform1f(p.u.uFlash,flash); gl.uniform2f(p.u.uCore,core[0],core[1]); C3(p.u.mBase,mat[0]); C3(p.u.mTint,mat[1]); C3(p.u.mGlow,mat[2]); gl.uniform4f(p.u.mK,...mat[3]); C3(p.u.qBase,poolMat[0]); C3(p.u.qTint,poolMat[1]); C3(p.u.qGlow,poolMat[2]); gl.uniform1f(p.u.qIri,poolMat[3][2]); quad();
}

/* ---------- loop, with quality that follows the phone ---------- */
let prev=0,avg=16,span=0,run=true,raf=0;
function loop(t){ raf=0; if(!run) return; const ms=t-prev; prev=t; if(ms<200){ avg+=(ms-avg)*.04; span+=ms; if(span>2600){ span=0; if(avg>25&&quality>.5){ quality=Math.max(.5,quality*.82); alloc(); avg=18; } } } frame(clamp(ms/1000,.004,.033)); raf=requestAnimationFrame(loop); }
const go=()=>{ if(!raf&&run&&!document.hidden){ prev=performance.now(); raf=requestAnimationFrame(loop); } };
document.addEventListener('visibilitychange',()=>{ if(document.hidden){ cancelAnimationFrame(raf); raf=0; hands.clear(); snd.sleep(); } else { go(); snd.wake(); } });
cv.addEventListener('webglcontextlost',e=>{ e.preventDefault(); run=false; cancelAnimationFrame(raf); raf=0; });
cv.addEventListener('webglcontextrestored',()=>{ gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'); build(); blank=solid([0,0,0,255]); scn=simA=simB=litA=litB=drp=null; for(const k in tex) delete tex[k]; fetching.clear(); ready.length=0; alloc(); stage(); run=true; go(); });
addEventListener('resize',()=>size());

/* ---------- dev mode ---------- */
const save={get(){ return {K,on,matPick,lightMode,skin,rel}; },put(d){ if(!d) return; for(const k in K) if(isFinite(d.K?.[k])) K[k]=+d.K[k]; for(const k in on) if(d.on&&k in d.on) on[k]=+!!d.on[k]; if(d.matPick==='Auto'||MATS[d.matPick]) matPick=d.matPick; if(LIGHTS.includes(d.lightMode)) lightMode=d.lightMode; if(SKINS.includes(d.skin)) skin=d.skin; if(Array.isArray(d.rel)&&d.rel.length===3) rel=d.rel.map(v=>+!!v); paint(); }};
const keep=()=>{ try{ window.claude?.hot?.snapshot?.(()=>save.get()); }catch{} };
function syncDev(){ for(const x of document.querySelectorAll('#mats button')) x.setAttribute('aria-pressed',x.dataset.m===matPick); for(const x of $('lights').children) x.setAttribute('aria-pressed',x.dataset.li===lightMode); for(const x of $('skins').children) x.setAttribute('aria-pressed',x.dataset.sk===skin); [...$('rels').children].forEach((x,i)=>x.setAttribute('aria-pressed',!!rel[i])); }
function paint(){
  $('lights').innerHTML=LIGHTS.map(n=>`<button data-li="${n}">${n}</button>`).join(''); $('skins').innerHTML=SKINS.map(n=>`<button data-sk="${n}">${n}</button>`).join(''); $('rels').innerHTML=RELS.map((n,i)=>`<button data-re="${i}">${n}</button>`).join('');
  $('layers').innerHTML=Object.entries(LAYERS).map(([k,n])=>`<button data-l="${k}" aria-pressed="${!!on[k]}">${n}</button>`).join('');
  $('mats').innerHTML=['Auto',...Object.keys(MATS)].map(n=>`<button data-m="${n}" aria-pressed="${n===matPick}">${n}</button>`).join('');
  $('knobs').innerHTML=Object.entries(KNOBS).map(([k,[n,a,b]])=>`<label for="k-${k}">${n}<input type="range" id="k-${k}" data-k="${k}" min="${a}" max="${b}" step="0.05" value="${K[k]}"></label>`).join(''); syncDev(); }
$('jumps').innerHTML=[0,2.75,4.6,7,9.2,11.75,14.9,17.85,22.1,25.1,28,31,33.7,37.3,41.7].map((p,i)=>[NAMES[i],p]).map(([n,p])=>`<button data-p="${p}">${n}</button>`).join('');
paint();
$('panel').addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return; const d=b.dataset; if(d.p) scrollTo({top:d.p*H,behavior:calm.matches?'auto':'smooth'}); if(d.l){ on[d.l]=+!on[d.l]; b.setAttribute('aria-pressed',!!on[d.l]); keep(); } if(d.m) turnOrb(1,d.m); if(d.li) turnOrb(0,d.li); if(d.sk) turnOrb(2,d.sk); if(d.re) relate(+d.re);
  if(b.id==='reset'){ for(const k in K) K[k]=KNOBS[k][3]; for(const k in on) on[k]=1; matPick='Auto'; lightMode='Ribbon'; skin='Jelly'; rel=[0,0,0]; snd.volume(1); paint(); keep(); } if(b.id==='wipe'){ for(const t of [simA,simB,litA,litB]){ gl.bindFramebuffer(gl.FRAMEBUFFER,t.f); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); } drips=[]; } });
$('panel').addEventListener('input',e=>{ const k=e.target.dataset.k; if(k){ K[k]=+e.target.value; if(k==='volume') snd.volume(K.volume); keep(); } });
$('tog').addEventListener('click',()=>{ const o=$('panel').hidden; $('panel').hidden=!o; $('tog').setAttribute('aria-expanded',o); });
$('ear').addEventListener('click',()=>{ if(snd.on) snd.stop(); else { snd.volume(K.volume); if(!snd.start()) return; snd.tap(.5,.3); } $('ear').setAttribute('aria-pressed',snd.on); });
addEventListener('pointerdown',()=>snd.wake(),true); // a call or another app can pause audio; the next touch brings it back
addEventListener('keydown',e=>{ if(e.key==='Escape'&&!$('panel').hidden) $('tog').click(); });
try{ window.claude?.hot?.ready?.(d=>save.put(d)); }catch{}

/* ---------- begin ---------- */
build(); blank=solid([0,0,0,255]); size(2);
pg=scrollY/H; { const l0=$('load'), boot=stage(true); let n=0; const total=fetching.size||1, watch=setInterval(()=>l0.style.setProperty('--p',.08+.92*Math.min(1,(total-fetching.size+ready.length)/total)),120);
boot.then(()=>{ settle(99); clearInterval(watch); l0.style.setProperty('--p',1); l0.classList.add('off'); go(); }); }
window.__melt={ snd, maw, food, burp,  stop(){ run=false; cancelAnimationFrame(raf); raf=0; }, frame, at(p){ scrollTo(0,p*H); pg=p; }, down,move,up, load:async p=>{ pg=p; await stage(true); settle(99); }, ready:()=>!!tex.gate, size:()=>[W,H], quiet(){ ghostT=1e9; }, turn:turnOrb, relate, orb:orbXY, state:()=>({lightMode,matPick,skin,rel}), set:(k,v)=>{ K[k]=v; },  info:()=>({pg,id:split.id,cut:split.cut,poolY,lead,tex:Object.keys(tex).length}) };
}
}
