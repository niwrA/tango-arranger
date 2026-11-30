<script setup lang="ts">
import {computed,nextTick,ref,watch} from 'vue';
import {isPlayableKeyActivation} from './playableKeyActivation';
import {instrumentFamily,instrumentRange,midiName,type Instrument} from './music';
import {PIANO_HIGH,PIANO_LOW,movePianoWindow} from './pianoRegisters';
import {fingerboardMidi,fingerboardStrings,fingerboardMaxFret,visibleFingerboardFrets} from './stringFingerboard';
import {isTutorHarmonicTouch,tutorFretStart,tutorPianoKeys,tutorPitchPads,tutorStringPress,type TutorHarmonicTouch,type TutorInputLocation} from './tutorPlayableSurface';

const props=defineProps<{
 instrument:Instrument;targetPitch?:number|null;registerPitches:readonly number[];
 heldPitches?:readonly number[];disabled?:boolean;targetStringMidi?:number;showTarget?:boolean;pianoPracticeFeedback?:ReadonlyMap<number,boolean>;
 /** Only Learn can temporarily expose an authored natural-harmonic touch. */
 harmonicTouch?:TutorHarmonicTouch;
 /** Record uses its explicit written-pitch bounds, not the score-following tutor window. */
 holdPianoWithKeyboard?:boolean;
 pianoCapture?:{bounds:readonly [number,number];range?:readonly [number,number];pitchUnavailable?:(pitch:number)=>boolean};
}>();
const emit=defineEmits<{
 down:[event:PointerEvent,pitch:number,location?:TutorInputLocation];
 up:[event:PointerEvent];
 move:[event:PointerEvent];
 'piano-range-shift':[semitones:number];
 'piano-range-toggle':[];
 tap:[event:MouseEvent,pitch:number,location?:TutorInputLocation];
 'piano-keyboard-hold':[event:KeyboardEvent|FocusEvent,pitch:number,pressed:boolean];
}>();
const family=computed(()=>instrumentFamily(props.instrument));
const strings=computed(()=>fingerboardStrings(props.instrument));
const maxFret=computed(()=>fingerboardMaxFret(props.instrument));
const range=computed(()=>instrumentRange(props.instrument));
const mode=computed(()=>family.value==='Piano'?'piano':strings.value.length?'strings':family.value==='Bandoneon'?'none':'pads');
const scorePitch=computed(()=>props.targetPitch??props.registerPitches.find(p=>Number.isInteger(p))??null);
const held=computed(()=>new Set(props.heldPitches??[]));
const showTarget=(pitch:number,stringMidi?:number)=>props.showTarget&&pitch===props.targetPitch&&
 (stringMidi===undefined||props.targetStringMidi===undefined||stringMidi===props.targetStringMidi);
