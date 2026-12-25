"use strict";
// Thin film on the paving. Each cell stores volume, not colour. A symmetric
// edge flux conserves volume and leaves a contact line on rough stone.
class Film {
  constructor(n){
    this.n=n;this.h=new Float32Array(n*n);this.delta=this.h.slice();
    this.blocked=new Uint8Array(n*n);
  }
  spread(){
    const {n,h,delta,blocked}=this;
    delta.fill(0);
    function transfer(a,b){
      if(blocked[a]||blocked[b])return;
      const d=h[a]-h[b],flux=.15*Math.sign(d)*Math.max(0,Math.abs(d)-.024);
      delta[a]-=flux;delta[b]+=flux;
    }
    for(let i=0;i<h.length;i++){
      if(i%n!==n-1)transfer(i,i+1);
      if(i+n<h.length)transfer(i,i+n);
    }
    for(let i=0;i<h.length;i++)h[i]+=delta[i];
  }
}
function createSpill(){
  const root=group(scene),n=160,span=6,film=new Film(n),pixels=new Uint8Array(n*n*4);
  const surface=new T.DataTexture(pixels,n,n);
  surface.magFilter=surface.minFilter=T.LinearFilter;
  const wet=new T.MeshStandardMaterial({color:0x850308,roughness:.17,metalness:.06,
    alphaMap:surface,alphaTest:.32,bumpMap:surface,bumpScale:.012});
  const pool=part(root,new T.PlaneGeometry(span,span),wet,0,.014,0);
  pool.rotation.x=-Math.PI/2;
  const liquid=new T.MeshStandardMaterial({color:0x92030a,roughness:.18,emissive:0x100001});
  const drops=new T.InstancedMesh(new T.SphereGeometry(1,7,5),liquid,1700);
  drops.frustumCulled=false;root.add(drops);
  const stains=new T.InstancedMesh(new T.CircleGeometry(1,10),
    new T.MeshStandardMaterial({color:0x720209,roughness:.24,side:T.DoubleSide}),1400);
  stains.frustumCulled=false;root.add(stains);
  const tmp=new T.Object3D(),up=V(0,1,0),front=V(0,0,1),particles=[];
  let time,seed,origin,bursts;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const open=(x,z)=>maze.open({x:(origin.x+x)/S,y:(origin.z+z)/S},false);
  function reset(){
    root.visible=false;particles.length=0;drops.count=stains.count=0;
    film.h.fill(0);seed=607;time=0;bursts=0;
  }
  function burst(y){
    // Coherent jets break into smaller drops along their length.
    for(let j=0;j<20;j++){
      const a=TAU*(j+random())/20,speed=.45+random()**2*5.2,vy=random()*4.6-2.7;
      const dx=Math.cos(a),dz=Math.sin(a);
      for(let k=0;k<19;k++){
        const f=.24+.76*k/18,r=.006+random()**2*.026;
        const v=V(dx*speed*f,vy*f,dz*speed*f);
        v.x+=.48*(random()-.5);v.y+=.61*(random()-.5);v.z+=.48*(random()-.5);
        particles.push({p:V(dx*.14,y+random()*.2,dz*.14),v,r});
      }
    }
  }
  function mark(p,normal,r,speed){
    if(stains.count>=stains.instanceMatrix.count)return;
    tmp.position.copy(p).addScaledVector(normal,.018+random()*.003);
    tmp.quaternion.setFromUnitVectors(front,normal);
    tmp.scale.set(r*1.35,r*(1.55+speed*.32),1);tmp.updateMatrix();
    stains.setMatrixAt(stains.count++,tmp.matrix);
  }
  function step(dt,y){
    time+=dt;
    if(bursts<3&&time>=bursts*.093){burst(y);bursts++}
    for(let i=particles.length-1;i>=0;i--){
      const d=particles[i],{p,v,r}=d;
      v.y-=9.81*dt;v.multiplyScalar(1/(1+dt*.00052*v.length()/r));
      const x=p.x+v.x*dt,z=p.z+v.z*dt;
      p.y+=v.y*dt;
      if(p.y<3&&!open(x,z)){
        const side=!open(x,p.z),axis=side?"x":"z",sign=Math.sign(v[axis]);
        p[axis]=(sign>0?Math.ceil:Math.floor)((origin[axis]+p[axis])/S)*S-origin[axis];
        mark(p,side?V(-sign,0,0):V(0,0,-sign),r,Math.abs(v.y));
        v[axis]*=-.09;v.multiplyScalar(.45);p[axis]-=sign*.025;
      }else{p.x=x;p.z=z}
      if(p.y<=r){
        p.y=0;
        const u=Math.floor((p.x/span+.5)*n),w=Math.floor((.5-p.z/span)*n);
        if(u>=0&&u<n&&w>=0&&w<n&&!film.blocked[u+w*n])film.h[u+w*n]+=Math.pow(r/.018,3);
        mark(p,up,r*.58,Math.hypot(v.x,v.z));
        if(v.y< -3&&r>.028&&random()<.58){
          v.y*=-.23;v.x*=.46;v.z*=.46;d.r*=.48;p.y=d.r;
        }else particles.splice(i,1);
      }
    }
    film.spread();
  }
  function update(elapsed,base,y){
    if(elapsed<=0)return;
    if(!root.visible){
      root.visible=true;root.position.copy(base);origin=root.position;
      for(let i=0;i<n*n;i++)film.blocked[i]=+!open(((i%n+.5)/n-.5)*span,(.5-(Math.floor(i/n)+.5)/n)*span);
    }
    while(time+1/120<=elapsed)step(1/120,y);
    drops.count=0;
    for(const {p,v,r} of particles){
      tmp.position.copy(p);tmp.quaternion.setFromUnitVectors(up,v.clone().normalize());
      const stretch=1+Math.min(3,v.length()*.38);
      tmp.scale.set(r/Math.sqrt(stretch),r*stretch,r/Math.sqrt(stretch));
      tmp.updateMatrix();drops.setMatrixAt(drops.count++,tmp.matrix);
    }
    drops.instanceMatrix.needsUpdate=stains.instanceMatrix.needsUpdate=true;
    for(let i=0;i<n*n;i++){
      pixels[4*i]=Math.min(255,film.h[i]*200);
      pixels[4*i+1]=Math.min(255,film.h[i]*930);
    }
    surface.needsUpdate=true;
  }
  reset();return {reset,update};
}

