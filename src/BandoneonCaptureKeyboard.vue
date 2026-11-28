<script setup lang="ts">
import {computed} from 'vue';
import {midiName} from './music';
import type {BandoneonButton,BellowsDirection,PhysicalBandoneonLayout} from './bandoneonLayout';

const props=defineProps<{layout:PhysicalBandoneonLayout;direction:BellowsDirection;held:readonly string[];transpose:number;disabled?:boolean}>();
const emit=defineEmits<{
 (event:'direction',direction:BellowsDirection):void;
 (event:'down',pointer:PointerEvent,button:BandoneonButton):void;
 (event:'up',pointer:PointerEvent):void;
 (event:'tap',pointer:MouseEvent,button:BandoneonButton):void;
}>();
const banks=computed(()=>(['left','right'] as const).map(hand=>{
 const buttons=props.layout.buttons.filter(b=>b.hand===hand);
 if(!buttons.length)return {hand,buttons:[],cols:1,rows:1};
 const xs=buttons.map(b=>b.x),ys=buttons.map(b=>b.y),minX=Math.min(...xs),minY=Math.min(...ys);
 const cols=Math.max(...xs)-minX+1,rows=Math.max(...ys)-minY+1;
 return {hand,cols,rows,buttons:buttons.map(button=>({
  button,x:(button.x-minX+.5)/cols,y:(button.y-minY+.5)/rows
 }))};
}));
const directions=['pull','push'] as const;
const label=(button:BandoneonButton)=>midiName(button[props.direction]);
const valid=(button:BandoneonButton)=>Number.isInteger(button[props.direction]-props.transpose)&&button[props.direction]-props.transpose>=0&&button[props.direction]-props.transpose<=127;
const idLabel=(button:BandoneonButton)=>button.id.replace(/^(left|right):/,'');
</script>

<template>
 <div class="capture-bandoneon" role="group" aria-label="Playable bandoneon keyboard">
  <div class="capture-bandoneon-bellows" role="group" aria-label="Bellows direction">
   <button v-for="dir in directions" :key="dir" type="button" class="secondary"
    :disabled="disabled||held.length>0" :aria-pressed="direction===dir"
    @click="emit('direction',dir)">{{dir==='pull'?'← Pull · Open →':'→ Push · Close ←'}}</button>
  </div>
  <div class="capture-bandoneon-banks">
   <section v-for="bank in banks" :key="bank.hand" class="capture-bandoneon-bank" :aria-label="bank.hand+' hand'">
    <strong>{{bank.hand==='left'?'Left hand':'Right hand'}}</strong>
    <div v-if="bank.buttons.length" class="capture-bandoneon-scroll">
     <div class="capture-bandoneon-board" :style="{'--board-cols':bank.cols,'--board-rows':bank.rows}">
      <button v-for="entry in bank.buttons" :key="entry.button.id" type="button" class="capture-bandoneon-key"
       :class="{'is-held':held.includes(entry.button.id)}" :disabled="disabled||!valid(entry.button)"
       :style="{left:entry.x*100+'%',top:entry.y*100+'%'}"
       :aria-label="(bank.hand==='left'?'Left':'Right')+' button '+idLabel(entry.button)+' · '+label(entry.button)"
       :title="idLabel(entry.button)+' · pull '+midiName(entry.button.pull)+' / push '+midiName(entry.button.push)"
       @pointerdown.prevent.stop="emit('down',$event,entry.button)" @pointerup="emit('up',$event)"
       @pointercancel="emit('up',$event)" @lostpointercapture="emit('up',$event)"
       @click="emit('tap',$event,entry.button)">{{label(entry.button)}}</button>
     </div>
    </div>
    <small v-else>No buttons in this hand</small>
   </section>
  </div>
 </div>
</template>

<style scoped>
.capture-bandoneon{display:grid;gap:7px;min-width:0;max-width:1020px;width:100%;margin-inline:auto}
.capture-bandoneon-bellows{display:flex;justify-content:center;gap:5px}
.capture-bandoneon-bellows button{font-size:.86rem;min-height:38px;padding:4px 8px}
.capture-bandoneon-bellows button[aria-pressed=true]{background:#eed49e;color:#17272d;border-color:#ffebb9;opacity:1}
.capture-bandoneon-banks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.capture-bandoneon-bank{min-width:0;text-align:center;background:#203744;border:1px solid #536d7d;border-radius:9px;padding:4px}
.capture-bandoneon-bank>strong{font-size:.77rem;color:#e3ecf2}
.capture-bandoneon-scroll{overflow:auto;overscroll-behavior:contain}
.capture-bandoneon-board{--button-pitch:clamp(30px,4vw,48px);position:relative;min-width:calc(var(--board-cols)*var(--button-pitch));height:calc(var(--board-rows)*var(--button-pitch))}
.capture-bandoneon-key{position:absolute;transform:translate(-50%,-50%);display:grid;place-items:center;width:calc(var(--button-pitch) - 2px);height:calc(var(--button-pitch) - 2px);min-width:0;padding:0;touch-action:none;user-select:none;border-radius:50%;color:#e8f2f6;background:#294a60;border:1px solid #718896;font-size:clamp(.62rem,1.35vw,.9rem);font-weight:800}
.capture-bandoneon-key.is-held{background:#eec784;color:#192934;border-color:#fff0c5}
@media(max-width:640px) and (orientation:portrait){.capture-bandoneon-banks{grid-template-columns:1fr}.capture-bandoneon-board{--button-pitch:clamp(29px,8vw,39px)}}
</style>
