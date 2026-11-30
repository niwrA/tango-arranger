<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,shallowRef,watch} from 'vue';
import {GUITAR_CLASSICAL_MAX_FRET,GUITAR_STANDARD_TUNING,guitarPitchAtFret,type GuitarSetup} from '../../guitarFretboard';
import {GUITAR_CAPTURE_TUNINGS,guitarLiveGrip,guitarCaptureContour,type GuitarCaptureMotion,type GuitarMotionSample} from '../../guitarPerformanceCapture';
import {rankGuitarFingerings} from '../../guitarVoicing';
import {isPlayableKeyActivation} from '../../playableKeyActivation';
import GuitarChordStrips from './GuitarChordStrips.vue';
import {guitarPlayableStrips,type GuitarChordStrip} from '../../guitarChordStrip';
import {guitarHarmonyGrip,type GuitarInputHarmony} from '../../smartGuitarInput';
import type {GuitarSampleRequest} from '../../guitarSamplePilot';
import type {InstrumentPracticeCue} from '../../interactiveInstrument';
import {midiName} from '../../music';
import {createGuitarInputOwnership,GUITAR_INPUT_GRIPS,guitarInputRightFinger,guitarInputTimestamp,guitarStrumCrossings,
 type GuitarAttackStyle,type GuitarInputAttack,type GuitarInputFinger,type GuitarInputGrip,type GuitarInputRelease,type GuitarInputStroke,type GuitarInputTechnique} from '../../guitarInputGesture';

const props=defineProps<{disabled?:boolean;compact?:boolean;advancedCapture?:boolean;setupLocked?:boolean;harmony?:GuitarInputHarmony;chords?:readonly GuitarInputHarmony[];tutor?:boolean;practice?:InstrumentPracticeCue}>();
const emit=defineEmits<{attack:[event:GuitarInputAttack];release:[event:GuitarInputRelease];pitch:[id:string,pitch:number];'altered-setup':[value:boolean];'sample-hints':[value:GuitarSampleRequest[]]}>();
defineExpose({cancelGestures,finishGestures});

const attackStyle=ref<GuitarAttackStyle|'hybrid'>('finger');
const twoHand=ref(false),motion=ref<GuitarCaptureMotion>('notes');
const tuning=ref<keyof typeof GUITAR_CAPTURE_TUNINGS>('standard'),capo=ref(0);
const setup=computed<GuitarSetup|undefined>(()=>tuning.value==='standard'&&capo.value===0?undefined:{tuning:GUITAR_CAPTURE_TUNINGS[tuning.value],capo:capo.value});
const fretLimit=computed(()=>GUITAR_CLASSICAL_MAX_FRET-capo.value);
const fretContacts=shallowRef(new Map<string,{row:number;fret:number}>());
function setFretContact(id:string,next?:{row:number;fret:number}){
 const current=fretContacts.value.get(id);if(current&&next&&current.row===next.row&&current.fret===next.fret)return;
 const map=new Map(fretContacts.value);if(next){map.delete(id);map.set(id,next);}else map.delete(id);fretContacts.value=map;
}

const finger=ref<GuitarInputFinger|'auto'>('auto');
const technique=ref<GuitarInputTechnique>('pluck');
const editingGrip=ref(false);
const preset=ref<keyof typeof GUITAR_INPUT_GRIPS|'Custom'>('Em');
const grip=ref<GuitarInputGrip>(GUITAR_INPUT_GRIPS.Em);
const surfaceView=ref<'notes'|'chords'>('notes');
const baseStrips=computed(()=>guitarPlayableStrips(props.chords??(props.harmony?[props.harmony]:[]),setup.value));
const frozenStrips=shallowRef<GuitarChordStrip[]>();
const chordStrips=computed(()=>frozenStrips.value??baseStrips.value);
function setSurfaceView(view:'notes'|'chords'){
 if(surfaceView.value===view)return;
 cancelGestures();surfaceView.value=view;
}
const showHarmony=ref(false);
const harmonyPitches=computed(()=>new Set(showHarmony.value?props.harmony?.pitchClasses??[]:[]));
const suggestedGrip=computed(()=>showHarmony.value&&props.harmony?guitarHarmonyGrip(props.harmony,setup.value):undefined);
function useSuggestedGrip(){
 if(!suggestedGrip.value||props.disabled)return;
 grip.value=suggestedGrip.value;preset.value='Custom';
}

