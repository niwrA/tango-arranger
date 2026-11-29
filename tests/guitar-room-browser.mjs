import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {preview} from 'vite';

test('Compact playback warms a real high-fret nylon sample and flushes the room on Stop',async t=>{
 const server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 t.after(()=>server.close());
 const browser=await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{}),
  args:['--autoplay-policy=no-user-gesture-required'],
 });
 t.after(()=>browser.close());
 const origin=`http://127.0.0.1:${server.httpServer.address().port}`;
 const context=await browser.newContext({hasTouch:true,viewport:{width:834,height:1050},serviceWorkers:'block'});
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage();
 page.setDefaultTimeout(12000);
 await page.addInitScript(()=>{
  const decoded=new WeakSet(),convolvers=new WeakSet();
  window.audioTest={decodedStarts:0,convolvers:0,disconnectedConvolvers:0};
  const decode=BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData=function(...args){
   const result=decode.apply(this,args);
   if(result?.then)result.then(buffer=>decoded.add(buffer)).catch(()=>{});
   return result;
  };
  const sourceStart=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
   if(decoded.has(this.buffer))window.audioTest.decodedStarts++;
   return sourceStart.apply(this,args);
  };
  const createConvolver=BaseAudioContext.prototype.createConvolver;
  BaseAudioContext.prototype.createConvolver=function(...args){
   const node=createConvolver.apply(this,args);convolvers.add(node);window.audioTest.convolvers++;return node;
  };
  const disconnect=AudioNode.prototype.disconnect;
  AudioNode.prototype.disconnect=function(...args){
   if(convolvers.has(this)&&!args.length)window.audioTest.disconnectedConvolvers++;
   return disconnect.apply(this,args);
  };
 });
 const files=[];
 const errors=[];
 page.on('request',request=>{const url=request.url();if(url.includes('meta-nylon-guitar-pilot/')&&url.endsWith('.mp3'))files.push(url.split('/').at(-1));});
 page.on('pageerror',error=>errors.push(error.message));
 const button=name=>page.getByRole('button',{name,exact:true});
 const song={version:1,title:'Nylon and Room browser fixture',bpm:120,beats:4,profile:'traditional',instruments:['Guitar I'],
  bars:[{section:'A',melody:[],chord:'Em'},{section:'A',melody:[],chord:'Em'}],roles:{A:{'Guitar I':'melody'}},protectedBars:{'Guitar I:0':true},
  generatedScore:{'Guitar I':[{pitch:67,start:0,duration:1.5,gate:1,velocity:75,stringMidi:55,guitarFret:12,guitarAttack:'finger',source:'manual'}]}
 };
 await page.goto(origin);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'nylon-room.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(song)),
 });
 await button('Play arrangement from beginning').click();
 await page.waitForFunction(()=>window.audioTest.decodedStarts>0);
 assert.ok(files.includes('55-12-finger.mp3'),'play the song’s exact physical fret');
 assert.ok(files.length<=48,`a preparation requested ${files.length} MP3s`);
 assert.equal(await page.evaluate(()=>window.audioTest.convolvers),0);
 await button('Stop arrangement playback').click();
 await page.locator('summary[aria-label="More workspace actions"]').click();
 const compact=page.locator('.compact-workspace-menu[open]');
 await compact.getByText('Room reverb',{exact:true}).click();
 const room=compact.getByRole('combobox',{name:'Reverb room'});
 assert.equal(await room.inputValue(),'dry');
 await room.selectOption('milonga');
 await compact.getByRole('slider',{name:'Reverb amount'}).fill('0.31');
 const settings=await page.evaluate(()=>JSON.parse(localStorage.getItem('tango-arranger-room-v1')));
 assert.deepEqual(settings,{preset:'milonga',amount:.31});
 await page.keyboard.press('Escape');
 await button('Play arrangement from beginning').click();
 await page.waitForFunction(()=>window.audioTest.convolvers>0&&window.audioTest.decodedStarts>1);
 const beforeStop=await page.evaluate(()=>window.audioTest.disconnectedConvolvers);
 await button('Stop arrangement playback').click();
 await page.waitForFunction(before=>window.audioTest.disconnectedConvolvers>before,beforeStop);
 assert.deepEqual(errors,[]);
});
