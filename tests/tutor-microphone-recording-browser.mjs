// Production browser acceptance: npm run build first.
import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {chromium} from 'playwright';
import {preview} from 'vite';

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
  const pitchAtStart=new WeakMap();
  const originalSet=AudioParam.prototype.setValueAtTime;
  AudioParam.prototype.setValueAtTime=function(value,at){
   if(!pitchAtStart.has(this))pitchAtStart.set(this,value);
   return originalSet.call(this,value,at);
  };
  const original=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(at){
   window.outputTones.push({at,hz:pitchAtStart.get(this.frequency)??this.frequency.value});
   return original.call(this,at);
  };
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   const ctx=new AudioContext(),sink=ctx.createMediaStreamDestination(),voice=ctx.createOscillator(),gain=ctx.createGain();
   voice.frequency.value=392;gain.gain.value=.15;
   voice.connect(gain);gain.connect(sink);
   original.call(voice,0);await ctx.resume();
   return sink.stream;
  }});
 });
 const project={
  version:1,title:'Tutor mic recording acceptance',bpm:180,beats:3,profile:'traditional',
  instruments:['Voice I','Piano'],bars:[{section:'A',melody:[],chord:'C'}],
  roles:{A:{'Voice I':'melody',Piano:'accompaniment'}},protectedBars:{},transposeSemitones:0,
  generatedScore:{'Voice I':[{start:0,duration:3,pitch:67,source:'manual'}],Piano:[{start:0,duration:2,pitch:60,source:'manual'}]}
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
 const record=()=>controls.getByRole('button',{name:'Record for feedback',exact:true}).click();
 const guide=page.getByLabel('Visual recording metronome',{exact:true});
 const headphones=controls.getByRole('button',{name:'Headphones',exact:true});
 const tones=()=>page.evaluate(()=>window.outputTones);
 const clear=()=>page.evaluate(()=>{window.outputTones=[]});
 assert.equal(await headphones.getAttribute('aria-pressed'),'false');
 assert.equal(await page.getByLabel('Audible metronome',{exact:true}).count(),0);
 await record();
 await guide.getByText('Count-in · Get ready',{exact:true}).waitFor();
 assert.equal(await guide.locator('.recording-beat-cell').count(),3);
 assert.ok((await guide.boundingBox()).height>=65,'The pulse must be large enough on a phone');
 assert.ok(await controls.evaluate(el=>el.getBoundingClientRect().right<=document.documentElement.clientWidth),'Controls must fit on a phone');
 await guide.getByText('Recording · Measure 1',{exact:true}).waitFor();
 await guide.waitFor({state:'hidden'});
 assert.deepEqual(await tones(),[],'Neither count-in nor take may beep by default');
 const audition=controls.getByRole('button',{name:'Audition detected notes',exact:true});
 assert.ok(await controls.evaluate(el=>el.getBoundingClientRect().right<=document.documentElement.clientWidth),
  'With the audition button present, transport still fits on a phone');
 await audition.click();
 await page.waitForFunction(()=>window.outputTones.some(t=>Math.abs(t.hz-392)<10));
 await controls.getByRole('button',{name:'Stop take audition',exact:true}).click();
 await audition.waitFor();
 await clear();
 await headphones.click();
 const backing=page.getByLabel('Backing track',{exact:true}),click=page.getByLabel('Audible metronome',{exact:true});
 await backing.uncheck();
 await record();
 await guide.getByText('Count-in · Get ready',{exact:true}).waitFor();
 assert.ok(await click.isDisabled());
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
 assert.equal(both.length,7);
 const piano=both.find(t=>Math.abs(t.hz-262.815)<1);
 assert.ok(piano&&both.some(t=>t.hz===1050&&Math.abs(t.at-piano.at)<.003),'Backing starts on the same downbeat as the click');
 assert.deepEqual(errors,[]);
});
