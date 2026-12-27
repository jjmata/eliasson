import * as THREE from 'three';

function rng(s) {
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Split each plant into several separately drawn, outward leaning sprays.
// The narrow blades at the path edge are geometry, so they also read from above.
function fieldNotes() {
  const size = 384, rand = rng(137);
  const atlas = document.createElement('canvas');
  atlas.width = 4 * size;
  atlas.height = 2 * size;
  const c = atlas.getContext('2d');
  const pick = a => a[Math.floor(rand()*a.length)];
  function spot(x,y,r,h,angle,col) {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, r, h, angle, 0, Math.PI*2);
    c.fill();
  }
  function reed(x,y, bend,h, end,tip, width,col) {
    c.beginPath();
    c.fillStyle=col;
    c.moveTo(x-width*.3,y);
    c.quadraticCurveTo(bend-width*.67,h,end,tip);
    c.quadraticCurveTo(bend+width*.67,h,x+width*.3,y);
    c.fill();
  }
  function bunch(i) {
    const shades=[
      ['#66642f','#8c8540','#a59957','#c4b567','#e3ce83','#fbdf92'],
      ['#555e33','#9e955a','#a6934e','#6e7c3f','#88955d','#dab778'],
      ['#b69550','#b9a054','#9a7f40','#d2b564','#e5c172','#ffe29c'],
      ['#4b582a','#737844','#4b6237','#828953','#999e67','#b1b874']
    ][i];
    for (let b=0;b<370;b++) {
      const d=2*rand()-1, lean=rand()*24;
      const x=26*d+17*(rand()-.5), reach=158*d+lean;
      const height=365*(.4+.59*rand())*(1-.52*d*d);
      const tip=height*(1-d*d*.93);
      const width=1.4+3.2*rand();
      const col = b < 125 ? pick(['#7b6433','#736032','#463c22','#a5824d']) : pick(shades);
      reed(x,-8,x+(reach-x)*(.29+.36*rand()),height,reach,tip,width,col);
    }
    // Delicate panicles on long stems against the sky.
    for(let n=0;n<(i===3?11:25);n++){
      const spread=(rand()-.5)*1.78;
      const top=266+rand()*67-88*spread*spread;
      const x0=spread*23, end=117*spread+20, ctrl=spread*46;
      const straw=pick(['#b99c54','#debb72','#e8d09a','#ffe5ac']);
      reed(x0,0,ctrl,top*.7,end,top,1.75,straw);
      const length=20+rand()*25;
      c.globalAlpha=.75;
      for(let i=0;i<18;i++){
        const t=rand();
        const x=end+(end-ctrl)*.25*t+(rand()-.5)*10*(1-t);
        spot(x,top+t*length,1.05+rand()*.76,2+rand()*5,-spread*.65+(rand()-.5)*.6,straw);
      }
      c.globalAlpha=1;
    }
  }
  function sage(i) {
    const leaves = ['#3e502c','#507047','#4c6130','#70805a','#698450','#829260','#97a573'];
    for (let branch=0;branch<47;branch++){
      const a=(rand()-.5)*2, spread=142*a, root=a*24;
      const y=(164+145*rand())*(1-.72*a*a);
      const ctrl=spread*(.43+rand()*.5);
      reed(root,-8,ctrl,y*.54,spread,y,3.7,'#696b39');
      for(let j=0;j<30;j++){
        const t=rand(), s=1-t;
        const x=root*s*s+2*s*t*ctrl+spread*t*t;
        const sign=rand()<.5?1:-1;
        const w=5+rand()*7;
        spot(x+sign*w, t*y, 3+rand()*3, w*1.44, -sign*(.3+rand()),pick(t>.72 ? leaves.slice(3):leaves));
      }
      if(branch%4===0 && i!==7) {
        const top=y+rand()*47+6;
        reed(spread*.9,y*.86,spread,top-20,spread,top,2.5,'#8f9659');
        for(let j=0;j<20;j++) {
          const lav=i===6;
          const dx=(rand()-.5)*(lav ? 9 : 29);
          spot(spread+dx, top+rand()*(lav?36:13)-dx*dx*.04, 2.1,3,-a*.2,
            lav ? pick(['#9788a7','#c6a9c5','#7d6b97']) : pick(['#ffedbe','#f2e1bf','#fff7e2','#cbbd85']));
        }
      }
    }
  }
  for (let i=0;i<8;i++) {
    c.save();
    c.translate((i%4+.5)*size, i<4 ? size-4 : size*2-4);
    c.scale(1,-1);
    c.beginPath(); c.rect(-size*.49,0,size*.98,size-8); c.clip();
    if(i<4) bunch(i); else sage(i);
    c.globalCompositeOperation='source-atop';
    const shade=c.createLinearGradient(0,0,0,size);
    shade.addColorStop(0,'rgba(21,14,8,.90)');
    shade.addColorStop(.27,'rgba(26,24,10,.40)');
    shade.addColorStop(.77,'rgba(49,41,25,0)');
    shade.addColorStop(1,'rgba(255,235,180,.20)');
    c.fillStyle=shade;
    c.fillRect(-size/2,0,size,size);
    c.restore();
  }
  const texture = new THREE.CanvasTexture(atlas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

export function plant(scene, ground, clear, outdoor) {
  const rand=rng(203577), TAU=2*Math.PI;
  const {cos,sin,min,max}=Math;
  const time={value:0};
  const layer=()=>({p:[],c:[],w:[],uv:[],ix:[]});
  const fans=layer(), stalks=layer(), contact=layer();
  const cover=fieldNotes();

  function make(data,name,material){
    const geo=new THREE.BufferGeometry();
    function attribute(key,values,size){
      geo.setAttribute(key,new THREE.Float32BufferAttribute(values,size));
    }
    attribute('position',data.p,3);
    attribute('color',data.c,data===contact ? 4 : 3);
    if(data.uv.length) attribute('uv',data.uv,2);
    if(data.w.length){
      attribute('flex',data.w,1);
      material.onBeforeCompile=s=>{
        s.uniforms.gardenSeconds=time;
        s.vertexShader='uniform float gardenSeconds; attribute float flex;\n'+s.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float drift = sin(position.z*1.7+position.x*.8-gardenSeconds*1.3);
          float ripple = sin(position.x*5.7+position.z*2.6-gardenSeconds*3.8);
          transformed.x += (drift + ripple*.25) * flex;
          transformed.z += (.6*ripple + .3*drift) * flex;`);
      };
    }
    geo.setIndex(data.ix);
    const mesh=new THREE.Mesh(geo,material);
    if (outdoor && data!==contact) material.color=outdoor;
    mesh.name=name;mesh.castShadow=data!==contact;
    scene.add(mesh);
  }

  function shadow(x,y,z,r,strength) {
    const base=contact.p.length/3;
    contact.p.push(x,y+.015,z);
    contact.c.push(.025,.013,.007,strength);
    const n=8;
    for(let i=0;i<n;i++){
      const a=i*TAU/n;
      const px=x+cos(a)*r, pz=z+sin(a)*r*.83;
      contact.p.push(px,ground(px,pz)+.013,pz);
      contact.c.push(.025,.013,.007,0);
      contact.ix.push(base,base+1+(i+1)%n,base+1+i);
    }
  }

  function spray(x,y,z,r,h,theta,kind,light){
    const u=cos(theta), v=sin(theta);
    const tipRise=h*(.88+.25*rand());
    const s=fans.p.length/3;
    const lift=kind<4?.031:.009;
    for(let j=0;j<4;j++){
      const t=j>>1, side=j%2 ? 1:-1;
      const depth=(t*.58-.045)*r;
      fans.p.push(x+side*r*u-depth*v,y+t*tipRise-.025,z+side*r*v+depth*u);
      fans.c.push(light,light,light);
      fans.w.push(t*lift*tipRise*1.9);
      const a=j%2 ? .99:.01, b=t?.987:.011;
      fans.uv.push(((kind%4)+a)*.25, (.5*(kind<4?1:0))+.5*b);
    }
    fans.ix.push(s,s+1,s+2,s+1,s+3,s+2);
  }

  const warm=[0xc49b53,0xb3a166,0xbfb372,0xffdd93,0xdeaa58].map(hex=>new THREE.Color(hex));
  const cool=[0x788644,0x73723c,0x96884f,0x778359,0xa6a863].map(hex=>new THREE.Color(hex));
  function vertex(x,y,z,col,l,flex=0) {
    stalks.p.push(x,y,z);
    stalks.c.push(col.r*l,col.g*l,col.b*l);
    stalks.w.push(flex);
  }
  function whiskers(x,y,z,r,h,dry,light,count) {
    for(let i=0;i<count;i++){
      const a=rand()*TAU, u=cos(a), v=sin(a);
      const reach=.28+.71*rand();
      const len=r*reach;
      const base=stalks.p.length/3;
      const color=(dry?warm:cool)[Math.floor(rand()*5)];
      const w=.002+.004*rand();
      const height=h*(.5+rand()*.55);
      const flex=height*.057;
      for (let j=0;j<2;j++){
        const q=j===0?w:-w;
        vertex(x+len*u*.08+q*v,y-.02,z+len*v*.08-q*u,color,light*.12);
      }
      for (let j=0;j<2;j++) {
        const q=j===0?w*.58:-w*.58;
        vertex(x+len*u*.52+q*v,y+height*.58,z+len*v*.52-q*u,color,light*.86,flex*.44);
      }
      vertex(x+len*u,y+height*(1-.73*reach**3),z+len*v,color,light*1.25,flex);
      stalks.ix.push(base,base+1,base+2, base+1,base+2,base+3, base+2,base+3,base+4);
    }
  }
  const wax=new THREE.Color(0x769785);
  function agave(x,y,z,r,light) {
    for(let i=0;i<21;i++){
      const a=i*2.4+rand()*.22;
      const u=cos(a),v=sin(a),age=i/20;
      const len=r*(.8+rand()*.2);
      const reach=len*(.1+.87*age);
      const top=len*(1.05-.76*age);
      const tone=light*(.65+rand()*.45)*(1-.18*age);
      const start=stalks.p.length/3;
      for(let seg=0;seg<4;seg++){
        const t=seg/3, w=len*[.045,.154,.104,.002][seg];
        const extension=reach*t, elev=top*t+Math.sin(Math.PI*t)*len*.1;
        for(let j=-1;j<=1;j++){
          vertex(x+u*extension+v*j*w, y-.016+elev+Math.abs(j)*w*.39, z+v*extension-u*j*w,
            wax, (.17+t*1.05)*tone*(j===0?.7:j===1?1.17:.95));
        }
        if(seg>0) for(let q=0;q<2;q++){
          const k=start+(seg-1)*3+q;
          stalks.ix.push(k,k+1,k+3,k+1,k+3,k+4);
        }
      }
    }
  }

  // A loose offset planting grid in drifts, leaving broad ribbons of exposed mulch.
  let extras=0, rosettes=0;
  for(let row=-28;row<=28;row++){
    for(let i=-25;i<=25;i++){
      const x=.73*(i+(row&1)*.5)+.22*(rand()-.5);
      const z=.646*row+.22*(rand()-.5);
      const radius=Math.hypot(x,z);
      if(radius>17.9 || rand() < .076) continue;
      const edge=clear(x,z);
      if(!(edge>.14)) continue;
      const y=ground(x,z);
      const drift=cos(.38*x-.2*z)+sin(.55*z+x*.06)+.62*sin(x*1.2+z*.5);
      const sun=THREE.MathUtils.smoothstep(radius,4,8);
      const light=(.72+rand()*.54)*(.38+.62*sun);
      const near=edge<1.65 || radius<8;
      if(edge>.41 && rand()<.009 && rosettes<18) {
        const r=min(.89*edge,.34+.2*rand());
        agave(x,y,z,r,light);
        shadow(x,y,z,r, .86);
        rosettes++;
        continue;
      }
      const shrub=drift+.65*rand()>1.19 && radius<14;
      const dry=drift+1.4*rand()<.6+sun*.42;
      const r=min(edge*.89,.17+rand()*.28+(shrub?-.015:.05));
      const h=(1-.57*THREE.MathUtils.smoothstep(z,4.4,6.55))*r*(shrub?.86+rand()*.41:1.08+rand()*.66);
      const theta=rand()*TAU;
      const layers=near?4:3;
      shadow(x,y,z,min(edge*.95,r*1.26),.84);
      for(let k=0;k<layers;k++){
        const kind=shrub ? (k<2 ? (rand()<.13?6:4):7) :
          dry?(rand()<.48?2:0):(rand()<.5?3:1);
        spray(x,y,z,r,h,theta+k*TAU/layers+rand()*.18,kind,light*(.87+rand()*.23));
      }
      if(near && !shrub && extras<10200){
        const n=edge<.91?29:13;
        whiskers(x,y,z,r,h,dry,light,n);
        extras+=n;
      }
    }
  }
  const shared={side:THREE.DoubleSide,vertexColors:true};
  make(fans,'Feather grass, yarrow and sage',new THREE.MeshBasicMaterial({...shared,map:cover,alphaTest:.24,alphaToCoverage:true}));
  make(stalks,'Agaves and foreground blades',new THREE.MeshBasicMaterial(shared));
  make(contact,'Plant contact shadows',new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }));
  return {update(t){time.value=t;}};
}
