<script setup lang="ts">
import {computed,ref,watch,nextTick,onMounted,onBeforeUnmount} from 'vue';
import {midiName} from '../../music';
import {pianoWindowCovering} from '../../pianoRegisters';
import type {PianoChordStrip,PianoChordZone} from '../../pianoChordStrips';
const props=defineProps<{strips:readonly PianoChordStrip[];current?:string;held:ReadonlySet<string>;transpose:number}>();
const emit=defineEmits<{down:[event:PointerEvent,zone:PianoChordZone,zoneKey:string];up:[event:PointerEvent];sweep:[pointer:number,zone:PianoChordZone,zoneKey:string,at:number,y:number,target:HTMLButtonElement,monitorDelay:number];tap:[event:MouseEvent,zone:PianoChordZone]}>();
const voicings=defineModel<'auto'|'simple'|'more'>('voicings',{required:true});
const rail=ref<HTMLElement|null>(null),earlier=ref(false),later=ref(false),wide=ref(false);
function zonesFor(strip:PianoChordStrip){
 const all=voicings.value==='more'||voicings.value==='auto'&&wide.value;
 if(all)return [...strip.upper,...strip.lower];
 const higher=strip.upper.filter(z=>z.register==='higher').at(-1);
 const central=strip.upper.find(z=>z.register==='default');
 const lower=strip.upper.find(z=>z.register==='lower');
 return [...[higher,central,lower].filter((z):z is PianoChordZone=>Boolean(z)),...strip.lower];
}
function update(){const el=rail.value;if(!el)return;wide.value=el.clientWidth>=740;earlier.value=el.scrollLeft>2;later.value=el.scrollLeft+el.clientWidth<el.scrollWidth-2;}
function page(dir:number){if(rail.value)rail.value.scrollBy({left:dir*rail.value.clientWidth*.8,behavior:'smooth'});}
watch(()=>props.strips,()=>void nextTick(update),{immediate:true});
let observer:ResizeObserver|undefined;
onMounted(()=>{
 if(rail.value&&typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(update);observer.observe(rail.value);}
 for(const type of ['pointerup','pointercancel'] as const)window.addEventListener(type,clearSweep,true);
 window.addEventListener('blur',clearSweeps);
});
onBeforeUnmount(()=>{
 observer?.disconnect();clearSweeps();
 for(const type of ['pointerup','pointercancel'] as const)window.removeEventListener(type,clearSweep,true);
 window.removeEventListener('blur',clearSweeps);
});
const zoneKey=(strip:PianoChordStrip,zone:PianoChordZone)=>strip.id+'|'+zone.id;
const visibleZones=computed(()=>new Map(props.strips.flatMap(strip=>zonesFor(strip).map(zone=>[zoneKey(strip,zone),zone] as const))));
type Sweep={x:number;y:number;at:number;last:string;hand:1|2};
const sweeps=new Map<number,Sweep>();
const time=(e:PointerEvent)=>e.timeStamp||performance.now();
function clearSweep(e:PointerEvent){sweeps.delete(e.pointerId);}
function clearSweeps(){sweeps.clear();}
defineExpose({clearSweeps});
function startSweep(e:PointerEvent,zone:PianoChordZone,key:string){
 if(e.button!==0||sweeps.has(e.pointerId))return;
 sweeps.set(e.pointerId,{x:e.clientX,y:e.clientY,at:time(e),last:key,hand:zone.hand});
 emit('down',e,zone,key);
}
// Intersect the whole path with visible buttons so rapid motion cannot skip
// a chord between pointer events. Only the pressed hand's buttons belong to
// this gesture; another finger can hold or sweep the other hand.
function entry(from:Sweep,x:number,y:number,left:number,right:number,top:number,bottom:number){
 if(left>=right||top>=bottom)return;
 let first=0,last=1;
 for(const [a,d,min,max] of [[from.x,x-from.x,left,right],[from.y,y-from.y,top,bottom]]){
  if(d===0){if(a<min||a>max)return;continue;}
  const start=(min-a)/d,end=(max-a)/d;
  first=Math.max(first,Math.min(start,end));last=Math.min(last,Math.max(start,end));
  if(first>=last)return;
 }
 return first;
}
function moveSweep(e:PointerEvent){
 const sweep=sweeps.get(e.pointerId),el=rail.value;
 if(!sweep||!el)return;
 const x=e.clientX,y=e.clientY,at=time(e);
 if(x===sweep.x&&y===sweep.y)return;
 const viewport=el.getBoundingClientRect();
 const crossed=Array.from(el.querySelectorAll<HTMLButtonElement>('button[data-zone]')).flatMap(target=>{
  const key=target.dataset.zone!,zone=visibleZones.value.get(key);
  if(!zone||zone.hand!==sweep.hand)return [];
  const r=target.getBoundingClientRect();
  const t=entry(sweep,x,y,Math.max(0,viewport.left,r.left),Math.min(window.innerWidth,viewport.right,r.right),
   Math.max(0,viewport.top,r.top),Math.min(window.innerHeight,viewport.bottom,r.bottom));
  return t===undefined?[]:[{key,zone,t,target}];
 }).sort((a,b)=>a.t-b.t);
 let index=0;
 for(const {key,zone,t,target} of crossed){
  if(key===sweep.last)continue;
  sweep.last=key;
  emit('sweep',e.pointerId,zone,key,sweep.at+Math.max(0,at-sweep.at)*t,sweep.y+(y-sweep.y)*t,target,Math.min(.1,index++*.024));
 }
 sweep.x=x;sweep.y=y;sweep.at=at;
}
function finishSweep(e:PointerEvent){clearSweep(e);emit('up',e);}

