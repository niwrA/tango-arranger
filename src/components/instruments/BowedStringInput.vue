<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,watch} from 'vue';
import ViolinChordInput from './ViolinChordInput.vue';
import {fingerboardMidi,fingerboardStrings,visibleFingerboardFrets} from '../../stringFingerboard';
import {bowedBassTargets,bowedChordPair} from '../../bowedHarmony';
import {pitchClass,type SmartHarmony} from '../../smartHarmony';
import {BOW_REST_GAIN,BOW_START_GAIN,bowStrokeGain,bowStrokePressure} from '../../bowStrokeInput';
import {midiName} from '../../music';
import {bowTremoloRate,BOW_TREMOLO_DEFAULT,bowVibratoDepth,bowVibratoRate,BOW_VIBRATO_DEFAULT,BOW_VIBRATO_DEFAULT_DEPTH,classifyViolinCapture,fingerboardPitchAt,fingerVibratoBand,trackBowFingerRock,type BowFingerRock,type FingerboardPitchMarker,type ViolinCaptureMode,type ViolinCaptureSample} from '../../violinCapture';
import type {InstrumentPracticeCue} from '../../interactiveInstrument';
import type {BowedSampleRequest} from '../../localBowedSamples';
import type {RecordSurfaceAttack,RecordSurfaceRelease} from '../../recordInstrumentEvents';

const props=defineProps<{instrument:string;range:[number,number];compact?:boolean;disabled?:boolean;practice?:InstrumentPracticeCue;chords?:readonly SmartHarmony[];currentChord?:string}>();
const emit=defineEmits<{attack:[event:RecordSurfaceAttack];release:[event:RecordSurfaceRelease];expression:[value:number,at:number];pitch:[id:string,pitch:number];legato:[id:string,at:number,pitch:number,gesture?:RecordSurfaceRelease['stringGesture']];vibrato:[id:string,at:number,rate:number,depth:number,centerCents?:number];tremolo:[id:string,at:number,rate:number];'sample-hints':[value:BowedSampleRequest[]]}>();
type Direction='up'|'down';
type Style='arco'|'pizzicato'|'marcato'|'tremolo';
type Position={stringMidi:number;pitch:number};
type FingerMotion={markers:FingerboardPitchMarker[];anchorX:number;width:number;gliding:boolean;leftStep:number;rightStep:number};
type FingerContact={id:number;stringMidi:number;pitch:number;x:number;motion?:FingerMotion};
type InputVoice=Position&{id:string;style:Style;gesture:ViolinCaptureMode;samples:ViolinCaptureSample[];finger?:FingerMotion;livePitch?:number;continuousPitch?:number;rock?:BowFingerRock;rockTimer?:ReturnType<typeof setTimeout>;vibrating?:boolean;stacked?:boolean};
const strings=computed(()=>fingerboardStrings(props.instrument));
const bass=computed(()=>props.instrument.startsWith('Contrabass'));
const panel=ref<HTMLElement|null>(null),panelWidth=ref(850);
const stringSpanChoices=[0,5,10,15] as const;
const spanPreference='tango:violin-fingerboard-extra-positions';
function initialSpan(){
 try{const saved=Number(localStorage.getItem(spanPreference));return stringSpanChoices.find(n=>n===saved)??0;}
 catch{return 0;}
}
const extraPositions=ref<number>(initialSpan());
const standardWidth=computed(()=>Math.max(4,Math.min(props.compact?7:10,Math.floor((panelWidth.value-35)/45))));
const expanded=computed(()=>!bass.value&&extraPositions.value>0);
const width=computed(()=>Math.min(25,standardWidth.value+(expanded.value?extraPositions.value:0)));
let panelObserver:ResizeObserver|undefined;
const first=ref(0);
const lastFirst=computed(()=>Math.max(0,(expanded.value?25:26)-width.value));
const rangeFirst=computed(()=>Math.min(first.value,lastFirst.value));
const frets=computed(()=>rangeFirst.value?
 [0,...visibleFingerboardFrets(rangeFirst.value,width.value-(expanded.value?0:1))]:visibleFingerboardFrets(0,width.value));