const strings=GUITAR_STANDARD_TUNING.map((pitch,row)=>({row,pitch,number:6-row}));
const active=shallowRef<GuitarInputAttack[]>([]);
const fretPanel=ref<HTMLElement|null>(null),strumPanel=ref<HTMLElement|null>(null);
const panelWidth=ref(360),fretStart=ref(1);
let sequence=0;
const fretCount=computed(()=>Math.min(fretLimit.value,Math.max(4,Math.min(10,Math.floor((panelWidth.value-54)/41)-1))));
const firstFret=computed(()=>Math.min(fretStart.value,fretLimit.value-fretCount.value+1));
const frets=computed(()=>[0,...Array.from({length:fretCount.value},(_,i)=>firstFret.value+i)]);
const maxIndex=computed(()=>fretLimit.value-fretCount.value+1);
function pageFrets(step:number){cancelGestures();fretStart.value=Math.max(1,Math.min(maxIndex.value,firstFret.value+step*(fretCount.value-1)));}
const name=(pitch:number)=>midiName(pitch).replace('#','♯');
const pitchAt=(row:number,fret:number)=>guitarPitchAtFret(GUITAR_STANDARD_TUNING[row],fret,setup.value);
const practicePitch=(open:number,fret:number)=>{
 const h=props.practice?.harmonicTouch;
 return h?.stringMidi===open&&h.fret===fret?h.pitch:guitarPitchAtFret(open,fret,setup.value)??open;
};
function practiceTarget(open:number,fret:number){
 const target=props.practice;
 if(!target)return false;
 if(target.harmonicTouch)return target.harmonicTouch.stringMidi===open&&target.harmonicTouch.fret===fret;
 return practicePitch(open,fret)===target.pitch&&(target.stringMidi===undefined||target.stringMidi===open);
}
const isActive=(row:number,fret:number)=>active.value.some(a=>a.stringMidi===GUITAR_STANDARD_TUNING[row]&&a.fret===fret);
const playingGrip=computed(()=>twoHand.value?guitarLiveGrip(grip.value,[...fretContacts.value.values()]):grip.value);
const selectedGrip=computed(()=>playingGrip.value.flatMap((fret,row)=>{
 if(fret===null)return [];
 const stringMidi=GUITAR_STANDARD_TUNING[row],pitch=pitchAt(row,fret);
 return pitch===undefined?[]:[{pitch,stringMidi}];
}));
const canStrum=computed(()=>selectedGrip.value.length>0&&rankGuitarFingerings(selectedGrip.value,{limit:1,difficulty:'advanced',setup:setup.value}).shapes.length>0);
function setTwoHand(value:boolean){
 if(twoHand.value===value)return;
 cancelGestures();twoHand.value=value;editingGrip.value=false;motion.value='notes';
 if(value)applyPreset('Open');
}
function applyPreset(key:string){
 if(Object.prototype.hasOwnProperty.call(GUITAR_INPUT_GRIPS,key)){
  const which=key as keyof typeof GUITAR_INPUT_GRIPS;
  preset.value=which;grip.value=GUITAR_INPUT_GRIPS[which];
 }
}
function setGrip(row:number,fret:number|null){
 const next=[...grip.value] as [number|null,number|null,number|null,number|null,number|null,number|null];
 if(fret!==null&&pitchAt(row,fret)===undefined)return;
 next[row]=fret;grip.value=next;preset.value='Custom';
}
function toggleGripString(row:number){setGrip(row,grip.value[row]===null?0:null);}

