import * as T from 'three';

// Fjordenhus • the two public halls and the water courts, in metres.
// The plan is an interpretation, not a survey. The same four centres drive
// the intersections of the drums, the floor slabs and the walking limits.
const {sin, cos, PI, hypot, min, max, atan2, abs} = Math;
const TAU = 2 * PI, sea = -1.28, radius = 10.6, floor = 8.18;
const drums = [[0,0], [16,6], [-16,1.5], [10,-11]];
const point = ([x,z],r,a,y) => [x+r*sin(a), y, z+r*cos(a)];
const clamp = (v,a=0,b=1) => max(a,min(b,v));
const gray = g => [g,g,g];
function randomSource(){
  let state = 91532541;
  return () => ((state = Math.imul(1664525,state)+1013904223|0)>>>0)/4294967296;
}

// Baked per-texel firing variations, aggregate, lime mortar and recessed
// beds. The coarse and fine noise tiles share a period at every octave.
function surface(brick,random){
  const n=brick ? 1024 : 512;
  const pixels=new Uint8Array(n*n*4);
  const bump=new Uint8Array(n*n);
  const noise=Float32Array.from({length:n*n},()=>random()-.5);
  const clay=['914e34','9b5235','7c4537','985133','b9794d','ac6343',
    '69473c','6a534c','7d553f','b19179','b89e82','d0a171','a74d2e',
    '5e4843','c28050','b37553','955138','764742','6b7974','463532'];
  const palette=clay.map(h=>h.match(/../g).map(k=>parseInt(k,16)));
  const courses=Array.from({length:64},()=>Array.from({length:24},()=>
    palette[Math.floor(random()*palette.length)]));
  function value(x,y,s){
    const u=x%s/s,v=y%s/s,i=x-x%s,j=y-y%s,k=(i+s)%n,l=(j+s)%n;
    return (1-v)*((1-u)*noise[i+n*j]+u*noise[k+n*j])+v*((1-u)*noise[i+n*l]+u*noise[k+n*l]);
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x, t=noise[i], r=value(x,y,4), f=value(x,y,16), h=value(x,y,64);
    let light,depth;
    if(brick){
      const row=y>>4, u=(24+x*24/n+(row%2)*.5+r*.03+t*.02)%24, v=(y%16+r*.7+t*.7)/16;
      const e=min((.5-abs(.5-u%1))*42.67,(.5-abs(.5-v))*16);
      const mix=clamp((e-.65)*1.3);
      const tile=courses[row][Math.floor(u)];
      const grain=t*30+r*26+f*31+h*21;
      for(let k=0;k<3;k++)pixels[i*4+k]=clamp(tile[k]*mix+(187-11*k)*(1-mix)+grain,0,255);
      depth=56+136*clamp((e-.5)*.6)+grain*.8;
    }else{
      light=t*16+r*9+f*11+h*12+value(x,y,128)*12;
      depth=134+light;
      for(let k=0;k<3;k++)pixels[i*4+k]=clamp(187+light-k*6,0,255);
    }
    pixels[i*4+3]=255;bump[i]=clamp(depth,0,255);
  }
  function map(bytes,format,srgb){
    const tex=new T.DataTexture(bytes,n,n,format);
    if(srgb)tex.colorSpace=T.SRGBColorSpace;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.generateMipmaps=true;tex.anisotropy=4;
    tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
    tex.needsUpdate=true;
    return tex;
  }
  return {map:map(pixels,T.RGBAFormat,true),bumpMap:map(bump,T.RedFormat,false),bumpScale:brick?.012:.003};
}

// Parametric patches share vertices within each patch, preserving smooth
// reveals while keeping the arrises of the masonry sharp.
function batch(){
  const vertices=[],uv=[],colors=[],indices=[];
  function patch(cols,rows,at){
    const start=vertices.length/3;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const [p,u,v,c]=at(i/cols,j/rows);
      vertices.push(...p);uv.push(u,v);colors.push(...c);
      if(i&&j){
        const k=start+j*(cols+1)+i;
        indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
      }
    }
  }
  function mesh(scene,material,shadows=true){
    const g=new T.BufferGeometry();
    for(const [key,list,d] of [['position',vertices,3],['uv',uv,2],['color',colors,3]])
      g.setAttribute(key,new T.Float32BufferAttribute(list,d));
    g.setIndex(indices);g.computeVertexNormals();
    const obj=new T.Mesh(g,material);
    obj.castShadow=obj.receiveShadow=shadows;
    scene.add(obj);return obj;
  }
  return {patch,mesh};
}

