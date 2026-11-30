import {GUITAR_CLASSICAL_MAX_FRET,GUITAR_STANDARD_TUNING,guitarNaturalHarmonicPitchAtFret,guitarNaturalHarmonicPosition,guitarPosition,guitarStringMidi} from './guitarFretboard';
import type {Note} from './music';

export type GuitarNotationFields={
 guitarRightFinger?:'p'|'i'|'m'|'a';
 guitarTechnique?:'pluck'|'damp'|'let-ring'|'tremolo'|'hammer-on'|'pull-off'|'natural-harmonic';
 guitarStroke?:'down'|'up';
 /** Explicit touch-fret (not pitch minus open string for a natural harmonic). */
 guitarFret?:number;
 guitarBarre?:'start'|'stop';
};
export type NotatedGuitarNote=Note&GuitarNotationFields;
export const GUITAR_WRITTEN_OCTAVE=12;
export const GUITAR_TECHNIQUE_LABELS={
 pluck:'pluck',damp:'damp','let-ring':'let ring',tremolo:'tremolo','hammer-on':'hammer-on','pull-off':'pull-off','natural-harmonic':'natural harmonic'
} as const;
export const isGuitarTechnique=(value:string):value is NonNullable<GuitarNotationFields['guitarTechnique']>=>Object.hasOwn(GUITAR_TECHNIQUE_LABELS,value);
export const STANDARD_GUITAR_TUNING=GUITAR_STANDARD_TUNING;
export const GUITAR_NOTATION_MAX_FRET=GUITAR_CLASSICAL_MAX_FRET;
export const standardStringMidi=guitarStringMidi;
export const soundingGuitarFret=(open:number,fret:number,harmonic:boolean)=>harmonic?guitarNaturalHarmonicPitchAtFret(open,fret):open+fret;

export function guitarWrittenPosition(note:NotatedGuitarNote):{stringNumber:number;fret:number}|undefined {
 // This exporter describes a standard-tuned staff. Retain sounding
 // pitches, but do not print standard string/fret hints for alternate setups.
 if(note.guitarCaptureSetup&&(note.guitarCaptureSetup.capo||note.guitarCaptureSetup.tuning?.some((p,i)=>p!==GUITAR_STANDARD_TUNING[i])))return undefined;
 const open=note.stringMidi;
 if(open===undefined)return;
 if(note.guitarTechnique==='natural-harmonic')
  return note.guitarFret===undefined?undefined:guitarNaturalHarmonicPosition(note.pitch,open,note.guitarFret);
 return guitarPosition(note.pitch,open);
}

/** A written open-string digit must agree with the current physical fret.
 * Global transposition can turn a previously open string into a fretted one;
 * preserve the original project mark, but don't print the now-impossible hint. */
export function guitarWrittenFinger(note:NotatedGuitarNote):string|undefined{
 const finger=note.finger;
 if(!finger||!/^[0-4]$/.test(finger))return;
 if(note.stringMidi===undefined)return finger;
 const position=guitarWrittenPosition(note);
 return position&&((position.fret===0)===(finger==='0'))?finger:undefined;
}

export type GuitarVoice={voice:number;notes:Note[]};
/** Preserve authored XML lines, then allocate independent generated attacks.
 * Mixed lengths and overlaps never turn into silently discarded notes. */
export function guitarVoices(notes:readonly Note[]):GuitarVoice[]{
 const ordered=[...notes].sort((a,b)=>a.start-b.start||a.pitch-b.pitch||a.duration-b.duration);
 const authored=new Map<string,Note[]>();
 const loose:Note[]=[];
 for(const note of ordered){
  if(note.xmlVoice){
   const group=authored.get(note.xmlVoice)??[];group.push(note);authored.set(note.xmlVoice,group);
  }else loose.push(note);
 }
 const voices:GuitarVoice[]=[];
 const nextVoice=()=>{let index=1;while(voices.some(lane=>lane.voice===index))index++;return index;};
 for(const [id,events] of [...authored].sort(([a],[b])=>a.localeCompare(b,'en',{numeric:true}))){
  const parsed=/^([1-9]|[1-5][0-9]|6[0-4])$/.test(id)?Number(id):0;
  voices.push({voice:parsed&&!voices.some(lane=>lane.voice===parsed)?parsed:nextVoice(),notes:events});
 }
 const generated:{lane:GuitarVoice;end:number}[]=[];
 const chords:Note[][]=[];
 for(const note of loose){
  const chord=chords.find(c=>Math.abs(c[0].start-note.start)<1e-7&&Math.abs(c[0].duration-note.duration)<1e-7);
  if(chord)chord.push(note);else chords.push([note]);
 }
 for(const chord of chords){
  const n=chord[0];
  let slot=generated.find(lane=>lane.end<=n.start+1e-7);
  if(!slot){
   const lane:GuitarVoice={voice:nextVoice(),notes:[]};
   slot={lane,end:-Infinity};generated.push(slot);voices.push(lane);
  }
  slot.lane.notes.push(...chord);slot.end=n.start+n.duration;
 }
 return voices.length?voices.sort((a,b)=>a.voice-b.voice):[{voice:1,notes:[]}];
}
