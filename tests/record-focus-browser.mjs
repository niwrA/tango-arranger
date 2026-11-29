// Browser acceptance for the production build. Run npm run build first.
import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {chromium} from 'playwright';
import {preview} from 'vite';

let server,browser,origin;
before(async()=>{
 server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 origin=`http://127.0.0.1:${server.httpServer.address().port}`;
 browser=await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{}),
  args:['--autoplay-policy=no-user-gesture-required'],
 });
});
after(async()=>{
 try{await browser?.close();}
 finally{await server?.close();}
});

async function recordFocus(t,inst,viewport){
 const context=await browser.newContext({hasTouch:true,viewport,serviceWorkers:'block'});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage();
 page.setDefaultTimeout(9000);
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const button=name=>page.getByRole('button',{name,exact:true});
 const dialog=page.getByRole('dialog',{name:'Full-screen recording',exact:true});
 const project={
  version:1,title:inst+' browser recording',bpm:96,beats:4,profile:'traditional',instruments:[inst],
  bars:Array.from({length:4},()=>({section:'A',melody:[],chord:'Em'})),
  roles:{A:{[inst]:'melody'}},protectedBars:{},transposeSemitones:1,generatedScore:{[inst]:[]}
 };
 await page.goto(origin);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'record-focus-fixture.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
 });
 await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Note editor',exact:true}).click();
 await page.getByRole('tab',{name:'Record',exact:true}).click();
 assert.equal(await dialog.count(),0);
 const focusButton=button('Full-screen recording');
 await focusButton.click();
 await dialog.waitFor();
 assert.equal(await dialog.evaluate(el=>el===document.activeElement),true);
 const cdp=await context.newCDPSession(page);
 const touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
 async function point(locator,id){
  const box=await locator.boundingBox();
  assert.ok(box,'A playable contact needs a visible target');
  return {x:box.x+box.width/2,y:box.y+box.height/2,id};
 }
 async function finish(){
  await button('Stop and review recorded notes').click();
  await dialog.waitFor({state:'hidden'});
  const review=page.locator('#note-panel-capture .capture-draft-review[open]');
  await review.getByText('Show / manually copy note data',{exact:true}).click();
  const data=JSON.parse(await review.getByRole('textbox',{name:'Recorded note data in JSON'}).inputValue());
  assert.deepEqual(errors,[],'Unexpected app errors while recording');
  return data.notes;
 }
 return {page,button,dialog,focusButton,touch,point,finish};
}

test('Record Focus guitarist: Escape focus, canceled touch, two-string unison and keyboard',async t=>{
 const {page,button,dialog,focusButton,touch,point,finish}=await recordFocus(t,'Guitar I',{width:834,height:1194});
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 assert.equal(await focusButton.evaluate(el=>el===document.activeElement),true);
 await focusButton.click();
 await dialog.waitFor();
 assert.equal(await dialog.evaluate(el=>el===document.activeElement),true);
 assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+8),'Tablet dialog must fit the viewport');

 await button('Count-in on').click();
 await button('Pick').click();
 await button('Record and play').click();
 await button('Stop recording').waitFor();
 const key=(string,fret)=>dialog.locator(`button[data-string-midi="${string}"][data-fret="${fret}"]`);
 const high=key(64,0),fretted=key(59,5),canceled=key(50,0),keyboard=key(45,0);
 await canceled.scrollIntoViewIfNeeded();
 await touch('touchStart',[await point(canceled,1)]);
 assert.equal(await canceled.getAttribute('aria-pressed'),'true');
 await touch('touchCancel');
 assert.equal(await canceled.getAttribute('aria-pressed'),'false');
 await high.scrollIntoViewIfNeeded();
 await fretted.scrollIntoViewIfNeeded();
 await touch('touchStart',[await point(high,2),await point(fretted,3)]);
 assert.equal(await high.getAttribute('aria-pressed'),'true');
 assert.equal(await fretted.getAttribute('aria-pressed'),'true');
 await touch('touchEnd');
 assert.equal(await high.getAttribute('aria-pressed'),'false');
 assert.equal(await fretted.getAttribute('aria-pressed'),'false');

 await keyboard.focus();
 await page.keyboard.down('Enter');
 assert.equal(await keyboard.getAttribute('aria-pressed'),'true');
 await page.keyboard.up('Enter');
 assert.equal(await keyboard.getAttribute('aria-pressed'),'false');
 const notes=await finish();
 assert.deepEqual(notes.map(n=>[n.pitchMidi,n.stringMidi,n.guitarFret,n.guitarAttack]).sort((a,b)=>a[1]-b[1]),
  [[44,45,0,'pick'],[63,59,5,'pick'],[63,64,0,'pick']]);
 const unison=notes.filter(n=>n.pitchMidi===63);
 assert.equal(unison[0].beat,unison[1].beat,'Two fingers on the same contact frame share an onset');
});

