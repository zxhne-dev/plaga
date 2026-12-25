"use strict";
const {Grid,Hunter,advance}=TrailAI;
const el=id=>document.getElementById(id);
const canvas=el("map"),ctx=canvas.getContext("2d");
ctx.scale(45,45);
const rows=Array.from({length:20},(_,y)=>Array.from({length:32},(_,x)=>x*y===0||x===31||y===19?"#":"."));
function rect(x,y,w,h,t="#"){
  for(let j=y;j<y+h;j++)rows[j].fill(t,x,x+w);
}
rect(1,1,4,3,"+");rect(27,16,4,3,"+");rect(28,2,3,3,"+");
rect(6,3,2,5);rect(4,12,6,2);rect(12,1,2,5);rect(11,8,4,2);
rect(13,13,2,4);rect(18,4,6,2);rect(18,9,2,6);rect(23,12,5,2);
rect(25,7,2,3);rect(21,17,2,2);
const grid=new Grid(rows);
const names={patrol:"Patrol",track:"Tropienie",inhale:"Wdech",search:"Poszukiwanie",chase:"Pościg",retreat:"Odwrót",caught:"Złapano gracza"};
const keys=new Set();
let ai,p,path,playing,speed,acc,then=performance.now();
function run(on){
  playing=on && ai.state!=="caught";
  el("pause").textContent=playing?"Ⅱ Pauza":ai.state==="caught"?"Nowa próba":"▶ Uruchom";
  el("step").disabled=playing||ai.state==="caught";
}
function reset(){
  ai=new Hunter({grid,spawn:{x:4.5,y:9.5},patrol:[[9,9],[9,4],[16,4],[16,11],[24,11],[24,15],[16,15],[16,11],[9,11],[3,9]].map(([x,y])=>({x:x+.5,y:y+.5}))});
  p={x:10,y:11.5};path=[];speed=acc=0;keys.clear();run(false);render();
}
function toggle(){if(ai.state==="caught")reset();run(!playing)}
el("pause").onclick=toggle;
el("reset").onclick=reset;
el("step").onclick=()=>{for(let i=0;i<6;i++)tick();render()};
window.onkeydown=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.code==="Space"){e.preventDefault();if(!e.repeat)toggle();return}
  if(e.code==="KeyR"){reset();return}
  keys.add(e.code);
  if(/^Key[WASD]$/.test(e.code)){path=[];run(true)}
};
window.onkeyup=e=>keys.delete(e.code);
window.onblur=()=>{keys.clear();run(false)};
canvas.onpointerdown=e=>{
  const r=canvas.getBoundingClientRect();
  const goal={x:32*(e.clientX-r.left)/r.width,y:20*(e.clientY-r.top)/r.height};
  const route=grid.routes(p,false).path(goal);
  if(route){path=route;run(true)}
};
function tick(){
  if(ai.state==="caught")return;
  const x=keys.has("KeyD")-keys.has("KeyA"),y=keys.has("KeyS")-keys.has("KeyW");
  const sneaking=keys.has("KeyC")||el("sneak").checked;
  const sprinting=keys.has("ShiftLeft")||keys.has("ShiftRight");
  const v=sneaking ? 0.78 : sprinting ? 4 : 2.35;
  const old={...p};
  if(x||y){
    const d=v/60/Math.hypot(x,y);
    if(grid.open({x:p.x+d*x,y:p.y},false))p.x+=d*x;
    if(grid.open({x:p.x,y:p.y+d*y},false))p.y+=d*y;
  }else advance(p,path,v/60);
  speed=Math.hypot(p.x-old.x,p.y-old.y)*60;
  if(ai.update(1/60,p)==="caught")run(false);
}
function dot(q,r,color,outline=false){
  ctx.beginPath();ctx.arc(q.x,q.y,r,0,Math.PI*2);
  if(outline){ctx.strokeStyle=color;ctx.lineWidth=.055;ctx.stroke()}
  else{ctx.fillStyle=color;ctx.fill()}
}
function line(start,list,color){
  ctx.beginPath();ctx.moveTo(start.x,start.y);
  for(const q of list)ctx.lineTo(q.x,q.y);
  ctx.strokeStyle=color;ctx.lineWidth=.055;ctx.setLineDash([.18,.15]);ctx.stroke();ctx.setLineDash([]);
}
function render(){
  const debug=el("debug").checked;
  ctx.fillStyle="#09121b";ctx.fillRect(0,0,32,20);
  for(let y=0;y<20;y++)for(let x=0;x<32;x++){
    const t=rows[y][x];
    ctx.fillStyle=t==="#"?"#304354":t==="+"?"#655333":"#101f2a";
    ctx.fillRect(x+.012,y+.012,.976,.976);
    if(t==="#"&&rows[y-1]?.[x]==="."){ctx.fillStyle="#587184";ctx.fillRect(x,y,1,.08)}
    if(t==="+")dot({x:x+.5,y:y+.5},.06,"#ffda8b");
  }
  if(debug){
    const deep=ai.state==="inhale";
    const r=deep?ai.cfg.inhaleRadius:ai.cfg.sniffRadius;
    ctx.beginPath();
    for(let i=0;i<180;i++){
      const a=i*Math.PI/90;
      let q;
      for(let d=0;d<=r;d+=.1){
        q={x:ai.pos.x+Math.cos(a)*d,y:ai.pos.y+Math.sin(a)*d};
        if(!grid.open(q))break;
      }
      ctx.lineTo(q.x,q.y);
    }
    ctx.closePath();ctx.fillStyle=deep?"#5fbdf42e":"#ff8b6618";ctx.fill();
    ctx.strokeStyle=deep?"#64caff":"#d9805e88";ctx.lineWidth=.04;ctx.stroke();
    if(deep)dot(ai.pos,r*(1-ai.inhale),"#78d2ff88",true);
    line(ai.pos,ai.path,"#ffa383");
    if(ai.memory){
      const {x,y}=ai.memory;
      ctx.fillStyle="#ffae93";ctx.fillRect(x-.26,y-.04,.52,.08);ctx.fillRect(x-.04,y-.26,.08,.52);
    }
  }
  line(p,path,"#8ffbce");
  for(const t of ai.trail){
    const s=ai.strength(t);
    ctx.globalAlpha=Math.sqrt(s);dot(t,.09+.16*s,"#5cc6ff");
  }
  ctx.globalAlpha=1;
  for(const [q,color] of [[p,"#8ffbce"],[ai.pos,"#ff805e"]]){
    dot(q,.47,color,true);dot(q,.34,color);dot(q,.13,"#102433");
  }
  el("clock").textContent=ai.time.toFixed(1)+" s";
  el("state").textContent=names[ai.state];
  el("motion").textContent=(speed<.01?"Bezruch":speed<1?"Skradanie":speed<3?"Chód":"Sprint")+(grid.safe(p)?" · w świetle":"");
  el("points").textContent=ai.trail.length;
  for(const [id,label,v] of [["confidence","value",ai.confidence],["breath","amount",ai.inhale]]){
    el(id).style.width=el(label).textContent=Math.round(100*v)+"%";
  }
  el("log").innerHTML=ai.events.slice(0,5).map(e=>'<div><time>'+e.time.toFixed(1)+' s</time>'+names[e.state]+'</div>').join("");
}
function frame(now){
  if(playing){
    acc+=Math.min(.1,(now-then)/1000);
    while(acc>=1/60){tick();acc-=1/60}
    render();
  }
  then=now;requestAnimationFrame(frame);
}
el("debug").onchange=render;
reset();requestAnimationFrame(frame);
