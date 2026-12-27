import * as T from 'three';
import {sunPosition} from './sunset.js?v=4';

// Seamless, precomputed octaves. Shading the cloud banks needs only two
// filtered texture samples per fragment in each eye.
function weatherMap(seed) {
  const w=512, samples=new Float32Array(w*w);
  function rnd(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const ease=t=>t*t*(3-2*t);
  for(let n=4, weight=.49;n<=512;n*=2,weight*=.58){
    const field=Float32Array.from({length:n*n},rnd);
    for(let y=0;y<w;y++){
      const v=y*n/w, row=Math.floor(v)*n, next=(row+n)%(n*n), k=ease(v%1);
      for(let x=0;x<w;x++){
        const u=x*n/w, a=Math.floor(u), b=(a+1)%n, s=ease(u%1);
        const f=field[row+a]*(1-s)+field[row+b]*s;
        const g=field[next+a]*(1-s)+field[next+b]*s;
        samples[y*w+x]+=weight*(f+(g-f)*k);
      }
    }
  }
  const tex=new T.DataTexture(Uint8Array.from(samples,c=>Math.min(255,c*228)),w,w,T.RedFormat);
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.magFilter=T.LinearFilter;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.generateMipmaps=tex.needsUpdate=true;
  return tex;
}

function atmosphere(scene,state,id) {
  const material=new T.ShaderMaterial({
    uniforms:{
      cloudMap:{value:weatherMap(id==='harpa'?8156:id==='rainbow'?5102:7493)},
      cover:{value:id==='harpa'?.465:id==='rainbow'?.565:.52},
      sun:{value:state.direction},light:{value:1},haze:{value:scene.fog.color}
    },
    side:T.BackSide, depthWrite:false,
    vertexShader:`varying vec3 dir;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        dir=world.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`varying vec3 dir;
      uniform vec3 sun,haze;
      uniform float light,cover;
      uniform sampler2D cloudMap;
      void main(){
        vec3 d=normalize(dir);
        float y=max(d.y,0.);
        float k=clamp(dot(d,sun),0.,1.);
        float west=pow(max(0.,dot(normalize(d.xz+vec2(.00001)),normalize(sun.xz))),5.);
        vec3 orange=mix(vec3(1.0,.675,.38),vec3(1.,.28,.09),1.-light);
        vec3 rim=mix(haze,orange,west*(1.-smoothstep(.0,.47,sun.y))*.9);
        vec3 zenith=mix(vec3(.032,.044,.108),vec3(.058,.214,.487),light);
        vec3 sky=mix(rim,zenith,1.-exp(-y*4.2));
        vec2 uv=.22*d.xz/(.085+y);
        uv.y*=1.35;
        float f=texture2D(cloudMap,uv).r;
        float g=texture2D(cloudMap,uv+.012*sun.xz).r;
        float density=smoothstep(cover-.045,cover+.175,f)*smoothstep(.006,.165,y);
        float silver=clamp(.77+.61*(cover-f)+1.65*(f-g),.16,1.);
        vec3 low=mix(vec3(.095,.082,.143),vec3(.39,.52,.658),light);
        vec3 high=mix(mix(vec3(.62,.285,.219),orange,west),vec3(1.,.971,.925),light);
        sky=mix(sky,mix(low,high,silver),density*.94);
        vec3 beam=mix(orange,vec3(1.,.913,.708),light);
        sky+=beam*(.22*pow(k,6.)+.37*pow(k,64.)+.85*pow(k,798.)+4.*smoothstep(.999982,.999995,k))*(1.-.7*density);
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`
  });
  const dome=new T.Mesh(new T.SphereGeometry(560,48,24),material);
  dome.name='Northern sky';
  dome.renderOrder=5;
  scene.add(dome);
  return material.uniforms;
}

export function northernLight(scene,renderer,id,site){
  const state={direction:new T.Vector3(),hour:0,daylight:1,warmth:0};
  scene.fog=new T.Fog(0xcedeec,130,420);
  const sky=atmosphere(scene,state,id);
  const sun=new T.DirectionalLight(), ambient=new T.HemisphereLight();
  scene.add(ambient,sun,sun.target);
  const r=id==='rainbow'?38:35;
  sun.target.position.set(0,id==='rainbow'?0:id==='harpa'?5:8,id==='fjordenhus'?5:0);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-r,right:r,bottom:-r,top:r,near:1,far:150});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.bias=-.00013;
  sun.shadow.normalBias=.021;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const duskSky=new T.Color(0xa5b7e5), duskFloor=new T.Color(0x9d89a0);
  const warm=new T.Color(0xffc37d), ember=new T.Color(0xff773c), rose=new T.Color(0xe4b1a5);
  let shadowHour=-1;
  return (hour,force)=>{
    // Keep the same artistic clock across the tour so a paused sunset can
    // be compared directly from one building to the next.
    const y=sunPosition(hour,state.direction).y;
    state.hour=hour;
    state.warmth=1-T.MathUtils.smoothstep(y,.04,.91);
    state.daylight=T.MathUtils.smoothstep(y,0,.265);
    const dusk=1-state.daylight;
    sky.light.value=state.daylight;
    scene.fog.color.set(0xcedeec).lerp(rose,dusk);
    sun.color.set(0xfff8eb).lerp(warm,state.warmth).lerp(ember,dusk);
    sun.intensity=.1+3.35*state.daylight;
    ambient.intensity=.56+.64*state.daylight;
    ambient.color.set(0xe0edff).lerp(duskSky,dusk);
    ambient.groundColor.set(0xdfcfbe).lerp(duskFloor,dusk);
    if(force || Math.abs(hour-shadowHour)>=.001){
      sun.position.copy(state.direction).multiplyScalar(74).add(sun.target.position);
      renderer.shadowMap.needsUpdate=true;
      shadowHour=hour;
    }
    site.setSun?.(state);
  };
}
