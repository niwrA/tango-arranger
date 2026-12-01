<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,watch} from 'vue';
import {midiName} from '../../music';
import {melodicRegister,melodicVelocity,voiceRegisterExtra,VOICE_REGISTER_EXTRAS} from '../../melodicInput';
import {fingerboardPitchAt,fingerVibratoBand,trackBowFingerRock,type BowFingerRock,type FingerboardPitchMarker,BOW_VIBRATO_DEFAULT,BOW_VIBRATO_DEFAULT_DEPTH} from '../../violinCapture';
import type {RecordSurfaceAttack,RecordSurfaceRelease} from '../../recordInstrumentEvents';
const props=withDefaults(defineProps<{instrument:string;range:readonly[number,number];transpose:number;sectionKey?:string;disabled?:boolean}>(),{sectionKey:'C'});
const emit=defineEmits<{attack:[event:RecordSurfaceAttack];release:[event:RecordSurfaceRelease];pitch:[id:string,pitch:number,at:number];expression:[value:number,at:number];vibrato:[id:string,at:number,rate:number,depth:number,center?:number]}>();
const mode=ref<'notes'|'scale'>('notes'),center=ref(64),strength=ref(86);
const widthPreference='tango:voice-extra-positions';
const extra=ref((()=>{try{return voiceRegisterExtra(localStorage.getItem(widthPreference));}catch{return 0 as const;}})());
const glide=ref(false),vibrato=ref(false),rate=ref(BOW_VIBRATO_DEFAULT),depth=ref(BOW_VIBRATO_DEFAULT_DEPTH);
const volume=()=>Math.min(1.5,Math.max(.25,strength.value/86));
const root=ref<HTMLElement|null>(null);
const range=computed<readonly[number,number]>(()=>[props.range[0]+props.transpose,props.range[1]+props.transpose]);
const pitches=computed(()=>melodicRegister(range.value,center.value+props.transpose,props.sectionKey,mode.value==='scale',props.transpose,extra.value));
const chromatic=computed(()=>melodicRegister(range.value,center.value+props.transpose,props.sectionKey,false,props.transpose,extra.value));
const steppedColumns=computed(()=>Math.ceil(pitches.value.length/Math.max(1,Math.ceil(pitches.value.length/9))));
const active=ref<{id:string;pitch:number;owner:number|'key';at:number}|null>(null);
let serial=0;
let motion:{markers:FingerboardPitchMarker[];x:number;width:number;pitch:number;moving:boolean;rock:BowFingerRock}|undefined;
let rockEnd:ReturnType<typeof setTimeout>|undefined;
function endRock(){clearTimeout(rockEnd);rockEnd=undefined;}
function applyVibrato(at=performance.now()){
 endRock();
 if(active.value)emit('vibrato',active.value.id,at,rate.value,vibrato.value?depth.value:0);
}
function setExpression(event:Event,control:'rate'|'depth'|'level'){
 const value=Number((event.target as HTMLInputElement).value);
 if(control==='level'){
  strength.value=value;
  if(active.value)emit('expression',volume(),stamp(event));
 }else{
  if(control==='rate')rate.value=value;else depth.value=value;
  applyVibrato(stamp(event));
 }
}
function motionAt(event:PointerEvent,pitch:number){
 const cells=[...root.value?.querySelectorAll<HTMLButtonElement>('.melodic-note')??[]];
 const markers=cells.map(el=>{
  const bounds=el.getBoundingClientRect();
  return {x:bounds.left+bounds.width/2,pitch:Number(el.dataset.melodic)};
 });
 const i=markers.findIndex(n=>n.pitch===pitch);
 if(i<0)return;
 markers[i].x=Math.max((markers[i-1]?.x??-Infinity)+1,Math.min((markers[i+1]?.x??Infinity)-1,event.clientX));
 return {markers,x:event.clientX,width:(event.currentTarget as HTMLElement).getBoundingClientRect().width,pitch,moving:false,
  rock:{direction:0,extreme:{x:event.clientX,at:stamp(event)}}};
}
function moveHeld(event:PointerEvent){
 const note=active.value,m=motion;
 if(!note||!m)return;
 const at=stamp(event),x=event.clientX;
 if(!m.moving&&!vibrato.value&&Math.abs(x-m.x)<Math.max(14,.55*m.width)){
  const prior=m.rock.turn,result=trackBowFingerRock(m.rock,x,at),turn=m.rock.turn;
  if(result&&prior&&turn){
   const band=fingerVibratoBand(m.markers,prior.x,turn.x,m.pitch);
   if(band?.cents){emit('vibrato',note.id,at,result.hz,band.cents,band.centerCents);endRock();
    rockEnd=setTimeout(()=>applyVibrato(),Math.max(240,1350/result.hz));}
  }
  return;
 }
 if(!m.moving&&Math.abs(x-m.x)<(vibrato.value?3:12))return;
 if(!m.moving){m.moving=true;if(!vibrato.value)applyVibrato(at);}
 const p=fingerboardPitchAt(m.markers,x);
 if(p===undefined||Math.abs(p-m.pitch)<.005)return;
 m.pitch=p;note.pitch=p;emit('pitch',note.id,p,at);
}
const stamp=(e:Event)=>e.timeStamp||performance.now();
function begin(pitch:number,at:number,owner:number|'key',pressure=0){
 if(props.disabled||active.value)return;
 const id='melodic-'+(++serial);
 active.value={id,pitch,owner,at};
 emit('attack',{id,at,pitch,physicalKey:'melodic-air',velocity:melodicVelocity(86,pressure),bowExpression:volume(),melodicSurface:true});
 if(vibrato.value)applyVibrato(at);
}
function finish(at=performance.now(),cancelled=false){
 const note=active.value;if(!note)return;
 motion=undefined;endRock();active.value=null;emit('release',{id:note.id,at:Math.max(at,note.at),cancelled});
}
function pointerStart(event:PointerEvent,pitch:number){
 if(event.button!==0||active.value)return;
 begin(pitch,stamp(event),event.pointerId,event.pressure);
 if(glide.value&&active.value)motion=motionAt(event,pitch);
 if(active.value)try{(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);}catch{/* Global pointer end is the fallback. */}
}
function pointerMove(event:PointerEvent){
 const playing=active.value;if(playing?.owner!==event.pointerId)return;
 if(glide.value){moveHeld(event);return;}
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
const nearestPitch=computed(()=>active.value?pitches.value.reduce((closest,p)=>Math.abs(p-active.value!.pitch)<Math.abs(closest-active.value!.pitch)?p:closest,pitches.value[0]):undefined);
const canGoLower=computed(()=>chromatic.value.length>0&&chromatic.value[0]>Math.ceil(Math.max(0,range.value[0])));
const canGoHigher=computed(()=>chromatic.value.length>0&&chromatic.value.at(-1)!<Math.floor(Math.min(127,range.value[1])));
function shift(dir:number){
 if(active.value||props.disabled||(dir<0?!canGoLower.value:!canGoHigher.value))return;
 const minCenter=props.range[0]+5+Math.floor(extra.value/2);
 const maxCenter=props.range[1]-(chromatic.value.length-1)+5+Math.floor(extra.value/2);
 center.value=Math.min(maxCenter,Math.max(minCenter,center.value+12*dir));
}
function setWidth(event:Event){
 if(active.value||props.disabled)return;
 extra.value=voiceRegisterExtra((event.target as HTMLSelectElement).value);
 try{localStorage.setItem(widthPreference,String(extra.value));}catch{/* In-memory setting still works. */}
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
 <section ref="root" class="melodic-input" aria-label="Playable Voice melody" @pointermove="pointerMove">
  <div class="melodic-toolbar">
   <div class="melodic-mode" role="group" aria-label="Melody notes">
    <button v-for="item in ['notes','scale'] as const" :key="item" type="button" class="secondary"
     :disabled="disabled||!!active" :aria-pressed="mode===item" @click="mode=item">{{item==='notes'?'Chromatic':'Scale'}}</button>
   </div>
   <div class="melodic-register" role="group" aria-label="Melody register">
    <button type="button" class="secondary" aria-label="Lower register" :disabled="disabled||!!active||!canGoLower" @click="shift(-1)">−8va</button>
    <button type="button" class="secondary" aria-label="Higher register" :disabled="disabled||!!active||!canGoHigher" @click="shift(1)">+8va</button>
   </div>
    <label class="melodic-width">Range <select aria-label="Voice note range width" :value="extra" :disabled="disabled||!!active" @change="setWidth">
     <option v-for="amount in VOICE_REGISTER_EXTRAS" :key="amount" :value="amount">{{amount?'+'+amount+' notes':'Standard'}}</option>
    </select></label>
    <button type="button" class="secondary" :aria-pressed="glide" :disabled="disabled||!!active" @click="glide=!glide">Glide</button>
  </div>
  <div class="melodic-expression" role="group" aria-label="Voice expression">
   <button type="button" class="secondary" :aria-pressed="vibrato" :disabled="disabled" @click="vibrato=!vibrato;applyVibrato(stamp($event))">Vibrato</button>
   <label>Rate <input :value="rate" aria-label="Vibrato rate" type="range" min="3" max="9" step=".1" :disabled="disabled" @input="setExpression($event,'rate')"/></label>
   <label>Depth <input :value="depth" aria-label="Vibrato depth" type="range" min="0" max="120" step="1" :disabled="disabled" @input="setExpression($event,'depth')"/></label>
   <label>Voice level <input :value="strength" type="range" min="24" max="120" :disabled="disabled" @input="setExpression($event,'level')"/></label>
  </div>
  <div class="melodic-track" :data-mode="mode" :class="{'is-glide':glide,'is-wide':extra>0,'is-dense':pitches.length>=20}" :style="{'--note-count':Math.max(1,pitches.length),'--step-columns':Math.max(1,steppedColumns)}" @contextmenu.prevent @selectstart.prevent @dragstart.prevent>
   <button v-for="pitch in pitches" :key="pitch" type="button" class="melodic-note" :data-melodic="pitch" :aria-label="midiName(pitch)"
    :class="{'is-accidental':[1,3,6,8,10].includes(pitch%12)}" :aria-pressed="pitch===nearestPitch" :disabled="disabled"
    @pointerdown.prevent="pointerStart($event,pitch)" @pointerup="pointerEnd" @pointercancel="pointerEnd" @lostpointercapture="pointerEnd"
    @keydown="keyboard($event,pitch,true)" @keyup="keyboard($event,pitch,false)" @blur="active?.owner==='key'&&cancelGestures()" @click="click($event,pitch)">
    <span class="melodic-note-full" aria-hidden="true">{{midiName(pitch)}}</span>
    <span class="melodic-note-short" aria-hidden="true">{{[1,3,6,8,10].includes(pitch%12)?'·':midiName(pitch)[0]}}</span>
   </button>
  </div>
 </section>
</template>
<style scoped>
.melodic-input{--accent:#ffd1c0;display:grid;gap:.55rem;width:100%;min-width:0;container-type:inline-size}
.melodic-toolbar,.melodic-expression{display:flex;align-items:center;flex-wrap:wrap;gap:.45rem}
.melodic-width,.melodic-expression label{display:inline-flex;align-items:center;gap:.4rem;margin:0;font-size:.82rem}
.melodic-width select{min-height:37px;max-width:100%;margin:0}
.melodic-expression input{width:clamp(67px,14vw,125px);margin:0}
.melodic-toolbar button,.melodic-expression button{margin:0;min-height:37px;padding:.3rem .55rem}
.melodic-toolbar button[aria-pressed=true],.melodic-expression button[aria-pressed=true]{background:var(--accent);color:#1b2829;border-color:#719b94}
.melodic-track{display:grid;grid-template-columns:repeat(var(--note-count,12),minmax(0,1fr));min-width:0;gap:.25rem;padding:.22rem;background:#25323a;border-radius:.55rem;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.melodic-note{min-width:0;overflow:hidden;white-space:nowrap;min-height:clamp(58px,14vh,114px);padding:.35rem .14rem;font:inherit;font-size:.82rem;color:#25343a;background:#f4eee1;border:1px solid #959383;border-radius:.39rem;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.melodic-note.is-accidental{color:#edf3ed;background:#495961;border-color:#718084}
.melodic-note[aria-pressed=true]{color:#152726;background:var(--accent);border-color:#83aba1}
.melodic-note-short{display:none}
@container(max-width:620px){
 .melodic-track:not(.is-glide){grid-template-columns:repeat(var(--step-columns),minmax(0,1fr))}
 .melodic-track.is-glide.is-dense{gap:1px}
 .melodic-track.is-glide.is-dense .melodic-note{padding-inline:0;font-size:.68rem}
 .melodic-track.is-glide.is-dense .melodic-note-full{display:none}
 .melodic-track.is-glide.is-dense .melodic-note-short{display:inline}
}
@container(max-width:420px){
 .melodic-track.is-glide{gap:1px}
 .melodic-track.is-glide .melodic-note{padding-inline:0;font-size:.72rem}
 .melodic-track.is-glide.is-wide .melodic-note-full{display:none}
 .melodic-track.is-glide.is-wide .melodic-note-short{display:inline;font-size:.66rem}
}
.melodic-note:focus-visible{outline:2px solid #be7135;outline-offset:-3px}
</style>
