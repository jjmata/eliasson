// Vertical Panorama Pavilion. Model units are metres. The asymmetric opening,
// glass palette and panel layout are estimates from the built pavilion.
import * as THREE from 'three';

const V = THREE.Vector3;
const SEGMENTS = 52, ROWS = 16, RADIUS = 7.25, EAVE = 2.51;
const TAU = 2 * Math.PI;
const step = TAU / SEGMENTS;
const circle = (r, theta, y) => new V(r * Math.sin(theta), y, r * Math.cos(theta));

// The four bands have distinct palettes, with occasional clear panes. Each
// entry is a filter for white light, shared by the glazing and the sun map.
const inks = [
  'ffda73','ffaa31','f6ed9e','ff744b','f44651','c3ef83',
  '26c7bf','6bf0ce','159c8b','84cfde','388cd6','8e68c2',
  'fb396c','f8278d','fd6c99','ff9999','a95bb6','db3756',
  '4ec9fd','448af4','63d8e7','2ba0bc','7258cb','d0ebf2',
].map(h => new THREE.Color('#'+h));

function pigment(sector, row) {
  const code = (sector + 1) * 5167 + (row + 1) * 9331;
  const r = (Math.imul(code ^ (code >>> 7), 0x6c8e9cf5) >>> 0) / 4294967296;
  const season = Math.sin((sector - 7) * step);
  const offset = 6 * Math.floor(row / 4);
  const id = (r * 10) | 0;
  if (r > .949) return inks[23];
  if (r < .062) return inks[row > 7 ? 10 : 6];
  const patterns = [
    [3,5,2,0,2,0,0,1,1,5], [3,5,2,1,3,4,0,0,0,4],
    [4,1,0,2,2,5,1,0,3,4], [4,0,1,0,2,3,1,0,3,2],
  ];
  let choice = patterns[offset / 6][id];
  if (row < 4 && season > .22 && (row === 2 || r < .47)) choice = r > .29 ? 3 : 4;
  if (row === 8 && season < -.32 && id % 3 === 1) choice = 4;
  if (row === 14 && r < .6) choice = 2;
  return inks[offset + choice];
}

function shell(sector, row) {
  const theta = sector * step;
  const t = row / ROWS;
  const s = Math.sin(theta), c = Math.cos(theta);
  // The southern lip rises to the crest, the northern one dips towards the hill.
  return new V(
    s * (RADIUS + t * (1.49 - RADIUS)),
    EAVE + t * (3.61 + .87 * c),
    c * (RADIUS + t * (1.35 - RADIUS)) - t * 1.42,
  );
}

// Indexed, parallel-transported tubes keep the helices smooth at welded joints.
// One static mesh contains all the sunlit stainless steel and dark column sleeves.
class Steel {
  pos = [];
  nrm = [];
  tint = [];
  indices = [];
  ribs = [];
  tube(path, radii, sides, finish, cast = true) {
    let right;
    for (let j = 0; j < path.length; j++) {
      const p = path[j];
      const axis = path[Math.min(path.length - 1,j+1)].clone()
        .sub(path[Math.max(0,j-1)]).normalize();
      if (!right) right = Math.abs(axis.y) > .92 ? new V(1,0,0) : new V(0,1,0);
      right.addScaledVector(axis,-axis.dot(right)).normalize();
      const up = new V().crossVectors(axis,right);
      const r = typeof radii === 'number' ? radii : radii[j];
      const k = this.pos.length / 3;
      const color = typeof finish === 'function' ? finish(j) : finish;
      for (let i = 0; i < sides; i++) {
        const n = right.clone().multiplyScalar(Math.cos(i*TAU/sides))
          .addScaledVector(up,Math.sin(i*TAU/sides));
        this.pos.push(p.x+r*n.x,p.y+r*n.y,p.z+r*n.z);
        this.nrm.push(n.x,n.y,n.z);
        this.tint.push(color.r,color.g,color.b);
        if (j) {
          const a = k+i, b = k+(i+1)%sides;
          this.indices.push(a-sides,b-sides,a, b-sides,b,a);
        }
      }
      if (j && cast) this.ribs.push({a:path[j-1], b:p, radius:r});
    }
  }
  geometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(this.nrm,3));
    geo.setAttribute('tint',new THREE.Float32BufferAttribute(this.tint,3));
    geo.setIndex(this.indices);
    return geo;
  }
}

