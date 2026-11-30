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
  const position=(stringMidi,pitch)=>surface.locator('button[data-string-midi="'+stringMidi+'"][data-pitch="'+pitch+'"]');

  const high=button('Higher string positions',surface);
  if(await position(openB,openA).count()===0)await high.click();

  await button('Count-in on').click();await button('Record and play').click();await button('Stop recording').waitFor();
  const hold=surface.getByRole('button',{name:/Hold bow/});await hold.scrollIntoViewIfNeeded();
  const box=await hold.boundingBox(),cdp=await context.newCDPSession(page);
  const pressureBox=await surface.getByRole('slider',{name:'Bow pressure'}).boundingBox();
  assert.ok(box.width>=116&&box.height>=80,'bow has room for a vertical stroke');
  assert.ok(pressureBox.width>=72&&pressureBox.x>=box.x+box.width,'pressure sits beside the bow without overlap');
  assert.ok(await surface.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'fingerboard fits the recording viewport');
  assert.ok(await surface.locator('.bowed-position').first().evaluate(el=>el.getBoundingClientRect().width>=43),'visible pitches remain usable touch targets');
  const point={x:box.x+box.width/2,y:box.y+box.height/2,id:3};
  const touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await touch('touchStart',[point]);assert.equal(await hold.getAttribute('aria-pressed'),'true');
  await touch('touchCancel');assert.equal(await hold.getAttribute('aria-pressed'),'false');
  const finger=async (key,id)=>{const rect=await key.boundingBox();return {x:rect.x+rect.width/2,y:rect.y+rect.height/2,id};};
  const a=await finger(position(openA,openA),4),b=await finger(position(openB,openA),5);
  await touch('touchStart',[point]);await touch('touchStart',[point,a,b]);await page.waitForTimeout(195);
  await surface.getByRole('slider',{name:'Bow pressure'}).evaluate(el=>{el.value='1.4';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForTimeout(100);await touch('touchEnd',[a,b]);await touch('touchEnd');
  await button('Stop and review recorded notes').click();await dialog.waitFor({state:'hidden'});
  const review=page.locator('#note-panel-capture .capture-draft-review[open]');
  await review.getByText('Show / manually copy note data',{exact:true}).click();
  const data=JSON.parse(await review.getByRole('textbox',{name:'Recorded note data in JSON'}).inputValue());
  assert.deepEqual(data.notes.map(n=>[n.pitchMidi,n.stringMidi,n.technique,n.bowDirection]).sort((a,b)=>a[1]-b[1]),[[openA,openB,'arco','down'],[openA,openA,'arco','down']]);
  assert.ok(data.notes.every(n=>Math.abs(n.bowExpressionCurve?.at(-1)?.pressure-.896)<.002),
   'A resting bow keeps the independent 140% pressure scaled by the quiet motion floor');
  assert.deepEqual(issues,[]);
 });
}

test('Production Record warms local recorded arco and starts a real loop without remote audio fetches',async t=>{
 const context=await browser.newContext({hasTouch:true,viewport:{width:834,height:1194},serviceWorkers:'block'});
 t.after(()=>context.close());
 const page=await context.newPage();page.setDefaultTimeout(9000);
 const loaded=new Set(),external=new Set(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
  const url=route.request().url();
  if(!url.startsWith(origin+'/')){external.add(url);return route.abort();}
  if(url.endsWith('.wav')&&url.includes('/samples/bowed-2026a/'))loaded.add(url);
  return route.continue();
 });
 await page.addInitScript(()=>{
  window.recordedBowedStarts=[];
  const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.start=function(...args){
   if(this.loop&&this.buffer&&this.buffer.numberOfChannels===1&&this.loopStart>.2)
    window.recordedBowedStarts.push({source:this,when:args[0],end:this.loopEnd,stopped:false});
   return start.apply(this,args);
  };
  AudioBufferSourceNode.prototype.stop=function(...args){
   const state=window.recordedBowedStarts.find(v=>v.source===this);if(state)state.stopped=true;
   return stop.apply(this,args);
  };
 });
 const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true});
 const project={version:1,title:'Local arco browser fixture',beats:4,bpm:96,profile:'traditional',instruments:['Violin I'],
  bars:[{section:'A',chord:'',melody:[]},{section:'A',chord:'',melody:[]}],roles:{A:{'Violin I':'melody'}},
  protectedBars:{},generatedScore:{'Violin I':[]}};
 await page.goto(origin);await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({name:'local-arco.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await button('Note editor',page.getByRole('navigation',{name:'Main work areas'})).click();
 await page.getByRole('tab',{name:'Record',exact:true}).click();
 await button('Full-screen recording').click();
 const dialog=page.getByRole('dialog',{name:'Full-screen recording'}),surface=dialog.locator('.bowed-input');
 await button('Count-in on',dialog).click();
 await button('Record and play',dialog).click();
 await button('Stop recording',dialog).waitFor();
 const g=surface.locator('button[data-string-midi="55"][data-pitch="55"]');
 await g.scrollIntoViewIfNeeded();
 await g.focus();await page.keyboard.press('Enter');
 await page.waitForFunction(()=>window.recordedBowedStarts.some(n=>n.end>.6));
 assert.ok([...loaded].some(x=>x.includes('violin-arco-55')));
 assert.ok(loaded.size<=8);
 assert.ok(![...external].some(x=>/githubusercontent\.com.*(?:violin|bass)/i.test(x)));
 await button('Stop recording',dialog).click();
 await page.waitForFunction(()=>window.recordedBowedStarts.every(n=>n.stopped));
 assert.deepEqual(errors,[]);
});
