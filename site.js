import * as T from 'three';

const {sin,cos,min,max,hypot,abs,PI}=Math;
const {smoothstep,clamp}=T.MathUtils;
const TAU=2*PI;
const path=x=>-1.49-.302*x+.039*max(-x-7,0)**2+.056*max(x-7,0)**2;
const blend=(a,b,k)=>min(a,b)-max(k-abs(a-b),0)**2/(4*k);
const tasting=2.79;
function floor(x,z){
  const a=hypot(x,z+1.49)-2.17;
  const b=hypot(x,z-tasting)-2.58;
  const c=hypot(x,z+4.56)-1.355;
  const slope=x<0?.302+.078*max(-x-7,0):.302-.112*max(x-7,0);
  const d=hypot((z-path(x))/Math.sqrt(1+slope*slope),max(0,abs(x)-16))-.988;
  return blend(blend(blend(a,b,.24),c,.24),d,.14);
}
function wallHeight(x,z) {
  const north=1-smoothstep(z-path(x),-.48,.48);
  const open=north*(1-smoothstep(x,-5.9,-1.5))+(1-north)*smoothstep(x,2.5,5.65);
  const height=1.29-.36*smoothstep(z,2.8,5.4)+.04*sin(.67*x+z);
  return (height-.98*open)*(1-smoothstep(abs(x),7,15.98));
}
export function ground(x,z){
  const edge=floor(x,z), r=hypot(x,z);
  const rise=wallHeight(x,z);
  const a=smoothstep(edge,.035,.14), b=smoothstep(edge,.06,2.4);
  const noise=sin(x*.83-z*.47)*.069+.052*sin(z*1.17+x*.92)+.029*sin(3*x+.73*z);
  return a*max(-.042,rise-.058)+b*(noise+.10-.4*smoothstep(z,3,8))-
    max(0,r-9)*(.166+.24*smoothstep(z,1,12))*smoothstep(edge,.27,4.9)-.009;
}
function clayTexture(){
  const el=document.createElement('canvas');el.width=el.height=384;
  const g=el.getContext('2d'), pixels=g.createImageData(384,384);
  let seed=7002;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let y=0;y<384;y++)for(let x=0;x<384;x++){
    const i=(y*384+x)*4;
    const c=229+43*(rand()-.5)+3*sin(.7*x)+2*sin(.3*y+.17*x)+4*sin(.08*x+3*sin(y*.025))-(rand()<.011?rand()*88:0);
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=c;pixels.data[i+3]=255;
  }
  g.putImageData(pixels,0,0);
  const texture=new T.CanvasTexture(el);texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}

