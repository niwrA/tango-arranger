<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,watch} from 'vue';
import {fingerboardMidi,fingerboardStrings,visibleFingerboardFrets} from '../../stringFingerboard';
import {bowedBassTargets,bowedChordPair} from '../../bowedHarmony';
import {pitchClass,type SmartHarmony} from '../../smartHarmony';
import {midiName} from '../../music';
import {classifyViolinCapture,type ViolinCaptureMode,type ViolinCaptureSample} from '../../violinCapture';
import type {InstrumentPracticeCue} from '../../interactiveInstrument';
import type {RecordSurfaceAttack,RecordSurfaceRelease} from '../../recordInstrumentEvents';

const props=defineProps<{instrument:string;range:[number,number];compact?:boolean;disabled?:boolean;practice?:InstrumentPracticeCue;chords?:readonly SmartHarmony[];currentChord?:string}>();
const emit=defineEmits<{attack:[event:RecordSurfaceAttack];release:[event:RecordSurfaceRelease];expression:[value:number,at:number];pitch:[id:string,pitch:number]}>();
type Direction='up'|'down';
type Style='arco'|'pizzicato'|'marcato'|'tremolo';
type Position={stringMidi:number;pitch:number};
type InputVoice=Position&{id:string;style:Style;samples:ViolinCaptureSample[]};
const strings=computed(()=>fingerboardStrings(props.instrument));
const bass=computed(()=>props.instrument.startsWith('Contrabass'));
const width=computed(()=>props.compact?7:10);
const first=ref(0),frets=computed(()=>first.value?[0,...visibleFingerboardFrets(first.value,width.value-1)]:visibleFingerboardFrets(0,width.value));
const mode=ref<'tap'|'bow'>('tap'),style=ref<Style>('arco'),gesture=ref<ViolinCaptureMode>('notes');
const direction=ref<Direction>('down'),rearticulate=ref(false),force=ref(1);
const harmonyView=ref(false),selectedChord=ref('');
const harmony=computed(()=>props.chords?.find(h=>h.symbol===selectedChord.value)??props.chords?.find(h=>h.symbol===props.currentChord)??props.chords?.[0]);
const doubleStop=computed(()=>harmonyView.value&&harmony.value?bowedChordPair(props.instrument,props.range,harmony.value):[]);
const bassTargets=computed(()=>harmonyView.value&&harmony.value?bowedBassTargets(props.instrument,props.range,harmony.value):[]);
function loadDoubleStop(){
 if(doubleStop.value.length!==2||sounding.value.length)return;
 mode.value='bow';if(style.value==='pizzicato')style.value='arco';
 selected.value=doubleStop.value.map(p=>({...p}));
 presetStrings=new Set(selected.value.map(p=>p.stringMidi));
}
function highlighted(pitch:number|null){
 if(pitch===null||!harmonyView.value||!harmony.value)return false;
 const pc=pitchClass(pitch);
 return harmony.value.pitchClasses.includes(pc)||harmony.value.bass===pc;
}
const selected=ref<Position[]>([]),sounding=ref<Position[]>([]);
let presetStrings=new Set<number>();
function clearPreset(){
 if(!presetStrings.size)return;
 selected.value=selected.value.filter(p=>!presetStrings.has(p.stringMidi));
 presetStrings.clear();
}
watch(()=>harmony.value?.symbol,clearPreset,{flush:'sync'});
const pointerVoices=new Map<number,InputVoice>(),bowVoices=new Map<number,InputVoice>(),fingerOwners=new Map<number,number>();
let sequence=0,bowPointer:number|undefined,lastMotion:{x:number;at:number;anchor:number}|undefined;
function at(event:Event){return event.timeStamp>0?event.timeStamp:performance.now();}
function sync(){sounding.value=[...pointerVoices.values(),...bowVoices.values()].map(({stringMidi,pitch})=>({stringMidi,pitch}));}
function start(position:Position,now:number,x:number):InputVoice{
 const id='bowed-'+(++sequence),v={...position,id,style:style.value,samples:[{pitch:position.pitch,x,t:now}]};
 emit('attack',{id,at:now,pitch:v.pitch,stringMidi:v.stringMidi,physicalKey:'bowed:'+v.stringMidi,
  velocity:v.style==='marcato'?106:84,technique:v.style==='pizzicato'?'pizzicato':'arco',
  bowExpression:v.style==='pizzicato'?1:force.value,
  ...(v.style!=='pizzicato'?{bowDirection:direction.value}:{}),
  ...(v.style==='marcato'?{accent:true}:{}),
  ...(v.style==='tremolo'?{bowedTremolo:{strokes:3,mode:'unmeasured',rateHz:14}}:{})});
 return v;
}
function end(v:InputVoice,now:number,cancelled=false){
 emit('release',{id:v.id,at:now,cancelled,damped:v.style==='pizzicato',
  ...(!cancelled&&v.style!=='pizzicato'?{stringGesture:classifyViolinCapture(v.samples,gesture.value)}:{})});
}
function takePointer(e:PointerEvent){try{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);}catch{/* Pointer already ended. */}}
function select(position:Position,now:number,x:number){
 const previous=selected.value.find(p=>p.stringMidi===position.stringMidi);
 const rest=selected.value.filter(p=>p.stringMidi!==position.stringMidi);
 if(previous?.pitch!==position.pitch&&rest.some(p=>Math.abs(strings.value.findIndex(s=>s.midi===p.stringMidi)-strings.value.findIndex(s=>s.midi===position.stringMidi))!==1))return;
 if(previous?.pitch!==position.pitch&&rest.length>=2)return;
 presetStrings.delete(position.stringMidi);
 selected.value=[...rest,...(previous?.pitch===position.pitch?[]:[position])];
 if(bowPointer===undefined)return;
 const voice=bowVoices.get(position.stringMidi);
 if(voice){end(voice,now);bowVoices.delete(position.stringMidi);}
 if(previous?.pitch!==position.pitch)bowVoices.set(position.stringMidi,start(position,now,x));
 sync();
}
function fingerDown(e:PointerEvent,stringMidi:number,pitch:number){
 if(props.disabled||e.button!==0||pointerVoices.has(e.pointerId))return;
 const p={stringMidi,pitch};
 if(mode.value==='bow'&&style.value!=='pizzicato'){if([...fingerOwners.values()].includes(stringMidi))return;fingerOwners.set(e.pointerId,stringMidi);select(p,at(e),e.clientX);takePointer(e);return;}
 if(pointerVoices.size>=2||[...pointerVoices.values()].some(p=>Math.abs(strings.value.findIndex(s=>s.midi===p.stringMidi)-strings.value.findIndex(s=>s.midi===stringMidi))!==1))return;
 pointerVoices.set(e.pointerId,start(p,at(e),e.clientX));takePointer(e);sync();
}
function cellAt(e:PointerEvent,stringMidi:number){
 const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLButtonElement>('.bowed-position');
 return hit&&!hit.disabled&&Number(hit.dataset.stringMidi)===stringMidi?Number(hit.dataset.pitch):undefined;
}
function trace(v:InputVoice,pitch:number,e:PointerEvent){
 const sample={pitch,x:e.clientX,t:at(e)},last=v.samples.at(-1)!;
 if(sample.pitch===last.pitch&&Math.abs(sample.x-last.x)<2&&sample.t-last.t<24)return;
 v.samples.push(sample);
 if(gesture.value==='slide'||gesture.value==='sirena'||gesture.value==='latigo')emit('pitch',v.id,pitch);
 if(gesture.value==='vibrato')emit('pitch',v.id,v.pitch+Math.sin((sample.x-v.samples[0].x)/18)*.26);
 if(v.samples.length>160)v.samples.splice(1,1);
}
function fingerMove(e:PointerEvent,stringMidi:number){
 const pitch=cellAt(e,stringMidi);
 if(pitch===undefined)return;
 const v=pointerVoices.get(e.pointerId)??(bowPointer===undefined||fingerOwners.get(e.pointerId)!==stringMidi?undefined:bowVoices.get(stringMidi));
 if(v&&v.style!=='pizzicato')trace(v,pitch,e);
}
function fingerUp(e:PointerEvent,stringMidi:number){
 if(fingerOwners.has(e.pointerId)){if(e.type==='pointerup')fingerMove(e,stringMidi);fingerOwners.delete(e.pointerId);return;}
 const v=pointerVoices.get(e.pointerId);if(!v)return;
 if(e.type==='pointerup')fingerMove(e,stringMidi);
 pointerVoices.delete(e.pointerId);end(v,at(e),e.type!=='pointerup');sync();
}
function fingerKey(e:MouseEvent,stringMidi:number,pitch:number){
 if(e.detail!==0||props.disabled)return;
 const p={stringMidi,pitch};
 if(mode.value==='bow'&&style.value!=='pizzicato'){select(p,at(e),0);return;}
 if([...pointerVoices.values()].some(p=>p.stringMidi===stringMidi))return;
 const now=at(e);end(start(p,now,0),now+75);
}
function startBow(now:number,x:number){
 for(const p of selected.value)bowVoices.set(p.stringMidi,start(p,now,x));
 sync();
}
function releaseBow(now:number,cancelled=false){
 for(const v of bowVoices.values())end(v,now,cancelled);
 bowVoices.clear();bowPointer=undefined;lastMotion=undefined;sync();
}
function bowDown(e:PointerEvent){
 if(props.disabled||e.button!==0||bowPointer!==undefined||!selected.value.length)return;
 bowPointer=e.pointerId;lastMotion={x:e.clientX,at:at(e),anchor:e.clientX};
 takePointer(e);startBow(at(e),e.clientX);
}
function bowMove(e:PointerEvent){
 const previous=lastMotion;if(bowPointer!==e.pointerId||!previous)return;
 const now=at(e),dx=e.clientX-previous.x,dt=now-previous.at;
 if(Math.abs(dx)<2||dt<=0)return;
 const next:Direction=dx<0?'up':'down';
 if(next!==direction.value&&Math.abs(e.clientX-previous.anchor)>=12){
  direction.value=next;previous.anchor=e.clientX;
  if(rearticulate.value){for(const v of bowVoices.values())end(v,now);bowVoices.clear();startBow(now,e.clientX);}
 }else if(next===direction.value)previous.anchor=e.clientX;
 const speed=Math.min(1.35,Math.max(.65,.75+Math.abs(dx)/dt*.45));
 emit('expression',Math.min(1.5,Math.max(.35,force.value*speed)),now);
 previous.x=e.clientX;previous.at=now;
}
function bowUp(e:PointerEvent){if(bowPointer===e.pointerId)releaseBow(at(e),e.type!=='pointerup');}
function bowKey(e:KeyboardEvent,down:boolean){
 if(![' ','Enter'].includes(e.key))return;e.preventDefault();
 if(down){if(e.repeat||bowPointer!==undefined||!selected.value.length||props.disabled)return;bowPointer=-1;startBow(at(e),0);}
 else if(bowPointer===-1)releaseBow(at(e));
}
function finishGestures(cancelled=false){
 const now=performance.now();
 for(const v of pointerVoices.values())end(v,now,cancelled);
 pointerVoices.clear();fingerOwners.clear();releaseBow(now,cancelled);
}
function cancelGestures(){finishGestures(true);}
watch([mode,style,()=>props.instrument,()=>props.disabled],()=>{cancelGestures();selected.value=[];presetStrings.clear();},{flush:'sync'});
onMounted(()=>window.addEventListener('blur',cancelGestures));
onBeforeUnmount(()=>{window.removeEventListener('blur',cancelGestures);cancelGestures();});
defineExpose({cancelGestures,finishGestures});
function practicePosition(pitch:number|null,stringMidi:number){
 return !!props.practice&&pitch===props.practice.pitch&&(props.practice.stringMidi===undefined||props.practice.stringMidi===stringMidi);
}
watch(()=>props.practice,cue=>{
 if(!cue||sounding.value.length)return;
 const possible=strings.value.map(s=>({string:s.midi,fret:cue.pitch-s.midi})).filter(s=>s.fret>=0&&s.fret<=24&&(cue.stringMidi===undefined||s.string===cue.stringMidi));
 if(possible.length&&possible.every(s=>!frets.value.includes(s.fret)))first.value=Math.min(26-width.value,Math.max(0,possible.at(-1)!.fret-2));
},{immediate:true});
function pitchAt(string:number,fret:number){return fingerboardMidi(string,fret,props.range);}
function isSelected(pitch:number|null,stringMidi:number){return selected.value.some(p=>p.stringMidi===stringMidi&&p.pitch===pitch);}
function isSounding(pitch:number|null,stringMidi:number){return sounding.value.some(p=>p.stringMidi===stringMidi&&p.pitch===pitch);}
</script>

