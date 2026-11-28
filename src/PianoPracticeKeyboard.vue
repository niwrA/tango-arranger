<script setup lang="ts">
import {computed} from 'vue';
import {pianoWindowCovering} from './pianoRegisters';
import {midiName} from './music';
import type {PianoPracticeFeedback,PianoPracticeKeyState} from './pianoPracticeFeedback';

const props=defineProps<{feedback:PianoPracticeFeedback;harmony?:{symbol:string;tones:readonly number[]};measurePitches:readonly number[];splitPitch:number;transpose:number;emptyLabel:string}>();
const pitchLabel=(pitch:number)=>midiName(pitch).replace('#','♯');
const pianoNote=(pitch:number)=>pitchLabel(pitch).replace(/-?\d+$/,'');
// Keep the view stable as the player hits wrong keys. A far-away key is
// named instead of shifting both hands' view under the current exercise.
const windows=computed(()=>{
 const pitches=[...props.measurePitches,...props.feedback.context,...(props.feedback.target===null?[]:[props.feedback.target])];
 return (['lower','upper'] as const).map(id=>{
  const view=pianoWindowCovering(pitches,id,props.splitPitch,9);
  return {id,view,keys:[
   ...view.whites.map(pitch=>({pitch,black:false,left:0})),
   ...view.blacks.map(key=>({...key,black:true}))
  ]};
 });
});
function keyState(pitch:number,register:'lower'|'upper'){
 if((pitch<props.splitPitch)!==(register==='lower'))return undefined;
 return props.feedback.keys.get(pitch);
}
function isHeard(pitch:number,register:'lower'|'upper'){
 return props.feedback.heard===pitch&&(pitch<props.splitPitch)===(register==='lower');
}
const harmonyTones=computed(()=>new Set(props.harmony?.tones??[]));
const labels:Record<PianoPracticeKeyState,string>={context:'Companions',target:'Target',missing:'Missing',correct:'Correct',replay:'Replay',extra:'Extra'};
const marks:Record<PianoPracticeKeyState,string>={context:'◦',target:'',missing:'+',correct:'✓',replay:'↺',extra:'×'};
const legend=computed(()=>{
 const states:PianoPracticeKeyState[]=props.feedback.mode==='midi'?['context','missing','correct','replay','extra']:['context','target'];
 return states.flatMap(state=>{
  const pitches=[...props.feedback.keys].filter(([,s])=>s===state).map(([pitch])=>pitch).sort((a,b)=>a-b);
  return pitches.length?[{state,label:labels[state],mark:marks[state],pitches:pitches.map(pitchLabel).join(' · ')}]:[];
 });
});
const offBoard=computed(()=>{
 const pitch=props.feedback.heard;
 const visibility=(p:number)=>windows.value[p<props.splitPitch?0:1].keys.some(key=>key.pitch===p);
 const pitches=[...props.feedback.keys].filter(([p,state])=>state!=='context'&&!visibility(p)).map(([p])=>p);
 if(pitch!==null&&!visibility(pitch))pitches.push(pitch);
 return [...new Set(pitches)].map(pitchLabel).join(' · ');
});
</script>

<template>
 <section class="piano-practice-keyboard" aria-label="Piano practice keyboard" :data-mode="feedback.mode">
  <div v-if="transpose" class="piano-practice-pitch-basis">Keys show written pitch · sounds {{transpose>0?'+':''}}{{transpose}} semitones</div>
  <div class="piano-practice-manuals" aria-hidden="true">
   <div v-for="{id,view,keys} in windows" :key="id" class="piano-practice-register" :style="{'--white-count':view.whites.length}">
    <span class="piano-practice-range">{{id==='lower'?'Lower':'Upper'}} · {{pitchLabel(view.start)}}–{{pitchLabel(view.end)}}</span>
    <div v-for="key in keys" :key="key.pitch" class="piano-practice-key" :class="{'is-black':key.black}"
     :data-pitch="key.pitch" :data-chord-tone="harmonyTones.has(key.pitch%12)||undefined" :data-key-state="keyState(key.pitch,id)" :data-heard="isHeard(key.pitch,id)||undefined"
     :style="key.black?{left:key.left+'%'}:undefined"
     :title="pitchLabel(key.pitch)+(keyState(key.pitch,id)?' · '+labels[keyState(key.pitch,id)!]:'')+(isHeard(key.pitch,id)?' · Heard':'')">
     <span v-if="keyState(key.pitch,id)||isHeard(key.pitch,id)" class="piano-practice-key-mark">
       {{isHeard(key.pitch,id)?'H':marks[keyState(key.pitch,id)!]||pianoNote(key.pitch)}}
     </span>
    </div>
   </div>
  </div>
  <div class="piano-practice-legend">
   <span v-if="harmony" data-cue="harmony"><b><span aria-hidden="true">• </span>{{harmony.symbol}}</b> chord tones</span>
   <span v-for="item in legend" :key="item.state" :data-cue="item.state"><b><span v-if="item.mark" aria-hidden="true">{{item.mark}} </span>{{item.label}}</b> {{item.pitches}}</span>
   <span v-if="feedback.mode==='microphone'" data-cue="heard"><b><span aria-hidden="true">H </span>Heard</b> {{feedback.heard===null?'—':pitchLabel(feedback.heard)}}</span>
   <small v-if="!legend.length&&feedback.mode!=='microphone'">{{emptyLabel}}</small>
   <small v-if="offBoard">Outside shown keys: {{offBoard}}</small>
  </div>
 </section>