function makeFrame() {
  const steel = new Steel(), columns = [];
  const steelTint = new THREE.Color(.85,.78,.62);
  const dark = new THREE.Color(.16,.155,.145);
  const clamp = new THREE.Color(.39,.33,.245);
  const lowY = EAVE - .141;
  const ring = Array.from({length:SEGMENTS*4 + 1},(_,i)=>circle(7.12,i*step/4,lowY));
  steel.tube(ring,.057,10,steelTint);
  for (let i=0; i<12; i++) {
    const a = (i+.5) * TAU/12;
    const base = circle(7.12,a,0);
    columns.push({x:base.x,z:base.z});
    const pt = y => new V(base.x,y,base.z);
    steel.tube([pt(-.15),pt(lowY-.166),pt(lowY-.157),pt(lowY-.154)],
      [.075,.075,.072,.008],16,dark);
    steel.tube([pt(lowY-.165),pt(lowY-.124),pt(lowY-.078),pt(lowY-.056)],
      [.038,.031,.034,.049],12,clamp,false);
    steel.tube([pt(lowY-.086),pt(lowY-.067),pt(lowY-.025)],
      [.05,.063,.057],12,steelTint,false);
  }

  // The opening has a rolled lip above the diagrid and a lower compression ring.
  const rim = Array.from({length:SEGMENTS*3+1},(_,i)=>shell(i/3,ROWS));
  steel.tube(rim,.031,8,steelTint);
  steel.tube(rim.map(v=>v.clone().add(new V(0,-.095,0))),.029,8,clamp);
  steel.tube(Array.from({length:SEGMENTS+1},(_,i)=>shell(i,0)),.025,8,clamp);
  // Slender glazing bars and a pair of crossing, tapered families of braces.
  for (let i=0;i<SEGMENTS;i++) {
    const bottom = shell(i,0), top = shell(i,ROWS);
    bottom.y -= .019;
    top.y -= .019;
    steel.tube([bottom,top],.016,6,clamp);
    // Welded clevises between the foot of each glazing bar and the perimeter.
    steel.tube([bottom,circle(7.12,i*step,lowY)],.022,6,steelTint,false);
  }
  for (let i=0;i<SEGMENTS;i+=2) for (const sign of [-1,1]) {
    const path = [], radii = [], reflected = [];
    for (let j=0;j<=ROWS*2;j++) {
      const row=j*.5, sector=i+sign*row;
      const p=shell(sector,row);
      const radialInset=.13*(1-row/ROWS)+.027*row/ROWS;
      p.x-=radialInset*Math.sin(sector*step);
      p.z-=radialInset*Math.cos(sector*step);
      p.y-=.14-.038*(row/ROWS);
      path.push(p);
      radii.push(.038-.019*Math.min(1,Math.floor(row/2)/7));
      const nearby = pigment((Math.floor(sector)+SEGMENTS)%SEGMENTS,Math.min(15,Math.floor(row)));
      reflected.push(steelTint.clone().lerp(nearby,.47));
    }
    steel.tube(path,radii,8,j=>reflected[j]);
    for (let j=2;j<path.length;j+=4) {
      const link=shell(i+sign*j/2,j/2);
      link.y-=.02;
      steel.tube([link,path[j]],.016,5,clamp,false);
    }
  }
  return {steel,columns};
}

function panes() {
  const position=[],normal=[],tint=[],uv=[],edge=[],indices=[],facets=[];
  for(let j=0;j<ROWS;j++) for (let i=0;i<SEGMENTS;i++) {
    const a=shell(i,j), b=shell(i+1,j), c=shell(i+1,j+1), d=shell(i,j+1);
    const color=pigment(i,j);
    const k=position.length/3;
    const n=c.clone().sub(a).cross(d.clone().sub(b)).normalize();
    for(const p of [a,b,c,d]) {
      position.push(p.x,p.y,p.z);
      normal.push(n.x,n.y,n.z);
      tint.push(color.r,color.g,color.b);
      edge.push(p===a || p===b ? a.distanceTo(b) : d.distanceTo(c),
        p===a || p===d ? a.distanceTo(d) : b.distanceTo(c));
    }
    uv.push(0,0,1,0,1,1,0,1);
    indices.push(k,k+1,k+2,k,k+2,k+3);
    facets.push({a,b,c,color},{a,b:c,c:d,color});
  }
  const geo=new THREE.BufferGeometry();
  for(const [name,array,n] of [['position',position,3],['normal',normal,3],
    ['tint',tint,3],['uv',uv,2],['edge',edge,2]]) {
    geo.setAttribute(name,new THREE.Float32BufferAttribute(array,n));
  }
  geo.setIndex(indices);
  return {geo,facets};
}

