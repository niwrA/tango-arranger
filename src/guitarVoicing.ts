import {GUITAR_CLASSICAL_MAX_FRET,GUITAR_STANDARD_TUNING,guitarHandLimits,guitarNaturalHarmonicPosition,guitarPitchAtFret,guitarPitchCandidates,guitarPosition,validGuitarSetup,
 type GuitarBarre,type GuitarDifficulty,type GuitarFinger,type GuitarPosition,type GuitarSetup} from './guitarFretboard';

export type GuitarNoteTarget={pitch:number;stringMidi?:number;finger?:string;allowedStrings?:readonly number[];harmonicFret?:number};
export type GuitarVoicingOptions={difficulty?:GuitarDifficulty;setup?:GuitarSetup;limit?:number;fingerVariants?:number;preferredPosition?:number};
export type GuitarVoicingRequest=GuitarVoicingOptions & {
 pitchClasses:readonly number[];
 rootPitchClass?:number;
 bassPitchClass?:number;
 requiredPitchClasses?:readonly number[];
 lockedPitches?:readonly number[];
 lockedPositions?:readonly GuitarNoteTarget[];
 topPitch?:number;
 bassPitch?:number;
 minPitch?:number;
 maxPitch?:number;
 minNotes?:number;
 maxNotes?:number;
};
export type GuitarVoicingDiagnostic={
 code:'invalid-request'|'out-of-range'|'locked-assignment'|'unplayable'|'search-limit';
 message:string;
};
export type GuitarShape={positions:GuitarPosition[];cost:number;handPosition:number;fretSpan:number;barre?:GuitarBarre};
export type GuitarVoicingResult={shapes:GuitarShape[];diagnostic?:GuitarVoicingDiagnostic};
const MAX_EXACT_WORK=22000, MAX_VOICING_WORK=65000;
const midi=(n:number)=>Number.isInteger(n)&&n>=0&&n<=127;
const pc=(n:number)=>Number.isInteger(n)&&n>=0&&n<12;
const FINGERS=['1','2','3','4'] as const;
const down=(x:GuitarPosition)=>6-x.stringNumber;
const resultError=(code:GuitarVoicingDiagnostic['code'],message:string):GuitarVoicingResult=>({shapes:[],diagnostic:{code,message}});
function boundedInt(n:number|undefined,min:number,max:number,fallback:number){
 return Number.isFinite(n)?Math.max(min,Math.min(max,Math.round(n!))):fallback;
}
function shapeKey(p:readonly GuitarPosition[], fingers=true){
 return p.map(x=>`${x.stringNumber}:${x.fret}${fingers?':'+x.finger:''}`).join('|');
}
function shapeCompare(a:GuitarShape,b:GuitarShape){
 const rank=a.cost-b.cost||a.handPosition-b.handPosition;if(rank)return rank;
 const x=shapeKey(a.positions),y=shapeKey(b.positions);return x<y?-1:x>y?1:0;
}

/** One adjacent span of the index finger is modeled as a barre. It can pass
 * behind a higher fretted note or a muted string, but not through a sounding
 * open/lower-fret string. Other fingers each have one contact. */
