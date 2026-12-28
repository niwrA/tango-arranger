import "./offline-launch-browser.mjs";
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import JSZip from 'jszip';
import {chromium} from 'playwright';
import {createServer,preview} from 'vite';

test('Import a pinned offline setlist, reopen after reload and navigate without backend', {timeout:180_000},async t=>{
 const old=process.env.VITE_BACKEND_ORIGIN;
 process.env.VITE_BACKEND_ORIGIN='';
 t.after(()=>{if(old===undefined)delete process.env.VITE_BACKEND_ORIGIN;else process.env.VITE_BACKEND_ORIGIN=old;});
 const server=await createServer({server:{host:'localhost',port:0,strictPort:true}});
 t.after(()=>server.close());await server.listen();
 const origin='http://localhost:'+server.httpServer.address().port;
 const browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 t.after(()=>browser.close());
 const context=await browser.newContext({serviceWorkers:'block',permissions:['microphone'],acceptDownloads:true});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const zip=new JSZip();
 const songs=[];
 for(const [name,title] of [['mariposita.tango.zip','Mariposita'],['tigre-viejo-bowed-expression.tango.zip','Tigre Viejo']]){
  const bytes=await readFile(new URL('../src/presets/'+name,import.meta.url));
  zip.file(name,bytes);songs.push({id:randomUUID(),title,file:name,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 const manifest={version:1,bandId:randomUUID(),setlistId:randomUUID(),name:'Offline rehearsal',revision:2,songs:[songs[0],songs[0],songs[1]]};
 async function archive(changes={}){
  zip.file('setlist.json',JSON.stringify({...manifest,...changes}));
  return zip.generateAsync({type:'nodebuffer',compression:'STORE'});
 }
 const buffer=await archive();
 const oldBuffer=await archive({revision:1});
 const alternative=await archive({songs:[songs[1],songs[0],songs[0]]});
 const page=await context.newPage();page.setDefaultTimeout(20_000);
 await page.goto(origin);
 const openOffline=async()=>{
  await page.getByRole('navigation',{name:'Workspace sections'}).getByRole('button',{name:'Programme',exact:true}).click();
  await page.getByRole('navigation',{name:'Programme views'}).getByRole('button',{name:'Offline setlists',exact:true}).click();
 };
 await openOffline();
 const panel=page.getByRole('region',{name:'Offline setlists'});
 await panel.getByRole('button',{name:'Import setlist archive'}).waitFor();
 await panel.getByText('Open Tango Arranger while connected before going offline.',{exact:false}).waitFor();
 await panel.locator('input[type=file]').setInputFiles({name:'rehearsal.tango-setlist.zip',mimeType:'application/zip',buffer});
 await panel.getByText('Verified setlist saved on this device.',{exact:false}).waitFor();
 await page.reload();
 await openOffline();
 await panel.getByText('Offline rehearsal',{exact:true}).first().waitFor();
 assert.equal(await panel.getByText(/Revision 2 · 3 songs/).count(),1);
 const rows=panel.locator('.home-song-row');
 const pinTimes=()=>page.evaluate(()=>new Promise((resolve,reject)=>{
  const request=indexedDB.open('tango-arranger-offline-setlists',1);
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{
   const db=request.result;
   const read=db.transaction('setlists','readonly').objectStore('setlists').getAll();
   read.onerror=()=>{db.close();reject(read.error);};
   read.onsuccess=()=>{db.close();resolve(Object.fromEntries(read.result.map(record=>[record.id,record.importedAt])));};
  };
 }));
 async function importBuffer(fileBuffer){
  await panel.locator('input[type=file]').setInputFiles({name:'rehearsal.tango-setlist.zip',mimeType:'application/zip',buffer:fileBuffer});
  await panel.getByRole('status').filter({hasText:/Setlist already saved|Verified setlist saved/}).waitFor();
 }
 await importBuffer(oldBuffer);
 await rows.nth(1).waitFor();
 await rows.first().getByText(/Revision 2 · 3 songs/).waitFor();
 const beforeReimport=await pinTimes();
 await importBuffer(oldBuffer);
 assert.deepEqual(await pinTimes(),beforeReimport,'An exact retry preserves the first saved timestamp');
 assert.match(await panel.getByRole('status').innerText(),/already saved/);
 assert.equal(await rows.count(),2,'An exact reimport does not duplicate an archive');
 await rows.first().getByText(/Revision 2 · 3 songs/).waitFor();
 await importBuffer(alternative);
 const distinct=panel.getByText(/^Different saved copy/);
 await distinct.nth(1).waitFor();
 assert.equal(new Set(await distinct.allTextContents()).size,2,'Same revision copies have distinct visible identities');
 const afterAlternative=await pinTimes();
 assert.equal(Object.keys(afterAlternative).length,3);
 const alternativeId=Object.keys(afterAlternative).find(id=>!(id in beforeReimport));
 const alternativeRow=rows.filter({hasText:alternativeId.slice(0,12)});
 page.once('dialog',dialog=>dialog.accept());
 await alternativeRow.getByRole('button',{name:'Remove archive',exact:true}).click();
 await alternativeRow.waitFor({state:'hidden'});
 assert.deepEqual(await pinTimes(),beforeReimport);
 await context.setOffline(true);
 await rows.first().getByRole('button',{name:'Perform setlist'}).click();
 const nav=page.getByRole('group',{name:'Offline setlist navigation'});
 const scoreTitle=page.locator('.performance-topbar-song-title');
 assert.equal(await page.evaluate(()=>navigator.onLine),false);
 await nav.getByText('Offline rehearsal · 1/3').waitFor();
 await scoreTitle.getByText('Mariposita',{exact:true}).waitFor();
 const playback=page.getByRole('group',{name:'Arrangement playback'});
 const speedSummary=playback.locator('.playback-speed-summary');
 const tempo=playback.getByRole('spinbutton',{name:'Song tempo in beats per minute'});
 async function inspectTempo(expected){
  if(!await tempo.isVisible())await speedSummary.click();
  await tempo.waitFor();
  assert.equal(await tempo.inputValue(),String(expected));
 }
 await inspectTempo(124);
 await tempo.fill('101');
 await tempo.press('Tab');
 await inspectTempo(101);
 await speedSummary.click();
 await nav.getByRole('button',{name:'Next setlist song'}).click();
 await nav.getByText('Offline rehearsal · 2/3').waitFor();
 await scoreTitle.getByText('Mariposita',{exact:true}).waitFor();
 // A repeated publication keeps the working copy within this rehearsal.
 await inspectTempo(101);
 await speedSummary.click();
 await nav.getByRole('button',{name:'Next setlist song'}).click();
 await nav.getByText('Offline rehearsal · 3/3').waitFor();
 await scoreTitle.getByText('Tigre Viejo',{exact:true}).waitFor();
 assert.equal(await nav.getByRole('button',{name:'Next setlist song'}).isDisabled(),true);
 await nav.getByRole('button',{name:'Previous setlist song'}).click();
 await nav.getByText('Offline rehearsal · 2/3').waitFor();
 await scoreTitle.getByText('Mariposita',{exact:true}).waitFor();
 await inspectTempo(101);
 await speedSummary.click();
 await nav.getByRole('button',{name:'Exit setlist'}).click();
 await nav.waitFor({state:'hidden'});
 const home=page.getByRole('button',{name:'Tango Arranger home',exact:true});
 await home.click();
 await openOffline();
 // A new run starts from the published bytes, not the previously edited copy.
 await rows.first().getByRole('button',{name:'Perform setlist'}).click();
 await nav.getByText('Offline rehearsal · 1/3').waitFor();
 await inspectTempo(124);
 await speedSummary.click();
 await nav.getByRole('button',{name:'Exit setlist'}).click();
 await nav.waitFor({state:'hidden'});
 await context.setOffline(false);
 await home.click();
 await openOffline();
 await panel.getByText('Offline rehearsal',{exact:true}).first().waitFor();
 assert.equal(await panel.getByText(/Revision 2 · 3 songs/).count(),1);

 // Practice should retain a common instrument across different arrangements.
 await rows.first().getByRole('button',{name:'Practice setlist'}).click();
 const picker=page.getByRole('group',{name:'Choose instrument'});
 const piano=picker.getByRole('button').filter({hasText:/piano/i}).first();
 await piano.click();
 const focus=page.locator('.instrument-focus-title');
 await focus.getByText(/Practice ·/).waitFor();
 const dialog=page.locator('.instrument-focus-panel.is-learning');
 const partName=await dialog.getAttribute('aria-label');
 const practiceNav=dialog.getByRole('group',{name:'Offline setlist navigation'});
 const next=practiceNav.getByRole('button',{name:'Next setlist song'});
 const previous=practiceNav.getByRole('button',{name:'Previous setlist song'});
 await practiceNav.getByText('Offline rehearsal · 1/3').waitFor();
 assert.equal(await next.isVisible(),true);
 assert.equal(await page.locator('.app-topbar .offline-setlist-navigation').count(),0);
 // Short exercise so a real fake-microphone take can finish in CI.
 await dialog.getByRole('button',{name:'Settings',exact:true}).click();
 const settings=page.getByRole('dialog',{name:'Practice settings'});
 await settings.getByRole('combobox',{name:'Start measure'}).selectOption('1');
 await settings.getByRole('combobox',{name:'End measure'}).selectOption('2');
 await settings.getByRole('button',{name:'Close practice settings'}).click();
 const record=dialog.getByRole('button',{name:'Record for feedback'});
 await record.click();
 const cancel=dialog.getByRole('button',{name:'Cancel recording'});
 await cancel.waitFor();
 await practiceNav.getByText('Finish or cancel recording to change songs.').waitFor();
 assert.equal(await next.isDisabled(),true);
 // Disabled native button cannot be activated by keyboard either.
 // Blur the Record button first; otherwise Enter could intentionally cancel it.
 await cancel.evaluate(button=>button.blur());
 await next.evaluate(button=>button.focus());
 assert.equal(await next.evaluate(button=>document.activeElement===button),false);
 await page.keyboard.press('Enter');
 assert.equal(await cancel.isVisible(),true);
 await practiceNav.getByText('Offline rehearsal · 1/3').waitFor();
 const exportButton=dialog.getByRole('button',{name:'Export take JSON'});
 await dialog.getByRole('region',{name:'Feedback from your last recording'}).waitFor({timeout:60_000});
 const reviewTools=dialog.locator('.learn-review-tools');
 if(!await reviewTools.evaluate(el=>el.open))await reviewTools.locator('summary').click();
 await exportButton.waitFor();
 await page.getByRole('button',{name:'Close recording results'}).click();
 assert.equal(await next.isEnabled(),true);
 // Entry 2 deliberately repeats the same published arrangement.
 let prompt='';
 page.once('dialog',async confirmation=>{prompt=confirmation.message();await confirmation.dismiss();});
 await next.click();
 assert.match(prompt,/unexported take/i);
 await practiceNav.getByText('Offline rehearsal · 1/3').waitFor();
 await dialog.getByRole('button',{name:'Show last recording'}).click();
 if(!await reviewTools.evaluate(el=>el.open))await reviewTools.locator('summary').click();
 await exportButton.waitFor();
 const download=page.waitForEvent('download');
 await exportButton.click();
 assert.equal((await download).suggestedFilename(),'tango-arranger-practice-take.json');
 await page.getByRole('button',{name:'Close recording results'}).click();
 // An exported take no longer requires confirmation.
 await next.click();
 await practiceNav.getByText('Offline rehearsal · 2/3').waitFor();
 assert.equal(await dialog.getAttribute('aria-label'),partName);
 await next.click();
 await practiceNav.getByText('Offline rehearsal · 3/3').waitFor();
 assert.equal(await dialog.getAttribute('aria-label'),partName);
 await previous.click();
 await practiceNav.getByText('Offline rehearsal · 2/3').waitFor();
});

test('Flexible offline programme preserves scoreless stops and practice instrument across a break', {timeout:120_000},async t=>{
 const old=process.env.VITE_BACKEND_ORIGIN;process.env.VITE_BACKEND_ORIGIN='';
 t.after(()=>{if(old===undefined)delete process.env.VITE_BACKEND_ORIGIN;else process.env.VITE_BACKEND_ORIGIN=old;});
 const server=await createServer({server:{host:'localhost',port:0,strictPort:true}});
 t.after(()=>server.close());await server.listen();
 const origin='http://localhost:'+server.httpServer.address().port;
 const browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{});
 t.after(()=>browser.close());
 const context=await browser.newContext({serviceWorkers:'block'});t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const bytes=await readFile(new URL('../src/presets/mariposita.tango.zip',import.meta.url));
 const song={id:randomUUID(),title:'Mariposita',file:'mariposita.tango.zip',sha256:createHash('sha256').update(bytes).digest('hex')};
 const entry=(title,kind,publicationId=null,metadata={})=>({id:randomUUID(),title,kind,publicationId,references:[],notes:null,rhythm:null,bpm:null,countInBy:null,countInMeasures:null,upbeatBeats:null,breakMinutes:null,...metadata});
 const entries=[
  entry('Welcome','announcement',null,{notes:'Say hello to the dancers'}),
  entry('Opening tango','piece',song.id,{rhythm:'tango',bpm:115,countInBy:'Piano',countInMeasures:2,upbeatBeats:0.5}),
  entry('Interval','intermission',null,{breakMinutes:15}),
  entry('Reference vals','piece',null,{rhythm:'vals',bpm:180,references:[{url:'https://example.test/recording',label:'Original recording'}]}),
  entry('Encore','piece',song.id,{rhythm:'tango',bpm:130,countInMeasures:0}),
  entry('Thank the musicians','announcement')
 ];
 const manifest={version:2,bandId:randomUUID(),setlistId:randomUUID(),name:'Mixed offline show',revision:3,songs:[song,song],entries};
 const zip=new JSZip();zip.file(song.file,bytes);zip.file('setlist.json',JSON.stringify(manifest));
 const buffer=await zip.generateAsync({type:'nodebuffer',compression:'STORE'});
 const page=await context.newPage();page.setDefaultTimeout(20_000);
 await page.goto(origin);
 const openOffline=async()=>{
  await page.getByRole('navigation',{name:'Workspace sections'}).getByRole('button',{name:'Programme',exact:true}).click();
  await page.getByRole('navigation',{name:'Programme views'}).getByRole('button',{name:'Offline setlists',exact:true}).click();
 };
 await openOffline();
 const panel=page.getByRole('region',{name:'Offline setlists'});
 await panel.locator('input[type=file]').setInputFiles({name:'mixed.tango-setlist.zip',mimeType:'application/zip',buffer});
 await panel.getByText('Verified setlist saved on this device.',{exact:false}).waitFor();
 await page.reload();await openOffline();
 const row=panel.locator('.home-song-row').filter({hasText:'Mixed offline show'});
 await row.getByText(/Revision 3 · 6 entries · 2 scored pieces/).waitFor();
 await context.setOffline(true);
 await row.getByRole('button',{name:'Perform setlist',exact:true}).click();
 const stop=page.locator('.offline-programme-stop');
 const nav=page.getByRole('group',{name:'Offline setlist navigation',exact:true});
 const next=()=>nav.getByRole('button',{name:'Next setlist song',exact:true}).click();
 const previous=()=>nav.getByRole('button',{name:'Previous setlist song',exact:true}).click();
 await stop.getByText('Welcome',{exact:true}).waitFor();
 await stop.getByText('Say hello to the dancers',{exact:true}).waitFor();
 assert.equal(await page.getByRole('group',{name:'Arrangement playback'}).count(),0,'An announcement is not a fabricated score');
 await next();
 await nav.getByText('Mixed offline show · 2/6',{exact:true}).waitFor();
 await nav.getByText('Opening tango',{exact:true}).waitFor();
 await nav.getByText('tango · 115 BPM · 2 measure(s) count-in · Lead: Piano · 0.5 upbeat beats',{exact:true}).waitFor();
 await page.locator('.performance-topbar-song-title').getByText('Mariposita',{exact:true}).waitFor();
 await next();
 await stop.getByText('Interval',{exact:true}).waitFor();
 await stop.getByText('15 min break',{exact:true}).waitFor();
 assert.equal(await page.getByRole('group',{name:'Arrangement playback'}).count(),0);
 await next();await stop.getByText('Reference vals',{exact:true}).waitFor();
 assert.equal(await stop.getByRole('link',{name:/Original recording/}).getAttribute('href'),'https://example.test/recording');
 await previous();await stop.getByText('Interval',{exact:true}).waitFor();
 await next();await stop.getByText('Reference vals',{exact:true}).waitFor();
 await next();await nav.getByText('Mixed offline show · 5/6',{exact:true}).waitFor();
 await nav.getByText('Encore',{exact:true}).waitFor();
 await nav.getByText('tango · 130 BPM · No count-in',{exact:true}).waitFor();
 await next();await stop.getByText('Thank the musicians',{exact:true}).waitFor();
 await stop.getByRole('button',{name:'Finish programme',exact:true}).click();
 // Vite's development build may lazy-load a practice component, unlike the verified cached shell.
 await context.setOffline(false);
 await row.getByRole('button',{name:'Practice setlist',exact:true}).click();
 await stop.getByText('Welcome',{exact:true}).waitFor();
 await next();
 const picker=page.getByRole('group',{name:'Choose instrument'});
 await picker.getByRole('button').filter({hasText:/piano/i}).first().click();
 const practice=page.locator('.instrument-focus-panel.is-learning');
 await practice.getByRole('group',{name:'Offline setlist navigation'}).getByText('Mixed offline show · 2/6',{exact:true}).waitFor();
 const partName=await practice.getAttribute('aria-label');
 await next();await stop.getByText('Interval',{exact:true}).waitFor();
 await next();await stop.getByText('Reference vals',{exact:true}).waitFor();
 await next();await practice.getByRole('group',{name:'Offline setlist navigation'}).getByText('Mixed offline show · 5/6',{exact:true}).waitFor();
 assert.equal(await practice.getAttribute('aria-label'),partName,'The selected practice instrument survives non-scored occurrences');
});

test('Perform count-in advances the beat strip without moving the selected score measure', {timeout:90_000},async t=>{
 const model=JSON.parse(await readFile(new URL('../.capability-studio/workspace.json',import.meta.url),'utf8'));
 const journey=model.journeys.find(entry=>entry.id==='tango.startScoredPerformance');
 const [pickup,later]=['Pickup has half a beat of rest before its attack','Selected measure ignores opening pickup']
  .map(name=>journey.scenarios.find(scenario=>scenario.name===name));
 const {meterBeats:beats,bpm,totalMeasures,pickupBeats,firstAttackBeat}=pickup.external.request;
 const server=await createServer({server:{host:'localhost',port:0,strictPort:true}});
 t.after(()=>server.close());await server.listen();
 const origin='http://localhost:'+server.httpServer.address().port;
 const browser=await chromium.launch({
  args:['--autoplay-policy=no-user-gesture-required'],
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})
 });
 t.after(()=>browser.close());
 const context=await browser.newContext({serviceWorkers:'block'});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage();page.setDefaultTimeout(7500);
 const button=name=>page.getByRole('button',{name,exact:true});
 const project={
  version:1,title:'Pickup and selected starting bar',bpm,beats,profile:'traditional',
  instruments:['Piano'],bars:Array.from({length:totalMeasures},(_,i)=>({
   section:i<later.external.request.measureIndex?'A':'B',melody:[],chord:'C',
   ...(i===0?{pickupBeats}:{})
  })),
  roles:{A:{Piano:'melody'},B:{Piano:'melody'}},protectedBars:{},transposeSemitones:0,
  generatedScore:{Piano:[
   {start:firstAttackBeat,duration:.5,pitch:60,source:'manual'},
   {start:beats,duration:1,pitch:62,source:'manual'},
   {start:later.external.request.firstAttackBeat,duration:1,pitch:64,source:'manual'}
  ]}
 };
 await page.goto(origin);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'perform-pickup.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
 });
 const playback=page.getByRole('group',{name:'Arrangement playback'});
 await playback.locator('summary[aria-label="Playback tools"]').click();
 await playback.getByRole('combobox',{name:'Playback engine'}).selectOption('synth');
 await button('Show live performance').click();
 const stage=page.getByRole('region',{name:'Performance measure, section and beat'});
 const count=stage.getByRole('status').filter({hasText:'Count-in'});
 const stop=button('Stop arrangement playback');
 const traceStart=()=>stage.evaluate(node=>{
  window.stageTrace=[];
  const observe=()=>{
   const stageStatus=node.querySelector('.performance-beat-display[role="status"]');
   const beats=Array.from(node.querySelectorAll('.performance-beat-strip > span'));
   const record={counting:!!stageStatus,pulse:beats.findIndex(beat=>beat.classList.contains('current'))+1,
    measure:node.querySelector('.performance-seek-index')?.textContent?.split('/')[0]};
   const last=window.stageTrace.at(-1);
   if(!last||JSON.stringify(last)!==JSON.stringify(record))window.stageTrace.push(record);
  };
  window.stageObserver?.disconnect();
  window.stageObserver=new MutationObserver(observe);
  window.stageObserver.observe(node,{attributes:true,childList:true,subtree:true,characterData:true});
  observe();
 });
 async function checkCountIn(playButton,scenario,scoreMeasure,firstScorePulse){
  await traceStart();
  await playButton.click();
  await count.waitFor();
  await count.waitFor({state:'hidden'});
  const trace=await page.evaluate(()=>window.stageTrace);
  const pulses=trace.filter(frame=>frame.counting);
  const expected=scenario.expected.evaluate.output.result;
  assert.deepEqual(pulses.slice(0,expected.countInBeats).map(frame=>frame.pulse),
   Array.from({length:expected.countInBeats},(_,i)=>i+1),'A full preparatory measure is visibly counted');
  assert.ok(pulses.every(frame=>frame.measure===scoreMeasure),'Score stays on the chosen measure during the count');
  assert.equal(trace.find((frame,i)=>!frame.counting&&trace[i-1]?.counting)?.pulse,firstScorePulse,
   'Normal cue starts on the written beat after the count');
  await stop.click();
 }
 await checkCountIn(button('Play arrangement from beginning'),pickup,'Pickup',beats-pickupBeats+1);
 await stage.getByRole('button',{name:'Jump to section B, measure '+(later.external.request.measureIndex+1),exact:true}).click();
 await checkCountIn(button('Play arrangement from selected measure 2'),later,'2',1);
});