// Follow the cut in the hillside with three soldier courses of fluted clay brick.
// Trace the level set so each curved junction is shared by the path, walls and bank.
function contour(){
  let x=0,z=tasting+2.58;
  const loop=[];
  for(let j=0;j<4400;j++){
    const d=floor(x,z);
    const dx=(floor(x+.001,z)-d)*1000,dz=(floor(x,z+.001)-d)*1000;
    const l=hypot(dx,dz)||1;
    x-=dx*d/l;z-=dz*d/l;
    if(j>100 && hypot(x,z-tasting-2.58)<.022)break;
    loop.push([x,z]);x+=.029*dz/l;z-=.029*dx/l;
  }
  const n=Math.round(loop.length*.029/.102);
  const sample=j=>{
    const u=j*loop.length/n, i=Math.floor(u), f=u-i;
    const a=loop[i%loop.length],b=loop[(i+1)%loop.length];
    return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
  };
  return Array.from({length:n+1},(_,i)=>sample(i));
}
function walls(scene,glazing) {
  const outline=contour(),clay=clayTexture();
  const brick=new T.BoxGeometry(1,1,1);
  const instances=[];
  function block(x,y,z,w,h,d,rot,color){
    const t=new T.Object3D();t.scale.set(w,h,d);t.rotation.y=rot;t.position.set(x,y,z);
    t.updateMatrix();instances.push([t.matrix,color]);
  }
  for(let i=0;i<outline.length-1;i++) {
    const [ax,az]=outline[i],[bx,bz]=outline[i+1];
    const x=(ax+bx)/2,z=(az+bz)/2,w=hypot(bx-ax,bz-az);
    const top=wallHeight(x,z);
    if(top<.035)continue;
    const rot=Math.atan2(az-bz,bx-ax),dx=sin(rot),dz=cos(rot);
    const N=Math.max(1,Math.ceil(top/.476)),h=top/N;
    const mirror=x<-2 && z>path(x) && x>-9;
    const col=new T.Color(mirror?0xe6cabc:0xf1d2b4);
    block(x+dx*.114,(top-.065)*.5,z+dz*.114,w*1.16,top+.010,.128,rot,col.clone().multiplyScalar(.56));
    for(let j=0;j<N;j++){
      const offset=.03+sin(i*.82+j*.055)*.005;
      const c=col.clone().multiplyScalar((.91+sin(i*22.45+j*49.1)*.068+.034*cos(i*.37-j*1.3))*(j===0?.85:1));
      block(x+dx*offset,h*(j+.5)-(j===0?.015:0),z+dz*offset,w*.938,h-.008+(j===0?.029:0),.13,rot+.173+.043*sin(i*.26),c);
    }
  }
  // Mortar recesses, weathered reveals and darkening near the path.
  const surface=glazing(new T.MeshStandardMaterial({map:clay,bumpMap:clay,bumpScale:.0035,roughness:.70}));
  const applyGlass=surface.onBeforeCompile;
  surface.onBeforeCompile=shader=>{
    applyGlass(shader);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 seam=min(vMapUv,1.-vMapUv);
      float wallOcclusion=mix(.49,1.,smoothstep(-.02,.24,pavilionXYZ.y));
      wallOcclusion*=.76+.24*smoothstep(.0,.008,seam.y);
      wallOcclusion*=.77+.23*smoothstep(.0,.045,seam.x);
      diffuseColor.rgb*=wallOcclusion;
    `);
  };
  const line=new T.InstancedMesh(brick,surface,instances.length);
  line.name='Stacked clay • retaining wall';
  instances.forEach(([m,c],i)=>{line.setMatrixAt(i,m);line.setColorAt(i,c);});
  line.castShadow=line.receiveShadow=true;scene.add(line);
}

function surface(scene,glazing,gravel) {
  gravel.wrapS=gravel.wrapT=T.RepeatWrapping;gravel.anisotropy=8;
  const base=new T.PlaneGeometry(1,1,234,160);
  base.rotateX(-PI/2);
  const pos=base.getAttribute('position'),uv=base.getAttribute('uv');
  const colors=[];
  const stretch=(s,k)=>s*(k+Math.pow(2*s,10)*46);
  for(let i=0;i<pos.count;i++){
    const x=stretch(pos.getX(i),27),z=stretch(pos.getZ(i),18);
    const d=floor(x,z),r=hypot(x,z),y=ground(x,z);
    pos.setXYZ(i,x,y,z);
    uv.setXY(i,x*.502,z*.502);
    const c=new T.Color(0xffeedc);
    const earth=new T.Color(0x986046).lerp(new T.Color(0xbaa773),smoothstep(r,7,16)*.82);
    const v=.94+.045*cos(x*4+sin(z*3))+.034*sin(9*z-3*x)+.03*cos(16*x+21*z);
    c.lerp(earth,smoothstep(d,.005,.094));
    c.multiplyScalar(v*(.63+.37*smoothstep(abs(d),.0,.38))*(1-.16*(1-smoothstep(r,3,7.4))));
    const tableAO=hypot(x,z-tasting);
    c.multiplyScalar(.96-.34*smoothstep(tableAO,1.34,1.96)*(1-smoothstep(tableAO,2.24,2.82)));
    colors.push(c.r,c.g,c.b);
  }
  base.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  base.computeVertexNormals();
  const mat=glazing(new T.MeshStandardMaterial({map:gravel,bumpMap:gravel,bumpScale:.006,vertexColors:true,roughness:.94}));
  const land=new T.Mesh(base,mat);land.receiveShadow=true;land.castShadow=true;land.name='Gravel path and planted hillside';scene.add(land);
}

function furniture(scene,glazing,obstacles){
  const mat=glazing(new T.MeshStandardMaterial({roughness:.84,vertexColors:true,side:T.DoubleSide}));
  const shade=mat.onBeforeCompile;
  mat.onBeforeCompile=shader=>{
    shade(shader);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 coord=(pavilionXYZ.xz+pavilionXYZ.y*vec2(1.,-.72))*460.;
      float fuzz=fract(52.982*fract(dot(floor(coord),vec2(.0671,.00584))));
      diffuseColor.rgb*=.86+.28*fuzz;
      diffuseColor.rgb*=.68+.32*smoothstep(.43,.58,pavilionXYZ.y)+.24*(1.-smoothstep(.28,.45,pavilionXYZ.y));
    `);
  };
  const p=[],n=[],col=[],idx=[];
  function add(geo,color,x,y,z,phi=0,tilt=0,scale=[1,1,1]){
    geo.scale(...scale);geo.rotateX(tilt);geo.rotateY(phi);geo.translate(x,y,z);
    const {position:P,normal:N}=geo.attributes;
    const v=p.length/3;
    for(let j=0;j<P.count;j++){
      p.push(P.getX(j),P.getY(j),P.getZ(j));
      n.push(N.getX(j),N.getY(j),N.getZ(j));
      const occ=.77+.23*smoothstep(P.getY(j),.08,.52);
      col.push(color.r*occ,color.g*occ,color.b*occ);
    }
    if(geo.index)for(let j=0;j<geo.index.count;j++)idx.push(v+geo.index.getX(j));
    else for(let j=0;j<P.count;j++)idx.push(v+j);
    geo.dispose();
  }
  const timber=new T.Color(0xba8754), brass=new T.Color(0xc79256),slate=new T.Color(0x59464a);
  const round=(r,h,segments=24)=>new T.CylinderGeometry(r,r*.993,h,segments);
  function table(x,z,h,r){
    add(round(r,.032,48),new T.Color(0x806253),x,h,z);
    add(round(r*.99,.009,48),brass,x,h-.018,z);
    for(let i=0;i<3;i++){
      const a=TAU*i/3;
      add(round(.017,h,7),timber,x+r*.67*sin(a),h/2,z+r*.67*cos(a));
    }
    obstacles.push({x,z,r});
  }
  for(let s=0;s<5;s++){
    const a=(s-2)*1.095;
    const seatColor=[0x614852,0x696366,0x443943,0x625a60,0x563d44][s];
    const point=(t,r)=>[sin(t)*r,tasting+cos(t)*r];
    for(let j=-1;j<=1;j++){
      const [x,z]=point(a+j*.287,2.07);
      obstacles.push({x,z,r:.43});
    }
    // Swept oval cushions, sandwiched piping and oak bases.
    for(let k=0;k<3;k++){
      const start=p.length/3,N=22,H=12;
      const C=k===0?timber:k===1?new T.Color(seatColor):new T.Color(0x968687);
      for(let i=0;i<=N;i++) for(let j=0;j<=H;j++){
        const u=i/N*2-1,t=a+u*.439,b=TAU*j/H;
        const end=Math.sqrt(max(.001,1-Math.pow(u,8)));
        const [x,z]=point(t,2.07+(.423+(k===2?.002:0))*cos(b)*end);
        const cy=[.245,.355,.35][k],hy=[.042,.105,.006][k];
        p.push(x,cy+hy*sin(b)*end,z);
        const normal=new T.Vector3(sin(t)*cos(b),sin(b)*.421/hy,cos(t)*cos(b)).normalize();
        n.push(normal.x,normal.y,normal.z);col.push(C.r,C.g,C.b);
        if(i<N && j<H){
          const m=start+i*(H+1)+j;
          idx.push(m,m+H+1,m+1,m+1,m+H+1,m+H+2);
        }
      }
    }
    for(const t of [a-.31,a+.31])for(const r of [1.84,2.32]){
      const [x,z]=point(t,r);add(round(.032,.25,8),timber,x,.12,z);
    }
    for(let j=-1;j<2;j++){
      const angle=a+j*.273, [x,z]=point(angle,2.30);
      const color=new T.Color(j===0&&s===2?0x755e56:seatColor).multiplyScalar(1.35+.19*sin(32*a+j));
      add(new T.SphereGeometry(1,24,16),color,x,.672+.019*cos(a+j),z,angle,.16,[.336,.298,.191]);
    }
  }
  table(-.84,tasting+.35,.415,.416);table(.79,tasting+.34,.446,.425);
  table(.00,tasting+.94,.387,.36);
  // Curved service credenza, fluted oak and dark worktop.
  for(let j=-24;j<=24;j++){
    const a=j*.075;
    add(new T.BoxGeometry(.089,.898,.407),timber.clone().multiplyScalar(.98+.11*sin(19*j)),
      sin(a)*.999,.45,-4.56-cos(a)*.999,-a);
    if(j%5===0)obstacles.push({x:sin(a)*.995,z:-4.56-cos(a)*.995,r:.27});
  }
  const arc=new T.RingGeometry(.765,1.223,72,1,PI/2-1.846,3.692);
  arc.rotateX(-PI/2);
  add(arc,slate,0,.905,-4.56);
  const geometry=new T.BufferGeometry();
  for(const [k,b] of [['position',p],['normal',n],['color',col]])geometry.setAttribute(k,new T.Float32BufferAttribute(b,3));
  geometry.setIndex(idx);
  const mesh=new T.Mesh(geometry,mat);mesh.castShadow=mesh.receiveShadow=true;
  mesh.name='Tasting lounge and service area';scene.add(mesh);
}

export function buildSite(scene,glazing,roof,textures) {
  const obstacles=roof.columns.map(({x,z})=>({x,z,r:.081}));
  surface(scene,glazing,textures.gravel);
  walls(scene,glazing);
  furniture(scene,glazing,obstacles);
  function freedom(x,z){
    let r=min(-floor(x,z),15.83-abs(x));
    for(const o of obstacles)r=min(r,hypot(x-o.x,z-o.z)-o.r);
    return r;
  }
  function resolve(oldX,oldZ,x,z){
    const d=freedom(x,z);
    if(d>=.211)return {x,z};
    // Never translate the headset to compensate for a real physical step.
    if(d<.03 && d>=freedom(oldX,oldZ))return {x,z};
    const gx=freedom(x+.004,z)-d,gz=freedom(x,z+.004)-d;
    const len=hypot(gx,gz)||1;
    const climb=min(.214-d,hypot(x-oldX,z-oldZ));
    const ax=x+gx/len*climb,az=z+gz/len*climb;
    return freedom(ax,az)>.199?{x:ax,z:az}:{x:oldX,z:oldZ};
  }
  return {ground,clear:(x,z)=>floor(x,z)-.177,resolve,teleportTarget:(x,z)=>freedom(x,z)>.23};
}
