import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {preview} from 'vite';

test('Bandoneon pressure runs from held Record contacts through Raw review, replay and Apply',async t=>{
 const server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 t.after(()=>server.close());
 const origin=`http://127.0.0.1:${server.httpServer.address().port}`;
 const browser=await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{}),
  args:['--autoplay-policy=no-user-gesture-required'],
 });
 t.after(()=>browser.close());
 const context=await browser.newContext({hasTouch:true,viewport:{width:1180,height:1000},serviceWorkers:'block'});
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage();
 page.setDefaultTimeout(9000);
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const button=name=>page.getByRole('button',{name,exact:true});
 const project={version:1,title:'Continuous bellows test',bpm:96,beats:4,profile:'traditional',instruments:['Bandoneon I'],
  bars:Array.from({length:3},()=>({section:'A',melody:[],chord:'Em'})),
  roles:{A:{'Bandoneon I':'melody'}},protectedBars:{},generatedScore:{'Bandoneon I':[]}
 };
 await page.goto(origin);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'continuous-bellows.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
 });
 await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Note editor',exact:true}).click();
 await page.getByRole('tab',{name:'Record',exact:true}).click();
 await button('Full-screen recording').click();
 const dialog=page.getByRole('dialog',{name:'Full-screen recording',exact:true});
 const board=dialog.getByRole('region',{name:'Expressive bandoneon recording'});
 await board.waitFor();
 await board.getByRole('button',{name:'Physical',exact:true}).click();
 const slider=board.getByRole('slider',{name:'Bellows pressure'});
 await slider.fill('1');
 await button('Count-in on').click();
 await button('Record and play').click();
 await button('Stop recording').waitFor();
 const cdp=await context.newCDPSession(page);
 const key=hand=>board.getByRole('button',{name:new RegExp('^'+hand+' button ')}).nth(12);
 const left=key('Left'),right=key('Right');
 await left.scrollIntoViewIfNeeded();
 await right.scrollIntoViewIfNeeded();
 const box=(await Promise.all([left.boundingBox(),right.boundingBox()]));
 assert.ok(box.every(Boolean));
 const points=box.map((b,id)=>({x:b.x+b.width/2,y:b.y+b.height/2,id:id+1}));
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
 assert.match(await left.getAttribute('class'),/\bis-held\b/);
 assert.match(await right.getAttribute('class'),/\bis-held\b/);
 await slider.fill('0.57');
 await page.waitForTimeout(75);
 await slider.fill('1.43');
 await page.waitForTimeout(65);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await button('Stop and review recorded notes').click();
 const review=page.locator('#note-panel-capture .capture-draft-review[open]');
 await review.getByRole('button',{name:'Raw',exact:true}).click();
 await review.getByRole('button',{name:/recorded bellows pressure curve/}).first().waitFor();
 await page.evaluate(()=>{
  const original=AudioParam.prototype.linearRampToValueAtTime;
  window.pressureReplay=[];
  AudioParam.prototype.linearRampToValueAtTime=function(value,time){
   window.pressureReplay.push(value);
   return original.call(this,value,time);
  };
 });
 await review.getByRole('button',{name:'Play take',exact:true}).click();
 await page.waitForFunction(()=>[.57,1.43].every(pressure=>window.pressureReplay.some(value=>Math.abs(value-pressure)<1e-6)));
 await review.getByRole('button',{name:'Use as draft',exact:true}).click();
 await review.getByText('Show / manually copy note data',{exact:true}).click();
 const data=JSON.parse(await review.getByRole('textbox',{name:'Recorded note data in JSON'}).inputValue());
 assert.equal(data.notes.length,2);
 for(const note of data.notes){
  const curve=note.bellowsPressureCurve;
  assert.equal(curve[0].at,0);
  assert.equal(curve.at(-1).at,1);
  assert.deepEqual([...new Set(curve.map(point=>point.pressure))],[1,.57,1.43]);
 }
 page.once('dialog',dialog=>dialog.accept());
 await review.getByRole('button',{name:'Apply to Bandoneon I',exact:true}).click();
 const fileMenu=page.locator('summary[aria-label="File operations"]');
 await fileMenu.click();
 const save=button('Save as JSON (.tango.json)');
 const [download]=await Promise.all([page.waitForEvent('download'),save.click()]);
 const written=JSON.parse(await readFile(await download.path(),'utf8')).generatedScore['Bandoneon I'];
 assert.equal(written.length,2);
 assert.deepEqual(written.map(n=>n.bellowsPressureCurve),data.notes.map(n=>n.bellowsPressureCurve));
 const edited=page.locator('.note-event-list .note-event-button').first();
 const inspector=page.getByRole('region',{name:'Selected note properties'});
 const advanced=inspector.locator('details.note-inspector-advanced');
 const pressureCurve=inspector.getByText('Recorded pressure curve',{exact:true});
 async function showNote(){
  await edited.click();
  if(await advanced.getAttribute('open')===null)await advanced.locator('summary').click();
 }
 await showNote();
 await pressureCurve.waitFor();
 await inspector.getByRole('button',{name:'Use constant pressure',exact:true}).click();
 await pressureCurve.waitFor({state:'hidden'});
 assert.ok(await inspector.getByRole('spinbutton',{name:/Bellows pressure/}).isEnabled());
 await button('Undo').click();
 await showNote();
 await pressureCurve.waitFor();
 assert.deepEqual(errors,[]);
});
