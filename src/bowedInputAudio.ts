import {bowedApproachSeconds,bowTremoloRate,validBowTremoloRateCurve,type BowTremoloRateCurve,bowVibratoCenter,bowVibratoDepth,bowVibratoRate,BOW_VIBRATO_DEFAULT,BOW_VIBRATO_DEFAULT_DEPTH,validBowVibratoRateCurve,type BowVibratoRateCurve} from './violinCapture';
import {validBellowsPressure,validBellowsPressureCurve,type BellowsPressureCurve} from './bellowsPressureCurve';
import type {TangoGesture} from './tangoGestures';
import {playLocalBowed,setLocalBowedGain,stopLocalBowed} from './localBowedSamples';

export type BowedAudioNote={pitch:number;velocity:number;durationSeconds?:number;expression?:number;curve?:BellowsPressureCurve;
 technique?:'arco'|'pizzicato';tremolo?:number;tremoloRateCurve?:BowTremoloRateCurve;vibrato?:boolean;vibratoStart?:number;vibratoRateCurve?:BowVibratoRateCurve;gestureControlled?:boolean;gesture?:TangoGesture;approachFrom?:number;accent?:boolean;gainDb?:number;instrument?:string;stringMidi?:number;referenceHz?:number;endVelocity?:number};
const active=new Set<{ctx:AudioContext;inst:string;stop:()=>void;setGain:(db:number)=>void}>();
const strings=new WeakMap<AudioContext,Map<string,()=>void>>();
const hz=(pitch:number,reference=440)=>reference*2**((pitch-69)/12);
function hold(param:AudioParam,when:number){
 if(typeof param.cancelAndHoldAtTime==='function'){param.cancelAndHoldAtTime(when);return;}
 const value=param.value;param.cancelScheduledValues(when);param.setValueAtTime(value,when);
}
export function stopBowedInputAudio(ctx?:AudioContext,include:(inst:string)=>boolean=()=>true){
 for(const voice of active)if((!ctx||voice.ctx===ctx)&&include(voice.inst))voice.stop();
 stopLocalBowed(ctx,include);
}
export function setBowedInputGain(inst:string,db:number){
 for(const voice of active)if(voice.inst===inst)voice.setGain(db);
 setLocalBowedGain(inst,db);
}
type BowedAudioVoice={stop:()=>void;release:()=>void;expression:(value:number)=>void;pitch:(pitch:number)=>void;vibrato?:(rate:number,depth?:number,centerCents?:number)=>void;tremolo?:(rate:number)=>void};
export function playBowedInputAudio(ctx:AudioContext,n:BowedAudioNote,when:number,destination:AudioNode=ctx.destination,base?:string):BowedAudioVoice|undefined{
 // Two independently audible sirena contours use the same model together:
 // do not silently drop the partner or swap only one side to a different bank.
 if(n.gesture?.partner?.length){
  const {partner,...gesture}=n.gesture;
  const first=playBowedInputAudio(ctx,{...n,gesture,gainDb:(n.gainDb??0)-5},when,destination);
  const second=playBowedInputAudio(ctx,{...n,pitch:partner[0].pitch,stringMidi:undefined,gesture:{...gesture,points:partner},gainDb:(n.gainDb??0)-5},when,destination);
  return first&&second?{stop:()=>{first.stop();second.stop();},release:()=>{first.release();second.release();},expression:(x:number)=>{first.expression(x);second.expression(x);},pitch:(x:number)=>first.pitch(x)}:first??second;
 }
 if(!Number.isFinite(n.pitch)||n.pitch<0||n.pitch>127||!Number.isFinite(n.velocity)||
  (n.durationSeconds!==undefined&&(!Number.isFinite(n.durationSeconds)||n.durationSeconds<=0)))return;
 const part=n.instrument??'';
 const ownership=ctx&&strings.get(ctx)||new Map<string,()=>void>();
 if(!strings.has(ctx))strings.set(ctx,ownership);
 const physical=n.durationSeconds===undefined&&n.technique!=='pizzicato'&&n.stringMidi!==undefined?part+':'+n.stringMidi:undefined;
 if(physical)ownership.get(physical)?.();
 const local=base&&part&&!n.gestureControlled&&n.vibratoStart===undefined?playLocalBowed(ctx,base,part,n,when,destination):undefined;
 if(local){
  if(physical)ownership.set(physical,local.stop);
  return local;
 }
 const start=Math.max(ctx.currentTime+.002,when),pizz=n.technique==='pizzicato',bass=n.pitch<55;
 const limit=(v:number)=>Math.min(1.5,Math.max(.25,v));
 const level=Math.min(.24,(n.velocity/127)**1.25*.13);
 const tone=ctx.createOscillator(),body=ctx.createOscillator(),bodyGain=ctx.createGain(),color=ctx.createBiquadFilter();
 const envelope=ctx.createGain(),expression=ctx.createGain(),mix=ctx.createGain();
 const setGain=(db:number)=>{mix.gain.value=10**(db/20);};setGain(n.gainDb??0);
 tone.type=pizz?'triangle':'sawtooth';body.type='sine';bodyGain.gain.value=bass?.65:.22;
 color.type='lowpass';color.Q.value=pizz?.65:1.1;
 const set=(gain:number,t:number,immediate=false)=>{
  const value=limit(gain),cutoff=(bass?950:1850)*(pizz?1:Math.sqrt(value));
  if(immediate){expression.gain.setValueAtTime(value,t);color.frequency.setValueAtTime(cutoff,t);}
  else{expression.gain.linearRampToValueAtTime(value,t);color.frequency.linearRampToValueAtTime(cutoff,t);}
 };
 const setPitch=(pitch:number,t:number,immediate=false)=>{
  for(const osc of [tone,body]){if(immediate)osc.frequency.setValueAtTime(hz(pitch,n.referenceHz),t);else osc.frequency.exponentialRampToValueAtTime(hz(pitch,n.referenceHz),t);}
 };
 const curve=validBellowsPressureCurve(n.curve)?n.curve:undefined;
 set(curve?.[0].pressure??(validBellowsPressure(n.expression)?n.expression:1),start,true);
 setPitch(n.gesture?.points[0]?.pitch??n.approachFrom??n.pitch,start,true);
 tone.connect(color);body.connect(bodyGain);bodyGain.connect(color);color.connect(envelope);envelope.connect(expression);expression.connect(mix);mix.connect(destination);
 envelope.gain.setValueAtTime(.00001,start);
 const rise=pizz?.005:n.accent?.018:.042;
 envelope.gain.linearRampToValueAtTime(Math.max(.00002,level),start+rise);
 if(pizz)envelope.gain.exponentialRampToValueAtTime(.00001,start+(bass?.72:.42));
 const mod:OscillatorNode[]=[];
 function modulate(rate:number,amount:number,params:AudioParam[],onset=start,fadeIn=true){
  const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.setValueAtTime(rate,onset);
  lfo.connect(depth);for(const param of params)depth.connect(param);
  if(fadeIn&&onset>start){depth.gain.setValueAtTime(0,onset);depth.gain.linearRampToValueAtTime(amount,onset+.045);}
  else depth.gain.setValueAtTime(amount,onset);
  lfo.start(onset);
  lfo.onended=()=>{lfo.disconnect();depth.disconnect();};mod.push(lfo);return {lfo,depth};
 }
 const tremoloCurve=validBowTremoloRateCurve(n.tremoloRateCurve)?n.tremoloRateCurve:undefined;
 const initialTremolo=tremoloCurve?.[0].hz??n.tremolo;
 const tremolo=!pizz&&initialTremolo?modulate(bowTremoloRate(initialTremolo),level*.27,[envelope.gain]).lfo:undefined;
 for(const p of tremoloCurve?.slice(1)??[])if(n.durationSeconds&&tremolo)tremolo.frequency.linearRampToValueAtTime(p.hz,start+p.at*n.durationSeconds);
 let vibratoMod:ReturnType<typeof modulate>|undefined;
 function vibratoAt(onset:number,rate:number,cents:number,centerCents:number){
  if(pizz)return;
  const hz=bowVibratoRate(rate),amount=bowVibratoDepth(cents),center=bowVibratoCenter(centerCents);
  for(const osc of [tone,body]){
   hold(osc.detune,onset);osc.detune.linearRampToValueAtTime(center,onset+.025);
  }
  if(!vibratoMod){
   if(amount!==0)vibratoMod=modulate(hz,amount,[tone.detune,body.detune],onset);
   return;
  }
  hold(vibratoMod.lfo.frequency,onset);hold(vibratoMod.depth.gain,onset);
  vibratoMod.lfo.frequency.linearRampToValueAtTime(hz,onset+.025);
  vibratoMod.depth.gain.linearRampToValueAtTime(amount,onset+.025);
 }
 if(!pizz&&(n.vibrato||n.vibratoStart!==undefined)){
  const onset=n.vibratoStart??0,duration=n.durationSeconds??0;
  const curve=validBowVibratoRateCurve(n.vibratoRateCurve)?n.vibratoRateCurve:undefined;
  const first=curve?.filter(p=>p.at<=onset).at(-1)??curve?.[0];
  for(const osc of [tone,body])osc.detune.setValueAtTime(first?.centerCents??0,start+duration*onset);
  vibratoMod=modulate(first?.hz??BOW_VIBRATO_DEFAULT,first?.cents??BOW_VIBRATO_DEFAULT_DEPTH,[tone.detune,body.detune],start+duration*onset,false);
  if(duration&&curve)for(const p of curve)if(p.at>onset){
   const when=start+duration*p.at;
   vibratoMod.lfo.frequency.linearRampToValueAtTime(p.hz,when);
   vibratoMod.depth.gain.linearRampToValueAtTime(p.cents??BOW_VIBRATO_DEFAULT_DEPTH,when);
   for(const osc of [tone,body])osc.detune.linearRampToValueAtTime(p.centerCents??0,when);
  }
 }
 let dead=false;
 let scheduledEnd=Infinity;
 const stop=()=>finish(ctx.currentTime,true);
 function finish(t:number,immediate=false){
  if(dead&&!immediate)return;
  if(immediate&&t>=scheduledEnd)return;
  dead=true;
  const releaseTime=immediate?Math.max(start,t):Math.max(start+.035,t);
  const end=releaseTime+(immediate?.01:pizz?.025:.085);scheduledEnd=end;
  hold(envelope.gain,releaseTime);envelope.gain.linearRampToValueAtTime(.00001,end);
  for(const node of [tone,body,...mod])node.stop(end+.008);
 }
 const voice={ctx,inst:part,stop,setGain};
 tone.onended=()=>{
  active.delete(voice);
  if(physical&&ownership.get(physical)===stop)ownership.delete(physical);
  tone.disconnect();body.disconnect();bodyGain.disconnect();color.disconnect();envelope.disconnect();expression.disconnect();mix.disconnect();};
 active.add(voice);
 if(physical)ownership.set(physical,stop);
 tone.start(start);body.start(start);
 if(n.durationSeconds!==undefined){
  const duration=Math.max(.02,n.durationSeconds);
  for(const p of curve?.slice(1)??[])set(p.pressure,start+p.at*duration);
  if(n.endVelocity!==undefined&&!curve&&!pizz)set(limit(n.endVelocity/Math.max(1,n.velocity)),start+duration);
  if(n.gesture)for(const p of n.gesture.points.slice(1))setPitch(p.pitch,start+p.at*duration);
  else if(n.approachFrom!==undefined)setPitch(n.pitch,start+bowedApproachSeconds(duration));
  finish(start+duration);
 }
 return {stop,release:()=>finish(ctx.currentTime),tremolo:rate=>{
  if(dead||!tremolo)return;
  const now=Math.max(start,ctx.currentTime);hold(tremolo.frequency,now);tremolo.frequency.linearRampToValueAtTime(bowTremoloRate(rate),now+.035);
 },vibrato:(rate,cents=BOW_VIBRATO_DEFAULT_DEPTH,center=0)=>{if(!dead)vibratoAt(Math.max(start,ctx.currentTime),rate,cents,center);},expression:(v:number)=>{
  if(dead||pizz||!validBellowsPressure(v))return;
  const now=Math.max(start,ctx.currentTime);
  hold(expression.gain,now);hold(color.frequency,now);set(v,now+.035);
 }, pitch:(pitch:number)=>{
  if(dead||pizz||!Number.isFinite(pitch)||pitch<0||pitch>127)return;
  const now=Math.max(start,ctx.currentTime);
  for(const osc of [tone,body])hold(osc.frequency,now);
  setPitch(pitch,now+.038);
 }};
}
