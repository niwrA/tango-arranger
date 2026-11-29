<script setup lang="ts">
import {computed} from 'vue';
import type {Note} from './music';
import {validBellowsPressureCurve} from './bellowsPressureCurve';
const props=defineProps<{pressure?:number;curve?:Note['bellowsPressureCurve'];shake?:number;attack?:Note['bellowsAttack']}>();
const emit=defineEmits<{pressure:[value:string];shake:[value:string];attack:[value:string];flatten:[]}>();
const curvePoints=computed(()=>validBellowsPressureCurve(props.curve)?props.curve.map(({at,pressure})=>
 `${2+at*116},${2+(1.5-pressure)*16}`).join(' '):'');

function change(field:'pressure'|'shake',event:Event){
 const el=event.target as HTMLInputElement;
 if(el.validity.badInput||!el.checkValidity()){el.reportValidity();return;}
 if(field==='pressure')emit('pressure',el.value);else emit('shake',el.value);
}
</script>

<template>
 <div class="bandoneon-expression">
  <label>Bellows pressure <small>(×)</small>
   <input type="number" min="0.25" max="1.5" step="0.05" placeholder="Auto" :value="pressure??''" :disabled="!!curvePoints" @change="change('pressure',$event)">
  </label>
  <label>Bellows shake <small>(Hz)</small>
   <input type="number" min="3" max="12" step="1" placeholder="Off" :value="shake??''" @change="change('shake',$event)">
  </label>
  <label>Bellows attack
   <select :value="attack??''" @change="emit('attack',($event.target as HTMLSelectElement).value)">
    <option value="">Natural</option><option value="short">Short tap</option><option value="knee">Knee bounce</option><option value="arrastre">Arrastre</option>
   </select>
  </label>
  <div v-if="curvePoints" class="bellows-curve-preview">
   <svg viewBox="0 0 120 24" aria-hidden="true"><polyline :points="curvePoints" fill="none" stroke="currentColor" stroke-width="2"/></svg>
   <span>Recorded pressure curve</span>
   <button type="button" class="secondary" @click="emit('flatten')">Use constant pressure</button>
  </div>
  <small class="hint">Pressure overrides the velocity-based estimate. Shake pulses the airflow without changing pitch. Clear a field to restore automatic playback.</small>
 </div>
</template>

<style scoped>
.bandoneon-expression{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem;width:100%}
.bandoneon-expression label{min-width:0}
.bandoneon-expression input{width:100%;min-width:0;box-sizing:border-box}
.bandoneon-expression>.hint,.bellows-curve-preview{grid-column:1/-1}
.bellows-curve-preview{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;font-size:.82rem}
.bellows-curve-preview svg{width:120px;height:24px;color:var(--accent,#b96931)}
</style>
