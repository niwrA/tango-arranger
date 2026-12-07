<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref} from 'vue';
import {practiceRecordingPulse,recordingBeatProgress,type PracticeRecordingClock,type RecordingBeatTick} from './practiceRecordingPulse';

const props=defineProps<{clock?:PracticeRecordingClock;tick?:RecordingBeatTick;beatPosition?:number;beats:number;firstMeasure?:number;prominent?:boolean;compact?:boolean;scoreSide?:boolean}>();
const now=ref(performance.now());
let frame=0;
function update(time:number){
 now.value=time;
 frame=requestAnimationFrame(update);
}
onMounted(()=>{if(props.beatPosition===undefined)frame=requestAnimationFrame(update);});
onBeforeUnmount(()=>cancelAnimationFrame(frame));
const pulse=computed(()=>{
 if(props.tick)return {...props.tick,progress:recordingBeatProgress(now.value,props.tick)};
 const clock=props.clock!;
 return practiceRecordingPulse(props.beatPosition??(now.value-clock.startMs)/clock.msPerBeat,props.beats,clock.totalBeats,props.firstMeasure??1);
});
const bpm=computed(()=>Math.round(60000/(props.tick??props.clock!).msPerBeat));
const isCountIn=computed(()=>pulse.value.phase==='count-in'||pulse.value.phase==='waiting');
const label=computed(()=>isCountIn.value?'Count-in · Get ready':
 pulse.value.phase==='finish'?'Finishing recording':`Recording · Measure ${pulse.value.measure}`);
</script>

<template>
 <div class="recording-beat" :class="{'is-count-in':isCountIn,'is-prominent':prominent||compact&&isCountIn,'is-compact':compact&&!isCountIn,'is-score-side':scoreSide}" aria-label="Visual recording metronome">
  <div class="recording-beat-heading">
   <strong role="status">{{label}}</strong>
   <span>{{bpm}} BPM</span>
  </div>
  <div class="recording-beat-grid" :style="{gridTemplateColumns:`repeat(${beats},minmax(0,1fr))`}">
   <div v-for="tick in beats" :key="tick" class="recording-beat-cell"
    :class="{'is-downbeat':tick===1,'is-current':tick===pulse.beat,'is-elapsed':tick<pulse.beat}"
    :aria-current="tick===pulse.beat?'step':undefined">
    <strong>{{tick}}</strong><span v-if="tick===1">Downbeat</span>
    <div v-if="tick===pulse.beat" class="recording-beat-progress" :style="{transform:`scaleX(${pulse.progress})`}" aria-hidden="true"></div>
   </div>
  </div>
 </div>
</template>

<style scoped>
.recording-beat{--beat-accent:#7de3b5;box-sizing:border-box;width:100%;padding:5px 7px 7px;border:1px solid #527886;border-radius:8px;background:#142733}
/* The larger recording guide remains legible from a music stand without moving the layout each beat. */
.recording-beat.is-prominent{padding:9px 10px 10px;margin-block:8px;--beat-accent:#78e6b2}
.is-prominent .recording-beat-heading{font-size:clamp(13px,3vw,16px);margin-bottom:7px}
.is-prominent .recording-beat-cell{min-height:clamp(52px,13vh,106px)}
.is-prominent .recording-beat-cell strong{font-size:clamp(25px,7vw,56px)}
.is-prominent .recording-beat-cell.is-current.is-downbeat{background:#ffde8e}
.is-prominent .recording-beat-progress{height:6px}
@media(max-width:480px){.is-prominent .recording-beat-cell span{display:none}}
.recording-beat.is-compact{display:grid;grid-template-columns:minmax(5ch,auto) minmax(0,1fr);align-items:center;gap:8px;padding:4px 6px}
.is-compact .recording-beat-heading{display:grid;gap:0;margin:0;font-size:10px;line-height:1.15}
.is-compact .recording-beat-cell{min-height:26px;padding-bottom:1px}
.is-compact .recording-beat-cell strong{font-size:clamp(16px,3vw,23px)}
.is-compact .recording-beat-cell span{display:none}
.is-compact .recording-beat-progress{height:3px}
.is-score-side.is-prominent .recording-beat-cell{min-height:clamp(50px,9vh,76px)}
.recording-beat.is-compact.is-score-side{flex:0 0 auto;gap:7px;padding:4px 5px}
.is-score-side.is-compact .recording-beat-cell{min-height:33px}
.is-score-side.is-compact .recording-beat-cell strong{font-size:clamp(20px,4vw,27px)}
.is-score-side.is-compact .recording-beat-cell.is-current.is-downbeat{background:#ffde8e}
.recording-beat.is-count-in{--beat-accent:#ffd489}
.recording-beat-heading{display:flex;justify-content:space-between;gap:6px;align-items:baseline;margin-bottom:4px;font-size:12px}
.recording-beat-heading strong{color:var(--beat-accent)}
.recording-beat-heading>span{color:#d5e2eb;font-variant-numeric:tabular-nums;white-space:nowrap}
.recording-beat-grid{display:grid;gap:5px}
.recording-beat-cell{min-width:0;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:4px;min-height:clamp(34px,6vh,56px);padding:0 3px 3px;border:1px solid #557080;border-radius:5px;background:#233b4a;color:#e5edf4}
.recording-beat-cell strong{font-size:clamp(18px,3vw,32px);line-height:1;font-variant-numeric:tabular-nums}
.recording-beat-cell span{font-size:10px;font-weight:650;overflow:hidden;text-overflow:ellipsis}
.recording-beat-cell.is-downbeat{border-width:2px}
.recording-beat-cell.is-current{background:var(--beat-accent);border-color:#fff8;color:#122530}
.recording-beat-cell.is-elapsed:not(.is-current){background:#1b303c;color:#a9bfcd}
.recording-beat-progress{position:absolute;bottom:0;left:0;width:100%;height:4px;background:#16303c;transform-origin:left}
@media(prefers-reduced-motion:reduce){.recording-beat-progress{display:none}}
</style>
