<script setup lang="ts">
import {onBeforeUnmount,ref,watch} from 'vue';
import {playMelodicInput} from '../../melodicInput';
import DigitalInstrumentSurface from './DigitalInstrumentSurface.vue';
import {useExpressiveRecordInput} from '../../composables/useExpressiveRecordInput';
import {startAudioFromGesture} from '../../toneSession';
import {roomInput,clearRoomTail} from '../../audioEffects';
import {playGuitarNote} from '../../guitarAudio';
import {prepareGuitarSamplePilot,type GuitarSampleRequest} from '../../guitarSamplePilot';
import {playBandoneonNote} from '../../bandoneonAudio';
import {playBowedInputAudio} from '../../bowedInputAudio';
import {prepareLocalBowed,type BowedSampleRequest} from '../../localBowedSamples';
import type {RecordSurfaceAttack} from '../../recordInstrumentEvents';
import type {InstrumentPracticeCue} from '../../interactiveInstrument';
import type {BellowsDirection,PhysicalBandoneonLayout} from '../../bandoneonLayout';
import type {SmartHarmony} from '../../smartHarmony';
import type {GuitarInputHarmony} from '../../smartGuitarInput';

const props=defineProps<{
 family:'Guitar'|'Bandoneon'|'BowedStrings'|'Melodic';sectionKey?:string;instrument:string;range?:[number,number];layout?:PhysicalBandoneonLayout;transpose:number;
 mode:'tutor'|'free';initialDirection?:BellowsDirection;cue?:InstrumentPracticeCue;harmony?:GuitarInputHarmony;chords?:readonly GuitarInputHarmony[];bandoneonChords?:readonly SmartHarmony[];currentBandoneonChord?:string;bowedChords?:readonly SmartHarmony[];currentBowedChord?:string;
 projectTempo?:number;disabled?:boolean;referenceHz?:number;gainDb?:number;audioEngine?:'samples'|'synth';
}>();
const emit=defineEmits<{played:[attack:RecordSurfaceAttack]}>();
const surface=ref<{cancelGestures:()=>void}|null>(null);
const audioError=ref('');
let context:AudioContext|undefined,generation=0,sounded=false;
let guitarHints:readonly GuitarSampleRequest[]=[];
let warmingGuitar=false;
function warmGuitarChordSamples(requests:GuitarSampleRequest[]){
 guitarHints=requests;
 if(!requests.length||props.family!=='Guitar'||props.disabled||props.audioEngine==='synth')return;
 if(context?.state==='running'){void prepareGuitarSamplePilot(context,import.meta.env.BASE_URL,requests);return;}
 if(warmingGuitar||props.mode!=='free')return;
 warmingGuitar=true;const epoch=generation;
 void startAudioFromGesture().then(tone=>{
  if(epoch!==generation||props.disabled||props.audioEngine==='synth')return;
  context=tone.getContext().rawContext as AudioContext;
  return prepareGuitarSamplePilot(context,import.meta.env.BASE_URL,guitarHints);
 }).catch(()=>{/* An actual touch will retry audio unlock. */}).finally(()=>{warmingGuitar=false;});
}
function warmBowedChordSamples(requests:BowedSampleRequest[]){
 if(!requests.length||props.family!=='BowedStrings'||props.mode!=='free'||props.disabled||props.audioEngine==='synth')return;
 if(context?.state==='running'){void prepareLocalBowed(context,import.meta.env.BASE_URL,props.instrument,requests);return;}
 const epoch=generation;
 void startAudioFromGesture().then(tone=>{
  if(epoch!==generation||props.disabled||props.audioEngine==='synth')return;
  context=tone.getContext().rawContext as AudioContext;
  return prepareLocalBowed(context,import.meta.env.BASE_URL,props.instrument,requests);
 }).catch(()=>{/* The next played note can still unlock audio. */});
}
const input=useExpressiveRecordInput({
 beat:()=>-1,writePitch:pitch=>pitch,prepare(){},record(){},
 sound:attack=>{
  const epoch=generation;
  const play=(ctx:AudioContext)=>{
   if(props.disabled||epoch!==generation)return;
   const at=ctx.currentTime;
   const event={pitch:attack.pitch,velocity:attack.velocity,durationSeconds:attack.bellowsAttack==='short'?.065:1,
    guitarAttack:attack.guitarAttack,guitarStringMidi:attack.stringMidi,guitarFret:attack.guitarFret,guitarCaptureSetup:attack.guitarCaptureSetup,
    guitarTechnique:attack.guitarTechnique,guitarStroke:attack.guitarStroke,guitarRightFinger:attack.guitarRightFinger,
    bellowsAttack:attack.bellowsAttack,bellowsShake:attack.bellowsShake};
   const gain=props.gainDb??-4;
   const sampleBaseUrl=props.audioEngine!=='synth'?import.meta.env.BASE_URL:undefined;
   if(props.family==='Guitar'&&sampleBaseUrl!==undefined)void prepareGuitarSamplePilot(ctx,sampleBaseUrl,[event,...guitarHints]);
   const destination=roomInput(ctx);
   if(props.family==='Melodic'){
    const voice=playMelodicInput(ctx,props.instrument,attack.pitch,attack.velocity,destination,props.referenceHz,gain,attack.bowExpression);
    if(voice)sounded=true;
    return voice;
   }
   if(props.family==='BowedStrings'){
    if(sampleBaseUrl!==undefined)void prepareLocalBowed(ctx,sampleBaseUrl,props.instrument,[attack]);
    const voice=playBowedInputAudio(ctx,{...attack,instrument:props.instrument,referenceHz:props.referenceHz,
     expression:attack.bowExpression,gestureControlled:attack.bowGestureControlled,tremolo:attack.bowedTremolo?.rateHz,gainDb:gain},at,destination,sampleBaseUrl);
    if(voice)sounded=true;
    return voice;
   }
   const voice=props.family==='Guitar'?playGuitarNote(ctx,props.instrument,event,at,{held:true,referenceHz:props.referenceHz,gainDb:gain,sampleBaseUrl,destination}):
    playBandoneonNote(ctx,props.instrument,event,at,{held:true,referenceHz:props.referenceHz,gainDb:gain,destination,
     hand:attack.staffOverride===1?'right':attack.staffOverride===2?'left':undefined,direction:attack.bellowsDirection,pressure:attack.bellowsPressure});
   if(!voice)return;
   sounded=true;
   const minimum=at+.085,short=attack.bellowsAttack==='short';
   return {release:(damped?:boolean)=>damped?voice.stop():short?undefined:voice.release(Math.max(ctx.currentTime,minimum)),
    stop:()=>voice.stop(),expression:'setPressure' in voice?(p:number)=>voice.setPressure(p):undefined};
  };
  if(context?.state==='running')return play(context);
  return startAudioFromGesture().then(tone=>{
   if(epoch!==generation)return;
   context=tone.getContext().rawContext as AudioContext;
   return play(context);
  });
 },
 error:()=>{audioError.value='Sound is unavailable. Try playing a key again.';},
});
function attack(event:RecordSurfaceAttack){
 if(props.disabled)return;
 audioError.value='';
 input.attack(event);
 if(props.mode==='tutor')emit('played',event);
}
function cancelGestures(){
 generation++;guitarHints=[];input.clear(performance.now());surface.value?.cancelGestures();
 if(sounded&&context)clearRoomTail(context);
 sounded=false;
}
watch([()=>props.disabled,()=>props.instrument,()=>props.audioEngine],cancelGestures,{flush:'sync'});
onBeforeUnmount(cancelGestures);
defineExpose({cancelGestures});
</script>

<template>
 <DigitalInstrumentSurface ref="surface" :bandoneon-chords="bandoneonChords" :current-bandoneon-chord="currentBandoneonChord" :bowed-chords="bowedChords" :current-bowed-chord="currentBowedChord" :family="family" :instrument="instrument" :range="range" :layout="layout" :transpose="transpose" :section-key="sectionKey" :disabled="disabled"
  compact :tutor="mode==='tutor'" :practice="cue" :initial-direction="initialDirection" :project-tempo="projectTempo" :harmony="harmony" :chords="chords"
  @attack="attack" @release="input.release" @expression="input.expression" @pitch="input.pitch" @legato="input.legato" @vibrato="input.vibrato" @tremolo="input.tremolo" @sample-hints="warmGuitarChordSamples" @bowed-sample-hints="warmBowedChordSamples">
  <template v-if="$slots['practice-cue']" #practice-cue><slot name="practice-cue"/></template>
 </DigitalInstrumentSurface>
 <p v-if="audioError" role="status">{{audioError}}</p>
</template>