const pianoStart=ref<number|null>(null),fretStart=ref<number|null>(null),padStart=ref<number|null>(null);
const pianoPan=ref<HTMLElement|null>(null),stringPanel=ref<HTMLElement|null>(null);
const panLeft=ref(0),panMax=ref(0);
function syncPianoPan(){
 const el=pianoPan.value;
 panLeft.value=el?.scrollLeft??0;
 panMax.value=el?Math.max(0,el.scrollWidth-el.clientWidth):0;
}
watch(pianoPan,(el,_old,onCleanup)=>{
 syncPianoPan();
 if(!el||typeof ResizeObserver==='undefined')return;
 const observer=new ResizeObserver(syncPianoPan);
 observer.observe(el);onCleanup(()=>observer.disconnect());
},{flush:'post'});
const stringWidth=ref(320);
const pointerIds=new Set<number>();
const pointerCount=ref(0);
// Do not move keys underneath a held chord when advancing to the next target.
const fixedPiano=ref<ReturnType<typeof tutorPianoKeys>|null>(null),fixedFrets=ref<number[]|null>(null),fixedPads=ref<number[]|null>(null);
const piano=computed(()=>fixedPiano.value??tutorPianoKeys(props.registerPitches,props.targetPitch??null,pianoStart.value,props.pianoCapture?.bounds));
const pianoLimits=computed(()=>props.pianoCapture?.range??[PIANO_LOW,PIANO_HIGH]);
const allCaptureKeys=computed(()=>!!props.pianoCapture&&piano.value.start===pianoLimits.value[0]&&piano.value.end===pianoLimits.value[1]);
const isFullPianoRange=computed(()=>pianoLimits.value[0]===PIANO_LOW&&pianoLimits.value[1]===PIANO_HIGH);
const pianoKeyDisabled=(pitch:number)=>props.disabled||props.pianoCapture?.pitchUnavailable?.(pitch)===true;
const fretCount=computed(()=>Math.min(9,Math.max(4,Math.floor((stringWidth.value-36)/42)-1)));
const physicalFrets=computed(()=>fixedFrets.value??visibleFingerboardFrets(fretStart.value??tutorFretStart(strings.value,scorePitch.value,props.targetStringMidi,fretCount.value,range.value,maxFret.value,props.harmonicTouch),fretCount.value));
const frets=computed(()=>[0,...physicalFrets.value]);
const padRange=computed<[number,number]>(()=>{
 const relevant=[...props.registerPitches,...(scorePitch.value===null?[]:[scorePitch.value])].filter(p=>Number.isInteger(p)&&p>=0&&p<=127);
 return [Math.min(range.value[0],...relevant),Math.max(range.value[1],...relevant)];
});
const pads=computed(()=>fixedPads.value??tutorPitchPads(scorePitch.value,padStart.value,padRange.value));
const stringPitch=(open:number,semitone:number)=>fingerboardMidi(open,semitone,range.value,maxFret.value);
const stringKeys=computed(()=>strings.value.map(string=>({string,keys:frets.value.map(fret=>{
 const {pitch,location}=tutorStringPress(string.midi,fret,stringPitch(string.midi,fret),props.harmonicTouch);
 return {fret,pitch,location,target:props.targetStringMidi!==undefined&&props.harmonicTouch
  ?isTutorHarmonicTouch(props.harmonicTouch,string.midi,fret):pitch!==null&&showTarget(pitch,string.midi)};
})})));
watch(stringPanel,(el,_old,onCleanup)=>{
 if(!el)return;
 if(el.clientWidth)stringWidth.value=el.clientWidth;
 if(typeof ResizeObserver==='undefined')return;
 const observer=new ResizeObserver(([entry])=>{if(entry?.contentRect.width)stringWidth.value=entry.contentRect.width;});
 observer.observe(el);onCleanup(()=>observer.disconnect());
},{flush:'post'});
watch(()=>props.instrument,()=>{pianoStart.value=null;fretStart.value=null;padStart.value=null;});

