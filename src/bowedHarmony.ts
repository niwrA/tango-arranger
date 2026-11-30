import {midiName,parsePitch,sectionKey,type Project} from './music';
import {pitchClass,resolveSmartHarmony,type SmartHarmony} from './smartHarmony';
import {fingerboardStrings} from './stringFingerboard';

export type BowedPosition={pitch:number;stringMidi:number};
export function bowedHarmonyPalette(p:Project,bar:number){
 const row=p.bars[bar],key=row?sectionKey(p,row.section):'C',shift=p.transposeSemitones??0;
 const list=new Map<string,SmartHarmony>();
 const add=(c?:SmartHarmony)=>{if(c&&!list.has(c.symbol))list.set(c.symbol,c);};
 for(const i of [bar,bar+1,bar-1]){
  const row=p.bars[i];if(row)for(let beat=0;beat<p.beats;beat++)add(resolveSmartHarmony(row.chord,p.beats,beat,sectionKey(p,row.section),shift));
 }
 const tonic=parsePitch(key.replace(/m$/,'')+'4')??60,minor=key.endsWith('m');
 for(const [offset,quality] of [[0,minor?'m':''],[5,minor?'m':''],[7,'7'],[minor?3:9,minor?'':'m']] as const)
  add(resolveSmartHarmony(midiName(60+pitchClass(tonic+offset)).replace(/\d+$/,'')+quality,p.beats,0,key,shift));
 return [...list.values()].slice(0,7);
}
const options=(inst:string,range:[number,number],pc:number,fretLimit:number):BowedPosition[]=>fingerboardStrings(inst).flatMap(row=>
 Array.from({length:fretLimit+1},(_,i)=>row.midi+i).filter(pitch=>pitch>=range[0]&&pitch<=range[1]&&pitchClass(pitch)===pc).map(pitch=>({pitch,stringMidi:row.midi})));
export function bowedChordPair(inst:string,range:[number,number],chord:SmartHarmony):BowedPosition[]{
 if(!inst.startsWith('Violin'))return [];
 const rows=fingerboardStrings(inst),pairs:{points:BowedPosition[];cost:number}[]=[];
 for(const aClass of chord.pitchClasses)for(const bClass of chord.pitchClasses){
  if(aClass===bClass)continue;
  for(const a of options(inst,range,aClass,7))for(const b of options(inst,range,bClass,7)){
   if(rows.findIndex(r=>r.midi===a.stringMidi)!==rows.findIndex(r=>r.midi===b.stringMidi)+1||a.pitch>=b.pitch)continue;
   const af=a.pitch-a.stringMidi,bf=b.pitch-b.stringMidi,span=af&&bf?Math.abs(af-bf):0;
   if(span>3)continue;
   const quality=chord.pitchClasses[1],both=[aClass,bClass];
   const cost=(both.includes(quality)?0:3)+(both.includes(chord.pitchClasses[0])?0:.8)+span
     +Math.abs((a.pitch+b.pitch)/2-67)*.18+(af+bf)*.08;
   pairs.push({points:[a,b],cost});
  }
 }
 return pairs.sort((a,b)=>a.cost-b.cost)[0]?.points??[];
}
export function bowedBassTargets(inst:string,range:[number,number],chord:SmartHarmony){
 if(!inst.startsWith('Contrabass'))return [];
 const low=chord.bass??chord.pitchClasses[0];
 const nearest=(pc:number)=>options(inst,range,pc,7).sort((a,b)=>Math.abs(a.pitch-37)-Math.abs(b.pitch-37)+(.13*(a.pitch-a.stringMidi-b.pitch+b.stringMidi)))[0];
 const root=nearest(low);
 const approach=root?options(inst,range,pitchClass(low-1),7)
  .filter(pos=>pos.pitch===root.pitch-1)
  .sort((a,b)=>Number(a.stringMidi!==root.stringMidi)-Number(b.stringMidi!==root.stringMidi)+(a.pitch-a.stringMidi-b.pitch+b.stringMidi)*.08)[0]:undefined;
 return ([[chord.bass===undefined?'Root':'Slash bass',root],['Third / sus',nearest(chord.pitchClasses[1])],
  ['Fifth',nearest(chord.pitchClasses[2])],['Approach',approach]] as const)
  .flatMap(([label,pos])=>pos?[{label,...pos}]:[]);
}
