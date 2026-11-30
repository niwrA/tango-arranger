import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {chromium} from 'playwright';
import {preview} from 'vite';
let server,browser,origin;
before(async()=>{
 server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 origin='http://127.0.0.1:'+server.httpServer.address().port;
 browser=await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:undefined);
});
after(async()=>{try{await browser?.close();}finally{await server?.close();}});
for(const [instrument,width,height,openA,openB] of [['Violin I',834,1194,69,62],['Contrabass',390,844,33,28],['Violin I',1366,900,69,62]]){
 test(instrument+' bow, cancellation and physical unisons at '+width,async t=>{
  const context=await browser.newContext({hasTouch:true,viewport:{width,height},serviceWorkers:'block'});
  t.after(()=>context.close());const page=await context.newPage();page.setDefaultTimeout(9000);
  await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const issues=[];page.on('pageerror',e=>issues.push(e.message));
  const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true});
  const project={version:1,title:'Bowed fixture',beats:4,bpm:90,profile:'traditional',instruments:[instrument],
   bars:Array.from({length:4},()=>({section:'A',chord:'Dm',melody:[]})),roles:{A:{[instrument]:'melody'}},protectedBars:{},generatedScore:{[instrument]:[]}};
  await page.goto(origin);await button('Open project file').click();
  await page.locator('#import-workflow-modal input[type=file]').setInputFiles({name:'bowed-fixture.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  await button('Note editor',page.getByRole('navigation',{name:'Main work areas'})).click();
  await page.getByRole('tab',{name:'Record',exact:true}).click();
  const compact=page.locator('.bowed-input');await compact.waitFor();
  await button('Full-screen recording').click();
  const dialog=page.getByRole('dialog',{name:'Full-screen recording'}),surface=dialog.locator('.bowed-input');
  await surface.waitFor();
  await button('Fingerboard + bow',surface).click();
  const position=(stringMidi,pitch)=>surface.locator('button[data-string-midi="'+stringMidi+'"][data-pitch="'+pitch+'"]');
  await position(openA,openA).click();
  const high=button('Higher string positions',surface);
  if(await position(openB,openA).count()===0)await high.click();
  await position(openB,openA).click();
  await button('Count-in on').click();await button('Record and play').click();await button('Stop recording').waitFor();
  const hold=surface.getByRole('button',{name:/Hold bow/});await hold.scrollIntoViewIfNeeded();
  const box=await hold.boundingBox(),cdp=await context.newCDPSession(page);
  const point={x:box.x+box.width/2,y:box.y+box.height/2,id:3};
  const touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await touch('touchStart',[point]);assert.equal(await hold.getAttribute('aria-pressed'),'true');
  await touch('touchCancel');assert.equal(await hold.getAttribute('aria-pressed'),'false');
  await touch('touchStart',[point]);await page.waitForTimeout(100);
  await surface.getByRole('slider',{name:'Bow expression'}).evaluate(el=>{el.value='1.4';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForTimeout(100);await touch('touchEnd');
  await button('Stop and review recorded notes').click();await dialog.waitFor({state:'hidden'});
  const review=page.locator('#note-panel-capture .capture-draft-review[open]');
  await review.getByText('Show / manually copy note data',{exact:true}).click();
  const data=JSON.parse(await review.getByRole('textbox',{name:'Recorded note data in JSON'}).inputValue());
  assert.deepEqual(data.notes.map(n=>[n.pitchMidi,n.stringMidi,n.technique,n.bowDirection]).sort((a,b)=>a[1]-b[1]),[[openA,openB,'arco','down'],[openA,openA,'arco','down']]);
  assert.ok(data.notes.every(n=>n.bowExpressionCurve?.at(-1)?.pressure===1.4));
  assert.deepEqual(issues,[]);
 });
}
