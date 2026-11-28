import {guitarNaturalHarmonicPosition,guitarPitchCandidates,guitarPosition,validGuitarSetup,type GuitarDifficulty,type GuitarPosition,type GuitarSetup} from './guitarFretboard';
import {rankGuitarFingerings,type GuitarNoteTarget,type GuitarVoicingResult} from './guitarVoicing';

export type GuitarPassageNote={
 pitch:number;start:number;duration:number;gate?:number;
 articulation?:'staccato'|'marcato_staccato'|'legato';
 xmlStaff?:number;xmlVoice?:string;staffOverride?:number;xmlTieContinuation?:boolean;
 stringMidi?:number;finger?:string;guitarTechnique?:string;guitarFret?:number;slideTo?:number;approachSlideFrom?:number;
 stringGlissando?:{beats:number;interval:number};
 gesture?:{points:readonly {pitch:number}[];partner?:readonly {pitch:number}[]};
};
export type GuitarPassageOptions={
 transpose?:number;difficulty?:GuitarDifficulty;setup?:GuitarSetup;
 bpm?:number;beamWidth?:number;
};
export type GuitarPassageDiagnostic<T extends GuitarPassageNote=GuitarPassageNote>={
 code:'invalid-note'|'out-of-range'|'locked-assignment'|'tie-conflict'|'unplayable'|'search-limit';
 message:string;beat:number;note:T;noteIndex:number;
};
export type GuitarPassageFrame={start:number;end:number;positions:GuitarPosition[];unresolved:boolean};
export type GuitarPassagePlan<T extends GuitarPassageNote=GuitarPassageNote>={
 assignments:Map<T,GuitarPosition>;frames:GuitarPassageFrame[];
 diagnostics:GuitarPassageDiagnostic<T>[];
};
type Indexed<T>={note:T;index:number};
type Unit<T>={id:number;items:Indexed<T>[];target:GuitarNoteTarget;start:number;end:number;writtenEnd:number;blocked:boolean};
const EPS=1e-7;
const beatKey=(n:number)=>Math.round(n/EPS)*EPS;
const defaultGate={staccato:.28,marcato_staccato:.58,legato:.94} as const;
const startOrder=<T extends GuitarPassageNote>(a:Indexed<T>,b:Indexed<T>)=>a.note.start-b.note.start||a.note.pitch-b.note.pitch||a.index-b.index;
const midi=(n:number)=>Number.isInteger(n)&&n>=0&&n<=127;

export function guitarPassageFrameAt(frames:readonly GuitarPassageFrame[],beat:number):GuitarPassageFrame|undefined{
 if(!Number.isFinite(beat))return undefined;
 let lo=0,hi=frames.length;
 while(lo<hi){const mid=(lo+hi)>>>1;if(frames[mid].start<=beat+EPS/2)lo=mid+1;else hi=mid;}
 const frame=frames[lo-1];return frame&&beat<frame.end-EPS/2?frame:undefined;
}

/** Pitch-preserving bounded beam search on physical attacks and release edges.
 * Held notes retain their chosen strings and digits. Unresolved notes remain in
 * the source score and explicitly lack a plan assignment, never transposed,
 * retimed, silently rerouted or dropped from the written material. */
