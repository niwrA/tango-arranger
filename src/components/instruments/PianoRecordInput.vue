<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,watch} from 'vue';
import PianoChordStrips from './PianoChordStrips.vue';
import {pianoPlayableStrip,type PianoChordZone,type PianoVoicingCount} from '../../pianoChordStrips';
import type {SmartHarmony} from '../../smartHarmony';
import TutorPlayableSurface from '../../TutorPlayableSurface.vue';
import {midiName} from '../../music';
import {pianoManualChord,pianoOctaveNotes,pianoSurfaceVelocity,type PianoChordQuality,type PianoOctaves} from '../../pianoRecordModel';
import type {RecordSurfaceAttack,RecordSurfaceRelease} from '../../recordInstrumentEvents';

type Hand=0|1|2;
type Key={id:string;pitch:number;hand:Hand};
type Config={bounds:readonly [number,number];range:readonly [number,number]};
const props=defineProps<{config:Config;registerPitches:readonly number[];targetPitch:number;setupLocked?:boolean;chords?:readonly SmartHarmony[];currentChord?:string;transpose?:number;splitPitch?:number}>();
const emit=defineEmits<{attack:[event:RecordSurfaceAttack];release:[event:RecordSurfaceRelease];
 pedal:[down:boolean,at:number];shift:[delta:number];toggle:[]}>();
