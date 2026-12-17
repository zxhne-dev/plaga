"use strict";
const T=THREE, $=id=>document.getElementById(id);
const maze=new Night.Maze(), S=4, canvas=$("view");
let renderer;
try{renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:"high-performance"})}
catch(e){$("info").textContent="Grafika WebGL jest niedostępna. Włącz akcelerację sprzętową w przeglądarce.";$("play").hidden=true;throw e}
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,1,.12,125);
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const TAU=Math.PI*2;
let seed=197;
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
function group(parent,x=0,y=0,z=0){
  const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
}
function mat(color,glow=0x000000){
  return new T.MeshLambertMaterial({color,emissive:glow});
}
const flat=color=>new T.MeshBasicMaterial({color});
const cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,16,12);
function part(parent,geo,m,x,y,z,w=1,h=1,d=1){
  const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.scale.set(w,h,d);
  o.receiveShadow=true;parent.add(o);return o;
}
const box=(g,m,...a)=>part(g,cube,m,...a);
const ball=(g,m,...a)=>part(g,sphere,m,...a);
const cone=(g,m,x,y,z,a,b,h,n=12)=>part(g,new T.CylinderGeometry(a,b,h,n),m,x,y,z);
function texture(size,paint){
  const c=document.createElement("canvas");c.width=c.height=size;paint(c.getContext("2d"),size);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;
}
const soft=texture(128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64);
  for(const [a,b] of [[0,1],[.15,.62],[.5,.14],[1,0]])g.addColorStop(a,"rgba(255,255,255,"+b+")");
  c.fillStyle=g;c.fillRect(0,0,128,128);
});
function halo(g,color,x,y,z,r,opacity=.6){
  const o=new T.Sprite(new T.SpriteMaterial({map:soft,color,opacity,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
  o.position.set(x,y,z);o.scale.set(r,r,1);g.add(o);return o;
}
function stone(floor){
  const map=texture(1024,(c,n)=>{
    c.fillStyle="#1a2026";c.fillRect(0,0,n,n);
    const h=floor?128:102.4,w=floor?128:204.8;
    for(let j=0;j<n/h;j++)for(let i=-1;i<n/w;i++){
      const x=w*(i+(j%2)*.5),y=j*h,v=70+rand()*65;
      const grad=c.createLinearGradient(x,y,x+w*.25,y+h);
      grad.addColorStop(0,"rgb("+(v+9)+","+(v+12)+","+(v+14)+")");
      grad.addColorStop(1,"rgb("+(v*.63)+","+(v*.68)+","+(v*.69)+")");
      c.fillStyle=grad;c.beginPath();c.roundRect(x+2,y+2,w-4,h-4,5+rand()*7);c.fill();
      c.fillStyle="#ffffff33";c.fillRect(x+9,y+3,w-18,3);
      c.fillStyle="#0006";c.fillRect(x+7,y+h-7,w-14,5);
    }
    for(let i=0;i<19000;i++){
      c.fillStyle=rand()<.5?"#00000012":"#dee5d90c";
      const r=rand()**3*23;c.beginPath();c.ellipse(rand()*n,rand()*n,r*1.6,r,rand()*3,0,TAU);c.fill();
    }
    // Pigment is baked into the masonry UVs, so it moves with the stone.
    let brushSeed=floor?67:157;
    const brush=()=>((brushSeed=brushSeed*16807%2147483647)/2147483647);
    for(let i=0;i<1800;i++){
      const x=brush()*n,y=brush()*n,length=9+brush()*72;
      c.strokeStyle=brush()<.45?"#a0d4df19":"#261b381c";
      for(let j=0;j<4;j++){
        c.lineWidth=.6+brush()*2;
        c.beginPath();c.moveTo(x,y+j*1.6);
        c.quadraticCurveTo(x+.36*length,y+j*2-3,x+length*(.6+.4*brush()),y+j-5);
        c.stroke();
      }
    }
    const a=c.getImageData(0,0,n,n);
    for(let i=0;i<a.data.length;i+=4){
      const f=rand()*42-21;
      for(let j=0;j<3;j++)a.data[i+j]+=f;
    }
    c.putImageData(a,0,0);
  });
  if(floor)map.repeat.set(10,10);
  return new T.MeshPhongMaterial({map,color:0xede8e0,emissiveMap:map,emissive:floor?0x465b75:0x364b63,
    bumpMap:map,bumpScale:floor?.065:.095,specular:floor?0x333743:0x111215,shininess:14});
}
scene.fog=new T.FogExp2(0x395578,.038);
const ground=part(scene,new T.PlaneGeometry(76,76),stone(true),38,0,38);
ground.rotation.x=-Math.PI/2;ground.castShadow=false;
const brick=stone(false),trim=mat(0x55595b,0x0b121e),dark=mat(0x252930,0x04070c);
const gold=mat(0xc39653,0x332008),iron=mat(0x312c29,0x080908);
const batches=new Map(),tmp=new T.Object3D();
function block(m,x,y,z,w,h,d,ry=0,rz=0){
  if(!batches.has(m))batches.set(m,[]);
  tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(0,ry,rz);tmp.updateMatrix();
  batches.get(m).push(tmp.matrix.clone());
}
const green=mat(0x394231,0x060f0e),leaf=mat(0x627254,0x0a1718);
const wallTops=[];
for(let z=0;z<19;z++)for(let x=0;x<19;x++){
  if(maze.rows[z][x]!=="#")continue;
  const X=x*S+2,Z=z*S+2,H=4.8+rand()*.45;
  wallTops.push({x:X,z:Z,y:H+.11});
  block(brick,X,H/2,Z,4,H,4);
  block(trim,X,H,Z,3.998,.22,3.998);
  block(dark,X,.175,Z,3.996,.34,3.996);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2,u=Math.round(Math.sin(a)),v=Math.round(Math.cos(a));
    if(!maze.open({x:x+u,y:z+v},false))continue;
    const px=X+u*2+v*1.88,pz=Z+v*2-u*1.88;
    block(trim,px,H/2,pz,.42,H,.42);
    for(const y of [.42,H-.5,H-.22])block(dark,px,y,pz,.55,.18,.55);
    if(rand()<.38)block(brick,px,H+rand()*.8,pz,.52,1.8,.52);
    for(let j=0;j<23;j++){
      const t=rand()*3.95-2,b=2.14+rand()*.25;
      block(green,X+u*b+v*t,.09,Z+v*b-u*t,.042,.08+rand()*.37,.03,rand()*6,rand()-.5);
    }

  }
}
for(const [m,arr] of batches){
  const mesh=new T.InstancedMesh(cube,m,arr.length);
  arr.forEach((v,i)=>mesh.setMatrixAt(i,v));mesh.receiveShadow=true;
  mesh.castShadow=m===brick||m===trim;scene.add(mesh);
}
const moonLight=new T.DirectionalLight(0xb4d5ff,0);
scene.add(moonLight,moonLight.target);moonLight.castShadow=true;
Object.assign(moonLight.shadow.camera,{left:-53,right:53,top:53,bottom:-53,near:1,far:145});
moonLight.shadow.mapSize.set(2048,2048);
moonLight.shadow.normalBias=.055;
moonLight.target.position.set(38,0,38);
moonLight.position.set(50,66,6);
moonLight.shadow.autoUpdate=false;
moonLight.shadow.needsUpdate=true;
const sky=new T.Mesh(new T.SphereGeometry(110,48,32),new T.ShaderMaterial({
  uniforms:{clock:{value:0},clearSky:{value:0}},
  side:T.BackSide,depthWrite:false,
  vertexShader:'varying vec3 dir; void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 dir; uniform float clock,clearSky;
  float hash(vec2 p){return fract(sin(dot(p,vec2(12.32,74.27)))*4375.32);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
  void main(){
    vec3 d=normalize(dir);vec2 p=d.xz/(max(d.y,0.)+.12)*2.+vec2(clock*.05,0.);
    float clouds=noise(p)*.5+noise(p*2.2)*.25+noise(p*5.)*.17+noise(p*12.)*.08;
    vec3 lunar=normalize(vec3(.09,.30,-1.));
    float r=distance(d,lunar);
    vec3 col=mix(vec3(.11,.18,.27),vec3(.01,.027,.072),clamp(d.y*1.45,0.,1.));
    col+=vec3(.17,.24,.31)*clouds*clouds;
    float craters=noise(d.xy*94.)*.16+noise(d.xy*240.)*.08;
    float veil=smoothstep(.07,.37,clearSky+.35-clouds+(d.x-lunar.x)*4.);
    float disc=(1.-smoothstep(.039,.041,r))*(1.12-craters);
    float star=hash(floor(d.xy*192.));
    col+=smoothstep(.992,1.,star)*(1.-smoothstep(.02,.30,length(fract(d.xy*192.)-.5)))*.46;
    col+=vec3(.68,.84,1.)*(clearSky*.39*exp(-r*6.)+disc*veil*smoothstep(0.,.26,clearSky));
    gl_FragColor=vec4(col,1.);}`
}));scene.add(sky);
const fixtures=[];
const warm=flat(0xffcd68),white=flat(0xfff6d2);
for(const l of maze.lamps){
  const g=group(scene,l.x*S+(l.x<9?1.05:-.83),0,l.y*S-1.23);
  const fire=group(g,0,1.88,0);
  cone(g,trim,0,.15,0,.23,.39,.3,8);
  cone(g,iron,0,.93,0,.069,.11,1.64);
  for(const y of [.37,1.34,1.54])cone(g,gold,0,y,0,.125,.125,.07);
  if(l.torch){
    cone(g,iron,0,1.63,0,.22,.11,.26,8);
    ball(fire,warm,0,.1,0,.147,.34,.147);
    ball(fire,white,0,0,.02,.15,.19,.15);
    cone(fire,warm,0,.39,0,0,.11,.32);
  }else{
    cone(g,iron,0,1.59,0,.32,.13,.2,6);
    cone(fire,white,0,.13,0,.23,.23,.62,6);
    for(let i=0;i<6;i++)box(g,iron,.24*Math.cos(i*TAU/6),2,.24*Math.sin(i*TAU/6),.04,.71,.04);
    cone(g,gold,0,2.38,0,.11,.36,.19,6);
    cone(g,iron,0,2.58,0,.01,.115,.25);
  }
  halo(fire,l.torch?0xff731a:0xffdc83,0,.12,0,3.8,.68);
  fixtures.push({l,g,fire});
}
const lights=Array.from({length:3},(_,i)=>{
  const o=new T.PointLight(0xffaa52,0,10,2);scene.add(o);
  o.castShadow=i===0;o.shadow.autoUpdate=false;o.shadow.camera.far=10;o.shadow.mapSize.set(256,256);o.shadow.normalBias=.045;o.shadow.bias=-.001;
  return o;
});
const gate=group(scene,maze.exit.x*S,0,4.15);
for(let i=-5;i<=5;i++)box(gate,iron,i*.29,1.87,0,.095,3.74,.13);
for(const y of [.4,2.9,3.55])box(gate,gold,0,y,.07,3.4,.11,.1);
for(const x of [-1.7,1.7])box(gate,trim,x,2,0,.35,4,.46);
box(gate,trim,0,4,0,3.9,.38,.55);
function weather(t,p,ai){
  const moon=T.MathUtils.smoothstep(Math.cos(t*.205),.31,.91);
  sky.position.copy(camera.position);sky.material.uniforms.clock.value=t;sky.material.uniforms.clearSky.value=moon;
  moonLight.intensity=moon*1.08;
  const dt=Math.max(0,Math.min(.1,t-(weather.last??t)));
  weather.last=t;
  for(const f of fixtures){
    const l=f.l;
    
    f.power=l.torch?1+.13*Math.sin(t*16+l.x)+.06*Math.sin(t*31):1;
    f.fire.visible=l.lit;
    if(ai.blow===l)f.power*=Math.max(.05,1-(ai.time-ai.since)/2.6);
    f.fire.scale.y=f.power;
    f.fire.rotation.z=l.torch?.12*Math.sin(13*t):0;
    f.d=l.lit?Night.distance(l,p):Infinity;
    f.g.visible=f.d<8||(!l.lit&&Night.distance(l,p)<8);
  }
  // Keep the shadowed light assigned to the same fixture near a distance tie.
  const current=lights[0].userData.fixture;
  fixtures.sort((a,b)=>(a.d-(a===current ? .32 : 0))-(b.d-(b===current ? .32 : 0)));
  lights.forEach((o,i)=>{
    const f=fixtures[i];
    if(o.userData.fixture!==f){
      o.userData.fixture=f;
      o.position.copy(f.g.position);o.position.y=2.05;
      o.color.set(f.l.torch?0xff862e:0xffce81);
      if(o.castShadow)o.shadow.needsUpdate=true;
    }
    const visible=i===0||maze.clear(p,{x:f.g.position.x/S,y:f.g.position.z/S},false);
    const target=visible&&f.d<4?f.power*(f.l.torch?42:36)*Math.min(1,4-f.d):0;
    f.intensity=f.intensity===undefined||t===0?target:T.MathUtils.lerp(f.intensity,target,1-Math.exp(-dt*12));
    o.intensity=f.intensity;
  });
  updateDetails(camera.position);
}
