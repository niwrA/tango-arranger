<script setup lang="ts">
import {roomPresetLabels,type RoomPreset,type RoomSettings} from './audioEffects';
const props=defineProps<{modelValue:RoomSettings}>();
const emit=defineEmits<{'update:modelValue':[value:RoomSettings]}>();
function updatePreset(event:Event){
 emit('update:modelValue',{...props.modelValue,preset:(event.target as HTMLSelectElement).value as RoomPreset});
}
function updateAmount(event:Event){
 emit('update:modelValue',{...props.modelValue,amount:Number((event.target as HTMLInputElement).value)});
}
</script>
<template>
 <details class="playback-mix-settings" @click.stop>
  <summary>Room reverb</summary>
  <label>Room
   <select :value="modelValue.preset" aria-label="Reverb room" @change="updatePreset">
    <option v-for="(label,preset) in roomPresetLabels" :key="preset" :value="preset">{{label}}</option>
   </select>
  </label>
  <label>Amount
   <input :value="modelValue.amount" type="range" min="0" max="0.6" step="0.01" aria-label="Reverb amount" @input="updateAmount"/>
   {{Math.round(modelValue.amount*100)}}%
  </label>
  <small>Saved on this device. Dry turns off the room effect.</small>
 </details>
</template>
<style scoped>
.playback-mix-settings label{display:grid;gap:.15rem;margin:.35rem 0}
</style>
