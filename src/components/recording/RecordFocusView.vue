<script setup lang="ts">
import {nextTick,ref,watch} from 'vue';
import AppIcon from '../../AppIcon.vue';

const props=defineProps<{open:boolean;title:string}>();
const emit=defineEmits<{exit:[]}>();
const panel=ref<HTMLElement|null>(null);

watch(()=>props.open,(open,_prior,onCleanup)=>{
 if(!open)return;
 const body=document.body,overflow=body.style.overflow;
 body.style.overflow='hidden';
 onCleanup(()=>{body.style.overflow=overflow;});
 void nextTick(()=>{if(props.open)panel.value?.focus();});
});
function handleKeys(event:KeyboardEvent){
 if(!props.open)return;
 if(event.key==='Escape'){event.stopPropagation();emit('exit');return;}
 if(event.key!=='Tab'||!panel.value)return;
 const items=[...panel.value.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), input:not(:disabled), summary, [tabindex="0"]')]
  .filter(el=>el.getClientRects().length);
 if(event.shiftKey&&(document.activeElement===items[0]||document.activeElement===panel.value)){event.preventDefault();items.at(-1)?.focus();}
 if(!event.shiftKey&&document.activeElement===items.at(-1)){event.preventDefault();items[0]?.focus();}
}
</script>
<template>
 <Teleport to="body" :disabled="!open">
  <div id="capture-focus-panel" ref="panel" class="editor live-capture" :class="{'capture-fullscreen':open}"
   :role="open?'dialog':undefined" :aria-modal="open||undefined" :tabindex="open?-1:undefined"
   :aria-label="open?'Full-screen recording':'Tap melody recording'" @keydown="handleKeys">
   <div v-if="open" class="capture-focus-heading">
    <strong>{{title}} · Record</strong>
    <button type="button" class="secondary icon-action" title="Exit full-screen recording" aria-label="Exit full-screen recording" @click="emit('exit')"><AppIcon name="minimize"/></button>
   </div>
   <slot/>
  </div>
 </Teleport>
</template>