test('Record Focus preserves a held note when intentionally returning to compact Record',async t=>{
 const {page,button,dialog,focusButton,touch,point,finish}=await recordFocus(t,'Guitar I',{width:834,height:1194});
 await button('Count-in on').click();
 await button('Record and play').click();
 await button('Stop recording').waitFor();
 const note=dialog.locator('button[data-string-midi="64"][data-fret="0"]');
 await note.scrollIntoViewIfNeeded();
 await touch('touchStart',[await point(note,1)]);
 assert.equal(await note.getAttribute('aria-pressed'),'true');
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 assert.equal(await focusButton.evaluate(el=>el===document.activeElement),true);
 await touch('touchEnd');
 await button('Stop recording').waitFor(); // this was a layout change, not a new take
 await focusButton.click();
 await dialog.waitFor();
 assert.equal(await note.getAttribute('aria-pressed'),'false');
 const notes=await finish();
 assert.deepEqual(notes.map(n=>[n.pitchMidi,n.stringMidi,n.guitarFret]),[[63,64,0]]);
});

test('Record Focus guitarist: real strum crossing after holding into the count-in',async t=>{
 const {page,button,dialog,touch,finish}=await recordFocus(t,'Guitar I',{width:834,height:1194});
 const settings=dialog.locator('summary[aria-label="Recording settings"]');
 await settings.click();
 for(const name of ['Note start grid','Note duration grid']){
  await dialog.getByRole('combobox',{name,exact:true}).selectOption('0');
 }
 await settings.click();
 await dialog.getByRole('combobox',{name:'Guitar chord shape'}).selectOption('Open');
 const pad=dialog.getByRole('group',{name:'Guitar strum strings, low strings first'});
 await pad.scrollIntoViewIfNeeded();
 await button('Record and play').click();
 await dialog.getByText(/Count-in.*3\/4/).waitFor();
 const rect=await pad.boundingBox();
 assert.ok(rect);
 const p=(row,x)=>({x:rect.x+x*rect.width,y:rect.y+(row+.5)*rect.height/6,id:4});
 await touch('touchStart',[p(0,.25)]);
 await dialog.getByText(/Rec.*beat 1/).waitFor();
 // A real same-row movement after count-in provides the last sample for
 // interpolation; the following crossing must not be backdated to count-in.
 await touch('touchMove',[p(0,.7)]);
 await page.waitForTimeout(60);
 await touch('touchMove',[p(2,.7)]);
 await touch('touchEnd');
 await button('Damp strings').click();
 const notes=await finish();
 assert.deepEqual(notes.map(n=>n.stringMidi),[40,45,50]);
 assert.ok(notes.every(n=>n.guitarStroke==='down'&&n.guitarAttack==='finger'));
 assert.ok(notes[0].beat<notes[2].beat,'Raw string crossings retain distinct attack times');
});

test('Record Focus bandoneon: physical buttons, direction lock, pressure and attack metadata',async t=>{
 const {button,dialog,touch,point,finish}=await recordFocus(t,'Bandoneon I',{width:390,height:844});
 const input=dialog.getByRole('region',{name:'Expressive bandoneon recording'});
 await input.getByRole('slider',{name:'Bellows pressure'}).fill('1.2');
 const push=button('→ Push · Close ←'),pull=button('← Pull · Open →');
 await push.click();
 await button('Count-in on').click();
 await button('Record and play').click();
 await button('Stop recording').waitFor();
 const articulation=input.getByRole('combobox',{name:'Bandoneon articulation'});
 for(const [i,style] of ['short','knee','arrastre','shake'].entries()){
  await articulation.selectOption(style);
  const key=input.getByRole('button',{name:/^Right button /}).nth(12+i);
  await key.scrollIntoViewIfNeeded();
  await touch('touchStart',[await point(key,1)]);
  assert.match(await key.getAttribute('class'),/\bis-held\b/);
  assert.equal(await push.getAttribute('aria-pressed'),'true');
  assert.equal(await pull.isDisabled(),true);
  assert.equal(await articulation.isDisabled(),true);
  await touch('touchEnd');
  assert.equal(await pull.isEnabled(),true);
 }
 const notes=await finish();
 assert.equal(notes.length,4);
 assert.equal(new Set(notes.map(n=>n.bandoneonButtonId)).size,4);
 assert.ok(notes.every(n=>n.bandoneonButtonId.startsWith('right:')&&n.bellowsDirection==='push'&&n.bellowsPressure===1.2));
 assert.deepEqual(notes.map(n=>n.bellowsAttack??'shake '+n.bellowsShake).sort(),['arrastre','knee','shake 7','short']);
});
