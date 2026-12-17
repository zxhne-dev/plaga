/* Browser global + CommonJS. World units are tiles, time is in seconds. */
(function (root) {
  "use strict";
  const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const clamp = x => Math.max(0,Math.min(1,x));
  const defaults = {
    step:1/60, decision:0.1, sample:0.15, lifetime:9, fullSpeed:4,
    sniffRadius:3.4, inhaleRadius:9, inhalePeriod:5, inhaleDuration:1.6,
    patrolSpeed:1.55, trackSpeed:2.8, chaseSpeed:4.7, retreatSpeed:3,
    searchTime:7, decay:0.18, catchRadius:0.57, enterChase:0.72, exitChase:0.38
  };

  class Grid {
    constructor(rows) {
      this.rows=rows;
      this.w=rows[0].length;
      this.h=rows.length;
      if(rows.some(r=>r.length!==this.w)) throw Error("Unequal row lengths");
    }
    id(p){return Math.floor(p.y)*this.w+Math.floor(p.x)}
    center(i){return {x:i%this.w+0.5,y:Math.floor(i/this.w)+0.5}}
    tile(p){return this.rows[Math.floor(p.y)]?.[Math.floor(p.x)] ?? "#"}
    safe(p){return this.tile(p)==="+"}
    open(p,hunter=true){return this.tile(p)!=="#" && !(hunter && this.safe(p))}
    // Conservative line test. Light also interrupts the scent signal.
    clear(a,b,hunter=true){
      if(!this.open(a,hunter)||!this.open(b,hunter))return false;
      let x=Math.floor(a.x),y=Math.floor(a.y);
      const endX=Math.floor(b.x),endY=Math.floor(b.y);
      const dx=b.x-a.x,dy=b.y-a.y,sx=Math.sign(dx),sy=Math.sign(dy);
      while(x!==endX||y!==endY){
        const tx=x===endX?Infinity:(x+(sx>0?1:0)-a.x)/dx;
        const ty=y===endY?Infinity:(y+(sy>0?1:0)-a.y)/dy;
        if(Math.abs(tx-ty)<1e-10){
          if(!this.open({x:x+sx,y},hunter)||!this.open({x,y:y+sy},hunter))return false;
        }
        if(tx<=ty)x+=sx;
        if(ty<=tx)y+=sy;
        if(!this.open({x,y},hunter))return false;
      }
      return true;
    }
    // One breadth-first pass gives shortest paths to every reachable tile.
    routes(p,hunter=true){
      const start=this.id(p), parent=new Int32Array(this.w*this.h).fill(-1);
      const queue=[start];
      parent[start]=start;
      for(let k=0;k<queue.length;k++){
        const i=queue[k], c=this.center(i);
        for(const j of [i+1,i-1,i+this.w,i-this.w]){
          if(parent[j]!==-1)continue;
          const q=this.center(j);
          if(dist(c,q)!==1 || !this.open(q,hunter))continue;
          parent[j]=i;
          queue.push(j);
        }
      }
      return {queue,path:target=>{
        if(!this.open(target,hunter))return null;
        const end=this.id(target);
        if(parent[end]<0)return null;
        const list=[];
        for(let i=end;i!==start;i=parent[i])list.push(this.center(i));
        list.reverse();
        if(list.length && !this.clear(p,list[0],hunter))list.unshift(this.center(start));
        if(!list.length || dist(list.at(-1),target)>0.01)list.push({...target});
        return list;
      }};
    }
  }

  class Hunter {
    constructor({grid,spawn,patrol=[],config={}}){
      this.grid=grid;
      this.cfg={...defaults,...config};
      const c=this.cfg;
      if(Object.values(c).some(v=>!Number.isFinite(v)||v<=0) || c.exitChase>=c.enterChase || c.enterChase>1)
        throw Error("Invalid hunter settings");
      if(!grid.open(spawn))throw Error("Invalid spawn");
      this.home={...spawn};
      this.pos={...spawn};
      this.patrol=patrol.filter(p=>grid.open(p));
      this.index=0;
      this.time=this.acc=this.nextDecision=this.nextSample=0;
      this.nextInhale=c.inhalePeriod;
      this.state="patrol";
      this.since=this.confidence=this.lastSeen=0;
      this.trail=[];
      this.path=[];
      this.visited=new Set();
      this.memory=null;
      this.previous=null;
      this.serial=0;
      this.consumed=0;
      this.searchUntil=0;
      this.events=[];
    }
    setState(s){
      if(this.state===s)return;
      this.state=s;
      this.since=this.time;
      this.events.unshift({time:this.time,state:s});
      this.events.length=Math.min(12,this.events.length);
    }
    strength(t){return t.power*clamp(1-(this.time-t.time)/this.cfg.lifetime)}
    get inhale(){return this.state==="inhale"?clamp((this.time-this.since)/this.cfg.inhaleDuration):0}
    // Only the sensory layer and physical contact test receive the actor position.
    sampleActor(p,emit=true){
      const c=this.cfg;
      if(!this.previous)this.previous={...p};
      const speed=dist(this.previous,p)/c.step;
      if(emit && this.time>=this.nextSample && speed>0.02 && !this.grid.safe(p)){
        this.nextSample=this.time+c.sample;
        this.trail.push({x:p.x,y:p.y,time:this.time,id:++this.serial,
          power:clamp((speed/c.fullSpeed)**1.65),
          dx:(p.x-this.previous.x)/(speed*c.step),dy:(p.y-this.previous.y)/(speed*c.step)});
      }
      this.previous={...p};
      while(this.trail.length && this.strength(this.trail[0])<=0)this.trail.shift();
    }
    sense(p,deep,includeBody=true){
      const c=this.cfg, radius=deep?c.inhaleRadius:c.sniffRadius;
      let best=null, score=0.075;
      const consider=(t,power)=>{
        const d=dist(this.pos,t);
        if(d>radius)return;
        const value=power*(1-0.8*d/radius);
        if(value<=score || !this.grid.clear(this.pos,t))return;
        score=value;
        best={x:t.x,y:t.y,id:t.id,dx:t.dx||0,dy:t.dy||0,power,value};
      };
      for(const t of this.trail){
        if(t.id<=this.consumed)continue;
        consider(t,this.strength(t));
      }
      if(deep && includeBody && !this.grid.safe(p))consider({...p,id:this.serial+0.5},0.84);
      return best;
    }
    follow(signal){
      const path=this.grid.routes(this.pos).path({x:signal.x,y:signal.y});
      if(!path)return;
      this.path=path;
      this.memory=signal;
      this.lastSeen=this.time;
      this.consumed=signal.id;
      this.confidence=clamp(Math.max(this.confidence,signal.value)+signal.power*0.19);
      this.searchUntil=0;
      this.visited.clear();
      const threshold=this.state==="chase"?this.cfg.exitChase:this.cfg.enterChase;
      this.setState(this.confidence>=threshold?"chase":"track");
    }
    search(){
      if(!this.searchUntil)this.searchUntil=this.time+this.cfg.searchTime;
      if(this.time>=this.searchUntil){
        this.forget();
        this.setState("patrol");
        return;
      }
      this.setState("search");
      if(this.path.length || !this.memory)return;
      const r=this.grid.routes(this.pos), m=this.memory;
      let goal, best=Infinity;
      for(const i of r.queue){
        const q=this.grid.center(i);
        if(this.visited.has(i)||dist(q,m)>5||dist(q,this.pos)<1.5)continue;
        const cost=dist(q,{x:m.x+m.dx*2,y:m.y+m.dy*2})+0.5*dist(q,this.pos);
        if(cost<best){best=cost;goal=q}
      }
      if(goal){
        this.visited.add(this.grid.id(goal));
        this.path=r.path(goal);
      }
    }
    forget(){
      this.memory=null;
      this.confidence=this.searchUntil=0;
      this.path=[];
      this.visited.clear();
    }
    decide(p){
      const c=this.cfg;
      if(this.state==="retreat"){
        if(this.path.length)return;
        this.nextInhale=this.time+c.inhalePeriod;
        this.setState("patrol");
      }
      const deep=this.state==="inhale";
      if(deep && this.inhale<1)return;
      if(deep)this.nextInhale=this.time+c.inhalePeriod;
      const signal=this.sense(p,deep);
      if(signal){this.follow(signal);return}
      if(this.state==="chase" && this.confidence<c.exitChase)this.setState("track");
      if(this.memory && this.path.length && ["track","chase"].includes(this.state))return;
      if(this.time>=this.nextInhale){
        this.setState("inhale");
        return;
      }
      if(this.memory){
        const nearLight=[[-1,0],[1,0],[0,-1],[0,1]].some(([x,y])=>
          this.grid.safe({x:this.pos.x+x,y:this.pos.y+y}));
        if(nearLight && this.state!=="search" && !deep){
          this.forget();
          this.path=this.grid.routes(this.pos).path(this.home)||[];
          this.setState("retreat");
          return;
        }
        this.search();
        return;
      }
      this.setState("patrol");
      if(!this.path.length && this.patrol.length){
        const r=this.grid.routes(this.pos);
        for(let i=0;i<this.patrol.length;i++){
          const q=this.patrol[this.index++%this.patrol.length];
          if(dist(q,this.pos)>0.1 && (this.path=r.path(q)||[]).length)break;
        }
      }
    }
    contact(p){
      return dist(this.pos,p)<=this.cfg.catchRadius && this.grid.clear(this.pos,p);
    }
    tick(p){
      if(this.state==="caught")return;
      const c=this.cfg;
      this.time+=c.step;
      this.sampleActor(p);
      this.confidence=clamp(this.confidence-c.decay*c.step);
      if(this.time>=this.nextDecision){
        this.nextDecision=this.time+c.decision;
        this.decide(p);
      }
      const speed={track:c.trackSpeed,chase:c.chaseSpeed,search:c.patrolSpeed,
        patrol:c.patrolSpeed,retreat:c.retreatSpeed}[this.state];
      if(speed)advance(this.pos,this.path,speed*c.step);
      if(this.contact(p)){
        this.setState("caught");
        this.path=[];
      }
    }
    // Interpolate frame samples so emission is independent of render FPS.
    update(dt,actor){
      if(!Number.isFinite(dt)||dt<0||!this.grid.open(actor,false))throw Error("Invalid frame");
      const prev=this.frame||actor;
      this.acc+=dt;
      while(this.acc+1e-10>=this.cfg.step){
        this.acc-=this.cfg.step;
        const f=dt?clamp(1-this.acc/dt):1;
        this.tick({x:prev.x+(actor.x-prev.x)*f,y:prev.y+(actor.y-prev.y)*f});
      }
      this.frame={x:actor.x,y:actor.y};
      return this.state;
    }
  }
  function advance(p,path,budget){
    while(path.length && budget>0){
      const q=path[0],d=dist(p,q);
      if(d<=budget){p.x=q.x;p.y=q.y;path.shift();budget-=d}
      else{p.x+=(q.x-p.x)*budget/d;p.y+=(q.y-p.y)*budget/d;break}
    }
  }
  const api={Grid,Hunter,advance,defaults};
  if(typeof module!=="undefined" && module.exports)module.exports=api;
  else root.TrailAI=api;
})(globalThis);
