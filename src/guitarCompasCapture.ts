import {guitarFigureMeasure,noteSoundingDuration,type Instrument,type Project} from './music';
import {guitarAudioExpression,guitarPlaybackNotes,type GuitarAudioEvent} from './guitarPlayback';
import type {GuitarPattern} from './guitarArrangement';
import type {InstrumentCaptureEvent} from './instrumentCaptureTiming';
import {recordedPerformanceFields} from './recordInstrumentEvents';

export const RECORD_GUITAR_COMPAS=[
 ['marcato-four','Marcato'],['marcato-two','Marcato'],['sincopa','Síncopa'],['milonga','Milonga'],['vals','Vals'],['bordoneo','Bordoneo'],['three-three-two','3-3-2'],
] as const satisfies readonly (readonly [GuitarPattern,string])[];
export type RecordGuitarCompas=typeof RECORD_GUITAR_COMPAS[number][0];
export function recordGuitarCompasOptions(beats:number){
 return RECORD_GUITAR_COMPAS.filter(([name])=>name==='vals'?beats===3:name==='three-three-two'||name==='marcato-four'?beats===4:name==='marcato-two'?beats===2:beats===2||beats===4);
}

type Attack={localBeat:number;audio:GuitarAudioEvent&{pitch:number;durationSeconds:number;velocity:number};raw:InstrumentCaptureEvent};
export function planRecordedGuitarCompas(project:Project,inst:Instrument,bar:number,pattern:RecordGuitarCompas,secondsPerBeat:number):Attack[]{
 if(!Number.isFinite(secondsPerBeat)||secondsPerBeat<=0||!recordGuitarCompasOptions(project.beats).some(([id])=>id===pattern))return [];
 const transpose=project.transposeSemitones??0,from=bar*project.beats,end=from+project.beats;
 const attacks=guitarPlaybackNotes(guitarFigureMeasure(project,inst,bar,pattern),end,project.beats,from,transpose);
 return attacks.flatMap(note=>{
  const durationBeats=Math.min(noteSoundingDuration(note),end-note.start);
  const physical=guitarAudioExpression(note,durationBeats,transpose);
  if(physical.guitarStringMidi===undefined||physical.guitarFret===undefined||durationBeats<=0)return [];
  const localBeat=note.start-from,velocity=Math.max(1,Math.min(127,note.velocity??85));
  return [{localBeat,audio:{...physical,pitch:note.pitch+transpose,velocity,durationSeconds:durationBeats*secondsPerBeat},
   raw:{...recordedPerformanceFields(note),pitch:note.pitch,velocity,startBeat:localBeat,durationBeats,stringMidi:physical.guitarStringMidi,guitarFret:physical.guitarFret}}];
 });
}

/** Capture is keyed to scheduled audio, not to a frame deadline. The timer
 * keeps the draft responsive; stop() also flushes despite timer throttling. */
export function createGuitarCompasCaptureQueue(now:()=>number,commit:(raw:InstrumentCaptureEvent)=>void){
 const pending:{at:number;raw:InstrumentCaptureEvent}[]=[];
 let timer:ReturnType<typeof setTimeout>|undefined,stopped=false;
 function drain(){
  const time=now();
  while(pending.length&&pending[0].at<=time)commit(pending.shift()!.raw);
 }
 function arm(){
  clearTimeout(timer);timer=undefined;
  if(stopped||!pending.length)return;
  const delay=Math.max(8,Math.min(100,(pending[0].at-now())*1000));
  timer=setTimeout(()=>{timer=undefined;drain();arm();},delay);
 }
 return {
  enqueue(at:number,raw:InstrumentCaptureEvent){
   if(stopped||!Number.isFinite(at))return;
   pending.push({at,raw});
   if(pending.length>1&&pending[pending.length-2].at>at)pending.sort((a,b)=>a.at-b.at);
   if(timer===undefined)arm();
  },
  stop(commitDue=true){
   if(stopped)return;
   stopped=true;clearTimeout(timer);timer=undefined;
   try{if(commitDue)drain();}finally{pending.length=0;}
  },
 };
}
