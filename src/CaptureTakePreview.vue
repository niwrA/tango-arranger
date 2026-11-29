<script setup lang="ts">
import {computed,defineAsyncComponent,ref,watch} from 'vue';
import AppIcon from './AppIcon.vue';
import {GUITAR_STANDARD_TUNING,isGuitarInstrument} from './guitarFretboard';
import {validBellowsPressureCurve} from './bellowsPressureCurve';
import {captureReviewScore,type CaptureReviewNote,type CaptureTakeTiming} from './captureTakeReview';
import {midiName,type Instrument,type Project,type Score} from './music';

const ScorePreview=defineAsyncComponent(()=>import('./ScorePreview.vue'));
const props=defineProps<{notes:readonly CaptureReviewNote[];project:Project;instrument:Instrument;first:number;last:number;timing:CaptureTakeTiming;disabled:boolean}>();
const emit=defineEmits<{audition:[note:CaptureReviewNote];edit:[note:CaptureReviewNote];measure:[bar:number]}>();
const display=ref<'roll'|'score'|'list'>('roll');
const selected=ref<number|null>(null);
const activeNote=computed(()=>selected.value!==null?props.notes[selected.value]:undefined);
const beats=computed(()=>props.project.beats);
const measures=computed(()=>Array.from({length:props.last-props.first+1},(_,i)=>props.first+i));
const totalBeats=computed(()=>measures.value.length*beats.value);
const score=computed<Score>(()=>({[props.instrument]:captureReviewScore(props.notes,beats.value,props.instrument)} as Score));
const byMeasure=computed(()=>{
 const groups=new Map<number,Array<{note:CaptureReviewNote;index:number}>>();
 props.notes.forEach((note,index)=>{if(!groups.has(note.bar))groups.set(note.bar,[]);groups.get(note.bar)!.push({note,index});});
 return groups;
});
const low=computed(()=>Math.max(0,props.notes.reduce((n,x)=>Math.min(n,x.pitch),127)-1));
const high=computed(()=>Math.min(127,props.notes.reduce((n,x)=>Math.max(n,x.pitch),0)+1));
const pitches=computed(()=>Array.from({length:Math.max(0,high.value-low.value+1)},(_,i)=>high.value-i));
function label(pitch:number){return midiName(pitch+(props.project.transposeSemitones??0));}
function short(n:number){return Number(n.toFixed(3));}
function durationLabel(duration:number){return short(duration)+(short(duration)===1?' beat':' beats');}
function guitarString(note:CaptureReviewNote){
 const index=note.stringMidi===undefined?-1:GUITAR_STANDARD_TUNING.findIndex(pitch=>pitch===note.stringMidi);
 return isGuitarInstrument(props.instrument)&&index>=0?'String '+(6-index):'';
}
function noteLabel(n:CaptureReviewNote){return label(n.pitch)+(guitarString(n)?', '+guitarString(n):'')+', measure '+(n.bar+1)+', beat '+short(n.beat+1)+', '+durationLabel(n.duration)+(validBellowsPressureCurve(n.bellowsPressureCurve)?', recorded bellows pressure curve':'');}
function left(n:CaptureReviewNote){return ((n.bar-props.first)*beats.value+n.beat)/totalBeats.value*100+'%';}
function width(n:CaptureReviewNote){return n.duration/totalBeats.value*100+'%';}
function audition(index:number){selected.value=index;const note=props.notes[index];if(note&&!props.disabled)emit('audition',note);}
watch(()=>[props.notes,props.timing],()=>{selected.value=null;});
</script>

