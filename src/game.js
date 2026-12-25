"use strict";
const hero=group(scene),actor=createPlayer(hero);
const shadow=part(hero,new T.PlaneGeometry(1.7,1.35),new T.MeshBasicMaterial({map:soft,color:0x000000,transparent:true,opacity:.9,depthWrite:false}),0,.024,0);
shadow.rotation.x=-Math.PI/2;shadow.castShadow=false;
const animateNose=createNose(),showDetails=studio.prepare(),ending=createEnding();
function particles(n,size,opacity){
  const geo=new T.BufferGeometry();
  for(const name of ["position","color"])geo.setAttribute(name,new T.BufferAttribute(new Float32Array(n*3),3));
  const o=new T.Points(geo,new T.PointsMaterial({map:soft,transparent:true,size,opacity,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending}));
  o.frustumCulled=false;scene.add(o);return geo;
}
const renderDust=createDust(particles);
const motes=particles(2100,.115,.96);
const seeds=Array.from({length:2100},()=>[rand(),rand(),rand(),rand()]);
function specks(t){
  const a=motes.attributes;
  for(let i=0;i<a.position.count;i++){
    const [u,v,w,j]=seeds[i],wrap=x=>x-32*Math.floor((x+16)/32);
    let x=wrap(32*u+t*.09-p.x*S)+p.x*S,z=wrap(32*v+Math.sin(t*.38+i)*.37-p.y*S)+p.y*S;
    let y=(w*5+t*.05)%5;
    const glow=(.45+.4*Math.sin(t*1.6+i))*j;
    a.color.setXYZ(i,.39*glow,.76*glow,glow);
    a.position.setXYZ(i,x,y,z);
  }
  a.position.needsUpdate=a.color.needsUpdate=true;
}
const keys=new Set(),orbit=new Orbit();
// Collapse rigid local pieces without changing the animated joint hierarchy.
function combineRigid(parent){
  const groups=new Map();
  for(const o of parent.children){
    if(!o.isMesh||o.userData.sculpt!==undefined||o.material.map||o.material.transparent||!o.geometry.index)continue;
    if(!groups.has(o.material))groups.set(o.material,[]);
    groups.get(o.material).push(o);
  }
  for(const [m,objects] of groups){
    if(objects.length<2)continue;
    const positions=[],indices=[],normals=[];
    for(const o of objects){
      o.updateMatrix();
      const g=o.geometry.clone().applyMatrix4(o.matrix);
      for(const i of g.index.array)indices.push(i+positions.length/3);
      positions.push(...g.attributes.position.array);normals.push(...g.attributes.normal.array);
      parent.remove(o);
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    g.setAttribute("normal",new T.Float32BufferAttribute(normals,3));
    g.setIndex(indices);part(parent,g,m,0,0,0);
  }
}
for(const f of fixtures){
  combineRigid(f.g);
  // Only solid parts of the housing cast shadows, never the light itself.
  for(const o of f.g.children)if(o.isMesh&&!o.material.transparent)o.castShadow=true;
}
combineRigid(gate);
for(const o of gate.children)if(o.isMesh)o.castShadow=true;
hero.traverse(o=>{if(o.isGroup&&o.children.length>3)combineRigid(o)});
const score=prepareScore();
let audio,mixer,muted=false;
function initAudio(){
  if(!window.AudioContext)return;
  if(!audio){
    audio=new AudioContext();
    score.then(bank=>{mixer=createMixer(audio,bank);sound()});
  }
  audio.resume();
}
function sound(){
  mixer?.(ai,p,motion,orbit.yaw,mode,muted,fixtures);
}
let motion,p,ai,mode="intro",t=0,clock=performance.now(),acc=0,drag=false;
function reset(){
  ending.reset();maze.reset();motion=new Motion();p={...maze.start};ai=new Night.Stalker(maze);
  orbit.reset();acc=0;hero.rotation.y=0;t=0;
}
function stop(reason){
  if(mode!=="play"&&!(mode==="ending"&&reason==="lost"))return;
  mode=reason;keys.clear();drag=false;sound();
  if(document.pointerLockElement)document.exitPointerLock();
  $("menu").hidden=false;
  const paused=mode==="pause",won=mode==="win";
  $("title").textContent=paused?"Pauza":won?"Świt":"Mrok";
  $("info").textContent=won?Math.ceil(ai.time)+" s":"";
  $("play").textContent=paused?"Wznów": "Spróbuj ponownie";
}
function start(){
  if(mode==="ending"){stop("lost");return}
  if(mode==="win"||mode==="lost")reset();
  try{initAudio()}catch{audio=null}
  mode="play";$("menu").hidden=true;
  clock=performance.now();
  try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
}
$("play").onclick=start;
document.addEventListener("pointerlockchange",()=>{if(!document.pointerLockElement)stop("pause")});
canvas.onpointerdown=e=>{
  if(mode!=="play")return;
  drag=true;
  if(!document.pointerLockElement)canvas.setPointerCapture?.(e.pointerId);
};
canvas.onwheel=e=>{
  if(mode!=="play")return;
  e.preventDefault();orbit.zoom(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1));
};
window.onpointerup=()=>{drag=false};
window.onmousemove=e=>{
  if(mode==="play"&&(document.pointerLockElement||drag)){
    orbit.turn(e.movementX,e.movementY);
  }
};
window.onkeydown=e=>{
  if(e.code==="KeyM"&&!e.repeat){
    muted=!muted;sound();
  }
  else if(e.code==="Escape")stop(mode==="ending"?"lost":"pause");
  else if(e.code==="Enter"&&mode!=="play"&&!e.repeat){e.preventDefault();start()}
  else if(mode==="play")keys.add(e.code);
};
window.onkeyup=e=>keys.delete(e.code);
window.onblur=()=>stop("pause");
const down=k=>keys.has(k)?1:0;
function tick(){
  const dt=1/60;
  const yaw=orbit.yaw;
  const forward=down("KeyW")-down("KeyS"),side=down("KeyD")-down("KeyA");
  const speed=down("KeyC") ? .27 : down("ShiftLeft")||down("ShiftRight") ? 1.55 : .78;
  const dx=side*Math.cos(yaw)-forward*Math.sin(yaw),dy=-forward*Math.cos(yaw)-side*Math.sin(yaw);
  const free=q=>maze.fits(q,.133)&&fixtures.every(f=>Math.hypot(f.g.position.x-q.x*S,f.g.position.z-q.y*S)>.62);
  motion.step(p,dx,dy,speed,dt,free);
  hero.rotation.y=motion.yaw;
  ai.crouched=motion.crouched;
  ai.stridePhase=motion.phase;
  ai.update(dt,p);
  if(ai.state==="caught"){
    keys.clear();drag=false;mode="ending";ending.begin();
    renderDust({trail:[],airborne:[]},[]);
    if(document.pointerLockElement)document.exitPointerLock();
  }
  else if(Night.distance(p,maze.exit)<.52)stop("win");
}
function pose(dt){
  if(mode==="lost")return;
  if(mode==="ending"){
    const grip=ending.update(dt);
    animateNose(ai,t,grip);
    if(grip.done)stop("lost");
    return;
  }
  hero.position.set(p.x*S,0,p.y*S);
  actor(motion,t);
  wake.update(t,motion,hero);
  renderDust(ai,animateNose(ai,t),1-.91*ai.reach);
  const view=orbit.solve(dt,p,maze,fixtures,S,motion.low);
  camera.position.set(view.x,view.height,view.z);
  camera.rotation.set(-view.pitch,orbit.yaw,0,"YXZ");
  hero.visible=orbit.length>.51;
  if(mode==="intro"&&camera.aspect>1.3)camera.setViewOffset(innerWidth,innerHeight,-innerWidth*.124,0,innerWidth,innerHeight);
  else if(camera.view?.enabled)camera.clearViewOffset();
}
let renderedMode;
function resize(){
  renderedMode=null;
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(1.5,devicePixelRatio,Math.sqrt(1800000/(innerWidth*innerHeight))));
  renderer.setSize(innerWidth,innerHeight,false);
}
window.onresize=resize;
function frame(now){
  const dt=Math.max(0,Math.min(.1,(now-clock)/1000));clock=now;
  if(mode===renderedMode&&mode!=="play"&&mode!=="intro"&&mode!=="ending"){
    requestAnimationFrame(frame);return;
  }
  if(mode==="play"){
    orbit.move(dt,down("ArrowLeft")-down("ArrowRight"),down("ArrowDown")-down("ArrowUp"));
    t+=dt;acc+=dt;
    while(acc>=1/60&&mode==="play"){tick();acc-=1/60}
  }else if(mode==="intro"||mode==="ending")t+=dt;
  pose(dt);showDetails(hero,mode==='play');weather(t,p,ai);specks(t);sound();
  drawIllustration(t);renderedMode=mode;
  requestAnimationFrame(frame);
}
reset();resize();frame(clock);

