// Real Web Audio rendering, no device microphone, network or audio output needed.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {chromium} from 'playwright';

test('Bandoneon reed onset, octave, pressure and release render correctly in Web Audio',async t=>{
 const {outputFiles}=await build({
  stdin:{contents:"import {playBandoneonNote} from './src/bandoneonAudio.ts'; import {measureLoopEvents} from './src/measureLoop.ts'; window.playReeds=playBandoneonNote; window.loopEvents=measureLoopEvents;",resolveDir:process.cwd()},
  bundle:true,write:false,format:'iife',platform:'browser',
 });
 const browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 await page.addScriptTag({content:outputFiles[0].text});
 const song=JSON.parse(await readFile(new URL('../src/presets/la-melodia-de-nuestros-adios.json',import.meta.url),'utf8'));
 const score={bpm:song.bpm,beats:song.beats,bando:song.generatedScore['Bandoneon I'].filter(n=>n.start<4),violin:song.generatedScore['Violin I'].filter(n=>n.start<4)};
 const m=await page.evaluate(async score=>{
  const sr=48000, f=220, start=.05;
  async function render(notes){
   const ctx=new OfflineAudioContext(1,sr,sr);
   for(const [pitch,velocity,duration,options,extra={}] of notes)
    window.playReeds(ctx,'Bandoneon I',{pitch,velocity,durationSeconds:duration,...extra},start,options);
   return (await ctx.startRendering()).getChannelData(0);
  }
  function rms(a,lo,hi){
   const data=a.subarray(lo*sr,hi*sr);
   return Math.sqrt(data.reduce((s,x)=>s+x*x,0)/data.length);
  }
  function partial(a,hz,lo,hi){
   let re=0,im=0;
   const data=a.subarray(lo*sr,hi*sr);
   for(let i=0;i<data.length;i++){
    const w=.5-.5*Math.cos(2*Math.PI*i/(data.length-1)), angle=2*Math.PI*i*hz/sr;
    re+=data[i]*w*Math.cos(angle);im+=data[i]*w*Math.sin(angle);
   }
   return Math.hypot(re,im)*4/data.length;
  }
  const opts={hand:'left',direction:'pull'};
  const n=(options,extra)=>[57,86,.5,options,extra];
  const [pull,push,quiet,loud,tap,chord,shortHigh,longHigh]=await Promise.all([
   render([n(opts)]),render([n({...opts,direction:'push'})]),
   render([n({...opts,pressure:.45})]),render([n({...opts,pressure:1.35})]),
   render([n(opts,{bellowsAttack:'short'})]),
   render([45,52,57,60,64,69,72,76].map(p=>[p,105,.5,{pressure:1.25}])),
   render([[81,86,.092,{hand:'right'}]]),render([[81,86,.5,{hand:'right'}]]),
  ]);
  const ratio=(wave,lo,hi)=>partial(wave,2*f,lo,hi)/partial(wave,f,lo,hi);
  const spectralDifference=Math.abs(partial(push,4*f,.15,.35)/partial(push,f,.15,.35)-
    partial(pull,4*f,.15,.35)/partial(pull,f,.15,.35));
  const sheen=wave=>[4,5,6].reduce((sum,h)=>sum+partial(wave,880*h,.065,.09),0)/
    partial(wave,880,.065,.09);
  const fixtures=Object.fromEntries([['Bandoneon I',score.bando],['Violin I',score.violin]].map(([part,notes])=>[
   part,window.loopEvents(notes.filter(n=>n.start===0&&n.articulation==='staccato'),0,score.beats,score.bpm,0,[],part,{bpm:score.bpm,beats:score.beats,bars:[]})[0],
  ]));
  const e=fixtures['Bandoneon I'];
  const scoreTap=await render([[e.pitch,e.velocity,e.durationSeconds,{hand:'right'},e]]);
  return {
   violinGate:fixtures['Violin I'].durationSeconds,
   bandoneonGate:e.durationSeconds,
   scoreTapSounds:rms(scoreTap,start+.025,start+.050),
   scoreTapTail:rms(scoreTap,start+e.durationSeconds+.010,start+e.durationSeconds+.038),
   highShortSheen:sheen(shortHigh),highLongSheen:sheen(longHigh),
   before:rms(pull,0,.048),on:rms(pull,.06,.076),steady:rms(pull,.15,.35),
   earlyLevel:rms(pull,.054,.062),
   fundamental:partial(pull,f,.15,.35),octave:partial(pull,2*f,.15,.35),
   offPitch:partial(pull,f+11,.15,.35),earlyMix:ratio(pull,.057,.075),steadyMix:ratio(pull,.15,.35),
   quietMix:ratio(quiet,.15,.35),loudMix:ratio(loud,.15,.35),spectralDifference,
   loud:rms(loud,.15,.35),quiet:rms(quiet,.15,.35),
   afterTap:rms(tap,.129,.19),tapOn:rms(tap,.06,.10),afterRelease:rms(pull,.61,.8),
   finite:[pull,push,quiet,loud,tap,chord].every(a=>a.every(Number.isFinite)),
   chordPeak:chord.reduce((m,x)=>Math.max(m,Math.abs(x)),0),
  };
 },score);
 assert.ok(Math.abs(m.violinGate-m.bandoneonGate)<1e-8,JSON.stringify(m));
 assert.ok(m.scoreTapSounds>.005&&m.scoreTapTail<1e-7,JSON.stringify(m));
 assert.equal(m.before,0);
 assert.ok(m.on>.005&&m.steady>.02,JSON.stringify(m));
 assert.ok(m.earlyLevel>m.steady*.70,JSON.stringify(m));
 assert.ok(m.fundamental>10*m.offPitch&&m.octave>.015,JSON.stringify(m));
 assert.ok(m.steadyMix>m.earlyMix*1.14,JSON.stringify(m));
 assert.ok(m.loudMix>m.quietMix*1.07&&m.loud>2*m.quiet,JSON.stringify(m));
 assert.ok(m.spectralDifference>.012,JSON.stringify(m));
 assert.ok(m.highShortSheen>m.highLongSheen*1.16,JSON.stringify(m));
 assert.ok(m.tapOn>.015&&m.afterTap<1e-7&&m.afterRelease<1e-7,JSON.stringify(m));
 assert.ok(m.finite&&m.chordPeak<1&&m.chordPeak>.15,JSON.stringify(m));
});
