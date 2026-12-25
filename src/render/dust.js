"use strict";
// The same seeded grains sit at the footprints, lift off and enter the moving nose.
function createDust(particles){
  const sparks=particles(14000,.125,1);
  const haze=particles(14000,.43,.23);
  const stream=particles(7000,.235,.97);
  for(const geo of [sparks,haze,stream]){
    for(const attr of Object.values(geo.attributes))attr.setUsage(T.DynamicDrawUsage);
  }
  let seed=91437;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const grains=Array.from({length:4096},()=>[random(),random(),random(),random(),random()]);
  function point(g,i,x,y,z,k,core){
    g.attributes.position.setXYZ(i,x,y,z);
    g.attributes.color.setXYZ(i,core?.17*k:.018*k,core?.76*k:.34*k,1.92*k);
  }
  function finish(g,n){
    g.setDrawRange(0,n);
    for(const attr of Object.values(g.attributes)){
      attr.clearUpdateRanges();
      if(n){attr.addUpdateRange(0,n*3);attr.needsUpdate=true}
    }
  }
  return (h,nostrils,visibility=1)=>{
    let n=0,b=0;
    const threads=Math.min(740,2*Math.floor(3500/Math.max(1,h.airborne.length)));
    function scatter(s,flying){
      if(!flying&&(s.x*S-camera.position.x)**2+(s.y*S-camera.position.z)**2>32**2)return;
      const age=h.time-s.time;
      const elapsed=h.time-s.lift;
      const strength=flying?s.glow:h.strength(s);
      const power=Math.sqrt(strength);
      const count=Math.floor(16+78*s.power);
      const off=.098*s.foot,spread=.14+.095*s.power+.015*age;
      const startX=s.x*S-s.dy*off,startZ=s.y*S+s.dx*off;
      // A low arc is enough for a clear corridor. Lift vertically at corners.
      const overWall=flying&&!h.maze.clear(s,h.pos,false);
      function grain(i,thread){
        const [u,v,w,j,r]=grains[(s.id*107+i)%4096];
        const fraction=thread?i/threads:r;
        const life=h.drawTime+h.releaseTime;
        const front=Math.min(1,elapsed/h.drawTime);
        const tail=Math.max(0,(elapsed-h.releaseTime)/h.drawTime);
        const a=thread?tail+(front-tail)*fraction:flying?(elapsed-fraction*h.releaseTime)/h.drawTime:0;
        if(a>=1||thread&&(a<=0||elapsed>=life))return;
        const jitter=Math.sin(6.283*u+age*2.7);
        let x=thread?startX:startX+(s.backX||0)*S*v+(u-.5)*spread+.03*jitter;
        let z=thread?startZ:startZ+(s.backY||0)*S*v+(w-.5)*spread+.024*Math.cos(j*11+age);
        let y=thread?.102:.047+j*j*(.07+.24*s.power)+.026*jitter;
        let k=power*(.48+.85*w)*(.85+.15*Math.sin(j*51+age*6));
        if(a>0){
          const side=i%2,to=nostrils[side];
          const dx=to.x-x,dz=to.z-z;
          const curl=Math.sin(a*Math.PI);
          const twist=a*10+side*Math.PI+elapsed*2.2;
          const width=thread?.115:.12+u*.14;
          const travel=overWall?T.MathUtils.smoothstep(a,.51,1):a*a*(2-a);
          const rise=overWall?1-(1-a)**4:a*(1.68-.68*a);
          x+=dx*travel+curl*width*Math.sin(twist);
          z+=dz*travel+curl*width*Math.cos(twist);
          y+=(to.y-y)*rise+curl*(overWall?1.32:.47);
          k*=Math.min(1,(1-a)*17)*(1+.4*curl);
        }
        if(flying)k*=visibility;
        if(thread){
          point(stream,b++,x,y,z,k*Math.min(1,(front-tail)*6)*2.7/Math.sqrt(h.airborne.length),false);
        }else{
          point(sparks,n,x,y,z,k,true);
          point(haze,n++,x,y,z,k*.56,false);
        }
      }
      for(let i=0;i<count;i++)grain(i,false);
      if(flying&&elapsed>0){
        for(let i=0;i<threads;i++)grain(i,true);
      }
    }
    for(const s of h.trail)scatter(s,false);
    for(const s of h.airborne)scatter(s,true);
    finish(sparks,n);finish(haze,n);finish(stream,b);
  };
}
