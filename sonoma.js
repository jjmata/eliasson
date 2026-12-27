import * as T from 'three';
import {buildRoof} from './roof.js?v=5';
import {buildSite} from './site.js?v=3';
import {daylight,landscape} from './light.js?v=5';
import {plant} from './garden.js?v=3';

export async function build(scene,renderer) {
  const loader=new T.TextureLoader();
  const [valley,oak,gravel]=await Promise.all(['carneros.webp','oak.webp','gravel.webp'].map(async url=>{
    const t=await loader.loadAsync(url);
    t.colorSpace=T.SRGBColorSpace;
    return t;
  }));
  const light=daylight(scene,renderer);
  landscape(scene,light,{valley,oak});
  const roof=buildRoof(scene);
  const site=buildSite(scene,light.glazing,roof,{gravel});
  const garden=plant(scene,site.ground,site.clear,light.outdoor);
  let probe;
  return {
    ...site,
    labels:['Garden path','Under the canopy','The oculus','Tasting lounge'],
    views:[[-12.62,3.56,-1.16,.115],[-5.36,.13,-1.489,.205],
      [0,-1.42,-Math.PI,1.38],[0,-.8,-3.05,.023]],
    lighting(hour,force){
      light.set(hour,roof,force);
      if(!probe)probe=roof.capture(renderer);
    },
    update:garden.update,
    dispose(){probe?.dispose();light.dispose()}
  };
}