const common = `
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec3 vTint;
  uniform vec3 sun;
  uniform float light;
`;

const vertex = common + `
  attribute vec3 tint;
  #ifdef GLAZING
    attribute vec2 edge;
    varying vec2 vUV;
    varying vec2 vEdge;
  #endif
  void main(){
    #ifdef GLAZING
      vUV=uv;
      vEdge=edge;
    #endif
    vNormal=normal;
    vWorld=position;
    vTint=tint;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;

const steelShader = common + `
  void main() {
    vec3 v=normalize(cameraPosition-vWorld);
    vec3 n=normalize(vNormal);
    vec3 r=reflect(-v,n);
    float mu=clamp(dot(n,v),0.,1.);
    float sky=smoothstep(-.12,.18,r.y);
    float column=1.-smoothstep(.18,.24,max(vTint.r,vTint.b));
    float fresnel=pow(1.-mu,4.);
    vec3 terrain=mix(vec3(.22,.143,.098),vec3(.086,.062,.032),smoothstep(-.97,-.38,r.y));
    vec3 ambientSky=mix(vec3(.95,.88,.69),vec3(.41,.67,.85),max(0.,r.y));
    vec3 environment=mix(terrain,ambientSky,sky);
    float horizon=1.-smoothstep(.018,.073,abs(r.y+.022));
    environment*=1.-.67*horizon;
    float above=smoothstep(.06,.83,r.y);
    vec3 tint=mix(vec3(1.,.91,.79),vTint,.8);
    environment=mix(environment,environment*tint*vec3(.61,.52,.53),above);
    float spec=pow(max(dot(r,sun),.0),96.);
    vec3 col=environment*(.42+.36*fresnel)*tint;
    col+=light*spec*vec3(1.4,1.23,.95)*tint;
    // The post sleeves are charcoal and much less specular than the roof.
    col=mix(col,vec3(.028,.023,.018)*(.56+.84*max(0.,dot(n,sun)))+
      environment*.075+spec*.18,column);
    gl_FragColor=vec4(col*(.54+.46*light),1.);
    #include <colorspace_fragment>
  }
`;

// First pass filters the already-rendered scene, preserving trees, sky, and the
// second slope through the laminated panes. The second adds surface reflections.
// The explicit blend factors act on the sRGB drawing buffer in both eyes.
const paneShader = common + `
  varying vec2 vUV;
  varying vec2 vEdge;
  uniform samplerCube landscapeProbe;
  uniform float reflectionMix;
  void main() {
    vec3 view=normalize(cameraPosition-vWorld);
    vec3 n=normalize(vNormal);
    float side=dot(view,n);
    float outside=step(0.,side);
    float mu=min(1.,abs(side));
    float grazing=pow(1.-mu,4.);
    vec2 dist=min(vUV,1.-vUV)*vEdge;
    float d=min(dist.x,dist.y);
    float aa=clamp(.53*fwidth(d),.0008,.017);
    float joint=1.-smoothstep(.005-aa,.005+aa,d);
    vec3 filterColor=pow(max(vTint,vec3(.001)),vec3(.46+.105*(1.-mu)));
    float altitude=max(0.,-view.y);
    float sunCos=max(0.,dot(-view,sun));
    #ifdef FILTER
      vec3 t=mix(filterColor,vec3(1.),.048+outside*.06);
      t*=(1.-.5*grazing)*(1.-.38*outside);
      // Compensate for the camera-compressed blue sky. A symmetric pair of
      // source/destination multipliers allows factors up to 2 while retaining
      // foliage, hills and other occluders behind the warm panes.
      vec3 clearSky=mix(vec3(.49,.72,.915),vec3(.24,.48,.705),smoothstep(.145,.93,altitude));
      vec3 gain=min(vec3(1.98),vec3(.82,.83,.86)/clearSky);
      t*=mix(vec3(1.),gain,(1.-outside)*smoothstep(.02,.34,altitude)*(1.-.76*pow(sunCos,14.)));
      gl_FragColor=vec4(.5*t*(1.-joint*.81),1.);
    #else
      // Subtle warping of reflected lines around the edges of laminated panes.
      vec3 warp=vec3(sin(vUV.x*6.28),sin(vUV.y*6.28),cos(vUV.y*6.28));
      vec3 reflected=reflect(-view,normalize(n+warp*.004));
      vec3 dir=reflected+vec3(.00001);
      vec3 span=(sign(dir)*vec3(8.8,3.7,8.8)-vWorld+vec3(0.,3.7,0.))/dir;
      float distanceToBox=min(span.x,min(span.y,span.z));
      vec3 ray=vWorld+dir*distanceToBox-vec3(0.,2.15,0.);
      vec3 probe=textureCube(landscapeProbe,normalize(ray),.45).rgb;
      float sky=smoothstep(-.055,.21,reflected.y);
      vec3 skyLight=mix(vec3(.89,.866,.78),vec3(.45,.68,.98),max(0.,reflected.y));
      vec3 reflection=mix(vec3(.25,.17,.115),skyLight,sky);
      float highlight=pow(max(0.,dot(reflected,sun)),550.);
      float backLight=.056+.085*pow(sunCos,5.);
      vec3 scatter=vec3(.218,.064,.043)*altitude*altitude*(1.-outside);
      vec3 transmitted=filterColor*(scatter+backLight+.12*pow(sunCos,85.));
      vec3 detail=pow(max(probe,vec3(.0001)),vec3(.58));
      float edgeFresnel=.18+.32*grazing+.12*outside;
      vec3 sheen=mix(reflection*(.042+.27*grazing+.28*outside),
        (detail-.285)*edgeFresnel+reflection*(.045+.10*grazing+.085*outside),reflectionMix);
      vec3 glint=vec3(1.,.91,.73)*(.62*highlight+.44*pow(sunCos,880.));
      vec3 outColor=max(vec3(.0),transmitted+sheen+glint);
      outColor+=.015*vec3(.45,.55,.7)*sin(vUV.x*3.14)*sin(vUV.y*3.14);
      vec3 rim=mix(vec3(.16,.125,.09),vec3(.66,.69,.68),outside);
      rim+=vec3(.17,.15,.13)*smoothstep(.001,.004,d);
      gl_FragColor=vec4(mix(outColor,rim,joint)*(.52+.48*light),1.);
    #endif
  }
