const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript');
const {createDomainLoader}=require('./load-domain.cjs');
const root=path.join(__dirname,'..');
const app=fs.readFileSync(path.join(root,'src/App.vue'),'utf8');
const script=app.match(/<script setup lang="ts">([\s\S]*?)<\/script>/)?.[1];
assert.ok(script,'App.vue script is available');
const ast=ts.createSourceFile('App.ts',script,ts.ScriptTarget.ES2022,true,ts.ScriptKind.TS);

// Run the actual editor event handlers and session state. Simulate only the
// browser/audio boundaries; timing, tap handling and violin classification use
// their production modules so these checks cover the integration as well.
const functions=['stopPlayback','startCaptureTransport','chainedStudioTakes','currentStudioKey','captureStudioWindow','armStudioCapture','draftStudioNotes','finalizeStudioCapture',
 'prepareInstrumentCapture','updateInstrumentCaptureDraft','recordInstrumentCapture','reprocessInstrumentTiming',
 'captureGrid','captureElapsedBeats','capturedMelodyForBar','ensureCaptureKeySynth',
 'heldCaptureKeysHasPitch','updateCaptureHeldDisplay','releaseCaptureSynthPitch','monitorCapturePitch','releaseCaptureMonitorPitch',
 'captureKeyEventBeat','startCaptureKeyAudio','capturePianoKey','captureBandoneonWrittenPitch','captureBandoneonDown','releaseCapturePianoKey','capturePianoKeyClick','captureTap',
 'captureViolinFingerDown','captureViolinFingerMove','captureStringScorePitch','captureStringHeld','takePedalSpans','auditionDraft','playDraftMeasure','playDraftAll',
 'editorAuditionCurrent','stopGuitarNoteAudition','auditionEvent','clearCaptureAudition','scheduleCaptureAudition'];
const states=['capturePlaying','captureRecording','captureLoopEnabled','rhythmCaptureTaps','melodyCaptureTaps','captureTaps',
 'captureFrom','captureTo','captureLatency','captureMetronome','captureCountIn','captureCountingIn',
 'captureSpeed','captureTranspose','captureQuantize','captureDurationQuantize','captureTakeMode','studioDraftTakes','studioSelected','studioSerial','studioStored','studioSelectedTake','studioPass','studioTransportPass','studioPunch','studioPunchStart','studioPunchEnd','studioMuteBacking','studioPassEvents',
 'instrumentCaptureEvents','instrumentCaptureBase','instrumentCaptureSession','instrumentCaptureRangeMatches',
 'heldCaptureKeys','captureMonitorPitches','captureMonitorStarts','CAPTURE_MONITOR_TAP_SECONDS','captureModeledVoices','captureHeldDisplay','captureHeldButtons','captureBellowsDirection','captureViolinMode','captureViolinTraces','captureLastExpression',
 'capturePlayBar','capturePlayBeat','captureFeedback','capturePitch','captureSelectedString','captureEditedRhythms',
 'captureSession','compasCaptureQueue','captureKeySynth','captureClickSynth','rhythmAuditionPlaying','captureKind','captureFirst','captureLast',
 'captureBarNumbers','capturePianoPart','midiPedalEvents','captureIsGuitar','recordGuitarCompas','captureInputSource','microphoneHeadphones','microphoneBacking','microphoneMetronome','microphoneBeatTick','midiCapturePattern','midiCaptureStrength',
 'auditionEnabled','noteSelectionAudition','guitarNoteAudition','captureAuditioning','captureAuditionTimers','microphoneStarting'];
