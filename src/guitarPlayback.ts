import {noteSoundingDuration,type Note} from './music';
import {guitarNaturalHarmonicPosition,guitarPitchCandidates,guitarPosition,validGuitarSetup,type GuitarSetup} from './guitarFretboard';
export {isGuitarInstrument as isGuitarPart} from './guitarFretboard';

// Kept structural so an audio-only copy never has to rewrite the persisted note.
type GuitarNote=Note&{
 guitarTechnique?:'pluck'|'damp'|'let-ring'|'tremolo'|'hammer-on'|'pull-off'|'natural-harmonic';
 guitarStroke?:'down'|'up';guitarRightFinger?:'p'|'i'|'m'|'a';
 guitarConnected?:boolean;
 guitarCut?:boolean;
 guitarAttack?:'pick'|'finger';
};
export type GuitarAudioEvent={
 liveMotion?:true;
 guitarAttack?:'pick'|'finger';
 guitarStringMidi?:number;
 guitarCaptureSetup?:GuitarSetup;
 guitarFret?:number;
 guitarTechnique?:GuitarNote['guitarTechnique'];
 guitarStroke?:GuitarNote['guitarStroke'];
 guitarRightFinger?:GuitarNote['guitarRightFinger'];
 guitarConnected?:boolean;
 guitarCut?:boolean;
 guitarApproachFrom?:number;
 guitarPlucks?:number;
};
const EPS=1e-7;
export function guitarSampleLocation(pitch:number,stringMidi?:number,guitarFret?:number):Pick<GuitarAudioEvent,'guitarStringMidi'|'guitarFret'>{
 const positions=stringMidi===undefined?guitarPitchCandidates(pitch):[];
 const position=stringMidi===undefined?positions.find(p=>guitarFret===undefined||p.fret===guitarFret):guitarPosition(pitch,stringMidi);
 return position&&(guitarFret===undefined||position.fret===guitarFret)?{guitarStringMidi:position.stringMidi,guitarFret:position.fret}:{};
}
export function guitarAudioExpression(note:Note,soundingBeats:number,transpose:number):GuitarAudioEvent{
 const n=note as GuitarNote;
 const approach=n.approachSlideFrom===undefined?undefined:Math.max(0,Math.min(127,n.approachSlideFrom+transpose));
 const physical=n.guitarTechnique==='natural-harmonic'&&n.stringMidi!==undefined&&n.guitarFret!==undefined
  ?guitarNaturalHarmonicPosition(n.pitch+transpose,n.stringMidi,n.guitarFret)
  :undefined;
 const capture=n.guitarCaptureSetup&&validGuitarSetup(n.guitarCaptureSetup)&&n.stringMidi!==undefined?guitarPosition(n.pitch+transpose,n.stringMidi,n.guitarCaptureSetup):undefined;
 const location=capture&&capture.fret===n.guitarFret?{guitarStringMidi:capture.stringMidi,guitarFret:capture.fret,guitarCaptureSetup:n.guitarCaptureSetup}:physical?{guitarStringMidi:physical.stringMidi,guitarFret:physical.fret}:guitarSampleLocation(n.pitch+transpose,n.stringMidi,n.guitarFret);
 return {
  ...location,guitarAttack:n.guitarAttack,
  guitarTechnique:n.guitarTechnique,guitarStroke:n.guitarStroke,guitarRightFinger:n.guitarRightFinger,
  guitarConnected:n.guitarConnected,guitarCut:n.guitarCut,guitarApproachFrom:approach,
  guitarPlucks:n.guitarTechnique==='tremolo'?Math.max(1,Math.min(96,Math.ceil(soundingBeats*4-EPS))):undefined,
 };
}

/** Audio only. Keep written chords aligned, then roll annotated chords in physical
 * string order (pitch order when exact string assignments are missing). */
