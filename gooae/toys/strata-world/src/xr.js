// Strata World · in a headset. three opens the session (renderer.xr) on its WebGL backend and draws the scene straight into the eyes: no post chain,
// so tone mapping, saturation and a little glow sit at the end of every material instead (DirectRenderPipeline). Here is what a person has in there:
// where the world hangs, two hands, the goo, eyes, jelly and bubbles under their fingers, a small dock, and lighter clothes for the world.
// main.js loads this file only where a headset can be opened. It is the room that is in metres; the world keeps its own units, and W is the way between them.
import * as THREE from 'three/webgpu';
import {float,vec2,vec3,vec4,uniform,uv,texture,positionLocal,positionWorld,normalWorld,normalLocal,cameraPosition,output,saturation,normalize,length,dot,cross,cos,sin,exp,pow,abs,min,max,mix,step,smoothstep,saturate,oneMinus,fwidth,select,varying,transformNormalToView,time as clock} from 'three/tsl';
import {U,bakeNoise,nested,lighter,islanded} from './materials.js';
import {L} from './life.js';
import {clamp,norm} from './core.js';
import {bakeAtlas} from './atlas.js';
import {button,seat,tell} from './door.js';
import '/gooae/shell/gooae-xr.js';   // the VR kit of the raw-WebGL toys; only its sums are used here: grabbing, sticks, buttons, the dock's layout, the ladder

const G=window.GooXR.maths,TAU=Math.PI*2;
const WAND=.09,REST=.77,DOWN=-.675,BENT=REST*.9,PPM=2000,EM=.0172,SNAP=Math.PI/6,WALK=1.2,EYES=1.6,SOON=.1,TOGETHER=.3;   // metres, radians, seconds; as in the kit
const JOINTS=25,THUMB=4,INDEX=9,BONES=[[1,2],[2,3],[3,4],[0,1],[0,5],[0,10],[0,15],[0,20],[6,11],[11,16],[16,21]];for(let f=5;f<JOINTS;f+=5)for(let k=0;k<4;k++)BONES.push([f+k,f+k+1]);
const put=(o,x,y,z)=>{o[0]=x;o[1]=y;o[2]=z;return o},dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),wrap=a=>a-TAU*Math.round(a/TAU),v3=()=>[0,0,0];
const LIME=[.75,1,.13],PINK=[1,.07,.52],ALONE=/Android|Quest/.test(navigator.userAgent);   // a headset that is its own computer

