import {validBellowsPressure,validBellowsPressureCurve,type BellowsPressureCurve} from './bellowsPressureCurve';
import type {TangoGesture} from './tangoGestures';

type BowedAudioNote={pitch:number;velocity:number;durationSeconds?:number;expression?:number;curve?:BellowsPressureCurve;
 technique?:'arco'|'pizzicato';tremolo?:number;vibrato?:boolean;gesture?:TangoGesture;approachFrom?:number;accent?:boolean;gainDb?:number};
const active=new Set<()=>void>();
const hz=(pitch:number)=>440*2**((pitch-69)/12);
function hold(param:AudioParam,when:number){
 if(typeof param.cancelAndHoldAtTime==='function'){param.cancelAndHoldAtTime(when);return;}
 const value=param.value;param.cancelScheduledValues(when);param.setValueAtTime(value,when);
}
export function stopBowedInputAudio(){for(const stop of active)stop();}
export function playBowedInputAudio(ctx:AudioContext,n:BowedAudioNote,when:number,destination:AudioNode=ctx.destination){
 if(!Number.isFinite(n.pitch)||n.pitch<0||n.pitch>127||!Number.isFinite(n.velocity)||
  (n.durationSeconds!==undefined&&(!Number.isFinite(n.durationSeconds)||n.durationSeconds<=0)))return;
 const start=Math.max(ctx.currentTime+.002,when),pizz=n.technique==='pizzicato',bass=n.pitch<55;
 const limit=(v:number)=>Math.min(1.5,Math.max(.25,v));
 const level=Math.min(.24,(n.velocity/127)**1.25*.13*10**((n.gainDb??0)/20));
 const tone=ctx.createOscillator(),body=ctx.createOscillator(),bodyGain=ctx.createGain(),color=ctx.createBiquadFilter();
 const envelope=ctx.createGain(),expression=ctx.createGain();
 tone.type=pizz?'triangle':'sawtooth';body.type='sine';bodyGain.gain.value=bass?.65:.22;
 color.type='lowpass';color.Q.value=pizz?.65:1.1;
 const set=(gain:number,t:number,immediate=false)=>{
  const value=limit(gain),cutoff=(bass?950:1850)*(pizz?1:Math.sqrt(value));
  if(immediate){expression.gain.setValueAtTime(value,t);color.frequency.setValueAtTime(cutoff,t);}
  else{expression.gain.linearRampToValueAtTime(value,t);color.frequency.linearRampToValueAtTime(cutoff,t);}
 };
 const setPitch=(pitch:number,t:number,immediate=false)=>{
  for(const osc of [tone,body]){if(immediate)osc.frequency.setValueAtTime(hz(pitch),t);else osc.frequency.exponentialRampToValueAtTime(hz(pitch),t);}
 };
 const curve=validBellowsPressureCurve(n.curve)?n.curve:undefined;
 set(curve?.[0].pressure??(validBellowsPressure(n.expression)?n.expression:1),start,true);
 setPitch(n.gesture?.points[0]?.pitch??n.approachFrom??n.pitch,start,true);
 tone.connect(color);body.connect(bodyGain);bodyGain.connect(color);color.connect(envelope);envelope.connect(expression);expression.connect(destination);
 envelope.gain.setValueAtTime(.00001,start);
 const rise=pizz?.005:n.accent?.018:.042;
 envelope.gain.linearRampToValueAtTime(Math.max(.00002,level),start+rise);
 if(pizz)envelope.gain.exponentialRampToValueAtTime(.00001,start+(bass?.72:.42));
 const mod:OscillatorNode[]=[];
 function modulate(rate:number,amount:number,param:AudioParam){
  const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.value=rate;depth.gain.value=amount;
  lfo.connect(depth);depth.connect(param);lfo.start(start);
  lfo.onended=()=>{lfo.disconnect();depth.disconnect();};mod.push(lfo);
 }
 if(!pizz&&n.tremolo)modulate(Math.min(24,Math.max(4,n.tremolo)),level*.27,envelope.gain);
 if(!pizz&&n.vibrato)for(const osc of [tone,body])modulate(5.8,23,osc.detune);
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
 tone.onended=()=>{active.delete(stop);tone.disconnect();body.disconnect();bodyGain.disconnect();color.disconnect();envelope.disconnect();expression.disconnect();};
 active.add(stop);
 tone.start(start);body.start(start);
 if(n.durationSeconds!==undefined){
  const duration=Math.max(.02,n.durationSeconds);
  for(const p of curve?.slice(1)??[])set(p.pressure,start+p.at*duration);
  if(n.gesture)for(const p of n.gesture.points.slice(1))setPitch(p.pitch,start+p.at*duration);
  else if(n.approachFrom!==undefined)setPitch(n.pitch,start+Math.min(.14,duration*.48));
  finish(start+duration);
 }
 return {stop,release:()=>finish(ctx.currentTime),expression:(v:number)=>{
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
