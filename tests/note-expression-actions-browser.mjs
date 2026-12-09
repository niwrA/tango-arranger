import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {after,before,test} from 'node:test';
import {chromium} from 'playwright';
import {preview} from 'vite';
import JSZip from 'jszip';

let server,browser,origin;
before(async()=>{
 server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 origin=`http://127.0.0.1:${server.httpServer.address().port}`;
 browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?
  {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{});
});
after(async()=>{try{await browser?.close();}finally{await server?.close();}});

test('Phone note actions preview a slide, bind notes in one bow and set dynamics without the inspector',async t=>{
 const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:true});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const button=name=>page.getByRole('button',{name,exact:true});
 const project={version:1,title:'Violin edits',bpm:110,beats:4,profile:'traditional',
  instruments:['Violin I'],bars:[{section:'A',chord:'Am',melody:[]}],
  roles:{A:{'Violin I':'melody'}},protectedBars:{},transposeSemitones:0,
  generatedScore:{'Violin I':[{pitch:69,start:0,duration:1,technique:'arco'},{pitch:72,start:1,duration:1,technique:'arco'},{pitch:74,start:2,duration:1,technique:'arco',bowExpression:.67}]}};
 await page.goto(origin);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'violin-edits.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
 });
 await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Note editor',exact:true}).click();
 const edit=page.getByRole('group',{name:'Musical editing commands'});
 const category=edit.getByRole('combobox',{name:'Action category'}),action=edit.getByRole('combobox',{name:'Musical action'});
 const notes=page.locator('.note-event-button');
 await notes.first().click();
 await category.selectOption('expression');await action.selectOption({label:'Slide to next note'});
 await button('Preview').filter({visible:true}).click();
 await edit.getByText(/^Preview · Slide to next note/).waitFor();
 await button('Cancel').filter({visible:true}).click();
 assert.equal(await page.locator('.note-event-button').filter({hasText:'gliss.'}).count(),0);
 await button('Preview').filter({visible:true}).click();await edit.getByRole('button',{name:'Apply',exact:true}).click();
 assert.equal(await page.locator('.note-event-button').filter({hasText:'gliss.'}).count(),1);
 // Applying an edit leaves its result selected in Notes mode.
 await notes.nth(1).click();
 await category.selectOption('bow');await action.selectOption({label:'One bow'});
 await button('Preview').filter({visible:true}).click();
 await edit.getByText(/^Preview · One bow/).waitFor();
 await edit.getByRole('button',{name:'Apply',exact:true}).click();
 await category.selectOption('dynamics');await action.selectOption({label:'Base velocity'});
 const settings=edit.getByRole('group',{name:'Base velocity'});
 await settings.getByRole('spinbutton',{name:'Base velocity (1–127)'}).fill('103');
 await edit.getByLabel('Selection options').click();
 await edit.getByRole('checkbox',{name:'Preview',exact:true}).filter({visible:true}).uncheck();
 await edit.getByLabel('Selection options').click();
 await settings.getByRole('button',{name:'Run',exact:true}).click();
 // Compare the held-note shape through the same renderer as arrangement playback.
 await page.evaluate(()=>{
  globalThis.bowAutomationProbe=[];
  const ramp=AudioParam.prototype.linearRampToValueAtTime;
  AudioParam.prototype.linearRampToValueAtTime=function(value,at){
   if(value>=.25&&value<=1.5)globalThis.bowAutomationProbe.push({value,at});
   return ramp.call(this,value,at);
  };
 });
 await category.selectOption('dynamics');await action.selectOption({label:'Bow volume'});
 const bowVolume=edit.getByRole('group',{name:'Bow volume'});
 const speed=bowVolume.getByRole('slider',{name:'Bow speed'});
 const pressure=bowVolume.getByRole('slider',{name:'Bow pressure'});
 for(const [slider,value] of [[speed,'94'],[pressure,'66']]){
  await slider.evaluate((input,v)=>{input.value=v;input.dispatchEvent(new Event('input',{bubbles:true}));},value);
 }
 assert.equal(await speed.getAttribute('aria-valuetext'),'94 percent');
 assert.equal(await pressure.getAttribute('aria-valuetext'),'66 percent');
 await edit.getByLabel('Selection options').click();
 await edit.getByRole('checkbox',{name:'Preview',exact:true}).filter({visible:true}).check();
 await edit.getByLabel('Selection options').click();
 await bowVolume.getByRole('button',{name:'Preview',exact:true}).click();
 await edit.getByText(/^Preview · Bow volume/).waitFor();
 assert.equal(await edit.getByRole('button',{name:'▶ Original',exact:true}).count(),1);
 await edit.getByRole('button',{name:'▶ Proposed',exact:true}).click();
 await page.waitForFunction(()=>globalThis.bowAutomationProbe.some(event=>event.value>1.16&&event.value<1.3));
 await edit.getByRole('button',{name:'Stop',exact:true}).click();
 await edit.getByRole('button',{name:'Apply',exact:true}).click();
 assert.equal(await speed.inputValue(),'94');
 assert.equal(await pressure.inputValue(),'66');
 const saveNotes=async()=>{
  const menu=page.locator('summary[aria-label="File operations"]');
  if(!await menu.evaluate(el=>el.parentElement.open))await menu.click();
  const download=page.waitForEvent('download');
  await button('Save as JSON (.tango.json)').click();
  const saved=JSON.parse(await readFile(await (await download).path(),'utf8'));
  if(await menu.evaluate(el=>el.parentElement.open))await menu.click();
  return saved.generatedScore['Violin I'];
 };
 const written=await saveNotes();
 assert.deepEqual(written.map(n=>[n.pitch,n.start,n.duration]),[[69,0,1],[72,1,1],[74,2,1]]);
 assert.deepEqual(written[0].stringGlissando,{interval:3,beats:1});
 assert.deepEqual(written.slice(0,2).map(n=>n.bowGroup?.role),['start','stop']);
 assert.equal(written[0].bowGroup.id,written[1].bowGroup.id);
 assert.deepEqual(written.slice(0,2).map(n=>n.velocity),[103,103]);
 assert.equal(written[2].bowGroup,undefined);
 assert.deepEqual(written.slice(0,2).map(n=>n.bowedNoteVolume),Array(2).fill({shape:'cry',speed:94,pressure:66}));
 assert.ok(written[0].bowExpressionCurve[2].pressure>2*written[0].bowExpressionCurve[0].pressure);
 assert.equal(written[2].bowExpressionCurve,undefined);
 assert.equal(written[2].bowExpression,.67);
 await edit.getByRole('combobox',{name:'Editing target'}).selectOption('measures');
 const shape=bowVolume.getByRole('combobox',{name:'Volume shape'});
 const applyReset=async label=>{
  await shape.selectOption({label});
  assert.equal(await bowVolume.getByRole('slider').count(),0);
  await bowVolume.getByRole('button',{name:'Preview',exact:true}).click();
  await edit.getByRole('button',{name:'Apply',exact:true}).click();
 };
 await applyReset('Clear Bow volume preset');
 const afterPreset=await saveNotes();
 assert.ok(afterPreset.slice(0,2).every(n=>n.bowExpressionCurve===undefined&&n.bowedNoteVolume===undefined));
 assert.equal(afterPreset[2].bowExpression,.67);
 await applyReset('Clear all bow expression');
 assert.equal((await saveNotes())[2].bowExpression,undefined);
 await button('Undo').click();
 assert.equal((await saveNotes())[2].bowExpression,.67);
 assert.deepEqual(errors,[]);
});