<template>
 <section class="bowed-input" :aria-label="bass?'Playable contrabass input':'Playable violin input'">
  <slot name="practice-cue"/>
  <div v-if="!practice&&chords?.length" class="bowed-tools" role="group" aria-label="Fingerboard view">
   <button type="button" class="secondary" :aria-pressed="!harmonyView" :disabled="disabled||sounding.length>0" @click="harmonyView=false">Notes</button>
   <button type="button" class="secondary" :aria-pressed="harmonyView" :disabled="disabled||sounding.length>0" @click="harmonyView=true">Harmony</button>
  </div>
  <div v-if="harmonyView&&harmony" class="bowed-harmony" aria-label="Fingerboard harmony controls" role="region">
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
  <div class="bowed-tools">
   <div role="group" aria-label="Playing mode">
    <button type="button" class="secondary" :aria-pressed="mode==='tap'" @click="mode='tap'">Tap to play</button>
    <button type="button" class="secondary" :aria-pressed="mode==='bow'" @click="mode='bow';if(style==='pizzicato')style='arco'">Fingerboard + bow</button>
   </div>
   <label>Articulation <select v-model="style" :disabled="disabled">
    <option value="arco">Arco</option><option v-if="mode==='tap'" value="pizzicato">Pizzicato</option>
    <option value="marcato">Marcato</option><option v-if="!bass" value="tremolo">Bow tremolo</option>
   </select></label>
   <label v-if="style!=='pizzicato'">Finger gesture <select v-model="gesture">
    <option value="notes">Notes only</option><option value="slide">Portamento</option><option value="vibrato">Vibrato</option>
    <option v-if="!bass" value="sirena">Sirena</option><option v-if="!bass" value="latigo">Látigo</option>
   </select></label>
  </div>
  <div class="bowed-range" role="group" aria-label="Fingerboard register">
   <button type="button" class="secondary" :disabled="first===0||sounding.length>0" aria-label="Lower string positions" @click="first=Math.max(0,first-width+1)">‹</button>
   <span>{{first===0?'Open':first}}–{{frets.at(-1)}}</span>
   <button type="button" class="secondary" :disabled="frets.at(-1)===24||sounding.length>0" aria-label="Higher string positions" @click="first=Math.min(26-width,first+width-1)">›</button>
  </div>
  <div class="bowed-grid" :style="{'--positions':frets.length}">
   <div v-for="row in strings" :key="row.midi" class="bowed-row">
    <strong>{{row.name}}</strong>
    <button v-for="fret in frets" :key="fret" type="button" class="secondary bowed-position"
     :disabled="disabled||pitchAt(row.midi,fret)===null" :data-string-midi="row.midi" :data-pitch="pitchAt(row.midi,fret)"
     :class="{'bowed-sounding':isSounding(pitchAt(row.midi,fret),row.midi),'bowed-target':practicePosition(pitchAt(row.midi,fret),row.midi),'bowed-harmony-note':highlighted(pitchAt(row.midi,fret))}"
     :aria-pressed="isSounding(pitchAt(row.midi,fret),row.midi)||isSelected(pitchAt(row.midi,fret),row.midi)"
     :aria-label="row.name+' string, '+(fret?'position '+fret:'open')+', '+midiName(row.midi+fret)"
     @pointerdown.prevent="fingerDown($event,row.midi,row.midi+fret)" @pointermove="fingerMove($event,row.midi)"
     @pointerup="fingerUp($event,row.midi)" @pointercancel="fingerUp($event,row.midi)" @lostpointercapture="fingerUp($event,row.midi)"
     @click="fingerKey($event,row.midi,row.midi+fret)">{{midiName(row.midi+fret)}}</button>
   </div>
  </div>
  <div v-if="mode==='bow'" class="bowed-tools">
   <button class="secondary bow-pad" type="button" :disabled="disabled||!selected.length" :aria-pressed="!!sounding.length"
    @pointerdown.prevent="bowDown" @pointermove="bowMove" @pointerup="bowUp" @pointercancel="bowUp" @lostpointercapture="bowUp"
    @keydown="bowKey($event,true)" @keyup="bowKey($event,false)" @blur="bowPointer===-1&&cancelGestures()">Hold bow · {{direction==='down'?'Down bow':'Up bow'}}</button>
   <label>Bow expression <input v-model.number="force" type="range" min=".35" max="1.5" step=".05" @input="emit('expression',Number(($event.target as HTMLInputElement).value),at($event))"/></label>
   <label><input v-model="rearticulate" type="checkbox"/> Reattack on reversal</label>
   <small>Tap positions on one or two adjacent strings, then hold the bow. Drag left or right to vary bow speed. Expression is a control, not measured pressure.</small>
  </div>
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
.bowed-position,.bow-pad{touch-action:none;user-select:none;-webkit-user-select:none;min-height:42px}
.bowed-position{min-width:0;padding:3px 0;font-size:clamp(.62rem,2vw,.9rem)}
button[aria-pressed=true]{outline:2px solid #8cd5f1;outline-offset:-2px}
.bowed-position.bowed-sounding,.bow-pad[aria-pressed=true]{background:#76cbb4;color:#14252b}
.bow-pad{flex:1;min-width:8rem;min-height:48px}
</style>