`;

export function buildRoof(scene) {
  const {steel,columns}=makeFrame();
  const {geo,facets}=panes();
  const uniforms={
    sun:{value:new V(.27,.82,.5).normalize()},
    light:{value:1},landscapeProbe:{value:null},reflectionMix:{value:0},
  };
  const frame=new THREE.Group();
  frame.name='Stainless steel diagrid and twelve pillars';
  const rods=new THREE.Mesh(steel.geometry(),new THREE.ShaderMaterial({
    uniforms,vertexShader:vertex,fragmentShader:steelShader,
  }));
  frame.add(rods);
  function glaze(filter) {
    const mesh=new THREE.Mesh(geo,new THREE.ShaderMaterial({
      uniforms,defines:filter?{GLAZING:1,FILTER:1}:{GLAZING:1},
      vertexShader:vertex,fragmentShader:paneShader,
      side:THREE.DoubleSide,forceSinglePass:true,transparent:true,
      depthWrite:false,blending:THREE.CustomBlending,
      blendSrc:filter?THREE.DstColorFactor:THREE.OneFactor,
      blendDst:filter?THREE.SrcColorFactor:THREE.OneFactor,
      blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,
    }));
    mesh.name=filter?'Laminated glass · transmission':'Laminated glass · reflections';
    mesh.renderOrder=filter?10:11;
    return mesh;
  }
  const glass=glaze(true), reflection=glaze(false);
  glass.add(reflection);
  scene.add(frame,glass);
  function updateSun(direction,strength=1) {
    uniforms.sun.value.copy(direction).normalize();
    uniforms.light.value=Math.max(0,Math.min(1,strength));
  }
  // One interior capture is enough for view-dependent reflections. Do this
  // before entering XR, never once per eye or once per frame.
  function capture(renderer) {
    const probe=new THREE.WebGLCubeRenderTarget(384,{
      generateMipmaps:true, minFilter:THREE.LinearMipmapLinearFilter,
      colorSpace:THREE.SRGBColorSpace
    });
    const cube=new THREE.CubeCamera(.05,240,probe);
    cube.position.set(0,2.15,0);
    cube.update(renderer,scene);
    uniforms.landscapeProbe.value=probe.texture;
    uniforms.reflectionMix.value=1;
    return probe;
  }
  return {frame,glass,columns,facets,ribs:steel.ribs,updateSun,capture};
}