const compactPositionLabels=computed(()=>expanded.value&&(panelWidth.value-32)/frets.value.length<23);
const rangeBusy=computed(()=>!!props.disabled||bowHeld.value||fingerNotes.value.length>0||sounding.value.length>0);
function setStringSpan(event:Event){
 if(rangeBusy.value)return;
 const extra=Number((event.target as HTMLSelectElement).value);
 if(!stringSpanChoices.some(n=>n===extra))return;
 first.value=rangeFirst.value;extraPositions.value=extra;first.value=rangeFirst.value;
 try{localStorage.setItem(spanPreference,String(extra));}catch{/* The setting still works for this view. */}
}
function pagePositions(direction:number){
 first.value=Math.max(0,Math.min(lastFirst.value,rangeFirst.value+direction*(width.value-1)));
}
function positionLabel(pitch:number){
 const name=midiName(pitch);
 return compactPositionLabels.value?name.replace(/-?\d+$/,'').replace('#','♯'):name;
}
const style=ref<Style>('arco'),gesture=ref<ViolinCaptureMode>('notes');
const direction=ref<Direction>('down'),rearticulate=ref(true),force=ref(1);
const gesturesEnabled=ref(false),vibratoSpeed=ref(BOW_VIBRATO_DEFAULT),vibratoDepth=ref(BOW_VIBRATO_DEFAULT_DEPTH),tremoloSpeed=ref(BOW_TREMOLO_DEFAULT);
type SpeedControl='speed'|'depth'|'tremolo';
const activeSpeed=computed<SpeedControl>(()=>style.value==='tremolo'?'tremolo':'speed');
const shownSpeed=computed(()=>activeSpeed.value==='tremolo'?tremoloSpeed.value:vibratoSpeed.value);
const parameterValue=(kind:SpeedControl)=>kind==='depth'?vibratoDepth:kind==='tremolo'?tremoloSpeed:vibratoSpeed;
const vibratoDrags=new Map<number,{parameter:SpeedControl;x:number;value:number}>();
function startVibrato(e:PointerEvent,parameter:SpeedControl){
 if(e.button!==0||props.disabled||[...vibratoDrags.values()].some(d=>d.parameter===parameter))return;
 vibratoDrags.set(e.pointerId,{parameter,x:e.clientX,value:parameterValue(parameter).value});
 takePointer(e);if(parameter!=='tremolo')changeGesture('vibrato');
}
function slideVibrato(e:PointerEvent){
 const drag=vibratoDrags.get(e.pointerId);
 if(!drag)return;
 const delta=e.clientX-drag.x;
 if(Math.abs(delta)<3)return;
 setVibratoParameter(drag.parameter,drag.value+delta/(drag.parameter==='speed'?21:drag.parameter==='tremolo'?6:1.75),at(e));
}
function setVibratoParameter(parameter:SpeedControl,value:number,now:number){
 const valueRef=parameterValue(parameter);
 const next=parameter==='depth'?bowVibratoDepth(value):parameter==='tremolo'?bowTremoloRate(value):bowVibratoRate(value);
 if(next===valueRef.value)return;
 valueRef.value=next;
 for(const v of [...pointerVoices.values(),...bowVoices.values()]){
  if(parameter==='tremolo'){if(v.style==='tremolo')emit('tremolo',v.id,now,next);continue;}
  if(v.style==='pizzicato'||v.gesture!=='vibrato')continue;
  clearRock(v);
  applyVibrato(v,now,vibratoSpeed.value,vibratoDepth.value);
 }
}
function endVibratoDrag(e:PointerEvent){vibratoDrags.delete(e.pointerId);}
function stepVibrato(e:KeyboardEvent,parameter:SpeedControl){
 if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key))return;
 e.preventDefault();
 const sign=e.key==='ArrowRight'||e.key==='ArrowUp'?1:-1;
 const step=parameter==='depth'?2:parameter==='tremolo'?.5:.2;
 setVibratoParameter(parameter,parameterValue(parameter).value+sign*step,at(e));
}
function clearRock(v:InputVoice){
 clearTimeout(v.rockTimer);v.rockTimer=undefined;v.rock=undefined;
}
function applyVibrato(v:InputVoice,now:number,rate:number,cents:number,centerCents?:number){
 if(cents===0&&!v.vibrating)return;
 v.vibrating=cents!==0;emit('vibrato',v.id,now,rate,cents,centerCents);
}
function rockFinger(v:InputVoice,x:number,now:number){
 const motion=v.rock??(v.rock={direction:0,extreme:{x,at:now}});
 const lastTurn=motion.turn;
 const result=trackBowFingerRock(motion,x,now);
 if(!result)return false;
 const finger=v.finger,turn=motion.turn;
 if(finger?.gliding){
  if(!lastTurn||!turn||Math.abs(turn.x-lastTurn.x)>finger.width*.64)return false;
  finger.gliding=false;finger.anchorX=(turn.x+lastTurn.x)/2;
  const base=v.livePitch??v.pitch;
  if(v.continuousPitch!==undefined)v.continuousPitch=base;
 }
 const band=finger&&lastTurn&&turn?fingerVibratoBand(finger.markers,lastTurn.x,turn.x,v.continuousPitch??v.pitch):undefined;
 if(band?.cents===0)return false;
 applyVibrato(v,now,result.hz,band?.cents??result.cents,band?.centerCents);
 clearTimeout(v.rockTimer);
 v.rockTimer=setTimeout(()=>{
  clearRock(v);
  applyVibrato(v,performance.now(),vibratoSpeed.value,v.gesture==='vibrato'&&v.livePitch===undefined?vibratoDepth.value:0);
 },Math.max(260,1450/result.hz));
 return true;
}
const gestureChoices=computed(()=>[
 {id:'slide',label:'Slide'},{id:'vibrato',label:'Vibrato'},
 ...(!bass.value?[{id:'sirena',label:'Sirena'},{id:'latigo',label:'Látigo'}]:[]),
] as {id:ViolinCaptureMode;label:string}[]);
function chooseGesture(next:ViolinCaptureMode){changeGesture(gesture.value===next?'notes':next);}
function changeGesture(next:ViolinCaptureMode){
 gesture.value=next;
 const now=performance.now();
 for(const v of [...pointerVoices.values(),...bowVoices.values()]){
  if(v.style==='pizzicato')continue;
  clearRock(v);v.gesture=next;if(v.finger)v.finger.gliding=false;
  if(next==='vibrato')applyVibrato(v,now,vibratoSpeed.value,vibratoDepth.value);
  else{
   applyVibrato(v,now,vibratoSpeed.value,0);
   const pitch=v.continuousPitch??v.livePitch??v.pitch;
   emit('pitch',v.id,pitch);
   if(v.livePitch===undefined)v.samples=[{pitch,x:v.samples.at(-1)?.x??0,t:now}];
  }
 }
}
const harmonyView=ref(false),selectedChord=ref('');
const chordView=ref(false),chordInput=ref<InstanceType<typeof ViolinChordInput>|null>(null);
const useChordStrips=computed(()=>chordView.value&&!bass.value&&!props.practice&&!!props.chords?.length);
function setViolinView(chords:boolean){
 if(chordView.value===chords)return;
 cancelGestures();chordView.value=chords;
}
const showHarmony=computed(()=>harmonyView.value);
const harmony=computed(()=>props.chords?.find(h=>h.symbol===selectedChord.value)??props.chords?.find(h=>h.symbol===props.currentChord)??props.chords?.[0]);
const doubleStop=computed(()=>showHarmony.value&&harmony.value?bowedChordPair(props.instrument,props.range,harmony.value):[]);
const bassTargets=computed(()=>showHarmony.value&&harmony.value?bowedBassTargets(props.instrument,props.range,harmony.value):[]);
function loadDoubleStop(){
 if(doubleStop.value.length!==2||sounding.value.length)return;
 if(style.value==='pizzicato')style.value='arco';
 selected.value=doubleStop.value.map(p=>({...p}));
 presetStrings=new Set(selected.value.map(p=>p.stringMidi));
}
function highlighted(pitch:number|null){
 if(pitch===null||!showHarmony.value||!harmony.value)return false;
 const pc=pitchClass(pitch);
 return harmony.value.pitchClasses.includes(pc)||harmony.value.bass===pc;
}
const selected=ref<Position[]>([]),sounding=ref<Position[]>([]);
let lastPosition:Position|undefined;
let presetStrings=new Set<number>();
function clearPreset(){
 if(!presetStrings.size)return;
 selected.value=selected.value.filter(p=>!presetStrings.has(p.stringMidi));
 presetStrings.clear();
}
watch(()=>harmony.value?.symbol,clearPreset,{flush:'sync'});
// One voice per string, independently of how many fingers stop it.
const pointerVoices=new Map<number,InputVoice>(),bowVoices=new Map<number,InputVoice>();
const fingerContacts=new Map<number,FingerContact>(),fingerNotes=ref<Position[]>([]);
function highestFinger(stringMidi:number){
 return [...fingerContacts.values()].filter(c=>c.stringMidi===stringMidi).sort((a,b)=>b.pitch-a.pitch)[0];
}
function activeString(stringMidi:number){return pointerVoices.get(stringMidi)??bowVoices.get(stringMidi);}
let pressurePointer:number|undefined;
const bowHeld=ref(false);
let sequence=0,bowPointer:number|undefined,lastMotion:{y:number;anchor:number;at:number}|undefined;
let bowGain=BOW_START_GAIN,bowIdle:ReturnType<typeof setTimeout>|undefined;
function effectivePressure(){
 return bowPointer!==undefined&&bowPointer!==-1?bowStrokePressure(force.value,bowGain):force.value;
}
function sendPressure(now:number){emit('expression',effectivePressure(),now);}
function settleBow(){
 clearTimeout(bowIdle);
 bowIdle=setTimeout(()=>{
  if(bowPointer===undefined||bowPointer===-1)return;
  bowGain=BOW_REST_GAIN;sendPressure(performance.now());
 },155);
}
function at(event:Event){return event.timeStamp>0?event.timeStamp:performance.now();}
function sync(){
 fingerNotes.value=[...fingerContacts.values()].map(({stringMidi,pitch})=>({stringMidi,pitch:Math.round(pitch)}));
 sounding.value=[...pointerVoices.values(),...bowVoices.values()].map(({stringMidi,pitch,livePitch})=>({stringMidi,pitch:livePitch??pitch}));
 if(!sounding.value.length&&gesture.value==='vibrato')gesture.value='notes';
}
function start(position:Position,now:number,x:number):InputVoice{
 const id='bowed-'+(++sequence),v={...position,id,style:style.value,gesture:gesturesEnabled.value?gesture.value:'notes' as ViolinCaptureMode,samples:[{pitch:position.pitch,x,t:now}]};
 emit('attack',{id,at:now,pitch:v.pitch,stringMidi:v.stringMidi,physicalKey:'bowed:'+v.stringMidi,
  velocity:v.style==='marcato'?106:84,technique:v.style==='pizzicato'?'pizzicato':'arco',
  bowExpression:v.style==='pizzicato'?1:effectivePressure(),
  ...(gesturesEnabled.value&&v.style!=='pizzicato'?{bowGestureControlled:true as const}:{}),
  ...(v.style!=='pizzicato'?{bowDirection:direction.value}:{}),
  ...(v.style==='marcato'?{accent:true}:{}),
  ...(v.style==='tremolo'?{bowedTremolo:{strokes:3,mode:'unmeasured',rateHz:tremoloSpeed.value}}:{})});
 if(v.gesture==='vibrato'&&v.style!=='pizzicato')applyVibrato(v,now,vibratoSpeed.value,vibratoDepth.value);
 return v;
}
function readFingerGesture(v:InputVoice){
 return classifyViolinCapture(v.samples,(v.gesture==='notes'||v.gesture==='vibrato')?(v.livePitch===undefined?'notes':'slide'):v.gesture);
}
function end(v:InputVoice,now:number,cancelled=false){
 clearRock(v);
 emit('release',{id:v.id,at:now,cancelled,damped:v.style==='pizzicato',
  ...(!cancelled&&v.style!=='pizzicato'?{stringGesture:readFingerGesture(v)}:{})});
}
function takePointer(e:PointerEvent){try{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);}catch{/* Pointer already ended. */}}
function compatible(stringMidi:number,others:Iterable<number>){
 const index=strings.value.findIndex(s=>s.midi===stringMidi);
 const other=[...others].filter(s=>s!==stringMidi);
 return other.length<2&&other.every(s=>Math.abs(index-strings.value.findIndex(x=>x.midi===s))===1);
}
function stopOnString(v:InputVoice,contact:FingerContact,now:number){
 const pitch=Math.round(contact.pitch);
 const previous=readFingerGesture(v);
 clearRock(v);
 applyVibrato(v,now,vibratoSpeed.value,0);
 v.finger=contact.motion;
 if(v.finger)v.rock={direction:0,extreme:{x:contact.x,at:now}};
 const changed=pitch!==v.pitch||v.livePitch!==undefined;
 if(changed){
  v.pitch=pitch;v.livePitch=undefined;
  v.samples=[{pitch,x:contact.x,t:now}];
  emit('legato',v.id,now,pitch,previous);
 }
 v.continuousPitch=contact.pitch;
 if(!props.practice)lastPosition={pitch,stringMidi:v.stringMidi};
 if(!changed||contact.pitch!==pitch)emit('pitch',v.id,contact.pitch);
 if(bowVoices.get(v.stringMidi)===v){
  presetStrings.delete(v.stringMidi);
  selected.value=selected.value.map(p=>p.stringMidi===v.stringMidi?{...p,pitch}:p);
 }
 sync();
}
function fingerDown(e:PointerEvent,stringMidi:number,pitch:number){
 if(props.disabled||e.button!==0||fingerContacts.has(e.pointerId))return;
 const p={stringMidi,pitch},now=at(e),old=highestFinger(stringMidi),held=activeString(stringMidi);
 const contact:FingerContact={id:e.pointerId,stringMidi,pitch,x:e.clientX,
  ...(gesturesEnabled.value&&style.value!=='pizzicato'?{motion:fingerMotion(e)}:{})};
 if(old){
  if(!held||held.style==='pizzicato')return;
  fingerContacts.set(e.pointerId,contact);takePointer(e);
  held.stacked=true;
  if(highestFinger(stringMidi)===contact)stopOnString(held,contact,now);
  else sync();
  return;
 }
 const voices=bowPointer===undefined?pointerVoices:bowVoices;
 if(!compatible(stringMidi,voices.keys())){
  for(const [string,v] of voices)if(!highestFinger(string)&&string!==stringMidi){voices.delete(string);end(v,now);}
  if(!compatible(stringMidi,voices.keys()))return;
 }
 if(style.value!=='pizzicato'&&!props.practice){lastPosition=p;clearPreset();}
 fingerContacts.set(e.pointerId,contact);
 if(held)stopOnString(held,contact,now);
 else{
  const v=start(p,now,e.clientX);
  if(contact.motion)bindFinger(v,contact,now);
  voices.set(stringMidi,v);
 }
 takePointer(e);sync();
}
function fingerMotion(e:PointerEvent):FingerMotion|undefined{
 const target=e.currentTarget as HTMLElement, row=target.closest('.bowed-row');
 if(!row)return;
 const box=target.getBoundingClientRect();
 const markers=[...row.querySelectorAll<HTMLButtonElement>('.bowed-position:not(:disabled)')].map(button=>{
  const bounds=button.getBoundingClientRect();
  return {x:bounds.left+bounds.width/2,pitch:Number(button.dataset.pitch)};
 });
 const targetIndex=markers.findIndex(n=>n.pitch===Number(target.dataset.pitch));
 // Wherever the contact lands within its own marker, start in tune.
 if(targetIndex>=0){
  const left=markers[targetIndex-1]?.x??-Infinity,right=markers[targetIndex+1]?.x??Infinity;
  markers[targetIndex].x=Math.max(left+1,Math.min(right-1,e.clientX));
 }
 const left=markers[targetIndex-1],right=markers[targetIndex+1];
 return {markers,anchorX:e.clientX,width:box.width,gliding:false,
  leftStep:left?e.clientX-left.x:Infinity,rightStep:right?right.x-e.clientX:Infinity};
}
function bindFinger(v:InputVoice,contact:FingerContact,now:number){
 clearRock(v);v.finger=contact.motion;
 if(v.finger)v.rock={direction:0,extreme:{x:contact.x,at:now}};
}
function cellAt(e:PointerEvent,stringMidi:number){
 const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLButtonElement>('.bowed-position');
 return hit&&!hit.disabled&&Number(hit.dataset.stringMidi)===stringMidi?hit:undefined;
}
function followPitch(v:InputVoice,pitch:number,x:number,now:number){
 if(Math.abs(pitch-(v.continuousPitch??v.pitch))>=.004)v.continuousPitch=pitch;
 // Written pitch and visual guide remain discrete; the sounding voice never
 // uses this rounded value and is not retriggered when a marker is crossed.
 const guide=Math.round(pitch);
 if(guide===(v.livePitch??v.pitch))return;
 v.livePitch=guide;lastPosition={pitch:guide,stringMidi:v.stringMidi};v.samples.push({pitch:guide,x,t:now});
 if(v.samples.length>160)v.samples.splice(1,1);
 if(bowVoices.get(v.stringMidi)===v){
  presetStrings.delete(v.stringMidi);
  selected.value=selected.value.map(p=>p.stringMidi===v.stringMidi?{...p,pitch:guide}:p);
 }
}
function moveFinger(v:InputVoice,e:PointerEvent,floor:number,lifting:boolean){
 const finger=v.finger;if(!finger)return;
 const x=e.clientX,now=at(e),manual=v.gesture==='slide';
 if(!finger.gliding){
  // On a wide phone layout, an entire step may be smaller than the old
  // 14px minimum. Scale the trigger to the available marker spacing.
  const step=x<finger.anchorX?finger.leftStep:finger.rightStep;
  const threshold=manual?1:Math.max(4,Math.min(
   Math.max(14,finger.width*(v.gesture==='vibrato'?.75:.45)),step*.55));
  if(Math.abs(x-finger.anchorX)<threshold){
   if(!manual&&!lifting)rockFinger(v,x,now);
   return;
  }
  if(lifting&&!manual&&(v.vibrating||Math.abs((fingerboardPitchAt(finger.markers,x)??v.pitch)-(v.livePitch??v.pitch))<.5))return;
  clearRock(v);applyVibrato(v,now,vibratoSpeed.value,0);
  finger.gliding=true;
 }
 if(!manual&&!lifting&&rockFinger(v,x,now))return;
 const pitch=fingerboardPitchAt(finger.markers,x);
 if(pitch!==undefined)followPitch(v,Math.max(floor,pitch),x,now);
}
function trace(v:InputVoice,pitch:number,e:PointerEvent){
 const sample={pitch,x:e.clientX,t:at(e)},last=v.samples.at(-1)!;
 if(sample.pitch===last.pitch&&Math.abs(sample.x-last.x)<2&&sample.t-last.t<24)return;
 v.samples.push(sample);
 if(v.gesture==='slide'||v.gesture==='sirena'||v.gesture==='latigo')emit('pitch',v.id,pitch);
 if(v.samples.length>160)v.samples.splice(1,1);
}
function fingerMove(e:PointerEvent,stringMidi:number){
 const c=fingerContacts.get(e.pointerId),v=activeString(stringMidi);
 if(!c||!v||v.style==='pizzicato'||highestFinger(stringMidi)!==c)return;
 if(gesturesEnabled.value&&['notes','vibrato','slide'].includes(v.gesture)){
  const lifting=e.type==='pointerup';
  if(lifting&&e.clientX===c.x)return;
  let floor=-Infinity;
  for(const other of fingerContacts.values())if(other.stringMidi===stringMidi&&other!==c)floor=Math.max(floor,other.pitch);
  const oldPitch=v.continuousPitch??v.pitch,oldGuide=v.livePitch??v.pitch;
  // Retain the full trajectory for gesture recognition, but send only the
  // latest pitch to the audio engine and update the UI once per input event.
  if(!lifting)for(const p of e.getCoalescedEvents?.()??[]){
   if(p.timeStamp<e.timeStamp)moveFinger(v,p,floor,false);
  }
  moveFinger(v,e,floor,lifting);
  c.x=e.clientX;c.pitch=v.continuousPitch??v.pitch;
  if(c.pitch!==oldPitch)emit('pitch',v.id,c.pitch);
  if(!lifting&&(v.livePitch??v.pitch)!==oldGuide)sync();
  return;
 }
 const hit=cellAt(e,stringMidi);
 if(hit)trace(v,Number(hit.dataset.pitch),e);
}
function fingerUp(e:PointerEvent,stringMidi:number){
 const c=fingerContacts.get(e.pointerId);if(!c)return;
 const v=activeString(stringMidi),previous=highestFinger(stringMidi),cancelled=e.type!=='pointerup';
 if(!cancelled)fingerMove(e,stringMidi);
 fingerContacts.delete(e.pointerId);
 const next=highestFinger(stringMidi),now=at(e);
 if(v&&next){
  if(previous===c)stopOnString(v,next,now);
 }else if(v){
  pointerVoices.delete(stringMidi);bowVoices.delete(stringMidi);
  end(v,now,cancelled);
 }
 sync();
}
function fingerKey(e:MouseEvent,stringMidi:number,pitch:number){
 if(e.detail!==0||props.disabled||activeString(stringMidi))return;
 const p={stringMidi,pitch};
 if(style.value!=='pizzicato'&&!props.practice){lastPosition=p;clearPreset();}
 const now=at(e);end(start(p,now,0),now+75);
}
function startBow(now:number,x:number,positions:readonly Position[]){
 for(const p of positions){
  const v=start(p,now,x),finger=highestFinger(p.stringMidi);
  if(finger)bindFinger(v,finger,now);
  bowVoices.set(p.stringMidi,v);
 }
 sync();
}
function beginBow(now:number,x:number){
 // A bow gesture joins an already-sounding touch instead of attacking it twice.
 for(const [string,v] of pointerVoices)bowVoices.set(string,v);
 pointerVoices.clear();
 if(bowVoices.size){sendPressure(now);sync();return;}
 startBow(now,x,selected.value.length?selected.value:lastPosition?[lastPosition]:[]);
}
function releaseBow(now:number,cancelled=false){
 clearTimeout(bowIdle);bowIdle=undefined;bowGain=BOW_START_GAIN;
 // Losing the pad contact is not the same as cancelling the note finger.
 for(const [string,v] of bowVoices){
  if(highestFinger(string))pointerVoices.set(string,v);
  else end(v,now,cancelled);
 }
 bowVoices.clear();bowPointer=undefined;bowHeld.value=false;lastMotion=undefined;
 if(pointerVoices.size)sendPressure(now);sync();
}

