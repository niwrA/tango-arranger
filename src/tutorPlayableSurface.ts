import {PIANO_HIGH,PIANO_LOW,PIANO_WHITES,pianoWindow,pianoWindowCovering} from './pianoRegisters';
import {fingerboardMidi,MAX_VISUAL_FRET,type FingerboardString} from './stringFingerboard';

import type {TutorLocation} from './onscreenTutor';

export type TutorInputLocation=Pick<TutorLocation,'hand'|'stringMidi'|'harmonic'>;
export type TutorHarmonicTouch={stringMidi:number;fret:number;pitch:number};

export function isTutorHarmonicTouch(touch:TutorHarmonicTouch|undefined,stringMidi:number,fret:number){
 return touch?.stringMidi===stringMidi&&touch.fret===fret;
}
export function tutorStringPress(stringMidi:number,fret:number,stoppedPitch:number|null,touch?:TutorHarmonicTouch){
 if(isTutorHarmonicTouch(touch,stringMidi,fret)&&touch)
  return {pitch:touch.pitch,location:{stringMidi,harmonic:true} satisfies TutorInputLocation};
 return {pitch:stoppedPitch,location:{stringMidi} satisfies TutorInputLocation};
}
const clamp=(value:number,min:number,max:number)=>Math.min(max,Math.max(min,value));
/** Exact recording slices may begin/end on a black key. Reserve enough of a
 * neighboring white key's space to keep that edge key fully selectable. */
function pianoRecordSlice(bounds:readonly [number,number]){
 const start=clamp(Math.round(bounds[0]),PIANO_LOW,PIANO_HIGH);
 const end=clamp(Math.round(bounds[1]),start,PIANO_HIGH);
 const whites=PIANO_WHITES.filter(pitch=>pitch>=start&&pitch<=end);
 const firstBlack=whites[0]!==start,lastBlack=whites.at(-1)!==end;
 const whiteCount=Math.max(1,whites.length+Number(firstBlack)*.34+Number(lastBlack)*.34);
 const step=100/whiteCount,padding=firstBlack?.34:0;
 const whiteSet=new Set(whites);
 const keys=Array.from({length:end-start+1},(_,i)=>{
  const pitch=start+i,black=!whiteSet.has(pitch),before=whites.filter(white=>white<pitch).length;
  const left=whites.length?(padding+before-(black?.33:0))*step:((whiteCount-.66)/2)*step;
  return {pitch,black,left:Math.max(0,left),width:step*(black?.66:1)};
 });
 return {start,end,whiteCount,keys};
}

export function tutorPianoKeys(register:readonly number[],target:number|null,start?:number|null,bounds?:readonly [number,number]){
 if(bounds)return pianoRecordSlice(bounds);
 const nearby=target===null?register:[...register,target];
 const view=start==null?pianoWindowCovering(nearby,'all',60,10):pianoWindow([],'all',60,10,start);
 const step=100/view.whites.length;
 const keys=[
  ...view.whites.map((pitch,i)=>({pitch,black:false,left:i*step,width:step})),
  ...view.blacks.map(({pitch,left})=>({pitch,black:true,left:left-step*.33,width:step*.66})),
 ].sort((a,b)=>a.pitch-b.pitch);
 return {start:view.start,end:view.end,whiteCount:view.whites.length,keys};
}

/** A narrow phone register must move by less than an octave so no notes are
 * skipped between pages. Retain the width and clamp at the physical endpoints. */
export function shiftPianoRecordBounds(bounds:readonly [number,number],delta:number,[low,high]:readonly [number,number]=[PIANO_LOW,PIANO_HIGH]):[number,number]{
 const start=clamp(bounds[0],low,high),end=clamp(bounds[1],start,high);
 const width=end-start;
 const movement=Math.sign(delta)*Math.min(Math.abs(delta),Math.max(1,width));
 const newStart=clamp(start+movement,low,high-width);
 return [newStart,newStart+width];
}

/** Find an offset window for the score's concert pitch, respecting a supplied
 * string only when that string can actually sound the pitch. The open column
 * always remains available even when the offset viewport follows high notes. */
export function tutorFretStart(strings:readonly FingerboardString[],target:number|null,targetString:number|undefined,count:number,range:[number,number],maxFret=MAX_VISUAL_FRET,touch?:TutorHarmonicTouch):number{
 if(touch)return clamp(touch.fret-Math.floor(count/2),1,maxFret-count+1);
 if(target===null)return 1;
 const offsets=strings.map(s=>({offset:target-s.midi,s})).filter(({offset,s})=>fingerboardMidi(s.midi,offset,range,maxFret)!==null);
 const exact=offsets.find(({s})=>s.midi===targetString);
 const offset=exact?.offset??offsets.reduce((best,n)=>Math.min(best,n.offset),Infinity);
 return Number.isFinite(offset)?clamp(offset-Math.floor(count/2),1,maxFret-count+1):1;
}

export function tutorPitchPads(center:number|null,start:number|null,[low,high]:[number,number]){
 const count=Math.min(12,high-low+1);
 const first=clamp(start??((center??Math.round((high+low)/2))-Math.floor(count/2)),low,high-count+1);
 return Array.from({length:count},(_,i)=>first+i);
}
