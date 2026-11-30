<script setup lang="ts">
import {computed,shallowRef,watch} from 'vue';
import AppIcon from './AppIcon.vue';
import {isPlayableKeyActivation} from './playableKeyActivation';
import {midiName} from './music';
import {bandoneonDisplayButton,type BandoneonKeyboardView} from './bandoneonKeyboardGeometry';
import {useBandoneonKeyboardView} from './bandoneonKeyboardView';
import type {InstrumentPracticeCue} from './interactiveInstrument';
import type {BandoneonButton,BellowsDirection,PhysicalBandoneonLayout} from './bandoneonLayout';

const props=defineProps<{layout:PhysicalBandoneonLayout;direction:BellowsDirection;held:readonly string[];allowHeldDirection?:boolean;transpose:number;chordButtons?:readonly string[];disabled?:boolean;practice?:InstrumentPracticeCue}>();
const emit=defineEmits<{
 (event:'direction',direction:BellowsDirection):void;
 (event:'down',pointer:PointerEvent,button:BandoneonButton):void;
 (event:'up',pointer:PointerEvent):void;
 (event:'tap',pointer:MouseEvent,button:BandoneonButton):void;
}>();
const view=useBandoneonKeyboardView();
const heldView=shallowRef<BandoneonKeyboardView>();
watch(()=>props.held.length,count=>{
 if(!count)heldView.value=undefined;
 else heldView.value??=view.value;
},{flush:'sync',immediate:true});
const banks=computed(()=>(['left','right'] as const).map(hand=>{
 const buttons=props.layout.buttons.filter(button=>button.hand===hand).map(button=>{
  const {x,y}=bandoneonDisplayButton(button,heldView.value??view.value);
  return {button,x,y};
 });
 if(!buttons.length)return {hand,buttons:[],cols:1,rows:1};
 const xs=buttons.map(b=>b.x),ys=buttons.map(b=>b.y),minX=Math.min(...xs),minY=Math.min(...ys);
 const cols=Math.max(...xs)-minX+1,rows=Math.max(...ys)-minY+1;
 return {hand,cols,rows,buttons:buttons.map(({button,x,y})=>({
  button,x:(x-minX+.5)/cols,y:(y-minY+.5)/rows
 }))};
}));
const directions=['pull','push'] as const;
const label=(button:BandoneonButton)=>midiName(button[props.direction]);
const valid=(button:BandoneonButton)=>Number.isInteger(button[props.direction]-props.transpose)&&button[props.direction]-props.transpose>=0&&button[props.direction]-props.transpose<=127;
const idLabel=(button:BandoneonButton)=>button.id.replace(/^(left|right):/,'');
function matchesTarget(b:BandoneonButton){
 const cue=props.practice;
 return !!cue&&(!cue.direction||cue.direction===props.direction)&&(!cue.hand||cue.hand===b.hand)&&
  (!cue.buttonId||cue.buttonId===b.id)&&b[props.direction]===cue.pitch;
}
function keyClick(event:MouseEvent,button:BandoneonButton){
 if(isPlayableKeyActivation(event))emit('tap',event,button);
}
</script>

<template>
 <div class="capture-bandoneon" role="group" aria-label="Playable bandoneon keyboard">
  <div class="capture-bandoneon-toolbar" :class="{'has-practice-cue':!!$slots['practice-cue'],'has-articulation':!!$slots.articulation}">
   <div v-if="$slots.articulation" class="capture-bandoneon-extra"><slot name="practice-cue"/></div>
   <slot v-else name="practice-cue"/>
   <div class="capture-bandoneon-bellows" role="group" aria-label="Bellows direction">
    <button v-for="dir in directions" :key="dir" type="button" class="secondary"
     :disabled="disabled||held.length>0&&!allowHeldDirection" :aria-pressed="direction===dir"
     :aria-label="dir==='pull'?'← Pull · Open →':'→ Push · Close ←'" :title="dir==='pull'?'Pull · Open':'Push · Close'"
     @click="emit('direction',dir)">
     <AppIcon :name="dir==='pull'?'bellows-open':'bellows-close'"/>
     <template v-if="!$slots.articulation"><span>{{dir==='pull'?'Pull':'Push'}}</span><span class="capture-bandoneon-dir-detail">{{dir==='pull'?' · Open':' · Close'}}</span></template>
    </button>
   </div>
   <div v-if="$slots.articulation" class="capture-bandoneon-articulation"><slot name="articulation"/></div>
  </div>
  <div class="capture-bandoneon-banks">
   <section v-for="bank in banks" :key="bank.hand" class="capture-bandoneon-bank" :aria-label="bank.hand+' hand'">
    <strong>{{bank.hand==='left'?'Left hand':'Right hand'}}</strong>
    <div v-if="bank.buttons.length" class="capture-bandoneon-scroll">
     <div class="capture-bandoneon-board" :style="{'--board-cols':bank.cols,'--board-rows':bank.rows}">
      <button v-for="entry in bank.buttons" :key="entry.button.id" type="button" class="capture-bandoneon-key"
       :class="{'is-held':held.includes(entry.button.id),'is-practice-target':matchesTarget(entry.button),'is-chord-button':chordButtons?.includes(entry.button.id)}" :disabled="disabled||!valid(entry.button)"
       :style="{left:entry.x*100+'%',top:entry.y*100+'%'}"
       :aria-label="(bank.hand==='left'?'Left':'Right')+' button '+idLabel(entry.button)+' · '+label(entry.button)+(matchesTarget(entry.button)?', practice target':'')"
       :title="idLabel(entry.button)+' · pull '+midiName(entry.button.pull)+' / push '+midiName(entry.button.push)"
       @pointerdown.prevent.stop="emit('down',$event,entry.button)" @pointerup="emit('up',$event)"
       @pointercancel="emit('up',$event)" @lostpointercapture="emit('up',$event)"
       @click="keyClick($event,entry.button)"><span>{{label(entry.button)}}</span></button>
     </div>
    </div>
    <small v-else>No buttons in this hand</small>
   </section>
  </div>
 </div>