const extracted=[],found=new Set();
for(const statement of ast.statements){
 if(ts.isFunctionDeclaration(statement)&&functions.includes(statement.name?.text)){
  extracted.push(statement.getText(ast));found.add(statement.name.text);
 }else if(ts.isVariableStatement(statement)){
  const kind=statement.declarationList.flags&ts.NodeFlags.Const?'const':'let';
  for(const declaration of statement.declarationList.declarations){
   if(ts.isIdentifier(declaration.name)&&states.includes(declaration.name.text)){
    extracted.push(`${kind} ${declaration.getText(ast)};`);found.add(declaration.name.text);
   }
  }
 }
}
for(const name of [...functions,...states])assert.ok(found.has(name),'Extract production declaration '+name);
const code=ts.transpileModule(extracted.join('\n')+`\nmodule.exports={${functions.join(',')},state:()=>({${states.join(',')}})};`,
 {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const load=createDomainLoader();
const {quantizeInstrumentCapture}=load('src/instrumentCaptureTiming.ts');
const {isPlayableKeyActivation}=load('src/playableKeyActivation.ts');
const {capturedPedalSpans,assignCapturedPedal}=load('src/midiCapture.ts');
const {planRecordedGuitarCompas}=load('src/guitarCompasCapture.ts');
const {recordedPerformanceFields}=load('src/recordInstrumentEvents.ts');
const {validBellowsPressureCurve}=load('src/bellowsPressureCurve.ts');
const {classifyViolinCapture}=load('src/violinCapture.ts');
const {isGuitarInstrument}=load('src/guitarFretboard.ts');
const {capturePosition,addCapturedTap,melodyFromTaps}=load('src/tapCapture.ts');
const {demoProject,measureArticulation,chordAt,chordTones,midiName,projectInstruments,instrumentFamily}=load('src/music.ts');
const {playbackNotesInRange,pianoPedalWindows,pianoPlaybackNotes}=load('src/arrangementPlayback.ts');
const {measureLoopEvents}=load('src/measureLoop.ts');
const ref=value=>({value});
const computed=definition=>({get value(){return typeof definition==='function'?definition():definition.get();},
 set value(value){assert.equal(typeof definition.set,'function');definition.set(value);}});
const plain=value=>JSON.parse(JSON.stringify(value));
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,`${actual} should equal ${expected}`);
async function settle(){for(let turn=0;turn<6;turn++)await Promise.resolve();}

function harness(){
 const transport={seconds:0,position:0,PPQ:192,bpm:{value:120,setValueAtTime(v){this.value=v;}},
  getTicksAtTime(at){return (this.seconds+at-tone.immediate())*this.bpm.value*this.PPQ/60;},
  schedule(callback,at){this.repeats.push({callback,at});},repeats:[],once:[],starts:0,stops:0,
  stop(){this.stops++;},cancel(){this.repeats=[];this.once=[];},start(){this.starts++;},
  scheduleRepeat(callback,interval,at){this.repeats.push({callback,interval,at});},
  scheduleOnce(callback,at){this.once.push({callback,at:typeof at==='string'?Number(at.slice(0,-1))/this.PPQ*60/this.bpm.value:at});}};
 class Synth{
  constructor(){this.volume={value:0};this.calls=[];this.attacks=[];this.releases=[];this.allReleases=0;}
  toDestination(){return this;}
  triggerAttack(pitch){this.attacks.push(pitch);}
  triggerRelease(pitch){this.releases.push(pitch);}
  triggerAttackRelease(pitch,duration,time,velocity){this.calls.push({pitch,duration,time,velocity});}
  releaseAll(){this.allReleases++;}
 }
 let audioTime=99.9,timerId=0;
 const queueTimers=new Map();
 const queueLoad=createDomainLoader({globals:{
  setTimeout:job=>{const id=++timerId;queueTimers.set(id,job);return id;},
  clearTimeout:id=>queueTimers.delete(id),
 }});
 const createGuitarCompasCaptureQueue=queueLoad('src/guitarCompasCapture.ts').createGuitarCompasCaptureQueue;
 const tone={Synth,PolySynth:Synth,getTransport:()=>transport,getContext:()=>({state:'running',rawContext:{}}),now:()=>100,immediate:()=>audioTime,
  getDraw:()=>({schedule:callback=>callback()}),Frequency:pitch=>({toFrequency:()=>pitch})};
 const project=demoProject();project.bpm=120;project.beats=4;project.bars=project.bars.slice(0,4);
 const reeds=[],attacks=[],backing=[],banks=[],midiNotes=[],pedals=[],timers=[];
 const ctx={...load('src/recordingStudio.ts'),...load('src/pitchPostprocess.ts'),...load('src/tempoExpressions.ts'),beatOffsetTicks:(beat,PPQ)=>Math.round(beat*PPQ)+'i',pitchProcessing:ref({onsetGridBeats:.25,durationGridBeats:.25}),console,module:{exports:{}},ref,shallowRef:ref,computed,project:ref(project),reeds,attacks,backing,banks,midiNotes,pedals,
  homeOpen:ref(false),performanceMode:ref(false),captureShowsKeys:ref(false),captureIsBowedStrings:ref(false),expressiveRecordFamily:ref(undefined),planRecordedGuitarCompas,createGuitarCompasCaptureQueue,isPlayableKeyActivation,
  prepareSamples:async parts=>banks.push([...parts]),
  triggerInstrument(inst,pitch,duration,time,velocity){attacks.push({inst,pitch,duration,time,velocity});},
  renderArrangementNote(inst,note,event,duration,time,gain){
   const voice={inst,note,event,duration,time,gain,stopped:false,stop(){this.stopped=true;}};
   backing.push(voice);
   return voice;
  },
  performance:{now:()=>10_000},focusInstrumentAudible:()=>true,projectInstruments,instrumentFamily,setTimeout:(job,ms)=>timers.push({job,ms}),clearTimeout:id=>{if(timers[id-1])timers[id-1].cancelled=true;},playbackNotesInRange,pianoPedalWindows,pianoPlaybackNotes,capturedPedalSpans,assignCapturedPedal,
  midiEnabled:false,midiPianoAvailable:inst=>ctx.midiEnabled&&inst.startsWith('Piano'),
  midiTransportDelay:time=>time-100,
  sendMidiPedal:(duration,delay)=>pedals.push({duration,delay}),
  sendMidiNote:(pitch,velocity,duration,delay)=>{midiNotes.push({pitch,velocity,duration,delay});return true;},
  usesModeledAudio:load('src/voiceGuideAudio.ts').usesModeledAudio,
  isGuitarPart:load('src/guitarPlayback.ts').isGuitarPart,guitarSampleLocation:load('src/guitarPlayback.ts').guitarSampleLocation,
  renderModeledPart(inst,event,time,staff,_destination,held,direction){const reed={inst,event,time,staff,held,direction,released:false,release(at){this.released=true;this.releaseAt=at;}};reeds.push(reed);return reed;},
  active:ref('notes'),noteInst:ref('Piano'),noteLoopFrom:ref(1),noteLoopTo:ref(1),
  plannedPhrasesByMeasure:ref({}),score:ref({Piano:[],'Violin I':[]}),INSTRUMENTS:['Piano','Violin I'],Tone:tone,
  startAudioFromGesture:async()=>tone,stopMicrophoneCapture(){},playExpressiveEvent(){},
  recordedPerformanceFields,validBellowsPressureCurve,quantizeInstrumentCapture,classifyViolinCapture,capturePosition,addCapturedTap,melodyFromTaps,
  measureArticulation,measureLoopEvents,chordAt,chordTones,midiName,isGuitarInstrument,
  auditionPitch:async()=>{},clearInterval(){},performanceTicker:null,noteLoopSession:0,rhythmLoopSession:0,
  synth:null,loopSynth:null,rhythmLoopSynth:null,instrumentSynths:new Map(),samplePlayers:new Map(),
  hit:null,document:{elementFromPoint:()=>({closest:()=>ctx.hit})}};
 for(const [name,value] of Object.entries({playing:false,playbackOrigin:null,audioStatus:'',performancePlaybackError:'',noteLoopPlaying:false,
  noteLoopBeat:-1,rhythmLoopPlaying:false,rhythmLoopBeat:-1}))ctx[name]=ref(value);
 vm.runInNewContext(code,ctx,{filename:'App.instrument-recording-test.js'});
 const api=ctx.module.exports,state=api.state;
 state().captureQuantize.value='0.25';state().captureDurationQuantize.value='auto';
 function beat(value){
  const s=state(),lead=s.captureRecording.value&&s.captureCountIn.value?ctx.project.value.beats:0;
  transport.seconds=(value+lead)*60/(ctx.project.value.bpm*s.captureSpeed.value)+s.captureLatency.value/1000;
 }
 const event=(id,type='pointerdown',extra={})=>({pointerId:id,button:0,type,clientX:10,clientY:0,timeStamp:0,
  currentTarget:{setPointerCapture(){}},...extra});
 function down(id,pitch,at){beat(at);api.capturePianoKey(event(id),pitch);}
 function up(id,at,type='pointerup',extra={}){beat(at);api.releaseCapturePianoKey(event(id,type,extra));}
 function move(id,pitch,stringMidi,at,timeStamp,x){
  beat(at);ctx.hit={dataset:{pitch:String(pitch),stringMidi:String(stringMidi)},disabled:false};
  api.captureViolinFingerMove(event(id,'pointermove',{timeStamp,clientX:x}));
 }
 function notes(){return plain(state().melodyCaptureTaps.value);}
 function setAudioTime(time,run=false){
  audioTime=time;
  if(run){const due=[...queueTimers.values()];queueTimers.clear();for(const job of due)job();}
 }
 return {api,state,ctx,transport,tone,beat,event,down,up,move,notes,timers,setAudioTime};
}

(async()=>{
 let count=0;
 async function check(name,run){await run();count++;console.log('PASS '+name);}
 await check('first Piano tap plays after audio unlock, even if the finger is gone',async()=>{
  const h=harness();h.ctx.Tone=undefined;
  let unlock;h.ctx.startAudioFromGesture=()=>new Promise(resolve=>{unlock=resolve;});
  h.down(1,60,0);h.up(1,0);
  assert.equal(h.state().captureKeySynth,null);
  unlock(h.tone);await settle();
  const synth=h.state().captureKeySynth;
  assert.deepEqual(synth.attacks,[60]);assert.deepEqual(synth.releases,[]);
  assert.equal(h.timers.length,1);assert.equal(h.timers[0].ms,85);
  h.timers[0].job();assert.deepEqual(synth.releases,[60]);
 });
 await check('touch release retries audio unlock and pending callbacks play the note once',async()=>{
  const h=harness();h.ctx.noteInst.value='Bandoneon I';h.ctx.Tone=undefined;
  const starts=[];h.ctx.startAudioFromGesture=()=>new Promise(resolve=>starts.push(resolve));
  h.api.capturePianoKey(h.event(1,'pointerdown',{pointerType:'touch'}),40);
  h.up(1,0,'pointerup',{pointerType:'touch'});
  assert.equal(starts.length,2);
  starts[1](h.tone);starts[0](h.tone);await settle();
  assert.equal(h.ctx.reeds.length,1);
  assert.equal(h.ctx.reeds[0].held,false);
 });
 await check('a quick tap stays audible but does not rewrite raw timing',async()=>{
  const h=harness();
  await h.api.startCaptureTransport(true);
  h.down(1,60,.5);h.up(1,.5);
  assert.equal(h.state().instrumentCaptureEvents.value[0].durationBeats,undefined);
  assert.equal(h.notes()[0].pitch,60);
  assert.ok(h.notes()[0].duration>0);
  const synth=h.state().captureKeySynth;
  assert.equal(synth.attacks.length,1); assert.equal(synth.releases.length,0);
  assert.equal(h.timers.length,1);
  h.api.stopPlayback();
  h.timers[0].job();
  assert.equal(synth.releases.length,0,'old delayed release must not hit a new take');
 });
 await check('two contacts keep a shared recorded onset even when the first delays the second',async()=>{
  const h=harness();
  h.state().captureQuantize.value='0';
  await h.api.startCaptureTransport(true);
  h.beat(.8);
  h.api.capturePianoKey(h.event(1,'pointerdown',{pointerType:'touch',timeStamp:10000}),60);
  h.ctx.performance.now=()=>10040;h.beat(.88);
  h.api.capturePianoKey(h.event(2,'pointerdown',{pointerType:'touch',timeStamp:10000}),64);
  h.up(1,1.1);h.up(2,1.2);
  const [first,second]=h.state().instrumentCaptureEvents.value;
  assert.ok(Math.abs(first.startBeat-second.startBeat)<1e-8);
 });
 await check('Bandoneon cold and warm taps sound, but a cancelled cold tap stays silent',async()=>{
  const h=harness();h.ctx.noteInst.value='Bandoneon I';h.ctx.Tone=undefined;
  let unlock;h.ctx.startAudioFromGesture=()=>new Promise(resolve=>{unlock=resolve;});
  h.down(1,40,0);h.up(1,0,'pointercancel');unlock(h.tone);await settle();
  assert.equal(h.ctx.reeds.length,0);
  h.ctx.Tone=undefined;
  h.down(2,39,0);h.up(2,0);unlock(h.tone);await settle();
  assert.equal(h.ctx.reeds[0].held,false);assert.equal(h.ctx.reeds[0].event.durationSeconds,.085);
  h.down(3,40,0);h.up(3,0);
  assert.equal(h.ctx.reeds[1].held,true);
  assert.ok(Math.abs(h.ctx.reeds[1].releaseAt-100.085)<1e-8);
 });
 await check('Physical buttons record the written pitch and chosen hand while monitoring concert pitch and direction',async()=>{
  const h=harness();
  h.ctx.noteInst.value='Bandoneon I';h.ctx.project.value.transposeSemitones=2;
  await h.api.startCaptureTransport(true);
  h.state().captureBellowsDirection.value='push';
  h.beat(.2);
  h.api.captureBandoneonDown(h.event(17),{id:'left:demo',hand:'left',pull:40,push:41});
  await settle();
  assert.deepEqual(plain(h.state().captureHeldButtons.value),['left:demo']);
  assert.equal(h.ctx.reeds.at(-1).event.pitch,41);
  assert.equal(h.ctx.reeds.at(-1).staff,2);
  assert.equal(h.ctx.reeds.at(-1).direction,'push');
  h.up(17,.55);
  assert.deepEqual(h.notes().map(n=>[n.pitch,n.staffOverride]),[[39,2]]);
  assert.deepEqual(plain(h.state().captureHeldButtons.value),[]);
 });
 await check('Bandoneon keyboard monitoring owns a held reed voice until the last touch releases',async()=>{
  const h=harness();h.ctx.noteInst.value='Bandoneon I';
  h.down(1,38,0);await settle();h.down(2,38,0);await settle();
  assert.equal(h.ctx.reeds.length,1);assert.equal(h.ctx.reeds[0].held,true);
  assert.equal(h.ctx.reeds[0].event.pitch,38);
  h.up(1,1);assert.equal(h.ctx.reeds[0].released,false);
  h.up(2,2);assert.equal(h.ctx.reeds[0].released,true);
 });
 await check('Voice uses the modeled held guide for capture monitoring',async()=>{
  const h=harness();h.ctx.noteInst.value='Voice II';
  h.down(1,62,0);await settle();
  assert.equal(h.ctx.reeds[0].inst,'Voice II');assert.equal(h.ctx.reeds[0].held,true);
  h.up(1,1);assert.equal(h.ctx.reeds[0].released,true);
 });
 await check('held keyboard notes use independent onset and duration grids',async()=>{
  const h=harness();h.state().captureQuantize.value='0.5';h.state().captureDurationQuantize.value='0.25';
  await h.api.startCaptureTransport(true);h.down(1,60,1.14);h.up(1,1.81);
  assert.deepEqual(h.notes(),[{bar:0,beat:1,pitch:60,duration:0.75}]);
  h.api.stopPlayback();h.state().captureQuantize.value='0.25';h.api.reprocessInstrumentTiming();
  assert.deepEqual(h.notes(),[{bar:0,beat:1.25,pitch:60,duration:0.75}]);
  h.state().captureDurationQuantize.value='0.5';h.api.reprocessInstrumentTiming();
  assert.deepEqual(h.notes(),[{bar:0,beat:1.25,pitch:60,duration:0.5}]);
 });
 await check('coarse timing can be restored from original attacks without changing the score',async()=>{
  const h=harness(),originalProject=plain(h.ctx.project.value),originalScore=plain(h.ctx.score.value);
  h.state().captureQuantize.value='1';h.state().captureDurationQuantize.value='1';
  await h.api.startCaptureTransport(true);h.down(1,60,1.14);h.up(1,1.81);h.api.stopPlayback();
  assert.deepEqual(h.notes(),[{bar:0,beat:1,pitch:60,duration:1}]);
  const source=plain(h.state().instrumentCaptureEvents.value);
  h.api.reprocessInstrumentTiming(true);
  assert.deepEqual(h.notes(),[{bar:0,beat:1.14,pitch:60,duration:0.67}]);
  assert.deepEqual(plain(h.state().instrumentCaptureEvents.value),source);
  assert.deepEqual(plain(h.ctx.project.value),originalProject);assert.deepEqual(plain(h.ctx.score.value),originalScore);
 });
 await check('piano chords retain independent overlapping note lengths',async()=>{
  const h=harness();await h.api.startCaptureTransport(true);
  h.down(1,60,0.97);h.down(2,64,1.02);h.down(3,67,1.04);
  h.up(2,1.51);h.up(3,2.06);h.up(1,2.49);
  assert.deepEqual(h.notes(),[{bar:0,beat:1,pitch:60,duration:1.5},
   {bar:0,beat:1,pitch:64,duration:0.5},{bar:0,beat:1,pitch:67,duration:1}]);
  assert.equal(h.state().instrumentCaptureEvents.value.length,3);
 });
 await check('count-in is excluded and speed plus latency are expressed in written beats',async()=>{
  const h=harness();h.state().captureQuantize.value='0';h.state().captureDurationQuantize.value='0';
  h.state().captureSpeed.value=0.5;h.state().captureLatency.value=120;
  await h.api.startCaptureTransport(true);
  h.transport.seconds=3.9;h.api.capturePianoKey(h.event(1),60);
  assert.equal(h.state().heldCaptureKeys.size,0);assert.equal(h.state().instrumentCaptureEvents.value.length,0);
  h.transport.seconds=4.72;h.api.capturePianoKey(h.event(1),60);
  h.transport.seconds=5.39;h.api.releaseCapturePianoKey(h.event(1,'pointerup'));
  assert.deepEqual(h.notes(),[{bar:0,beat:0.6,pitch:60,duration:0.67}]);
 });
 await check('pointer cancellation discards a note and duplicate releases do not add notes',async()=>{
  const h=harness();await h.api.startCaptureTransport(true);
  h.down(1,60,0.5);h.up(1,1,'pointercancel');h.up(1,1.1,'lostpointercapture');
  assert.equal(h.state().instrumentCaptureEvents.value.length,0);assert.deepEqual(h.notes(),[]);
  h.down(2,64,1.25);h.up(2,1.75);h.up(2,1.8,'lostpointercapture');
  assert.equal(h.state().instrumentCaptureEvents.value.length,1);
  assert.deepEqual(h.notes(),[{bar:0,beat:1.25,pitch:64,duration:0.5}]);
 });
 await check('manual Stop finalizes active held notes before resetting the transport',async()=>{
  const h=harness();h.state().captureQuantize.value='0';h.state().captureDurationQuantize.value='0';
  await h.api.startCaptureTransport(true);h.down(1,60,0.36);h.beat(1.23);h.api.stopPlayback();
  assert.deepEqual(h.notes(),[{bar:0,beat:0.36,pitch:60,duration:0.87}]);
  assert.equal(h.state().captureRecording.value,false);assert.equal(h.state().capturePlaying.value,false);
  assert.equal(h.state().heldCaptureKeys.size,0);h.api.stopPlayback();
  assert.equal(h.state().instrumentCaptureEvents.value.length,1);
 });
 await check('one-shot transport end clips late held notes without wrapping to the first measure',async()=>{
  const h=harness();h.ctx.noteLoopTo.value=2;await h.api.startCaptureTransport(true);
  h.down(1,60,7.97);
  const end=h.transport.once[0];assert.ok(end,'One-shot end is scheduled');
  h.transport.seconds=end.at;end.callback(end.at);
  assert.deepEqual(h.notes(),[{bar:1,beat:3.75,pitch:60,duration:0.25}]);
  assert.equal(h.state().captureRecording.value,false);assert.equal(h.state().heldCaptureKeys.size,0);
 });
 await check('loop passes are separate named takes even when an older held note is released late',async()=>{
  const h=harness();h.state().captureLoopEnabled.value=true;await h.api.startCaptureTransport(true);
  h.down(1,60,0.1);h.up(1,0.6);h.down(2,64,3.5);
  h.down(3,67,4.2);h.up(3,4.7);h.up(2,4.9);
  assert.deepEqual(h.notes(),[{bar:0,beat:0.25,pitch:67,duration:0.5}]);
  h.api.stopPlayback();
  const takes=plain(h.state().studioDraftTakes.value);
  assert.deepEqual(takes.map(t=>[t.pass,t.events.map(n=>n.pitch)]),[[0,[60,64]],[1,[67]]]);
  near(takes[0].events[1].durationBeats,.5);
 });
 await check('overdub does not mix alternate passes into one take; raw review remains reversible',async()=>{
  const h=harness();h.state().captureLoopEnabled.value=true;h.state().captureTakeMode.value='overdub';
  await h.api.startCaptureTransport(true);h.down(1,60,0.36);h.up(1,1.03);h.down(2,64,4.6);h.up(2,5.2);
  assert.deepEqual(h.notes(),[{bar:0,beat:0.5,pitch:64,duration:0.5}]);
  h.api.stopPlayback();h.api.reprocessInstrumentTiming(true);
  assert.deepEqual(h.notes(),[{bar:0,beat:0.6,pitch:64,duration:0.6}]);
  assert.equal(h.state().studioDraftTakes.value.length,2);
 });
 await check('string slides keep ending pitch and string identity while crossing a bar',async()=>{
  const h=harness();h.ctx.noteInst.value='Violin I';h.ctx.noteLoopTo.value=2;
  h.state().captureQuantize.value='0';h.state().captureDurationQuantize.value='0';
  await h.api.startCaptureTransport(true);h.beat(3.7);
  h.api.captureViolinFingerDown(h.event(1,'pointerdown',{clientX:40,timeStamp:0}),69,69);
  h.move(1,71,69,3.9,80,55);h.move(1,72,69,4.1,160,70);h.move(1,74,69,4.3,240,86);
  h.up(1,4.6,'pointerup',{clientX:86,timeStamp:320});
  assert.deepEqual(h.notes(),[{bar:0,beat:3.7,pitch:74,duration:0.3,stringMidi:69,approachSlideFrom:69},
   {bar:1,beat:0,pitch:74,duration:0.6,stringMidi:69}]);
  h.api.stopPlayback();h.state().captureQuantize.value='0.5';h.api.reprocessInstrumentTiming();
  assert.equal(h.notes()[0].pitch,74);assert.equal(h.notes()[0].approachSlideFrom,69);
  assert.ok(h.notes().every(n=>n.stringMidi===69));
 });
 await check('guitar fret presses highlight the actual string and preserve distinct raw unison events',async()=>{
  const h=harness();h.ctx.noteInst.value='Guitar I';h.ctx.project.value.transposeSemitones=1;
  await h.api.startCaptureTransport(true);h.beat(0.5);
  const high=h.api.captureStringScorePitch(64,0),fretted=h.api.captureStringScorePitch(59,5);
  assert.equal(high,63);assert.equal(high,fretted);
  h.api.captureViolinFingerDown(h.event(11),high,64);
  assert.equal(h.api.captureStringHeld(64,0),true);
  assert.equal(h.api.captureStringHeld(59,5),false);
  h.api.captureViolinFingerDown(h.event(12),fretted,59);
  assert.equal(h.api.captureStringHeld(64,0),true);
  assert.equal(h.api.captureStringHeld(59,5),true);
  h.up(11,0.75);assert.equal(h.api.captureStringHeld(64,0),false);
  assert.equal(h.api.captureStringHeld(59,5),true);
  h.up(12,0.8);
  assert.deepEqual(plain(h.state().instrumentCaptureEvents.value).map(x=>[x.startBeat,x.pitch,x.stringMidi]),[[0.5,63,64],[0.5,63,59]]);
 });
 await check('raw keyboard activation keeps fractional onsets with provisional tap durations',async()=>{
  const h=harness();h.state().captureQuantize.value='0';h.state().captureDurationQuantize.value='0';
  await h.api.startCaptureTransport(true);h.beat(0.36);h.api.capturePianoKeyClick({detail:0},60);
  h.beat(0.91);h.api.captureTap(64);
  assert.deepEqual(h.notes(),[{bar:0,beat:0.36,pitch:60,duration:0.55,provisional:true},
   {bar:0,beat:0.91,pitch:64,duration:1,provisional:true}]);
  assert.equal(h.state().instrumentCaptureEvents.value[0].durationBeats,undefined);
  h.beat(1.2);h.api.capturePianoKeyClick({detail:1},67);
  h.api.capturePianoKeyClick({detail:0,pointerType:'touch'},67);
  h.api.capturePianoKeyClick({detail:0,sourceCapabilities:{firesTouchEvents:true}},67);
  assert.equal(h.state().instrumentCaptureEvents.value.length,2);
 });
 await check('keyboard-accessible string input preserves the selected string for equal pitches',async()=>{
  const h=harness();h.ctx.noteInst.value='Violin I';
  await h.api.startCaptureTransport(true);h.beat(0.5);
  h.api.capturePianoKeyClick({detail:0},69,62);
  assert.equal(h.state().captureSelectedString.value,62);
  h.beat(1.5);h.api.capturePianoKeyClick({detail:0},69,69);
  assert.equal(h.state().captureSelectedString.value,69);
  assert.deepEqual(h.notes().map(n=>[n.pitch,n.stringMidi]),[[69,62],[69,69]]);
 });
 await check('recording settings cannot reprocess another range, instrument, or active take',async()=>{
  const h=harness();await h.api.startCaptureTransport(true);h.down(1,60,0.36);h.up(1,0.91);
  const recorded=h.notes();h.api.reprocessInstrumentTiming(true);assert.deepEqual(h.notes(),recorded);
  assert.equal(h.state().captureQuantize.value,'0.25');h.api.stopPlayback();
  h.ctx.noteLoopTo.value=2;h.api.reprocessInstrumentTiming(true);assert.deepEqual(h.notes(),recorded);
  h.ctx.noteLoopTo.value=1;h.ctx.noteInst.value='Violin I';h.api.reprocessInstrumentTiming(true);
  assert.deepEqual(h.notes(),recorded);h.ctx.noteInst.value='Piano';h.api.reprocessInstrumentTiming(true);
  assert.deepEqual(h.notes(),[{bar:0,beat:0.36,pitch:60,duration:0.55}]);
 });
 await check('input monitoring transposes playback without changing captured score pitches',async()=>{
  const h=harness();h.ctx.project.value.transposeSemitones=2;h.state().captureTranspose.value=12;
  await h.api.startCaptureTransport(true);h.down(1,60,1);await settle();h.up(1,1.5);
  assert.equal(h.state().captureKeySynth.attacks[0],62);assert.equal(h.notes()[0].pitch,60);
 });
 await check('draft audition keeps opening rests, chords and silent measures at their recorded positions',async()=>{
  const h=harness();h.ctx.noteLoopFrom.value=2;h.ctx.noteLoopTo.value=4;
  h.state().melodyCaptureTaps.value=[{bar:1,beat:0.5,pitch:60,duration:0.25},
   {bar:1,beat:0.5,pitch:64,duration:1},{bar:3,beat:1.25,pitch:67,duration:0.5}];
  function runAuditionTimers(){
   for(const event of h.timers.splice(0).sort((a,b)=>a.ms-b.ms)){
    if(!event.cancelled){h.setAudioTime(100+event.ms/1000);event.job();}
   }
  }
  h.api.playDraftAll();await settle();runAuditionTimers();
  const calls=h.ctx.attacks;assert.equal(calls.length,3);
  near(calls[0].time,100.05+0.5*0.5);near(calls[1].time,calls[0].time);
  near(calls[2].time,100.05+9.25*0.5);
  near(calls[0].duration,0.25*0.5*0.9);near(calls[1].duration,1*0.5*0.9);
  h.ctx.attacks.length=0;h.api.playDraftMeasure(3);await settle();runAuditionTimers();
  near(h.ctx.attacks[0].time,100.05+1.25*0.5);
 });
 await check('capture accompaniment uses the current roster and schedules hardware pedal at recording speed',async()=>{
  const h=harness();h.state().captureCountIn.value=false;h.state().captureSpeed.value=.5;h.ctx.midiEnabled=true;
  h.ctx.project.value.instruments=['Piano II'];
  h.ctx.score.value={
   'Piano II':[{pitch:60,start:.5,duration:.5,gate:1,pianoPedalBeats:1.25}],
   'Violin I':[{pitch:72,start:0,duration:.5,gate:1}],
  };
  await h.api.startCaptureTransport(true);
  assert.deepEqual(h.ctx.banks,[['Piano II']]);
  h.transport.repeats[0].callback(100);
  assert.equal(h.ctx.backing.length,1);
  assert.equal(h.ctx.backing[0].inst,'Piano II');
  near(h.ctx.backing[0].time,100.5);
  near(h.ctx.backing[0].duration,.5); // the MIDI pedal, not an inflated key duration, sustains the note
  assert.deepEqual(h.ctx.pedals,[{duration:1.25,delay:.5}]);
 });
 await check('record transport schedules stepped tempo on the same ticks every pass and stretches backing',async()=>{
  const h=harness();
  const p=h.ctx.project.value;
  p.tempoExpressions={ritardandos:[{startMeasure:0,endMeasure:1,toPercent:50}],fermatas:[],aTempoMeasures:[]};
  h.ctx.noteLoopTo.value=2;h.state().captureCountIn.value=false;h.state().captureLoopEnabled.value=true;
  h.ctx.score.value.Piano=[{pitch:60,start:3,duration:1}];
  await h.api.startCaptureTransport(true);
  const marks=h.transport.repeats.filter(j=>j.interval==='1536i');
  assert.equal(marks[0].at,'0i');assert.ok(marks.length>3);
  marks.at(-1).callback(103);
  assert.ok(h.transport.bpm.value<p.bpm);
  h.transport.repeats.find(j=>j.interval==='1m').callback(100);
  assert.ok(h.ctx.backing[0].duration>.5);
 });
 await check('silent microphone capture does not fetch accompaniment or play a count-in chord or metronome',async()=>{
  const h=harness();h.state().captureInputSource.value='microphone';h.ctx.score.value.Piano=[{pitch:60,start:0,duration:1}];
  await h.api.startCaptureTransport(true);
  assert.deepEqual(h.ctx.banks,[]);
  h.transport.repeats[0].callback(100);
  assert.deepEqual(h.ctx.backing,[]);
  h.transport.repeats.find(item=>item.interval==='4n').callback(100);
  assert.deepEqual(h.ctx.attacks,[]);
  assert.deepEqual(h.state().captureClickSynth.calls,[]);
  assert.equal(h.state().microphoneBeatTick.value.phase,'count-in');
 });
 await check('Stop take audition cancels upcoming attacks',async()=>{
  const h=harness();
  await h.api.auditionDraft([{pitch:60,beat:0,startBeat:2,duration:1}],0);
  assert.equal(h.state().captureAuditioning.value,true);
  h.api.stopPlayback();
  assert.equal(h.state().captureAuditioning.value,false);
  assert.ok(h.timers.every(event=>event.cancelled));
  h.timers.forEach(event=>event.job());
  assert.deepEqual(h.ctx.attacks,[]);
 });
 await check('scored Piano hardware auditions include glissando attacks and pedal without unlocking or loading Web Audio',()=>{
  const h=harness();h.ctx.midiEnabled=true;h.ctx.startAudioFromGesture=async()=>{assert.fail('MIDI-only audition should not unlock samples');};
  h.api.auditionEvent({pitch:60,start:.5,duration:1,gate:1,pianoGlissando:{interval:4,beats:1,keys:'white'},pianoPedalBeats:1.5});
  assert.deepEqual(h.ctx.midiNotes.map(n=>n.pitch),[60,62,64]);
  assert.deepEqual(h.ctx.midiNotes.map(n=>n.delay),[0,.25,.5]);
  assert.deepEqual(h.ctx.pedals,[{duration:.75,delay:0}]);
  assert.deepEqual(h.ctx.banks,[]);
 });
 await check('Rapid Guitar note auditions cancel the previous pluck without mutating the score',async()=>{
  const h=harness();h.ctx.noteInst.value='Guitar';
  const first={pitch:64,start:.5,duration:1,guitarTechnique:'let-ring'};
  const next={pitch:66,start:1.5,duration:.5,guitarTechnique:'damp'};
  h.api.auditionEvent(first);await settle();
  assert.equal(h.ctx.backing.length,1);assert.equal(h.ctx.backing[0].event.guitarTechnique,'let-ring');
  h.api.auditionEvent(next);await settle();
  assert.equal(h.ctx.backing.length,2);assert.equal(h.ctx.backing[0].stopped,true);
  assert.equal(h.ctx.backing[1].event.guitarTechnique,'damp');assert.equal(first.duration,1);
 });
 await check('Stop invalidates a scheduled draft audition still waiting for its samples',async()=>{
  const h=harness();let ready;
  h.ctx.prepareSamples=()=>new Promise(resolve=>{ready=resolve;});
  const draft=h.api.auditionDraft([{pitch:60,beat:0,duration:1}]);await settle();
  assert.equal(typeof ready,'function');
  h.api.stopPlayback();ready();await draft;
  assert.deepEqual(h.ctx.attacks,[]);
 });
 await check('assisted guitar compás records only attacks that reach the transport, then discards stale callbacks after Stop',async()=>{
  const h=harness();
  h.ctx.noteInst.value='Guitar I';
  h.ctx.expressiveRecordFamily.value='Guitar';
  h.ctx.project.value.instruments=['Guitar I'];
  h.ctx.project.value.bars[0].chord='Dm,G7/B';
  h.state().recordGuitarCompas.value='marcato-four';
  h.state().captureCountIn.value=true;
  h.tone.getDraw=()=>({schedule(){throw Error('compás must not write through Draw');}});
  await h.api.startCaptureTransport(true);
  const bar=h.transport.repeats.find(x=>x.interval==='1m');
  assert.equal(bar.at,'1m');
  bar.callback(100);
  const scheduled=h.ctx.reeds.map(n=>n.time);
  assert.ok(scheduled.length>3);
  h.setAudioTime(scheduled[0]-.005,true);
  assert.equal(h.state().instrumentCaptureEvents.value.length,0);
  // More than Tone.Draw's 250 ms deadline: all due attacks survive.
  h.setAudioTime(100.3,true);
  const n=h.state().instrumentCaptureEvents.value.length;
  assert.equal(n,scheduled.filter(at=>at<=100.3).length);
  const cutoff=scheduled.find(at=>at>100.3);
  assert.ok(cutoff!==undefined);
  h.setAudioTime(cutoff+.0001);
  h.api.stopPlayback(); // drains without requiring a timer tick
  const played=scheduled.filter(at=>at<=cutoff+.0001).length;
  assert.ok(played<scheduled.length);
  const recorded=h.state().instrumentCaptureEvents.value.slice();
  assert.equal(recorded.length,played);
  assert.ok(recorded[0].startBeat<recorded[1].startBeat&&recorded.every(n=>n.stringMidi!==undefined));
  h.setAudioTime(200,true);
  bar.callback(200);
  assert.deepEqual(h.state().instrumentCaptureEvents.value,recorded);
 });
 await check('assisted compás does not save future audio on Stop and stores delayed drains in their correct loop takes',async()=>{
  for(const stopBeforeFirst of [true,false]){
   const h=harness();
   h.ctx.noteInst.value='Guitar I';
   h.ctx.expressiveRecordFamily.value='Guitar';
   h.ctx.project.value.instruments=['Guitar I'];
   h.ctx.project.value.bars[0].chord='Dm';
   h.state().recordGuitarCompas.value='marcato-four';
   h.state().captureLoopEnabled.value=true;
   await h.api.startCaptureTransport(true);
   const bar=h.transport.repeats.find(x=>x.interval==='1m');
   bar.callback(100);
   if(stopBeforeFirst){
    h.setAudioTime(h.ctx.reeds[0].time-.005);
    h.api.stopPlayback();
    assert.equal(h.state().instrumentCaptureEvents.value.length,0);
   }else{
    bar.callback(102);
    h.setAudioTime(102.3,true); // one delayed drain catches up across both passes
    const raw=h.state().instrumentCaptureEvents.value;
    assert.ok(raw.some(n=>n.startBeat<4)&&raw.some(n=>n.startBeat>=4&&n.startBeat<5));
    h.api.stopPlayback();
    assert.equal(h.state().instrumentCaptureEvents.value.length,raw.length);
    assert.deepEqual(plain(h.state().studioDraftTakes.value).map(t=>t.pass),[0,1]);
   }
  }
 });
 console.log(`${count} instrument recording integration checks passed`);
 for(const suite of ['record-focus-expressive.cjs','guitar-input-gesture.cjs']){
  require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,suite)],{stdio:'inherit'});
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