function keepPianoTargetVisible(){
 const pitch=props.targetPitch,el=pianoPan.value;
 if(pitch!==null&&pitch!==undefined&&el&&!props.pianoCapture&&pianoStart.value===null&&!pointerCount.value){
  const key=el.querySelector<HTMLElement>('[data-pitch="'+pitch+'"]');
  if(key){
   const margin=Math.min(22,el.clientWidth*.08);
   if(key.offsetLeft<el.scrollLeft+margin)el.scrollLeft=Math.max(0,key.offsetLeft-margin);
   else if(key.offsetLeft+key.offsetWidth>el.scrollLeft+el.clientWidth-margin)
    el.scrollLeft=key.offsetLeft+key.offsetWidth-el.clientWidth+margin;
  }
 }
 syncPianoPan();
}
watch([()=>props.targetPitch,pianoPan,piano,pointerCount],()=>void nextTick(keepPianoTargetVisible),{flush:'post'});
function adjustPiano(delta:number){
 const viewport=pianoPan.value,current=piano.value;
 // First pan over the current set of full-size keys (including on phones).
 if(viewport&&(delta<0?panLeft.value>1:panLeft.value<panMax.value-1)){
  viewport.scrollLeft+=Math.sign(delta)*viewport.clientWidth*.8;
  syncPianoPan();
  return;
 }
 // Overlap adjacent register pages so that all black keys are reachable.
 if(props.pianoCapture)emit('piano-range-shift',delta);
 else pianoStart.value=movePianoWindow(delta<0?current.start:current.end-15,delta,10);
 void nextTick(()=>{
  if(viewport)viewport.scrollLeft=delta<0?viewport.scrollWidth:0;
  syncPianoPan();
 });
}
function adjustFrets(delta:number){
 fretStart.value=Math.max(1,Math.min(maxFret.value-fretCount.value+1,physicalFrets.value[0]+delta));
}
function adjustPads(delta:number){padStart.value=pads.value[0]+delta;}
function follow(){
 pianoStart.value=null;fretStart.value=null;padStart.value=null;
 void nextTick(keepPianoTargetVisible);
}
function down(event:PointerEvent,pitch:number|null,location?:TutorInputLocation){
 if(props.disabled||event.button!==0||pitch===null||pointerIds.has(event.pointerId))return;
 if(!pointerIds.size){
  if(mode.value==='piano')fixedPiano.value=piano.value;
  if(mode.value==='strings')fixedFrets.value=physicalFrets.value;
  if(mode.value==='pads')fixedPads.value=pads.value;
 }
 pointerIds.add(event.pointerId);pointerCount.value=pointerIds.size;
 try{(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);}catch{/* Pointer may have ended before the browser captures it. */}
 emit('down',event,pitch,location);
}
function move(event:PointerEvent){if(pointerIds.has(event.pointerId))emit('move',event);}
function up(event:PointerEvent){
 if(!pointerIds.delete(event.pointerId))return;
 pointerCount.value=pointerIds.size;
 if(!pointerIds.size){fixedPiano.value=null;fixedFrets.value=null;fixedPads.value=null;}
 emit('up',event);
}
function tap(event:MouseEvent,pitch:number|null,location?:TutorInputLocation){
 // Pointer activation went through down/up. Native keyboard/AT click uses detail 0.
 if(!props.disabled&&isPlayableKeyActivation(event)&&pitch!==null)emit('tap',event,pitch,location);
}
function pianoKeyboardHold(event:KeyboardEvent,pitch:number,pressed:boolean){
 if(!props.holdPianoWithKeyboard||!['Enter',' '].includes(event.key)||pianoKeyDisabled(pitch))return;
 event.preventDefault();
 if(!event.repeat)emit('piano-keyboard-hold',event,pitch,pressed);
}
function pianoKeyboardBlur(event:FocusEvent,pitch:number){if(props.holdPianoWithKeyboard)emit('piano-keyboard-hold',event,pitch,false);}
function label(pitch:number){return midiName(pitch).replace('#','♯');}
</script>

