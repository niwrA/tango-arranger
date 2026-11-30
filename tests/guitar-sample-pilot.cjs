const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createDomainLoader}=require('./load-domain.cjs');
const manifest=require('../public/samples/meta-nylon-guitar-pilot/manifest.json');
const base='/test-playback/';
const seen=[];
const request=async url=>{
 seen.push(url);
 if(url.endsWith('manifest.json'))return {ok:true,json:async()=>({...manifest,assets:[
  ...manifest.assets.slice(0,3),...manifest.assets.filter(a=>a.stringMidi===45&&a.fret===0&&a.layer==='finger'),
  {...manifest.assets[0],file:'../../untrusted.mp3'}
 ]})};
 const matching=manifest.assets.find(a=>url.endsWith('/'+a.file));
 if(!matching||matching.layer==='pick-firm')return {ok:false};
 const bytes=new ArrayBuffer(matching.bytes);bytes.sample=matching;
 return {ok:true,arrayBuffer:async()=>bytes};
};
const load=createDomainLoader({globals:{fetch:request}});
const {prepareGuitarSamplePilot,guitarPilotSample,guitarPilotLayer}=load('src/guitarSamplePilot.ts');
const {guitarAudioExpression,guitarSampleLocation}=load('src/guitarPlayback.ts');
const {playGuitarNote,stopGuitarVoices}=load('src/guitarAudio.ts');
const {buildPracticePreview}=load('src/practicePreviewAudio.ts');
const sample=(pitch,extra={})=>({pitch,durationSeconds:.75,velocity:110,...extra});
const pos={guitarStringMidi:40,guitarFret:0};
function node(){
 const param={value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}};
 return {gain:{...param},frequency:{...param},playbackRate:{...param},Q:{...param},connect(){},disconnect(){},start(t){this.startAt=t;},stop(t){(this.stops??=[]).push(t);}};
}
const ctx={
 state:'running',currentTime:0,sampleRate:24000,sources:[],decodeCalls:[],destination:{},
 createBuffer(_,count,rate){const data=new Float32Array(count);return {duration:count/rate,sampleRate:rate,numberOfChannels:1,getChannelData:()=>data};},
 async decodeAudioData(encoded){this.decodeCalls.push(encoded.sample);const result=this.createBuffer(1,48000,24000);result.sample=encoded.sample;result.getChannelData().fill(.17);return result;},
 createGain:node,createBiquadFilter:node,createBufferSource(){const source=node();this.sources.push(source);return source;}
};
(async()=>{
 execFileSync(process.execPath,['scripts/verify-meta-nylon-pilot.mjs','--full'],{stdio:'inherit'});
 assert.equal(guitarPilotLayer({velocity:127}), 'finger');
 assert.equal(guitarPilotLayer({guitarAttack:'pick',velocity:76}), 'pick-light');
 assert.equal(guitarPilotLayer({guitarAttack:'pick',velocity:105}), 'pick-firm');
 assert.deepEqual(guitarSampleLocation(45,40),{guitarStringMidi:40,guitarFret:5});
 assert.deepEqual(guitarSampleLocation(45),{guitarStringMidi:45,guitarFret:0});
 assert.deepEqual(guitarSampleLocation(40,45),{});
 assert.deepEqual(guitarSampleLocation(45,40,3),{});
 const plan=buildPracticePreview([{pitch:45,start:0,duration:1,stringMidi:40,guitarFret:5,guitarAttack:'pick'}],0,4,120,4,0,false,'Guitar');
 assert.equal(plan[0].guitarAttack,'pick');
 assert.equal(plan[0].guitarStringMidi,40);
 assert.equal(guitarAudioExpression({pitch:45,start:0,duration:1,stringMidi:40,guitarFret:5},1,2).guitarStringMidi,undefined);
 const results=await Promise.all([prepareGuitarSamplePilot(ctx,base),prepareGuitarSamplePilot(ctx,base)]);
 assert.deepEqual(results,[3,3]);
 assert.equal(seen.filter(s=>s.endsWith('manifest.json')).length,1);
 assert.ok(seen.every(s=>!s.includes('untrusted')));
 assert.equal(ctx.decodeCalls.length,3);
 assert.equal(guitarPilotSample(base,sample(40,pos))?.buffer.sample.layer,'finger');
 assert.equal(guitarPilotSample(base,sample(40,{...pos,guitarAttack:'pick'}))?.buffer.sample.layer,'pick-light'); // missing firm layer
 assert.equal(guitarPilotSample(base,sample(45,{guitarStringMidi:45,guitarFret:0}))?.buffer.sample.stringMidi,45);
 assert.equal(guitarPilotSample(base,sample(41,{guitarStringMidi:40,guitarFret:1}))?.pitch,40);
 assert.equal(guitarPilotSample(base,sample(40,{...pos,guitarTechnique:'let-ring'}))?.pitch,40);
 for(const event of [
  sample(40),sample(40,{guitarStringMidi:45,guitarFret:0}),
  sample(40,{...pos,guitarTechnique:'natural-harmonic'}),
  sample(40,{...pos,guitarCaptureSetup:{capo:2}}),
  sample(40,{...pos,slideTo:45})
 ])assert.equal(guitarPilotSample(base,event),undefined);
 playGuitarNote(ctx,'Guitar',sample(40,pos),.8,{sampleBaseUrl:base});
 playGuitarNote(ctx,'Guitar',sample(40,pos),.8); // synth-only, even with a ready cache
 playGuitarNote(ctx,'Guitar II',sample(42,{...pos,guitarCaptureSetup:{capo:2},guitarTechnique:'damp'}),.8,{sampleBaseUrl:base,held:true});
 const [recording,model,damp]=ctx.sources;
 assert.equal(recording.buffer.sample.layer,'finger');
 assert.equal(model.buffer.sample,undefined);
 assert.equal(damp.buffer.sample.layer,'finger');
 assert.ok(damp.stops.at(-1)-.8<.14,'a held muted pluck has a short recorded envelope');
 assert.equal(guitarPilotSample(base,sample(42,{...pos,guitarCaptureSetup:{capo:2}}))?.pitch,40);
 assert.equal(guitarPilotSample(base,sample(38,{...pos,guitarCaptureSetup:{tuning:[38,45,50,55,59,64]}}))?.pitch,40);
 assert.deepEqual(guitarAudioExpression({pitch:42,stringMidi:40,guitarFret:0,guitarCaptureSetup:{capo:2}},1,0).guitarCaptureSetup,{capo:2});

 ctx.currentTime=.1;stopGuitarVoices(ctx,p=>p==='Guitar');
 assert.equal(recording.stops.at(-1),.1);assert.equal(model.stops.at(-1),.1);
 assert.ok(damp.stops.at(-1)>.8);
 await verifyDemandAndRecovery();
 console.log('PASS released recordings, physical string inheritance, attack vs velocity, corrupt/missing fallback, shared cancellation and synth override');
})().catch(e=>{console.error(e);process.exitCode=1;});