export async function createVR(ctx){
 const {renderer,scene}=ctx,QS=new URLSearchParams(location.search),pinned=/^[012]$/.test(QS.get('xrlevel')||'')?+QS.get('xrlevel'):null;
 const W={x:0,y:0,z:0,yaw:0,s:1},head={x:0,y:EYES,z:0,yaw:0,q:[0,0,0,1]},grab=G.makeGrab(),push=[0,0],a1=v3(),a2=v3();
 const rig=new THREE.Group(),eyes=new THREE.PerspectiveCamera(70,1,.04,1200);rig.add(eyes);   // in the rig everything is in metres of the room
 const K={sat:uniform(1.15),glow:uniform(.2),thresh:uniform(1)};const noise=bakeNoise(renderer);let direct=null,cards=null;
 let session=null,age=0,t=0,fresh=false,touched=false,home={s:.4},lift=0,worn=[],hidden=[],ladder=G.makeLadder(),level=2,asked=1,asking=false,calm=0,room=false,limbo=false,cooking=0;const most=ALONE?1:2;   // the finest level is for a PC behind the headset
 const VR={active:false,eye:[0,2,6],look:[0,2,6],stick:null,hold:null,share:1,W,head,enter,leave,dress,undress,update,render,renderer,tell,wait,get room(){return room},get noise(){return noise},get waits(){return hidden.length+cooking},get level(){return level},get rung(){return ladder.rung},get dock(){return dock},hands:null};

 // ---------- never standing still for the graphics card
 // three waits for a new shader when a mesh is first drawn, and asks for finished readings on the window's frames, which a headset may stop for as long as
 // it shows its own. So in a session three takes shaders as they come (what is not ready is not drawn yet), and what it would ask the window for is asked here.
 const pipes=renderer._pipelines,back=renderer.backend,due=[],soon=[],own={make:back.createRenderPipeline,fence:back.utils._clientWaitAsync,drop:pipes._releasePipeline,forget:pipes._releaseProgram};let lazy=null;
 const held=f=>{const was=window.requestAnimationFrame;window.requestAnimationFrame=g=>due.push(g);try{return f()}finally{window.requestAnimationFrame=was}};
 function patient(on){if(on){back.createRenderPipeline=(o,p)=>held(()=>own.make.call(back,o,p));back.utils._clientWaitAsync=()=>held(()=>own.fence.call(back.utils));pipes.updateForRender=o=>{pipes.getForRender(o,lazy)};
   pipes._releasePipeline=pipes._releaseProgram=()=>{}}   // shaders of worlds one has been to are kept while the session lasts
  else{for(const [o,k] of [[back,'createRenderPipeline'],[back.utils,'_clientWaitAsync'],[pipes,'updateForRender'],[pipes,'_releasePipeline'],[pipes,'_releaseProgram']])delete o[k];for(const g of due.splice(0))requestAnimationFrame(g)}}
 const ask=()=>{if(due.length)for(const g of due.splice(0))held(g)},cooked=()=>{cooking--};

 // ---------- the two hands
 const side=id=>({id,source:null,kind:null,seen:false,blind:0,sure:false,does:'idle',since:0,world:false,hit:null,over:null,glass:false,poked:false,armed:false,rest:0,menuAt:-9,pull:0,squeeze:0,b1:false,b2:false,axes:[0,0],
  o:v3(),q:[0,0,0,1],d:[0,0,-1],tip:v3(),finger:v3(),palm:v3(),last:[NaN,0,0],vel:v3(),speed:0,gap:.1,at:{p:v3(),q:[0,0,0,1]},spot:v3(),
  trigger:G.makeButton(.35,.2),grip:G.makeButton(.5,.3),one:G.makeButton(),two:G.makeButton(),flick:G.makeFlick(),steady:G.makeSteady(),joints:null,poses:new Float32Array(JOINTS*16),radii:new Float32Array(JOINTS),
  toy:{o:v3(),d:v3(),tip:v3(),finger:v3(),vel:v3()},grab:null,goo:null,touch:null,seed:null,press:null,inside:null,lively:-9,reach:0,gear:null});
 const left=side('left'),right=side('right'),sides=[left,right],other=s=>s===left?right:left;VR.hands=sides;
 const buzz=(s,k,ms)=>{const g=s.source&&s.source.gamepad,a=g&&((g.hapticActuators&&g.hapticActuators[0])||g.vibrationActuator);if(!a)return;try{const p=a.pulse?a.pulse(k,ms):a.playEffect('dual-rumble',{duration:ms,strongMagnitude:k,weakMagnitude:k});if(p&&p.catch)p.catch(()=>{})}catch(e){}};
 function connect(s,c){if(s.source)drop(s);s.source=c;s.kind=!c?null:c.hand?'hand':'wand';s.seen=s.sure=false;s.blind=0;s.joints=s.kind==='hand'?Array.from(c.hand.values()):null;
  for(const b of [s.trigger,s.grip,s.one,s.two])b.mute();s.flick.mute()}   // what is held down when the room opens means nothing until it was let go
 function assign(){const w={left:null,right:null};for(const c of session.inputSources)if(w[c.handedness]!==undefined&&c.targetRayMode==='tracked-pointer')w[c.handedness]=c;for(const s of sides)if(s.source!==w[s.id])connect(s,w[s.id])}
 function read(s,frame,space,dt){const c=s.source;s.pull=s.squeeze=0;s.b1=s.b2=false;s.axes[0]=s.axes[1]=0;if(!c){s.seen=false;return}
  const pose=frame.getPose(c.targetRaySpace,space);let ok=!!pose;
  if(pose){const p=pose.transform.position,r=pose.transform.orientation;put(s.o,p.x,p.y,p.z);s.q[0]=r.x;s.q[1]=r.y;s.q[2]=r.z;s.q[3]=r.w;
   if(!pose.emulatedPosition){s.sure=true;s.blind=0}else if(s.sure&&(s.blind+=dt)>.5)ok=false}   // out of the cameras' sight: dead reckoning is good for a moment, then it drifts
  const pad=c.gamepad,b=pad&&pad.buttons,on=i=>!!(b&&b[i]&&b[i].pressed);
  if(s.kind==='hand')ok=fingers(s,frame,space,on(0),dt)&&ok;
  else{s.pull=b&&b[0]?b[0].value:0;s.squeeze=b&&b[1]?b[1].value:0;s.b1=on(4);s.b2=on(5);if(pad){const x=pad.axes,k=x.length>3?2:0;s.axes[0]=x[k]||0;s.axes[1]=x[k+1]||0}}
  if(!ok){if(s.seen)drop(s);s.seen=false;return}
  s.seen=true;G.turned(s.q,put(a1,0,0,-1),s.d);
  if(s.kind==='wand'){for(let i=0;i<3;i++)s.finger[i]=s.tip[i]=s.o[i]+s.d[i]*WAND;const g=c.gripSpace&&frame.getPose(c.gripSpace,space),p=g?g.transform.position:null;put(s.at.p,p?p.x:s.o[0],p?p.y:s.o[1],p?p.z:s.o[2])}
  const steady=Number.isFinite(s.last[0])&&dt>0;let v=0;for(let i=0;i<3;i++){s.vel[i]=steady?s.vel[i]+((s.finger[i]-s.last[i])/dt-s.vel[i])*(1-Math.exp(-dt/.04)):0;s.last[i]=s.finger[i];v+=s.vel[i]**2}s.speed=Math.sqrt(v)}
 const joint=(s,i,out)=>put(out,s.poses[i*16+12],s.poses[i*16+13],s.poses[i*16+14]);
 function fingers(s,frame,space,pressed,dt){const j=s.poses;if(!frame.fillPoses(s.joints,space,j))return false;frame.fillJointRadii(s.joints,s.radii);
  joint(s,INDEX,s.finger);joint(s,THUMB,a2);s.gap=dist(s.finger,a2);s.pull=pressed||s.gap<.013?1:s.gap>.027?0:s.trigger.down?.5:0;
  for(let i=0;i<3;i++)s.tip[i]=(s.finger[i]+a2[i])/2;s.steady.update(s.tip,dt);put(s.palm,-j[4],-j[5],-j[6]);put(s.at.p,s.tip[0],s.tip[1],s.tip[2]);return true}
 // in the world's own units, taken after the world was moved
 function publish(s){if(!s.seen)return;const q=s.toy;G.toToy(W,s.o,q.o);G.toToy(W,s.tip,q.tip);G.toToy(W,s.finger,q.finger);G.dirToToy(W,s.d,q.d);G.dirToToy(W,s.vel,q.vel);for(let i=0;i<3;i++)q.vel[i]/=W.s}
 const still=[0,0,0,1];

 // ---------- the trigger or pinch, and whom it belongs to: idle | soon | toy | dock | world | spent
 const palmed=s=>{put(a1,head.x-s.at.p[0],head.y-s.at.p[1],head.z-s.at.p[2]);const d=Math.hypot(...a1);return d>.12&&d<.75&&(a1[0]*s.palm[0]+a1[1]*s.palm[1]+a1[2]*s.palm[2])/d>.72};
 const hold=s=>{s.world=true;touched=true;letGo(s);buzz(s,.5,28)};
 function begin(s){if(s.world||s.poked){s.does='spent';return}if(s.hit){s.does='dock';s.over=s.hit.id;buzz(s,.55,22);return}if(s.glass||(limbo&&s.kind!=='hand')){s.does='spent';return}
  if(s.kind!=='hand'){s.does='toy';down(s);return}
  if(palmed(s)){s.does='spent';if(t-s.menuAt>.6){s.menuAt=t;dock.toggle()}return}
  const o=other(s),bare=o.kind==='hand'&&o.seen;if(bare&&o.does==='world'){s.does='world';hold(s);return}
  if(bare&&(o.does==='soon'||(o.does==='toy'&&t-o.since<TOGETHER))){if(o.does==='toy')up(o);s.does=o.does='world';hold(s);hold(o);return}   // two at once hold the world
  s.does=limbo?'spent':'soon';s.since=t}
 function act(s,dt){const edge=s.trigger.update(s.pull);if(edge===1)begin(s);if(s.does==='soon'&&(!s.trigger.down||t-s.since>=SOON)){s.does='toy';down(s)}
  if(edge===-1){const did=s.does;s.does='idle';if(did==='toy')up(s);else if(did==='world')s.world=false;else if(did==='dock'){const c=s.hit&&s.hit.id===s.over?s.hit:null;s.over=null;if(c)dock.press(c)}}
  else if(s.does==='toy')move(s,dt);
  if(s.one.update(s.b1)===1&&ctx.orbMode)ctx.hop();if(s.two.update(s.b2)===1)dock.toggle()}
 function drop(s){s.world=false;s.over=s.hit=null;s.poked=s.armed=false;if(s.does==='toy')up(s);letGo(s);s.does='idle';for(const b of [s.trigger,s.grip,s.one,s.two])b.mute();s.flick.mute();s.steady.reset();s.last[0]=NaN;s.speed=0}

 // ---------- what hands do to the world: the same touches the flat page writes, only smaller, as a finger is
 const T=ctx.touches,add=q=>{T.push(q);return q},gone=q=>{const i=q?T.indexOf(q):-1;if(i>=0)T.splice(i,1);return null};
 const letGo=s=>{if(s.grab){s.grab.b.grab=null;s.grab=null}s.touch=gone(s.touch);s.seed=gone(s.seed);s.press=gone(s.press);s.goo=null;s.reach=0};
 function take(s,b,off,depth){s.grab={b,off,depth};b.grab={target:b.p.slice()};b.sqv+=3;b.blinkT=ctx.time;buzz(s,.6,30)}
 function blobNear(p,slack){let best=null,m=slack;for(const b of ctx.GL.jelly.B)if(b.on&&!b.grab){const d=dist(p,b.p)-b.r-Math.hypot(...b.st)*.4;if(d<m){m=d;best=b}}return best}
 function down(s){const {o,d,tip}=s.toy,now=ctx.time,b=blobNear(tip,.05/W.s);if(b){take(s,b,[b.p[0]-tip[0],b.p[1]-tip[1],b.p[2]-tip[2]],0);return}
  const h=ctx.pickRay(o,d),bl=ctx.blobRay(o,d),gp=ctx.gooRay(o,d,.05,30),solid=h.type&&h.type!=='water';
  if(bl&&(!gp||bl.t<gp.t)&&!(solid&&h.t<bl.t)){take(s,bl.b,null,bl.t);return}
  if(gp&&!(solid&&h.t<gp.t)){s.goo={t0:now,p0:gp.p,p:gp.p,last:now,moved:false,on:false};s.touch=add({kind:0,x:gp.p[0],z:gp.p[2],vx:0,vz:0,r:.5,str:2.4});buzz(s,.25,14);return}
  ctx.tapRay(h);buzz(s,.7,34)}
 function move(s,dt){const {o,d,tip}=s.toy,now=ctx.time;
  if(s.grab){const {b,off,depth}=s.grab;if(!b.on||!b.grab){s.grab=null;return}b.grab.target=off?[tip[0]+off[0],tip[1]+off[1],tip[2]+off[2]]:[o[0]+d[0]*depth,o[1]+d[1]*depth,o[2]+d[2]*depth];const pull=dist(b.grab.target,b.p)/b.r;if(pull>.6&&Math.random()<dt*20)buzz(s,Math.min(.5,pull*.2),12);return}
  const q=s.goo;if(!q)return;const gp=ctx.gooRay(o,d,.05,30);
  if(gp){if(!q.moved&&!q.on&&Math.hypot(gp.p[0]-q.p0[0],gp.p[2]-q.p0[2])>.3){q.moved=true;s.touch.kind=1;s.touch.str=1;s.touch.r=.45}
   if(q.moved){const dw=Math.max(now-q.last,1/120),x=(gp.p[0]-q.p[0])/dw,z=(gp.p[2]-q.p[2])/dw,v=Math.hypot(x,z),k=v>12?12/v:1;s.touch.vx=s.touch.vx*.6+x*k*.4;s.touch.vz=s.touch.vz*.6+z*k*.4}
   q.last=now;q.p=gp.p;s.touch.x=gp.p[0];s.touch.z=gp.p[2]}
  if(!q.moved&&!q.on&&now-q.t0>.4){q.on=true;s.touch.kind=2;s.touch.r=.4;s.touch.str=3.6;s.seed=add({kind:3,x:s.touch.x,z:s.touch.z,vx:0,vz:0,r:.8,str:1});buzz(s,.5,40)}
  if(q.on&&Math.random()<dt*12)buzz(s,.18,20)}
 function up(s){const q=s.goo,g=s.grab;if(g&&g.b.grab){const v=s.toy.vel,k=Math.min(1,7/(Math.hypot(...v)+1e-3));g.b.v=[v[0]*k*.8,v[1]*k*.8,v[2]*k*.8]}   // a blob can be thrown
  if(q&&!q.moved&&!q.on){ctx.tapRay({type:'water',p:q.p});add({kind:0,x:q.p[0],z:q.p[2],vx:0,vz:0,r:.5,str:3.2,until:ctx.time+.25})}else if(q&&q.on)ctx.delight();letGo(s)}
 // a fingertip needs no trigger: goo gives and smears, skin dents and the eye blinks, bubbles pop, hearts ring, blobs are pushed about
 function feel(s,i,dt){const tip=U.tips.array[i],m=1/W.s;tip.w=0;if(!s.seen||s.world||s.poked||limbo){s.press=gone(s.press);return}const f=s.toy.finger,v=s.toy.vel,now=ctx.time;tip.set(f[0],f[1],f[2],.02*m);
  const g=ctx.GL.world,r=g.rect,on=f[0]>r[0]&&f[0]<r[2]&&f[2]>r[1]&&f[2]<r[3],deep=on?g.ground(f[0],f[2])-f[1]:-9;
  if(deep>(s.press?-.08:-.012)*m&&deep<.6*m&&!s.goo&&!s.grab){const sp=Math.hypot(v[0],v[2]),k=sp>12?12/sp:1;if(!s.press){s.press=add({kind:0,x:f[0],z:f[2],vx:0,vz:0,r:.35,str:2.2});buzz(s,.35,18);ctx.ripple(f)}
   Object.assign(s.press,{x:f[0],z:f[2],vx:v[0]*k,vz:v[2]*k,kind:sp>.8?1:0,str:sp>.8?1:2.2});if(sp>.8&&Math.random()<dt*14)buzz(s,Math.min(.4,sp*.06),12);s.lively=now}
  else s.press=gone(s.press);
  let hit=null;const slack=s.inside?.02*m:.004*m;
  for(const b of ctx.GL.jelly.B)if(b.on&&!(s.grab&&s.grab.b===b)){const d=dist(f,b.p)-b.r;if(d<slack){hit=b;const n=norm([b.p[0]-f[0],(b.p[1]-f[1])*.3,b.p[2]-f[2]]),k=(slack-d)*9*dt;for(let q=0;q<3;q++)b.v[q]+=n[q]*k*8;if(s.inside!==b){ctx.pokeBlob(b);buzz(s,.6,26)}break}}
  if(!hit)for(const b of ctx.W.bodies)if(dist(f,b.p)-b.s<slack){hit=b;if(s.inside!==b){ctx.poke(b,f.slice());buzz(s,.7,34)}break}
  if(!hit)for(const n of ctx.GL.nodes)if(n.die<0&&Math.hypot(f[0]-n.x,f[2]-n.z)<n.s+slack&&Math.abs(f[1]-g.ground(n.x,n.z)-n.s*.55)<n.s+slack){hit=n;if(s.inside!==n){ctx.poke({p:f.slice()},f.slice());buzz(s,.6,26)}break}
  if(!hit)for(const h of ctx.W.S.hearts)if(dist(f,h.p)<h.s*1.1+slack){hit=h;if(s.inside!==h){ctx.tapRay({type:'heart',h});buzz(s,.4,18)}break}
  s.inside=hit;if(hit)s.lively=now;
  const bub=ctx.bubbles;if(bub)for(let k=0;k<ctx.W.nb;k++){const R=bub[k*4+3];if(R>.05&&Math.hypot(f[0]-bub[k*4],f[1]-bub[k*4+1],f[2]-bub[k*4+2])<R+.01*m){ctx.popBubble(k,f.slice());bub[k*4+3]=0;buzz(s,.5,22)}}}
 // blobs hop where they like, but not through the person who stands among them
 function shove(dt){const e=VR.eye,m=1/W.s;for(const b of ctx.GL.jelly.B){if(!b.on||b.grab||b.p[1]-b.r>e[1])continue;const x=b.p[0]-e[0],z=b.p[2]-e[2],d=Math.hypot(x,z)+1e-3,over=.3*m+b.r-d;if(over>0){const k=Math.min(over,dt*6);b.p[0]+=x/d*k;b.p[2]+=z/d*k;b.v[0]+=x/d*dt*6;b.v[2]+=z/d*dt*6}}}

 // ---------- where one stands: at the shore, facing it, feet on the goo
 function spot(){const S=ctx.W.S;if(S.kind==='coast')return {x:.2,z:7.4,look:[-1.5,-6],s:.3};let best=null;const s=.4,top=(head.y>.3?Math.max(head.y,1.35):EYES)/s;
  // in front of the reef: the nearest eyes at half an arm's length from the face, no twig in it, and no half-sunk eye at the shins
  for(let z=3.8;z<6.6;z+=.2)for(let x=-2.2;x<=2.2;x+=.2){let low=Math.hypot(.4-x,3.3-z)-1,near=9,twig=9,skin=9,clear=9;const l=Math.hypot(x,z-.2),pane=[x-x/l*.6/s,top-.48/s,z-(z-.2)/l*.6/s];const h=[x,top,z];for(const p of S.pool)low=Math.min(low,Math.hypot(p.p[0]-x,p.p[2]-z)-p.s);
   for(const b of S.bulbs){const d=dist(h,b.p)-b.s;skin=Math.min(skin,d);if(b.kind>0&&b.s>.25)near=Math.min(near,d)}for(const b of S.nubs)skin=Math.min(skin,dist(h,b.p)-b.s);for(const q of S.hearts){twig=Math.min(twig,dist(h,q.p)-q.s);clear=Math.min(clear,dist(pane,q.p)-q.s)}
   const c=Math.min(low,1)-Math.abs(x)*.3-Math.abs(near-1.4)*1.5-Math.max(0,1-twig)*2-Math.max(0,.95-skin)*2-Math.max(0,.7-clear);if(!best||c>best.c)best={x,z,c}}return {x:best.x,z:best.z,look:[0,.2],s}}
 const floorAt=(x,z)=>{const S=ctx.W.S;return S.H&&!room?Math.max(S.H(x,z),-.1):0};
 // in one's own room the world is an island as wide as a table, at the height of one, an arm and a half away
 const table=()=>ctx.W.S.kind==='coast'?{x:-1,z:-8,s:.042,far:1.5}:{x:0,z:.8,s:.13,far:1.4};
 function place(){touched=false;grab.release();for(const s of sides){letGo(s);s.last[0]=NaN}
  if(room){home=table();W.s=home.s;W.yaw=wrap(head.yaw);lift=clamp(head.y-.95,.35,.75);G.pin(W,[home.x,0,home.z],[head.x-Math.sin(head.yaw)*home.far,lift,head.z-Math.cos(head.yaw)*home.far]);dock.settle();return}
  home=spot();W.s=home.s;W.yaw=wrap(head.yaw+Math.PI-Math.atan2(home.look[0]-home.x,home.look[1]-home.z));lift=0;const sits=head.y>.3&&head.y<1.35?head.y-EYES:0;   // on a chair the world comes down to meet the eyes
  lift=sits;G.pin(W,[home.x,floorAt(home.x,home.z),home.z],[head.x,lift,head.z]);dock.settle()}
 function outside(){if(room)return;const S=ctx.W.S;G.toToy(W,put(a1,head.x,head.y,head.z),a2);let x=a2[0],z=a2[2];const m=.28/W.s;   // the stick does not carry a face into the reef, nor out of the world
  if(S.kind==='reef'){const ax=S.E[0]+.6+m,az=S.E[2]+.6+m,q=Math.hypot(x/ax,z/az);if(q<1){x/=q||1;z/=q||1}const far=Math.hypot(x,z);if(far>11){x*=11/far;z*=11/far}}else{x=clamp(x,-17,13);z=clamp(z,-23,12)}
  if(x!==a2[0]||z!==a2[2]){const to=G.toRoom(W,[x,a2[1],z],v3());W.x+=head.x-to[0];W.z+=head.z-to[2]}}
 function travel(dt){for(const s of sides){const e=s.grip.update(s.squeeze);if(e===1&&s.seen&&s.does!=='dock'){if(s.does==='toy')up(s),s.does='spent';hold(s)}else if(e===-1&&s.world&&s.does!=='world')s.world=false}
  VR.stick=null;const held=left.world||right.world;
  if(left.seen&&!held){G.stick(left.axes[0],left.axes[1],push);const c=Math.cos(head.yaw),n=Math.sin(head.yaw),x=c*push[0]+n*push[1],z=c*push[1]-n*push[0];
   if(ctx.orbMode){G.dirToToy(W,put(a1,x,0,z),a2);VR.stick=[a2[0],a2[2]]}else if(push[0]||push[1]){touched=true;W.x-=x*WALK*dt;W.z-=z*WALK*dt;outside()}}
  if(ctx.orbMode&&!held){const o=ctx.GL.jelly.B[0].p;G.toRoom(W,o,a1);const x=a1[0]-head.x,z=a1[2]-head.z,d=Math.hypot(x,z);if(d>1.7){const k=(d-1.7)*(1-Math.exp(-dt*2))/d;W.x-=x*k;W.z-=z*k;outside()}}   // the orb leads, one follows
  const f=right.seen?right.flick.update(right.axes[0],right.axes[1]):null;if(!held&&(f==='left'||f==='right')){touched=true;G.turnAbout(W,head.x,head.z,f==='right'?SNAP:-SNAP);buzz(right,.3,14)}
  G.toToy(W,put(a1,head.x,head.y,head.z),a2);const g=floorAt(a2[0],a2[2])*W.s;
  if(held||grab.hands){const hand=s=>s.world&&s.seen?{p:s.at.p,q:still}:null;grab.update(W,hand(left),hand(right),home.s*.25,home.s*5);lift=W.y+g}
  else W.y+=(lift-g-W.y)*(1-Math.exp(-dt*5))}   // over hills and down to the water the feet stay on the ground

 // ---------- the dock: a bent pane at the waist, by ray or by fingertip
 const dock=(()=>{const cv=document.createElement('canvas'),c=cv.getContext('2d'),on=v3(),o=v3(),d=v3(),E=[0,EYES,0],pane=new THREE.Group(),M={map:null,alpha:uniform(0),deep:uniform(.55),half:uniform(new THREE.Vector2(.3,.1)),hot:[0,1].map(()=>uniform(new THREE.Vector4(9,9,0,0))),k:uniform(new THREE.Vector2())};
  let lay=null,open=true,az=0,fade=0,hush=1,busy=9,moving=false,waiting=0,sig='',polled=9,tex=null,meshes=null;
  const measure=(s,size,bold)=>{c.font=`${bold?800:600} ${size*PPM}px Nunito, ui-rounded, "Segoe UI", Roboto, system-ui, sans-serif`;return c.measureText(s).width/PPM};
  function paint(){const X=v=>v*PPM,box=(x,y,w,h,r)=>{c.beginPath();c.roundRect(X(x),X(y),X(w),X(h),X(Math.min(r,w/2,h/2)))},down=(y,h,...st)=>{const g=c.createLinearGradient(0,X(y),0,X(y+h));st.forEach((s,i)=>g.addColorStop(i/(st.length-1),s));return g};
   const word=(s,x,y,size,col,wide,bold)=>{measure(s,size,bold);c.fillStyle=col;c.textAlign='center';c.textBaseline='middle';c.fillText(s,X(x),X(y),X(wide))};
   cv.width=Math.ceil(X(lay.w));cv.height=Math.ceil(X(lay.h));box(.001,.001,lay.w-.002,lay.h-.002,.03);c.fillStyle=down(0,lay.h,'rgba(52,18,74,.95)','rgba(24,10,36,.95)','rgba(16,8,23,.95)');c.fill();
   const rim=c.createLinearGradient(0,0,cv.width,cv.height);['#FF4BBF','#B000FF','#25D9FF','#E8FF65'].forEach((s,i)=>rim.addColorStop(i/3,s));c.strokeStyle=rim;c.lineWidth=X(.0016);c.stroke();
   for(const l of lay.lines)word(l.text,lay.w/2,l.y,l.size,l.bold?'#F4E9FF':'#D9A5FF',lay.w-.036,l.bold);
   for(const b of lay.cells){let ink='#F4E9FF';box(b.x,b.y,b.w,b.h,.018);if(b.kind==='exit'){c.fillStyle=down(b.y,b.h,'#FF74CD','#F000A8','#D80098');ink='#fff'}else if(b.on){c.fillStyle=down(b.y,b.h,'#F6FFB8','#E8FF65','#C9EE2E');ink='#100817'}else c.fillStyle=b.kind==='own'?'rgba(16,8,23,.55)':down(b.y,b.h,'rgba(244,233,255,.22)','rgba(217,165,255,.12)','rgba(217,165,255,.08)');
    c.fill();if(!b.on&&b.kind!=='exit'){c.strokeStyle='rgba(244,233,255,.34)';c.lineWidth=X(.0009);c.stroke()}word(b.label,b.x+b.w/2,b.y+b.h/2,EM,ink,b.w-.018,true)}
   if(tex)tex.dispose();tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;tex.generateMipmaps=true;tex.minFilter=THREE.LinearMipmapLinearFilter;M.half.value.set(lay.w/2,lay.h/2);
   if(!meshes){M.map=texture(tex);const q=uv(),p=q.sub(.5).mul(M.half.mul(2)),lit=i=>{const h=M.hot[i],r=min(h.z,min(h.w,.018)),e=abs(p.sub(h.xy)).sub(h.zw).add(r),dd=min(max(e.x,e.y),0).add(length(max(e,0))).sub(r),px=max(fwidth(dd),1e-5);
      return vec3(...LIME).mul(i?M.k.y:M.k.x).mul(saturate(float(.5).sub(abs(dd.add(.001)).sub(.0013).div(px))).mul(.9).add(exp(abs(dd).mul(-220)).mul(.3)).add(step(dd,0).mul(.08)))};
     const wear=(func,thin,order)=>{const m=over(new THREE.MeshBasicNodeMaterial({transparent:true,depthWrite:false,depthFunc:func,side:THREE.DoubleSide}));m.colorNode=vec4(M.map.rgb.mul(1.35).add(lit(0)).add(lit(1)),M.map.a.mul(M.alpha).mul(thin));const x=new THREE.Mesh(new THREE.BufferGeometry(),m);x.frustumCulled=false;x.renderOrder=order;pane.add(x);return x};
     meshes=[wear(THREE.GreaterDepth,M.deep,20),wear(THREE.LessEqualDepth,1,21)];rig.add(pane)}   // behind an eyeball it still shows, for it holds the way out: faintly, or as if nothing were there once it is stuck in the reef or a hand comes to it
   M.map.value=tex;const g=new THREE.PlaneGeometry(lay.w,lay.h,24,1),P=g.attributes.position;for(let i=0;i<P.count;i++){const a=P.getX(i)/BENT;P.setX(i,Math.sin(a)*BENT);P.setZ(i,(1-Math.cos(a))*BENT)}meshes[0].geometry.dispose();for(const m of meshes)m.geometry=g}
  const look=()=>{polled=0;const items=[...ctx.menu(),{id:'recentre',label:'Recentre',press:place},{id:'exit',label:'Exit',press:leave}],hint=t<40&&!limbo?'Fingertips press, smear, poke, pop. Trigger grabs jelly, hold it to pour. Grips move the world.':'',now=JSON.stringify([ctx.title(),hint,items.map(i=>[i.id,i.label,!!i.on])]);
   if(now===sig)return;sig=now;lay=G.layout(ctx.title(),hint,items,measure);paint();for(const s of sides)s.hit=null};
  const local=(p,dir,out)=>{const e=pane.matrix.elements,x=p[0]-(dir?0:e[12]),y=p[1]-(dir?0:e[13]),z=p[2]-(dir?0:e[14]);return put(out,x*e[0]+y*e[1]+z*e[2],x*e[4]+y*e[5]+z*e[6],x*e[8]+y*e[9]+z*e[10])};
  const inRoom=(x,y,out)=>{const e=pane.matrix.elements,a=x/BENT,lx=Math.sin(a)*BENT,lz=(1-Math.cos(a))*BENT;for(let i=0;i<3;i++)out[i]=e[12+i]+e[i]*lx+e[4+i]*y+e[8+i]*lz;return out};
  const cell=slack=>{const x=on[1]+lay.w/2,y=lay.h/2-on[2];return x>-slack&&x<lay.w+slack&&y>-slack&&y<lay.h+slack?G.pick(lay,x,y)||'glass':null};
  return {pane,get open(){return open},settle(){put(E,head.x,head.y,head.z);az=-head.yaw;moving=false;waiting=0},toggle(){open=!open;if(open)this.settle()},clear(){open=true;fade=0;sig='';busy=9},
   press(c){for(const s of sides)if(s.poked||s.hit===c)buzz(s,.5,20);c.press();if(session)look()},
   where(id){const c=lay&&lay.cells.find(e=>e.id===id);return c?inRoom(c.x+c.w/2-lay.w/2,lay.h/2-c.y-c.h/2,v3()):null},
   // a finger has to come from before the glass, so the dock never presses itself by coming to rest in a hand
   reach(s,dt){s.rest=Math.max(0,s.rest-dt);const was=s.hit;s.hit=null;s.poked=s.glass=false;if(!open||fade<.5||!s.seen||s.world||s.does==='toy'||s.does==='soon'||s.does==='world'){s.armed=false;return}
    const wide=s.kind==='hand'?.008:.006;local(s.finger,false,o);
    if(G.pointOnSheet(o,BENT,on)&&on[0]>-.03&&on[0]<.07){const c=cell(.004);if(c&&on[0]>wide+.012)s.armed=true;
     if(c&&on[0]<=wide){s.poked=true;if(s.armed&&!s.rest&&s.does==='idle'&&c!=='glass'){s.armed=false;s.rest=.25;s.hit=c;this.press(c)}return}if(!c)s.armed=false}else s.armed=false;
    local(s.o,false,o);local(s.d,true,d);if(G.rayOnSheet(o,d,BENT,on)&&on[0]<2.5){const c=cell(.03);s.glass=!!cell(0);if(c&&c!=='glass'){s.hit=c;inRoom(on[1],on[2],s.spot);if(!was||was.id!==c.id)buzz(s,.16,9)}}},
   update(dt){if((polled+=dt)>.3)look();const far=Math.hypot(head.x-E[0],head.z-E[2]),yaw=wrap(-head.yaw-az),rise=head.y-E[1],used=sides.some(s=>s.hit||s.poked),off=moving?far>.08||Math.abs(yaw)>.1||Math.abs(rise)>.05:far>.45||Math.abs(yaw)>.95||Math.abs(rise)>.25;
    if(far>1.5)this.settle();else if(!moving){waiting=off&&!used?waiting+dt:0;if(waiting>.35){if(ctx.reduced)this.settle();else moving=true}}else{const k=1-Math.exp(-dt*3.6);E[0]+=(head.x-E[0])*k;E[1]+=rise*k;E[2]+=(head.z-E[2])*k;az=wrap(az+yaw*k);if(!off){moving=false;waiting=0}}
    const el=Math.max(DOWN,-.82+lay.h/2/REST),ce=Math.cos(el),n=Math.sin(el),x=Math.sin(az),z=-Math.cos(az);
    pane.matrixAutoUpdate=false;pane.matrix.set(-z,-x*n,-x*ce,E[0]+x*ce*REST,0,ce,-n,E[1]+n*REST,x,-z*n,-z*ce,E[2]+z*ce*REST,0,0,0,1);
    busy=sides.some(s=>s.does==='toy'||s.press||s.world)?0:busy+dt;const to=used?1:busy<.6?.14:1;hush=to<hush?Math.max(to,hush-dt/.15):Math.min(to,hush+dt/.3);fade=clamp(fade+(open?dt:-dt)/.18,0,1);M.alpha.value=fade*hush;pane.visible=fade>.01;
    const S=ctx.W.S;let deep=used||limbo||sides.some(s=>s.seen&&Math.hypot(s.finger[0]-pane.matrix.elements[12],s.finger[1]-pane.matrix.elements[13],s.finger[2]-pane.matrix.elements[14])<.3);
    for(const q of [-.4,0,.4])if(!deep){inRoom(q*lay.w,0,o);G.toToy(W,o,d);deep=S.kind==='reef'?((d[0]-S.C[0])/(S.E[0]+.4))**2+((d[1]-S.C[1])/(S.E[1]+.4))**2+((d[2]-S.C[2])/(S.E[2]+.4))**2<1:d[1]<floorAt(d[0],d[2])}
    M.deep.value+=((deep?1:.55)-M.deep.value)*Math.min(1,dt*8);
    sides.forEach((s,i)=>{const c=s.hit;if(c)M.hot[i].value.set(c.x+c.w/2-lay.w/2,lay.h/2-c.y-c.h/2,c.w/2,c.h/2);M.k.value.setComponent(i,c?(s.does==='dock'?1.8:1):0)})}}})();

 // ---------- what is seen of the hands: a crystal wand or a hand of glass, a thread of light, and a thread of goo while one pours
 function gear(s){const led=uniform(new THREE.Vector3(...LIME)),press=uniform(0),N=normalWorld,V=normalize(cameraPosition.sub(positionWorld)),nv=saturate(abs(dot(N,V))),rim=pow(oneMinus(nv),2),z=positionLocal.z;
  const film=(k,q)=>cos(vec3(0,.36,.62).add(nv.mul(1.1)).add(k).mul(TAU)).mul(.5).add(.5).mul(rim.mul(.5).add(q)),glass=k=>vec3(.1,.025,.3).mul(N.y.mul(N.y).mul(.55).add(.45)).add(film(k,.1)).add(vec3(.7,.38,1).mul(rim).mul(.4)).add(pow(saturate(dot(N,normalize(V.add(vec3(.25,.95,.35))))),38));
  const wm=new THREE.MeshBasicNodeMaterial({side:THREE.DoubleSide});const ring=oneMinus(smoothstep(.0021,.0025,abs(z.add(.024)))),bead=oneMinus(smoothstep(-.0862,-.0848,z)),neck=oneMinus(smoothstep(-.036,-.029,z));
  wm.colorNode=mix(mix(glass(z.mul(7)),led.mul(nv.mul(.45).add(.75)),ring).add(led.mul(neck).mul(press.mul(.6).add(.2))),mix(led,vec3(1),press.mul(.5).add(.35)).mul(1.3),bead);
  const lathe=(pts,n)=>{const g=new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(...p)),n).rotateX(Math.PI/2).toNonIndexed();g.computeVertexNormals();return new THREE.Mesh(g,wm)};
  const wand=new THREE.Group();wand.add(lathe([[0,.066],[.0044,.06],[.0088,.042],[.0098,.02],[.0082,-.008],[.0062,-.019],[.0084,-.0215],[.0084,-.0265],[.0056,-.029],[.0034,-.036],[.0017,-.06],[.0016,-.087]],6),lathe([[0,-.0848],[.0026,-.0855],[.0045,-.0874],[.0052,-.09],[.0045,-.0926],[.0026,-.0945],[0,-.0952]],12));
  const hm=new THREE.MeshBasicNodeMaterial();hm.colorNode=glass(N.x.mul(.2)).add(led.mul(press).mul(.25));
  const hand=new THREE.Group(),balls=new THREE.InstancedMesh(new THREE.SphereGeometry(1,12,8),hm,JOINTS),bones=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,10,1,true),hm,BONES.length);balls.frustumCulled=bones.frustumCulled=false;hand.add(balls,bones);
  const bm=new THREE.MeshBasicNodeMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}),full=uniform(0),q=positionLocal.z.negate();bm.colorNode=vec4(led.mul(mix(oneMinus(q),float(1),full)).mul(.5),1);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(.0011,.0011,1,6,1,true).rotateX(Math.PI/2).translate(0,0,-.5),bm),dot_=new THREE.Mesh(new THREE.SphereGeometry(.006,12,8),new THREE.MeshBasicNodeMaterial());dot_.material.colorNode=led.mul(1.4);beam.renderOrder=6;
  // the goo that falls from the tip: a tube along a bow from the tip over B to where it lands, with bulges sliding down
  const A=uniform(new THREE.Vector3()),B=uniform(new THREE.Vector3()),C=uniform(new THREE.Vector3()),rad=uniform(.05),tint=uniform(new THREE.Color()),sm=new THREE.MeshPhysicalNodeMaterial({roughness:.05,clearcoat:1,clearcoatRoughness:.03});
  const u=positionLocal.y.add(.5),iu=oneMinus(u),mid=A.mul(iu.mul(iu)).add(B.mul(iu.mul(u).mul(2))).add(C.mul(u.mul(u))),tan=normalize(B.sub(A).mul(iu).add(C.sub(B).mul(u)).add(vec3(0,-1e-4,0))),bx=normalize(cross(tan,vec3(.31,.1,.95))),by=cross(tan,bx),n=bx.mul(normalLocal.x).add(by.mul(normalLocal.z));
  sm.positionNode=mid.add(n.mul(rad).mul(mix(float(.45),float(1),u)).mul(pow(max(sin(u.mul(16).sub(U.t.mul(11))),0),3).mul(.55).add(1)).mul(smoothstep(0,.06,u).mul(.8).add(.2)));sm.normalNode=transformNormalToView(varying(n,'vStr'));sm.colorNode=tint;sm.emissiveNode=tint.mul(.25);
  const stream=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,9,28,true),sm);stream.frustumCulled=false;scene.add(stream);
  rig.add(wand,hand,beam,dot_);for(const x of [wand,hand,beam,dot_,stream])x.visible=false;return {led,press,wand,hand,balls,bones,beam,full,dot:dot_,stream,A,B,C,rad,tint}}
 const mt=new THREE.Matrix4(),qt=new THREE.Quaternion(),pt=new THREE.Vector3(),st=new THREE.Vector3(),Y=new THREE.Vector3(0,1,0),Zm=new THREE.Vector3(0,0,-1),dir=new THREE.Vector3();
 function dressHand(s){const g=s.gear||(s.gear=gear(s)),on=s.seen;g.wand.visible=on&&s.kind==='wand';g.hand.visible=on&&s.kind==='hand';g.led.value.set(...(s.world?PINK:LIME));g.press.value=s.kind==='hand'?clamp(1-(s.gap-.013)/.05,0,1):s.trigger.value;
  g.stream.visible=!!(on&&s.goo&&s.goo.on);g.beam.visible=g.dot.visible=false;if(!on)return;
  if(s.kind==='wand'){g.wand.position.set(...s.o);g.wand.quaternion.set(...s.q)}
  else{const j=s.poses,r=i=>(s.radii[i]>0?s.radii[i]:.008)*.94;for(let i=0;i<JOINTS;i++){g.balls.setMatrixAt(i,mt.makeScale(r(i),r(i),r(i)).setPosition(j[i*16+12],j[i*16+13],j[i*16+14]))}
   BONES.forEach(([a,b],i)=>{joint(s,a,a1);joint(s,b,a2);const l=dist(a1,a2),w=(r(a)+r(b))/2;dir.set(a2[0]-a1[0],a2[1]-a1[1],a2[2]-a1[2]).normalize();g.bones.setMatrixAt(i,mt.compose(pt.set((a1[0]+a2[0])/2,(a1[1]+a2[1])/2,(a1[2]+a2[2])/2),qt.setFromUnitVectors(Y,dir),st.set(w,l,w)))});g.balls.instanceMatrix.needsUpdate=g.bones.instanceMatrix.needsUpdate=true}
  // the ray ends in a light on what a trigger would take; a finger already in something needs no ray
  const point=s.hit,far=s.reach*W.s-(s.kind==='wand'?WAND:0),len=point?dist(s.spot,s.tip):s.reach>0&&far>.02?far:.35,busy=s.poked||s.inside||s.press||s.world||(s.kind==='hand'&&!point&&s.does!=='toy')||(s.reach>0&&far<=.02&&!point);
  if(!busy){for(let i=0;i<3;i++)a1[i]=point?s.spot[i]:s.tip[i]+s.d[i]*len;g.beam.visible=true;g.beam.position.set(...s.tip);dir.set(a1[0]-s.tip[0],a1[1]-s.tip[1],a1[2]-s.tip[2]).normalize();g.beam.quaternion.setFromUnitVectors(Zm,dir);g.beam.scale.set(1,1,len);g.full.value=point||s.reach>0?.75:0;g.dot.visible=point||s.reach>0;g.dot.position.set(...a1)}
  if(g.stream.visible){const p=s.toy.tip,q=s.goo.p,d=s.toy.d,h=dist(p,q)*.45;g.A.value.set(...p);g.B.value.set(p[0]+d[0]*h,p[1]+d[1]*h*.4+.06/W.s,p[2]+d[2]*h);g.C.value.set(q[0],q[1]-.03,q[2]);g.rad.value=.021/W.s;g.tint.value.set(ctx.R.seeds.flow.a)}}
 function reachOf(s){s.reach=0;if(!s.seen||s.hit||s.glass||s.world||limbo)return;const {o,d}=s.toy;if(s.grab){s.reach=dist(o,s.grab.b.p);return}const h=ctx.pickRay(o,d),b=ctx.blobRay(o,d),g=ctx.gooRay(o,d,.05,30);const m=Math.min(h.type?h.t:1e9,b?b.t:1e9,g?g.t:1e9);if(m<30)s.reach=m}

 // ---------- the world's lighter clothes (userData.vr of a mesh), put on when a session starts or a world is built in one, taken off at the end
 const size=k=>k.geometry[Math.min(2-level,k.geometry.length-1)];let kind=null;
 // tone mapping at the end of a material takes colours times alpha and gives them back so; blended any other way, whatever is half there gets a dark rim
 const over=m=>{if(m.transparent&&m.blending===THREE.NormalBlending)m.premultipliedAlpha=true;return m};
 const clothes=()=>cards||(cards=new THREE.CanvasTexture(bakeAtlas(true)),cards.premultiplyAlpha=true,cards.generateMipmaps=true,cards.minFilter=THREE.LinearMipmapLinearFilter,cards);   // its edges are not mixed with the black of empty pixels
 function dress(){for(const s of sides){letGo(s);s.inside=null}worn=[];hidden=[];const S=ctx.W.S,reef=S.kind==='reef',coat=room?'wornRoom':'worn';U.nest.value.set(...S.C,reef?1:0);U.nestE.value.set(...S.E);U.isle.value.set(...(reef?[0,.8,5.5,7.5]:[-1,-8,15,20]));if(S.kind!==kind){kind=S.kind;fresh=age>0}   // another landscape, another place to stand
  ctx.W.root.position.y=limbo?-9999:0;ctx.W.root.visible=true;   // out of sight, but drawn: that is what makes three build its shaders
  ctx.W.root.traverse(m=>{if(!m.isMesh)return;const f=m.userData.vr,flat={geometry:m.geometry,material:m.material,receiveShadow:m.receiveShadow,visible:m.visible};let k={geometry:[m.geometry]};
   if(f){k=m.userData[coat];if(!k){k=m.userData[coat]=f(noise,clothes());const q=k.material;if(ALONE)lighter(q);if(q.isMeshPhysicalNodeMaterial)nested(q);if(room)islanded(q);over(q)}m.material=k.material;m.geometry=size(k)}
   worn.push({m,k,flat});m.receiveShadow=false;   // where nothing receives a shadow three draws no shadow map
   if(room&&(m===ctx.W.sky||m.userData.far))m.visible=false;
   if(m!==ctx.W.sky&&m.visible){hidden.push(m);m.visible=false}})}   // one mesh more a frame: writing its shader takes a moment too, and so the reef grows in
 function undress(){for(const w of worn)Object.assign(w.m,w.flat);worn=[];hidden=[];if(ctx.W.root.position.y)ctx.W.root.position.y=0;ctx.W.root.scale.setScalar(1)}
 // between two worlds: main.js makes the next one meanwhile, and says when all is there
 function wait(on){limbo=on;for(const s of sides){letGo(s);s.inside=null;if(s.does==='toy'||s.does==='soon')s.does='spent'}ctx.W.root.visible=!on;if(!on)ctx.W.root.position.y=0}
 function quality(gap,views){if(pinned===null)ladder.step(gap,1/(session.frameRate||60));const to=pinned===null?Math.min(most,ladder.level):pinned;if(to!==level){level=to;for(const w of worn)w.m.geometry=size(w.k)}VR.share=[.35,.65,1][level];
  const sharp=pinned===null?ladder.sharp:1;if(Math.min(asked,sharp)<1)for(const v of views)if(v.requestViewportScale)v.requestViewportScale(sharp);asked=sharp}

 // ---------- one frame before the simulation: heads, hands, what they do
 function update(dt,frame){ask();const space=renderer.xr.getReferenceSpace(),pose=frame&&space&&frame.getViewerPose(space);t+=dt;if(!pose){for(const s of sides){if(s.seen)drop(s);s.seen=false}return}
  const p=pose.transform.position,r=pose.transform.orientation;head.x=p.x;head.y=p.y;head.z=p.z;head.q[0]=r.x;head.q[1]=r.y;head.q[2]=r.z;head.q[3]=r.w;head.yaw=G.yawOf(head.q);
  if(!age||(fresh&&!limbo))place();else if(age<.6&&age+dt>=.6&&!touched)place();if(!limbo)fresh=false;age+=dt;   // the first poses can still be from nowhere
  assign();const awake=session.visibilityState===undefined||session.visibilityState==='visible';for(const s of sides)if(awake)read(s,frame,space,dt);else{if(s.seen)drop(s);s.seen=false}
  travel(dt);G.toToy(W,put(a1,0,0,0),a2);rig.position.set(...a2);rig.rotation.set(0,-W.yaw,0);rig.scale.setScalar(1/W.s);G.toToy(W,put(a1,head.x,head.y,head.z),VR.eye);U.head.value.set(...VR.eye);U.metre.value=1/W.s;
  for(const s of sides)publish(s);dock.update(dt);for(const s of sides)if(s.seen){dock.reach(s,dt);act(s,dt);if(!session)return}
  sides.forEach((s,i)=>{feel(s,i,dt);reachOf(s);dressHand(s)});shove(dt);
  // every eye looks at the busier hand, or else at the face
  let who=null;for(const s of sides)if(s.seen){if(s.speed>.3||s.does==='toy')s.lively=ctx.time;if(ctx.time-s.lively<1.4&&(!who||s.speed>who.speed))who=s}VR.look=who?who.toy.finger.slice():VR.eye.slice();
  const pours=sides.find(s=>s.goo&&s.goo.on);VR.hold=pours?{id:-1,t0:pours.goo.t0,on:true,at:pours.goo.p}:null;
  if(hidden.length||cooking){if(hidden.length)hidden.shift().visible=true;ladder.grace(2);calm=0}else calm+=dt;
  for(const w of worn)if(w.k.count)w.m.geometry.instanceCount=Math.max(1,w.k.count());
  const now=performance.now();quality(calm>1?(now-VR.was)/1000:0,pose.views);VR.was=now}
 // fade: 0 is the world, 1 is none. The page gives the darkness by its exposure; in one's own room nothing may go dark, there the island shrinks away
 function render(fade=0){if(room)ctx.W.root.scale.setScalar(Math.max(1-fade,.001));if(!direct){const c=output.rgb.div(max(output.a,1e-3)),hot=max(c.sub(K.thresh),0);direct=new THREE.DirectRenderPipeline(renderer,vec4(saturation(c.add(min(hot,4).mul(K.glow)),K.sat).mul(output.a),output.a))}
  const P=ctx.R.post;K.sat.value=P.sat;K.thresh.value=P.thresh*.6;K.glow.value=P.bloom*.5;
  lazy=soon;try{direct.render(scene,eyes)}finally{lazy=null;while(soon.length){cooking++;soon.pop().then(cooked,cooked)}}}

 // ---------- coming and going
 async function enter(ar=false){if(session||asking)return;asking=true;look();let s=null;const xr=renderer.xr;
  try{s=await navigator.xr.requestSession(ar?'immersive-ar':'immersive-vr',{requiredFeatures:['local-floor'],optionalFeatures:['hand-tracking']});
   xr.enabled=true;xr._supportsLayers=false;xr.setReferenceSpaceType('local-floor');xr.setFramebufferScaleFactor(/Android|Quest/.test(navigator.userAgent)?.9:1);   // the headset's own framebuffer, with its own smoothing: nothing to copy on a phone chip
   Object.defineProperty(renderer,'currentSamples',{configurable:true,get:()=>4});room=ar;try{await xr.setSession(s)}finally{delete renderer.currentSamples}   // three asks this, once, whether that framebuffer shall be smooth; the page itself has no use for it
   xr.setFoveation(1);const rates=s.supportedFrameRates;if(s.updateTargetFrameRate&&rates&&Array.from(rates).includes(72))s.updateTargetFrameRate(72).catch(()=>{})}
  catch(e){console.warn('[strata] no session:',e);if(s)s.end().catch(()=>{});tell(e&&e.name==='NotAllowedError'?'The headset said no, so the world stays here on the page.':'The headset did not open. The world goes on here on the page.')}
  asking=false;look()}
 renderer.xr.addEventListener('sessionstart',()=>{session=renderer.xr.getSession();VR.active=true;age=t=0;fresh=touched=false;asked=1;level=pinned===null?most:pinned;limbo=false;cooking=0;tell('');ladder=G.makeLadder();VR.was=performance.now();grab.release();dock.clear();scene.add(rig);
  L.turn.value.set(Math.cos(.55),Math.sin(.55));ctx.begin();patient(true);dress();renderer.xr.getReferenceSpace().addEventListener('reset',()=>{for(const s of sides)drop(s);fresh=age>0});look()});
 renderer.xr.addEventListener('sessionend',()=>{for(const s of sides){try{connect(s,null)}catch(e){console.error('[strata]',e)}s.seen=false;s.inside=null;if(s.gear)s.gear.stream.visible=false}
  session=null;VR.active=false;VR.hold=VR.stick=null;undress();limbo=room=false;patient(false);scene.remove(rig);for(const v of U.tips.array)v.w=0;L.turn.value.set(Math.cos(.36),Math.sin(.36));ctx.end();look()});
 function leave(){if(session)session.end().catch(()=>{})}
 // through EventTarget itself: the shell takes a listener on the canvas for "this toy looks after a lost context by itself"
 EventTarget.prototype.addEventListener.call(renderer.domElement,'webglcontextlost',leave);

 // ---------- the buttons, in the shell's bar
 const into=button('vrbtn','Enter VR','VR','Enter VR',()=>session?leave():enter()),mine=ctx.room?button('arbtn','Your Room','AR','Your room, seen through the headset',()=>session?leave():enter(true)):null;
 function look(){seat(...(mine?[into,mine]:[into]));for(const b of [into,mine])if(b){b.disabled=asking;b.setAttribute('aria-pressed',String(!!session&&(b===mine)===room))}}
 look();return VR}
