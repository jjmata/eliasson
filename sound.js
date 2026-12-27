// Generate a quiet, non-musical bed of wind and dry footfalls locally.
export function fieldSound(){
  let ctx,out,step,sole,buffer,wind,water,enabled=false,walked=0,space='sonoma';
  const levels={
    sonoma:[1,0,0],fjordenhus:[.7,.92,.14],rainbow:[.2,0,.08],harpa:[.13,.033,.26]
  };
  function change(id) {
    space=id;
    if(!wind)return;
    const [air,harbor]=levels[id];
    wind.gain.setTargetAtTime(air,ctx.currentTime,.22);
    water.gain.setTargetAtTime(harbor,ctx.currentTime,.22);
  }
  function init(){
    ctx=new AudioContext();out=ctx.createGain();out.gain.value=0;out.connect(ctx.destination);
    const rate=ctx.sampleRate;
    buffer=ctx.createBuffer(1,rate*8,rate);
    const d=buffer.getChannelData(0);
    for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    wind=ctx.createGain();water=ctx.createGain();
    wind.connect(out);water.connect(out);
    wind.gain.value=water.gain.value=0;
    change(space);
    function rustle(freq,q,gain,period,pan,bus=wind) {
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
      source.buffer=buffer;source.loop=true;
      filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=q;
      const volume=ctx.createGain(),side=ctx.createStereoPanner();
      volume.gain.value=gain;side.pan.value=pan;
      source.connect(filter).connect(volume).connect(side).connect(bus);source.start(0,Math.random()*6);
      const wave=ctx.createOscillator(),mod=ctx.createGain();
      wave.frequency.value=1/period;mod.gain.value=gain*.54;wave.connect(mod).connect(volume.gain);wave.start();
    }
    rustle(265,.74,.12,9.11,-.4);rustle(725,1.1,.04,6.7,.52);
    rustle(2470,.68,.0094,4.4,-.75);rustle(4800,32,.012,.13,.6);
    rustle(440,1.25,.106,4.2,-.83,water);
    rustle(1260,1.9,.038,2.75,.62,water);
    rustle(3200,.82,.012,3.72,-.28,water);
    step=ctx.createBuffer(1,Math.floor(rate*.35),rate);
    const g=step.getChannelData(0);
    let a=0;
    for(let i=0;i<g.length;i++){
      const t=i/rate;
      a=.94*a+.06*(Math.random()*2-1);
      g[i]=a*Math.min(1,t*230)*Math.exp(-t*24);
    }
    // A shorter heel strike and a quiet room reflection.
    sole=ctx.createBuffer(1,Math.floor(rate*.57),rate);
    const h=sole.getChannelData(0);
    for(let i=0;i<g.length;i++){
      const t=i/rate;
      h[i]=g[i]*1.55*Math.exp(-t*20)+.078*Math.sin(638*t)*Math.exp(-t*59);
      h[i]+=(Math.random()-.5)*.074*Math.exp(-t*112);
    }
    for(let i=0;i<150;i++){
      const start=Math.floor(Math.pow(Math.random(),1.6)*.215*rate);
      const amp=(.025+.058*Math.random())*(1-start/(.235*rate));
      for(let j=0;j<470;j++)g[start+j]+=amp*(Math.random()*2-1)*Math.exp(-j*.016);
    }
  }
  return {
    space:change,
    enable(on){
      if(!window.AudioContext)return;
      if(!ctx)init();
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
      enabled=on;out.gain.setTargetAtTime(on?.68:0,ctx.currentTime,.15);
    },
    walk(d){
      if(!enabled || !step)return;
      walked+=d;if(walked<.68)return;walked%=.68;
      const src=ctx.createBufferSource();src.buffer=space==='sonoma'?step:sole;
      src.playbackRate.value=.81+Math.random()*.44;
      src.connect(out);
      const echo=levels[space][2];
      if(echo){
        const tap=ctx.createDelay(.2),gain=ctx.createGain();
        tap.delayTime.value=space==='harpa'?.112:space==='rainbow'?.018:.062;
        gain.gain.value=echo;
        src.connect(tap).connect(gain).connect(out);
      }
      src.start();
    },
    get active(){return enabled}
  };
}
