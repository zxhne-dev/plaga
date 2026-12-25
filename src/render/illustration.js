"use strict";
// Atmospheric lighting and contact shadows share the main camera's depth buffer.
const atmosphereShader=`
  #include <common>
  #include <packing>
  #ifndef USE_SHADOWMAP
    #define USE_SHADOWMAP
  #endif
  #include <shadowmap_pars_fragment>
  varying vec2 coord;
  uniform sampler2D depthMap, flowMap, moonDepth, lampDepth;
  uniform vec3 lampClip;
  uniform mat4 unproject, viewToWorld, moonMatrix;
  uniform vec3 lampPos[2], lampPower[2];
  uniform vec2 texel;
  uniform float seconds, moon;
  // Neighbouring rays can terminate at quite different depths.
  #if __VERSION__ >= 300
    #define sampleField(tex,uv) textureLod(tex,uv,0.)
  #elif defined(GL_EXT_shader_texture_lod)
    #define sampleField(tex,uv) texture2DLodEXT(tex,uv,0.)
  #else
    #define sampleField(tex,uv) texture2D(tex,uv)
  #endif
  vec3 positionAt(vec2 uv) {
    vec4 pos = unproject * vec4(uv*2.-1., sampleField(depthMap,uv).r*2.-1., 1.);
    return pos.xyz / pos.w;
  }
  vec3 tangentAt(vec3 pos, vec2 stepUV) {
    vec3 a = positionAt(coord+stepUV)-pos, b = pos-positionAt(coord-stepUV);
    return abs(a.z)<abs(b.z)?a:b;
  }
  // Estimate the visible hemisphere from a spiral of depth samples. Reconstruct
  // geometric normals with the nearer neighbour on each axis at silhouettes.
  float occlusion(vec3 pos, float jitter) {
    if (pos.z < -24.) return 1.;
    vec3 dx = tangentAt(pos,vec2(texel.x,0.));
    vec3 dy = tangentAt(pos,vec2(0.,texel.y));
    vec3 n = cross(dx,dy);
    n *= inversesqrt(max(dot(n,n),1.e-16));
    float angle = jitter*6.2831853;
    vec2 dir = vec2(cos(angle),sin(angle));
    vec2 radius = .36 / (max(1.,-pos.z)*vec2(unproject[0][0],unproject[1][1]));
    float sum = 0.;
    for(int i=0;i<12;i++){
      float r = (float(i)+.7)/12.;
      vec2 uv = coord + dir * radius * (r*r*.87+.13*r);
      vec3 delta = positionAt(uv)-pos;
      float d2 = dot(delta,delta);
      float horizon = max(0.,dot(n,delta)-.012)*inversesqrt(d2+.0002);
      sum += horizon * max(0.,1.-d2*1.93);
      dir = mat2(-.73737,.67549,-.67549,-.73737)*dir;
    }
    return 1.-min(.63,sum*.23)*(1.-smoothstep(14.,24.,-pos.z));
  }
  vec3 localLight(vec3 p,vec3 source,vec3 power) {
    vec3 d = source-p;
    float d2 = dot(d,d);
    return power * max(0.,1.-d2*.04)/(.62+d2);
  }
  // Reuse Three's cube atlas to block shafts from the nearest lamp at corners.
  float lampVisibility(vec3 p) {
    vec3 d = p-lampPos[0];
    float r = length(d);
    if(r < lampClip.x || r > 5.)return 1.;
    vec2 uv = cubeToUV(d,lampClip.z);
    float limit = unpackRGBAToDepth(sampleField(lampDepth,uv));
    return step(r-.035,mix(lampClip.x,lampClip.y,limit));
  }
  void main(){
    float jitter = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 pos = positionAt(coord);
    float ao = occlusion(pos,jitter);
    vec3 origin = viewToWorld[3].xyz;
    vec3 ray = mat3(viewToWorld)*normalize(pos);
    float lengthM = min(length(pos),36.);
    float stepM = lengthM/14.;
    vec3 delta = ray * stepM;
    vec3 p = origin + delta*(.22+.56*jitter);
    vec3 lunar = (moonMatrix*vec4(p,1.)).xyz;
    vec3 lunarStep = mat3(moonMatrix)*delta;
    vec2 wind = vec2(.007,-.004)*seconds;
    vec3 scatter = vec3(0.);
    float transmission = 1.;
    for(int i=0;i<14;i++){
      float clouds = sampleField(flowMap, p.xz*.047 + p.y*.019 + wind).r;
      float mist = max(0.,1.-p.y*.6)*smoothstep(.26,.73,clouds);
      float density = (.016+.012*clouds+.135*mist)*exp(-max(0.,p.y-3.)*.52);
      float light = step(lunar.z-.0004,unpackRGBAToDepth(sampleField(moonDepth,lunar.xy)));
      vec3 source = vec3(.034,.079,.139)+moon*(.14+.86*light)*vec3(.066,.119,.175);
      source += lampVisibility(p)*localLight(p,lampPos[0],lampPower[0])+localLight(p,lampPos[1],lampPower[1]);
      float opacity = 1.-exp(-density*stepM);
      scatter += transmission*opacity*source;
      transmission *= 1.-opacity;
      p += delta;
      lunar += lunarStep;
    }
    gl_FragColor = vec4(scatter,transmission*ao);
  }
`;

