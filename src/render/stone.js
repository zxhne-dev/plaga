"use strict";
// Tileable relief, baked once on load. DataTexture rows run in increasing V.
function stone(floor){
  const n=1024,mask=n-1,count=n*n;
  let state=floor?477:811;
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  const clamp=x=>Math.min(1,Math.max(0,x));
  const smooth=x=>x*x*(3-2*x);

  // Periodic value noise. Each octave wraps its own lattice at the tile edge.
  const field=new Float32Array(count);
  for(let period=128,scale=1;period>=2;period/=2,scale*=.69){
    const side=n/period;
    const lattice=new Float32Array(side*side);
    for(let i=0;i<lattice.length;i++)lattice[i]=(random()-.5)*scale;
    for(let y=0;y<n;y++){
      const v=smooth((y%period)/period),a=Math.floor(y/period)*side,b=(a+side)%lattice.length;
      let left=lattice[a]*(1-v)+lattice[b]*v;
      for(let j=0,x=y*n;j<side;j++){
        const k=(j+1)%side,right=lattice[a+k]*(1-v)+lattice[b+k]*v;
        for(let i=0;i<period;i++)field[x++]+=left+(right-left)*smooth(i/period);
        left=right;
      }
    }
  }

  // A staggered course with uneven block widths. A row can start off the tile.
  const columns=floor?8:5,rows=floor?9:11;
  const w=n/columns,h=n/rows;
  const blocks=[];
  // Sample the Cycles ramps in linear space once, encode for the sRGB map.
  const palette=(floor?["Bruk grafit","Bruk popiel","Bruk zimny"]:["Mur A","Mur B"]).map(name=>{
    const {rgb,rough}=studioData.materials[name];
    const colors=Array.from({length:256},(_,i)=>new T.Color().fromArray(rgb[0])
      .lerp(new T.Color().fromArray(rgb[1]),i/255).convertLinearToSRGB());
    return {colors,rough};
  });
  for(let row=0;row<rows;row++){
    const offset=random()*.9;
    const joints=Array.from({length:columns},(_,i)=>(i+offset+random()*.38)*w);
    joints.push(joints[0]+n);
    const course=[];
    for(let i=0;i<columns;i++){
      const start=joints[i],end=joints[i+1];
      const block={
        center:(start+end)*.5,half:(end-start)*.5,
        shade:102+random()*44,warmth:random()*17-9,
        lift:random()*.85,radius:3+random()*9,
        slope:random()*2.2-1.1,fault:random()<.22?(random()-.5)*w:2*n
      };
      block.surface=palette[Math.floor((block.shade-102)/44*palette.length)];
      for(let x=Math.ceil(start);x<end;x++)course[x&mask]=block;
    }
    blocks.push(course);
  }

  const albedo=new Uint8ClampedArray(count*4),packed=new Uint8ClampedArray(count*4);
  const height=new Float32Array(count);
  for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i++){
    const stain=field[i],warp=field[(i+347*n)&(count-1)];
    // Rotate the fine octaves on a lattice that still tiles at n.
    const detail=field[((3*y-2*x)&mask)*n+((3*x+2*y)&mask)];
    const grain=random()-.5;
    const u=x+6*warp+1.6*detail,v=y+6*stain+1.8*detail;
    const row=Math.floor(v/h),block=blocks[(row+rows)%rows][Math.floor(u)&mask];
    let dx=u-block.center;
    dx-=n*Math.round(dx/n);
    const dy=v-(row+.5)*h;
    const a=block.half-Math.abs(dx),b=.5*h-Math.abs(dy);
    const corner=(a+b-block.radius-6*stain)*.707;
    const edge=Math.min(a,b,corner)-1.2+detail*2.7+grain*.85;
    let crack=1;
    if(block.fault<n){
      const shift=11*detail+5*stain-block.fault;
      const gap=block.radius>6?dx+block.slope*dy:dy+block.slope*dx;
      crack=smooth(clamp(Math.abs(gap+shift)*.78));
    }
    const joint=smooth(clamp(edge*.42));
    const face=joint*crack;
    const bevel=smooth(clamp(edge/(floor?5:7)));
    const moss=smooth(clamp(1.7*stain+detail+grain*.54+.67*(1-bevel)-.58));
    const grit=grain*(14+26*moss);
    const {colors,rough}=block.surface;
    const c=colors[Math.floor(255*clamp(.45+warp*.63+detail*.39+(block.shade-124)*.008))];
    const gritColor=grit+11*(1-bevel)-21*moss;
    const j=i*4;
    albedo[j]=255*c.r*face+61*(1-face)+gritColor+block.warmth-9*moss;
    albedo[j+1]=255*c.g*face+61*(1-face)+gritColor+5*moss;
    albedo[j+2]=255*c.b*face+65*(1-face)+gritColor+4-block.warmth*.6-26*moss;
    albedo[j+3]=255;
    packed[j]=255*(.4+.34*face+.26*bevel);
    packed[j+1]=255*(rough[0]+(rough[1]-rough[0])*clamp(.55+.84*warp+.48*detail)+.12*moss+.22*(1-face));
    packed[j+3]=255;
    height[i]=((floor?2.45:3.85)+block.lift)*bevel*(.54+.46*crack)
      +1.8*warp+detail*.88+grain*(.13+.2*moss)+moss*.42;
  }
  // Central differences also cross the tile boundary, so highlights stay continuous.
  const normal=new Uint8Array(count*4);
  for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i++){
    const dx=height[y*n+((x-1)&mask)]-height[y*n+((x+1)&mask)];
    const dy=height[(i-n)&(count-1)]-height[(i+n)&(count-1)];
    const length=127.5/Math.sqrt(dx*dx+dy*dy+4);
    normal[i*4]=128+dx*length;
    normal[i*4+1]=128+dy*length;
    normal[i*4+2]=128+2*length;
    normal[i*4+3]=255;
  }
  function dataMap(bytes){
    const t=new T.DataTexture(new Uint8Array(bytes.buffer),n,n);
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
    t.generateMipmaps=true;
    t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    if(floor)t.repeat.set(10,10);
    t.needsUpdate=true;
    return t;
  }
  const map=dataMap(albedo),orm=dataMap(packed);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map,normalMap:dataMap(normal),roughnessMap:orm,aoMap:orm});
}
