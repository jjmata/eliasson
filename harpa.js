// An interpretation of the public foyers at Harpa. The walk stays on one
// landing. The stairs and the cantilever above it are architectural scenery.
import * as T from 'three';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const SHARED=`
uniform vec3 sunRay;
uniform float lightLevel, gold, seconds;
float hash(vec2 p) {
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float grain(vec2 uv) {
  vec2 f=fract(uv),i=floor(uv);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
             mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
}
// Intersect a reflected ray with a simplified room. This avoids rendering
// another camera for every eye, and gives each mirror its own parallax.
vec3 panes(vec2 zy,float blur){
  vec2 uv=(zy-vec2(0.,-.7))/vec2(1.5,2.35);
  float z=abs(fract(uv.x)-.5);
  float d=min(.5-abs(fract(uv.y)-.5)-z*.18,min(z,.5-z));
  vec3 c=vec3(.64,.86,1.);
  float id=hash(floor(uv*vec2(2.,1.)));
  if (id<.08) c=vec3(1.,.58,.12);
  else if(id<.17) c=vec3(.28,.68,.79);
  return c*(.11+.89*smoothstep(.014-blur,.032+blur,d));
}
vec3 foyer(vec3 p,vec3 r,float blur){
  float t1=max(.03,7.6+p.x+.16*p.y)/max(.0001,-r.x-.16*r.y);
  float t2=max(.03,8.5-p.x)/max(.0001,r.x);
  float t3=max(.03,24.-p.z*sign(r.z))/max(.0001,abs(r.z));
  float t4=max(.03,r.y>0.?13.9-p.y:p.y)/max(.0001,abs(r.y));
  float t=min(min(t1,t2),min(t3,t4));
  vec3 h=p+r*t;
  vec3 c;
  if(t==t1 || t==t3){
    c=panes(vec2(t==t1?h.z:h.x,h.y),blur);
    c*=.48+.54*smoothstep(-.4,.14,r.y);
    c+=vec3(1.,.81,.43)*pow(max(0.,dot(r,sunRay)),80.)*1.5;
  }else if(t==t2){
    float slot=step(abs(fract(h.z/8.+.5)-.5),.21)*step(mod(h.y,5.4),3.2);
    c=mix(vec3(.022,.019,.024),vec3(.95,.32,.047),slot);
  }else{
    c=vec3(.21,.23,.26)*(.22+hash(floor(h.xz*1.2)));
    if(h.y<.2) c+=vec3(.25,.19,.16);
  }
  return c*(.33+.67*lightLevel);
}`;

