import type {GuitarDifficulty,GuitarSetup} from './guitarFretboard';
import type {GuitarInputGrip} from './guitarInputGesture';
import {solveGuitarVoicing} from './guitarVoicing';
import {resolveSmartHarmony} from './smartHarmony';

export type GuitarInputHarmony={symbol:string;pitchClasses:readonly number[];bass?:number};
export function guitarInputHarmony(chord:string,beats:number,beat:number,key:string,transpose:number):GuitarInputHarmony|undefined{
 const harmony=resolveSmartHarmony(chord,beats,beat,key,transpose);
 if(!harmony)return;
 const {through,...input}=harmony;
 return input;
}

export function guitarHarmonyGrip(harmony:GuitarInputHarmony,setup?:GuitarSetup,difficulty:GuitarDifficulty='intermediate'):GuitarInputGrip|undefined{
 const classes=harmony.pitchClasses;
 const [shape]=solveGuitarVoicing({pitchClasses:classes,rootPitchClass:classes[0],bassPitchClass:harmony.bass,
  requiredPitchClasses:classes.length<=4?classes:[classes[0],classes[1],classes[3]],
  minNotes:3,maxNotes:6,setup,difficulty,preferredPosition:2,limit:1}).shapes;
 if(!shape)return;
 const result:[number|null,number|null,number|null,number|null,number|null,number|null]=[null,null,null,null,null,null];
 for(const position of shape.positions)result[6-position.stringNumber]=position.fret;
 return result;
}
