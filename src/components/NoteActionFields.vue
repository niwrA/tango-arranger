<script setup lang="ts">
import {computed} from 'vue';
import type {Instrument,Note,Project} from '../music';
import {noteActionInputs,noteFieldActionRequiresSingle,type NoteActionParameters} from '../noteActionFields';

const props=defineProps<{action:string;project:Project;instrument:Instrument;notes:readonly Note[];modelValue:NoteActionParameters;disabled?:boolean}>();
const emit=defineEmits<{'update:modelValue':[value:NoteActionParameters]}>();
const fields=computed(()=>noteActionInputs(props.action,props,props.modelValue));
const single=computed(()=>noteFieldActionRequiresSingle(props.action));
const showWrittenPitchHint=computed(()=>props.project.adaptiveTranspose?.enabled&&props.project.adaptiveTranspose.semitones===(props.project.transposeSemitones??0)&&
 ['set-field:approach','set-field:slide-pitch','set-field:glissando','set-field:gesture-pitches'].includes(props.action));
function change(name:string,event:Event){
 const input=event.target as HTMLInputElement|HTMLSelectElement;
 emit('update:modelValue',{...props.modelValue,[name]:input.value});
}
</script>

<template>
 <div v-if="fields.length" class="note-action-fields" role="group" aria-label="Action parameters">
  <label v-for="field in fields" :key="field.name">
   {{field.label}}
   <select v-if="field.choices" :value="modelValue[field.name]||''" :disabled="disabled" @change="change(field.name,$event)">
    <option value="" disabled>Choose…</option>
    <option v-for="choice in field.choices" :key="choice.value" :value="choice.value">{{choice.label}}</option>
   </select>
   <input v-else type="number" inputmode="decimal" :value="modelValue[field.name]||''" :min="field.min" :max="field.max" :step="field.step"
    :placeholder="field.placeholder" :disabled="disabled" @input="change(field.name,$event)"/>
  </label>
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
.note-action-pitch-hint{width:100%;margin:0}
</style>
