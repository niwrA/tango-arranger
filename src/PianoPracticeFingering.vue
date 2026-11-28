<script setup lang="ts">
import type {PianoPracticeHint} from './pianoPracticeFingering';

defineProps<{
 current:readonly PianoPracticeHint[];
 next:readonly PianoPracticeHint[];
 label:(pitch:number)=>string;
 grandStaff:boolean;
}>();
</script>

<template>
 <aside v-if="current.length||next.length" class="piano-practice-fingering" aria-label="Piano hand and written finger hints">
  <div v-for="row in [{caption:'Now',hints:current},{caption:'Next',hints:next}]" :key="row.caption" class="piano-practice-fingering-row">
   <strong>{{row.caption}}</strong>
   <div v-if="row.hints.length" class="piano-practice-hints">
    <span v-for="hint in row.hints" :key="hint.staff+':'+hint.pitch+':'+(hint.finger??0)" class="piano-practice-finger"
      :class="hint.staff===2?'is-lower':'is-upper'"
      :title="(grandStaff?(hint.staff===2?'Lower staff, usually left hand · ':'Upper staff, usually right hand · '):'')+label(hint.pitch)+(hint.finger===undefined?' · No written finger':' · Written finger '+hint.finger)">
     <span v-if="grandStaff" class="piano-practice-hand">{{hint.staff===2?'LH':'RH'}}</span>
     <span>{{label(hint.pitch)}}</span>
     <b v-if="hint.finger!==undefined" :aria-label="'Written finger '+hint.finger">{{hint.finger}}</b>
    </span>
   </div>
   <span v-else aria-hidden="true">—</span>
  </div>
 </aside>
</template>

<style scoped>
.piano-practice-fingering{display:grid;flex:0 0 auto;min-width:0;gap:3px;padding:4px 6px;border:1px solid #496677;border-radius:6px;background:#1d3240;color:#dfebf2;font-size:11px}
.piano-practice-fingering-row{display:grid;grid-template-columns:3em minmax(0,1fr);align-items:baseline;gap:3px;min-width:0}
.piano-practice-fingering-row>strong{color:#bfd5e2}
.piano-practice-hints{display:flex;flex-wrap:wrap;gap:3px 6px;min-width:0}
.piano-practice-finger{display:inline-flex;align-items:center;gap:3px;white-space:nowrap;font-variant-numeric:tabular-nums}
.piano-practice-hand{font-size:9px;color:#b9d5ef;font-weight:750}
.piano-practice-finger.is-upper .piano-practice-hand{color:#f2cf93}
.piano-practice-finger b{min-inline-size:1.3em;border:1px solid #87acbd;border-radius:4px;text-align:center;color:#eef8ff;font-size:10px}
</style>
