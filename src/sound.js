"use strict";
// Original foley: resonating stone, granular glass and two detuned nasal cavities.
// All instruments are rendered once and shared by short, positionable voices.
function makeScore(rate=24000){
  const bank={};
  let seed=3814;
  const r=()=>((seed=seed*16807%2147483647)/2147483647),tau=Math.PI*2;
  const {sin,cos,exp}=Math;
  function patch(name,seconds,paint){
    const data=new Float32Array(Math.ceil(seconds*rate));
    // Damped oscillator driven by either a moving air column or pitched excitation.
    function voice(at,dur,f0,f1,amp,attack,decay,width=0,wobble=0){
      const offset=Math.round(at*rate),end=Math.min(data.length-offset,Math.ceil(dur*rate));
      let ph=0,y1=0,y2=0;
      const pole=exp(-Math.PI*width/rate);
      for(let i=0;i<end;i++){
        const t=i/rate,u=t/dur;
        const freq=f0+(f1-f0)*u+wobble*sin(t*34+sin(t*12));
        const w=tau*freq/rate;
        const env=Math.min(1,t/attack)*exp(-t*decay)*Math.min(1,(dur-t)*65);
        ph+=w;
        let sample;
        if(width){
          const y=2*pole*cos(w)*y1-pole*pole*y2+(r()*2-1);
          y2=y1;y1=y;
          sample=y*sin(w)*Math.sqrt(1-pole)*2;
        }else sample=sin(ph+.13*sin(ph*2.013));
        data[offset+i]+=amp*env*sample;
      }
    }
    function grit(at,span,count,pitch,volume){
      for(let i=0;i<count;i++){
        const freq=pitch*(.64+r()*.95);
        voice(at+span*r(),.022+r()*.045,freq,freq*.61,volume*(.3+r()),.001,55,120+r()*420);
      }
    }
    paint(voice,grit);
    let peak=.01;
    for(const v of data)peak=Math.max(peak,Math.abs(v));
    for(let i=0;i<data.length;i++)data[i]*=.85/peak;
    bank[name]=data;
  }
  for(let n=0;n<6;n++)patch("sole"+n,.38,(v,g)=>{
    const f=103+r()*32;
    v(0,.15,f*1.6,58,.68,.004,29,53);
    v(.012,.19,523+n*25,308,.31,.003,30,260);
    v(.056,.2,176,81,.32,.018,20,76);
    g(.022,.095,9,2300,.16);
    v(.067,.29,737+n*9,733+n*9,.051,.003,18);
    v(.092,.18,1120,490,.115,.045,12,370);
  });
  patch("skid",.67,(v,g)=>{
    v(0,.52,1640,298,.38,.032,5,630);
    v(.04,.44,476,126,.23,.015,7,60,55);g(0,.38,45,2100,.19);
  });
  patch("sleeve",.36,(v,g)=>{
    v(0,.27,580,1640,.5,.085,10,530);g(.04,.15,18,3190,.055);
  });
  patch("lungs",2.32,v=>{
    v(0,.86,434,1050,.57,.45,1.8,341,26);
    v(.06,.68,1380,2110,.18,.4,1.6,480);
    v(.97,1.25,941,282,.63,.24,2.4,260,32);
    v(1.09,.86,270,156,.22,.13,2.7,38);
  });
  patch("palm",.82,(v,g)=>{
    v(0,.37,89,37,1,.006,12,34);v(.015,.23,258,84,.34,.005,16,120);
    for(let j=0;j<5;j++){
      const at=.018+j*.018+r()*.015;
      v(at,.092,638-j*48,291-j*22,.23,.001,35,94);
      v(at,.22,1810-j*113,990,.055,.003,17);
    }
    g(.025,.17,16,1270,.1);v(.108,.48,228,144,.18,.12,7,22,17);
  });
  patch("sniff",1.65,(v,g)=>{
    for(const f of [282,453,1050,1820]){
      v(0,1.53,f*.72,f*1.6,1/Math.sqrt(f),1.27,.12,74+f*.08,24);
      v(.14,1.4,f*.68,f*1.53,.61/Math.sqrt(f),1.05,.05,47,19);
    }
    v(1.26,.33,153,67,.046,.09,7,22);
    g(1.43,.07,6,565,.017);
  });
  patch("draw",2.7,v=>{
    for(const f of [156,317,661,1466,3180]){
      v(0,2.7,f,f*1.25,.25,.19,.09,65+f*.12,21);
      v(.12,2.5,f*1.3,f,.13,.12,.1,49,12);
    }
    for(let i=0;i<21;i++)v(i*.116,.215,790+r()*340,2340+r()*830,.088,.14,.6,12);
  });
  patch("glass",.71,v=>{
    const f=836+r()*98;
    for(const [j,m] of [1,1.501,2.014,2.73,3.98].entries())
      v(j*.023,.52,f*m,f*m*1.032,.3/(j+1),.012,8+j,0,9);
  });
  patch("reach",.57,(v,g)=>{
    v(0,.4,380,86,.65,.16,3,118);v(0,.31,556,1800,.3,.2,2,438);
    g(.22,.072,6,740,.2);
  });
  patch("blow",2.67,(v,g)=>{
    v(0,2.58,330,128,.83,.66,.22,171,17);
    v(.08,2.43,1720,385,.29,.45,.17,460);
    v(.3,2.18,98,67,.14,.32,.2,0,8);g(.62,1.84,54,1490,.13);
  });
  patch("ash",1.08,(v,g)=>{
    g(0,.08,18,2800,.33);v(0,.9,3600,340,.51,.02,6,840);
    v(.03,.46,262,52,.51,.008,13,64);
  });
  patch("fire",3.42,(v,g)=>{
    v(0,3.42,129,212,.18,.13,.04,98,16);
    g(.03,3.25,90,1730,.22);g(.03,3.23,26,559,.37);
  });
  patch("lantern",4.35,v=>{
    for(const f of [217,325.4,488.6,657,1107]){
      v(0,4.35,f,f+.52,95/f,1.17,.23,0,.81);
      v(.24,3.98,f+1.65,f,57/f,1.54,.18);
    }
    v(.6,2.8,1521,1517,.061,.014,2.63);
  });
  patch("wind",7.31,(v,g)=>{
    for(const f of [96,185,392,864,1774])v(0,7.31,f,f*.65,3/Math.sqrt(f),1,.018,f*.38,28);
    for(let i=0;i<6;i++)v(r()*5,1.73,311+i*41,309+i*42,.054,.87,.96,6);
    g(.25,6.6,76,2900,.036);
  });
  patch("ivy",.85,(v,g)=>{g(0,.58,54,3489,.2);v(.04,.72,1940,358,.31,.13,4,430)});
  patch("gate",2.15,(v,g)=>{
    g(.02,.33,27,1353,.21);
    for(const f of [63,131,311,734,1576])v(.04,1.99,f,f*.92,4/Math.sqrt(f),.024,2.65,4,3);
  });
  patch("lost",2.69,(v,g)=>{
    v(0,.42,165,33,1,.007,8,56);g(.015,.17,32,782,.19);
    for(const f of [98,107,204,293,586])v(.065,2.52,f*1.32,f*.44,2.9/Math.sqrt(f),.18,1.07,0,3);
    v(.29,1.89,861,77,.23,.14,2,172);
  });
  patch("win",3.76,v=>{
    for(const [i,f] of [163,244.5,367,488,732,979].entries()){
      v(i*.114,3,f,f+1,3/Math.sqrt(f),.011,1.32);
      v(i*.114,2.84,f*2.017,f*2,1.17/Math.sqrt(f),.19,1.49);
    }
  });
  return bank;
}
if(typeof module==="object")module.exports={makeScore};

