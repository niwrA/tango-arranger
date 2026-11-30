import type {GuitarSetup} from './guitarFretboard';
import type {GuitarInputGrip} from './guitarInputGesture';
import {solveGuitarVoicing} from './guitarVoicing';
import {guitarHarmonies,soundingChord} from './music';

export type GuitarInputHarmony={symbol:string;pitchClasses:readonly number[];bass?:number};
const pc=(pitch:number)=>(pitch%12+12)%12;

/** Offer help only for chords parsed by the same engine as the lead sheet.
 * A harmony suggestion is informational until the player chooses a shape. */
export function guitarInputHarmony(chord:string,beats:number,beat:number,key:string,transpose:number):GuitarInputHarmony|undefined{
 if(!chord.trim()||!Number.isFinite(beat)||beat<0||beat>=beats)return;
 try{
  const change=[...guitarHarmonies(chord,beats)].reverse().find(c=>c.beat<=beat+1e-8);
  if(!change)return;
  return {symbol:soundingChord(change.symbol,key,transpose),pitchClasses:change.pitchClasses.map(pitch=>pc(pitch+transpose)),
   ...(change.bass===undefined?{}:{bass:pc(change.bass+transpose)})};
 }catch{return undefined;}
}

export function guitarHarmonyGrip(harmony:GuitarInputHarmony,setup?:GuitarSetup):GuitarInputGrip|undefined{
 const classes=harmony.pitchClasses;
 const [shape]=solveGuitarVoicing({pitchClasses:classes,rootPitchClass:classes[0],bassPitchClass:harmony.bass,
  requiredPitchClasses:classes.length<=4?classes:[classes[0],classes[1],classes[3]],
  minNotes:3,maxNotes:6,setup,difficulty:'intermediate',preferredPosition:2,limit:1}).shapes;
 if(!shape)return;
 const result:[number|null,number|null,number|null,number|null,number|null,number|null]=[null,null,null,null,null,null];
 for(const position of shape.positions)result[6-position.stringNumber]=position.fret;
 return result;
}
