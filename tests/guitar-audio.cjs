const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader();
const {guitarPlaybackNotes}=load('src/guitarPlayback.ts');
const {buildPracticePreview,loadPreviewBank,renderPracticePreview}=load('src/practicePreviewAudio.ts');
const {playGuitarNote,stopGuitarVoices,setGuitarGain}=load('src/guitarAudio.ts');
const {usesModeledAudio}=load('src/voiceGuideAudio.ts');
const {blankProject}=load('src/music.ts');
const {draftAuditionEvents}=load('src/editAudition.ts');
const check=(name,fn)=>Promise.resolve().then(fn).then(()=>console.log('PASS '+name));
const chord=(guitarStroke='down')=>[
 {pitch:67,start:0,duration:1,stringMidi:55,guitarStroke},
 {pitch:64,start:0,duration:1,stringMidi:64},
 {pitch:45,start:0,duration:1,stringMidi:45}
];
class Param{
 constructor(){this.value=0;this.events=[];}
 setValueAtTime(value,time){this.events.push(['set',value,time]);}
 linearRampToValueAtTime(value,time){this.events.push(['linear',value,time]);}
 exponentialRampToValueAtTime(value,time){this.events.push(['exp',value,time]);}
 setTargetAtTime(value,time){this.events.push(['target',value,time]);}
 cancelScheduledValues(time){this.events.push(['cancel',time]);}
}
class Node{
 constructor(){this.gain=new Param();this.frequency=new Param();this.playbackRate=new Param();this.Q=new Param();this.links=[];this.stops=[];}
 connect(to){this.links.push(to);return to;}
 disconnect(){this.disconnected=true;}
 start(time){this.started=time;}
 stop(time){this.stops.push(time);}
}
class Context{
 constructor(){this.state='running';this.currentTime=0;this.sampleRate=24000;this.destination=new Node();this.sources=[];this.gains=[];this.filters=[];}
 createGain(){const n=new Node();this.gains.push(n);return n;}
 createBufferSource(){const n=new Node();this.sources.push(n);return n;}
 createBiquadFilter(){const n=new Node();this.filters.push(n);return n;}
 createBuffer(_,count,rate){const data=new Float32Array(count);return {duration:count/rate,getChannelData:()=>data};}
}
const event=(props={})=>({pitch:64,durationSeconds:1,velocity:90,...props});
const rms=(data,start,end)=>Math.sqrt(data.slice(start,end).reduce((sum,x)=>sum+x*x,0)/(end-start));
(async()=>{
 await check('stroke order uses physical string indices, has no score edits, and remains in bar',()=>{
  const input=chord(),before=JSON.stringify(input);
  const down=guitarPlaybackNotes(input,4,4),up=guitarPlaybackNotes(chord('up'),4,4);
  assert.deepEqual(down.map(n=>n.pitch),[45,67,64]);assert.deepEqual(up.map(n=>n.pitch),[64,67,45]);
  assert.equal(down.at(-1).start,.075);assert.ok(down.every(n=>Math.abs(n.start+n.duration-.9)<1e-8));
  assert.equal(JSON.stringify(input),before);
  assert.equal(new Set(guitarPlaybackNotes(chord(undefined).map(n=>({...n,guitarStroke:undefined}))).map(n=>n.start)).size,1);
  const edge=guitarPlaybackNotes(chord().map(n=>({...n,start:3.98})),4,4);
  assert.ok(edge.every(n=>n.start<4&&n.start+n.duration<=4+1e-7));
  assert.deepEqual(guitarPlaybackNotes(chord().map(n=>({...n,stringMidi:undefined})),4,4).map(n=>n.pitch),[45,64,67]);
 });
 await check('let-ring and damping affect sounding windows; same-string legato must be physically plausible',()=>{
  const first={pitch:64,start:0,duration:.5,stringMidi:64,guitarTechnique:'let-ring'};
  const plain=guitarPlaybackNotes([first],4,4);
  assert.equal(plain[0].duration,1.75);
  const damp=guitarPlaybackNotes([first,{pitch:64,start:1,duration:.5,stringMidi:64,guitarTechnique:'damp'}],4,4);
  assert.equal(damp[0].duration,1);assert.equal(damp[0].guitarCut,true);
  const on=guitarPlaybackNotes([first,{pitch:65,start:.5,duration:.5,stringMidi:64,guitarTechnique:'hammer-on'}],4,4);
  assert.equal(on[1].guitarConnected,true);assert.equal(on[0].duration,.5);
  for(const next of [
   {pitch:65,start:.5,duration:.5,stringMidi:59,guitarTechnique:'hammer-on'},
   {pitch:65,start:.5,duration:.5,stringMidi:64,guitarTechnique:'pull-off'},
   {pitch:65,start:2.5,duration:.5,stringMidi:64,guitarTechnique:'hammer-on'}
  ]) assert.notEqual(guitarPlaybackNotes([first,next],4,4)[1].guitarConnected,true);
  assert.equal(guitarPlaybackNotes([first],4,4,1).length,0);
  assert.equal(guitarPlaybackNotes([first],.7,4)[0].duration,.7);
 });
 await check('a natural harmonic rings on its touch string, not a stopped fret at the sounding pitch',()=>{
  const harmonic={pitch:64,start:0,duration:2,gate:1,stringMidi:40,guitarFret:5,guitarTechnique:'natural-harmonic'};
  const next={pitch:41,start:1,duration:.5,gate:1,stringMidi:40};
  for(const note of [harmonic,{...harmonic,pitch:52,guitarFret:12}]){
   const [cut]=guitarPlaybackNotes([note,next],4,4);
   assert.equal(cut.duration,1);assert.equal(cut.guitarCut,true);
   const [ring]=guitarPlaybackNotes([note,{...next,pitch:65,stringMidi:64}],4,4);
   assert.equal(ring.duration,2);
  }
  const [unison]=guitarPlaybackNotes([{pitch:64,start:0,duration:2,gate:1,stringMidi:64},next],4,4);
  assert.equal(unison.duration,2);
  const [transposed]=guitarPlaybackNotes([{...harmonic,pitch:63},{...next,pitch:40}],4,4,-Infinity,1);
  assert.equal(transposed.duration,1,'validate the touch against the concert pitch');
  const [bad]=guitarPlaybackNotes([{...harmonic,guitarFret:7},next],4,4);
  assert.equal(bad.duration,2,'invalid touch must not invent a string assignment');
  const [cut,hammer]=guitarPlaybackNotes([{...harmonic,pitch:52,guitarFret:12},{...next,pitch:53,guitarTechnique:'hammer-on'}],4,4);
  assert.equal(cut.guitarCut,true);assert.notEqual(hammer.guitarConnected,true);
 });
 await check('actual Learn and editor preview clocks keep strum order, transpose and rehearsal speed',()=>{
  const p={...blankProject({sections:1,measuresPerSection:1,beats:4}),bpm:120,roster:['Guitar'],transposeSemitones:2};
  const learn=buildPracticePreview(chord(),0,4,120,4,2,false,'Guitar',p);
  assert.deepEqual(learn.map(n=>n.pitch),[47,69,66]);
  assert.ok(Math.abs(learn.at(-1).onsetSeconds-.0375)<1e-8);
  const fast=draftAuditionEvents(p,{Guitar:chord()},'Guitar',0,0,1).events;
  const slow=draftAuditionEvents(p,{Guitar:chord()},'Guitar',0,0,.5).events;
  assert.ok(fast[2].onset>0&&Math.abs(fast[2].onset*2-slow[2].onset)<1e-7);
  assert.ok(Math.abs(fast[2].duration*2-slow[2].duration)<1e-7);
  const [art]=buildPracticePreview([{pitch:64,approachSlideFrom:62,slideTo:67,start:0,duration:1,guitarTechnique:'tremolo'}],0,1,120,4,2,false,'Guitar');
  assert.deepEqual([art.pitch,art.guitarApproachFrom,art.slideTo,art.guitarPlucks],[66,64,69,4]);
 });
 await check('original nylon resonance decays, shifts to tuning reference and reuses three local variants',async()=>{
  const c=new Context();
  assert.equal(usesModeledAudio('Guitar II'),true);assert.deepEqual(await loadPreviewBank(c,'Guitar II'),[]);
  renderPracticePreview(c,event(),.1,'Guitar II',442,[],[]);
  for(const when of [1.4,2.2,3.1])renderPracticePreview(c,event(),when,'Guitar II',442,[],[]);
  const [a,b,d,again]=c.sources;
  assert.equal(new Set([a.buffer,b.buffer,d.buffer]).size,3);
  assert.equal(again.buffer,a.buffer);
  assert.equal(a.started,.1);assert.ok(a.playbackRate.events[0][1]>0);
  const mono=a.buffer.getChannelData(0);
  assert.ok(mono.every(Number.isFinite)&&rms(mono,200,1400)>.14);
  assert.ok(rms(mono,12000,13600)<rms(mono,200,1400)*.65);
  const normal=new Context();playGuitarNote(normal,'Guitar',event(),.1);
  assert.ok(Math.abs(a.playbackRate.events[0][1]/normal.sources[0].playbackRate.events[0][1]-442/440)<1e-9);
 });
 await check('damping, left-hand attack, harmonics and dynamics alter actual scheduled sound',()=>{
  const c=new Context(),out=new Node();
  playGuitarNote(c,'Guitar',event({velocity:42}),0,{destination:out});
  playGuitarNote(c,'Guitar',event({velocity:106}),0);
  playGuitarNote(c,'Guitar',event({guitarTechnique:'damp'}),0);
  playGuitarNote(c,'Guitar',event({guitarTechnique:'natural-harmonic'}),0);
  playGuitarNote(c,'Guitar',event({guitarTechnique:'pull-off',guitarConnected:true}),0);
  assert.equal(c.gains[1].links[0],out);
  assert.ok(c.gains[5].gain.events[1][1]>2*c.gains[2].gain.events[1][1]); // high velocity sustain gain
  assert.ok(c.sources[2].stops[0]<.14&&c.filters[2].frequency.value<2400);
  assert.notEqual(c.sources[3].buffer,c.sources[0].buffer);
  assert.equal(c.sources[3].playbackRate.events[0][1],c.sources[0].playbackRate.events[0][1]);
  assert.ok(c.gains[14].gain.events[1][2]>.01);
 });
 await check('future strums and tremolo re-plucks are cancellable without muting other parts',()=>{
  const c=new Context();
  const voice=playGuitarNote(c,'Guitar',event({guitarTechnique:'tremolo',guitarPlucks:4,slideTo:67}),1);
  playGuitarNote(c,'Guitar II',event(),1.05);
  assert.deepEqual(c.sources.map(n=>n.started),[1,1.25,1.5,1.75,1.05]);
  assert.ok(c.sources[0].playbackRate.events.some(p=>p[0]==='exp'));
  setGuitarGain(c,'Guitar',-6);assert.equal(c.gains[0].gain.events.at(-1)[0],'target');
  assert.equal(c.gains[6].gain.events.length,0);
  c.currentTime=.9;stopGuitarVoices(c,p=>p==='Guitar');
  assert.ok(c.sources.slice(0,4).every(n=>n.stops.at(-1)===.9));
  assert.ok(c.sources[4].stops.at(-1)>2);
  voice.release();assert.equal(c.sources[0].stops.length,2);
  for(const n of c.sources.slice(0,4))n.onended();
  assert.ok(c.gains[0].disconnected&&c.gains[1].disconnected);
  const h=new Context();const held=playGuitarNote(h,'Guitar',event(),0,{held:true});
  h.currentTime=.2;held.release();assert.ok(Math.abs(h.sources[0].stops.at(-1)-.244)<1e-8);
 });
})().catch(error=>{console.error(error);process.exitCode=1;});
