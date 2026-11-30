import {appendBellowsPressureSample,captureBellowsPressureCurve,joinBellowsPressureCurves,sliceBellowsPressureCurve,type BellowsPressurePoint} from './bellowsPressureCurve';
/** Classify a held violin finger trace without accessing DOM or audio.
 * Semitone cell positions are schematic. This records an expressive intent,
 * not measured vibrato frequency/depth or a physical fingertip position. */
export type ViolinCaptureSample={pitch:number;x:number;t:number};
export type ViolinCaptureMode='auto'|'notes'|'slide'|'vibrato'|'sirena'|'latigo';
export type ViolinCaptureDecision={kind:'note'|'slide'|'vibrato'|'sirena'|'latigo';startPitch:number;endPitch:number;peakPitch?:number};
function movementReversals(values:number[],deadband:number):number {
 let last=0,reversals=0;
 for(let i=1;i<values.length;i++){
  const delta=values[i]-values[i-1];
  if(Math.abs(delta)<deadband)continue;
  const dir=Math.sign(delta);
  if(last&&dir!==last)reversals++;
  last=dir;
 }
 return reversals;
}
export function classifyViolinCapture(samples:readonly ViolinCaptureSample[],mode:ViolinCaptureMode='auto'):ViolinCaptureDecision{
 if(!samples.length)throw Error('Violin capture requires at least one pitch');
 const start=samples[0].pitch,end=samples[samples.length-1].pitch;
 if(!samples.every(s=>Number.isInteger(s.pitch)&&s.pitch>=0&&s.pitch<=127&&Number.isFinite(s.x)&&Number.isFinite(s.t)))
  throw Error('Invalid violin finger trace');
 const fallback:ViolinCaptureDecision={kind:'note',startPitch:start,endPitch:start};
 if(mode==='notes')return fallback;
 const pitches=samples.map(s=>s.pitch),xs=samples.map(s=>s.x);
 const span=Math.max(...pitches)-Math.min(...pitches);
 const elapsed=Math.max(0,samples[samples.length-1].t-samples[0].t);
 const peak=Math.abs(Math.max(...pitches)-start)>=Math.abs(Math.min(...pitches)-start)
  ?Math.max(...pitches):Math.min(...pitches);
 if(mode==='latigo'&&end!==start)return {kind:'latigo',startPitch:start,endPitch:end};
 const pitchTurns=movementReversals(pitches,0.5);
 // A large return sweep is a *candidate* sirena; annotate as one gesture
 // rather than storing duplicate note attacks for intermediate pitches.
 if((mode==='sirena'&&span>=2)||(mode==='auto'&&elapsed>=140&&samples.length>=5&&span>=3&&Math.abs(end-start)<=1&&pitchTurns>=1))
  return {kind:'sirena',startPitch:start,endPitch:end,peakPitch:peak};
 // A deliberate move to a different semitone is a portamento into the final
 // written pitch. Never infer a slide from a shaky hold on the same cell.
 if(end!==start&&(mode==='auto'||mode==='slide'))
  return {kind:'slide',startPitch:start,endPitch:end};
 const xSpan=Math.max(...xs)-Math.min(...xs);
 if(mode==='vibrato'||(mode==='auto'&&elapsed>=200&&samples.length>=6&&xSpan>=10&&span<=2&&
    Math.abs(end-start)<=1&&movementReversals(xs,3)>=3))
  return {kind:'vibrato',startPitch:start,endPitch:start};
 return fallback;
}

/** Normalized onset of a delayed vibrato in a clipped piece of the note. */
export function clipBowVibrato(onset:number|undefined,from:number,to:number):number|undefined{
 if(onset===undefined||!Number.isFinite(onset)||onset<0||onset>=1||onset>=to||to<=from)return;
 return Math.max(0,(onset-from)/(to-from));
}

// Expressive rate shares the bounded interpolation used for bow-pressure
// curves, but remains a separate, Hz-valued score field.
export const BOW_VIBRATO_MIN=3,BOW_VIBRATO_MAX=9,BOW_VIBRATO_DEFAULT=5.8;
export type BowVibratoRatePoint={at:number;hz:number};
export type BowVibratoRateCurve=readonly BowVibratoRatePoint[];
export function bowVibratoRate(hz:number){
 return Number.isFinite(hz)?Math.round(Math.max(BOW_VIBRATO_MIN,Math.min(BOW_VIBRATO_MAX,hz))*10)/10:BOW_VIBRATO_DEFAULT;
}
export function validBowVibratoRateCurve(value:unknown):value is BowVibratoRateCurve{
 return Array.isArray(value)&&value.length>=2&&value.length<=48&&value[0]?.at===0&&value.at(-1)?.at===1&&
  value.every((p,i)=>p&&Number.isFinite(p.at)&&p.at>=0&&p.at<=1&&Number.isFinite(p.hz)&&p.hz>=BOW_VIBRATO_MIN&&p.hz<=BOW_VIBRATO_MAX&&(!i||p.at>value[i-1].at));
}
const encodeRate=(hz:number)=>.25+(bowVibratoRate(hz)-3)*1.25/6;
const ratePoints=(curve:BowVibratoRateCurve)=>curve.map(({at,hz})=>({at,pressure:encodeRate(hz)}));
const decodeRates=(points:readonly BellowsPressurePoint[])=>points.map(({at,pressure})=>({at,hz:bowVibratoRate(3+(pressure-.25)*6/1.25)}));
export function captureBowVibratoRate(points:BellowsPressurePoint[]|undefined,start:number,end:number):BowVibratoRateCurve|undefined{
 if(!points?.length||end<=start)return;
 const curve=captureBellowsPressureCurve(points,start,end);
 return decodeRates(curve??[{at:0,pressure:points[0].pressure},{at:1,pressure:points[0].pressure}]);
}
export function appendBowVibratoRate(points:BellowsPressurePoint[],at:number,hz:number){
 appendBellowsPressureSample(points,at,encodeRate(hz));
}
export function sliceBowVibratoRate(curve:unknown,from:number,to:number):BowVibratoRateCurve|undefined{
 if(!validBowVibratoRateCurve(curve))return;
 const sliced=sliceBellowsPressureCurve(ratePoints(curve),from,to);
 return sliced?decodeRates(sliced):undefined;
}
export function joinBowVibratoRate(a:unknown,b:unknown,split:number):BowVibratoRateCurve|undefined{
 const l=validBowVibratoRateCurve(a)?ratePoints(a):undefined,r=validBowVibratoRateCurve(b)?ratePoints(b):undefined;
 const joined=joinBellowsPressureCurves(l,r,split,l?.at(-1)?.pressure??r?.[0].pressure??encodeRate(BOW_VIBRATO_DEFAULT),
  r?.[0].pressure??l?.at(-1)?.pressure??encodeRate(BOW_VIBRATO_DEFAULT));
 return joined?decodeRates(joined):undefined;
}
export function bowVibratoRateText(curve:unknown){
 return validBowVibratoRateCurve(curve)?curve.map(p=>p.at+','+p.hz).join(';'):'';
}
export function bowVibratoRateFromText(text:string){
 if(text.length>1300||!/^(?:\d+(?:\.\d+)?,\d+(?:\.\d+)?;)*\d+(?:\.\d+)?,\d+(?:\.\d+)?$/.test(text))return;
 const points=text.split(';').map(pair=>{const [at,hz]=pair.split(',').map(Number);return {at,hz};});
 return validBowVibratoRateCurve(points)?points:undefined;
}
