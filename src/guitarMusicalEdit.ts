import {adaptTransposedScore, noteSoundingDuration, writtenInstrumentPitchPlayable, type Instrument,type Note,type Project,type Score} from './music';
import {GUITAR_STANDARD_TUNING} from './guitarFretboard';
import {planGuitarPassage} from './guitarPassagePlan';
import {rankGuitarFingerings} from './guitarVoicing';

const epsilon=1e-7;
export const GUITAR_POSITION_ACTION='assign-guitar';
export const guitarPitchEdit=(category:string,action:string)=>category==='guitar-voicing'&&(action==='revoice'||action==='simplify');
export const guitarScoreEdit=(category:string,action:string)=>guitarPitchEdit(category,action)||category==='guitar-voicing'&&action.startsWith('arpeggio-');
export const isGuitarEdit=(category:string)=>category==='guitar-touch'||category==='guitar-voicing'||category==='position';
type GuitarEditResult={updated:Map<Note,Note>;deleted:Set<Note>;warnings:string[]};
type EditPair={original:Note;note:Note};

function musicalOrder(a:Note,b:Note){return a.start-b.start||a.pitch-b.pitch;}
function chordClass(n:Note){return n.pitch%12;}
function sameAttack(a:Note,b:Note){return Math.abs(a.start-b.start)<epsilon;}
function sameVoice(a:Note,b:Note){return (a.staffOverride??a.xmlStaff??1)===(b.staffOverride??b.xmlStaff??1)&&(a.xmlVoice??'1')===(b.xmlVoice??'1');}
function hasTie(notes:readonly Note[],note:Note){
 return !!note.xmlTieContinuation||notes.some(n=>n.xmlTieContinuation&&sameVoice(n,note)&&n.pitch===note.pitch&&Math.abs(n.start-note.start-note.duration)<epsilon);
}
function hasPitchGesture(n:Note){return !!n.gesture||n.slideTo!==undefined||n.approachSlideFrom!==undefined||!!n.stringGlissando||n.guitarTechnique==='natural-harmonic'||n.guitarTechnique==='hammer-on'||n.guitarTechnique==='pull-off';}
function removePosition(n:Note){delete n.finger;delete n.stringMidi;delete n.handPosition;delete n.guitarFret;delete n.guitarBarre;return n;}
function realAssignment(n:Note){return n.source!=='generated'&&(n.stringMidi!==undefined||n.finger!==undefined);}
function exactChords(notes:readonly Note[],chosen:readonly Note[]){
 const attacks:Note[][]=[];
 for(const note of [...chosen].sort(musicalOrder)){
  const last=attacks.at(-1);
  if(last&&sameAttack(last[0],note))last.push(note);else attacks.push([note]);
 }
 const selected=new Set(chosen);
 if(attacks.some(group=>notes.some(n=>sameAttack(n,group[0])&&!selected.has(n))))throw Error('Select every note at the attack before changing the chord or stroke.');
 return attacks;
}
function oneChord(notes:readonly Note[],chosen:readonly Note[],min=2){
 const groups=exactChords(notes,chosen);
 if(groups.length!==1||groups[0].length<min)throw Error('Select one complete chord first; choose its notes at the same onset.');
 if(groups[0].some(n=>hasTie(notes,n)||hasPitchGesture(n)))throw Error('This command leaves tied notes and existing pitch gestures alone. Choose an untied chord without a slide.');
 return groups[0];
}

/** Look at retained notes whenever they sound next to an affected guitar note.
 * The solver sees their original assignments as hard constraints, but we never
 * store its suggestions for notes outside this transaction. */
