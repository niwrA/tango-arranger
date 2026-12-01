import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {chromium,devices} from 'playwright';
import {preview} from 'vite';

test('Arrangement section hold opens defaults without collapsing; measure hold keeps protection scope',async()=>{
 const server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
  const context=await browser.newContext({...devices['iPad (gen 7)'],defaultBrowserType:'chromium',acceptDownloads:true});
  const page=await context.newPage();page.setDefaultTimeout(9000);
  const cdp=await context.newCDPSession(page);
  const errors=[];page.on('pageerror',error=>errors.push(String(error)));
  const note=(pitch,start)=>({pitch,start,duration:1,source:'imported'});
  const project={version:1,title:'Section test',beats:4,bpm:120,profile:'traditional',
   instruments:['Piano'],bars:['A','A','B','B'].map(section=>({section,chord:'Cm',melody:[]})),
   roles:{A:{Piano:'chords'},B:{Piano:'chords'}},measureRoles:{'Piano:3':'fill'},
   generatedScore:{Piano:[note(63,0),note(65,4),note(67,8),note(70,12)]},protectedBars:{}};
  const button=(name)=>page.getByRole('button',{name,exact:true});
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port);
  await button('Open project file').click();
  await page.locator('#import-workflow-modal input[type=file]').setInputFiles({name:'sections.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  const b=page.locator('.song-map-section-toggle').nth(1);
  const defaults=page.getByRole('dialog',{name:/Section defaults/});
  const touch=async (locator,hold,move=false)=>{
   await locator.scrollIntoViewIfNeeded();
   const box=await locator.boundingBox();assert.ok(box);
   const p={x:box.x+box.width/2,y:box.y+box.height/2,id:0};
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
   if(move)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,x:p.x-30}]});
   if(hold)await hold();
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  assert.equal(await b.getAttribute('aria-expanded'),'true');
  await b.tap();assert.equal(await b.getAttribute('aria-expanded'),'false');
  await touch(b,()=>defaults.waitFor());
  assert.match(await defaults.getByRole('heading').innerText(),/Section defaults · B/);
  assert.equal(await defaults.getByRole('button',{name:'Done'}).evaluate(el=>el===document.activeElement),true);
  await defaults.locator('.role-list select').first().selectOption('bass');
  await button('Done').click();
  assert.equal(await b.getAttribute('aria-expanded'),'false');
  assert.equal(await b.evaluate(el=>el===document.activeElement),true);
  await b.tap();assert.equal(await b.getAttribute('aria-expanded'),'true');
  await touch(b,()=>page.waitForTimeout(700),true);
  assert.equal(await defaults.count(),0);
  await b.press('Shift+F10');await defaults.waitFor();await page.keyboard.press('Escape');
  assert.equal(await defaults.count(),0);
  await page.getByRole('button',{name:/Orchestration tools and selected measure actions/}).click();
  await button('Section defaults…').click();await defaults.waitFor();await button('Done').click();
  assert.equal(await page.locator('.score-review-details').count(),0);
  const cell=(i)=>page.locator(`[data-map-instrument="Piano"][data-map-measure="${i}"]`);
  await cell(2).click();await cell(3).click({modifiers:['Shift']});
  const range=page.getByRole('dialog',{name:/Settings for Piano/});
  await touch(cell(3),()=>range.waitFor());
  assert.match(await range.innerText(),/measures 3–4/);
  await button('Protect range').click();
  assert.match(await range.innerText(),/2 of 2 measures protected/);
  await button('Allow regeneration').click();
  assert.match(await range.innerText(),/0 of 2 measures protected/);
  await button('Protect range').click();
  await range.getByRole('button',{name:/Close/}).click();
  await page.locator('summary.file-menu-summary').click();
  const [download]=await Promise.all([page.waitForEvent('download'),button('Save as JSON (.tango.json)').click()]);
  const saved=JSON.parse(await readFile(await download.path(),'utf8'));
  assert.equal(saved.roles.B.Piano,'bass');
  assert.equal(saved.roles.A.Piano,'chords');
  assert.equal(saved.measureRoles['Piano:3'],'fill');
  assert.deepEqual(saved.protectedBars,{'Piano:2':true,'Piano:3':true});
  assert.deepEqual(saved.generatedScore.Piano.filter(n=>n.start>=8),saved.importedScore.Piano.filter(n=>n.start>=8));
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await server.close();}
});