function bowDown(e:PointerEvent){
 if(props.disabled||e.button!==0||bowPointer!==undefined||style.value==='pizzicato')return;
 const now=at(e);
 bowPointer=e.pointerId;bowHeld.value=true;bowGain=BOW_START_GAIN;lastMotion={y:e.clientY,anchor:e.clientY,at:now};
 takePointer(e);beginBow(now,e.clientX);settleBow();
}
function bowMove(e:PointerEvent){
 const previous=lastMotion;if(bowPointer!==e.pointerId||!previous)return;
 const now=at(e),delta=e.clientY-previous.y;
 if(Math.abs(delta)<1)return;
 const speed=Math.abs(delta)*1000/Math.max(8,now-previous.at);
 bowGain=Math.round((bowGain*.3+bowStrokeGain(speed)*.7)*100)/100;
 const next:Direction=delta<0?'up':'down';
 if(next!==direction.value&&Math.abs(e.clientY-previous.anchor)>=10){
  direction.value=next;previous.anchor=e.clientY;
  if(rearticulate.value){
   const previous=[...bowVoices.values()];
   for(const v of previous)end(v,now);
   bowVoices.clear();startBow(now,e.clientX,previous.map(v=>({stringMidi:v.stringMidi,pitch:v.livePitch??v.pitch})));
   for(const old of previous){
    const v=bowVoices.get(old.stringMidi);
    if(!v||!highestFinger(old.stringMidi))continue;
    v.stacked=old.stacked;
    v.finger=old.finger;
    if(old.continuousPitch!==undefined)followPitch(v,old.continuousPitch,v.finger?.anchorX??e.clientX,now);
   }
  }
 }else if(next===direction.value)previous.anchor=e.clientY;
 previous.y=e.clientY;previous.at=now;
 sendPressure(now);settleBow();
}
function bowUp(e:PointerEvent){if(bowPointer===e.pointerId)releaseBow(at(e),e.type!=='pointerup');}
function updatePressure(value:number,now:number){
 force.value=Math.min(1.5,Math.max(.35,value));sendPressure(now);
}
function pressureMove(e:PointerEvent){
 if(pressurePointer!==e.pointerId)return;
 const box=(e.currentTarget as HTMLElement).getBoundingClientRect();
 if(!box.width)return;
 const value=.35+1.15*(e.clientX-box.left)/box.width;
 updatePressure(Math.round(value*20)/20,at(e));
}
function pressureDown(e:PointerEvent){
 if(props.disabled||e.button!==0||pressurePointer!==undefined)return;
 pressurePointer=e.pointerId;takePointer(e);pressureMove(e);
}
function pressureUp(e:PointerEvent){if(pressurePointer===e.pointerId)pressurePointer=undefined;}
function bowKey(e:KeyboardEvent,down:boolean){
 if(![' ','Enter'].includes(e.key))return;e.preventDefault();
 if(down){if(e.repeat||bowPointer!==undefined||style.value==='pizzicato'||props.disabled)return;bowPointer=-1;bowHeld.value=true;beginBow(at(e),0);}
 else if(bowPointer===-1)releaseBow(at(e));
}
function finishGestures(cancelled=false){
 chordInput.value?.finishGestures(cancelled);
 const now=performance.now();
 for(const v of pointerVoices.values())end(v,now,cancelled);
 pressurePointer=undefined;vibratoDrags.clear();pointerVoices.clear();fingerContacts.clear();releaseBow(now,cancelled);
}
function cancelGestures(){finishGestures(true);}
watch([style,()=>props.instrument,()=>props.disabled],()=>{cancelGestures();lastPosition=undefined;selected.value=[];presetStrings.clear();},{flush:'sync'});
onMounted(()=>{
 window.addEventListener('blur',cancelGestures);
 if(panel.value&&typeof ResizeObserver!=='undefined'){
  panelObserver=new ResizeObserver(rows=>{const w=rows[0]?.contentRect.width;if(w>0)panelWidth.value=w;});
  panelObserver.observe(panel.value);
 }
});
onBeforeUnmount(()=>{window.removeEventListener('blur',cancelGestures);panelObserver?.disconnect();cancelGestures();});
defineExpose({cancelGestures,finishGestures});
function practicePosition(pitch:number|null,stringMidi:number){
 return !!props.practice&&pitch===props.practice.pitch&&(props.practice.stringMidi===undefined||props.practice.stringMidi===stringMidi);
}
watch([()=>props.practice,width],([cue])=>{
 if(!cue||sounding.value.length)return;
 const possible=strings.value.map(s=>({string:s.midi,fret:cue.pitch-s.midi})).filter(s=>s.fret>=0&&s.fret<=24&&(cue.stringMidi===undefined||s.string===cue.stringMidi));
 if(possible.length&&possible.every(s=>!frets.value.includes(s.fret)))first.value=Math.min(lastFirst.value,Math.max(0,possible.at(-1)!.fret-2));
},{immediate:true});
function pitchAt(string:number,fret:number){return fingerboardMidi(string,fret,props.range);}
function isSelected(pitch:number|null,stringMidi:number){return selected.value.some(p=>p.stringMidi===stringMidi&&p.pitch===pitch);}
function isSounding(pitch:number|null,stringMidi:number){return sounding.value.some(p=>p.stringMidi===stringMidi&&p.pitch===pitch);}
</script>

