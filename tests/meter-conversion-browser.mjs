import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {after,before,test} from 'node:test';
import {chromium} from 'playwright';
import {preview} from 'vite';

let server,browser,origin;
before(async()=>{
 server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 origin=`http://127.0.0.1:${server.httpServer.address().port}`;
 browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?
  {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{});
});
after(async()=>{try{await browser?.close();}finally{await server?.close();}});
const fixture={
 version:1,title:'Two-four conversion browser',bpm:120,beats:4,profile:'traditional',
 instruments:['Voice','Piano'],bars:[{section:'A',melody:[{pitch:62,start:2.5,duration:1,lyric:'go'}],chord:'C,Dm,Em,F'},{section:'B',melody:[],chord:''}],
 roles:{A:{Voice:'melody',Piano:'chords'},B:{Voice:'melody',Piano:'chords'}},protectedBars:{'Voice:0':true},
 tempoExpressions:{ritardandos:[{startMeasure:0,endMeasure:0,toPercent:80}],fermatas:[{measure:0,instrument:'Voice',stretch:2,waitForCue:true}],aTempoMeasures:[1]},
 generatedScore:{Voice:[],Piano:[{pitch:48,start:1,duration:2,velocity:95}]},
 importedScore:{Voice:[{pitch:62,start:2.5,duration:1,lyric:'go',editId:'preserved'}],Piano:[]}
};
async function openSettings(t,project=fixture){
 const context=await browser.newContext({hasTouch:true,viewport:{width:834,height:1194},serviceWorkers:'block',acceptDownloads:true});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage();
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.goto(origin);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'meter-conversion.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
 });
 async function settings(){
  const shortcut=page.locator('button.header-settings');
  await shortcut.waitFor({state:'attached'});
  if(await shortcut.isVisible())await shortcut.click();
  else{await page.locator('summary[aria-label="More workspace actions"]').click();await button('Song settings').filter({visible:true}).click();}
  const modal=page.getByRole('dialog',{name:'Song settings',exact:true});await modal.waitFor();
  return modal;
 }
 return {page,settings};
}
async function exportJson(page){
 await page.locator('summary[aria-label="File operations"]').click();
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Save as JSON (.tango.json)',exact:true}).click();
 return JSON.parse(await readFile(await (await download).path(),'utf8'));
}

test('Song settings converts a protected arrangement to double-speed 2/4, exports it, and Undo restores 4/4',async t=>{
 const {page,settings}=await openSettings(t);
 let modal=await settings();
 assert.equal(await modal.getByLabel('Current time signature').textContent(),'4/4');
 assert.equal(await modal.getByRole('combobox',{name:'4/4 to 2/4 conversion'}).inputValue(),'double-speed');
 assert.equal(await modal.getByRole('spinbutton',{name:'Beats per measure'}).count(),0);
 const cancel=page.waitForEvent('dialog').then(dialog=>dialog.dismiss());
 await modal.getByRole('button',{name:'Convert to 2/4',exact:true}).click();
 await cancel;
 assert.equal(await modal.getByLabel('Current time signature').textContent(),'4/4');
 const confirm=page.waitForEvent('dialog').then(async dialog=>{
  assert.match(dialog.message(),/plays twice as fast/);await dialog.accept();
 });
 await modal.getByRole('button',{name:'Convert to 2/4',exact:true}).click();
 await confirm;
 await modal.getByText('Converted to 2/4 at twice the playback speed.').waitFor();
 assert.equal(await modal.getByLabel('Current time signature').textContent(),'2/4');
 await modal.getByRole('button',{name:'Done',exact:true}).click();
 const next=await exportJson(page);
 assert.deepEqual([next.beats,next.bpm,next.bars.length,next.bars[0].chord],[2,120,2,'C,Dm,Em,F']);
 const protectedNote=next.importedScore.Voice[0];
 assert.deepEqual([protectedNote.start,protectedNote.duration,protectedNote.lyric,protectedNote.editId],[1.25,.5,'go','preserved']);
 assert.equal(next.protectedBars['Voice:0'],true);
 assert.equal(next.tempoExpressions.ritardandos[0].beatUnit,.5);
 assert.equal(next.tempoExpressions.fermatas[0].beatUnit,.5);
 await page.keyboard.press('Control+z');
 modal=await settings();
 assert.equal(await modal.getByLabel('Current time signature').textContent(),'4/4');
});

test('Song settings can split each 4/4 bar into two without retiming notes or losing protections',async t=>{
 const {page,settings}=await openSettings(t);
 const modal=await settings();
 await modal.getByRole('combobox',{name:'4/4 to 2/4 conversion'}).selectOption('preserve-speed');
 const confirm=page.waitForEvent('dialog').then(async dialog=>{assert.match(dialog.message(),/Split 2 bars into 4 bars/);await dialog.accept();});
 await modal.getByRole('button',{name:'Convert to 2/4',exact:true}).click();
 await confirm;
 await modal.getByText('Converted to 2/4 at the same playback speed.').waitFor();
 await modal.getByRole('button',{name:'Done',exact:true}).click();
 const next=await exportJson(page);
 assert.equal(next.beats,2);assert.equal(next.bpm,120);
 assert.deepEqual(next.bars.map(b=>[b.section,b.chord]),[['A','C,Dm'],['A','Em,F'],['B',''],['B','']]);
 assert.deepEqual([next.importedScore.Voice[0].start,next.importedScore.Voice[0].duration],[2.5,1]);
 assert.deepEqual(next.protectedBars,{'Voice:0':true,'Voice:1':true});
 assert.equal(next.tempoExpressions.fermatas[0].measure,1);
});

test('recording chord strips show the eighth-note harmony of a converted song',async t=>{
 const project={...fixture,instruments:['Piano','Voice'],bars:[{...fixture.bars[0],chord:'C,Dbm,Em,F#7/A#'},fixture.bars[1]]};
 const {page,settings}=await openSettings(t,project);
 const modal=await settings();
 const confirm=page.waitForEvent('dialog').then(dialog=>dialog.accept());
 await modal.getByRole('button',{name:'Convert to 2/4',exact:true}).click();
 await confirm;
 await modal.getByText('Converted to 2/4 at twice the playback speed.').waitFor();
 await modal.getByRole('button',{name:'Done',exact:true}).click();
 await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Note editor',exact:true}).click();
 await page.getByRole('tab',{name:'Record',exact:true}).click();
 const piano=page.getByRole('region',{name:'Expressive piano recording'});
 await piano.getByRole('button',{name:'Chords',exact:true}).click();
 const deck=piano.getByRole('region',{name:'Playable piano chord strips'});
 await deck.getByRole('group',{name:'F#7/Bb piano strip',exact:true}).waitFor();
 assert.deepEqual((await deck.getByRole('group').evaluateAll(groups=>groups.slice(0,4).map(g=>g.getAttribute('aria-label')))),
  ['C piano strip','C#m piano strip','Em piano strip','F#7/Bb piano strip']);
});
