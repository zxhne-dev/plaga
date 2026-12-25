"use strict";
// Reusable periodic fields. R = cloud/wetness noise, GB = slopes of the water,
// A = density of refracted rays hitting the stones below the surface.
function flowTexture(){
  const n=256,mask=n-1,length=n*n;
  const noise=new Float32Array(length),wave=new Float32Array(length),rays=new Float32Array(length);
  const bytes=new Uint8ClampedArray(length*4);
  const at=(x,y)=>(y&mask)*n+(x&mask);
  let seed=8129;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const smooth=x=>x*x*(3-2*x);
  for(let size=64,amp=.65;size>=2;size/=2,amp*=.54){
    const freq=n/size;
    const values=Float32Array.from({length:freq*freq},()=>random()-.5);
    const get=(x,y)=>values[(y%freq)*freq+(x%freq)];
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=Math.floor(x/size),j=Math.floor(y/size),a=smooth((x%size)/size),b=smooth((y%size)/size);
      noise[at(x,y)]+=amp*((1-b)*((1-a)*get(i,j)+a*get(i+1,j))+b*((1-a)*get(i,j+1)+a*get(i+1,j+1)));
    }
  }
  // Integer frequencies give a seamless tile, including the first derivative.
  for(let k=0;k<16;k++){
    const dx=Math.round(random()*14-7),dy=3+Math.floor(random()*8),phase=TAU*random();
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)
      wave[at(x,y)]+=Math.sin((x*dx+y*dy)*TAU/n+phase);
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=at(x,y),dx=wave[at(x+1,y)]-wave[at(x-1,y)],dy=wave[at(x,y+1)]-wave[at(x,y-1)];
    bytes[4*i]=255*(.5+noise[i]);
    bytes[4*i+1]=128+dx*64;
    bytes[4*i+2]=128+dy*64;
    const u=x+dx*5,v=y+dy*5,a=Math.floor(u),b=Math.floor(v),fx=u-a,fy=v-b;
    rays[at(a,b)]+=(1-fx)*(1-fy);
    rays[at(a+1,b)]+=fx*(1-fy);
    rays[at(a,b+1)]+=(1-fx)*fy;
    rays[at(a+1,b+1)]+=fx*fy;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=at(x,y);
    bytes[4*i+3]=32*rays[i]+8*(rays[at(x-1,y)]+rays[at(x+1,y)]+rays[at(x,y-1)]+rays[at(x,y+1)]);
  }
  const tex=new T.DataTexture(new Uint8Array(bytes.buffer),n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}

// A visual wake follows the animated feet, independently of the hunter's trail.
function footWaves(){
  const rings=Array.from({length:3},()=>new T.Vector4(0,0,-1,0));
  const pos=V();
  let actor,previous;
  return {rings,update(t,motion,hero){
    const step=Math.floor(motion.phase/Math.PI);
    if(actor!==motion){
      actor=motion;previous=step;
      for(const ring of rings)ring.w=0;
    }
    if(previous===step)return;
    previous=step;
    const foot=hero.getObjectByName(step%2?"FootL":"FootR");
    if(foot){
      foot.getWorldPosition(pos);
      rings[step%rings.length].set(pos.x,pos.z,t,motion.gait*(.54+.46*motion.run)*(1.-.6*motion.low));
    }
  }};
}
const wake=footWaves();

