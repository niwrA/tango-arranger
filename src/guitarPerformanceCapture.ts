import {guitarPitchAtFret,GUITAR_STANDARD_TUNING,type GuitarSetup} from './guitarFretboard';
import type {GuitarInputGrip} from './guitarInputGesture';
import type {TangoGesture} from './tangoGestures';

export type GuitarCaptureMotion='notes'|'slide'|'bend';
export type GuitarMotionSample={at:number;pitch:number};
export const GUITAR_CAPTURE_TUNINGS={standard:GUITAR_STANDARD_TUNING,dropD:[38,45,50,55,59,64],dadgad:[38,45,50,55,57,62]} as const;
/** The newest finger on a string wins. Releasing it restores the earlier
 * still-held finger, or that string's selected open/muted/chord state. */
export function guitarLiveGrip(base:GuitarInputGrip,fingers:ReadonlyArray<{row:number;fret:number}>):GuitarInputGrip{
 const result=[...base] as [number|null,number|null,number|null,number|null,number|null,number|null];
 for(const {row,fret} of fingers)if(Number.isInteger(row)&&row>=0&&row<6&&Number.isInteger(fret)&&fret>=0)result[row]=fret;
 return result;
}
export function guitarCaptureSoundingPitch(row:number,fret:number,setup?:GuitarSetup){
 return guitarPitchAtFret(GUITAR_STANDARD_TUNING[row],fret,setup);
}
/** Store a few meaningful waypoints rather than every pointer sample.
 * The gesture always starts at the recorded fretted attack. */
export function guitarCaptureContour(samples:readonly GuitarMotionSample[],finishedAt:number):TangoGesture|undefined{
 const first=samples[0],last=samples.at(-1);
 if(!first||!last||!Number.isFinite(finishedAt)||finishedAt-first.at<12)return;
 const peak=samples.reduce((best,p)=>Math.abs(p.pitch-first.pitch)>Math.abs(best.pitch-first.pitch)?p:best,first);
 if(peak.pitch===first.pitch)return;
 const span=finishedAt-first.at;
 const points=[{at:0,pitch:first.pitch}];
 if(peak!==last&&peak.at>first.at&&peak.at<finishedAt)points.push({at:(peak.at-first.at)/span,pitch:peak.pitch});
 if(last.at>peak.at&&last.at<finishedAt)points.push({at:(last.at-first.at)/span,pitch:last.pitch});
 points.push({at:1,pitch:last.pitch});
 const up=peak.pitch>first.pitch,returns=(last.pitch-first.pitch)*(peak.pitch-first.pitch)<Math.abs(peak.pitch-first.pitch)**2;
 return {kind:'portamento',contour:returns?(up?'rise_fall':'fall_rise'):up?'up':'down',points};
}
