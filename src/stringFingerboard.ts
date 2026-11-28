import {GUITAR_CLASSICAL_MAX_FRET,GUITAR_STANDARD_TUNING,isGuitarInstrument} from './guitarFretboard';

/** Shared schematic string rows, top-to-bottom as displayed. */
export interface FingerboardString {name:string;midi:number}
export const MAX_VISUAL_FRET=24;
export function fingerboardStrings(inst:string):readonly FingerboardString[]{
 if(inst.startsWith('Violin'))return [{name:'E5',midi:76},{name:'A4',midi:69},{name:'D4',midi:62},{name:'G3',midi:55}];
 if(inst.startsWith('Contrabass'))return [{name:'G2',midi:43},{name:'D2',midi:38},{name:'A1',midi:33},{name:'E1',midi:28}];
 if(isGuitarInstrument(inst))return [...GUITAR_STANDARD_TUNING].reverse().map((midi,index)=>({midi,name:['E4','B3','G3','D3','A2','E2'][index]}));
 return [];
}
/** A chromatic window; step widths are not physical neck distances. */
export function visibleFingerboardFrets(first:number,count:number):number[]{
 if(!Number.isInteger(first)||!Number.isInteger(count)||count<1||count>MAX_VISUAL_FRET+1)
  throw Error('Invalid fingerboard window');
 const start=Math.max(0,Math.min(first,MAX_VISUAL_FRET+1-count));
 return Array.from({length:count},(_,i)=>start+i);
}
export function fingerboardMaxFret(inst:string):number{return isGuitarInstrument(inst)?GUITAR_CLASSICAL_MAX_FRET:MAX_VISUAL_FRET;}
export function fingerboardMidi(openMidi:number,fret:number,range:[number,number],maxFret=MAX_VISUAL_FRET):number|null{
 const pitch=openMidi+fret;
 return Number.isInteger(openMidi)&&Number.isInteger(fret)&&fret>=0&&fret<=maxFret
  &&pitch>=range[0]&&pitch<=range[1]&&pitch>=0&&pitch<=127?pitch:null;
}
