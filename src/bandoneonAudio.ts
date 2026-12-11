import type {ExpressiveEvent} from './expressiveAudio';
import type {BellowsDirection} from './bandoneonLayout';
import type {GesturePoint} from './tangoGestures';
import {sliceBellowsPressureCurve,validBellowsPressure} from './bellowsPressureCurve';

export type BandoneonHand='left'|'right';
export type BandoneonVoice={
 release:(when?:number)=>void;
 stop:(when?:number)=>void;
 setGainDb:(db:number,when?:number)=>void;
 setPressure:(pressure:number,when?:number)=>void;
};
type BandoneonOptions={
 gainDb?:number;
 hand?:BandoneonHand;
 referenceHz?:number;
 destination?:AudioNode;
 held?:boolean;
 direction?:BellowsDirection;
 pressure?:number;
};

// Two octave reeds; direction selects a different physical reed pair. Keep the
// even partials of the low reed present (especially in the bass), without
// detune, samples, or per-sample processing. These are tuned synth profiles,
// not measured transfer functions.
const reedProfiles={
 pull:[[1,.32,.28,.19,.102,.107,.041,.046,.023,.018],[1,.18,.21,.10,.060,.038,.024,.014]],
 push:[[1,.36,.25,.23,.112,.128,.045,.055,.022,.021],[1,.23,.20,.14,.065,.044,.024,.016]],
} as const;
type ReedPair=[PeriodicWave,PeriodicWave];
type ReedBank={low:Map<number,PeriodicWave>;high:PeriodicWave};
const waveCache=new WeakMap<BaseAudioContext,Partial<Record<BellowsDirection,ReedBank>>>();
// Add upper harmonics to the *low* reed without lifting its fundamental or
// relying on the octave reed for all the colour. More even than odd, with a
// little of both so the bass still reads as a single note. Four small steps
// across the low register share their tables across every voice.
const lowReedOvertones=[0,0,.026,.067,.028,.091,.028,.075,.020,.064,.017,.041];
function reedWaves(ctx:BaseAudioContext,direction:BellowsDirection,bass:number):ReedPair{
 const banks=waveCache.get(ctx)??{};
 const make=(coefficients:readonly number[],phase:number)=>{
  const real=new Float32Array(coefficients.length+1),imag=new Float32Array(real.length);
  coefficients.forEach((v,i)=>{
   const n=i+1;
   real[n]=v*Math.sin(phase*n);
   imag[n]=v*Math.cos(phase*n);
  });
  return ctx.createPeriodicWave(real,imag,{disableNormalization:true});
 };
 const [base,high]=reedProfiles[direction];
 const bucket=Math.round(clamp(bass,0,1)*4);
 const current=banks[direction]??{low:new Map<number,PeriodicWave>(),high:make(high,direction==='push'?.30:.20)};
 if(!current.low.has(bucket)){
  const coefficients=bucket===0?base:lowReedOvertones.map((amp,i)=>(base[i]??0)+amp*bucket/4);
  current.low.set(bucket,make(coefficients,0));
 }
 banks[direction]=current;waveCache.set(ctx,banks);
 return [current.low.get(bucket)!,current.high];
}
function clamp(x:number,min:number,max:number){return Math.max(min,Math.min(max,x));}
function commandTime(ctx:BaseAudioContext,when?:number){
 return typeof when==='number'&&Number.isFinite(when)?Math.max(ctx.currentTime,when):ctx.currentTime;
}
function adjustment(db:number){return 10**(clamp(Number.isFinite(db)?db:0,-60,18)/20);}
function pitchHz(pitch:number,referenceHz:number){return referenceHz*2**((pitch-69)/12);}
function dynamics(velocity:number){return (clamp(Number.isFinite(velocity)?velocity:80,1,127)/127)**1.25;}
function validPoint(p:GesturePoint){return Number.isFinite(p.at)&&p.at>=0&&p.at<=1&&Number.isFinite(p.pitch)&&p.pitch>=0&&p.pitch<=127;}

type Stage={time:number;level:number};
function levelAt(stages:Stage[],when:number):number{
 const first=stages[0];
 if(when<=first.time)return first.level;
 for(let i=1;i<stages.length;i++){
  const b=stages[i],a=stages[i-1];
  if(when<=b.time)return b.time===a.time?b.level:a.level+(b.level-a.level)*(when-a.time)/(b.time-a.time);
 }
 return stages[stages.length-1].level;
}

