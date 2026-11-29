import type {Note} from './music';
import {validBellowsPressureCurve} from './bellowsPressureCurve';

export type RecordedPerformanceFields=Pick<Note,'guitarAttack'|'guitarTechnique'|'guitarStroke'|'guitarRightFinger'|'guitarFret'|'bandoneonButtonId'|'bellowsDirection'|'bellowsPressure'|'bellowsPressureCurve'|'bellowsAttack'|'bellowsShake'>;

export function recordedPerformanceFields(n:RecordedPerformanceFields):RecordedPerformanceFields {
 return {
  ...(n.guitarAttack!==undefined?{guitarAttack:n.guitarAttack}:{}),
  ...(n.guitarTechnique!==undefined?{guitarTechnique:n.guitarTechnique}:{}),
  ...(n.guitarStroke!==undefined?{guitarStroke:n.guitarStroke}:{}),
  ...(n.guitarRightFinger!==undefined?{guitarRightFinger:n.guitarRightFinger}:{}),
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
 id:string; at:number; pitch:number; velocity:number; physicalKey:string; stringMidi?:number; staffOverride?:1|2;
} & RecordedPerformanceFields;
export type RecordSurfaceRelease={id:string;at:number;cancelled?:boolean;damped?:boolean};