</template>

<style scoped>
.piano-practice-keyboard{width:100%;min-width:0;display:grid;gap:4px;color:#d3e3ee}
.piano-practice-pitch-basis{font-size:.68rem;line-height:1.2}
.piano-practice-manuals{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
.piano-practice-register{
 position:relative;display:grid;grid-template-columns:repeat(var(--white-count),minmax(0,1fr));grid-template-rows:1fr;
 height:clamp(56px,8.6dvh,76px);box-sizing:border-box;border:1px solid #8196a7;border-radius:6px;
 min-width:0;overflow:hidden;background:#dce5eb
}
.piano-practice-range{
 position:absolute;top:2px;left:3px;z-index:3;background:#233b4c;border:1px solid #607b8f;border-radius:3px;
 color:#ecf6fa;line-height:1.15;font-size:clamp(7px,1.2vw,10px);font-weight:700;
 padding:1px 3px;white-space:nowrap;max-width:calc(100% - 6px);overflow:hidden;text-overflow:ellipsis;pointer-events:none
}
.piano-practice-key{position:relative;display:flex;align-items:flex-end;justify-content:center;min-width:0;border-right:1px solid #9daab4;background:#edf1f4;color:#25323d;padding-bottom:3px}
.piano-practice-key.is-black{
 position:absolute;top:0;transform:translateX(-50%);z-index:1;
 width:calc(67% / var(--white-count));height:68%;background:#253643;color:#fff;
 border:1px solid #536371;border-top:0;border-radius:0 0 3px 3px;padding-bottom:2px
}
.piano-practice-key-mark{min-width:0;font:800 clamp(8px,1.45vw,13px)/1 system-ui,sans-serif;white-space:nowrap}
.piano-practice-key.is-black .piano-practice-key-mark{font-size:clamp(7px,1.18vw,11px)}
.piano-practice-key[data-chord-tone]::after{
 content:"";position:absolute;left:50%;bottom:15px;transform:translateX(-50%);width:4px;height:4px;border-radius:50%;
 background:#5294a6;pointer-events:none
}
.piano-practice-key.is-black[data-chord-tone]::after{bottom:12px;background:#8dc0ce}
.piano-practice-key[data-key-state=context] .piano-practice-key-mark{color:#227388}
.piano-practice-key.is-black[data-key-state=context] .piano-practice-key-mark{color:#90c9d8}
.piano-practice-key[data-key-state=target],.piano-practice-key[data-key-state=missing],.piano-practice-key[data-key-state=replay]{
 outline:2px solid #ad6215;outline-offset:-2px;background:#fff6df;color:#6a3b04
}
.piano-practice-key[data-key-state=missing]{outline-style:dashed}
.piano-practice-key[data-key-state=replay]{outline-style:dotted}
.piano-practice-key[data-key-state=correct]{background:#9ae5c2;color:#123d2d;box-shadow:inset 0 0 0 2px #26704e}
.piano-practice-key[data-key-state=extra]{background:#ffc4c3;color:#651c25;box-shadow:inset 0 0 0 2px #a23e48}
.piano-practice-key[data-heard] .piano-practice-key-mark{background:#e0d6fc;color:#4d337b;box-shadow:0 0 0 1px #9366cf;border-radius:3px;padding:1px}
.piano-practice-legend{display:flex;flex-wrap:wrap;gap:2px 5px;align-items:center;align-content:flex-start;height:35px;overflow:auto;font-size:clamp(9px,1.25vw,12px);line-height:1.2}
.piano-practice-legend>span{border:1px solid #4e687a;border-radius:4px;padding:1px 4px}
.piano-practice-legend :is([data-cue=context],[data-cue=harmony]){color:#a4d4df}
.piano-practice-legend :is([data-cue=target],[data-cue=missing],[data-cue=replay]){color:#ffddac}
.piano-practice-legend [data-cue=correct]{color:#9ae5c2}
.piano-practice-legend [data-cue=extra]{color:#ffc4c3}
.piano-practice-legend [data-cue=heard]{color:#dfccff}
.piano-practice-legend>small{font-size:inherit}
</style>
