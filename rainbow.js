import * as T from 'three';

// ARoS, Aarhus. The centre of the annulus is the museum roof origin. There
// are 54 bays, with two passages through the inner wall for stairs and lift.
const TAU = Math.PI*2, bay = TAU/54, height = 3, inner = 23, outer = 26;
const cos = Math.cos, sin = Math.sin;
const passages = [11, 28];

function film() {
  // Dye swatches in display space. Hold some shades over adjacent panels.
  const stops = [
    [0,255,66,52],[2,255,116,27],[5,255,159,9],[8,255,220,12],
    [10,241,255,26],[14,138,255,44],[17,33,255,71],[21,7,241,154],
    [24,7,217,224],[27,4,182,255],[30,33,128,255],[34,55,77,255],
    [38,91,53,245],[41,147,57,255],[44,187,43,242],[47,248,39,206],
    [50,255,33,135],[52,255,45,86],[54,255,66,52]
  ];
  const pixels = new Uint8Array(54*4);
  for(let i=0;i<54;i++){
    const p = [3,6,12,15,18,20,23,26,29,32,36,40].includes(i) ? i-1 : i;
    const j=stops.findIndex(([n])=>n>p);
    const a=stops[j-1], b=stops[j];
    for(let c=1;c<=3;c++)pixels[i*4+c-1]=T.MathUtils.lerp(a[c],b[c],(p-a[0])/(b[0]-a[0]));
    pixels[i*4+3]=255;
  }
  const map=new T.DataTexture(pixels,54,1);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.wrapS=T.RepeatWrapping;
  map.needsUpdate=true;
  return map;
}

