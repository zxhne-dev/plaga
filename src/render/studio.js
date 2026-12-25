"use strict";
// Geometry stays in each Blender joint's local frame. Materials share shader
// programs, with individual pigment, roughness and alloy ramps from Cycles.
const studio=(()=>{
  const library=new Map(),surfaces=new Map();
  const focus={value:new T.Vector3()},mask={value:0};
  function bytes(s,Type){
    const raw=atob(s),a=new Uint8Array(raw.length);
    for(let i=0;i<a.length;i++)a[i]=raw.charCodeAt(i);
    return new Type(a.buffer);
  }
  function finish(m,name,kind){
    const d=studioData.materials[name];
    if(!d)return m;
    const player=kind==="player",animal=kind==="animal",baked=m.vertexColors;
    const previous=m.onBeforeCompile,priorKey=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>priorKey+"studio-"+kind;
    m.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      const [a,b]=d.rgb.map(c=>new T.Color().fromArray(c));
      if(baked){
        a.setRGB(.82,.77,.73);b.setRGB(1.16,1.21,1.23);
      }else if(player){
        // Keep UV-painted markings, modulate them around their original mean.
        const mid=a.clone().lerp(b,.5);
        for(const c of [a,b])for(const k of ["r","g","b"])c[k]=.45+.55*c[k]/Math.max(mid[k],.001);
      }
      Object.assign(shader.uniforms,{studioA:{value:a},studioB:{value:b},
        studioRM:{value:new T.Vector4(...d.rough,...d.metal)},
        studioFreq:{value:new T.Vector2(d.noise[0]||9,d.noise[1]||170)},focus,mask});
      shader.vertexShader="varying vec3 localP;\n"+shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\nlocalP=position;");
      shader.fragmentShader=`
        varying vec3 localP;
        uniform vec3 studioA,studioB,focus;
        uniform vec4 studioRM;
        uniform vec2 studioFreq;
        uniform float mask;
        float studioHash(vec3 p){
          p=fract(p*vec3(.1031,.103,.0973));
          p+=dot(p,p.yzx+33.33);
          return fract((p.x+p.y)*p.z);
        }
        float pigment(vec3 p){
          vec3 q=floor(p),u=fract(p);u=u*u*(3.-2.*u);
          vec3 d=vec3(1.,0.,0.);
          return mix(mix(mix(studioHash(q),studioHash(q+d.xyy),u.x),
                 mix(studioHash(q+d.yxy),studioHash(q+d.xxy),u.x),u.y),
                 mix(mix(studioHash(q+d.yyx),studioHash(q+d.xyx),u.x),
                 mix(studioHash(q+d.yxx),studioHash(q+1.),u.x),u.y),u.z);
        }
      `+shader.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        ${animal?`// Only dissolve tissue between the lens and the player's silhouette.
          float occlusion=1.-smoothstep(.36,.73,length((vViewPosition.xy/vViewPosition.z-focus.xy/focus.z)*focus.z*vec2(1.,.65)));
          if(vViewPosition.z<focus.z-.12 && mask*occlusion>fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))))discard;`:""}
        vec3 q=localP*studioFreq.x;
        float patchiness=.66*pigment(q)+.34*pigment(q*3.47);
        float micro=mix(pigment(localP*studioFreq.y),.5,smoothstep(.35,2.,length(fwidth(localP))*studioFreq.y));
        float patina=clamp(.5+(patchiness-.5)*1.45+(micro-.5)*.49,0.,1.);
        diffuseColor.rgb*=mix(studioA,studioB,patina);
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(studioRM.x,studioRM.y,clamp(micro+.35*(.5-patchiness),0.,1.));
      `).replace("#include <metalnessmap_fragment>",`
        #include <metalnessmap_fragment>
        metalnessFactor=mix(studioRM.z,studioRM.w,patina);
      `).replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        normal=normalize(normal+.29*(dFdx(micro)*normalize(dFdx(vViewPosition))+dFdy(micro)*normalize(dFdy(vViewPosition))));
      `);
    };
    return m;
  }
  function surface(name,animal,baked){
    if(surfaces.has(name))return surfaces.get(name);
    let m=new T.MeshStandardMaterial({name,vertexColors:baked});
    if(animal)m.onBeforeCompile=creatureSkin;
    finish(m,name,animal?"animal":"prop");
    if(name==="Mosiądz")m.emissive.setHex(0x080401);
    if(name==="Szkło")Object.assign(m,{transparent:true,opacity:.18,depthWrite:false,side:T.DoubleSide});
    if(name==="Żar")m=new T.MeshBasicMaterial({color:new T.Color(4,1.35,.24)});
    if(name==="Przedsionek"||name==="Meszek")m.side=T.DoubleSide;
    surfaces.set(name,m);
    return m;
  }
  function make(key,parent){
    const animal=["hand","face","arm"].includes(key);
    if(!library.has(key)){
      const model=new T.Group();
      for(const [name,[p,n,i,c]] of Object.entries(studioData.assets[key])){
        const g=new T.BufferGeometry();
        g.setAttribute("position",new T.BufferAttribute(Float32Array.from(bytes(p,Int16Array),v=>v/10000),3));
        g.setAttribute("normal",new T.BufferAttribute(Float32Array.from(bytes(n,Int8Array),v=>v/127),3));
        g.setIndex(new T.BufferAttribute(bytes(i,Uint16Array),1));
        if(c)g.setAttribute("color",new T.BufferAttribute(Float32Array.from(bytes(c,Uint8Array),v=>(v/255)**2),3));
        const o=new T.Mesh(g,surface(name,animal,!!c));o.name=name;
        o.castShadow=animal&&name!=="Meszek";o.receiveShadow=true;
        if(name==="Meszek"||["ClawR","Chest","Head"].includes(key))o.layers.set(1);
        model.add(o);
      }
      library.set(key,model);
    }
    const model=library.get(key).clone();model.name=key;parent.add(model);return model;
  }
  function outfit(parts){
    const seen=new Set();
    for(const g of Object.values(parts))for(const o of g.children){
      if(o.isMesh&&!seen.has(o.material)&&/^(Pancerz|Midnight|Indigo|Nubuk|Stawy|Róg)/.test(o.material.name)){
        seen.add(o.material);finish(o.material,o.material.name,"player");
      }
    }
    for(const key of ["Head","Chest","ClawR"])make(key,parts[key]);
  }
  function prepare(){
    for(const {g,l,fire} of fixtures)if(!l.torch){
      for(const c of [...g.children])if(c!==fire&&c.geometry!==shadeGeometry)g.remove(c);
      for(const c of [...fire.children])if(c.isMesh)fire.remove(c);
      make("lamp",g).scale.setScalar(1.24);
    }
    make("lock",gate).position.set(0,1.42,.12);
    const ornaments=[];
    for(const wall of wallTops)for(let j=0;j<4;j++){
      const a=j*Math.PI/2,x=Math.round(Math.sin(a)),z=Math.round(Math.cos(a));
      const i=Math.floor(wall.x/S),k=Math.floor(wall.z/S);
      if(!maze.open({x:i+x,y:k+z},false))continue;
      const entry=k===14&&j===0&&(i===8||i===10);
      if(!entry&&(i*7+k*3+j)%5!==0)continue;
      const o=make((i+k+j)%3===1?"lock":"ring",scene);
      o.position.set(wall.x+x*2.045,1.34,wall.z+z*2.045);o.rotation.y=a;
      ornaments.push(o);
    }
    return (hero,playing)=>{
      camera.updateMatrixWorld();
      focus.value.copy(hero.position);focus.value.y+=.99;
      focus.value.applyMatrix4(camera.matrixWorldInverse).negate();
      mask.value=playing&&hero.visible&&focus.value.z>.25?.89:0;
      for(const o of ornaments)o.visible=o.position.distanceToSquared(camera.position)<225;
    };
  }
  return {make,outfit,prepare};
})();
