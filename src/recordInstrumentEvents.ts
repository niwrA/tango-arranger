import {validBowTremoloRateCurve,validBowVibratoRateCurve} from './violinCapture';
import {validGuitarSetup} from './guitarFretboard';
import type {TangoGesture} from './tangoGestures';
import type {Note} from './music';
import {validBellowsPressure,validBellowsPressureCurve} from './bellowsPressureCurve';

export type RecordedPerformanceFields=Pick<Note,'technique'|'bowDirection'|'accent'|'bowedTremolo'|'bowExpression'|'bowExpressionCurve'|'bowVibratoStart'|'bowVibratoRateCurve'|'guitarAttack'|'guitarTechnique'|'guitarCaptureSetup'|'guitarStroke'|'guitarRightFinger'|'guitarFret'|'bandoneonButtonId'|'bellowsDirection'|'bellowsPressure'|'bellowsPressureCurve'|'bellowsAttack'|'bellowsShake'>;

export function recordedPerformanceFields(n:RecordedPerformanceFields):RecordedPerformanceFields {
 const {rateCurve,...tremolo}=n.bowedTremolo??{strokes:3 as const};
 return {
  ...(validBowVibratoRateCurve(n.bowVibratoRateCurve)?{bowVibratoRateCurve:n.bowVibratoRateCurve.map(p=>({...p}))}:{}),
  ...(n.bowVibratoStart!==undefined&&Number.isFinite(n.bowVibratoStart)&&n.bowVibratoStart>=0&&n.bowVibratoStart<1?{bowVibratoStart:n.bowVibratoStart}:{}),
  ...(validBellowsPressure(n.bowExpression)?{bowExpression:n.bowExpression}:{}),
  ...(validBellowsPressureCurve(n.bowExpressionCurve)?{bowExpressionCurve:n.bowExpressionCurve.map(p=>({...p}))}:{}),
  ...(n.technique!==undefined?{technique:n.technique}:{}),
  ...(n.bowDirection!==undefined?{bowDirection:n.bowDirection}:{}),
  ...(n.accent!==undefined?{accent:n.accent}:{}),
  ...(n.bowedTremolo?{bowedTremolo:{...tremolo,...(validBowTremoloRateCurve(rateCurve)?{rateCurve:rateCurve.map(p=>({...p}))}:{})}}:{}),
  ...(n.guitarAttack!==undefined?{guitarAttack:n.guitarAttack}:{}),
  ...(n.guitarTechnique!==undefined?{guitarTechnique:n.guitarTechnique}:{}),
  ...(n.guitarStroke!==undefined?{guitarStroke:n.guitarStroke}:{}),
  ...(n.guitarRightFinger!==undefined?{guitarRightFinger:n.guitarRightFinger}:{}),
  ...(n.guitarCaptureSetup&&validGuitarSetup(n.guitarCaptureSetup)?{guitarCaptureSetup:{...n.guitarCaptureSetup,
    ...(n.guitarCaptureSetup.tuning?{tuning:[...n.guitarCaptureSetup.tuning]}:{})}}:{}),
  ...(n.guitarFret!==undefined?{guitarFret:n.guitarFret}:{}),
  ...(n.bandoneonButtonId!==undefined?{bandoneonButtonId:n.bandoneonButtonId}:{}),
  ...(n.bellowsDirection!==undefined?{bellowsDirection:n.bellowsDirection}:{}),
  ...(n.bellowsAttack!==undefined?{bellowsAttack:n.bellowsAttack}:{}),
  ...(n.bellowsShake!==undefined?{bellowsShake:n.bellowsShake}:{}),
  ...(n.bellowsPressure!==undefined?{bellowsPressure:n.bellowsPressure}:{}),
  ...(validBellowsPressureCurve(n.bellowsPressureCurve)?{bellowsPressureCurve:n.bellowsPressureCurve.map(point=>({...point}))}:{}),
 };
}

export type RecordSurfaceAttack={
 id:string; at:number; pitch:number; velocity:number; physicalKey:string; pianoSurface?:true;melodicSurface?:true;pianoMonitorDelay?:number;bowGestureControlled?:true;liveMotion?:true; stringMidi?:number; staffOverride?:1|2;
} & RecordedPerformanceFields;
export type RecordSurfaceRelease={id:string;at:number;cancelled?:boolean;damped?:boolean;guitarGesture?:TangoGesture;stringGesture?:import('./violinCapture').ViolinCaptureDecision};
