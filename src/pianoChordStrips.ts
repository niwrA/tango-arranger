import {midiName,parsePitch,sectionKey,type Project} from './music';
import {pitchClass,resolveSmartHarmony,type SmartHarmony} from './smartHarmony';

export type PianoChordZone={id:string;label:string;hand:1|2;pitches:number[];register?:'higher'|'default'|'lower'};
export type PianoChordStrip={id:string;symbol:string;upper:PianoChordZone[];lower:PianoChordZone[]};

export function pianoChordPalette(project:Project,bar:number):SmartHarmony[]{
 const shift=project.transposeSemitones??0;
 const reference=project.bars[bar],key=reference?sectionKey(project,reference.section):'C';
 const found=new Map<string,SmartHarmony>();
 const add=(h?:SmartHarmony)=>{
  if(!h)return;const id=h.pitchClasses.join(',')+'/'+(h.bass??'');
  if(!found.has(id))found.set(id,h);
 };
 for(const i of [bar,bar+1,bar-1,bar+2,bar-2]){
  const row=project.bars[i];
  if(row)for(let beat=0;beat<project.beats;beat++)add(resolveSmartHarmony(row.chord,project.beats,beat,sectionKey(project,row.section),shift));
 }
 const minor=key.endsWith('m'),tonic=parsePitch(key.replace(/m$/,'')+'4')??60;
 const degrees=minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11],qualities=minor?['m','dim','','m','m','','']:['','m','m','','','m','dim'];
 for(const i of [0,3,4,5,1,2,6]){
  const symbol=midiName(60+pitchClass(tonic+degrees[i])).replace(/\d+$/,'')+qualities[i];
  add(resolveSmartHarmony(symbol,project.beats,0,key,shift));
 }
 return [...found.values()].slice(0,8);
}
function nearest(pc:number,around:number,min:number,max:number){
 const pitches:Array<number>=[];
 for(let n=min;n<=max;n++)if(pitchClass(n)===pc)pitches.push(n);
 return pitches.sort((a,b)=>Math.abs(a-around)-Math.abs(b-around)||a-b)[0];
}

/** Pitches are written coordinates for the existing keyboard/recording path;
 * labels and allowed chord classes are concert, so transpose happens once. */
export function pianoPlayableStrip(h:SmartHarmony,range:readonly [number,number],transpose:number,split:number):PianoChordStrip{
 const [lo,hi]=range;
 const root=pitchClass(h.pitchClasses[0]-transpose),bass=pitchClass((h.bass??h.pitchClasses[0])-transpose);
 const classes=h.pitchClasses.slice(0,4).map(pc=>pitchClass(pc-transpose)).sort((a,b)=>pitchClass(a-root)-pitchClass(b-root));
 const upper:PianoChordZone[]=[],lower:PianoChordZone[]=[];
 const floor=Math.max(lo,split-7);
 const rootSpan=Math.max(...classes.map(pc=>pitchClass(pc-root)));
 const centralRoot=nearest(root,split+5,Math.max(lo,split-2),hi-rootSpan)??nearest(root,split+5,floor,hi-rootSpan);
 // Nearest playable register on either side of the central root-position chord.
 for(let inversion=0;inversion<classes.length;inversion++){
  const rotated=[...classes.slice(inversion),...classes.slice(0,inversion)];
  const intervals=rotated.map(pc=>pitchClass(pc-rotated[0]));
  const target=inversion===0&&centralRoot!==undefined?centralRoot:nearest(rotated[0],centralRoot??split+5,floor,hi-Math.max(...intervals));
  if(target===undefined)continue;
  upper.push({id:'upper-'+inversion,label:['Chord','1st inversion','2nd inversion','3rd inversion'][inversion],hand:1,pitches:intervals.map(i=>target+i)});
 }
 const center=(upper.find(z=>z.id==='upper-0')??upper[0])?.pitches[0];
 if(center!==undefined)for(const zone of upper)zone.register=zone.pitches[0]>center?'higher':zone.pitches[0]<center?'lower':'default';
 upper.sort((a,b)=>b.pitches[0]-a.pitches[0]);
 const b=nearest(bass,split-13,lo,Math.min(hi,split-1));
 if(b!==undefined){
  lower.push({id:'bass',label:'Bass',hand:2,pitches:[b]});
  if(b-12>=lo)lower.push({id:'low',label:'Low bass',hand:2,pitches:[b-12]});
  if(b-12>=lo)lower.push({id:'octave',label:'Bass octave',hand:2,pitches:[b-12,b]});
 }
 return {id:h.pitchClasses.join(',')+'/'+(h.bass??''),symbol:h.symbol,upper,lower};
}