</template>

<style scoped>
.capture-bandoneon-key.is-chord-button,.is-chord-button{outline:2px solid #e49f56;outline-offset:-2px}
.capture-bandoneon{display:grid;gap:7px;min-width:0;max-width:1020px;width:100%;margin-inline:auto}
.capture-bandoneon-toolbar.has-practice-cue{display:flex;align-items:center;gap:clamp(3px,1vw,8px);min-width:0}
.capture-bandoneon-bellows{display:flex;justify-content:center;gap:5px}
.has-practice-cue .capture-bandoneon-bellows{order:1;flex:none;gap:3px}
.has-practice-cue .capture-bandoneon-bellows button{min-height:40px;white-space:nowrap}
@media(max-width:500px){
 .has-practice-cue .capture-bandoneon-dir-detail{display:none}
 .has-practice-cue .capture-bandoneon-bellows button{padding-inline:6px}
}
.capture-bandoneon-toolbar.has-articulation{display:grid;grid-template-columns:auto minmax(0,1fr);justify-content:start}
.has-articulation .capture-bandoneon-bellows{grid-column:1;grid-row:1}
.has-articulation .capture-bandoneon-bellows button{min-width:40px;padding-inline:.42rem}
.capture-bandoneon-articulation{grid-column:2;grid-row:1;min-width:0}
.capture-bandoneon-extra{grid-column:1/-1;grid-row:2;display:flex;gap:.4rem;align-items:center;min-width:0;flex-wrap:wrap}

.capture-bandoneon-bellows button svg{width:1.05rem;height:1.05rem;flex:none}
.capture-bandoneon-bellows button{display:inline-flex;align-items:center;justify-content:center;gap:.18rem;font-size:.86rem;min-height:38px;padding:4px 8px}
.capture-bandoneon-bellows button[aria-pressed=true]{background:#eed49e;color:#17272d;border-color:#ffebb9;opacity:1}
.capture-bandoneon-banks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.capture-bandoneon-bank{min-width:0;text-align:center;background:linear-gradient(155deg,#253e4c,#1a303e);border:1px solid #526b7a;border-radius:12px;padding:4px;box-shadow:inset 0 1px #ffffff13}
.capture-bandoneon-bank>strong{font-size:.77rem;color:#e3ecf2}
.capture-bandoneon-scroll{overflow:auto;overscroll-behavior:contain}
.capture-bandoneon-board{--button-pitch:clamp(30px,4vw,48px);position:relative;min-width:calc(var(--board-cols)*var(--button-pitch));height:calc(var(--board-rows)*var(--button-pitch))}
.capture-bandoneon-key{
 position:absolute;translate:-50% -50%;transform:none;display:grid;place-items:center;
 width:calc(var(--button-pitch) - 2px);height:calc(var(--button-pitch) - 2px);min-width:0;padding:0;
 touch-action:none;user-select:none;-webkit-tap-highlight-color:transparent;
 border:1px solid #7695a4;border-radius:50%;color:#f2f8fa;
 background:radial-gradient(ellipse at 34% 25%,#507586 0%,#34596c 54%,#234356 100%);
 box-shadow:inset 0 1px 1px #ffffff35,0 2px 2px #0c202bc7;
 text-shadow:0 1px #102530;font-size:clamp(.62rem,1.35vw,.9rem);font-weight:800;
 transition:background-color .09s ease,box-shadow .09s ease,border-color .09s ease;
}
/* The shared button active rule must not replace an absolute key's centering. */
.capture-bandoneon-key.is-held,.capture-bandoneon-key:not(:disabled):active{
 transform:none;border-color:#ffdf9c;color:#34271b;text-shadow:none;
 background:radial-gradient(ellipse at 35% 25%,#fff0c4,#eac389 60%,#bd8950);
 box-shadow:inset 0 1px 2px #71431858,0 1px 1px #1029388c;
}
.capture-bandoneon-key:focus-visible{outline:2px solid #ffe8a9;outline-offset:2px;z-index:1}
@media(prefers-reduced-motion:reduce){.capture-bandoneon-key{transition:none}}
@media(max-width:640px) and (orientation:portrait){.capture-bandoneon-banks{grid-template-columns:1fr}.capture-bandoneon-board{--button-pitch:clamp(29px,8vw,39px)}}
.capture-bandoneon-key.is-practice-target:not(.is-held){outline:2px solid #ffdb93;outline-offset:1px}
</style>
