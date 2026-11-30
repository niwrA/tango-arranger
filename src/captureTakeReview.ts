import {quantizeInstrumentCapture,type InstrumentCaptureEvent,type InstrumentCaptureTimingOptions,type TimedInstrumentCapture} from './instrumentCaptureTiming';
import {addCapturedTap,type CapturedTap} from './tapCapture';
import type {Instrument,Note} from './music';
import {recordedPerformanceFields,type RecordedPerformanceFields} from './recordInstrumentEvents';

export type CaptureTakeTiming='draft'|'raw'|'snapped';
export type CaptureReviewNote=RecordedPerformanceFields&Pick<TimedInstrumentCapture,'bar'|'beat'|'pitch'|'duration'|'xmlTieContinuation'|'velocity'|'stringMidi'|'approachSlideFrom'|'vibrato'|'gesture'>&{
 held:boolean;staffOverride?:1|2;
};

/** Preview from the recorded events, not from a previously rounded draft.
 * An overdub's existing draft forms a fixed base; no raw data is synthesized. */
export function captureTimingPreview<T extends CapturedTap>(
 events:readonly InstrumentCaptureEvent[],base:readonly T[],timing:InstrumentCaptureTimingOptions,raw:boolean
):Array<T|TimedInstrumentCapture>{
 const notes=quantizeInstrumentCapture(events,raw?{...timing,onsetGrid:()=>0,durationGrid:()=>0,onsetTarget:undefined}:timing);
 return notes.reduce<Array<T|TimedInstrumentCapture>>((result,note)=>addCapturedTap(result,note,'melody') as Array<T|TimedInstrumentCapture>,base.map(note=>({...note})));
}

export function captureReviewNotes(
 taps:readonly (CapturedTap & Partial<Omit<TimedInstrumentCapture,'provisional'>> & {provisional?:boolean;staffOverride?:1|2})[]
):CaptureReviewNote[]{
 return taps.flatMap(tap=>tap.pitch===undefined||tap.duration===undefined?[]:[{
  bar:tap.bar,beat:tap.beat,pitch:tap.pitch,duration:tap.duration,held:!tap.provisional,...recordedPerformanceFields(tap),
  ...(tap.xmlTieContinuation?{xmlTieContinuation:true as const}:{}),
  velocity:tap.velocity,stringMidi:tap.stringMidi,approachSlideFrom:tap.approachSlideFrom,
  vibrato:tap.vibrato,gesture:tap.gesture,staffOverride:tap.staffOverride,
 }]).sort((a,b)=>a.bar-b.bar||a.beat-b.beat||a.pitch-b.pitch);
}

export function captureReviewScore(notes:readonly CaptureReviewNote[],beats:number,instrument?:Instrument):Note[]{
 return notes.map(({bar,beat,held,...note})=>({...note,start:bar*beats+beat,gate:1,source:'manual',
  ...(held&&note.technique!=='pizzicato'&&note.stringMidi!==undefined&&!instrument?.startsWith('Guitar')?{articulation:'legato',technique:note.technique??'arco'}:{})}));
}
