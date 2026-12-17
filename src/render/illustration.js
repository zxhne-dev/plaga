"use strict";
function inkWash(){
  const target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:renderer.capabilities.isWebGL2?2:0});
  const screen=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const size=new T.Vector2();
  const pass=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{paint:{value:target.texture},depthMap:{value:target.depthTexture},
      size:{value:size},clip:{value:new T.Vector2(camera.near,camera.far)}},
    vertexShader:`varying vec2 coord;
    void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
    varying vec2 coord;
    uniform sampler2D paint,depthMap;
    uniform vec2 size,clip;
    float depthAt(vec2 p){
      float z=texture2D(depthMap,p).r;
      return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
    }
    vec3 rgb(vec2 p){
      return pow(texture2D(paint,p).rgb,vec3(.4545));
    }
    float lum(vec3 c){return dot(c,vec3(.26,.64,.10));}
    void main(){
      vec2 px=1./size;
      float distanceM=depthAt(coord);
      float sky=smoothstep(90.,130.,distanceM);
      float farMix=smoothstep(4.,29.,distanceM);
      vec2 p=coord;
      vec3 base=rgb(p);
      vec2 x=vec2(px.x,0.),y=vec2(0.,px.y);
      float width=clamp(size.y/620.,1.,2.);
      vec2 dx=x*width,dy=y*width;
      vec3 l=rgb(p-dx),r=rgb(p+dx),u=rgb(p+dy),d=rgb(p-dy);
      float jump=max(max(abs(depthAt(p-dx)-distanceM),abs(depthAt(p+dx)-distanceM)),
                     max(abs(depthAt(p-dy)-distanceM),abs(depthAt(p+dy)-distanceM)))/distanceM;
      float contour=smoothstep(.046,.16,jump);
      float stroke=smoothstep(.14,.43,max(length(l-r),length(u-d)));
      vec3 wash=mix(base,(l+r+u+d)*.25,.25);
      float value=lum(wash);
      float tone=value;
      float bands=.082+.095*smoothstep(.075,.143,tone)+.155*smoothstep(.185,.28,tone)
        +.19*smoothstep(.326,.44,tone)+.18*smoothstep(.52,.63,tone)+.25*smoothstep(.69,.85,tone);
      float lit=mix(tone,bands,.68);
      vec3 chroma=(wash-value)*1.27;
      vec3 cool=vec3(.052,.073,.164),warm=vec3(1.,.876,.676);
      vec3 color=mix(cool,warm,clamp((lit-.07)*1.07,0.,1.))+chroma;
      color+=vec3(.0,.062,.105)*smoothstep(.1,.45,tone);
      color=mix(color,wash,.17);
      color=mix(color,vec3(.59,.738,.811)+(value-.3)*.31,farMix*.83);
      vec3 heavens=mix(vec3(.085,.136,.286),vec3(.39,.55,.72),smoothstep(.17,.8,value));
      heavens+=.38*chroma+smoothstep(.75,.99,value)*.67;
      color=mix(color,heavens,sky);
      float ink=max(contour*.94,stroke*.56)*(1.-farMix*.9);
      color=mix(color,vec3(.026,.023,.079),ink);

      gl_FragColor=vec4(color,1.);
    }`
  });
  screen.add(new T.Mesh(new T.PlaneGeometry(2,2),pass));
  return ()=>{
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x,size.y);
    renderer.setRenderTarget(target);renderer.render(scene,camera);
    renderer.setRenderTarget(null);renderer.render(screen,lens);
  };
}
const drawIllustration=inkWash();
