<script setup lang="ts">
import {fillBlankMeasureChords,fillChordsBeforeGenerate,chordSuggestionSummary} from './measureChordInference';
import {canRefineArrangementFinding,diagnoseArrangement,dismissedReviewIds,refineArrangement,type Diagnostic} from "./arrangementDiagnostics";
import {isOrchestraStyle,phraseStyleKey,styleStrength} from './orchestraStyle';
import {enableMidi,midiSupported,midiInputId,midiStatus,subscribeMidi,midiOutput,midiOutputEnabled,sendMidiNote,sendMidiPedal,panicMidi} from "./midiSession";
import MidiDiagnostics from './MidiDiagnostics.vue';
import {assignCapturedPedal,capturedPedalSpans,type MidiPedalTransition} from './midiCapture';
import {shallowReactive,computed,ref,shallowRef,watch,onMounted,onBeforeUnmount,nextTick,defineAsyncComponent} from 'vue';
import {applyOrchestrationRangeSettings,orchestrationMeasureRange,readOrchestrationRangeSettings,type RangeSettingField} from './orchestrationRangeSettings';
import AppIcon from './AppIcon.vue';
import {useDisplayFeatures} from './displayFeatures';
import {editCategories,musicalEditActions,executeMusicalEdit,editNoteKey,editPartNoteKeys,resolveEditSelection,type EditCategory,type MusicalEditContext,type MusicalEditResult,type EditSelection,type NoteEntryEdit,type NoteGeometryEdit,type NoteNotationEdit} from './musicalEdit';
import {guitarScoreEdit,isGuitarEdit} from './guitarMusicalEdit';
import {projectEditPreview,type PreviewOriginal} from './editPreview';
import {draftAuditionEvents} from './editAudition';
import {normalizeBrushStroke,type BrushPoint,type BrushStroke} from './brushGesture';
import {instrumentBrushes,type BrushKind,type MusicalBrush} from './musicalBrush';
import {verifyArrangementReshape} from './arrangementEditSafety';
import {fetchAppBuild,appUpdateUrl,cleanAppUpdateUrl} from './appUpdate';
import InstrumentBadge from './InstrumentBadge.vue';
import LeadMelodyGrid from './LeadMelodyGrid.vue';
const ScorePreview=defineAsyncComponent(()=>import('./ScorePreview.vue'));
const ArrangementScore=defineAsyncComponent(()=>import('./ArrangementScore.vue'));
import {duplicateProjectSection} from './sectionDuplication';
import {normalizedTempoExpressions,validateTempoExpressions,tempoAutomationPoints,performanceTempoAtBeat,scoreClockSeconds,soundingSeconds,type TempoExpressions} from './tempoExpressions';
import {copyMeasureRange,pasteMeasureRange,clearMeasureRange,insertBlankMeasures,deleteMeasureRange,previewMeasurePaste,previewMeasureMove,moveMeasureRange,ALL_MEASURE_FIELDS,type MeasureRange,type MeasureFields,type MeasureClipboard,type PasteMode} from './measureClipboard';
import {deleteProjectSection} from './sectionDeletion';
import LiveCaptureTransport from './LiveCaptureTransport.vue';
import PracticeRecordingBeat from './PracticeRecordingBeat.vue';
import type {RecordingBeatTick} from './practiceRecordingPulse';
import RecordFocusView from './components/recording/RecordFocusView.vue';
import RecordInputSettings from './components/recording/RecordInputSettings.vue';
import {createGuitarCompasCaptureQueue,planRecordedGuitarCompas,type RecordGuitarCompas} from './guitarCompasCapture';
import {bandoneonChordPalette} from './bandoneonChordShapes';
import {bowedHarmonyPalette} from './bowedHarmony';
import {smartHarmonyAt} from './smartHarmony';
import SmartPlayPanel from './SmartPlayPanel.vue';
import {defaultSmartPlay,planSmartBar,smartPatterns,smartPitchAllowed,type SmartPad} from './smartPlay';
import RecordGuitarCompasControl from './components/recording/RecordGuitarCompas.vue';
import {isPlayableKeyActivation} from './playableKeyActivation';
import {guitarChordPalette} from './guitarChordStrip';
import {guitarInputHarmony} from './smartGuitarInput';
import PlayableInstrumentSurface from './components/instruments/PlayableInstrumentSurface.vue';
import {isMelodicPart,playMelodicInput} from './melodicInput';
import DigitalInstrumentSurface from './components/instruments/DigitalInstrumentSurface.vue';
import {useExpressiveRecordInput} from './composables/useExpressiveRecordInput';
import {recordedPerformanceFields,type RecordedPerformanceFields,type RecordSurfaceAttack} from './recordInstrumentEvents';
import BandoneonCaptureKeyboard from './BandoneonCaptureKeyboard.vue';
import BandoneonViewOptions from './BandoneonViewOptions.vue';
import TutorPlayableSurface from './TutorPlayableSurface.vue';
import {shiftPianoRecordBounds} from './tutorPlayableSurface';
import type {BandoneonButton,BellowsDirection} from './bandoneonLayout';
import CaptureTimingControls from './CaptureTimingControls.vue';
import RecordingTakes from './RecordingTakes.vue';
import {confineStudioDraft,normalizeRecordingStudio,partitionStudioEvents,planStudioEdit,studioLayoutKey,studioWindow,STUDIO_EVENT_LIMIT,STUDIO_TAKE_LIMIT,type StudioMode,type StudioTake,type StudioWindow} from './recordingStudio';
import CaptureTakePreview from './CaptureTakePreview.vue';
import {captureTimingPreview,captureReviewNotes,type CaptureReviewNote,type CaptureTakeTiming} from './captureTakeReview';
import MicrophoneTuner from './MicrophoneTuner.vue';
import GuitarFretboardView from './GuitarFretboardView.vue';
import GuitarStringTuner from './GuitarStringTuner.vue';
import {isGuitarInstrument} from './guitarFretboard';
import {planGuitarPassage} from './guitarPassagePlan';
import {guitarAttackBeats,guitarViewCue} from './guitarPracticeCues';
import {practiceMidi} from './learnPitch';
import {vocalPhrases,suggestVocalAlignment,alignedLyric} from './vocalPhraseAlignment';
import {detectMonophonicPitch} from './microphonePitch';
import {reprocessPitchFrames,quantizeMicrophoneNotes,DEFAULT_PITCH_POSTPROCESS,type PitchPostprocessOptions,type ProcessedPitchNote} from './pitchPostprocess';
import PhrasePlanEditor from './PhrasePlanEditor.vue';
import PerformanceChordDiagram from './PerformanceChordDiagram.vue';
import PerformanceRoleCues from './PerformanceRoleCues.vue';
import PerformanceLyricLine from './PerformanceLyricLine.vue';
import LeadAlignmentView from './LeadAlignmentView.vue';
import {createLeadAlignment,alignmentBars,applyAlignmentVoice,importAlignmentChords,serializeVisualAlignment,type LeadAlignment} from './leadAlignment';
import {stageDynamicAlpha,stageDynamicMeter} from './stageDynamics';
import PianoFocusView from './PianoFocusView.vue';
import {guitarExampleProject,guitarExamples} from './guitarExamples';
import InstrumentLearnView,{type PracticeDisplay} from './InstrumentLearnView.vue';
import {DEFAULT_A4_HZ,MIN_A4_HZ,MAX_A4_HZ,validReferenceHz,tuningReferenceFor} from './instrumentTuning';
import MeasureRangeControl from './MeasureRangeControl.vue';
import SectionRangePicker from './SectionRangePicker.vue';
import MusicXmlMergeReview from './MusicXmlMergeReview.vue';
import EnsembleImportReview from './EnsembleImportReview.vue';
import CompleteScoreImportReview from './CompleteScoreImportReview.vue';
import {parseMusicXmlDetailed,type ParsedMusicXml} from './musicXmlImport';
import {readScoreImport} from './scoreImport';
import {chordEstimate,simplifyTangoStudyHarmony,applyReviewedMerge,undoReviewedMerge,previewMerge,completeMissingAccompaniment,accompanimentInstrument,type AccompanimentRhythm,type MergePlan} from './musicXmlMerge';
import type {PolySynth,Synth} from 'tone';
import {startAudioFromGesture} from './toneSession';
// Tone.js is loaded only after the first user audio gesture.
let Tone:typeof import('tone');
// The commit identifies the JavaScript actually running, not the latest remote build.
const runningAppBuild=import.meta.env.VITE_APP_BUILD_SHA||'';
const appBuildId=runningAppBuild.slice(0,7);
const appDisplayBuild=appBuildId||'unknown build';
import changelogMarkdown from '../CHANGELOG.md?raw';
import {demoProject,blankProject,generate,mergeScores,INSTRUMENTS,FACTORY_INSTRUMENTS,projectInstruments,syncActiveInstruments,setProjectRoster,INSTRUMENT_GROUPS,instrumentsForGroup,type InstrumentGroup,pianoStaffForPitch,partUsesGrandStaff,midiName,editorPitchName,parsePitch,scoreStats,type Project,type Note,type Instrument,type Role,defaultOrchestration,type ViolinTechnique,type BassTechnique,BASS_TECHNIQUES,bassTechniqueFor,type ArpeggioDirection,violinMarcatoBeatsFor,type FollowTarget,type FollowMethod,type Difficulty,type DynamicMark,DYNAMIC_MARKS,defaultInstrumentSettings,defaultExpression,convertTwoFourToFour,parseChordSequence,chordSequenceFromBeats,chordAt,chordTones,chordCompletions,completeChordToken,changeSectionKey,type SectionKeyChangeMode,instrumentActivity,transposeScore,defaultArticulation,measureArticulation,type Articulation,MAJOR_KEYS,MINOR_KEYS,sectionKey,soundingChord,stageHarmonyAt,transposeKeySignature,parseKeySignature,inferSectionKeys,sectionSpans,openingPickupBeats,sectionLetter,resizeSections,copySectionChords,noteEditorContext,noteEditorPitchClass,newNoteWrittenDuration,suggestedEditorNote,replaceInstrumentMeasure,resetInstrumentMeasure,instrumentRange,instrumentPitchPlayable,writtenInstrumentRange,writtenInstrumentPitchPlayable,editablePitchRange,adaptTransposedScore,planAdaptiveTransposition,planRegisterTransposition,instrumentFamily,noteSoundingDuration,noteSoundingVelocity,stringGlissandoPlayback,stringPitchAtBeat,ARTICULATION_GATES,figureMeasure,FIGURE_KINDS,assessPianoPlayability,type FigureKind} from './music';
import {listRosterPresets,saveRosterPreset,removeRosterPreset,getDefaultRoster,setDefaultRoster,type RosterPreset} from './rosterPresets';
import {download,exportMusicXml,exportCompressedMusicXml,exportMuseScoreMscz,exportAbc,exportMobileSheetsBundle,validateMusicXmlDurations,saveProject,loadProject,importMusicXml,importMidi,scoreFromParts,exportEditionPrintPack} from './io';
import {newLocalSongId,saveLocalSong,listLocalSongs,readLocalSong,deleteLocalSong,lastOpenedSongId,rememberOpenedSongId,type LocalSongSummary} from './localProjects';
import {measureLoopEvents} from './measureLoop';
import {noteGridSpan,noteGridViewport,NOTE_GRID_CELL_PX,NOTE_GRID_LABEL_PX,type NoteGridViewport} from './noteGridWindow';
import {EDITION_LEVELS,applyPhrasePlan,currentEditionLevel,getEditionInfo,regenerateActiveArrangement,regenerateInstrumentEdition,snapshotActiveEditions,switchInstrumentEdition} from './editions';
import {effectiveRole as plannedEffectiveRole,effectiveViolinTechnique as plannedViolinTechnique,effectiveBassTechnique as plannedBassTechnique,plannedArticulation,plannedMeasureActive,phraseMeasureMap,phrasePlanIsCurrent,type Phrase,type PhrasePlan} from './phrasePlan';
import {playExpressiveEvent,type ExpressiveEvent} from './expressiveAudio';
import {playGuitarNote,stopGuitarVoices,setGuitarGain,type GuitarVoice} from './guitarAudio';
import type {GuitarSampleRequest} from './guitarSamplePilot';
import {guitarAudioExpression,guitarPlaybackNotes,guitarSampleLocation,isGuitarPart,type GuitarAudioEvent} from './guitarPlayback';
import {prepareGuitarSamplePilot,snapshotGuitarSamplePilot,type GuitarSampleLookup} from './guitarSamplePilot';
import {clearRoomTail,readRoom,setRoom,roomInput,setRoomOutputMuted} from './audioEffects';
import RoomReverbSettings from './RoomReverbSettings.vue';
import {playBandoneonNote,stopBandoneonVoices,setBandoneonGain} from './bandoneonAudio';
import {sliceBellowsPressureCurve,validBellowsPressureCurve} from './bellowsPressureCurve';
import {isVoiceGuidePart,usesModeledAudio,playVoiceGuide,stopVoiceGuide,setVoiceGuideGain,type VoiceGuideHandle} from './voiceGuideAudio';
import BandoneonLayoutEditor from './BandoneonLayoutEditor.vue';
import BandoneonExpression from './BandoneonExpression.vue';
import {customBandoneonLayoutForPart,validateBandoneonLayout,type PortableBandoneonLayout} from './bandoneonLayoutFormat';
import {BANDONEON_MODELS,bandoneonModelForPart,bandoneonProfileForPart,physicalBandoneonLayoutForPart,authoritativeBandoneonLayoutForPart,bandoneonHandForPitch,type BandoneonModelId} from './bandoneon';
import {pizzicatoBank,usesPizzicatoBank,resolveStringTechnique,pizzicatoVariantBank,pizzicatoVariant} from './pizzicatoSamples';
import {needsSustainingSynth} from './sampleSustain';
import {arcoBank,canUseArcoSample,openPianoBank} from './openSampleBanks';
import {pianoChordPalette} from './pianoChordStrips';
import PianoRecordInput from './components/instruments/PianoRecordInput.vue';
import {createPianoRecordMonitor} from './pianoRecordModel';
import {playBowedInputAudio,setBowedInputGain,stopBowedInputAudio} from './bowedInputAudio';
import {localBowedFamily,prepareLocalBowed,type BowedSampleRequest} from './localBowedSamples';
import {prepareArcoSustain,playArcoSustain,stopArcoSustain,setArcoSustainGain,playSampleGesture} from './arcoSustain';
import {clampWrittenDuration,dragWrittenDuration,dragWrittenNotePosition,dragWrittenNoteLeftEdge,dragAbsoluteNotePosition,dragAbsoluteNoteLeftEdge} from './noteEditing';
import {RHYTHM_PRESETS,rhythmSlots,applyRhythmPreset,applyRhythmPattern,orchestraStyleRhythmForMeasure,validateRhythmPattern,quantizeRhythmPreset,addRhythmAttack,updateRhythmAttack,splitRhythmAttack,retimeMeasure,type RhythmSlot,type RhythmPreset,type RhythmMode} from './rhythmEditor';
import {listCustomRhythms,saveCustomRhythm,deleteCustomRhythm,type CustomRhythm} from './customRhythms';
import {rhythmPreviewForSelection,rhythmPreviewAudioPlan,type RhythmPreviewRow} from './rhythmPreview';
import {committedNamedRhythmPreset,presetRhythmSlots,nearestRhythmSlot,rhythmAttachmentValid,rhythmAttachmentLabel} from './rhythmSnap';
import {createLongPressMenu,isContextMenuKey} from './contextPress';
import {selectMapMeasure} from './mapSelection';
import {GESTURE_PRESETS,createTangoGesture,validateGesture,transposeTangoGesture,gestureLabel,gestureSvgPoints,type GesturePreset} from './tangoGestures';
import {capturePosition,addCapturedTap,rhythmFromTaps,melodyFromTaps,type CapturedTap} from './tapCapture';
import {quantizeInstrumentCapture,type InstrumentCaptureEvent,type TimedInstrumentCapture} from './instrumentCaptureTiming';
import {keyboardPitchOptions,keyboardPitches,defaultKeyboardRange,changeKeyboardBoundary,clampKeyboardPitch} from './melodyKeyboard';
import {autoPianoCaptureRange,PIANO_LOW,PIANO_HIGH} from './pianoRegisters';
import {classifyViolinCapture,type ViolinCaptureSample,type ViolinCaptureMode} from './violinCapture';
import type {TangoGesture} from './tangoGestures';
import {fingerboardStrings,visibleFingerboardFrets,fingerboardMidi,fingerboardMaxFret} from './stringFingerboard';
import {resolveEditorShortcut,type EditorKind} from './editorShortcuts';
import {practiceBellowsFrame,referenceBellowsDirection} from './bandoneonPracticeGuide';
import {bandoneonPlaybackPlan,bellowsGuideMarks,arrangementPlaybackWindow,arrangementCountInEnd,arrangementEventTime,playbackNotesInRange,tiedPlaybackNotes,pianoPlaybackNotes,pianoPedalWindows,type PlaybackOrigin,type BellowsPlaybackSegment} from './arrangementPlayback';
import {splitAtMeasureBoundaries,soundingNotesAtBeat,soundingPitchesAtBeat} from './performanceCues';
import {REHEARSAL_SPEEDS,normalizeRehearsalSpeed,effectiveTempo,beatOffsetTicks,playbackDuration,type RehearsalSpeed} from './playbackSpeed';
import {suggestViolinPosition} from './violinPositions';
import {stageInstrumentName} from './stageInstrumentName';
import {suggestStringMeasurePosition} from './stringPositionGuide';
import {parseLeadLyrics,exportLeadLyricsTab,positionLeadChords,lyricLineStarts,leadLyricsFromSong,readableLeadSheet} from './leadLyrics';
import {moveLeadSectionStart,insertSectionBoundary,removeSectionBoundary} from './leadSectionBoundary';
import {previewLeadSheetImport,projectFromLeadSheet,arrangeImportedSections,type LeadImportPreview} from './leadSheetImport';
// Local-first autosave: each song has a stable ID independent of its (editable) title.
const localSongId=ref('');
const homeOpen=ref(true);
const libraryLoading=ref(true);
const homeBusy=ref(false);
const homePracticePick=ref(false);
const directPracticePick=ref(false);
let practicePickerTrigger:HTMLElement|null=null;
const homeError=ref('');
const localSongs=ref<LocalSongSummary[]>([]);
const libraryReady=ref(false);
const saveStatus=ref('Opening local song library…');
let editVersion=0;
let autosaveTimer:ReturnType<typeof setTimeout>|undefined;
let saveQueue:Promise<void>=Promise.resolve();
function snapshot(p:Project):Project{return JSON.parse(JSON.stringify(p)) as Project;}
async function refreshLocalSongs(){localSongs.value=await listLocalSongs();}
function persistCurrent():Promise<void>{
  if(!libraryReady.value||!localSongId.value)return Promise.resolve();
  const id=localSongId.value;
  const current=snapshot(project.value);
  const version=editVersion;
  saveStatus.value='Saving locally…';
  saveQueue=saveQueue.catch(()=>{}).then(async()=>{
    await saveLocalSong(id,current);
    // A slower save from the previous song must not overwrite current UI status.
    if(localSongId.value===id){
      if(editVersion===version)saveStatus.value=`Saved locally · ${new Date().toLocaleTimeString()}`;
      await refreshLocalSongs();
    }
  });
  void saveQueue.catch(error=>{saveStatus.value=`Autosave failed: ${String(error)}`;message.value=saveStatus.value;});
  return saveQueue;
}
function scheduleAutosave(){
  if(!libraryReady.value||!localSongId.value)return;
  editVersion++;
  if(autosaveTimer)clearTimeout(autosaveTimer);
  saveStatus.value='Unsaved edits…';
  autosaveTimer=setTimeout(()=>{autosaveTimer=undefined;void persistCurrent().catch(()=>{});},650);
}
async function flushAutosave(){
  if(autosaveTimer){clearTimeout(autosaveTimer);autosaveTimer=undefined;await persistCurrent();}
  await saveQueue;
}
function stopPlayback(){
  // Some isolated capture test harnesses execute this transport helper without the full Vue setup.
  if(typeof waitingForSingerCue!=='undefined')waitingForSingerCue.value=false;
  if(typeof arrangementCountingIn!=='undefined')arrangementCountingIn.value=false;
  stopMicrophoneCapture();
  if(performanceTicker){clearInterval(performanceTicker);performanceTicker=undefined;}
  const wasPlayingArrangement=playing.value;
  const wasAuditioningCapture=typeof captureAuditioning!=='undefined'&&captureAuditioning.value;
  if(wasAuditioningCapture)clearCaptureAudition();
  const wasPlayingQuickDraft=typeof quickAuditionPlaying!=='undefined'&&quickAuditionPlaying.value;
  if(typeof quickAuditionPlaying!=='undefined'){
    quickAuditionSession++;
    clearTimeout(quickAuditionTimer);
    quickAuditionOutput?.disconnect();
    quickAuditionOutput=undefined;
    quickAuditionPlaying.value=false;
  }
  // Flush heard compás attacks before invalidating the current take.
  // A failed node release must not strand the flags in the recording state.
  let cleanupError:unknown=null;
  const safeRelease=(release:()=>void)=>{try{release();}catch(error){cleanupError??=error;}};
  if(typeof compasCaptureQueue!=='undefined'){
    const previous=compasCaptureQueue;compasCaptureQueue=undefined;
    if(previous)safeRelease(()=>previous.stop(captureRecording.value));
  }
  // Invalidate a pending Tone.start() before it can schedule anything.
  noteLoopSession++;rhythmLoopSession++;captureSession++;
  if(typeof stopReviewMeter==='function')safeRelease(stopReviewMeter);
  if(typeof cancelPendingMidiCapture==='function')cancelPendingMidiCapture();
  if(typeof cancelMidiStep==='function')cancelMidiStep();
  if(typeof finishMidiCapture==='function')safeRelease(()=>finishMidiCapture());
  if(typeof panicMidi==='function')safeRelease(()=>panicMidi());
  if(captureRecording.value&&typeof expressiveRecordSurface!=='undefined')safeRelease(()=>expressiveRecordSurface.value?.finishGestures?.());
  if(typeof expressiveRecordInput!=='undefined')safeRelease(()=>expressiveRecordInput.clear(performance.now(),captureRecording.value));
  if(typeof expressiveRecordSurface!=='undefined')safeRelease(()=>expressiveRecordSurface.value?.cancelGestures());
  if(typeof pianoRecordSurface!=='undefined')safeRelease(()=>pianoRecordSurface.value?.cancelGestures());
  if(typeof pianoRecordMonitor!=='undefined')safeRelease(()=>pianoRecordMonitor.clear());
  if(Tone&&typeof clearRoomTail==='function'&&(wasPlayingArrangement||wasPlayingQuickDraft||noteLoopPlaying.value||rhythmLoopPlaying.value||capturePlaying.value))
    safeRelease(()=>clearRoomTail(Tone.getContext().rawContext as AudioContext));
  // Keep the final held notes when Stop is pressed before the selected range ends.
  if(captureRecording.value)for(const id of [...heldCaptureKeys.keys()])
    safeRelease(()=>releaseCapturePianoKey({pointerId:id,type:'transport-end'} as PointerEvent));
  if(Tone&&(wasPlayingQuickDraft||playing.value||noteLoopPlaying.value||rhythmLoopPlaying.value||rhythmAuditionPlaying.value!==null||capturePlaying.value)){
    safeRelease(()=>{Tone.getTransport().stop();Tone.getTransport().cancel();});
  }
  safeRelease(()=>synth?.releaseAll());
  safeRelease(()=>stopBowedInputAudio());
  if(typeof stopArcoSustain==='function')safeRelease(()=>stopArcoSustain());
  if(typeof stopBandoneonVoices==='function'&&typeof Tone!=='undefined'&&Tone)safeRelease(()=>stopBandoneonVoices(Tone.getContext().rawContext as AudioContext));
  if(typeof stopVoiceGuide==='function'&&typeof Tone!=='undefined'&&Tone)safeRelease(()=>stopVoiceGuide(Tone.getContext().rawContext as AudioContext));
  if(typeof stopGuitarVoices==='function'&&typeof Tone!=='undefined'&&Tone)safeRelease(()=>stopGuitarVoices(Tone.getContext().rawContext as AudioContext));
  if(typeof captureModeledVoices!=='undefined')captureModeledVoices.clear();
  if(typeof captureMonitorStarts!=='undefined')captureMonitorStarts.clear();
  for(const voice of instrumentSynths.values())safeRelease(()=>voice.releaseAll());
  for(const voice of samplePlayers.values())safeRelease(()=>voice.releaseAll());
  if(typeof pizzicatoPlayers!=='undefined')for(const voice of [...pizzicatoPlayers.values(),...pizzicatoAlternates.values(),...pizzicatoSoftPlayers.values()])safeRelease(()=>voice.releaseAll());
  safeRelease(()=>rhythmLoopSynth?.triggerRelease());
  safeRelease(()=>captureKeySynth?.releaseAll());
  safeRelease(()=>captureClickSynth?.triggerRelease());
  if(typeof microphoneRoomMuted!=='undefined'&&microphoneRoomMuted){
   microphoneRoomMuted=false;
   safeRelease(()=>setRoomOutputMuted(Tone.getContext().rawContext as AudioContext,false));
  }
  if(cleanupError)audioStatus.value='Audio cleanup warning: '+String(cleanupError);
  playing.value=false;playbackOrigin.value=null;
  if(wasPlayingArrangement||audioStatus.value==='Starting playback…')audioStatus.value='Playback stopped';noteLoopPlaying.value=false;noteLoopBeat.value=-1;
  rhythmLoopPlaying.value=false;rhythmLoopBeat.value=-1;rhythmAuditionPlaying.value=null;
  if(captureRecording.value&&typeof finalizeStudioCapture==='function')safeRelease(finalizeStudioCapture);
  capturePlaying.value=false;captureRecording.value=false;captureCountingIn.value=false;capturePlayBar.value=-1;capturePlayBeat.value=-1;if(typeof microphoneBeatTick!=='undefined')microphoneBeatTick.value=null;heldCaptureKeys.clear();captureMonitorPitches.clear();captureViolinTraces.clear();captureHeldDisplay.value=[];if(typeof captureHeldButtons!=='undefined')captureHeldButtons.value=[];
}
function selectProjectInEditor(p:Project){
  closeRhythmMenu();closeDynamicsContext();
  closeInstrumentContext();
  phrasePlanDraft.value=undefined;
  stopPlayback();rawPitchFrames.value=[];rawPitchSession.value=null;pitchPreviewNotes.value=[];originalMicrophoneTake.value=[];pitchRawRevision.value++;
  studioDraftTakes.value=[];studioSelected.value='';studioPassEvents.value=[];
  instrumentCaptureEvents.value=[];instrumentCaptureSession.value=null;instrumentCaptureBase.value=[];
  syncActiveInstruments(p);restoringHistory=true;project.value=p;resetProjectHistory();restoringHistory=false;selectedBar.value=0;overviewFocus.value=0;performanceBeat.value=0;
  overviewStart.value=1;overviewEnd.value=Math.min(8,p.bars.length);mapRangeAnchor.value=null;
  chosenSection.value=p.bars[0]?.section??'A';noteSelected.value=-1;
  noteLoopFrom.value=1;noteLoopTo.value=firstNoteSectionEnd(p.bars);
  chordEditorOpen.value=false;pending.value=[];newSongOpen.value=false;rhythmCaptureTaps.value=[];melodyCaptureTaps.value=[];captureEditedRhythms.value={};
  leadDrafts.value={};pendingKeyChange.value=null;scoreEditReturn=null;leadVerseDrafts.value={};delete leadVisualSnapshots[1];delete leadVisualSnapshots[2];leadLyricsVerse.value=1;leadAlignmentDraft.value=null;leadAlignmentMode.value='visual';leadDisplayMode.value='sheet';
}
async function adoptLocalSong(p:Project){
  const id=newLocalSongId();
  if(libraryReady.value){await saveLocalSong(id,p);await refreshLocalSongs();}
  localSongId.value=id;rememberOpenedSongId(id);selectProjectInEditor(p);homeOpen.value=false;
}
async function chooseSongFromPicker(event:Event){
  const select=event.target as HTMLSelectElement;
  const id=select.value;
  select.value=localSongId.value;
  rememberActivity();
  const previous=localSongId.value;
  await openSongById(id);
  if(localSongId.value!==previous&&!id.startsWith('__example_'))restoreArrange(true);
}
async function openSongById(id:string){
  const guitarStudy=guitarExampleProject(id);
  if(guitarStudy){
    try{
      await flushAutosave();
      guitarStudy.generatedScore=generate(guitarStudy);
      await adoptLocalSong(guitarStudy);
      active.value='arrange';
      message.value=`Opened a new editable copy of ${guitarStudy.title} (${guitarStudy.bars.length} measures).`;
    }catch(error){message.value=`Could not open built-in song: ${String(error)}`;}
    return;
  }
  if(id==='__example_tigre_viejo__'){
    try{
      await flushAutosave();
      const {default:url}=await import('./presets/tigre-viejo-bowed-expression.tango.zip?url');
      const response=await fetch(url);
      if(!response.ok)throw Error('Example archive unavailable ('+response.status+')');
      const study=await loadProject(new File([await response.blob()],'tigre-viejo.tango.zip',{type:'application/zip'}));
      simplifyTangoStudyHarmony(study);
      await adoptLocalSong(study);
      active.value='arrange';
      message.value=`Opened a new editable copy of ${study.title} (${study.bars.length} measures).`;
    }catch(error){message.value=`Could not open built-in song: ${String(error)}`;}
    return;
  }
  if(id==='__example_pequena_2__'||id==='__example_la_melodia__'||id==='__example_hasta_siempre__'){
    try{
      await flushAutosave();
      const {default:source}=id==='__example_pequena_2__'
        ?await import('./presets/pequena-2.json?raw')
        :id==='__example_hasta_siempre__'
          ?await import('./presets/hasta-siempre-amor.json?raw')
          :await import('./presets/la-melodia-de-nuestros-adios.json?raw');
      const study=JSON.parse(source) as Project;
      await adoptLocalSong(study);
      active.value='arrange';
      message.value=`Opened a new editable copy of ${study.title} (${study.bars.length} measures).`;
    }catch(error){message.value=`Could not open built-in song: ${String(error)}`;}
    return;
  }
  await openLocalSong(id);
}
async function openLocalSong(id:string){
  if(!id||id===localSongId.value)return;
  try{
    await flushAutosave();
    const loaded=await readLocalSong(id);
    if(!loaded)throw Error('The selected song no longer exists');
    localSongId.value=id;rememberOpenedSongId(id);selectProjectInEditor(loaded);
    message.value=`Opened locally saved song: ${loaded.title}.`;
    saveStatus.value='Loaded from local library';
  }catch(error){message.value=`Could not open song: ${String(error)}`;}
}
async function duplicateLocalSong(){
  try{await flushAutosave();const duplicate=snapshot(project.value);duplicate.title=`${duplicate.title||'Untitled Tango'} (copy)`;await adoptLocalSong(duplicate);message.value='Created a separate local copy. Rename it in the Title field.';}
  catch(error){message.value=`Could not duplicate song: ${String(error)}`;}
}
async function deleteCurrentLocalSong(){
  if(!libraryReady.value||!localSongId.value)return;
  if(!window.confirm(`Permanently delete "${project.value.title||'Untitled Tango'}" from this browser? Export a .tango.json backup first if needed.`))return;
  try{
    await flushAutosave();const id=localSongId.value;
    await deleteLocalSong(id);delete activityContexts[id];saveActivityContexts();await refreshLocalSongs();
    const next=localSongs.value[0];
    if(next){const loaded=await readLocalSong(next.id);if(!loaded)throw Error('Next song is unavailable');localSongId.value=next.id;rememberOpenedSongId(next.id);selectProjectInEditor(loaded);restoreArrange(true);}
    else{localSongId.value='';rememberOpenedSongId('');showHome();}
    saveStatus.value='Local song deleted';message.value='Deleted selected song from this browser. Other songs are unchanged.';
  }catch(error){message.value=`Delete failed: ${String(error)}`;}
}
async function saveNow(){try{await flushAutosave();await persistCurrent();}catch(error){message.value=`Save failed: ${String(error)}`;}}
async function initializeLocalLibrary(){
  try{
    const entries=await listLocalSongs();localSongs.value=entries;
    const previous=lastOpenedSongId();
    const id=entries.some(song=>song.id===previous)?previous!:entries[0]?.id;
    if(id){const saved=await readLocalSong(id);if(saved){
       localSongId.value=id;selectProjectInEditor(saved);
       // Refresh restores the view and measure, but never starts sound automatically.
       try{
         const stageMeasure=performanceMode.value?localStorage.getItem('tango-last-performance-measure'):null;
         const measure=Number(stageMeasure??localStorage.getItem('tango-last-measure'));
         if(Number.isInteger(measure)&&measure>=0){selectedBar.value=Math.min(saved.bars.length-1,measure);performanceBeat.value=selectedBar.value*saved.beats;}
         const instrument=localStorage.getItem('tango-last-note-instrument');
         if(instrument&&projectInstruments(saved).includes(instrument))noteInst.value=instrument;
       }catch{/* Storage unavailable. */}
       message.value=`Restored ${saved.title} from this browser's local library.`;
     }}
    homeOpen.value=!localSongId.value;
    if(homeOpen.value)performanceMode.value=false;
    rememberOpenedSongId(localSongId.value);libraryReady.value=true;saveStatus.value='Autosave on · stored in this browser';
    libraryLoading.value=false;
    if(localSongId.value)await restoreStartupActivity();
  }catch(error){saveStatus.value=`Local storage unavailable: ${String(error)}`;message.value='Local autosave unavailable. Use Save .tango.json to keep a backup.';homeOpen.value=true;performanceMode.value=false;}
  finally{libraryLoading.value=false;}
}
// Keep topical menus mutually exclusive and close them after an action or outside click.
function onTopbarMenuToggle(event:Event){
  const menu=event.target as HTMLDetailsElement;
  if(!menu.open)return;
  document.querySelectorAll<HTMLDetailsElement>('.app-topbar .topbar-menu,.instrument-focus-toolbar .topbar-menu').forEach(other=>{
    if(other!==menu)other.open=false;
  });
}
function closeTopbarMenuOnAction(event:MouseEvent){
  const button=(event.target as HTMLElement).closest('button');
  if(!button)return;
  const menu=button.closest('details.topbar-menu') as HTMLDetailsElement|null;
  if(menu)menu.open=false;
}
function closeTopbarMenuFromKey(event:KeyboardEvent){
  const menu=event.currentTarget as HTMLDetailsElement;
  menu.open=false;
  menu.querySelector<HTMLElement>('summary')?.focus();
}
function closeOpenTopbarMenusOnOutside(event:PointerEvent){
  if((event.target as Element|null)?.closest?.('.app-topbar .topbar-menu,.instrument-focus-toolbar .topbar-menu'))return;
  document.querySelectorAll<HTMLDetailsElement>('.app-topbar .topbar-menu[open],.instrument-focus-toolbar .topbar-menu[open]').forEach(menu=>menu.open=false);
}
const compactHelp=ref(localStorage.getItem('tango-compact-help')!=='false');
watch(compactHelp,value=>localStorage.setItem('tango-compact-help',String(value)));
const advancedToolsOpen=ref(false);
const noteTabOrder=['notes','score','capture','figures','expression'] as const;
type NoteEditorTab=(typeof noteTabOrder)[number];
const noteEditorTab=ref<NoteEditorTab>((()=>{
 try{const tab=localStorage.getItem('tango-note-editor-subtab');return noteTabOrder.find(item=>item===tab)??'notes';}catch{return 'notes';}
})());
watch(noteEditorTab,tab=>{try{localStorage.setItem('tango-note-editor-subtab',tab);}catch{/* Storage disabled. */}});
// Focused note editing is a temporary, full-viewport UI state; it is not stored in the song.
const noteFocusMode=ref(false);
const noteFocusMore=ref(false);
const noteSettingsOpen=ref(false);
watch(noteSettingsOpen,open=>{void nextTick(()=>{
  if(open)noteEditorRegion.value?.querySelector<HTMLElement>('.note-settings-dialog')?.focus();
  else noteEditorRegion.value?.querySelector<HTMLElement>('.note-settings-icon')?.focus({preventScroll:true});
});});
function trapNoteSettingsTab(event:KeyboardEvent){
 const dialog=(event.currentTarget as HTMLElement).querySelector('.note-settings-dialog');
 if(!dialog)return;
 const items=Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled),select:not(:disabled),input:not(:disabled),summary,[href]'))
  .filter(item=>item.getClientRects().length>0&&item.tabIndex>=0);
 const first=items[0],last=items.at(-1),current=document.activeElement;
 if(event.shiftKey&&(current===first||current===dialog)){event.preventDefault();last?.focus();}
 else if(!event.shiftKey&&current===last){event.preventDefault();first?.focus();}
}

const noteLoopFrom=ref(1);
const noteLoopTo=ref(1);
const independentNoteLoop=ref(false);
const independentNoteLoopFrom=ref(1);
const independentNoteLoopTo=ref(1);
function firstNoteSectionEnd(bars:readonly {section:string}[]):number{
 const next=bars.findIndex(bar=>bar.section!==bars[0]?.section);
 return Math.max(1,next<0?bars.length:next);
}
const noteLoopMeasure=ref(-1);
function enterNoteFocusMode(){
  // Preserve the current editing tool when entering focus mode.
  noteDetailsPopup.value=false;noteFocusMore.value=false;
  syncVisibleMeasureSelection();
  noteFocusMode.value=true;
  void nextTick(()=>noteEditorRegion.value?.querySelector<HTMLButtonElement>('.note-focus-close')?.focus({preventScroll:true}));
}
function exitNoteFocusMode(){
  if(returnFromScoreEdit())return;
  if(noteLoopPlaying.value)stopNoteLoop();
  noteFocusMode.value=false;noteFocusMore.value=false;noteDetailsPopup.value=false;
  void nextTick(()=>noteEditorRegion.value?.querySelector<HTMLButtonElement>('.note-focus-enter')?.focus({preventScroll:true}));
}
function noteFocusLoopRange(){
  const max=project.value.bars.length;
  if(independentNoteLoop.value){
    const from=Math.max(1,Math.min(max,Math.round(Number(independentNoteLoopFrom.value)||1)));
    const to=Math.max(from,Math.min(max,Math.round(Number(independentNoteLoopTo.value)||from)));
    return {from:from-1,to:to-1};
  }
  const from=Math.max(1,Math.min(max,Math.round(Number(noteLoopFrom.value)||1)));
  const to=Math.max(from,Math.min(max,Math.round(Number(noteLoopTo.value)||from)));
  noteLoopFrom.value=from;noteLoopTo.value=to;
  return {from:from-1,to:to-1};
}
function syncVisibleMeasureSelection(){
  const first=noteLoopFrom.value-1,last=noteLoopTo.value-1;
  if(selectedBar.value<first||selectedBar.value>last)activateGridMeasure(first);
}
function changeFocusLoopFrom(){
  noteLoopFrom.value=Math.max(1,Math.min(project.value.bars.length,Math.round(Number(noteLoopFrom.value)||1)));
  if(noteLoopTo.value<noteLoopFrom.value)noteLoopTo.value=noteLoopFrom.value;
  syncVisibleMeasureSelection();
}
function changeFocusLoopTo(){
  noteLoopTo.value=Math.max(noteLoopFrom.value,Math.min(project.value.bars.length,Math.round(Number(noteLoopTo.value)||noteLoopFrom.value)));
  syncVisibleMeasureSelection();
}
function setNoteEditorMeasureRange(start:number,end:number){
 const max=project.value.bars.length;
 noteLoopFrom.value=Math.max(1,Math.min(max,Math.round(start)));
 noteLoopTo.value=Math.max(noteLoopFrom.value,Math.min(max,Math.round(end)));
 syncVisibleMeasureSelection();
}
/** Shift the selected continuous measure window without changing its length. */
function shiftNoteVisibleRange(delta:number){
  const max=project.value.bars.length;
  const span=noteLoopTo.value-noteLoopFrom.value;
  const from=Math.max(1,Math.min(max-span,noteLoopFrom.value+delta));
  const shift=from-noteLoopFrom.value;
  if(!shift)return;
  noteLoopFrom.value=from;noteLoopTo.value=from+span;
  activateGridMeasure(Math.max(from-1,Math.min(noteLoopTo.value-1,selectedBar.value+shift)));
}

// The visible phrase and playback loop intentionally use the same bounds.
const noteOverviewZoom=ref(110);
function setNoteOverviewCount(count:number){
  const from=selectedBar.value+1;
  noteLoopFrom.value=from;
  noteLoopTo.value=Math.min(project.value.bars.length,from+count-1);
}
const pianoPlayabilityWarnings=computed(()=>{
  if(!noteInst.value.startsWith('Piano'))return [];
  const visible=new Set(focusVisibleMeasures.value);
  return assessPianoPlayability(score.value[noteInst.value]??[],project.value,noteInst.value,'human')
    .filter(issue=>visible.has(issue.measure));
});
const focusVisibleMeasures=computed(()=>{
  const max=project.value.bars.length;
  const from=Math.max(1,Math.min(max,Math.round(Number(noteLoopFrom.value)||1)));
  const to=Math.max(from,Math.min(max,Math.round(Number(noteLoopTo.value)||from)));
  // The first section is the default; explicit start and end define the exact view.
  return Array.from({length:to-from+1},(_,i)=>from-1+i);
});
function focusMeasureNotes(bar:number){
  const beats=project.value.beats,begin=bar*beats,end=begin+beats;
  return (score.value[noteInst.value]??[]).filter(n=>n.start<end-1e-7&&n.start+n.duration>begin+1e-7);
}
function focusNoteLeft(note:{start:number;duration:number},bar:number):number{
  return Math.max(0,(note.start-bar*project.value.beats)/project.value.beats*100);
}
function focusNoteWidth(note:{start:number;duration:number},bar:number):number{
  const begin=bar*project.value.beats,end=begin+project.value.beats;
  return Math.max(1,(Math.min(end,note.start+note.duration)-Math.max(begin,note.start))/project.value.beats*100);
}
function focusNoteTop(pitch:number){
  const span=Math.max(1,noteViewEnd.value-noteViewStart.value);
  return Math.max(0,Math.min(100,(noteViewEnd.value-pitch)/span*100));
}
function activateGridMeasure(bar:number){
 if(selectedBar.value===bar)return;
 selectedBar.value=bar;
 overviewFocus.value=bar;
 noteSelected.value=-1;
}
function continuousVisibleNotes(pitch:number){
 return noteGridNotesByPitch.value.get(pitch)??[];
}
function focusMeasureOnsets(bar:number){
 return focusMeasureNotes(bar).filter(n=>Math.floor((n.start+1e-7)/project.value.beats)===bar);
}
function selectFocusMeasure(bar:number){
  if(bar===selectedBar.value)return;
  openNoteEditor(noteInst.value,bar);
}

function setNoteEditorTab(tab:NoteEditorTab){
 const entering=tab==='capture'&&noteEditorTab.value!=='capture';
 noteEditorTab.value=tab;noteDetailsPopup.value=false;noteFocusMore.value=false;
 if(entering&&instrumentFamily(noteInst.value)==='Piano'){
  resetPianoCaptureRegister();
  if(captureInputSource.value==='instrument'&&audioEngine.value==='samples'&&navigator.userActivation?.isActive)
   void warmRecordPiano(noteInst.value);
 }
}
function handleNoteTabKey(event:KeyboardEvent){
  if(!(event.target as HTMLElement|null)?.closest('[role="tab"]'))return;
  const key=event.key;
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(key))return;
  event.preventDefault();event.stopPropagation();
  const index=noteTabOrder.indexOf(noteEditorTab.value);
  const next=key==='Home'?0:key==='End'?noteTabOrder.length-1:key==='ArrowRight'?(index+1)%noteTabOrder.length:(index+noteTabOrder.length-1)%noteTabOrder.length;
  setNoteEditorTab(noteTabOrder[next]);
  void nextTick(()=>noteEditorRegion.value?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus({preventScroll:true}));
}
const noteDetailsPopup=ref(false);
function scrollMapEditPanel(){document.querySelector('.overview-edit')?.scrollIntoView({behavior:'smooth',block:'center'});}
const statusVisible=ref(false);const statusDismissed=ref(false);const projectDrawerOpen=ref(false);const importDialogOpen=ref(false);const noteEditorSettingsOpen=ref(false);const audioStatus=ref('Audio not tested');const project=ref<Project>(blankProject());const phrasePlanDraft=ref<PhrasePlan|undefined>();type WorkspaceTab='structure'|'lead'|'arrange'|'rhythm'|'notes'|'about';
const workspaceTabs:readonly WorkspaceTab[]=['structure','lead','arrange','notes','rhythm','about'];
function initialWorkspaceTab():WorkspaceTab{
  try{
    const saved=localStorage.getItem('tango-active-tab');
    if(saved&&workspaceTabs.includes(saved as WorkspaceTab))return saved as WorkspaceTab;
  }catch{/* Storage may be disabled; default to the first tab. */}
  return 'structure';
}
type ChangelogEntry={id:string;version:string;title:string;date:string;details:string[];major:boolean};
const releaseHistory:ChangelogEntry[]=(()=>{
 const lines=changelogMarkdown.split(/\r?\n/);
 const entries:ChangelogEntry[]=[];
 const heading=/^##\s+(.+)$/;
 const version=/\bv(\d+)\.(\d+)(?:\.(\d+))?\b/i;
 for(let i=0;i<lines.length;i++){
  const match=lines[i].match(heading);
  if(!match)continue;
  const number=match[1].match(version);
  const date=match[1].match(/\((\d{4}-\d{2}-\d{2})\)/)?.[1]??'';
  const release=number?[number[1],number[2],number[3]??'0'].join('.'):'';
  const title=match[1].replace(/\s*\(\d{4}-\d{2}-\d{2}\)\s*$/,'').replace(/^\[Feature\]\s*/i,'').trim();
  const major=/^\[Feature\]|^Milestone\b/i.test(match[1])||Boolean(number&&Number(number[2])===0&&Number(number[3]??0)===0);
  const details:string[]=[];
  for(let j=i+1;j<lines.length&&!/^#{1,2}\s/.test(lines[j]);j++){
   const line=lines[j].trim();
   if(!line)continue;
   if(line.startsWith('- '))details.push(line.slice(2));
   else if(details.length&&/^\s+/.test(lines[j]))details[details.length-1]+=' '+line;
   else details.push(line);
  }
  entries.push({id:'release-'+i,version:release,title,date,major,details:details.map(d=>d.replace(/\*\*/g,'').replace(/\x60/g,''))});
 }
 return entries;
})();
const majorReleases=releaseHistory.filter(r=>r.major);
const dailyReleases=(()=>{
 const groups=new Map<string,ChangelogEntry[]>();
 for(const entry of releaseHistory.filter(r=>!r.major)){
  const key=entry.date||'archive';
  const group=groups.get(key)??[];
  group.push(entry);groups.set(key,group);
 }
 return [...groups].sort(([a],[b])=>a==='archive'?1:b==='archive'?-1:b.localeCompare(a)).map(([date,entries])=>({date,entries}));
})();
const active=ref<'structure'|'lead'|'arrange'|'rhythm'|'notes'|'performance'|'about'>(initialWorkspaceTab());
const workspaceMenu=ref<HTMLElement|null>(null);
watch(active,tab=>{if(tab!=='notes')noteSettingsOpen.value=false;});
watch([active,workspaceMenu],([tab,menu])=>{
 if(tab!=='notes'||!menu||menu.scrollWidth<=menu.clientWidth)return;
 const current=menu.querySelector<HTMLButtonElement>('.active');
 if(!current)return;
 const bounds=menu.getBoundingClientRect(), item=current.getBoundingClientRect();
 if(item.left<bounds.left||item.right>bounds.right)menu.scrollLeft+=item.left-bounds.left-(menu.clientWidth-item.width)/2;
},{flush:'post'});
const structureSubtab=ref<'form'|'keys'|'transpose'|'ensemble'>('form');
const transposePreviewSemitones=ref(0);
const transposeAdapt=ref(true);
const transposeChordSubstitution=ref(false);
const transposePreviewOpen=ref(false);
const keyChangeAdaptProtected=ref(true);
const transposePartSettings=ref<Record<string,{strategy:'auto'|'individual'|'whole'|'phrase'|'exact';octaves:-24|-12|0|12|24}>>({});
const transposeStrategies=[{value:'auto',label:'Automatic'},{value:'whole',label:'Shift whole part'},{value:'phrase',label:'By phrase / section'},{value:'individual',label:'Individual notes'},{value:'exact',label:'Exact — no corrections'}];
function transposePartStrategy(inst:string){return transposePartSettings.value[inst]?.strategy??(inst.startsWith('Voice')?'exact':'auto');}
function setTransposePartStrategy(inst:string,value:string){transposePartSettings.value={...transposePartSettings.value,[inst]:{strategy:value as 'auto'|'individual'|'whole'|'phrase'|'exact',octaves:transposePartSettings.value[inst]?.octaves??12}};}
function setTransposePartOctaves(inst:string,value:number){transposePartSettings.value={...transposePartSettings.value,[inst]:{strategy:transposePartStrategy(inst),octaves:value as -24|-12|0|12|24}};}


watch(active,tab=>{
  if(!workspaceTabs.includes(tab as WorkspaceTab))return;
  try{localStorage.setItem('tango-active-tab',tab);}catch{/* Keep navigation usable without storage. */}
});const selectedBar=ref(0);
watch(selectedBar,measure=>{try{localStorage.setItem('tango-last-measure',String(measure));}catch{/* Storage disabled. */}});
const message=ref('New blank tango: five sections of sixteen measures. Enter chords and melody, or import a song.');const importMode=ref<'melody'|'score'|'merge'>('melody');
const pendingParsed=ref<ParsedMusicXml|null>(null);
const pendingEnsemble=ref<{name:string;parsed:ParsedMusicXml}[]>([]);
const pendingSourceName=ref('');
const pendingSourceXml=ref('');const selectedTrack=ref(0);const pending=ref<{name:string;notes:Note[]}[]>([]);const pendingChords=ref<string[]>([]);const pendingKeys=ref<string[]>([]);const playing=ref(false);const playbackOrigin=ref<PlaybackOrigin|null>(null);const sourceScore=computed(()=>{const base=project.value.generatedScore??generate(project.value);return project.value.importedScore&&Object.values(project.value.protectedBars??{}).some(Boolean)?mergeScores(project.value,base):base;});
const score=computed(()=>adaptTransposedScore(sourceScore.value,project.value));
const transposePlan=computed(()=>planRegisterTransposition(sourceScore.value,project.value,transposePreviewSemitones.value,Object.fromEntries(activeRoster.value.map(inst=>[inst,{strategy:transposePartStrategy(inst),octaves:transposePartSettings.value[inst]?.octaves??12}])),transposeAdapt.value&&transposeChordSubstitution.value));
const transposeCorrections=computed(()=>transposePlan.value.corrections);const performanceBeat=ref(0);
const rehearsalSpeed=ref<RehearsalSpeed>((()=>{
 try{return normalizeRehearsalSpeed(localStorage.getItem('tango-rehearsal-speed'));}catch{return 1;}
})());
const effectivePlaybackBpm=computed(()=>effectiveTempo(project.value.bpm,rehearsalSpeed.value));
const waitingForSingerCue=ref(false);
const arrangementCountIn=ref((()=>{try{return localStorage.getItem('tango-arrangement-count-in')!=='false';}catch{return true;}})());
watch(arrangementCountIn,value=>{try{localStorage.setItem('tango-arrangement-count-in',String(value));}catch{/* Storage unavailable. */}});
const arrangementCountingIn=ref(false);
const performanceTransportBeat=ref(0);
const pickupBeats=computed(()=>openingPickupBeats(project.value));
function measureLabel(index:number){return index===0&&pickupBeats.value?'Pickup':String(index+1-(pickupBeats.value?1:0));}
const pickupStartBeat=computed(()=>pickupBeats.value?project.value.beats-pickupBeats.value:0);
const practiceScore=computed(()=>{
  if(!pickupStartBeat.value)return score.value;
  return Object.fromEntries(Object.entries(score.value).map(([inst,notes])=>[inst,notes.filter(note=>note.start>=pickupStartBeat.value-1e-7)]));
});
function setOpeningPickup(length:number){
 const first=project.value.bars[0];
 if(!first||project.value.bars.length<2)return;
 stopPlayback();
 project.value={...project.value,bars:[{...first,pickupBeats:length||undefined},...project.value.bars.slice(1)]};
}
const playbackStartBeat=ref(0);
let selectedArrangementStartBeat=0;
function beforeArrangementStart(){
 if(!arrangementCountingIn.value||!Tone)return false;
 const transport=Tone.getTransport();
 return transport.ticks<(selectedArrangementStartBeat-playbackStartBeat.value)*transport.PPQ;
}
function setRehearsalSpeed(speed:RehearsalSpeed){
 rehearsalSpeed.value=normalizeRehearsalSpeed(speed);
 try{localStorage.setItem('tango-rehearsal-speed',String(rehearsalSpeed.value));}catch{/* Browser may disallow storage. */}
 // Musical beat scheduling allows live tempo changes without restarting a bar.
 if(Tone&&(playing.value||noteLoopPlaying.value||rhythmLoopPlaying.value)&&!capturePlaying.value){
  Tone.getTransport().bpm.value=playing.value&&!beforeArrangementStart()?performanceTempoAtBeat(project.value,performanceBeat.value)*rehearsalSpeed.value:effectivePlaybackBpm.value;
 }
}
/** Song tempo is part of the composition; rehearsal speed is device-local. */
function setSongBpm(event:Event):void{
 const input=event.target as HTMLInputElement;
 const bpm=Number(input.value);
 if(!Number.isInteger(bpm)||bpm<40||bpm>240){
  input.value=String(project.value.bpm);
  message.value='Song tempo must be a whole number between 40 and 240 BPM.';
  return;
 }
 if(capturePlaying.value){input.value=String(project.value.bpm);return;}
 project.value={...project.value,bpm};
 setRehearsalSpeed(rehearsalSpeed.value);
 message.value='Saved song tempo: '+bpm+' BPM. Rehearsal speed remains '+Math.round(rehearsalSpeed.value*100)+'%.';
}
const performanceMode=ref((()=>{try{return localStorage.getItem('tango-performance-mode')==='true';}catch{return false;}})());
const performanceView=ref<'ensemble'|'notes'>((()=>{try{return localStorage.getItem('tango-performance-view')==='notes'?'notes':'ensemble';}catch{return 'ensemble';}})());
watch(performanceMode,enabled=>{try{localStorage.setItem('tango-performance-mode',String(enabled));}catch{/* Storage disabled. */}});
watch(performanceView,view=>{try{localStorage.setItem('tango-performance-view',view);}catch{/* Storage disabled. */}});
/** A stage title never changes the saved project title. Remove bracketed revision notes,
 * retaining the full name as a tooltip on the displayed heading. */
const performanceShortTitle=computed(()=> {
 const original=project.value.title.trim()||'Untitled tango';
 return original.replace(/\s*[([{].*$/,'').trim()||original;
});
const performanceCardModes=ref<Record<string,'diagram'|'cues'>>({});
function flipPerformanceCard(inst:Instrument){performanceCardModes.value={...performanceCardModes.value,[inst]:performanceCardModes.value[inst]==='cues'?'diagram':'cues'};}
function cardShowsDiagram(inst:Instrument){return performanceCardModes.value[inst]!=='cues';}
/* Instrument focus is a separate CSS viewport, not browser fullscreen. */
const performanceExpandedInstrument=ref<Instrument|null>(null);
const performanceScoreView=ref<'off'|'score'|'both'>('off');
const performanceGuitarTab=ref(false);
const focusShowsScore=computed(()=>performanceScoreView.value!=='off');
const instrumentLearnMode=ref(false);
const smartFreeOpen=ref(false),smartFreeSettings=ref(defaultSmartPlay());
const smartFreeDirection=ref<BellowsDirection>('pull');
const performanceFreePlay=ref(false);
const freePlayFamily=computed(()=>{
 const inst=performanceExpandedInstrument.value;
 if(!inst)return;
 const family=instrumentFamily(inst);
 if(family==='Guitar')return 'Guitar' as const;
 if(isMelodicPart(inst))return 'Melodic' as const;
 if(family==='Violin'||family==='Contrabass')return 'BowedStrings' as const;
 if(family==='Bandoneon'&&authoritativeBandoneonLayoutForPart(project.value,inst))return 'Bandoneon' as const;
 return 'Pads' as const;
});
watch([performanceMode,performanceView,performanceExpandedInstrument,instrumentLearnMode,playing,homeOpen],
 ()=>{performanceFreePlay.value=false;smartFreeOpen.value=false;},{flush:'sync'});
function togglePerformanceFreePlay(){
 if(!playing.value&&freePlayFamily.value){performanceFreePlay.value=!performanceFreePlay.value;smartFreeOpen.value=performanceFreePlay.value&&freePlayFamily.value==='Pads';}
}

const focusedPhysicalBandoneon=computed(()=>{
 const inst=performanceExpandedInstrument.value;
 return !instrumentLearnMode.value&&!!inst?.startsWith('Bandoneon')&&
  (performanceScoreView.value==='both'||(!focusShowsScore.value&&cardShowsDiagram(inst)))&&
  !!physicalBandoneonLayoutForPart(project.value,inst);
});
const practiceDisplay=ref<PracticeDisplay>('score-diagram');
function enterInstrumentLearn(){stopPlayback();instrumentLearnMode.value=true;rememberActivity();}
function exitInstrumentLearn(){rememberActivity();instrumentLearnMode.value=false;rememberActivity();}
let performanceExpandTrigger:HTMLElement|null=null;
function setPerformanceCardMode(inst:Instrument,mode:'diagram'|'cues'){
 performanceCardModes.value={...performanceCardModes.value,[inst]:mode};
}
function openPerformanceInstrument(inst:Instrument,event:MouseEvent){
 focusScoreRange.value=null;resumedPracticeRange.value=undefined;resumedPracticeMeasure.value=undefined;
 performanceExpandTrigger=event.currentTarget as HTMLElement;
 instrumentLearnMode.value=false;
 performanceScoreView.value='off';
 performanceExpandedInstrument.value=inst;
 void nextTick(()=>document.querySelector<HTMLElement>('.instrument-focus-close')?.focus());
}
function closePerformanceInstrument(){
 instrumentLearnMode.value=false;
 performanceExpandedInstrument.value=null;
 const target=performanceExpandTrigger;performanceExpandTrigger=null;
 void nextTick(()=>{if(target?.isConnected)target.focus();});
}
function playFocusedFromMeasure(){selectedBar.value=performanceBar.value;void play('selected');}
watch([performanceMode,performanceView],([enabled,view])=>{
 if(!enabled||view!=='ensemble'){
  instrumentLearnMode.value=false;
  performanceExpandedInstrument.value=null;
  performanceExpandTrigger=null;
 }
});

const performanceShell=ref<HTMLElement|null>(null);
const performanceStageCompact=ref(false);
const performanceFullscreenActive=ref(false);
const performanceFullscreenHint=ref('');
function onPerformanceFullscreenChange(){
 performanceFullscreenActive.value=Boolean(document.fullscreenElement);
 if(!document.fullscreenElement)performanceStageCompact.value=false;
}
async function togglePerformanceFullscreen(){
 if(document.fullscreenElement){
  try{await document.exitFullscreen();}catch{/* Browser may already have left fullscreen. */}
  performanceFullscreenActive.value=false;performanceStageCompact.value=false;return;
 }
 if(performanceStageCompact.value){performanceStageCompact.value=false;performanceFullscreenHint.value='';return;}
 const root=performanceShell.value;
 if(root&&typeof root.requestFullscreen==='function'){
  try{
   await root.requestFullscreen();
   performanceFullscreenActive.value=true;performanceFullscreenHint.value='';
   return;
  }catch{/* Safari and other browsers may disallow element fullscreen. */}
 }
 performanceStageCompact.value=true;
 performanceFullscreenHint.value='Browser fullscreen is unavailable here. Stage view reduces app chrome, but Safari controls remain. Try opening the app from the Home Screen for a less distracting presentation.';
}
watch(performanceMode,enabled=>{
 if(enabled)return;
 performanceStageCompact.value=false;performanceFullscreenHint.value='';
 if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
});
const performanceFocus=ref<Instrument|null>(null);
function togglePerformanceFocus(inst:Instrument){performanceFocus.value=performanceFocus.value===inst?null:inst;}
const performanceBar=computed(()=>Math.min(Math.max(0,project.value.bars.length-1),Math.floor(performanceBeat.value/project.value.beats)));
watch(performanceBar,bar=>{if(performanceMode.value){try{localStorage.setItem('tango-last-performance-measure',String(bar));}catch{/* Storage disabled. */}}});
const performanceSection=computed(()=>performanceBar.value===0&&pickupBeats.value?'':project.value.bars[performanceBar.value]?.section??'A');
const performanceMeasureBeat=computed(()=>performanceBeat.value%project.value.beats+1);
// Keep the score on the requested measure during the audible preparatory bar.
const focusPulsePosition=computed(()=>playing.value&&arrangementCountingIn.value?Math.max(0,performanceTransportBeat.value-playbackStartBeat.value):performanceBeat.value);
const focusPulseBeat=computed(()=>Math.floor(focusPulsePosition.value%project.value.beats)+1);
const focusPulseGlow=computed(()=>playing.value?(.12+.55*Math.pow(1-focusPulsePosition.value%1,2.4)).toFixed(3):'0');
const performanceScoreFrom=1;
const focusScoreRange=ref<[number,number]|null>(null);
const resumedPracticeRange=ref<[number,number]|undefined>();
const resumedPracticeMeasure=ref<number|undefined>();
const performanceScoreTo=computed(()=>project.value.bars.length);
const performanceScoreNotes=computed(()=>{
 const inst=performanceExpandedInstrument.value;
 if(!inst||!focusShowsScore.value||instrumentLearnMode.value)return [];
 const firstBeat=(performanceScoreFrom-1)*project.value.beats;
 const lastBeat=performanceScoreTo.value*project.value.beats;
 return (score.value[inst]??[]).filter(note=>note.start<lastBeat&&note.start+note.duration>firstBeat);
});
const performanceScorePlayingNotes=computed(()=>playing.value
 ?soundingNotesAtBeat(performanceScoreNotes.value,performanceBeat.value,noteSoundingDuration)
 :[]);
/** Animated cue emphasis follows transport beat position rather than a free-running CSS timer. */
const performanceBeatGlow=computed(()=>{
 if(!playing.value)return '0.13';
 const phase=((performanceBeat.value%1)+1)%1;
 return (0.10+0.37*Math.pow(1-phase,2.4)).toFixed(3);
});
const performanceSections=computed(()=>sectionSpans(project.value));
/** Per-beat measure cues show the chord when it first appears, then a dash while
 * that same chord continues. Each row restarts at its own measure boundary. */
function stageMeasureChords(index:number):string[]{
 const p=project.value,bar=p.bars[index];
 if(!bar)return Array.from({length:p.beats},()=> '–');
 let previous='';
 return Array.from({length:p.beats},(_,beat)=>{
  let symbol='';
  try{symbol=chordAt(bar.chord,p.beats,beat).trim();}catch{symbol=bar.chord.split(',')[0]?.trim()??'';}
  if(!symbol)return '–';
  symbol=soundingChord(symbol,sectionKey(p,bar.section),p.transposeSemitones??0);
  if(symbol===previous)return '–';
  previous=symbol;
  return symbol;
 });
}
const performanceChordBeats=computed(()=>({
 current:stageMeasureChords(performanceBar.value),
 next:stageMeasureChords(performanceBar.value+1),
 nextMeasure:Math.min(project.value.bars.length,performanceBar.value+2)
}));
const performanceParts=computed(()=>projectInstruments(project.value).map(inst=>{const bar=performanceBar.value,beat=performanceBeat.value;const notes=score.value[inst]??[];const sounding=notes.some(n=>n.start<=beat+0.0001&&n.start+(n.stringGlissando?.beats??noteSoundingDuration(n))>beat);return {inst,role:effectiveRole(inst,bar),sounding};}));
/** Harmonic timeline tracks intra-measure chord changes instead of assuming one chord per bar. */
const performanceHarmony=computed(()=>{
 const p=project.value,bar=performanceBar.value,current=p.bars[bar],localBeat=((performanceBeat.value%p.beats)+p.beats)%p.beats;
 const key=keyForSection(current?.section??'A');
 let upcomingKey=key,changeMeasure:number|null=null;
 for(let i=bar+1;i<p.bars.length;i++){const candidate=keyForSection(p.bars[i].section);if(candidate!==key){upcomingKey=candidate;changeMeasure=i+1;break;}}
 const cue=stageHarmonyAt(p,bar,localBeat);
 return {key:transposeKeySignature(key,p.transposeSemitones??0),upcomingKey:transposeKeySignature(upcomingKey,p.transposeSemitones??0),changeMeasure,chord:cue.current,nextChord:cue.next,nextChordMeasure:cue.nextMeasure,nextChordBeat:cue.nextBeat};
});
function performanceDynamic(inst:Instrument,bar:number):string{
 const p=project.value,b=p.bars[bar];
 if(!b)return '—';
 const explicit=p.measureDynamics?.[`${inst}:${bar}`];
 const mark=explicit?.start??p.expression?.sections[b.section]??'mf';
 return mark+(explicit?.end&&explicit.end!==mark?' → '+explicit.end:'');
}
/** Long-distance stage activity changes only at measure boundaries, not on each note gate. */
// Prefer the next actual change within this bar; otherwise preview the next bar.
const roleCueHarmony=computed(()=>{
 const harmony=performanceHarmony.value,bar=performanceBar.value;
 const sameBar=harmony.nextChordMeasure===bar+1;
 return {sameBar,chord:sameBar?harmony.nextChord:performanceChordBeats.value.next.find(symbol=>symbol!=='–')??'—',beat:sameBar?harmony.nextChordBeat:null};
});
const performanceBellowsPlans=shallowRef(new Map<Instrument,ReturnType<typeof bandoneonPlaybackPlan>>());
const performanceBellowsPlanProject=shallowRef<Project>();
const performanceBellowsPlaybackReached=ref(false);
const performanceIdleBellows=computed(()=>{
 const p=project.value,source=score.value,pickup=pickupStartBeat.value;
 const cache=new Map<Instrument,ReturnType<typeof bandoneonPlaybackPlan>['decisions']>();
 return (inst:Instrument)=>{
  if(!inst.startsWith('Bandoneon'))return [];
  let frames=cache.get(inst);
  if(!frames){
   const attacks=playbackNotesInRange(source[inst]??[],pickup,p.bars.length*p.beats,p.transposeSemitones??0);
   frames=bandoneonPlaybackPlan(p,inst,attacks).decisions;
   cache.set(inst,frames);
  }
  return frames;
 };
});
function performanceBellowsFrame(inst:Instrument){
 if(!playing.value||arrangementCountingIn.value)return undefined;
 return practiceBellowsFrame(performanceBellowsPlans.value.get(inst)?.decisions??[],performanceBeat.value);
}
function performanceBellowsOpening(inst:Instrument){
 if(!performanceBellowsPlaybackReached.value||arrangementCountingIn.value||performanceBellowsPlanProject.value!==project.value)return undefined;
 return performanceBellowsPlans.value.get(inst)?.openingAt(performanceBeat.value);
}
function performanceBellowsReference(inst:Instrument){
 if(!inst.startsWith('Bandoneon'))return undefined;
 const activePlan=performanceBellowsPlanProject.value===project.value?performanceBellowsPlans.value.get(inst):undefined;
 return referenceBellowsDirection(activePlan?.decisions??performanceIdleBellows.value(inst),performanceBeat.value);
}
const performanceGuitarPlans=computed(()=>{
 const p=project.value,plans=new Map<Instrument,{plan:ReturnType<typeof planGuitarPassage>;attacks:ReadonlySet<number>}>();
 if(!performanceMode.value)return plans;
 for(const inst of projectInstruments(p))if(isGuitarInstrument(inst)){
  const notes=practiceScore.value[inst]??[];
  plans.set(inst,{plan:planGuitarPassage(notes,{transpose:p.transposeSemitones??0,bpm:p.bpm,difficulty:instrumentDifficulty(inst)}),attacks:guitarAttackBeats(notes.filter(n=>!n.xmlTieContinuation))});
 }
 return plans;
});
function guitarStageDescription(cue:ReturnType<typeof guitarViewCue>|undefined){
 if(!cue)return 'Chord diagram';
 const frame=cue.current;
 if(!frame)return cue.upcoming.length?'No notes at this beat. Upcoming guitar shape.':'Guitar rest';
 const positions=frame.positions.map(p=>`string ${p.stringNumber} ${p.fret?'fret '+p.fret:'open'}`).join(', ');
 return [frame.unresolved?'No complete guitar shape':'Guitar shape',positions].filter(Boolean).join(': ');
}
const performanceCueParts=computed(()=>performanceParts.value.map(part=>{
 const bar=performanceBar.value,p=project.value,nextBar=Math.min(bar+1,p.bars.length-1);
 const notes=score.value[part.inst]??[];
 const playingInMeasure=notes.some(n=>n.start<(bar+1)*p.beats&&n.start+(n.stringGlissando?.beats??noteSoundingDuration(n))>bar*p.beats);
 const nextMeasureHasNotes=nextBar!==bar&&notes.some(n=>n.start<(nextBar+1)*p.beats&&n.start+noteSoundingDuration(n)>nextBar*p.beats);
 const liveBeat=performanceBeat.value;
 const activeStringNotes=playing.value?notes.filter(n=>n.start<=liveBeat&&n.start+(n.stringGlissando?.beats??noteSoundingDuration(n))>liveBeat).map(n=>n.stringGlissando?{...n,pitch:Math.round(stringPitchAtBeat(n,liveBeat))}:n):[];
 const activePitches=playing.value?(notes.some(n=>n.stringGlissando)?[...new Set(activeStringNotes.map(n=>n.pitch))]:soundingPitchesAtBeat(notes,performanceBeat.value,noteSoundingDuration)):[];
 // Keep the violin chart at one suggested hand position per measure rather
 // than jumping to another string position on every note attack.
 const measureNotes=notes.filter(n=>n.start<(bar+1)*p.beats&&n.start+(n.stringGlissando?.beats??noteSoundingDuration(n))>bar*p.beats);
 const measurePitches=measureNotes.flatMap(n=>n.stringGlissando?[n.pitch,n.pitch+n.stringGlissando.interval]:[n.pitch]);
 const nextRangePitches=notes.filter(n=>n.start<(nextBar+1)*p.beats&&n.start+noteSoundingDuration(n)>nextBar*p.beats).map(n=>n.pitch);
 const registerPitches=[...measurePitches,...(nextBar===bar?[]:nextRangePitches)];
 // Retain legacy one-note suggestion as fallback for diagram consumers.
 const violinMeasurePitches=instrumentFamily(part.inst)==='Violin'
  ?measurePitches
  :[];
 const violinPosition=violinMeasurePitches.length?suggestViolinPosition(Math.max(...violinMeasurePitches)):null;
 // Pick a stable hand position for the entire measure, also for contrabass.
 const family=instrumentFamily(part.inst);
 const positionGuide=family==='Violin'||family==='Contrabass'
  ?suggestStringMeasurePosition(family,measureNotes.map(n=>({pitch:n.pitch,start:n.start,duration:noteSoundingDuration(n),stringMidi:n.stringMidi})))
  :null;
 const dimUnplayedChordTones=playing.value&&part.role==='chords'&&activePitches.length>0;
 const vocalRest=family==='Voice'&&!playingInMeasure;
 const nextVocalStart=vocalRest?notes.reduce((first,n)=>n.start>=(bar+1)*p.beats?Math.min(first,n.start):first,Infinity):Infinity;
 const vocalEntranceMeasure=Number.isFinite(nextVocalStart)?Math.floor(nextVocalStart/p.beats)+1:null;
 const cueStatus=playingInMeasure?'ACTIVE':nextMeasureHasNotes?'NEXT BAR':'REST';
 const guitarPlan=performanceGuitarPlans.value.get(part.inst);
 const guitarCue=guitarPlan?guitarViewCue(guitarPlan.plan.frames,liveBeat,guitarPlan.attacks,arrangementCountingIn.value):undefined;
 return {...part,guitarCue,display:stageInstrumentName(rosterDisplayName(part.inst)),playingInMeasure,vocalRest,vocalEntranceMeasure,hasNextMeasure:nextBar>bar,activePitches,activeStringNotes,measurePitches,registerPitches,violinPosition,positionGuide,dimUnplayedChordTones,cueStatus,nextRole:effectiveRole(part.inst,nextBar),
  articulation:cellArticulation(part.inst,bar),nextArticulation:cellArticulation(part.inst,nextBar),
  dynamics:performanceDynamic(part.inst,bar),nextDynamics:performanceDynamic(part.inst,nextBar)};
}));
/** Follow the lyric-bearing part, even when a different instrument's notes are selected. */
const performanceVocalCue=computed(()=>{
 const roster=projectInstruments(project.value);
 const preferred=[...roster.filter(inst=>inst.startsWith('Voice')),...roster.filter(inst=>!inst.startsWith('Voice'))];
 let instrument:Instrument|null=null,notes:Note[]=[];
 for(const inst of preferred){
  const lyrical=(practiceScore.value[inst]??[]).filter(n=>Boolean(n.lyric||n.lyric2)).sort((a,b)=>a.start-b.start);
  if(lyrical.length){instrument=inst;notes=lyrical;break;}
 }
 if(!instrument)return null;
 const beat=performanceBeat.value,beats=project.value.beats;
 const nextIndex=notes.findIndex(n=>n.start>beat+0.0001);
 const next=nextIndex>=0?notes[nextIndex]:null;
 const prior=nextIndex>0?notes[nextIndex-1]:null;
 const beginsPhrase=Boolean(next&&(!prior||next.start-(prior.start+prior.duration)>=Math.max(1,beats/2)));
 const lead=next?next.start-beat:Infinity;
 const count=beginsPhrase&&lead>0&&lead<=Math.min(4,beats)?Math.max(1,Math.ceil(lead)):null;
 // Presence depends on a fixed measure group, not a beat-relative sliding
 // list. The words themselves are selected by the shared lyric component.
 const firstBar=Math.floor(Math.floor(beat/beats)/2)*2;
 const visible=notes.some(n=>n.start<(firstBar+3)*beats&&n.start+Math.max(.001,n.duration)>firstBar*beats);
 const source=project.value.leadLyrics?.['1']?.source??project.value.leadLyrics?.['2']?.source;
 let plan:ReturnType<typeof parseLeadLyrics>|null=null;
 try{if(source)plan=parseLeadLyrics(source,beats);}catch{/* A malformed saved source must not break playback. */}
 // Sources read back from the score use one structural row per bar.
 const lineStarts=plan&&(!source?.includes('||')||plan.notes.every(n=>n.absolute))?lyricLineStarts(plan,notes.map(n=>n.start)):[];
 return {instrument,notes:practiceScore.value[instrument]??notes,count,visible,lineStarts};
});
const stagePlaybackBpm=computed(()=>Math.round(arrangementCountingIn.value?effectivePlaybackBpm.value:performanceTempoAtBeat(project.value,performanceBeat.value)*rehearsalSpeed.value));
const performanceMelodyPart=computed<Instrument|null>(()=>{const bar=performanceBar.value;const roster=projectInstruments(project.value);const candidates=roster.filter(inst=>effectiveRole(inst,bar)==='melody');return candidates.find(inst=>(score.value[inst]??[]).some(n=>Math.floor(n.start/project.value.beats)===bar))??candidates[0]??null;});
const performanceFreePlayHarmony=computed(()=>{
 const p=project.value,b=p.bars[performanceBar.value];
 if(performanceFreePlay.value&&freePlayFamily.value==='Guitar'&&b)
  return guitarInputHarmony(b.chord,p.beats,Math.min(p.beats-1,Math.max(0,Math.floor(performanceMeasureBeat.value)-1)),
   sectionKey(p,b.section),p.transposeSemitones??0);
});
const performanceBandoneonChords=computed(()=>performanceFreePlay.value&&freePlayFamily.value==='Bandoneon'?bandoneonChordPalette(project.value,performanceBar.value):[]);
const performanceBandoneonChord=computed(()=>performanceFreePlay.value&&freePlayFamily.value==='Bandoneon'?
 smartHarmonyAt(project.value,performanceBar.value,Math.min(project.value.beats-.001,Math.max(0,performanceMeasureBeat.value-1)))?.symbol:undefined);
const performanceBowedChords=computed(()=>performanceFreePlay.value&&freePlayFamily.value==='BowedStrings'?bowedHarmonyPalette(project.value,performanceBar.value):[]);
const performanceBowedChord=computed(()=>performanceFreePlay.value&&freePlayFamily.value==='BowedStrings'?
 smartHarmonyAt(project.value,performanceBar.value,Math.min(project.value.beats-.001,Math.max(0,performanceMeasureBeat.value-1)))?.symbol:undefined);
const performanceGuitarPalette=computed(()=>performanceFreePlay.value&&freePlayFamily.value==='Guitar'
 ?guitarChordPalette(project.value,performanceBar.value,Math.min(project.value.beats-.001,Math.max(0,performanceMeasureBeat.value-1))):[]);
const performanceDisplayedPart=computed(()=>performanceFocus.value??performanceMelodyPart.value);
const performanceRoll=computed(()=>{const inst=performanceDisplayedPart.value;if(!inst)return null;const beats=project.value.beats;const first=Math.max(0,performanceBar.value-1)*beats;const length=beats*4;const notes=(score.value[inst]??[]).filter(n=>n.start<first+length&&n.start+(n.stringGlissando?.beats??n.duration)>first);const pitches=notes.flatMap(n=>[n.pitch,...(n.gesture?.points.map(p=>p.pitch)??[]),...(n.gesture?.partner?.map(p=>p.pitch)??[]),...(n.slideTo!==undefined?[n.slideTo]:[]),...(n.stringGlissando?[n.pitch+n.stringGlissando.interval]:[])]);
 const low=Math.max(24,Math.min(84,...pitches)-2);const high=Math.min(108,Math.max(low+12,...pitches)+2);return {first,length,low,high,notes,slices:splitAtMeasureBoundaries(notes,beats,first,length)};});
const performanceGesturePaths=computed(()=>{
 const window=performanceRoll.value;if(!window)return [];
 const paths:{id:string;points:string;partner:boolean;kind:string}[]=[];
 window.notes.forEach((n,i)=>{
  const lines=n.stringGlissando?[[{at:0,pitch:n.pitch},{at:1,pitch:n.pitch+n.stringGlissando.interval}]]:n.gesture?[n.gesture.points,...(n.gesture.partner?[n.gesture.partner]:[])]:n.slideTo!==undefined?
    [[{at:0,pitch:n.pitch},{at:1,pitch:n.slideTo}]]:[];
  lines.forEach((points,j)=>{
   const coords=points.map(pt=>{
    const x=(n.start+pt.at*(n.stringGlissando?.beats??n.duration)-window.first)/window.length*1000;
    const y=(1-(pt.pitch-window.low)/(window.high-window.low+1))*1000;
    return x.toFixed(2)+','+y.toFixed(2);
   }).join(' ');
   paths.push({id:i+':'+j,points:coords,partner:j>0,kind:n.gesture?.kind??'slide'});
  });
 });
 return paths;
});
function performanceSeek(bar:number){const next=Math.max(0,Math.min(project.value.bars.length-1,bar));selectedBar.value=next;if(playing.value&&playbackOrigin.value){void play('selected',false);}else{performanceBellowsPlanProject.value=undefined;performanceBeat.value=next===0&&pickupBeats.value?project.value.beats-pickupBeats.value:next*project.value.beats;}}
let performanceTicker:ReturnType<typeof setInterval>|undefined;
watch(playing,(isPlaying)=>{if(performanceTicker){clearInterval(performanceTicker);performanceTicker=undefined;}if(isPlaying&&Tone&&playbackOrigin.value){performanceTicker=setInterval(()=>{if(!playing.value||!Tone)return;const transport=Tone.getTransport();performanceTransportBeat.value=playbackStartBeat.value+transport.ticks/transport.PPQ;performanceBeat.value=Math.min(project.value.bars.length*project.value.beats-0.001,Math.max(selectedArrangementStartBeat,performanceTransportBeat.value));
 if(!arrangementCountingIn.value&&performanceTransportBeat.value>=selectedArrangementStartBeat)performanceBellowsPlaybackReached.value=true;
 },50);}});
const sections=computed(()=>[...new Set(project.value.bars.map(b=>b.section))]);const chosenSection=ref('A');const majorKeys=MAJOR_KEYS;const minorKeys=MINOR_KEYS;
// Status is event-driven: dismissing a message keeps it hidden until the text changes.
watch(message,(next,previous)=>{if(next!==previous){statusVisible.value=true;statusDismissed.value=false;}});
/** Global notifications are reserved for actionable errors, not successful edits. */
const actionableError=computed(()=>/\b(fail(?:ed|ure)?|error|invalid|cannot|could not|unavailable|rejected|unable|missing|out of range|must|not found)\b/i.test(message.value));
// Full project snapshots preserve protected measures, lyrics, roles and score edits.
const undoHistory=ref<Project[]>([]);
const redoHistory=ref<Project[]>([]);
const historyLimit=50;
// Project data is JSON-serializable; unlike structuredClone, this handles Vue reactive proxies.
const snapshotProject=(value:Project):Project=>JSON.parse(JSON.stringify(value)) as Project;
let historyBaseline:Project=snapshotProject(project.value);
let restoringHistory=false;
function restoreHistory(direction:'undo'|'redo'){
  const source=direction==='undo'?undoHistory.value:redoHistory.value;
  const destination=direction==='undo'?redoHistory.value:undoHistory.value;
  const previous=source.pop();
  if(!previous)return;
  destination.push(snapshotProject(project.value));
  if(destination.length>historyLimit)destination.shift();
  restoringHistory=true;
  project.value=snapshotProject(previous);
  historyBaseline=snapshotProject(previous);
  restoringHistory=false;
  noteSelected.value=-1;
  multiNoteMode.value=false;
  multiNoteKeys.value=[];
  noteDetailsPopup.value=false;
  message.value=direction==='undo'?'Undid last edit.':'Redid last edit.';
}
function resetProjectHistory(){
  undoHistory.value=[];redoHistory.value=[];
  historyBaseline=snapshotProject(project.value);
}
function handleHistoryShortcut(event:KeyboardEvent){
  if(homeOpen.value)return;
  if(!(event.ctrlKey||event.metaKey)||event.altKey||event.key.toLowerCase()!=='z')return;
  const target=event.target as HTMLElement|null;
  // Let native undo work while typing in text fields.
  if(target?.closest('input,textarea,[contenteditable="true"]'))return;
  event.preventDefault();
  restoreHistory(event.shiftKey?'redo':'undo');
}
watch(project,()=>{
  if(restoringHistory)return;
  const current=snapshotProject(project.value);
  if(JSON.stringify(current)===JSON.stringify(historyBaseline))return;
  undoHistory.value.push(historyBaseline);
  if(undoHistory.value.length>historyLimit)undoHistory.value.shift();
  redoHistory.value=[];
  historyBaseline=current;
},{deep:true,flush:'sync'});
watch(project,scheduleAutosave,{deep:true});
watch(()=>project.value.instruments,()=>syncActiveInstruments(project.value),{immediate:true,deep:true});
const activeRoster=computed(()=>projectInstruments(project.value));
const rosterPresets=ref<RosterPreset[]>(listRosterPresets());
const rosterPresetName=ref('');
const rosterPresetSelection=ref('');
const newPartFamily=ref<'Violin'|'Voice'|'Bandoneon'|'Piano'|'Contrabass'|'Guitar'|'Clarinet'|'Flute'|'Trumpet'|'Trombone'>('Violin');
const romanNumerals=['I','II','III','IV','V','VI','VII','VIII','IX','X'];
function addRosterPart(){
  const family=newPartFamily.value;
  const roster=projectInstruments(project.value);
  const name=family==='Piano'||family==='Contrabass'||family==='Voice'
    ?(roster.includes(family)?romanNumerals.slice(1).map(n=>`${family} ${n}`).find(n=>!roster.includes(n))??`${family} XI`:family)
    :romanNumerals.map(n=>`${family} ${n}`).find(n=>!roster.includes(n))??`${family} XI`;
  if(roster.includes(name)){message.value='Part already exists';return;}
  applyRoster([...roster,name]);
  if(family==='Voice'){
    project.value.instrumentSettings??={};project.value.instrumentSettings[name]={difficulty:'easy',activity:0.85};
    // Additional voice defaults to harmony; the original Voice remains inactive until assigned a melody role.
  }
}
function applyRoster(roster:string[]){
  try{stopPlayback();project.value=setProjectRoster(project.value,roster);syncActiveInstruments(project.value);message.value=`Roster updated: ${roster.length} parts. Regenerate to apply the changes.`;}
  catch(e){message.value=String(e);}
}
function rosterDisplayName(inst:string){return project.value.instrumentNames?.[inst]??inst;}
function bandoneonLayoutSummary(inst:Instrument){
 const p=project.value,[low,high]=instrumentRange(inst,p),shift=p.transposeSemitones??0;
 const outside=(score.value[inst]??[]).filter(n=>!instrumentPitchPlayable(inst,n.pitch+shift,p)).length;
 return `${midiName(low)}–${midiName(high)}${outside?' · '+outside+' existing '+(outside===1?'note':'notes')+' outside this layout':''}`;
}
const layoutEditorPart=ref<Instrument|null>(null);
const layoutEditorInitial=ref<PortableBandoneonLayout|undefined>();
function openLayoutEditor(inst:Instrument){
 layoutEditorInitial.value=customBandoneonLayoutForPart(project.value,inst);
 layoutEditorPart.value=inst;
}
function saveCustomLayout(layout:PortableBandoneonLayout){
 const inst=layoutEditorPart.value;if(!inst)return;
 try{
  const valid=validateBandoneonLayout(layout);
  const existing=project.value.customBandoneonLayouts??[];
  if(existing.some(l=>l.id===valid.id)&&layoutEditorInitial.value?.id!==valid.id)throw Error('Layout ID already exists; choose a different ID');
  stopPlayback();
  project.value.customBandoneonLayouts=[...existing.filter(l=>l.id!==valid.id),valid];
  project.value.customBandoneonParts={...project.value.customBandoneonParts,[inst]:valid.id};
  layoutEditorPart.value=null;
  message.value='Custom layout saved in this song. Existing notes have not been changed.';
 }catch(e){message.value=String(e);}
}
function selectedBandoneonLayout(inst:Instrument){
 const custom=customBandoneonLayoutForPart(project.value,inst);
 return custom?'custom:'+custom.id:bandoneonModelForPart(project.value,inst);
}
function setBandoneonModel(inst:Instrument,event:Event){
 const value=(event.target as HTMLSelectElement).value as BandoneonModelId;
 if(!inst.startsWith('Bandoneon'))return;
 if(value.startsWith('custom:')){
  const id=value.slice(7);if(!project.value.customBandoneonLayouts?.some(l=>l.id===id))return;
  stopPlayback();project.value.customBandoneonParts={...project.value.customBandoneonParts,[inst]:id};
  message.value='Custom layout selected. Existing notes have not been changed.';return;
 }
 if(!BANDONEON_MODELS.some(model=>model.id===value))return;
 stopPlayback();if(project.value.customBandoneonParts)delete project.value.customBandoneonParts[inst];
 project.value.bandoneonModels={...project.value.bandoneonModels,[inst]:value};
 message.value='Bandoneon layout updated. Existing notes have not been changed.';
}
function setProjectA4Reference(event:Event){
 const input=event.target as HTMLInputElement;
 const value=Number(input.value);
 if(!validReferenceHz(value)){
  input.value=String(project.value.tuning?.a4Hz??DEFAULT_A4_HZ);
  message.value='Choose an A4 reference between '+MIN_A4_HZ+' and '+MAX_A4_HZ+' Hz.';
  return;
 }
 project.value.tuning={a4Hz:value,overrides:{...project.value.tuning?.overrides}};
}
function setInstrumentA4Reference(inst:string,event:Event){
 const input=event.target as HTMLInputElement;
 const raw=input.value.trim();
 const overrides={...project.value.tuning?.overrides};
 if(!raw){delete overrides[inst];}
 else {
  const value=Number(raw);
  if(!validReferenceHz(value)){
   input.value=String(project.value.tuning?.overrides?.[inst]??'');
   message.value='Choose an A4 reference between '+MIN_A4_HZ+' and '+MAX_A4_HZ+' Hz, or leave blank to inherit.';
   return;
  }
  overrides[inst]=value;
 }
 project.value.tuning={a4Hz:validReferenceHz(project.value.tuning?.a4Hz)?project.value.tuning!.a4Hz:DEFAULT_A4_HZ,overrides};
}
function renameRosterPart(inst:string,event:Event){
  const input=event.target as HTMLInputElement;
  const name=input.value.trim().replace(/\\s+/g,' ');
  if(!name||name.length>80){input.value=rosterDisplayName(inst);message.value='Instrument name must be 1–80 characters.';return;}
  const duplicate=activeRoster.value.some(other=>other!==inst&&rosterDisplayName(other).toLocaleLowerCase()===name.toLocaleLowerCase());
  if(duplicate){input.value=rosterDisplayName(inst);message.value='Instrument names must be unique.';return;}
  project.value={...project.value,instrumentNames:{...project.value.instrumentNames,[inst]:name}};
  message.value='Renamed '+inst+' to '+name+'. Instrument family and existing notes are unchanged.';
}
function removeRosterPart(inst:string){applyRoster(projectInstruments(project.value).filter(i=>i!==inst));}
function moveRosterPart(inst:string,delta:number){const roster=projectInstruments(project.value),index=roster.indexOf(inst),target=index+delta;if(target<0||target>=roster.length)return;[roster[index],roster[target]]=[roster[target],roster[index]];applyRoster(roster);}
function saveCurrentRoster(){try{rosterPresets.value=saveRosterPreset(rosterPresetName.value,projectInstruments(project.value));rosterPresetSelection.value=rosterPresetName.value;message.value='Roster preset saved locally.';}catch(e){message.value=String(e);}}
function loadSelectedRoster(){const preset=rosterPresets.value.find(p=>p.name===rosterPresetSelection.value);if(preset)applyRoster(preset.instruments);}
function deleteSelectedRoster(){try{rosterPresets.value=removeRosterPreset(rosterPresetSelection.value);rosterPresetSelection.value='';}catch(e){message.value=String(e);}}
function makeRosterDefault(){try{setDefaultRoster(projectInstruments(project.value));message.value='Current roster is now the default for new songs.';}catch(e){message.value=String(e);}}

const availableAppBuild=ref('');
const reloadingApp=ref(false);
const updateError=ref('');
let appUpdateRequest:AbortController|undefined;
let appUpdateTimer:ReturnType<typeof setInterval>|undefined;
const appUpdateBusy=computed(()=>instrumentLearnMode.value||playing.value||noteLoopPlaying.value||rhythmLoopPlaying.value||
 Boolean(rhythmAuditionPlaying.value)||capturePlaying.value||captureRecording.value||
 microphoneStarting.value||microphoneListening.value);
async function checkAppUpdate(){
 if(!runningAppBuild||document.visibilityState!=='visible'||appUpdateRequest||reloadingApp.value)return;
 const request=new AbortController();
 appUpdateRequest=request;
 const timeout=setTimeout(()=>request.abort(),8000);
 try{
  const build=await fetchAppBuild(new URL(import.meta.env.BASE_URL,window.location.href),request.signal);
  if(build&&!request.signal.aborted)availableAppBuild.value=build===runningAppBuild?'':build;
 }catch{/* Offline or temporarily unavailable. The next foreground check retries. */}
 finally{
  clearTimeout(timeout);
  if(appUpdateRequest===request)appUpdateRequest=undefined;
 }
}
async function applyAppUpdate(){
 if(!availableAppBuild.value||!libraryReady.value||appUpdateBusy.value||reloadingApp.value)return;
 reloadingApp.value=true;
 updateError.value='';
 const version=editVersion,build=availableAppBuild.value;
 try{
  await flushAutosave();
  if(appUpdateBusy.value||version!==editVersion){
   updateError.value='Playback or editing resumed. Reload when ready.';
   reloadingApp.value=false;
   return;
  }
  const url=appUpdateUrl(window.location.href,build);
  window.location.replace(url.href);
 }catch{
  updateError.value='Could not save the current song. Try again after autosave succeeds.';
  reloadingApp.value=false;
 }
}
onMounted(()=>{
 const cleanUrl=cleanAppUpdateUrl(window.location.href,runningAppBuild);
 if(cleanUrl)window.history.replaceState(window.history.state,'',cleanUrl.href);
 if(!runningAppBuild)return;
 window.addEventListener('pageshow',checkAppUpdate);
 window.addEventListener('online',checkAppUpdate);
 appUpdateTimer=setInterval(checkAppUpdate,5*60*1000);
 void checkAppUpdate();
});
onBeforeUnmount(()=>{
 clearInterval(appUpdateTimer);
 appUpdateRequest?.abort();
 window.removeEventListener('pageshow',checkAppUpdate);
 window.removeEventListener('online',checkAppUpdate);
});
function saveOnLeave(){rememberActivity();if(libraryReady.value)void flushAutosave().catch(()=>{});}
onMounted(()=>{document.addEventListener('fullscreenchange',onPerformanceFullscreenChange);window.addEventListener('keydown',handleHistoryShortcut);void initializeLocalLibrary();document.addEventListener('pointerdown',closeOpenTopbarMenusOnOutside);document.addEventListener('visibilitychange',saveIfHidden);window.addEventListener('pagehide',saveOnLeave);window.addEventListener('resize',refreshNoteGridViewportOnResize);void nextTick(()=>refreshNoteGridViewport(false));});
function saveIfHidden(){
 if(document.visibilityState==='hidden')saveOnLeave();
 else void checkAppUpdate();
}
onBeforeUnmount(()=>{document.removeEventListener('fullscreenchange',onPerformanceFullscreenChange);window.removeEventListener('keydown',handleHistoryShortcut);if(performanceTicker)clearInterval(performanceTicker);document.removeEventListener('pointerdown',closeOpenTopbarMenusOnOutside);document.removeEventListener('visibilitychange',saveIfHidden);window.removeEventListener('pagehide',saveOnLeave);window.removeEventListener('resize',refreshNoteGridViewportOnResize);if(noteGridScrollFrame)cancelAnimationFrame(noteGridScrollFrame);stopPlayback();void flushAutosave().catch(()=>{});synth?.dispose();rhythmLoopSynth?.dispose();captureClickSynth?.dispose();});
function keyForSection(section:string){return sectionKey(project.value,section);}
const pendingKeyChange=ref<{section:string;from:string;to:string}|null>(null);
const keyChangeMode=ref<SectionKeyChangeMode>('chords');
const keyChangeMatchingSections=ref(false);
const transposeIntervals=Array.from({length:49},(_,i)=>i-24);
const transposeIntervalLabel=(n:number)=>{const section=project.value.bars[0]?.section;const key=section===undefined?'':transposeKeySignature(sectionKey(project.value,section),n);return `${n===0?'0 · Original key':`${n>0?'+':''}${n} semitones`}${key?' · '+key:''}`;};

const keyChangeError=ref('');
function setSectionKey(section:string,event:Event){
  const to=(event.target as HTMLSelectElement).value,from=keyForSection(section);
  parseKeySignature(to);
  // Revert the native select until the musician confirms an operation.
  (event.target as HTMLSelectElement).value=from;
  if(to===from)return;
  keyChangeMode.value='chords-and-melody';
  keyChangeMatchingSections.value=false;
  keyChangeAdaptProtected.value=true;
  keyChangeError.value='';
  pendingKeyChange.value={section,from,to};
}
function applySectionKeyChange(){
  const pending=pendingKeyChange.value;if(!pending)return;
  const mode=keyChangeMode.value;
  keyChangeError.value='';
  try{
    const targets=keyChangeMatchingSections.value
      ?sections.value.filter(sec=>keyForSection(sec)===pending.from)
      :[pending.section];
    let changed=project.value;
    for(const section of targets)changed=changeSectionKey(changed,section,pending.to,mode,keyChangeAdaptProtected.value&&mode==='chords-and-melody');
    project.value=changed;
    // Only use the global transpose engine when every section shares the original key.
    // Otherwise it would transpose unrelated sections.
    if(mode==='chords-and-melody'&&targets.length===sections.value.length){
      const from=parsePitch(pending.from.replace(/m$/,'')+'4');
      const to=parsePitch(pending.to.replace(/m$/,'')+'4');
      if(from!==null&&to!==null){
        const up=((to-from)%12+12)%12;
        transposePreviewSemitones.value=up>6?up-12:up;
      }
    }
    pendingKeyChange.value=null;
    message.value=`${targets.length} section(s): ${pending.from} → ${pending.to}. ${mode==='signature'?'Key signature only; pitches and harmony unchanged.':mode==='chords'?'Chords transposed; melody and protected notes kept unchanged.':'Chords and lead melody transposed; protected instrument notes transposed as well.'} Chord qualities are preserved.`;
  }catch(error){
    keyChangeError.value=error instanceof Error?error.message:String(error);
    message.value=`Key change not applied: ${keyChangeError.value}`;
  }
}
function reviewKeyChangeInTranspose(){
 const pending=pendingKeyChange.value;if(!pending)return;
 const from=parsePitch(pending.from.replace(/m$/,'')+'4');
 const to=parsePitch(pending.to.replace(/m$/,'')+'4');
 if(from===null||to===null)return;
 const up=((to-from)%12+12)%12;
 transposePreviewSemitones.value=up>6?up-12:up;
 transposePreviewOpen.value=false;
 pendingKeyChange.value=null;
 structureSubtab.value='transpose';
 message.value='Transposition interval prepared from section key change. Review the whole-arrangement scope before applying.';
}
function cancelSectionKeyChange(){pendingKeyChange.value=null;keyChangeError.value='';}

const bassTechniques:BassTechnique[]=BASS_TECHNIQUES;
function bassSetting():BassTechnique{return project.value.orchestration?.contrabass?.[chosenSection.value]??'traditional';}
function setBassSetting(event:Event){const value=(event.target as HTMLSelectElement).value as BassTechnique;if(!BASS_TECHNIQUES.includes(value))return;project.value.orchestration??=defaultOrchestration();project.value.orchestration.contrabass??={};project.value.orchestration.contrabass[chosenSection.value]=value;project.value.generatedScore=mergeScores(project.value,generate(project.value));message.value=`Contrabass ${value.replaceAll('_',' ')} applied in section ${chosenSection.value}; protected notes retained.`;}
const violinTechniques:ViolinTechnique[]=['tango_staccato','pizzicato','arpeggio','pizzicato_arpeggio','double_stop','sustained','block'];const followTargets:FollowTarget[]=['independent','Piano','Violin I','Violin II','Bandoneon I'];const followMethods:FollowMethod[]=['exact','octave','adapt','rhythm'];
function violinSetting(inst:'Violin I'|'Violin II'):ViolinTechnique{return project.value.orchestration?.violin[chosenSection.value]?.[inst]??'tango_staccato';}
function setViolinSetting(inst:'Violin I'|'Violin II',event:Event){project.value.orchestration??=defaultOrchestration();project.value.orchestration.violin[chosenSection.value]??={};project.value.orchestration.violin[chosenSection.value][inst]=(event.target as HTMLSelectElement).value as ViolinTechnique;project.value.generatedScore=mergeScores(project.value,generate(project.value));}
function violinArpeggioDirection(inst:'Violin I'|'Violin II'):ArpeggioDirection{
  return project.value.violinArpeggioDirections?.[chosenSection.value]?.[inst]??'alternate';
}
function setViolinArpeggioDirection(inst:'Violin I'|'Violin II',event:Event){
  const direction=(event.target as HTMLSelectElement).value as ArpeggioDirection;
  if(!['up','down','alternate'].includes(direction))return;
  project.value.violinArpeggioDirections??={};
  project.value.violinArpeggioDirections[chosenSection.value]??={};
  project.value.violinArpeggioDirections[chosenSection.value][inst]=direction;
  project.value.generatedScore=mergeScores(project.value,generate(project.value));
}
function violinMarcatoText(inst:'Violin I'|'Violin II'):string{
  return violinMarcatoBeatsFor(project.value,chosenSection.value,inst).map(n=>n+1).join(',');
}
function setViolinMarcato(inst:'Violin I'|'Violin II',event:Event){
  const input=(event.target as HTMLInputElement).value.trim();
  const values=input?input.split(',').map(x=>Number(x.trim())):[];
  if(values.some(n=>!Number.isInteger(n)||n<1||n>project.value.beats)){
    message.value=`Use comma-separated beat numbers from 1 to ${project.value.beats}, or leave empty for no marcato.`;
    (event.target as HTMLInputElement).value=violinMarcatoText(inst);return;
  }
  project.value.violinMarcatoBeats??={};
  project.value.violinMarcatoBeats[chosenSection.value]??={};
  project.value.violinMarcatoBeats[chosenSection.value][inst]=[...new Set(values.map(n=>n-1))];
  project.value.generatedScore=mergeScores(project.value,generate(project.value));
  message.value=`${inst} in section ${chosenSection.value}: marcato on ${values.length?'beats '+values.join(', '):'no beats'}. Regenerate to merge protected edits.`;
}

function followSetting(inst:'Bandoneon I'|'Bandoneon II'){return project.value.orchestration?.bandoneon[chosenSection.value]?.[inst]??{target:(inst==='Bandoneon I'?'Violin II':'independent') as FollowTarget,method:'adapt' as FollowMethod};}
function setFollow(inst:'Bandoneon I'|'Bandoneon II',field:'target'|'method',event:Event){project.value.orchestration??=defaultOrchestration();project.value.orchestration.bandoneon[chosenSection.value]??={};project.value.orchestration.bandoneon[chosenSection.value][inst]={...followSetting(inst),[field]:(event.target as HTMLSelectElement).value};}
// Rhythm editor targets the sounding score, never the lead sheet or chord progression.
const rhythmPresets=RHYTHM_PRESETS;
const rhythmEditorRegion=ref<HTMLElement|null>(null);
const rhythmPreset=ref<string>('marcato_four');
const customRhythms=ref<CustomRhythm[]>(listCustomRhythms());
const rhythmNewName=ref('');
const rhythmPreviewInstrument=ref<Instrument>('Piano');
const rhythmMode=ref<RhythmMode>('rhythm');
const rhythmScope=ref<'range'|'section'|'song'>('range');
const rhythmSection=ref('A');
watch(sections,values=>{if(!values.includes(rhythmSection.value))rhythmSection.value=values[0]??'A';},{immediate:true});
const rhythmStart=ref(1);
const rhythmEnd=ref(8);
const isRhythmSectionPart=(inst:Instrument)=>['Piano','Contrabass','Bandoneon'].includes(instrumentFamily(inst));
const rhythmTargets=ref<Instrument[]>(activeRoster.value.filter(isRhythmSectionPart));
const rhythmOverwrite=ref(false);
const rhythmFeedback=ref('');
const rhythmPresetInfo=computed(()=>{
 const builtIn=rhythmPresets.find(x=>x.id===rhythmPreset.value);
 if(builtIn)return builtIn;
 const custom=customRhythms.value.find(x=>x.id===rhythmPreset.value);
 return custom?{id:custom.id,label:custom.name,description:'My rhythm · '+custom.beats+'/4 · saved in this browser'}
  :{id:'',label:'Edited rhythm',description:'Create or load a rhythm to begin'};
});
function saveNamedRhythm():void{
 try{
  customRhythms.value=saveCustomRhythm(rhythmNewName.value,project.value.beats,rhythmPattern.value);
  const saved=customRhythms.value.find(r=>r.name.toLocaleLowerCase()===rhythmNewName.value.trim().toLocaleLowerCase()&&r.beats===project.value.beats);
  if(saved)rhythmPreset.value=saved.id;
  rhythmFeedback.value='Saved '+rhythmNewName.value.trim()+' to My rhythms on this device. It is available in other songs of the same meter.';
 }catch(error){rhythmFeedback.value='Could not save rhythm: '+String(error);}
}
function deleteSelectedCustomRhythm():void{
 const selected=customRhythms.value.find(r=>r.id===rhythmPreset.value);
 if(!selected||!window.confirm('Delete the saved rhythm "'+selected.name+'"? The editable grid and applied song notes are not removed.'))return;
 try{customRhythms.value=deleteCustomRhythm(selected.id);rhythmPreset.value='marcato_four';rhythmNewName.value='';rhythmFeedback.value='Deleted saved rhythm "'+selected.name+'".';}
 catch(error){rhythmFeedback.value='Could not delete rhythm: '+String(error);}
}
// A pattern is an editable score of attacks/rests, not a fixed preset preview.
const rhythmGridStep=0.25;
const rhythmPattern=ref<RhythmSlot[]>(rhythmSlots('marcato_four',4,'Piano'));
const rhythmSelected=ref(0);
const rhythmLoopPlaying=ref(false);
const rhythmLoopBeat=ref(-1);
const rhythmLoopMeasure=ref(1);
const rhythmLoopSound=ref<'clicks'|'instrument'>('clicks');
const rhythmAuditionPlaying=ref<'before'|'after'|null>(null);
const rhythmPreviewPage=ref(0);
const rhythmPreviewPageSize=6;
let rhythmLoopSynth:Synth|null=null;
let rhythmLoopSession=0;
const rhythmSteps=computed(()=>Array.from({length:Math.round(project.value.beats/rhythmGridStep)},(_,i)=>i*rhythmGridStep));
const rhythmSelectedSlot=computed(()=>rhythmPattern.value[rhythmSelected.value]);
const rhythmPress=createLongPressMenu();
const rhythmMenuIndex=ref<number|null>(null);
const rhythmMenuSlot=computed(()=>rhythmMenuIndex.value===null?undefined:rhythmPattern.value[rhythmMenuIndex.value]);
function closeRhythmMenu(){rhythmMenuIndex.value=null;rhythmPress.cancel();}
function openRhythmMenu(index:number){
  if(!rhythmPattern.value[index])return;
  rhythmSelected.value=index;
  rhythmMenuIndex.value=index;
  void nextTick(()=>document.querySelector<HTMLElement>('.rhythm-context-dialog')?.focus({preventScroll:true}));
}
function rhythmPointerDown(event:PointerEvent,index:number){
  if((event.target as HTMLElement).closest('.rhythm-resize-handle'))return;
  rhythmPress.start(event,()=>openRhythmMenu(index));
}
function rhythmContextKey(event:KeyboardEvent,index:number){
  if(!isContextMenuKey(event))return;
  event.preventDefault();event.stopPropagation();openRhythmMenu(index);
}
function selectRhythmAttack(index:number){
  if(rhythmPress.consumeClick())return;
  rhythmSelected.value=index;
}
function rhythmMenuAction(action:'details'|'accent'|'shorten'|'lengthen'|'earlier'|'later'|'split'|'delete'){
  const index=rhythmMenuIndex.value;
  if(index===null||!rhythmPattern.value[index]){closeRhythmMenu();return;}
  rhythmSelected.value=index;
  closeRhythmMenu();
  const slot=rhythmPattern.value[index];
  if(action==='details'){
    void nextTick(()=>rhythmEditorRegion.value?.querySelector<HTMLInputElement>('.rhythm-event-properties input')?.focus({preventScroll:true}));
  }else if(action==='accent')rhythmEdit({accent:!slot.accent});
  else if(action==='shorten')rhythmDurationStep(-1);
  else if(action==='lengthen')rhythmDurationStep(1);
  else if(action==='earlier')rhythmEdit({beat:slot.beat-rhythmGridStep});
  else if(action==='later')rhythmEdit({beat:slot.beat+rhythmGridStep});
  else if(action==='split')rhythmSplit();
  else if(action==='delete')rhythmDelete();
}
const loadedStyleGrid=ref<string|null>(null);
const rhythmFollowsStyle=computed(()=>rhythmPreset.value==='style'&&loadedStyleGrid.value===JSON.stringify(rhythmPattern.value));
const rhythmStyleReference=computed(()=>orchestraStyleRhythmForMeasure(project.value,
 active.value==='arrange'?Math.max(0,overviewStart.value-1):Math.max(0,rhythmStart.value-1)));
function loadRhythmPreset(){
  closeRhythmMenu();loadedStyleGrid.value=null;
  try{
    const custom=customRhythms.value.find(r=>r.id===rhythmPreset.value);
    if(custom&&custom.beats!==project.value.beats)throw Error('This custom rhythm uses '+custom.beats+'/4; choose a rhythm matching the current song meter.');
    rhythmPattern.value=custom
      ?validateRhythmPattern(custom.slots,project.value.beats,rhythmGridStep)
      :quantizeRhythmPreset(rhythmSlots(rhythmPreset.value==='style'?rhythmStyleReference.value:rhythmPreset.value as RhythmPreset,project.value.beats,rhythmPreviewInstrument.value,project.value.profile),project.value.beats,rhythmGridStep);
    if(rhythmPreset.value==='style')loadedStyleGrid.value=JSON.stringify(rhythmPattern.value);
    rhythmSelected.value=rhythmPattern.value.length?0:-1;
    if(custom)rhythmNewName.value=custom.name;
    rhythmFeedback.value='Loaded '+rhythmPresetInfo.value.label+' into the editable grid. Preview before applying.';
  }catch(error){rhythmFeedback.value=String(error);}
}
watch([rhythmPreset,rhythmPreviewInstrument,()=>project.value.beats],loadRhythmPreset);
// Watch after setup so the arrangement range is initialized. Preserve custom grid edits.
onMounted(()=>watch(rhythmStyleReference,()=>{if(rhythmFollowsStyle.value)loadRhythmPreset();}));
watch(()=>project.value.beats,beats=>{
 if(customRhythms.value.some(r=>r.id===rhythmPreset.value&&r.beats!==beats))rhythmPreset.value='marcato_four';
});
function rhythmAddAt(beat:number){
  const old=rhythmPattern.value;
  const next=addRhythmAttack(old,project.value.beats,beat,rhythmGridStep);
  rhythmPattern.value=next;
  const i=next.findIndex(s=>Math.abs(s.beat-beat)<1e-6);
  if(i>=0)rhythmSelected.value=i;
}
function rhythmSplit(){
  try{
    rhythmPattern.value=splitRhythmAttack(rhythmPattern.value,project.value.beats,rhythmSelected.value,rhythmGridStep);
    rhythmSelected.value+=1;rhythmFeedback.value='Split attack into two editable durations.';focusSelectedRhythmAttack();
  }catch(error){rhythmFeedback.value=error instanceof Error?error.message:String(error);}
}
function rhythmDelete(){
  if(!rhythmSelectedSlot.value)return;
  rhythmPattern.value=rhythmPattern.value.filter((_,i)=>i!==rhythmSelected.value);
  rhythmSelected.value=Math.min(rhythmSelected.value,rhythmPattern.value.length-1);
  rhythmFeedback.value='Deleted the selected rhythm attack.';
  focusSelectedRhythmAttack();
}
function focusSelectedRhythmAttack(){
  void nextTick(()=>{
    const index=rhythmSelected.value;
    if(index>=0)rhythmEditorRegion.value?.querySelectorAll<HTMLButtonElement>('.rhythm-event')[index]?.focus({preventScroll:true});
    else rhythmEditorRegion.value?.focus({preventScroll:true});
  });
}
function handleRhythmEditorKey(event:KeyboardEvent){
  if(pendingKeyChange.value||newSongOpen.value)return;
  const action=editorKeyAction(event,'rhythm');if(!action)return;
  if(action==='loop'){event.preventDefault();void toggleRhythmLoop();}
  else if(action==='delete'&&rhythmSelectedSlot.value){event.preventDefault();rhythmDelete();}
  else if((action==='previous'||action==='next')&&rhythmPattern.value.length){
    event.preventDefault();
    const count=rhythmPattern.value.length;
    rhythmSelected.value=rhythmSelected.value<0?(action==='next'?0:count-1):Math.max(0,Math.min(count-1,rhythmSelected.value+(action==='next'?1:-1)));
    focusSelectedRhythmAttack();
  }else if((action==='shorten'||action==='lengthen')&&rhythmSelectedSlot.value){
    event.preventDefault();rhythmDurationStep(action==='lengthen'?1:-1);
  }else if(action==='accent'&&rhythmSelectedSlot.value){
    event.preventDefault();rhythmEdit({accent:!rhythmSelectedSlot.value.accent});
  }else if(action==='split'&&rhythmSelectedSlot.value){event.preventDefault();rhythmSplit();}
  else if(action==='escape'&&rhythmSelectedSlot.value){
    event.preventDefault();rhythmSelected.value=-1;rhythmEditorRegion.value?.focus({preventScroll:true});
  }
}
function rhythmEdit(changes:Partial<RhythmSlot>){
  try{
    const previous=rhythmSelectedSlot.value;if(!previous)return;
    const updated=updateRhythmAttack(rhythmPattern.value,project.value.beats,rhythmSelected.value,changes,rhythmGridStep);
    rhythmPattern.value=updated;
    rhythmSelected.value=updated.findIndex(s=>s.beat===('beat' in changes?Math.round(changes.beat!/rhythmGridStep)*rhythmGridStep:previous.beat));
    rhythmFeedback.value='';
  }catch(error){rhythmFeedback.value=error instanceof Error?error.message:String(error);}
}
function rhythmDurationStep(delta:number){if(rhythmSelectedSlot.value)rhythmEdit({duration:rhythmSelectedSlot.value.duration+delta*rhythmGridStep});}
let rhythmResizeStart:{index:number;x:number;duration:number;width:number}|null=null;
function rhythmResizeDown(e:PointerEvent,index:number){
  e.preventDefault();e.stopPropagation();
  const target=e.currentTarget as HTMLElement;
  const track=target.closest('.rhythm-track') as HTMLElement|null;
  if(!track)return;
  rhythmSelected.value=index;
  rhythmResizeStart={index,x:e.clientX,duration:rhythmPattern.value[index].duration,width:track.getBoundingClientRect().width};
  target.setPointerCapture(e.pointerId);
}
function rhythmResizeMove(e:PointerEvent){
  if(!rhythmResizeStart)return;
  const drag=rhythmResizeStart;
  const delta=Math.round((e.clientX-drag.x)/drag.width*project.value.beats/rhythmGridStep)*rhythmGridStep;
  if(delta===0)return;
  try{
    const current=rhythmPattern.value[drag.index];
    if(!current)return;
    const next=rhythmPattern.value[drag.index+1];
    const maximum=(next?.beat??project.value.beats)-current.beat;
    const duration=Math.max(rhythmGridStep,Math.min(maximum,drag.duration+delta));
    rhythmPattern.value=updateRhythmAttack(rhythmPattern.value,project.value.beats,drag.index,{duration},rhythmGridStep);
  }catch(error){rhythmFeedback.value=String(error);}
}
function rhythmResizeUp(){rhythmResizeStart=null;}

const rhythmPreview=computed(()=>rhythmPattern.value);
async function toggleRhythmLoop(){
  if(rhythmLoopPlaying.value){stopPlayback();return;}
  stopPlayback();
  const session=rhythmLoopSession;
  try{
    Tone=await startAudioFromGesture();
    if(session!==rhythmLoopSession||active.value!=='rhythm')return;
    rhythmLoopSynth??=new Tone.Synth({oscillator:{type:'triangle'},envelope:{attack:0.002,decay:0.045,sustain:0.05,release:0.06}}).toDestination();
    rhythmLoopSynth.volume.value=-13;
    if(rhythmLoopSound.value==='instrument')await prepareSamples([rhythmPreviewInstrument.value]);
    if(session!==rhythmLoopSession||active.value!=='rhythm')return;
    const transport=Tone.getTransport();
    transport.stop();transport.cancel();transport.position=0;
    transport.timeSignature=project.value.beats;
    transport.bpm.value=effectivePlaybackBpm.value;
    transport.scheduleRepeat(time=>{
      if(session!==rhythmLoopSession||active.value!=='rhythm')return;
      // The pattern is read on every repetition so edits are audible immediately.
      const slots=rhythmPattern.value;
      const b=Math.max(0,Math.min(project.value.bars.length-1,Math.floor(rhythmLoopMeasure.value)-1));
      const inst=rhythmPreviewInstrument.value;
      const originals=(score.value[inst]??[]).filter(n=>Math.floor((n.start+1e-7)/project.value.beats)===b);
      if(rhythmLoopSound.value==='instrument'&&originals.length){
        const notes=retimeMeasure(originals,inst,b,project.value.beats,slots,'rhythm',project.value.pianoSplitPitch??60);
        const attacks=isGuitarPart(inst)?guitarPlaybackNotes(notes,(b+1)*project.value.beats,project.value.beats,b*project.value.beats,project.value.transposeSemitones??0):notes;
        for(const note of attacks)for(const event of measureLoopEvents([note],b,project.value.beats,project.value.bpm,project.value.transposeSemitones??0,[],inst,project.value))
          renderArrangementNote(inst,note,event,playbackDuration(event.durationSeconds,rehearsalSpeed.value),time+playbackDuration(event.onsetSeconds,rehearsalSpeed.value));
      }else{
        for(const slot of slots)rhythmLoopSynth?.triggerAttackRelease(slot.accent?'C6':'G5','32n',time+slot.beat*60/effectivePlaybackBpm.value,slot.accent?0.95:0.55);
      }
    },'1m',0);
    let beat=0;
    transport.scheduleRepeat(time=>{
      const current=beat%project.value.beats;beat++;
      Tone.getDraw().schedule(()=>{if(session===rhythmLoopSession&&rhythmLoopPlaying.value)rhythmLoopBeat.value=current;},time);
    },'4n',0);
    rhythmLoopPlaying.value=true;
    transport.start();
  }catch(error){rhythmFeedback.value=`Rhythm loop unavailable: ${String(error)}`;stopPlayback();}
}
watch([rhythmPreviewInstrument,rhythmLoopSound],()=>{
 if(Tone&&rhythmLoopPlaying.value&&rhythmLoopSound.value==='instrument')
  void prepareSamples([rhythmPreviewInstrument.value]);
});
// Live tap recording is a draft take. A separate full-arrangement loop is shared
// by the rhythm and note editors; switching tabs or projects cancels the loop.
const capturePlaying=ref(false);
const captureRecording=ref(false);
const captureLoopEnabled=ref(false);
const rhythmCaptureTaps=ref<CapturedTap[]>([]);
const melodyCaptureTaps=ref<CapturedTap[]>([]);
const captureTaps=computed<CapturedTap[]>({
  get:()=>active.value==='notes'?melodyCaptureTaps.value:rhythmCaptureTaps.value,
  set:value=>{if(active.value==='notes')melodyCaptureTaps.value=value;else rhythmCaptureTaps.value=value;}
});
const captureFrom=ref(1);
const captureTo=ref(1);
const captureLatency=ref(0);
const captureMetronome=ref(true);
const captureCountIn=ref(true);
const captureCountingIn=ref(false);

// Recording tempo changes transport speed, never the project's written timing.
const captureSpeed=ref<0.5|0.75|1>(1);
// Temporary rehearsal key; captured microphone notes are converted back to score pitch.
const captureTranspose=ref(0);
const captureQuantize=ref<'auto'|'0'|'1'|'0.5'|'0.25'|'0.125'>('auto');
const captureDurationQuantize=ref<'auto'|'0'|'1'|'0.5'|'0.25'|'0.125'>('auto');
const smartRecordOpen=ref(false),smartRecordSettings=ref(defaultSmartPlay()),smartRecordDirection=ref<BellowsDirection>('pull');
const smartRecordBar=computed(()=>capturePlaying.value?Math.max(captureFirst.value,capturePlayBar.value):selectedBar.value);
const smartRecordBeat=computed(()=>capturePlaying.value?Math.max(0,capturePlayBeat.value):0);
function smartAllowsSounding(pitch:number){
 if(typeof smartRecordOpen==='undefined'||!smartRecordOpen.value||captureInputSource.value!=='instrument'||isGuitarPart(noteInst.value)||typeof showExpressivePiano!=='undefined'&&showExpressivePiano.value||expressiveRecordFamily.value==='Bandoneon'||expressiveRecordFamily.value==='BowedStrings'||expressiveRecordFamily.value==='Melodic')return true;
 const allowed=smartPitchAllowed(project.value,smartRecordBar.value,smartRecordBeat.value,smartRecordSettings.value.highlight,pitch);
 if(!allowed)captureFeedback.value='Pitch outside the chosen Smart Play guide. Select Free chromatic to unlock it.';
 return allowed;
}
function smartPlayEvent(inst:Instrument,raw:InstrumentCaptureEvent,transpose:number,time:number,duration:number){
 if(!focusInstrumentAudible(inst)||!Tone||!Number.isFinite(duration)||duration<=0)return false;
 const pitch=raw.pitch+transpose,velocity=raw.velocity??84;
 if(pitch<0||pitch>127)return false;
 if(usesModeledAudio(inst))return !!renderModeledPart(inst,{pitch,velocity,durationSeconds:duration,
  guitarStringMidi:raw.stringMidi,guitarFret:raw.guitarFret,guitarCaptureSetup:raw.guitarCaptureSetup,guitarAttack:raw.guitarAttack,guitarStroke:raw.guitarStroke,
  guitarTechnique:raw.guitarTechnique,guitarRightFinger:raw.guitarRightFinger,bellowsAttack:raw.bellowsAttack,bellowsShake:raw.bellowsShake},
  time,raw.staffOverride,undefined,false,raw.bellowsDirection,raw.bellowsPressure);
 triggerInstrument(inst,pitch,duration,time,velocity/127,raw.technique);
 return true;
}
async function playSmartPad(inst:Instrument,pad:SmartPad,velocity:number,context:'record'|'free'){
 const p=project.value,session=captureSession,shift=p.transposeSemitones??0;
 const current=()=>project.value===p&&captureSession===session&&(context==='free'?
  performanceFreePlay.value&&performanceExpandedInstrument.value===inst:active.value==='notes'&&noteInst.value===inst&&smartRecordOpen.value);
 try{
  Tone=await startAudioFromGesture();
  if(!current())return;
  if(!capturePlaying.value)await prepareSamples([inst]);
  if(!current())return;
  const record=context==='record'&&captureRecording.value&&smartRecordSettings.value.intent==='record';
  const beat=record?captureElapsedBeats():-1,durationBeats=.5;
  const duration=durationBeats*60/((capturePlaying.value?Tone.getTransport().bpm.value:p.bpm)||p.bpm);
  const at=Tone.immediate();
  for(const n of pad.tones){
   const raw={...n,pitch:n.pitch-shift,startBeat:beat,durationBeats,velocity};
   if(smartPlayEvent(inst,raw,shift,at,duration)&&record&&beat>=0)recordInstrumentCapture(raw);
  }
 }catch(error){if(context==='record')captureFeedback.value='Smart Play audio unavailable: '+String(error);}
}
function toggleSmartRecordTransport(){
 if(capturePlaying.value){stopPlayback();return;}
 if(smartRecordSettings.value.intent==='record')void toggleCaptureRecord();
 else void startCaptureTransport(false);
}
const captureTakeMode=ref<StudioMode>('new');
const studioBackingStatus=computed(()=>(captureInputSource.value==='microphone'?!(microphoneHeadphones.value&&microphoneBacking.value):studioMuteBacking.value)?'backing muted':'backing on');
const studioRecordStatus=computed(()=>{
 const s=instrumentCaptureSession.value;
 if(!s||captureCountingIn.value)return '';
 const local=(capturePlayBar.value-s.firstBar)*s.beatsPerMeasure+capturePlayBeat.value;
 return (' · '+rosterDisplayName(s.instrument)+' · '+studioBackingStatus.value+
  (s.loop?' · pass '+(studioTransportPass.value+1):'')+
  (local<s.window.from?' · pre-roll':local>=s.window.to?' · post-roll':' · '+(captureTakeMode.value==='new'?'new take':captureTakeMode.value)));
});
const studioPunch=ref(false),studioPunchStart=ref(0),studioPunchEnd=ref(4);
const studioMuteBacking=ref(false);
const studioPass=ref(0),studioTransportPass=ref(0);
const studioDraftTakes=ref<StudioTake[]>([]);
const studioSelected=ref('');
let studioSerial=0;
type HeldCapture=CapturedTap&RecordedPerformanceFields&{xmlTieContinuation?:true;staffOverride?:1|2;velocity?:number;duration?:number;provisional?:boolean;approachSlideFrom?:number;vibrato?:boolean;gesture?:TangoGesture;stringMidi?:number};
// Keep the original, unsnapped absolute attacks for the entire current run.
const instrumentCaptureEvents=ref<InstrumentCaptureEvent[]>([]);
const instrumentCaptureBase=ref<HeldCapture[]>([]);
type StudioSession={
 id:number;instrument:Instrument;firstBar:number;lastBar:number;beatsPerMeasure:number;loop:boolean;
 source:'instrument'|'microphone'|'midi';window:StudioWindow;layoutKey:string;
};
const instrumentCaptureSession=ref<StudioSession|null>(null);
const studioPassEvents=ref<InstrumentCaptureEvent[]>([]);
const studioStored=chainedStudioTakes();
function chainedStudioTakes(){
 return computed(()=>{
  const saved=normalizeRecordingStudio(project.value.recordingStudio,project.value.bars.length,project.value.beats)?.takes??[];
  return [...studioDraftTakes.value,...saved.filter(t=>!studioDraftTakes.value.some(d=>d.id===t.id))];
 });
}
const studioSelectedTake=computed(()=>studioStored.value.find(t=>t.id===studioSelected.value));
function currentStudioKey(first:number,last:number){
 return studioLayoutKey(project.value.bars,first,last,project.value.transposeSemitones??0);
}
function captureStudioWindow():StudioWindow{
 return studioWindow((captureLast.value-captureFirst.value+1)*project.value.beats,studioPunch.value,studioPunchStart.value,studioPunchEnd.value);
}
function studioTakeCurrent(t:StudioTake):boolean{
 return projectInstruments(project.value).includes(t.instrument)&&t.beatsPerMeasure===project.value.beats&&
 t.lastBar<project.value.bars.length&&t.layoutKey===currentStudioKey(t.firstBar,t.lastBar);
}
const instrumentCaptureRangeMatches=computed(()=>{
 const s=instrumentCaptureSession.value;
 return !!s&&s.instrument===noteInst.value&&s.firstBar===captureFirst.value&&
  s.lastBar===captureLast.value&&s.beatsPerMeasure===project.value.beats&&s.layoutKey===currentStudioKey(s.firstBar,s.lastBar);
});
function armStudioCapture():void{
 studioSelected.value='';studioPass.value=0;studioTransportPass.value=0;studioPassEvents.value=[];melodyCaptureTaps.value=[];
 instrumentCaptureEvents.value=[];instrumentCaptureBase.value=[];
 instrumentCaptureSession.value={id:captureSession,instrument:noteInst.value,
  firstBar:captureFirst.value,lastBar:captureLast.value,beatsPerMeasure:project.value.beats,
  loop:captureLoopEnabled.value,source:captureInputSource.value,window:captureStudioWindow(),
  layoutKey:currentStudioKey(captureFirst.value,captureLast.value)};
}
function prepareInstrumentCapture(_elapsedBeats:number):void{
 if(!instrumentCaptureSession.value)armStudioCapture();
}
function draftStudioNotes(events:readonly InstrumentCaptureEvent[],s:StudioSession):TimedInstrumentCapture[]{
 const pattern=s.source==='midi'?midiCapturePattern.value:'off';
 const tuned=pattern!=='off'?events.map(event=>{
  const beats=s.beatsPerMeasure,local=event.startBeat%beats;
  const slot=nearestRhythmSlot(local,pattern==='style'?orchestraStyleRhythmForMeasure(project.value,s.firstBar+Math.floor(event.startBeat/beats)):pattern,beats,s.instrument,project.value.profile,.5);
  return slot?{...event,startBeat:event.startBeat+(slot.beat-local)*midiCaptureStrength.value/100}:event;
 }):events;
 const microphone=s.source==='microphone';
 const projected=microphone?quantizeMicrophoneNotes(tuned,(s.lastBar-s.firstBar+1)*s.beatsPerMeasure,
  pitchProcessing.value.onsetGridBeats,pitchProcessing.value.durationGridBeats):tuned;
 return confineStudioDraft(quantizeInstrumentCapture(projected,{
  ...s,loop:false,onsetGrid:bar=>microphone||pattern!=='off'?0:captureGrid(bar),
  durationGrid:bar=>microphone?0:captureDurationQuantize.value==='auto'?captureGrid(bar):Number(captureDurationQuantize.value)
 }),s.firstBar,s.beatsPerMeasure,s.window);
}
function updateInstrumentCaptureDraft():void{
 const s=instrumentCaptureSession.value;
 if(!s)return;
 melodyCaptureTaps.value=draftStudioNotes(studioPassEvents.value,s);
}
function recordInstrumentCapture(event:InstrumentCaptureEvent):void{
 const s=instrumentCaptureSession.value;
 if(!s||!instrumentCaptureRangeMatches.value||event.startBeat<0||!s.loop&&event.startBeat>=(s.lastBar-s.firstBar+1)*s.beatsPerMeasure)return;
 if(instrumentCaptureEvents.value.length>=STUDIO_EVENT_LIMIT*STUDIO_TAKE_LIMIT){
  captureFeedback.value='Recording limit reached. Stop and review these takes before recording again.';return;
 }
 instrumentCaptureEvents.value.push(event);
 const length=(s.lastBar-s.firstBar+1)*s.beatsPerMeasure;
 const pass=Math.floor(event.startBeat/length);
 if(pass<studioPass.value)return;
 const passes=partitionStudioEvents(instrumentCaptureEvents.value,length,s.window);
 const activePass=passes.has(pass)?pass:studioPass.value;
 studioPass.value=activePass;
 studioPassEvents.value=passes.get(activePass)??[];
 updateInstrumentCaptureDraft();
}
function finalizeStudioCapture():void{
 const s=instrumentCaptureSession.value;
 if(!s||!instrumentCaptureEvents.value.length)return;
 const length=(s.lastBar-s.firstBar+1)*s.beatsPerMeasure;
 const run=++studioSerial, stamp=Date.now().toString(36)+'-'+run;
 const takes=[...partitionStudioEvents(instrumentCaptureEvents.value,length,s.window)]
  .sort(([a],[b])=>a-b).slice(-STUDIO_TAKE_LIMIT).map(([pass,events]):StudioTake=>{
   const pedal=s.source==='microphone'?[]:capturedPedalSpans(midiPedalEvents.value,length,s.loop,true,pass)
    .flatMap(p=>{const start=Math.max(p.start,s.window.from),end=Math.min(p.end,s.window.to);return end>start?[{start,end}]:[];});
   return {id:stamp+'-'+pass,name:'Take '+run+(s.loop?' · pass '+(pass+1):''),instrument:s.instrument,
    firstBar:s.firstBar,lastBar:s.lastBar,beatsPerMeasure:s.beatsPerMeasure,source:s.source,window:s.window,
    layoutKey:s.layoutKey,pass,events:JSON.parse(JSON.stringify(events)),pedal};
  });
 if(!takes.length)return;
 studioDraftTakes.value=[...takes,...studioDraftTakes.value].slice(0,STUDIO_TAKE_LIMIT);
 studioSelected.value=takes.at(-1)!.id;
 studioPassEvents.value=takes.at(-1)!.events;
 updateInstrumentCaptureDraft();
}
function warnAboutUnsavedTakes(event:BeforeUnloadEvent){
 if(!studioDraftTakes.value.length&&!captureRecording.value)return;
 event.preventDefault();event.returnValue='';
}
onMounted(()=>window.addEventListener('beforeunload',warnAboutUnsavedTakes));
onBeforeUnmount(()=>window.removeEventListener('beforeunload',warnAboutUnsavedTakes));
function selectStudioTake(t:StudioTake){
 if(capturePlaying.value||!studioTakeCurrent(t))return;
 if(t.instrument!==noteInst.value)noteInst.value=t.instrument;
 noteLoopFrom.value=t.firstBar+1;noteLoopTo.value=t.lastBar+1;
 instrumentCaptureSession.value={...t,id:captureSession,loop:false};
 instrumentCaptureEvents.value=[];instrumentCaptureBase.value=[];
 studioPassEvents.value=t.events;studioSelected.value=t.id;studioPass.value=t.pass;
 captureReviewTiming.value='draft';
 if(t.draft)melodyCaptureTaps.value=JSON.parse(JSON.stringify(t.draft));else updateInstrumentCaptureDraft();
}
function saveStudioTake(t:StudioTake,name:string){
 if(!studioTakeCurrent(t))return;
 const original=normalizeRecordingStudio(project.value.recordingStudio,project.value.bars.length,project.value.beats)?.takes??[];
 const candidate={...t,name:name.trim().slice(0,80)||t.name,
  draft:JSON.parse(JSON.stringify(melodyCaptureTaps.value)) as TimedInstrumentCapture[]};
 if(!candidate.draft.length)delete (candidate as StudioTake).draft;
 const next=normalizeRecordingStudio({version:1,takes:[...original.filter(item=>item.id!==t.id),candidate]},project.value.bars.length,project.value.beats);
 if(!next?.takes.some(item=>item.id===t.id)){captureFeedback.value='Take could not be saved. The song’s take storage limit may be full.';return;}
 project.value={...project.value,recordingStudio:next};
 studioDraftTakes.value=studioDraftTakes.value.filter(d=>d.id!==t.id);
 captureFeedback.value='Saved '+candidate.name+' without changing the score.';
}
function discardStudioTake(t:StudioTake){
 if(capturePlaying.value||!window.confirm('Discard '+t.name+'? The written score is unchanged.'))return;
 studioDraftTakes.value=studioDraftTakes.value.filter(d=>d.id!==t.id);
 if(project.value.recordingStudio?.takes.some(d=>d.id===t.id)){
  const takes=project.value.recordingStudio.takes.filter(d=>d.id!==t.id);
  project.value={...project.value,recordingStudio:takes.length?{version:1,takes}:undefined};
 }
 if(studioSelected.value===t.id){studioSelected.value='';studioPassEvents.value=[];instrumentCaptureEvents.value=[];melodyCaptureTaps.value=[];instrumentCaptureSession.value=null;}
}
function reprocessInstrumentTiming(raw=false):void{
 if(capturePlaying.value||!studioPassEvents.value.length||!instrumentCaptureRangeMatches.value)return;
 if(raw){captureQuantize.value='0';captureDurationQuantize.value='0';midiCapturePattern.value='off';}
 updateInstrumentCaptureDraft();
 captureFeedback.value=raw?'Restored recorded timing in the draft. The score is unchanged.':
  'Reprocessed recorded starts and durations in the draft. The score is unchanged.';
}
type CapturedMelodyNote=RecordedPerformanceFields&{xmlTieContinuation?:true;staffOverride?:1|2;beat:number;pitch:number;duration:number;velocity?:number;held:boolean;approachSlideFrom?:number;vibrato?:boolean;gesture?:TangoGesture;stringMidi?:number};
type CaptureBellowsKey={id:string;staff:1|2;direction:BellowsDirection};
type HeldCaptureKey={pitch:number;started:number;stringMidi?:number;bellows?:CaptureBellowsKey;tapReleased?:boolean;audioPlayed?:boolean};
const heldCaptureKeys=new Map<number,HeldCaptureKey>();
const captureHeldButtons=ref<string[]>([]);
const captureMonitorPitches=new Set<number>();
const captureMonitorStarts=new Map<number,number>();
const CAPTURE_MONITOR_TAP_SECONDS=.085;
const captureModeledVoices=new Map<number,Pick<VoiceGuideHandle,'release'>>();
const captureHeldDisplay=ref<number[]>([]);
function heldCaptureKeysHasPitch(pitch:number){return [...heldCaptureKeys.values()].some(held=>held.pitch===pitch);}
function updateCaptureHeldDisplay(){
 const held=[...heldCaptureKeys.values()];
 captureHeldDisplay.value=held.map(key=>key.pitch);
 captureHeldButtons.value=held.flatMap(key=>key.bellows?[key.bellows.id]:[]);
}
const captureViolinMode=ref<ViolinCaptureMode>('auto');
const captureLargeView=computed(()=>captureFullscreen.value);
const captureViolinTraces=new Map<number,{stringMidi:number;samples:ViolinCaptureSample[]}>();
const captureLastExpression=ref('');
function releaseCaptureSynthPitch(pitchHz:number,delaySeconds:number){
 if(delaySeconds<=0){captureKeySynth?.triggerRelease(pitchHz);return;}
 const session=captureSession,synth=captureKeySynth;
 // Delay our command rather than queueing it inside the poly synth, so Stop
 // can invalidate it before it affects another note with the same pitch.
 setTimeout(()=>{if(session===captureSession&&synth===captureKeySynth)captureKeySynth?.triggerRelease(pitchHz);},delaySeconds*1000);
}
function monitorBowedKeyboard(pitch:number,transposed:number,tap:boolean,now:number){
 const inst=noteInst.value,ctx=Tone.getContext().rawContext as AudioContext;
 const base=audioEngine.value==='samples'?import.meta.env.BASE_URL:undefined;
 const n={instrument:inst,pitch:transposed,velocity:85,technique:'arco' as const,referenceHz:tuningReferenceFor(project.value,inst),
  ...(tap?{durationSeconds:CAPTURE_MONITOR_TAP_SECONDS}:{}),gainDb:instrumentGainDb(inst)};
 if(base!==undefined)void prepareLocalBowed(ctx,base,inst,[n]);
 const voice=playBowedInputAudio(ctx,n,now,arrangementRoom(),base);
 if(voice&&!tap)captureModeledVoices.set(pitch,voice);
}
function monitorCapturePitch(pitch:number,bellows?:CaptureBellowsKey,tap=false,stringMidi?:number){
 if(!Tone||captureMonitorPitches.has(pitch))return;
 const now=Tone.now();
 if(!tap){captureMonitorPitches.add(pitch);captureMonitorStarts.set(pitch,now);}
 const transposed=Math.max(0,Math.min(127,pitch+(project.value.transposeSemitones??0)));
 if(captureShowsKeys.value&&captureIsBowedStrings.value){monitorBowedKeyboard(pitch,transposed,tap,now);return;}
 if(usesModeledAudio(noteInst.value)){
  const location=instrumentFamily(noteInst.value)==='Guitar'?guitarSampleLocation(transposed,stringMidi):{};
  const voice=renderModeledPart(noteInst.value,{...location,pitch:transposed,durationSeconds:tap?CAPTURE_MONITOR_TAP_SECONDS:1,velocity:91},now,bellows?.staff,undefined,!tap,bellows?.direction);
  if(voice&&!tap)captureModeledVoices.set(pitch,voice);
  return;
 }
 const hz=Tone.Frequency(transposed,'midi').toFrequency();
 ensureCaptureKeySynth().triggerAttack(hz,now,0.72);
 if(tap)releaseCaptureSynthPitch(hz,CAPTURE_MONITOR_TAP_SECONDS);
}
function releaseCaptureMonitorPitch(pitch:number,cancelled=false){
 if(heldCaptureKeysHasPitch(pitch)||!captureMonitorPitches.has(pitch))return;
 captureMonitorPitches.delete(pitch);
 const start=captureMonitorStarts.get(pitch);
 captureMonitorStarts.delete(pitch);
 const now=Tone?Tone.now():0;
 const family=instrumentFamily(noteInst.value);
 const delay=!cancelled&&start!==undefined&&(family==='Piano'||family==='Bandoneon'||family==='Guitar')
  ?Math.max(0,start+CAPTURE_MONITOR_TAP_SECONDS-now):0;
 const modeled=captureModeledVoices.get(pitch);
 if(modeled){modeled.release(now+delay);captureModeledVoices.delete(pitch);return;}
 const transposed=Math.max(0,Math.min(127,pitch+(project.value.transposeSemitones??0)));
 if(Tone)releaseCaptureSynthPitch(Tone.Frequency(transposed,'midi').toFrequency(),delay);
}
function captureGrid(bar:number):number{
  if(captureQuantize.value!=='auto')return Number(captureQuantize.value);
  const articulation=measureArticulation(project.value,noteInst.value,bar,plannedPhrasesByMeasure.value[bar]??null);
  return articulation==='staccato'||articulation==='marcato_staccato'?0.5:0.25;
}
function captureElapsedBeats(eventTime?:number):number{
  const lead=(captureRecording.value&&captureCountIn.value?project.value.beats:0)*60/(project.value.bpm*captureSpeed.value);
  const dispatchDelay=eventTime===undefined?0:Math.max(0,performance.now()-eventTime)/1000;
  const transport=Tone.getTransport();
  if(captureRecording.value&&captureKind.value==='melody'){
   const at=Tone.immediate()-Math.max(0,Math.min(300,Number(captureLatency.value)||0))/1000-dispatchDelay;
   return transport.getTicksAtTime(at)/transport.PPQ-(captureCountIn.value?project.value.beats:0);
  }
  return (transport.seconds-lead-captureLatency.value/1000-dispatchDelay)*project.value.bpm*captureSpeed.value/60;
}
function capturedMelodyForBar(bar:number){
  const taps=(captureTaps.value as HeldCapture[]).filter(t=>t.bar===bar&&Number.isInteger(t.pitch));
  const inferred=melodyFromTaps(taps.filter(t=>t.duration===undefined),bar,project.value.beats,captureGrid(bar));
  const quick:CapturedMelodyNote[]=inferred.map(t=>({...t,held:false}));
  const held:CapturedMelodyNote[]=taps.filter(t=>t.duration!==undefined).map(t=>({
   beat:t.beat,pitch:t.pitch!,duration:t.duration!,held:!t.provisional,...(t.xmlTieContinuation?{xmlTieContinuation:true as const}:{}),staffOverride:t.staffOverride,...recordedPerformanceFields(t),
   ...(t.velocity!==undefined?{velocity:t.velocity}:{}),
   ...(t.approachSlideFrom!==undefined?{approachSlideFrom:t.approachSlideFrom}:{}),
   ...(t.vibrato?{vibrato:true}:{}),...(t.gesture?{gesture:t.gesture}:{}),...(t.stringMidi!==undefined?{stringMidi:t.stringMidi}:{})
  }));
  return [...quick,...held].sort((a,b)=>a.beat-b.beat||a.pitch-b.pitch);
}


const capturePlayBar=ref(-1);
const capturePlayBeat=ref(-1);
const captureAuditioning=ref(false);
const captureAuditionTimers=new Set<ReturnType<typeof setTimeout>>();
function clearCaptureAudition(){
 captureAuditioning.value=false;
 for(const id of captureAuditionTimers)clearTimeout(id);
 captureAuditionTimers.clear();
}
function scheduleCaptureAudition(callback:()=>void,delayMs:number){
 const id=setTimeout(()=>{captureAuditionTimers.delete(id);callback();},Math.max(0,delayMs));
 captureAuditionTimers.add(id);
}
const microphoneBeatTick=shallowRef<RecordingBeatTick|null>(null);
let microphoneRoomMuted=false;
const captureFeedback=ref('');
const capturePitch=ref(72);
const captureStartPitch=ref(72);
const captureEndPitch=ref(83);
const captureEditedRhythms=ref<Record<number,RhythmSlot[]>>({});
const captureEditBar=ref(1);
let captureSession=0;
let compasCaptureQueue:ReturnType<typeof createGuitarCompasCaptureQueue>|undefined;
let captureKeySynth:PolySynth|null=null;
let captureClickSynth:Synth|null=null;
const captureKind=computed((): 'rhythm'|'melody'=>active.value==='notes'?'melody':'rhythm');
const captureFirst=computed(()=>Math.max(0,Math.min(project.value.bars.length-1,Math.floor(Number(active.value==='notes'?noteLoopFrom.value:rhythmStart.value)||1)-1)));
const captureLast=computed(()=>Math.max(captureFirst.value,Math.min(project.value.bars.length-1,Math.floor(Number(active.value==='notes'?noteLoopTo.value:rhythmEnd.value)||1)-1)));
const captureBarNumbers=computed(()=>Array.from({length:captureLast.value-captureFirst.value+1},(_,i)=>captureFirst.value+i));
const capturePitchOptions=computed(()=>keyboardPitchOptions(noteCtx.value.range));
const captureKeyboardPitches=computed(()=>keyboardPitches(captureStartPitch.value,captureEndPitch.value,noteCtx.value.range));
/** Adaptive piano capture fits as many playable keys as are touch-friendly. */
const captureAutoFit=ref(true);
const capturePianoWidth=ref(460);
const capturePianoElement=ref<HTMLElement|null>(null);
watch(capturePianoElement,(element,_previous,onCleanup)=>{
 if(!element||typeof ResizeObserver==='undefined')return;
 const observer=new ResizeObserver(entries=>{
  const width=entries[0]?.contentRect.width??0;
  if(width>0)capturePianoWidth.value=width;
 });
 observer.observe(element);onCleanup(()=>observer.disconnect());
},{flush:'post'});
function resetPianoCaptureRegister(){
 const next=autoPianoCaptureRange(60,[PIANO_LOW,PIANO_HIGH],capturePianoWidth.value);
 captureStartPitch.value=next.start;captureEndPitch.value=next.end;capturePitch.value=60;captureAutoFit.value=true;
}
function fitCaptureKeyboardToWidth(){
 if(!captureAutoFit.value)return;
 const midpoint=(captureStartPitch.value+captureEndPitch.value)/2;
 const next=autoPianoCaptureRange(midpoint,capturePianoRange.value,capturePianoWidth.value);
 captureStartPitch.value=next.start;captureEndPitch.value=next.end;
}
watch(capturePianoWidth,fitCaptureKeyboardToWidth);
function setCaptureAutoFit(enabled:boolean){captureAutoFit.value=enabled;if(enabled)fitCaptureKeyboardToWidth();}
function showAllPianoKeys(){
 captureAutoFit.value=false;
 const [low,high]=capturePianoRange.value;
 captureStartPitch.value=low;
 captureEndPitch.value=high;
}
const capturePianoBounds=computed<readonly [number,number]>(()=>[captureStartPitch.value,captureEndPitch.value]);
const capturePianoRange=computed<readonly [number,number]>(()=>captureBandoneonLayout.value
 ?[clampKeyboardPitch(noteCtx.value.range[0],{start:PIANO_LOW,end:PIANO_HIGH}),
   clampKeyboardPitch(noteCtx.value.range[1],{start:PIANO_LOW,end:PIANO_HIGH})]
 :capturePianoPart.value?[PIANO_LOW,PIANO_HIGH]:noteCtx.value.range);
const capturePianoConfig=computed(()=>({bounds:capturePianoBounds.value,range:capturePianoRange.value,
 ...(captureBandoneonLayout.value?{pitchUnavailable:(pitch:number)=>!writtenInstrumentPitchPlayable(noteInst.value,pitch,project.value)}:{})}));
const capturePianoPart=computed(()=>instrumentFamily(noteInst.value)==='Piano');
function shiftCapturePianoRange(delta:number){
 if(heldCaptureKeys.size)return;
 const [start,end]=shiftPianoRecordBounds(capturePianoBounds.value,delta,capturePianoRange.value);
 captureStartPitch.value=start;captureEndPitch.value=end;
 capturePitch.value=clampKeyboardPitch(capturePitch.value,{start,end});
}
function toggleCapturePianoRange(){
 if(heldCaptureKeys.size)return;
 const range=capturePianoRange.value;
 if(captureStartPitch.value===range[0]&&captureEndPitch.value===range[1]){
  const width=capturePianoWidth.value;
  const next=autoPianoCaptureRange(capturePitch.value,range,width);
  captureStartPitch.value=next.start;captureEndPitch.value=next.end;captureAutoFit.value=true;
 }else showAllPianoKeys();
}
type CaptureInputLayout='keyboard'|'fingerboard'|'bandoneon';
const captureLayoutChoice=ref<CaptureInputLayout>();
const captureInputLayout=computed(()=>captureLayoutChoice.value??(captureBandoneonLayout.value
 ?'bandoneon':captureFingerboardRows.value.length?'fingerboard':'keyboard'));
const captureBandoneonLayout=computed(()=>authoritativeBandoneonLayoutForPart(project.value,noteInst.value));
const captureBellowsDirection=ref<BellowsDirection>('pull');
const captureShowsBandoneon=computed(()=>captureInputLayout.value==='bandoneon'&&!!captureBandoneonLayout.value);
const captureShowsKeys=computed(()=>!captureShowsBandoneon.value&&(captureInputLayout.value==='keyboard'||!captureFingerboardRows.value.length));
function setCaptureSurface(layout:typeof captureInputLayout.value){
 if(heldCaptureKeys.size)return;
 captureLayoutChoice.value=layout;
 if(layout==='keyboard'&&captureIsBowedStrings.value&&captureInputSource.value==='instrument'){
  const shift=project.value.transposeSemitones??0;
  const pitches=[capturePitch.value,...captureKeyboardPitches.value.filter((_,index)=>index%3===0)];
  warmRecordBowedChords([...new Set(pitches)].map(pitch=>({pitch:Math.max(0,Math.min(127,pitch+shift)),technique:'arco'})));
 }
}
function setCaptureBellowsDirection(direction:BellowsDirection){
 if(!heldCaptureKeys.size)captureBellowsDirection.value=direction;
}
const captureFingerboardRows=computed(()=>fingerboardStrings(noteInst.value));
const captureFretStart=ref(0);
const captureFretCount=ref(25);
const captureIsGuitar=computed(()=>isGuitarInstrument(noteInst.value));
const captureMaxFret=computed(()=>fingerboardMaxFret(noteInst.value));
const captureFretCounts=computed(()=>[8,12,16,captureMaxFret.value+1]);
const captureSelectedString=ref<number|undefined>(undefined);
let captureFretManual=false;
function fitCaptureStrings(){if(!captureFretManual&&!capturePlaying.value){captureFretCount.value=captureMaxFret.value+1;captureFretStart.value=Math.min(captureFretStart.value,captureMaxFret.value+1-captureFretCount.value);}}
const captureFrets=computed(()=>visibleFingerboardFrets(
 Math.min(captureFretStart.value,Math.max(0,captureMaxFret.value+1-captureFretCount.value)),
 Math.min(captureFretCount.value,captureMaxFret.value+1)));
function updateCaptureFretCount(event:Event){
 captureFretManual=true;
 const count=Number((event.target as HTMLSelectElement).value);
 captureFretCount.value=captureFretCounts.value.includes(count)?count:captureMaxFret.value+1;
 captureFretStart.value=Math.min(captureFretStart.value,captureMaxFret.value+1-captureFretCount.value);
}
// The fretboard labels the actual string pitch. Record the same pitch as MIDI
// would: subtract the song shift once when writing the canonical score note.
function captureStringScorePitch(openMidi:number,fret:number){return openMidi+fret-(captureIsGuitar.value?(project.value.transposeSemitones??0):0);}
function captureStringPitch(openMidi:number,fret:number){
 if(captureIsGuitar.value)return fingerboardMidi(openMidi,fret,instrumentRange(noteInst.value,project.value),captureMaxFret.value);
 return fingerboardMidi(openMidi,fret,noteCtx.value.range,captureMaxFret.value);
}
function captureStringHeld(openMidi:number,fret:number){
 const pitch=captureStringScorePitch(openMidi,fret);
 return captureHeldDisplay.value.includes(pitch)&&(!captureIsGuitar.value||
   [...heldCaptureKeys.values()].some(press=>press.pitch===pitch&&press.stringMidi===openMidi));
}
function changeCaptureKeyboardStart(){
  captureAutoFit.value=false;
  const next=changeKeyboardBoundary('start',captureStartPitch.value,captureEndPitch.value,noteCtx.value.range);
  captureStartPitch.value=next.start;captureEndPitch.value=next.end;
  capturePitch.value=clampKeyboardPitch(capturePitch.value,next);
}
function changeCaptureKeyboardEnd(){
  captureAutoFit.value=false;
  const next=changeKeyboardBoundary('end',captureStartPitch.value,captureEndPitch.value,noteCtx.value.range);
  captureStartPitch.value=next.start;captureEndPitch.value=next.end;
  capturePitch.value=clampKeyboardPitch(capturePitch.value,next);
}
const captureNoteLabels=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
function captureBarRhythm(bar:number):RhythmSlot[]{
  return captureEditedRhythms.value[bar]??rhythmFromTaps(captureTaps.value,bar,project.value.beats);
}
function captureSetRangeToCurrent(){
  const b=active.value==='notes'?selectedBar.value+1:Math.max(1,Math.min(project.value.bars.length,rhythmLoopMeasure.value));
  if(active.value==='notes'){noteLoopFrom.value=b;noteLoopTo.value=b;}
  else{rhythmStart.value=b;rhythmEnd.value=b;rhythmLoopMeasure.value=b;captureFrom.value=b;captureTo.value=b;}
  captureEditBar.value=b;
}
function captureClear(){captureTaps.value=[];captureEditedRhythms.value={};captureLastExpression.value='';captureFeedback.value='Cleared the draft take; the arrangement was not changed.';}
function captureUndo(){
  if(!captureTaps.value.length)return;
  const removed=captureTaps.value.at(-1)!;
  captureTaps.value=captureTaps.value.slice(0,-1);
  delete captureEditedRhythms.value[removed.bar];
  captureFeedback.value='Removed last tap from the draft.';
}
async function startCaptureTransport(recording:boolean,frozenPlaybackTranspose?:number){
  if(!project.value.bars.length)return;
  stopPlayback();
  const session=captureSession;
  const first=captureFirst.value,last=captureLast.value;
  const editor=active.value;
  const smart=typeof smartRecordOpen!=='undefined'&&editor==='notes'&&captureInputSource.value==='instrument'&&!isGuitarPart(noteInst.value)&&smartRecordOpen.value&&expressiveRecordFamily.value!=='Bandoneon'&&expressiveRecordFamily.value!=='BowedStrings'&&expressiveRecordFamily.value!=='Melodic'&&!(typeof showExpressivePiano!=='undefined'&&showExpressivePiano.value)&&
  smartRecordSettings.value.mode==='pattern'&&(!isGuitarPart(noteInst.value)||!recordGuitarSetupAltered.value)&&
  smartPatterns(project.value.beats).some(x=>x.value===smartRecordSettings.value.pattern)?{...smartRecordSettings.value,part:noteInst.value,dir:smartRecordDirection.value}:undefined;
 const assistedPart=!smart&&editor==='notes'&&expressiveRecordFamily.value==='Guitar'&&recordGuitarCompas.value!=='off'?noteInst.value:undefined;
  const assistedPattern=assistedPart&&recordGuitarCompas.value!=='off'?recordGuitarCompas.value:undefined;
  const playbackTranspose=frozenPlaybackTranspose??((project.value.transposeSemitones??0)
    +(editor==='notes'&&captureInputSource.value==='microphone'?captureTranspose.value:0));
  try{
    Tone=await startAudioFromGesture();
    if(session!==captureSession||active.value!==editor)return;
    const micTake=recording&&editor==='notes'&&captureInputSource.value==='microphone';
    const micBackingOn=micTake&&microphoneHeadphones.value&&microphoneBacking.value;
    const micClickOn=micTake&&microphoneHeadphones.value&&microphoneMetronome.value;
    const mutedBacking=recording&&editor==='notes'&&(micTake?!micBackingOn:studioMuteBacking.value);
    const harmonyCountIn=editor==='notes'&&(!micTake||micBackingOn);
    if(micTake&&!micBackingOn&&typeof setRoomOutputMuted==='function'){
     setRoomOutputMuted(Tone.getContext().rawContext as AudioContext,true);
     microphoneRoomMuted=true;
    }
    const needed=mutedBacking?[]:projectInstruments(project.value).filter(inst=>score.value[inst]?.length);
    // Warm the selected guitar even when this is the project's first take.
    if(assistedPart)needed.push(assistedPart);
    if(smart)needed.push(smart.part);
    if(recording&&editor==='notes'&&captureInputSource.value==='instrument'&&(isGuitarPart(noteInst.value)||typeof localBowedFamily==='function'&&localBowedFamily(noteInst.value)))
      needed.push(noteInst.value);
    if(recording&&harmonyCountIn&&captureCountIn.value&&chordAt(project.value.bars[first]?.chord??'',project.value.beats,0).trim())
      needed.push('Piano');
    if(needed.length)await prepareSamples([...new Set(needed)]);
    if(session!==captureSession||active.value!==editor)return;
    captureClickSynth??=new Tone.Synth({oscillator:{type:'triangle'},envelope:{attack:0.002,decay:0.04,sustain:0,release:0.04}}).toDestination();
    captureClickSynth.volume.value=-18;
    const transport=Tone.getTransport();
    transport.stop();transport.cancel();transport.position=0;
    transport.timeSignature=project.value.beats;transport.bpm.value=project.value.bpm*captureSpeed.value;
    const countInBeats=recording&&captureCountIn.value?project.value.beats:0;
    const countInSeconds=countInBeats*60/(project.value.bpm*captureSpeed.value);
    const beatsPerMeasure=project.value.beats,firstBeat=first*beatsPerMeasure,lastBeat=(last+1)*beatsPerMeasure;
    const rangeBeats=lastBeat-firstBeat;
    const studioTempo=editor==='notes'?tempoAutomationPoints(project.value):[];
    const startTempo=editor==='notes'?performanceTempoAtBeat(project.value,firstBeat):project.value.bpm;
    const atBeat=(from:number,to:number)=>scoreClockSeconds(studioTempo,project.value.bpm,from,to,captureSpeed.value);
    if(!countInBeats)transport.bpm.value=startTempo*captureSpeed.value;
    for(const point of (studioTempo.length?[{beat:firstBeat,bpm:startTempo},...studioTempo.filter(p=>p.beat>firstBeat&&p.beat<lastBeat)]:[])){
      const tick=beatOffsetTicks(countInBeats+point.beat-firstBeat,transport.PPQ);
      const setTempo=(time:number)=>{if(session===captureSession)transport.bpm.setValueAtTime(point.bpm*captureSpeed.value,time);};
      if(captureLoopEnabled.value)transport.scheduleRepeat(setTempo,beatOffsetTicks(rangeBeats,transport.PPQ),tick);
      else transport.schedule(setTempo,tick);
    }
    const compasPlans=assistedPart&&assistedPattern?Array.from({length:last-first+1},(_,i)=>
     planRecordedGuitarCompas(project.value,assistedPart,first+i,assistedPattern,atBeat((first+i)*beatsPerMeasure,(first+i)*beatsPerMeasure+1))
    ):undefined;
    const compasQueue=recording&&assistedPart&&compasPlans?createGuitarCompasCaptureQueue(()=>Tone.immediate(),raw=>{
     if(session!==captureSession||!captureRecording.value||noteInst.value!==assistedPart||
        captureFirst.value!==first||captureLast.value!==last)return;
     prepareInstrumentCapture(raw.startBeat);
     recordInstrumentCapture(raw);
    }):undefined;
    if(compasQueue)compasCaptureQueue=compasQueue;
    if(smart){
     const record=recording&&smart.intent==='record';
     const queue=record?createGuitarCompasCaptureQueue(()=>Tone.immediate(),raw=>{
      if(session!==captureSession||!captureRecording.value||noteInst.value!==smart.part)return;
      recordInstrumentCapture(raw);
     }):undefined;
     if(queue)compasCaptureQueue=queue;
     for(let bar=first;bar<=last;bar++){
      const attacks=planSmartBar(project.value,smart.part,bar,smart.pattern,smart.expression,smart.dir);
      for(const raw of attacks){
       let pass=0;
       const relative=(bar-first)*beatsPerMeasure+raw.startBeat;
       const tick=beatOffsetTicks(countInBeats+relative,transport.PPQ);
       const play=(time:number)=>{
        const cycle=pass++;
        if(session!==captureSession||active.value!==editor||!capturePlaying.value||noteInst.value!==smart.part)return;
        const beat=bar*beatsPerMeasure+raw.startBeat,at=Math.max(Tone.immediate(),time);
        const length=atBeat(beat,beat+(raw.durationBeats??.25));
        try{
         if(smartPlayEvent(smart.part,raw,playbackTranspose,at,Math.max(.025,length))&&queue)
          queue.enqueue(at,{...raw,startBeat:cycle*rangeBeats+relative});
        }catch(error){captureFeedback.value='A Smart Play attack could not sound: '+String(error);}
       };
       if(captureLoopEnabled.value)transport.scheduleRepeat(play,beatOffsetTicks(rangeBeats,transport.PPQ),tick);
       else transport.schedule(play,tick);
      }
     }
    }
    let measure=0;
    transport.scheduleRepeat(time=>{
      if(session!==captureSession||active.value!==editor)return;
      const relativeMeasure=measure++,b=first+relativeMeasure%(last-first+1);
      if(assistedPart&&compasPlans&&noteInst.value===assistedPart){
       for(const attack of compasPlans[b-first]){
        const at=Math.max(Tone.immediate(),time+atBeat(b*beatsPerMeasure,b*beatsPerMeasure+attack.localBeat));
        const voice=renderModeledPart(assistedPart,attack.audio,at);
        if(voice&&compasQueue){
         const startBeat=relativeMeasure*project.value.beats+attack.localBeat;
         compasQueue.enqueue(at,{...attack.raw,startBeat});
        }
       }
      }
      const currentScore=score.value;
      if(mutedBacking)return;
      for(const inst of projectInstruments(project.value)){
        if(inst===smart?.part||inst===assistedPart&&compasPlans?.[b-first].length)continue;
        const p=project.value,beats=p.beats,notes=currentScore[inst]??[],nativePedal=midiPianoAvailable(inst);
        if(nativePedal)for(const span of pianoPedalWindows(notes,first*beats,(last+1)*beats)){
          if(span.start>=b*beats&&span.start<(b+1)*beats&&focusInstrumentAudible(inst))
            sendMidiPedal(atBeat(span.start,span.end),midiTransportDelay(time+atBeat(b*beats,span.start)));
        }
        for(const note of playbackNotesInRange(notes,first*beats,(last+1)*beats,playbackTranspose,nativePedal,inst,beats))
          for(const event of measureLoopEvents([note],b,beats,p.bpm,playbackTranspose,p.expressionRanges??[],inst,p,true))
            renderArrangementNote(inst,note,event,Math.max(.025,atBeat(note.start,note.start+event.durationSeconds*p.bpm/60)),
             time+atBeat(b*beats,note.start),.8);
      }
    },'1m',countInBeats?'1m':0);
    let beatCount=0;
    transport.scheduleRepeat(time=>{
      if(session!==captureSession||active.value!==editor)return;
      const countIn=beatCount<countInBeats;
      const beat=beatCount%project.value.beats;
      const recordedBeat=Math.max(0,beatCount-countInBeats);
      const bar=first+Math.floor(recordedBeat/project.value.beats)%(last-first+1);
      beatCount++;
      let usedHarmony=false;
      if(countIn&&harmonyCountIn){
        // Introduce the harmony of the first recorded measure when allowed.
        // Use the first chord's root, third, fifth and (when present) seventh.
        const symbol=chordAt(project.value.bars[first]?.chord??'',project.value.beats,0);
        const tones=symbol.trim()?chordTones(symbol):[];
        if(tones.length){
          usedHarmony=true;
          // Ascend continuously: wrap to the next octave instead of dropping
          // back to the root when a triad fills a four-beat count-in.
          const ascending=tones.map(pc=>60+((pc%12+12)%12)).sort((a,b)=>a-b);
          const root=tones[0];
          const rootIndex=ascending.findIndex(p=>p%12===root);
          const ordered=[...ascending.slice(rootIndex),...ascending.slice(0,rootIndex).map(p=>p+12)];
          const degree=beat%ordered.length;
          const cycle=Math.floor(beat/ordered.length);
          const pitch=ordered[degree]+12*cycle+playbackTranspose;
          triggerInstrument('Piano',pitch,Math.min(0.65,0.8*60/(project.value.bpm*captureSpeed.value)),time,0.45);
        }
      }
      if(micTake?micClickOn:!usedHarmony&&captureMetronome.value)
        captureClickSynth?.triggerAttackRelease(beat===0?'C6':'G5','32n',time,beat===0?0.7:0.35);
      const scoreBeat=bar*beatsPerMeasure+beat;
      const msPerBeat=micTake?1000*(countIn?60/(project.value.bpm*captureSpeed.value):atBeat(scoreBeat,scoreBeat+1)):0;
      Tone.getDraw().schedule(()=>{
        if(session!==captureSession||!capturePlaying.value)return;
        captureCountingIn.value=countIn;capturePlayBar.value=countIn?-1:bar;capturePlayBeat.value=beat;
        if(micTake)microphoneBeatTick.value={
          phase:countIn?'count-in':'recording',beat:beat+1,measure:countIn?null:bar+1,
          startMs:performance.now()+1000*(time-Tone.immediate()),msPerBeat
        };
        if(recording&&editor==='notes')studioTransportPass.value=Math.floor(recordedBeat/rangeBeats);
      },time);
    },'4n',0);
    capturePlaying.value=true;
    captureRecording.value=recording;
    if(recording&&editor==='notes')armStudioCapture();
    captureCountingIn.value=countInBeats>0;
    captureFeedback.value=recording
      ?`Recording draft, measures ${first+1}–${last+1}.`
      :`Playing measures ${first+1}–${last+1} without recording.`;
    if(!captureLoopEnabled.value){
      const totalBeats=countInBeats+(last-first+1)*project.value.beats;
      const endTicks=beatOffsetTicks(totalBeats,transport.PPQ);
      transport.scheduleOnce(time=>{
        Tone.getDraw().schedule(()=>{
          if(session!==captureSession||!capturePlaying.value)return;
          // Preserve notes held across the final beat of a one-shot take.
          if(recording)for(const id of [...heldCaptureKeys.keys()])
            releaseCapturePianoKey({pointerId:id,type:'transport-end'} as PointerEvent);
          stopPlayback();
          captureFeedback.value=recording?'Recording finished · review the draft take.':'Playback finished.';
        },time);
      },endTicks);
    }
    transport.start();
    return playbackTranspose;
  }catch(error){
    if(session!==captureSession||active.value!==editor)return;
    stopPlayback();captureFeedback.value=`Could not start playback: ${String(error)}`;
  }
}
// Microphone audio is local to the browser; no audio is uploaded.
const captureInputSource=ref<'instrument'|'microphone'|'midi'>('instrument');
const midiCaptureStarting=ref(false);
let midiCaptureGeneration=0;
function cancelPendingMidiCapture(){midiCaptureGeneration++;midiCaptureStarting.value=false;}
function midiEditorVisible(){return !homeOpen.value&&!performanceMode.value&&active.value==='notes';}
const midiCaptureHeld=new Map<string,{pitch:number;startBeat:number;velocity:number}>();
const midiPedals=new Map<number,number>();
const midiPedalEvents=ref<MidiPedalTransition[]>([]);
const pianoRecordMonitor=createPianoRecordMonitor();
const SCREEN_PEDAL_CHANNEL=16;
const pianoRecordPedalDown=ref(false);
const pianoRecordSplit=ref(false);
const useExpressivePiano=ref(true);
const pianoRecordSurface=ref<{cancelGestures:()=>void}|null>(null);
const showExpressivePiano=computed(()=>captureInputSource.value==='instrument'&&capturePianoPart.value&&captureShowsKeys.value&&useExpressivePiano.value);
const recordingPianoChords=computed(()=>showExpressivePiano.value?pianoChordPalette(project.value,capturePlaying.value?captureFirst.value:selectedBar.value):[]);
const recordingPianoChord=computed(()=>showExpressivePiano.value?smartHarmonyAt(project.value,smartRecordBar.value,smartRecordBeat.value)?.symbol:undefined);
function recordScreenPianoPedal(down:boolean,at:number){
 pianoRecordPedalDown.value=down;pianoRecordMonitor.pedal(down);
 if(captureRecording.value&&showExpressivePiano.value)recordMidiPedal(captureElapsedBeats(at),SCREEN_PEDAL_CHANNEL,down);
}
function screenPianoAttack(attack:RecordSurfaceAttack){
 if(typeof smartAllowsSounding==='function'&&!smartAllowsSounding(attack.pitch))return;
 const at=attack.at<=performance.now()?attack.at:undefined;
 const beat=captureRecording.value?captureElapsedBeats(at):-1;
 if(beat>=0&&pianoRecordPedalDown.value)recordMidiPedal(beat,SCREEN_PEDAL_CHANNEL,true);
 expressiveRecordAttack({...attack,pitch:attack.pitch+(project.value.transposeSemitones??0)});
}
const midiRhythmName=ref('');
function saveMidiRhythm(){
 if(capturePlaying.value||!instrumentCaptureRangeMatches.value)return;
 try{const beats=project.value.beats;const attacks=new Map<number,number>();
 const takeBeats=(captureLast.value-captureFirst.value+1)*beats;
 for(const e of instrumentCaptureEvents.value){const local=e.startBeat%takeBeats;if(local>=beats)continue;const at=Math.min(beats-.25,Math.round(local*4)/4);attacks.set(at,Math.max(attacks.get(at)??0,e.velocity??85));}
 const starts=[...attacks.keys()].sort((a,b)=>a-b);const slots=starts.map((beat,i)=>({beat,duration:Math.min(1,(starts[i+1]??beats)-beat),accent:(attacks.get(beat)??0)>=90}));
 customRhythms.value=saveCustomRhythm(midiRhythmName.value,beats,slots);captureFeedback.value='Saved first recorded measure as a custom rhythm.';
 }catch(e){captureFeedback.value=String(e);}
}
const midiCapturePattern=ref<'off'|RhythmPreset>('off');
const midiCaptureStrength=ref(100);
const midiCaptureMatch=ref('');
const midiStepEntry=ref(false);
let midiStepTimer:ReturnType<typeof setTimeout>|undefined;
let midiStepPitches=new Set<number>();
async function enableEditorMidi(){await enableMidi();if(!midiInputId.value)captureFeedback.value=midiStatus.value+' — connect a MIDI input.';}
function analyseMidiCapture(){
 const beats=project.value.beats;
 const attacks=[...new Set(instrumentCaptureEvents.value.map(e=>Math.round((e.startBeat%beats)*16)/16))];
 if(!attacks.length)return;
 const candidates=RHYTHM_PRESETS.map(p=>{
  const slots=rhythmSlots(p.id==='style'?orchestraStyleRhythmForMeasure(project.value,captureFirst.value-1):p.id,beats,noteInst.value,project.value.profile);
  const distance=attacks.reduce((sum,a)=>sum+Math.min(...slots.map(s=>Math.abs(s.beat-a))),0)/attacks.length;
  const missing=slots.reduce((sum,s)=>sum+Math.min(...attacks.map(a=>Math.abs(s.beat-a))),0)/slots.length;
  return {label:p.label,score:distance+missing};
 }).sort((a,b)=>a.score-b.score);
 const groups=new Map<number,number[]>();
 for(const e of instrumentCaptureEvents.value){const at=Math.round(e.startBeat*8)/8;const pitches=groups.get(at)??[];pitches.push(e.pitch);groups.set(at,pitches);}
 const chords=[...groups.values()].filter(p=>new Set(p).size>1).length/groups.size;
 const pitches=instrumentCaptureEvents.value.map(e=>e.pitch);
 const low=pitches.filter(p=>p<48).length/pitches.length;
 const role=chords>=.5?'chords':low>=.8?'bass':'melody';
 midiCaptureMatch.value='Closest rhythm templates: '+candidates.slice(0,3).map(p=>p.label).join(' / ')+' · Possible role: '+role+' (register/polyphony heuristic; review in context). Current role: '+effectiveRole(noteInst.value,captureFirst.value)+'.';
}
function finishMidiCapture(){
 if(captureRecording.value&&Tone){
  const end=captureElapsedBeats();
  for(const held of midiCaptureHeld.values())recordInstrumentCapture({...held,durationBeats:Math.max(.001,end-held.startBeat)});
  for(const channel of midiPedals.keys())recordMidiPedal(end,channel,false);
 }
 midiCaptureHeld.clear();midiPedals.clear();
}
function recordMidiPedal(beat:number,channel:number,down:boolean){
 if(beat<0||midiPedals.has(channel)===down)return;
 midiPedalEvents.value.push({beat,channel,down});
 if(down)midiPedals.set(channel,beat);else midiPedals.delete(channel);
}
function cancelMidiStep(){clearTimeout(midiStepTimer);midiStepTimer=undefined;midiStepPitches.clear();}
const removeEditorMidi=subscribeMidi(e=>{
 if(e.kind==='reset'){
  if(midiCaptureStarting.value)cancelPendingMidiCapture();
  if(captureRecording.value&&captureInputSource.value==='midi'){
   stopPlayback();captureFeedback.value='MIDI input changed. Recording stopped; review the captured draft.';
  }
  cancelMidiStep();return;
 }
 if(!midiEditorVisible())return;
 const key=e.channel+':'+e.pitch;
 if(noteEditorTab.value==='capture'&&captureInputSource.value==='midi'&&captureRecording.value&&Tone){
  const beat=captureElapsedBeats(e.time);
  if(e.kind==='pedal'){recordMidiPedal(beat,e.channel,e.velocity>=64);return;}
  const held=midiCaptureHeld.get(key);
  if(e.kind==='on'){
   const pitch=e.pitch-(project.value.transposeSemitones??0);
   if(beat<0||pitch<0||pitch>127)return;
   prepareInstrumentCapture(beat);
   // Close a retriggered same-channel key before assigning the new attack.
   if(held)recordInstrumentCapture({...held,durationBeats:Math.max(.001,beat-held.startBeat)});
   midiCaptureHeld.set(key,{pitch,startBeat:beat,velocity:e.velocity});
  }else if(e.kind==='off'&&held){
   midiCaptureHeld.delete(key);
   recordInstrumentCapture({...held,durationBeats:Math.max(.001,beat-held.startBeat)});
   captureFeedback.value='Recorded MIDI '+midiName(held.pitch)+' · review before applying.';
  }
 }else if(midiStepEntry.value&&noteEditorTab.value==='notes'&&!capturePlaying.value&&!playing.value&&!noteLoopPlaying.value&&!quickDraft.value){
  if(e.kind!=='on')return;
  const pitch=e.pitch-(project.value.transposeSemitones??0);
  const [lo,hi]=noteCtx.value.range;
  if(pitch<lo||pitch>hi)return;
  midiStepPitches.add(pitch);
  if(midiStepTimer!==undefined)return;
  const bar=selectedBar.value,inst=noteInst.value,beat=Math.max(0,Math.min(project.value.beats-.25,quickBeat.value-1));
  midiStepTimer=setTimeout(()=>{
   midiStepTimer=undefined;
   const pitches=[...midiStepPitches];midiStepPitches.clear();
   if(!midiStepEntry.value||!midiEditorVisible()||noteEditorTab.value!=='notes'||bar!==selectedBar.value||inst!==noteInst.value||
      capturePlaying.value||playing.value||noteLoopPlaying.value||quickDraft.value)return;
   const preset=effectiveNoteRhythmPreset();
   const target=preset==='off'?beat:nearestRhythmSlot(beat,preset,project.value.beats,inst,project.value.profile,.5)?.beat??beat;
   for(const p of pitches)if(noteAt(p,target)<0)toggleNote(p,beat,false);
  },85);
 }
});
onBeforeUnmount(()=>{removeEditorMidi();cancelMidiStep();});


// Never infer where recording cues are audible from the browser's audio-device list.
const microphoneHeadphones=ref(false);
const microphoneBacking=ref(true);
const microphoneMetronome=ref(true);
const microphoneOutputLocked=computed(()=>capturePlaying.value||microphoneStarting.value||microphoneListening.value);
function toggleMicrophoneHeadphones(){
 if(!microphoneOutputLocked.value)microphoneHeadphones.value=!microphoneHeadphones.value;
}
const microphoneStatus=ref('');
const microphoneEstimate=ref<ReturnType<typeof detectMonophonicPitch>>(null);
// 0 = reject quiet signals, 100 = accept very quiet signals (and potentially more noise).
const microphoneSensitivity=ref(70);
const microphoneInputDb=ref<number|null>(null);
const microphoneMonitoring=ref(false);
const microphoneListening=ref(false);
const microphoneStarting=ref(false);
const microphoneSessionShift=ref<number|null>(null);
const microphoneThresholdDb=computed(()=>-30-microphoneSensitivity.value*0.5);
const microphoneScoreShift=computed(()=>(project.value.transposeSemitones??0)+captureTranspose.value);
const microphoneDisplayShift=computed(()=>microphoneSessionShift.value??microphoneScoreShift.value);
const captureReferenceHz=computed(()=>captureIsGuitar.value?tuningReferenceFor(project.value,noteInst.value):440);
let microphoneStream:MediaStream|null=null;
let microphoneContext:AudioContext|null=null;
let microphoneSource:MediaStreamAudioSourceNode|null=null;
let microphoneAnalyser:AnalyserNode|null=null;
let microphoneSilentSink:GainNode|null=null;
let microphoneFrame=0;
let microphoneSignalActive=false;
function microphoneSoundingRange(inst:string,_shift:number):readonly [number,number]|undefined{
 return inst.startsWith('Violin')?[55,103]:undefined;
}
let microphoneGeneration=0;
// Live and stopped takes are projections of the same sampled timeline.
function refreshMicrophoneDraft():void{
 const raw=rawPitchSession.value,s=instrumentCaptureSession.value;
 if(!raw||raw.mode!=='recording'||!s||s.source!=='microphone'||!instrumentCaptureRangeMatches.value)return;
 const length=(s.lastBar-s.firstBar+1)*s.beatsPerMeasure;
 if(length<=0)return;
 const framesByPass=new Map<number,RawPitchFrame[]>();
 let pass=0;
 for(const f of rawPitchFrames.value){
  if(f.beat===null||f.beat<0||!s.loop&&f.beat>=length)continue;
  const p=s.loop?Math.floor(f.beat/length):0;
  const frames=framesByPass.get(p)??[];
  frames.push({...f,beat:f.beat-p*length});framesByPass.set(p,frames);
  pass=Math.max(p,pass);
 }
 const events:InstrumentCaptureEvent[]=[];
 const rawOptions={...pitchProcessing.value,onsetGridBeats:0,durationGridBeats:0};
 for(const [p,frames] of framesByPass){
  if(p<pass-STUDIO_TAKE_LIMIT+1)continue;
  const notes=reprocessPitchFrames(frames,rawOptions,raw.soundingTransposeSemitones,length,microphoneSoundingRange(raw.instrument,raw.soundingTransposeSemitones));
  for(const n of notes)events.push({startBeat:n.startBeat+p*length,durationBeats:n.durationBeats,pitch:n.pitch,...(n.vibrato?{vibrato:true}:{})});
 }
 instrumentCaptureEvents.value=events;
 const passes=partitionStudioEvents(events,length,s.window);
 studioPass.value=pass;
 studioPassEvents.value=passes.get(pass)??[];
 updateInstrumentCaptureDraft();
}
function stopMicrophoneCapture(){
 const wasRecording=microphoneListening.value&&!microphoneMonitoring.value&&captureRecording.value;
 microphoneGeneration++;
 if(microphoneFrame)cancelAnimationFrame(microphoneFrame);
 microphoneFrame=0;
 if(wasRecording)refreshMicrophoneDraft();
 microphoneSignalActive=false;microphoneEstimate.value=null;
 microphoneInputDb.value=null;microphoneMonitoring.value=false;microphoneListening.value=false;
 microphoneStarting.value=false;
 microphoneSessionShift.value=null;
 microphoneStatus.value='';
 // The microphone uses the same Tone.js AudioContext as playback. Disconnect
 // only input nodes: closing it here would also disable arrangement playback.
 microphoneSource?.disconnect();microphoneSource=null;
 microphoneAnalyser?.disconnect();microphoneAnalyser=null;
 microphoneSilentSink?.disconnect();microphoneSilentSink=null;
 microphoneStream?.getTracks().forEach(track=>track.stop());microphoneStream=null;
 microphoneContext=null;
 if(wasRecording&&rawPitchSession.value?.mode==='recording'&&rawPitchFrames.value.length){
  originalMicrophoneTake.value=melodyCaptureTaps.value.map(t=>({...t}));
  reprocessPitchTake();
 }
}
async function recordFromMicrophone(monitorOnly=false){
 if(capturePlaying.value||microphoneStarting.value){stopPlayback();return;}
 if(microphoneMonitoring.value&&monitorOnly){stopMicrophoneCapture();return;}
 // Also cancel pending audio startup before requesting another microphone stream.
 stopPlayback();
 if(!navigator.mediaDevices?.getUserMedia){microphoneStatus.value='Microphone capture requires HTTPS and a browser with media device support.';return;}
 // Unlock output on the original user gesture, before the microphone permission
 // dialog can consume activation. Keep its rejection handled during that dialog.
 const audioReady=startAudioFromGesture().then(tone=>({tone,error:null as unknown}),error=>({tone:null,error}));
 let generation=++microphoneGeneration;
 microphoneStarting.value=true;
 microphoneStatus.value='Requesting microphone permission…';
 let acquiredStream:MediaStream|null=null;
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
  acquiredStream=stream;
  if(generation!==microphoneGeneration){stream.getTracks().forEach(t=>t.stop());return;}
  // Freeze the recording key and range before waiting for audio startup.
  // Capture settings are not allowed to drift during a permission/unlock dialog.
  // Frame-level sensitivity/tempo/latency still track live adjustments.
  const sessionSettings={
   mode:monitorOnly?'test' as const:'recording' as const,
   instrument:noteInst.value,tempoBpm:project.value.bpm,beatsPerMeasure:project.value.beats,
   referenceA4Hz:captureReferenceHz.value,
   measures:{from:captureFirst.value+1,to:captureLast.value+1},
   sensitivityPercent:microphoneSensitivity.value,
   recordingTransposeSemitones:captureTranspose.value,
   songTransposeSemitones:project.value.transposeSemitones??0,
   recordingSpeed:captureSpeed.value,latencyCorrectionMs:captureLatency.value,
   countInBeats:!monitorOnly&&captureCountIn.value?project.value.beats:0
  };
  let scoreShift=microphoneScoreShift.value;
  const unlocked=await audioReady;
  if(!unlocked.tone)throw unlocked.error;
  Tone=unlocked.tone;
  if(generation!==microphoneGeneration){stream.getTracks().forEach(t=>t.stop());return;}
  if(!monitorOnly){
   const starting=startCaptureTransport(true,scoreShift);
   // Transport startup deliberately stops the previous session synchronously.
   generation=microphoneGeneration;
   microphoneStarting.value=true;
   const transpose=await starting;
   if(generation!==microphoneGeneration||!captureRecording.value||transpose===undefined){
    stream.getTracks().forEach(t=>t.stop());
    if(generation===microphoneGeneration){microphoneStarting.value=false;microphoneStatus.value='';}
    return;
   }
   scoreShift=transpose;
  }
  const activeGeneration=generation=++microphoneGeneration;
  const context=Tone.getContext().rawContext as AudioContext;
  microphoneStream=stream;microphoneContext=context;
  if(context.state==='suspended')await context.resume();
  if(context.state!=='running')throw Error('Audio output is '+context.state+'; use Test sound to check the browser audio engine.');
  if(activeGeneration!==microphoneGeneration){stream.getTracks().forEach(track=>track.stop());return;}
  microphoneStarting.value=false;
  microphoneMonitoring.value=monitorOnly;
  microphoneListening.value=true;
  microphoneSessionShift.value=monitorOnly?null:scoreShift;
  const source=context.createMediaStreamSource(stream);
  const analyser=context.createAnalyser();analyser.fftSize=4096;analyser.smoothingTimeConstant=0;
  // A zero-gain sink keeps the analyser rendering in browsers that suspend
  // unconnected processing graphs, without routing microphone sound to speakers.
  const silentSink=context.createGain();silentSink.gain.value=0;
  source.connect(analyser);analyser.connect(silentSink);silentSink.connect(context.destination);
  microphoneSource=source;microphoneAnalyser=analyser;microphoneSilentSink=silentSink;
  const samples=new Float32Array(analyser.fftSize);
  // Reset only after permission, transport and analyser startup succeeded. The
  // previous trace remains available after a denied or cancelled start.
  rawPitchSession.value={...sessionSettings,sampleRateHz:context.sampleRate,soundingTransposeSemitones:scoreShift};
  rawPitchFrames.value=[];pitchRawRevision.value++;
  pitchPreviewNotes.value=[];pitchPreviewFingerprint.value='';
  originalMicrophoneTake.value=[];
  rawPitchTruncated.value=false;rawPitchCopyStatus.value='';
  const rawStartedAt=context.currentTime;
  let lastRawBucket=-1;
  const transport=Tone.getTransport();
  let previousBeat=-Infinity;
  microphoneStatus.value=monitorOnly?'Microphone test · no notes are recorded. Press Record when ready.':`Play or sing one note at a time. ${captureCountIn.value?'Enter after the count-in.':'Follow the beat guide.'}`;
  const tick=()=>{
   if(activeGeneration!==microphoneGeneration||(!monitorOnly&&!captureRecording.value))return;
   analyser.getFloatTimeDomainData(samples);
   // Whistles are often above 1.2 kHz and quieter than voiced singing.
   // Normalize only sufficiently audible frames; the detector still checks periodicity.
   let energy=0;
   for(const sample of samples)energy+=sample*sample;
   const rms=Math.sqrt(energy/samples.length);
   // A logarithmic meter makes quiet microphone signals visible without playing them through speakers.
   const levelDbfs=rms>0?Math.max(-90,20*Math.log10(rms)):-90;
   microphoneInputDb.value=Math.round(levelDbfs);
   // Sensitivity controls the minimum usable input level, independently of the display meter.
   // -80 dBFS at maximum sensitivity; -30 dBFS at minimum sensitivity.
   const minimumRms=Math.pow(10,microphoneThresholdDb.value/20);
   const gain=rms>=minimumRms*(microphoneSignalActive?0.65:1)?Math.min(128,0.08/rms):0;
   const pitchSamples=new Float32Array(samples.length);
   if(gain)for(let i=0;i<samples.length;i++)pitchSamples[i]=samples[i]*gain;
   const rawEstimate=gain?detectMonophonicPitch(pitchSamples,context.sampleRate,32.7,4200):null;
   const estimate=rawEstimate&&sessionSettings.referenceA4Hz!==440
    ?{...rawEstimate,midi:practiceMidi(rawEstimate.frequency,sessionSettings.referenceA4Hz)}:rawEstimate;
   microphoneSignalActive=!!estimate;
   microphoneEstimate.value=estimate;
   const elapsed=monitorOnly?-1:captureElapsedBeats();
   // Use the active transport and monotonic sample times. A late first
   // callback (permission, throttling or audio startup) is still a valid take.
   if(!monitorOnly&&(transport.state!=='started'||!Number.isFinite(elapsed)||
      elapsed< -sessionSettings.countInBeats-0.1||elapsed<previousBeat-0.05)){
    microphoneFrame=requestAnimationFrame(tick);return;
   }
   previousBeat=elapsed;
   const timeSeconds=Math.max(0,context.currentTime-rawStartedAt);
   const rawBucket=Math.floor((timeSeconds+1e-7)/rawPitchFrameInterval);
   if(rawBucket>lastRawBucket){
    lastRawBucket=rawBucket;
    if(rawPitchFrames.value.length<rawPitchFrameLimit){
     rawPitchFrames.value.push({
      timeSeconds:Number(timeSeconds.toFixed(6)),beat:monitorOnly?null:Number(elapsed.toFixed(6)),
      frequencyHz:estimate?.frequency??null,midi:estimate?.midi??null,clarity:estimate?.clarity??null,
      levelDbfs,sensitivityPercent:microphoneSensitivity.value,
      tempoBpm:project.value.bpm,latencyCorrectionMs:captureLatency.value
     });
     if(!monitorOnly&&elapsed>=0&&rawBucket%4===0)refreshMicrophoneDraft();
    }else{
     rawPitchTruncated.value=true;
     if(!monitorOnly){
      stopPlayback();
      captureFeedback.value='Microphone take reached the recording limit. This take is ready to review; start a new take to continue.';
      return;
     }
    }
   }
   microphoneFrame=requestAnimationFrame(tick);
  };
  microphoneFrame=requestAnimationFrame(tick);
 }catch(error){
  acquiredStream?.getTracks().forEach(track=>track.stop());
  if(generation!==microphoneGeneration)return;
  stopMicrophoneCapture();
  if(!monitorOnly&&capturePlaying.value)stopPlayback();
  microphoneStatus.value='Microphone unavailable: '+String(error);
 }
}
// A hidden tuner must never leave microphone monitoring running.
watch(captureInputSource,()=>stopPlayback());
watch(noteEditorTab,tab=>{if(tab!=='capture')stopPlayback();});
const captureFullscreen=ref(false);
const captureFocusButton=ref<HTMLButtonElement|null>(null);
let compactCaptureLayout:CaptureInputLayout|undefined;
const expressiveRecordSurface=ref<{cancelGestures:()=>void;finishGestures?:()=>void}|null>(null);
const compactExpressiveRecord=ref(true);
const recordGuitarCompas=ref<RecordGuitarCompas|'off'>('off');
const recordGuitarSetupAltered=ref(false);
function setRecordGuitarSetupAltered(value:boolean){
 recordGuitarSetupAltered.value=value;if(value)recordGuitarCompas.value='off';
}
const captureIsBowedStrings=computed(()=>['Violin','Contrabass'].includes(instrumentFamily(noteInst.value)));
const captureModernKeys=computed(()=>capturePianoPart.value||!!captureBandoneonLayout.value||captureIsBowedStrings.value);
const compactExpressiveAvailable=computed(()=>captureInputSource.value==='instrument'&&(captureIsGuitar.value||captureIsBowedStrings.value)&&captureInputLayout.value==='fingerboard');
const expressiveRecordFamily=computed(()=>{
 if(captureInputSource.value!=='instrument')return undefined;
 if(captureShowsBandoneon.value)return 'Bandoneon' as const;
 if(isMelodicPart(noteInst.value))return 'Melodic' as const;
 if(compactExpressiveAvailable.value&&captureIsBowedStrings.value&&compactExpressiveRecord.value)return 'BowedStrings' as const;
 if((captureFullscreen.value||compactExpressiveRecord.value)&&compactExpressiveAvailable.value)return 'Guitar' as const;
 return undefined;
});
const recordSurfaceHarmony=computed(()=>{
 if(expressiveRecordFamily.value!=='Guitar')return;
 const p=project.value,barIndex=capturePlaying.value?(capturePlayBar.value>=0?capturePlayBar.value:captureFirst.value):selectedBar.value;
 const bar=p.bars[barIndex];
 if(bar)return guitarInputHarmony(bar.chord,p.beats,capturePlaying.value&&capturePlayBar.value>=0?Math.max(0,capturePlayBeat.value):0,
  sectionKey(p,bar.section),p.transposeSemitones??0);
});
const recordingBandoneonChords=computed(()=>expressiveRecordFamily.value==='Bandoneon'?bandoneonChordPalette(project.value,capturePlaying.value?captureFirst.value:selectedBar.value):[]);
const recordingBandoneonChord=computed(()=>expressiveRecordFamily.value==='Bandoneon'?smartHarmonyAt(project.value,smartRecordBar.value,smartRecordBeat.value)?.symbol:undefined);
const recordingBowedChords=computed(()=>expressiveRecordFamily.value==='BowedStrings'?bowedHarmonyPalette(project.value,capturePlaying.value?captureFirst.value:selectedBar.value):[]);
const recordingBowedChord=computed(()=>expressiveRecordFamily.value==='BowedStrings'?smartHarmonyAt(project.value,smartRecordBar.value,smartRecordBeat.value)?.symbol:undefined);
const recordGuitarPalette=computed(()=>expressiveRecordFamily.value==='Guitar'
 ?guitarChordPalette(project.value,capturePlaying.value?captureFirst.value:selectedBar.value,0):[]);
const recordGuitarSampleHints=shallowRef<GuitarSampleRequest[]>([]);
function setRecordGuitarSampleHints(requests:GuitarSampleRequest[]){
 recordGuitarSampleHints.value=requests;
 if(requests.length&&Tone?.getContext().state==='running'&&audioEngine.value==='samples')
  void prepareGuitarSamplePilot(Tone.getContext().rawContext as AudioContext,import.meta.env.BASE_URL,requests);
}
function warmRecordBowedChords(requests:BowedSampleRequest[]){
 const inst=noteInst.value;
 if(!requests.length||!localBowedFamily(inst)||audioEngine.value!=='samples')return;
 if(Tone?.getContext().state==='running'){
  void prepareLocalBowed(Tone.getContext().rawContext as AudioContext,import.meta.env.BASE_URL,inst,requests);return;
 }
 void startAudioFromGesture().then(tone=>{
  if(noteInst.value!==inst||audioEngine.value!=='samples')return;
  return prepareLocalBowed(tone.getContext().rawContext as AudioContext,import.meta.env.BASE_URL,inst,requests);
 }).catch(()=>{/* A played note can retry audio unlock. */});
}
function expressiveRecordAttack(event:RecordSurfaceAttack){
 if(typeof smartAllowsSounding==='function'&&!smartAllowsSounding(event.pitch))return;
 capturePitch.value=event.pitch-(project.value.transposeSemitones??0);
 captureSelectedString.value=event.stringMidi;
 expressiveRecordInput.attack(event);
}
const expressiveRecordInput=useExpressiveRecordInput({
 beat:at=>captureRecording.value&&captureInputSource.value==='instrument'
  ?captureElapsedBeats(at>0&&at<=performance.now()?at:undefined):-1,
 writePitch:pitch=>pitch-(project.value.transposeSemitones??0),
 prepare:prepareInstrumentCapture,
 record:event=>{
  recordInstrumentCapture(event);
  captureFeedback.value='Recorded '+midiName(event.pitch)+'. Review timing before applying.';
 },
 sound:capturePilotSound,
 error:error=>{captureFeedback.value='Audio preview unavailable: '+String(error);},
});
let recordPianoWarmup:Promise<void>|undefined;
const pianoSampleOwners=new Map<string,string>();
function warmRecordPiano(inst:Instrument){
 if(recordPianoWarmup)return recordPianoWarmup;
 const warm=(async()=>{
  if(audioEngine.value!=='samples')return;
  const tone=await startAudioFromGesture();
  if(noteInst.value!==inst||audioEngine.value!=='samples')return;
  Tone=tone;
  await prepareSamples([inst]);
 })().catch(()=>{/* The next key can still use the fallback. */});
 recordPianoWarmup=warm;
 void warm.finally(()=>{if(recordPianoWarmup===warm)recordPianoWarmup=undefined;});
 return warm;
}
function capturePilotSound(attack:RecordSurfaceAttack){
 const inst=noteInst.value;
 const play=()=>{
  const now=Tone.now();
  if(attack.pianoSurface){
   const sound=()=>{
    const at=Tone.now()+(attack.pianoMonitorDelay??0),sampler=audioEngine.value==='samples'?samplePlayers.get(inst):undefined;
    const frequency=Tone.Frequency(attack.pitch,'midi');
    if(sampler){
     const key=inst+':'+attack.pitch,name=frequency.toNote();
     if(pianoSampleOwners.has(key))sampler.triggerRelease(name,at);
     pianoSampleOwners.set(key,attack.id);
     sampler.triggerAttack(name,at,attack.velocity/127);
     const release=(damped=false)=>{
      if(pianoSampleOwners.get(key)!==attack.id)return;
      pianoSampleOwners.delete(key);
      sampler.triggerRelease(name,damped?Tone.now():Math.max(Tone.now(),at+CAPTURE_MONITOR_TAP_SECONDS));
     };
     return pianoRecordMonitor.attach(attack.id,{release:()=>release(),stop:()=>release(true)});
    }
    const synth=new Tone.Synth({oscillator:{type:'triangle'},envelope:{attack:.008,decay:.19,sustain:.58,release:.23}}).connect(arrangementRoom());
    synth.volume.value=-9+instrumentGainDb(inst);
    synth.triggerAttack(frequency.toFrequency(),at,attack.velocity/127);
    let closed=false;
    const dispose=(damped=false)=>{
     if(closed)return;closed=true;
     synth.triggerRelease(damped?Tone.now():Math.max(Tone.now(),at+CAPTURE_MONITOR_TAP_SECONDS));
     setTimeout(()=>synth.dispose(),damped?265:420);
    };
    return pianoRecordMonitor.attach(attack.id,{release:()=>dispose(),stop:()=>dispose(true)});
   };
   if(audioEngine.value==='samples'&&!samplePlayers.has(inst)){
    return new Promise<void>(resolve=>{
     const timer=setTimeout(resolve,170);
     void warmRecordPiano(inst).then(()=>{clearTimeout(timer);resolve();});
    }).then(()=>inst===noteInst.value&&showExpressivePiano.value?sound():undefined);
   }
   return sound();
  }
  if(attack.melodicSurface)return playMelodicInput(Tone.getContext().rawContext as AudioContext,inst,attack.pitch,attack.velocity,
   arrangementRoom(),tuningReferenceFor(project.value,inst),instrumentGainDb(inst),attack.bowExpression);
  if(attack.bowExpression!==undefined){
   return playBowedInputAudio(Tone.getContext().rawContext as AudioContext,{pitch:attack.pitch,velocity:attack.velocity,technique:attack.technique,
    expression:attack.bowExpression,gestureControlled:attack.bowGestureControlled,tremolo:attack.bowedTremolo?.rateHz,accent:attack.accent,gainDb:instrumentGainDb(inst),
    instrument:inst,stringMidi:attack.stringMidi,referenceHz:tuningReferenceFor(project.value,inst)},now,arrangementRoom(),
    audioEngine.value==='samples'?import.meta.env.BASE_URL:undefined);
  }
  const short=attack.bellowsAttack==='short';
  const event={pitch:attack.pitch,durationSeconds:short?.065:1,velocity:attack.velocity,
   guitarAttack:attack.guitarAttack,guitarStringMidi:attack.stringMidi,guitarFret:attack.guitarFret,guitarCaptureSetup:attack.guitarCaptureSetup,liveMotion:attack.liveMotion,
   guitarTechnique:attack.guitarTechnique,guitarStroke:attack.guitarStroke,guitarRightFinger:attack.guitarRightFinger,
   bellowsAttack:attack.bellowsAttack,bellowsShake:attack.bellowsShake,bellowsQuickRelease:short};
  if(isGuitarPart(inst)&&!attack.liveMotion&&audioEngine.value==='samples')
   void prepareGuitarSamplePilot(Tone.getContext().rawContext as AudioContext,import.meta.env.BASE_URL,[event]);
  const voice=renderModeledPart(inst,event,
   now,attack.staffOverride,undefined,!short,attack.bellowsDirection,attack.bellowsPressure);
  if(!voice)return;
  return {
   release:(damped?:boolean)=>damped?voice.stop():short?undefined:voice.release(Math.max(Tone.now(),now+CAPTURE_MONITOR_TAP_SECONDS)),
   stop:()=>voice.stop(),
   pitch:'setPitch' in voice&&typeof voice.setPitch==='function'?voice.setPitch as (pitch:number)=>void:undefined,
   expression:'setPressure' in voice?(pressure:number)=>voice.setPressure(pressure):undefined,
  };
 };
 if(Tone?.getContext().state==='running')return play();
 return startAudioFromGesture().then(tone=>{
  if(inst!==noteInst.value||!(attack.pianoSurface?showExpressivePiano.value:expressiveRecordFamily.value))return undefined;
  Tone=tone;return play();
 });
}
function setCaptureFullscreen(open:boolean,restoreFocus=true,commitHeld=false){
 if(captureFullscreen.value===open)return;
 if(!open){
  if(commitHeld&&captureRecording.value)expressiveRecordSurface.value?.finishGestures?.();
  expressiveRecordInput.clear(performance.now(),commitHeld&&captureRecording.value);expressiveRecordSurface.value?.cancelGestures();
  pianoRecordSurface.value?.cancelGestures();pianoRecordMonitor.clear();
  if(compactCaptureLayout!==undefined)setCaptureSurface(compactCaptureLayout);
  compactCaptureLayout=undefined;
 }else if(captureInputSource.value==='instrument'&&captureIsGuitar.value){
  compactCaptureLayout=captureInputLayout.value;
  setCaptureSurface('fingerboard');
 }
 captureFullscreen.value=open;
 void nextTick(()=>{
  if(!open&&restoreFocus)captureFocusButton.value?.focus();
 });
}
watch([active,noteEditorTab,homeOpen,performanceMode],([view,tab,home,performance])=>{
 if(view!=='notes'||tab!=='capture'||home||performance)setCaptureFullscreen(false,false);
});
async function openCaptureReviewFromFocus(){
 if(capturePlaying.value||midiCaptureStarting.value||microphoneStarting.value||microphoneListening.value)stopPlayback();
 setCaptureFullscreen(false,false);
 await nextTick();
 showCaptureReview();
}
function toggleCapturePlay(){
  if(capturePlaying.value){stopPlayback();return;}
  void startCaptureTransport(false);
}
async function toggleCaptureRecord(){
  if(captureRecording.value||midiCaptureStarting.value){stopPlayback();return;}
  if(active.value==='notes'&&captureInputSource.value==='microphone'){void recordFromMicrophone();return;}
  if(active.value==='notes'&&captureInputSource.value==='instrument'&&capturePianoPart.value)midiPedalEvents.value=[];
  if(active.value==='notes'&&captureInputSource.value==='midi'){
    if(!midiEditorVisible()||noteEditorTab.value!=='capture')return;
    // Initiate audio unlock in the same user gesture as browser MIDI permission.
    stopPlayback();
    const request=++midiCaptureGeneration, song=localSongId.value, selected=project.value;
    midiCaptureStarting.value=true;
    const audioReady=startAudioFromGesture().then(()=>true,()=>false);
    await enableEditorMidi();
    const audioUnlocked=await audioReady;
    if(request!==midiCaptureGeneration)return;
    midiCaptureStarting.value=false;
    if(!midiEditorVisible()||noteEditorTab.value!=='capture'||captureInputSource.value!=='midi'||song!==localSongId.value||selected!==project.value)return;
    if(!midiInputId.value){captureFeedback.value=midiStatus.value+' · connect a MIDI input.';return;}
    if(!audioUnlocked){captureFeedback.value='Could not start MIDI playback. Check browser audio permissions.';return;}
    midiPedalEvents.value=[];
  }
  void startCaptureTransport(true);
}
function captureTap(pitch?:number,stringMidi?:number){
  if(active.value==='notes'&&captureRecording.value&&captureInputSource.value==='microphone')return;
  if(!captureRecording.value){captureFeedback.value='Press Record to capture a take.';return;}
  try{
    const elapsed=Tone.getTransport().seconds;
    const countInSeconds=(captureRecording.value&&captureCountIn.value?project.value.beats:0)*60/(project.value.bpm*captureSpeed.value);
    if(elapsed<countInSeconds){captureFeedback.value='Count-in: recording begins after the introductory measure.';return;}
    if(captureKind.value==='melody'){
      const startBeat=captureElapsedBeats();
      if(startBeat<0)return;
      const chosenPitch=pitch??capturePitch.value;
      if(typeof smartAllowsSounding==='function'&&!smartAllowsSounding(chosenPitch+(project.value.transposeSemitones??0)))return;
      prepareInstrumentCapture(startBeat);
      recordInstrumentCapture({startBeat,pitch:chosenPitch,...(stringMidi!==undefined?{stringMidi}:{})});
      captureFeedback.value=`Captured ${midiName(chosenPitch)} with a provisional duration. ${captureTaps.value.length} draft notes.`;
      void auditionPitch(chosenPitch,90,0.12);
      return;
    }
    const pos=capturePosition(elapsed-countInSeconds,project.value.bpm*captureSpeed.value,project.value.beats,
      captureFirst.value,captureLast.value,captureGrid(captureFirst.value)||0.25,captureLatency.value);
    const adjusted=capturePosition(elapsed-countInSeconds,project.value.bpm*captureSpeed.value,project.value.beats,captureFirst.value,captureLast.value,captureGrid(pos.bar)||0.25,captureLatency.value);
    captureTaps.value=addCapturedTap(captureTaps.value,adjusted,'rhythm');
    delete captureEditedRhythms.value[pos.bar];
    captureFeedback.value=`Captured measure ${adjusted.bar+1}, beat ${(adjusted.beat+1).toFixed(2)}. ${captureTaps.value.length} draft taps.`;
  }catch(error){captureFeedback.value=`Tap not captured: ${String(error)}`;}
}
function capturePointerTap(event:PointerEvent,pitch?:number){if(!event.isPrimary||event.button!==0)return;captureTap(pitch);}
function captureKeyboardClick(event:MouseEvent,pitch?:number){if(isPlayableKeyActivation(event))captureTap(pitch);}
function ensureCaptureKeySynth(){
 if(!captureKeySynth){
   captureKeySynth=new Tone.PolySynth(Tone.Synth,{envelope:{attack:0.025,decay:0.07,sustain:0.92,release:0.22}}).toDestination();
   captureKeySynth.volume.value=-11;
 }
 return captureKeySynth;
}
/** Touches from one chord share the browser's event clock even if setting
 * up the first audio voice delays processing the next contact. */
function captureKeyEventBeat(event:PointerEvent){
 const time=event.timeStamp;
 // Older WebKit can supply an epoch timestamp; keep transport time in that case.
 return captureElapsedBeats(event.pointerType==='touch'&&Number.isFinite(time)&&time>0&&time<=performance.now()?time:undefined);
}
function startCaptureKeyAudio(touch:HeldCaptureKey,id:number){
 const session=captureSession,part=noteInst.value;
 const play=(tone:typeof Tone)=>{
  if(session!==captureSession||part!==noteInst.value||touch.audioPlayed)return;
  const held=heldCaptureKeys.get(id)===touch;
  if(!held&&(!touch.tapReleased||heldCaptureKeysHasPitch(touch.pitch)))return;
  Tone=tone;
  touch.audioPlayed=true;
  monitorCapturePitch(touch.pitch,touch.bellows,!held,touch.stringMidi);
 };
 if(Tone?.getContext().state==='running')play(Tone);
 else void startAudioFromGesture().then(play).catch(error=>{
  if(session===captureSession&&part===noteInst.value&&!touch.audioPlayed)
   captureFeedback.value='Audio preview unavailable: '+String(error);
 });
}
function capturePianoKey(event:PointerEvent,pitch:number,bellows?:CaptureBellowsKey){
 if(typeof smartAllowsSounding==='function'&&!smartAllowsSounding(pitch+(project.value.transposeSemitones??0)))return;
 captureSelectedString.value=undefined;
  if(captureRecording.value&&captureInputSource.value==='microphone')return;
 if(event.button!==0||heldCaptureKeys.has(event.pointerId))return;
 capturePitch.value=pitch;
 const started=captureRecording.value?captureKeyEventBeat(event):-1;
 if(captureRecording.value&&started<0)return;
 if(started>=0)prepareInstrumentCapture(started);
 const id=event.pointerId,touch:HeldCaptureKey={pitch,started,bellows};
 heldCaptureKeys.set(id,touch);
 updateCaptureHeldDisplay();
 try{(event.currentTarget as HTMLElement).setPointerCapture(id);}catch{/* Released before capture. */}
 // A sounding voice is owned by pitch, not a particular touch. A second
 // pointer holding the same note cannot release it prematurely.
 startCaptureKeyAudio(touch,id);
}
function captureBandoneonWrittenPitch(button:BandoneonButton,direction:BellowsDirection){
 return button[direction]-(project.value.transposeSemitones??0);
}
function captureBandoneonDown(event:PointerEvent,button:BandoneonButton){
 const direction=captureBellowsDirection.value;
 const pitch=captureBandoneonWrittenPitch(button,direction);
 if(!Number.isInteger(pitch)||pitch<0||pitch>127)return;
 capturePianoKey(event,pitch,{id:button.id,staff:button.hand==='right'?1:2,direction});
}
function captureBandoneonTap(event:MouseEvent,button:BandoneonButton){
 if(event.detail!==0)return;
 const direction=captureBellowsDirection.value,staff=button.hand==='right'?1:2;
 const pitch=captureBandoneonWrittenPitch(button,direction);
 if(!Number.isInteger(pitch)||pitch<0||pitch>127)return;
 capturePitch.value=pitch;
 if(captureRecording.value){
  const startBeat=captureElapsedBeats();
  if(startBeat<0)return;
  prepareInstrumentCapture(startBeat);
  recordInstrumentCapture({startBeat,pitch,staffOverride:staff});
 }
 const inst=noteInst.value;
 void startAudioFromGesture().then(tone=>{
  if(noteInst.value!==inst||!captureShowsBandoneon.value)return;
  Tone=tone;
  renderModeledPart(inst,{pitch:button[direction],durationSeconds:.18,velocity:91},Tone.now(),staff,undefined,false,direction);
 }).catch(error=>{captureFeedback.value='Audio preview unavailable: '+String(error);});
}
/** Violin strings are an instrument-specific input surface. One pointer tracks
 * one string, even when another finger is simultaneously touching another. */
function captureViolinFingerDown(event:PointerEvent,pitch:number,stringMidi:number){
 capturePianoKey(event,pitch);
 const held=heldCaptureKeys.get(event.pointerId);
 if(!held)return;
 held.stringMidi=stringMidi;
 captureSelectedString.value=stringMidi;
 if(captureIsGuitar.value)updateCaptureHeldDisplay();
 if(!noteInst.value.startsWith('Violin'))return;
 captureViolinTraces.set(event.pointerId,{
  stringMidi,samples:[{pitch,x:event.clientX,t:event.timeStamp}]
 });
}
function captureViolinFingerMove(event:PointerEvent){
 const trace=captureViolinTraces.get(event.pointerId),held=heldCaptureKeys.get(event.pointerId);
 if(!trace||!held)return;
 const hit=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLButtonElement>('.capture-fingerboard-key[data-string-midi]');
 const sameString=hit&&Number(hit.dataset.stringMidi)===trace.stringMidi&&!hit.disabled;
 const pitch=sameString?Number(hit.dataset.pitch):held.pitch;
 if(!Number.isInteger(pitch))return;
 const last=trace.samples[trace.samples.length-1];
 if(last&&last.pitch===pitch&&Math.abs(last.x-event.clientX)<1&&event.timeStamp-last.t<24)return;
 trace.samples.push({pitch,x:event.clientX,t:event.timeStamp});
 if(trace.samples.length>180)trace.samples.splice(1,trace.samples.length-180);
 if(pitch!==held.pitch){
  const old=held.pitch;
  held.pitch=pitch;
  capturePitch.value=pitch;
  updateCaptureHeldDisplay();
  releaseCaptureMonitorPitch(old);
  if(Tone)monitorCapturePitch(pitch);
 }
}
/** A touch owns successive keyboard attacks until release. */
function capturePianoKeyMove(event:PointerEvent){
 const held=heldCaptureKeys.get(event.pointerId);
 if(!held||held.stringMidi!==undefined)return;
 const key=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLButtonElement>('.capture-piano-key[data-pitch], .tutor-piano-key[data-pitch]');
 if(!key||key.disabled)return;
 const pitch=Number(key.dataset.pitch);if(!Number.isInteger(pitch))return;
 const old=held.pitch;
 if(pitch===old){
  // Pressure-capable pointers can brighten/soften the monitored sound;
  // ordinary capacitive touch may only report a fixed pressure.
  if(event.pressure>0&&event.pressure!==.5&&captureKeySynth)
   captureKeySynth.volume.rampTo(-19+event.pressure*12,.06);
  return;
 }
 const now=captureRecording.value?captureKeyEventBeat(event):-1;
 if(captureRecording.value&&held.started>=0&&now>=held.started){
  recordInstrumentCapture({startBeat:held.started,durationBeats:now-held.started,pitch:old});
  prepareInstrumentCapture(now);
 }
 held.pitch=pitch;held.started=now;capturePitch.value=pitch;
 updateCaptureHeldDisplay();releaseCaptureMonitorPitch(old);
 if(Tone)monitorCapturePitch(pitch);
 captureLastExpression.value='Keyboard sweep · '+midiName(pitch);
}
function releaseCapturePianoKey(event:PointerEvent){
 const held=heldCaptureKeys.get(event.pointerId);
 if(!held)return;
 // Include the release position, not only transient move events.
 if(captureViolinTraces.has(event.pointerId)&&event.type==='pointerup')captureViolinFingerMove(event);
 const trace=captureViolinTraces.get(event.pointerId);
 captureViolinTraces.delete(event.pointerId);
 let writtenPitch=held.pitch;
 let approachSlideFrom:number|undefined,vibrato=false,gesture:TangoGesture|undefined;
 if(trace&&noteInst.value.startsWith('Violin')&&(event.type==='pointerup'||event.type==='transport-end')){
  const result=classifyViolinCapture(trace.samples,captureViolinMode.value);
  if(result.kind==='slide'){
   writtenPitch=result.endPitch;approachSlideFrom=result.startPitch;
   captureLastExpression.value=`Portamento ${midiName(result.startPitch)} → ${midiName(result.endPitch)}`;
  }else if(result.kind==='vibrato'){
   writtenPitch=result.startPitch;vibrato=true;
   captureLastExpression.value='Vibrato · expression marked';
  }else if(result.kind==='sirena'){
   writtenPitch=result.startPitch;
   gesture={kind:'sirena',contour:result.peakPitch!>=result.startPitch?'rise_fall':'fall_rise',
    points:[{at:0,pitch:result.startPitch},{at:0.5,pitch:result.peakPitch!},{at:1,pitch:result.startPitch}]};
   captureLastExpression.value='Tango sirena · return contour marked';
  }else captureLastExpression.value='';
 }
 held.tapReleased=event.type==='pointerup';
 heldCaptureKeys.delete(event.pointerId);
 updateCaptureHeldDisplay();
 releaseCaptureMonitorPitch(held.pitch,event.type!=='pointerup');
 // WebKit may grant touch/pen activation only at release. Retry while that
 // native event is still on the stack; the pending attack is consumed once.
 if(held.tapReleased&&!held.audioPlayed&&event.pointerType&&event.pointerType!=='mouse')
  startCaptureKeyAudio(held,event.pointerId);
 if((event.type!=='pointerup'&&event.type!=='transport-end')||!captureRecording.value||held.started<0)return;
 const start=Math.max(0,held.started);
 const duration=Math.max(0,captureKeyEventBeat(event)-start);
 recordInstrumentCapture({startBeat:start,...(duration>1e-7?{durationBeats:duration}:{}),pitch:writtenPitch,
  ...(held.stringMidi!==undefined?{stringMidi:held.stringMidi}:{}),...(held.bellows?{staffOverride:held.bellows.staff}:{}),
  ...(approachSlideFrom!==undefined?{approachSlideFrom}:{}),...(vibrato?{vibrato:true}:{}),...(gesture?{gesture}:{})});
 captureFeedback.value=`Recorded ${midiName(writtenPitch)}${captureLastExpression.value?' · '+captureLastExpression.value:''}. Review timing before applying.`;
}
function capturePianoKeyClick(event:MouseEvent,pitch:number,stringMidi?:number){
 if(typeof smartAllowsSounding==='function'&&!smartAllowsSounding(pitch+(project.value.transposeSemitones??0)))return;
  if(captureRecording.value&&captureInputSource.value==='microphone')return;
  if(!isPlayableKeyActivation(event))return;
  capturePitch.value=pitch;
  captureSelectedString.value=stringMidi;
  if(captureRecording.value)captureTap(pitch,stringMidi);else void auditionPitch(pitch);
}
function loadCaptureBarToRhythm(){
  const bar=Math.max(captureFirst.value,Math.min(captureLast.value,Math.floor(captureEditBar.value)-1));
  const slots=captureBarRhythm(bar);
  if(!slots.length){captureFeedback.value=`No recorded attacks in measure ${bar+1}.`;return;}
  rhythmPattern.value=validateRhythmPattern(slots,project.value.beats);
  rhythmSelected.value=0;
  captureFeedback.value=`Loaded captured measure ${bar+1} into the rhythm grid. Edit it and save it back to the take.`;
}
function saveRhythmGridToCapture(){
  const bar=Math.max(captureFirst.value,Math.min(captureLast.value,Math.floor(captureEditBar.value)-1));
  try{
    captureEditedRhythms.value={...captureEditedRhythms.value,[bar]:validateRhythmPattern(rhythmPattern.value,project.value.beats)};
    captureFeedback.value=`Saved edited measure ${bar+1} in the draft take. The score is unchanged until Apply.`;
  }catch(error){captureFeedback.value=String(error);}
}
function applyCapturedRhythm(){
  if(capturePlaying.value){captureFeedback.value='Stop recording before applying the take.';return;}
  if(!rhythmTargets.value.length){captureFeedback.value='Select at least one target instrument.';return;}
  const bars=captureBarNumbers.value.filter(b=>captureBarRhythm(b).length);
  if(!bars.length){captureFeedback.value='Record some taps before applying.';return;}
  const protectedCount=bars.reduce((n,b)=>n+rhythmTargets.value.filter(inst=>project.value.protectedBars[`${inst}:${b}`]).length,0);
  if(protectedCount&&!rhythmOverwrite.value){captureFeedback.value=`Skipped protected measures unless Overwrite protected is enabled (${protectedCount} affected).`;}
  if(protectedCount&&rhythmOverwrite.value&&!window.confirm(`Overwrite ${protectedCount} protected instrument-measures with the recorded rhythm?`))return;
  if(!window.confirm(`Apply the captured rhythm to ${rhythmTargets.value.length} instruments across ${bars.length} recorded measures? Existing notes in unprotected measures will be retimed.`))return;
  try{
    let next=project.value,source=sourceScore.value,updated=0,skipped=0;
    for(const b of bars){
      const result=applyRhythmPattern(next,source,{instruments:rhythmTargets.value,measures:[b],
        slots:captureBarRhythm(b),mode:rhythmMode.value,overwriteProtected:rhythmOverwrite.value});
      next=result.project;source=next.generatedScore??source;updated+=result.updated;skipped+=result.skippedProtected+result.skippedEmpty;
    }
    project.value=next;
    captureFeedback.value=`Applied recorded rhythm to ${updated} instrument-measures; skipped ${skipped}. Draft retained for further editing.`;
    message.value=captureFeedback.value;
  }catch(error){captureFeedback.value=`Could not apply take: ${String(error)}`;}
}
// Vocal phrases are measure ranges, shared with the existing recording loop.
// Gaps of a full measure and section boundaries suggest phrase endings; the
// user can still change the Start/End range manually.
const vocalCapturePhrases=computed(()=>{
 const voice=projectInstruments(project.value).find(i=>i.startsWith('Voice'));
 return voice?vocalPhrases(score.value[voice]??[],project.value.beats,project.value.bars.map(b=>b.section)):[];
});
const vocalPhraseSelection=ref('');
function selectVocalCapturePhrase(value:string){
 vocalPhraseSelection.value=value;
 const phrase=vocalCapturePhrases.value[Number(value)];
 if(!phrase||capturePlaying.value)return;
 noteLoopFrom.value=phrase.start;noteLoopTo.value=phrase.end;
 syncVisibleMeasureSelection();
  captureFeedback.value='Vocal phrase selected. Record a take, then review lyric alignment before applying.';
}
const vocalAlignmentEnabled=ref(true);
const vocalAlignmentSource=computed(()=>{
 const voice=projectInstruments(project.value).find(i=>i.startsWith('Voice'));
 return voice?(score.value[voice]??[]).filter(n=>n.lyric&&n.start>=captureFirst.value*project.value.beats&&n.start<(captureLast.value+1)*project.value.beats).sort((a,b)=>a.start-b.start):[];
});
const vocalCapturedNotes=computed(()=>captureBarNumbers.value.flatMap(b=>capturedMelodyForBar(b).map(t=>({bar:b,...t}))).sort((a,b)=>(a.bar-b.bar)*project.value.beats+a.beat-b.beat));
// Portable diagnostic take: only musical events and capture settings, never microphone audio.
const captureTakeExport=computed(()=>JSON.stringify({
  format:'tango-arranger-melody-take',version:1,
  instrument:noteInst.value,tempoBpm:project.value.bpm,beatsPerMeasure:project.value.beats,
  measures:{from:captureFirst.value+1,to:captureLast.value+1},
  input:captureInputSource.value,
  sensitivityPercent:captureInputSource.value==='microphone'?microphoneSensitivity.value:null,
  recordingTransposeSemitones:captureInputSource.value==='microphone'?captureTranspose.value:0,
  ...(capturePianoPart.value&&instrumentCaptureRangeMatches.value&&midiPedalEvents.value.length?{pedal:midiPedalEvents.value.map(({beat,down})=>({beat,down}))}:{}),
  notes:vocalCapturedNotes.value.map(n=>({
    measure:n.bar+1,beat:Number((n.beat+1).toFixed(3)),
    pitchMidi:n.pitch,pitchName:midiName(n.pitch),durationBeats:n.duration??null,
    ...(n.velocity!==undefined?{velocity:n.velocity}:{}),
    ...(n.gesture?{gesture:n.gesture}:{}),
    ...(n.approachSlideFrom!==undefined?{approachSlideFrom:n.approachSlideFrom}:{}),
    ...(n.stringMidi!==undefined?{stringMidi:n.stringMidi}:{}),...(n.staffOverride?{staffOverride:n.staffOverride}:{}),...recordedPerformanceFields(n)
  }))
},null,2));
type RawPitchFrame={timeSeconds:number;beat:number|null;frequencyHz:number|null;midi:number|null;clarity:number|null;levelDbfs:number;sensitivityPercent:number;tempoBpm:number;latencyCorrectionMs:number;};
type RawPitchSession={
 mode:'test'|'recording';instrument:Instrument;tempoBpm:number;beatsPerMeasure:number;
 measures:{from:number;to:number};sampleRateHz:number;sensitivityPercent:number;referenceA4Hz?:number;
 recordingTransposeSemitones:number;songTransposeSemitones:number;soundingTransposeSemitones:number;
 recordingSpeed:number;latencyCorrectionMs:number;countInBeats:number;
};
const rawPitchFrameInterval=0.05;
const rawPitchFrameLimit=12000;
const rawPitchFrames=ref<RawPitchFrame[]>([]);
const rawPitchSession=ref<RawPitchSession|null>(null);
const rawPitchTruncated=ref(false);
const rawPitchExport=computed(()=>JSON.stringify({
 format:'tango-arranger-raw-pitch',version:1,
 ...rawPitchSession.value,
 timeOrigin:'microphone-start',beatOrigin:'recording-start; negative during count-in; null in test mode',
 pitchReference:'sounding',frameIntervalSeconds:rawPitchFrameInterval,maximumFrames:rawPitchFrameLimit,
 truncated:rawPitchTruncated.value,
 frames:rawPitchFrames.value
},null,2));
function downloadCaptureJson(json:string,filename:string):void{
 const blob=new Blob([json],{type:'application/json;charset=utf-8'});
 const url=URL.createObjectURL(blob);
 const link=document.createElement('a');
 link.href=url;link.download=filename;link.style.display='none';
 document.body.appendChild(link);
 try{link.click();}finally{link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
function saveRawPitch():void{
 if(microphoneListening.value||microphoneStarting.value||!rawPitchFrames.value.length)return;
 downloadCaptureJson(rawPitchExport.value,'tango-arranger-raw-pitch.json');
 rawPitchCopyStatus.value='Pitch data JSON download started.';
}
function saveCaptureTake():void{
 if(!vocalCapturedNotes.value.length)return;
 downloadCaptureJson(captureTakeExport.value,'tango-arranger-recorded-notes.json');
 captureTakeCopyStatus.value='Recorded notes JSON download started.';
}
const rawPitchCopyStatus=ref('');
const rawPitchJsonOpen=ref(false);
async function copyRawPitch(){
 try{await navigator.clipboard.writeText(rawPitchExport.value);rawPitchCopyStatus.value='Raw pitch timeline copied.';}
 catch{rawPitchCopyStatus.value='Clipboard unavailable. Copy from the expanded JSON below.';}
}

// Reprocessing is a proposal. Raw frames, the original microphone draft, the
// currently edited draft and the score are four distinct layers.
const pitchProcessing=ref<PitchPostprocessOptions>({...DEFAULT_PITCH_POSTPROCESS});
const pitchPreviewNotes=ref<ProcessedPitchNote[]>([]);
const originalMicrophoneTake=ref<HeldCapture[]>([]);
const pitchRawRevision=ref(0);
const pitchPreviewFingerprint=ref('');
const pitchPostprocessStatus=ref('');
const pitchPreviewKey=computed(()=>JSON.stringify({
 revision:pitchRawRevision.value,options:pitchProcessing.value,
 frames:rawPitchFrames.value.length,range:rawPitchSession.value?.measures
}));
const pitchPreviewStale=computed(()=>pitchPreviewFingerprint.value!==pitchPreviewKey.value);
const pitchPreviewRangeMatches=computed(()=>{
 const s=rawPitchSession.value;
 return !!s&&s.mode==='recording'&&s.instrument===noteInst.value&&
  s.measures.from===captureFirst.value+1&&s.measures.to===captureLast.value+1&&
  s.beatsPerMeasure===project.value.beats;
});
const pitchPreviewOverlaps=computed(()=>pitchPreviewNotes.value.some((n,i,all)=>
 i>0&&n.startBeat<all[i-1].startBeat+all[i-1].durationBeats-0.0001));
const pitchPreviewDisplay=computed(()=>pitchPreviewNotes.value.map((n,index)=>{
 const s=rawPitchSession.value;
 const beats=s?.beatsPerMeasure??project.value.beats;
 const measure=(s?.measures.from??captureFirst.value+1)+Math.floor(n.startBeat/beats);
 return {...n,index,measure,beat:Number((1+n.startBeat%beats).toFixed(3))};
}));
function reprocessPitchTake():void{
 const s=rawPitchSession.value;
 if(!s||s.mode!=='recording'||!rawPitchFrames.value.length||microphoneListening.value||microphoneStarting.value)return;
 const total=(s.measures.to-s.measures.from+1)*s.beatsPerMeasure;
 pitchPreviewNotes.value=reprocessPitchFrames(rawPitchFrames.value,pitchProcessing.value,s.soundingTransposeSemitones,total,microphoneSoundingRange(s.instrument,s.soundingTransposeSemitones));
 pitchPreviewFingerprint.value=pitchPreviewKey.value;
 pitchPostprocessStatus.value=pitchPreviewNotes.value.length+
  ' proposed notes from '+rawPitchFrames.value.length+' raw pitch frames. Review before using this version.';
}
function selectRecordedPitchRange():void{
 const s=rawPitchSession.value;
 if(!s||!projectInstruments(project.value).includes(s.instrument)||s.measures.to>project.value.bars.length||
    s.beatsPerMeasure!==project.value.beats){
  pitchPostprocessStatus.value='This recording does not fit the current song roster, length or time signature.';return;
 }
 noteInst.value=s.instrument;noteLoopFrom.value=s.measures.from;noteLoopTo.value=s.measures.to;
 captureInputSource.value='microphone';
 pitchPostprocessStatus.value='Selected the recorded instrument and measure range.';
}
function previewPitchError(messageText:string){pitchPostprocessStatus.value=messageText;}
function editPitchPreviewNote(index:number):void{
 const n=pitchPreviewNotes.value[index],s=rawPitchSession.value;
 if(!n||!s)return;
 const pitchText=window.prompt('Written MIDI pitch (0–127)',String(n.pitch));
 if(pitchText===null)return;
 const pitch=Number(pitchText);
 const startText=window.prompt('Start in beats from recording start (0 is first downbeat)',String(n.startBeat));
 if(startText===null)return;
 const startBeat=Number(startText);
 const durationText=window.prompt('Duration in beats',String(n.durationBeats));
 if(durationText===null)return;
 const durationBeats=Number(durationText);
 const total=(s.measures.to-s.measures.from+1)*s.beatsPerMeasure;
 if(!Number.isInteger(pitch)||pitch<0||pitch>127||!Number.isFinite(startBeat)||
   startBeat<0||startBeat>=total||!Number.isFinite(durationBeats)||durationBeats<=0||
   startBeat+durationBeats>total+0.0001){previewPitchError('Invalid pitch, start or duration; preview unchanged.');return;}
 const updated=[...pitchPreviewNotes.value];
 updated[index]={...n,pitch,startBeat:Number(startBeat.toFixed(6)),durationBeats:Number(durationBeats.toFixed(6))};
 pitchPreviewNotes.value=updated.sort((a,b)=>a.startBeat-b.startBeat);
 previewPitchError('Updated proposed note. Check for overlaps, then audition or use as draft.');
}
function splitPitchPreviewNote(index:number):void{
 const n=pitchPreviewNotes.value[index];
 if(!n)return;
 const text=window.prompt('Split at beat from the recording start (same pitch can be repeated)',String(Number((n.startBeat+n.durationBeats/2).toFixed(3))));
 if(text===null)return;
 const beat=Number(text);
 if(!Number.isFinite(beat)||beat<=n.startBeat+0.06||beat>=n.startBeat+n.durationBeats-0.06){
  previewPitchError('Split must lie inside the note, leaving at least 0.06 beat on both sides.');return;
 }
 const first={...n,durationBeats:Number((beat-n.startBeat).toFixed(6)),vibrato:false};
 const second={...n,startBeat:Number(beat.toFixed(6)),durationBeats:Number((n.startBeat+n.durationBeats-beat).toFixed(6)),vibrato:false};
 pitchPreviewNotes.value=[...pitchPreviewNotes.value.slice(0,index),first,second,...pitchPreviewNotes.value.slice(index+1)];
 previewPitchError('Split one note into two attacks; both pitches remain editable.');
}
function removePitchPreviewNote(index:number):void{
 pitchPreviewNotes.value=pitchPreviewNotes.value.filter((_,i)=>i!==index);
 previewPitchError('Removed one note from the proposal only.');
}
function togglePitchPreviewVibrato(index:number):void{
 pitchPreviewNotes.value=pitchPreviewNotes.value.map((n,i)=>i===index?{...n,vibrato:!n.vibrato}:n);
}
function auditionPitchPreviewNote(n:ProcessedPitchNote):void{
 void auditionDraft([{beat:0,pitch:n.pitch,duration:n.durationBeats,held:true,vibrato:n.vibrato}]);
}
async function auditionPitchPreview():Promise<void>{
 const s=rawPitchSession.value;
 if(!s||capturePlaying.value||pitchPreviewStale.value||!pitchPreviewNotes.value.length)return;
 const p=project.value,inst=noteInst.value,session=noteLoopSession;
 try{
  const readyTone=await startAudioFromGesture();Tone=readyTone;
  if(!editorAuditionCurrent(p,inst,session,'notes')||rawPitchSession.value!==s||capturePlaying.value)return;
  await prepareSamples([inst]);
  if(!editorAuditionCurrent(p,inst,session,'notes')||rawPitchSession.value!==s||capturePlaying.value||pitchPreviewStale.value)return;
  const secondsPerBeat=60/(s.tempoBpm*s.recordingSpeed);
  const origin=Tone.now()+0.08;
  for(const n of pitchPreviewNotes.value){
   const sounding=n.pitch+(project.value.transposeSemitones??0);
   if(sounding<0||sounding>127)continue;
   const duration=Math.max(0.07,n.durationBeats*secondsPerBeat*0.9),time=origin+n.startBeat*secondsPerBeat;
   triggerInstrument(inst,sounding,duration,time,.65);
  }
  pitchPostprocessStatus.value='Auditioning the proposal with its original rests and note positions.';
 }catch(error){previewPitchError('Cannot audition: '+String(error));}
}
function usePitchPreviewAsDraft():void{
 const s=rawPitchSession.value;
 if(!s||capturePlaying.value||microphoneStarting.value||!pitchPreviewRangeMatches.value||
    pitchPreviewStale.value||pitchPreviewOverlaps.value||!pitchPreviewNotes.value.length)return;
 const taps:HeldCapture[]=[];
 const total=(s.measures.to-s.measures.from+1)*s.beatsPerMeasure;
 for(const note of pitchPreviewNotes.value){
  let cursor=note.startBeat,remaining=Math.min(note.durationBeats,total-cursor),first=true;
  while(remaining>0.00001&&cursor<total-0.00001){
   const bar=s.measures.from-1+Math.floor(cursor/s.beatsPerMeasure);
   const beat=Number((cursor%s.beatsPerMeasure).toFixed(6));
   const duration=Math.min(remaining,s.beatsPerMeasure-beat);
   if(duration<=0)break;
   taps.push({bar,beat,pitch:note.pitch,duration:Number(duration.toFixed(6)),
     ...(first&&note.vibrato?{vibrato:true}:{})});
   cursor+=duration;remaining-=duration;first=false;
  }
 }
 melodyCaptureTaps.value=taps;
 captureFeedback.value='Using '+pitchPreviewNotes.value.length+' reprocessed notes as the editable draft. The song score is unchanged until Apply.';
}
function restoreMicrophoneOriginal():void{
 if(!pitchPreviewRangeMatches.value||capturePlaying.value||!originalMicrophoneTake.value.length)return;
 melodyCaptureTaps.value=originalMicrophoneTake.value.map(n=>({...n}));
 captureFeedback.value='Restored the original live microphone draft. The raw pitch timeline and score are unchanged.';
}
async function loadRawPitchJson(event:Event):Promise<void>{
 const input=event.target as HTMLInputElement;
 const file=input.files?.[0];input.value='';
 if(!file||capturePlaying.value||microphoneListening.value||microphoneStarting.value)return;
 try{
  if(file.size>15000000)throw Error('File exceeds the 15 MB safety limit.');
  const data=JSON.parse(await file.text()) as Record<string,unknown>;
  const session=data as unknown as RawPitchSession;
  if(data.format!=='tango-arranger-raw-pitch'||data.version!==1||session.mode!=='recording'||
     !session.measures||!Number.isInteger(session.measures.from)||!Number.isInteger(session.measures.to)||
     session.measures.from<1||session.measures.to<session.measures.from||
     session.measures.to>project.value.bars.length||!projectInstruments(project.value).includes(session.instrument)||
     session.beatsPerMeasure!==project.value.beats||!Number.isFinite(session.tempoBpm)||session.tempoBpm<=0||
     !Number.isFinite(session.recordingSpeed)||session.recordingSpeed<=0||
     !Number.isFinite(session.soundingTransposeSemitones)||!Number.isFinite(session.sampleRateHz)||
     !Array.isArray(data.frames)||data.frames.length>rawPitchFrameLimit)throw Error('Invalid recording or incompatible song, instrument or measure range.');
  const frames=data.frames as RawPitchFrame[];
  if(!frames.every(f=>f&&Number.isFinite(f.timeSeconds)&&
      (f.beat===null||Number.isFinite(f.beat))&&(f.midi===null||Number.isFinite(f.midi))&&
      (f.clarity===null||Number.isFinite(f.clarity))&&Number.isFinite(f.levelDbfs)))
    throw Error('Invalid pitch frames.');
  stopPlayback();
  rawPitchSession.value={mode:session.mode,instrument:session.instrument,tempoBpm:session.tempoBpm,
   beatsPerMeasure:session.beatsPerMeasure,measures:{...session.measures},
   sampleRateHz:session.sampleRateHz,sensitivityPercent:session.sensitivityPercent,
   recordingTransposeSemitones:session.recordingTransposeSemitones,
   songTransposeSemitones:session.songTransposeSemitones,
   soundingTransposeSemitones:session.soundingTransposeSemitones,
   recordingSpeed:session.recordingSpeed,latencyCorrectionMs:session.latencyCorrectionMs,
   countInBeats:session.countInBeats};
  rawPitchFrames.value=frames;rawPitchTruncated.value=data.truncated===true;
  pitchRawRevision.value++;originalMicrophoneTake.value=[];pitchPreviewNotes.value=[];pitchPreviewFingerprint.value='';
  selectRecordedPitchRange();reprocessPitchTake();
  captureFeedback.value='Loaded the raw pitch timeline locally. Review the proposed notes; the current draft and score were not changed.';
 }catch(error){captureFeedback.value='Could not load raw pitch JSON: '+String(error);}
}

const captureTakeCopyStatus=ref('');
async function copyCaptureTake(){
  try{
    await navigator.clipboard.writeText(captureTakeExport.value);
    captureTakeCopyStatus.value='Copied note data. Paste it into ChatGPT for analysis.';
  }catch{
    captureTakeCopyStatus.value='Clipboard unavailable. Select and copy the JSON text below.';
  }
}

function takePedalSpans(){
 const s=instrumentCaptureSession.value;
 if(!s||!instrumentCaptureRangeMatches.value||instrumentFamily(s.instrument)!=='Piano'||s.source==='microphone')return [];
 if(studioSelectedTake.value)return studioSelectedTake.value.pedal;
 return capturedPedalSpans(midiPedalEvents.value,(s.lastBar-s.firstBar+1)*s.beatsPerMeasure,s.loop,true,studioPass.value)
  .flatMap(p=>{const start=Math.max(p.start,s.window.from),end=Math.min(p.end,s.window.to);return end>start?[{start,end}]:[];});
}
async function auditionDraft(notes:Array<CapturedMelodyNote&{startBeat?:number}>,takeOffset?:number){
 if(capturePlaying.value||microphoneStarting.value||!notes.length)return;
 const tracked=takeOffset!==undefined;
 if(tracked){stopPlayback();captureAuditioning.value=true;}
 else if(captureAuditioning.value)stopPlayback();
 const p=project.value,inst=noteInst.value,session=noteLoopSession,editor=active.value;
 try{
  Tone=await startAudioFromGesture();
  if(!editorAuditionCurrent(p,inst,session,editor)||capturePlaying.value)return;
  await prepareSamples([inst]);
  if(!editorAuditionCurrent(p,inst,session,editor)||capturePlaying.value)return;
  const origin=Tone.now()+0.05;
  const baseBeat=captureFirst.value*p.beats+(takeOffset??0),points=tempoAutomationPoints(p);
  const seconds=(start:number,end:number)=>scoreClockSeconds(points,p.bpm,baseBeat+start,baseBeat+end,captureSpeed.value);
  const auditionStart=performance.now()+50;
  let nextBeat=0,finishAfter=0;
  const bowed=notes.every(n=>n.bowExpression!==undefined)&&notes.some(n=>n.xmlTieContinuation)&&notes.every(n=>n.startBeat!==undefined);
  let pianoPedaled=false;
  let auditionNotes=bowed?tiedPlaybackNotes(notes.map(n=>({...n,start:n.startBeat!,gate:1})),inst)
   .map(n=>({...n,beat:n.start,startBeat:n.start,held:true})):notes;
  if(takeOffset!==undefined&&capturePianoPart.value&&notes.every(n=>n.startBeat!==undefined)){
   const spans=takePedalSpans().filter(s=>s.end>takeOffset).map(s=>({start:Math.max(0,s.start-takeOffset),end:s.end-takeOffset}));
   if(spans.length){
    pianoPedaled=true;
    const authored=notes.map(n=>({...n,start:n.startBeat!,gate:1}));
    const pedal=assignCapturedPedal(authored,spans);
    const piano=pianoPlaybackNotes(authored.map((n,i)=>{
     const p=pedal.get(i);return p?{...n,pianoPedalOffset:p.offset,pianoPedalBeats:p.beats}:n;
    }));
    auditionNotes=piano.map(n=>({...n,startBeat:n.start,beat:n.start,duration:noteSoundingDuration(n),held:true}));
   }
  }
  for(const n of auditionNotes){
   const pitch=Math.max(0,Math.min(127,n.pitch+(project.value.transposeSemitones??0)));
   const startBeat=n.startBeat??nextBeat,duration=seconds(startBeat,startBeat+n.duration);
   const sounding=Math.max(0.01,duration*(pianoPedaled||validBellowsPressureCurve(n.bellowsPressureCurve)?1:0.9)),offset=seconds(0,startBeat);
   const sound=(time:number)=>{
    if(inst.startsWith('Voice')&&(n.bowExpression!==undefined||n.gesture||n.vibrato)){
     const transpose=project.value.transposeSemitones??0;
     const gesture=n.gesture?transposeTangoGesture(n.gesture,transpose):undefined;
     playVoiceGuide(Tone.getContext().rawContext as AudioContext,inst,{pitch,velocity:n.velocity??84,durationSeconds:duration,gesture},time,
      {destination:arrangementRoom(),gainDb:instrumentGainDb(inst),referenceHz:tuningReferenceFor(p,inst),
       expression:n.bowExpression,expressionCurve:n.bowExpressionCurve,vibrato:n.vibrato===true,
       vibratoStart:n.bowVibratoStart,vibratoRateCurve:n.bowVibratoRateCurve});
    }else if(n.bowExpression!==undefined){
     const transpose=project.value.transposeSemitones??0;
     playBowedInputAudio(Tone.getContext().rawContext as AudioContext,{pitch,velocity:n.velocity??84,durationSeconds:duration,technique:n.technique,
      expression:n.bowExpression,curve:n.bowExpressionCurve,tremolo:n.bowedTremolo?.rateHz,tremoloRateCurve:n.bowedTremolo?.mode==='measured'?undefined:n.bowedTremolo?.rateCurve,vibrato:n.vibrato,vibratoStart:n.bowVibratoStart,vibratoRateCurve:n.bowVibratoRateCurve,accent:n.accent,
      gesture:n.gesture?{...n.gesture,points:n.gesture.points.map(point=>({...point,pitch:point.pitch+transpose}))}:undefined,
      approachFrom:n.approachSlideFrom===undefined?undefined:n.approachSlideFrom+transpose,gainDb:instrumentGainDb(inst),
      instrument:inst,stringMidi:n.stringMidi,referenceHz:tuningReferenceFor(p,inst)},time,arrangementRoom(),
      audioEngine.value==='samples'?BOWED_SAMPLE_BASE:undefined);
    }else if(isGuitarPart(inst)||inst.startsWith('Bandoneon'))renderModeledPart(inst,{
     pitch,durationSeconds:sounding,velocity:n.velocity??89,guitarAttack:n.guitarAttack,
     guitarStringMidi:n.stringMidi,guitarFret:n.guitarFret,guitarCaptureSetup:n.guitarCaptureSetup,guitarTechnique:n.guitarTechnique,
     guitarStroke:n.guitarStroke,guitarRightFinger:n.guitarRightFinger,
     gesture:n.gesture?{...n.gesture,points:n.gesture.points.map(pt=>({...pt,pitch:pt.pitch+(p.transposeSemitones??0)}))}:undefined,bellowsAttack:n.bellowsAttack,bellowsShake:n.bellowsShake,bellowsPressureCurve:n.bellowsPressureCurve},
     time,n.staffOverride,undefined,false,n.bellowsDirection,n.bellowsPressure);
    else triggerInstrument(inst,pitch,sounding,time,(n.velocity??89)/127);
   };
   if(tracked)scheduleCaptureAudition(()=>{
    if(!editorAuditionCurrent(p,inst,session,editor)||!captureAuditioning.value)return;
    try{sound(Tone.immediate());}
    catch(error){stopPlayback();captureFeedback.value='Playback unavailable: '+String(error);}
   },auditionStart+offset*1000-performance.now());
   else sound(origin+offset);
   finishAfter=Math.max(finishAfter,offset+duration);
   nextBeat=startBeat+n.duration;
  }
  if(tracked)scheduleCaptureAudition(clearCaptureAudition,auditionStart+(finishAfter+.12)*1000-performance.now());
 }
 catch(e){
  if(tracked&&editorAuditionCurrent(p,inst,session,editor))stopPlayback();
  captureFeedback.value='Playback unavailable: '+String(e);
 }
}
function playDraftMeasure(bar:number){void auditionDraft(capturedMelodyForBar(bar).map(n=>({...n,startBeat:n.beat})),(bar-captureFirst.value)*project.value.beats);}
function playDraftAll(){
 const notes=captureBarNumbers.value.flatMap(bar=>capturedMelodyForBar(bar)
  .map(n=>({...n,startBeat:(bar-captureFirst.value)*project.value.beats+n.beat})));
 void auditionDraft(notes,0);
}
const captureReviewDetails=ref<HTMLDetailsElement|null>(null);
const captureReviewOpen=ref(false);
const captureReviewTiming=ref<CaptureTakeTiming>('draft');
function showCaptureReview():void{
 if(capturePlaying.value)return;
 captureReviewOpen.value=true;
 void nextTick(()=>{
  const details=captureReviewDetails.value;
  if(!details)return;
  details.open=true;
  details.querySelector('summary')?.focus({preventScroll:true});
  details.scrollIntoView({block:'nearest'});
 });
}
const captureReviewSource=computed(()=>{
 const session=instrumentCaptureSession.value;
 if(session&&instrumentCaptureRangeMatches.value&&studioPassEvents.value.length)return {
  session:{...session,loop:false},events:studioPassEvents.value,base:instrumentCaptureBase.value,
 };
 // Imported microphone analysis has no live note events. The original pitch
 // frames remain the source, with timing grids disabled while detecting notes.
 const pitchSession=rawPitchSession.value;
 if(!pitchSession||!pitchPreviewRangeMatches.value||!rawPitchFrames.value.length||microphoneListening.value||microphoneStarting.value)return null;
 const total=(captureLast.value-captureFirst.value+1)*project.value.beats;
 const events=reprocessPitchFrames(rawPitchFrames.value,{...pitchProcessing.value,onsetGridBeats:0,durationGridBeats:0},pitchSession.soundingTransposeSemitones,total,microphoneSoundingRange(pitchSession.instrument,pitchSession.soundingTransposeSemitones));
 return {session:{source:'microphone' as const,firstBar:captureFirst.value,lastBar:captureLast.value,
  beatsPerMeasure:project.value.beats,loop:false,instrument:noteInst.value},events,base:[] as HeldCapture[]};
});
const capturePreviewTiming=computed(()=>captureReviewTiming.value==='draft'||captureReviewSource.value?captureReviewTiming.value:'draft');
const captureReviewProposal=computed(()=>{
 const source=captureReviewSource.value,mode=capturePreviewTiming.value;
 if(!source||mode==='draft'||capturePlaying.value)return [];
 const {session,events,base}=source;
 const microphone=session.source==='microphone';
 const midiTarget=session.source==='midi'?midiCapturePattern.value:'off';
 const projected=microphone&&mode==='snapped'?quantizeMicrophoneNotes<InstrumentCaptureEvent>(events,(session.lastBar-session.firstBar+1)*session.beatsPerMeasure,
  pitchProcessing.value.onsetGridBeats,pitchProcessing.value.durationGridBeats):events;
 const proposal=captureTimingPreview(projected,base,{
  ...session,onsetGrid:microphone?()=>0:captureGrid,
  durationGrid:microphone?()=>0:bar=>captureDurationQuantize.value==='auto'?captureGrid(bar):Number(captureDurationQuantize.value),
  onsetTarget:microphone?undefined:(bar,beat)=>{
   const p=project.value;
   const preset=midiTarget==='style'?orchestraStyleRhythmForMeasure(p,bar):midiTarget!=='off'?midiTarget:effectiveNoteRhythmPreset(bar);
   if(preset==='off')return undefined;
   const slot=nearestRhythmSlot(beat,preset,p.beats,noteInst.value,p.profile,.5);
   return slot?beat+(slot.beat-beat)*(midiTarget!=='off'?midiCaptureStrength.value/100:1):undefined;
  }
 },mode==='raw');
 return 'window' in session?confineStudioDraft(proposal as TimedInstrumentCapture[],session.firstBar,session.beatsPerMeasure,session.window):proposal;
});
const captureDisplayedNotes=computed<readonly CaptureReviewNote[]>(()=>
 capturePreviewTiming.value==='draft'?vocalCapturedNotes.value:captureReviewNotes(captureReviewProposal.value));
const capturePreviewOverlaps=computed(()=>{
 if(capturePreviewTiming.value==='draft'||captureReviewSource.value?.session.source!=='microphone')return false;
 const beats=project.value.beats;
 let end=-Infinity;
 for(const note of captureDisplayedNotes.value){
  const start=note.bar*beats+note.beat;
  if(start<end-1e-6)return true;
  end=start+note.duration;
 }
 return false;
});
function toggleCaptureAudition(){
 if(captureAuditioning.value){stopPlayback();return;}
 playCaptureReview();
}
function playCaptureReview(bar?:number):void{
 if(capturePreviewTiming.value==='draft'){if(bar===undefined)playDraftAll();else playDraftMeasure(bar);return;}
 const first=bar??captureFirst.value;
 void auditionDraft(captureDisplayedNotes.value.filter(n=>bar===undefined||n.bar===bar)
  .map(n=>({...n,startBeat:(n.bar-first)*project.value.beats+n.beat})),(first-captureFirst.value)*project.value.beats);
}
function useCaptureReviewTiming():void{
 if(capturePlaying.value||capturePreviewTiming.value==='draft'||capturePreviewOverlaps.value||!captureReviewProposal.value.length)return;
 melodyCaptureTaps.value=captureReviewProposal.value.map(n=>({...n}));
 captureReviewTiming.value='draft';
 captureFeedback.value='Timing copied into the draft. The original take and score are unchanged.';
}
function editDraftNote(bar:number,n:CapturedMelodyNote){
 if(capturePlaying.value)return;
 const index=captureTaps.value.findIndex(t=>t.bar===bar&&t.pitch===n.pitch&&t.stringMidi===n.stringMidi&&t.bandoneonButtonId===n.bandoneonButtonId&&t.staffOverride===n.staffOverride&&Math.abs(t.beat-n.beat)<0.001);
 if(index<0){captureFeedback.value='Could not locate the original tap for this note.';return;}
 const p=window.prompt('MIDI pitch (0–127)',String(n.pitch));if(p===null)return;
 const pitch=Number(p);if(!Number.isInteger(pitch)||pitch<0||pitch>127){captureFeedback.value='Invalid pitch.';return;}
 const d=window.prompt('Duration in beats',String(n.duration));if(d===null)return;
 const duration=Number(d);if(!Number.isFinite(duration)||duration<=0||duration>project.value.beats){captureFeedback.value='Invalid duration.';return;}
 const session=instrumentCaptureSession.value;
 if(session){
  const at=(bar-session.firstBar)*session.beatsPerMeasure+n.beat;
  if(at<session.window.from-1e-7||at+duration>session.window.to+1e-7){captureFeedback.value='The edited note would leave the recording region.';return;}
 }
 const field=n.bellowsPressure!==undefined?'bellows':n.bowExpression!==undefined?'bow':undefined;
 let pressure:undefined|number;
 if(field){
  const previous=field==='bellows'?(n.bellowsPressureCurve?.at(-1)?.pressure??n.bellowsPressure):(n.bowExpressionCurve?.at(-1)?.pressure??n.bowExpression);
  const input=window.prompt(field==='bow'&&noteInst.value.startsWith('Voice')?'End voice level (0.25–1.5)':'End '+field+' pressure (0.25–1.5)',String(previous));
  if(input===null)return;
  pressure=Number(input);
  if(!Number.isFinite(pressure)||pressure<.25||pressure>1.5){captureFeedback.value='Invalid pressure.';return;}
 }
 const editCurve=(curve:Note['bellowsPressureCurve'],initial:number,end:number)=>
  curve?.length?[...curve.slice(0,-1),{at:1,pressure:end}]:[{at:0,pressure:initial},{at:1,pressure:end}];
 captureTaps.value=captureTaps.value.map((t,i)=>i===index?{...t,pitch,duration,provisional:false,
  ...(pitch!==n.pitch?{stringMidi:undefined,guitarFret:undefined,bandoneonButtonId:undefined,guitarCaptureSetup:undefined,gesture:undefined}:{}),
  ...(pressure!==undefined&&field==='bellows'?{bellowsPressureCurve:editCurve(n.bellowsPressureCurve,n.bellowsPressure!,pressure)}:{}),
  ...(pressure!==undefined&&field==='bow'?{bowExpressionCurve:editCurve(n.bowExpressionCurve,n.bowExpression!,pressure)}:{}),
 }:t);
 captureFeedback.value='Draft note edited.';
}
const captureTakeWarnings=computed(()=>{
  const notes=vocalCapturedNotes.value;
  const issues:string[]=[];
  const short=notes.filter(n=>n.duration!==undefined&&n.duration<=0.25).length;
  if(short>=3)issues.push(short+' short notes (≤ 0.25 beat) may include pitch-tracking fragments.');
  const jumps=notes.slice(1).filter((n,i)=>Math.abs(n.pitch-notes[i].pitch)>=12).length;
  if(jumps)issues.push(jumps+' octave-or-larger jumps: check for harmonic or octave detection errors.');
  return issues;
});
// A draft index is explicit and editable: never silently claim exact syllable alignment.
const vocalAlignmentIndices=ref<number[]>([]);
watch([melodyCaptureTaps,noteLoopFrom,noteLoopTo],()=>{vocalAlignmentIndices.value=[]});
const vocalAlignmentSuggested=computed(()=>suggestVocalAlignment(vocalCapturedNotes.value,vocalAlignmentSource.value,project.value.beats));
const vocalAlignmentPreview=computed(()=>vocalCapturedNotes.value.map((note,i)=>{
 const lyricIndex=vocalAlignmentIndices.value[i]??vocalAlignmentSuggested.value[i]??-1;
 return {...note,index:i,lyricIndex,lyric:vocalAlignmentSource.value[lyricIndex]?.lyric??''};
}));
function setVocalAlignmentIndex(index:number,value:number){
 const next=[...vocalAlignmentIndices.value];
 next[index]=value;vocalAlignmentIndices.value=next;
}
function windowConfirmCapture(command:string,inst:Instrument,bars:number[],protectedBars:Set<number>,boundary:number,chords:string){
 const protectedCount=bars.filter(b=>protectedBars.has(b)).length;
 return window.confirm(command+' for '+rosterDisplayName(inst)+', measures '+(bars[0]+1)+'–'+(bars.at(-1)!+1)+'? '+
  (protectedCount?protectedCount+' protected measures will be skipped. ':'')+
  (boundary?boundary+' boundary-crossing notes with authored expression will stay intact. ':'')+
  (chords?'Add guessed chords to blank measures only ('+chords+'). ':'')+'Other parts are unchanged.');
}
function applyCapturedMelody(){
  if(capturePlaying.value){captureFeedback.value='Stop recording before applying the take.';return;}
  if(instrumentCaptureSession.value&&!instrumentCaptureRangeMatches.value){captureFeedback.value='This take belongs to a different instrument, key or measure range.';return;}
  const bars=captureBarNumbers.value;
  const takeByBar=new Map(bars.map(b=>[b,capturedMelodyForBar(b)]));
  const recorded=bars.flatMap(b=>takeByBar.get(b)!.map(t=>({...t,start:(b-captureFirst.value)*project.value.beats+t.beat})));
  const recordedCount=recorded.length;
  if(!recordedCount){captureFeedback.value='Record some pitched notes before applying.';return;}
  const mode=captureTakeMode.value==='replace'?'replace':'overdub';
  const p=project.value, inst=noteInst.value;
  const interval=instrumentCaptureSession.value?.window??{from:0,to:bars.length*p.beats};
  const region={from:bars[0]*p.beats+interval.from,to:bars[0]*p.beats+interval.to};
  const protectedBars=new Set(Object.entries(p.protectedBars).flatMap(([key,value])=>
   value&&key.startsWith(inst+':')?[Number(key.slice(inst.length+1))]:[]));
  const alignVoice=inst.startsWith('Voice')&&vocalAlignmentEnabled.value&&vocalAlignmentSource.value.length>0;
  const lyricAssignments=vocalAlignmentPreview.value.map((n,i)=>alignedLyric(n.lyricIndex,i?vocalAlignmentPreview.value[i-1].lyricIndex:-1,vocalAlignmentSource.value));
  let appliedAlignmentIndex=0;
  const pedalAssignments=assignCapturedPedal(recorded,takePedalSpans());
  let noteIndex=0;
  try{
    const incoming=bars.flatMap(b=>{
      const notes=takeByBar.get(b)!.map(t=>{
        const note=suggestedEditorNote(p,inst,b,t.beat,t.pitch,t.duration,t);
        if(t.velocity!==undefined)note.velocity=t.velocity;
        const pedal=pedalAssignments.get(noteIndex++);
        if(pedal){note.pianoPedalOffset=pedal.offset;note.pianoPedalBeats=pedal.beats;}
        if(alignVoice){Object.assign(note,lyricAssignments[appliedAlignmentIndex]??{});appliedAlignmentIndex++;}
        if(t.held){note.gate=1;if(note.technique==='arco')note.articulation='legato';}
        if(t.approachSlideFrom!==undefined||t.vibrato||t.gesture){
          if(noteInst.value.startsWith('Violin'))note.technique='arco';
          note.articulation='legato';
        }
        if(t.approachSlideFrom!==undefined)note.approachSlideFrom=t.approachSlideFrom;
        if(t.vibrato)note.vibrato=true;
        if(t.gesture)note.gesture=t.gesture;
        if(t.stringMidi!==undefined)note.stringMidi=t.stringMidi;
        if(t.staffOverride!==undefined)note.staffOverride=t.staffOverride;
        Object.assign(note,recordedPerformanceFields(t));
        if(t.xmlTieContinuation)note.xmlTieContinuation=true;
        if(t.technique==='pizzicato'&&note.articulation==='legato')delete note.articulation;
        if(t.technique==='arco'&&t.held)note.articulation=t.accent?'marcato_staccato':'legato';
        if(t.bellowsAttack==='short'){note.articulation='staccato';note.gate=Math.min(1,.16/note.duration);}
        else if(t.bellowsAttack==='knee'||t.bellowsAttack==='arrastre')note.accent=true;
        return note;
      });
      return notes;
    });
    const original=score.value;
    const plan=planStudioEdit(original[inst]??[],incoming,p.beats,region,mode,protectedBars);
    if(!plan.written){captureFeedback.value='No recorded notes can be applied here. Protected measures and ambiguous unisons are left unchanged.';return;}
    const changedBars=plan.affected.filter(b=>bars.includes(b)&&!protectedBars.has(b));
    const accepted=plan.notes.filter(n=>!plan.untouched.has(n)&&n.start>=region.from&&n.start<region.to);
    const harmony=instrumentFamily(inst)==='Piano'
      ?fillBlankMeasureChords(p,accepted,changedBars):{project:p,suggestions:[]};
    const chordSummary=chordSuggestionSummary(harmony.suggestions);
    const command=mode==='replace'?'Replace existing notes inside the recording region':'Overdub recorded notes, replacing only matching attacks';
    if(!windowConfirmCapture(command,inst,bars,protectedBars,plan.savedBoundary,chordSummary))return;
    let next=harmony.project,source=original;
    for(const b of plan.affected){
      const notes=plan.notes.filter(n=>Math.floor(n.start/p.beats)===b);
      next=replaceInstrumentMeasure(next,source,inst,b,notes,plan.untouched);
      source=next.generatedScore??source;
    }
    project.value=next;
    // Show the applied take rather than leaving the editor on its previous measure/register.
    const firstRecordedBar=bars.find(b=>capturedMelodyForBar(b).length>0);
    if(firstRecordedBar!==undefined){
      selectedBar.value=firstRecordedBar;
      overviewFocus.value=firstRecordedBar;
      const recordedPitches=bars.flatMap(b=>capturedMelodyForBar(b).map(n=>n.pitch));
      if(recordedPitches.length){
        const low=Math.min(...recordedPitches),high=Math.max(...recordedPitches);
        const [rangeLow,rangeHigh]=writtenInstrumentRange(noteInst.value,project.value);
        noteViewCustom.value=true;
        noteViewStart.value=Math.max(rangeLow,Math.min(low-2,rangeHigh));
        noteViewEnd.value=Math.min(rangeHigh,Math.max(high+2,noteViewStart.value));
        noteCenter.value=Math.round((low+high)/2);
      }
      noteEditorTab.value='notes';
    }
    noteSelected.value=-1;noteStep.value=0.25;
    captureFeedback.value=(mode==='replace'?'Replaced the armed region with ':'Overdubbed ')+plan.written+' '+rosterDisplayName(inst)+' notes. Protected measures were kept.';
    if(chordSummary)captureFeedback.value+=` Guessed chords in ${harmony.suggestions.length} blank measures (${chordSummary}).`;
    message.value=captureFeedback.value;
  }catch(error){captureFeedback.value=`Could not apply melody: ${String(error)}`;}
}

/** One visible measure range serves pattern preview, apply and live tap recording. */
function normalizeRhythmRange(which:'start'|'end'):void{
 const total=project.value.bars.length;
 let start=Math.max(1,Math.min(total,Math.floor(Number(rhythmStart.value)||1)));
 let end=Math.max(1,Math.min(total,Math.floor(Number(rhythmEnd.value)||start)));
 if(start>end){if(which==='start')end=start;else start=end;}
 rhythmStart.value=start;rhythmEnd.value=end;rhythmLoopMeasure.value=start;rhythmScope.value='range';
 rhythmPreviewPage.value=0;
}
function shiftRhythmRange(delta:number):void{
 if(capturePlaying.value||rhythmAuditionPlaying.value!==null)return;
 const width=Math.max(0,rhythmEnd.value-rhythmStart.value);
 const first=Math.max(1,Math.min(project.value.bars.length-width,rhythmStart.value+delta));
 rhythmStart.value=first;rhythmEnd.value=first+width;rhythmLoopMeasure.value=first;rhythmPreviewPage.value=0;
 rhythmScope.value='range';
}
function selectRhythmSection():void{
 if(capturePlaying.value||rhythmAuditionPlaying.value!==null)return;
 const index=Math.max(0,Math.min(project.value.bars.length-1,rhythmStart.value-1));
 const section=project.value.bars[index]?.section;
 if(!section)return;
 let from=index,to=index;
 while(from>0&&project.value.bars[from-1].section===section)from--;
 while(to+1<project.value.bars.length&&project.value.bars[to+1].section===section)to++;
 rhythmStart.value=from+1;rhythmEnd.value=to+1;rhythmLoopMeasure.value=from+1;rhythmScope.value='range';rhythmPreviewPage.value=0;
}
function selectRhythmSong():void{
 if(capturePlaying.value||rhythmAuditionPlaying.value!==null)return;
 rhythmStart.value=1;rhythmEnd.value=project.value.bars.length;rhythmLoopMeasure.value=1;rhythmScope.value='range';rhythmPreviewPage.value=0;
}
watch(()=>project.value.bars.length,()=>{
 normalizeRhythmRange('start');
});
const rhythmPreviewTarget=computed(()=>rhythmTargets.value.includes(rhythmPreviewInstrument.value)
 ?rhythmPreviewInstrument.value:(rhythmTargets.value[0]??rhythmPreviewInstrument.value));
const rhythmPreviewRows=computed<RhythmPreviewRow[]>(()=>{
 if(!rhythmTargets.value.length||!rhythmPattern.value.length)return [];
 try{return rhythmPreviewForSelection(project.value,rhythmFollowsStyle.value?sourceScore.value:score.value,rhythmPreviewTarget.value,
   rhythmMeasures.value,rhythmPattern.value,rhythmMode.value,rhythmOverwrite.value,rhythmFollowsStyle.value);}
 catch{return [];}
});
const rhythmPreviewVisible=computed(()=>rhythmPreviewRows.value.slice(
 rhythmPreviewPage.value*rhythmPreviewPageSize,(rhythmPreviewPage.value+1)*rhythmPreviewPageSize));
const rhythmPreviewPageCount=computed(()=>Math.max(1,Math.ceil(rhythmPreviewRows.value.length/rhythmPreviewPageSize)));
const rhythmPreviewChangeCount=computed(()=>rhythmPreviewRows.value.filter(r=>r.status==='changed').length);
function rhythmPreviewNoteTop(note:Note,notes:readonly Note[]):number{
 if(!notes.length)return 14;
 const min=Math.min(...notes.map(n=>n.pitch)),max=Math.max(...notes.map(n=>n.pitch));
 return max===min?14:Math.round(26*(max-note.pitch)/(max-min));
}
watch([rhythmStart,rhythmEnd,rhythmPreviewInstrument,rhythmTargets],()=>{
 rhythmPreviewPage.value=0;
 if(rhythmAuditionPlaying.value!==null)stopPlayback();
});
watch([rhythmPattern,rhythmMode,rhythmOverwrite],()=>{
 if(rhythmAuditionPlaying.value!==null)stopPlayback();
});
async function auditionRhythmComparison(version:'before'|'after'):Promise<void>{
 if(rhythmAuditionPlaying.value!==null){
  const same=rhythmAuditionPlaying.value===version;
  stopPlayback();if(same)return;
 }else stopPlayback();
 const session=rhythmLoopSession;
 const inst=rhythmPreviewTarget.value,plannedRows=rhythmPreviewRows.value;
 const rows=plannedRows.slice(0,24);
 if(!rows.length){rhythmFeedback.value='Choose at least one instrument and add attacks before auditioning.';return;}
 if(!rows.some(row=>(version==='after'?row.after:row.before).length)){
  rhythmFeedback.value='There are no sounding notes in this selected preview.';return;
 }
 try{
  Tone=await startAudioFromGesture();
  if(session!==rhythmLoopSession||active.value!=='rhythm')return;
  await prepareSamples([inst]);
  if(session!==rhythmLoopSession||active.value!=='rhythm'||rhythmPreviewTarget.value!==inst||rhythmPreviewRows.value!==plannedRows)return;
  const transport=Tone.getTransport();
  transport.stop();transport.cancel();transport.position=0;transport.timeSignature=project.value.beats;
  transport.bpm.value=effectivePlaybackBpm.value;
  const secondsPerBeat=60/effectivePlaybackBpm.value;
  const events=rhythmPreviewAudioPlan(rows,project.value.beats,version==='after');
  const transposition=project.value.transposeSemitones??0;
  for(const note of events){
   const pitch=note.pitch+transposition;
   if(pitch<0||pitch>127)continue;
   transport.scheduleOnce(time=>{
    if(session!==rhythmLoopSession||active.value!=='rhythm'||rhythmPreviewTarget.value!==inst||rhythmPreviewRows.value!==plannedRows)return;
    triggerInstrument(inst,pitch,Math.max(0.06,note.durationBeats*secondsPerBeat*0.92),time,Math.max(0.15,Math.min(1,note.velocity/127)));
   },note.atBeat*secondsPerBeat);
  }
  const finish=rows.length*project.value.beats*secondsPerBeat+0.15;
  transport.scheduleOnce(time=>Tone.getDraw().schedule(()=>{
   if(session===rhythmLoopSession){stopPlayback();rhythmFeedback.value='Audition complete.';}
  },time),finish);
  rhythmAuditionPlaying.value=version;transport.start();
  rhythmFeedback.value='Playing '+(version==='after'?'proposed':'original')+' notes for '+rows.length+
    ' selected measures'+(rhythmPreviewRows.value.length>rows.length?' (first 24)':'')+'.';
 }catch(error){
  stopPlayback();rhythmFeedback.value='Rhythm audio preview unavailable: '+String(error);
 }
}

const rhythmMeasures=computed(()=>{
  const first=Math.max(1,Math.min(project.value.bars.length,Math.floor(rhythmStart.value)||1));
  const last=Math.max(first,Math.min(project.value.bars.length,Math.floor(rhythmEnd.value)||first));
  return Array.from({length:last-first+1},(_,i)=>first+i-1);
});
const rhythmProtectedCount=computed(()=>rhythmMeasures.value.reduce((total,b)=>total+rhythmTargets.value.filter(inst=>project.value.protectedBars[`${inst}:${b}`]).length,0));
function chooseRhythmGroup(group:'rhythm'|'all'|'none'){
  rhythmTargets.value=group==='all'?[...activeRoster.value]:group==='rhythm'?activeRoster.value.filter(isRhythmSectionPart):[];
}
function toggleRhythmTarget(inst:Instrument,checked:boolean){
  rhythmTargets.value=checked?[...new Set([...rhythmTargets.value,inst])]:rhythmTargets.value.filter(i=>i!==inst);
}
function applyRhythmSelection(){
  const targets=rhythmTargets.value;
  if(!targets.length||!rhythmMeasures.value.length){rhythmFeedback.value='Select at least one instrument and one measure.';return;}
  const special=targets.includes('Voice')||targets.some(inst=>rhythmMeasures.value.some(b=>effectiveRole(inst,b)==='melody'));
  if(special&&!window.confirm('This selection includes melody or voice parts. Replacing their rhythmic placement may change the melody. Continue?'))return;
  if(rhythmOverwrite.value&&rhythmProtectedCount.value&&!window.confirm(`Overwrite ${rhythmProtectedCount.value} protected instrument-measures? Their manual note edits will be replaced.`))return;
  try{
    const slots=validateRhythmPattern(rhythmPattern.value,project.value.beats,rhythmGridStep);
    const options={instruments:targets,measures:rhythmMeasures.value,mode:rhythmMode.value,overwriteProtected:rhythmOverwrite.value};
    const result=rhythmFollowsStyle.value
     ?applyRhythmPreset(project.value,sourceScore.value,{...options,preset:'style'})
     :applyRhythmPattern(project.value,sourceScore.value,{...options,slots});
    project.value=result.project;
    rhythmFeedback.value=`Applied ${rhythmFollowsStyle.value?'each measure’s orchestra style':'edited rhythm ('+slots.length+' attacks)'} to ${result.updated} instrument-measures. Skipped ${result.skippedProtected} protected and ${result.skippedEmpty} silent instrument-measures.`;
    message.value=rhythmFeedback.value;
  }catch(error){rhythmFeedback.value=`Rhythm application failed: ${String(error)}`;}
}
const roles:Role[]=['melody','harmony','chords','bass','fill','variation','rest'];const profiles=[['traditional','Traditional'],['darienzo',"D’Arienzo"],['disarli','Di Sarli'],['fresedo','Fresedo'],['troilo','Troilo'],['canaro','Canaro'],['pugliese','Pugliese'],['milonga','Milonga (2/4)']];
const difficulties:Difficulty[]=['easy','intermediate','advanced'];
const dynamicMarks:DynamicMark[]=DYNAMIC_MARKS;
function ensureInstrumentSettings(){project.value.instrumentSettings??=defaultInstrumentSettings();}
function instrumentDifficulty(inst:Instrument):Difficulty{return project.value.instrumentSettings?.[inst]?.difficulty??project.value.difficulty??'advanced';}
function instrumentSkillShort(inst:Instrument){return ({easy:'Easy',intermediate:'Inter.',advanced:'Adv.'} as const)[instrumentDifficulty(inst)];}
function noteAttackMark(n:Note):string{
 return n.articulation==='marcato_staccato'||n.accent?'›':n.articulation==='staccato'?'·':n.articulation==='legato'?'⌒':'';
}
function gestureText(n:Note):string{
 return [n.approachSlideFrom!==undefined?'port. '+midiName(n.approachSlideFrom)+' → '+midiName(n.pitch):'',
 n.gesture?gestureLabel(n.gesture):n.slideTo!==undefined?'slide → '+midiName(n.slideTo):'',
 n.pianoGlissando?'gliss. → '+midiName(n.pitch+n.pianoGlissando.interval):'',n.pianoPedalBeats?'Ped. '+n.pianoPedalBeats+' beats':'',
 n.stringGlissando?'gliss. → '+midiName(n.pitch+n.stringGlissando.interval):'',n.bowedTremolo?'bow trem.':'',n.vibrato?'vibrato':''].filter(Boolean).join(' · ');
}
function gestureMini(n:Note,voice:'primary'|'partner'='primary'):string{
 if(n.gesture)return gestureSvgPoints(n.gesture,voice);
 if(voice==='partner'||n.slideTo===undefined)return '';
 const min=Math.min(n.pitch,n.slideTo)-1,max=Math.max(n.pitch,n.slideTo)+1;
 return '0,'+(19-(n.pitch-min)/(max-min)*15).toFixed(2)+' 100,'+(19-(n.slideTo-min)/(max-min)*15).toFixed(2);
}
function applyReviewedPhrasePlan(plan:PhrasePlan|undefined){
 try{
  stopPlayback();
  project.value=applyPhrasePlan(project.value,plan);
  phrasePlanDraft.value=undefined;
  noteSelected.value=-1;noteDetailsPopup.value=false;
  message.value=plan?'Applied '+plan.phrases.length+' reviewed phrases; protected notes retained and stored alternatives preserved.':'Restored section-based arrangement; protected notes retained.';
 }catch(err){message.value='Phrase planning failed: '+String(err);}
}
function openPhraseNotes(firstMeasure:number,lastMeasure:number){
  const first=Math.max(0,Math.min(project.value.bars.length-1,firstMeasure));
  const last=Math.max(first,Math.min(project.value.bars.length-1,lastMeasure));
  openNoteEditor(overviewInstrument.value,first);
  noteEditorTab.value='notes';
  noteLoopFrom.value=first+1;
  noteLoopTo.value=last+1;
  message.value='Opened '+rosterDisplayName(overviewInstrument.value)+' notes for phrase measures '+(first+1)+'–'+(last+1)+'.';
}
function setInstrumentDifficulty(inst:Instrument,e:Event){switchDifficultyEdition(inst,(e.target as HTMLSelectElement).value as Difficulty);}
function switchDifficultyEdition(inst:Instrument,level:Difficulty){
  try{
    if(level===currentEditionLevel(project.value,inst))return;
    stopPlayback();
    const stored=!!project.value.partEditions?.[inst]?.[level];
    project.value=switchInstrumentEdition(project.value,inst,level);
    noteSelected.value=-1;noteDetailsPopup.value=false;
    message.value=`${rosterDisplayName(inst)}: ${level} edition selected. ${stored?'Stored notes and protected edits restored.':'A new edition was generated; the previous version is preserved.'}`;
  }catch(err){message.value='Cannot change instrument edition: '+String(err);}
}
function regenerateCurrentEdition(inst:Instrument){
  try{
    stopPlayback();
    const level=currentEditionLevel(project.value,inst);
    project.value=regenerateInstrumentEdition(project.value,inst,level);
    noteSelected.value=-1;
    message.value=`Regenerated ${rosterDisplayName(inst)} · ${level}. Protected edits retained; other instruments and stored editions unchanged.`;
  }catch(err){message.value='Could not regenerate selected edition: '+String(err);}
}
function editionDescription(inst:Instrument,level:Difficulty):string{
  const info=getEditionInfo(project.value,inst,level);
  return level+(info.active?' · selected':info.stored?' · saved':' · create on selection')+
    (info.stale?' · song changed':'')+(info.protectedCount?' · '+info.protectedCount+' protected':'');
}
async function exportDifficultyEditionPack(){
  try{
    const exported=snapshotActiveEditions(project.value);
    const blob=await exportEditionPrintPack(exported);
    const base=(project.value.title.replace(/[^a-z0-9-]+/gi,'-')||'tango').toLowerCase();
    download(blob,base+'-difficulty-editions.zip','application/zip');
    message.value='Print pack exported: chosen mixed-skill score and Easy/Intermediate/Advanced MusicXML parts. Open in MuseScore to print.';
  }catch(error){message.value='Edition print pack failed: '+String(error);}
}

function instrumentDynamicsOffset(inst:Instrument):number{return project.value.instrumentSettings?.[inst]?.dynamicsOffset??0;}
function setInstrumentDynamicsOffset(inst:Instrument,e:Event){ensureInstrumentSettings();project.value.instrumentSettings![inst]??={};project.value.instrumentSettings![inst]!.dynamicsOffset=Number((e.target as HTMLInputElement).value);}
function instrumentTarget(inst:Instrument):number{return Math.round((project.value.instrumentSettings?.[inst]?.activity??(inst.startsWith('Voice')?0:0.9))*100);}
function setInstrumentTarget(inst:Instrument,e:Event){ensureInstrumentSettings();project.value.instrumentSettings![inst]??={};project.value.instrumentSettings![inst]!.activity=Number((e.target as HTMLInputElement).value)/100;}
function toggleExpression(field:'enabled'|'crescendo',e:Event){project.value.expression??=defaultExpression();project.value.expression[field]=(e.target as HTMLInputElement).checked;}
function sectionDynamic():DynamicMark{return project.value.expression?.sections[chosenSection.value]??'mf';}
function setSectionDynamic(e:Event){project.value.expression??=defaultExpression();project.value.expression.sections[chosenSection.value]=(e.target as HTMLSelectElement).value as DynamicMark;}
function convertMeter(){try{project.value=convertTwoFourToFour(project.value);selectedBar.value=0;message.value='Converted paired 2/4 measures to 4/4; onset and durations preserved.';}catch(error){message.value=String(error);}}
function activitySummary(inst:Instrument){return Math.round(instrumentActivity(score.value,inst,project.value.bars.length,project.value.beats)*100);}
const articulationModes:Articulation[]=['auto','marcato_staccato','staccato','legato'];
function barArticulation(inst:Instrument):Articulation{return project.value.articulation?.overrides?.[`${inst}:${selectedBar.value}`]??'auto';}
function setBarArticulation(inst:Instrument,e:Event){project.value.articulation??=defaultArticulation();const key=`${inst}:${selectedBar.value}`;const value=(e.target as HTMLSelectElement).value as Articulation;if(value==='auto')delete project.value.articulation.overrides[key];else project.value.articulation.overrides[key]=value;}
function inferredArticulation(inst:Instrument):string{return measureArticulation(project.value,inst,selectedBar.value,plannedPhrasesByMeasure.value[selectedBar.value]??null)??'not applicable';}
function setTranspose(e:Event){const n=Number((e.target as HTMLInputElement).value);if(Number.isInteger(n)&&n>=-24&&n<=24){project.value.transposeSemitones=n;project.value.adaptiveTranspose=undefined;}}
function applyAdaptiveTranspose(){
 if(!Number.isInteger(transposePreviewSemitones.value)||Math.abs(transposePreviewSemitones.value)>24)return;
 project.value.transposeSemitones=transposePreviewSemitones.value;
 project.value.adaptiveTranspose={enabled:transposeAdapt.value,chordToneRhythm:transposeChordSubstitution.value,semitones:transposePreviewSemitones.value,parts:Object.fromEntries(activeRoster.value.map(inst=>[inst,{strategy:transposePartStrategy(inst),octaves:transposePartSettings.value[inst]?.octaves??12}]))};
 transposePreviewOpen.value=false;
 message.value='Transposition applied. Adapted notes are derived from the original score; source notes are preserved.';
}

// Song overview: measure-level overrides are sparse and do not replace section defaults.
const orchestrationScope=ref<'instrument'|'section'|'all'>('all');
const orchestrationToolsOpen=ref(false);
const phrasePlannerVisible=ref(false);
function showOrchestrationPhrasePlanner(){phrasePlannerVisible.value=!phrasePlannerVisible.value;orchestrationToolsOpen.value=false;}
function showOrchestrationRangeSettings(event?:MouseEvent){
 const opener=event?.currentTarget instanceof HTMLElement?event.currentTarget:undefined;
 openSelectedMeasureSettings(orchestrationToolsOpen.value?document.querySelector<HTMLElement>('.orchestration-more-button')??undefined:opener);
 orchestrationToolsOpen.value=false;
}
function showOrchestrationSelectedNotes(){orchestrationToolsOpen.value=false;const first=overviewStart.value,last=overviewEnd.value;openNoteEditor(overviewInstrument.value,first-1);setNoteEditorMeasureRange(first,last);}
function showOrchestrationSelectedRhythm(){orchestrationToolsOpen.value=false;openRhythmFromMap(overviewInstrument.value);}
function auditionOrchestrationRange(){orchestrationToolsOpen.value=false;void previewPart('instrument',overviewStart.value-1,overviewEnd.value-1,overviewInstrument.value);}
const selectedInstrumentGroup=ref<InstrumentGroup>('rhythm');
const instrumentGroupOptions:InstrumentGroup[]=['rhythm','melody','harmony'];
function groupMembers(group:InstrumentGroup):Instrument[]{return instrumentsForGroup(project.value,group,INSTRUMENTS);}
function toggleGroupMember(inst:Instrument,checked:boolean){
  const current=groupMembers(selectedInstrumentGroup.value);
  if(!checked&&current.length<=1){message.value='Each orchestral group needs at least one instrument.';return;}
  const next=checked?[...current,inst]:current.filter(i=>i!==inst);
  project.value.orchestralGroups??={};
  project.value.orchestralGroups[selectedInstrumentGroup.value]=INSTRUMENTS.filter(i=>next.includes(i));
}
const overviewInstrument=ref<Instrument>('Violin II');
const overviewMapInstrument=ref<Instrument>('Violin II');
watch(orchestrationScope,scope=>{if(scope==='instrument')overviewMapInstrument.value=overviewInstrument.value;});
const instrumentContext=ref<Instrument|null>(null);
let instrumentHeaderTimer:ReturnType<typeof setTimeout>|null=null;
let ignoreInstrumentHeadingClick=false;
function cancelInstrumentHeaderHold(){
 if(instrumentHeaderTimer!==null){clearTimeout(instrumentHeaderTimer);instrumentHeaderTimer=null;}
}
function openInstrumentContext(inst:Instrument,event?:MouseEvent,suppressClick=false){
 event?.preventDefault();event?.stopPropagation();cancelInstrumentHeaderHold();
 instrumentContext.value=inst;ignoreInstrumentHeadingClick=suppressClick;
 void nextTick(()=>document.querySelector<HTMLElement>('.instrument-context-dialog')?.focus({preventScroll:true}));
}
function beginInstrumentHeaderHold(inst:Instrument){
 cancelInstrumentHeaderHold();
 instrumentHeaderTimer=setTimeout(()=>{instrumentHeaderTimer=null;openInstrumentContext(inst,undefined,true);},550);
}
function closeInstrumentContext(){instrumentContext.value=null;ignoreInstrumentHeadingClick=false;}
function handleInstrumentHeaderClick(inst:Instrument){
 if(ignoreInstrumentHeadingClick){ignoreInstrumentHeadingClick=false;return;}
 overviewInstrument.value=inst;openChordEditor(overviewFocus.value);
}
function handleInstrumentContextKey(inst:Instrument,event:KeyboardEvent){
 if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){
   event.preventDefault();openInstrumentContext(inst);
 }
}
function handleMapContextKey(inst:Instrument,bar:number,event:KeyboardEvent){
 if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){
   event.preventDefault();openInstrumentMeasureSettings(inst,bar);
 }
}
function openRhythmFromMap(inst:Instrument){
 const same=overviewInstrument.value===inst;
 rhythmTargets.value=[inst];rhythmScope.value='range';
 rhythmStart.value=same?overviewStart.value:Math.max(1,overviewFocus.value+1);
 rhythmEnd.value=same?overviewEnd.value:Math.max(1,overviewFocus.value+1);
 rhythmPreviewInstrument.value=inst;
 rhythmOverwrite.value=false;rhythmFeedback.value='';
 closeInstrumentContext();measureSettingsOpen.value=false;
 active.value='rhythm';
}

const overviewStart=ref(1);
const overviewEnd=ref(8);
const overviewRole=ref<'mixed'|'inherit'|Role>('inherit');
const overviewArt=ref<'mixed'|Articulation>('auto');
const overviewTechnique=ref<'mixed'|'inherit'|ViolinTechnique>('inherit');
const overviewBassTechnique=ref<'mixed'|'inherit'|BassTechnique>('inherit');
const overviewNotice=ref('');
const newSongOpen=ref(false);
const newSongStart=ref<'blank'|'lead'|'score'|'complete'|'ensemble'>('blank');
const completeScorePreview=ref<import('./musicXmlImport').ParsedMusicXml|null>(null);
const completeScoreSource=ref('');
const newEnsembleFiles=ref<{name:string;parsed:ParsedMusicXml}[]>([]);
const newEnsembleError=ref('');
const newEnsembleBusy=ref(false);
let newEnsembleRequest=0;
function resetNewEnsemble(){
 newEnsembleRequest++;newEnsembleFiles.value=[];newEnsembleError.value='';newEnsembleBusy.value=false;
}
watch([newSongOpen,newSongStart],([open,start])=>{if(!open||start!=='ensemble')resetNewEnsemble();},{flush:'sync'});
const newEnsembleDraft=computed<Project|null>(()=>{
 if(!newEnsembleFiles.value.length)return null;
 const first=newEnsembleFiles.value[0].parsed;
 return setProjectRoster(blankProject({title:newSongTitle.value.trim()||first.title||'Untitled Tango',beats:first.measures[0].beats,bpm:newSongBpm.value,sections:1,measuresPerSection:1}),getDefaultRoster());
});
async function previewNewEnsemble(event:Event){
 const input=event.target as HTMLInputElement,files=Array.from(input.files??[]);input.value='';
 if(!files.length)return;
 resetNewEnsemble();const request=newEnsembleRequest;newEnsembleBusy.value=true;
 try{
  if(files.length<2)throw Error('Select at least two instrument files together');
  const parsed=await Promise.all(files.map(async file=>({name:file.name,parsed:(await readScoreImport(file)).parsed})));
  const beats=parsed[0].parsed.measures[0]?.beats;
  if(![2,3,4].includes(beats)||parsed.some(f=>!f.parsed.parts.length||f.parsed.measureCount<1||f.parsed.measureCount>512||f.parsed.measures.some(m=>Math.abs(m.beats-beats)>1e-6)))throw Error('All files must contain 1–512 measures and share a constant 2/4, 3/4 or 4/4 meter');
  if(request===newEnsembleRequest)newEnsembleFiles.value=parsed;
 }catch(error){if(request===newEnsembleRequest)newEnsembleError.value=String(error);}
 finally{if(request===newEnsembleRequest)newEnsembleBusy.value=false;}
}
async function createSongFromEnsemble(fresh:Project){
 if(newEnsembleBusy.value||!newSongOpen.value||newSongStart.value!=='ensemble')return;
 newEnsembleBusy.value=true;
 try{
  await flushAutosave();stopPlayback();await adoptLocalSong(fresh);
  active.value='arrange';message.value='Created a new song from the ensemble. The previous song remains in your local library.';
 }catch(error){newEnsembleError.value='Cannot create ensemble song: '+String(error);}
 finally{newEnsembleBusy.value=false;}
}
const newLeadSheetText=ref('');
const newLeadSheetError=ref('');
const newLeadMeasuresPerLine=ref(0);
const newLeadLineMeasures=ref<Record<number,number>>({});
const newLeadPhraseJoins=ref<Record<number,boolean>>({});
const newLeadSectionMeasuresPerLine=ref<number[]>([]);
const newLeadBasePreview=computed<LeadImportPreview|null>(()=>{
 if(!newLeadSheetText.value.trim())return null;
 try{return previewLeadSheetImport(newLeadSheetText.value,newLeadMeasuresPerLine.value);}
 catch{return null;}
});
const newLeadSheetPreview=computed<LeadImportPreview|null>(()=>{
 if(!newLeadSheetText.value.trim())return null;
 try{return previewLeadSheetImport(newLeadSheetText.value,newLeadMeasuresPerLine.value,newLeadSectionMeasuresPerLine.value,newLeadLineMeasures.value,newLeadPhraseJoins.value);}
 catch{return null;}
});
const newLeadSheetPreviewError=computed(()=>{
 if(!newLeadSheetText.value.trim())return '';
 try{previewLeadSheetImport(newLeadSheetText.value,newLeadMeasuresPerLine.value,newLeadSectionMeasuresPerLine.value,newLeadLineMeasures.value,newLeadPhraseJoins.value);return '';}
 catch(error){return String(error);}
});
const newLeadSectionStarts=ref<number[]>([]);
watch(newLeadSheetText,()=>{
 newLeadSectionMeasuresPerLine.value=[];
 newLeadLineMeasures.value={};
 newLeadPhraseJoins.value={};
});
watch(newLeadSheetPreview,plan=>{
 newLeadSectionStarts.value=plan?plan.sections.map(section=>section.start):[];
});
const newLeadSections=computed(()=>{
 const plan=newLeadSheetPreview.value;
 if(!plan)return [];
 try{return arrangeImportedSections(plan,newLeadSectionStarts.value);}
 catch{return [];}
});
async function createSongFromLeadSheet(){
 try{
   const preview=previewLeadSheetImport(newLeadSheetText.value,newLeadMeasuresPerLine.value,newLeadSectionMeasuresPerLine.value,newLeadLineMeasures.value,newLeadPhraseJoins.value);
   const sections=arrangeImportedSections(preview,newLeadSectionStarts.value);
   const fresh=setProjectRoster(projectFromLeadSheet(preview,newSongTitle.value,newSongBeats.value,newSongBpm.value,sections.map(s=>s.start)),getDefaultRoster());
   if(!window.confirm('Create a new song from this leadsheet? The current song remains in your local library.'))return;
   await flushAutosave();stopPlayback();await adoptLocalSong(fresh);
   active.value='lead';leadLyricsSource.value=preview.source;leadLyricsUseMelody.value=false;leadDisplayMode.value='sheet';
   message.value=`Created ${preview.bars.length} provisional measures and an editable Voice guide with lyric-bearing notes. Vocal pitches and rhythm are estimates, not the original melody. Review and correct them in Note Editor.`;
 }catch(error){newLeadSheetError.value=String(error);message.value='Lead sheet import failed: '+String(error);}
}
async function previewCompleteScore(event:Event){
 const input=event.target as HTMLInputElement,file=input.files?.[0];if(!file)return;
 try{
  const result=await readScoreImport(file),parsed=result.parsed;
  if(parsed.parts.length>32||!parsed.parts.length)throw Error('A complete score must have 1–32 parts');
  if(parsed.measureCount<1||parsed.measureCount>512)throw Error('Score must have 1–512 measures');
  if(new Set(parsed.measures.map(m=>m.beats.toFixed(6))).size>1)throw Error('Changing measure lengths are not yet supported for complete-score projects');
  if(![2,3,4].includes(parsed.measures[0]?.beats))throw Error('Complete-score projects currently require 2, 3 or 4 quarter beats per measure');
  completeScorePreview.value=parsed;completeScoreSource.value=file.name;
 }catch(error){message.value='Cannot preview complete score: '+String(error);}
 finally{input.value='';}
}
function romanPart(index:number):string{
 let n=index+1,result='';
 while(n>0){const digit=n%10;n=Math.floor(n/10);result=(digit===9?'IX':digit===4?'IV':digit===0?'':digit>=5?'V'+'I'.repeat(digit-5):'I'.repeat(digit))+result;}
 return result;
}
async function createCompleteScore(config:{families:import('./music').InstrumentFamily[];names:string[];roles:Role[];starts:number[];title:string}){
 const parsed=completeScorePreview.value;if(!parsed)return;
 try{
  const roster=config.families.map((family,i)=>family+' '+romanPart(config.families.slice(0,i+1).filter(f=>f===family).length-1));
  const lengths=config.starts.map((start,i)=>(config.starts[i+1]??parsed.measureCount)-start);
  if(lengths.some(n=>n>128))throw Error('A section may contain at most 128 measures; add section boundaries');
  const fresh=setProjectRoster(blankProject({title:config.title,beats:parsed.measures[0].beats,bpm:newSongBpm.value,sections:lengths.length,measuresPerSection:lengths}),roster);
  fresh.instrumentNames=Object.fromEntries(roster.map((inst,i)=>[inst,config.names[i]]));
  fresh.importedScore=Object.fromEntries(roster.map((inst,i)=>[inst,parsed.parts[i].notes.map(n=>({...n,source:'imported' as const}))]));
  fresh.generatedScore=Object.fromEntries(roster.map((inst,i)=>[inst,parsed.parts[i].notes.map(n=>({...n,source:'imported' as const}))]));
  fresh.protectedBars=Object.fromEntries(roster.flatMap(inst=>fresh.bars.map((_,i)=>[inst+':'+i,true])));
  for(let i=0;i<lengths.length;i++){const section=fresh.bars[config.starts[i]]?.section;if(section)fresh.roles[section]=Object.fromEntries(roster.map((inst,j)=>[inst,config.roles[j]]));}
  for(let i=0;i<fresh.bars.length;i++){fresh.bars[i].chord=parsed.chords[i]?.trim()||chordEstimate(parsed,i,-1).chord;}
  await flushAutosave();stopPlayback();await adoptLocalSong(fresh);
  completeScorePreview.value=null;active.value='arrange';
  message.value='Imported complete score: '+parsed.parts.length+' preserved parts, '+parsed.measureCount+' measures, '+lengths.length+' sections. Source notes are protected against regeneration.';
 }catch(error){message.value='Complete-score import failed: '+String(error);}
}
async function createSongFromScore(event:Event){
 const input=event.target as HTMLInputElement,file=input.files?.[0];if(!file)return;
 try{
   const result=await readScoreImport(file),parsed=result.parsed;
   if(!Number.isInteger(parsed.measureCount)||parsed.measureCount<1||parsed.measureCount>512)throw Error('Score must contain 1–512 measures');
   const meters=[...new Set(parsed.measures.map(m=>m.beats.toFixed(6)))];
   if(meters.length>1)throw Error('The source contains changing time signatures; a new Tango Arranger song needs one meter. Import into an existing song to review its alignment instead.');
   const measureBeats=parsed.measures[0]?.beats??newSongBeats.value;
   if(![2,3,4].includes(measureBeats))throw Error('This source uses '+measureBeats+' quarter beats per measure; new songs support 2/4, 3/4 and 4/4.');
   if(!window.confirm('Create a separate new song and open the score merge review? Your current song stays saved.'))return;
   const count=Math.ceil(parsed.measureCount/16);
   const fresh=setProjectRoster(blankProject({title:newSongTitle.value||parsed.title,beats:measureBeats,bpm:newSongBpm.value,
     sections:count,measuresPerSection:Array.from({length:count},(_,i)=>Math.min(16,parsed.measureCount-i*16))}),getDefaultRoster());
   await flushAutosave();stopPlayback();await adoptLocalSong(fresh);
   pendingParsed.value=parsed;pendingSourceName.value=file.name;pendingSourceXml.value=result.sourceXml;
   pending.value=parsed.parts.map(part=>({name:part.name,notes:part.notes}));
   pendingChords.value=parsed.chords;pendingKeys.value=parsed.keys;importMode.value='merge';
   importDialogOpen.value=true;active.value='lead';
   message.value=`Created a new song with ${parsed.measureCount} ${result.format.toUpperCase()} measures. Review parts, alignment and optional harmony suggestions before applying.`;
 }catch(error){message.value='Cannot start from score: '+String(error);}
 finally{input.value='';}
}

const newSongTitle=ref('Untitled Tango');
const newSongSections=ref(5);
const newSongLengths=ref<number[]>([16,16,16,16,16]);
const newSongUniformLength=ref(16);
const newSongTotal=computed(()=>newSongLengths.value.reduce((total,length)=>total+(Number.isFinite(length)?length:0),0));
// Preserve custom section lengths when increasing or decreasing the number of sections.
watch(newSongSections,count=>{
  if(!Number.isInteger(count)||count<1||count>26)return;
  if(count>newSongLengths.value.length){
    newSongLengths.value=[...newSongLengths.value,...Array.from({length:count-newSongLengths.value.length},()=>16)];
  }else if(count<newSongLengths.value.length){
    newSongLengths.value=newSongLengths.value.slice(0,count);
  }
});
function setAllNewSongLengths(){
  const length=newSongUniformLength.value;
  if(!Number.isInteger(length)||length<1||length>128){message.value='Each section must contain 1–128 measures.';return;}
  if(newSongSections.value*length>512){message.value='A song can contain at most 512 measures.';return;}
  newSongLengths.value=newSongLengths.value.map(()=>length);
}

const newSongBeats=ref(4);
const newSongBpm=ref(124);
async function createBlankSong(){
  try{
    if(newSongLengths.value.length!==newSongSections.value)throw Error('Choose 1–26 sections');
    const fresh=setProjectRoster(blankProject({title:newSongTitle.value,sections:newSongSections.value,measuresPerSection:[...newSongLengths.value],beats:newSongBeats.value,bpm:newSongBpm.value}),getDefaultRoster());
    if(!window.confirm('Create a new blank song? Your current song will remain in the local library. You can also export a .tango.json backup.'))return;
    await flushAutosave();
    stopPlayback();
    await adoptLocalSong(fresh);
    selectedBar.value=0;overviewFocus.value=0;overviewStart.value=1;overviewEnd.value=Math.min(8,fresh.bars.length);mapRangeAnchor.value=null;
    overviewInstrument.value='Violin II';chosenSection.value='A';active.value='lead';
    chordEditorOpen.value=false;pending.value=[];newSongOpen.value=false;
  leadDrafts.value={};pendingKeyChange.value=null;
    message.value=`Created ${newSongSections.value} sections (${fresh.bars.length} measures total). Enter chords and melody, then generate.`;
  }catch(error){message.value=`Cannot create blank song: ${String(error)}`;}
}

/** Shared measure selection/clipboard; all editing modes use absolute bar numbers. */
const measureEditOpen=ref(false);
const measurePanelOpen=ref(false),measureSelectionPicking=ref(false);
const measureFeedback=ref<{kind:'success'|'error'|'info';text:string;context:'source'|'destination'|'advanced'}|null>(null);
const measurePasteFitNote=computed(()=>{
 const clip=measureClipboard.value;
 if(!clip)return '';
 const start=Number(measurePasteAt.value);
 if(!Number.isInteger(start)||start<1||start>project.value.bars.length+1)
   return 'Choose a destination between 1 and '+(project.value.bars.length+1)+'.';
 if(measurePasteMode.value==='overwrite'&&start+clip.count-1>project.value.bars.length){
  const latest=project.value.bars.length-clip.count+1;
  return 'Cannot overwrite: '+clip.count+' measures at '+start+' would end at '+(start+clip.count-1)+', but this song ends at '+project.value.bars.length+'. Choose a starting measure from 1 to '+latest+', or choose Insert.';
 }
 if(measurePasteMode.value==='insert'&&project.value.bars.length+clip.count>512)
  return 'Cannot insert '+clip.count+' measures: the project maximum is 512.';
 return '';
});
function showMeasureFeedback(kind:'success'|'error'|'info',text:string,context:'source'|'destination'|'advanced'='destination'){
 measureFeedback.value={kind,text,context};
 message.value=text;
}
const measureFrom=ref(1),measureTo=ref(1);
const measureAnchor=ref<number|null>(null),measureAwaitingEndpoint=ref(false);
const measureCopyScope=ref<'instrument'|'all'>('instrument');
const measureCopyInstrument=ref<Instrument>('Voice');
const measureCopyFields=ref<MeasureFields>({chords:false,melody:false,notes:true,lyrics:true,settings:false});
const measurePasteFields=ref<MeasureFields>({...ALL_MEASURE_FIELDS});
const measureClipboard=ref<MeasureClipboard|null>(null);
const measurePasteAt=ref(1),measurePasteMode=ref<PasteMode>('overwrite');
const measurePasteTarget=ref('__same__');
const measureClearSilence=ref(true);
const measurePending=ref<'paste'|'move'|'clear'|'delete'|'insert'|null>(null);
const measurePreview=ref(''),measurePreviewWarnings=ref('');
let rangeSuppressClickUntil=0;
const currentMeasureRange=computed<MeasureRange>(()=>{
 const limit=project.value.bars.length;
 const first=Math.max(1,Math.min(limit,Math.floor(Number(measureFrom.value)||1)));
 const last=Math.max(1,Math.min(limit,Math.floor(Number(measureTo.value)||first)));
 return {start:Math.min(first,last)-1,end:Math.max(first,last)-1};
});
const measureSelectedParts=computed(()=>measureCopyScope.value==='all'?projectInstruments(project.value):[measureCopyInstrument.value]);
const measureEditableFields=['chords','melody','notes','lyrics','settings'] as const;
const measureFieldLabels:Record<keyof MeasureFields,string>={chords:'Chords',melody:'Lead melody',notes:'Instrument notes',lyrics:'Lyrics attached to notes',settings:'Roles, dynamics and expression'};
function resetMeasureEditPreview(){measurePending.value=null;measurePreview.value='';measurePreviewWarnings.value='';measureFeedback.value=null;}
function toggleMeasureEditTools(){
 if(!measurePanelOpen.value&&!measureEditOpen.value){
  if(active.value==='arrange'){
   measureFrom.value=overviewStart.value;measureTo.value=overviewEnd.value;measureCopyInstrument.value=overviewInstrument.value;
  }else if(active.value==='rhythm'){
   measureFrom.value=rhythmStart.value;measureTo.value=rhythmEnd.value;measureCopyInstrument.value=rhythmTargets.value[0]??'Voice';
  }else if(active.value==='notes'){
   measureFrom.value=noteLoopFrom.value;measureTo.value=noteLoopTo.value;measureCopyInstrument.value=noteInst.value;
  }else{measureFrom.value=selectedBar.value+1;measureTo.value=selectedBar.value+1;measureCopyInstrument.value='Voice';}
  measureAnchor.value=measureFrom.value-1;measureAwaitingEndpoint.value=false;
 }
 if(measurePanelOpen.value){
  measurePanelOpen.value=false;measureEditOpen.value=false;measureSelectionPicking.value=false;
  void nextTick(()=>document.querySelector<HTMLElement>('.measure-taskbar-trigger')?.focus());
 }else{
  measurePanelOpen.value=true;measureEditOpen.value=true;measureSelectionPicking.value=false;
  void nextTick(()=>document.querySelector<HTMLElement>('#measure-tools-title')?.focus());
 }
 resetMeasureEditPreview();
}
function armMeasureSelection(){
 measureSelectionPicking.value=true;measureEditOpen.value=true;measurePanelOpen.value=false;
 measureAnchor.value=null;measureAwaitingEndpoint.value=false;rangeSuppressClickUntil=0;
 showMeasureFeedback('info','Select a first measure, then tap a second measure. On iPad, hold the first to anchor it.','source');
}
function finishMeasureSelection(){
 if(!measureSelectionPicking.value)return;
 measureSelectionPicking.value=false;measurePanelOpen.value=true;measureEditOpen.value=true;
 showMeasureFeedback('success','Selected measures '+measureFrom.value+'–'+measureTo.value+'. Choose Copy, Move, or another action.','source');
}
function prepareMeasureInputs(){
 const count=project.value.bars.length;
 measureFrom.value=Math.max(1,Math.min(count,Math.floor(measureFrom.value)||1));
 measureTo.value=Math.max(1,Math.min(count,Math.floor(measureTo.value)||1));
 resetMeasureEditPreview();
}
function selectMeasureEditSection(index:number){
 const section=sectionSpans(project.value)[index];
 if(!section)return;
 measureFrom.value=section.start+1;measureTo.value=section.start+section.measures;
 measureAnchor.value=section.start;measureAwaitingEndpoint.value=false;
 resetMeasureEditPreview();
}
function beginMeasureHold(measure:number){
 if(!measureEditOpen.value)return;
 measureAnchor.value=measure;measureFrom.value=measure+1;measureTo.value=measure+1;
 measureAwaitingEndpoint.value=true;rangeSuppressClickUntil=Date.now()+900;
 resetMeasureEditPreview();
}
function onMeasureRangeTap(measure:number,event:Pick<MouseEvent,'shiftKey'>){
 if(!measureEditOpen.value)return;
 if(Date.now()<rangeSuppressClickUntil&&measure===measureAnchor.value){rangeSuppressClickUntil=0;return;}
 rangeSuppressClickUntil=0;
 if(measureAwaitingEndpoint.value||(event.shiftKey&&measureAnchor.value!==null)){
  const anchor=measureAnchor.value??measure;
  measureFrom.value=Math.min(anchor,measure)+1;measureTo.value=Math.max(anchor,measure)+1;
  measureAwaitingEndpoint.value=false;
  resetMeasureEditPreview();
  finishMeasureSelection();
  return;
 }else{
  measureAnchor.value=measure;measureFrom.value=measure+1;measureTo.value=measure+1;
  if(measureSelectionPicking.value)measureAwaitingEndpoint.value=true;
 }
 resetMeasureEditPreview();
}
function chooseMeasureFields(which:'all'|'instrument'|'harmony'|'custom'){
 if(which==='custom')return;
 measureCopyFields.value=which==='all'?{...ALL_MEASURE_FIELDS}:
  which==='instrument'?{chords:false,melody:false,notes:true,lyrics:true,settings:false}:
  {chords:true,melody:true,notes:false,lyrics:false,settings:false};
 resetMeasureEditPreview();
}
function setCopyField(key:keyof MeasureFields,checked:boolean){
 measureCopyFields.value={...measureCopyFields.value,[key]:checked};
 if(!measureCopyFields.value.notes&&!measureCopyFields.value.melody)measureCopyFields.value.lyrics=false;
 resetMeasureEditPreview();
}
function setPasteField(key:keyof MeasureFields,checked:boolean){
 measurePasteFields.value={...measurePasteFields.value,[key]:checked};
 if(!measurePasteFields.value.notes&&!measurePasteFields.value.melody)measurePasteFields.value.lyrics=false;
 resetMeasureEditPreview();
}
function copySelectedMeasures(){
 try{
  const result=copyMeasureRange(project.value,score.value,currentMeasureRange.value,measureSelectedParts.value,measureCopyFields.value);
  measureClipboard.value=result;measurePasteFields.value={...result.fields};
  // Never change the destination a user has already typed. The former
  // automatic reset made "147" silently become "163" when copying E.
  resetMeasureEditPreview();
  const noteTotal=Object.values(result.parts).reduce((sum,part)=>sum+part.notes.length,0);
  showMeasureFeedback('success','Copied '+result.count+' measures ('+noteTotal+' note events). Destination '+measurePasteAt.value+' is unchanged. Choose Preview paste or Preview move to continue.','source');
 }catch(error){showMeasureFeedback('error','Copy failed: '+String(error),'source');}
}
function previewMeasureOperation(action:'paste'|'move'|'clear'|'delete'|'insert'){
 try{
  resetMeasureEditPreview();
  const range=currentMeasureRange.value,count=range.end-range.start+1;
  if(action==='paste'||action==='move'){
   const target=action==='move'||measurePasteTarget.value==='__same__'?undefined:measurePasteTarget.value;
   const clip=action==='move'?
     copyMeasureRange(project.value,score.value,range,measureSelectedParts.value,measureCopyFields.value):
     measureClipboard.value;
   if(!clip)throw Error('Copy a measure range first, or choose Move selected');
   const info=action==='move'?
     previewMeasureMove(project.value,score.value,range,measureSelectedParts.value,measureCopyFields.value,measurePasteAt.value-1,measurePasteMode.value,target):
     previewMeasurePaste(project.value,score.value,clip,measurePasteAt.value-1,measurePasteMode.value,measurePasteFields.value,target);
   measurePreview.value=(action==='move'?'Move':'Paste')+' '+info.length+' measures at destination '+measurePasteAt.value+' ('+info.incomingNotes+' incoming notes; '+info.replacedNotes+' existing destination notes replaced). Result: '+info.newTotal+' measures.';
   measurePreviewWarnings.value=(action==='move'?'Original selected content will be removed and the source instrument notes protected from regeneration. ':'')+info.warning;
  }else if(action==='clear'){
   const targets=measureSelectedParts.value;
   const countProtected=targets.reduce((sum,inst)=>sum+Array.from({length:count},(_,i)=>Number(!!project.value.protectedBars[inst+':'+(range.start+i)])).reduce((a,b)=>a+b,0),0);
   clearMeasureRange(project.value,score.value,range,targets,measureCopyFields.value,measureClearSilence.value&&measureCopyFields.value.notes);
   measurePreview.value='Clear selected content in measures '+(range.start+1)+'–'+(range.end+1)+' ('+count+' measures), '+targets.join(', ')+'. Song length stays the same.';
   measurePreviewWarnings.value=countProtected+' protected instrument-measures in this selection. '+(measureClearSilence.value&&measureCopyFields.value.notes?'Cleared parts remain silent and protected.':'Review the content checkboxes before applying.');
  }else if(action==='delete'){
   deleteMeasureRange(project.value,range);
   measurePreview.value='Delete measures '+(range.start+1)+'–'+(range.end+1)+', shifting later music '+count+' measures earlier.';
   measurePreviewWarnings.value='Notes, lyrics and harmony in deleted measures are lost; later scores and saved editions shift.';
  }else{
   insertBlankMeasures(project.value,measurePasteAt.value-1,count);
   measurePreview.value='Insert '+count+' empty measures immediately before '+measurePasteAt.value+'.';
   measurePreviewWarnings.value='Later parts shift. Phrase plans and editable lyrics sources need review.';
  }
  measurePending.value=action;
  showMeasureFeedback('info','Preview ready. Review the effect and press Confirm '+action+'.',action==='paste'||action==='move'?'destination':'advanced');
 }catch(error){measurePending.value=null;showMeasureFeedback('error','Cannot preview '+action+': '+String(error),action==='paste'||action==='move'?'destination':'advanced');}
}
function applyMeasureOperation(){
 const action=measurePending.value;if(!action)return;
 try{
  const range=currentMeasureRange.value,count=range.end-range.start+1;
  let next:Project;
  if(action==='paste'){
   if(!measureClipboard.value)throw Error('No copied measures');
   next=pasteMeasureRange(project.value,score.value,measureClipboard.value,measurePasteAt.value-1,measurePasteMode.value,measurePasteFields.value,
     measurePasteTarget.value==='__same__'?undefined:measurePasteTarget.value);
  }else if(action==='move')next=moveMeasureRange(project.value,score.value,range,measureSelectedParts.value,measureCopyFields.value,measurePasteAt.value-1,measurePasteMode.value);
  else if(action==='clear')next=clearMeasureRange(project.value,score.value,range,measureSelectedParts.value,measureCopyFields.value,measureClearSilence.value&&measureCopyFields.value.notes);
  else if(action==='delete')next=deleteMeasureRange(project.value,range);
  else next=insertBlankMeasures(project.value,measurePasteAt.value-1,count);
  stopPlayback();project.value=next;
  const point=action==='paste'||action==='move'||action==='insert'?measurePasteAt.value-1:range.start;
  const bounded=Math.min(next.bars.length-1,Math.max(0,point));
  selectedBar.value=bounded;chosenSection.value=next.bars[bounded].section;overviewFocus.value=bounded;
  measureFrom.value=bounded+1;
  measureTo.value=Math.min(next.bars.length,bounded+(action==='paste'?measureClipboard.value?.count??count:action==='move'||action==='insert'?count:1));
  measureAnchor.value=bounded;measureAwaitingEndpoint.value=false;noteSelected.value=-1;
  resetMeasureEditPreview();
  showMeasureFeedback('success','Applied '+action+' to '+count+' measure(s). The song now has '+next.bars.length+' measures. Undo is available in the toolbar.',action==='paste'||action==='move'?'destination':'advanced');
 }catch(error){resetMeasureEditPreview();showMeasureFeedback('error','Cannot apply '+action+': '+String(error),action==='paste'||action==='move'?'destination':'advanced');}
}
watch(localSongId,()=>{measureClipboard.value=null;measureFrom.value=1;measureTo.value=1;measureAnchor.value=null;resetMeasureEditPreview();});
watch(active,tab=>{if(!['lead','arrange','rhythm','notes'].includes(tab)){measurePanelOpen.value=false;measureEditOpen.value=false;measureSelectionPicking.value=false;}});
watch(performanceMode,live=>{if(live){measurePanelOpen.value=false;measureEditOpen.value=false;measureSelectionPicking.value=false;}});


/** Score-wide tempo phrases and singer-led fermatas live on the saved project. */
const expressiveRitFrom=ref(1),expressiveRitTo=ref(1),expressiveRitPercent=ref(65);
const expressiveFermataMeasure=ref(1),expressiveFermataInstrument=ref<Instrument>('Voice');
const expressiveFermataStretch=ref(2),expressiveWaitForCue=ref(true);
const expressiveATempoMeasure=ref(1);
const expressiveTiming=computed(()=>normalizedTempoExpressions(project.value));
const expressiveTimingError=ref('');
type ExpressiveMark='rit'|'fermata'|'tempo';
const expressiveMark=ref<ExpressiveMark|null>(null);
const expressiveOriginal=ref<number|null>(null);
function openExpressiveMark(kind:ExpressiveMark,original:number|null=null){
 expressiveMark.value=kind;
 expressiveOriginal.value=original;
 prepareEndingTiming();
 expressiveRitPercent.value=65;
 expressiveFermataStretch.value=2;
 expressiveWaitForCue.value=true;
 expressiveATempoMeasure.value=selectedBar.value+1;
 if(original===null)return;
 if(kind==='rit'){
  const mark=expressiveTiming.value.ritardandos.find(r=>r.startMeasure===original);
  if(mark){
   expressiveRitFrom.value=mark.startMeasure+1;
   expressiveRitTo.value=mark.endMeasure+1;
   expressiveRitPercent.value=mark.toPercent;
  }
 }else if(kind==='fermata'){
  const mark=expressiveTiming.value.fermatas.find(f=>f.measure===original);
  if(mark){
   expressiveFermataMeasure.value=mark.measure+1;
   expressiveFermataInstrument.value=mark.instrument;
   expressiveFermataStretch.value=mark.stretch;
   expressiveWaitForCue.value=mark.waitForCue;
  }
 }else expressiveATempoMeasure.value=original+1;
}
function saveExpressiveMark(){
 if(expressiveMark.value==='rit')addRitardando();
 else if(expressiveMark.value==='fermata')setFermataCue();
 else if(expressiveMark.value==='tempo')setATempo();
 if(!expressiveTimingError.value)expressiveMark.value=null;
}
watch(project,()=>{expressiveMark.value=null;expressiveTimingError.value='';});
function prepareEndingTiming(){
 const last=project.value.bars.length;
 expressiveRitFrom.value=Math.max(1,last-2);
 expressiveRitTo.value=last;
 expressiveFermataMeasure.value=last;
 expressiveATempoMeasure.value=last;
 expressiveFermataInstrument.value=projectInstruments(project.value).find(i=>i.startsWith('Voice'))??projectInstruments(project.value)[0];
 expressiveTimingError.value='';
}
function editTempoExpressions(fn:(e:TempoExpressions)=>void){
 try{
  const next=snapshot(project.value),e:TempoExpressions=normalizedTempoExpressions(project.value);
  fn(e);validateTempoExpressions(next,e);next.tempoExpressions=e;
  project.value=next;expressiveTimingError.value='';
  message.value='Expressive timing updated; MusicXML and MuseScore exports include the markings.';
 }catch(error){expressiveTimingError.value=String(error);message.value='Expressive timing invalid: '+String(error);}
}
function addRitardando(){
 editTempoExpressions(e=>{
  e.ritardandos=e.ritardandos.filter(r=>r.startMeasure!==expressiveOriginal.value);
  e.ritardandos.push({startMeasure:Number(expressiveRitFrom.value)-1,endMeasure:Number(expressiveRitTo.value)-1,toPercent:Number(expressiveRitPercent.value)});
 });
}
function removeRitardando(index:number){editTempoExpressions(e=>{e.ritardandos.splice(index,1);});}
function setFermataCue(){
 editTempoExpressions(e=>{
  e.fermatas=e.fermatas.filter(f=>f.measure!==expressiveOriginal.value);
  e.fermatas.push({measure:Number(expressiveFermataMeasure.value)-1,instrument:expressiveFermataInstrument.value,stretch:Number(expressiveFermataStretch.value),waitForCue:expressiveWaitForCue.value});
 });
}
function removeFermataCue(index:number){editTempoExpressions(e=>{e.fermatas.splice(index,1);});}
function setATempo(){
 editTempoExpressions(e=>{
  e.aTempoMeasures=e.aTempoMeasures.filter(m=>m!==expressiveOriginal.value);
  e.aTempoMeasures.push(Number(expressiveATempoMeasure.value)-1);
 });
}
function removeATempo(index:number){editTempoExpressions(e=>{e.aTempoMeasures.splice(index,1);});}

const copySourceIndex=ref(0);
const copyTargetIndex=ref(1);
const copyHarmonyFeedback=ref('');
const copySectionMode=ref(false);
const leadMeasureEditorOpen=ref(false);
function selectLeadSection(i:number){const span=copySpans.value[i];if(span)selectLeadMeasure(span.start);}
function onLeadSectionHeaderClick(i:number){if(copySectionMode.value&&i!==copySourceIndex.value)copyChordsToSection(i);else selectLeadSection(i);}
function beginSectionCopy(i:number){if(!copySpans.value[i])return;copySourceIndex.value=i;copySectionMode.value=true;copyHarmonyFeedback.value='';}
function cancelSectionCopy(){copySectionMode.value=false;}
function duplicateLeadSection(i:number){
 try{
   const result=duplicateProjectSection(project.value,i);
   project.value=result.project;
   selectedBar.value=result.destination;overviewFocus.value=result.destination;chosenSection.value=result.label;
   overviewStart.value=result.destination+1;overviewEnd.value=result.project.bars.length;mapRangeAnchor.value=null;
   collapsedLeadSections.value=collapsedLeadSections.value.filter(section=>section!==result.label);
   message.value=`Copied section ${result.sourceLabel} into independent section ${result.label} (${result.measures} measures), including lyrics, notes, harmony, expression and instrument roles. Edit the reprise separately.`;
 }catch(error){message.value='Section copy failed: '+String(error);}
}
function deleteLeadSection(i:number){
  const span=sectionSpans(project.value)[i];
  if(!span)return;
  if(sectionSpans(project.value).length<=1){message.value='Cannot delete the final section.';return;}
  const label=sectionLetter(i);
  if(!window.confirm(`Delete section ${label} (measures ${span.start+1}–${span.start+span.measures}) and its notes, lyrics, chords and orchestration? Later measures will move earlier. You can undo this using the leadsheet Undo button.`))return;
  try{
    const next=deleteProjectSection(project.value,i);
    project.value=next;
    const target=Math.min(span.start,next.bars.length-1);
    selectedBar.value=target;overviewFocus.value=target;chosenSection.value=next.bars[target].section;
    overviewStart.value=target+1;overviewEnd.value=Math.min(next.bars.length,target+8);
    copySectionMode.value=false;leadMeasureEditorOpen.value=false;mapRangeAnchor.value=null;
    leadVerseDrafts.value={};
    message.value=`Deleted section ${label}; later sections and their score events were shifted. Use Undo to reverse. Load from song to rebuild the Lyrics & Chords workspace.`;
  }catch(error){message.value='Section deletion failed: '+String(error);}
}
function copyChordsToSection(i:number){if(!copySectionMode.value||i===copySourceIndex.value)return;copyTargetIndex.value=i;applySectionChordCopy();}
const collapsedLeadSections=ref<string[]>([]);
function editLeadSectionStart(index:number,newStart:number){
 try{
   const current=sectionSpans(project.value)[index];
   if(!current)return;
   const updated=moveLeadSectionStart(project.value,index,newStart);
   if(updated===project.value)return;
   project.value=updated;
   selectedBar.value=newStart;chosenSection.value=current.label;
   message.value=`Moved the start of section ${current.label} to measure ${newStart+1}. Existing notes, chords and protected measure edits retain their absolute positions.`;
 }catch(error){message.value='Cannot move section boundary: '+String(error);}
}
const leadDisplayMode=ref<'edit'|'sheet'|'alignment'>('sheet');
const leadAlignmentMode=ref<'visual'|'advanced'>('visual');
const leadPrintableSource=computed(()=>{
 const source=leadLyricsSource.value.trim();
 const voice=leadLyricsExisting.value;
 if(/(?:^|\s)~(?:single|begin|middle|end):/.test(source)){
  try{return serializeVisualAlignment(createLeadAlignment(project.value,source,alignmentVoice.value,leadLyricsVerse.value,leadLyricsUseMelody.value));}
  catch{/* Fall back to the committed song when the source cannot be parsed. */}
 }else if(source)return source;
 return voice?leadLyricsFromSong(project.value,score.value,voice,leadLyricsVerse.value):'';
});
const leadPrintableText=computed(()=>readableLeadSheet(leadPrintableSource.value));
function showLeadLyricsEditor(){
 leadDisplayMode.value='alignment';
}
function exportReadableLeadSheet(){
 if(!leadPrintableText.value.trim()){message.value='No leadsheet text to export.';return;}
 const filename=(project.value.title.replace(/[^a-z0-9-]+/gi,'-')||'tango').toLowerCase();
 download(project.value.title+'\n\n'+leadPrintableText.value,filename+'-leadsheet.txt','text/plain;charset=utf-8');
}
function printReadableLeadSheet(){
 if(!leadPrintableText.value.trim()){message.value='No leadsheet text to print.';return;}
 window.print();
}

function toggleLeadSectionCollapsed(label:string){
  collapsedLeadSections.value=collapsedLeadSections.value.includes(label)
    ?collapsedLeadSections.value.filter(x=>x!==label)
    :[...collapsedLeadSections.value,label];
}
const leadMeasureContext=ref<number|null>(null);
const mapSectionContext=ref<number|null>(null);
let mapSectionTimer:ReturnType<typeof setTimeout>|null=null;
function cancelMapSectionHold(){if(mapSectionTimer!==null){clearTimeout(mapSectionTimer);mapSectionTimer=null;}}
function beginMapSectionHold(measure:number){cancelMapSectionHold();mapSectionTimer=setTimeout(()=>{mapSectionContext.value=measure;mapSectionTimer=null;},550);}
function sectionBoundaryKind(measure:number){
 const spans=sectionSpans(project.value);
 if(spans.some((s,i)=>i>0&&s.start===measure))return 'remove';
 return spans.length<26&&spans.some(s=>measure>s.start&&measure<s.start+s.measures)?'insert':'';
}
function editSectionBoundary(measure:number){
 const kind=sectionBoundaryKind(measure);
 if(!kind)return;
 if(kind==='remove'&&!window.confirm('Merge with the preceding section? Its section settings will apply; all measures and notes remain.'))return;
 try{
  stopPlayback();
  project.value=kind==='insert'?insertSectionBoundary(project.value,measure):removeSectionBoundary(project.value,measure);
  selectedBar.value=measure;overviewFocus.value=measure;chosenSection.value=project.value.bars[measure].section;
  collapsedLeadSections.value=[];leadMeasureContext.value=null;mapSectionContext.value=null;
  message.value=(kind==='insert'?'Inserted':'Removed')+' section boundary at measure '+(measure+1)+'. Notes and timing unchanged. Use Undo to reverse.';
 }catch(error){message.value=String(error);}
}
let leadContextTimer:ReturnType<typeof setTimeout>|null=null;
function cancelLeadContextTimer(){if(leadContextTimer!==null){clearTimeout(leadContextTimer);leadContextTimer=null;}}
function showLeadMeasureContext(measure:number,event?:MouseEvent){
  event?.preventDefault();cancelLeadContextTimer();if(measureEditOpen.value)beginMeasureHold(measure);else leadMeasureContext.value=measure;
}
function startLeadMeasureLongPress(measure:number){
  cancelLeadContextTimer();
  leadContextTimer=setTimeout(()=>{if(measureEditOpen.value)beginMeasureHold(measure);else leadMeasureContext.value=measure;leadContextTimer=null;},550);
}
function shiftVoicePhraseFromLead(measure:number,fromSelectedNote=false){
  leadMeasureContext.value=null;
  const input=window.prompt('Shift Voice notes and attached lyrics from this measure onward by how many beats? Use a negative value to move earlier (for example -0.5).','-0.5');
  if(input===null)return;
  const delta=Number(input),beats=project.value.beats;
  if(!Number.isFinite(delta)||delta===0||Math.abs(delta)>beats*8){message.value='Enter a nonzero beat shift of at most eight measures.';return;}
  const start=fromSelectedNote&&noteMeasure.value[noteSelected.value]?noteMeasure.value[noteSelected.value].start:measure*beats,end=project.value.bars.length*beats;
  const voice=projectInstruments(project.value).find(inst=>inst.startsWith('Voice'));
  if(!voice){message.value='No Voice part is available.';return;}
  const endInput=window.prompt('Last measure to move (inclusive). Only notes starting in this range will shift; notes afterward stay in place.',String(Math.min(project.value.bars.length,measure+2)));
  if(endInput===null)return;
  const lastMeasure=Number(endInput);
  if(!Number.isInteger(lastMeasure)||lastMeasure<measure+1||lastMeasure>project.value.bars.length){window.alert('Enter a valid ending measure at or after the current measure.');return;}
  const shiftUntil=lastMeasure*beats;
  const source=score.value[voice]??[],moving=source.filter(n=>n.start>=start&&n.start<shiftUntil),stationary=source.filter(n=>n.start<start||n.start>=shiftUntil);
  if(!moving.length){message.value='No Voice notes start in this measure or later.';return;}
  const moved=moving.map(n=>({...n,start:Number((n.start+delta).toFixed(6))}));
  if(moved.some(n=>n.start<0||n.start+n.duration>end+1e-7)){
    const last=moving[moving.length-1];
    window.alert(`Cannot shift: a later Voice note at beat ${last.start+1} would extend past the end of the song. No changes were made. Reduce the selected measure range or the shift amount.`);
    return;
  }
  if(moved.some(n=>stationary.some(other=>n.start<other.start+other.duration-1e-7&&other.start<n.start+n.duration-1e-7))){window.alert('Shift would overlap an earlier Voice note. No changes made.');return;}
  if(!window.confirm(`Move ${moving.length} Voice notes and attached lyrics by ${delta} beats, from ${fromSelectedNote?'selected note':'measure '+(measure+1)} through measure ${lastMeasure}? This can cross section boundaries; other parts remain unchanged.`))return;
  const shifted=[...stationary.map(n=>({...n})),...moved].sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
  const next=snapshot(project.value);
  next.importedScore={...(next.importedScore??{}),[voice]:shifted};
  next.generatedScore={...(next.generatedScore??score.value),[voice]:shifted};
  next.protectedBars={...(next.protectedBars??{})};
  const first=Math.max(0,Math.floor(Math.min(start,start+delta)/beats));
  for(let i=first;i<next.bars.length;i++)next.protectedBars[`${voice}:${i}`]=true;
  project.value=next;
  message.value=`Moved ${moving.length} Voice notes with their lyrics by ${delta} beats (through measure ${lastMeasure}).`;
}
function openLeadVoiceLyrics(measure:number){
  leadMeasureContext.value=null;
  const voice=projectInstruments(project.value).find(inst=>inst.startsWith('Voice'));
  if(!voice){message.value='This song has no Voice part.';return;}
  openNoteEditor(voice,measure);
  noteSelected.value=noteMeasure.value.findIndex(n=>Boolean(n.lyric||n.lyric2));
  if(noteSelected.value<0)noteSelected.value=0;
}
function openLeadMelodyNotes(measure:number){
  const roster=projectInstruments(project.value);
  const preferred=roster.find(inst=>project.value.measureRoles?.[`${inst}:${measure}`]==='melody')
    ??roster.find(inst=>effectiveRole(inst,measure)==='melody'&&!plannedRest(inst,measure))
    ??roster.find(inst=>effectiveRole(inst,measure)==='melody')
    ??roster.find(inst=>inst.startsWith('Violin'))
    ??roster.find(inst=>inst.startsWith('Voice'))
    ??roster[0];
  if(preferred)openNoteEditor(preferred,measure);
}
function toggleLeadMeasureEditor(i:number){if(i===selectedBar.value)leadMeasureEditorOpen.value=!leadMeasureEditorOpen.value;else{selectLeadMeasure(i);leadMeasureEditorOpen.value=true;}}

const copySpans=computed(()=>sectionSpans(project.value));
const leadEditorSpans=computed(()=>{
 const spans=copySpans.value.map((span,sectionIndex)=>({...span,sectionIndex}));
 return pickupBeats.value?[{label:'Pickup',start:0,measures:1,sectionIndex:-1},...spans]:spans;
});
function applySectionChordCopy(){
  try{
    const source=copySpans.value[copySourceIndex.value];
    const destination=copySpans.value[copyTargetIndex.value];
    if(!source||!destination||copySourceIndex.value===copyTargetIndex.value)
      throw Error('Select two different existing sections');
    const count=Math.min(source.measures,destination.measures);
    const overwritten=Array.from({length:count},(_,i)=>project.value.bars[destination.start+i].chord).filter(Boolean).length;
    const difference=source.measures!==destination.measures
      ?`\nSection lengths differ: only the first ${count} measures will be copied. Extra destination measures remain unchanged.`:'';
    const confirmation=`Copy ${count} measures of chords from section ${sectionLetter(copySourceIndex.value)} to ${sectionLetter(copyTargetIndex.value)}?\nThis replaces harmony in ${count} destination measures (${overwritten} currently have chords), including copying empty chord slots.${difference}\nMelody, keys and instrument settings are unaffected.`;
    if(!window.confirm(confirmation))return;
    const result=copySectionChords(project.value,copySourceIndex.value,copyTargetIndex.value);
    project.value=result.project;
    copySectionMode.value=false;
    if(result.changed)refreshHarmonyPreview();
    const detail=result.sourceMeasures!==result.destinationMeasures
      ?` Different section lengths: ${result.copied} measures copied; remaining destination measures kept.`:'';
    copyHarmonyFeedback.value=`Copied chords ${sectionLetter(copySourceIndex.value)} → ${sectionLetter(copyTargetIndex.value)}: ${result.copied} measures, ${result.changed} changed.${detail}`;
    inlineHarmonyFeedback.value=copyHarmonyFeedback.value;
    message.value=copyHarmonyFeedback.value;
  }catch(error){copyHarmonyFeedback.value=`Copy failed: ${String(error)}`;message.value=copyHarmonyFeedback.value;}
}
const inlineHarmonyFeedback=ref('');
function refreshHarmonyPreview(){
  // Keep imported and manually edited instrument-measures when harmony changes.
  const protectedMeasures=Object.values(project.value.protectedBars??{}).some(Boolean);
  project.value.generatedScore=protectedMeasures?mergeScores(project.value,generate(project.value)):undefined;
}
const chordEditorOpen=ref(false);
const chordDraft=ref('');
function openChordEditor(i:number){
  if(i<0||i>=project.value.bars.length)return;
  selectedBar.value=i;overviewFocus.value=i;
  chordDraft.value=project.value.bars[i].chord;
  chordEditorOpen.value=true;
}
function applyChordEditor(){
  try{
    const events=parseChordSequence(chordDraft.value,project.value.beats);
    const normalized=events.map(e=>e.chord).join(',');
    project.value.bars[selectedBar.value].chord=normalized;
    refreshHarmonyPreview();
    message.value=normalized?`Measure ${selectedBar.value+1}: ${normalized}. Arrangement regenerated for preview; export uses the new harmony.`:`Measure ${selectedBar.value+1}: harmony cleared.`;
    overviewNotice.value=message.value;
    chordEditorOpen.value=false;
  }catch(error){message.value=`Chord entry rejected: ${String(error)}`;overviewNotice.value=message.value;}
}
/** Inline chord editing uses the same parser as the dialog. Invalid input never reaches the score. */
function commitInlineChord(i:number,event:Event):boolean{
  const input=event.target as HTMLInputElement;
  const original=project.value.bars[i]?.chord;
  if(original===undefined)return false;
  try{
    const normalized=parseChordSequence(input.value,project.value.beats).map(change=>change.chord).join(',');
    input.value=normalized;
    delete leadDrafts.value[i];
    if(normalized===original)return true;
    project.value.bars[i].chord=normalized;
    refreshHarmonyPreview();
    inlineHarmonyFeedback.value=`Measure ${i+1}: ${normalized||'harmony cleared'} saved. The orchestral preview will use the updated harmony.`;
    message.value=inlineHarmonyFeedback.value;
    return true;
  }catch(error){
    // Do not discard an incomplete freely typed chord. It can be corrected
    // without choosing any autocomplete option.
    leadDrafts.value[i]=input.value;
    inlineHarmonyFeedback.value=`Measure ${i+1}: ${String(error)}. Your draft is retained; correct it to save.`;
    message.value=inlineHarmonyFeedback.value;
    return false;
  }
}
// Lead-sheet chord editing: one uninterrupted keyboard path across measures.
// The dropdown operates on the chord at the caret, never on the entire comma sequence.
const leadDrafts=ref<Record<number,string>>({});
function leadChordText(i:number){return Object.prototype.hasOwnProperty.call(leadDrafts.value,i)?leadDrafts.value[i]:project.value.bars[i]?.chord??'';}
const leadCompletion=ref<{measure:number;value:string;caret:number;visible:boolean;highlight:number}>({measure:-1,value:'',caret:0,visible:false,highlight:-1});
const leadSuggestions=computed(()=>leadCompletion.value.visible?chordCompletions(leadCompletion.value.value,leadCompletion.value.caret):[]);
function leadChordInput(i:number):HTMLInputElement|null{return document.querySelector<HTMLInputElement>(`input[data-lead-chord="${i}"]`);}
function syncLeadCompletion(i:number,input:HTMLInputElement,visible=true){
  leadCompletion.value={measure:i,value:input.value,caret:input.selectionStart??input.value.length,visible,highlight:-1};
}
function focusLeadChord(i:number,event:FocusEvent){
  selectLeadMeasure(i);
  syncLeadCompletion(i,event.target as HTMLInputElement,false);
}
function updateLeadChord(i:number,event:Event){
  const input=event.target as HTMLInputElement;
  leadDrafts.value[i]=input.value;
  // Typing never opens a mandatory selection popup. Suggestions are opt-in.
  syncLeadCompletion(i,input,false);
}
function toggleLeadSuggestions(i:number){
  const input=leadChordInput(i);if(!input)return;
  const visible=!(leadCompletion.value.measure===i&&leadCompletion.value.visible);
  input.focus();syncLeadCompletion(i,input,visible);
}
function closeLeadCompletion(i:number){if(leadCompletion.value.measure===i)leadCompletion.value.visible=false;}
function finishLeadChord(i:number,event:FocusEvent){
  // Programmatic completion does not necessarily emit a native change event.
  commitInlineChord(i,event);closeLeadCompletion(i);
}
function chooseLeadChord(i:number,suggestion:string){
  const input=leadChordInput(i);if(!input)return;
  const completed=completeChordToken(input.value,input.selectionStart??input.value.length,suggestion);
  input.value=completed.value;
  leadDrafts.value[i]=completed.value;
  input.focus();input.setSelectionRange(completed.caret,completed.caret);
  syncLeadCompletion(i,input,false);
  commitInlineChord(i,{target:input} as unknown as Event);
  // Keep the same measure focused so a comma can introduce another chord.
}
function moveToLeadChord(i:number,direction:1|-1):boolean{
  const next=leadChordInput(i+direction);
  if(!next)return false;
  next.focus();next.select();
  return true;
}
function handleLeadChordKey(i:number,event:KeyboardEvent){
  const input=event.target as HTMLInputElement;
  if(event.key==='Tab'){
    const next=leadChordInput(i+(event.shiftKey?-1:1));
    if(!next)return; // Leave the lead-sheet grid normally at its ends.
    event.preventDefault();if(!commitInlineChord(i,event))return;closeLeadCompletion(i);
    next.focus();next.select();return;
  }
  if((event.key==='ArrowDown'||event.key==='ArrowUp')&&leadCompletion.value.measure===i&&leadCompletion.value.visible){
    const matches=chordCompletions(input.value,input.selectionStart??input.value.length);
    if(!matches.length)return;
    event.preventDefault();
    const current=leadCompletion.value.measure===i?leadCompletion.value.highlight:-1;
    const highlight=event.key==='ArrowDown'?(current+1)%matches.length:(current<=0?matches.length-1:current-1);
    leadCompletion.value={measure:i,value:input.value,caret:input.selectionStart??input.value.length,visible:true,highlight};return;
  }
  if(event.key==='Enter'){
    event.preventDefault();
    const state=leadCompletion.value;
    if(state.measure===i&&state.visible&&state.highlight>=0&&leadSuggestions.value[state.highlight]){
      chooseLeadChord(i,leadSuggestions.value[state.highlight]);return;
    }
    if(!commitInlineChord(i,event))return;closeLeadCompletion(i);moveToLeadChord(i,1);return;
  }
  if(event.key==='Escape'){
    event.preventDefault();cancelInlineChord(i,event);closeLeadCompletion(i);return;
  }
}
function cancelInlineChord(i:number,event:Event){
  const input=event.target as HTMLInputElement;
  delete leadDrafts.value[i];
  input.value=project.value.bars[i]?.chord??'';
  input.blur();
}
let noteMeasureRangeTimer:ReturnType<typeof setTimeout>|null=null;
function startNoteMeasureRangeHold(index:number){
 if(!measureEditOpen.value)return;
 cancelNoteMeasureRangeHold();
 noteMeasureRangeTimer=setTimeout(()=>{noteMeasureRangeTimer=null;beginMeasureHold(index);},550);
}
function cancelNoteMeasureRangeHold(){if(noteMeasureRangeTimer!==null)clearTimeout(noteMeasureRangeTimer);noteMeasureRangeTimer=null;}
function selectLeadMeasure(i:number){
  selectedBar.value=i;
  chosenSection.value=project.value.bars[i].section;
  overviewFocus.value=i;
}
function chordBeatLabels(chord:string):string{
  try{return chord.trim()?Array.from({length:project.value.beats},(_,beat)=>chordAt(chord,project.value.beats,beat)).join(' · '):'No harmony yet';}catch{return 'Invalid harmony';}
}

const structureOpen=ref(false);
const sectionLengths=ref<number[]>([]);
const structureTotal=computed(()=>sectionLengths.value.reduce((a,b)=>a+b,0));
function editStructure(){sectionLengths.value=sectionSpans(project.value).map(s=>s.measures);structureOpen.value=true;}
function addSection(){if(sectionLengths.value.length<26)sectionLengths.value.push(16);}
function removeSection(){if(sectionLengths.value.length>1)sectionLengths.value.pop();}
function applyStructure(){
  try{
    const previous=sectionSpans(project.value);
    const deleting=previous.some((s,i)=>i>=sectionLengths.value.length||s.measures>sectionLengths.value[i]);
    const hasScores=Boolean(project.value.generatedScore||project.value.importedScore||project.value.baseScore||Object.values(project.value.protectedBars).some(Boolean)||project.value.expressionRanges?.length);
    const warning=(deleting?'Shortening/removing sections deletes the affected measures, including any melody and chords. ':'')+
      (hasScores?'Generated/imported scores, protected-measure flags and expression ranges will be cleared. ':'')+
      'Apply this song structure?';
    if((deleting||hasScores)&&!window.confirm(warning))return;
    const next=resizeSections(project.value,sectionLengths.value);
    project.value=next;selectedBar.value=Math.min(selectedBar.value,next.bars.length-1);overviewFocus.value=selectedBar.value;
    overviewStart.value=1;overviewEnd.value=Math.min(16,next.bars.length);mapRangeAnchor.value=null;
    chosenSection.value=next.bars[selectedBar.value].section;
    chordEditorOpen.value=false;structureOpen.value=false;
    message.value=`Updated structure: ${sectionLengths.value.length} sections, ${next.bars.length} measures. Generate orchestra again before exporting.`;
  }catch(error){message.value=`Structure update rejected: ${String(error)}`;}
}
const overviewFocus=ref(0);
/** The fixed endpoint of a Shift+click range, or null before the first map selection. */
const mapRangeAnchor=ref<number|null>(null);
const overviewInstruments=computed(()=>INSTRUMENTS); // Include Voice even when its current role is Rest.
// The map filters its presentation, never the original measure indices used by editing actions.
const mapVisibleInstruments=computed(()=>orchestrationScope.value==='instrument'?[overviewMapInstrument.value]:orchestrationScope.value==='section'?instrumentsForGroup(project.value,selectedInstrumentGroup.value,overviewInstruments.value):overviewInstruments.value);
const overviewTargetHidden=computed(()=>!mapVisibleInstruments.value.includes(overviewInstrument.value));
const overviewTargetDescription=computed(()=>rosterDisplayName(overviewInstrument.value)+' · measures '+overviewStart.value+'–'+overviewEnd.value+(overviewTargetHidden.value?' · hidden by map filter':''));
const collapsedMapSections=ref<number[]>([]);
const mapSectionGroups=computed(()=>sectionSpans(project.value).map((span,sectionIndex)=>({
  ...span,sectionIndex,collapsed:collapsedMapSections.value.includes(span.start),
  visibleCount:collapsedMapSections.value.includes(span.start)?1:span.measures
})));
const mapVisibleMeasures=computed(()=>project.value.bars.flatMap((bar,index)=>{
  const section=mapSectionGroups.value.find(group=>index>=group.start&&index<group.start+group.measures);
  return section?.collapsed&&index!==section.start?[]:[{bar,index}];
})); // Hidden measures retain their original indices for editing and playback.
function toggleMapSection(start:number){
  collapsedMapSections.value=collapsedMapSections.value.includes(start)?collapsedMapSections.value.filter(i=>i!==start):[...collapsedMapSections.value,start];
}
// Validate the shared plan once per change, rather than once per map cell or
// performance tick. null explicitly retains the legacy section-based rules.
const plannedPhrasesByMeasure=computed(()=>phraseMeasureMap(project.value));
function effectiveRole(inst:Instrument,i:number):Role{return plannedEffectiveRole(project.value,inst,i,plannedPhrasesByMeasure.value[i]??null);}
function plannedRest(inst:Instrument,i:number):boolean{return plannedMeasureActive(project.value,inst,i,plannedPhrasesByMeasure.value[i]??null)===false;}
function mapRole(inst:Instrument,i:number):Role{return plannedRest(inst,i)?'rest':effectiveRole(inst,i);}
function roleOverridden(inst:Instrument,i:number){return Object.prototype.hasOwnProperty.call(project.value.measureRoles??{},`${inst}:${i}`);}
function violinTechnique(inst:Instrument,i:number):ViolinTechnique|undefined{return inst.startsWith('Violin')?plannedViolinTechnique(project.value,inst,i,plannedPhrasesByMeasure.value[i]??null):undefined;}
function articulationOverride(inst:Instrument,i:number):Articulation{return project.value.articulation?.overrides?.[`${inst}:${i}`]??'auto';}
function cellArticulation(inst:Instrument,i:number):string{
  if(plannedRest(inst,i))return project.value.protectedBars[`${inst}:${i}`]?'Protected notes':'Phrase rest';
  const phrase=plannedPhrasesByMeasure.value[i]??null;
  const explicit=project.value.articulation?.overrides?.[`${inst}:${i}`]??plannedArticulation(project.value,inst,i,phrase);
  if(inst.startsWith('Contrabass')&&effectiveRole(inst,i)==='bass'&&!explicit){
    const technique=plannedBassTechnique(project.value,inst,i,phrase);
    if(technique!=='traditional')return technique.replaceAll('_',' ');
  }
  if(inst.startsWith('Violin')&&effectiveRole(inst,i)==='chords'&&!explicit&&['tango_staccato','pizzicato'].includes(violinTechnique(inst,i)??'')){
    const beats=violinMarcatoBeatsFor(project.value,project.value.bars[i].section,inst as 'Violin I'|'Violin II').map(n=>n+1);
    return `${violinTechnique(inst,i)==='pizzicato'?'Pizz.':'Stacc.'}${beats.length?' ^'+beats.join(','):''}`;
  }
  const mode=measureArticulation(project.value,inst,i,phrase);
  return mode==='marcato_staccato'?'Marc.':mode==='staccato'?'Stacc.':mode==='legato'?(inst.startsWith('Violin')?'Arco':'Legato'):'—';
}
function cellLabel(inst:Instrument,i:number):string{
  const role=mapRole(inst,i);if(plannedRest(inst,i))return 'rest';
  const tech=violinTechnique(inst,i);
  if(inst.startsWith('Contrabass')&&role==='bass'){
    const technique=plannedBassTechnique(project.value,inst,i,plannedPhrasesByMeasure.value[i]??null);
    return technique==='traditional'?'bass':technique.replaceAll('_',' ');
  }
  return role==='chords'&&inst==='Piano'?(project.value.pianoFigures?.[project.value.bars[i].section]??'chords_up').replaceAll('_',' '):role==='chords'&&tech?tech.replaceAll('_',' '):role;
}
function focusOverview(inst:Instrument,i:number){
 overviewInstrument.value=inst;
 overviewFocus.value=i;overviewStart.value=i+1;overviewEnd.value=i+1;selectedBar.value=i;chosenSection.value=project.value.bars[i].section;
}
/** A plain click chooses an anchor; Shift+click extends that range. */
const measureSettingsOpen=ref(false);
const overviewSettingsTouched=new Set<RangeSettingField>();
let measureSettingsTrigger:HTMLElement|null=null;
function loadOverviewSettings(){
 const range=orchestrationMeasureRange(project.value.bars.length,overviewStart.value,overviewEnd.value);
 if(!range)return;
 const settings=readOrchestrationRangeSettings(project.value,overviewInstrument.value,...range);
 if(!overviewSettingsTouched.has('role'))overviewRole.value=settings.role;
 if(!overviewSettingsTouched.has('articulation'))overviewArt.value=settings.articulation;
 if(!overviewSettingsTouched.has('violin'))overviewTechnique.value=settings.violin;
 if(!overviewSettingsTouched.has('bass'))overviewBassTechnique.value=settings.bass;
}
function openSelectedMeasureSettings(trigger?:HTMLElement){
 measureSettingsTrigger=trigger??(document.activeElement instanceof HTMLElement?document.activeElement:null);
 overviewSettingsTouched.clear();loadOverviewSettings();measureSettingsOpen.value=true;
 void nextTick(()=>document.querySelector<HTMLElement>('.measure-settings-popup')?.focus({preventScroll:true}));
}
function closeSelectedMeasureSettings(){
 measureSettingsOpen.value=false;
 const target=measureSettingsTrigger;measureSettingsTrigger=null;
 void nextTick(()=>{if(target?.isConnected)target.focus({preventScroll:true});});
}
watch([overviewStart,overviewEnd],()=>{if(measureSettingsOpen.value)loadOverviewSettings();});
let measureSettingsTimer:ReturnType<typeof setTimeout>|null=null;
let suppressMeasureSettingsClick=false;
function cancelMeasureSettingsHold(){
  if(measureSettingsTimer!==null){clearTimeout(measureSettingsTimer);measureSettingsTimer=null;}
}
function openInstrumentMeasureSettings(inst:Instrument,i:number,event?:MouseEvent){
  event?.preventDefault();
  cancelMeasureSettingsHold();
  if(measureEditOpen.value){beginMeasureHold(i);return;}
  const keepRange=overviewInstrument.value===inst&&i+1>=overviewStart.value&&i+1<=overviewEnd.value&&overviewEnd.value>overviewStart.value;
  if(!keepRange)focusOverview(inst,i);
  openSelectedMeasureSettings(event?.currentTarget instanceof HTMLElement?event.currentTarget:undefined);
  suppressMeasureSettingsClick=true;
}
function startInstrumentMeasureHold(inst:Instrument,i:number){
  cancelMeasureSettingsHold();
  suppressMeasureSettingsClick=false;
  measureSettingsTimer=setTimeout(()=>{measureSettingsTimer=null;if(measureEditOpen.value)beginMeasureHold(i);else openInstrumentMeasureSettings(inst,i);},550);
}
function selectOverviewMapCell(inst:Instrument,i:number,event:Pick<MouseEvent,'shiftKey'>){
  if(suppressMeasureSettingsClick){suppressMeasureSettingsClick=false;return;}
  clearExtraArrangementParts(event.shiftKey);
  const selection=selectMapMeasure(mapRangeAnchor.value,i,project.value.bars.length,event.shiftKey);
  mapRangeAnchor.value=selection.anchor;
  if(!event.shiftKey)focusOverview(inst,i);
  else{
    overviewInstrument.value=inst;
    overviewFocus.value=i;
    selectedBar.value=i;
    chosenSection.value=project.value.bars[i].section;
  }
  overviewStart.value=selection.start;
  overviewEnd.value=selection.end;
  overviewNotice.value=event.shiftKey?`Selected ${inst}, measures ${selection.start}–${selection.end}. Choose settings and press Apply to range.`:'';
}
/** Measure headings can anchor/extend the same range for the currently selected instrument. */
function selectOverviewMeasureHeading(i:number,event:Pick<MouseEvent,'shiftKey'>){
  selectOverviewMapCell(overviewInstrument.value,i,event);
  selectLeadMeasure(i);
}
/** Manual From/To edits establish the From field as the next Shift+click anchor. */
/** Set the editable measure range from a contiguous song-structure section. */
function selectOverviewSectionRange(sectionIndex:number){
  const span=sectionSpans(project.value)[sectionIndex];
  if(!span)return;
  overviewStart.value=span.start+1;
  overviewEnd.value=span.start+span.measures;
  mapRangeAnchor.value=span.start;
  overviewFocus.value=span.start;
  selectedBar.value=span.start;
  chosenSection.value=project.value.bars[span.start].section;
  overviewNotice.value=`Selected section ${sectionLetter(sectionIndex)}, measures ${overviewStart.value}–${overviewEnd.value}. Press Apply to update the range.`;
}
function anchorMapRangeFromInput(){
  const n=Number(overviewStart.value);
  if(Number.isFinite(n))mapRangeAnchor.value=Math.max(0,Math.min(project.value.bars.length-1,Math.floor(n)-1));
}
function onMapCellDoubleClick(inst:Instrument,i:number,event:MouseEvent){
  if(!event.shiftKey)openMapCellNotes(inst,i);
}
function onMapCellEnter(inst:Instrument,i:number,event:KeyboardEvent){
  if(event.shiftKey)selectOverviewMapCell(inst,i,event);
  else openMapCellNotes(inst,i);
}

/** The map's single click edits orchestration; a double click or Enter opens exact notes. */
function openMapCellNotes(inst:Instrument,i:number){focusOverview(inst,i);openNoteEditor(inst,i);}
function returnToMap(){
  if(returnFromScoreEdit())return;
  noteFocusMode.value=false;noteFocusMore.value=false;
  const inst=noteInst.value,i=selectedBar.value;
  arrangementView.value='map';focusOverview(inst,i);active.value='arrange';
  void nextTick(()=>document.querySelector<HTMLButtonElement>(`.song-cell[data-map-measure="${i}"][data-map-instrument="${inst}"]`)?.focus());
}
/** Shortcuts work when the editor or its note/attack buttons have focus.
 * Native inputs, select boxes, contenteditable regions and modified browser keys
 * always retain their own keyboard behavior. */
function editorKeyAction(event:KeyboardEvent,editor:EditorKind){
  const target=event.target as HTMLElement|null;
  return resolveEditorShortcut(editor,event.key,{
    altKey:event.altKey,ctrlKey:event.ctrlKey,metaKey:event.metaKey,shiftKey:event.shiftKey,
    isComposing:event.isComposing,defaultPrevented:event.defaultPrevented,
    editable:!!target?.closest('input,textarea,select,[contenteditable]'),
    buttonFocused:!!target?.closest('button,[role="button"]')
  });
}
function handleNoteEditorKey(event:KeyboardEvent){
  if(event.key==='Escape'&&(noteDrag||gridBrushPointer||quickDraft.value)){
    event.preventDefault();
    cancelNoteDrag();
    cancelGridBrush();
    quickDraft.value=null;
    return;
  }
  if(pendingKeyChange.value||newSongOpen.value)return;
  if((typeof noteEditorTab!=='undefined'&&!['notes','score'].includes(noteEditorTab.value))||(event.target as HTMLElement|null)?.closest?.('[role=tab]'))return;
  const action=editorKeyAction(event,'notes');if(!action)return;
  if(action==='escape'){
    event.preventDefault();
    if(noteDetailsPopup.value)noteDetailsPopup.value=false;
    else if(noteFocusMore.value)noteFocusMore.value=false;
    else if(noteFocusMode.value)exitNoteFocusMode();
    else returnToMap();
  }else if(action==='previousMeasure'&&selectedBar.value>0){event.preventDefault();openNoteEditor(noteInst.value,selectedBar.value-1);}
  else if(action==='nextMeasure'&&selectedBar.value<project.value.bars.length-1){event.preventDefault();openNoteEditor(noteInst.value,selectedBar.value+1);}
  else if(action==='loop'){event.preventDefault();void toggleNoteLoop();}
  else if(action==='delete'&&selectedEvent.value){event.preventDefault();deleteSelectedNote();}
  else if((action==='previous'||action==='next')&&noteMeasure.value.length){
    event.preventDefault();
    const count=noteMeasure.value.length;
    const index=noteSelected.value<0?(action==='next'?0:count-1):Math.max(0,Math.min(count-1,noteSelected.value+(action==='next'?1:-1)));
    selectNoteEvent(index);
    focusSelectedNoteButton();
  }else if((action==='shorten'||action==='lengthen')&&selectedEvent.value){
    event.preventDefault();changeNoteDuration(action==='lengthen'?0.25:-0.25);
  }else if((action==='pitchUp'||action==='pitchDown')&&selectedEvent.value){
    event.preventDefault();
    const pitch=selectedEvent.value.pitch+(action==='pitchUp'?1:-1);
    if(pitch<noteCtx.value.range[0]||pitch>noteCtx.value.range[1])message.value='Selected pitch is at the instrument register limit.';
    else updateSelectedNote('pitch',String(pitch));
  }
}
function focusSelectedNoteButton(){
  void nextTick(()=>{
    const index=noteSelected.value;
    if(index>=0)noteEditorRegion.value?.querySelectorAll<HTMLButtonElement>('.note-event-button')[index]?.focus({preventScroll:true});
    else noteEditorRegion.value?.focus({preventScroll:true});
  });
}
function focusLeadMelody(i:number){
  selectLeadMeasure(i);
  leadMeasureEditorOpen.value=true;
  void nextTick(()=>document.querySelector<HTMLTextAreaElement>('[data-lead-melody]')?.focus());
}
function applyOverviewRange(){
 const range=orchestrationMeasureRange(project.value.bars.length,overviewStart.value,overviewEnd.value);
 if(!range){overviewNotice.value='Invalid measure range';return;}
 const [start,end]=range,inst=overviewInstrument.value;
 const changed=applyOrchestrationRangeSettings(project.value,inst,start,end,
  {role:overviewRole.value,articulation:overviewArt.value,violin:overviewTechnique.value,bass:overviewBassTechnique.value},overviewSettingsTouched);
 if(!changed){overviewNotice.value='No settings changed.';return;}
 project.value.generatedScore=mergeScores(project.value,generate(project.value));
 overviewNotice.value=`Applied settings to ${inst}, measures ${start+1}–${end+1}. Unprotected notes have been regenerated; protected manual measures are retained.`;
 selectedBar.value=start;overviewSettingsTouched.clear();loadOverviewSettings();
}
function applyOverviewSection(){const index=project.value.bars.findIndex(b=>b.section===chosenSection.value);const positions=project.value.bars.map((b,i)=>b.section===chosenSection.value&&(i>0||!pickupBeats.value)?i:-1).filter(i=>i>=0);if(index<0||!positions.length)return;const begin=Math.min(...positions),finish=Math.max(...positions);if(positions.length!==finish-begin+1){overviewNotice.value='Section is non-contiguous. Select a measure range instead.';return;}overviewStart.value=begin+1;overviewEnd.value=finish+1;mapRangeAnchor.value=begin;applyOverviewRange();}
const bar=computed(()=>project.value.bars[selectedBar.value]);const melodyString=computed(()=>bar.value.melody.map(n=>`${midiName(n.pitch)}:${n.duration}@${n.start}`).join(' '));const melodyText=ref('');watch(selectedBar,()=>melodyText.value=melodyString.value,{immediate:true});watch(()=>project.value.bars[selectedBar.value]?.melody,()=>melodyText.value=melodyString.value,{deep:true});
function setLeadMelodyNotes(notes:Note[]){
  const valid=notes.every(n=>Number.isInteger(n.pitch)&&n.pitch>=0&&n.pitch<=127&&
    Number.isFinite(n.start)&&Number.isFinite(n.duration)&&n.start>=0&&n.duration>=0.25&&n.start+n.duration<=project.value.beats+1e-8);
  if(!valid){message.value='Invalid lead melody note timing';return;}
  project.value={...project.value,bars:project.value.bars.map((bar,i)=>i===selectedBar.value?{...bar,melody:notes.map(n=>({...n}))}:bar)};
}
function setMelody(){const notes:Note[]=[];const tokens=melodyText.value.trim().split(/\s+/).filter(Boolean);let next=0;for(const token of tokens){const m=token.match(/^([A-Ga-g][#b]?-?\d+)(?::([\d.]+))?(?:@([\d.]+))?$/);if(!m){message.value=`Invalid note: ${token}. Example: D5:1@0`;return;}const pitch=parsePitch(m[1]);if(pitch===null)continue;const duration=Number(m[2]??1),start=m[3]===undefined?next:Number(m[3]);if(!Number.isFinite(duration)||duration<=0||start<0||start+duration>project.value.beats+0.00001){message.value=`Invalid timing: ${token}`;return;}notes.push({pitch,start,duration});next=start+duration;}bar.value.melody=notes;message.value=`Updated melody in bar ${selectedBar.value+1}. Regenerate to apply.`;}
function setPhraseOrchestraStyle(phrase:Phrase,value:string){
 const key=phraseStyleKey(phrase);
 const styles={...project.value.phraseStyles};
 if(isOrchestraStyle(value))styles[key]=value;else delete styles[key];
 project.value.phraseStyles=styles;
}
function setSectionOrchestraStyle(section:string,value:string){
 const styles={...project.value.sectionStyles};
 if(isOrchestraStyle(value))styles[section]=value;
 else delete styles[section];
 project.value.sectionStyles=styles;
}
const reviewOpen=ref(false);
const reviewAudioResults=ref<Record<string,{rms:number;peak:number;frames:number}>>({});
let reviewMeterCleanup:(()=>void)|undefined;
const reviewCloseButton=ref<HTMLButtonElement>();
const arrangementReviewButton=ref<HTMLButtonElement>();
let reviewFromToolbar=false;
function stopReviewMeter(){const cleanup=reviewMeterCleanup;reviewMeterCleanup=undefined;cleanup?.();}
function startReviewMeter(context:AudioContext,parts:Instrument[],output:GainNode){
 stopReviewMeter();
 const rows=parts.filter(inst=>!midiPianoAvailable(inst)).map(inst=>{
  const analyser=context.createAnalyser();analyser.fftSize=2048;
  const bus=context.createGain();bus.connect(output);bus.connect(analyser);
  const players=usesModeledAudio(inst)?[]:[instrumentSynth(inst),samplePlayers.get(inst),pizzicatoPlayers.get(inst),pizzicatoAlternates.get(inst),pizzicatoSoftPlayers.get(inst)].filter(v=>v!==undefined);
  for(const player of players)player.connect(analyser);
  return {inst,analyser,bus,players,buffer:new Float32Array(analyser.fftSize),sum:0,count:0,peak:0};
 });
 const tick=()=>{
  const results:Record<string,{rms:number;peak:number;frames:number}>={};
  for(const row of rows){
   row.analyser.getFloatTimeDomainData(row.buffer);
   for(const sample of row.buffer){row.sum+=sample*sample;row.peak=Math.max(row.peak,Math.abs(sample));row.count++;}
   results[row.inst]={rms:20*Math.log10(Math.max(1e-8,Math.sqrt(row.sum/row.count))),peak:20*Math.log10(Math.max(1e-8,row.peak)),frames:row.count};
  }
  reviewAudioResults.value=results;
 };
 const timer=setInterval(tick,40);
 reviewMeterCleanup=()=>{clearInterval(timer);for(const row of rows){for(const player of row.players)player.disconnect(row.analyser);row.bus.disconnect();row.analyser.disconnect();}};
 return new Map(rows.map(row=>[row.inst,row.bus]));
}
const reviewScope=ref<'all'|'part'|'range'>('all');
const reviewCategory=ref('all');
const reviewStyle=ref(true);
const reviewStructural=ref(false);
const reviewShowDismissed=ref(false);
const reviewProtected=ref(false);
const reviewFindings=shallowRef<Diagnostic[]>([]);
const reviewSelected=ref<string[]>([]);
let reviewSnapshot='';
function scanArrangementReview(){
 reviewSnapshot=JSON.stringify(project.value);
 reviewFindings.value=diagnoseArrangement(project.value,sourceScore.value,{includeStyle:reviewStyle.value,includeStructural:reviewStructural.value,showDismissed:reviewShowDismissed.value,...(reviewScope.value==='part'?{instrument:noteInst.value}:reviewScope.value==='range'?{from:noteLoopFrom.value-1,to:noteLoopTo.value-1}:{})});
 reviewSelected.value=[];reviewFeedback.value='';
}
function openArrangementReviewFromToolbar(){
 if(arrangementDraft.value)return;
 reviewFromToolbar=true;
 openArrangementReview();
}
function openArrangementReview(){
 closeSongSettings();reviewProtected.value=false;reviewAudioResults.value={};reviewOpen.value=true;scanArrangementReview();
 void nextTick(()=>reviewCloseButton.value?.focus());
}
function closeArrangementReview(restoreFocus=true){
 stopQuickAudition();stopReviewMeter();reviewOpen.value=false;reviewSelected.value=[];reviewProtected.value=false;
 const fromToolbar=reviewFromToolbar;reviewFromToolbar=false;
 if(restoreFocus)void nextTick(()=>{if(fromToolbar&&arrangementReviewButton.value)arrangementReviewButton.value.focus();else document.querySelector<HTMLElement>('.header-settings')?.focus();});
}
const reviewFeedback=ref('');
const reviewVisible=computed(()=>reviewFindings.value.filter(issue=>reviewCategory.value==='all'||issue.category===reviewCategory.value));
function reviewCanApply(issue:Diagnostic){return canRefineArrangementFinding(project.value,sourceScore.value,issue,reviewProtected.value);}
function dismissReviewIssue(issue:Diagnostic){
 project.value={...project.value,dismissedArrangementFindings:[...new Set([...(dismissedReviewIds(project.value)),issue.id])]};scanArrangementReview();
}
function restoreReviewIssue(issue:Diagnostic){
 project.value={...project.value,dismissedArrangementFindings:(dismissedReviewIds(project.value)).filter(id=>id!==issue.id)};scanArrangementReview();
}
function selectReviewSuggestions(){reviewSelected.value=reviewVisible.value.filter(reviewCanApply).map(issue=>issue.id);}
async function auditionArrangementReview(after:boolean){
 if(quickAuditionPlaying.value){stopQuickAudition();return;}
 if(JSON.stringify(project.value)!==reviewSnapshot){scanArrangementReview();reviewFeedback.value='Arrangement changed. Select findings from the new scan.';return;}
 const selected=reviewFindings.value.filter(issue=>reviewSelected.value.includes(issue.id)&&reviewCanApply(issue));
 if(!selected.length)return;
 stopPlayback();const session=++quickAuditionSession;
 try{
  const p=after?refineArrangement(project.value,sourceScore.value,selected,reviewProtected.value):project.value;
  const written=after?p.generatedScore??sourceScore.value:sourceScore.value;
  const first=Math.min(...selected.map(i=>i.measure)),last=Math.min(p.bars.length-1,first+7,Math.max(...selected.map(i=>i.measure)));
  const playback=draftAuditionEvents(p,adaptTransposedScore(written,p),selected[0].instrument,first,last,rehearsalSpeed.value,true);
  Tone=await startAudioFromGesture();
  if(session!==quickAuditionSession||!reviewOpen.value)return;
  await prepareSamples([...new Set(playback.events.map(event=>event.instrument))]);
  if(session!==quickAuditionSession||!reviewOpen.value)return;
  const transport=Tone.getTransport();transport.stop();transport.cancel();transport.position=0;transport.bpm.value=p.bpm;
  const output=(Tone.getContext().rawContext as AudioContext).createGain();output.connect((Tone.getContext().rawContext as AudioContext).destination);
  quickAuditionOutput=output;quickAuditionPlaying.value=true;
  reviewAudioResults.value={};
  const meters=startReviewMeter((Tone.getContext().rawContext as AudioContext),[...new Set(playback.events.map(event=>event.instrument))],output);
  for(const {instrument,note,event,onset,duration} of playback.events)transport.scheduleOnce(time=>{
   if(session===quickAuditionSession)renderArrangementNote(instrument,note,event,duration,time,1,{project:p,output:meters.get(instrument)??output,review:true});
  },onset);
  transport.start('+0.05');quickAuditionTimer=setTimeout(()=>{if(session===quickAuditionSession)stopQuickAudition();},playback.length*1000+150);
  reviewFeedback.value=(after?'Proposed':'Original')+' arrangement · measures '+(first+1)+'–'+(last+1);
 }catch(error){stopQuickAudition();reviewFeedback.value='Review audition failed: '+String(error);}
}
function applyArrangementReview(){
 if(JSON.stringify(project.value)!==reviewSnapshot){scanArrangementReview();reviewFeedback.value='Arrangement changed. Select findings from the new scan.';return;}
 const selected=reviewFindings.value.filter(issue=>reviewSelected.value.includes(issue.id)&&reviewCanApply(issue));
 if(!selected.length)return;
 try{
  stopPlayback();
  const next=refineArrangement(project.value,sourceScore.value,selected,reviewProtected.value);
  project.value=next;
  scanArrangementReview();
  reviewFeedback.value=selected.some(issue=>issue.voicing||issue.patch?.pitch!==undefined||issue.patch?.start!==undefined)?'Applied selected structural and expression refinements.':'Applied selected expression refinements; pitches and written rhythm preserved.';
 }catch(error){reviewFeedback.value=error instanceof Error?error.message:String(error);}
}
function visitReviewIssue(issue:Diagnostic){closeArrangementReview(false);openNoteEditor(issue.instrument,issue.measure);}
function regenerate(){
 stopPlayback();
 const harmony=fillChordsBeforeGenerate(project.value);
 project.value=regenerateActiveArrangement(harmony.project);
 const chordSummary=chordSuggestionSummary(harmony.suggestions);
 message.value=`Generated ${scoreStats(project.value.generatedScore!)} notes across ${activeRoster.value.length} parts. Protected measures retained.`
  +(chordSummary?` Guessed chords in ${harmony.suggestions.length} blank measures (${chordSummary}).`:'');
}
function setRole(inst:Instrument,e:Event){
  const sec=chosenSection.value;
  project.value.roles[sec]??={};
  project.value.roles[sec][inst]=(e.target as HTMLSelectElement).value as Role;
  if(inst.startsWith('Voice')&&project.value.roles[sec][inst]==='melody'&&(project.value.instrumentSettings?.[inst]?.activity??0)===0){project.value.instrumentSettings??={};project.value.instrumentSettings[inst]={...project.value.instrumentSettings[inst],activity:0.9};}
  project.value.generatedScore=mergeScores(project.value,generate(project.value));
  message.value=inst==='Violin II'&&project.value.roles[sec]?.['Violin II']==='harmony'&&project.value.roles[sec]?.['Violin I']==='melody'
    ? `Violin II harmony generated from Violin I's melody in section ${sec}. Protected manual measures remain unchanged.`
    : `${inst} role updated in section ${sec}; unprotected parts regenerated.`;
}
function setProtected(inst:Instrument,b:number,v:boolean){project.value.protectedBars[`${inst}:${b}`]=v;}
async function exportMxl(){
  try{
    const xml=exportMusicXml(project.value,score.value);
    const problems=validateMusicXmlDurations(xml,project.value.beats,activeRoster.value.length,pickupBeats.value);
    if(problems.length){message.value='MusicXML validation failed: '+problems.slice(0,3).join('; ');return;}
    const blob=await exportCompressedMusicXml(project.value,score.value);
    download(blob,`${project.value.title.replace(/[^a-z0-9-]+/gi,'-')}.mxl`,'application/vnd.recordare.musicxml');
    message.value='Compressed MusicXML (.mxl) exported. This is not a native MuseScore .mscz file.';
  }catch(err){message.value=`MXL export failed: ${String(err)}`;}
}
async function exportMscz(onlyInstrument?:string){
  try{
    const blob=await exportMuseScoreMscz(project.value,score.value,onlyInstrument);
    download(blob,`${project.value.title.replace(/[^a-z0-9-]+/gi,'-')}${onlyInstrument?'-'+onlyInstrument.replace(/[^a-z0-9-]+/gi,'-'):''}.mscz`,'application/vnd.musescore.mscz');
    message.value='Experimental MuseScore .mscz exported. Check notation in MuseScore; complex rhythms and overlapping voices may not be preserved.';
  }catch(err){message.value=`MSCZ export failed: ${String(err)}`;}
}
function exportXml(){try{const xml=exportMusicXml(project.value,score.value);const problems=validateMusicXmlDurations(xml,project.value.beats,activeRoster.value.length,pickupBeats.value);if(problems.length){message.value='MusicXML validation failed: '+problems.slice(0,3).join('; ');return;}download(xml,`${project.value.title.replace(/[^a-z0-9-]+/gi,'-')}.musicxml`,'application/vnd.recordare.musicxml+xml');message.value='MusicXML exported; all instrument-measures passed rhythmic validation.';}catch(err){message.value=`Export failed: ${String(err)}`;}}
function exportGuitarTabXml(){
 try{
  const xml=exportMusicXml(project.value,score.value,{guitarTab:true});
  const problems=validateMusicXmlDurations(xml,project.value.beats,activeRoster.value.length,pickupBeats.value);
  if(problems.length){message.value='MusicXML validation failed: '+problems.slice(0,3).join('; ');return;}
  download(xml,`${project.value.title.replace(/[^a-z0-9-]+/gi,'-')}-with-guitar-tab.musicxml`,'application/vnd.recordare.musicxml+xml');
  message.value='MusicXML exported with guitar TAB where the score has a playable string assignment.';
 }catch(err){message.value=`Export failed: ${String(err)}`;}
}
function exportAbcLead(){try{const filename=(project.value.title.replace(/[^a-z0-9-]+/gi,'-')||'tango').toLowerCase();download(exportAbc(project.value,score.value),filename+'-lead-sheet.abc','text/vnd.abc');message.value='ABC lead sheet exported.';}catch(err){message.value='ABC export failed: '+String(err);}}
async function saveCompressedProject(){try{await saveProject(project.value,true);message.value='Compressed portable project exported.';}catch(error){message.value='Project export failed: '+String(error);}}
async function exportForMobileSheets(){try{const filename=(project.value.title.replace(/[^a-z0-9-]+/gi,'-')||'tango').toLowerCase();const bundle=await exportMobileSheetsBundle(project.value,score.value);download(bundle,filename+'-mobilesheets.zip','application/zip');message.value='MobileSheets bundle exported. Extract the ZIP, then import the individual ABC files into MobileSheets.';}catch(err){message.value='MobileSheets export failed: '+String(err);}}
async function importFile(e:Event){
  const files=Array.from((e.target as HTMLInputElement).files??[]);const file=files[0];if(!file)return;
  try{
    pendingEnsemble.value=[];
    pending.value=[];pendingChords.value=[];pendingKeys.value=[];
    pendingParsed.value=null;pendingSourceName.value='';pendingSourceXml.value='';
    if(importContext.value==='project'&&!/\.tango(?:\.json|\.zip)?$/i.test(file.name))throw Error('Choose a portable Tango project');
    if(importContext.value!=='project'&&/\.tango(?:\.json|\.zip)?$/i.test(file.name))throw Error('Open portable projects from File');
    if(files.length>1){
      if(files.some(f=>/\.tango(?:\.json|\.zip)?$/i.test(f.name)))throw Error('Choose score files only for ensemble import');
      pendingEnsemble.value=await Promise.all(files.map(async f=>({name:f.name,parsed:(await readScoreImport(f)).parsed})));
      importDialogOpen.value=true;return;
    }
    if(/\.tango(?:\.json|\.zip)?$/i.test(file.name)){
      await flushAutosave();const imported=await loadProject(file);await adoptLocalSong(imported);
      structureOpen.value=false;active.value='arrange';message.value='Portable project imported as a separate local song.';closeImportDialog();
    }else{
      const result=await readScoreImport(file),parsed=result.parsed;
      pendingParsed.value=parsed;pendingSourceName.value=file.name;pendingSourceXml.value=result.sourceXml;
      pending.value=parsed.parts.map(part=>({name:part.name,notes:part.notes}));
      pendingChords.value=parsed.chords;pendingKeys.value=parsed.keys;importMode.value=importContext.value==='lead'?'melody':'merge';
      message.value=`Parsed ${parsed.measureCount} measures and ${parsed.parts.length} ${result.format.toUpperCase()} part(s). Review alignment, protected notes and optional harmony suggestions before applying.`;
    }
    if(pending.value.length)importDialogOpen.value=true;
  }catch(err){message.value=`Import failed: ${String(err)}`;}
  finally{(e.target as HTMLInputElement).value='';}
}
function applyImport(){if(!pending.value.length||importMode.value==='merge')return;if(importMode.value==='melody'){if(pendingChords.value.length)pendingChords.value.forEach((c,i)=>{if(c?.trim()&&project.value.bars[i])project.value.bars[i].chord=c;});if(pendingKeys.value.length){project.value.sectionKeys??={};const assigned=new Set<string>();pendingKeys.value.forEach((key,i)=>{const sec=project.value.bars[i]?.section;if(sec&&key&&!assigned.has(sec)){project.value.sectionKeys![sec]=key;assigned.add(sec);}});}const notes=pending.value[selectedTrack.value]?.notes??[];const needed=Math.ceil((Math.max(0,...notes.map(n=>n.start+n.duration)))/project.value.beats);while(project.value.bars.length<needed)project.value.bars.push({chord:'',melody:[],section:project.value.bars.at(-1)?.section??'A'});project.value.bars.forEach((b,i)=>b.melody=notes.filter(n=>Math.floor(n.start/project.value.beats)===i).map(n=>({...n,start:n.start-i*project.value.beats})));message.value=`Imported ${notes.length} melody notes. Set chords and sections, then generate.`;}else{project.value.importedScore=transposeScore(scoreFromParts(pending.value),-(project.value.transposeSemitones??0));let count=0;for(const inst of INSTRUMENTS)for(let b=0;b<project.value.bars.length;b++){const old=(project.value.generatedScore?.[inst]??[]).filter(n=>Math.floor(n.start/project.value.beats)===b).map(n=>[n.pitch,n.start,n.duration]);const incoming=(project.value.importedScore[inst]??[]).filter(n=>Math.floor(n.start/project.value.beats)===b).map(n=>[n.pitch,n.start,n.duration]);if(JSON.stringify(old)!==JSON.stringify(incoming)){setProtected(inst,b,true);count++;}}message.value=`Imported edited score; ${count} instrument-measures marked protected. Review before regenerating.`;}pending.value=[];pendingChords.value=[];pendingKeys.value=[];importDialogOpen.value=false;}

function fillMissingPart(inst:Instrument){
 try{
  const choice=window.prompt('Generate missing upper-staff chords in selected measures '+overviewStart.value+'–'+overviewEnd.value+'. Rhythm: four, two, syncopa, bass, section','four');
  if(choice===null)return;
  if(!['four','two','syncopa','bass','section'].includes(choice))throw Error('Choose four, two, syncopa, bass or section');
  const result=completeMissingAccompaniment(project.value,inst,choice as AccompanimentRhythm,overviewStart.value-1,overviewEnd.value-1);
  if(!result.filled.length){message.value='No eligible measures with known harmony. '+result.skipped.length+' measures lack chords.';return;}
  if(!window.confirm('Generate upper-staff chords in measures '+result.filled.map(i=>i+1).join(', ')+'? Existing notes are preserved. '+result.skipped.length+' measures without chords are skipped.'))return;
  project.value=result.project;message.value='Completed '+result.filled.length+' measures for '+inst+'.';
 }catch(error){message.value='Accompaniment generation failed: '+String(error);}
}
async function applyEnsembleImport(next:Project){
 try{await flushAutosave();stopPlayback();project.value=next;selectedBar.value=0;overviewFocus.value=0;overviewStart.value=1;overviewEnd.value=Math.min(8,next.bars.length);chosenSection.value=next.bars[0]?.section??'A';closeImportDialog();message.value='Ensemble imported. Undo last MusicXML merge restores the previous song.';}catch(error){message.value='Import failed: '+String(error);}
}
async function applyMusicXmlMerge(plan:MergePlan){
 const parsed=pendingParsed.value;
 if(!parsed)return;
 try{
  const review=previewMerge(project.value,parsed,plan);
  const expected=plan.mode==='lead'?
   `The imported score defines ${parsed.measureCount} measures (currently ${project.value.bars.length}). Original material without a reliable match remains in the recoverable backup.`:
   `The existing ${project.value.bars.length}-measure structure stays unchanged.`;
  const warnings=review.conflicts.slice(0,3).join('\n');
  const okay=window.confirm(`Apply reviewed MusicXML merge?\n\n${expected}\n${review.matched} mapped measures; ${review.uncertain} uncertain/unmapped. ${review.changes} proposed changes.\n${warnings}\n\nThe complete existing song, protected parts and difficulty editions will be archived for Undo. Only explicit note choices may replace protected material.`);
  if(!okay)return;
  await flushAutosave();
  const changed=applyReviewedMerge(project.value,parsed,plan);
  changed.importReference={sourceName:pendingSourceName.value,sourceXml:pendingSourceXml.value,
    plan:JSON.parse(JSON.stringify(plan)) as MergePlan,savedAt:new Date().toISOString()};
  project.value=changed;
  selectedBar.value=0;overviewFocus.value=0;overviewStart.value=1;overviewEnd.value=Math.min(8,changed.bars.length);
  chosenSection.value=changed.bars[0]?.section??'A';noteSelected.value=-1;
  closeImportDialog();
  message.value=`MusicXML merge applied: ${changed.bars.length} measures. Original arrangement saved for Undo in Files. ${review.uncertain} mapping decisions may need review.`;
 }catch(error){message.value='MusicXML merge could not be applied: '+String(error);}
}
function keepMusicXmlReference(plan:MergePlan){
 if(!pendingParsed.value)return;
 project.value={...project.value,importReference:{
   sourceName:pendingSourceName.value,sourceXml:pendingSourceXml.value,
   plan:JSON.parse(JSON.stringify(plan)) as MergePlan,savedAt:new Date().toISOString()
 }};
 closeImportDialog();message.value='MusicXML alignment saved as a reference in this Tango project. No notes were changed.';
}
function revertMusicXmlMerge(){
 if(!project.value.importMergeBackup)return;
 if(!window.confirm('Restore the entire song as it was before the last MusicXML merge? Changes made after that merge will be lost.'))return;
 try{
  const restored=undoReviewedMerge(project.value);
  selectProjectInEditor(restored);
  message.value='Restored the song from the MusicXML merge backup.';
 }catch(error){message.value='Unable to restore merge backup: '+String(error);}
}
function closeSongSettings(){projectDrawerOpen.value=false;}
const importContext=ref<'project'|'lead'|'arrange'|'instrument'>('arrange');
const importDestination=ref<Instrument>();
function openContextImport(context:typeof importContext.value,destination?:Instrument){closeImportDialog();importContext.value=context;importDestination.value=destination;importMode.value=context==='lead'?'melody':'merge';selectedTrack.value=0;importDialogOpen.value=true;}
function closeImportDialog(){importContext.value='arrange';importDestination.value=undefined;pendingEnsemble.value=[];importDialogOpen.value=false;pending.value=[];pendingChords.value=[];pendingKeys.value=[];pendingParsed.value=null;pendingSourceName.value='';pendingSourceXml.value='';}
function trapModalTab(event:KeyboardEvent){
  if(event.key!=='Tab')return;
  const root=event.currentTarget as HTMLElement;
  const items=[...root.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>el.getClientRects().length>0);
  if(!items.length)return;
  const first=items[0],last=items[items.length-1];
  if(event.shiftKey&&(document.activeElement===first||document.activeElement===root||!root.contains(document.activeElement))){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&(document.activeElement===last||!root.contains(document.activeElement))){event.preventDefault();first.focus();}
}
watch(projectDrawerOpen,opened=>{if(opened){importDialogOpen.value=false;void nextTick(()=>document.querySelector<HTMLElement>('#song-settings-modal .modal-close')?.focus());}});
watch(importDialogOpen,opened=>{if(opened){projectDrawerOpen.value=false;void nextTick(()=>document.querySelector<HTMLElement>('#import-workflow-modal .modal-close')?.focus());}});

// Separate browser synthesizers give each orchestra part an individual timbre.
// These are lightweight synthesized patches, not General MIDI sample banks.
const instrumentSynths=new Map<string,PolySynth>();
function instrumentSynth(inst:string):PolySynth{
  const existing=instrumentSynths.get(inst);if(existing)return existing;
  const name=inst.toLowerCase();
  const oscillator=name.includes('violin')?'sawtooth':name.includes('bass')?'triangle':name.includes('piano')?'triangle':'sine';
  const attack=name.includes('violin')?0.08:0.008;
  const release=name.includes('violin')?0.32:name.includes('bass')?0.18:0.12;
  const voice=new Tone.PolySynth(Tone.Synth,{oscillator:{type:oscillator as 'sine'|'square'|'triangle'|'sawtooth'},envelope:{attack,decay:name.includes('violin')?0.045:0.12,sustain:name.includes('violin')?0.93:0.72,release}}).connect(arrangementRoom());
  voice.volume.value=-7+instrumentGainDb(inst);
  instrumentSynths.set(inst,voice);
  return voice;
}
// Playback mix is a device preference, not a change to written note velocities.
const mixStorageKey='tango-arranger-instrument-mix-v1';
function readInstrumentMix():Record<string,number>{
 try{
  const saved=JSON.parse(localStorage.getItem(mixStorageKey)||'{}') as Record<string,unknown>;
  return Object.fromEntries(Object.entries(saved).filter(([,v])=>typeof v==='number'&&Number.isFinite(v)&&v>=-18&&v<=12)) as Record<string,number>;
 }catch{return {};}
}
const instrumentMix=ref<Record<string,number>>(readInstrumentMix());
function instrumentGainDb(inst:string):number{
 return instrumentMix.value[inst]??(inst.toLowerCase().includes('violin')?5:0);
}
function updateInstrumentGain(inst:string,event:Event){
 const value=Number((event.target as HTMLInputElement).value);
 if(!Number.isFinite(value))return;
 instrumentMix.value={...instrumentMix.value,[inst]:Math.max(-18,Math.min(12,value))};
 try{localStorage.setItem(mixStorageKey,JSON.stringify(instrumentMix.value));}catch{/* Private browsing may deny storage. */}
 const sampler=samplePlayers.get(inst);if(sampler)sampler.volume.value=-5+instrumentGainDb(inst);
 setArcoSustainGain(inst,-5+instrumentGainDb(inst));
 setBowedInputGain(inst,instrumentGainDb(inst));
 if(Tone&&inst.startsWith('Bandoneon'))setBandoneonGain(Tone.getContext().rawContext as AudioContext,inst,instrumentGainDb(inst));
 if(Tone&&isGuitarPart(inst))setGuitarGain(Tone.getContext().rawContext as AudioContext,inst,instrumentGainDb(inst));
 if(Tone&&isVoiceGuidePart(inst))setVoiceGuideGain(Tone.getContext().rawContext as AudioContext,inst,instrumentGainDb(inst));
 for(const players of [pizzicatoPlayers,pizzicatoAlternates,pizzicatoSoftPlayers]){const pizz=players.get(inst);if(pizz)pizz.volume.value=-5+instrumentGainDb(inst);}
 const voice=instrumentSynths.get(inst);if(voice)voice.volume.value=-7+instrumentGainDb(inst);
}
function resetInstrumentMix(){
 instrumentMix.value={};
 if(Tone)for(const inst of projectInstruments(project.value)){
  setBowedInputGain(inst,instrumentGainDb(inst));
  if(inst.startsWith('Bandoneon'))setBandoneonGain(Tone.getContext().rawContext as AudioContext,inst,instrumentGainDb(inst));
  if(isGuitarPart(inst))setGuitarGain(Tone.getContext().rawContext as AudioContext,inst,instrumentGainDb(inst));
  if(isVoiceGuidePart(inst))setVoiceGuideGain(Tone.getContext().rawContext as AudioContext,inst,instrumentGainDb(inst));
 }
 try{localStorage.removeItem(mixStorageKey);}catch{/* Storage unavailable. */}
 for(const [inst,sampler] of samplePlayers){sampler.volume.value=-5+instrumentGainDb(inst);setArcoSustainGain(inst,-5+instrumentGainDb(inst));}
 for(const players of [pizzicatoPlayers,pizzicatoAlternates,pizzicatoSoftPlayers])for(const [inst,sampler] of players)sampler.volume.value=-5+instrumentGainDb(inst);
 for(const [inst,voice] of instrumentSynths)voice.volume.value=-7+instrumentGainDb(inst);
}
// Focus monitoring affects playback only, never the score or stored mix.
const focusMonitorMode=ref<'all'|'solo'|'mute'>('all');
function focusInstrumentAudible(inst:string):boolean{
 const focus=performanceExpandedInstrument.value;
 return !focus||focusMonitorMode.value==='all'||(focusMonitorMode.value==='solo'?inst===focus:inst!==focus);
}
function setFocusMonitorMode(mode:'solo'|'mute'){
 focusMonitorMode.value=focusMonitorMode.value===mode?'all':mode;
 stopArcoSustain(inst=>!focusInstrumentAudible(inst));
 if(Tone){
  const context=Tone.getContext().rawContext as AudioContext;
  stopBowedInputAudio(context,inst=>!focusInstrumentAudible(inst));
  stopBandoneonVoices(context,inst=>!focusInstrumentAudible(inst));
  stopVoiceGuide(context,inst=>!focusInstrumentAudible(inst));
  stopGuitarVoices(context,inst=>!focusInstrumentAudible(inst));
  clearRoomTail(context);
 }
 for(const [inst,voice] of instrumentSynths)if(!focusInstrumentAudible(inst))voice.releaseAll();
 for(const [inst,voice] of samplePlayers)if(!focusInstrumentAudible(inst))voice.releaseAll();
 for(const players of [pizzicatoPlayers,pizzicatoAlternates,pizzicatoSoftPlayers])for(const [inst,voice] of players)if(!focusInstrumentAudible(inst))voice.releaseAll();
}
const BOWED_SAMPLE_BASE=import.meta.env.BASE_URL;
const audioEngine=ref<'samples'|'synth'>('samples');
const roomSettings=ref(readRoom());
watch(roomSettings,value=>setRoom(value,Tone?Tone.getContext().rawContext as AudioContext:undefined),{deep:true});
function arrangementRoom(){return roomInput(Tone.getContext().rawContext as AudioContext);}
const sampleStatus=ref('Samples load when playback starts');
const samplePlayers=new Map<string,InstanceType<typeof Tone.Sampler>>();
const samplePending=new Map<string,Promise<boolean>>();
const pizzicatoPlayers=new Map<string,InstanceType<typeof Tone.Sampler>>();
const pizzicatoAlternates=new Map<string,InstanceType<typeof Tone.Sampler>>();
const pizzicatoSoftPlayers=new Map<string,InstanceType<typeof Tone.Sampler>>();
const pizzicatoAttackIndices=new Map<string,number>();
function sampleName(inst:string):string{
 const n=inst.toLowerCase();
 return n.includes('violin')?'violin':n.includes('bass')?'contrabass':'piano';
}
function loadSamples(inst:string,pizzicato=false,legacyPiano=false,variant:'primary'|'alternate'|'soft'='primary'):Promise<boolean>{
 const bank=pizzicato?(variant==='primary'?pizzicatoBank(inst):pizzicatoVariantBank(inst,variant)):arcoBank(inst)??(!legacyPiano&&openPianoAvailable?openPianoBank(inst,import.meta.env.BASE_URL):undefined);
 if(pizzicato&&!bank)return Promise.resolve(true);
 const players=pizzicato?(variant==='alternate'?pizzicatoAlternates:variant==='soft'?pizzicatoSoftPlayers:pizzicatoPlayers):samplePlayers,key=inst+(pizzicato?':pizzicato:'+variant:'');
 if(players.has(inst))return Promise.resolve(true);
 if(samplePending.has(key))return samplePending.get(key)!;
 const promise=new Promise<boolean>(resolve=>{
  let finished=false;
  let player:InstanceType<typeof Tone.Sampler>|undefined;
  const finish=(ok:boolean)=>{if(finished)return;finished=true;clearTimeout(timeout);if(ok&&player)players.set(inst,player);else player?.dispose();resolve(ok);};
  const timeout=setTimeout(()=>finish(false),bank&&!pizzicato?15000:7000);
  try{
   player=new Tone.Sampler({urls:bank?.urls??(sampleName(inst)==='violin'?{A3:'A3.mp3',C4:'C4.mp3',C5:'C5.mp3',C6:'C6.mp3'}:sampleName(inst)==='contrabass'?{C2:'C2.mp3',E2:'E2.mp3',E3:'E3.mp3'}:{C3:'C3.mp3',C4:'C4.mp3',C5:'C5.mp3',C6:'C6.mp3'}),baseUrl:bank?.baseUrl??'https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/master/samples/'+sampleName(inst)+'/',onload:()=>finish(true),onerror:()=>finish(false)}).connect(arrangementRoom());
   player.volume.value=-5+instrumentGainDb(inst);
  }catch{finish(false);}
 });
 const result=promise.then(ok=>{if(!ok){samplePending.delete(key);if(!pizzicato&&!legacyPiano&&openPianoAvailable&&openPianoBank(inst,import.meta.env.BASE_URL))return loadSamples(inst,false,true);}return ok;});
 samplePending.set(key,result);return result;
}
let openPianoAvailable=false;
async function prepareSamples(instruments:string[],guitarFromBeat=-Infinity){
 if(audioEngine.value!=='samples')return;
 const guitarParts=instruments.filter(isGuitarPart);
 const shift=project.value.transposeSemitones??0;
 const guitarPilot=guitarParts.length
  ?prepareGuitarSamplePilot(Tone.getContext().rawContext as AudioContext,import.meta.env.BASE_URL,
   [...(active.value==='notes'&&guitarParts.includes(noteInst.value)?recordGuitarSampleHints.value:[]),
    ...guitarParts.flatMap(inst=>(score.value[inst]??[]).filter(n=>n.start+n.duration>guitarFromBeat).slice(0,512).map(n=>({
     ...guitarAudioExpression(n,n.duration,shift),pitch:n.pitch+shift,velocity:noteSoundingVelocity(n),slideTo:n.slideTo,gesture:n.gesture
    })))])
  :undefined;
 const bowed=instruments.filter(inst=>localBowedFamily(inst));
 const bowedParts=bowed.filter((inst,index)=>bowed.findIndex(n=>localBowedFamily(n)===localBowedFamily(inst))===index);
 const bowedPilot=bowedParts.length?Promise.all(bowedParts.map(inst=>{
  const requests=bowed.filter(other=>localBowedFamily(other)===localBowedFamily(inst)).flatMap(part=>
   (score.value[part]??[]).filter(n=>n.start+n.duration>guitarFromBeat).slice(0,32).map(n=>{
    const technique=resolveStringTechnique(part,n.technique,violinTechnique(part as Instrument,Math.floor(n.start/project.value.beats)),
     Boolean(n.bowExpression!==undefined||n.stringGlissando||n.gesture||n.bowedTremolo));
    return {pitch:n.pitch+shift,stringMidi:n.stringMidi,technique:usesPizzicatoBank(part,technique)?'pizzicato' as const:'arco' as const};
   }));
  return prepareLocalBowed(Tone.getContext().rawContext as AudioContext,import.meta.env.BASE_URL,inst,requests);
 })):undefined;
 instruments=instruments.filter(inst=>!usesModeledAudio(inst)&&!midiPianoAvailable(inst)&&!localBowedFamily(inst));
 if(!instruments.length){
  const [installed,strings]=await Promise.all([guitarPilot??0,bowedPilot??[]]);
  sampleStatus.value=strings.some(Boolean)?'Local violin and bass samples ready':installed?'Nylon guitar samples + modeled coverage ready':guitarPilot?'Nylon guitar model ready':'Instrument playback ready';
  return;
 }
 sampleStatus.value='Loading samples…';
 if(instruments.some(inst=>inst.toLowerCase().includes('piano'))&&!openPianoAvailable){
  try{const response=await fetch(import.meta.env.BASE_URL+'samples/open-piano/manifest.json',{signal:AbortSignal.timeout(2000)});const manifest=response.ok?await response.json():null;openPianoAvailable=manifest?.source==='VCSL Steinway B'&&manifest?.version===1;}catch{ /* optional assets: retain legacy piano */ }
 }
 const results=await Promise.all(instruments.flatMap(inst=>[loadSamples(inst),...(pizzicatoBank(inst)?[loadSamples(inst,true)]:[])]));
 // Optional sustain and variations load after the primary banks.
 for(const inst of instruments)if(arcoBank(inst))void prepareArcoSustain(Tone.getContext().rawContext as AudioContext,inst);
 // Optional variations load after the primary banks; failure does not block playback.
 for(const inst of instruments)if(pizzicatoBank(inst)){void loadSamples(inst,true,false,'alternate');void loadSamples(inst,true,false,'soft');}
 await Promise.all([guitarPilot,bowedPilot]);
 sampleStatus.value=results.every(Boolean)?'Sampled instruments ready':results.some(Boolean)?'Some samples unavailable; using synth fallback':'Samples unavailable; using synth fallback';
}
function selectPizzicatoPlayer(inst:string,velocity:number){
 const index=pizzicatoAttackIndices.get(inst)??0;pizzicatoAttackIndices.set(inst,index+1);
 const variant=pizzicatoVariant(velocity,index);
 return (variant==='soft'?pizzicatoSoftPlayers.get(inst):variant==='alternate'?pizzicatoAlternates.get(inst):undefined)??pizzicatoPlayers.get(inst);
}
function renderModeledPart(inst:Instrument,event:ExpressiveEvent&GuitarAudioEvent,time:number,staff?:number,destination?:AudioNode,held=false,direction?:import('./bandoneonLayout').BellowsDirection,pressure?:number,sampleLookup?:GuitarSampleLookup){
 if(!focusInstrumentAudible(inst))return;
 const context=Tone.getContext().rawContext as AudioContext,options={gainDb:instrumentGainDb(inst),destination:destination??(held?context.destination:arrangementRoom()),held};
 if(isGuitarPart(inst))return playGuitarNote(context,inst,event,time,{...options,sampleBaseUrl:audioEngine.value==='samples'?import.meta.env.BASE_URL:undefined,sampleLookup});
 if(isVoiceGuidePart(inst))return playVoiceGuide(context,inst,event,time,options);
 const hand=staff===1?'right':staff===2?'left':bandoneonHandForPitch(event.pitch,bandoneonProfileForPart(project.value,inst))??(event.pitch<(project.value.pianoSplitPitch??60)?'left':'right');
 return playBandoneonNote(context,inst,event,time,{...options,hand,direction,pressure});
}
function midiPianoAvailable(inst:string){
 return instrumentFamily(inst)==='Piano'&&midiOutputEnabled.value&&midiOutput.value?.state==='connected';
}
function midiTransportDelay(time:number){return Math.max(0,time-Tone.immediate());}
function triggerInstrument(inst:string,pitch:number,duration:number,time:number,velocity:number,technique?:Note['technique'],reviewOutput?:AudioNode){
 if(!focusInstrumentAudible(inst))return;
 if(midiPianoAvailable(inst)&&sendMidiNote(pitch,velocity*127,duration,midiTransportDelay(time)))return;
 if(typeof localBowedFamily==='function'&&localBowedFamily(inst)&&audioEngine.value==='samples'){
  const ctx=Tone.getContext().rawContext as AudioContext;
  playBowedInputAudio(ctx,{instrument:inst,pitch,durationSeconds:duration,velocity:velocity*127,
   technique:usesPizzicatoBank(inst,technique)?'pizzicato':'arco',referenceHz:tuningReferenceFor(project.value,inst as Instrument),gainDb:instrumentGainDb(inst)},
   time,reviewOutput??arrangementRoom(),BOWED_SAMPLE_BASE);
  return;
 }
 if(usesModeledAudio(inst)){
  const location=isGuitarPart(inst)?guitarSampleLocation(pitch):{};
  renderModeledPart(inst,{...location,pitch,durationSeconds:duration,velocity:velocity*127},time,undefined,reviewOutput);
  return;
 }
 if(audioEngine.value==='samples'&&!usesPizzicatoBank(inst,technique)&&arcoBank(inst)&&!canUseArcoSample(inst,duration)&&playArcoSustain(Tone.getContext().rawContext as AudioContext,inst,pitch,duration,time,velocity,-5+instrumentGainDb(inst),undefined,reviewOutput??arrangementRoom()))return;
 // Never substitute a bowed sample for missing pizzicato, or vice versa.
 const sampler=audioEngine.value!=='samples'?undefined:usesPizzicatoBank(inst,technique)?selectPizzicatoPlayer(inst,velocity):arcoBank(inst)?(canUseArcoSample(inst,duration)?samplePlayers.get(inst):undefined):!needsSustainingSynth(inst,duration)?samplePlayers.get(inst):undefined;
 if(sampler)sampler.triggerAttackRelease(Tone.Frequency(pitch,'midi').toNote(),duration,time,velocity);
 else instrumentSynth(inst).triggerAttackRelease(Tone.Frequency(pitch,'midi').toFrequency(),duration,time,velocity);
}
type DraftInstrumentPreview={project:Project;output:AudioNode;review?:boolean};
function renderBellowsSegment(inst:Instrument,event:ReturnType<typeof measureLoopEvents>[number],segment:BellowsPlaybackSegment,duration:number,time:number,focusGain:number,destination?:AudioNode,note?:Note){
 const scale=(v:number)=>Math.max(1,Math.min(127,Math.round(v*focusGain)));
 const curve=note?sliceBellowsPressureCurve(note.bellowsPressureCurve,(segment.start-note.start)/note.duration,(segment.end-note.start)/note.duration):event.bellowsPressureCurve;
 renderModeledPart(inst,{...event,durationSeconds:duration,velocity:scale(event.velocity),endVelocity:event.endVelocity===undefined?undefined:scale(event.endVelocity),bellowsQuickRelease:segment.quickRelease,bellowsPressureCurve:curve},time,segment.button.hand==='right'?1:2,destination,false,segment.direction,curve?.[0].pressure??event.bandoneonPressure??segment.pressure);
}
// Both orchestra and isolated preview use the same instrument renderer.
function renderArrangementNote(inst:string,n:Note,event:ReturnType<typeof measureLoopEvents>[number],duration:number,time:number,focusGain=1,preview?:DraftInstrumentPreview,sampleLookup?:GuitarSampleLookup){
 if(!focusInstrumentAudible(inst))return;
 const velocity=Math.max(1,Math.min(127,Math.round(event.velocity*focusGain)));
 if(isVoiceGuidePart(inst)&&(n.bowExpression!==undefined||n.bowVibratoStart!==undefined||n.vibrato)){
  const p=preview?.project??project.value;
  return playVoiceGuide(Tone.getContext().rawContext as AudioContext,inst,{...event,durationSeconds:duration,velocity},time,
   {destination:preview?.output??arrangementRoom(),gainDb:instrumentGainDb(inst),referenceHz:tuningReferenceFor(p,inst as Instrument),
    expression:n.bowExpression,expressionCurve:n.bowExpressionCurve,vibrato:n.vibrato===true,
    vibratoStart:n.bowVibratoStart,vibratoRateCurve:n.bowVibratoRateCurve});
 }
 if(typeof localBowedFamily==='function'&&localBowedFamily(inst)&&(audioEngine.value==='samples'||n.bowExpression!==undefined||n.bowVibratoStart!==undefined||event.bowedApproachFrom!==undefined)){
  const p=preview?.project??project.value,bar=Math.floor(n.start/p.beats),part=inst as Instrument;
  const planned=preview?plannedViolinTechnique(p,part,bar):violinTechnique(part,bar);
  const technique=resolveStringTechnique(inst,n.technique,planned,Boolean(n.bowExpression!==undefined||n.stringGlissando||n.bowedTremolo||n.gesture||n.slideTo!==undefined||n.approachSlideFrom!==undefined));
  const gesture=event.gesture??(event.slideTo!==undefined&&event.slideTo!==event.pitch?{
   kind:'portamento' as const,contour:event.slideTo>event.pitch?'up' as const:'down' as const,points:[{at:0,pitch:event.pitch},{at:1,pitch:event.slideTo}]
  }:undefined);
  playBowedInputAudio(Tone.getContext().rawContext as AudioContext,{instrument:inst,pitch:event.pitch,velocity,durationSeconds:duration,
   technique:usesPizzicatoBank(inst,technique)?'pizzicato':'arco',expression:n.bowExpression,curve:n.bowExpressionCurve,
   tremolo:event.bowedStrokeCount!==undefined?event.bowedStrokeCount/duration:n.bowedTremolo?.rateHz,tremoloRateCurve:event.bowedStrokeCount===undefined?n.bowedTremolo?.rateCurve:undefined,vibrato:n.vibrato,vibratoStart:n.bowVibratoStart,vibratoRateCurve:n.bowVibratoRateCurve,accent:n.accent,endVelocity:event.endVelocity,
   stringMidi:n.stringMidi,referenceHz:tuningReferenceFor(p,part),gesture,
   approachFrom:event.bowedApproachFrom,gainDb:instrumentGainDb(inst)},
   time,preview?.output??arrangementRoom(),audioEngine.value==='samples'?import.meta.env.BASE_URL:undefined);
  return;
 }
 if(usesModeledAudio(inst)){
  const expression={...event,durationSeconds:duration,velocity,endVelocity:event.endVelocity===undefined?undefined:Math.max(1,Math.min(127,Math.round(event.endVelocity*focusGain)))};
  const segments=event.bellowsSegments;
  if(segments?.length){
   const secondsPerBeat=duration/Math.max(.0001,noteSoundingDuration(n));
   const clock=event.bellowsSecondsAtBeat??(beat=>beat*secondsPerBeat),origin=clock(n.start);
   for(const segment of segments){
    const start=Math.max(0,clock(segment.start)-origin),length=Math.min(duration-start,clock(segment.end)-clock(segment.start));
    if(length<=0)continue;
    renderBellowsSegment(inst as Instrument,event,segment,length,time+start,focusGain,preview?.output,n);
   }
  }else return renderModeledPart(inst,expression,time,event.bandoneonStaff,preview?.output,false,event.bandoneonDirection,event.bandoneonPressure,sampleLookup);
  return;
 }
 const bar=Math.floor(n.start/(preview?.project??project.value).beats);
 const planned=preview?plannedViolinTechnique(preview.project,inst as Instrument,bar):violinTechnique(inst as Instrument,bar);
 const technique=resolveStringTechnique(inst,n.technique,planned,Boolean(n.stringGlissando||n.bowedTremolo||n.gesture||n.slideTo!==undefined||n.approachSlideFrom!==undefined));
 if(audioEngine.value==='samples'&&arcoBank(inst)&&!usesPizzicatoBank(inst,technique)&&event.endVelocity!==undefined&&!event.gesture&&event.slideTo===undefined&&!event.bowedTremolo&&playArcoSustain(Tone.getContext().rawContext as AudioContext,inst,event.pitch,duration,time,velocity/127,-5+instrumentGainDb(inst),Math.max(1,Math.min(127,Math.round(event.endVelocity*focusGain)))/127,preview?.output??arrangementRoom()))return;
 // Piano dynamics affect the attack; a held piano string cannot crescendo.
 // Never substitute a triangle oscillator for a piano merely due to a wedge.
 if(!inst.toLowerCase().includes('piano')&&!usesPizzicatoBank(inst,technique)&&(event.gesture||event.slideTo!==undefined||event.endVelocity!==undefined||event.bowedTremolo)){
  const expressive={...event,durationSeconds:duration,velocity,endVelocity:event.endVelocity===undefined?undefined:Math.max(1,Math.min(127,Math.round(event.endVelocity*focusGain)))};
  const ctx=Tone.getContext().rawContext as AudioContext;
  if(audioEngine.value==='samples'&&arcoBank(inst)&&playSampleGesture(ctx,inst,expressive,time,-5+instrumentGainDb(inst),preview?.output??arrangementRoom()))return;
  playExpressiveEvent(ctx,expressive,time,preview?.output??arrangementRoom());
 }else if(preview?.review)triggerInstrument(inst,event.pitch,duration,time,velocity/127,technique,preview.output);
 else triggerInstrument(inst,event.pitch,duration,time,velocity/127,technique);
}
let synth:PolySynth|null=null;
async function testAudio(){
  try{
    Tone=await startAudioFromGesture();
    const ctx=Tone.getContext().rawContext as AudioContext;
    if(ctx.state!=='running')throw new Error(`AudioContext state: ${ctx.state}`);
    playExpressiveEvent(ctx,{pitch:69,durationSeconds:0.35,velocity:105},ctx.currentTime+0.02);
    audioStatus.value='Test tone sent (A4, 440 Hz). If silent, check device volume and browser audio settings.';
  }catch(error){audioStatus.value=`Audio test failed: ${String(error)}`;message.value=audioStatus.value;}
}
function continueAfterSingerCue(){
 if(!Tone||!waitingForSingerCue.value||!playing.value)return;
 waitingForSingerCue.value=false;
 const transport=Tone.getTransport();
 transport.start();audioStatus.value='Continuing after singer cue';
}
async function play(origin:PlaybackOrigin,withCountIn=arrangementCountIn.value){
  performanceFreePlay.value=false;
  // Both play buttons always start a fresh pass. Stop is a separate control.
  stopPlayback();
  performanceBellowsPlans.value=new Map();
  performanceBellowsPlaybackReached.value=false;
  performanceBellowsPlanProject.value=project.value;
  audioStatus.value='Starting playback…';
  const session=noteLoopSession;
  const startMeasure=origin==='selected'?selectedBar.value:0;
  const window=arrangementPlaybackWindow(project.value.bars.length,project.value.beats,project.value.bpm,startMeasure,pickupBeats.value,withCountIn);
  const {countInBeats,transportStartBeat}=window;
  performanceBeat.value=selectedArrangementStartBeat=window.startBeat;
  performanceTransportBeat.value=transportStartBeat;
  playbackStartBeat.value=transportStartBeat;
  try{
    Tone=await startAudioFromGesture();
    if(session!==noteLoopSession)return;
    synth??=new Tone.PolySynth(Tone.Synth).toDestination();
    // Start with the same sample readiness as instrument preview. The loader
    // has a bounded timeout; a failed instrument can still use its fallback.
    if(audioEngine.value==='samples'){
      audioStatus.value='Loading instrument samples…';
      await prepareSamples(projectInstruments(project.value),window.startBeat);
    }
    if(session!==noteLoopSession)return;
    const guitarLookup=audioEngine.value==='samples'?snapshotGuitarSamplePilot(import.meta.env.BASE_URL):undefined;
    const transport=Tone.getTransport();transport.stop();transport.cancel();transport.position=0;
    const startBpm=performanceTempoAtBeat(project.value,window.startBeat);
    transport.bpm.value=startBpm*rehearsalSpeed.value;
    if(countInBeats)transport.bpm.value=effectivePlaybackBpm.value;
    const tempoMarks=tempoAutomationPoints(project.value).filter(point=>point.beat>window.startBeat&&point.beat<project.value.bars.length*project.value.beats);
    for(const point of tempoMarks)transport.schedule(time=>{
      if(session!==noteLoopSession)return;
      transport.bpm.setValueAtTime(point.bpm*rehearsalSpeed.value,time);
    },beatOffsetTicks(point.beat-transportStartBeat,transport.PPQ));
    for(const cue of normalizedTempoExpressions(project.value).fermatas.filter(f=>f.waitForCue&&(f.measure+1)*project.value.beats>window.startBeat)){
      const pauseBeat=(cue.measure+1)*project.value.beats-transportStartBeat;
      transport.scheduleOnce(time=>{
        if(session!==noteLoopSession)return;
        transport.pause(time);Tone.getDraw().schedule(()=>{
          if(session!==noteLoopSession)return;
          panicMidi();stopGuitarVoices(Tone.getContext().rawContext as AudioContext);
        },time);waitingForSingerCue.value=true;
        audioStatus.value='Fermata · waiting for singer cue';
      },beatOffsetTicks(pauseBeat,transport.PPQ));
    }
    let noteCount=0,firstAttack=Infinity;
    // Voice is a pitched, vowel-based rehearsal guide, not lyric synthesis.
    for(const inst of projectInstruments(project.value)){
     const notes=score.value[inst]??[],endBeat=project.value.bars.length*project.value.beats;
     const nativePedal=midiPianoAvailable(inst);
     if(nativePedal)for(const span of pianoPedalWindows(notes,window.startBeat,endBeat)){
      transport.schedule(time=>{
       if(session===noteLoopSession&&midiPianoAvailable(inst)&&focusInstrumentAudible(inst))
        sendMidiPedal(soundingSeconds(project.value,span.start,span.end-span.start,rehearsalSpeed.value),midiTransportDelay(time));
      },beatOffsetTicks(span.start-transportStartBeat,transport.PPQ));
     }
     const attacks=playbackNotesInRange(notes,window.startBeat,endBeat,project.value.transposeSemitones??0,nativePedal,inst,project.value.beats);
     const bellows=bandoneonPlaybackPlan(project.value,inst,attacks);
     if(bellows.decisions.length)performanceBellowsPlans.value.set(inst,bellows);
     for(const n of attacks){
      // Musical tick positions preserve event timing when rehearsal speed is
      // changed mid-performance (unlike precomputed absolute seconds).
      const seconds=arrangementEventTime(n.start,window);
      if(seconds===null)continue;
      const whenTicks=beatOffsetTicks(n.start-transportStartBeat,transport.PPQ);
      noteCount++;
      firstAttack=Math.min(firstAttack,n.start);
      const segments=bellows.segments.get(n);
      if(segments?.length){
       // Reattacks go through the transport at the same tick as any fresh
       // notes; no second onset is extrapolated from a held note's duration.
       for(const segment of segments)transport.schedule(time=>{
        if(session!==noteLoopSession)return;
        const p=project.value,bar=Math.floor(n.start/p.beats);
        const event=measureLoopEvents([n],bar,p.beats,p.bpm,p.transposeSemitones??0,p.expressionRanges??[],inst,p,true)[0];
        if(!event)return;
        const duration=scoreClockSeconds(tempoMarks,startBpm,segment.start,segment.end,rehearsalSpeed.value);
        renderBellowsSegment(inst,event,segment,duration,time,performanceFocus.value&&performanceFocus.value!==inst?0.3:1,undefined,n);
       },beatOffsetTicks(segment.start-transportStartBeat,transport.PPQ));
       continue;
      }
      transport.schedule(time=>{
        if(session!==noteLoopSession)return;
        const barIndex=Math.floor(n.start/project.value.beats);
        const event=measureLoopEvents([n],barIndex,project.value.beats,project.value.bpm,project.value.transposeSemitones??0,project.value.expressionRanges??[],inst,project.value)[0];
        const defaultDuration=soundingSeconds(project.value,n.start,noteSoundingDuration(n),rehearsalSpeed.value);
        const focusGain=performanceFocus.value&&performanceFocus.value!==inst?0.3:1;
        if(!event)return;
        renderArrangementNote(inst,n,event,defaultDuration,time,focusGain,undefined,guitarLookup);
      },whenTicks);
    }}
    if(!noteCount){audioStatus.value=`No notes to play from measure ${window.startMeasure+1}`;message.value=`Nothing to play from measure ${window.startMeasure+1}. Choose an earlier measure, enter notes or generate the orchestra.`;return;}
    const status=`Playing from measure ${window.startMeasure+1} · ${noteCount} notes · ${Math.round(effectivePlaybackBpm.value)} BPM (${rehearsalSpeed.value}×) · audio context ${Tone.getContext().state}`;
    transport.scheduleOnce(()=>{if(session!==noteLoopSession)return;playing.value=false;playbackOrigin.value=null;audioStatus.value='Playback finished';transport.stop();synth?.releaseAll();},beatOffsetTicks(project.value.bars.length*project.value.beats-transportStartBeat+0.25,transport.PPQ));
    audioStatus.value=status;
    arrangementCountingIn.value=countInBeats>0;
    if(countInBeats){
      captureClickSynth??=new Tone.Synth({oscillator:{type:'triangle'},envelope:{attack:0.002,decay:0.04,sustain:0,release:0.04}}).toDestination();
      captureClickSynth.volume.value=-18;
      const countInEndBeat=arrangementCountInEnd(window,project.value.beats,firstAttack);
      const countInEndTick=Math.round(countInEndBeat*transport.PPQ);
      for(let beat=0;beat*transport.PPQ<countInEndTick;beat++){
        transport.scheduleOnce(time=>captureClickSynth?.triggerAttackRelease(beat===0?'C6':'G5','32n',time),beatOffsetTicks(beat,transport.PPQ));
      }
      transport.scheduleOnce(time=>{
        if(session!==noteLoopSession)return;
        transport.bpm.setValueAtTime(startBpm*rehearsalSpeed.value,time);
      },beatOffsetTicks(countInBeats,transport.PPQ));
      transport.scheduleOnce(time=>Tone.getDraw().schedule(()=>{
        if(session!==noteLoopSession)return;
        arrangementCountingIn.value=false;
        if(!waitingForSingerCue.value)audioStatus.value=status;
      },time),beatOffsetTicks(countInEndBeat,transport.PPQ));
      audioStatus.value='Count-in';
    }
    // Leave a brief scheduling lead for a first guitar chord's cold buffers.
    // Every part gets the same transport offset; no written beat is moved.
    transport.start(projectInstruments(project.value).some(isGuitarPart)?'+0.075':undefined);
    playing.value=true;playbackOrigin.value=origin;
  }catch(error){
    stopPlayback();
    audioStatus.value='Playback unavailable: '+String(error);
    message.value=audioStatus.value;
  }
}
// Contextual previews use the same audio transport as arrangement playback.
// Lead-sheet preview plays piano chord voicings; map preview isolates one instrument.
async function previewPart(kind:'lead'|'instrument',fromMeasure:number,toMeasure:number,instrument?:string){
  stopPlayback();
  performanceBellowsPlans.value=new Map();
  performanceBellowsPlaybackReached.value=false;
  performanceBellowsPlanProject.value=project.value;
  const session=noteLoopSession;
  const beats=project.value.beats;
  const from=Math.max(0,Math.min(project.value.bars.length-1,Math.floor(fromMeasure)));
  const to=Math.max(from,Math.min(project.value.bars.length-1,Math.floor(toMeasure)));
  const startBeat=from===0?pickupStartBeat.value:from*beats;
  try{
    Tone=await startAudioFromGesture();
    if(session!==noteLoopSession)return;
    synth??=new Tone.PolySynth(Tone.Synth).toDestination();
    await prepareSamples(kind==='lead'?['Piano']:[instrument??overviewInstrument.value]);
    if(session!==noteLoopSession)return;
    const transport=Tone.getTransport();transport.stop();transport.cancel();transport.position=0;transport.bpm.value=effectivePlaybackBpm.value;
    playbackStartBeat.value=selectedArrangementStartBeat=startBeat;performanceBeat.value=startBeat;performanceTransportBeat.value=startBeat;
    
    let count=0;
    if(kind==='lead'){
      for(let bar=from;bar<=to;bar++){
        const changes=parseChordSequence(project.value.bars[bar].chord,beats);
        for(let i=0;i<changes.length;i++){
          const change=changes[i];
          if(!change.chord.trim())continue;
          const next=changes[i+1]?.beat??beats;
          const onset=Math.max(bar*beats+change.beat,startBeat);
          if(bar*beats+next<=onset)continue;
          const durationBeats=Math.max(0.1,(bar*beats+next-onset)*0.88);
          const pitches=chordTones(change.chord).map(pc=>60+pc);
          const cueBeat=onset-startBeat;
          transport.schedule(t=>{
            if(session===noteLoopSession)for(const pitch of pitches)triggerInstrument('Piano',pitch,durationBeats*60/effectivePlaybackBpm.value,t,.55);
          },beatOffsetTicks(cueBeat,transport.PPQ));
          count++;
        }
      }
    }else{
      const inst=instrument??overviewInstrument.value,notes=score.value[inst]??[],endBeat=(to+1)*beats;
      const nativePedal=midiPianoAvailable(inst);
      if(nativePedal)for(const span of pianoPedalWindows(notes,startBeat,endBeat)){
       transport.schedule(time=>{
        if(session===noteLoopSession&&midiPianoAvailable(inst)&&focusInstrumentAudible(inst))
         sendMidiPedal((span.end-span.start)*60/effectivePlaybackBpm.value,midiTransportDelay(time));
       },beatOffsetTicks(span.start-startBeat,transport.PPQ));
      }
      const attacks=playbackNotesInRange(notes,startBeat,endBeat,project.value.transposeSemitones??0,nativePedal,inst,beats);
      const bellows=bandoneonPlaybackPlan(project.value,inst,attacks,'fixed');
      if(bellows.decisions.length)performanceBellowsPlans.value.set(inst,bellows);
      for(const n of attacks){
        if(n.start<startBeat-1e-7||n.start>=(to+1)*beats)continue;
        const cueBeat=n.start-startBeat;
        transport.schedule(t=>{
          const event=measureLoopEvents([n],Math.floor(n.start/beats),beats,project.value.bpm,project.value.transposeSemitones??0,project.value.expressionRanges??[],inst,project.value,true)[0];
          const secondsPerBeat=60/effectivePlaybackBpm.value;
          if(event){
           event.bellowsSegments=bellows.segments.get(n);
           if(event.bellowsSegments?.length)event.bellowsSecondsAtBeat=beat=>beat*secondsPerBeat;
          }
          if(event)renderArrangementNote(inst,n,event,Math.max(.025,noteSoundingDuration(n)*secondsPerBeat),t);
        },beatOffsetTicks(cueBeat,transport.PPQ));
        count++;
      }
    }
    if(!count){message.value=kind==='lead'?'No chords to preview in this range.':'No generated notes for this instrument in the selected range.';return;}
    audioStatus.value=`Previewing ${kind==='lead'?'lead-sheet chords':(instrument??overviewInstrument.value)} · measures ${from+1}–${to+1}`;
    transport.scheduleOnce(()=>{if(session!==noteLoopSession)return;playing.value=false;playbackOrigin.value=null;transport.stop();synth?.releaseAll();audioStatus.value='Preview finished';},beatOffsetTicks((to+1)*beats-startBeat+0.25,transport.PPQ));
    transport.start(kind==='instrument'&&isGuitarPart(instrument??overviewInstrument.value)?'+0.075':undefined);
    playing.value=true;playbackOrigin.value='selected';
  }catch(error){message.value=`Preview unavailable: ${String(error)}`;stopPlayback();}
}
// A dedicated measure loop shares the Tone transport with full-score playback;
// the two modes are mutually exclusive. Note edits are read fresh on each pass.
const noteLoopPlaying=ref(false);
const noteLoopBeat=ref(-1);
let noteLoopSession=0;
function stopNoteLoop(){noteLoopMeasure.value=-1;if(noteLoopPlaying.value)stopPlayback();else noteLoopSession++;}
async function toggleNoteLoop(){
  if(noteLoopPlaying.value){stopNoteLoop();return;}
  stopPlayback();
  const session=noteLoopSession;
  try{
    Tone=await startAudioFromGesture();
    if(session!==noteLoopSession||active.value!=='notes')return;
    const inst=noteInst.value;
    await prepareSamples([inst]);
    if(session!==noteLoopSession||active.value!=='notes'||noteInst.value!==inst)return;
    const transport=Tone.getTransport();
    transport.stop();transport.cancel();transport.position=0;
    transport.timeSignature=project.value.beats;
    transport.bpm.value=effectivePlaybackBpm.value;
    // Both editor modes loop the visible user-selected measure range.
    let loopPass=0;
    let lastRangeKey='';
    transport.scheduleRepeat(time=>{
      if(session!==noteLoopSession||active.value!=='notes'||noteInst.value!==inst)return;
      const range=noteFocusLoopRange();
      const rangeKey=range.from+':'+range.to;
      if(rangeKey!==lastRangeKey){loopPass=0;lastRangeKey=rangeKey;}
      const bar=range.from+(loopPass++%(range.to-range.from+1));
      Tone.getDraw().schedule(()=>{if(session===noteLoopSession&&noteLoopPlaying.value)noteLoopMeasure.value=bar;},time);
      // Read the current score at the start of every pass, including manual edits.
      const p=project.value,beats=p.beats,transpose=p.transposeSemitones??0;
      const notes=practiceScore.value[inst]??[];
      const nativePedal=midiPianoAvailable(inst);
      if(nativePedal)for(const span of pianoPedalWindows(notes,range.from*beats,(range.to+1)*beats)){
        if(span.start>=bar*beats&&span.start<(bar+1)*beats&&focusInstrumentAudible(inst))
          sendMidiPedal(playbackDuration((span.end-span.start)*60/p.bpm,rehearsalSpeed.value),midiTransportDelay(time+playbackDuration((span.start-bar*beats)*60/p.bpm,rehearsalSpeed.value)));
      }
      const attacks=playbackNotesInRange(notes,range.from*beats,(range.to+1)*beats,transpose,nativePedal,inst,beats);
      const bellows=bandoneonPlaybackPlan(p,inst,attacks,'fixed');
      for(const note of attacks){
        for(const event of measureLoopEvents([note],bar,beats,p.bpm,transpose,p.expressionRanges??[],inst,p,true)){
          event.bellowsSegments=bellows.segments.get(note);
          if(event.bellowsSegments?.length){const secondsPerBeat=60/effectivePlaybackBpm.value;event.bellowsSecondsAtBeat=beat=>beat*secondsPerBeat;}
          renderArrangementNote(inst,note,event,playbackDuration(event.durationSeconds,rehearsalSpeed.value),time+playbackDuration(event.onsetSeconds,rehearsalSpeed.value));
        }
      }
    },'1m',0);
    let beat=0;
    transport.scheduleRepeat(time=>{
      const current=beat%project.value.beats;beat++;
      Tone.getDraw().schedule(()=>{if(session===noteLoopSession&&noteLoopPlaying.value)noteLoopBeat.value=current;},time);
    },'4n',0);
    noteLoopPlaying.value=true;
    transport.start(isGuitarPart(inst)?'+0.075':undefined);
  }catch(error){message.value=`Measure loop unavailable: ${String(error)}. Check browser audio permissions.`;stopPlayback();}
}
watch(active,tab=>{if(tab!=='notes'){noteFocusMode.value=false;noteFocusMore.value=false;}if(tab!=='notes'&&noteLoopPlaying.value)stopNoteLoop();if(tab!=='rhythm'&&(rhythmLoopPlaying.value||rhythmAuditionPlaying.value!==null))stopPlayback();if(captureAuditioning.value||capturePlaying.value||microphoneStarting.value||microphoneListening.value)stopPlayback();else stopMicrophoneCapture();if(tab==='rhythm')void nextTick(()=>rhythmEditorRegion.value?.focus({preventScroll:true}));});
watch(()=>project.value.bpm,bpm=>{if(!Tone||!Number.isFinite(bpm)||bpm<=0)return;if(capturePlaying.value)Tone.getTransport().bpm.value=bpm*captureSpeed.value;else if(playing.value||noteLoopPlaying.value||rhythmLoopPlaying.value)Tone.getTransport().bpm.value=playing.value&&!beforeArrangementStart()?performanceTempoAtBeat(project.value,performanceBeat.value)*rehearsalSpeed.value:effectivePlaybackBpm.value;});
watch(()=>project.value.beats,()=>{if(noteLoopPlaying.value||rhythmLoopPlaying.value||capturePlaying.value)stopPlayback();});
// Note audition is user-gesture initiated (browser audio policy); independent of playback.
const auditionEnabled=ref(true);
function editorAuditionCurrent(p:Project,inst:Instrument,session:number,editor:string){
 return project.value===p&&noteInst.value===inst&&noteLoopSession===session&&active.value===editor&&
   !homeOpen.value&&!performanceMode.value;
}
async function auditionPitch(pitch:number,velocity=85,durationSeconds=0.24){
 if(!auditionEnabled.value)return;
 const p=project.value,inst=noteInst.value,session=noteLoopSession,editor=active.value;
 const transposed=Math.max(0,Math.min(127,pitch+(p.transposeSemitones??0)));
 if(midiPianoAvailable(inst)&&sendMidiNote(transposed,velocity,durationSeconds))return;
 try{
  Tone=await startAudioFromGesture();
  if(!editorAuditionCurrent(p,inst,session,editor)||!auditionEnabled.value)return;
  await prepareSamples([inst]);
  if(!editorAuditionCurrent(p,inst,session,editor)||!auditionEnabled.value)return;
  triggerInstrument(inst,transposed,Math.max(.025,durationSeconds),Tone.now(),Math.max(.1,Math.min(1,velocity/127)));
 }catch(error){message.value='Note preview unavailable: '+String(error);}
}
let noteSelectionAudition=0;
let guitarNoteAudition:GuitarVoice|undefined;
function stopGuitarNoteAudition(){guitarNoteAudition?.stop();guitarNoteAudition=undefined;}
function auditionEvent(note:Note){
 if(!auditionEnabled.value)return;
 const p=project.value,inst=noteInst.value,session=noteLoopSession,sequence=++noteSelectionAudition;
 const current=()=>sequence===noteSelectionAudition&&editorAuditionCurrent(p,inst,session,'notes')&&auditionEnabled.value;
 if(!current()||!focusInstrumentAudible(inst))return;
 stopGuitarNoteAudition();
 const transpose=p.transposeSemitones??0,seconds=60/p.bpm;
 const attacks=(nativePedal:boolean)=>playbackNotesInRange([note],note.start,Infinity,transpose,nativePedal,inst,p.beats).flatMap(attack=>{
  const event=measureLoopEvents([attack],Math.floor(attack.start/p.beats),p.beats,p.bpm,transpose,p.expressionRanges??[],inst,p,true)[0];
  return event?[{attack,event,offset:(attack.start-note.start)*seconds}]:[];
 });
 // Audition connected hardware immediately, including the glissando and pedal
 // sequence, without requiring Safari to start Web Audio or fetch a sound bank.
 if(midiPianoAvailable(inst)){
  for(const span of pianoPedalWindows([note],note.start,Infinity))
   sendMidiPedal((span.end-span.start)*seconds,(span.start-note.start)*seconds);
  if(attacks(true).every(({event,offset})=>sendMidiNote(event.pitch,event.velocity,event.durationSeconds,offset)))return;
 }
 void (async()=>{
  Tone=await startAudioFromGesture();
  if(!current())return;
  await prepareSamples([inst]);
  if(!current())return;
  const at=Tone.now();
  for(const {attack,event,offset} of attacks(false)){
   const voice=renderArrangementNote(inst,attack,event,event.durationSeconds,at+offset);
   if(voice&&isGuitarPart(inst))guitarNoteAudition=voice;
  }
 })().catch(error=>{message.value=inst+' preview unavailable: '+String(error);});
}
function selectNoteEvent(i:number){noteSelected.value=i;const note=noteMeasure.value[i];if(note)auditionEvent(note);}
// Click-to-edit, beat-aligned piano roll. Notes remain concert pitch internally.
const figureChoice=ref<FigureKind>('notes_up');
const figureVariation=ref(0);
const figurePreviewKey=ref('');
const figureLabels:Record<FigureKind,string>={notes_up:'Single notes ↑',notes_down:'Single notes ↓',chords_up:'Rising chord inversions ↑',chords_down:'Falling chord inversions ↓',countermelody:'Countermelody',melody_response:'Melody response'};
function applyFigure(advance=false){
  const key=`${noteInst.value}:${selectedBar.value}`;
  if(project.value.protectedBars[key]&&figurePreviewKey.value!==key&&
    !window.confirm(`Replace manually protected ${noteInst.value}, measure ${selectedBar.value+1}, with a new figure?`))return;
  const nextVariation=advance?(figureVariation.value+1)%100:figureVariation.value;
  try{
    const events=figureMeasure(project.value,noteInst.value,selectedBar.value,figureChoice.value,nextVariation);
    if(!events.length){message.value='Enter harmony in the Lead Sheet before generating a figure.';return;}
    project.value=replaceInstrumentMeasure(project.value,score.value,noteInst.value,selectedBar.value,events);
    figureVariation.value=nextVariation;figurePreviewKey.value=key;noteSelected.value=-1;
    message.value=`${figureLabels[figureChoice.value]} · variation ${nextVariation+1} · ${noteInst.value} measure ${selectedBar.value+1}. This measure is now protected.`;
  }catch(error){message.value=`Figure generation failed: ${String(error)}`;}
}
function cycleFigure(direction=1){const i=FIGURE_KINDS.indexOf(figureChoice.value);figureChoice.value=FIGURE_KINDS[(i+direction+FIGURE_KINDS.length)%FIGURE_KINDS.length];applyFigure();}
function pianoFigureForSection(){return project.value.pianoFigures?.[chosenSection.value]??'';}
function setPianoFigure(e:Event){
 const value=(e.target as HTMLSelectElement).value as FigureKind,section=chosenSection.value;
 project.value.pianoFigures??={};
 if(FIGURE_KINDS.includes(value))project.value.pianoFigures[section]=value;
 else{delete project.value.pianoFigures[section];if(project.value.pianoFigureVariation)delete project.value.pianoFigureVariation[section];}
 regenerate();
}
function nextPianoFigureVariation(){project.value.pianoFigures??={};project.value.pianoFigures[chosenSection.value]??='chords_up';project.value.pianoFigureVariation??={};project.value.pianoFigureVariation[chosenSection.value]=((project.value.pianoFigureVariation[chosenSection.value]??0)+1)%100;project.value.generatedScore=mergeScores(project.value,generate(project.value));}
const expressionStart=ref(1),expressionEnd=ref(1),expressionStartBeat=ref(1),expressionEndBeat=ref(4),expressionFrom=ref(55),expressionTo=ref(105);
const dynamicsScope=ref<'instrument'|'role'|'all'>('role');
const dynamicsRole=ref<Role>('melody');
const dynamicsRoles:Role[]=['melody','harmony','chords','bass','fill','variation','rest'];
const dynamicsMark=ref<DynamicMark>('mf');
const dynamicsCreateShape=ref<'crescendo'|'diminuendo'|null>(null);
const dynamicsCreateInstrument=ref<Instrument|null>(null);
const dynamicsCreateStart=ref('');
const dynamicsCreateEnd=ref('');
const dynamicsCreateEndMeasure=ref(0);
const dynamicsEditEndMeasure=ref(0);
const dynamicsMeasureChoices=computed(()=>Array.from({length:project.value.bars.length},(_,i)=>i));
function hairpinNotesInMeasure(inst:string|null,measure:number){
 if(!inst)return [];
 const beats=project.value.beats;
 return (score.value[inst]??[]).filter(n=>Number.isFinite(n.start)&&n.start>=measure*beats&&n.start<(measure+1)*beats)
  .slice().sort((a,b)=>a.start-b.start).map(n=>({position:Number(n.start.toFixed(6)),label:`${midiName(n.pitch)} · starts at beat ${Number((n.start-measure*beats+1).toFixed(4))}`}));
}
const dynamicsCreateEndNotes=computed(()=>hairpinNotesInMeasure(dynamicsCreateInstrument.value,dynamicsCreateEndMeasure.value));
const dynamicsEditEndNotes=computed(()=>{const i=dynamicsEditRange.value;return i===null?[]:hairpinNotesInMeasure(project.value.expressionRanges?.[i]?.instrument??null,dynamicsEditEndMeasure.value)});
function changeCreateEndMeasure(measure:number){dynamicsCreateEndMeasure.value=measure;dynamicsCreateEnd.value=String((measure+1)*project.value.beats);}
function changeEditEndMeasure(measure:number){dynamicsEditEndMeasure.value=measure;dynamicsEditEnd.value=String((measure+1)*project.value.beats);}

const dynamicsCreateFrom=ref(55);
const dynamicsCreateTo=ref(105);
const dynamicsCreateNotes=computed(()=>{
 const inst=dynamicsCreateInstrument.value;
 if(!inst)return [];
 return (score.value[inst]??[]).filter(n=>Number.isFinite(n.start)).slice().sort((a,b)=>a.start-b.start).map(n=>({position:Number(n.start.toFixed(6)),label:`M${Math.floor(n.start/project.value.beats)+1} · beat ${Number((n.start%project.value.beats+1).toFixed(3))} · ${midiName(n.pitch)}`}));
});
function beginDynamicsHairpin(shape:'crescendo'|'diminuendo'){
 const inst=dynamicsScope.value==='instrument'?noteInst.value:dynamicsTargets(selectedBar.value)[0];
 if(!inst){message.value='Choose an instrument with notes first.';return;}
 dynamicsCreateInstrument.value=inst;
 dynamicsCreateShape.value=shape;
 const notes=(score.value[inst]??[]).filter(n=>Number.isFinite(n.start)).sort((a,b)=>a.start-b.start);
 const first=notes.find(n=>n.start>=selectedBar.value*project.value.beats)??notes[0];
 const next=notes.find(n=>first&&n.start>first.start);
 dynamicsCreateStart.value=String(first?.start??selectedBar.value*project.value.beats);
 dynamicsCreateEnd.value=String(next?.start??((selectedBar.value+1)*project.value.beats));
 dynamicsCreateEndMeasure.value=Math.max(0,Math.min(project.value.bars.length-1,Math.floor((Number(dynamicsCreateEnd.value)-0.000001)/project.value.beats)));
 dynamicsCreateFrom.value=shape==='crescendo'?55:105;
 dynamicsCreateTo.value=shape==='crescendo'?105:55;
}
function saveDynamicsHairpin(){
 const inst=dynamicsCreateInstrument.value;
 const start=Number(dynamicsCreateStart.value),end=Number(dynamicsCreateEnd.value),beats=project.value.beats;
 if(!inst||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>project.value.bars.length*beats){message.value='Choose an end note after the start note.';return;}
 project.value.expressionRanges??=[];
 const endMeasure=Math.min(project.value.bars.length-1,Math.floor(end/beats));
 project.value.expressionRanges.push({instrument:inst,startMeasure:Math.floor(start/beats),startBeat:start%beats,endMeasure,endBeat:end-endMeasure*beats,from:dynamicsCreateFrom.value,to:dynamicsCreateTo.value});
 dynamicsCreateShape.value=null;
 message.value=`Added ${dynamicsCreateFrom.value<dynamicsCreateTo.value?'crescendo':'diminuendo'} for ${inst}.`;
}
const dynamicsEditRange=ref<number|null>(null);
const dynamicsEditStart=ref('');
const dynamicsEditEnd=ref('');
function openHairpinEditor(index:number){
 const range=project.value.expressionRanges?.[index];if(!range)return;
 dynamicsEditRange.value=index;
 dynamicsEditStart.value=String(range.startMeasure*project.value.beats+(range.startBeat??0));
 dynamicsEditEnd.value=String(range.endMeasure*project.value.beats+(range.endBeat??project.value.beats));
 dynamicsEditEndMeasure.value=Math.max(0,Math.min(project.value.bars.length-1,range.endMeasure));
}
function saveHairpinEditor(){
 const index=dynamicsEditRange.value;if(index===null)return;
 const range=project.value.expressionRanges?.[index];if(!range)return;
 const beats=project.value.beats,start=Number(dynamicsEditStart.value),end=Number(dynamicsEditEnd.value);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>project.value.bars.length*beats){message.value='Select an end note after the start note.';return;}
 const endBar=Math.min(project.value.bars.length-1,Math.floor(end/beats));
 range.startMeasure=Math.floor(start/beats);range.startBeat=start%beats;
 range.endMeasure=endBar;range.endBeat=end-endBar*beats;
 dynamicsEditRange.value=null;
}
const visibleHairpins=computed(()=> (project.value.expressionRanges??[]).map((range,index)=>{
 const start=range.startMeasure*project.value.beats+(range.startBeat??0);
 const end=range.endMeasure*project.value.beats+(range.endBeat??project.value.beats);
 const first=dynamicsPreviewBars.value[0]??0,last=(dynamicsPreviewBars.value.at(-1)??first)+1;
 return {index,range,start,end,from:Math.max(0,(start-first*project.value.beats)/((last-first)*project.value.beats)*100),to:Math.min(100,(end-first*project.value.beats)/((last-first)*project.value.beats)*100),visible:end>first*project.value.beats&&start<last*project.value.beats&&dynamicsTargets(range.startMeasure).includes(range.instrument)};
}).filter(item=>item.visible&&item.to>item.from));
type DynamicsContextTarget={kind:'measure';bar:number}|{kind:'hairpin';index:number};
const dynamicsContext=ref<DynamicsContextTarget|null>(null);
const dynamicsPress=createLongPressMenu();
const dynamicsContextRange=computed(()=>dynamicsContext.value?.kind==='hairpin'
 ?project.value.expressionRanges?.[dynamicsContext.value.index]:undefined);
function closeDynamicsContext(){dynamicsContext.value=null;dynamicsPress.cancel();}
function openDynamicsContext(kind:'measure'|'hairpin',value:number){
 if((kind==='measure'&&!project.value.bars[value])||(kind==='hairpin'&&!project.value.expressionRanges?.[value]))return;
 dynamicsContext.value=kind==='measure'?{kind,bar:value}:{kind,index:value};
 void nextTick(()=>document.querySelector<HTMLElement>('.dynamics-context-dialog')?.focus({preventScroll:true}));
}
function startDynamicsContextHold(event:PointerEvent,kind:'measure'|'hairpin',value:number){
 dynamicsPress.start(event,()=>openDynamicsContext(kind,value));
}
function dynamicsContextKey(event:KeyboardEvent,kind:'measure'|'hairpin',value:number){
 if(!isContextMenuKey(event))return;
 event.preventDefault();event.stopPropagation();openDynamicsContext(kind,value);
}
/** Tap to toggle a measure; Shift-click extends the selection on desktop. */
function clickDynamicsMeasure(bar:number,event:MouseEvent){
 if(dynamicsPress.consumeClick())return;
 const selected=new Set(dynamicsSelectedBars.value);
 if(event.shiftKey&&dynamicsSelectedBars.value.length){
  const anchor=dynamicsSelectedBars.value[dynamicsSelectedBars.value.length-1];
  for(let i=Math.min(anchor,bar);i<=Math.max(anchor,bar);i++)selected.add(i);
 }else if(selected.has(bar))selected.delete(bar);
 else selected.add(bar);
 dynamicsSelectedBars.value=[...selected].sort((a,b)=>a-b);
 selectedBar.value=bar;
}
function clickDynamicsHairpin(index:number){if(!dynamicsPress.consumeClick())openHairpinEditor(index);}
function dynamicsMenuAction(action:'edit'|'mf'|'f'|'clear'|'crescendo'|'diminuendo'|'start'|'end'|'delete'){
 const target=dynamicsContext.value;
 if(!target)return;
 closeDynamicsContext();
 if(target.kind==='measure'){
  if(action==='edit')openDynamicPopup(target.bar);
  else if(action==='mf'||action==='f')applyDynamicsMarkToBar(target.bar,action);
  else if(action==='clear')applyDynamicsMarkToBar(target.bar,'');
  else if(action==='crescendo'||action==='diminuendo'){
   selectedBar.value=target.bar;beginDynamicsHairpin(action);
  }
 }else{
  const range=project.value.expressionRanges?.[target.index];if(!range)return;
  if(action==='edit')openHairpinEditor(target.index);
  else if(action==='start')openDynamicPopup(range.startMeasure,target.index,'start');
  else if(action==='end')openDynamicPopup(range.endMeasure,target.index,'end');
  else if(action==='delete'){
   if(window.confirm('Delete this '+(range.to>=range.from?'crescendo':'diminuendo')+' hairpin for '+range.instrument+'?')){
    project.value.expressionRanges?.splice(target.index,1);
    message.value='Deleted hairpin for '+range.instrument+'.';
   }
  }
 }
}
watch([active,noteEditorTab],([tab,subtab])=>{if(tab!=='notes'||subtab!=='expression')closeDynamicsContext();});
watch(active,tab=>{if(tab!=='rhythm')closeRhythmMenu();});
const dynamicsPopupBar=ref<number|null>(null);
const dynamicsPopupRange=ref<number|null>(null);
const dynamicsPopupEndpoint=ref<'start'|'end'>('start');
const dynamicsPopupPosition=ref('');
const dynamicsPopupMark=ref('');
function dynamicNotePositions(bar:number){
 const beats=project.value.beats;
 const selectedRange=dynamicsPopupRange.value===null?undefined:project.value.expressionRanges?.[dynamicsPopupRange.value];
 const targets=selectedRange?[selectedRange.instrument]:dynamicsTargets(bar);
 const starts=new Map<number,string[]>();
 for(const inst of targets)for(const n of score.value[inst]??[]){
  if(Math.floor((n.start+1e-7)/beats)!==bar)continue;
  const pos=Number(n.start.toFixed(6));
  const labels=starts.get(pos)??[];
  labels.push(`${inst}: ${midiName(n.pitch)}`);starts.set(pos,labels);
 }
 return [...starts].sort((a,b)=>a[0]-b[0]).map(([position,labels])=>({position,label:`Beat ${Number((position-bar*beats+1).toFixed(3))} · ${labels.join(', ')}`}));
}
function openDynamicPopup(bar:number,rangeIndex:number|null=null,endpoint:'start'|'end'='start'){
 dynamicsPopupBar.value=bar;dynamicsPopupRange.value=rangeIndex;dynamicsPopupEndpoint.value=endpoint;
 const range=rangeIndex===null?null:project.value.expressionRanges?.[rangeIndex];
 const pos=range?(endpoint==='start'?range.startMeasure*project.value.beats+(range.startBeat??0):range.endMeasure*project.value.beats+(range.endBeat??project.value.beats)):bar*project.value.beats;
 dynamicsPopupPosition.value=String(pos);
 dynamicsPopupMark.value=dynamicsAt(noteInst.value,bar);
}
function saveDynamicPopup(){
 const bar=dynamicsPopupBar.value;if(bar===null)return;
 const rangeIndex=dynamicsPopupRange.value;
 if(rangeIndex===null){applyDynamicsMarkToBar(bar,dynamicsPopupMark.value);dynamicsPopupBar.value=null;return;}
 const r=project.value.expressionRanges?.[rangeIndex];if(!r)return;
 const pos=Number(dynamicsPopupPosition.value),beats=project.value.beats;
 const other=dynamicsPopupEndpoint.value==='start'?r.endMeasure*beats+(r.endBeat??beats):r.startMeasure*beats+(r.startBeat??0);
 if(!Number.isFinite(pos)||pos<0||pos>project.value.bars.length*beats||(dynamicsPopupEndpoint.value==='start'?pos>=other:pos<=other)){message.value='The start must precede the end of the hairpin.';return;}
 if(dynamicsPopupEndpoint.value==='start'){r.startMeasure=Math.floor(pos/beats);r.startBeat=Number((pos%beats).toFixed(6));}
 else{const measure=Math.min(project.value.bars.length-1,Math.floor(pos/beats));r.endMeasure=measure;r.endBeat=Number((pos-measure*beats).toFixed(6));}
 dynamicsPopupBar.value=null;
}
function removeDynamicPopup(){
 const bar=dynamicsPopupBar.value;if(bar===null)return;
 if(dynamicsPopupRange.value!==null)project.value.expressionRanges?.splice(dynamicsPopupRange.value,1);
 else applyDynamicsMarkToBar(bar,'');
 dynamicsPopupBar.value=null;
}
function dynamicsRangeEndpoints(bar:number){
 return (project.value.expressionRanges??[]).flatMap((r,index)=>{
  if(!dynamicsTargets(bar).includes(r.instrument))return [];
  const entries:{index:number;endpoint:'start'|'end';label:string}[]=[];
  if(r.startMeasure===bar)entries.push({index,endpoint:'start',label:`${r.to>=r.from?'〈':'〉'} Start · ${r.instrument}`});
  if(r.endMeasure===bar)entries.push({index,endpoint:'end',label:`${r.to>=r.from?'〈':'〉'} End · ${r.instrument}`});
  return entries;
 });
}
/** Timeline and loop share the same measure window. Selection stays local to it. */
const dynamicsPreviewBars=computed(()=>focusVisibleMeasures.value);
const dynamicsSelectedBars=ref<number[]>([]);
const dynamicsSelectedSpan=computed(()=>{
 const bars=dynamicsSelectedBars.value;
 return bars.length>=2&&bars.every((bar,i)=>i===0||bar===bars[i-1]+1)
  ?{first:bars[0],last:bars[bars.length-1]}:null;
});
const dynamicsSelectionLabel=computed(()=>{
 const bars=dynamicsSelectedBars.value;
 if(!bars.length)return 'No measures selected';
 const span=dynamicsSelectedSpan.value;
 if(span)return `M${span.first+1}–M${span.last+1} · ${bars.length} selected`;
 return bars.length===1?`M${bars[0]+1} selected`:`${bars.length} selected: ${bars.map(bar=>'M'+(bar+1)).join(', ')}`;
});
/** Read the actual markings from every selected instrument/measure, so the
 * quick buttons never imply that a merely chosen default is already applied. */
const dynamicsSelectionMark=computed(()=>{
 const marks=dynamicsSelectedBars.value.flatMap(bar=>dynamicsTargets(bar).map(inst=>dynamicsAt(inst,bar)));
 if(!marks.length)return '';
 return marks.every(mark=>mark===marks[0])?marks[0]:'mixed';
});
const dynamicsSelectionStatus=computed(()=>dynamicsSelectionMark.value==='mixed'
 ?'Mixed dynamics':dynamicsSelectionMark.value
 ?'Current: '+dynamicsSelectionMark.value:'No single dynamic assigned');
watch([noteLoopFrom,noteLoopTo,noteEditorTab],()=>{
 if(noteEditorTab.value!=='expression')return;
 const visible=new Set(dynamicsPreviewBars.value);
 dynamicsSelectedBars.value=dynamicsSelectedBars.value.filter(bar=>visible.has(bar));
});
function selectDynamicsLoop(){dynamicsSelectedBars.value=[...dynamicsPreviewBars.value];}
function clearDynamicsSelection(){dynamicsSelectedBars.value=[];}
/** Suggest a ramp only when explicit endpoint dynamics agree about its direction. */
const dynamicsShapeSuggestion=computed<'crescendo'|'diminuendo'|null>(()=>{
 const span=dynamicsSelectedSpan.value;
 if(!span)return null;
 const shared=dynamicsTargets(span.first).filter(inst=>dynamicsTargets(span.last).includes(inst));
 const directions=new Set<number>();
 for(const inst of shared){
  const start=dynamicsAt(inst,span.first),end=dynamicsAt(inst,span.last);
  if(!start||!end||start===end)continue;
  const from=DYNAMIC_MARKS.indexOf(start as DynamicMark),to=DYNAMIC_MARKS.indexOf(end as DynamicMark);
  if(from>=0&&to>=0)directions.add(Math.sign(to-from));
 }
 if(directions.size!==1)return null;
 return directions.has(1)?'crescendo':'diminuendo';
});
function applyDynamicsMarkToSelection(mark:string){
 const bars=dynamicsSelectedBars.value;
 if(!bars.length){message.value='Select one or more measures first.';return;}
 project.value.measureDynamics??={};
 let assignments=0;
 for(const bar of bars)for(const inst of dynamicsTargets(bar)){
  const key=`${inst}:${bar}`;
  const entry={...(project.value.measureDynamics[key]??{})};
  if(mark)entry.start=mark as DynamicMark;else delete entry.start;
  if(!entry.start&&!entry.end)delete project.value.measureDynamics[key];
  else project.value.measureDynamics[key]=entry;
  assignments++;
 }
 message.value=`${mark?'Set '+mark:'Cleared dynamic'} in ${bars.length} selected measure(s) · ${assignments} part assignments.`;
}
function dynamicsTargets(barIndex:number):Instrument[]{
  const roster=projectInstruments(project.value);
  if(dynamicsScope.value==='all')return roster;
  if(dynamicsScope.value==='instrument')return roster.includes(noteInst.value)?[noteInst.value]:[];
  return roster.filter(inst=>effectiveRole(inst,barIndex)===dynamicsRole.value);
}
function dynamicsAt(inst:Instrument,barIndex:number):string{
  return project.value.measureDynamics?.[`${inst}:${barIndex}`]?.start??'';
}
function applyDynamicsMarkToBar(barIndex:number,mark:string){
  const targets=dynamicsTargets(barIndex);
  if(!targets.length){message.value='No instruments assigned to this role in this section.';return;}
  project.value.measureDynamics??={};
  for(const inst of targets){
    const key=`${inst}:${barIndex}`;
    const existing={...(project.value.measureDynamics[key]??{})};
    if(mark)existing.start=mark as DynamicMark;else delete existing.start;
    if(!existing.start&&!existing.end)delete project.value.measureDynamics[key];else project.value.measureDynamics[key]=existing;
  }
  selectedBar.value=barIndex;
  message.value=`Updated dynamics in measure ${barIndex+1} for ${targets.length} instrument(s).`;
}
function applyDynamicsGesture(shape:'crescendo'|'diminuendo'|'swell'|'constant'){
  const bars=dynamicsSelectedBars.value;
  if(!bars.length){message.value='Select measures before applying a dynamic shape.';return;}
  if(shape!=='constant'&&(!dynamicsSelectedSpan.value||(shape==='swell'&&bars.length<3))){
   message.value='Select consecutive measures (at least three for a swell) to shape a phrase.';return;
  }
  const first=bars[0],last=bars[bars.length-1],selected=new Set(bars);
  const velocity:Record<DynamicMark,number>={ppp:24,pp:36,p:48,mp:64,mf:80,f:96,ff:112,fff:124};
  const base=velocity[dynamicsMark.value];
  const start=shape==='crescendo'?Math.max(1,base-35):shape==='diminuendo'?Math.min(127,base+30):shape==='swell'?Math.max(1,base-25):base;
  const end=shape==='crescendo'?Math.min(127,base+30):shape==='diminuendo'?Math.max(1,base-35):shape==='swell'?Math.max(1,base-25):base;
  const targets=new Set<Instrument>();
  project.value.expressionRanges??=[];
  project.value.measureDynamics??={};
  for(let bar=first;bar<=last;bar++){
    if(!selected.has(bar))continue;
    const active=dynamicsTargets(bar);
    for(const inst of active)targets.add(inst);
    const ratio=last===first?1:(bar-first)/(last-first);
    const level=shape==='swell'?start+(Math.min(1,ratio*2,2-ratio*2))*(Math.min(127,base+25)-start):start+(end-start)*ratio;
    const mark=DYNAMIC_MARKS.reduce((best,candidate)=>Math.abs(velocity[candidate]-level)<Math.abs(velocity[best]-level)?candidate:best,dynamicsMark.value);
    for(const inst of active){
      const key=`${inst}:${bar}`;
      project.value.measureDynamics[key]={...(project.value.measureDynamics[key]??{}),start:mark};
    }
  }
  if(shape!=='constant'){
    // Split by consecutive role membership, so changing roles between sections
    // never extends a gesture onto instruments outside the chosen role.
    for(const inst of targets){
      let segmentStart=-1;
      for(let bar=first;bar<=last+1;bar++){
        const active=bar<=last&&dynamicsTargets(bar).includes(inst);
        if(active&&segmentStart<0)segmentStart=bar;
        if(!active&&segmentStart>=0){
          const segmentEnd=bar-1;
          if(segmentEnd>segmentStart){
            const relative=(b:number)=>last===first?1:(b-first)/(last-first);
            const level=(b:number)=>shape==='swell'?start+Math.min(1,relative(b)*2,2-relative(b)*2)*(Math.min(127,base+25)-start):start+(end-start)*relative(b);
            project.value.expressionRanges.push({instrument:inst,startMeasure:segmentStart,endMeasure:segmentEnd,startBeat:0,endBeat:project.value.beats,from:Math.round(level(segmentStart)),to:Math.round(level(segmentEnd))});
          }
          segmentStart=-1;
        }
      }
    }
  }
  message.value=`Applied ${shape} across measures ${first+1}–${last+1} to ${targets.size} instrument(s).`;
}

function addExpressionRange(){
  const start=expressionStart.value-1,end=expressionEnd.value-1,startBeat=expressionStartBeat.value-1,endBeat=expressionEndBeat.value;
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>=project.value.bars.length||!Number.isFinite(startBeat)||!Number.isFinite(endBeat)||startBeat<0||startBeat>=project.value.beats||endBeat<=0||endBeat>project.value.beats||Math.abs(startBeat*4-Math.round(startBeat*4))>1e-7||Math.abs(endBeat*4-Math.round(endBeat*4))>1e-7||(end*project.value.beats+endBeat<=start*project.value.beats+startBeat)||
     ![expressionFrom.value,expressionTo.value].every(n=>Number.isInteger(n)&&n>=1&&n<=127)){
    message.value='Expression range needs ordered measure numbers and velocities from 1 to 127.';return;
  }
  project.value.expressionRanges??=[];
  project.value.expressionRanges.push({instrument:noteInst.value,startMeasure:start,endMeasure:end,startBeat,endBeat,from:expressionFrom.value,to:expressionTo.value});
  message.value=`Added ${expressionFrom.value<expressionTo.value?'crescendo':'decrescendo'} for ${noteInst.value}, measures ${start+1}–${end+1}.`;
}
function removeExpressionRange(index:number){project.value.expressionRanges?.splice(index,1);}
function setMeasureDynamic(which:'start'|'end',raw:string){
  const key=`${noteInst.value}:${selectedBar.value}`;
  project.value.measureDynamics??={};
  const entry={...(project.value.measureDynamics[key]??{})};
  if(raw==='')delete entry[which];else entry[which]=raw as DynamicMark;
  if(!entry.start&&!entry.end)delete project.value.measureDynamics[key];else project.value.measureDynamics[key]=entry;
}
function currentMeasureDynamic(which:'start'|'end'):string{return project.value.measureDynamics?.[`${noteInst.value}:${selectedBar.value}`]?.[which]??'';}
function setDuckingEnabled(e:Event){project.value.melodyDucking??={enabled:true,reduction:22};project.value.melodyDucking.enabled=(e.target as HTMLInputElement).checked;}
function setDuckingReduction(e:Event){project.value.melodyDucking??={enabled:true,reduction:22};project.value.melodyDucking.reduction=Math.max(0,Math.min(75,Number((e.target as HTMLInputElement).value)));}
const currentExpressionRanges=computed(()=>project.value.expressionRanges?.map((r,index)=>({...r,index})).filter(r=>r.instrument===noteInst.value)??[]);
const slideSupported=computed(()=>noteInst.value!=='Piano'&&selectedEvent.value?.technique!=='pizzicato');
const noteInst=ref<Instrument>(activeRoster.value.includes('Violin I')?'Violin I':activeRoster.value[0]);
watch([noteInst,localSongId],()=>{
 captureLayoutChoice.value=undefined;
 compactCaptureLayout=undefined;
},{flush:'sync'});
watch(captureInputLayout,layout=>{
 fitCaptureStrings();
 if(layout==='keyboard')void nextTick(fitCaptureKeyboardToWidth);
});
watch(showExpressivePiano,value=>{
 if(!value){pianoRecordSurface.value?.cancelGestures();pianoRecordMonitor.clear();pianoRecordPedalDown.value=false;}
},{flush:'sync'});
watch(expressiveRecordFamily,(_family,previous)=>{
 if(previous){expressiveRecordInput.clear(performance.now());expressiveRecordSurface.value?.cancelGestures();}
 if(previous==='Guitar')recordGuitarSetupAltered.value=false;
},{flush:'sync'});
watch([noteInst,localSongId,()=>project.value.beats],()=>{recordGuitarCompas.value='off';recordGuitarSetupAltered.value=false;});
watch(captureMaxFret,max=>{
 captureFretManual=false;
 captureFretCount.value=max+1;
 captureFretStart.value=0;
});
watch([homeOpen,performanceMode,active,noteEditorTab,noteInst,localSongId,captureFirst,captureLast],()=>{
 if(midiCaptureStarting.value){cancelPendingMidiCapture();captureFeedback.value='MIDI recording start cancelled.';}
 cancelMidiStep();
},{flush:'sync'});

watch([active,noteInst,noteEditorTab,auditionEnabled],stopGuitarNoteAudition);
watch(noteInst,inst=>{if(captureAuditioning.value)stopPlayback();if(noteLoopPlaying.value)stopNoteLoop();try{localStorage.setItem('tango-last-note-instrument',inst);}catch{/* Storage disabled. */}});
const noteEditorRegion=ref<HTMLElement|null>(null);
const noteStep=ref(0.5);
const tripletGrid=computed(()=>Math.abs(noteStep.value-1/3)<1e-8||Math.abs(noteStep.value-1/6)<1e-8);
const noteRhythmPreset=ref<'auto'|'off'|RhythmPreset>('auto');
// Resolve committed per-measure provenance, never the currently auditioned draft.
function effectiveNoteRhythmPreset(bar=selectedBar.value):RhythmPreset|'off'{
 if(noteRhythmPreset.value==='style')return orchestraStyleRhythmForMeasure(project.value,bar);
 if(noteRhythmPreset.value!=='auto')return noteRhythmPreset.value;
 return committedNamedRhythmPreset(sourceScore.value[noteInst.value]??[],project.value.beats,bar);
}
const activeNoteRhythmPreset=computed(()=>effectiveNoteRhythmPreset());
const isRhythmGuideBeat=(beat:number,bar=selectedBar.value)=>{
 const preset=effectiveNoteRhythmPreset(bar);
 return preset!=='off'&&presetRhythmSlots(preset,project.value.beats,noteInst.value,project.value.profile).some(s=>Math.abs(s.beat-beat)<1e-6);
};
function snapEditorEntry(entry:NoteEntryEdit):NoteEntryEdit{
 const preset=effectiveNoteRhythmPreset(entry.bar);
 const slot=preset==='off'?undefined:nearestRhythmSlot(entry.beat,preset,project.value.beats,noteInst.value,project.value.profile,.5);
 return slot&&preset!=='off'?{...entry,beat:slot.beat,rhythm:{preset,originalBeat:entry.beat,accent:slot.accent}}:entry;
}
function rhythmCue(n:Note):string{
 return n.rhythmSource&&rhythmAttachmentValid(n,project.value.beats)?rhythmAttachmentLabel(n.rhythmSource):'';
}
function selectRhythmPreset(value:string){
 if(value==='auto'||value==='off'||RHYTHM_PRESETS.some(p=>p.id===value))noteRhythmPreset.value=value as 'auto'|'off'|RhythmPreset;
}
const noteLength=ref<number|'auto'>('auto');
const newNoteArticulation=ref<'inherit'|'staccato'|'marcato_staccato'|'legato'>('inherit');
const editorAccidentals=ref<'auto'|'sharp'|'flat'>('auto');
const noteCenter=ref(72);
const noteViewStart=ref(60);
const noteViewEnd=ref(77);
const noteViewCustom=ref(false);
const noteViewOptions=computed(()=>Array.from({length:noteCtx.value.range[1]-noteCtx.value.range[0]+1},(_,i)=>noteCtx.value.range[0]+i));
function changeNoteViewStart(){
  noteViewStart.value=Math.max(noteCtx.value.range[0],Math.min(noteCtx.value.range[1],Math.round(Number(noteViewStart.value))));
  if(noteViewStart.value>noteViewEnd.value)noteViewEnd.value=noteViewStart.value;
  noteViewCustom.value=true;
}
function changeNoteViewEnd(){
  noteViewEnd.value=Math.max(noteCtx.value.range[0],Math.min(noteCtx.value.range[1],Math.round(Number(noteViewEnd.value))));
  if(noteViewEnd.value<noteViewStart.value)noteViewStart.value=noteViewEnd.value;
  noteViewCustom.value=true;
}
function shiftNoteView(semitones:number){
  const [lo,hi]=noteCtx.value.range;
  const span=noteViewEnd.value-noteViewStart.value;
  const start=Math.max(lo,Math.min(hi-span,noteViewStart.value+semitones));
  noteViewStart.value=start;noteViewEnd.value=start+span;noteViewCustom.value=true;
}

const pianoTrebleCenter=ref(73);
const pianoBassCenter=ref(49);
const pianoSplit=computed({
  get:()=>project.value.pianoSplitPitch??60,
  set:(pitch:number)=>{project.value.pianoSplitPitch=Math.max(48,Math.min(72,Math.round(pitch)));}
});
const noteSelected=ref(-1);
const writtenDurationDraft=ref('1');
watch(selectedBar,()=>{writtenDurationDraft.value='';});
type NoteDrag={
  mode:'move'|'resize-left'|'resize-right';pointerId:number;
  startX:number;startY:number;
  cellWidth:number;rowHeight:number;moved:boolean;longPress:ReturnType<typeof setTimeout>|null;
  original:Note;latest?:{start:number;duration:number;pitchDelta:number};
  key:string;project:Project;instrument:Instrument;
};
let noteDrag:NoteDrag|null=null;
const draggingNote=ref(false);
let suppressNoteClick=false;
/** Three gestures share the same stable grid coordinates: the center moves a note
 * horizontally and vertically; the left/right grips adjust its written endpoints.
 * The note element itself can be replaced while dragging, so pointer capture belongs
 * to the persistent scroller and all changes are committed atomically.
 */
function beginNoteDrag(event:PointerEvent,note:Note){
  const index=noteMeasure.value.indexOf(note);if(index<0||!event.isPrimary||event.button!==0)return;
  const target=event.currentTarget as HTMLElement;
  const grid=target.closest<HTMLElement>('.note-lane-grid');
  const scroller=target.closest<HTMLElement>('.note-grid-scroll');
  if(!grid||!scroller)return;
  const handle=(event.target as HTMLElement).closest<HTMLElement>('.note-resize-handle');
  const mode:NoteDrag['mode']=handle?.classList.contains('note-resize-handle-left')?'resize-left':handle?'resize-right':'move';
  noteSelected.value=index;
  const gridRect=grid.getBoundingClientRect();
  const cellWidth=gridRect.width/(noteBeats.value.length*focusVisibleMeasures.value.length);
  if(!(cellWidth>0&&gridRect.height>0))return;
  scroller.setPointerCapture(event.pointerId);
  noteDrag={mode,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,
    cellWidth,rowHeight:gridRect.height,moved:false,longPress:null,original:note,
    key:quickNoteKey(note),project:project.value,instrument:noteInst.value};
  noteDrag.longPress=setTimeout(()=>{if(noteDrag&&!noteDrag.moved){if(noteFocusMode.value)noteFocusMore.value=true;else noteDetailsPopup.value=true;suppressNoteClick=true;}},600);
}
function moveNoteDrag(event:PointerEvent){
  const drag=noteDrag;if(!drag||event.pointerId!==drag.pointerId)return;
  if(!drag.moved&&Math.abs(event.clientX-drag.startX)+Math.abs(event.clientY-drag.startY)<5)return;
  drag.moved=true;draggingNote.value=true;
  if(drag.longPress){clearTimeout(drag.longPress);drag.longPress=null;}
  const dx=event.clientX-drag.startX;
  const beats=project.value.beats,total=project.value.bars.length*beats;
  let absoluteStart=drag.original.start;
  let duration=drag.original.duration;
  let pitchDelta=0;
  if(drag.mode==='resize-right'){
    duration=Math.max(Math.min(0.25,noteStep.value),Math.min(total-drag.original.start,duration+Math.round(dx/drag.cellWidth)*noteStep.value));
  }else if(drag.mode==='resize-left'){
    const geometry=dragAbsoluteNoteLeftEdge(drag.original.start,duration,dx,drag.cellWidth,noteStep.value);
    absoluteStart=geometry.start;duration=geometry.duration;
  }else{
    absoluteStart=dragAbsoluteNotePosition(drag.original.start,duration,dx,drag.cellWidth,noteStep.value,total);
    const deltaPitch=Math.round((drag.startY-event.clientY)/drag.rowHeight);
    const [lo,hi]=noteCtx.value.range;
    pitchDelta=Math.max(lo,Math.min(hi,drag.original.pitch+deltaPitch))-drag.original.pitch;
  }
  const geometry={start:absoluteStart,duration,pitchDelta};
  if(drag.latest?.pitchDelta===pitchDelta&&drag.latest.start===absoluteStart&&drag.latest.duration===duration)return;
  drag.latest=geometry;
  if(!pitchDelta&&absoluteStart===drag.original.start&&duration===drag.original.duration){quickDraft.value=null;return;}
  stageNoteGeometry(drag.project,drag.instrument,drag.key,geometry);
}
function stageNoteGeometry(base:Project,instrument:Instrument,key:string,geometry:NoteGeometryEdit){
 try{
  if(base!==project.value||instrument!==noteInst.value)throw Error('The editing context changed');
  const written=sourceScore.value[instrument]??[], keys=editPartNoteKeys(written);
  const original=written.find(n=>keys.get(n)===key);
  if(original&&geometry.start!==original.start&&Math.abs(geometry.duration-original.duration)<1e-7){
   const bar=Math.floor(geometry.start/base.beats),preset=effectiveNoteRhythmPreset(bar);
   const slot=preset==='off'?undefined:nearestRhythmSlot(geometry.start-bar*base.beats,preset,base.beats,instrument,base.profile,.5);
   if(slot&&bar*base.beats+slot.beat+geometry.duration<=base.bars.length*base.beats)geometry={...geometry,start:bar*base.beats+slot.beat};
  }
  const result=executeMusicalEdit({project:base,score:sourceScore.value,instrument,selection:{kind:'notes',keys:[key]},geometry},'timing','geometry');
  quickDraft.value={base,result,selectMovedNote:true};
 }catch(error){quickDraft.value=null;message.value=`Cannot move or resize note: ${String(error)}`;}
}
function cancelNoteDrag(){
  if(!noteDrag)return;
  if(noteDrag.longPress)clearTimeout(noteDrag.longPress);
  if(noteDrag.moved)quickDraft.value=null;
  noteDrag=null;draggingNote.value=false;
}
function endNoteDrag(event:PointerEvent){
  const drag=noteDrag;
  if(!drag||event.pointerId!==drag.pointerId)return;
  if(event.type!=='pointerup'){cancelNoteDrag();return;}
  if(drag.longPress)clearTimeout(drag.longPress);
  noteDrag=null;draggingNote.value=false;
  if(drag.moved){suppressNoteClick=true;if(!quickPreview.value)commitQuickDraft();}
  setTimeout(()=>{suppressNoteClick=false;},80);
}
function nudgeSelectedNote(delta:number){
  const note=selectedEvent.value;
  if(!note)return;
  const beats=project.value.beats;
  const local=note.start-selectedBar.value*beats;
  const next=Number(Math.max(0,Math.min(beats-0.25,local+delta)).toFixed(4));
  if(Math.abs(next-local)<1e-8){
    message.value='Cannot move note further within its starting measure.';
    return;
  }
  updateSelectedNote('start',String(next));
}
function changeNoteDuration(delta:number){
  if(!selectedEvent.value)return;
  const localStart=selectedEvent.value.start-selectedBar.value*project.value.beats;
  const maxDuration=project.value.bars.length*project.value.beats-selectedEvent.value.start;
  const next=Math.max(Math.min(0.25,noteStep.value),Math.min(maxDuration,selectedEvent.value.duration+delta));
  if(Math.abs(next-selectedEvent.value.duration)<0.0001){
    message.value=delta>0?'This note already reaches the end of the song.':'Minimum written duration is 0.25 beats.';
    return;
  }
  updateSelectedNote('duration',String(next));
}
function noteCellClick(pitch:number,beat:number){
 if(quickDraft.value||quickBrushActive.value)return;
  if(suppressNoteClick){suppressNoteClick=false;return;}
  if(quickMode.value==='create'){quickCreate(pitch,beat);return;}
  if(quickMode.value==='erase'){const n=noteMeasure.value[noteAt(pitch,beat)];if(n)quickErase(n);return;}
  if(multiNoteMode.value||quickScope.value!=='notes')return;
  toggleNote(pitch,beat);
}
function openNoteBarContext(pitch:number,beat:number,event?:MouseEvent|KeyboardEvent){
 event?.preventDefault();
 const index=noteAt(pitch,beat);if(index<0)return;
 noteSelected.value=index;
 if(noteFocusMode.value)noteFocusMore.value=true;
 else noteDetailsPopup.value=true;
}
function handleNoteBarContextKey(event:KeyboardEvent,pitch:number,beat:number){
 if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){
   event.preventDefault();openNoteBarContext(pitch,beat,event);
 }
}
function noteBarClick(pitch:number,beat:number){
  if(suppressNoteClick){suppressNoteClick=false;return;}
  const index=noteAt(pitch,beat);
  if(index>=0)selectNoteEvent(index);
}

const noteCtx=computed(()=>({...noteEditorContext(project.value,noteInst.value,selectedBar.value),range:editablePitchRange(noteInst.value,score.value[noteInst.value]??[],project.value)}));
const noteMeasure=computed(()=>[...(score.value[noteInst.value]??[])]
  .filter(n=>Math.floor((n.start+1e-7)/project.value.beats)===selectedBar.value)
  .sort((a,b)=>a.start-b.start||a.pitch-b.pitch));
const noteBeats=computed(()=>Array.from({length:Math.round(project.value.beats/noteStep.value)},(_,i)=>i*noteStep.value));
// Only a small buffered horizontal window is mounted in the piano roll.
// The complete selected range still controls playback, editing and exports.
const noteGridWindow=ref<NoteGridViewport>(noteGridViewport(2,16,0,900));
const noteGridViewportWidth=ref(900);
const noteWorkspaceViewport=shallowRef<{beat:number;source:'grid'|'score'|'navigation'}>();
function setNoteWorkspaceViewport(beat:number,source:'grid'|'score'|'navigation'){
 const beats=project.value.beats;
 const from=(focusVisibleMeasures.value[0]??0)*beats,to=((focusVisibleMeasures.value.at(-1)??0)+1)*beats;
 const next=Math.max(from,Math.min(to-1e-7,beat));
 if(Math.abs(next-(noteWorkspaceViewport.value?.beat??-1))>1e-7)noteWorkspaceViewport.value={beat:next,source};
}
let noteGridScrollLeft=0;
let noteGridScrollFrame=0;
let pendingNoteScrollLeft=0;
let pendingNoteScrollWidth=900;
const noteGridRenderedBounds=computed(()=>{
 const total=focusVisibleMeasures.value.length;
 const first=Math.max(0,Math.min(Math.max(0,total-1),noteGridWindow.value.first));
 const end=Math.max(first+1,Math.min(total,noteGridWindow.value.end));
 return {first,end};
});
const noteGridMeasures=computed(()=>{
 const {first,end}=noteGridRenderedBounds.value;
 return focusVisibleMeasures.value.slice(first,end);
});
const noteGridWindowStyle=computed(()=>{
 const {first,end}=noteGridRenderedBounds.value;
 const count=focusVisibleMeasures.value.length;
 const measurePx=noteBeats.value.length*NOTE_GRID_CELL_PX;
 const fits=NOTE_GRID_LABEL_PX+count*measurePx<=noteGridViewportWidth.value;
 return {left:`${first*measurePx}px`,width:first===0&&end===count&&fits?'100%':`${(end-first)*measurePx}px`};
});
const noteGridNotesByPitch=computed(()=>{
 const byPitch=new Map<number,Note[]>();
 const first=noteGridMeasures.value[0],last=noteGridMeasures.value.at(-1);
 if(first===undefined||last===undefined)return byPitch;
 const beats=project.value.beats;
 for(const note of quickDisplayScore.value[noteInst.value]??[]){
  if(note.start>=(last+1)*beats-1e-7||note.start+note.duration<=first*beats+1e-7)continue;
  const row=byPitch.get(note.pitch);
  if(row)row.push(note);else byPitch.set(note.pitch,[note]);
 }
 return byPitch;
});
function applyNoteGridViewport(left:number,width:number,followScroll:boolean){
 const range=focusVisibleMeasures.value;
 if(!range.length)return;
 noteGridViewportWidth.value=Math.max(1,width);
 const next=noteGridViewport(range.length,noteBeats.value.length,left,width);
 const prev=noteGridWindow.value;
 if(prev.first!==next.first||prev.end!==next.end||prev.leftPx!==next.leftPx||prev.widthPx!==next.widthPx)
  noteGridWindow.value=next;
 if(followScroll&&!noteDrag){
  const nextMeasure=range[next.active];
  if(nextMeasure!==undefined)activateGridMeasure(nextMeasure);
 }
}
function noteGridScrollers(){
 return Array.from(noteEditorRegion.value?.querySelectorAll<HTMLElement>('.note-grid-scroll')??[]);
}
function handleNoteGridScroll(event:Event){
 if(active.value!=='notes'||(noteEditorTab.value!=='notes'&&!quickSplit.value)||noteDrag)return;
 const element=event.currentTarget as HTMLElement;
 // Vertical swipes must not change the selected measure.
 if(Math.abs(element.scrollLeft-noteGridScrollLeft)<0.5)return;
 pendingNoteScrollLeft=element.scrollLeft;
 pendingNoteScrollWidth=element.clientWidth;
 if(noteGridScrollFrame)return;
 noteGridScrollFrame=requestAnimationFrame(()=>{
  noteGridScrollFrame=0;
  const left=pendingNoteScrollLeft;
  noteGridScrollLeft=left;
  applyNoteGridViewport(left,pendingNoteScrollWidth,false);
  setNoteWorkspaceViewport(((focusVisibleMeasures.value[0]??0)+left/(noteBeats.value.length*NOTE_GRID_CELL_PX))*project.value.beats,'grid');
  // Piano upper and lower staves share the same horizontal measure position.
  for(const scroller of noteGridScrollers())
   if(Math.abs(scroller.scrollLeft-left)>=0.5)scroller.scrollLeft=left;
 });
}
function refreshNoteGridViewport(alignSelected=false){
 if(active.value!=='notes'||(noteEditorTab.value!=='notes'&&!quickSplit.value))return;
 const scrollers=noteGridScrollers();
 const firstScroller=scrollers[0];
 if(!firstScroller)return;
 const first=focusVisibleMeasures.value[0]??selectedBar.value;
 const beat=noteWorkspaceViewport.value?.beat??selectedBar.value*project.value.beats;
 const offset=Math.max(0,beat/project.value.beats-first);
 const desired=alignSelected?offset*noteBeats.value.length*NOTE_GRID_CELL_PX:noteGridScrollLeft;
 const left=Math.max(0,Math.min(desired,firstScroller.scrollWidth-firstScroller.clientWidth));
 noteGridScrollLeft=left;
 pendingNoteScrollLeft=left;
 for(const scroller of scrollers)
  if(Math.abs(scroller.scrollLeft-left)>=0.5)scroller.scrollLeft=left;
 applyNoteGridViewport(left,firstScroller.clientWidth,false);
}
function refreshNoteGridViewportOnResize(){
 fitCaptureStrings();
 void nextTick(()=>refreshNoteGridViewport(false));
}
watch([noteLoopFrom,noteLoopTo,noteStep,()=>project.value.bars.length],()=>{
 setNoteWorkspaceViewport(noteWorkspaceViewport.value?.beat??selectedBar.value*project.value.beats,'navigation');
 void nextTick(()=>refreshNoteGridViewport(true));
});
watch([noteFocusMode,noteEditorTab,active],()=>{
 void nextTick(()=>refreshNoteGridViewport(false));
});

function snapSelectedNoteNow(){
 const original=selectedEvent.value;
 if(!original){message.value='Select a note to snap first.';return;}
 const preset=effectiveNoteRhythmPreset(Math.floor((original.start+1e-7)/project.value.beats));
 if(preset==='off'){message.value='Choose or apply a rhythm preset before snapping.';return;}
 const chord=noteMeasure.value.filter(note=>Math.abs(note.start-original.start)<1e-6);
 const originalKey=quickNoteKey(original);
 const writtenKeys=editPartNoteKeys(sourceScore.value[noteInst.value]??[]);
 try{
  const result=commitImmediateEdit('rhythm','snap-onset',{selection:{kind:'notes',keys:chord.map(quickNoteKey)},snapPreset:preset});
  const change=result.changes.modified.find(({before})=>writtenKeys.get(before)===originalKey);
  const note=change&&selectCommittedNote(editNoteKey(change.after));
  if(note)auditionEvent(note);
 }catch(error){message.value='Cannot snap: '+String(error);}
}
function releaseSelectedRhythmSource(){
 const selected=selectedEvent.value;if(!selected?.rhythmSource)return;
 const updated={...selected};delete updated.rhythmSource;
 try{
  commitInspectedNote(selected,updated);
  message.value='Cleared rhythm source label; note timing was not changed.';
 }catch(error){message.value='Could not clear rhythm source: '+String(error);}
}
function noteGridBeatLabel(beat:number):string {
  const whole=Math.floor(beat)+1;
  if(tripletGrid.value){const sub=Math.round((beat-Math.floor(beat))/noteStep.value);return sub?`${whole}·${sub+1}`:String(whole);}
  const subdivision=Math.round((beat-Math.floor(beat))*4);
  return subdivision===0?String(whole):subdivision===1?`${whole}e`:subdivision===2?`${whole}&`:`${whole}a`;
}

function pitchWindow(lo:number,hi:number,center:number):number[]{
  if(lo>hi)return [];
  const size=Math.min(18,hi-lo+1);
  const start=Math.max(lo,Math.min(hi-size+1,Math.round(center)-Math.floor(size/2)));
  return Array.from({length:size},(_,i)=>start+size-1-i);
}
const noteRows=computed(()=>{
  const [lo,hi]=noteCtx.value.range;
  return noteViewCustom.value
    ?Array.from({length:noteViewEnd.value-noteViewStart.value+1},(_,i)=>noteViewEnd.value-i)
    :pitchWindow(lo,hi,noteCenter.value);
});
const noteStaffViews=computed(()=>{
  if(noteInst.value!=='Piano')return [{id:'single',label:'Piano roll',clef:'',pitches:noteRows.value}];
  const [lo,hi]=editablePitchRange('Piano',score.value['Piano']??[]);
  const trebleLo=Math.max(lo,pianoSplit.value,noteViewCustom.value?noteViewStart.value:lo);
  const trebleHi=Math.min(hi,noteViewCustom.value?noteViewEnd.value:hi);
  const bassLo=Math.max(lo,noteViewCustom.value?noteViewStart.value:lo);
  const bassHi=Math.min(hi,pianoSplit.value-1,noteViewCustom.value?noteViewEnd.value:hi);
  const pitches=(lower:number,upper:number,center:number)=>noteViewCustom.value
    ?(lower<=upper?Array.from({length:upper-lower+1},(_,i)=>upper-i):[])
    :pitchWindow(lower,upper,center);
  return [
    {id:'treble',label:'Right hand · upper staff',clef:'Treble clef (G)',pitches:pitches(trebleLo,trebleHi,pianoTrebleCenter.value)},
    {id:'bass',label:'Left hand · lower staff',clef:'Bass clef (F)',pitches:pitches(bassLo,bassHi,pianoBassCenter.value)}
  ].filter(staff=>staff.pitches.length>0);
});
function shiftPianoRegister(staff:'treble'|'bass',semitones:number){
  if(noteViewCustom.value){shiftNoteView(semitones);return;}
  const [lo,hi]=editablePitchRange('Piano',score.value['Piano']??[]);
  if(staff==='treble')pianoTrebleCenter.value=Math.max(Math.max(lo,pianoSplit.value)+8,Math.min(hi-8,pianoTrebleCenter.value+semitones));
  else pianoBassCenter.value=Math.max(lo+8,Math.min(Math.min(hi,pianoSplit.value-1)-8,pianoBassCenter.value+semitones));
}
const selectedEvent=computed(()=>noteMeasure.value[noteSelected.value]);
const multiNoteMode=ref(false);
const multiNoteKeys=ref<string[]>([]);
const quickNoteCategory=ref<EditCategory>('pitch');
const quickGuitarIncludeProtected=ref(false);
const quickGuitarCommands=computed(()=>instrumentFamily(noteInst.value)==='Guitar'&&isGuitarEdit(quickNoteCategory.value));
const quickScope=ref<'notes'|'measures'>('notes');
const compactQuickAction=ref('');
const quickParametersOpen=ref(false);
const quickMode=ref<'select'|'create'|'erase'>('select');
const quickBrush=ref<BrushKind|''>('');
const quickBrushReplace=ref(false);
const quickBrushOptions=computed(()=>instrumentBrushes(noteInst.value));
const quickSplit=ref(false);
watch(noteEditorTab,tab=>{if(tab!=='notes'&&tab!=='score')quickSplit.value=false;});
const scoreWorkspaceViewport=computed(()=>noteWorkspaceViewport.value??{beat:selectedBar.value*project.value.beats,source:'navigation' as const});
watch(selectedBar,bar=>{if(active.value==='notes')setNoteWorkspaceViewport(bar*project.value.beats,'navigation');});
watch([noteEditorTab,quickSplit],()=>{void nextTick(()=>refreshNoteGridViewport(true));});
watch(noteWorkspaceViewport,viewport=>{if(viewport?.source!=='grid')void nextTick(()=>refreshNoteGridViewport(true));});
const quickPreview=ref((()=>{try{return localStorage.getItem('tango-musical-edit-preview')!=='false';}catch{return true;}})());
watch(quickPreview,v=>{try{localStorage.setItem('tango-musical-edit-preview',String(v));}catch{}});
const quickDraft=shallowRef<{base:Project;result:MusicalEditResult;selectMovedNote?:boolean}|null>(null);
const quickBrushActive=computed(()=>quickMode.value==='create'&&quickBrush.value!==''&&!quickDraft.value);
const quickDisplayScore=computed(()=>{
 const result=quickDraft.value?.result;
 return result?adaptTransposedScore(result.score,result.project):score.value;
});
const quickPreviewMarks=computed(()=>{
 const result=quickDraft.value?.result,inst=noteInst.value;
 if(result)return projectEditPreview(result.changes,sourceScore.value[inst]??[],score.value[inst]??[],result.score[inst]??[],quickDisplayScore.value[inst]??[]);
});
const gridPreviewOriginals=computed(()=>{
 const marks=new Map<number,PreviewOriginal[]>();
 const first=noteGridMeasures.value[0],last=noteGridMeasures.value.at(-1);
 if(first===undefined||last===undefined)return marks;
 const beats=project.value.beats;
 for(const original of quickPreviewMarks.value?.before??[]){
  const note=original.note;
  if(note.start>=(last+1)*beats-1e-7||note.start+note.duration<=first*beats+1e-7)continue;
  const row=marks.get(note.pitch);
  if(row)row.push(original);else marks.set(note.pitch,[original]);
 }
 return marks;
});
function gridNotePosition(note:Note){
 const beats=project.value.beats,measures=focusVisibleMeasures.value;
 const from=measures[0]*beats,to=(measures[measures.length-1]+1)*beats;
 return noteGridSpan(note,from,to);
}
function gridPreviewLabel(note:Note,kind:'added'|'modified'|'original'|'deleted'|undefined){
 if(!kind)return;
 const bar=Math.floor((note.start+1e-7)/project.value.beats);
 const beat=Number((note.start-bar*project.value.beats+1).toFixed(2));
 const state={added:'Proposed addition',modified:'Proposed change',original:'Original note',deleted:'Proposed removal'}[kind];
 return `${state}, ${displayPitch(note.pitch)}, measure ${bar+1}, beat ${beat}`;
}
const quickRole=ref<Role|'inherit'>('inherit');
const quickPitch=ref(72),quickBeat=ref(1);
const quickSourceKeys=computed(()=>editPartNoteKeys(sourceScore.value[noteInst.value]??[],score.value[noteInst.value]??[]));
const quickDraftKeys=computed(()=>quickDraft.value?editPartNoteKeys(quickDraft.value.result.score[noteInst.value]??[],quickDisplayScore.value[noteInst.value]??[]):undefined);
const quickNoteKey=(note:Note)=>quickSourceKeys.value.get(note)??quickDraftKeys.value?.get(note)??editNoteKey(note);
const quickSelection=computed<EditSelection>(()=>{
 const last=Math.max(0,project.value.bars.length-1);
 const clamp=(bar:number)=>Math.max(0,Math.min(bar,last));
 switch(quickScope.value){
  case 'measures':{
   const from=clamp(noteLoopFrom.value-1);
   return {kind:'measures',from,to:Math.max(from,clamp(noteLoopTo.value-1))};
  }
  default:return {kind:'notes',keys:multiNoteMode.value?multiNoteKeys.value:selectedEvent.value?[quickNoteKey(selectedEvent.value)]:[]};
 }
});
const resolvedQuickSelection=computed(()=>resolveEditSelection(project.value,sourceScore.value[noteInst.value]??[],quickSelection.value,false));
const quickSelectedNotes=computed(()=>{
 const chosen=new Set(resolvedQuickSelection.value.notes);
 const displayed=score.value[noteInst.value]??[];
 return new Set((sourceScore.value[noteInst.value]??[]).flatMap((note,i)=>chosen.has(note)&&displayed[i]?[displayed[i]]:[]));
});
const quickSelectedDisplayNotes=computed(()=>{
 const draft=quickDraft.value?.result;
 if(!draft)return quickSelectedNotes.value;
 const selected=new Set([...quickSelectedNotes.value].map(quickNoteKey));
 const sourceKeys=editPartNoteKeys(sourceScore.value[noteInst.value]??[]);
 for(const {before,after} of draft.changes.modified){
  const key=sourceKeys.get(before);
  if(key&&selected.has(key))selected.add(editNoteKey(after));
 }
 return new Set((quickDisplayScore.value[noteInst.value]??[]).filter(note=>selected.has(quickNoteKey(note))));
});
const quickSelectionCount=computed(()=>quickScope.value==='notes'?resolvedQuickSelection.value.notes.length:resolvedQuickSelection.value.measures.length);
const quickCategories=computed(()=>editCategories.filter(c=>musicalEditActions(c.id,noteInst.value).length));
const quickActionSelectionCount=computed(()=>(quickNoteCategory.value==='bow'||quickGuitarCommands.value)?resolvedQuickSelection.value.notes.length:quickSelectionCount.value);
const quickNoteActions=computed(()=>{
 const actions=musicalEditActions(quickNoteCategory.value,noteInst.value);
 if(quickNoteCategory.value!=='bow')return actions;
 // One pair of notation marks: assign a single note, or plan a selected passage.
 const planning=quickActionSelectionCount.value>1;
 return actions.filter(action=>planning? !['down','up'].includes(action.value):!['plan-down','plan-up'].includes(action.value));
});
function quickNoteSelected(n:Note){return quickSelectedDisplayNotes.value.has(n);}
function toggleQuickNote(n:Note){
 const key=quickNoteKey(n);multiNoteKeys.value=multiNoteKeys.value.includes(key)?multiNoteKeys.value.filter(k=>k!==key):[...multiNoteKeys.value,key];
}
// The compact dropdown is the fallback. Measure the rendered labels instead
// of guessing how many actions will fit on a tablet or in split view.
const tabletActionSlot=ref<HTMLElement>();
const tabletActionButtons=ref<HTMLElement>();
const tabletActionSelect=ref<HTMLSelectElement>();
const compactRunButton=ref<HTMLButtonElement>();
const tabletInlineActions=ref(false);
function updateTabletActionFit(){
 const slot=tabletActionSlot.value,buttons=tabletActionButtons.value;
 const fits=quickNoteCategory.value!=='create'&&!!quickNoteActions.value.length&&!!slot&&!!buttons&&
  buttons.offsetWidth>0&&buttons.offsetWidth<=slot.clientWidth;
 const hadButtonFocus=tabletInlineActions.value&&!fits&&buttons?.contains(document.activeElement);
 const hadFallbackFocus=!tabletInlineActions.value&&fits&&
  (document.activeElement===tabletActionSelect.value||document.activeElement===compactRunButton.value);
 tabletInlineActions.value=fits;
 if(hadButtonFocus)void nextTick(()=>tabletActionSelect.value?.focus());
 if(hadFallbackFocus)void nextTick(()=>(buttons?.querySelector<HTMLButtonElement>('button:not(:disabled)')
   ??tabletActionSlot.value?.parentElement?.querySelector<HTMLSelectElement>('[aria-label="Action category"]'))?.focus());
}
watch([tabletActionSlot,tabletActionButtons],([slot,buttons],_old,onCleanup)=>{
 if(!slot||!buttons||typeof ResizeObserver==='undefined'){tabletInlineActions.value=false;return;}
 const observer=new ResizeObserver(updateTabletActionFit);
 observer.observe(slot);observer.observe(buttons);updateTabletActionFit();
 onCleanup(()=>observer.disconnect());
},{flush:'post'});
watch([quickNoteActions,quickNoteCategory],()=>void nextTick(updateTabletActionFit));
watch(quickNoteCategory,()=>{compactQuickAction.value='';quickParametersOpen.value=false;quickGuitarIncludeProtected.value=false;});
watch(quickNoteActions,()=>{if(!quickNoteActions.value.some(a=>a.value===compactQuickAction.value))compactQuickAction.value='';});
function closeCompactSelectionOptions(event:KeyboardEvent){
 const details=event.currentTarget as HTMLDetailsElement;
 if(!details.open)return;
 event.stopPropagation();details.open=false;details.querySelector('summary')?.focus();
}
function setQuickMode(mode:'select'|'create'|'erase'){quickDraft.value=null;quickMode.value=mode;if(mode==='create')quickNoteCategory.value='create';}
watch([noteInst,active,localSongId],()=>{quickGuitarIncludeProtected.value=false;independentNoteLoop.value=false;compactQuickAction.value='';quickParametersOpen.value=false;multiNoteMode.value=false;multiNoteKeys.value=[];quickDraft.value=null;quickScope.value='notes';quickMode.value='select';quickRole.value='inherit';quickBrush.value='';quickBrushReplace.value=false;if(!quickCategories.value.some(c=>c.id===quickNoteCategory.value))quickNoteCategory.value='pitch';});
watch([noteLoopFrom,noteLoopTo],()=>{quickDraft.value=null;});
watch(project,()=>{quickDraft.value=null;cancelNoteDrag();},{deep:true,flush:'sync'});
watch([noteInst,active,noteEditorTab],cancelNoteDrag,{flush:'sync'});
const quickAuditionPlaying=ref(false);
const quickAuditionAccompaniment=ref(false);
let quickAuditionTimer:ReturnType<typeof setTimeout>|undefined;
let quickAuditionSession=0;
let quickAuditionOutput:GainNode|undefined;
function stopQuickAudition(){
 if(quickAuditionPlaying.value)stopPlayback();
 else quickAuditionSession++;
}
watch(quickDraft,stopQuickAudition,{flush:'sync'});
watch([rehearsalSpeed,quickAuditionAccompaniment],stopQuickAudition,{flush:'sync'});
watch(noteEditorTab,tab=>{if(tab!=='notes'&&tab!=='score')stopQuickAudition();});
async function auditionQuickDraft(){
 if(quickAuditionPlaying.value){stopQuickAudition();return;}
 const draft=quickDraft.value;if(!draft)return;
 stopPlayback();const session=++quickAuditionSession;
 try{
  Tone=await startAudioFromGesture();
  if(session!==quickAuditionSession||quickDraft.value!==draft)return;
  const p=draft.result.project;
  const playback=draftAuditionEvents(p,quickDisplayScore.value,noteInst.value,noteLoopFrom.value-1,noteLoopTo.value-1,rehearsalSpeed.value,quickAuditionAccompaniment.value);
  if(!playback.events.length){message.value='The proposed range is silent.';return;}
  await prepareSamples([...new Set(playback.events.map(event=>event.instrument))]);
  if(session!==quickAuditionSession||quickDraft.value!==draft)return;
  const transport=Tone.getTransport();transport.stop();transport.cancel();transport.position=0;
  transport.bpm.value=p.bpm;
  const context=Tone.getContext().rawContext as AudioContext;
  const output=context.createGain();
  output.connect(context.destination);
  quickAuditionOutput=output;
  quickAuditionPlaying.value=true;
  for(const {instrument,note,event,onset,duration} of playback.events){
   transport.scheduleOnce(time=>{
    if(session!==quickAuditionSession)return;
    renderArrangementNote(instrument,note,event,duration,time,1,{project:p,output});
   },onset);
  }
  transport.start('+0.05');
  quickAuditionTimer=setTimeout(()=>{if(session===quickAuditionSession)stopQuickAudition();},playback.length*1000+150);
 }catch(error){stopQuickAudition();message.value='Preview audition failed: '+String(error);}
}
function commitQuickDraft(){
 if(draggingNote.value)return;
 const draft=quickDraft.value;if(!draft)return;
 stopQuickAudition();
 if(draft.base!==project.value){quickDraft.value=null;message.value='Project changed; create a new preview.';return;}
 quickDraft.value=null;project.value=draft.result.project;
 if(draft.selectMovedNote){
  const note=(score.value[noteInst.value]??[]).find(note=>quickSourceKeys.value.get(note)===draft.result.keys[0]);
  if(note){
   multiNoteMode.value=false;multiNoteKeys.value=[];
   activateGridMeasure(Math.floor((note.start+1e-7)/project.value.beats));
   noteSelected.value=noteMeasure.value.indexOf(note);
   auditionEvent(note);
  }
 }else if(quickScope.value==='notes'){multiNoteMode.value=true;multiNoteKeys.value=draft.result.keys;}
 message.value=[draft.result.description,...draft.result.warnings].join('. ');
}
function applyQuickNote(value:string,entry?:NoteEntryEdit,override?:EditSelection,category=quickNoteCategory.value,brush?:MusicalBrush){
 try{
  if(quickDraft.value)throw Error('Apply or cancel the current preview first');
  const base=project.value;
  const selection=override??quickSelection.value;
  if(category==='create'&&(value==='replace'||brush?.replace)&&!quickPreview.value&&!window.confirm('Replace editable notes in the selected range?'))return;
  const result=executeMusicalEdit({project:base,score:sourceScore.value,instrument:noteInst.value,selection,role:quickRole.value==='inherit'?undefined:quickRole.value,duration:noteLength.value==='auto'?undefined:noteLength.value,entry:category==='create'&&value==='insert'?snapEditorEntry(entry??{bar:selectedBar.value,beat:quickBeat.value-1,pitch:quickPitch.value}):entry,brush,includeProtected:quickGuitarIncludeProtected.value},category,value);
  quickDraft.value={base,result};
  if(!quickPreview.value&&!guitarScoreEdit(category,value))commitQuickDraft();
  return true;
 }catch(error){message.value='Musical edit rejected: '+String(error);return false;}
}
function proposeMusicalBrush(stroke:BrushStroke){
 const kind=quickBrush.value;
 if(!kind||!quickBrushActive.value)return;
 const preset=effectiveNoteRhythmPreset();
 const rhythm=preset==='off'?'style':preset;
 const selection:EditSelection={kind:'range',fromBeat:stroke.fromBeat,toBeat:stroke.toBeat};
 applyQuickNote('brush',undefined,selection,'create',{kind,stroke,rhythm,referencePitch:quickPitch.value,replace:quickBrushReplace.value});
}
function brushFromSurface(samples:readonly BrushPoint[]){
 const first=focusVisibleMeasures.value[0]??0,last=focusVisibleMeasures.value.at(-1)??first;
 const from=first*project.value.beats,to=(last+1)*project.value.beats;
 const stroke=normalizeBrushStroke(samples.filter(point=>point.beat>=Math.max(from,pickupStartBeat.value)),noteStep.value,to);
 if(stroke)proposeMusicalBrush(stroke);
}
function brushVisibleRange(){
 const from=(noteLoopFrom.value-1)*project.value.beats;
 proposeMusicalBrush({fromBeat:Math.max(from,pickupStartBeat.value),toBeat:noteLoopTo.value*project.value.beats,points:[]});
}
let gridBrushPointer:{id:number;points:Map<number,BrushPoint>}|undefined;
function gridBrushPoint(event:PointerEvent):BrushPoint|undefined{
 const lane=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('.note-lane-grid');
 if(!lane||!(event.currentTarget as HTMLElement).contains(lane))return;
 const rect=lane.getBoundingClientRect();
 if(rect.width<=0)return;
 const exact=(event.clientX-rect.left)/rect.width*focusVisibleMeasures.value.length*project.value.beats;
 const step=noteStep.value;
 const relative=Math.max(0,Math.min(Math.ceil(focusVisibleMeasures.value.length*project.value.beats/step)-1,Math.floor(exact/step)))*step;
 const beat=(focusVisibleMeasures.value[0]??0)*project.value.beats+relative;
 return {beat,pitch:Number(lane.dataset.brushPitch)};
}
function beginGridBrush(event:PointerEvent){
 if(!quickBrushActive.value||!event.isPrimary||event.button!==0)return;
 const point=gridBrushPoint(event);
 if(!point)return;
 gridBrushPointer={id:event.pointerId,points:new Map([[point.beat,point]])};
 (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
 event.preventDefault();
}
function moveGridBrush(event:PointerEvent){
 const drag=gridBrushPointer;
 if(drag?.id!==event.pointerId)return;
 const point=gridBrushPoint(event);
 if(point)drag.points.set(point.beat,point);
}
function endGridBrush(event:PointerEvent){
 const drag=gridBrushPointer;
 if(drag?.id!==event.pointerId)return;
 moveGridBrush(event);
 gridBrushPointer=undefined;
 brushFromSurface([...drag.points.values()]);
}
function cancelGridBrush(){gridBrushPointer=undefined;}
watch([noteEditorTab,noteInst,quickBrushActive],cancelGridBrush,{flush:'sync'});
function insertFromScore(entry:NoteEntryEdit){
 if(quickDraft.value)return;
 activateGridMeasure(entry.bar);quickBeat.value=entry.beat+1;quickPitch.value=entry.pitch;
 applyQuickNote('insert',entry,undefined,'create');
}
function quickErase(n:Note){applyQuickNote('delete',undefined,{kind:'notes',keys:[quickNoteKey(n)]},'structure');}
function quickCreate(pitch:number,beat:number){applyQuickNote('insert',{bar:selectedBar.value,beat,pitch},undefined,'create');}
function selectQuickRange(first:number,last:number){setNoteEditorMeasureRange(first,last);quickScope.value='measures';}
const mergeAnchor=shallowRef<Note>();
const mergeTarget=shallowRef<Note>();
const mergeFirstPitch=computed(()=>{
 const first=mergeAnchor.value,second=mergeTarget.value;
 return first&&second?displayPitch(first.start<=second.start?first.pitch:second.pitch):'';
});
function cancelNoteMerge(){mergeAnchor.value=undefined;mergeTarget.value=undefined;}
watch([score,noteInst,noteEditorTab,active],cancelNoteMerge,{flush:'sync'});
function chooseMergeTarget(note:Note){
 if(mergeAnchor.value!==note)mergeTarget.value=note;
}
function mergeSelectedNotes(){
 const first=mergeAnchor.value,second=mergeTarget.value;
 if(!first||!second)return;
 const selection:EditSelection={kind:'notes',keys:[quickNoteKey(first),quickNoteKey(second)]};
 if(applyQuickNote('merge',undefined,selection,'structure'))cancelNoteMerge();
}
function selectNoteForEdit(note:Note,index:number){
 if(multiNoteMode.value){toggleQuickNote(note);return;}
 if(mergeAnchor.value){chooseMergeTarget(note);return;}
 selectNoteEvent(index);
}
function startGridNoteDrag(event:PointerEvent,note:Note){
 if(noteDrag||quickDraft.value||mergeAnchor.value||multiNoteMode.value||quickMode.value!=='select'||quickScope.value!=='notes')return;
 activateGridMeasure(Math.floor((note.start+1e-8)/project.value.beats));
 beginNoteDrag(event,note);
}
function moveScoreNote(note:Note,start:number,pitchDelta:number,notation?:NoteNotationEdit){
 if(noteDrag||quickDraft.value||mergeAnchor.value||multiNoteMode.value||quickMode.value!=='select'||quickScope.value!=='notes')return;
 const key=quickSourceKeys.value.get(note);
 if(!key)return;
 stageNoteGeometry(project.value,noteInst.value,key,{start,duration:note.duration,pitchDelta,notation});
 if(!quickPreview.value)commitQuickDraft();
}
function selectGridNote(note:Note){
 if(suppressNoteClick){suppressNoteClick=false;return;}
 if(quickBrushActive.value)return;
 selectScoreNote(note);
}
function selectScoreNote(note:Note){
 if(quickDraft.value)return;
  if(quickMode.value==='erase'){quickErase(note);return;}
  if(quickMode.value==='create'){activateGridMeasure(Math.floor(note.start/project.value.beats));quickPitch.value=note.pitch;quickBeat.value=note.start%project.value.beats+1;return;}
  if(multiNoteMode.value){toggleQuickNote(note);return;}
  if(mergeAnchor.value){chooseMergeTarget(note);return;}
  if(!(score.value[noteInst.value]??[]).includes(note))return;
  const measure=Math.floor((note.start+1e-7)/project.value.beats);
  if(measure<0||measure>=project.value.bars.length)return;
  activateGridMeasure(measure);
  const index=noteMeasure.value.indexOf(note);
  if(index>=0)selectNoteEvent(index);
}
function editScoreSelection(){
  if(!selectedEvent.value)return;
  // A visible continuation can start before the selected window.
  noteLoopFrom.value=Math.min(noteLoopFrom.value,selectedBar.value+1);
  setNoteEditorTab('notes');
  void nextTick(()=>{
    refreshNoteGridViewport(true);
    noteEditorRegion.value?.querySelector<HTMLElement>('#note-tab-notes')?.focus({preventScroll:true});
  });
}
watch(selectedEvent,event=>{if(event)writtenDurationDraft.value=String(event.duration);},{immediate:true});
function applyWrittenDurationDraft(){if(selectedEvent.value)updateSelectedNote('duration',writtenDurationDraft.value);}
const noteDurationPercent=computed(()=>selectedEvent.value?Math.round(selectedEvent.value.duration/project.value.beats*100):0);
const selectedDurationMax=computed(()=>selectedEvent.value?Number((project.value.bars.length*project.value.beats-selectedEvent.value.start).toFixed(3)):project.value.beats);
// Drag either measure heading horizontally to scrub whole measures. Navigation
// happens on release, keeping the note editor's active measure in sync.
const measureHeaderDrag=ref<{pointerId:number;startX:number;startBar:number}|null>(null);
function beginMeasureHeaderDrag(event:PointerEvent){
  if(event.button!==0)return;
  measureHeaderDrag.value={pointerId:event.pointerId,startX:event.clientX,startBar:selectedBar.value};
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
function finishMeasureHeaderDrag(event:PointerEvent){
  const drag=measureHeaderDrag.value;
  if(!drag||drag.pointerId!==event.pointerId)return;
  measureHeaderDrag.value=null;
  const delta=event.clientX-drag.startX;
  // One measure per 48 pixels, with a small dead zone for ordinary clicks.
  if(Math.abs(delta)<16)return;
  // Swipe left advances; swipe right returns to the preceding measure.
  const steps=-Math.max(1,Math.round(Math.abs(delta)/48))*Math.sign(delta);
  shiftNoteVisibleRange(steps);
}
function cancelMeasureHeaderDrag(){measureHeaderDrag.value=null;}
let scoreEditReturn:{active:typeof active.value;instrument:Instrument|null;learn:boolean;view:typeof performanceScoreView.value;range?:[number,number];measure?:number;bar:number;focus:boolean}|null=null;
function editScoreRange(inst:Instrument,first:number,last:number,practiceRange?:[number,number],measure?:number){
 scoreEditReturn={active:active.value,instrument:performanceExpandedInstrument.value,learn:instrumentLearnMode.value,view:performanceScoreView.value,range:practiceRange,measure,bar:performanceBar.value,focus:noteFocusMode.value};
 stopPlayback();performanceMode.value=false;
 openNoteEditor(inst,first-1);setNoteEditorMeasureRange(first,last);noteEditorTab.value='notes';enterNoteFocusMode();
}
function returnFromScoreEdit(){
 const saved=scoreEditReturn;if(!saved)return false;scoreEditReturn=null;
 stopPlayback();noteFocusMode.value=false;noteFocusMore.value=false;noteDetailsPopup.value=false;
 active.value=saved.active;
 if(saved.instrument){
  resumedPracticeRange.value=saved.range;resumedPracticeMeasure.value=saved.measure;
  performanceMode.value=true;performanceView.value='ensemble';performanceExpandedInstrument.value=saved.instrument;
  performanceScoreView.value=saved.view;selectedBar.value=saved.bar;
  if(saved.learn)void nextTick(()=>{if(performanceMode.value&&performanceExpandedInstrument.value===saved.instrument)enterInstrumentLearn();});
 }else{noteEditorTab.value='score';noteFocusMode.value=saved.focus;}
 return true;
}
function selectFocusScoreRange(first:number,last:number){stopPlayback();focusScoreRange.value=[first,last];selectedBar.value=first-1;}
function openNoteEditor(inst:Instrument=overviewInstrument.value,b:number=selectedBar.value){
  // Navigation updates the active loop without interrupting playback for the same instrument.
  const keepFocusLoop=noteLoopPlaying.value&&inst===noteInst.value;
  if(!keepFocusLoop)stopNoteLoop();
  if(capturePlaying.value)stopPlayback();
  const arrivingFromAnotherView=active.value!=='notes';
  if(arrivingFromAnotherView){noteFocusMode.value=false;noteFocusMore.value=false;}
  const previousBar=selectedBar.value;
  const previousLoopLength=Math.max(1,noteLoopTo.value-noteLoopFrom.value+1);
  noteInst.value=inst;selectedBar.value=Math.max(0,Math.min(project.value.bars.length-1,b));
  captureSelectedString.value=undefined;fitCaptureStrings();
  overviewFocus.value=selectedBar.value;
  if(arrivingFromAnotherView||previousBar!==selectedBar.value){
    const count=arrivingFromAnotherView?Math.min(firstNoteSectionEnd(project.value.bars),project.value.bars.length):Math.min(previousLoopLength,project.value.bars.length);
    const first=Math.max(0,Math.min(selectedBar.value,project.value.bars.length-count));
    noteLoopFrom.value=first+1;
    noteLoopTo.value=first+count;
  }
  const range=editablePitchRange(inst,score.value[inst]??[],project.value);
  const existing=(score.value[inst]??[]).filter(n=>Math.floor(n.start/project.value.beats)===selectedBar.value);
  const typical=inst==='Contrabass'?43:inst==='Piano'?61:inst==='Violin I'?76:inst==='Violin II'?69:inst.startsWith('Bandoneon')?67:72;
  noteCenter.value=Math.max(range[0]+9,Math.min(range[1]-8,existing.length?Math.round(existing.reduce((sum,n)=>sum+n.pitch,0)/existing.length):typical));
  if(arrivingFromAnotherView||!noteFocusMode.value){
    noteViewCustom.value=true;
    const initial=inst==='Piano'?{start:48,end:84}:{start:Math.max(range[0],noteCenter.value-9),end:Math.min(range[1],noteCenter.value+8)};
    for(const n of existing){initial.start=Math.min(initial.start,n.pitch);initial.end=Math.max(initial.end,n.pitch);}
    noteViewStart.value=Math.max(range[0],initial.start);
    noteViewEnd.value=Math.min(range[1],initial.end);
  }
  if(inst==='Piano'){
    const treble=existing.filter(n=>pianoStaffForPitch(n.pitch,pianoSplit.value)===1);
    const bass=existing.filter(n=>pianoStaffForPitch(n.pitch,pianoSplit.value)===2);
    pianoTrebleCenter.value=treble.length?Math.round(treble.reduce((sum,n)=>sum+n.pitch,0)/treble.length):73;
    pianoBassCenter.value=bass.length?Math.round(bass.reduce((sum,n)=>sum+n.pitch,0)/bass.length):49;
  }
  noteSelected.value=-1;noteDetailsPopup.value=false;figurePreviewKey.value='';
  // Lyrics navigation is sequential: select the first note in the new measure.
  if(inst.startsWith('Voice')&&existing.length&&noteEditorTab.value==='notes'){
    noteSelected.value=0;
    focusSelectedLyricText();
  }
  captureEditBar.value=selectedBar.value+1;
  capturePitch.value=instrumentFamily(inst)==='Piano'?60:existing[0]?.pitch??Math.max(range[0],Math.min(range[1],typical));
  if(instrumentFamily(inst)==='Piano')resetPianoCaptureRegister();
  else{
   const keyboard=defaultKeyboardRange(capturePitch.value,range);
   captureStartPitch.value=keyboard.start;captureEndPitch.value=keyboard.end;
   captureAutoFit.value=true;fitCaptureKeyboardToWidth();
  }
  expressionStart.value=selectedBar.value+1;expressionEnd.value=selectedBar.value+1;expressionStartBeat.value=1;expressionEndBeat.value=project.value.beats;
  noteStep.value=0.25; // Editing precision is independent of arrangement difficulty.
  noteLength.value='auto'; // Derive new-note length from the active articulation unless overridden.
  newNoteArticulation.value='inherit';
  active.value='notes';
  if(arrivingFromAnotherView)noteEditorTab.value='notes';
  if(arrivingFromAnotherView)void nextTick(()=>noteEditorRegion.value?.focus());
}
function pitchClass(pitch:number,beat:number,bar=selectedBar.value){return noteEditorPitchClass(project.value,noteInst.value,bar,beat,pitch);}
/** Color conveys harmonic context, never permission to enter a pitch. */
function displayPitch(pitch:number){
  const accidentals=editorAccidentals.value==='auto'
    ?(parseKeySignature(noteCtx.value.key).fifths<0?'flat':'sharp')
    :editorAccidentals.value;
  return editorPitchName(pitch,accidentals);
}
function noteAt(pitch:number,beat:number){return noteMeasure.value.findIndex(n=>n.pitch===pitch&&Math.abs(n.start-selectedBar.value*project.value.beats-beat)<0.00001);}
function toggleNote(pitch:number,beat:number,preview=true){
 const preset=effectiveNoteRhythmPreset();
 const slot=preset==='off'?undefined:nearestRhythmSlot(beat,preset,project.value.beats,noteInst.value,project.value.profile,0.5);
 const targetBeat=slot?.beat??beat;
 const index=noteAt(pitch,targetBeat);
 // Tapping beside an occupied preset onset selects it rather than deleting an unexpected note.
 if(index>=0&&slot&&Math.abs(beat-targetBeat)>1e-6){selectNoteEvent(index);return;}
 try{
  if(index>=0){
   const original=noteMeasure.value[index];
   commitInspectorCommand('delete',{kind:'notes',keys:[quickNoteKey(original)]});
   auditionEvent(original);
   noteSelected.value=-1;
   return;
  }
   const duration=noteLength.value==='auto'
     ?tripletGrid.value?Math.min(noteStep.value,project.value.beats-targetBeat):newNoteWrittenDuration(project.value,noteInst.value,selectedBar.value,targetBeat,newNoteArticulation.value)
     :Math.min(noteLength.value,project.value.beats-targetBeat);
   const result=commitImmediateEdit('create','insert',{
    selection:{kind:'notes',keys:[]},duration,
    entry:{bar:selectedBar.value,beat:targetBeat,pitch,
     articulation:newNoteArticulation.value==='inherit'?undefined:newNoteArticulation.value,
     rhythm:slot&&preset!=='off'?{preset,originalBeat:beat,accent:slot.accent}:undefined}
   });
   const added=selectCommittedNote(result.keys[0]);
   if(added&&preview)auditionEvent(added);
 }catch(error){message.value='Cannot edit grid cell: '+String(error);}
}
const lyricTimeline= computed(()=>noteMeasure.value.map((note,index)=>({note,index,start:note.start-selectedBar.value*project.value.beats,end:Math.min(project.value.beats,note.start-selectedBar.value*project.value.beats+note.duration)})).filter(x=>x.end>x.start).sort((a,b)=>a.start-b.start));
function focusSelectedLyricText(){
  if(active.value!=='notes'||noteEditorTab.value!=='notes'||!noteInst.value.startsWith('Voice')||noteSelected.value<0)return;
  void nextTick(()=>{
    const input=noteEditorRegion.value?.querySelector<HTMLInputElement>('.lyric-selected-editor input[type="text"]');
    if(input){
      input.focus({preventScroll:true});
      input.select();
    }
  });
}
function selectLyricSlot(index:number){
  noteSelected.value=index;
  focusSelectedLyricText();
}
// Selecting a sung note, including a newly inserted note, places the caret
// in the lyric field. Never refocus on lyric text edits themselves.
watch(noteSelected,(index)=>{if(index>=0)focusSelectedLyricText();});

function lyricSlotShift(direction:-1|1,throughPhrase=false){
  if(!noteInst.value.startsWith('Voice')||noteSelected.value<0)return;
  const ordered=[...new Set(noteMeasure.value.map(n=>n.start))].sort((a,b)=>a-b);
  const current=noteMeasure.value[noteSelected.value];
  if(!current)return;
  const source=ordered.findIndex(t=>Math.abs(t-current.start)<1e-7);
  const destination=source+direction;
  if(destination<0||destination>=ordered.length){message.value='No adjacent note onset in this measure. Navigate to the next measure to continue.';return;}
  const field=lyricVerse.value===1?'lyric':'lyric2';
  const syll=lyricVerse.value===1?'syllabic':'syllabic2';
  const ext=lyricVerse.value===1?'melisma':'melisma2';
  const keys=[field,syll,ext] as const;
  const events=noteMeasure.value.map(n=>({...n}));
  const firstAt=(time:number)=>events.findIndex(n=>Math.abs(n.start-time)<1e-7);
  const sourceIndex=firstAt(ordered[source]);
  const targetIndex=firstAt(ordered[destination]);
  if(sourceIndex<0||targetIndex<0)return;
  const get=(index:number)=>keys.map(key=>(events[index] as unknown as Record<string,unknown>)[key]);
  const set=(index:number,values:unknown[])=>{const note=events[index] as unknown as Record<string,unknown>;keys.forEach((key,i)=>{if(values[i]===undefined)delete note[key];else note[key]=values[i];});};
  if(throughPhrase){
    const indices=ordered.map(firstAt);
    const start=Math.min(source,destination);
    const stop=direction===1?indices.length-1:0;
    if(direction===1){
      const values=indices.slice(source).map(get);
      for(let i=source;i<indices.length;i++)set(indices[i],i===source?[undefined,undefined,undefined]:values[i-source-1]);
    }else{
      const values=indices.slice(0,source+1).map(get);
      for(let i=0;i<=source;i++)set(indices[i],i===source?[undefined,undefined,undefined]:values[i+1]);
    }
    void start;void stop;
  }else{
    const before=get(sourceIndex),after=get(targetIndex);
    set(sourceIndex,after);set(targetIndex,before);
  }
  try{
    project.value=replaceInstrumentMeasure(project.value,score.value,noteInst.value,selectedBar.value,events);
    noteSelected.value=noteMeasure.value.findIndex(n=>Math.abs(n.start-ordered[destination])<1e-7);
    message.value=`Moved verse ${lyricVerse.value} ${throughPhrase?'phrase':'syllable'} ${direction<0?'left':'right'} by one note onset. Pitches and timing unchanged.`;
  }catch(error){message.value=`Lyric shift failed: ${String(error)}`;}
}

/** A persisted editable lyrics source is shared by the lead sheet and the Voice score.
 * Chord anchors and original line breaks remain in the source for export and karaoke.
 */
const leadAlignmentDraft=shallowRef<LeadAlignment|null>(null);
const leadAlignmentBase=shallowRef<Project|null>(null);
const leadAlignmentError=ref('');
const leadAlignmentDirty=ref(false);
const leadAlignmentLyricsDirty=ref(false);
const leadVisualSnapshots=shallowReactive<Partial<Record<1|2,{base:Project;source:string;useExisting:boolean;draft:LeadAlignment;writeLyrics:boolean}>>>({});
let visualVerse:1|2=1;
let visualSource='';
let visualUseExisting=false;
const leadVerseDrafts=ref<Partial<Record<1|2,{source?:string;useExistingMelody?:boolean;includeChords?:boolean;sourceEdited?:boolean}>>>({});
const leadLyricsVerse=ref<1|2>(1);
const currentLeadDraft=computed(()=>leadVerseDrafts.value[leadLyricsVerse.value]);
const savedLeadVerse=computed(()=>project.value.leadLyrics?.[String(leadLyricsVerse.value)]);
const leadLyricsSource=computed({
 get:()=>currentLeadDraft.value?.source??savedLeadVerse.value?.source??'',
 set:(source:string)=>{leadVerseDrafts.value[leadLyricsVerse.value]={...currentLeadDraft.value,source,sourceEdited:true};}
});
const leadLyricsUseMelody=computed({
 get:():boolean=>currentLeadDraft.value?.useExistingMelody??savedLeadVerse.value?.useExistingMelody??Boolean(leadLyricsMatches.value.length),
 set:(useExistingMelody:boolean)=>{leadVerseDrafts.value[leadLyricsVerse.value]={...currentLeadDraft.value,useExistingMelody};}
});
const leadLyricsIncludeChords=computed({
 get:()=>currentLeadDraft.value?.includeChords??false,
 set:(includeChords:boolean)=>{leadVerseDrafts.value[leadLyricsVerse.value]={...currentLeadDraft.value,includeChords};}
});
const parsedLeadLyrics=computed(()=>{
 try{return {plan:parseLeadLyrics(leadLyricsSource.value,project.value.beats),error:''};}
 catch(error){return {plan:parseLeadLyrics('',project.value.beats),error:String(error)};}
});
const leadLyricsPlan=computed(()=>parsedLeadLyrics.value.plan);
const leadLyricsExisting=computed(()=>projectInstruments(project.value).find(i=>i.startsWith('Voice')));
const alignmentVoice=computed(()=>leadLyricsExisting.value?(sourceScore.value[leadLyricsExisting.value]??[]):[]);
const leadLyricsMatches=alignmentVoice;
function sourceAlignment(forVisual=false){
 const p=project.value,verse=leadLyricsVerse.value,source=leadLyricsSource.value,useExisting=leadLyricsUseMelody.value;
 const snapshot=leadVisualSnapshots[verse];
 const cached=snapshot?.base===p;
 // A move in the visual editor remains pending through a mode or verse
 // switch. Stale snapshots and saved per-verse chord text are never applied.
 const hasLyrics=forVisual&&useExisting&&alignmentVoice.value.some(n=>Boolean((verse===1?n.lyric:n.lyric2)?.trim()));
 const fromNotes=hasLyrics&&!currentLeadDraft.value?.sourceEdited&&!/(?:^|\s)~(?:single|begin|middle|end):/.test(source);
 let draft=cached&&snapshot.source===source&&snapshot.useExisting===useExisting?snapshot.draft:
  createLeadAlignment(p,fromNotes?'':source,alignmentVoice.value,verse,useExisting);
 if(cached&&snapshot.draft!==draft)draft={...draft,chords:snapshot.draft.chords};
 if(leadLyricsIncludeChords.value)
  draft=importAlignmentChords(draft,p,source);
 return draft;
}
function validateLeadAlignment(d:LeadAlignment,writeLyrics:boolean){
 if(writeLyrics){
 if(!leadLyricsExisting.value&&d.syllables.length)return 'Add a Voice part before applying lyrics.';
 if(d.syllables.some((n,i)=>!Number.isFinite(n.start)||n.start<d.pickup||n.start>=d.measures*d.beats||
  i>0&&n.start<=d.syllables[i-1].start))return 'Syllables must be ordered within the song.';
 if(d.existing&&d.syllables.some(n=>n.noteIndex===undefined))return 'Some syllables do not have a vocal note. Align them or use provisional timing.';
 }
 try{alignmentBars(d,project.value);}catch(error){return String(error);}
 return '';
}
function advancedWritesLyrics(){
 const snapshot=leadVisualSnapshots[leadLyricsVerse.value];
 return !snapshot||snapshot.base!==project.value||snapshot.source!==leadLyricsSource.value||
  snapshot.useExisting!==leadLyricsUseMelody.value||snapshot.writeLyrics||Boolean(currentLeadDraft.value?.sourceEdited);
}
const advancedLeadDraft=computed(()=>{
 if(parsedLeadLyrics.value.error)return {draft:null,error:parsedLeadLyrics.value.error};
 try{
  const draft=sourceAlignment();
  const error=!leadLyricsPlan.value.notes.length&&!leadLyricsIncludeChords.value&&advancedWritesLyrics()?'Enter at least one lyric syllable.':validateLeadAlignment(draft,advancedWritesLyrics());
  return {draft,error};
 }catch(error){return {draft:null,error:String(error)};}
});
const leadLyricsPreview=computed(()=>{
 const notes=[...alignmentVoice.value].sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
 return advancedLeadDraft.value.draft?.syllables.map(token=>({
  ...token,beat:token.start,pitch:token.noteIndex===undefined?60:notes[token.noteIndex]?.pitch??60,
  provisional:token.noteIndex===undefined
 }))??[];
});
const leadLyricsChordPreview=computed(()=>{
 if(!leadLyricsIncludeChords.value)return [];
 try{return positionLeadChords(leadLyricsPlan.value,project.value.beats,project.value.bars.length,leadLyricsPreview.value.map(n=>n.beat));}
 catch{return [];}
});
const leadLyricsValidation=computed(()=>advancedLeadDraft.value.error);
const alignmentBarsPreview=computed(()=>{try{return leadAlignmentDraft.value?alignmentBars(leadAlignmentDraft.value,project.value):project.value.bars;}catch{return project.value.bars;}});
const visualWritesLyrics=computed(()=>leadAlignmentLyricsDirty.value||Boolean(currentLeadDraft.value?.sourceEdited));
const alignmentValidation=computed(()=>leadAlignmentDraft.value?validateLeadAlignment(leadAlignmentDraft.value,visualWritesLyrics.value):leadAlignmentError.value);
function loadVisualAlignment(){
 const verse=leadLyricsVerse.value;
 try{
  leadAlignmentDraft.value=sourceAlignment(true);leadAlignmentBase.value=project.value;
  visualVerse=verse;visualSource=leadLyricsSource.value;visualUseExisting=leadLyricsUseMelody.value;
  leadAlignmentDirty.value=leadVisualSnapshots[verse]?.base===project.value||leadLyricsIncludeChords.value;
  leadAlignmentLyricsDirty.value=leadVisualSnapshots[verse]?.base===project.value&&Boolean(leadVisualSnapshots[verse]?.writeLyrics);
  leadAlignmentError.value='';
 }catch(error){leadAlignmentDraft.value=null;leadAlignmentError.value=String(error);}
}
function preserveVisualAlignment(){
 if(!leadAlignmentDraft.value||!leadAlignmentDirty.value||leadAlignmentBase.value!==project.value)return;
 leadVisualSnapshots[visualVerse]={base:project.value,source:visualSource,useExisting:visualUseExisting,draft:leadAlignmentDraft.value,writeLyrics:leadAlignmentLyricsDirty.value};
}
function discardLeadAlignment(){
 delete leadVisualSnapshots[leadLyricsVerse.value];
 delete leadVerseDrafts.value[leadLyricsVerse.value];
 loadVisualAlignment();
}
function changeLeadAlignmentMode(mode:'visual'|'advanced'){
 if(mode===leadAlignmentMode.value)return;
 if(mode==='advanced'&&leadAlignmentDraft.value){
  if(leadAlignmentDirty.value||!leadLyricsSource.value.trim()){
   leadVerseDrafts.value[leadLyricsVerse.value]={...currentLeadDraft.value,source:serializeVisualAlignment(leadAlignmentDraft.value),useExistingMelody:leadAlignmentDraft.value.existing};
   visualSource=leadLyricsSource.value;visualUseExisting=leadLyricsUseMelody.value;
  }
  preserveVisualAlignment();
 }
 leadAlignmentMode.value=mode;
}
function updateLeadAlignment(draft:LeadAlignment){
 if(draft.syllables!==leadAlignmentDraft.value?.syllables)leadAlignmentLyricsDirty.value=true;
 leadAlignmentDraft.value=draft;leadAlignmentDirty.value=true;leadAlignmentError.value='';
}
function commitLeadAlignment(d:LeadAlignment,source:string,writeVoice:boolean,preserveUnmapped=false){
 const p=project.value,voice=leadLyricsExisting.value,verse=leadLyricsVerse.value;
 const bars=alignmentBars(d,p);
 const harmonyChanged=bars.some((bar,i)=>bar!==p.bars[i]);
 let next=harmonyChanged?{...p,bars}:p;
 if(voice&&writeVoice&&d.syllables.length){
  next=applyAlignmentVoice(next,sourceScore.value,voice,d,verse,preserveUnmapped);
  if(source!==p.leadLyrics?.[String(verse)]?.source||d.existing!==p.leadLyrics?.[String(verse)]?.useExistingMelody)
   next={...next,leadLyrics:{...next.leadLyrics,[String(verse)]:{source,useExistingMelody:d.existing}}};
 }
 if(next!==p){
  if(harmonyChanged||next.generatedScore!==p.generatedScore)
   next={...next,generatedScore:Object.values(next.protectedBars??{}).some(Boolean)?mergeScores(next,generate(next)):undefined};
  stopPlayback();
  project.value=next;
 }
 delete leadVisualSnapshots[verse];delete leadVerseDrafts.value[verse];
 if(leadAlignmentMode.value==='visual')loadVisualAlignment();
 message.value='Applied '+(harmonyChanged?'lyric and chord alignment.':'lyric alignment; harmony unchanged.');
}
function applyVisualAlignment(){
 const d=leadAlignmentDraft.value;
 if(!d||alignmentValidation.value||leadAlignmentBase.value!==project.value||playing.value)return;
 try{commitLeadAlignment(d,serializeVisualAlignment(d,false),visualWritesLyrics.value);}
 catch(error){leadAlignmentError.value=String(error);}
}
watch([leadDisplayMode,leadAlignmentMode,leadLyricsVerse],([view,mode,verse],[oldView,oldMode,oldVerse])=>{
 if(oldView==='alignment'&&oldMode==='visual'&&(oldVerse!==verse||view!=='alignment'))preserveVisualAlignment();
 if(view==='alignment'&&mode==='visual'&&(oldView!==view||oldMode!==mode||oldVerse!==verse))loadVisualAlignment();
});
watch(project,()=>{
 if(leadAlignmentDraft.value&&leadAlignmentBase.value!==project.value){
  leadAlignmentDraft.value=null;leadAlignmentDirty.value=false;leadAlignmentLyricsDirty.value=false;leadAlignmentError.value='Song changed. Reload the alignment.';
 }
},{flush:'sync'});

function loadLeadLyricsFromSong(){
 const voice=leadLyricsExisting.value;
 if(!voice){message.value='This song has no Voice part. Add Voice before reading back the vocal lyrics.';return;}
 if(leadLyricsSource.value.trim()&&!window.confirm('Replace the current editor text with the chords and Voice lyrics from this song? Nothing is saved until Apply.'))return;
 try{
  delete leadVisualSnapshots[leadLyricsVerse.value];
  leadLyricsSource.value=serializeVisualAlignment(createLeadAlignment(project.value,'',alignmentVoice.value,leadLyricsVerse.value,true));
  leadLyricsUseMelody.value=true;leadLyricsIncludeChords.value=false;
  message.value=`Loaded lyrics and chords for verse ${leadLyricsVerse.value}. Existing Voice notes supply precise pitches and timing.`;
 }catch(error){message.value='Could not read the song lyrics: '+String(error);}
}
function applyLeadLyrics(){
 const {draft,error}=advancedLeadDraft.value;
 if(!draft||error||playing.value)return;
 const snapshot=leadVisualSnapshots[leadLyricsVerse.value];
 const exactVisualEdit=snapshot?.base===project.value&&snapshot.writeLyrics&&
  snapshot.source===leadLyricsSource.value&&snapshot.useExisting===leadLyricsUseMelody.value;
 try{commitLeadAlignment(draft,leadLyricsSource.value,advancedWritesLyrics()&&Boolean(leadLyricsPlan.value.notes.length),!exactVisualEdit);}
 catch(error){message.value='Could not apply alignment: '+String(error);}
}
function exportLeadTab(){
  const text=exportLeadLyricsTab(leadLyricsSource.value||project.value.leadLyrics?.[String(leadLyricsVerse.value)]?.source||'');
  if(!text.trim()){message.value='Enter or load lyrics before exporting.';return;}
  const filename=(project.value.title.replace(/[^a-z0-9-]+/gi,'-')||'tango').toLowerCase();
  download(text,filename+'-lyrics.txt','text/plain;charset=utf-8');
}

// Read-only, chord-aware overview of the Voice lyric alignment.
const leadLyricOverview=computed(()=>{
  type LyricCell={beat:number;text:string;chord:string;chordStart:boolean;joinNext:boolean};
  const voice=projectInstruments(project.value).find(inst=>inst.startsWith('Voice'));
  const result=new Map<number,LyricCell[]>();
  if(!voice)return result;
  for(let bar=0;bar<project.value.bars.length;bar++){
    const beats=project.value.beats;
    const notes=(score.value[voice]??[]).filter(n=>n.start>=bar*beats&&n.start<(bar+1)*beats).sort((a,b)=>a.start-b.start);
    const changes=parseChordSequence(project.value.bars[bar].chord,beats).filter(c=>c.chord.trim());
    const entries:LyricCell[]=notes.filter(n=>!!n.lyric?.trim()).map(n=>({
      beat:n.start-bar*beats,text:n.lyric!.trim(),chord:'',chordStart:false,
      joinNext:n.syllabic==='begin'||n.syllabic==='middle'
    }));
    for(const change of changes){
      const matching=entries.find(item=>Math.abs(item.beat-change.beat)<1e-7);
      if(matching){matching.chord=change.chord;matching.chordStart=true;}
      else entries.push({beat:change.beat,text:'',chord:change.chord,chordStart:true,joinNext:false});
    }
    entries.sort((a,b)=>a.beat-b.beat||Number(b.chordStart)-Number(a.chordStart));
    result.set(bar,entries);
  }
  return result;
});
// Keep displaced lyric syllables outside the finite note timeline instead of dropping them.
type OverflowSyllable=[unknown,unknown,unknown];
const lyricOverflow=ref<Record<string,OverflowSyllable[]>>({});
const lyricOverflowKey=computed(()=>String(localSongId.value)+'|'+noteInst.value+'|'+lyricVerse.value);
const currentLyricOverflow=computed(()=>project.value.lyricOverflow?.[noteInst.value+'|'+lyricVerse.value]??[]);
function setLyricOverflow(key:string,items:OverflowSyllable[]){
 lyricOverflow.value={...lyricOverflow.value,[key]:items};
 const part=noteInst.value+'|'+lyricVerse.value;
 project.value=storeLyricSequence({...project.value,lyricOverflow:{...(project.value.lyricOverflow??{}),[part]:items}},noteInst.value,lyricVerse.value,items);
}
function getLyricOverflow(key:string):OverflowSyllable[]{
 const part=noteInst.value+'|'+lyricVerse.value;
 const inSong=project.value.lyricOverflow?.[part];
 if(inSong)return [...inSong];
 // Migrate overflow from earlier device-only versions when available.
 try{
  const raw=JSON.parse(localStorage.getItem('tango-arranger-lyric-overflow-'+key)||'[]');
  if(Array.isArray(raw))return [...raw];
 }catch{/* Ignore malformed legacy data. */}
 return [];
}
function storeLyricSequence(next:Project,inst:string,verse:1|2,overflow:OverflowSyllable[]):Project{
 const field=verse===1?'lyric':'lyric2',syll=verse===1?'syllabic':'syllabic2',ext=verse===1?'melisma':'melisma2';
 const notes=(next.generatedScore?.[inst]??score.value[inst]??[]).slice().sort((a,b)=>a.start-b.start);
 const sequence=notes.filter(n=>Boolean((n as unknown as Record<string,unknown>)[field])).map(n=>{
  const fields=n as unknown as Record<string,unknown>;
  return {text:String(fields[field]),syllabic:typeof fields[syll]==='string'?String(fields[syll]):undefined,melisma:fields[ext]===true};
 });
 for(const item of overflow){if(item[0])sequence.push({text:String(item[0]),syllabic:typeof item[1]==='string'?String(item[1]):undefined,melisma:item[2]===true});}
 return {...next,lyricSequences:{...(next.lyricSequences??{}),[inst+'|'+verse]:sequence}};
}
function rippleLyricSyllable(action:'insert'|'delete'){
  if(!noteInst.value.startsWith('Voice')||noteSelected.value<0)return;
  const selected=noteMeasure.value[noteSelected.value];
  if(!selected)return;
  const beats=project.value.beats;
  const currentBar=selectedBar.value;
  const all=score.value[noteInst.value]??[];
  // A lyric slot is a distinct note onset. Continue across every later measure.
  const byBar=new Map<number,Note[]>();
  const slots:{bar:number;index:number}[]=[];
  for(let bar=currentBar;bar<project.value.bars.length;bar++){
    const events=all.filter(n=>n.start>=bar*beats-1e-7&&n.start<(bar+1)*beats-1e-7).map(n=>({...n}));
    byBar.set(bar,events);
    const onsets=[...new Set(events.map(n=>n.start))].sort((a,b)=>a-b);
    for(const onset of onsets){
      const index=events.findIndex(n=>Math.abs(n.start-onset)<1e-7);
      if(index>=0)slots.push({bar,index});
    }
  }
  const start=slots.findIndex(slot=>slot.bar===currentBar&&Math.abs((byBar.get(slot.bar)??[])[slot.index].start-selected.start)<1e-7);
  if(start<0)return;
  const fields=lyricVerse.value===1?['lyric','syllabic','melisma']:['lyric2','syllabic2','melisma2'];
  const read=(slot:{bar:number;index:number})=>fields.map(k=>(byBar.get(slot.bar)![slot.index] as unknown as Record<string,unknown>)[k]);
  const write=(slot:{bar:number;index:number},values:unknown[])=>{
    const note=byBar.get(slot.bar)![slot.index] as unknown as Record<string,unknown>;
    fields.forEach((k,j)=>{if(values[j]===undefined)delete note[k];else note[k]=values[j];});
  };
  const previous=slots.map(read);
  const overflowKey=lyricOverflowKey.value;
  const overflow=getLyricOverflow(overflowKey);
  const hasSyllable=(values:unknown[])=>values.some(value=>value!==undefined&&value!==null&&value!=='');
  if(action==='insert'&&previous.length&&hasSyllable(previous[previous.length-1]))overflow.unshift(previous[previous.length-1] as OverflowSyllable);
  if(action==='delete'){
    for(let i=start;i<slots.length-1;i++)write(slots[i],previous[i+1]);
    write(slots[slots.length-1],overflow.shift()??[undefined,undefined,undefined]);
  }else{
    for(let i=slots.length-1;i>start;i--)write(slots[i],previous[i-1]);
    write(slots[start],[undefined,undefined,undefined]);
  }
  // Preserve all earlier measures, other verses, pitches and durations.
  // Rebuild each affected measure against the latest project score.
  let next=project.value;
  for(let bar=currentBar;bar<project.value.bars.length;bar++){
    if(!slots.some((slot,i)=>i>=start&&slot.bar===bar))continue;
    next=replaceInstrumentMeasure(next,next.generatedScore??generate(next),noteInst.value,bar,byBar.get(bar)??[]);
  }
  project.value=next;
  setLyricOverflow(overflowKey,overflow);
  message.value=action==='delete'?'Deleted syllable; following lyrics shifted left across measures.':'Inserted empty slot; following lyrics shifted right across measures.';
}
function loopLyricPhrase(){
  if(noteLoopPlaying.value){stopNoteLoop();return;}
  noteFocusMode.value=true;
  noteLoopFrom.value=selectedBar.value+1;
  noteLoopTo.value=Math.min(project.value.bars.length,selectedBar.value+2);
  void toggleNoteLoop();
}

const lyricBatch=ref('');
const lyricVerse=ref<1|2>(1);
const lyricAcrossMeasures=ref(false);
function applyLyricBatch(){
  if(!noteInst.value.startsWith('Voice'))return;
  const tokens=lyricBatch.value.trim().split(/\s+/).filter(Boolean).flatMap(word=>word.split('-').filter(Boolean).map((part,index,all)=>({text:part,syllabic:(all.length===1?'single':index===0?'begin':index===all.length-1?'end':'middle') as NonNullable<Note['syllabic']>})));
  // An underscore consumes the next note onset without adding a new syllable.
  const expanded=tokens.flatMap(t=>t.text.split('_').map((part,index)=>({text:index===0?part:'',syllabic:t.syllabic,melisma:index===0&&t.text.includes('_')})));
  if(!expanded.length){message.value='Enter some lyrics before aligning.';return;}
  const first=selectedBar.value,last=lyricAcrossMeasures.value?project.value.bars.length-1:first;
  const all=score.value[noteInst.value]??[];
  const byBar=new Map<number,Note[]>();
  for(let bar=first;bar<=last;bar++)byBar.set(bar,all.filter(n=>n.start>=bar*project.value.beats&&n.start<(bar+1)*project.value.beats).map(n=>({...n})));
  const slots=[...byBar.entries()].flatMap(([bar,notes])=>[...new Set(notes.map(n=>n.start))].sort((a,b)=>a-b).map(start=>({bar,start})));
  if(expanded.length>slots.length){message.value=`${expanded.length} lyric positions but only ${slots.length} available note onsets. Nothing changed.`;return;}
  const verse=lyricVerse.value,field=verse===1?'lyric':'lyric2',syll=verse===1?'syllabic':'syllabic2',ext=verse===1?'melisma':'melisma2';
  const affected=new Set(slots.slice(0,expanded.length).map(s=>s.bar));
  // Keep unrelated measures and the other verse untouched.
  for(const bar of affected){for(const n of byBar.get(bar)??[]){delete (n as unknown as Record<string,unknown>)[field];delete (n as unknown as Record<string,unknown>)[syll];delete (n as unknown as Record<string,unknown>)[ext];}}
  expanded.forEach((t,i)=>{const slot=slots[i],note=byBar.get(slot.bar)?.find(n=>n.start===slot.start);if(!note)return;const target=note as unknown as Record<string,unknown>;if(t.text){target[field]=t.text.slice(0,160);target[syll]=t.syllabic;}if(t.melisma)target[ext]=true;});
  let next=project.value;
  for(const bar of affected)next=replaceInstrumentMeasure(next,next.generatedScore??generate(next),noteInst.value,bar,byBar.get(bar)??[]);
  project.value=next;
  message.value=`Aligned verse ${verse} to ${expanded.length} note onsets across ${affected.size} measure(s). Edited measures protected.`;
}

// Explicit fingering overrides are stored on each note. Otherwise derive a
// provisional suggestion from the existing measure-wide position guide.
const noteStringRows=computed(()=>fingerboardStrings(noteInst.value));
const suggestedStringGuide=computed(()=>noteInst.value.startsWith('Violin')||noteInst.value==='Contrabass'
 ?suggestStringMeasurePosition(noteInst.value.startsWith('Violin')?'Violin':'Contrabass',noteMeasure.value):null);
const selectedStringSuggestion=computed(()=>{
 const note=selectedEvent.value;
 if(!note)return null;
 const guide=suggestedStringGuide.value;
 const candidate=guide?.fingerings.find(f=>f.pitch===note.pitch&&(note.stringMidi===undefined||note.stringMidi===f.openMidi));
 if(candidate)return {stringMidi:candidate.openMidi,position:guide!.position,finger:candidate.finger};
 const string=noteStringRows.value.filter(s=>s.midi<=note.pitch).sort((a,b)=>Number(b.midi===note.stringMidi)-Number(a.midi===note.stringMidi)||b.midi-a.midi)[0];
 return string?{stringMidi:string.midi,position:'',finger:(string.midi===note.pitch?'0':'1') as '0'|'1'}:null;
});
function commitImmediateEdit(category:EditCategory,action:string,options:Omit<MusicalEditContext,'project'|'score'|'instrument'>){
 if(noteDrag||quickDraft.value)throw Error('Apply or cancel the current preview first');
 const result=executeMusicalEdit({project:project.value,score:sourceScore.value,instrument:noteInst.value,...options},category,action);
 project.value=result.project;
 message.value=[result.description,...result.warnings].join('. ');
 return result;
}
function commitInspectorCommand(action:'inspector'|'delete'|'clear-measure',selection:EditSelection,details?:{before:Note;after:Note}){
 return commitImmediateEdit('structure',action,{selection,details});
}
function selectCommittedNote(key:string){
 const updated=(score.value[noteInst.value]??[]).find(note=>quickSourceKeys.value.get(note)===key);
 if(updated)activateGridMeasure(Math.floor((updated.start+1e-7)/project.value.beats));
 noteSelected.value=updated?noteMeasure.value.indexOf(updated):-1;
 return updated;
}
function commitInspectedNote(before:Note,after:Note){
 const key=quickSourceKeys.value.get(before);
 if(!key)throw Error('The inspected note changed');
 if(JSON.stringify(before)===JSON.stringify(after))return before;
 const result=commitInspectorCommand('inspector',{kind:'notes',keys:[key]},{before,after});
 return selectCommittedNote(result.keys[0])??after;
}
function updatePianoExpression(field:'target'|'keys'|'beats'|'pedal',raw:string){
 const old=selectedEvent.value;if(!old||instrumentFamily(noteInst.value)!=='Piano')return;
 const next={...old};
 const remaining=project.value.bars.length*project.value.beats-old.start;
 try{
  if(field==='pedal'){
   const beats=Number(raw);if(!Number.isFinite(beats)||beats<0||beats>remaining)throw Error('Pedal duration must fit within the song');
   if(beats===0)delete next.pianoPedalBeats;else next.pianoPedalBeats=beats;
  }else if(field==='target'&&raw==='')delete next.pianoGlissando;
  else{
   const g={...(old.pianoGlissando??{interval:old.pitch<=96?12:-12,keys:'white' as const,beats:Math.min(old.duration,remaining)})};
   if(field==='target')g.interval=Number(raw)-old.pitch;
   if(field==='keys')g.keys=raw as typeof g.keys;
   if(field==='beats')g.beats=Number(raw);
   next.pianoGlissando=g;
  }
  commitInspectedNote(old,next);
 }catch(error){message.value=String(error);}
}
function updateSelectedPianoFinger(raw:string){
 const old=selectedEvent.value;
 if(!old||instrumentFamily(noteInst.value)!=='Piano')return;
 const next={...old};
 if(!raw)delete next.pianoFinger;
 else if(/^[1-5]$/.test(raw))next.pianoFinger=Number(raw) as NonNullable<Note['pianoFinger']>;
 else return;
 try{commitInspectedNote(old,next);}
 catch(error){message.value='Fingering edit rejected: '+String(error);}
}
function updateSelectedFingering(field:'stringMidi'|'handPosition'|'finger',raw:string){
 const old=selectedEvent.value;
 if(!old)return;
 const note={...old};
 if(raw===''){
  delete note[field];
 }else if(field==='stringMidi'){
  const stringMidi=Number(raw);
  if(!noteStringRows.value.some(s=>s.midi===stringMidi&&stringMidi<=note.pitch)){
   message.value='That string cannot play the selected pitch.';return;
  }
  note.stringMidi=stringMidi;
 }else if(field==='handPosition')note.handPosition=raw;
 else note.finger=raw as NonNullable<Note['finger']>;
 try{commitInspectedNote(old,note);}
 catch(error){message.value='Fingering edit rejected: '+String(error);}
}

function setSelectedBellows(field:'bellowsDirection'|'bandoneonButtonId'|'bellowsPressure'|'bellowsShake'|'bellowsAttack',value:string){
 const old=selectedEvent.value;if(!old||!noteInst.value.startsWith('Bandoneon'))return;
 const next:Note={...old};
 if(field==='bellowsDirection'){
  if(value==='pull'||value==='push')next.bellowsDirection=value;else delete next.bellowsDirection;
 }else if(field==='bandoneonButtonId'){
  if(value)next.bandoneonButtonId=value;else delete next.bandoneonButtonId;
 }else if(field==='bellowsAttack'){
  if(value==='short'||value==='knee'||value==='arrastre')next.bellowsAttack=value;else delete next.bellowsAttack;
 }else if(value==='')delete next[field];
 else{
  const n=Number(value),min=field==='bellowsPressure'?.25:3,max=field==='bellowsPressure'?1.5:12;
  if(!Number.isFinite(n)||n<min||n>max){message.value='Enter a bellows value from '+min+' to '+max+', or clear for Auto.';return;}
  next[field]=n;
 }
 try{commitInspectedNote(old,next);}catch(e){message.value=String(e);}
}
function flattenSelectedBellowsPressure(){
 const old=selectedEvent.value;
 if(!old||!noteInst.value.startsWith('Bandoneon')||!validBellowsPressureCurve(old.bellowsPressureCurve))return;
 const next={...old,bellowsPressure:old.bellowsPressureCurve[0].pressure};
 delete next.bellowsPressureCurve;
 try{commitInspectedNote(old,next);}catch(error){message.value=String(error);}
}
const selectedBellowsSuggestion=computed(()=>{
 const n=selectedEvent.value,inst=noteInst.value,p=project.value;
 if(!n||!inst.startsWith('Bandoneon'))return undefined;
 const notes=playbackNotesInRange(score.value[inst]??[],0,Infinity,p.transposeSemitones??0);
 const plan=bandoneonPlaybackPlan(p,inst,notes);
 const frame=plan.decisions.find(f=>f.start<=n.start+1e-7&&f.end>n.start+1e-7);
 const note=notes.find(x=>Math.abs(x.start-n.start)<1e-7&&x.pitch===n.pitch&&(x.staffOverride??x.xmlStaff)===(n.staffOverride??n.xmlStaff));
 const assignment=note?plan.assignments.get(note):undefined;
 return frame?{direction:frame.direction,button:assignment?.button.id,reversal:bellowsGuideMarks(plan.decisions).some(m=>m.reversal&&Math.abs(m.beat-n.start)<1e-7)}:undefined;
});
const selectedPhysicalLayout=computed(()=>authoritativeBandoneonLayoutForPart(project.value,noteInst.value));
const selectedBandoneonButtons=computed(()=>{
 const n=selectedEvent.value;if(!n||!noteInst.value.startsWith('Bandoneon'))return [];
 const layout=selectedPhysicalLayout.value;
 const pitch=n.pitch+(project.value.transposeSemitones??0),staff=n.staffOverride??n.xmlStaff;
 return (layout?.buttons??[]).filter(b=>(staff!==1&&staff!==2||b.hand===(staff===1?'right':'left'))&&(n.bellowsDirection?b[n.bellowsDirection]===pitch:b.pull===pitch||b.push===pitch));
});
function updateSelectedNote(field:'lyric'|'lyric2'|'syllabic'|'syllabic2'|'melisma'|'melisma2'|'pitch'|'start'|'duration'|'velocity'|'articulation'|'technique'|'gate'|'slideTo'|'approachSlideFrom'|'vibrato'|'swellTo'|'subito',raw:string){
  const old=selectedEvent.value;
  if(!old)return;
  let value:number|string|boolean=raw;
  if(['pitch','start','duration','velocity','gate','slideTo','approachSlideFrom','swellTo'].includes(field)&&raw!=='inherit')value=Number(raw);
  if(field==='lyric'||field==='lyric2')value=raw.trim().slice(0,160);
  if(field==='melisma'||field==='melisma2'||field==='vibrato')value=raw==='true';
  if(field==='gate')value=(value as number)/100;
  if(field==='duration'){
    if(!Number.isFinite(value)||Number(value)<1/6-1e-8){message.value='Duration must be at least 1/6 beat';return;}
    const limited=Math.min(Number(value),project.value.bars.length*project.value.beats-old.start);
    if(limited!==value)message.value=`Duration limited to ${limited} beats: the note must end within the song.`;
    value=limited;
  }
  if(field==='start')value=selectedBar.value*project.value.beats+(value as number);
  const next={...old,[field]:value};
  if((field==='start'||field==='duration')&&old.rhythmSource&&(Math.abs(old.start-next.start)>1e-6||Math.abs(old.duration-next.duration)>1e-6))delete next.rhythmSource;
  if(field==='pitch'&&old.gesture&&typeof value==='number')next.gesture=transposeTangoGesture(old.gesture,value-old.pitch);
  if(field==='pitch'&&old.approachSlideFrom!==undefined&&typeof value==='number')next.approachSlideFrom=old.approachSlideFrom+value-old.pitch;
  if(field==='pitch'&&old.slideTo!==undefined&&typeof value==='number')next.slideTo=old.slideTo+value-old.pitch;
  if(field==='pitch'&&next.pitch!==old.pitch){delete next.stringMidi;delete next.finger;delete next.handPosition;}
  if(field==='approachSlideFrom'&&raw!=='inherit'){next.technique='arco';next.articulation='legato';delete next.gesture;delete next.slideTo;}
  if(field==='vibrato'&&raw==='true'){if(!noteInst.value.startsWith('Voice'))next.technique='arco';next.articulation='legato';}
  if(field==='slideTo'&&raw!=='inherit'){delete next.gesture;delete next.stringGlissando;}
  if(field==='approachSlideFrom'&&raw!=='inherit')delete next.stringGlissando;
  if(field==='technique'&&raw==='pizzicato'){delete next.stringGlissando;delete next.bowedTremolo;}
  if((field==='lyric'||field==='lyric2')&&!raw.trim())delete next[field];
  if(field==='articulation'){
    if(raw==='inherit')delete next.articulation;
    next.accent=raw==='marcato_staccato';
  }
  if(field==='technique'&&raw==='inherit')delete next.technique;
  if(field==='slideTo'&&raw==='inherit')delete next.slideTo;
  if(field==='approachSlideFrom'&&raw==='inherit')delete next.approachSlideFrom;
  if(field==='vibrato'&&raw==='false'){delete next.vibrato;delete next.bowVibratoStart;delete next.bowVibratoRateCurve;}
  if(field==='swellTo'&&raw==='inherit')delete next.swellTo;
  if(field==='subito'&&raw==='inherit')delete next.subito;
  try{
    if(field==='velocity'&&(!Number.isInteger(value)||Number(value)<1||Number(value)>127))throw Error('Velocity must be 1–127');
    if(field==='gate'&&(!Number.isFinite(value)||Number(value)<=0||Number(value)>1))throw Error('Sounding length must be 1–100%');
    const updated=commitInspectedNote(old,next);
    if(field==='duration')message.value+=`. Written duration set to ${updated.duration} beats.`;
    if(['pitch','start','articulation','gate','velocity','slideTo','swellTo'].includes(field))auditionEvent(updated);
  }catch(error){message.value=`Note edit rejected: ${String(error)}`;}
}

function updateBowedExpression(field:'target'|'beats'|'tremolo'|'rate'|'mode',raw:string){
 const old=selectedEvent.value;if(!old)return;
 const next:Note={...old};
 try{
  if(field==='target'){
   if(!raw)delete next.stringGlissando;
   else{next.stringGlissando={interval:Number(raw)-old.pitch,beats:old.stringGlissando?.beats??Math.min(old.duration,project.value.bars.length*project.value.beats-old.start)};delete next.gesture;delete next.slideTo;delete next.approachSlideFrom;next.technique='arco';}
  }else if(field==='beats'&&old.stringGlissando)next.stringGlissando={...old.stringGlissando,beats:Number(raw)};
  else if(field==='tremolo'){if(raw==='0')delete next.bowedTremolo;else{next.bowedTremolo={strokes:Number(raw) as 1|2|3,rateHz:old.bowedTremolo?.rateHz,rateCurve:old.bowedTremolo?.rateCurve,mode:old.bowedTremolo?.mode};next.technique='arco';}}
  else if(field==='mode'&&old.bowedTremolo)next.bowedTremolo={...old.bowedTremolo,mode:raw==='measured'?'measured':'unmeasured'};
  else if(field==='rate'&&old.bowedTremolo)next.bowedTremolo={...old.bowedTremolo,rateHz:Number(raw),rateCurve:undefined};
  auditionEvent(commitInspectedNote(old,next));
 }catch(error){message.value='Bowed expression rejected: '+String(error);}
}
function gesturePresetForNote(n:Note):string{
 const g=n.gesture;
 if(!g)return '';
 if(g.kind==='sirena')return 'sirena_'+(g.partner?'double':'single')+'_'+g.contour+(g.tremolo?'_tremolo':'');
 return g.kind+'_'+g.contour;
}
function setSelectedGesturePreset(preset:string){
 if(!selectedEvent.value)return;
 const old=selectedEvent.value;
 const next:Note={...old};
 try{
  if(!preset)delete next.gesture;
  else{
   delete next.stringGlissando;
    next.gesture=createTangoGesture(old,noteInst.value,preset as GesturePreset,noteCtx.value.range);
   next.gate=1; // Sustain the whole contour; players may override the sounding length later.
   delete next.slideTo;
  }
  auditionEvent(commitInspectedNote(old,next));
 }catch(error){message.value='Gesture unavailable: '+String(error);}
}
function updateSelectedGesturePitch(voice:'points'|'partner',index:number,raw:string){
 const old=selectedEvent.value;if(!old?.gesture)return;
 const pitch=Number(raw);
 const range=noteCtx.value.range;
 if(!Number.isInteger(pitch)||pitch<range[0]||pitch>range[1]){message.value='Gesture target must be an available instrument pitch';return;}
 const gesture={...old.gesture,points:old.gesture.points.map(p=>({...p})),
   ...(old.gesture.partner?{partner:old.gesture.partner.map(p=>({...p}))}:{})};
 const path=gesture[voice];if(!path||!path[index])return;
 path[index].pitch=pitch;
 try{
  validateGesture(old,noteInst.value,gesture,range);
  const next={...old,gesture};
  auditionEvent(commitInspectedNote(old,next));
 }catch(error){message.value='Gesture pitch rejected: '+String(error);}
}

function deleteSelectedNote(){
  const note=selectedEvent.value;
  if(!note)return;
  try{
   commitInspectorCommand('delete',{kind:'notes',keys:[quickNoteKey(note)]});
   noteSelected.value=-1;
   noteDetailsPopup.value=false;
   focusSelectedNoteButton();
  }catch(error){message.value=`Cannot delete note: ${String(error)}`;}
}
function clearNoteMeasure(){
 try{
  commitInspectorCommand('clear-measure',{kind:'measures',from:selectedBar.value,to:selectedBar.value});
  noteSelected.value=-1;
 }catch(error){message.value=`Cannot clear measure: ${String(error)}`;}
}
function restoreNoteMeasure(){project.value=resetInstrumentMeasure(project.value,noteInst.value,selectedBar.value);noteSelected.value=-1;message.value=`Restored generated ${noteInst.value} measure ${selectedBar.value+1}; other protected measures retained.`;}
const currentNotes=computed(()=>INSTRUMENTS.map(inst=>({inst,notes:(score.value[inst]??[]).filter(n=>Math.floor(n.start/project.value.beats)===selectedBar.value)})));
function addBar(){const previous=project.value.bars.at(-1);project.value.bars.push({chord:previous?.chord??'',melody:[],section:previous?.section??'A'});selectedBar.value=project.value.bars.length-1;}
function changeSection(e:Event){bar.value.section=(e.target as HTMLSelectElement).value;}
function addArrastre(){const inst:'Piano'='Piano';const b=selectedBar.value,offset=b*project.value.beats;const notes=[...(project.value.generatedScore??generate(project.value))[inst]];const at=offset+Math.min(2,project.value.beats-1);const target=notes.find(n=>n.start>=at)?.pitch??60;notes.push({pitch:target-2,start:at-0.5,duration:0.25,source:'manual'},{pitch:target-1,start:at-0.25,duration:0.25,source:'manual'});project.value.generatedScore={...(project.value.generatedScore??generate(project.value)),[inst]:notes};message.value=`Added a simple notated piano lead-in in measure ${b+1}. This is a prototype gesture, not yet an idiomatic arrastre model.`;}
// Activity preferences are UI-only and keyed by stable local song ID.
type Activity='arrange'|'practice'|'perform';
type ActivityContext={arrange?:{tab:WorkspaceTab;bar:number;instrument:Instrument;range:[number,number]};practice?:{instrument:Instrument;range?:[number,number];measure?:number;display:PracticeDisplay};perform?:{bar:number;view:'ensemble'|'notes'}};
const activityContexts:Record<string,ActivityContext>=(()=>{try{const value=JSON.parse(localStorage.getItem('tango-activity-context-v1')||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}catch{return {};}})();
const currentActivity=computed<Activity>(()=>instrumentLearnMode.value?'practice':performanceMode.value?'perform':'arrange');
const openingPractice=ref(false);
const {keepPracticeAwake,keepPerformanceAwake,keepEditingAwake,wakeSupported,canInstall,installApp}=useDisplayFeatures(computed(()=>homeOpen.value||openingPractice.value||libraryLoading.value||!localSongId.value?null:currentActivity.value));

function activityContext(){const id=localSongId.value;if(!activityContexts[id]||typeof activityContexts[id]!=='object')activityContexts[id]={};return activityContexts[id];}
function saveActivityContexts(){try{localStorage.setItem('tango-activity-context-v1',JSON.stringify(activityContexts));}catch{/* UI preferences are optional. */}}
function rememberActivity(){
 if(!localSongId.value||homeOpen.value||libraryLoading.value)return;
 const activity=currentActivity.value;
 try{localStorage.setItem('tango-last-activity',activity);}catch{/* UI preferences are optional. */}
 const ctx=activityContext();
 if(activity==='arrange'){
  if(workspaceTabs.includes(active.value as WorkspaceTab)&&active.value!=='about')
   ctx.arrange={tab:active.value as WorkspaceTab,bar:selectedBar.value,instrument:noteInst.value,range:[noteLoopFrom.value,noteLoopTo.value]};
 }else if(activity==='perform'){
  ctx.perform={bar:performanceBar.value,view:performanceView.value};
 }else if(performanceExpandedInstrument.value){
  const prev=ctx.practice;
  ctx.practice={...(prev?.instrument===performanceExpandedInstrument.value?prev:{}),instrument:performanceExpandedInstrument.value,display:practiceDisplay.value};
 }
 saveActivityContexts();
}
function rememberPracticeContext(context:{range:[number,number];measure:number}){
 if(!localSongId.value||!performanceExpandedInstrument.value||!instrumentLearnMode.value)return;
 activityContext().practice={instrument:performanceExpandedInstrument.value,range:context.range,measure:context.measure,display:practiceDisplay.value};saveActivityContexts();
}
function clampActivityBar(bar:number){return Math.max(0,Math.min(project.value.bars.length-1,Number.isFinite(bar)?Math.floor(bar):0));}
function clampActivityRange(range:[number,number]):[number,number]{
 const first=clampActivityBar(range[0]-1)+1;
 return [first,Math.max(first,clampActivityBar(range[1]-1)+1)];
}
function restoreArrange(newSong=false){
 const saved=activityContext().arrange;
 if(saved&&workspaceTabs.includes(saved.tab)&&saved.tab!=='about'){
  active.value=saved.tab;selectedBar.value=clampActivityBar(saved.bar);overviewFocus.value=selectedBar.value;
  if(activeRoster.value.includes(saved.instrument))noteInst.value=saved.instrument;
  if(Array.isArray(saved.range))[noteLoopFrom.value,noteLoopTo.value]=clampActivityRange(saved.range);
 }else if(newSong||active.value==='about')active.value='arrange';
}
function restorePerform(fallbackBar=selectedBar.value,legacyView=false){
 const saved=activityContext().perform;
 const bar=clampActivityBar(saved?.bar??fallbackBar);
 performanceView.value=saved?saved.view==='notes'?'notes':'ensemble':legacyView?performanceView.value:'ensemble';
 selectedBar.value=bar;
 performanceBeat.value=bar===0&&pickupBeats.value?project.value.beats-pickupBeats.value:bar*project.value.beats;
 performanceMode.value=true;
}
async function restoreStartupActivity(){
 let last:string|null=null;
 try{last=localStorage.getItem('tango-last-activity');}catch{/* Preserve legacy startup fallback. */}
 const saved=activityContext().practice;
 if(last==='practice'&&saved&&activeRoster.value.includes(saved.instrument)){
  await homePractise(saved.instrument);
 }else if(last==='perform'||(!last&&performanceMode.value)){
  restorePerform(selectedBar.value,true);
 }else{
  performanceMode.value=false;restoreArrange();
 }
}
function openDirectPracticePicker(trigger:HTMLElement|null){
 practicePickerTrigger=trigger;
 directPracticePick.value=true;
 void nextTick(()=>document.querySelector<HTMLElement>('#activity-practice-picker .home-actions button')?.focus());
}
function closeDirectPracticePicker(restoreFocus=true){
 directPracticePick.value=false;const trigger=practicePickerTrigger;practicePickerTrigger=null;
 if(restoreFocus)void nextTick(()=>{if(trigger?.isConnected)trigger.focus();});
}
async function choosePracticeInstrument(inst:Instrument){
 if(homeBusy.value)return;
 homeBusy.value=true;homeError.value='';
 try{await homePractise(inst);}
 catch(error){homeError.value='Could not open Practice: '+String(error);message.value=homeError.value;}
 finally{homeBusy.value=false;}
}
async function switchActivity(activity:Activity,event?:MouseEvent){
 if(homeBusy.value||directPracticePick.value||!localSongId.value||(!homeOpen.value&&currentActivity.value===activity))return;
 const trigger=event?.currentTarget instanceof HTMLElement?event.currentTarget:null;
 homeBusy.value=true;homeError.value='';
 try{
  rememberActivity();await flushAutosave();stopPlayback();
  const ctx=activityContext();
  if(activity==='practice'&&(!ctx.practice||!activeRoster.value.includes(ctx.practice.instrument))){
   openDirectPracticePicker(trigger);return;
  }
  closePerformanceInstrument();performanceMode.value=false;await nextTick();
  homeOpen.value=false;homePracticePick.value=false;
  if(activity==='arrange')restoreArrange();
  else if(activity==='perform')restorePerform();
  else if(ctx.practice)await homePractise(ctx.practice.instrument);
  rememberActivity();
 }catch(error){homeError.value='Could not switch activity: '+String(error);message.value=homeError.value;}
 finally{homeBusy.value=false;}
}
// Arrangement views share the existing map range; explicit multi-part targets never follow the display filter.
const arrangementView=ref<'map'|'score'|'dynamics'|'rhythm'>('map');
const arrangementOperation=ref<'select'|'role'|'dynamics'|'rhythm'|'articulation'|'pitch'|'create'|'tempo'>('select');
const arrangementExtraParts=ref<Instrument[]>([]);
function clearExtraArrangementParts(extend:boolean){if(!extend)arrangementExtraParts.value=[];}
watch(activeRoster,roster=>{
 if(!roster.includes(noteInst.value))noteInst.value=roster[0];
 if(!roster.includes(overviewInstrument.value))overviewInstrument.value=roster[0];
 if(!roster.includes(rhythmPreviewInstrument.value))rhythmPreviewInstrument.value=roster[0];
 rhythmTargets.value=rhythmTargets.value.filter(inst=>roster.includes(inst));
 arrangementExtraParts.value=arrangementExtraParts.value.filter(inst=>roster.includes(inst));
});
const arrangementParts=computed(()=>[...new Set([overviewInstrument.value,...arrangementExtraParts.value])].filter(inst=>activeRoster.value.includes(inst)));
const arrangementBounds=computed(()=>orchestrationMeasureRange(project.value.bars.length,overviewStart.value,overviewEnd.value));
const arrangementDraft=shallowRef<{base:Project;project:Project;description:string;warnings:string[]}|null>(null);
const arrangementProject=computed(()=>arrangementDraft.value?.project??project.value);
const arrangementScore=computed(()=>{const p=arrangementProject.value;if(!arrangementDraft.value)return score.value;const base=p.generatedScore??generate(p);return adaptTransposedScore(p.importedScore&&Object.values(p.protectedBars??{}).some(Boolean)?mergeScores(p,base):base,p);});
const arrangementActions=computed(()=>{
 const category=arrangementOperation.value;
 if(category==='select'||category==='rhythm'||category==='tempo'||!arrangementParts.value.length)return [];
 const first=musicalEditActions(category,arrangementParts.value[0]);
 return first.filter(a=>!(category==='create'&&a.value==='insert')&&arrangementParts.value.every(inst=>musicalEditActions(category,inst).some(b=>b.value===a.value)));
});
const arrangementMeasurePage=ref(0);
const arrangementScoreSelectionOnly=ref(false);
const arrangementMeasures=computed(()=>Array.from({length:project.value.bars.length},(_,i)=>i).slice(arrangementMeasurePage.value*16,arrangementMeasurePage.value*16+16));
const arrangementPageCount=computed(()=>Math.max(1,Math.ceil(project.value.bars.length/16)));
function arrangementNotes(inst:Instrument,bar:number){return (arrangementScore.value[inst]??[]).filter(n=>Math.floor((n.start+1e-7)/project.value.beats)===bar);}
function arrangementDynamic(inst:Instrument,bar:number){const notes=arrangementNotes(inst,bar);return notes.length?Math.round(notes.reduce((sum,n)=>sum+(n.velocity??80),0)/notes.length):0;}
function arrangementSetPart(inst:Instrument,checked:boolean){if(inst===overviewInstrument.value)return;arrangementExtraParts.value=checked?[...new Set([...arrangementExtraParts.value,inst])]:arrangementExtraParts.value.filter(i=>i!==inst);}
function arrangementAllParts(){arrangementExtraParts.value=activeRoster.value.filter(i=>i!==overviewInstrument.value);}
function arrangementSong(){overviewStart.value=1;overviewEnd.value=project.value.bars.length;mapRangeAnchor.value=0;}
function arrangementSelectCell(inst:Instrument,bar:number,extend:boolean){selectOverviewMapCell(inst,bar,{shiftKey:extend});}
function stageArrangementEdit(value:string){
 if(arrangementDraft.value)return;
 const category=arrangementOperation.value,range=arrangementBounds.value;
 if(category==='select'||category==='rhythm'||category==='tempo'||!range||!arrangementParts.value.length)return;
 try{
  let next=project.value,working=sourceScore.value;const warnings:string[]=[];let count=0;
  if(category==='create'&&value==='replace'){
   verifyArrangementReshape(next,working,arrangementParts.value,range,'replace');
   warnings.push('Apply will replace the existing generated notes in the selected measures.');
  }
  for(const inst of arrangementParts.value){
   if(category!=='create'&&category!=='role'&&!resolveEditSelection(next,working[inst]??[],{kind:'measures',from:range[0],to:range[1]}).notes.length){warnings.push(inst+': no selected notes');continue;}
   const result=executeMusicalEdit({project:next,score:working,instrument:inst,selection:{kind:'measures',from:range[0],to:range[1]}},category,value);
   next=result.project;working=result.score;count+=result.count;warnings.push(...result.warnings.map(w=>inst+': '+w));
  }
  if(next===project.value)throw Error('No editable material in this selection');
  if(category==='role')warnings.unshift('Changes role assignments only; notes are unchanged until generated or replaced.');
  arrangementDraft.value={base:project.value,project:next,description:category+' · '+value+' · '+count+' notes · '+arrangementParts.value.length+' selected parts',warnings};
 }catch(error){message.value='Arrangement edit rejected: '+String(error);}
}
function stageArrangementRhythm(){
 if(arrangementDraft.value)return;
 const range=arrangementBounds.value;if(!range||!arrangementParts.value.length)return;
 try{const slots=validateRhythmPattern(rhythmPattern.value,project.value.beats,rhythmGridStep);
  if(rhythmMode.value==='rhythm')verifyArrangementReshape(project.value,sourceScore.value,arrangementParts.value,range,'rhythm');
  const options={instruments:arrangementParts.value,measures:Array.from({length:range[1]-range[0]+1},(_,i)=>range[0]+i),mode:rhythmMode.value,overwriteProtected:false};
  const result=rhythmFollowsStyle.value
   ?applyRhythmPreset(project.value,sourceScore.value,{...options,preset:'style'})
   :applyRhythmPattern(project.value,sourceScore.value,{...options,slots});
  if(!result.updated)throw Error('No unprotected sounding measures in the selection');
  const warnings=[result.skippedProtected+' protected and '+result.skippedEmpty+' silent instrument-measures skipped'];
  if(arrangementParts.value.some(inst=>instrumentFamily(inst)==='Voice'||Array.from({length:range[1]-range[0]+1},(_,i)=>range[0]+i).some(b=>effectiveRole(inst,b)==='melody')))warnings.push('Includes voice or melody: applying may change melodic rhythm');
  arrangementDraft.value={base:project.value,project:result.project,description:'Rhythm · '+result.updated+' instrument-measures',warnings};
 }catch(error){message.value='Rhythm preview rejected: '+String(error);}
}
function commitArrangementDraft(){const draft=arrangementDraft.value;if(!draft)return;if(draft.base!==project.value){arrangementDraft.value=null;return;}stopPlayback();arrangementDraft.value=null;project.value=draft.project;message.value=draft.description+'. '+draft.warnings.join('. ');}
function cancelArrangementDraft(){arrangementDraft.value=null;}
function openArrangementRhythm(){const range=arrangementBounds.value;if(!range||!arrangementParts.value.length)return;cancelArrangementDraft();stopPlayback();rhythmScope.value='range';rhythmStart.value=range[0]+1;rhythmEnd.value=range[1]+1;rhythmTargets.value=[...arrangementParts.value];rhythmOverwrite.value=false;rhythmFeedback.value='Design or record a rhythm, then return to Arrangement to preview it.';active.value='rhythm';}
function returnArrangementRhythm(){stopPlayback();closeRhythmMenu();active.value='arrange';arrangementOperation.value='rhythm';}
watch([overviewInstrument,overviewStart,overviewEnd,arrangementExtraParts,arrangementOperation],()=>{arrangementDraft.value=null;});
watch(arrangementView,view=>{
 if(view!=='map'&&measureSettingsOpen.value)closeSelectedMeasureSettings();
 arrangementMeasurePage.value=Math.min(arrangementPageCount.value-1,Math.floor(Math.max(0,overviewStart.value-1)/16));
});
watch(arrangementPageCount,count=>{arrangementMeasurePage.value=Math.min(arrangementMeasurePage.value,count-1);});
watch(project,()=>{arrangementDraft.value=null;},{deep:true,flush:'sync'});
watch(localSongId,()=>{arrangementExtraParts.value=[];arrangementDraft.value=null;arrangementMeasurePage.value=0;});
watch(active,tab=>{if(tab!=='arrange')arrangementDraft.value=null;});
watch([homeOpen,performanceMode],([home,perform])=>{if(home||perform)cancelArrangementDraft();});
const homeExamples=[{id:'__example_pequena_2__',title:'Pequeña 2',description:'Final variation'},{id:'__example_tigre_viejo__',title:'Tigre Viejo',description:'Bowed expression'},{id:'__example_hasta_siempre__',title:'Hasta Siempre Amor',description:'75 measures · 7 parts'},{id:'__example_la_melodia__',title:'La Melodia de Nuestros Adios',description:'Vocal C/D'},...guitarExamples];
function showHome(){
 if(homeBusy.value)return;
 rememberActivity();
 closeDirectPracticePicker(false);
 stopPlayback();
 closePerformanceInstrument();
 performanceMode.value=false;
 newSongOpen.value=false;
 homePracticePick.value=false;
 homeError.value='';
 homeOpen.value=true;
 void nextTick(()=>document.querySelector<HTMLElement>('#home-title')?.focus({preventScroll:true}));
 if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
 performanceStageCompact.value=false;
 // Finish any pending edit without waiting for the normal autosave debounce.
 if(localSongId.value)void flushAutosave().catch(error=>{homeError.value='Could not save the current song: '+String(error);});
}
function startHomeSong(method:'blank'|'score'){homePracticePick.value=false;newSongStart.value=method;newSongOpen.value=true;}
async function homeChooseSong(id:string,activity:Activity){
 if(homeBusy.value)return;homeBusy.value=true;homeError.value='';
 try{
  rememberActivity();const previous=localSongId.value;
  await openSongById(id);
  if(!localSongId.value||(!id.startsWith('__example_')&&localSongId.value!==id)||(id.startsWith('__example_')&&localSongId.value===previous))
   throw Error(message.value||'Could not open song');
  closePerformanceInstrument();performanceMode.value=false;await nextTick();
  homeOpen.value=activity==='practice';homePracticePick.value=activity==='practice';
  if(activity==='perform')restorePerform();
  else if(activity==='arrange')restoreArrange(localSongId.value!==previous);
  rememberActivity();
 }catch(error){homeError.value=String(error);homeOpen.value=true;}
 finally{homeBusy.value=false;}
}
function closeHomeDisplaySettings(event:KeyboardEvent){
 const details=event.currentTarget as HTMLDetailsElement;
 if(!details.open)return;
 details.open=false;
 details.querySelector('summary')?.focus();
}
async function homePractise(inst:Instrument){
 if(!activeRoster.value.includes(inst))return;
 // The focused panel briefly uses the Performance shell before Learn mounts.
 openingPractice.value=true;
 try{
  const saved=activityContext().practice;
  closeDirectPracticePicker(false);homePracticePick.value=false;homeOpen.value=false;
  performanceView.value='ensemble';performanceMode.value=true;
  focusScoreRange.value=null;resumedPracticeRange.value=undefined;resumedPracticeMeasure.value=clampActivityBar(selectedBar.value)+1;practiceDisplay.value='score-diagram';
  if(saved?.instrument===inst){
   if(Array.isArray(saved.range))resumedPracticeRange.value=clampActivityRange(saved.range);
   if(Number.isFinite(saved.measure))resumedPracticeMeasure.value=clampActivityBar(saved.measure!-1)+1;
   if(['score','diagram','notes','both','score-diagram','overlay','score-guide','overlay-guide'].includes(saved.display))practiceDisplay.value=saved.display;
  }
  performanceExpandedInstrument.value=inst;performanceScoreView.value='off';
  // The focus panel and its Teleport targets must be in the document before Learn mounts.
  await nextTick();
  if(performanceExpandedInstrument.value!==inst||!performanceMode.value||homeOpen.value)return;
  enterInstrumentLearn();
  await nextTick();
  document.querySelector<HTMLElement>('.instrument-focus-learn')?.focus();
 }finally{openingPractice.value=false;}
}
</script>
<template>
<div ref="performanceShell" class="shell" :class="{'compact-help':compactHelp,'performance-stage-compact':performanceStageCompact,'performance-live':performanceMode,'is-home':homeOpen&&!newSongOpen}"><header class="app-topbar">
  <button class="brand brand-link" type="button" :disabled="homeBusy||libraryLoading" @click="showHome" aria-label="Tango Arranger home" title="Home"><span class="logo" aria-hidden="true">𝄞</span><span class="home-brand-icon" aria-hidden="true"><AppIcon name="home"/></span><span class="brand-label"><strong>Tango Arranger</strong><small :title="runningAppBuild||'Commit unavailable'">{{appDisplayBuild}}</small></span></button>
  <template v-if="!homeOpen && !libraryLoading && localSongId">
  
  <div v-if="performanceMode" class="performance-topbar-song-title" :title="project.title||'Untitled tango'"><span>{{performanceShortTitle}}</span><small class="title-build" :title="runningAppBuild||'Commit unavailable'" :aria-label="'Build commit '+appDisplayBuild">{{appDisplayBuild}}</small></div>
  <div class="topbar-group topbar-playback transport-bar" role="group" aria-label="Arrangement playback">
    <button type="button" :class="['icon-action','transport-play',playing&&playbackOrigin==='beginning'?'play':'primary']" @click="play('beginning')" title="Play from beginning" aria-label="Play arrangement from beginning" :aria-pressed="playing&&playbackOrigin==='beginning'"><AppIcon name="play-from-start"/></button>
    <button type="button" :class="['icon-action','transport-play',playing&&playbackOrigin==='selected'?'play':'primary']" @click="play('selected')" :title="`Play from selected measure ${measureLabel(selectedBar)}`" :aria-label="`Play arrangement from selected measure ${measureLabel(selectedBar)}`" :aria-pressed="playing&&playbackOrigin==='selected'"><AppIcon name="play"/></button>
    <button type="button" class="secondary icon-action transport-stop" :disabled="!playing" @click="stopPlayback" title="Stop playback" aria-label="Stop arrangement playback"><AppIcon name="square"/></button>
    <button v-if="waitingForSingerCue" type="button" class="primary icon-action singer-cue-continue" @click="continueAfterSingerCue" title="Continue after singer cue" aria-label="Continue playback after singer cue"><AppIcon name="play"/><span>Cue</span></button>
    <div class="playback-speed-actions">
    <details class="topbar-menu playback-speed-menu" @toggle="onTopbarMenuToggle" @keydown.esc.stop.prevent="closeTopbarMenuFromKey($event)">
      <summary class="playback-speed-summary" :title="'Playback speed '+Math.round(rehearsalSpeed*100)+'% · '+Math.round(effectivePlaybackBpm)+' BPM'" :aria-label="'Playback speed '+rehearsalSpeed+' times song tempo. Tap to adjust'">{{rehearsalSpeed}}×<AppIcon name="chevron-down"/></summary>
      <div class="topbar-menu-panel playback-speed-options" role="group" aria-label="Rehearsal playback speed" @click="closeTopbarMenuOnAction($event)">
        <strong class="files-group-title">Rehearsal speed</strong>
        <span class="playback-speed-tempo">Written {{project.bpm}} BPM · Playback {{Math.round(effectivePlaybackBpm)}} BPM</span>
        <div class="playback-speed-list">
          <button v-for="speed in REHEARSAL_SPEEDS" :key="speed" type="button" :class="{'selected':rehearsalSpeed===speed}" :aria-pressed="rehearsalSpeed===speed" @click="setRehearsalSpeed(speed)">
            <span><strong>{{Math.round(speed*100)}}%</strong><small>{{speed}}× tempo</small></span>
            <span class="playback-speed-bpm">{{Math.round(project.bpm*speed)}} BPM <b v-if="rehearsalSpeed===speed" aria-label="Selected">✓</b></span>
          </button>
        </div>
        <label class="playback-speed-note"><input type="checkbox" v-model="arrangementCountIn"/> One-measure count-in</label>
        <span class="playback-speed-note">Rehearsal speed changes practice playback, not the saved song tempo.</span>
        <label class="song-tempo-edit" @click.stop>Song tempo (saved in this song)
          <input type="number" inputmode="numeric" min="40" max="240" step="1" :value="project.bpm" :disabled="capturePlaying" aria-label="Song tempo in beats per minute" @change="setSongBpm"/>
        </label>
      </div>
    </details>
    <button v-if="performanceMode" type="button" class="secondary icon-action performance-editor-button" title="Return to editor" aria-label="Return to editor" @click="switchActivity('arrange')"><AppIcon name="arrow-left"/></button>
    </div>
    <button v-if="!performanceMode" type="button" class="secondary performance-topbar-button" @click="switchActivity('perform')" title="Show live performance" aria-label="Show live performance"><AppIcon name="presentation"/><span>Performance</span></button>
    <details v-if="!performanceMode" class="topbar-menu playback-menu" @toggle="onTopbarMenuToggle" @keydown.esc.stop.prevent="closeTopbarMenuFromKey($event)"><summary class="icon-action" title="Playback tools" aria-label="Playback tools"><AppIcon name="volume-2"/><AppIcon name="chevron-down" class="menu-chevron"/></summary><div class="topbar-menu-panel" @click="closeTopbarMenuOnAction($event)" role="group" aria-label="Playback tools"><label class="playback-engine-choice">Playback engine <select v-model="audioEngine" @change="stopPlayback" aria-label="Playback engine"><option value="samples">Sampled instruments (default)</option><option value="synth">Original synthesizer</option></select></label><span v-if="audioEngine==='samples'&&/unavailable/i.test(sampleStatus)" class="header-save-status" role="status">{{sampleStatus}}</span><RoomReverbSettings v-model="roomSettings"/><details class="playback-mix-settings" @click.stop><summary>Instrument volumes</summary><div v-for="inst in projectInstruments(project)" :key="inst" class="playback-mix-row" style="display:flex;align-items:center;gap:.5rem;margin:.45rem 0"><label :for="'mix-'+inst" style="flex:1;min-width:6rem">{{rosterDisplayName(inst)}}</label><input :id="'mix-'+inst" type="range" min="-18" max="12" step="1" :value="instrumentGainDb(inst)" @input="updateInstrumentGain(inst,$event)" :aria-label="inst+' volume adjustment in decibels'" style="width:8rem;max-width:45%"/><output style="min-width:3rem;text-align:right">{{instrumentGainDb(inst)>0?'+':''}}{{instrumentGainDb(inst)}} dB</output></div><button type="button" class="secondary" @click="resetInstrumentMix">Reset volumes</button><small class="hint">Changes apply to sampled instruments and synthesizers; saved on this device.</small></details><button type="button" class="secondary" @click="testAudio"><AppIcon name="music"/> Test audio</button><span v-if="/fail|unavailable|error/i.test(audioStatus)" class="header-save-status" role="alert">{{audioStatus}}</span></div></details>
  </div>
  <div v-if="!performanceMode" class="topbar-group topbar-song" role="group" aria-label="Song and file operations">
    <label class="topbar-song-label" for="header-song-picker">Song</label>
    <select id="header-song-picker" class="header-song-picker" :value="localSongId" :disabled="!libraryReady" aria-label="Choose a locally saved song or create an example" @change="chooseSongFromPicker"><optgroup label="Local songs"><option v-if="!localSongs.length" value="">{{project.title||'Untitled tango'}}</option><option v-for="song in localSongs" :key="song.id" :value="song.id">{{song.title}} · {{song.measures}} bars</option></optgroup><optgroup label="Example songs"><option value="__example_tigre_viejo__">＋ Tigre Viejo — bowed expression (new copy)</option><option value="__example_hasta_siempre__">＋ Hasta Siempre Amor — 75 measures, 7 parts (new copy)</option><option value="__example_pequena_2__">＋ Pequeña 2 — Final variation (new copy)</option><option value="__example_la_melodia__">＋ La Melodia de Nuestros Adios — Vocal C/D (new copy)</option><option v-for="study in guitarExamples" :key="study.id" :value="study.id">＋ {{study.title}} · {{study.description}} (new copy)</option></optgroup></select>
    <details class="topbar-menu song-menu" @toggle="onTopbarMenuToggle" @keydown.esc.stop.prevent="closeTopbarMenuFromKey($event)">
      <summary class="icon-action file-menu-summary" title="File: new, open, save, duplicate, delete" aria-label="File operations"><AppIcon name="folder-open"/><span class="file-menu-label">File</span><AppIcon name="chevron-down"/></summary>
      <div class="topbar-menu-panel files-organized-panel" @click="closeTopbarMenuOnAction($event)" role="group" aria-label="File operations">
        <div class="files-action-group">
          <strong class="files-group-title">File · Current song</strong>
          <button type="button" class="secondary" @click="newSongOpen=true"><AppIcon name="file-plus-2"/> New song…</button>
          <button type="button" class="secondary" @click="openContextImport('project')">Open project file…</button>
           <label>Open locally saved song…
            <select aria-label="Open song from local library" :value="localSongId" :disabled="!libraryReady" @change="openLocalSong(($event.target as HTMLSelectElement).value);($event.target as HTMLSelectElement).closest('details.topbar-menu')?.removeAttribute('open')">
              <option v-for="song in localSongs" :key="song.id" :value="song.id">{{song.title}} · {{song.measures}} bars</option>
            </select>
          </label>
          <button type="button" class="secondary" :disabled="!libraryReady" @click="saveNow"><AppIcon name="save"/> Save current song</button>
          <button type="button" class="secondary" :disabled="!libraryReady" @click="duplicateLocalSong"><AppIcon name="copy"/> Duplicate current song</button>

        </div>
        <div class="files-action-group">
          <strong class="files-group-title">Local storage &amp; backups</strong>
          <p class="files-group-help">Songs are saved in this browser. Export a portable backup to move a project to another device.</p>
          <button type="button" class="secondary" @click="saveCompressedProject"><AppIcon name="archive"/> Save as compressed project (.tango.zip)</button>
          <button type="button" class="secondary" @click="saveProject(project)"><AppIcon name="archive"/> Save as JSON (.tango.json)</button>
          <span v-if="/fail|unavailable|error/i.test(saveStatus)" class="header-save-status" role="alert">{{saveStatus}}</span>
         </div>
         <details class="files-action-group"><summary>Export…</summary>
          <button type="button" class="secondary" @click="exportXml"><AppIcon name="file-down"/> MusicXML (.musicxml)</button>
          <button type="button" class="secondary" @click="exportMxl"><AppIcon name="file-down"/> Compressed MusicXML (.mxl)</button>
          <button v-if="activeRoster.some(inst=>instrumentFamily(inst)==='Guitar')" type="button" class="secondary" @click="exportGuitarTabXml"><AppIcon name="file-down"/> MusicXML with guitar TAB</button>
          <button type="button" class="secondary" @click="exportMscz()"><AppIcon name="file-down"/> MuseScore (.mscz) · experimental</button>
          <label>One instrument as MuseScore (.mscz)
            <select aria-label="Choose instrument to export as MuseScore" @change="($event.target as HTMLSelectElement).value && exportMscz(($event.target as HTMLSelectElement).value);($event.target as HTMLSelectElement).value=''">
              <option value="">Choose instrument…</option>
              <option v-for="inst in activeRoster" :key="inst" :value="inst">{{rosterDisplayName(inst)}}</option>
            </select>
          </label>
          <button type="button" class="secondary" @click="exportDifficultyEditionPack"><AppIcon name="file-down"/> Difficulty editions (.zip)</button>
          <button type="button" class="secondary" @click="exportAbcLead"><AppIcon name="file-down"/> ABC lead sheet</button>
          <button type="button" class="secondary" @click="exportForMobileSheets"><AppIcon name="file-down"/> MobileSheets parts (.zip)</button>
         </details>
         <div class="files-action-group">
          <button type="button" class="secondary danger" :disabled="!libraryReady" @click="deleteCurrentLocalSong"><AppIcon name="trash"/> Delete current song…</button>
        </div>
      </div>
    </details>
  </div>
  <div v-if="!performanceMode" class="topbar-group topbar-arrange" role="group" aria-label="Orchestration generation"><button class="primary icon-action generate-action" type="button" title="Generate or regenerate orchestra; preserve protected manual measures" aria-label="Generate orchestra" @click="regenerate"><AppIcon name="refresh-cw"/><span class="generate-label">Generate</span></button></div>
  <div v-if="!performanceMode&&['lead','arrange','rhythm','notes'].includes(active)" class="topbar-group topbar-measure-tools" role="group" aria-label="Editing operations">
    <button type="button" class="icon-action measure-taskbar-trigger" :class="measurePanelOpen?'primary':'secondary'" title="Measure tools · copy, paste and move" aria-label="Open measure copy, paste and move tools" :aria-expanded="measurePanelOpen" @click="toggleMeasureEditTools"><AppIcon name="clipboard-copy"/><span class="measure-tool-label">Measures</span></button>
  </div>
  <div class="topbar-compact-actions" role="group" aria-label="Additional workspace actions">
    <details class="topbar-menu compact-workspace-menu" @toggle="onTopbarMenuToggle" @keydown.esc.stop.prevent="closeTopbarMenuFromKey($event)">
      <summary class="icon-action compact-workspace-summary" title="More workspace actions" aria-label="More workspace actions"><AppIcon name="ellipsis"/></summary>
      <div class="topbar-menu-panel compact-workspace-panel" @click="closeTopbarMenuOnAction($event)">
        <template v-if="!performanceMode">
          <strong class="files-group-title">Workspace</strong>
          <button type="button" class="secondary" @click="regenerate"><AppIcon name="refresh-cw"/> Generate orchestra</button>
          <button type="button" class="secondary" @click="projectDrawerOpen=true"><AppIcon name="settings"/> Song settings</button>
          <button type="button" class="secondary" @click="compactHelp=!compactHelp"><AppIcon name="circle-help"/> {{compactHelp?'Show explanations':'Hide explanations'}}</button>
          <div class="compact-audio-group" @click.stop>
            <strong class="files-group-title">Audio</strong>
            <label>Playback engine<select v-model="audioEngine" @change="stopPlayback"><option value="samples">Samples</option><option value="synth">Synth</option></select></label>
            <RoomReverbSettings v-model="roomSettings"/>
            <details><summary>Instrument mix</summary><div v-for="inst in projectInstruments(project)" :key="inst" class="compact-instrument-mix"><label :for="'compact-mix-'+inst">{{rosterDisplayName(inst)}}</label><input :id="'compact-mix-'+inst" type="range" min="-18" max="12" step="1" :value="instrumentGainDb(inst)" @input="updateInstrumentGain(inst,$event)"/><output>{{instrumentGainDb(inst)}} dB</output></div><button type="button" class="secondary" @click="resetInstrumentMix">Reset volumes</button></details>
          </div>
          <button type="button" class="secondary" @click="testAudio"><AppIcon name="music"/> Test audio</button>
        </template>
        <template v-else>
          <strong class="files-group-title">Performance display</strong>

          <button type="button" class="secondary" :aria-pressed="performanceView==='ensemble'" @click="performanceView='ensemble'">Ensemble diagrams</button>
          <button type="button" class="secondary" :aria-pressed="performanceView==='notes'" @click="performanceView='notes'">Notes &amp; karaoke</button>
          <button type="button" class="secondary" @click="togglePerformanceFullscreen"><AppIcon name="maximize"/> {{performanceFullscreenActive||performanceStageCompact?'Exit full screen':'Full screen'}}</button>
        </template>
      </div>
    </details>
  </div>
  <div v-if="!performanceMode" class="topbar-group topbar-options" role="group" aria-label="Song settings and view">
    <button class="secondary icon-action header-settings" type="button" :aria-expanded="projectDrawerOpen" aria-controls="song-settings-modal" title="Settings for selected song" aria-label="Song settings" @click="projectDrawerOpen=!projectDrawerOpen"><AppIcon name="settings"/></button>
    <button type="button" class="secondary icon-action help-icon-toggle" :aria-pressed="!compactHelp" :title="compactHelp?'Show explanations':'Hide explanations'" :aria-label="compactHelp?'Show explanations':'Hide explanations'" @click="compactHelp=!compactHelp"><AppIcon name="circle-help"/></button>
  </div>
  <div v-if="performanceMode" class="performance-topbar-actions" role="group" aria-label="Stage display options">
    <div class="performance-topbar-view-switch" role="group" aria-label="Performance views">
      <button type="button" :class="{selected:performanceView==='ensemble'}" :aria-pressed="performanceView==='ensemble'" @click="performanceView='ensemble'">Ensemble</button>
      <button type="button" :class="{selected:performanceView==='notes'}" :aria-pressed="performanceView==='notes'" @click="performanceView='notes'">Notes &amp; karaoke</button>
    </div>
    <div class="performance-stage-actions">

      <button type="button" class="secondary performance-stage-action performance-fullscreen-button" :aria-pressed="performanceFullscreenActive||performanceStageCompact" :title="performanceFullscreenActive?'Exit browser full screen':performanceStageCompact?'Exit compact stage view':'Enter full screen (if supported)'" :aria-label="performanceFullscreenActive?'Exit browser full screen':performanceStageCompact?'Exit compact stage view':'Enter full screen'" @click="togglePerformanceFullscreen">
        <AppIcon :name="performanceFullscreenActive||performanceStageCompact?'minimize':'maximize'"/><span>{{performanceFullscreenActive||performanceStageCompact?'Exit screen':'Full screen'}}</span>
      </button>
    </div>
  </div>
  </template>
</header>
<div v-if="availableAppBuild&&(!performanceMode||!appUpdateBusy)&&!(active==='notes'&&noteEditorTab==='capture')" class="topbar-status app-update-banner">
  <span role="status">{{updateError||(appUpdateBusy?'Update available after playback or recording.':'A new version of Tango Arranger is available.')}}</span>
  <button type="button" class="secondary" :disabled="!libraryReady||appUpdateBusy||reloadingApp" @click="applyAppUpdate">{{reloadingApp?'Saving…':'Save song &amp; reload'}}</button>
</div>
<div v-if="statusVisible && !statusDismissed && !performanceMode && actionableError" class="topbar-status topbar-error-only" role="alert" aria-live="assertive"><span class="topbar-status-text">{{message}}</span><button type="button" class="topbar-status-close" title="Dismiss status message" aria-label="Dismiss status message" @click="statusDismissed=true;statusVisible=false"><AppIcon name="x"/></button></div>
<div v-if="projectDrawerOpen" class="app-modal-backdrop" @click.self="closeSongSettings" @keydown.esc.stop.prevent="closeSongSettings" @keydown.tab="trapModalTab">
  <section id="song-settings-modal" class="app-modal" role="dialog" aria-modal="true" aria-labelledby="song-settings-title">
    <div class="app-modal-heading"><div><h2 id="song-settings-title">Song settings</h2><p>{{project.title||'Untitled tango'}}</p></div><button class="secondary icon-action modal-close" type="button" title="Close song settings" aria-label="Close song settings" @click="closeSongSettings"><AppIcon name="x"/></button></div>
    <div class="app-modal-content"><label>Title<input v-model="project.title"/></label>
      <div class="two"><label>Tempo (BPM)<input v-model.number="project.bpm" type="number" min="40" max="240"/></label><label>Beats per measure<input v-model.number="project.beats" type="number" min="2" max="4"/></label></div>
      <label><span><input type="checkbox" v-model="arrangementCountIn"/> One-measure count-in before playback</span><small class="hint">Clicks continue through any rests before the first pickup note.</small></label>
      <label>Transpose arrangement (semitones)<input type="number" min="-24" max="24" step="1" :value="project.transposeSemitones??0" @change="setTranspose"/><small class="hint">Non-destructive transposition of playback, review, chords and MusicXML.</small></label>
      <label>Orchestra profile<select v-model="project.profile"><option v-for="[id,name] in profiles" :key="id" :value="id">{{name}}</option></select></label>
      <label v-if="project.beats===4">Style intensity · {{Math.round(styleStrength(project)*100)}}%<input type="range" aria-label="Style intensity" min="0" max="1" step=".05" :value="styleStrength(project)" @input="project.styleStrength=Number(($event.target as HTMLInputElement).value)"/><small class="hint">Adjusts dynamics and note lengths. In 4/4, any positive value uses the style’s rhythm; 0% uses Traditional.</small></label>
      <details v-if="project.beats===4" class="orchestra-style-settings"><summary>Section style overrides</summary>
       <small class="hint">Style changes affect newly generated accompaniment. Explicit figures, techniques, roles and protected measures retain priority. Named tango accompaniment profiles currently target 4/4.</small>
       <label v-for="section in [...new Set(project.bars.map(bar=>bar.section))]" :key="section">Section {{section}}
        <select :aria-label="`Section ${section}`" :value="project.sectionStyles?.[section]??''" @change="setSectionOrchestraStyle(section,($event.target as HTMLSelectElement).value)">
         <option value="">Inherit song style</option><option v-for="[id,name] in profiles.filter(([id])=>id!=='milonga')" :key="id" :value="id">{{name}}</option>
        </select>
       </label>
      </details>
      <details v-if="project.beats===4&&project.phrasePlan&&phrasePlanIsCurrent(project,project.phrasePlan)"><summary>Phrase style overrides</summary>
       <label v-for="phrase in project.phrasePlan.phrases" :key="phrase.startMeasure">Measures {{phrase.startMeasure+1}}–{{phrase.endMeasure+1}}
        <select :aria-label="`Measures ${phrase.startMeasure+1}–${phrase.endMeasure+1}`" :value="project.phraseStyles?.[phraseStyleKey(phrase)]??''" @change="setPhraseOrchestraStyle(phrase,($event.target as HTMLSelectElement).value)"><option value="">Inherit section style</option><option v-for="[id,name] in profiles.filter(([id])=>id!=='milonga')" :key="id" :value="id">{{name}}</option></select>
       </label>
      </details>
      <button type="button" class="secondary" @click="regenerate">Regenerate unprotected arrangement</button>
      <button type="button" class="secondary" @click="openArrangementReview">Review arrangement</button>
      <label>Overall difficulty<select v-model="project.difficulty"><option v-for="d in difficulties" :key="d" :value="d">{{d}}</option></select></label>
      <button type="button" class="secondary" @click="convertMeter" :disabled="project.beats!==2">Convert paired 2/4 measures to 4/4</button>
    </div>
    <div class="app-modal-actions"><span class="hint">Changes are autosaved to this song.</span><button type="button" class="primary" @click="closeSongSettings">Done</button></div>
  </section>
</div>
<div v-if="reviewOpen" class="app-modal-backdrop" @click.self="closeArrangementReview()" @keydown.esc.stop.prevent="closeArrangementReview()" @keydown.tab="trapModalTab">
 <section class="app-modal arrangement-review-modal" role="dialog" aria-modal="true" aria-labelledby="arrangement-review-title">
  <div class="app-modal-heading"><div><h2 id="arrangement-review-title">Arrangement review</h2><small>Diagnostics and optional style refinement</small></div><button ref="reviewCloseButton" type="button" class="secondary" @click="closeArrangementReview()">Close</button></div>
  <div class="app-modal-content">
   <label>Scope<select v-model="reviewScope" @change="scanArrangementReview"><option value="all">Entire arrangement</option><option value="part">Selected instrument</option><option value="range">Working range</option></select></label>
   <label><input type="checkbox" v-model="reviewStyle" @change="scanArrangementReview"/> Include orchestra style</label>
   <label><input type="checkbox" v-model="reviewStructural" @change="scanArrangementReview"/> Also propose pitch and onset changes</label>
   <label><input type="checkbox" v-model="reviewShowDismissed" @change="scanArrangementReview"/> Show dismissed findings</label>
   <label><input type="checkbox" v-model="reviewProtected" @change="reviewSelected=[]"/> Allow edits to protected measures</label>
   <label>Category<select v-model="reviewCategory"><option value="all">All findings</option><option v-for="category in ['pitch','harmony','dynamics','balance','playability','style']" :key="category" :value="category">{{category}}</option></select></label>
   <p v-if="reviewFeedback" role="status">{{reviewFeedback}}</p>
   <p>{{reviewVisible.length}} findings · {{reviewSelected.length}} selected. Balance is a score-based estimate, not measured audio loudness.</p>
   <button type="button" class="secondary" @click="selectReviewSuggestions">Select visible proposed fixes</button>
   <div class="two"><button type="button" class="secondary" :disabled="!reviewSelected.length" @click="auditionArrangementReview(false)">Listen original</button><button type="button" class="secondary" :disabled="!reviewSelected.length" @click="auditionArrangementReview(true)">Listen proposed</button></div><small>Audition covers up to eight measures from the first selected finding.</small><button v-if="quickAuditionPlaying" type="button" class="secondary" @click="stopQuickAudition">Stop audition</button>
   <div v-if="Object.keys(reviewAudioResults).length" class="review-audio-results"><strong>Latest audition: measured digital signal</strong><p>Sampled RMS and sample peak in dBFS, not LUFS or room sound. External MIDI is excluded.</p><div v-for="(level,inst) in reviewAudioResults" :key="inst">{{inst}}: RMS {{level.rms.toFixed(1)}} dBFS · peak {{level.peak.toFixed(1)}} dBFS</div></div>
   <div v-for="issue in reviewVisible" :key="issue.id" class="arrangement-review-issue">
    <label><input type="checkbox" :value="issue.id" v-model="reviewSelected" :disabled="!reviewCanApply(issue)"/> {{issue.severity}} · {{issue.category}} · {{issue.instrument}} · M{{issue.measure+1}}</label>
    <p>{{issue.message}}</p>
    <small v-if="issue.voicing">Proposed chord pitches (MIDI): {{issue.voicing.pitches.join(", ")}}</small><small v-if="issue.patch">Proposed: {{Object.entries(issue.patch).map(([key,value])=>key+': '+(typeof value==='number'?Number(value.toFixed(2)):value)).join(' · ')}}</small>
    <button type="button" class="secondary" @click="visitReviewIssue(issue)">Open measure</button>
    <button v-if="dismissedReviewIds(project).includes(issue.id)" type="button" class="secondary" @click="restoreReviewIssue(issue)">Restore finding</button><button v-else type="button" class="secondary" @click="dismissReviewIssue(issue)">Dismiss finding</button>
   </div>
   <p v-if="!reviewVisible.length">No findings in this scope.</p>
  </div>
  <div class="app-modal-actions"><button type="button" class="secondary" @click="scanArrangementReview">Rescan</button><button type="button" class="primary" :disabled="!reviewSelected.length" @click="applyArrangementReview">Apply selected fixes</button></div>
 </section>
</div>
<div v-if="importDialogOpen" class="app-modal-backdrop" @click.self="closeImportDialog" @keydown.esc.stop.prevent="closeImportDialog" @keydown.tab="trapModalTab">
  <section id="import-workflow-modal" class="app-modal" :class="{'musicxml-merge-modal':(importMode==='merge'&&pendingParsed)||pendingEnsemble.length}" role="dialog" aria-modal="true" aria-labelledby="import-workflow-title">
    <div class="app-modal-heading"><div><h2 id="import-workflow-title">{{importContext==='project'?'Open project file':importContext==='lead'?'Import lead sheet':importContext==='instrument'?'Import instrument part':'Import / merge instrument parts'}}</h2><p>{{importContext==='project'?'Open a portable song as a separate local song.':'Review musical material before applying it to the current song.'}}</p></div><button class="secondary icon-action modal-close" type="button" title="Close import" aria-label="Close import" @click="closeImportDialog"><AppIcon name="x"/></button></div>
    <div class="app-modal-content">
      <label class="file-picker">{{importContext==='project'?'Choose a portable song (.tango.zip, .tango.json or .tango)':'Choose MusicXML / MIDI score files'}}<input type="file" :multiple="importContext==='arrange'" :accept="importContext==='project'?'.tango,.zip,.json,application/zip,application/x-zip-compressed,application/json':'.xml,.musicxml,.mxl,.mid,.midi'" @change="importFile"/></label>
      <EnsembleImportReview v-if="pendingEnsemble.length" :project="project" :files="pendingEnsemble" @apply="applyEnsembleImport" @cancel="closeImportDialog"/>
      <div v-else-if="pending.length" class="import-panel" aria-label="Import track selection">
        <p class="hint">{{pending.length}} part(s) detected. Choose how to apply them.</p>
        <label>Import as<select v-model="importMode"><option v-if="pendingParsed&&importContext!=='lead'" value="merge">Align &amp; merge (review before applying)</option><option v-if="importContext==='lead'||importContext==='arrange'" value="melody">Melody, lyrics and chords (positional)</option><option v-if="importContext==='arrange'" value="score">Edited full score (legacy positional import)</option></select></label>
        <MusicXmlMergeReview v-if="importMode==='merge'&&pendingParsed" :project="project" :parsed="pendingParsed" :source-name="pendingSourceName" :initial-instrument="importDestination" @apply="applyMusicXmlMerge" @reference="keepMusicXmlReference" @cancel="closeImportDialog"/>
        <label v-if="importMode==='melody'">Track<select v-model.number="selectedTrack"><option v-for="(track,i) in pending" :key="i" :value="i">{{track.name}} ({{track.notes.length}} notes)</option></select></label>
        <button v-if="importMode!=='merge'" type="button" class="primary" @click="applyImport">Apply import</button>
      </div>
      <p v-if="importContext==='arrange'||importContext==='instrument'" class="hint">MusicXML and MIDI alignment support per-measure transposition, harmony proposals, source-measure remapping, and protected-note editing. The original song remains available for Undo. Use the legacy positional import only for compatible round-trips with matching structure and parts.</p>
      <p v-if="message.startsWith('Import failed')" role="alert" class="import-error">{{message}}</p>
    </div>
    <div class="app-modal-actions"><button type="button" class="secondary" @click="closeImportDialog">Close</button></div>
  </section>
</div>
 <Teleport to="body">
  <div v-if="directPracticePick" class="app-modal-backdrop" @click.self="closeDirectPracticePicker()" @keydown.esc.stop.prevent="closeDirectPracticePicker()" @keydown.tab="trapModalTab">
   <section id="activity-practice-picker" class="app-modal" role="dialog" aria-modal="true" aria-labelledby="activity-practice-title">
    <h2 id="activity-practice-title">Practise · {{project.title}}</h2><p>Choose your instrument or vocal part.</p>
    <div class="home-actions practice-picker-grid" role="group" aria-label="Choose instrument"><button v-for="inst in activeRoster" :key="inst" type="button" class="secondary practice-instrument-card" :disabled="homeBusy" @click="choosePracticeInstrument(inst)"><InstrumentBadge :instrument="inst" :roster="activeRoster" :label="rosterDisplayName(inst)"/><strong>{{rosterDisplayName(inst)}}</strong><AppIcon name="play"/></button></div><div class="practice-picker-footer"><button type="button" class="secondary" @click="closeDirectPracticePicker()"><AppIcon name="arrow-left"/> Back</button></div>
   </section>
  </div>
 </Teleport>
 <section v-if="libraryLoading" class="editor" role="status">Opening song library…</section>
 <section v-else-if="homeOpen&&!newSongOpen" class="home-workspace" aria-labelledby="home-title">
  <div class="home-intro"><div><h1 id="home-title" tabindex="-1">Your tango workspace</h1><p>Arrange, practise and perform.</p></div><div class="home-intro-actions"><button v-if="canInstall" type="button" class="secondary" @click="installApp">Install Tango Arranger</button><details class="home-display-settings" @keydown.esc.stop="closeHomeDisplaySettings"><summary aria-label="Display preferences" title="Display preferences"><AppIcon name="settings"/><span>Settings</span></summary><div class="home-settings-popover"><strong>Display preferences</strong><p v-if="!wakeSupported">Screen wake lock is unavailable in this browser or connection. Your device's display timeout still applies.</p><div v-else><p><label><input type="checkbox" v-model="keepPracticeAwake"/> Keep screen awake during practice</label></p><p><label><input type="checkbox" v-model="keepPerformanceAwake"/> Keep screen awake during performance</label></p><p><label><input type="checkbox" v-model="keepEditingAwake"/> Keep screen awake while arranging</label></p></div><small class="hint">Preferences are saved on this device. Battery saving may override screen wake lock. Fullscreen is available from the practice and performance toolbars.</small></div></details></div></div>
  

  <p v-if="!libraryReady" role="alert">{{saveStatus}}. Portable project backups are recommended.</p>
  <p v-if="homeError" role="alert">{{homeError}}</p>
  <MidiDiagnostics v-if="!homePracticePick"/>
  <div v-if="homePracticePick" class="editor home-practice-picker"><div class="practice-picker-heading"><button type="button" class="secondary" @click="homePracticePick=false"><AppIcon name="arrow-left"/> Back</button><div><h2>Choose your part</h2><p>{{project.title||'Untitled tango'}} · Practice</p></div></div><div class="home-actions practice-picker-grid" role="group" aria-label="Choose instrument"><button v-for="inst in activeRoster" :key="inst" type="button" class="secondary practice-instrument-card" :disabled="homeBusy" @click="choosePracticeInstrument(inst)"><InstrumentBadge :instrument="inst" :roster="activeRoster" :label="rosterDisplayName(inst)"/><strong>{{rosterDisplayName(inst)}}</strong><AppIcon name="play"/></button></div></div>
  <template v-else>
   <section v-if="localSongId" class="home-current-song" aria-label="Current song"><span class="home-current-icon"><AppIcon name="music"/></span><div><small>Current song</small><strong id="home-current-song-name">{{project.title.trim()||'Untitled tango'}}</strong></div></section>
   <div class="home-activities">
    <article class="editor home-activity-card"><div class="home-activity-heading"><span class="home-activity-icon"><AppIcon name="layers"/></span><div><h2>Arrange</h2><p>Create and edit arrangements.</p></div></div><div class="home-actions"><button v-if="localSongId" class="primary" :disabled="homeBusy" aria-describedby="home-current-song-name" @click="homeChooseSong(localSongId,'arrange')">Continue arrangement <AppIcon name="play"/></button><button :class="localSongId?'secondary':'primary'" :disabled="homeBusy" @click="startHomeSong('blank')">New song</button><button class="secondary" :disabled="homeBusy" @click="startHomeSong('score')">Import score</button><button class="secondary" :disabled="homeBusy" @click="openContextImport('project')">Open project file</button></div></article>
    <article class="editor home-activity-card"><div class="home-activity-heading"><span class="home-activity-icon"><AppIcon name="graduation-cap"/></span><div><h2>Practice</h2><p>Rehearse your own part.</p></div></div><div class="home-actions"><button v-if="localSongId" class="primary" :disabled="homeBusy" aria-describedby="home-current-song-name" @click="homeChooseSong(localSongId,'practice')">Choose your part <AppIcon name="play"/></button><a class="home-other-song" href="#home-songs">Choose another song</a></div></article>
    <article class="editor home-activity-card"><div class="home-activity-heading"><span class="home-activity-icon"><AppIcon name="presentation"/></span><div><h2>Perform</h2><p>Play with the stage display.</p></div></div><div class="home-actions"><button v-if="localSongId" class="primary" :disabled="homeBusy" aria-describedby="home-current-song-name" @click="homeChooseSong(localSongId,'perform')">Open stage <AppIcon name="play"/></button><a class="home-other-song" href="#home-songs">Choose another song</a></div></article>
   </div>
   <section id="home-songs" class="editor" aria-labelledby="home-songs-title"><h2 id="home-songs-title">Your songs</h2><p v-if="!localSongs.length">No saved songs yet. Create one or explore an example below.</p><div v-for="song in localSongs" :key="song.id" class="home-song-row"><div><strong>{{song.title||'Untitled tango'}}</strong><small>{{song.measures}} measures</small></div><div class="home-actions"><button v-for="activity in (['arrange','practice','perform'] as const)" :key="activity" class="secondary" :disabled="homeBusy" :aria-label="activity+' '+song.title" @click="homeChooseSong(song.id,activity)">{{activity[0].toUpperCase()+activity.slice(1)}}</button></div></div></section>
   <section class="editor"><h2>Explore example songs</h2><p>Open an independent editable copy. The built-in original stays unchanged.</p><div v-for="song in homeExamples" :key="song.id" class="home-song-row"><div><strong>{{song.title}}</strong><small>{{song.description}}</small></div><div class="home-actions"><button v-for="activity in (['arrange','practice','perform'] as const)" :key="activity" class="secondary" :disabled="homeBusy" :aria-label="activity+' '+song.title" @click="homeChooseSong(song.id,activity)">{{activity[0].toUpperCase()+activity.slice(1)}}</button></div></div></section>
   <details class="editor"><summary>Getting started</summary><p>Start with an example to listen to a complete arrangement. Arrange lets you edit melody, harmony, orchestration and individual notes. Practice opens instrument learning, and Perform opens the stage display. Your songs are saved in this browser; export a portable backup to move them to another device.</p></details>
  </template>
 </section>
 <section v-else-if="performanceMode" class="performance-workspace performance-expanded">
  <div class="performance-stage-top" role="region" aria-label="Performance measure, section and beat">
   
   <div class="performance-stage-controls">
    <div class="performance-top-seek">
      <span class="performance-seek-index">{{measureLabel(performanceBar)}}/{{project.bars.length-(pickupBeats?1:0)}}</span>
      <label class="performance-compact-seek"><span class="sr-only">Seek to measure</span><input type="range" min="0" :max="Math.max(0,project.bars.length-1)" step="1" :value="performanceBar" @change="performanceSeek(Number(($event.target as HTMLInputElement).value))" :aria-valuetext="`Measure ${performanceBar+1} of ${project.bars.length}`"/></label>
    </div>
    <div class="performance-top-section">
     <div class="performance-section-grid" role="group" aria-label="Jump to section">
      <button v-for="(span,si) in performanceSections" :key="`${span.label}:${span.start}`" type="button" class="performance-section-jump" :class="{'performance-section-jump-active':performanceSection===span.label}" :aria-current="performanceSection===span.label?'true':undefined" :aria-label="`Jump to section ${span.label}, measure ${span.start+1}`" @click="performanceSeek(span.start)">{{sectionLetter(si)}}</button>
     </div>
    </div>
    <div class="performance-top-beat" :aria-label="`Beat ${Math.floor(performanceMeasureBeat)} of ${project.beats}`">
      <div v-if="arrangementCountingIn" class="performance-beat-display" role="status">Count-in</div><div v-else class="performance-beat-display"><strong>{{Math.floor(performanceMeasureBeat)}}</strong><span class="performance-top-beat-count">/{{project.beats}}</span><span class="performance-compact-tempo" :title="'Effective playback tempo: '+stagePlaybackBpm+' BPM'">{{stagePlaybackBpm}}</span></div>
      <div class="performance-beat-strip" aria-hidden="true"><span v-for="beat in project.beats" :key="beat" :class="{'current':beat===Math.floor(performanceMeasureBeat),'elapsed':beat<performanceMeasureBeat}"></span></div>
    </div>
   </div>
   <PerformanceLyricLine v-if="performanceView==='ensemble' && performanceVocalCue && performanceVocalCue.visible"
     class="stage-ensemble-lyrics" :notes="performanceVocalCue.notes" :line-starts="performanceVocalCue.lineStarts"
     :instrument="stageInstrumentName(rosterDisplayName(performanceVocalCue.instrument))"
     :beat="performanceBeat" :beats-per-measure="project.beats"
     :measure-count="project.bars.length" :chords="project.bars" :effective-bpm="effectivePlaybackBpm"
     :count="performanceVocalCue.count"/>
  </div>
  <p v-if="performanceFullscreenHint" role="status" class="performance-fullscreen-hint">{{performanceFullscreenHint}}</p>
  <div class="performance-stage-main performance-stage-only">
  <div v-if="performanceView==='notes'" class="performance-roll-panel"><div class="performance-roll-heading"><button v-if="performanceDisplayedPart" type="button" class="performance-roll-part-toggle" :class="{'performance-roll-part-focused':performanceFocus===performanceDisplayedPart}" :aria-pressed="performanceFocus===performanceDisplayedPart" @click="togglePerformanceFocus(performanceDisplayedPart)">{{stageInstrumentName(rosterDisplayName(performanceDisplayedPart))}} <span class="instrument-skill-tag" :title="`Difficulty: ${instrumentDifficulty(performanceDisplayedPart)}`">{{instrumentSkillShort(performanceDisplayedPart)}}</span> <small>{{performanceFocus?'Selected · tap to follow melody':'Melody · tap to focus'}}</small></button><h3 v-else>No melody part</h3></div><div v-if="performanceRoll" class="performance-roll" :class="{'performance-roll-with-lyrics':Boolean(performanceVocalCue?.visible)}" role="group" :aria-label="`Piano roll for ${performanceDisplayedPart} around measure ${performanceBar+1}`"><div class="performance-roll-playhead" :style="{left:`${Math.max(0,Math.min(100,(performanceBeat-performanceRoll.first)/performanceRoll.length*100))}%`}"></div><span v-for="(slice,i) in performanceRoll.slices" :key="i" class="performance-roll-note" :class="{'performance-note-accent':slice.note.accent||slice.note.articulation==='marcato_staccato','performance-note-staccato':slice.note.articulation==='staccato'&&!slice.note.accent,'performance-note-expressive':Boolean(slice.note.gesture||slice.note.slideTo!==undefined),'performance-note-rhythm':Boolean(rhythmCue(slice.note)),'performance-note-continuation':slice.continued,'performance-note-tied':slice.continues}" :style="{left:`${(slice.start-performanceRoll.first)/performanceRoll.length*100}%`,width:`${slice.duration/performanceRoll.length*100}%`,bottom:`${(slice.note.pitch-performanceRoll.low)/(performanceRoll.high-performanceRoll.low+1)*100}%`}" :title="`MIDI ${slice.note.pitch} · beat ${slice.note.start+1} · duration ${slice.note.duration} · ${gestureText(slice.note)}${rhythmCue(slice.note)?' · '+rhythmCue(slice.note):''}`"><span v-if="!slice.continued&&noteAttackMark(slice.note)" class="performance-attack-mark">{{noteAttackMark(slice.note)}}</span><span v-if="!slice.continued&&rhythmCue(slice.note)" class="performance-rhythm-mark" aria-hidden="true">◆</span></span><svg v-if="performanceGesturePaths.length" class="performance-gesture-layer" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><polyline v-for="line in performanceGesturePaths" :key="line.id" :points="line.points" :class="['performance-gesture-path',{'secondary':line.partner,'latigo':line.kind==='latigo'}]"/></svg><div v-if="performanceVocalCue&&performanceVocalCue.visible" class="performance-lyrics-overlay">
  <PerformanceLyricLine :overlay="true" :notes="performanceVocalCue.notes" :line-starts="performanceVocalCue.lineStarts"
    :instrument="stageInstrumentName(rosterDisplayName(performanceVocalCue.instrument))"
    :beat="performanceBeat" :beats-per-measure="project.beats"
    :measure-count="project.bars.length" :chords="project.bars" :effective-bpm="effectivePlaybackBpm"
    :count="performanceVocalCue.count"/>
</div></div><p v-else class="muted">No instrument is assigned the melody role in this measure. Select a part below to view its notes.</p></div>

  <div v-if="performanceView==='notes'" class="performance-ensemble" aria-label="Instrument parts"><button type="button" class="performance-part" v-for="part in performanceParts" :key="part.inst" :class="{'performance-part-selected':performanceDisplayedPart===part.inst,'performance-part-focused':performanceFocus===part.inst}" :aria-pressed="performanceFocus===part.inst" @click="togglePerformanceFocus(part.inst)"><span class="performance-activity" :class="{'performance-activity-on':part.sounding}"></span><strong>{{stageInstrumentName(rosterDisplayName(part.inst))}}</strong><span class="performance-part-role">{{part.role}}</span><span class="instrument-skill-tag" :title="`Difficulty: ${instrumentDifficulty(part.inst)}`">{{instrumentSkillShort(part.inst)}}</span></button></div>
  <div v-if="performanceView==='ensemble'" class="performance-cue-grid performance-diagram-grid" aria-label="Instrument chord diagrams and role cues">
    <div v-for="part in performanceCueParts" :key="part.inst" class="performance-cue-card-wrap">
     <button class="performance-cue-panel performance-diagram-card" type="button"
      :class="{'performance-cue-playing':part.playingInMeasure,'performance-cue-rest':!part.playingInMeasure,'performance-cue-focus':performanceFocus===part.inst,'performance-cue-change':part.nextRole!==part.role,'performance-card-physical-keyboard':cardShowsDiagram(part.inst)&&part.inst.startsWith('Bandoneon')&&Boolean(physicalBandoneonLayoutForPart(project,part.inst))}"
      :style="{'--cue-beat-glow':performanceBeatGlow,'--cue-dynamic-alpha':stageDynamicAlpha(part.dynamics)}" :aria-label="`${part.display}, current role: ${part.role}. ${cardShowsDiagram(part.inst)?guitarStageDescription(part.guitarCue):'Role and dynamics'}. Tap to switch view`"
      :aria-pressed="!cardShowsDiagram(part.inst)" @click="flipPerformanceCard(part.inst)">
      <span class="performance-cue-identity">
        <strong :title="part.display">{{part.display}}</strong>
        <span class="performance-card-role" :title="`Current role: ${part.role}`">{{part.role}}</span>
        <span v-if="!part.playingInMeasure" class="performance-card-rest-cue">{{part.cueStatus==='NEXT BAR'?'↪':'–'}}</span>
      </span>
      <span v-if="!part.vocalRest&&cardShowsDiagram(part.inst)" class="performance-card-dynamic-rail" :aria-label="'Current dynamics '+part.dynamics+', next '+(part.hasNextMeasure?part.nextDynamics:'end of score')">
        <span class="performance-card-dynamic-now" :style="{'--dyn-alpha':stageDynamicAlpha(part.dynamics)}">Now <strong>{{part.dynamics}}</strong></span>
        <span class="performance-card-dynamic-next" :style="{'--dyn-alpha':stageDynamicAlpha(part.hasNextMeasure?part.nextDynamics:'—')}">Next <strong>{{part.hasNextMeasure?part.nextDynamics:'—'}}</strong></span>
      </span>
      <span v-if="part.vocalRest" class="stage-vocal-rest"><strong>{{part.vocalEntranceMeasure===null?'Finished':part.vocalEntranceMeasure-(performanceBar+1)}}</strong><span>{{part.vocalEntranceMeasure===null?'No further entrance':'Measures until entrance · M'+part.vocalEntranceMeasure}}</span></span>
      <GuitarFretboardView v-else-if="cardShowsDiagram(part.inst)&&part.guitarCue" :cue="part.guitarCue" :beats="project.beats" :live="playing&&!arrangementCountingIn"/>
      <PerformanceChordDiagram v-else-if="cardShowsDiagram(part.inst)" :instrument="part.inst" :chord="performanceHarmony.chord" :next-chord="performanceHarmony.nextChord" :current-beats="performanceChordBeats.current" :upcoming-beats="performanceChordBeats.next" :active-beat="Math.floor(performanceMeasureBeat)" :count-in-beat="arrangementCountingIn?focusPulseBeat:undefined" :physical-layout="physicalBandoneonLayoutForPart(project,part.inst)" :bellows-frame="performanceBellowsFrame(part.inst)" :bellows-opening="performanceBellowsOpening(part.inst)" :bellows-reference-direction="performanceBellowsReference(part.inst)" :layout-provisional="!physicalBandoneonLayoutForPart(project,part.inst)?.verified&&!customBandoneonLayoutForPart(project,part.inst)" :active-pitches="part.activePitches" :active-string-notes="part.activeStringNotes" :dim-unplayed-chord-tones="part.dimUnplayedChordTones" :violin-position="part.violinPosition" :position-guide="part.positionGuide" :measure-pitches="part.measurePitches" :register-pitches="part.registerPitches" :split-pitch="pianoSplit"/>
      <PerformanceRoleCues v-else :beat-glow="performanceBeatGlow" :role="part.role" :next-role="part.nextRole" :chord="performanceHarmony.chord" :next-chord="roleCueHarmony.chord" :next-chord-beat="roleCueHarmony.beat" :same-measure-chord="roleCueHarmony.sameBar"
        :articulation="part.articulation" :next-articulation="part.nextArticulation"
        :dynamics="part.dynamics" :next-dynamics="part.nextDynamics" :cue-status="part.cueStatus"
        :current-measure="performanceBar+1" :next-measure="part.hasNextMeasure?performanceBar+2:null"/>
      <span v-if="!cardShowsDiagram(part.inst)" class="performance-card-mode-hint">⇄</span>
    </button>
    <button type="button" class="performance-instrument-expand" :aria-label="'Expand '+part.display+' instrument'" :title="'Focus on '+part.display" @click="openPerformanceInstrument(part.inst,$event)"><AppIcon name="maximize"/></button>
    </div>
  </div>
  </div>

  <div v-if="performanceExpandedInstrument && performanceView==='ensemble'" class="instrument-focus-overlay"
    @keydown.esc.stop.prevent="closePerformanceInstrument" @keydown.tab="trapModalTab">
    <template v-for="part in performanceCueParts" :key="part.inst">
     <section v-if="part.inst===performanceExpandedInstrument" class="instrument-focus-panel" :class="{'is-learning':instrumentLearnMode,'is-bandoneon-keyboard':focusedPhysicalBandoneon}" role="dialog" aria-modal="true" :aria-label="'Focused '+part.display+' instrument'" :style="{'--cue-dynamic-alpha':stageDynamicAlpha(part.dynamics)}">
       <header class="instrument-focus-header">
         <div class="instrument-focus-title"><button class="focus-home-brand" type="button" @click="showHome" aria-label="Tango Arranger home" title="Tango Arranger home"><span class="focus-brand-label">Tango Arranger <small>{{appDisplayBuild}}</small></span><span class="home-brand-icon" aria-hidden="true"><AppIcon name="home"/></span></button><small class="focus-title-line"><span>{{instrumentLearnMode?'Practice':'Instrument focus'}} · {{project.title||'Untitled tango'}}</span></small><h2>{{part.display}} <span>{{part.role}}</span></h2></div>
         <div class="instrument-focus-toolbar">
           <div v-if="!instrumentLearnMode&&!performanceFreePlay" class="instrument-focus-mode-switch" role="group" :aria-label="part.display+' view'">
             <button type="button" :class="{selected:!focusShowsScore&&cardShowsDiagram(part.inst)}" :aria-pressed="!focusShowsScore&&cardShowsDiagram(part.inst)" @click="performanceScoreView='off';setPerformanceCardMode(part.inst,'diagram')">Diagram</button>
             <button type="button" :class="{selected:performanceScoreView==='score'}" :aria-pressed="performanceScoreView==='score'" @click="performanceScoreView='score'">Score</button>
             <button type="button" :class="{selected:performanceScoreView==='both'}" :aria-pressed="performanceScoreView==='both'" @click="performanceScoreView='both'">Both</button>
             <button type="button" :class="{selected:!focusShowsScore&&!cardShowsDiagram(part.inst)}" :aria-pressed="!focusShowsScore&&!cardShowsDiagram(part.inst)" @click="performanceScoreView='off';setPerformanceCardMode(part.inst,'cues')">Role &amp; cues</button>
           </div>
           <button v-if="!instrumentLearnMode&&freePlayFamily" type="button" class="secondary"
            :disabled="playing" :aria-pressed="performanceFreePlay" @click="togglePerformanceFreePlay">{{performanceFreePlay?'✓ Free Play':'Free Play'}}</button>
           <BandoneonViewOptions v-if="focusedPhysicalBandoneon"/>
           <button v-if="!instrumentLearnMode&&part.guitarCue&&performanceScoreView!=='score'&&(focusShowsScore||cardShowsDiagram(part.inst))"
             class="secondary instrument-focus-guitar-tab" type="button" :aria-pressed="performanceGuitarTab" @click="performanceGuitarTab=!performanceGuitarTab"
             title="Show fret numbers for the current and upcoming attacks">Tab</button>
           <div v-if="!instrumentLearnMode" class="instrument-focus-transport" role="group" aria-label="Arrangement playback">
             <button type="button" :class="['icon-action','transport-play',playing&&playbackOrigin==='beginning'?'play':'primary']" @click="play('beginning')" title="Play from beginning" aria-label="Play arrangement from beginning" :aria-pressed="playing&&playbackOrigin==='beginning'"><AppIcon name="play-from-start"/></button>
             <button type="button" :class="['icon-action','transport-play',playing&&playbackOrigin==='selected'?'play':'primary']" @click="playFocusedFromMeasure" :title="'Play from here · measure '+measureLabel(performanceBar)" :aria-label="'Play from here · measure '+measureLabel(performanceBar)" :aria-pressed="playing&&playbackOrigin==='selected'"><AppIcon name="play"/><span class="selected-play-measure">{{measureLabel(performanceBar)}}</span></button>
             <button type="button" class="secondary icon-action transport-stop" :disabled="!playing" @click="stopPlayback" title="Stop playback" aria-label="Stop arrangement playback"><AppIcon name="square"/></button>
           </div>
           <div class="playback-speed-actions">
           <details class="topbar-menu playback-speed-menu instrument-focus-speed-menu" @toggle="onTopbarMenuToggle" @keydown.esc.stop.prevent="closeTopbarMenuFromKey($event)">
              <summary class="playback-speed-summary" :aria-label="'Playback speed '+rehearsalSpeed+' times; choose rehearsal tempo'">{{rehearsalSpeed}}× <AppIcon name="chevron-down"/></summary>
              <div class="topbar-menu-panel playback-speed-options" @click="closeTopbarMenuOnAction($event)">
                <strong class="files-group-title">Rehearsal speed</strong>
                <span class="playback-speed-tempo">Written {{project.bpm}} BPM · Playback {{Math.round(effectivePlaybackBpm)}} BPM</span>
                <div class="playback-speed-list">
                  <button v-for="speed in REHEARSAL_SPEEDS" :key="speed" type="button" :class="{'selected':rehearsalSpeed===speed}" :aria-pressed="rehearsalSpeed===speed" @click="setRehearsalSpeed(speed)">
                    <span><strong>{{Math.round(speed*100)}}%</strong><small>{{speed}}× tempo</small></span>
                    <span class="playback-speed-bpm">{{Math.round(project.bpm*speed)}} BPM <b v-if="rehearsalSpeed===speed" aria-label="Selected">✓</b></span>
                  </button>
                </div>
                <label class="playback-speed-note"><input type="checkbox" v-model="arrangementCountIn"/> One-measure count-in</label>
                <span class="playback-speed-note">Rehearsal only · the written BPM is unchanged.</span>
              </div>
            </details>
            <button type="button" class="secondary performance-editor-button" title="Return to editor" aria-label="Return to editor" @click="performanceMode=false"><AppIcon name="arrow-left"/></button>
           </div>
           <button v-if="instrumentLearnMode" type="button" class="secondary icon-action" :aria-pressed="performanceFullscreenActive||performanceStageCompact" :aria-label="performanceFullscreenActive||performanceStageCompact?'Exit full screen':'Enter full screen'" :title="performanceFullscreenActive||performanceStageCompact?'Exit full screen':'Enter full screen'" @click="togglePerformanceFullscreen"><AppIcon :name="performanceFullscreenActive||performanceStageCompact?'minimize':'maximize'"/></button>
           
           <button v-if="!instrumentLearnMode" type="button" class="secondary instrument-focus-learn" aria-label="Learn this instrument's notes" title="Enter Learn mode for this instrument" @click="enterInstrumentLearn"><AppIcon name="graduation-cap"/></button>
           <button v-else type="button" class="secondary instrument-focus-learn" aria-label="Return to performance instrument view" title="Return to performance instrument view" @click="exitInstrumentLearn"><AppIcon name="presentation"/><span class="focus-button-label">Performance</span></button>
           <button type="button" class="secondary instrument-focus-close" aria-label="Close instrument focus" title="Return to ensemble" @click="closePerformanceInstrument"><AppIcon name="minimize"/><span>Close</span></button>
         </div>
         <div v-show="instrumentLearnMode" id="practice-learn-controls" class="instrument-focus-learn-controls"></div>
         <div v-show="instrumentLearnMode" id="practice-learn-tuner" class="instrument-focus-learn-tuner"></div>
         <div v-show="instrumentLearnMode" id="practice-recording-beat" class="instrument-focus-recording-beat"></div>
       </header>
       <div v-if="!instrumentLearnMode" class="instrument-focus-status" aria-live="off">
         <span>Measure <strong>{{measureLabel(performanceBar)}}</strong> / {{project.bars.length-(pickupBeats?1:0)}}</span>
         <span>{{Math.round(effectivePlaybackBpm)}} BPM · {{rehearsalSpeed}}×</span>
         <span v-if="!part.vocalRest&&(focusShowsScore||cardShowsDiagram(part.inst))" class="instrument-focus-dynamics-inline" :aria-label="'Dynamics now '+part.dynamics+(part.hasNextMeasure&&part.nextDynamics!==part.dynamics?', next '+part.nextDynamics:'')">
           <span class="instrument-focus-dynamic-chip" :style="{'--dyn-alpha':stageDynamicAlpha(part.dynamics)}">Dynamic <strong>{{part.dynamics}}</strong></span>
           <span v-if="part.hasNextMeasure&&part.nextDynamics!==part.dynamics" class="instrument-focus-dynamic-chip" :style="{'--dyn-alpha':stageDynamicAlpha(part.nextDynamics)}">→ <strong>{{part.nextDynamics}}</strong></span>
         </span>
         <div class="instrument-focus-monitor" role="group" :aria-label="'Playback monitoring for '+part.display">
           <button type="button" :class="{selected:focusMonitorMode==='solo'}" :aria-pressed="focusMonitorMode==='solo'" :aria-label="'Hear only '+part.display" :title="'Solo '+part.display" @click="setFocusMonitorMode('solo')"><AppIcon name="headphones"/><span>Solo</span></button>
           <button type="button" :class="{selected:focusMonitorMode==='mute'}" :aria-pressed="focusMonitorMode==='mute'" :aria-label="'Mute '+part.display+' and hear other instruments'" :title="'Mute '+part.display" @click="setFocusMonitorMode('mute')"><AppIcon name="volume-x"/><span>Mute</span></button>
         </div>
       </div>
       <div v-if="!instrumentLearnMode&&!focusedPhysicalBandoneon" class="instrument-focus-pulse" :class="{'is-count-in':arrangementCountingIn}" :style="{'--focus-pulse-glow':focusPulseGlow}">
         <div class="instrument-focus-pulse-label">
           <small v-if="arrangementCountingIn" role="status">Count-in · starting at M{{measureLabel(performanceBar)}}</small>
           <small v-else>Beat · {{stagePlaybackBpm}} BPM</small>
           <strong>{{focusPulseBeat}} / {{project.beats}}</strong>
         </div>
         <div class="instrument-focus-pulse-beats" aria-label="Beat pulse">
           <span v-for="beat in project.beats" :key="beat" :class="{'is-current':beat===focusPulseBeat,'is-downbeat':beat===1}">{{beat}}</span>
         </div>
         <div class="instrument-focus-harmony"><small>Current chord</small><strong>{{performanceHarmony.chord||'–'}}</strong><span v-if="roleCueHarmony.chord&&roleCueHarmony.chord!=='—'">Next {{roleCueHarmony.chord}}</span></div>
       </div>
       <div class="instrument-focus-content" :class="{'instrument-focus-learn-content':instrumentLearnMode,'instrument-focus-score-content':!instrumentLearnMode&&focusShowsScore}">
         <InstrumentLearnView v-if="instrumentLearnMode" :instrument="part.inst" :notes="practiceScore[part.inst]??[]" :backing-score="practiceScore" :project="project" :audio-engine="audioEngine" :resolve-technique="(note)=>resolveStringTechnique(part.inst,note.technique,violinTechnique(part.inst,Math.floor(note.start/project.beats)),Boolean(note.stringGlissando||note.bowedTremolo||note.gesture||note.slideTo!==undefined||note.approachSlideFrom!==undefined||note.vibrato))" :song-title="project.title" :beats-per-measure="project.beats" :total-measures="project.bars.length" :initial-measure="resumedPracticeMeasure??performanceBar+1" :initial-practice-range="resumedPracticeRange" :initial-practice-measure="resumedPracticeMeasure" :measures="project.bars" :reference-hz="tuningReferenceFor(project,part.inst)" :concert-transpose="project.transposeSemitones??0" :bpm="effectivePlaybackBpm" :display="practiceDisplay" :grand-staff="partUsesGrandStaff(project,part.inst,score[part.inst]??[])" :staff-split="pianoSplit" @update:display="practiceDisplay=$event;rememberActivity()" @update:context="rememberPracticeContext" @exit="exitInstrumentLearn">
           <template #score="{from,to,measure,expected,completed,playing,feedbackProgress,feedbackState,setRange}">
             <ScorePreview :project="project" :score="practiceScore" :instrument="part.inst" :from-measure="from" :to-measure="to" :active-measure="measure" :selected-note="expected" :completed-notes="completed" :playing-notes="playing" :feedback-progress="feedbackProgress" :feedback-state="feedbackState" expanded follow-measure :interactive="false" @range="setRange" @edit-range="(first,last)=>editScoreRange(part.inst,first,last,[from,to],measure)" />
           </template>
           <template #diagram="{targetPitch,currentBeat,showTargetLabel,feedbackProgress,feedbackState,measurePitches,bassGuide,violinGuide,shiftDuration,bandoneonHands,bandoneonTargetHand}"><PerformanceChordDiagram focus learn :show-target-label="showTargetLabel" :target-pitch="targetPitch" :feedback-progress="feedbackProgress" :feedback-state="feedbackState" :instrument="part.inst" :chord="performanceHarmony.chord" :next-chord="performanceHarmony.nextChord" :current-beats="performanceChordBeats.current" :upcoming-beats="performanceChordBeats.next" :active-beat="currentBeat" :active-pitches="[]" :dim-unplayed-chord-tones="false" :measure-pitches="measurePitches" :split-pitch="pianoSplit" :violin-position="violinGuide" :position-guide="bassGuide" :shift-duration="shiftDuration" :bandoneon-hands="bandoneonHands" :bandoneon-target-hand="bandoneonTargetHand"/></template>
         </InstrumentLearnView>
         <section v-else-if="performanceFreePlay&&freePlayFamily" class="instrument-free-play" aria-label="Instrument Free Play">
          <p class="hint">Play this instrument without changing your arrangement. Arrangement playback leaves Free Play.</p>
          <SmartPlayPanel v-if="freePlayFamily!=='Guitar'&&freePlayFamily!=='Bandoneon'&&freePlayFamily!=='BowedStrings'&&freePlayFamily!=='Melodic'" :project="project" :instrument="part.inst" :bar="performanceBar" :beat="Math.max(0,Math.min(project.beats-.001,performanceMeasureBeat-1))"
           context="free" v-model:open="smartFreeOpen" v-model:settings="smartFreeSettings" v-model:direction="smartFreeDirection"
           @play="(pad,level)=>playSmartPad(part.inst,pad,level,'free')"/>
          <PlayableInstrumentSurface v-if="freePlayFamily!=='Pads'" :key="part.inst" mode="free" :family="freePlayFamily" :instrument="part.inst"
           :layout="authoritativeBandoneonLayoutForPart(project,part.inst)??undefined" :range="instrumentRange(part.inst,project)" :transpose="project.transposeSemitones??0"
           :reference-hz="tuningReferenceFor(project,part.inst)" :gain-db="instrumentGainDb(part.inst)-4" :audio-engine="audioEngine"
           :harmony="performanceFreePlayHarmony" :chords="performanceGuitarPalette" :project-tempo="effectivePlaybackBpm" :bandoneon-chords="performanceBandoneonChords" :current-bandoneon-chord="performanceBandoneonChord" :bowed-chords="performanceBowedChords" :current-bowed-chord="performanceBowedChord" :section-key="sectionKey(project,project.bars[performanceBar]?.section??'A')"/>
         </section>
         <template v-else>
         <div v-if="part.vocalRest" class="stage-vocal-rest is-focused"><strong>{{part.vocalEntranceMeasure===null?'Finished':part.vocalEntranceMeasure-(performanceBar+1)}}</strong><span>{{part.vocalEntranceMeasure===null?'No further entrance':'Measures until entrance · M'+part.vocalEntranceMeasure}}</span></div>
         <ScorePreview v-else-if="focusShowsScore" :project="project" :score="score" :instrument="part.inst"
           :from-measure="focusScoreRange?.[0]??performanceScoreFrom" :to-measure="focusScoreRange?.[1]??performanceScoreTo"
           :active-measure="performanceBar+1" :playing-notes="performanceScorePlayingNotes" expanded follow-measure :interactive="false" @range="selectFocusScoreRange" @edit-range="(first,last)=>editScoreRange(part.inst,first,last)" />
         <PianoFocusView v-if="!part.vocalRest && performanceScoreView!=='score' && part.inst==='Piano' && (focusShowsScore||cardShowsDiagram(part.inst))"
           :active-pitches="part.activePitches" :active-string-notes="part.activeStringNotes" :measure-pitches="part.measurePitches" :range-pitches="part.registerPitches"
           :chord="performanceHarmony.chord" :split-pitch="pianoSplit" @switch-mode="performanceScoreView==='both'?performanceScoreView='score':flipPerformanceCard(part.inst)"/>
         <GuitarFretboardView v-else-if="part.guitarCue&&performanceScoreView==='off'&&cardShowsDiagram(part.inst)"
           :cue="part.guitarCue" :beats="project.beats" :live="playing&&!arrangementCountingIn" :tab="performanceGuitarTab" focused/>
         <button v-else-if="!part.vocalRest&&performanceScoreView==='off'&&cardShowsDiagram(part.inst)" type="button" class="instrument-focus-switch-area" @click="flipPerformanceCard(part.inst)"
           :aria-label="'Show role and dynamics for '+part.display" title="Tap to show role and dynamics">
           <PerformanceChordDiagram :focus="true" :instrument="part.inst" :chord="performanceHarmony.chord" :next-chord="performanceHarmony.nextChord"
             :current-beats="performanceChordBeats.current" :upcoming-beats="performanceChordBeats.next" :active-beat="Math.floor(performanceMeasureBeat)" :count-in-beat="arrangementCountingIn?focusPulseBeat:undefined"
             :physical-layout="physicalBandoneonLayoutForPart(project,part.inst)" :bellows-frame="performanceBellowsFrame(part.inst)" :bellows-opening="performanceBellowsOpening(part.inst)" :bellows-reference-direction="performanceBellowsReference(part.inst)" :layout-provisional="!physicalBandoneonLayoutForPart(project,part.inst)?.verified&&!customBandoneonLayoutForPart(project,part.inst)" :active-pitches="part.activePitches" :active-string-notes="part.activeStringNotes" :dim-unplayed-chord-tones="part.dimUnplayedChordTones" :violin-position="part.violinPosition" :position-guide="part.positionGuide"/>
         </button>
         <div v-else-if="!part.vocalRest&&performanceScoreView==='both'" class="instrument-focus-score-diagram">
           <GuitarFretboardView v-if="part.guitarCue" :cue="part.guitarCue" :beats="project.beats" :live="playing&&!arrangementCountingIn" :tab="performanceGuitarTab" focused/>
           <PerformanceChordDiagram v-else :focus="true" :instrument="part.inst" :chord="performanceHarmony.chord" :next-chord="performanceHarmony.nextChord"
             :current-beats="performanceChordBeats.current" :upcoming-beats="performanceChordBeats.next" :active-beat="Math.floor(performanceMeasureBeat)" :count-in-beat="arrangementCountingIn?focusPulseBeat:undefined"
             :physical-layout="physicalBandoneonLayoutForPart(project,part.inst)" :bellows-frame="performanceBellowsFrame(part.inst)" :bellows-opening="performanceBellowsOpening(part.inst)" :bellows-reference-direction="performanceBellowsReference(part.inst)" :layout-provisional="!physicalBandoneonLayoutForPart(project,part.inst)?.verified&&!customBandoneonLayoutForPart(project,part.inst)" :active-pitches="part.activePitches" :active-string-notes="part.activeStringNotes" :dim-unplayed-chord-tones="part.dimUnplayedChordTones" :violin-position="part.violinPosition" :position-guide="part.positionGuide"/>
         </div>
         <button v-else-if="!part.vocalRest&&!focusShowsScore" type="button" class="instrument-focus-switch-area instrument-focus-role-switch" @click="flipPerformanceCard(part.inst)"
           :aria-label="'Show diagram for '+part.display" title="Tap to show diagram">
           <PerformanceRoleCues :focus="true" :beat-glow="performanceBeatGlow" :role="part.role" :next-role="part.nextRole" :chord="performanceHarmony.chord" :next-chord="roleCueHarmony.chord" :next-chord-beat="roleCueHarmony.beat" :same-measure-chord="roleCueHarmony.sameBar"
             :articulation="part.articulation" :next-articulation="part.nextArticulation"
             :dynamics="part.dynamics" :next-dynamics="part.nextDynamics" :cue-status="part.cueStatus"
             :current-measure="performanceBar+1" :next-measure="part.hasNextMeasure?performanceBar+2:null"/>
         </button>
         </template>
       </div>
       <p v-if="!instrumentLearnMode&&!focusedPhysicalBandoneon" class="instrument-focus-hint" v-show="!focusShowsScore">{{part.guitarCue?'Guitar shapes follow the arranged notes, not the lead-sheet chord. Use Role & cues to change views.':'Tap the large view to switch diagram and cues. Violin and bass positions and fingering numbers are schematic suggestions.'}}</p>
     </section>
    </template>
  </div>
 </section>
<div v-else class="layout"><main :class="{'note-workspace-main':active==='notes'}"><div v-if="newSongOpen" class="editor" role="region" aria-label="Create new song">
  <div class="section-heading"><h2>New song · choose a starting point</h2><button type="button" class="secondary" @click="newSongOpen=false">Cancel</button></div>
  <div class="new-song-start-choices" role="group" aria-label="New song starting method">
    <button type="button" :class="newSongStart==='blank'?'primary':'secondary'" :aria-pressed="newSongStart==='blank'" @click="newSongStart='blank'">Start from scratch</button>
    <button type="button" :class="newSongStart==='lead'?'primary':'secondary'" :aria-pressed="newSongStart==='lead'" @click="newSongStart='lead'">Paste a leadsheet</button>
    <button type="button" :class="newSongStart==='score'?'primary':'secondary'" :aria-pressed="newSongStart==='score'" @click="newSongStart='score'">Import MusicXML / MIDI</button>
    <button type="button" :class="newSongStart==='complete'?'primary':'secondary'" :aria-pressed="newSongStart==='complete'" @click="newSongStart='complete'">Import complete score</button>
    <button type="button" :class="newSongStart==='ensemble'?'primary':'secondary'" :aria-pressed="newSongStart==='ensemble'" @click="newSongStart='ensemble'">Import multiple instrument files</button>
  </div>
  <p class="muted" v-if="newSongStart==='blank'">Start with an empty lead sheet: no demo melody, chord symbols or generated accompaniment. Set the sections and measure counts before creating the song.</p>
  <p class="muted" v-else-if="newSongStart==='lead'">Paste chord-over-lyrics or inline [D]chords. Section headings such as [Verse] or [Chorus] create editable section starts. One lyric line initially occupies one provisional measure; adjust boundaries before or after creation.</p>
  <p class="muted" v-else-if="newSongStart==='complete'">Import all MusicXML parts into a new independent roster, listen to individual parts and review section boundaries before creating the song.</p>
  <p class="muted" v-else-if="newSongStart==='ensemble'">Select separate instrument files for the same song, assign parts and review alignment before creating a new song. Your current song stays unchanged.</p>
  <p class="muted" v-else>Choose a MusicXML or MIDI score. Both use the same measure-aware review for notes, transposition, protected edits and optional chord suggestions. MIDI does not reliably encode lyrics or explicit chords.</p>
  <div v-if="newSongStart==='blank'">
  <div class="two"><label>Song title<input v-model="newSongTitle" placeholder="Untitled Tango"/></label><label>Number of sections (A, B, C…)<input v-model.number="newSongSections" type="number" min="1" max="26"/></label></div>
  <div class="new-song-section-heading"><strong>Measures in each section</strong><span>{{newSongTotal}} measures total · {{newSongLengths.length}} sections · max 512 measures</span></div>
  <div class="new-song-section-grid"><label v-for="(length,i) in newSongLengths" :key="i">Section {{sectionLetter(i)}}<input v-model.number="newSongLengths[i]" type="number" min="1" max="128" :aria-label="`Measures in section ${sectionLetter(i)}`"/></label></div>
  <div class="new-song-bulk"><label>Set every section to<input v-model.number="newSongUniformLength" type="number" min="1" max="128"/></label><button type="button" class="secondary" @click="setAllNewSongLengths">Apply to all sections</button></div>
  <p v-if="newSongTotal>512" class="new-song-error" role="alert">The song exceeds the 512-measure limit. Reduce one or more section lengths.</p>
  <div class="two"><label>Time signature<select v-model.number="newSongBeats"><option :value="4">4/4 — Tango</option><option :value="3">3/4 — Vals</option><option :value="2">2/4 — Milonga / historical notation</option></select></label><label>Tempo (quarter notes/min)<input v-model.number="newSongBpm" type="number" min="40" max="240"/></label></div>
  <div class="overview-actions"><button type="button" class="primary" @click="createBlankSong">Create blank song</button><button type="button" class="secondary" @click="newSongOpen=false">Keep current project</button></div>
  <p class="hint">Your current song stays in the local library. A new, independently autosaved song is created even if its title is still Untitled Tango.</p>
  </div>
  <div v-else-if="newSongStart==='ensemble'" class="new-song-ensemble-import">
   <div class="two"><label>Song title<input v-model="newSongTitle" :disabled="newEnsembleBusy"/></label><label>Tempo (BPM)<input v-model.number="newSongBpm" type="number" min="40" max="240" :disabled="newEnsembleBusy"/></label></div>
   <label class="file-picker">Choose multiple MusicXML / MIDI instrument files<input type="file" multiple accept=".xml,.musicxml,.mid,.midi" :disabled="newEnsembleBusy" @change="previewNewEnsemble"/></label>
   <p v-if="newEnsembleBusy" role="status">Working…</p>
   <p v-if="newEnsembleError" role="alert">{{newEnsembleError}}</p>
   <EnsembleImportReview v-if="newEnsembleDraft" :project="newEnsembleDraft" :files="newEnsembleFiles" :busy="newEnsembleBusy" apply-label="Create song from ensemble" @apply="createSongFromEnsemble" @cancel="resetNewEnsemble"/>
   <p class="hint">The reference score determines the number of measures. The destination instruments come from your default ensemble roster. Nothing is saved until you create the song.</p>
  </div>
  <div v-else-if="newSongStart==='complete'">
   <label>Tempo (BPM) <input v-model.number="newSongBpm" type="number" min="40" max="240"/></label>
   <label class="file-picker">Choose complete MusicXML (.xml or .musicxml)<input type="file" accept=".xml,.musicxml" @change="previewCompleteScore"/></label>
   <CompleteScoreImportReview v-if="completeScorePreview" :parsed="completeScorePreview" :source-name="completeScoreSource" @create="createCompleteScore" @cancel="completeScorePreview=null"/>
   <p v-if="message.startsWith('Cannot preview complete score')||message.startsWith('Complete-score import failed')" role="alert">{{message}}</p>
  </div>
  <div v-else-if="newSongStart==='lead'" class="new-song-lead-import">
    <div class="two"><label>Song title<input v-model="newSongTitle"/></label><label>Time signature<select v-model.number="newSongBeats"><option :value="4">4/4</option><option :value="3">3/4</option><option :value="2">2/4</option></select></label></div>
    <label>Tempo (BPM)<input v-model.number="newSongBpm" type="number" min="40" max="240"/></label>
    <label>Measure allocation
      <select v-model.number="newLeadMeasuresPerLine">
        <option :value="0">Automatic · analyse chords and phrases</option>
        <option v-for="n in 32" :key="n" :value="n">{{n}} measures per lyric line</option>
      </select>
    </label>
    <label>Paste your lyrics and chord sheet<textarea v-model="newLeadSheetText" rows="12" spellcheck="false" placeholder="[Verse 1]&#10;D            A7&#10;Donde el río se queda&#10;[Chorus]&#10;[Em]Y la luna se va"></textarea></label>
    <p class="hint">Wrapped chord-and-lyric rows are grouped into phrases when their text clearly continues; use the phrase boundary controls to split them. A chord-only row ending in x3 repeats the chords three times, one measure per chord unless barlines group the chords. Add a singer after a heading as [Verse 1][Name]. Pipes are optional hints: | suggests a note/event split, || suggests a measure boundary, and ||| suggests a musical phrase ending. Ordinary line breaks may be formatting. Page 1/5-style markers are removed; wrapped lyric text is joined when identifiable. Estimates remain editable for the song, each section and each lyric line.</p>
    <p v-if="newLeadSheetPreviewError" role="alert">{{newLeadSheetPreviewError}}</p>
    <div v-if="newLeadSheetPreview" class="new-lead-section-review">
      <strong>{{newLeadSheetPreview.bars.length}} detected measures · {{newLeadSheetPreview.sections.length}} sections</strong>
      <div v-for="(section,i) in newLeadSheetPreview.sections" :key="i" class="new-lead-section-fields">
        <strong>{{section.title}}<template v-if="section.singer"> · {{section.singer}}</template></strong>
        <label>Measures per line
          <select :value="newLeadSectionMeasuresPerLine[i]??0" @change="newLeadSectionMeasuresPerLine[i]=Number(($event.target as HTMLSelectElement).value)">
            <option :value="0">Inherit ({{newLeadMeasuresPerLine===0?'automatic':newLeadMeasuresPerLine}})</option>
            <option v-for="n in 32" :key="n" :value="n">{{n}}</option>
          </select>
        </label>
        <label>Starts at measure
          <input type="number" :min="i===0?1:(newLeadSectionStarts[i-1]??0)+2" :max="i===newLeadSheetPreview.sections.length-1?newLeadSheetPreview.bars.length:(newLeadSectionStarts[i+1]??newLeadSheetPreview.bars.length)-1" :disabled="i===0" :value="newLeadSectionStarts[i]+1" @change="newLeadSectionStarts[i]=Number(($event.target as HTMLInputElement).value)-1"/>
        </label>
        <span class="hint">{{section.measures}} measures</span>
      </div>
      <p class="hint" v-if="newLeadSections.length">Section sizes: {{newLeadSections.map(s=>s.measures).join(' / ')}} measures</p>
      <div class="new-lead-line-review" aria-label="Estimated measures per source line">
        <div v-for="line in newLeadSheetPreview.lines" :key="line.sourceLine" class="new-lead-line-row">
          <div class="new-lead-line-text"><strong>Measure {{line.start+1}}–{{line.start+line.measures}}</strong>
            <span>{{line.text}}</span><small>{{line.reason}}</small></div>
          <label v-for="sourceLine in line.joinedSourceLines" :key="'join-'+sourceLine">Phrase boundary before source line {{sourceLine+1}}
            <select :value="newLeadPhraseJoins[sourceLine]===false?'split':'join'" @change="newLeadPhraseJoins[sourceLine]=($event.target as HTMLSelectElement).value==='join'">
              <option value="join">Keep joined</option><option value="split">Split phrase</option>
            </select>
          </label>
          <label>Measures
            <select :disabled="line.fixedMeasures" :value="newLeadLineMeasures[line.sourceLine]??0" @change="newLeadLineMeasures[line.sourceLine]=Number(($event.target as HTMLSelectElement).value)">
              <option :value="0">Inherit / estimate ({{line.measures}})</option>
              <option v-for="n in 32" :key="n" :value="n">{{n}}</option>
            </select>
          </label>
        </div>
      </div>
      <p class="hint" v-for="(warning,i) in newLeadSheetPreview.warnings" :key="i">{{warning}}</p>
      <pre class="new-lead-import-preview">{{newLeadSheetPreview.bars.slice(0,16).map(b=>b.original).join('\n')}}</pre>
    </div>
    <p v-if="newLeadSheetError" role="alert">{{newLeadSheetError}}</p>
    <div class="overview-actions"><button type="button" class="primary" :disabled="!newLeadSheetPreview||!newLeadSections.length" @click="createSongFromLeadSheet">Create song from leadsheet</button><button type="button" class="secondary" @click="newSongOpen=false">Cancel</button></div>
  </div>
  <div v-else class="new-song-xml-import">
    <label>Song title<input v-model="newSongTitle"/></label>
    <label class="file-picker">Select MusicXML or MIDI (.xml, .musicxml, .mid, .midi)<input type="file" accept=".xml,.musicxml,.mid,.midi" @change="createSongFromScore"/></label>
    <p class="hint">The source will be reviewed before it changes the newly created song. Your current arrangement remains in your local library.</p>
  </div>
</div>
<template v-if="!homeOpen">
<nav class="tabs workspace-menu" aria-label="Main work areas" ref="workspaceMenu"><button :class="{active:active==='structure'}" @click="active='structure'">Song</button><button :class="{active:active==='lead'}" @click="active='lead'">Lead sheet</button><button :class="{active:active==='arrange'}" @click="active==='rhythm'?returnArrangementRhythm():active='arrange'">Arrangement</button><button :class="{active:active==='notes'}" @click="active='notes'">Note editor</button><button :class="{active:active==='rhythm'}" @click="active='rhythm'">Rhythm designer</button><button :class="{active:active==='about'}" @click="active='about'">About &amp; releases</button></nav>
<Teleport to="body">
  <div v-if="pendingKeyChange" class="key-change-backdrop" @click.self="cancelSectionKeyChange" @keydown.esc.prevent="cancelSectionKeyChange">
    <form class="editor key-change-dialog" role="dialog" aria-modal="true" aria-labelledby="key-change-title" aria-describedby="key-change-description" @submit.prevent="applySectionKeyChange">
      <div class="key-change-content">
        <h2 id="key-change-title">Change section {{pendingKeyChange.section}}: {{pendingKeyChange.from}} → {{pendingKeyChange.to}}</h2>
        <p id="key-change-description">Choose what to transpose. The new key will not be saved until you press <strong>Apply key change</strong>. Chord qualities and inversions are preserved; major/minor changes do not automatically reharmonize.</p>
        <fieldset class="key-change-options">
          <legend>What should change?</legend>
          <label class="key-change-choice" :class="{'is-selected':keyChangeMode==='chords'}">
            <input v-model="keyChangeMode" type="radio" name="section-key-mode" value="chords" />
            <span><strong>Transpose section chords</strong><small>Recommended · keep lead melody and protected notes unchanged</small></span>
          </label>
          <label class="key-change-choice" :class="{'is-selected':keyChangeMode==='chords-and-melody'}">
            <input v-model="keyChangeMode" type="radio" name="section-key-mode" value="chords-and-melody" />
            <span><strong>Transpose chords + melody</strong><small>Also transpose the lead melody and protected instrument notes</small></span>
          </label>
          <label class="key-change-choice" :class="{'is-selected':keyChangeMode==='signature'}">
            <input v-model="keyChangeMode" type="radio" name="section-key-mode" value="signature" />
            <span><strong>Key signature only</strong><small>Keep chords and all note pitches unchanged</small></span>
          </label>
        </fieldset>
        <label class="key-change-choice" v-if="keyChangeMode==='chords-and-melody'"><input type="checkbox" v-model="keyChangeAdaptProtected"/> Adapt protected instrument notes by playable octaves when necessary</label>
        <label class="key-change-choice"><input type="checkbox" v-model="keyChangeMatchingSections"/> Apply to all sections currently in {{pendingKeyChange.from}} ({{sections.filter(sec=>keyForSection(sec)===pendingKeyChange?.from).length}} sections)</label>
        <p class="hint">For a whole-arrangement playable-range analysis, use the Transpose &amp; Adapt subtab. Section-only changes retain the existing section transposition behavior.</p>
        <p v-if="keyChangeError" class="key-change-error" role="alert">Unable to apply: {{keyChangeError}}. You can choose another option or cancel.</p>
      </div>
      <div class="key-change-actions">
        <button type="button" class="secondary" @click="cancelSectionKeyChange">Cancel</button>
        <button type="button" class="secondary" @click="reviewKeyChangeInTranspose">Review in Transpose &amp; Adapt (whole song)</button>
        <button type="submit" class="primary key-change-confirm">Apply key change</button>
      </div>
    </form>
  </div>
</Teleport>
<div v-if="chordEditorOpen && active!=='about'" class="editor chord-editor" role="region" aria-label="Measure harmony editor">
  <div class="section-heading"><h2>Harmony · measure {{selectedBar+1}}</h2><button class="secondary" type="button" @click="chordEditorOpen=false">Close</button></div>
  <p class="muted">Chords belong to the measure and apply to all instruments. Leave the field empty to clear the harmony. Commas divide the measure into slots: in 4/4, <code>D,G</code> changes to G on beat 3; <code>D,D,D,G</code> changes on beat 4. Repeated symbols hold the chord.</p>
  <div class="two"><label>Chord sequence<input v-model="chordDraft" spellcheck="false" @keydown.enter.prevent="applyChordEditor" placeholder="D,D,D,G"/></label><label>Beat-by-beat preview<div class="chord-beat-preview">{{chordBeatLabels(chordDraft)}}</div></label></div>
  <div class="overview-actions"><button class="primary" @click="applyChordEditor">Apply harmony</button><button class="secondary" @click="chordEditorOpen=false">Cancel</button></div>
</div>

 

<!-- A compact taskbar tool; only the dialog consumes space, never the leadsheet itself. -->
<div v-if="measureSelectionPicking&&['lead','arrange','rhythm','notes'].includes(active)" class="measure-range-pick-banner" role="status">
 <AppIcon name="copy"/><span>Choose a first measure, then the last. iPad: hold the first measure and tap the last.</span>
 <button type="button" class="secondary" @click="measureSelectionPicking=false;measurePanelOpen=true;measureEditOpen=true">Return to measure tools</button>
</div>
<Teleport to="body">
<div v-if="measurePanelOpen&&['lead','arrange','rhythm','notes'].includes(active)" class="measure-tools-backdrop" @click.self="toggleMeasureEditTools">
 <section class="measure-tools-dialog measure-edit-shell" role="dialog" aria-modal="true" aria-labelledby="measure-tools-title" @keydown.esc.stop.prevent="toggleMeasureEditTools" @keydown.tab="trapModalTab">
  <header class="measure-tools-heading">
   <div><h2 id="measure-tools-title" tabindex="-1">Measure tools</h2><p>Copy, paste, move, or edit selected measures</p></div>
   <button type="button" class="secondary icon-action" title="Close measure tools" aria-label="Close measure tools" @click="toggleMeasureEditTools"><AppIcon name="x"/></button>
  </header>
  <div class="measure-edit-body">
   <section class="measure-tools-step" aria-label="Select source measures">
    <div class="measure-tools-step-title"><strong>1 · Select source</strong><button type="button" class="secondary" @click="armMeasureSelection"><AppIcon name="mouse-pointer-2"/> Pick from score</button></div>
    <div class="measure-edit-grid">
     <label>From<input type="number" min="1" :max="project.bars.length" v-model.number="measureFrom" @change="prepareMeasureInputs"/></label>
     <SectionRangePicker :measures="project.bars" :from="measureFrom"  @select="(_start,_end,index)=>selectMeasureEditSection(index)"/><label>To<input type="number" min="1" :max="project.bars.length" v-model.number="measureTo" @change="prepareMeasureInputs"/></label>
     
     <label>Instruments<select v-model="measureCopyScope" @change="resetMeasureEditPreview"><option value="instrument">One instrument</option><option value="all">All instruments</option></select></label>
     <label v-if="measureCopyScope==='instrument'">Part<select v-model="measureCopyInstrument" @change="resetMeasureEditPreview"><option v-for="inst in activeRoster" :key="inst" :value="inst">{{rosterDisplayName(inst)}}</option></select></label>
     <label>Content preset<select :value="''" @change="chooseMeasureFields(($event.target as HTMLSelectElement).value as 'all'|'instrument'|'harmony'|'custom');($event.target as HTMLSelectElement).value=''"><option disabled value="">Select content…</option><option value="all">Everything</option><option value="instrument">Instrument notes and lyrics</option><option value="harmony">Chords and lead melody</option></select></label>
    </div>
    <div class="measure-edit-fields" role="group" aria-label="Content to copy, move, or clear">
     <label v-for="field in measureEditableFields" :key="field"><input type="checkbox" :disabled="field==='lyrics'&&!measureCopyFields.notes&&!measureCopyFields.melody" :checked="measureCopyFields[field]" @change="setCopyField(field,($event.target as HTMLInputElement).checked)"/>{{measureFieldLabels[field]}}</label>
    </div>
    <div class="measure-edit-actions">
     <button type="button" class="primary" @click="copySelectedMeasures"><AppIcon name="copy"/> Copy selected</button>
     <span class="measure-tools-inline-hint">Copy stores the selection. It does not change the song or destination.</span>
    </div>
   <div v-if="measureFeedback?.context==='source'" class="measure-tools-feedback" :class="'measure-tools-feedback-'+measureFeedback.kind" :role="measureFeedback.kind==='error'?'alert':'status'" aria-live="polite">
    <AppIcon :name="measureFeedback.kind==='error'?'alert-circle':measureFeedback.kind==='success'?'check-circle':'info'"/>
    <span>{{measureFeedback.text}}</span>
   </div>
   </section>
   <section class="measure-tools-step" aria-label="Choose destination and paste or move">
    <div class="measure-tools-step-title"><strong>2 · Choose destination</strong><span class="measure-tools-clipboard">{{measureClipboard?'Clipboard: '+measureClipboard.count+' measures · '+measureClipboard.instruments.length+' part(s)':'Clipboard empty · Copy first for Paste'}}</span></div>
    <div class="measure-edit-grid">
     <label>Destination starts at<input type="number" v-model.number="measurePasteAt" min="1" :max="project.bars.length+1" @input="resetMeasureEditPreview"/></label>
     <label>Placement<select v-model="measurePasteMode" @change="resetMeasureEditPreview"><option value="overwrite">Replace existing notes</option><option value="insert">Insert space and shift later music</option></select></label>
     <label v-if="measureClipboard?.instruments.length===1">Paste copied notes into<select v-model="measurePasteTarget" @change="resetMeasureEditPreview"><option value="__same__">Same instrument</option><option v-for="inst in activeRoster.filter(i=>!measureClipboard?.instruments.includes(i))" :key="inst" :value="inst">{{rosterDisplayName(inst)}}</option></select></label>
    </div>
    <div v-if="measureClipboard" class="measure-edit-fields" role="group" aria-label="Content to paste from clipboard">
     <label v-for="field in measureEditableFields" :key="field"><input type="checkbox" :disabled="!measureClipboard.fields[field]||(field==='lyrics'&&!measurePasteFields.notes&&!measurePasteFields.melody)" :checked="measurePasteFields[field]" @change="setPasteField(field,($event.target as HTMLInputElement).checked)"/>{{measureFieldLabels[field]}}</label>
    </div>
    <p v-if="measurePasteFitNote" class="measure-tools-validation" role="alert"><AppIcon name="alert-circle"/> Clipboard paste: {{measurePasteFitNote}} (Move uses your current selection.)</p>
    <div class="measure-edit-actions">
     <button type="button" class="primary" @click="previewMeasureOperation('paste')"><AppIcon name="clipboard-paste"/> Preview paste</button>
     <button type="button" class="secondary" @click="previewMeasureOperation('move')"><AppIcon name="move"/> Preview move</button>
    </div>
    <p class="measure-tools-inline-hint">Move uses the current source selection, removes its original content and protects emptied notes. Paste uses the copied clipboard. Both require confirmation.</p>
   <div v-if="measureFeedback?.context==='destination'" class="measure-tools-feedback" :class="'measure-tools-feedback-'+measureFeedback.kind" :role="measureFeedback.kind==='error'?'alert':'status'" aria-live="polite">
    <AppIcon :name="measureFeedback.kind==='error'?'alert-circle':measureFeedback.kind==='success'?'check-circle':'info'"/>
    <span>{{measureFeedback.text}}</span>
   </div>
   <div v-if="measurePending&&(measurePending==='paste'||measurePending==='move')" class="measure-edit-confirm" role="region" aria-label="Review measure change">
    <strong>Review {{measurePending}}</strong><p>{{measurePreview}}</p>
    <p v-if="measurePreviewWarnings" class="hint">{{measurePreviewWarnings}}</p>
    <div class="measure-edit-actions"><button type="button" class="primary" @click="applyMeasureOperation"><AppIcon name="check"/> Confirm {{measurePending}}</button><button type="button" class="secondary" @click="resetMeasureEditPreview">Cancel</button></div>
   </div>
   </section>
   <section class="measure-tools-step measure-tools-extra" aria-label="Other measure operations">
    <details>
     <summary>Clear, insert, delete and undo</summary>
     <div class="measure-edit-actions">
      <label><input type="checkbox" v-model="measureClearSilence" @change="resetMeasureEditPreview"/> Protect cleared instrument notes from regeneration</label>
      <button type="button" class="secondary" @click="previewMeasureOperation('clear')">Preview clear content</button>
      <button type="button" class="secondary" @click="previewMeasureOperation('insert')">Preview insert blank measures</button>
      <button type="button" class="secondary" @click="previewMeasureOperation('delete')">Preview delete measures</button>
      <button type="button" class="secondary" :disabled="!undoHistory.length" @click="restoreHistory('undo');resetMeasureEditPreview()">↶ Undo</button>
      <button type="button" class="secondary" :disabled="!redoHistory.length" @click="restoreHistory('redo');resetMeasureEditPreview()">↷ Redo</button>
     </div>
   <div v-if="measureFeedback?.context==='advanced'" class="measure-tools-feedback" :class="'measure-tools-feedback-'+measureFeedback.kind" :role="measureFeedback.kind==='error'?'alert':'status'" aria-live="polite">
    <AppIcon :name="measureFeedback.kind==='error'?'alert-circle':measureFeedback.kind==='success'?'check-circle':'info'"/>
    <span>{{measureFeedback.text}}</span>
   </div>
   <div v-if="measurePending&&(measurePending==='clear'||measurePending==='delete'||measurePending==='insert')" class="measure-edit-confirm" role="region" aria-label="Review measure change">
    <strong>Review {{measurePending}}</strong><p>{{measurePreview}}</p>
    <p v-if="measurePreviewWarnings" class="hint">{{measurePreviewWarnings}}</p>
    <div class="measure-edit-actions"><button type="button" class="primary" @click="applyMeasureOperation"><AppIcon name="check"/> Confirm {{measurePending}}</button><button type="button" class="secondary" @click="resetMeasureEditPreview">Cancel</button></div>
   </div>
    </details>
   </section>
  </div>
 </section>
</div>
</Teleport>

<section v-if="active==='about'" class="about-page" aria-labelledby="about-title">
  <div class="about-hero"><div><p class="about-eyebrow">THE WORKBENCH</p><h1 id="about-title">Tango Arranger</h1><p class="about-version">Commit {{appDisplayBuild}} · Local-first orchestral arranging</p></div><div class="about-hero-mark" aria-hidden="true">𝄞</div></div>
  <p class="about-intro">Create Argentine tango arrangements from a melody and chords, shape each orchestral part, and refine the performance note by note. Your songs stay in your browser until you choose to export them.</p>
  <div class="about-content-columns">
  <div class="about-grid">
    <article class="editor"><h2>Start with your song</h2><p>Choose File → New song to start with an empty arrangement, a complete score, separate instrument files, or lyrics and chords. In an existing song, use Import lead sheet to bring in melody, lyrics and harmony. Define form, keys and ensemble in Structure, Keys &amp; Ensemble.</p><button class="secondary" type="button" @click="active='lead'">Open Lead Sheet →</button></article>
    <article class="editor"><h2>Arrange the orchestra</h2><p>Build a custom ensemble, generate parts, plan phrases and assign roles, styles, figures and articulations by section or measure. Use Transpose &amp; Adapt to preview playable registers and coordinate phrase shifts across instruments. In Orchestration → Tools, import or merge parts with alignment review, or use an instrument’s context menu to preselect its destination.</p><button class="secondary" type="button" @click="active='arrange'">Open Orchestration →</button></article>
    <article class="editor"><h2>Refine individual notes</h2><p>Edit pitches, durations, lyrics, dynamics and expressive gestures. Record notes and rhythms, audition samples, and loop a measure range or whole section.</p><button class="secondary" type="button" @click="active='notes'">Open Note Editor →</button></article>
    <article class="editor"><h2>Listen, save and export</h2><p>Play and rehearse arrangements with instrument diagrams, karaoke, microphone pitch feedback and tuning tools. Use File to open, save, duplicate or delete songs, download portable .tango.zip or .tango.json projects, and export MusicXML, MuseScore, ABC, MobileSheets bundles or difficulty editions.</p><button class="secondary" type="button" @click="active='arrange'">Open Orchestration &amp; score details →</button></article>
  </div>
  <div class="editor about-releases"><h2>Release notes</h2><p class="muted">Build commit: {{appDisplayBuild}} · Dated development updates and versioned history are loaded from CHANGELOG.md.</p>
    <div class="release-outline">
      <h3 class="release-group-heading">Major features</h3>
      <details v-for="release in majorReleases" :key="release.id" class="release-entry release-point">
        <summary><span class="release-label">{{release.date||('v'+release.version)}}</span><strong>{{release.title}}</strong><span v-if="release.details[0]" class="release-cue">{{release.details[0]}}</span></summary>
        <ul class="release-passage"><li v-for="(detail,i) in release.details" :key="i">{{detail}}</li></ul>
      </details>
      <h3 class="release-group-heading">Daily updates</h3>
      <details v-for="day in dailyReleases" :key="day.date" class="release-entry release-point">
        <summary><span class="release-label">{{day.date==='archive'?'Earlier history':day.date}}</span><strong>{{day.date==='archive'?'Undated release archive':day.entries.map(r=>r.title).join(' · ')}}</strong><span class="release-cue">{{day.entries.length}} {{day.entries.length===1?'update':'updates'}}</span></summary>
        <div class="release-passage"><article v-for="release in day.entries" :key="release.id"><h4>{{release.title}}</h4><ul><li v-for="(detail,i) in release.details" :key="i">{{detail}}</li></ul></article></div>
      </details>
    </div>
    <p class="hint">For the full technical history and verification notes, see CHANGELOG.md in the repository.</p>
  </div>
  </div>
  <p class="hint">Tango Arranger is an experimental arranging tool. Generated parts are starting points for musical editing, not historically verified transcriptions of individual orchestras. Songs are saved in this browser; use File to save a portable .tango.zip or .tango.json backup to transfer them between devices.</p>
</section>
<section v-if="active==='structure'" class="structure-tab">
<nav class="structure-subtabs" role="tablist" aria-label="Structure workspace sections">
 <button v-for="tab in ([['form','Form'],['keys','Keys'],['transpose','Transpose & Adapt'],['ensemble','Ensemble']] as const)" :key="tab[0]" type="button" role="tab" :aria-selected="structureSubtab===tab[0]" :class="{selected:structureSubtab===tab[0]}" @click="structureSubtab=tab[0]">{{tab[1]}}</button>
</nav>
<div v-show="structureSubtab==='form'" role="tabpanel" aria-label="Song form">
<div class="editor"><details class="control-fold" open><summary>Song structure</summary><div class="section-heading"><h3>Song structure</h3><button class="secondary" type="button" @click="structureOpen?structureOpen=false:editStructure()">{{structureOpen?'Cancel structure edit':'Edit sections & measures'}}</button></div>
<p class="muted">Default: five 16-measure sections labeled A–E. Change the number of sections and the length of each one; MuseScore receives alphabetical rehearsal marks at every section boundary.</p>
<div class="section-summary"><span v-for="(span,i) in sectionSpans(project)" :key="i"><strong>{{sectionLetter(i)}}</strong> · {{span.measures}} bars ({{span.start+1}}–{{span.start+span.measures}})</span></div>
<div v-if="structureOpen" class="structure-editor"><div class="structure-fields"><label v-for="(length,i) in sectionLengths" :key="i">Section {{sectionLetter(i)}} · measures<input type="number" min="1" max="128" v-model.number="sectionLengths[i]"/><button v-if="i<sectionSpans(project).length" type="button" class="secondary" :disabled="sectionLengths.length!==sectionSpans(project).length||sectionLengths.some((n,j)=>n!==sectionSpans(project)[j]?.measures)||sectionLengths.length>=26||project.bars.length+sectionSpans(project)[i].measures>512" :title="`Copy section ${sectionLetter(i)} to the end, including orchestral scores and protected edits`" @click="duplicateLeadSection(i);sectionLengths=sectionSpans(project).map(span=>span.measures)"><AppIcon name="copy"/> Copy section</button></label></div><div class="overview-actions"><button class="secondary" type="button" :disabled="sectionLengths.length>=26" @click="addSection">+ Add section</button><button class="secondary" type="button" :disabled="sectionLengths.length<=1" @click="removeSection">− Remove last section</button><button class="primary" type="button" @click="applyStructure">Apply {{sectionLengths.length}} sections · {{structureTotal}} measures</button></div><p class="hint">Existing notes and chords are preserved by position within their section. Shortening a section removes its final measures; expanding inserts empty measures. Structural changes invalidate generated/imported scores and their protection flags.</p></div></details></div></div>
<div v-show="structureSubtab==='keys'" role="tabpanel" aria-label="Keys by section"><div class="editor"><details class="control-fold" open><summary>Keys by section</summary><h3>Keys by section</h3><p class="muted">Choose a new key, then decide whether to change the signature only, transpose section chords, or transpose both chords and lead melody. Chord qualities are preserved; this is transposition, not automatic major/minor reharmonization.</p><div class="section-key-grid"><label v-for="sec in sections" :key="sec">{{sec}} key<select :value="keyForSection(sec)" @change="setSectionKey(sec,$event)"><optgroup label="Major"><option v-for="key in majorKeys" :key="key" :value="key">{{key}} major</option></optgroup><optgroup label="Minor"><option v-for="key in minorKeys" :key="key" :value="key">{{key.slice(0,-1)}} minor</option></optgroup></select></label></div></details></div></div>
<div v-show="structureSubtab==='ensemble'" role="tabpanel" aria-label="Ensemble roster"><div class="editor"><details class="control-fold roster-management" open><summary>Orchestra roster · {{ activeRoster.length }} parts</summary>
  <p class="hint roster-help">Choose a built-in or saved roster, then add, reorder or remove instruments. Changing the roster clears generated parts but retains manual edits for instruments that remain.</p>
  <div class="two"><label>Instrument family<select v-model="newPartFamily"><option>Violin</option><option>Voice</option><option>Bandoneon</option><option>Piano</option><option>Contrabass</option><option>Guitar</option><option>Clarinet</option><option>Flute</option><option>Trumpet</option><option>Trombone</option></select></label><div class="align-bottom"><button type="button" @click="addRosterPart">+ Add instrument</button></div></div>
  <div class="roster-tuning-settings" role="group" aria-label="Project and instrument tuning reference">
    <label>Project tuning · A4 (Hz)<input type="number" :min="MIN_A4_HZ" :max="MAX_A4_HZ" step="1" :value="project.tuning?.a4Hz??DEFAULT_A4_HZ" @change="setProjectA4Reference" aria-label="Project-wide A4 tuning reference in Hz"/></label>
    <span class="hint">All instruments inherit this reference (default 442 Hz), unless overridden below. Used by Learn pitch detection; it does not transpose notes or change exported notation.</span>
  </div>
  <div class="role-list roster-parts"><div v-for="(inst,index) in activeRoster" :key="inst" class="role-row"><input type="text" :value="rosterDisplayName(inst)" :aria-label="`Name for ${inst}`" maxlength="80" @change="renameRosterPart(inst,$event)" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()" /><label class="roster-tuning-override" title="Leave blank to inherit the project-wide A4 reference">A4 Hz <input type="number" :min="MIN_A4_HZ" :max="MAX_A4_HZ" step="1" :value="project.tuning?.overrides?.[inst]??''" :placeholder="'All: '+(project.tuning?.a4Hz??DEFAULT_A4_HZ)" :aria-label="'A4 tuning override for '+rosterDisplayName(inst)+'; blank inherits project tuning'" @change="setInstrumentA4Reference(inst,$event)"/><small>{{tuningReferenceFor(project,inst)}} Hz</small></label><label v-if="inst.startsWith('Bandoneon')" class="bandoneon-model-select">Keyboard layout <select :value="selectedBandoneonLayout(inst)" :aria-label="'Bandoneon keyboard layout for '+rosterDisplayName(inst)" @change="setBandoneonModel(inst,$event)"><option v-for="model in BANDONEON_MODELS" :key="model.id" :value="model.id">{{model.label}}</option><option v-for="layout in project.customBandoneonLayouts??[]" :key="layout.id" :value="'custom:'+layout.id">{{layout.name}} (custom)</option></select><small>{{bandoneonLayoutSummary(inst)}}</small><button type="button" class="secondary" @click="openLayoutEditor(inst)">Create / edit layout</button></label><label v-if="inst.startsWith('Bandoneon')" title="Use treble and bass staves in MuseScore exports"><input type="checkbox" :checked="!!project.bandoneonGrandStaff?.[inst]" @change="project.bandoneonGrandStaff={...project.bandoneonGrandStaff,[inst]:($event.target as HTMLInputElement).checked}"/> Two staves</label><button type="button" class="secondary" :disabled="index===0" @click="moveRosterPart(inst,-1)">↑</button><button type="button" class="secondary" :disabled="index===activeRoster.length-1" @click="moveRosterPart(inst,1)">↓</button><button type="button" class="secondary" :disabled="activeRoster.length===1" @click="removeRosterPart(inst)">Remove</button></div></div>
<BandoneonLayoutEditor v-if="layoutEditorPart" :key="layoutEditorPart" :layout="layoutEditorInitial" @save="saveCustomLayout" @cancel="layoutEditorPart=null"/>
  <div class="two"><label>Preset name<input v-model="rosterPresetName" placeholder="My tango orchestra"/></label><div class="align-bottom"><button type="button" @click="saveCurrentRoster">Save roster preset</button></div></div>
  <div class="two"><label>Saved rosters<select v-model="rosterPresetSelection"><option value="">Select a preset</option><option v-for="preset in rosterPresets" :key="preset.name" :value="preset.name">{{preset.name}}</option></select></label><div class="align-bottom"><button type="button" :disabled="!rosterPresetSelection" @click="loadSelectedRoster">Load</button><button type="button" class="secondary" :disabled="!rosterPresetSelection || ['Factory seven-part','Quartet','Sextet','Septet','Orquesta típica'].includes(rosterPresetSelection)" @click="deleteSelectedRoster">Delete</button></div></div>
  <button type="button" class="secondary" @click="makeRosterDefault">Set current roster as default</button> <button type="button" class="secondary" @click="applyRoster([...FACTORY_INSTRUMENTS])">Restore factory roster</button>
</details></div></div>
<div v-show="structureSubtab==='transpose'" role="tabpanel" aria-label="Transpose and adapt" class="editor">
 <h3>Transpose &amp; Adapt</h3>
 <p class="muted">Preview an arrangement-wide interval and identify notes that would fall outside instrument ranges. Exact transposition remains available in Song settings.</p>
 <label>Transpose by<select v-model.number="transposePreviewSemitones"><option v-for="interval in transposeIntervals" :key="interval" :value="interval">{{transposeIntervalLabel(interval)}}</option></select></label>
 <label><input type="checkbox" v-model="transposeAdapt"/> Suggest nearest playable octaves</label>
 <label><input type="checkbox" v-model="transposeChordSubstitution" :disabled="!transposeAdapt"/> Consider chord tones for rhythm/accompaniment (manual review)</label>
 <h4>Register strategy per instrument</h4>
 <p class="hint">Automatic prefers a whole-part octave when possible, then phrase-level corrections. Exact keeps the selected interval without register adaptation.</p>
 <div v-for="inst in activeRoster" :key="inst" class="transpose-preview-part">
  <label>{{rosterDisplayName(inst)}} <select :value="transposePartStrategy(inst)" @change="setTransposePartStrategy(inst,($event.target as HTMLSelectElement).value)"><option v-for="option in transposeStrategies" :key="option.value" :value="option.value">{{option.label}}</option></select></label>
  <label v-if="transposePartStrategy(inst)==='whole'">Octaves <select :value="transposePartSettings[inst]?.octaves??12" @change="setTransposePartOctaves(inst,Number(($event.target as HTMLSelectElement).value))"><option v-for="shift in [-24,-12,0,12,24]" :key="shift" :value="shift">{{shift===0?'No shift':(shift>0?'+':'')+shift+' semitones'}}</option></select></label>
 </div>
 <button type="button" class="primary" :disabled="!Number.isInteger(transposePreviewSemitones)||Math.abs(transposePreviewSemitones)>24" @click="transposePreviewOpen=true">Analyze &amp; preview</button>
 <div v-if="transposePreviewOpen" role="region" aria-label="Transposition analysis">
  <p class="hint">Preview only — no changes have been applied. Corrections preserve the transposed pitch class when a playable octave exists.</p>
  <p><strong>{{transposeCorrections.length}}</strong> out-of-range notes · <strong>{{transposeCorrections.filter(c=>c.strategy==='unresolved').length}}</strong> unresolved</p>
  <div v-for="inst in activeRoster" :key="inst" class="transpose-preview-part">
   <strong>{{rosterDisplayName(inst)}}</strong>
   <span>{{transposePlan.decisions.find(d=>d.instrument===inst)?.strategy}} · {{transposePlan.decisions.find(d=>d.instrument===inst)?.outOfRange}} initially out of range · {{transposePlan.decisions.find(d=>d.instrument===inst)?.unresolved}} unresolved</span>
  </div>
  <p v-if="transposeCorrections.some(c=>c.strategy==='unresolved')" role="alert">Some notes cannot be corrected within their configured range. Review those instrument parts after applying.</p>
  <button type="button" class="primary" @click="applyAdaptiveTranspose">Apply transposition</button><p class="hint">Original notes remain unchanged; adaptations are recalculated from the original pitches.</p>
 </div>
</div>
<div class="overview-actions"><button type="button" class="primary" @click="active='lead'">Continue to Lead Sheet →</button></div></section>
<section v-else-if="active==='lead'">



<div class="lead-command-bar" role="group" aria-label="Lead sheet controls">
  <button type="button" class="secondary" @click="openContextImport('lead')">Import lead sheet…</button>
  <div class="lead-display-switch" role="group" aria-label="Lead sheet view">
    <button type="button" :class="leadDisplayMode==='sheet'?'primary':'secondary'" :aria-pressed="leadDisplayMode==='sheet'" @click="leadDisplayMode='sheet'">Lyrics &amp; chords</button>
    <button type="button" :class="leadDisplayMode==='alignment'?'primary':'secondary'" :aria-pressed="leadDisplayMode==='alignment'" @click="showLeadLyricsEditor">Alignment</button>
    <button type="button" :class="leadDisplayMode==='edit'?'primary':'secondary'" :aria-pressed="leadDisplayMode==='edit'" @click="leadDisplayMode='edit'">Measures</button>
  </div>

  <div class="lead-preview-controls" role="group" aria-label="Chord preview">
    <button type="button" class="secondary" title="Preview chords from the beginning" @click="previewPart('lead',0,project.bars.length-1)">▶ Chords from start</button>
    <button type="button" class="secondary" title="Preview chords from the selected measure" @click="previewPart('lead',selectedBar,project.bars.length-1)">▶ Chords from selected measure {{selectedBar+1}}</button>
    <button type="button" class="secondary" title="Stop chord preview" :disabled="!playing" @click="stopPlayback">■ Stop</button>
  </div>
  <div class="lead-history-controls" role="group" aria-label="Edit history">
    <button type="button" class="secondary" title="Undo the last project edit" aria-label="Undo last edit" :disabled="!undoHistory.length" @click="restoreHistory('undo')">↶ Undo</button>
    <button type="button" class="secondary" title="Redo the last undone project edit" aria-label="Redo last edit" :disabled="!redoHistory.length" @click="restoreHistory('redo')">↷ Redo</button>
  </div>
  <span class="lead-measure-count" aria-label="Number of measures">{{project.bars.length}} measures</span>
</div><p v-if="leadDisplayMode==='edit'&&!compactHelp" class="muted">Compose melody and harmony here; use Arrangement for instrument roles and techniques. Each section displays its key and measure range. Enter chords directly in any measure. <strong>Enter</strong> saves and advances to the next chord field; <strong>Tab</strong> / <strong>Shift+Tab</strong> move forward / back between chord fields. Type any valid chord symbol freely; suggestions are optional. Tap <strong>Suggestions</strong> to browse variants for the chord under the caret, or simply keep typing. Repeated chords like <code>C,C</code> are allowed. Completion changes only the chord at the cursor, so <code>Dm,A7</code> stays intact when you edit the second chord. For 4/4, <code>D,G</code> changes on beat 3 and <code>D,D,D,G</code> on beat 4. Diminished: <code>Ddim</code> (triad), <code>Ddim7</code> (fully diminished seventh), <code>Dm7b5</code> (half-diminished). Click a measure number to select its melody below; double-click it to focus the melody text editor.</p>
<section v-if="leadDisplayMode==='sheet'" class="lead-printable" aria-label="Printable lead sheet">
  <div class="lead-print-actions"><label>Verse <select v-model.number="leadLyricsVerse"><option :value="1">1</option><option :value="2">2</option></select></label><button type="button" class="secondary" @click="exportReadableLeadSheet">Export text</button><button type="button" class="primary" @click="printReadableLeadSheet">Print / Save as PDF</button></div>
  <h2>{{project.title}}</h2>
  <p class="lead-print-meta">{{project.beats}}/4 · {{project.bpm}} BPM · {{project.bars.length-(pickupBeats?1:0)}} measures<span v-if="pickupBeats"> · {{pickupBeats}}-beat pickup</span></p>
  <pre v-if="leadPrintableText.trim()" class="lead-sheet-typography">{{leadPrintableText}}</pre>
  <div v-else class="lead-instrumental-fallback"><p>No lyrics for this verse. Chord progression:</p><div v-for="span in leadEditorSpans" :key="span.start"><strong>{{span.label}}</strong><div class="lead-instrumental-chords"><button v-for="offset in span.measures" :key="offset" type="button" @click="leadDisplayMode='edit';selectLeadMeasure(span.start+offset-1)"><small>{{measureLabel(span.start+offset-1)}}</small><strong>{{project.bars[span.start+offset-1].chord||'—'}}</strong></button></div></div></div>
</section>
<div v-if="leadDisplayMode==='edit'&&copySectionMode" class="lead-copy-banner" role="status"><span><strong>Copy section {{sectionLetter(copySourceIndex)}}</strong> · click the destination section header to paste. Melody, keys and instrument settings will not change.</span><button type="button" class="secondary" @click="cancelSectionCopy">Cancel</button></div>
<section v-if="leadDisplayMode==='alignment'" class="lead-alignment-workspace">
 <div class="lead-lyrics-toolbar"><button type="button" :class="leadAlignmentMode==='visual'?'primary':'secondary'" @click="changeLeadAlignmentMode('visual')">Visual</button><button type="button" :class="leadAlignmentMode==='advanced'?'primary':'secondary'" @click="changeLeadAlignmentMode('advanced')">Advanced</button><label>Verse <select v-model.number="leadLyricsVerse"><option :value="1">1</option><option :value="2">2</option></select></label><label v-if="leadAlignmentMode==='visual'"><input type="checkbox" v-model="leadLyricsUseMelody" @change="preserveVisualAlignment();loadVisualAlignment()"/> Use existing Voice melody</label></div>
 <template v-if="leadAlignmentMode==='visual'"><LeadAlignmentView v-if="leadAlignmentDraft" :draft="leadAlignmentDraft" :voice="alignmentVoice" :bars="alignmentBarsPreview" :playing="playing" :play-beat="performanceBeat" :selected-measure="selectedBar" :bpm="effectivePlaybackBpm" :error="alignmentValidation||leadAlignmentError" @change="updateLeadAlignment" @seek="selectLeadMeasure" @apply="applyVisualAlignment" @reset="discardLeadAlignment"/><div v-else><p role="alert">{{leadAlignmentError}}</p><button type="button" @click="loadVisualAlignment">Reload alignment</button></div><p v-if="leadAlignmentDraft&&!leadAlignmentDraft.syllables.length">No syllables yet. Paste lyrics in Advanced, then return to Visual.</p></template>
 <section v-if="leadAlignmentMode==='advanced'" class="lead-lyrics-workspace">
  <strong>Advanced lyric and chord source</strong>
  <p class="hint">Paste ordinary song lyrics with chords in square brackets, such as [D]Donde el río se queda. Line breaks are preserved but do not end a measure. The editor aligns words to existing Voice notes automatically; add | only to clarify note-group boundaries and || only to force a measure boundary. Hyphens split sung syllables. Existing melody pitches and timing are preserved when selected; otherwise C4 notes are editable placeholders.</p>
  <div class="lead-lyrics-toolbar">
    <label><input type="checkbox" v-model="leadLyricsUseMelody"/> Use existing Voice melody ({{leadLyricsMatches.length}} notes)</label>
    <label><input type="checkbox" v-model="leadLyricsIncludeChords"/> Apply chord markers to shared harmony</label>
    <button type="button" class="secondary" @click="loadLeadLyricsFromSong">Load from song</button>
    <button type="button" class="secondary" @click="exportLeadTab">Export chord / lyrics tab</button>
  </div>
  <label class="lead-lyrics-input">Song text, chords and boundaries<textarea v-model="leadLyricsSource" rows="7" spellcheck="false" placeholder="[D]Donde el río se queda&#10;[B7]y la luna se va&#10;[Em]donde nadie ha llegado&#10;[A7]ni puede llegar"></textarea></label>
  <p class="hint">{{leadLyricsPlan.notes.length}} syllable positions · {{leadLyricsPlan.chords.length}} chord anchors · {{leadLyricsPlan.lines.length}} original lines. Lyrics on unmatched existing notes stay in place. Chord markers will not change the song unless you select the harmony option.</p>
  <p v-if="leadLyricsValidation" role="alert" class="hint">{{leadLyricsValidation}}</p>
  <p v-if="leadLyricsChordPreview.some(c=>c.snapped)" class="hint">Some chord onsets fall between quarter-note beats and will be rounded when saved.</p>
  <div v-if="leadLyricsChordPreview.length" class="lead-lyrics-chord-preview" aria-label="Chord anchor preview"><span v-for="(chord,i) in leadLyricsChordPreview" :key="i"><strong>{{chord.chord}}</strong> · m{{chord.measure+1}} beat {{chord.beat+1}}</span></div>
  <div class="lead-lyrics-preview" role="group" aria-label="Live lyric and melody preview">
    <div v-for="(token,i) in leadLyricsPreview.slice(0,120)" :key="i" class="lead-lyrics-syllable"><small>m{{Math.floor(token.beat/project.beats)+1}} · {{Number(token.beat%project.beats+1).toFixed(2)}}</small><strong>{{token.text}}</strong><span>{{displayPitch(token.pitch)}}{{token.provisional?'*':''}}</span></div>
    <span v-if="leadLyricsPreview.length>120" class="hint">Showing first 120 positions</span>
  </div>
  <div class="lead-lyrics-toolbar"><button type="button" class="primary" :disabled="playing||!!leadLyricsValidation" @click="applyLeadLyrics">{{leadLyricsIncludeChords?'Apply lyric and chord markers':'Apply lyric alignment to Voice notes'}}</button><span class="hint">* Provisional pitches can be adjusted in the Note Editor.</span></div>
</section>
</section>
<div v-if="leadDisplayMode==='edit'" class="lead-sections">
  <section v-for="span in leadEditorSpans" :key="`${span.label}:${span.start}`" class="lead-section" :aria-label="span.label">
    <div v-if="span.start===0&&pickupBeats" class="lead-section-heading"><strong>Opening pickup</strong></div>
    <template v-else>
    <div :class="['lead-section-heading',{'lead-copy-source':copySectionMode&&copySourceIndex===span.sectionIndex,'lead-section-collapsed':collapsedLeadSections.includes(span.label)}]">
      <div class="lead-section-title"><button type="button" class="lead-section-collapse" :aria-expanded="!collapsedLeadSections.includes(span.label)" :title="collapsedLeadSections.includes(span.label)?'Expand section':'Collapse section'" @click="toggleLeadSectionCollapsed(span.label)">{{collapsedLeadSections.includes(span.label)?'▸':'▾'}}</button><button type="button" :class="['lead-section-select',{'is-selected':selectedBar>=span.start&&selectedBar<span.start+span.measures}]" :aria-pressed="selectedBar>=span.start&&selectedBar<span.start+span.measures" :aria-label="copySectionMode&&copySourceIndex!==span.sectionIndex?`Paste copied chords into section ${sectionLetter(span.sectionIndex)}`:`Select section ${sectionLetter(span.sectionIndex)}, measures ${measureLabel(span.start)} to ${measureLabel(span.start+span.measures-1)}`" @click="onLeadSectionHeaderClick(span.sectionIndex)"><strong class="lead-section-letter">{{sectionLetter(span.sectionIndex)}}</strong><span><strong>Section {{span.label}}</strong><small>Measures {{measureLabel(span.start)}}–{{measureLabel(span.start+span.measures-1)}} · {{span.measures}} measures</small></span></button></div>
      <div class="lead-section-actions" role="group" :aria-label="`Actions for section ${sectionLetter(span.sectionIndex)}`"><label v-if="span.sectionIndex>0&&!collapsedLeadSections.includes(span.label)" class="lead-section-start-control">Starts at measure <input type="number" :min="sectionSpans(project)[span.sectionIndex-1].start+2" :max="span.start+span.measures" :value="span.start+1" :aria-label="`Start measure for section ${span.label}`" @change="editLeadSectionStart(span.sectionIndex,Number(($event.target as HTMLInputElement).value)-1)"/></label><button type="button" class="secondary lead-section-copy lead-section-icon" :aria-label="`Duplicate section ${sectionLetter(span.sectionIndex)} at end of song`" :disabled="sectionSpans(project).length>=26||project.bars.length+span.measures>512" :title="`Duplicate section ${sectionLetter(span.sectionIndex)} at the end of the song`" @click="duplicateLeadSection(span.sectionIndex)"><AppIcon name="copy"/></button><button v-if="!copySectionMode" type="button" class="secondary lead-section-copy lead-section-icon" :aria-label="`Copy chords from section ${sectionLetter(span.sectionIndex)}`" :title="`Copy chords from section ${sectionLetter(span.sectionIndex)}`" @click="beginSectionCopy(span.sectionIndex)"><AppIcon name="clipboard-copy"/></button><button v-else-if="copySourceIndex===span.sectionIndex" type="button" class="secondary lead-section-copy lead-section-icon" aria-label="Cancel chord copying" title="Cancel chord copying" @click="cancelSectionCopy"><AppIcon name="x"/></button><button v-else type="button" class="primary lead-section-copy lead-section-icon" :aria-label="`Paste copied chords into section ${sectionLetter(span.sectionIndex)}`" :title="`Paste copied chords into section ${sectionLetter(span.sectionIndex)}`" @click="copyChordsToSection(span.sectionIndex)"><AppIcon name="clipboard-paste"/></button><button type="button" class="secondary lead-section-copy lead-section-icon lead-delete-section" :disabled="sectionSpans(project).length<=1" :aria-label="`Delete section ${sectionLetter(span.sectionIndex)}`" @click="deleteLeadSection(span.sectionIndex)"><AppIcon name="trash"/></button></div>
      <label v-if="!collapsedLeadSections.includes(span.label)" class="lead-key-label">Key signature<select :value="keyForSection(span.label)" :aria-label="`Key for section ${span.label}`" @change="setSectionKey(span.label,$event)"><optgroup label="Major"><option v-for="key in majorKeys" :key="key" :value="key">{{key}} major</option></optgroup><optgroup label="Minor"><option v-for="key in minorKeys" :key="key" :value="key">{{key.slice(0,-1)}} minor</option></optgroup></select></label>
    </div>
    </template>
    <div v-if="!collapsedLeadSections.includes(span.label)" class="lead-measure-grid">
      <template v-for="offset in span.measures" :key="span.start+offset-1"><div :class="['lead-measure',{selected:selectedBar===span.start+offset-1,'measure-edit-selected':measureEditOpen&&span.start+offset-1>=currentMeasureRange.start&&span.start+offset-1<=currentMeasureRange.end}]">
        <button type="button" class="lead-measure-select" @contextmenu="showLeadMeasureContext(span.start+offset-1,$event)" @touchstart.passive="startLeadMeasureLongPress(span.start+offset-1)" @touchend="cancelLeadContextTimer" @touchcancel="cancelLeadContextTimer" @touchmove="cancelLeadContextTimer" :aria-pressed="selectedBar===span.start+offset-1" :title="`Select measure ${span.start+offset}; long-press or right-click for editing options`" @click.capture="onMeasureRangeTap(span.start+offset-1,$event)" @click="selectLeadMeasure(span.start+offset-1)" @dblclick.stop="focusLeadMelody(span.start+offset-1)"><strong>{{measureLabel(span.start+offset-1)}}</strong><small>{{project.bars[span.start+offset-1].melody.length}} melody notes</small></button>
        <label v-if="span.start+offset===1&&project.bars.length>1">Opening lead-in
          <select :value="pickupBeats" @change="setOpeningPickup(Number(($event.target as HTMLSelectElement).value))">
            <option :value="0">Full measure</option>
            <option v-for="length in Math.max(0,Math.floor(project.beats)-1)" :key="length" :value="length">{{length}} {{length===1?'beat':'beats'}}</option>
          </select>
          <small v-if="pickupBeats">Use beats {{project.beats-pickupBeats+1}}–{{project.beats}} of this measure for the pickup.</small>
        </label>
        <div v-if="leadMeasureContext===span.start+offset-1" class="lead-measure-context" role="menu"><strong>Measure {{span.start+offset}} · Options</strong><button v-if="sectionBoundaryKind(span.start+offset-1)" type="button" role="menuitem" @click="editSectionBoundary(span.start+offset-1)">{{sectionBoundaryKind(span.start+offset-1)==='insert'?'Insert section boundary here':'Remove section boundary'}}</button><button type="button" role="menuitem" @click="focusLeadMelody(span.start+offset-1);leadMeasureContext=null">Edit measure melody…</button><button type="button" role="menuitem" @click="openLeadVoiceLyrics(span.start+offset-1)">Open Voice note / lyric alignment</button><button type="button" role="menuitem" @click="shiftVoicePhraseFromLead(span.start+offset-1)">Shift Voice notes + lyrics in time…</button><button type="button" role="menuitem" @click="leadMeasureContext=null">Close</button></div>
        <div v-if="leadLyricOverview.get(span.start+offset-1)?.length" class="lead-lyric-overview" :aria-label="`Lyrics in measure ${span.start+offset}`" style="margin:.4rem 0;padding:.45rem;border-top:1px solid #607080">
          <div style="display:flex;align-items:flex-end;flex-wrap:wrap;gap:.12rem .25rem;line-height:1.3">
            <span v-for="(item,i) in leadLyricOverview.get(span.start+offset-1)" :key="i" :title="`Beat ${(item.beat+1).toFixed(2)}`" style="display:inline-flex;flex-direction:column;align-items:flex-start;min-width:1.4rem;white-space:nowrap">
              <strong style="font-size:.78rem;min-height:1.1rem;color:var(--accent,#b98a45)">{{item.chordStart?item.chord:''}}</strong>
              <span style="font-size:1rem">{{item.text}}{{item.joinNext?'-':''}}</span>
            </span>
          </div>
        </div>
        <div class="lead-chord-editor"><label class="lead-chord-label" :for="`lead-chord-${span.start+offset-1}`">Chords</label><input :id="`lead-chord-${span.start+offset-1}`" type="text" :data-lead-chord="span.start+offset-1" :value="leadChordText(span.start+offset-1)" :aria-label="`Chords in measure ${span.start+offset}`" :aria-expanded="leadCompletion.measure===span.start+offset-1&&leadCompletion.visible&&leadSuggestions.length>0" aria-autocomplete="list" placeholder="e.g. Dm,A7" spellcheck="false" autocomplete="off" @focus="focusLeadChord(span.start+offset-1,$event)" @input="updateLeadChord(span.start+offset-1,$event)" @click="updateLeadChord(span.start+offset-1,$event)" @blur="finishLeadChord(span.start+offset-1,$event)" @keydown="handleLeadChordKey(span.start+offset-1,$event)"/><button type="button" class="chord-suggestion-toggle secondary" :aria-expanded="leadCompletion.measure===span.start+offset-1&&leadCompletion.visible" :aria-label="`Show optional chord suggestions for measure ${span.start+offset}`" @pointerdown.prevent @click="toggleLeadSuggestions(span.start+offset-1)">⌄ Suggestions</button>
          <div v-if="leadCompletion.measure===span.start+offset-1&&leadCompletion.visible&&leadSuggestions.length" class="chord-suggestions" role="listbox" :aria-label="`Chord completions for measure ${span.start+offset}`"><button v-for="(suggestion,idx) in leadSuggestions" :key="suggestion" type="button" role="option" tabindex="-1" :aria-selected="leadCompletion.highlight===idx" :class="{'is-highlighted':leadCompletion.highlight===idx}" @mousedown.prevent @click="chooseLeadChord(span.start+offset-1,suggestion)">{{suggestion}}</button></div>
        </div>
      </div>
      <div v-if="selectedBar===span.start+offset-1&&leadMeasureEditorOpen" class="lead-measure-editor" role="region" :aria-label="`Edit melody in measure ${selectedBar+1}`"><div class="lead-measure-editor-heading"><h3>{{selectedBar===0&&pickupBeats?'Pickup':'Measure '+measureLabel(selectedBar)}} · melody</h3><button type="button" class="secondary" @click="leadMeasureEditorOpen=false" aria-label="Close measure editor"><AppIcon name="x"/></button></div><div class="lead-measure-editor-actions"><button type="button" class="secondary" @click="openChordEditor(selectedBar)">Expanded harmony · {{bar.chord||'No chord'}}</button><span class="hint">Section {{bar.section}} · {{keyForSection(bar.section)}} · key editable in the section header</span></div><LeadMelodyGrid :key="selectedBar" :notes="bar.melody" :beats="project.beats" @update:notes="setLeadMelodyNotes"/>
<details class="lead-melody-advanced-notation"><summary>Advanced · melody text notation</summary><label>Melody notes<textarea v-model="melodyText" data-lead-melody rows="3" spellcheck="false"/></label><button type="button" class="secondary" @click="setMelody">Apply notation</button></details><div class="lead-measure-editor-actions"><button class="primary" @click="regenerate">Regenerate unprotected parts</button><button class="secondary" @click="setMelody">Apply melody</button><button class="secondary" @click="openLeadMelodyNotes(selectedBar)"><AppIcon name="pencil"/> Edit melody-part notes</button></div><p class="hint">Lead-sheet melody remains the generative source; instrument notes are edited separately and protected from regeneration.</p></div></template>
    </div>
  </section>
</div>
<p v-if="inlineHarmonyFeedback" class="inline-harmony-feedback" role="status">{{inlineHarmonyFeedback}}</p>
<button class="secondary lead-add-measure" @click="addBar">+ Add measure to last section</button></section>
<section v-else-if="active==='arrange'" class="overview-section">
<div class="arrangement-commandbar" role="group" aria-label="Arrangement views and operations">
 <button ref="arrangementReviewButton" type="button" class="secondary arrangement-review-action" :disabled="!!arrangementDraft" title="Check and refine arrangement: pitch, harmony, dynamics, balance, playability and style" @click="openArrangementReviewFromToolbar">Review arrangement</button>
 <div class="arrangement-views" role="group" aria-label="Arrangement representation"><button v-for="view in (['map','score','dynamics','rhythm'] as const)" :key="view" type="button" class="secondary" :aria-pressed="arrangementView===view" @click="arrangementView=view">{{view==='map'?'Map':view==='score'?'Score':view==='dynamics'?'Dynamics':'Rhythm'}}</button></div>
 <label class="arrangement-operation">Action <select v-model="arrangementOperation" :disabled="!!arrangementDraft"><option value="select">Select</option><option value="role">Roles</option><option value="dynamics">Dynamics</option><option value="rhythm">Rhythm</option><option value="articulation">Articulation</option><option value="pitch">Pitch</option><option value="create">Generate</option><option value="tempo">Tempo &amp; holds</option></select></label>
 <div v-if="arrangementDraft" class="arrangement-context-actions"><button type="button" class="primary" @click="commitArrangementDraft">Apply</button><button type="button" class="secondary" @click="cancelArrangementDraft">Cancel</button><small role="status">{{arrangementDraft.description}}<span v-if="arrangementView==='map'"> · Switch to Score, Dynamics or Rhythm to see proposed notes</span><span v-if="arrangementDraft.warnings.length"> · {{arrangementDraft.warnings.join('; ')}}</span></small></div>
 <div v-else-if="arrangementOperation==='rhythm'" class="arrangement-context-actions"><select v-model="rhythmPreset" aria-label="Rhythm pattern"><option v-for="preset in rhythmPresets" :key="preset.id" :value="preset.id">{{preset.label}}</option><option v-for="pattern in customRhythms.filter(r=>r.beats===project.beats)" :key="pattern.id" :value="pattern.id">{{pattern.name}}</option></select><select v-model="rhythmMode" aria-label="Rhythm application mode"><option value="rhythm">Reshape rhythm</option><option value="accents">Accents only</option></select><button type="button" class="secondary" @click="openArrangementRhythm">Design / record…</button><button type="button" class="secondary" @click="stageArrangementRhythm">Preview pattern</button></div>
 <div v-else-if="arrangementOperation==='tempo'" class="arrangement-context-actions"><small>Arrangement-wide expressive timing · existing markings and holds</small></div>
 <div v-else-if="arrangementOperation!=='select'" class="arrangement-context-actions"><button v-for="action in arrangementActions" :key="action.value" type="button" class="secondary" :title="action.title" :aria-label="action.title" @click="stageArrangementEdit(action.value)">{{action.label}}</button></div>
 <details class="arrangement-selection-menu"><summary>{{arrangementParts.length}} part{{arrangementParts.length===1?'':'s'}} · M{{overviewStart}}–{{overviewEnd}}</summary><div class="arrangement-selection-popover">
 <label>Primary part <select v-model="overviewInstrument"><option v-for="inst in activeRoster" :key="inst" :value="inst">{{rosterDisplayName(inst)}}</option></select></label>
 <div class="arrangement-context-actions"><button type="button" class="secondary" @click="arrangementAllParts">All parts</button><button type="button" class="secondary" @click="arrangementExtraParts=[]">Primary only</button><button type="button" class="secondary" @click="arrangementSong">Whole song</button></div>
 <label v-for="inst in activeRoster" :key="inst"><input type="checkbox" :checked="arrangementParts.includes(inst)" :disabled="inst===overviewInstrument" @change="arrangementSetPart(inst,($event.target as HTMLInputElement).checked)"/>{{rosterDisplayName(inst)}}</label>
 <label>From <input v-model.number="overviewStart" type="number" min="1" :max="project.bars.length" @change="anchorMapRangeFromInput"/></label><label>To <input v-model.number="overviewEnd" type="number" :min="overviewStart" :max="project.bars.length"/></label>
 <SectionRangePicker :measures="project.bars" :from="overviewStart" @select="(_start,_end,index)=>selectOverviewSectionRange(index)"/>
 </div></details>
</div>
<details v-if="arrangementOperation==='tempo'" class="expressive-timing-editor" open>
 <summary>Tempo &amp; holds · {{expressiveTiming.ritardandos.length+expressiveTiming.fermatas.length+expressiveTiming.aTempoMeasures.length}} markings</summary>
 <div class="expressive-timing-marks" aria-label="Saved expressive timing markings">
  <div v-for="(rit,index) in expressiveTiming.ritardandos" :key="'r'+rit.startMeasure">
   <span><strong>rit.</strong> · Measures {{rit.startMeasure+1}}–{{rit.endMeasure+1}} · {{project.bpm}} → {{Math.round(project.bpm*rit.toPercent/100)}} BPM ({{rit.toPercent}}%)</span>
   <span class="expressive-actions"><button type="button" @click="openExpressiveMark('rit',rit.startMeasure)">Edit</button><button type="button" @click="removeRitardando(index)">Remove</button></span>
  </div>
  <div v-for="(mark,index) in expressiveTiming.fermatas" :key="'f'+mark.measure">
   <span><strong>Fermata</strong> · Measure {{mark.measure+1}} · {{rosterDisplayName(mark.instrument)}} · {{mark.stretch}}× hold{{mark.waitForCue?' · wait for cue':''}}</span>
   <span class="expressive-actions"><button type="button" @click="openExpressiveMark('fermata',mark.measure)">Edit</button><button type="button" @click="removeFermataCue(index)">Remove</button></span>
  </div>
  <div v-for="(mark,index) in expressiveTiming.aTempoMeasures" :key="'a'+mark">
   <span><strong>A tempo</strong> · Measure {{mark+1}}</span>
   <span class="expressive-actions"><button type="button" @click="openExpressiveMark('tempo',mark)">Edit</button><button type="button" @click="removeATempo(index)">Remove</button></span>
  </div>
 </div>
 <div class="expressive-actions">
  <button type="button" @click="openExpressiveMark('rit')">Add ritardando</button>
  <button type="button" @click="openExpressiveMark('fermata')">Add fermata</button>
  <button type="button" @click="openExpressiveMark('tempo')">Add a tempo</button>
 </div>
 <form v-if="expressiveMark" class="expressive-timing-form" @submit.prevent="saveExpressiveMark">
  <strong>{{expressiveOriginal===null?'Add':'Edit'}} {{expressiveMark==='rit'?'ritardando':expressiveMark==='fermata'?'fermata':'a tempo'}}</strong>
  <div class="expressive-timing-grid" v-if="expressiveMark==='rit'">
   <label>Start measure<input required type="number" min="1" :max="project.bars.length" v-model.number="expressiveRitFrom"/></label>
   <SectionRangePicker :measures="project.bars" :from="expressiveRitFrom" compact @select="(start,end)=>{expressiveRitFrom=start;expressiveRitTo=end}"/><label>End measure<input required type="number" :min="expressiveRitFrom" :max="project.bars.length" v-model.number="expressiveRitTo"/></label>
   <label>End tempo (% of written BPM)<input required type="number" min="35" max="99" v-model.number="expressiveRitPercent"/></label>
   <output>{{project.bpm}} → {{Math.round(project.bpm*expressiveRitPercent/100)}} BPM</output>
   <button type="button" @click="expressiveRitFrom=Math.max(1,project.bars.length-2);expressiveRitTo=project.bars.length">Use last 3 measures</button>
  </div>
  <div class="expressive-timing-grid" v-else-if="expressiveMark==='fermata'">
   <label>Measure<input required type="number" min="1" :max="project.bars.length" v-model.number="expressiveFermataMeasure"/></label><SectionRangePicker :measures="project.bars" :from="expressiveFermataMeasure" compact @select="start=>expressiveFermataMeasure=start"/>
   <label>Mark this part<select v-model="expressiveFermataInstrument"><option v-for="inst in activeRoster" :key="inst" :value="inst">{{rosterDisplayName(inst)}}</option></select></label>
   <label>Hold (× last beat)<input required type="number" min="1.25" max="5" step="any" v-model.number="expressiveFermataStretch"/></label>
   <label class="expressive-cue-toggle"><input type="checkbox" v-model="expressiveWaitForCue"/> Wait for singer or conductor</label>
  </div>
  <div class="expressive-timing-grid" v-else>
   <label>Return to {{project.bpm}} BPM at measure<input required type="number" min="1" :max="project.bars.length" v-model.number="expressiveATempoMeasure"/></label><SectionRangePicker :measures="project.bars" :from="expressiveATempoMeasure" compact @select="start=>expressiveATempoMeasure=start"/>
  </div>
  <p v-if="expressiveTimingError" role="alert">{{expressiveTimingError}}</p>
  <div class="expressive-actions"><button type="submit" class="primary">Save marking</button><button type="button" @click="expressiveMark=null">Cancel</button></div>
 </form>
</details>
<template v-if="arrangementView==='score'"><div class="arrangement-score-controls"><button type="button" class="secondary" :aria-pressed="arrangementScoreSelectionOnly" @click="arrangementScoreSelectionOnly=!arrangementScoreSelectionOnly">{{arrangementScoreSelectionOnly?'Show entire score':'Show selected range'}}</button><small>Click a staff measure or use the selection controls. Shift+click extends the range.</small></div><ArrangementScore :project="arrangementProject" :score="arrangementScore" :from="arrangementScoreSelectionOnly?overviewStart:1" :to="arrangementScoreSelectionOnly?overviewEnd:project.bars.length" :selected-from="overviewStart" :selected-to="overviewEnd" :selected-parts="arrangementParts" @select="arrangementSelectCell"/></template>
<div v-if="arrangementView==='dynamics'||arrangementView==='rhythm'" class="arrangement-timeline">
 <div class="arrangement-timeline-caption"><small>{{arrangementView==='dynamics'?'Mean written note velocity (not playback intensity)':'Written attacks within each measure'}} · song overview</small><button type="button" class="secondary" :disabled="arrangementMeasurePage===0" @click="arrangementMeasurePage--">‹</button><small>{{arrangementMeasurePage+1}} / {{arrangementPageCount}}</small><button type="button" class="secondary" :disabled="arrangementMeasurePage+1>=arrangementPageCount" @click="arrangementMeasurePage++">›</button></div>
 <div class="arrangement-timeline-scroll"><table><thead><tr><th>Part</th><th v-for="bar in arrangementMeasures" :key="bar">M{{bar+1}}</th></tr></thead><tbody><tr v-for="inst in activeRoster" :key="inst"><th>{{rosterDisplayName(inst)}}</th><td v-for="bar in arrangementMeasures" :key="bar"><button type="button" :class="{'arrangement-target':arrangementParts.includes(inst)&&bar+1>=overviewStart&&bar+1<=overviewEnd}" :aria-label="rosterDisplayName(inst)+' measure '+(bar+1)" @click="arrangementSelectCell(inst,bar,$event.shiftKey)"><template v-if="arrangementView==='dynamics'"><span class="arrangement-velocity" :style="{height:100*arrangementDynamic(inst,bar)/127+'%'}"></span><small>{{arrangementDynamic(inst,bar)||'–'}}</small></template><template v-else><span v-for="(note,index) in arrangementNotes(inst,bar)" :key="index" class="arrangement-attack" :style="{left:100*(note.start-bar*project.beats)/project.beats+'%',width:Math.min(100,100*note.duration/project.beats)+'%'}"></span></template></button></td></tr></tbody></table></div>
</div>
<template v-if="arrangementView==='map'">
<div class="orchestration-top-row">
  <div class="orchestration-top-actions">
    <div class="orchestration-scope-tabs" role="tablist" aria-label="Orchestration map filter">
      <button v-for="scope in (['all','section','instrument'] as const)" :key="scope" type="button" role="tab" :id="`scope-${scope}`" :aria-selected="orchestrationScope===scope" :aria-controls="'scope-map-panel'" :class="{selected:orchestrationScope===scope}" @click="orchestrationScope=scope">{{scope==='instrument'?'Instrument':scope==='section'?'Group':'All'}}</button>
    </div>
    <div class="orchestration-selection-inline" :title="'Edit target: '+overviewTargetDescription"><strong>{{rosterDisplayName(overviewInstrument)}}</strong><span>M{{overviewStart}}{{overviewEnd===overviewStart?'':'–'+overviewEnd}}</span></div>
    <div class="orchestration-inline-shortcuts" role="group" aria-label="Selected range shortcuts"><button type="button" class="secondary icon-action" title="Range settings" aria-label="Edit selected measure settings" @click="showOrchestrationRangeSettings"><AppIcon name="settings"/></button><button type="button" class="secondary icon-action" title="Edit selected notes" aria-label="Edit selected notes" @click="showOrchestrationSelectedNotes"><AppIcon name="music"/></button><button type="button" class="secondary icon-action" title="Audition selected range" aria-label="Audition selected instrument range" @click="auditionOrchestrationRange"><AppIcon name="play"/></button></div>
    <div class="orchestration-tool-wrap">
      <button type="button" class="secondary orchestration-more-button" aria-label="Orchestration tools and selected measure actions" aria-controls="orchestration-tools-popup" :aria-expanded="orchestrationToolsOpen" @click="orchestrationToolsOpen=!orchestrationToolsOpen">⋯ <span>Tools</span></button>
      <div v-if="orchestrationToolsOpen" id="orchestration-tools-popup" class="orchestration-tools-popup" role="group" aria-label="Orchestration tools">
        <strong>Edit target: {{overviewTargetDescription}}</strong>
        <button type="button" @click="openContextImport('arrange');orchestrationToolsOpen=false">Import / merge instrument parts…</button>
        <button v-if="project.importMergeBackup" type="button" @click="revertMusicXmlMerge();orchestrationToolsOpen=false">Undo last MusicXML merge</button>
        <button type="button" @click="showOrchestrationRangeSettings">Edit selected measures</button>
        <button type="button" @click="showOrchestrationSelectedNotes">Edit selected notes</button>
        <button type="button" @click="showOrchestrationSelectedRhythm">Edit selected rhythm</button>
        <button type="button" @click="auditionOrchestrationRange">Audition selected instrument range</button>
        <button type="button" :aria-expanded="phrasePlannerVisible" @click="showOrchestrationPhrasePlanner">{{phrasePlannerVisible?'Close':'Open'}} phrase planner</button>
        <p>Select a cell to edit; long-press or right-click a cell or instrument label for contextual options. Shift+click extends the selected range.</p>
      </div>
    </div>
  </div>
  <div class="overview-legend orchestration-right-legend" aria-label="Orchestration role colors">
    <span><i class="legend-dot melody"></i> Melody</span><span><i class="legend-dot chords"></i> Chords / arpeggio / pizzicato</span><span><i class="legend-dot harmony"></i> Harmony</span><span><i class="legend-dot bass"></i> Bass</span><span><i class="legend-dot rest"></i> Rest</span><span><i class="legend-dot overridden"></i> Manual override</span>
  </div>
</div>
<PhrasePlanEditor :project="project" :start-open="true" v-if="phrasePlannerVisible" :draft="phrasePlanDraft" @update:draft="phrasePlanDraft=$event" @apply="applyReviewedPhrasePlan" @open-notes="openPhraseNotes"/>
<div v-if="orchestrationScope!=='all'" class="orchestration-map-filter" role="group" aria-label="Map filter options">
  <label v-if="orchestrationScope==='instrument'">Instrument <select v-model="overviewMapInstrument" aria-label="Instrument shown in orchestration map"><option v-for="inst in overviewInstruments" :key="inst" :value="inst">{{rosterDisplayName(inst)}}</option></select></label>
  <label v-if="orchestrationScope==='section'">Orchestra group <select v-model="selectedInstrumentGroup" aria-label="Orchestra group shown in orchestration map"><option v-for="group in instrumentGroupOptions" :key="group" :value="group">{{group==='rhythm'?'Rhythm group':group==='melody'?'Melody group':'Harmony group'}}</option></select></label>
</div>
<details v-if="orchestrationScope==='section'" class="orchestration-group-members"><summary>Choose instruments in this group</summary><div class="orchestration-group-checks" role="group" :aria-label="`Instruments in ${selectedInstrumentGroup} group`"><label v-for="inst in activeRoster" :key="inst"><input type="checkbox" :checked="groupMembers(selectedInstrumentGroup).includes(inst)" :disabled="groupMembers(selectedInstrumentGroup).length===1&&groupMembers(selectedInstrumentGroup).includes(inst)" @change="toggleGroupMember(inst,($event.target as HTMLInputElement).checked)"/>{{rosterDisplayName(inst)}}</label></div><p class="hint">Group membership is saved with this song. These are functional viewing groups, not the A/B/C song parts or generated musical roles.</p></details>
<div class="orchestration-instrument-scope" id="scope-map-panel" role="tabpanel" :aria-labelledby="`scope-${orchestrationScope}`">
<div v-if="measureSettingsOpen" class="note-properties-backdrop" @click.self="closeSelectedMeasureSettings()"></div>
<div v-if="measureSettingsOpen" class="note-properties note-properties-popup measure-settings-popup" role="dialog" aria-modal="true" tabindex="-1" :aria-label="`Settings for ${rosterDisplayName(overviewInstrument)}, measures ${overviewStart}–${overviewEnd}`" @keydown.esc.stop.prevent="closeSelectedMeasureSettings()" @keydown.tab="trapModalTab">
<div class="note-properties-popup-header"><strong>{{rosterDisplayName(overviewInstrument)}} · measures {{overviewStart}}–{{overviewEnd}}</strong><button type="button" class="secondary" @click="closeSelectedMeasureSettings()">✕ Close</button></div>
<div class="editor overview-edit"><p class="map-range-summary" role="status">{{rosterDisplayName(overviewInstrument)}} · measures <strong>{{overviewStart}}–{{overviewEnd}}</strong> · {{Math.max(0,overviewEnd-overviewStart+1)}} selected</p><div class="overview-controls"><label>From measure<input v-model.number="overviewStart" type="number" min="1" :max="project.bars.length" @change="anchorMapRangeFromInput"/></label><SectionRangePicker :measures="project.bars" :from="overviewStart"  @select="(_start,_end,index)=>selectOverviewSectionRange(index)"/><label>To measure<input v-model.number="overviewEnd" type="number" :min="overviewStart" :max="project.bars.length" @change="anchorMapRangeFromInput"/></label><label>Musical role<select v-model="overviewRole" @change="overviewSettingsTouched.add('role')"><option v-if="overviewRole==='mixed'" value="mixed" disabled>Mixed · keep existing</option><option value="inherit">Inherit section</option><option v-for="role in dynamicsRoles" :key="role" :value="role">{{role}}</option></select></label><label v-if="overviewInstrument.startsWith('Violin')||overviewInstrument.startsWith('Bandoneon')">Articulation<select v-model="overviewArt" @change="overviewSettingsTouched.add('articulation')"><option v-if="overviewArt==='mixed'" value="mixed" disabled>Mixed · keep existing</option><option v-for="mode in articulationModes" :key="mode" :value="mode">{{mode==='auto'?'Inherit default':mode==='legato'?(overviewInstrument.startsWith('Violin')?'Arco / legato':'Legato'):mode.replaceAll('_',' ')}}</option></select></label><label v-if="overviewInstrument.startsWith('Violin')">Chord technique<select v-model="overviewTechnique" @change="overviewSettingsTouched.add('violin')"><option v-if="overviewTechnique==='mixed'" value="mixed" disabled>Mixed · keep existing</option><option value="inherit">Inherit section</option><option v-for="tech in violinTechniques" :key="tech" :value="tech">{{tech.replaceAll('_',' ')}}</option></select></label><label v-if="overviewInstrument==='Contrabass'">Bass technique<select v-model="overviewBassTechnique" @change="overviewSettingsTouched.add('bass')"><option v-if="overviewBassTechnique==='mixed'" value="mixed" disabled>Mixed · keep existing</option><option value="inherit">Inherit section</option><option v-for="tech in bassTechniques" :key="tech" :value="tech">{{tech.replaceAll('_',' ')}}</option></select></label></div><div v-if="overviewInstrument==='Piano'" class="overview-piano-figure"><label>Piano figure · section {{chosenSection}}<select :value="pianoFigureForSection()" @change="setPianoFigure"><option value="">Inherit orchestra style</option><option v-for="kind in FIGURE_KINDS" :key="kind" :value="kind">{{figureLabels[kind]}}</option></select></label><button class="secondary" @click="nextPianoFigureVariation">↻ New section piano variation</button><p class="hint">Generated Piano Chords measures in this section use the selected figure. Protected manual measures stay unchanged.</p></div><div class="overview-actions" role="toolbar" aria-label="Apply selected instrument settings"><button type="button" class="primary" title="Apply role, articulation and technique to selected measures" aria-label="Apply to range" @click="applyOverviewRange();closeSelectedMeasureSettings()">✓ Apply</button><button type="button" class="secondary icon-action" :title="`Apply settings to entire section ${chosenSection}`" :aria-label="`Apply to section ${chosenSection}`" @click="applyOverviewSection"><AppIcon name="layers"/></button><button type="button" class="secondary icon-action" title="Select all measures in the song" aria-label="Select whole song" @click="overviewStart=1;overviewEnd=project.bars.length;mapRangeAnchor=0"><AppIcon name="list-check"/></button><button type="button" class="secondary icon-action" title="Regenerate orchestration, retaining protected edits" aria-label="Regenerate orchestration" @click="regenerate"><AppIcon name="refresh-cw"/></button><button type="button" class="secondary icon-action" title="Open note editor for selected instrument and range" aria-label="Edit notes in selected range" @click="closeSelectedMeasureSettings();showOrchestrationSelectedNotes()"><AppIcon name="pencil"/></button><button type="button" class="secondary" title="Work with rhythm in the selected measures for this instrument" @click="openRhythmFromMap(overviewInstrument)">Edit rhythm →</button></div><p v-if="overviewNotice" class="hint overview-feedback" role="status">{{overviewNotice}}</p></div>
</div>
<div class="overview-workspace"><div class="overview-map-pane">
<Teleport to="body"><div v-if="instrumentContext" class="instrument-context-backdrop" @click.self="closeInstrumentContext()">
  <div class="instrument-context-dialog" role="dialog" aria-modal="true" tabindex="-1" :aria-label="'Options for '+rosterDisplayName(instrumentContext!)" @keydown.esc.stop.prevent="closeInstrumentContext()">
    <div class="instrument-context-header"><strong>{{rosterDisplayName(instrumentContext!)}} · options</strong><button type="button" class="secondary" @click="closeInstrumentContext()">✕ Close</button></div>
    <p>Measure {{overviewFocus+1}} · selected range {{overviewStart}}–{{overviewEnd}}. These shortcuts open existing tools without changing note data.</p>
    <div class="instrument-context-actions">
      <button type="button" class="secondary" @click="openContextImport('instrument',instrumentContext!);closeInstrumentContext()">Import or replace this instrument part…</button>
      <button type="button" class="secondary" @click="openNoteEditor(instrumentContext!,overviewFocus);closeInstrumentContext()">Edit notes in selected measure</button>
      <button type="button" class="secondary" @click="overviewInstrument=instrumentContext!;openChordEditor(overviewFocus);closeInstrumentContext()">Edit measure chords</button>
      <button type="button" class="secondary" @click="openInstrumentMeasureSettings(instrumentContext!,overviewFocus);closeInstrumentContext()">Role and technique for measure(s)</button>
      <button type="button" class="secondary" @click="openRhythmFromMap(instrumentContext!)">Edit rhythm for this instrument</button>
      <button type="button" class="secondary" @click="previewPart('instrument',0,project.bars.length-1,instrumentContext!);closeInstrumentContext()">▶ Play instrument from start</button>
      <button type="button" class="secondary" @click="previewPart('instrument',overviewStart-1,overviewEnd-1,instrumentContext!);closeInstrumentContext()">▶ Play selected measures {{overviewStart}}–{{overviewEnd}}</button>
    </div>
    <label>Instrument difficulty edition<select :value="instrumentDifficulty(instrumentContext!)" @change="switchDifficultyEdition(instrumentContext!,($event.target as HTMLSelectElement).value as Difficulty);closeInstrumentContext()">
      <option v-for="level in EDITION_LEVELS" :key="level" :value="level">{{editionDescription(instrumentContext!,level)}}</option>
    </select></label>
    <div class="instrument-context-edition-actions"><button type="button" class="secondary" @click="regenerateCurrentEdition(instrumentContext!);closeInstrumentContext()">↻ Regenerate selected edition</button><button v-if="accompanimentInstrument(instrumentContext!)" type="button" class="secondary" @click="fillMissingPart(instrumentContext!);closeInstrumentContext()">Generate missing upper-staff chords in selected measures</button><button type="button" class="secondary" @click="exportDifficultyEditionPack();closeInstrumentContext()">Export all editions (.zip)</button></div>
    <small>Tap an instrument icon, or long-press or right-click its label, to open this menu. Use Shift+F10 or the menu key with a keyboard.</small>
  </div>
</div></Teleport>
<div class="song-map-scroll"><table class="song-map"><thead><tr class="song-map-section-row"><th class="sticky-instrument">Sections</th><th v-if="pickupBeats">Pickup</th><th v-for="group in mapSectionGroups" :key="group.start" :colspan="group.visibleCount" class="song-map-section-heading"><button type="button" class="song-map-section-toggle" :aria-expanded="!group.collapsed" :aria-label="`${group.collapsed?'Expand':'Collapse'} section ${sectionLetter(group.sectionIndex)}, measures ${group.start+1}–${group.start+group.measures}`" @click="toggleMapSection(group.start)"><strong>{{sectionLetter(group.sectionIndex)}}</strong><span>{{group.start+1}}–{{group.start+group.measures}}</span><span aria-hidden="true">{{group.collapsed?'▸':'▾'}}</span></button></th></tr><tr><th class="sticky-instrument">Instrument</th><th v-for="({bar:b,index:i}) in mapVisibleMeasures" :key="i" :class="{'section-break':i===0||b.section!==project.bars[i-1].section,'map-range-heading':i+1>=overviewStart&&i+1<=overviewEnd,'measure-edit-selected':measureEditOpen&&i>=currentMeasureRange.start&&i<=currentMeasureRange.end}"><div class="measure-chord-inline"><button type="button" class="measure-heading-select" @contextmenu.prevent.stop="mapSectionContext=i" @touchstart.passive="beginMapSectionHold(i)" @touchend="cancelMapSectionHold" @touchcancel="cancelMapSectionHold" @touchmove="cancelMapSectionHold" @keydown.shift.f10.prevent.stop="mapSectionContext=i" :title="`Select measure ${i+1}; Shift+click to extend the instrument range`" @click.capture="onMeasureRangeTap(i,$event)" @click="selectOverviewMeasureHeading(i,$event)" @keydown.shift.enter.stop.prevent="selectOverviewMeasureHeading(i,$event)"><small>{{b.section}} · {{keyForSection(b.section)}}</small><strong>{{i+1}}</strong></button><input type="text" :value="b.chord" :aria-label="`Chords in measure ${i+1}`" title="Edit harmony inline; Enter saves" placeholder="—" spellcheck="false" autocomplete="off" @focus="selectLeadMeasure(i)" @change="commitInlineChord(i,$event)" @keydown.enter.prevent="commitInlineChord(i,$event)" @keydown.esc.prevent="cancelInlineChord(i,$event)"/></div><div v-if="mapSectionContext===i" class="lead-measure-context" role="menu"><button v-if="sectionBoundaryKind(i)" type="button" role="menuitem" @click="editSectionBoundary(i)">{{sectionBoundaryKind(i)==='insert'?'Insert section boundary here':'Remove section boundary'}}</button><button type="button" @click="mapSectionContext=null">Close</button></div></th></tr></thead><tbody><tr v-for="inst in mapVisibleInstruments" :key="inst"><th class="sticky-instrument"><div class="instrument-heading-layout"><button type="button" class="instrument-badge-trigger" :aria-label="`Options for ${rosterDisplayName(inst)}`" :title="rosterDisplayName(inst)" aria-haspopup="dialog" :aria-expanded="instrumentContext===inst" @click.stop="openInstrumentContext(inst)"><InstrumentBadge :instrument="inst" :roster="activeRoster" :label="rosterDisplayName(inst)"/></button><button type="button" class="instrument-heading-button" :title="`Edit chords in selected measure for ${inst}; long-press, right-click or Shift+F10 for instrument options`" @contextmenu.prevent.stop="openInstrumentContext(inst,$event)" @touchstart.passive="beginInstrumentHeaderHold(inst)" @touchend="cancelInstrumentHeaderHold" @touchcancel="cancelInstrumentHeaderHold" @touchmove="cancelInstrumentHeaderHold" @keydown="handleInstrumentContextKey(inst,$event)" @click="handleInstrumentHeaderClick(inst)">{{rosterDisplayName(inst)}} <span class="instrument-skill-tag" :title="`Difficulty: ${instrumentDifficulty(inst)}`">{{instrumentSkillShort(inst)}}</span><span aria-hidden="true">♫</span></button><button type="button" class="instrument-context-trigger" :aria-label="`More options for ${rosterDisplayName(inst)}`" :title="`Instrument options for ${rosterDisplayName(inst)}`" @click.stop="openInstrumentContext(inst)">⋯</button><div class="instrument-row-preview" role="group" :aria-label="`Playback ${inst}`"><button type="button" class="secondary" :title="`Play ${inst} from measure 1`" :aria-label="`Play ${inst} from start`" @click.stop="previewPart('instrument',0,project.bars.length-1,inst)">▶ 1</button><button type="button" class="secondary" :title="`Play ${inst} measures ${overviewStart}–${overviewEnd}`" :aria-label="`Play ${inst} selected measures`" @click.stop="previewPart('instrument',overviewStart-1,overviewEnd-1,inst)">▶ {{overviewStart}}–{{overviewEnd}}</button></div></div></th><td v-for="({bar:b,index:i}) in mapVisibleMeasures" :key="i" :class="{'section-break':i===0||b.section!==project.bars[i-1].section}"><button type="button" :class="['song-cell',`song-role-${mapRole(inst,i)}`,{focused:overviewFocus===i&&overviewInstrument===inst,modified:roleOverridden(inst,i)||articulationOverride(inst,i)!=='auto'||Boolean(project.measureViolinTechniques?.[`${inst}:${i}`])||Boolean(project.measureBassTechniques?.[`${inst}:${i}`]),'range-selected':arrangementParts.includes(inst)&&i+1>=overviewStart&&i+1<=overviewEnd,'measure-edit-selected':measureEditOpen&&i>=currentMeasureRange.start&&i<=currentMeasureRange.end&&(measureCopyScope==='all'||measureCopyInstrument===inst),'range-start':arrangementParts.includes(inst)&&i+1===overviewStart,'range-end':arrangementParts.includes(inst)&&i+1===overviewEnd}]" :data-map-measure="i" :data-map-instrument="inst" :aria-label="`${inst}, measure ${i+1}, ${mapRole(inst,i)}. Double-click or press Enter to edit notes; click then Shift+click to select a range.`" :title="`${inst} · measure ${i+1} · ${mapRole(inst,i)} · ${cellArticulation(inst,i)} · Double-click / Enter: edit notes`" @contextmenu="openInstrumentMeasureSettings(inst,i,$event)" @touchstart.passive="startInstrumentMeasureHold(inst,i)" @touchend="cancelMeasureSettingsHold" @touchcancel="cancelMeasureSettingsHold" @touchmove="cancelMeasureSettingsHold" @click.capture="onMeasureRangeTap(i,$event)" @click="selectOverviewMapCell(inst,i,$event)" @dblclick.stop="onMapCellDoubleClick(inst,i,$event)" @keydown.enter.stop.prevent="onMapCellEnter(inst,i,$event)" @keydown.space.stop.prevent="selectOverviewMapCell(inst,i,$event)" @keydown="handleMapContextKey(inst,i,$event)"><span class="cell-role">{{cellLabel(inst,i)}}</span><small>{{cellArticulation(inst,i)}}</small></button></td></tr></tbody></table></div><p v-if="inlineHarmonyFeedback" class="inline-harmony-feedback" role="status">{{inlineHarmonyFeedback}}</p>
</div>

</div>
</div>
</template>
<details class="control-fold orchestration-song-part-settings"><summary>Song-part settings · roles, techniques and expression (A/B/C…)</summary>
<div class="orchestration-section-scope">
<div class="orchestration-section-top"><strong>Song-part orchestration</strong><div class="section-tabs" role="group" aria-label="Choose section"><button v-for="s in sections" :key="s" type="button" :class="{selected:chosenSection===s}" :aria-pressed="chosenSection===s" @click="chosenSection=s">{{s}}</button></div></div>
<div class="orchestration-section-intro muted">Configure the selected A/B/C song part. This is independent of the rhythm, melody and harmony instrumental groups. For keys, song-part boundaries and the instrument roster, use Structure, Keys &amp; Ensemble.</div>
<div class="orchestration-settings-grid">
<details class="orchestration-section-settings" open><summary>Roles &amp; playing styles</summary><div class="role-list"><div v-for="inst in activeRoster" :key="inst" class="role-row"><span>{{rosterDisplayName(inst)}}</span><select :value="project.roles[chosenSection]?.[inst]??'rest'" @change="setRole(inst,$event)"><option v-for="role in roles" :key="role" :value="role">{{role}}</option></select></div></div></details><details class="orchestration-section-settings"><summary>Instrument techniques</summary><p class="hint">When Violin I plays Melody and Violin II plays Harmony, Violin II automatically follows Violin I's actual notes with a lower chord-tone harmony. Protected Violin II measures remain unchanged.</p><div class="editor"><details class="control-fold" open><summary>Piano accompaniment figure</summary><h3>Piano accompaniment figure</h3><p class="muted">For Piano with the Chords role, use a moving upper-staff figure and, for chord-inversion figures, an independent bass pulse. Variations alter inversions and register. These are arranging heuristics; use the Note Editor for individual counterlines and gestures.</p><div class="two"><label>Figure for {{chosenSection}}<select :value="pianoFigureForSection()" @change="setPianoFigure"><option value="">Inherit orchestra style</option><option v-for="kind in FIGURE_KINDS" :key="kind" :value="kind">{{figureLabels[kind]}}</option></select></label><div class="align-bottom"><button class="secondary" @click="nextPianoFigureVariation">Try next piano variation ({{(project.pianoFigureVariation?.[chosenSection]??0)+1}})</button></div></div></details></div><div class="editor"><details class="control-fold" open><summary>Contrabass playing style</summary><h3>Contrabass playing style</h3><p class="muted">For the Bass role, choose a section-wide technique: traditional tango pulse, short pizzicato, sustained arco legato, emphatic marcato, quarter-note walking bass, or syncopated habanera. These change the generated notes, not merely their labels. Override individual measures in Orchestration. Protected manual notes are retained.</p><label>Contrabass style for {{chosenSection}}<select :value="bassSetting()" @change="setBassSetting"><option v-for="tech in bassTechniques" :key="tech" :value="tech">{{tech.replaceAll('_',' ')}}</option></select></label></details></div><div class="editor"><details class="control-fold" open><summary>Violin chord accompaniment</summary><h3>Violin chord accompaniment</h3><p class="muted">For the Chords role, tango staccato and pizzicato play exactly one chord tone per beat. Unaccented notes are extremely short; selected marcato beats are louder and longer. Choose marcato beats for each violin in this section (1-based, e.g. 1,3). Defaults depend on the style profile and can be overridden; these are arranging heuristics, not fixed composer rules. Arpeggio and pizzicato arpeggio play exactly four successive single notes across the entire measure (not four per beat). Select ascending, descending, or alternating direction below. Double stop, sustained and block remain optional techniques.</p><div class="role-list"><div v-for="inst in (['Violin I','Violin II'] as const)" :key="inst" class="role-row"><span>{{rosterDisplayName(inst)}}</span><select :value="violinSetting(inst)" @change="setViolinSetting(inst,$event)"><option v-for="tech in violinTechniques" :key="tech" :value="tech">{{tech.replaceAll('_',' ')}}</option></select><label class="hint">Arpeggio direction <select :value="violinArpeggioDirection(inst)" @change="setViolinArpeggioDirection(inst,$event)" :aria-label="`Arpeggio direction for ${inst}`"><option value="alternate">Alternate each measure</option><option value="up">Up</option><option value="down">Down</option></select></label><label class="hint">Marcato beats <input type="text" :value="violinMarcatoText(inst)" @change="setViolinMarcato(inst,$event)" placeholder="1,3" aria-label="Marcato beats for violin chord accompaniment"/></label></div></div></details></div><div class="editor"><details class="control-fold" open><summary>Bandoneon following</summary><h3>Bandoneon following</h3><p class="muted">Choose a source and how to follow it for this section. Following overrides the bandoneon's role when the source has notes.</p><div v-for="inst in (['Bandoneon I','Bandoneon II'] as const)" :key="inst" class="two"><label>{{rosterDisplayName(inst)}} follows<select :value="followSetting(inst).target" @change="setFollow(inst,'target',$event)"><option v-for="target in followTargets" :key="target" :value="target">{{rosterDisplayName(target)}}</option></select></label><label>Method<select :value="followSetting(inst).method" @change="setFollow(inst,'method',$event)"><option v-for="method in followMethods" :key="method" :value="method">{{method}}</option></select></label></div></details></div></details><details class="orchestration-section-settings"><summary>Activity &amp; expression</summary><div class="editor"><details class="control-fold" open><summary>Instrument difficulty and activity</summary><h3>Instrument difficulty and activity</h3><p class="muted">Activity is a deterministic target for measures containing musical material, not beats sounded. Explicit Rest roles remain silent. The level limits technical complexity without automatically making the part sparse.</p><div class="role-list"><div v-for="inst in activeRoster" :key="inst" class="role-row"><span>{{rosterDisplayName(inst)}}</span><select :value="instrumentDifficulty(inst)" @change="setInstrumentDifficulty(inst,$event)"><option v-for="d in difficulties" :key="d" :value="d">{{d}}</option></select><label class="hint">Activity <input type="number" min="0" max="100" step="5" :value="instrumentTarget(inst)" @change="setInstrumentTarget(inst,$event)"/> %</label><label class="hint">Dynamics offset <input type="number" min="-25" max="25" step="5" :value="instrumentDynamicsOffset(inst)" @change="setInstrumentDynamicsOffset(inst,$event)"/></label></div></div></details></div><div class="editor"><details class="control-fold" open><summary>Dynamics and phrase expression</summary><h3>Dynamics and phrase expression</h3><label><input type="checkbox" :checked="project.melodyDucking?.enabled??true" @change="setDuckingEnabled"/> Lower accompanying parts while another part carries the melody (keep contrabass unchanged)</label><label>Accompaniment reduction (%)<input type="range" min="0" max="75" step="5" :value="project.melodyDucking?.reduction??22" @input="setDuckingReduction"/>{{project.melodyDucking?.reduction??22}}%</label><label><input type="checkbox" :checked="project.expression?.enabled??true" @change="toggleExpression('enabled',$event)"/> Export dynamics and scale generated velocities</label><label>Dynamic at start of {{chosenSection}}<select :value="sectionDynamic()" @change="setSectionDynamic"><option v-for="d in dynamicMarks" :key="d" :value="d">{{d}}</option></select></label><label><input type="checkbox" :checked="project.expression?.crescendo??true" @change="toggleExpression('crescendo',$event)"/> Add section crescendos</label></details></div></details><details class="orchestration-section-settings"><summary>Articulation &amp; gestures</summary><div class="editor"><details class="control-fold" open><summary>Eight-bar articulation and measure overrides</summary><h3>Eight-bar articulation and measure overrides</h3><p class="muted">Default: approximately eight measures marcato/staccato alternating with lyrical legato (arco for bowed violin). Bandoneon legato describes connected phrasing, not bowing. Violin II and Bandoneon II switches are staggered for variation.</p><label><input type="checkbox" :checked="project.articulation?.enabled??true" @change="project.articulation??=defaultArticulation();project.articulation.enabled=($event.target as HTMLInputElement).checked"/> Generate articulation cycles</label><label>Measures per phase<input type="number" min="1" max="32" :value="project.articulation?.phraseBars??8" @change="project.articulation??=defaultArticulation();project.articulation.phraseBars=Math.max(1,Math.min(32,Number(($event.target as HTMLInputElement).value)||8))"/></label><label>Override measure<select v-model.number="selectedBar"><option v-for="(b,i) in project.bars" :key="i" :value="i">{{i+1}} · {{b.section}}</option></select></label><div class="role-list"><div v-for="inst in activeRoster.filter(i=>i.startsWith('Violin')||i.startsWith('Bandoneon'))" :key="inst" class="role-row"><span>{{rosterDisplayName(inst)}}</span><select :value="barArticulation(inst)" @change="setBarArticulation(inst,$event)"><option v-for="art in articulationModes" :key="art" :value="art">{{art.replaceAll('_',' ')}}</option></select><small class="hint">{{inferredArticulation(inst)}}</small></div></div><p class="hint">Press Generate orchestra after changing articulation. An explicit override takes precedence over the default cycle.</p></details></div><div class="editor"><details class="control-fold" open><summary>Tango gestures</summary><h3>Tango gestures</h3><p class="muted">First experimental gesture: insert a two-note piano approach before beat 3 of the selected measure.</p><div class="two"><label>Target measure<select v-model.number="selectedBar"><option v-for="(b,i) in project.bars" :key="i" :value="i">{{i+1}} · {{b.chord}}</option></select></label><div class="align-bottom"><button class="secondary" @click="addArrastre">+ Simple arrastre lead-in</button></div></div><p class="hint">Profiles model selected accompaniment, accent and expression tendencies; these are configurable heuristics, not transcriptions of any specific recording.</p></details></div></details></div></div></details><details class="control-fold score-review-details"><summary>Score details · {{scoreStats(score)}} notes across {{activeRoster.length}} parts</summary><p class="hint">Inspect note events for a measure, open any instrument’s notes and protect manual or imported edits from regeneration. This is not an engraved score; use Files → Export MusicXML for MuseScore.</p><div class="score-details-actions"><label>Measure<select v-model.number="selectedBar"><option v-for="(b,i) in project.bars" :key="i" :value="i">{{i+1}} · {{b.section}} · {{b.chord}}</option></select></label><div class="align-bottom"><button class="secondary" @click="exportXml">Export score to MuseScore ↗</button></div></div><div class="score-rows"><div v-for="entry in currentNotes" :key="entry.inst" class="score-row"><div class="score-name"><strong>{{rosterDisplayName(entry.inst)}}</strong><button class="secondary score-edit-link" @click="openNoteEditor(entry.inst,selectedBar)">Edit notes</button><small class="muted">{{activitySummary(entry.inst)}}% measures active</small><label class="protect"><input type="checkbox" :checked="!!project.protectedBars[`${entry.inst}:${selectedBar}`]" @change="setProtected(entry.inst,selectedBar,($event.target as HTMLInputElement).checked)"/> Protect</label></div><div class="notes score-notes-shortcut" :title="`Double-click to edit ${entry.inst} notes in measure ${selectedBar+1}`" @dblclick="openNoteEditor(entry.inst,selectedBar)"><span v-for="(n,i) in entry.notes" :key="i" class="note-chip">{{midiName(n.pitch+(project.transposeSemitones??0))}} <small>{{n.duration}} beat</small></span><span v-if="!entry.notes.length" class="muted">Rest</span></div></div></div></details>
</section>
<section v-else-if="active==='rhythm'" ref="rhythmEditorRegion" class="rhythm-editor-section" tabindex="-1" @keydown="handleRhythmEditorKey"><div class="arrangement-designer-return"><strong>Rhythm Designer</strong><button type="button" class="secondary" @click="returnArrangementRhythm">Use pattern / return to Arrangement</button></div>
  <div class="rhythm-range-toolbar" role="group" aria-label="Rhythm measure selection">
    <button type="button" class="secondary" :disabled="capturePlaying||rhythmAuditionPlaying!==null||rhythmStart<=1" @click="shiftRhythmRange(-1)" aria-label="Previous rhythm measure range">←</button>
    <label>Start measure
      <select v-model.number="rhythmStart" :disabled="capturePlaying||rhythmAuditionPlaying!==null" @change="normalizeRhythmRange('start')" aria-label="Rhythm start measure">
        <option v-for="(bar,i) in project.bars" :key="i" :value="i+1">{{i+1}} · {{bar.section}}</option>
      </select>
    </label>
    <SectionRangePicker :measures="project.bars" :from="rhythmStart" :disabled="capturePlaying||rhythmAuditionPlaying!==null" @select="(start,end)=>{rhythmStart=start;rhythmEnd=end;normalizeRhythmRange('start')} "/>
    <label>End measure
      <select v-model.number="rhythmEnd" :disabled="capturePlaying||rhythmAuditionPlaying!==null" @change="normalizeRhythmRange('end')" aria-label="Rhythm end measure">
        <option v-for="(bar,i) in project.bars" :key="i" :value="i+1">{{i+1}} · {{bar.section}}</option>
      </select>
    </label>
    <button type="button" class="secondary" :disabled="capturePlaying||rhythmAuditionPlaying!==null||rhythmEnd>=project.bars.length" @click="shiftRhythmRange(1)" aria-label="Next rhythm measure range">→</button>
    
    <button type="button" class="secondary" :disabled="capturePlaying||rhythmAuditionPlaying!==null" @click="selectRhythmSong">Entire song</button>
    <span class="rhythm-range-summary">{{rhythmMeasures.length}} measures · {{rhythmTargets.length}} parts · {{rhythmProtectedCount}} protected</span>
    <details class="rhythm-settings-menu">
      <summary class="secondary" aria-label="Rhythm settings" title="Rhythm settings"><AppIcon name="settings"/></summary>
      <div class="rhythm-settings-panel">
        <strong>Rhythm settings</strong>
        <label>Apply behavior
          <select v-model="rhythmMode">
            <option value="rhythm">Retiming, durations and accents</option>
            <option value="accents">Accents and articulation only</option>
          </select>
        </label>
        <label class="rhythm-overwrite"><input type="checkbox" v-model="rhythmOverwrite"/> Overwrite protected manual edits (confirmation required)</label>
        <label>Pattern-loop sound
          <select v-model="rhythmLoopSound"><option value="clicks">Rhythm clicks</option><option value="instrument">Selected instrument notes</option></select>
        </label>
        <small class="hint">The selected measure range controls Apply, the before/after preview, and rhythm tap recording. Protected notes stay unchanged unless explicitly allowed.</small>
      </div>
    </details>
  </div>
  <div class="rhythm-workspace">
    <div class="editor rhythm-primary">
      <div class="rhythm-editor-top">
        <div class="rhythm-preset-choice">
          <label>Rhythm
            <select v-model="rhythmPreset" aria-label="Select rhythm preset or My rhythms">
              <optgroup label="Built-in rhythms">
                <option v-for="preset in rhythmPresets" :key="preset.id" :value="preset.id">{{preset.label}}</option>
              </optgroup>
              <optgroup label="My rhythms">
                <option v-if="!customRhythms.length" value="__no_custom__" disabled>No saved rhythms yet</option>
                <option v-for="item in customRhythms" :key="item.id" :value="item.id" :disabled="item.beats!==project.beats">{{item.name}} · {{item.beats}}/4{{item.beats!==project.beats?' (different meter)':''}}</option>
              </optgroup>
            </select>
          </label>
          <label>Reference instrument
            <select v-model="rhythmPreviewInstrument" aria-label="Reference instrument for rhythm preset">
              <option v-for="inst in activeRoster" :key="inst" :value="inst">{{rosterDisplayName(inst)}}</option>
            </select>
          </label>
          <button type="button" class="secondary rhythm-reload" @click="loadRhythmPreset" title="Discard grid edits and reload the selected rhythm"><AppIcon name="refresh-cw"/> Reload</button>
        </div>
        <p class="rhythm-preset-description">{{rhythmPresetInfo.description}}</p>
        <details class="rhythm-save-custom">
          <summary>＋ Save this pattern as My rhythm</summary>
          <div class="rhythm-save-fields">
            <label>Name <input v-model="rhythmNewName" maxlength="64" placeholder="e.g. My syncopated milonga" aria-label="Custom rhythm name"/></label>
            <button type="button" class="primary" :disabled="!rhythmPattern.length" @click="saveNamedRhythm"><AppIcon name="save"/> Save / update</button>
            <button v-if="customRhythms.some(item=>item.id===rhythmPreset)" type="button" class="secondary" @click="deleteSelectedCustomRhythm"><AppIcon name="trash"/> Delete saved pattern</button>
          </div>
          <small class="hint">My rhythms are saved in this browser and appear in other songs of the same meter. They are separate from song files and do not automatically sync between devices.</small>
        </details>
      </div>
      <div class="rhythm-edit-title"><strong>Edit attacks</strong><div class="rhythm-loop-controls" aria-label="Rhythm pattern loop playback">
        <button type="button" class="secondary" :disabled="capturePlaying||rhythmAuditionPlaying!==null" @click="toggleRhythmLoop">{{rhythmLoopPlaying?'■ Stop pattern loop':'▶ Loop pattern'}}</button>
        <span class="rhythm-loop-state" role="status">{{rhythmLoopPlaying?'Beat '+(rhythmLoopBeat+1)+' / '+project.beats:'Tap to add · drag edges to resize'}}</span>
      </div></div>
      <div class="rhythm-ruler" :style="{'--rhythm-beats':project.beats}"><span v-for="beat in project.beats" :key="beat" :class="{'rhythm-current-beat':rhythmLoopPlaying&&rhythmLoopBeat===beat-1}">{{beat}}</span></div>
<Teleport to="body"><div v-if="rhythmMenuSlot" class="context-sheet-backdrop" @click.self="closeRhythmMenu()">
  <div class="context-sheet-dialog rhythm-context-dialog" role="dialog" aria-modal="true" tabindex="-1" :aria-label="'Rhythm attack options for beat '+(rhythmMenuSlot.beat+1)" @keydown.esc.stop.prevent="closeRhythmMenu()">
    <div class="context-sheet-header"><strong>Rhythm attack · beat {{Number((rhythmMenuSlot.beat+1).toFixed(2))}}</strong><button type="button" class="secondary" @click="closeRhythmMenu()">✕ Close</button></div>
    <p>Duration {{rhythmMenuSlot.duration}} beats · {{rhythmMenuSlot.accent?'accented':'unaccented'}}. Changes affect the editable grid; apply the pattern separately to change instrument notes.</p>
    <button type="button" class="secondary" @click="rhythmMenuAction('details')">Edit beat and written duration…</button>
    <button type="button" class="secondary" @click="rhythmMenuAction('accent')">{{rhythmMenuSlot.accent?'Remove accent':'Add accent'}}</button>
    <div class="context-sheet-two"><button type="button" class="secondary" :disabled="rhythmMenuSlot.beat<=0" @click="rhythmMenuAction('earlier')">← Move ¼ beat</button><button type="button" class="secondary" :disabled="rhythmMenuSlot.beat+rhythmGridStep>=project.beats" @click="rhythmMenuAction('later')">Move ¼ beat →</button></div>
    <div class="context-sheet-two"><button type="button" class="secondary" :disabled="rhythmMenuSlot.duration<=rhythmGridStep" @click="rhythmMenuAction('shorten')">Shorten ¼ beat</button><button type="button" class="secondary" @click="rhythmMenuAction('lengthen')">Lengthen ¼ beat</button></div>
    <button type="button" class="secondary" :disabled="rhythmMenuSlot.duration<rhythmGridStep*2" @click="rhythmMenuAction('split')">Split attack</button>
    <button type="button" class="secondary danger" @click="rhythmMenuAction('delete')">Delete attack</button>
  </div>
</div></Teleport>
<div class="rhythm-track" role="group" aria-label="Editable rhythm attacks and durations">
        <button v-for="beat in rhythmSteps" :key="beat" type="button" class="rhythm-step-cell" :class="{'rhythm-step-downbeat':Number.isInteger(beat)}" :title="`Add attack at beat ${beat+1}`" :aria-label="`Add rhythm attack at beat ${beat+1}`" @click="rhythmAddAt(beat)"></button>
        <button v-for="(slot,i) in rhythmPreview" :key="`attack-${slot.beat}`" type="button" class="rhythm-event" :class="{'rhythm-event-accent':slot.accent,'rhythm-event-selected':rhythmSelected===i}" :style="{left:`${100*slot.beat/project.beats}%`,width:`${100*slot.duration/project.beats}%`}" :aria-label="`Attack at beat ${slot.beat+1}, duration ${slot.duration}, ${slot.accent?'accented':'unaccented'}. Long-press or right-click for options.`" :title="`Beat ${slot.beat+1} · long press, right-click or Shift+F10 for options`" @pointerdown="rhythmPointerDown($event,i)" @pointermove="rhythmPress.move($event)" @pointerup="rhythmPress.end($event)" @pointercancel="rhythmPress.cancel()" @contextmenu.prevent.stop="openRhythmMenu(i)" @keydown="rhythmContextKey($event,i)" @click="selectRhythmAttack(i)">
          <span>{{slot.accent?'›':'•'}} {{slot.duration}}</span><span class="rhythm-context-hint" aria-hidden="true">⋯</span>
          <span class="rhythm-resize-handle" role="presentation" title="Drag to change written duration" @pointerdown="rhythmResizeDown($event,i)" @pointermove="rhythmResizeMove" @pointerup="rhythmResizeUp" @pointercancel="rhythmResizeUp" @click.stop>↔</span>
        </button>
      </div>

      <div v-if="rhythmSelectedSlot" class="rhythm-event-properties">
        <div class="rhythm-selected-context-action"><strong>Selected attack · beat {{Number((rhythmSelectedSlot.beat+1).toFixed(2))}}</strong><button type="button" class="secondary" @click="openRhythmMenu(rhythmSelected)">⋯ Edit</button></div>
        <label>Attack beat<input type="number" min="1" :max="project.beats" step="0.25" :value="rhythmSelectedSlot.beat+1" @change="rhythmEdit({beat:Number(($event.target as HTMLInputElement).value)-1})"/></label>
        <label>Duration (beats)<input type="number" min="0.25" :max="project.beats-rhythmSelectedSlot.beat" step="0.25" :value="rhythmSelectedSlot.duration" @change="rhythmEdit({duration:Number(($event.target as HTMLInputElement).value)})"/></label>
        <label>Accent<select :value="rhythmSelectedSlot.accent?'accent':'normal'" @change="rhythmEdit({accent:($event.target as HTMLSelectElement).value==='accent'})"><option value="accent">Accented</option><option value="normal">Normal</option></select></label>
        <div class="rhythm-step-actions">
          <button class="secondary" type="button" @click="rhythmDurationStep(-1)">− ¼ beat</button>
          <button class="secondary" type="button" @click="rhythmDurationStep(1)">+ ¼ beat</button>
          <button class="secondary" type="button" @click="rhythmSplit">Split</button>
          <button class="secondary" type="button" @click="rhythmDelete">Delete</button>
        </div>
      </div>
      <div class="rhythm-step-actions">
        <button type="button" class="secondary" @click="rhythmPattern=[];rhythmSelected=-1">Clear grid</button>
        <small class="hint">Empty grid spaces are rests. Selected attacks can also be edited by long press or right-click.</small>
      </div>
      <details class="rhythm-capture-fold">
        <summary><AppIcon name="record"/> Record your own rhythm (tap input)</summary>
        <div class="editor live-capture" aria-label="Tap rhythm recording">
          <LiveCaptureTransport kind="rhythm" :playing="capturePlaying" :recording="captureRecording" :loop="captureLoopEnabled"
            :metronome="captureMetronome" :count-in="captureCountIn"
            :status="captureRecording?(captureCountingIn?'Count-in · '+(capturePlayBeat+1)+'/'+project.beats:'Rec · m'+(capturePlayBar+1)+' beat '+(capturePlayBeat+1)):capturePlaying?'Play · m'+(capturePlayBar+1)+' beat '+(capturePlayBeat+1):'Measures '+(captureFirst+1)+'–'+(captureLast+1)+' · '+rhythmCaptureTaps.length+' taps'"
            @play="toggleCapturePlay" @record="toggleCaptureRecord" @loop="captureLoopEnabled=!captureLoopEnabled"
            @metronome="captureMetronome=!captureMetronome" @count-in="captureCountIn=!captureCountIn">
            <template #settings>
              <label>Tap latency correction (ms)<input type="number" min="0" max="300" step="10" v-model.number="captureLatency" :disabled="capturePlaying"/></label>
              <p class="hint">Range: measures {{rhythmStart}}–{{rhythmEnd}}, chosen above. Record captures touches; Play auditions; Loop repeats the selection when enabled.</p>
            </template>
          </LiveCaptureTransport>
          <button type="button" class="capture-tap-pad" :disabled="!captureRecording" @pointerdown.prevent="capturePointerTap($event)" @click="captureKeyboardClick($event)" aria-label="Tap rhythm now">TAP RHYTHM<span>Touch or press Space / Enter</span></button>
          <details class="capture-draft-review">
            <summary>Review rhythm take · {{rhythmCaptureTaps.length}} taps</summary>
            <div class="live-capture-actions">
              <button type="button" class="secondary" :disabled="!captureTaps.length" @click="captureUndo">Undo last tap</button>
              <button type="button" class="secondary" :disabled="!captureTaps.length" @click="captureClear">Clear draft</button>
            </div>
            <div class="live-capture-take" v-for="b in captureBarNumbers" :key="'rhythm-take-'+b">
              <strong>Measure {{b+1}}</strong>
              <div class="capture-beat-strip"><span v-for="slot in captureBarRhythm(b)" :key="slot.beat">{{Number((slot.beat+1).toFixed(2))}} · {{slot.duration}} beat</span><em v-if="!captureBarRhythm(b).length">No taps</em></div>
            </div>
            <div class="live-capture-actions">
              <label>Edit captured measure<select v-model.number="captureEditBar"><option v-for="b in captureBarNumbers" :key="b" :value="b+1">{{b+1}}</option></select></label>
              <button type="button" class="secondary" :disabled="!captureTaps.length" @click="loadCaptureBarToRhythm">Load into grid ↑</button>
              <button type="button" class="secondary" @click="saveRhythmGridToCapture">Save grid to take</button>
              <button type="button" class="primary" :disabled="capturePlaying||!captureTaps.length" @click="applyCapturedRhythm">Apply recorded take</button>
            </div>
          </details>
          <p v-if="captureFeedback" class="capture-feedback" role="status">{{captureFeedback}}</p>
        </div>
      </details>
    </div>
    <div class="editor rhythm-secondary">
      <div class="rhythm-parts-header"><h3>Instruments &amp; preview</h3><span>{{rhythmTargets.length}} selected</span></div>
      <details class="rhythm-part-picker">
        <summary>Choose instruments · {{rhythmTargets.map(i=>rosterDisplayName(i)).join(', ')||'None'}}</summary>
        <div class="rhythm-quick">
          <button class="secondary" type="button" @click="chooseRhythmGroup('rhythm')">Rhythm section</button>
          <button class="secondary" type="button" @click="chooseRhythmGroup('all')">All parts</button>
          <button class="secondary" type="button" @click="chooseRhythmGroup('none')">Clear</button>
        </div>
        <div class="rhythm-instruments">
          <label v-for="inst in activeRoster" :key="inst" class="rhythm-instrument"><input type="checkbox" :checked="rhythmTargets.includes(inst)" @change="toggleRhythmTarget(inst,($event.target as HTMLInputElement).checked)"/> {{rosterDisplayName(inst)}}</label>
        </div>
      </details>
      <div class="rhythm-comparison-panel">
        <div class="rhythm-comparison-heading"><strong>Before → After</strong><small>Preview part: {{rosterDisplayName(rhythmPreviewTarget)}}</small></div>
        <p class="hint">These are the existing and proposed score notes in the selected measures. The same algorithm is used by Apply. Protected measures remain unchanged unless overwrite is enabled.</p>
        <div class="rhythm-compare-actions" role="group" aria-label="Audition rhythm before and after">
          <button type="button" class="secondary" :disabled="capturePlaying||rhythmLoopPlaying||!rhythmPreviewRows.length" :aria-pressed="rhythmAuditionPlaying==='before'" @click="auditionRhythmComparison('before')">{{rhythmAuditionPlaying==='before'?'■ Stop':'▶ Original'}}</button>
          <button type="button" class="primary" :disabled="capturePlaying||rhythmLoopPlaying||!rhythmPreviewRows.length" :aria-pressed="rhythmAuditionPlaying==='after'" @click="auditionRhythmComparison('after')">{{rhythmAuditionPlaying==='after'?'■ Stop':'▶ Proposed'}}</button>
        </div>
        <p v-if="rhythmPreviewRows.length" class="rhythm-compare-status" role="status">
          {{rhythmPreviewChangeCount}} of {{rhythmPreviewRows.length}} measures change for this part
          <span v-if="rhythmPreviewRows.length>24"> · audio previews first 24 selected measures</span>
        </p>
        <p v-else class="hint">Select a part with notes and add at least one rhythm attack to see the preview.</p>
        <div class="rhythm-compare-measures">
          <div v-for="row in rhythmPreviewVisible" :key="row.bar" class="rhythm-compare-measure">
            <div class="rhythm-compare-measure-heading"><strong>M{{row.bar+1}} · {{project.bars[row.bar].chord}}</strong><small>{{row.status==='changed'?'Changed':row.status==='protected'?'Protected · unchanged':row.status==='silent'?'No notes':'Unchanged'}}</small></div>
            <div class="rhythm-compare-line">
              <span>Before</span>
              <div class="rhythm-compare-lane" :class="{'rhythm-compare-empty':!row.before.length}" :title="'Original score notes in measure '+(row.bar+1)">
                <span v-for="(note,i) in row.before" :key="'before-'+i" class="rhythm-compare-note before" :class="{'is-accented':note.accent}" :style="{left:100*(note.start-row.bar*project.beats)/project.beats+'%',width:100*Math.min(note.duration,project.beats-(note.start-row.bar*project.beats))/project.beats+'%',top:rhythmPreviewNoteTop(note,row.before)+'px'}" :title="midiName(note.pitch)+' · beat '+Number((note.start-row.bar*project.beats+1).toFixed(2))+' · '+note.duration+' beats'"></span>
              </div>
            </div>
            <div class="rhythm-compare-line">
              <span>After</span>
              <div class="rhythm-compare-lane" :class="{'rhythm-compare-empty':!row.after.length}" :title="'Proposed score notes in measure '+(row.bar+1)">
                <span v-for="(note,i) in row.after" :key="'after-'+i" class="rhythm-compare-note after" :class="{'is-accented':note.accent}" :style="{left:100*(note.start-row.bar*project.beats)/project.beats+'%',width:100*Math.min(note.duration,project.beats-(note.start-row.bar*project.beats))/project.beats+'%',top:rhythmPreviewNoteTop(note,row.after)+'px'}" :title="midiName(note.pitch)+' · beat '+Number((note.start-row.bar*project.beats+1).toFixed(2))+' · '+note.duration+' beats'"></span>
              </div>
            </div>
          </div>
        </div>
        <div v-if="rhythmPreviewPageCount>1" class="rhythm-compare-pages">
          <button type="button" class="secondary" :disabled="rhythmPreviewPage===0" @click="rhythmPreviewPage=Math.max(0,rhythmPreviewPage-1)">← Previous</button>
          <span>{{rhythmPreviewPage+1}} / {{rhythmPreviewPageCount}}</span>
          <button type="button" class="secondary" :disabled="rhythmPreviewPage>=rhythmPreviewPageCount-1" @click="rhythmPreviewPage=Math.min(rhythmPreviewPageCount-1,rhythmPreviewPage+1)">Next →</button>
        </div>
      </div>
      <button type="button" class="primary rhythm-apply" :disabled="capturePlaying||rhythmAuditionPlaying!==null||!rhythmTargets.length||!rhythmPattern.length||!rhythmMeasures.length" @click="applyRhythmSelection">Apply proposed rhythm to selected parts</button>
      <p class="hint rhythm-apply-safety">Changes are protected in the score and can be undone. Melody parts and overwriting protected measures still require confirmation.</p>
      <p v-if="rhythmFeedback" class="rhythm-feedback" role="status">{{rhythmFeedback}}</p>
    </div>
  </div>
</section>
<section v-else-if="active==='notes'" ref="noteEditorRegion" class="note-editor-section" tabindex="-1" :class="{'note-focus-mode':noteFocusMode,'note-focus-more-open':noteFocusMore,'note-focus-has-selection':noteFocusMode&&noteEditorTab==='notes'&&!!selectedEvent}" @keydown="handleNoteEditorKey">
  <div class="note-unified-toolbar" :class="noteFocusMode?'note-focus-toolbar':'compact-note-toolbar'" role="toolbar" :aria-label="noteFocusMode?'Focused note editor controls':'Note editing workspace'">
    <div class="note-toolbar-part">
      <strong v-if="noteFocusMode" class="note-focus-identity">{{rosterDisplayName(noteInst)}} · {{project.bars[selectedBar].section}} · {{instrumentSkillShort(noteInst)}}</strong>
      <label v-else><span class="note-part-caption">Instrument</span><select v-model="noteInst" :disabled="captureRecording&&captureInputSource==='midi'" @change="openNoteEditor(noteInst,selectedBar)"><option v-for="inst in activeRoster" :key="inst" :value="inst">{{rosterDisplayName(inst)}}</option></select></label>
      <label class="note-edition-picker"><span class="note-part-caption">Edition</span>
        <span class="note-edition-summary" aria-hidden="true">
          <span v-if="noteFocusMode" class="note-edition-instrument">{{rosterDisplayName(noteInst)}}</span>
          <span class="note-edition-level">{{instrumentDifficulty(noteInst)}}</span>
          <AppIcon name="chevron-down"/>
        </span>
        <select :disabled="captureRecording&&captureInputSource==='midi'" :value="instrumentDifficulty(noteInst)" :aria-label="'Active difficulty for '+rosterDisplayName(noteInst)" @change="switchDifficultyEdition(noteInst,($event.target as HTMLSelectElement).value as Difficulty)"><option v-for="level in EDITION_LEVELS" :key="level" :value="level">{{editionDescription(noteInst,level)}}</option></select></label>
    </div>
    <div class="note-toolbar-transport" role="group" aria-label="Measure selection and loop">
      <MeasureRangeControl :measures="project.bars" :from="noteLoopFrom" :to="noteLoopTo" :disabled="noteLoopPlaying||capturePlaying||!!quickDraft" compact collapsible @change="setNoteEditorMeasureRange"/>
      <button type="button" class="note-loop-toggle" :class="noteLoopPlaying?'play':'primary'" :aria-pressed="noteLoopPlaying" @click="toggleNoteLoop">{{noteLoopPlaying?'■ Stop':independentNoteLoop?'▶ Loop '+independentNoteLoopFrom+'–'+independentNoteLoopTo:'▶ Loop'}}</button>
    </div>
    <div class="note-toolbar-actions">
      <button v-if="noteFocusMode" type="button" class="secondary note-focus-close note-history-control" @click="exitNoteFocusMode" aria-label="Exit focused note editor" title="Exit focused note editor"><AppIcon name="minimize" class="note-history-icon"/><span class="note-history-label">↙ Exit focus</span></button>
      <button v-else type="button" class="secondary note-map-control" @click="returnToMap" aria-label="Back to arrangement map" title="Back to arrangement map"><AppIcon name="arrow-left" class="note-history-icon"/><span class="note-history-label">← Map</span></button>
      <button type="button" class="secondary note-history-control" :disabled="!undoHistory.length" @click="restoreHistory('undo')" aria-label="Undo" title="Undo last project edit"><AppIcon name="undo" class="note-history-icon"/><span class="note-history-label">↶ Undo</span></button>
      <button type="button" class="secondary note-history-control" :disabled="!redoHistory.length" @click="restoreHistory('redo')" aria-label="Redo" title="Redo last undone edit"><AppIcon name="redo" class="note-history-icon"/><span class="note-history-label">↷ Redo</span></button>
      <button type="button" class="secondary note-settings-icon" @click="noteSettingsOpen=!noteSettingsOpen" :aria-expanded="noteSettingsOpen" aria-controls="note-settings-popup" aria-label="Note editor settings" title="Note editor settings"><AppIcon name="settings"/></button>
      <button v-if="!noteFocusMode" type="button" class="secondary note-focus-enter" @click="enterNoteFocusMode" aria-label="Expand note editor to full screen" title="Expand note editor to full screen"><AppIcon name="maximize" class="note-history-icon"/><span class="note-history-label">⛶ Focus</span></button>
      <button v-if="!noteFocusMode&&noteInst.startsWith('Voice')" type="button" class="secondary" @click="shiftVoicePhraseFromLead(selectedBar,true)">Shift notes + lyrics…</button>
    </div>
    <span v-if="noteFocusMode&&noteLoopPlaying" class="note-focus-playing" role="status">Playing measure {{noteLoopMeasure>=0?noteLoopMeasure+1:'…'}} · beat {{noteLoopBeat>=0?noteLoopBeat+1:'…'}}</span>
  </div>
  <div v-if="noteSettingsOpen" id="note-settings-popup" class="note-settings-backdrop" @click.self="noteSettingsOpen=false" @keydown.esc.stop.prevent="noteSettingsOpen=false" @keydown.tab="trapNoteSettingsTab"><div class="note-settings-dialog" role="dialog" aria-modal="true" tabindex="-1" aria-label="Note editor settings"><div class="note-settings-title"><strong>Note editor settings</strong><button type="button" class="secondary" @click="noteSettingsOpen=false">✕ Close</button></div><div class="note-tools-bar" aria-label="Note editor controls">
      <details class="note-independent-loop"><summary>Independent playback range</summary><label><input type="checkbox" v-model="independentNoteLoop" :disabled="noteLoopPlaying||capturePlaying" @change="independentNoteLoopFrom=noteLoopFrom;independentNoteLoopTo=noteLoopTo"/> Override working range for loop playback</label><MeasureRangeControl v-if="independentNoteLoop" :measures="project.bars" :from="independentNoteLoopFrom" :to="independentNoteLoopTo" :disabled="noteLoopPlaying||capturePlaying" compact @change="(from,to)=>{independentNoteLoopFrom=from;independentNoteLoopTo=to}"/></details>
  <div class="note-tools-group note-tools-entry-group" aria-label="Note entry"><div class="note-editor-controls">
      <label v-if="midiSupported"><input type="checkbox" v-model="midiStepEntry" @change="midiStepEntry?enableEditorMidi():cancelMidiStep()"/> MIDI chord step entry at selected beat</label><label>Rhythm preset for snapping<select :value="noteRhythmPreset" @change="selectRhythmPreset(($event.target as HTMLSelectElement).value)"><option value="auto">Auto · follow applied rhythm</option><option value="off">Off · free timing</option><option v-for="preset in rhythmPresets" :key="preset.id" :value="preset.id">{{preset.label}}</option></select></label>
      <label>Drag snap resolution<select v-model.number="noteStep"><option :value="1">Quarter note</option><option :value="0.5">Eighth note</option><option :value="0.25">Sixteenth note</option><option :value="1/3">Eighth triplet</option><option :value="1/6">Sixteenth triplet</option></select></label>
      <label>New note duration<select v-model="noteLength"><option value="auto">Auto (written rhythm)</option><option v-for="d in [0.25,0.5,0.75,1,1.5,2,3,4]" :key="d" :value="d">{{d}} beat{{d===1?'':'s'}}</option><option :value="1/6">Sixteenth triplet</option><option :value="1/3">Eighth triplet</option><option :value="2/3">Quarter triplet</option><option :value="4/3">Half triplet</option></select></label>
      <label>New note articulation<select v-model="newNoteArticulation"><option value="inherit">Use measure setting</option><option value="staccato">Staccato · (dot, short playback)</option><option value="marcato_staccato">Marcato &gt; (accented attack)</option><option value="legato">Legato</option></select></label>
      <label>Pitch labels<select v-model="editorAccidentals"><option value="auto">Follow key signature</option><option value="sharp">Use sharps (♯)</option><option value="flat">Use flats (♭)</option></select></label>
      <label><input type="checkbox" v-model="auditionEnabled"/> Play notes when editing</label>
    </div>
</div>
  <div class="note-tools-group note-tools-range-group" aria-label="Pitch range and octave"><div class="note-view-range-controls" aria-label="Visible pitch range">
      <label>Lowest note<select v-model.number="noteViewStart" @change="changeNoteViewStart"><option v-for="pitch in noteViewOptions" :key="pitch" :value="pitch">{{midiName(pitch)}}</option></select></label>
      <label>Highest note<select v-model.number="noteViewEnd" @change="changeNoteViewEnd"><option v-for="pitch in noteViewOptions" :key="pitch" :value="pitch">{{midiName(pitch)}}</option></select></label>
      <span class="hint">Visible pitch range · {{midiName(noteViewStart)}}–{{midiName(noteViewEnd)}}</span>

  <div class="note-editor-actions"><template v-if="noteInst==='Piano'&&!noteViewCustom"><button class="secondary" @click="shiftPianoRegister('treble',-12)">Treble ↓ octave</button><button class="secondary" @click="shiftPianoRegister('treble',12)">Treble ↑ octave</button><button class="secondary" @click="shiftPianoRegister('bass',-12)">Bass ↓ octave</button><button class="secondary" @click="shiftPianoRegister('bass',12)">Bass ↑ octave</button></template><template v-else><button class="secondary" @click="shiftNoteView(-12)">↓ Lower octave</button><button class="secondary" @click="shiftNoteView(12)">↑ Higher octave</button></template></div>
  <div v-if="noteInst==='Piano'" class="piano-split-setting"><label>Split between piano staves (notes at or above this pitch use treble)<select v-model.number="pianoSplit"><option v-for="pitch in [55,57,59,60,62,64,65,67]" :key="pitch" :value="pitch">{{midiName(pitch)}} · MIDI {{pitch}}</option></select></label><span class="hint">Affects piano editor and MusicXML clef assignment, not note pitches or sounding notes.</span></div>

  </div>
  </div>
  <div class="note-tools-group note-tools-measure-group" aria-label="Measure actions"><div class="note-measure-actions"><button class="secondary" @click="clearNoteMeasure">Clear this measure</button><button class="secondary" @click="restoreNoteMeasure">Restore generated measure</button></div></div>
</div>
</div></div>
  <div v-if="noteEditorTab==='notes'||noteEditorTab==='score'" class="note-quick-tools musical-edit-tools" role="group" aria-label="Musical editing commands">
   <div class="musical-edit-row musical-mode-row">
    <button v-for="mode in (['select','create','erase'] as const)" :key="mode" type="button" class="secondary" :aria-pressed="quickMode===mode" @click="setQuickMode(mode)">{{mode==='select'?'Select':mode==='create'?'Create':'Erase'}}</button>
    <select v-model="quickScope" aria-label="Selection scope" title="Notes or measures in the working range"><option value="notes">Notes</option><option value="measures">Measures</option></select>
    <button v-if="quickScope==='notes'" type="button" class="secondary" :aria-pressed="multiNoteMode" @click="multiNoteMode=!multiNoteMode;multiNoteKeys=selectedEvent?[quickNoteKey(selectedEvent)]:[]">{{multiNoteMode?'Done selecting':'Select notes'}}</button>
    <span v-if="quickSelectionCount" class="quick-note-count" role="status">{{quickSelectionCount}} {{quickScope==='notes'?'notes':'measures'}} selected</span>
    <label><input type="checkbox" v-model="quickPreview"/> Preview</label>
    <label v-if="quickGuitarCommands"><input type="checkbox" v-model="quickGuitarIncludeProtected" :disabled="!!quickDraft"/> Include protected guitar material</label>
    <button type="button" class="secondary" :aria-pressed="quickSplit" @click="quickSplit=!quickSplit">Split</button>
   </div>
   <div class="musical-edit-row musical-desktop-actions">
    <select v-model="quickNoteCategory" aria-label="Quick edit type"><option v-for="category in quickCategories" :key="category.id" :value="category.id">{{category.label}}</option></select>
    <template v-if="quickNoteCategory==='create'">
     <select v-model="quickRole" aria-label="Creation role"><option value="inherit">Current role</option><option v-for="role in roles" :key="role" :value="role">{{role}}</option></select>
     <label>Pitch <input type="number" v-model.number="quickPitch" :min="noteCtx.range[0]" :max="noteCtx.range[1]"/></label>
     <label>Beat <input type="number" v-model.number="quickBeat" min="1" :max="project.beats" :step="noteStep"/></label>
    </template>
    <button v-for="action in quickNoteActions" :key="action.value" type="button" class="secondary quick-note-action" :title="action.title" :aria-label="action.title" :disabled="!!quickDraft||(!quickActionSelectionCount&&!(quickNoteCategory==='create'&&action.value==='insert'))" @click="applyQuickNote(action.value)"><svg v-if="quickNoteCategory==='bow'&&['down','up','plan-down','plan-up'].includes(action.value)" class="bow-mark-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path v-if="action.value==='down'||action.value==='plan-down'" d="M5 5h14v4H5z M5 9h2v10H5z M17 9h2v10h-2z" fill="currentColor"/><path v-else d="M5 5l7 14 7-14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="miter" stroke-linecap="square"/></svg><template v-else>{{action.label}}</template></button>
    <button v-if="quickMode==='erase'" type="button" class="secondary" :disabled="!quickSelectionCount||!!quickDraft" @click="applyQuickNote('delete',undefined,undefined,'structure')">Erase selection</button>
   </div>
   <div class="musical-compact-controls">
    <div class="musical-compact-selectors">
     <select :value="quickMode" aria-label="Interaction mode" :disabled="!!quickDraft" @change="setQuickMode(($event.target as HTMLSelectElement).value as 'select'|'create'|'erase')"><option value="select">Select</option><option value="create">Create</option><option value="erase">Erase</option></select>
     <select v-model="quickScope" aria-label="Editing target" title="Notes or measures in the working range" :disabled="!!quickDraft"><option value="notes">Notes</option><option value="measures">Measures</option></select>
     <select v-model="quickNoteCategory" aria-label="Action category" :disabled="!!quickDraft"><option v-for="category in quickCategories" :key="category.id" :value="category.id">{{category.label}}</option></select>
     <div ref="tabletActionSlot" class="musical-tablet-action-slot">
      <select v-show="!tabletInlineActions" ref="tabletActionSelect" v-model="compactQuickAction" aria-label="Musical action" :disabled="!!quickDraft" @change="quickParametersOpen=quickNoteCategory==='create'"><option value="" disabled>Action…</option><option v-for="action in quickNoteActions" :key="action.value" :value="action.value">{{action.label}}</option></select>
      <div ref="tabletActionButtons" class="musical-inline-actions" :class="{'actions-fit':tabletInlineActions}" :inert="!tabletInlineActions" :aria-hidden="!tabletInlineActions" role="group" aria-label="Actions for category">
       <button v-for="action in quickNoteActions" :key="action.value" type="button" class="secondary quick-note-action" :title="action.title" :aria-label="action.title" :disabled="!!quickDraft||!quickActionSelectionCount" @click="applyQuickNote(action.value)"><svg v-if="quickNoteCategory==='bow'&&['down','up','plan-down','plan-up'].includes(action.value)" class="bow-mark-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path v-if="action.value==='down'||action.value==='plan-down'" d="M5 5h14v4H5z M5 9h2v10H5z M17 9h2v10h-2z" fill="currentColor"/><path v-else d="M5 5l7 14 7-14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="miter" stroke-linecap="square"/></svg><template v-else>{{action.label}}</template></button>
      </div>
     </div>
     <details class="musical-compact-options" @keydown.esc="closeCompactSelectionOptions"><summary aria-label="Selection options" title="Selection options"><AppIcon name="ellipsis"/></summary><div class="musical-edit-row">
      <button v-if="quickScope==='notes'" type="button" class="secondary" :aria-pressed="multiNoteMode" @click="multiNoteMode=!multiNoteMode;multiNoteKeys=selectedEvent?[quickNoteKey(selectedEvent)]:[]">{{multiNoteMode?'Done selecting':'Select notes'}}</button>
      <label><input type="checkbox" v-model="quickPreview"/> Preview</label>
    <label v-if="quickGuitarCommands"><input type="checkbox" v-model="quickGuitarIncludeProtected" :disabled="!!quickDraft"/> Include protected guitar material</label>
      <button type="button" class="secondary" :aria-pressed="quickSplit" @click="quickSplit=!quickSplit">Split</button>
      <button v-if="quickMode==='erase'" type="button" class="secondary" :disabled="!quickSelectionCount||!!quickDraft" @click="applyQuickNote('delete',undefined,undefined,'structure')">Erase selection</button>
      <span v-if="quickSelectionCount" class="quick-note-count" aria-hidden="true">{{quickSelectionCount}} {{quickScope==='notes'?'notes':'measures'}} selected</span>
     </div></details>
    </div>
    <span class="musical-selection-count" role="status">{{quickSelectionCount}} {{quickScope==='notes'?'notes':'measures'}} selected</span>
    <div v-if="!tabletInlineActions&&compactQuickAction" class="musical-compact-run">
     <button v-if="quickNoteCategory==='create'" type="button" class="secondary" :aria-expanded="quickParametersOpen" @click="quickParametersOpen=!quickParametersOpen">Params</button>
     <button ref="compactRunButton" type="button" class="primary" :disabled="!!quickDraft||!quickNoteActions.some(a=>a.value===compactQuickAction)||(!quickActionSelectionCount&&!(quickNoteCategory==='create'&&compactQuickAction==='insert'))" @click="applyQuickNote(compactQuickAction)">{{quickPreview||guitarScoreEdit(quickNoteCategory,compactQuickAction)?'Preview':'Run'}}</button>
    </div>
    <div v-if="quickParametersOpen&&quickNoteCategory==='create'&&compactQuickAction" class="musical-edit-row">
     <select v-if="compactQuickAction!=='insert'" v-model="quickRole" aria-label="Creation role"><option value="inherit">Current role</option><option v-for="role in roles" :key="role" :value="role">{{role}}</option></select>
     <template v-else><label>Pitch <input type="number" v-model.number="quickPitch" :min="noteCtx.range[0]" :max="noteCtx.range[1]"/></label><label>Beat <input type="number" v-model.number="quickBeat" min="1" :max="project.beats" :step="noteStep"/></label></template>
    </div>
   </div>
   <div v-if="quickMode==='create'" class="musical-edit-row">
    <label>Brush <select v-model="quickBrush" aria-label="Musical brush" :disabled="!!quickDraft"><option value="">Single notes</option><option v-for="brush in quickBrushOptions" :key="brush.id" :value="brush.id">{{brush.label}}</option></select></label>
    <template v-if="quickBrush">
     <label><input v-model="quickBrushReplace" type="checkbox" :disabled="!!quickDraft"/> Replace editable notes</label>
     <button type="button" class="secondary" :disabled="!!quickDraft" @click="brushVisibleRange">Brush visible range</button>
     <small>Drag across the grid or score to draw a phrase.</small>
    </template>
   </div>
   <div v-if="quickDraft&&!draggingNote" class="musical-edit-row musical-preview-row" role="status">
    <strong>Preview · {{quickDraft.result.description}}</strong>
    <small v-if="quickPreviewMarks?.before.length||quickPreviewMarks?.after.size" class="musical-preview-legend">+ Added · ~ Changed · ◌ Original · × Removed</small>
    <small v-if="quickDraft.result.warnings.length">{{quickDraft.result.warnings.join('. ')}}</small>
    <label><input v-model="quickAuditionAccompaniment" type="checkbox"/> With accompaniment</label>
    <button type="button" class="secondary" @click="auditionQuickDraft">{{quickAuditionPlaying?'Stop':'▶ Audition'}}</button>
    <button type="button" class="secondary" @click="quickDraft=null">Cancel</button><button type="button" class="primary" @click="commitQuickDraft">Apply</button>
   </div>
  </div>
  <div class="note-subtabs" role="tablist" aria-label="Instrument note editor tools" @keydown="handleNoteTabKey">
    <button id="note-tab-notes" type="button" role="tab" :aria-selected="noteEditorTab==='notes'" :tabindex="noteEditorTab==='notes'?0:-1" aria-controls="note-panel-notes" :class="{selected:noteEditorTab==='notes'}" @click="setNoteEditorTab('notes')">Edit</button>
    <button id="note-tab-score" type="button" role="tab" :aria-selected="noteEditorTab==='score'" :tabindex="noteEditorTab==='score'?0:-1" aria-controls="note-panel-score" :class="{selected:noteEditorTab==='score'}" @click="setNoteEditorTab('score')">Score</button>
    <button id="note-tab-capture" type="button" role="tab" :aria-selected="noteEditorTab==='capture'" :tabindex="noteEditorTab==='capture'?0:-1" aria-controls="note-panel-capture" :class="{selected:noteEditorTab==='capture'}" @click="setNoteEditorTab('capture')">Record</button>
    <button id="note-tab-figures" type="button" role="tab" :aria-selected="noteEditorTab==='figures'" :tabindex="noteEditorTab==='figures'?0:-1" aria-controls="note-panel-figures" :class="{selected:noteEditorTab==='figures'}" @click="setNoteEditorTab('figures')">Figures</button>
    <button id="note-tab-expression" type="button" role="tab" :aria-selected="noteEditorTab==='expression'" :tabindex="noteEditorTab==='expression'?0:-1" aria-controls="note-panel-expression" :class="{selected:noteEditorTab==='expression'}" @click="setNoteEditorTab('expression')">Dynamics</button>
  </div>
  <section id="note-panel-score" v-show="noteEditorTab==='score'||quickSplit" role="tabpanel" aria-labelledby="note-tab-score" tabindex="0">
    <ScorePreview v-if="noteEditorTab==='score'||quickSplit" :project="quickDraft?.result.project??project" :score="quickDisplayScore" :instrument="noteInst" :from-measure="noteLoopFrom" :to-measure="noteLoopTo" :selected-note="multiNoteMode||quickDraft||quickScope!=='notes'?undefined:selectedEvent" :selected-notes="quickDraft||multiNoteMode||quickScope!=='notes'?Array.from(quickSelectedDisplayNotes):undefined" :entry-mode="quickMode==='create'&&!quickDraft&&!quickBrushActive" :brush-mode="quickBrushActive" @brush="brushFromSurface" :entry-step="noteStep" :preview-marks="quickPreviewMarks" :workspace-viewport="scoreWorkspaceViewport" @viewport="beat=>setNoteWorkspaceViewport(beat,'score')" :move-mode="quickMode==='select'&&quickScope==='notes'&&!quickDraft&&!multiNoteMode&&!mergeAnchor" @insert-at="insertFromScore" @move-note="moveScoreNote" @select="selectScoreNote" @edit="editScoreSelection" @range="selectQuickRange" @edit-range="(first,last)=>editScoreRange(noteInst,first,last)" />
  </section>
  <section id="note-panel-capture" v-show="noteEditorTab==='capture'" role="tabpanel" aria-labelledby="note-tab-capture">
    <RecordFocusView :open="captureFullscreen" :title="rosterDisplayName(noteInst)" @exit="setCaptureFullscreen(false,true,true)">
      <RecordInputSettings v-model:source="captureInputSource" v-model:speed="captureSpeed"
       v-model:recording-shift="captureTranspose" :playing="capturePlaying" :microphone-starting="microphoneStarting"
       :microphone-monitoring="microphoneMonitoring" :midi-supported="midiSupported" :midi-connected="!!midiInputId"
       :bandoneon="!!captureBandoneonLayout" :voice="isMelodicPart(noteInst)" @connect-midi="enableEditorMidi" @test-microphone="recordFromMicrophone(true)"/>
      <LiveCaptureTransport kind="melody" :playing="capturePlaying" :recording="captureRecording" :loop="captureLoopEnabled"
        :hide-metronome="captureInputSource==='microphone'" :silent-record="captureInputSource==='microphone'&&!(microphoneHeadphones&&(microphoneBacking||microphoneMetronome))"
        :metronome="captureMetronome" :count-in="captureCountIn"
        :auditioning="captureAuditioning" :can-audition="!capturePlaying&&!microphoneStarting&&captureDisplayedNotes.length>0"
        @audition="toggleCaptureAudition"
        :status="midiCaptureStarting?'Connecting MIDI… press Record again to cancel':captureAuditioning?'Auditioning take':captureRecording?(captureCountingIn?'Count-in · '+(capturePlayBeat+1)+'/'+project.beats:'Rec · m'+(capturePlayBar+1)+' beat '+(capturePlayBeat+1)+studioRecordStatus):capturePlaying?'Play · m'+(capturePlayBar+1)+' beat '+(capturePlayBeat+1):'Measures '+(captureFirst+1)+'–'+(captureLast+1)+' · '+melodyCaptureTaps.length+' notes'"
        @play="toggleCapturePlay" @record="toggleCaptureRecord" @loop="captureLoopEnabled=!captureLoopEnabled"
        @metronome="captureMetronome=!captureMetronome" @count-in="captureCountIn=!captureCountIn">
        <template #extras>
         <button v-if="captureInputSource==='microphone'" type="button" class="capture-enlarge-button capture-headphones-button"
          aria-label="Headphones" :aria-pressed="microphoneHeadphones" :disabled="microphoneOutputLocked"
          :title="microphoneHeadphones?'Turn off headphone output':'Enable audio cues with headphones'" @click="toggleMicrophoneHeadphones"><AppIcon name="headphones"/> <span>Headphones</span></button>
         <div v-if="captureInputSource!=='microphone'&&(captureFingerboardRows.length||captureBandoneonLayout)" class="capture-layout-switch" role="group" aria-label="Live input layout">
           <button v-if="captureFingerboardRows.length" type="button" :class="{selected:captureInputLayout==='fingerboard'}" :aria-pressed="captureInputLayout==='fingerboard'" @click="setCaptureSurface('fingerboard')">Strings</button>
           <button v-if="captureBandoneonLayout" type="button" :class="{selected:captureShowsBandoneon}" :aria-pressed="captureShowsBandoneon" @click="setCaptureSurface('bandoneon')">Bandoneon</button>
           <button type="button" :class="{selected:captureShowsKeys}" :aria-pressed="captureShowsKeys" @click="setCaptureSurface('keyboard')">{{captureBandoneonLayout?'Piano':'Keys'}}</button>
          <button v-if="!captureFullscreen&&compactExpressiveAvailable" type="button" :aria-pressed="compactExpressiveRecord" :class="{selected:compactExpressiveRecord}" :disabled="capturePlaying"
           @click="compactExpressiveRecord=!compactExpressiveRecord">{{compactExpressiveRecord?'✓ Expressive input':'Legacy input'}}</button>
          <BandoneonViewOptions v-if="captureShowsBandoneon" :disabled="capturePlaying||captureHeldButtons.length>0"/>
         </div>
         <button v-if="!captureFullscreen" ref="captureFocusButton" type="button" class="capture-enlarge-button"
          aria-label="Full-screen recording" title="Full-screen recording" @click="setCaptureFullscreen(true)"><AppIcon name="maximize"/></button>
         <button v-else type="button" class="secondary capture-review-shortcut" aria-label="Stop and review recorded notes" title="Stop and review recorded notes"
          :disabled="!capturePlaying&&!melodyCaptureTaps.length&&!rawPitchFrames.length" @click="openCaptureReviewFromFocus"><AppIcon name="list-check"/> Review take</button>
        </template>

        <template #settings>
         <div class="capture-settings-grid">
          <label>Recording mode<select aria-label="Recording mode" v-model="captureTakeMode" :disabled="capturePlaying"><option value="new">New take</option><option value="overdub">Overdub</option><option value="replace">Replace armed region</option></select></label>
          <label class="capture-setting-check"><input aria-label="Punch in/out" type="checkbox" v-model="studioPunch" :disabled="capturePlaying"/> Punch in/out</label>
          <template v-if="studioPunch"><label>Punch in (beats from range start)<input type="number" min="0" step=".125" v-model.number="studioPunchStart" :disabled="capturePlaying"/></label>
           <label>Punch out (beats from range start)<input type="number" min=".125" step=".125" v-model.number="studioPunchEnd" :disabled="capturePlaying"/></label></template>
          <label v-if="captureInputSource!=='microphone'" class="capture-setting-check"><input type="checkbox" v-model="studioMuteBacking" :disabled="capturePlaying"/> Mute backing while recording</label>
          <p class="hint">New take keeps the score unchanged. Save it as an alternative, or choose Apply to overdub it. Replace only affects the armed region.</p>
          <CaptureTimingControls v-if="captureInputSource!=='microphone'" v-model:onset="captureQuantize" v-model:duration="captureDurationQuantize" auto :disabled="capturePlaying"/>
          <CaptureTimingControls v-else v-model:onset="pitchProcessing.onsetGridBeats" v-model:duration="pitchProcessing.durationGridBeats" :disabled="capturePlaying||microphoneListening||microphoneStarting"/>
          <label>Latency correction (ms)<input type="number" min="0" max="300" step="10" v-model.number="captureLatency"/></label>
          <label v-if="captureInputSource==='microphone'" for="capture-mic-sensitivity">Sensitivity · {{microphoneSensitivity}}%<input id="capture-mic-sensitivity" type="range" min="0" max="100" step="5" v-model.number="microphoneSensitivity" aria-label="Microphone sensitivity"/></label>
         </div>
         <p v-if="captureInputSource==='microphone'" class="hint">Increase sensitivity for quiet input; reduce it if noise produces notes.</p>
         <template v-else>
          <p class="hint">Start and duration grids are independent. Raw keeps performed timing; short taps have a provisional duration. Use Snapped under Review take to try these settings without changing the draft.</p>
          <label v-if="noteInst.startsWith('Violin')&&captureInputLayout==='fingerboard'&&!expressiveRecordFamily">Violin finger gesture<select v-model="captureViolinMode"><option value="auto">Auto · note / slide / vibrato / sirena</option><option value="notes">Notes only</option><option value="slide">Slide into final note</option><option value="vibrato">Mark vibrato</option></select></label>
          <div v-if="!expressiveRecordFamily&&captureInputLayout==='fingerboard'&&captureFingerboardRows.length" class="capture-fret-settings">
            <label>{{captureIsGuitar?'First fret':'First semitone'}}<select v-model.number="captureFretStart"><option v-for="start in Math.max(1,captureMaxFret+2-captureFretCount)" :key="start-1" :value="start-1">{{start===1?'Open strings':start-1}}</option></select></label>
            <label>{{captureIsGuitar?'Visible fret positions':'Visible semitones'}}<select :value="captureFretCount" @change="updateCaptureFretCount"><option v-for="count in captureFretCounts" :key="count" :value="count">{{count===captureMaxFret+1?(captureIsGuitar?'All frets':'Full 2 octaves'):count}}</option></select></label>
          </div>
          <label v-if="capturePianoPart&&captureInputSource==='instrument'" class="capture-setting-check"><input v-model="useExpressivePiano" type="checkbox" :disabled="capturePlaying"/> Expressive piano input</label>
          <div v-show="captureShowsKeys" class="capture-keyboard-settings">
            <label class="capture-setting-check"><input type="checkbox" :checked="captureAutoFit" @change="setCaptureAutoFit(($event.target as HTMLInputElement).checked)"/> Fit available width</label>
            <button type="button" class="secondary" @click="showAllPianoKeys">{{noteInst==='Piano'?'Show all 88 keys (scroll)':'Show full instrument range (scroll)'}}</button>
            <label>Start note<select v-model.number="captureStartPitch" aria-label="Start note" @change="changeCaptureKeyboardStart"><option v-for="pitch in capturePitchOptions" :key="pitch" :value="pitch">{{midiName(pitch)}}</option></select></label>
            <label>End note<select v-model.number="captureEndPitch" aria-label="End note" @change="changeCaptureKeyboardEnd"><option v-for="pitch in capturePitchOptions" :key="pitch" :value="pitch">{{midiName(pitch)}}</option></select></label>
            <label>Rhythm pad pitch<select v-model.number="capturePitch" aria-label="Rhythm pad pitch"><option v-for="pitch in capturePitchOptions" :key="pitch" :value="pitch">{{midiName(pitch)}}</option></select></label>
          </div>
         </template>
          <details class="capture-recording-help"><summary>Recording help</summary>
           <p v-if="captureInputSource==='microphone'" class="hint">Test microphone tunes without recording. The large note is the pitch you sing or play; Score is the note that will be saved. Recording key shifts headphone backing and count-in harmony; captured notes return to the score key. Audio is processed locally; only note and pitch data are kept.</p>
           <p class="hint">Play auditions the selected measures. Record captures a draft; Loop repeats. Each pass replaces the draft unless Overdub is selected. Review before Apply.</p>
          </details>
        </template>
      </LiveCaptureTransport>
      <div v-if="captureInputSource==='microphone'" class="mic-record-output" role="group" aria-label="Microphone recording audio">
       <template v-if="microphoneHeadphones">
        <label><input type="checkbox" v-model="microphoneBacking" :disabled="microphoneOutputLocked"/> Backing track</label>
        <label><input type="checkbox" v-model="microphoneMetronome" :disabled="microphoneOutputLocked"/> Audible metronome</label>
        <span>{{!microphoneBacking&&!microphoneMetronome?'Both cues are off. Follow the beat guide.':captureRecording?'Stop the take before unplugging headphones.':'Use headphones to keep playback out of the microphone.'}}</span>
       </template>
       <span v-else>Silent recording · follow the beat guide. Using headphones? Turn on <strong>Headphones</strong> above.</span>
      </div>
      <PracticeRecordingBeat v-if="microphoneBeatTick" :tick="microphoneBeatTick" :beats="project.beats" prominent/>
      <MicrophoneTuner v-if="captureInputSource==='microphone'" :estimate="microphoneEstimate" :input-db="microphoneInputDb"
        :active="microphoneListening" :score-shift-semitones="microphoneDisplayShift" :threshold-db="microphoneThresholdDb" :reference-hz="captureReferenceHz"/>
      <GuitarStringTuner v-if="captureInputSource==='microphone'&&captureIsGuitar&&!captureRecording" :reference-hz="captureReferenceHz" :active="microphoneListening" :frequency="microphoneEstimate?.frequency??null"/>
      <p v-if="captureInputSource==='microphone'&&microphoneStatus" class="capture-feedback" role="status">{{microphoneStatus}}</p>
      <div v-if="captureInputSource==='microphone'||rawPitchFrames.length" class="capture-pitch-data" role="group" aria-label="Raw microphone pitch data">
        <span>Pitch data · <strong>{{rawPitchFrames.length}}</strong> frames</span>
        <button type="button" class="secondary" :disabled="microphoneListening||microphoneStarting||!rawPitchFrames.length" @click="copyRawPitch"><AppIcon name="copy"/> Copy pitch data</button>
        <button type="button" class="secondary" :disabled="microphoneListening||microphoneStarting||!rawPitchFrames.length" @click="saveRawPitch" title="Download pitch data as a JSON file"><AppIcon name="file-down"/> Save JSON file</button>
        <label class="capture-pitch-import">Load raw pitch JSON <input type="file" accept=".json,application/json" :disabled="capturePlaying||microphoneListening||microphoneStarting" @change="loadRawPitchJson" aria-label="Load raw microphone pitch JSON"/></label>
        <details @toggle="rawPitchJsonOpen=($event.target as HTMLDetailsElement).open">
          <summary>JSON</summary>
          <textarea v-if="rawPitchJsonOpen&&!microphoneListening&&!microphoneStarting&&rawPitchFrames.length" readonly rows="10" :value="rawPitchExport" aria-label="Raw microphone pitch timeline JSON"></textarea>
          <p v-else-if="rawPitchJsonOpen" class="hint">{{microphoneListening||microphoneStarting?'Stop the microphone to view or copy pitch data.':'Start Test microphone or Record to collect pitch data.'}}</p>
        </details>
        <p v-if="rawPitchTruncated" class="hint">Frame limit reached. This export contains the first {{rawPitchFrameLimit}} frames.</p>
        <p v-if="rawPitchCopyStatus" class="capture-feedback" role="status">{{rawPitchCopyStatus}}</p>
      </div>

      <details v-if="rawPitchSession?.mode==='recording'&&rawPitchFrames.length" class="capture-postprocess" open>
        <summary>Reprocess recorded pitch · {{pitchPreviewNotes.length}} proposed notes</summary>
        <p class="hint">The raw timeline stays unchanged. Try different settings, audition the proposal and correct note boundaries before using it as a draft. Count-in notes are excluded; opening rests are preserved.</p>
        <div class="capture-settings-grid">
          <label>Pitch estimate<select v-model="pitchProcessing.pitchMode" :disabled="microphoneListening||microphoneStarting"><option value="median">Median sustained pitch</option><option value="onset">Opening pitch</option></select></label>
          <label>Pitch tuning bias · {{pitchProcessing.pitchBiasCents>=0?'+':''}}{{pitchProcessing.pitchBiasCents}} cents
            <input type="range" min="-50" max="50" step="5" v-model.number="pitchProcessing.pitchBiasCents" :disabled="microphoneListening||microphoneStarting" aria-label="Pitch quantization tuning bias in cents"/>
          </label>
          <CaptureTimingControls v-model:onset="pitchProcessing.onsetGridBeats" v-model:duration="pitchProcessing.durationGridBeats" :disabled="microphoneListening||microphoneStarting"/>
          <label>Note separation<select v-model="pitchProcessing.separation" :disabled="microphoneListening||microphoneStarting">
            <option value="sensitive">Sensitive · more attacks</option><option value="balanced">Balanced</option><option value="conservative">Conservative · fewer fragments</option>
          </select></label>
          <label class="capture-setting-check"><input type="checkbox" v-model="pitchProcessing.detectVibrato" :disabled="microphoneListening||microphoneStarting"/> Annotate likely vibrato</label>
        </div>
        <div class="live-capture-actions" role="group" aria-label="Pitch reprocessing actions">
          <button type="button" class="secondary" :disabled="microphoneListening||microphoneStarting||capturePlaying" @click="reprocessPitchTake"><AppIcon name="refresh-cw"/> Reprocess with settings</button>
          <button type="button" class="secondary" :disabled="capturePlaying||pitchPreviewStale||!pitchPreviewNotes.length" @click="auditionPitchPreview"><AppIcon name="play"/> Audition with rests</button>
          <button type="button" class="primary" :disabled="capturePlaying||pitchPreviewStale||pitchPreviewOverlaps||!pitchPreviewNotes.length||!pitchPreviewRangeMatches" @click="usePitchPreviewAsDraft">Use preview as draft</button>
          <button type="button" class="secondary" :disabled="capturePlaying||!originalMicrophoneTake.length||!pitchPreviewRangeMatches" @click="restoreMicrophoneOriginal">Restore original take</button>
        </div>
        <p v-if="pitchPreviewStale" class="capture-feedback" role="status">Settings or raw input changed. Press Reprocess to update this preview; the current draft is untouched.</p>
        <p v-if="pitchPreviewOverlaps" class="capture-feedback" role="alert">Edited notes overlap. Adjust their timing before using this proposal.</p>
        <p v-if="!pitchPreviewRangeMatches" class="capture-feedback" role="status">Recording belongs to a different instrument or measure range. <button type="button" class="secondary" :disabled="capturePlaying" @click="selectRecordedPitchRange">Select recorded instrument and measures</button></p>
        <p v-if="pitchPostprocessStatus" class="hint" role="status">{{pitchPostprocessStatus}}</p>
        <div v-if="!pitchPreviewStale&&pitchPreviewNotes.length" class="capture-postprocess-notes" aria-label="Editable proposed notes">
          <div v-for="n in pitchPreviewDisplay" :key="n.index" class="capture-postprocess-note">
            <button type="button" class="secondary" :disabled="capturePlaying" @click="auditionPitchPreviewNote(n)" :title="'Audition '+midiName(n.pitch)">
              M{{n.measure}} · beat {{n.beat}} · <strong>{{midiName(n.pitch)}}</strong> · {{Number(n.durationBeats.toFixed(3))}} beats
            </button>
            <small>{{n.intonationCents>0?'+':''}}{{n.intonationCents}}¢ · {{n.supportFrames}} frames{{n.vibrato?' · vibrato?':''}}</small>
            <button type="button" class="secondary" :disabled="capturePlaying" @click="editPitchPreviewNote(n.index)">Edit</button>
            <button type="button" class="secondary" :disabled="capturePlaying||n.durationBeats<0.25" @click="splitPitchPreviewNote(n.index)">Split</button>
            <button type="button" class="secondary" :disabled="capturePlaying" @click="togglePitchPreviewVibrato(n.index)">{{n.vibrato?'Unmark vibrato':'Mark vibrato'}}</button>
            <button type="button" class="secondary" :disabled="capturePlaying" @click="removePitchPreviewNote(n.index)" :aria-label="'Remove proposed note '+(n.index+1)">×</button>
          </div>
        </div>
        <p class="hint">Vibrato is an unverified suggestion from ~20 Hz pitch samples, not a sung-syllable detector. Repeated identical pitches may require Split; edit the reviewed draft before Apply to score. A new recording replaces the in-memory raw trace; save its JSON to keep it.</p>
      </details>
      <div v-if="noteInst.startsWith('Voice')" class="capture-vocal-phrase" aria-label="Vocal phrase to melody">
        <label>Lyric phrase<select :value="vocalPhraseSelection" :disabled="capturePlaying||!vocalCapturePhrases.length" aria-label="Choose vocal phrase (sets recording measures)" @change="selectVocalCapturePhrase(($event.target as HTMLSelectElement).value)">
          <option value="" disabled>{{vocalCapturePhrases.length?'Select a lyric phrase':'No lyric phrases'}}</option>
          <option v-for="(phrase,i) in vocalCapturePhrases" :key="i" :value="String(i)">Measures {{phrase.start}}–{{phrase.end}} · {{phrase.label}}</option>
        </select></label>
        <label class="capture-setting-check"><input type="checkbox" v-model="vocalAlignmentEnabled"/> Align lyrics on Apply</label>
      </div>
    <template v-if="captureInputSource!=='microphone'">
      <SmartPlayPanel v-if="captureInputSource==='instrument'&&!captureIsGuitar&&!showExpressivePiano&&expressiveRecordFamily!=='BowedStrings'&&expressiveRecordFamily!=='Melodic'" :project="project" :instrument="noteInst" :bar="smartRecordBar" :beat="smartRecordBeat"
        context="record" v-model:open="smartRecordOpen" v-model:settings="smartRecordSettings" v-model:direction="smartRecordDirection"
        :running="capturePlaying" :altered-guitar="recordGuitarSetupAltered" @transport="toggleSmartRecordTransport"
        @play="(pad,level)=>playSmartPad(noteInst,pad,level,'record')"/>
      <RecordGuitarCompasControl v-if="expressiveRecordFamily==='Guitar'&&!recordGuitarSetupAltered" v-model="recordGuitarCompas" :beats="project.beats" :playing="capturePlaying"/>
      <p v-else-if="expressiveRecordFamily==='Guitar'" class="hint">Assisted compás uses standard tuning without a capo. Manual playing and chord suggestions use your setup.</p>
      <DigitalInstrumentSurface v-if="expressiveRecordFamily" :key="noteInst" ref="expressiveRecordSurface"
       :family="expressiveRecordFamily" :section-key="sectionKey(project,project.bars[smartRecordBar]?.section??'A')" advanced-capture :setup-locked="capturePlaying" :instrument="noteInst" :range="instrumentRange(noteInst,project)" :compact="!captureFullscreen" :harmony="recordSurfaceHarmony" :chords="recordGuitarPalette" :project-tempo="performanceTempoAtBeat(project,smartRecordBar*project.beats+smartRecordBeat)*captureSpeed" :bandoneon-chords="recordingBandoneonChords" :current-bandoneon-chord="recordingBandoneonChord" :bowed-chords="recordingBowedChords" :current-bowed-chord="recordingBowedChord" :layout="captureBandoneonLayout??undefined" :transpose="project.transposeSemitones??0"
       @attack="expressiveRecordAttack" @release="expressiveRecordInput.release" @expression="expressiveRecordInput.expression" @pitch="expressiveRecordInput.pitch" @legato="expressiveRecordInput.legato" @vibrato="expressiveRecordInput.vibrato" @tremolo="expressiveRecordInput.tremolo" @altered-setup="setRecordGuitarSetupAltered" @sample-hints="setRecordGuitarSampleHints" @bowed-sample-hints="warmRecordBowedChords"/>
      <BandoneonCaptureKeyboard v-else-if="captureShowsBandoneon&&captureBandoneonLayout" :layout="captureBandoneonLayout"
        :direction="captureBellowsDirection" :held="captureHeldButtons" :transpose="project.transposeSemitones??0"
        @direction="setCaptureBellowsDirection" @down="captureBandoneonDown" @up="releaseCapturePianoKey" @tap="captureBandoneonTap"/>
      <span v-if="noteInst.startsWith('Violin')" class="capture-violin-expression" role="status">{{captureLastExpression||"\u00a0"}}</span>
    <template v-if="!expressiveRecordFamily&&captureInputLayout==='fingerboard'&&captureFingerboardRows.length">
     <div class="capture-fingerboard-scroll capture-gesture-surface" :class="{'capture-violin-gesture-surface':noteInst.startsWith('Violin'),'capture-large-instrument':captureLargeView}" role="group" :aria-label="`Playable ${noteInst} ${captureIsGuitar?'strings and frets':'string positions'}`">
      <div class="capture-fingerboard-grid" :class="{'capture-violin-geometry':noteInst.startsWith('Violin')}" :style="{'--capture-fret-columns':captureFrets.length,'--capture-violin-columns':'58px '+captureFrets.map(fret=>'minmax(44px,'+Math.max(.38,Math.pow(2,-fret/12)).toFixed(3)+'fr)').join(' ')}">
       <div class="capture-fingerboard-header"><span>String</span><span v-for="fret in captureFrets" :key="fret">{{fret===0?'Open':fret}}</span></div>
       <div v-for="string in captureFingerboardRows" :key="string.name" class="capture-fingerboard-row">
        <strong>{{string.name}}</strong>
        <button v-for="fret in captureFrets" :key="fret" type="button" class="capture-fingerboard-key"
           :class="{selected:capturePitch===captureStringScorePitch(string.midi,fret)&&(captureSelectedString===undefined||captureSelectedString===string.midi),'is-open':fret===0,'is-held':captureStringHeld(string.midi,fret)}"
           :data-string-midi="string.midi" :data-pitch="captureStringScorePitch(string.midi,fret)"
           :disabled="captureStringPitch(string.midi,fret)===null" :aria-pressed="captureStringHeld(string.midi,fret)"
           :aria-label="`${string.name} string at ${fret===0?'open':(captureIsGuitar?'fret ':'semitone ')+fret}, ${midiName(string.midi+fret)}`"
           :title="midiName(string.midi+fret)"
           @pointerdown.prevent.stop="captureViolinFingerDown($event,captureStringScorePitch(string.midi,fret),string.midi)" @pointermove.prevent.stop="captureViolinFingerMove($event)"
           @pointerup="releaseCapturePianoKey($event)"
           @pointercancel="releaseCapturePianoKey($event)"
           @lostpointercapture="releaseCapturePianoKey($event)"
           @click="capturePianoKeyClick($event,captureStringScorePitch(string.midi,fret),string.midi)">
           <span>{{captureNoteLabels[(string.midi+fret)%12]}}</span>
           <small>{{Math.floor((string.midi+fret)/12)-1}}</small>
        </button>
       </div>
      </div>
     </div>
    </template>
  <div v-if="showExpressivePiano" ref="capturePianoElement" class="capture-piano-surface">
   <PianoRecordInput :chords="recordingPianoChords" :current-chord="recordingPianoChord" :transpose="project.transposeSemitones??0" :split-pitch="pianoSplit" :config="capturePianoConfig" :register-pitches="captureKeyboardPitches" :target-pitch="capturePitch"
    v-model:split="pianoRecordSplit" :setup-locked="capturePlaying" ref="pianoRecordSurface"
    @attack="screenPianoAttack" @release="expressiveRecordInput.release" @pedal="recordScreenPianoPedal"
    @shift="shiftCapturePianoRange" @toggle="toggleCapturePianoRange"/>
  </div>
  <div v-else-if="captureModernKeys&&captureShowsKeys" ref="capturePianoElement" class="capture-piano-surface">
    <TutorPlayableSurface instrument="Piano" :register-pitches="captureKeyboardPitches" :target-pitch="capturePitch" show-target
      :piano-capture="capturePianoConfig" :held-pitches="captureHeldDisplay"
      @down="(event,pitch)=>capturePianoKey(event,pitch)" @move="capturePianoKeyMove"
      @up="releaseCapturePianoKey" @tap="(event,pitch)=>capturePianoKeyClick(event,pitch)"
      @piano-range-shift="shiftCapturePianoRange" @piano-range-toggle="toggleCapturePianoRange"/>
  </div>
  <div v-else-if="!expressiveRecordFamily" ref="capturePianoElement" v-show="captureShowsKeys" class="capture-piano" :class="{'capture-piano-auto':captureAutoFit,'capture-large-instrument':captureLargeView}" role="group" aria-label="Playable chromatic keyboard for melody entry, from selected start note to end note"><div class="capture-keybed"><button v-for="pitch in captureKeyboardPitches" :key="pitch" type="button" :class="['capture-piano-key',{'capture-piano-black':[1,3,6,8,10].includes(pitch%12),'capture-piano-selected':capturePitch===pitch,'is-held':captureHeldDisplay.includes(pitch)}]" :data-pitch="pitch" :disabled="noteInst.startsWith('Bandoneon')&&!writtenInstrumentPitchPlayable(noteInst,pitch,project)" :aria-label="`Tap ${midiName(pitch)} to record its pitch and onset`" @pointerdown.prevent="capturePianoKey($event,pitch)" @pointermove.prevent="capturePianoKeyMove($event)" @pointerup="releaseCapturePianoKey($event)" @pointercancel="releaseCapturePianoKey($event)" @lostpointercapture="releaseCapturePianoKey($event)" @click="capturePianoKeyClick($event,pitch)"><span>{{captureNoteLabels[pitch%12]}}</span><small>{{Math.floor(pitch/12)-1}}</small></button></div></div>

      <button v-if="!expressiveRecordFamily&&!captureShowsBandoneon" type="button" class="capture-tap-pad" :class="{'capture-compact-piano-tap':captureModernKeys}" :disabled="!captureRecording" @pointerdown.prevent="capturePointerTap($event,capturePitch)" @click="captureKeyboardClick($event,capturePitch)" :aria-label="`Tap rhythm at ${midiName(capturePitch)}`"><template v-if="captureModernKeys">Tap rhythm · {{midiName(capturePitch)}}</template><template v-else>TAP RHYTHM<span>Record {{midiName(capturePitch)}} at each tap · Space / Enter when focused</span></template></button>
    </template>
      <details ref="captureReviewDetails" class="capture-draft-review" @toggle="captureReviewOpen=($event.target as HTMLDetailsElement).open">
        <summary>Review take · {{vocalCapturedNotes.length}} draft {{vocalCapturedNotes.length===1?'note':'notes'}}</summary>
        <template v-if="captureReviewOpen">
          <div class="capture-review-controls">
            <div class="capture-review-timing" role="group" aria-label="Take timing">
              <button type="button" class="secondary" :aria-pressed="capturePreviewTiming==='draft'" @click="captureReviewTiming='draft'">Draft</button>
              <button type="button" class="secondary" :disabled="capturePlaying||!captureReviewSource?.events.length" :aria-pressed="capturePreviewTiming==='raw'" @click="captureReviewTiming='raw'">Raw</button>
              <button type="button" class="secondary" :disabled="capturePlaying||!captureReviewSource?.events.length" :aria-pressed="capturePreviewTiming==='snapped'" @click="captureReviewTiming='snapped'">Snapped</button>
            </div>
            <button type="button" class="secondary" :disabled="capturePlaying||!captureDisplayedNotes.length" @click="toggleCaptureAudition"><AppIcon :name="captureAuditioning?'square':'play'"/> {{captureAuditioning?'Stop take':'Play take'}}</button>
          </div>
          <p v-if="capturePreviewTiming==='raw'" class="capture-review-hint">Original note timing, before snapping. Tap lengths without a release are estimated.</p>
          <p v-else-if="capturePreviewTiming==='snapped'" class="capture-review-hint">Preview using current grids and nearby rhythm targets. Your recording is unchanged.</p>
          <p v-else-if="instrumentCaptureSession&&!instrumentCaptureRangeMatches" class="capture-review-hint">Raw and snapped previews belong to {{rosterDisplayName(instrumentCaptureSession.instrument)}}, measures {{instrumentCaptureSession.firstBar+1}}–{{instrumentCaptureSession.lastBar+1}}.</p>
          <RecordingTakes :takes="studioStored" :selected="studioSelected" :disabled="capturePlaying"
            :current="studioTakeCurrent" :saved="t=>!!project.recordingStudio?.takes.some(item=>item.id===t.id)"
            @select="selectStudioTake" @save="saveStudioTake" @discard="discardStudioTake"
            @audition="t=>{selectStudioTake(t);playDraftAll()}"/>
          <CaptureTakePreview v-if="!capturePlaying||capturePreviewTiming==='draft'" :notes="captureDisplayedNotes" :project="project" :instrument="noteInst"
            :first="captureFirst" :last="captureLast" :timing="capturePreviewTiming" :disabled="capturePlaying"
            @audition="n=>auditionDraft([n])" @edit="n=>editDraftNote(n.bar,n)" @measure="playCaptureReview"/>
          <p v-if="capturePreviewOverlaps" class="capture-feedback" role="status">Snapping overlaps detected microphone notes. Choose a finer grid or edit the notes in pitch reprocessing.</p>
          <div class="live-capture-actions" role="group" aria-label="Recorded note actions">
            <template v-if="capturePreviewTiming==='draft'">
              <button type="button" class="secondary icon-action" :disabled="capturePlaying||!captureTaps.length" @click="captureUndo" title="Undo last note" aria-label="Undo last note"><AppIcon name="arrow-left"/></button>
              <button type="button" class="secondary icon-action" :disabled="capturePlaying||!captureTaps.length" @click="captureClear" title="Clear draft notes" aria-label="Clear all notes"><AppIcon name="trash"/></button>
              <button type="button" class="secondary icon-action" :disabled="!vocalCapturedNotes.length" @click="copyCaptureTake" title="Copy recorded notes for analysis" aria-label="Copy recorded notes for analysis"><AppIcon name="copy"/></button>
              <button type="button" class="secondary icon-action" :disabled="!vocalCapturedNotes.length" @click="saveCaptureTake" title="Download recorded notes as JSON file" aria-label="Download recorded notes as JSON file"><AppIcon name="file-down"/></button>
              <button type="button" class="primary" :disabled="capturePlaying||!vocalCapturedNotes.length" @click="applyCapturedMelody" :title="'Apply notes to '+rosterDisplayName(noteInst)"><AppIcon name="list-check"/> Apply to {{rosterDisplayName(noteInst)}}</button>
            </template>
            <button v-else type="button" class="primary" :disabled="capturePlaying||capturePreviewOverlaps||!captureReviewProposal.length" title="Replaces draft edits with this preview; the original recording stays intact" @click="useCaptureReviewTiming">Use as draft</button>
          </div>
          <details v-if="captureReviewSource?.events.length" class="capture-postprocess capture-review-settings">
            <summary>Timing settings</summary>
            <template v-if="captureReviewSource.session.source==='midi'">
              <label>Rhythm target<select v-model="midiCapturePattern" :disabled="capturePlaying"><option value="off">Current Note Editor rhythm / grid</option><option v-for="preset in rhythmPresets" :key="preset.id" :value="preset.id">{{preset.label}}</option></select></label>
              <label>Style snap strength {{midiCaptureStrength}}%<input type="range" min="0" max="100" step="5" v-model.number="midiCaptureStrength" :disabled="capturePlaying"/></label>
              <button type="button" class="secondary" :disabled="capturePlaying" @click="analyseMidiCapture">Detect rhythmic pattern</button><p v-if="midiCaptureMatch">{{midiCaptureMatch}}</p>
              <label>Custom rhythm name<input v-model="midiRhythmName" maxlength="64"/></label><button type="button" class="secondary" :disabled="capturePlaying||!midiRhythmName.trim()" @click="saveMidiRhythm">Save first measure as custom rhythm</button>
              <p class="capture-review-hint">{{midiPedalEvents.length}} pedal changes stay with the MIDI take.</p>
            </template>
            <div class="capture-settings-grid">
              <CaptureTimingControls v-if="captureReviewSource.session.source==='microphone'" v-model:onset="pitchProcessing.onsetGridBeats" v-model:duration="pitchProcessing.durationGridBeats" :disabled="capturePlaying"/>
              <CaptureTimingControls v-else v-model:onset="captureQuantize" v-model:duration="captureDurationQuantize" auto :disabled="capturePlaying"/>
            </div>
          </details>
          <details v-if="capturePreviewTiming==='draft'&&captureTakeWarnings.length" class="capture-review-utilities">
            <summary>Possible cleanup</summary><p v-for="warning in captureTakeWarnings" :key="warning">{{warning}}</p>
          </details>
          <p v-if="captureTakeCopyStatus" role="status">{{captureTakeCopyStatus}}</p>
          <details v-if="capturePreviewTiming==='draft'&&captureDisplayedNotes.length" class="capture-take-export capture-review-utilities"><summary>Show / manually copy note data</summary><textarea readonly rows="10" :value="captureTakeExport" aria-label="Recorded note data in JSON" style="width:100%;font-family:monospace"></textarea></details>
        </template>
      </details>
      <p v-if="captureFeedback" class="capture-feedback" role="status" aria-live="polite">{{captureFeedback}}</p>
    </RecordFocusView>
  </section>
  <section id="note-panel-figures" v-show="noteEditorTab==='figures'" role="tabpanel" aria-labelledby="note-tab-figures">
    <div class="figure-workbench" aria-label="Note figure generator"><details class="control-fold" open><summary>Figure generation controls</summary>
      <h3>Musical figures · selected instrument and measure</h3>
      <p class="hint">Generate chord-tone figures, moving inversions, countermelodies or answers to the lead melody. The section key, chord changes and instrument register guide the result. Variations are deterministic; manual edits elsewhere are preserved.</p>
      <div class="figure-controls"><label>Figure<select v-model="figureChoice"><option v-for="kind in FIGURE_KINDS" :key="kind" :value="kind">{{figureLabels[kind]}}</option></select></label>
      <label>Variation number<input type="number" min="1" max="100" :value="figureVariation+1" @change="figureVariation=Math.max(0,Math.min(99,Number(($event.target as HTMLInputElement).value)-1||0))"/></label>
      <button class="primary" @click="applyFigure()">Apply figure</button><button class="secondary" @click="applyFigure(true)">Another variation ↻</button>
      <button class="secondary" @click="cycleFigure(1)">Next figure →</button></div>
      <p class="hint">Applying a figure replaces only this instrument-measure and protects it. Existing manually protected measures require confirmation when first replaced.</p>
    </details></div>
  </section>
  <section id="note-panel-expression" v-show="noteEditorTab==='expression'" role="tabpanel" aria-labelledby="note-tab-expression">
    <div class="figure-workbench" aria-label="Visual dynamics editor">
      <div class="dynamics-workbench-intro"><div><h3>Dynamics · shape the phrase</h3><p>Select measures in the playback loop, then assign a dynamic level or shape a continuous phrase.</p></div><div class="dynamics-current-measure">Visible loop <strong>M{{noteLoopFrom}}–M{{noteLoopTo}}</strong></div></div>
      <p class="dynamics-workflow-step"><strong>1 · Select measures</strong><span>Tap to toggle, Shift-click to extend, or select the entire loop. Use ⋯ for precise editing.</span></p>
      <div class="dynamics-selection-actions" role="group" aria-label="Dynamics measure selection">
        <button type="button" class="secondary" @click="selectDynamicsLoop">Select loop · {{dynamicsPreviewBars.length}} measures</button>
        <button type="button" class="secondary" :disabled="!dynamicsSelectedBars.length" @click="clearDynamicsSelection">Clear selection</button>
        <span>Measures follow the Start / End selectors above.</span>
      </div>
      <div class="dynamics-timeline-tiles" role="group" aria-label="Select measures for dynamic assignment">
        <div v-for="barIndex in dynamicsPreviewBars" :key="barIndex" class="dynamics-measure-tile">
          <button type="button" class="secondary dynamics-measure-main" :class="{'is-selected':dynamicsSelectedBars.includes(barIndex),'is-current':barIndex===selectedBar}" :style="{'--dyn-alpha':stageDynamicAlpha(dynamicsTargets(barIndex).map(inst=>dynamicsAt(inst,barIndex)).find(Boolean)||'—')}" :aria-pressed="dynamicsSelectedBars.includes(barIndex)" :aria-label="'Select dynamics measure '+(barIndex+1)+'; long press or use more options for precise editing'" :title="'Measure '+(barIndex+1)+' · tap to select; long press, right click or Shift+F10 for options'" @pointerdown="startDynamicsContextHold($event,'measure',barIndex)" @pointermove="dynamicsPress.move($event)" @pointerup="dynamicsPress.end($event)" @pointercancel="dynamicsPress.cancel()" @contextmenu.prevent.stop="openDynamicsContext('measure',barIndex)" @keydown="dynamicsContextKey($event,'measure',barIndex)" @click="clickDynamicsMeasure(barIndex,$event)">
            <span style="display:block;font-size:.75rem">M{{barIndex+1}}</span>
            <strong style="display:block;font-size:1.2rem;font-style:italic">{{dynamicsTargets(barIndex).length ? (dynamicsTargets(barIndex).map(inst=>dynamicsAt(inst,barIndex)).filter(Boolean).join(' / ')||'—') : 'no role'}}</strong>
            <small>{{dynamicsTargets(barIndex).length}} parts</small>
            <span class="dynamics-tile-meter" aria-hidden="true"><span :style="{width:stageDynamicMeter(dynamicsTargets(barIndex).map(inst=>dynamicsAt(inst,barIndex)).find(Boolean)||'—')}"/></span>
          </button>
          <button type="button" class="secondary dynamics-more" :aria-label="'More dynamics options for measure '+(barIndex+1)" @click="openDynamicsContext('measure',barIndex)">⋯</button>
        </div>
      </div>
      <p class="dynamics-selection-status" role="status">{{dynamicsSelectionLabel}} · {{dynamicsSelectionStatus}}</p>
      <p class="dynamics-workflow-step"><strong>2 · Choose who and how loud</strong><span>Roles follow orchestration changes; an instrument can still be edited independently.</span></p>
      <div class="figure-controls">
        <label>Apply to<select v-model="dynamicsScope"><option value="role">Musical role</option><option value="instrument">Selected instrument</option><option value="all">Entire orchestra</option></select></label>
        <label v-if="dynamicsScope==='role'">Role<select v-model="dynamicsRole"><option v-for="role in roles" :key="role" :value="role">{{role}}</option></select></label>
        <label v-if="dynamicsScope==='instrument'">Instrument <strong>{{noteInst}}</strong></label>
        <label>Dynamic<select v-model="dynamicsMark"><option v-for="mark in dynamicMarks" :key="mark" :value="mark">{{mark}}</option></select></label>
      </div>
      <div class="dynamics-quick-paint" role="group" aria-label="Apply dynamic to selected measures">
        <span>Apply to selection:</span>
        <button v-for="mark in ['pp','p','mp','mf','f','ff']" :key="mark" type="button" class="secondary"
          :class="{'selected':dynamicsSelectionMark===mark}" :disabled="!dynamicsSelectedBars.length"
          :aria-label="'Set '+mark+' on '+dynamicsSelectedBars.length+' selected measures'"
          @click="dynamicsMark=mark as DynamicMark;applyDynamicsMarkToSelection(mark)">{{mark}}</button>
        <button type="button" class="secondary" :disabled="!dynamicsSelectedBars.length" @click="applyDynamicsMarkToSelection('')">Clear dynamic</button>
      </div>
      <p class="dynamics-workflow-step"><strong>3 · Shape the phrase</strong><span>Curves require consecutive measures, and never bridge gaps in your selection.</span></p>
      <div class="expression-range-row dynamics-gesture-actions">
        <span>{{dynamicsSelectionLabel}}</span>
        <button type="button" class="secondary" :disabled="!dynamicsSelectedBars.length" @click="applyDynamicsGesture('constant')">Keep level</button>
        <button type="button" class="secondary" :disabled="!dynamicsSelectedSpan" @click="applyDynamicsGesture('crescendo')">〈 Crescendo</button>
        <button type="button" class="secondary" :disabled="!dynamicsSelectedSpan" @click="applyDynamicsGesture('diminuendo')">〉 Diminuendo</button>
        <button type="button" class="secondary" :disabled="!dynamicsSelectedSpan||dynamicsSelectedBars.length<3" @click="applyDynamicsGesture('swell')">〈〉 Swell</button>
        <button type="button" class="secondary" :disabled="!dynamicsSelectedBars.length" @click="selectedBar=dynamicsSelectedBars[0];beginDynamicsHairpin('crescendo')">Precise hairpin…</button>
      </div>
      <p v-if="dynamicsShapeSuggestion" class="dynamics-suggestion">Existing endpoint markings suggest a {{dynamicsShapeSuggestion}}.
        <button type="button" class="secondary" @click="dynamicsShapeSuggestion && applyDynamicsGesture(dynamicsShapeSuggestion)">Apply suggested {{dynamicsShapeSuggestion}}</button>
      </p>
      <Teleport to="body"><div v-if="dynamicsContext" class="context-sheet-backdrop" @click.self="closeDynamicsContext()">
        <div class="context-sheet-dialog dynamics-context-dialog" role="dialog" aria-modal="true" tabindex="-1" :aria-label="dynamicsContext.kind==='measure'?'Dynamics measure options':'Hairpin options'" @keydown.esc.stop.prevent="closeDynamicsContext()">
          <div class="context-sheet-header"><strong>{{dynamicsContext.kind==='measure'?'Dynamics · measure '+(dynamicsContext.bar+1):'Hairpin · '+dynamicsContextRange?.instrument}}</strong><button type="button" class="secondary" @click="closeDynamicsContext()">✕ Close</button></div>
          <template v-if="dynamicsContext.kind==='measure'">
            <p>Actions use the current dynamics scope (instrument, role or orchestra). Open the full editor for precise settings.</p>
            <button type="button" class="secondary" @click="dynamicsMenuAction('edit')">Edit dynamic…</button>
            <div class="context-sheet-two"><button type="button" class="secondary" @click="dynamicsMenuAction('mf')">Set mf</button><button type="button" class="secondary" @click="dynamicsMenuAction('f')">Set f</button></div>
            <button type="button" class="secondary" @click="dynamicsMenuAction('clear')">Clear dynamic in scope</button>
            <div class="context-sheet-two"><button type="button" class="secondary" @click="dynamicsMenuAction('crescendo')">Create crescendo…</button><button type="button" class="secondary" @click="dynamicsMenuAction('diminuendo')">Create diminuendo…</button></div>
          </template>
          <template v-else-if="dynamicsContextRange">
            <p>{{dynamicsContextRange.to>=dynamicsContextRange.from?'Crescendo':'Diminuendo'}} · {{dynamicsContextRange.instrument}}. Existing note and endpoint editors remain authoritative.</p>
            <button type="button" class="secondary" @click="dynamicsMenuAction('edit')">Edit both endpoints…</button>
            <button type="button" class="secondary" @click="dynamicsMenuAction('start')">Edit start endpoint…</button>
            <button type="button" class="secondary" @click="dynamicsMenuAction('end')">Edit end endpoint…</button>
            <button type="button" class="secondary danger" @click="dynamicsMenuAction('delete')">Delete hairpin…</button>
          </template>
        </div>
      </div></Teleport>
      <div v-if="visibleHairpins.length" style="position:relative;min-height:70px;margin:.65rem 0;border-top:1px solid var(--border, #888);border-bottom:1px solid var(--border, #888)">
        <div v-for="item in visibleHairpins" :key="item.index" class="dynamics-hairpin-item" :style="{position:'absolute',left:item.from+'%',width:(item.to-item.from)+'%',top:(item.index%2)*34+'px',height:'30px'}">
          <button type="button" class="secondary dynamics-hairpin-main" :title="item.range.instrument+' · right-click, long press or Shift+F10 for hairpin options'" @pointerdown="startDynamicsContextHold($event,'hairpin',item.index)" @pointermove="dynamicsPress.move($event)" @pointerup="dynamicsPress.end($event)" @pointercancel="dynamicsPress.cancel()" @contextmenu.prevent.stop="openDynamicsContext('hairpin',item.index)" @keydown="dynamicsContextKey($event,'hairpin',item.index)" @click="clickDynamicsHairpin(item.index)">{{item.range.to>=item.range.from?'〈 Crescendo':'〉 Diminuendo'}} · {{item.range.instrument}}</button>
          <button type="button" class="secondary dynamics-hairpin-more" :aria-label="'More options for '+item.range.instrument+' hairpin'" @click.stop="openDynamicsContext('hairpin',item.index)">⋯</button>
        </div>
      </div>
      <div v-if="dynamicsEditRange!==null" class="note-settings-backdrop" @click.self="dynamicsEditRange=null"><div class="note-settings-dialog" role="dialog" aria-modal="true" aria-label="Edit hairpin">
        <div class="note-settings-title"><strong>Edit hairpin · {{project.expressionRanges?.[dynamicsEditRange]?.instrument}}</strong><button type="button" class="secondary" @click="dynamicsEditRange=null">✕ Close</button></div>
        <template v-if="project.expressionRanges?.[dynamicsEditRange]">
          <label>Start note<select v-model="dynamicsEditStart"><option v-for="n in (score[project.expressionRanges[dynamicsEditRange].instrument]??[])" :key="n.start" :value="String(n.start)">M{{Math.floor(n.start/project.beats)+1}} · beat {{Number((n.start%project.beats+1).toFixed(3))}} · {{midiName(n.pitch)}}</option></select></label>
          <label>End measure<select :value="dynamicsEditEndMeasure" @change="changeEditEndMeasure(Number(($event.target as HTMLSelectElement).value))"><option v-for="m in dynamicsMeasureChoices" :key="m" :value="m">Measure {{m+1}}</option></select></label>
          <label>End at<select v-model="dynamicsEditEnd"><option :value="String((dynamicsEditEndMeasure+1)*project.beats)">End of measure {{dynamicsEditEndMeasure+1}}</option><option v-for="n in dynamicsEditEndNotes" :key="n.position" :value="String(n.position)">{{n.label}}</option></select></label>
        </template>
        <div class="expression-range-row"><button class="primary" @click="saveHairpinEditor">Save endpoints</button><button class="secondary" @click="project.expressionRanges?.splice(dynamicsEditRange,1);dynamicsEditRange=null">Delete hairpin</button></div>
      </div></div>
      <div v-if="dynamicsCreateShape!==null" class="note-settings-backdrop" @click.self="dynamicsCreateShape=null"><div class="note-settings-dialog" role="dialog" aria-modal="true" aria-label="Create hairpin">
        <div class="note-settings-title"><strong>{{dynamicsCreateShape==='crescendo'?'Create crescendo':'Create diminuendo'}}</strong><button type="button" class="secondary" @click="dynamicsCreateShape=null">✕ Close</button></div>
        <label>Instrument<select v-model="dynamicsCreateInstrument"><option v-for="inst in projectInstruments(project)" :key="inst" :value="inst">{{inst}}</option></select></label>
        <label>Start note<select v-model="dynamicsCreateStart"><option v-for="n in dynamicsCreateNotes" :key="n.position" :value="String(n.position)">{{n.label}}</option></select></label>
        <label>End measure<select :value="dynamicsCreateEndMeasure" @change="changeCreateEndMeasure(Number(($event.target as HTMLSelectElement).value))"><option v-for="m in dynamicsMeasureChoices" :key="m" :value="m">Measure {{m+1}}</option></select></label>
        <label>End at<select v-model="dynamicsCreateEnd"><option :value="String((dynamicsCreateEndMeasure+1)*project.beats)">End of measure {{dynamicsCreateEndMeasure+1}}</option><option v-for="n in dynamicsCreateEndNotes" :key="n.position" :value="String(n.position)">{{n.label}}</option></select></label>
        <div class="two"><label>Start intensity<input type="number" min="1" max="127" v-model.number="dynamicsCreateFrom"/></label><label>End intensity<input type="number" min="1" max="127" v-model.number="dynamicsCreateTo"/></label></div>
        <p class="hint">Creates one hairpin between the chosen notes without overwriting dynamic markings in other measures.</p>
        <button type="button" class="primary" @click="saveDynamicsHairpin">Create hairpin</button>
      </div></div>
      <div v-if="dynamicsPopupBar!==null" class="note-settings-backdrop" @click.self="dynamicsPopupBar=null"><div class="note-settings-dialog" role="dialog" aria-modal="true" aria-label="Edit dynamic or hairpin endpoint">
        <div class="note-settings-title"><strong>{{dynamicsPopupRange===null?'Edit dynamic':'Edit hairpin '+dynamicsPopupEndpoint}} · measure {{dynamicsPopupBar+1}}</strong><button type="button" class="secondary" @click="dynamicsPopupBar=null">✕ Close</button></div>
        <template v-if="dynamicsPopupRange===null"><label>Dynamic<select v-model="dynamicsPopupMark"><option value="">Clear / inherit</option><option v-for="mark in dynamicMarks" :key="mark" :value="mark">{{mark}}</option></select></label></template>
        <template v-else><label>Snap endpoint to a note onset<select v-model="dynamicsPopupPosition"><option :value="String(dynamicsPopupBar*project.beats)">Start of measure · beat 1</option><option v-for="p in dynamicNotePositions(dynamicsPopupBar)" :key="p.position" :value="String(p.position)">{{p.label}}</option><option :value="String((dynamicsPopupBar+1)*project.beats)">End of measure</option></select></label>
        <label>Or exact beat position (absolute beats from beginning, zero-based)<input type="number" step="0.25" min="0" :max="project.bars.length*project.beats" v-model="dynamicsPopupPosition"/></label></template>
        <div class="expression-range-row"><button type="button" class="primary" @click="saveDynamicPopup">Save</button><button type="button" class="secondary" @click="removeDynamicPopup">{{dynamicsPopupRange===null?'Clear dynamic':'Delete hairpin'}}</button></div>
      </div></div>
      <p class="hint">Tap tiles to select or deselect multiple measures in the visible loop. Dynamics buttons apply to that selection; ⋯, long press, right-click or Shift+F10 open precise measure and hairpin settings. Selecting never modifies the score.</p>
    </div>
    <div class="figure-workbench" aria-label="Expression ranges"><details class="control-fold" open><summary>Dynamics and expression controls</summary>
      <h3>Expression across measures</h3><div class="two"><label>Start of this measure<select :value="currentMeasureDynamic('start')" @change="setMeasureDynamic('start',($event.target as HTMLSelectElement).value)"><option value="">Inherit</option><option v-for="d in dynamicMarks" :key="d" :value="d">{{d}}</option></select></label><label>End of this measure<select :value="currentMeasureDynamic('end')" @change="setMeasureDynamic('end',($event.target as HTMLSelectElement).value)"><option value="">Inherit</option><option v-for="d in dynamicMarks" :key="d" :value="d">{{d}}</option></select></label></div><p class="hint">Set both endpoints for a crescendo or diminuendo hairpin. A single endpoint sets an immediate dynamic marking.</p><p class="hint">Set an instrument-specific crescendo or decrescendo, including across section boundaries. Intensity offsets are applied relative to a neutral value of 80, preserving note accents; written durations do not change. MusicXML exports hairpin wedges.</p>
      <div class="figure-controls"><label>From measure<input type="number" min="1" :max="project.bars.length" v-model.number="expressionStart"/></label>
      <SectionRangePicker :measures="project.bars" :from="expressionStart" compact @select="(start,end)=>{expressionStart=start;expressionEnd=end}"/><label>Through measure<input type="number" min="1" :max="project.bars.length" v-model.number="expressionEnd"/></label>
      <label>Start at beat<input type="number" min="1" :max="project.beats" step="0.25" v-model.number="expressionStartBeat"/></label>
      <label>End after beat<input type="number" min="0.25" :max="project.beats" step="0.25" v-model.number="expressionEndBeat"/></label>
      <label>Starting intensity (80 = neutral)<input type="number" min="1" max="127" v-model.number="expressionFrom"/></label>
      <label>Ending intensity (80 = neutral)<input type="number" min="1" max="127" v-model.number="expressionTo"/></label>
      <button class="secondary" @click="addExpressionRange">+ Add expression range</button></div>
      <div v-for="r in currentExpressionRanges" :key="r.index" class="expression-range-row"><span>Measures {{r.startMeasure+1}} (beat {{(r.startBeat??0)+1}}) – {{r.endMeasure+1}} (through beat {{r.endBeat??project.beats}}) · {{r.from}} → {{r.to}} {{r.to>=r.from?'crescendo':'decrescendo'}}</span><button class="secondary" @click="removeExpressionRange(r.index)">Remove</button></div>
    </details></div>
  </section>
  <section id="note-panel-notes" v-show="noteEditorTab==='notes'||quickSplit" role="tabpanel" aria-labelledby="note-tab-notes" class="inspector-open">
    <div v-if="selectedEvent||mergeAnchor" class="note-merge-controls" role="group" aria-label="Merge notes">
      <button v-if="!mergeAnchor" type="button" class="secondary" @click="mergeAnchor=selectedEvent">Merge with another note</button>
      <template v-else>
        <span role="status">{{mergeTarget?'One '+mergeFirstPitch+' note will span both selections.':'Select a second note in the grid or note list.'}}</span>
        <button type="button" class="primary" :disabled="!mergeTarget" @click="mergeSelectedNotes">Merge notes</button>
        <button type="button" class="secondary" @click="cancelNoteMerge">Cancel</button>
      </template>
    </div>
  <p v-if="false" class="muted">Click a pitch/beat cell to hear and add a note; click the filled cell again to hear and remove it. Every semitone in the instrument's range is editable, including chromatic passing notes and notes outside the chord. Cell colors distinguish chord tones, other section-key tones, and chromatic tones; they never block entry. Notes are concert pitch; global transposition is applied during playback and export. Edits are immediately protected from regeneration. For piano, the treble and bass grids edit the same measure and sound together in the loop. Violin chord accompaniment defaults to one note per beat, with editable staccato/marcato and sounding length.</p>
  <div class="editor note-editor-panel">
    <div v-if="false" class="note-focus-view-tools" aria-label="Visible pitch range">
      <template v-if="noteInst==='Piano'&&!noteViewCustom"><button type="button" class="secondary" @click="shiftPianoRegister('treble',-12)">Treble ↓ octave</button><button type="button" class="secondary" @click="shiftPianoRegister('treble',12)">Treble ↑ octave</button><button type="button" class="secondary" @click="shiftPianoRegister('bass',-12)">Bass ↓ octave</button><button type="button" class="secondary" @click="shiftPianoRegister('bass',12)">Bass ↑ octave</button></template>
      <template v-else><button type="button" class="secondary" @click="shiftNoteView(-12)">↓ View octave</button><button type="button" class="secondary" @click="shiftNoteView(12)">↑ View octave</button></template>
    </div>
    <div class="note-editor-meta" aria-label="Instrument context and note grid settings">
    <div class="note-context-panel" aria-label="Instrument context"><div class="note-context">
      <span><strong>Role</strong> {{noteCtx.role}}</span><span><strong>Difficulty</strong> {{noteCtx.difficulty}}</span>
      <span><strong>Key</strong> {{noteCtx.key}} {{noteCtx.mode}}</span>
      <span><strong>Range</strong> {{midiName(noteCtx.range[0])}}–{{midiName(noteCtx.range[1])}}</span>
      <span><strong>Articulation</strong> {{noteCtx.articulation??'none'}}</span>
      <span v-if="noteCtx.technique"><strong>Technique</strong> {{noteCtx.technique}}</span>
      <span><strong>Dynamic</strong> {{noteCtx.dynamic}}</span><span><strong>Activity</strong> {{Math.round(noteCtx.activity*100)}}%</span>
      <span class="note-active-measure" title="Active measure follows horizontal grid scrolling"><strong>Editing</strong> M{{selectedBar+1}}</span>
      <span v-if="project.protectedBars[`${noteInst}:${selectedBar}`]" class="manual-status">Manual · protected</span>
    </div>
</div>
    <div class="note-rhythm-snap-bar" role="group" aria-label="Rhythm snap guides">
      <label>Snap note onsets to<select :value="noteRhythmPreset" aria-label="Snap to rhythm preset" @change="selectRhythmPreset(($event.target as HTMLSelectElement).value)">
        <option value="auto">Auto · follow applied rhythm</option><option value="off">Off · free timing</option>
        <option v-for="preset in rhythmPresets" :key="preset.id" :value="preset.id">{{preset.label}}</option>
      </select></label>
      <small v-if="activeNoteRhythmPreset!=='off'">Gold tick marks show preset attacks. New notes within ½ beat snap to them; other onsets remain free. The note label records a real snap, not a guessed pattern.</small>
    </div>
    </div>
    <div v-if="pianoPlayabilityWarnings.length" class="note-playability-warnings" role="status">
      <strong>Possible piano hand-reach issues ({{pianoPlayabilityWarnings.length}})</strong>
      <span v-for="(issue,index) in pianoPlayabilityWarnings.slice(0,4)" :key="index">Measure {{issue.measure+1}}, beat {{Number((issue.beat+1).toFixed(2))}}: {{issue.message}}</span>
      <small v-if="pianoPlayabilityWarnings.length>4">More warnings are available within the selected measure range.</small>
      <small>Advisory reach estimate, not a fingering assessment; imported and manually edited notes are never moved automatically.</small>
    </div>
    <div :class="{'note-staff-grid':noteInst==='Piano'}">
    <div v-for="staff in noteStaffViews" :key="staff.id" class="note-staff-panel"><div v-if="noteInst==='Piano'" class="note-staff-heading"><strong>{{staff.label}}</strong><span>{{staff.clef}}</span></div>
<div class="note-grid-scroll" @scroll.passive="handleNoteGridScroll" @pointermove="moveNoteDrag($event)" @pointerup="endNoteDrag($event)" @pointercancel="endNoteDrag($event)" @lostpointercapture="endNoteDrag($event)">
  <div class="note-continuous-grid" :class="{'brush-active':quickBrushActive}" :style="{minWidth:(NOTE_GRID_LABEL_PX+focusVisibleMeasures.length*noteBeats.length*NOTE_GRID_CELL_PX)+'px','--grid-steps':noteBeats.length*focusVisibleMeasures.length,'--visible-measures':focusVisibleMeasures.length,'--note-window-measures':noteGridMeasures.length,'--note-window-steps':noteBeats.length*noteGridMeasures.length}" @pointerdown="beginGridBrush" @pointermove="moveGridBrush" @pointerup="endGridBrush" @pointercancel="cancelGridBrush" @lostpointercapture="cancelGridBrush">
    <div class="note-continuous-row note-continuous-measures">
      <div class="note-continuous-pitch-title">Pitch</div>
      <div class="note-continuous-measure-heads"><div class="note-grid-window note-grid-window-measures" :style="noteGridWindowStyle">
        <button v-for="barIndex in noteGridMeasures" :key="barIndex" type="button" class="note-multibar-title" :class="{'note-multibar-active':selectedBar===barIndex,'measure-edit-selected':measureEditOpen&&barIndex>=currentMeasureRange.start&&barIndex<=currentMeasureRange.end}" @touchstart.passive="startNoteMeasureRangeHold(barIndex)" @touchend="cancelNoteMeasureRangeHold" @touchcancel="cancelNoteMeasureRangeHold" @touchmove="cancelNoteMeasureRangeHold" @click.capture="onMeasureRangeTap(barIndex,$event)" @click="activateGridMeasure(barIndex)">Measure {{barIndex+1}} · {{project.bars[barIndex].chord||'—'}}</button>
      </div></div>
    </div>
    <div class="note-continuous-row note-continuous-beats">
      <div class="note-continuous-pitch-title">Pitch ↔</div>
      <div class="note-continuous-beat-heads note-beat-swipe-header" title="Scroll horizontally to browse measures"><div class="note-grid-window note-grid-window-beats" :style="noteGridWindowStyle">
        <template v-for="barIndex in noteGridMeasures" :key="barIndex">
          <div v-for="beat in noteBeats" :key="barIndex+'-'+beat" class="note-continuous-beat" :class="{'note-downbeat':beat===0,'note-loop-playhead':noteLoopPlaying&&noteLoopBeat===Math.floor(beat)&&noteLoopMeasure===barIndex,'note-rhythm-guide':isRhythmGuideBeat(beat,barIndex)}"><span>{{noteGridBeatLabel(beat)}}</span><small>{{chordAt(project.bars[barIndex].chord,project.beats,beat)||'—'}}</small></div>
        </template>
      </div></div>
    </div>
    <div v-for="pitch in staff.pitches" :key="pitch" class="note-continuous-row note-continuous-pitch-row">
      <button type="button" class="note-pitch-audition note-continuous-pitch-label" :title="'Hear '+displayPitch(pitch)" @click="auditionPitch(pitch)">{{displayPitch(pitch)}} ♪</button>
      <div class="note-lane-grid" :data-brush-pitch="pitch"><div class="note-grid-window note-grid-window-cells" :style="noteGridWindowStyle">
        <template v-for="barIndex in noteGridMeasures" :key="barIndex">
          <button v-for="beat in noteBeats" :key="barIndex+'-'+beat" type="button" :class="['note-grid-cell','note-tone-'+pitchClass(pitch,beat,barIndex),{'note-downbeat':beat===0,'note-loop-playhead':noteLoopPlaying&&noteLoopBeat===Math.floor(beat)&&noteLoopMeasure===barIndex,'note-rhythm-guide':isRhythmGuideBeat(beat,barIndex)}]" :title="'Add '+displayPitch(pitch)+' in measure '+(barIndex+1)+', beat '+(beat+1)" @click="activateGridMeasure(barIndex);noteCellClick(pitch,beat)"></button>
        </template></div>
        <span v-for="({note,kind},i) in gridPreviewOriginals.get(pitch)" :key="kind+':'+quickNoteKey(note)+':'+i" class="note-draft-original" :data-edit-preview="kind" :style="gridNotePosition(note)" role="img" :aria-label="gridPreviewLabel(note,kind)">{{kind==='deleted'?'×':'◌'}}</span>
        <button v-for="(n,i) in continuousVisibleNotes(pitch)" :key="n.start+':'+n.pitch+':'+i" type="button" :class="['note-bar',{'selected':quickNoteSelected(n),'note-merge-selected':mergeAnchor===n||mergeTarget===n,'note-bar-accented':n.accent||n.articulation==='marcato_staccato','note-bar-staccato':n.articulation==='staccato'&&!n.accent,'note-bar-gestured':!!n.gesture,'note-bar-rhythm':Boolean(rhythmCue(n))}]" :style="gridNotePosition(n)" :data-edit-preview="quickPreviewMarks?.after.get(n)" :aria-label="gridPreviewLabel(n,quickPreviewMarks?.after.get(n))" :title="displayPitch(n.pitch)+' · '+n.duration+' beats · '+(gestureText(n)||'no gesture')+(rhythmCue(n)?' · rhythm: '+rhythmCue(n):'')+'. Drag either edge to resize across measures.'" @pointerdown="startGridNoteDrag($event,n)" @contextmenu.prevent.stop="activateGridMeasure(Math.floor(n.start/project.beats));openNoteBarContext(pitch,n.start%project.beats,$event)" @keydown="handleNoteBarContextKey($event,pitch,n.start%project.beats)" @click.stop="selectGridNote(n)" :aria-pressed="mergeAnchor?mergeAnchor===n||mergeTarget===n:quickNoteSelected(n)"><span class="note-resize-handle note-resize-handle-left" aria-hidden="true">◂</span><span v-if="noteAttackMark(n)" class="note-attack-mark" aria-hidden="true">{{noteAttackMark(n)}}</span><svg v-if="n.gesture||n.slideTo!==undefined" class="note-gesture-mini" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><polyline :points="gestureMini(n)" /><polyline v-if="n.gesture?.partner" class="secondary" :points="gestureMini(n,'partner')" /></svg><span v-if="noteInst.startsWith('Voice')" class="note-bar-label note-bar-lyric" :title="(lyricVerse===1?n.lyric:n.lyric2)||'No lyric assigned'">{{(lyricVerse===1?n.lyric:n.lyric2)?.trim()||((lyricVerse===1?n.melisma:n.melisma2)?'—':'♪')}}</span><span v-else-if="n.gesture" class="note-gesture-label">{{gestureLabel(n.gesture)}}</span><span v-else class="note-bar-label">{{n.finger??""}}{{n.bowDirection==="down"?" 𝆪":n.bowDirection==="up"?" 𝆫":""}}{{n.finger||n.bowDirection?" · ":""}}{{n.duration}} beats</span><span v-if="rhythmCue(n)" class="note-rhythm-cue" :title="'Snapped to '+rhythmCue(n)" aria-hidden="true">◆</span><span class="note-resize-handle note-resize-handle-right" aria-hidden="true">▸</span></button>
      </div>
    </div>
  </div>
</div>
</div>
</div>
    <p class="hint">The grid defaults to sixteenth notes (¼ beat) for every instrument, regardless of difficulty. Labels 1e, 1&amp;, 1a mark the subdivisions between beat 1 and beat 2. To move by half a beat, drag the middle of a note two grid cells, or use the ±½ beat buttons below.</p><p class="hint">Tap an empty cell to add a note. Tap a note to select it; its full-width bar shows the written duration. Drag the middle left/right to move in time, or up/down to change pitch (diagonal drags do both). Drag the left edge to change the start while keeping the end fixed; drag the right edge to change the end while keeping the start fixed. Press and hold to open note properties.</p><p class="hint">On touch screens, swipe on empty note cells or measure headings to scroll in either direction. Use the range arrows to browse adjacent measures when the range fits on screen. Drag a note itself to move or resize it. The measure-range arrows above the grid can shift the selected range.</p><p class="hint">Color guide: <span class="note-key-legend chord">chord tone</span> <span class="note-key-legend key">key tone</span> <span class="note-key-legend chromatic">chromatic</span>. All three colors are clickable, for every instrument and role. Pitch labels can show sharps or flats without changing the sounding pitch; MusicXML spells notes according to the section key. Notes outside the visible register can be reached with Lowest/Highest note selectors or the octave buttons.</p>
    <section v-if="noteInst.startsWith('Voice')" class="lyric-workspace" aria-label="Lyric alignment editor">
      <div class="section-heading"><h3>Lyrics · note-aligned timeline</h3><button type="button" class="secondary" :disabled="selectedBar<=0" @click="openNoteEditor(noteInst,selectedBar-1)" aria-label="Previous lyrics measure">‹</button><span class="measure-drag-header" title="Drag horizontally to navigate measures" style="cursor:ew-resize;touch-action:pan-y;user-select:none" @pointerdown="beginMeasureHeaderDrag" @pointerup="finishMeasureHeaderDrag" @pointercancel="cancelMeasureHeaderDrag">Measure {{selectedBar+1}} · {{project.beats}} beats</span><button type="button" class="secondary" :disabled="selectedBar>=project.bars.length-1" @click="openNoteEditor(noteInst,selectedBar+1)" aria-label="Next lyrics measure">›</button></div>
      <p class="hint">Each segment follows the written note onset and duration. The strip joins adjacent segments visually; rests remain visible as empty space. Editing lyrics never changes note timing, pitch or playback articulation.</p>
      <div class="lyric-timeline" role="group" aria-label="Select a sung note to edit its syllable">
        <div class="lyric-timeline-ruler"><span v-for="beat in project.beats" :key="beat" :style="{left:`${100*(beat-1)/project.beats}%`}">{{beat}}</span></div>
        <div class="lyric-timeline-track">
          <button v-for="slot in lyricTimeline" :key="`${slot.index}:${slot.start}`" type="button" class="lyric-timeline-slot" :class="{'selected':noteSelected===slot.index}" :style="{left:`${100*slot.start/project.beats}%`,width:`${100*(slot.end-slot.start)/project.beats}%`}" :title="`${displayPitch(slot.note.pitch)} · beat ${slot.start+1} · ${slot.note.duration} beats`" @click="selectLyricSlot(slot.index)">{{(lyricVerse===1?slot.note.lyric:slot.note.lyric2)||'·'}}</button>
        </div>
      </div>
      <div v-if="currentLyricOverflow.length" role="alert" class="hint" style="padding:.6rem;border:1px solid #c58b37;border-radius:.4rem;margin:.5rem 0">⚠ {{currentLyricOverflow.length}} lyric syllable(s) extend beyond the last available Voice note. They are retained in the song and will return to the score when you delete and shift left. Add Voice note onsets or resolve the mismatch before exporting.</div><div class="lyric-align-actions"><button type="button" class="secondary" @click="shiftVoicePhraseFromLead(selectedBar,true)">Shift notes + lyrics in time…</button><button type="button" class="secondary" :disabled="noteSelected<0" @click="rippleLyricSyllable('delete')">Delete &amp; shift left</button><button type="button" class="secondary" :disabled="noteSelected<0" @click="rippleLyricSyllable('insert')">Insert &amp; shift right</button><button type="button" class="secondary" :disabled="noteSelected<0" @click="lyricSlotShift(-1)">← Syllable</button><button type="button" class="secondary" :disabled="noteSelected<0" @click="lyricSlotShift(1)">Syllable →</button><button type="button" class="secondary" :disabled="noteSelected<0" @click="lyricSlotShift(-1,true)">← Phrase</button><button type="button" class="secondary" :disabled="noteSelected<0" @click="lyricSlotShift(1,true)">Phrase →</button><button type="button" class="secondary" @click="loopLyricPhrase">{{noteLoopPlaying?'■ Stop loop':'▶ Loop 2 measures'}}</button></div>
      <div v-if="selectedEvent" class="lyric-selected-editor"><label>Selected syllable · {{displayPitch(selectedEvent.pitch)}} · beat {{Number((selectedEvent.start-selectedBar*project.beats+1).toFixed(2))}}<input type="text" maxlength="160" :value="(lyricVerse===1?selectedEvent.lyric:selectedEvent.lyric2)??''" placeholder="Type a syllable" @change="updateSelectedNote(lyricVerse===1?'lyric':'lyric2',($event.target as HTMLInputElement).value)"/></label><label>Syllable position<select :value="(lyricVerse===1?selectedEvent.syllabic:selectedEvent.syllabic2)??'single'" @change="updateSelectedNote(lyricVerse===1?'syllabic':'syllabic2',($event.target as HTMLSelectElement).value)"><option value="single">Single</option><option value="begin">Beginning</option><option value="middle">Middle</option><option value="end">End</option></select></label><label><input type="checkbox" :checked="(lyricVerse===1?selectedEvent.melisma:selectedEvent.melisma2)??false" @change="updateSelectedNote(lyricVerse===1?'melisma':'melisma2',String(($event.target as HTMLInputElement).checked))"/> Extend syllable across following untexted notes</label><button type="button" class="secondary note-delete-action" @click="deleteSelectedNote" title="Delete this note and its attached lyric syllables">Delete note + lyrics</button></div>
      <div class="lyric-batch-editor"><label>Verse<select v-model.number="lyricVerse"><option :value="1">Verse 1</option><option :value="2">Verse 2</option></select></label><label><input type="checkbox" v-model="lyricAcrossMeasures"/> Continue into following measures</label><label class="lyric-batch-text">Paste lyrics (hyphens split syllables; underscores reserve melisma notes)<textarea v-model="lyricBatch" rows="4" placeholder="Don-de el rí-o se que-da…"/></label><button type="button" class="secondary" @click="applyLyricBatch">Align lyrics to note onsets</button></div>
    </section>
    <h3>Notes in this measure</h3><div class="note-event-list"><button v-for="(n,i) in noteMeasure" :key="`${n.start}:${n.pitch}:${i}`" :class="['note-event-button',{selected:noteSelected===i,'note-merge-selected':mergeAnchor===n||mergeTarget===n}]" :aria-pressed="mergeAnchor?mergeAnchor===n||mergeTarget===n:noteSelected===i" @click="selectNoteForEdit(n,i)">{{displayPitch(n.pitch)}} · beat {{Number((n.start-selectedBar*project.beats+1).toFixed(2))}} · {{n.duration}} beats · {{n.articulation==='staccato'?'· Stacc.':n.articulation==='marcato_staccato'?'^ Marc.':n.articulation==='legato'?'Legato':'Plain'}}{{gestureText(n)?' · '+gestureText(n):''}}{{n.swellTo!==undefined?' · swell → '+n.swellTo:''}}{{rhythmCue(n)?' · ◆ '+rhythmCue(n):''}}</button><span v-if="!noteMeasure.length" class="muted">No notes. Tap a cell to add one.</span></div>
    <div v-if="noteDetailsPopup" class="note-properties-backdrop" @click.self="noteDetailsPopup=false"></div><div v-if="selectedEvent" :class="['note-properties',{'note-properties-popup':noteDetailsPopup}]" role="region" aria-label="Selected note properties"><div v-if="noteDetailsPopup" class="note-properties-popup-header"><strong>Note properties · {{displayPitch(selectedEvent.pitch)}}</strong><button type="button" class="secondary note-delete-action" @click="deleteSelectedNote">Delete note</button><button type="button" class="secondary" @click="noteDetailsPopup=false">✕ Close</button></div><div v-if="!noteFocusMode&&!noteDetailsPopup" class="inspector-heading"><strong>Note inspector</strong><button type="button" class="secondary note-delete-action" @click="deleteSelectedNote">Delete note</button></div><details class="control-fold selected-note-fold" open><summary>Essentials · {{displayPitch(selectedEvent.pitch)}} · {{selectedEvent.duration}} beats</summary><div class="note-editor-controls">
      <div class="note-rhythm-inspector" role="group" aria-label="Selected note rhythm source">
        <span v-if="rhythmCue(selectedEvent)">◆ {{rhythmCue(selectedEvent)}} · preset beat {{Number((selectedEvent.rhythmSource!.targetBeat+1).toFixed(2))}}</span>
        <span v-else>Free timing · no recorded rhythm source</span>
        <button type="button" class="secondary" :disabled="activeNoteRhythmPreset==='off'" @click="snapSelectedNoteNow">Snap note / chord to preset</button>
        <button v-if="selectedEvent.rhythmSource" type="button" class="secondary" @click="releaseSelectedRhythmSource">Release rhythm label</button>
      </div>
      <label>Pitch (MIDI, all semitones)<input type="number" :min="noteCtx.range[0]" :max="noteCtx.range[1]" :value="selectedEvent.pitch" @change="updateSelectedNote('pitch',($event.target as HTMLInputElement).value)"/></label>
      <label>Beat (starts at 1)<input type="number" min="1" :max="project.beats" step="0.25" :value="selectedEvent.start-selectedBar*project.beats+1" @change="updateSelectedNote('start',String(Number(($event.target as HTMLInputElement).value)-1))"/></label><div class="note-position-nudge"><span>Move onset (keep duration)</span><div class="note-nudge-buttons"><button type="button" class="secondary" aria-label="Move selected note half a beat earlier" :disabled="selectedEvent.start-selectedBar*project.beats<=0" @click="nudgeSelectedNote(-0.5)">← ½ beat</button><button type="button" class="secondary" aria-label="Move selected note half a beat later" :disabled="selectedEvent.start-selectedBar*project.beats+selectedEvent.duration>=project.beats-0.0001" @click="nudgeSelectedNote(0.5)">½ beat →</button></div></div>
      <div class="note-duration-field"><label for="note-written-duration">Written duration · {{selectedEvent.duration}} beats</label><div class="note-duration-controls"><button type="button" class="secondary" @click="changeNoteDuration(-noteStep)" :disabled="selectedEvent.duration<=Math.min(0.25,noteStep)" aria-label="Shorten note by quarter beat">−</button><input id="note-written-duration" type="number"  :min="Math.min(0.25,noteStep)" :max="selectedDurationMax" :step="noteStep" v-model="writtenDurationDraft" @keydown.enter.prevent="applyWrittenDurationDraft" @change="applyWrittenDurationDraft"/><button type="button" class="primary" @click="applyWrittenDurationDraft">Apply</button><button type="button" class="secondary" @click="changeNoteDuration(noteStep)" :disabled="selectedEvent.duration>=selectedDurationMax-0.0001" aria-label="Lengthen note by quarter beat">+</button></div><input class="note-duration-slider" type="range"  :min="Math.min(0.25,noteStep)" :max="selectedDurationMax" :step="noteStep" :value="selectedEvent.duration" :disabled="selectedDurationMax<=0.25" aria-label="Written note duration in beats" @input="updateSelectedNote('duration',($event.target as HTMLInputElement).value)"/><div class="duration-preview" role="status" :aria-label="`Written duration ${selectedEvent.duration} beats`"><span :style="{width:`${noteDurationPercent}%`}"></span></div><small class="hint">Saved duration: <strong>{{selectedEvent.duration}} beats</strong> · starts at beat {{Number((selectedEvent.start-selectedBar*project.beats+1).toFixed(2))}} · maximum {{selectedDurationMax}} beats until the song ends. Written length is separate from sounding length.</small></div>
      <label v-if="noteInst.startsWith('Voice')">Lyric syllable (selected note)<input type="text" maxlength="160" :value="selectedEvent.lyric??''" placeholder="e.g. cho" @change="updateSelectedNote('lyric',($event.target as HTMLInputElement).value)"/></label>
      <label v-if="noteInst.startsWith('Voice')">Syllable position<select :value="selectedEvent.syllabic??'single'" @change="updateSelectedNote('syllabic',($event.target as HTMLSelectElement).value)"><option value="single">Single syllable</option><option value="begin">Beginning of word</option><option value="middle">Middle of word</option><option value="end">End of word</option></select></label>
      <label v-if="noteInst.startsWith('Voice')">Verse 2 syllable<input type="text" maxlength="160" :value="selectedEvent.lyric2??''" @change="updateSelectedNote('lyric2',($event.target as HTMLInputElement).value)"/></label>
      <label v-if="noteInst.startsWith('Voice')">Verse 2 syllable position<select :value="selectedEvent.syllabic2??'single'" @change="updateSelectedNote('syllabic2',($event.target as HTMLSelectElement).value)"><option value="single">Single</option><option value="begin">Beginning</option><option value="middle">Middle</option><option value="end">End</option></select></label>
      <label v-if="noteInst.startsWith('Voice')"><input type="checkbox" :checked="selectedEvent.melisma??false" @change="updateSelectedNote('melisma',String(($event.target as HTMLInputElement).checked))"/> Verse 1: extend this syllable over following untexted notes</label>
      <label v-if="noteInst.startsWith('Voice')"><input type="checkbox" :checked="selectedEvent.melisma2??false" @change="updateSelectedNote('melisma2',String(($event.target as HTMLInputElement).checked))"/> Verse 2: extend this syllable over following untexted notes</label>
      <p v-if="noteInst.startsWith('Voice')" class="hint">Attach one sung syllable to each note. For multi-syllable words use begin / middle / end. MusicXML exports lyric elements to MuseScore; tied fragments do not repeat the syllable. Lyrics are saved with protected manual notes.</p>
      <details class="note-inspector-advanced"><summary>More · expression, fingering &amp; playback</summary><div class="note-inspector-advanced-content"><div v-if="noteStringRows.length" class="note-string-fingering" role="group" aria-label="String and fingering">
        <strong>String &amp; fingering</strong>
        <label>String<select :value="selectedEvent.stringMidi??''" @change="updateSelectedFingering('stringMidi',($event.target as HTMLSelectElement).value)">
          <option value="">Auto · {{noteStringRows.find(s=>s.midi===selectedStringSuggestion?.stringMidi)?.name??'unavailable'}}</option>
          <option v-for="string in noteStringRows.filter(s=>s.midi<=selectedEvent.pitch)" :key="string.midi" :value="string.midi">{{string.name}}</option>
        </select></label>
        <label>Hand position<select :value="selectedEvent.handPosition??''" @change="updateSelectedFingering('handPosition',($event.target as HTMLSelectElement).value)">
          <option value="">Auto · {{selectedStringSuggestion?.position||'not determined'}}</option>
          <option v-for="position in (noteInst.startsWith('Violin')?['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV']:noteInst==='Contrabass'?['½','I','II','II½','III','III½','IV','V','V½','VI','VI½','VII · thumb','Thumb + II','Thumb + IV','Thumb + VI','Thumb + VIII']:['I','II','III','IV','V','VI','VII','VIII','IX','XII'])" :key="position" :value="position">{{position}}</option>
        </select></label>
        <label>Finger<select :value="selectedEvent.finger??''" @change="updateSelectedFingering('finger',($event.target as HTMLSelectElement).value)">
          <option value="">Auto · {{selectedStringSuggestion?.finger??'?'}}</option>
          <option v-for="finger in (noteInst==='Contrabass'?['0','1','2','3','4','T']:['0','1','2','3','4'])" :key="finger" :value="finger">{{finger==='0'?'0 · open':finger==='T'?'T · thumb':finger}}</option>
        </select></label>
        <small class="hint">Auto suggestions use the surrounding measure; explicit selections are retained. Check double stops, chords and shifts manually.</small>
      </div>
      <template v-if="noteInst.startsWith('Bandoneon')">
       <label>Bellows direction<select :value="selectedEvent.bellowsDirection??''" @change="setSelectedBellows('bellowsDirection',($event.target as HTMLSelectElement).value)"><option value="">Auto / unmarked</option><option value="pull">Pull · open</option><option value="push">Push · close</option></select></label>
       <label v-if="selectedPhysicalLayout">Physical button<select :value="selectedEvent.bandoneonButtonId??''" @change="setSelectedBellows('bandoneonButtonId',($event.target as HTMLSelectElement).value)"><option value="">Auto</option><option v-if="selectedEvent.bandoneonButtonId&&!selectedBandoneonButtons.some(b=>b.id===selectedEvent.bandoneonButtonId)" :value="selectedEvent.bandoneonButtonId">Unavailable: {{selectedEvent.bandoneonButtonId}}</option><option v-for="b in selectedBandoneonButtons" :key="b.id" :value="b.id">{{b.hand}} · {{b.id}}</option></select></label>
       <small v-if="selectedBellowsSuggestion" class="hint">Suggested: {{selectedBellowsSuggestion.direction??'No continuous assignment'}}{{selectedBellowsSuggestion.button?' · button '+selectedBellowsSuggestion.button:''}}{{selectedBellowsSuggestion.reversal?' · reversal':''}}</small><small class="hint">Explicit direction and button choices constrain physical planning. Check conflicts in Arrangement Review.</small>
       <BandoneonExpression :pressure="selectedEvent.bellowsPressure" :curve="selectedEvent.bellowsPressureCurve" @flatten="flattenSelectedBellowsPressure" :shake="selectedEvent.bellowsShake" :attack="selectedEvent.bellowsAttack" @attack="setSelectedBellows('bellowsAttack',$event)" @pressure="setSelectedBellows('bellowsPressure',$event)" @shake="setSelectedBellows('bellowsShake',$event)"/>
      </template>
      <label>Base velocity · {{selectedEvent.velocity??80}} / 127<input type="range" min="1" max="127" :value="selectedEvent.velocity??80" @input="updateSelectedNote('velocity',($event.target as HTMLInputElement).value)"/><input type="number" min="1" max="127" :value="selectedEvent.velocity??80" @change="updateSelectedNote('velocity',($event.target as HTMLInputElement).value)"/></label>
      <label>Articulation<select :value="selectedEvent.articulation??'inherit'" @change="updateSelectedNote('articulation',($event.target as HTMLSelectElement).value)"><option value="inherit">Unmarked</option><option value="staccato">Staccato · (short playback)</option><option value="marcato_staccato">Marcato &gt; (accented)</option><option value="legato">Legato</option></select></label>
      <label>Sounding length (%) · {{Math.round((selectedEvent.gate??(selectedEvent.articulation?ARTICULATION_GATES[selectedEvent.articulation]:0.90))*100)}}%<input type="range" min="1" max="100" step="1" :value="Math.round((selectedEvent.gate??(selectedEvent.articulation?ARTICULATION_GATES[selectedEvent.articulation]:0.90))*100)" @input="updateSelectedNote('gate',($event.target as HTMLInputElement).value)"/><input type="number" min="1" max="100" step="1" :value="Math.round((selectedEvent.gate??(selectedEvent.articulation?ARTICULATION_GATES[selectedEvent.articulation]:0.90))*100)" @change="updateSelectedNote('gate',($event.target as HTMLInputElement).value)"/></label>
      <label v-if="noteInst.startsWith('Violin')">Approach slide · from pitch<select :value="selectedEvent.approachSlideFrom??'inherit'" @change="updateSelectedNote('approachSlideFrom',($event.target as HTMLSelectElement).value)"><option value="inherit">None</option><option v-for="pitch in Array.from({length:noteCtx.range[1]-noteCtx.range[0]+1},(_,i)=>i+noteCtx.range[0])" :key="pitch" :value="pitch">{{displayPitch(pitch)}} ({{pitch}})</option></select></label>
       <label v-if="noteInst.startsWith('Violin')||noteInst.startsWith('Voice')"><input type="checkbox" :checked="selectedEvent.vibrato??false" @change="updateSelectedNote('vibrato',String(($event.target as HTMLInputElement).checked))"/> {{noteInst.startsWith('Voice')?'Vibrato':'Mark vibrato (notation only)'}}</label>
       <label v-if="slideSupported">Slide to pitch (MIDI)<select :value="selectedEvent.slideTo??'inherit'" @change="updateSelectedNote('slideTo',($event.target as HTMLSelectElement).value)"><option value="inherit">No slide</option><option v-for="pitch in Array.from({length:noteCtx.range[1]-noteCtx.range[0]+1},(_,i)=>i+noteCtx.range[0])" :key="pitch" :value="pitch">{{displayPitch(pitch)}} ({{pitch}})</option></select></label>

      <label v-if="instrumentFamily(noteInst)==='Piano'">Written piano finger<select :value="selectedEvent.pianoFinger??''" @change="updateSelectedPianoFinger(($event.target as HTMLSelectElement).value)">
       <option value="">Unmarked</option><option v-for="finger in 5" :key="finger" :value="finger">{{finger}}</option>
      </select></label>
      <div v-if="instrumentFamily(noteInst)==='Piano'" class="tango-gesture-editor" aria-label="Piano glissando and sustain pedal">
        <h4>Piano expression</h4>
        <label>Glissando destination<select :value="selectedEvent.pianoGlissando?selectedEvent.pitch+selectedEvent.pianoGlissando.interval:''" @change="updatePianoExpression('target',($event.target as HTMLSelectElement).value)">
          <option value="">None</option><option v-for="pitch in Array.from({length:88},(_,i)=>21+i)" :key="pitch" :value="pitch" :disabled="pitch===selectedEvent.pitch">{{displayPitch(pitch)}}</option>
        </select></label>
        <template v-if="selectedEvent.pianoGlissando">
          <label>Keyboard sweep<select :value="selectedEvent.pianoGlissando.keys" @change="updatePianoExpression('keys',($event.target as HTMLSelectElement).value)"><option value="white">White keys</option><option value="black">Black keys</option><option value="chromatic">Chromatic</option></select></label>
          <label>Time to destination (quarter beats)<input type="number" min="0.125" step="0.125" :value="selectedEvent.pianoGlissando.beats" @change="updatePianoExpression('beats',($event.target as HTMLInputElement).value)"/></label>
        </template>
        <label>Sustain pedal from this note (quarter beats, 0 = off)<input type="number" min="0" step="0.25" :value="selectedEvent.pianoPedalBeats??0" @change="updatePianoExpression('pedal',($event.target as HTMLInputElement).value)"/></label>
        <small class="hint">The sweep may cross both staves. A new pedal marking releases and re-engages an existing pedal. Written note lengths remain unchanged.</small>
      </div>
      <div v-if="['Violin','Contrabass'].includes(instrumentFamily(noteInst))" class="tango-gesture-editor" aria-label="Bowed glissando and tremolo">
        <h4>Bowed expression</h4>
        <label>Glissando destination<select :value="selectedEvent.stringGlissando?selectedEvent.pitch+selectedEvent.stringGlissando.interval:''" @change="updateBowedExpression('target',($event.target as HTMLSelectElement).value)">
          <option value="">None</option><option v-for="pitch in Array.from({length:noteCtx.range[1]-noteCtx.range[0]+1},(_,i)=>i+noteCtx.range[0])" :key="pitch" :value="pitch" :disabled="pitch===selectedEvent.pitch">{{displayPitch(pitch)}}</option>
        </select></label>
        <label v-if="selectedEvent.stringGlissando">Time to destination (quarter beats)<input type="number" min="0.125" step="0.125" :value="selectedEvent.stringGlissando.beats" @change="updateBowedExpression('beats',($event.target as HTMLInputElement).value)"/></label>
        <label>Bowed tremolo<select :value="selectedEvent.bowedTremolo?.strokes??0" @change="updateBowedExpression('tremolo',($event.target as HTMLSelectElement).value)"><option :value="0">None</option><option :value="1">One slash</option><option :value="2">Two slashes</option><option :value="3">Three slashes</option></select></label>
        <label v-if="selectedEvent.bowedTremolo">Tremolo timing<select :value="selectedEvent.bowedTremolo.mode??'unmeasured'" @change="updateBowedExpression('mode',($event.target as HTMLSelectElement).value)"><option value="unmeasured">Unmeasured · free speed</option><option value="measured">Measured · rhythmic subdivision</option></select></label>
        <label v-if="selectedEvent.bowedTremolo&&selectedEvent.bowedTremolo.mode!=='measured'">Bow strokes per second (playback)<input type="number" min="4" max="24" step="1" :value="selectedEvent.bowedTremolo.rateHz??14" @change="updateBowedExpression('rate',($event.target as HTMLInputElement).value)"/></label>
        <small>Glissando and tremolo can coexist; the written note is not subdivided.</small>
      </div>
      <div v-if="slideSupported" class="tango-gesture-editor" aria-label="Tango gestures">
        <label>Expressive gesture<select :value="gesturePresetForNote(selectedEvent)" @change="setSelectedGesturePreset(($event.target as HTMLSelectElement).value)">
          <option value="">No special gesture</option>
          <option v-for="preset in GESTURE_PRESETS.filter(g=>noteInst.startsWith('Violin')||!g.value.startsWith('sirena'))" :key="preset.value" :value="preset.value">{{preset.label}}</option>
        </select></label>
        <template v-if="selectedEvent.gesture">
          <label v-for="(point,index) in selectedEvent.gesture.points.slice(1)" :key="'primary-'+index">
            {{index===0&&selectedEvent.gesture.points.length===3?'Turning pitch':'End pitch'}} · voice 1
            <select :value="point.pitch" @change="updateSelectedGesturePitch('points',index+1,($event.target as HTMLSelectElement).value)">
              <option v-for="pitch in Array.from({length:noteCtx.range[1]-noteCtx.range[0]+1},(_,i)=>i+noteCtx.range[0])" :key="pitch" :value="pitch">{{displayPitch(pitch)}}</option>
            </select>
          </label>
          <label v-for="(point,index) in (selectedEvent.gesture.partner??[])" :key="'partner-'+index">
            {{index===0?'Second voice start':index===1&&selectedEvent.gesture.partner?.length===3?'Second voice turn':'Second voice end'}}
            <select :value="point.pitch" @change="updateSelectedGesturePitch('partner',index,($event.target as HTMLSelectElement).value)">
              <option v-for="pitch in Array.from({length:noteCtx.range[1]-noteCtx.range[0]+1},(_,i)=>i+noteCtx.range[0])" :key="pitch" :value="pitch">{{displayPitch(pitch)}}</option>
            </select>
          </label>
          <small>Contours follow the written note length. Double sirenas require conservatively reachable adjacent violin strings. The stored gesture is preserved in .tango files.</small>
        </template>
      </div>
      <label>Subito dynamic (immediate change)<select :value="selectedEvent.subito??'inherit'" @change="updateSelectedNote('subito',($event.target as HTMLSelectElement).value)"><option value="inherit">No subito</option><option v-for="mark in dynamicMarks" :key="mark" :value="mark">subito {{mark}}</option></select></label>
      <label v-if="slideSupported">Swell to velocity<select :value="selectedEvent.swellTo??'inherit'" @change="updateSelectedNote('swellTo',($event.target as HTMLSelectElement).value)"><option value="inherit">No note swell</option><option v-for="v in [35,45,55,65,75,85,95,105,115,125]" :key="v" :value="v">{{v}} / 127</option></select></label>
      <label v-if="noteInst.startsWith('Violin')||noteInst==='Contrabass'">Technique<select :value="selectedEvent.technique??'inherit'" @change="updateSelectedNote('technique',($event.target as HTMLSelectElement).value)"><option value="inherit">None</option><option value="arco">Arco</option><option value="pizzicato">Pizzicato</option></select></label>
    </div></details></div><p class="hint">In the score, a dot beside the notehead adds half its written value. A dot above or below the note marks staccato.</p><p class="hint">Playback velocity: {{noteSoundingVelocity(selectedEvent)}} / 127 · Audible length: {{Number(noteSoundingDuration(selectedEvent).toFixed(2))}} beats. Marcato adds 14 velocity units to the base setting.</p></details></div>
    <p class="hint">Measure loop plays the current instrument only, at the song tempo and transposition, with note articulation, attack and sounding length. The loop uses your latest edits on its next repetition. Switching measures, instruments, songs or tabs stops playback. The note-click audition switch is independent of the measure loop.</p>
    <p class="hint">Articulation does not change the written rhythmic value. New staccato and marcato notes default to a quarter note (1 beat) unless you select a different written duration. Staccato defaults to 28% sounding length; marcato to 58% with a stronger accent; legato to 94%. The sounding-length control overrides these playback defaults. MusicXML exports a dot for unaccented staccato and a &gt; accent for accented staccato/marcato; exact sounding-length percentages apply only to the app's playback. Manual notes are saved in the .tango project, used in playback and MusicXML, and retained by Generate orchestra. “Restore generated measure” removes this instrument-measure's protection without touching other edits. Lead-sheet melody is unchanged.</p>
  </div>
  </section>
  <div v-if="noteFocusMode&&noteEditorTab==='notes'&&selectedEvent" class="note-focus-bottom" role="region" aria-label="Selected note quick editing">
    <template v-if="selectedEvent">
      <strong>{{displayPitch(selectedEvent.pitch)}} · beat {{Number((selectedEvent.start-selectedBar*project.beats+1).toFixed(2))}} · {{selectedEvent.duration}} beats</strong>
      <button type="button" class="secondary" aria-label="Move note earlier by half a beat" @click="nudgeSelectedNote(-0.5)">← ½</button>
      <button type="button" class="secondary" aria-label="Move note later by half a beat" @click="nudgeSelectedNote(0.5)">½ →</button>
      <button type="button" class="secondary" aria-label="Shorten note by quarter beat" @click="changeNoteDuration(-0.25)">Shorter −</button>
      <button type="button" class="secondary" aria-label="Lengthen note by quarter beat" @click="changeNoteDuration(0.25)">Longer +</button>
      <label class="note-focus-articulation">Articulation<select :value="selectedEvent.articulation??'inherit'" @change="updateSelectedNote('articulation',($event.target as HTMLSelectElement).value)"><option value="inherit">Unmarked</option><option value="staccato">Staccato ·</option><option value="marcato_staccato">Marcato &gt;</option><option value="legato">Legato</option></select></label>
      <template v-if="noteInst.startsWith('Bandoneon')">
       <label>Bellows direction<select :value="selectedEvent.bellowsDirection??''" @change="setSelectedBellows('bellowsDirection',($event.target as HTMLSelectElement).value)"><option value="">Auto / unmarked</option><option value="pull">Pull · open</option><option value="push">Push · close</option></select></label>
       <label v-if="selectedPhysicalLayout">Physical button<select :value="selectedEvent.bandoneonButtonId??''" @change="setSelectedBellows('bandoneonButtonId',($event.target as HTMLSelectElement).value)"><option value="">Auto</option><option v-if="selectedEvent.bandoneonButtonId&&!selectedBandoneonButtons.some(b=>b.id===selectedEvent.bandoneonButtonId)" :value="selectedEvent.bandoneonButtonId">Unavailable: {{selectedEvent.bandoneonButtonId}}</option><option v-for="b in selectedBandoneonButtons" :key="b.id" :value="b.id">{{b.hand}} · {{b.id}}</option></select></label>
       <small v-if="selectedBellowsSuggestion" class="hint">Suggested: {{selectedBellowsSuggestion.direction??'No continuous assignment'}}{{selectedBellowsSuggestion.button?' · button '+selectedBellowsSuggestion.button:''}}{{selectedBellowsSuggestion.reversal?' · reversal':''}}</small><small class="hint">Explicit direction and button choices constrain physical planning. Check conflicts in Arrangement Review.</small>
      </template>
      <label class="note-focus-articulation">Gesture<select :value="gesturePresetForNote(selectedEvent)" @change="setSelectedGesturePreset(($event.target as HTMLSelectElement).value)"><option value="">None</option><option v-for="preset in GESTURE_PRESETS.filter(g=>noteInst.startsWith('Violin')||!g.value.startsWith('sirena'))" :key="preset.value" :value="preset.value">{{preset.label}}</option></select></label>
      <button type="button" class="secondary" @click="noteFocusMore=!noteFocusMore;noteDetailsPopup=false">{{noteFocusMore?'Close details':'All note properties'}}</button>
      <button type="button" class="secondary" @click="deleteSelectedNote">Delete</button>
    </template>
    <span v-else class="hint">Select a note in the grid to edit its timing, articulation and duration here.</span>
  </div>
</section>
</template>
</main></div><footer v-if="!performanceMode">Local-first prototype · IndexedDB autosave and multiple local songs · Export .tango.json backups · MusicXML for MuseScore</footer></div>
</template>

<style>
/* About and release notes: responsive editorial layout, aligned with the DAW shell. */
.about-page{width:100%;max-width:1180px;margin:0 auto;padding:clamp(8px,1.5vw,20px) 0 32px;min-width:0}
.about-hero{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:clamp(22px,3.5vw,42px);border:1px solid #3b4d5b;border-radius:16px;background:radial-gradient(ellipse at 90% 0%,rgba(202,166,111,.13),transparent 58%),linear-gradient(125deg,#263645,#192630);box-shadow:0 10px 28px rgba(0,0,0,.13)}
.about-hero h1{margin:4px 0 8px;font-size:clamp(28px,4.5vw,48px);line-height:1.1;letter-spacing:-.035em;color:#f2f3f5}
.about-eyebrow{margin:0;color:#d4ad77;font-size:11px;font-weight:750;letter-spacing:.15em}
.about-version{margin:0;color:#b5c4ce;font-size:13px}
.about-hero-mark{font-size:clamp(62px,10vw,116px);line-height:1;color:#d0a970;opacity:.75;flex:0 0 auto}
.about-page .about-intro{max-width:760px;margin:20px 0 24px;font-size:clamp(15px,1.5vw,18px);line-height:1.65;color:#c6d1da}
.about-page .about-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.about-page .about-grid .editor{display:flex;flex-direction:column;align-items:flex-start;gap:10px;min-width:0;margin:0;padding:clamp(16px,2vw,23px);border:1px solid #354654;border-radius:12px;background:linear-gradient(155deg,#23313e,#1b2833);box-shadow:inset 0 1px rgba(255,255,255,.035);transition:border-color .16s ease,transform .16s ease,box-shadow .16s ease}
.about-page .about-grid .editor:hover{border-color:#5b6b77;box-shadow:0 6px 20px rgba(0,0,0,.12);transform:translateY(-2px)}
.about-page .about-grid .editor h2{font-size:17px;line-height:1.3;margin:0;color:#e8edf1}
.about-page .about-grid .editor p{flex:1;margin:0;color:#b6c5cf;line-height:1.55;font-size:13px}
.about-page .about-grid .editor button{margin-top:6px;min-height:36px;padding:7px 12px;border-radius:8px;font-size:12px}
.about-page .about-releases{margin:20px 0 0;padding:clamp(17px,2.5vw,28px);border:1px solid #354654;border-radius:13px;background:#1b2833}
.about-page .about-releases>h2{margin:0 0 5px;font-size:21px}
.about-page .about-releases>.muted{margin:0 0 14px}
.about-page .release-entry{padding:15px 0;border-top:1px solid #344452}
.about-page .release-entry h3{font-size:14px;line-height:1.45;color:#e4c18d;margin:0 0 5px}
.about-page .release-entry p{font-size:13px;line-height:1.65;margin:0;color:#bac7d0}
@media(max-width:700px){
 .about-page{padding:4px 0 24px}
 .about-hero{padding:20px;gap:12px;border-radius:12px}
 .about-hero-mark{font-size:60px}
 .about-page .about-grid{grid-template-columns:1fr;gap:10px}
 .about-page .about-grid .editor{padding:17px}
 .about-page .about-intro{margin:16px 0 20px}
}
@media(max-width:380px){.about-hero-mark{display:none}}
@media(prefers-reduced-motion:reduce){.about-page .about-grid .editor{transition:none}.about-page .about-grid .editor:hover{transform:none}}

/* About page follows the full-width workbench, with releases alongside features. */
.about-page{max-width:none;width:100%;box-sizing:border-box;margin:0;padding:clamp(8px,1.4vw,22px) 0 32px}
.about-page .about-hero{width:100%;box-sizing:border-box}
.about-page .about-intro{max-width:1000px}
.about-content-columns{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(360px,.95fr);gap:clamp(14px,1.8vw,28px);align-items:start;min-width:0}
.about-content-columns>.about-grid{min-width:0;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start}
.about-content-columns>.about-releases{min-width:0;margin:0}
.about-page>.hint{margin-top:20px;line-height:1.55}
@media(max-width:1250px){
 .about-content-columns{grid-template-columns:minmax(0,1fr) minmax(320px,.9fr)}
 .about-content-columns>.about-grid{grid-template-columns:1fr}
}
@media(max-width:850px){
 .about-content-columns{grid-template-columns:minmax(0,1fr)}
 .about-content-columns>.about-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:600px){
 .about-content-columns>.about-grid{grid-template-columns:1fr}
 .about-page .about-hero{padding:20px}
}

/* Compact expandable release outline, inspired by the article reader. */
.about-content-columns{grid-template-columns:minmax(260px,.75fr) minmax(0,1.25fr)}
.about-content-columns>.about-grid{grid-template-columns:1fr}
.about-page .release-group-heading{margin:20px 0 8px;color:#e4c18d;font-size:15px}
.about-page .release-point{padding:4px 0;border-top:0}
.release-point>summary{position:relative;cursor:pointer;list-style:none;min-height:44px;padding:10px 30px 10px 12px;border-left:2px solid #455764;overflow-wrap:anywhere}
.release-point>summary::-webkit-details-marker{display:none}
.release-point>summary::after{content:'+';position:absolute;right:8px;top:10px;color:#d4ad77;font-size:18px}
.release-point[open]>summary{border-color:#d4ad77}
.release-point[open]>summary::after{content:'−'}
.release-point>summary:focus-visible{outline:2px solid #d4ad77;outline-offset:2px}
.release-label,.release-cue,.release-point>summary>strong{display:block}
.release-label{color:#a7b8c5;font-size:11px;letter-spacing:.06em;text-transform:uppercase}
.release-point>summary>strong{font-size:14px;line-height:1.45;color:#e8edf1}
.release-cue{color:#bac7d0;font-size:12px;line-height:1.5;margin-top:4px}
.release-point[open]>summary>.release-cue{display:none}
.release-passage{padding:4px 12px 10px 25px;color:#bac7d0;font-size:13px;line-height:1.65;overflow-wrap:anywhere}
.release-passage h4{margin:8px 0 4px;color:#e4c18d;font-size:13px}
.release-passage ul{padding-left:18px;margin:4px 0 12px}
.release-passage li{margin:5px 0}
@media(max-width:850px){.about-content-columns{grid-template-columns:minmax(0,1fr)}.about-content-columns>.about-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){.about-content-columns>.about-grid{grid-template-columns:1fr}.about-page .about-releases{padding:14px}.release-point>summary{padding-left:10px}}

/* Consecutive piano-roll measures share a horizontal row; two fit on tablet screens. */
.note-multibar-grid{display:grid;grid-template-columns:repeat(var(--visible-measures,1),minmax(360px,1fr));gap:8px;align-items:start;width:100%;min-width:max-content}
.note-multibar-measure{min-width:0}
.note-multibar-measure .note-grid{min-width:0;width:100%;table-layout:fixed}
.note-multibar-measure .note-grid .note-pitch-label{width:58px;min-width:58px}
.note-multibar-measure .note-grid thead th:not(.note-pitch-label){width:auto;min-width:0;padding-left:0;padding-right:0;font-size:10px}
.note-multibar-measure .note-grid .note-beat-swipe-header small{font-size:9px}
@media(max-width:740px){.note-multibar-grid{grid-template-columns:repeat(var(--visible-measures,1),minmax(320px,1fr))}}

/* One continuous time axis: note bars extend naturally across measure boundaries. */
.note-continuous-grid{width:100%;min-width:max-content}
.note-continuous-table{min-width:calc(58px + var(--grid-steps)*22px);width:100%;table-layout:fixed}
.note-continuous-table .note-pitch-label{width:58px;min-width:58px}
.note-continuous-table thead th:not(.note-pitch-label){min-width:0;width:auto;padding:2px 0;font-size:10px}
.note-continuous-table .note-multibar-title{width:100%;min-height:30px}

/* Explicit CSS-grid rows avoid Safari's unstable colspan table sizing. */
.note-continuous-grid{width:100%;box-sizing:border-box;min-width:0}
.note-continuous-row{display:grid;grid-template-columns:64px minmax(0,1fr);width:100%;box-sizing:border-box}
.note-continuous-measures{min-height:40px;position:sticky;top:0;z-index:5;background:#263642}
.note-continuous-beats{position:sticky;top:40px;z-index:4;background:#263642}
.note-continuous-pitch-title,.note-continuous-pitch-label{position:sticky;left:0;z-index:3}
.note-grid-scroll{overflow-anchor:none;touch-action:pan-x pan-y}
.note-continuous-grid .note-bar,.note-continuous-grid .note-resize-handle{touch-action:none}
.note-continuous-grid.brush-active .note-lane-grid{touch-action:none;cursor:crosshair}
.note-continuous-grid.brush-active .note-lane-grid button{cursor:crosshair}
.note-continuous-beats{min-height:45px}
.note-continuous-pitch-title,.note-continuous-pitch-label{background:#253440!important;color:#e2c38d;border:0;border-right:1px solid #455361;border-bottom:1px solid #3b4a59;box-sizing:border-box;padding:5px 3px;text-align:center;white-space:nowrap;overflow:hidden}
.note-continuous-pitch-title{font-size:11px;color:#d8e1e9;display:flex;align-items:center;justify-content:center}
.note-continuous-grid .note-pitch-audition{width:100%;min-height:0;height:28px;display:flex;justify-content:center;align-items:center;font-size:11px}
.note-continuous-measure-heads{display:grid;grid-template-columns:repeat(var(--visible-measures),minmax(0,1fr));min-width:0}
.note-continuous-measure-heads .note-multibar-title{width:100%;min-width:0;min-height:40px;padding:4px;white-space:nowrap;overflow:hidden;border-radius:0;border:1px solid #455361;background:#293947;color:#dbe5ed;font-size:12px}
.note-continuous-measure-heads .note-multibar-active{background:#445365;color:#ffe1ad}
.note-continuous-beat-heads{display:grid;grid-template-columns:repeat(var(--grid-steps),minmax(0,1fr));width:100%;min-width:0}
.note-continuous-beat{min-width:0;background:#263642;border-right:1px solid #3b4a59;border-bottom:1px solid #3b4a59;padding:5px 0;text-align:center;color:#d8e1e9;font-size:10px;overflow:hidden}
.note-continuous-beat small{display:block;white-space:nowrap;overflow:hidden;font-size:9px;color:#c9ae85}
.note-continuous-beat.note-downbeat,.note-continuous-pitch-row .note-grid-cell.note-downbeat{border-left:2px solid #73899a}
.note-continuous-pitch-row{min-height:28px}
.note-continuous-pitch-row .note-lane-grid{width:100%;min-width:0}
.note-continuous-grid .note-bar{min-height:0;height:24px}
.note-draft-original{position:absolute;top:0;height:24px;box-sizing:border-box;z-index:4;border:2px dashed currentColor;border-radius:5px;pointer-events:none;font-weight:bold;text-align:right;padding-inline:3px}
.note-draft-original[data-edit-preview="deleted"]{text-decoration:line-through}
.note-bar[data-edit-preview="added"]::after,.note-bar[data-edit-preview="modified"]::after{position:absolute;right:5px;top:0;font-weight:bold;pointer-events:none}
.note-bar[data-edit-preview="added"]::after{content:'+'}
.note-bar[data-edit-preview="modified"]::after{content:'~'}
/* Keep the complete time axis scrollable while mounting only nearby measures. */
.note-continuous-measure-heads,.note-continuous-beat-heads{display:block;position:relative}
.note-continuous-pitch-row .note-lane-grid{display:block;position:relative}
.note-grid-window{position:absolute;top:0;height:100%;min-width:0;display:grid}
.note-grid-window-measures{grid-template-columns:repeat(var(--note-window-measures),minmax(0,1fr))}
.note-grid-window-beats,.note-grid-window-cells{grid-template-columns:repeat(var(--note-window-steps),minmax(0,1fr))}

/* Keep an active note loop compact even though global .play fills its parent. */
.note-editor-section .note-loop-toggle{width:auto;flex:0 0 auto;white-space:nowrap}
.note-editor-section .note-delete-action{width:auto;flex:0 0 auto;white-space:nowrap;min-height:40px}
.note-properties-popup-header{flex-wrap:wrap}
.note-properties-popup-header .note-delete-action{margin-left:auto}
.lyric-selected-editor .note-delete-action{align-self:end}

/* Use the actual workspace width in normal mode, rather than offsetting a
   100%-wide section beyond the main content box with a negative margin.
   This also handles iPad breakpoints where the main padding differs. */
.layout>main.note-workspace-main{padding-inline:4px}
.note-editor-section:not(.note-focus-mode){
  width:100%;
  max-width:none;
  margin-inline:0;
  padding-inline:0;
}
.note-editor-section .note-unified-toolbar{
  display:flex;flex-wrap:wrap;align-items:end;gap:7px 10px;
  box-sizing:border-box;min-width:0;
}
.note-editor-section .compact-note-toolbar.note-unified-toolbar{margin:0 0 4px;padding:6px;border-radius:6px}
.note-editor-section .note-focus-toolbar.note-unified-toolbar{margin:0 -3px 3px;padding:5px 6px}
.note-toolbar-part,.note-toolbar-transport,.note-toolbar-actions{min-width:0}
.note-toolbar-part{
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:end;gap:5px;
  flex:1 1 240px;max-width:340px;
}
.note-toolbar-part>label{display:grid;gap:3px;margin:0;min-width:0;font-size:11px}
.note-toolbar-part .note-focus-identity{align-self:center;margin:0;min-width:0;white-space:normal;overflow-wrap:anywhere}
.note-toolbar-transport{display:flex;align-items:end;gap:5px;flex:0 1 auto;max-width:100%}
.note-toolbar-transport>.measure-range-control{
  display:grid;grid-template-columns:auto minmax(0,96px) auto minmax(0,96px) auto;
  align-items:end;gap:4px;flex:0 1 auto;
}
.note-toolbar-transport>.measure-range-control :deep(label){white-space:nowrap;margin:0;min-width:0}
.note-toolbar-transport>.measure-range-control :deep(.section-range-picker){align-self:end}
.note-toolbar-transport>.measure-range-control :deep(.section-range-dropdown){min-height:42px;box-sizing:border-box}
.note-toolbar-transport>.measure-range-control :deep(.range-arrow){min-width:32px;width:32px;padding-inline:4px}
.note-editor-section .note-unified-toolbar select{
  width:100%;min-width:0;max-width:none;min-height:42px;
  margin:0;padding:4px 6px;box-sizing:border-box;font-size:13px;
}
.note-toolbar-actions{display:flex;flex-wrap:wrap;gap:4px}
.note-editor-section .note-unified-toolbar button{
  flex:0 0 auto;min-height:42px;margin:0;padding:5px 7px;font-size:12px;white-space:nowrap;
}
.note-unified-toolbar .note-focus-enter{border-color:#d0a66b;font-weight:700}
.note-unified-toolbar .note-loop-toggle{min-width:58px}
@media(max-width:880px){
  .note-editor-section .compact-note-toolbar.note-unified-toolbar{position:relative}
  /* The part and edition selectors keep their room. The range and editing
     shortcuts can share the next line until their actual widths need a wrap. */
  .note-toolbar-part{flex:1 0 100%;max-width:none}
  .note-toolbar-transport>.measure-range-control{grid-template-columns:auto minmax(0,1fr) auto minmax(0,1fr) auto;flex:1 1 0}
}
@media(max-width:700px){
  .note-toolbar-transport,.note-toolbar-actions{flex:1 0 100%;max-width:none}
}
.note-editor-section:not(.note-focus-mode) .note-subtabs{margin:3px 0 4px;padding:0;gap:4px}
.note-editor-section:not(.note-focus-mode) .note-subtabs button{padding:7px 10px}
@media(max-width:600px){
 .note-editor-section:not(.note-focus-mode) .note-subtabs{grid-template-columns:repeat(5,minmax(0,1fr))}
 .note-editor-section:not(.note-focus-mode) .note-subtabs button{padding-inline:2px;font-size:12px;min-height:38px}
}
.note-editor-section:not(.note-focus-mode) .note-editor-panel{
  padding:0;
  margin:0;
  border-radius:4px;
}
.note-editor-section:not(.note-focus-mode) #note-panel-notes.inspector-open .note-editor-panel{padding-right:0}
.note-editor-section:not(.note-focus-mode) .note-staff-panel{margin:2px 0 4px}
.note-editor-section:not(.note-focus-mode) .note-context-panel{margin:2px 0 3px;padding:2px 3px}

.note-editor-section.note-focus-mode{
  padding:0 3px calc(10px + env(safe-area-inset-bottom));
}
.note-editor-section.note-focus-mode.note-focus-has-selection{
  padding-bottom:calc(96px + env(safe-area-inset-bottom));
}
/* The same tabs work in both normal and focus modes. */
.note-editor-section.note-focus-mode>.note-subtabs{
  display:flex!important;
  flex-wrap:nowrap;
  gap:3px;
  margin:0 0 2px;
  padding:0 2px;
  min-width:0;
  overflow-x:auto;
  overflow-y:hidden;
  -webkit-overflow-scrolling:touch;
  scrollbar-width:thin;
  border-bottom:1px solid #435462;
}
.note-editor-section.note-focus-mode>.note-subtabs button{
  flex:0 0 auto;
  white-space:nowrap;
  min-height:38px;
  padding:5px 10px;
  font-size:12px;
}
.note-editor-section.note-focus-mode [role=tabpanel]>.editor{margin-top:2px}
.note-editor-section.note-focus-mode #note-panel-capture>.editor{padding:8px}
.note-editor-section.note-focus-mode .note-grid-scroll{max-height:calc(100dvh - 160px)}
.note-editor-section.note-focus-mode.note-focus-has-selection .note-grid-scroll{max-height:calc(100dvh - 245px)}
.note-editor-section.note-focus-mode .note-editor-panel{margin:0;padding:0;border-radius:3px}
.note-editor-section.note-focus-mode .note-staff-panel{margin:2px 0 4px}
.note-editor-section.note-focus-mode .note-context-panel{margin:2px 0 3px;padding:2px 3px}
.note-editor-section .note-context-panel .note-context{margin:0;gap:3px 4px}
.note-editor-section .note-context-panel .note-context span{padding:3px 5px}
@media(max-width:700px){
  .note-editor-section:not(.note-focus-mode){padding-inline:2px}
  .note-editor-section.note-focus-mode{padding-inline:2px}
  .note-editor-section.note-focus-mode.note-focus-has-selection{padding-bottom:calc(155px + env(safe-area-inset-bottom))}
  .note-editor-section.note-focus-mode .note-grid-scroll{max-height:calc(100dvh - 195px)}
  .note-editor-section.note-focus-mode.note-focus-has-selection .note-grid-scroll{max-height:calc(100dvh - 280px)}
}

.note-playability-warnings{display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:#372b21;border:1px solid #a9844b;border-radius:6px;padding:5px 8px;margin:3px 0 5px;font-size:11px}
.note-playability-warnings strong{color:#f6d39c}
.note-playability-warnings span{padding:2px 5px;border-radius:3px;background:#4a3626}
.note-playability-warnings small{color:#d0b79a}

/* Milestone 1: explicit articulations, expressive pitch trajectories and skills. */
.instrument-skill-tag{display:inline-flex;align-items:center;justify-content:center;border:1px solid #8b9ca9;border-radius:4px;padding:1px 5px;font-size:10px;font-weight:750;color:#e8d5a7;white-space:nowrap;background:#30404d;line-height:1.2}
.note-bar-accented{border-top:3px solid #f6d08c}
.note-bar-staccato{border-top:2px dotted #e7edf5}
.note-attack-mark{position:absolute;top:-15px;left:13px;font-size:19px;line-height:18px;color:#ffe1aa;text-shadow:0 0 2px #142432;pointer-events:none;font-weight:900}
.note-gesture-mini{position:absolute;inset:1px 11px auto 11px;height:21px;width:calc(100% - 22px);overflow:visible;pointer-events:none}
.note-gesture-mini polyline{fill:none;stroke:#1c4055;stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}
.note-gesture-mini polyline.secondary{stroke:#8b361d;stroke-dasharray:3 2}
.note-gesture-label{display:block;position:relative;z-index:1;font-size:9px;line-height:20px;letter-spacing:.02em;text-shadow:0 0 3px #efd8ad;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tango-gesture-editor{display:flex;flex-wrap:wrap;align-items:end;gap:6px;border:1px solid #6d8292;border-radius:6px;padding:5px;margin:3px 0}
.tango-gesture-editor label{min-width:125px;flex:1 1 150px}
.tango-gesture-editor small{flex:1 1 100%;color:#b2c5d0}
.performance-roll-note.performance-note-accent{background:#e3a34f;border-color:#ffdf9d}
.performance-roll-note.performance-note-staccato{border-top:3px dotted #f1f5f9}
.performance-roll-note.performance-note-expressive{border-color:#b5e4ed}
.performance-attack-mark{position:absolute;top:-15px;left:0;color:#f6d08c;font-size:18px;font-weight:900;text-shadow:0 1px 3px #111;pointer-events:none}
.performance-gesture-layer{position:absolute;inset:0;width:100%;height:100%;overflow:hidden;pointer-events:none;z-index:2}
.performance-gesture-path{fill:none;stroke:#86e6f2;stroke-width:3;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke;opacity:.9}
.performance-gesture-path.secondary{stroke:#efba75;stroke-dasharray:4 3}
.performance-gesture-path.latigo{stroke:#f6b55f;stroke-width:4}


/* Independent editable part editions, not a global simplified-score switch. */
.orchestration-editions-bar{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:4px 0 8px;padding:7px;border:1px solid #556472;border-radius:7px;background:#24323d}
.orchestration-editions-bar>.hint{margin:0;flex:1 1 390px;font-size:11px}
.orchestration-edition-selectors{width:100%;display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:5px}
.instrument-edition-label{display:flex;flex-direction:column;gap:1px;font-size:11px;min-width:0}
.instrument-edition-label select{width:100%;max-width:100%;padding:5px 6px;margin:0}
@media(max-width:700px){.orchestration-edition-selectors{grid-template-columns:repeat(auto-fit,minmax(145px,1fr))}.orchestration-editions-bar{padding:4px}}

/* Milestone 4: deliberate preset-onset cues and contextual instrument menus. */
.note-rhythm-snap-bar{display:flex;align-items:center;gap:7px 13px;flex-wrap:wrap;padding:4px 6px;border-top:1px solid #536574;border-bottom:1px solid #536574;margin:3px 0 6px;background:#263540}
.note-rhythm-snap-bar label{display:flex;align-items:center;gap:7px;margin:0;font-size:11px;white-space:nowrap}
.note-rhythm-snap-bar select{max-width:190px;min-width:145px;margin:0;padding:4px 5px;font-size:11px;min-height:32px}
.note-rhythm-snap-bar small{font-size:11px;color:#c5d1dc;line-height:1.35;flex:1 1 200px}
/* One compact row replaces separate context and snap bands. */
.note-editor-meta{display:flex;align-items:center;flex-wrap:wrap;gap:3px 10px;margin:0 0 3px;padding:3px 5px;border:1px solid #435462;border-radius:6px;background:#20303c;min-width:0}
.note-editor-section .note-editor-meta .note-context-panel{flex:1 1 550px;min-width:0;margin:0;padding:0;border:0;background:transparent}
.note-editor-section .note-editor-meta .note-rhythm-snap-bar{flex:0 1 auto;max-width:100%;margin:0;padding:0;gap:5px;border:0;background:transparent}
.note-editor-section .note-editor-meta .note-context{gap:2px 4px}
.note-editor-section .note-editor-meta .note-context span{padding:2px 5px}
.note-editor-section .note-editor-meta .note-rhythm-snap-bar label{min-height:34px}
.note-editor-section .note-editor-meta .note-active-measure{color:#f1d49d;background:#304451;border:1px solid #6e7f87;font-weight:650}
.note-editor-section.note-focus-mode .note-editor-meta{margin-bottom:2px}
.note-continuous-beat.note-rhythm-guide{box-shadow:inset 3px 0 0 #e9be73}
.note-continuous-beat.note-rhythm-guide::after{content:'◆';position:absolute;right:3px;top:0;font-size:8px;color:#f6c879}
.note-continuous-pitch-row .note-grid-cell.note-rhythm-guide{box-shadow:inset 2px 0 0 rgba(236,191,115,.52)}
.note-bar-rhythm{outline:1px solid #f0d48f;outline-offset:-3px}
.note-rhythm-cue{position:absolute;right:11px;top:-2px;font-size:12px;line-height:1;color:#704016;text-shadow:0 0 1px #fff0b8;pointer-events:none}
.note-rhythm-inspector{display:flex;flex-wrap:wrap;align-items:center;gap:7px;padding:6px;border:1px solid #4b6174;border-radius:5px;background:#293a46}
.note-rhythm-inspector>span{font-size:12px;flex:1 1 175px;color:#eed6a7}
.note-rhythm-inspector button{min-height:34px}
.performance-roll-note.performance-note-rhythm{box-shadow:inset 0 -2px 0 #f1c879}
.performance-rhythm-mark{position:absolute;right:-2px;top:-13px;color:#f1c879;font-size:11px;line-height:11px;pointer-events:none}
.instrument-context-trigger{display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;min-width:28px;min-height:30px;border:1px solid #607382;border-radius:5px;background:#293c4b;color:#f3deb3;padding:3px 6px;margin-left:3px;cursor:pointer}
.instrument-context-trigger:hover,.instrument-context-trigger:focus-visible{background:#405b6f}
.instrument-context-backdrop{position:fixed;inset:0;z-index:25000;background:rgba(6,12,18,.68);display:flex;align-items:center;justify-content:center;padding:12px}
.instrument-context-dialog{width:min(410px,100%);max-height:calc(100dvh - 24px);overflow:auto;background:#263642;color:#e6eef4;border:1px solid #8797a7;box-shadow:0 12px 35px #0008;border-radius:9px;padding:12px;display:grid;gap:8px}
.instrument-context-header{display:flex;align-items:center;justify-content:space-between;gap:8px}
.instrument-context-header strong{font-size:16px}.instrument-context-dialog p,.instrument-context-dialog small{font-size:12px;color:#c2d1db;margin:0;line-height:1.4}
.instrument-context-actions{display:grid;grid-template-columns:1fr;gap:6px}
.instrument-context-actions button{text-align:left;min-height:38px}
.instrument-context-dialog label{display:grid;gap:3px;font-size:12px;margin:0}
.instrument-context-dialog select{min-height:40px;margin:0}
@media (max-width:580px){.note-rhythm-snap-bar{padding:3px;gap:3px}.note-rhythm-snap-bar select{max-width:168px}.instrument-context-dialog{max-width:100%}}


/* Contextual sheets reuse the same editors rather than storing a parallel edit state. */
.context-sheet-backdrop{position:fixed;inset:0;z-index:28000;background:rgba(6,12,18,.7);display:flex;align-items:center;justify-content:center;padding:12px}
.context-sheet-dialog{display:grid;gap:7px;background:#253642;color:#edf3f6;border:1px solid #8599a8;border-radius:9px;box-shadow:0 14px 35px #0009;padding:12px;width:min(430px,100%);max-height:calc(100dvh - 24px);overflow:auto}
.context-sheet-header{display:flex;align-items:center;justify-content:space-between;gap:8px}
.context-sheet-header strong{font-size:15px}.context-sheet-dialog p{font-size:12px;line-height:1.45;color:#cbd8e0;margin:2px 0}
.context-sheet-dialog>button{min-height:38px;text-align:left}
.context-sheet-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.context-sheet-two>button{min-height:38px}
.rhythm-event{touch-action:pan-y;user-select:none;-webkit-user-select:none}
.rhythm-context-hint{font-weight:bold;font-size:13px;opacity:.75;pointer-events:none;margin-left:4px}
.rhythm-selected-context-action{display:flex;align-items:center;gap:8px;justify-content:space-between;flex-wrap:wrap;grid-column:1/-1}
.rhythm-selected-context-action strong{font-size:12px}.rhythm-selected-context-action button{min-height:34px}
.dynamics-measure-tile{position:relative;min-width:0}
.dynamics-measure-main{width:100%;min-height:77px;padding-right:27px;overflow:hidden;word-wrap:break-word}
.dynamics-more{position:absolute;right:2px;top:3px;min-height:30px;min-width:26px;padding:1px 4px;border:1px solid #607380;border-radius:5px;font-size:17px}
.dynamics-hairpin-item{display:flex;align-items:stretch;min-width:0;overflow:visible}
.dynamics-hairpin-main{flex:1;min-width:0;padding:2px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:11px;border-radius:4px 0 0 4px}
.dynamics-hairpin-more{flex:0 0 25px;padding:0;border-radius:0 4px 4px 0;border-left:0;font-size:17px}
.dynamics-measure-main:focus-visible,.dynamics-more:focus-visible,.dynamics-hairpin-main:focus-visible,.dynamics-hairpin-more:focus-visible{outline:2px solid #f3c77c;outline-offset:1px}
@media(max-width:480px){.context-sheet-dialog{padding:8px}.context-sheet-two{gap:5px}.context-sheet-two button{font-size:11px}.dynamics-hairpin-more{flex-basis:23px}}

/* Desktop: a full-width modern menu. iPad portrait keeps accessible horizontal navigation. */
.tabs.workspace-menu{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;width:100%;margin:12px 0 16px;padding:5px;border:1px solid #405263;border-radius:12px;background:linear-gradient(180deg,#24313d,#18232e);box-shadow:0 6px 22px #0003;overflow:visible}
.tabs.workspace-menu button{min-width:0;min-height:48px;padding:9px 8px;border:1px solid transparent;border-radius:9px;white-space:normal;line-height:1.25;text-wrap:balance;color:#ccd6df;font-size:clamp(11px,1vw,14px);font-weight:650;background:transparent;box-shadow:none!important;transition:background-color .15s,border-color .15s}
.tabs.workspace-menu button:hover{background:#354859}
.tabs.workspace-menu button.active{color:#1d2229;background:linear-gradient(180deg,#f2d3a1,#caa16b);border-color:#f4d5a3;box-shadow:inset 0 1px #fff5,0 2px 10px #0004!important}
.tabs.workspace-menu button:focus-visible{outline:2px solid #f3d4a1;outline-offset:1px}
@media(max-width:820px){.tabs.workspace-menu{display:flex;overflow-x:auto;scrollbar-width:thin;overscroll-behavior-x:contain}.tabs.workspace-menu button{flex:0 0 138px;white-space:normal}}
.instrument-context-edition-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.instrument-context-edition-actions button{min-width:0;min-height:43px;font-size:12px;line-height:1.3;text-align:center}
.performance-workspace.performance-expanded{width:100%;max-width:none;min-height:calc(100dvh - 84px);padding:clamp(8px,1.5vw,22px);gap:12px;display:flex;flex-direction:column}
.performance-stage-header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}
.performance-stage-header h2{font-size:clamp(18px,2vw,27px);margin:0;line-height:1.15;overflow-wrap:anywhere}
.performance-eyebrow{display:block;color:#e4bf84;font-weight:750;text-transform:uppercase;letter-spacing:.15em;font-size:10px;margin-bottom:3px}
.performance-view-switch{display:flex;gap:4px;padding:4px;border:1px solid #405364;background:#1b2935;border-radius:10px}
.performance-view-switch button{border:0;background:transparent;border-radius:7px;padding:9px 14px;min-height:40px;font-size:13px}
.performance-view-switch button.selected{background:#d4ac75;color:#182430;font-weight:800}
.performance-harmony-bar{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1.5fr);gap:8px}
.performance-harmony-bar>div{min-width:0;background:#23323f;border:1px solid #475a6b;border-radius:12px;padding:12px 15px;display:flex;flex-direction:column;gap:4px;justify-content:center}
.performance-harmony-bar span,.performance-harmony-bar small{font-size:clamp(11px,1.05vw,14px);color:#b9cbd9;line-height:1.25}
.performance-harmony-bar strong{font-size:clamp(20px,3.3vw,48px);color:#ffe0ad;line-height:1.05;overflow-wrap:anywhere}
.performance-harmony-next strong{color:#d9e7f2}
.performance-harmony-pulse strong{font-size:clamp(16px,2vw,25px)}
.performance-beat-strip{display:grid;grid-auto-columns:1fr;grid-auto-flow:column;gap:5px;margin-top:5px}
.performance-beat-strip span{height:8px;border-radius:4px;background:#415565}
.performance-beat-strip span.elapsed{background:#897454}
.performance-beat-strip span.current{background:#ffd28b;box-shadow:0 0 0 2px #ffd28b44}
.performance-compact-bar{margin:0}
.performance-cue-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));grid-auto-rows:minmax(175px,1fr);gap:10px;flex:1;align-content:stretch}
.performance-cue-panel{display:flex;flex-direction:column;text-align:left;align-items:stretch;min-width:0;gap:9px;padding:12px 14px;border:1px solid #526475;border-radius:12px;background:linear-gradient(160deg,#293a48,#1b2834);box-shadow:inset 0 1px #ffffff14;color:#f3f6f8}
.performance-cue-panel.performance-cue-playing{border-color:#d5aa6d;box-shadow:inset 0 3px #d8a862,0 0 0 1px #d8a86222}
.performance-cue-panel.performance-cue-rest{opacity:.78}
.performance-cue-panel.performance-cue-focus{outline:2px solid #8bc5f3;outline-offset:0}
.performance-cue-identity{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.performance-cue-identity>strong{font-size:clamp(15px,1.6vw,22px);margin-right:auto}
.performance-cue-activity{font-size:11px;color:#c1cbd3;padding:3px 7px;border:1px solid #5a6d79;border-radius:99px}
.performance-cue-activity.is-playing{color:#c4ffdf;border-color:#489b74;background:#285440}
.performance-cue-role{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:5px 0}
.performance-cue-role strong{font-size:clamp(22px,2.4vw,34px);text-transform:capitalize;line-height:1.05;color:#ffe0ae}
.performance-cue-panel small{font-size:clamp(10px,.95vw,12px);color:#b5c6d2;overflow-wrap:anywhere}
.performance-cue-next{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;border-top:1px solid #506273;padding-top:9px;margin-top:auto}
.performance-cue-next>span{display:flex;flex-direction:column;gap:3px;min-width:0}
.performance-cue-next strong{font-size:clamp(16px,1.6vw,24px);line-height:1.1;text-transform:capitalize;color:#e0eaf2;overflow-wrap:anywhere}
.performance-cue-entry{color:#f7d79d;font-size:12px;font-weight:700}
.performance-vocal-cue{display:grid;gap:6px;padding:10px 16px;border:1px solid #af9067;border-radius:12px;background:#392f29}
.performance-vocal-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:13px}
.performance-vocal-heading>span{color:#f5d3a4}
.performance-vocal-cue .performance-lyric-line{min-height:0;font-size:clamp(18px,2vw,30px);gap:5px 12px}
.performance-count-beats{display:flex;justify-content:center;gap:10px}
.performance-count-beats span{display:flex;align-items:center;justify-content:center;width:clamp(34px,4vw,52px);height:clamp(34px,4vw,52px);font-size:20px;font-weight:850;border-radius:50%;border:2px solid #716254;background:#302924;color:#a89785}
.performance-count-beats span.current{background:#ffd48d;color:#1d2630;border-color:#fff0c9;transform:scale(1.13)}
.performance-count-beats span.passed{background:#674c2d;color:#f6d49e}
.performance-roll-note.performance-note-continuation{border-left-style:dashed;border-top-left-radius:0;border-bottom-left-radius:0}
.performance-roll-note.performance-note-tied{border-right-style:dashed;border-top-right-radius:0;border-bottom-right-radius:0}
@media(max-width:720px){.performance-harmony-bar{grid-template-columns:repeat(2,minmax(0,1fr))}.performance-harmony-bar>div{padding:8px}.performance-cue-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(185px,1fr)}.performance-cue-panel{padding:8px;gap:5px}.performance-cue-next{gap:5px}.performance-cue-next strong{font-size:15px}}
@media(max-width:430px){.performance-cue-grid{grid-template-columns:minmax(0,1fr)}.performance-cue-next strong{font-size:17px}.performance-view-switch{width:100%}.performance-view-switch button{flex:1}}


/* Stage v2: keep key/chord/form in one predictable, glanceable right-hand panel. */
.performance-workspace.performance-expanded{gap:7px;min-height:calc(100dvh - 70px)}
.performance-stage-header{display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0;min-height:30px}
.performance-stage-title{font-size:clamp(13px,1.5vw,18px);font-weight:650;color:#dbe5ed;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.performance-stage-label{font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:#e2bd82;white-space:nowrap;font-weight:750}
.performance-stage-layout{display:grid;grid-template-columns:minmax(0,1fr) clamp(275px,23vw,375px);gap:12px;flex:1;min-height:0;align-items:stretch}
.performance-stage-main{min-width:0;display:flex;flex-direction:column;gap:9px;min-height:0}
.performance-stage-main .performance-compact-bar{padding:0 1px;gap:6px;flex-wrap:wrap}
.performance-stage-main .performance-compact-seek{min-width:170px;flex:1 1 200px}
.performance-stage-main .performance-section-nav{display:flex;gap:4px;margin-left:auto;align-items:center}
.performance-stage-main .performance-roll-panel{min-width:0;flex:1}
.performance-stage-main .performance-roll{height:clamp(230px,39dvh,490px)}
.performance-stage-main .performance-ensemble{min-width:0}
.performance-harmony-sidebar{display:flex;flex-direction:column;gap:12px;min-width:0;border:1px solid #63778a;border-radius:14px;padding:14px;background:linear-gradient(165deg,#243746,#192734);box-shadow:inset 0 1px #ffffff16}
.performance-harmony-sidebar h3{text-transform:uppercase;letter-spacing:.12em;font-size:12px;color:#f2d0a0;margin:0;font-weight:800}
.performance-harmony-group{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.performance-harmony-item{display:flex;flex-direction:column;align-items:flex-start;justify-content:start;min-height:110px;min-width:0;padding:10px 9px;border:1px solid #536879;border-radius:9px;background:#263948;gap:6px}
.performance-harmony-item small{font-size:clamp(11px,.95vw,13px);line-height:1.2;color:#b6c8d6;font-weight:700}
.performance-harmony-item strong{font-size:clamp(28px,3.1vw,49px);font-weight:850;line-height:1.06;max-width:100%;overflow-wrap:anywhere;color:#ffdfae}
.performance-harmony-item span{font-size:11px;color:#c8d7e3;line-height:1.25}
.performance-harmony-upcoming strong{color:#e7f0f8}
.performance-harmony-imminent{border-color:#e4b477;background:#3d372f}
.performance-harmony-imminent strong{color:#ffdc9f}
.performance-chord-group .performance-harmony-item strong{font-size:clamp(25px,2.8vw,43px)}
.performance-harmony-progress{margin-top:auto;display:grid;gap:7px;padding:12px 10px;border:1px solid #526c7a;border-radius:10px;background:#1d303d}
.performance-harmony-progress .performance-harmony-meter{font-size:clamp(13px,1.1vw,16px);font-weight:700;color:#d7e5f1}
.performance-harmony-progress strong{font-size:clamp(21px,2.25vw,32px);line-height:1.1;color:#ffe0af}
.performance-harmony-progress .performance-beat-strip{margin:5px 0 2px}
.performance-harmony-progress .performance-beat-strip span{height:12px}
.performance-harmony-tempo{font-size:14px;font-weight:750;color:#dfc7a3}
.performance-topbar-actions{display:flex;gap:10px;align-items:center;justify-content:flex-end;margin-left:auto;min-width:0}
.performance-topbar-view-switch{display:flex;gap:4px;align-items:center;padding:3px;border:1px solid #526676;border-radius:9px;background:#1b2b36}
.performance-topbar-view-switch button{border:0;border-radius:6px;background:transparent;padding:8px 12px;min-height:36px;white-space:nowrap;font-size:12px;color:#deebf3}
.performance-topbar-view-switch button.selected{background:#e2b780;color:#18222c;font-weight:800}
.performance-topbar-actions .performance-fullscreen-button{min-height:40px;padding:8px 11px;font-size:12px;white-space:nowrap;border-color:#718392}
.performance-fullscreen-hint{font-size:12px;line-height:1.4;color:#f0d5ac;background:#393124;border:1px solid #8b7251;border-radius:7px;padding:7px 12px;margin:0}
.performance-cue-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));grid-auto-rows:minmax(205px,1fr);align-content:stretch;gap:9px;min-height:0}
.performance-cue-panel{height:100%;min-height:205px;gap:7px;padding:12px 14px;overflow:hidden}
.performance-cue-panel.performance-cue-rest{opacity:.9}
.performance-cue-panel.performance-cue-change{border-bottom:3px solid #e9bc7b}
.performance-cue-identity{min-height:35px}
.performance-cue-identity>strong{font-size:clamp(16px,1.6vw,23px);line-height:1.12;overflow-wrap:anywhere}
.performance-cue-role{padding:5px 0;min-height:67px}
.performance-cue-role strong{font-size:clamp(25px,2.5vw,39px);line-height:1.02}
.performance-cue-role small{font-size:12px}
.performance-cue-next{grid-template-columns:minmax(0,1fr) minmax(0,.9fr);margin-top:auto;padding-top:9px;gap:9px}
.performance-cue-next strong{font-size:clamp(17px,1.75vw,25px)}
.performance-cue-next small{font-size:clamp(11px,.95vw,13px)}
.performance-cue-activity{display:inline-flex;align-items:center;justify-content:center;min-width:70px;min-height:25px;font-size:11px;font-weight:750;white-space:nowrap;font-variant-numeric:tabular-nums}
.performance-cue-activity.is-upcoming{color:#ffe3b6;background:#55412d;border-color:#d1a36f}
.performance-stage-compact .app-topbar{padding:4px 10px;min-height:49px}
.performance-stage-compact .app-topbar .brand{display:none}
.performance-stage-compact .performance-workspace.performance-expanded{padding:5px 8px;min-height:calc(100dvh - 50px)}
.shell:fullscreen{height:100dvh;overflow:auto;background:#10151b}
@media(max-width:1000px){
 .performance-stage-layout{grid-template-columns:minmax(0,1fr) 256px;gap:8px}
 .performance-harmony-sidebar{padding:9px;gap:8px}
 .performance-harmony-group{gap:5px}
 .performance-harmony-item{padding:8px 6px;min-height:95px}
 .performance-harmony-item strong{font-size:clamp(25px,3vw,35px)}
 .performance-cue-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,208px),1fr))}
 .performance-cue-panel{padding:9px 11px}
}
@media(max-width:750px){
 .performance-stage-layout{display:flex;flex-direction:column}
 .performance-harmony-sidebar{order:-1}
 .performance-harmony-sidebar h3{display:none}
 .performance-harmony-group{grid-template-columns:repeat(2,minmax(0,1fr))}
 .performance-harmony-sidebar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
 .performance-harmony-progress{grid-column:1/-1;margin:0}
 .performance-harmony-item{min-height:78px}
 .performance-cue-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(198px,1fr)}
 .performance-cue-panel{min-height:198px}
 .performance-topbar-actions{margin-left:0}
}
@media(max-width:480px){
 .performance-topbar-actions{width:100%;justify-content:space-between}
 .performance-topbar-view-switch{flex:1}
 .performance-topbar-view-switch button{flex:1;min-width:0}
 .performance-stage-label{display:none}
 .performance-harmony-sidebar{display:flex;flex-direction:column}
 .performance-harmony-group{grid-template-columns:repeat(2,minmax(0,1fr))}
 .performance-cue-grid{grid-template-columns:1fr;grid-auto-rows:minmax(190px,auto)}
}

/* iPad performance-stage layout correction: the former 200px flex basis was
   applied to HEIGHT because the seek container was a column, leaving a large
   empty band above the instrument tiles. Keep the controls a compact row. */
.performance-stage-main .performance-compact-bar{
 display:grid;grid-template-columns:minmax(0,1fr) auto;
 align-items:center;gap:8px;min-height:42px;
 flex:0 0 auto;align-self:stretch;flex-wrap:nowrap;
}
.performance-stage-main .performance-compact-seek{
 width:auto;min-width:0;flex:none;align-self:center;margin:0;
}
.performance-stage-main .performance-section-nav{
 margin:0;justify-content:flex-end;flex:0 0 auto;flex-wrap:nowrap;
}
.performance-stage-layout{align-items:start}
.performance-harmony-sidebar{align-self:start;height:auto}
.performance-harmony-progress{margin-top:0}
.performance-stage-main .performance-cue-grid{
 flex:0 0 auto;align-content:start;grid-auto-rows:minmax(190px,auto);
}
/* At tablet landscape dimensions, fit three stable rows of cues without a
   seek-bar gap pushing the final row below the visible screen. */
@media(min-width:751px) and (max-width:1200px) and (orientation:landscape){
 .performance-workspace.performance-expanded{padding:7px 10px;gap:5px}
 .performance-stage-header{min-height:25px}
 .performance-stage-main{gap:6px}
 .performance-stage-main .performance-compact-bar{min-height:38px;gap:7px}
 .performance-stage-main .performance-cue-grid{grid-auto-rows:minmax(163px,auto);gap:7px}
 .performance-cue-panel{min-height:163px;padding:8px 10px;gap:3px}
 .performance-cue-identity{min-height:26px;gap:4px}
 .performance-cue-identity>strong{font-size:clamp(13px,1.45vw,19px)}
 .performance-cue-activity{min-width:57px;min-height:22px;font-size:10px}
 .performance-cue-role{min-height:50px;padding:1px 0}
 .performance-cue-role strong{font-size:clamp(22px,2.3vw,31px)}
 .performance-cue-role small{font-size:11px}
 .performance-cue-next{padding-top:5px;gap:5px}
 .performance-cue-next strong{font-size:clamp(15px,1.5vw,20px)}
 .performance-cue-next small{font-size:10px}
 .performance-harmony-sidebar{gap:8px}
}
@media(max-width:750px){
 .performance-stage-main .performance-compact-bar{grid-template-columns:minmax(0,1fr);gap:3px}
 .performance-stage-main .performance-section-nav{justify-content:flex-start}
 .performance-stage-main .performance-cue-grid{grid-auto-rows:minmax(198px,auto)}
}


/* Orchestration: context-first, clean one-line scope + legend toolbar. */
.orchestration-top-row{display:flex;align-items:center;justify-content:space-between;gap:10px 22px;flex-wrap:wrap;margin:2px 0 10px;min-width:0}
.orchestration-top-actions{display:flex;align-items:center;gap:8px;flex:0 0 auto}
.orchestration-top-row .orchestration-scope-tabs{display:flex;align-items:center;gap:3px;margin:0;padding:3px;border:1px solid #405365;border-radius:10px;background:#1a2632;overflow:visible}
.orchestration-top-row .orchestration-scope-tabs button{border:0;border-radius:7px;box-shadow:none;min-height:38px;height:38px;padding:6px 15px}
.orchestration-top-row .orchestration-scope-tabs button.selected{background:#d1a875;color:#18232c;box-shadow:none;font-weight:800}
.orchestration-top-row .orchestration-right-legend{display:flex;justify-content:flex-end;align-items:center;flex:1 1 450px;gap:6px 13px;margin:0;font-size:11px;min-width:0}
.orchestration-top-row .orchestration-right-legend span{white-space:nowrap}
.orchestration-tool-wrap{position:relative;z-index:16}
.orchestration-top-row .orchestration-more-button{min-height:42px;white-space:nowrap;padding:8px 12px;font-size:13px;border-color:#536a7d}
.orchestration-tools-popup{position:absolute;top:calc(100% + 7px);left:0;z-index:30;min-width:min(340px,85vw);max-width:calc(100vw - 24px);display:grid;gap:6px;padding:12px;border:1px solid #8295a6;border-radius:10px;background:#233440;box-shadow:0 14px 34px #000b}
.orchestration-tools-popup>strong{font-size:13px;color:#f5dbb4;padding-bottom:4px}
.orchestration-tools-popup button{width:100%;text-align:left;min-height:38px;padding:8px 10px}
.orchestration-tools-popup p{font-size:11px;line-height:1.45;color:#bacbd8;margin:4px 0 0}
.orchestration-top-row+.orchestration-map-filter{margin:5px 0}
.overview-section>.phrase-planner{margin:2px 0 10px}
.overview-section .orchestration-instrument-scope{min-width:0}
@media(max-width:920px){.orchestration-top-row{gap:9px}.orchestration-top-row .orchestration-right-legend{justify-content:flex-end;flex-basis:100%}}
@media(max-width:550px){.orchestration-top-actions{width:100%}.orchestration-top-row .orchestration-scope-tabs{flex:1;min-width:0}.orchestration-top-row .orchestration-scope-tabs button{flex:1;min-width:0;padding:5px}.orchestration-top-row .orchestration-right-legend{justify-content:flex-start}.orchestration-tools-popup{left:auto;right:0}}

/* Stage: chord is the long-distance information, key becomes a quiet footnote. */
.performance-harmony-sidebar{gap:9px}
.performance-chord-group{order:0}
.performance-key-group{order:1}
.performance-harmony-progress{order:2}
.performance-chord-group .performance-harmony-item{min-height:129px}
.performance-chord-group .performance-harmony-item strong{font-size:clamp(36px,3.7vw,61px);font-weight:900}
.performance-key-group .performance-harmony-item{min-height:70px;padding:7px 9px;gap:2px;border-color:#3b4c5d;background:#1e303d}
.performance-key-group .performance-harmony-item small{font-size:11px}
.performance-key-group .performance-harmony-item strong{font-size:clamp(18px,1.5vw,24px);font-weight:700;color:#b7cbd9}
.performance-key-group .performance-harmony-item span{font-size:10px;color:#aabfcf}
.performance-key-group .performance-harmony-imminent{border-color:#b89361;background:#332e2b}
.performance-key-group .performance-harmony-imminent strong{color:#efc894}

/* A stage panel is now an upright, predictable cue card rather than a wide tile. */
.performance-stage-main{container-name:performance-parts;container-type:inline-size}
.performance-stage-main .performance-cue-grid{grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:minmax(235px,auto);gap:9px;align-content:start}
.performance-stage-main .performance-cue-panel{min-height:235px;height:100%;gap:6px;padding:12px 11px;background:linear-gradient(160deg,#293a48,#1b2834)}
.performance-stage-main .performance-cue-identity{align-content:start;min-height:36px}
.performance-stage-main .performance-cue-identity>strong{font-size:clamp(15px,1.55vw,22px)}
.performance-stage-main .performance-cue-role{min-height:80px;align-items:center;justify-content:center;text-align:center;gap:4px}
.performance-stage-main .performance-cue-role strong{font-size:clamp(24px,2.5vw,37px)}
.performance-stage-main .performance-cue-next{margin-top:auto}
.performance-cue-panel.performance-cue-playing{
 border-color:#bd9b66;
 box-shadow:inset 0 0 0 2px rgba(247,193,111,var(--cue-beat-glow,0.13)),0 0 12px rgba(240,182,95,0.10);
 background:linear-gradient(160deg,rgba(228,175,100,calc(var(--cue-beat-glow,0.13)*0.20)),transparent 75%),linear-gradient(160deg,#293a48,#1b2834);
 transition:box-shadow .08s linear,background-color .08s linear;
}
.performance-cue-panel.performance-cue-rest{opacity:.91}
.performance-cue-activity.is-playing{background:#314b42;border-color:#5d9a78;color:#d4f3df}
@container performance-parts (max-width:700px){
 .performance-stage-main .performance-cue-grid{grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:minmax(213px,auto)}
 .performance-stage-main .performance-cue-panel{min-height:213px;padding:9px}
}
@container performance-parts (max-width:520px){
 .performance-stage-main .performance-cue-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(205px,auto)}
 .performance-stage-main .performance-cue-panel{min-height:205px}
}
@media(min-width:751px) and (max-width:1200px) and (orientation:landscape){
 .performance-stage-main .performance-cue-grid{grid-auto-rows:minmax(213px,auto)}
 .performance-stage-main .performance-cue-panel{min-height:213px}
}
@media(max-width:750px){
 .performance-stage-main .performance-cue-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(205px,auto)}
 .performance-stage-main .performance-cue-panel{min-height:205px}
}
@media(max-width:430px){
 .performance-stage-main .performance-cue-grid{grid-template-columns:1fr}
}
@media(prefers-reduced-motion:reduce){
 .performance-cue-panel.performance-cue-playing{transition:none;box-shadow:inset 0 3px 0 #d5aa6d;background:linear-gradient(160deg,#293a48,#1b2834)}
}


/* Stage v4: one navigation / section / beat panel, instruments below, no side drawer. */
.performance-workspace.performance-expanded{gap:10px;min-height:calc(100dvh - 65px)}
.performance-stage-top{border:1px solid #586f80;border-radius:12px;background:linear-gradient(155deg,#243745,#1c2c38);padding:12px 15px;display:grid;gap:8px;min-width:0}
.performance-stage-top-title{display:flex;align-items:center;justify-content:space-between;gap:14px;min-width:0}
.performance-stage-top-title strong{font-size:clamp(13px,1.35vw,19px);font-weight:730;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.performance-stage-top-title>span{font-size:11px;color:#a8bccb;text-align:right;flex:0 0 auto}
.performance-stage-controls{display:grid;grid-template-columns:minmax(180px,1fr) minmax(175px,auto) 153px;gap:12px;align-items:center}
.performance-top-seek,.performance-top-section,.performance-top-beat{min-width:0;display:flex;flex-direction:column;gap:5px;justify-content:center}
.performance-top-caption{color:#cad6df;font-size:12px;font-weight:750;letter-spacing:.01em}
.performance-top-seek .performance-compact-seek{display:flex;align-items:center;width:100%;height:30px;flex:none;margin:0}
.performance-top-seek .performance-compact-seek input{width:100%;margin:0;min-width:0;accent-color:#e7bf83}
.performance-section-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(36px,1fr));gap:4px;min-width:175px}
.performance-section-grid .performance-section-jump{min-width:36px;min-height:37px;padding:5px 7px;border-radius:7px;font-size:14px}
.performance-top-beat{align-items:flex-start;border-left:1px solid #5b7181;padding-left:14px}
.performance-beat-display{display:flex;gap:7px;align-items:baseline}
.performance-beat-display strong{font-size:clamp(24px,3vw,41px);line-height:1;font-variant-numeric:tabular-nums;color:#ffe0ab}
.performance-top-beat-count{font-size:15px;color:#e0e9f1;font-weight:700}
.performance-top-beat .performance-beat-strip{width:100%;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:5px;margin:0}
.performance-top-beat .performance-beat-strip span{height:7px}
.performance-stage-top .performance-vocal-cue{margin-top:4px;max-width:none}
.performance-stage-only{width:100%;flex:1;min-height:0;display:flex;flex-direction:column;gap:11px}
.performance-stage-only .performance-cue-grid{grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:minmax(287px,auto);gap:10px;align-content:start;width:100%;flex:0 0 auto}
.performance-stage-only .performance-diagram-card{min-height:287px;padding:13px 13px 10px;gap:7px;justify-content:flex-start}
.performance-diagram-card .performance-cue-identity{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-height:33px;margin:0 0 3px}
.performance-diagram-card .performance-cue-identity>strong{font-size:clamp(15px,1.4vw,22px);line-height:1.12;margin-right:auto;text-align:left}
.performance-card-beats{display:flex;align-items:center;gap:4px;flex:0 0 auto;min-height:22px}
.performance-card-beats i{display:inline-block;height:8px;width:8px;flex:0 0 8px;border:1px solid #667c87;background:#415461;border-radius:50%}
.performance-card-beats i.is-current{background:#ffd18c;border-color:#f8dfa8;box-shadow:0 0 0 3px rgba(255,212,153,.13)}
.performance-card-rest-cue{color:#b4c7d6;font-size:10px;letter-spacing:.06em;text-transform:uppercase;white-space:nowrap;font-weight:680}
.performance-card-mode-hint{display:block;margin-top:auto;border-top:1px solid #49606e;padding-top:7px;text-align:center;color:#bdccd8;font-size:10px;line-height:1.2;letter-spacing:.02em;flex:0 0 auto}
.performance-diagram-card .performance-cue-role{min-height:125px}
.performance-diagram-card .performance-cue-next{margin-top:0}
.performance-diagram-card:focus-visible{outline:3px solid #f4d39f;outline-offset:2px}
@media(max-width:1040px){
 .performance-stage-only .performance-cue-grid{grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:minmax(280px,auto)}
 .performance-stage-only .performance-diagram-card{min-height:280px}
 .performance-stage-controls{grid-template-columns:minmax(125px,1fr) auto 125px;gap:9px}
 .performance-top-beat{padding-left:9px}
}
@media(min-width:920px) and (max-width:1200px) and (orientation:landscape){
 .performance-stage-only .performance-cue-grid{grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:minmax(270px,auto);gap:8px}
 .performance-stage-only .performance-diagram-card{min-height:270px}
}
@media(min-width:751px) and (max-width:919px) and (orientation:landscape){
 .performance-stage-only .performance-cue-grid{grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:minmax(267px,auto);gap:8px}
 .performance-stage-only .performance-diagram-card{min-height:267px}
}
@media(max-width:750px){
 .performance-stage-controls{grid-template-columns:minmax(0,1fr) 128px;gap:10px}
 .performance-top-section{grid-column:1 / -1;grid-row:2}
 .performance-top-beat{grid-column:2;grid-row:1}
 .performance-top-seek{grid-column:1;grid-row:1}
 .performance-stage-only .performance-cue-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(282px,auto)}
 .performance-stage-only .performance-diagram-card{min-height:282px}
 .performance-stage-top-title{flex-wrap:wrap;gap:4px}
 .performance-stage-top-title>span{text-align:left}
}
@media(max-width:470px){
 .performance-stage-top{padding:9px 10px}
 .performance-stage-controls{grid-template-columns:minmax(0,1fr) 95px;gap:7px}
 .performance-stage-only .performance-cue-grid{grid-template-columns:1fr;grid-auto-rows:minmax(282px,auto)}
}
@media(prefers-reduced-motion:reduce){
 .performance-card-beats i.is-current{box-shadow:none}
}


/* Stage v5: one-line title in the playback bar. Preserve full title on hover/touch
 * accessibility, but remove bracketed recording notes only from the display. */
.performance-live .app-topbar{display:flex;align-items:center;flex-wrap:nowrap;gap:9px;padding:6px 11px;min-height:54px}
.performance-live .app-topbar .brand{display:none!important}
.performance-live .app-topbar .performance-topbar-song-title{display:block;order:1;flex:1 1 auto;min-width:50px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:clamp(20px,2.55vw,36px);font-weight:800;line-height:1.08;letter-spacing:-.025em;color:#e9eff3}
.performance-live .app-topbar .topbar-playback{order:2;flex:0 0 auto;margin:0;padding:0}
.performance-live .app-topbar .performance-topbar-actions{order:3;flex:0 0 auto;margin-left:0}
.performance-live .app-topbar .topbar-playback .icon-action{height:39px;min-height:39px}
.performance-live .performance-workspace.performance-expanded{padding:7px 11px;gap:8px}
.performance-live .performance-stage-top{padding:5px 10px;gap:4px}
.performance-live .performance-stage-controls{display:grid;grid-template-columns:minmax(120px,1fr) auto auto;gap:9px;align-items:center}
.performance-live .performance-top-seek{display:flex;flex-direction:row;align-items:center;gap:8px;min-width:0}
.performance-live .performance-seek-index{color:#f4d7a8;font-size:clamp(14px,1.3vw,18px);line-height:1;white-space:nowrap;font-weight:800;font-variant-numeric:tabular-nums}
.performance-live .performance-top-seek .performance-compact-seek{width:auto;min-width:90px;flex:1 1 auto;height:26px}
.performance-live .performance-top-seek .performance-compact-seek input{width:100%;min-width:0}
.performance-live .performance-top-section{display:flex;flex-direction:row;align-items:center}
.performance-live .performance-section-grid{display:grid;grid-template-columns:repeat(4,minmax(34px,1fr));min-width:0;gap:4px}
.performance-live .performance-section-grid .performance-section-jump{font-size:14px;min-width:34px;min-height:34px;height:34px;padding:4px 8px}
.performance-live .performance-top-beat{border-left:1px solid #506577;padding:0 0 0 10px;align-items:center;gap:2px}
.performance-live .performance-beat-display{display:flex;align-items:baseline;gap:4px}
.performance-live .performance-beat-display strong{font-size:clamp(22px,2.4vw,33px);line-height:1;color:#f9d49d}
.performance-live .performance-top-beat-count{font-size:14px}
.performance-live .performance-compact-tempo{font-size:11px;color:#aebfcb;font-weight:700;font-variant-numeric:tabular-nums;padding-left:4px}
.performance-live .performance-top-beat .performance-beat-strip{width:100%;max-width:94px;gap:3px}
.performance-live .performance-top-beat .performance-beat-strip span{height:5px}
.performance-live .performance-stage-only .performance-cue-grid{grid-auto-rows:minmax(238px,auto);gap:9px}
.performance-live .performance-stage-only .performance-diagram-card{min-height:238px;padding:9px 10px 7px;gap:5px}
/* Keep the current role beside the name without growing the card header. */
.performance-live .performance-diagram-card .performance-cue-identity{height:26px;min-height:26px;flex:0 0 26px;flex-wrap:nowrap;min-width:0;margin:0;gap:6px}
.performance-live .performance-diagram-card .performance-cue-identity>strong{font-size:clamp(16px,1.55vw,23px);min-width:0;margin-right:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.performance-live .performance-diagram-card .performance-card-role{flex:0 0 auto;margin-right:auto;padding-left:6px;border-left:1px solid #667987;color:#cbd9e3;font-size:clamp(11px,1.1vw,14px);font-weight:600;line-height:1.2;text-transform:capitalize;white-space:nowrap}
.performance-live .performance-diagram-card .performance-card-rest-cue{flex:0 0 auto;font-size:18px;line-height:1}
.performance-live .performance-diagram-card .performance-card-mode-hint{margin-top:auto;padding:2px 0 0;line-height:1;font-size:16px;border-top:0}
.performance-live .performance-stage-top .performance-vocal-cue{margin:3px 0 0}
@media(min-width:751px) and (max-width:1200px) and (orientation:landscape){
 .performance-live .performance-stage-only .performance-cue-grid{grid-auto-rows:minmax(236px,auto)}
 .performance-live .performance-stage-only .performance-diagram-card{min-height:236px}
}
@media(max-width:850px){
 .performance-live .app-topbar .performance-topbar-song-title{font-size:clamp(17px,2.25vw,26px)}
 .performance-live .app-topbar{gap:5px}
 .performance-live .performance-stage-controls{gap:6px}
}
@media(max-width:750px){
 .performance-live .app-topbar{flex-wrap:wrap}
 .performance-live .app-topbar .performance-topbar-song-title{flex:1 1 100%;order:0;font-size:clamp(19px,4vw,29px)}
 .performance-live .app-topbar .topbar-playback{order:1;margin-right:auto}
 .performance-live .app-topbar .performance-topbar-actions{order:2}
 .performance-live .performance-stage-controls{grid-template-columns:minmax(0,1fr) auto}
 .performance-live .performance-top-seek{grid-column:1;grid-row:1}
 .performance-live .performance-top-section{grid-column:1;grid-row:2}
 .performance-live .performance-top-beat{grid-column:2;grid-row:1 / span 2}
 .performance-live .performance-stage-only .performance-cue-grid{grid-auto-rows:minmax(245px,auto)}
 .performance-live .performance-stage-only .performance-diagram-card{min-height:245px}
}
@media(max-width:480px){
 .performance-live .app-topbar .performance-topbar-song-title{font-size:19px}
 .performance-live .performance-compact-tempo{display:none}
 .performance-live .performance-stage-top{padding:5px 7px}
 .performance-live .performance-stage-controls{gap:5px}
 .performance-live .performance-section-grid .performance-section-jump{min-width:30px;padding:3px 5px}
 .performance-live .performance-stage-only .performance-cue-grid{grid-auto-rows:minmax(235px,auto)}
 .performance-live .performance-stage-only .performance-diagram-card{min-height:235px}
}


/* Fixed-height ensemble rows: MIDI activity changes paint only, not layout.
 * The 270px slot accommodates each of the instrument-specific static diagrams.
 * Avoid minmax(X,auto), which silently reintroduces row growth on a note change. */
.performance-live .performance-stage-only .performance-cue-grid{
 grid-auto-rows:270px!important;align-content:start;
}
.performance-live .performance-stage-only .performance-diagram-card{
 height:270px!important;min-height:270px!important;max-height:270px!important;
 box-sizing:border-box;overflow:hidden;
}
@media(max-width:750px){
 .performance-live .performance-stage-only .performance-cue-grid{grid-auto-rows:282px!important}
 .performance-live .performance-stage-only .performance-diagram-card{
  height:282px!important;min-height:282px!important;max-height:282px!important;
 }
}
/* A segmented switch's *outer* height now matches the 42px buttons. */
.performance-live .performance-topbar-view-switch{
 height:42px!important;min-height:42px!important;padding:3px!important;box-sizing:border-box;
}
.performance-live .performance-topbar-view-switch button{
 height:34px!important;min-height:34px!important;padding:4px 12px!important;
}
/* Identical stage-control and transport touch targets. Full screen and returning
 * to the editor are distinct, adjacent actions with consistent visual rhythm. */
.performance-live .app-topbar{gap:7px;min-height:57px}
.performance-live .app-topbar .topbar-playback{gap:4px;border-right:0;padding:0}
.performance-live .app-topbar .topbar-playback .transport-play,
.performance-live .app-topbar .topbar-playback .transport-stop{
 width:42px!important;min-width:42px!important;height:42px!important;min-height:42px!important;
 padding:7px!important;display:inline-flex;align-items:center;justify-content:center;border-radius:9px;
}
.performance-live .performance-topbar-actions{gap:7px;align-items:center}
.performance-live .performance-topbar-view-switch{gap:3px;padding:3px;border-radius:10px}
.performance-live .performance-topbar-view-switch button{
 height:42px;min-height:42px;padding:7px 12px;line-height:1.15;
 display:inline-flex;align-items:center;justify-content:center;border-radius:7px;
}
.performance-live .performance-stage-actions{
 display:inline-flex;align-items:center;gap:4px;min-width:0;
 padding-left:8px;border-left:1px solid #445766;
}
.performance-live .performance-stage-actions .performance-stage-action,
.performance-live .performance-topbar-actions .performance-fullscreen-button{
 display:inline-flex;align-items:center;justify-content:center;gap:6px;
 height:42px!important;min-height:42px!important;min-width:42px;
 padding:7px 11px!important;white-space:nowrap;font-size:12px;line-height:1;
 font-weight:650;border-radius:9px;border:1px solid #647787;
 background:#263744;color:#e6edf2;box-shadow:none;
}
.performance-live .performance-stage-actions .performance-stage-action:hover{background:#34495a;border-color:#9aaab5}
.performance-live .performance-stage-actions .performance-stage-action:focus-visible{outline:2px solid #f4d19d;outline-offset:2px}
.performance-live .performance-stage-actions .performance-fullscreen-button[aria-pressed="true"]{
 background:#455563;border-color:#d5ae77;color:#fff1da;
}
.playback-speed-actions{display:flex;align-items:center;flex:0 0 auto;gap:4px}
.playback-speed-actions .performance-editor-button{order:3;width:42px;min-width:42px;height:42px;min-height:42px;padding:6px;border-color:#80705c;background:#322d29;color:#f4dcbf}
.playback-speed-actions .performance-editor-button .app-icon{width:18px;height:18px;flex:none}
.performance-live .performance-stage-actions .app-icon{width:18px;height:18px;flex:0 0 18px}
@media(max-width:1100px){
 .performance-live .performance-stage-actions .performance-stage-action span{display:none}
 .performance-live .performance-stage-actions .performance-stage-action{width:42px;padding:7px!important}
}
@media(max-width:750px){
 .performance-live .performance-topbar-view-switch button{min-height:42px;height:42px}
 .performance-live .performance-stage-actions{padding-left:5px;gap:3px}
}

/* Rehearsal speed is available in both editor and live stage. */
.app-topbar .playback-speed-menu{position:relative;flex:0 0 auto}
.app-topbar .playback-speed-summary{display:inline-flex;gap:4px;align-items:center;justify-content:center;height:42px;min-height:42px;min-width:65px;padding:6px 8px;cursor:pointer;list-style:none;white-space:nowrap;border:1px solid #637686;border-radius:9px;background:#263744;color:#f6dda7;font-weight:800;font-size:13px;font-variant-numeric:tabular-nums}
.app-topbar .playback-speed-summary::-webkit-details-marker{display:none}
.app-topbar .playback-speed-summary .app-icon{width:13px;height:13px;flex:0 0 13px;color:#d0dde7}
.app-topbar .playback-speed-menu[open] .playback-speed-summary{border-color:#e3b77a;background:#364756}
.app-topbar .playback-speed-summary:focus-visible{outline:2px solid #f5d4a0;outline-offset:2px}
.app-topbar .playback-speed-options{min-width:245px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;right:0;left:auto}
.app-topbar .playback-speed-options button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:0;min-height:52px;padding:5px 6px;border-radius:7px}
.app-topbar .playback-speed-options button strong{font-size:16px}
.app-topbar .playback-speed-options button small{font-size:10px;color:#c9d3db;white-space:nowrap}
.app-topbar .playback-speed-options button.selected{background:#695135;border:1px solid #dfb982}
.app-topbar .playback-speed-note{grid-column:1/-1;font-size:10px;line-height:1.3;color:#c1d2df;margin:3px 1px 0}
@media(max-width:760px){.app-topbar .playback-speed-options{right:-45px}.app-topbar .playback-speed-summary{min-width:61px;padding:5px 6px}}

/* Independent expand buttons avoid nested buttons and preserve tap-to-switch. */
.performance-live .performance-cue-card-wrap{position:relative;min-width:0;height:100%;min-height:0}
.performance-live .performance-cue-card-wrap>.performance-diagram-card{width:100%;height:100%}
.performance-live .performance-cue-card-wrap .performance-cue-identity{padding-right:40px}
.performance-live .performance-instrument-expand{
 position:absolute;z-index:2;right:6px;top:6px;width:38px;min-width:38px;height:38px;min-height:38px;
 display:flex;align-items:center;justify-content:center;padding:6px;border-radius:9px;border:1px solid #8598a6;
 background:#263b49ee;color:#f6d7a6;cursor:pointer;
}
.performance-live .performance-instrument-expand .app-icon{width:18px;height:18px}
.performance-live .performance-instrument-expand:hover{background:#3e5362}
.performance-live .performance-instrument-expand:focus-visible{outline:3px solid #f4cc8d;outline-offset:2px}
.instrument-focus-overlay{
 position:fixed;inset:0;z-index:2000;overflow-y:auto;overscroll-behavior:contain;
 height:100vh;height:100dvh;box-sizing:border-box;background:#101f2b;
 padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
}
.instrument-focus-panel{min-height:100%;display:flex;flex-direction:column;gap:clamp(8px,1.5dvh,18px);padding:clamp(10px,2vw,25px);box-sizing:border-box;color:#e6eff5}
.instrument-focus-header{position:sticky;top:env(safe-area-inset-top);z-index:10;background:#101f2b;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.instrument-focus-recording-beat{flex:1 0 100%;min-width:0}
.instrument-focus-recording-beat:empty{display:none}
.instrument-focus-title{min-width:0;flex:1 1 200px}
.instrument-focus-title small{font-size:12px;color:#bed0db;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.instrument-focus-title h2{font-size:clamp(25px,3vw,42px);margin:3px 0 0;line-height:1.1;color:#ffe0ac}
.instrument-focus-title h2 span{font-size:clamp(14px,1.6vw,20px);color:#bdcedb;font-weight:550;text-transform:capitalize}
.instrument-focus-toolbar{display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap}
.instrument-focus-toolbar button,.instrument-focus-speed select{
 min-height:42px;border:1px solid #657c8c;border-radius:9px;background:#263b4b;color:#f0f4f7;
 padding:7px 10px;display:inline-flex;align-items:center;justify-content:center;gap:6px;font-size:13px;line-height:1.15;
}
.instrument-focus-toolbar .app-icon{width:17px;height:17px}
.instrument-focus-mode-switch{display:flex;flex-wrap:wrap;max-width:100%;gap:3px;padding:3px;border:1px solid #647b8b;border-radius:10px}
.instrument-focus-mode-switch button{min-height:36px;border:0;background:transparent}
.instrument-focus-mode-switch button.selected{background:#e7bb80;color:#162631;font-weight:800}
.instrument-focus-speed{display:flex;align-items:center;gap:6px;font-size:12px;color:#d2e0eb;font-weight:700}
.instrument-focus-close{border-color:#d7ae7b!important;color:#ffdeb0!important}
.instrument-focus-toolbar button:focus-visible,.instrument-focus-toolbar select:focus-visible{outline:3px solid #f7d3a1;outline-offset:2px}
.instrument-focus-toolbar button:disabled{opacity:.5;cursor:default}
.instrument-focus-status{display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px;padding:10px 15px;border:1px solid #506777;border-radius:12px;background:#203344;font-size:clamp(13px,1.3vw,17px);font-variant-numeric:tabular-nums}
.instrument-focus-status strong{color:#ffdaa0;font-size:1.25em}
.instrument-focus-pulse{display:flex;align-items:center;gap:clamp(8px,2vw,24px);padding:8px 14px;flex:0 0 auto;border:1px solid #607b8e;border-radius:12px;background:#203344;box-shadow:inset 0 0 25px rgb(245 194 124 / var(--focus-pulse-glow,0));font-variant-numeric:tabular-nums}
.instrument-focus-pulse-label,.instrument-focus-harmony{display:flex;flex-direction:column;min-width:0;gap:2px}
.instrument-focus-pulse-label small,.instrument-focus-harmony small{font-size:clamp(11px,1.2vw,15px);color:#c9dce8}
.instrument-focus-pulse-label strong,.instrument-focus-harmony strong{color:#ffe0ac;font-size:clamp(25px,4vw,52px);line-height:1.05;font-weight:850}
.instrument-focus-harmony{flex:0 1 auto;text-align:right}
.instrument-focus-harmony span{font-size:clamp(11px,1.3vw,18px);color:#c9dce8}
.instrument-focus-pulse-beats{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:6px;flex:1 1 0;min-width:0}
.instrument-focus-pulse-beats span{display:grid;place-items:center;min-height:clamp(34px,6dvh,64px);border-radius:8px;border:1px solid #607b8e;background:#172936;color:#c9dce8;font-size:clamp(18px,3vw,36px);font-weight:800}
.instrument-focus-pulse-beats .is-current{background:#f5c27c;color:#142430;border-color:#ffe1b2;box-shadow:0 0 15px rgb(245 194 124 / var(--focus-pulse-glow,0))}
.instrument-focus-pulse-beats .is-current.is-downbeat{border:2px solid #fff2d8}
.instrument-focus-pulse.is-count-in{border-color:#f5c27c;background:#344332}
@media(max-width:600px){.instrument-focus-pulse{padding:6px;gap:6px}.instrument-focus-pulse-beats{gap:3px}.instrument-focus-pulse-label small,.instrument-focus-harmony small{font-size:10px}.instrument-focus-harmony span{font-size:10px}}
.instrument-free-play{width:100%;min-width:0;overflow:auto}
.instrument-focus-content{display:flex;justify-content:center;align-items:stretch;flex:1 1 auto;min-height:0}
.instrument-focus-score-content{flex-direction:column;justify-content:flex-start;align-items:stretch;gap:8px}
.instrument-focus-score-content>.score-preview{width:100%;max-width:none;box-sizing:border-box;align-self:center;flex:1 1 0;min-height:0;display:flex;flex-direction:column}
.instrument-focus-panel:has(.instrument-focus-score-content){height:100%;min-height:0}
.instrument-focus-score-content>.score-preview :deep(.score-preview-follow){height:0;flex:1 1 0;min-height:120px}
.instrument-focus-score-content{overflow:auto}
.instrument-focus-score-diagram{width:100%;max-width:1100px;align-self:center;padding:8px;box-sizing:border-box}
.instrument-focus-switch-area{width:100%;max-width:1200px;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;justify-content:center;align-items:stretch;padding:clamp(12px,2vw,28px);text-align:left;border:1px solid #627c8b;border-radius:16px;background:linear-gradient(150deg,#293d4c,#192936);color:#eaf4fa;cursor:pointer}
/* A bandoneon chart already carries its beat and harmony in the corners. */
.performance-live .performance-stage-only .performance-diagram-card.performance-card-physical-keyboard{padding-inline:5px}
.instrument-focus-panel.is-bandoneon-keyboard{height:100%;min-height:0}
.is-bandoneon-keyboard .instrument-focus-content{overflow:auto}
.is-bandoneon-keyboard .instrument-focus-switch-area{max-width:none;min-height:170px;padding:3px}
.is-bandoneon-keyboard .instrument-focus-score-diagram{display:flex;flex:0 0 clamp(155px,40dvh,410px);min-height:0;max-width:none;padding:0}
.is-bandoneon-keyboard .instrument-focus-score-content>.score-preview{min-height:150px}
@media(max-width:520px){
 .is-bandoneon-keyboard .instrument-focus-score-diagram{flex-basis:clamp(140px,29dvh,250px)}
}
.instrument-focus-switch-area:focus-visible{outline:3px solid #f6d29c;outline-offset:2px}
.instrument-focus-hint{text-align:center;color:#b5c7d4;font-size:clamp(11px,1.1vw,14px);margin:0}
.instrument-focus-cues{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(8px,2vw,24px)}
.instrument-focus-cue{display:flex;flex-direction:column;justify-content:center;min-width:0;gap:9px;padding:clamp(10px,2vw,24px);border:1px solid #506a7c;border-radius:11px;background:#233848}
.instrument-focus-cue small{font-size:clamp(13px,1.5vw,19px);color:#c0d0dc}
.instrument-focus-cue strong{font-size:clamp(28px,4.4vw,68px);line-height:1.1;color:#f7d09b;text-transform:capitalize;overflow-wrap:anywhere}
.instrument-focus-cue span{font-size:clamp(13px,1.6vw,22px);color:#e2eaf1}
@media(max-width:820px){
 .instrument-focus-panel{padding:10px;gap:8px}
 .instrument-focus-title{flex:1 1 100%}
 .instrument-focus-toolbar{width:100%;justify-content:space-between;gap:4px}
 .instrument-focus-toolbar button,.instrument-focus-speed select{padding:6px 8px}
 .instrument-focus-status{padding:7px 10px;gap:5px 10px}
 .instrument-focus-switch-area{padding:10px}
}
@media(max-width:520px){
 .instrument-focus-play span,.instrument-focus-close span,.instrument-focus-stop span{display:none}
 .instrument-focus-speed{font-size:0}
 .instrument-focus-speed select{font-size:13px}
 .instrument-focus-mode-switch button{padding:5px 7px}
 .instrument-focus-cues{gap:6px}
}

/* Restrained, measure-derived dynamics intensity; live notes stay visually dominant. */
.performance-live .performance-cue-panel.performance-diagram-card{
 background:radial-gradient(ellipse at 8% -8%,rgb(245 194 124 / var(--cue-dynamic-alpha,.08)),transparent 68%),
  linear-gradient(160deg,#293a48,#1b2834);
}
.performance-card-dynamic-rail{display:grid;grid-template-columns:1fr 1fr;min-width:0;gap:5px;flex:0 0 auto}
.performance-card-dynamic-rail>span{display:flex;align-items:center;justify-content:space-between;min-width:0;gap:4px;
 padding:3px 7px;border-radius:5px;border:1px solid #557184;background:linear-gradient(90deg,rgb(246 192 112 / var(--dyn-alpha)),transparent 93%),#20313d;
 color:#c5d6e0;font-size:10px;font-weight:700}
.performance-card-dynamic-rail strong{color:#ffdda8;font-size:11px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.performance-card-dynamic-next{opacity:.84}
.performance-cue-panel .stage-role-timeline{margin-top:2px}
.instrument-focus-panel{background:radial-gradient(ellipse at 0 0,rgb(245 194 124 / var(--cue-dynamic-alpha,.08)),transparent 61%)}
.instrument-focus-role-switch{padding:clamp(9px,1.7vw,23px);justify-content:stretch}
@media(max-width:900px){
 .performance-card-dynamic-rail>span{padding:2px 4px;font-size:9px}
 .performance-card-dynamic-rail strong{font-size:10px}
}

.instrument-focus-dynamic-band{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.instrument-focus-dynamic-band>span{display:flex;align-items:center;justify-content:space-between;gap:12px;
 padding:8px 14px;border:1px solid #536b7c;border-radius:9px;
 background:linear-gradient(100deg,rgb(245 190 110 / var(--dyn-alpha)),transparent 75%),#203442;min-width:0}
.instrument-focus-dynamic-band small{font-size:12px;color:#c7d8e2;font-weight:800;white-space:nowrap}
.instrument-focus-dynamic-band strong{font-size:clamp(17px,2.2vw,26px);color:#ffe0af;white-space:nowrap}
@media(max-width:600px){
 .instrument-focus-dynamic-band{gap:5px}
 .instrument-focus-dynamic-band>span{padding:5px 8px;gap:5px}
 .instrument-focus-dynamic-band small{font-size:10px}
}

/* Compact transport and workspace actions. Song selection remains visible in
 * its own row on smaller editor screens. */
.topbar-compact-actions{display:none}
.files-organized-panel{min-width:min(340px,calc(100vw - 20px));max-height:min(75dvh,720px);overflow:auto}
.files-action-group{display:flex;flex-direction:column;gap:4px;padding:5px 2px}
.files-action-group+.files-action-group{border-top:1px solid #445b6e;padding-top:10px}
.files-group-title{display:block;font-size:11px;font-weight:850;color:#eec991;letter-spacing:.04em;margin:3px 0;text-transform:uppercase}
.files-organized-panel label,.compact-workspace-panel label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#d4e2eb}
.files-organized-panel select,.compact-workspace-panel select{max-width:100%;min-height:36px}
.topbar-error-only{background:#3e272c!important;color:#ffdfdf!important;border-color:#c8797e!important}
.dynamics-workbench-intro{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.dynamics-workbench-intro h3{margin:0;font-size:clamp(18px,2.1vw,25px)}
.dynamics-workbench-intro p{font-size:12px;color:#bed1de;margin:4px 0}
.dynamics-current-measure{border-radius:8px;border:1px solid #687e8c;background:#273c4c;padding:9px;color:#c7d8e0;font-size:12px}
.dynamics-current-measure strong{color:#ffe1ae;font-size:17px}
.dynamics-workflow-step{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px 14px;margin:16px 0 8px;color:#d6e3ed}
.dynamics-workflow-step strong{font-size:14px;color:#f3d4a0}
.dynamics-workflow-step span{font-size:12px;color:#b4cad8}
.dynamics-quick-paint{display:flex;align-items:center;flex-wrap:wrap;gap:5px;padding:9px;border:1px solid #567083;border-radius:10px;background:#1d303e}
.dynamics-quick-paint>span{font-size:12px;color:#cedfe9;font-weight:700;margin-right:7px}
.dynamics-quick-paint button{min-width:42px;min-height:39px;font-size:16px;font-weight:750;font-style:italic;padding:4px 9px}
.dynamics-quick-paint button.selected{background:#b99766;border-color:#efd29c;color:#182938}
.dynamics-gesture-actions{padding:7px 0}
.dynamics-timeline-tiles{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(108px,1fr);overflow-x:auto;overscroll-behavior-x:contain;gap:8px;margin:12px 0;padding-bottom:9px}
.dynamics-timeline-tiles .dynamics-measure-tile{min-width:0}
.dynamics-measure-tile .dynamics-measure-main{background:linear-gradient(140deg,rgb(244 188 113 / var(--dyn-alpha,.07)),transparent 82%),#283c4a;min-height:100px;width:100%;padding:9px 6px 15px}
.dynamics-measure-tile .dynamics-measure-main.is-selected{border:2px solid #f0c88c!important;box-shadow:inset 0 0 0 1px #efd39f80}
.dynamics-measure-main strong{font-size:clamp(16px,1.7vw,23px)!important;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dynamics-tile-meter{display:block;width:100%;height:6px;overflow:hidden;background:#172834;border:1px solid #4e667a;border-radius:99px;margin-top:5px}
.dynamics-tile-meter span{display:block;height:100%;background:#e7bf87}
@media(max-width:1120px){
 .app-topbar,.performance-live .app-topbar{display:flex!important;flex-wrap:nowrap!important;align-items:center;gap:5px!important;padding:6px 8px!important;min-height:55px;max-width:100%;overflow:visible}
 .app-topbar .brand,.app-topbar .topbar-arrange,.app-topbar .topbar-options{display:none!important}
 .app-topbar .topbar-playback{display:flex!important;flex:0 0 auto!important;order:0!important;grid-area:auto!important;width:auto!important;min-width:0;padding:0!important;border:0!important;margin:0!important;gap:4px}
 .app-topbar .topbar-playback .playback-menu{display:none!important}
 .app-topbar .topbar-files{display:flex!important;flex:0 0 auto!important;order:3!important;grid-area:auto!important;padding:0!important;border:0!important}
 .app-topbar .topbar-files .files-label{display:none!important}
 .app-topbar .topbar-files .files-summary{min-width:39px!important;min-height:42px!important}
 .app-topbar .topbar-compact-actions{display:flex;flex:0 0 auto;order:4!important;margin-left:auto;min-width:0}
 .app-topbar .compact-workspace-summary{min-width:41px;min-height:42px;justify-content:center}
 .app-topbar .compact-workspace-panel{min-width:min(310px,calc(100vw - 16px));max-height:min(75dvh,700px);overflow-y:auto}
 .compact-workspace-panel .compact-audio-group{display:grid;gap:8px;border-top:1px solid #4d6476;padding-top:8px}
 .compact-workspace-panel .compact-instrument-mix{display:grid;grid-template-columns:minmax(90px,1fr) 95px auto;align-items:center;gap:5px}
 .compact-instrument-mix output{font-size:11px}
 .app-topbar .topbar-playback .performance-topbar-button{display:none!important}
 .app-topbar .performance-topbar-song-title{display:block;order:1!important;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:0!important;font-size:clamp(12px,1.5vw,18px)}
 .app-topbar .performance-topbar-actions{display:none!important}
 .app-topbar .playback-speed-menu{display:block!important;order:2!important}
 .app-topbar .topbar-playback .transport-play,.app-topbar .topbar-playback .transport-stop{width:39px!important;min-width:39px!important;height:42px!important;min-height:42px!important}
 .app-topbar .playback-speed-summary{min-width:63px!important;min-height:42px!important}
}
@media(max-width:640px){
 .app-topbar .performance-topbar-song-title{display:none!important}
 .app-topbar .topbar-playback .transport-play,.app-topbar .topbar-playback .transport-stop{width:36px!important;min-width:36px!important}
 .app-topbar .topbar-playback{gap:2px!important}
 .app-topbar .playback-speed-summary{min-width:56px!important;padding:4px 6px!important}
 .app-topbar .topbar-files .files-summary{min-width:36px!important}
 .app-topbar .compact-workspace-summary{min-width:38px!important}
}
@media(max-width:400px){
 .app-topbar .topbar-playback .selected-play-measure{display:none}
 .app-topbar .topbar-playback .transport-play,.app-topbar .topbar-playback .transport-stop{width:34px!important;min-width:34px!important;padding:4px!important}
}

/* The same stable lyric surface is used in both stage views. Never slide a
 * beat-relative lyric array or paint the ensemble block with the old brown. */
.performance-stage-top .stage-ensemble-lyrics{margin:3px 0 0;max-width:none;min-width:0}
.performance-lyrics-overlay{background:linear-gradient(to bottom,rgba(13,24,42,.25),rgba(13,24,42,.68),rgba(13,24,42,.25));padding:clamp(8px,1.5vw,18px);align-items:stretch;justify-content:center}
.performance-lyrics-overlay .stage-lyrics-overlay{max-height:100%;overflow:hidden}
@media(max-width:650px){
 .performance-lyrics-overlay{padding:5px}
 .performance-lyrics-overlay .stage-lyrics-overlay{min-height:0}
}

/* Dynamics selection follows the visible loop; selection and edits are separate. */
.dynamics-selection-actions{display:flex;align-items:center;flex-wrap:wrap;gap:7px;margin:8px 0}
.dynamics-selection-actions button{min-height:36px;padding:6px 12px}
.dynamics-selection-actions span{font-size:11px;color:#b7cad7}
.dynamics-selection-status{margin:0 0 12px;padding:6px 10px;border-left:3px solid #dfb77c;background:#203442;border-radius:4px;color:#f5dcad;font-size:12px;font-weight:750}
.dynamics-measure-tile .dynamics-measure-main.is-selected{border:2px solid #efc483!important;box-shadow:inset 0 0 0 1px #efd39f80;background:linear-gradient(145deg,#66543a,#2b4352)!important}
.dynamics-measure-tile .dynamics-measure-main.is-current:not(.is-selected){border-color:#77a1ba}
.dynamics-gesture-actions{display:flex;align-items:center;flex-wrap:wrap;gap:7px}
.dynamics-gesture-actions>span{margin-right:auto;flex:1 1 150px;min-width:0}
.dynamics-gesture-actions button{flex:0 0 auto}
.dynamics-gesture-actions button:disabled,.dynamics-quick-paint button:disabled{opacity:.42;cursor:not-allowed}
.dynamics-suggestion{display:flex;align-items:center;gap:10px;flex-wrap:wrap;color:#e9d3aa;font-size:12px;background:#263a46;border:1px solid #7d755f;border-radius:9px;padding:8px 12px}
.dynamics-suggestion button{margin-left:auto;min-height:36px}
/* Unified control alignment; list-style speed menu matches Files. */
.app-topbar .topbar-playback .playback-speed-menu>summary{box-sizing:border-box;height:36px!important;min-height:36px!important;min-width:65px;vertical-align:middle;margin:0!important;border-radius:8px}
.app-topbar .playback-speed-options{display:flex;flex-direction:column;gap:6px;min-width:272px;width:272px;max-width:calc(100vw - 18px);right:0;left:auto;padding:11px}
.app-topbar .playback-speed-tempo{font-size:11px;color:#c9d7e2;padding-bottom:6px;border-bottom:1px solid #405465}
.app-topbar .playback-speed-list{display:flex;flex-direction:column;gap:3px;max-height:min(60dvh,390px);overflow-y:auto}
.app-topbar .playback-speed-list button{display:flex;flex-direction:row;justify-content:space-between;align-items:center;gap:14px;min-height:39px;padding:7px 11px;border-radius:7px;white-space:normal}
.app-topbar .playback-speed-list button>span:first-child{display:flex;align-items:baseline;gap:8px}
.app-topbar .playback-speed-list button strong{font-size:13px}
.app-topbar .playback-speed-list button small{font-size:11px;font-weight:500;color:#b9cedc}
.app-topbar .playback-speed-list .playback-speed-bpm{font-size:11px;white-space:nowrap;color:#c1d2df}
.app-topbar .playback-speed-list button.selected{background:#5b4936;border-color:#e4bb83}
.app-topbar .playback-speed-list button.selected .playback-speed-bpm{color:#ffe2af}
.app-topbar .playback-speed-bpm b{padding-left:3px;color:#f9d394}
.app-topbar .playback-speed-note{display:block;font-size:11px;line-height:1.45;color:#b5c9d8;padding:5px 2px 0}
@media(min-width:1121px){
 .app-topbar{flex-wrap:nowrap!important;min-width:0;column-gap:6px}
 .app-topbar .topbar-song{flex:1 1 220px;min-width:120px;max-width:none;margin-right:0}
 .app-topbar .topbar-song .header-song-picker{flex:1 1 auto;min-width:0;width:100%;max-width:100%;text-overflow:ellipsis}
 .app-topbar .topbar-group{flex-shrink:0;padding-right:6px}
 .app-topbar .topbar-song{flex-shrink:1}
 .app-topbar .topbar-options{margin-left:0}
}
@media(min-width:1121px) and (max-width:1350px){
 .app-topbar{gap:4px;padding:6px 9px}
 .app-topbar .brand{margin-right:0}
 .app-topbar .brand strong{font-size:13px}
 .app-topbar .topbar-group{gap:3px;padding-right:4px}
 .app-topbar .topbar-song{min-width:105px}
}
@media(max-width:1120px){
 .app-topbar .topbar-playback .playback-speed-menu>summary{height:42px!important;min-height:42px!important}
}
@media(max-width:720px){
 .app-topbar .playback-speed-options{position:fixed;top:calc(64px + env(safe-area-inset-top,0px));left:8px!important;right:8px!important;width:auto;max-width:none}
}

/* Instrument-specific Note Editor input: independently captured fingers, immediate
 * held-key feedback, and a non-scrolling gesture surface for violin. */
.capture-violin-options{display:flex;align-items:end;flex-wrap:wrap;gap:10px 18px;margin:10px 0;padding:10px 12px;border:1px solid #607a8c;border-radius:11px;background:linear-gradient(125deg,#243c4d,#1b2c39)}
.capture-violin-options label{display:flex;flex-direction:column;gap:5px;flex:1 1 220px;font-size:12px;font-weight:750;color:#f0d4ac}
.capture-violin-options select{min-height:39px;width:100%;max-width:390px;margin:0;color:#eaf1f8;background:#152633}
.capture-violin-expression{font-size:12px;font-weight:700;color:#f3d5a5;padding:8px 4px}
.capture-fingerboard-key{touch-action:none;user-select:none;-webkit-user-select:none}
.capture-fingerboard-key.is-held,.capture-piano-key.is-held{background:#6ec5b2!important;color:#14252b!important;border-color:#e6f7d4!important;box-shadow:inset 0 0 0 2px #203b40,0 0 0 2px #91e0cc;z-index:1}
.capture-fingerboard-grid{width:max-content;min-width:100%}
/* A focused performance instrument uses the exact same 1x summary and menu as
 * regular playback, rather than a differently sized labelled native selector. */
.instrument-focus-toolbar .instrument-focus-speed-menu{position:relative;display:inline-flex;flex:0 0 auto;align-items:center}
.instrument-focus-toolbar .instrument-focus-speed-menu>.playback-speed-summary{
 box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;
 height:42px;min-height:42px;min-width:65px;padding:7px 9px;margin:0;cursor:pointer;list-style:none;
 border:1px solid #657c8c;border-radius:9px;background:#263b4b;color:#f6dda7;font-size:13px;font-weight:800;white-space:nowrap;font-variant-numeric:tabular-nums
}
.instrument-focus-toolbar .instrument-focus-speed-menu>.playback-speed-summary::-webkit-details-marker{display:none}
.instrument-focus-toolbar .instrument-focus-speed-menu>.playback-speed-summary .app-icon{width:13px;height:13px}
.instrument-focus-toolbar .instrument-focus-speed-menu[open]>.playback-speed-summary{background:#31465a;border-color:#e3b77a}
.instrument-focus-toolbar .instrument-focus-speed-menu .playback-speed-options{
 display:flex;flex-direction:column;gap:6px;min-width:272px;width:272px;max-width:calc(100vw - 20px);
 right:0;left:auto;top:calc(100% + 7px);padding:11px;z-index:3000
}
.instrument-focus-toolbar .playback-speed-tempo{font-size:11px;color:#c9d7e2;border-bottom:1px solid #405465;padding-bottom:6px}
.instrument-focus-toolbar .playback-speed-list{display:flex;flex-direction:column;gap:3px;max-height:min(60dvh,390px);overflow-y:auto}
.instrument-focus-toolbar .playback-speed-list button{
 display:flex;align-items:center;justify-content:space-between;flex-direction:row;gap:14px;min-height:39px;
 padding:7px 11px;border:1px solid #526b7e;border-radius:7px;white-space:normal
}
.instrument-focus-toolbar .playback-speed-list button>span:first-child{display:flex;align-items:baseline;gap:8px}
.instrument-focus-toolbar .playback-speed-list button strong{font-size:13px}
.instrument-focus-toolbar .playback-speed-list button small,.instrument-focus-toolbar .playback-speed-list .playback-speed-bpm{font-size:11px;color:#c9d3db;white-space:nowrap}
.instrument-focus-toolbar .playback-speed-list button.selected{background:#5b4936;border-color:#e4bb83}
.instrument-focus-toolbar .playback-speed-note{font-size:11px;color:#b5c9d8;line-height:1.4;padding:5px 2px 0}
@media(max-width:520px){
 .instrument-focus-toolbar .instrument-focus-speed-menu>.playback-speed-summary{min-width:56px;padding:6px}
}

/* Violin finger movements are musical input, not a pan of the board.
 * Fret window selectors provide navigation to positions outside the viewport. */
.capture-fingerboard-scroll.capture-violin-gesture-surface,
.capture-violin-gesture-surface .capture-fingerboard-grid,
.capture-violin-gesture-surface .capture-fingerboard-row,
.capture-violin-gesture-surface .capture-fingerboard-key{
 touch-action:none!important;overscroll-behavior:contain;overflow-anchor:none;
 -webkit-user-select:none;user-select:none;
}
.live-capture-recording-options{display:flex;align-items:end;flex-wrap:wrap;gap:8px 12px}
.live-capture-recording-options>label{flex:1 1 145px;min-width:135px;max-width:230px}
.live-capture-recording-options>.capture-check{flex:0 1 auto;min-width:unset;max-width:none;align-self:center}
.live-capture-recording-options>.capture-selected-range{display:inline-flex;align-items:center;gap:5px;flex:1 1 100%;font-size:12px;color:#d5e3ec}
.live-capture-recording-options>.capture-selected-range strong{font-variant-numeric:tabular-nums;color:#f2d6a5}
.live-capture-recording-options>button{align-self:end;min-height:39px}
@media(max-width:640px){.live-capture-recording-options>label{flex:1 1 145px;max-width:none}}

.instrument-focus-monitor{margin-left:auto;display:inline-flex;align-items:center;gap:6px}
.instrument-focus-monitor button{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:38px;padding:6px 11px;border:1px solid #667d8d;border-radius:9px;background:#2b4253;color:#e6edf4;cursor:pointer;font:inherit;font-size:12px}
.instrument-focus-monitor button.selected{background:#5b4936;color:#ffdea9;border-color:#e5b97b}
.instrument-focus-monitor button:focus-visible{outline:3px solid #f7d3a1}
.instrument-focus-monitor .app-icon{width:17px;height:17px}
.capture-display-toolbar{display:flex;justify-content:flex-end;margin:8px 0}
.capture-display-toolbar button{display:inline-flex;align-items:center;gap:7px}
.capture-fingerboard-scroll.capture-large-instrument{width:100%;min-height:clamp(300px,48dvh,650px);display:flex;align-items:stretch}
.capture-large-instrument .capture-fingerboard-grid{width:100%;min-width:100%;display:flex;flex-direction:column;justify-content:stretch}
.capture-large-instrument .capture-fingerboard-row{flex:1 1 auto;min-height:62px}
.capture-large-instrument .capture-fingerboard-key{min-height:58px;font-size:clamp(14px,1.7vw,22px)}
.capture-piano.capture-large-instrument{min-height:clamp(240px,44dvh,560px);align-items:stretch}
.capture-piano.capture-large-instrument .capture-piano-key{min-height:clamp(220px,41dvh,520px)}
@media(max-width:520px){.instrument-focus-monitor button{padding:6px 8px}.instrument-focus-monitor button span{display:none}}


/* Compact touch-friendly note inspector with optional advanced controls. */
.note-properties.note-properties-popup{width:min(560px,calc(100vw - 20px))!important;max-height:min(82dvh,800px)!important;overflow-y:auto!important;padding:12px!important;border-radius:14px!important}
.note-properties-popup-header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;position:sticky;top:-12px;z-index:2;padding:8px;background:#233846;border-radius:8px}
.note-properties-popup-header button{min-height:36px;padding:6px 10px}
.note-properties-popup .selected-note-fold{margin:0}
.note-properties-popup .selected-note-fold>summary{font-size:13px;padding:6px 8px}
.note-properties-popup .note-editor-controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:8px}
.note-properties-popup .note-editor-controls>label,.note-properties-popup .note-editor-controls>div{min-width:0;margin:0}
.note-properties-popup .note-editor-controls label{font-size:12px}
.note-properties-popup .note-editor-controls input,.note-properties-popup .note-editor-controls select{min-width:0;max-width:100%}
.note-properties-popup .note-rhythm-inspector,.note-properties-popup .note-duration-field,.note-properties-popup .note-inspector-advanced{grid-column:1/-1}
.note-inspector-advanced{border:1px solid #617788;border-radius:9px;padding:8px;margin:6px 0}
.note-inspector-advanced>summary{cursor:pointer;font-weight:700}
.note-inspector-advanced-content{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px}
.note-inspector-advanced-content>label,.note-inspector-advanced-content>div{min-width:0}
@media(max-width:520px){.note-properties-popup .note-editor-controls,.note-inspector-advanced-content{grid-template-columns:1fr}}
.lead-lyrics-workspace{margin:12px 0 18px;padding:12px;border:1px solid #638399;border-radius:12px;background:#1d303e}
.lead-lyrics-workspace>summary{cursor:pointer;font-weight:800;font-size:1.05rem}
.lead-lyrics-toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:10px 0}
.lead-lyrics-toolbar label{display:flex;align-items:center;gap:7px}
.lead-lyrics-input{display:block}
.lead-lyrics-input textarea{width:100%;box-sizing:border-box;min-height:145px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;line-height:1.55}
.lead-lyrics-preview{display:flex;flex-wrap:wrap;gap:5px;max-height:235px;overflow:auto;border:1px solid #506c80;border-radius:8px;padding:9px}
.lead-lyrics-chord-preview{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
.lead-lyrics-chord-preview span{font-size:12px;padding:5px 7px;border:1px solid #617f93;border-radius:6px}
.lead-lyrics-chord-preview strong{color:#eac38f}
.lead-lyrics-syllable{display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 8px;min-width:53px;border:1px solid #57768a;border-radius:7px;background:#243d4c}
.lead-lyrics-syllable small{font-size:10px;color:#b5c7d5}.lead-lyrics-syllable strong{font-size:15px}.lead-lyrics-syllable span{font-size:11px;color:#edc991}


.lead-melody-advanced-notation{margin:9px 0;padding:9px;border:1px solid #5c7383;border-radius:8px}
.lead-melody-advanced-notation>summary{font-weight:750;cursor:pointer;font-size:12px}
/* A readable, exportable document shares the editor's lyrics and harmony. */
.lead-display-switch{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.lead-section-start-control{display:flex;align-items:center;gap:5px;font-size:12px;white-space:nowrap}
.lead-section-start-control input{width:74px;min-width:60px;min-height:36px;margin:0;padding:5px 7px}
.lead-printable{color:#202934;background:#faf9f5;border:1px solid #bac2c8;border-radius:12px;padding:clamp(18px,4vw,48px);max-width:900px;margin:18px auto}
.lead-printable h2{color:#202934;margin:0;font-size:27px}
.lead-print-meta{color:#526170;font-size:13px;margin:6px 0 20px}
.lead-print-actions{display:flex;justify-content:flex-end;gap:8px;margin-bottom:14px}
.lead-sheet-typography{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:clamp(13px,1.55vw,17px);font-weight:500;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55;color:#202934;tab-size:4}
@media print {
 @page{margin:17mm}
 body *{visibility:hidden!important}
 .lead-printable,.lead-printable *{visibility:visible!important}
 .lead-printable{position:absolute;top:0;left:0;width:100%;max-width:none;box-shadow:none;border:0;padding:0;margin:0;background:white;color:black}
 .lead-print-actions{display:none!important}
 .lead-sheet-typography{font-size:11pt;line-height:1.5;white-space:pre-wrap;overflow-wrap:normal}
}
.new-song-start-choices{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 15px}
.new-song-lead-import textarea{width:100%;box-sizing:border-box;font-family:ui-monospace,Consolas,monospace;min-height:180px}
.new-lead-section-review{border:1px solid #5d7788;border-radius:9px;padding:12px;margin:12px 0;display:grid;gap:8px}
.new-lead-section-review label{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.new-lead-section-fields{display:flex;align-items:center;gap:12px;flex-wrap:wrap;border-bottom:1px solid rgba(110,128,140,.25);padding:7px 0}
.new-lead-section-fields select{min-width:90px}
.new-lead-section-review input{width:85px}
.new-lead-import-preview{max-height:210px;overflow:auto;white-space:pre-wrap;font-size:12px}
.new-lead-line-review{display:grid;gap:8px;max-height:360px;overflow-y:auto;padding:5px}
.new-lead-line-row{display:flex;align-items:center;gap:12px;justify-content:space-between;border-bottom:1px solid rgba(110,128,140,.25);padding:6px 0}
.new-lead-line-text{display:flex;flex-direction:column;gap:3px;min-width:0}
.new-lead-line-text span{overflow-wrap:anywhere}
.new-lead-line-text small{opacity:.75}
.new-lead-line-row select{min-width:95px}

/* On touch devices, empty note cells allow vertical/horizontal scrolling while populated
   notes retain pointer dragging/resizing and rhythm pads retain tap gestures. */
@media(pointer:coarse){
 .note-continuous-grid .note-lane-grid,
 .note-continuous-grid .note-grid-cell{
  touch-action:pan-x pan-y!important;
  -webkit-user-select:none;user-select:none
 }
 .note-continuous-grid .note-bar,
 .rhythm-track,.rhythm-step-cell,.rhythm-event{
  touch-action:none!important;
  overscroll-behavior:contain;
  -webkit-user-select:none;user-select:none
 }
 .note-editor-section:not(.note-focus-mode) .note-grid-scroll{
  overscroll-behavior-x:contain;
  overscroll-behavior-y:auto;
  -webkit-overflow-scrolling:touch
 }
 .note-continuous-measure-heads,.note-continuous-measure-heads .note-multibar-title,
 .note-continuous-pitch-label,.note-continuous-beat-heads{touch-action:pan-x pan-y!important}
}
/* One visible rhythm range, shared by Apply, comparison and tap recording. */
.rhythm-range-toolbar{
 display:flex;align-items:end;flex-wrap:wrap;gap:6px 9px;
 margin:4px 0 10px;padding:8px 10px;border:1px solid #4f6475;
 border-radius:10px;background:#203341
}
.rhythm-range-toolbar>button{height:40px;min-width:39px;padding:6px 9px}
.rhythm-range-toolbar label{margin:0;flex:0 1 135px;min-width:95px;font-size:11px;font-weight:700}
.rhythm-range-toolbar label select{height:40px;min-height:40px;margin:3px 0 0;padding:5px 7px;font-size:12px;width:100%}
.rhythm-range-summary{font-size:11px;color:#ccdae5;flex:1 1 160px}
.rhythm-settings-menu{position:relative;flex:0 0 auto;margin-left:auto}
.rhythm-settings-menu>summary{
 display:flex;align-items:center;justify-content:center;list-style:none;
 height:40px;width:42px;border-radius:8px;border:1px solid #718698;background:#263e50;
 color:#f0ddbb;cursor:pointer
}
.rhythm-settings-menu>summary::-webkit-details-marker{display:none}
.rhythm-settings-menu[open]>summary{border-color:#e4bc82;background:#4d5149}
.rhythm-settings-panel{
 position:absolute;z-index:90;top:calc(100% + 7px);right:0;
 display:grid;gap:10px;min-width:255px;width:285px;
 max-width:calc(100vw - 24px);max-height:65dvh;overflow-y:auto;
 padding:13px;border:1px solid #7891a2;border-radius:10px;background:#1b2d3a;
 box-shadow:0 18px 38px #0009
}
.rhythm-settings-panel strong{font-size:13px;color:#e9cc9c}
.rhythm-settings-panel label{display:block;width:100%;max-width:100%;margin:0;font-size:12px}
.rhythm-settings-panel select{min-height:38px;width:100%;margin:4px 0 0}
.rhythm-settings-panel .rhythm-overwrite{display:flex;align-items:flex-start;gap:8px}
.rhythm-settings-panel .rhythm-overwrite input{flex:0 0 17px;width:17px;height:17px;margin:2px 0}
.rhythm-settings-panel .hint{margin:0}
/* Rhythm editing: essential actions above the grid, recording behind one fold. */
.rhythm-workspace{grid-template-columns:minmax(0,1.14fr) minmax(300px,.86fr);gap:12px}
.rhythm-workspace>.editor{margin-top:0;padding:13px;min-width:0}
.rhythm-editor-top{display:grid;gap:5px;margin-bottom:11px}
.rhythm-preset-choice{display:flex;align-items:end;flex-wrap:wrap;gap:8px}
.rhythm-preset-choice label{margin:0;flex:1 1 170px;min-width:125px}
.rhythm-preset-choice label select{margin-top:4px;padding:7px 8px}
.rhythm-preset-choice .rhythm-reload{min-height:40px;font-size:12px}
.rhythm-preset-description{color:#c5d2da;font-size:12px;line-height:1.45;margin:2px 0}
.rhythm-save-custom{border:1px solid #3e5869;border-radius:8px;padding:7px 9px;background:#1b2b37}
.rhythm-save-custom>summary{cursor:pointer;font-size:12px;font-weight:750;color:#f0d2a5;line-height:1.3}
.rhythm-save-fields{display:flex;flex-wrap:wrap;align-items:end;gap:7px;margin:9px 0}
.rhythm-save-fields label{flex:1 1 190px;min-width:100px;margin:0}
.rhythm-save-fields input{margin-top:4px}
.rhythm-save-fields button{min-height:40px}
.rhythm-save-custom .hint{display:block;line-height:1.4}
.rhythm-edit-title{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:10px 0 5px}
.rhythm-edit-title>strong{font-size:13px;color:#f0d8b3}
.rhythm-edit-title .rhythm-loop-controls{margin:0;gap:6px}
.rhythm-loop-controls button{padding:6px 10px;font-size:12px}
.rhythm-loop-state{font-size:11px;color:#c7d7e3}
.rhythm-track{margin-top:0}
.rhythm-event-properties{grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:8px 0}
.rhythm-event-properties .rhythm-selected-context-action{grid-column:1/-1}
.rhythm-event-properties .rhythm-step-actions{grid-column:1/-1;margin:0}
.rhythm-event-properties input,.rhythm-event-properties select{margin-top:4px;min-width:0;padding:6px 8px}
.rhythm-primary>.rhythm-step-actions{margin:8px 0}
.rhythm-primary>.rhythm-step-actions>.hint{flex:1 1 180px;margin:0}
.rhythm-capture-fold{margin:11px 0 0;border:1px solid #485f70;border-radius:9px;padding:0 9px;background:#172a38}
.rhythm-capture-fold>summary{display:flex;align-items:center;gap:7px;cursor:pointer;padding:10px 3px;color:#e6c899;font-weight:750;font-size:13px}
.rhythm-capture-fold>summary .app-icon{width:16px;height:16px}
.rhythm-capture-fold[open]>summary{border-bottom:1px solid #456072}
.rhythm-capture-fold>.live-capture{margin:8px 0;border:0;padding:7px;background:#1a2c39}
.rhythm-parts-header{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:0 0 8px}
.rhythm-parts-header h3{font-size:15px;margin:0}
.rhythm-parts-header span{font-size:11px;color:#b9cad6}
.rhythm-part-picker{margin:0 0 10px;padding:0 9px;border:1px solid #405767;border-radius:8px}
.rhythm-part-picker>summary{cursor:pointer;font-size:12px;font-weight:750;color:#e4d2b4;padding:9px 1px;line-height:1.45}
.rhythm-part-picker[open]>summary{border-bottom:1px solid #465a69}
.rhythm-part-picker .rhythm-quick{margin:8px 0}
.rhythm-part-picker .rhythm-quick button{padding:6px 9px;min-height:36px}
.rhythm-part-picker .rhythm-instruments{grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin-bottom:9px}
.rhythm-part-picker .rhythm-instrument{min-width:0;font-size:11px;padding:7px}
.rhythm-comparison-panel{border:1px solid #546d7c;border-radius:10px;padding:10px;background:#1b2b38}
.rhythm-comparison-heading{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px}
.rhythm-comparison-heading>strong{color:#e9c78c;font-size:14px}
.rhythm-comparison-heading>small{color:#bfcbd5;font-size:11px}
.rhythm-comparison-panel>.hint{margin:5px 0 9px;line-height:1.4}
.rhythm-compare-actions{display:flex;align-items:center;flex-wrap:wrap;gap:7px;margin:7px 0}
.rhythm-compare-actions button{flex:1;min-width:96px;min-height:40px;font-size:12px}
.rhythm-compare-status{font-size:11px;color:#d4e1e9;margin:7px 0}
.rhythm-compare-measures{display:grid;gap:8px;max-height:460px;overflow-y:auto}
.rhythm-compare-measure{border:1px solid #3b5566;border-radius:7px;padding:6px;background:#182633}
.rhythm-compare-measure-heading{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:0 0 5px}
.rhythm-compare-measure-heading strong{font-size:11px;color:#e6c9a2}
.rhythm-compare-measure-heading small{font-size:10px;color:#b7cbd9}
.rhythm-compare-line{display:grid;grid-template-columns:43px minmax(0,1fr);align-items:center;gap:6px;margin:4px 0}
.rhythm-compare-line>span{font-size:10px;color:#b8c9d6}
.rhythm-compare-lane{
 position:relative;height:36px;min-width:0;overflow:hidden;border:1px solid #435e71;border-radius:5px;
 background:repeating-linear-gradient(to right,#253847 0,#253847 calc(25% - 1px),#475f70 calc(25% - 1px),#475f70 25%)
}
.rhythm-compare-empty{background:#1c2b37}
.rhythm-compare-note{
 display:block;position:absolute;height:7px;min-width:3px;max-width:100%;border-radius:2px;
 box-shadow:inset 0 1px #fff3;border:1px solid #d6e6ee;pointer-events:auto
}
.rhythm-compare-note.before{background:#7ca9c7;border-color:#a7c5db}
.rhythm-compare-note.after{background:#d2aa72;border-color:#ffe0b1}
.rhythm-compare-note.is-accented{height:9px;border-width:2px}
.rhythm-compare-pages{display:flex;align-items:center;justify-content:space-between;gap:7px;margin:8px 0 0}
.rhythm-compare-pages button{min-height:35px;padding:5px 8px;font-size:11px}
.rhythm-compare-pages span{font-size:11px}
.rhythm-apply{margin:11px 0 4px;min-height:43px}
.rhythm-apply-safety{margin:4px 0 10px;line-height:1.45}
@media(max-width:980px){.rhythm-workspace{grid-template-columns:1fr}}
@media(max-width:700px){
 .rhythm-range-toolbar{gap:6px;padding:7px}
 .rhythm-range-toolbar label{flex:1 1 110px}
 .rhythm-range-toolbar>button{flex:0 0 auto;font-size:12px}
 .rhythm-range-toolbar .rhythm-range-summary{flex-basis:100%;order:8}
 .rhythm-settings-menu{order:7;margin-left:auto}
 .rhythm-workspace>.editor{padding:9px}
 .rhythm-event-properties{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:400px){
 .rhythm-range-toolbar label{flex:1 1 calc(50% - 10px)}
 .rhythm-range-toolbar>button{padding:6px}
 .rhythm-part-picker .rhythm-instruments{grid-template-columns:1fr}
 .rhythm-compare-line{grid-template-columns:37px minmax(0,1fr);gap:4px}
}
/* Phone transport: Performance is a first-class action, not a hidden menu item.
   The former Files folder glyph looked like Open and was inconsistently aligned. */
@media(max-width:1120px){
 .app-topbar .topbar-playback{align-items:center!important}
 .app-topbar .topbar-playback .performance-topbar-button{
  display:inline-flex!important;align-items:center;justify-content:center;
  flex:0 0 42px;width:42px!important;min-width:42px!important;
  min-height:42px!important;height:42px!important;padding:6px!important;
  box-sizing:border-box;vertical-align:middle
 }
 .app-topbar .topbar-playback .performance-topbar-button>span{display:none!important}
 .app-topbar .topbar-playback .performance-topbar-button .app-icon{width:19px;height:19px}
 .app-topbar .topbar-files .files-summary,
 .app-topbar .compact-workspace-summary,
 .app-topbar .topbar-playback .playback-speed-menu>summary{
  display:inline-flex!important;align-items:center!important;justify-content:center!important;
  box-sizing:border-box;height:42px!important;min-height:42px!important;
  margin:0!important;vertical-align:middle
 }
 .app-topbar .topbar-compact-actions{align-items:center}
}
@media(max-width:400px){
 .app-topbar .topbar-playback .performance-topbar-button{
  flex-basis:38px;width:38px!important;min-width:38px!important
 }
 .app-topbar .topbar-files .files-summary{min-width:36px!important}
}
/* The song tempo belongs next to practice speed, but is edited independently. */
.app-topbar .playback-speed-options .song-tempo-edit{
 margin:7px 0 0;padding-top:9px;border-top:1px solid #4f6272;font-size:11px;
 color:#e6d6b9;display:block;max-width:none
}
.app-topbar .playback-speed-options .song-tempo-edit input{
 width:100%;margin:5px 0 0;min-height:39px;padding:7px 9px;font-size:14px;
 font-variant-numeric:tabular-nums;color:#f0f5f8;background:#11202c
}

/* Compact measure tools: the score itself always remains unobstructed when closed. */
.measure-tools-backdrop{
 position:fixed;inset:0;z-index:5000;background:rgba(5,12,19,.72);
 display:flex;justify-content:center;align-items:flex-start;
 padding:max(18px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(18px,env(safe-area-inset-bottom));
 box-sizing:border-box;overflow-y:auto;overscroll-behavior:contain
}
.measure-tools-dialog.measure-edit-shell{
 width:min(840px,100%);max-width:100%;max-height:calc(100dvh - 38px);
 margin:clamp(0px,4vh,38px) auto;overflow-y:auto;box-sizing:border-box;
 background:#243440;border:1px solid #7691a5;border-radius:15px;
 padding:clamp(14px,2vw,23px);box-shadow:0 22px 70px #000a;
}
.measure-tools-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.measure-tools-heading h2{margin:0;color:#f2d49e;font-size:clamp(19px,2.2vw,25px)}
.measure-tools-heading p{margin:3px 0 0;font-size:13px;color:#d5e0e7}
.measure-tools-heading .icon-action{width:44px;min-width:44px;height:44px}
.measure-tools-dialog .measure-edit-body{display:grid;gap:14px;margin-top:15px}
.measure-tools-step{display:grid;gap:10px;padding:13px;border:1px solid #526d7d;border-radius:10px;background:#1e2d38}
.measure-tools-step-title{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.measure-tools-step-title strong{color:#f2cf98;font-size:15px}
.measure-tools-step .measure-edit-grid>label{min-width:130px;flex:1 1 155px;max-width:none}
.measure-tools-step .measure-edit-fields{padding:7px 9px;border:1px solid #425563}
.measure-tools-step .measure-edit-fields label{font-size:12px;min-height:30px}
.measure-tools-step .measure-edit-actions{gap:8px}
.measure-tools-inline-hint{font-size:12px;color:#c4d8e5;line-height:1.45;margin:0}
.measure-tools-clipboard{font-size:12px;color:#d9e5ed}
.measure-tools-validation{margin:0;padding:10px 12px;border:1px solid #da987e;border-radius:7px;color:#ffe0d6;background:#4a2c2d;display:flex;align-items:center;gap:9px;font-size:13px}
.measure-tools-feedback{display:flex;align-items:flex-start;gap:10px;padding:11px 13px;border-radius:8px;border:1px solid #67879b;background:#1a3948;color:#ecf4f9;font-size:13px;line-height:1.5}
.measure-tools-feedback .app-icon{flex:none;margin-top:2px}
.measure-tools-feedback-error{border-color:#d58a8a;background:#432b30;color:#ffe5e5}
.measure-tools-feedback-success{border-color:#82b4a3;background:#204238;color:#e5fff3}
.measure-tools-dialog .measure-edit-confirm{margin-top:0;border:1px solid #dfb978}
.measure-tools-dialog .measure-edit-confirm strong{font-size:16px}
.measure-tools-extra{padding:0 12px}
.measure-tools-extra>details>summary{cursor:pointer;color:#dce7ee;font-size:13px;font-weight:700;padding:12px 0;min-height:42px}
.measure-tools-extra>details .measure-edit-actions{padding-bottom:12px}
.measure-range-pick-banner{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0;padding:10px 13px;border:1px solid #d1ac72;border-radius:9px;background:#33424b;color:#f6dfb3;font-size:13px}
.measure-range-pick-banner span{flex:1 1 260px}
.measure-taskbar-trigger{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:39px!important}
.topbar-measure-tools{order:5}
.file-menu-summary{display:inline-flex;align-items:center;gap:7px!important}
.files-group-help{margin:2px 6px 9px;color:#c1d3e0;font-size:12px;line-height:1.4}
.files-organized-panel label>select{width:100%}
@media(max-width:1120px){
 .app-topbar .topbar-measure-tools{display:flex!important;flex:0 0 auto!important;order:4!important;margin:0;padding:0!important;border:0!important}
 .app-topbar .topbar-measure-tools .measure-taskbar-trigger{height:42px!important;min-height:42px!important;min-width:42px!important;padding:5px 8px!important}
 .app-topbar .topbar-compact-actions{order:5!important;margin-left:0!important}
 .app-topbar .file-menu-label,.app-topbar .measure-tool-label{display:none}
 .app-topbar .topbar-song .file-menu-summary{min-width:40px!important;min-height:42px!important}
}
@media(max-width:720px){
 .measure-tools-backdrop{padding:6px}
 .measure-tools-dialog.measure-edit-shell{max-height:calc(100dvh - 12px);margin:0 auto;padding:12px}
 .measure-tools-step{padding:10px}
 .measure-tools-step .measure-edit-grid>label{flex:1 1 calc(50% - 6px);min-width:115px}
 .measure-tools-step-title button{min-height:39px}
 .measure-tools-dialog .measure-edit-actions button{min-height:42px}
 .app-topbar .topbar-measure-tools .measure-taskbar-trigger{min-width:38px!important;padding:4px!important}
}

/* Learn uses the same instrument-focus viewport without changing its regular stage UI. */
.instrument-focus-learn-content{overflow-y:auto;min-height:0;align-items:flex-start;justify-content:center;padding:8px;max-height:calc(100dvh - 170px)}
.instrument-focus-learn-content:has(>.learn-workspace-score){max-height:none;overflow:visible;padding:4px}
.instrument-focus-toolbar .instrument-focus-learn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-width:42px;min-height:42px;padding:7px 10px}
.instrument-focus-toolbar .instrument-focus-learn .app-icon{width:19px;height:19px}
/* A4 is part of the song roster, with optional per-instrument overrides. */
.roster-tuning-settings{display:flex;align-items:center;flex-wrap:wrap;gap:8px 15px;margin:9px 0;padding:9px 11px;border:1px solid #577181;border-radius:8px;background:#213544}
.roster-tuning-settings label{display:flex;gap:7px;align-items:center;flex:0 0 auto;font-weight:700;font-size:13px}
.roster-tuning-settings label input{width:83px;min-height:39px;box-sizing:border-box}
.roster-tuning-settings>.hint{flex:1 1 220px;margin:0}
.roster-parts .roster-tuning-override{display:flex;align-items:center;gap:4px;font-size:11px;white-space:nowrap;flex:0 0 auto}
.roster-parts .roster-tuning-override input{width:81px;min-width:0;min-height:38px;box-sizing:border-box;font-size:13px}
.roster-parts .roster-tuning-override small{font-size:10px;color:#e0c899}
@media(max-width:700px){
 .roster-tuning-settings{padding:7px;gap:5px}
 .roster-parts .roster-tuning-override{flex:1 1 100%;justify-content:flex-start}
}

/* Roster controls need a real minimum width. The old 235px auto-fit
   cards overflowed as soon as per-part A4 tuning was added. */
.structure-tab .roster-parts{
 grid-template-columns:repeat(auto-fit,minmax(min(100%,560px),1fr));
 gap:10px;overflow:visible;
}
.structure-tab .roster-parts .role-row{
 display:flex;flex-wrap:wrap;align-items:center;gap:7px;
 min-width:0;max-width:100%;box-sizing:border-box;padding:9px;
}
.structure-tab .roster-parts .role-row>input[type=text]{
 flex:1 1 180px;width:auto;min-width:120px;max-width:100%;box-sizing:border-box;
}
.structure-tab .roster-parts .roster-tuning-override{
 flex:0 1 auto;min-width:0;flex-wrap:wrap;white-space:normal;
}
.structure-tab .roster-parts .roster-tuning-override input{
 width:90px;max-width:100%;
}
.structure-tab .roster-parts .role-row>button{
 flex:0 0 auto;min-width:34px;
}
@media(max-width:760px){
 .structure-tab .roster-parts{grid-template-columns:minmax(0,1fr)}
 .structure-tab .roster-parts .roster-tuning-override{flex:1 1 160px}
}


/* One compact focus header for Learn; the practice surfaces own the rest. */
.instrument-focus-panel.is-learning{height:100%;min-height:100%;padding:clamp(6px,1vw,14px);gap:6px}
.instrument-focus-panel.is-learning .instrument-focus-header{position:relative;top:auto;gap:5px 8px;padding:6px 8px;border:1px solid #4d6678;border-radius:9px;background:#1a2c39;flex:0 0 auto}
.instrument-focus-panel.is-learning .instrument-focus-title{flex:1 1 130px}
.instrument-focus-panel.is-learning .instrument-focus-title h2{font-size:clamp(17px,2vw,24px);margin:1px 0}
.instrument-focus-panel.is-learning .instrument-focus-title h2 span{font-size:12px}
.instrument-focus-panel.is-learning .instrument-focus-title small{font-size:11px}
.instrument-focus-panel.is-learning .instrument-focus-toolbar{width:auto;justify-content:flex-end;gap:4px}
.instrument-focus-panel.is-learning .instrument-focus-toolbar button{min-width:40px;min-height:40px;padding:6px}
.instrument-focus-panel.is-learning .instrument-focus-toolbar .focus-button-label,.instrument-focus-panel.is-learning .instrument-focus-close span{display:none}
.instrument-focus-learn-controls{flex:0 1 auto;min-width:0}
.instrument-focus-learn-tuner{flex:1 0 100%;min-width:0;border-top:1px solid #405665;padding-top:3px}
.instrument-focus-panel.is-learning .instrument-focus-learn-content{flex:1 1 0;min-height:0;max-height:none;overflow:auto;align-items:stretch;padding:0}
@media(max-width:650px){
 .instrument-focus-panel.is-learning .instrument-focus-title{flex:1 1 100%}
 .instrument-focus-panel.is-learning .instrument-focus-toolbar,.instrument-focus-learn-controls{flex:1 1 auto;justify-content:flex-start}
}
</style>

<style scoped>
.structure-subtabs{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 14px}.structure-subtabs button{flex:1 1 130px;min-height:42px}.structure-subtabs button.selected{border-color:var(--accent,#c49b60);font-weight:700}.transpose-preview-part{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #7774}
</style>

<style scoped>
@media(min-width:1280px) and (min-height:800px){
 .shell.performance-live{width:100%;max-width:none;margin:0}
 .performance-live .performance-workspace.performance-expanded{width:100%;max-width:none;box-sizing:border-box;padding:12px 20px}
 .performance-live .performance-stage-only .performance-diagram-grid{grid-template-columns:repeat(12,minmax(0,1fr));grid-auto-rows:clamp(300px,calc((100dvh - 220px)/2),1000px)!important;gap:14px}
 .performance-live .performance-diagram-grid>.performance-cue-card-wrap{grid-column:span 3}
 .performance-live .performance-diagram-grid>.performance-cue-card-wrap:nth-child(5):nth-last-child(3),.performance-live .performance-diagram-grid>.performance-cue-card-wrap:nth-child(5):nth-last-child(3)~.performance-cue-card-wrap{grid-column:span 4}
 .performance-live .performance-stage-only .performance-diagram-card{height:100%!important;min-height:0!important;max-height:none!important;padding:clamp(12px,1vw,24px);gap:clamp(8px,1vh,18px)}
 .performance-live .performance-diagram-card .performance-cue-identity{height:auto;min-height:36px;flex-basis:auto}
 .performance-live .performance-diagram-card .performance-cue-identity>strong{font-size:clamp(23px,1.7vw,42px)}
 .performance-live .performance-section-grid{display:flex;flex-wrap:nowrap}
 .performance-live .performance-section-grid .performance-section-jump{min-width:42px}
 .performance-live .performance-stage-top{padding:10px 16px}
 .performance-live .performance-diagram-grid{--stage-diagram-scale:clamp(1px,.13dvh,2.7px)}
 .performance-live .performance-diagram-grid .performance-diagram-card :deep(.performance-instrument-diagram){gap:calc(7 * var(--stage-diagram-scale));min-height:0;justify-content:space-between}
 .performance-live .performance-diagram-grid :deep(.diagram-visual-stage){flex:1 1 auto;min-height:0;display:flex;flex-direction:column;justify-content:center}
 .performance-live .performance-diagram-grid :deep(.diagram-piano),.performance-live .performance-diagram-grid :deep(.diagram-targets),.performance-live .performance-diagram-grid :deep(.diagram-fingerboard){height:calc(100 * var(--stage-diagram-scale));min-height:calc(100 * var(--stage-diagram-scale));max-height:none;flex:1 1 auto}
 .performance-live .performance-diagram-grid :deep(.diagram-fingerboard){grid-auto-rows:minmax(0,1fr)}
 .performance-live .performance-diagram-grid :deep(.diagram-string-stop),.performance-live .performance-diagram-grid :deep(.diagram-open-label){height:calc(18 * var(--stage-diagram-scale));min-height:0;font-size:calc(10 * var(--stage-diagram-scale))}
 .performance-live .performance-diagram-grid :deep(.diagram-string-stop span),.performance-live .performance-diagram-grid :deep(.diagram-stop-header),.performance-live .performance-diagram-grid :deep(.diagram-white-key>span),.performance-live .performance-diagram-grid :deep(.diagram-piano-register-badge){font-size:calc(10 * var(--stage-diagram-scale))}
 .performance-live .performance-diagram-grid :deep(.diagram-chord-beat){height:calc(46 * var(--stage-diagram-scale))}
 .performance-live .performance-diagram-grid :deep(.diagram-next-chord-beat){height:calc(30 * var(--stage-diagram-scale))}
 .performance-live .performance-diagram-grid :deep(.diagram-chord-beat strong){font-size:calc(20 * var(--stage-diagram-scale))}
 .performance-live .performance-diagram-grid :deep(.diagram-next-chord-beat strong){font-size:calc(14 * var(--stage-diagram-scale))}
 .performance-live .performance-diagram-grid :deep(.diagram-tone-pill){min-width:calc(29 * var(--stage-diagram-scale));min-height:calc(29 * var(--stage-diagram-scale));font-size:calc(14 * var(--stage-diagram-scale))}
 .performance-live .performance-diagram-grid :deep(.stage-role-name){font-size:calc(30 * var(--stage-diagram-scale))}
 .performance-live .performance-diagram-grid :deep(.stage-role-next-name){font-size:calc(23 * var(--stage-diagram-scale))}
 .performance-live .performance-diagram-grid :deep(.stage-role-articulation),.performance-live .performance-diagram-grid :deep(.stage-role-next-articulation),.performance-live .performance-diagram-grid :deep(.stage-dynamic-label){font-size:calc(13 * var(--stage-diagram-scale))}
}
</style>

<style scoped>
.instrument-focus-transport{display:flex;align-items:center;gap:4px;flex:0 0 auto}
.instrument-focus-toolbar .instrument-focus-transport button{width:42px;min-width:42px;height:42px;min-height:42px;padding:5px;position:relative}
.instrument-focus-toolbar .instrument-focus-transport .primary{background:#e7bb80;color:#162631;border-color:#e7bb80}
.instrument-focus-toolbar .instrument-focus-transport .play{background:#2e544c;color:#eaf4fa;border-color:#397568}
.instrument-focus-transport .selected-play-measure{position:absolute;right:3px;bottom:2px;font-size:9px;line-height:1}
.instrument-focus-panel:has(.piano-focus-view):not(:has(.instrument-focus-score-content)){height:100%;min-height:0}
.instrument-focus-content:has(>.piano-focus-view){flex:1 1 0;min-height:0;overflow:auto}
.capture-keybed{display:flex;align-items:stretch;gap:3px;min-width:100%}
.capture-real-piano{display:block;min-height:0;padding:0 0 5px;overflow-x:auto}
.capture-real-piano .capture-keybed{position:relative;display:block;height:clamp(155px,25dvh,310px);background:#d5dee4;border:1px solid #718391;border-radius:10px;overflow:hidden}
.capture-real-piano.capture-large-instrument .capture-keybed{height:clamp(240px,44dvh,560px)}
.capture-real-piano .capture-keybed .capture-piano-key{position:absolute;top:0;height:100%;min-height:0;min-width:0;flex:none;margin:0;border:0;border-right:1px solid #8899a5;border-radius:0;background:#f2f1ec;color:#3c5261;touch-action:none}
.capture-real-piano .capture-keybed .capture-piano-black{height:58%;z-index:2;background:#1d2a35;color:#f2f1ec;border:1px solid #627685;border-radius:0 0 5px 5px}
.capture-real-piano .capture-keybed .capture-piano-key.is-held{z-index:1}
.capture-real-piano .capture-keybed .capture-piano-black.is-held{z-index:3}
.capture-real-piano .capture-keybed .capture-piano-key.capture-piano-selected{outline:2px solid #f2b34d;outline-offset:-3px}
</style>

<style scoped>
/* One consistent mobile transport row, including the rehearsal-speed menu. */
@media(max-width:1120px){
 .app-topbar .topbar-playback{align-items:center!important;gap:4px!important}
 .app-topbar .topbar-playback .transport-play,
 .app-topbar .topbar-playback .transport-stop,
 .app-topbar .topbar-playback .performance-topbar-button,
 .app-topbar .topbar-playback .performance-editor-button{
  box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;
  flex:0 0 42px;width:42px!important;min-width:42px!important;height:42px!important;min-height:42px!important;
  padding:6px!important;margin:0!important
 }
 .app-topbar .topbar-playback .playback-speed-actions,
 .app-topbar .topbar-playback .playback-speed-menu{display:flex;align-items:center;margin:0!important;padding:0!important}
 .app-topbar .topbar-playback .playback-speed-menu>summary.playback-speed-summary{
  box-sizing:border-box;display:inline-flex!important;align-items:center;justify-content:center;
  height:42px!important;min-height:42px!important;min-width:56px!important;padding:6px 8px!important;margin:0!important
 }
 .app-topbar .topbar-playback .transport-play .app-icon,
 .app-topbar .topbar-playback .transport-stop .app-icon,
 .app-topbar .topbar-playback .performance-topbar-button .app-icon,
 .app-topbar .topbar-playback .performance-editor-button .app-icon{width:19px;height:19px;flex:0 0 19px}
}

/* Stage transport: section buttons keep their intrinsic width; seek absorbs resizing. */
.performance-live .performance-stage-controls{grid-template-columns:minmax(0,1fr) minmax(0,max-content) auto;gap:8px}
.performance-live .performance-top-seek{grid-column:1;grid-row:1}
.performance-live .performance-top-section{grid-column:2;grid-row:1;min-width:0;max-width:48vw;overflow-x:auto}
.performance-live .performance-top-beat{grid-column:3;grid-row:1}
.performance-live .performance-top-seek .performance-compact-seek{min-width:0}
.performance-live .performance-section-grid{display:flex;flex-wrap:nowrap;width:max-content;min-width:0}
.performance-live .performance-section-grid .performance-section-jump{flex:0 0 auto}
@media(max-width:480px){
 .performance-live .performance-stage-controls{grid-template-columns:minmax(0,1fr) auto;gap:5px}
 .performance-live .performance-top-section{grid-column:1/-1;grid-row:2;max-width:100%}
 .performance-live .performance-top-beat{grid-column:2;grid-row:1}
}
</style>

<style scoped>
.instrument-focus-dynamics-inline{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
.instrument-focus-dynamic-chip{display:inline-flex;align-items:baseline;gap:5px;border-radius:6px;padding:2px 6px;background:rgb(244 191 113 / var(--dyn-alpha,.08));color:#c7d8e2}
.instrument-focus-dynamic-chip strong{font-size:1.1em}
</style>

<style scoped>
.instrument-focus-role-switch{max-width:none;width:100%;padding:clamp(5px,1vw,14px)}
</style>

<style scoped>
.performance-live .performance-cue-panel.performance-diagram-card.performance-cue-playing{box-shadow:inset 0 0 0 3px rgb(247 193 111 / var(--cue-beat-glow,.13)),inset 0 0 35px rgb(244 191 113 / calc(var(--cue-beat-glow,.13)*.55));border-color:rgb(247 193 111 / calc(.3 + var(--cue-beat-glow,.13)))}
.stage-vocal-rest{flex:1 1 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:0;color:#b9cbd7;text-align:center}
.stage-vocal-rest strong{font-size:clamp(30px,5vw,70px);line-height:1;color:#e1e8ed}
.stage-vocal-rest.is-focused strong{font-size:clamp(60px,20vmin,220px)}
.stage-vocal-rest.is-focused span{font-size:clamp(18px,3vw,36px)}
@media(prefers-reduced-motion:reduce){.performance-live .performance-cue-panel.performance-diagram-card.performance-cue-playing{--cue-beat-glow:.13!important}}
</style>

<style scoped>
/* Keep the running build visible beside the title on tablet layouts. */
.title-build{flex:0 0 auto;font-size:11px!important;line-height:1.2;font-weight:650;color:#b8cbd8!important;letter-spacing:0;white-space:nowrap;font-variant-numeric:tabular-nums}
.performance-live .app-topbar .performance-topbar-song-title{display:flex;align-items:baseline;gap:7px}
.performance-topbar-song-title>span,.focus-title-line>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.instrument-focus-title .focus-title-line{display:flex;align-items:baseline;gap:7px;min-width:0}
@media(min-width:761px) and (max-width:1120px){
 .shell:not(.performance-live)>.app-topbar{grid-template-columns:auto minmax(0,1fr) auto auto auto!important;grid-template-areas:"brand playback files measures more" "song song song song song"!important}
 .shell:not(.performance-live)>.app-topbar>.brand{display:flex!important;grid-area:brand!important;margin:0;padding:2px 4px;gap:5px}
 .shell:not(.performance-live)>.app-topbar>.brand .brand-label small{display:block!important;font-size:11px}
}
</style>

<style scoped>
@media(max-width:760px){
 .shell:not(.performance-live)>.app-topbar>.brand{display:flex!important;grid-area:playback!important;justify-self:end;align-self:center;z-index:1;margin:0;padding:0 2px;gap:0}
 .shell:not(.performance-live)>.app-topbar>.brand .logo{display:none}
 .shell:not(.performance-live)>.app-topbar>.brand strong{font-size:clamp(9px,2.5vw,13px);letter-spacing:-.2px}
 .shell:not(.performance-live)>.app-topbar>.brand small{display:block!important;font-size:10px;text-align:right}
 .shell:not(.performance-live)>.app-topbar>.topbar-playback{width:max-content!important;max-width:100%;justify-self:start}
 .instrument-focus-panel.is-learning .instrument-focus-header{gap:3px 5px;padding:4px 5px}
 .instrument-focus-panel.is-learning .instrument-focus-title{flex:1 1 0;min-width:0}
 .instrument-focus-panel.is-learning .instrument-focus-title h2{font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .instrument-focus-panel.is-learning .instrument-focus-toolbar{flex:0 0 auto;width:auto;gap:2px;flex-wrap:nowrap}
 .instrument-focus-panel.is-learning .instrument-focus-toolbar button{min-width:34px;width:34px;min-height:38px;padding:4px}
 .instrument-focus-panel.is-learning .instrument-focus-toolbar .playback-speed-actions{gap:2px}
 .instrument-focus-panel.is-learning .instrument-focus-toolbar .playback-speed-summary{min-width:43px;padding:3px}
 .instrument-focus-panel.is-learning .instrument-focus-toolbar .performance-editor-button{display:none}
 .instrument-focus-learn-controls{flex:1 1 auto;min-width:0}
 .instrument-focus-learn-tuner{padding-top:2px}
}
@media(max-width:360px){
 .shell:not(.performance-live)>.app-topbar>.brand strong{font-size:9px}
 .shell:not(.performance-live)>.app-topbar>.brand small{font-size:9px}
 .instrument-focus-panel.is-learning .instrument-focus-title{flex-basis:100%}
}
</style>

<style scoped>
/* Keep touch targets at least 44px wide while approximating violin spacing. */
.capture-fingerboard-grid.capture-violin-geometry .capture-fingerboard-row,
.capture-fingerboard-grid.capture-violin-geometry .capture-fingerboard-header{grid-template-columns:var(--capture-violin-columns)}
.capture-fingerboard-grid.capture-violin-geometry .capture-fingerboard-key:not(.selected):not(.is-held){background:#202e39;color:#b8cbd8;border-color:#435767}
.capture-fingerboard-grid.capture-violin-geometry .capture-fingerboard-key.selected{outline:2px solid #f4cc85;outline-offset:-2px}
</style>

<style scoped>
/* Measure controls are a compact, contiguous group at every editor width. */
.note-editor-section .note-unified-toolbar .note-toolbar-transport{flex:0 1 auto;max-width:100%;align-items:end;justify-content:flex-start;gap:6px;flex-wrap:wrap}
.note-editor-section .note-toolbar-transport>.measure-range-control{flex:0 1 auto;width:max-content;max-width:100%;grid-template-columns:36px minmax(0,112px) minmax(0,auto) minmax(0,112px) 36px;justify-content:start;gap:5px}
.note-editor-section .note-toolbar-transport>.measure-range-control :deep(.range-arrow){width:36px;min-width:36px;max-width:36px;justify-self:center}
.note-editor-section .note-toolbar-transport>.measure-range-control :deep(label){width:100%;font-size:11px}
.note-editor-section .note-toolbar-transport>.measure-range-control :deep(select){min-height:40px}
.note-editor-section .note-toolbar-transport>.measure-range-control :deep(.section-range-dropdown){min-height:40px}
.note-editor-section .note-toolbar-transport>.note-loop-toggle{flex:0 0 auto;min-height:40px}
@media(min-width:701px) and (max-width:740px){
 .note-editor-section .note-toolbar-transport>.measure-range-control{grid-template-columns:36px minmax(0,94px) minmax(0,auto) minmax(0,94px) 36px}
}
@media(max-width:700px){
 .note-editor-section .note-unified-toolbar .note-toolbar-transport{flex:1 1 100%;max-width:100%}
}
@media(max-width:480px){
 .note-editor-section .note-toolbar-transport>.measure-range-control{grid-template-columns:32px minmax(0,1fr) minmax(0,auto) minmax(0,1fr) 32px;flex:1 1 230px;gap:3px}
 .note-editor-section .note-toolbar-transport>.measure-range-control :deep(.range-arrow){width:32px;min-width:32px;max-width:32px}
 .note-editor-section .note-toolbar-transport>.measure-range-control :deep(label){font-size:10px}
 .note-editor-section .note-toolbar-transport>.measure-range-control :deep(select){font-size:12px;padding-inline:3px}
}
</style>

<style scoped>
/* One physical baseline for the edition selector, measure selectors,
   section picker, arrows, loop and editor actions in landscape focus. */
.note-editor-section .note-unified-toolbar{--note-control-height:42px;align-items:flex-end}
.note-editor-section .note-unified-toolbar .note-toolbar-transport{align-items:flex-end}
.note-editor-section .note-unified-toolbar .note-toolbar-transport>.measure-range-control{--range-control-height:var(--note-control-height);align-self:flex-end;margin:0}
.note-editor-section .note-unified-toolbar .note-toolbar-transport>.measure-range-control :deep(label){display:grid;grid-template-rows:14px var(--note-control-height);gap:3px;margin:0!important;padding:0!important;align-self:end;line-height:14px}
.note-editor-section .note-unified-toolbar .note-toolbar-transport>.measure-range-control :deep(label>select),
.note-editor-section .note-unified-toolbar .note-toolbar-part>label>select{
 height:var(--note-control-height);min-height:var(--note-control-height);max-height:var(--note-control-height);box-sizing:border-box;margin:0!important;align-self:end;
}
.note-editor-section .note-unified-toolbar .note-toolbar-transport>.measure-range-control :deep(.range-arrow),
.note-editor-section .note-unified-toolbar .note-toolbar-transport>.measure-range-control :deep(.section-range-dropdown),
.note-editor-section .note-unified-toolbar .note-toolbar-transport>.note-loop-toggle,
.note-editor-section .note-unified-toolbar .note-toolbar-actions>button{
 height:var(--note-control-height);min-height:var(--note-control-height);max-height:var(--note-control-height);box-sizing:border-box;margin:0;align-self:end;
}
.note-editor-section .note-unified-toolbar .note-toolbar-part>label{grid-template-rows:14px var(--note-control-height);gap:3px;line-height:14px;padding:0;margin:0}
.note-editor-section .note-unified-toolbar .note-toolbar-actions{align-self:flex-end;align-items:flex-end}
.note-editor-section .note-unified-toolbar .note-toolbar-part .note-focus-identity{align-self:end;min-height:var(--note-control-height);display:flex;align-items:center}
/* Mobile uses the same controls in and out of Focus. The native edition
   picker still presents full saved/protected details when opened. */
.note-edition-summary{display:none}
@media(max-width:700px){
 .note-editor-section .note-unified-toolbar{--note-control-height:44px;gap:4px}
 .note-editor-section .note-unified-toolbar .note-toolbar-part>label{grid-template-rows:var(--note-control-height);gap:0}
 .note-toolbar-part .note-part-caption{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
 .note-editor-section.note-focus-mode .note-unified-toolbar .note-toolbar-part{order:1;flex:1 1 100px;grid-template-columns:minmax(0,1fr)}
 .note-editor-section.note-focus-mode .note-unified-toolbar .note-toolbar-actions{order:2;flex:0 0 auto}
 .note-editor-section.note-focus-mode .note-unified-toolbar .note-toolbar-transport{order:3;flex:1 0 100%}
 .note-editor-section.note-focus-mode .note-unified-toolbar .note-focus-identity{display:none}
 .note-edition-picker{position:relative}
 .note-edition-picker>select{position:absolute;inset:0;opacity:0;z-index:1;font-size:16px!important}
 .note-edition-picker:focus-within>.note-edition-summary{outline:2px solid #f3d4a1;outline-offset:-2px}
 .note-edition-picker:has(>select:disabled)>.note-edition-summary{opacity:.55}
 .note-edition-summary{
  grid-row:1;min-width:0;display:grid;grid-template-columns:minmax(0,1fr) 16px;align-content:center;align-items:center;
  column-gap:3px;padding:3px 6px;background:#10171e;color:#f2f4f6;border:1px solid #3a4754;border-radius:7px
 }
 .note-edition-summary>.app-icon{grid-column:2;grid-row:1/-1;width:16px;height:16px;align-self:center}
 .note-focus-mode .note-edition-summary>.app-icon{grid-row:1/3}
 .note-edition-summary>span{grid-column:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:16px}
 .note-edition-level{font-size:13px;text-transform:capitalize}
 .note-edition-instrument{font-size:12px;color:#e7c38e}
 .note-focus-mode .note-edition-level{font-size:11px}
 .note-editor-section .note-unified-toolbar .note-toolbar-actions>:is(.note-history-control,.note-map-control,.note-settings-icon,.note-focus-enter){
  display:inline-grid;place-items:center;width:44px;min-width:44px;padding:0
 }
 .note-editor-section .note-unified-toolbar .note-toolbar-transport>.measure-range-control.range-collapsible{grid-template-columns:44px minmax(0,1fr) 44px;flex:1 1 154px;width:auto}
 .note-editor-section .note-unified-toolbar .note-toolbar-transport>.measure-range-control.range-collapsible :deep(.range-arrow){min-width:44px;max-width:44px;width:44px;height:44px;min-height:44px;max-height:44px}
 .note-editor-section .note-unified-toolbar .note-toolbar-transport>.measure-range-control.range-collapsible:not(.range-expanded) :deep(label){display:none}
}

</style>

<style scoped>
.capture-violin-expression{display:block;box-sizing:border-box;height:22px;min-height:22px;line-height:18px;padding:2px 4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:none}
.capture-piano-key{touch-action:none;user-select:none;-webkit-user-select:none}
.note-quick-tools{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:4px 6px;background:#192c39;border-bottom:1px solid #405665}
.note-quick-tools label{margin:0;padding:0}
.note-quick-tools select,.note-quick-tools button{height:36px;min-height:36px;margin:0;padding:4px 8px;font-size:12px;box-sizing:border-box}
.note-quick-tools button[aria-pressed="true"]{border-color:#e7c38e;color:#e7c38e}
.note-quick-tools .quick-note-action{min-width:36px;font-size:19px;font-weight:800}
.quick-note-count{font-size:12px;color:#b8cbd8}
</style>

<style scoped>
.musical-edit-tools{display:flex;flex-direction:column;align-items:stretch;gap:4px}
.musical-edit-row{display:flex;align-items:center;flex-wrap:wrap;gap:4px;min-width:0}
.musical-edit-row select{width:auto;max-width:180px}
.musical-edit-row label{display:flex;align-items:center;gap:4px;font-size:12px}
.musical-edit-row input[type=number]{width:58px;min-width:0}
.musical-edit-row .quick-note-action{font-size:14px}.bow-mark-icon{display:inline-block;vertical-align:middle;flex:none;pointer-events:none}
.musical-preview-row{border-top:1px solid #69d5d9;padding-top:4px;color:#69d5d9}
.musical-preview-row strong{flex:1;font-size:12px}
</style>

<style scoped>
.focus-home-brand{display:inline-flex;align-items:baseline;gap:7px;border:0;background:transparent;color:#e2f6ff;padding:2px 0;min-height:24px;font-size:12px;font-weight:700;box-shadow:none}.focus-home-brand small{font-weight:500}.focus-home-brand:focus-visible{outline:2px solid #83c6e7}
</style>

<style scoped>
/* UX-03: selection and shortcuts share the existing toolbar, never a new map row. */
.orchestration-selection-inline{display:flex;align-items:center;gap:5px;min-width:0;max-width:160px;white-space:nowrap;color:#c5e9fb;font-size:11px;overflow:hidden}.orchestration-selection-inline strong{overflow:hidden;text-overflow:ellipsis;min-width:0}.orchestration-selection-inline span{flex:none;font-variant-numeric:tabular-nums;color:#b8ccd9}.orchestration-inline-shortcuts{display:none;gap:3px;flex:none}.orchestration-inline-shortcuts button{width:36px;min-width:36px;height:38px;min-height:38px;padding:6px}.orchestration-top-actions{min-width:0}.orchestration-top-row{column-gap:10px}
@media(min-width:1500px){.orchestration-inline-shortcuts{display:flex}.orchestration-top-row .orchestration-right-legend{flex-basis:360px}}
@media(max-width:550px){.orchestration-selection-inline{max-width:90px;display:block;line-height:1.25}.orchestration-selection-inline strong{display:block}.orchestration-top-actions{gap:4px}.orchestration-top-row .orchestration-more-button{padding-inline:7px}}
@media(max-width:390px){.orchestration-selection-inline{max-width:65px}.orchestration-top-row .orchestration-scope-tabs button{font-size:11px;padding-inline:3px}.orchestration-top-row .orchestration-more-button span{display:none}}
</style>

<style scoped>
.arrangement-score-controls{display:flex;align-items:center;gap:8px;margin-bottom:4px;font-size:12px}.arrangement-score-controls button{min-height:34px;padding:4px 8px;font-size:12px}.arrangement-commandbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:2px 0 7px;min-width:0}.arrangement-views,.arrangement-context-actions{display:flex;align-items:center;gap:4px;flex-wrap:wrap;min-width:0}.arrangement-commandbar button{font-size:12px;min-height:36px;padding:4px 8px}.arrangement-views button[aria-pressed=true]{background:#23465b;border-color:#83c6e7;color:#e2f6ff}.arrangement-operation{display:flex;align-items:center;gap:4px;font-size:12px}.arrangement-operation select,.arrangement-context-actions select{width:auto;max-width:180px;margin:0;font-size:12px;min-height:36px}.arrangement-selection-menu{position:relative;margin-left:auto;font-size:12px}.arrangement-selection-menu summary{cursor:pointer;color:#c5e9fb;padding:8px;white-space:nowrap}.arrangement-selection-popover{position:absolute;right:0;top:100%;z-index:35;display:grid;gap:5px;width:min(310px,85vw);max-height:65dvh;overflow:auto;background:#233440;border:1px solid #83c6e7;border-radius:8px;padding:10px;box-shadow:0 12px 30px #0009}.arrangement-selection-popover label{display:flex;align-items:center;gap:6px}.arrangement-selection-popover input[type=checkbox]{width:auto;margin:0}.arrangement-timeline{border:1px solid #536a7d;border-radius:8px;padding:5px}.arrangement-timeline-caption,.arrangement-designer-return{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.arrangement-timeline-scroll{overflow:auto}.arrangement-timeline table{border-collapse:collapse;min-width:100%}.arrangement-timeline th{font-size:11px;white-space:nowrap;padding:4px}.arrangement-timeline td{padding:2px}.arrangement-timeline td button{position:relative;overflow:hidden;min-width:38px;width:100%;height:34px;background:#1a2934;border:1px solid #536a7d;padding:0}.arrangement-timeline td button.arrangement-target{border-color:#83c6e7}.arrangement-velocity{position:absolute;bottom:0;left:0;right:0;background:#529fcb55}.arrangement-timeline td small{position:relative}.arrangement-attack{position:absolute;top:25%;height:50%;background:#d1a875;border-radius:2px;min-width:2px}.arrangement-designer-return{justify-content:space-between;margin-bottom:6px}@media(max-width:760px){.arrangement-commandbar{gap:4px}.arrangement-commandbar button{min-height:40px;padding:4px 6px}.arrangement-selection-menu{margin-left:0;flex-basis:100%}.arrangement-selection-popover{left:0;right:auto;box-sizing:border-box}.arrangement-context-actions{max-width:100%}}
</style>

<style scoped>
.lead-instrumental-chords{display:grid;grid-template-columns:repeat(auto-fit,minmax(64px,1fr));gap:4px;margin:6px 0 14px}.lead-instrumental-chords button{display:grid;gap:2px;text-align:left;background:#eeede7;color:#202934;border:1px solid #bac2c8;border-radius:4px;min-height:42px;padding:4px 8px}.lead-instrumental-chords button small{color:#53616a;font-size:10px}.lead-print-actions label{display:flex;align-items:center;gap:5px;font-size:12px}.lead-print-actions select{width:auto}.lead-lyrics-workspace:not([open]){padding:7px 10px;margin:7px 0}.lead-lyrics-workspace:not([open])>summary{font-size:13px}
</style>

<style scoped>
/* One Home control per visible workspace; the same action and accessible name at every size. */
.home-brand-icon{display:none;align-items:center;justify-content:center}.home-brand-icon :deep(.app-icon){width:20px;height:20px}
.performance-live .app-topbar>.brand.brand-link,.performance-stage-compact .app-topbar>.brand.brand-link{display:flex!important;order:-1!important;flex:0 0 auto;min-width:0;margin:0;padding:4px 6px;align-items:center;gap:5px}
.focus-home-brand{min-height:36px}.focus-brand-label{display:inline-flex;align-items:baseline;gap:5px}
@media(max-width:1120px){.performance-live .app-topbar>.brand.brand-link .brand-label,.performance-live .app-topbar>.brand.brand-link .logo{display:none!important}.performance-live .app-topbar>.brand.brand-link .home-brand-icon{display:inline-flex}.performance-live .app-topbar>.brand.brand-link{width:42px;min-height:42px;justify-content:center}}
@media(max-width:760px){.shell:not(.performance-live)>.app-topbar>.brand.brand-link .brand-label,.shell:not(.performance-live)>.app-topbar>.brand.brand-link .logo{display:none!important}.shell:not(.performance-live)>.app-topbar>.brand.brand-link .home-brand-icon{display:inline-flex}.shell:not(.performance-live)>.app-topbar>.brand.brand-link{width:40px;min-height:40px;justify-content:center}.focus-home-brand .focus-brand-label{display:none}.focus-home-brand .home-brand-icon{display:inline-flex}.focus-home-brand{width:42px;min-height:42px;justify-content:center}}
/* Give the controls their own row on narrow phones. The transport can wrap
   when a singer cue adds another button; the workspace menu never moves off-screen. */
@media(max-width:420px){
 .shell.performance-live>.app-topbar{
  display:grid!important;grid-template-columns:auto minmax(0,1fr) auto;
  grid-template-areas:"home title title" "transport transport more";
 }
 .shell.performance-live>.app-topbar>.brand-link{grid-area:home}
 .shell.performance-live>.app-topbar>.performance-topbar-song-title{
  grid-area:title;display:flex!important;min-width:0
 }
 .shell.performance-live>.app-topbar>.topbar-playback{
  grid-area:transport!important;flex-wrap:wrap;min-width:0
 }
 .shell.performance-live>.app-topbar>.topbar-compact-actions{grid-area:more;justify-self:end;align-self:start}
}
</style>

<style scoped>
.home-intro{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}.home-intro-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.home-display-settings{position:relative}.home-display-settings summary{display:flex;align-items:center;gap:6px;cursor:pointer;list-style:none;padding:8px 10px;border:1px solid #637686;border-radius:8px;min-height:42px}.home-display-settings summary::-webkit-details-marker{display:none}.home-settings-popover{position:absolute;right:0;top:calc(100% + 6px);z-index:40;width:min(320px,85vw);background:#233440;border:1px solid #637686;border-radius:10px;padding:14px;box-shadow:0 10px 24px #0008}.home-settings-popover label{display:flex;align-items:center;gap:8px}.home-settings-popover input{width:auto}.home-settings-popover p{margin:10px 0}.practice-picker-heading{display:flex;align-items:center;gap:14px;margin-bottom:16px}.practice-picker-heading h2,.practice-picker-heading p{margin:0}.home-actions.practice-picker-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:10px}.practice-picker-grid .practice-instrument-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:110px;padding:12px;background:#233b49;border:1px solid #597689;border-radius:12px;color:#e3edf3}.practice-instrument-card :deep(.instrument-badge){width:48px;height:48px;flex-basis:48px}.practice-instrument-card :deep(.instrument-badge-icon){width:44px;height:44px}.practice-instrument-card>.app-icon{width:15px;height:15px;color:#83c6e7}.practice-instrument-card:hover,.practice-instrument-card:focus-visible{border-color:#83c6e7;background:#294858}.home-practice-picker{max-width:900px;margin-inline:auto;width:100%}.practice-picker-footer{margin-top:12px}@media(max-width:480px){.home-display-settings summary span:not(.app-icon){display:none}.practice-picker-grid .practice-instrument-card{min-height:94px}}
</style>

<style scoped>
.shell.is-home>.app-topbar{display:flex!important;align-items:center;justify-content:space-between;min-height:58px!important;padding:8px 14px!important}.shell.is-home>.app-topbar>.brand.brand-link{display:flex!important;width:auto!important;min-height:42px!important;justify-content:flex-start!important;gap:8px!important;margin:0!important}.shell.is-home>.app-topbar>.brand.brand-link .logo{display:inline-flex!important}.shell.is-home>.app-topbar>.brand.brand-link .brand-label{display:flex!important;flex-direction:column;align-items:flex-start}.shell.is-home>.app-topbar>.brand.brand-link .brand-label strong{font-size:clamp(16px,4vw,20px)!important;letter-spacing:0}.shell.is-home>.app-topbar>.brand.brand-link .brand-label small{font-size:11px!important;text-align:left!important}.shell.is-home>.app-topbar>.brand.brand-link .home-brand-icon{display:none!important}.home-workspace{max-width:1160px;margin-inline:auto;display:grid;gap:14px;padding:clamp(12px,2.4vw,24px);width:100%;box-sizing:border-box}.home-intro{align-items:center;gap:8px}.home-intro h1{font-size:clamp(22px,4vw,32px);margin:0 0 3px}.home-intro p{margin:0;color:#aabfce;font-size:14px}.home-current-song{display:flex;align-items:center;gap:12px;padding:12px 14px;background:linear-gradient(110deg,#243d4b,#1d2e39);border:1px solid #536e80;border-radius:12px;min-width:0}.home-current-song>div{display:grid;gap:3px;min-width:0}.home-current-song small{font-size:11px;color:#a9c5d6;text-transform:uppercase;letter-spacing:.07em}.home-current-song strong{font-size:clamp(15px,2.4vw,20px);line-height:1.35;overflow-wrap:anywhere}.home-current-icon,.home-activity-icon{display:flex;align-items:center;justify-content:center;flex:0 0 42px;height:42px;background:#344b59;border-radius:10px;color:#ecd0a5}.home-current-icon :deep(.app-icon),.home-activity-icon :deep(.app-icon){width:23px;height:23px}.home-activities{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.home-activities .home-activity-card{display:flex;flex-direction:column;justify-content:flex-start;gap:12px;min-height:0!important;padding:14px;margin:0;background:#1a2934;border:1px solid #435866;border-radius:12px}.home-activity-heading{display:flex;align-items:center;gap:10px}.home-activity-heading h2{font-size:20px;margin:0 0 2px}.home-activity-heading p{font-size:13px;color:#b9c9d4;line-height:1.35;margin:0}.home-activity-card .home-actions{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0}.home-activity-card .home-actions>button.primary{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:44px;font-size:14px;padding:8px 12px}.home-activity-card .home-actions>button.secondary{min-height:40px;font-size:12px;padding:6px 9px}.home-other-song{font-size:13px;color:#a9c9df;text-decoration:none;padding:6px 2px}.home-other-song:hover{text-decoration:underline}.home-workspace :focus-visible{outline-offset:3px}.home-workspace .home-song-row{gap:8px;flex-wrap:wrap}.home-workspace .home-song-row>div:first-child{min-width:0;overflow-wrap:anywhere}.home-workspace .home-song-row .home-actions{gap:5px}.home-workspace .home-song-row .home-actions button{font-size:12px;min-height:38px;padding:6px 9px}@media(max-width:720px){.home-activities{grid-template-columns:1fr}.home-workspace{gap:10px;padding:12px}.home-activity-card .home-actions>button.primary{min-height:42px}.home-activity-heading h2{font-size:18px}.home-activity-heading p{font-size:13px}.home-activities .home-activity-card{gap:9px;padding:11px}.home-current-song{padding:10px}.home-intro-actions{margin-left:auto}.home-settings-popover{right:0;width:min(310px,calc(100vw - 32px));box-sizing:border-box}.home-intro h1{font-size:20px}.home-workspace .home-song-row{align-items:flex-start}.home-workspace .home-song-row .home-actions{width:100%}} 
</style>
