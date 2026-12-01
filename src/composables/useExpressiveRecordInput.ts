import {capturedMelodicGlide,type GesturePoint} from '../tangoGestures';
import {appendBowTremoloRate,appendBowVibratoRate,bowTremoloRate,captureBowTremoloRate,captureBowVibratoRate,BOW_VIBRATO_DEFAULT,BOW_VIBRATO_DEFAULT_DEPTH,type BowVibratoRatePoint} from '../violinCapture';
import {recordedPerformanceFields,type RecordSurfaceAttack,type RecordSurfaceRelease} from '../recordInstrumentEvents';
import type {InstrumentCaptureEvent} from '../instrumentCaptureTiming';
import {appendBellowsPressureSample,captureBellowsPressureCurve,validBellowsPressure,type BellowsPressurePoint} from '../bellowsPressureCurve';

type Voice={release:(damped?:boolean)=>void;stop:()=>void;expression?:(value:number)=>void;pitch?:(pitch:number)=>void;vibrato?:(rate:number,depth:number,centerCents?:number)=>void;tremolo?:(rate:number)=>void};
type Held={attack:RecordSurfaceAttack;start:number;pitch:number;release?:RecordSurfaceRelease;voice?:Voice;pressure?:number;pressureSamples?:BellowsPressurePoint[];vibratoAt?:number;vibratoBeat?:number;vibratoRate?:number;vibratoDepth?:number;vibratoCenter?:number;vibratoPoints?:BowVibratoRatePoint[];tremoloRate?:number;tremoloPoints?:BowVibratoRatePoint[];monitorPitch?:number;pitchSamples?:GesturePoint[]};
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
 let lastTime=NaN,lastBeat=-1;
 function beatAt(time:number){
  if(time===lastTime)return lastBeat;
  lastTime=time;lastBeat=sink.beat(time);return lastBeat;
 }
 function release(event:RecordSurfaceRelease){
  const key=held.get(event.id);
  if(!key)return;
  held.delete(event.id);
  if(physical.get(key.attack.physicalKey)===event.id)physical.delete(key.attack.physicalKey);
  key.release=event;
  if(event.cancelled)key.voice?.stop();
  else key.voice?.release(event.damped);
  recordHeld(key,event);
 }
 function recordHeld(key:Held,event:RecordSurfaceRelease){
  const at=key.attack.bellowsAttack==='short'?Math.min(event.at,key.attack.at+65):event.at;
  const sampledBeat=event.cancelled?-1:beatAt(at);
  if(key.start<0||sampledBeat<0||at<key.attack.at||sampledBeat<key.start-.04)return;
  // Native quick taps can straddle audio clock blocks. The shared timestamp
  // is authoritative for event order; do not drop other members of a chord.
  const beat=Math.max(key.start,sampledBeat);
  const durationBeats=beat-key.start;
  const g=event.stringGesture;
  const from=g?sink.writePitch(g.startPitch):key.pitch;
  const end=g?sink.writePitch(g.endPitch):key.pitch;
  const peak=g?.peakPitch===undefined?from:sink.writePitch(g.peakPitch);
  const stringExpression=g?.kind==='slide'&&from!==end&&validPitch(from)&&validPitch(end)?{approachSlideFrom:from}
   :g?.kind==='vibrato'?{vibrato:true}
   :g?.kind==='sirena'&&validPitch(from)&&validPitch(peak)?{gesture:{kind:'sirena' as const,contour:peak>=from?'rise_fall' as const:'fall_rise' as const,points:[{at:0,pitch:from},{at:.5,pitch:peak},{at:1,pitch:from}]}}
   :g?.kind==='latigo'&&validPitch(from)&&validPitch(end)?{gesture:{kind:'latigo' as const,contour:end>=from?'up' as const:'down' as const,points:[{at:0,pitch:from},{at:.52,pitch:from},{at:1,pitch:end}]}}
   :{};
  const guitarGesture=event.guitarGesture?{...event.guitarGesture,points:event.guitarGesture.points
   .map(point=>({...point,pitch:sink.writePitch(point.pitch)}))}:undefined;
  const recordedGuitarGesture=guitarGesture?.points.every(p=>validPitch(p.pitch))?guitarGesture:undefined;
  const gesture=recordedGuitarGesture??capturedMelodicGlide(key.pitchSamples??[],key.start,beat);
  const vibratoStart=key.vibratoBeat!==undefined&&durationBeats>1e-6&&key.vibratoBeat<beat?Math.max(0,(key.vibratoBeat-key.start)/durationBeats):undefined;
  const bowVibratoRateCurve=vibratoStart!==undefined?captureBowVibratoRate(key.vibratoPoints,key.start,beat):undefined;
  const rateCurve=captureBowTremoloRate(key.tremoloPoints,key.start,beat);
  const bowedTremolo=rateCurve&&key.attack.bowedTremolo?{...key.attack.bowedTremolo,rateCurve,rateHz:rateCurve[0].hz}:key.attack.bowedTremolo;
  const curve=captureBellowsPressureCurve(key.pressureSamples,key.start,beat);
  sink.record({startBeat:key.start,...(durationBeats>=1e-6?{durationBeats}:{}),pitch:'approachSlideFrom' in stringExpression?end:key.pitch,...stringExpression,...(vibratoStart!==undefined?{vibrato:true,bowVibratoStart:vibratoStart}:{}),...(gesture?{gesture}:{}),
   ...(key.attack.stringMidi!==undefined?{stringMidi:key.attack.stringMidi}:{}),
   ...(key.attack.staffOverride!==undefined?{staffOverride:key.attack.staffOverride}:{}),
   velocity:key.attack.velocity,...recordedPerformanceFields({...key.attack,bowVibratoRateCurve,bowedTremolo,bellowsPressureCurve:key.attack.bowExpression===undefined?curve:undefined,bowExpressionCurve:key.attack.bowExpression!==undefined?curve:undefined})});
 }
 function attack(event:RecordSurfaceAttack){
  if(held.has(event.id)||!validPitch(event.pitch)||!Number.isFinite(event.at))return;
  const pitch=sink.writePitch(event.pitch);
  if(!validPitch(pitch))return;
  const old=physical.get(event.physicalKey);
  if(old!==undefined)release({id:old,at:event.at,damped:true});
  const start=beatAt(event.at);
  if(start>=0)sink.prepare(start);
  const key:Held={attack:event,start,pitch},current=epoch;
  if(event.melodicSurface&&start>=0)key.pitchSamples=[{at:start,pitch}];
  const initialPressure=event.bowExpression??event.bellowsPressure;
  if(validBellowsPressure(initialPressure)&&event.bellowsAttack!=='short'){
   key.pressure=initialPressure;
   if(start>=0)key.pressureSamples=[{at:start,pressure:key.pressure}];
  }
  if(event.bowedTremolo?.rateHz!==undefined){
   key.tremoloRate=event.bowedTremolo.rateHz;
   if(start>=0)key.tremoloPoints=[{at:start,hz:key.tremoloRate}];
  }
  held.set(event.id,key);physical.set(event.physicalKey,event.id);
  const attach=(voice:Voice|undefined)=>{
   if(!voice)return;
   if(current!==epoch||key.release?.cancelled){voice.stop();return;}
   if(key.release)voice.release(key.release.damped);
   else{
    key.voice=voice;
    if(key.monitorPitch!==undefined)voice.pitch?.(key.monitorPitch);
    if(key.vibratoRate!==undefined)voice.vibrato?.(key.vibratoRate,key.vibratoDepth??BOW_VIBRATO_DEFAULT_DEPTH,key.vibratoCenter);
    if(key.tremoloRate!==undefined&&key.tremoloRate!==event.bowedTremolo?.rateHz)voice.tremolo?.(key.tremoloRate);
    if(key.pressure!==undefined&&key.pressure!==initialPressure)voice.expression?.(key.pressure);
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
  epoch++;lastTime=NaN;lastBeat=-1;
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
 function pitch(id:string,value:number,at?:number){
  const key=held.get(id);
  if(!key||!Number.isFinite(value)||value<0||value>127)return;
  key.monitorPitch=value;key.voice?.pitch?.(value);
  if(key.pitchSamples&&at!==undefined&&Number.isFinite(at)&&at>=key.attack.at){
   const beat=beatAt(at),written=sink.writePitch(value),last=key.pitchSamples.at(-1)!;
   if(beat>last.at+1e-6&&written>=0&&written<=127&&Math.abs(written-last.pitch)>.025){
    key.pitchSamples.push({at:beat,pitch:written});
    if(key.pitchSamples.length>96){
     // Preserve the onset and squeeze excess intermediate samples gently.
     let index=1,error=Infinity;
     for(let i=1;i<key.pitchSamples.length-1;i++){
      const [a,b,c]=key.pitchSamples.slice(i-1,i+2);
      const delta=Math.abs(b.pitch-(a.pitch+(c.pitch-a.pitch)*(b.at-a.at)/(c.at-a.at)));
      if(delta<error){index=i;error=delta;}
     }
     key.pitchSamples.splice(index,1);
    }
   }
  }
 }
 function legato(id:string,at:number,value:number,stringGesture?:RecordSurfaceRelease['stringGesture']){
  const key=held.get(id);
  if(!key||!validPitch(value)||!Number.isFinite(at)||at<key.attack.at)return;
  const written=sink.writePitch(value);
  if(!validPitch(written)||written===key.pitch){pitch(id,value);return;}
  const start=beatAt(at);
  if(key.start>=0&&start>key.start+1e-6)recordHeld(key,{id,at,stringGesture});
  if(start>=0)sink.prepare(start);
  key.start=start;key.pitch=written;
  key.attack={...key.attack,pitch:value,at,bowExpression:key.pressure??key.attack.bowExpression};
  key.vibratoAt=undefined;key.vibratoBeat=undefined;key.vibratoRate=undefined;
  key.vibratoDepth=undefined;key.vibratoCenter=undefined;key.vibratoPoints=undefined;
  if(key.pressure!==undefined)key.pressureSamples=start>=0?[{at:start,pressure:key.pressure}]:undefined;
  if(key.tremoloRate!==undefined){
   if(key.attack.bowedTremolo)key.attack.bowedTremolo={...key.attack.bowedTremolo,rateHz:key.tremoloRate};
   key.tremoloPoints=start>=0?[{at:start,hz:key.tremoloRate}]:undefined;
  }
  pitch(id,value);
 }
 function vibrato(id:string,at:number,rate=BOW_VIBRATO_DEFAULT,depth?:number,centerCents?:number){
  const key=held.get(id);if(!key||at<key.attack.at)return;
  const beat=beatAt(at);
  if(key.vibratoAt===undefined&&depth===0)return;
  if(key.vibratoAt===undefined){key.vibratoAt=at;key.vibratoBeat=beat;key.vibratoPoints=[];}
  if(key.vibratoRate===rate&&key.vibratoDepth===depth&&key.vibratoCenter===centerCents)return;
  key.vibratoRate=rate;key.vibratoDepth=depth;key.vibratoCenter=centerCents;
  if(key.vibratoPoints&&key.start>=0&&beat>=key.start)appendBowVibratoRate(key.vibratoPoints,beat,rate,depth,centerCents);
  key.voice?.vibrato?.(rate,depth??BOW_VIBRATO_DEFAULT_DEPTH,centerCents);
 }
 function tremolo(id:string,at:number,rate:number){
  const key=held.get(id);if(key?.tremoloRate===undefined||at<key.attack.at)return;
  const next=bowTremoloRate(rate);
  if(next===key.tremoloRate)return;
  key.tremoloRate=next;key.voice?.tremolo?.(next);
  const beat=beatAt(at);
  if(key.tremoloPoints&&beat>=key.start)appendBowTremoloRate(key.tremoloPoints,beat,next);
 }
 return {attack,release,clear,expression,pitch,legato,vibrato,tremolo};
}
