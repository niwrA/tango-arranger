<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,watch} from 'vue';
import AppIcon from '../../AppIcon.vue';
import BandoneonCaptureKeyboard from '../../BandoneonCaptureKeyboard.vue';
import {bandoneonChordShapes} from '../../bandoneonChordShapes';
import {midiName} from '../../music';
import {resolveSmartHarmony,type SmartHarmony} from '../../smartHarmony';
import {isPlayableKeyActivation} from '../../playableKeyActivation';
import {DEFAULT_BELLOWS_CAPACITY,type BandoneonButton,type BellowsDirection,type PhysicalBandoneonLayout} from '../../bandoneonLayout';
import type {InstrumentPracticeCue} from '../../interactiveInstrument';
import type {RecordSurfaceAttack,RecordSurfaceRelease} from '../../recordInstrumentEvents';

const props=defineProps<{layout:PhysicalBandoneonLayout;transpose:number;chords?:readonly SmartHarmony[];currentChord?:string;disabled?:boolean;practice?:InstrumentPracticeCue;initialDirection?:BellowsDirection;projectTempo?:number}>();
const emit=defineEmits<{attack:[event:RecordSurfaceAttack];release:[event:RecordSurfaceRelease];expression:[pressure:number,at:number]}>();
const attackOptions=[
 ['normal','Natural','Natural','bellows-natural'],['short','Short tap','Short tap · staccato','bellows-short'],['knee','Knee bounce','Knee bounce · marcato','bellows-knee'],
 ['arrastre','Arrastre','Arrastre · lead-in','bellows-arrastre'],['shake','Shake','Bellows shake','bellows-shake'],
] as const;
const attackStyle=ref<typeof attackOptions[number][0]>('normal');
const direction=ref<BellowsDirection>(props.initialDirection??'pull'),pressure=ref(1);
let manualPressure=1;
const rearticulate=ref(false);
const mode=ref<'buttons'|'chords'|'notes'>('buttons');
const voicingCount=ref(5),arp=ref<'off'|'up'|'down'>('off'),spread=ref(45),velocity=ref(92),octave=ref(4);
const autoDirection=ref(false),doubleOctave=ref(false);
const manualSymbol=ref('');
const smooth=ref(true),previous=ref<number[]>([]);
let nextPrevious:number[]|undefined;
const sweepEnabled=ref(true);
const rhythm=ref<'off'|'four'|'two'|'syncopated'|'tremolo'>('off'),bpm=ref(120),manualTempo=ref(false);
const effectiveTempo=computed(()=>Math.max(40,Math.min(240,Number(manualTempo.value?bpm.value:props.projectTempo)||120)));
const ornament=ref<'off'|'upper'|'lower'|'mordent'>('off');
const rhythmTimers=new Map<number,ReturnType<typeof setTimeout>>();
const sweepContacts=new Map<number,{key:string;hand:string;x:number;y:number;at:number}>();
const expressionPreset=ref<'steady'|'crescendo'|'diminuendo'|'swell'>('steady');
const capacity=computed(()=>props.layout.bellowsCapacity??DEFAULT_BELLOWS_CAPACITY);
const extension=ref(capacity.value.initialExtension),capacityExceeded=ref(false);
let airAt=0,expressionAt=0,expressionStart=1;
function advanceAir(at:number){
 if(airAt&&sounding.size){
  const raw=extension.value+(direction.value==='pull'?1:-1)*Math.max(0,at-airAt)/1000*sounding.size*pressure.value/capacity.value.capacitySeconds;
  capacityExceeded.value=raw>1||raw<0;extension.value=Math.max(0,Math.min(1,raw));
 }
 airAt=Math.max(airAt,at);
}
let clock:ReturnType<typeof setInterval>|undefined;
function tick(){
 const at=performance.now();advanceAir(at);
 if(mode.value==='buttons'||!sounding.size||expressionPreset.value==='steady')return;
 const t=Math.min(1,(at-expressionAt)/900);
 const delta=expressionPreset.value==='crescendo'?.5*t:expressionPreset.value==='diminuendo'?-.5*t:.5*Math.sin(Math.PI*t);
 const p=Math.max(.35,Math.min(1.5,expressionStart+delta));
 if(Math.abs(p-pressure.value)>.008){pressure.value=p;emit('expression',p,at);}
}
function voiceDistance(notes:readonly BandoneonButton[],dir:BellowsDirection){
 if(!previous.value.length||!notes.length)return 0;
 const pitches=notes.map(b=>b[dir]);
 return pitches.reduce((sum,p)=>sum+Math.min(...previous.value.map(q=>Math.abs(p-q))),0)/Math.max(1,pitches.length)
 +previous.value.reduce((sum,p)=>sum+Math.min(...pitches.map(q=>Math.abs(p-q))),0)/previous.value.length;
}

