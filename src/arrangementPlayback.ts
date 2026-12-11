import {completeOneBowGroups,isOneBowPart,oneBowPlaybackNote} from './oneBow';
import {clipBowedTremolo,joinBowTremoloRate,clipBowVibrato,joinBowVibratoRate,sliceBowVibratoRate} from './violinCapture';
import {guitarPlaybackNotes,isGuitarPart} from './guitarPlayback';
import {joinBellowsPressureCurves,sliceBellowsPressureCurve} from './bellowsPressureCurve';
import {bellowsOpeningAt} from './bandoneonPracticeGuide';
import {authoritativeBandoneonLayoutForPart} from './bandoneon';
import {customBandoneonLayoutForPart} from './bandoneonLayoutFormat';
import {planCapacityAwareBellows,bellowsNotePressure,bellowsGapBeats,bellowsElapsed,type BellowsClock,type CapacityFrame,type BellowsDirection,type BandoneonButton} from './bandoneonLayout';
import type {Project,Instrument} from './music';
import {noteSoundingDuration,stringGlissandoPlayback,type Note} from './music';
import {indexedScoreClock,tempoAutomationPoints} from './tempoExpressions';
/** Convert a selected song measure into a transport-relative playback window. */
export type PlaybackOrigin='beginning'|'selected';
export interface ArrangementPlaybackWindow {
  startMeasure:number;
  startBeat:number;
  transportStartBeat:number;
  countInBeats:number;
  durationSeconds:number;
  secondsPerBeat:number;
}
export function arrangementPlaybackWindow(totalMeasures:number,beatsPerMeasure:number,bpm:number,startMeasure:number,pickupBeats=0,withCountIn=false):ArrangementPlaybackWindow {
  if(!Number.isInteger(totalMeasures)||totalMeasures<1)throw Error('Arrangement must contain at least one measure');
  if(!Number.isFinite(beatsPerMeasure)||beatsPerMeasure<=0)throw Error('Invalid meter');
  if(!Number.isFinite(bpm)||bpm<=0)throw Error('Invalid tempo');
  const clamped=Math.max(0,Math.min(totalMeasures-1,Math.trunc(Number.isFinite(startMeasure)?startMeasure:0)));
  const secondsPerBeat=60/bpm;
  const startBeat=clamped===0&&pickupBeats>0?beatsPerMeasure-pickupBeats:clamped*beatsPerMeasure;
  const countInBeats=withCountIn?beatsPerMeasure:0;
  return {startMeasure:clamped,startBeat,countInBeats,transportStartBeat:startBeat-countInBeats,durationSeconds:(totalMeasures*beatsPerMeasure-startBeat)*secondsPerBeat,secondsPerBeat};
}
/** Keep the full preparatory bar, then continue clicking through rests in a written pickup. */
export function arrangementCountInEnd(window:ArrangementPlaybackWindow,beatsPerMeasure:number,firstAttack:number):number {
  if(!window.countInBeats)return 0;
  const startsAtPickup=window.startMeasure===0&&window.startBeat>0;
  if(startsAtPickup&&firstAttack>=window.startBeat&&firstAttack<beatsPerMeasure)
    return firstAttack-window.transportStartBeat;
  return window.countInBeats;
}
/** Earlier note attacks are skipped; all scheduled events are relative to the new start. */
export function arrangementEventTime(absoluteBeat:number,window:ArrangementPlaybackWindow):number|null {
  if(!Number.isFinite(absoluteBeat)||absoluteBeat<window.startBeat-1e-7)return null;
  return Math.max(0,(absoluteBeat-window.startBeat)*window.secondsPerBeat);
}

/** Merge only explicitly tied, contiguous notes of the same pitch/staff/voice.
 * Notation remains untouched; the final segment's gate controls release. */
