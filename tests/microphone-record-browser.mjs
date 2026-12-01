// Production browser acceptance for the microphone Record entry point.
import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {chromium} from 'playwright';
import {preview} from 'vite';

let server,browser,origin;
before(async()=>{
 server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 origin=`http://127.0.0.1:${server.httpServer.address().port}`;
 browser=await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{}),
  args:['--autoplay-policy=no-user-gesture-required'],
 });
});
after(async()=>{try{await browser?.close();}finally{await server?.close();}});
async function openRecord(t,initialSignal=true){
 const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 await context.addInitScript(({initialSignal})=>{
  window.outputPeaks=[];
  const outputs=new WeakMap();
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(destination,...args){
   const result=connect.call(this,destination,...args);
   if(destination instanceof AudioDestinationNode){
    let analyser=outputs.get(this.context);
    if(!analyser){
     analyser=this.context.createAnalyser();
     outputs.set(this.context,analyser);
     setInterval(()=>{
      const buf=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(buf);
      window.outputPeaks.push(buf.reduce((peak,x)=>Math.max(peak,Math.abs(x)),0));
     },16);
    }
    connect.call(this,analyser,...args);
   }
   return result;
  };
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   const ctx=new AudioContext(),output=ctx.createMediaStreamDestination(),osc=ctx.createOscillator(),gain=ctx.createGain();
   osc.frequency.value=440;gain.gain.value=initialSignal?.18:0;
   window.beginTestPitch=()=>{gain.gain.value=.18;};
   osc.connect(gain);gain.connect(output);osc.start();await ctx.resume();
   const track=output.stream.getAudioTracks()[0],stop=track.stop.bind(track);
   track.stop=()=>{stop();void ctx.close();};
   return output.stream;
  }});
 },{initialSignal});
 const page=await context.newPage();
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.goto(origin);
 await button('Open project file').click();
 const song={version:1,title:'Microphone meter',bpm:180,beats:3,profile:'traditional',
  instruments:['Voice','Piano'],bars:[{section:'A',melody:[],chord:'Am'}],
  roles:{A:{Voice:'melody',Piano:'chords'}},protectedBars:{},
  generatedScore:{Voice:[],Piano:[{pitch:48,start:0,duration:1.75,velocity:95,gate:1}]}};
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'microphone-meter.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(song)),
 });
 await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Note editor',exact:true}).click();
 await page.getByRole('tab',{name:'Record',exact:true}).click();
 await page.getByRole('combobox',{name:'Recording input'}).selectOption('microphone');
 return {page,button,guide:page.getByLabel('Visual recording metronome')};
}

test('Microphone Record has a truly silent 3/4 count-in, large beat guide, and a stoppable audition by Play',async t=>{
 const {page,button,guide}=await openRecord(t);
 await button('Full-screen recording').click();
 await button('Record silently').click();
 await guide.getByText('Count-in · Get ready').waitFor();
 assert.equal(await guide.locator('.recording-beat-cell').count(),3);
 assert.ok((await guide.boundingBox()).height>=75,'beat guide is large on a phone');
 await guide.locator('[aria-current=step]').filter({hasText:'2'}).waitFor();
 await guide.getByText('Recording · Measure 1').waitFor();
 await button('Record silently').waitFor();
 assert.equal(await guide.count(),0);
 assert.equal(await page.evaluate(()=>Math.max(0,...window.outputPeaks)),0,'no count-in chord, click, backing, or mic passthrough');
 const audition=button('Audition take');
 await audition.click();
 await button('Stop take audition').waitFor();
 assert.equal(await audition.count(),0);
 assert.equal(await button('Stop take audition').evaluate(el=>el.previousElementSibling.getAttribute('aria-label')),'Play arrangement');
 await button('Stop take audition').click();
 assert.equal(await audition.isEnabled(),true);
});

test('Headphone click and backing are independently available and off when headphones are disarmed',async t=>{
 const {page,button,guide}=await openRecord(t);
 await button('Headphones').click();
 const backing=page.getByRole('checkbox',{name:'Backing track',exact:true});
 const click=page.getByRole('checkbox',{name:'Audible metronome',exact:true});
 await backing.uncheck(); // click only
 for(const mode of ['click','backing','both','off']){
  if(mode==='backing'){await backing.check();await click.uncheck();}
  if(mode==='both')await click.check();
  if(mode==='off')await button('Headphones').click();
  await page.waitForTimeout(175);
  await page.evaluate(()=>window.outputPeaks.length=0);
  const label=mode==='off'?'Record silently':'Record and play';
  await button(label).click();
  await guide.getByText('Count-in · Get ready').waitFor();
  if(mode==='off')await page.evaluate(()=>window.outputPeaks.length=0);
  assert.equal(await button('Headphones').isDisabled(),true);
  await guide.getByText('Recording · Measure 1').waitFor();
  await button(label).waitFor();
  const peak=await page.evaluate(()=>Math.max(0,...window.outputPeaks));
  if(mode==='off')assert.equal(peak,0,'disarming headphones returns to silence');
  else assert.ok(peak>.005,`${mode} should reach the actual audio destination`);
 }
});

