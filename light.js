import * as T from 'three';
import {sunPosition} from './sunset.js?v=4';

const {smoothstep}=T.MathUtils;

// Project the panes and the frame into a plane facing the sun. This stays
// well-conditioned at the horizon, even for rays parallel to the path.
// The GPU multiplies the filters where light crosses more than one pane.
function solarFilter(renderer){
  const map=new T.WebGLRenderTarget(1536,1536,{
    depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  const screen=new T.Scene(),camera=new T.Camera();
  const u=new T.Vector3(),v=new T.Vector3();
  const clearColor=new T.Color();
  screen.background=new T.Color(0xffffff);
  function layer(geometry,glass){
    const mat=new T.ShaderMaterial({
      uniforms:{axisU:{value:u},axisV:{value:v}},
      depthTest:false,depthWrite:false,side:T.DoubleSide,
      blending:T.CustomBlending,blendSrc:T.DstColorFactor,blendDst:T.ZeroFactor,
      vertexShader:`attribute vec3 tint;
      uniform vec3 axisU,axisV;
      varying vec3 pigment;
      void main(){
        vec3 p=position-vec3(0.,1.1,0.);
        gl_Position=vec4(dot(p,axisU),dot(p,axisV),0.,1.);
        pigment=${glass?'tint':'vec3(.025)'};
      }`,
      fragmentShader:`varying vec3 pigment;
      void main(){gl_FragColor=vec4(pigment,1.);}`
    });
    const m=new T.Mesh(geometry,mat);
    m.frustumCulled=false;
    screen.add(m);
  }
  function paint(roof,sun){
    if (!screen.children.length){
      layer(roof.glass.geometry,true);
      roof.frame.traverse(part=>{if(part.isMesh)layer(part.geometry,false)});
    }
    u.set(sun.z,0,-sun.x).normalize().multiplyScalar(1/8);
    v.crossVectors(u,sun).normalize().multiplyScalar(1/8);
    // Render one filter shared between eyes. Restore the headset's current
    // framebuffer, including when the session uses a WebXR projection layer.
    const previous=renderer.getRenderTarget(),xr=renderer.xr.enabled;
    const pending=renderer.shadowMap.needsUpdate;
    const alpha=renderer.getClearAlpha();
    renderer.getClearColor(clearColor);
    try{
      renderer.xr.enabled=false;
      renderer.shadowMap.needsUpdate=false;
      renderer.setRenderTarget(map);
      renderer.render(screen,camera);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setClearColor(clearColor,alpha);
      renderer.shadowMap.needsUpdate=pending;
      renderer.xr.enabled=xr;
    }
  }
  return {paint,u,v,texture:map.texture,dispose(){
    screen.children.forEach(layer=>layer.material.dispose());
    map.dispose();
  }};
}

export function daylight(scene,renderer) {
  const sun=new T.DirectionalLight(0xfff0d8,2.4);
  const skyFill=new T.HemisphereLight(0xfffaff,0xe2bea1,1.13);
  scene.add(skyFill,sun,sun.target);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:1,far:65});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.011;
  sun.shadow.bias=-.00019;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.radius=2;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;

  const filter=solarFilter(renderer);
  const direction=new T.Vector3(), tint=new T.Color();
  const filtration={value:1},outdoor=new T.Color(1,1,1);
  function glazing(material) {
    material.onBeforeCompile=s=>{
      s.uniforms.uCanopy={value:filter.texture};
      s.uniforms.uAxis={value:filter.u};
      s.uniforms.vAxis={value:filter.v};
      s.uniforms.filtration=filtration;
      s.vertexShader='varying vec2 paneUv; varying vec3 pavilionXYZ;\n'+s.vertexShader.replace('#include <project_vertex>',`
        vec4 pWorld=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        pWorld=instanceMatrix*pWorld;
        #endif
        pavilionXYZ=(modelMatrix*pWorld).xyz;
        vec3 p=pavilionXYZ-vec3(0.,1.1,0.);
        paneUv=vec2(dot(p,uAxis),dot(p,vAxis))*.5+.5;
        #include <project_vertex>`);
      s.vertexShader='uniform vec3 uAxis,vAxis;\n'+s.vertexShader;
      s.fragmentShader='uniform sampler2D uCanopy; uniform float filtration; varying vec2 paneUv; varying vec3 pavilionXYZ;\n'+s.fragmentShader.replace(
        '#include <lights_fragment_end>',`#include <lights_fragment_end>
        vec3 trans=texture2D(uCanopy,paneUv,.7).rgb;
        float covered=1.-smoothstep(.48,.499,max(abs(paneUv.x-.5),abs(paneUv.y-.5)));
        vec3 glaze=mix(vec3(1.),trans,covered);
        reflectedLight.directDiffuse*=glaze;
        reflectedLight.directSpecular*=glaze;
        reflectedLight.indirectDiffuse*=mix(vec3(1.),glaze,.45*filtration);
        `);
    };
    return material;
  }

  const gold=new T.Color(0xffd09b),ember=new T.Color(0xff7844);
  const honey=new T.Color(0xffe1c5),blue=new T.Color(0xa9b8ef);
  const reflected=new T.Color(0xef9974),cool=new T.Color(0x6a586b);
  const late=new T.Color(0xffdfa9),twilight=new T.Color(0x8181a7);
  const haze=new T.Color(0xb78c92);
  let lastGlass=-Infinity,lastShadow=-Infinity;
  function set(hour,roof,force=true){
    sunPosition(hour,direction);
    const y=direction.y;
    const warm=1-smoothstep(y,.20,.84),dusk=1-smoothstep(y,.01,.35);
    const duskBlue=1-smoothstep(y,0,.18);
    const lightLevel=smoothstep(y,-.018,.14);
    tint.set(0xfff7e6).lerp(gold,warm).lerp(ember,dusk);
    sun.color.copy(tint);
    sun.intensity=(3.57+warm*.79)*lightLevel;
    skyFill.color.set(0xe6efff).lerp(honey,warm*.54).lerp(blue,duskBlue);
    skyFill.groundColor.set(0xe2bea1).lerp(reflected,dusk*.74).lerp(cool,duskBlue);
    skyFill.intensity=.98-.15*warm-.46*duskBlue;
    outdoor.setRGB(1,1,1).lerp(late,warm*.51).lerp(twilight,duskBlue*.87)
      .multiplyScalar(1-.13*warm-.47*dusk);
    scene.fog?.color.set(0xe7e3cd).lerp(haze,dusk);
    filtration.value=lightLevel;
    roof.updateSun(direction,1-.61*duskBlue);
    // At 18x time the sun advances 0.075 degrees per second. Refresh only
    // after perceptible motion, staggering the two offscreen passes in VR.
    const paint=force || Math.abs(hour-lastGlass)>=.00035;
    if(paint){
      filter.paint(roof,direction);
      lastGlass=hour;
    }
    if(force || ((!paint || Math.abs(hour-lastShadow)>=.0016) && Math.abs(hour-lastShadow)>=.001)){
      sun.position.copy(direction).multiplyScalar(29);
      renderer.shadowMap.needsUpdate=true;
      lastShadow=hour;
    }
  }
  return {glazing,set,direction,tint,outdoor,dispose:filter.dispose};
}

