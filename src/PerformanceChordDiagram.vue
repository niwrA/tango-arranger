<script setup lang="ts">
import {computed,ref,watch,nextTick,onBeforeUnmount} from 'vue';
import BellowsOpeningMeter from './BellowsOpeningMeter.vue';
import type {PhysicalBandoneonLayout,CapacityFrame,BellowsDirection} from './bandoneonLayout';
import {chordTones,instrumentFamily,parsePitch,type Instrument} from './music';
import {suggestViolinPosition,violinStopOffsets,type ViolinPosition} from './violinPositions';
import {fingerAtPosition} from './stringPositionGuide';
import {fingerboardStrings} from './stringFingerboard';
import {positionWindow,type StringPositionGuide} from './stringPositionGuide';
import {pianoWindowCovering} from './pianoRegisters';
import {bandoneonKeyboardBanks} from './bandoneonKeyboardGeometry';
import {useBandoneonKeyboardView} from './bandoneonKeyboardView';

/** All highlighted notes are concert-pitch chord tones, not a generated fingering or the
 * exact notes currently being played by this part until live note highlighting is enabled. Physical stopped-note locations are
 * schematic; bandoneon systems and wind fingerings need an instrument-specific chart. */
const props=defineProps<{instrument:Instrument;chord:string;nextChord:string;currentBeats:string[];upcomingBeats:string[];activeBeat:number;activePitches:number[];activeStringNotes?:{pitch:number;stringMidi?:number}[];dimUnplayedChordTones:boolean;violinPosition?:ViolinPosition|null;positionGuide?:StringPositionGuide|null;shiftDuration?:number;measurePitches?:number[];registerPitches?:number[];splitPitch?:number;focus?:boolean;learn?:boolean;showTargetLabel?:boolean;targetPitch?:number|null;feedbackProgress?:number;feedbackState?:string;feedbackCents?:number|null;bandoneonHands?:{left:number[];right:number[];inferred:boolean};bandoneonTargetHand?:'left'|'right';physicalLayout?:PhysicalBandoneonLayout;bellowsFrame?:CapacityFrame;bellowsOpening?:number;bellowsReferenceDirection?:BellowsDirection;layoutProvisional?:boolean;countInBeat?:number}>();
const bandoneonView=useBandoneonKeyboardView();
const physicalHands=computed(()=>bandoneonKeyboardBanks(props.physicalLayout,bandoneonView.value));
const physicalActiveIds=computed(()=>new Set(props.bellowsFrame?.buttons.map(b=>b.id)??[]));
const family=computed(()=>instrumentFamily(props.instrument));
const showPhysicalKeyboard=computed(()=>family.value==='Bandoneon'&&!!props.physicalLayout&&!props.learn);
const assignedPhysicalPitches=computed(()=>{
 const frame=props.bellowsFrame,direction=frame?.direction;
 return new Set(direction?frame.buttons.map(button=>button[direction]):[]);
});
const physicalCountIn=computed(()=>props.countInBeat!==undefined);
const physicalBeat=computed(()=>props.countInBeat??props.activeBeat);
const physicalPitchDirection=computed(()=>props.bellowsFrame?.direction??props.bellowsReferenceDirection??'pull');
const physicalDirection=computed(()=>props.layoutProvisional?'Provisional chart':
 props.bellowsFrame?.direction===null?'No assignment':
 physicalPitchDirection.value==='pull'?'← Pull · Open →':'→ Push · Close ←');
const physicalDirectionTitle=computed(()=>props.bellowsFrame?.direction?'Active bellows direction':
 props.bellowsFrame?.direction===null?'No playable assignment; showing one reference pitch per button':
 props.bellowsReferenceDirection?'Reference bellows direction; no buttons sounding':'Pull reference; no playable direction yet');
