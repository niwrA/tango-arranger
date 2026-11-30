<script setup lang="ts">
import {ref,watch,nextTick,onMounted,onBeforeUnmount} from 'vue';
import {midiName} from '../../music';
import type {PianoChordStrip,PianoChordZone} from '../../pianoChordStrips';
const props=defineProps<{strips:readonly PianoChordStrip[];current?:string;held:ReadonlySet<string>;transpose:number}>();
const emit=defineEmits<{down:[event:PointerEvent,zone:PianoChordZone,zoneKey:string];up:[event:PointerEvent];tap:[event:MouseEvent,zone:PianoChordZone]}>();
const voicings=defineModel<'auto'|'simple'|'more'>('voicings',{required:true});
const rail=ref<HTMLElement|null>(null),earlier=ref(false),later=ref(false),wide=ref(false);
function zonesFor(strip:PianoChordStrip){
 const all=voicings.value==='more'||voicings.value==='auto'&&wide.value;
 return [...(all?strip.upper:strip.upper.filter(z=>z.id==='upper-0'||z.id==='upper-1')),...strip.lower];
}
function update(){const el=rail.value;if(!el)return;wide.value=el.clientWidth>=740;earlier.value=el.scrollLeft>2;later.value=el.scrollLeft+el.clientWidth<el.scrollWidth-2;}
function page(dir:number){if(rail.value)rail.value.scrollBy({left:dir*rail.value.clientWidth*.8,behavior:'smooth'});}
watch(()=>props.strips,()=>void nextTick(update),{immediate:true});
let observer:ResizeObserver|undefined;
onMounted(()=>{if(rail.value&&typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(update);observer.observe(rail.value);}});
onBeforeUnmount(()=>observer?.disconnect());
const zoneKey=(strip:PianoChordStrip,zone:PianoChordZone)=>strip.id+'|'+zone.id;
const pitches=(zone:PianoChordZone)=>zone.pitches.map(n=>midiName(n+props.transpose)).join(' ');
</script>
<template>
 <section class="piano-deck" aria-label="Playable piano chord strips">
  <div class="piano-deck-rail">
   <label>Inversions <select v-model="voicings">
    <option value="auto">Auto</option><option value="simple">Basic</option><option value="more">All</option>
   </select></label>
   <div><button class="secondary" type="button" aria-label="Earlier piano chords" :disabled="!earlier" @click="page(-1)">‹</button>
    <button class="secondary" type="button" aria-label="Later piano chords" :disabled="!later" @click="page(1)">›</button></div>
  </div>
  <div ref="rail" class="piano-strip-scroll" @scroll.passive="update">
   <div v-for="strip in strips" :key="strip.id" class="piano-strip" :class="{'is-current':strip.symbol===current}" role="group" :aria-label="strip.symbol+' piano strip'">
    <strong>{{strip.symbol}} <span v-if="strip.symbol===current" title="Current lead-sheet chord" aria-label="Current lead-sheet chord">●</span></strong>
    <div class="piano-voicings">
     <button v-for="zone in zonesFor(strip)" :key="zone.id" type="button" class="piano-zone" :class="{'is-bass':zone.hand===2}"
      :aria-label="strip.symbol+' '+zone.label+', '+pitches(zone)" :aria-pressed="held.has(zoneKey(strip,zone))"
      @pointerdown.prevent="emit('down',$event,zone,zoneKey(strip,zone))" @pointerup="emit('up',$event)" @pointercancel="emit('up',$event)"
      @lostpointercapture="emit('up',$event)" @contextmenu.prevent @click="emit('tap',$event,zone)">
      <span>{{zone.label}}</span>
     </button>
    </div>
   </div>
  </div>
 </section>
</template>
<style scoped>
.piano-deck{display:grid;gap:.4rem;min-width:0}
.piano-deck-rail{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:.3rem;font-size:.8rem}
.piano-deck-rail button{min-width:2rem}
.piano-deck-rail label{display:inline-flex;align-items:center;gap:.4rem}
.piano-deck-rail select{width:auto;margin:0}
.piano-strip-scroll{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(105px,1fr);gap:.35rem;overflow-x:auto;padding:.1rem 0 .35rem;scroll-snap-type:x proximity}
.piano-strip{padding:.25rem;background:#28343a;color:#fff5e9;border:1px solid #61716e;border-radius:.45rem;display:grid;gap:.25rem;align-content:start;scroll-snap-align:start}
.piano-strip.is-current{border-color:#ad6b2e;box-shadow:inset 0 2px #efb471}
.piano-strip strong{text-align:center;padding:.15rem;font-size:.86rem}
.piano-strip strong span{font-size:.55rem;color:#ffc57c}
.piano-voicings{display:grid;gap:.18rem}
.piano-zone{display:grid;gap:.07rem;min-height:41px;border:1px solid #abb7b1;border-radius:.30rem;background:#f6eee1;color:#252d32;padding:.12rem;font:inherit;font-size:.86rem;touch-action:none}
.piano-zone.is-bass{background:#d0dfda;border-color:#98ada7}
.piano-zone[aria-pressed=true]{color:#2f2115;background:#efb477;border-color:#a4571a}
.piano-zone:focus-visible{outline:2px solid #9a4c20;outline-offset:-2px}
</style>
