<script setup lang="ts">
import AppIcon from './AppIcon.vue';

defineProps<{prompt:string;feedback:string;correct:boolean;disabled?:boolean;canSkip:boolean}>();
const emit=defineEmits<{restart:[];skip:[]}>();
</script>

<template>
 <div class="tutor-cue" role="status" aria-atomic="true">
  <strong :title="prompt">{{prompt}}</strong>
  <span class="tutor-cue-result" :class="{'is-correct':correct}" :title="feedback">{{feedback}}</span>
 </div>
 <div class="tutor-cue-actions" role="group" aria-label="On-screen practice controls">
  <button type="button" class="secondary" aria-label="Restart on-screen practice" title="Restart practice" :disabled="disabled" @click="emit('restart')"><AppIcon name="refresh-cw"/></button>
  <button type="button" class="secondary" aria-label="Skip note in on-screen practice" title="Skip note" :disabled="disabled||!canSkip" @click="emit('skip')"><AppIcon name="arrow-left"/></button>
 </div>
</template>

<style scoped>
.tutor-cue{order:0;flex:1 1 130px;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:1px;height:40px}
.tutor-cue strong,.tutor-cue-result{display:block;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tutor-cue strong{font-size:clamp(.76rem,1.4vw,.95rem);color:#eaf4f8}
.tutor-cue-result{font-size:clamp(.63rem,1.3vw,.82rem);min-height:1.15em;color:#ffcfab}
.tutor-cue-result.is-correct{color:#88e6b7}
.tutor-cue-actions{display:flex;flex:none;gap:3px}
.tutor-cue-actions button{display:grid;place-items:center;width:36px;min-width:36px;height:40px;min-height:40px;padding:4px}
.tutor-cue-actions button:last-child svg{rotate:180deg}
</style>