export function planGuitarPassage<T extends GuitarPassageNote>(notes:readonly T[],options:GuitarPassageOptions={}):GuitarPassagePlan<T>{
 const transpose=options.transpose??0,diagnostics:GuitarPassageDiagnostic<T>[]=[],frames:GuitarPassageFrame[]=[];
 const assignments=new Map<T,GuitarPosition>();
 const units:Unit<T>[]=[],tracks=new Map<string,Unit<T>[]>();
 const diagnose=(item:Indexed<T>,code:GuitarPassageDiagnostic<T>['code'],message:string)=>{
  diagnostics.push({code,message,beat:Number.isFinite(item.note.start)?item.note.start:0,note:item.note,noteIndex:item.index});
 };
 const block=(unit:Unit<T>,code:GuitarPassageDiagnostic<T>['code'],message:string)=>{
  unit.blocked=true;for(const item of unit.items)diagnose(item,code,message);
 };
 if(!validGuitarSetup(options.setup)||!Number.isInteger(transpose)){
  notes.forEach((note,index)=>diagnose({note,index},'invalid-note','A valid six-string setup and integer transposition are required.'));
  return {assignments,frames,diagnostics};
 }
 for(const item of notes.map((note,index)=>({note,index})).sort(startOrder)){
  const n=item.note,pitch=n.pitch+transpose;
  const gate=n.gate??(n.articulation?defaultGate[n.articulation]:.9);
  const end=n.start+(n.stringGlissando?.beats??n.duration*gate),writtenEnd=n.start+n.duration;
  if(!midi(n.pitch)||!Number.isFinite(n.start)||n.start<0||!Number.isFinite(n.duration)||n.duration<=EPS||
   !Number.isFinite(gate)||gate<=0||gate>1||!Number.isFinite(end)||!Number.isFinite(writtenEnd)||end-n.start<=EPS){
   diagnose(item,'invalid-note','This note has an invalid pitch, duration or sounding interval.');
   continue;
  }
  const key=JSON.stringify([pitch,n.staffOverride??n.xmlStaff??1,n.xmlVoice??'1']);
  const track=(tracks.get(key)??[]).filter(u=>u.writtenEnd>=n.start-EPS);
  const continuations=n.xmlTieContinuation?track.filter(u=>Math.abs(u.writtenEnd-n.start)<=EPS):[];
  const matching=continuations.filter(u=>n.stringMidi!==undefined&&u.target.stringMidi===n.stringMidi);
  const found=matching.length===1?matching[0]:continuations.length===1?continuations[0]:undefined;
  const harmonic=n.guitarTechnique==='natural-harmonic'||(n.guitarTechnique===undefined&&found?.target.harmonicFret!==undefined);
  const stringMidi=n.stringMidi??(harmonic?found?.target.stringMidi:undefined);
  const harmonicFret=harmonic?n.guitarFret??found?.target.harmonicFret:undefined;
  const touch=harmonicFret===undefined||stringMidi===undefined?undefined:guitarNaturalHarmonicPosition(pitch,stringMidi,harmonicFret,options.setup);
  const endpoints=[n.slideTo,n.approachSlideFrom,n.stringGlissando?n.pitch+n.stringGlissando.interval:undefined,
   ...(n.gesture?.points.map(p=>p.pitch)??[])].filter((p):p is number=>p!==undefined);
  const all=harmonic?touch?[touch]:[]:guitarPitchCandidates(pitch,options.setup);
  const exact=all.filter(p=>(stringMidi===undefined||stringMidi===p.stringMidi)&&
   (n.finger===undefined||(p.fret===0?n.finger==='0':/^[1-4]$/.test(n.finger)))&&
   !n.gesture?.partner?.length&&(p.harmonic?!endpoints.length:endpoints.every(q=>guitarPosition(q+transpose,p.stringMidi,options.setup)!==undefined)));
  if(found){
   found.items.push(item);found.writtenEnd=writtenEnd;found.end=end;
   const old=found.target.stringMidi,oldFinger=found.target.finger;
   const shared=found.target.allowedStrings?.filter(s=>exact.some(p=>p.stringMidi===s))??[];
   const previousTouch=found.target.harmonicFret;
   found.target={pitch,stringMidi:old??stringMidi,finger:oldFinger??n.finger,allowedStrings:shared,harmonicFret:previousTouch};
   if(found.blocked)diagnose(item,'tie-conflict','This continuation has no valid assignment on its preceding tied note.');
   else if(old!==undefined&&stringMidi!==undefined&&old!==stringMidi||
    oldFinger!==undefined&&n.finger!==undefined&&oldFinger!==n.finger||previousTouch!==harmonicFret||!shared.length)
    block(found,'tie-conflict','A tie must keep the same physical string and finger across its full duration.');
   tracks.set(key,track);
   continue;
  }
  const next={id:units.length,items:[item],start:n.start,end,writtenEnd,blocked:false,
   target:{pitch,stringMidi,finger:n.finger,allowedStrings:exact.map(p=>p.stringMidi),harmonicFret}};
  units.push(next);tracks.set(key,[...track,next]);
  if(continuations.length>1)block(next,'tie-conflict','This tied continuation matches more than one preceding unison; assign its physical string.');
  else if(harmonic&&!exact.length)block(next,'locked-assignment','An authored natural harmonic needs a compatible sounding pitch, string and supported touch fret, with no slide.');
  else if(!all.length)block(next,'out-of-range',`Sounding MIDI ${pitch} is outside the selected guitar setup.`);
  else if(!exact.length)block(next,n.stringMidi!==undefined||n.finger!==undefined?'locked-assignment':'unplayable',
   'No guitar string can keep this pitch and its authored string, finger or slide endpoints.');
 }
 const events=new Map<number,{attacks:Unit<T>[];releases:number[]}>();
 const at=(beat:number)=>{
  const key=beatKey(beat);
  let event=events.get(key);
  if(!event){event={attacks:[],releases:[]};events.set(key,event);}return event;
 };
 for(const u of units){at(u.start).attacks.push(u);at(u.end).releases.push(u.id);}
 const clock=[...events.entries()].sort(([a],[b])=>a-b);
 const active=new Map<number,Unit<T>>(),cache=new Map<string,GuitarVoicingResult>();
 const beam=Math.max(1,Math.min(32,Number.isFinite(options.beamWidth)?Math.round(options.beamWidth!):12));
 const bpm=Number.isFinite(options.bpm)?Math.max(36,Math.min(250,options.bpm!)):120;
 type State={active:Map<number,GuitarPosition>;cost:number;misses:number;hand:number;anchor?:GuitarPosition;last:number;
  previous?:State;entered:readonly [Unit<T>,GuitarPosition][];issues:readonly [Unit<T>,GuitarPassageDiagnostic<T>['code'],string][];
  frame?:GuitarPassageFrame};
 let states:State[]=[{active:new Map(),cost:0,misses:0,hand:0,last:0,entered:[],issues:[]}];
 const compare=(a:State,b:State)=>a.misses-b.misses||a.cost-b.cost;
 for(let i=0;i<clock.length-1;i++){
  const [beat,event]=clock[i],end=clock[i+1][0];
  for(const id of event.releases)active.delete(id);
  for(const u of event.attacks)active.set(u.id,u);
  const next:State[]=[];
  for(const previous of states){
   const held=new Map([...previous.active].filter(([id])=>active.has(id)));
   const newly=event.attacks.filter(u=>!u.blocked);
   const existing=[...held.keys()].map(id=>units[id]);
   const targets=[...existing,...newly];
   let inspected:GuitarVoicingResult|undefined;
   if(newly.length){
    const requests=targets.map(u=>{const lock=held.get(u.id);return lock?{...u.target,stringMidi:lock.stringMidi,finger:lock.finger}:u.target;});
    const key=JSON.stringify(requests);
    inspected=cache.get(key);
    if(!inspected){
     inspected=rankGuitarFingerings(requests,{setup:options.setup,difficulty:options.difficulty,limit:10,fingerVariants:4});
     if(cache.size===512)cache.clear();cache.set(key,inspected);
    }
   }
   if(!newly.length||!inspected?.shapes.length){
    const def=inspected?.diagnostic;
    const issues=newly.map(u=>[u,def?.code==='search-limit'?'search-limit':u.target.stringMidi!==undefined||u.target.finger!==undefined?'locked-assignment':'unplayable',
     def?.message??'This attack cannot share the available strings with notes already sounding.'] as [Unit<T>,GuitarPassageDiagnostic<T>['code'],string]);
    next.push({...previous,active:held,misses:previous.misses+newly.length,previous,entered:[],issues,
     frame:active.size?{start:beat,end,positions:[...held.values()],unresolved:held.size!==active.size}:undefined});
    continue;
   }
   for(const shape of inspected.shapes){
    const positions=new Map(targets.map((u,k)=>[u.id,shape.positions[k]]));
    const entered=newly.map(u=>[u,positions.get(u.id)!] as [Unit<T>,GuitarPosition]);
    const anchor=entered.map(x=>x[1]).sort((a,b)=>b.pitch-a.pitch||a.stringNumber-b.stringNumber)[0];
    const hand=shape.handPosition||previous.hand;
    const slack=Math.min(2,Math.max(0,beat-previous.last))*60/bpm;
    const shift=previous.hand&&shape.handPosition?Math.abs(previous.hand-hand):0;
    const move=shift*(1.2+bpm/160)/(1+slack);
    const fingerMove=previous.anchor?Math.abs(previous.anchor.stringNumber-anchor.stringNumber)*.24+
      (previous.anchor.finger===anchor.finger?-.05:.12):0;
    let crossings=0;
    for(let a=0;a<shape.positions.length;a++)for(let b=a+1;b<shape.positions.length;b++){
     const x=shape.positions[a],y=shape.positions[b];
     if((x.pitch-y.pitch)*(x.stringNumber-y.stringNumber)>0)crossings++;
    }
    const cost=previous.cost+shape.cost*.65+move+fingerMove+crossings*.6+shape.fretSpan*(end-beat)*.06;
    next.push({active:positions,cost,misses:previous.misses,hand,anchor,last:beat,previous,entered,issues:[],
     frame:{start:beat,end,positions:[...positions.values()],unresolved:positions.size!==active.size}});
   }
  }
  // Once two paths have exactly the same future constraints and hand state,
  // keep just the cheaper one; past assignments remain on its backtrack chain.
  const retained:State[]=[],seen=new Set<string>();
  for(const state of next.sort(compare)){
   const anchor=state.anchor;
   const key=`${state.hand}:${anchor?.stringMidi}:${anchor?.finger}:${state.last}|${[...state.active].sort(([a],[b])=>a-b).map(([id,p])=>`${id}:${p.stringMidi}:${p.finger}`).join(',')}`;
   if(seen.has(key))continue;seen.add(key);retained.push(state);if(retained.length===beam)break;
  }
  states=retained;
 }
 const path:State[]=[];
 for(let state:State|undefined=states.slice().sort(compare)[0];state;state=state.previous)path.push(state);
 for(const state of path.reverse()){
  if(state.frame)frames.push(state.frame);
  for(const [u,p] of state.entered)for(const {note} of u.items)assignments.set(note,p);
  for(const [u,code,message] of state.issues)for(const item of u.items)diagnose(item,code,message);
 }
 diagnostics.sort((a,b)=>a.beat-b.beat||a.noteIndex-b.noteIndex);
 return {assignments,frames,diagnostics};
}
