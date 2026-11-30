<script setup lang="ts">
import {computed,ref,watch} from 'vue';
import type {StudioTake} from './recordingStudio';
const props=defineProps<{takes:StudioTake[];selected:string;disabled:boolean;current:(take:StudioTake)=>boolean;saved:(take:StudioTake)=>boolean}>();
const emit=defineEmits<{select:[value:StudioTake];save:[value:StudioTake,name:string];discard:[value:StudioTake];audition:[value:StudioTake]}>();
const chosen=computed(()=>props.takes.find(t=>t.id===props.selected));
const name=ref('');
watch(chosen,t=>{name.value=t?.name??'';},{immediate:true});
function timeline(t:StudioTake){
 const n=(t.lastBar-t.firstBar+1)*t.beatsPerMeasure;
 return {left:(t.window.from/n*100)+'%',width:((t.window.to-t.window.from)/n*100)+'%'};
}
</script>
<template>
 <section v-if="takes.length" class="recording-takes" aria-label="Recording takes">
  <div class="take-select">
   <label>Compare takes <select aria-label="Compare takes" :value="selected" :disabled="disabled" @change="e=>{const t=takes.find(t=>t.id===(e.target as HTMLSelectElement).value);if(t)emit('select',t)}">
    <option value="" disabled>Select a take</option>
    <option v-for="t in takes" :key="t.id" :value="t.id" :disabled="!current(t)">{{t.name}} · {{t.instrument}} · m{{t.firstBar+1}}–{{t.lastBar+1}}{{saved(t)?' · saved':''}}{{!current(t)?' · range changed':''}}</option>
   </select></label>
   <label v-if="chosen">Take name <input v-model="name" maxlength="80" aria-label="Take name" :disabled="disabled"/></label>
  </div>
  <div v-if="chosen" class="take-lane">
   <span>{{chosen.instrument}} · m{{chosen.firstBar+1}}–{{chosen.lastBar+1}} · {{chosen.events.length}} attacks</span>
   <div class="take-track" role="img" :aria-label="'Recorded region: beat '+(chosen.window.from+1)+' through '+(chosen.window.to+1)+' (end exclusive)'">
    <div class="take-region" :style="timeline(chosen)"></div>
   </div>
  </div>
  <div v-if="chosen" class="take-actions">
   <button type="button" class="secondary" :disabled="disabled||!current(chosen)" @click="emit('audition',chosen)">Audition selected take</button>
   <button type="button" class="secondary" :disabled="disabled||!current(chosen)||!name.trim()" @click="emit('save',chosen,name)">{{saved(chosen)?'Save name':'Save as alternative'}}</button>
   <button type="button" class="secondary" :disabled="disabled" @click="emit('discard',chosen)">Discard take</button>
  </div>
  <p v-if="takes.some(t=>!saved(t))" class="hint">Unsaved takes are temporary. Save alternatives you want to keep with this song.</p>
 </section>
</template>
<style scoped>
.recording-takes{display:grid;gap:.45rem;padding:.65rem 0}
.take-select,.take-actions{display:flex;gap:.45rem;flex-wrap:wrap;align-items:end}
.take-select label{display:grid;flex:1;min-width:min(12rem,100%);gap:.2rem}
.take-select select,.take-select input{min-width:0;width:100%}
.take-lane{font-size:.8rem;display:grid;gap:.2rem}
.take-track{height:.45rem;background:currentColor;position:relative;border-radius:.25rem;overflow:hidden;color:var(--border,#ced6df)}
.take-region{position:absolute;height:100%;background:var(--accent,#a64923)}
.hint{margin:0}
</style>
