import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {chromium,devices} from 'playwright';
import {preview} from 'vite';

test('Arrangement review distinguishes protected fixes, scopes its findings and exports independently of selection',async()=>{
 const server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  const context=await browser.newContext({...devices['iPad (gen 7)'],defaultBrowserType:'chromium',acceptDownloads:true,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(9000);
  const errors=[];page.on('pageerror',error=>errors.push(String(error)));
  const note=(pitch,start,duration,velocity=75)=>({pitch,start,duration,velocity,source:'imported'});
  const project={version:1,title:'Report test',beats:4,bpm:120,profile:'traditional',
   instruments:['Piano','Contrabass'],bars:['A','A','A'].map(section=>({section,chord:'Cm',melody:[]})),
   roles:{A:{Piano:'chords',Contrabass:'bass'}},generatedScore:{
    Piano:[note(60,0,.5),note(61,.5,.5,34),note(62,1,.5),note(63,1.5,.5)],
    Contrabass:[note(60,0,2),note(59,4,2)],
   },protectedBars:{'Piano:0':true}};
  await page.addInitScript(()=>localStorage.setItem('tango-musical-edit-preview','false'));
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port);
  await page.getByRole('button',{name:'Open project file',exact:true}).click();
  await page.locator('#import-workflow-modal input[type=file]').setInputFiles({name:'review.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  const button=(name)=>page.getByRole('button',{name,exact:true});
  await button('Review arrangement').click();
  const review=page.getByRole('dialog',{name:'Arrangement review'});
  const select=review.getByRole('button',{name:/^Select visible /});
  assert.equal(await select.isEnabled(),true);
  const important=review.getByRole('button',{name:/^Important \(/});
  const all=review.getByRole('button',{name:/^All findings \(/});
  assert.equal(await important.getAttribute('aria-pressed'),'true');
  assert.match(await review.innerText(),/lower-priority findings hidden/);
  assert.equal(await review.locator('.arrangement-review-issue[data-priority="advisory"]').count(),0);
  const exportText=async()=>{
   const [download]=await Promise.all([page.waitForEvent('download'),button('Export visible findings (.txt)').click()]);
   assert.equal(download.suggestedFilename(),'report-test-review.txt');
   return readFile(await download.path(),'utf8');
  };
  const priorityReport=await exportText();
  assert.match(priorityReport,/Important findings/);
  assert.match(priorityReport,/M1 · Contrabass · pitch · error[^\n]*sounding C4/);
  assert.doesNotMatch(priorityReport,/Piano · dynamics/);
  await all.click();
  assert.equal(await all.getAttribute('aria-pressed'),'true');
  assert.match(await review.innerText(),/1 proposed fixes are blocked/);
  const full=await exportText();
  assert.match(full,/All priorities/);
  assert.match(full,/M1 · Contrabass · pitch · error[^\n]*sounding C4/);
  assert.match(full,/M1 · Piano · dynamics/);
  const category=review.getByRole('combobox',{name:/^Category/});
  await category.selectOption('pitch');
  assert.equal(await select.isEnabled(),true);
  await button('Show report text').click();
  const pitch=await exportText();
  assert.equal(await review.getByRole('textbox',{name:'Arrangement review report text'}).inputValue(),pitch);
  assert.doesNotMatch(pitch,/Piano · dynamics/);
  await category.selectOption('dynamics');
  assert.equal(await review.getByRole('textbox',{name:'Arrangement review report text'}).count(),0);
  await button('Select visible (1)').click();
  assert.equal(await button('Apply selected fixes').isDisabled(),true);
  assert.equal(await button('Dismiss selected').isEnabled(),true);
  await review.getByRole('checkbox',{name:'Allow edits to protected measures'}).check();
  await button('Select visible (1)').click();
  assert.equal(await review.getByRole('checkbox',{name:/Piano · M1 · dynamics/}).isChecked(),true);
  assert.equal(await button('Apply selected fixes').isEnabled(),true);
  await category.selectOption('pitch');
  assert.equal(await button('Apply selected fixes').isDisabled(),true);
  await button('Close').click();
  const menu=page.locator('.arrangement-selection-menu');
  await menu.locator('summary').click();
  await menu.getByRole('combobox',{name:/^Primary part/}).selectOption('Contrabass');
  await menu.getByLabel('From',{exact:true}).fill('2');
  await menu.getByLabel('To',{exact:true}).fill('2');
  await menu.locator('summary').click();
  await button('Review arrangement').click();
  await review.getByRole('combobox',{name:/^Scope/}).selectOption('range');
  assert.equal(await category.inputValue(),'all','category resets on a new review');
  await category.selectOption('pitch');
  const range=await exportText();
  assert.match(range,/Measures 2–2 · Important findings · pitch/);
  assert.match(range,/M2 · Contrabass · pitch/);
  assert.doesNotMatch(range,/M1 · Contrabass/);
  await review.getByRole('combobox',{name:/^Scope/}).selectOption('part');
  const part=await exportText();
  assert.match(part,/Contrabass · Important findings · pitch/);
  assert.match(part,/M1 · Contrabass · pitch/);
  await review.getByRole('combobox',{name:/^Certainty/}).selectOption('constraint');
  assert.match(await exportText(),/Confirmed constraint/);
  await select.click();
  await button('Dismiss selected').click();
  assert.match(await review.innerText(),/Dismissed 2 findings/);
  await review.getByRole('checkbox',{name:'Show dismissed findings'}).check();
  const dismissed=review.locator('.arrangement-review-issue').first();
  await dismissed.getByRole('button',{name:'Restore finding',exact:true}).click();
  await button('Close').click();
  await button('Review arrangement').click();
  await review.getByRole('combobox',{name:/^Scope/}).selectOption('all');
  await review.getByRole('combobox',{name:/^Certainty/}).selectOption('all');
  assert.equal(await important.getAttribute('aria-pressed'),'true','each review starts with important findings');
  await all.click();
  await category.selectOption('dynamics');
  await review.getByRole('button',{name:'Open measure',exact:true}).click();
  const draft=page.locator('.musical-preview-row');
  await draft.waitFor();
  assert.match(await draft.innerText(),/Preview · Arrangement review · dynamics/);
  assert.equal(await draft.getByRole('button',{name:'Apply',exact:true}).isDisabled(),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem('tango-musical-edit-preview')),'true');
  await draft.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await draft.count(),0);
  assert.equal(await page.locator('.note-bar.selected').count(),1);
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await server.close();}
});

test('Review opens an exact retune preview, requires fresh protection opt-in and highlights advisory ties',async()=>{
 const server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  const page=await browser.newPage({viewport:{width:1180,height:840},acceptDownloads:true});
  page.setDefaultTimeout(9000);
  const note=(pitch,start,duration,extra={})=>({pitch,start,duration,source:'imported',...extra});
  const project={version:1,title:'Retune test',beats:4,bpm:120,profile:'traditional',
   instruments:['Piano','Contrabass'],bars:['A','A','A'].map(section=>({section,chord:'Cm',melody:[]})),
   roles:{A:{Piano:'chords',Contrabass:'bass'}},generatedScore:{
    Piano:[note(60,0,2),note(63,0,2),note(67,0,2)],
    Contrabass:[note(52,0,2),note(52,6,2),note(52,8,2,{xmlTieContinuation:true})],
   },protectedBars:{'Contrabass:0':true}};
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port);
  const button=(name)=>page.getByRole('button',{name,exact:true});
  await button('Open project file').click();
  await page.locator('#import-workflow-modal input[type=file]').setInputFiles({name:'retune.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  const review=page.getByRole('dialog',{name:'Arrangement review'});
  await button('Review arrangement').click();
  assert.equal(await review.getByRole('checkbox',{name:'Include proposed pitch and rhythm corrections'}).isChecked(),true);
  await review.getByRole('combobox',{name:/^Category/}).selectOption('harmony');
  await review.locator('.arrangement-review-issue').filter({hasText:'M1'}).getByRole('button',{name:'Open measure'}).click();
  const draft=page.locator('.musical-preview-row');
  await draft.waitFor();
  assert.match(await draft.innerText(),/Retune to Eb3/);
  assert.equal(await draft.getByRole('button',{name:'Apply',exact:true}).isDisabled(),true);
  assert.equal(await draft.getByRole('button',{name:/Original/}).isVisible(),true);
  assert.equal(await draft.getByRole('button',{name:/Proposed/}).isVisible(),true);
  assert.equal(await page.getByRole('button',{name:/Proposed change.*measure 1/}).count(),1);
  await draft.getByRole('checkbox',{name:/Include protected/}).check();
  await draft.getByRole('button',{name:'Apply',exact:true}).click();
  await page.locator('summary.file-menu-summary').click();
  const [download]=await Promise.all([page.waitForEvent('download'),button('Save as JSON (.tango.json)').click()]);
  const saved=JSON.parse(await readFile(await download.path(),'utf8'));
  assert.deepEqual(saved.generatedScore.Contrabass.map(x=>[x.pitch,x.start]),[[51,0],[52,6],[52,8]]);
  await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Arrangement',exact:true}).click();
  await button('Review arrangement').click();
  await review.getByRole('button',{name:/^All findings \(/}).click();
  await review.getByRole('combobox',{name:/^Category/}).selectOption('harmony');
  await review.locator('.arrangement-review-issue').filter({hasText:'M3'}).getByRole('button',{name:'Open measure'}).click();
  await page.getByText('No proposed change.',{exact:false}).waitFor();
  assert.equal(await draft.count(),0);
  assert.equal(await page.locator('.note-bar.selected').count(),2);
 }finally{await browser?.close();await server.close();}
});
