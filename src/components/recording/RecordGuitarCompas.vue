<script setup lang="ts">
import {computed} from 'vue';
import {recordGuitarCompasOptions,type RecordGuitarCompas} from '../../guitarCompasCapture';

const props=defineProps<{beats:number;playing:boolean}>();
const pattern=defineModel<RecordGuitarCompas|'off'>({required:true});
const options=computed(()=>recordGuitarCompasOptions(props.beats));
</script>

<template>
 <label v-if="options.length" class="capture-compas-choice">
  Guitar compás <select v-model="pattern" :disabled="playing" aria-label="Guitar compás">
   <option value="off">Off · play manually</option>
   <option v-for="[id,label] in options" :key="id" :value="id">{{label}}</option>
  </select>
  <small v-if="pattern!=='off'">Uses the lead sheet on Play or Record. Record keeps the attacks in the draft, not in the score.</small>
 </label>
</template>

<style scoped>
.capture-compas-choice{display:flex;align-items:center;flex-wrap:wrap;gap:.35rem .65rem;margin:.25rem 0}
.capture-compas-choice small{flex:1;min-width:12rem}
</style>
