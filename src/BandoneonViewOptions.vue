<script setup lang="ts">
import {computed,ref,onMounted,onBeforeUnmount} from 'vue';
import AppIcon from './AppIcon.vue';
import {CHART_KEYBOARD_VIEW, type KeyboardQuarterTurn} from './bandoneonKeyboardGeometry';
import {setBandoneonKeyboardView,useBandoneonKeyboardView} from './bandoneonKeyboardView';

const props=defineProps<{inline?:boolean;disabled?:boolean}>();
const view=useBandoneonKeyboardView();
const rotated=computed(()=>!!(view.value.left||view.value.right));
const picker=ref<HTMLElement>();
const menuLeft=ref(0);
function positionMenu(){
 if(props.inline||!picker.value?.hasAttribute('open'))return;
 const box=picker.value.getBoundingClientRect(),width=Math.min(275,window.innerWidth*.85);
 menuLeft.value=Math.max(5,Math.min(box.right-width,window.innerWidth-width-5))-box.left;
}
onMounted(()=>{if(!props.inline)window.addEventListener('resize',positionMenu);});
onBeforeUnmount(()=>window.removeEventListener('resize',positionMenu));
const turns:Array<{angle:KeyboardQuarterTurn;label:string}>=[
 {angle:0,label:'Chart (unrotated)'},
 {angle:90,label:'90° right turn'},
 {angle:180,label:'180°'},
 {angle:270,label:'90° left turn'},
];
function change(hand:'left'|'right',event:Event){
 if(props.disabled)return;
 const turn=turns.find(option=>option.angle===Number((event.target as HTMLSelectElement).value));
 if(turn)setBandoneonKeyboardView({...view.value,[hand]:turn.angle});
}
function reset(){
 if(!props.disabled)setBandoneonKeyboardView(CHART_KEYBOARD_VIEW);
}
function closeOnEscape(event:KeyboardEvent){
 const details=event.currentTarget as HTMLDetailsElement;
 if(props.inline||!details.open)return;
 event.stopPropagation();details.open=false;details.querySelector('summary')?.focus();
}
</script>

<template>
 <component ref="picker" :is="inline?'fieldset':'details'" class="bandoneon-view-options" :class="{'bandoneon-view-inline':inline}" @keydown.esc="closeOnEscape" @toggle="positionMenu">
  <legend v-if="inline">Bandoneon keyboard view</legend>
  <summary v-else class="secondary" aria-label="Bandoneon keyboard view" title="Bandoneon keyboard view"><AppIcon name="refresh-cw"/><span>{{rotated?'Rotated':'Chart'}}</span></summary>
  <div class="bandoneon-view-fields" :style="!inline?{'--bandoneon-menu-left':menuLeft+'px'}:undefined" role="group" aria-label="Keyboard orientation">
   <p>Turn each hand to match your view of the instrument. The score and keyboard layout are unchanged.</p>
   <label v-for="hand in (['left','right'] as const)" :key="hand">{{hand==='left'?'Left hand':'Right hand'}}
    <select :aria-label="(hand==='left'?'Left':'Right')+' hand view'" :value="view[hand]" :disabled="disabled" @change="change(hand,$event)">
     <option v-for="turn in turns" :key="turn.angle" :value="turn.angle">{{turn.label}}</option>
    </select>
   </label>
   <button type="button" class="secondary" :disabled="disabled||!rotated" @click="reset">Restore chart view</button>
  </div>
 </component>
</template>

<style scoped>
.bandoneon-view-options{position:relative;min-width:0;margin:0}
.bandoneon-view-options summary{
 list-style:none;display:flex;align-items:center;gap:5px;min-height:39px;cursor:pointer;padding:4px 7px;
 border:1px solid #627989;border-radius:7px;font-size:12px;font-weight:750;background:#223746;color:#e6f2f8
}
.bandoneon-view-options summary::-webkit-details-marker{display:none}
.bandoneon-view-options summary svg{width:16px;height:16px;flex:none}
.bandoneon-view-options[open]>summary{border-color:#edcb9a}
.bandoneon-view-options:not(.bandoneon-view-inline) .bandoneon-view-fields{
 position:absolute;left:var(--bandoneon-menu-left,0px);top:calc(100% + 4px);z-index:25;width:min(275px,85vw);
 padding:8px;background:#213748;border:1px solid #688495;border-radius:8px;box-shadow:0 7px 16px #0007
}
.bandoneon-view-options:not(.bandoneon-view-inline):not([open]) .bandoneon-view-fields{display:none}
.bandoneon-view-inline{padding:6px;border:1px solid #526c7d;border-radius:7px;background:#223746}
.bandoneon-view-inline legend{font-size:13px;font-weight:800;color:#c5e9fb}
.bandoneon-view-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.bandoneon-view-fields p{grid-column:1/-1;margin:0;font-size:11px;color:#c4d7e3}
.bandoneon-view-fields label{min-width:0;font-size:12px;color:#e0edf4}
.bandoneon-view-fields select{display:block;width:100%;min-height:39px;margin-top:2px;padding:4px 5px;box-sizing:border-box;font-size:12px}
.bandoneon-view-fields button{grid-column:1/-1;justify-self:start;min-height:36px;font-size:12px}
@media(max-width:440px){.bandoneon-view-options summary span{display:none}.bandoneon-view-options summary{min-width:39px;justify-content:center}}
</style>
