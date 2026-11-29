import type {BellowsDirection} from './bandoneonLayout';
import type {TutorTarget} from './onscreenTutor';
import type {TutorHarmonicTouch} from './tutorPlayableSurface';
import {guitarNaturalHarmonicPosition} from './guitarFretboard';
import type {RecordSurfaceAttack} from './recordInstrumentEvents';

export type InstrumentPracticeCue=TutorTarget&{fret?:number;harmonicTouch?:TutorHarmonicTouch};
export function instrumentPracticeAttack(event:RecordSurfaceAttack,cue?:InstrumentPracticeCue):RecordSurfaceAttack{
 const harmonic=cue?.harmonicTouch;
 return harmonic&&event.stringMidi===harmonic.stringMidi&&event.guitarFret===harmonic.fret&&
  guitarNaturalHarmonicPosition(harmonic.pitch,harmonic.stringMidi,harmonic.fret)
   ?{...event,pitch:harmonic.pitch,guitarTechnique:'natural-harmonic'}:event;
}
export function interactiveTutorLocation(event:RecordSurfaceAttack){
 return {stringMidi:event.stringMidi,harmonic:event.guitarTechnique==='natural-harmonic'?true as const:undefined,
  hand:event.staffOverride===1?'right' as const:event.staffOverride===2?'left' as const:undefined,
  buttonId:event.bandoneonButtonId,direction:event.bellowsDirection as BellowsDirection|undefined};
}
