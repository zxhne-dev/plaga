const test=require("node:test");
const assert=require("node:assert/strict");
const {Motion}=require("./src/characters/player.js");

test("Sprint ramps up and braking carries the runner forward",()=>{
  const m=new Motion(),p={x:0,y:0};
  const tick=x=>m.step(p,x,0,1.55,1/60,()=>true);
  tick(1);
  assert.ok(m.speed>0&&m.speed<.1);
  for(let i=0;i<60;i++)tick(1);
  assert.equal(m.speed,1.55);
  const x=p.x;
  tick(0);
  assert.ok(m.speed>1&&m.speed<1.55);
  for(let i=0;i<60;i++)tick(0);
  assert.equal(m.speed,0);
  assert.ok((p.x-x)*4>1&&(p.x-x)*4<1.3);
});
test("Reversing direction takes time and collisions cancel normal velocity",()=>{
  const m=new Motion(),p={x:0,y:0};
  const step=(x,z)=>m.step(p,x,z,.78,1/60,q=>q.y<=.1);
  for(let i=0;i<60;i++)step(1,1);
  assert.ok(p.y<=.1&&p.x>.1);
  assert.equal(m.z,0);
  step(-1,0);
  assert.ok(m.x>0);
  for(let i=0;i<30;i++)step(-1,0);
  assert.ok(m.x<0);
});

function buildCrab(){
  const fs=require("node:fs"),T=require("./vendor/three.min.js");
  const source=name=>fs.readFileSync(name+".js","utf8");
  const world=source("src/render/world");
  const runtime={...T,TextureLoader:class {load(){return new T.Texture()}}};
  const build=Function("T","portraitURL","module",world.slice(world.indexOf("function group"),world.indexOf("function texture"))+
    source("src/characters/crab")+source("src/characters/player")+";return createPlayer")(runtime,"",undefined);
  const glb=fs.readFileSync("assets/crab/Krab.glb");
  const root=new T.Group(),animate=build(root,glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.length));
  root.updateMatrixWorld(true);
  return {T,source,glb,root,animate};
}

test("Standing crab is 1.67 m tall with both soles on the floor",()=>{
  const {T,root,animate}=buildCrab();
  const box=new T.Box3().setFromObject(root,true);
  assert.ok(Math.abs(box.max.y-box.min.y-1.67)<1e-6);
  const m=new Motion();
  for(const time of [0,.7,2]){
    animate(m,time);
    root.updateMatrixWorld(true);
    for(const id of ["R","L"]){
      const foot=new T.Box3().setFromObject(root.getObjectByName("Foot"+id),true);
      assert.ok(Math.abs(foot.min.y)<1e-6);
    }
  }
});

test("Crab GLB matches offline bundle and keeps its UVs and articulated feet during a sprint",()=>{
  const {T,source,glb,root,animate}=buildCrab(),offline={};
  Function("window",source("assets/crab/offline"))(offline);
  assert.ok(glb.equals(Buffer.from(offline.crabGLB,"base64")));
  const ankleHeight=root.getObjectByName("FootR").getWorldPosition(new T.Vector3()).y;
  const m=new Motion(),p={x:0,y:0};
  for(let i=0;i<60;i++)m.step(p,0,-1,1.55,1/60,()=>true);
  animate(m,1);
  root.updateMatrixWorld(true);
  let count=0;
  const knit=new Set(),hair=new Set();
  root.traverse(o=>{
    if(!o.isMesh)return;
    if(o.material.normalMap){
      assert.equal(o.material.normalMap.colorSpace,T.NoColorSpace);
      assert.equal(o.material.normalMap.wrapS,T.RepeatWrapping);
      knit.add(o.material.name);
    }
    if(o.material.name.startsWith("Kasztan")){
      assert.equal(o.material.map.colorSpace,T.SRGBColorSpace);
      assert.equal(o.material.side,T.DoubleSide);
      hair.add(o.material.name);
    }
    const {position,normal,uv}=o.geometry.attributes;
    assert.equal(position.count,normal.count);
    assert.equal(position.count,uv.count);
    for(const attr of [normal,position,uv])assert.ok(attr.array.every(Number.isFinite));
    assert.ok(o.matrixWorld.elements.every(Number.isFinite));
    count+=o.geometry.index.count/3;
  });
  assert.ok(count>50000);
  assert.equal(hair.size,4);
  assert.deepEqual(knit,new Set(["Midnight pique","Indigo rib","Onyx knit"]));
  const feet=[];
  root.traverse(o=>{if(/^Foot[LR]$/.test(o.name))feet.push(o)});
  assert.equal(feet.length,2);
  // Walk two cycles, including the descent out of a sprint, checking support.
  for(let i=0;i<180;i++){
    m.step(p,0,-1,.27,1/60,()=>true);
    animate(m,1+i/60);
    root.updateMatrixWorld(true);
    const heights=feet.map(o=>o.getWorldPosition(new T.Vector3()).y);
    assert.ok(heights.every(Number.isFinite));
    if(i>40)assert.ok(Math.abs(Math.min(...heights)-ankleHeight)<.003);
  }
  const point=new T.Vector3();
  for(const low of [0,.5,1])for(let i=0;i<48;i++){
    animate({...m,phase:i*Math.PI/24,gait:1,low,run:1-low},i/24);
    root.updateMatrixWorld(true);
    root.traverse(o=>{
      if(!o.isMesh||!/^Spur[LR][01]4$/.test(o.parent.name))return;
      const positions=o.geometry.attributes.position;
      for(let j=0;j<positions.count;j++){
        point.fromBufferAttribute(positions,j).applyMatrix4(o.matrixWorld);
        assert.ok(point.y>=0,o.parent.name+" below floor");
      }
    });
  }
});

test("Crouch blends in and out smoothly and shortens the stride",()=>{
  const m=new Motion(),p={x:0,y:0};
  const tick=s=>m.step(p,0,-1,s,1/60,()=>true);
  tick(.27);
  assert.ok(m.crouched&&m.low>0&&m.low<.05);
  for(let i=0;i<60;i++)tick(.27);
  assert.ok(m.low>.99);
  const q=m.phase;
  tick(.27);
  assert.ok(m.phase-q>Math.PI*.27*4/60/(.54+.161*.27*4));
  tick(.78);
  assert.ok(!m.crouched&&m.low>.95);
  for(let i=0;i<60;i++)tick(.78);
  assert.ok(m.low<.005);
});