<template>
 <section v-if="mode!=='none'" class="tutor-playable" aria-label="On-screen instrument">
  <div class="tutor-playable-header" :class="{'has-practice-cue':!!$slots['practice-cue']}">
   <slot name="practice-cue"/>
   <strong v-if="!$slots['practice-cue']">{{mode==='piano'?'Piano keyboard':mode==='strings'?'Playable fingerboard':'Pitch pads'}}</strong>
   <span v-if="mode==='piano'" class="tutor-playable-range">{{label(piano.start)}}–{{label(piano.end)}}</span>
   <span v-else-if="mode==='strings'" class="tutor-playable-range">Open + {{physicalFrets[0]}}–{{physicalFrets.at(-1)}}</span>
   <span v-else class="tutor-playable-range">{{label(pads[0])}}–{{label(pads.at(-1)!)}}</span>
   <div class="tutor-playable-register" role="group" :aria-label="mode==='strings'?'Fingerboard positions':'Pitch register'">
    <button v-if="mode==='piano'" type="button" class="secondary" aria-label="Lower piano register" title="Lower register"
      :disabled="disabled||pointerCount>0||(panLeft<=1&&piano.start<=pianoLimits[0])" @click="adjustPiano(-12)">‹</button>
    <button v-else-if="mode==='strings'" type="button" class="secondary" aria-label="Lower fingerboard positions" title="Lower positions"
      :disabled="disabled||pointerCount>0||physicalFrets[0]===1" @click="adjustFrets(-Math.max(3,fretCount-2))">‹</button>
    <button v-else type="button" class="secondary" aria-label="Lower pitch pads" title="Lower register"
      :disabled="disabled||pointerCount>0||pads[0]===padRange[0]" @click="adjustPads(-9)">‹</button>
    <button v-if="pianoCapture" type="button" class="secondary tutor-follow-button"
      :aria-label="allCaptureKeys?'Fit piano keys to screen':isFullPianoRange?'Show all 88 piano keys':'Show all keys for this part'"
      :disabled="disabled||pointerCount>0" :aria-pressed="allCaptureKeys" @click="emit('piano-range-toggle')">{{allCaptureKeys?'Fit keys':'All keys'}}</button>
    <button v-else type="button" class="secondary tutor-follow-button" aria-label="Follow the score register" title="Follow the score register"
      :aria-pressed="pianoStart===null&&fretStart===null&&padStart===null" :disabled="disabled||pointerCount>0" @click="follow">Follow</button>
    <button v-if="mode==='piano'" type="button" class="secondary" aria-label="Higher piano register" title="Higher register"
      :disabled="disabled||pointerCount>0||(panLeft>=panMax-1&&piano.end>=pianoLimits[1])" @click="adjustPiano(12)">›</button>
    <button v-else-if="mode==='strings'" type="button" class="secondary" aria-label="Higher fingerboard positions" title="Higher positions"
      :disabled="disabled||pointerCount>0||physicalFrets.at(-1)===maxFret" @click="adjustFrets(Math.max(3,fretCount-2))">›</button>
    <button v-else type="button" class="secondary" aria-label="Higher pitch pads" title="Higher register"
      :disabled="disabled||pointerCount>0||pads.at(-1)===padRange[1]" @click="adjustPads(9)">›</button>
   </div>
  </div>

  <div v-if="mode==='piano'" ref="pianoPan" tabindex="0" role="region" aria-label="Scrollable playable piano keyboard" class="tutor-piano-pan" @scroll.passive="syncPianoPan">
   <div class="tutor-piano" :style="{minWidth:piano.whiteCount*43+'px'}">
    <button v-for="key in piano.keys" :key="key.pitch" type="button" class="tutor-input-key tutor-piano-key"
      :data-practice-key-state="pianoPracticeFeedback?.has(key.pitch)?pianoPracticeFeedback.get(key.pitch)?'correct':'extra':pianoPracticeFeedback&&showTarget(key.pitch)?'target':undefined"
      :class="{'tutor-black-key':key.black,'is-held':held.has(key.pitch),'is-target':showTarget(key.pitch)}"
      :data-pitch="key.pitch" :style="{left:key.left+'%',width:key.width+'%'}"
      :aria-label="label(key.pitch)+' piano key'" :aria-pressed="held.has(key.pitch)" :disabled="pianoKeyDisabled(key.pitch)"
      @pointerdown.prevent="down($event,key.pitch)" @pointermove.prevent="move" @pointerup="up" @pointercancel="up" @lostpointercapture="up"
      @keydown="pianoKeyboardHold($event,key.pitch,true)" @keyup="pianoKeyboardHold($event,key.pitch,false)" @blur="pianoKeyboardBlur($event,key.pitch)"
      @click="tap($event,key.pitch)"><span><b v-if="pianoPracticeFeedback?.has(key.pitch)" aria-hidden="true">{{pianoPracticeFeedback.get(key.pitch)?'✓ ':'× '}}</b>{{label(key.pitch)}}</span></button>
   </div>
  </div>

  <div v-else-if="mode==='strings'" ref="stringPanel" class="tutor-fingerboard" role="group" :aria-label="family==='Guitar'?'Playable guitar strings and frets':'Playable strings and semitone positions'"
    :style="{'--tutor-fret-count':frets.length}">
   <div class="tutor-string-row tutor-fret-labels" aria-hidden="true">
    <span>String</span><span v-for="fret in frets" :key="fret">{{fret===0?'Open':fret}}</span>
   </div>
   <div v-for="{string,keys} in stringKeys" :key="string.midi" class="tutor-string-row">
    <strong>{{label(string.midi)}}</strong>
    <template v-for="{fret,pitch,location,target} in keys" :key="fret">
     <button v-if="pitch!==null" type="button" class="tutor-input-key tutor-string-key"
       :class="{'is-open':fret===0,'is-held':held.has(pitch),'is-target':target}"
       :aria-label="label(pitch)+' on '+label(string.midi)+' string'+(location.harmonic?' · touch harmonic at fret '+fret:fret===0?' (open)':family==='Guitar'?' · fret '+fret:' · '+fret+' semitones')"
       :aria-pressed="held.has(pitch)" :disabled="disabled"
       @pointerdown.prevent="down($event,pitch,location)" @pointerup="up"
       @pointercancel="up" @lostpointercapture="up" @click="tap($event,pitch,location)">{{label(pitch)}}<span v-if="location.harmonic" aria-hidden="true"> ◇</span></button>
     <span v-else class="tutor-unavailable-stop" aria-hidden="true">·</span>
    </template>
   </div>
  </div>

  <div v-else class="tutor-pitch-pads" role="group" aria-label="Playable concert pitches">
   <button v-for="pitch in pads" :key="pitch" type="button" class="tutor-input-key tutor-pitch-pad"
     :class="{'is-held':held.has(pitch),'is-target':showTarget(pitch)}" :aria-label="label(pitch)+' pitch pad'"
     :aria-pressed="held.has(pitch)" :disabled="disabled"
     @pointerdown.prevent="down($event,pitch)" @pointerup="up" @pointercancel="up" @lostpointercapture="up"
     @click="tap($event,pitch)">{{label(pitch)}}</button>
  </div>
 </section>