function puddles(flow){
  const mirror=new T.PerspectiveCamera();
  const target=new T.WebGLRenderTarget(1,1,{type:renderType});
  const time={value:0},projection={value:new T.Matrix4()};
  function wetStone(material,floor){
    material.customProgramCacheKey=()=>floor?"wet-paving":"wet-wall";
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{waterTime:time,flowMap:{value:flow}});
      if(floor)Object.assign(shader.uniforms,{mirrorMap:{value:target.texture},mirrorMatrix:projection,
        ripples:{value:wake.rings}});
      shader.vertexShader="varying vec3 stonePos;\n"+shader.vertexShader.replace("#include <project_vertex>",`
        #include <project_vertex>
        vec4 stoneWorld = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          stoneWorld = instanceMatrix * stoneWorld;
        #endif
        stonePos = (modelMatrix * stoneWorld).xyz;
      `);
      shader.fragmentShader=`
        varying vec3 stonePos;
        uniform float waterTime;
        uniform sampler2D flowMap;
        ${floor?"uniform mat4 mirrorMatrix; uniform sampler2D mirrorMap; uniform vec4 ripples[3];":""}
      `+shader.fragmentShader.replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        vec2 plane = stonePos.xz;
        float basin = texture2D(flowMap, plane*.078-vec2(.1,.05)).r
                    + .23*(texture2D(flowMap, plane*.38).r-.5);
        float wet = smoothstep(.34, .54, basin) * (1.-smoothstep(.0, 1.3, stonePos.y));
        float pool = smoothstep(.522, .562, basin);
        vec2 drift = vec2(.021, -.048)*waterTime;
        vec2 bed = plane + stonePos.y*vec2(.65, .71);
        vec3 first = texture2D(flowMap, bed*.235+drift).gba;
        vec3 second = texture2D(flowMap, bed.yx*.32-drift*.73+first.xy*.027).gba;
        vec2 slope = (first.xy + second.yx - 1.);
        float caustic = max(0., first.z+second.z-.58);
        diffuseColor.rgb *= 1.-.42*wet;
        roughnessFactor *= 1.-.28*wet;
        ${floor?"roughnessFactor = mix(roughnessFactor, .136, pool);":""}
      `).replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        ${floor?`
          for(int i=0;i<3;i++){
            float age=waterTime-ripples[i].z;
            if(age>=0. && age<.65){
              vec2 d=plane-ripples[i].xy;
              float r=length(d), wave=r-.91*age;
              float envelope=max(0.,1.-abs(wave)*6.)*(1.-age/.65);
              slope+=d/max(.035,r)*sin(52.*wave)*envelope*ripples[i].w*1.35;
            }
          }
          vec3 surface = normalize(vec3(slope.x*.045, 1., slope.y*.045));
          normal = normalize(mix(normal, mat3(viewMatrix)*surface, pool));
        `:""}
      `).replace("#include <opaque_fragment>",`
        // Modulate only the direct light that made it through the shadow maps.
        outgoingLight += reflectedLight.directDiffuse * vec3(.36,.58,.72)
                         * caustic * (wet+pool) * (1.-smoothstep(.0, 1.23, stonePos.y));
        ${floor?`
          vec4 projected = mirrorMatrix * vec4(stonePos,1.);
          vec2 uvMirror = projected.xy / projected.w * .5 + .5;
          uvMirror += slope*.0105 / max(1., projected.w*.17);
          vec3 reflection = texture2D(mirrorMap, clamp(uvMirror, .002, .998)).rgb;
          float glance = 1.-saturate(dot(geometryViewDir,normal));
          float reflectance = .15 + .81*pow(glance,3.3);
          float coverage = pool * (1.-smoothstep(15.,29.,projected.w));
          outgoingLight = mix(outgoingLight, reflection, coverage*reflectance);
        `:""}
        #include <opaque_fragment>
      `);
    };
  }
  wetStone(ground.material,true);
  wetStone(brick,false);

  return (t,size)=>{
    time.value=t;
    // Reflect the view about y=0, preserving a right-handed camera and the
    // asymmetric intro frustum. All reflecting geometry lies in the same plane.
    const {x,y,z,w}=camera.quaternion;
    mirror.quaternion.set(-x,y,-z,w);
    mirror.position.copy(camera.position);mirror.position.y*=-1;
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrix.elements[9]*=-1;
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    mirror.updateMatrixWorld();
    projection.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    if(camera.rotation.x>camera.fov*Math.PI/360)return;
    target.setSize(Math.ceil(size.x*.45),Math.ceil(size.y*.45));
    ground.visible=false;
    sky.position.copy(mirror.position);
    renderer.setRenderTarget(target);renderer.render(scene,mirror);
    sky.position.copy(camera.position);
    ground.visible=true;
  };
}
