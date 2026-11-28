<script setup lang="ts">
import {computed} from 'vue';

const props=defineProps<{opening?:number}>();
const percent=computed(()=>props.opening===undefined||!Number.isFinite(props.opening)?null:Math.round(Math.min(1,Math.max(0,props.opening))*100));
const explanation='Estimated from the score. 0% is fully closed, 100% fully open. This is not a sensor or pressure reading.';
</script>

<template>
 <span class="bellows-opening-meter" :title="explanation" :data-state="percent===null?'unknown':'estimated'">
  <span aria-hidden="true">Est. open</span>
  <meter v-if="percent!==null" class="bellows-opening-track"
    min="0" max="100" :value="percent" aria-label="Estimated bellows opening"
    :aria-valuetext="percent+'% open. '+explanation"/>
  <span v-else class="bellows-opening-track bellows-opening-unknown" aria-hidden="true"/>
  <b aria-hidden="true">{{percent===null?'—':percent+'%'}}</b>
  <span v-if="percent===null" class="bellows-opening-description">Bellows opening estimate unavailable</span>
 </span>
</template>

<style scoped>
.bellows-opening-description{position:absolute;inset:0 auto auto 0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.bellows-opening-meter{position:relative;display:inline-flex;align-items:center;flex:0 0 auto;gap:3px;white-space:nowrap;color:#d6e7ec;font-size:clamp(9px,1.3vw,12px);line-height:1}
.bellows-opening-meter b{min-width:4ch;text-align:right;font-variant-numeric:tabular-nums;color:#baf5ea}
.bellows-opening-track{display:block;appearance:none;width:clamp(20px,3.2vw,42px);height:7px}
.bellows-opening-track::-webkit-meter-bar,.bellows-opening-unknown{box-sizing:border-box;background:#182934;border:1px solid #7b97a7;border-radius:3px}
.bellows-opening-track::-webkit-meter-optimum-value{background:#75d5bc;border-radius:2px}
.bellows-opening-track::-moz-meter-bar{background:#75d5bc;border-radius:2px}
.bellows-opening-meter[data-state="unknown"] b{color:#a8bac4}
</style>