function instances(scene){
  const rod=[],block=[],ball=[];
  const up=new T.Vector3(0,1,0);
  function bar(a,b,r,c){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a));
    const mid=new T.Vector3(...a).addScaledVector(v,.5);
    const scale=new T.Vector3(r,v.length(),r);
    rod.push([mid,new T.Quaternion().setFromUnitVectors(up,v.normalize()),scale,c]);
  }
  function box(x,y,z,w,h,d,c,a=0){
    block.push([new T.Vector3(x,y,z),new T.Quaternion().setFromAxisAngle(up,a),new T.Vector3(w,h,d),c]);
  }
  function orb(x,y,z,w,h,d,c){
    ball.push([new T.Vector3(x,y,z),new T.Quaternion(),new T.Vector3(w,h,d),c]);
  }
  function finish(material,shadows=true){
    for(const [items,geo] of [[rod,new T.CylinderGeometry(1,1,1,4,1,true)],
        [block,new T.BoxGeometry()], [ball,new T.IcosahedronGeometry(1,0)]]){
      if(!items.length)continue;
      const obj=new T.InstancedMesh(geo,material,items.length);
      items.forEach(([p,q,s,c],i)=>{
        obj.setMatrixAt(i,new T.Matrix4().compose(p,q,s));
        obj.setColorAt(i,new T.Color(c));
      });
      obj.castShadow=obj.receiveShadow=shadows;
      scene.add(obj);
    }
  }
  return {bar,box,orb,finish};
}

