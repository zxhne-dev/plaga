"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const T=require("./vendor/three.min.js");
const V=(...xyz)=>new T.Vector3(...xyz);
const source=name=>fs.readFileSync(require.resolve("./"+name+".js"),"utf8");

test("Wall caps and hunter supports are 3 m high and every passage has an open sky",()=>{
  // Build the real scene without a GPU. Only stub the renderer and textures.
  const runtime={...T,WebGLRenderer:class {
    shadowMap={};capabilities={isWebGL2:true,getMaxAnisotropy:()=>1};extensions={has:()=>false};
  }};
  const context={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}};
  const document={getElementById:()=>({}),createElement:()=>({getContext:()=>context})};
  const build=Function("THREE","Night","document","stone",source("src/render/world")+";return {scene,sky,maze,S,wallTops}");
  const {scene,sky,maze,S,wallTops}=build(runtime,require("./src/logic/maze.js"),document,()=>new T.MeshStandardMaterial());
  scene.updateMatrixWorld(true);
  const bounds=[],matrix=new T.Matrix4();
  scene.traverse(o=>{
    if(!o.isMesh||o===sky)return;
    if(!o.isInstancedMesh)return bounds.push(new T.Box3().setFromObject(o));
    o.geometry.computeBoundingBox();
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,matrix);
      bounds.push(o.geometry.boundingBox.clone().applyMatrix4(matrix.premultiply(o.matrixWorld)));
    }
  });
  const expected=[];
  maze.rows.forEach((row,j)=>row.forEach((cell,i)=>{
    const x=(i+.5)*S,z=(j+.5)*S;
    if(cell==="#")expected.push({x,z,y:3});
    const ray=new T.Ray(V(x,1.67,z),V(0,1,0));
    const top=bounds.reduce((h,b)=>ray.intersectsBox(b)?Math.max(h,b.max.y):h,0);
    assert.ok(Math.abs(top-(cell==="#"?3:0))<1e-5,`Unexpected height ${top} at ${i},${j}`);
  }));
  assert.deepEqual(wallTops,expected);
});

test("Stone maps share UVs, with linear AO, roughness and unit tangent normals",()=>{
  const renderer={capabilities:{getMaxAnisotropy:()=>8}};
  const stone=Function("T","renderer",source("assets/studio-data")+source("src/render/stone")+";return stone")(T,renderer);
  for(const floor of [false,true]){
    const m=stone(floor);
    assert.ok(m.isMeshStandardMaterial);
    assert.equal(m.map.colorSpace,T.SRGBColorSpace);
    assert.equal(m.aoMap,m.roughnessMap);
    for(const tex of [m.normalMap,m.roughnessMap]){
      assert.equal(tex.colorSpace,T.NoColorSpace);
      assert.equal(tex.wrapS,T.RepeatWrapping);
      assert.equal(tex.wrapT,T.RepeatWrapping);
      assert.ok(tex.repeat.equals(m.map.repeat));
    }
    const a=m.normalMap.image.data,b=m.aoMap.image.data;
    let minAO=255,maxAO=0,minR=255,maxR=0;
    for(let i=0;i<a.length;i+=4*101){
      const len=Math.hypot(a[i]-127.5,a[i+1]-127.5,a[i+2]-127.5)/127.5;
      assert.ok(Math.abs(len-1)<.015&&a[i+2]>127);
      minAO=Math.min(minAO,b[i]);maxAO=Math.max(maxAO,b[i]);
      minR=Math.min(minR,b[i+1]);maxR=Math.max(maxR,b[i+1]);
    }
    assert.ok(maxAO-minAO>80&&maxR-minR>40);
  }
});

function water(context={}){
  const env={T,V,TAU:Math.PI*2,renderType:T.HalfFloatType,...context};
  return Function(...Object.keys(env),source("src/render/water")+";return {puddles,flowTexture,wake}")(...Object.values(env));
}
test("The ripples and refracted light are repeatable with no external assets",()=>{
  const {flowTexture}=water();
  const a=flowTexture().image.data;
  assert.deepEqual(a,flowTexture().image.data);
  for(let c=0;c<4;c++){
    let lo=255,hi=0;
    for(let i=c;i<a.length;i+=4){lo=Math.min(lo,a[i]);hi=Math.max(hi,a[i])}
    assert.ok(hi-lo>100);
  }
});

test("The planar reflection tracks pitch, yaw and the off-centre menu camera",()=>{
  const camera=new T.PerspectiveCamera(65,1.8,.12,125),sky=new T.Object3D();
  const ground=new T.Mesh(),brick=new T.MeshStandardMaterial(),scene=new T.Scene();
  let count=0;
  const renderer={setRenderTarget(){},render(s,mirror){
    count++;
    assert.equal(s,scene);
    assert.equal(ground.visible,false);
    assert.ok(mirror.position.equals(sky.position));
    for(const value of [V(4,0,9),V(6,1,7),V(6,5,8)]){
      const view=value.clone().multiply(V(1,-1,1)).project(camera);
      const reflected=value.clone().project(mirror);
      assert.ok(reflected.distanceTo(view.multiply(V(1,-1,1)))<1e-6);
    }
  }};
  const reflect=water({camera,ground,brick,sky,renderer,scene}).puddles(null);
  camera.position.set(6,2,12);
  for(const offset of [0,-198]){
    camera.setViewOffset(1600,900,offset,0,1600,900);
    camera.rotation.set(offset?-.38:.18,.32,0,"YXZ");
    camera.updateMatrixWorld();
    reflect(1,new T.Vector2(1600,900));
    assert.ok(ground.visible&&sky.position.equals(camera.position));
  }
  camera.rotation.x=1.;
  reflect(2,new T.Vector2(900,600));
  assert.equal(count,2);
});
test("A step raises one wave at the animated foot and a restart clears it",()=>{
  const {wake}=water();
  const hero=new T.Group(),foot=new T.Group();
  hero.position.set(7,0,9);foot.name="FootL";foot.position.x=.13;hero.add(foot);
  const motion={phase:0,gait:1,run:1,low:0};
  wake.update(0,motion,hero);
  motion.phase=Math.PI;
  wake.update(.3,motion,hero);
  wake.update(.34,motion,hero);
  const active=wake.rings.filter(v=>v.w>0);
  assert.equal(active.length,1);
  assert.deepEqual(active[0].toArray(),[7.13,9,.3,1]);
  wake.update(0,{...motion,phase:0},hero);
  assert.ok(wake.rings.every(v=>v.w===0));
});
