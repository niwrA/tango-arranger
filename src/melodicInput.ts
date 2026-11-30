import {pitchClass,scalePitchClasses} from './smartHarmony';
import {playVoiceGuide} from './voiceGuideAudio';

export function isMelodicPart(inst:string){
 return /^Voice(?: |$)/.test(inst);
}
export function melodicRegister(range:readonly[number,number],center:number,key:string,scale:boolean,transpose:number){
 const lo=Math.max(0,Math.ceil(range[0])),hi=Math.min(127,Math.floor(range[1]));
 if(hi<lo)return [];
 const start=Math.max(lo,Math.min(hi-11,Math.round(center)-5));
 const allowed=scale?scalePitchClasses(key,transpose):[];
 return Array.from({length:Math.min(12,hi-start+1)},(_,i)=>start+i).filter(p=>!allowed.length||allowed.includes(pitchClass(p)));
}
export function melodicVelocity(level:number,pressure:number){
 const touch=pressure>0&&pressure!==.5?Math.max(.65,Math.min(1.15,.62+pressure*.56)):1;
 return Math.max(1,Math.min(127,Math.round(level*touch)));
}
export function playMelodicInput(ctx:AudioContext,inst:string,pitch:number,velocity:number,destination:AudioNode,referenceHz=440,gainDb=0,expression=1){
 if(!isMelodicPart(inst))return;
 const now=ctx.currentTime;
 const voice=playVoiceGuide(ctx,inst,{pitch,velocity,durationSeconds:1},now,{held:true,live:true,destination,referenceHz,gainDb,expression,vibrato:false});
 if(!voice)return;
 return {release:(damped?:boolean)=>damped?voice.stop():voice.release(Math.max(ctx.currentTime,now+.075)),stop:()=>voice.stop(),pitch:voice.pitch,expression:voice.expression,vibrato:voice.vibrato};
}