const sharpNames=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const flatNames=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const flatSpelling=computed(()=>/^[A-G]b/.test(props.chord));
const names=computed(()=>flatSpelling.value?flatNames:sharpNames);
function noteName(pc:number){return names.value[((pc%12)+12)%12];}
function toneClasses(symbol:string):number[]{
  if(!/^[A-Ga-g][#b]?[a-zA-Z0-9+#°øΔ()\/-]*$/.test(symbol.trim()))return [];
  return [...new Set(chordTones(symbol))];
}
const tones=computed(()=>toneClasses(props.chord));
const root=computed(()=>{
 const match=props.chord.trim().match(/^([A-Ga-g])([#b]?)/);
 return match?parsePitch(match[1].toUpperCase()+match[2]+'4')!%12:-1;
});
const activeMidi=computed(()=>new Set(props.activePitches));
const activeClasses=computed(()=>new Set(props.activePitches.map(n=>((n%12)+12)%12)));
function isPlayingPitch(midi:number){return activeMidi.value.has(midi);}
const feedbackStyle=computed(()=>({
 '--feedback-fill':Math.round(Math.max(0,Math.min(1,props.feedbackProgress??0))*100)+'%',
 '--feedback-color':props.feedbackState==='Too low'?'#83bfff':props.feedbackState==='Too high'?'#ff9e85':props.feedbackState==='In tune'?'#69d5a1':'#ffd166',
}));
function isTarget(midi:number){return props.targetPitch!==null&&props.targetPitch!==undefined&&props.targetPitch===midi;}
function isTargetStop(openMidi:number,offset:number){
 if(!isTarget(openMidi+offset)||offset===0)return false;
 if(props.positionGuide)return isPlannedStringPitch(openMidi,openMidi+offset);
 return family.value!=='Violin'||props.violinPosition?.openMidi===openMidi;
}
const targetName=computed(()=>props.targetPitch===null||props.targetPitch===undefined?'':midiLabel(props.targetPitch));
function isPlayingTone(tone:number){return activeClasses.value.has(tone);}
function shouldDimTone(midi:number){return props.dimUnplayedChordTones&&isTone(midi)&&!isPlayingPitch(midi);}
function shouldDimClass(tone:number){return props.dimUnplayedChordTones&&tones.value.includes(tone)&&!isPlayingTone(tone);}
function isTone(midi:number){return tones.value.includes(midi%12);}
function isRoot(midi:number){return root.value>=0&&midi%12===root.value;}
function midiLabel(midi:number){return noteName(midi%12)+(Math.floor(midi/12)-1);}
/** The two hand registers independently cover their current measure and sounding
 * notes, even when the bass-to-treble span is too wide for one mini keyboard. */
const pianoHands=computed(()=>{
 const split=props.splitPitch??60;
 const scored=props.measurePitches??[]; // Do not stretch an empty measure to the entire song's pitch span.
 const relevant=[...new Set([...scored,...props.activePitches])];
 return [
  {id:'bass',label:'LH',view:pianoWindowCovering(relevant,'lower',split,12)},
  {id:'upper',label:'RH',view:pianoWindowCovering(relevant,'upper',split,12)}
 ] as const;
});
const plannedPianoPitches=computed(()=>new Set(props.measurePitches??[]));
function isPianoMeasurePitch(midi:number){return plannedPianoPitches.value.has(midi);}
function isPianoBassMidi(midi:number){return midi<(props.splitPitch??60);}
function pianoRegisterCaption(bass:boolean):string {
 const pitches=(props.measurePitches??[]).filter(p=>isPianoBassMidi(p)===bass).sort((a,b)=>a-b);
 if(!pitches.length)return '—';
 const first=pitches[0],last=pitches[pitches.length-1];
 return midiLabel(first)+(last===first?'':'–'+midiLabel(last));
}
const pianoBassCaption=computed(()=>pianoRegisterCaption(true));
const pianoUpperCaption=computed(()=>pianoRegisterCaption(false));
function pianoPitchVisible(midi:number):boolean {
 const view=(isPianoBassMidi(midi)?pianoHands.value[0]:pianoHands.value[1]).view;
 return view.whites.includes(midi)||view.blacks.some(key=>key.pitch===midi);
}
const pianoPitchesOutOfView=computed(()=>(props.measurePitches??[]).filter(midi=>!pianoPitchVisible(midi)).length);
const openStrings=computed(()=>fingerboardStrings(family.value));
const stops=[0,1,2,3,4,5,6,7];
// The open-string cell already represents offset zero. Never render it again
// as a stopped note; the first two stopped cells are +1 and +2 semitones.
const displayedStops=computed(()=>{
 const base=(props.positionGuide?positionWindow(props.positionGuide):family.value==='Violin'?violinStopOffsets(props.violinPosition??null):stops).filter(offset=>offset>0);
 const explicit=(props.activeStringNotes??[]).flatMap(n=>n.stringMidi===undefined?[]:[n.pitch-n.stringMidi]).filter(n=>n>0);
 const high=family.value==='Violin'&&(props.learn||props.focus)&&base.length&&Math.min(...base)>=5?Array.from({length:3},(_,i)=>Math.max(...base)+i+1).filter(n=>n<=24):[];
 if(props.learn&&family.value==='Violin'){
  const first=Math.max(1,props.positionGuide?.firstStop??props.violinPosition?.firstStop??1);
  return Array.from({length:10},(_,i)=>first+i);
 }
 return [...new Set([...base,...explicit,...high])].sort((a,b)=>a-b);
});
const fingerboardColumns=computed(()=>{
 const offsets=displayedStops.value;
 const weights=offsets.map((n,i)=>(i===0?1:(Math.pow(2,-(offsets[i-1]-offsets[0])/12)-Math.pow(2,-(n-offsets[0])/12))/(1-Math.pow(2,-1/12))));
 return {'--stop-count':offsets.length,'--fingerboard-columns':'minmax(0,1.1fr) '+weights.map(w=>'minmax(0,'+w.toFixed(5)+'fr)').join(' ')};
});
const boardShift=ref(0),boardMoving=ref(false);
let shiftFrame=0;
let shiftTimer:ReturnType<typeof setTimeout>|undefined;
watch(()=>displayedStops.value[0],(next,previous)=>{
 if(!props.learn||next===previous||next===undefined||previous===undefined)return;
 cancelAnimationFrame(shiftFrame);clearTimeout(shiftTimer);
 boardMoving.value=false;boardShift.value=Math.max(-55,Math.min(55,(next-previous)*12));
 void nextTick(()=>{shiftFrame=requestAnimationFrame(()=>{
  boardMoving.value=true;boardShift.value=0;
  shiftTimer=setTimeout(()=>boardMoving.value=false,(props.shiftDuration??120)+30);
 });});
});
onBeforeUnmount(()=>{cancelAnimationFrame(shiftFrame);clearTimeout(shiftTimer);});
const shiftStyle=computed(()=>({'--board-shift':boardShift.value+'%','--board-shift-duration':(boardMoving.value?(props.shiftDuration??120):0)+'ms'}));
const positionRoman=computed(()=>props.positionGuide?.position??props.violinPosition?.position??'I');
const positionText=computed(()=>props.positionGuide
 ?'Position '+props.positionGuide.position+' · '+(props.positionGuide.thumb?'thumb':'1st finger')+' '+midiLabel(props.positionGuide.anchorMidi)+' on '+midiLabel(props.positionGuide.anchorStringMidi)+' string'
 :props.violinPosition
  ?(props.violinPosition.finger===0?'Open '+props.violinPosition.stringName+' string':'Position '+props.violinPosition.position+' · '+props.violinPosition.stringName+' string · finger '+props.violinPosition.finger)
  :'First position');
function inHandRegion(offset:number){const guide=props.positionGuide;return !!guide&&offset>0&&fingerAtPosition(guide.instrument,guide.firstFingerOffset,offset,guide.thumb)!==null;}
function fingerFor(openMidi:number,midi:number):string|null{
 const match=props.positionGuide?.fingerings.find(f=>f.openMidi===openMidi&&f.pitch===midi);
 return match?.finger??null;
}
function isPlannedStringPitch(openMidi:number,midi:number){
 if(props.positionGuide)return fingerFor(openMidi,midi)!==null;
 if(!props.measurePitches?.includes(midi))return false;
 if(family.value==='Violin')return suggestViolinPosition(midi)?.openMidi===openMidi;
 return openStrings.value.some(string=>string.midi===openMidi)&&midi===openMidi;
}
function stringAnchorLabel(openMidi:number){
 const guide=props.positionGuide;
 return guide?(guide.thumb?'T':'1')+'='+midiLabel(openMidi+guide.firstFingerOffset):'';
}
function isPlayingStringPitch(stringMidi:number,midi:number){
 if(!isPlayingPitch(midi))return false;
 const explicit=(props.activeStringNotes??[]).filter(n=>n.pitch===midi&&n.stringMidi!==undefined);
 if(explicit.length)return explicit.some(n=>n.stringMidi===stringMidi);
 if(props.positionGuide)return isPlannedStringPitch(stringMidi,midi);
 if(family.value!=='Violin')return true;
 return suggestViolinPosition(midi)?.openMidi===stringMidi;
}
const isStringInstrument=computed(()=>openStrings.value.length>0);
/** Actual sounding notes can fall outside the two-octave piano diagram or the
 * seven-semitone string segment. Show those pitches explicitly instead of
 * pretending their octave is on the visible keyboard/fingerboard. */
const unmappedSoundingPitches=computed(()=>props.activePitches.filter(midi=>{
 if(showPhysicalKeyboard.value)return !assignedPhysicalPitches.value.has(midi);
 if(family.value==='Piano')return !pianoPitchVisible(midi);
 if(isStringInstrument.value&&props.positionGuide)return !props.positionGuide.fingerings.some(f=>
   f.pitch===midi&&(f.offset===0||displayedStops.value.includes(f.offset)));
 if(isStringInstrument.value)return !openStrings.value.some(string=>
   (midi===string.midi||displayedStops.value.includes(midi-string.midi))
   &&(family.value!=='Violin'||suggestViolinPosition(midi)?.openMidi===string.midi));
 return true;
}));
/** Live note labels are overlays; they never add flex/grid rows.
 * Bound the visible pitch badges so polyphonic voicings cannot overflow. */
const visibleUnmappedPitches=computed(()=>unmappedSoundingPitches.value.slice(0,3));
const extraUnmappedCount=computed(()=>Math.max(0,unmappedSoundingPitches.value.length-visibleUnmappedPitches.value.length));
const livePitchesLabel=computed(()=>unmappedSoundingPitches.value.map(midiLabel).join(' · '));
const diagramDescription=computed(()=>{
 if(family.value==='Piano')return 'Measure-following piano · bass notes blue, upper notes amber, sounding notes highlighted';
 if(isStringInstrument.value)return 'Open strings + chromatic positions · schematic; amber filled notes are planned for this measure, outlined notes are chord references, turquoise notes are sounding';
 if(family.value==='Bandoneon')return props.physicalLayout?'Physical keyboard · planned button assignments':'Chord tones · no button fingering inferred';
 if(family.value==='Trumpet'||family.value==='Clarinet')return 'Concert pitches · transpose for written part';
 return 'Concert-pitch targets · not fingerings';
});
</script>

<template>
 <div class="performance-instrument-diagram" :style="feedbackStyle" :class="{'is-focus':props.focus,'is-learn':props.learn,'is-physical-bandoneon':showPhysicalKeyboard}" :aria-label="instrument+' chord note reference. '+diagramDescription">
   <div v-if="props.showTargetLabel&&targetName" class="diagram-learn-target" role="status">PLAY NOW <strong>{{targetName}}</strong><span>Highlighted in amber where represented on the instrument</span></div>
   <div v-if="!showPhysicalKeyboard" class="diagram-measure-chords" role="group" :aria-label="'Current measure chords, beat '+activeBeat+' of '+currentBeats.length">
    <span v-for="(symbol,index) in currentBeats" :key="index" class="diagram-chord-beat" :class="{'is-current-beat':activeBeat===index+1,'is-continuation':symbol==='–'}" :aria-label="'Beat '+(index+1)+': '+(symbol==='–'?'same chord as previous beat':symbol)">
      <strong>{{symbol}}</strong>
    </span>
   </div>
   <div v-if="!showPhysicalKeyboard" class="diagram-upcoming-measure" role="group" aria-label="Chords in the next measure">
    <span v-for="(symbol,index) in upcomingBeats" :key="index" class="diagram-next-chord-beat" :class="{'is-continuation':symbol==='–'}" :aria-label="'Next measure beat '+(index+1)+': '+(symbol==='–'?'same chord as previous beat':symbol)">
      <strong>{{symbol}}</strong>
    </span>
   </div>
   <div class="diagram-visual-stage" :class="{'diagram-target-visual':!isStringInstrument&&family!=='Piano','diagram-physical-stage':showPhysicalKeyboard}">
   <div v-if="family==='Piano'" class="diagram-piano diagram-piano-split"
      :aria-label="'Two hand piano reference · left '+midiLabel(pianoHands[0].view.start)+' to '+midiLabel(pianoHands[0].view.end)+'; right '+midiLabel(pianoHands[1].view.start)+' to '+midiLabel(pianoHands[1].view.end)">
      <div v-for="hand in pianoHands" :key="hand.id" class="diagram-piano-register"
        :class="'diagram-piano-register-'+hand.id" :style="{'--piano-white-count':hand.view.whites.length}">
        <div class="diagram-white-keys">
          <div v-for="midi in hand.view.whites" :key="midi" class="diagram-white-key"
            :class="{'is-chord-tone':isTone(midi),'is-root':isRoot(midi),'is-sounding':isPlayingPitch(midi),'is-unplayed-chord-tone':shouldDimTone(midi),
              'is-learn-target':isTarget(midi),'is-piano-measure':isPianoMeasurePitch(midi),'is-piano-bass':hand.id==='bass'&&(isPianoMeasurePitch(midi)||isPlayingPitch(midi)),
              'is-piano-upper':hand.id==='upper'&&(isPianoMeasurePitch(midi)||isPlayingPitch(midi))}"
            :title="midiLabel(midi)+(isPianoMeasurePitch(midi)?' · '+hand.label:'')">
            <span v-if="isPianoMeasurePitch(midi)||isPlayingPitch(midi)||isTarget(midi)">{{noteName(midi)}}</span>
          </div>
        </div>
        <div class="diagram-black-keys" aria-hidden="true">
          <span v-for="key in hand.view.blacks" :key="key.pitch" class="diagram-black-key"
            :class="{'is-chord-tone':isTone(key.pitch),'is-root':isRoot(key.pitch),'is-sounding':isPlayingPitch(key.pitch),'is-unplayed-chord-tone':shouldDimTone(key.pitch),
              'is-learn-target':isTarget(key.pitch),'is-piano-measure':isPianoMeasurePitch(key.pitch),'is-piano-bass':hand.id==='bass'&&(isPianoMeasurePitch(key.pitch)||isPlayingPitch(key.pitch)),
              'is-piano-upper':hand.id==='upper'&&(isPianoMeasurePitch(key.pitch)||isPlayingPitch(key.pitch))}"
            :style="{left:key.left+'%'}" :title="midiLabel(key.pitch)">
            <span v-if="isPianoMeasurePitch(key.pitch)||isPlayingPitch(key.pitch)||isTarget(key.pitch)">{{noteName(key.pitch)}}</span>
          </span>
        </div>
        <span class="diagram-piano-register-badge" aria-hidden="true">{{hand.label}} {{hand.id==='bass'?pianoBassCaption:pianoUpperCaption}}</span>
      </div>
      <span class="diagram-piano-hand-legend" aria-hidden="true"><i class="diagram-piano-hand-bass"/> Bass <i class="diagram-piano-hand-upper"/> Upper
        <span v-if="pianoPitchesOutOfView"> · {{pianoPitchesOutOfView}} notes outside keyboard</span>
      </span>
    </div>
   <div v-else-if="isStringInstrument" class="diagram-fingerboard" :style="{...fingerboardColumns,...shiftStyle}"
     :class="{'diagram-violin-fingerboard':family==='Violin','diagram-bass-fingerboard':family==='Contrabass'&&Boolean(props.positionGuide),'diagram-has-guide':Boolean(props.positionGuide)}"
     :aria-label="family+' open strings and schematic semitone positions'+(props.positionGuide||family==='Violin'?', '+positionText:'')">
     <span v-if="!props.learn&&(!props.focus||!props.positionGuide)&&(family==='Violin'||(family==='Contrabass'&&props.positionGuide))" class="diagram-violin-position"
       :title="'Schematic suggestion: '+positionText">
       <template v-if="props.learn">
        <span class="diagram-hand-position-main" :key="props.positionGuide?.position??props.violinPosition?.position??'first'">
         {{props.positionGuide?'Position '+props.positionGuide.position:props.violinPosition?.finger===0?'Open string':props.violinPosition?'Position '+props.violinPosition.position:'First position'}}
        </span>
        <span v-if="props.positionGuide" class="diagram-hand-position-detail">{{props.positionGuide.thumb?'Thumb':'Finger 1'}} · {{midiLabel(props.positionGuide.anchorMidi)}} · {{midiLabel(props.positionGuide.anchorStringMidi)}} string</span>
        <span v-else-if="props.violinPosition" class="diagram-hand-position-detail">{{props.violinPosition.stringName}} string<span v-if="props.violinPosition.finger!==0"> · Finger {{props.violinPosition.finger}}</span></span>
       </template>
       <template v-else>{{positionText}}</template>
      </span>
     <div v-if="props.learn||props.focus" class="diagram-string-row diagram-stop-header" aria-label="Semitones above open string">
      <span class="diagram-open-heading" :title="positionText">Open · 0</span>
      <span v-for="offset in displayedStops" :key="offset" :class="{'diagram-position-column':props.positionGuide?offset===props.positionGuide.firstFingerOffset:false}" :title="offset+' semitones above open string · '+positionText">{{offset}}<small v-if="props.positionGuide&&offset===props.positionGuide.firstFingerOffset" class="diagram-position-roman">{{positionRoman}}</small></span>
     </div>
     <div v-for="string in openStrings" :key="string.midi" class="diagram-string-row"
       :class="{'diagram-guided-string-row':Boolean(props.positionGuide)}">
       <span class="diagram-open-label" :class="{'is-sounding':isPlayingStringPitch(string.midi,string.midi),'is-measure-note':isPlannedStringPitch(string.midi,string.midi),'is-chord-tone':isTone(string.midi),'is-learn-target':isTarget(string.midi)&&(!props.positionGuide||isPlannedStringPitch(string.midi,string.midi))}"
         :title="'Open '+string.name+(props.positionGuide?' · '+stringAnchorLabel(string.midi):'')">
         <strong>{{string.name}}</strong><small v-if="props.positionGuide">{{stringAnchorLabel(string.midi)}}</small>
       </span>
       <span v-for="offset in displayedStops" :key="offset" class="diagram-string-stop"
         :class="{'is-chord-tone':isTone(string.midi+offset),'is-root':isRoot(string.midi+offset),
           'is-sounding':isPlayingStringPitch(string.midi,string.midi+offset),
           'is-measure-note':isPlannedStringPitch(string.midi,string.midi+offset),
           'is-learn-target':isTargetStop(string.midi,offset),
           'is-hand-region':inHandRegion(offset),
           'is-position-anchor':!!props.positionGuide&&string.midi===props.positionGuide.anchorStringMidi&&string.midi+offset===props.positionGuide.anchorMidi,
           'is-unplayed-chord-tone':shouldDimTone(string.midi+offset)}"
         :title="midiLabel(string.midi+offset)+(fingerFor(string.midi,string.midi+offset)!==null?' · suggested finger '+fingerFor(string.midi,string.midi+offset):'')">
         <template v-if="(props.learn&&isTargetStop(string.midi,offset))||(!props.learn&&isPlayingStringPitch(string.midi,string.midi+offset))">
          <svg class="diagram-target-fingerprint" viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false">
           <g stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
            <path d="M4 16a12 12 0 0 1 24 0c0 5-1 9-3 13"/>
            <path d="M7 23v-7a9 9 0 0 1 18 0c0 5-1 9-3 13"/>
            <path d="M10 27c1-4 1-7 1-11a5 5 0 0 1 10 0c0 6-1 10-3 13"/>
            <path d="M14 29c1-4 1-8 1-13a2 2 0 0 1 4 0c0 6-1 10-2 13"/>
           </g>
          </svg>
          <span class="diagram-target-finger-number" :aria-label="fingerFor(string.midi,string.midi+offset)!==null?'Suggested finger '+fingerFor(string.midi,string.midi+offset):midiLabel(string.midi+offset)">{{fingerFor(string.midi,string.midi+offset)??noteName(string.midi+offset)}}</span>
         </template>
         <span v-else-if="isTone(string.midi+offset)||isPlayingPitch(string.midi+offset)||isPlannedStringPitch(string.midi,string.midi+offset)||isTargetStop(string.midi,offset)">{{fingerFor(string.midi,string.midi+offset)??noteName(string.midi+offset)}}</span>
       </span>
     </div>
   </div>
   <div v-else-if="showPhysicalKeyboard" class="physical-bandoneon" role="group" aria-label="Physical bandoneon keyboard">
     <header class="physical-bellows-status">
       <strong class="physical-direction" :data-direction="physicalPitchDirection" :title="physicalDirectionTitle">{{physicalDirection}}</strong>
       <div class="physical-bellows-cues">
         <small v-if="props.bellowsFrame?.rearticulated?.length" title="Reverse and reattack held notes">Reattack</small>
         <small v-if="props.bellowsFrame?.capacityExceeded" title="Estimated travel limit exceeded" role="status">Travel limit</small>
       </div>
     </header>
     <div class="physical-hands">
      <section v-for="hand in physicalHands" :key="hand.hand">
       <svg v-if="hand.buttons.length" :viewBox="hand.viewBox" preserveAspectRatio="xMidYMid meet" role="img" :aria-label="hand.hand+' keyboard'">
        <text class="physical-hand-label" :x="hand.labelX" :y="hand.labelY" :text-anchor="hand.hand==='left'?'start':'end'" dominant-baseline="central" aria-hidden="true">{{hand.hand==='left'?'LH':'RH'}}</text>
        <g v-for="b in hand.buttons" :key="b.id">
         <title>{{b.id}} · pull {{midiLabel(b.pull)}} / push {{midiLabel(b.push)}}</title>
         <circle :cx="b.x" :cy="b.y" r=".46" :class="{'physical-active':physicalActiveIds.has(b.id)}"/>
         <text :x="b.x" :y="b.y" dominant-baseline="central" text-anchor="middle">{{midiLabel(b[physicalPitchDirection])}}</text>
        </g>
       </svg>
       <small v-else>{{hand.hand==='left'?'Left':'Right'}} · no buttons</small>
      </section>
     </div>
     <footer class="physical-footer">
       <div class="physical-harmony" role="group" :aria-label="(physicalCountIn?'Count-in':'Chord '+(chord||'none')+(nextChord&&nextChord!=='—'?', next '+nextChord:''))+', beat '+physicalBeat+' of '+currentBeats.length">
         <b :role="physicalCountIn?'status':undefined">{{physicalCountIn?'Count-in':chord||'—'}}</b>
         <span class="physical-beats" aria-hidden="true">{{physicalBeat}}/{{currentBeats.length}}</span>
         <span v-if="!physicalCountIn&&nextChord&&nextChord!=='—'" :title="'Next: '+nextChord" class="physical-next-chord">→ {{nextChord}}</span>
       </div>
       <span v-if="unmappedSoundingPitches.length" class="physical-unmapped" :title="livePitchesLabel" :aria-label="'Additional sounding pitches: '+livePitchesLabel">{{visibleUnmappedPitches.map(midiLabel).join(' · ')}}{{extraUnmappedCount?' +'+extraUnmappedCount:''}}</span>
       <BellowsOpeningMeter :opening="props.bellowsOpening"/>
     </footer>
   </div>
   <div v-else-if="props.learn&&family==='Bandoneon'" class="diagram-bandoneon-practice" role="group" aria-label="Bandoneon notes in the current measure">
     <div v-for="hand in (['left','right'] as const)" :key="hand" class="diagram-bandoneon-hand">
      <strong>{{hand==='left'?'Left hand':'Right hand'}}</strong>
      <div class="diagram-tone-pills">
       <span v-for="pitch in bandoneonHands?.[hand]" :key="pitch" class="diagram-tone-pill"
        :class="{'is-learn-target':hand===bandoneonTargetHand&&isTarget(pitch)}">{{midiLabel(pitch)}}</span>
       <span v-if="!bandoneonHands?.[hand].length" class="diagram-hand-rest">Rest</span>
      </div>
     </div>
     <small v-if="bandoneonHands?.inferred">Hand inferred from the layout and register when no staff is assigned</small>
   </div>
   <div v-else class="diagram-targets" :class="'diagram-family-'+family.toLowerCase()" aria-label="Concert-pitch chord tone targets">
     <div class="diagram-targets-graphic" aria-hidden="true">
       <template v-if="family==='Bandoneon'">
         <span class="diagram-bank">◉ ◉ ◉</span><span class="diagram-bellows">▥▥▥</span><span class="diagram-bank">◉ ◉ ◉</span>
       </template>
       <template v-else-if="family==='Trumpet'"><span>○　○　○</span></template>
       <template v-else-if="family==='Trombone'"><span>━━━━━━━━</span></template>
       <template v-else-if="family==='Flute'||family==='Clarinet'"><span>●—●—●—●—●</span></template>
       <template v-else><span>♪ ♫ ♪</span></template>
     </div>
     <div class="diagram-tone-pills"><span v-for="tone in tones" :key="tone" class="diagram-tone-pill"  :class="{'is-learn-target':props.targetPitch!==null&&props.targetPitch!==undefined&&props.targetPitch%12===tone,'is-root':tone===root,'is-sounding':isPlayingTone(tone),'is-unplayed-chord-tone':shouldDimClass(tone)}">{{noteName(tone)}}</span><span v-if="!tones.length">—</span></div>
   </div>
   <div v-if="!showPhysicalKeyboard&&unmappedSoundingPitches.length" class="diagram-live-pitches" :title="livePitchesLabel" :aria-label="'Additional sounding pitches: '+livePitchesLabel">
    <span v-for="pitch in visibleUnmappedPitches" :key="pitch" class="diagram-live-pitch">{{midiLabel(pitch)}}</span>
    <span v-if="extraUnmappedCount" class="diagram-live-pitch diagram-live-overflow">+{{extraUnmappedCount}}</span>
   </div>
   </div>
 </div>
</template>

<style scoped>
/* A shared board, with small fixed corner rails instead of a separate chord
 * panel. Live text and warning states cannot change the bank dimensions. */
.performance-instrument-diagram.is-physical-bandoneon,.performance-instrument-diagram.is-focus.is-physical-bandoneon{gap:0;margin:0;max-width:none;min-height:0}
.performance-instrument-diagram.is-physical-bandoneon>.diagram-physical-stage{display:flex;flex:1 1 auto;min-height:0}
.physical-bandoneon{display:grid;grid-template-rows:23px minmax(0,1fr) 20px;flex:1 1 auto;gap:3px;width:100%;min-width:0;min-height:0;padding:3px;border:1px solid #526f81;border-radius:9px;background:#1b303e;color:#e5eff5}
.is-focus .physical-bandoneon{grid-template-rows:28px minmax(0,1fr) 24px}
.physical-bellows-status,.physical-footer{display:flex;align-items:center;gap:5px;min-width:0;padding:0 3px}
.physical-direction{margin-right:auto;font-size:clamp(11px,1.2vw,16px);font-weight:800;color:#ffdfa9;line-height:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.physical-bellows-cues{display:flex;align-items:center;justify-content:flex-end;gap:4px;color:#ffe0ae;white-space:nowrap}
.physical-bellows-cues small{font-size:clamp(9px,.9vw,12px)}
.physical-harmony{display:flex;align-items:center;gap:5px;min-width:0;flex:1 1 auto;color:#c8d9e3;font-size:clamp(10px,1.1vw,15px);white-space:nowrap}
.physical-harmony b,.physical-next-chord,.physical-unmapped{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.physical-harmony b{color:#f6d49d}
.physical-beats{color:#aebfc9;font-variant-numeric:tabular-nums}
.physical-unmapped{max-width:44%;color:#9ee8d6;font-size:clamp(9px,.9vw,13px);text-align:right}
.physical-hands{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:4px;min-height:0;text-align:center}
.physical-hands section{min-height:0;min-width:0;background:#223744;border:1px solid #587283;border-radius:6px}
.physical-hands svg{display:block;width:100%;height:100%;min-height:0}
.physical-hands circle{fill:#3b5668;stroke:#8fa9b9;stroke-width:.025}
.physical-hands circle.physical-active{fill:#178f83;stroke:#ffe0ae;stroke-width:.075}
.physical-hands text{fill:#ecf3f7;font-size:.29px;font-weight:700;pointer-events:none}
.physical-hands .physical-hand-label{fill:#acc4d2;font-size:.27px;letter-spacing:.02px}
/* The Ensemble cards do not get the focused view's physical scale. Use
 * more of each key face for its pitch, without altering either bank's geometry. */
.is-physical-bandoneon:not(.is-focus) .physical-hands g>text{font-size:.38px;font-weight:750}
.is-physical-bandoneon:not(.is-focus) .physical-hands .physical-hand-label{font-size:.29px;font-weight:800}
@media(max-width:500px) and (min-height:650px) and (orientation:portrait){
 .instrument-focus-switch-area .is-focus .physical-hands{grid-template-columns:minmax(0,1fr)}
}
.performance-instrument-diagram{width:100%;min-width:0;display:flex;flex-direction:column;gap:8px;flex:1}
.diagram-harmony-pair{display:grid;grid-template-columns:1fr 1fr;gap:9px;min-width:0;align-items:start}
.diagram-harmony-pair>div{min-width:0;display:flex;flex-direction:column;gap:2px;text-align:left}
.diagram-harmony-pair small{font-size:10px;color:#b9cbd7;font-weight:700;text-transform:uppercase;letter-spacing:.02em}
.diagram-harmony-pair strong{font-size:clamp(22px,2.4vw,35px);line-height:1.08;font-weight:850;overflow-wrap:anywhere;color:#ffe0ae}
.diagram-chord-next strong{color:#e4eef6;font-size:clamp(19px,2vw,30px)}
.diagram-chord-next em{font-size:10px;font-style:normal;font-weight:650;color:#bed0de}
.diagram-piano{position:relative;min-height:94px;height:94px;border-radius:8px;overflow:hidden;border:1px solid #8c9eaf;margin-top:8px;background:#d9e0e7}
.diagram-white-keys{height:100%;display:grid;grid-template-columns:repeat(14,1fr)}
.diagram-white-key{position:relative;background:#ecf0ef;border-right:1px solid #6a7884;color:#1b3442;min-width:0}
.diagram-white-key:last-child{border-right:none}
.diagram-white-key.is-chord-tone{background:#f4d89c}
.diagram-white-key.is-root{background:#efb968}
.diagram-white-key>span{position:absolute;bottom:4px;left:0;right:0;font-size:10px;font-weight:800;text-align:center;white-space:nowrap}
.diagram-black-keys{position:absolute;inset:0;pointer-events:none}
.diagram-black-key{position:absolute;top:0;transform:translateX(-50%);width:4.4%;height:55%;background:#101b24;border:1px solid #536675;border-radius:0 0 4px 4px;display:flex;justify-content:center;align-items:flex-end;padding-bottom:5px;color:#fff;font-size:9px;font-weight:800}
.diagram-black-key.is-chord-tone{background:#ad7e40;border-color:#f3cf87;color:#fff}
.diagram-black-key.is-root{background:#e7aa52;color:#1b2731}
.diagram-fingerboard{display:grid;gap:5px;padding:6px;background:#1a2934;border:1px solid #495f72;border-radius:9px;min-height:120px}
.diagram-fingerboard-header{display:flex;justify-content:space-between;color:#a8bccb;font-size:10px;letter-spacing:.03em}
.diagram-string-row{display:grid;grid-template-columns:34px repeat(8,minmax(0,1fr));align-items:center;gap:3px;min-height:23px}
.diagram-open-label{font-size:11px;color:#dce8ef;font-weight:700}
.diagram-string-stop{height:18px;position:relative;display:flex;align-items:center;justify-content:center;min-width:0;border-radius:4px;border-top:2px solid #8092a1}
.diagram-string-stop:nth-child(2){border-left:2px solid #e4dfc9}
.diagram-string-stop.is-chord-tone{background:#c69c62;color:#17232f;border-top-color:#ffda9e}
.diagram-string-stop.is-root{background:#f1cd8f}
.diagram-string-stop span{font-weight:800;font-size:10px;white-space:nowrap}
.diagram-targets{min-height:116px;display:flex;flex-direction:column;justify-content:space-around;gap:8px;padding:8px;border-radius:9px;background:#1b2b37;border:1px solid #4b6373}
.diagram-targets-graphic{display:flex;align-items:center;justify-content:center;gap:10px;opacity:.55;color:#cbd6dd;font-size:14px;font-weight:650;white-space:nowrap}
.diagram-bellows{font-size:26px;letter-spacing:-5px}
.diagram-tone-pills{display:flex;justify-content:center;flex-wrap:wrap;gap:6px}
.diagram-tone-pill{display:inline-flex;min-width:35px;min-height:33px;padding:5px 8px;border-radius:50%;align-items:center;justify-content:center;color:#172731;background:#c6a371;font-weight:850;font-size:16px}
.diagram-tone-pill.is-root{background:#ffdb98}
.diagram-footer{margin-top:auto;display:flex;gap:2px;flex-direction:column;text-align:left;color:#a6bbcb;font-size:10px;line-height:1.2}
.diagram-next-tones{font-weight:650;color:#cedce5}
@media(max-width:900px){.diagram-harmony-pair strong{font-size:clamp(18px,2.3vw,27px)}.diagram-chord-next strong{font-size:clamp(16px,2vw,24px)}.diagram-white-key>span,.diagram-black-key{font-size:9px}.diagram-fingerboard{min-height:108px}.diagram-string-stop span{font-size:9px}}

/* Beat slots ARE the chord and count-in: one chord onset per measure or a
 * continuation dash. The active playback beat is the only bright slot. */
.diagram-measure-chords,.diagram-upcoming-measure{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:5px;width:100%;min-width:0}
.diagram-chord-beat,.diagram-next-chord-beat{display:flex;align-items:center;justify-content:center;min-width:0;white-space:nowrap;border-radius:7px;border:1px solid #617589;font-variant-numeric:tabular-nums}
.diagram-measure-chords{margin:0 0 1px}
.diagram-chord-beat{height:51px;background:#263846;color:#d6e4ed}
.diagram-chord-beat strong{font-weight:850;font-size:clamp(18px,2vw,30px);line-height:1;overflow:hidden;text-overflow:ellipsis}
.diagram-chord-beat.is-continuation{color:#718996}
.diagram-chord-beat.is-current-beat{background:#f1c587;color:#192731;border-color:#ffe3b5;box-shadow:inset 0 1px rgba(255,255,255,.35),0 0 0 1px #efc58b55}
.diagram-chord-beat.is-current-beat.is-continuation{color:#314353}
.diagram-upcoming-measure{margin:0 0 3px}
.diagram-next-chord-beat{height:33px;background:#1d2d39;border-color:#3a5061;color:#d2dfe9}
.diagram-next-chord-beat strong{font-size:clamp(14px,1.3vw,20px);font-weight:760;overflow:hidden;text-overflow:ellipsis}
.diagram-next-chord-beat.is-continuation{color:#617989}
.performance-instrument-diagram{gap:7px}
.diagram-piano{min-height:80px;height:80px;margin-top:2px}
.diagram-fingerboard{min-height:98px;padding:4px;gap:3px}
.diagram-string-row{min-height:18px}
.diagram-string-stop{height:17px}
.diagram-targets{min-height:83px;gap:5px;padding:6px}
.diagram-tone-pill{min-height:29px;min-width:29px;font-size:14px;padding:4px 6px}
.diagram-targets-graphic{font-size:13px}
@media(max-width:900px){
 .diagram-chord-beat{height:46px}
 .diagram-chord-beat strong{font-size:clamp(18px,2vw,25px)}
 .diagram-next-chord-beat{height:31px}
 .diagram-piano{min-height:77px;height:77px}
 .diagram-fingerboard{min-height:94px}
 .diagram-targets{min-height:78px}
}

/* Prevent changes in chord tone count or live notes from altering chart height.
 * All visual movement is confined to color/highlight changes inside a fixed box. */
.diagram-targets{height:94px;min-height:94px;max-height:94px;box-sizing:border-box;overflow:hidden}
.diagram-fingerboard{height:98px;min-height:98px;max-height:98px;box-sizing:border-box;overflow:hidden}
.diagram-piano{height:80px;min-height:80px;max-height:80px;box-sizing:border-box}
@media(max-width:900px){
 .diagram-targets{height:82px;min-height:82px;max-height:82px}
 .diagram-fingerboard{height:94px;min-height:94px;max-height:94px}
 .diagram-piano{height:77px;min-height:77px;max-height:77px}
}
/* Aqua means the note is actually sounding in this instrument, rather than
 * simply belonging to the theoretical chord. Unplayed chord tones are subdued
 * only for a sounding chord-role voicing. */
.diagram-white-key.is-unplayed-chord-tone:not(.is-sounding),
.diagram-black-key.is-unplayed-chord-tone:not(.is-sounding),
.diagram-string-stop.is-unplayed-chord-tone:not(.is-sounding),
.diagram-tone-pill.is-unplayed-chord-tone:not(.is-sounding){opacity:.28;filter:saturate(.35)}
.diagram-white-key.is-sounding,.diagram-black-key.is-sounding,
.diagram-string-stop.is-sounding,.diagram-tone-pill.is-sounding{
 background:#79e6d4;color:#132e32;border-color:#c6fff3;
 box-shadow:0 0 0 2px #8ffdeb88,0 0 12px #5deace80;
 z-index:2;
}
.diagram-white-key.is-sounding{border-color:#317f75}
.diagram-visual-stage{position:relative;isolation:isolate;min-width:0;flex:0 0 auto}
.diagram-live-pitches{
 position:absolute;z-index:10;right:4px;bottom:3px;max-width:calc(100% - 8px);
 display:flex;align-items:center;justify-content:flex-end;gap:3px;flex-wrap:nowrap;
 min-width:0;min-height:0;overflow:hidden;white-space:nowrap;pointer-events:none;
 background:#14232edb;padding:3px 4px;border-radius:7px;border:1px solid #67988f8c;
}
/* Abstract button and wind charts have no fixed displayed octave. Place their
 * live pitch badges above the chord targets, rather than covering the targets. */
.diagram-target-visual .diagram-live-pitches{top:2px;bottom:auto}
.diagram-live-overflow{font-size:10px;font-weight:800;color:#c6f6ed;background:#315550;border:1px solid #6bb9a5;border-radius:5px;padding:2px 5px}
.diagram-live-pitch{font-size:12px;font-weight:800;color:#17333b;background:#79e6d4;border:1px solid #b4fff3;border-radius:7px;padding:2px 7px;font-variant-numeric:tabular-nums}
@media(prefers-reduced-motion:reduce){
 .diagram-white-key.is-sounding,.diagram-black-key.is-sounding,
 .diagram-string-stop.is-sounding,.diagram-tone-pill.is-sounding{box-shadow:inset 0 0 0 2px #174940}
}

/* Violin positions are deliberate visual shifts within a fixed-size fingerboard,
 * not extra content rows. A stable measure-level reference is supplied by the
 * stage so note attacks never resize or reorder this instrument card. */
.diagram-fingerboard.diagram-violin-fingerboard{position:relative;padding-top:19px;gap:2px}
.diagram-violin-fingerboard .diagram-string-row{min-height:15px}
.diagram-violin-position{
 position:absolute;top:2px;left:5px;right:5px;height:15px;
 overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
 display:block;text-align:center;font-size:10px;line-height:15px;
 font-weight:800;letter-spacing:.01em;color:#ffdaa2;
}
@media(max-width:900px){
 .diagram-violin-position{font-size:9px}
 .diagram-fingerboard.diagram-violin-fingerboard{padding-top:17px;gap:1px}
}

/* Focused instrument scales its visual charts; the normal card stays fixed-height. */
.performance-instrument-diagram.is-focus{flex:1 1 auto;justify-content:center;gap:clamp(10px,2dvh,21px);max-width:1100px;margin:auto}
.performance-instrument-diagram.is-focus .diagram-chord-beat{height:clamp(50px,9dvh,102px)}
.performance-instrument-diagram.is-focus .diagram-chord-beat strong{font-size:clamp(20px,3.6vw,54px)}
.performance-instrument-diagram.is-focus .diagram-next-chord-beat{height:clamp(32px,6dvh,64px)}
.performance-instrument-diagram.is-focus .diagram-next-chord-beat strong{font-size:clamp(15px,2.6vw,33px)}
.performance-instrument-diagram.is-focus .diagram-fingerboard,
.performance-instrument-diagram.is-focus .diagram-fingerboard.diagram-violin-fingerboard{
 display:flex;flex-direction:column;justify-content:space-around;height:clamp(155px,35dvh,330px);
 min-height:155px;max-height:none;gap:clamp(3px,1dvh,10px);padding:clamp(10px,2vw,24px);
}
.performance-instrument-diagram.is-focus .diagram-fingerboard.diagram-violin-fingerboard{padding-top:clamp(34px,6dvh,50px)}
.performance-instrument-diagram.is-focus .diagram-violin-position{top:7px;left:10px;right:10px;height:28px;font-size:clamp(13px,1.8vw,20px);line-height:28px}
.performance-instrument-diagram.is-focus .diagram-string-row{flex:1 1 auto;min-height:0;grid-template-columns:clamp(40px,7vw,80px) repeat(8,minmax(0,1fr));gap:clamp(3px,.8vw,12px)}
.performance-instrument-diagram.is-focus .diagram-open-label{font-size:clamp(13px,1.5vw,22px)}
.performance-instrument-diagram.is-focus .diagram-string-stop{height:clamp(24px,5dvh,48px)}
.performance-instrument-diagram.is-focus .diagram-string-stop span{font-size:clamp(12px,1.6vw,23px)}
.performance-instrument-diagram.is-focus .diagram-piano{height:clamp(145px,35dvh,330px);min-height:145px;max-height:none;margin-top:4px}
.performance-instrument-diagram.is-focus .diagram-white-key>span{font-size:clamp(12px,1.6vw,22px)}
.performance-instrument-diagram.is-focus .diagram-black-key{font-size:clamp(11px,1.4vw,19px)}
.performance-instrument-diagram.is-focus .diagram-targets{height:clamp(145px,35dvh,330px);min-height:145px;max-height:none;gap:clamp(8px,2dvh,20px)}
.performance-instrument-diagram.is-focus .diagram-targets-graphic{font-size:clamp(18px,3vw,35px)}
.performance-instrument-diagram.is-focus .diagram-tone-pill{min-width:clamp(40px,5vw,75px);min-height:clamp(40px,5vw,75px);font-size:clamp(20px,2.3vw,32px)}
.performance-instrument-diagram.is-focus .diagram-live-pitch{font-size:clamp(13px,1.5vw,21px)}
@media(max-width:640px){
 .performance-instrument-diagram.is-focus{gap:7px}
 .performance-instrument-diagram.is-focus .diagram-fingerboard,
 .performance-instrument-diagram.is-focus .diagram-fingerboard.diagram-violin-fingerboard{height:clamp(150px,30dvh,260px)}
 .performance-instrument-diagram.is-focus .diagram-piano,
 .performance-instrument-diagram.is-focus .diagram-targets{height:clamp(145px,30dvh,260px)}
}

/* Position symbols and open-string/first-finger anchors fit fixed-height cards. */
.diagram-fingerboard.diagram-bass-fingerboard{position:relative;padding-top:19px;gap:2px}
.diagram-bass-fingerboard .diagram-string-row{min-height:15px}
.diagram-guided-string-row{grid-template-columns:70px repeat(8,minmax(0,1fr));gap:2px}
.diagram-guided-string-row .diagram-open-label{display:flex;align-items:center;gap:2px;min-width:0;white-space:nowrap;font-size:9px}
.diagram-guided-string-row .diagram-open-label strong{font-size:10px;font-weight:800;color:#e3eef4}
.diagram-guided-string-row .diagram-open-label small{font-size:9px;font-weight:700;color:#ffdda8;white-space:nowrap}
.diagram-guided-string-row .diagram-open-label.is-sounding strong{color:#79e6d4}
.diagram-guided-string-row .diagram-string-stop span{font-size:10px}
.diagram-guided-string-row .diagram-string-stop.is-measure-note{box-shadow:inset 0 0 0 1px #e6b778;color:#ffe7b9}
.diagram-guided-string-row .diagram-string-stop.is-measure-note span{font-weight:900}
.diagram-guided-string-row .diagram-string-stop.is-sounding{box-shadow:0 0 0 2px #8ffdeb88,0 0 12px #5deace80;color:#132e32}
.performance-instrument-diagram.is-focus .diagram-guided-string-row{
 grid-template-columns:clamp(95px,13vw,165px) repeat(8,minmax(0,1fr));gap:clamp(4px,.8vw,12px);
}
.performance-instrument-diagram.is-focus .diagram-guided-string-row .diagram-open-label{gap:7px}
.performance-instrument-diagram.is-focus .diagram-guided-string-row .diagram-open-label strong{font-size:clamp(15px,1.7vw,23px)}
.performance-instrument-diagram.is-focus .diagram-guided-string-row .diagram-open-label small{font-size:clamp(13px,1.5vw,21px)}
.performance-instrument-diagram.is-focus .diagram-guided-string-row .diagram-string-stop span{font-size:clamp(14px,1.7vw,24px)}
.performance-instrument-diagram.is-focus .diagram-fingerboard.diagram-bass-fingerboard{
 display:flex;flex-direction:column;justify-content:space-around;height:clamp(155px,35dvh,330px);
 min-height:155px;max-height:none;gap:clamp(3px,1dvh,10px);padding:clamp(34px,6dvh,50px) clamp(10px,2vw,24px) clamp(10px,2vw,24px);
}
@media(max-width:900px){
 .diagram-fingerboard.diagram-bass-fingerboard{padding-top:17px;gap:1px}
 .diagram-guided-string-row{grid-template-columns:68px repeat(8,minmax(0,1fr))}
 .diagram-guided-string-row .diagram-string-stop span{font-size:9px}
}

/* Adaptive compact piano: each hand independently covers its scored note span. */
.diagram-white-keys{grid-template-columns:repeat(var(--piano-white-count,14),minmax(0,1fr))}
.diagram-black-key{width:calc(65% / var(--piano-white-count,14))}
.diagram-piano .diagram-white-key.is-piano-measure.is-unplayed-chord-tone:not(.is-sounding),
.diagram-piano .diagram-black-key.is-piano-measure.is-unplayed-chord-tone:not(.is-sounding){opacity:1;filter:none}
.diagram-piano .diagram-white-key.is-piano-bass{background:#9ab9e4;color:#182c44;border-bottom:3px solid #4d80c5}
.diagram-piano .diagram-black-key.is-piano-bass{background:#648bc2;color:#fff;border-color:#93b9ed}
.diagram-piano .diagram-white-key.is-piano-upper{background:#f1cc89;color:#382715;border-bottom:3px solid #c69b4b}
.diagram-piano .diagram-black-key.is-piano-upper{background:#bd8e49;color:#fff;border-color:#f2c779}
.diagram-piano .diagram-white-key.is-piano-bass.is-sounding,.diagram-piano .diagram-black-key.is-piano-bass.is-sounding{
 background:#7eb7fa;color:#12263b;border-color:#cbe4ff;box-shadow:inset 0 0 0 2px #3669ac,0 0 0 2px #8cb6fa88;z-index:3
}
.diagram-piano .diagram-white-key.is-piano-upper.is-sounding,.diagram-piano .diagram-black-key.is-piano-upper.is-sounding{
 background:#ffe1a1;color:#2d2111;border-color:#fff0c1;box-shadow:inset 0 0 0 2px #bd8431,0 0 0 2px #f5d083aa;z-index:3
}
.diagram-piano .diagram-white-key>span{font-size:clamp(8px,.77vw,10px)}
.diagram-piano .diagram-black-key>span{font-size:8px}
.diagram-piano-hand-legend{
 position:absolute;z-index:4;bottom:2px;left:3px;display:flex;align-items:center;gap:3px;
 background:#192e3edc;border:1px solid #688395aa;border-radius:5px;padding:1px 4px;
 color:#f3f6fa;font-size:9px;font-weight:800;pointer-events:none;max-width:calc(100% - 6px);
 white-space:nowrap;overflow:hidden;text-overflow:ellipsis
}
.diagram-piano-hand-legend i{display:inline-block;width:7px;height:7px;flex:0 0 7px;border-radius:2px}
.diagram-piano-hand-bass{background:#9ab9e4}.diagram-piano-hand-upper{background:#f1cc89}
@media(max-width:900px){.diagram-piano-hand-legend{font-size:8px}.diagram-piano .diagram-white-key>span{font-size:8px}}

/* Each keyboard labels its own actual scored octave span. */
.diagram-piano-register-labels{position:absolute;z-index:5;top:2px;left:3px;right:3px;display:flex;justify-content:space-between;align-items:center;gap:4px;pointer-events:none}
.diagram-piano-register-labels>span{min-width:0;max-width:50%;padding:1px 4px;border-radius:4px;background:#1b2d3fdb;color:#fff1d8;border:1px solid #8192a3aa;font-size:9px;font-weight:800;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
@media(max-width:800px){.diagram-piano-register-labels>span{font-size:8px;padding:1px 2px}}

/* Both hands stay within the card. Individual registers widen only as needed
 * for the current measure, rather than silently hiding distant notes. */
.diagram-piano.diagram-piano-split{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;padding:2px;background:#213546;overflow:hidden}
.diagram-piano-register{position:relative;min-width:0;height:100%;overflow:hidden;border-radius:5px;background:#d9e0e7}
.diagram-piano-register-badge{position:absolute;z-index:5;top:2px;left:2px;max-width:calc(100% - 4px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#1b2d3fdf;color:#fff0d5;border:1px solid #8192a3aa;border-radius:4px;padding:1px 3px;font-size:clamp(7px,.7vw,9px);font-weight:800;pointer-events:none;font-variant-numeric:tabular-nums}
.diagram-piano-split .diagram-white-keys{grid-template-columns:repeat(var(--piano-white-count,12),minmax(0,1fr))}
.diagram-piano-split .diagram-black-key{width:calc(65% / var(--piano-white-count,12))}
.diagram-piano-split .diagram-piano-hand-legend{left:50%;transform:translateX(-50%);bottom:1px}
@media(max-width:700px){.diagram-piano.diagram-piano-split{gap:2px}.diagram-piano-register-badge{font-size:7px;padding:1px 2px}.diagram-piano-split .diagram-piano-hand-legend{font-size:7px}}

/* Amber means the expected Learn note, distinct from sounding-note aqua.
   For strings and keyboard keys, only the exact MIDI pitch is highlighted. */
.diagram-learn-target{display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;padding:5px 7px;background:#5b4324;border:2px solid #f8cd6f;border-radius:8px;color:#fff1ce;font-size:12px;font-weight:800}
.diagram-learn-target strong{font-size:23px;color:#fff}
.diagram-learn-target span{font-size:10px;font-weight:500}
.diagram-fingerboard .diagram-string-stop.is-learn-target,
.diagram-fingerboard .diagram-open-label.is-learn-target,
.diagram-piano .diagram-white-key.is-learn-target,
.diagram-piano .diagram-black-key.is-learn-target,
.diagram-tone-pill.is-learn-target{background:#ffd166!important;color:#201c13!important;border:2px solid #fff2a8!important;box-shadow:inset 0 0 0 2px #9a641b,0 0 0 3px #ffcf66,0 0 15px #ffcf6688!important;opacity:1!important;filter:none!important;z-index:9}
.diagram-fingerboard .diagram-open-label.is-learn-target strong{color:#2d2116}
.performance-instrument-diagram.is-focus.is-learn{gap:7px}
.diagram-bandoneon-practice{display:grid;gap:8px;padding:10px;border:1px solid #495f72;border-radius:9px;text-align:center}
.diagram-bandoneon-hand{display:grid;grid-template-columns:5.5rem minmax(0,1fr);align-items:center;gap:7px;text-align:left;min-height:38px}
.diagram-bandoneon-hand .diagram-tone-pills{justify-content:flex-start}
.diagram-hand-rest{color:#bacbd6}
.performance-instrument-diagram.is-focus .diagram-bandoneon-practice .diagram-tone-pill{min-width:0;min-height:36px;font-size:clamp(14px,2vw,22px)}
.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard{
 display:grid;grid-auto-rows:minmax(26px,auto);height:auto;min-height:0;max-height:none;
 padding:6px;gap:3px;align-content:start;
}
.performance-instrument-diagram.is-focus.is-learn .diagram-violin-position{
 position:static;height:auto;min-width:0;font-size:12px;line-height:26px;
}
.performance-instrument-diagram.is-focus.is-learn .diagram-string-row{grid-template-columns:clamp(27px,7vw,52px) repeat(8,minmax(0,1fr));gap:3px}
.performance-instrument-diagram.is-focus.is-learn .diagram-guided-string-row{grid-template-columns:clamp(60px,15vw,95px) repeat(8,minmax(0,1fr))}
.performance-instrument-diagram.is-focus.is-learn .diagram-string-stop,.is-learn .diagram-open-label{
 box-sizing:border-box;height:26px;display:flex;align-items:center;
}
.is-learn .diagram-open-label{padding-inline:2px;border:2px solid transparent;border-radius:4px}
.is-learn .diagram-string-stop.is-learn-target,.is-learn .diagram-open-label.is-learn-target{box-shadow:inset 0 0 0 1px #9a641b!important}
.performance-instrument-diagram.is-focus.is-learn .diagram-string-stop span{font-size:clamp(10px,1.8vw,16px);line-height:1}
@media(max-width:760px){.is-learn .diagram-chord-beat{height:28px!important}.is-learn .diagram-next-chord-beat{height:24px!important}.is-learn .diagram-learn-target{padding:3px 5px}.is-learn .diagram-learn-target strong{font-size:18px}.is-learn .diagram-learn-target span{display:none}}

/* Learn Diagram: the physical playing surface is the primary reference.
   Harmony stays available as a compact beat strip below the fingerboard. */
.performance-instrument-diagram.is-focus.is-learn:has(.diagram-fingerboard){
 justify-content:flex-start;gap:8px;max-width:1280px;
}
.performance-instrument-diagram.is-focus.is-learn:has(.diagram-fingerboard) .diagram-learn-target{
 order:0;justify-content:flex-start;padding:7px 12px;gap:10px;
}
.performance-instrument-diagram.is-focus.is-learn:has(.diagram-fingerboard) .diagram-visual-stage{order:1}
.performance-instrument-diagram.is-focus.is-learn:has(.diagram-fingerboard) .diagram-measure-chords{order:2}
.performance-instrument-diagram.is-focus.is-learn:has(.diagram-fingerboard) .diagram-upcoming-measure{order:3}
.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard.diagram-violin-fingerboard{
 padding:12px;gap:7px;grid-auto-rows:minmax(43px,auto);background:#152936;
}
.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard.diagram-violin-fingerboard .diagram-violin-position{
 line-height:24px;font-size:15px;text-align:left;padding-left:5px;
}
.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard.diagram-violin-fingerboard .diagram-string-row{min-height:43px;gap:6px}
.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard.diagram-violin-fingerboard .diagram-string-stop{
 height:37px;border-top-width:3px;
}
.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard.diagram-violin-fingerboard .diagram-open-label{height:37px}
.performance-instrument-diagram.is-focus.is-learn:has(.diagram-fingerboard) .diagram-chord-beat{height:43px}
.performance-instrument-diagram.is-focus.is-learn:has(.diagram-fingerboard) .diagram-chord-beat strong{font-size:clamp(17px,2vw,26px)}
.performance-instrument-diagram.is-focus.is-learn:has(.diagram-fingerboard) .diagram-next-chord-beat{height:29px}
.performance-instrument-diagram.is-focus.is-learn:has(.diagram-fingerboard) .diagram-next-chord-beat strong{font-size:clamp(13px,1.4vw,18px)}
@media(max-width:760px){
 .performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard.diagram-violin-fingerboard{
  padding:6px;gap:3px;grid-auto-rows:minmax(29px,auto)
 }
 .performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard.diagram-violin-fingerboard .diagram-string-row{min-height:29px;gap:3px}
 .performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard.diagram-violin-fingerboard .diagram-string-stop,
 .performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard.diagram-violin-fingerboard .diagram-open-label{height:26px}
}


.performance-instrument-diagram.is-learn .is-learn-target{position:relative}
.performance-instrument-diagram.is-learn .diagram-string-stop.is-learn-target,
.performance-instrument-diagram.is-learn .diagram-open-label.is-learn-target,
.performance-instrument-diagram.is-learn .diagram-white-key.is-learn-target,
.performance-instrument-diagram.is-learn .diagram-black-key.is-learn-target{
 background-image:linear-gradient(90deg,var(--feedback-color) 0 var(--feedback-fill),transparent var(--feedback-fill) 100%)!important;
 background-blend-mode:normal;
}
.performance-instrument-diagram.is-learn .is-learn-target{transition:background-image 80ms linear}

/* All columns share one geometry; the open string is a real cell, not a label
   taking up an extra hidden semitone. Number the stopped cells in Learn. */
.performance-instrument-diagram .diagram-fingerboard .diagram-string-row{
 grid-template-columns:var(--fingerboard-columns);
}
.diagram-fingerboard .diagram-open-label{
 display:flex;align-items:center;justify-content:center;gap:2px;min-width:0;
 border:1px solid #70899a;border-radius:5px;background:#263d4d;
 box-sizing:border-box;height:18px;text-align:center;
}
.diagram-fingerboard .diagram-open-label.is-sounding{background:#79e6d4;color:#132e32}
.diagram-fingerboard .diagram-open-label.is-sounding strong{color:#132e32}
.diagram-fingerboard .diagram-guided-string-row .diagram-open-label{flex-wrap:wrap;line-height:1}
.diagram-fingerboard .diagram-stop-header{
 color:#b8ccd9;text-align:center;font-size:11px;font-weight:700;min-height:18px;
}
.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard .diagram-stop-header{
 min-height:18px;line-height:18px;align-self:center;
}
.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard{
 grid-auto-rows:auto;
}
.performance-instrument-diagram.is-focus .diagram-fingerboard .diagram-open-label{
 height:clamp(24px,5dvh,48px);
}
.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard .diagram-open-label{height:26px}
.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard.diagram-violin-fingerboard .diagram-open-label{height:37px}
@media(max-width:760px){
 .performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard.diagram-violin-fingerboard .diagram-open-label{height:26px}
 .diagram-fingerboard .diagram-stop-header{font-size:10px}
}

/* Target cue preserves the fingering supplied by the current position guide. */
.performance-instrument-diagram.is-learn .diagram-fingerboard .diagram-string-stop.is-learn-target,
.performance-instrument-diagram.is-learn .diagram-fingerboard .diagram-open-label.is-learn-target{
 isolation:isolate;z-index:10;border-color:#fff!important;
 box-shadow:inset 0 0 0 1px #8b5519,0 0 0 2px #ffdf86,0 0 12px 3px #ffcf6699!important;
}
.performance-instrument-diagram.is-learn .diagram-fingerboard .is-learn-target::after{
 content:'';position:absolute;inset:-2px;border:2px solid #fff2b8;border-radius:inherit;
 pointer-events:none;animation:learn-finger-target-pulse 1.45s ease-out infinite;
}
.diagram-target-fingerprint{position:relative;flex:0 1 auto;width:min(48%,32px);height:90%;min-width:0;color:#70430d;opacity:.9;pointer-events:none;z-index:0}
.performance-instrument-diagram.is-learn .diagram-fingerboard .diagram-string-stop.is-learn-target{gap:1px;flex-wrap:nowrap;justify-content:center;container-type:inline-size}
.performance-instrument-diagram.is-learn .diagram-fingerboard .diagram-string-stop.is-learn-target>.diagram-target-finger-number{flex:0 0 auto;white-space:nowrap}
.performance-instrument-diagram.is-learn .diagram-fingerboard .diagram-string-stop.is-learn-target>.diagram-target-finger-number{
 position:relative;z-index:1;font-size:clamp(12px,45cqi,28px);font-weight:900;line-height:1;
 color:#21180d;text-shadow:0 0 2px #fff4ce,0 0 4px #fff4ce,0 0 5px #fff4ce;
}
.performance-instrument-diagram.is-learn .diagram-fingerboard .diagram-open-label.is-learn-target>strong{
 font-size:clamp(15px,2.4vw,27px);font-weight:900;line-height:1;
}
@keyframes learn-finger-target-pulse{
 0%,100%{transform:scale(1);opacity:.9}
 65%{transform:scale(1.12);opacity:.25}
}
@media(prefers-reduced-motion:reduce){
 .performance-instrument-diagram.is-learn .diagram-fingerboard .is-learn-target::after{animation:none}
}

/* A distinct, steady hand-position cue, subordinate to the amber active note. */
.performance-instrument-diagram.is-learn .diagram-fingerboard .diagram-violin-position{
 position:static;display:flex;align-items:center;justify-content:flex-start;flex-wrap:wrap;gap:2px 10px;
 height:auto;min-height:30px;padding:3px 8px;box-sizing:border-box;
 border:1px solid #83c6e7;border-left:4px solid #83c6e7;border-radius:6px;
 background:#23465b;color:#e2f6ff;white-space:normal;text-align:left;line-height:1.2;
}
.diagram-hand-position-main{font-size:clamp(17px,2.2vw,26px);font-weight:900;color:#fff;animation:learn-position-arrival .65s ease-out}
.diagram-hand-position-detail{font-size:clamp(11px,1.3vw,16px);font-weight:700;color:#c5e9fb}
.performance-instrument-diagram.is-learn .diagram-fingerboard .diagram-string-stop.is-position-anchor:not(.is-learn-target){
 outline:2px solid #83c6e7;outline-offset:-2px;background-color:#24495e;color:#e2f6ff;opacity:1;
}
@keyframes learn-position-arrival{from{opacity:.45;transform:translateX(-3px)}to{opacity:1;transform:translateX(0)}}
@media(prefers-reduced-motion:reduce){.diagram-hand-position-main{animation:none}}

/* Geometric semitone spacing on the violin; position anchor shares the header. */
.performance-instrument-diagram.is-learn .diagram-violin-fingerboard .diagram-string-row{grid-template-columns:var(--fingerboard-columns)}
.performance-instrument-diagram.is-learn .diagram-stop-header .diagram-position-column{color:#e2f6ff;background:#23465b;border-radius:4px;box-shadow:inset 0 -2px #83c6e7}
.diagram-position-column small{display:block;font-size:10px;line-height:1.1}
.performance-instrument-diagram.is-learn .diagram-fingerboard .diagram-string-stop:not(.is-learn-target):not(.is-position-anchor):not(.is-sounding){filter:saturate(.55);opacity:.62}
:global(.learn-display-overlay) .performance-instrument-diagram.is-learn .diagram-fingerboard .diagram-string-stop:not(.is-learn-target):not(.is-position-anchor):not(.is-sounding){filter:none;opacity:1}
</style>

<style scoped>
/* Shared performance geometry and visual priority. No practice pulse during playback. */
.performance-instrument-diagram:not(.is-learn) .diagram-violin-fingerboard .diagram-string-row{grid-template-columns:var(--fingerboard-columns)}
.performance-instrument-diagram:not(.is-learn) .diagram-fingerboard .diagram-string-stop:not(.is-sounding):not(.is-position-anchor):not(.is-measure-note){opacity:.55;filter:saturate(.65)}
.performance-instrument-diagram:not(.is-learn) .diagram-fingerboard .diagram-string-stop:not(.is-chord-tone):not(.is-sounding):not(.is-position-anchor):not(.is-measure-note){border-top-color:#506675}
.performance-instrument-diagram:not(.is-learn) .diagram-fingerboard .diagram-string-stop.is-position-anchor:not(.is-sounding){outline:1px solid #83c6e7;outline-offset:-1px;background:#24495e;color:#e2f6ff}
.performance-instrument-diagram:not(.is-learn) .diagram-stop-header .diagram-position-column{background:#23465b;color:#e2f6ff;border-radius:3px}
.performance-instrument-diagram:not(.is-learn) .diagram-string-stop.is-sounding{gap:1px;container-type:inline-size;z-index:2;opacity:1;filter:none;box-shadow:inset 0 0 0 1px #e0fff7,0 0 6px #5deace80}
.performance-instrument-diagram:not(.is-learn) .diagram-string-stop.is-sounding .diagram-target-fingerprint{color:#174940;width:min(42%,26px)}
.performance-instrument-diagram:not(.is-learn) .diagram-string-stop.is-sounding .diagram-target-finger-number{font-size:clamp(9px,43cqi,24px);font-weight:900;color:#132e32;line-height:1}
.performance-instrument-diagram.is-focus:not(.is-learn) .diagram-fingerboard.diagram-has-guide{padding-top:clamp(6px,1vw,16px)}
.performance-instrument-diagram.is-focus:not(.is-learn) .diagram-stop-header{flex:0 0 auto;min-height:20px;font-size:12px;text-align:center;color:#b8ccd9}
.performance-instrument-diagram.is-focus:not(.is-learn) .diagram-stop-header small{font-size:10px}
</style>

<style scoped>
/* Separate the written part from harmonic reference notes, even when both
   share the same pitch. Active practice/playback and anchors take precedence. */
.performance-instrument-diagram .diagram-fingerboard .diagram-string-stop.is-chord-tone:not(.is-measure-note):not(.is-sounding):not(.is-learn-target):not(.is-position-anchor){
 background:transparent;color:#c3a77e;border-top-color:#88765c;box-shadow:inset 0 0 0 1px #88765c;opacity:.78;filter:none;
}
.performance-instrument-diagram .diagram-fingerboard .diagram-string-stop.is-measure-note:not(.is-sounding):not(.is-learn-target):not(.is-position-anchor),
.performance-instrument-diagram .diagram-fingerboard .diagram-open-label.is-measure-note:not(.is-sounding):not(.is-learn-target){
 background:#d9ad67;color:#202b33;border-color:#f1cf95;box-shadow:inset 0 0 0 1px #f1cf95;opacity:1;filter:none;
}
.performance-instrument-diagram .diagram-fingerboard .diagram-open-label.is-measure-note:not(.is-sounding):not(.is-learn-target) strong{color:#202b33}
.performance-instrument-diagram .diagram-fingerboard .diagram-open-label.is-chord-tone:not(.is-measure-note):not(.is-sounding):not(.is-learn-target){box-shadow:inset 0 0 0 1px #88765c}
:global(.learn-display-overlay) .performance-instrument-diagram .diagram-fingerboard .diagram-string-stop.is-chord-tone:not(.is-measure-note):not(.is-sounding):not(.is-learn-target):not(.is-position-anchor){color:#52452f;border-top-color:#88765c}
</style>

<style scoped>
/* Stable column count and a directional slide; open strings remain stationary. */
.performance-instrument-diagram.is-learn .diagram-fingerboard{overflow:hidden}
.performance-instrument-diagram.is-learn .diagram-string-row>.diagram-string-stop,
.performance-instrument-diagram.is-learn .diagram-stop-header>span:not(.diagram-open-heading){
 transform:translateX(var(--board-shift,0%));transition:transform var(--board-shift-duration,0ms) cubic-bezier(.2,.7,.25,1);
}
.performance-instrument-diagram.is-learn .diagram-stop-header .diagram-position-column{position:relative;display:flex;align-items:center;justify-content:center;gap:3px;white-space:nowrap;overflow:visible;z-index:2}
.performance-instrument-diagram.is-learn .diagram-stop-header .diagram-position-roman{font-size:clamp(14px,2.2vw,24px);font-weight:900;line-height:1;color:#fff;display:inline-block}
@media(prefers-reduced-motion:reduce){
 .performance-instrument-diagram.is-learn .diagram-string-row>.diagram-string-stop,.performance-instrument-diagram.is-learn .diagram-stop-header>span{transform:none!important;transition:none!important}
}
</style>

<style scoped>
/* Hand coverage is independent of chord and active-note colour. */
.performance-instrument-diagram .diagram-fingerboard .diagram-string-stop.is-hand-region:not(.is-sounding):not(.is-learn-target):not(.is-measure-note):not(.is-position-anchor){background-color:#83c6e733;box-shadow:inset 0 0 0 1px #83c6e74d;opacity:1;filter:none;transition:background-color 180ms ease,box-shadow 180ms ease,transform var(--board-shift-duration,0ms) cubic-bezier(.2,.7,.25,1)}
@media(prefers-reduced-motion:reduce){.performance-instrument-diagram .diagram-fingerboard .diagram-string-stop.is-hand-region{transition:none!important}}
</style>