export function build(scene,renderer){
  const random=randomSource(),brick=batch(),stone=batch(),glass=batch();
  const trim=instances(scene), detail=instances(scene), lamps=instances(scene), town=instances(scene);
  const bronze=0x675441,steel=0x928d82,dark=0x383533;
  const light={value:1}, sun={value:new T.Vector3(-.83,.46,.31)};
  const heights=[26.7,25.45,26.15,26.5];
  // Subtract each neighbour's covered interval from this drum. First
  // unwrap across an interval already covered by another drum.
  function arcs(center){
    const intervals=drums.filter(p=>p!==center).map(([x,z])=>{
      const dx=x-center[0],dz=z-center[1];
      const a=atan2(dx,dz), w=Math.acos(clamp(hypot(dx,dz)/(2*radius)));
      return [a-w,a+w];
    }).filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]);
    let end=intervals[0][1];
    intervals.push(intervals[0].map(a=>a+TAU));
    const free=[];
    for(const [a,b] of intervals.slice(1)){
      if(a>end+.012)free.push([end,a]);
      end=max(b,end);
    }
    return free;
  }
  function firing(y,shade){
    const blue=clamp((y-14)/12),wet=clamp((1-y)/2.3);
    return [(1-.22*blue-.21*wet)*shade,(1+.07*blue+.1*wet)*shade,(1+.29*blue+.07*wet)*shade];
  }
  for(const [id,center] of drums.entries()){
    const height=heights[id];
    for(const [lo,hi] of arcs(center)){
      const count=max(1,Math.round((hi-lo)*radius/9.7));
      for(let i=0;i<count;i++){
        const da=(hi-lo)/count, l=lo+da*i,r=l+da;
        const entrance=id===0 && l<0 && r>0;
        const a=entrance?0:(l+r)/2;
        const half=entrance?.333:min(.308,(r-l)*.338);
        const sill=(id!==0&&i%3===2)?1.12:sea;
        const top=height-(entrance?1.8:1.5+random()*5.5);
        const inner=8.5;
        // The lower ellipse continues beneath the water at the tall openings.
        const mid=sill>0?(sill+top)/2:sea;
        const h=top-mid;
        const phi0=sill>0?-PI/2:0;
        function section(t){
          const p=phi0+t*(PI/2-phi0);
          return [mid+h*sin(p),half*cos(p)];
        }
        for(const s of [-1,1]){
          const edge=s>0?r:l;
          for(const rad of [radius,inner]){
            const wall=(u,y,w)=>{
              const theta=edge+(a+s*w-edge)*u;
              return [point(center,rad,theta,y),rad*theta/6,y/4.8,
                firing(y,(rad===inner?.88:1)*(.86+.14*sin(u*PI))*(1-.28*clamp((sea+.6-y)*2)))];
            };
            brick.patch(6,22,(u,v)=>wall(u,...section(v)));
            brick.patch(6,1,(u,v)=>wall(u,top+v*(height-top),0));
            if(sill>0)brick.patch(6,2,(u,v)=>wall(u,sea+v*(sill-sea),0));
          }
          brick.patch(4,22,(u,v)=>{
            const [y,w]=section(v);
            const theta=a+s*w*(1+.03*sin(u*PI));
            return [point(center,radius+(inner-radius)*u,theta,y),u*.35,y/4.8,
              firing(y,.56+.36*(1-u)+.08*cos(u*TAU))];
          });
          // Return at the junction of two adjoining curved walls.
          if((i===0&&s<0)||(i===count-1&&s>0))brick.patch(1,6,(u,v)=>{
            const y=sea+(height-sea)*v;
            return [point(center,radius+(inner-radius)*u,edge,y),u*.35,y/4.8,firing(y,.8)];
          });
        }
        // Recessed office glazing, concave in plan with dark bronze profiles.
        const bottom=7.95;
        const start=Math.asin((bottom-mid)/h);
        const windowAt=(u,v,extra=0)=>{
          const phi=start+v*(PI/2-start),dy=mid+h*sin(phi),w=half*cos(phi);
          const b=2*u-1,rad=8.68+.88*b*b+extra;
          return point(center,rad,a+b*w*1.02,dy);
        };
        glass.patch(10,16,(u,v)=>{
          const p=windowAt(u,v);return [p,u,p[1],gray(1)];
        });
        for(let k=0;k<=4;k++)for(let j=0;j<14;j++)
          trim.bar(windowAt(k/4,j/14,.036),windowAt(k/4,(j+1)/14,.036),k===0||k===4?.063:.034,dark);
        for(let y=bottom;y<top;y+=4.45){
          const v=(Math.asin((y-mid)/h)-start)/(PI/2-start);
          for(let j=0;j<10;j++)trim.bar(windowAt(j/10,v,.03),windowAt((j+1)/10,v,.03),.068,dark);
        }
      }
    }
  }

  function disc(center,R,y,g,ambient){
    stone.patch(96,6,(u,v)=>{
      const p=point(center,.001+(R-.001)*v,u*TAU,y);
      return [p,p[0]/3.8,p[2]/3.8,gray(g*(1-ambient*Math.pow(v,5)))];
    });
  }
  for(const [id,center] of drums.entries()){
    const y=7.36+id*.035;
    disc(center,9.66,y,.84,.38);
    stone.patch(96,1,(u,v)=>[point(center,9.66,u*TAU,y+v*.61),u*15,v*.16,gray(.88)]);
    if(id>1)continue;
    const R=floor;
    stone.patch(96,1,(u,v)=>[point(center,R,u*TAU,sea+v*-sea),u*14,v*.35,gray(.51+.42*v)]);
    // Radially cut panels of stone with individual tones and fine joints.
    disc(center,R,-.014,.29,.2);
    for(let j=0;j<9;j++){
      const n=j===0?1:j<=2?12:j<=4?24:48;
      for(let k=0;k<n;k++){
        const tone=.96+random()*.095;
        stone.patch(96/n,2,(u,v)=>{
          const rad=(j+.003+.994*v)*R/9;
          const a=(k+u)*TAU/n+(j?(1-2*u)*.003/rad:0);
          const p=point(center,rad,a,0);
          return [p,p[0]/3.8,p[2]/3.8,gray(tone*(1-.31*(rad/R)**5))];
        });
      }
    }
  }
  function rail(path,n){
    for(let i=0;i<n;i++){
      const p=(u,y)=>path((i+u)/n,y);
      trim.bar(p(0,1.07),p(1,1.07),.037,steel);
      trim.bar(p(0,.082),p(1,.082),.021,bronze);
      if(i%4===0)trim.bar(p(0,0),p(0,1.07),.022,steel);
      for(const s of [-1,1]){
        const at=t=>p(.5+s*(.5-t*t*.99),.085+.96*t);
        for(let j=0;j<3;j++)detail.bar(at(j/3),at((j+1)/3),.0075,steel);
      }
    }
  }
  const axis=atan2(16,6), cross=8.544;
  function align(d,b,y){return [d*sin(axis)+b*cos(axis),y,d*cos(axis)-b*sin(axis)];}
  function deck(width,len,path){
    const panels=Math.ceil(len/1.45);
    for(let i=0;i<panels;i++){
      const tint=.94+.08*random();
      stone.patch(6,1,(u,v)=>{
        const p=path((u-.5)*width,(i+v*.995)/panels,.006);
        return [p,p[0]/3,p[2]/3,gray(tint*(.9+.1*sin(PI*u)))];
      });
    }
  }
  deck(3.75,34,(x,v,y)=>[x,y,7.6+34*v]);
  trim.box(0,-.244,24.6,3.74,.47,34,0x777267);
  deck(4.6,2.82,(x,v,y)=>align(cross+2.82*(v-.5),x,y));
  trim.box(...align(cross,0,-.645),4.6,1.28,2.82,0x908779,axis);
  for(const s of [-1,1]){
    rail((t,y)=>[1.81*s,y,7.96+33.43*t],96);
    rail((t,y)=>align(cross+1.42*(t-.5),s*2.24,y),5);
    trim.bar([s*1.66,sea,27],[s*1.66,0,27],.19,0x4a4846);
  }
  for(const [id,center] of drums.slice(0,2).entries()){
    const openings=id===0?[[0,.225],[axis,.285]]:[[axis+PI,.285]];
    openings.sort((a,b)=>a[0]-b[0]);
    for(let k=0;k<openings.length;k++){
      const [a,w]=openings[k], [b,h]=openings[(k+1)%openings.length];
      const span=b-h-(a+w)+(k===openings.length-1?TAU:0);
      rail((t,y)=>point(center,8.095,a+w+span*t,y),Math.ceil(span*25));
    }
  }

  // Circular service cores divide the foyer into entrances and water bays.
  const cores=[[-4.65,3.85,2.16],[-3.25,-5.06,2.08],[3.63,-3.55,2.38],
    [4.3,4.93,1.48],[13.42,11.49,2.24],[15.1,.18,2.04],[21.48,6.7,1.6]];
  for(const [x,z,r] of cores){
    brick.patch(64,10,(u,v)=>[point([x,z],r,u*TAU,v*7.54),u*TAU*r/6,v*7.54/4.8,
      gray(.97-.42*abs(2*v-1)**6)]);
    for(const h of [.045,7.29])
      for(let i=0;i<48;i++)trim.bar(point([x,z],r,i*TAU/48,h),point([x,z],r,(i+1)*TAU/48,h),.045,bronze);
  }
  // Meridian: separate brass faces and inward-facing luminous edges.
  for(let k=0;k<3;k++){
    const a=k*PI/3+.15;
    const loop=(u,r)=>[r*sin(u)*cos(a),4.71+r*cos(u),r*sin(u)*sin(a)];
    for(let j=0;j<88;j++){
      const from=j*TAU/88,to=(j+1)*TAU/88;
      trim.bar(loop(from,1.54),loop(to,1.54),.051,0xab7f4f);
      lamps.bar(loop(from,1.48),loop(to,1.48),.027,0xffe2ad);
    }
  }
  trim.bar([0,6.23,0],[0,7.38,0],.014,bronze);
  // Interlaced steel spirals above the second foyer, braced at each course.
  for(let j=0;j<22;j++){
    function spiral(t){
      const r=.06+t*t*3.44;
      return point(drums[1],r,j*2.39996+(j%2?1:-1)*(1-t)*5.2,2.72+t*4.69);
    }
    for(let i=0;i<40;i++)(j%6?detail:lamps).bar(spiral(i/40),spiral((i+1)/40),.024,
      j%6===0?0xffe8c6:j%3?0xb1aaa3:0x423b36);
  }
  for(let i=1;i<=8;i++){
    const t=i/8,r=.06+t*t*3.44,y=2.72+t*4.67;
    const count=16+i*4;
    for(let j=0;j<count;j++){
      const at=k=>point(drums[1],r,k*TAU/count,y);
      detail.bar(at(j),at(j+1),.015,0x756d61);
    }
  }
  lamps.orb(16,7.34,6,.59,.095,.59,0xffefcc);
  for(const [i,center] of drums.entries()){
    const h=7.36+i*.035;
    for(let j=0;j<10;j++){
      const a=TAU*j/10;
      detail.bar(point(center,5.3,a,h),point(center,5.3,a,h-.086),.115,dark);
      lamps.orb(...point(center,5.3,a,h-.085),.096,.018,.096,0xffe4bf);
    }
  }
  for(const [x,y,z,w] of [[0,4.7,0,37],[16,5.1,6,54]]){
    const glow=new T.PointLight(0xffdfb6,w,9.3,1.7);
    glow.position.set(x,y,z);scene.add(glow);
  }
  // Timber and concrete quay, opposite waterfront and distant wooded ridges.
  trim.box(0,-.895,54,107,1.78,25.4,0x93928b);
  for(let j=-11;j<=11;j++){
    trim.box(j*4.6,-.03,41.28,4.57,.17,.24,0xbcb3a9);
    if(abs(j)>0)trim.bar([j*4.6,sea,41.1],[j*4.6,.42,41.1],.16,0x5f5442);
  }
  // Two softly lit treelines behind the viaduct. Sample both ends at
  // the same azimuth to close the silhouette from every vantage point.
  const ridges=batch();
  for(let layer=0;layer<2;layer++){
    const foliage=Float32Array.from({length:2048},()=>random());
    ridges.patch(2048,2,(u,v)=>{
      const a=TAU*u,k=Math.round(2048*u)%2048;
      const n=foliage[k]+.58*foliage[(k+1)%2048];
      const w=a+layer*.7;
      const r=233+layer*83+11*sin(6*w)+v*(11+4*cos(13*a));
      const h=9+layer*14+4.3*sin(3*w)+3.1*cos(8*w)+1.32*cos(24*w)+.77*sin(54*w)+2.1*n;
      const c=new T.Color(layer?0x758c91:0x526956).toArray();
      return [point([0,0],r,a,sea-2+v*(h+2)),u,v,c.map(value=>value*(.68+.31*v+.19*n+.13*sin(28*a)))];
    });
  }
  ridges.mesh(scene,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),false);
  const townColors=[0xc58c6b,0xc5b6a3,0xaba096,0xba7659,0xd7d3c5,0x8c8883];
  for(let i=0;i<66;i++){
    const a=-1.35+i*.047;
    const r=106+random()*38;
    const [x,,z]=point([0,0],r,a,0), h=6+Math.floor(random()*6)*2.65;
    town.box(x,-1,z,21,2.6,37,0x655f54);
    town.box(x,h/2,z,10,h,14,townColors[i%townColors.length]);
    town.box(x,h,z,10.15,.4,14.4,0x535353);
    town.box(x-1,h+.74,z,4,1.4,6,0x8a8884);
    for(let y=2;y<h-1;y+=3.1){
      const tint=random()<.11?0xe8d1a5:0x57606a;
      for(const k of [-1,1])town.box(x+k*2.34,y,z-7.02,3.65,1.7,.16,tint);
      for(const k of [-1,1])town.box(x-5.02*Math.sign(x),y,z+3.3*k,.16,1.7,5,tint);
    }
  }
  // The low viaduct across the fjord and moored sailboats.
  town.box(0,14,-185,480,1.5,8,0x959493);
  for(let j=-10;j<=10;j++)town.box(j*23,6,-185,1.4,16,3,0x939497);
  for(let j=0;j<29;j++){
    const x=(j%2?1:-1)*(52+random()*23),z=random()*60-5;
    town.orb(x,-1.2,z,1.44,.86,4.42,0xf7f6ee);
    town.bar([x,sea,z],[x,7+random()*7,z],.047,0xe2e3e0);
    town.box(x,-.26,z,1.5,.49,2.78,0x758489);
  }
  town.finish(new T.MeshLambertMaterial(),false);
  trim.finish(new T.MeshPhongMaterial({specular:0x403c33,shininess:30}));
  detail.finish(new T.MeshPhongMaterial({specular:0x827b70,shininess:72}),false);
  lamps.finish(new T.MeshBasicMaterial(),false);
  const common={vertexColors:true,side:T.DoubleSide};
  brick.mesh(scene,new T.MeshPhongMaterial({...common,...surface(true,random),specular:0x161515,shininess:19}));
  stone.mesh(scene,new T.MeshPhongMaterial({...common,...surface(false,random),specular:0x24201b,shininess:24}));

  glass.mesh(scene,new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{day:light,solar:sun},
    vertexShader:`varying vec3 n,p;
      varying vec2 st;
      void main(){
        p=position;n=normal;st=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 n,p;
      varying vec2 st;
      uniform float day;
      uniform vec3 solar;
      void main(){
        vec3 v=normalize(p-cameraPosition);
        vec3 r=reflect(v,normalize(n));
        float y=max(r.y,0.);
        float west=pow(max(0.,dot(r,solar)),6.);
        vec3 sky=mix(vec3(.67,.74,.83),vec3(.095,.23,.46),1.-exp(-y*3.6));
        sky+=vec3(.67,.46,.31)*west;
        sky=mix(vec3(.34,.19,.165),sky,day);
        float inset=smoothstep(.0,.23,min(st.x,1.-st.x));
        float slab=fract((st.y-7.95)/4.45);
        float band=smoothstep(.02,.06,slab)*(1.-smoothstep(.85,.95,slab));
        float fixture=step(.9,fract(st.x*13.+.4*r.x))*step(.89,slab)*step(slab,.914);
        vec3 inside=vec3(1.,.68,.425)*(.45*fixture+(.05+.22*(1.-day))*band);
        vec3 lit=inside+sky*(.39+.22*r.y)*(.37+.63*inset)*(.68+.32*band);
        gl_FragColor=vec4(lit,1.);
        #include <colorspace_fragment>
      }`
  }));
  const reflections=harbor(scene,renderer,light,sun);
  const views=[
    [0,40.38,0,.268], [0,6.7,0,.345],
    [-5.64,.59,1.665,-.135], [10.35,3.88,-1.93,.533]
  ];
  function teleportTarget(x,z){
    const along=x*sin(axis)+z*cos(axis);
    const side=x*cos(axis)-z*sin(axis);
    if(!(abs(x)<1.54&&z>=7.12&&z<41.04 ||
      hypot(x,z)<7.81 || hypot(x-16,z-6)<7.81 ||
      abs(along-cross)<1.58&&abs(side)<1.92)) return false;
    for(const [a,b,r] of cores)if(hypot(x-a,z-b)<r+.29)return false;
    return true;
  }
  function resolve(x,z,nx,nz){
    if(teleportTarget(nx,nz))return {x:nx,z:nz};
    if(teleportTarget(nx,z))return {x:nx,z};
    if(teleportTarget(x,nz))return {x,z:nz};
    return {x,z};
  }
  return {views,labels:['Footbridge','Meridian','Water court','Fjord vortex'],resolve,teleportTarget,
    setSun(s){sun.value.copy(s.direction);light.value=s.daylight},
    update:reflections.update,dispose:reflections.dispose};
}

