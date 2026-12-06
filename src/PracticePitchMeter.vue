<script setup lang="ts">
import {computed} from 'vue';
const props=defineProps<{cents:number|null;tolerance:number;label:string;status:string}>();
const clamped=computed(()=>props.cents===null?undefined:Math.max(-50,Math.min(50,props.cents)));
const tone=computed(()=>Math.round(145*(1-Math.min(1,Math.abs(props.cents??0)/50))));
</script>
<template>
 <div class="practice-pitch-meter" role="meter" :aria-label="label" aria-valuemin="-50" aria-valuemax="50"
  :aria-valuenow="clamped" :aria-valuetext="cents===null?status:cents+' cents · '+status" :class="{'has-pitch':clamped!==undefined}">
  <div class="pitch-window" :style="{left:(50-tolerance)+'%',width:(2*tolerance)+'%'}"></div>
  <div class="pitch-center"></div>
  <div v-if="clamped!==undefined" class="pitch-marker" :style="{left:(50+clamped)+'%',backgroundColor:'hsl('+tone+' 78% 72%)'}"></div>
 </div>
</template>
<style scoped>
.practice-pitch-meter{position:absolute;inset:0;border-radius:inherit;background:linear-gradient(90deg,#963e39 0%,#987335 25%,#30744e 50%,#987335 75%,#963e39 100%);opacity:.4;overflow:hidden}
.practice-pitch-meter.has-pitch{opacity:1}
.pitch-window{position:absolute;inset-block:0;border-inline:1px dashed #e1f5e8;background:#d3ffe51a}
.pitch-center{position:absolute;inset-block:0;left:50%;width:1px;background:#e1f5e8}
.pitch-marker{position:absolute;inset-block:0;width:6px;max-width:100%;border:1px solid #fff;border-radius:2px;box-shadow:0 0 4px #000;box-sizing:border-box;transform:translateX(-50%);transition:left 65ms linear,background-color 65ms linear}
@media(prefers-reduced-motion:reduce){.pitch-marker{transition:none}}
</style>
