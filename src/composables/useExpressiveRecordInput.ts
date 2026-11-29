import {recordedPerformanceFields,type RecordSurfaceAttack,type RecordSurfaceRelease} from '../recordInstrumentEvents';
import type {InstrumentCaptureEvent} from '../instrumentCaptureTiming';
import {appendBellowsPressureSample,captureBellowsPressureCurve,validBellowsPressure,type BellowsPressurePoint} from '../bellowsPressureCurve';

type Voice={release:(damped?:boolean)=>void;stop:()=>void;expression?:(value:number)=>void};
type Held={attack:RecordSurfaceAttack;start:number;pitch:number;release?:RecordSurfaceRelease;voice?:Voice;pressure?:number;pressureSamples?:BellowsPressurePoint[]};
type Sink={
 beat:(at:number)=>number;
 writePitch:(midi:number)=>number;
 prepare:(beat:number)=>void;
 record:(event:InstrumentCaptureEvent)=>void;
 sound:(attack:RecordSurfaceAttack)=>Voice|undefined|Promise<Voice|undefined>;
 error?:(error:unknown)=>void;
};

const validPitch=(n:number)=>Number.isInteger(n)&&n>=0&&n<=127;
/** An interaction owns a voice, not a MIDI pitch. This adapter uses the
 * workspace's transport and draft, never a second clock or take. */
export function useExpressiveRecordInput(sink:Sink){
 const held=new Map<string,Held>(),physical=new Map<string,string>();
 let epoch=0;
 function release(event:RecordSurfaceRelease){
  const key=held.get(event.id);
  if(!key)return;
  held.delete(event.id);
  if(physical.get(key.attack.physicalKey)===event.id)physical.delete(key.attack.physicalKey);
  key.release=event;
  if(event.cancelled)key.voice?.stop();
  else key.voice?.release(event.damped);
  const at=key.attack.bellowsAttack==='short'?Math.min(event.at,key.attack.at+65):event.at;
  const beat=event.cancelled?-1:sink.beat(at);
  if(key.start<0||beat<key.start)return;
  const durationBeats=beat-key.start;
  sink.record({startBeat:key.start,...(durationBeats>=1e-6?{durationBeats}:{}),pitch:key.pitch,
   ...(key.attack.stringMidi!==undefined?{stringMidi:key.attack.stringMidi}:{}),
   ...(key.attack.staffOverride!==undefined?{staffOverride:key.attack.staffOverride}:{}),
   velocity:key.attack.velocity,...recordedPerformanceFields({...key.attack,bellowsPressureCurve:captureBellowsPressureCurve(key.pressureSamples,key.start,beat)})});
 }
 function attack(event:RecordSurfaceAttack){
  if(held.has(event.id)||!validPitch(event.pitch)||!Number.isFinite(event.at))return;
  const pitch=sink.writePitch(event.pitch);
  if(!validPitch(pitch))return;
  const old=physical.get(event.physicalKey);
  if(old!==undefined)release({id:old,at:event.at,damped:true});
  const start=sink.beat(event.at);
  if(start>=0)sink.prepare(start);
  const key:Held={attack:event,start,pitch},current=epoch;
  if(validBellowsPressure(event.bellowsPressure)&&event.bellowsAttack!=='short'){
   key.pressure=event.bellowsPressure;
   if(start>=0)key.pressureSamples=[{at:start,pressure:key.pressure}];
  }
  held.set(event.id,key);physical.set(event.physicalKey,event.id);
  const attach=(voice:Voice|undefined)=>{
   if(!voice)return;
   if(current!==epoch||key.release?.cancelled){voice.stop();return;}
   if(key.release)voice.release(key.release.damped);
   else{
    key.voice=voice;
    if(key.pressure!==undefined&&key.pressure!==key.attack.bellowsPressure)voice.expression?.(key.pressure);
   }
  };
  try{
   const voice=sink.sound(event);
   if(voice&&'then' in voice)void voice.then(attach,error=>{if(current===epoch)sink.error?.(error);});
   else attach(voice);
  }catch(error){sink.error?.(error);}
 }
 function clear(at:number,commit=false){
  // Invalidate pending voices first. Stop/exit must not start fresh audio
  // after a permission or lazy audio load resolves.
  epoch++;
  for(const id of [...held.keys()]){
   const key=held.get(id)!;key.voice?.stop();key.voice=undefined;
   release({id,at,cancelled:!commit});
  }
 }
 function expression(value:number,at=performance.now()){
  if(!validBellowsPressure(value)||!Number.isFinite(at))return;
  const beat=sink.beat(at);
  for(const key of held.values()){
   if(key.pressure===undefined||at<key.attack.at)continue;
   key.pressure=value;
   key.voice?.expression?.(value);
   if(key.pressureSamples&&beat>=key.start)appendBellowsPressureSample(key.pressureSamples,beat,value);
  }
 }
 return {attack,release,clear,expression};
}
