"use strict";
const T=THREE, $=id=>document.getElementById(id);
const maze=new Night.Maze(), S=4, canvas=$("view");
let renderer;
try{renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:"high-performance"})}
catch(e){$("info").textContent="Grafika WebGL jest niedostępna. Włącz akcelerację sprzętową w przeglądarce.";$("play").hidden=true;throw e}
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
// Keep all offscreen passes linear. Three applies ACES only to the final display pass.
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.04;
const webgl2=renderer.capabilities.isWebGL2;
const renderType=webgl2&&renderer.extensions.has("EXT_color_buffer_float")?T.HalfFloatType:T.UnsignedByteType;
const depthSupported=webgl2||renderer.extensions.has("WEBGL_depth_texture");
const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,1,.12,125);
// Layer 1 holds subpixel details omitted from the lower-resolution reflection.
camera.layers.enable(1);
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const TAU=Math.PI*2;
// Same starting state for architecture as before stone textures got a separate RNG.
let seed=224034461;
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
function group(parent,x=0,y=0,z=0){
  const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
}
function mat(color,glow=0x000000){
  const m=new T.MeshLambertMaterial({color,emissive:glow});
  // The simplified lamp housings are centimetres from a point source.
  // Roll off that singularity without losing the colour of the bronze.
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
      outgoingLight /= 1. + 1.8*max3(outgoingLight);
      #include <opaque_fragment>
    `);
  };
  return m;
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
if(!depthSupported)scene.fog=new T.FogExp2(0x395578,.038);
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
// Height above the paving includes the cap. Passage cells are open to the sky.
const WALL_HEIGHT=3,wallTops=[];
for(let z=0;z<19;z++)for(let x=0;x<19;x++){
  if(maze.rows[z][x]!=="#")continue;
  const X=x*S+2,Z=z*S+2,H=WALL_HEIGHT-.11;
  wallTops.push({x:X,z:Z,y:WALL_HEIGHT});
  block(brick,X,H/2,Z,4,H,4);
  block(trim,X,H,Z,3.998,.22,3.998);
  block(dark,X,.175,Z,3.996,.34,3.996);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2,u=Math.round(Math.sin(a)),v=Math.round(Math.cos(a));
    if(!maze.open({x:x+u,y:z+v},false))continue;
    const px=X+u*2+v*1.88,pz=Z+v*2-u*1.88;
    block(trim,px,H/2,pz,.42,H,.42);
    for(const y of [.42,H-.5,H-.22])block(dark,px,y,pz,.55,.18,.55);
    for(let j=0;j<23;j++){
      const t=rand()*3.95-2,b=2.14+rand()*.25;
      block(green,X+u*b+v*t,.09,Z+v*b-u*t,.042,.08+rand()*.37,.03,rand()*6,rand()-.5);
    }

  }
}
for(const [m,arr] of batches){
  const mesh=new T.InstancedMesh(cube,m,arr.length);
  arr.forEach((v,i)=>mesh.setMatrixAt(i,v));mesh.receiveShadow=true;
  if(m===green)mesh.layers.set(1);
  mesh.castShadow=m===brick||m===trim;scene.add(mesh);
}
const skylight=new T.HemisphereLight(0x97c6ff,0x64608b,.95);
scene.add(skylight);
const moonLight=new T.DirectionalLight(0xa6cfff,0);
scene.add(moonLight,moonLight.target);moonLight.castShadow=true;
Object.assign(moonLight.shadow.camera,{left:-53,right:53,top:53,bottom:-53,near:1,far:145});
moonLight.shadow.mapSize.set(2048,2048);
moonLight.shadow.normalBias=.04;
moonLight.shadow.bias=-.00015;
moonLight.target.position.set(38,0,38);
moonLight.position.set(50,66,6);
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
    vec3 lunar=normalize(vec3(.042,.30,-1.));
    float r=distance(d,lunar);
    vec3 col=mix(vec3(.024,.068,.134),vec3(.005,.012,.048),clamp(d.y*1.45,0.,1.));
    col+=vec3(.069,.145,.243)*clouds*clouds;
    float craters=noise(d.xy*94.)*.45+noise(d.xy*240.)*.24;
    float veil=smoothstep(.07,.37,clearSky+.35-clouds+(d.x-lunar.x)*4.);
    float disc=(1.-smoothstep(.039,.041,r))*(1.12-craters);
    float star=hash(floor(d.xy*192.));
    col+=smoothstep(.992,1.,star)*(1.-smoothstep(.02,.30,length(fract(d.xy*192.)-.5)))*.46;
    col+=vec3(.58,.8,1.)*(clearSky*.23*exp(-r*7.)+disc*veil*2.7*smoothstep(0.,.26,clearSky));
    gl_FragColor=vec4(col,1.);}`
}));scene.add(sky);
const fixtures=[];
const warm=flat(0xffffff),white=flat(0xffffff);
warm.color.setRGB(5.2,1.24,.12);
white.color.setRGB(6.6,3.46,1.12);
const footShade=new T.MeshBasicMaterial({map:soft,color:0x000000,transparent:true,opacity:.94,depthWrite:false});
const shadeGeometry=new T.PlaneGeometry(2.35,2.35);
for(const l of maze.lamps){
  const g=group(scene,l.x*S+(l.x<9?1.05:-.83),0,l.y*S-1.23);
  const fire=group(g,0,1.88,0);
  part(g,shadeGeometry,footShade,0,.009,0).rotation.x=-Math.PI/2;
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
  halo(fire,l.torch?0xff731a:0xffdc83,0,.12,0,2.4,.22);
  fixtures.push({l,g,fire});
}
const lights=Array.from({length:3},(_,i)=>{
  const o=new T.PointLight(0xffaa52,0,10,2);scene.add(o);
  o.castShadow=i===0;
  // Keep the emitter's own bowl out of its shadow cube.
  o.shadow.camera.near=.68;o.shadow.camera.far=10;o.shadow.camera.updateProjectionMatrix();
  o.shadow.mapSize.set(512,512);o.shadow.normalBias=.033;o.shadow.bias=-.001;
  return o;
});
const gate=group(scene,maze.exit.x*S,0,4.15);
const gateHeight=WALL_HEIGHT-.24;
for(let i=-5;i<=5;i++)box(gate,iron,i*.29,gateHeight/2,0,.095,gateHeight,.13);
for(const y of [.4,gateHeight-.7,gateHeight-.18])box(gate,gold,0,y,.07,3.4,.11,.1);
for(const x of [-1.7,1.7])box(gate,trim,x,gateHeight/2,0,.35,gateHeight,.46);
box(gate,trim,0,gateHeight+.12,0,3.9,.24,.55);
function weather(t,p,ai){
  const moon=T.MathUtils.smoothstep(Math.cos(t*.205),.31,.91);
  sky.position.copy(camera.position);sky.material.uniforms.clock.value=t;sky.material.uniforms.clearSky.value=moon;
  moonLight.intensity=.33+moon*1.35;
  skylight.intensity=.66+moon*.34;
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
      o.color.set(f.l.torch?0xff7926:0xffba64);
    }
    const visible=i===0||maze.clear(p,{x:f.g.position.x/S,y:f.g.position.z/S},false);
    const target=visible&&f.d<4?f.power*(f.l.torch?32:27)*Math.min(1,4-f.d):0;
    f.intensity=f.intensity===undefined||t===0?target:T.MathUtils.lerp(f.intensity,target,1-Math.exp(-dt*12));
    o.intensity=f.intensity;
    if(o.castShadow)o.shadow.autoUpdate=o.intensity>.01;
  });
  updateDetails(camera.position);
}