test('Contrabass low E sits by the staff and selects sounding E1 in Score',async t=>{
 const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage();
 const project={version:1,title:'Low bass',bpm:110,beats:4,profile:'traditional',
  instruments:['Contrabass'],bars:[{section:'A',chord:'Em',melody:[]}],
  roles:{A:{Contrabass:'bass'}},protectedBars:{},transposeSemitones:0,
  generatedScore:{Contrabass:[{pitch:31,start:0,duration:1},{pitch:28,start:1,duration:1}]}};
 await page.goto(origin);
 await page.getByRole('button',{name:'Open project file',exact:true}).click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'low-bass.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
 });
 await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Note editor',exact:true}).click();
 await page.getByRole('tab',{name:'Score',exact:true}).click();
 const panel=page.locator('#note-panel-score');
 const head=panel.locator('.vf-notehead').nth(1);
 await head.waitFor();
 const {distance,spacing}=await head.evaluate(element=>{
  const svg=element.closest('svg');
  const lines=[...svg.querySelectorAll('.vf-stave path')].slice(0,5).map(line=>line.getBoundingClientRect().y);
  const box=element.getBoundingClientRect();
  return {distance:box.y+box.height/2-lines.at(-1),spacing:lines[1]-lines[0]};
 });
 assert.ok(distance>0&&Math.abs(distance/spacing-1)<0.2,'E1 uses the first ledger line, not the concert-pitch stack');
 await head.click();
 await page.getByRole('tab',{name:'Edit',exact:true}).click();
 const selected=page.locator('.note-event-button[aria-pressed=true]');
 assert.match(await selected.innerText(),/E1/);
});

