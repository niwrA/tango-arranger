<script setup lang="ts">
import {ref} from 'vue';
import MelodicInput from './MelodicInput.vue';
import BowedStringInput from './BowedStringInput.vue';
import GuitarInput from './GuitarInput.vue';
import BandoneonInput from './BandoneonInput.vue';
import type {SmartHarmony} from '../../smartHarmony';
import type {GuitarInputHarmony} from '../../smartGuitarInput';
import {instrumentPracticeAttack,type InstrumentPracticeCue} from '../../interactiveInstrument';
import type {PhysicalBandoneonLayout,BellowsDirection} from '../../bandoneonLayout';
import type {BowedSampleRequest} from '../../localBowedSamples';
import type {GuitarSampleRequest} from '../../guitarSamplePilot';
import type {GuitarInputAttack} from '../../guitarInputGesture';
import type {RecordSurfaceAttack,RecordSurfaceRelease} from '../../recordInstrumentEvents';

const props=defineProps<{family:'Guitar'|'Bandoneon'|'BowedStrings'|'Melodic';sectionKey?:string;instrument?:string;range?:[number,number];layout?:PhysicalBandoneonLayout;transpose:number;disabled?:boolean;compact?:boolean;advancedCapture?:boolean;setupLocked?:boolean;harmony?:GuitarInputHarmony;chords?:readonly GuitarInputHarmony[];bandoneonChords?:readonly SmartHarmony[];currentBandoneonChord?:string;bowedChords?:readonly SmartHarmony[];currentBowedChord?:string;tutor?:boolean;practice?:InstrumentPracticeCue;initialDirection?:BellowsDirection;projectTempo?:number}>();
const emit=defineEmits<{attack:[event:RecordSurfaceAttack];release:[event:RecordSurfaceRelease];expression:[pressure:number,at:number];pitch:[id:string,pitch:number,at?:number];legato:[id:string,at:number,pitch:number,gesture?:RecordSurfaceRelease['stringGesture']];vibrato:[id:string,at:number,rate:number,depth:number,centerCents?:number];tremolo:[id:string,at:number,rate:number];'altered-setup':[value:boolean];'sample-hints':[value:GuitarSampleRequest[]];'bowed-sample-hints':[value:BowedSampleRequest[]]}>();
const input=ref<{cancelGestures:()=>void;finishGestures?:()=>void}|null>(null);
function guitarAttack(event:GuitarInputAttack){
 emit('attack',instrumentPracticeAttack({id:event.id,at:event.at,physicalKey:'guitar:'+event.stringMidi,pitch:event.pitch,
  velocity:event.velocity??85,stringMidi:event.stringMidi,guitarFret:event.fret,guitarAttack:event.attackStyle,guitarCaptureSetup:event.guitarCaptureSetup,liveMotion:event.liveMotion,
  guitarTechnique:event.guitarTechnique,guitarRightFinger:event.rightFinger,guitarStroke:event.stroke},props.practice));
}
function cancelGestures(){input.value?.cancelGestures();}
function finishGestures(){input.value?.finishGestures?.();}
defineExpose({cancelGestures,finishGestures});
</script>
<template>
 <div class="digital-instrument-surface">
  <GuitarInput v-if="family==='Guitar'" ref="input" :disabled="disabled" :compact="compact" :advanced-capture="advancedCapture" :setup-locked="setupLocked" :harmony="harmony" :chords="chords" :tutor="tutor" :practice="practice" @attack="guitarAttack" @release="emit('release',$event)" @altered-setup="emit('altered-setup',$event)" @sample-hints="emit('sample-hints',$event)" @pitch="(id,pitch)=>emit('pitch',id,pitch)">
   <template v-if="$slots['practice-cue']" #practice-cue><slot name="practice-cue"/></template>
  </GuitarInput>
  <BowedStringInput v-else-if="family==='BowedStrings'&&instrument&&range" ref="input" :chords="bowedChords" :current-chord="currentBowedChord" :instrument="instrument" :range="range" :compact="compact" :disabled="disabled" :practice="practice"
   @attack="emit('attack',$event)" @release="emit('release',$event)" @expression="(value,at)=>emit('expression',value,at)" @pitch="(id,pitch)=>emit('pitch',id,pitch)" @legato="(id,at,pitch,gesture)=>emit('legato',id,at,pitch,gesture)" @vibrato="(id,at,rate,depth,centerCents)=>emit('vibrato',id,at,rate,depth,centerCents)" @tremolo="(id,at,rate)=>emit('tremolo',id,at,rate)" @sample-hints="emit('bowed-sample-hints',$event)">
   <template v-if="$slots['practice-cue']" #practice-cue><slot name="practice-cue"/></template>
  </BowedStringInput>
  <MelodicInput v-else-if="family==='Melodic'&&instrument&&range" ref="input" :instrument="instrument" :range="range" :transpose="transpose" :section-key="sectionKey" :disabled="disabled"
   @attack="emit('attack',$event)" @release="emit('release',$event)" @pitch="(id,pitch,at)=>emit('pitch',id,pitch,at)" @expression="(level,at)=>emit('expression',level,at)"
   @vibrato="(id,at,rate,depth,center)=>emit('vibrato',id,at,rate,depth,center)"/>
  <BandoneonInput v-else-if="layout" ref="input" :chords="bandoneonChords" :current-chord="currentBandoneonChord" :layout="layout" :transpose="transpose" :disabled="disabled" :practice="practice" :initial-direction="initialDirection" :project-tempo="projectTempo"
   @attack="emit('attack',$event)" @release="emit('release',$event)" @expression="(pressure,at)=>emit('expression',pressure,at)">
   <template v-if="$slots['practice-cue']" #practice-cue><slot name="practice-cue"/></template>
  </BandoneonInput>
 </div>
</template>
<style scoped>.digital-instrument-surface{min-width:0;width:100%;margin:4px auto;max-width:1150px}</style>
