<script setup lang="ts">
import {computed} from 'vue';
import BellowsOpeningMeter from './BellowsOpeningMeter.vue';
import type {BandoneonButton,CapacityFrame,PhysicalBandoneonLayout} from './bandoneonLayout';
import {midiName} from './music';
import {bandoneonKeyboardBanks} from './bandoneonKeyboardGeometry';
import {useBandoneonKeyboardView} from './bandoneonKeyboardView';

const props=defineProps<{layout:PhysicalBandoneonLayout;frame?:CapacityFrame;opening?:number;active:readonly BandoneonButton[];focus:readonly BandoneonButton[];provisional?:boolean}>();
const direction=computed(()=>props.frame?.direction);
const reattacks=computed(()=>{
 const frame=props.frame;if(!frame?.rearticulated?.length)return [];
 const ids=new Set(frame.rearticulated);
 return frame.buttons.filter((button,index)=>ids.has(frame.targetIds[index])&&activeIds.value.has(button.id));
});
const activeIds=computed(()=>new Set(props.active.map(button=>button.id)));
const focusIds=computed(()=>new Set(props.focus.map(button=>button.id)));
const bandoneonView=useBandoneonKeyboardView();
const banks=computed(()=>bandoneonKeyboardBanks(props.layout,bandoneonView.value));
const buttonNumber=(button:BandoneonButton)=>button.id.startsWith(button.hand+':')?button.id.slice(button.hand.length+1):button.id;
const directionLabel=computed(()=>direction.value==='pull'?'Pull · open':direction.value==='push'?'Push · close':
 props.frame?'No shared assignment':props.provisional?'Provisional chart':'No note at cursor');
function description(button:BandoneonButton){
 return `${button.hand==='left'?'Left':'Right'} ${buttonNumber(button)}: ${direction.value?midiName(button[direction.value]):'pull '+midiName(button.pull)+' / push '+midiName(button.push)}`;
}
const assignedSummary=computed(()=>{
 const selected=props.focus.find(button=>activeIds.value.has(button.id))??props.active[0];
 if(!selected)return '';
 return description(selected)+(props.active.length>1?' +'+(props.active.length-1):'');
});
const assignedDescription=computed(()=>props.active.map(description).join(' · '));
</script>

<template>
 <section class="learn-physical-bandoneon" :style="{'--bellows-bank-aspect':banks[0].aspectRatio}" role="group" aria-label="Physical bandoneon keyboard">
  <header class="learn-bellows-corners">
   <strong class="learn-bellows-direction" :data-direction="direction??'none'">{{directionLabel}}</strong>
   <span v-if="assignedSummary" class="learn-bellows-assignment" :title="assignedDescription" :aria-label="'Assigned buttons: '+assignedDescription">
    <span class="learn-bellows-compact-assignment">{{assignedSummary}}</span>
    <span class="learn-bellows-wide-assignment">{{assignedDescription}}</span>
   </span>
   <small v-if="reattacks.length" class="learn-bellows-warning" :title="'Release, reverse and re-attack '+reattacks.map(description).join(' · ')">Reattack</small>
   <small v-if="frame?.capacityExceeded" class="learn-bellows-warning" title="Estimated bellows travel limit exceeded">Travel limit</small>
   <BellowsOpeningMeter :opening="opening"/>
  </header>
  <div class="learn-bellows-hands">
   <div v-for="bank in banks" :key="bank.hand" class="learn-bellows-bank">
    <svg v-if="bank.buttons.length" :viewBox="bank.viewBox" preserveAspectRatio="xMidYMin meet" role="img" :aria-label="bank.hand+' keyboard'">
     <text class="learn-bellows-hand-label" :x="bank.labelX" :y="bank.labelY" :text-anchor="bank.hand==='left'?'start':'end'" dominant-baseline="central" aria-hidden="true">{{bank.hand==='left'?'LH':'RH'}}</text>
     <g v-for="button in bank.buttons" :key="button.id" :data-button="button.id"
       :class="{'is-assigned':activeIds.has(button.id),'is-practice-target':focusIds.has(button.id)}">
      <title>{{buttonNumber(button)}} · pull {{midiName(button.pull)}} / push {{midiName(button.push)}}</title>
      <circle :cx="button.x" :cy="button.y" r=".44"/>
      <text :x="button.x" :y="button.y" dominant-baseline="central" text-anchor="middle">{{direction?midiName(button[direction]):'·'}}</text>
     </g>
    </svg>
    <small v-else>{{bank.hand==='left'?'Left':'Right'}} · no buttons</small>
   </div>
  </div>
 </section>
