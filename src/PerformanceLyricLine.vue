<script setup lang="ts">
import {computed,nextTick,onBeforeUnmount,onMounted,ref,watch} from 'vue';
import {performanceLyricPage,type PerformanceLyricNote} from './performanceLyrics';

const props=withDefaults(defineProps<{
 notes:PerformanceLyricNote[];
 beat:number;
 beatsPerMeasure:number;
 measureCount:number;
 lineStarts?:number[];
 chords?:{chord:string}[];
 effectiveBpm:number;
 instrument:string;
 count?:number|null;
 overlay?:boolean;
 highlight?:boolean;
}>(),{count:null,overlay:false,highlight:true});
const surface=ref<HTMLElement|null>(null);
const availableWidth=ref(800);
const availableHeight=ref(100);
let observer:ResizeObserver|undefined;
onMounted(()=>{
 const element=surface.value;
 if(!element)return;
 availableWidth.value=element.getBoundingClientRect().width||800;
 if(typeof ResizeObserver==='undefined')return;
 observer=new ResizeObserver(entries=>{
  const width=entries[0]?.contentRect.width;
  if(width&&width>0)availableWidth.value=width;
  const height=entries[0]?.contentRect.height;
  if(height&&height>0)availableHeight.value=height;
 });
 observer.observe(element);
});
onBeforeUnmount(()=>observer?.disconnect());
const showHarmony=ref(true);
const showContour=ref(true);
const page=computed(()=>performanceLyricPage(
 props.notes,props.beat,props.beatsPerMeasure,props.measureCount,
 availableWidth.value,props.effectiveBpm
));
const to=computed(()=>page.value.endMeasure*props.beatsPerMeasure);
// Lyrics determine layout; musical time is mapped onto their measured positions.
const tokens=computed(()=>page.value.tokens);
const lyricRows=computed(()=>{
 const starts=[...(props.lineStarts??[])].filter(Number.isFinite).sort((a,b)=>a-b);
 const rows=new Map<number,typeof tokens.value>();
 for(const token of tokens.value){
  let line=0;
  for(let i=0;i<starts.length;i++){if(starts[i]<=token.start+1e-7)line=i;else break;}
  const row=rows.get(line)??[];
  row.push(token);rows.set(line,row);
 }
 return [...rows.values()].map(row=>{
  const words:typeof tokens.value[]=[];
  for(const token of row){
   if(words.at(-1)?.[0].word===token.word)words.at(-1)!.push(token);
   else words.push([token]);
  }
  return words;
 });
});
const artwork=ref<{width:number;height:number;path:string;chords:{symbol:string;left:number;top:number}[]}>({width:1,height:1,path:'',chords:[]});
const wordsSurface=ref<HTMLElement|null>(null);
function measureArtwork(){
 const root=wordsSurface.value;
 if(!root)return;
 const bounds=root.getBoundingClientRect();
 const anchors=Array.from(root.querySelectorAll<HTMLElement>('[data-lyric-start]')).map(el=>{
  const rect=el.getBoundingClientRect();
  return {start:Number(el.dataset.lyricStart),duration:Number(el.dataset.lyricDuration),left:rect.left-bounds.left,right:rect.right-bounds.left,top:rect.top-bounds.top,height:rect.height};
 });
 const rows:typeof anchors[]=[];
 for(const a of anchors){
  const row=rows.at(-1);
  if(row&&Math.abs(row[0].top-a.top)<3)row.push(a);else rows.push([a]);
 }
 const ns=props.notes.filter(n=>Number.isFinite(n.pitch)&&n.duration>0).slice().sort((a,b)=>a.start-b.start);
 const pitches=ns.filter(n=>n.start<to.value&&n.start+n.duration>page.value.startMeasure*props.beatsPerMeasure).map(n=>n.pitch!);
 const lo=Math.min(...pitches),hi=Math.max(...pitches);
 const chords:{symbol:string;left:number;top:number}[]=[];
 const path:string[]=[];
 for(const [index,row] of rows.entries()){
  const first=row[0],last=row[row.length-1];
  const begin=first.start,end=rows[index+1]?.[0].start??Math.max(to.value,last.start+last.duration);
  const x=(beat:number)=>{
   for(let i=0;i<row.length;i++){
    const a=row[i],next=row[i+1];
    if(beat<=a.start)return a.left;
    if(beat<=a.start+a.duration)return a.left+(a.right-a.left)*Math.min(1,(beat-a.start)/Math.max(.001,a.duration));
    if(next&&beat<next.start)return a.right+(next.left-a.right)*(beat-a.start-a.duration)/Math.max(.001,next.start-a.start-a.duration);
   }
   return last.right;
  };
  const room=Math.max(0,Math.min(1,(availableHeight.value-60)/65));
  const center=first.top+first.height*.48;
  const y=(pitch:number)=>center-room*(first.height*.48+4)-(hi>lo?12*(pitch-lo)/(hi-lo):6);
  let previousEnd=-Infinity;
  for(const n of ns.filter(n=>n.start<end&&n.start+n.duration>begin)){
   const a=Math.max(begin,n.start),b=Math.min(end,n.start+n.duration);
   const command=Math.abs(a-previousEnd)<1e-6?'L':'M';
   path.push(`${command} ${x(a)} ${y(n.pitch!)} H ${x(b)}`);
   previousEnd=b;
  }
  let previousRight=-Infinity;
  const harmony=(props.chords??[]).flatMap((bar,i)=>{
   const symbols=(bar.chord||'').split(',');
   return symbols.map((symbol,j)=>({symbol:symbol.trim(),beat:(i+j/symbols.length)*props.beatsPerMeasure}));
  }).filter(c=>c.symbol&&c.symbol!=='/');
  const prior=harmony.filter(c=>c.beat<=begin).at(-1);
  const changes=[...(prior?[{...prior,beat:begin}]:[]),...harmony.filter(c=>c.beat>begin&&c.beat<end)];
  for(const c of changes){
   const left=Math.max(x(c.beat),previousRight);
   if(left>=bounds.width-10)continue;
   chords.push({symbol:c.symbol,left,top:Math.max(0,center-9-room*(first.height*.48+16))});
   previousRight=left+c.symbol.length*8+12;
  }
 }
 artwork.value={width:Math.max(1,bounds.width),height:Math.max(1,bounds.height),path:path.join(' '),chords};
}
let artworkObserver:ResizeObserver|undefined;
onMounted(()=>{
 if(wordsSurface.value&&typeof ResizeObserver!=='undefined'){
  artworkObserver=new ResizeObserver(measureArtwork);
  artworkObserver.observe(wordsSurface.value);
 }
 measureArtwork();
});
onBeforeUnmount(()=>artworkObserver?.disconnect());
watch(()=>[page.value.startMeasure,page.value.endMeasure,props.notes,props.chords,props.lineStarts,showHarmony.value,showContour.value,availableWidth.value,availableHeight.value],()=>nextTick(measureArtwork),{flush:'post'});
</script>

