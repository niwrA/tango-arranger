<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,watch} from 'vue';
import {instrumentFamily,midiName} from '../../music';
import {melodicCenter,melodicRegister,melodicVelocity} from '../../melodicInput';
import type {RecordSurfaceAttack,RecordSurfaceRelease} from '../../recordInstrumentEvents';
const props=withDefaults(defineProps<{instrument:string;range:readonly[number,number];transpose:number;sectionKey?:string;disabled?:boolean}>(),{sectionKey:'C'});
const emit=defineEmits<{attack:[event:RecordSurfaceAttack];release:[event:RecordSurfaceRelease]}>();
const mode=ref<'notes'|'scale'>('notes'),center=ref(melodicCenter(props.instrument)),strength=ref(86);
const root=ref<HTMLElement|null>(null);
const range=computed<readonly[number,number]>(()=>[props.range[0]+props.transpose,props.range[1]+props.transpose]);
const pitches=computed(()=>melodicRegister(range.value,center.value+props.transpose,props.sectionKey,mode.value==='scale',props.transpose));
const chromatic=computed(()=>melodicRegister(range.value,center.value+props.transpose,props.sectionKey,false,props.transpose));
const family=computed(()=>instrumentFamily(props.instrument));
const active=ref<{id:string;pitch:number;owner:number|'key';at:number}|null>(null);
let serial=0;
const stamp=(e:Event)=>e.timeStamp||performance.now();
function begin(pitch:number,at:number,owner:number|'key',pressure=0){
 if(props.disabled||active.value)return;
 const id='melodic-'+(++serial);
 active.value={id,pitch,owner,at};
 emit('attack',{id,at,pitch,physicalKey:'melodic-air',velocity:melodicVelocity(strength.value,pressure),melodicSurface:true});
}
function finish(at=performance.now(),cancelled=false){
 const note=active.value;if(!note)return;
 active.value=null;emit('release',{id:note.id,at:Math.max(at,note.at),cancelled});
}
function pointerStart(event:PointerEvent,pitch:number){
 if(event.button!==0||active.value)return;
 begin(pitch,stamp(event),event.pointerId,event.pressure);
 if(active.value)try{(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);}catch{/* Global pointer end is the fallback. */}
}
function pointerMove(event:PointerEvent){
 const playing=active.value;if(playing?.owner!==event.pointerId)return;
 const target=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLButtonElement>('button[data-melodic]');
 if(!target||target.disabled||!root.value?.contains(target))return;
 const next=Number(target.dataset.melodic);
 if(next===playing.pitch||!pitches.value.includes(next))return;
 const at=stamp(event);
 finish(at);begin(next,at,event.pointerId,event.pressure);
}
function pointerEnd(event:PointerEvent){
 if(active.value?.owner===event.pointerId)finish(stamp(event),event.type!=='pointerup');
}
function keyboard(event:KeyboardEvent,pitch:number,on:boolean){
 if(event.key!=='Enter'&&event.key!==' ')return;
 event.preventDefault();
 if(on&&!event.repeat)begin(pitch,stamp(event),'key');
 else if(!on&&active.value?.owner==='key')finish(stamp(event));
}
function click(event:MouseEvent,pitch:number){
 if(event.detail!==0||active.value)return;
 const at=stamp(event);begin(pitch,at,'key');finish(at+80);
}
function shift(dir:number){
 if(active.value)return;
 center.value=Math.min(props.range[1]-6,Math.max(props.range[0]+5,center.value+12*dir));
}
function cancelGestures(){finish(performance.now(),true);}
function finishGestures(){finish();}
function clearSelection(){const selection=document.getSelection();if(active.value&&selection&&!selection.isCollapsed)cancelGestures();}
watch([()=>props.disabled,()=>props.instrument,()=>props.transpose],cancelGestures,{flush:'sync'});
onMounted(()=>{
 window.addEventListener('blur',cancelGestures);
 window.addEventListener('pagehide',cancelGestures);
 for(const type of ['pointerup','pointercancel'] as const)window.addEventListener(type,pointerEnd,true);
 document.addEventListener('selectionchange',clearSelection);
});
onBeforeUnmount(()=>{
 window.removeEventListener('blur',cancelGestures);window.removeEventListener('pagehide',cancelGestures);
 for(const type of ['pointerup','pointercancel'] as const)window.removeEventListener(type,pointerEnd,true);
 document.removeEventListener('selectionchange',clearSelection);cancelGestures();
});
defineExpose({cancelGestures,finishGestures});
</script>
<template>
 <section ref="root" class="melodic-input" :data-family="family" :aria-label="'Playable '+family+' melody'" @pointermove="pointerMove">
  <div class="melodic-toolbar">
   <div class="melodic-mode" role="group" aria-label="Melody notes">
    <button v-for="item in ['notes','scale'] as const" :key="item" type="button" class="secondary"
     :disabled="disabled||!!active" :aria-pressed="mode===item" @click="mode=item">{{item==='notes'?'Chromatic':'Scale'}}</button>
   </div>
   <div class="melodic-register" role="group" aria-label="Melody register">
    <button type="button" class="secondary" aria-label="Lower register" :disabled="disabled||!!active||chromatic[0]<=range[0]" @click="shift(-1)">−8va</button>
    <button type="button" class="secondary" aria-label="Higher register" :disabled="disabled||!!active||chromatic.at(-1)!>=range[1]" @click="shift(1)">+8va</button>
   </div>
   <label>{{family==='Voice'?'Voice level':'Breath'}} <input v-model.number="strength" type="range" min="24" max="120"/></label>
  </div>
  <div class="melodic-track" :data-mode="mode" :style="{'--note-count':pitches.length}" @contextmenu.prevent @selectstart.prevent @dragstart.prevent>
   <button v-for="pitch in pitches" :key="pitch" type="button" class="melodic-note" :data-melodic="pitch" :aria-label="midiName(pitch)"
    :class="{'is-accidental':[1,3,6,8,10].includes(pitch%12)}" :aria-pressed="active?.pitch===pitch" :disabled="disabled"
    @pointerdown.prevent="pointerStart($event,pitch)" @pointerup="pointerEnd" @pointercancel="pointerEnd" @lostpointercapture="pointerEnd"
    @keydown="keyboard($event,pitch,true)" @keyup="keyboard($event,pitch,false)" @blur="active?.owner==='key'&&cancelGestures()" @click="click($event,pitch)">
    {{midiName(pitch)}}
   </button>
  </div>
 </section>
