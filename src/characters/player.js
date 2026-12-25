"use strict";
class Motion {
  constructor(){
    this.x=this.z=this.speed=this.yaw=this.phase=this.drive=this.turn=this.gait=this.low=0;
    this.run=this.lowering=0;this.crouched=false;
  }
  step(p,x,z,target,dt,free){
    const len=Math.hypot(x,z),old=this.speed;
    const dx=(len?target*x/len:0)-this.x,dz=(len?target*z/len:0)-this.z;
    const braking=dx*this.x+dz*this.z<0;
    const k=Math.min(1,dt*(braking?3.9:2.65)/(Math.hypot(dx,dz)||1));
    this.x+=dx*k;this.z+=dz*k;
    if(free({x:p.x+this.x*dt,y:p.y}))p.x+=this.x*dt;else this.x=0;
    if(free({x:p.x,y:p.y+this.z*dt}))p.y+=this.z*dt;else this.z=0;
    this.speed=Math.hypot(this.x,this.z);
    const mix=(a,b,h)=>a+(b-a)*(1-Math.exp(-h*dt));
    const a=this.speed>.04?Math.atan2(-this.x,-this.z):len?Math.atan2(-x,-z):this.yaw;
    const delta=Math.atan2(Math.sin(a-this.yaw),Math.cos(a-this.yaw));
    const rotation=Math.max(-9*dt,Math.min(9*dt,delta*(1-Math.exp(-19*dt))));
    this.yaw+=rotation;
    this.turn=mix(this.turn,rotation/dt/9,11);
    this.drive=mix(this.drive,Math.max(-1,Math.min(1,(this.speed-old)/dt/3)),12);
    this.gait=mix(this.gait,Math.min(1,this.speed/.24),18);
    this.run=mix(this.run,Math.max(0,Math.min(1,(this.speed-.52)/.94)),10);
    // Critically damped lowering and recovery, preserving momentum on a quick release.
    this.crouched=target===.27;
    const goal=this.crouched?1:0,omega=this.crouched?14:12;
    const error=this.low-goal,v=this.lowering+omega*error,decay=Math.exp(-omega*dt);
    this.low=goal+(error+v*dt)*decay;
    this.lowering=(this.lowering-omega*v*dt)*decay;
    // One half-cycle per footfall, measured in metres travelled.
    const metres=this.speed*4;
    this.phase+=dt*Math.PI*metres/((.54+.161*metres)*(1-.26*this.low));
  }
}
if(typeof module==="object")module.exports={Motion};

