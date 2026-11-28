<script setup lang="ts">
import {computed} from 'vue';
import {midiName} from './music';
import {GUITAR_CLASSICAL_MAX_FRET} from './guitarFretboard';
import type {GuitarViewCue} from './guitarPracticeCues';

const props=defineProps<{cue:GuitarViewCue;beats:number;live?:boolean;focused?:boolean;tab?:boolean;targetPitch?:number|null;targetString?:number;heard?:number|null}>();
const note=(pitch:number)=>midiName(pitch).replace('#','♯');
const strings=computed(()=>props.cue.openPitches.map((pitch,index)=>({pitch,number:6-index})).reverse());
const current=computed(()=>props.cue.current?.positions??[]);
const next=computed(()=>props.cue.upcoming[0]);
function position(positions:readonly {fret:number}[]){
 const stopped=positions.map(p=>p.fret).filter(p=>p>0);
 if(!stopped.length)return positions.length?'Open strings':'—';
 const low=Math.min(...stopped),high=Math.max(...stopped);
 return low===high?'Fret '+low:'Frets '+low+'–'+high;
}
const frets=computed(()=>{
 const shown=[...(current.value.length?current.value:next.value?.positions??[])].map(p=>p.fret).filter(fret=>fret>0);
 const count=props.focused?8:5;
 const low=shown.length?Math.min(...shown):1,high=shown.length?Math.max(...shown):1;
 const length=Math.min(GUITAR_CLASSICAL_MAX_FRET,Math.max(count,high-low+1));
 const first=Math.max(1,Math.min(GUITAR_CLASSICAL_MAX_FRET-length+1,Math.max(1,low-Math.floor((length-high+low-1)/2))));
 return [0,...Array.from({length},(_,i)=>first+i)];
});
function location(beat:number){
 const measure=Math.floor((beat+1e-7)/props.beats),within=beat-measure*props.beats+1;
 return 'M'+(measure+1)+' · beat '+Number(within.toFixed(2));
}
function stop(stringNumber:number,fret:number){
 return current.value.find(p=>p.stringNumber===stringNumber&&p.fret===fret);
}
function fingerText(p:typeof current.value[number]){
 return p.fret===0?'Open':p.finger===undefined?'Fret '+p.fret:'Fret '+p.fret+' · finger '+p.finger;
}
const tabFrames=computed(()=>[...(props.cue.current?[props.cue.current]:[]),...props.cue.upcoming]);
</script>

<template>
 <section class="guitar-fretboard-view" :class="{'is-focused':focused}" aria-label="Guitar score fretboard">
  <div class="guitar-shape-heading">
   <strong>{{cue.current?.unresolved?'No playable shape':cue.current?(live?'Sounding':'Score shape')+' · '+position(current):live?'Rest':'No current attack'}}</strong>
   <small v-if="next">Next: {{location(next.start)}} · {{next.unresolved?'unresolved':position(next.positions)}}</small>
  </div>
  <div class="guitar-fretboard-cells" :style="{'--fret-count':frets.length}">
   <div class="guitar-fret-labels"><span>String</span><span v-for="fret in frets" :key="fret">{{fret===0?'Open':fret}}</span></div>
   <div v-for="string in strings" :key="string.number" class="guitar-fret-row">
    <b>{{string.number}} {{note(string.pitch)}}</b>
    <span v-for="fret in frets" :key="fret" :data-string="string.number" :data-fret="fret"
     :class="{'guitar-open':fret===0,'guitar-assigned':!!stop(string.number,fret),'guitar-sounding':live&&!!stop(string.number,fret),
      'guitar-target':targetPitch!=null&&stop(string.number,fret)?.pitch===targetPitch&&(targetString===undefined||targetString===stop(string.number,fret)?.stringMidi),
      'guitar-heard':heard===string.pitch+fret&&!!stop(string.number,fret)}"
     :title="stop(string.number,fret)?note(stop(string.number,fret)!.pitch)+' · '+fingerText(stop(string.number,fret)!):undefined">
     <template v-if="stop(string.number,fret)">{{fret===0?'○':stop(string.number,fret)!.finger??'●'}}</template>
    </span>
   </div>
  </div>
  <div v-if="focused" class="guitar-fretboard-detail" :class="{'guitar-unresolved':cue.current?.unresolved}">
   <span v-if="cue.current?.unresolved">No shared string/fret assignment. Refer to the score; notes were not changed.</span>
   <span v-for="p in current" :key="p.stringNumber">{{note(p.pitch)}} · string {{p.stringNumber}} · {{fingerText(p)}}</span>
  </div>
  <div v-if="tab&&tabFrames.length" class="guitar-tab" role="group" aria-label="Tab positions for the current shape and upcoming attacks; held notes can carry forward">
   <div class="guitar-tab-row guitar-tab-times"><span>Tab</span><span v-for="frame in tabFrames" :key="frame.start">{{location(frame.start)}}</span></div>
   <div v-for="string in strings" :key="string.number" class="guitar-tab-row">
    <b>{{note(string.pitch)}}</b><span v-for="frame in tabFrames" :key="frame.start">{{frame.unresolved?'?':frame.positions.find(p=>p.stringNumber===string.number)?.fret??'–'}}</span>
   </div>
  </div>
 </section>