<template>
 <section ref="panel" class="bowed-input" :aria-label="bass?'Playable contrabass input':'Playable violin input'">
  <slot name="practice-cue"/>
  <div class="bowed-header">
   <div v-if="!practice&&chords?.length" class="bowed-tools" role="group" :aria-label="bass?'Fingerboard view':'Violin view'">
    <template v-if="bass">
     <button type="button" class="secondary" :aria-pressed="!harmonyView" :disabled="disabled||sounding.length>0" @click="harmonyView=false">Notes</button>
     <button type="button" class="secondary" :aria-pressed="harmonyView" :disabled="disabled||sounding.length>0" @click="harmonyView=true">Harmony</button>
    </template>
    <template v-else>
     <button type="button" class="secondary" :aria-pressed="!useChordStrips" :disabled="disabled||sounding.length>0" @click="setViolinView(false)">Fingerboard</button>
     <button type="button" class="secondary" :aria-pressed="useChordStrips" :disabled="disabled||sounding.length>0" @click="setViolinView(true)">Chords</button>
    </template>
   </div>
   <div v-if="!useChordStrips" class="bowed-range" role="group" aria-label="Fingerboard register">
    <button type="button" class="secondary" :disabled="rangeFirst===0||rangeBusy" aria-label="Lower string positions" @click="pagePositions(-1)">‹</button>
    <span>{{rangeFirst===0?'Open':rangeFirst}}–{{frets.at(-1)}}</span>
    <button type="button" class="secondary" :disabled="frets.at(-1)===24||rangeBusy" aria-label="Higher string positions" @click="pagePositions(1)">›</button>
    <select v-if="!bass" class="bowed-span" aria-label="Violin fingerboard width" title="Show more playable positions per string"
     :value="extraPositions" :disabled="rangeBusy" @change="setStringSpan">
     <option v-for="extra in stringSpanChoices" :key="extra" :value="extra">{{extra?'+'+extra+' notes':'Standard'}}</option>
    </select>
   </div>
  </div>
  <ViolinChordInput v-if="useChordStrips&&chords" ref="chordInput" :chords="chords" :current-chord="currentChord" :range="range" :disabled="disabled"
   @attack="emit('attack',$event)" @release="emit('release',$event)" @sample-hints="emit('sample-hints',$event)"/>
  <template v-else>
  <div v-if="showHarmony&&harmony" class="bowed-harmony" aria-label="Fingerboard harmony controls" role="region">
   <div class="bowed-tools" role="group" aria-label="Choose fingerboard harmony">
    <button v-for="chord in chords" :key="chord.symbol" type="button" class="secondary" :aria-pressed="chord.symbol===harmony.symbol"
      :disabled="disabled||sounding.length>0" @click="selectedChord=chord.symbol">{{chord.symbol}}</button>
   </div>
   <div class="bowed-tools">
    <button v-if="doubleStop.length===2" class="secondary" type="button" :disabled="disabled||sounding.length>0" @click="loadDoubleStop">
     Set double stop · {{doubleStop.map(n=>midiName(n.pitch)).join(' + ')}}
    </button>
    <button v-for="n in bassTargets" :key="n.label" class="secondary bowed-target-play" type="button" :disabled="disabled"
     :aria-label="n.label+' '+midiName(n.pitch)+' on '+midiName(n.stringMidi)+' string'"
     @pointerdown.prevent="fingerDown($event,n.stringMidi,n.pitch)" @pointerup="fingerUp($event,n.stringMidi)"
     @pointercancel="fingerUp($event,n.stringMidi)" @lostpointercapture="fingerUp($event,n.stringMidi)" @click="fingerKey($event,n.stringMidi,n.pitch)">{{n.label}} · {{midiName(n.pitch)}}</button>
    <small>{{bass?'Play individual positions on the fingerboard, or take a bass degree directly.':'Play the highlighted notes, or set two adjacent strings and hold the bow.'}}</small>
   </div>
  </div>
  <div class="bowed-tools bowed-toolbar">
   <button v-if="!bass&&!practice&&chords?.length" type="button" class="secondary"
    :aria-pressed="harmonyView" :disabled="disabled||sounding.length>0" @click="harmonyView=!harmonyView">Chord tones</button>
   <label>Articulation <select v-model="style" :disabled="disabled">
    <option value="arco">Arco</option><option value="pizzicato">Pizzicato</option>
    <option value="marcato">Marcato</option><option v-if="!bass" value="tremolo">Bow tremolo</option>
   </select></label>
   <label v-if="style!=='pizzicato'" title="Uses a modeled straight tone. Rock a held note for vibrato, or glide along its string to the next note."><input v-model="gesturesEnabled" type="checkbox" :disabled="!!sounding.length"/> Enable finger gestures</label>

  </div>
  <div v-if="style==='tremolo'||(gesturesEnabled&&style!=='pizzicato')" class="bowed-gesture-box">
   <div class="bowed-gesture-buttons" role="group" aria-label="Finger gestures">
    <template v-for="choice in gestureChoices" :key="choice.id">
     <template v-if="choice.id==='vibrato'">
      <button class="secondary vibrato-pad" type="button" :aria-label="activeSpeed==='tremolo'?'Tremolo speed':'Vibrato'"
       :aria-description="shownSpeed.toFixed(1)+' hertz. Drag or use arrow keys to change speed.'"
       :aria-pressed="activeSpeed==='tremolo'?undefined:gesture==='vibrato'" :disabled="disabled"
       @pointerdown.prevent="startVibrato($event,activeSpeed)" @pointermove="slideVibrato"
       @pointerup="endVibratoDrag" @pointercancel="endVibratoDrag" @lostpointercapture="endVibratoDrag"
       @keydown="stepVibrato($event,activeSpeed)" @click="$event.detail===0&&activeSpeed==='speed'&&changeGesture('vibrato')">
       <span>{{activeSpeed==='tremolo'?'Tremolo speed':'Vibrato'}}</span><small class="vibrato-rate">{{shownSpeed.toFixed(1)}} Hz</small>
      </button>
      <button v-if="gesturesEnabled" class="secondary vibrato-pad" type="button" aria-label="Vibrato depth"
       :aria-description="vibratoDepth+' cents. Drag or use arrow keys to change depth.'"
       :aria-pressed="gesture==='vibrato'" :disabled="disabled"
       @pointerdown.prevent="startVibrato($event,'depth')" @pointermove="slideVibrato"
       @pointerup="endVibratoDrag" @pointercancel="endVibratoDrag" @lostpointercapture="endVibratoDrag"
       @keydown="stepVibrato($event,'depth')" @click="$event.detail===0&&changeGesture('vibrato')">
       <span>Depth</span><small class="vibrato-rate">{{vibratoDepth}}¢</small>
      </button>
     </template>
     <button v-else-if="gesturesEnabled" class="secondary" :class="{'other-gesture':choice.id!=='slide'}" type="button" :aria-pressed="gesture===choice.id"
      :title="choice.id==='slide'?'Slide to another note along the same string':undefined"
      :disabled="disabled" @pointerdown.prevent="$event.button===0&&chooseGesture(choice.id)" @click="$event.detail===0&&chooseGesture(choice.id)">{{choice.label}}</button>
    </template>
   </div>
   <small v-if="gesturesEnabled" class="finger-motion-hint">Rock for vibrato · glide to slide</small>
   <label v-if="gesturesEnabled&&!bass" class="bowed-gesture-select">More gestures <select :value="gesture==='vibrato'?'notes':gesture" @change="changeGesture(($event.target as HTMLSelectElement).value as ViolinCaptureMode)">
    <option disabled value="notes">Choose gesture</option><option v-for="choice in gestureChoices.filter(x=>x.id==='sirena'||x.id==='latigo')" :key="choice.id" :value="choice.id">{{choice.label}}</option>
   </select></label>
  </div>
  <div class="bowed-grid" :class="{'is-expanded':expanded}" :style="{'--positions':frets.length}">
   <div v-for="row in strings" :key="row.midi" class="bowed-row">
    <strong>{{row.name}}</strong>
    <button v-for="fret in frets" :key="fret" type="button" class="secondary bowed-position"
     :disabled="disabled||pitchAt(row.midi,fret)===null" :data-string-midi="row.midi" :data-pitch="pitchAt(row.midi,fret)"
     :class="{'bowed-sounding':isSounding(pitchAt(row.midi,fret),row.midi),'bowed-held-finger':fingerNotes.some(p=>p.pitch===pitchAt(row.midi,fret)&&p.stringMidi===row.midi),'bowed-target':practicePosition(pitchAt(row.midi,fret),row.midi),'bowed-harmony-note':highlighted(pitchAt(row.midi,fret))}"
     :aria-pressed="isSounding(pitchAt(row.midi,fret),row.midi)||isSelected(pitchAt(row.midi,fret),row.midi)"
     :aria-label="row.name+' string, '+(fret?'position '+fret:'open')+', '+midiName(row.midi+fret)"
     @pointerdown.prevent="fingerDown($event,row.midi,row.midi+fret)" @pointermove="fingerMove($event,row.midi)"
     @pointerup="fingerUp($event,row.midi)" @pointercancel="fingerUp($event,row.midi)" @lostpointercapture="fingerUp($event,row.midi)"
     @click="fingerKey($event,row.midi,row.midi+fret)">{{positionLabel(row.midi+fret)}}</button>
   </div>
  </div>
  <div v-if="style!=='pizzicato'&&!practice" class="bowed-deck">
   <button class="secondary bow-pad" type="button" :disabled="disabled" :aria-pressed="bowHeld"
    @pointerdown.prevent="bowDown" @pointermove="bowMove" @pointerup="bowUp" @pointercancel="bowUp" @lostpointercapture="bowUp"
    @keydown="bowKey($event,true)" @keyup="bowKey($event,false)" @blur="bowPointer===-1&&cancelGestures()">
    <svg viewBox="0 0 24 34" aria-hidden="true" focusable="false"><path d="M12 3v28m-5-23 5-5 5 5m-10 18 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <span><strong>Hold bow · {{direction==='down'?'Down bow':'Up bow'}}</strong><small>Drag faster for a louder bow stroke</small></span>
   </button>
   <div class="bowed-force">
   <label>Bow pressure <input :value="force" class="bow-pressure" type="range" min=".35" max="1.5" step=".05"
    @input="updatePressure(Number(($event.target as HTMLInputElement).value),at($event))"
    @pointerdown.prevent="pressureDown" @pointermove="pressureMove" @pointerup="pressureUp" @pointercancel="pressureUp" @lostpointercapture="pressureUp"/></label>
   <label><input v-model="rearticulate" type="checkbox"/> Reattack on reversal</label>
   </div>
  </div>
  </template>
 </section>
