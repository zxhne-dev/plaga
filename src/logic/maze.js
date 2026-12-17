(function(root){
"use strict";
const {Grid,Hunter}=typeof module==="object"?require("./hunter.js"):TrailAI;
const layout=[
"###################",
"#...#....E....#...#",
"#.#.#.##...##.#.#.#",
"#.#...#..T..#...#.#",
"#.#...#.###.#...#.#",
"#..T..#.....#..T..#",
"###.#####.#####.###",
"#...#...#...#...L.#",
"#.#...#.###.#...#.#",
"#.....#...H...#...#",
"#.###.###.###.#.#.#",
"#..L#...#...#...#.#",
"###.###.###.#####.#",
"#...#..T....#.....#",
"#.###.###.###.###.#",
"#.....#.T...#..T..#",
"#.###.#..SL.#.###.#",
"#...#.........#...#",
"###################"];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
class Maze extends Grid{
  constructor(){
    super(layout.map(row=>row.replace(/[TL]/g,"+").split("")));
    this.lamps=[];
    layout.forEach((row,y)=>[...row].forEach((ch,x)=>{
      const p={x:x+.5,y:y+.5};
      if("TL".includes(ch))this.lamps.push({...p,torch:ch==="T",lit:true});
      if(ch==="E")this.exit=p;
      if(ch==="S")this.start=p;
      if(ch==="H")this.spawn=p;
    }));
  }
  fits(p,r){
    for(const dx of [-r,r])for(const dy of [-r,r])
      if(!this.open({x:p.x+dx,y:p.y+dy},false))return false;
    return true;
  }
  camera(p,dx,dy,length){
    // Slab intersections against nearby expanded tiles avoid discrete zoom steps.
    const pad=.121;
    const minX=Math.floor(Math.min(p.x,p.x+dx*length)-pad);
    const maxX=Math.floor(Math.max(p.x,p.x+dx*length)+pad);
    const minY=Math.floor(Math.min(p.y,p.y+dy*length)-pad);
    const maxY=Math.floor(Math.max(p.y,p.y+dy*length)+pad);
    for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++){
      if(this.open({x,y},false))continue;
      let lo=0,hi=length;
      for(const [delta,origin,cell] of [[dx,p.x,x],[dy,p.y,y]]){
        if(Math.abs(delta)<1e-8){
          if(origin<cell-pad||origin>cell+1+pad)hi=-1;
          continue;
        }
        const a=(cell-pad-origin)/delta,b=(cell+1+pad-origin)/delta;
        lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
      }
      if(lo<=hi)length=Math.max(0,lo-.001);
    }
    return length;
  }
  reset(){for(const l of this.lamps){l.lit=true;this.rows[Math.floor(l.y)][Math.floor(l.x)]="+"}}
}
// Same coordinates as the maze. Masonry supports movement on this layer.
class Rooftops extends Grid{
  constructor(maze){
    super(maze.rows);
    this.maze=maze;
  }
  open(p,hunter=true){
    if(!hunter)return this.maze.open(p,false);
    return p.x>=0&&p.x<this.w&&p.y>=0&&p.y<this.h&&!this.safe(p);
  }
  canBlow(from,lamp){
    // Wind travels above masonry up to the edge of the lit tile.
    const d=Math.max(Math.abs(from.x-lamp.x),Math.abs(from.y-lamp.y));
    const k=.5001/d;
    return this.clear(from,{x:lamp.x+(from.x-lamp.x)*k,y:lamp.y+(from.y-lamp.y)*k});
  }
  routes(p,hunter=true){
    const paths=super.routes(p,hunter);
    return {queue:paths.queue,path:q=>this.clear(p,q,hunter)?[{...q}]:paths.path(q)};
  }
}
class Stalker extends Hunter{
  constructor(grid){
    const patrol=[[9,13],[9,16],[13,17],[15,11],[17,5],[9,1],[5,5],[1,11],[5,15],[9,17],[9,9]].map(([x,y])=>({x:x+.5,y:y+.5}));
    super({grid:new Rooftops(grid),spawn:{x:10.5,y:10.5},patrol,config:{fullSpeed:1.55,decision:1/60,patrolSpeed:.79,trackSpeed:1.18,chaseSpeed:2.1,retreatSpeed:1.1,catchRadius:.4,inhaleRadius:6,sniffRadius:3.6,inhalePeriod:4.7,lifetime:12,sample:.12}});
    this.maze=grid;
    this.blow=this.cutoff=this.grab=null;
    this.reach=this.cooldown=0;
    this.dustTarget=null;
    this.airborne=[];
    this.stridePhase=0;
    this.crouched=false;
    this.closeSniff=1.25;
    this.lastStep=null;
    this.drawTime=.82;
    this.releaseTime=1.02;
  }
  sense(p,deep){
    if(!this.crouched)return super.sense(p,deep);
    // Body scent is local. It never advances the cursor for older footprints.
    const d=distance(this.pos,p);
    if(d<=this.closeSniff&&this.grid.clear(this.pos,p)){
      return {x:p.x,y:p.y,id:this.consumed,dx:0,dy:0,power:.82,
        value:.98-.32*d/this.closeSniff,local:true};
    }
    if(deep){
      // A deep breath can still pick up dust left before crouching.
      return super.sense(p,true,false);
    }
    return super.sense(p,false);
  }
  sampleActor(p){
    const serial=this.serial;
    super.sampleActor(p,!this.crouched);
    if(this.crouched)this.lastStep=null;
    if(this.serial!==serial){
      const step=this.trail.at(-1),prev=this.lastStep;
      step.foot=Math.floor(this.stridePhase/Math.PI)%2?-1:1;
      // Preserve the emission direction for a committed grab, even after inhaling.
      if(prev&&step.time-prev.time<.17&&this.maze.clear(prev,step)){
        step.backX=prev.x-step.x;
        step.backY=prev.y-step.y;
      }
      this.lastStep=step;
    }
    this.airborne=this.airborne.filter(s=>this.time<s.lift+this.releaseTime+this.drawTime);
  }
  collectDust(signal){
    // A torch going out or a deep sniff of a stationary player is not a footprint.
    if(signal.local||!Number.isInteger(signal.id))return;
    const end=this.trail.findIndex(step=>step.id===signal.id);
    if(end<0)return;
    const samples=this.trail.splice(0,end+1);
    for(const step of samples){
      step.lift=this.time+Math.min(.52,(signal.id-step.id)*.054);
      step.glow=this.strength(step);
      this.airborne.push(step);
    }
  }
  get suction(){
    let amount=0;
    for(const s of this.airborne){
      const age=this.time-s.lift;
      const remaining=this.drawTime+this.releaseTime-age;
      amount=Math.max(amount,Math.min(1,age*5,remaining*4)*Math.sqrt(s.glow));
    }
    return amount;
  }
  follow(signal){
    super.follow(signal);
    if(this.memory!==signal)return;
    this.cutoff=null;
    this.dustTarget=null;
    if(!signal.local&&this.trail.some(s=>s.id===signal.id)){
      this.blow=null;
      this.collectDust(signal);
      this.dustTarget={x:signal.x,y:signal.y};
      this.confidence=1;
      this.setState("chase");
    }
  }
  anticipate(signal){
    if(!signal||(!signal.dx&&!signal.dy)||this.time-this.lastSeen>1.6)return;
    // Infer speed from trail strength. Only predict along an unobstructed corridor.
    const v=this.cfg.fullSpeed*signal.power**(1/1.65);
    for(let lead=2.15;lead>=.5;lead-=.15){
      const q={x:signal.x+signal.dx*lead,y:signal.y+signal.dy*lead};
      if(!this.maze.clear(signal,q)||!this.grid.clear(this.pos,q))continue;
      if(distance(this.pos,q)/this.cfg.chaseSpeed>lead/v+.13)continue;
      this.cutoff={...q,dx:signal.dx,dy:signal.dy,until:this.time+Math.min(2,lead/v+.22)};
      this.path=[this.cutoff];
      break;
    }
  }
  contact(p){
    const inReach=q=>this.maze.clear(this.pos,q)&&distance(this.pos,q)<.72;
    if(this.grab){
      this.reach=Math.min(1,(this.time-this.grab.time)/.31);
      if(this.reach>=1){
        if(inReach(p)&&distance(p,this.grab)<this.cfg.catchRadius)return true;
        this.grab=null;
        this.cooldown=this.time+.45;
      }
    }else{
      this.reach=Math.max(0,this.reach-this.cfg.step*3.5);
      if(!this.blow&&this.time>=this.cooldown&&inReach(p)){
        // Commit once. A change of direction during the downswing can evade it.
        const last=this.lastStep;
        let target=p;
        if(last&&this.time-last.time<.17&&distance(last,p)<.32){
          const lead=.31*this.cfg.fullSpeed*last.power**(1/1.65);
          const q={x:p.x+last.dx*lead,y:p.y+last.dy*lead};
          if(!inReach(q)&&this.maze.clear(p,q))return false;
          if(inReach(q)&&this.maze.clear(p,q))target=q;
        }
        this.dustTarget=null;
        this.strike=this.grab={x:target.x,y:target.y,time:this.time};
        this.cutoff=null;
        this.path=[];
      }
    }
    return false;
  }
  decide(p){
    if(this.grab)return;
    // Check airborne scent before other decisions, even during a retreat or a sniff.
    const deep=this.state==="inhale"&&this.inhale>=1;
    const dust=super.sense(p,deep,false);
    if(dust){
      if(this.state==="inhale")this.nextInhale=this.time+this.cfg.inhalePeriod;
      this.follow(dust);
      return;
    }
    if(this.dustTarget){
      if(this.path.length)return;
      const arrived=distance(this.pos,this.dustTarget)<.015;
      this.dustTarget=null;
      if(arrived){
        this.anticipate(this.memory);
        if(this.cutoff)return;
      }
    }
    if(this.cutoff&&this.time>=this.cutoff.until)this.cutoff=null;
    if(this.cutoff&&!this.path.length&&distance(this.pos,this.cutoff)<.07){
      const signal=this.sense(p,false);
      if(signal)this.follow(signal);
      return;
    }
    if(this.blow){
      if(this.time-this.since<2.6)return;
      const l=this.blow;
      this.blow=null;
      l.lit=false;
      this.grid.rows[Math.floor(l.y)][Math.floor(l.x)]=".";
      this.confidence=1;
      this.follow({x:l.x,y:l.y,id:this.consumed,local:true,power:1,value:1,dx:0,dy:0});
      return;
    }
    const l=this.maze.lamps.find(l=>l.torch&&l.lit&&distance(l,this.pos)<2.05&&
      this.grid.canBlow(this.pos,l)&&(this.grid.id(l)===this.grid.id(p)||distance(l,this.pos)<1.17));
    if(l){
      this.cutoff=null;
      this.blow=l;
      this.path=[];
      this.setState("blow");
      return;
    }
    super.decide(p);
    if(this.state!=="chase")this.cutoff=null;
  }
}
const api={Maze,Stalker,distance};
if(typeof module==="object")module.exports=api;
else root.Night=api;
})(globalThis);


