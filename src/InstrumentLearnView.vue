<script lang="ts">
export type PracticeDisplay='notes'|'diagram'|'both'|'score'|'score-diagram'|'overlay'|'score-guide'|'overlay-guide';
</script>

<script setup lang="ts">
import {computed,ref,shallowRef,watch,onBeforeUnmount} from 'vue';
import {enableMidi,midiSupported,midiInputId,midiStatus,subscribeMidi} from './midiSession';
import {assessTimedMidi,normalizeMidiTargets,recordMidiPracticeKey,type PlayedMidiNote,type ExpectedMidiNote} from './timedMidiPractice';
import {buildPracticePreview,practicePreviewNotes,loadPreviewBank,renderPracticePreview} from './practicePreviewAudio';
import {createPracticeTakePlayback,practiceTakePlaybackNotes,schedulePracticeTakeClick,type TakePlaybackMode} from './practiceTakeAudio';
import {tuningReferenceFor} from './instrumentTuning';
import {guitarSampleLocation} from './guitarPlayback';
import {prepareGuitarSamplePilot} from './guitarSamplePilot';
import {stringPitchAtBeat,type Project} from './music';
import {usesPizzicatoBank} from './pizzicatoSamples';
import {bandoneonProfileForPart,physicalBandoneonLayoutForPart,authoritativeBandoneonLayoutForPart} from './bandoneon';
import {bandoneonPlaybackPlan,playbackNotesInRange} from './arrangementPlayback';
import {practiceBellowsButtons,practiceBellowsFrame} from './bandoneonPracticeGuide';
import BandoneonPhysicalKeyboard from './BandoneonPhysicalKeyboard.vue';
import PianoPracticeKeyboard from './PianoPracticeKeyboard.vue';
import {pianoPracticeFeedback,pianoPracticeHarmony} from './pianoPracticeFeedback';
import BandoneonViewOptions from './BandoneonViewOptions.vue';
import {playBandoneonNote,stopBandoneonVoices} from './bandoneonAudio';
import BandoneonCaptureKeyboard from './BandoneonCaptureKeyboard.vue';
import PlayableInstrumentSurface from './components/instruments/PlayableInstrumentSurface.vue';
import {interactiveTutorLocation,type InstrumentPracticeCue} from './interactiveInstrument';
import type {RecordSurfaceAttack} from './recordInstrumentEvents';
import {playBowedInputAudio,stopBowedInputAudio} from './bowedInputAudio';
import {localBowedFamily,prepareLocalBowed} from './localBowedSamples';
import {roomInput as learnRoomInput} from './audioEffects';
import SmartPlayPanel from './SmartPlayPanel.vue';
import type {SmartPad} from './smartPlay';
import TutorPlayableSurface from './TutorPlayableSurface.vue';
import GuitarFretboardView from './GuitarFretboardView.vue';
import GuitarStringTuner from './GuitarStringTuner.vue';
import {guitarNaturalHarmonicPosition,guitarPosition} from './guitarFretboard';
import {planGuitarPassage} from './guitarPassagePlan';
import {guitarAttackBeats,guitarViewCue} from './guitarPracticeCues';
import TutorPracticeCue from './TutorPracticeCue.vue';
import PianoPracticeFingering from './PianoPracticeFingering.vue';
import {pianoPracticeHints} from './pianoPracticeFingering';
import PerformanceLyricLine from './PerformanceLyricLine.vue';
import {voicePracticeLineStarts,voicePracticeLyricPosition} from './voicePracticeLyrics';
import {VOICE_DEFAULT_TOLERANCE,VOICE_VIBRATO_MIN_MS,VOICE_RELEASE_GAP_MS,VOICE_MAX_EXCURSION_CENTS,isVoiceLegatoTransition,VoiceSustainPitch} from './voicePracticePitch';
import type {BandoneonButton,BellowsDirection} from './bandoneonLayout';
import {matchTutorPress,tutorBandoneonPress,type TutorLocation,type TutorTarget} from './onscreenTutor';
import {stopVoiceGuide,usesModeledAudio} from './voiceGuideAudio';
import {instrumentFamily,instrumentRange,partStaffForNote,noteSoundingDuration,type Instrument,type Note} from './music';
import {detectMonophonicPitch} from './microphonePitch';
import {deviationCents,expectedFrequency,matchesPracticePitch,practiceMidi,sensitivityThresholdDb} from './learnPitch';
import {DEFAULT_PITCH_POSTPROCESS,reprocessPitchFrames,hasLikelyVibrato,type PitchFrame} from './pitchPostprocess';
import {slideEvidence,slideEndpointTolerance,practiceSlideTarget,type GestureSample} from './practiceGestures';
import {alignLearnTake} from './learnTake';
import {download} from './io';
import {practiceTargets,bandoneonPracticeHands,practiceAttackDuration,type ChordTarget,type PracticeStaff} from './practiceTargets';
import {suggestStringMeasurePosition,planPracticePositions,practiceShiftDurationMs} from './stringPositionGuide';
import {suggestViolinPosition} from './violinPositions';
import SectionRangePicker from './SectionRangePicker.vue';
import MeasureRangeControl from './MeasureRangeControl.vue';
import AppIcon from './AppIcon.vue';
import PracticePitchMeter from './PracticePitchMeter.vue';
import PracticeScorecard from './PracticeScorecard.vue';
import {practiceScore,recordPracticeBest} from './practiceScore';
import PracticeTakeTimeline from './PracticeTakeTimeline.vue';
import {practiceOutputTime,practiceSyncOffset,PRACTICE_SYNC_MIN_MS,PRACTICE_SYNC_MAX_MS} from './practiceOutputClock';
import PracticeRecordingBeat from './PracticeRecordingBeat.vue';
import {practiceRecordingPulse,type PracticeRecordingClock} from './practiceRecordingPulse';

const props=defineProps<{
 instrument:Instrument;songTitle:string;notes:Note[];beatsPerMeasure:number;totalMeasures:number;
 navigationPending?:boolean;
 measures:ReadonlyArray<{section:string}>;
 initialMeasure:number;concertTranspose:number;referenceHz:number;bpm:number;display:PracticeDisplay;
 backingScore?:Partial<Record<Instrument,Note[]>>;
 initialPracticeRange?:[number,number];initialPracticeMeasure?:number;grandStaff:boolean;staffSplit:number;project?:Project;audioEngine?:'samples'|'synth';resolveTechnique?:(note:Note)=>Note['technique'];
}>();
const emit=defineEmits<{(event:'exit'):void;(event:'update:display',display:PracticeDisplay):void;(event:'update:context',context:{range:[number,number];measure:number}):void}>();
const layout=computed({
 get:()=>props.display,
 set:(value:PracticeDisplay)=>emit('update:display',value),
});
const displayOptions=[
 {value:'score',label:'Score',icon:'staff'},
 {value:'diagram',label:'Diagram',icon:'fingerboard'},
 {value:'guide',label:'Note guide',icon:'music'},
] as const;
const scoreEnabled=computed(()=>['score','score-diagram','overlay','score-guide','overlay-guide'].includes(layout.value));
const diagramEnabled=computed(()=>['diagram','both','score-diagram','overlay','overlay-guide'].includes(layout.value));
const guideEnabled=computed(()=>['notes','both','score-guide','overlay-guide'].includes(layout.value));
function toggleDisplay(which:'score'|'diagram'|'guide'){
 let score=scoreEnabled.value,diagram=diagramEnabled.value,guide=guideEnabled.value;
 if(which==='score')score=!score;
 if(which==='diagram')diagram=!diagram;
 if(which==='guide')guide=!guide;
 if(!score&&!diagram&&!guide)return; // Always retain one visible practice surface.
 let next:PracticeDisplay;
 if(score&&diagram)next=guide?'overlay-guide':'overlay';
 else if(score)next=guide?'score-guide':'score';
 else if(diagram)next=guide?'both':'diagram';
 else next='notes';
 layout.value=next;
}
const overlayPaper=ref(60);
function activeSectionRange(measure:number):[number,number]{
 const index=Math.max(0,Math.min(props.measures.length-1,Math.round(measure)-1));
 const section=props.measures[index]?.section;
 let first=index,last=index;
 while(first>0&&props.measures[first-1]?.section===section)first--;
 while(last+1<props.measures.length&&props.measures[last+1]?.section===section)last++;
 return [first+1,last+1];
}
const initialRange=props.initialPracticeRange??activeSectionRange(props.initialMeasure);
const from=ref(initialRange[0]);
const to=ref(initialRange[1]);
const disableOverlay=ref(true);
const referenceHz=computed(()=>props.referenceHz);
const sensitivity=ref(100);
const inputDb=ref<number|null>(null);
const inputThreshold=computed(()=>sensitivityThresholdDb(sensitivity.value));
const settingsOpen=ref(false);
const settingsDialog=ref<HTMLDialogElement|null>(null);
const settingsTrigger=ref<HTMLButtonElement|null>(null);
function openPracticeSettings(){
 const dialog=settingsDialog.value;
 if(!dialog||dialog.open)return;
 dialog.showModal();
 settingsOpen.value=true;
}
function closePracticeSettings(){
 settingsDialog.value?.close();
}
function practiceSettingsClosed(){
 settingsOpen.value=false;
 settingsTrigger.value?.focus({preventScroll:true});
}
function dismissSettingsBackdrop(event:MouseEvent){
 const dialog=settingsDialog.value;
 if(event.target!==dialog||!dialog)return;
 const box=dialog.getBoundingClientRect();
 if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)closePracticeSettings();
}
const autoTuner=ref(false);
const autoTolerance=ref(5);
const tolerance=ref(20);
const voiceTolerance=ref(VOICE_DEFAULT_TOLERANCE);
const allowVoiceVibrato=ref(true);
const voiceSustain=new VoiceSustainPitch();
const voiceCenter=ref<number|null>(null);
const voiceDifferentNote=ref(false);
function resetVoiceSustain(){voiceSustain.reset();voiceCenter.value=null;voiceDifferentNote.value=false;}
const holdMs=ref(-1); // 0 = written note duration; -1 = tango sounding duration
const previewDuration=ref<'tango'|'written'>('tango');
const analysisDuration=ref<'tango'|'written'>('tango');
const autoAdvance=ref(true);
const autoRepeat=ref(true);
const cursor=ref(0);
const micStatus=ref('Microphone off');
const listening=ref(false);
const busy=ref(false);
const frequency=ref<number|null>(null);
const detectedMidi=ref<number|null>(null);
const accepted=ref(false);
const tutorEnabled=ref(false);
const tutorFeedback=ref('');
const tutorFeedbackCorrect=ref(false);
const family=computed(()=>instrumentFamily(props.instrument));
const showPianoFingers=ref(false);
const voiceAnyOctave=ref(true);
const allowAnyOctave=computed(()=>family.value==='Voice'&&voiceAnyOctave.value);
const microphoneSupported=computed(()=>['Violin','Voice','Contrabass','Bandoneon','Piano','Guitar'].includes(family.value));
const staff=ref<PracticeStaff>('all');
const chordTarget=ref<ChordTarget>('highest');
const practiceRange=computed(()=>props.notes.filter(note=>
 note.start>=(from.value-1)*props.beatsPerMeasure-1e-6&&note.start<to.value*props.beatsPerMeasure-1e-6));
const exercise=computed(()=>practiceTargets(practiceRange.value,props.instrument,props.staffSplit,props.grandStaff?staff.value:'all',chordTarget.value,bandoneonProfileForPart(props.project,props.instrument)));
const targets=computed(()=>exercise.value.targets);
function targetPitch(note:Note){return exercise.value.pitches.get(note)??note.pitch;}
function otherPitches(note:Note){
 return (exercise.value.chords.get(note)??[]).filter(pitch=>pitch!==targetPitch(note))
  .map(pitch=>pitchLabel(pitch+props.concertTranspose)).join(' · ');
}
const current=computed(()=>targets.value[cursor.value]??null);
const targetMidi=computed(()=>current.value===null?null:targetPitch(current.value)+props.concertTranspose);
const detectedPitchMatches=computed(()=>detectedMidi.value!==null&&targetMidi.value!==null&&
 matchesPracticePitch(detectedMidi.value,targetMidi.value,allowAnyOctave.value));
const cents=computed(()=>frequency.value!==null&&targetMidi.value!==null?Math.round(deviationCents(frequency.value,targetMidi.value,referenceHz.value,allowAnyOctave.value)??0):null);
const targetHz=computed(()=>targetMidi.value===null?null:expectedFrequency(targetMidi.value,referenceHz.value));
const autoTunerMidi=computed(()=>frequency.value!==null&&Number.isFinite(frequency.value)&&frequency.value>0?Math.round(practiceMidi(frequency.value,referenceHz.value)):null);
const autoTunerCents=computed(()=>autoTunerMidi.value!==null&&frequency.value!==null?Math.round(deviationCents(frequency.value,autoTunerMidi.value,referenceHz.value)??0):null);
const autoFeedback=computed(()=>{
 if(!listening.value)return 'Start microphone to tune';
 if(demoPlaying.value||detectedMidi.value===null||autoTunerCents.value===null)return 'Listening…';
 if(autoTunerCents.value < -autoTolerance.value)return 'Tune up';
 if(autoTunerCents.value > autoTolerance.value)return 'Tune down';
 return 'In tune';
});
const autoMeterCents=computed(()=>listening.value&&!demoPlaying.value&&detectedMidi.value!==null?autoTunerCents.value:null);
const practiceTolerance=computed(()=>family.value==='Voice'?voiceTolerance.value:tolerance.value);
const nearTarget=computed(()=>cents.value!==null&&Math.abs(cents.value)<=practiceTolerance.value);
const requiredHoldMs=computed(()=>{
 if(!current.value)return holdMs.value>0?holdMs.value:400;
 if(holdMs.value===-1)return Math.max(55,noteSoundingDuration(current.value)*60000/props.bpm);
 if(holdMs.value===0)return Math.max(100,current.value.duration*60000/props.bpm);
 return holdMs.value;
});
const heldProgress=ref(0);
const slideTarget=computed(()=>practiceSlideTarget(current.value,targetMidi.value,props.concertTranspose,requiredHoldMs.value,60000/props.bpm,family.value));
const slideSpec=computed(()=>slideTarget.value.kind==='slide'?slideTarget.value.spec:null);
const slidePrompt=computed(()=>{
 const target=slideTarget.value;
 if(target.kind==='note')return '';
 if(target.kind==='manual')return target.reason+' · Skip';
 if(midiPractice.value||tutorEnabled.value||!microphoneSupported.value)return 'Slide not assessed in this input mode · Skip';
 return 'Slide '+pitchLabel(target.spec.start)+' → '+pitchLabel(target.spec.end);
});
const voiceVibratoActive=computed(()=>family.value==='Voice'&&allowVoiceVibrato.value&&
 !autoTuner.value&&slideTarget.value.kind==='note'&&!!current.value&&!current.value.vibrato&&
 requiredHoldMs.value>=VOICE_VIBRATO_MIN_MS&&noteSoundingDuration(current.value)*60000/props.bpm>=VOICE_VIBRATO_MIN_MS);
const assessedCents=computed(()=>voiceVibratoActive.value?voiceCenter.value:cents.value);
const feedbackCents=computed(()=>assessedCents.value===null?null:Math.round(assessedCents.value));
const feedbackPitchMatches=computed(()=>voiceVibratoActive.value?!voiceDifferentNote.value&&voiceCenter.value!==null:detectedPitchMatches.value);
const gestureStatus=ref('');
let gestureTrace:GestureSample[]=[];
let gestureNote:Note|null=null;
function clearGesture(){gestureTrace=[];gestureStatus.value='';}

const intonationFeedback=computed(()=>{
 if(!autoTuner.value&&slideTarget.value.kind!=='note')return gestureStatus.value||slidePrompt.value;
 if(tutorEnabled.value)return tutorFeedbackCorrect.value?'Correct note':'Waiting for note';
 if(gestureStatus.value&&!autoTuner.value)return gestureStatus.value;
 if(!listening.value||detectedMidi.value===null)return 'Waiting for note';
 if(voiceVibratoActive.value?voiceDifferentNote.value:!detectedPitchMatches.value)return 'Different note';
 if(assessedCents.value===null)return 'Waiting for note';
 if(assessedCents.value < -practiceTolerance.value)return 'Too low';
 if(assessedCents.value > practiceTolerance.value)return 'Too high';
 return 'In tune';
});
const done=computed(()=>targets.value.length>0&&cursor.value>=targets.value.length);
const physicalLayout=computed(()=>family.value==='Bandoneon'?physicalBandoneonLayoutForPart(props.project,props.instrument):undefined);
const provisionalLayout=computed(()=>Boolean(physicalLayout.value&&!authoritativeBandoneonLayoutForPart(props.project,props.instrument)));
const overlayScore=computed(()=>scoreEnabled.value&&diagramEnabled.value&&!disableOverlay.value&&!physicalLayout.value&&family.value!=='Piano'&&family.value!=='Voice'&&family.value!=='Guitar');
const showScore=scoreEnabled;
const combinedScore=computed(()=>scoreEnabled.value&&diagramEnabled.value&&!overlayScore.value);
const showDiagram=diagramEnabled;
const showGuide=computed(()=>guideEnabled.value||scoreEnabled.value);
const completedTargets=ref(new Set<Note>());
const takeBeat=ref<number|null>(null);
const demoBeat=ref<number|null>(null);
const midiTimedBeat=ref<number|null>(null);
const midiTimed=ref(false);
const voiceKaraoke=computed(()=>{
 if(family.value!=='Voice'||!props.notes.some(note=>Boolean(note.lyric?.trim()||note.lyric2?.trim())))return null;
 return {
  notes:props.notes,
  lineStarts:voicePracticeLineStarts(props.notes,props.project?.leadLyrics,props.beatsPerMeasure),
 };
});
const voiceKaraokePosition=computed(()=>voicePracticeLyricPosition(
 from.value,to.value,props.beatsPerMeasure,current.value?.start,targets.value.at(-1)?.start,
 demoBeat.value??takeBeat.value??midiTimedBeat.value,demoPlaying.value
));
const voiceDiagramLabel=computed(()=>tutorEnabled.value?'Pitch pads':'Lyrics');
const scoreMeasure=computed(()=>{
 const timedBeat=demoBeat.value??takeBeat.value??midiTimedBeat.value;
 if(timedBeat!==null)return Math.min(to.value,from.value+Math.floor(Math.max(0,timedBeat)/props.beatsPerMeasure));
 const note=current.value??targets.value.at(-1);
 return note?Math.floor((note.start+1e-7)/props.beatsPerMeasure)+1:from.value;
});
const scoreCompleted=computed(()=>[...completedTargets.value]);
const diagramNotes=computed(()=>{
 const start=(scoreMeasure.value-1)*props.beatsPerMeasure;
 const end=start+props.beatsPerMeasure;
 return props.notes.filter(note=>note.start<end&&note.start+note.duration>start);
});
const scoreDemoNotes=computed(()=>{
 if(demoBeat.value===null)return [];
 const beat=(from.value-1)*props.beatsPerMeasure+demoBeat.value;
 return targets.value.filter(n=>n.start<=beat&&beat<n.start+(n.stringGlissando?.beats??practiceAttackDuration(targets.value,n,previewDuration.value==='tango'?noteSoundingDuration(n):n.duration,targetPitch)));
});
const timedTargetDuration=computed(()=>{
 const note=current.value;
 return note?(note.stringGlissando?.beats??practiceAttackDuration(targets.value,note,
  analysisDuration.value==='tango'?noteSoundingDuration(note):note.duration,targetPitch)):0;
});
const scoreExpected=computed(()=>{
 const note=current.value;
 if(demoPlaying.value||!note)return undefined;
 if(takeBeat.value===null)return note;
 if(takeBeat.value<0)return undefined;
 const beat=(from.value-1)*props.beatsPerMeasure+takeBeat.value;
 return beat+1e-6>=note.start&&beat<note.start+timedTargetDuration.value-1e-6?note:undefined;
});
const guideNote=computed(()=>demoPlaying.value?scoreDemoNotes.value.at(-1)??null:scoreExpected.value??null);
const guideMidi=computed(()=>{
 const note=guideNote.value,timed=demoBeat.value??takeBeat.value;
 return note?Math.round(timed!==null&&note.stringGlissando?
  stringPitchAtBeat(note,(from.value-1)*props.beatsPerMeasure+timed):targetPitch(note))+props.concertTranspose:null;
});
const diagramTranspose=computed(()=>['Violin','Contrabass','Bandoneon','Guitar'].includes(family.value)?props.concertTranspose:0);
const diagramTarget=computed(()=>guideMidi.value===null?null:guideMidi.value-props.concertTranspose+diagramTranspose.value);
watch([from,to,scoreMeasure],([first,last,measure])=>emit('update:context',{range:[first,last],measure}));
const diagramPitches=computed(()=>[...new Set(diagramNotes.value
 .flatMap(note=>[note.pitch,...(note.gesture?.partner?.slice(0,1).map(point=>point.pitch)??[])])
 .map(pitch=>pitch+diagramTranspose.value))]);
