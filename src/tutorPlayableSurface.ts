import {pianoWindow,pianoWindowCovering} from './pianoRegisters';
import {fingerboardMidi,MAX_VISUAL_FRET,type FingerboardString} from './stringFingerboard';

export type TutorInputLocation={hand?:'left'|'right';stringMidi?:number};
const clamp=(value:number,min:number,max:number)=>Math.min(max,Math.max(min,value));
export function tutorPianoKeys(register:readonly number[],target:number|null,start?:number|null){
 const nearby=target===null?register:[...register,target];
 const view=start==null?pianoWindowCovering(nearby,'all',60,10):pianoWindow([],'all',60,10,start);
 const step=100/view.whites.length;
 const keys=[
  ...view.whites.map((pitch,i)=>({pitch,black:false,left:i*step,width:step})),
  ...view.blacks.map(({pitch,left})=>({pitch,black:true,left:left-step*.33,width:step*.66})),
 ].sort((a,b)=>a.pitch-b.pitch);
 return {start:view.start,end:view.end,whiteCount:view.whites.length,keys};
}

/** Find an offset window for the score's concert pitch, respecting a supplied
 * string only when that string can actually sound the pitch. The open column
 * always remains available even when the offset viewport follows high notes. */
export function tutorFretStart(strings:readonly FingerboardString[],target:number|null,targetString:number|undefined,count:number,range:[number,number]):number{
 if(target===null)return 1;
 const offsets=strings.map(s=>({offset:target-s.midi,s})).filter(({offset,s})=>fingerboardMidi(s.midi,offset,range)!==null);
 const exact=offsets.find(({s})=>s.midi===targetString);
 const offset=exact?.offset??offsets.reduce((best,n)=>Math.min(best,n.offset),Infinity);
 return Number.isFinite(offset)?clamp(offset-Math.floor(count/2),1,MAX_VISUAL_FRET-count+1):1;
}

export function tutorPitchPads(center:number|null,start:number|null,[low,high]:[number,number]){
 const count=Math.min(12,high-low+1);
 const first=clamp(start??((center??Math.round((high+low)/2))-Math.floor(count/2)),low,high-count+1);
 return Array.from({length:count},(_,i)=>first+i);
}
