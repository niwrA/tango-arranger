const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const {createDomainLoader}=require('./load-domain.cjs');
const dir=path.join(__dirname,'../public/samples/bowed-2026a'),manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));
const files=new Map(manifest.samples.map(s=>[s.file,fs.readFileSync(path.join(dir,s.file))]));
const by=(family,articulation,pitch)=>manifest.samples.find(s=>s.family===family&&s.articulation===articulation&&s.pitch===pitch);
for(const bank of Object.values(manifest.sources)){
 assert.match(bank.revision,/^[a-f0-9]{40}$/);assert.match(bank.licenseSha256,/^[a-f0-9]{64}$/);assert.equal(bank.license,'CC0-1.0');
}
for(const s of manifest.samples){
 const data=files.get(s.file);
 assert.equal(data.length,s.bytes);assert.equal(crypto.createHash('sha256').update(data).digest('hex'),s.sha256);
 assert.match(s.sourceSha256,/^[a-f0-9]{64}$/);
 assert.ok(s.file.includes(s.sha256.slice(0,8)));
 assert.equal(data.readUInt32LE(24),22050);assert.equal(data.readUInt16LE(22),1);
 assert.equal(data.length,44+s.frames*2);
 if(s.articulation==='arco'){
  assert.ok(s.loopEnd-s.loopStart>22050*.3);
  // The seam should have a normal sample-to-sample jump, not a hard splice.
  const x=i=>data.readInt16LE(44+i*2);
  const seam=Math.abs(x(s.loopStart)-x(s.loopEnd-1));
  const neighborhood=Array.from({length:90},(_,j)=>Math.abs(x(s.loopStart+j+1)-x(s.loopStart+j)));
  assert.ok(seam<Math.max(256,...neighborhood)*1.3,s.file+' loop click guard');
 }else assert.equal(s.loopStart,undefined);
}
assert.ok(manifest.samples.reduce((sum,s)=>sum+s.bytes,0)<1_300_000);
const served={},calls=[],transient=by('violin','arco',55).file;
let currentDateMs=100_000,offline=false;
const saved=new Map();
const load=createDomainLoader({globals:{
 AbortController,Date:class extends Date{static now(){return currentDateMs}},
 caches:{open:async()=>({match:async url=>saved.get(url)?.clone(),delete:async url=>saved.delete(url),put:async(url,r)=>saved.set(url,r)})},
 fetch:async url=>{
  const file=url.split('/').at(-1);calls.push(file);served[file]=(served[file]??0)+1;
  if(offline||file===transient&&served[file]===1)return {ok:false};
  return new Response(files.get(file),{status:200});
 },
}});
const audio=load('src/localBowedSamples.ts'),bow=load('src/bowedInputAudio.ts');
class Param{
 constructor(){this.value=0;this.events=[]}
 setValueAtTime(...a){this.events.push(['set',...a]);}
 linearRampToValueAtTime(...a){this.events.push(['linear',...a]);}
 exponentialRampToValueAtTime(...a){this.events.push(['exponential',...a]);}
 cancelScheduledValues(){ } cancelAndHoldAtTime(){ }
}
function node(){return {gain:new Param(),frequency:new Param(),Q:new Param(),detune:new Param(),playbackRate:new Param(),
 stopCalls:[],startCalls:[],connect(){},disconnect(){},start(at){this.startCalls.push(at);},stop(at){this.stopCalls.push(at);}};}