function nightRenderer(){
  const flow=flowTexture(),reflect=puddles(flow);
  const size=new T.Vector2(),texel=new T.Vector2();
  const depth=depthSupported?new T.DepthTexture(1,1):null;
  const target=new T.WebGLRenderTarget(1,1,{depthTexture:depth,type:renderType,
    samples:webgl2?Math.min(2,renderer.capabilities.maxSamples):0});
  const screen=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const triangle=new T.BufferGeometry();
  triangle.setAttribute("position",new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const plane=new T.Mesh(triangle);plane.frustumCulled=false;screen.add(plane);
  const buffer=()=>new T.WebGLRenderTarget(1,1,{type:renderType,depthBuffer:false});
  function pass(fragmentShader,values){
    const uniforms={};
    for(const [name,value] of Object.entries(values))uniforms[name]={value};
    return new T.ShaderMaterial({
      depthTest:false,depthWrite:false,uniforms,
      vertexShader:`varying vec2 coord;
        void main(){coord=position.xy*.5+.5;gl_Position=vec4(position,1.);}`,
      fragmentShader
    });
  }
  function draw(material,out){
    plane.material=material;renderer.setRenderTarget(out);renderer.render(screen,lens);
  }
  const medium=buffer();
  const power=[new T.Color(),new T.Color()];
  const lamp=lights[0].shadow;
  const atmosphere=pass(atmosphereShader,{
    depthMap:depth,flowMap:flow,moonDepth:null,moonMatrix:moonLight.shadow.matrix,
    lampDepth:null,lampClip:V(lamp.camera.near,lamp.camera.far,.5/lamp.mapSize.y),
    moon:0,seconds:0,texel,unproject:camera.projectionMatrixInverse,viewToWorld:camera.matrixWorld,
    lampPos:lights.slice(0,2).map(o=>o.position),lampPower:power
  });
  atmosphere.extensions.shaderTextureLOD=true;
  // A soft luminance knee keeps linear HDR values for flames, dust and moonlight.
  // Blur in a pyramid so wide haloes don't need a full-resolution kernel.
  const scales=Array.from({length:5},buffer),blurred=scales.slice(1).map(buffer);
  const down=pass(`
    varying vec2 coord;
    uniform sampler2D source;
    uniform vec2 offset;
    uniform float threshold;
    void main(){
      vec2 d=offset, e=vec2(d.x,-d.y);
      vec3 c=texture2D(source,coord).rgb*4.
        + texture2D(source,coord+d).rgb + texture2D(source,coord-d).rgb
        + texture2D(source,coord+e).rgb + texture2D(source,coord-e).rgb;
      c *= .125;
      float peak=max(max(c.r,c.g),c.b);
      gl_FragColor=vec4(min(c,vec3(12.))*smoothstep(threshold*.54,threshold+.0001,peak),1.);
    }
  `,{source:null,offset:new T.Vector2(),threshold:0});
  const up=pass(`
    varying vec2 coord;
    uniform sampler2D wide,detail;
    uniform vec2 offset;
    void main(){
      vec2 d=offset,e=vec2(d.x,-d.y);
      vec3 c=texture2D(wide,coord+d).rgb+texture2D(wide,coord-d).rgb
            +texture2D(wide,coord+e).rgb+texture2D(wide,coord-e).rgb;
      gl_FragColor=vec4(texture2D(detail,coord).rgb+.21*c,1.);
    }
  `,{wide:null,detail:null,offset:new T.Vector2()});
  function bloom(){
    let src=target;
    for(const dest of scales){
      dest.setSize(Math.ceil(src.width/2),Math.ceil(src.height/2));
      down.uniforms.source.value=src.texture;
      down.uniforms.offset.value.set(1/src.width,1/src.height);
      down.uniforms.threshold.value=src===target?(renderType===T.HalfFloatType?1.12:.84):0;
      draw(down,dest);src=dest;
    }
    for(let i=blurred.length-1;i>=0;i--){
      const detail=scales[i],dest=blurred[i];
      dest.setSize(detail.width,detail.height);
      up.uniforms.wide.value=src.texture;up.uniforms.detail.value=detail.texture;
      up.uniforms.offset.value.set(.57/src.width,.57/src.height);
      draw(up,dest);src=dest;
    }
  }
  const composite=pass(`
    varying vec2 coord;
    uniform sampler2D sceneMap,mediumMap,glowMap;
    uniform vec2 texel;
    // Narrow, high-contrast specular details can fit inside a single pixel even
    // with MSAA. Only soften the outliers, preserving the relief of the stone.
    vec3 resolveLight(){
      vec2 h=vec2(texel.x,0.),v=vec2(0.,texel.y);
      vec3 center=texture2D(sceneMap,coord).rgb;
      vec3 avg=.25*(texture2D(sceneMap,coord+h).rgb+texture2D(sceneMap,coord-h).rgb
                  +texture2D(sceneMap,coord+v).rgb+texture2D(sceneMap,coord-v).rgb);
      float contrast=length((center-avg)/(.08+max(center,avg)));
      return mix(center,avg,.41*smoothstep(.16,.76,contrast));
    }
    void main(){
      vec4 fog=${depthSupported?"texture2D(mediumMap,coord)":"vec4(0.,0.,0.,1.)"};
      vec3 light=resolveLight()*fog.a + fog.rgb;
      light += texture2D(glowMap,coord).rgb*.128;
      vec2 v=coord-.5;
      light *= 1.-.54*dot(v,v);
      gl_FragColor=vec4(light,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,{sceneMap:target.texture,mediumMap:medium.texture,glowMap:blurred[0].texture,texel});
  // Both cameras see the same lights and casters. Refresh their maps just once.
  renderer.shadowMap.autoUpdate=false;
  return t=>{
    renderer.getDrawingBufferSize(size);
    texel.set(1/size.x,1/size.y);
    target.setSize(size.x,size.y);
    renderer.shadowMap.needsUpdate=true;
    reflect(t,size);
    renderer.setRenderTarget(target);renderer.render(scene,camera);
    if(depthSupported){
      medium.setSize(Math.ceil(size.x/2),Math.ceil(size.y/2));
      const u=atmosphere.uniforms;
      u.moonDepth.value=moonLight.shadow.map.texture;
      u.lampDepth.value=lamp.map?.texture??null;
      u.moon.value=moonLight.intensity*.5;
      u.seconds.value=t;
      power.forEach((v,i)=>v.copy(lights[i].color).multiplyScalar(lights[i].intensity*.031));
      draw(atmosphere,medium);
    }
    bloom();
    draw(composite,null);
  };
}
const drawIllustration=nightRenderer();
