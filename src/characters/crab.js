"use strict";
// Use the smooth silhouette for Fresnel, leaving fabric normals to the PBR lobes.
function characterRim(shader){
  shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
    float edge = 1.0 - saturate(dot(nonPerturbedNormal, geometryViewDir));
    vec3 skyRim = irradiance * vec3(0.29, 0.35, 0.46);
    float width = fwidth(edge);
    outgoingLight += skyRim * edge * edge * edge * (1.-.8*smoothstep(.12,.58,width));
    // Let sky fill reveal some local colour even in a deep cast shadow.
    outgoingLight += material.diffuseColor * dot(irradiance, vec3(0.04, 0.12, 0.03));
    #include <opaque_fragment>`);
}

// Reader for the uncompressed, rigid, indexed meshes exported by art/crab/build.py.
function readCrab(bytes,T){
  const view=new DataView(bytes),u32=i=>view.getUint32(i,true);
  if(u32(0)!==0x46546c67||u32(4)!==2||u32(8)!==bytes.byteLength)throw Error("Invalid GLB");
  const gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,u32(12))));
  const start=28+u32(12);
  function attribute(id){
    const a=gltf.accessors[id],v=gltf.bufferViews[a.bufferView];
    const Type={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    const size={VEC2:2,VEC3:3,SCALAR:1}[a.type];
    if(!Type||!size||v.byteStride)throw Error("Unsupported crab buffer layout");
    return new T.BufferAttribute(new Type(bytes,start+(v.byteOffset||0)+(a.byteOffset||0),size*a.count),size);
  }
  const images=gltf.images.map(im=>{
    const v=gltf.bufferViews[im.bufferView];
    const url=URL.createObjectURL(new Blob([new Uint8Array(bytes,start+(v.byteOffset||0),v.byteLength)],{type:im.mimeType}));
    const release=()=>URL.revokeObjectURL(url);
    const map=new T.TextureLoader().load(url,release,undefined,release);
    map.flipY=false;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=4;
    return map;
  });
  const mats=gltf.materials.map(({pbrMetallicRoughness:p,name,normalTexture,extensions,doubleSided})=>{
    const color=new T.Color().fromArray(p.baseColorFactor||[1,1,1]);
    const map=p.baseColorTexture?images[gltf.textures[p.baseColorTexture.index].source]:null;
    if(map)map.colorSpace=T.SRGBColorSpace;
    const sheen=extensions?.KHR_materials_sheen;
    const Material=sheen?T.MeshPhysicalMaterial:T.MeshStandardMaterial;
    const m=new Material({name,color,map,roughness:p.roughnessFactor??1,metalness:p.metallicFactor??1,
      side:doubleSided?T.DoubleSide:T.FrontSide});
    m.onBeforeCompile=characterRim;
    if(normalTexture){
      m.normalMap=images[gltf.textures[normalTexture.index].source];
      m.normalScale.setScalar(normalTexture.scale??1);
    }
    if(sheen){
      m.sheen=1;
      m.sheenColor.fromArray(sheen.sheenColorFactor||[0,0,0]);
      m.sheenRoughness=sheen.sheenRoughnessFactor??.5;
    }
    return m;
  });
  const parts={};
  // The shell and garment surfaces already cover the seams, tiny joints and
  // highlights. Don't draw them again into each shadow face and the puddles.
  const details=new Set(["Nić","Bursztyn","Refleks","Wypustka","Sznurówki","Bieżnik",
    "Masa perłowa","Siatka","Kasztan2","Kasztan3"]);
  function build(id){
    const node=gltf.nodes[id],g=new T.Group();
    g.name=node.name;parts[g.name]=g;
    if(node.translation)g.position.fromArray(node.translation);
    if(node.rotation)g.quaternion.fromArray(node.rotation);
    if(node.scale)g.scale.fromArray(node.scale);
    for(const p of gltf.meshes[node.mesh].primitives){
      const geo=new T.BufferGeometry(),a=p.attributes;
      geo.setAttribute("position",attribute(a.POSITION));
      geo.setAttribute("normal",attribute(a.NORMAL));
      geo.setAttribute("uv",attribute(a.TEXCOORD_0));
      geo.setIndex(attribute(p.indices));
      const mesh=new T.Mesh(geo,mats[p.material]);
      const fine=details.has(mesh.material.name)||
        (node.name.startsWith("Spur")&&!/^(Pancerz|Róg)/.test(mesh.material.name));
      mesh.castShadow=!fine;mesh.receiveShadow=true;
      if(fine)mesh.layers.set(1);
      g.add(mesh);
    }
    for(const child of node.children||[])g.add(build(child));
    return g;
  }
  const rig=build(gltf.scenes[gltf.scene||0].nodes[0]);
  return {rig,parts};
}
function loadCrab(){
  if(location.protocol!=="file:")return fetch("assets/crab/Krab.glb").then(r=>{
    if(!r.ok)throw Error("Krab.glb HTTP "+r.status);
    return r.arrayBuffer();
  });
  // Browsers restrict fetch(file://). Decode the byte-identical offline bundle.
  return new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="assets/crab/offline.js";
    script.onerror=reject;
    script.onload=()=>{
      const binary=atob(window.crabGLB);
      delete window.crabGLB;
      const data=new Uint8Array(binary.length);
      for(let i=0;i<data.length;i++)data[i]=binary.charCodeAt(i);
      resolve(data.buffer);
    };
    document.head.appendChild(script);
  });
}
