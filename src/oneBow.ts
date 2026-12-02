import {instrumentFamily,noteSoundingDuration,type Instrument,type Note,type OneBowMark} from './music';
import {appendBellowsPressureSample,sliceBellowsPressureCurve as clipPressure,validBellowsPressure,validBellowsPressureCurve,type BellowsPressurePoint} from './bellowsPressureCurve';
import {appendBowVibratoRate,BOW_VIBRATO_DEFAULT,BOW_VIBRATO_DEFAULT_DEPTH,sliceBowVibratoRate as clipVibrato,validBowVibratoRateCurve,type BowVibratoRatePoint} from './violinCapture';
import type {GesturePoint,TangoGesture} from './tangoGestures';

const EPS=1e-5;
const endOf=(n:Note)=>n.start+n.duration;
const byOnset=(a:Note,b:Note)=>a.start-b.start||a.pitch-b.pitch;
const voiceOf=(n:Note)=>[n.staffOverride??n.xmlStaff??1,n.xmlVoice||'1'].join(':');
export const isOneBowPart=(inst:Instrument)=>['Violin','Contrabass'].includes(instrumentFamily(inst));
const roles=['start','continue','stop'] as const;
export function validOneBowMark(mark:unknown):mark is OneBowMark{
 if(typeof mark!=='object'||mark===null)return false;
 const m=mark as OneBowMark;
 return typeof m.id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(m.id)&&roles.includes(m.role);
}
export function oneBowMarkFromText(text:string):OneBowMark|undefined{
 const [,id,role]=/^tango-one-bow:([a-zA-Z0-9_-]{1,64}):(start|continue|stop)$/.exec(text.trim())??[];
 return id?{id,role:role as OneBowMark['role']}:undefined;
}
const roleAt=(i:number,n:number)=>i===0?'start':i===n-1?'stop':'continue';

function problem(line:readonly Note[],all:readonly Note[]){
 if(line.length<2)return 'Select at least two consecutive notes for one bow';
 if(line.length>64)return 'Split this selection into shorter bow groups (at most 64 notes each)';
 if(line.some(n=>n.technique==='pizzicato'))return 'One bow requires bowed notes. Change any pizzicato to arco first';
 if(line.some(n=>n.bowedTremolo||n.gesture?.partner||n.gesture?.tremolo))return 'One bow cannot include a tremolo or a double-stop gesture';
 if(line.some(n=>voiceOf(n)!==voiceOf(line[0])))return 'Select notes in one voice for one bow';
 if(line.some((n,i)=>i>0&&Math.abs(n.start-endOf(line[i-1]))>EPS))
  return 'Select adjacent notes with no rests or overlaps for one bow';
 if(line[0].xmlTieContinuation||all.some(n=>n.xmlTieContinuation&&Math.abs(n.start-endOf(line.at(-1)!))<=EPS&&
  n.pitch===line.at(-1)!.pitch&&voiceOf(n)===voiceOf(line.at(-1)!)))return 'Include the whole tie when binding a passage into one bow';
 if(line.some(n=>n.stringGlissando&&n.stringGlissando.beats>n.duration+EPS))
  return 'One bow cannot contain a glissando that extends past its written note';
 const from=line[0].start,to=endOf(line.at(-1)!);
 const members=new Set(line);
 if(all.some(n=>!members.has(n)&&n.start<to-EPS&&endOf(n)>from+EPS))
  return 'One bow currently supports a single melodic line, without other sounding notes in the span';
 const direction=line.find(n=>n.bowDirection)?.bowDirection;
 if(direction&&line.some(n=>n.bowDirection&&n.bowDirection!==direction))
  return 'Clear conflicting up-bow and down-bow marks before binding these notes';
 return undefined;
}

/** Copying bars preserves note metadata, including IDs. Pair each start
 * with its subsequent stop instead of conflating separate copied spans. */
function markedOneBowSpans(notes:readonly Note[]):Note[][]{
 if(!notes.some(n=>n.bowGroup))return [];
 const matchingIds=new Map<string,Note[]>();
 for(const n of notes){
  if(!validOneBowMark(n.bowGroup))continue;
  const noteList=matchingIds.get(n.bowGroup.id)??[];
  noteList.push(n);matchingIds.set(n.bowGroup.id,noteList);
 }
 const spans:Note[][]=[];
 for(const matching of matchingIds.values()){
  let current:Note[]=[];
  for(const n of matching.sort(byOnset)){
   if(n.bowGroup!.role==='start'&&current.length){spans.push(current);current=[];}
   current.push(n);
   if(n.bowGroup!.role==='stop'){spans.push(current);current=[];}
  }
  if(current.length)spans.push(current);
 }
 return spans;
}