export function tiedPlaybackNotes(notes:readonly Note[],instrument?:Instrument):Note[]{
 const result:Note[]=[],last=new Map<string,Note>();
 for(const note of [...notes].sort((a,b)=>a.start-b.start||a.pitch-b.pitch)){
  const key=[note.pitch,note.xmlStaff??1,note.xmlVoice??'',note.bowExpression!==undefined||instrument&&isGuitarPart(instrument)?note.stringMidi??'':''].join(':');
  const previous=last.get(key);
  if(note.xmlTieContinuation&&previous&&Math.abs(previous.start+previous.duration-note.start)<1e-5){
   const audible=note.start-previous.start+noteSoundingDuration(note);
   const combinedDuration=note.start+note.duration-previous.start;
   const pressureCurve=joinBellowsPressureCurves(previous.bellowsPressureCurve,note.bellowsPressureCurve,previous.duration/combinedDuration,bellowsNotePressure(previous),bellowsNotePressure(note));
   if(pressureCurve)previous.bellowsPressureCurve=pressureCurve;
   if(previous.bowExpression!==undefined||note.bowExpression!==undefined){
    const bowCurve=joinBellowsPressureCurves(previous.bowExpressionCurve,note.bowExpressionCurve,previous.duration/combinedDuration,previous.bowExpression??1,note.bowExpression??1);
    if(bowCurve)previous.bowExpressionCurve=bowCurve;
   }
   const joinedVibratoRate=joinBowVibratoRate(previous.bowVibratoRateCurve,note.bowVibratoRateCurve,previous.duration/combinedDuration);
   if(joinedVibratoRate)previous.bowVibratoRateCurve=joinedVibratoRate;
   if(previous.bowedTremolo?.mode!=='measured'){
    const rateCurve=joinBowTremoloRate(previous.bowedTremolo?.rateCurve,note.bowedTremolo?.rateCurve,previous.duration/combinedDuration);
    if(rateCurve)previous.bowedTremolo={...(previous.bowedTremolo??note.bowedTremolo??{strokes:3}),mode:'unmeasured',rateHz:rateCurve[0].hz,rateCurve};
   }
   if(previous.bowVibratoStart!==undefined){
    previous.bowVibratoStart*=previous.duration/combinedDuration;
   }else if(note.bowVibratoStart!==undefined&&!previous.vibrato){
    previous.bowVibratoStart=(previous.duration+note.bowVibratoStart*note.duration)/combinedDuration;
    previous.vibrato=true;
   }
   previous.duration=combinedDuration;
   previous.gate=audible/previous.duration;
  }else{
   const copy={...note};result.push(copy);last.set(key,copy);
  }
 }
 return result;
}
/** A selected playback range can begin inside a sustained note. */
export function pianoGlissandoPitches(start:number,target:number,keys:'white'|'black'|'chromatic'):number[]{
 if(!Number.isInteger(start)||!Number.isInteger(target)||start<21||start>108||target<21||target>108||start===target)return [];
 const direction=Math.sign(target-start),white=[0,2,4,5,7,9,11],result=[start];
 for(let pitch=start+direction;pitch!==target;pitch+=direction)if(keys==='chromatic'||(keys==='white')===white.includes(pitch%12))result.push(pitch);
 return [...result,target];
}
export function pianoPlaybackNotes(notes:readonly Note[],transpose=0,emulatePedal=true):Note[]{
 const attacks:Note[]=[];
 const pedals=emulatePedal?notes.filter(n=>n.pianoPedalBeats&&n.pianoPedalBeats>0).map(n=>({start:n.start+(n.pianoPedalOffset??0),end:n.start+(n.pianoPedalOffset??0)+n.pianoPedalBeats!})).sort((a,b)=>a.start-b.start):[];
 for(const n of notes){
  const g=n.pianoGlissando;
  const pitches=g?pianoGlissandoPitches(n.pitch+transpose,n.pitch+g.interval+transpose,g.keys).map(p=>p-transpose):[];
  if(!g||pitches.length<2){attacks.push({...n});continue;}
  const step=g.beats/(pitches.length-1);
  for(let i=0;i<pitches.length;i++){
   const pitch=pitches[i],start=n.start+i*step;
   if(i>0&&notes.some(other=>other!==n&&other.pitch===pitch&&Math.abs(other.start-start)<1e-5))continue;
   attacks.push({...n,pianoGlissando:undefined,pianoPedalBeats:undefined,pitch,start,duration:i===pitches.length-1?Math.min(.25,step):step,gate:.85,xmlTieContinuation:undefined});
  }
 }
 const sorted=attacks.sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
 for(const n of sorted){
  const release=n.start+noteSoundingDuration(n);
  const active=pedals.filter(p=>p.start<=release+1e-7&&p.end>release+1e-7).at(-1);
  if(!active)continue;
  const nextAttack=sorted.find(other=>other.pitch===n.pitch&&other.start>n.start+1e-7);
  const nextChange=pedals.find(p=>p.start>active.start+1e-7&&p.start<active.end);
  const end=Math.min(active.end,nextChange?.start??Infinity,nextAttack?.start??Infinity);
  if(end>release){n.duration=Math.max(n.duration,end-n.start);n.gate=(end-n.start)/n.duration;}
 }
 return sorted;
}
/** Hardware sustain is independent of note attacks, including when starting in a held pedal. */
export function pianoPedalWindows(notes:readonly Note[],start:number,end:number):{start:number;end:number}[]{
 const spans=notes.flatMap(note=>{
  const from=note.start+(note.pianoPedalOffset??0),to=from+(note.pianoPedalBeats??0);
  const left=Math.max(start,from),right=Math.min(end,to);
  return Number.isFinite(left)&&Number.isFinite(right)&&right>left&&note.pianoPedalBeats?[{start:left,end:right}]:[];
 }).sort((a,b)=>a.start-b.start||a.end-b.end);
 const merged:typeof spans=[];
 for(const span of spans){
  const last=merged.at(-1);
  if(last&&span.start<last.end-1e-7)last.end=Math.max(last.end,span.end);else merged.push(span);
 }
 return merged;
}
// Internal render metadata only. A preview crop must not turn a sustained
// bandoneon note into a staccato attack. Symbols never enter score JSON.
const bandoneonSource=Symbol('bandoneonArticulationSource');
type BandoneonRangeNote=Note&{[bandoneonSource]?:{beats:number;detached:boolean}};
export function bandoneonArticulationSource(note:BandoneonRangeNote){
 return note[bandoneonSource]??{
  beats:noteSoundingDuration(note),
  detached:(note.articulation==='staccato'||note.articulation==='marcato_staccato')&&(note.gate??0)<=.65,
 };
}
export function playbackNotesInRange(notes:readonly Note[],start:number,end=Infinity,transpose=0,nativePedal=false,instrument?:Instrument,beatsPerMeasure?:number,secondsAtBeat?:(beat:number)=>number):Note[]{
 const groups=instrument&&isOneBowPart(instrument)?completeOneBowGroups(notes):[];
 const bound=new Set(groups.flat());
 const tied=tiedPlaybackNotes(bound.size?notes.filter(n=>!bound.has(n)):notes,instrument);
 const sounding=instrument&&isGuitarPart(instrument)?guitarPlaybackNotes(tied,end,beatsPerMeasure,start,transpose):tied.some(n=>n.pianoGlissando||n.pianoPedalBeats)?pianoPlaybackNotes(tied,transpose,!nativePedal):tied;
 const separate=sounding.flatMap(n=>{
  if(n.stringGlissando){if(n.start>=end-1e-7||n.start+n.stringGlissando.beats<=start+1e-7)return [];return [stringGlissandoPlayback(n,start,end)];}
  const audibleEnd=n.start+noteSoundingDuration(n);
  if(audibleEnd<=start+1e-7||n.start>=end-1e-7)return [];
  if(n.start>=start&&n.start+n.duration<=end)return [n];
  const onset=Math.max(start,n.start),duration=Math.min(end,n.start+n.duration)-onset;
  if(duration<=1e-7)return [];
  const pressureCurve=sliceBellowsPressureCurve(n.bellowsPressureCurve,(onset-n.start)/n.duration,(onset-n.start+duration)/n.duration);
  const bowExpressionCurve=sliceBellowsPressureCurve(n.bowExpressionCurve,(onset-n.start)/n.duration,(onset-n.start+duration)/n.duration);
  const vibratoStart=clipBowVibrato(n.bowVibratoStart,(onset-n.start)/n.duration,(onset-n.start+duration)/n.duration);
  const source=instrument?.startsWith('Bandoneon')?{[bandoneonSource]:bandoneonArticulationSource(n)}:{};
  return [{...n,...source,start:onset,duration,...(n.bowedTremolo?.rateCurve?{bowedTremolo:clipBowedTremolo(n.bowedTremolo,(onset-n.start)/n.duration,(onset-n.start+duration)/n.duration)}:{}),...(n.bowVibratoStart!==undefined?{bowVibratoStart:vibratoStart,bowVibratoRateCurve:vibratoStart===undefined?undefined:sliceBowVibratoRate(n.bowVibratoRateCurve,(onset-n.start)/n.duration,(onset-n.start+duration)/n.duration),vibrato:vibratoStart!==undefined}:{}),...(bowExpressionCurve?{bowExpressionCurve,bowExpression:bowExpressionCurve[0].pressure}:{}),gate:Math.min(1,(Math.min(end,audibleEnd)-onset)/duration),
   ...(pressureCurve?{bellowsPressureCurve:pressureCurve,bellowsPressure:pressureCurve[0].pressure}:{})}].filter(n=>n.gate>0);
 });
 if(!groups.length)return separate;
 return [...separate,...groups.flatMap(span=>{const note=oneBowPlaybackNote(span,start,end,secondsAtBeat);return note?[note]:[];})]
  .sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
}

