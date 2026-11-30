<script setup lang="ts">
import {computed,nextTick,onBeforeUnmount,onMounted,ref,shallowRef,watch} from 'vue';
import {midiName} from '../../music';
import {isPlayableKeyActivation} from '../../playableKeyActivation';
import {violinChordGesture,violinChordGrip,type ViolinChordGrip,type ViolinChordString} from '../../violinChordInput';
import type {BowedSampleRequest} from '../../localBowedSamples';
import type {RecordSurfaceAttack,RecordSurfaceRelease} from '../../recordInstrumentEvents';
import type {SmartHarmony} from '../../smartHarmony';

const props=defineProps<{chords:readonly SmartHarmony[];currentChord?:string;range:[number,number];disabled?:boolean}>();
const emit=defineEmits<{attack:[event:RecordSurfaceAttack];release:[event:RecordSurfaceRelease];'sample-hints':[value:BowedSampleRequest[]]}>();
type Technique='arco'|'pizzicato';
type Direction='up'|'down';
type Order=Parameters<typeof violinChordGesture>[1];
type Playing={id:string;note:ViolinChordString;started:number;timer?:ReturnType<typeof setTimeout>};
type Contact={grip:ViolinChordGrip;rect:DOMRect;at:number;row:number;technique:Technique;voices:Playing[]};
const technique=ref<Technique>('arco'),selected=ref('');
const liveShapes=computed(()=>props.chords.map(c=>({chord:c,grip:violinChordGrip(c,props.range)})));
const frozen=shallowRef<typeof liveShapes.value>();
const shapes=computed(()=>frozen.value??liveShapes.value);
const rail=ref<HTMLElement|null>(null),left=ref(false),right=ref(false);
let railObserver:ResizeObserver|undefined;
function updateRail(){
 const el=rail.value;if(!el)return;
 left.value=el.scrollLeft>3;right.value=el.scrollLeft+el.clientWidth<el.scrollWidth-3;
}
function page(dir:number){rail.value?.scrollBy({left:dir*Math.max(160,(rail.value?.clientWidth??0)*.8),behavior:'smooth'});}
watch(shapes,()=>void nextTick(updateRail));
const patternGrip=computed(()=>{
 const playable=shapes.value.filter(s=>s.grip);
 return playable.find(s=>s.chord.symbol===selected.value)??playable.find(s=>s.chord.symbol===props.currentChord)??playable[0];
});
watch([()=>patternGrip.value?.chord.symbol,technique],()=>{
 const grip=patternGrip.value?.grip;
 if(!grip||props.disabled)return;
 emit('sample-hints',grip.strings.flatMap(n=>n?[{pitch:n.pitch,stringMidi:n.stringMidi,technique:technique.value}]:[]));
},{immediate:true,flush:'post'});
const contacts=new Map<number,Contact>(),voices=new Map<number,Playing>();
const timers=new Set<ReturnType<typeof setTimeout>>(),sounding=ref<string[]>([]);
const stringNames=['G','D','A','E'];
let sequence=0;
const clock=(event:Event)=>{
 const now=performance.now();
 return event.timeStamp>0&&event.timeStamp<=now?event.timeStamp:now;
};
const sync=()=>{sounding.value=[...voices.values()].map(({note})=>note.stringMidi+':'+note.pitch);};
function thaw(){if(!voices.size&&!contacts.size&&!timers.size)frozen.value=undefined;}
function end(v:Playing,at:number,cancelled=false){
 if(voices.get(v.note.stringMidi)!==v)return;
 clearTimeout(v.timer);voices.delete(v.note.stringMidi);sync();
 emit('release',{id:v.id,at:Math.max(v.started,at),cancelled});thaw();
}
function endSoon(v:Playing,at:number,min:number){
 const now=performance.now(),when=Math.max(at,v.started+min);
 clearTimeout(v.timer);
 if(when<=now)end(v,when);
 else v.timer=setTimeout(()=>end(v,when),when-now);
}
function attack(n:ViolinChordString,at:number,style:Technique,direction:Direction,velocity:number){
 const existing=voices.get(n.stringMidi);
 if(existing)end(existing,at);
 frozen.value??=liveShapes.value;
 const v={id:'violin-chord-'+ ++sequence,note:n,started:at};
 voices.set(n.stringMidi,v);sync();
 emit('attack',{id:v.id,at,pitch:n.pitch,stringMidi:n.stringMidi,physicalKey:'bowed:'+n.stringMidi,
  velocity,technique:style,bowExpression:1,...(style==='arco'?{bowDirection:direction}:{})});
 if(style==='pizzicato')endSoon(v,at+170,170);
 return v;
}
function rowAt(rect:DOMRect,y:number){return Math.max(0,Math.min(3,Math.floor((y-rect.top)/rect.height*4)));}
function down(e:PointerEvent,grip:ViolinChordGrip|undefined,symbol:string){
 if(props.disabled||!grip||e.button!==0||contacts.has(e.pointerId))return;
 const target=e.currentTarget as HTMLElement,rect=target.getBoundingClientRect();
 const row=rowAt(rect,e.clientY),at=clock(e);
 const c:Contact={grip,rect,at,row,technique:technique.value,voices:[]};
 contacts.set(e.pointerId,c);frozen.value??=liveShapes.value;selected.value=symbol;
 try{target.setPointerCapture(e.pointerId);}catch{/* Release can win a rapid tap. */}
 const n=grip.strings[row];if(n)c.voices.push(attack(n,at,c.technique,row>=2?'up':'down',85));
}
function sample(c:Contact,e:PointerEvent){
 if(e.clientX<c.rect.left-10||e.clientX>c.rect.right+10)return;
 const row=rowAt(c.rect,e.clientY),at=Math.max(clock(e),c.at),distance=Math.abs(row-c.row);
 if(distance>0){
  const step=row>c.row?1:-1,direction=step>0?'down':'up';
  const velocity=Math.min(106,Math.round(79+distance*430/Math.max(14,at-c.at)));
  for(let i=1;i<=distance;i++){
   const n=c.grip.strings[c.row+i*step];
   if(!n)continue;
   const hit=c.at+(at-c.at)*i/distance;
   if(c.technique==='arco'){
    // A real bow settles on at most the last two contacted strings. A
    // rolled-off note still gets a short attack instead of a zero-length tap.
    c.voices=c.voices.filter(v=>voices.get(v.note.stringMidi)===v);
    if(c.voices.length>=2)endSoon(c.voices.shift()!,hit,69);
   }
   c.voices.push(attack(n,hit,c.technique,direction,velocity));
  }
 }
 c.row=row;c.at=at;
}
function move(e:PointerEvent){
 const c=contacts.get(e.pointerId);if(!c)return;
 for(const p of e.getCoalescedEvents?.()??[])sample(c,p);
 sample(c,e);
}
function up(e:PointerEvent){
 const c=contacts.get(e.pointerId);if(!c)return;
 const cancelled=e.type!=='pointerup',at=clock(e);
 if(!cancelled)sample(c,e);
 contacts.delete(e.pointerId);
 for(const v of c.voices){
  if(cancelled)end(v,at,true);
  else if(c.technique==='arco')endSoon(v,at,100);
 }
 thaw();
}
function one(e:MouseEvent,n:ViolinChordString|null,symbol:string){
 if(!n||props.disabled||!isPlayableKeyActivation(e))return;
 selected.value=symbol;
 const at=clock(e),v=attack(n,at,technique.value,'down',85);
 if(technique.value==='arco')endSoon(v,at+150,150);
}
function pattern(order:Order,grip=patternGrip.value?.grip,symbol=patternGrip.value?.chord.symbol,step=134){
 if(props.disabled||!grip)return;
 const notes=violinChordGesture(grip,order),style=technique.value;
 if(symbol)selected.value=symbol;
 notes.forEach((note,i)=>{
  const prior=notes[i-1]??note,next=notes[i+1]??note;
  const direction=prior.stringMidi===note.stringMidi?(next.stringMidi>=note.stringMidi?'down':'up'):(note.stringMidi>prior.stringMidi?'down':'up');
  const play=()=>{
   const at=performance.now(),v=attack(note,at,style,direction,step<60?95:85);
   if(style==='arco')endSoon(v,at+(i===notes.length-1?215:step<60?85:150),75);
  };
  if(i===0)play();
  else{
   const timer=setTimeout(()=>{timers.delete(timer);play();},i*step);
   timers.add(timer);
  }
 });
}
function finishGestures(cancelled=false){
 for(const timer of timers)clearTimeout(timer);
 timers.clear();contacts.clear();
 const now=performance.now();for(const voice of voices.values())end(voice,now,cancelled);thaw();
}
function cancelGestures(){finishGestures(true);}
function setTechnique(next:Technique){if(technique.value!==next){cancelGestures();technique.value=next;}}
onMounted(()=>{
 window.addEventListener('blur',cancelGestures);
 if(rail.value&&typeof ResizeObserver!=='undefined'){railObserver=new ResizeObserver(updateRail);railObserver.observe(rail.value);}
 updateRail();
});
watch(()=>props.disabled,disabled=>{if(disabled)cancelGestures();});
onBeforeUnmount(()=>{window.removeEventListener('blur',cancelGestures);railObserver?.disconnect();cancelGestures();});
defineExpose({cancelGestures,finishGestures});
</script>