function createEnding(){
  const spill=createSpill(),base=V(),rotation=new T.Quaternion(),wrist=V();
  const light=new T.PointLight(0xffddd0,0,4);scene.add(light);
  let shot,startYaw,elapsed;
  const limbs=[];
  function reset(){
    spill.reset();hero.scale.setScalar(1);hero.rotation.set(0,0,0);
    shadow.visible=true;light.intensity=0;elapsed=0;limbs.length=0;
  }
  function begin(){
    base.set(p.x*S,0,p.y*S);startYaw=hero.rotation.y;
    shot=orbit.shot(p,ai.pos,maze,fixtures,S,camera.aspect);
    for(const side of ["L","R"])for(const joint of ["Arm","Thigh","Shin"]){
      const o=hero.getObjectByName(joint+side);
      if(o)limbs.push({o,joint,sign:side==="L"?1:-1,rest:o.rotation.clone()});
    }
    ai.reach=1;ai.strike={...p};
    shadow.visible=false;hero.visible=true;
    light.position.copy(base).add(V(shot.x*1.55,2.4,shot.z*1.55));
  }
  function update(dt){
    elapsed+=dt;
    const ease=(a,b)=>T.MathUtils.smoothstep(elapsed,a,b);
    const weight=ease(0,.29),lift=ease(.24,.86),crush=ease(.91,1.14),
      release=ease(1.47,1.87),fall=ease(1.59,2.09);
    const {x,z,yaw,distance}=shot;
    const height=1.04+.57*lift-.13*crush;
    const center=height-(height-.105)*fall;
    const sy=1-.81*crush;
    for(const {o,joint,sign,rest} of limbs){
      const fight=lift*(1-crush),kick=sign*Math.sin(19*elapsed);
      o.rotation.copy(rest);
      if(joint==="Arm")o.rotation.z+=sign*((.64+.21*kick)*fight+.28*crush);
      else o.rotation.x+=(joint==="Thigh"?-.34+.47*kick:.56-.29*kick)*fight;
    }
    hero.scale.set(1-.39*crush,sy,1-.48*crush);
    hero.position.copy(base);hero.position.y=Math.max(0,center-1.04*sy);
    const turn=yaw+Math.PI-.46-startYaw;
    hero.rotation.set(-.22*lift+.23*fall,startYaw+Math.atan2(Math.sin(turn),Math.cos(turn))*ease(0,.78),
      .075*Math.sin(elapsed*29)*lift*(1-crush),"YXZ");
    const curl=(.66*ease(.08,.47)+.34*crush)*(1-release);
    const gripYaw=yaw+1.14;
    wrist.copy(base).add(V(-Math.sin(gripYaw)*.35,height+.21+.88*release,-Math.cos(gripYaw)*.35));
    rotation.setFromEuler(new T.Euler(.25+.62*release,gripYaw,.08,"YXZ"));
    light.intensity=2.7*weight*(1-.63*fall);
    const kick=Math.exp(-Math.max(0,elapsed-1.02)*11)*ease(.96,1.03);
    const dist=distance*(1-.105*lift+.14*fall);
    camera.position.copy(base).add(V(x*dist,1.58+.33*lift+.04*kick*Math.sin(elapsed*70),z*dist));
    camera.lookAt(base.x+.04*kick*Math.cos(63*elapsed),1.01+.36*lift-.69*fall,base.z);
    spill.update(elapsed-1.01,base,height-.15);
    return {weight,curl,rotation,wrist,blood:ease(1,1.22),done:elapsed>=2.65};
  }
  return {begin,update,reset};
}
if(typeof module==="object")module.exports={Film};