</template>

<style scoped>
.bowed-harmony{display:grid;gap:.25rem}
.bowed-target-play{touch-action:none;min-height:40px}
.bowed-harmony-note:not(.bowed-sounding){box-shadow:inset 0 0 0 2px #ca8b43}
.bowed-harmony button[aria-pressed=true]{background:#eed49e;color:#17272d}
.bowed-target{outline:2px solid #a75224;outline-offset:-2px;}
.bowed-input{display:grid;gap:.35rem;width:100%;min-width:0;margin:.35rem auto;color:inherit}
.bowed-tools,.bowed-tools>div,.bowed-range{display:flex;align-items:center;gap:.35rem;flex-wrap:wrap}
.bowed-tools label{display:inline-flex;align-items:center;gap:.3rem}
.bowed-tools select,.bowed-tools input{margin:0;width:auto;max-width:100%}
.bowed-tools input[type=range]{width:min(9rem,28vw)}
.bowed-row{display:grid;grid-template-columns:minmax(2rem,.65fr) repeat(var(--positions),minmax(0,1fr));gap:2px;align-items:center}
.bowed-row strong{text-align:center;font-size:.8rem}
.bowed-grid,.bowed-position,.bow-pad{touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.bowed-position,.bow-pad{min-height:44px}
.bowed-span{margin:0;max-width:9ch;min-height:44px;font-size:.81rem;padding:.25rem .22rem}
.bowed-grid.is-expanded .bowed-position{font-size:clamp(.52rem,1.75vw,.8rem);letter-spacing:-.03em;overflow:hidden}
.bowed-position{min-width:0;padding:3px 0;font-size:clamp(.62rem,2vw,.9rem)}
button[aria-pressed=true]{outline:2px solid #8cd5f1;outline-offset:-2px}
.bowed-position.bowed-held-finger{box-shadow:inset 0 0 0 2px #76cbb4}
.bowed-position.bowed-sounding,.bow-pad[aria-pressed=true]{background:#76cbb4;color:#14252b}
.bow-pressure,.bowed-gesture-buttons button{touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.bowed-toolbar{padding:.32rem .4rem;border-radius:.45rem;background:rgba(107,141,162,.12)}
.bowed-header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.3rem}
.bowed-header .bowed-range{margin-inline-start:auto;white-space:nowrap}
.bowed-gesture-buttons button[aria-pressed=true]{background:#f1cd9a;color:#222c33;border-color:#a97751}
.bowed-deck{display:grid;grid-template-columns:minmax(0,2fr) minmax(8rem,1fr);gap:.5rem;align-items:stretch}
.bow-pad{display:flex;align-items:center;justify-content:center;gap:.8rem;min-width:0;min-height:88px;margin:0;padding:.4rem}
.bow-pad svg{width:1.25rem;flex:none}
.bow-pad span{display:grid;gap:.2rem;text-align:left}
.bow-pad small{font-size:.73rem}
.bowed-force{display:grid;align-content:center;gap:.4rem;border-radius:.45rem;padding:.4rem;background:rgba(107,141,162,.15)}
.bowed-force label{display:grid;gap:.15rem;font-size:.8rem;margin:0}
.bowed-force label+label{display:flex;align-items:center}
.bowed-force input[type=range]{width:100%;margin:0;min-height:24px}
.bowed-force input[type=checkbox]{width:auto;margin:0}
@media(max-width:420px){.bow-pad{gap:.35rem}.bow-pad small{display:none}.bowed-header .bowed-range{gap:.15rem}}
.bowed-header button[aria-pressed=true],.bowed-toolbar button[aria-pressed=true]{background:#e8bc78;color:#201810}
.bowed-gesture-box{display:flex;align-items:center;flex-wrap:wrap;gap:.35rem}
.bowed-gesture-buttons{display:flex;gap:.3rem;flex-wrap:wrap}
.vibrato-pad{display:inline-flex;align-items:center;gap:.4rem;min-height:44px;touch-action:none;user-select:none;-webkit-user-select:none}
.vibrato-pad .vibrato-rate{font-variant-numeric:tabular-nums;opacity:.84;min-width:4.4ch;white-space:nowrap}
.finger-motion-hint{opacity:.85;white-space:nowrap}
.bowed-gesture-select{display:none}
@media(max-width:670px){.finger-motion-hint{display:none}}
@media(max-width:450px){.bowed-gesture-buttons .other-gesture{display:none}.bowed-gesture-select{display:inline-flex;align-items:center;gap:.35rem}}
</style>