<template>
 <div class="violin-chords" role="region" aria-label="Playable violin chord strips">
  <div class="violin-chord-tools">
   <div role="group" aria-label="Violin chord technique" class="violin-choice">
    <button class="secondary" type="button" :aria-pressed="technique==='arco'" :disabled="disabled" @click="setTechnique('arco')">Bow</button>
    <button class="secondary" type="button" aria-label="Pizzicato" :aria-pressed="technique==='pizzicato'" :disabled="disabled" @click="setTechnique('pizzicato')">Pizz</button>
   </div>
   <span class="violin-chord-help">{{technique==='arco'?'Swipe across strings to roll the bow.':'Pluck one or more strings at once.'}}</span>
   <label v-if="patternGrip" class="violin-pattern-chord">
    <span>Arpeggios</span>
    <select aria-label="Chord for violin arpeggios" :value="patternGrip.chord.symbol" :disabled="disabled"
     @change="selected=($event.target as HTMLSelectElement).value">
     <option v-for="shape in shapes.filter(s=>s.grip)" :key="shape.chord.symbol" :value="shape.chord.symbol">{{shape.chord.symbol}}</option>
    </select>
   </label>
   <div v-if="patternGrip" class="violin-choice violin-shapes" role="group" aria-label="Violin chord gestures">
    <button v-for="[order,label,path] in [
     ['up','Arpeggio up','M12 19V5m-5 5 5-5 5 5'],['down','Arpeggio down','M12 5v14m-5-5 5 5 5-5'],
     ['rise-fall','Rise then fall','m3 17 9-10 9 10m-5 0h5v-5'],['fall-rise','Fall then rise','m3 7 9 10 9-10m-5 0h5v5']
    ] as const" :key="order" class="secondary" type="button" :aria-label="label" :title="label" :disabled="disabled" @click="pattern(order)">
     <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path :d="path"/></svg>
    </button>
   </div>
   <div v-if="left||right" class="violin-choice violin-rail-arrows" aria-label="Scroll violin chord strips">
    <button class="secondary" type="button" aria-label="Earlier violin chords" :disabled="!left" @click="page(-1)">‹</button>
    <button class="secondary" type="button" aria-label="Later violin chords" :disabled="!right" @click="page(1)">›</button>
   </div>
  </div>
  <div ref="rail" class="violin-strip-rail" @scroll.passive="updateRail" @focusin="updateRail" aria-label="Violin chord voicings">
   <div v-for="{chord,grip} in shapes" :key="chord.symbol" class="violin-strip" role="group" :aria-label="chord.symbol+' violin chord strip'"
    :class="{'is-current':chord.symbol===patternGrip?.chord.symbol}">
    <button class="violin-strip-head" type="button" :disabled="disabled||!grip" :aria-label="'Roll '+chord.symbol+' chord'"
     :title="grip?(grip.omitted.length||grip.bassMissing?'Partial first-position voicing':'Roll this chord'):'No compact first-position voicing'"
     @click="pattern('up',grip,chord.symbol,30)">
     {{chord.symbol}}<small v-if="grip?.omitted.length||grip?.bassMissing" aria-label="Partial voicing"> ◌</small>
    </button>
    <div class="violin-strings" @pointerdown.prevent="down($event,grip,chord.symbol)" @pointermove.prevent="move"
     @pointerup="up" @pointercancel="up" @lostpointercapture="up" @contextmenu.prevent>
     <button v-for="(n,row) in grip?.strings??[null,null,null,null]" :key="row" class="violin-string" type="button"
      :disabled="disabled" :aria-disabled="!n||undefined" :tabindex="n?0:-1"
      :aria-label="chord.symbol+' '+stringNames[row]+' string, '+(n?midiName(n.pitch):'not in this voicing')" :data-string-row="row" :data-pitch="n?.pitch"
      :class="{'is-muted':!n,'is-sounding':n&&sounding.includes(n.stringMidi+':'+n.pitch)}"
      :style="{'--gauge':(3.2-row*.55)+'px'}" @click="one($event,n,chord.symbol)">
      <small>{{stringNames[row]}}</small><i aria-hidden="true" class="string-wire"/><span>{{n?midiName(n.pitch).replace('#','♯'):'×'}}</span>
     </button>
    </div>
   </div>
  </div>
 </div>