</template>

<style scoped>
.tutor-playable-header.has-practice-cue{flex-wrap:nowrap;gap:clamp(3px,1vw,8px);min-width:0}
.has-practice-cue .tutor-playable-range,.has-practice-cue .tutor-playable-register{order:1;flex:none}
@media(max-width:500px){
 .has-practice-cue .tutor-playable-range{display:none}
 .has-practice-cue .tutor-playable-register{gap:2px}
 .has-practice-cue .tutor-playable-register button{padding-inline:4px}
}

.tutor-playable{display:grid;gap:6px;min-width:0;width:100%;max-width:100%;margin-inline:auto}
.tutor-playable-header,.tutor-playable-register{display:flex;align-items:center;gap:6px;min-width:0}
.tutor-playable-header{flex-wrap:wrap}
.tutor-playable-header strong{font-size:.9rem}
.tutor-playable-range{font-size:.75rem;color:#adbfce;white-space:nowrap}
.tutor-playable-register{margin-left:auto;gap:3px}
.tutor-playable-register button{padding:4px 8px;min-width:38px;min-height:40px;line-height:1}
.tutor-playable-register button[aria-pressed=true]{background:#254e4e;color:#e7f9f7;border-color:#5d9c93}
.tutor-input-key{touch-action:none;user-select:none;-webkit-user-select:none;border-radius:5px;box-sizing:border-box;min-width:0;padding:0;font-weight:750;white-space:nowrap}
.tutor-input-key:focus-visible{outline:2px solid #ffe5ab;outline-offset:-3px;z-index:4}
.tutor-piano-pan{border:1px solid #748a9b;border-radius:7px;min-width:0;overflow:auto;overscroll-behavior-x:contain}
.tutor-piano{position:relative;width:100%;height:var(--piano-key-height,clamp(105px,19dvh,168px));background:#172936}
.tutor-piano-key{position:absolute;top:0;height:100%;display:flex;align-items:flex-end;justify-content:center;color:#26384a;background:#f4f0e7;border:0;border-right:1px solid #8594a2;border-radius:0 0 4px 4px;padding-bottom:7px;font-size:.76rem}
.tutor-piano-key.tutor-black-key{z-index:2;height:62%;color:#edf1f5;background:#233543;border:1px solid #697e90;border-top:0;font-size:.65rem}
.tutor-piano-key.tutor-black-key:focus-visible{z-index:3}
.tutor-fingerboard{padding:5px 3px;display:grid;gap:4px;border:1px solid #425e70;border-radius:7px;background:#152b39}
.tutor-string-row{display:grid;grid-template-columns:32px repeat(var(--tutor-fret-count),minmax(0,1fr));align-items:center;gap:2px;text-align:center}
.tutor-string-row strong,.tutor-fret-labels{font-size:.69rem;color:#bfd3e1}
.tutor-string-key,.tutor-pitch-pad{min-height:43px;color:#eef4f7;background:#29495e;border:1px solid #6b859a;font-size:.74rem}
.tutor-string-key.is-open{background:#30454c;border-color:#9aab9d}
.tutor-unavailable-stop{color:#658090}
.tutor-pitch-pads{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}
.tutor-input-key.is-target{box-shadow:inset 0 0 0 2px #eab978}
.tutor-input-key.is-held{color:#133b35;background:#83dfcb;box-shadow:inset 0 0 0 2px #398a79}
.tutor-piano-key[data-practice-key-state=extra]{color:#691f25;background:#ffc4c3;box-shadow:inset 0 0 0 2px #a23e48}
.tutor-input-key:disabled{opacity:.65;cursor:not-allowed}
@media(max-width:460px){.tutor-playable-header strong{font-size:.84rem}.tutor-playable-range{font-size:.69rem}.tutor-string-key{font-size:.68rem}}
</style>
