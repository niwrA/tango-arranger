import {clipBowedTremolo,validBowTremoloRateCurve,clipBowVibrato,sliceBowVibratoRate,validBowVibratoRateCurve} from './violinCapture';
import type {Instrument,Note} from './music';
import type {InstrumentCaptureEvent,TimedInstrumentCapture} from './instrumentCaptureTiming';
import {sliceBellowsPressureCurve,validBellowsPressureCurve} from './bellowsPressureCurve';
import type {GesturePoint,TangoGesture} from './tangoGestures';

export type StudioMode='new'|'overdub'|'replace';
export type StudioWindow={from:number;to:number}; // relative beats, half-open
export type StudioPedal={start:number;end:number};
export type StudioTake={
 id:string;name:string;instrument:Instrument;firstBar:number;lastBar:number;beatsPerMeasure:number;
 source:'instrument'|'microphone'|'midi';pass:number;window:StudioWindow;layoutKey:string;
 events:InstrumentCaptureEvent[];draft?:TimedInstrumentCapture[];pedal:StudioPedal[];
};
export type RecordingStudioData={version:1;takes:StudioTake[]};
export const STUDIO_TAKE_LIMIT=12;
export const STUDIO_EVENT_LIMIT=1800;
const STUDIO_MAX_BYTES=850_000;
const eps=1e-7;
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const round=(x:number)=>Math.round(x*1e6)/1e6;

export function studioWindow(length:number,enabled:boolean,from:number,to:number):StudioWindow{
 if(!enabled)return {from:0,to:length};
 const start=Math.max(0,Math.min(length-.125,finite(from)?from:0));
 return {from:start,to:Math.max(start+.125,Math.min(length,finite(to)?to:length))};
}
export function studioLayoutKey(bars:readonly {section:string;pickupBeats?:number}[],first:number,last:number,transpose:number){
 return JSON.stringify([transpose,bars.length,bars.slice(first,last+1).map(b=>[b.section,b.pickupBeats??null])]);
}

function pitchAt(points:readonly GesturePoint[],t:number){
 for(let i=1;i<points.length;i++)if(t<=points[i].at){
  const a=points[i-1],b=points[i];return Math.round(a.pitch+(b.pitch-a.pitch)*(t-a.at)/(b.at-a.at));
 }
 return points.at(-1)!.pitch;
}
function clipGesture(g:TangoGesture,from:number,to:number):TangoGesture {
 const clip=(pts:GesturePoint[])=>[
  {at:0,pitch:pitchAt(pts,from)},
  ...pts.filter(p=>p.at>from+eps&&p.at<to-eps).map(p=>({at:(p.at-from)/(to-from),pitch:p.pitch})),
  {at:1,pitch:pitchAt(pts,to)},
 ];
 return {...g,points:clip(g.points),...(g.partner?{partner:clip(g.partner)}:{})};
}

function clippedExpression<T extends InstrumentCaptureEvent|Note>(value:T,from:number,to:number):T{
 if(from<=eps&&to>=1-eps)return value;
 const result={...value};
 if(value.bowedTremolo?.rateCurve)result.bowedTremolo=clipBowedTremolo(value.bowedTremolo,from,to);
 if(value.bowVibratoStart!==undefined){
  result.bowVibratoStart=clipBowVibrato(value.bowVibratoStart,from,to);
  result.vibrato=result.bowVibratoStart!==undefined;
  result.bowVibratoRateCurve=result.vibrato?sliceBowVibratoRate(value.bowVibratoRateCurve,from,to):undefined;
 }
 for(const [curveField,scalar] of [['bellowsPressureCurve','bellowsPressure'],['bowExpressionCurve','bowExpression']] as const){
  const curve=sliceBellowsPressureCurve(value[curveField],from,to);
  result[curveField]=curve;
  if(curve)result[scalar]=curve[0].pressure;
 }
 if(value.gesture){
  result.gesture=clipGesture(value.gesture,from,to);
  result.pitch=result.gesture.points[0].pitch;
 }
 if(from>eps)delete result.approachSlideFrom;
 return result;
}

/** Time before/after punch is never written. A key already held at punch-in
 * starts a clipped attack there; a key held across the pass stays in its
 * original take and cannot wrap into another pass. */
export function partitionStudioEvents(events:readonly InstrumentCaptureEvent[],length:number,window:StudioWindow){
 const passes=new Map<number,InstrumentCaptureEvent[]>();
 if(!finite(length)||length<=0)return passes;
 for(const e of events){
  if(!finite(e.startBeat)||e.startBeat<0)continue;
  const pass=Math.floor(e.startBeat/length),local=e.startBeat-pass*length;
  const start=Math.max(local,window.from);
  if(start>=window.to-eps)continue;
  let event=e;
  if(e.durationBeats===undefined){if(local<window.from-eps)continue;}
  else{
   const end=Math.min(local+e.durationBeats,window.to);
   if(end-start<1e-6||!finite(end))continue;
   event={...clippedExpression(e,(start-local)/e.durationBeats,(end-local)/e.durationBeats),durationBeats:round(end-start)};
   // Imported physical fret metadata describes the attack, not a new position
   // reached in the middle of an already moving string.
   if(event.pitch!==e.pitch)delete event.guitarFret;
  }
  const list=passes.get(pass)??[];
  if(list.length<STUDIO_EVENT_LIMIT)list.push({...event,startBeat:round(start)});
  passes.set(pass,list);
 }
 return passes;
}

