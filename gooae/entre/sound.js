// The Long Melt: sound. Nothing is recorded: every noise is synthesized from the physics as it happens.
function makeSound(){
  const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v, rnd=(a,b)=>a+Math.random()*(b-a), hz=s=>73.42*Math.pow(2,s/12); // semitones above D2
  // one chord per scene, so the fall is also a harmony that keeps resolving somewhere new
  const CHORDS=[[0,7,14,18],[0,7,10,15],[-4,3,11,15],[5,12,17,21],[2,9,14,21],[0,6,12,15],[3,10,17,22],[-2,5,12,15],[5,9,16,20],[0,7,14,21],[-5,1,7,13],[0,7,12,19],[-4,3,7,12],[-7,-1,6,11],[5,12,16,24]];
  const HEART=[.22,1,.25,.7,.3,.35,.25,.15,.3,.25,.4,.35,.75,.5,.4]; // how loudly each scene's heart is heard
  let ac=null,on=false,vol=1,voices=0,B={},scene=0,lastDrip=0,lastZap=0,offT=0,metal=0,glass=0,deep=0,skin='Jelly';
  const now=()=>ac.currentTime;
  function noiseBuffer(){ const b=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate),d=b.getChannelData(0); let l=0; for(let i=0;i<d.length;i++){ const w=Math.random()*2-1; l=l*.86+w*.14; d[i]=w*.55+l*1.1; } return b; }
  function room(){ const n=Math.floor(ac.sampleRate*2.6),b=ac.createBuffer(2,n,ac.sampleRate); for(let c=0;c<2;c++){ const d=b.getChannelData(c); let l=0; for(let i=0;i<n;i++){ const t=i/n,k=.55*(1-t)+.04; l+=((Math.random()*2-1)-l)*k; d[i]=l*Math.pow(1-t,3.2)*Math.min(1,i/400); } } return b; }
  function build(ctx){
    ac=ctx; const G=v=>{ const g=ac.createGain(); g.gain.value=v; return g; };
    B.master=G(0); B.water=ac.createBiquadFilter(); B.water.type='lowpass'; B.water.frequency.value=18000; B.water.Q.value=.6; // closes when you go under
    const c=ac.createDynamicsCompressor(); c.threshold.value=-15; c.knee.value=12; c.ratio.value=9; c.attack.value=.004; c.release.value=.18;
    const clip=ac.createWaveShaper(),cu=new Float32Array(1025); for(let i=0;i<1025;i++){ const x=i/512-1; cu[i]=Math.tanh(x*1.25)*.90; } clip.curve=cu;
    B.dry=G(1.55); B.wet=G(1.35); const rv=ac.createConvolver(); rv.buffer=room(); B.dry.connect(B.water); B.wet.connect(rv); const rg=G(.8); rv.connect(rg); rg.connect(B.water); B.water.connect(c); c.connect(B.master); B.master.connect(clip); clip.connect(ac.destination);
    B.noise=noiseBuffer(); const src=ac.createBufferSource(); src.buffer=B.noise; src.loop=true; src.start();
    const ch=(type,f,q,wet)=>{ const b=ac.createBiquadFilter(),g=G(0),p=ac.createStereoPanner(); b.type=type; b.frequency.value=f; b.Q.value=q; src.connect(b); b.connect(g); g.connect(p); p.connect(B.dry); if(wet){ const w=G(wet); p.connect(w); w.connect(B.wet); } return {f:b.frequency,g:g.gain,p:p.pan}; };
    B.goo=ch('bandpass',500,2.2,.15); B.pour=ch('lowpass',420,.8,.3); B.suck=ch('bandpass',700,3.5,.2); B.air=ch('bandpass',300,.9,.4);
    // the drone: four slow voices that glide from chord to chord
    B.padF=ac.createBiquadFilter(); B.padF.type='lowpass'; B.padF.frequency.value=620; B.padF.Q.value=.9; B.padG=G(.0); B.padF.connect(B.padG); B.padG.connect(B.dry); const pw=G(.7); B.padG.connect(pw); pw.connect(B.wet);
    B.pad=CHORDS[0].map((s,i)=>{ const g=G([.30,.22,.17,.13][i]),o=[-1,1].map(k=>{ const v=ac.createOscillator(); v.type=k<0?'triangle':'sawtooth'; v.frequency.value=hz(s+(i?12:0)); v.detune.value=k*(5+i*2); const vg=G(k<0?1:.34); v.connect(vg); vg.connect(g); v.start(); return v; }); g.connect(B.padF);
      const l=ac.createOscillator(),lg=G(.05); l.frequency.value=.07+i*.043; l.connect(lg); lg.connect(g.gain); l.start(); return o; });
    // her voice, for the breath: a saw through two vowel formants
    B.voice=ac.createOscillator(); B.voice.type='sawtooth'; B.voice.frequency.value=hz(24); B.vg=G(0); const vib=ac.createOscillator(),vd=G(3.2); vib.frequency.value=5.1; vib.connect(vd); vd.connect(B.voice.frequency); vib.start(); B.vow=[[700,9],[1150,11],[2600,12]].map(([f,q],i)=>{ const b=ac.createBiquadFilter(); b.type='bandpass'; b.frequency.value=f; b.Q.value=q; const g=G([1,.7,.25][i]); B.voice.connect(b); b.connect(g); g.connect(B.vg); return b.frequency; }); B.vg.connect(B.wet); B.voice.start();
  }
  // ---- small instruments ----
  const end=(n,o)=>{ voices++; n.onended=()=>{ voices--; for(const x of o) x.disconnect(); }; };
  function route(g,pan,wet){ const p=ac.createStereoPanner(); p.pan.value=clamp(pan*1.5-.75,-.8,.8); g.connect(p); p.connect(B.dry); const o=[g,p]; if(wet){ const w=ac.createGain(); w.gain.value=wet; p.connect(w); w.connect(B.wet); o.push(w); } return o; }
  function tone(f0,f1,dur,g,{type='sine',at=.003,pan=.5,wet=.25,del=0,bend=.5}={}){ if(voices>44) return; const t=now()+del,o=ac.createOscillator(),e=ac.createGain(); o.type=type; o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(Math.max(12,f1),t+dur*bend); e.gain.setValueAtTime(.0001,t); e.gain.exponentialRampToValueAtTime(g,t+at); e.gain.exponentialRampToValueAtTime(.0001,t+dur); o.connect(e); const r=route(e,pan,wet); o.start(t); o.stop(t+dur+.02); end(o,[o,...r]); }
  function hiss(f0,f1,dur,g,{type='bandpass',q=1.5,at=.004,pan=.5,wet=.15,del=0}={}){ if(voices>44) return; const t=now()+del,s=ac.createBufferSource(),b=ac.createBiquadFilter(),e=ac.createGain(); s.buffer=B.noise; b.type=type; b.Q.value=q; b.frequency.setValueAtTime(f0,t); b.frequency.exponentialRampToValueAtTime(f1,t+dur); e.gain.setValueAtTime(.0001,t); e.gain.exponentialRampToValueAtTime(g,t+at); e.gain.exponentialRampToValueAtTime(.0001,t+dur); s.connect(b); b.connect(e); const r=route(e,pan,wet); s.start(t,Math.random()*2.5); s.stop(t+dur+.02); end(s,[s,b,...r]); }
  function bell(f,g,pan=.5,dur=2.2,del=0){ [[1,1],[2.76,.42],[5.4,.20],[8.93,.08]].forEach(([k,a])=>tone(f*k,f*k,dur/Math.sqrt(k),g*a,{pan,wet:.7,del,at:.002})); }
  function blip(f,g,pan,wet=.22,del=0){ tone(f,f*rnd(1.7,2.3),.055+42/f,g,{pan,wet,del,bend:.95}); } // a closing bubble rises in pitch
  const note=(i,o=2)=>{ const c=CHORDS[scene]||CHORDS[0]; return hz(c[((i%4)+4)%4]+12*(o+Math.floor(i/4))); };

  const E={
    drip(r,pan){ const t=now(); if(t-lastDrip<.05) return; const gap=clamp((t-lastDrip)*3,.35,1); lastDrip=t; const f=clamp(3300/r,480,1500)*(1-.42*deep)*rnd(.9,1.12), g=.17*gap*(.6+r/9);
      blip(f,g*1.35,pan,.45); hiss(2400,900,.03,g*.7,{pan}); if(metal>.4) tone(f*2.76,f*2.74,.5,g*.28*metal,{pan,wet:.6}); if(glass>.15) tone(f*3.1,f*3.1,.34,g*.22*glass,{pan,wet:.7}); },
    tap(pan,y,soft){ const k=soft?.3:1; tone(210,95,.16,.30*k,{pan,wet:.2}); blip(rnd(330,520),.22*k,pan,.3); hiss(1500,420,.11,.16*k,{pan,q:2.2}); const f=note(Math.floor((1-y)*8),2); tone(f,f,1.5,.075*k,{type:'triangle',pan,wet:.8}); tone(f*2,f*2,.8,.03*k,{pan,wet:.8});
      if(skin==='Crystal') for(let i=0;i<3;i++) tone(note(6+i*2,3),note(6+i*2,3),.5,.035*k,{pan,wet:.7,del:i*.035}); if(skin==='Bubble') blip(rnd(900,1300),.10*k,pan,.5,.06); if(skin==='Scales') for(let i=0;i<6;i++) hiss(3400,2600,.022,.07*k,{pan,q:6,del:i*.021}); },
    beat(excite,second){ const k=(HEART[scene]??.3)*(1+excite*.7)*(second?.62:1); if(k<.05) return; tone(second?118:104,second?58:47,.24,.42*k,{at:.008,wet:.12}); tone(second?205:185,92,.13,.30*k,{type:'triangle',wet:.08}); hiss(190,90,.12,.20*k,{type:'lowpass',q:.7}); },
    ripple(pan){ tone(note(2,1),note(2,1),1.6,.07,{type:'triangle',pan,wet:.9,at:.03}); tone(note(5,2),note(5,2),1.2,.035,{pan,wet:.9,at:.02,del:.08}); },
    chomp(pan,full){ const lo=1-.28*full; for(const [del,k] of [[0,1],[.17,.8],[.33,.55]]){ hiss(1500*lo,420,.085,.75*k,{type:'lowpass',q:3,pan,del}); hiss(3000,1300,.035,.42*k,{pan,q:2,del:del+.006}); hiss(1100*lo,800*lo,.05,.55*k,{pan,q:4,del:del+.018}); tone(170*lo,62,.11,.42*k,{pan,del,wet:.1}); hiss(520,2100,.10,.62*k,{pan,q:5,del:del+.07}); blip(rnd(380,560),.24*k,pan,.12,del+.11); } tone(520*lo,130,.24,.34,{type:'triangle',pan,del:.56,bend:.9}); tone(120*lo,240*lo,.10,.12,{pan,del:.72}); },
    burp(pan){ const t=now()+.02,D=1.15,o=ac.createOscillator(),m=ac.createOscillator(),md=ac.createGain(),e=ac.createGain(),sh=ac.createWaveShaper(),cu=new Float32Array(513); for(let i=0;i<513;i++){ const x=i/256-1; cu[i]=Math.tanh(x*3.2); } sh.curve=cu;
      o.type='sawtooth'; o.frequency.setValueAtTime(74,t); o.frequency.linearRampToValueAtTime(118,t+.16); o.frequency.exponentialRampToValueAtTime(62,t+D); m.type='square'; m.frequency.setValueAtTime(34,t); m.frequency.linearRampToValueAtTime(17,t+D); md.gain.value=.42; const a=ac.createGain(); a.gain.value=.58; m.connect(md); md.connect(a.gain);
      e.gain.setValueAtTime(.0001,t); e.gain.exponentialRampToValueAtTime(.50,t+.05); e.gain.setValueAtTime(.50,t+D*.55); e.gain.exponentialRampToValueAtTime(.0001,t+D); o.connect(a); a.connect(sh); const fs=[[430,650,360,5],[980,1250,760,7],[2300,2500,2100,9]].map(([x,y,z,q],i)=>{ const b=ac.createBiquadFilter(),g=ac.createGain(); b.type='bandpass'; b.Q.value=q; b.frequency.setValueAtTime(x,t); b.frequency.linearRampToValueAtTime(y,t+.2); b.frequency.linearRampToValueAtTime(z,t+D); g.gain.value=[2.6,1.7,.5][i]; sh.connect(b); b.connect(g); g.connect(e); return [b,g]; }).flat();
      const r=route(e,pan,.45); o.start(t); m.start(t); o.stop(t+D+.05); m.stop(t+D+.05); end(o,[o,m,md,a,sh,...fs,...r]); hiss(700,300,1.0,.16,{pan,q:1.2,at:.06}); for(let i=0;i<14;i++) blip(rnd(300,1100),rnd(.05,.12),clamp(pan+rnd(-.3,.3)),.5,.5+i*.075+rnd(0,.05)); },
    gulp(){ tone(620,95,.36,.40,{type:'triangle',wet:.4,bend:.9}); hiss(1100,160,.40,.34,{type:'lowpass',q:4,wet:.4}); tone(85,40,1.6,.36,{at:.12,wet:.7,del:.22}); tone(150,300,.12,.13,{del:.36}); },
    pop(pan,r){ hiss(4200,1400,.035,.42,{pan,q:.8}); blip(clamp(26000/r,420,1500),.26,pan,.5); for(let i=0;i<7;i++) blip(rnd(1300,2800),.04,clamp(pan+rnd(-.12,.12)),.6,.03+i*.035); },
    zap(pan,k){ const t=now(); if(t-lastZap<.075) return; lastZap=t; hiss(5200,1700,.09+.12*k,.20*k,{pan,q:.7,wet:.35}); tone(rnd(1300,2100),90,.10,.055*k,{type:'sawtooth',pan}); if(k>.9){ hiss(260,70,.8,.34,{type:'lowpass',q:.8,pan,wet:.6,at:.02}); } },
    orb(i){ const p=[.45,.25,.7][i]; bell(note([4,1,2][i],2),.13,p); blip([620,340,480][i],.18,p,.5); hiss(500,2600,.5,.07,{pan:p,q:3,at:.2,wet:.6}); },
    relate(i,made){ const [a,b]=[[4,1],[4,2],[1,2]][i]; if(made){ bell(note(a,2),.09,.4); bell(note(b,2),.09,.6,2.4,.12); bell(note(a+b,2),.05,.5,2.6,.24); } else tone(note(a,2),note(b,1),.5,.09,{type:'triangle',wet:.6,bend:1}); },
    pulse(){ bell(note(0,2),.07,.5,3); bell(note(2,2),.05,.3,3,.09); bell(note(3,2),.045,.7,3,.18); }, // whole ∆, every 3.33 s
    toss(k,pan){ if(k==='jester'){ for(let i=0;i<9;i++) tone(rnd(2300,3500),rnd(2300,3500),.16,.045,{pan,wet:.5,del:i*.045+rnd(0,.02)}); } else if(k==='jade'){ bell(740,.09,pan,.9); } else if(k==='moons'){ for(let i=0;i<5;i++) bell(note(3+i,2),.035,pan,1.6,i*.09); } else if(k==='table'||k==='disc'){ tone(420,95,.5,.13,{type:'sawtooth',pan,bend:1}); hiss(1600,500,.45,.12,{pan,q:3}); } else { hiss(400,1500,.28,.16,{pan,q:1.6,at:.09}); tone(note(5,2),note(5,2),.7,.05,{pan,wet:.6}); } }
  };
  let tickN=0,gulped=false;
  function tick(s){ // the continuous voices follow the state of the surface
    if(!on||!ac) return; scene=s.id; skin=s.skin; metal=s.mk[1]; glass=clamp(s.mk[2]-.45,0,1.3); deep=clamp((s.mk[0]-1)*.9);
    const deepNow=s.pg>39.58; if(deepNow&&!gulped&&s.pg<40.4) E.gulp(); gulped=deepNow; if(tickN++%2) return;
    const t=now(),to=(p,v,k=.08)=>p.setTargetAtTime(v,t,k), sp=clamp(s.speed/1500);
    to(B.goo.g,sp>.02?(.07+.46*Math.pow(sp,.7))*(s.gooOn?1:.35)*s.touch:0,.05); to(B.goo.f,(330+1100*sp)*(1-.35*deep)*(1+.35*Math.sin(s.T*31)*Math.sin(s.T*17.3)),.02); to(B.goo.p,clamp(s.px*1.5-.75,-.8,.8),.05);
    if(sp>.05&&s.gooOn&&Math.random()<.10+.22*sp) blip(rnd(260,900)*(1-.35*deep),rnd(.03,.10)*s.touch,s.px,.25);
    const f=s.fall; to(B.pour.g,.55*f,.15); to(B.pour.f,240+520*f+90*Math.sin(s.T*2.3),.1); if(f>.15&&Math.random()<.30*f) blip(rnd(140,520),rnd(.05,.16)*f,rnd(.1,.9),.4);
    const u=s.under; to(B.water.frequency,18000*Math.pow(.022,u),.06); if(u>.3&&Math.random()<.10*u) blip(rnd(320,760),.14,rnd(.2,.8),.5);
    const k=Math.max(0,s.suck); to(B.suck.g,.30*k*(.72+.28*Math.sin(s.T*9)),.07); to(B.suck.f,520+420*k+260*Math.sin(s.T*1.6)+160*s.jaw,.06); to(B.suck.p,clamp(s.mx*1.5-.75,-.8,.8),.1);
    const flap=s.id===9?.17*Math.max(0,Math.sin(s.T*1.25)):0, vor=s.id===10?.15+.07*Math.sin(s.T*1.9):0, tw=clamp(Math.abs(s.twirl)*.10,0,.22); to(B.air.g,Math.max(flap,vor,tw),.1); to(B.air.f,flap?260+420*Math.max(0,Math.sin(s.T*1.25)):vor?330+210*Math.sin(s.T*1.9):260+260*Math.abs(s.twirl),.08);
    const c=CHORDS[scene]||CHORDS[0]; B.pad.forEach((o,i)=>o.forEach(v=>to(v.frequency,hz(c[i]+(i?12:0)),.7))); to(B.padG.gain,(.060+.025*s.delta)*(1-.5*s.fall),.6); to(B.padF.frequency,480+260*Math.sin(s.T*.21)+500*sp+420*s.delta+380*s.light,.35);
    const sing=s.id===11?.42*(.55+.45*Math.sin(s.T*2.3)):0; to(B.vg.gain,sing,.18); to(B.voice.frequency,hz([24,26,31,29][Math.floor(s.T/3.3)%4]),.22); const w=.5+.5*Math.sin(s.T*.6); to(B.vow[0],620+260*w,.2); to(B.vow[1],980+420*w,.2);
    to(B.master.gain,vol,.12);
  }
  const api={ get on(){ return on; }, tick,
    start(ctx){ try{ if(navigator.audioSession) navigator.audioSession.type='playback'; }catch{} // on iPhone, play even when the ring switch is off
      if(!ac){ const C=window.AudioContext||window.webkitAudioContext; if(!ctx&&!C) return false; build(ctx||new C({latencyHint:'interactive'})); } clearTimeout(offT); on=true; if(ac.resume&&!ctx) ac.resume().catch(()=>{}); B.master.gain.setTargetAtTime(vol,now(),.25); return true; },
    stop(){ if(!ac) return; on=false; B.master.gain.cancelScheduledValues(now()); B.master.gain.setTargetAtTime(0,now(),.07); offT=setTimeout(()=>{ if(!on) ac.suspend(); },500); },
    wake(){ if(on&&ac&&ac.state!=='running') ac.resume().catch(()=>{}); }, sleep(){ if(ac&&ac.state==='running') ac.suspend().catch(()=>{}); }, volume(v){ vol=v; }, state:()=>ac?ac.state:'none', voices:()=>voices };
  for(const k in E) api[k]=(...a)=>{ if(on&&ac) try{ E[k](...a); }catch(e){ console.error(e); } };
  return api;
}
