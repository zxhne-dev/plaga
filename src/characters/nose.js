"use strict";
// Approximate subsurface scattering per light, after Three.js applies its shadow
// and distance falloff. Keep the standard specular response of moist skin.
function creatureSkin(shader){
  characterRim(shader);
  shader.fragmentShader=shader.fragmentShader.replace("#include <lights_physical_pars_fragment>",`
    #include <lights_physical_pars_fragment>
    void skinDirect(IncidentLight light, vec3 pos, vec3 n, vec3 v, vec3 coat,
                    PhysicalMaterial surface, inout ReflectedLight result) {
      RE_Direct_Physical(light, pos, n, v, coat, surface, result);
      // Red light travels farthest across the terminator. Normalize the
      // wrapped cosine so broadening the lobe conserves diffuse energy.
      float nl = dot(n, light.direction);
      const vec3 radius = vec3(0.52, 0.26, 0.13);
      vec3 wrap = max(nl + radius, 0.0) / ((1.0 + radius) * (1.0 + radius));
      float thin = 1.0 - saturate(dot(n, v));
      float back = saturate(dot(-light.direction, v));
      vec3 through = vec3(0.38, 0.14, 0.08) * pow2(thin) * pow4(back);
      result.directDiffuse += BRDF_Lambert(surface.diffuseColor) * light.color
                            * (0.72 * (wrap - saturate(nl)) + through);
    }
    #undef RE_Direct
    #define RE_Direct skinDirect
  `);
}

function createNose(){
  const root=group(scene),face=group(root);
  studio.make("face",face);
  const black=mat(0x100409,0x070412);
  const flesh=new T.MeshStandardMaterial({color:0xc87862,roughness:.48});
  flesh.onBeforeCompile=creatureSkin;
  const limbs=[],nostrils=[V(),V()];
  for(const s of [-1,1]){
    ball(face,black,.71*s,-.895,.75,.32,.32,.32);
    for(const f of [1,-1]){
      const hand=studio.make("hand",root);
      hand.scale.x=s;
      const upper=studio.make("arm",root),lower=studio.make("arm",root);
      const joint=ball(root,flesh,0,0,0,.187,.219,.18);
      limbs.push({s,f,upper,lower,hand,joint,from:V(),to:V(),plant:V(),step:1});
    }
  }
  const up=V(0,1,0);
  const grabber=limbs.find(l=>l.s===1&&l.f===1);
  const fingers=grabber.hand.children.map(o=>{
    o.geometry=o.geometry.clone();
    const pos=o.geometry.attributes.position;
    pos.setUsage(T.DynamicDrawUsage);
    return {o,pos,rest:pos.array.slice(),normal:o.geometry.attributes.normal.array.slice()};
  });
  const palm=grabber.hand.getObjectByName("Palm").geometry.attributes;
  const clean=palm.color.array.slice(),stain=new Float32Array(palm.color.count);
  for(let i=0;i<stain.length;i++){
    const x=palm.position.getX(i),z=palm.position.getZ(i),y=palm.position.getY(i);
    const edge=z-.53-1.6*y+.11*Math.sin(32*x+4*Math.sin(z*13))+.08*Math.sin(z*71);
    stain[i]=T.MathUtils.smoothstep(edge,-.05,.24);
  }
  let lastCurl=0,lastBlood=0;
  function stainPalm(strength){
    if(strength===lastBlood)return;
    lastBlood=strength;
    for(let i=0;i<stain.length;i++){
      const f=stain[i]*strength;
      palm.color.setXYZ(i,clean[i*3]*(1-f)+.21*f,clean[i*3+1]*(1-f)+.002*f,clean[i*3+2]*(1-f)+.005*f);
    }
    palm.color.needsUpdate=true;
  }
  function curl(amount){
    if(lastCurl===amount)return;
    lastCurl=amount;
    for(const {o,pos,rest,normal} of fingers){
      if(amount===0){
        pos.array.set(rest);o.geometry.attributes.normal.array.set(normal);
        o.geometry.attributes.normal.needsUpdate=true;
      }else for(let i=0;i<pos.count;i++){
        const x=rest[i*3],y=rest[i*3+1],z=rest[i*3+2];
        // Bend the four fingers along a circular arc, oppose the thumb.
        const thumb=T.MathUtils.smoothstep(-x,.49,.69)*(1-T.MathUtils.smoothstep(z,.5,.84));
        const length=Math.max(0,z-.32),k=amount*3.1,angle=k*length;
        const radius=1/k+y;
        let X=x*(1-.38*amount*T.MathUtils.smoothstep(z,.12,.8));
        let Y=y-radius*(1-Math.cos(angle)),Z=z-length+radius*Math.sin(angle);
        const turn=amount*thumb*1.65;
        X+=(-x-.37)*(1-Math.cos(turn));
        Y-=(-x-.37)*Math.sin(turn);Z-=thumb*amount*.22;
        pos.setXYZ(i,X,Y,Z);
      }
      pos.needsUpdate=true;
      if(amount)o.geometry.computeVertexNormals();
    }
  }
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
  return (h,t,grip)=>{
    curl(grip?.curl||0);
    stainPalm(grip?.blood||0);
    face.getObjectByName('Meszek').visible=Night.distance(h.pos,p)<3;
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
    const center=V(x,WALL_HEIGHT+2.45+.14*bob+.35*inhale-.51*dive,z);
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
      if(attack&&grip)wrist.lerp(grip.wrist,grip.weight);
      hand.position.copy(wrist);
      hand.rotation.set(.24*Math.sin(l.step*Math.PI)+.71*attack,yaw+s*(f===1?.44:1.04)*(1-attack),s*.13*attack,"YXZ");
      if(attack&&grip)hand.quaternion.slerp(grip.rotation,grip.weight);
      const shoulder=center.clone().addScaledVector(right,s*.91).addScaledVector(forward,f*.31);
      shoulder.y+=f*.38-.48;
      const axis=wrist.clone().sub(shoulder),length=axis.length();
      axis.normalize();
      const bend=right.clone().multiplyScalar(s*.75).addScaledVector(forward,.48*f);
      bend.y=f===1?1.34:.69;
      bend.addScaledVector(axis,-bend.dot(axis)).normalize();
      const elbow=shoulder.clone().lerp(wrist,.49).addScaledVector(bend,Math.sqrt(Math.max(.45,3.54**2-length**2*.25)));
      elbow.y=Math.max(WALL_HEIGHT+.64,elbow.y);
      if(attack)elbow.lerp(center.clone().addScaledVector(right,.62).setY(WALL_HEIGHT+.65),attack);
      joint.position.copy(elbow);
      stretch(upper,shoulder,elbow);stretch(lower,elbow,wrist);
    }
    return nostrils;
  };
}
