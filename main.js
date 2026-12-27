import * as T from 'three';
import {installWalk} from './walk.js?v=5';
import {fieldSound} from './sound.js?v=5';
import {sunsetWalk,sunset,startHour} from './sunset.js?v=4';
import {spaces,destination,linkTo} from './spaces.js?v=6';
import {prepare,transition,unload} from './tour.js?v=6';

const $=selector=>document.querySelector(selector);
const canvas=$('#scene');
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
renderer.setClearColor(0x080a09);
renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
renderer.setSize(innerWidth,innerHeight,false);
renderer.xr.setFramebufferScaleFactor(1);
renderer.xr.setFoveation(.5);
const travelers=new T.Group();
const rig=new T.Group();
const camera=new T.PerspectiveCamera(73,innerWidth/innerHeight,.035,650);
camera.position.y=1.62;
rig.add(camera);
const shade=transition();
travelers.add(rig,shade);
const params=new URL(location.href).searchParams;
const initial=destination(location.href);
$('#loader p').textContent='Opening '+spaces[initial.index].title+'…';
let world=await prepare(initial.index,renderer);
let activeView=initial.view, home=activeView;
world.scene.add(travelers);
const start=world.site.views[activeView];
rig.position.set(start[0],0,start[1]);
camera.rotation.set(start[3],start[2],0,'YXZ');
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
    world.light(time.hour,force || !time.playing);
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

