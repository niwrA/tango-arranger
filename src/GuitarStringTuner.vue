<script setup lang="ts">
import {computed,ref} from 'vue';
import {midiName} from './music';
import {guitarOpenStringTuning} from './guitarPracticeCues';

const props=defineProps<{frequency:number|null;referenceHz:number;active:boolean}>();
const selected=ref('auto');
const tuning=computed(()=>guitarOpenStringTuning(props.active?props.frequency:null,props.referenceHz,selected.value));
const reading=computed(()=>tuning.value.reading);
const signed=computed(()=>reading.value?(reading.value.rounded>0?'+':'')+reading.value.rounded+'¢':null);
const clampCents=(value:number)=>Math.max(-50,Math.min(50,value));
</script>

<template>
 <section class="guitar-string-tuner" aria-label="Six-string guitar tuner">
  <label>Open string
   <select v-model="selected">
    <option value="auto">Auto · nearest string</option>
    <option v-for="string in tuning.strings" :key="string.stringNumber" :value="String(string.stringNumber)">{{string.stringNumber}} · {{midiName(string.pitch)}} ({{string.frequency.toFixed(1)}} Hz)</option>
   </select>
  </label>
  <span class="guitar-tune-reference">A4 = {{referenceHz}} Hz · pluck one open string at a time</span>
  <div class="guitar-tune-result" aria-live="off" :data-note="reading?.pitch">
   <strong v-if="reading">{{reading.stringNumber}} · {{midiName(reading.pitch)}}</strong>
   <span v-if="reading">{{signed}} · {{Math.abs(reading.cents)<=5?'In tune':reading.cents<0?'Flat':'Sharp'}}</span>
   <span v-else>{{active?'Waiting for steady pitch':'Start microphone to tune'}}</span>
   <meter v-if="reading" min="-50" max="50" low="-5" high="5" optimum="0" :value="clampCents(reading.cents)" aria-label="Deviation from target open string" :aria-valuetext="signed??undefined"/>
  </div>
 </section>
</template>

<style scoped>
.guitar-string-tuner{display:grid;min-width:0;gap:3px;border:1px solid #5a778a;border-radius:7px;background:#192e3c;padding:5px 7px;font-size:.8rem;color:#e4edf4;grid-column:1/-1}
.guitar-string-tuner label{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px}
.guitar-string-tuner select{font-size:.77rem;max-width:100%;min-height:34px}
.guitar-tune-result{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;min-height:21px}
.guitar-tune-result strong{color:#ffd89e}
.guitar-tune-result meter{width:min(150px,40%);height:10px}
.guitar-tune-reference{font-size:.68rem;color:#bad0de}
</style>
