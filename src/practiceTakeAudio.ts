import {expectedFrequency} from './learnPitch';
import type {ProcessedPitchNote} from './pitchPostprocess';

function scheduleTone(ctx:AudioContext,frequency:number,time:number,length:number,level:number,type:OscillatorType){
 const tone=ctx.createOscillator(), envelope=ctx.createGain();
 const attack=Math.min(.012,length/3);
 tone.type=type;
 tone.frequency.value=frequency;
 tone.connect(envelope);envelope.connect(ctx.destination);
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

/** A tutor take keeps detected notes, not microphone audio. Replay raw timing and tuning. */
export function scheduleDetectedTake(ctx:AudioContext,notes:readonly ProcessedPitchNote[],start:number,
 secondsPerBeat:number,transpose:number,referenceHz:number){
 let end=start;
 const leadBeats=notes.reduce((earliest,note)=>Math.min(earliest,note.startBeat),0);
 for(const note of notes){
  const at=start+(note.startBeat-leadBeats)*secondsPerBeat;
  const length=Math.max(.035,note.durationBeats*secondsPerBeat);
  const hz=expectedFrequency(note.pitch+transpose,referenceHz)*Math.pow(2,note.intonationCents/1200);
  scheduleTone(ctx,hz,at,length,.115,'triangle');
  end=Math.max(end,at+length);
 }
 return end;
}