</template>

<style scoped>
.violin-chords{display:grid;min-width:0;gap:.45rem;color:inherit}
.violin-chord-tools{display:flex;align-items:center;gap:.35rem .55rem;flex-wrap:wrap}
.violin-choice{display:flex;gap:.2rem}.violin-choice button,.violin-pattern-chord select{min-height:44px}
.violin-choice button[aria-pressed=true]{background:#e8bc78;color:#201810}
.violin-chord-help{font-size:.77rem;opacity:.85}
.violin-pattern-chord{display:flex;align-items:center;gap:.35rem;margin:0 0 0 auto;font-size:.81rem}
.violin-pattern-chord select{max-width:8ch;margin:0;padding:0 .2rem}
.violin-shapes button,.violin-rail-arrows button{min-width:44px;padding:.2rem .3rem}
.violin-shapes svg{width:20px;height:20px}
.violin-strip-rail{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(91px,1fr);gap:.35rem;overflow:auto;scroll-snap-type:x proximity;padding-bottom:.18rem}
.violin-strip{min-width:0;background:#292724;border:1px solid #6d5943;border-radius:.5rem;padding:.2rem;display:grid;gap:.2rem;scroll-snap-align:start}
.violin-strip.is-current{border-color:#e4b46c;background:#3a3126}
.violin-strip-head,.violin-string{font:inherit;color:#f5e1c4;border:0;margin:0}
.violin-strip-head{font-weight:700;min-height:42px;border-radius:.27rem;background:#3a352d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.violin-strip-head small{color:#ffd89f}
.violin-strings{display:grid;grid-template-rows:repeat(4,minmax(46px,1fr));touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;overflow:hidden;border-radius:.25rem;background:#211e1a}
.violin-string{width:100%;min-width:0;align-items:center;font-size:.73rem;padding:0 .27rem;background:none;border-bottom:1px solid #493d32}
.violin-string small{width:1.1ch;flex:none;color:#dfc4a4}.violin-string span{width:3.2ch;flex:none;text-align:right}
.violin-string .string-wire{flex:1;min-width:8px;height:var(--gauge);background:#bca689;border-radius:4px}
.violin-string.is-muted{opacity:.42}.violin-string.is-sounding{background:#865d39;color:white}.violin-string.is-sounding .string-wire{background:#ffcf87}
.violin-string:focus-visible,.violin-strip-head:focus-visible{outline:2px solid #ffca6b;outline-offset:-2px}
:global(.capture-fullscreen .violin-strings){grid-template-rows:repeat(4,minmax(clamp(46px,calc((100dvh - 435px) / 4),124px),1fr))}
@media(max-width:570px){.violin-chord-help{display:none}.violin-pattern-chord{margin-left:0}.violin-strip-rail{grid-auto-columns:minmax(84px,1fr)}}
</style>