function createPlayer(root,bytes){
  const rig=group(root);
  rig.rotation.y=Math.PI;
  let animate=()=>{};
  function attach(data){
    const model=readCrab(data,T);
    // Measure the unposed GLB once. Scaling its parent keeps the joint solver
    // in the original model units and leaves the soles on the floor.
    const bounds=new T.Box3().setFromObject(model.rig,true);
    rig.scale.setScalar(1.67/(bounds.max.y-bounds.min.y));
    rig.position.y=-bounds.min.y*rig.scale.y;
    animate=crabMotion(model.parts);
    if(typeof studio!=="undefined")studio.outfit(model.parts);
    rig.add(model.rig);
  }
  if(bytes)attach(bytes);
  else loadCrab().then(attach).catch(error=>{
    console.error(error);
    $("info").textContent="Nie udało się wczytać modelu Krab.glb.";
  });
  return (m,t)=>animate(m,t);
}
function crabMotion(parts){
  const {Pelvis:hips,Chest:chest,Head:head}=parts;
  const {sin,cos,PI}=Math,scale=1.84/1400;
  const legs=["R","L"].map((id,i)=>({
    s:i?1:-1,thigh:parts["Thigh"+id],knee:parts["Shin"+id],foot:parts["Foot"+id],
    arm:parts["Arm"+id],elbow:parts["Elbow"+id],claw:parts["Claw"+id],jaw:parts["Jaw"+id],
    spurs:[0,1].map(j=>Array.from({length:5},(_,k)=>parts["Spur"+id+j+k]))
  }));
  const target=new T.Vector3(),inv=new T.Quaternion();
  // Counter-rotate the hem into pelvis space. Fade through the folds at the waist.
  const waist=[],undo=new T.Quaternion(),tmp=new T.Vector3();
  for(const mesh of chest.children){
    if(!mesh.isMesh)continue;
    const {position,normal}=mesh.geometry.attributes;
    const ids=[],weights=[];
    for(let i=0;i<position.count;i++){
      const w=1-T.MathUtils.smoothstep(position.getY(i)/scale,15,164);
      if(w>0){ids.push(i);weights.push(w)}
    }
    if(!ids.length)continue;
    for(const attr of [position,normal]){
      attr.setUsage(T.DynamicDrawUsage);
      waist.push({attr,ids,weights,rest:attr.array.slice()});
    }
  }
  return function animate(m,t){
    const {phase:q,gait:g,run:r,low:c,drive,turn}=m;
    const breath=sin(t*2.3+q*.16),sway=sin(q)*g;
    const brake=Math.max(0,-drive),sink=(m.lowering||0)*.06;
    const shift=(13+20*c)*sin(q-.28)*g,back=86*c+15*sink;
    const bob=g*((-17-12*r)*cos(2*q)-38+9*r);
    hips.position.set(-shift,716-219*c-32*brake*(1-c)+bob*(1-c)-c*g*(9+8*cos(2*q-.35)),-back).multiplyScalar(scale);
    hips.rotation.y=(.115+.063*c)*g*cos(q);
    chest.rotation.set(.018+.19*r+.51*c+.13*drive*(1-.74*c)+.22*sink-.012*breath,
      -(.28+.09*c)*g*cos(q)+.19*turn,-.042*sway+.17*turn+.014-.043*c*sway);
    chest.scale.set(1+.003*breath,1+.005*breath,1+.012*breath);
    undo.copy(chest.quaternion).invert();
    for(const {attr,ids,weights,rest} of waist){
      for(let j=0;j<ids.length;j++){
        const i=ids[j],k=3*i,w=weights[j];
        tmp.fromArray(rest,k).applyQuaternion(undo);
        attr.setXYZ(i,rest[k]+w*(tmp.x-rest[k]),rest[k+1]+w*(tmp.y-rest[k+1]),rest[k+2]+w*(tmp.z-rest[k+2]));
      }
      attr.needsUpdate=true;
    }
    head.rotation.set(-chest.rotation.x*(.73+.16*c)+.013*sin(2*q)*g,.34*turn+.13*g*cos(q)+.035*sin(t*.93),-chest.rotation.z*.72);
    inv.copy(hips.quaternion).invert();
    for(const {s,thigh,knee,foot,arm,elbow,claw,jaw,spurs} of legs){
      const big=s<0,a=q+(big?0:PI),cycle=(a/(2*PI))%1;
      const stance=.59-.23*r+.085*c,air=Math.max(0,(cycle-stance)/(1-stance));
      const lift=sin(PI*air),progress=cycle<stance?1-2*cycle/stance:-cos(air*PI);
      const reach=Math.min(220,(.54+.161*m.speed*4)*(1-.26*c)*stance/scale)*g;
      const ahead=reach*progress-65*r*lift*g-26*s*c*(1-g);
      const pitch=g*(cycle<stance?.14*Math.max(0,1-cycle*9):-.46*lift+.14*air**6)*(1-.72*c);
      const height=130+g*lift*(75+128*r-34*c)+Math.max(0,-pitch)*135;
      // Solve the two rigid leg segments in hip space. Keep the sole level in stance.
      target.set(s*(82+45*c),height,ahead).multiplyScalar(scale).sub(hips.position).applyQuaternion(inv).sub(thigh.position);
      const A=-knee.position.y,B=-foot.position.y;
      const d=Math.min(A+B,Math.max(Math.abs(A-B),target.length()));
      const bend=Math.acos(Math.max(-1,Math.min(1,(d*d-A*A-B*B)/(2*A*B))));
      const forward=Math.atan2(target.z,Math.hypot(target.x,target.y));
      thigh.rotation.set(-forward-Math.atan2(B*sin(bend),A+B*cos(bend)),0,Math.atan2(target.x,-target.y),"ZXY");
      knee.rotation.x=bend;
      foot.quaternion.copy(hips.quaternion).multiply(thigh.quaternion).multiply(knee.quaternion).invert();
      foot.rotateY(s*(.13+.14*c));foot.rotateX(-pitch);
      const swing=cos(a-.19)*g;
      arm.rotation.set(swing*(big?.26:.48)*(1+.46*r)-.12-.29*r-.4*c,
        s*(.08-.13*c),s*(.035+.045*r+.14*c)-.05*turn);
      elbow.rotation.x=-.1-.53*r-.76*c+.09*swing+.03*breath;
      claw.rotation.set(.07+.085*sin(a)*g+.13*c,-.09*s,-s*.035);
      jaw.rotation.z=-s*(.035+.023*breath+.12*r+.042*g*sin(a));
      spurs.forEach((chain,j)=>{
        const wave=sin(a+j*PI+.5);
        chain[0].rotation.set(.11+(.4-.22*c)*g*wave+.73*c,s*.12*g*cos(a),s*(.04+.17*c+.06*g*wave));
        for(let k=1;k<chain.length;k++){
          chain[k].rotation.x=.033*sin(t*2+j+k)+.12*g*sin(a+j*PI-k*.48)+.09*c;
          chain[k].rotation.z=-s*.026*g*cos(a+j*PI-k*.38);
        }
      });
    }
  };
}
