import * as T from 'three';

const clamp=T.MathUtils.clamp;
const extent=13;
export function daylight(scene,renderer) {
  const sun=new T.DirectionalLight(0xfff0d8,2.4);
  const skyFill=new T.HemisphereLight(0xfffaff,0xe2bea1,1.13);
  scene.add(skyFill,sun,sun.target);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:1,far:60});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.011;
  sun.shadow.bias=-.00019;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.radius=2;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const projector=document.createElement('canvas');
  projector.width=projector.height=2048;
  const ctx=projector.getContext('2d',{alpha:false});
  const transmission=new T.CanvasTexture(projector);
  transmission.flipY=false;
  transmission.anisotropy=4;
  const slope=new T.Vector2(), direction=new T.Vector3(), tint=new T.Color();
  // Light-space projection uses the actual glass triangles. The same projection hits
  // ground, retaining walls, textiles, and timber at their respective world heights.
  function glazing(material) {
    material.onBeforeCompile=s=>{
      s.uniforms.uCanopy={value:transmission};
      s.uniforms.uSlope={value:slope};
      s.vertexShader='varying vec3 pavilionXYZ;\n'+s.vertexShader.replace('#include <project_vertex>',`
        vec4 pWorld=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        pWorld=instanceMatrix*pWorld;
        #endif
        pavilionXYZ=(modelMatrix*pWorld).xyz;
        #include <project_vertex>`);
      s.fragmentShader='uniform sampler2D uCanopy; uniform vec2 uSlope; varying vec3 pavilionXYZ;\n'+s.fragmentShader.replace(
        '#include <lights_fragment_end>',`#include <lights_fragment_end>
        vec2 lightUv=(pavilionXYZ.xz-uSlope*pavilionXYZ.y)/26.+.5;
        vec3 trans=texture2D(uCanopy,lightUv).rgb;
        float covered=1.-smoothstep(.488,.499,max(abs(lightUv.x-.5),abs(lightUv.y-.5)));
        vec3 glaze=mix(vec3(1.),trans,covered);
        reflectedLight.directDiffuse*=glaze;
        reflectedLight.directSpecular*=glaze;
        reflectedLight.indirectDiffuse*=mix(vec3(1.),glaze,.42);
        `);
    };
    return material;
  }
  const px=projector.width/(2*extent);
  function project(roof) {
    ctx.setTransform(px,0,0,px,1024,1024);
    ctx.fillStyle='white';
    ctx.fillRect(-extent,-extent,2*extent,2*extent);
    const x=p=>p.x-p.y*slope.x, z=p=>p.z-p.y*slope.y;
    ctx.lineJoin='round';
    ctx.lineWidth=.012;
    for (const {a,b,c,color} of roof.facets){
      ctx.fillStyle=ctx.strokeStyle='rgb('+[color.r,color.g,color.b].map(v=>Math.round(255*clamp(v,0,1))).join(',')+')';
      ctx.beginPath();ctx.moveTo(x(a),z(a));ctx.lineTo(x(b),z(b));ctx.lineTo(x(c),z(c));ctx.closePath();ctx.fill();ctx.stroke();
    }
    ctx.strokeStyle='#11131a';ctx.lineCap='round';
    for(const {a,b,radius} of roof.ribs){
      ctx.lineWidth=Math.max(.011,radius*1.95);
      ctx.beginPath();ctx.moveTo(x(a),z(a));ctx.lineTo(x(b),z(b));ctx.stroke();
    }
    transmission.needsUpdate=true;
  }
  // Approximate solar path for an August day in Carneros, with local solar noon near 13:10.
  function set(hour,roof){
    const a=(hour-13.16)*Math.PI/12, lat=.667, dec=.219;
    direction.set(-Math.cos(dec)*Math.sin(a),Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(a),
      Math.sin(lat)*Math.cos(dec)*Math.cos(a)-Math.cos(lat)*Math.sin(dec)).normalize();
    sun.position.copy(direction).multiplyScalar(29);
    const warmth=clamp((.8-direction.y)*1.85,0,1);
    tint.set(0xfff7e6).lerp(new T.Color(0xffac66),warmth);
    sun.color.copy(tint);
    sun.intensity=3.57+warmth*.29;
    skyFill.color.set(0xe6efff).lerp(new T.Color(0xffdfc0),warmth*.48);
    skyFill.intensity=.98-.21*warmth;
    slope.set(direction.x/direction.y,direction.z/direction.y);
    project(roof);
    roof.updateSun?.(direction,1);
    renderer.shadowMap.needsUpdate=true;
  }
  return {glazing,set,direction,tint};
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
      float hot=clamp((.8-sun.y)*1.85,0.,1.);
      vec3 high=mix(vec3(.236,.519,.905),vec3(.063,.22,.51),smoothstep(.145,.93,d.y));
      vec3 sky=mix(pano,high,smoothstep(.788,1.,v));
      float sunward=max(0.,dot(normalize(d.xz),normalize(sun.xz)));
      sky+=vec3(.65,.62,.57)*pow(sunward,5.)*max(.0,.41-d.y)*smoothstep(-.06,.06,d.y);
      sky*=mix(vec3(1.),vec3(1.19,.835,.739),hot*.84);
      float k=max(0.,dot(d,sun));
      sky+=glow*(.16*pow(k,7.)+.35*pow(k,150.)+1.1*pow(k,1450.)+4.*smoothstep(.999975,.999993,k));
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`
  });
  const dome=new T.Mesh(new T.SphereGeometry(135,64,30),m);
  dome.renderOrder=-8;scene.add(dome);
  const treeMat=new T.MeshBasicMaterial({map:textures.oak,alphaTest:.41,side:T.DoubleSide});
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
