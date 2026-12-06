import {expectedFrequency} from './learnPitch';
import type {ProcessedPitchNote} from './pitchPostprocess';

function scheduleTone(ctx:AudioContext,frequency:number,time:number,length:number,level:number,type:OscillatorType,destination:AudioNode=ctx.destination,input=0){
 const tone=ctx.createOscillator(), envelope=ctx.createGain();
 const attack=Math.min(.012,length/3);
 tone.type=type;
 tone.frequency.value=frequency;
 tone.connect(envelope);envelope.connect(destination,0,input);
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

/** Compare explicitly pairs score/left and take/right into one stereo signal. */
export function createPracticeTakePlayback(ctx:AudioContext,mode:TakePlaybackMode){
 const stereo=mode==='compare'?ctx.createChannelMerger(2):null;
 if(stereo)stereo.connect(ctx.destination);
 return (notes:readonly TakePlaybackNote[],at:number,from:number,secondsPerBeat:number,transpose:number,referenceHz:number)=>{
  for(const note of notes){
   const frequency=expectedFrequency(note.pitch+transpose,referenceHz)*Math.pow(2,note.cents/1200);
   scheduleTone(ctx,frequency,at+(note.beat-from)*secondsPerBeat,note.duration*secondsPerBeat,.115,'triangle',stereo??ctx.destination,stereo&&note.lane==='take'?1:0);
  }
 };
}
