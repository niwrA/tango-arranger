import type {Difficulty,Note,Role} from './music';
import {rankGuitarFingerings,solveGuitarVoicing} from './guitarVoicing';

export const GUITAR_PATTERNS=['marcato-four','marcato-two','sincopa','three-three-two','bordoneo','arrastre','arpeggio','rasgueado','pesante','milonga','vals','cadence'] as const;
export type GuitarPattern=typeof GUITAR_PATTERNS[number];
type Position=ReturnType<typeof solveGuitarVoicing>['shapes'][number]['positions'][number];
type Shape=ReturnType<typeof solveGuitarVoicing>['shapes'][number];
type AttackKind='bass'|'stroke'|'both'|'pick'|'approach';
type Pulse={beat:number;kind:AttackKind;accent:boolean;gate:number;tone?:number;stroke?:'up'|'down'};
type Lead=Pick<Note,'pitch'|'start'|'duration'>;
type Harmony={beat:number;symbol:string;pitchClasses:readonly number[];bass?:number;qualityTone?:number};
export type GuitarLane={bass:'main'|'answer'|'none';chords:'primary'|'answer'|'none';singer:boolean;solo:boolean;part:number;response:boolean};
export type GuitarParticipant={instrument:string;family:string;role:Role};
export type GuitarMeasureInput={
 beats:number; bar:number; firstBeat?:number; difficulty:Difficulty; style:string; styleStrength:number; styleLift?:number;
 role:Role; lane:GuitarLane; harmony:readonly Harmony[]; nextHarmony?:Harmony;
 melody:readonly Lead[]; accompanimentLead?:readonly Lead[]; transpose?:number; cadence?:boolean;
 pattern?:GuitarPattern; previousString?:number; previousFret?:number;
};
export type GuitarShapeCache=Map<string,readonly Shape[]>;

const pc=(n:number)=>((n%12)+12)%12;
const eps=1e-7;
const roundBeat=(n:number)=>Math.round(n*1e6)/1e6;
const bass=(beat:number,accent=true,tone=0,gate=.75):Pulse=>({beat,kind:'bass',accent,tone,gate});
const both=(beat:number,accent=true,gate=.58,tone=0):Pulse=>({beat,kind:'both',accent,gate,tone,stroke:'down'});
const stroke=(beat:number,accent=false,gate=.5,dir:'up'|'down'='down'):Pulse=>({beat,kind:'stroke',accent,gate,stroke:dir});
const pick=(beat:number,tone:number,gate=.8):Pulse=>({beat,kind:'pick',accent:false,gate,tone});
const approach=(beat:number):Pulse=>({beat,kind:'approach',accent:false,gate:.8});

/** Automatic arrangement policy for one bar, based only on parts that play here.
 * Explicitly independent roles stay independent. Rotating equal peers avoids
 * automatic unison guitar choirs and keeps a third support guitar meaningful. */
export function guitarArrangementLane(instrument:string,measure:number,parts:readonly GuitarParticipant[]):GuitarLane{
 const guitars=parts.filter(p=>p.family==='Guitar'),current=guitars.find(p=>p.instrument===instrument);
 const externalBass=parts.some(p=>p.family==='Contrabass'&&p.role==='bass'||p.family==='Piano'&&['bass','chords'].includes(p.role));
 const externalChords=parts.some(p=>(p.family==='Piano'||p.family==='Bandoneon')&&p.role==='chords');
 const singer=parts.some(p=>p.family==='Voice'&&p.role==='melody');
 const rotate=(group:readonly GuitarParticipant[])=>{
  const i=group.findIndex(p=>p.instrument===instrument);
  return i<0?i:(i+group.length-measure%group.length)%group.length;
 };
 const strummers=guitars.filter(p=>p.role==='chords'||p.role==='fill');
 const basses=guitars.filter(p=>p.role==='bass');
 const strumSlot=rotate(strummers),bassSlot=rotate(basses),guitarSlot=guitars.findIndex(p=>p.instrument===instrument);
 const leadSlot=rotate(guitars.filter(p=>p.role==='melody'||p.role==='variation'));
 const solitary=parts.length===1&&guitars.length===1;
 const bassOwner=!externalBass&&(bassSlot===0||!basses.length&&(strumSlot===0||solitary));
 return {
  bass:bassOwner?'main':current?.role==='bass'&&(bassSlot===0||bassSlot===1)?'answer':'none',
  chords:strumSlot<0?'none':strumSlot===0&&!externalChords?'primary':strumSlot<(externalChords?1:2)?'answer':'none',
  singer,solo:solitary,part:Math.max(0,guitarSlot),
  response:leadSlot>0,
 };
}

