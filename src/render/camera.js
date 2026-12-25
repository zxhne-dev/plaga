"use strict";
class Orbit {
  constructor(){this.reset()}
  reset(){
    this.yaw=this.heading=0;
    this.pitch=this.tilt=.16;
    this.distance=this.length=4.36;
  }
  turn(x,y){
    this.heading-=x*.00232;
    this.tilt=Math.max(-1.16,Math.min(1.13,this.tilt+y*.00212));
  }
  zoom(delta){
    this.distance=Math.max(2.35,Math.min(6.6,this.distance*Math.exp(delta*.001)));
  }
  move(dt,horizontal,vertical){
    this.heading+=horizontal*dt*2.35;
    this.tilt=Math.max(-1.16,Math.min(1.13,this.tilt+vertical*dt*1.72));
    const k=1-Math.exp(-dt*32);
    this.yaw+=(this.heading-this.yaw)*k;
    this.pitch+=(this.tilt-this.pitch)*k;
  }
  // Pick a continuous clear sightline for the entire catch, including corners.
  shot(p,hunter,maze,fixtures,S,aspect){
    const target=Math.min(4.7,2.65/Math.min(1,aspect));
    let best;
    for(let i=0;i<32;i++){
      const delta=(i>16?i-32:i)*Math.PI/16,yaw=this.yaw+delta;
      const x=Math.sin(yaw),z=Math.cos(yaw);
      let distance=maze.camera(p,x,z,target/S)*S;
      for(const f of fixtures){
        const dx=f.g.position.x-p.x*S,dz=f.g.position.z-p.y*S;
        const along=dx*x+dz*z,side=Math.abs(dx*z-dz*x);
        if(along>0&&side<.72)distance=Math.min(distance,Math.max(0,along-Math.sqrt(.72**2-side**2)));
      }
      const dx=(hunter.x-p.x)*S,dz=(hunter.y-p.y)*S;
      const score=distance-.3*Math.abs(delta)-.8*Math.max(0,dx*x+dz*z);
      if(!best||score>best.score)best={score,distance,yaw,x,z};
    }
    return best;
  }
  solve(dt,p,maze,fixtures,S,low=0){
    const x=Math.sin(this.yaw),z=Math.cos(this.yaw);
    const horizontal=this.distance*Math.cos(Math.max(-.25,this.pitch));
    let limit=S*maze.camera(p,x,z,horizontal/S);
    // Intersect the spring arm with the lamp housings before the near plane touches.
    for(const f of fixtures){
      const dx=f.g.position.x-p.x*S,dz=f.g.position.z-p.y*S;
      const along=dx*x+dz*z,side=dx*z-dz*x;
      if(along>0&&along<limit+.5&&Math.abs(side)<.49)
        limit=Math.min(limit,Math.max(0,along-Math.sqrt(.49**2-side**2)));
    }
    const k=1-Math.exp(-dt*8);
    this.length=Math.min(limit,this.length+(limit-this.length)*k);
    const d=this.length,near=1-Math.max(0,Math.min(1,(d-.36)/1.66));
    const close=near*near*(3-2*near);
    const height=1.49-.365*low+.46*close+d*Math.tan(Math.max(-.19,this.pitch));
    return {x:p.x*S+x*d,z:p.y*S+z*d,height,pitch:this.pitch+.055+close*.24*(1-Math.abs(this.pitch)/1.16)};
  }
}
if(typeof module==="object")module.exports={Orbit};