const pending=new Map<number,ReturnType<typeof setTimeout>[]>();
const valid=(b:BandoneonButton,dir=direction.value)=>b[dir]-props.transpose>=0&&b[dir]-props.transpose<=127;
const noteBanks=computed(()=>(['left','right'] as const).map(hand=>{
 const notes=new Map<number,BandoneonButton>();
 for(const b of props.layout.buttons)if(b.hand===hand&&valid(b)&&Math.floor(b[direction.value]/12)-1===octave.value+(hand==='left'?-1:0))notes.set(b[direction.value],b);
 return {hand,notes:[...notes.values()].sort((a,b)=>a[direction.value]-b[direction.value])};
}));
const physicalVoicings=computed(()=>palette.value.map(chord=>({chord,
 pull:bandoneonChordShapes(props.layout,'pull',chord),push:bandoneonChordShapes(props.layout,'push',chord)})));
const strips=computed(()=>physicalVoicings.value.map(voicings=>{
 const {chord}=voicings;
 const alternate=direction.value==='pull'?'push':'pull';
 const current=voicings[direction.value];
 const dir=autoDirection.value&&!current[0].complete?alternate:direction.value;
 const shapes=voicings[dir].filter(s=>s.complete);
 const unique=new Map<string,BandoneonButton[]>();
 for(const s of shapes){const key=s.reeds.map(b=>b[dir]).sort((a,b)=>a-b).join(',');if(!unique.has(key)&&s.reeds.every(b=>valid(b,dir)))unique.set(key,s.reeds);}
 const basses=props.layout.buttons.filter(b=>b.hand==='left'&&valid(b,dir)&&b[dir]%12===(chord.bass??chord.pitchClasses[0])).sort((a,b)=>a[dir]-b[dir]);
 return {chord,dir,reduced:shapes[0]?.reduced,voices:[...unique.values()].map((notes,i)=>({notes,cost:i*.12+(smooth.value?voiceDistance(notes,dir):0)})).sort((a,b)=>a.cost-b.cost).slice(0,voicingCount.value).map(v=>v.notes),basses:basses.filter((b,i)=>!i||b[dir]!==basses[i-1][dir])};
}));
const heldGroups=ref(0);
const canReverse=computed(()=>rearticulate.value&&!props.practice&&!heldGroups.value);
const palette=computed(()=>{const base=[...(props.chords??[])];const custom=manualSymbol.value.trim()?resolveSmartHarmony(manualSymbol.value.trim(),4,0,'C',0):undefined;return custom&&!base.some(c=>c.symbol===custom.symbol)?[custom,...base]:base;});