export function guitarMeasurePattern(input:Pick<GuitarMeasureInput,'beats'|'bar'|'style'|'styleStrength'|'difficulty'|'role'|'cadence'|'nextHarmony'>):GuitarPattern{
 if(input.beats===3)return 'vals';
 if(input.style==='milonga')return 'milonga';
 if(input.cadence&&input.difficulty==='advanced'&&input.role==='bass')return input.nextHarmony?'arrastre':'cadence';
 if(input.cadence&&!input.nextHarmony&&input.role==='chords')return 'cadence';
 if(input.styleStrength<.5)return input.difficulty==='easy'?'marcato-two':'marcato-four';
 switch(input.style){
  case 'troilo':return input.difficulty==='easy'?'marcato-two':'sincopa';
  case 'pugliese':return 'pesante';
  case 'disarli':return input.difficulty==='advanced'&&input.bar%4===2?'arpeggio':'marcato-two';
  case 'fresedo':return 'arpeggio';
  case 'canaro':return input.difficulty!=='easy'&&input.bar%4===2?'three-three-two':'marcato-four';
  case 'darienzo':return 'marcato-four';
  default:return input.role==='fill'&&input.difficulty!=='easy'?'bordoneo':input.difficulty==='easy'?'marcato-two':'marcato-four';
 }
}
function guitarPulses(pattern:GuitarPattern,beats:number,difficulty:Difficulty):Pulse[]{
 const all=Array.from({length:beats},(_,i)=>i);
 switch(pattern){
  case 'marcato-four':return all.map(i=>both(i,i%2===0,i%2===0?.57:.42,i%2?2:0));
  case 'marcato-two':return all.filter(i=>!(i%2)).map(i=>both(i,true,.65,i%4?2:0));
  case 'sincopa':return [both(0,true,.8),both(1.5,true,.84),bass(2.5,false,2,.68),stroke(3,true,.56),stroke(3.5,false,.53,'up')].filter(x=>x.beat<beats);
  case 'three-three-two':return (beats>=4?[0,1.5,3]:[0,1.5]).map((beat,i)=>both(beat,i!==1,.6,i%2?2:0));
  case 'bordoneo':return all.flatMap(i=>i%2?[bass(i,false,1,.64),pick(i+.5,2)]:[bass(i,true,i%4?2:0),pick(i+.5,1)]);
  case 'arrastre':return [...all.filter(i=>i%2===0).map(i=>both(i,true,.55,i===0?0:2)),approach(beats-.5),...(difficulty==='advanced'?[approach(beats-.25)]:[])];
  case 'arpeggio':return all.flatMap(i=>i===0?[both(0,true,.74),pick(.5,1)]:[pick(i,i),pick(i+.5,i+1)]);
  case 'rasgueado':return all.flatMap(i=>[both(i,i%2===0,.5,i%2?2:0),...(difficulty==='easy'?[]:[stroke(i+.5,false,.42,'up')])]);
  case 'pesante':return all.filter(i=>!(i%2)).map(i=>both(i,true,i===0?.85:.78,i===0?0:2));
  case 'milonga':return all.filter(i=>!(i%2)).flatMap(i=>[bass(i,true,0,.8),stroke(i+.5,false,.46),...(difficulty==='easy'?[]:[bass(i+.75,false,1,.71)]),bass(i+1,true,2,.72),stroke(i+1.5,false,.53,'up')]).filter(x=>x.beat<beats);
  case 'vals':return [bass(0,true,0,.83),...all.slice(1).map(i=>stroke(i,false,i%2?.5:.58,'down'))];
  case 'cadence':return [both(0,true,.75),...(beats>2?[both(beats-2,true,.78)]:[])];
 }
}
function playableMidi(pitch:number,lo=40,hi=83):number|undefined {
 for(const shift of [0,-12,12,-24,24,-36,36,-48,48,-60,60,-72,72,-84,84,-96,96])
  if(Number.isInteger(pitch)&&pitch+shift>=lo&&pitch+shift<=hi)return pitch+shift;
}
function registerPitches(classes:readonly number[],lo:number,hi:number,center:number):number[]{
 return Array.from({length:Math.max(0,hi-lo+1)},(_,i)=>lo+i).filter(x=>classes.includes(pc(x))).sort((a,b)=>Math.abs(a-center)-Math.abs(b-center)||a-b);
}
function localHarmony(input:GuitarMeasureInput,beat:number){return [...input.harmony].reverse().find(x=>x.beat<=beat+eps);}
function harmonyEnd(input:GuitarMeasureInput,beat:number,h:Harmony){
 return input.harmony.find(x=>x.beat>beat+eps&&x.symbol!==h.symbol)?.beat??input.beats;
}
function fingeringFor(pitch:number,difficulty:Difficulty,previous?:{stringMidi?:number;fret?:number}){
 const positions=rankGuitarFingerings([{pitch}],{difficulty,limit:6}).shapes;
 if(!positions.length)return undefined;
 if(!previous)return positions[0].positions[0];
 return [...positions].sort((a,b)=>positionCost(a.positions[0],previous)-positionCost(b.positions[0],previous)||a.cost-b.cost)[0].positions[0];
}
function positionCost(position:Position,previous:{stringMidi?:number;fret?:number}){
 return (previous.fret===undefined?position.fret:Math.abs(previous.fret-position.fret))*.6+(previous.stringMidi===undefined?0:Math.abs(previous.stringMidi-position.stringMidi)*.1);
}
function compatiblePulses(input:GuitarMeasureInput,pattern:GuitarPattern):Pulse[]{
 const source=guitarPulses(pattern,input.beats,input.difficulty),bassRole=input.role==='bass';
 if(bassRole&&input.lane.bass==='none')return [];
 if(!bassRole&&input.lane.chords==='none')return [];
 const pulses=source.filter(p=>p.beat>=(input.firstBeat??0)-eps&&p.beat<input.beats-eps);
 if(bassRole){
  if(input.lane.bass==='answer'){
   const replies=pulses.length===1?[{...pulses[0],beat:pulses[0].beat+.5}]:pulses.filter((_,i)=>i%2===1);
   return replies.filter(p=>p.beat<input.beats).map(p=>({...p,kind:'bass' as const,accent:false,gate:.57,tone:2}));
  }
  return pulses.filter(p=>p.kind!=='stroke'&&p.kind!=='pick').map(p=>({...p,kind:p.kind==='approach'?'approach' as const:'bass' as const}));
 }
 if(input.lane.chords==='answer'){
  // Subordinate chord/answer lane off the main pulses, not the same strum in
  // another octave. A singer gets an even sparser arpeggiated answer.
  const alternate=[...new Set(pulses.map(p=>p.beat+.5).filter(b=>b<input.beats&&!pulses.some(p=>Math.abs(p.beat-b)<eps)))];
  const candidates=alternate.length?alternate:pulses.map(p=>p.beat+.25).filter(b=>b<input.beats);
  return candidates.filter((_,i)=>i%(input.lane.singer||input.difficulty==='easy'?2:1)===0)
   .map((b,i)=>input.lane.singer?pick(b,i,.68):stroke(b,false,.49,'up'));
 }
 return pulses.map(p=>p.kind==='both'&&input.lane.bass!=='main'?{...p,kind:'stroke' as const}
  :p.kind==='bass'&&input.lane.bass!=='main'?{...p,kind:'pick' as const,accent:false}:p);
}
/** Fretboard unisons are possible, but duplicate same-onset rows make a
 * generated chord ambiguous to the shared score editor. Reserve them for
 * deliberately authored fingering; keep the solver's first physical string. */
