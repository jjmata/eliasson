// Generate a quiet, non-musical bed of wind and dry footfalls locally.
export function fieldSound(){
  let ctx,out,step,buffer,enabled=false,walked=0;
  function init(){
    ctx=new AudioContext();out=ctx.createGain();out.gain.value=0;out.connect(ctx.destination);
    const rate=ctx.sampleRate;
    buffer=ctx.createBuffer(1,rate*8,rate);
    const d=buffer.getChannelData(0);
    for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    function rustle(freq,q,gain,period,pan) {
      const wind=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
      wind.buffer=buffer;wind.loop=true;
      filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=q;
      const volume=ctx.createGain(),side=ctx.createStereoPanner();
      volume.gain.value=gain;side.pan.value=pan;
      wind.connect(filter).connect(volume).connect(side).connect(out);wind.start(0,Math.random()*6);
      const wave=ctx.createOscillator(),mod=ctx.createGain();
      wave.frequency.value=1/period;mod.gain.value=gain*.54;wave.connect(mod).connect(volume.gain);wave.start();
    }
    rustle(265,.74,.12,9.11,-.4);rustle(725,1.1,.04,6.7,.52);
    rustle(2470,.68,.0094,4.4,-.75);rustle(4800,32,.012,.13,.6);
    step=ctx.createBuffer(1,Math.floor(rate*.35),rate);
    const g=step.getChannelData(0);
    let a=0;
    for(let i=0;i<g.length;i++){
      const t=i/rate;
      a=.94*a+.06*(Math.random()*2-1);
      g[i]=a*Math.min(1,t*230)*Math.exp(-t*24);
    }
    for(let i=0;i<150;i++){
      const start=Math.floor(Math.pow(Math.random(),1.6)*.215*rate);
      const amp=(.025+.058*Math.random())*(1-start/(.235*rate));
      for(let j=0;j<470;j++)g[start+j]+=amp*(Math.random()*2-1)*Math.exp(-j*.016);
    }
  }
  return {
    enable(on){
      if(!window.AudioContext)return;
      if(!ctx)init();
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
      enabled=on;out.gain.setTargetAtTime(on?.68:0,ctx.currentTime,.15);
    },
    walk(d){
      if(!enabled || !step)return;
      walked+=d;if(walked<.68)return;walked%=.68;
      const src=ctx.createBufferSource();src.buffer=step;
      src.playbackRate.value=.81+Math.random()*.44;
      src.connect(out);src.start();
    },
    get active(){return enabled}
  };
}