export function landscape(scene,light,textures) {
  const m=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{viewMap:{value:textures.valley},sun:{value:light.direction},glow:{value:light.tint}},
    vertexShader:`varying vec3 bearing;
      void main(){bearing=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 bearing; uniform sampler2D viewMap;uniform vec3 sun,glow;
    void main(){
      vec3 d=normalize(bearing);
      float az=atan(d.x,d.z);
      float u=.5+.5*asin(sin(az*1.5))*.63661977;
      float v=.516+asin(d.y)*2.06;
      vec3 pano=texture2D(viewMap, vec2(u,clamp(v,.002,.993))).rgb;
      vec3 high=mix(vec3(.236,.519,.905),vec3(.063,.22,.51),smoothstep(.145,.93,d.y));
      vec3 sky=mix(pano,high,smoothstep(.788,1.,v));
      float k=clamp(dot(d,sun),0.,1.);
      float facing=max(0.,dot(normalize(d.xz+vec2(.000001)),normalize(sun.xz)));
      float amber=1.-smoothstep(.05,.46,sun.y);
      float dusk=1.-smoothstep(.0,.24,sun.y);
      float band=smoothstep(-.012,.042,d.y);
      float western=pow(facing,4.);
      vec3 horizon=mix(vec3(.98,.62,.36),vec3(.93,.32,.18),dusk);
      vec3 upper=mix(vec3(.061,.17,.39),vec3(.018,.035,.113),dusk);
      vec3 afterglow=mix(vec3(.65,.34,.39),horizon,western);
      vec3 duskSky=mix(afterglow,upper,1.-exp(-max(d.y,0.)*4.7));
      vec3 hills=pano*mix(vec3(1.,.81,.58),vec3(.27,.24,.35),dusk);
      // Retain detail and gently color the existing panorama along the ridge.
      vec3 evening=mix(hills,duskSky*(.6+.7*pano),band);
      sky=mix(sky,evening,amber);
      sky+=vec3(.7,.52,.25)*western*max(.0,.42-d.y)*band;
      sky+=glow*(.20*pow(k,8.)+.49*pow(k,109.)+1.18*pow(k,1620.)+3.6*smoothstep(.999973,.999995,k));
      sky+=dusk*.21*vec3(1.,.19,.065)*exp(-abs(d.y-.017)*22.)*(.07+western);
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`
  });
  const dome=new T.Mesh(new T.SphereGeometry(135,64,30),m);
  dome.renderOrder=-8;scene.add(dome);
  const treeMat=new T.MeshBasicMaterial({map:textures.oak,alphaTest:.41,side:T.DoubleSide});
  treeMat.color=light.outdoor;
  const treeGeo=new T.PlaneGeometry(1,1);
  treeGeo.translate(0,.5,0);
  const trees=[
    [-14,-10,13],[-7,-15,8],[3,-20,8],[13,-13,13],[21,-9,8],
    [-24,-1,11],[-25,13,13],[-14,19,7],[19,15,4],[24,14,8],
    [28,0,14],[22,-17,11],[-24,-7,17],[-25,21,12],[-23,-18,12],
    [-10,-25,19],[3,-33,15],[23,-28,16],[15,-23,9]
  ];
  const mesh=new T.InstancedMesh(treeGeo,treeMat,trees.length);
  const tmp=new T.Object3D();
  trees.forEach(([x,z,size],i)=>{
    tmp.position.set(x,-.7-Math.max(0,Math.hypot(x,z)-13)*.25,z);
    tmp.scale.set((i%3?-1:1)*size,size*(.62+.08*Math.sin(i*12)),1);
    tmp.rotation.y=Math.atan2(-x,-z);
    tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);
    mesh.setColorAt(i,new T.Color().setScalar(.76+.12*Math.cos(i*27)));
  });
  mesh.castShadow=true;mesh.frustumCulled=false;scene.add(mesh);
  scene.fog=new T.FogExp2(0xe7e3cd,.012);
}
