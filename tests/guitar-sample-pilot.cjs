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
 execFileSync(process.execPath,['scripts/verify-meta-nylon-pilot.mjs'],{stdio:'inherit'});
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
  sample(40,{...pos,guitarTechnique:'natural-harmonic'}),sample(40,{...pos,guitarTechnique:'damp'}),
  sample(40,{...pos,slideTo:45})
 ])assert.equal(guitarPilotSample(base,event),undefined);
 playGuitarNote(ctx,'Guitar',sample(40,pos),.8,{sampleBaseUrl:base});
 playGuitarNote(ctx,'Guitar',sample(40,pos),.8); // synth-only, even with a ready cache
 playGuitarNote(ctx,'Guitar II',sample(40,{...pos,guitarTechnique:'damp'}),.8,{sampleBaseUrl:base});
 const [recording,model,damp]=ctx.sources;
 assert.equal(recording.buffer.sample.layer,'finger');
 assert.equal(model.buffer.sample,undefined);
 assert.equal(damp.buffer.sample,undefined);
 ctx.currentTime=.1;stopGuitarVoices(ctx,p=>p==='Guitar');
 assert.equal(recording.stops.at(-1),.1);assert.equal(model.stops.at(-1),.1);
 assert.ok(damp.stops.at(-1)>.8);
 console.log('PASS released recordings, physical string inheritance, attack vs velocity, corrupt/missing fallback, shared cancellation and synth override');
})().catch(e=>{console.error(e);process.exitCode=1;});