test('Open Project accepts a valid ZIP with a duplicate-download suffix',async t=>{
 const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage();
 const project={version:1,title:'Renamed archive',bpm:110,beats:4,profile:'traditional',
  instruments:['Violin I'],bars:[{section:'A',chord:'Am',melody:[]}],
  roles:{A:{'Violin I':'melody'}},protectedBars:{},transposeSemitones:0,
  generatedScore:{'Violin I':[{pitch:69,start:0,duration:1}]}};
 const zip=new JSZip();
 zip.file('project.json',JSON.stringify(project));
 await page.goto(origin);
 await page.getByRole('button',{name:'Open project file',exact:true}).click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'renamed-study.tango(1).zip',mimeType:'application/octet-stream',
  buffer:await zip.generateAsync({type:'nodebuffer'})
 });
 await page.locator('#header-song-picker').getByRole('option',{name:/Renamed archive/}).waitFor({state:'attached'});
 assert.equal(await page.locator('#import-workflow-modal').count(),0);
});

test('Modelled refusal leaves the protected written score unchanged',async t=>{
 const context=await browser.newContext({viewport:{width:1024,height:768},serviceWorkers:'block',acceptDownloads:true});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage();
 const model=JSON.parse(await readFile(new URL('../.capability-studio/workspace.json',import.meta.url),'utf8'));
 const journey=model.journeys.find(item=>item.id==='tango.reviewArrangementReshape');
 const scenario=journey.scenarios.find(item=>item.name==='Manual attack is not regenerated');
 const {request}=scenario.external;
 const expected=scenario.expected.evaluate.output.result;
 const written=request.notes.map(({tieContinuation,...note})=>({...note,...(tieContinuation?{xmlTieContinuation:true}:{})}));
 const project={version:1,title:'Independent Arrange model check',bpm:110,beats:request.meterBeats,profile:'traditional',
  instruments:[request.part],bars:Array.from({length:request.measureIndex+1},()=>({section:'A',chord:'Am',melody:[]})),
  roles:{A:{[request.part]:'rhythm'}},protectedBars:request.protected?{[request.part+':'+request.measureIndex]:true}:{},
  transposeSemitones:0,generatedScore:{[request.part]:written}};
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.goto(origin);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'model-arrange-fixture.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
 });
 await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Arrangement',exact:true}).click();
 const controls=page.getByRole('group',{name:'Arrangement views and operations'});
 const range=controls.locator('.arrangement-selection-menu');
 await range.locator('summary').click();
 await range.getByLabel('From',{exact:true}).fill(String(request.measureIndex+1));
 await range.getByLabel('To',{exact:true}).fill(String(request.measureIndex+1));
 await range.locator('summary').click();
 await controls.locator('.arrangement-operation select').selectOption('create');
 await controls.getByRole('button',{name:'Replace with role',exact:true}).click();
 assert.equal(expected.outcome,'protected-material');
 await page.getByRole('alert').filter({hasText:expected.part+', measure '+(expected.measureIndex+1)}).filter({hasText:/protected or manually edited/}).waitFor();
 assert.equal(await controls.getByRole('button',{name:'Apply',exact:true}).count(),0);
 await page.locator('summary[aria-label="File operations"]').click();
 const downloaded=page.waitForEvent('download');
 await button('Save as JSON (.tango.json)').click();
 const saved=JSON.parse(await readFile(await (await downloaded).path(),'utf8'));
 const actual=saved.generatedScore[request.part].map(({start,duration,pitch,source})=>({start,duration,pitch,source}));
 assert.deepEqual(actual,written.map(({start,duration,pitch,source})=>({start,duration,pitch,source})));
});