<template>
 <div ref="surface" class="stage-lyrics" :class="{'stage-lyrics-overlay':overlay}" role="group"
   :aria-label="instrument+' lyrics, measures '+(page.startMeasure+1)+' to '+page.endMeasure">
   <div class="stage-lyrics-heading">
     <span v-if="count!==null" class="stage-lyrics-upcoming">{{'Entrance in '+count+' beat'+(count===1?'':'s')}}</span>
     <span class="stage-lyrics-options"><button type="button" :aria-pressed="showHarmony" @click="showHarmony=!showHarmony">Chords</button><button type="button" :aria-pressed="showContour" @click="showContour=!showContour">Melody</button></span>
   </div>
   <div class="stage-lyrics-content" ref="wordsSurface">
    <svg v-if="showContour && artwork.path" class="stage-lyrics-contour" :viewBox="'0 0 '+artwork.width+' '+artwork.height" preserveAspectRatio="none" aria-hidden="true"><path :d="artwork.path" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>
    <div v-if="showHarmony && artwork.chords.length" class="stage-lyrics-chords" aria-label="Harmony"><span v-for="(c,i) in artwork.chords" :key="i" :style="{left:c.left+'px',top:c.top+'px'}">{{c.symbol}}</span></div>
    <div class="stage-lyrics-words" aria-live="off">
     <template v-if="tokens.length">
       <span v-for="(row,rowIndex) in lyricRows" :key="rowIndex" class="stage-lyric-row">
         <span v-for="(word,i) in row" :key="i" class="stage-lyric-word">
           <span v-for="(token,j) in word" :key="j" class="stage-lyric-token" :class="{'is-current':highlight&&token.active}" :aria-current="highlight&&token.active?'true':undefined" :data-lyric-start="token.start" :data-lyric-duration="token.duration">{{token.text}}</span>
         </span>
       </span>
     </template>
     <span v-else class="stage-lyrics-rest">Instrumental passage</span>
    </div>
   </div>
 </div>
</template>