// Synthesis runs away from the render thread, including when opened via file://.
function prepareScore(){
  return new Promise(resolve=>{
    let url,worker;
    function done(bank){
      worker?.terminate();
      if(url)URL.revokeObjectURL(url);
      resolve(bank);
    }
    try{
      const source="const bank=("+makeScore.toString()+")();postMessage(bank,Object.values(bank).map(x=>x.buffer))";
      url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
      worker=new Worker(url);
      worker.onmessage=e=>done(e.data);
      worker.onerror=()=>done(makeScore());
    }catch{done(makeScore())}
  });
}

function createMixer(ctx,bank){
  const buffers={},loops={},live=new Set();
  for(const [name,data] of Object.entries(bank)){
    const loop=["wind","draw","lungs","lantern","fire"].includes(name);
    // Fold the fading tail into the attack for a continuous ambience.
    const blend=loop?Math.floor(data.length*.18):0;
    const length=data.length-blend;
    const buf=buffers[name]=ctx.createBuffer(1,length,24000);
    const ch=buf.getChannelData(0);
    ch.set(data.subarray(0,length));
    for(let i=0;i<blend;i++)ch[i]+=data[length+i]*(1-i/blend);
  }
  const master=ctx.createGain(),room=ctx.createGain(),limiter=ctx.createDynamicsCompressor();
  master.gain.value=room.gain.value=0;
  room.connect(master);master.connect(limiter);limiter.connect(ctx.destination);
  limiter.threshold.value=-12;limiter.ratio.value=5;limiter.attack.value=.005;
  // Asymmetric, damped reflections from the two corridor walls.
  for(const [time,side] of [[.063,-.66],[.107,.72]]){
    const delay=ctx.createDelay(),tone=ctx.createBiquadFilter(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
    delay.delayTime.value=time;tone.frequency.value=2050;pan.pan.value=side;gain.gain.value=.185;
    room.connect(delay).connect(tone).connect(gain).connect(pan).connect(master);
    gain.connect(delay);
  }
  function voice(name,level,side=0,pitch=1,loop=false,bus=room){
    const src=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
    src.buffer=buffers[name];src.loop=loop;src.playbackRate.value=pitch;
    gain.gain.value=level;pan.pan.value=side;
    src.connect(gain).connect(pan).connect(bus);
    if(!loop){
      live.add(src);
      src.onended=()=>{live.delete(src);src.disconnect();gain.disconnect();pan.disconnect()};
    }
    src.start();
    return {gain:gain.gain,pan:pan.pan,rate:src.playbackRate};
  }
  for(const key of ["wind","draw","lungs","lantern","fire"])loops[key]=voice(key,0,0,1,true);
  const targets=new WeakMap();
  function set(param,value,smoothing=.068){
    if(Math.abs((targets.get(param)??-100)-value)<.003)return;
    targets.set(param,value);
    param.setTargetAtTime(value,ctx.currentTime,smoothing);
  }
  function bed(key,vol,pan=0,pitch=1){
    const o=loops[key];
    set(o.gain,vol,.115);set(o.pan,pan);set(o.rate,pitch,.15);
  }
  let crouched=false,previous,actor,foot,state,attack,palm,braking,lamp,glint,nextLeaves;
  return function mix(h,p,m,yaw,mode,muted,fixtures){
    const playing=mode==="play";
    set(master.gain,muted?0:.84,.018);
    set(room.gain,playing?1:0,.037);
    if(actor!==h){
      for(const src of live)src.stop();
      actor=h;foot=0;state="";palm=attack=lamp=null;glint=nextLeaves=0;braking=false;
      if(playing)voice("gate",.36,0,.79);
    }
    if(previous!==mode){
      if(mode==="win"||mode==="lost")voice(mode,.74,0,1,false,master);
      previous=mode;
    }
    if(!playing)return;
    function space(q){
      const x=q.x-p.x,z=q.y-p.y,d=Math.hypot(x,z);
      return {d,pan:.94*(x*Math.cos(yaw)-z*Math.sin(yaw))/Math.max(.5,d),gain:1/(1+.24*d*d)};
    }
    const enemy=space(h.pos),speed=m.speed/1.55;
    const nearby=(key,level,pitch=1)=>voice(key,enemy.gain*level,enemy.pan,pitch);
    bed("wind",.102+.032*Math.sin(h.time*.41),.32*Math.sin(h.time*.16),.97+.1*speed);
    bed("lungs",.018+.16*m.run+.03*speed,-.07,.77+.69*m.run);
    bed("draw",h.suction*(.21+.39*enemy.gain),enemy.pan,.9+.17*h.suction);
    for(const torch of [true,false]){
      const f=fixtures.find(f=>f.l.torch===torch&&f.l.lit);
      const s=f?space({x:f.g.position.x/4,y:f.g.position.z/4}):null;
      const level=s?Math.max(0,1-s.d/3.6)**2:0;
      bed(torch?"fire":"lantern",level*(torch ? .32 : .115)*(f?.power??1),s?.pan||0);
    }
    if(crouched!==!!h.crouched){
      crouched=!!h.crouched;
      voice("sleeve",.17,-.16,crouched?.73:1.04);
    }
    const step=Math.floor(m.phase/Math.PI);
    if(foot!==step){
      foot=step;
      const side=step%2?-.18:.18;
      voice("sole"+((step*5+Math.floor(p.x+p.y))%6),(.105+.38*speed)*(1-.55*(m.low||0)),side,.88+.14*speed+.08*Math.random());
      voice("sleeve",.026+.105*speed,-side,.77+.36*Math.random());
      if(!h.crouched&&!h.maze.safe(p))voice("glass",.024+.104*speed**1.65,side,[.75,1,1.125,1.5,1.333][step%5]);
      if(h.time>nextLeaves){
        for(const [x,y] of [[.31,0],[-.31,0],[0,.31],[0,-.31]]){
          const q={x:p.x+x,y:p.y+y};
          if(!h.maze.open(q,false)){
            voice("ivy",.07+.12*speed,space(q).pan,.83+Math.random()*.38);
            nextLeaves=h.time+1.6;break;
          }
        }
      }
    }
    if(m.drive<-.61&&!braking&&speed>.26)voice("skid",.11+.31*speed,0,.88+speed*.23);
    braking=m.drive<-.61;
    if(h.state!==state){
      if(h.state==="inhale")nearby("sniff",.87);
      if(h.state==="blow")nearby("blow",.75);
      state=h.state;
    }
    if(lamp&&!lamp.lit)voice("ash",.64,space(lamp).pan);
    lamp=h.blow;
    if(h.grab&&h.grab!==attack)nearby("reach",.68);
    attack=h.grab;
    if(h.landing&&h.landing!==palm){
      palm=h.landing;
      const s=space(palm);voice("palm",.61*s.gain,s.pan,palm.front ? .82 : 1.04);
    }
    if(h.suction>.1&&h.time>glint){
      nearby("glass",.21*h.suction,.68+h.suction*.93);
      glint=h.time+.17;
    }
  };
}
