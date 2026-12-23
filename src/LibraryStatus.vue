<script setup lang="ts">
import {computed} from 'vue';
import AppIcon from './AppIcon.vue';
type State='cloud'|'local'|'offline'|'different'|'unknown'|'draft'|'pending'|'missing'|'reference'|'break'|'announcement';
const props=defineProps<{state:State;label:string}>();
const icons={cloud:'cloud-check',local:'device',offline:'archive',different:'alert-circle',unknown:'cloud-off',draft:'pencil',pending:'clock',missing:'alert-circle',reference:'link',break:'pause',announcement:'info'} as const;
const icon=computed(()=>icons[props.state]);
</script>
<template><span class="library-status" :data-state="state"><AppIcon :name="icon"/><span>{{label}}</span></span></template>
<style scoped>
.library-status{display:inline-flex!important;align-items:center;gap:.32rem;vertical-align:middle;line-height:1.35;min-width:0;max-width:100%;font-size:.77rem}
.library-status :deep(svg){flex:none;width:15px;height:15px}
.library-status>span{min-width:0;overflow-wrap:anywhere}
.library-status :deep(svg){color:var(--ta-status-neutral,#aab4bd)}
.library-status[data-state=offline] :deep(svg),.library-status[data-state=cloud] :deep(svg){color:var(--ta-status-confirmed,#8fd7b9)}
.library-status[data-state=different] :deep(svg),.library-status[data-state=pending] :deep(svg),.library-status[data-state=draft] :deep(svg){color:var(--ta-status-attention,#f1cf95)}
.library-status[data-state=missing] :deep(svg){color:var(--ta-status-error,#ff9aa4)}
.library-status[data-state=reference] :deep(svg),.library-status[data-state=announcement] :deep(svg){color:var(--ta-status-info,#a0cfec)}
</style>
