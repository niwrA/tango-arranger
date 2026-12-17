<script setup lang="ts">
import {computed} from 'vue';
import type {ProgrammeEntry} from './cloudBands';
import AppIcon from './AppIcon.vue';
const props=defineProps<{entry:ProgrammeEntry;compact?:boolean}>();
const timing=computed(()=>[
 props.entry.rhythm,props.entry.bpm!==null?props.entry.bpm+' BPM':null,
 props.entry.countInMeasures!==null?(props.entry.countInMeasures===0?'No count-in':props.entry.countInMeasures+' measure(s) count-in'):null,
 props.entry.countInBy?'Lead: '+props.entry.countInBy:null,
 props.entry.upbeatBeats!==null?props.entry.upbeatBeats+' upbeat beats':null,
 props.entry.breakMinutes!==null?props.entry.breakMinutes+' min break':null
].filter(Boolean).join(' · '));
const kind=computed(()=>props.entry.kind==='intermission'?'Intermission':props.entry.kind==='announcement'?'Announcement':props.entry.publicationId?'Linked arrangement':'Piece without arrangement');
function referenceName(url:string,label:string|null){if(label)return label;try{return new URL(url).hostname;}catch{return 'Reference';}}
</script>
<template>
 <div class="offline-programme-cue" :class="{compact}">
  <div class="cue-title"><AppIcon :name="entry.kind==='intermission'?'pause':entry.kind==='announcement'?'info':entry.publicationId?'music':'link'"/><span><strong>{{entry.title}}</strong><small>{{kind}}</small></span></div>
  <div v-if="timing" class="cue-timing" aria-label="Programme instructions">{{timing}}</div>
  <small v-if="compact&&entry.publicationId&&timing">Programme instructions · score playback settings remain unchanged</small>
  <details v-if="compact&&(entry.notes||entry.references.length)"><summary>Notes and references</summary><p v-if="entry.notes">{{entry.notes}}</p><a v-for="(reference,index) in entry.references" :key="index" :href="reference.url" target="_blank" rel="noopener noreferrer">{{referenceName(reference.url,reference.label)}} ↗</a><small v-if="entry.references.length">Recording links require internet access.</small></details>
  <template v-else-if="!compact"><p v-if="entry.notes">{{entry.notes}}</p><div v-if="entry.references.length" class="cue-references"><h3>Musical references</h3><a v-for="(reference,index) in entry.references" :key="index" :href="reference.url" target="_blank" rel="noopener noreferrer">{{referenceName(reference.url,reference.label)}} ↗</a><small>Recording links require internet access.</small></div></template>
 </div>
</template>
<style scoped>
.offline-programme-cue{display:grid;gap:12px;min-width:0;max-width:100%;overflow-wrap:anywhere}
.cue-title{display:flex;align-items:center;gap:12px}
.cue-title>svg{flex:none;width:30px;height:30px}
.cue-title>span{display:grid;gap:4px;min-width:0}
.cue-title strong{font-size:clamp(22px,5vw,36px);line-height:1.15}
.cue-title small,.offline-programme-cue small{opacity:.8}
.cue-timing{font-size:clamp(16px,2.4vw,22px);font-weight:600;line-height:1.5}
.offline-programme-cue p,.cue-references h3{margin:0}
.cue-references,.offline-programme-cue details{display:grid;gap:6px}
.offline-programme-cue a{display:block;color:inherit;text-decoration:underline}
.offline-programme-cue.compact{gap:4px;flex:1 1 100%;font-size:.77rem}
.compact .cue-title{gap:6px}.compact .cue-title>svg{width:16px;height:16px}.compact .cue-title>span{display:flex;flex-wrap:wrap;gap:6px;align-items:baseline}.compact .cue-title strong{font-size:.85rem}.compact .cue-timing{font-size:.77rem}.compact summary{cursor:pointer}.compact p{margin-block:4px}
</style>