// A physical reed has one sounding attack, even when both its key and a
// chord shortcut hold it. Each contact releases only its own share.
const pointers=new Map<number,{buttons:readonly BandoneonButton[];group:boolean}>();
const sounding=new Map<string,{id:string;button:BandoneonButton;contacts:number}>();
const held=ref<string[]>([]);
const inputPressure=computed(()=>Math.round(100*pressure.value));
let sequence=0;
function update(){
 if(!pointers.size){
  if(nextPrevious){previous.value=nextPrevious;nextPrevious=undefined;}
  pressure.value=manualPressure;
 }
 held.value=[...sounding.keys()];
 heldGroups.value=[...pointers.values()].filter(contact=>contact.group).length;
}
function stamp(event:Event){
 const now=performance.now(),time=event.timeStamp;
 return Number.isFinite(time)&&time>0&&time<=now?time:now;
}
function setDirection(next:BellowsDirection){
 if(props.disabled||next===direction.value||pointers.size&&!canReverse.value)return;
 const at=performance.now();advanceAir(at);
 // Every old sounding reed ends before any new reed starts, all on a
 // shared timestamp. Captured pointer ownership follows the new attack ID.
 for(const key of sounding.values())emit('release',{id:key.id,at});
 direction.value=next;
 for(const key of sounding.values()){
  key.id='bellows:'+ ++sequence;
  emit('attack',action(key.id,at,key.button));
 }
}
function action(id:string,at:number,button:BandoneonButton):RecordSurfaceAttack{
 return {id,at,physicalKey:button.id,pitch:button[direction.value],velocity:mode.value==='buttons'?(attackStyle.value==='short'?98:92):velocity.value,
  ...(attackStyle.value==='shake'?{bellowsShake:7}:attackStyle.value!=='normal'?{bellowsAttack:attackStyle.value}:{}),
  staffOverride:button.hand==='right'?1:2,bandoneonButtonId:button.id,bellowsDirection:direction.value,bellowsPressure:pressure.value};
}
function hold(event:PointerEvent,buttons:readonly BandoneonButton[],group:boolean,at=stamp(event),capture=true){
 if(props.disabled||(capture&&event.button!==0)||!buttons.length||buttons.some(b=>!valid(b))||pointers.has(event.pointerId))return;
 advanceAir(at);
 if(!pointers.size){pressure.value=manualPressure;expressionAt=at;expressionStart=manualPressure;}
 pointers.set(event.pointerId,{buttons:[],group});
 if(capture)try{(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);}catch{/* Pointer already released. */}
 const ordered=group&&arp.value!=='off'?[...buttons].sort((a,b)=>(a[direction.value]-b[direction.value])*(arp.value==='up'?1:-1)):buttons;
 const timers:ReturnType<typeof setTimeout>[]=[];
 pending.set(event.pointerId,timers);
 function start(button:BandoneonButton,time:number){
  const contact=pointers.get(event.pointerId);if(!contact)return;
  contact.buttons=[...contact.buttons,button];
  advanceAir(time);
  const key=sounding.get(button.id);
  if(key){key.contacts++;return;}
  const id='bellows:'+ ++sequence;
  sounding.set(button.id,{id,button,contacts:1});
  emit('attack',action(id,time,button));update();
 }
 const pointer=event.pointerId;
 function stopNotes(time:number){
  const contact=pointers.get(pointer);if(!contact)return;
  advanceAir(time);
  for(const button of contact.buttons){const key=sounding.get(button.id);if(!key||--key.contacts>0)continue;sounding.delete(button.id);emit('release',{id:key.id,at:time});}
  contact.buttons=[];update();
 }
 function play(time:number){
  ordered.forEach((button,i)=>{if(group&&arp.value!=='off'&&i)timers.push(setTimeout(()=>start(button,performance.now()),i*spread.value));else start(button,time);});
 }
 if(group&&mode.value!=='buttons'&&rhythm.value!=='off'){
  const beat=60000/effectiveTempo.value,pattern=rhythm.value==='four'?[1]:rhythm.value==='two'?[2]:rhythm.value==='syncopated'?[1.5,.5,1,1]:[.25];
  let step=0;
  function pulse(time:number){
   if(!pointers.has(pointer))return;
   const interval=beat*pattern[step++%pattern.length];
   play(time);
   rhythmTimers.set(pointer,setTimeout(()=>{for(const timer of timers)clearTimeout(timer);timers.length=0;stopNotes(performance.now());
    rhythmTimers.set(pointer,setTimeout(()=>pulse(performance.now()),interval*.4));
   },interval*.6));
  }
  pulse(at);
 }else if(!group&&mode.value!=='buttons'&&ornament.value!=='off'&&buttons.length===1){
  const primary=buttons[0],offset=ornament.value==='upper'?1:-1;
  const grace=props.layout.buttons.find(b=>b.hand===primary.hand&&valid(b)&&b[direction.value]===primary[direction.value]+offset);
  if(!grace)play(at);
  else if(ornament.value==='mordent'){
   start(primary,at);timers.push(setTimeout(()=>{stopNotes(performance.now());start(grace,performance.now());},55),setTimeout(()=>{stopNotes(performance.now());start(primary,performance.now());},110));
  }else{start(grace,at);timers.push(setTimeout(()=>{stopNotes(performance.now());start(primary,performance.now());},65));}
 }else play(at);
 update();
}
function noteGroup(button:BandoneonButton){const other=mode.value!=='buttons'&&doubleOctave.value?props.layout.buttons.find(b=>b.hand===button.hand&&valid(b)&&b[direction.value]===button[direction.value]+12):undefined;return other?[button,other]:[button];}
function down(event:PointerEvent,button:BandoneonButton){hold(event,noteGroup(button),false);}
function up(event:PointerEvent){sweepContacts.delete(event.pointerId);releasePointer(event.pointerId,stamp(event),event.type!=='pointerup');}
function releasePointer(pointer:number,at:number,cancelled=false,keepVoicings=false){
 const repeat=rhythmTimers.get(pointer);if(repeat!==undefined)clearTimeout(repeat);rhythmTimers.delete(pointer);
 for(const timer of pending.get(pointer)??[])clearTimeout(timer);pending.delete(pointer);
 const contact=pointers.get(pointer);
 if(!contact)return;
 advanceAir(at);pointers.delete(pointer);
 for(const button of contact.buttons){
  const key=sounding.get(button.id);
  if(!key||--key.contacts>0)continue;
  sounding.delete(button.id);
  emit('release',{id:key.id,at,cancelled});
 }
 if(!keepVoicings)update();
}
function tap(event:MouseEvent,button:BandoneonButton){
 if(props.disabled)return;
 const at=stamp(event),id='bellows-tap:'+ ++sequence;
 emit('attack',action(id,at,button));
 emit('release',{id,at});
}

