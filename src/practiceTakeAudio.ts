import {expectedFrequency} from './learnPitch';
import type {ProcessedPitchNote} from './pitchPostprocess';

function scheduleTone(ctx:AudioContext,frequency:number,time:number,length:number,level:number,type:OscillatorType,destination:AudioNode=ctx.destination){
 const tone=ctx.createOscillator(), envelope=ctx.createGain();
 const attack=Math.min(.012,length/3);
 tone.type=type;
 tone.frequency.value=frequency;
 tone.connect(envelope);envelope.connect(destination);
 envelope.gain.setValueAtTime(0,time);
 envelope.gain.linearRampToValueAtTime(level,time+attack);
 envelope.gain.setValueAtTime(level,time+length*.65);
 envelope.gain.linearRampToValueAtTime(0,time+length);
 tone.start(time);tone.stop(time+length);
 tone.onended=()=>{tone.disconnect();envelope.disconnect();};
}

export function schedulePracticeTakeClick(ctx:AudioContext,at:number,downbeat:boolean){
 scheduleTone(ctx,downbeat?1050:740,at,downbeat?.075:.055,downbeat?.17:.11,'triangle');
}

export type TakePlaybackMode='take'|'score'|'compare';
export type TakeScoreNote={pitch:number;startBeat:number;durationBeats:number;soundingDurationBeats?:number};
export type TakePlaybackNote={lane:'score'|'take';pitch:number;cents:number;beat:number;duration:number};

/** Both lanes use the same recorded clock. Trim only at audition boundaries, never quantize. */
export function practiceTakePlaybackNotes(expected:readonly TakeScoreNote[],detected:readonly ProcessedPitchNote[],
 mode:TakePlaybackMode,from:number,to:number):TakePlaybackNote[]{
 const notes:TakePlaybackNote[]=[];
 function add(lane:TakePlaybackNote['lane'],pitch:number,cents:number,start:number,duration:number){
  const beat=Math.max(from,start),end=Math.min(to,start+duration);
  if(end>beat)notes.push({lane,pitch,cents,beat,duration:end-beat});
 }
 if(mode!=='take')for(const note of expected)add('score',note.pitch,0,note.startBeat,note.soundingDurationBeats??note.durationBeats);
 if(mode!=='score')for(const note of detected)add('take',note.pitch,note.intonationCents,note.startBeat,note.durationBeats);
 return notes;
}

/** Mono oscillators are dispatched to hard-panned buses only in comparison mode. */
export function createPracticeTakePlayback(ctx:AudioContext,mode:TakePlaybackMode){
 const destinations={score:ctx.destination as AudioNode,take:ctx.destination as AudioNode};
 if(mode==='compare')for(const lane of ['score','take'] as const){
  const pan=ctx.createStereoPanner();
  pan.pan.value=lane==='score'?-1:1;
  pan.connect(ctx.destination);
  destinations[lane]=pan;
 }
 return (notes:readonly TakePlaybackNote[],at:number,from:number,secondsPerBeat:number,transpose:number,referenceHz:number)=>{
  for(const note of notes){
   const frequency=expectedFrequency(note.pitch+transpose,referenceHz)*Math.pow(2,note.cents/1200);
   scheduleTone(ctx,frequency,at+(note.beat-from)*secondsPerBeat,note.duration*secondsPerBeat,.115,'triangle',destinations[note.lane]);
  }
 };
}