</template>

<style scoped>
.guitar-fretboard-view{display:grid;flex:1 1 auto;align-content:center;min-width:0;gap:4px;padding:4px;border:1px solid #59778b;border-radius:7px;background:#182c39;color:#e3eef5}
.guitar-shape-heading{min-width:0;display:flex;align-items:baseline;flex-wrap:wrap;justify-content:space-between;gap:1px 6px;text-align:left}
.guitar-shape-heading strong{font-size:clamp(.58rem,1.1vw,.76rem);color:#ffddaa}
.guitar-shape-heading small{font-size:clamp(.53rem,.9vw,.69rem);color:#bfd4e1}
.guitar-fretboard-cells{min-width:0;display:grid;gap:2px}
.guitar-fret-row,.guitar-fret-labels{
 display:grid;grid-template-columns:minmax(27px,1fr) repeat(var(--fret-count),minmax(0,1fr));gap:2px;align-items:center;text-align:center;font-size:clamp(.54rem,.95vw,.72rem);font-variant-numeric:tabular-nums;
}
.guitar-fret-labels{color:#b3c8d6}
.guitar-fret-row>b{white-space:nowrap;color:#ecf3f8;font-size:inherit;text-align:left}
.guitar-fret-row>span{height:13px;min-width:0;border:1px solid #476476;border-radius:3px;display:grid;place-items:center;background:#213c4d;line-height:1}
.guitar-fret-row>span.guitar-open{border-color:#6c8490}
.guitar-fret-row>span.guitar-assigned{background:#cfb175;color:#272012;border-color:#f8d58c;font-weight:800}
.guitar-fret-row>span.guitar-sounding{background:#9be5ce;color:#183e36;border:2px solid #c8ffeb}
.guitar-fret-row>span.guitar-target{outline:2px solid #ffe0a0;outline-offset:-2px}
.guitar-fret-row>span.guitar-heard{box-shadow:inset 0 0 0 2px #c9b5fb}
.guitar-fretboard-view.is-focused{flex:0 0 auto;width:100%;align-content:start;padding:7px;gap:6px}
.is-focused .guitar-fret-row>span{height:clamp(15px,2.8dvh,32px)}
.is-focused .guitar-fret-row,.is-focused .guitar-fret-labels{grid-template-columns:minmax(36px,1fr) repeat(var(--fret-count),minmax(0,1fr));font-size:clamp(.70rem,1.5vw,.96rem)}
.is-focused .guitar-shape-heading strong{font-size:.91rem}
.is-focused .guitar-shape-heading small{font-size:.78rem}
.guitar-fretboard-detail{display:flex;flex-wrap:wrap;gap:3px 6px;font-size:.66rem}
.guitar-fretboard-detail>span{padding:1px 4px;border:1px solid #5a7484;border-radius:3px}
.guitar-unresolved{color:#ffceac}
.guitar-tab{min-width:0;background:#122430;border-radius:4px;padding:4px;text-align:center;font:700 .67rem/1.1 ui-monospace,monospace}
.guitar-tab-row{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);grid-template-columns:32px;padding:1px 0}
.guitar-tab-row:not(.guitar-tab-times){background:linear-gradient(transparent calc(50% - .5px),#637b89 calc(50% - .5px),#637b89 calc(50% + .5px),transparent calc(50% + .5px))}
.guitar-tab-row span,.guitar-tab-row b{justify-self:center;padding:0 2px;background:#122430}
.guitar-tab-times{color:#f0d198}
</style>