export function guitarPlaybackNotes(notes:readonly Note[],end=Infinity,beatsPerMeasure?:number,from=-Infinity,transpose=0):Note[]{
 const playable=notes.map(n=>({...n} as GuitarNote)).sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
 const byString=new Map<number,GuitarNote[]>();
 const onsetGroups=new Map<string,GuitarNote[]>();
 const string=(n:GuitarNote)=>{
  // No invented fingering for ambiguous pitches. Open notes can also be
  // fretted on another string; only the lowest notes have one possibility.
  const pitch=n.pitch+transpose;
  if(n.guitarTechnique==='natural-harmonic')
   return n.stringMidi===undefined||n.guitarFret===undefined?undefined:guitarNaturalHarmonicPosition(pitch,n.stringMidi,n.guitarFret)?.stringMidi;
  if(n.stringMidi!==undefined)return guitarPosition(pitch,n.stringMidi,n.guitarCaptureSetup)?.stringMidi;
  const candidates=guitarPitchCandidates(pitch);
  return candidates.length===1?candidates[0].stringMidi:undefined;
 };
 const scoreEnd=(n:GuitarNote)=>n.start+n.duration;
 const soundEnd=(n:GuitarNote)=>n.start+noteSoundingDuration(n);
 const decayEnds=new Map<GuitarNote,number>();
 const strings=new Map(playable.map(n=>[n,string(n)]));
 for(const n of playable){
  const s=strings.get(n);
  if(s!==undefined){const list=byString.get(s)??[];list.push(n);byString.set(s,list);}
  const key=n.start.toFixed(6)+':'+(n.xmlStaff??1)+':'+(n.xmlVoice??'');
  const at=onsetGroups.get(key);
  if(at)at.push(n);else onsetGroups.set(key,[n]);
  decayEnds.set(n,n.guitarTechnique==='let-ring'?Math.min(end,Math.max(scoreEnd(n),soundEnd(n))+1.25):Math.min(end,soundEnd(n)));
  // A chosen preview/loop range is a hard end; let-ring elsewhere may cross
  // a barline. The small strum must not move the attack into another measure.
  n.guitarConnected=undefined;n.guitarCut=undefined;
 }
 for(const line of byString.values()){
  for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i];
   if(b.start<a.start+EPS)continue;
   const previousEnd=decayEnds.get(a)!;
   if((b.guitarTechnique==='hammer-on'||b.guitarTechnique==='pull-off')&&a.guitarTechnique!=='damp'&&a.guitarTechnique!=='natural-harmonic'&&a.start>=from-EPS&&previousEnd>=b.start-.09&&
      (b.guitarTechnique==='hammer-on'?b.pitch>a.pitch:b.pitch<a.pitch)){
    b.guitarConnected=true;
    decayEnds.set(a,b.start);
   }else if(previousEnd>b.start){decayEnds.set(a,b.start);a.guitarCut=true;}
  }
 }
 for(const chord of onsetGroups.values()){
  const stroke=chord.find(n=>n.guitarStroke!==undefined)?.guitarStroke;
  if(!stroke||chord.length<2)continue;
  const direction=stroke==='down'?1:-1;
  const hasAllStrings=chord.every(n=>strings.get(n)!==undefined);
  const order=[...chord].sort((a,b)=>direction*((hasAllStrings?strings.get(a)!-strings.get(b)!:0)||a.pitch-b.pitch));
  const start=chord[0].start;
  const boundary=beatsPerMeasure?(Math.floor((start+EPS)/beatsPerMeasure)+1)*beatsPerMeasure:Infinity;
  const span=Math.max(0,Math.min(.075,.235*Math.min(...chord.map(n=>decayEnds.get(n)!-start)),boundary-start-.002,end-start-.002));
  // A six-note sweep takes ~40 ms at quarter = 112, and scales with
  // rehearsal/score tempo. The last stroke keeps the exact original release.
  for(let i=0;i<order.length;i++){
   const n=order[i];
   n.start+=i*span/(order.length-1);
   n.guitarStroke=stroke;
  }
 }
 return playable.flatMap(n=>{
  // Do not invent an attack in a selection merely because an earlier pluck
  // would have still been decaying there in uninterrupted playback.
  if(n.start<from-EPS&&soundEnd(n)<=from+EPS)return [];
  const duration=decayEnds.get(n)!-n.start;
  // Duration is now the sounding window, not an amendment to the score.
  return duration>EPS?[{...n,duration,gate:1}]:[];
 }).sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
}