/** Clear an entire existing group even when only one member is selected. */
export function clearOneBow(all:readonly Note[],selected:readonly Note[]):Map<Note,Note>{
 const chosen=new Set(selected);
 return new Map(markedOneBowSpans(all).filter(span=>span.some(n=>chosen.has(n)))
  .flatMap(span=>span.map(n=>[n,{...n,bowGroup:undefined}] as const)));
}
export function planOneBow(inst:Instrument,all:readonly Note[],selected:readonly Note[]):Map<Note,Note>{
 if(!isOneBowPart(inst))throw Error('One bow is only available for bowed strings');
 const line=[...new Set(selected)].sort(byOnset);
 if(line.some(n=>!all.includes(n)))throw Error('Selected notes no longer match the current part');
 const selectedSet=new Set(line);
 const existing=clearOneBow(all,line);
 if([...existing.keys()].some(n=>!selectedSet.has(n)))
  throw Error('Select the whole existing bow group or clear it before making a new one');
 const error=problem(line,all);if(error)throw Error(error);
 const ids=new Set(all.flatMap(n=>validOneBowMark(n.bowGroup)?[n.bowGroup.id]:[]));
 let next=1;while(ids.has('bow-'+next))next++;
 const id='bow-'+next,result=new Map<Note,Note>();
 line.forEach((note,i)=>result.set(note,{...note,bowGroup:{id,role:roleAt(i,line.length)}}));
 return result;
}

/** Ignore incomplete/invalid spans after unrelated timing or note deletion
 * rather than bridging rests or drawing an orphan slur. */
export function completeOneBowGroups(notes:readonly Note[]):Note[][]{
 return markedOneBowSpans(notes).filter(span=>!problem(span,notes)&&span.every((n,i)=>n.bowGroup!.role===roleAt(i,span.length)));
}

function pitchAt(points:readonly GesturePoint[],at:number){
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];
  if(at<=b.at)return a.pitch+(b.pitch-a.pitch)*Math.max(0,(at-a.at)/(b.at-a.at));
 }
 return points.at(-1)!.pitch;
}
function clipPitch(points:readonly GesturePoint[],from:number,to:number){
 return [{at:0,pitch:pitchAt(points,from)},...points.filter(p=>p.at>from&&p.at<to).map(p=>({...p,at:(p.at-from)/(to-from)})),{at:1,pitch:pitchAt(points,to)}];
}

/** Performance-only projection. Keep every written attack in the source;
 * render one envelope with very short finger transitions between notes and
 * the complete contour for any explicit glissando within the span. */