function distinctPitches(positions:readonly Position[]):Position[]{
 const found=new Set<number>();
 return positions.filter(pos=>{if(found.has(pos.pitch))return false;found.add(pos.pitch);return true;});
}
function rootTone(h:Harmony,tone:number|undefined){return h.bass??h.pitchClasses[tone??0]??h.pitchClasses[0];}
function shapeFor(input:GuitarMeasureInput,h:Harmony,cache:GuitarShapeCache,wantBass:boolean,center:number,maxNotes:number,top?:number,bassTone?:number){
 const shift=input.transpose??0,classes=[...new Set([...h.pitchClasses.map(c=>pc(c+shift)),...(top===undefined?[]:[pc(top)])])];
 const root=pc(h.pitchClasses[0]+shift),quality=pc((h.qualityTone??h.pitchClasses[1]??h.pitchClasses[0])+shift);
 const bassPc=wantBass?pc((bassTone??h.bass??h.pitchClasses[0])+shift):undefined;
 const hard=classes.length>2&&(top===undefined||quality!==pc(top))?[quality]:[];
 // Saturation is deliberate: guitar grades trade extra notes for comfortable
 // shapes. Dense chords can omit the fifth; a slash bass stays in the bottom.
 const min=wantBass?40:input.lane.chords==='answer'?60:54;
 const max=top??(input.lane.chords==='answer'?78:74);
 if(min>=max)return undefined;
 const cacheKey=[classes.join(','),root,quality,bassPc,top,min,max,maxNotes,input.difficulty].join(':');
 let shapes=cache.get(cacheKey);
 if(!shapes){
  shapes=solveGuitarVoicing({pitchClasses:classes,rootPitchClass:root,bassPitchClass:bassPc,requiredPitchClasses:hard,
   minNotes:2,maxNotes,minPitch:min,maxPitch:max,topPitch:top,difficulty:input.difficulty,limit:12}).shapes;
  if(!shapes.length&&hard.length)shapes=solveGuitarVoicing({pitchClasses:classes,rootPitchClass:root,bassPitchClass:bassPc,requiredPitchClasses:[],
   minNotes:2,maxNotes,minPitch:min,maxPitch:max,topPitch:top,difficulty:input.difficulty,limit:10}).shapes;
  if(cache.size>=1024)cache.clear();
  cache.set(cacheKey,shapes);
 }
 const scoreShape=(shape:Shape)=>{
  const pitches=shape.positions.map(p=>p.pitch),minPitch=Math.min(...pitches);
  const densityPenalty=(maxNotes-pitches.length)*2.3;
  const centerDistance=Math.abs(pitches.reduce((s,x)=>s+x,0)/pitches.length-center)*.33;
  return shape.cost+centerDistance+densityPenalty+(pitches.length-new Set(pitches).size)*3+(wantBass?Math.max(0,minPitch-53)*1.4:0);
 };
 return [...shapes].sort((a,b)=>scoreShape(a)-scoreShape(b))[0];
}
/** Purpose-built conservative nylon-string sketch. Chord shapes are verified by
 * the shared fret solver. Sequential attacks are released before incompatible
 * changes or new shapes; no invented unplayable fretboard cluster is emitted. */
