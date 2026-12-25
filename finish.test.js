const test=require("node:test");
const assert=require("node:assert/strict");
const {Orbit}=require("./src/render/camera.js");
const {Maze}=require("./src/logic/maze.js");
const {Film}=require("./src/render/finish.js");
const fs=require("node:fs");

test("Studio export keeps skin, nails, tendons, costume and hardware in bounds",()=>{
  const data=Function(fs.readFileSync("assets/studio-data.js","utf8")+";return studioData")();
  for(const key of ["hand","face","arm","Head","Chest","ClawR","lamp","lock","ring"]){
    for(const [name,[p,n,i,c]] of Object.entries(data.assets[key])){
      const size=Buffer.from(p,"base64").length/6,indices=Buffer.from(i,"base64");
      assert.ok(size>0&&data.materials[name],key+" "+name);
      assert.equal(Buffer.from(n,"base64").length,3*size);
      if(["Nose","Limb","Palm","Przedsionek"].includes(name))
        assert.equal(Buffer.from(c,"base64").length,3*size);
      assert.equal(indices.length%6,0);
      for(let j=0;j<indices.length;j+=2)assert.ok(indices.readUInt16LE(j)<size);
    }
  }
  assert.ok(data.assets.hand.Keratyna&&data.assets.hand["Ścięgno"]&&data.assets.face.Przedsionek);
});
test("The finishing camera has a clear path from all open tile centres and corners",()=>{
  const maze=new Maze(),orbit=new Orbit();
  for(let x=1;x<18;x++)for(let y=1;y<18;y++)for(const u of [.14,.5,.86])for(const v of [.14,.5,.86]){
    const p={x:x+u,y:y+v};
    if(!maze.open(p,false))continue;
    const shot=orbit.shot(p,{x:p.x+.5,y:p.y},maze,[],4,1.5);
    assert.ok(shot.distance>1.3);
    const end={x:p.x+shot.x*shot.distance/4,y:p.y+shot.z*shot.distance/4};
    assert.ok(maze.clear(p,end,false));
  }
});
test("A film spreads without crossing a barrier, losing volume or creating negative depths",()=>{
  const f=new Film(20);
  for(let j=0;j<20;j++)f.blocked[j*20+10]=1;
  f.h[209]=42;
  for(let i=0;i<200;i++)f.spread();
  assert.ok(Math.abs(f.h.reduce((a,b)=>a+b,0)-42)<.0001);
  assert.ok(f.h[208]>0&&f.h[209]<42);
  assert.ok(f.h.every((h,i)=>h>=0&&(i%20<10||h===0)));
});