/** Apply a second boundary guard after rhythm matching and rounding. */
export function confineStudioDraft(notes:readonly TimedInstrumentCapture[],firstBar:number,beats:number,window:StudioWindow){
 if(window.from===0&&window.to%beats===0&&notes.every(n=>(n.bar-firstBar)*beats+n.beat+n.duration<=window.to+eps))return [...notes];
 return notes.flatMap(n=>{
  const local=(n.bar-firstBar)*beats+n.beat,start=Math.max(window.from,local),end=Math.min(window.to,local+n.duration);
  if(end-start<1e-6)return [];
  const bar=firstBar+Math.floor(start/beats);
  const clipped=clippedExpression({...n,startBeat:local,durationBeats:n.duration},(start-local)/n.duration,(end-local)/n.duration);
  const {startBeat,durationBeats,...fields}=clipped;
  return [{...fields,bar,beat:round(start%beats),duration:round(end-start),
   ...(start>local+eps?{xmlTieContinuation:undefined}:{})}];
 });
}

function physicalIdentity(n:Note){return n.bandoneonButtonId!==undefined?'b:'+n.bandoneonButtonId:
 n.stringMidi!==undefined?'s:'+n.stringMidi:n.staffOverride!==undefined?'h:'+n.staffOverride:'';}
function uniquelyMatches(a:Note,b:Note){
 if(a.pitch!==b.pitch||Math.abs(a.start-b.start)>1e-6)return false;
 const left=physicalIdentity(a),right=physicalIdentity(b);
 return !left||!right||left===right;
}
function splitScoreNote(n:Note,start:number,end:number):Note{
 const result={...clippedExpression(n,(start-n.start)/n.duration,(end-n.start)/n.duration),start,duration:round(end-start)};
 if(start>n.start+eps){delete result.editId;delete result.xmlTieContinuation;}
 if(n.pianoPedalBeats!==undefined){
  const down=n.start+(n.pianoPedalOffset??0),up=down+n.pianoPedalBeats;
  const from=Math.max(start,down),to=Math.min(end,up);
  if(to>from){result.pianoPedalOffset=from-start;result.pianoPedalBeats=to-from;}
  else{delete result.pianoPedalOffset;delete result.pianoPedalBeats;}
 }
 return result;
}
/** Immutable one-part edit plan. Protected measures are omitted, not merely
 * disclosed. Notes carrying an indivisible authored effect are kept whole at
 * the boundary rather than silently rewriting their articulation. */
export function planStudioEdit(existing:readonly Note[],incoming:readonly Note[],beats:number,region:StudioWindow,
 mode:Exclude<StudioMode,'new'>,protectedBars:ReadonlySet<number>){
 const untouched=new Set<Note>();
 const affected=new Set<number>();let written=0;
 const protectedInterval=(from:number,to:number)=>{
  for(let b=Math.floor(from/beats);b<=Math.floor((Math.max(from+eps,to)-eps)/beats);b++)if(protectedBars.has(b))return true;
  return false;
 };
 const filtered=incoming.filter(n=>n.start>=region.from-eps&&n.start<region.to-eps&&n.start+n.duration<=region.to+eps&&
  !protectedInterval(n.start,n.start+n.duration));
 const originals=[...existing],notes:Note[]=[];
 let savedBoundary=0;
 for(const n of originals){
  const end=n.start+n.duration,bar=Math.floor(n.start/beats);
  if(mode!=='replace'||n.start>=region.to-eps||end<=region.from+eps||protectedInterval(n.start,end)){
   notes.push(n);untouched.add(n);continue;
  }
  const boundary=n.start<region.from-eps||end>region.to+eps;
  if(boundary&&(n.gesture||n.slideTo!==undefined||n.stringGlissando||n.pianoGlissando||n.xmlTieContinuation||n.rhythmSource)){
   notes.push(n);untouched.add(n);savedBoundary++;continue;
  }
  affected.add(bar);
  if(n.start<region.from-eps)notes.push(splitScoreNote(n,n.start,region.from));
  if(end>region.to+eps){notes.push(splitScoreNote(n,region.to,end));affected.add(Math.floor(region.to/beats));}
 }
 for(const n of filtered){
  const bar=Math.floor(n.start/beats);
  const candidates=notes.map((x,i)=>({x,i})).filter(({x})=>uniquelyMatches(x,n));
  if(candidates.some(({x})=>protectedInterval(x.start,x.start+x.duration)))continue;
  const match=mode==='overdub'&&candidates.length===1?candidates[0]:undefined;
  if(match){untouched.delete(match.x);notes.splice(match.i,1,{...n,editId:match.x.editId});}
  else {
   if(mode==='overdub'&&candidates.length>1)continue;
   const old=mode==='replace'?originals.filter(x=>uniquelyMatches(x,n)): [];
   notes.push(old.length===1?{...n,editId:old[0].editId}:n);
  }
  affected.add(bar);written++;
 }
 return {notes:notes.sort((a,b)=>a.start-b.start||a.pitch-b.pitch),affected:[...affected].sort((a,b)=>a-b),
  untouched,savedBoundary,written};
}

