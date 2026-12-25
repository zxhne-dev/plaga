const test=require("node:test");
const assert=require("node:assert/strict");
const {Maze,Stalker}=require("./src/logic/maze.js");
function simulate(h,p,seconds){
  for(let i=0;i<60*seconds;i++)h.update(1/60,p);
}
test("Dostęp do wyjścia i wszystkich punktów patrolu",()=>{
  const m=new Maze(),h=new Stalker(m);
  assert.ok(m.routes(m.start,false).path(m.exit));
  for(const p of h.patrol)assert.ok(m.routes(h.pos).path(p));
});
test("Torch protection expires and resets",()=>{
  const m=new Maze(),h=new Stalker(m);
  const p=m.lamps.find(l=>l.torch);
  h.pos={x:p.x-1,y:p.y};
  simulate(h,p,2);
  assert.equal(h.state,"blow");
  assert.ok(m.safe(p));
  simulate(h,p,1);
  assert.equal(h.state,"chase");
  assert.ok(!m.safe(p));
  simulate(h,p,1);
  assert.equal(h.state,"caught");
  m.reset();
  assert.ok(m.safe(p));
});
test("Lanterns remain safe",()=>{
  const m=new Maze();
  for(const p of m.lamps.filter(l=>!l.torch)){
    const h=new Stalker(m);
    h.pos={x:p.x-1,y:p.y};
    simulate(h,p,40);
    assert.ok(m.safe(p));
    assert.notEqual(h.state,"caught");
  }
});
test("Kamera nie przekracza ścian nawet po obrocie przy narożniku",()=>{
  const m=new Maze();
  for(const i of m.routes(m.start,false).queue){
    const c=m.center(i);
    for(const delta of [-.365,.365]){
      const p={x:c.x+delta,y:c.y+delta};
      for(let j=0;j<48;j++){
        const dx=Math.cos(j*Math.PI/24),dy=Math.sin(j*Math.PI/24);
        const d=m.camera(p,dx,dy,1.09);
        const q={x:p.x+d*dx,y:p.y+d*dy};
        assert.ok(m.fits(q,.095)&&m.clear(p,q,false));
      }
    }
  }
});

test("The roof patrol crosses masonry but a grabbing arm cannot",()=>{
  const m=new Maze(),h=new Stalker(m);
  const a={x:5.5,y:2.5},b={x:8.5,y:2.5};
  assert.ok(!m.clear(a,b));
  assert.deepEqual(h.grid.routes(a).path(b),[b]);
  h.pos={x:6.25,y:2.5};
  assert.equal(h.contact({x:5.89,y:2.5}),false);
  assert.equal(h.grab,null);
});
test("A sprint is pursued at the sensed coordinates before a committed downswing",()=>{
  const m=new Maze(),h=new Stalker(m);
  h.pos={x:6.5,y:2.5};
  for(let i=0;i<90;i++){
    const p={x:5.5+i*1.55/60,y:1.5};
    h.update(1/60,p);
    if(i===18){
      assert.equal(h.cutoff,null);
      assert.deepEqual(h.path.at(-1),{x:h.memory.x,y:h.memory.y});
      assert.ok(h.pos.x<6.5);
    }
  }
  assert.equal(h.state,"caught");
  assert.equal(h.reach,1);
});
test("Reversing during a strike can evade the hand",()=>{
  const m=new Maze(),h=new Stalker(m);
  h.pos={x:6.5,y:2.5};
  let x=5.5;
  for(let i=0;i<75;i++){
    x+=(h.strike?-1:1)*1.55/60;
    h.update(1/60,{x,y:1.5});
    if(h.strike&&!h.grab)break;
  }
  assert.ok(h.strike);
  assert.ok(!h.grab&&h.time<h.cooldown);
  assert.notEqual(h.state,"caught");
});

