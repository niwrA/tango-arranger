import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {preview} from 'vite';

test('applied transpose is explicit, lead sheet updates, and undo restores one atomic edit',async t=>{
 const server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 t.after(()=>server.close());
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
 t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1024,height:1000},serviceWorkers:'block',acceptDownloads:true});
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const fixture={version:1,title:'Transpose test',bpm:120,beats:4,profile:'traditional',
  instruments:['Voice','Piano'],bars:[{section:'A',chord:'F/A',melody:[]},{section:'A',chord:'Bb',melody:[]}],
  roles:{A:{Voice:'melody',Piano:'chords'}},sectionKeys:{A:'F'},transposeSemitones:0,
  generatedScore:{Voice:[{pitch:65,start:0,duration:1,lyric:'Hola'}],Piano:[{pitch:65,start:0,duration:1}]},protectedBars:{}};
 const button=name=>page.getByRole('button',{name,exact:true});
 const chooseTranspose=async()=>{
  await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Song',exact:true}).click();
  await page.getByRole('tab',{name:'Transpose & Adapt'}).click();
  return page.getByRole('tabpanel',{name:'Transpose and adapt'});
 };
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({name:'transpose.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const panel=await chooseTranspose();
 const select=panel.getByLabel('Transpose by (from original key)');
 assert.equal(await select.inputValue(),'0');
 await select.selectOption('-5');
 assert.match(await panel.getByRole('status').innerText(),/Applied: 0.*F.*Proposed: -5.*C.*not applied/);
 await panel.getByRole('button',{name:'Apply exact transposition'}).click();
 assert.match(await panel.getByRole('status').innerText(),/Applied: -5 semitones · C/);
 await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Lead sheet'}).click();
 assert.match(await page.getByRole('region',{name:'Printable lead sheet'}).innerText(),/Sounding key: C/);
 assert.match(await page.locator('.lead-sheet-typography').innerText(),/C\/E/);
 await page.locator('summary[aria-label="File operations"]').click();
 const download=page.waitForEvent('download');
 await button('Save as JSON (.tango.json)').click();
 const saved=JSON.parse(await readFile(await (await download).path(),'utf8'));
 assert.equal(saved.transposeSemitones,-5);
 assert.equal(saved.bars[0].chord,'F/A');
 assert.equal(saved.generatedScore.Voice[0].pitch,65);
 await button('Undo last edit').click();
 assert.doesNotMatch(await page.getByRole('region',{name:'Printable lead sheet'}).innerText(),/Sounding key: C/);
 assert.match(await page.locator('.lead-sheet-typography').innerText(),/F\/A/);
 await button('Redo last edit').click();
 assert.match(await page.locator('.lead-sheet-typography').innerText(),/C\/E/);
 await chooseTranspose();
 assert.equal(await select.inputValue(),'-5');
 await select.selectOption('0');
 await panel.getByRole('button',{name:'Apply exact transposition'}).click();
 assert.match(await panel.getByRole('status').innerText(),/Applied: 0.*F/);
 assert.deepEqual(errors,[]);
});