function assign(p:Project,score:Score,inst:Instrument,pairs:readonly EditPair[],deleted:ReadonlySet<Note>=new Set()){
 const take=new Map(pairs.map(pair=>[pair.original,pair.note]));
 if(pairs.some(({note})=>note.guitarTechnique==='natural-harmonic'))throw Error('Existing natural harmonic positions are preserved; use regular notes to assign fretted strings.');
 const original=score[inst]??[];
 const pending=original.filter(n=>!deleted.has(n)).map(n=>take.get(n)??n);
 const adapted=adaptTransposedScore({...score,[inst]:pending},p)[inst]??pending;
 const selection=new Set(pairs.map(pair=>pair.note));
 // Include complete adjacent ties even where the written notes are held across
 // a barline. Unrelated attacks exactly at a boundary are not neighbors.
 const starts=new Map<string,Note[]>(),ends=new Map<string,Note[]>();
 const tieKey=(n:Note,beat:number)=>[n.pitch,n.staffOverride??n.xmlStaff??1,n.xmlVoice??'1',Math.round(beat*1e6)].join(':');
 for(const n of pending){
  const end=tieKey(n,n.start+n.duration),start=tieKey(n,n.start);
  ends.set(end,[...(ends.get(end)??[]),n]);
  if(n.xmlTieContinuation)starts.set(start,[...(starts.get(start)??[]),n]);
 }
 const nearSelection=new Set(selection),queue=[...selection];
 for(let i=0;i<queue.length;i++){
  const n=queue[i];
  const linked=[...(n.xmlTieContinuation?ends.get(tieKey(n,n.start))??[]:[]),...starts.get(tieKey(n,n.start+n.duration))??[]];
  for(const neighbor of linked)if(!nearSelection.has(neighbor)){nearSelection.add(neighbor);queue.push(neighbor);}
 }
 const soundEnd=(n:Note)=>n.start+Math.max(noteSoundingDuration(n),n.stringGlissando?.beats??0);
 const intervals: {start:number;end:number}[]=[];
 for(const n of [...nearSelection].sort(musicalOrder)){
  const end=soundEnd(n),last=intervals.at(-1);
  if(last&&last.end>=n.start-epsilon)last.end=Math.max(last.end,end);
  else intervals.push({start:n.start,end});
 }
 const nearWindow=(n:Note)=>{
  if(nearSelection.has(n))return true;
  const end=soundEnd(n);
  let lo=0,hi=intervals.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(intervals[mid].end<=n.start+epsilon)lo=mid+1;else hi=mid;}
  return lo<intervals.length&&intervals[lo].start<end-epsilon;
 };
 const shift=p.transposeSemitones??0;
 const scoped=pending.flatMap((n,i)=>nearWindow(n)?[{...adapted[i],original:n}]:[]);
 const difficulty=p.instrumentSettings?.[inst]?.difficulty??p.difficulty??'advanced';
 const plan=planGuitarPassage(scoped,{difficulty,bpm:p.bpm,transpose:shift});
 const assigned=new Map(scoped.flatMap(n=>{
  const where=plan.assignments.get(n);
  return where?[[n.original,where] as const]:[];
 }));
 if([...selection].some(n=>!assigned.has(n))||plan.diagnostics.length){
  throw Error(plan.diagnostics[0]?.message??'These exact sounding pitches do not have a safe guitar fingering here. Try other strings or explicitly revoice a chord.');
 }
 for(const {note} of pairs){
  const where=assigned.get(note)!;
  const previous=note.stringMidi;
  note.stringMidi=where.stringMidi;
  note.guitarFret=where.fret;
  if(where.finger!==undefined)note.finger=where.finger;else delete note.finger;
  if(previous!==where.stringMidi){delete note.handPosition;delete note.guitarBarre;}
 }
}

function approachVoicings(p:Project,score:Score,inst:Instrument,chord:readonly Note[],simplify:boolean):GuitarEditResult{
 if(chord.length>12)throw Error('Choose a smaller chord with no more than twelve written pitches.');
 const difficulty=p.instrumentSettings?.[inst]?.difficulty??p.difficulty??'advanced',shift=p.transposeSemitones??0;
 if(p.adaptiveTranspose?.enabled&&p.adaptiveTranspose.semitones===shift){
  const notes=score[inst]??[],display=adaptTransposedScore(score,p)[inst]??notes;
  if(chord.some(n=>display[notes.indexOf(n)]?.pitch!==n.pitch))throw Error('Switch off adaptive register correction to change this chord’s written pitches.');
 }
 type Choice={pairs:EditPair[];removed:Set<Note>;cost:number};
 const options:Choice[]=[];
 const bass=chord[0],top=chord.at(-1)!;
 const locked=(n:Note)=>n===bass||n===top||realAssignment(n);
 const classes=new Set(chord.map(chordClass));
 const seen=new Set<string>();
 function consider(variants:(Note|null)[]){
  const missing=variants.filter(n=>n===null).length;
  const keep=variants.filter((n):n is Note=>!!n);
  const key=variants.map(n=>n?.pitch??'-').join(':');
  if(seen.has(key))return;seen.add(key);
  if(keep.length<2||keep.length>6||new Set(keep.map(n=>n.pitch)).size!==keep.length||new Set(keep.map(chordClass)).size!==classes.size)return;
  const moves=variants.reduce((s,n,i)=>s+(n?Math.abs(n.pitch-chord[i].pitch):0),0);
  if(simplify?!missing:!moves)return;
  const shape=rankGuitarFingerings(keep.map(n=>({pitch:n.pitch+shift,stringMidi:n.stringMidi,finger:n.finger})),{difficulty,limit:1}).shapes[0];
  if(!shape)return;
  options.push({
   removed:new Set(chord.filter((_,i)=>!variants[i])),
   pairs:variants.flatMap((n,i)=>n?[{original:chord[i],note:n}]:[]),
   cost:missing*1000+moves*2+shape.cost,
  });
 }
 const possible=chord.map(n=>{
  const movable=!locked(n),copy=n.source==='generated'?removePosition({...n}):{...n};
  if(simplify)return movable&&chord.some(m=>m!==n&&chordClass(m)===chordClass(n))?[copy,null]:[copy];
  return movable?[0,-12,12].filter(delta=>n.pitch+delta>=bass.pitch&&n.pitch+delta<=top.pitch&&writtenInstrumentPitchPlayable(inst,n.pitch+delta,p))
   .map(delta=>delta?removePosition({...copy,pitch:n.pitch+delta,xmlOctaveShift:undefined}):copy):[copy];
 });
 if(!simplify&&chord.length>6)throw Error('A guitar has six strings. Drop doubled chord tones first.');
 function choose(i:number,chosen:(Note|null)[]){
  if(i===possible.length){consider(chosen);return;}
  for(const n of possible[i]){chosen.push(n);choose(i+1,chosen);chosen.pop();}
 }
 choose(0,[]);
 options.sort((a,b)=>a.cost-b.cost);
 for(const option of options.slice(0,24)){
  // Clone each candidate before fitting live neighbors. Search options may
  // share temporary notes, and no failed trial can influence a later one.
  const pairs=option.pairs.map(({original,note})=>({original,note:{...note}}));
  try{assign(p,score,inst,pairs,option.removed);}catch{continue;}
  return {updated:new Map(pairs.map(({original,note})=>[original,note])),deleted:option.removed,
   warnings:[simplify?'Removed doubled tones only; bass, top note and harmonic classes are unchanged.':'Only inner, unpinned pitches moved by octaves; bass, top note and harmonic classes are unchanged.']};
 }
 throw Error(simplify?'No playable, simpler shape preserves the bass, top note and harmonic classes. Only doubled inner tones can be removed.':'No playable alternate register preserves the bass, top note and pinned pitches. Try assigning strings or choosing a different chord.');
}