test('Note Editor microphone review retains off-grid Raw timing while Draft and Snapped use the grid',async t=>{
 const {page,button,guide}=await openRecord(t,false);
 await button('Full-screen recording').click();
 const dialog=page.getByRole('dialog',{name:'Full-screen recording',exact:true});
 const settings=dialog.locator('summary[aria-label="Recording settings"]');
 await settings.click();
 await dialog.getByRole('combobox',{name:'Note start grid',exact:true}).selectOption('1');
 await settings.click();
 await button('Count-in on').click();
 await button('Record silently').click();
 await guide.getByText('Recording · Measure 1').waitFor();
 await page.waitForTimeout(140);
 await page.evaluate(()=>window.beginTestPitch());
 await button('Record silently').waitFor();
 await button('Stop and review recorded notes').click();
 const roll=page.getByRole('region',{name:'Scrollable recording piano roll'});
 const timing=()=>roll.locator('.take-roll-note').first().getAttribute('aria-label');
 const draft=await timing();
 assert.match(draft,/, beat [123],/);
 await button('Raw').click();
 const raw=await timing();
 // The browser scheduling phase can move the first pitch frame to a later
 // beat under CI load. Raw must be fractional, independent of which beat.
 const rawBeat=Number(/, beat ([0-9.]+),/.exec(raw)?.[1]);
 assert.ok(rawBeat>1&&rawBeat<4&&!Number.isInteger(rawBeat),raw);
 assert.notEqual(raw,draft);
 await button('Snapped').click();
 assert.equal(await timing(),draft);
});

test('Imported microphone Raw is unchanged by rhythm settings; Snapped follows a 3/4 tango target',async t=>{
 const {page,button}=await openRecord(t,false);
 const frames=Array.from({length:6},(_,i)=>({
  timeSeconds:i*.05,beat:.44+i*.1,midi:69,frequencyHz:440,clarity:.99,levelDbfs:-42,
  sensitivityPercent:70,tempoBpm:120,latencyCorrectionMs:0,
 }));
 await page.getByLabel('Load raw microphone pitch JSON').setInputFiles({
  name:'raw-take.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({
   format:'tango-arranger-raw-pitch',version:1,mode:'recording',instrument:'Voice',beatsPerMeasure:3,
   measures:{from:1,to:1},tempoBpm:120,recordingSpeed:1,soundingTransposeSemitones:0,sampleRateHz:48000,frames,
  })),
 });
 await page.getByText('Loaded the raw pitch timeline locally.',{exact:false}).waitFor();
 await page.locator('.capture-draft-review > summary').click();
 await button('Raw').click();
 const roll=page.getByRole('region',{name:'Scrollable recording piano roll'});
 const timing=()=>roll.locator('.take-roll-note').first().getAttribute('aria-label');
 const raw=await timing();
 assert.match(raw,/, beat 1\.44,/);
 const settings=page.locator('.capture-review-settings');
 await settings.locator('summary').click();
 await settings.getByRole('combobox',{name:'Rhythm target',exact:true}).selectOption('offbeat');
 await button('Detect rhythmic pattern').click();
 assert.match(await settings.getByRole('status').textContent(),/Closest rhythm templates:/);
 assert.equal(await timing(),raw);
 await button('Snapped').click();
 assert.match(await timing(),/, beat 1\.375,/);
 await settings.getByRole('combobox',{name:'Note start grid',exact:true}).selectOption('0');
 await settings.getByRole('combobox',{name:'Expected subdivision',exact:true}).selectOption('0.5');
 assert.match(await timing(),/, beat 1\.5,/);
 await button('Raw').click();
 assert.equal(await timing(),raw);
});

test('A silent microphone take leaves the editor ready to record again without inventing notes',async t=>{
 const {page,button,guide}=await openRecord(t,false);
 await button('Full-screen recording').click();
 await button('Count-in on').click();
 await button('Record silently').click();
 await guide.getByText('Recording · Measure 1').waitFor();
 await button('Record silently').waitFor();
 assert.equal(await button('Audition take').isDisabled(),true);
 await button('Stop and review recorded notes').click();
 assert.match(await page.locator('.capture-draft-review > summary').textContent(),/0 draft notes/);
 assert.equal(await button('Raw').isDisabled(),true);
});