async function verifyDemandAndRecovery(){
 let time=1000,online=false;
 const fetched=[];
 const selected='55-12-finger.mp3',missing='45-0-finger.mp3';
 const byName=new Map(manifest.assets.map(row=>[row.file,row]));
 const fetchBank=async url=>{
  if(url.endsWith('manifest.json'))return {ok:true,json:async()=>manifest};
  const name=url.split('/').at(-1);fetched.push(name);
  const row=byName.get(name);
  if(!row||name===missing&&!online)return {ok:false};
  const bytes=new ArrayBuffer(row.bytes);bytes.sample=row;
  return {ok:true,arrayBuffer:async()=>bytes};
 };
 const {prepareGuitarSamplePilot:prepare,guitarPilotSample:lookup,snapshotGuitarSamplePilot:snapshot,GUITAR_SAMPLE_MAX_DECODED_BYTES}=
  createDomainLoader({globals:{fetch:fetchBank,Date:{now:()=>time}}})('src/guitarSamplePilot.ts');
 const ctx2={...ctx,sampleRate:48000,decodeCalls:[],sources:[]};
 ctx2.decodeAudioData=async function(encoded){
  this.decodeCalls.push(encoded.sample);
  const result=this.createBuffer(1,170400,48000);result.sample=encoded.sample;result.getChannelData().fill(.17);return result;
 };
 const requested=sample(67,{guitarStringMidi:55,guitarFret:12});
 const open=sample(45,{guitarStringMidi:45,guitarFret:0});
 const first=await prepare(ctx2,'/full/',[requested]);
 assert.equal(first,47);
 assert.equal(fetched[0],selected);
 assert.equal(fetched.length,48);
 assert.ok(first*170400*4<=GUITAR_SAMPLE_MAX_DECODED_BYTES);
 assert.equal(lookup('/full/',requested)?.buffer.sample.file,selected);
 const startSnapshot=snapshot('/full/');
 assert.equal(startSnapshot(open),undefined);
 await prepare(ctx2,'/full/',[requested]);
 assert.equal(fetched.length,48,'no refetch or redecode during retry cooldown');
 online=true;time+=30000;
 assert.equal(await prepare(ctx2,'/full/',[requested]),48);
 assert.deepEqual(fetched.slice(48),[missing]);
 assert.equal(lookup('/full/',open)?.buffer.sample.file,missing);
 assert.equal(startSnapshot(open),undefined,'active arrangement keeps its original bank');
 const next=sample(78,{guitarStringMidi:64,guitarFret:14});
 assert.equal(await prepare(ctx2,'/full/',[next]),48);
 assert.equal(lookup('/full/',next)?.buffer.sample.file,'64-14-finger.mp3');
 assert.ok(fetched.length<55,'new score should replace a few cached positions, not preload the library');
 let expire,started;
 const decoderReached=new Promise(resolve=>{started=resolve;});
 const toStall=createDomainLoader({globals:{fetch:fetchBank,setTimeout(job,ms){assert.equal(ms,1800);expire=job;return 7;},clearTimeout(){}}});
 const hung=toStall('src/guitarSamplePilot.ts').prepareGuitarSamplePilot({...ctx2,decodeAudioData:()=>{started();return new Promise(()=>{});}},'/timed/');
 await decoderReached;
 expire();
 assert.equal(await hung,0,'even a decoder that never settles cannot hold playback');
 console.log('PASS full catalog preloads only needed/default positions, respects memory, recovers individual misses, and freezes active sessions');
}

