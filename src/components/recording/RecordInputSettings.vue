<script setup lang="ts">
type Source='instrument'|'midi'|'microphone';
const source=defineModel<Source>('source',{required:true});
const speed=defineModel<number>('speed',{required:true});
const recordingShift=defineModel<number>('recordingShift',{required:true});
defineProps<{playing:boolean;microphoneStarting:boolean;microphoneMonitoring:boolean;midiSupported:boolean;midiConnected:boolean;bandoneon:boolean;voice?:boolean}>();
const emit=defineEmits<{connectMidi:[];testMicrophone:[]}>();
</script>
<template>
 <div class="capture-microphone-source" role="group" aria-label="Melody recording input source">
  <label class="capture-source-select">Recording input
   <select v-model="source" :disabled="playing">
    <option value="instrument">{{voice?'On-screen voice':bandoneon?'Keyboard / Bandoneon':'Keyboard / Strings'}}</option>
    <option v-if="midiSupported" value="midi">MIDI keyboard · polyphonic</option>
    <option value="microphone">Microphone · single-note pitch</option>
   </select>
  </label>
  <button v-if="source==='midi'" type="button" class="secondary" @click="emit('connectMidi')">{{midiConnected?'MIDI connected':'Connect MIDI'}}</button>
  <label>Speed<select v-model.number="speed" :disabled="playing||microphoneStarting" aria-label="Recording speed"><option :value="1">100%</option><option :value=".75">75%</option><option :value=".5">50%</option></select></label>
  <label v-if="source==='microphone'">Recording key
   <select v-model.number="recordingShift" :disabled="playing||microphoneStarting" aria-label="Recording key shift">
    <option v-for="shift in 25" :key="shift" :value="shift-13">{{shift===13?'Original key':(shift>13?'+':'')+(shift-13)+' semitones'}}</option>
   </select>
  </label>
  <button v-if="source==='microphone'" type="button" class="secondary capture-mic-test" :disabled="playing" :aria-pressed="microphoneMonitoring" @click="emit('testMicrophone')">{{microphoneStarting?'Cancel microphone request':microphoneMonitoring?'Stop microphone test':'Test microphone'}}</button>
 </div>
</template>