type Timer=ReturnType<typeof setTimeout>;
type Style={attackStyle:GuitarAttackStyle|'hybrid';finger:GuitarInputFinger|'auto';guitarTechnique:GuitarInputTechnique};
type DirectContact={owner:string;style:Style;path?:{row:number;x:number;startPitch:number;mode:GuitarCaptureMotion;samples:GuitarMotionSample[]}};
type StrumContact={owner:string;style:Style;grip:GuitarInputGrip;downAt:number;last:{row:number;at:number};swept:boolean;strip?:DOMRect};
const directContacts=new Map<number,DirectContact>(),strumContacts=new Map<number,StrumContact>();
const keyboardContacts=new Map<string,DirectContact>();
const scheduledNotes=new Set<Timer>(),releaseTimers=new Map<string,Timer>();
const style=():Style=>({attackStyle:attackStyle.value,finger:finger.value,guitarTechnique:technique.value});
function snapshot(){active.value=engine.active();}
const engine=createGuitarInputOwnership(event=>{emit('attack',event);snapshot();},event=>{
 clearTimeout(releaseTimers.get(event.id));releaseTimers.delete(event.id);
 emit('release',event);snapshot();
});
const time=(e:Event)=>guitarInputTimestamp(e.timeStamp,performance.now(),performance.timeOrigin);
function attack(owner:string,row:number,fret:number,at:number,s:Style,stroke?:GuitarInputStroke,velocity=82,liveMotion=false){
 if(props.disabled)return;
 const attackStyle=s.attackStyle==='hybrid'?(row<3?'pick':'finger'):s.attackStyle;
 return engine.attack(owner,row,fret,{at,attackStyle,guitarTechnique:s.guitarTechnique,stroke,velocity,
  ...(setup.value?{guitarCaptureSetup:setup.value}:{}),...(liveMotion?{liveMotion:true as const}:{}),
  rightFinger:attackStyle==='finger'?guitarInputRightFinger(row,s.finger):undefined});
}
function ringTime(s:Style,strum:boolean){return s.guitarTechnique==='let-ring'?1650:s.guitarTechnique==='damp'?105:strum?650:280;}
function ringOwner(owner:string,end:number,ms:number){
 for(const id of engine.owned(owner)){
  clearTimeout(releaseTimers.get(id));
  releaseTimers.set(id,setTimeout(()=>engine.release(id,performance.now()),Math.max(0,end+ms-performance.now())));
 }
}
function stopContact(contact:DirectContact,event:Event,cancelled=false){
 const at=time(event);
 const guitarGesture=!cancelled&&contact.path?guitarCaptureContour(contact.path.samples,at):undefined;
 if(guitarGesture){engine.releaseOwner(contact.owner,at,{guitarGesture});return;}
 if(!cancelled&&contact.style.guitarTechnique==='let-ring')ringOwner(contact.owner,at,ringTime(contact.style,false));
 else engine.releaseOwner(contact.owner,at,cancelled?{cancelled:true}:{});
}
function tapString(event:MouseEvent,row:number,fret:number){
 if(!isPlayableKeyActivation(event)||props.disabled)return;
 if(editingGrip.value||twoHand.value){setGrip(row,fret);return;}
 const owner='tap-'+(++sequence),s=style(),at=time(event);
 attack(owner,row,fret,at,s);
 ringOwner(owner,at,ringTime(s,false));
}
function directDown(event:PointerEvent,row:number,fret:number){
 if(props.disabled||event.button!==0||directContacts.has(event.pointerId))return;
 if(editingGrip.value){setGrip(row,fret);return;}
 if(twoHand.value){
  if(pitchAt(row,fret)===undefined)return;
  setFretContact('pointer:'+event.pointerId,{row,fret});
  try{(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);}catch{/* pointer already released */}
  return;
 }
 const contact:DirectContact={owner:'direct-'+(++sequence),style:style()};
 directContacts.set(event.pointerId,contact);
 try{(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);}catch{/* A completed activation needs no capture. */}
 const at=time(event),withMotion=motion.value!=='notes'&&contact.style.guitarTechnique!=='damp',attackEvent=attack(contact.owner,row,fret,at,contact.style,undefined,82,withMotion);
 if(withMotion&&attackEvent)contact.path={row,x:event.clientX,startPitch:attackEvent.pitch,mode:motion.value,samples:[{at,pitch:attackEvent.pitch}]};
}
function directMove(event:PointerEvent){
 const hit=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLButtonElement>('.guitar-input-key');
 const contact=directContacts.get(event.pointerId),pointer='pointer:'+event.pointerId;
 const row=contact?.path?.row??fretContacts.value.get(pointer)?.row;
 if(row===undefined)return;
 const matching=hit&&Number(hit.dataset.stringMidi)===GUITAR_STANDARD_TUNING[row]&&!hit.disabled;
 const fret=matching?Number(hit.dataset.fret):undefined;
 if(twoHand.value){if(fret!==undefined)setFretContact(pointer,{row,fret});return;}
 const path=contact?.path;if(!path)return;
 const pitch=path.mode==='bend'?Math.min(127,path.startPitch+Math.max(0,Math.min(2,Math.round(Math.abs(event.clientX-path.x)/22))))
  :fret===undefined?undefined:pitchAt(row,fret);
 const previous=path.samples.at(-1)!;
 if(pitch===undefined||pitch===previous.pitch)return;
 const at=Math.max(previous.at+.001,time(event));path.samples.push({pitch,at});
 if(path.samples.length>96)path.samples.splice(1,1);
 for(const id of engine.owned(contact.owner))emit('pitch',id,pitch);
}
function directUp(event:PointerEvent,cancelled=false){
 const pointer='pointer:'+event.pointerId;
 if(fretContacts.value.has(pointer)){setFretContact(pointer);return;}
 const contact=directContacts.get(event.pointerId);if(!contact)return;
 if(!cancelled)directMove(event);
 directContacts.delete(event.pointerId);stopContact(contact,event,cancelled);
}
function setEditingGrip(value:boolean){if(editingGrip.value!==value){cancelGestures();editingGrip.value=value;}}
const activationKey=(event:KeyboardEvent)=>event.key===' '||event.key==='Enter';
const keyId=(row:number,fret:number)=>row+':'+fret;
function onKeyDown(event:KeyboardEvent,row:number,fret:number){
 if(!activationKey(event))return;
 event.preventDefault();
 if(event.repeat||props.disabled||keyboardContacts.has(keyId(row,fret)))return;
 if(editingGrip.value){setGrip(row,fret);return;}
 if(twoHand.value){setFretContact('key:'+keyId(row,fret),{row,fret});return;}
 const contact={owner:'keyboard-'+(++sequence),style:style()};
 keyboardContacts.set(keyId(row,fret),contact);
 attack(contact.owner,row,fret,time(event),contact.style);
}
function onKeyUp(event:KeyboardEvent,row:number,fret:number){
 if(!activationKey(event))return;
 event.preventDefault();stopKey(row,fret,event);
}
function stopKey(row:number,fret:number,event:Event){
 const id=keyId(row,fret);if(fretContacts.value.has('key:'+id)){setFretContact('key:'+id);return;}
 const contact=keyboardContacts.get(id);
 if(!contact)return;keyboardContacts.delete(id);stopContact(contact,event);
}
function strumRow(clientY:number,rect=strumPanel.value?.getBoundingClientRect()){
 return rect&&rect.height>0?Math.max(0,Math.min(5,Math.floor((clientY-rect.top)/rect.height*6))):0;
}
function strumDown(event:PointerEvent,chord?:GuitarChordStrip){
 if(props.disabled||(!chord&&!canStrum.value)||event.button!==0||strumContacts.has(event.pointerId))return;
 const at=time(event),strip=chord?(event.currentTarget as HTMLElement).getBoundingClientRect():undefined;
 const row=strumRow(event.clientY,strip);
 const contact:StrumContact={owner:'strum-'+(++sequence),style:style(),grip:chord?.grip??playingGrip.value,downAt:at,last:{row,at},swept:!!chord,strip};
 strumContacts.set(event.pointerId,contact);
 if(chord){
  frozenStrips.value??=baseStrips.value;
  const fret=contact.grip[row];
  if(fret!==null)attack(contact.owner,row,fret,at,contact.style);
 }
 try{(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);}catch{/* Pointer already lifted. */}
}
function strumSample(contact:StrumContact,event:PointerEvent){
 if(contact.strip&&(event.clientX<contact.strip.left||event.clientX>contact.strip.right))return;
 const next={row:strumRow(event.clientY,contact.strip),at:Math.max(contact.last.at,time(event))};
 const strokes=guitarStrumCrossings(contact.last,next,!contact.swept);
 // Same-row motion still tells us where the pointer was just before the
 // next crossing. Don't interpolate back to a touch held during count-in.
 contact.last=next;
 if(!strokes.length)return;
 for(const crossing of strokes){
  const fret=contact.grip[crossing.row];
  if(fret!==null)attack(contact.owner,crossing.row,fret,crossing.at,contact.style,crossing.stroke,crossing.velocity);
 }
 contact.swept=true;
}
function strumMove(event:PointerEvent){
 const contact=strumContacts.get(event.pointerId);if(!contact)return;
 const points=event.getCoalescedEvents?.();
 if(points?.length)for(const point of points)strumSample(contact,point);
 strumSample(contact,event);
}
function strumUp(event:PointerEvent,cancelled=false){
 const contact=strumContacts.get(event.pointerId);if(!contact)return;
 strumContacts.delete(event.pointerId);
 if(contact.strip&&![...strumContacts.values()].some(c=>c.strip))frozenStrips.value=undefined;
 const at=time(event);
 if(cancelled){engine.releaseOwner(contact.owner,at,{cancelled:true});return;}
 strumSample(contact,event);
 if(!contact.swept){
  const fret=contact.grip[contact.last.row];
  if(fret!==null)attack(contact.owner,contact.last.row,fret,contact.downAt,contact.style);
 }
 ringOwner(contact.owner,at,ringTime(contact.style,true));
}
function strumOne(event:MouseEvent,row:number,strip?:GuitarInputGrip){
 if(!isPlayableKeyActivation(event)||props.disabled||(!strip&&!canStrum.value))return;
 const fret=(strip??playingGrip.value)[row];if(fret===null)return;
 const owner='single-'+(++sequence),s=style(),at=time(event);
 attack(owner,row,fret,at,s);ringOwner(owner,at,ringTime(s,true));
}
function clearScheduled(){
 for(const timer of scheduledNotes)clearTimeout(timer);
 scheduledNotes.clear();
}
function buttonStrum(direction:GuitarInputStroke,strip?:GuitarInputGrip){
 if(props.disabled||(!strip&&!canStrum.value))return;
 clearScheduled();
 const s=style(),notes=strip??playingGrip.value,owner='strum-button-'+(++sequence);
 const rows=(direction==='down'?[0,1,2,3,4,5]:[5,4,3,2,1,0]).filter(row=>notes[row]!==null);
 rows.forEach((row,index)=>{
  const fret=notes[row];if(fret===null)return;
  const fire=()=>{
   const at=performance.now();
   attack(owner,row,fret,at,s,direction,84);
   ringOwner(owner,at,ringTime(s,true));
  };
  if(index===0)fire();
  else{const timer=setTimeout(()=>{scheduledNotes.delete(timer);fire();},index*18);scheduledNotes.add(timer);}
 });
}
function endAll(cancelled:boolean,damped=false){
 clearScheduled();
 frozenStrips.value=undefined;directContacts.clear();strumContacts.clear();keyboardContacts.clear();fretContacts.value=new Map();
 for(const timer of releaseTimers.values())clearTimeout(timer);
 releaseTimers.clear();
 engine.releaseAll(performance.now(),cancelled?{cancelled:true}:damped?{damped:true}:{});
}
function dampStrings(){if(!props.disabled)endAll(false,true);}
function finishGestures(){
 const end=new Event('transport-end');
 for(const contact of directContacts.values())stopContact(contact,end);
 endAll(false);
}
function cancelGestures(){endAll(true);}
watch([surfaceView,baseStrips,setup,attackStyle,()=>props.disabled],()=>{
 if(props.disabled||surfaceView.value!=='chords'){
  emit('sample-hints',[]);return;
 }
 const events:GuitarSampleRequest[]=[];
 const seen=new Set<string>();
 const priority=[...baseStrips.value].sort((a,b)=>Number(b.harmony.symbol===props.harmony?.symbol)-Number(a.harmony.symbol===props.harmony?.symbol));
 for(const {grip} of priority)grip.forEach((fret,row)=>{
  if(fret===null||events.length>=18)return;
  const key=row+':'+fret;
  if(seen.has(key))return;
  const pitch=pitchAt(row,fret);
  if(pitch===undefined)return;
  seen.add(key);
  const attack=attackStyle.value==='hybrid'?(row<3?'pick':'finger'):attackStyle.value;
  events.push({pitch,velocity:84,guitarStringMidi:GUITAR_STANDARD_TUNING[row],guitarFret:fret,
   guitarCaptureSetup:setup.value,guitarAttack:attack});
 });
 emit('sample-hints',events);
},{flush:'post'});
watch([()=>props.practice?.fret,()=>active.value.length,fretCount],([fret,held])=>{
 if(!held&&fret&&fret>0&&!frets.value.includes(fret))fretStart.value=Math.max(1,Math.min(maxIndex.value,fret-1));
},{immediate:true});
watch(setup,value=>emit('altered-setup',!!value),{flush:'sync'});
watch([tuning,capo,motion],()=>{cancelGestures();fretStart.value=1;},{flush:'sync'});
watch(()=>props.disabled,value=>{if(value)cancelGestures();},{flush:'sync'});
watch(fretCount,()=>{if(directContacts.size||keyboardContacts.size)cancelGestures();},{flush:'sync'});
watch(fretPanel,(panel,_old,onCleanup)=>{
 if(!panel)return;
 panelWidth.value=panel.clientWidth;
 if(typeof ResizeObserver==='undefined')return;
 const observer=new ResizeObserver(([entry])=>{if(entry?.contentRect.width)panelWidth.value=entry.contentRect.width;});
 observer.observe(panel);onCleanup(()=>observer.disconnect());
},{flush:'post'});
function onVisibility(){if(document.hidden)cancelGestures();}
onMounted(()=>{
 window.addEventListener('orientationchange',cancelGestures);
 window.addEventListener('blur',cancelGestures);
 document.addEventListener('visibilitychange',onVisibility);
});
onBeforeUnmount(()=>{
 window.removeEventListener('orientationchange',cancelGestures);
 window.removeEventListener('blur',cancelGestures);
 document.removeEventListener('visibilitychange',onVisibility);
 cancelGestures();
});
</script>

