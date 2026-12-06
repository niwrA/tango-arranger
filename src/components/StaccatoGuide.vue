<script setup lang="ts">
import type {StaccatoProposal} from '../articulationCapability';
defineProps<{part:string;selectionCount:number;canPrepare:boolean;proposal?:StaccatoProposal}>();
defineEmits<{prepare:[];apply:[];cancel:[]}>();
</script>

<template>
 <section class="staccato-guide" aria-label="Guided staccato">
  <p v-if="!proposal"><strong>{{part}}</strong> · {{selectionCount}} selected.
   Select notes in the grid or score, then preview how the short articulation will sound.
   You can deliberately edit protected notes without turning off their protection.</p>
  <div v-else class="staccato-review" role="status">
   <strong>{{proposal.changeCount}} of {{proposal.selectedCount}} selected {{proposal.partId}} {{proposal.selectedCount===1?'note':'notes'}}</strong>
   <span>Measures: {{proposal.affectedMeasures.join(', ')}}. Pitch and written length stay the same.</span>
   <span v-if="proposal.protectedMeasures.length">Protected: {{proposal.protectedMeasures.join(', ')}}. Applying keeps protection on.</span>
  </div>
  <div class="staccato-guide-actions">
   <button v-if="!proposal" type="button" class="secondary" :disabled="!canPrepare" @click="$emit('prepare')">Preview staccato</button>
   <template v-else>
    <button type="button" class="primary" @click="$emit('apply')">{{proposal.protectedMeasures.length?'Apply to protected notes':'Apply staccato'}}</button>
    <button type="button" class="secondary" @click="$emit('cancel')">Cancel staccato</button>
   </template>
  </div>
 </section>
</template>

<style scoped>
.staccato-guide{display:grid;gap:.45rem;min-width:0;padding:.6rem;border:1px solid currentColor;border-radius:.5rem;}
.staccato-guide p{margin:0;}
.staccato-review{display:grid;gap:.2rem;overflow-wrap:anywhere;}
.staccato-guide-actions{display:flex;flex-wrap:wrap;gap:.45rem;}
</style>