const followGuitarFret=ref(true);
const guitarPracticePlan=computed(()=>{
 if(family.value!=='Guitar'||!showDiagram.value&&!tutorEnabled.value)return undefined;
 const notes=props.notes;
 return {attacks:guitarAttackBeats(notes.filter(n=>!n.xmlTieContinuation)),plan:planGuitarPassage(notes,{transpose:props.concertTranspose,bpm:props.bpm,
  difficulty:props.project?.instrumentSettings?.[props.instrument]?.difficulty??props.project?.difficulty??'advanced'})};
});
const guitarPracticeBeat=computed(()=>{
 const timed=demoBeat.value??takeBeat.value??midiTimedBeat.value;
 return timed!==null?(from.value-1)*props.beatsPerMeasure+Math.max(0,timed):guideNote.value?.start??null;
});
const guitarPracticeCue=computed(()=>{
 const planned=guitarPracticePlan.value,beat=guitarPracticeBeat.value;
 return planned&&beat!==null?guitarViewCue(planned.plan.frames,beat,planned.attacks,(demoBeat.value??takeBeat.value??midiTimedBeat.value??0)<0):undefined;
});
const guitarTargetPosition=computed(()=>{
 const planned=guitarPracticePlan.value,n=guideNote.value,pitch=guideMidi.value;
 if(!planned||!n||pitch===null)return undefined;
 const plannedPosition=planned.plan.assignments.get(n);
 if(n.guitarTechnique==='natural-harmonic')
  return n.stringMidi===undefined||n.guitarFret===undefined?undefined:guitarNaturalHarmonicPosition(pitch,n.stringMidi,n.guitarFret);
 return plannedPosition?.pitch===pitch?plannedPosition:n.stringMidi===undefined?undefined:guitarPosition(pitch,n.stringMidi);
});
const bandoneonHands=computed(()=>family.value==='Bandoneon'
 ?bandoneonPracticeHands(diagramNotes.value,props.instrument,props.staffSplit,props.concertTranspose,bandoneonProfileForPart(props.project,props.instrument)):undefined);
const bandoneonTargetHand=computed<'right'|'left'|undefined>(()=>family.value==='Bandoneon'&&guideNote.value
 ?partStaffForNote(guideNote.value,props.instrument,props.staffSplit,0,bandoneonProfileForPart(props.project,props.instrument))===1?'right':'left':undefined);
const bellowsPractice=computed(()=>{
 if(!props.project||!physicalLayout.value||provisionalLayout.value||(!showDiagram.value&&!tutorEnabled.value))return undefined;
 const start=(from.value-1)*props.beatsPerMeasure,end=to.value*props.beatsPerMeasure;
 const notes=playbackNotesInRange(props.notes,start,end,props.concertTranspose);
 return {notes,plan:bandoneonPlaybackPlan({...props.project,bpm:props.bpm,transposeSemitones:props.concertTranspose},props.instrument,notes,'fixed')};
});
const practiceBellowsBeat=computed(()=>{
 const timed=demoBeat.value??takeBeat.value??midiTimedBeat.value;
 if(timed!==null)return timed>=0?(from.value-1)*props.beatsPerMeasure+timed:null;
 return demoPlaying.value||midiTimed.value?null:current.value?.start??null;
});
const demoBellowsSetup=shallowRef<NonNullable<typeof bellowsPractice.value>>();
const practiceBellowsSetup=computed(()=>demoPlaying.value?demoBellowsSetup.value:bellowsPractice.value);
const activeBellowsFrame=computed(()=>practiceBellowsFrame(practiceBellowsSetup.value?.plan.decisions??[],practiceBellowsBeat.value));
const practiceBellowsOpening=computed(()=>{
 const beat=demoBeat.value;
 if(!demoPlaying.value||beat===null||beat<0)return undefined;
 return demoBellowsSetup.value?.plan.openingAt((from.value-1)*props.beatsPerMeasure+beat);
});
const activeBellowsButtons=computed(()=>{
 const n=guideNote.value,explicitStaff=n?.staffOverride??n?.xmlStaff;
 const hand=props.grandStaff&&staff.value!=='all'?(staff.value==='upper'?'right':'left'):undefined;
 const targetHand=explicitStaff===1?'right':explicitStaff===2?'left':undefined;
 const setup=practiceBellowsSetup.value;
 const source=n&&setup?.notes.find(item=>item.pitch===n.pitch&&Math.abs(item.start-n.start)<1e-6&&
  (item.staffOverride??item.xmlStaff)===explicitStaff&&item.xmlVoice===n.xmlVoice);
 const id=source&&setup?.plan.assignments.get(source)?.button.id;
 return practiceBellowsButtons(activeBellowsFrame.value,guideMidi.value,hand,targetHand,id??undefined);
});
const violinGuide=computed(()=>family.value==='Violin'&&guideMidi.value!==null?suggestViolinPosition(guideMidi.value,guideNote.value?.stringMidi):null);
const practicePositionNotes=computed(()=>targets.value.map(n=>({pitch:targetPitch(n)+props.concertTranspose,start:n.start,duration:noteSoundingDuration(n),stringMidi:n.stringMidi,lockString:Boolean(n.stringGlissando||n.approachSlideFrom!==undefined||n.slideTo!==undefined)})));
const practicePositions=computed(()=>family.value==='Violin'||family.value==='Contrabass'?planPracticePositions(family.value,practicePositionNotes.value):[]);
const positionIndex=computed(()=>{
 if(guideNote.value)return targets.value.indexOf(guideNote.value);
 if(demoBeat.value!==null){
  const beat=(from.value-1)*props.beatsPerMeasure+demoBeat.value;
  const next=targets.value.findIndex(n=>n.start>beat);
  return next<0?targets.value.length-1:Math.max(0,next-1);
 }
 return Math.min(cursor.value,targets.value.length-1);
});
const bassGuide=computed(()=>{
 const index=positionIndex.value,planned=practicePositions.value[index];
 if(!planned)return null;
 if(guideMidi.value!==null&&!planned.fingerings.some(f=>f.pitch===guideMidi.value)&&guideNote.value?.stringGlissando)
  return suggestStringMeasurePosition(planned.instrument,[{pitch:guideMidi.value,stringMidi:guideNote.value.stringMidi}])??planned;
 return planned;
});
const shiftDuration=computed(()=>practiceShiftDurationMs(practicePositionNotes.value[positionIndex.value-1],practicePositionNotes.value[positionIndex.value],props.bpm));
const fingeringCue=computed(()=>{
 const bass=bassGuide.value, fingering=bass?.fingerings.find(f=>f.pitch===guideMidi.value);
 if(bass&&fingering)return fingering.finger==='0'?`Open ${pitchLabel(fingering.openMidi)} string`:
  `Position ${bass.position} · ${pitchLabel(fingering.openMidi)} string · ${fingering.finger==='T'?'thumb':'finger '+fingering.finger}`;
 const hand=bandoneonTargetHand.value;
 return hand?(hand==='right'?'Right hand':'Left hand')+(guideNote.value?.xmlStaff!==1&&guideNote.value?.xmlStaff!==2?' · register guide':''):'';
});
const takePitchOptions={...DEFAULT_PITCH_POSTPROCESS,pitchBiasCents:0,onsetGridBeats:0,durationGridBeats:0,releaseMode:'level-aware' as const};
const takeLeadInBeats=0.75;
const takeReleaseBeats=1;
const upcoming=computed(()=>targets.value.slice(cursor.value+1,cursor.value+4));
const demoPlaying=ref(false);
const auditionPlaying=ref(false);
const takePreparing=ref(false);
const takeHeadphones=ref(false);
const headphoneSyncMs=ref(0);
const takeBacking=ref(true);
const takeMetronome=ref(true);
const takeAudioNotice=ref('');
const hasTakeBacking=computed(()=>{
 const begin=(from.value-1)*props.beatsPerMeasure,end=to.value*props.beatsPerMeasure;
 return Object.entries(props.backingScore??{}).some(([inst,notes])=>inst!==props.instrument&&
  notes?.some(note=>note.start<end&&note.start+note.duration>begin));
});
const takeResult=ref<ReturnType<typeof alignLearnTake>|null>(null);
const feedbackOpen=ref(false);
const takeScore=computed(()=>practiceScore(takeResult.value?.rows??[]));
const takeBest=shallowRef<ReturnType<typeof recordPracticeBest>|null>(null);
function practiceBestStorage(){
 try{return typeof window==='undefined'?null:window.localStorage;}
 catch{return null;}
}
const feedbackFilter=ref<'all'|'review'>('all');
const feedbackView=ref<'timeline'|'table'>('timeline');
const takePlaybackMode=ref<TakePlaybackMode>('take');
const takePlaybackMeasure=ref<number|null>(null);
const takeLoop=ref(false);
const takePlayhead=ref<number|null>(null);
const takePlaybackOptions=[{id:'take',label:'Your take'},{id:'score',label:'Score'},{id:'compare',label:'Stereo compare'}] as const;
const rawReviewClock={offsetBeats:0,tempoScale:1};
function closeTakeReview(){
 feedbackOpen.value=false;
 if(auditionPlaying.value)stopDemo();
}
function selectTakeBar(measure:number|null){
 if(auditionPlaying.value)stopDemo();
 takePlaybackMeasure.value=measure;
 if(measure!==null)void playTake(takePlaybackMode.value,measure,takeLoop.value);
}
function setTakeLoop(enabled:boolean){
 if(auditionPlaying.value)stopDemo();
 takeLoop.value=enabled;
}
function changeTakePlaybackMode(mode:TakePlaybackMode){
 if(auditionPlaying.value)stopDemo();
 // Release capture as soon as Compare is selected so a Bluetooth call route can return to stereo.
 if(mode==='compare'&&listening.value&&!take&&!takePreparing.value)stopMicrophone();
 takePlaybackMode.value=mode;
}
type PracticeTakeExport={
 version:1;song:string;instrument:Instrument;recordedAt:string;build:string;
 measureRange:{from:number;to:number;beatsPerMeasure:number};
 settings:{bpm:number;referenceHz:number;concertTranspose:number;allowAnyOctave:boolean;staff:PracticeStaff;chordTarget:ChordTarget;sensitivity:number;durationBasis:'tango'|'written'};
 timing:{beatZero:string;frameMidi:string;noteMidi:string;leadInBeats:number;releaseBeats:number;analysisHalfWindowMs:number};
 postprocessOptions:typeof takePitchOptions;
 expected:Parameters<typeof alignLearnTake>[0];detected:Parameters<typeof alignLearnTake>[1];
 alignment:ReturnType<typeof alignLearnTake>;pitchFrames:PitchFrame[];
};
const takeExport=shallowRef<PracticeTakeExport|null>(null);
const feedbackRows=computed(()=>(takeResult.value?.rows??[]).filter(row=>
 feedbackFilter.value==='all'||row.kind!=='matched'||!row.pitchMatches));
const takeClockAdjusted=computed(()=>Boolean(takeResult.value&&(
 Math.abs(takeResult.value.clock.offsetBeats)>.005||Math.abs(takeResult.value.clock.tempoScale-1)>.001)));
// A take is transient until the musician explicitly exports it.
const exportedTake=shallowRef<PracticeTakeExport|null>(null);
const hasUnexportedTake=computed(()=>!!takeExport.value&&takeExport.value!==exportedTake.value);
const navigationRecording=computed(()=>takePreparing.value||takeBeat.value!==null||midiTimed.value);
function exportTake(){
 const currentTake=takeExport.value;
 if(!currentTake)return;
 download(JSON.stringify(currentTake,null,2),'tango-arranger-practice-take.json','application/json');
 exportedTake.value=currentTake;
}
// Parent navigation must call this before changing song or unmounting Practice,
// including when the next setlist entry references the same arrangement.
function confirmNavigation():boolean{
 if(navigationRecording.value)return false;
 return !hasUnexportedTake.value||
  window.confirm('Leave this practice recording without exporting it? The unexported take will be lost.');
}
defineExpose({navigationRecording,confirmNavigation});
const recordingClock=shallowRef<PracticeRecordingClock|null>(null);
const takeAudioActive=ref(false);
const beatBesideNotes=computed(()=>showGuide.value&&!takeAudioActive.value);
const scoreBeatFlash=computed(()=>{
 if(!showScore.value||!beatBesideNotes.value||!recordingClock.value||takeBeat.value===null)return null;
 const clock=recordingClock.value;
 const pulse=practiceRecordingPulse(takeBeat.value,props.beatsPerMeasure,clock.totalBeats,from.value);
 return pulse.phase==='recording'&&pulse.progress*clock.msPerBeat<95
  ?pulse.beat===1?'downbeat':'pulse':null;
});
function pitchLabel(midi:number){
 const labels=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
 const p=Math.round(midi);
 return labels[((p%12)+12)%12]+(Math.floor(p/12)-1);
}
function setRange(start:number,end:number){
 const first=Math.max(1,Math.min(props.totalMeasures,Math.round(start)||1));
 const last=Math.max(first,Math.min(props.totalMeasures,Math.round(end)||first));
 from.value=first;to.value=last;
}
watch(()=>props.instrument,()=>{stopMicrophone();cursor.value=0;setRange(...activeSectionRange(props.initialMeasure));});
if(props.initialPracticeMeasure!==undefined){
 const beat=(props.initialPracticeMeasure-1)*props.beatsPerMeasure;
 const index=targets.value.findIndex(n=>n.start>=beat);
 if(index>=0)cursor.value=index;
}
let stream:MediaStream|null=null;
let audio:AudioContext|null=null;
let source:MediaStreamAudioSourceNode|null=null;
let analyser:AnalyserNode|null=null;
let silence:GainNode|null=null;
let frame=0;
let generation=0;
let stableSince=0;
let armed=true;
let lastVoiceAttack:{pitch:number;time:number;transitionSince:number|null}|null=null;
let lastAnalyzed=0;
let repeatTimer:ReturnType<typeof setTimeout>|undefined;
let demoAudio:AudioContext|null=null;
let demoTimer:ReturnType<typeof setTimeout>|undefined;
let demoFrame=0;
let demoTailUntil=0;
let take:{startMs:number;msPerBeat:number;totalBeats:number;frames:PitchFrame[];targetIndex:number}|null=null;
let takeOutput:AudioContext|null=null;
let takeOutputTimer:ReturnType<typeof setInterval>|undefined;
let takeRequest=0;

