<script setup lang="ts">
import {computed,ref} from 'vue';
import {midiName} from './music';
import PracticePitchMeter from './PracticePitchMeter.vue';
import {guitarOpenStringTuning} from './guitarPracticeCues';

const props=defineProps<{frequency:number|null;referenceHz:number;active:boolean;compact?:boolean}>();
const selected=ref('auto');
const tuning=computed(()=>guitarOpenStringTuning(props.active?props.frequency:null,props.referenceHz,selected.value));
const reading=computed(()=>tuning.value.reading);
const signed=computed(()=>reading.value?(reading.value.rounded>0?'+':'')+reading.value.rounded+'¢':null);
const status=computed(()=>reading.value?(Math.abs(reading.value.cents)<=5?'In tune':reading.value.cents<0?'Tune up':'Tune down'):(props.active?'Listening…':'Start microphone'));
const clampCents=(value:number)=>Math.max(-50,Math.min(50,value));
</script>

<template>
 <section class="guitar-string-tuner" :class="{'is-compact':compact}" aria-label="Six-string guitar tuner">
  <label><span>Open string</span>
   <select v-model="selected" aria-label="Open string">
    <option value="auto">Auto · nearest string</option>
    <option v-for="string in tuning.strings" :key="string.stringNumber" :value="String(string.stringNumber)">{{string.stringNumber}} · {{midiName(string.pitch)}} ({{string.frequency.toFixed(1)}} Hz)</option>
   </select>
  </label>
  <span class="guitar-tune-reference">A4 = {{referenceHz}} Hz · pluck one open string at a time</span>
  <div v-if="compact" class="guitar-tune-result" aria-live="off" :data-note="reading?.pitch">
   <div class="guitar-tune-compact-text"><b v-if="reading">{{midiName(reading.pitch)}}</b><strong>{{status}}</strong><small v-if="reading">{{signed}}</small></div>
   <PracticePitchMeter :cents="reading?.rounded??null" :tolerance="5" label="Deviation from target open string" :status="status"/>
  </div>
  <div v-else class="guitar-tune-result" aria-live="off" :data-note="reading?.pitch">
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
.guitar-string-tuner.is-compact{--guitar-bar-height:clamp(44px,6dvh,68px);grid-template-columns:repeat(2,minmax(0,1fr));height:var(--guitar-bar-height);gap:6px;border:0;background:transparent;padding:0}
.is-compact .guitar-tune-reference{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.is-compact label,.is-compact .guitar-tune-result{border:1px solid #526c7d;border-radius:7px;min-width:0;box-sizing:border-box;background:#253b4b;padding:0 6px}
.is-compact label{position:relative;display:flex;flex-wrap:nowrap}
.is-compact label span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.is-compact label select{width:100%;margin:0;min-height:0}
.is-compact .guitar-tune-result{position:relative;justify-content:center;overflow:hidden}
.guitar-tune-compact-text{display:flex;gap:4px;align-items:baseline;justify-content:center;z-index:2;white-space:nowrap;text-shadow:0 1px 3px #101820}
.guitar-tune-compact-text strong{color:#fff;font-size:clamp(11px,3vw,18px)}
.guitar-tune-compact-text small{color:#e1eff8;font-size:clamp(9px,2.4vw,13px)}
@media(max-width:760px){.guitar-string-tuner.is-compact{--guitar-bar-height:34px}}
.guitar-tune-reference{font-size:.68rem;color:#bad0de}
</style>
