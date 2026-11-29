<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,watch} from 'vue';
import BandoneonCaptureKeyboard from '../../BandoneonCaptureKeyboard.vue';
import type {BandoneonButton,BellowsDirection,PhysicalBandoneonLayout} from '../../bandoneonLayout';
import type {RecordSurfaceAttack,RecordSurfaceRelease} from '../../recordInstrumentEvents';

const props=defineProps<{layout:PhysicalBandoneonLayout;transpose:number;disabled?:boolean}>();
const emit=defineEmits<{attack:[event:RecordSurfaceAttack];release:[event:RecordSurfaceRelease];expression:[pressure:number]}>();
const attackStyle=ref<'normal'|'short'|'knee'|'arrastre'|'shake'>('normal');
const direction=ref<BellowsDirection>('pull'),pressure=ref(1);
const pointers=new Map<number,{id:string;button:string}>();
const held=ref<string[]>([]);
const inputPressure=computed(()=>Math.round(100*pressure.value));
let sequence=0;
function update(){held.value=[...pointers.values()].map(p=>p.button);}
function stamp(event:Event){
 const now=performance.now(),time=event.timeStamp;
 return Number.isFinite(time)&&time>0&&time<=now?time:now;
}
function setDirection(next:BellowsDirection){if(!pointers.size&&!props.disabled)direction.value=next;}
function action(id:string,at:number,button:BandoneonButton):RecordSurfaceAttack{
 return {id,at,physicalKey:button.id,pitch:button[direction.value],velocity:attackStyle.value==='short'?98:92,
  ...(attackStyle.value==='shake'?{bellowsShake:7}:attackStyle.value!=='normal'?{bellowsAttack:attackStyle.value}:{}),
  staffOverride:button.hand==='right'?1:2,bandoneonButtonId:button.id,bellowsDirection:direction.value,bellowsPressure:pressure.value};
}
function down(event:PointerEvent,button:BandoneonButton){
 if(props.disabled||event.button!==0||pointers.has(event.pointerId))return;
 const at=stamp(event),id='bellows:'+ ++sequence;
 pointers.set(event.pointerId,{id,button:button.id});update();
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
 if(Number.isFinite(p)&&p>=.35&&p<=1.5){pressure.value=p;emit('expression',p);}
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
  <BandoneonCaptureKeyboard :layout="layout" :transpose="transpose" :direction="direction" :disabled="disabled" :held="held"
   @direction="setDirection" @down="down" @up="up" @tap="tap">
   <template #practice-cue>
    <label class="bellows-expression" title="Changes playback loudness for the whole instrument. The take stores the pressure at each attack.">
     <span>Bellows pressure <output>{{inputPressure}}%</output></span>
     <input type="range" min=".35" max="1.5" step=".01" :value="pressure" :disabled="disabled" aria-label="Bellows pressure" @input="setPressure">
    </label>
   </template>
  </BandoneonCaptureKeyboard>
  <label class="bellows-attack">Articulation
   <select v-model="attackStyle" :disabled="disabled||held.length>0" aria-label="Bandoneon articulation">
    <option value="normal">Natural</option><option value="short">Short tap · staccato</option>
    <option value="knee">Knee bounce · marcato</option><option value="arrastre">Arrastre · lead-in</option>
    <option value="shake">Bellows shake</option>
   </select>
   <small v-if="attackStyle==='arrastre'">Press just before the beat. The sound leans into the accent without changing pitch.</small>
  </label>
 </section>
</template>
<style scoped>
.focus-bandoneon{min-width:0;max-width:100%;margin-block:6px}
.bellows-expression{display:grid;flex:1;gap:2px;min-width:5rem;max-width:19rem}
.bellows-expression span{display:flex;justify-content:space-between;gap:.3em;font-size:.78rem}
.bellows-expression output{font-variant-numeric:tabular-nums}
.bellows-expression input{width:100%;min-height:26px;touch-action:pan-y}
.bellows-attack{display:flex;align-items:center;flex-wrap:wrap;gap:.35rem .65rem;margin:.35rem 0}
.bellows-attack small{flex-basis:100%}
</style>