</template>
<style scoped>
.melodic-input{--accent:#b9ddd8;display:grid;gap:.55rem;width:100%;min-width:0}
.melodic-input[data-family=Voice]{--accent:#ffd1c0}.melodic-input[data-family=Clarinet]{--accent:#dccbf8}
.melodic-input:is([data-family=Trumpet],[data-family=Trombone]){--accent:#f0d49b}
.melodic-toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:.45rem}
.melodic-toolbar label{display:inline-flex;align-items:center;gap:.4rem;margin:0;font-size:.82rem}
.melodic-toolbar input{width:clamp(67px,14vw,125px);margin:0}
.melodic-toolbar button{margin:0;min-height:37px;padding:.3rem .55rem}
.melodic-toolbar button[aria-pressed=true]{background:var(--accent);color:#1b2829;border-color:#719b94}
.melodic-track{display:grid;grid-template-columns:repeat(var(--note-count,12),minmax(0,1fr));min-width:0;gap:.25rem;padding:.22rem;background:#25323a;border-radius:.55rem;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.melodic-note{min-width:0;min-height:clamp(58px,14vh,114px);padding:.35rem .14rem;font:inherit;font-size:.82rem;color:#25343a;background:#f4eee1;border:1px solid #959383;border-radius:.39rem;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.melodic-note.is-accidental{color:#edf3ed;background:#495961;border-color:#718084}
.melodic-note[aria-pressed=true]{color:#152726;background:var(--accent);border-color:#83aba1}
@media(max-width:620px){.melodic-track[data-mode=notes]{grid-template-columns:repeat(6,minmax(0,1fr))}}
.melodic-note:focus-visible{outline:2px solid #be7135;outline-offset:-3px}
</style>