function fingerShape(positions:readonly GuitarPosition[],locks:readonly (string|undefined)[],options:GuitarVoicingOptions,limit:number):GuitarShape[]{
 const hand=guitarHandLimits(options.difficulty),stops=positions.map((p,i)=>({p,i})).filter(({p})=>p.fret>0).sort((a,b)=>a.p.fret-b.p.fret||down(a.p)-down(b.p));
 if(positions.some((p,i)=>p.fret===0?locks[i]!==undefined&&locks[i]!=='0':locks[i]==='0'||locks[i]!==undefined&&!FINGERS.includes(locks[i] as typeof FINGERS[number])))return [];
 const lo=stops[0]?.p.fret??0,hi=stops.at(-1)?.p.fret??0,fretSpan=hi-lo;
 if(fretSpan>hand.maxSpan)return [];
 const lower=stops.filter(o=>o.p.fret===lo&&!o.p.harmonic);
 const barres:(GuitarBarre|undefined)[]=[undefined];
 if(hand.allowBarre&&lower.length>=2){
  for(let a=0;a<lower.length-1;a++)for(let b=a+1;b<lower.length;b++){
   const fromString=Math.max(lower[a].p.stringNumber,lower[b].p.stringNumber),toString=Math.min(lower[a].p.stringNumber,lower[b].p.stringNumber);
   if(positions.some(p=>p.stringNumber>=toString&&p.stringNumber<=fromString&&(p.fret<lo||p.harmonic)))continue;
   barres.push({fret:lo,fromString,toString,finger:'1'});
  }
 }
 const sorted=[...positions].sort((a,b)=>down(a)-down(b));
 const holes=down(sorted.at(-1)!)-down(sorted[0])+1-sorted.length;
 const assigned:GuitarFinger[]=positions.map(()=> '0'),best:GuitarShape[]=[];
 for(const barre of barres){
  const used=new Map<number,number>(),onBarre=new Set<number>();
  if(barre){
   for(const {p,i} of lower)if(p.stringNumber>=barre.toString&&p.stringNumber<=barre.fromString)onBarre.add(i);
   if([...onBarre].some(i=>locks[i]!==undefined&&locks[i]!=='1'))continue;
   used.set(1,lo);
  }
  const free=stops.filter(x=>!onBarre.has(x.i));
  if(free.length>(barre?3:4))continue;
  for(const i of onBarre)assigned[i]='1';
  function visit(j:number){
   if(j===free.length){
    const indexFret=used.get(1),first=stops[0]?.i;
    const handPosition=lo===0?0:indexFret??Math.max(1,lo-Number(assigned[first!])+1);
    const preferred=options.preferredPosition;
    const cost=fretSpan*(options.difficulty==='easy'?1.7:1.15)+lo*.22+holes*.32+
     (barre?(options.difficulty==='easy'?2.8:1.4)+(barre.fromString-barre.toString)*.16:0)+
     assigned.reduce((s,x)=>s+(x==='4'?.19:x==='3'?.09:0),0)+
     (preferred===undefined||!lo?0:Math.abs(handPosition-preferred)*.34);
    const shape={positions:positions.map((p,i)=>({...p,finger:assigned[i],...(onBarre.has(i)?{barre}:{})})),handPosition,fretSpan,cost,...(barre?{barre}:{})};
    best.push(shape);best.sort(shapeCompare);if(best.length>limit)best.pop();return;
   }
   const {p,i}=free[j],forced=locks[i];
   for(const finger of FINGERS){
    const digit=Number(finger);
    if(forced!==undefined&&finger!==forced||used.has(digit))continue;
    if([...used].some(([other,fret])=>fret<p.fret&&other>digit||fret>p.fret&&other<digit||Math.abs(fret-p.fret)>Math.abs(other-digit)+hand.fingerStretch))continue;
    used.set(digit,p.fret);assigned[i]=finger;visit(j+1);used.delete(digit);
   }
  }
  visit(0);
 }
 return best;
}

/** Assign the exact simultaneous pitches to physical strings. Restrictions
 * are hard constraints; there is no octave-shift or note-dropping fallback. */
export function rankGuitarFingerings(targets:readonly GuitarNoteTarget[],options:GuitarVoicingOptions={}):GuitarVoicingResult{
 if(!targets.length||targets.length>6||!validGuitarSetup(options.setup)||targets.some(t=>!midi(t.pitch)))return resultError('invalid-request','Expected one to six valid sounding MIDI pitches and a valid six-string setup.');
 const candidates=targets.map(t=>{
  const harmonic=t.harmonicFret===undefined||t.stringMidi===undefined?undefined:guitarNaturalHarmonicPosition(t.pitch,t.stringMidi,t.harmonicFret,options.setup);
  const positions=t.harmonicFret===undefined?guitarPitchCandidates(t.pitch,options.setup,t.stringMidi):harmonic?[harmonic]:[];
  return positions.filter(p=>!t.allowedStrings||t.allowedStrings.includes(p.stringMidi))
   .filter(p=>t.finger===undefined||(p.fret===0?t.finger==='0':FINGERS.includes(t.finger as typeof FINGERS[number])));
 });
 const absent=candidates.findIndex(c=>!c.length);
 if(absent>=0){
  const t=targets[absent],locked=t.stringMidi!==undefined||t.finger!==undefined||t.allowedStrings!==undefined;
  if(t.harmonicFret!==undefined)return resultError('locked-assignment','This harmonic has no matching sounding pitch, string, touch fret or finger.');
  return resultError(locked?'locked-assignment':'out-of-range',`Sounding MIDI ${t.pitch} has no ${locked?'position matching the authored assignment':'position within the guitar range'}.`);
 }
 const order=[...candidates.keys()].sort((a,b)=>candidates[a].length-candidates[b].length||a-b);
 const positions:GuitarPosition[]=[],best:GuitarShape[]=[],limits=guitarHandLimits(options.difficulty);
 const limit=boundedInt(options.limit,1,24,8),variants=boundedInt(options.fingerVariants,1,6,2),locks=targets.map(n=>n.finger);
 let work=0;
 function visit(i:number,used:number,min:number,max:number){
  if(++work>MAX_EXACT_WORK)return;
  if(i===order.length){
   best.push(...fingerShape(positions,locks,options,variants));best.sort(shapeCompare);if(best.length>limit)best.length=limit;
   return;
  }
  for(const p of candidates[order[i]]){
   const bit=1<<p.stringNumber;
   if(used&bit)continue;
   const lo=p.fret?Math.min(min,p.fret):min,hi=Math.max(max,p.fret);
   if(hi-lo>limits.maxSpan)continue;
   positions[order[i]]=p;visit(i+1,used|bit,lo,hi);
  }
 }
 visit(0,0,Infinity,0);
 return best.length?{shapes:best}:resultError(work>MAX_EXACT_WORK?'search-limit':targets.some(x=>x.stringMidi!==undefined||x.finger!==undefined)?'locked-assignment':'unplayable','These exact pitches cannot share a playable shape with the selected string, finger or reach limits.');
}

