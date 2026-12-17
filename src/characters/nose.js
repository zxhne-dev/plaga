"use strict";
function createNose(){
  const root=group(scene),face=group(root);
  function geometry({p,i}){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(p,3));
    g.setIndex(i);g.computeVertexNormals();
    return g;
  }
  const clay=geometry(noseData.nose),palm=geometry(noseData.palm),bone=geometry(noseData.limb);
  const skin=mat(0xdc7662,0x793339),flesh=mat(0xb5524f,0x622838),sinew=mat(0x693853,0x341a30);
  const black=mat(0x12091d,0x070412);
  const pos=clay.attributes.position,colors=[];
  for(let i=0;i<pos.count;i++){
    const x=Math.abs(pos.getX(i)),y=pos.getY(i),z=pos.getZ(i);
    const hollow=Math.exp(-(((x-.71)/.34)**2+((y+1.01)/.38)**2+((z-.83)/.52)**2));
    const blush=Math.max(0,Math.min(1,z-.53));
    const grain=.94+.055*Math.sin(x*21+Math.cos(y*26))*Math.sin(z*26);
    colors.push(grain*(1-.96*hollow),grain*(1-.55*blush)*(1-hollow),grain*(1-.39*blush)*(1-hollow));
  }
  clay.setAttribute("color",new T.Float32BufferAttribute(colors,3));skin.vertexColors=true;
  part(face,clay,skin,0,0,0);
  const limbs=[],nostrils=[V(),V()];
  for(const s of [-1,1]){
    ball(face,black,.71*s,-.895,.75,.32,.32,.32);
    for(const f of [1,-1]){
      const hand=part(root,palm,flesh,0,0,0);
      hand.scale.x=s;
      const upper=part(root,bone,sinew,0,0,0),lower=part(root,bone,sinew,0,0,0);
      const joint=ball(root,flesh,0,0,0,.187,.219,.18);
      limbs.push({s,f,upper,lower,hand,joint,from:V(),to:V(),plant:V(),step:1});
    }
  }
  const up=V(0,1,0);
  function stretch(mesh,a,b){
    const axis=b.clone().sub(a);
    mesh.position.copy(a);mesh.scale.y=axis.length();
    mesh.quaternion.setFromUnitVectors(up,axis.normalize());
  }
  // Aim for the closest support inside the parapet, never the corridor floor.
  function support(x,z){
    let best=Infinity,point;
    for(const wall of wallTops){
      const X=T.MathUtils.clamp(x,wall.x-1.42,wall.x+1.42);
      const Z=T.MathUtils.clamp(z,wall.z-1.42,wall.z+1.42);
      const d=(X-x)**2+(Z-z)**2;
      if(d<best){point=V(X,wall.y+.205,Z);best=d}
    }
    return point;
  }
  let owner,lastTime,yaw,phase,activePair;
  return (h,t)=>{
    const reset=owner!==h;
    if(reset){owner=h;lastTime=h.time;yaw=0;phase=0;activePair=1}
    const dt=h.time-lastTime;lastTime=h.time;
    const goal=h.grab||h.blow||h.path[0]||h.memory;
    if(goal&&Night.distance(goal,h.pos)>.02){
      const a=Math.atan2(goal.x-h.pos.x,goal.y-h.pos.y)-yaw;
      yaw+=Math.atan2(Math.sin(a),Math.cos(a))*(reset?1:1-Math.exp(-7*dt));
    }
    const forward=V(Math.sin(yaw),0,Math.cos(yaw)),right=V(forward.z,0,-forward.x);
    const x=h.pos.x*S,z=h.pos.y*S,inhale=Math.max(h.inhale,h.suction*.78);
    const bob=Math.sin(t*2.7),dive=h.reach;
    const center=V(x,7.58+.14*bob+.35*inhale-.51*dive,z);
    face.position.copy(center);
    face.rotation.set(.24+.09*bob+.33*inhale+.48*dive+(h.blow?.3:0),yaw,.075*Math.sin(t*1.72),"YXZ");
    face.scale.set(1+.12*inhale+.023*bob,1+.04*bob,1+.19*inhale);
    face.updateWorldMatrix(true,false);
    for(let i=0;i<2;i++)nostrils[i].set(i?.71:-.71,-.98,.86).applyMatrix4(face.matrixWorld);
    black.emissive.setRGB(.003,.002+h.suction*.16,.007+h.suction*.67);
    phase+=dt*(h.state==="chase"?4.65:3.05);
    if(phase>=1){phase%=1;activePair*=-1}
    for(const l of limbs){
      const {s,f,hand,upper,lower,joint}=l;
      const wish=center.clone().addScaledVector(right,s*2.8).addScaledVector(forward,2.38*f+(h.path.length?1.13:0));
      if(reset||((l.step>=1&&s*f===activePair)||l.plant.distanceTo(center)>6.6)){
        const q=support(wish.x,wish.z);
        if(reset){l.to.copy(q);l.plant.copy(q);l.from.copy(q);l.step=1}
        else if(l.step>=1&&q.distanceTo(l.to)>.63){
          l.from.copy(l.plant);l.to.copy(q);l.step=0;
        }
      }
      const moving=l.step<1;
      l.step=Math.min(1,l.step+dt*(h.state==="chase"?4.9:3.4));
      if(moving&&l.step===1&&!dive)h.landing={x:l.to.x/S,y:l.to.z/S,front:f===1};
      l.plant.lerpVectors(l.from,l.to,T.MathUtils.smoothstep(l.step,0,1));
      l.plant.y+=.87*Math.sin(l.step*Math.PI);
      const wrist=l.plant.clone();
      const attack=f===1&&s===1?dive:0;
      if(attack&&h.strike){
        wrist.lerp(V(h.strike.x*S,1.35,h.strike.y*S).addScaledVector(forward,-.28),attack*attack*(3-2*attack));
      }
      hand.position.copy(wrist);
      hand.rotation.set(.24*Math.sin(l.step*Math.PI)+.71*attack,yaw+s*(f===1?.44:1.04)*(1-attack),s*.13*attack,"YXZ");
      const shoulder=center.clone().addScaledVector(right,s*.91).addScaledVector(forward,f*.31);
      shoulder.y+=f*.38-.48;
      const axis=wrist.clone().sub(shoulder),length=axis.length();
      axis.normalize();
      const bend=right.clone().multiplyScalar(s*.75).addScaledVector(forward,.48*f);
      bend.y=f===1?1.34:.69;
      bend.addScaledVector(axis,-bend.dot(axis)).normalize();
      const elbow=shoulder.clone().lerp(wrist,.49).addScaledVector(bend,Math.sqrt(Math.max(.45,3.54**2-length**2*.25)));
      elbow.y=Math.max(5.77,elbow.y);
      if(attack)elbow.lerp(center.clone().addScaledVector(right,.62).setY(5.78),attack);
      joint.position.copy(elbow);
      stretch(upper,shoulder,elbow);stretch(lower,elbow,wrist);
    }
    return nostrils;
  };
}
