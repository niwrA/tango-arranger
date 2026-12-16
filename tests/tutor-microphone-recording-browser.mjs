// Production browser acceptance: npm run build first.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {after,before,test} from 'node:test';
import {chromium} from 'playwright';
import {preview} from 'vite';

const model=JSON.parse(await readFile(new URL('../.capability-studio/workspace.json',import.meta.url),'utf8'));
const oneMatched=model.journeys.find(journey=>journey.id==='tango.readPracticeDetectionScore')
 .scenarios.find(scenario=>scenario.name==='One expected note matched').expected.evaluate.output.result;

let server,browser,origin;
before(async()=>{
 server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 origin='http://127.0.0.1:'+server.httpServer.address().port;
 browser=await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{}),
  args:['--autoplay-policy=no-user-gesture-required']
 });
});
after(async()=>{try{await browser?.close();}finally{await server?.close();}});

test('Tutor mic take has a silent 3/4 guide, independent headphone click and backing, and transport audition',async t=>{
 const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage();
 page.setDefaultTimeout(9000);
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.addInitScript(()=>{
  window.outputTones=[];
  window.practiceMicTracks=[];
  const outputs=new WeakMap();
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(destination,...inputs){
   outputs.set(this,{destination,input:inputs[1]??0});
   return connect.call(this,destination,...inputs);
  };
  const pitchAtStart=new WeakMap();
  const originalSet=AudioParam.prototype.setValueAtTime;
  AudioParam.prototype.setValueAtTime=function(value,at){
   if(!pitchAtStart.has(this))pitchAtStart.set(this,value);
   return originalSet.call(this,value,at);
  };
  const original=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(at){
   let edge=outputs.get(this),pan=0,route='center';
   for(let hops=0;edge&&hops<8;hops++,edge=outputs.get(edge.destination)){
    if(edge.destination instanceof ChannelMergerNode){pan=edge.input===0?-1:1;route='merger';break;}
   }
   window.outputTones.push({at,wall:performance.now()+(at-this.context.currentTime)*1000,hz:pitchAtStart.get(this.frequency)??this.frequency.value,pan,route});
   return original.call(this,at);
  };
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   const ctx=new AudioContext(),sink=ctx.createMediaStreamDestination(),voice=ctx.createOscillator(),gain=ctx.createGain();
   voice.frequency.value=392;gain.gain.value=.15;
   window.micPitch=(frequency)=>{voice.frequency.value=frequency||392;gain.gain.value=frequency?.15:0;};
   voice.connect(gain);gain.connect(sink);
   original.call(voice,0);await ctx.resume();
   window.practiceMicTracks.push(...sink.stream.getTracks());
   return sink.stream;
  }});
 });
 const project={
  version:1,title:'Tutor mic recording acceptance',bpm:180,beats:3,profile:'traditional',
  instruments:['Voice I','Piano'],bars:[{section:'A',melody:[],chord:'C'},{section:'B',melody:[],chord:'G'}],
  roles:{A:{'Voice I':'melody',Piano:'accompaniment'}},protectedBars:{},transposeSemitones:0,
  generatedScore:{'Voice I':[{start:0,duration:3,pitch:67,gate:.5,source:'manual'},{start:3,duration:3,pitch:69,source:'manual'}],Piano:[{start:0,duration:2,pitch:60,source:'manual'}]}
 };
 await page.goto(origin);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'tutor-mic-fixture.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
 });
 await button('Tango Arranger home').click();
 await button('Choose your part').click();
 await page.getByRole('group',{name:'Choose instrument',exact:true}).getByRole('button',{name:/Voice/}).click();
 const controls=page.getByRole('group',{name:'Exercise playback and recording',exact:true});
 const section=page.getByRole('combobox',{name:'Select practice section',exact:true});
 const settings=page.locator('.learn-settings-toggle');
 const modal=page.getByRole('dialog',{name:'Practice settings',exact:true});
 const score=page.locator('.learn-guide');
 await section.selectOption('1');
 const sectionFace=page.locator('.learn-range-settings .section-range-dropdown > span');
 assert.deepEqual(await sectionFace.allTextContents(),['B','▾'],'Only the selected section and arrow are printed');

 await score.getByText(/measures 2–2/).waitFor();
 await section.selectOption('0');
 await score.getByText(/measures 1–1/).waitFor();
 for(const viewport of [{width:1024,height:768},{width:390,height:844}]){
  await page.setViewportSize(viewport);
  const old=await score.boundingBox();
  await settings.click();
  await modal.waitFor();
  assert.ok(await modal.evaluate(el=>el.matches(':modal')&&el.contains(document.activeElement)));
  assert.deepEqual(await score.boundingBox(),old,'Settings do not reflow the score');
  assert.ok(await modal.evaluate(el=>el.getBoundingClientRect().right<=document.documentElement.clientWidth));
  await page.keyboard.press('Escape');
  await modal.waitFor({state:'hidden'});
  assert.ok(await settings.evaluate(el=>el===document.activeElement));
 }

 const tunerButton=button('Switch to automatic chromatic tuner');
 await tunerButton.click();
 assert.ok(await score.isVisible(),'Tuning leaves the selected score visible');
 assert.ok(await section.isVisible(),'The section picker stays accessible during tuning');
 assert.ok(await controls.getByRole('button',{name:'Listen to notes',exact:true}).isVisible());

 const tuner=page.getByRole('region',{name:'Automatic chromatic tuner',exact:true});
 await tuner.getByText('Start microphone to tune',{exact:true}).waitFor();
 await button('Start microphone').click();
 const pitchMeter=tuner.getByRole('meter',{name:'Pitch deviation from nearest chromatic note',exact:true});
 await page.evaluate(()=>window.micPitch(389));
 await tuner.getByText('Tune up',{exact:true}).waitFor();
 assert.ok(Number(await pitchMeter.getAttribute('aria-valuenow')) < -5);
 await page.evaluate(()=>window.micPitch(398));
 await tuner.getByText('Tune down',{exact:true}).waitFor();
 await page.evaluate(()=>window.micPitch(393.78));
 await tuner.getByText('In tune',{exact:true}).waitFor();
 await page.evaluate(()=>window.micPitch(0));
 await tuner.getByText('Listening…',{exact:true}).waitFor();
 assert.equal(await pitchMeter.getAttribute('aria-valuenow'),null);
 const autoStripHeight=(await tuner.locator('.learn-active-bars').boundingBox()).height;

 await page.evaluate(()=>window.micPitch(392));
 await button('Switch to score-note tuner').click();
 const practiceStrip=page.getByRole('region',{name:'Target-aware pitch tuner',exact:true}).locator('.learn-active-bars');
 assert.equal((await practiceStrip.boundingBox()).height,autoStripHeight,'Tune replaces the meter in the same-height strip');

 const record=()=>controls.getByRole('button',{name:'Record for feedback',exact:true}).click();
 const guide=page.getByLabel('Visual recording metronome',{exact:true});
 const headphones=controls.getByRole('button',{name:'Headphones',exact:true});
 const tones=()=>page.evaluate(()=>window.outputTones);
 const clear=()=>page.evaluate(()=>{window.outputTones=[]});
 assert.equal(await headphones.getAttribute('aria-pressed'),'false');
 assert.equal(await page.getByLabel('Audible metronome',{exact:true}).count(),0);
 await record();
 await guide.getByText('Count-in · Get ready',{exact:true}).waitFor();
 const panel=score.locator('.learn-score-panel');
 await panel.getByLabel('Visual recording metronome',{exact:true}).waitFor();
 assert.equal(await guide.count(),1,'Silent recording places one beat guide beside the engraved score');
 await page.evaluate(()=>{
  window.scoreBeatSamples=[];
  function sample(){
   const panel=document.querySelector('.learn-score-panel'),guide=panel?.querySelector('.recording-beat');
   if(guide?.querySelector('[role=status]')?.textContent?.startsWith('Recording ·')){
    const beat=Number(guide.querySelector('[aria-current=step] strong')?.textContent);
    const selected=!!panel.querySelector('.score-note-selected');
    const flash=panel.dataset.scoreBeat??null;
    const activeStroke=panel.querySelector('.score-measure-active .vf-stave path');
    window.scoreBeatSamples.push({beat,selected,flash,stroke:activeStroke&&getComputedStyle(activeStroke).stroke});
   }
   if(guide)requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
 });

 assert.equal(await guide.locator('.recording-beat-cell').count(),3);
 assert.ok(await section.isDisabled(),'Recording freezes the exercise section');
 assert.ok((await guide.boundingBox()).height>=65,'The pulse must be large enough on a phone');
 assert.ok(await controls.evaluate(el=>el.getBoundingClientRect().right<=document.documentElement.clientWidth),'Controls must fit on a phone');
 await guide.getByText('Recording · Measure 1',{exact:true}).waitFor();
 assert.ok((await guide.boundingBox()).height<60,'A compact beat strip should leave room for the score');
 await guide.waitFor({state:'hidden'});
 const visualFrames=await page.evaluate(()=>window.scoreBeatSamples);
 assert.deepEqual([...new Set(visualFrames.map(f=>f.beat))],[1,2,3],'All silent beats are visible alongside the score');
 const downbeat=visualFrames.find(f=>f.flash==='downbeat');
 assert.equal(downbeat?.beat,1);
 assert.ok(downbeat?.selected,'The on-beat notehead and downbeat are highlighted in the same frame');
 assert.ok(['rgb(173, 98, 0)','rgb(255, 207, 116)'].includes(downbeat?.stroke),
  'The downbeat accent reaches the staff itself');
 assert.ok(visualFrames.some(f=>f.flash==='pulse'&&!f.selected),'Staff rhythm remains visible over rests');
 assert.deepEqual(await tones(),[],'Neither count-in nor take may beep by default');
 const audition=controls.getByRole('button',{name:'Audition detected notes',exact:true});
 assert.ok(await controls.evaluate(el=>el.getBoundingClientRect().right<=document.documentElement.clientWidth),
  'With the audition button present, transport still fits on a phone');
 await audition.click();
 await page.waitForFunction(()=>window.outputTones.some(t=>Math.abs(t.hz-392)<10));
 await controls.getByRole('button',{name:'Stop take audition',exact:true}).click();
 await audition.waitFor();
 const review=page.getByRole('region',{name:'Feedback from your last recording',exact:true});
 await review.getByRole('heading',{name:'Review take'}).waitFor();
 const scorecard=review.getByRole('region',{name:'Practice score',exact:true});
 await scorecard.getByText(oneMatched.percent+'%',{exact:true}).waitFor();
 await scorecard.getByRole('heading',{name:oneMatched.matched+' of '+oneMatched.expected+' expected pitches matched'}).waitFor();
 const categories=scorecard.getByRole('list',{name:'Detection counts',exact:true});
 assert.equal(await categories.getByRole('listitem').count(),5);
 for(const [key,label] of Object.entries({matched:'Pitch matched',wrong:'Wrong pitch',missed:'No detection',unresolved:'Repeat unresolved',extra:'Extra detection'})){
  const item=categories.getByRole('listitem').filter({hasText:label});
  assert.equal(await item.locator('strong').innerText(),String(oneMatched[key]));
 }
 await scorecard.getByText('Personal best set',{exact:true}).waitFor();
 await review.getByText('Reference: Tango sounding lengths.',{exact:false}).waitFor();
 const reference=review.getByRole('button',{name:/expected G4/});
 assert.match(await reference.getAttribute('style'),/1\.5 \* var\(--beat-width\)/);

 assert.equal(await review.locator('.practice-trace-track').count(),0);
 for(const viewport of [{width:1024,height:768},{width:390,height:844}]){
  await page.setViewportSize(viewport);
  assert.ok(await review.evaluate(el=>el.getBoundingClientRect().right<=document.documentElement.clientWidth),
   'Review stays inside both tablet and phone widths');
  assert.ok(await review.getByRole('region',{name:'Scrollable measure timeline'}).isVisible());
  assert.ok(await scorecard.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'The scorecard fits without clipping');
 }

 // The exercise range can change without rewriting or discarding the prior take.
 await review.getByRole('button',{name:'Close recording results',exact:true}).click();
 await section.selectOption('1');
 await score.getByText(/measures 2–2/).waitFor();
 await button('Show last recording').click();
 await review.getByRole('button',{name:'Measure 1',exact:true}).waitFor();
 assert.equal(await review.getByRole('button',{name:'Measure 2',exact:true}).count(),0);
 await review.getByRole('button',{name:'Close recording results',exact:true}).click();
 let rejectedReplacement='';
 page.once('dialog',async dialog=>{rejectedReplacement=dialog.message();await dialog.dismiss();});
 await record();
 assert.match(rejectedReplacement,/unexported practice take/i);
 assert.ok(!await guide.count(),'Declining replacement does not start another recording');
 await button('Show last recording').click();
 await review.getByText('More review options',{exact:true}).click();
 await review.getByRole('button',{name:'Note details',exact:true}).click();
 await review.getByRole('cell',{name:'1 · 1.00',exact:true}).waitFor();
 await review.getByRole('button',{name:'Timeline',exact:true}).click();
 await review.getByText('More review options',{exact:true}).click();
 await review.getByRole('button',{name:'Close recording results',exact:true}).click();
 await section.selectOption('0');
 await score.getByText(/measures 1–1/).waitFor();
 await button('Show last recording').click();
 // The rest of the scenario intentionally records several more takes.
 page.on('dialog',async dialog=>{assert.match(dialog.message(),/unexported practice take/i);await dialog.accept();});

 await review.getByText('Pitch and timing details',{exact:true}).click();
 await review.locator('.practice-trace-track').waitFor();
 await review.getByText('Pitch and timing details',{exact:true}).click();
 await review.getByText('More review options',{exact:true}).click();
 const exportButton=review.getByRole('button',{name:'Export take JSON',exact:true});
 const [download]=await Promise.all([page.waitForEvent('download'),exportButton.click()]);
 const take=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.deepEqual(take.measureRange,{from:1,to:1,beatsPerMeasure:3});
 assert.equal(take.postprocessOptions.releaseMode,'level-aware');
 assert.equal(take.postprocessOptions.onsetGridBeats,0);
 assert.equal(take.postprocessOptions.durationGridBeats,0);
 assert.ok(take.pitchFrames.length>20&&take.pitchFrames.every(frame=>Number.isFinite(frame.releaseDbfs)));
 await review.getByRole('button',{name:'Stereo compare',exact:true}).click();
 assert.ok(await page.evaluate(()=>window.practiceMicTracks.length>0&&window.practiceMicTracks.every(t=>t.readyState==='ended')),
  'Selecting Stereo compare releases microphone capture before playback');
 await clear();
 await review.getByRole('button',{name:'Measure 1',exact:true}).click();
 await review.locator('.practice-playhead').waitFor();
 const comparison=await tones();
 assert.ok(comparison.some(t=>t.pan===-1&&Math.abs(t.hz-393.78)<.5),'Reference is routed left in stereo');
 assert.ok(comparison.some(t=>t.pan===1&&Math.abs(t.hz-392)<10),'The detected note is routed right');
 assert.ok(comparison.every(t=>t.route==='merger'&&t.pan!==0),'Stereo comparison uses two explicit channels without centered output');
 await review.getByRole('button',{name:'Stop review playback',exact:true}).click();
 await review.locator('.practice-playhead').waitFor({state:'hidden'});
 await review.getByRole('checkbox',{name:'Loop',exact:true}).check();
 await clear();
 await review.getByRole('button',{name:'Play review',exact:true}).click();
 await page.waitForFunction(()=>window.outputTones.filter(t=>t.pan===-1).length>=2);
 const loopStart=(await tones()).filter(t=>t.pan===-1);
 assert.ok(Math.abs(loopStart[1].at-loopStart[0].at-1)<.01,'Repeats on the same captured bar clock');
 await review.getByRole('button',{name:'Close recording results',exact:true}).click();
 await review.waitFor({state:'hidden'});
 await clear();
 await record();
 await guide.waitFor();
 await guide.waitFor({state:'hidden'});
 await review.waitFor();
 await scorecard.getByText('tied',{exact:false}).waitFor();
 await review.getByRole('button',{name:'Close recording results',exact:true}).click();
 await settings.click();
 await modal.getByLabel('Recording expected note duration').selectOption('written');
 await modal.getByRole('button',{name:'Close practice settings',exact:true}).click();
 await record();
 await guide.waitFor();
 await guide.waitFor({state:'hidden'});
 await review.getByText('Reference: written lengths.',{exact:false}).waitFor();
 assert.match(await reference.getAttribute('style'),/3 \* var\(--beat-width\)/);
 await scorecard.getByText('Personal best set',{exact:true}).waitFor();
 await review.getByRole('button',{name:'Close recording results',exact:true}).click();
 await clear();

 await headphones.click();
 const backing=page.getByLabel('Backing track',{exact:true}),click=page.getByLabel('Audible metronome',{exact:true});
 await backing.uncheck();
 await record();
 await guide.getByText('Count-in · Get ready',{exact:true}).waitFor();
 assert.ok(await click.isDisabled());
 assert.equal(await panel.getByLabel('Visual recording metronome',{exact:true}).count(),0,'Audible mode keeps the compact guide outside the score');
 await page.waitForFunction(()=>window.outputTones.some(t=>t.hz===1050));
 await guide.getByText('Recording · Measure 1',{exact:true}).waitFor();
 await guide.waitFor({state:'hidden'});
 const clickOnly=await tones();
 assert.deepEqual(clickOnly.map(t=>t.hz),[1050,740,740,1050,740,740]);
 assert.ok(clickOnly.slice(1).every((note,i)=>Math.abs(note.at-clickOnly[i].at-1/3)<.03));
 await clear();
 await click.uncheck();
 await backing.check();
 await record();
 await guide.getByText('Count-in · Get ready',{exact:true}).waitFor();
 assert.deepEqual(await tones(),[],'Backing only does not play in the count-in');
 await guide.getByText('Recording · Measure 1',{exact:true}).waitFor();
 await guide.waitFor({state:'hidden'});
 const backingOnly=await tones();
 assert.equal(backingOnly.length,1,'Exclude the learner’s own part from the backing');
 assert.ok(Math.abs(backingOnly[0].hz-262.815)<1,`Piano backing plays in the range, got ${backingOnly[0].hz} Hz`);
 await clear();
 await click.check();
 await record();
 await guide.getByText('Count-in · Get ready',{exact:true}).waitFor();
 await guide.getByText('Recording · Measure 1',{exact:true}).waitFor();
 await guide.waitFor({state:'hidden'});
 const both=await tones();
 assert.ok(await page.evaluate(()=>window.practiceMicTracks.every(t=>t.readyState==='ended')),
  'Completed headphone recording releases capture before review');
 assert.equal(both.length,7);
 const piano=both.find(t=>Math.abs(t.hz-262.815)<1);
 assert.ok(piano&&both.some(t=>t.hz===1050&&Math.abs(t.at-piano.at)<.003),'Backing starts on the same downbeat as the click');
 // Simulate a route without usable timestamps whose output reports 340 ms latency.
 await page.evaluate(()=>{
  Object.defineProperties(AudioContext.prototype,{
   getOutputTimestamp:{configurable:true,value:()=>({contextTime:0,performanceTime:0})},
   baseLatency:{configurable:true,get:()=>.1},
   outputLatency:{configurable:true,get:()=>.24},
  });
 });
 await page.locator('.learn-settings-toggle').click();
 const offsetDialog=page.getByRole('dialog',{name:'Practice settings',exact:true});
 const sync=offsetDialog.getByLabel('Headphone sync offset (ms)',{exact:true});
 await sync.fill('120');await sync.press('Tab');
 await offsetDialog.getByRole('button',{name:'Close practice settings'}).click();
 await clear();await record();
 const firstCue=await page.waitForFunction(()=>{
  const beat=document.querySelector('.recording-beat.is-count-in [aria-current=step]');
  const click=window.outputTones.find(t=>t.hz===1050);
  return beat?.querySelector('strong')?.textContent==='1'&&click?performance.now()-click.wall:false;
 });
 const delay=await firstCue.jsonValue();
 assert.ok(delay>=390&&delay<580,`Expected a 460ms output/offset delay, saw ${delay.toFixed(1)} ms`);
 await controls.getByRole('button',{name:'Cancel recording',exact:true}).click();
 await guide.waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);
});