// A small, off-axis image of the real architecture seen through the water
// plane. Project it in world space, so both eyes can sample one reflection
// and the ripples can run at full speed between reflection updates.
function harbor(scene,renderer,light,sun){
  const target=new T.WebGLRenderTarget(512,352);
  const time={value:0},vp=new T.Matrix4(),mirror=new T.PerspectiveCamera(93,512/352,.08,650);
  const eye=new T.Vector3(),direction=new T.Vector3(),look=new T.Vector3();
  const prev=new T.Vector3(),ahead=new T.Vector3();
  const mat=new T.ShaderMaterial({
    uniforms:{moment:time,day:light,solar:sun,harborMap:{value:target.texture},reflectedVP:{value:vp}},
    vertexShader:`varying vec3 p;
      varying vec4 screen;
      uniform mat4 reflectedVP;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        p=world.xyz;
        screen=reflectedVP*world;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`varying vec3 p;
      varying vec4 screen;
      uniform sampler2D harborMap;
      uniform float moment,day;
      uniform vec3 solar;
      void main(){
        vec3 view=normalize(p-cameraPosition);
        vec2 a=p.xz;
        float t=moment;
        vec2 w=vec2(sin(dot(a,vec2(2.3,7.5))+1.13*t),
          cos(dot(a,vec2(6.1,-3.1))-.84*t));
        w+=vec2(cos(dot(a,vec2(-1.6,4.3))+.81*t),sin(dot(a,vec2(1.55,4.5))-1.12*t));
        vec2 capillary=vec2(sin(36.*a.y+4.*a.x+2.8*t+w.y),
          cos(18.*a.x-32.*a.y-2.3*t+w.x));
        w+=.6*capillary+.32*vec2(sin(65.*a.y+1.7*t),cos(57.*a.x-1.6*t));
        vec3 normal=normalize(vec3(.024*w.x,1.,.036*w.y));
        vec3 r=reflect(view,normal);
        float fresnel=pow(1.-max(0.,dot(-view,normal)),3.);
        vec2 uv=.5+.5*screen.xy/screen.w+w*vec2(.004,.011);
        vec2 edge=smoothstep(vec2(.0),vec2(.08),min(uv,1.-uv));
        vec3 haze=mix(vec3(.52,.31,.33),vec3(.52,.68,.83),day);
        vec3 reflection=mix(haze,texture2D(harborMap,uv).rgb,edge.x*edge.y*step(.0,screen.w));
        float dist=length(p-cameraPosition);
        vec3 water=mix(vec3(.012,.026,.032),vec3(.026,.119,.143),day);
        float shelter=smoothstep(6.,13.,min(length(a-vec2(-16.,1.5)),length(a-vec2(10.,-11.))));
        vec3 c=mix(water*(.43+.57*shelter),reflection,.28+.67*fresnel);
        float glints=pow(max(.0,dot(r,solar)),520.);
        c+=4.6*day*vec3(1.,.79,.53)*glints*shelter;
        c=mix(c,haze,smoothstep(120.,360.,dist));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
  const water=new T.Mesh(new T.PlaneGeometry(740,740),mat);
  water.rotation.x=-PI/2;water.position.y=sea;scene.add(water);
  let last=-Infinity,lastDay=-1;
  function update(now,camera){
    time.value=now;
    if(!camera || !renderer)return;
    const xr=renderer.xr,immersive=xr.isPresenting;
    const source=immersive?xr.getCamera():camera;
    // WebXRManager has already composed the rig into matrixWorld.
    // Recomputing the parentless ArrayCamera transform would lose the rig.
    if(immersive){
      eye.setFromMatrixPosition(source.matrixWorld);
      direction.set(0,0,-1).transformDirection(source.matrixWorld);
    }else{
      source.getWorldPosition(eye);
      source.getWorldDirection(direction);
    }
    const turn=ahead.dot(direction);
    if(now-last<(immersive?.115:.068)&&turn>.79&&prev.distanceToSquared(eye)<.5)return;
    if(now-last<.695&&turn>.9998&&prev.distanceToSquared(eye)<.002&&abs(light.value-lastDay)<.01)return;
    last=now;lastDay=light.value;
    prev.copy(eye);ahead.copy(direction);
    mirror.position.copy(eye);
    mirror.position.y=2*sea-eye.y;
    direction.y=-direction.y;
    mirror.up.set(0,1,0);
    mirror.lookAt(look.copy(mirror.position).add(direction));
    mirror.fov=immersive?119:camera.fov+18;
    mirror.aspect=immersive?1.21:camera.aspect;
    mirror.updateProjectionMatrix();mirror.updateMatrixWorld();
    vp.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    const current=renderer.getRenderTarget(),enabled=xr.enabled,pending=renderer.shadowMap.needsUpdate;
    try{
      xr.enabled=false;renderer.shadowMap.needsUpdate=false;
      water.visible=false;
      renderer.setRenderTarget(target);renderer.render(scene,mirror);
    } finally {
      renderer.setRenderTarget(current);
      water.visible=true;renderer.shadowMap.needsUpdate=pending;xr.enabled=enabled;
    }
  }
  return {update,dispose(){target.dispose()}};
}