export type BellowsPlaybackSegment={start:number;end:number;direction:BellowsDirection;button:BandoneonButton;pressure:number;quickRelease?:boolean};
export function bandoneonPlaybackPlan(project:Project,inst:Instrument,notes:readonly Note[],tempoMode:'score'|'fixed'='score'){
 const assignments=new Map<Note,BellowsPlaybackSegment>();
 const segments=new Map<Note,BellowsPlaybackSegment[]>();
 const custom=customBandoneonLayoutForPart(project,inst);
 const layout=authoritativeBandoneonLayoutForPart(project,inst);
 if(!layout)return {assignments,segments,decisions:[] as CapacityFrame[],openingAt:(_beat:number):number|undefined=>undefined};
 const shift=project.transposeSemitones??0;
 const targets=notes.flatMap((n,i)=>{
  const staff=n.staffOverride??n.xmlStaff,hand=staff===1?'right' as const:staff===2?'left' as const:undefined;
  const start=n.start,end=start+noteSoundingDuration(n);
  return [{id:String(i),pitch:n.pitch+shift,hand,start,end,direction:n.bellowsDirection,buttonId:n.bandoneonButtonId,noReattack:!!n.gesture||n.slideTo!==undefined},...(n.gesture?.partner?.length?[{id:i+':partner',pitch:n.gesture.partner[0].pitch+shift,hand,start,end,noReattack:true}]:[])];
 });
 const bpm=project.bpm||120;
 const points=tempoMode==='score'&&project.tempoExpressions?tempoAutomationPoints(project):[];
 // Capacity estimates refer to the written score. Changing rehearsal speed
 // mid-playback does not move an already-planned physical reversal.
 const clock:BellowsClock=points.length?indexedScoreClock(points,bpm):60/bpm;
 const decisions=planCapacityAwareBellows(layout,targets,clock,custom?.bellowsCapacity,id=>{
  const n=notes[Number(id.split(':')[0])];
  return bellowsNotePressure(n);
 });
 for(let i=0;i+1<decisions.length;i++){
  const d=decisions[i],next=decisions[i+1];
  if(!d.direction||!next.direction||d.direction===next.direction||d.reversalGap)continue;
  const rest=bellowsElapsed(clock,d.end,next.start);
  if(rest<.085){
   // Estimate extension before this brief release conservatively. The audio
   // envelope has a separate short tail on every nearby reversal.
   d.reversalGap=bellowsGapBeats(clock,d.end,.025-rest,(d.end-d.start)*.3);
   d.reversalRelease=true;
  }
 }
 for(const d of decisions)if(d.direction)d.targetIds.forEach((id,i)=>{
  if(id.includes(':'))return;
  const n=notes[Number(id)];if(!n)return;
  const list=segments.get(n)??[];
  const prev=list.at(-1), end=d.end-(d.reversalGap??0), button=d.buttons[i];
  if(prev&&prev.direction===d.direction&&prev.button.id===button.id&&Math.abs(prev.end-d.start)<1e-7){
   prev.end=end;prev.quickRelease=Boolean(d.reversalGap||d.reversalRelease);
  }else list.push({start:d.start,end,direction:d.direction!,button,pressure:d.pressure,...(d.reversalGap||d.reversalRelease?{quickRelease:true}:{})});
  if(!assignments.has(n))assignments.set(n,list[0]);
  segments.set(n,list);
 });
 return {assignments,segments,decisions,openingAt:(beat:number)=>bellowsOpeningAt(decisions,beat,clock)};
}

export type BellowsGuideMark={beat:number;direction:BellowsDirection;reversal:boolean;rearticulated?:boolean};
export function bellowsGuideMarks(decisions:readonly import('./bandoneonLayout').SustainedBellowsDecision[]):BellowsGuideMark[]{
 const result:BellowsGuideMark[]=[];
 let last:BellowsDirection|undefined;
 for(const frame of decisions){
  if(!frame.direction){last=undefined;continue;}
  if(frame.direction!==last){result.push({beat:frame.start,direction:frame.direction,reversal:last!==undefined,...(frame.rearticulated?.length?{rearticulated:true}:{})});last=frame.direction;}
 }
 return result;
}
