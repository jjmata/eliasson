import * as T from 'three';
import {spaces} from './spaces.js?v=6';
import {northernLight} from './north.js?v=5';

// The headset, its reference space and both controller objects outlive each
// scene. A single clip-space triangle fades both eyes without moving the head.
export function transition() {
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const shade=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{alpha:{value:0}},depthTest:false,depthWrite:false,transparent:true,
    vertexShader:'void main(){gl_Position=vec4(position,1.);}',
    fragmentShader:'uniform float alpha; void main(){gl_FragColor=vec4(.031,.039,.037,alpha);}'
  }));
  shade.name='Transition';
  shade.frustumCulled=false;
  shade.renderOrder=10000;
  shade.visible=false;
  return shade;
}

export function unload(world){
  world.site?.dispose?.();
  const assets=new Set();
  const keep=asset=>{if(asset?.isTexture && !asset.isRenderTargetTexture)assets.add(asset)};
  world.scene.traverse(o=>{
    if(o.isInstancedMesh||o.isLight) o.dispose?.();
    if(o.geometry)assets.add(o.geometry);
    if(!o.material)return;
    for(const mat of [o.material].flat()){
      assets.add(mat);
      Object.values(mat).forEach(keep);
      for(const uniform of Object.values(mat.uniforms||{}))keep(uniform.value);
    }
  });
  assets.forEach(asset=>asset.dispose());
  world.scene.clear();
}

export async function prepare(index,renderer){
  const space=spaces[index];
  const module=await space.load();
  const scene=new T.Scene();
  const world={scene,index,space};
  try{
    const site=world.site=await module.build(scene,renderer);
    world.light=site.lighting ?? northernLight(scene,renderer,space.id,site);
    world.shadowType=renderer.shadowMap.type;
    return world;
  }catch(error){
    unload(world);
    throw error;
  }
}