export function oneBowPlaybackNote(span:readonly Note[],from:number,to:number,secondsAtBeat?:(beat:number)=>number):Note|undefined{
 const first=span[0],last=span.at(-1)!;
 const end=last.stringGlissando?last.start+last.stringGlissando.beats:last.start+noteSoundingDuration(last);
 const start=Math.max(first.start,from),stop=Math.min(end,to);
 if(stop-start<=EPS)return;
 const length=end-first.start;
 const points:GesturePoint[]=[],pressure:BellowsPressurePoint[]=[],vibrato:BowVibratoRatePoint[]=[];
 const hasVibrato=span.some(n=>n.vibrato||n.bowVibratoStart!==undefined);
 const hasExpression=span.some(n=>n.bowExpression!==undefined||n.bowExpressionCurve||n.velocity!==first.velocity||n.swellTo!==undefined);
 const relative=(beat:number)=>Math.max(0,Math.min(1,(beat-first.start)/length));
 const push=(beat:number,pitch:number)=>{
  const at=relative(beat),previous=points.at(-1);
  if(previous&&at<=previous.at)return;
  points.push({at,pitch});
 };
 const baseVelocity=first.velocity??80;
 let previousPitch=first.pitch;
 for(const [i,n] of span.entries()){
  const available=Math.min(end,endOf(n))-n.start;
  const local=(u:number)=>relative(n.start+available*u);
  const transition=i>0?Math.min(.0225,available*.075):0;
  // Starting any new pitch at its written onset preserves rhythm. Ramp
  // immediately following that onset instead of sliding through the last note.
  const path=n.stringGlissando?[{at:0,pitch:n.pitch},{at:Math.min(1,n.stringGlissando.beats/available),pitch:n.pitch+n.stringGlissando.interval}]
   :n.gesture?.points??(n.slideTo!==undefined?[{at:0,pitch:n.pitch},{at:1,pitch:n.slideTo}]
    :n.approachSlideFrom!==undefined?[{at:0,pitch:n.approachSlideFrom},{at:.55,pitch:n.pitch}]:[{at:0,pitch:n.pitch}]);
  if(i)push(n.start,previousPitch);
  push(n.start+transition,path[0].pitch);
  for(const p of path.slice(1))push(n.start+Math.min(available,Math.max(transition+EPS,p.at*available)),p.pitch);
  previousPitch=path.at(-1)!.pitch;
  // Reserve the exact boundary for the next note's pitch transition.
  push(n.start+available,previousPitch);
  if(hasExpression){
   const expr=validBellowsPressure(n.bowExpression)?n.bowExpression:1;
   const curve=validBellowsPressureCurve(n.bowExpressionCurve)?n.bowExpressionCurve:[{at:0,pressure:expr},{at:1,pressure:expr}];
   for(const p of curve){
    const vel=(n.velocity??80)+((n.swellTo??n.velocity??80)-(n.velocity??80))*p.at;
    const at=i&&p.at===0?local(.001):local(p.at);
    appendBellowsPressureSample(pressure,at,Math.max(.25,Math.min(1.5,p.pressure*vel/baseVelocity)));
   }
  }
  if(hasVibrato){
   const active=n.vibrato||n.bowVibratoStart!==undefined;
   const onset=active?(n.bowVibratoStart??0):1;
   const curve=validBowVibratoRateCurve(n.bowVibratoRateCurve)?n.bowVibratoRateCurve:undefined;
   const initial=(curve?.find(p=>p.at>=onset)??curve?.[0]);
   const pushVibrato=(u:number,p:Omit<BowVibratoRatePoint,'at'>)=>{
    const at=local(u);
    if(vibrato.length&&at-vibrato.at(-1)!.at<1e-7)return;
    appendBowVibratoRate(vibrato,at,p.hz,p.cents,p.centerCents);
   };
   const off={hz:BOW_VIBRATO_DEFAULT,cents:0,centerCents:0};
   const on={hz:initial?.hz??BOW_VIBRATO_DEFAULT,cents:initial?.cents??BOW_VIBRATO_DEFAULT_DEPTH,centerCents:initial?.centerCents??0};
   pushVibrato(i?.001:0,onset===0?on:off);
   if(active&&onset>0){pushVibrato(Math.max(.001,onset-.001),off);pushVibrato(Math.max(.002,onset),on);}
   if(active)for(const p of curve??[])if(p.at>onset)pushVibrato(p.at,p);
   pushVibrato(1,active?(curve?.at(-1)??on):off);
  }
 }
 const left=relative(start),right=relative(stop);
 const clipped=left>0||right<1,clip=clipped?clipPitch(points,left,right):points;
 const firstSecond=secondsAtBeat?.(start)??0,lastSecond=secondsAtBeat?.(stop)??0;
 const retime=<T extends {at:number}>(path:readonly T[])=>secondsAtBeat&&lastSecond-firstSecond>1e-8?path.map(point=>
  ({...point,at:point.at===0||point.at===1?point.at:(secondsAtBeat(start+point.at*(stop-start))-firstSecond)/(lastSecond-firstSecond)})):Array.from(path);
 const gesture:TangoGesture={kind:'portamento',contour:clip.at(-1)!.pitch<clip[0].pitch?'down':'up',points:retime(clip)};
 const curve=validBellowsPressureCurve(pressure)?pressure:undefined;
 const windowPressure=clipped?clipPressure(curve,left,right):curve;
 const clippedPressure=windowPressure?retime(windowPressure):undefined;
 const vibratoCurve=validBowVibratoRateCurve(vibrato)?vibrato:undefined;
 const windowVibrato=clipped?clipVibrato(vibratoCurve,left,right):vibratoCurve;
 const clippedVibrato=windowVibrato?retime(windowVibrato):undefined;
 return {...first,bowGroup:undefined,technique:'arco',pitch:clip[0].pitch,start,
  duration:stop-start,gate:1,gesture,slideTo:undefined,stringGlissando:undefined,approachSlideFrom:undefined,swellTo:undefined,
  // This also selects the sustained native bow model in synth mode.
  bowExpression:clippedPressure?.[0].pressure??first.bowExpression??1,bowExpressionCurve:clippedPressure,
  vibrato:!!clippedVibrato,bowVibratoStart:clippedVibrato?0:undefined,bowVibratoRateCurve:clippedVibrato,
  ...(start>first.start+EPS?{accent:undefined,articulation:undefined}:{}),
 };
}