async function verifyUpdatedHintsDuringWarmup(){
 const byFile=new Map(manifest.assets.map(row=>[row.file,row]));
 let releaseManifest;
 const delayed=new Promise(resolve=>{releaseManifest=resolve;});
 const fetched=[];
 const l=createDomainLoader({globals:{fetch:async url=>{
  if(url.endsWith('/manifest.json')){await delayed;return {ok:true,json:async()=>manifest};}
  const name=url.split('/').at(-1);fetched.push(name);
  const row=byFile.get(name);if(!row)return {ok:false};
  const bytes=new ArrayBuffer(row.bytes);bytes.sample=row;return {ok:true,arrayBuffer:async()=>bytes};
 }}});
 const bank=l('src/guitarSamplePilot.ts'),c={...ctx,decodeCalls:[],sources:[]};
 const early=bank.prepareGuitarSamplePilot(c,'/queue/',[sample(40,pos)]);
 const wanted=sample(52,{guitarStringMidi:40,guitarFret:5,guitarCaptureSetup:{capo:7}});
 const later=bank.prepareGuitarSamplePilot(c,'/queue/',[wanted]);
 assert.notEqual(early,later);
 releaseManifest();
 await Promise.all([early,later]);
 assert.ok(fetched.includes('40-12-finger.mp3'));
 assert.equal(bank.guitarPilotSample('/queue/',wanted)?.pitch,52);
 console.log('PASS a capo change queued during warmup retains the newer same-string sample request');
}
verifyUpdatedHintsDuringWarmup().catch(e=>{console.error(e);process.exitCode=1;});