watch([targets,()=>props.referenceHz,()=>props.concertTranspose,()=>props.bpm],()=>{
 // Exercise controls change the live guide, not the captured take.
 stopDemo();cancelTake();restart();
});
watch([current,voiceVibratoActive],resetVoiceSustain,{flush:'sync'});
watch([voiceTolerance,allowVoiceVibrato,allowAnyOctave,holdMs],()=>{
 if(family.value!=='Voice')return;
 resetVoiceSustain();lastVoiceAttack=null;heldProgress.value=0;stableSince=0;accepted.value=false;armed=true;
});
watch(allowAnyOctave,()=>{
 stopDemo();cancelTake();stableSince=0;heldProgress.value=0;armed=true;accepted.value=false;
});
watch([done,autoRepeat,demoPlaying,midiTimed],([complete,repeat,preview,midiTaking])=>{
 clearTimeout(repeatTimer);
 if(complete&&repeat&&!preview&&!midiTaking)repeatTimer=setTimeout(()=>{
  const readyForAttack=armed, previousVoiceAttack=lastVoiceAttack;
  restart();
  armed=readyForAttack;lastVoiceAttack=previousVoiceAttack;
 },900);
});
function moveCursor(direction:number){
 cursor.value=Math.max(0,Math.min(targets.value.length,cursor.value+direction));
 lastVoiceAttack=null;stableSince=0;heldProgress.value=0;armed=false;accepted.value=false;clearGesture();
}
function restart(){
 clearTimeout(repeatTimer);
 completedTargets.value.clear();
 cursor.value=0;lastVoiceAttack=null;resetVoiceSustain();stableSince=0;heldProgress.value=0;armed=true;accepted.value=false;clearGesture();
}
function stopDemo(){
 clearTimeout(demoTimer);
 cancelAnimationFrame(demoFrame);
 demoBeat.value=null;
 takePlayhead.value=null;
 demoBellowsSetup.value=undefined;
 const previous=demoAudio;
 demoAudio=null;
 if(previous){stopBandoneonVoices(previous);stopVoiceGuide(previous);stopBowedInputAudio(previous);demoTailUntil=performance.now()+180;void previous.close().catch(()=>{});}
 auditionPlaying.value=false;demoPlaying.value=false;
}
async function listenToNotes(){
 if(demoPlaying.value){stopDemo();return;}
 if(!targets.value.length||take||takePreparing.value||busy.value||midiTimed.value)return;
 try{
  const ctx=new AudioContext();
  demoAudio=ctx;demoPlaying.value=true;
  stableSince=0;accepted.value=false;armed=false;
  await ctx.resume();
  if(demoAudio!==ctx)return;
  const secondsPerBeat=60/props.bpm;
  const rangeStart=(from.value-1)*props.beatsPerMeasure;
  const rangeEnd=to.value*props.beatsPerMeasure;
  const selected=targets.value.map(note=>({...note,pitch:targetPitch(note),technique:props.resolveTechnique?.(note)??note.technique}));
  const written=previewDuration.value==='written';
  if(props.project&&family.value==='Bandoneon'&&physicalLayout.value&&!provisionalLayout.value){
   const notes=practicePreviewNotes(selected,rangeStart,rangeEnd,props.concertTranspose,written);
   demoBellowsSetup.value={notes,plan:bandoneonPlaybackPlan({...props.project,bpm:props.bpm,transposeSemitones:props.concertTranspose},props.instrument,notes,'fixed')};
  }
  const events=buildPracticePreview(selected,rangeStart,rangeEnd,props.bpm,props.beatsPerMeasure,props.concertTranspose,written,props.instrument,props.project);
  const bowedSampleBase=props.audioEngine!=='synth'&&localBowedFamily(props.instrument)?import.meta.env.BASE_URL:undefined;
  const sampleMode=props.audioEngine!=='synth'&&!usesModeledAudio(props.instrument)&&!bowedSampleBase;
  if(bowedSampleBase!==undefined)await prepareLocalBowed(ctx,bowedSampleBase,props.instrument,events.map(e=>({
   pitch:e.pitch,stringMidi:e.stringMidi,technique:usesPizzicatoBank(props.instrument,e.technique)?'pizzicato':'arco'
  })));
  const [ordinary,pizzicato]=sampleMode?await Promise.all([
   loadPreviewBank(ctx,props.instrument),
   events.some(e=>usesPizzicatoBank(props.instrument,e.technique))?loadPreviewBank(ctx,props.instrument,true):Promise.resolve([])
  ]):[[],[]];
  const guitarSampleBase=props.audioEngine!=='synth'&&family.value==='Guitar'?import.meta.env.BASE_URL:undefined;
  if(guitarSampleBase!==undefined)await prepareGuitarSamplePilot(ctx,guitarSampleBase,events);
  if(demoAudio!==ctx)return;
  const start=ctx.currentTime+0.06;
  for(const event of events)renderPracticePreview(ctx,event,start+event.onsetSeconds,props.instrument,referenceHz.value,ordinary,pizzicato,guitarSampleBase,bowedSampleBase);
  const followDemo=()=>{
   if(demoAudio!==ctx)return;
   demoBeat.value=(ctx.currentTime-start)/secondsPerBeat;
   demoFrame=requestAnimationFrame(followDemo);
  };
  demoFrame=requestAnimationFrame(followDemo);
  demoTimer=setTimeout(stopDemo,100+(rangeEnd-rangeStart)*secondsPerBeat*1000);
 }catch(error){stopDemo();micStatus.value='Could not play the exercise: '+String(error);}
}
function auditionTake(){
 if(auditionPlaying.value){stopDemo();return;}
 void playTake('take',null,false);
}
function playReview(){
 if(auditionPlaying.value){stopDemo();return;}
 void playTake(takePlaybackMode.value,takePlaybackMeasure.value,takeLoop.value);
}
async function playTake(mode:TakePlaybackMode,measure:number|null,loop:boolean){
 const recorded=takeExport.value;
 if(!recorded||demoPlaying.value||take||takePreparing.value||midiTimed.value||busy.value)return;
 if(mode==='compare'&&listening.value)stopMicrophone();
 const {from:first,to:last,beatsPerMeasure:beats}=recorded.measureRange;
 const total=(last-first+1)*beats;
 const begin=measure===null?Math.min(0,...recorded.detected.map(n=>n.startBeat)):(measure-first)*beats;
 const end=measure===null?Math.max(total,...recorded.detected.map(n=>n.startBeat+n.durationBeats)):begin+beats;
 const events=practiceTakePlaybackNotes(recorded.expected,recorded.detected,mode,begin,end);
 if(!events.length){takeAudioNotice.value='No notes to play in that selection.';return;}
 let ctx:AudioContext|undefined;
 try{
  ctx=new AudioContext();
  const audioContext=ctx;
  demoAudio=ctx;demoPlaying.value=true;auditionPlaying.value=true;
  takeAudioNotice.value='';
  stableSince=0;accepted.value=false;armed=false;
  await ctx.resume();
  if(demoAudio!==ctx)return;
  const secondsPerBeat=60/recorded.settings.bpm;
  const duration=(end-begin)*secondsPerBeat;
  const start=ctx.currentTime+.06;
  const heardStart=practiceOutputTime(ctx,start,performance.now(),takeHeadphones.value?headphoneSyncMs.value:0);
  const render=createPracticeTakePlayback(ctx,mode);
  const schedule=(at:number)=>render(events,at,begin,secondsPerBeat,recorded.settings.concertTranspose,recorded.settings.referenceHz);
  schedule(start);
  let nextCycle=1;
  const follow=(time:number)=>{
   if(demoAudio!==audioContext)return;
   const elapsed=Math.max(0,audioContext.currentTime-start);
   const heard=(time-heardStart)/1000;
   if(loop){
    if(elapsed>=nextCycle*duration)nextCycle=Math.floor(elapsed/duration)+1;
    if(elapsed+.15>=nextCycle*duration){schedule(start+nextCycle*duration);nextCycle++;}
   }else if(elapsed>=duration&&heard>=duration){stopDemo();return;}
   takePlayhead.value=heard<0?null:begin+(loop?heard%duration:Math.min(heard,duration))/secondsPerBeat;
   demoFrame=requestAnimationFrame(follow);
  };
  demoFrame=requestAnimationFrame(follow);
 }catch(error){
  if(ctx&&demoAudio!==ctx)return;
  stopDemo();takeAudioNotice.value='Could not play the take: '+String(error);
 }
}
function stopTakeOutput(){
 takeAudioActive.value=false;
 clearInterval(takeOutputTimer);
 takeOutputTimer=undefined;
 const previous=takeOutput;
 takeOutput=null;
 if(previous){
  stopBandoneonVoices(previous);stopVoiceGuide(previous);stopBowedInputAudio(previous);
  void previous.close().catch(()=>{});
 }
}
function cancelTake(){
 takeRequest++;takePreparing.value=false;
 take=null;takeBeat.value=null;recordingClock.value=null;
 stopTakeOutput();
}
async function prepareTakeBacking(ctx:AudioContext){
 const first=(from.value-1)*props.beatsPerMeasure,last=to.value*props.beatsPerMeasure;
 return (await Promise.all(Object.entries(props.backingScore??{}).flatMap(([name,notes])=>{
  if(name===props.instrument||!notes?.length)return [];
  const inst=name as Instrument;
  const events=buildPracticePreview(notes,first,last,props.bpm,props.beatsPerMeasure,props.concertTranspose,false,inst,props.project);
  if(!events.length)return [];
  const reference=props.project?tuningReferenceFor(props.project,inst):props.referenceHz;
  const useSamples=props.audioEngine!=='synth';
  const bowedSampleBase=useSamples&&localBowedFamily(inst)?import.meta.env.BASE_URL:undefined;
  const guitarSampleBase=useSamples&&instrumentFamily(inst)==='Guitar'?import.meta.env.BASE_URL:undefined;
  return [(async()=>{
   let banks:Awaited<ReturnType<typeof loadPreviewBank>>[]=[[],[]];
   try{
    if(bowedSampleBase!==undefined)await prepareLocalBowed(ctx,bowedSampleBase,inst,events.map(e=>({
     pitch:e.pitch,stringMidi:e.stringMidi,technique:usesPizzicatoBank(inst,e.technique)?'pizzicato':'arco'
    })));
    if(guitarSampleBase!==undefined)await prepareGuitarSamplePilot(ctx,guitarSampleBase,events);
    if(useSamples&&!usesModeledAudio(inst)&&bowedSampleBase===undefined&&!guitarSampleBase)banks=await Promise.all([
     loadPreviewBank(ctx,inst),
     events.some(event=>usesPizzicatoBank(inst,event.technique))?loadPreviewBank(ctx,inst,true):Promise.resolve([])
    ]);
   }catch{/* The modeled preview remains available when a sample bank fails. */}
   return events.map(event=>({onset:event.onsetSeconds,render:(at:number)=>renderPracticePreview(ctx,event,
    at,inst,reference,banks[0],banks[1],guitarSampleBase,bowedSampleBase)}));
  })()];
 }))).flat().sort((a,b)=>a.onset-b.onset);
}
async function startTake(){
 if(take||takePreparing.value){
  const wasRequesting=takePreparing.value&&busy.value;
  cancelTake();
  if(wasRequesting)stopMicrophone();
  restart();return;
 }
 if(props.navigationPending||!targets.value.length||!microphoneSupported.value||busy.value||demoPlaying.value||midiTimed.value)return;
 if(hasUnexportedTake.value&&!window.confirm('Start a new recording? A completed recording will replace your unexported practice take.'))return;
 const request=++takeRequest;
 autoTuner.value=false;
 feedbackOpen.value=false;
 takePreparing.value=true;takeAudioNotice.value='';
 const click=takeHeadphones.value&&takeMetronome.value;
 const backing=takeHeadphones.value&&takeBacking.value&&hasTakeBacking.value;
 let ready:Promise<boolean>|undefined;
 if(click||backing)try{
  const ctx=takeOutput=new AudioContext();
  // Unlock speaker output on the Record gesture, before microphone permission.
  ready=new Promise(resolve=>{
   const deadline=setTimeout(()=>resolve(false),1800);
   void ctx.resume().then(()=>{clearTimeout(deadline);resolve(ctx.state==='running');},()=>{
    clearTimeout(deadline);resolve(false);
   });
  });
 }catch{takeAudioNotice.value='Headphone audio unavailable. Follow the silent beat guide.';}
 if(!listening.value)await startMicrophone();
 if(request!==takeRequest)return;
 if(!listening.value||!targets.value.length){cancelTake();return;}
 let output=takeOutput;
 if(output&&!(await ready)){
  if(request!==takeRequest)return;
  stopTakeOutput();output=null;
  takeAudioNotice.value='Headphone audio unavailable. Follow the silent beat guide.';
 }
 if(request!==takeRequest)return;
 let backingEvents:Awaited<ReturnType<typeof prepareTakeBacking>>=[];
 if(output&&backing)try{backingEvents=await prepareTakeBacking(output);}
 catch{if(request===takeRequest)takeAudioNotice.value='Backing track unavailable. The beat guide is still active.';}
 if(request!==takeRequest||!listening.value)return;
 const msPerBeat=60000/props.bpm,countIn=props.beatsPerMeasure;
 const totalBeats=(to.value-from.value+1)*countIn;
 if(output&&output.state!=='running'){
  stopTakeOutput();output=null;
  takeAudioNotice.value='Headphone audio unavailable. Follow the silent beat guide.';
 }
 const leadSeconds=output ? .08 : 0;
 const audioStart=(output?.currentTime??0)+leadSeconds+countIn*msPerBeat/1000;
 const now=performance.now();
 const startMs=output?practiceOutputTime(output,audioStart,now,headphoneSyncMs.value):now+countIn*msPerBeat;
 restart();
 take={startMs,msPerBeat,totalBeats,frames:[],targetIndex:0};
 takePreparing.value=false;
 recordingClock.value={startMs,msPerBeat,totalBeats};
 takeAudioActive.value=!!output&&(click||backingEvents.length>0);
 takeBeat.value=(now-startMs)/msPerBeat;
 if(output){
  const ctx=output,secondsPerBeat=msPerBeat/1000;
  ctx.addEventListener('statechange',()=>{
   if(takeOutput===ctx&&take&&ctx.state!=='running'){
    stopTakeOutput();
    takeAudioNotice.value='Headphone audio was interrupted. Follow the silent beat guide.';
   }
  });
  let nextEvent=0,nextClick=-countIn;
  // A bounded lookahead keeps long orchestrations from filling Web Audio's graph at once.
  const schedule=()=>{
   const limit=ctx.currentTime+.24;
   if(click)while(nextClick<totalBeats&&audioStart+nextClick*secondsPerBeat<=limit){
    const at=audioStart+nextClick*secondsPerBeat;
    if(at>=ctx.currentTime-.02)schedulePracticeTakeClick(ctx,at,nextClick%countIn===0);
    nextClick++;
   }
   while(nextEvent<backingEvents.length&&audioStart+backingEvents[nextEvent].onset<=limit){
    const event=backingEvents[nextEvent++],at=audioStart+event.onset;
    if(at>=ctx.currentTime-.02)try{event.render(at);}
    catch{takeAudioNotice.value='Part of the backing track could not play.';}
   }
   if((!click||nextClick>=totalBeats)&&nextEvent>=backingEvents.length){
    clearInterval(takeOutputTimer);takeOutputTimer=undefined;
   }
  };
  takeOutputTimer=setInterval(schedule,35);schedule();
 }
}
function finishTake(analysisHalfWindowMs:number){
 if(!take)return;
 const {frames,totalBeats}=take;
 const rangeStart=(from.value-1)*props.beatsPerMeasure;
 const performed=reprocessPitchFrames(frames,takePitchOptions,props.concertTranspose,totalBeats+takeLeadInBeats+takeReleaseBeats)
  .map(note=>({...note,startBeat:note.startBeat-takeLeadInBeats}));
 const expected=targets.value.map(note=>{
  const startBeat=Math.max(0,note.start-rangeStart);
  return {startBeat,durationBeats:Math.min(note.duration,totalBeats-startBeat),
   soundingDurationBeats:Math.min(analysisDuration.value==='tango'?noteSoundingDuration(note):note.duration,totalBeats-startBeat),
   pitch:targetPitch(note)};
 });
 const alignment=alignLearnTake(expected,performed,allowAnyOctave.value);
 takeResult.value=alignment;
 feedbackOpen.value=true;
 feedbackFilter.value='all';
 takePlaybackMode.value=performed.length?'take':'score';takePlaybackMeasure.value=null;takeLoop.value=false;
 takeExport.value={
  version:1,song:props.songTitle,instrument:props.instrument,recordedAt:new Date().toISOString(),
  build:import.meta.env.VITE_APP_BUILD_SHA||'',
  measureRange:{from:from.value,to:to.value,beatsPerMeasure:props.beatsPerMeasure},
  settings:{bpm:props.bpm,referenceHz:referenceHz.value,concertTranspose:props.concertTranspose,
   allowAnyOctave:allowAnyOctave.value,staff:props.grandStaff?staff.value:'all',
   chordTarget:chordTarget.value,sensitivity:sensitivity.value,durationBasis:analysisDuration.value},
  timing:{beatZero:'Start of selected range after count-in',frameMidi:'Fractional sounding MIDI',
   noteMidi:'Written MIDI',leadInBeats:takeLeadInBeats,releaseBeats:takeReleaseBeats,analysisHalfWindowMs},
  postprocessOptions:takePitchOptions,expected,detected:performed,alignment,
  pitchFrames:frames.map(frame=>({...frame,beat:frame.beat===null?null:frame.beat-takeLeadInBeats})),
 };
 const saved=takeExport.value;
 // The reference and settings identify the local best; no detected events or frames are stored.
 takeBest.value=recordPracticeBest(practiceBestStorage(),[
  saved.song,saved.instrument,saved.measureRange,saved.settings,
  saved.expected.map(n=>[n.pitch,n.startBeat,n.durationBeats,n.soundingDurationBeats]),
  saved.postprocessOptions,takeHeadphones.value&&takeBacking.value&&hasTakeBacking.value,
  takeHeadphones.value&&takeMetronome.value,
 ],takeScore.value);
 cancelTake();
 if(takeHeadphones.value&&listening.value)stopMicrophone();
 restart();armed=false;
}
function scoreLocation(beat:number){
 const range=takeExport.value?.measureRange;
 if(!range)return '—';
 const {from:first,to:last,beatsPerMeasure:beats}=range;
 if(beat<0)return `Before m${first}`;
 if(beat>=(last-first+1)*beats)return `After m${last}`;
 const measure=Math.floor(beat/beats);
 return `${first+measure} · ${(1+beat-measure*beats).toFixed(2)}`;
}
function signed(value:number,unit:string,precision=2){
 const number=Number(value.toFixed(precision));
 return `${number>0?'+':''}${number.toFixed(precision)}${unit}`;
}
function stopMicrophone(){
 clearGesture();
 if(take||takePreparing.value){cancelTake();restart();}
 generation++;
 if(frame)cancelAnimationFrame(frame);
 frame=0;
 stream?.getTracks().forEach(t=>t.stop());stream=null;
 try{source?.disconnect();analyser?.disconnect();silence?.disconnect();}catch{/* Already disconnected. */}
 source=null;analyser=null;silence=null;
 const previous=audio;audio=null;
 if(previous)void previous.close().catch(()=>{});
 listening.value=false;busy.value=false;inputDb.value=null;
 frequency.value=null;detectedMidi.value=null;
 resetVoiceSustain();lastVoiceAttack=null;heldProgress.value=0;
 stableSince=0;armed=true;accepted.value=false;
 micStatus.value='Microphone off';
}
async function startMicrophone(){
 disableTutor();
 midiRequest++;midiRequestPending.value=false;midiPractice.value=false;clearMidiPractice();
 if(listening.value){stopMicrophone();return;}
 if(!microphoneSupported.value||busy.value)return;
 if(!navigator.mediaDevices?.getUserMedia){micStatus.value='Microphone is unavailable in this browser.';return;}
 const id=++generation;
 busy.value=true;micStatus.value='Requesting microphone permission…';
 let acquired:MediaStream|null=null;
 let ctx:AudioContext|null=null;
 try{
  acquired=await navigator.mediaDevices.getUserMedia({
   audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false
  });
  if(id!==generation){acquired.getTracks().forEach(t=>t.stop());return;}
  ctx=new AudioContext();
  if(ctx.state==='suspended')await ctx.resume();
  if(id!==generation){acquired.getTracks().forEach(t=>t.stop());void ctx.close();return;}
  const input=ctx.createMediaStreamSource(acquired);
  const lowRegister=family.value==='Contrabass'||family.value==='Piano'||family.value==='Bandoneon'||family.value==='Voice'||family.value==='Guitar';
  const sampleRate=ctx.sampleRate;
  const stride=lowRegister?Math.max(2,Math.round(sampleRate/24000)):1;
  const meter=ctx.createAnalyser();meter.fftSize=lowRegister&&sampleRate>50000?8192:4096;meter.smoothingTimeConstant=0;
  const mute=ctx.createGain();mute.gain.value=0;
  input.connect(meter);meter.connect(mute);mute.connect(ctx.destination);
  stream=acquired;acquired=null;audio=ctx;ctx=null;source=input;analyser=meter;silence=mute;
  listening.value=true;busy.value=false;micStatus.value='Listening';
  const samples=new Float32Array(meter.fftSize);
  const normalized=new Float32Array(Math.floor(samples.length/stride));
  const minHz=lowRegister?24:65;
  const maxHz=family.value==='Piano'?4500:2000;
  const analysisHalfWindowMs=500*meter.fftSize/input.context.sampleRate;
  // Keep the longer pitch window for low notes, but measure release from
  // a centered 20 ms window so a loud attack cannot mask a nearby release.
  const levelCenter=Math.floor(samples.length/2);
  const levelRadius=Math.min(levelCenter,Math.max(1,Math.floor(sampleRate*.010)));
  const tick=(time:number)=>{
   if(id!==generation||!listening.value)return;
   if(take){
    const beat=(time-take.startMs)/take.msPerBeat;
    takeBeat.value=beat;
    const absoluteBeat=(from.value-1)*props.beatsPerMeasure+Math.max(0,beat);
    while(take.targetIndex+1<targets.value.length&&targets.value[take.targetIndex+1].start<=absoluteBeat+1e-6)take.targetIndex++;
    cursor.value=take.targetIndex;
   }
   if(time-lastAnalyzed>=(take||!autoTuner.value&&(slideSpec.value||current.value?.vibrato)?28:55)){
    lastAnalyzed=time;
    meter.getFloatTimeDomainData(samples);
    let rms2=0;
    for(const sample of samples)rms2+=sample*sample;
    const rms=Math.sqrt(rms2/samples.length);
    const levelDb=rms>0?20*Math.log10(rms):-90;
    inputDb.value=Math.max(-90,Math.round(levelDb));
    const gain=levelDb>=inputThreshold.value?Math.min(100,0.08/rms):0;
    if(gain)for(let i=0;i<normalized.length;i++){
     let sum=0;
     for(let j=0;j<stride;j++)sum+=samples[i*stride+j];
     normalized[i]=sum*gain/stride;
    }
    const reading=gain&&!demoPlaying.value&&time>=demoTailUntil?detectMonophonicPitch(normalized,sampleRate/stride,minHz,maxHz):null;
    frequency.value=reading?.frequency??null;
    const midi=reading?practiceMidi(reading.frequency,referenceHz.value):null;
    detectedMidi.value=midi!==null&&reading&&reading.clarity>=0.7?Math.round(midi):null;
    if(gestureNote!==current.value){gestureNote=current.value;clearGesture();}
    if(take||autoTuner.value||demoPlaying.value||time<demoTailUntil){clearGesture();resetVoiceSustain();lastVoiceAttack=null;}
    if(lastVoiceAttack){
     const lastCents=reading&&detectedMidi.value!==null?
      deviationCents(reading.frequency,lastVoiceAttack.pitch,referenceHz.value,allowAnyOctave.value):null;
     const nextCents=lastCents!==null&&reading&&targetMidi.value!==null&&
      !matchesPracticePitch(lastVoiceAttack.pitch,targetMidi.value,allowAnyOctave.value)?
       deviationCents(reading.frequency,targetMidi.value,referenceHz.value,allowAnyOctave.value):null;
     const reachesNext=lastCents!==null&&nextCents!==null&&isVoiceLegatoTransition(lastCents,nextCents,practiceTolerance.value);
     lastVoiceAttack.transitionSince=reachesNext?(lastVoiceAttack.transitionSince??time):null;
     const legato=lastVoiceAttack.transitionSince!==null&&time-lastVoiceAttack.transitionSince>=50;
     if(legato||time-lastVoiceAttack.time>VOICE_RELEASE_GAP_MS||lastCents!==null&&Math.abs(lastCents)>=VOICE_MAX_EXCURSION_CENTS){
      lastVoiceAttack=null;armed=true;accepted.value=false;heldProgress.value=0;resetVoiceSustain();
     }else if(lastCents!==null)lastVoiceAttack.time=time;
    }
    if(take){
     const beat=(time-take.startMs)/take.msPerBeat;
     const sampleBeat=beat-analysisHalfWindowMs/take.msPerBeat;
     if(sampleBeat>=take.totalBeats+takeReleaseBeats)finishTake(analysisHalfWindowMs);
     else{
      if(sampleBeat>=-takeLeadInBeats){
       let shortEnergy=0;
       for(let i=levelCenter-levelRadius;i<levelCenter+levelRadius;i++)shortEnergy+=samples[i]*samples[i];
       const releaseDbfs=shortEnergy>0?10*Math.log10(shortEnergy/(levelRadius*2)):-90;
       take.frames.push({
        timeSeconds:(time-take.startMs-analysisHalfWindowMs)/1000,beat:sampleBeat+takeLeadInBeats,
        midi,
        clarity:reading?.clarity??null,levelDbfs:levelDb,releaseDbfs,
       });
      }
     }
    }else if(autoTuner.value){stableSince=0;heldProgress.value=0;accepted.value=false;armed=true;}
    else if(demoPlaying.value||time<demoTailUntil){stableSince=0;heldProgress.value=0;}
    else if(lastVoiceAttack){ /* Wait for a new sung attack, even if the next note is short. */ }
    else if(!current.value){
     stableSince=0;
     const last=targets.value.at(-1);
     const lastCents=last&&reading?deviationCents(reading.frequency,targetPitch(last)+props.concertTranspose,referenceHz.value,allowAnyOctave.value):null;
     if(detectedMidi.value===null||lastCents===null||Math.abs(lastCents)>practiceTolerance.value)armed=true;
    }
    else if(slideTarget.value.kind==='manual'){stableSince=0;heldProgress.value=0;accepted.value=false;clearGesture();}
    else if(slideSpec.value||current.value.vibrato){
     const note=current.value,spec=slideSpec.value;
     if(!reading||reading.clarity<.65||midi===null){
      if(gestureTrace.length&&time-gestureTrace[gestureTrace.length-1].time>150){clearGesture();heldProgress.value=0;armed=true;accepted.value=false;}
     }else{
      if(!armed&&(spec?Math.abs(midi-spec.start)<=slideEndpointTolerance(spec,practiceTolerance.value):Math.abs(midi-targetMidi.value!)>1)){armed=true;accepted.value=false;clearGesture();}
      if(armed){
       const windowMs=spec?Math.max(700,spec.durationMs*2.5):Math.max(900,requiredHoldMs.value);
       if(gestureTrace.length&&time-gestureTrace[gestureTrace.length-1].time>150)clearGesture();
       gestureTrace.push({time,pitch:midi});
       gestureTrace=gestureTrace.filter(f=>time-f.time<=windowMs);
       let complete=false;
       if(spec){
        const evidence=slideEvidence(gestureTrace,spec,practiceTolerance.value);
        heldProgress.value=evidence.progress;gestureStatus.value=evidence.progress>0?'Glissando':slidePrompt.value;complete=evidence.complete;
       }else{
        const near=gestureTrace.filter(f=>Math.abs(f.pitch-targetMidi.value!)<=.85);
        const elapsed=near.length?time-near[0].time:0;
        heldProgress.value=Math.min(.95,elapsed/Math.max(500,requiredHoldMs.value));
        gestureStatus.value='Vibrato';
        complete=near.length>=12&&near.length===gestureTrace.length&&elapsed>=Math.min(1000,Math.max(500,requiredHoldMs.value))&&hasLikelyVibrato(near.map(f=>({time:f.time/1000,pitch:f.pitch})));
        if(Math.abs(midi-targetMidi.value!)>.85){clearGesture();heldProgress.value=0;}
       }
       if(complete){
        accepted.value=true;heldProgress.value=1;stableSince=0;armed=false;gestureStatus.value=spec?'Glissando OK':'Vibrato OK';
        completedTargets.value.add(note);
        if(autoAdvance.value&&cursor.value<targets.value.length){cursor.value++;clearGesture();if(spec){accepted.value=false;heldProgress.value=0;}}
       }
      }
     }
    }
    else if(voiceVibratoActive.value){
     const raw=detectedMidi.value!==null&&reading&&targetMidi.value!==null?
      deviationCents(reading.frequency,targetMidi.value,referenceHz.value,allowAnyOctave.value):null;
     const evidence=voiceSustain.sample(time,raw,practiceTolerance.value);
     voiceCenter.value=evidence.center;
     voiceDifferentNote.value=evidence.differentNote;
     if(evidence.release){
      armed=true;accepted.value=false;heldProgress.value=0;
     }else if(armed){
      heldProgress.value=Math.min(1,evidence.heldMs/requiredHoldMs.value);
      if(evidence.heldMs>=requiredHoldMs.value){
       accepted.value=true;armed=false;
       if(targetMidi.value!==null)lastVoiceAttack={pitch:targetMidi.value,time,transitionSince:null};
       completedTargets.value.add(current.value);
       if(autoAdvance.value&&cursor.value<targets.value.length){cursor.value++;if(current.value)heldProgress.value=0;}
      }
     }
    }
    else if(detectedMidi.value===null||!nearTarget.value){
     stableSince=0;armed=true;accepted.value=false;
    }else if(armed){
     if(!stableSince)stableSince=time;
     heldProgress.value=Math.min(1,(time-stableSince)/requiredHoldMs.value);
      if(time-stableSince>=requiredHoldMs.value){
      accepted.value=true;heldProgress.value=1;stableSince=0;armed=false;
      completedTargets.value.add(current.value);
      if(autoAdvance.value&&cursor.value<targets.value.length)cursor.value++;
     }
    }
   }
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
 }catch(error){
  acquired?.getTracks().forEach(t=>t.stop());
  if(ctx)void ctx.close().catch(()=>{});
  if(id===generation){stopMicrophone();micStatus.value='Microphone could not start: '+String(error);}
 }
}
const midiPractice=ref(false);
const midiTimingResult=ref('');
const midiRequestPending=ref(false);
let midiTimedStart=0;
let midiTimedMsPerBeat=0;
let midiTimedLength=0;
let midiTimedFrame=0;
let midiTimedTimer:ReturnType<typeof setTimeout>|undefined;
let midiTimedNotes:PlayedMidiNote[]=[];
let midiTimedTargets:ExpectedMidiNote[]=[];
const midiTimedHeld=new Map<string,PlayedMidiNote[]>();
const midiRelevantNotes=computed(()=>practiceRange.value.filter(n=>!n.xmlTieContinuation&&
 (!props.grandStaff||staff.value==='all'||partStaffForNote(n,props.instrument,props.staffSplit,0,
  bandoneonProfileForPart(props.project,props.instrument))===(staff.value==='upper'?1:2))));
const midiTargets=computed(()=>{
 const start=(from.value-1)*props.beatsPerMeasure;
 return normalizeMidiTargets(midiRelevantNotes.value.flatMap(n=>[n.pitch,...(n.gesture?.partner?.slice(0,1).map(p=>p.pitch)??[])]
  .map(pitch=>({pitch:pitch+props.concertTranspose,beat:Math.max(0,n.start-start),duration:noteSoundingDuration(n)}))));
});
const midiTimedProgress=computed(()=>{
 const beat=midiTimedBeat.value;
 if(beat===null)return '';
 if(beat<0)return 'Count in · beat '+Math.min(props.beatsPerMeasure,Math.max(1,Math.floor(props.beatsPerMeasure+beat)+1))+' of '+props.beatsPerMeasure;
 if(beat>=midiTimedLength)return 'Release held keys';
 return 'Measure '+(from.value+Math.floor(beat/props.beatsPerMeasure))+' · beat '+(Math.floor(beat%props.beatsPerMeasure)+1);
});
function cancelMidiTimed(){
 clearTimeout(midiTimedTimer);cancelAnimationFrame(midiTimedFrame);
 midiTimed.value=false;midiTimedBeat.value=null;midiTimedHeld.clear();
}
function finishMidiTimed(){
 if(!midiTimed.value)return;
 const stats=assessTimedMidi(midiTimedTargets,midiTimedNotes,midiTimedStart,midiTimedMsPerBeat,performance.now());
 midiTimingResult.value=stats.matched+' / '+midiTimedTargets.length+' notes matched · '+stats.missed+' missed · '+stats.extra+
  ' extra'+(stats.matched?' · mean onset error '+stats.meanOnsetMs+' ms · mean duration error '+stats.meanDurationMs+' ms':'');
 cancelMidiTimed();clearMidiKeys();
}
function startMidiTimed(){
 if(midiTimed.value){finishMidiTimed();return;}
 if(props.navigationPending||!midiPractice.value||!midiInputId.value||demoPlaying.value||takeBeat.value!==null||!midiTargets.value.length)return;
 clearMidiKeys();midiTimedNotes=[];midiTimedTargets=midiTargets.value;midiTimingResult.value='';
 midiTimedMsPerBeat=60000/props.bpm;
 midiTimedLength=(to.value-from.value+1)*props.beatsPerMeasure;
 midiTimedStart=performance.now()+props.beatsPerMeasure*midiTimedMsPerBeat;
 midiTimed.value=true;midiTimedBeat.value=-props.beatsPerMeasure;
 const follow=()=>{
  if(!midiTimed.value)return;
  midiTimedBeat.value=(performance.now()-midiTimedStart)/midiTimedMsPerBeat;
  midiTimedFrame=requestAnimationFrame(follow);
 };
 midiTimedFrame=requestAnimationFrame(follow);
 midiTimedTimer=setTimeout(finishMidiTimed,(midiTimedLength+props.beatsPerMeasure)*midiTimedMsPerBeat+500);
}

const midiHeld=ref<number[]>([]);
const midiKeys=new Map<string,number>();
const freshMidiKeys=new Set<number>();
let midiAcceptedTarget:Note|null=null;
const midiExpected=computed(()=>{
 const n=current.value;if(!n)return [];
 const start=(from.value-1)*props.beatsPerMeasure;
 return midiTargets.value.filter(note=>Math.abs(note.beat-Math.max(0,n.start-start))<1e-6).map(note=>note.pitch);
});
const midiMissing=computed(()=>midiExpected.value.filter(p=>!midiHeld.value.includes(p)));
const midiExtra=computed(()=>midiHeld.value.filter(p=>!midiExpected.value.includes(p)));
const pianoHarmony=computed(()=>{
 const timed=demoBeat.value??takeBeat.value??midiTimedBeat.value;
 const beat=timed===null?guideNote.value?.start??null:(timed<0?null:(from.value-1)*props.beatsPerMeasure+timed);
 return pianoPracticeHarmony(props.project?.bars??[],props.beatsPerMeasure,beat);
});
const pianoFeedback=computed(()=>pianoPracticeFeedback({
 target:midiTimed.value?null:diagramTarget.value,context:guideNote.value&&!midiTimed.value?exercise.value.chords.get(guideNote.value)??[]:[],
 transpose:props.concertTranspose,
 ...(listening.value&&!demoPlaying.value&&!autoTuner.value?{heard:detectedMidi.value}:{}),
 ...(midiPractice.value&&!midiTimed.value&&!demoPlaying.value?{midi:{expected:midiExpected.value,held:midiHeld.value,
  missing:midiMissing.value,extra:midiExtra.value,fresh:freshMidiKeys}}:{}),
}));
function clearMidiKeys(){midiKeys.clear();midiHeld.value=[];freshMidiKeys.clear();midiAcceptedTarget=null;}
function clearMidiPractice(){clearMidiKeys();cancelMidiTimed();midiTimingResult.value='';}
let midiRequest=0;
async function toggleMidiPractice(){
 disableTutor();
 if(midiPractice.value||midiRequestPending.value){midiRequest++;midiRequestPending.value=false;midiPractice.value=false;clearMidiPractice();return;}
 stopMicrophone();
 const request=++midiRequest;
 midiRequestPending.value=true;
 await enableMidi();
 if(request!==midiRequest)return;
 midiRequestPending.value=false;
 midiPractice.value=!!midiInputId.value;
}
watch([midiTargets,()=>props.instrument,()=>props.bpm],clearMidiPractice);
watch(cursor,()=>{freshMidiKeys.clear();midiAcceptedTarget=null;},{flush:'sync'});
watch(demoPlaying,playing=>{if(playing)clearMidiPractice();});
const unsubscribeMidi=subscribeMidi(event=>{
 if(event.kind==='reset'){clearMidiPractice();return;}
 if(!midiPractice.value||demoPlaying.value||takeBeat.value!==null||event.kind==='pedal')return;
 if(midiTimed.value){
  const end=midiTimedStart+midiTimedLength*midiTimedMsPerBeat;
  if(event.kind==='off'||(event.time>=midiTimedStart-midiTimedMsPerBeat*.5&&event.time<end))
   recordMidiPracticeKey(midiTimedNotes,midiTimedHeld,{...event,kind:event.kind});
  return;
 }
 const key=event.channel+':'+event.pitch;
 if(event.kind==='on'){midiKeys.set(key,event.pitch);freshMidiKeys.add(event.pitch);}
 else midiKeys.delete(key);
 midiHeld.value=[...new Set(midiKeys.values())].sort((a,b)=>a-b);
 const target=current.value;
 if(!target||slideTarget.value.kind!=='note'||midiAcceptedTarget===target||!midiExpected.value.length||midiMissing.value.length||
  midiExtra.value.length||!midiExpected.value.every(p=>freshMidiKeys.has(p)))return;
 midiAcceptedTarget=target;
 completedTargets.value.add(target);
 accepted.value=true;heldProgress.value=1;
 if(autoAdvance.value)cursor.value++;
});
// Step practice without microphone or MIDI. It trains note choice and
// physical position, not acoustic intonation, bellows pressure or bowing.
const TUTOR_TAP_SECONDS=.085;
type HeldTutorKey={pitch:number;practiceMatch?:boolean;location?:TutorLocation;tapReleased?:boolean;audioPlayed?:boolean;audioStart?:number;release?:(when?:number)=>void};
const tutorDirections=ref<BellowsDirection>('pull');
const tutorPointers=new Map<number,HeldTutorKey>();
const tutorHeld=ref<number[]>([]);
const tutorHeldButtons=ref<string[]>([]);
const pianoTutorHeldFeedback=shallowRef(new Map<number,boolean>());
const tutorAvailable=computed(()=>family.value!=='Bandoneon'||!!physicalLayout.value&&!provisionalLayout.value);
const tutorRegisterPitches=computed(()=>[...new Set(practiceRange.value.map(n=>n.pitch+props.concertTranspose))]);
const tutorInputBlocked=computed(()=>demoPlaying.value||takeBeat.value!==null||!tutorEnabled.value);
const pianoFingering=computed(()=>{
 if(family.value!=='Piano'||!showPianoFingers.value||demoPlaying.value||takeBeat.value!==null||midiTimed.value||!current.value)return null;
 const options={part:props.instrument,split:props.staffSplit,grandStaff:props.grandStaff,
  staff:props.grandStaff?staff.value:'all' as const,transpose:tutorEnabled.value?props.concertTranspose:0};
 const hints=(note:Note|undefined)=>pianoPracticeHints(practiceRange.value,note,{
  ...options,target:midiPractice.value||!note?undefined:targetPitch(note),
 });
 return {current:hints(current.value),next:hints(targets.value[cursor.value+1])};
});
const tutorHarmonicTouch=computed(()=>{
 const position=family.value==='Guitar'?guitarTargetPosition.value:undefined;
 return position?.harmonic&&position.pitch===targetMidi.value?position:undefined;
});
const tutorExpected=computed<TutorTarget|undefined>(()=>{
 const n=current.value,pitch=targetMidi.value;
 if(!n||pitch===null)return undefined;
 if(family.value==='Bandoneon'){
  const authored=n.staffOverride??n.xmlStaff,chosen=props.grandStaff?staff.value:'all';
  const hand=chosen==='upper'?'right':chosen==='lower'?'left':authored===1?'right':authored===2?'left':undefined;
  return {pitch,hand,direction:n.bellowsDirection??activeBellowsFrame.value?.direction??undefined,buttonId:n.bandoneonButtonId};
 }
 if(family.value==='Guitar')return {pitch,stringMidi:followGuitarFret.value?guitarTargetPosition.value?.stringMidi:undefined};
 const stringMidi=pitch===n.pitch+props.concertTranspose&&['Violin','Contrabass'].includes(family.value)?n.stringMidi:undefined;
 return {pitch,stringMidi};
});
const expressiveTutor=ref(false);
const expressiveTutorFamily=computed(()=>{
 if(family.value==='Guitar')return 'Guitar' as const;
 if(family.value==='Violin'||family.value==='Contrabass')return 'BowedStrings' as const;
 if(family.value==='Bandoneon'&&physicalLayout.value&&!provisionalLayout.value)return 'Bandoneon' as const;
});
const expressiveTutorCue=computed<InstrumentPracticeCue|undefined>(()=>{
 const expected=tutorExpected.value;
 return expected?{...expected,fret:guitarTargetPosition.value?.fret,harmonicTouch:tutorHarmonicTouch.value}:undefined;
});
const expressiveTutorInput=ref<{cancelGestures:()=>void}|null>(null);
function playExpressiveTutorNote(event:RecordSurfaceAttack){
 if(tutorInputBlocked.value)return;
 if(tutorHarmonicTouch.value&&event.guitarTechnique!=='natural-harmonic'){
  accepted.value=false;heldProgress.value=0;tutorFeedbackCorrect.value=false;tutorFeedback.value='Touch the marked harmonic fret';
  return;
 }
 judgeTutorKey(event.pitch,interactiveTutorLocation(event));
}
function toggleExpressiveTutor(){
 if(!expressiveTutorFamily.value)return;
 resetTutorStep();expressiveTutor.value=!expressiveTutor.value;
}
const tutorPrompt=computed(()=>{
 const target=tutorExpected.value;
 if(!target)return done.value?'Pass complete':'No practice notes';
 if(slideTarget.value.kind!=='note')return 'Slide not assessed on screen · Skip';
 const position=family.value==='Guitar'&&followGuitarFret.value?guitarTargetPosition.value:undefined;
 return 'Play '+pitchLabel(target.pitch)+(position?' · string '+position.stringNumber+' · '+(position.harmonic?'touch harmonic at fret '+position.fret:position.fret?'fret '+position.fret:'open'):'');
});
let tutorAudio:AudioContext|undefined;
let tutorAcceptedTarget:Note|null=null;
function syncTutorHeld(){
 tutorHeld.value=[...tutorPointers.values()].map(n=>n.pitch);
 tutorHeldButtons.value=[...tutorPointers.values()].flatMap(n=>n.location?.buttonId?[n.location.buttonId]:[]);
 if(family.value==='Piano')pianoTutorHeldFeedback.value=new Map([...tutorPointers.values()].flatMap(n=>n.practiceMatch===undefined?[]:[[n.pitch,n.practiceMatch]]));
}
function resetTutorHeld(){
 expressiveTutorInput.value?.cancelGestures();
 for(const key of tutorPointers.values())key.release?.();
 tutorPointers.clear();syncTutorHeld();
}
function disableTutor(){
 tutorEnabled.value=false;resetTutorHeld();tutorFeedback.value='';tutorFeedbackCorrect.value=false;
 const previous=tutorAudio;tutorAudio=undefined;
 if(previous){stopBandoneonVoices(previous);stopVoiceGuide(previous);stopBowedInputAudio(previous);void previous.close().catch(()=>{});}
}
function toggleTutor(){
 if(tutorEnabled.value){disableTutor();return;}
 if(!tutorAvailable.value||demoPlaying.value||takeBeat.value!==null||busy.value)return;
 stopMicrophone();
 midiRequest++;midiRequestPending.value=false;midiPractice.value=false;clearMidiPractice();
 tutorFeedback.value='';tutorFeedbackCorrect.value=false;tutorAcceptedTarget=null;
 tutorEnabled.value=true;
 if(!showDiagram.value)toggleDisplay('diagram');
 if(tutorExpected.value?.direction)tutorDirections.value=tutorExpected.value.direction;
}
function judgeTutorKey(pitch:number,location?:TutorLocation){
 const target=current.value,expected=tutorExpected.value;
 if(!target||!expected)return;
 if(slideTarget.value.kind!=='note'){tutorFeedbackCorrect.value=false;accepted.value=false;heldProgress.value=0;tutorFeedback.value='Slide not assessed on screen · Skip';return;}
 const match=matchTutorPress(pitch,location,expected);
 tutorFeedbackCorrect.value=match==='correct';
 if(match!=='correct'){
  accepted.value=false;heldProgress.value=0;
  tutorFeedback.value=match==='direction'?'Use '+expected.direction+' for '+pitchLabel(expected.pitch):
   match==='hand'?'Use the '+expected.hand+' hand':
   match==='string'?'Use the '+pitchLabel(expected.stringMidi!)+' string':
   match==='button'?'Use the marked button':'Played '+pitchLabel(pitch)+' · try '+pitchLabel(expected.pitch);
  return;
 }
 tutorFeedback.value='Correct · '+pitchLabel(pitch);
 accepted.value=true;heldProgress.value=1;
 if(tutorAcceptedTarget===target)return;
 tutorAcceptedTarget=target;completedTargets.value.add(target);
 if(autoAdvance.value)cursor.value++;
}
function soundTutorKey(key:HeldTutorKey,pointer?:number){
 try{
  const ctx=tutorAudio??=new AudioContext(),instrument=props.instrument;
  const play=()=>{
   if(tutorAudio!==ctx||key.audioPlayed)return;
   const held=pointer!==undefined&&tutorPointers.get(pointer)===key;
   if(pointer!==undefined&&!held&&!key.tapReleased)return;
   key.audioPlayed=true;
   const now=ctx.currentTime;
   const guitarSampleBase=props.audioEngine!=='synth'&&family.value==='Guitar'?import.meta.env.BASE_URL:undefined;
   const location=family.value==='Guitar'?guitarSampleLocation(key.pitch,key.location?.stringMidi):{};
   if(guitarSampleBase!==undefined)void prepareGuitarSamplePilot(ctx,guitarSampleBase);
   const event={...location,pitch:key.pitch,onsetSeconds:0,durationSeconds:.25,velocity:84,
    guitarTechnique:key.location?.harmonic?'natural-harmonic' as const:undefined};
   if(family.value==='Bandoneon'){
    const voice=playBandoneonNote(ctx,instrument,event,now,{hand:key.location?.hand,direction:key.location?.direction,referenceHz:referenceHz.value,held,gainDb:-4});
    if(held){key.release=voice?.release;key.audioStart=now;}
   }else if(localBowedFamily(instrument)){
    const base=props.audioEngine!=='synth'?import.meta.env.BASE_URL:undefined;
    const technique=props.resolveTechnique&&current.value?props.resolveTechnique(current.value):current.value?.technique;
    const style=usesPizzicatoBank(instrument,technique)?'pizzicato':'arco';
    if(base)void prepareLocalBowed(ctx,base,instrument,[{pitch:key.pitch,stringMidi:key.location?.stringMidi,technique:style}]);
    const voice=playBowedInputAudio(ctx,{instrument,pitch:key.pitch,velocity:84,technique:style,
     referenceHz:referenceHz.value,stringMidi:key.location?.stringMidi,durationSeconds:held?undefined:.25},now,learnRoomInput(ctx),base);
    if(held){key.release=voice?.release;key.audioStart=now;}
   }else renderPracticePreview(ctx,event,now,instrument,referenceHz.value,[],[],guitarSampleBase);
  };
  if(ctx.state==='running')play();
  else void ctx.resume().then(play).catch(()=>{/* Pitch feedback does not require a working audio device. */});
 }catch{/* Audio can be unavailable; step practice still works. */}
}
function tutorKeyDown(event:PointerEvent,pitch:number,location?:TutorLocation){
 if(tutorInputBlocked.value||event.button!==0||tutorPointers.has(event.pointerId))return;
 const key:HeldTutorKey={pitch,location,practiceMatch:family.value==='Piano'&&tutorExpected.value?pitch===tutorExpected.value.pitch:undefined};
 tutorPointers.set(event.pointerId,key);syncTutorHeld();
 try{(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);}catch{/* Pointer already lifted. */}
 soundTutorKey(key,event.pointerId);judgeTutorKey(pitch,location);
}
function tutorKeyUp(event:PointerEvent){
 const key=tutorPointers.get(event.pointerId);
 if(!key)return;
 key.tapReleased=event.type==='pointerup';
 const releaseAt=key.tapReleased&&key.audioStart!==undefined&&tutorAudio
  ?Math.max(tutorAudio.currentTime,key.audioStart+TUTOR_TAP_SECONDS):undefined;
 key.release?.(releaseAt);tutorPointers.delete(event.pointerId);syncTutorHeld();
 if(key.tapReleased&&!key.audioPlayed&&event.pointerType&&event.pointerType!=='mouse')
  soundTutorKey(key,event.pointerId);
}
function playTutorSmartPad(pad:SmartPad){
 if(tutorInputBlocked.value||pad.tones.length!==1)return;
 const n=pad.tones[0];
 const location:TutorLocation={stringMidi:n.stringMidi,buttonId:n.bandoneonButtonId,direction:n.bellowsDirection,
  hand:n.staffOverride===1?'right':n.staffOverride===2?'left':undefined};
 soundTutorKey({pitch:n.pitch,location});
 judgeTutorKey(n.pitch,location);
}
function tutorKeyTap(event:MouseEvent,pitch:number,location?:TutorLocation){
 if(tutorInputBlocked.value||event.detail!==0)return;
 soundTutorKey({pitch,location});judgeTutorKey(pitch,location);
}
function tutorBandoneonDown(event:PointerEvent,button:BandoneonButton){
 const {pitch,location}=tutorBandoneonPress(button,tutorDirections.value);tutorKeyDown(event,pitch,location);
}
function tutorBandoneonTap(event:MouseEvent,button:BandoneonButton){
 const {pitch,location}=tutorBandoneonPress(button,tutorDirections.value);tutorKeyTap(event,pitch,location);
}
function tutorBellowsDirection(direction:BellowsDirection){if(!tutorPointers.size)tutorDirections.value=direction;}
function resetTutorStep(){
 resetTutorHeld();tutorAcceptedTarget=null;tutorFeedback.value='';tutorFeedbackCorrect.value=false;
}
function restartTutor(){resetTutorStep();restart();}
function skipTutorNote(){resetTutorStep();moveCursor(1);}

watch(cursor,()=>{tutorAcceptedTarget=null;},{flush:'sync'});
watch([targets,()=>props.concertTranspose,demoPlaying],resetTutorStep);
watch([showDiagram,tutorAvailable],([diagram,available])=>{if(!diagram||!available)disableTutor();});
onBeforeUnmount(()=>{disableTutor();midiRequest++;cancelMidiTimed();unsubscribeMidi();clearTimeout(repeatTimer);stopDemo();stopMicrophone();});
</script>
<template>
 <section class="learn-workspace" :class="{'learn-workspace-score':showScore}" aria-label="Learn instrument notes">
  <Teleport to="#practice-learn-controls">
  <div class="learn-topline" :class="{'learn-piano-topline':family==='Piano'}">
   <div class="learn-view-controls">
    <div v-show="!feedbackOpen" class="learn-display-options" role="group" aria-label="Practice display">
     <button v-for="option in displayOptions" :key="option.value" type="button"
      :class="[(option.value==='score'?scoreEnabled:option.value==='diagram'?diagramEnabled:guideEnabled)?'primary':'secondary',{'learn-lyrics-toggle':option.value==='diagram'&&family==='Voice'&&!tutorEnabled}]" :aria-pressed="option.value==='score'?scoreEnabled:option.value==='diagram'?diagramEnabled:guideEnabled" :aria-label="option.value==='diagram'&&family==='Voice'?voiceDiagramLabel:option.label" :title="option.value==='diagram'&&family==='Voice'?voiceDiagramLabel:option.label" @click="toggleDisplay(option.value)">
      <AppIcon :name="option.value==='diagram'&&family==='Voice'&&!tutorEnabled?'lyrics':option.icon"/>
      <span v-if="option.value==='diagram'&&family==='Voice'&&!tutorEnabled">Lyrics</span>
     </button>
    </div>
    <button v-if="tutorAvailable&&!feedbackOpen" type="button" class="secondary learn-tutor-toggle" :class="{'primary':tutorEnabled}"
      :aria-pressed="tutorEnabled" :disabled="busy||demoPlaying||takeBeat!==null||midiTimed"
      aria-label="Play on screen" title="Play on screen" @click="toggleTutor"><AppIcon name="fingerboard"/></button>
    <div class="learn-transport-controls" role="group" aria-label="Exercise playback and recording">
      <button type="button" class="secondary" :disabled="!targets.length||takeBeat!==null||takePreparing||midiTimed||busy||auditionPlaying" :aria-pressed="demoPlaying&&!auditionPlaying" :aria-label="demoPlaying&&!auditionPlaying?'Stop preview':'Listen to notes'" :title="demoPlaying&&!auditionPlaying?'Stop preview':'Listen to notes'" @click="listenToNotes"><AppIcon :name="demoPlaying&&!auditionPlaying?'square':'play'"/></button>
      <button v-if="takeExport?.detected.length" type="button" class="secondary learn-audition-toggle" :class="{'primary':auditionPlaying}"
       :disabled="takeBeat!==null||takePreparing||midiTimed||busy||demoPlaying&&!auditionPlaying" :aria-pressed="auditionPlaying"
       :aria-label="auditionPlaying?'Stop take audition':'Audition detected notes'" :title="auditionPlaying?'Stop take audition':'Audition detected notes (synthesized)'"
       @click="auditionTake"><AppIcon :name="auditionPlaying?'square':'music'"/></button>
      <button v-if="microphoneSupported" type="button" class="secondary learn-record-toggle" :class="{'is-recording':takeBeat!==null||takePreparing}" :disabled="navigationPending||!targets.length||demoPlaying||midiTimed||busy&&!takePreparing" :aria-pressed="takeBeat!==null||takePreparing" :aria-label="takeBeat===null&&!takePreparing?'Record for feedback':'Cancel recording'" :title="takeBeat===null&&!takePreparing?'Record for feedback':'Cancel recording'" @click="startTake"><AppIcon :name="takeBeat===null&&!takePreparing?'record':'square'"/></button>
      <button v-if="microphoneSupported" type="button" class="secondary learn-headphone-toggle" :class="{'primary':takeHeadphones}" :aria-pressed="takeHeadphones"
       :disabled="takeBeat!==null||takePreparing||busy" aria-label="Headphones" :title="takeHeadphones?'Turn off headphone output':'Enable audio cues with headphones'"
       @click="takeHeadphones=!takeHeadphones"><AppIcon name="headphones"/></button>
     </div>
     <div class="learn-range-settings" role="group" aria-label="Practice section and settings">
      <SectionRangePicker v-if="!feedbackOpen" :measures="measures" :from="from" compact toolbar label="Select practice section"
       :disabled="takeBeat!==null||takePreparing||midiTimed||demoPlaying||busy" @select="setRange"/>
      <button ref="settingsTrigger" type="button" class="secondary learn-settings-toggle" :class="{'primary':settingsOpen}" :aria-expanded="settingsOpen" aria-haspopup="dialog" aria-controls="learn-settings" aria-label="Settings" title="Settings" @click="openPracticeSettings"><AppIcon name="settings"/></button>
     </div>
   </div>
  </div>
  </Teleport>
  <Teleport to="#practice-recording-beat">
   <div v-if="takeHeadphones" class="learn-take-output" role="group" aria-label="Microphone recording audio">
    <label v-show="!takePreparing&&takeBeat===null" :title="hasTakeBacking?undefined:'There are no other parts in this range.'">
     <input v-model="takeBacking" type="checkbox" :disabled="!hasTakeBacking||takeBeat!==null||takePreparing||busy"/> Backing track
    </label>
    <label v-show="!takePreparing&&takeBeat===null"><input v-model="takeMetronome" type="checkbox" :disabled="takeBeat!==null||takePreparing||busy"/> Audible metronome</label>
    <small v-if="takeBeat!==null">Stop before unplugging headphones.</small>
    <small v-else-if="!hasTakeBacking">No backing parts in this range.</small>
   </div>
   <div v-else-if="takeBeat!==null" class="learn-take-status">Silent recording · follow the beat guide.</div>
   <div v-if="takePreparing" class="learn-take-status" role="status">Preparing recording…</div>
   <div v-if="takeAudioNotice" class="learn-take-status" role="status">{{takeAudioNotice}}</div>
   <PracticeRecordingBeat v-if="recordingClock&&takeBeat!==null&&!beatBesideNotes" :clock="recordingClock" :beat-position="takeBeat" :beats="beatsPerMeasure" :first-measure="from" compact/>
  </Teleport>
  <dialog ref="settingsDialog" id="learn-settings" class="learn-settings-dialog" aria-labelledby="learn-settings-title"
   @close="practiceSettingsClosed" @click="dismissSettingsBackdrop" @keydown.esc.stop.prevent="closePracticeSettings" @keydown.tab.stop>
   <div class="learn-settings-heading"><h3 id="learn-settings-title">Practice settings</h3><button type="button" class="secondary" autofocus @click="closePracticeSettings" aria-label="Close practice settings">Done</button></div>
   <div class="learn-settings">
   <fieldset class="learn-settings-group learn-settings-range">
    <legend>Exercise range</legend>
    <MeasureRangeControl :from="from" :to="to" :measures="measures" :disabled="takeBeat!==null||takePreparing||midiTimed||demoPlaying||busy" presets compact @change="setRange"/>
   </fieldset>
   <fieldset class="learn-settings-group">
    <legend>Microphone &amp; intonation</legend>
    <label>Stable pitch duration<select v-model.number="holdMs"><option :value="-1">Tango sounding length</option><option :value="0">Written note length</option><option :value="300">300 ms</option><option :value="400">400 ms</option><option :value="650">650 ms</option><option :value="1000">1 second</option></select></label>
    <label v-if="family==='Voice'&&!autoTuner">Intonation tolerance<select v-model.number="voiceTolerance"><option :value="48">Very forgiving · ±48¢</option><option :value="42">Forgiving · ±42¢</option><option :value="35">Getting started · ±35¢</option><option :value="20">Normal · ±20¢</option><option :value="10">Precise · ±10¢</option><option :value="5">Very precise · ±5¢</option></select></label>
    <label v-else-if="autoTuner">Tuning tolerance<select v-model.number="autoTolerance"><option :value="5">±5¢</option><option :value="10">±10¢</option><option :value="20">±20¢</option></select></label>
    <label v-else>Intonation tolerance<select v-model.number="tolerance"><option :value="35">Getting started · ±35¢</option><option :value="20">Normal · ±20¢</option><option :value="10">Precise · ±10¢</option><option :value="5">Very precise · ±5¢</option></select></label>
    <label v-if="family==='Voice'&&!autoTuner" class="learn-check learn-setting-wide"><input v-model="allowVoiceVibrato" type="checkbox"/> Allow vibrato on longer notes</label>
    <label class="learn-setting-wide"><span class="learn-setting-inline">Input sensitivity <strong>{{sensitivity}}% · {{inputThreshold.toFixed(0)}} dBFS</strong></span><input v-model.number="sensitivity" type="range" min="0" max="100" step="5" aria-label="Microphone input sensitivity"/></label>
    <div class="learn-reference-readout learn-setting-wide" title="Change the project reference or instrument override under Structure, Keys &amp; Ensemble → Orchestra roster.">Reference pitch <strong>A4 = {{referenceHz}} Hz</strong></div>
   </fieldset>
   <fieldset class="learn-settings-group">
    <legend>Playback &amp; recording</legend>
    <label>Listen: note lengths<select v-model="previewDuration" aria-label="Preview note duration"><option value="tango">Tango sounding length</option><option value="written">Written note length</option></select></label>
    <label>Recording: expected lengths<select v-model="analysisDuration" aria-label="Recording expected note duration"><option value="tango">Tango sounding length</option><option value="written">Written note length</option></select></label>
    <label v-if="takeHeadphones" class="learn-setting-wide">Headphone sync offset (ms)
     <input type="number" step="10" inputmode="numeric" aria-label="Headphone sync offset (ms)" aria-describedby="learn-sync-help" :min="PRACTICE_SYNC_MIN_MS" :max="PRACTICE_SYNC_MAX_MS"
      :value="headphoneSyncMs" :disabled="takeBeat!==null||takePreparing"
      @change="headphoneSyncMs=practiceSyncOffset(Number(($event.target as HTMLInputElement).value));($event.target as HTMLInputElement).value=String(headphoneSyncMs)"/>
     <small id="learn-sync-help">Use a positive value if you hear the click after the on-screen beat; negative if you hear it first. Applies to the next recording or take playback.</small>
    </label>
    <label class="learn-check"><input v-model="autoAdvance" type="checkbox"/> Auto-advance</label>
    <label class="learn-check"><input v-model="autoRepeat" type="checkbox"/> Repeat exercise</label>
   </fieldset>
   <fieldset class="learn-settings-group">
    <legend>Notes to practise</legend>
    <label v-if="grandStaff">Practice staff<select v-model="staff"><option value="all">Both staves</option><option value="upper">{{family==='Piano'?'Upper · right hand':'Upper staff'}}</option><option value="lower">{{family==='Piano'?'Lower · left hand':'Lower staff'}}</option></select></label>
    <label>Chord target<select v-model="chordTarget"><option value="highest">Highest note</option><option value="lowest">Lowest note</option></select></label>
    <label v-if="family==='Piano'" class="learn-check learn-setting-wide">
     <input v-model="showPianoFingers" type="checkbox"/> Show hand &amp; written finger hints
    </label>
    <small v-if="family==='Piano'&&showPianoFingers" class="learn-setting-wide">Hand labels follow the staff as a guide. Finger numbers only appear if written in the score.</small>
    <label v-if="family==='Guitar'" class="learn-check"><input v-model="followGuitarFret" type="checkbox" :disabled="tutorHeld.length>0"/> Follow suggested string and fret when playing on screen</label>
    <label v-if="family==='Voice'" class="learn-check"><input v-model="voiceAnyOctave" type="checkbox" :disabled="takeBeat!==null"/> Allow any octave</label>
   </fieldset>
   <BandoneonViewOptions v-if="physicalLayout" inline :disabled="tutorHeldButtons.length>0"/>
   <fieldset v-else class="learn-settings-group">
    <legend>Display</legend>
    <label v-if="!physicalLayout&&family!=='Voice'" class="learn-check learn-setting-wide"><input v-model="disableOverlay" type="checkbox"/> Disable overlay · separate score and diagram</label>
    <label v-if="overlayScore" class="learn-setting-wide"><span class="learn-setting-inline">Score opacity <strong>{{overlayPaper}}%</strong></span><input type="range" min="42" max="92" v-model.number="overlayPaper"/></label>
   </fieldset>
   </div>
  </dialog>
  <p v-if="tutorEnabled" class="learn-mic-instructions">Play the expected note on the screen. This checks note choice and physical position, not intonation or rhythm.</p>
  <p v-else-if="midiPractice" class="learn-mic-instructions">Use a new key press for each expected attack, including repeated pitches.</p>
  <p v-else-if="family==='Voice'" class="learn-mic-instructions">{{allowAnyOctave?'Sing the written note in any octave.':'Sing each note in its written octave.'}}</p>
  <p v-else-if="family==='Guitar'" class="learn-mic-instructions">Microphone checks one note at a time, not a chord or string position. For chords and strum timing, use a compatible MIDI controller.</p>
  <p v-else-if="microphoneSupported" class="learn-mic-instructions">Play one note at a time for feedback. Chords and double stops use the {{chordTarget}} note{{grandStaff&&staff!=='all'?' on the '+staff+' staff':''}}. The score shows the full part.</p>
  <Teleport to="#practice-learn-tuner">
  <div v-if="midiSupported&&!tutorEnabled&&!feedbackOpen" class="editor" :class="{'learn-piano-midi-controls':family==='Piano','learn-midi-idle':!midiPractice&&!midiRequestPending&&midiStatus==='Not enabled','learn-midi-active':midiPractice||midiRequestPending||midiStatus!=='Not enabled'}" aria-label="MIDI practice">
    <button type="button" class="secondary learn-midi-toggle" :aria-pressed="midiPractice" :disabled="busy||takeBeat!==null||demoPlaying" :aria-label="midiRequestPending?'Cancel MIDI start':midiPractice?'Stop MIDI practice':'Practise with MIDI'" :title="midiRequestPending?'Cancel MIDI start':midiPractice?'Stop MIDI practice':'Practise with MIDI'" @click="toggleMidiPractice"><AppIcon :name="midiRequestPending||midiPractice?'square':'device'"/></button>
    <template v-if="midiPractice">
      <p role="status">{{midiInputId?'Play the complete expected attack.':midiStatus}}</p>
      <p v-if="family!=='Piano'||!showDiagram">Expected: {{midiExpected.map(pitchLabel).join(' · ')||'Exercise complete'}}</p>
      <p v-if="family!=='Piano'||!showDiagram">Held: {{midiHeld.map(pitchLabel).join(' · ')||'—'}}</p>
      <p v-if="(family!=='Piano'||!showDiagram)&&midiMissing.length">Missing: {{midiMissing.map(pitchLabel).join(' · ')}}</p>
      <p v-if="(family!=='Piano'||!showDiagram)&&midiExtra.length">Extra: {{midiExtra.map(pitchLabel).join(' · ')}}</p>
      <button type="button" class="secondary" :disabled="!midiInputId||!midiTargets.length" @click="startMidiTimed">{{midiTimed?'Finish timed take':'Start timed MIDI take'}}</button><p v-if="midiTimed" class="midi-timed-progress">Timed take · {{midiTimedProgress}}</p><p v-if="midiTimingResult" role="status">{{midiTimingResult}}</p><p class="hint">Step practice checks attacks, not acoustic intonation. Timed takes show a silent count-in and assess onset and key duration.</p>
    </template>
    <p v-else class="hint">{{midiStatus}}</p>
  </div>
  <div v-show="!tutorEnabled&&!feedbackOpen" class="learn-tuner" :class="{'is-auto-tuner':autoTuner,'is-live-practice':listening&&!demoPlaying,'learn-tuner-idle':!listening&&!busy&&!autoTuner&&micStatus==='Microphone off'}" role="region" :aria-label="autoTuner?'Automatic chromatic tuner':'Target-aware pitch tuner'">
   <div class="learn-tuner-title"><div class="learn-navigation learn-practice-controls" role="group" aria-label="Note practice controls">
     <button v-if="microphoneSupported" type="button" class="learn-mic-toggle" :class="{'is-listening':listening}" :aria-label="busy?'Starting microphone':listening?'Stop microphone':'Start microphone'" :title="busy?'Starting microphone':listening?'Stop microphone':'Start microphone'" :aria-pressed="listening" :disabled="busy||takeBeat!==null" @click="startMicrophone"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6"/></svg></button>
     <button type="button" class="secondary" :disabled="cursor===0||takeBeat!==null||demoPlaying||midiTimed" @click="moveCursor(-1)" aria-label="Previous note" title="Previous note"><AppIcon name="arrow-left"/></button>
     <button type="button" class="secondary" :disabled="cursor>=targets.length||takeBeat!==null||demoPlaying||midiTimed" @click="moveCursor(1)" :aria-label="slideTarget.kind==='note'?'Next note':'Skip slide (unassessed)'" :title="slideTarget.kind==='note'?'Next note':'Skip slide (unassessed)'"><span class="learn-arrow-next"><AppIcon name="arrow-left"/></span></button>
     <button type="button" class="secondary" :disabled="takeBeat!==null||demoPlaying||midiTimed" @click="restart" aria-label="Restart" title="Restart"><AppIcon name="refresh-cw"/></button>
    </div>
    
    <button v-if="microphoneSupported" type="button" class="secondary learn-tuning-toggle" :class="{'primary':autoTuner}" :aria-pressed="autoTuner" :title="autoTuner?'Return to score-note intonation':'Automatic chromatic tuner'" :aria-label="autoTuner?'Switch to score-note tuner':family==='Guitar'?'Switch to guitar string tuner':'Switch to automatic chromatic tuner'" :disabled="takeBeat!==null" @click="autoTuner=!autoTuner;stableSince=0;heldProgress=0;accepted=false;armed=true"><AppIcon name="tuning-fork"/><span>{{autoTuner?'Practice pitch':'Tune'}}</span></button>
   </div>
   <p v-if="!autoTuner&&slideTarget.kind!=='note'" class="hint">{{slidePrompt}} · <button type="button" class="secondary" :disabled="takeBeat!==null||demoPlaying||midiTimed" @click="moveCursor(1)">Skip slide</button></p>
   <div v-if="autoTuner&&family!=='Guitar'" class="learn-auto-tuner learn-active-bars">
    <div class="learn-hold-track">
     <div class="learn-bar-content"><strong aria-label="Detected note">{{autoMeterCents===null||autoTunerMidi===null?'—':pitchLabel(autoTunerMidi)}}</strong>
      <small>A4 = {{referenceHz}}</small>
     </div>
    </div>
    <div class="learn-live-feedback" :class="{'is-correct':autoFeedback==='In tune'}">
     <div class="learn-bar-content" role="status"><strong>{{autoFeedback}}</strong>
      <small v-if="autoMeterCents!==null">{{autoMeterCents>0?'+':''}}{{autoMeterCents}}¢</small>
     </div>
     <PracticePitchMeter :cents="autoMeterCents" :tolerance="autoTolerance" label="Pitch deviation from nearest chromatic note" :status="autoFeedback"/>
    </div>
   </div>
   <div v-if="listening&&!demoPlaying&&!autoTuner" class="learn-active-bars" :class="{'is-pitch-only':takeBeat!==null}">
    <div v-if="takeBeat===null" class="learn-hold-track" :class="{'is-listening':detectedMidi===null}" role="progressbar" aria-label="Correct pitch held for required duration" :aria-valuenow="Math.round(heldProgress*100)" aria-valuemin="0" aria-valuemax="100">
     <span class="learn-hold-fill" aria-hidden="true" :style="{width:(heldProgress*100)+'%'}"></span>
     <div class="learn-bar-content"><span>Note length<span v-if="current"> · {{Math.round(requiredHoldMs)}} ms</span></span><strong>{{detectedMidi===null?'Listening…':Math.round(heldProgress*100)+'%'}}</strong></div>
    </div>
    <div class="learn-live-feedback" :class="{'is-flat':intonationFeedback==='Too low','is-sharp':intonationFeedback==='Too high','is-correct':intonationFeedback==='In tune'}" role="status">
     <div class="learn-bar-content"><span>{{voiceVibratoActive?'Pitch center':'Pitch feedback'}}</span>
      <template v-if="intonationFeedback==='Different note'">
       <strong class="learn-pitch-comparison"><span>{{targetMidi===null?'—':pitchLabel(targetMidi)}}</span><span aria-hidden="true"> / </span><span class="learn-pitch-mismatch">{{detectedMidi===null?'—':pitchLabel(detectedMidi)}}</span></strong>
       <span>Expected / Detected</span>
      </template>
      <template v-else><strong>{{intonationFeedback==='Waiting for note'?(targetMidi===null?'—':pitchLabel(targetMidi)):intonationFeedback}}</strong><span>{{feedbackCents!==null&&feedbackPitchMatches?(feedbackCents>0?'+':'')+feedbackCents+'¢':'—'}}</span></template>
     </div>
     <PracticePitchMeter :cents="feedbackPitchMatches?feedbackCents:null" :tolerance="practiceTolerance"
      label="Pitch deviation from expected note" :status="intonationFeedback"/>
     <div class="learn-live-pitch-ends" aria-hidden="true"><span>−50¢</span><span>0</span><span>+50¢</span></div>
    </div>
   </div>
   <GuitarStringTuner v-if="autoTuner&&family==='Guitar'" :active="listening&&!demoPlaying" :frequency="detectedMidi===null?null:frequency" :reference-hz="referenceHz" compact/>
   <div class="learn-mic-row" :class="{'is-compact-mic':listening&&!autoTuner&&!demoPlaying}">
    <meter v-if="microphoneSupported" min="-90" max="0" :value="inputDb??-90" aria-label="Microphone input level" :aria-valuetext="inputDb===null?'Microphone off':inputDb+' dBFS'"/>
    <small role="status">{{micStatus}}{{inputDb!==null?' · '+inputDb+' dBFS':''}}{{frequency!==null?' · '+frequency.toFixed(1)+' Hz':''}}{{!autoTuner&&accepted?(midiPractice?' · MIDI attack matched':' · Correct pitch held'):''}} · A4={{referenceHz}} Hz<span v-if="!autoTuner&&targetHz!==null"> · {{allowAnyOctave?'written pitch':'target'}} {{targetHz.toFixed(1)}} Hz</span></small>
   </div>
  </div>
  </Teleport>
  <div v-show="!feedbackOpen" class="learn-display" :class="{'learn-string-layout':family==='Violin'||family==='Contrabass'||family==='Guitar','learn-guitar-layout':family==='Guitar','learn-display-both':showGuide&&showDiagram,'learn-display-combined':combinedScore,'learn-display-overlay':overlayScore,'learn-bandoneon-playing':tutorEnabled&&physicalLayout,'learn-display-voice-lyrics':family==='Voice'&&showDiagram&&!tutorEnabled}"
   :style="overlayScore?{'--score-paper':`rgb(248 250 252 / ${overlayPaper/100})`}:undefined">
   <div v-if="showGuide" class="learn-guide" aria-label="Expected notes">
    <PracticeRecordingBeat v-if="recordingClock&&takeBeat!==null&&beatBesideNotes&&!showScore" :clock="recordingClock" :beat-position="takeBeat" :beats="beatsPerMeasure" :first-measure="from" compact score-side/>
    <div class="learn-progress">{{done?'Pass complete':'Note '+Math.min(cursor+1,targets.length)+' of '+targets.length}} · measures {{from}}–{{to}}</div>
    <div v-if="showScore&&guideEnabled" class="learn-overlay-cue">
     <strong>{{guideMidi!==null?pitchLabel(guideMidi):takeBeat!==null&&takeBeat<0?'Count-in':demoPlaying||takeBeat!==null?'Rest':'—'}}</strong>
     <span v-if="fingeringCue">{{fingeringCue}}</span>
     <span v-if="listening&&!demoPlaying" class="learn-overlay-detected" :class="{'pitch-matched':detectedPitchMatches}">
      Heard <b>{{detectedMidi===null?'—':pitchLabel(detectedMidi)}}</b>
     </span>
    </div>
    <div v-if="showScore" class="learn-score-panel" :data-score-beat="scoreBeatFlash">
     <PracticeRecordingBeat v-if="recordingClock&&takeBeat!==null&&beatBesideNotes" :clock="recordingClock" :beat-position="takeBeat" :beats="beatsPerMeasure" :first-measure="from" compact score-side/>
     <slot name="score" :from="from" :to="to" :measure="scoreMeasure" :expected="scoreExpected" :completed="scoreCompleted" :playing="scoreDemoNotes" :feedback-progress="heldProgress" :feedback-state="intonationFeedback" :set-range="setRange" />
     <small class="learn-score-legend">
      <template v-if="demoPlaying">Listening · measure {{scoreMeasure}}</template>
      <template v-else-if="takeBeat!==null">{{takeBeat<0?'Count-in':guideMidi===null?'Rest':'Expected: '+pitchLabel(guideMidi)}}</template>
      <template v-else-if="current">Expected: {{pitchLabel(targetMidi??current.pitch)}} · completed notes in green</template>
      <template v-else-if="done">{{autoRepeat?'Starting again…':'Pass complete'}}</template>
      <template v-else>No practice targets in this range.</template>
     </small>
    </div>
    <div v-else-if="current" class="learn-note-cards">
     <div class="learn-target learn-target-current" aria-live="polite">
      <small>PLAY NOW</small><strong>{{pitchLabel(targetMidi??current.pitch)}}</strong>
      <span>M{{Math.floor(current.start/beatsPerMeasure)+1}} · beat {{(current.start%beatsPerMeasure+1).toFixed(2)}}</span>
      <span>{{current.duration}} beats</span>
      <span v-if="otherPitches(current)" class="learn-companion-notes" :aria-label="'Other notes at this attack: '+otherPitches(current)">{{otherPitches(current)}}</span>
     </div>
     <div v-for="(note,index) in upcoming" :key="cursor+index+1" class="learn-target">
      <small>{{index===0?'NEXT':`THEN ${index+1}`}}</small><strong>{{pitchLabel(targetPitch(note)+concertTranspose)}}</strong>
      <span>M{{Math.floor(note.start/beatsPerMeasure)+1}} · beat {{(note.start%beatsPerMeasure+1).toFixed(2)}}</span>
      <span>{{note.duration}} beats</span>
      <span v-if="otherPitches(note)" class="learn-companion-notes" :aria-label="'Other notes at this attack: '+otherPitches(note)">{{otherPitches(note)}}</span>
     </div>
    </div>
    <div v-else class="learn-target learn-empty" role="status">
     <template v-if="done"><strong>Pass complete</strong><span>{{autoRepeat?'Starting again…':'Press Restart to practise again.'}}</span></template>
     <template v-else><strong>No practice targets</strong><span>Choose another range or staff in Settings.</span></template>
    </div>
   </div>
   <div v-if="showDiagram" class="learn-diagram" :class="{'learn-physical-diagram':physicalLayout,'learn-piano-practice-diagram':family==='Piano'&&!tutorEnabled,'learn-piano-fingering-on':pianoFingering}">
    <PianoPracticeFingering v-if="pianoFingering" :current="pianoFingering.current" :next="pianoFingering.next" :label="pitchLabel" :grand-staff="grandStaff"/>
    <template v-if="tutorEnabled">
     <SmartPlayPanel v-if="project" :project="project" :instrument="instrument" :bar="current?Math.floor(current.start/beatsPerMeasure):0"
      :beat="current?current.start%beatsPerMeasure:0" context="learn" :disabled="tutorInputBlocked"
      :direction="tutorExpected?.direction??tutorDirections" @play="playTutorSmartPad"/>
     <button v-if="expressiveTutorFamily" type="button" class="secondary learn-expressive-toggle" :aria-pressed="expressiveTutor"
      :disabled="tutorInputBlocked" @click="toggleExpressiveTutor">{{expressiveTutor?'✓ Expressive keys':'Expressive keys'}}</button>
     <PlayableInstrumentSurface v-if="expressiveTutor&&expressiveTutorFamily" ref="expressiveTutorInput" mode="tutor"
      :family="expressiveTutorFamily" :instrument="instrument" :range="instrumentRange(instrument,project)" :layout="physicalLayout??undefined" :transpose="concertTranspose"
      :project-tempo="bpm" :cue="expressiveTutorCue" :initial-direction="tutorExpected?.direction??tutorDirections" :audio-engine="audioEngine"
      :reference-hz="referenceHz" :disabled="tutorInputBlocked" @played="playExpressiveTutorNote">
      <template #practice-cue><TutorPracticeCue :prompt="tutorPrompt" :feedback="tutorFeedback" :correct="tutorFeedbackCorrect" :disabled="demoPlaying" :can-skip="!!tutorExpected" @restart="restartTutor" @skip="skipTutorNote"/></template>
     </PlayableInstrumentSurface>
     <BandoneonCaptureKeyboard v-else-if="physicalLayout" :layout="physicalLayout" :direction="tutorDirections" :held="tutorHeldButtons"
      :transpose="concertTranspose" :disabled="tutorInputBlocked" @direction="tutorBellowsDirection" @down="tutorBandoneonDown" @up="tutorKeyUp" @tap="tutorBandoneonTap">
       <template #practice-cue><TutorPracticeCue :prompt="tutorPrompt" :feedback="tutorFeedback" :correct="tutorFeedbackCorrect" :disabled="demoPlaying" :can-skip="!!tutorExpected" @restart="restartTutor" @skip="skipTutorNote"/></template>
     </BandoneonCaptureKeyboard>
     <TutorPlayableSurface v-else :instrument="instrument" :piano-practice-feedback="family==='Piano'?pianoTutorHeldFeedback:undefined" :show-target="family==='Piano'||family==='Guitar'" :target-pitch="targetMidi" :target-string-midi="tutorExpected?.stringMidi" :harmonic-touch="tutorHarmonicTouch"
      :register-pitches="tutorRegisterPitches" :held-pitches="tutorHeld" :disabled="tutorInputBlocked"
      @down="tutorKeyDown" @up="tutorKeyUp" @tap="tutorKeyTap">
       <template #practice-cue><TutorPracticeCue :prompt="tutorPrompt" :feedback="tutorFeedback" :correct="tutorFeedbackCorrect" :disabled="demoPlaying" :can-skip="!!tutorExpected" @restart="restartTutor" @skip="skipTutorNote"/></template>
     </TutorPlayableSurface>
    </template>
    <template v-else-if="family==='Voice'">
     <PerformanceLyricLine v-if="voiceKaraoke" class="learn-voice-karaoke" :instrument="instrument" :notes="voiceKaraoke.notes"
      :beat="voiceKaraokePosition.beat" :highlight="voiceKaraokePosition.highlight" :beats-per-measure="beatsPerMeasure"
      :measure-count="totalMeasures" :effective-bpm="bpm" :line-starts="voiceKaraoke.lineStarts" :chords="project?.bars"/>
     <div v-else class="learn-no-voice-lyrics">
      <strong>No lyrics in this part</strong><span>Practise with the score or note guide, or use Play on screen.</span>
     </div>
    </template>
    <PianoPracticeKeyboard v-else-if="family==='Piano'" :feedback="pianoFeedback" :harmony="pianoHarmony" :measure-pitches="diagramPitches" :split-pitch="staffSplit" :transpose="concertTranspose" :empty-label="midiTimed?'Timed take · see timing results afterwards':done?'Pass complete':demoPlaying?'Rest':'No practice target'"/>
    <GuitarFretboardView v-else-if="family==='Guitar'&&guitarPracticeCue" :cue="guitarPracticeCue" :beats="beatsPerMeasure" :live="demoPlaying"
     :target-pitch="guideMidi" :target-string="guitarTargetPosition?.stringMidi" :heard="listening&&!autoTuner?detectedMidi:null" focused/>
    <BandoneonPhysicalKeyboard v-else-if="physicalLayout" :layout="physicalLayout" :frame="activeBellowsFrame" :opening="practiceBellowsOpening" :active="activeBellowsButtons.active" :focus="activeBellowsButtons.focus" :provisional="provisionalLayout"/>
    <template v-else>
    <small v-if="family==='Bandoneon'" class="learn-bellows-unavailable">No physical button layout available for this model.</small>
    <slot name="diagram" :target-pitch="diagramTarget" :current-beat="guideNote?Math.floor(guideNote.start%beatsPerMeasure)+1:1"
     :show-target-label="!showGuide" :feedback-progress="heldProgress" :feedback-state="intonationFeedback" :feedback-cents="cents" :measure-pitches="diagramPitches" :bass-guide="bassGuide" :violin-guide="violinGuide" :shift-duration="shiftDuration"
     :bandoneon-hands="bandoneonHands" :bandoneon-target-hand="bandoneonTargetHand"/>
    </template>
   </div>
  </div>
  <button v-if="takeResult&&!feedbackOpen" type="button" class="secondary learn-feedback-reopen" @click="feedbackOpen=true">Show last recording</button>
  <section v-if="takeResult&&takeExport&&feedbackOpen" class="learn-feedback" aria-label="Feedback from your last recording" @keydown.esc.stop.prevent="closeTakeReview">
   <div class="learn-feedback-actions">
    <h3>Review take</h3>
    <button type="button" class="secondary" aria-label="Close recording results" @click="closeTakeReview">← Practice</button>
   </div>
   <PracticeScorecard :score="takeScore" :personal-best="takeBest"/>
   <div class="learn-review-transport">
    <button type="button" class="primary learn-review-play" :disabled="demoPlaying&&!auditionPlaying||takePreparing||takeBeat!==null||busy||midiTimed||(takePlaybackMode!=='score'&&!takeExport?.detected.length)"
     :aria-label="auditionPlaying?'Stop review playback':'Play review'" @click="playReview"><AppIcon :name="auditionPlaying?'square':'play'"/>{{auditionPlaying?'Stop':'Play'}}</button>
    <div class="learn-feedback-switch" role="group" aria-label="Take playback source">
     <button v-for="option in takePlaybackOptions" :key="option.id" type="button" :class="takePlaybackMode===option.id?'primary':'secondary'"
      :aria-pressed="takePlaybackMode===option.id" :disabled="option.id!=='score'&&!takeExport?.detected.length" @click="changeTakePlaybackMode(option.id)">{{option.label}}</button>
    </div>
    <label class="learn-review-loop"><input type="checkbox" :checked="takeLoop" @change="setTakeLoop(($event.target as HTMLInputElement).checked)"/> Loop</label>
   </div>
   <p class="hint learn-review-hint">{{takePlaybackMeasure===null?(takeExport.measureRange.from===takeExport.measureRange.to?'Recorded measure '+takeExport.measureRange.from:'Recorded measures '+takeExport.measureRange.from+'–'+takeExport.measureRange.to):'Measure '+takePlaybackMeasure}} · {{takePlaybackMode==='compare'?'Headphones: score left, your take right. The microphone is off.':'Tap a measure to listen to that bar.'}} Your take is reconstructed from detected notes.</p>
   <p v-if="!takeExport?.detected.length" class="hint">No pitches were detected. You can still play the score.</p>
   <p v-if="takeClockAdjusted&&feedbackView==='table'" class="hint">Alignment estimated a start offset of {{signed(takeResult.clock.offsetBeats,' beats')}} and a take tempo of {{(takeExport.settings.bpm/takeResult.clock.tempoScale).toFixed(1)}} BPM. The table shows this estimate; playback and the timeline use the original timing.</p>
   <PracticeTakeTimeline v-if="feedbackView==='timeline'" :rows="takeResult.rows" :clock="rawReviewClock" :playhead="takePlayhead" :selected-measure="takePlaybackMeasure" @select-measure="selectTakeBar"
    :from="takeExport.measureRange.from" :to="takeExport.measureRange.to" :beats="takeExport.measureRange.beatsPerMeasure" :review-only="feedbackFilter==='review'"
    :transpose="takeExport.settings.concertTranspose" :pitch-label="pitchLabel" :pitch-frames="takeExport?.pitchFrames" :duration-basis="takeExport?.settings.durationBasis"/>
   <template v-else>
   <p class="hint">Timing and duration are in beats. Negative values mean early or short. A sustained detection can cover a repeated pitch without confirming a separate attack.</p>
   <div class="learn-feedback-scroll">
    <table>
     <thead><tr><th scope="col">Measure · beat</th><th scope="col">Expected</th><th scope="col">Detected</th><th scope="col">Raw onset Δ</th><th v-if="takeClockAdjusted" scope="col">Aligned onset Δ</th><th scope="col">Duration Δ</th><th scope="col">Intonation</th></tr></thead>
     <tbody>
      <tr v-for="(row,index) in feedbackRows" :key="index">
       <td>{{scoreLocation(row.kind==='extra'?row.played.startBeat:row.target.startBeat)}}</td>
       <td>{{row.kind==='extra'?'—':pitchLabel(row.target.pitch+takeExport.settings.concertTranspose)}}</td>
       <td :class="{'learn-feedback-wrong':row.kind!=='matched'||!row.pitchMatches}">
        <template v-if="row.kind==='missed'">No detection</template>
        <template v-else-if="row.kind==='unresolved-repeat'">Repeat unresolved</template>
        <template v-else>{{pitchLabel(row.played.pitch+takeExport.settings.concertTranspose)}}{{row.kind==='extra'?' · extra':!row.pitchMatches?' · wrong':row.played.pitch!==row.target.pitch?' · octave match':''}}</template>
       </td>
       <td>{{row.kind==='matched'?signed(row.played.startBeat-row.target.startBeat,''):'—'}}</td>
       <td v-if="takeClockAdjusted">{{row.kind==='matched'?signed((row.played.startBeat-takeResult.clock.offsetBeats)/takeResult.clock.tempoScale-row.target.startBeat,''):'—'}}</td>
       <td>{{row.kind==='matched'?signed(row.played.durationBeats/takeResult.clock.tempoScale-(row.target.soundingDurationBeats??row.target.durationBeats),''):row.kind==='extra'?row.played.durationBeats.toFixed(2)+' beats':'—'}}</td>
       <td>{{row.kind==='matched'&&row.pitchMatches?signed(row.played.intonationCents,'¢',0):'—'}}</td>
      </tr>
     </tbody>
    </table>
   </div>
   </template>
   <details class="learn-review-tools">
    <summary>More review options</summary>
    <div class="learn-feedback-actions">
     <div class="learn-feedback-switch" role="group" aria-label="Recording feedback view">
      <button type="button" :class="feedbackView==='timeline'?'primary':'secondary'" :aria-pressed="feedbackView==='timeline'" @click="feedbackView='timeline'">Timeline</button>
      <button type="button" :class="feedbackView==='table'?'primary':'secondary'" :aria-pressed="feedbackView==='table'" @click="feedbackView='table'">Note details</button>
     </div>
     <label>Show <select v-model="feedbackFilter"><option value="all">All notes</option><option value="review">Notes to review</option></select></label>
     <button type="button" class="secondary" @click="exportTake">Export take JSON</button>
    </div>
   </details>
  </section>
 </section>
</template>
<style scoped>
.learn-workspace{width:100%;max-width:1100px;margin:0 auto;min-width:0;display:flex;flex-direction:column;gap:10px;color:#ebf2f7}
.learn-topline,.learn-tuner-title,.learn-navigation,.learn-mic-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.learn-topline{justify-content:space-between}
.learn-view-controls,.learn-display-options{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0}
.learn-display-options button{display:inline-flex;justify-content:center;align-items:center;gap:5px;min-height:40px;padding:5px 8px;font-size:12px}
.learn-display-options .app-icon{width:18px;height:18px;flex:none}
@media(max-width:600px){
 .learn-topline{display:grid;grid-template-columns:minmax(0,1fr) auto}
 .learn-topline>strong{grid-area:1/1}
 .learn-view-controls{display:contents}
 .learn-settings-toggle{grid-area:1/2}
 .learn-display-options{grid-area:2/1/3/-1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
 .learn-display-options button{min-height:44px;text-align:left;justify-content:flex-start;line-height:1.15;white-space:normal}
}
.learn-topline strong{font-size:18px;color:#f4d49e}
.learn-settings-toggle{min-height:40px}
.learn-settings{display:flex;align-items:end;flex-wrap:wrap;gap:9px;padding:10px;border:1px solid #607787;background:#1d303f;border-radius:9px}
.learn-settings label{display:flex;flex-direction:column;gap:5px;flex:1 1 135px;font-size:12px;min-width:105px}
.learn-settings input[type=number],.learn-settings select{min-height:40px;width:100%;min-width:0;box-sizing:border-box}
.learn-settings .learn-settings-range{flex:1 1 100%;min-width:0}
.learn-settings label strong{font-size:11px;color:#f1d69e}
.learn-reference-readout{display:flex;align-items:center;flex-wrap:wrap;gap:5px 8px;flex:1 1 100%;font-size:12px;color:#d3e2ea}
.learn-reference-readout small{color:#b8ccda;font-size:11px}
.learn-settings label input[type=range]{min-width:0;width:100%}
.learn-settings .learn-check{flex:1 1 100%;flex-direction:row;align-items:center}
.learn-settings .learn-check input{width:18px;height:18px}
.learn-settings>small{flex-basis:100%;color:#b8cdda}
.learn-display{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;min-width:0}
.learn-display-both{grid-template-columns:repeat(2,minmax(0,1fr))}
.learn-display-both>.learn-guide{grid-column:1;grid-row:1}
.learn-display-both>.learn-diagram{grid-column:2;grid-row:1}
.learn-display-both>.learn-tuner{grid-column:1/-1;grid-row:2}
.learn-guide,.learn-diagram{min-width:0;border:1px solid #4d6678;background:#1a2a36;border-radius:9px;padding:10px}
.learn-progress{font-size:12px;color:#b8cad6}
.learn-score-legend{font-size:12px;color:#d4e4ef}
.learn-note-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin-top:5px}
.learn-target{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:95px;text-align:center;border:1px solid #587080;border-radius:6px;background:#243847;padding:4px 1px}
.learn-target strong{font-size:clamp(22px,4vw,48px);color:#e5eef5;line-height:1.1;white-space:nowrap}
.learn-target-current{background:#50422f;border-color:#d8ad70}
.learn-target-current strong{color:#f4cf95}
.learn-empty{margin-top:5px}
.learn-empty strong{white-space:normal}
.learn-target small,.learn-target span{font-size:12px;color:#c6d5dd}
.learn-diagram{display:flex;align-items:center;justify-content:center;min-height:125px}
.learn-tuner{padding:10px;border-radius:9px;background:#1a2c39;border:1px solid #526c7d;display:flex;flex-direction:column;gap:7px}
.learn-tuner-title{justify-content:space-between;gap:8px;min-width:0}
.learn-tuner-title .learn-mic-toggle{min-height:42px;min-width:82px;border:1px solid #6a8293;background:#344759;color:#e8eff4;border-radius:8px;padding:5px 9px;font-size:12px;font-weight:750;white-space:nowrap;flex:0 0 auto}
.learn-tuner-title .learn-mic-toggle.is-listening{background:#235447;border-color:#86d7aa;color:#e7fff2}
.learn-tuner-title strong{margin-right:auto}
.learn-mic-row meter{width:95px;max-width:30%;height:9px;flex:0 0 95px;accent-color:#80cda9}
.learn-tuner-title strong{font-size:15px}
.learn-tuner-title span{font-variant-numeric:tabular-nums;font-weight:750}
.learn-in-tune{color:#79d7b4}
.learn-tuner-meter{position:relative;height:20px;border-radius:10px;background:#334757;overflow:hidden}
.learn-accuracy-window{position:absolute;height:100%;background:#4d9478;opacity:.55}
.learn-meter-center{position:absolute;left:50%;top:0;height:100%;width:2px;background:#fff7e3}
.learn-meter-needle{position:absolute;top:0;height:100%;width:4px;border-radius:2px;background:#f0bc77;transform:translateX(-50%)}
.learn-tuner-ends{display:flex;justify-content:space-between;color:#afc5d4;font-size:11px}
.learn-mic-row small{color:#b7cddd}
.learn-mic-row button,.learn-navigation button{min-height:42px}
.learn-navigation{justify-content:center}
.learn-mic-instructions{margin:0;text-align:center;font-size:12px;color:#b7cbd8}
.learn-target .learn-companion-notes{max-width:100%;overflow-wrap:anywhere;color:#aebfcd}
.learn-feedback{min-width:0;flex:0 0 auto;max-height:none;overflow:visible;box-sizing:border-box;border:1px solid #526c7d;border-radius:9px;background:#1a2c39;padding:10px}
.learn-review-transport{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}
.learn-review-play{display:inline-flex;align-items:center;gap:5px}
.learn-review-loop{display:flex;align-items:center;gap:5px;font-size:.86rem}
.learn-review-hint{color:#bacfdb;font-size:.82rem}
.learn-review-tools{margin-top:12px;border-top:1px solid #526c7d;padding-top:8px}
.learn-review-tools summary{cursor:pointer;margin-bottom:8px;color:#c7dbe6}
.learn-feedback-reopen{flex:0 0 auto;align-self:flex-start}
.learn-tuner-title>button.learn-tuning-toggle{display:inline-flex;align-items:center;gap:6px;width:auto;min-width:40px;min-height:40px;padding:4px 8px;white-space:nowrap}
.learn-auto-tuner .learn-bar-content{gap:clamp(4px,1vw,9px);justify-content:center}
.learn-auto-tuner .learn-bar-content small{color:#e1eff8;font-size:clamp(9px,2.4vw,14px);white-space:nowrap;font-variant-numeric:tabular-nums}
.learn-auto-tuner .learn-live-feedback .learn-bar-content>strong:not(.learn-pitch-comparison){font-size:clamp(12px,3vw,20px)}
.learn-active-bars.is-pitch-only{grid-template-columns:minmax(0,1fr)}
.learn-feedback-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:6px}
.learn-feedback-actions h3{margin-right:auto}
.learn-feedback-switch{display:flex;gap:4px}
.learn-feedback-actions label{display:flex;align-items:center;gap:6px}
.learn-feedback h3,.learn-feedback p{margin:0 0 5px}
.learn-feedback-scroll{overflow-x:auto;max-height:320px}
.learn-feedback table{width:100%;border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}
.learn-feedback td,.learn-feedback th{padding:5px 8px;text-align:left;border-bottom:1px solid #526c7d}
.learn-feedback th{position:sticky;top:0;background:#1a2c39}
.learn-feedback-wrong{color:#ffc2a7}
@media(max-width:760px){
.learn-workspace{gap:5px}
.learn-topline strong{font-size:15px}
.learn-topline .learn-settings-toggle{min-height:38px}
.learn-display{gap:5px}
.learn-display-both{grid-template-columns:minmax(0,1fr)}
.learn-display-both>.learn-guide,.learn-display-both>.learn-tuner,.learn-display-both>.learn-diagram{grid-column:1;grid-row:auto}
.learn-guide,.learn-diagram{padding:6px}
.learn-progress{font-size:11px}
.learn-target{min-height:64px;gap:2px}
.learn-target strong{font-size:clamp(20px,6.8vw,36px)}
.learn-target small{font-size:10px}
.learn-target span{font-size:10px}
.learn-settings{padding:7px}
.learn-tuner{padding:6px;gap:3px}
.learn-tuner-title strong{font-size:16px}
.learn-tuner-title .learn-mic-toggle{min-height:42px}
.learn-tuner-meter{height:15px}
.learn-tuner-ends{font-size:10px}
.learn-navigation{gap:4px}
.learn-navigation button{min-height:39px;padding:5px 8px;font-size:12px}
}
@media(max-width:380px){.learn-mic-row meter{max-width:24%;width:60px;flex-basis:60px}.learn-tuner-title .learn-mic-toggle{min-width:69px;padding:4px 6px}}

.learn-workspace-score{max-width:none;align-self:stretch}
.learn-score-panel{min-width:0;--score-follow-height:clamp(285px,54dvh,560px)}
.learn-display-combined .learn-score-panel{--score-follow-height:clamp(225px,36dvh,380px)}
.learn-score-panel .learn-score-legend{display:block;min-height:1.35em}
.learn-display-combined{
 grid-template-columns:minmax(0,1fr);
 grid-template-rows:auto auto auto;
 grid-template-areas:"score" "tuner" "diagram";
}
.learn-display-combined>.learn-guide{grid-area:score}
.learn-display-combined>.learn-tuner{grid-area:tuner;align-self:center}
.learn-display-combined>.learn-diagram{grid-area:diagram;align-items:flex-start}
.learn-display-combined :deep(.performance-instrument-diagram.is-focus.is-learn){max-width:none;margin:0 auto}
.learn-display-combined :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-chord-beat){height:clamp(30px,4dvh,45px)}
.learn-display-combined :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-next-chord-beat){height:clamp(24px,3dvh,34px)}
.learn-display-combined :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-chord-beat strong),
.learn-display-combined :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-next-chord-beat strong){font-size:clamp(14px,2vw,26px)}
.learn-display-combined :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard){
 grid-template-columns:minmax(0,1fr);
 grid-auto-rows:minmax(clamp(30px,4.5dvh,48px),auto);
 padding:clamp(6px,1vw,16px);
}
.learn-display-combined :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-string-row){align-items:stretch}
.learn-display-combined :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-string-stop),
.learn-display-combined :deep(.is-learn .diagram-open-label){height:auto;min-height:0}
@media(min-width:650px){
 .learn-display-combined :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-string-stop span){font-size:clamp(13px,1.7vw,24px)}
}
@media(min-width:900px) and (orientation:landscape){
 .learn-display-combined{
  grid-template-columns:minmax(0,1fr) clamp(150px,15vw,220px) minmax(0,1fr);
  grid-template-rows:auto;
  grid-template-areas:"score tuner diagram";
 }
 .learn-display-combined .learn-tuner-title{justify-content:center;text-align:center}
 .learn-display-combined .learn-tuner-title strong{margin-right:0}
 .learn-display-combined .learn-mic-row{justify-content:center;text-align:center}
 .learn-display-combined .learn-mic-row meter{max-width:100%}
}
/* Keep the score and diagram in the same sightline while the tuner stays readable. */
.learn-display-overlay{
 grid-template-columns:minmax(0,1fr);
 grid-template-rows:auto auto;
 grid-template-areas:"overlay" "tuner";
 isolation:isolate;
}
.learn-display-overlay>.learn-guide{grid-area:overlay;z-index:1;background:transparent;min-width:0}
.learn-display-overlay>.learn-diagram{
 grid-area:overlay;z-index:0;pointer-events:none;min-width:0;min-height:0;
 overflow:hidden;align-items:center;background:#c5d6e0;padding:clamp(12px,3vw,36px) 8px;
}
.learn-display-overlay>.learn-tuner{grid-area:tuner;align-self:center}
.learn-display-overlay :deep(.diagram-measure-chords),
.learn-display-overlay :deep(.diagram-upcoming-measure){display:none}
.learn-display-overlay :deep(.performance-instrument-diagram.is-focus.is-learn){max-width:none}
.learn-display-overlay :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard){
 grid-template-columns:minmax(0,1fr);grid-auto-rows:auto;justify-items:stretch;align-content:center;
 gap:clamp(4px,1dvh,10px);width:100%;min-height:0;padding:clamp(8px,2vw,22px);
 background:transparent;border-color:transparent;
}
.learn-display-overlay :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-string-row){
 width:100%;align-items:stretch;min-height:clamp(35px,6dvh,63px);gap:clamp(3px,1vw,10px);
}
.learn-display-overlay :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-string-stop),
.learn-display-overlay :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-open-label){
 height:auto;align-self:stretch;
}
.learn-display-overlay :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-string-stop span),
.learn-display-overlay :deep(.diagram-open-label strong){font-size:clamp(12px,2.3vw,28px);color:#132f41}
.learn-display-overlay :deep(.diagram-violin-position){display:none}
.learn-overlay-cue{min-height:36px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:#132f41}
.learn-overlay-cue strong{background:#ffe0a2;color:#211a13;border:1px solid #9b5a21;border-radius:6px;padding:2px 7px;font-size:clamp(18px,3vw,29px);line-height:1.1}
.learn-overlay-detected,.learn-detected-pitch{display:inline-flex;align-items:center;gap:6px;padding:3px 7px;border:1px solid #a6b8c5;border-radius:6px;background:#223948;color:#eaf3fa}
.learn-overlay-detected{margin-left:auto}
.learn-detected-pitch{align-self:flex-start;font-size:12px}
.learn-detected-pitch strong,.learn-overlay-detected b{font-size:clamp(16px,2.2vw,23px);line-height:1.1}
.learn-overlay-detected.pitch-matched,.learn-detected-pitch.pitch-matched{color:#d2ffe4;background:#235447;border-color:#8ad9af}
.learn-overlay-cue span{font-size:clamp(12px,1.8vw,18px);font-weight:700}
.learn-display-overlay :deep(.diagram-string-stop){border-top-color:#7896a9}
.learn-display-overlay :deep(.diagram-string-stop.is-measure-note:not(.is-learn-target)){background:#9db8c9}
.learn-display-overlay :deep(.diagram-string-stop.is-learn-target),
.learn-display-overlay :deep(.diagram-open-label.is-learn-target){
 background:#ff9e25!important;border:2px solid #98500d!important;box-shadow:none!important;
}
.learn-display-overlay :deep(.diagram-visual-stage){min-height:0}
.learn-display-overlay .learn-score-panel{--score-follow-height:clamp(225px,42dvh,430px)}
.learn-display-overlay .learn-progress,.learn-display-overlay .learn-score-legend{color:#1f3444}
@media(min-width:900px) and (orientation:landscape){
 .learn-display-overlay{grid-template-columns:minmax(0,1fr) clamp(160px,21vw,270px);grid-template-rows:auto;grid-template-areas:"overlay tuner"}
}

.learn-display:not(.learn-display-overlay):not(.learn-display-combined)>.learn-tuner{padding:7px 10px;gap:5px}
.learn-live-feedback{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;color:#c5d5df}
.learn-live-feedback strong{color:#e6eff6}
.learn-live-feedback.is-flat strong{color:#9fc9ff}
.learn-live-feedback.is-sharp strong{color:#ffb79b}
.learn-live-feedback.is-correct strong{color:#90e3b2}
.learn-hold-track{height:9px;border-radius:7px;background:#33495b;overflow:hidden}
.learn-hold-track>span{display:block;height:100%;background:#83d7b0;transition:width 65ms linear}
.learn-display:not(.learn-display-overlay):not(.learn-display-combined) .learn-tuner-ends{font-size:10px}
@media(min-width:760px){
 .learn-display:not(.learn-display-overlay):not(.learn-display-combined)>.learn-tuner .learn-tuner-meter{height:12px}
}

.learn-display-options button{width:46px;min-width:46px;min-height:42px;padding:7px!important;justify-content:center!important}
.learn-display-options .app-icon{width:22px;height:22px}
@media(max-width:600px){
 .learn-display-options{display:flex;grid-template-columns:none;grid-area:2/1/3/-1;justify-content:center;gap:8px}
 .learn-display-options button{min-height:44px;text-align:center;justify-content:center}
}

/* Compact controls shared by all Learn layouts. */
.learn-topline{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.learn-view-controls{display:flex;flex-wrap:wrap;align-items:center;gap:5px}
.learn-display-options,.learn-transport-controls,.learn-practice-controls{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.learn-view-controls button,.learn-practice-controls button{
 display:inline-flex;align-items:center;justify-content:center;width:44px;min-width:44px;min-height:44px;padding:6px!important;box-sizing:border-box
}
.learn-view-controls .app-icon,.learn-practice-controls .app-icon,.learn-practice-controls svg{width:21px;height:21px;flex:none}
.learn-practice-controls .learn-mic-toggle{border:1px solid #6a8293;background:#344759;color:#e8eff4;border-radius:8px}
.learn-practice-controls .learn-mic-toggle.is-listening{background:#235447;border-color:#86d7aa;color:#e7fff2}
.learn-arrow-next{display:flex;transform:rotate(180deg)}
.learn-record-toggle .app-icon{color:#f65d62;fill:#f65d62}
.learn-record-toggle.is-recording{border-color:#f65d62;background:#4d2931}
.learn-take-output{display:flex;align-items:center;gap:4px 14px;min-width:0;flex-wrap:wrap;font-size:12px;color:#d4e4ed}
.learn-take-output label{display:inline-flex;align-items:center;gap:5px;min-height:32px;font-weight:650}
.learn-take-output input{accent-color:#86dcb7}
.learn-take-status{font-size:12px;color:#e8d2a7;padding:3px 0}
.learn-headphone-toggle span{display:none}
@media(min-width:950px){.learn-view-controls .learn-headphone-toggle{width:auto;gap:4px}.learn-headphone-toggle span{display:inline}}
@media(max-width:520px){.learn-topline .learn-view-controls{flex-wrap:wrap}.learn-topline .learn-transport-controls{flex-wrap:nowrap}}
.learn-practice-controls{justify-content:center;margin:0;flex:0 0 auto}
.learn-mic-instructions{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.learn-display{grid-template-areas:"tuner" "guide" "diagram";grid-template-rows:auto}
.learn-display>.learn-tuner{grid-area:tuner;min-width:0;padding:6px 9px;gap:4px}
.learn-display:not(.learn-display-both):has(>.learn-guide):not(:has(>.learn-diagram)){grid-template-areas:"tuner" "guide"}
.learn-display:not(.learn-display-both):has(>.learn-diagram):not(:has(>.learn-guide)){grid-template-areas:"tuner" "diagram"}
.learn-display>.learn-guide{grid-area:guide}
.learn-display>.learn-diagram{grid-area:diagram;min-width:0;width:100%;box-sizing:border-box}
.learn-display-both{grid-template-columns:minmax(0,1fr);grid-template-areas:"tuner" "guide" "diagram"}
.learn-display-both>.learn-guide,.learn-display-both>.learn-diagram,.learn-display-both>.learn-tuner{grid-column:auto;grid-row:auto}
.learn-display-both>.learn-guide{grid-area:guide}
.learn-display-both>.learn-diagram{grid-area:diagram}
.learn-display-both>.learn-tuner{grid-area:tuner}
.learn-display-overlay{grid-template-areas:"tuner" "overlay"}
.learn-display-overlay>.learn-guide,.learn-display-overlay>.learn-diagram{grid-area:overlay}
.learn-display :deep(.performance-instrument-diagram.is-focus.is-learn){width:100%;max-width:none;min-width:0}
.learn-display :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard){width:100%;min-width:0;box-sizing:border-box;grid-template-columns:minmax(0,1fr)}
.learn-display :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard .diagram-string-row){width:100%;min-width:0;box-sizing:border-box;grid-template-columns:var(--fingerboard-columns)}
.learn-display :deep(.diagram-open-label){width:100%;min-width:0}
@media(min-width:900px) and (orientation:landscape){
 .learn-display-both{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-areas:"tuner tuner" "guide diagram";grid-template-rows:auto auto}
 .learn-display-overlay{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-areas:"tuner tuner" "guide diagram";grid-template-rows:auto auto}
 .learn-display-overlay>.learn-guide{grid-area:guide;background:#1a2a36}
 .learn-display-overlay>.learn-diagram{grid-area:diagram;background:#1a2a36;pointer-events:auto}
 .learn-display-overlay :deep(.diagram-violin-position){display:block}
 .learn-display-overlay :deep(.diagram-fingerboard){background:#152936}
 .learn-display-overlay :deep(.diagram-measure-chords),.learn-display-overlay :deep(.diagram-upcoming-measure){display:grid}
 .learn-display-overlay :deep(.diagram-string-stop span),.learn-display-overlay :deep(.diagram-open-label strong){color:inherit}
 .learn-display-overlay .learn-progress,.learn-display-overlay .learn-score-legend{color:#b7cbd8}
 /* Overlay paper opacity is inherited from the active slider at every width. */
 .learn-tuner{display:grid;grid-template-columns:minmax(0,auto) minmax(100px,1fr);align-items:center;column-gap:12px}
 .learn-tuner-title{grid-column:1;grid-row:1/3;justify-content:flex-start}
 .learn-tuner-meter{grid-column:2;grid-row:1;height:12px}
 .learn-tuner-ends{grid-column:2;grid-row:2}
 .learn-mic-row,.learn-live-feedback,.learn-hold-track,.learn-detected-pitch{grid-column:1/-1}
}
@media(max-width:600px){
 .learn-topline{justify-content:center}
 .learn-topline>strong{flex:1 1 100%;text-align:left}
 .learn-view-controls{justify-content:center;width:100%}
 .learn-view-controls button,.learn-practice-controls button{width:40px;min-width:40px;min-height:44px}
}

/* Learn controls live in the parent focus header. Content is a separate
   flexible grid, with no empty tuner row or orientation-dependent overlay. */
.learn-topline{justify-content:flex-end;min-width:0}
.learn-view-controls{width:auto;justify-content:flex-end}
.learn-view-controls button,.learn-practice-controls button{width:40px;min-width:40px;min-height:40px}
.learn-view-controls .learn-transport-controls{border-left:1px solid #526c7d;padding-left:6px}
.learn-tuner{width:100%;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,auto) minmax(100px,1fr);align-items:center;gap:3px 10px;padding:4px 6px;border:0;background:transparent}
.learn-tuner-title{grid-column:1;grid-row:1/3;justify-content:flex-start;gap:6px}
.learn-tuner-title .learn-mic-toggle{min-width:40px;width:40px;min-height:40px;padding:6px}
.learn-tuner-meter{grid-column:2;grid-row:1;height:10px}
.learn-tuner-ends{grid-column:2;grid-row:2;font-size:10px}
.learn-mic-row,.learn-live-feedback,.learn-hold-track,.learn-detected-pitch{grid-column:1/-1}
.learn-mic-row small{font-size:11px}
.learn-workspace{max-width:none;width:100%;min-height:0;flex:1 1 auto;align-self:stretch;gap:6px}
.learn-display,.learn-display-both,.learn-display-combined,.learn-display-overlay{
 flex:1 1 auto;min-height:0;grid-template-columns:minmax(0,1fr);
 grid-template-rows:minmax(0,1fr);grid-template-areas:"guide";align-items:stretch;
}
.learn-display:not(.learn-display-both):has(>.learn-diagram):not(:has(>.learn-guide)){grid-template-areas:"diagram"}
.learn-display:not(.learn-display-both):has(>.learn-guide):not(:has(>.learn-diagram)){grid-template-areas:"guide"}
.learn-display-both,.learn-display-combined{grid-template-areas:"guide" "diagram";grid-template-rows:minmax(180px,1fr) minmax(160px,1fr)}
.learn-display-overlay{grid-template-areas:"overlay";grid-template-rows:minmax(0,1fr);grid-template-columns:minmax(0,1fr)}
.learn-display>.learn-guide,.learn-display>.learn-diagram{min-height:0;align-self:stretch;box-sizing:border-box}
.learn-display>.learn-guide{display:flex;flex-direction:column;grid-area:guide}
.learn-display>.learn-diagram{grid-area:diagram}
.learn-display-overlay>.learn-guide,.learn-display-overlay>.learn-diagram{grid-area:overlay}
.learn-display-overlay>.learn-guide{background:transparent;z-index:1}
.learn-display-overlay>.learn-diagram{background:#c5d6e0;pointer-events:none;z-index:0}
.learn-display-overlay :deep(.diagram-fingerboard){background:transparent!important}
.learn-display-overlay :deep(.diagram-measure-chords),.learn-display-overlay :deep(.diagram-upcoming-measure){display:none}
.learn-display-overlay :deep(.diagram-violin-position){display:none}
.learn-display-overlay :deep(.diagram-string-stop span),.learn-display-overlay :deep(.diagram-open-label strong){color:#132f41}
.learn-display-overlay .learn-progress,.learn-display-overlay .learn-score-legend{color:#1f3444}
.learn-score-panel{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}
.learn-score-panel :deep(.score-preview){flex:1 1 auto;min-height:0;display:flex;flex-direction:column;margin:4px 0}
.learn-score-panel :deep(.score-preview-follow){height:0;flex:1 1 auto;min-height:92px}
@media(prefers-reduced-motion:no-preference){
 .learn-score-panel[data-score-beat="pulse"] :deep(.score-measure-active .vf-stave path){stroke:#008178!important;stroke-width:1.75px}
 .learn-score-panel[data-score-beat="downbeat"] :deep(.score-measure-active .vf-stave path){stroke:#ad6200!important;stroke-width:2px}
 .learn-score-panel[data-score-beat="pulse"] :deep(.score-preview-themed .score-measure-active .vf-stave path){stroke:#6ff0c6!important}
 .learn-score-panel[data-score-beat="downbeat"] :deep(.score-preview-themed .score-measure-active .vf-stave path){stroke:#ffcf74!important}
}
.learn-display-overlay .learn-score-panel :deep(.score-preview){background:var(--score-paper)!important}
.learn-display-overlay .learn-score-panel :deep(.score-preview-canvas),
.learn-display-overlay .learn-score-panel :deep(.score-preview-canvas svg){background:transparent!important}
.learn-display-overlay>.learn-diagram{grid-area:overlay;align-self:stretch;justify-content:center}
.learn-display-overlay>.learn-diagram :deep(.performance-instrument-diagram){height:100%;width:100%;min-height:0}
.learn-display-overlay>.learn-diagram :deep(.diagram-visual-stage){flex:1 1 auto;min-height:0;width:100%;display:flex;align-items:center}
.learn-display-overlay>.learn-diagram :deep(.diagram-fingerboard){width:100%;max-width:none}

.learn-display-overlay :deep(.performance-instrument-diagram.is-focus.is-learn){align-self:stretch;justify-content:center}
.learn-overlay-cue{color:inherit}
@media(min-width:900px) and (orientation:landscape){
 .learn-display-both:not(.learn-display-overlay),.learn-display-combined{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-areas:"guide diagram";grid-template-rows:minmax(0,1fr)}
}
@media(max-width:650px){
 .learn-topline,.learn-view-controls{justify-content:flex-start}
 .learn-tuner{grid-template-columns:minmax(0,1fr)}
 .learn-tuner-title,.learn-auto-tuner{grid-column:1;grid-row:auto}
}
.learn-bellows-unavailable{align-self:center;font-size:11px;color:#c7dbe6}
.learn-diagram:has(>.learn-bellows-unavailable){flex-direction:column}
.learn-diagram.learn-physical-diagram{min-height:0;justify-content:center}
@media(max-width:760px){
 .learn-display-combined>.learn-diagram.learn-physical-diagram{padding:5px}
}
</style>

<style scoped>
.learn-tuner-title .learn-tuner-pitch{flex:0 0 10.5em;width:10.5em;margin-right:0;white-space:nowrap;font-variant-numeric:tabular-nums}
.learn-tuner-title .learn-tuner-cents,.learn-feedback-cents{display:inline-block;flex:0 0 7ch;width:7ch;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.learn-live-feedback>strong{min-width:9em}
.learn-tuner-title{justify-content:flex-start}
@media(max-width:700px){.learn-tuner-title .learn-tuner-pitch{flex-basis:9.5em;width:9.5em}}

/* Two compact, full-height feedback bars with text over the live fills. */
.learn-active-bars{--live-bar-height:clamp(44px,6dvh,68px);grid-column:1/-1;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px;min-width:0}
.learn-active-bars>.learn-hold-track,.learn-active-bars>.learn-live-feedback{position:relative;grid-column:auto;display:flex;align-items:stretch;align-self:stretch;padding:0;gap:0;min-width:0;height:var(--live-bar-height);overflow:hidden;border:1px solid #526c7d;border-radius:7px;background:#253b4b;box-sizing:border-box}
.learn-active-bars .learn-hold-track.is-listening .learn-bar-content>strong{font-size:clamp(16px,3vw,23px)}
.learn-active-bars .learn-hold-fill{position:absolute;inset:0 auto 0 0;height:100%;background:#39765f}
.learn-bar-content{position:relative;z-index:2;flex:1;min-width:0;display:flex;align-items:center;justify-content:center;padding:0 3px;text-align:center;color:#fff;font-variant-numeric:tabular-nums;pointer-events:none;text-shadow:0 1px 3px #101820,0 0 4px #101820}
.learn-bar-content>strong{font-size:calc(var(--live-bar-height)*.76);line-height:1;font-weight:800;white-space:nowrap;color:inherit}
.learn-active-bars .learn-bar-content>span,.learn-live-pitch-ends{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.learn-active-bars>.learn-live-feedback.is-correct{border-color:#69d5a1}
.learn-pitch-comparison{display:flex;align-items:center;justify-content:center;gap:3px}
.learn-pitch-mismatch{color:#ffcfb9}
.learn-active-bars>.learn-live-feedback .learn-bar-content>strong:not(.learn-pitch-comparison){font-size:calc(var(--live-bar-height)*.48)}
@media(max-width:650px), (max-height:500px) and (pointer:coarse){
 .learn-active-bars{--live-bar-height:30px;gap:4px}
 .learn-active-bars .learn-bar-content>strong{font-size:23px}
 .learn-active-bars>.learn-live-feedback .learn-bar-content>strong:not(.learn-pitch-comparison){font-size:16px}
}
@media(max-width:360px){
 .learn-active-bars .learn-pitch-comparison{font-size:19px;gap:2px}
}

/* Compact, grouped practice settings; scroll without pushing the score out of view. */
.learn-range-settings{display:flex;align-items:center;gap:4px;flex:0 0 auto;min-width:0}
.learn-topline .learn-view-controls{flex-wrap:wrap}
.learn-settings-dialog{width:min(720px,calc(100vw - 20px));max-width:100%;max-height:min(760px,88dvh);padding:0;box-sizing:border-box;overflow:auto;overscroll-behavior:contain;border:1px solid #6f899a;border-radius:12px;background:#192e3d;color:#eef6fa;box-shadow:0 16px 42px #0008}
.learn-settings-dialog::backdrop{background:#0b141cc9}
.learn-settings-dialog>.learn-settings{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));align-items:start;gap:8px;max-height:none;overflow:visible;margin:0;padding:10px;border:0;box-sizing:border-box}
.learn-settings-heading{position:sticky;top:0;z-index:1;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;background:#192e3d;border-bottom:1px solid #526c7d}
.learn-settings-heading h3{margin:0;font-size:17px;color:#f0f5f8}
.learn-settings-heading button{min-height:38px;padding:4px 12px}
.learn-settings-group{min-width:0;margin:0;padding:7px 9px 9px;border:1px solid #526c7d;border-radius:7px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:7px;background:#223746}
.learn-settings-group legend{font-size:13px;font-weight:800;color:#c5e9fb;padding:0 4px}
.learn-settings .learn-settings-range{grid-column:1/-1;display:block}
.learn-settings-group>label{min-width:0;font-size:13px;line-height:1.25;gap:4px;color:#e4edf3}
.learn-settings-group>label select{min-height:38px;font-size:13px;margin:0;padding:4px 5px}
.learn-settings-group .learn-check{min-width:0;min-height:34px;align-self:center;gap:6px}
.learn-settings-group .learn-check input{flex:0 0 18px;margin:0}
.learn-settings-group .learn-setting-wide{grid-column:1/-1}
.learn-setting-inline{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px}
.learn-settings-group .learn-setting-inline strong,.learn-settings-group .learn-reference-readout strong{font-size:13px;color:#f1d69e}
.learn-settings-group .learn-reference-readout{justify-content:space-between}
.learn-settings-group input[type=range]{margin:0;min-height:28px}
@media(max-width:650px){
 .learn-settings-dialog>.learn-settings{grid-template-columns:minmax(0,1fr);padding:6px;gap:6px}
 .learn-settings-group{padding:5px 6px 7px;gap:5px}
 .learn-settings-group>label select{font-size:14px;min-height:38px}
}
.learn-bellows-unavailable{align-self:center;font-size:11px;color:#c7dbe6}
.learn-diagram:has(>.learn-bellows-unavailable){flex-direction:column}
.learn-diagram.learn-physical-diagram{min-height:0;justify-content:center}
@media(max-width:760px){
 .learn-display-combined>.learn-diagram.learn-physical-diagram{padding:5px}
}
</style>

<style scoped>
/* Keep the score as the full-size foreground and the diagram as a compact
   backing layer at the bottom, rather than stretching the diagram to the score. */
:is(.learn-display-overlay,.learn-display-combined)>.learn-diagram{
 align-self:end;align-items:flex-end;justify-content:center;height:auto;min-height:0;
 max-height:100%;padding:3px 6px;overflow:hidden;
}
:is(.learn-display-overlay,.learn-display-combined)>.learn-diagram :deep(.performance-instrument-diagram.is-focus.is-learn){
 height:auto;min-height:0;width:100%;max-width:none;align-self:end;justify-content:flex-end;
 padding:0;gap:2px;
}
:is(.learn-display-overlay,.learn-display-combined)>.learn-diagram :deep(.diagram-visual-stage){
 flex:0 0 auto;height:auto;min-height:0;align-items:flex-end;
}
:is(.learn-display-overlay,.learn-display-combined)>.learn-diagram :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-fingerboard){
 height:auto;min-height:0;max-height:none;flex:0 0 auto;width:100%;
 grid-auto-rows:auto;align-content:end;justify-content:flex-end;gap:2px;padding:3px;
}
:is(.learn-display-overlay,.learn-display-combined)>.learn-diagram :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-string-row){
 min-height:0;height:clamp(20px,3.2dvh,30px);gap:3px;flex:0 0 auto;
}
:is(.learn-display-overlay,.learn-display-combined)>.learn-diagram :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-stop-header){
 height:16px;min-height:16px;line-height:16px;
}
:is(.learn-display-overlay,.learn-display-combined)>.learn-diagram :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-string-stop),
:is(.learn-display-overlay,.learn-display-combined)>.learn-diagram :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-open-label){
 height:100%;min-height:0;max-height:100%;
}
:is(.learn-display-overlay,.learn-display-combined)>.learn-diagram :deep(.performance-instrument-diagram.is-focus.is-learn .diagram-string-stop span),
:is(.learn-display-overlay,.learn-display-combined)>.learn-diagram :deep(.diagram-open-label strong){font-size:clamp(12px,2.2dvh,22px)}
.learn-bellows-unavailable{align-self:center;font-size:11px;color:#c7dbe6}
.learn-diagram:has(>.learn-bellows-unavailable){flex-direction:column}
.learn-diagram.learn-physical-diagram{min-height:0;justify-content:center}
@media(max-width:760px){
 .learn-display-combined>.learn-diagram.learn-physical-diagram{padding:5px}
}
</style>

<style scoped>
/* The integrated pitch bar is the sole pitch meter in target practice. */
.learn-tuner{grid-template-columns:minmax(0,1fr)}
.learn-tuner .learn-tuner-title{grid-column:1;grid-row:auto}
.learn-tuner.is-live-practice .learn-mic-row{gap:3px}
@media(max-width:760px){
 .learn-topline,.learn-view-controls,.learn-display-options,.learn-transport-controls,.learn-practice-controls{gap:3px;flex-wrap:nowrap}
 .learn-view-controls{width:100%;justify-content:flex-start}
 .learn-view-controls button,.learn-practice-controls button,.learn-tuner-title>button,.learn-tuner-title .learn-mic-toggle{width:38px;min-width:38px;height:40px;min-height:40px;padding:4px}
 .learn-view-controls .learn-transport-controls{padding-left:3px}
 .learn-tuner{padding:0;gap:3px}
 .learn-tuner-title{gap:3px;justify-content:flex-start}
 .learn-tuner.is-live-practice .learn-active-bars{--live-bar-height:34px}
 .learn-tuner.is-live-practice .learn-mic-row{height:5px;min-height:0;overflow:hidden;padding:0}
 .learn-tuner.is-live-practice .learn-mic-row meter{width:100%;max-width:100%;flex:1 1 100%;height:5px}
 .learn-tuner.is-live-practice .learn-mic-row small{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
 .learn-tuner.is-live-practice .learn-bar-content>strong{font-size:25px}
 .learn-tuner.is-live-practice .learn-live-feedback .learn-bar-content>strong:not(.learn-pitch-comparison){font-size:18px}
}
.learn-bellows-unavailable{align-self:center;font-size:11px;color:#c7dbe6}
.learn-diagram:has(>.learn-bellows-unavailable){flex-direction:column}
.learn-diagram.learn-physical-diagram{min-height:0;justify-content:center}
@media(max-width:760px){
 .learn-display-combined>.learn-diagram.learn-physical-diagram{padding:5px}
}
</style>

<style scoped>
/* In split mode the score takes the remaining height; the diagram only
   takes its intrinsic compact height. Keep wide landscape splits side by side. */
.learn-display-combined{grid-template-rows:minmax(180px,1fr) auto}
.learn-display-combined>.learn-diagram{align-self:end}
.learn-display-combined :deep(.diagram-measure-chords),
.learn-display-combined :deep(.diagram-upcoming-measure){display:none}
@media(min-width:900px) and (orientation:landscape){
 .learn-display-combined{grid-template-rows:minmax(0,1fr)}
}
.learn-bellows-unavailable{align-self:center;font-size:11px;color:#c7dbe6}
.learn-diagram:has(>.learn-bellows-unavailable){flex-direction:column}
.learn-diagram.learn-physical-diagram{min-height:0;justify-content:center}
@media(max-width:760px){
 .learn-display-combined>.learn-diagram.learn-physical-diagram{padding:5px}
}
</style>

<style scoped>
/* The wide string diagram is most useful below the independently scrolling score. */
@media(min-width:900px) and (orientation:landscape){
 .learn-display.learn-string-layout.learn-display-combined:not(.learn-display-overlay){grid-template-columns:minmax(0,1fr);grid-template-areas:"guide" "diagram";grid-template-rows:minmax(0,1fr) auto;gap:6px}
 .learn-display.learn-string-layout.learn-display-combined:not(.learn-display-overlay)>.learn-guide{grid-column:1;grid-row:1;min-height:0;overflow:hidden}
 .learn-display.learn-string-layout.learn-display-combined:not(.learn-display-overlay)>.learn-diagram{grid-column:1;grid-row:2;width:100%;align-self:end}
 .learn-display.learn-string-layout.learn-display-combined:not(.learn-display-overlay)>.learn-diagram :deep(.diagram-string-row){height:clamp(22px,3.8dvh,38px)}
}
.learn-bellows-unavailable{align-self:center;font-size:11px;color:#c7dbe6}
.learn-diagram:has(>.learn-bellows-unavailable){flex-direction:column}
.learn-diagram.learn-physical-diagram{min-height:0;justify-content:center}
@media(max-width:760px){
 .learn-display-combined>.learn-diagram.learn-physical-diagram{padding:5px}
}
.learn-view-controls .learn-tutor-toggle{width:auto;min-width:40px;min-height:40px;display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
.learn-tutor-toggle svg{width:16px;height:16px}
@media(max-width:590px){.learn-view-controls .learn-tutor-toggle{width:38px;min-width:38px}.learn-tutor-toggle span{display:none}.learn-tutor-toggle svg{width:20px;height:20px}}
/* The interactive banks take the full practice column, including their
   direction controls and inline tutor cue. */
.learn-display.learn-bandoneon-playing{flex:0 0 auto;grid-template-columns:minmax(0,1fr);grid-template-rows:auto;grid-template-areas:"diagram"}
.learn-display.learn-bandoneon-playing.learn-display-both{grid-template-rows:auto auto;grid-template-areas:"guide" "diagram"}
.learn-display.learn-bandoneon-playing>.learn-diagram{
 grid-column:1;width:100%;max-width:none;max-height:none;align-self:start;
 display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;
 overflow:visible;gap:4px;padding:5px
}
.learn-display.learn-bandoneon-playing>.learn-guide{min-height:0}
@media(max-height:760px),(max-width:660px){
 .learn-display.learn-bandoneon-playing.learn-display-both{grid-template-areas:"diagram" "guide"}
}
</style>

<style scoped>
.learn-view-controls .learn-lyrics-toggle{width:auto;min-width:42px;gap:4px;padding-inline:6px!important}
@media(max-width:355px){.learn-lyrics-toggle>span{display:none}}
/* Karaoke uses a wide, readable line above the solo score, never the
   short overlay designed for a fingerboard. */
.learn-display.learn-display-voice-lyrics{grid-template-columns:minmax(0,1fr);grid-template-areas:"diagram" "guide";grid-template-rows:auto minmax(0,1fr)}
.learn-display.learn-display-voice-lyrics>.learn-guide{grid-area:guide}
.learn-display.learn-display-voice-lyrics>.learn-diagram{
 grid-area:diagram;align-self:start;min-height:0;max-height:none;width:100%;padding:0;
 border:0;background:transparent;overflow:visible;
}
.learn-voice-karaoke{--stage-lyrics-height:clamp(85px,14dvh,130px)}
.learn-no-voice-lyrics{display:grid;gap:4px;width:100%;padding:10px 12px;border:1px solid #5a7394;border-radius:9px;background:#22364b;color:#e4edf5}
.learn-no-voice-lyrics span{font-size:.83rem;color:#c6d9e5}
</style>

<style scoped>
.learn-diagram.learn-piano-practice-diagram{display:flex;flex-direction:column;align-items:stretch;align-self:start;height:auto;min-height:0;max-height:none;overflow:visible;padding:4px 5px;gap:4px}
.learn-piano-midi-controls{display:flex;align-items:center;flex-wrap:wrap;gap:3px 8px;padding:4px 5px}
.learn-piano-midi-controls p{margin:0;font-size:.72rem}
.learn-piano-midi-controls .hint{flex-basis:100%}
@media(max-width:899px),(orientation:portrait){
 .learn-display-combined:has(>.learn-piano-practice-diagram){grid-template-rows:minmax(100px,1fr) auto}
}
.learn-diagram.learn-piano-fingering-on{flex-direction:column;align-items:stretch;gap:5px}
@media(min-width:580px) and (max-height:530px) and (orientation:landscape){
 /* A short screen has room beside the score, not underneath it. Keep the
  * physical keys and feedback visible instead of shrinking either surface. */
 .learn-display-combined:has(>.learn-piano-practice-diagram){
  grid-template-columns:repeat(2,minmax(0,1fr));grid-template-areas:"guide diagram";grid-template-rows:minmax(125px,1fr)
 }
 .learn-piano-topline .learn-view-controls .learn-tutor-toggle{width:38px;min-width:38px;justify-content:center}
 .learn-piano-topline .learn-tutor-toggle span{display:none}
}
.learn-display.learn-guitar-layout .learn-diagram{display:flex;min-height:0;flex-direction:column;align-items:stretch;max-height:none;overflow:visible;justify-content:center}
.learn-display.learn-guitar-layout.learn-display-combined{grid-template-rows:minmax(140px,1fr) auto}
.learn-display.learn-guitar-layout.learn-display-combined>.learn-diagram{align-self:start}
.learn-display.learn-guitar-layout:has(.tutor-playable) .learn-diagram{container-type:inline-size}
@media(min-width:700px) and (orientation:landscape){
 .learn-display.learn-guitar-layout.learn-string-layout.learn-display-combined:not(.learn-display-overlay){
   grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);grid-template-areas:"guide diagram";grid-template-rows:minmax(150px,1fr)
 }
 .learn-display.learn-guitar-layout.learn-string-layout.learn-display-combined:not(.learn-display-overlay)>.learn-diagram{grid-column:2;grid-row:1}
}
.learn-expressive-toggle{justify-self:start;margin:.15rem 0}
.learn-expressive-toggle[aria-pressed=true]{background:#eed49e;color:#17272d;border-color:#ffebb9;font-weight:750}
</style>

<style scoped>
/* Idle diagnostics must not take a row away from the written score.
   Active, pending and error states remain visible; only the idle status is visually compacted. */
.learn-midi-idle{padding:0;border:0;background:transparent;box-shadow:none}
.learn-midi-idle .hint,.learn-tuner-idle .learn-mic-row{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;margin:0;padding:0}
.learn-tuner-idle{padding:0;border:0;background:transparent;box-shadow:none;min-height:0}
.learn-tuner-idle .learn-tuner-title{margin:0;gap:4px;justify-content:flex-start}
.learn-midi-toggle,.learn-tutor-toggle,.learn-headphone-toggle,.learn-tuner-title button{min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center}
</style>