export function guitarEdit(p:Project,score:Score,inst:Instrument,chosen:readonly Note[],category:string,action:string):GuitarEditResult{
 if(!chosen.length)throw Error('Select guitar notes first.');
 const notes=score[inst]??[];
 if(guitarPitchEdit(category,action))return approachVoicings(p,score,inst,oneChord(notes,chosen),action==='simplify');
 const pairs=chosen.map(original=>({original,note:{...original}}));
 const result={updated:new Map<Note,Note>(pairs.map(x=>[x.original,x.note])),deleted:new Set<Note>(),warnings:[] as string[]};
 if(category==='position'){
  if(action==='clear'){for(const {note} of pairs)removePosition(note);return result;}
  if(action.startsWith('string:')){
   const midi=Number(action.slice(7));
   if(!(GUITAR_STANDARD_TUNING as readonly number[]).includes(midi))throw Error('Unknown guitar string.');
   for(const {note} of pairs){removePosition(note);note.stringMidi=midi;}
  }else for(const {note} of pairs)if(note.source==='generated')removePosition(note);
  assign(p,score,inst,pairs);
  return result;
 }
 if(category==='guitar-voicing'){
  const chord=oneChord(notes,chosen);
  // Work from an actual playable fingering rather than piano pitch order.
  for(const {note} of pairs)if(note.source==='generated')removePosition(note);
  assign(p,score,inst,pairs);
  const ordered=[...pairs].sort((a,b)=>(a.note.stringMidi!-b.note.stringMidi!)*(action==='arpeggio-down'?-1:1));
  const step=.125,start=chord[0].start;
  if(ordered.some(({note},index)=>note.duration-index*step<step-epsilon))
   throw Error('The chord is too short for a written arpeggio at thirty-second-note spacing.');
  for(const [i,{note}] of ordered.entries()){
   note.start=start+i*step;note.duration-=i*step;delete note.rhythmSource;delete note.guitarStroke;
  }
  // Recheck newly delayed attacks against held neighbors.
  assign(p,score,inst,pairs);
  return result;
 }
 if(action.startsWith('strum-')){
  if(exactChords(notes,chosen).some(group=>group.some(n=>n.xmlTieContinuation)))throw Error('A tied continuation cannot start a new strum.');
  for(const {note} of pairs){note.guitarStroke=action==='strum-up'?'up':'down';if(note.source==='generated')removePosition(note);}
  assign(p,score,inst,pairs);
 }else{
  if(action==='tremolo'&&chosen.some(n=>chosen.some(m=>n!==m&&sameAttack(m,n))))throw Error('Select one tremolo melody note at each attack, not the whole chord.');
  for(const {note} of pairs){
   if(action==='clear'){delete note.guitarTechnique;delete note.guitarStroke;delete note.guitarRightFinger;}
   else note.guitarTechnique=action as Note['guitarTechnique'];
  }
 }
 return result;
}
