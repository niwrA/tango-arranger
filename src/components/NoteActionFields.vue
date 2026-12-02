<script setup lang="ts">
import {computed} from 'vue';
import {bowedNoteVolumeCurve,isBowedNoteVolume,matchingBowedNoteVolume} from '../bowedNoteVolume';
import type {Instrument,Note,Project} from '../music';
import {noteActionInputs,noteFieldActionRequiresSingle,type NoteActionParameters} from '../noteActionFields';

const props=defineProps<{action:string;project:Project;instrument:Instrument;notes:readonly Note[];modelValue:NoteActionParameters;disabled?:boolean}>();
const emit=defineEmits<{'update:modelValue':[value:NoteActionParameters]}>();
const fields=computed(()=>noteActionInputs(props.action,props,props.modelValue));
const single=computed(()=>noteFieldActionRequiresSingle(props.action));
const showWrittenPitchHint=computed(()=>props.project.adaptiveTranspose?.enabled&&props.project.adaptiveTranspose.semitones===(props.project.transposeSemitones??0)&&
 ['set-field:approach','set-field:slide-pitch','set-field:glissando','set-field:gesture-pitches'].includes(props.action));
const bowVolume=computed(()=>props.action==='set-field:bow-volume');
const volumeCurve=computed(()=>{
 if(!bowVolume.value)return '';
 const {shape,speed,pressure}=props.modelValue;
 const settings={shape,speed:Number(speed),pressure:Number(pressure)};
 return isBowedNoteVolume(settings)?bowedNoteVolumeCurve(settings).map(p=>[p.at*120,36-(p.pressure-.25)*26].join(',')).join(' '):'';
});
const customBowCurve=computed(()=>bowVolume.value&&props.notes.some(n=>n.bowExpression!==undefined&&
 !matchingBowedNoteVolume(n.bowedNoteVolume,n.bowExpressionCurve)));
function change(name:string,event:Event){
 const input=event.target as HTMLInputElement|HTMLSelectElement;
 emit('update:modelValue',{...props.modelValue,[name]:input.value});
}
</script>

<template>
 <div v-if="fields.length" :class="['note-action-fields',{'bow-volume-fields':bowVolume}]" role="group" aria-label="Action parameters">
  <label v-for="field in fields" :key="field.name">
   <span>{{field.label}} <small v-if="field.slider" aria-hidden="true">{{modelValue[field.name]}}%</small></span>
   <select v-if="field.choices" :value="modelValue[field.name]||''" :disabled="disabled" @change="change(field.name,$event)">
    <option value="" disabled>Choose…</option>
    <option v-for="choice in field.choices" :key="choice.value" :value="choice.value">{{choice.label}}</option>
   </select>
   <input v-else-if="field.slider" type="range" :aria-label="field.label" :aria-valuetext="modelValue[field.name]+' percent'"
    :value="modelValue[field.name]" :min="field.min" :max="field.max" :step="field.step" :disabled="disabled" @input="change(field.name,$event)"/>
   <input v-else type="number" inputmode="decimal" :value="modelValue[field.name]||''" :min="field.min" :max="field.max" :step="field.step"
    :placeholder="field.placeholder" :disabled="disabled" @input="change(field.name,$event)"/>
  </label>
  <div v-if="bowVolume" class="bow-volume-guide">
   <svg v-if="volumeCurve" viewBox="0 0 124 41" width="82" height="28" aria-hidden="true">
    <path d="M2 3v34h120" stroke="currentColor" opacity=".35" fill="none"/>
    <polyline :points="volumeCurve" transform="translate(2 1)" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" fill="none"/>
   </svg>
   <small v-if="modelValue.shape==='none'">Remove Bow volume presets only. Recorded, imported or otherwise edited expression stays.</small>
   <small v-else-if="modelValue.shape==='clear-all'">Remove all bow volume automation, including recorded and imported expression. Written dynamics stay. You can undo this.</small>
   <small v-else>Speed shapes each note; pressure sets the overall intensity. Playback only.<template v-if="customBowCurve"> Replaces existing bow automation.</template></small>
  </div>
  <small v-if="showWrittenPitchHint" class="hint note-action-pitch-hint">Pitches here are written pitches, before register adjustments.</small>
 </div>
 <small v-else-if="single&&notes.length!==1" class="hint">Select one note to edit its gesture pitches.</small>
 <small v-else-if="single&&!notes[0]?.gesture" class="hint">Apply an expressive gesture first.</small>
</template>

<style scoped>
.note-action-fields{display:flex;flex-wrap:wrap;gap:.45rem;min-width:0;align-items:end}
.note-action-fields label{display:grid;gap:.1rem;min-width:0;max-width:100%;margin:0;font-size:.81rem}
.note-action-fields :is(input,select){min-height:44px;margin:0;max-width:100%}
.note-action-fields input{width:10rem}
.bow-volume-fields{flex:1 1 24rem}
.bow-volume-fields label:has(input){flex:1 1 6rem}
.bow-volume-fields label span{display:flex;gap:.45rem;justify-content:space-between}
.bow-volume-fields input[type=range]{width:100%;margin:0;touch-action:pan-y}
.bow-volume-guide{display:flex;align-items:center;gap:.45rem;width:100%}
.bow-volume-guide svg{flex:none}
.note-action-pitch-hint{width:100%;margin:0}
</style>