<template>
 <section class="guitar-input" :class="{'guitar-input-compact':compact,'guitar-input-tutor':tutor}" aria-label="Playable guitar">
  <slot name="practice-cue"/>
  <div v-if="!tutor" class="guitar-input-segment guitar-surface-switch" role="group" aria-label="Guitar view">
   <button type="button" :aria-pressed="surfaceView==='notes'" :disabled="disabled" @click="setSurfaceView('notes')">Notes</button>
   <button type="button" :aria-pressed="surfaceView==='chords'" :disabled="disabled" @click="setSurfaceView('chords')">Chords</button>
  </div>
  <div v-if="advancedCapture&&!tutor" class="guitar-input-controls">
   <div class="guitar-input-segment" role="group" aria-label="Attack style">
    <button type="button" :aria-pressed="attackStyle==='finger'" :disabled="disabled" @click="attackStyle='finger'">Finger</button>
    <button type="button" :aria-pressed="attackStyle==='pick'" :disabled="disabled" @click="attackStyle='pick'">Pick</button>
    <button v-if="advancedCapture&&!tutor" type="button" :aria-pressed="attackStyle==='hybrid'" :disabled="disabled" @click="attackStyle='hybrid'">Hybrid</button>
   </div>
   <label v-if="attackStyle!=='pick'">Right hand
    <select v-model="finger" :disabled="disabled" aria-label="Right-hand finger"><option value="auto">Auto p i m a</option><option value="p">p · Thumb</option><option value="i">i · Index</option><option value="m">m · Middle</option><option value="a">a · Ring</option></select>
   </label>
   <label>Sound <select v-model="technique" :disabled="disabled" aria-label="Guitar articulation"><option value="pluck">Natural</option><option value="let-ring">Let ring</option><option value="damp">Muted</option></select></label>
   <button type="button" class="guitar-input-damp" :disabled="disabled" @click="dampStrings">Damp strings</button>
  </div>
  <div v-if="advancedCapture&&!tutor" class="guitar-input-controls">
   <label>Guitar tuning <select v-model="tuning" :disabled="disabled||setupLocked||active.length>0"><option value="standard">Standard</option><option value="dropD">Drop D</option><option value="dadgad">DADGAD</option></select></label>
   <label>Capo <select v-model.number="capo" :disabled="disabled||setupLocked||active.length>0"><option v-for="n in 8" :key="n-1" :value="n-1">{{n-1||'None'}}</option></select></label>
   <label v-if="surfaceView==='notes'&&!twoHand&&!editingGrip">Finger motion <select v-model="motion" :disabled="disabled||active.length>0"><option value="notes">Notes only</option><option value="slide">Slide along string</option><option value="bend">Bend up to 2 semitones</option></select></label>
  </div>
  <div v-if="surfaceView==='notes'&&(harmony||showHarmony)" class="guitar-input-controls guitar-input-harmony" role="group" aria-label="Lead-sheet harmony">
   <button type="button" :aria-pressed="showHarmony" :disabled="disabled" @click="showHarmony=!showHarmony">Chord tones</button>
   <template v-if="showHarmony">
    <span>{{harmony?.symbol??'No chord at this position'}}</span>
    <button v-if="suggestedGrip" type="button" :disabled="disabled" @click="useSuggestedGrip">Use {{harmony?.symbol}} grip</button>
   </template>
  </div>
  <GuitarChordStrips v-if="surfaceView==='chords'&&!tutor" :strips="chordStrips" :setup="setup" :active="active" :current="harmony?.symbol"
   :disabled="disabled" @down="strumDown" @move="strumMove" @up="strumUp" @pluck="strumOne" @chord="g=>buttonStrum('down',g)" @damp="dampStrings"/>
  <div v-else class="guitar-input-workspace">
   <div ref="fretPanel" class="guitar-input-neck">
    <div class="guitar-input-neck-top">
     <div v-if="!tutor" class="guitar-input-segment" role="group" aria-label="Fretboard action">
      <button type="button" :aria-pressed="!editingGrip&&!twoHand" :disabled="disabled" @click="setTwoHand(false);setEditingGrip(false)">Play notes</button>
      <button type="button" :aria-pressed="editingGrip" :disabled="disabled" @click="setTwoHand(false);setEditingGrip(true)">Set chord</button>
      <button v-if="advancedCapture" type="button" :aria-pressed="twoHand" :disabled="disabled" @click="setTwoHand(!twoHand)">Fret + strum</button>
     </div>
     <div class="guitar-input-positions" role="group" aria-label="Fret register">
      <button type="button" aria-label="Lower guitar frets" :disabled="disabled||firstFret===1" @click="pageFrets(-1)">‹</button>
      <span>{{firstFret}}–{{frets.at(-1)}}</span>
      <button type="button" aria-label="Higher guitar frets" :disabled="disabled||firstFret>=maxIndex" @click="pageFrets(1)">›</button>
     </div>
    </div>
    <p v-if="editingGrip||twoHand" class="guitar-input-instructions">{{twoHand?'Hold frets with one hand and pluck with the other. Each swipe uses the grip at its start.':'Set one fret per string. Tap a string name to mute it.'}}</p>
    <div class="guitar-input-fretboard" :style="{'--fret-slots':frets.length}" role="group" aria-label="Guitar fretboard">
     <div class="guitar-input-fret-labels" aria-hidden="true"><span>String</span><span v-for="fret in frets" :key="fret">{{fret===0?'Open':fret}}</span></div>
     <div v-for="string in strings" :key="string.pitch" class="guitar-input-string-row" :style="{'--string-thickness':(3.5-string.row*.4)+'px'}">
      <button v-if="editingGrip||twoHand" type="button" class="guitar-input-string-label" :aria-pressed="grip[string.row]===null"
       :aria-label="'Mute string '+string.number+' ('+name(pitchAt(string.row,0)??string.pitch)+')'" :disabled="disabled" @click="toggleGripString(string.row)">{{string.number}} {{name(pitchAt(string.row,0)??string.pitch)}}</button>
      <strong v-else class="guitar-input-string-label">{{string.number}} {{name(pitchAt(string.row,0)??string.pitch)}}</strong>
      <button v-for="fret in frets" :key="fret" type="button" class="guitar-input-key"
       :class="{'is-open':fret===0,'is-sounding':isActive(string.row,fret),'is-grip':(editingGrip||twoHand)&&playingGrip[string.row]===fret,'is-chord-tone':harmonyPitches.has((pitchAt(string.row,fret)??0)%12),'is-practice-target':practiceTarget(string.pitch,fret)}"
       :data-string-midi="string.pitch" :data-fret="fret" :data-sounding="isActive(string.row,fret)||undefined"
       :aria-label="(editingGrip?'Set ':'Play ')+name(practicePitch(string.pitch,fret))+' on string '+string.number+(fret?' fret '+fret:' open')+(harmonyPitches.has((pitchAt(string.row,fret)??0)%12)?', chord tone':'')+(practiceTarget(string.pitch,fret)?', practice target':'')"
       :disabled="disabled" :aria-pressed="editingGrip||twoHand?playingGrip[string.row]===fret:isActive(string.row,fret)"
       @pointerdown.prevent="directDown($event,string.row,fret)" @pointermove.prevent="directMove" @pointerup="directUp" @pointercancel="directUp($event,true)" @lostpointercapture="directUp($event,true)"
       @keydown="onKeyDown($event,string.row,fret)" @keyup="onKeyUp($event,string.row,fret)" @blur="stopKey(string.row,fret,$event)"
       @contextmenu.prevent @click="tapString($event,string.row,fret)"><span>{{name(practicePitch(string.pitch,fret))}}</span></button>
     </div>
    </div>
   </div>
   <div v-if="!tutor" class="guitar-input-strum-section">
    <div class="guitar-input-strum-header">
     <label>Chord <select :value="preset" :disabled="disabled" aria-label="Guitar chord shape" @change="applyPreset(($event.target as HTMLSelectElement).value)">
      <option v-for="(_,label) in GUITAR_INPUT_GRIPS" :key="label" :value="label">{{label}}</option><option v-if="preset==='Custom'" value="Custom">Custom</option>
     </select></label>
     <span class="guitar-input-instructions">Swipe across strings</span>
    </div>
    <div ref="strumPanel" class="guitar-input-strum-pad" role="group" aria-label="Guitar strum strings, low strings first"
     @pointerdown.prevent="strumDown" @pointermove.prevent="strumMove" @pointerup="strumUp" @pointercancel="strumUp($event,true)" @lostpointercapture="strumUp($event,true)" @contextmenu.prevent>
     <button v-for="string in strings" :key="string.pitch" type="button" class="guitar-input-strum-string"
      :class="{'is-muted':playingGrip[string.row]===null,'is-sounding':active.some(a=>a.stringMidi===string.pitch)}"
      :style="{'--string-thickness':(3.5-string.row*.4)+'px'}" :disabled="disabled||!canStrum" @click="strumOne($event,string.row)"
      :aria-label="'Strum string '+string.number+(playingGrip[string.row]===null?' muted':' at '+name(pitchAt(string.row,playingGrip[string.row]!)??string.pitch))">
      <strong>{{string.number}}</strong><i aria-hidden="true"/><span>{{playingGrip[string.row]===null?'Mute':name(pitchAt(string.row,playingGrip[string.row]!)??string.pitch)}}</span>
     </button>
    </div>
    <div class="guitar-input-strokes" role="group" aria-label="Guitar strum direction">
     <button type="button" :disabled="disabled||!canStrum" @click="buttonStrum('down')">↓ Down</button>
     <button type="button" :disabled="disabled||!canStrum" @click="buttonStrum('up')">↑ Up</button>
    </div>
    <p v-if="!canStrum" role="status" class="guitar-input-warning">{{selectedGrip.length?'This chord spans an unplayable shape. Adjust the frets or choose another chord.':'All strings are muted.'}}</p>
   </div>
  </div>
 </section>
