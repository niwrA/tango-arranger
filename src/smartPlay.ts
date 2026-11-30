import {instrumentFamily,instrumentRange,openingPickupBeats,parseChordSequence,sectionKey,type Instrument,type Project} from './music';
import {assignBandoneonButtons,type PhysicalBandoneonLayout,type BellowsDirection} from './bandoneonLayout';
import {authoritativeBandoneonLayoutForPart} from './bandoneon';
import {pitchClass,scalePitchClasses,smartHarmonyAt} from './smartHarmony';
import {guitarHarmonyGrip} from './smartGuitarInput';
import {GUITAR_STANDARD_TUNING,guitarPitchAtFret} from './guitarFretboard';
import {planRecordedGuitarCompas,recordGuitarCompasOptions,type RecordGuitarCompas} from './guitarCompasCapture';
import {orchestraStyleRhythmForMeasure,rhythmSlots,type RhythmSlot} from './rhythmEditor';
import type {InstrumentCaptureEvent} from './instrumentCaptureTiming';

export type SmartPattern='style'|'marcato'|'sincopa'|'milonga'|'vals'|'three-three-two'|'walking';
export type SmartHighlight='chromatic'|'chord'|'scale'|'restrict-chord'|'restrict-scale';
export type SmartPadKind='root'|'third'|'fifth'|'bass'|'approach'|'chord'|'double';
export type SmartTone=Omit<InstrumentCaptureEvent,'startBeat'|'durationBeats'>;
export type SmartPad={label:string;kind:SmartPadKind;tones:SmartTone[]};
export type SmartPlayConfig={mode:'manual'|'pattern';intent:'play'|'record';pattern:SmartPattern;highlight:SmartHighlight;expression:number};
export const defaultSmartPlay=():SmartPlayConfig=>({mode:'manual',intent:'play',pattern:'style',highlight:'chord',expression:84});
const near=(pitches:number[],center:number)=>[...pitches].sort((a,b)=>Math.abs(a-center)-Math.abs(b-center)||a-b);
function notesInRange(range:[number,number],pc:number){
 const out:number[]=[];
 for(let n=range[0];n<=range[1];n++)if(pitchClass(n)===pc)out.push(n);
 return out;
}
function nearest(range:[number,number],pc:number,center:number){
 return near(notesInRange(range,pc),center)[0];
}
export function smartPatterns(beats:number):{value:SmartPattern;label:string}[]{
 if(![2,3,4].includes(beats))return [];
 return [{value:'style',label:'Orchestra style'},{value:'marcato',label:'Marcato'},
  {value:'walking',label:'Walking'},...(beats===3?[{value:'vals' as const,label:'Vals'}]:
   [{value:'sincopa' as const,label:'Síncopa'},{value:'milonga' as const,label:'Milonga'}]),
  ...(beats===4?[{value:'three-three-two' as const,label:'3–3–2'}]:[])];
}
function bandoTone(layout:PhysicalBandoneonLayout,pc:number,center:number,direction:BellowsDirection):SmartTone|undefined{
 const buttons=layout.buttons.filter(b=>pitchClass(b[direction])===pc);
 const ordered=[...buttons].sort((a,b)=>Math.abs(a[direction]-center)-Math.abs(b[direction]-center)||a.id.localeCompare(b.id));
 const button=ordered[0];
 return button?{pitch:button[direction],staffOverride:button.hand==='right'?1:2,bandoneonButtonId:button.id,bellowsDirection:direction}:undefined;
}
export function smartPads(p:Project,part:Instrument,bar:number,beat:number,highlight:SmartHighlight,direction:BellowsDirection='pull'):SmartPad[]{
 const family=instrumentFamily(part),range=instrumentRange(part,p);
 const h=smartHarmonyAt(p,bar,beat),shift=p.transposeSemitones??0;
 const [a,b]=range,center=family==='Contrabass'?a+9:family==='Violin'?Math.min(b,a+13):family==='Guitar'?a+12:Math.max(a,Math.min(b,62));
 const layout=family==='Bandoneon'?authoritativeBandoneonLayoutForPart(p,part):null;
 const open=family==='Violin'?[55,62,69,76]:family==='Contrabass'?[28,33,38,43]:null;
 const single=(pc:number,target=center):SmartTone|undefined=>{
  if(layout)return bandoTone(layout,pc,target,direction);
  if(family==='Bandoneon')return; // A chart must supply real physical buttons.
  const pitch=nearest(range,pc,target);
  if(pitch===undefined)return;
  if(open){
   const stringMidi=[...open].reverse().find(s=>pitch>=s&&pitch-s<=12);
   return stringMidi===undefined?undefined:{pitch,stringMidi,technique:'arco'};
  }
  if(family==='Guitar'){
   for(const stringMidi of [...GUITAR_STANDARD_TUNING].reverse()){
    if(pitch>=stringMidi&&pitch-stringMidi<=12)return {pitch,stringMidi,guitarFret:pitch-stringMidi,guitarTechnique:'pluck',guitarAttack:'finger'};
   }
   return;
  }
  return {pitch};
 };
 const out:SmartPad[]=[];
 const add=(label:string,kind:SmartPadKind,tone?:SmartTone)=>{if(tone)out.push({label,kind,tones:[tone]});};
 const mode=highlight.replace('restrict-','');
 const barInfo=p.bars[bar],scale=barInfo?scalePitchClasses(sectionKey(p,barInfo.section),shift):[];
 if(mode==='scale'||mode==='chromatic'){
  const classes=mode==='scale'?scale:Array.from({length:12},(_,i)=>i);
  for(const pc of classes)add(mode==='scale'?'Scale':'Pitch','root',single(pc));
  return out;
 }
 if(!h)return [];
 const [root,third,fifth]=h.pitchClasses;
 add('Root','root',single(root));add('Third / sus','third',single(third));add('Fifth','fifth',single(fifth));
 if(h.bass!==undefined||family==='Contrabass')add(h.bass===undefined?'Bass':'Slash bass','bass',single(h.bass??root,a+4));
 if(family==='Contrabass'&&!highlight.startsWith('restrict'))add('Approach','approach',single(pitchClass((h.bass??root)-1),a+8));
 if(family==='Violin'){
  const candidates:Array<{cost:number;tones:SmartTone[]}>=[];
  for(let i=0;i<3;i++)for(const lower of h.pitchClasses)for(const upper of h.pitchClasses){
   if(lower===upper)continue;
   for(const l of notesInRange(range,lower).filter(x=>x>=open![i]&&x<=open![i]+7))
    for(const u of notesInRange(range,upper).filter(x=>x>l&&x>=open![i+1]&&x<=open![i+1]+7))
     candidates.push({cost:Math.abs((l+u)/2-center)+Math.abs(u-open![i+1]-(l-open![i])),
      tones:[{pitch:l,technique:'arco',stringMidi:open![i]},{pitch:u,technique:'arco',stringMidi:open![i+1]}]});
  }
  candidates.sort((a,b)=>a.cost-b.cost);
  if(candidates[0])out.push({label:'Double stop',kind:'double',tones:candidates[0].tones});
 }else if(layout){
  const low=layout.buttons.filter(b=>b.hand==='left'&&pitchClass(b[direction])===(h.bass??root)).sort((a,b)=>Math.abs(a[direction]-(range[0]+7))-Math.abs(b[direction]-(range[0]+7)))[0];
  const desired=low?h.pitchClasses.slice(0,3).map(pc=>{
   const b=layout.buttons.filter(b=>b.hand==='right'&&b[direction]>low[direction]&&pitchClass(b[direction])===pc)
    .sort((a,b)=>Math.abs(a[direction]-center)-Math.abs(b[direction]-center))[0];
   return b?{pitch:b[direction],hand:'right' as const}:undefined;
  }):[];
  if(low&&desired.length===3&&desired.every(Boolean)){
   const assigned=assignBandoneonButtons(layout,[{pitch:low[direction],hand:'left'},...desired.map(n=>n!)],direction);
   if(assigned)out.push({label:'Physical chord',kind:'chord',tones:assigned.map(button=>({pitch:button[direction],bellowsDirection:direction,
    bandoneonButtonId:button.id,staffOverride:button.hand==='right'?1:2}))});
  }
 }else if(family==='Guitar'){
  const grip=guitarHarmonyGrip(h,undefined,p.instrumentSettings?.[part]?.difficulty??p.difficulty??'intermediate');
  if(grip)out.push({label:'Fretted chord',kind:'chord',tones:grip.flatMap((fret,i)=>{
   if(fret===null)return [];
   const stringMidi=GUITAR_STANDARD_TUNING[i],pitch=guitarPitchAtFret(stringMidi,fret);
   return pitch===undefined?[]:[{pitch,stringMidi,guitarFret:fret,guitarAttack:'finger' as const,guitarTechnique:'pluck' as const}];
  })});
 }else if(family==='Piano'){
  const bass=nearest(range,h.bass??root,Math.max(a,48));
  if(bass!==undefined){
   const upper:[number,number]=[Math.max(a,bass+3,53),b];
   const tones=h.pitchClasses.slice(0,4).flatMap(pc=>{const pitch=nearest(upper,pc,Math.max(upper[0],62));return pitch===undefined?[]:[{pitch}];});
   out.push({label:'Piano chord',kind:'chord',tones:[{pitch:bass,staffOverride:2},...tones.map(n=>({...n,staffOverride:1 as const}))]});
  }
 }
 return out;
}