function context(){
 const buffers=[],oscs=[],gains=[],filters=[];
 const ctx={currentTime:0,destination:node(),buffers,oscs,gains,filters,
  createBufferSource(){const n=node();buffers.push(n);return n;},createOscillator(){const n=node();oscs.push(n);return n;},
  createGain(){const n=node();gains.push(n);return n;},createBiquadFilter(){const n=node();filters.push(n);return n;},
  async decodeAudioData(bytes){const b=Buffer.from(bytes);const length=(b.length-44)/2;return {length:length*2,numberOfChannels:1,duration:length/22050};}};
 return ctx;
}
const route='/';
(async()=>{
 const ctx=context();
 const make=(pitch,durationSeconds,extra={})=>({instrument:'Violin I',pitch,velocity:85,durationSeconds,...extra});
 await audio.prepareLocalBowed(ctx,route,'Violin I',[{pitch:55},{pitch:60}, {pitch:64,technique:'pizzicato'}]);
 assert.equal(served[transient],1);
 assert.equal(audio.playLocalBowed(ctx,route,'Violin I',{pitch:50,velocity:80,durationSeconds:8},0,ctx.destination),undefined);
 await audio.prepareLocalBowed(ctx,route,'Violin I',[{pitch:55},{pitch:60}]);
 assert.equal(served[transient],1,'backoff prevents repeated retries while tapping');
 currentDateMs+=46000;
 await audio.prepareLocalBowed(ctx,route,'Violin I',[{pitch:55},{pitch:60}]);
 assert.equal(served[transient],2,'failed anchor recovers independently');
 assert.equal(served[by('violin','arco',60).file],1,'already loaded anchor is reused');
 const second=audio.bowedSampleCandidates('Violin I',{pitch:55,stringMidi:55})[0];
 assert.equal(second.stringMidi,55);
 const w=bow.playBowedInputAudio(ctx,make(55,8,{referenceHz:442,velocity:85,curve:[{at:0,pressure:.5},{at:1,pressure:1.4}],
  tremolo:8,gesture:{kind:'portamento',contour:'up',points:[{at:0,pitch:55},{at:1,pitch:57}]}}),.1,ctx.destination,route);
 const sustained=ctx.buffers.at(-1);
 assert.ok(w&&sustained.loop&&sustained.stopCalls[0]>8);
 assert.equal(sustained.playbackRate.events[0][1],442/440);
 assert.ok(sustained.playbackRate.events.some(e=>e[0]==='exponential'&&e[1]>1.1));
 assert.ok(ctx.gains.some(g=>g.gain.events.some(e=>e[1]===1.4)));
 const slide=bow.playBowedInputAudio(ctx,make(57,1,{approachFrom:55}),.2,ctx.destination,route);
 assert.ok(slide);
 const slideRate=ctx.buffers.at(-1).playbackRate.events;
 assert.ok(Math.abs(slideRate[1][1]/slideRate[0][1]-2**(2/12))<1e-6);
 assert.ok(Math.abs(slideRate[1][2]-slideRate[0][2]-.25)<1e-6,'Sample playback audibly ramps into the written pitch');
 const modeledSlide=bow.playBowedInputAudio(ctx,make(57,1,{approachFrom:55}),.2,ctx.destination);
 assert.ok(modeledSlide);
 const slideHertz=ctx.oscs.at(-1).frequency.events;
 assert.ok(Math.abs(slideHertz[1][1]/slideHertz[0][1]-2**(2/12))<1e-6);
 assert.ok(Math.abs(slideHertz[1][2]-slideHertz[0][2]-.25)<1e-6,'The modeled approach uses the same timing');
 const pluck=bow.playBowedInputAudio(ctx,make(64,.2,{technique:'pizzicato'}),.15,ctx.destination,route);
 assert.ok(pluck);assert.equal(ctx.buffers.at(-1).loop,undefined);
 const first=bow.playBowedInputAudio(ctx,make(55,undefined,{stringMidi:55}),0,ctx.destination,route);
 const prev=ctx.buffers.at(-1);ctx.currentTime=.2;
 const next=bow.playBowedInputAudio(ctx,make(57,undefined,{stringMidi:55}),.2,ctx.destination,route);
 assert.ok(first&&next);assert.ok(prev.stopCalls[0]>.2);
 assert.ok(ctx.buffers.at(-1).stopCalls.length===0);
 bow.stopBowedInputAudio(ctx,inst=>inst==='Contrabass');
 assert.equal(ctx.buffers.at(-1).stopCalls.length,0);
 bow.setBowedInputGain('Violin I',-8);
 bow.stopBowedInputAudio(ctx,inst=>inst==='Violin I');
 assert.ok(ctx.buffers.at(-1).stopCalls.length>0);
 const liveSample=bow.playBowedInputAudio(ctx,make(55,undefined,{tremolo:14}),.2,ctx.destination,route);
 assert.ok(liveSample);const liveSampleSource=ctx.buffers.at(-1),sampleTremolo=ctx.oscs.at(-1);
 liveSample.tremolo(20);
 assert.ok(sampleTremolo.frequency.events.some(e=>e[0]==='linear'&&e[1]===20));
 assert.equal(liveSampleSource.stopCalls.length,0,'Live tremolo adjusts a running sample');
 liveSample.stop();
 const beforeModeled=ctx.buffers.length;
 const liveModel=bow.playBowedInputAudio(ctx,make(55,undefined,{tremolo:14,gestureControlled:true}),.2,ctx.destination,route);
 assert.ok(liveModel);assert.equal(ctx.buffers.length,beforeModeled,'Finger gestures do not layer on top of sampled vibrato');
 const modelTremolo=ctx.oscs.at(-1);
 liveModel.tremolo(17);
 assert.ok(modelTremolo.frequency.events.some(e=>e[0]==='linear'&&e[1]===17));
 liveModel.vibrato(4,11);
 const fingerLfo=ctx.oscs.at(-1),fingerDepth=ctx.gains.at(-1);
 liveModel.vibrato(7,40,-24);liveModel.vibrato(7,0);
 assert.equal(ctx.oscs.at(-1),fingerLfo,'Speed and depth adjust the same oscillator');
 assert.ok(fingerLfo.frequency.events.some(e=>e[0]==='linear'&&e[1]===7));
 assert.ok(fingerDepth.gain.events.some(e=>e[0]==='linear'&&e[1]===40));
 assert.ok(fingerDepth.gain.events.some(e=>e[0]==='linear'&&e[1]===0));
 const biased=ctx.oscs.filter(o=>o.detune.events.some(e=>e[0]==='linear'&&e[1]===-24));
 assert.equal(biased.length,2,'Both bowed harmonics share the finger’s asymmetric pitch range');
 assert.ok(biased.every(o=>o.detune.events.at(-1)[1]===0),'Releasing vibrato returns to the note');
 liveModel.stop();
 const replay=bow.playBowedInputAudio(ctx,make(55,2,{tremolo:14,tremoloRateCurve:[{at:0,hz:14},{at:1,hz:22}]}),.3,ctx.destination,route);
 assert.ok(replay);
 assert.ok(ctx.oscs.at(-1).frequency.events.some(e=>e[0]==='linear'&&e[1]===22&&e[2]===2.3),'Replay schedules the recorded tremolo automation');
 const missing=bow.playBowedInputAudio(ctx,make(105,.7),0,ctx.destination,route);
 assert.ok(missing&&ctx.oscs.some(n=>n.startCalls.length>0));
 for(const inst of ['Violin I','Contrabass'])for(const technique of ['arco','pizzicato']){
  const family=audio.localBowedFamily(inst);
  for(const e of manifest.samples.filter(x=>x.family===family&&x.articulation===(technique==='arco'?'arco':'pizz')))
   await audio.prepareLocalBowed(ctx,route,inst,[{pitch:e.pitch,technique}]);
 }
 assert.ok(audio.localBowedCacheStats(ctx).decoded<=18&&audio.localBowedCacheStats(ctx).bytes<=audio.LOCAL_BOWED_MAX_BYTES);
 const fresh=context();offline=true;const network=calls.length;
 assert.ok(await audio.prepareLocalBowed(fresh,route,'Violin I',[{pitch:55},{pitch:64,technique:'pizzicato'}]));
 assert.equal(calls.length,network,'a fresh audio context can decode warmed samples from offline storage');
 console.log('PASS pinned CC0 assets and loop seams, tuned recorded arco/pizzicato, expression, same-string cutoff, mute, missing-asset retry, cache budget and warmed offline playback');
})().catch(e=>{console.error(e);process.exitCode=1;});