export function build(scene,renderer){
  let seed=1028;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const uniforms={sunRay:{value:V(-.83,.46,.31)},lightLevel:{value:1},gold:{value:.4},seconds:{value:0}};
  const materials=new Map(),glass=[],mirrors=[],mountains=[];
  const steel=new T.MeshPhongMaterial({shininess:32,specular:0x667276});
  const stone=new T.MeshPhongMaterial({shininess:18,specular:0x171515});
  const wall=new T.MeshPhongMaterial({shininess:22,specular:0x22232b});
  const lamps=new T.MeshBasicMaterial();
  const outside=new T.MeshLambertMaterial();
  const dark=0x233439;
  const Y=V(0,1,0);
  function box(mat,c,x,y,z,w,h,d,q){
    if(!materials.has(mat))materials.set(mat,[]);
    const m=new T.Matrix4().compose(V(x,y,z),q||new T.Quaternion(),V(w,h,d));
    materials.get(mat).push([m,new T.Color(c)]);
  }
  function beam(a,b,size=.067,c=dark,mat=steel,depth=size){
    const m=a.clone().lerp(b,.5),axis=b.clone().sub(a);
    const q=new T.Quaternion().setFromUnitVectors(Y,axis.clone().normalize());
    box(mat,c,m.x,m.y,m.z,size,axis.length()+size*.45,depth,q);
  }
  function panel(target,a,b,c,d,tint){
    const color=new T.Color(tint);
    for(const p of [a,b,d,b,c,d]) target.push(p.x,p.y,p.z,color.r,color.g,color.b);
  }
  function surface(data,material){
    const geometry=new T.BufferGeometry();
    const attr=new T.InterleavedBuffer(new Float32Array(data),6);
    geometry.setAttribute('position',new T.InterleavedBufferAttribute(attr,3,0));
    geometry.setAttribute('color',new T.InterleavedBufferAttribute(attr,3,3));
    geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material); scene.add(mesh); return mesh;
  }
  const vertexShader=`
    varying vec3 p, n, tint;
    void main(){
      p=position; n=normal; tint=color;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`;
  function facets(fragment,transparent=false){
    const mat=new T.ShaderMaterial({
      vertexColors:true,side:T.DoubleSide,transparent,depthWrite:!transparent,uniforms,vertexShader,
      fragmentShader:SHARED+`varying vec3 p,n,tint;
      void main(){
        vec3 v=normalize(p-cameraPosition);
        vec3 N=normalize(n);
        vec3 r=reflect(v,N);
        `+fragment+`
        #include <colorspace_fragment>
      }`
    });
    mat.forceSinglePass=true;return mat;
  }

  // Two opposed ridges meet four lozenges in each course. The long
  // uprights on the seams are shared by neighbouring cells.
  const colors=[0xffb521,0x60d5bb,0x41bcdf,0x829bd8,0xc9df5f,0x6497bb,0xef8b52];
  const filters=new Uint8Array(64*7*4);
  function filter(chance=.12){return random()<chance?colors[Math.floor(random()*colors.length)]:0xd5f2fa}
  const ridge=(y,z,offset=0)=>V(-7.6-.16*y+offset,y,z);
  for(let j=0;j<7;j++){
    const y=j*2.35-.7;
    for(let i=0;i<32;i++){
      const z=i*1.5-24;
      for(const side of [-1,1]){
        const low=ridge(y,z+.75,.43*side),high=ridge(y+2.35,z+.75,.43*side);
        beam(low,high,.06,side>0?0x36464d:0x606d72);
        for(const s of [z,z+1.5]){
          const a=ridge(y+.21,s),b=ridge(y+2.14,s);
          if(s===z && side>0)beam(a,b,.081);
          beam(low,a,.067);beam(b,high,.067);
          const tint=filter(side>0?.108:.04);
          panel(glass,a,b,high,low,tint);
          if(side===1){
            const k=4*(j*64+i*2+(s===z?0:1));
            const c=new T.Color(tint).toArray();
            for(const v of [0,1,2])filters[k+v]=Math.round(255*(tint===0xd5f2fa?1:.34+.66*c[v]));
            filters[k+3]=255;
            panel(glass,ridge(y-.21,s),low,a,ridge(y,z+.75,-.43),filter(.36));
          }
        }
      }
    }
  }
  const map=new T.DataTexture(filters,64,7);
  map.needsUpdate=true;
  uniforms.harpaFilters={value:map};
  // End walls are planar, irregular sections through the cell system.
  for(const z of [-24,24]){
    function node(i,j){
      const y=-1.32+2.86*j+(i%2?.32:-.32)+.13*Math.sin(i*8+j);
      const u=i/12;
      const x=T.MathUtils.lerp(-7.6-.16*y,8.55,u)+(i===0||i===12?0:.24*Math.sin(i*8+j*1.4));
      return V(x,y,z);
    }
    for(let i=0;i<12;i++)for(let j=0;j<6;j++){
      const a=node(i,j),b=node(i+1,j),c=node(i+1,j+1),d=node(i,j+1);
      beam(a,b,.075);beam(a,d,.078);
      panel(glass,a,b,c,d,filter(.16));
    }
  }
  // Curved Fresnel response on flat dichroic panes. Richer filter panes
  // change colour as the viewer moves; most of the glass stays clear.
  surface(glass,facets(`
    float f=pow(max(0.,1.-abs(dot(v,N))),3.);
    float saturated=1.-smoothstep(.46,.62,min(min(tint.r,tint.g),tint.b));
    vec3 pigment=mix(tint,tint.brg,f*.72*saturated);
    float a=.052+.34*saturated+.32*f;
    vec3 c=mix(pigment*(.36+.5*lightLevel),foyer(p,r,.012),.45+.42*f);
    c+=vec3(1.,.64,.34)*pow(max(0.,dot(v,sunRay)),320.)*1.9;
    gl_FragColor=vec4(c,a);
  `,true)).renderOrder=1;

  // Each mirrored hexagon is three tilted rhombi; the reflected direction
  // changes across the folds. Dark insets interrupt the silver pattern.
  const R=.71,H=13.45;
  box(stone,0x16151d,-.8,13.98,0,18.9,.24,48);
  for(let i=-8;i<=8;i++)for(let j=-20;j<=20;j++){
    const x=i*1.5*R-.55,z=(j+(i%2)*.5)*Math.sqrt(3)*R;
    if(Math.abs(z)>24)continue;
    const a=V(x,H-.2,z);
    function corner(k){
      const angle=k*Math.PI/3;
      return V(x+R*.992*Math.cos(angle),H+(k%2?.32:.06),z+R*.992*Math.sin(angle));
    }
    for(let k=0;k<6;k+=2){
      const color=random()<.125?0x252a2c:random()<.15?0xa4acb1:0xeff7ff;
      panel(mirrors,a,corner(k),corner(k+1),corner(k+2),color);
    }
  }
  surface(mirrors,facets(`
    vec3 c=foyer(p,r,.008);
    c+=vec3(.45,.14,.022)*smoothstep(3.,8.,p.x);
    gl_FragColor=vec4(c*tint,1.);
  `));

  // Inset artificial light in the basalt mass and a stone floor with
  // softened, eye-dependent reflections of the folded glazing.
  function finish(material,code,key){
    material.customProgramCacheKey=()=>key;
    material.onBeforeCompile=s=>{
      Object.assign(s.uniforms,uniforms);
      s.vertexShader='varying vec3 hp;\n'+s.vertexShader.replace('#include <project_vertex>',`
        vec4 hw=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          hw=instanceMatrix*hw;
        #endif
        hp=(modelMatrix*hw).xyz;
        #include <project_vertex>`);
      s.fragmentShader=SHARED+'uniform sampler2D harpaFilters; varying vec3 hp;\n'+s.fragmentShader.replace('#include <opaque_fragment>',code+'\n#include <opaque_fragment>');
    };
  }
  finish(wall,`
    vec2 uv=hp.zy;
    float g=grain(uv*3.)*.12+grain(uv*21.)*.08+grain(uv*.76)*.25;
    float d=abs(fract(uv.x/4.+.5)-.5)*4.;
    float h=5.28-mod(uv.y,5.4);
    float glow=exp(-d*d/(.02+.13*h*h)-.92*abs(h));
    outgoingLight*=.78+g;
    outgoingLight+=vec3(1.,.39,.105)*(.012+glow*.33);
  `,'harpa-rock');
  const floor=new T.MeshPhongMaterial({color:0xe0d9ce,shininess:42,specular:0x252829});
  finish(floor,`
    vec2 uv=hp.xz/vec2(.75,1.5);
    vec2 f=.5-abs(fract(uv)-.5);
    float grout=min(f.x,f.y*2.);
    float g=grain(hp.xz*29.)-.5;
    vec3 viewRay=normalize(hp-cameraPosition);
    vec3 ref=reflect(viewRay,vec3(0.,1.,0.));
    ref.xz+=g*.014;
    vec3 reflection=foyer(hp,ref,.062);
    outgoingLight*=.85+.072*hash(floor(uv))+.06*g;
    outgoingLight*=.82+.18*smoothstep(.0,.004+fwidth(grout),grout);
    // Colour spill on the landing as the light moves through the wall.
    float slope=min(-.001,sunRay.x+.16*sunRay.y);
    vec3 hit=hp+((-7.6-hp.x)/slope)*sunRay;
    float ridge=.43*(1.-2.*abs(fract(hit.z/1.5)-.5));
    hit+=sunRay*ridge/slope;
    vec2 cell=(hit.zy+vec2(24.,.7))/vec2(48.,16.45);
    vec3 transmitted=texture2D(harpaFilters,cell).rgb;
    float lit=lightLevel*(1.-smoothstep(13.,14.,hit.y))*(1.-smoothstep(23.9,24.,abs(hit.z)));
    outgoingLight*=mix(vec3(1.),transmitted,lit);
    outgoingLight+=reflection*(.062+.31*pow(1.-abs(viewRay.y),3.));
    outgoingLight*=.64+.36*smoothstep(0.,1.4,min(8.45-hp.x,hp.x+7.22));
  `,'harpa-floor');
  const tile=new T.Mesh(new T.PlaneGeometry(15.7,48),floor);
  tile.rotation.x=-Math.PI/2;tile.position.x=.65;tile.receiveShadow=true;scene.add(tile);
  box(stone,0x343638,-7.21,-.143,0,.82,.28,48);
  for(let i=0;i<5;i++)box(steel,0x555f60,-7.17+i*.058,.004,0,.023,.008,48);

  box(stone,0x171415,9.38,6.95,0,.12,13.9,48);
  for(let i=0;i<16;i++)for(let j=0;j<6;j++){
    const z=-22.5+i*3,y=1.11+j*2.22;
    box(wall,random()<.44?0x463b3b:0x39353a,8.9+random()*.009,y,z,.8,2.21,2.99);
  }
  function rail(a,b){
    const rise=V(0,1.02,0),c=b.clone().add(rise),d=a.clone().add(rise);
    beam(d,c,.05,0x252224);beam(a,b,.06,0x34383d);
    const n=Math.ceil(a.distanceTo(b)/1.55);
    for(let j=0;j<n;j++){
      const p=a.clone().lerp(b,j/n),q=a.clone().lerp(b,(j+1)/n);
      const r=q.clone().add(rise),s=p.clone().add(rise);
      panel(balustrade,p,q,r,s,0x79bfbf);
      beam(p,s,.018,0x536166);
    }
  }
  const balustrade=[];
  // Concert hall portals, outlined in lit copper, opening onto both levels.
  for(const z of [-16,-8,0,8,16])for(const y of [0,5.4]){
    box(stone,0x241e1e,8.29,y+1.62,z,.42,3.24,3.34);
    for(const side of [-1,1]){
      box(wall,0x743a26,8.065,y+1.49,z+side*.693,.05,2.98,1.373);
      box(steel,0xe7ad68,7.99,y+1.15,z+side*.12,.043,.69,.038);
      box(lamps,0xffb447,8.046,y+1.51,z+side*1.44,.058,3.02,.052);
    }
    box(lamps,0xffce78,8.046,y+3.04,z,.058,.054,2.93);
  }
  box(stone,0x49464a,5.79,5.04,0,5.42,.72,47.95);
  box(stone,0xf4eee2,5.79,5.397,0,5.42,.026,47.95);
  box(lamps,0xffc075,3.078,5.34,0,.01,.019,47.9);
  for(let j=-5;j<=5;j++){
    box(lamps,0xffd695,7.91,4.665,j*4,.147,.036,.147);
    box(lamps,0xffd695,5.21,4.665,j*4,.12,.036,.12);
  }
  rail(V(3.1,5.4,-24),V(3.1,5.4,-18));
  rail(V(3.1,5.4,-13),V(3.1,5.4,24));
  box(stone,0x4d4744,-.97,5.04,-15.5,8.11,.72,5);
  box(stone,0xe5d8c5,-.97,5.395,-15.5,8.11,.034,5);
  rail(V(-5,5.4,-18),V(3.1,5.4,-18));rail(V(-5,5.4,-18),V(-5,5.4,-13));
  rail(V(-1,5.4,-13),V(3.1,5.4,-13));
  const rise=5.4/34,run=15/34;
  for(let i=0;i<34;i++){
    const y=rise*(i+1),z=2-run*(i+.5);
    box(stone,0xc8b49d,-3,y-.13,z,4,.26,run);
    box(steel,0x887665,-3,y-.017,z+run*.5,4,.034,.018);
    box(lamps,0xffbd63,-3,y-.044,z+run*.5,3.97,.015,.013);
  }
  const rotation=new T.Quaternion().setFromAxisAngle(V(1,0,0),Math.atan2(5.4,15));
  box(stone,0x5d5150,-3,2.32,-5.5,4.07,.61,15.95,rotation);
  for(const x of [-5,-1])rail(V(x,0,2),V(x,5.4,-13));
  const benches=[[-3.85,10.5],[-3.85,15.6],[.1,-20]];
  for(const [x,z] of benches){
    box(stone,0x272222,x,.097,z,.97,.194,2.4);
    for(const sign of [-1,1]){
      box(stone,sign===1?0xe4983c:0x63574d,x,.3,z+sign*.648,1.13,.359,1.282);
      box(stone,sign===1?0xf9b953:0x827567,x,.494,z+sign*.648,1.14,.036,1.283);
    }
  }
  surface(balustrade,facets(`
    float f=pow(max(0.,1.-abs(dot(v,N))),3.);
    gl_FragColor=vec4(mix(tint,foyer(p,r,.02),.56+.43*f),.116+.38*f);
  `,true)).renderOrder=2;

  // Water, a small marina beyond the harbour windows and the folded
  // ridgeline across the bay. All geometry is local to this chapter.
  const sea=facets(`
    vec2 uv=p.xz*vec2(1.9,4.);
    float h=grain(uv+vec2(seconds*.4,seconds*.68));
    float w=grain(uv*2.6-vec2(0.,seconds*.74));
    vec3 ripple=normalize(vec3((h-.5)*.35,1.,(w-.5)*.29));
    vec3 spec=reflect(v,ripple);
    float gleam=pow(max(0.,dot(spec,sunRay)),140.);
    vec3 c=mix(vec3(.028,.155,.22),vec3(.48,.68,.78),pow(1.-abs(dot(v,ripple)),3.));
    c+=vec3(1.,.79,.4)*gleam*1.55;
    c*=.9+.18*w;
    gl_FragColor=vec4(mix(c,c*vec3(.8,.64,.68),gold)*(.27+.73*lightLevel),1.);
  `);
  const ocean=new T.PlaneGeometry(740,740);ocean.rotateX(-Math.PI/2);ocean.translate(0,-6.5,0);
  sea.vertexColors=false;
  sea.vertexShader=vertexShader.replace('tint=color','tint=vec3(1.)');
  scene.add(new T.Mesh(ocean,sea));
  const buildings=[0xb0ada1,0x718184,0xdfd4c6,0x919493,0xb15e52,0xf1e8de,0xdda66a];
  box(outside,0x514d48,-64,-6.2,0,115,2.9,57);
  box(outside,0x5f6162,-58,-6,92,255,4,26);
  box(outside,0x5f6162,0,-6,-91,255,4,26);
  for(let i=0;i<80;i++){
    const x=i<41?-34-random()*65:random()*185-98;
    const z=i<41?random()*44-22:(i%2?-1:1)*(85+random()*13);
    const h=5+random()*8,w=6+random()*7;
    box(outside,buildings[i%7],x,-4.5+h/2,z,8,h,w);
    box(outside,0x535965,x,h-4.37,z,8.21,.32,w+.23);
    box(outside,0x65777b,x+2,h-3.75,z,1.9,.93,2.2);
    box(outside,0x3d5056,x-2,h-3.6,z+w*.28,.36,1.76,.43);
    for(let j=0;j<Math.floor(h/2.75);j++){
      const y=-2.5+j*2.75;
      for(let k=0;k<4;k++){
        const shade=[0x273541,0x476071,0x384956,0x8a9aa2][(i*21+j*7+k*k)%4];
        const px=x+(k-1.5)*1.91,pz=z-Math.sign(z)*w*.5;
        box(outside,shade,x+4.01,y,z+(k-1.5)*w*.231,.1,1.37,w*.173);
        box(outside,shade,px,y,pz,1.35,1.4,.13);
        box(outside,0xc4c7c1,px,y-.719,pz,1.48,.085,.34);
      }
    }
  }
  const hulls=[];
  for(const side of [-1,1]){
    box(outside,0x887867,-4,-6.15,side*48,76,.75,2.6);
    for(let i=0;i<11;i++){
      const x=i*6-34,z=side*(42+random()),l=3+random();
      const p=V(x,-5.55,z-side*l);
      const mast=3.3+random()*4.7;
      const cabin=i%4===0?0xf1c041:i%4===1?0x728b93:0xe2deda;
      panel(hulls,V(x-1.52,-5.63,z+side*l),V(x+1.52,-5.63,z+side*l),
        V(x+1.61,-5.63,z-side*l*.5),V(x-1.61,-5.63,z-side*l*.5),0xc8b798);
      panel(hulls,V(x-1.61,-5.63,z-side*l*.5),V(x+1.61,-5.63,z-side*l*.5),p,p,0xe7e2d8);
      beam(V(x,mast,z),p,.031,0xb0ada5,outside);
      for(const sign of [-1,1]){
        const a=V(x+sign*1.52,-5.63,z+side*l);
        const b=V(x+sign*1.61,-5.63,z-side*l*.5);
        const c=V(x+sign*1.24,-6.62,z-side*l*.48);
        const d=V(x+sign*1.16,-6.62,z+side*l);
        panel(hulls,a,b,c,d,0xf8f7ec);panel(hulls,b,p,V(x,-6.6,z-side*l*.89),c,0xeae9df);
        beam(V(x,mast,z),a,.029,0xa5a29a,outside);
        beam(a,b,.056,0x445a6d,outside);
        beam(p,b,.056,0x445a6d,outside);
        beam(a,V(x+sign*1.7,-5.72,side*47),.032,0x525152,outside);
      }
      box(outside,i%3?0xf0f1e9:0xecb825,x,-5.72,z+side*.69,2.9,.5,l*1.4);
      box(outside,cabin,x,-5.18,z+side*.7,2.44,.7,2.76);
      box(outside,0xedeeeb,x,-4.76,z+side*.7,2.53,.11,2.8);
      for(const k of [-1,0,1])box(outside,0xd0cfc7,x+k*.82,-5.15,z-side*.69,.08,.4,.07);
      box(outside,0x334962,x,-5.14,z+side*.7,2.46,.36,2.77);
      box(outside,0xc1c6c8,x,(mast-5.61)/2,z,.078,mast+5.61,.078);
      box(outside,0xdfe0d3,x,2.28,z,3,.057,.057);
      box(outside,i%3?0x34608a:0xae3f32,x,-3.6,z+side*1.49,.25,.27,3.15);
    }
  }
  surface(hulls,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  for(let i=0;i<800;i++){
    const point=(k,s)=>{
      const a=k*Math.PI/400;
      const h=25+13*Math.sin(6*a)+7*Math.cos(15*a)+3.1*Math.cos(49*a)+1.2*Math.sin(97*a)+.88*Math.cos(221*a);
      const r=235+46*s+14*Math.cos(23*a);
      return V(r*Math.cos(a),-8+h*s,r*Math.sin(a));
    };
    panel(mountains,point(i,0),point(i+1,0),point(i+1,.83),point(i,.83),random()<.56?0x5f737c:0x73838f);
    panel(mountains,point(i,.83),point(i+1,.83),point(i+1,1),point(i,1),random()<.28?0xc6d3df:0x8695a6);
  }
  surface(mountains,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  for(const [material,items] of materials){
    const batch=new T.InstancedMesh(new T.BoxGeometry(),material,items.length);
    for(let i=0;i<items.length;i++){
      batch.setMatrixAt(i,items[i][0]);batch.setColorAt(i,items[i][1]);
    }
    batch.castShadow=material!==lamps&&material!==outside;
    batch.receiveShadow=batch.castShadow;
    scene.add(batch);
  }
  const views=[
    [1.53,11.87,.43,.296],
    [-2.25,6.84,2.04,.47],
    [-2.28,5.63,.045,.267],
    [-3.2,19.25,Math.PI+.37,-.103]
  ];
  function teleportTarget(x,z){
    if(x< -6.78||x>7.6||Math.abs(z)>23.55)return false;
    if(x> -5.34&&x<-.66&&z> -6.3&&z<2.31)return false;
    return !benches.some(([a,b])=>Math.abs(x-a)<.84&&Math.abs(z-b)<1.59);
  }
  function resolve(x,z,nx,nz){
    if(teleportTarget(nx,z))x=nx;
    if(teleportTarget(x,nz))z=nz;
    return {x,z};
  }
  return {views,labels:['Foyer landing','Quasi-brick wall','Grand stair','Harbour window'],
    resolve,teleportTarget,
    setSun(sun){
      uniforms.sunRay.value.copy(sun.direction);uniforms.lightLevel.value=sun.daylight;
      uniforms.gold.value=sun.warmth;
    },
    update(seconds){uniforms.seconds.value=seconds}
  };
}
