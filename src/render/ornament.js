"use strict";
// Repeated architectural elements share buffers across the whole maze.
const detailBatches=[];
function updateDetails(pos){
  const x=Math.floor(pos.x/4),z=Math.floor(pos.z/4);
  const sector=Math.round(camera.rotation.y*8/Math.PI);
  if(x===updateDetails.x&&z===updateDetails.z&&sector===updateDetails.sector)return;
  updateDetails.sector=sector;
  const heading=sector*Math.PI/8,dx=-Math.sin(heading),dz=-Math.cos(heading);
  updateDetails.x=x;updateDetails.z=z;
  for(const {mesh,cells} of detailBatches){
    let n=0;
    for(const cell of cells){
      const u=cell.x-x,v=cell.z-z;
      if(u*u+v*v>64||u*dx+v*dz< -2.5)continue;
      for(const matrix of cell.list)mesh.setMatrixAt(n++,matrix);
    }
    mesh.count=n;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0,n*16);
    mesh.instanceMatrix.needsUpdate=true;
  }
}
function dressMaze(){
  const bronze=mat(0xb6783c,0x23152a),jade=mat(0x508079,0x0d2931);
  const goldLeaf=mat(0xd89336,0x693719);
  const moss=mat(0x537852,0x102a24),sage=mat(0x98b65b,0x293d27);
  const slate=mat(0x536076,0x151d36),night=mat(0x27253d,0x0a0a1e);
  const chips=mat(0x65686c),fallen=mat(0x9b682c,0x0d0702);
  const pebble=new T.IcosahedronGeometry(.57);
  // Keep the new scatter independent of the existing vines and dust seeds.
  let state=631;
  const scatter=()=>((state=state*16807%2147483647)/2147483647);
  const blade=new T.BufferGeometry();
  blade.setAttribute("position",new T.Float32BufferAttribute([
    0,0,0, -.5,-.32,0, 0,-.46,.21, .5,-.32,0, .14,-1,.13,
    -.28,-.67,.04,.32,-.7,.04],3));
  blade.setIndex([0,1,2,0,2,3,1,5,2,5,4,2,2,4,6,2,6,3]);blade.computeVertexNormals();
  blade.setAttribute("color",new T.Float32BufferAttribute([
    .27,.33,.23, .62,.71,.46, 1.,1.,.83, .67,.78,.62,
    1.,.91,.54, .69,.85,.58, .78,.93,.74],3));
  const foliage=[moss,sage,jade,fallen];
  for(const m of foliage){m.side=T.DoubleSide;m.vertexColors=true}
  const batches=new Map(),tmp=new T.Object3D();
  function add(m,x,y,z,w,h,d,ry=0,rz=0,rx=0){
    tmp.position.set(x,y,z);tmp.rotation.set(rx,ry,rz,"YXZ");tmp.scale.set(w,h,d);tmp.updateMatrix();
    if(!batches.has(m))batches.set(m,[]);
    batches.get(m).push(tmp.matrix.clone());
  }
  for(let z=0;z<19;z++)for(let x=0;x<19;x++){
    if(maze.rows[z][x]!=="#")continue;
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2,u=Math.round(Math.sin(a)),v=Math.round(Math.cos(a));
      if(!maze.open({x:x+u,y:z+v},false))continue;
      function face(m,t,y,b,w,h,d,angle=0){
        add(m,x*S+2+u*(2+b)+v*t,y,z*S+2+v*(2+b)-u*t,w,h,d,a,angle);
      }
      // Fit the carved frieze and pilasters below the cap.
      function relief(m,t,y,b,w,h,d,angle=0){
        const ratio=WALL_HEIGHT/5;
        face(m,t,y*ratio,b,w,h*ratio,d,angle);
      }
      for(const y of [.28,4.14,4.51,4.63])relief(slate,0,y,.045,4,.09,.16);
      relief(night,0,4.34,.04,4,.26,.1);
      for(let j=-5;j<=5;j++){
        relief(slate,j*.325,4.35,.124,.14,.23,.19);
        if(j%2===0)relief(bronze,j*.325,4.35,.232,.074,.074,.036,.785);
      }
      for(const s of [-1,1]){
        for(const y of [.66,3.55,3.69,3.96])relief(slate,s*1.86,y,.045,.53,.105,.51);
        relief(night,s*1.86,2.1,.212,.24,2.74,.036);
        for(const j of [-1,1])relief(slate,s*1.86+j*.1,2.1,.245,.034,2.72,.05);
        relief(slate,s*1.85,3.85,.29,.12,.12,.1,.785);
        for(let k=0;k<6;k++){
          const f=k/6;
          relief(slate,s*(1.59-.71*f),3.29+.79*Math.sqrt(f),.08,.27,.25,.24,s*(1-f)*.37);
        }
      }
      // Hanging stems and alternating folded leaves.
      for(let j=0;j<6;j++){
        const origin=rand()*3.68-1.84,length=3+Math.floor(rand()**2*15);
        for(let k=0;k<length;k++){
          const t=origin+.13*sinWave(k,j),y=WALL_HEIGHT-.1-k*.117;
          const depth=.09+.26*Math.min(1,Math.max(0,(y-WALL_HEIGHT+1)*3))+.035*Math.sin(k*.65);
          face(night,t,y,depth,.016,.166,.018,.34*Math.cos(k*.44+j));
          for(const s of [-1,1]){
            const w=(.1+.17*rand())*Math.min(1,(length-k)*.42);
            face(rand()<.18?sage:rand()<.49?moss:jade,t,y,depth+.025,w*.7,w,w,s*(.42+rand()*.95));
          }
        }
      }
      for(let k=0;k<28;k++){
        const t=rand()*3.8-1.9,h=.11+.35*rand();
        face(rand()<.27?sage:moss,t,.035,.28+rand()*.2,h*.33,h,h*.49,Math.PI+rand()*1.8-.9);
        if(k%3===0)face(chips,t,.018,.4+rand()*.46,.08+rand()*.19,.05+.08*scatter(),.13,rand()*.51);
      }
      // Fallen leaves drift away from the foot of the wall in small clusters.
      for(let j=0;j<3;j++){
        const center=scatter()*3.6-1.8,b=2.3+scatter()**2*1.6;
        for(let k=0;k<4;k++){
          const t=center+.7*(scatter()-.5),dist=b+.47*(scatter()-.5),w=.065+.135*scatter();
          add(fallen,x*S+2+u*dist+v*t,.008+.005*k,z*S+2+v*dist-u*t,w*.6,w,w*.46,
              scatter()*TAU,0,-Math.PI/2);
        }
      }
    }
  }
  function sinWave(k,j){return Math.sin(k*.44+j)}
  for(const {g,l} of fixtures){
    if(!l.torch)continue;
    const {x,z}=g.position;
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4,u=Math.sin(a),v=Math.cos(a);
      function radial(m,r,y,w,h,d,tilt=0){
        add(m,x+r*u,y,z+r*v,w,h,d,a,tilt);
      }
      radial(bronze,.28,.165,.072,.237,.09);
      radial(goldLeaf,.09,.87,.023,.94,.021);
      radial(bronze,.115,1.49,.044,.17,.045,.44);
      radial(bronze,.19,1.81,.046,.33,.041,.32);
    }
    for(const y of [.31,.49,1.19,1.42,1.63])cone(g,bronze,0,y,0,.139,.147,.045,8);

  }
  for(const [m,instances] of batches){
    const shape=foliage.includes(m)?blade:m===chips?pebble:cube;
    const mesh=new T.InstancedMesh(shape,m,instances.length);
    if(m===chips||m===fallen)mesh.layers.set(1);
    const map=new Map();
    for(const matrix of instances){
      const x=Math.floor(matrix.elements[12]/4),z=Math.floor(matrix.elements[14]/4);
      const key=x+z*100;
      if(!map.has(key))map.set(key,{x,z,list:[]});
      map.get(key).list.push(matrix);
    }
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;
    detailBatches.push({mesh,cells:[...map.values()]});
    mesh.receiveShadow=true;scene.add(mesh);
  }
}
dressMaze();