// Use the production bundle, no request routing (which would disable HTTP cache).
test('Perform explains first-use audio offline and starts transport after an online warm-up', {timeout:90_000},async t=>{
 const server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 t.after(()=>server.close());
 const origin='http://127.0.0.1:'+server.httpServer.address().port;
 const browser=await chromium.launch({
  args:['--autoplay-policy=no-user-gesture-required'],
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})
 });
 t.after(()=>browser.close());
 const bytes=await readFile(new URL('../src/presets/mariposita.tango.zip',import.meta.url));
 const archive=new JSZip();
 archive.file('score.tango.zip',bytes);
 archive.file('setlist.json',JSON.stringify({version:1,bandId:randomUUID(),setlistId:randomUUID(),name:'Offline audio',revision:1,
  songs:[{id:randomUUID(),title:'Mariposita',file:'score.tango.zip',sha256:createHash('sha256').update(bytes).digest('hex')}]}));
 const buffer=await archive.generateAsync({type:'nodebuffer'});
 for(const warmed of [false,true]){
  const context=await browser.newContext({serviceWorkers:'block'});
  try{
   const page=await context.newPage();page.setDefaultTimeout(10_000);
   const button=name=>page.getByRole('button',{name,exact:true});
   const play=button('Play arrangement from beginning'),stop=button('Stop arrangement playback');
   await page.goto(origin);
   await page.getByRole('navigation',{name:'Workspace sections'}).getByRole('button',{name:'Programme',exact:true}).click();
   await page.getByRole('navigation',{name:'Programme views'}).getByRole('button',{name:'Offline setlists',exact:true}).click();
   const panel=page.getByRole('region',{name:'Offline setlists'});
   await panel.locator('input[type=file]').setInputFiles({name:'audio.tango-setlist.zip',mimeType:'application/zip',buffer});
   await panel.getByText('Offline audio',{exact:true}).waitFor();
   await panel.getByRole('button',{name:'Perform setlist',exact:true}).click();
   const stage=page.getByRole('region',{name:'Performance measure, section and beat'});
   await stage.waitFor();
   if(warmed){await play.click();await stop.click({timeout:25_000});}
   await context.setOffline(true);
   assert.equal(await page.evaluate(()=>navigator.onLine),false);
   await play.click();
   if(warmed){
    // Rule out a successful click alone: Stop is enabled only once the transport starts.
    await stop.click({timeout:25_000});
   }else{
    const alert=page.getByRole('alert').filter({hasText:'Playback unavailable offline'});
    await alert.getByText('Playback unavailable offline. Reconnect, reopen Tango Arranger, and play a little of the arrangement before going offline.',{exact:true}).waitFor();
    assert.equal(await stop.isDisabled(),true);
    assert.equal(await stage.isVisible(),true,'Score navigation remains available when playback cannot start');
    await alert.getByRole('button',{name:'Dismiss playback message',exact:true}).click();
    await alert.waitFor({state:'hidden'});
   }
  }finally{await context.close();}
 }
});
