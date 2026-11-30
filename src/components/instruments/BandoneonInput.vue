<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,watch} from 'vue';
import AppIcon from '../../AppIcon.vue';
import BandoneonCaptureKeyboard from '../../BandoneonCaptureKeyboard.vue';
import type {BandoneonButton,BellowsDirection,PhysicalBandoneonLayout} from '../../bandoneonLayout';
import type {InstrumentPracticeCue} from '../../interactiveInstrument';
import type {RecordSurfaceAttack,RecordSurfaceRelease} from '../../recordInstrumentEvents';

const props=defineProps<{layout:PhysicalBandoneonLayout;transpose:number;disabled?:boolean;practice?:InstrumentPracticeCue;initialDirection?:BellowsDirection}>();
const emit=defineEmits<{attack:[event:RecordSurfaceAttack];release:[event:RecordSurfaceRelease];expression:[pressure:number,at:number]}>();
const attackOptions=[
 ['normal','Natural','Natural','bellows-natural'],['short','Short tap','Short tap · staccato','bellows-short'],['knee','Knee bounce','Knee bounce · marcato','bellows-knee'],
 ['arrastre','Arrastre','Arrastre · lead-in','bellows-arrastre'],['shake','Shake','Bellows shake','bellows-shake'],
] as const;
const attackStyle=ref<typeof attackOptions[number][0]>('normal');
const direction=ref<BellowsDirection>(props.initialDirection??'pull'),pressure=ref(1);
const rearticulate=ref(false);
const canReverse=computed(()=>rearticulate.value&&!props.practice);
const pointers=new Map<number,{id:string;button:BandoneonButton}>();
const held=ref<string[]>([]);
const inputPressure=computed(()=>Math.round(100*pressure.value));
let sequence=0;
function update(){held.value=[...pointers.values()].map(p=>p.button.id);}
function stamp(event:Event){
 const now=performance.now(),time=event.timeStamp;
 return Number.isFinite(time)&&time>0&&time<=now?time:now;
}
function setDirection(next:BellowsDirection){
 if(props.disabled||next===direction.value||pointers.size&&!canReverse.value)return;
 const at=performance.now();
 // Every old sounding reed ends before any new reed starts, all on a
 // shared timestamp. Captured pointer ownership follows the new attack ID.
 const held=[...pointers.entries()];
 for(const [,key] of held)emit('release',{id:key.id,at});
 direction.value=next;
 for(const [pointer,key] of held){
  const id='bellows:'+ ++sequence;
  pointers.set(pointer,{id,button:key.button});emit('attack',action(id,at,key.button));
 }
 update();
}
function action(id:string,at:number,button:BandoneonButton):RecordSurfaceAttack{
 return {id,at,physicalKey:button.id,pitch:button[direction.value],velocity:attackStyle.value==='short'?98:92,
  ...(attackStyle.value==='shake'?{bellowsShake:7}:attackStyle.value!=='normal'?{bellowsAttack:attackStyle.value}:{}),
  staffOverride:button.hand==='right'?1:2,bandoneonButtonId:button.id,bellowsDirection:direction.value,bellowsPressure:pressure.value};
}
function down(event:PointerEvent,button:BandoneonButton){
 if(props.disabled||event.button!==0||pointers.has(event.pointerId)||[...pointers.values()].some(p=>p.button.id===button.id))return;
 const at=stamp(event),id='bellows:'+ ++sequence;
 pointers.set(event.pointerId,{id,button});update();
 try{(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);}catch{/* Keyboard and rapid pointer release are handled separately. */}
 emit('attack',action(id,at,button));
}
function up(event:PointerEvent){
 const key=pointers.get(event.pointerId);
 if(!key)return;
 pointers.delete(event.pointerId);update();
 emit('release',{id:key.id,at:stamp(event),cancelled:event.type!=='pointerup'});
}
function tap(event:MouseEvent,button:BandoneonButton){
 if(props.disabled)return;
 const at=stamp(event),id='bellows-tap:'+ ++sequence;
 emit('attack',action(id,at,button));
 emit('release',{id,at});
}
function setPressure(event:Event){
 const p=Number((event.target as HTMLInputElement).value);
 if(Number.isFinite(p)&&p>=.35&&p<=1.5){pressure.value=p;emit('expression',p,stamp(event));}
}
function cancelGestures(){
 for(const {id} of pointers.values())emit('release',{id,at:performance.now(),cancelled:true});
 pointers.clear();update();
}
watch(()=>props.disabled,blocked=>{if(blocked)cancelGestures();});
watch(()=>props.layout,()=>cancelGestures());
const pageHidden=()=>{if(document.hidden)cancelGestures();};
onMounted(()=>{window.addEventListener('blur',cancelGestures);window.addEventListener('orientationchange',cancelGestures);document.addEventListener('visibilitychange',pageHidden);});
onBeforeUnmount(()=>{window.removeEventListener('blur',cancelGestures);window.removeEventListener('orientationchange',cancelGestures);document.removeEventListener('visibilitychange',pageHidden);cancelGestures();});
defineExpose({cancelGestures});
</script>
<template>
 <section class="focus-bandoneon" aria-label="Expressive bandoneon recording">
  <BandoneonCaptureKeyboard :layout="layout" :transpose="transpose" :direction="direction" :disabled="disabled" :held="held" :practice="practice" :allow-held-direction="canReverse"
   @direction="setDirection" @down="down" @up="up" @tap="tap">
   <template #practice-cue>
    <slot name="practice-cue"/>
    <label class="bellows-expression" title="Changes playback loudness for the whole instrument. The take records pressure changes while a note sounds.">
     <span>Bellows pressure <output>{{inputPressure}}%</output></span>
     <input type="range" min=".35" max="1.5" step=".01" :value="pressure" :disabled="disabled" aria-label="Bellows pressure" @input="setPressure">
    </label>
   </template>
   <template #articulation>
    <div class="bellows-attack">
     <label class="bellows-attack-compact">
      <AppIcon name="bellows-knee"/><span class="bellows-attack-label">Articulation</span>
      <select v-model="attackStyle" :disabled="disabled||held.length>0" aria-label="Bandoneon articulation">
       <option v-for="[id,_,label] in attackOptions" :key="id" :value="id">{{label}}</option>
      </select>
     </label>
     <div class="bellows-attack-buttons" role="group" aria-label="Bandoneon articulation">
      <button v-for="[id,shortLabel,label,icon] in attackOptions" :key="id" type="button" class="secondary"
       :aria-label="label" :aria-pressed="attackStyle===id" :disabled="disabled||held.length>0" :title="label" @click="attackStyle=id">
       <AppIcon :name="icon"/><span v-if="id!=='short'">{{shortLabel}}</span>
      </button>
     </div>
    </div>
   </template>
  </BandoneonCaptureKeyboard>
  <label v-if="!practice" class="bellows-reversal-option"><input type="checkbox" v-model="rearticulate" :disabled="disabled||held.length>0"/> Reattack held buttons on reversal</label>
  <small v-if="attackStyle==='arrastre'" class="bellows-attack-hint">Press just before the beat. The sound leans into the accent without changing pitch.</small>
 </section>
