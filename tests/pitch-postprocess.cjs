const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
let ts;try{ts=require('typescript');}catch{const cp=require('node:child_process');ts=require(path.join(cp.execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim(),'typescript'));}
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'src/pitchPostprocess.ts'),'utf8');
const output=ts.transpileModule(source,{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
assert.deepEqual((output.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error),[]);
const mod={exports:{}};vm.runInNewContext('(function(module,exports){'+output.outputText+'\n})',{})(mod,mod.exports);
const {reprocessPitchFrames,quantizeMicrophoneNotes,DEFAULT_PITCH_POSTPROCESS,correctHarmonicFrames}=mod.exports;
const settings=(extra={})=>({...DEFAULT_PITCH_POSTPROCESS,...extra});
const frames=(notes,offset=0)=>notes.map((n,i)=>({timeSeconds:i*0.05,beat:offset+i*0.1,
  midi:n,frequencyHz:null,clarity:n===null?null:0.99,levelDbfs:n===null?-88:-42}));
let count=0;function test(label,fn){fn();count++;console.log('PASS '+label);}
test('count-in tones are excluded and an intentional upbeat rest is retained',()=>{
 const input=[...frames([68,68,72,72],-3.5),...frames([47.49,47.55,47.65,47.6,47.52],3).map(f=>({...f,timeSeconds:f.timeSeconds+2}))];
 const notes=reprocessPitchFrames(input,settings(),0,8);
 assert.equal(notes.length,1);assert.equal(notes[0].startBeat,3);assert.equal(notes[0].pitch,48);
});
test('slightly flat C3 with small oscillations is one note, not B2/C3 fragments',()=>{
 const x=[47.52,47.66,47.55,47.7,47.48,47.61,47.58,47.73,47.56,47.62];
 const notes=reprocessPitchFrames(frames(x),settings(),0,4);
 assert.equal(notes.length,1);assert.equal(notes[0].pitch,48);
 assert.ok(notes[0].intonationCents<=-25);
});
test('pitch changes between C3, C sharp 3 and C3 are preserved',()=>{
 const notes=reprocessPitchFrames(frames([...Array(10).fill(48),...Array(10).fill(49),...Array(10).fill(48)]),settings(),0,4);
 assert.deepEqual(Array.from(notes,n=>n.pitch),[48,49,48]);
});
test('a short consonant-like break can separate two identical notes',()=>{
 const notes=reprocessPitchFrames(frames([...Array(9).fill(48),null,null,...Array(9).fill(48)]),settings(),0,4);
 assert.equal(notes.length,2);assert.deepEqual(Array.from(notes,n=>n.pitch),[48,48]);
});
test('three repeated same-pitch attacks with audible valleys are separated',()=>{
 const input=frames(Array(36).fill(69));
 for(const i of [12,24])input[i].levelDbfs=-61;
 const notes=reprocessPitchFrames(input,settings({onsetGridBeats:0,durationGridBeats:0}),0,5);
 assert.equal(notes.length,3);
 assert.deepEqual(Array.from(notes,n=>n.pitch),[69,69,69]);
});
test('three guitar-like repeated attacks survive transient octave-low pitch estimates',()=>{
 const input=frames(Array(36).fill(69));
 for(const i of [12,24]){
  input[i].midi=null;input[i].clarity=null;input[i].levelDbfs=-66;
  input[i+1].midi=57;input[i+1].levelDbfs=-48;
 }
 const notes=reprocessPitchFrames(input,settings({onsetGridBeats:0,durationGridBeats:0}),0,5);
 assert.deepEqual(Array.from(notes,n=>n.pitch),[69,69,69]);
});
test('isolated octave transient without an amplitude valley does not split a sustain',()=>{
 const input=frames(Array(36).fill(69));
 input[17].midi=57;
 const notes=reprocessPitchFrames(input,settings({onsetGridBeats:0,durationGridBeats:0}),0,5);
 assert.equal(notes.length,1);
 assert.equal(notes[0].pitch,69);
});
test('smooth dynamics on a sustained note do not create false repeats',()=>{
 const input=frames(Array(36).fill(69));
 input.forEach((f,i)=>{f.levelDbfs=-40-10*i/35;});
 assert.equal(reprocessPitchFrames(input,settings({onsetGridBeats:0,durationGridBeats:0}),0,5).length,1);
});
test('brief tracking dropouts without a clear dip can remain one note',()=>{
 const input=frames([...Array(9).fill(48),null,...Array(9).fill(48)]);
 input[9].levelDbfs=-45;
 assert.equal(reprocessPitchFrames(input,settings(),0,4).length,1);
});
test('natural 5Hz vibrato is annotated but does not create extra notes',()=>{
 const pitches=Array.from({length:32},(_,i)=>48+0.28*Math.sin(2*Math.PI*5*i*0.05));
 const on=reprocessPitchFrames(frames(pitches),settings({detectVibrato:true}),0,4);
 const off=reprocessPitchFrames(frames(pitches),settings({detectVibrato:false}),0,4);
 assert.equal(on.length,1);assert.equal(on[0].pitch,48);assert.equal(on[0].vibrato,true);
 assert.equal(off[0].vibrato,false);
});
test('steady sung notes are not flagged as vibrato',()=>{
 const notes=reprocessPitchFrames(frames(Array(28).fill(47.66)),settings({detectVibrato:true}),0,4);
 assert.equal(notes.length,1);assert.equal(notes[0].vibrato,false);
});
test('onset and duration grids are independent and raw timing can be retained',()=>{
 const x=frames(Array(7).fill(48),0.36);
 const free=reprocessPitchFrames(x,settings({onsetGridBeats:0,durationGridBeats:0}),0,4);
 const rounded=reprocessPitchFrames(x,settings({onsetGridBeats:0.5,durationGridBeats:0.25}),0,4);
 assert.equal(free[0].startBeat,0.36);assert.equal(rounded[0].startBeat,0.5);
 assert.ok(rounded[0].durationBeats%0.25===0);
 const startOnly=reprocessPitchFrames(x,settings({onsetGridBeats:0.5,durationGridBeats:0}),0,4);
 assert.equal(startOnly[0].durationBeats,free[0].durationBeats,'moving the start leaves the measured duration unchanged');
});
test('temporary recording key is removed before written pitch estimation',()=>{
 const notes=reprocessPitchFrames(frames(Array(7).fill(50.58)),settings(),3,4);
 assert.equal(notes[0].pitch,48);
});
test('silence and count-in alone do not generate notes',()=>{
 assert.equal(reprocessPitchFrames(frames([null,null,null]),settings(),0,4).length,0);
 assert.equal(reprocessPitchFrames(frames([68,68,68],-2),settings(),0,4).length,0);
});
test('zero default bias preserves sharp but correctly rounded violin notes',()=>{
 assert.equal(DEFAULT_PITCH_POSTPROCESS.pitchBiasCents,0);
 assert.equal(reprocessPitchFrames(frames(Array(7).fill(77.4)),settings(),0,4)[0].pitch,77);
});
test('articulated sixteenths in 2/4 retain repeated notes and grid durations at different speeds',()=>{
 for(const speed of [0.5,0.75,1]){
  const input=[];
  for(let i=0;i<8;i++){
   for(let j=0;j<5;j++){
    const beat=i*.25+j*.05;
    const midi=j<3?[74.35,81.2,81.2,77.4,82.15,81.25,81.25,77.4][i]:null;
    input.push({timeSeconds:beat*60/(80*speed),beat,midi,clarity:midi===null?null:.99,levelDbfs:midi===null?-85:-55});
   }
  }
  const notes=reprocessPitchFrames(input,settings(),0,2,[55,103]);
  assert.deepEqual(Array.from(notes,n=>n.pitch),[74,81,81,77,82,81,81,77]);
  assert.deepEqual(Array.from(notes,n=>n.startBeat),Array.from({length:8},(_,i)=>i*.25));
  assert.ok(notes.every(n=>n.durationBeats===.25));
 }
});
test('snapped microphone notes stay monophonic without changing raw events',()=>{
 const raw=[{pitch:62,startBeat:.14,durationBeats:.27,supportFrames:5},{pitch:70,startBeat:.21,durationBeats:.05,supportFrames:2},
  {pitch:64,startBeat:.51,durationBeats:.3},{pitch:65,startBeat:.76,durationBeats:.14}];
 const before=JSON.stringify(raw);
 const snapped=quantizeMicrophoneNotes(raw,2,.25,.5);
 assert.deepEqual(Array.from(snapped,n=>n.pitch),raw.map(n=>n.pitch));
 assert.ok(snapped.every((n,i)=>i===0||n.startBeat>=snapped[i-1].startBeat+snapped[i-1].durationBeats-1e-6));
 assert.equal(JSON.stringify(raw),before);
});
test('violin range rejects impossible low subharmonics and stale count-in frames',()=>{
 const input=frames([74,74,41,41,41,77,77,77],0);
 input.unshift({...input[0],timeSeconds:-1,beat:98});
 const notes=reprocessPitchFrames(input,settings(),0,2,[55,103]);
 assert.ok(notes.length>0&&notes.every(n=>n.pitch>=55));
});
test('harmonic correction handles octave, third and fifth harmonic errors without mutating raw frames',()=>{
 for(const ratio of [2,3,4,5,6,7,8]){
  const delta=12*Math.log2(ratio);
  const x=frames([81,81,81,81-delta,81,81,81]);
  const before=JSON.stringify(x);
  const corrected=correctHarmonicFrames(x,[55,103]);
  assert.ok(Math.abs(corrected[3].midi-81)<1e-6);
  assert.equal(JSON.stringify(x),before);
 }
});
test('supported out-of-range subharmonic at a note edge is corrected',()=>{
 const x=frames([69,69,69,69-12*Math.log2(5),69-12*Math.log2(5)]);
 const corrected=correctHarmonicFrames(x,[55,103]);
 assert.ok(Math.abs(corrected[3].midi-69)<1e-6);
});
test('real sustained octave leaps remain distinct',()=>{
 const x=frames([...Array(8).fill(69),...Array(8).fill(81)]);
 const notes=reprocessPitchFrames(x,settings(),0,4,[55,103]);
 assert.deepEqual(Array.from(notes,n=>n.pitch),[69,81]);
});
test('rhythm assistance separates a quiet on-grid reattack without modifying Raw inference',()=>{
 const input=frames(Array(18).fill(69));
 for(const i of [5,10,15])input[i].levelDbfs=-47;
 const before=JSON.stringify(input);
 const raw=settings({onsetGridBeats:0,durationGridBeats:0});
 assert.equal(reprocessPitchFrames(input,raw,0,2).length,1);
 const assisted=reprocessPitchFrames(input,{...raw,rhythmGridBeats:.5,rhythmStrength:1},0,2);
 assert.deepEqual(Array.from(assisted,n=>n.startBeat),[0,.5,1,1.5]);
 assert.equal(JSON.stringify(input),before);
 assert.equal(reprocessPitchFrames(input,{...raw,rhythmGridBeats:.5,rhythmStrength:0},0,2).length,1);
});
test('sequence alignment retains all eight late eighth-note attacks',()=>{
 const starts=[.098,.631,1.097,1.634,2.1,2.608,3.099,3.564];
 const raw=starts.map((startBeat,i)=>({startBeat,durationBeats:.27,pitch:70+i}));
 const result=quantizeMicrophoneNotes(raw,4,.5,.5,{grid:.5,strength:1});
 assert.deepEqual(Array.from(result,n=>n.startBeat),Array.from({length:8},(_,i)=>i*.5));
 assert.deepEqual(Array.from(result,n=>n.pitch),raw.map(n=>n.pitch));
 assert.ok(result.every(n=>n.durationBeats===.5));
});
test('coarse grid collision never deletes a detected pitch',()=>{
 const raw=[.1,.13,.16,.19,.22].map((startBeat,i)=>({startBeat,durationBeats:.03,pitch:70+i}));
 const result=quantizeMicrophoneNotes(raw,.5,.5,.5);
 assert.equal(result.length,raw.length);
 assert.deepEqual(Array.from(result,n=>n.pitch),raw.map(n=>n.pitch));
});
test('an explicit subdivision aligns with the normal onset grid off, in 2/4, 3/4 and 4/4',()=>{
 for(const beats of [2,3,4]){
  const raw=[.1,.6,1.1,1.6].map((startBeat,i)=>({startBeat,durationBeats:.27,pitch:70+i}));
  const result=quantizeMicrophoneNotes(raw,beats,0,0,{grid:.5,strength:1});
  assert.deepEqual(Array.from(result,n=>n.startBeat),[0,.5,1,1.5]);
  assert.ok(result.every(n=>n.durationBeats===.27));
  const half=quantizeMicrophoneNotes(raw,beats,0,0,{grid:.5,strength:.5});
  assert.deepEqual(Array.from(half,n=>n.startBeat),[.05,.55,1.05,1.55]);
  const bypass=quantizeMicrophoneNotes(raw,beats,0,0,{grid:.5,strength:0});
  assert.deepEqual(Array.from(bypass,n=>n.startBeat),raw.map(n=>n.startBeat));
 }
});
test('strong tango pattern targets can override a generic onset grid in all supported meters',()=>{
 for(const beats of [2,3,4]){
  const target=[0,3,6].map(slot=>slot*beats/8);
  const next=target.map(beat=>beat+.08);
  const raw=[...next,...next.map(beat=>beat+beats)].map((startBeat,i)=>({startBeat,durationBeats:.3,pitch:70+i}));
  const targets=[...target,...target.map(beat=>beat+beats)];
  const result=quantizeMicrophoneNotes(raw,2*beats,.25,0,{targets,strength:1});
  assert.deepEqual(Array.from(result,n=>n.startBeat),targets);
  assert.deepEqual(Array.from(result,n=>n.pitch),raw.map(n=>n.pitch));
 }
});
test('unaligned ends, collisions and duplicate source timestamps do not create overlapping notes',()=>{
 const raw=[{pitch:62,startBeat:.97,durationBeats:.3,supportFrames:5},{pitch:70,startBeat:.97,durationBeats:.05,supportFrames:2},
  {pitch:64,startBeat:.9999999,durationBeats:.1}];
 const result=quantizeMicrophoneNotes(raw,1,0,0);
 assert.deepEqual(Array.from(result,n=>n.pitch),[62,64]);
 assert.ok(result[0].startBeat+result[0].durationBeats<=result[1].startBeat);
 assert.ok(result[1].startBeat+result[1].durationBeats<=1);
});
test('ninth subharmonic is recoverable with stable context',()=>{
 const x=frames([69,69,69,69-12*Math.log2(9),69,69,69]);
 assert.ok(Math.abs(correctHarmonicFrames(x,[55,103])[3].midi-69)<1e-6);
});
const app=fs.readFileSync(path.join(root,'src/App.vue'),'utf8');
test('raw frames can be processed repeatedly without applying to the score',()=>{
 assert.match(app,/function reprocessPitchTake\(/);assert.match(app,/function usePitchPreviewAsDraft\(/);
 assert.match(app,/function restoreMicrophoneOriginal\(/);assert.match(app,/function splitPitchPreviewNote\(/);
 assert.match(app,/const pitchPreviewNotes=ref<ProcessedPitchNote\[\]>/);
});
test('stopping microphone does not close the shared Tone output context',()=>{
 const begin=app.indexOf('function stopMicrophoneCapture()');const end=app.indexOf('async function recordFromMicrophone',begin);
 const stop=app.slice(begin,end);
 assert.doesNotMatch(stop,/microphoneContext\.close\(/);
 assert.match(app,/Tone\.getContext\(\)\.rawContext as AudioContext/);
});
test('arrangement playback waits for bounded sample loading before starting',()=>{
 const begin=app.indexOf('async function play(');const end=app.indexOf('async function previewPart(',begin);
 const play=app.slice(begin,end);
 assert.match(play,/await prepareSamples\(/);
 const transportStart=play.indexOf('transport.start(');
 assert.ok(transportStart>0&&play.indexOf('await prepareSamples(')<transportStart);
 const match=/setTimeout\(\(\)=>finish\(false\),(bank&&!pizzicato\?\d+:\d+)\)/.exec(app);
 assert.ok(match,'sampler startup must remain bounded');
 const timeout=new Function('bank','pizzicato','return '+match[1]);
 assert.equal(timeout({},false),15000);
 assert.equal(timeout(undefined,false),7000);
 assert.equal(timeout({},true),7000);
 assert.match(play,/if\(session!==noteLoopSession\)return;/);
});
test('piano dynamic envelopes retain the piano voice in both playback modes',()=>{
 const render=app.slice(app.indexOf('function renderArrangementNote('),app.indexOf('let synth:PolySynth|null=null;'));
 assert.match(render,/!inst.toLowerCase\(\).includes\('piano'\)/);
 assert.match(render,/triggerInstrument\(inst,event.pitch,duration,time,velocity\/127,technique\)/);
 assert.match(app,/renderArrangementNote\(inst,n,event,defaultDuration,time,focusGain,undefined,guitarLookup\)/);
 assert.match(app,/if\(event\)renderArrangementNote\(inst,n,event,/);
});

test('Practice follows a confirmed falling release while pitch remains detectable',()=>{
 const input=frames([69,69,69,69,69,null],0.037);
 [-52,-42,-44,-51,-60,-72].forEach((level,i)=>input[i].levelDbfs=level);
 const raw=settings({onsetGridBeats:0,durationGridBeats:0});
 const [legacy]=reprocessPitchFrames(input,raw,0,4);
 const [take]=reprocessPitchFrames(input,{...raw,releaseMode:'level-aware'},0,4);
 assert.equal(take.startBeat,legacy.startBeat);
 assert.equal(take.supportFrames,5);
 assert.equal(legacy.durationBeats,.5);
 assert.ok(take.durationBeats>.30&&take.durationBeats<.32);
 assert.equal(input[4].levelDbfs,-60);
});

test('Practice leaves a sustained note with an internal dip and no release evidence unchanged',()=>{
 const input=frames([69,69,69,69,69,69,69],0.037);
 input[3].levelDbfs=-47;
 const raw=settings({onsetGridBeats:0,durationGridBeats:0});
 const baseline=reprocessPitchFrames(input,raw,0,4);
 const take=reprocessPitchFrames(input,{...raw,releaseMode:'level-aware'},0,4);
 assert.equal(take.length,1);
 assert.deepEqual(take,baseline);
});

test('Practice ends a pitch change between readings without moving the next onset',()=>{
 const input=frames([69,69,69,71,71,71],0.037);
 const raw=settings({onsetGridBeats:0,durationGridBeats:0});
 const [a,b]=reprocessPitchFrames(input,{...raw,releaseMode:'level-aware'},0,4);
 assert.equal(a.startBeat,.037);assert.ok(Math.abs(b.startBeat-.337)<1e-8);
 assert.equal(a.durationBeats,.25);
 assert.equal(b.durationBeats,.3);
 assert.deepEqual(reprocessPitchFrames(input,settings({releaseMode:'level-aware'}),0,4),
  reprocessPitchFrames(input,settings(),0,4));
});

test('Practice release uses the short envelope when a long pitch window still reports high levels',()=>{
 const input=frames([69,69,69,69,69,null],0.037);
 [-52,-42,-44,-51,-60,-72].forEach((level,i)=>input[i].releaseDbfs=level);
 input[5].levelDbfs=-46;
 const [take]=reprocessPitchFrames(input,settings({onsetGridBeats:0,durationGridBeats:0,releaseMode:'level-aware'}),0,4);
 assert.ok(take.durationBeats>.30&&take.durationBeats<.32);
});
console.log(count+' pitch postprocess and recovery checks passed');
