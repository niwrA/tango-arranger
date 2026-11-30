import {instrumentFamily,type InstrumentFamily} from './music';
import {pitchClass,scalePitchClasses} from './smartHarmony';
import {playVoiceGuide} from './voiceGuideAudio';

export type MelodicFamily=Extract<InstrumentFamily,'Voice'|'Flute'|'Clarinet'|'Trumpet'|'Trombone'>;
const centers:Record<MelodicFamily,number>={Voice:64,Flute:72,Clarinet:65,Trumpet:66,Trombone:55};
export function isMelodicPart(inst:string){
 return /^(Voice|Flute|Clarinet|Trumpet|Trombone)(?: |$)/.test(inst);
}
export function melodicRegister(range:readonly[number,number],center:number,key:string,scale:boolean,transpose:number){
 const lo=Math.max(0,Math.ceil(range[0])),hi=Math.min(127,Math.floor(range[1]));
 if(hi<lo)return [];
 const start=Math.max(lo,Math.min(hi-11,Math.round(center)-5));
 const allowed=scale?scalePitchClasses(key,transpose):[];
 return Array.from({length:Math.min(12,hi-start+1)},(_,i)=>start+i).filter(p=>!allowed.length||allowed.includes(pitchClass(p)));
}
export function melodicCenter(inst:string){return centers[instrumentFamily(inst) as MelodicFamily]??64;}
export function melodicVelocity(level:number,pressure:number){
 const touch=pressure>0&&pressure!==.5?Math.max(.65,Math.min(1.15,.62+pressure*.56)):1;
 return Math.max(1,Math.min(127,Math.round(level*touch)));
}
const wind={
 Flute:{harmonics:[1,.10,.12,.025,.026],attack:.055,release:.095},
 Clarinet:{harmonics:[1,.04,.49,.05,.23,.04,.12,.02,.07],attack:.028,release:.08},
 Trumpet:{harmonics:[1,.62,.48,.37,.24,.16,.13,.09,.07],attack:.021,release:.07},
 Trombone:{harmonics:[1,.51,.31,.19,.13,.08,.046],attack:.041,release:.095},
};
const waves=new WeakMap<AudioContext,Map<string,PeriodicWave>>();
export function playMelodicInput(ctx:AudioContext,inst:string,pitch:number,velocity:number,destination:AudioNode,referenceHz=440,gainDb=0){
 const now=ctx.currentTime;
 if(inst.startsWith('Voice')){
  const voice=playVoiceGuide(ctx,inst,{pitch,velocity,durationSeconds:1},now,{held:true,destination,referenceHz,gainDb,vibrato:false});
  if(!voice)return;
  return {release:(damped?:boolean)=>damped?voice.stop():voice.release(Math.max(ctx.currentTime,now+.075)),stop:()=>voice.stop()};
 }
 const family=instrumentFamily(inst) as keyof typeof wind,preset=wind[family];
 if(!preset||!Number.isFinite(pitch))return;
 let cache=waves.get(ctx);if(!cache)waves.set(ctx,cache=new Map());
 let wave=cache.get(family);
 if(!wave){wave=ctx.createPeriodicWave(new Float32Array(preset.harmonics.length+1),new Float32Array([0,...preset.harmonics]));cache.set(family,wave);}
 const node=ctx.createOscillator(),level=ctx.createGain(),amplitude=.20*Math.pow(10,gainDb/20)*Math.pow(velocity/127,1.3);
 node.setPeriodicWave(wave);node.frequency.value=referenceHz*Math.pow(2,(pitch-69)/12);node.connect(level);level.connect(destination);
 level.gain.setValueAtTime(0,now);level.gain.linearRampToValueAtTime(amplitude,now+preset.attack);node.start(now);
 let closed=false;
 node.onended=()=>{node.disconnect();level.disconnect();};
 function end(damped=false){
  if(closed)return;closed=true;
  const at=damped?ctx.currentTime:Math.max(now+.075,ctx.currentTime),tail=damped?.012:preset.release;
  if(typeof level.gain.cancelAndHoldAtTime==='function')level.gain.cancelAndHoldAtTime(at);
  else{level.gain.cancelScheduledValues(at);level.gain.setValueAtTime(Math.min(1,(at-now)/preset.attack)*amplitude,at);}
  level.gain.linearRampToValueAtTime(0,at+tail);node.stop(at+tail+.01);
 }
 return {release:end,stop:()=>end(true)};
}