function groupDown(event:PointerEvent,buttons:readonly BandoneonButton[],dir=direction.value){if(dir!==direction.value){if(pointers.size)return;setDirection(dir);}hold(event,buttons,true);if(pointers.has(event.pointerId)){if(buttons.every(b=>b.hand==='right'))nextPrevious=buttons.map(b=>b[dir]);const target=event.currentTarget as HTMLElement;if(target.dataset.sweep)sweepContacts.set(event.pointerId,{key:target.dataset.sweep,hand:buttons[0].hand,x:event.clientX,y:event.clientY,at:stamp(event)});}}
function groupTap(event:MouseEvent,buttons:readonly BandoneonButton[],dir=direction.value){
 if(props.disabled||!isPlayableKeyActivation(event))return;
 if(dir!==direction.value){if(pointers.size)return;setDirection(dir);}
 for(const button of buttons)if(!held.value.includes(button.id))tap(event,button);
}
function sweep(event:PointerEvent){
 const active=sweepContacts.get(event.pointerId);if(!active||!sweepEnabled.value)return;
 const x=event.clientX,y=event.clientY,at=stamp(event),rail=event.currentTarget as HTMLElement;
 const viewport=rail.getBoundingClientRect();
 const crossed=Array.from(rail.querySelectorAll<HTMLButtonElement>('[data-sweep]')).flatMap(target=>{
  if(target.disabled)return [];
  const key=target.dataset.sweep!,[symbol,kind,index]=key.split('|'),strip=strips.value.find(s=>s.chord.symbol===symbol);
  if(!strip||strip.dir!==direction.value)return [];
  const notes=kind==='v'?strip.voices[Number(index)]:[strip.basses[Number(index)]];
  if(!notes?.length||notes.some(b=>!b||b.hand!==active.hand))return [];
  const r=target.getBoundingClientRect();
  let first=0,last=1;
  for(const [a,d,min,max] of [[active.x,x-active.x,Math.max(0,viewport.left,r.left),Math.min(window.innerWidth,viewport.right,r.right)],[active.y,y-active.y,Math.max(0,viewport.top,r.top),Math.min(window.innerHeight,viewport.bottom,r.bottom)]]){
   if(min>=max)return [];
   if(!d){if(a<min||a>max)return [];continue;}
   const l=(min-a)/d,h=(max-a)/d;first=Math.max(first,Math.min(l,h));last=Math.min(last,Math.max(l,h));if(first>=last)return [];
  }
  return [{key,notes,t:first}];
 }).sort((a,b)=>a.t-b.t);
 for(const hit of crossed){
  if(hit.key===active.key)continue;
  const time=active.at+Math.max(0,at-active.at)*hit.t;
  releasePointer(event.pointerId,time,false,true);
  hold(event,hit.notes,true,time,false);
  if(active.hand==='right')nextPrevious=hit.notes.map(b=>b[direction.value]);
  active.key=hit.key;
 }
 active.x=x;active.y=y;active.at=at;
}
function setPressure(event:Event){
 const p=Number((event.target as HTMLInputElement).value);
 if(Number.isFinite(p)&&p>=.35&&p<=1.5){advanceAir(stamp(event));manualPressure=p;pressure.value=p;expressionStart=p;expressionAt=stamp(event);emit('expression',p,stamp(event));}
}
function endGestures(cancelled:boolean){
 const at=performance.now();
 for(const {id} of sounding.values())emit('release',{id,at,cancelled});
 for(const timer of rhythmTimers.values())clearTimeout(timer);rhythmTimers.clear();
 for(const timers of pending.values())for(const timer of timers)clearTimeout(timer);pending.clear();
 advanceAir(at);pointers.clear();sounding.clear();sweepContacts.clear();update();
}
function cancelGestures(){endGestures(true);}
function finishGestures(){endGestures(false);}
watch(()=>props.practice,cue=>{if(cue){cancelGestures();mode.value='buttons';}});
watch(()=>props.disabled,blocked=>{if(blocked)cancelGestures();});
watch(()=>props.layout,()=>{cancelGestures();extension.value=capacity.value.initialExtension;capacityExceeded.value=false;previous.value=[];});
const pageHidden=()=>{if(document.hidden)cancelGestures();};
onMounted(()=>{clock=setInterval(tick,40);window.addEventListener('pointerup',up,true);window.addEventListener('pointercancel',up,true);window.addEventListener('pagehide',cancelGestures);window.addEventListener('blur',cancelGestures);window.addEventListener('orientationchange',cancelGestures);document.addEventListener('visibilitychange',pageHidden);});
onBeforeUnmount(()=>{if(clock!==undefined)clearInterval(clock);window.removeEventListener('pointerup',up,true);window.removeEventListener('pointercancel',up,true);window.removeEventListener('pagehide',cancelGestures);window.removeEventListener('blur',cancelGestures);window.removeEventListener('orientationchange',cancelGestures);document.removeEventListener('visibilitychange',pageHidden);cancelGestures();});
defineExpose({cancelGestures,finishGestures});
</script>
<template>
 <section class="focus-bandoneon" role="region" aria-label="Expressive bandoneon recording">
  <div v-if="!practice" class="bandoneon-view-switch" role="group" aria-label="Bandoneon view">
   <button type="button" class="secondary" :aria-pressed="mode==='buttons'" :disabled="disabled||held.length>0||heldGroups>0" @click="mode='buttons'">Physical</button>
   <button type="button" class="secondary" :aria-pressed="mode==='notes'" :disabled="disabled||held.length>0||heldGroups>0" @click="mode='notes'">Notes</button>
   <button type="button" class="secondary" :aria-pressed="mode==='chords'" :disabled="disabled||held.length>0||heldGroups>0" @click="mode='chords'">Chords</button>
  </div>
  <div v-if="mode!=='buttons'" class="smart-bandoneon">
   <div class="bandoneon-view-switch">
    <button v-for="dir in (['pull','push'] as const)" :key="dir" type="button" class="secondary" :aria-pressed="direction===dir&&!autoDirection" :disabled="disabled||held.length>0||heldGroups>0" @click="autoDirection=false;setDirection(dir)">{{dir==='push'?'Push · Close':'Pull · Open'}}</button>
    <button type="button" class="secondary" :aria-pressed="autoDirection" :disabled="disabled||held.length>0||heldGroups>0" @click="autoDirection=!autoDirection">Auto (chords)</button>
    <label>Pressure <input type="range" aria-label="Bellows pressure" min=".35" max="1.5" step=".01" :value="pressure" :disabled="disabled" @input="setPressure"/> {{inputPressure}}%</label>
    <label>Expression <select aria-label="Bandoneon expression preset" v-model="expressionPreset"><option value="steady">Manual</option><option value="crescendo">Crescendo</option><option value="diminuendo">Diminuendo</option><option value="swell">Swell</option></select></label>
    <label>Velocity <input type="range" min="1" max="127" v-model.number="velocity"/></label>
    <label>Articulation <select v-model="attackStyle" :disabled="disabled||held.length>0||heldGroups>0"><option v-for="[id,_,label] in attackOptions" :key="id" :value="id">{{label}}</option></select></label>
    <label>Rhythm <select aria-label="Bandoneon rhythm" v-model="rhythm" :disabled="held.length>0||heldGroups>0"><option value="off">Manual</option><option value="four">Marcato en cuatro</option><option value="two">Marcato en dos</option><option value="syncopated">Syncopated 3-1-2-2</option><option value="tremolo">Repeated notes</option></select></label>
    <template v-if="rhythm!=='off'"><label><input type="checkbox" v-model="manualTempo" :disabled="held.length>0||heldGroups>0"/> Manual tempo</label><label v-if="manualTempo">Tempo <input type="number" min="40" max="240" v-model.number="bpm" :disabled="held.length>0||heldGroups>0"/></label><output v-else>{{effectiveTempo}} BPM · project</output></template>
    <label>Arpeggio <select aria-label="Arpeggio" v-model="arp" :disabled="disabled||held.length>0||heldGroups>0"><option value="off">Block</option><option value="up">Ascending</option><option value="down">Descending</option></select></label>
    <label v-if="arp!=='off'">Spacing <input type="range" min="15" max="160" aria-label="Arpeggio spacing" v-model.number="spread" :disabled="disabled||held.length>0||heldGroups>0"/> {{spread}} ms</label>
   </div>
   <div class="bandoneon-view-switch"><label title="Experimental estimate using the selected layout capacity">Estimated bellows opening <meter min="0" max="1" :value="extension"/> {{Math.round(extension*100)}}%</label><button type="button" class="secondary" :disabled="disabled||held.length>0||heldGroups>0" @click="extension=capacity.initialExtension;capacityExceeded=false">Air valve / reset</button><small v-if="capacityExceeded">Estimated limit reached; reverse direction or reset while silent.</small></div>
   <template v-if="mode==='chords'">
    <label><input type="checkbox" v-model="smooth" :disabled="held.length>0||heldGroups>0"/> Smooth voice leading</label>
    <label><input type="checkbox" v-model="sweepEnabled" :disabled="held.length>0||heldGroups>0"/> Sweep chords</label>
    <label>Custom chord <input v-model="manualSymbol" placeholder="e.g. Dm7/F" :disabled="disabled||held.length>0||heldGroups>0"/></label>
    <label>Voicings <select v-model.number="voicingCount" :disabled="disabled||held.length>0||heldGroups>0"><option v-for="n in [1,3,5,7]" :key="n">{{n}}</option></select></label>
    <div class="bandoneon-strips" @pointermove.prevent="sweep" role="region" aria-label="Playable bandoneon chord strips">
     <section v-for="strip in strips" :key="strip.chord.symbol" :aria-label="strip.chord.symbol+' chord strip'" class="bandoneon-strip" :class="{'current':strip.chord.symbol===currentChord}">
      <strong>{{strip.chord.symbol}} <small>{{strip.dir}}</small></strong>
      <button v-for="(notes,i) in strip.voices" :key="'v'+i" :data-sweep="strip.chord.symbol+'|v|'+i" type="button" class="secondary" :aria-label="'Right-hand reeds · '+notes.map(b=>midiName(b[strip.dir])).join(' ')" :aria-pressed="notes.every(b=>held.includes(b.id))&&direction===strip.dir" :disabled="disabled||held.length>0&&direction!==strip.dir" @pointerdown.prevent="groupDown($event,notes,strip.dir)" @pointerup="up" @pointercancel="up" @lostpointercapture="up" @click="groupTap($event,notes,strip.dir)">{{notes.map(b=>midiName(b[strip.dir])).join(' ')}}</button>
      <small v-if="!strip.voices.length">No playable voicing</small><small v-else-if="strip.reduced">Some chord tones are omitted</small>
      <button v-for="(bass,i) in strip.basses" :key="bass.id" :data-button-id="bass.id" :data-sweep="strip.chord.symbol+'|b|'+i" type="button" class="secondary bass" :aria-pressed="held.includes(bass.id)&&direction===strip.dir" :disabled="disabled||held.length>0&&direction!==strip.dir" @pointerdown.prevent="groupDown($event,[bass],strip.dir)" @pointerup="up" @pointercancel="up" @lostpointercapture="up" @click="groupTap($event,[bass],strip.dir)">Bass {{midiName(bass[strip.dir])}}</button>
     </section>
    </div>
   </template>
   <label>Note ornament <select v-model="ornament" :disabled="held.length>0||heldGroups>0"><option value="off">None</option><option value="upper">Upper grace</option><option value="lower">Lower grace</option><option value="mordent">Lower mordent</option></select></label>
   <label><input type="checkbox" v-model="doubleOctave" :disabled="disabled||held.length>0||heldGroups>0"/> Octave doubling (where playable)</label>
   <label>Treble octave <select v-model.number="octave" :disabled="disabled||held.length>0||heldGroups>0"><option v-for="n in [2,3,4,5,6,7]" :key="n">{{n}}</option></select></label>
   <div v-for="bank in noteBanks" :key="bank.hand" role="group" :aria-label="bank.hand==='left'?'Left hand note pads':'Right hand note pads'" class="bandoneon-note-bank">
    <strong>{{bank.hand==='left'?'Left hand':'Right hand'}}</strong>
    <button v-for="b in bank.notes"  :key="b.id" :data-button-id="b.id" type="button" class="secondary" :aria-pressed="held.includes(b.id)" :disabled="disabled" @pointerdown.prevent="down($event,b)" @pointerup="up" @pointercancel="up" @lostpointercapture="up" @click="isPlayableKeyActivation($event)&&groupTap($event,noteGroup(b))">{{midiName(b[direction])}}</button>
    <small v-if="!bank.notes.length">No notes in this register</small>
   </div>
  </div>
  <BandoneonCaptureKeyboard v-if="mode==='buttons'" :layout="layout" :transpose="transpose" :direction="direction" :disabled="disabled" :held="held" :practice="practice" :allow-held-direction="canReverse"
   @direction="setDirection" @down="down" @up="up" @tap="tap">
   <template #practice-cue>
    <slot name="practice-cue"/>
    <label class="bellows-expression" title="Changes playback loudness for the whole instrument. The take records pressure changes while a note sounds.">
     <span>Bellows pressure <output>{{inputPressure}}%</output></span>
     <input type="range" min=".35" max="1.5" step=".01" :value="pressure" :disabled="disabled" aria-label="Bellows pressure" @input="setPressure">
    </label>
   </template>
   <template #articulation>
    <div class="bellows-attack">
     <label class="bellows-attack-compact">
      <AppIcon name="bellows-knee"/><span class="bellows-attack-label">Articulation</span>
      <select v-model="attackStyle" :disabled="disabled||held.length>0||heldGroups>0" aria-label="Bandoneon articulation">
       <option v-for="[id,_,label] in attackOptions" :key="id" :value="id">{{label}}</option>
      </select>
     </label>
     <div class="bellows-attack-buttons" role="group" aria-label="Bandoneon articulation">
      <button v-for="[id,shortLabel,label,icon] in attackOptions" :key="id" type="button" class="secondary"
       :aria-label="label" :aria-pressed="attackStyle===id" :disabled="disabled||held.length>0||heldGroups>0" :title="label" @click="attackStyle=id">
       <AppIcon :name="icon"/><span v-if="id!=='short'">{{shortLabel}}</span>
      </button>
     </div>
    </div>
   </template>
  </BandoneonCaptureKeyboard>
  <label v-if="!practice" class="bellows-reversal-option"><input type="checkbox" v-model="rearticulate" :disabled="disabled||held.length>0||heldGroups>0"/> Reattack held buttons on reversal</label>
  <small v-if="attackStyle==='arrastre'" class="bellows-attack-hint">Press just before the beat. The sound leans into the accent without changing pitch.</small>
 </section>
