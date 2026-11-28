import {lyricLineStarts,parseLeadLyrics} from './leadLyrics';
import type {PerformanceLyricNote} from './performanceLyrics';

/** The shared karaoke draws the primary verse or a secondary-only syllable.
 * Use the same priority for line breaks; never take a verse 2 source as the
 * line layout of a primary verse. Generated bar-per-line sources are not
 * authored display line breaks. A malformed source leaves the words usable. */
export function voicePracticeLineStarts(
 notes:readonly PerformanceLyricNote[],
 sources:Readonly<Partial<Record<'1'|'2',{source:string}>>>|undefined,
 beats:number
):number[]{
 const primary=notes.some(note=>note.lyric?.trim());
 const source=sources?.[primary?'1':'2']?.source;
 if(!source)return [];
 const starts=notes.filter(note=>(primary?note.lyric:note.lyric2)?.trim()).map(note=>note.start).sort((a,b)=>a-b);
 try{
  const plan=parseLeadLyrics(source,beats);
  return !source.includes('||')||plan.notes.every(note=>note.absolute)?lyricLineStarts(plan,starts):[];
 }catch{return [];}
}

/** Follow an absolute score coordinate without letting the count-in land
 * on a previous passage, or the recording release tail turn the page early.
 * Range and note positions use stored bars, including a pickup's unused beats. */
export function voicePracticeLyricPosition(
 from:number,to:number,beats:number,
 targetBeat:number|undefined,lastBeat:number|undefined,
 timedBeat:number|null,waitingForPreview=false
){
 const start=(from-1)*beats,end=to*beats;
 if(timedBeat!==null||waitingForPreview){
  const relative=timedBeat??-1,span=end-start;
  return {
   beat:start+Math.min(Math.max(0,relative),Math.max(0,span-1e-5)),
   highlight:relative>=0&&relative<span
  };
 }
 return {beat:targetBeat??lastBeat??start,highlight:targetBeat!==undefined};
}