</template>

<style scoped>
.learn-physical-bandoneon{display:flex;flex-direction:column;width:100%;max-width:none;min-width:0;min-height:0;container-type:inline-size;padding:3px;border:1px solid #526f81;border-radius:9px;background:#1b303e;color:#e5eff5}
.learn-bellows-corners{display:flex;gap:clamp(3px,1vw,9px);align-items:center;min-width:0;height:25px;flex:0 0 25px;padding:0 4px}
.learn-bellows-direction,.learn-bellows-assignment{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.learn-bellows-direction{margin-right:auto;font-size:clamp(12px,2vw,16px);color:#e8f0f4}
.learn-bellows-direction[data-direction="pull"],.learn-bellows-direction[data-direction="push"]{color:#ffdfa9}
.learn-bellows-assignment{font-size:clamp(10px,1.4vw,13px);font-weight:750;color:#ffe0a9;text-align:right}
.learn-bellows-wide-assignment{display:none}
@container (min-width:480px){
 .learn-bellows-wide-assignment{display:inline}
 .learn-bellows-compact-assignment{display:none}
}
.learn-bellows-warning{font-size:clamp(9px,1.3vw,11px);color:#ffd0b2;white-space:nowrap}
.learn-bellows-hands{
 --bellows-size-limit:clamp(112px,42dvh,450px);
 display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:4px;min-height:0;
 height:var(--bellows-size-limit);
 height:min(calc((100cqw - 4px) / 2 / var(--bellows-bank-aspect) + 4px),var(--bellows-size-limit));
}
.learn-bellows-bank{min-width:0;text-align:center;background:#223744;border:1px solid #587283;border-radius:6px;padding:2px}
.learn-bellows-bank small{font-size:11px}
.learn-bellows-bank svg{width:100%;height:100%;display:block}
/* Give the grid row an intrinsic height. A score render must not squeeze
 * an auto-sized SVG into a zero-height row on a short tablet screen. */
:global(.learn-display .learn-diagram.learn-physical-diagram:has(>.learn-physical-bandoneon)){height:max-content;min-height:max-content;max-height:none;align-items:flex-start;overflow:visible}
:global(.learn-display-combined .learn-physical-bandoneon .learn-bellows-hands){--bellows-size-limit:clamp(96px,27dvh,270px)}
.learn-bellows-bank circle{fill:#3b5668;stroke:#8fa9b9;stroke-width:.035}
.learn-bellows-bank text{fill:#ecf3f7;font-size:.30px;font-weight:700;pointer-events:none}
.learn-bellows-bank .learn-bellows-hand-label{fill:#acc4d2;font-size:.27px;letter-spacing:.02px}
.learn-bellows-bank .is-assigned circle{fill:#36766c;stroke:#a6e4c9;stroke-width:.075}
.learn-bellows-bank .is-practice-target circle{fill:#ffd189;stroke:#fff3cb;stroke-width:.1}
.learn-bellows-bank .is-practice-target text{fill:#332403}
@media(max-width:899px), (orientation:portrait){
 :global(.learn-display.learn-display-combined:has(>.learn-diagram>.learn-physical-bandoneon)){grid-template-rows:minmax(150px,1fr) auto}
}
@media(min-width:900px) and (orientation:landscape){
 :global(.learn-display-combined .learn-physical-bandoneon .learn-bellows-hands){--bellows-size-limit:clamp(140px,55dvh,440px)}
}
@media(max-width:500px) and (min-height:740px) and (orientation:portrait){
 :global(.learn-display:not(:has(>.learn-guide)) .learn-physical-bandoneon .learn-bellows-hands){
  grid-template-columns:minmax(0,1fr);height:min(calc(200cqw / var(--bellows-bank-aspect)),64dvh)
 }
}
</style>