type TrackedVoice={instrument:string;voice:BandoneonVoice};
// A closed practice/offline context may never dispatch onended. Contexts and
// their voices must remain collectable even when a native callback is lost.
const activeVoices=new WeakMap<BaseAudioContext,Set<TrackedVoice>>();
export function stopBandoneonVoices(ctx:BaseAudioContext,predicate:(instrument:string)=>boolean=()=>true){
 activeVoices.get(ctx)?.forEach(v=>{if(predicate(v.instrument))v.voice.stop();});
}
export function setBandoneonGain(ctx:BaseAudioContext,instrument:string,db:number){
 activeVoices.get(ctx)?.forEach(v=>{if(v.instrument===instrument)v.voice.setGainDb(db);});
}

export function playBandoneonNote(ctx:BaseAudioContext,instrument:string,event:ExpressiveEvent,when:number,options:BandoneonOptions={}):BandoneonVoice|undefined{
 if(ctx.state==='closed'||!Number.isFinite(event.pitch)||event.pitch<0||event.pitch>127||
    !Number.isFinite(event.durationSeconds)||event.durationSeconds<=0)return;
 const start=commandTime(ctx,when);
 const duration=Math.max(.014,event.bellowsAttack==='short'?Math.min(.065,event.durationSeconds):event.durationSeconds),end=start+duration;
 const referenceHz=typeof options.referenceHz==='number'&&Number.isFinite(options.referenceHz)&&options.referenceHz>0?options.referenceHz:440;
 const paths=event.gesture?.points.length
  ?[event.gesture.points,...(event.gesture.partner?.length?[event.gesture.partner]:[])]
  :[[{at:0,pitch:event.pitch},{at:1,pitch:event.slideTo??event.pitch}]];
 if(paths.some(points=>points.length<2||points.some((p,i)=>!validPoint(p)||(i>0&&p.at<=points[i-1].at))))return;
 const held=options.held===true&&event.bellowsAttack!=='short';
 const push=options.direction==='push';
 const curve=sliceBellowsPressureCurve(event.bellowsPressureCurve,0,duration/event.durationSeconds);
 const pressureScale=curve?.[0]?.pressure??clamp(Number.isFinite(options.pressure)?options.pressure!:1,.05,1.5);
 const livePressure=held&&validBellowsPressure(options.pressure);
 const trackedVoices=activeVoices.get(ctx)??new Set<TrackedVoice>();
 activeVoices.set(ctx,trackedVoices);

 const output=ctx.createGain();
 output.gain.value=adjustment(options.gainDb??0);
 output.connect(options.destination??ctx.destination);
 const oscillators:OscillatorNode[]=[];
 const cleanupNodes:AudioNode[]=[output];
 const bellows: {param:AudioParam;stages:Stage[]}[]=[];
 let airflow:GainNode|undefined;
 let airflowLevels:Stage[]=[{time:start,level:1}];
 const liveReedControls:{param:AudioParam;stages:Stage[];valueAt:(pressure:number)=>number}[]=[];
 let outputLevels:Stage[]=[{time:ctx.currentTime,level:adjustment(options.gainDb??0)}];
 const sourceDuration=event.bellowsAttack==='short'?duration:
  Number.isFinite(event.bandoneonArticulationSeconds)&&event.bandoneonArticulationSeconds!>0?
   event.bandoneonArticulationSeconds!:duration;
 const shortNote=!held&&(event.bandoneonDetached===true||sourceDuration<=.16)&&!event.gesture&&event.slideTo===undefined;
 const quick=event.bellowsQuickRelease===true||event.bellowsAttack==='short'||shortNote;
 let stopAt=held?Infinity:end+(quick?.013:.059);
 let tracked:TrackedVoice;
 let ended=0,disposed=false;
 const dispose=()=>{
  if(disposed)return;
  disposed=true;
  trackedVoices.delete(tracked);
  for(const node of cleanupNodes)node.disconnect();
 };
 function airflowOutput(){
  if(!curve&&!livePressure)return output;
  if(airflow)return airflow;
  airflow=ctx.createGain();
  airflow.connect(output);cleanupNodes.push(airflow);
  airflow.gain.setValueAtTime(1,start);
  for(const point of curve?.slice(1)??[]){
   const stage={time:start+point.at*duration,level:point.pressure/pressureScale};
   airflow.gain.linearRampToValueAtTime(stage.level,stage.time);
   airflowLevels.push(stage);
  }
  return airflow;
 }
 function rampLivePressure(param:AudioParam,stages:Stage[],time:number,value:number):Stage[]{
  const previous=levelAt(stages,time);
  param.cancelScheduledValues(time);
  if(time>ctx.currentTime&&stages.some(stage=>stage.time>=time))param.linearRampToValueAtTime(previous,time);
  else param.setValueAtTime(previous,time);
  param.linearRampToValueAtTime(value,time+.025);
  return [{time,level:previous},{time:time+.025,level:value}];
 }
 const voice:BandoneonVoice={
  release:when=>finish(commandTime(ctx,when),quick?.012:.048),
  stop:when=>finish(commandTime(ctx,when),.012),
  setPressure:(value,when)=>{
   if(!airflow||!livePressure||disposed||!validBellowsPressure(value))return;
   const t=Math.max(start,commandTime(ctx,when));
   if(t>=stopAt)return;
   airflowLevels=rampLivePressure(airflow.gain,airflowLevels,t,value/pressureScale);
   for(const control of liveReedControls)control.stages=rampLivePressure(control.param,control.stages,t,control.valueAt(value));
  },
  setGainDb:(db,when)=>{
   if(disposed||!Number.isFinite(db))return;
   const t=commandTime(ctx,when);
   const value=adjustment(db),previous=levelAt(outputLevels,t);
   output.gain.cancelScheduledValues(t);
   if(t>ctx.currentTime&&outputLevels.some(stage=>stage.time>=t))
    output.gain.linearRampToValueAtTime(previous,t);
   else output.gain.setValueAtTime(previous,t);
   output.gain.linearRampToValueAtTime(value,t+.018);
   outputLevels=[...outputLevels.filter(stage=>stage.time<t&&stage.time>=ctx.currentTime),{time:t,level:previous},{time:t+.018,level:value}];
  }
 };
 function finish(at:number,tail:number){
  if(disposed||at+tail>=stopAt)return;
  if(at<start){
   // Releasing before the voice starts must not let a queued attack leak.
   output.gain.cancelScheduledValues(at);
   output.gain.setValueAtTime(0,at);
   stopAt=at;
  }else{
   stopAt=at+tail;
   for(const {param,stages} of bellows){
    const previous=levelAt(stages,at);
    param.cancelScheduledValues(at);
    // Rebuild the cancelled ramp endpoint explicitly for Safari (no
    // dependency on optional AudioParam.cancelAndHoldAtTime).
    if(at>ctx.currentTime&&stages.some(s=>s.time>=at))
      param.linearRampToValueAtTime(previous,at);
    else param.setValueAtTime(previous,at);
    param.linearRampToValueAtTime(0,stopAt);
    while(stages.length&&stages[stages.length-1].time>=at)stages.pop();
    stages.push({time:at,level:previous},{time:stopAt,level:0});
   }
  }
  for(const oscillator of oscillators)oscillator.stop(stopAt+.004);
 }
 tracked={instrument,voice};
 trackedVoices.add(tracked);
 for(const points of paths){
  const root=points[0].pitch;
  const left=options.hand?options.hand==='left':root<60;
  const register=clamp((root-36)/55,0,1);
  const initial=dynamics(event.velocity),final=dynamics(event.endVelocity??event.velocity);
  const drive=clamp(initial*pressureScale,0,1.5);
  const attack=Math.min(duration*.24,((left ? .015 : .011)-.0045*drive)*(push?.88:1));
  const settle=Math.min(duration*.27,left?.034:.029);
  const accent=1.16+.10*clamp(drive,0,1);
  const level=.129*(1-.20*register)*pressureScale*(push?.96:1)/paths.length;
  // Envelope tracks bellows pressure without killing the held tone.
  const stages:Stage[]=[
   {time:start,level:0},
   {time:start+attack,level:level*initial*accent},
   {time:start+attack+settle,level:level*initial},
  ];
  const shape=event.bellowsAttack;
  const lift=shape==='arrastre'?Math.min(.105,duration*.52):Math.min(.035,duration*.32);
  if(shape==='short')stages.splice(1,2,{time:start+Math.min(.006,duration*.23),level:level*initial*(accent+.09)},{time:start+duration*.58,level:level*initial*.88});
  if(shape==='knee')stages.splice(1,2,{time:start+Math.min(.008,lift*.4),level:level*initial*1.52},{time:start+lift,level:level*initial*.78},{time:start+lift*1.6,level:level*initial});
  if(shape==='arrastre')stages.splice(1,2,{time:start+lift*.28,level:level*initial*.32},{time:start+lift,level:level*initial*1.48},{time:start+Math.min(lift+.04,duration*.88),level:level*initial});
  const swellTime=Math.max(stages.at(-1)!.time,end-Math.min(.04,duration*.14));
  if(event.endVelocity!==undefined)stages.push({time:swellTime,level:level*final});
  if(!held){
   // A tango attack carries the energy; the gate already establishes the
   // shortened sounding length. Don't fill its silence with a reed tail.
   const endLevel=shortNote&&(!shape||shape==='short')?level*final*.44:level*final;
   stages.push({time:end,level:endLevel},{time:end+(quick?.007:.052),level:0});
  }

  const fundamental=ctx.createOscillator(),octave=ctx.createOscillator();
  const low=ctx.createGain(),high=ctx.createGain(),filter=ctx.createBiquadFilter(),pressure=ctx.createGain();
  const bassTexture=left?clamp((55-root)/18,0,1):0;
  const [lowWave,highWave]=reedWaves(ctx,push?'push':'pull',bassTexture);
  fundamental.setPeriodicWave(lowWave);octave.setPeriodicWave(highWave);
  low.gain.value=left ? .90 : .82;
  // The second reed starts lighter and catches up. Do not delay the
  // fundamental or scheduled note-on: this is spectral growth, not latency.
  // At quiet pressure it stays lighter even after the onset.
  // The low left-hand reeds get a little firmer and less even under
  // pressure. Blend by register so there is no timbre step between keys.
  const octaveAt=(force:number)=>(left?.32:.46)*(1-.19*register)*(push?1.08:1)*
   (.72+.36*clamp(force,0,1.4)+.48*bassTexture*clamp((force-.13)/.84,0,1));
  const bloom=Math.min(duration*.47,(left?.040:.030)*(push?.86:1)*(1-.24*Math.min(1,drive)));
  const forceAt=(at:number)=>{
   let pressure=pressureScale;
   if(curve){
    const after=curve.findIndex(point=>point.at>=at);
    if(after<0)pressure=curve.at(-1)!.pressure;
    else if(after===0)pressure=curve[0].pressure;
    else{
     const a=curve[after-1],b=curve[after];
     pressure=a.pressure+(b.pressure-a.pressure)*(at-a.at)/(b.at-a.at);
    }
   }
   return (initial+(final-initial)*at)*pressure;
  };
  const bloomAt=bloom/duration;
  // A bounded opening shiver, in reed balance rather than pitch. End it
  // before the short-note cutoff. Live pressure remains free to override.
  const rippleDepth=.14*bassTexture*clamp(drive,0,1);
  const rippleEnd=Math.min(.10,duration*.72);
  const rippleTimes=rippleDepth>0?[.25,.5,.75,1].map(f=>f*rippleEnd/duration):[];
  const mixAt=(at:number)=>{
   const phase=at*duration/rippleEnd;
   const uneven=phase>=1?1:1+rippleDepth*Math.sin(phase*Math.PI*4.6)*(1-phase);
   const maturity=at>=bloomAt?1:(left?.34:.46)+(left?.66:.54)*at/bloomAt;
   return octaveAt(forceAt(at))*maturity*uneven;
  };
  const octaveStages:Stage[]=[
   {time:start,level:mixAt(0)},
   ...[...new Set([bloomAt,...rippleTimes,...(curve?.slice(1).map(point=>point.at)??[]),
    ...(!curve&&event.endVelocity!==undefined?[ (swellTime-start)/duration ]:[])])].sort((a,b)=>a-b).map(at=>({
    time:start+at*duration,level:mixAt(at),
   })),
  ];
  high.gain.value=octaveStages[0].level;
  high.gain.setValueAtTime(octaveStages[0].level,start);
  for(const stage of octaveStages.slice(1))high.gain.linearRampToValueAtTime(stage.level,stage.time);
  if(livePressure)liveReedControls.push({param:high.gain,stages:octaveStages,valueAt:value=>octaveAt(initial*value)});
  filter.type='lowpass';filter.Q.value=left ? .30 : .48;
  const cutoff=(left?1840:2550)+(left?1560:1860)*register;
  const filterAt=(pressure:number)=>Math.min(ctx.sampleRate*.45,cutoff*(.71+.62*pressure)*(push?1.10:1));
  const filterStages:Stage[]=[{time:start,level:filterAt(initial*pressureScale)}];
  if(curve){
   for(const point of curve.slice(1)){
    const velocity=initial+(final-initial)*point.at;
    filterStages.push({time:start+point.at*duration,level:filterAt(velocity*point.pressure)});
   }
  }else if(event.endVelocity!==undefined)filterStages.push({time:swellTime,level:filterAt(final*pressureScale)});
  // A short high note needs an edge before its upper reed fully blooms.
  // Brighten only written short attacks, not held or sustained notes.
  const shortness=held?0:clamp((.20-sourceDuration)/.11,0,1);
  const bite=.72*clamp((root-65)/15,0,1)*shortness;
  if(bite>0){
   const decay=Math.min(.066,duration*.82);
   const times=[...new Set([...filterStages.map(stage=>stage.time),start+decay])].sort((a,b)=>a-b);
   const brighter=times.map(time=>({time,level:Math.min(ctx.sampleRate*.45,
    levelAt(filterStages,time)*(1+bite*clamp(1-(time-start)/decay,0,1)))}));
   filterStages.splice(0,filterStages.length,...brighter);
  }
  filter.frequency.setValueAtTime(filterStages[0].level,start);
  for(const stage of filterStages.slice(1))filter.frequency.linearRampToValueAtTime(stage.level,stage.time);
  if(livePressure)liveReedControls.push({param:filter.frequency,stages:filterStages,valueAt:value=>filterAt(initial*value)});
  for(const [oscillator,ratio] of [[fundamental,1],[octave,2]] as const){
   const hz=(p:number)=>Math.min(ctx.sampleRate*.225,pitchHz(p,referenceHz))*ratio;
   oscillator.frequency.setValueAtTime(hz(root),start);
   if(event.gesture?.kind==='latigo'&&points.length===2)
    oscillator.frequency.setValueAtTime(hz(root),start+duration*.52);
   else if(!event.gesture&&event.slideTo!==undefined)
    oscillator.frequency.setValueAtTime(hz(root),start+duration*.12);
   for(const point of points.slice(1)){
    const fraction=event.gesture?.kind==='latigo'&&point.at===1?.95:point.at;
    oscillator.frequency.exponentialRampToValueAtTime(hz(point.pitch),start+duration*fraction);
   }
  }
  pressure.gain.setValueAtTime(0,start);
  for(const stage of stages.slice(1))pressure.gain.linearRampToValueAtTime(stage.level,stage.time);
  bellows.push({param:pressure.gain,stages});

  fundamental.connect(low);octave.connect(high);low.connect(filter);high.connect(filter);
  filter.connect(pressure);
  const shakeRate=Number.isFinite(event.bellowsShake)&&event.bellowsShake!>0?clamp(event.bellowsShake!,3,12):event.gesture?.tremolo?7:0;
  if(shakeRate){
   // Modulate shared bellows pressure; do not convert tremolo into pitch wobble.
   const shake=ctx.createGain();
   pressure.connect(shake);shake.connect(airflowOutput());
   shake.gain.setValueAtTime(1,start);
   const period=1/shakeRate,turns=Math.min(240,Math.ceil(duration/period));
   for(let i=0;i<turns;i++){
    if((i+.5)*period<duration)shake.gain.linearRampToValueAtTime(event.bellowsShake?.55:.67,start+(i+.5)*period);
    if((i+1)*period<duration)shake.gain.linearRampToValueAtTime(1,start+(i+1)*period);
   }
   cleanupNodes.push(shake);
  }else pressure.connect(airflowOutput());
  cleanupNodes.push(low,high,filter,pressure);
  oscillators.push(fundamental,octave);
  for(const oscillator of [fundamental,octave]){
   cleanupNodes.push(oscillator);
   oscillator.onended=()=>{if(++ended===oscillators.length)dispose();};
   oscillator.start(start);
   if(!held)oscillator.stop(stopAt);
  }
 }
 return voice;
}