const split=defineModel<boolean>('split',{required:true});
const adjustment=ref(84),positionVelocity=ref(false),pedalMode=ref<'hold'|'toggle'>('hold'),pedal=ref(false);
const chordRoot=ref(60),chordQuality=ref<PianoChordQuality>('major');
const chord=computed(()=>pianoManualChord(chordRoot.value,chordQuality.value,props.config.range));
const chordRoots=computed(()=>Array.from({length:28},(_,i)=>48+i));
const down=ref<Key[]>([]);
const octaves=ref<Record<Hand,PianoOctaves>>({0:'off',1:'off',2:'off'});
const pianoView=ref<'keys'|'chords'>('keys');
const voicings=ref<PianoVoicingCount>(5);
const paging=ref({earlier:false,later:false});
function setOverflow(earlier:boolean,later:boolean){paging.value={earlier,later};}
const strips=computed(()=>(props.chords??[]).map(h=>pianoPlayableStrip(h,props.config.range,props.transpose??0,props.splitPitch??60)));
const chordSurface=ref<{clearSweeps:()=>void;page:(direction:number)=>void}|null>(null);
const stripOwners=ref(new Map<number,string>());
const heldZones=computed(()=>new Set(stripOwners.value.values()));
function setView(view:'keys'|'chords'){
 if(view===pianoView.value)return;
 cancelGestures();pianoView.value=view;
}
const contacts=new Map<number,Key[]>(),movingKeys=new Set<number>(),keyboardContacts=new Map<string,Key[]>();let id=0,pedalOwner:number|undefined;
const left=ref(43),right=ref(60),full=ref<Record<number,boolean>>({1:false,2:false});
const hands=computed<Hand[]>(()=>split.value?[2,1]:[0]);
const stamp=(e:Event)=>e.timeStamp||performance.now();
function bounds(hand:Hand):Config{
 if(!hand)return props.config;
 const [lo,hi]=props.config.range,base=hand===1?right.value:left.value;
 const start=Math.max(lo,Math.min(hi-17,base));
 return {range:props.config.range,bounds:full.value[hand]?props.config.range:[start,Math.min(hi,start+17)]};
}
function shift(hand:Hand,delta:number){
 if(!hand){emit('shift',delta);return;}
 const cursor=hand===1?right:left,[lo,hi]=props.config.range;
 cursor.value=Math.max(lo,Math.min(hi-17,cursor.value+delta));full.value={...full.value,[hand]:false};
}
function toggle(hand:Hand){if(!hand)emit('toggle');else full.value={...full.value,[hand]:!full.value[hand]};}
function velocity(e:PointerEvent,target=e.currentTarget as HTMLElement){
 return contactVelocity(e.clientY,target);
}
function contactVelocity(y:number,target:HTMLElement){
 const box=target.getBoundingClientRect();
 return pianoSurfaceVelocity(adjustment.value,positionVelocity.value?(y-box.top)/Math.max(1,box.height):undefined);
}
function playable(pitch:number){return Number.isInteger(pitch)&&pitch>=props.config.range[0]&&pitch<=props.config.range[1];}
function begin(hand:Hand,pitch:number,at:number,v:number,monitorDelay=0):Key|undefined{
 if(!playable(pitch)||down.value.some(k=>k.hand===hand&&k.pitch===pitch))return;
 const key={id:'piano-'+(++id),pitch,hand};down.value=[...down.value,key];
 emit('attack',{id:key.id,physicalKey:'piano:'+hand+':'+pitch,pitch,at,velocity:v,
  pianoSurface:true,...(monitorDelay?{pianoMonitorDelay:monitorDelay}:{}),...(hand===0?{}:{staffOverride:hand})});return key;
}
function end(key:Key,at:number,cancelled=false){
 down.value=down.value.filter(k=>k.id!==key.id);emit('release',{id:key.id,at,cancelled});
}
function beginKeys(hand:Hand,pitch:number,at:number,v:number):Key[]{
 const primary=begin(hand,pitch,at,v);if(!primary)return [];
 const octave=pianoOctaveNotes(pitch,octaves.value[hand],props.config.range)[1];
 const second=octave===undefined?undefined:begin(hand,octave,at,v);
 return second?[primary,second]:[primary];
}
function keyDown(e:PointerEvent,hand:Hand,pitch:number){
 if(contacts.has(e.pointerId))return;
 const keys=beginKeys(hand,pitch,stamp(e),velocity(e));
 if(keys.length){contacts.set(e.pointerId,keys);movingKeys.add(e.pointerId);}
}
function keyMove(e:PointerEvent){
 const keys=contacts.get(e.pointerId);if(!keys?.length||!movingKeys.has(e.pointerId))return;
 const [old]=keys;
 const found=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLButtonElement>('.tutor-piano-key');
 if(!found||found.disabled||Number(found.closest<HTMLElement>('[data-piano-hand]')?.dataset.pianoHand)!==old.hand)return;
 const pitch=Number(found.dataset.pitch);
 if(!playable(pitch)||pitch===old.pitch||down.value.some(k=>k.hand===old.hand&&k.pitch===pitch&&!keys.some(owned=>owned.id===k.id)))return;
 const at=stamp(e);
 for(const key of keys)end(key,at);
 const next=beginKeys(old.hand,pitch,at,velocity(e,found));
 if(next.length)contacts.set(e.pointerId,next);else{contacts.delete(e.pointerId);movingKeys.delete(e.pointerId);}
}
function contactEnd(e:PointerEvent){releaseContact(e.pointerId,stamp(e),e.type!=='pointerup');}
function releaseContact(pointer:number,at:number,cancelled:boolean){
 const keys=contacts.get(pointer);if(!keys)return;
 contacts.delete(pointer);movingKeys.delete(pointer);
 const strip=stripOwners.value.delete(pointer);
 for(const key of keys){
  // Other chord buttons can still own this physical note.
  if(strip&&[...stripOwners.value.keys()].some(pointer=>contacts.get(pointer)?.some(k=>k.id===key.id)))continue;
  end(key,at,cancelled);
 }
}
function keyboardTap(e:MouseEvent,hand:Hand,pitch:number,doubled=true){
 if(e.detail!==0)return;
 const at=stamp(e);
 if(doubled){for(const key of beginKeys(hand,pitch,at,adjustment.value))end(key,at+85);}
 else{const key=begin(hand,pitch,at,adjustment.value);if(key)end(key,at+85);}
}
function keyboardHold(e:KeyboardEvent|FocusEvent,hand:Hand,pitch:number,pressed:boolean){
 const identity=hand+':'+pitch;
 if(pressed){
  if(keyboardContacts.has(identity))return;
  const keys=beginKeys(hand,pitch,stamp(e),adjustment.value);if(keys.length)keyboardContacts.set(identity,keys);
 }else{
  const keys=keyboardContacts.get(identity);if(!keys)return;
  keyboardContacts.delete(identity);for(const key of keys)end(key,stamp(e),e.type==='blur');
 }
}
function chordDown(e:PointerEvent){
 if(e.button!==0||contacts.has(e.pointerId))return;
 const keys=chord.value.flatMap(p=>begin(split.value?1:0,p,stamp(e),velocity(e))??[]);
 if(!keys.length)return;contacts.set(e.pointerId,keys);
 try{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);}catch{/* ended touch */}
}
function chordClick(e:MouseEvent){if(e.detail===0)for(const pitch of chord.value)keyboardTap(e,split.value?1:0,pitch,false);}
function stripDown(e:PointerEvent,zone:PianoChordZone,zoneKey:string){
 if(e.button!==0||contacts.has(e.pointerId))return;
 if(!engageStrip(e.pointerId,zone,zoneKey,stamp(e),velocity(e)))return;
 try{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);}catch{/* Window release is the fallback. */}
}
function engageStrip(pointer:number,zone:PianoChordZone,zoneKey:string,at:number,v:number,monitorDelay=0){
 const keys=zone.pitches.flatMap(p=>down.value.find(k=>k.hand===zone.hand&&k.pitch===p)??begin(zone.hand,p,at,v,monitorDelay)??[]);
 if(!keys.length)return false;
 contacts.set(pointer,keys);stripOwners.value.set(pointer,zoneKey);
 return true;
}
function stripSweep(pointer:number,zone:PianoChordZone,zoneKey:string,at:number,y:number,target:HTMLButtonElement,monitorDelay:number){
 const previous=stripOwners.value.get(pointer);
 if(previous===undefined||previous===zoneKey)return;
 releaseContact(pointer,at,false);
 engageStrip(pointer,zone,zoneKey,at,contactVelocity(y,target),monitorDelay);
}
function stripTap(e:MouseEvent,zone:PianoChordZone){if(e.detail===0)for(const pitch of zone.pitches)keyboardTap(e,zone.hand,pitch,false);}
function setPedal(value:boolean,at:number){
 if(pedal.value===value)return;pedal.value=value;emit('pedal',value,at);
}
function pedalDown(e:PointerEvent){
 if(e.button!==0||pedalOwner!==undefined)return;
 if(pedalMode.value==='toggle'){setPedal(!pedal.value,stamp(e));return;}
 pedalOwner=e.pointerId;setPedal(true,stamp(e));try{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);}catch{/* ended touch */}
}
function pedalUp(e:PointerEvent){
 if(e.pointerId!==pedalOwner)return;pedalOwner=undefined;setPedal(false,stamp(e));
}
function pedalKey(e:KeyboardEvent,isDown:boolean){
 if(![' ','Enter'].includes(e.key))return;e.preventDefault();
 if(e.repeat)return;
 if(pedalMode.value==='toggle'){if(isDown)setPedal(!pedal.value,stamp(e));return;}
 pedalOwner=isDown?-1:undefined;setPedal(isDown,stamp(e));
}
function resetPedal(){pedalOwner=undefined;setPedal(false,performance.now());}
function cancelGestures(){
 const at=performance.now();
 for(const k of down.value)end(k,at,true);
 contacts.clear();movingKeys.clear();keyboardContacts.clear();stripOwners.value.clear();chordSurface.value?.clearSweeps();resetPedal();
}
watch(split,cancelGestures,{flush:'sync'});watch(pedalMode,resetPedal,{flush:'sync'});
function windowPointerEnd(event:PointerEvent){contactEnd(event);pedalUp(event);}
function cancelOnTextSelection(){
 // iOS can open text selection while another finger is still playing and
 // take over that touch without delivering its expected pointer-up event.
 if(!contacts.size&&pedalOwner===undefined)return;
 const selection=document.getSelection();
 if(selection&&!selection.isCollapsed)cancelGestures();
}
function cancelWhenHidden(){if(document.hidden)cancelGestures();}
onMounted(()=>{
 window.addEventListener('blur',cancelGestures);
 window.addEventListener('pagehide',cancelGestures);
 document.addEventListener('selectionchange',cancelOnTextSelection);
 document.addEventListener('visibilitychange',cancelWhenHidden);
 for(const type of ['pointerup','pointercancel'] as const)window.addEventListener(type,windowPointerEnd,true);
});
onBeforeUnmount(()=>{
 window.removeEventListener('blur',cancelGestures);
 window.removeEventListener('pagehide',cancelGestures);
 document.removeEventListener('selectionchange',cancelOnTextSelection);
 document.removeEventListener('visibilitychange',cancelWhenHidden);
 for(const type of ['pointerup','pointercancel'] as const)window.removeEventListener(type,windowPointerEnd,true);
 cancelGestures();
});
defineExpose({cancelGestures});
</script>
<template>
 <section class="piano-record" aria-label="Expressive piano recording">
  <div class="piano-toolbar">
   <div v-if="chords?.length" class="piano-view" role="group" aria-label="Piano view">
    <button type="button" class="secondary" :aria-pressed="pianoView==='keys'" @click="setView('keys')">Keys</button>
    <button type="button" class="secondary" :aria-pressed="pianoView==='chords'" @click="setView('chords')">Chords</button>
   </div>
   <label v-if="pianoView==='keys'" class="split-hands"><input v-model="split" type="checkbox" :disabled="setupLocked" aria-label="Split into left and right hands"/> Split hands</label>
   <label v-else class="inversion-count">Voicings <select v-model.number="voicings" aria-label="Inversions">
     <option v-for="count in [1,3,5,7]" :key="count" :value="count">{{count}}</option>
   </select></label>
   <details class="piano-touch">
    <summary>Touch</summary>
    <div class="piano-record-controls piano-touch-options">
     <label>Velocity <input v-model.number="adjustment" type="range" min="1" max="127"/><output>{{adjustment}}</output></label>
     <label><input v-model="positionVelocity" type="checkbox"/> Position-sensitive velocity</label>
    </div>
   </details>
   <div v-if="pianoView==='chords'&&(paging.earlier||paging.later)" class="piano-paging" role="group" aria-label="Browse chord strips">
    <button class="secondary" type="button" aria-label="Earlier piano chords" :disabled="!paging.earlier" @click="chordSurface?.page(-1)">‹</button>
    <button class="secondary" type="button" aria-label="Later piano chords" :disabled="!paging.later" @click="chordSurface?.page(1)">›</button>
   </div>
  </div>
  <PianoChordStrips ref="chordSurface" v-if="pianoView==='chords'&&strips.length" :count="voicings" :strips="strips" :current="currentChord" :held="heldZones" :transpose="transpose??0"
   @down="stripDown" @up="contactEnd" @sweep="stripSweep" @tap="stripTap" @overflow="setOverflow"/>
  <template v-else>
  <div v-for="hand in hands" :key="hand" :data-piano-hand="hand" role="group" :aria-label="hand===2?'Left hand keyboard':hand===1?'Right hand keyboard':'Piano keyboard'">
   <div class="piano-hand-head">
    <strong v-if="hand">{{hand===2?'Left hand':'Right hand'}}</strong>
    <label>{{hand===2?'Bass octaves':hand===1?'Melody octaves':'Octaves'}}
     <select v-model="octaves[hand]">
      <option value="off">Off</option><option value="down">Down</option><option value="up">Up</option>
     </select>
    </label>
   </div>
   <TutorPlayableSurface instrument="Piano" :register-pitches="registerPitches" :target-pitch="targetPitch" show-target
     :held-pitches="down.filter(k=>k.hand===hand).map(k=>k.pitch)" :piano-capture="bounds(hand)" hold-piano-with-keyboard
     @down="(e,p)=>keyDown(e,hand,p)" @move="keyMove" @up="contactEnd" @tap="(e,p)=>keyboardTap(e,hand,p)" @piano-keyboard-hold="(e,p,pressed)=>keyboardHold(e,hand,p,pressed)"
     @piano-range-shift="delta=>shift(hand,delta)" @piano-range-toggle="toggle(hand)"/>
  </div>
  <div class="piano-record-controls" role="group" aria-label="Manual chord pad">
   <label>Chord root <select v-model.number="chordRoot"><option v-for="root in chordRoots" :key="root" :value="root">{{midiName(root)}}</option></select></label>
   <label>Quality <select v-model="chordQuality"><option value="major">Major</option><option value="minor">Minor</option><option value="dominant7">Dominant 7</option><option value="diminished">Diminished</option></select></label>
   <button type="button" class="secondary pedal" :disabled="!chord.length"
    @pointerdown.prevent="chordDown" @pointerup="contactEnd" @pointercancel="contactEnd" @lostpointercapture="contactEnd" @click="chordClick">Play chord</button>
  </div>
  </template>
  <div class="piano-pedal-tray">
   <label>Sustain mode <select v-model="pedalMode"><option value="hold">Hold</option><option value="toggle">Latch</option></select></label>
   <button type="button" class="sustain-pedal" aria-label="Sustain pedal" :aria-pressed="pedal"
    @pointerdown.prevent="pedalDown" @pointerup="pedalUp" @pointercancel="pedalUp" @lostpointercapture="pedalUp"
    @click="$event.detail===0&&pedalMode==='toggle'&&setPedal(!pedal,stamp($event))" @keydown="pedalKey($event,true)" @keyup="pedalKey($event,false)" @blur="pedalOwner===-1&&resetPedal()">
    <svg viewBox="0 0 28 19" aria-hidden="true"><path d="M11 2h6l2 6 5 2c2 1 2 6-1 6H5c-3 0-3-5-1-6l5-2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 12h12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
    <span>Sustain</span>
   </button>
  </div>
 </section>