<template>
 <section class="take-preview" aria-label="Recorded notes preview">
  <div class="take-view-switch" role="group" aria-label="Take preview view">
   <button type="button" class="secondary" :aria-pressed="display==='roll'" @click="display='roll'">Piano roll</button>
   <button type="button" class="secondary" :aria-pressed="display==='score'" @click="display='score'">Score</button>
   <button type="button" class="secondary" :aria-pressed="display==='list'" @click="display='list'">List</button>
  </div>
  <p v-if="!notes.length" class="take-empty">No notes in this take view.</p>
  <div v-else-if="display==='roll'" class="take-roll-scroll" role="region" aria-label="Scrollable recording piano roll" tabindex="0">
   <div class="take-roll" :style="{minWidth:Math.max(280,totalBeats*36+43)+'px','--measure-width':100/measures.length+'%','--beat-width':100/totalBeats+'%'}">
    <div class="take-roll-corner">Pitch</div>
    <div class="take-ruler" aria-label="Measures">
     <span v-for="bar in measures" :key="bar" :aria-label="'Measure '+(bar+1)">m. {{bar+1}}</span>
    </div>
    <div class="take-pitch-scale" aria-hidden="true">
     <span v-for="pitch in pitches" :key="pitch" :class="{'take-accidental':[1,3,6,8,10].includes(pitch%12)}">{{label(pitch)}}</span>
    </div>
    <div class="take-roll-lanes" :style="{height:(pitches.length*22)+'px'}">
     <button v-for="(note,i) in notes" :key="i" type="button" class="take-roll-note"
      :style="{left:left(note),width:width(note),top:((high-note.pitch)*22+2)+'px'}"
      :aria-pressed="selected===i" :aria-label="noteLabel(note)" :title="noteLabel(note)"
      :disabled="disabled" @click="audition(i)">{{label(note.pitch)}}</button>
    </div>
   </div>
  </div>
  <div v-else-if="display==='score'">
   <p v-if="timing==='raw'" class="take-description">Notation rounds to readable values. The piano roll and list show the unsnapped timing.</p>
   <ScorePreview :project="project" :score="score" :instrument="instrument" :from-measure="first+1" :to-measure="last+1" :interactive="false"/>
  </div>
  <div v-else class="take-list" aria-label="Recorded notes by measure">
   <section v-for="bar in measures" :key="bar">
    <h4>Measure {{bar+1}}
     <button type="button" class="secondary icon-action" :disabled="disabled||!byMeasure.get(bar)?.length" :aria-label="'Play measure '+(bar+1)" @click="emit('measure',bar)"><AppIcon name="play"/></button>
    </h4>
    <p v-if="!byMeasure.get(bar)?.length" class="take-description">Rest</p>
    <ol v-else>
     <li v-for="({note,index}) in byMeasure.get(bar)" :key="index">
      <button type="button" class="secondary take-list-note" :disabled="disabled" :aria-label="noteLabel(note)" @click="audition(index)">
       <strong>{{label(note.pitch)}}<template v-if="guitarString(note)"> · {{guitarString(note)}}</template></strong><span>Beat {{short(note.beat+1)}}</span><span>{{durationLabel(note.duration)}}</span>
      </button>
      <button v-if="timing==='draft'" type="button" class="secondary take-edit" :disabled="disabled" :aria-label="'Edit '+noteLabel(note)" @click="emit('edit',note)">Edit</button>
     </li>
    </ol>
   </section>
  </div>
  <div v-if="activeNote&&display==='roll'" class="take-note-detail" role="status">
   <strong>{{label(activeNote.pitch)}}<template v-if="guitarString(activeNote)"> · {{guitarString(activeNote)}}</template></strong>
   <span>Measure {{activeNote.bar+1}} · beat {{short(activeNote.beat+1)}} · {{durationLabel(activeNote.duration)}}</span>
   <button v-if="timing==='draft'" type="button" class="secondary take-edit" :disabled="disabled" @click="emit('edit',activeNote)">Edit note</button>
  </div>
 </section>
</template>

<style scoped>
.take-preview{display:grid;min-width:0;gap:.5rem;margin:.55rem 0}
.take-view-switch{display:flex;gap:.3rem;flex-wrap:wrap}
.take-view-switch button[aria-pressed=true]{border-color:#68b2a3;background:#214c4b;color:#e8fffa}
.take-description,.take-empty{margin:.3rem 0;color:var(--muted,#afc4d1);font-size:.85rem}
.take-roll-scroll{max-height:min(52vh,340px);overflow:auto;border:1px solid #46647a;border-radius:.55rem;background:#13242e}
.take-roll{display:grid;grid-template-columns:43px minmax(0,1fr);grid-template-rows:28px minmax(0,1fr);color:#e1edf3}
.take-roll-corner,.take-ruler{position:sticky;top:0;z-index:2;background:#263f50}
.take-roll-corner{left:0;z-index:3;padding:.3rem;font-size:.72rem}
.take-ruler{display:grid;grid-auto-columns:1fr;grid-auto-flow:column}
.take-ruler span{border-left:1px solid #6b8597;padding:.28rem .35rem;font-size:.73rem;white-space:nowrap}
.take-pitch-scale{display:grid;grid-auto-rows:22px;position:sticky;left:0;z-index:1;background:#263f50}
.take-pitch-scale span{padding:2px 5px;border-bottom:1px solid #416071;font-size:.7rem}
.take-pitch-scale .take-accidental{background:#192c39}
.take-roll-lanes{position:relative;background-image:linear-gradient(90deg,#839aab 1px,transparent 1px),linear-gradient(90deg,#395467 1px,transparent 1px),repeating-linear-gradient(#142833 0 21px,#395467 21px 22px);background-size:var(--measure-width) 100%,var(--beat-width) 100%,100% 100%}
.take-roll-note{position:absolute;min-width:5px;min-height:0;height:18px;padding:0 .15rem;overflow:hidden;border:1px solid #b4fff3;border-radius:4px;text-align:left;white-space:nowrap;line-height:1;font-size:.68rem;font-weight:700;color:#10332e;background:#7cddc8}
.take-roll-note[aria-pressed=true],.take-roll-note:focus-visible{z-index:1;background:#ffe1a0;color:#312715}
.take-list{display:grid;gap:.45rem;max-height:min(52vh,340px);overflow:auto}
.take-list section{padding:.45rem;border:1px solid #46647a;border-radius:.5rem}
.take-list h4{display:flex;align-items:center;gap:.45rem;margin:0 0 .3rem;font-size:.9rem}
.take-list ol{padding:0;margin:0;display:grid;gap:.23rem}
.take-list li,.take-note-detail{display:flex;align-items:center;gap:.4rem;font-size:.82rem}
.take-list-note{display:grid;grid-template-columns:3rem 1fr 1fr;align-items:center;gap:.25rem;flex:1;min-width:0;text-align:left;font-size:.76rem}
.take-note-detail{flex-wrap:wrap}
.take-edit{font-size:.78rem}
</style>
