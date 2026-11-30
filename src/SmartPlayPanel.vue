<script setup lang="ts">
import {computed} from 'vue';
import {instrumentFamily,midiName,sectionKey,soundingChord,type Instrument,type Project} from './music';
import {smartHarmonyAt} from './smartHarmony';
import {defaultSmartPlay,smartPads,smartPatterns,type SmartPad,type SmartPlayConfig} from './smartPlay';
import type {BellowsDirection} from './bandoneonLayout';
const props=defineProps<{project:Project;instrument:Instrument;bar:number;beat:number;context:'record'|'free'|'learn';running?:boolean;disabled?:boolean;alteredGuitar?:boolean}>();
const settings=defineModel<SmartPlayConfig>('settings',{default:defaultSmartPlay});
const open=defineModel<boolean>('open',{default:false});
const direction=defineModel<BellowsDirection>('direction',{default:'pull'});
const emit=defineEmits<{play:[pad:SmartPad,expression:number];transport:[]}>();
const options=computed(()=>smartPatterns(props.project.beats));
const guitar=computed(()=>instrumentFamily(props.instrument)==='Guitar');
const bellows=computed(()=>instrumentFamily(props.instrument)==='Bandoneon');
const harmony=computed(()=>smartHarmonyAt(props.project,props.bar,props.beat));
const scale=computed(()=>{
 const row=props.project.bars[props.bar];
 return row?soundingChord(sectionKey(props.project,row.section),'C',props.project.transposeSemitones??0):'';
});
const pads=computed(()=>open.value?smartPads(props.project,props.instrument,props.bar,props.beat,settings.value.highlight,direction.value)
 .filter(p=>props.context!=='learn'||p.tones.length===1):[]);
const activePattern=computed(()=>props.context==='record'&&settings.value.mode==='pattern');
function set<K extends keyof SmartPlayConfig>(key:K,value:SmartPlayConfig[K]){
 settings.value={...settings.value,[key]:value};
}
function padLabel(p:SmartPad){return p.label+' '+p.tones.map(n=>midiName(n.pitch)).join(' ');}
</script>
<template>
 <details class="smart-play" :open="open" @toggle="e=>{const value=(e.target as HTMLDetailsElement).open;if(!running||value)open=value}">
  <summary>Smart Play <span v-if="open">· {{harmony?.symbol??'No chord'}}</span></summary>
  <form v-if="open" class="smart-play-controls" @submit.prevent aria-label="Smart Play controls">
   <div class="smart-play-settings">
    <template v-if="context==='record'">
     <label>Mode <select aria-label="Smart Play mode" :value="settings.mode" :disabled="running" @change="e=>set('mode',(e.target as HTMLSelectElement).value as SmartPlayConfig['mode'])">
      <option value="manual">Manual</option><option value="pattern">Pattern</option>
     </select></label>
     <label>Destination <select aria-label="Smart Play destination" :value="settings.intent" :disabled="running" @change="e=>set('intent',(e.target as HTMLSelectElement).value as SmartPlayConfig['intent'])">
      <option value="play">Play</option><option value="record">Record to take</option>
     </select></label>
    </template>
    <label>Guide <select aria-label="Smart Play guide" :value="settings.highlight" @change="e=>set('highlight',(e.target as HTMLSelectElement).value as SmartPlayConfig['highlight'])">
     <option value="chromatic">Free chromatic</option><option value="chord">Chord tones</option><option value="scale">Scale</option>
     <option v-if="context==='record'" value="restrict-chord">Restrict to chord</option><option v-if="context==='record'" value="restrict-scale">Restrict to scale</option>
    </select></label>
    <label v-if="bellows">Bellows <select aria-label="Smart Play bellows" v-model="direction" :disabled="running&&activePattern"><option value="pull">Pull</option><option value="push">Push</option></select></label>
    <label v-if="context!=='learn'">Touch level <input type="range" min="36" max="118" :value="settings.expression" aria-label="Smart Play level" :disabled="running&&activePattern" @input="e=>set('expression',Number((e.target as HTMLInputElement).value))"/></label>
    <label v-if="activePattern&&options.length">Pattern <select aria-label="Smart Play pattern" :value="settings.pattern" :disabled="running" @change="e=>set('pattern',(e.target as HTMLSelectElement).value as SmartPlayConfig['pattern'])">
     <option v-for="option in options" :key="option.value" :value="option.value">{{option.label}}</option>
    </select></label>
   </div>
   <p v-if="settings.highlight.endsWith('scale')&&scale" class="hint">{{scale}} scale</p>
   <p v-if="alteredGuitar&&guitar" class="hint">Use the fretboard’s chord suggestions with alternate tuning or capo. Smart Play uses standard tuning.</p>
   <template v-else-if="activePattern">
    <p v-if="!options.some(o=>o.value===settings.pattern)" class="hint">This pattern is not available in {{project.beats}}/4. Choose another pattern or play manually.</p>
    <template v-else>
     <button class="secondary" type="button" :disabled="disabled&&!running" @click="emit('transport')">{{running?'Stop pattern':settings.intent==='record'?'Record pattern':'Play pattern'}}</button>
     <p class="hint">Starts with the selected range after count-in (if recording). Stop cancels pending attacks. You can still play the instrument over the pattern.</p>
    </template>
   </template>
   <template v-else>
    <div v-if="pads.length" class="smart-play-pads" role="group" aria-label="Smart Play pads">
     <button v-for="pad in pads" :key="padLabel(pad)" :class="{'is-chord':pad.kind==='chord'||pad.kind==='double'}" :aria-label="padLabel(pad)" type="button"
      :disabled="disabled" @click="emit('play',pad,settings.expression)">{{padLabel(pad)}}</button>
    </div>
    <p v-else class="hint">{{harmony?'No playable target in this register or bellows direction.':'No chord here. Use Free chromatic or Scale for pitches.'}}</p>
   </template>
  </form>
 </details>
</template>
<style scoped>
.smart-play{padding:.24rem 0}
.smart-play summary{font-weight:650;cursor:pointer}
.smart-play-controls{display:grid;gap:.35rem;margin-top:.38rem}
.smart-play-settings,.smart-play-pads{display:flex;gap:.35rem;flex-wrap:wrap;align-items:end}
.smart-play-settings label{display:grid;gap:.12rem;font-size:.78rem}
.smart-play-settings select{max-width:13rem}
.smart-play-pads button{min-height:40px;padding:.28rem .55rem}
.smart-play-pads .is-chord{border-color:var(--accent,#925233);font-weight:650}
.hint{margin:0}
</style>
