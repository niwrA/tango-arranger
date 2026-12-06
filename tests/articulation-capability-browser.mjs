import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {after,before,test} from 'node:test';
import {chromium} from 'playwright';
import {preview} from 'vite';

let server,browser,origin;
before(async()=>{
 server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 origin='http://127.0.0.1:'+server.httpServer.address().port;
 browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?
  {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{});
});
after(async()=>{try{await browser?.close();}finally{await server?.close();}});

const part='Violin II';
const fixture={
 version:1,title:'Staccato pilot fixture',bpm:110,beats:4,profile:'traditional',
 instruments:[part],bars:[{section:'A',chord:'Am',melody:[]},{section:'A',chord:'Am',melody:[]}],
 roles:{A:{[part]:'melody'}},protectedBars:{[part+':0']:true,[part+':1']:true},transposeSemitones:2,
 generatedScore:{[part]:[
  {pitch:69,start:0,duration:1,technique:'arco',velocity:77},
  {pitch:72,start:1,duration:1,technique:'arco'},
  {pitch:74,start:4,duration:1,technique:'arco'},
 ]},
};

for(const width of [390,1280])test('Staccato pilot shares preview and undo between Score/Grid and the guide at '+width+'px',async t=>{
 const context=await browser.newContext({hasTouch:width===390,viewport:{width,height:844},serviceWorkers:'block',acceptDownloads:true});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(8000);
 page.on('pageerror',error=>errors.push(error.message));
 const button=name=>page.getByRole('button',{name,exact:true});
 const group=page.getByRole('group',{name:'Musical editing commands'});
 const guided=page.getByRole('region',{name:'Guided staccato'});
 const noteButtons=page.locator('.note-event-button');
 const file=page.locator('summary[aria-label="File operations"]');
 const enableMulti=async()=>{
  const options=group.getByLabel('Selection options').filter({visible:true});
  if(await options.count())await options.click();
  await group.getByRole('button',{name:'Select notes',exact:true}).filter({visible:true}).click();
  if(await options.count())await options.click();
 };
 const save=async()=>{
  await file.click();
  const download=page.waitForEvent('download');
  await button('Save as JSON (.tango.json)').click();
  const project=JSON.parse(await readFile(await (await download).path(),'utf8'));
  if(await file.evaluate(e=>e.parentElement.open))await file.click();
  assert.equal(project.protectedBars[part+':0'],true,'the manual measure remains protected');
  assert.equal(project.protectedBars[part+':1'],true);
  return project.generatedScore[part];
 };
 const enter=async(pilot)=>{
  await page.goto(origin+(pilot?'/?capabilityPilot=1':'/'));
  const nav=page.getByRole('navigation',{name:'Main work areas'});
  if(!await nav.isVisible())await button('Open project file').waitFor();
  await button('Open project file').click();
  await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
   name:'staccato-test.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture)),
  });
  await nav.getByRole('button',{name:'Note editor',exact:true}).click();
  await group.waitFor();
 };
 await enter(true);
 const original=await save();
 await noteButtons.first().click();
 await enableMulti();
 await noteButtons.nth(1).click();
 const selectionOptions=group.getByLabel('Selection options').filter({visible:true});
 if(await selectionOptions.count())await selectionOptions.click();
 await group.getByRole('checkbox',{name:'Preview',exact:true}).filter({visible:true}).uncheck();
 if(await selectionOptions.count())await selectionOptions.click();
 await group.getByRole('combobox',{name:/^(Action category|Quick edit type)$/}).filter({visible:true}).selectOption('articulation');
 const inline=group.getByRole('button',{name:'Staccato',exact:true}).filter({visible:true});
 if(await inline.count())await inline.click();
 else{
  await group.getByRole('combobox',{name:'Musical action'}).selectOption('staccato');
  await group.getByRole('button',{name:'Run',exact:true}).filter({visible:true}).click();
 }
 await group.getByText(/^Preview · articulation · staccato/).waitFor();
 await button('Guided staccato').click();
 await guided.getByText('2 of 2 selected Violin II notes').waitFor();
 await page.getByRole('tab',{name:'Score',exact:true}).click();
 await page.locator('#note-panel-score g[id^="osmd-m"]').first().waitFor();
 await guided.getByRole('button',{name:'Cancel staccato',exact:true}).click();
 assert.deepEqual(await save(),original,'cancel must not change the exported notes');
 await guided.getByRole('button',{name:'Preview staccato',exact:true}).click();
 await guided.getByText('2 of 2 selected Violin II notes').waitFor();
 await guided.getByRole('button',{name:'Apply to protected notes',exact:true}).click();
 const applied=await save();
 assert.deepEqual(applied.map(n=>n.articulation),['staccato','staccato',undefined]);
 assert.deepEqual(applied.map(n=>[n.pitch,n.start,n.duration]),original.map(n=>[n.pitch,n.start,n.duration]));
 await button('Undo').click();
 assert.deepEqual(await save(),original,'one undo must restore the whole action');
 await button('Redo').click();
 assert.deepEqual(await save(),applied);
 // Let the existing asynchronous persistence path finish before reloading.
 await file.click();
 await button('Save current song').click();
 await page.waitForFunction(part=>new Promise(resolve=>{
  const id=localStorage.getItem('tango-arranger-last-song');
  const open=indexedDB.open('tango-arranger-local-songs');
  open.onerror=()=>resolve(false);
  open.onsuccess=()=>{
   const db=open.result;
   const request=db.transaction('songs').objectStore('songs').get(id);
   request.onerror=()=>{db.close();resolve(false);};
   request.onsuccess=()=>{db.close();resolve(request.result?.project.generatedScore[part][0].articulation==='staccato');};
  };
 }),part);
 // The ordinary app is unchanged unless explicitly loaded in pilot mode.
 await page.goto(origin+'/');
 await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Note editor',exact:true}).click();
 await group.waitFor();
 assert.equal(await button('Guided staccato').count(),0);
 assert.deepEqual(await save(),applied,'reload preserves the committed written articulation');
 assert.deepEqual(errors,[]);
});