export function smartPitchAllowed(p:Project,bar:number,beat:number,mode:SmartHighlight,pitch:number){
 if(!mode.startsWith('restrict'))return true;
 const row=p.bars[bar];
 const h=smartHarmonyAt(p,bar,beat),pc=pitchClass(pitch);
 if(mode==='restrict-chord')return !h||h.pitchClasses.includes(pc)||h.bass===pc;
 const classes=row?scalePitchClasses(sectionKey(p,row.section),p.transposeSemitones??0):[];
 return !classes.length||classes.includes(pc);
}
function patternSlots(p:Project,part:Instrument,bar:number,pattern:SmartPattern):RhythmSlot[]{
 const b=p.beats;
 if(!smartPatterns(b).some(x=>x.value===pattern))return [];
 if(pattern==='vals'||pattern==='walking')return Array.from({length:b},(_,beat)=>({beat,duration:1,accent:beat===0}));
 if(pattern==='marcato'&&b!==4)return Array.from({length:b},(_,beat)=>({beat,duration:1,accent:beat===0}));
 const preset=pattern==='style'?orchestraStyleRhythmForMeasure(p,bar):pattern==='marcato'?'marcato_four':
  pattern==='sincopa'?'syncopa':pattern==='milonga'?'habanera':'tres_tres_dos';
 return rhythmSlots(preset,b,part,p.profile);
}