/** Enumerate capo/open frets and bounded hand windows. Harmonic requirements,
 * slash bass and exact melody/locked notes are verified on the sounded shape. */
export function solveGuitarVoicing(request:GuitarVoicingRequest):GuitarVoicingResult{
 const {setup,difficulty}=request;
 const min=request.minPitch??0,max=request.maxPitch??127,minNotes=request.minNotes??3,maxNotes=request.maxNotes??6;
 const allow=new Set(request.pitchClasses),required=new Set(request.requiredPitchClasses??request.pitchClasses);
 const locks:readonly GuitarNoteTarget[]=[...(request.lockedPositions??[]),...(request.lockedPitches??[]).map(pitch=>({pitch}))];
 const bass=request.bassPitchClass;
 if(!validGuitarSetup(setup)||!allow.size||[...allow,...required].some(x=>!pc(x))||[...required].some(x=>!allow.has(x))||
  [request.rootPitchClass,bass].some(x=>x!==undefined&&!pc(x))||
  !midi(min)||!midi(max)||min>max||[request.topPitch,request.bassPitch,...locks.map(x=>x.pitch)].some(x=>x!==undefined&&(!midi(x)||x<min||x>max))||
  !Number.isInteger(minNotes)||!Number.isInteger(maxNotes)||minNotes<1||maxNotes>6||minNotes>maxNotes||
  request.topPitch!==undefined&&request.bassPitch!==undefined&&request.topPitch<request.bassPitch)
  return resultError('invalid-request','Invalid chord classes, guitar setup, pitch limits or voice limits.');
 const held=locks.length||request.topPitch!==undefined||request.bassPitch!==undefined;
 if(locks.some(t=>t.harmonicFret!==undefined))return resultError('locked-assignment','Use exact positions to plan an authored natural harmonic; chord generation will not replace it with a stopped note.');
 if(locks.length>maxNotes)return resultError('locked-assignment','There are more locked pitches than available strings.');
 if(required.size>maxNotes)return resultError('unplayable','There are more required chord tones than allowed sounding strings.');
 const maxFret=(setup?.maxFret??GUITAR_CLASSICAL_MAX_FRET)-(setup?.capo??0),hand=guitarHandLimits(difficulty);
 const limit=boundedInt(request.limit,1,24,8),all: GuitarPosition[][]=GUITAR_STANDARD_TUNING.map(stringMidi=>
  Array.from({length:maxFret+1},(_,fret)=>guitarPitchAtFret(stringMidi,fret,setup)).flatMap(pitch=>{
   if(pitch===undefined||pitch<min||pitch>max||request.topPitch!==undefined&&pitch>request.topPitch||request.bassPitch!==undefined&&pitch<request.bassPitch)return [];
   if(!allow.has(pitch%12)&&pitch%12!==bass&&pitch!==request.bassPitch&&pitch!==request.topPitch&&!locks.some(l=>l.pitch===pitch))return [];
   return [guitarPosition(pitch,stringMidi,setup)!];
  }));
 const requiredMask=[...required].reduce((mask,pitch)=>mask|1<<pitch,0),best:GuitarShape[]=[];
 let work=0;
 function consider(positions:readonly GuitarPosition[]){
  const sounding=[...positions].sort((a,b)=>a.pitch-b.pitch),lowest=sounding[0].pitch,highest=sounding.at(-1)!.pitch;
  if(bass!==undefined&&lowest%12!==bass||request.bassPitch!==undefined&&lowest!==request.bassPitch||request.topPitch!==undefined&&highest!==request.topPitch)return;
  // A non-chord slash-bass class is allowed only at the actual bottom.
  if(sounding.slice(1).some(p=>!allow.has(p.pitch%12)&&p.pitch!==request.topPitch&&!locks.some(l=>l.pitch===p.pitch)))return;
  const present=new Set(positions.map(p=>p.pitch%12));
  const omitted=[...allow].filter(q=>!present.has(q)).length;
  const inversion=request.rootPitchClass!==undefined&&lowest%12!==request.rootPitchClass&&bass===undefined&&request.bassPitch===undefined?1.75:0;
  const repeated=positions.length-new Set(positions.map(x=>x.pitch)).size;
  const harmonicCost=omitted*2.7+inversion+repeated*.35+Math.abs(positions.length-Math.min(maxNotes,Math.max(minNotes,4)))*.38;
  if(best.length===limit){
   // Lower bound: fretted span/position and string gaps already cost this
   // much, even before digit assignment, barre or preferred-position costs.
   const stopped=positions.filter(p=>p.fret>0),lo=stopped.length?Math.min(...stopped.map(p=>p.fret)):0;
   const span=stopped.length?Math.max(...stopped.map(p=>p.fret))-lo:0;
   const holes=positions[0].stringNumber-positions.at(-1)!.stringNumber+1-positions.length;
   const lower=harmonicCost+span*(difficulty==='easy'?1.7:1.15)+lo*.22+holes*.32;
   if(lower>best.at(-1)!.cost+1e-8)return;
  }
  const fingers:(string|undefined)[]=positions.map(()=>undefined),used=new Set<number>();
  function match(i:number):GuitarShape|undefined{
   if(i===locks.length)return fingerShape(positions,fingers,request,1)[0];
   const target=locks[i];
   for(const [j,p] of positions.entries())if(!used.has(j)&&target.pitch===p.pitch&&(target.stringMidi===undefined||target.stringMidi===p.stringMidi)&&
    (!target.allowedStrings||target.allowedStrings.includes(p.stringMidi))&&
    (target.finger===undefined||(p.fret===0?target.finger==='0':FINGERS.includes(target.finger as typeof FINGERS[number])))){
    used.add(j);fingers[j]=target.finger;
    const fitted=match(i+1);if(fitted)return fitted;
    fingers[j]=undefined;used.delete(j);
   }
   return undefined;
  }
  const bestHand=match(0);
  if(!bestHand)return;
  const positionBelow=request.preferredPosition===undefined?0:Math.abs(bestHand.handPosition-request.preferredPosition)*.12;
  best.push({...bestHand,cost:bestHand.cost+harmonicCost+positionBelow});
  best.sort(shapeCompare);if(best.length>limit)best.pop();
 }
 // Check each distinct position only once. Open strings remain available at
 // every hand position; the first occupied stopped fret anchors the window.
 for(let low=0;low<=maxFret&&work<MAX_VOICING_WORK;low++){
  const slots=all.map(row=>row.filter(p=>p.fret===0||low>0&&p.fret>=low&&p.fret<=low+hand.maxSpan));
  const tailMask=Array<number>(7).fill(0);
  for(let i=5;i>=0;i--)tailMask[i]=tailMask[i+1]|slots[i].reduce((mask,p)=>mask|1<<(p.pitch%12),0);
  const chosen:GuitarPosition[]=[];
  function visit(string:number,mask:number,anchor:boolean){
   if(++work>MAX_VOICING_WORK||chosen.length>maxNotes||chosen.length+6-string<minNotes||(requiredMask&~(mask|tailMask[string])))return;
   if(string===6){
    if(chosen.length>=minNotes&&anchor&&(mask&requiredMask)===requiredMask)consider(chosen);
    return;
   }
   for(const p of slots[string]){
    if(chosen.length===maxNotes)break;
    chosen.push(p);visit(string+1,mask|1<<(p.pitch%12),anchor||p.fret===low);chosen.pop();
   }
   visit(string+1,mask,anchor);
  }
  visit(0,0,low===0);
 }
 return best.length?{shapes:best}:resultError(work>MAX_VOICING_WORK?'search-limit':held?'locked-assignment':'unplayable',
  'No physically playable voicing meets the requested chord, bass, melody and locked pitches within the selected fret span.');
}