const vertexShader=`
varying vec3 world;
void main(){
  world=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

// Intersect a reflected or incoming ray with the glass cylinders. This gives
// each eye its own reflection without rendering another copy of the scene.
const common=`
varying vec3 world;
uniform sampler2D swatch;
uniform vec3 sun;
uniform float daylight, warmth;
float az(vec2 v) {return atan(v.y,v.x)*8.59436693;}
vec3 hue(float n){return texture2D(swatch,vec2(n/54.,.5)).rgb;}
float nextPane(vec2 p,vec2 d) {
  float a=max(.000001,dot(d,d)), b=dot(p,d), c=dot(p,p);
  float h=b*b-a*(c-529.);
  if(h>=0. && b<0.)return (-b-sqrt(h))/a;
  return (sqrt(max(0.,b*b-a*(c-676.)))-b)/a;
}
float joint(float n,float w){
  float f=clamp(fwidth(n),.0003,.5);
  return min(1.,w/f)*(1.-smoothstep(0.,max(w,f),abs(fract(n+.5)-.5)));
}
`;

const deckShader=common+`
void main(){
  vec2 p=world.xz;
  float r=length(p), n=az(p), edge=min(r-23.,26.-r);
  vec3 v=normalize(world-cameraPosition);
  bool floorSide=world.y<1.;
  vec3 incoming=vec3(v.x,-v.y,v.z);
  float t=nextPane(p,incoming.xz);
  float k=az(p+incoming.xz*t);
  vec3 reflected=hue(k);
  float sky=smoothstep(0.,.32,incoming.y);
  float hit=1.-smoothstep(2.4,3.5,t*abs(incoming.y));
  vec3 dye=hue(n);
  vec3 color=mix(dye,vec3(1.),.21)*(.39+.32*daylight);
  float glancing=pow(1.-abs(v.y),3.);
  if(floorSide){
    color*=.69+.16*smoothstep(23.,26.,r);
    float lightDist=nextPane(p,sun.xz);
    float lightBay=az(p+lightDist*sun.xz);
    float direct=1.-smoothstep(2.975,3.025,lightDist*sun.y);
    direct*=1.-.34*joint(lightBay,.006);
    direct*=smoothstep(.0,.23,sun.y);
    color+=hue(floor(lightBay)+.5)*(.31*direct)*vec3(1.,1.-warmth*.2,1.-warmth*.42);
    float flare=pow(max(0.,dot(incoming,sun)),135.);
    color+=hit*reflected*(.23+.25*glancing+.06*sky-.15*joint(k,.015)+flare*.91)*(.35+.65*daylight);
    color*=1.-.21*exp(-edge*9.);
    // A low continuous service strip with inset lights at the inner edge.
    float band=r-23.;
    if(band<.32){
      color*=.39+.12*smoothstep(.02,.13,band);
      float strip=smoothstep(.02,.055,band)*(1.-smoothstep(.098,.14,band));
      color+=strip*(.32+.56*(1.-daylight))*mix(dye,vec3(1.),.58)*(1.-joint(n*3.,.026));
      color+=.25*dye*(1.-smoothstep(.0,.01,abs(band-.31)));
    }
  }else{
    color*=.64+.16*(r-23.)/3.;
    color+=.09*hit*reflected;
    color*=1.-joint(n*2.,.002)*.15;
    color*=mix(.32,1.,smoothstep(.075,.09,edge));
  }
  float grit=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
  color+=(grit-.5)*.019;
  gl_FragColor=vec4(color,1.);
}`;

// Separate transmittance and reflected radiance keep the actual, parallax-
// correct view of the city. The opposite side of the loop has two more
// layers of glass. Preserve their color without crushing them to black.
const glassShader=common+`
void main(){
  vec3 v=normalize(world-cameraPosition);
  vec2 radial=normalize(world.xz);
  float d=dot(radial,v.xz);
  bool outside=length(world.xz)>24.;
  bool farSide=!outside && d>0.;
  float crossDist=cameraPosition.x*v.z-cameraPosition.z*v.x;
  bool across=outside && dot(cameraPosition.xz,v.xz)<0.
              && crossDist*crossDist<529.*dot(v.xz,v.xz);
  float n=az(world.xz);
  vec3 dye=hue(floor(n)+.5);
  float y=world.y;
  float grazing=pow(1.-abs(d),4.);
  float seam=joint(n,.0036);
  #ifdef FILTER
    vec3 f=mix(dye,vec3(1.),.055);
    if(farSide||across)f=mix(f,vec3(1.),.49);
    f*=1.-.54*seam;
    f*=1.-.26*grazing;
    f*=.48+.52*smoothstep(.008,.024,min(y,3.-y));
    gl_FragColor=vec4(f,1.);
  #else
    if(farSide||across)discard;
    vec3 b=reflect(v,vec3(radial.x,0.,radial.y));
    vec2 p=world.xz+(outside?-.003:.003)*radial;
    float t=nextPane(p,b.xz);
    float nr=az(p+t*b.xz);
    float h=y+t*b.y;
    float windowHit=smoothstep(-.025,.025,h)*(1.-smoothstep(2.975,3.025,h));
    vec3 bounce=mix(dye*.48,hue(floor(nr)+.5),windowHit);
    float horizon=smoothstep(-.06,.02,b.y);
    bounce*=.72+.35*horizon-.6*joint(nr,.005)*windowHit;
    float light=pow(max(0.,dot(b,sun)),450.);
    vec3 c=(.105+.27*grazing+light*.52)*bounce;
    c+=dye*(.076+.059*(1.-horizon));
    c+=vec3(.12,.11,.12)*joint(n-.0035,.0019);
    gl_FragColor=vec4(c*(.41+.59*daylight)*(1.-.75*seam),1.);
  #endif
}`;

function gallery(scene, uniforms){
  const deck=[], windows=[];
  function quad(arr,a,b,c,d){ arr.push(...a,...b,...c,...a,...c,...d); }
  for(let i=0;i<54*12;i++){
    const at=(r,y,j)=>[r*cos((i+j)*bay/12),y,r*sin((i+j)*bay/12)];
    for(const h of [0,height]){
      quad(deck,at(inner,h,0),at(inner,h,1),at(outer,h,1),at(outer,h,0));
    }
    for(const r of [outer,inner]){
      if(r===inner&&passages.includes(Math.floor(i/12)))continue;
      quad(windows,at(r,0,0),at(r,0,1),at(r,height,1),at(r,height,0));
    }
  }
  const geo=points=>new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3));
  const glass=geo(windows);
  const surface=(geometry,fragmentShader,extra={},order=0)=>{
    const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide,...extra});
    material.forceSinglePass=true;
    const mesh=new T.Mesh(geometry,material);
    mesh.renderOrder=order;
    scene.add(mesh);
    return mesh;
  };
  surface(geo(deck),deckShader).castShadow=true;
  surface(glass,glassShader,{transparent:true,depthWrite:false,defines:{FILTER:1},premultipliedAlpha:true,blending:T.MultiplyBlending},10);
  surface(glass,glassShader,{transparent:true,depthWrite:false,blending:T.AdditiveBlending},11);
}

// Repeated buildings, roof furniture and trees are instanced by material.
// The city is a scenic approximation, not a street map.
function batch(scene, geometry, properties={}, shadow=false) {
  const items=[];
  const add=(x,y,z,w,h,d,color,yaw=0,roll=0,pitch=0)=>{
    const pose=new T.Object3D();
    pose.position.set(x,y,z);
    pose.rotation.set(pitch,yaw,roll,'YXZ');
    pose.scale.set(w,h,d);
    pose.updateMatrix();
    items.push([pose.matrix,new T.Color(color)]);
  };
  add.finish=()=>{
    if(!items.length)return;
    const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial(properties),items.length);
    items.forEach(([matrix,tint],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint)});
    mesh.castShadow=shadow;
    mesh.receiveShadow=shadow;
    scene.add(mesh);
  };
  return add;
}

function rooftop(scene,rand){
  const box=batch(scene,new T.BoxGeometry(),{},true);
  const steel=batch(scene,new T.CylinderGeometry(.5,.5,1,10),{},true);
  const leaves=batch(scene,new T.IcosahedronGeometry(.5),{},true);
  const glass=batch(scene,new T.BoxGeometry(),{transparent:true,opacity:.5,depthWrite:false});
  const wood=0xba9c7c, metal=0xbac1c0;
  // Timber deck, railing, an array of roof lights and the darker zinc side.
  box(0,-4.32,0,52,.75,52,0x604e44);
  for(let i=0;i<260;i++){
    box(i*.2-25.9,-3.93,0,.194,.06,52,new T.Color(wood).multiplyScalar(.78+rand()*.27));
  }
  for(let side=0;side<4;side++){
    const a=side*TAU/4;
    const rail=(u,y,w,h,d,color,add=box)=>add(cos(a)*25.6-sin(a)*u,y,sin(a)*25.6+cos(a)*u,w,h,d,color,-a);
    rail(0,-2.77,.068,.06,51.3,metal);
    rail(0,-3.38,.032,1,51.2,0x90acad,glass);
    for(let i=0;i<32;i++)rail(i*1.6-25.6,-3.36,.046,1.1,.045,metal);
  }
  for(let i=0;i<18;i++){
    const a=(i+.5)*bay*3;
    steel(cos(a)*24.5,-2.03,sin(a)*24.5,.28,3.8,.28,metal);
  }
  const band=new T.Mesh(new T.RingGeometry(inner,outer,324),new T.MeshLambertMaterial({color:0xb4b6b4,side:T.DoubleSide}));
  band.rotation.x=-Math.PI/2;band.position.y=-.29;scene.add(band);
  for(const r of [inner,outer])for(const y of [-.15,height+.15]){
    const edge=new T.Mesh(new T.CylinderGeometry(r,r,.3,324,1,true),new T.MeshLambertMaterial({color:0xb3b4b7,side:T.DoubleSide}));
    edge.position.y=y;scene.add(edge);
  }
  // Pavilion and a long bank of sloped roof glazing.
  box(-9,-2.53,1,16,2.74,26,0x949999);
  box(-9,-1.13,1,16.3,.16,26.35,0xe1e0d8);
  for(let i=0;i<14;i++){
    const z=i*1.68-10;
    box(-8,-.87,z,13,.5,1.6,0x364a56);
    box(-8,-.54,z,12.94,.09,1.54,0x90aab7,0,.024);
    for(let j=0;j<6;j++)box(-14+j*2,-.483+(j*2-6)*.024,z,.046,.048,1.62,metal);
  }
  for(const x of [4.2,13.5]){
    for(const z of [-11,0,11]){
      box(x,-3.5,z,3.4,.8,3.4,0x545852);
      box(x,-3.1,z,4,.12,4,wood);
      box(x,-3.02,z,2.6,.15,2.6,0x584735);
      for(let i=0;i<35;i++){
        const u=x+rand()*2.25-1.125,v=z+rand()*2.25-1.125;
        leaves(u,-2.96+rand()*.37,v,.43+rand()*.57,.43+rand()*.88,.73,rand()<.25?0x9b9848:0x58703d,rand()*3);
      }
    }
  }
  // One stair and one lift. Both are closed at the ring boundary.
  for(const [index,id] of passages.entries()){
    const a=(id+.5)*bay;
    const part=(r,h,u,w,H,d,col,add=box,roll=0)=>add(r*cos(a)-u*sin(a),h,r*sin(a)+u*cos(a),w,H,d,col,-a,roll);
    const roof=index?20.4:21.5;
    part(roof,3.1,0,2*(23-roof),.22,2.79,metal);
    part(23,2.81,0,.08,.37,2.65,0x898e89);
    part(23,1.33,0,.025,2.63,2.66,0xabbbbe,glass);
    for(const u of [-1.32,0,1.32])part(23,1.33,u,.045,2.66,.045,metal);
    for(const u of [-.085,.085])part(23.05,1.15,u,.045,.66,.028,metal);
    for(const u of [-1.35,1.35]){
      part(roof,1.46,u,(23-roof)*2,3,.046,0x86a4b4,glass);
      part(2*roof-23,1.46,u,.064,3,.064,metal);
    }
    if(index){
      part(20.3,1.5,0,.19,3,2.7,0x606766);
      part(21.7,-2,0,2.7,4,2.7,0x9b9f9d);
      for(const u of [-1,1])part(21.7,1.5,u,2.7,3,.15,0x767877);
      part(22.97,1.38,0,.035,2.76,1.93,metal);
    } else {
      for(let i=0;i<24;i++)part(22.875-i*.29,-.07-i*.161,0,.3,.16,2.2,metal);
      for(const u of [-1.17,1.17]){
        part(19.57,-1.96,u,7.94,.34,.14,0xe4e5df,box,.508);
        part(19.57,-.86,u,7.94,.055,.05,metal,box,.508);
      }
    }
  }
  for(const group of [box,steel,leaves,glass])group.finish();
}

// Fine facade detail is drawn once and mipmapped, so faraway windows do
// not become high-contrast, flickering points when walking in a headset.
function masonry(rand) {
  const size=256, pixels=new Uint8Array(size*size*4);
  for(let y=0;y<6;y++)for(let x=0;x<7;x++){
    const lit=rand()<.07, value=.25+rand()*.4;
    for(let j=Math.floor(y*size/6);j<Math.floor((y+1)*size/6);j++)
      for(let i=Math.floor(x*size/7);i<Math.floor((x+1)*size/7);i++){
        const u=i-x*size/7, v=j-y*size/6;
        let b=.88+rand()*.09;
        if(u>7&&u<29&&v>8&&v<37)b=1.;
        if(u>8.5&&u<27.5&&v>10&&v<36&&Math.abs(u-18)>.85&&Math.abs(v-27)>1){
          b=v>33?.16:lit?.9:value*(.68+.32*v/33);
        }
        const offset=(j*size+i)*4;
        pixels[offset]=255*b;
        pixels[offset+1]=255*b;
        pixels[offset+2]=Math.min(255,255*b*(b<.7?1.29:1.02));
        pixels[offset+3]=255;
      }
  }
  const tex=new T.DataTexture(pixels,size,size);
  tex.generateMipmaps=true;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;
  return tex;
}

function town(scene,rand) {
  const box=batch(scene,new T.BoxGeometry());
  const home=batch(scene,new T.BoxGeometry(),{map:masonry(rand)});
  const tree=batch(scene,new T.IcosahedronGeometry(.5));
  const tower=batch(scene,new T.CylinderGeometry(.5,.5,1,10));
  const spire=batch(scene,new T.ConeGeometry(.5,1,8));
  const roof=batch(scene,new T.CylinderGeometry(.5,.5,1,3,1,false,0).rotateZ(Math.PI*.5).rotateX(-Math.PI*.5));
  const tile=[0xb9522c,0x914328,0x494d51,0x676460,0x903f2c,0x994e36];
  const facade=[0xe1c7a8,0xfaf4ee,0xbaa48b,0xbc7a5b,0xa9714e,0xd9c098,0xdee0d9,0xc0bfc0];
  const sample=a=>a[Math.floor(rand()*a.length)];
  const water=0x8cb3bf;
  box(0,-46.3,0,820,1,820,water);
  box(144,-44.1,144,756,2,930,0x858475,-Math.PI/4);
  // Local street grid and harbor. Roads follow the gently rising land.
  for(let i=-12;i<=15;i++)for(let j=-12;j<=15;j++){
    const x=i*24+rand()*2,z=j*24+rand()*2,r=Math.hypot(x,z);
    if(r>390||r<44||x+z< -225 || Math.abs(x-46)<23&&Math.abs(z-179)<36
      || Math.hypot(x-112,z+65)<23 || Math.abs(x+179)<52&&Math.abs(z-57)<20)continue;
    const park=Math.abs(x)<36&&z<0||rand()<.094;
    const h=14+rand()*10+Math.min(17,.04*r)+rand()**7*16;
    if(!park){
      const width=15+rand()*6, depth=12+rand()*6,top=h-43;
      const pitch=rand()>.2, chosen=sample(tile);
      home(x,-43+h/2,z,width,h,depth,sample(facade));
      if(pitch){
        roof(x,top+1,z,width+.9,5+rand()*3,depth*1.25,chosen);
        box(x-5,top+4,z+2,1.25,4.4,1.38,chosen);
        if(r<170){
          box(x+4.1,top+3.5,z-1,1.2,5.1,1.1,chosen);
          for(const u of [-5,0,5])box(x+u,top+1.15,z-Math.sign(z||1)*depth*.34,2.4,2,2.5,0x6c7071);
        }
      }else{
        box(x,top+.12,z,width+.52,.36,depth+.54,0x636366);
        box(x-2,top+1,z+3,6,2,3,0x838483);
      }
    }
    if(park||rand()<.58)for(let k=0;k<(park?8:2);k++){
      const u=x+(park?rand()*23-11:10),v=z+rand()*21-10;
      const w=7+rand()*6;
      tree(u,-34+rand()*8,v,w,w*1.24,w,sample([0x455d36,0x6c784a,0x345334,0x667643]),rand()*3);
    }
  }
  // Green copper spire and red masonry of the cathedral.
  const copper=0x57877b, brick=0xab694a, stone=0xd9cdb3;
  const ax=46,az=163;
  box(ax,-22,az+18,20,41,51,brick);
  roof(ax,-1,az+18,52,16,24,copper,Math.PI/2);
  box(ax,-13,az,15,61,15,brick);
  for(const s of [-1,1]){
    box(ax+s*7,-11,az-7,1.6,62,1.6,stone);
    for(let j=0;j<5;j++)box(ax+s*10, -19,az+8+j*8,.56,24,3.5,0x344449);
  }
  for(let i=-2;i<=2;i++)box(ax+i*2,8,az-7.51,1.25,10,.19,0x4c4643);
  box(ax,17.8,az,16,.74,16,copper);
  tower(ax,21,az,13,6,13,copper);
  spire(ax,36,az,13.6,25,13.6,copper);
  tower(ax,49,az,.47,7,.47,0x83582c);
  // City hall's freestanding rectangular clock tower.
  box(112,-15,-65,10,56,10,0xbfc3b7);
  for(let i=0;i<14;i++)box(112,-42+i*4,-65,11,.7,11,0xf0eee5);
  for(const u of [-5.5,0,5.5])for(const z of [-5.5,5.5])box(112+u,-14,-65+z,.75,58,.75,0xd9d8cc);
  for(const angle of [0,Math.PI/2]){
    const x=112-6*cos(angle),z=-65+6*sin(angle);
    tower(x,7,z,7,.65,7,0xe1ded4,angle,Math.PI/2);
    box(x-cos(angle)*.42,8,z+sin(angle)*.42,.14,2.3,.21,0x3d3b38,angle);
    box(x-cos(angle)*.42,7,z+sin(angle)*.42,.14,.21,4,0x3d3b38,angle);
  }
  // Port quays, cranes and distant apartment towers.
  box(-129,-45,-156,28,2,155,0x938f8c);
  for(let i=0;i<4;i++){
    const z=-201+i*32,x=-130;
    box(x,-23,z,2.3,44,2.3,0xa4b0ac);
    box(x-9,-8,z,51,1,1.6,0xb9bbb6);
    box(x-15,-5,z,32,.42,.48,0x859ca0,0,.23);
    box(x+9,-5,z,19,.42,.48,0x859ca0,0,-.34);
    box(x-16,-16,z,.4,17,.4,0x63696f);
    box(x+10,-6,z,4,3,3,stone);
  }
  for(let i=0;i<5;i++){
    const x=-211+i*16, h=i===0?94:41+rand()*17;
    home(x,-43+h*.5,57,14,h,18,0xe3e4e2);
    for(let j=0;j<h/3.5;j++)box(x,-43+j*3.5,57,15,.5,19,0xe6eaeb);
  }
  for(let i=0;i<27;i++){
    const x=-194-rand()*102,z=-81-rand()*176;
    box(x,-45.36,z,5,.85,1.9,0xf1f1ec,rand()*2);
    if(i%2)tower(x,-41.5,z,.16,8,.16,stone);
  }
  for(const group of [box,home,tree,tower,spire,roof])group.finish();
}

export function build(scene) {
  let seed=5583;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const uniforms={swatch:{value:film()},sun:{value:new T.Vector3(-.83,.46,.31)},daylight:{value:1},warmth:{value:.4}};
  town(scene,random);
  rooftop(scene,random);
  gallery(scene,uniforms);

  const look=(panel,turn,pitch,r=24.5)=>{
    const a=panel*bay;
    return [r*cos(a),r*sin(a),Math.PI-a-turn,pitch];
  };
  const lo=inner+.29, hi=outer-.29;
  return {
    views:[look(48.75,.22,-.069),look(6.6,.28,-.085),look(24.6,-.99,-.155),look(37.8,.21,-.072,24.8)],
    labels:['Rose to amber','Lime curve','Blue harbour','Violet bend'],
    resolve(x,z,nx,nz){
      const r=Math.hypot(nx,nz);
      if(!r)return {x,z};
      const scale=T.MathUtils.clamp(r,lo,hi)/r;
      return {x:nx*scale,z:nz*scale};
    },
    teleportTarget(x,z){
      const r=Math.hypot(x,z);
      return r>=lo-1e-7 && r<=hi+1e-7;
    },
    setSun({direction,daylight,warmth}){
      uniforms.sun.value.copy(direction);
      uniforms.daylight.value=daylight;
      uniforms.warmth.value=warmth;
    }
  };
}