test("Dust follows speed, stays out of protected tiles and stops at rest",()=>{
  function emit(x,y,speed){
    const h=new Stalker(new Maze());
    h.nextDecision=100;
    for(let i=0;i<16;i++)h.update(1/60,{x:x+speed*i/60,y});
    return h.trail;
  }
  assert.equal(emit(5.5,1.5,0).length,0);
  assert.equal(emit(9.2,3.5,1.55).length,0);
  const power=v=>emit(5.5,1.5,v)[0].power;
  assert.ok(power(.27)<power(.78)&&power(.78)<power(1.55));
});
test("A sensed track lifts once, leaving newer dust available",()=>{
  const h=new Stalker(new Maze());
  h.nextDecision=100;h.pos={x:5.5,y:2.5};
  const p={x:5.5,y:1.5};
  for(let i=0;i<50;i++){p.x+=.02;h.update(1/60,p)}
  const signal=h.sense(p,false);
  assert.ok(signal&&signal.id<h.serial);
  h.follow(signal);
  assert.ok(h.airborne.length>0&&h.trail.length>0);
  assert.ok(h.airborne.every(s=>s.id<=signal.id));
  assert.ok(h.trail.every(s=>s.id>signal.id));
  const count=h.airborne.length;
  h.collectDust(signal);
  assert.equal(h.airborne.length,count);
  h.path=[];
  simulate(h,p,.5);
  assert.ok(h.suction>0);
  simulate(h,p,2);
  assert.equal(h.airborne.length,0);
  assert.equal(h.suction,0);
  assert.ok(h.trail.length>0);
});

test("Crouching emits no dust and never accumulates a burst on release",()=>{
  const h=new Stalker(new Maze());
  h.nextDecision=100;
  const p={x:5.5,y:1.5};
  h.crouched=true;
  for(let i=0;i<120;i++){p.x+=.27/60;h.update(1/60,p)}
  assert.equal(h.serial,0);
  assert.equal(h.trail.length,0);
  h.crouched=false;
  p.x+=.27/60;
  h.update(1/60,p);
  assert.equal(h.trail.length,1);
  assert.ok(h.trail[0].power<.08);
});
test("A crouching player has a five-metre body scent, even when still",()=>{
  const m=new Maze(),h=new Stalker(m);
  const p={x:5.5,y:1.5};
  h.crouched=true;
  h.pos={x:6.8,y:1.5};
  assert.equal(h.sense(p,true),null);
  h.pos={x:6.7,y:1.5};
  h.update(1/60,p);
  assert.ok(h.memory.local);
  assert.equal(h.airborne.length,0);
  assert.equal(h.trail.length,0);
  h.pos={x:9.5,y:2.5};
  assert.equal(h.sense({x:9.5,y:3.5},true),null);
});
test("Existing dust is preserved when a player crouches",()=>{
  const h=new Stalker(new Maze());
  h.nextDecision=100;
  h.update(1/60,{x:5.5,y:1.5});
  h.update(1/60,{x:5.52,y:1.5});
  h.crouched=true;
  simulate(h,{x:5.52,y:1.5},.5);
  assert.equal(h.trail.length,1);
  assert.equal(h.lastStep,null);
});

test("Even a weak detectable step immediately interrupts sniffing and retains its exact location",()=>{
  const h=new Stalker(new Maze());
  h.pos={x:5.5,y:2.5};
  h.setState("inhale");
  h.trail.push({x:5.5,y:1.5,id:1,time:0,power:.18,dx:1,dy:0});
  const p={x:8.5,y:1.5};
  h.update(1/60,p);
  assert.equal(h.state,"chase");
  assert.equal(h.trail.length,0);
  assert.equal(h.airborne.length,1);
  assert.ok(Math.abs(h.pos.y-(2.5-h.cfg.chaseSpeed/60))<1e-8);
  assert.deepEqual(h.path.at(-1),{x:5.5,y:1.5});
  simulate(h,p,.25);
  assert.deepEqual(h.dustTarget,{x:5.5,y:1.5});
  simulate(h,p,.25);
  assert.ok(h.pos.y<=1.51);
});