<style scoped>
/* Both stage views use the same dark-blue karaoke presentation. */
.stage-lyrics-content{position:relative;min-width:0;width:100%}
.stage-lyrics-contour{position:absolute;inset:0;width:100%;height:100%;color:#8cb9d5;opacity:.45;pointer-events:none;z-index:0}
.stage-lyrics-chords{position:absolute;inset:0;font-size:12px;color:#a8c4e9;pointer-events:none;z-index:2}
.stage-lyrics-chords span{position:absolute;white-space:nowrap}
.stage-lyrics-words{position:relative;z-index:1}
.stage-lyrics-options{display:flex;gap:4px}
.stage-lyrics-options button{font:inherit;font-size:10px;color:#a8c4e9;border:1px solid #526981;border-radius:4px;background:transparent;padding:1px 5px;cursor:pointer}
.stage-lyrics-options button[aria-pressed="false"]{opacity:.45}
.stage-lyrics{display:flex;flex-direction:column;justify-content:center;gap:8px;min-width:0;width:100%;min-height:52px;padding:5px 10px;
 border:1px solid #5a7394;border-radius:12px;
 background:linear-gradient(145deg,#243750,#172337 75%);color:#e2e8f0;box-shadow:inset 0 1px #ffffff12}
.stage-lyrics-heading{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(155px,.7fr);align-items:baseline;gap:4px 12px;color:#cdd9e9;font-size:12px;min-width:0}
.stage-lyrics-heading strong{font-weight:750;color:#e7edf5}
.stage-lyrics-location{color:#a8c4e9;font-size:11px;font-variant-numeric:tabular-nums;font-weight:800}
.stage-lyrics-upcoming{color:#c2d4e5;font-size:11px;text-align:right;white-space:nowrap;min-width:0}
.stage-lyrics-words{display:flex;justify-content:center;align-items:center;align-content:center;flex-wrap:wrap;gap:3px 6px;min-height:1.6em;
 font-size:clamp(19px,2.35vw,30px);font-weight:650;line-height:1.4;text-align:center}
.stage-lyric-row{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px 8px;width:100%;min-height:1.6em}

.stage-lyric-token{display:inline-block;padding:1px 6px;border:1px solid transparent;border-radius:7px;color:#e2e8f0;
 background:transparent;opacity:.94;font-weight:650;transition:background-color .08s linear,color .08s linear,box-shadow .08s linear}
.stage-lyric-word{display:inline-flex;white-space:nowrap}
.stage-lyric-word:has(> :nth-child(2)) .stage-lyric-token{padding-inline:0}
/* Reserving the same padding and border for all tokens avoids layout shifts. */
.stage-lyric-token.is-current{background:rgba(37,99,235,.83);border-color:#8fbbff;color:#fff;box-shadow:0 0 0 1px #7caeff50;opacity:1;font-weight:650}
.stage-lyrics-words .stage-lyric-token{position:relative;white-space:nowrap;box-sizing:border-box}
.stage-lyric-word{max-width:100%;flex-wrap:wrap}
.stage-lyrics-rest{font-size:clamp(16px,1.5vw,20px);color:#b7c9d7;font-weight:500}
.stage-lyrics-overlay{background:linear-gradient(145deg,rgba(33,53,82,.9),rgba(14,25,46,.92));border-color:#6889ae;
 box-shadow:0 6px 22px #0005;max-width:100%;width:100%;min-height:58px}
.stage-lyrics-overlay .stage-lyrics-words{font-size:clamp(19px,2.75vw,34px)}
@media(max-width:650px){
 .stage-lyrics{padding:8px 10px;gap:5px;min-height:48px}
 .stage-lyrics-words{font-size:clamp(17px,4vw,23px);gap:3px 4px;line-height:1.35}
 .stage-lyrics-overlay .stage-lyrics-words{font-size:clamp(17px,4vw,23px)}
 .stage-lyric-token{padding:1px 3px;border-radius:5px}
 .stage-lyrics-heading{font-size:11px;gap:3px 8px;grid-template-columns:minmax(0,1fr) auto}
 .stage-lyrics-upcoming{grid-column:1/-1;text-align:left;min-height:14px}
 .stage-lyrics-upcoming{font-size:10px}
}
@media(prefers-reduced-motion:reduce){
 .stage-lyric-token{transition:none}
}
/* Lyrics own the layout; annotations never reserve space or intercept input. */
.stage-lyrics{position:relative;isolation:isolate;container-type:inline-size;box-sizing:border-box;gap:0;padding:8px 10px;min-height:var(--stage-lyrics-height,76px)}
.stage-lyrics-heading{position:absolute;inset:6px 8px auto;display:flex;justify-content:flex-end;align-items:center;pointer-events:none;z-index:3}
.stage-lyrics-options{pointer-events:auto;flex-shrink:0}
.stage-lyrics-options button{font-size:11px;min-height:30px;padding:3px 7px}
.stage-lyrics-options button[aria-pressed="true"]{background:#30465c;border-color:#829ab3}
.stage-lyrics-upcoming{margin-right:auto}
.stage-lyrics-content{box-sizing:border-box;padding-inline:112px}
.stage-lyrics-contour{opacity:.32}
.stage-lyrics-chords{z-index:0;opacity:.48;font-size:16px;font-weight:650}
.stage-lyrics-words,.stage-lyrics-overlay .stage-lyrics-words{font-size:clamp(22px,4.2cqw,56px);line-height:1.12;min-height:1.25em}
.stage-lyric-row{min-height:1.25em}
.stage-lyric-token{opacity:1;text-shadow:0 1px 3px #172337}
@container (max-width:700px){
 .stage-lyrics-content{padding-inline:0;padding-bottom:32px}
 .stage-lyrics-heading{inset:auto 8px 4px}
 .stage-lyrics-words,.stage-lyrics-overlay .stage-lyrics-words{font-size:clamp(22px,5.5cqw,42px)}
}
</style>