</template>
<style scoped>
.piano-record{display:grid;min-width:0;width:100%;gap:6px}
.piano-record :deep(.tutor-piano-key),.piano-record .sustain-pedal,.piano-record .pedal{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.piano-toolbar{position:relative;z-index:4;display:flex;align-items:center;gap:.4rem;flex-wrap:wrap;min-width:0}
.piano-toolbar label{display:inline-flex;gap:.27rem;align-items:center;white-space:nowrap;margin:0}
.piano-toolbar :is(select,input){width:auto;margin:0}
.piano-view,.piano-paging{display:inline-flex;flex:none}
.piano-view button,.piano-paging button{font:inherit;min-height:38px;margin:0;padding:.25rem .55rem}
.piano-view button+button,.piano-paging button+button{margin-left:-1px}
.piano-view button:first-child,.piano-paging button:first-child{border-top-right-radius:0;border-bottom-right-radius:0}
.piano-view button:last-child,.piano-paging button:last-child{border-top-left-radius:0;border-bottom-left-radius:0}
.piano-view button[aria-pressed=true]{background:#f2cb96;color:#261a12;border-color:#b77b41;z-index:1;font-weight:700;text-decoration:underline;text-underline-offset:.15em}
.piano-paging button{min-width:32px}
.piano-paging{margin-inline-start:auto}
.piano-touch[open]{z-index:2}
.piano-touch summary{cursor:pointer;padding:.35rem .3rem;min-height:38px;display:flex;align-items:center}
.piano-touch summary::after{content:'▾';margin-inline-start:.2rem}
.piano-touch-options{position:absolute;top:calc(100% + 2px);left:0;z-index:5;background:#24323e;color:#fff;border:1px solid #72808b;border-radius:.4rem;padding:.5rem}
.piano-record-controls{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.piano-record-controls label,.piano-hand-head label,.piano-pedal-tray label{display:inline-flex;align-items:center;gap:4px;font-size:.8rem}
.piano-record-controls :is(input,select),.piano-hand-head select,.piano-pedal-tray select{margin:0;width:auto}
.piano-record-controls input[type=range]{width:min(7rem,22vw)}
.pedal{touch-action:none;min-height:42px}
.piano-hand-head,.piano-pedal-tray{display:flex;align-items:center;justify-content:space-between;gap:.5rem}
.piano-hand-head:not(:has(strong)){justify-content:flex-start}
.piano-pedal-tray{justify-content:flex-end;padding:.15rem .35rem}
.sustain-pedal{min-width:7.5rem;min-height:45px;display:inline-flex;justify-content:center;align-items:center;gap:.35rem;touch-action:none;color:#382b20;background:#e4c28c;border:1px solid #936c40;border-radius:.45rem .45rem .85rem .85rem;box-shadow:inset 0 1px #fcedd1,inset 0 -4px #bc935b}
.sustain-pedal svg{width:1.5rem;flex:none}
.sustain-pedal[aria-pressed=true]{background:#b79162;color:#21180f;box-shadow:inset 0 2px 3px #795633}
.sustain-pedal:focus-visible{outline:2px solid var(--piano-pedal-focus,#9c5720);outline-offset:2px}
[data-piano-hand]:not([data-piano-hand="0"]) :deep(.tutor-piano){height:clamp(61px,10dvh,105px)}
</style>