const hint=$('#hint'), browse=$('#browse'), panel=$('#spaces');
if(/Oculus|Quest/i.test(navigator.userAgent))hint.textContent='Left grip for next space  ·  Right grip for sunset  ·  Trigger to teleport';
else if(matchMedia('(pointer:coarse)').matches)hint.textContent='Drag to look  ·  Slide a second finger to walk';
const fade=()=>hint.classList.add('fade');
function menu(open){
  spots.hidden=!open;
  $('#location').setAttribute('aria-expanded',String(open));
}
function directory(open){
  panel.hidden=!open;
  browse.setAttribute('aria-expanded',String(open));
}
const links=spaces.map((space,i)=>{
  const a=document.createElement('a');
  a.href=linkTo(location.href,i);
  const number=document.createElement('i'), title=document.createElement('em'), city=document.createElement('span');
  number.textContent=String(i+1).padStart(2,'0');
  title.textContent=space.title;
  city.textContent=space.place+' · '+space.year;
  title.append(city);
  a.append(number,title);
  $('#visits').append(a);
  a.onclick=e=>{
    if(e.metaKey||e.shiftKey||e.ctrlKey||e.altKey)return;
    e.preventDefault();
    directory(false);
    visit(i,space.initial,'pushState');
  };
  return a;
});
browse.onclick=()=>{menu(false);directory(panel.hidden)};
function markView(){
  [...spots.children].forEach((b,i)=>{
    if(i===activeView)b.setAttribute('aria-current','true');
    else b.removeAttribute('aria-current');
  });
}
function identify(){
  const {space,site,index}=world;
  document.title=space.title+' · '+space.place.split(',')[0];
  $('h1').textContent=$('#info h2').textContent=space.title;
  $('.identity span').textContent=space.place+'  ·  '+space.year;
  canvas.setAttribute('aria-label',space.title+'. Drag to look around. Use WASD or the arrow keys to walk.');
  $('#address').textContent=space.address;
  $('#artist').textContent=space.by+', '+space.year;
  $('#story').textContent=space.text;
  $('.links a').href=space.source;
  links.forEach((a,i)=>{
    if(i===index)a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
  spots.replaceChildren(...site.labels.map((label,i)=>{
    const button=document.createElement('button');
    button.textContent=label;
    button.dataset.stop=i;
    button.onclick=()=>setView(i);
    return button;
  }));
  markView();
  sound.space(space.id);
}
identify();

let change=null,queued=null;
function visit(index,view=spaces[index].initial,historyMode='replaceState'){
  if(change){
    queued={index,view,historyMode};
    return;
  }
  if(index===world.index){
    home=view;
    setView(view,historyMode);
    return;
  }
  directory(false);
  menu(false);
  change={index,view,historyMode};
  time.suspend();
  // Fetch the small module before fading. Keep tracking the current space
  // while offline or on a slow connection.
  spaces[index].load().then(()=>change.loaded=true).catch(failed);
}
function failed(error){
  console.error(error);
  change=null;
  renderer.shadowMap.type=world.shadowType;
  renderer.shadowMap.needsUpdate=true;
  notify('Could not open that space. Check your connection and try again.');
}
function nextSpace(){
  const from=queued?.index??change?.index??world.index;
  visit((from+1)%spaces.length);
}
function switchFrame(delta){
  const alpha=shade.material.uniforms.alpha;
  if(change?.loaded){
    if(alpha.value<1)alpha.value=Math.min(1,alpha.value+delta/.18);
    else if(!change.building){
      change.building=true;
      prepare(change.index,renderer).then(w=>change.prepared=w).catch(failed);
    }else if(change.prepared){
      const {prepared,view,historyMode}=change;
      const outgoing=world;
      world=prepared;
      // Detach the rig before disposing the outgoing world's GPU resources.
      world.scene.add(travelers);
      unload(outgoing);
      home=view;
      change=null;
      identify();
      setView(view,historyMode);
      lastRendered=-1;
      renderer.shadowMap.needsUpdate=true;
    }
  }else{
    alpha.value=Math.max(0,alpha.value-delta/.32);
  }
  shade.visible=alpha.value>0;
  if(!change && queued){
    const next=queued;
    queued=null;
    visit(next.index,next.view,next.historyMode);
  }
}
window.addEventListener('popstate',()=>{
  const {index,view}=destination(location.href);
  visit(index,view,null);
});
const walk=installWalk({renderer,scene:travelers,rig,camera,canvas,
  resolve:(...args)=>world.site.resolve(...args),
  teleportTarget:(x,z)=>world.site.teleportTarget(x,z),
  onSpace:nextSpace,
  onSunset:toggleSunset,onStep:sound.walk,onTime:moveTime,onView:offset=>setView(activeView+offset),
  onState(value){
    if(value==='moving')fade();
    if(value==='entered'){
      time.enterVR();
      menu(false);directory(false);document.body.classList.add('quiet');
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
$('#location').onclick=()=>{directory(false);menu(spots.hidden)};
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('.station'))menu(false);
  if(!e.target.closest('.collection'))directory(false);
});

function setView(index,historyMode='replaceState'){
  const views=world.site.views;
  activeView=(index+views.length)%views.length;
  walk.snapTo(...views[activeView]);
  if(historyMode && !queued){
    const url=linkTo(location.href,world.index,activeView);
    if(location.href!==url)history[historyMode](null,'',url);
  }
  markView();menu(false);fade();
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
  if(e.key==='Escape'){directory(false);menu(false);if(document.body.classList.contains('quiet')&&!renderer.xr.isPresenting)toggleUI()}
  if(info.open || renderer.xr.isPresenting || e.ctrlKey || e.metaKey || e.altKey)return;
  if(e.code==='Space' && !e.repeat && (e.target===sun || !e.target.closest('button,input,a'))){
    e.preventDefault();toggleSunset();
  }
  if(e.code==='KeyH')toggleUI();
  if(e.code==='KeyR')setView(home);
  if(e.code==='KeyN'&&!e.repeat)nextSpace();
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
  if(!ready || change || (session ? session.visibilityState!=='visible' : document.hidden))time.suspend();
  else time.sample(performance.now());
  switchFrame(delta);
  // Keep the head up to date during a change without drawing the old world
  // under a fully opaque transition or refreshing the wrong shadow type.
  if(change?.building){
    renderer.clear();
    return;
  }
  // Keep the fade and the controller arc out of water and glass probes.
  const overlay=travelers.visible;
  travelers.visible=false;
  try{
    refresh(lastRendered<0);
    world.site.update?.(now*.001,camera);
  }finally{travelers.visible=overlay}
  renderer.render(world.scene,camera);
  if(!ready){
    ready=true;vr.disabled=false;
    $('#loader').classList.add('ready');
    setTimeout(()=>$('#loader').remove(),750);
    setTimeout(fade,11000);
  }
});
