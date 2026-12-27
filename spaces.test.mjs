// Node 22.15+ uses the same vendored dependency as the browser import map.
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import * as T from './vendor/three.module.min.js';
import {spaces,destination,linkTo} from './spaces.js';

registerHooks({
  resolve(specifier,context,next){
    if(specifier==='three')return {url:new URL('./vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(specifier,context);
  }
});
const {prepare,unload}=await import('./tour.js');
const {installWalk}=await import('./walk.js');

test('stable links choose the right space and viewpoint, preserving daylight and old Sonoma URLs',()=>{
  const url='https://example.com/eliasson/?sunset=0';
  assert.deepEqual(destination(url),{index:0,view:1});
  assert.deepEqual(destination(url+'&view=2'),{index:0,view:2});
  assert.deepEqual(destination(url+'&space=oops&view=4.5'),{index:0,view:1});
  for(const [index,space] of spaces.entries()){
    assert.equal(destination(linkTo(url,index)).view,space.initial);
    for(let view=0;view<4;view++){
      const target=linkTo(url,index,view);
      assert.deepEqual(destination(target),{index,view});
      assert.equal(new URL(target).searchParams.get('sunset'),'0');
    }
  }
});

for(let index=1;index<spaces.length;index++){
  test(spaces[index].title+' has four accessible viewpoints, finite geometry and bounded walking',async()=>{
    const renderer={shadowMap:{}};
    const world=await prepare(index,renderer);
    const {views,labels,resolve,teleportTarget}=world.site;
    assert.equal(views.length,4);assert.equal(labels.length,4);
    for(const h of [9,14.5,16.86,19.85])world.light(h,true);
    assert.equal(teleportTarget(500,500),false);
    for(const [x,z,yaw,pitch] of views){
      assert.ok([x,z,yaw,pitch].every(Number.isFinite));
      assert.ok(teleportTarget(x,z));
      for(let a=0;a<2*Math.PI;a+=.2){
        let p={x,z};
        for(let j=0;j<450;j++){
          const next=resolve(p.x,p.z,p.x+.04*Math.cos(a),p.z+.04*Math.sin(a));
          assert.ok(Math.hypot(next.x-p.x,next.z-p.z)<.0401);
          const settled=resolve(next.x,next.z,next.x,next.z);
          assert.ok(Math.hypot(settled.x-next.x,settled.z-next.z)<.0001);
          assert.ok(teleportTarget(next.x,next.z));
          p=next;
        }
      }
    }
    let meshes=0;
    world.scene.traverse(o=>{
      if(!o.isMesh)return;
      meshes++;
      if(o.material.blending===T.MultiplyBlending){
        assert.equal(o.material.premultipliedAlpha,true,'Three.js requires premultiplied alpha for colored filters');
      }
      for(const a of Object.values(o.geometry.attributes))assert.ok(a.array.every(Number.isFinite));
      if(o.isInstancedMesh)assert.ok(o.instanceMatrix.array.every(Number.isFinite));
    });
    assert.ok(meshes>3);
    unload(world);
    assert.equal(world.scene.children.length,0);
  });
}

test('the grips remain independent across room changes, held buttons, and reordered controllers', async()=>{
  globalThis.window=Object.assign(new EventTarget(),{isSecureContext:true});
  globalThis.document=new EventTarget();
  function source(handedness){
    return {handedness,gamepad:{axes:[0,0,0,0],buttons:Array.from({length:6},()=>({pressed:false}))}};
  }
  const left=source('left'), right=source('right'), hands=[new T.Group(),new T.Group()];
  const session=Object.assign(new EventTarget(),{
    visibilityState:'visible',inputSources:[left,right],
    requestReferenceSpace:async()=>({}),
    async end(){this.dispatchEvent(new Event('end'))}
  });
  let requests=0,space=0,sunsets=0,view=0;
  Object.defineProperty(globalThis,'navigator',{value:{xr:{requestSession:async()=>{requests++;return session}}},configurable:true});
  const position=new T.Vector3(.49,1.68,-.35),orientation=new T.Quaternion();
  const xr={
    getController:i=>hands[i],getReferenceSpace:()=>({}),setReferenceSpaceType(){},
    setSession(){this.isPresenting=true},
    getFrame:()=>({getViewerPose:()=>({transform:{position,orientation}})})
  };
  const scene=new T.Group(),rig=new T.Group(),camera=new T.PerspectiveCamera();
  camera.position.y=1.62;
  scene.add(rig);rig.add(camera);
  const walk=installWalk({
    renderer:{xr},scene,rig,camera,canvas:Object.assign(new EventTarget(),{style:{}}),
    resolve:(_,__,x,z)=>({x,z}),teleportTarget:()=>true,
    onSpace(){space=(space+1)%spaces.length; walk.snapTo(space,1,.36*space)},
    onSunset(){sunsets++},onView(d){view+=d}
  });
  function hold(hand,index,frames){
    hand.gamepad.buttons[index].pressed=true;
    for(let i=0;i<frames;i++)walk.update(1/72);
    hand.gamepad.buttons[index].pressed=false;
    walk.update(1/72);
  }
  await walk.enterVR();walk.update(1/72);
  for(const expected of [1,2,3,0]){
    session.inputSources.reverse();
    hold(left,1,144);
    assert.equal(space,expected);assert.equal(sunsets,0);
    const head=position.clone().applyQuaternion(rig.quaternion).add(rig.position);
    assert.ok(head.distanceTo(new T.Vector3(space,1.68,1))<1e-6);
  }
  hold(right,1,144);assert.equal(sunsets,1);assert.equal(space,0);
  hold(right,5,3);assert.equal(view,1);
  hold(left,5,3);assert.equal(view,0);
  session.visibilityState='visible-blurred';
  hold(left,1,5);assert.equal(space,0);
  assert.equal(requests,1);
  await walk.exitVR();walk.dispose();
});