function validGesturePoints(data:unknown):data is GesturePoint[]{
 return Array.isArray(data)&&data.length>=2&&data.length<=4&&data.every((p,i)=>p&&finite(p.at)&&Number.isInteger(p.pitch)&&p.pitch>=0&&p.pitch<=127&&
  (i?p.at>data[i-1].at:p.at===0))&&data.at(-1).at===1;
}
function validStudioEvent(e:InstrumentCaptureEvent,length:number){
 return !!e&&finite(e.startBeat)&&e.startBeat>=0&&e.startBeat<length&&Number.isInteger(e.pitch)&&e.pitch>=0&&e.pitch<=127&&
  (e.durationBeats===undefined||finite(e.durationBeats)&&e.durationBeats>0&&e.startBeat+e.durationBeats<=length+eps)&&
  (e.bellowsPressureCurve===undefined||validBellowsPressureCurve(e.bellowsPressureCurve))&&
  (e.bowExpressionCurve===undefined||validBellowsPressureCurve(e.bowExpressionCurve))&&
  (e.bowedTremolo?.rateCurve===undefined||validBowTremoloRateCurve(e.bowedTremolo.rateCurve))&&
  (e.bowVibratoRateCurve===undefined||validBowVibratoRateCurve(e.bowVibratoRateCurve))&&
  (e.bowVibratoStart===undefined||finite(e.bowVibratoStart)&&e.bowVibratoStart>=0&&e.bowVibratoStart<1)&&
  (e.gesture===undefined||!!e.gesture&&validGesturePoints(e.gesture.points)&&
   (e.gesture.partner===undefined||validGesturePoints(e.gesture.partner)));
}
export function normalizeRecordingStudio(value:unknown,measures:number,beats:number):RecordingStudioData|undefined{
 const data=value as RecordingStudioData|undefined;
 if(!data||data.version!==1||!Array.isArray(data.takes)||data.takes.length>STUDIO_TAKE_LIMIT)return;
 let size:number;try{size=JSON.stringify(data).length;}catch{return;}
 if(size>STUDIO_MAX_BYTES)return;
 const ids=new Set<string>();
 const takes=data.takes.filter(t=>{
  if(!t||typeof t.id!=='string'||!t.id||t.id.length>100||ids.has(t.id)||typeof t.name!=='string'||!t.name.trim()||t.name.length>80||
   typeof t.instrument!=='string'||t.instrument.length>130||typeof t.layoutKey!=='string'||t.layoutKey.length>6000||
   !['instrument','microphone','midi'].includes(t.source)||!Number.isSafeInteger(t.pass)||t.pass<0||
   !Number.isInteger(t.firstBar)||!Number.isInteger(t.lastBar)||t.firstBar<0||t.lastBar>=measures||t.firstBar>t.lastBar||t.beatsPerMeasure!==beats)return false;
  const length=(t.lastBar-t.firstBar+1)*beats;
  if(!t.window||!finite(t.window.from)||!finite(t.window.to)||t.window.from<0||t.window.to>length||t.window.to<=t.window.from||
   !Array.isArray(t.events)||!t.events.length||t.events.length>STUDIO_EVENT_LIMIT||!t.events.every(e=>validStudioEvent(e,length))||
   (t.draft!==undefined&&(!Array.isArray(t.draft)||t.draft.length>STUDIO_EVENT_LIMIT||
    !t.draft.every(n=>n&&Number.isInteger(n.bar)&&n.bar>=t.firstBar&&n.bar<=t.lastBar&&finite(n.beat)&&n.beat>=0&&n.beat<beats&&
      validStudioEvent({...n,startBeat:(n.bar-t.firstBar)*beats+n.beat,durationBeats:n.duration},length))))||
   !Array.isArray(t.pedal)||t.pedal.length>STUDIO_EVENT_LIMIT||
   !t.pedal.every(p=>p&&finite(p.start)&&finite(p.end)&&p.start>=0&&p.end<=length&&p.start<p.end))return false;
  ids.add(t.id);return true;
 });
 return {version:1,takes};
}