export function planSmartBar(p:Project,part:Instrument,bar:number,pattern:SmartPattern,expression=84,direction:BellowsDirection='pull'):InstrumentCaptureEvent[]{
 const family=instrumentFamily(part),beats=p.beats,shift=p.transposeSemitones??0;
 if(!p.bars[bar]||!smartPatterns(beats).some(x=>x.value===pattern))return [];
 const level=p.instrumentSettings?.[part]?.difficulty??p.difficulty;
 const first=bar===0?beats-(openingPickupBeats(p)||beats):0;
 const guitar:RecordGuitarCompas|undefined=pattern==='style'||pattern==='marcato'?beats===3?'vals':beats===2?'marcato-two':'marcato-four':
  pattern==='walking'?undefined:pattern;
 if(family==='Guitar'&&guitar&&recordGuitarCompasOptions(beats).some(([id])=>id===guitar)){
  try{
   let source=p;
   const next=p.bars[bar+1];
   if(next)try{parseChordSequence(next.chord,beats);}catch{
    const bars=[...p.bars];bars[bar+1]={...next,chord:''};source={...p,bars};
   }
   const runs=planRecordedGuitarCompas(source,part,bar,guitar,1);
   return runs.map(({raw})=>({...raw,velocity:Math.min(127,Math.max(1,(raw.velocity??84)+expression-84))}));
  }catch{/* A no-chord slot is silent; resolve the remaining slots below. */}
 }
 return patternSlots(p,part,bar,pattern).flatMap((slot,index)=>{
  if(slot.beat<first-1e-7)return [];
  const harmony=smartHarmonyAt(p,bar,slot.beat);
  if(!harmony)return [];
  const pads=smartPads(p,part,bar,slot.beat,'chord',direction);
  const root=pads.find(x=>x.kind==='bass')??pads.find(x=>x.kind==='root');
  const order:SmartPadKind[]=pattern==='walking'?['bass','third','fifth','approach']:pattern==='vals'?['bass','third','fifth']:['root','fifth','third','fifth'];
  let variant=pads.find(x=>x.kind===order[index%order.length])??root;
  if(family==='Contrabass'&&pattern==='walking'&&slot.beat===beats-1){
   const next=smartHarmonyAt(p,bar+1,0),range=instrumentRange(part,p);
   const pitch=next?nearest(range,pitchClass((next.bass??next.pitchClasses[0])-1),range[0]+8):undefined;
   const stringMidi=pitch===undefined?undefined:[43,38,33,28].find(s=>pitch>=s&&pitch-s<=12);
   if(pitch!==undefined&&stringMidi!==undefined)variant={label:'Approach next chord',kind:'approach',tones:[{pitch,stringMidi,technique:'arco'}]};
  }
  const harmonyPad=pads.find(x=>x.kind==='chord'||x.kind==='double');
  const pad=family==='Contrabass'?(index===0?root:variant):pattern==='walking'||level==='easy'?variant:harmonyPad??variant;
  if(!pad)return [];
  const durationBeats=Math.min(Math.max(.08,slot.duration*(slot.accent?.62:.82)),harmony.through-slot.beat,beats-slot.beat);
  if(durationBeats<=0)return [];
  return pad.tones.map(n=>({...n,pitch:n.pitch-shift,startBeat:slot.beat,durationBeats,accent:slot.accent,
   velocity:Math.max(1,Math.min(127,expression+(slot.accent?11:-6)))}));
 });
}
