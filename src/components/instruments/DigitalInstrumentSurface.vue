<script setup lang="ts">
import {ref} from 'vue';
import GuitarInput from './GuitarInput.vue';
import BandoneonInput from './BandoneonInput.vue';
import type {GuitarInputHarmony} from '../../smartGuitarInput';
import {instrumentPracticeAttack,type InstrumentPracticeCue} from '../../interactiveInstrument';
import type {PhysicalBandoneonLayout,BellowsDirection} from '../../bandoneonLayout';
import type {GuitarInputAttack} from '../../guitarInputGesture';
import type {RecordSurfaceAttack,RecordSurfaceRelease} from '../../recordInstrumentEvents';

const props=defineProps<{family:'Guitar'|'Bandoneon';layout?:PhysicalBandoneonLayout;transpose:number;disabled?:boolean;compact?:boolean;harmony?:GuitarInputHarmony;tutor?:boolean;practice?:InstrumentPracticeCue;initialDirection?:BellowsDirection}>();
const emit=defineEmits<{attack:[event:RecordSurfaceAttack];release:[event:RecordSurfaceRelease];expression:[pressure:number,at:number]}>();
const input=ref<{cancelGestures:()=>void}|null>(null);
function guitarAttack(event:GuitarInputAttack){
 emit('attack',instrumentPracticeAttack({id:event.id,at:event.at,physicalKey:'guitar:'+event.stringMidi,pitch:event.pitch,
  velocity:event.velocity??85,stringMidi:event.stringMidi,guitarFret:event.fret,guitarAttack:event.attackStyle,
  guitarTechnique:event.guitarTechnique,guitarRightFinger:event.rightFinger,guitarStroke:event.stroke},props.practice));
}
function cancelGestures(){input.value?.cancelGestures();}
defineExpose({cancelGestures});
</script>
<template>
 <div class="digital-instrument-surface">
  <GuitarInput v-if="family==='Guitar'" ref="input" :disabled="disabled" :compact="compact" :harmony="harmony" :tutor="tutor" :practice="practice" @attack="guitarAttack" @release="emit('release',$event)">
   <template v-if="$slots['practice-cue']" #practice-cue><slot name="practice-cue"/></template>
  </GuitarInput>
  <BandoneonInput v-else-if="layout" ref="input" :layout="layout" :transpose="transpose" :disabled="disabled" :practice="practice" :initial-direction="initialDirection"
   @attack="emit('attack',$event)" @release="emit('release',$event)" @expression="(pressure,at)=>emit('expression',pressure,at)">
   <template v-if="$slots['practice-cue']" #practice-cue><slot name="practice-cue"/></template>
  </BandoneonInput>
 </div>
</template>
<style scoped>.digital-instrument-surface{min-width:0;width:100%;margin:4px auto;max-width:1150px}</style>