export function arrangeGuitarMeasure(input:GuitarMeasureInput,cache:GuitarShapeCache=new Map()):Note[]{
 const out:Note[]=[],shift=input.transpose??0,first=input.firstBeat??0;
 if(input.role==='rest'||!(input.beats>first))return out;
 let previous={stringMidi:input.previousString,fret:input.previousFret};
 const add=(pos:Position,beat:number,duration:number,gate:number,velocity:number,accent=false,stroke?:'up'|'down',voice?:string,handPosition?:number)=>{
  if(beat<first-eps||beat>=input.beats-eps||duration<.0625-eps||!Number.isInteger(pos.pitch-shift)||pos.pitch-shift<0||pos.pitch-shift>127)return;
  const letRing=gate>=.82;
  out.push({pitch:pos.pitch-shift,start:roundBeat(beat),duration:roundBeat(Math.min(duration,input.beats-beat)),gate,velocity:Math.round(velocity+(input.styleLift??0)),accent,
   source:'generated',stringMidi:pos.stringMidi,guitarFret:pos.fret,...(pos.finger!==undefined?{finger:pos.finger}:{}),
   ...(pos.fret?{handPosition:String(handPosition??Math.max(1,pos.fret-Number(pos.finger)+1))}:{}),...(voice?{xmlVoice:voice}:{}),
   guitarTechnique:letRing?'let-ring':gate<.57?'damp':'pluck',
   ...(stroke?{guitarStroke:stroke}: {guitarRightFinger:pos.stringNumber>=4?'p':pos.stringNumber===3?'i':pos.stringNumber===2?'m':'a'})});
  previous={stringMidi:pos.stringMidi,fret:pos.fret};
 };
 const single=(pitches:readonly number[],beat:number,duration:number,gate:number,velocity:number,accent=false)=>{
  for(const p of pitches){
   const position=fingeringFor(p,input.difficulty,previous);
   if(!position)continue;
   add(position,beat,duration,gate,velocity,accent);
   return true;
  }
  return false;
 };
 const melody=(source:readonly Lead[])=>source.filter(n=>Number.isFinite(n.start)&&n.start>=first-eps&&n.start<input.beats-eps&&n.duration>eps)
  .sort((a,b)=>a.start-b.start||b.pitch-a.pitch).filter((n,i,a)=>i===0||n.start-a[i-1].start>eps);
 const reference=melody(input.accompanimentLead??input.melody);
 const pattern=input.pattern??guitarMeasurePattern(input);
 if(input.role==='melody'||input.role==='variation'||input.role==='harmony'){
  const harmonyRole=input.role==='harmony'||input.lane.response;
  const lead=harmonyRole?reference:melody(input.melody);
  if(!lead.length){
   if(input.role==='harmony'&&input.harmony.length)return arrangeGuitarMeasure({...input,role:'chords',lane:{...input.lane,chords:'answer',bass:'none'}},cache);
   return out;
  }
  let priorCounter:{lead:number;pitch:number}|undefined;
  for(const [index,n] of lead.entries()){
   const duration=Math.min(n.duration,(lead[index+1]?.start??input.beats)-n.start);
   if(duration<.0625)continue;
   const pitch=playableMidi(n.pitch+shift),h=localHarmony(input,n.start);
   if(pitch===undefined)continue;
   if(harmonyRole){
    if(!h||input.lane.response&&index%2!==input.lane.part%2)continue;
    const max=Math.min(77,pitch-3),min=52;if(max<min)continue;
    const leadTones=h.pitchClasses.map(c=>pc(c+shift));
    const target=pitch-(input.lane.part%2?5:4);
    const choices=registerPitches(leadTones,min,max,target).filter(p=>pc(p)!==pc(pitch));
    if(priorCounter){
     const before=priorCounter,direction=Math.sign(pitch-before.lead);
     // Prefer a nearby common tone or contrary motion rather than simply
     // paralleling the lead. Never force a leap to manufacture counterpoint.
     const cost=(p:number)=>Math.abs(p-target)+Math.abs(p-before.pitch)*.28+((p-before.pitch)*direction>0?1.25:0);
     choices.sort((a,b)=>cost(a)-cost(b)||a-b);
    }
    if(single(choices,n.start,Math.min(duration,harmonyEnd(input,n.start,h)-n.start),.77,65))
     priorCounter={lead:pitch,pitch:out[out.length-1].pitch+shift};
    continue;
   }
   if(input.role==='variation'&&input.difficulty!=='easy'&&duration>=1&&h){
    const split=Math.min(duration-.25,Math.max(.5,Math.floor(duration*2)/4));
    const later=localHarmony(input,n.start+split)??h;
    const tones=registerPitches(later.pitchClasses.map(c=>pc(c+shift)),48,83,pitch+(input.bar%2?2:-2)).filter(p=>p!==pitch&&Math.abs(p-pitch)<=5);
    if(tones.length){single([pitch],n.start,split,.92,83,index===0);single(tones,n.start+split,duration-split,.81,71);continue;}
   }
   const mixed=input.lane.solo&&input.lane.bass==='main'&&h&&Math.abs(n.start-Math.round(n.start))<eps&&Math.round(n.start)%2===0&&pitch>=55;
   const heldDuration=h?Math.min(duration,harmonyEnd(input,n.start,h)-n.start):duration;
   const shape=mixed?shapeFor(input,h,cache,true,56,input.difficulty==='easy'?2:input.difficulty==='intermediate'?3:4,pitch):undefined;
   if(shape&&shape.positions.some(x=>x.pitch===pitch)){
    const positions=distinctPitches(shape.positions).sort((a,b)=>a.pitch-b.pitch);
    for(const pos of positions){const top=pos.pitch===pitch;
     add(pos,n.start,top?duration:heldDuration,top?.94:.77,top?85:pos===positions[0]?72:62,top&&index===0,undefined,top?'1':'2',shape.handPosition);
    }
   }else single([pitch],n.start,duration,.94,84,index===0);
  }
  return out.sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
 }
 if(!input.harmony.length)return out;
 let pulses=compatiblePulses(input,pattern);
 if(input.role==='fill'&&reference.length){
  // Put replies in modeled gaps in the principal line, rather than overlaying
  // a bright guitar with every legato syllable.
  const occupied=(beat:number)=>reference.some(n=>n.start<=beat+eps&&n.start+n.duration>beat+eps);
  const candidates=pulses.filter(p=>!occupied(p.beat));
  pulses=candidates.map((p,i)=>({...p,kind:'pick',tone:i%3,accent:false,gate:.76}));
  if(!pulses.length&&input.lane.chords!=='none'){
   const spots=Array.from({length:input.beats*2},(_,i)=>i/2).filter(b=>b>=first&&!occupied(b));
   pulses=spots.slice(-2).map((b,i)=>pick(b,i+1,.72));
  }
 }
 // A pickup is not an excuse to synthesize a concealed full measure.
 if(!pulses.length&&first>0&&input.role==='chords'&&input.lane.chords==='primary'&&first<input.beats)pulses=[stroke(first,true,.63)];
 for(const [i,p] of pulses.entries()){
  const h=localHarmony(input,p.beat);if(!h)continue;
  const nextBeat=pulses[i+1]?.beat??input.beats;
  const nextLead=input.role==='fill'?reference.find(n=>n.start>p.beat+eps)?.start??nextBeat:nextBeat;
  const duration=Math.min(nextBeat,nextLead,harmonyEnd(input,p.beat,h))-p.beat;
  if(duration<.0625)continue;
  if(p.kind==='approach'||p.kind==='bass'){
   if(input.lane.bass==='none')continue;
   const upperBass=input.lane.bass==='answer',lo=upperBass?50:40,hi=upperBass?59:55;
   if(p.kind==='approach'&&input.nextHarmony){
    const targets=registerPitches([pc(rootTone(input.nextHarmony,0)+shift)],40,hi,lo+4);
    const approachPitch=targets.flatMap(target=>[target-(input.beats-p.beat>=.5?2:1),target+1]).filter(x=>x>=lo&&x<=hi);
    if(single(approachPitch,p.beat,duration,p.gate,67))continue;
   }
   single(registerPitches([pc(rootTone(h,p.tone)+shift)],lo,hi,upperBass?52:45),p.beat,duration,p.gate,p.accent?83:70,p.accent);
   continue;
  }
  const cap=input.lane.singer||input.lane.chords==='answer'?2:input.difficulty==='easy'?2:input.difficulty==='intermediate'?3:4;
  const shape=shapeFor(input,h,cache,p.kind==='both',p.kind==='both'?53:input.lane.chords==='answer'?68:62,cap,undefined,p.kind==='both'?rootTone(h,p.tone):undefined);
  const pos=shape?.positions;
  const v=input.lane.singer?61:input.lane.chords==='answer'?65:p.accent?82:73;
  if(!pos?.length){
   const tone=p.kind==='both'?rootTone(h,p.tone):h.qualityTone??h.pitchClasses[1]??h.pitchClasses[0];
   single(registerPitches([pc(tone+shift)],p.kind==='both'?40:55,p.kind==='both'?55:76,p.kind==='both'?46:65),p.beat,duration,p.gate,v,p.accent);
   continue;
  }
  const sorted=distinctPitches(pos).sort((a,b)=>a.pitch-b.pitch);
  if(p.kind==='pick'){add(sorted[(p.tone??0)%sorted.length],p.beat,duration,p.gate,v,p.accent,undefined,undefined,shape?.handPosition);continue;}
  for(const note of sorted)add(note,p.beat,duration,p.gate,v,p.accent,p.stroke,undefined,shape?.handPosition);
 }
 return out.sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
}
