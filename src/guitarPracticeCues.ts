import {GUITAR_STANDARD_TUNING} from './guitarFretboard';
import type {GuitarPassageFrame} from './guitarPassagePlan';
import {deviationCents,expectedFrequency} from './learnPitch';

export type GuitarViewCue={current?:GuitarPassageFrame;upcoming:readonly GuitarPassageFrame[];openPitches:readonly number[]};

const attackKey=(beat:number)=>Math.round(beat*1e7);
export const guitarAttackBeats=(notes:readonly {start:number}[])=>new Set(notes.map(note=>attackKey(note.start)));

/** Current includes the full sounding overlap, not the lead chord. Ignore
 * release-only frames when previewing where to move next. */
export function guitarViewCue(frames:readonly GuitarPassageFrame[],beat:number,attackBeats:ReadonlySet<number>,countIn=false,openPitches:readonly number[]=GUITAR_STANDARD_TUNING):GuitarViewCue{
 let lo=0,hi=frames.length;
 while(lo<hi){
  const mid=(lo+hi)>>>1;
  if(frames[mid].start<=beat+1e-7)lo=mid+1;else hi=mid;
 }
 const prior=frames[lo-1],current=!countIn&&prior&&prior.end>beat+1e-7?prior:undefined;
 const upcoming:GuitarPassageFrame[]=[];
 for(let i=countIn&&prior?.start>=beat-1e-7?lo-1:lo;i<frames.length&&upcoming.length<3;i++){
  const frame=frames[i];
  if(attackBeats.has(attackKey(frame.start)))upcoming.push(frame);
 }
 return {current,upcoming,openPitches};
}

export function guitarOpenStringTuning(frequency:number|null,referenceHz:number,selected:string){
 const strings=GUITAR_STANDARD_TUNING.map((pitch,index)=>({
  pitch,stringNumber:6-index,frequency:expectedFrequency(pitch,referenceHz)
 }));
 if(frequency===null||!Number.isFinite(frequency)||frequency<=0)return {strings};
 const preferred=strings.find(s=>String(s.stringNumber)===selected);
 const matched=preferred??strings.reduce((prior,s)=>Math.abs(Math.log(frequency/s.frequency))<Math.abs(Math.log(frequency/prior.frequency))?s:prior);
 const cents=deviationCents(frequency,matched.pitch,referenceHz,false);
 return {strings,reading:cents===null?undefined:{...matched,cents,rounded:Math.round(cents)||0}};
}
