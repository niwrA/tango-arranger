import {chordSlotStarts,guitarHarmonies,parsePitch,sectionKey,soundingChord,type Project} from './music';

export const pitchClass=(pitch:number)=>(pitch%12+12)%12;
export type SmartHarmony={symbol:string;pitchClasses:readonly number[];bass?:number;through:number};
// Keep legacy blanks and explicit N.C. as timed slots, not as chords.
function smartHarmonySlot(symbol:string,beats:number,through:number,key:string,transpose:number):SmartHarmony|undefined{
 if(!symbol||/^(?:n\.?\s*c\.?|no chord|[-—])$/i.test(symbol))return;
 try{
  const [parsed]=guitarHarmonies(symbol,beats);
  if(!parsed)return;
  return {symbol:soundingChord(parsed.symbol,key,transpose),pitchClasses:parsed.pitchClasses.map(pc=>pitchClass(pc+transpose)),
   ...(parsed.bass===undefined?{}:{bass:pitchClass(parsed.bass+transpose)}),through};
 }catch{return undefined;}
}
export function resolveSmartHarmony(chords:string,beats:number,beat:number,key:string,transpose:number):SmartHarmony|undefined{
 if(!Number.isFinite(beat)||beat<0||beat>=beats)return;
 const slots=chords.split(',').map(s=>s.trim()),starts=chordSlotStarts(beats,slots.length);
 if(!starts.length)return;
 let index=0;while(starts[index+1]!==undefined&&starts[index+1]<=beat+1e-8)index++;
 return smartHarmonySlot(slots[index],beats,starts[index+1]??beats,key,transpose);
}
export function smartHarmoniesInBar(p:Project,bar:number):SmartHarmony[]{
 const row=p.bars[bar];if(!row)return [];
 const beats=p.beats,slots=row.chord.split(',').map(s=>s.trim()),starts=chordSlotStarts(beats,slots.length);
 const key=sectionKey(p,row.section),transpose=p.transposeSemitones??0;
 return starts.flatMap((_,i)=>{
  const harmony=smartHarmonySlot(slots[i],beats,starts[i+1]??beats,key,transpose);
  return harmony?[harmony]:[];
 });
}
export function smartHarmonyAt(p:Project,bar:number,beat:number){
 const row=p.bars[bar];
 return row?resolveSmartHarmony(row.chord,p.beats,beat,sectionKey(p,row.section),p.transposeSemitones??0):undefined;
}
export function scalePitchClasses(key:string,transpose:number){
 const m=/^([A-G][#b]?)(m)?$/.exec(key);
 const tonic=m?parsePitch(m[1]+'4'):null;
 return tonic===null?[]:(m?.[2]?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11]).map(x=>pitchClass(tonic+x+transpose));
}
