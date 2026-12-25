const test=require("node:test");
const assert=require("node:assert/strict");
const {Hunter,Grid,advance}=require("./src/logic/hunter.js");
const at=(x,y=2.5)=>({x,y});
function make(row="....................",config={}){
  return new Hunter({grid:new Grid([row,row,row,row,row]),spawn:at(2.5),config});
}
function simulate(h,n,p){
  for(let i=0;i<n;i++)h.update(1/60,typeof p==="function"?p(i):p);
}
test("Wdech wykrywa nieruchomą postać dopiero po zakończeniu",()=>{
  const h=make();
  simulate(h,380,at(8));
  assert.equal(h.state,"inhale");
  assert.equal(h.memory,null);
  simulate(h,30,at(8));
  assert.equal(h.memory.x,8);
});
test("Ściana blokuje wdech i trop",()=>{
  const h=make("....#............");
  simulate(h,480,i=>at(5.1+Math.abs(i%120-60)/15));
  assert.equal(h.memory,null);
  assert.ok(h.trail.length);
});
test("Światło chroni nawet w zasięgu kontaktu",()=>{
  const h=make("...++............");
  simulate(h,480,at(3.01));
  assert.equal(h.memory,null);
  assert.equal(h.state,"patrol");
});
test("Skradanie nie wzbudza pościgu, sprint tak",()=>{
  for(const speed of [.78,4]){
    const h=make();
    simulate(h,60,i=>at(4+i*speed/60));
    assert.equal(h.state,speed===4?"chase":"patrol");
  }
});
test("Po zerwaniu tropu AI szuka, zapomina i wraca do patrolu",()=>{
  const h=make(undefined,{inhalePeriod:100,chaseSpeed:1.6,trackSpeed:1.4});
  simulate(h,40,i=>at(4+i/15));
  const last=h.memory.x;
  simulate(h,1440,i=>at(4+39/15+Math.min(11,i*.015)));
  assert.ok(last<7);
  assert.ok(h.events.some(e=>e.state==="search"));
  assert.equal(h.state,"patrol");
  assert.equal(h.memory,null);
  assert.equal(h.trail.length,0);
});
test("Pościg kończy się odwrotem na granicy światła",()=>{
  const h=make(".......++++.........");
  simulate(h,120,i=>at(Math.min(8,4+i/15)));
  assert.ok(h.events.some(e=>e.state==="retreat"));
  assert.ok(h.pos.x<7);
});
test("Nawigacja omija ściany i strefy światła",()=>{
  const g=new Grid([".....","..#..","..+..","..#..","....."]);
  const p=at(1.5),goal=at(3.5),path=g.routes(p).path(goal);
  assert.ok(path.length>2);
  while(path.length){advance(p,path,.05);assert.ok(g.open(p))}
  assert.deepEqual(p,goal);
});
test("30, 60 i 144 FPS dają tę samą symulację",()=>{
  const results=[30,60,144].map(fps=>{
    const h=make();
    h.update(0,at(5));
    for(let i=1;i<=fps*2;i++)h.update(1/fps,at(5+4*i/fps));
    return [h.state,h.pos.x.toFixed(5),h.trail.length,h.confidence.toFixed(5)];
  });
  assert.deepEqual(results[0],results[1]);
  assert.deepEqual(results[1],results[2]);
});
test("Kontakt zatrzymuje symulację",()=>{
  const h=make();
  simulate(h,30,at(2.6));
  assert.equal(h.state,"caught");
  assert.equal(h.time,1/60);
});

test("Wdech nie przenika po skosie między ścianami",()=>{
  const g=new Grid([".#","#."]);
  assert.equal(g.clear(at(.5,.5),at(1.5,1.5)),false);
});
test("Po skręcie za osłonę pamięć nie podąża za ukrytym graczem",()=>{
  const g=new Grid(["..........","....#.....","..........",".........."]);
  const h=new Hunter({grid:g,spawn:at(2.5)});
  simulate(h,10,i=>at(5.2,2.65-i/15));
  assert.ok(h.memory);
  const x=h.memory.x;
  simulate(h,10,i=>at(5.2+i/15,1.99));
  assert.equal(h.memory.x,x);
});
