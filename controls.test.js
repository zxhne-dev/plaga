const test=require("node:test");
const assert=require("node:assert/strict");
const {Orbit}=require("./src/render/camera.js");
const {Maze}=require("./src/logic/maze.js");
const {makeScore}=require("./src/sound.js");

test("Mouse filtering is frame rate independent and pitch is bounded",()=>{
  function sample(fps){
    const c=new Orbit();
    c.turn(350,-2000);
    for(let i=0;i<fps/2;i++)c.move(1/fps,0,0);
    assert.ok(c.pitch>=-1.16&&c.pitch< -1.15);
    return c.yaw;
  }
  assert.ok(Math.abs(sample(30)-sample(120))<1e-6);
});
test("Orbit shortens immediately at a lamp, then eases back to its zoom",()=>{
  const c=new Orbit(),m=new Maze(),p=m.start;
  const f={g:{position:{x:p.x*4,z:p.y*4+1.9}}};
  c.solve(1/60,p,m,[f],4);
  assert.ok(c.length<=1.411);
  const old=c.length;
  c.solve(1/60,p,m,[],4);
  assert.ok(c.length>old&&c.length<3);
  c.zoom(99999);assert.equal(c.distance,6.6);
  c.zoom(-99999);assert.equal(c.distance,2.35);
});
test("All original instruments are audible, finite and have headroom",()=>{
  const bank=makeScore();
  assert.equal(Object.keys(bank).length,23);
  for(const [name,data] of Object.entries(bank)){
    let peak=0;
    for(const v of data)peak=Math.max(peak,Math.abs(v));
    assert.ok(peak>.5&&peak<.9,name);
  }
});