const pitches=(zone:PianoChordZone)=>zone.pitches.map(n=>midiName(n+props.transpose)).join(' ');
const diagrams=computed(()=>new Map(props.strips.map(strip=>{
 const zones=[strip.upper,strip.lower].flatMap(positions=>{
  // Use the same keyboard register for both inversion choices (or for all bass
  // choices) in this strip, so pitch movement has a consistent visual anchor.
  const concert=positions.flatMap(z=>z.pitches.map(p=>p+props.transpose));
  const window=pianoWindowCovering(concert,'all',60,positions===strip.upper?9:10);
  const width=100/window.whites.length;
  return positions.map(zone=>{
   const pressed=new Set(zone.pitches.map(p=>p+props.transpose));
   return [zone.id,{width,
    whites:window.whites.map((pitch,i)=>({pitch,x:i*width,active:pressed.has(pitch)})),
    blacks:window.blacks.map(({pitch,left})=>({pitch,x:left-width*.3,active:pressed.has(pitch)})),
   }] as const;
  });
 });
 return [strip.id,new Map(zones)] as const;
})));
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
  <div ref="rail" class="piano-strip-scroll" @scroll.passive="update" @pointermove.prevent="moveSweep" @selectstart.prevent @dragstart.prevent @contextmenu.prevent>
   <div v-for="strip in strips" :key="strip.id" class="piano-strip" :class="{'is-current':strip.symbol===current}" role="group" :aria-label="strip.symbol+' piano strip'">
    <strong>{{strip.symbol}} <span v-if="strip.symbol===current" title="Current lead-sheet chord" aria-label="Current lead-sheet chord">●</span></strong>
    <div class="piano-voicings">
     <button v-for="zone in zonesFor(strip)" :key="zone.id" type="button" class="piano-zone" :class="{'is-bass':zone.hand===2,'is-default':zone.register==='default'}" :data-register="zone.register" :data-zone="zoneKey(strip,zone)"
      :aria-label="strip.symbol+' '+zone.label+', '+pitches(zone)" :aria-pressed="held.has(zoneKey(strip,zone))"
      @pointerdown.prevent="startSweep($event,zone,zoneKey(strip,zone))" @pointerup="finishSweep" @pointercancel="finishSweep"
      @lostpointercapture="finishSweep" @contextmenu.prevent @click="emit('tap',$event,zone)">
      <svg v-for="d in [diagrams.get(strip.id)?.get(zone.id)]" :key="zone.id" viewBox="0 0 100 23" preserveAspectRatio="none" aria-hidden="true" focusable="false" class="mini-piano">
       <template v-if="d">
        <rect v-for="k in d.whites" :key="k.pitch" :x="k.x" :width="d.width" y="0" height="22" :class="{'is-key-active':k.active}"/>
        <rect v-for="k in d.blacks" :key="k.pitch" :x="k.x" :width="d.width*.6" y="0" height="13" class="mini-black" :class="{'is-key-active':k.active}"/>
       </template>
      </svg>
      <span v-if="zone.hand===2">{{zone.label}}</span>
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
.piano-strip-scroll,.piano-strip strong,.piano-zone{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.piano-strip{padding:.25rem;background:#28343a;color:#fff5e9;border:1px solid #61716e;border-radius:.45rem;display:grid;gap:.25rem;align-content:start;scroll-snap-align:start}
.piano-strip.is-current{border-color:#ad6b2e;box-shadow:inset 0 2px #efb471}
.piano-strip strong{text-align:center;padding:.15rem;font-size:.86rem}
.piano-strip strong span{font-size:.55rem;color:#ffc57c}
.piano-voicings{display:grid;gap:.18rem}
.piano-zone{display:flex;align-items:center;justify-content:center;gap:.15rem;min-height:39px;border:1px solid #abb7b1;border-radius:.30rem;background:#f6eee1;color:#252d32;padding:.19rem .32rem;font:inherit;font-size:.79rem;touch-action:none}
.piano-zone.is-default{background:#fff1d5;border-color:#9c612f;box-shadow:inset 0 0 0 1px #c58c56}
.piano-zone.is-bass{background:#d0dfda;border-color:#98ada7;flex-direction:column}
.mini-piano{display:block;width:100%;max-width:112px;height:21px;overflow:visible;pointer-events:none}
.mini-piano rect{fill:#fffcf4;stroke:#616671;stroke-width:.75}
.mini-piano .mini-black{fill:#252a34;stroke:#242831}
.mini-piano .is-key-active{fill:#bb542a;stroke:#703212}
.mini-piano .mini-black.is-key-active{fill:#f29a53;stroke:#6b3319}
.piano-zone[aria-pressed=true]{color:#2f2115;background:#efb477;border-color:#a4571a}
.piano-zone:focus-visible{outline:2px solid #9a4c20;outline-offset:-2px}
</style>
