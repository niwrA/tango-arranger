import {authoredPianoFinger,partStaffForNote,type Instrument,type Note} from './music';
import type {PracticeStaff} from './practiceTargets';

export interface PianoPracticeHint {
 pitch:number;
 staff:1|2;
 /** Written and deliberately unguessed, even if there is a register cue. */
 finger?:NonNullable<Note['pianoFinger']>;
}

export function pianoPracticeHints(notes:readonly Note[],anchor:Note|null|undefined,options:{
 part:Instrument;split:number;staff:PracticeStaff;grandStaff:boolean;transpose:number;target?:number;
}):PianoPracticeHint[]{
 if(!anchor)return [];
 const hints=new Map<string,PianoPracticeHint>();
 for(const note of notes){
  if(note.xmlTieContinuation||Math.abs(note.start-anchor.start)>=1e-6)continue;
  if(options.target!==undefined&&note.pitch!==options.target)continue;
  // Authored placement wins, even for a crossed hand. Only an unmarked note
  // uses the current register split; staff is displayed as a cue, not a rule.
  const staff=partStaffForNote(note,options.part,options.split);
  if(options.staff==='upper'&&staff!==1||options.staff==='lower'&&staff!==2)continue;
  const pitch=note.pitch+options.transpose;
  if(pitch<21||pitch>108)continue;
  const key=staff+':'+pitch;
  const finger=authoredPianoFinger(note);
  if(finger===undefined&&(!options.grandStaff||hints.has(key)))continue;
  // A unison in independent voices may have more than one written fingering.
  hints.set(finger===undefined?key:key+':'+finger,{staff,pitch,finger});
 }
 const written=new Set([...hints.values()].filter(h=>h.finger!==undefined).map(h=>h.staff+':'+h.pitch));
 return [...hints.values()].filter(h=>h.finger!==undefined||!written.has(h.staff+':'+h.pitch))
  .sort((a,b)=>b.staff-a.staff||a.pitch-b.pitch||(a.finger??0)-(b.finger??0));
}
