<script setup lang="ts">
import {computed} from 'vue';
import type {practiceScore,recordPracticeBest} from './practiceScore';
type Score=ReturnType<typeof practiceScore>;
const props=defineProps<{score:Score;personalBest:ReturnType<typeof recordPracticeBest>|null}>();
const categories=[
 {key:'matched',label:'Pitch matched'},
 {key:'wrong',label:'Wrong pitch'},
 {key:'missed',label:'No detection'},
 {key:'unresolved',label:'Repeat unresolved'},
 {key:'extra',label:'Extra detection'},
] as const;
const progress=computed(()=>props.score.percent===null?0:props.score.percent);
</script>
<template>
 <section class="take-scorecard" aria-label="Practice score">
  <div class="take-scorecard-main">
   <div class="take-score-orbit" :style="{'--take-progress':progress+'%'}">
    <strong class="take-score-number">{{score.percent??'—'}}<span v-if="score.percent!==null">%</span></strong>
   </div>
   <div class="take-score-text">
    <p class="take-score-eyebrow">Take score</p>
    <h4>{{score.matched}} of {{score.expected}} expected pitches matched</h4>
    <p v-if="personalBest?.stored" class="take-score-best">
     <strong v-if="personalBest.newBest">{{personalBest.previousBest===null?'Personal best set':'New personal best'}}</strong>
     <strong v-else>Personal best {{personalBest.best}}%</strong>
     <span v-if="personalBest.delta!==null">
      {{personalBest.delta===0?' · tied':personalBest.delta>0?' · +'+personalBest.delta+' pts':' · '+Math.abs(personalBest.delta)+' pts to go'}}
     </span>
    </p>
    <p v-else-if="score.percent===null" class="take-score-best">No reference notes to score.</p>
   </div>
  </div>
  <div v-if="score.expected+score.extra" class="take-score-distribution" aria-hidden="true">
   <span v-for="category in categories" v-show="score[category.key]>0" :key="category.key"
    :class="'is-'+category.key" :style="{flexGrow:score[category.key]}"></span>
  </div>
  <ul class="take-score-categories" aria-label="Detection counts">
   <li v-for="category in categories" :key="category.key" :class="'is-'+category.key">
    <strong>{{score[category.key]}}</strong><span>{{category.label}}</span>
   </li>
  </ul>
  <details class="take-score-explain">
   <summary>How it’s scored</summary>
   <p>Matched pitches ÷ (expected notes + extra detections), rounded to a whole percent. A repeat without a clear attack is unconfirmed, not a wrong pitch. Timing, duration and intonation are shown separately in Details.</p>
   <p>Personal bests stay in this browser and compare only the same passage and recording settings. Takes with no detected pitch don’t set a best.</p>
  </details>
 </section>
</template>
<style scoped>
.take-scorecard{display:grid;gap:12px;padding:clamp(12px,2.4vw,20px);margin:0 0 12px;border:1px solid #456478;border-radius:13px;background:radial-gradient(ellipse at 10% 5%,#23465c 0,transparent 58%),linear-gradient(135deg,#182e41,#102230);color:#eaf3f8;box-shadow:0 6px 20px #0003}
.take-scorecard-main{display:flex;align-items:center;gap:clamp(12px,3vw,24px)}
.take-score-orbit{width:clamp(66px,13vw,96px);aspect-ratio:1;flex:none;display:grid;place-items:center;position:relative;isolation:isolate;border-radius:50%;background:conic-gradient(#84e4bc var(--take-progress),#456172 0)}
.take-score-orbit:before{content:'';position:absolute;inset:5px;border-radius:50%;background:#102733;z-index:-1}
.take-score-number{font-size:clamp(25px,6vw,43px);line-height:1;letter-spacing:-.055em;font-variant-numeric:tabular-nums;white-space:nowrap}
.take-score-number span{font-size:.52em;margin-left:2px;letter-spacing:0;color:#a6e9d4}
.take-score-text{min-width:0;display:grid;gap:4px}
.take-score-text h4,.take-score-text p,.take-score-explain p{margin:0}
.take-score-eyebrow{font-size:11px;letter-spacing:.13em;text-transform:uppercase;font-weight:800;color:#b9dbe9}
.take-score-text h4{font-size:clamp(15px,3vw,21px);line-height:1.2}
.take-score-best{color:#ffdf9a;font-size:.83rem}
.take-score-distribution{display:flex;gap:2px;height:7px;overflow:hidden;border-radius:9px}
.take-score-distribution span{background:var(--tone);min-width:2px}
.is-matched{--tone:#8ae5be}.is-wrong{--tone:#ffc096}.is-missed{--tone:#ffa9bf}.is-unresolved{--tone:#ffde8a}.is-extra{--tone:#ccbdff}
.take-score-categories{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));list-style:none;padding:0;margin:0;gap:5px}
.take-score-categories li{display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:3px;min-width:0;padding:6px 3px;border-top:1px solid var(--tone);border-radius:5px;background:#0f2232}
.take-score-categories strong{font-variant-numeric:tabular-nums;font-size:clamp(14px,4vw,20px);color:var(--tone);line-height:1}
.take-score-categories span{font-size:clamp(9px,2.6vw,12px);line-height:1.1;overflow-wrap:anywhere}
.take-score-explain{font-size:.78rem;color:#c7dce7}.take-score-explain summary{cursor:pointer;width:fit-content}.take-score-explain p{margin-top:5px}
@media (forced-colors:active){.take-score-orbit,.take-score-categories li{border:1px solid CanvasText}}
</style>