</template>
<style scoped>
.bandoneon-view-switch,.bandoneon-chord-selection,.bandoneon-chord-sides{display:flex;align-items:center;gap:.35rem;flex-wrap:wrap}
.bandoneon-chords{display:grid;gap:.3rem;padding:.25rem 0}
.bandoneon-chord-sides button{touch-action:none;min-height:42px}
.bandoneon-chord-selection button[aria-pressed=true],.bandoneon-view-switch button[aria-pressed=true],.bandoneon-chord-sides button[aria-pressed=true]{background:#eed49e;color:#17272d;border-color:#ffebb9}
.focus-bandoneon{min-width:0;max-width:100%;margin-block:6px;container-type:inline-size}
.bellows-expression{display:grid;flex:1;gap:2px;min-width:5rem;max-width:19rem}
.bellows-expression span{display:flex;justify-content:space-between;gap:.3em;font-size:.78rem}
.bellows-expression output{font-variant-numeric:tabular-nums}
.bellows-expression input{width:100%;min-height:26px;touch-action:pan-y}
.bellows-attack{order:2;min-width:0;flex:0 1 auto}
.bellows-reversal-option{display:flex;gap:6px;align-items:center;font-size:.76rem;margin:.35rem 0}.bellows-reversal-option input{width:auto;margin:0}
.bellows-attack-hint{display:block;margin:.35rem 0}
.bellows-attack-compact{display:flex;align-items:center;gap:.55rem;min-width:0}
.bellows-attack-compact select{max-width:min(48vw,14rem);min-width:0;width:auto}
.bellows-attack-buttons{display:none;align-items:center;gap:.35rem;flex-wrap:wrap}
.bellows-attack-buttons button{display:inline-flex;align-items:center;gap:.3rem;min-height:40px;padding-inline:.45rem}
.bellows-attack svg{width:1.05rem;height:1.05rem;flex:none}
@container (max-width:470px){.bellows-attack-label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}}
.bellows-attack-buttons button[aria-pressed=true]{background:#eed49e;color:#17272d;border-color:#ffebb9;font-weight:750}
@container (min-width:620px){
 .bellows-attack-compact{display:none}
 .bellows-attack-buttons{display:flex}
}
.smart-bandoneon{display:grid;gap:.45rem;min-width:0}.smart-bandoneon label{display:inline-flex;align-items:center;gap:.3rem;font-size:.8rem}.smart-bandoneon input[type=range]{width:6rem}.bandoneon-strips{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(125px,1fr);gap:.35rem;overflow-x:auto;padding:.2rem}.bandoneon-strip{display:grid;gap:.2rem;align-content:start;border:1px solid #61716e;border-radius:.45rem;padding:.25rem;background:#28343a;color:#fff5e9}.bandoneon-strip.current{border-color:#efb471}.bandoneon-strip strong{text-align:center}.bandoneon-strip button,.bandoneon-note-bank button{min-height:42px;touch-action:none;user-select:none}.bandoneon-strip button.bass{background:#d0dfda;color:#252d32}.bandoneon-note-bank{display:flex;flex-wrap:wrap;gap:.25rem;align-items:center}.bandoneon-note-bank strong{min-width:5rem}.smart-bandoneon button[aria-pressed=true]{background:#eed49e;color:#17272d}
</style>
