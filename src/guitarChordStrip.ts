import {midiName,parsePitch,sectionKey,type Project} from './music';
import {guitarInputHarmony,guitarHarmonyGrip,type GuitarInputHarmony} from './smartGuitarInput';
import type {GuitarSetup} from './guitarFretboard';
import type {GuitarInputGrip} from './guitarInputGesture';

export type GuitarChordStrip={harmony:GuitarInputHarmony;grip:GuitarInputGrip};
const mod=(n:number)=>((n%12)+12)%12;

/** Pin the sounding chord first. The other strips are choices, not an
 * automatically advancing accompaniment. The key fills holes in the song. */
export function guitarChordPalette(p:Project,bar:number,beat:number):GuitarInputHarmony[]{
 const row=p.bars[bar],transpose=p.transposeSemitones??0;
 const key=row?sectionKey(p,row.section):'C';
 const result=new Map<string,GuitarInputHarmony>();
 function add(h:GuitarInputHarmony|undefined){
  if(!h)return;
  const id=h.pitchClasses.join(',')+'/'+(h.bass??'');
  if(!result.has(id))result.set(id,h);
 }
 const from=(index:number,at:number)=>{
  const row=p.bars[index];if(row)add(guitarInputHarmony(row.chord,p.beats,at,sectionKey(p,row.section),transpose));
 };
 from(bar,beat);
 for(let i=0;i<p.beats;i++)from(bar,i);
 for(const offset of [1,-1,2,-2])for(let i=0;i<p.beats;i++)from(bar+offset,i);
 const m=/^([A-G][#b]?)(m)?$/.exec(key),tonic=m?parsePitch(m[1]+'4'):60;
 const intervals=m?.[2]?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11];
 const quality=m?.[2]?['m','dim','','m','m','','']:['','m','m','','','m','dim'];
 for(const i of [0,3,4,5,1,2,6]){
  const symbol=midiName(60+mod((tonic??60)+intervals[i])).replace(/\d+$/,'')+quality[i];
  add(guitarInputHarmony(symbol,p.beats,0,key,transpose));
 }
 return [...result.values()].slice(0,12);
}

const solved=new Map<string,GuitarInputGrip|undefined>();
export function guitarPlayableStrips(chords:readonly GuitarInputHarmony[],setup?:GuitarSetup,limit=8):GuitarChordStrip[]{
 const result:GuitarChordStrip[]=[];
 for(const harmony of chords){
  if(result.length>=limit)break;
  const key=JSON.stringify([harmony.pitchClasses,harmony.bass,setup?.capo,setup?.tuning]);
  if(!solved.has(key)){
   if(solved.size>=180)solved.delete(solved.keys().next().value!);
   solved.set(key,guitarHarmonyGrip(harmony,setup));
  }
  const grip=solved.get(key);
  if(grip)result.push({harmony,grip});
 }
 return result;
}