</template>
<style scoped>
.focus-bandoneon{min-width:0;max-width:100%;margin-block:6px;container-type:inline-size}
.bellows-expression{display:grid;flex:1;gap:2px;min-width:5rem;max-width:19rem}
.bellows-expression span{display:flex;justify-content:space-between;gap:.3em;font-size:.78rem}
.bellows-expression output{font-variant-numeric:tabular-nums}
.bellows-expression input{width:100%;min-height:26px;touch-action:pan-y}
.bellows-attack{order:2;min-width:0;flex:0 1 auto}
.bellows-reversal-option{display:flex;gap:6px;align-items:center;font-size:.76rem;margin:.35rem 0}.bellows-reversal-option input{width:auto;margin:0}
.bellows-attack-hint{display:block;margin:.35rem 0}
.bellows-attack-compact{display:flex;align-items:center;gap:.55rem;min-width:0}
.bellows-attack-compact select{max-width:min(48vw,14rem);min-width:0;width:auto}
.bellows-attack-buttons{display:none;align-items:center;gap:.35rem;flex-wrap:wrap}
.bellows-attack-buttons button{display:inline-flex;align-items:center;gap:.3rem;min-height:40px;padding-inline:.45rem}
.bellows-attack svg{width:1.05rem;height:1.05rem;flex:none}
@container (max-width:470px){.bellows-attack-label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}}
.bellows-attack-buttons button[aria-pressed=true]{background:#eed49e;color:#17272d;border-color:#ffebb9;font-weight:750}
@container (min-width:620px){
 .bellows-attack-compact{display:none}
 .bellows-attack-buttons{display:flex}
}
</style>
