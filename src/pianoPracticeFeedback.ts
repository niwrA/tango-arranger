import {chordAt,chordTones} from './music';

export type PianoPracticeKeyState='context'|'target'|'missing'|'correct'|'replay'|'extra';
export type PianoPracticeFeedback={
 mode:'guide'|'microphone'|'midi';
 target:number|null;context:readonly number[];heard:number|null;
 keys:ReadonlyMap<number,PianoPracticeKeyState>;
};

/** The passive diagram uses the original score's pitch coordinates. Convert
 * live concert inputs once here; never feed converted values into scoring. */
export function pianoPracticeFeedback(options:{
 target:number|null;context:readonly number[];transpose:number;heard?:number|null;
 midi?:{expected:readonly number[];held:readonly number[];missing:readonly number[];extra:readonly number[];fresh:ReadonlySet<number>};
}):PianoPracticeFeedback {
 const {target,context,transpose,midi}=options;
 const heard=options.heard==null?null:options.heard-transpose;
 const keys=new Map<number,PianoPracticeKeyState>(context.map(pitch=>[pitch,'context']));
 if(midi){
  const missing=new Set(midi.missing),held=new Set(midi.held);
  for(const pitch of midi.expected)keys.set(pitch-transpose,
   missing.has(pitch)||!held.has(pitch)?'missing':midi.fresh.has(pitch)?'correct':'replay');
  for(const pitch of midi.extra)keys.set(pitch-transpose,'extra');
 }else if(target!==null)keys.set(target,'target');
 return {mode:midi?'midi':options.heard!==undefined?'microphone':'guide',target,context,heard,keys};
}

/** Harmony is a pitch class reference, not a list of attack targets. */
export function pianoPracticeHarmony(bars:readonly {chord:string}[],beats:number,absoluteBeat:number|null){
 if(absoluteBeat===null||!Number.isFinite(absoluteBeat)||absoluteBeat<0||!Number.isInteger(beats)||beats<1)return undefined;
 const idx=Math.floor((absoluteBeat+1e-8)/beats),bar=bars[idx];
 if(!bar?.chord)return undefined;
 try{
  const symbol=chordAt(bar.chord,beats,absoluteBeat-idx*beats);
  return symbol?{symbol,tones:chordTones(symbol)}:undefined;
 }catch{return undefined;}
}
