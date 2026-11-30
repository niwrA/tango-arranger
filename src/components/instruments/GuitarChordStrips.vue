<script setup lang="ts">
import {ref,watch} from 'vue';
import {GUITAR_STANDARD_TUNING,guitarPitchAtFret,type GuitarSetup} from '../../guitarFretboard';
import {midiName} from '../../music';
import type {GuitarInputAttack,GuitarInputGrip} from '../../guitarInputGesture';
import type {GuitarChordStrip} from '../../guitarChordStrip';
const props=defineProps<{strips:readonly GuitarChordStrip[];setup?:GuitarSetup;disabled?:boolean;active:readonly GuitarInputAttack[];current?:string}>();
const emit=defineEmits<{
 down:[event:PointerEvent,strip:GuitarChordStrip];move:[event:PointerEvent];up:[event:PointerEvent,cancelled:boolean];
 pluck:[event:MouseEvent,row:number,grip:GuitarInputGrip];chord:[grip:GuitarInputGrip];damp:[];
}>();
const rail=ref<HTMLElement|null>(null);
const pitch=(row:number,fret:number|null)=>fret===null?undefined:guitarPitchAtFret(GUITAR_STANDARD_TUNING[row],fret,props.setup);
const pitchLabel=(row:number,fret:number|null)=>{const n=pitch(row,fret);return n===undefined?'Muted':midiName(n).replace('#','♯');};
function page(direction:number){rail.value?.scrollBy({left:direction*Math.max(180,(rail.value?.clientWidth??0)*.8),behavior:'smooth'});}
const before=ref(false),after=ref(false);
function updateScroll(){const el=rail.value;if(!el)return;before.value=el.scrollLeft>3;after.value=el.scrollLeft+el.clientWidth<el.scrollWidth-3;}
watch(()=>props.strips,()=>requestAnimationFrame(updateScroll),{immediate:true,flush:'post'});
</script>

<template>
 <div class="chord-deck" role="region" aria-label="Playable guitar chord strips">
  <div class="deck-rail">
   <span>Pluck a string or swipe down or up a strip.</span>
   <div class="deck-actions">
    <button type="button" aria-label="Earlier guitar chords" :disabled="!before" @click="page(-1)">‹</button>
    <button type="button" aria-label="Later guitar chords" :disabled="!after" @click="page(1)">›</button>
    <button type="button" :disabled="disabled" @click="emit('damp')">Mute strings</button>
   </div>
  </div>
  <div v-if="strips.length" ref="rail" class="strip-scroll" @scroll.passive="updateScroll" @focusin="updateScroll">
   <div v-for="strip in strips" :key="strip.harmony.symbol" class="chord-strip" :class="{'is-current':strip.harmony.symbol===current}" role="group" :aria-label="strip.harmony.symbol+' chord strip'">
    <button type="button" class="strip-title" :disabled="disabled" :aria-label="'Strum full '+strip.harmony.symbol+' chord'" @click="emit('chord',strip.grip)">
     {{strip.harmony.symbol}}<span v-if="strip.harmony.symbol===current" class="current-dot" title="Current lead-sheet chord" aria-label="Current lead-sheet chord">●</span>
    </button>
    <div class="strip-strings"
     @pointerdown.prevent="emit('down',$event,strip)" @pointermove.prevent="emit('move',$event)" @pointerup="emit('up',$event,false)"
     @pointercancel="emit('up',$event,true)" @lostpointercapture="emit('up',$event,true)" @contextmenu.prevent>
     <button v-for="(fret,row) in strip.grip" :key="row" type="button" class="strip-string" :class="{
      'is-muted':fret===null,'is-sounding':active.some(a=>a.stringMidi===GUITAR_STANDARD_TUNING[row]&&a.fret===fret)}"
      :style="{'--gauge':(3.6-row*.42)+'px'}" :disabled="disabled" :tabindex="fret===null?-1:0" :aria-disabled="fret===null||undefined"
      :data-string-number="6-row" :aria-label="strip.harmony.symbol+' string '+(6-row)+', '+pitchLabel(row,fret)"
      @click="emit('pluck',$event,row,strip.grip)">
      <small>{{6-row}}</small><i aria-hidden="true"/><span>{{fret===null?'×':pitchLabel(row,fret)}}</span>
     </button>
    </div>
   </div>
  </div>
  <p v-else class="deck-empty">No playable shapes in this tuning. Try Notes or another setup.</p>
 </div>
</template>

<style scoped>
.chord-deck{display:grid;gap:7px;min-width:0;color:#f5ede0;padding:2px 0 6px}
.deck-rail,.deck-actions{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.deck-rail{justify-content:space-between;font-size:.82rem;color:#e3d5c4}
.deck-actions button,.strip-title{border:1px solid #776650;border-radius:7px;background:#2b3235;color:inherit;font:inherit;min-height:34px;padding:3px 9px}
.deck-actions button:disabled{opacity:.36}
.strip-scroll{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(102px,1fr);overflow-x:auto;gap:6px;padding-bottom:5px;scroll-snap-type:x proximity}
.chord-strip{display:grid;grid-template-rows:40px auto;gap:3px;min-width:0;background:#2a2623;border:1px solid #6d5a46;border-radius:9px;padding:3px;scroll-snap-align:start}
.chord-strip.is-current{border-color:#e9ba70;background:#3c3027}
.strip-title{position:relative;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:2px 12px;background:#38352e}
.current-dot{position:absolute;right:4px;top:4px;color:#f1bc71;font-size:.55rem}
.strip-strings{touch-action:none;user-select:none;-webkit-user-select:none;display:grid;grid-template-rows:repeat(6, minmax(42px,1fr));overflow:hidden;border-radius:5px;background:linear-gradient(110deg,#3a3029,#282c2c)}
.strip-string{min-width:0;display:grid;grid-template-columns:12px 1fr minmax(22px,auto);align-items:center;gap:4px;border:none;border-bottom:1px solid #50453a;padding:0 5px;background:none;color:#f2e3cb;text-align:left;font:inherit;font-size:.72rem}
.strip-string:last-child{border-bottom:0}
.strip-string i{height:var(--gauge);border-radius:4px;background:#b5a482;box-shadow:0 1px 2px #222}
.strip-string.is-muted{color:#aa9a8b}.strip-string.is-muted i{opacity:.32}
.strip-string.is-sounding{background:#795739;color:white}.strip-string.is-sounding i{background:#ffce81}
.strip-string:focus-visible,.strip-title:focus-visible,.deck-actions button:focus-visible{outline:2px solid #ffca6b;outline-offset:-2px}
.deck-empty{font-size:.82rem;margin:0}
@media (min-width:860px){.strip-scroll{grid-auto-columns:minmax(112px,1fr)}}
@media (max-width:460px){.strip-scroll{grid-auto-columns:minmax(98px,1fr)}.deck-rail{font-size:.75rem}}
@media (prefers-reduced-motion:reduce){.strip-scroll{scroll-behavior:auto}}
</style>
