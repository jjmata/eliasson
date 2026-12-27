import * as T from 'three';
import {buildRoof} from './roof.js?v=3';
import {installWalk} from './walk.js?v=3';
import {buildSite} from './site.js?v=3';
import {daylight,landscape} from './light.js?v=4';
import {plant} from './garden.js?v=3';
import {fieldSound} from './sound.js?v=3';

import {sunsetWalk,sunset,startHour} from './sunset.js?v=4';

const $=selector=>document.querySelector(selector);
const canvas=$('#scene');
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
renderer.setClearColor(0xd4e3eb);
renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
renderer.setSize(innerWidth,innerHeight,false);
renderer.xr.setFramebufferScaleFactor(1);
renderer.xr.setFoveation(.5);
const scene=new T.Scene();
const rig=new T.Group();
const camera=new T.PerspectiveCamera(73,innerWidth/innerHeight,.035,260);
rig.add(camera);scene.add(rig);
const views=[
  [-12.62,3.56,-1.16,.115],
  [-5.36,.13,-1.489,.205],
  [0,-1.42,-Math.PI,1.38],
  [0,-.8,-3.05,.023]
];
const params=new URL(location.href).searchParams;
let activeView=Number(params.get('view')??1);
if(!views[activeView])activeView=1;
const start=views[activeView];
rig.position.set(start[0],0,start[1]);
camera.position.set(0,1.62,0);
camera.rotation.set(start[3],start[2],0,'YXZ');
camera.layers.enable(0);
const loader=new T.TextureLoader();
async function texture(url){
  const result=await loader.loadAsync(url);
  result.colorSpace=T.SRGBColorSpace;
  return result;
}
const [valley,oak,gravel]=await Promise.all(['carneros.webp','oak.webp','gravel.webp'].map(texture));
const light=daylight(scene,renderer);
landscape(scene,light,{valley,oak});
const roof=buildRoof(scene);
const site=buildSite(scene,light.glazing,roof,{gravel});
const garden=plant(scene,site.ground,site.clear,light.outdoor);
const sound=fieldSound();
const sun=$('#sun'),vr=$('#vr'),spots=$('#spots'),info=$('#info');
const time=sunsetWalk(params.get('sunset')!=='0');
const play=$('#play');
sun.max=String(sunset);
let hideMessage,lastMinute=-1,lastSecond=-1,lastRendered=-1;
function notify(message){
  clearTimeout(hideMessage);
  $('#status').textContent=message;
  $('#status').hidden=false;
  hideMessage=setTimeout(()=>$('#status').hidden=true,6000);
}
function showTime(){
  const minute=Math.round(time.hour*60);
  const remaining=Math.ceil(time.remaining/1000);
  if(minute!==lastMinute){
    const h=Math.floor(minute/60);
    $('#clock').textContent=(h%12||12)+':'+String(minute%60).padStart(2,'0')+(h>=12?' PM':' AM');
    sun.setAttribute('aria-valuetext',$('#clock').textContent);
    lastMinute=minute;
  }
  if(lastSecond!==remaining){
    $('#remaining').textContent=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
    lastSecond=remaining;
    sun.value=String(time.hour);
  }
  const state=time.playing?'Pause':time.hour>=sunset?'Replay':time.hour>startHour?'Resume':'Play';
  if(play.dataset.state!==state){
    play.dataset.state=state;
    play.title=state+' sunset';
    play.setAttribute('aria-label',state+' sunset');
    $('#playLabel').textContent=state==='Replay'?'Replay':'Sunset';
    $('#remaining').hidden=state==='Replay';
  }
}
function refresh(force=false){
  if(time.hour!==lastRendered || force){
    light.set(time.hour,roof,force || !time.playing);
    lastRendered=time.hour;
  }
  showTime();
}
function seek(hour){
  time.seek(hour);
  lastSecond=-1;
  showTime();
}
function moveTime(increment){
  const t=time.hour+increment;
  seek(increment>0 && time.hour>=sunset?9:increment<0 && time.hour<=9?sunset:t);
}
function toggleSunset(){
  time.toggle();
  lastSecond=-1;
  showTime();
}
play.onclick=toggleSunset;
sun.oninput=()=>seek(+sun.value);
sun.onkeydown=e=>{
  if(['ArrowLeft','ArrowDown','ArrowRight','ArrowUp'].includes(e.key)){
    e.preventDefault();
    seek(time.hour+(['ArrowLeft','ArrowDown'].includes(e.key)?-1:1)/12);
  }
};
document.addEventListener('visibilitychange',()=>time.suspend());
refresh(true);
roof.capture(renderer);
const hint=$('#hint');
if(/Oculus|Quest/i.test(navigator.userAgent))hint.textContent='Right grip for sunset  ·  Left stick to walk  ·  Trigger to teleport';
else if(matchMedia('(pointer:coarse)').matches)hint.textContent='Drag to look  ·  Slide a second finger to walk';
const fade=()=>hint.classList.add('fade');
function menu(open){spots.hidden=!open;$('#location').setAttribute('aria-expanded',String(open));}
const walk=installWalk({renderer,scene,rig,camera,canvas,...site,
  onSunset:toggleSunset,onStep:sound.walk,onTime:moveTime,onView:offset=>setView(activeView+offset),
  onState(value){
    if(value==='moving')fade();
    if(value==='entered'){
      time.enterVR();
      menu(false);document.body.classList.add('quiet');
      $('#restore').hidden=true;
    }
    if(value==='ended'){
      time.suspend();
      document.body.classList.remove('quiet');
      resize();
    }
  }
});
function resize(){
  if(renderer.xr.isPresenting)return;
  camera.aspect=innerWidth/innerHeight;
  camera.fov=camera.aspect<.8?86:73;
  camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight,false);
}
resize();window.addEventListener('resize',resize);
function enableAudio(state){
  sound.enable(state);
  $('#sound').setAttribute('aria-pressed',String(sound.active));
  $('#sound').setAttribute('aria-label',sound.active?'Mute sound':'Turn on sound');
}
let userMuted=false;
$('#sound').onclick=()=>{userMuted=sound.active;enableAudio(!sound.active)};
$('#about').onclick=()=>info.showModal();
$('#close').onclick=()=>info.close();
info.onclick=e=>{if(e.target===info && (e.clientX<info.getBoundingClientRect().left || e.clientX>info.getBoundingClientRect().right))info.close()};
$('#location').onclick=()=>menu(spots.hidden);
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('.station'))menu(false);
});
function setView(index){
  activeView=(index+views.length)%views.length;
  walk.snapTo(...views[activeView]);menu(false);fade();
}
for(const btn of spots.querySelectorAll('button')){
  btn.onclick=()=>setView(+btn.dataset.stop);
}
$('#full').hidden=!document.fullscreenEnabled;
$('#full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{notify('Fullscreen is unavailable in this browser.')}
};
function toggleUI(){
  const hide=document.body.classList.toggle('quiet');
  $('#restore').hidden=!hide || matchMedia('(pointer:fine)').matches;
}
$('#restore').onclick=toggleUI;
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){menu(false);if(document.body.classList.contains('quiet')&&!renderer.xr.isPresenting)toggleUI()}
  if(info.open || renderer.xr.isPresenting || e.ctrlKey || e.metaKey || e.altKey)return;
  if(e.code==='Space' && !e.repeat && (e.target===sun || !e.target.closest('button,input,a'))){
    e.preventDefault();toggleSunset();
  }
  if(e.code==='KeyH')toggleUI();
  if(e.code==='KeyR')setView(views.indexOf(start));
  if(e.key==='['||e.key===']')moveTime(e.key==='['?-.5:.5);
  if(/^[1-4]$/.test(e.key))setView(+e.key-1);
});
vr.onclick=async()=>{
  vr.disabled=true;$('#status').hidden=true;vr.querySelector('span').textContent='Opening…';
  try{
    const start=walk.enterVR();
    if(navigator.xr && !userMuted){try{enableAudio(true)}catch{}}
    await start;
  }catch(error){notify(error.message)}
  finally{vr.disabled=false;vr.querySelector('span').textContent='Enter VR'}
};
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();notify('Graphics paused. Waiting for the browser to recover…')});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
let last=0,ready=false;
renderer.setAnimationLoop(now=>{
  const delta=Math.max(0,Math.min((now-last)*.001,.075));last=now;
  if(!info.open)walk.update(delta);
  const session=renderer.xr.getSession();
  if(!ready || (session ? session.visibilityState!=='visible' : document.hidden))time.suspend();
  else time.sample(performance.now());
  refresh();
  garden.update(now*.001);
  renderer.render(scene,camera);
  if(!ready){
    ready=true;vr.disabled=false;
    $('#loader').classList.add('ready');
    setTimeout(()=>$('#loader').remove(),750);
    setTimeout(fade,11000);
  }
});
