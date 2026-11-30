import {guitarHarmonies,parsePitch,soundingChord} from './music';
import type {Project} from './music';
import {sectionKey} from './music';

export const pitchClass=(pitch:number)=>(pitch%12+12)%12;
export type SmartHarmony={symbol:string;pitchClasses:readonly number[];bass?:number;through:number};
export function resolveSmartHarmony(chords:string,beats:number,beat:number,key:string,transpose:number):SmartHarmony|undefined{
 if(!Number.isFinite(beat)||beat<0||beat>=beats||!Number.isInteger(beats)||beats<=0)return;
 const slots=chords.split(',').map(s=>s.trim());
 if(slots.length>beats)return;
 const starts=slots.map((_,i)=>Math.floor(i*beats/slots.length));
 let index=0;while(starts[index+1]!==undefined&&starts[index+1]<=beat+1e-8)index++;
 const symbol=slots[index];
 if(!symbol||/^(?:n\.?\s*c\.?|no chord|[-—])$/i.test(symbol))return;
 try{
  const [parsed]=guitarHarmonies(symbol,beats);
  if(!parsed)return;
  return {symbol:soundingChord(parsed.symbol,key,transpose),pitchClasses:parsed.pitchClasses.map(pc=>pitchClass(pc+transpose)),
   ...(parsed.bass===undefined?{}:{bass:pitchClass(parsed.bass+transpose)}),through:starts[index+1]??beats};
 }catch{return undefined;}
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