</template>

<style scoped>
.guitar-input{width:100%;min-width:0;display:grid;gap:8px;padding:8px;box-sizing:border-box;border:1px solid #735c44;border-radius:12px;background:linear-gradient(155deg,#342b24,#1b252d 66%);color:#f6eddf}
.guitar-input-controls,.guitar-input-neck-top,.guitar-input-strum-header,.guitar-input-strokes{display:flex;align-items:center;gap:5px 9px;flex-wrap:wrap;min-width:0}
.guitar-input label{display:flex;align-items:center;gap:4px;font-size:.75rem;color:#e2d1bb}
.guitar-input :is(button,select){padding:5px 8px;min-height:37px;border:1px solid #7a6856;border-radius:6px;background:#263945;color:#f5e9d8}
.guitar-input :is(button,select):focus-visible{outline:2px solid #ffdda2;outline-offset:1px}
.guitar-input button:disabled{opacity:.55}
.guitar-input-segment,.guitar-input-positions{display:inline-flex;align-items:center;gap:3px}
.guitar-input-segment button[aria-pressed=true]{background:#edbe80;border-color:#ffdaa7;color:#272015;font-weight:750}
.guitar-input-positions span{white-space:nowrap;font-size:.72rem;color:#dec9b4;padding-inline:3px}
.guitar-input-damp{margin-left:auto}
.guitar-input-workspace{display:grid;grid-template-columns:minmax(0,1fr);gap:7px;min-width:0}
.guitar-input-neck,.guitar-input-strum-section{display:grid;gap:5px;min-width:0}
.guitar-input-neck-top{justify-content:space-between}
.guitar-input-fretboard{display:grid;gap:2px;width:100%;min-width:0;background:#2c2923;border:1px solid #806850;border-radius:7px;padding:3px;touch-action:none}
.guitar-input-fret-labels,.guitar-input-string-row{display:grid;grid-template-columns:44px repeat(var(--fret-slots),minmax(0,1fr));gap:2px;align-items:stretch;text-align:center;min-width:0}
.guitar-input-fret-labels{font-size:.66rem;color:#d6c5ac}
.guitar-input-string-row{position:relative;background:linear-gradient(0deg,transparent calc(50% - var(--string-thickness)/2),#b8a07d calc(50% - var(--string-thickness)/2),#b8a07d calc(50% + var(--string-thickness)/2),transparent calc(50% + var(--string-thickness)/2))}
.guitar-input-string-label{display:grid;place-items:center;background:#322b23;color:#f8e3c0;font-size:.68rem;white-space:nowrap}
.guitar-input-string-label[aria-pressed=true]{text-decoration:line-through;color:#dab1a2}
.guitar-input .guitar-input-key{min-width:0;min-height:39px;border-color:#7b6955;border-radius:4px;background:#4b3728db;padding:1px 2px;font-size:clamp(.59rem,1.55vw,.87rem);font-weight:750;white-space:nowrap;touch-action:none}
.guitar-input .guitar-input-key.is-open{background:#243944;border-right:2px solid #c7ac88}
.guitar-input .guitar-input-key.is-sounding{background:#9be4ce;color:#183c32;box-shadow:inset 0 0 0 2px #245950}
.guitar-input .guitar-input-key.is-grip{outline:2px solid #f2bd7c;outline-offset:-3px}
.guitar-input-strum-section{align-content:start;border:1px solid #716656;border-radius:7px;background:#202d35;padding:5px}
.guitar-input-strum-header{justify-content:space-between}
.guitar-input-instructions,.guitar-input-warning{margin:0;font-size:.69rem;color:#e1c7aa}
.guitar-input-warning{color:#ffd0ac}
.guitar-input-strum-pad{display:grid;grid-template-rows:repeat(6,minmax(26px,1fr));background:#25343e;border:1px solid #607888;border-radius:6px;overflow:hidden;touch-action:none}
.guitar-input .guitar-input-strum-string{display:grid;grid-template-columns:20px minmax(0,1fr) 42px;align-items:center;gap:5px;padding:2px 5px;min-height:27px;border:0;border-radius:0;color:#f6e3c6;background:#233742;touch-action:none;font-size:.75rem}
.guitar-input-strum-string i{display:block;height:var(--string-thickness);background:#bda989;border-radius:5px}
.guitar-input .guitar-input-strum-string.is-sounding{background:#366d61;color:white;border-inline:3px solid #b8f4df}
.guitar-input-strum-string.is-muted i{opacity:.28}
.guitar-input-strokes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
@media(min-width:760px) and (orientation:landscape){
 .guitar-input-workspace{grid-template-columns:minmax(0,1.9fr) minmax(220px,1fr);align-items:start}
}
@media(max-height:550px) and (orientation:landscape){
 .guitar-input-workspace{grid-template-columns:minmax(0,1.5fr) minmax(150px,1fr);align-items:start}
 .guitar-input .guitar-input-key{min-height:33px}
 .guitar-input .guitar-input-strum-string{min-height:24px}
}
.guitar-input-harmony span{font-size:.8rem;color:#f6e8bd}
.guitar-input-harmony button[aria-pressed=true]{background:#edbe80;color:#272015}
.guitar-input .guitar-input-key.is-chord-tone:not(.is-sounding){box-shadow:inset 0 -3px #e4d493}
@media(min-width:730px){
 .guitar-input-compact .guitar-input-workspace{grid-template-columns:minmax(0,1.9fr) minmax(170px,1fr);align-items:start}
}
.guitar-input-tutor .guitar-input-workspace{grid-template-columns:minmax(0,1fr)}
.guitar-input .guitar-input-key.is-practice-target:not(.is-sounding){outline:2px solid #ffdf9f;outline-offset:-3px}
</style>
