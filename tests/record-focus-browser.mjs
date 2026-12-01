// Browser acceptance for the production build. Run npm run build first.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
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

async function recordFocus(t,inst,viewport,verifyCompact,customize,initialize){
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
 customize?.(project);
 await initialize?.(page);
 await page.goto(origin);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'record-focus-fixture.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
 });
 await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Note editor',exact:true}).click();
 await page.getByRole('tab',{name:'Record',exact:true}).click();
 assert.equal(await dialog.count(),0);
 await verifyCompact?.({page,button});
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

test('Bandoneon Record defaults to physical layout and retains modern Piano across full screen',async t=>{
 const physical='Expressive bandoneon recording',piano='Scrollable playable piano keyboard';
 const {page,button,dialog,touch,point,finish}=await recordFocus(t,'Bandoneon I',{width:390,height:844},async ({page,button})=>{
  await page.getByRole('region',{name:physical}).waitFor();
  assert.equal(await button('Bandoneon').getAttribute('aria-pressed'),'true');
  assert.equal(await button('Legacy input').count(),0);
  await button('Piano').click();
  await page.getByRole('region',{name:piano}).waitFor();
  assert.equal(await button('Piano').getAttribute('aria-pressed'),'true');
  assert.equal(await page.getByRole('region',{name:physical}).count(),0);
 });
 await dialog.getByRole('region',{name:piano}).waitFor();
 await button('Show all keys for this part').click();
 const keys=dialog.locator('.tutor-piano-key');
 assert.ok(await keys.count()<88,'Piano should not show all 88 pitches for bandoneon');
 assert.ok(await keys.filter({visible:true}).count()>1);
 const key=keys.filter({visible:true}).and(dialog.locator('button:not([disabled])')).nth(2);
 const pitch=Number(await key.getAttribute('data-pitch'));
 await button('Count-in on').click();
 await button('Record and play').click();
 await button('Stop recording').waitFor();
 await key.scrollIntoViewIfNeeded();
 await touch('touchStart',[await point(key,1)]);
 assert.equal(await key.getAttribute('aria-pressed'),'true');
 await touch('touchEnd');
 const notes=await finish();
 assert.deepEqual(notes.map(n=>[n.pitchMidi,n.bandoneonButtonId]),[[pitch,undefined]],'Piano enters the destination part without physical button metadata');
 await page.getByRole('region',{name:piano}).waitFor();
 await button('Bandoneon').click();
 await page.getByRole('region',{name:physical}).waitFor();
});

test('Violin Keys uses the modern piano layout in compact and Focus Record, but plays bowed samples',async t=>{
 const h=await recordFocus(t,'Violin I',{width:390,height:844},async ({page,button})=>{
  await page.getByRole('region',{name:'Playable violin input'}).waitFor();
  await button('Keys').click();
  await page.getByRole('region',{name:'Scrollable playable piano keyboard'}).waitFor();
  assert.equal(await button('Keys').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.capture-keybed:visible').count(),0);
 },p=>{p.transposeSemitones=0;},async page=>{
  await page.addInitScript(()=>{
   window.violinKeySamples=0;
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){
    if(this.loop&&this.buffer?.numberOfChannels===1&&this.loopStart>.2)window.violinKeySamples++;
    return start.apply(this,args);
   };
  });
 });
 const keyboard=h.dialog.getByRole('region',{name:'Scrollable playable piano keyboard'});
 await keyboard.waitFor();
 await h.button('Show all keys for this part').click();
 const keys=keyboard.locator('.tutor-piano-key'),pitches=await keys.evaluateAll(els=>els.map(el=>Number(el.dataset.pitch)));
 assert.ok(pitches.length<88&&Math.min(...pitches)>=55,'The keys use the violin register rather than all 88 pitches');
 const target=keyboard.locator('button[data-pitch="69"]');
 await target.scrollIntoViewIfNeeded();
 const point=await h.point(target,701);
 await h.touch('touchStart',[point]);await h.page.waitForTimeout(140);await h.touch('touchEnd');
 await h.page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.includes('/samples/bowed-2026a/')));
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 await target.scrollIntoViewIfNeeded();
 await h.touch('touchStart',[await h.point(target,702)]);
 await target.and(keyboard.locator('[aria-pressed="true"]')).waitFor();
 await h.page.waitForFunction(()=>window.violinKeySamples>0);
 await h.page.waitForTimeout(100);await h.touch('touchEnd');
 const notes=await h.finish();
 assert.deepEqual(notes.map(n=>n.pitchMidi),[69]);
 assert.ok(notes.every(n=>n.stringMidi===undefined),'Piano input does not invent a physical string');
});

test('Piano Record opens the same modern keyboard in compact and full screen',async t=>{
 const piano='Scrollable playable piano keyboard';
 const {dialog,button}=await recordFocus(t,'Piano',{width:834,height:1194},async ({page})=>{
  await page.getByRole('region',{name:piano}).waitFor();
 });
 await dialog.getByRole('region',{name:piano}).waitFor();
 await button('Show all 88 piano keys').click();
 assert.equal(await dialog.locator('.tutor-piano-key').count(),88);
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

async function openFocusedInstrument(t,inst,notes,viewport={width:834,height:1194}){
 const context=await browser.newContext({hasTouch:true,viewport,serviceWorkers:'block'});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage();
 page.setDefaultTimeout(9000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  window.playableAudio={start:0,stop:0};
  for(const type of [window.AudioBufferSourceNode,window.OscillatorNode]){
   for(const method of ['start','stop']){
    const original=type.prototype[method];
    type.prototype[method]=function(...args){
     window.playableAudio[method]++;
     return original.apply(this,args);
    };
   }
  }
 });
 const button=name=>page.getByRole('button',{name,exact:true});
 const project={version:1,title:'Expressive practice',bpm:96,beats:4,profile:'traditional',instruments:[inst],
  bars:[{section:'A',melody:[],chord:'Em'}],roles:{A:{[inst]:'melody'}},protectedBars:{},generatedScore:{[inst]:notes}};
 await page.goto(origin);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'expressive-practice.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
 });
 await button('Show live performance').click();
 await page.getByRole('button',{name:/^Expand .* instrument$/}).click();
 const dialog=page.getByRole('dialog',{name:/^Focused .* instrument$/});
 await dialog.waitFor();
 return {page,button,dialog,errors};
}

test('Interactive guitar: passive focus is silent; Free Play owns notes and Tutor recognizes the physical harmonic',async t=>{
 const {page,button,dialog,errors}=await openFocusedInstrument(t,'Guitar I',[
  {pitch:76,start:0,duration:1,stringMidi:64,guitarFret:12,guitarTechnique:'natural-harmonic'},
  {pitch:64,start:1,duration:1,stringMidi:64,guitarFret:0},
 ]);
 const free=dialog.getByRole('region',{name:'Instrument Free Play'});
 assert.equal(await free.count(),0);
 assert.equal(await page.evaluate(()=>window.playableAudio.start),0);
 await button('Free Play').click();
 await free.waitFor();
 assert.equal(await page.evaluate(()=>window.playableAudio.start),0,'opening Free Play never sounds a note');
 const key=free.locator('button[data-string-midi="64"][data-fret="0"]');
 await key.scrollIntoViewIfNeeded();
 await page.mouse.move(...await key.evaluate(el=>{const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];}));
 await page.mouse.down();
 await page.waitForFunction(()=>window.playableAudio.start>0);
 const initialStops=await page.evaluate(()=>window.playableAudio.stop);
 await page.keyboard.press('Escape');
 await page.waitForFunction(n=>window.playableAudio.stop>n,initialStops);
 await page.mouse.up();
 await page.getByRole('button',{name:/^Expand .* instrument$/}).click();
 assert.equal(await free.count(),0,'returning to focus does not restore interactive mode');
 await button("Learn this instrument's notes").click();
 await button('Play on screen').click();
 await button('Expressive keys').click();
 const target=dialog.getByRole('button',{name:/Play E5 on string 1 fret 12, practice target/});
 await target.waitFor();
 await target.focus();await page.keyboard.press('Enter');
 await dialog.getByText('Correct · E5',{exact:true}).waitFor();
 await button('✓ Expressive keys').click();
 assert.equal(await dialog.getByRole('region',{name:'Playable guitar'}).count(),0,'classic Tutor remains available');
 assert.deepEqual(errors,[]);
});

test('Bandoneon articulation sits beside the bellows direction, with icons on wide layouts and a compact select on a phone',async t=>{
 for(const width of [390,834]){
  const {dialog,button,page,errors}=await openFocusedInstrument(t,'Bandoneon I',[{pitch:60,start:0,duration:1,bellowsDirection:'push'}],{width,height:1194});
  await button('Free Play').click();
  const panel=dialog.getByRole('region',{name:'Instrument Free Play'});
  const toolbar=panel.locator('.capture-bandoneon-toolbar');
  const push=toolbar.getByRole('button',{name:'→ Push · Close ←'});
  await push.click();
  assert.equal(await push.locator('svg').count(),1);
  const select=toolbar.getByRole('combobox',{name:'Bandoneon articulation'});
  if(width===390){
   assert.equal(await select.isVisible(),true);
   await select.selectOption('arrastre');
   assert.ok((await select.boundingBox()).width<width*.7);
  }else{
   assert.equal(await select.isVisible(),false);
   const arrastre=toolbar.getByRole('button',{name:'Arrastre · lead-in'});
   await arrastre.click();
   assert.equal(await arrastre.getAttribute('aria-pressed'),'true');
   assert.equal(await arrastre.locator('svg').count(),1);
   const directionBox=await push.boundingBox(),attackBox=await arrastre.boundingBox();
   assert.ok(Math.abs(directionBox.y-attackBox.y)<8,`Articulation is on the same row as Pull and Push: ${JSON.stringify({directionBox,attackBox})}`);
  }
  assert.equal(await page.evaluate(()=>window.playableAudio.start),0,'settings are silent until pressed notes');
  await button('✓ Free Play').click();
  await button("Learn this instrument's notes").click();
  await button('Play on screen').click();
  await button('Expressive keys').click();
  const target=dialog.getByRole('button',{name:/button.*practice target/}).first();
  await target.waitFor();
  await target.focus();await page.keyboard.press('Enter');
  await dialog.getByText('Correct · C4',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
 }
});

test('Bandoneon Record uses the available width in compact and full-screen layouts',async t=>{
 const {page,button,dialog}=await recordFocus(t,'Bandoneon I',{width:1536,height:1060});
 const toolbar=dialog.locator('.capture-bandoneon-toolbar');
 assert.equal(await toolbar.getByRole('button',{name:'← Pull · Open →'}).innerText(),'','Pull has an icon and an accessible name, not a visible label');
 const full=await dialog.getByRole('group',{name:'Playable bandoneon keyboard'}).boundingBox();
 const dialogBox=await dialog.boundingBox();
 assert.ok(full.width>=dialogBox.width-26,`Full-screen keyboard must follow window width: ${full.width}/${dialogBox.width}`);
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 const compact=page.locator('#capture-focus-panel');
 const board=compact.getByRole('group',{name:'Playable bandoneon keyboard'});
 await board.waitFor();
 const inner=await board.boundingBox(),outer=await compact.boundingBox();
 assert.ok(inner.width>=outer.width-18,`Compact keyboard must follow panel width: ${inner.width}/${outer.width}`);
 assert.equal(await compact.getByRole('button',{name:'Bandoneon',exact:true}).getAttribute('aria-pressed'),'true');
});

test('Record Focus two-hand guitar freezes the grip for a strum and keeps Drop D slide metadata',async t=>{
 const {page,button,dialog,touch,point,finish}=await recordFocus(t,'Guitar I',{width:834,height:1194});
 const guitar=dialog.locator('.guitar-input');
 const key=(string,fret)=>guitar.locator('button[data-string-midi="'+string+'"][data-fret="'+fret+'"]');
 const bass=key(40,2),higher=key(40,4);
 await guitar.getByLabel('Guitar tuning').selectOption('dropD');
 await guitar.getByLabel('Capo').selectOption('2');
 assert.match(await key(40,0).innerText(),/E2/);
 await guitar.getByLabel('Capo').selectOption('0');
 assert.match(await key(40,0).innerText(),/D2/);
 await button('Fret + strum').click();
 await button('Hybrid').click();
 await button('Count-in on').click();await button('Record and play').click();await button('Stop recording').waitFor();
 const pad=guitar.getByRole('group',{name:'Guitar strum strings, low strings first'});
 const lowStrum=pad.getByRole('button',{name:/Strum string 6/});
 const highStrum=pad.getByRole('button',{name:/Strum string 1/});
 await bass.scrollIntoViewIfNeeded();const finger=await point(bass,1);
 await touch('touchStart',[finger]);
 assert.equal(await bass.getAttribute('aria-pressed'),'true');
 assert.equal(await guitar.locator('.guitar-input-key.is-sounding').count(),0);
 const pluck=await point(lowStrum,2);
 await touch('touchStart',[finger,pluck]);
 await touch('touchMove',[finger,await point(highStrum,2)]);
 await page.waitForTimeout(140);await touch('touchEnd');
 await page.waitForTimeout(180);
 await highStrum.focus();await page.keyboard.press('Enter');
 await page.waitForTimeout(230);
 await button('Play notes').click();
 await guitar.getByLabel('Finger motion').selectOption('slide');
 const slideStart=await point(bass,3),slideEnd=await point(higher,3);
 await touch('touchStart',[slideStart]);await page.waitForTimeout(75);
 await touch('touchMove',[slideEnd]);await page.waitForTimeout(90);await touch('touchEnd');
 await page.waitForTimeout(150);
 await touch('touchStart',[slideStart]);await touch('touchMove',[slideEnd]);await touch('touchCancel');
 const notes=await finish();
 assert.ok(notes.some(n=>n.stringMidi===40&&n.pitchMidi===39&&n.guitarFret===2&&n.guitarAttack==='pick'));
 assert.ok(notes.some(n=>n.stringMidi===64&&n.guitarAttack==='finger'));
 const slides=notes.filter(n=>n.gesture?.kind==='portamento');
 assert.equal(slides.length,1);assert.equal(slides[0].gesture.points[0].pitch,39);assert.equal(slides[0].gesture.points.at(-1).pitch,41);
 assert.equal(slides[0].guitarCaptureSetup.tuning[0],38);
});

test('Record Focus can reattack two held bisonoric buttons at the same reversal',async t=>{
 const {page,button,dialog,touch,point,finish}=await recordFocus(t,'Bandoneon I',{width:834,height:1194});
 const input=dialog.getByRole('region',{name:'Expressive bandoneon recording'});
 const reverse=input.getByRole('checkbox',{name:'Reattack held buttons on reversal'});
 await reverse.check();
 await input.getByRole('slider',{name:'Bellows pressure'}).fill('1.15');
 const keys=input.locator('.capture-bandoneon-key').filter({visible:true});
 const picks=await keys.evaluateAll(all=>all.map((el,i)=>({i,t:el.title})).filter(e=>{
  const m=e.t.match(/pull (\S+) \/ push (\S+)/);return m&&m[1]!==m[2];
 }).slice(0,2).map(e=>e.i));
 assert.equal(picks.length,2);
 const [one,two]=picks.map(i=>keys.nth(i));
 await button('Count-in on').click();await button('Record and play').click();await button('Stop recording').waitFor();
 await one.scrollIntoViewIfNeeded();await two.scrollIntoViewIfNeeded();
 await touch('touchStart',[await point(one,11),await point(two,12)]);
 await page.waitForTimeout(160);
 const push=button('→ Push · Close ←');assert.equal(await push.isEnabled(),true);
 await push.evaluate(el=>el.click());
 assert.match(await one.getAttribute('class'),/\bis-held\b/);assert.match(await two.getAttribute('class'),/\bis-held\b/);
 await page.waitForTimeout(140);await touch('touchEnd');
 const notes=await finish();
 for(const id of new Set(notes.map(n=>n.bandoneonButtonId))){
  const pair=notes.filter(n=>n.bandoneonButtonId===id);assert.equal(pair.length,2);
  assert.deepEqual(pair.map(n=>n.bellowsDirection),['pull','push']);
  assert.notEqual(pair[0].pitchMidi,pair[1].pitchMidi);
  assert.ok(pair.every(n=>n.bellowsPressure===1.15));
 }
 assert.equal(new Set(notes.map(n=>n.bandoneonButtonId)).size,2);
});

test('Recording Studio keeps independent loop takes and clips a held punch note without changing the score before Apply',async t=>{
 const h=await recordFocus(t,'Piano',{width:834,height:1194});
 const settings=h.dialog.getByLabel('Recording settings',{exact:true});
 await settings.click();
 const mode=h.dialog.getByLabel('Recording mode',{exact:true});
 assert.equal(await mode.inputValue(),'new');
 await h.dialog.getByLabel('Punch in/out',{exact:true}).check();
 await h.dialog.getByLabel('Punch in (beats from range start)',{exact:true}).fill('0.5');
 await h.dialog.getByLabel('Punch out (beats from range start)',{exact:true}).fill('2');
 await h.dialog.getByLabel('Mute backing while recording',{exact:true}).check();
 await settings.click();
 await h.dialog.getByRole('button',{name:'Count-in on',exact:true}).click();
 await h.dialog.getByRole('button',{name:'Loop off',exact:true}).click();
 await h.dialog.getByRole('button',{name:'Record and play',exact:true}).click();
 await h.dialog.getByText(/Rec · m1 beat 1/).waitFor();
 const white=h.dialog.locator('.tutor-piano-key:not(.tutor-black-key)');
 const pianoPoint=async (key,id)=>{const box=await key.boundingBox();assert.ok(box);return {x:box.x+box.width*.5,y:box.y+box.height*.8,id};};
 const c=await pianoPoint(white.nth(2),71);
 await h.touch('touchStart',[c]);
 await h.dialog.getByText(/Rec · m1 beat 3/).waitFor();
 await h.touch('touchEnd');
 await h.dialog.getByText(/Rec · m1 beat 2.+pass 2/).waitFor({timeout:17000});
 const d=await pianoPoint(white.nth(4),72);
 await h.touch('touchStart',[d]);await h.page.waitForTimeout(150);await h.touch('touchEnd');
 await h.finish();
 const studio=h.page.getByRole('region',{name:'Recording takes',exact:true});
 const picker=studio.getByLabel('Compare takes',{exact:true});
 const passes=await picker.locator('option').allTextContents();
 assert.equal(passes.filter(x=>x.includes('pass')).length,2);
 const first=await picker.locator('option').filter({hasText:'pass 1'}).getAttribute('value');
 await picker.selectOption(first);
 const take=JSON.parse(await h.page.getByRole('textbox',{name:'Recorded note data in JSON'}).inputValue());
 assert.equal(take.notes.length,1);
 assert.equal(take.notes[0].beat,1.5);
 assert.ok(take.notes[0].beat-1+take.notes[0].durationBeats<=2);
 await studio.getByLabel('Take name',{exact:true}).fill('Piano punch A');
 await studio.getByRole('button',{name:'Save as alternative',exact:true}).click();
 await picker.locator('option:checked').filter({hasText:'Piano punch A'}).waitFor({state:'attached'});
 async function exportProject(){
  await h.page.locator('summary[aria-label="File operations"]').click();
  const [download]=await Promise.all([h.page.waitForEvent('download'),h.button('Save as JSON (.tango.json)').click()]);
  return JSON.parse(await readFile(await download.path(),'utf8'));
 }
 let written=await exportProject();
 assert.equal(written.generatedScore.Piano.length,0);
 assert.equal(written.recordingStudio.takes[0].name,'Piano punch A');
 const apply=h.page.getByRole('button',{name:'Apply to Piano',exact:true});
 h.page.once('dialog',dialog=>dialog.dismiss());
 await apply.click();
 written=await exportProject();
 assert.equal(written.generatedScore.Piano.length,0);
 h.page.once('dialog',dialog=>dialog.accept());
 await apply.click();
 written=await exportProject();
 assert.equal(written.generatedScore.Piano.length,1);
 const undo=h.page.getByRole('button',{name:'Undo',exact:true}).first();
 assert.ok(await undo.isEnabled());
 await undo.click();
 written=await exportProject();
 assert.equal(written.generatedScore.Piano.length,0);
 assert.equal(written.recordingStudio.takes[0].name,'Piano punch A');
});

test('Note Editor Delete & shift previews a part-only change, protects its destination, and undoes in one step',async t=>{
 const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(9000);
 page.on('pageerror',error=>errors.push(error.message));
 const button=name=>page.getByRole('button',{name,exact:true});
 const piano=[{pitch:60,start:2,duration:1.5,gate:.25},{pitch:64,start:4,duration:.5,source:'imported'},
  {pitch:67,start:5.25,duration:.5},{pitch:69,start:8,duration:1}];
 const violin=[{pitch:72,start:4,duration:1}];
 const project={version:1,title:'Ripple Delete test',bpm:96,beats:4,profile:'traditional',
  instruments:['Piano','Violin I'],bars:Array.from({length:3},()=>({section:'A',melody:[],chord:'Am'})),
  roles:{A:{Piano:'chords','Violin I':'melody'}},protectedBars:{'Piano:0':true},
  generatedScore:{Piano:piano,'Violin I':violin}};
 await page.goto(origin);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({
  name:'ripple-delete.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))
 });
 await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Note editor',exact:true}).click();
 const editor=page.getByRole('toolbar',{name:'Note editing workspace'});
 await editor.locator('.note-toolbar-part select').first().selectOption('Piano');
 const cut=page.locator('.note-event-button').filter({hasText:/C4.*beat 3.*1.5 beats/});
 const props=page.getByRole('region',{name:'Selected note properties'});
 const preview=page.locator('.musical-preview-row');
 async function exportProject(){
  const menu=page.locator('summary[aria-label="File operations"]');
  if(!(await menu.evaluate(el=>el.parentElement.open)))await menu.click();
  const [download]=await Promise.all([page.waitForEvent('download'),button('Save as JSON (.tango.json)').click()]);
  return JSON.parse(await readFile(await download.path(),'utf8'));
 }
 const timing=part=>part.map(n=>[n.pitch,n.start,n.duration]);
 await cut.click();
 await props.getByRole('button',{name:'Delete & shift',exact:true}).click();
 await preview.getByText('Preview · Delete & shift · 3 later note(s) earlier by 1.5 beat(s) in Piano · 3 measure(s)',{exact:true}).waitFor();
 const allow=preview.getByRole('checkbox',{name:/Include protected notes and measures/});
 const apply=preview.getByRole('button',{name:'Apply',exact:true});
 assert.equal(await allow.isChecked(),false);
 assert.equal(await apply.isDisabled(),true);
 assert.equal(await page.locator('[data-edit-preview="deleted"]').count(),1);
 await preview.getByRole('button',{name:'Cancel',exact:true}).click();
 assert.deepEqual(timing((await exportProject()).generatedScore.Piano),timing(piano),'Canceled ripple leaves original timing');

 // The same explicit preview is available from the focused note controls.
 await button('Expand note editor to full screen').click();
 const focus=page.getByRole('region',{name:'Selected note quick editing'});
 await focus.getByRole('button',{name:'Delete & shift',exact:true}).click();
 assert.equal(await allow.isChecked(),false);
 await allow.check();
 await apply.click();
 await preview.waitFor({state:'hidden'});
 await button('Exit focused note editor').click();
 const written=await exportProject();
 assert.deepEqual(timing(written.generatedScore.Piano),[[64,2.5,.5],[67,3.75,.5],[69,6.5,1]]);
 assert.deepEqual(timing(written.generatedScore['Violin I']),timing(violin));
 assert.deepEqual(written.bars.map(b=>b.chord),['Am','Am','Am']);
 assert.equal(written.protectedBars['Piano:2'],true,'the former last note must remain removed from measure three');
 await editor.getByRole('button',{name:'Undo',exact:true}).click();
 assert.deepEqual(timing((await exportProject()).generatedScore.Piano),timing(piano));

 await cut.click();
 await props.getByRole('button',{name:'Delete note',exact:true}).click();
 assert.deepEqual(timing((await exportProject()).generatedScore.Piano),timing(piano.slice(1)),'plain Delete does not move notes');
 await page.locator('.note-grid-scroll').evaluateAll(grids=>{for(const grid of grids)grid.scrollLeft=grid.scrollWidth;});
 await page.locator('.note-bar[title^="A4 ·"]').click();
 await button('Expand note editor to full screen').click();
 await focus.getByRole('button',{name:'Delete & shift',exact:true}).click();
 const reason=focus.getByRole('alert').filter({hasText:'There are no later notes in this part. Use Delete.'});
 await reason.waitFor();
 assert.equal(await preview.count(),0);
 assert.deepEqual(errors,[]);
});

test('Smart Play follows mid-measure chord changes, plays without writing, and records only the sounded pattern',async t=>{
 const h=await recordFocus(t,'Flute',{width:834,height:1194},undefined,p=>{
  p.bars[0].chord='Dm/F,A7/C#';
  p.bars[1].chord='';p.bars[2].chord='';p.bars[3].chord='';
 });
 const panel=h.dialog.locator('details.smart-play');
 await panel.locator('summary').click();
 await panel.getByRole('group',{name:'Smart Play pads'}).getByRole('button',{name:/Slash bass/}).waitFor();
 await panel.getByLabel('Smart Play mode').selectOption('pattern');
 await panel.getByLabel('Smart Play pattern').selectOption('walking');
 await panel.getByRole('button',{name:'Play pattern',exact:true}).click();
 await panel.getByRole('button',{name:'Stop pattern',exact:true}).waitFor();
 await h.dialog.getByText(/Play · m1 beat 3/).waitFor();
 assert.match(await panel.locator('summary').innerText(),/Bb7\/D/);
 await panel.getByRole('button',{name:'Stop pattern',exact:true}).click();
 assert.equal(await h.button('Stop and review recorded notes').isDisabled(),true);
 await panel.getByLabel('Smart Play destination').selectOption('record');
 await panel.getByRole('button',{name:'Record pattern',exact:true}).click();
 await h.dialog.getByText(/Count-in · /).first().waitFor();
 await panel.getByRole('button',{name:'Stop pattern',exact:true}).click();
 assert.equal(await h.button('Stop and review recorded notes').isDisabled(),true,'stop cancels a future pattern before audio is due');
 await h.dialog.getByRole('button',{name:'Count-in on',exact:true}).click();
 await panel.getByRole('button',{name:'Record pattern',exact:true}).click();
 await h.dialog.getByText(/Rec · m1 beat 4/).waitFor();
 const written=await h.finish();
 assert.ok(written.length>=3);
 assert.deepEqual([...new Set(written.map(n=>n.measure))],[1]);
 assert.equal(written[0].pitchMidi%12,5,'written slash bass F, independent of +1 concert transpose');
 assert.ok(written.every(n=>Number.isInteger(n.pitchMidi)));
 await h.page.locator('summary[aria-label="File operations"]').click();
 const [download]=await Promise.all([h.page.waitForEvent('download'),h.button('Save as JSON (.tango.json)').click()]);
 const project=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.deepEqual(project.generatedScore.Flute,[]);
});

test('Bowed Free Play and expressive Tutor reuse the physical string fingerboard without sounding in passive focus',async t=>{
 const {page,button,dialog,errors}=await openFocusedInstrument(t,'Violin I',[
  {pitch:62,start:0,duration:1,stringMidi:62,technique:'arco'},
  {pitch:64,start:1,duration:1,stringMidi:62,technique:'arco'},
 ]);
 assert.equal(await page.evaluate(()=>window.playableAudio.start),0);
 await button('Free Play').click();
 const free=dialog.getByRole('region',{name:'Instrument Free Play'});
 const play=free.locator('.bowed-input button[data-string-midi="62"][data-pitch="62"]');
 await play.waitFor();
 assert.equal(await page.evaluate(()=>window.playableAudio.start),0);
 await play.focus();await page.keyboard.press('Enter');
 await page.waitForFunction(()=>window.playableAudio.start>0);
 await button('✓ Free Play').click();
 await button("Learn this instrument's notes").click();
 await button('Play on screen').click();
 await button('Expressive keys').click();
 const target=dialog.locator('.bowed-input button.bowed-target[data-string-midi="62"][data-pitch="62"]');
 await target.waitFor();
 await target.focus();await page.keyboard.press('Enter');
 await dialog.getByText('Correct · D4',{exact:true}).waitFor();
 await button('✓ Expressive keys').click();
 assert.equal(await dialog.locator('.bowed-input').count(),0);
 assert.deepEqual(errors,[]);
});

test('Bandoneon chord strips record independent bass and treble with physical button metadata',async t=>{
 const h=await recordFocus(t,'Bandoneon I',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;p.bars[0].chord='Dm/F';});
 const input=h.dialog.getByRole('region',{name:'Expressive bandoneon recording'});
 await input.getByRole('button',{name:'Chords',exact:true}).click();
 const strip=input.getByRole('region',{name:'Dm/F chord strip',exact:true});
 const bass=strip.getByRole('button',{name:/^Bass /}).first(),treble=strip.getByRole('button',{name:/^Right-hand reeds /}).first();
 assert.ok(await bass.isEnabled());assert.ok(await treble.isEnabled());
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 await bass.scrollIntoViewIfNeeded();
 const left=await h.point(bass,211),right=await h.point(treble,212);
 await h.touch('touchStart',[left]);assert.equal(await bass.getAttribute('aria-pressed'),'true');assert.equal(await treble.getAttribute('aria-pressed'),'false');
 await h.touch('touchStart',[left,right]);assert.equal(await treble.getAttribute('aria-pressed'),'true');
 assert.ok(await input.getByRole('button',{name:'Push · Close'}).isDisabled());
 await h.page.waitForTimeout(170);await h.touch('touchEnd');
 const notes=await h.finish();
 assert.ok(notes.some(n=>n.staffOverride===2&&n.pitchMidi%12===5));
 assert.deepEqual(new Set(notes.filter(n=>n.staffOverride===1).map(n=>n.pitchMidi%12)),new Set([2,5,9]));
 assert.equal(new Set(notes.map(n=>n.bandoneonButtonId)).size,4);
 assert.ok(notes.every(n=>n.bellowsDirection==='pull'));
});

test('Bandoneon chord and note pads share held reeds; Stop cancels a queued arpeggio',async t=>{
 const h=await recordFocus(t,'Bandoneon I',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;p.bars[0].chord='Dm/F';});
 const input=h.dialog.getByRole('region',{name:'Expressive bandoneon recording'});
 assert.equal(await input.getByRole('button',{name:'Physical',exact:true}).getAttribute('aria-pressed'),'true');
 await input.getByRole('button',{name:'Chords',exact:true}).click();
 const strip=input.getByRole('region',{name:'Dm/F chord strip',exact:true});
 const bassPads=input.getByRole('group',{name:'Left hand note pads'}).locator('button');
 const padIds=await bassPads.evaluateAll(els=>els.map(el=>el.dataset.buttonId));
 const bassIds=await strip.getByRole('button',{name:/^Bass /}).evaluateAll(els=>els.map(el=>el.dataset.buttonId));
 const shared=bassIds.find(id=>padIds.includes(id));assert.ok(shared);
 const pad=bassPads.and(input.locator(`[data-button-id="${shared}"]`)),bass=strip.locator(`[data-button-id="${shared}"]`);
 const treble=strip.getByRole('button',{name:/^Right-hand reeds /}).first();
 const settings=h.dialog.getByLabel('Recording settings',{exact:true});
 await settings.click();
 for(const name of ['Note start grid','Note duration grid'])await h.dialog.getByRole('combobox',{name,exact:true}).selectOption('0');
 await settings.click();
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const pointer=(target,type,pointerId)=>target.dispatchEvent(type,{pointerId,button:0,pointerType:'touch'});
 await pointer(pad,'pointerdown',61);await pointer(bass,'pointerdown',62);
 await pointer(bass,'pointerup',62);
 assert.equal(await pad.getAttribute('aria-pressed'),'true');
 await h.page.waitForTimeout(130);
 await pointer(pad,'pointerup',61);
 assert.equal(await pad.getAttribute('aria-pressed'),'false');
 await input.getByLabel('Arpeggio',{exact:true}).selectOption('down');
 await input.getByRole('slider',{name:'Arpeggio spacing'}).fill('160');
 await pointer(treble,'pointerdown',68);await h.page.waitForTimeout(85);
 await h.button('Stop recording').dispatchEvent('click');
 await h.page.waitForTimeout(350);
 const notes=await h.finish();
 assert.equal(notes.filter(n=>n.bandoneonButtonId===shared).length,1,'Shared pad and shortcut record only one held bass');
 assert.equal(notes.filter(n=>n.staffOverride===1).length,1,'Only the arpeggio tone heard before Stop is recorded');
});

test('Violin Harmony sets reachable physical double stops and only plays when the player bows',async t=>{
 const h=await recordFocus(t,'Violin I',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;p.bars[0].chord='Dm';p.bars[1].chord='C';});
 const input=h.dialog.getByRole('region',{name:'Playable violin input'});
 await input.getByRole('button',{name:'Chord tones',exact:true}).click();
 const deck=input.getByRole('region',{name:'Fingerboard harmony controls',exact:true});
 await deck.getByRole('button',{name:/^Set double stop/}).click();
 const bow=input.getByRole('button',{name:/Hold bow/});
 assert.equal(await bow.isEnabled(),true);
 await deck.getByRole('button',{name:'C',exact:true}).click();
 assert.equal(await input.locator('.bowed-position[aria-pressed=true]').count(),0,'Changing chord disarms the old automatic double stop');
 await deck.getByRole('button',{name:/^Set double stop/}).click();
 assert.ok(await input.locator('.bowed-harmony-note').count()>=2);
 assert.equal(await input.locator('.bowed-sounding').count(),0);
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 await bow.scrollIntoViewIfNeeded();
 await h.touch('touchStart',[await h.point(bow,221)]);
 await h.page.waitForTimeout(180);await h.touch('touchEnd');
 const notes=await h.finish();
 assert.equal(notes.length,2);assert.equal(new Set(notes.map(n=>n.stringMidi)).size,2);
 assert.ok(notes.every(n=>[0,4,7].includes(n.pitchMidi%12)&&n.technique==='arco'));
});

test('Piano chord strips play a bass inversion and a treble voicing independently and capture the two staffs',async t=>{
 const h=await recordFocus(t,'Piano',{width:834,height:1194},undefined,p=>{p.transposeSemitones=2;p.bars[0].chord='Dm/F';});
 const surface=h.dialog.getByRole('region',{name:'Expressive piano recording'});
 await surface.getByRole('button',{name:'Chords',exact:true}).click();
 const deck=surface.getByRole('region',{name:'Playable piano chord strips'});
 const strip=deck.getByRole('group',{name:'Em/G piano strip',exact:true});
 assert.equal(await strip.locator('button small').count(),0,'Keep pitches accessible without printing tiny text');
 assert.match(await strip.getByRole('button',{name:/^Em\/G Bass,/}).getAttribute('aria-label'),/G[1-3]/);
 const bass=strip.getByRole('button',{name:/^Em\/G Bass,/}),upper=strip.getByRole('button',{name:/^Em\/G Chord,/});
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 await bass.scrollIntoViewIfNeeded();
 const lowerTouch=await h.point(bass,201),upperTouch=await h.point(upper,202);
 await h.touch('touchStart',[lowerTouch]);
 assert.equal(await bass.getAttribute('aria-pressed'),'true');
 assert.equal(await upper.getAttribute('aria-pressed'),'false');
 await h.touch('touchStart',[lowerTouch,upperTouch]);
 assert.equal(await upper.getAttribute('aria-pressed'),'true');
 await h.page.waitForTimeout(155);await h.touch('touchEnd');
 const notes=await h.finish();
 assert.ok(notes.some(n=>n.staffOverride===2&&n.pitchMidi%12===5),'score bass remains written F');
 assert.deepEqual(new Set(notes.filter(n=>n.staffOverride===1).map(n=>n.pitchMidi%12)),new Set([2,5,9]));
});

test('Guitar Chords view plucks on contact and records real two-way swipes without autoplay',async t=>{
 const h=await recordFocus(t,'Guitar I',{width:834,height:1194},undefined,p=>{
  p.transposeSemitones=0;p.bars[0].chord='Em,G';
 });
 const guitar=h.dialog.getByRole('region',{name:'Playable guitar'});
 await guitar.getByRole('button',{name:'Chords',exact:true}).click();
 const deck=guitar.getByRole('region',{name:'Playable guitar chord strips'});
 const em=deck.getByRole('group',{name:'Em chord strip',exact:true});
 const g=deck.getByRole('group',{name:'G chord strip',exact:true});
 await g.waitFor();
 assert.equal(await em.locator('[data-string-number]').count(),6);
 assert.equal(await em.locator('.strip-string:not(.is-muted)').count(),6);
 assert.equal(await g.locator('.strip-string:not(.is-muted)').count(),6);
 assert.equal(await h.dialog.getByText('Smart Play',{exact:true}).count(),0);
 await h.button('Count-in on').click();
 await h.button('Record and play').click();
 await h.button('Stop recording').waitFor();
 const strings=em.locator('.strip-string:not(.is-muted)');
 assert.ok(await strings.count()>=3);
 const low=await h.point(strings.first(),191), high=await h.point(strings.last(),191);
 await h.touch('touchStart',[low]);
 await strings.first().evaluate(e=>{if(!e.classList.contains('is-sounding'))throw Error('Pointerdown did not immediately pluck');});
 await h.page.waitForTimeout(120);
 await h.touch('touchMove',[high]);
 await h.page.waitForTimeout(120);
 await h.touch('touchEnd');
 await h.page.waitForTimeout(420);
 await h.touch('touchStart',[high]);
 await h.page.waitForTimeout(120);
 await h.touch('touchMove',[low]);
 await h.page.waitForTimeout(120);
 await h.touch('touchEnd');
 await h.page.waitForTimeout(560);
 const notes=await h.finish();
 assert.ok(notes.filter(n=>n.guitarStroke==='down').length>=2);
 assert.ok(notes.filter(n=>n.guitarStroke==='up').length>=2);
 assert.ok(notes.every(n=>Number.isInteger(n.stringMidi)&&Number.isInteger(n.guitarFret)));
 assert.ok(notes.every(n=>[4,7,11].includes(n.pitchMidi%12)));
 const review=h.page.locator('#note-panel-capture .capture-draft-review[open]');
 assert.ok(await review.getByRole('button',{name:'Apply to Guitar I',exact:true}).isVisible());
});


test('Capo and Muted chord strips play a loaded nylon recording with a short muted tail',async t=>{
 const h=await recordFocus(t,'Guitar I',{width:834,height:1194},async({page})=>{
  await page.evaluate(()=>{
   const decoded=new WeakSet();
   const proto=AudioContext.prototype,decode=proto.decodeAudioData;
   proto.decodeAudioData=function(...args){return decode.apply(this,args).then(buffer=>{decoded.add(buffer);return buffer;});};
   window.guitarChordVoices=[];
   const src=AudioBufferSourceNode.prototype,start=src.start,stop=src.stop;
   src.start=function(...args){if(decoded.has(this.buffer))window.guitarChordVoices.push({node:this,start:args[0]});return start.apply(this,args);};
   src.stop=function(...args){const voice=window.guitarChordVoices.find(v=>v.node===this);if(voice)voice.end=args[0];return stop.apply(this,args);};
  });
 },p=>{p.transposeSemitones=0;p.bars[0].chord='F#m';});
 const guitar=h.dialog.getByRole('region',{name:'Playable guitar'});
 await guitar.getByLabel('Capo').selectOption('2');
 await guitar.getByLabel('Guitar articulation').selectOption('damp');
 await guitar.getByRole('button',{name:'Chords',exact:true}).click();
 const strip=guitar.getByRole('group',{name:'F#m chord strip',exact:true});
 const first=strip.locator('.strip-string:not(.is-muted)').first();
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const point=await h.point(first,192);
 await h.touch('touchStart',[point]);
 await h.page.waitForFunction(()=>window.guitarChordVoices.some(x=>x.end>x.start&&x.end-x.start<.14));
 await h.page.waitForTimeout(140);await h.touch('touchEnd');
 const notes=await h.finish();
 assert.equal(notes[0].guitarCaptureSetup.capo,2);
 assert.equal(notes[0].pitchMidi,42);
 assert.equal(notes[0].guitarTechnique,'damp');
});

test('Opening Chords in cold Free Play warms nylon without sounding a note',async t=>{
 const h=await openFocusedInstrument(t,'Guitar I',[{pitch:52,start:0,duration:1}]);
 await h.page.evaluate(()=>{
  const decoded=new WeakSet();
  window.guitarWarmEvents={ready:0,sounded:0};
  const audio=AudioContext.prototype,decode=audio.decodeAudioData;
  audio.decodeAudioData=function(...args){return decode.apply(this,args).then(buffer=>{decoded.add(buffer);window.guitarWarmEvents.ready++;return buffer;});};
  const src=AudioBufferSourceNode.prototype,start=src.start;
  src.start=function(...args){if(decoded.has(this.buffer))window.guitarWarmEvents.sounded++;return start.apply(this,args);};
 });
 await h.button('Free Play').click();
 const pane=h.dialog.getByRole('region',{name:'Instrument Free Play'});
 await pane.getByRole('button',{name:'Chords',exact:true}).click();
 await h.page.waitForFunction(()=>window.guitarWarmEvents.ready>=6);
 await h.page.waitForLoadState('networkidle');
 assert.equal(await h.page.evaluate(()=>window.guitarWarmEvents.sounded),0);
 const string=pane.getByRole('group',{name:'Em chord strip',exact:true}).locator('button[data-string-number="6"]');
 await string.focus();await h.page.keyboard.press('Enter');
 await h.page.waitForFunction(()=>window.guitarWarmEvents.sounded>0);
 assert.deepEqual(h.errors,[]);
});

test('Piano Record opens around middle C even with a low score note and sounds the bundled piano',async t=>{
 const h=await recordFocus(t,'Piano',{width:834,height:1194},async({page})=>{
  const panel=page.locator('#note-panel-capture');
  const keys=panel.locator('.tutor-piano-key');
  const middle=panel.locator('.tutor-piano-key[data-pitch="60"]');
  await middle.waitFor();
  assert.ok(Number(await keys.first().getAttribute('data-pitch'))>=40);
  await page.waitForFunction(()=>window.pianoMonitor.decoded>=8);
  assert.equal(await page.evaluate(()=>window.pianoMonitor.sounded),0,'Opening Record does not play a note');
  await middle.tap();
  await page.waitForFunction(()=>window.pianoMonitor.sounded===1);
 },p=>{p.transposeSemitones=0;p.generatedScore.Piano=[{pitch:21,start:0,duration:1}];},async page=>{
  await page.addInitScript(()=>{
   const decoded=new WeakSet();
   window.pianoMonitor={decoded:0,sounded:0};
   const audio=AudioContext.prototype,decode=audio.decodeAudioData;
   audio.decodeAudioData=function(...args){
    return decode.apply(this,args).then(buffer=>{
     decoded.add(buffer);window.pianoMonitor.decoded++;return buffer;
    });
   };
   const src=AudioBufferSourceNode.prototype,start=src.start;
   src.start=function(...args){
    if(decoded.has(this.buffer))window.pianoMonitor.sounded++;
    return start.apply(this,args);
   };
  });
 });
 assert.equal(await h.dialog.getByRole('region',{name:'Expressive piano recording'}).count(),1);
});

test('Compact piano toolbar clearly selects a view, defaults to five voicings, and pages offscreen chords',async t=>{
 const h=await recordFocus(t,'Piano',{width:390,height:844},undefined,p=>{p.bars[0].chord='G7';p.transposeSemitones=0;});
 const surface=h.dialog.getByRole('region',{name:'Expressive piano recording'});
 const keys=surface.getByRole('button',{name:'Keys',exact:true}),chords=surface.getByRole('button',{name:'Chords',exact:true});
 const split=surface.getByRole('checkbox',{name:'Split into left and right hands'});
 assert.equal(await keys.getAttribute('aria-pressed'),'true');
 assert.equal(await split.count(),1);
 await chords.click();
 assert.equal(await chords.getAttribute('aria-pressed'),'true');
 assert.equal(await keys.getAttribute('aria-pressed'),'false');
 assert.notEqual(await chords.evaluate(e=>getComputedStyle(e).backgroundColor),await keys.evaluate(e=>getComputedStyle(e).backgroundColor));
 assert.equal(await split.count(),0);
 assert.equal(await surface.getByLabel('Position-sensitive velocity').isVisible(),false);
 await surface.getByText('Touch',{exact:true}).click();
 assert.ok(await surface.getByLabel('Position-sensitive velocity').isVisible());
 await surface.getByText('Touch',{exact:true}).click();
 const deck=surface.getByRole('region',{name:'Playable piano chord strips'});
 const strip=deck.getByRole('group',{name:'G7 piano strip',exact:true});
 const inversions=surface.getByRole('combobox',{name:'Inversions'});
 const voicings=strip.locator('button[data-register]');
 assert.equal(await inversions.inputValue(),'5');
 assert.deepEqual(await voicings.evaluateAll(elements=>elements.map(el=>el.dataset.register)),['higher','higher','default','lower','lower']);
 assert.equal(await strip.locator('.is-bass').count(),3);
 assert.ok((await strip.locator('.is-bass').allTextContents()).every(label=>/^\d(?:–\d)?$/.test(label.trim())));
 assert.ok(await strip.locator('.is-bass').evaluateAll(buttons=>buttons.every(button=>{
  const r=button.getBoundingClientRect(),diagram=button.querySelector('svg').getBoundingClientRect(),oct=button.querySelector('.bass-octave').getBoundingClientRect();
  return diagram.left>=r.left&&diagram.right<=oct.left&&oct.right<=r.right;
 })),'Bass diagrams and octave markers fit even in the phone layout');
 assert.equal(await voicings.first().locator('svg .is-key-active').count(),4);
 assert.equal(await voicings.first().innerText(),'','No tiny visible pitch or inversion text');
 await inversions.selectOption('7');assert.equal(await voicings.count(),7);
 await keys.click();await chords.click();
 assert.equal(await inversions.inputValue(),'7','The preference survives switching views');
 await inversions.selectOption('3');assert.equal(await voicings.count(),3);
 const later=surface.getByRole('button',{name:'Later piano chords'});
 const earlier=surface.getByRole('button',{name:'Earlier piano chords'});
 await later.click();
 await earlier.and(h.page.locator(':enabled')).waitFor();
 await earlier.click();
 await earlier.and(h.page.locator(':disabled')).waitFor();
 await h.page.setViewportSize({width:1280,height:950});
 await later.waitFor({state:'hidden'});
});

test('Split piano records independent melody and bass octaves while the momentary pedal is held',async t=>{
 const h=await recordFocus(t,'Piano',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;});
 await h.dialog.getByRole('checkbox',{name:'Split into left and right hands'}).check();
 await h.dialog.getByRole('combobox',{name:'Bass octaves'}).selectOption('down');
 await h.dialog.getByRole('combobox',{name:'Melody octaves'}).selectOption('up');
 const left=h.dialog.getByRole('group',{name:'Left hand keyboard'});
 const right=h.dialog.getByRole('group',{name:'Right hand keyboard'});
 const bass=left.locator('[data-pitch="45"]'),melody=right.locator('[data-pitch="64"]');
 const pedal=h.dialog.getByRole('button',{name:'Sustain pedal',exact:true});
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const sustain=await h.point(pedal,304),low=await h.point(bass,305),high=await h.point(melody,306);
 await h.touch('touchStart',[sustain]);assert.equal(await pedal.getAttribute('aria-pressed'),'true');
 await h.touch('touchStart',[sustain,low,high]);
 assert.equal(await right.locator('[data-pitch="76"]').getAttribute('aria-pressed'),'true');
 await h.page.waitForTimeout(135);
 await h.touch('touchEnd',[low,high]);
 assert.equal(await melody.getAttribute('aria-pressed'),'false');
 assert.equal(await pedal.getAttribute('aria-pressed'),'true');
 await h.page.waitForTimeout(135);await h.touch('touchEnd');
 assert.equal(await pedal.getAttribute('aria-pressed'),'false');
 const notes=await h.finish();
 assert.deepEqual(notes.map(n=>[n.pitchMidi,n.staffOverride]).sort((a,b)=>a[0]-b[0]),[[33,2],[45,2],[64,1],[76,1]]);
});

test('Overlapping piano chord buttons release independently and never show an unpressed button as held',async t=>{
 const h=await recordFocus(t,'Piano',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;});
 const surface=h.dialog.getByRole('region',{name:'Expressive piano recording'});
 await surface.getByRole('button',{name:'Chords',exact:true}).click();
 const strip=surface.getByRole('group',{name:'Em piano strip',exact:true});
 const bass=strip.getByRole('button',{name:/^Em Bass,/}),octave=strip.getByRole('button',{name:/^Em Bass octave,/});
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const first=await h.point(octave,307),second=await h.point(bass,308);
 await h.touch('touchStart',[first]);assert.equal(await octave.getAttribute('aria-pressed'),'true');
 assert.equal(await bass.getAttribute('aria-pressed'),'false','Sharing a pitch does not press a different button');
 await h.touch('touchStart',[first,second]);assert.equal(await bass.getAttribute('aria-pressed'),'true');
 await h.touch('touchEnd',[first]);
 assert.equal(await octave.getAttribute('aria-pressed'),'false');
 assert.equal(await bass.getAttribute('aria-pressed'),'true','The other finger still owns the shared note');
 await h.page.waitForTimeout(130);await h.touch('touchEnd');
 assert.equal(await bass.getAttribute('aria-pressed'),'false');
 const notes=await h.finish();
 assert.equal(notes.length,2,'The shared bass note should not retrigger or record twice');
});

test('A piano swipe plays every crossed chord in both directions without letting go of held bass',async t=>{
 const h=await recordFocus(t,'Piano',{width:1180,height:900},undefined,p=>{
  p.transposeSemitones=0;p.bars[0].chord='C';p.bars[1].chord='D';p.bars[2].chord='F';
 });
 const surface=h.dialog.getByRole('region',{name:'Expressive piano recording'});
 await surface.getByRole('button',{name:'Chords',exact:true}).click();
 const settings=h.dialog.locator('summary[aria-label="Recording settings"]');
 await settings.click();
 for(const name of ['Note start grid','Note duration grid']){
  await h.dialog.getByRole('combobox',{name,exact:true}).selectOption('0');
 }
 await settings.click();
 const group=name=>surface.getByRole('group',{name:name+' piano strip',exact:true});
 const chord=name=>group(name).locator('button[data-register="default"]');
 const bass=group('C').getByRole('button',{name:/^C Bass,/});
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const from=await h.point(chord('C'),309),to=await h.point(chord('F'),309),low=await h.point(bass,310);
 await h.touch('touchStart',[low]);await h.touch('touchStart',[low,from]);
 assert.equal(await chord('C').getAttribute('aria-pressed'),'true');
 await h.page.waitForTimeout(170);
 await h.touch('touchMove',[low,to]);
 await chord('F').and(h.page.locator('[aria-pressed=true]')).waitFor();
 assert.equal(await chord('C').getAttribute('aria-pressed'),'false');
 assert.equal(await chord('F').getAttribute('aria-pressed'),'true');
 assert.equal(await bass.getAttribute('aria-pressed'),'true');
 await h.page.waitForTimeout(170);
 await h.touch('touchMove',[low,from]);
 await chord('C').and(h.page.locator('[aria-pressed=true]')).waitFor();
 assert.equal(await chord('F').getAttribute('aria-pressed'),'false');
 assert.equal(await chord('C').getAttribute('aria-pressed'),'true');
 await h.touch('touchEnd',[from]);
 assert.equal(await chord('C').getAttribute('aria-pressed'),'false');
 assert.equal(await bass.getAttribute('aria-pressed'),'true');
 await h.touch('touchEnd');
 const notes=await h.finish();
 const sequence=notes.filter(n=>n.staffOverride===1&&[4,5,6].includes(n.pitchMidi%12)).map(n=>n.pitchMidi%12);
 assert.deepEqual(sequence,[4,6,5,6,4]);
 assert.equal(notes.filter(n=>n.staffOverride===2).length,1);
});

test('Native text selection interrupts a held piano chord without leaving its next touch stuck',async t=>{
 const h=await recordFocus(t,'Piano',{width:390,height:844},undefined,p=>{p.transposeSemitones=0;});
 const surface=h.dialog.getByRole('region',{name:'Expressive piano recording'});
 await surface.getByRole('button',{name:'Chords',exact:true}).click();
 const strip=surface.getByRole('group',{name:'Em piano strip',exact:true});
 const chord=strip.locator('button[data-register="default"]');
 assert.equal(await chord.evaluate(button=>getComputedStyle(button).userSelect),'none');
 assert.equal(await strip.locator('strong').evaluate(el=>getComputedStyle(el).userSelect),'none');
 const pos=await h.point(chord,311);
 await h.touch('touchStart',[pos]);
 assert.equal(await chord.getAttribute('aria-pressed'),'true');
 await h.page.evaluate(()=>{
  const text=document.createElement('span');
  text.id='test-native-selection';text.textContent='Unrelated text selected by a system callout';
  document.body.append(text);
  const range=document.createRange();range.selectNodeContents(text);
  const selection=document.getSelection();selection.removeAllRanges();selection.addRange(range);
 });
 await chord.and(h.page.locator('[aria-pressed=false]')).waitFor();
 await h.touch('touchEnd');
 await h.page.evaluate(()=>{document.getSelection().removeAllRanges();document.getElementById('test-native-selection')?.remove();});
 await h.touch('touchStart',[pos]);
 assert.equal(await chord.getAttribute('aria-pressed'),'true');
 await h.touch('touchCancel');
 assert.equal(await chord.getAttribute('aria-pressed'),'false');
});

test('Bandoneon labels a playable reduced ninth in either bellows direction',async t=>{
 const h=await recordFocus(t,'Bandoneon I',{width:390,height:844},undefined,p=>{
  p.transposeSemitones=0;p.bars[0].chord='C7b9,C7b5';
 });
 const input=h.dialog.getByRole('region',{name:'Expressive bandoneon recording'});
 await input.getByRole('button',{name:'Chords',exact:true}).click();
 const deck=input.getByRole('region',{name:/^C7(?:b|♭)9 chord strip$/});
 const reduced=deck.getByText('Some chord tones are omitted');
 await reduced.waitFor();
 assert.ok(await deck.getByRole('button',{name:/^Right-hand reeds /}).first().isEnabled());
 await input.getByRole('button',{name:'Push · Close'}).click();
 await reduced.waitFor();
 assert.ok(await deck.getByRole('button',{name:/^Right-hand reeds /}).first().isEnabled());
 assert.equal(await input.getByRole('region',{name:/^C7(?:b|♭)5 chord strip$/}).getByText('Some chord tones are omitted').count(),0);
});

test('Violin finger vibrato starts on a second touch and vertical bow direction is independent from pressure',async t=>{
 const h=await recordFocus(t,'Violin I',{width:1000,height:940},undefined,p=>{p.transposeSemitones=0;});
 const surface=h.dialog.getByRole('region',{name:'Playable violin input'});
 await surface.getByRole('checkbox',{name:'Enable finger gestures'}).check();
 await surface.locator('button[data-string-midi="62"][data-pitch="62"]').tap();
 const bow=surface.getByRole('button',{name:/^Hold bow/});
 const vibrato=surface.getByRole('button',{name:'Vibrato',exact:true});
 const pressure=surface.getByRole('slider',{name:'Bow pressure'});
 const depth=surface.getByRole('button',{name:'Vibrato depth'});
 const settings=h.dialog.getByLabel('Recording settings',{exact:true});
 await settings.click();
 for(const name of ['Note start grid','Note duration grid'])await h.dialog.getByRole('combobox',{name,exact:true}).selectOption('0');
 await settings.click();
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const down=await h.point(bow,350),vp=await h.point(vibrato,351),pp=await h.point(pressure,352);
 const box=await pressure.boundingBox();pp.x=box.x+box.width*.93;
 await h.touch('touchStart',[down]);
 await h.page.waitForTimeout(250);
 await h.touch('touchStart',[down,vp]);
 assert.match(await vibrato.innerText(),/5.8 Hz/);
 const faster={...vp,x:vp.x+45};
 await h.touch('touchMove',[down,faster]);
 await vibrato.getByText(/7\.9 Hz/).waitFor();
 assert.equal(await bow.getAttribute('aria-pressed'),'true','Changing rate does not release the bow');
 await h.touch('touchEnd',[faster]);
 const dp=await h.point(depth,353);
 await h.touch('touchStart',[down,dp]);
 const deeper={...dp,x:dp.x+35};
 await h.touch('touchMove',[down,deeper]);
 await depth.getByText('43¢').waitFor();
 await h.touch('touchEnd',[deeper]);
 assert.equal(await bow.getAttribute('aria-pressed'),'true','Changing depth does not release the bow');
 await h.touch('touchStart',[down,pp]);await h.touch('touchEnd',[pp]);
 await h.page.waitForTimeout(190);
 assert.ok(Number(await pressure.inputValue())>1.25);
 assert.match(await bow.innerText(),/Down bow/);
 const up={...down,y:down.y-25};
 await h.touch('touchMove',[up]);
 await surface.getByRole('button',{name:/Up bow/}).waitFor();
 await h.page.waitForTimeout(220);
 await h.touch('touchMove',[down]);
 await surface.getByRole('button',{name:/Down bow/}).waitFor();
 await h.page.waitForTimeout(130);
 await h.touch('touchEnd');
 const notes=await h.finish();
 assert.deepEqual(notes.map(n=>n.bowDirection),['down','up','down']);
 assert.ok(notes[0].bowVibratoStart>.1&&notes[0].bowVibratoStart<.9,'Vibrato starts within the held note');
 assert.ok(Math.max(...notes[0].bowExpressionCurve.map(p=>p.pressure))>.87,'A pressure adjustment remains audible on a resting bow');
 assert.equal(notes[0].bowVibratoRateCurve[0].hz,5.8);
 assert.equal(notes[0].bowVibratoRateCurve.at(-1).hz,7.9);
 assert.equal(notes[0].bowVibratoRateCurve[0].cents,23);
 assert.equal(notes[0].bowVibratoRateCurve.at(-1).cents,43);
});

test('A held fingerboard note follows the speed and width of a lateral vibrato gesture',async t=>{
 const h=await recordFocus(t,'Violin I',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;});
 const surface=h.dialog.getByRole('region',{name:'Playable violin input'});
 await surface.getByRole('checkbox',{name:'Enable finger gestures'}).check();
 const key=surface.locator('button[data-string-midi="62"][data-pitch="66"]');
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const point=await h.point(key,356);
 await h.touch('touchStart',[point]);
 const move=async (delay,offset)=>{
  await h.page.waitForTimeout(delay);
  await h.touch('touchMove',[{...point,x:point.x+offset}]);
 };
 await move(70,9);await move(70,-9);await move(70,9);await move(70,-9);await move(70,9);
 await move(134,-18);await move(134,18);await move(134,-18);await move(134,18);
 assert.equal(await key.getAttribute('aria-pressed'),'true','The finger stays on the original note');
 await h.page.waitForTimeout(540);await h.touch('touchEnd');
 const notes=await h.finish();
 assert.deepEqual(notes.map(n=>n.pitchMidi),[66]);
 assert.ok(notes[0].bowVibratoStart>.05,'The straight note sounds before the finger rocks');
 const curve=notes[0].bowVibratoRateCurve.filter(p=>p.cents>0);
 assert.ok(Math.max(...curve.map(p=>p.cents))>=Math.min(...curve.map(p=>p.cents))*1.6,'Larger movements make deeper vibrato');
 assert.ok(Math.max(...curve.map(p=>p.hz))-Math.min(...curve.map(p=>p.hz))>=.8,'Quicker movements make faster vibrato');
 assert.equal(notes[0].bowVibratoRateCurve.at(-1).cents,0,'The note steadies after the finger stops rocking');
});

test('Finger vibrato can sit entirely above or below the original pitch',async t=>{
 const h=await recordFocus(t,'Violin I',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;});
 const surface=h.dialog.getByRole('region',{name:'Playable violin input'});
 await surface.getByRole('checkbox',{name:'Enable finger gestures'}).check();
 const key=surface.locator('button[data-string-midi="62"][data-pitch="66"]');
 const settings=h.dialog.getByLabel('Recording settings',{exact:true});await settings.click();
 for(const name of ['Note start grid','Note duration grid'])await h.dialog.getByRole('combobox',{name,exact:true}).selectOption('0');
 await settings.click();
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 for(const [sign,id] of [[1,721],[-1,722]]){
  const origin=await h.point(key,id);await h.touch('touchStart',[origin]);
  for(const dx of [21,0,21,0,21]){
   await h.page.waitForTimeout(72);await h.touch('touchMove',[{...origin,x:origin.x+dx*sign}]);
  }
  await h.page.waitForTimeout(100);await h.touch('touchEnd');
 }
 const notes=await h.finish();
 assert.deepEqual(notes.map(n=>n.pitchMidi),[66,66]);
 const [above,below]=notes.map(n=>n.bowVibratoRateCurve.find(p=>p.cents>0));
 assert.ok(above.centerCents>0&&Math.abs(above.centerCents-above.cents)<=1,'Original pitch is the lower turn');
 assert.ok(below.centerCents<0&&Math.abs(below.centerCents+below.cents)<=1,'Original pitch is the upper turn');
});

test('One finger slides up and down to another note without changing gesture modes',async t=>{
 const h=await recordFocus(t,'Violin I',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;},async page=>{
  await page.addInitScript(()=>{
   window.violinPitchRamps=[];
   const ramp=AudioParam.prototype.exponentialRampToValueAtTime;
   AudioParam.prototype.exponentialRampToValueAtTime=function(value,when){
    if(value>250&&value<450)window.violinPitchRamps.push(69+12*Math.log2(value/442));
    return ramp.call(this,value,when);
   };
  });
 });
 const surface=h.dialog.getByRole('region',{name:'Playable violin input'});
 await surface.getByRole('checkbox',{name:'Enable finger gestures'}).check();
 const position=pitch=>surface.locator(`button[data-string-midi="62"][data-pitch="${pitch}"]`);
 const settings=h.dialog.getByLabel('Recording settings',{exact:true});
 await settings.click();
 for(const name of ['Note start grid','Note duration grid'])await h.dialog.getByRole('combobox',{name,exact:true}).selectOption('0');
 await settings.click();
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const play=async (from,to,id,rock)=>{
  const p=await h.point(position(from),id),q=await h.point(position(to),id);
  await h.touch('touchStart',[p]);await h.page.waitForTimeout(75);
  const near=await h.point(position(from+Math.sign(to-from)),id);
  await h.touch('touchMove',[{...p,x:p.x+(near.x-p.x)*.58}]);
  await h.page.waitForFunction(expected=>window.violinPitchRamps.some(p=>Math.abs(p-expected)<.025),from+Math.sign(to-from)*.58);
  await h.touch('touchMove',[q]);
  await position(to).and(surface.locator('.bowed-sounding')).waitFor();
  if(rock)for(const offset of [9,-9,9,-9,9]){
   await h.page.waitForTimeout(70);await h.touch('touchMove',[{...q,x:q.x+offset}]);
  }
  await h.page.waitForTimeout(100);await h.touch('touchEnd');
 };
 await play(64,67,357,true);
 const pressAgain=await h.point(position(67),361);
 await h.touch('touchStart',[pressAgain]);await h.page.waitForTimeout(100);await h.touch('touchEnd');
 await play(67,63,358,false);
 const notes=await h.finish();
 assert.deepEqual(notes.map(n=>[n.approachSlideFrom,n.pitchMidi]),[[64,67],[undefined,67],[67,63]]);
 assert.ok(notes[0].bowVibratoRateCurve.some(p=>p.cents>0),'The incoming note can rock after the slide');
 assert.equal(notes[2].bowVibratoStart,undefined,'An ordinary slide is not mistaken for vibrato');
});

test('Repressing after a fretless slide starts a new note under a held bow',async t=>{
 const h=await recordFocus(t,'Violin I',{width:1000,height:940},undefined,p=>{p.transposeSemitones=0;});
 const surface=h.dialog.getByRole('region',{name:'Playable violin input'});
 await surface.getByRole('checkbox',{name:'Enable finger gestures'}).check();
 const position=pitch=>surface.locator(`button[data-string-midi="62"][data-pitch="${pitch}"]`);
 const from=position(64),to=position(67);
 await from.tap();
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const bow=surface.getByRole('button',{name:/Hold bow/});
 const bp=await h.point(bow,511),a=await h.point(from,512),b=await h.point(to,512),c={...b,id:513};
 await h.touch('touchStart',[bp]);await h.touch('touchStart',[bp,a]);
 await h.page.waitForTimeout(100);await h.touch('touchMove',[bp,b]);
 await to.and(surface.locator('.bowed-sounding')).waitFor();
 await h.page.waitForTimeout(120);await h.touch('touchEnd',[b]);
 assert.equal(await surface.locator('.bowed-sounding').count(),0,'Lifting the slide finger stops the note without lifting the bow');
 assert.equal(await bow.getAttribute('aria-pressed'),'true');
 await h.page.waitForTimeout(340);await h.touch('touchStart',[bp,c]);
 await h.page.waitForTimeout(140);await h.touch('touchEnd');
 const notes=await h.finish();
 assert.deepEqual(notes.map(n=>[n.approachSlideFrom,n.pitchMidi]),[[64,67],[undefined,67]]);
});

test('Bow tremolo reuses the speed pad and records live rate changes without a new attack',async t=>{
 const h=await recordFocus(t,'Violin I',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;});
 const surface=h.dialog.getByRole('region',{name:'Playable violin input'});
 await surface.getByRole('combobox',{name:'Articulation'}).selectOption('tremolo');
 const speed=surface.getByRole('button',{name:'Tremolo speed',exact:true});
 assert.match(await speed.innerText(),/14.0 Hz/);
 assert.equal(await surface.getByRole('checkbox',{name:'Enable finger gestures'}).isChecked(),false);
 const key=surface.locator('button[data-string-midi="62"][data-pitch="66"]');
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const p=await h.point(key,359),q=await h.point(speed,360),faster={...q,x:q.x+36};
 await h.touch('touchStart',[p]);await h.page.waitForTimeout(140);
 await h.touch('touchStart',[p,q]);await h.touch('touchMove',[p,faster]);
 await speed.getByText('20.0 Hz').waitFor();
 assert.equal(await key.getAttribute('aria-pressed'),'true');
 await h.touch('touchEnd',[faster]);
 await h.page.waitForTimeout(165);await h.touch('touchEnd');
 const notes=await h.finish();
 assert.deepEqual(notes.map(n=>n.pitchMidi),[66]);
 assert.deepEqual([notes[0].bowedTremolo.rateCurve[0].hz,notes[0].bowedTremolo.rateCurve.at(-1).hz],[14,20]);
 assert.equal(notes[0].bowVibratoStart,undefined);
});


test('Vertical bow speed shapes volume independently of the pressure control',async t=>{
 const h=await recordFocus(t,'Violin I',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;});
 const surface=h.dialog.getByRole('region',{name:'Playable violin input'});
 assert.equal(await surface.getByRole('checkbox',{name:'Enable finger gestures'}).isChecked(),false);
 await surface.locator('button[data-string-midi="62"][data-pitch="66"]').tap();
 const bow=surface.getByRole('button',{name:/^Hold bow/});
 const pressure=surface.getByRole('slider',{name:'Bow pressure'});
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const p=await h.point(bow,412),move=dy=>h.touch('touchMove',[{...p,y:p.y+dy}]);
 await h.touch('touchStart',[p]);await h.page.waitForTimeout(185);
 await move(3);await h.page.waitForTimeout(80);await move(6);await h.page.waitForTimeout(80);
 await move(28);await move(47);await move(65);
 assert.equal(await bow.getAttribute('aria-pressed'),'true');
 assert.equal(Number(await pressure.inputValue()),1,'Bow speed does not move the separate pressure control');
 await h.page.waitForTimeout(190);await h.touch('touchEnd');
 const notes=await h.finish();assert.deepEqual(notes.map(n=>n.pitchMidi),[66]);
 const curve=notes[0].bowExpressionCurve;
 assert.ok(Math.max(...curve.map(p=>p.pressure))>2.65*curve.at(-1).pressure,'Fast strokes are louder than the static setting');
 assert.ok(Math.abs(curve.at(-1).pressure-.34)<.035,'A stopped bow decays back to a quiet hold');
});


test('Violin Chords rolls all four strings in the direction of a real swipe',async t=>{
 const h=await recordFocus(t,'Violin I',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;p.bars[0].chord='C';});
 const input=h.dialog.getByRole('region',{name:'Playable violin input'});
 await input.getByRole('button',{name:'Chords',exact:true}).click();
 const deck=input.getByRole('region',{name:'Playable violin chord strips'});
 assert.equal(await input.locator('.bowed-grid').count(),0);
 const strip=deck.getByRole('group',{name:'C violin chord strip',exact:true});
 const row=n=>strip.locator(`[data-string-row="${n}"]`);
 const settings=h.dialog.getByLabel('Recording settings',{exact:true});
 await settings.click();
 for(const name of ['Note start grid','Note duration grid'])await h.dialog.getByRole('combobox',{name,exact:true}).selectOption('0');
 await settings.click();
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 for(const [from,to,id] of [[0,3,471],[3,0,472]]){
  const first=await h.point(row(from),id),last=await h.point(row(to),id);
  await h.touch('touchStart',[first]);await h.page.waitForTimeout(100);
  await h.touch('touchMove',[last]);await h.page.waitForTimeout(142);await h.touch('touchEnd');
  await h.page.waitForTimeout(120);
 }
 const notes=await h.finish();
 assert.deepEqual(notes.map(n=>n.stringMidi),[55,62,69,76,76,69,62,55]);
 assert.deepEqual(notes.map(n=>n.bowDirection),['down','down','down','down','up','up','up','up']);
 assert.ok(notes.every(n=>n.technique==='arco'&&[0,4,7].includes(n.pitchMidi%12)));
});

test('Violin Chords supports separate pizzicato fingers and a descending-ascending arpeggio',async t=>{
 const h=await recordFocus(t,'Violin I',{width:390,height:844},undefined,p=>{p.transposeSemitones=0;p.bars[0].chord='C';});
 const input=h.dialog.getByRole('region',{name:'Playable violin input'});
 await input.getByRole('button',{name:'Chords',exact:true}).click();
 const deck=input.getByRole('region',{name:'Playable violin chord strips'});
 await deck.getByRole('button',{name:'Pizzicato',exact:true}).click();
 const strip=deck.getByRole('group',{name:'C violin chord strip',exact:true});
 const strings=strip.locator('.violin-strings');
 assert.ok(await strings.evaluate(el=>el.getBoundingClientRect().width>=75));
 assert.ok(await deck.evaluate(el=>el.scrollWidth<=el.clientWidth+6),'Controls do not widen the phone viewport');
 const settings=h.dialog.getByLabel('Recording settings',{exact:true});
 await settings.click();
 for(const name of ['Note start grid','Note duration grid'])await h.dialog.getByRole('combobox',{name,exact:true}).selectOption('0');
 await settings.click();
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 await strip.scrollIntoViewIfNeeded();
 const first=await h.point(strip.locator('[data-string-row="0"]'),473),second=await h.point(strip.locator('[data-string-row="2"]'),474);
 await h.touch('touchStart',[first,second]);
 assert.equal(await strip.locator('.is-sounding').count(),2);
 await h.touch('touchEnd');await h.page.waitForTimeout(210);
 await deck.getByRole('button',{name:'Fall then rise'}).click();await h.page.waitForTimeout(1080);
 const notes=await h.finish();
 assert.ok(notes.every(n=>n.technique==='pizzicato'&&n.bowDirection===undefined));
 assert.deepEqual(notes.slice(0,2).map(n=>n.stringMidi).sort((a,b)=>a-b),[55,69]);
 assert.deepEqual(notes.slice(2).map(n=>n.stringMidi),[76,69,62,55,62,69,76]);
});

test('A higher violin finger takes over one string while an adjacent string can keep sounding',async t=>{
 const h=await recordFocus(t,'Violin I',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;});
 const surface=h.dialog.getByRole('region',{name:'Playable violin input'});
 const position=(s,p)=>surface.locator(`button[data-string-midi="${s}"][data-pitch="${p}"]`);
 const lower=position(62,64),upper=position(62,67),adjacent=position(69,69);
 const playing=key=>key.and(surface.locator('.bowed-sounding'));
 const settings=h.dialog.getByLabel('Recording settings',{exact:true});await settings.click();
 for(const name of ['Note start grid','Note duration grid'])await h.dialog.getByRole('combobox',{name,exact:true}).selectOption('0');
 await settings.click();
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const a=await h.point(lower,741),b=await h.point(upper,742),c=await h.point(adjacent,743);
 await h.touch('touchStart',[a]);await playing(lower).waitFor();
 await h.page.waitForTimeout(100);await h.touch('touchStart',[a,b]);await playing(upper).waitFor();
 assert.equal(await playing(lower).count(),0,'One string cannot sound two independent pitches');
 assert.match(await lower.getAttribute('class'),/bowed-held-finger/);
 await h.touch('touchStart',[a,b,c]);await playing(adjacent).waitFor();
 await h.page.waitForTimeout(130);await h.touch('touchEnd',[b]);await playing(lower).waitFor();
 assert.equal(await playing(adjacent).count(),1,'Changing the first string does not reattack the adjacent string');
 await h.page.waitForTimeout(130);await h.touch('touchEnd');
 const notes=await h.finish();
 assert.deepEqual(notes.filter(n=>n.stringMidi===62).map(n=>n.pitchMidi),[64,67,64]);
 assert.deepEqual(notes.filter(n=>n.stringMidi===69).map(n=>n.pitchMidi),[69]);
});


test('The same fingerboard plays directly, joins the bow without reattacking, and keeps sounding when the bow lifts',async t=>{
 const h=await recordFocus(t,'Violin I',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;});
 const surface=h.dialog.getByRole('region',{name:'Playable violin input'});
 assert.equal(await surface.getByRole('group',{name:'Playing mode'}).count(),0);
 const bow=surface.getByRole('button',{name:/Hold bow/});
 const note=surface.locator('button[data-string-midi="62"][data-pitch="66"]');
 const active=note.and(surface.locator('.bowed-sounding'));
 const settings=h.dialog.getByLabel('Recording settings',{exact:true});await settings.click();
 for(const name of ['Note start grid','Note duration grid'])await h.dialog.getByRole('combobox',{name,exact:true}).selectOption('0');
 await settings.click();
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const finger=await h.point(note,901),pad=await h.point(bow,902);
 await h.touch('touchStart',[finger]);await active.waitFor();
 await h.page.waitForTimeout(100);await h.touch('touchStart',[finger,pad]);
 await bow.and(surface.locator('[aria-pressed=true]')).waitFor();
 await h.page.waitForTimeout(125);await h.touch('touchEnd',[pad]);
 await bow.and(surface.locator('[aria-pressed=false]')).waitFor();
 await active.waitFor();
 await h.page.waitForTimeout(100);await h.touch('touchEnd');
 await active.waitFor({state:'hidden'});
 const notes=await h.finish();assert.deepEqual(notes.map(n=>[n.pitchMidi,n.stringMidi]),[[66,62]]);
 assert.ok(notes[0].durationBeats>.4,'The touch remains one uninterrupted recorded note');
});

for(const interruption of ['pointercancel','lostpointercapture']){
 test('Bow-pad '+interruption+' leaves a separately held note and take intact',async t=>{
  const h=await recordFocus(t,'Violin I',{width:834,height:1194},undefined,p=>{p.transposeSemitones=0;});
  const surface=h.dialog.getByRole('region',{name:'Playable violin input'});
  const bow=surface.getByRole('button',{name:/Hold bow/});
  const note=surface.locator('button[data-string-midi="62"][data-pitch="66"]');
  const active=note.and(surface.locator('.bowed-sounding'));
  await bow.evaluate(el=>el.addEventListener('pointerdown',e=>el.dataset.testBowPointer=String(e.pointerId),{once:true}));
  await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
  const finger=await h.point(note,911),pad=await h.point(bow,912);
  await h.touch('touchStart',[finger]);await active.waitFor();
  await h.page.waitForTimeout(100);await h.touch('touchStart',[finger,pad]);
  await bow.and(surface.locator('[aria-pressed=true]')).waitFor();
  await h.page.waitForTimeout(190);
  // Chromium CDP's native touchCancel cancels every finger. Dispatch only
  // the pad's interruption so the other native touch remains down.
  await bow.evaluate((el,type)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:Number(el.dataset.testBowPointer)})),interruption);
  await bow.and(surface.locator('[aria-pressed=false]')).waitFor();
  await active.waitFor();
  await h.page.waitForTimeout(125);await h.touch('touchEnd');
  const notes=await h.finish();assert.deepEqual(notes.map(n=>[n.pitchMidi,n.stringMidi]),[[66,62]]);
  assert.ok(notes[0].durationBeats>.4);
 });
}


test('An applied violin recording plays its approach slide in normal arrangement playback',async t=>{
 const h=await recordFocus(t,'Violin I',{width:1366,height:940},undefined,p=>{p.transposeSemitones=2;},async page=>{
  await page.addInitScript(()=>{
   const values=new WeakMap();
   const set=AudioParam.prototype.setValueAtTime,ramp=AudioParam.prototype.exponentialRampToValueAtTime;
   AudioParam.prototype.setValueAtTime=function(value,when){
    values.set(this,{value,when});return set.call(this,value,when);
   };
   AudioParam.prototype.exponentialRampToValueAtTime=function(value,when){
    if(window.arrangementSlideRamps)window.arrangementSlideRamps.push([values.get(this),{value,when}]);
    return ramp.call(this,value,when);
   };
  });
 });
 const input=h.dialog.getByRole('region',{name:'Playable violin input'});
 await input.getByRole('checkbox',{name:'Enable finger gestures'}).check();
 const position=pitch=>input.locator(`button[data-string-midi="62"][data-pitch="${pitch}"]`);
 const from=await h.point(position(64),992),to=await h.point(position(67),992);
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 await h.touch('touchStart',[from]);await h.page.waitForTimeout(140);await h.touch('touchMove',[to]);
 await position(67).and(input.locator('.bowed-sounding')).waitFor();
 await h.page.waitForTimeout(380);await h.touch('touchEnd');
 const notes=await h.finish();assert.deepEqual(notes.map(n=>[n.approachSlideFrom,n.pitchMidi]),[[62,65]]);
 await h.page.once('dialog',dialog=>dialog.accept());
 await h.page.getByRole('button',{name:'Apply to Violin I',exact:true}).click();
 await h.page.getByRole('tab',{name:'Edit',exact:true}).and(h.page.locator('[aria-selected=true]')).waitFor();
 await h.page.getByTitle('Playback tools',{exact:true}).click();
 await h.page.getByLabel('Playback engine',{exact:true}).selectOption('synth');
 await h.page.keyboard.press('Escape');
 await h.page.evaluate(()=>{window.arrangementSlideRamps=[];});
 await h.button('Play arrangement from beginning').click();
 await h.page.waitForFunction(()=>window.arrangementSlideRamps.some(([from,to])=>
  from&&Math.abs(from.value-442*2**((64-69)/12))<.1&&Math.abs(to.value-442*2**((67-69)/12))<.1&&to.when-from.when>.15));
});

test('Violin width settings fit more positions and an octave slide on a phone',async t=>{
 const h=await recordFocus(t,'Violin I',{width:390,height:844},undefined,p=>{p.transposeSemitones=0;});
 const input=h.dialog.getByRole('region',{name:'Playable violin input'});
 const config=input.getByRole('combobox',{name:'Violin fingerboard width'});
 const g=input.locator('button[data-string-midi="55"]');
 const standard=await g.count();
 assert.equal(await config.inputValue(),'0');
 for(const [extra,label] of [[5,'+5 notes'],[10,'+10 notes'],[15,'+15 notes']]){
  await config.selectOption({label});
  assert.equal(await g.count(),Math.min(25,standard+extra));
  assert.ok(await input.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Wider positions fit without scrolling the fingerboard');
 }
 await config.selectOption({label:'+10 notes'});
 await input.getByRole('button',{name:'Higher string positions'}).click();
 const upper=await input.locator('button[data-string-midi="55"]:not(:disabled)').evaluateAll(els=>els.map(e=>Number(e.dataset.pitch)).slice(1));
 assert.ok(upper.at(-1)-upper[0]>=12,'Paging retains at least an octave in the consecutive positions');
 await input.getByRole('button',{name:'Lower string positions'}).click();
 await input.getByRole('checkbox',{name:'Enable finger gestures'}).check();
 const from=g.and(input.locator('button[data-pitch="55"]')),to=g.and(input.locator('button[data-pitch="67"]'));
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const a=await h.point(from,443),b=await h.point(to,443);
 await h.touch('touchStart',[a]);await h.page.waitForTimeout(100);
 assert.equal(await config.isDisabled(),true,'Changing span is locked while a finger slides');
 await h.touch('touchMove',[b]);await to.and(input.locator('.bowed-sounding')).waitFor();
 await h.page.waitForTimeout(160);await h.touch('touchEnd');
 const notes=await h.finish();assert.deepEqual(notes.map(n=>[n.approachSlideFrom,n.pitchMidi,n.stringMidi]),[[55,67,55]]);
});

test('A wide violin fingerboard catches short phone slides and their final touch position',async t=>{
 const h=await recordFocus(t,'Violin I',{width:390,height:844},undefined,p=>{p.transposeSemitones=0;});
 const input=h.dialog.getByRole('region',{name:'Playable violin input'});
 await input.getByRole('combobox',{name:'Violin fingerboard width'}).selectOption('15');
 await input.getByRole('checkbox',{name:'Enable finger gestures'}).check();
 const position=pitch=>input.locator(`button[data-string-midi="62"][data-pitch="${pitch}"]`);
 const from=position(64),adjacent=position(65),to=position(68);
 await from.scrollIntoViewIfNeeded();
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const a=await h.point(from,449),b=await h.point(adjacent,449),c=await h.point(to,450);
 // Starting near the inside edge makes a full semitone a sub-14px drag.
 const start={...a,x:a.x+(await from.boundingBox()).width*.42};
 assert.ok(b.x-start.x<14,'This drag would not clear the old minimum');
 await h.touch('touchStart',[start]);await h.touch('touchMove',[b]);
 await adjacent.and(input.locator('.bowed-sounding')).waitFor();
 await h.page.waitForTimeout(140);await h.touch('touchEnd');
 // Simulate a quick release whose endpoint has not received a pointermove.
 await from.evaluate(el=>el.addEventListener('pointerdown',e=>el.dataset.testPointer=e.pointerId,{once:true}));
 await h.touch('touchStart',[{...a,id:450}]);await h.page.waitForTimeout(140);
 await from.evaluate((el,end)=>el.dispatchEvent(new PointerEvent('pointerup',{
  bubbles:true,pointerType:'touch',pointerId:Number(el.dataset.testPointer),clientX:end.x,clientY:end.y,
 })),c);
 await h.touch('touchEnd');
 const notes=await h.finish();
 assert.deepEqual(notes.map(n=>[n.approachSlideFrom,n.pitchMidi]),[[64,65],[64,68]]);
});

test('Native Voice Record is monophonic and captures the two touched pitches in order',async t=>{
 const h=await recordFocus(t,'Voice',{width:390,height:844},undefined,p=>{p.transposeSemitones=2;});
 const input=h.dialog.getByRole('region',{name:'Playable Voice melody'});
 const a=input.locator('[data-melodic="63"]'),b=input.locator('[data-melodic="65"]'),other=input.locator('[data-melodic="67"]');
 assert.equal(await h.dialog.locator('details.smart-play').count(),0);
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const ap={...await h.point(a,321),force:.5},bp={...await h.point(b,321),force:.5},ignored=await h.point(other,322);
 await h.touch('touchStart',[ap]);
 await h.touch('touchStart',[ap,ignored]);
 assert.equal(await other.getAttribute('aria-pressed'),'false');
 await h.touch('touchEnd',[ignored]);
 await h.page.waitForTimeout(140);
 await h.touch('touchMove',[bp]);
 await b.and(h.page.locator('[aria-pressed=true]')).waitFor();
 await h.page.waitForTimeout(140);await h.touch('touchEnd');
 const notes=await h.finish();
 assert.deepEqual(notes.map(n=>n.pitchMidi),[61,63]);
 assert.ok(notes.every(n=>n.velocity===86));
});
test('Voice Free Play uses manual sound and a section scale',async t=>{
 const inst='Voice';
 const h=await openFocusedInstrument(t,inst,[{pitch:69,start:0,duration:1}]);
 await h.button('Free Play').click();
 const input=h.dialog.getByRole('region',{name:'Playable '+inst+' melody'});
 await input.getByRole('button',{name:'Scale',exact:true}).click();
 assert.equal(await input.locator('button[data-melodic]').count(),7);
 await input.getByRole('combobox',{name:'Voice note range width'}).selectOption('10');
 assert.ok(await input.locator('button[data-melodic]').count()>7);
 assert.equal(await h.page.evaluate(()=>window.playableAudio.start),0);
 const note=input.locator('button[data-melodic]').nth(2);
 await note.focus();await h.page.keyboard.down('Enter');
 assert.equal(await note.getAttribute('aria-pressed'),'true');
 await h.page.waitForFunction(()=>window.playableAudio.start>0);
 await h.page.keyboard.up('Enter');
 assert.equal(await note.getAttribute('aria-pressed'),'false');
 assert.deepEqual(h.errors,[]);
});

test('Voice Glide holds one attack, records pitch, vibrato and level, and replays all three after Apply',async t=>{
 const h=await recordFocus(t,'Voice',{width:390,height:844},undefined,p=>{p.transposeSemitones=2;},page=>page.addInitScript(()=>{
  window.voiceAutomation={pitch:[],amount:[],rate:[],mix:[]};
  const tags=new WeakMap(),osc=BaseAudioContext.prototype.createOscillator;
  BaseAudioContext.prototype.createOscillator=function(){
   const node=osc.call(this);tags.set(node.frequency,'rate');tags.set(node.detune,'amount');return node;
  };
  const gain=BaseAudioContext.prototype.createGain;
  BaseAudioContext.prototype.createGain=function(){
   const node=gain.call(this);tags.set(node.gain,'mix');return node;
  };
  const linear=AudioParam.prototype.linearRampToValueAtTime,exp=AudioParam.prototype.exponentialRampToValueAtTime;
  AudioParam.prototype.linearRampToValueAtTime=function(value,at){
   const kind=tags.get(this);
   if(kind)window.voiceAutomation[kind].push(value);
   return linear.call(this,value,at);
  };
  AudioParam.prototype.exponentialRampToValueAtTime=function(value,at){
   if(tags.get(this)==='rate')window.voiceAutomation.pitch.push(value);
   return exp.call(this,value,at);
  };
 }));
 const input=h.dialog.getByRole('region',{name:'Playable Voice melody'});
 const a=input.locator('[data-melodic="63"]'),b=input.locator('[data-melodic="67"]');
 await input.getByRole('button',{name:'Glide',exact:true}).click();
 assert.ok(await input.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'The pitch strip fits a phone');
 await h.button('Count-in on').click();await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const ap=await h.point(a,410),bp=await h.point(b,410);
 await h.touch('touchStart',[ap]);await h.page.waitForTimeout(145);
 await h.touch('touchMove',[{...bp,x:(ap.x+bp.x)/2}]);await h.page.waitForTimeout(70);
 await h.touch('touchMove',[bp]);
 await b.and(input.locator('[aria-pressed=true]')).waitFor();
 await input.getByRole('button',{name:'Vibrato',exact:true}).dispatchEvent('click');
 await h.page.waitForTimeout(60);
 await input.getByRole('slider',{name:'Vibrato rate'}).fill('7');
 await h.page.waitForTimeout(60);
 await input.getByRole('slider',{name:'Vibrato depth'}).fill('45');
 await input.getByRole('slider',{name:'Voice level'}).fill('120');
 await h.page.waitForTimeout(290);await h.touch('touchEnd');
 const notes=await h.finish();
 assert.equal(notes.length,1);
 assert.equal(notes[0].pitchMidi,61,'Start in score pitch under +2 playback transpose');
 assert.deepEqual([notes[0].gesture.points[0].pitch,notes[0].gesture.points.at(-1).pitch],[61,65]);
 assert.ok(notes[0].bowVibratoStart>.1);
 assert.ok(notes[0].bowVibratoRateCurve.some(p=>p.hz===7&&p.cents===45));
 assert.ok(notes[0].bowExpressionCurve.at(-1).pressure>1.3);
 const apply=h.page.getByRole('button',{name:'Apply to Voice',exact:true});
 h.page.once('dialog',modal=>modal.accept());
 await apply.click();
 await h.page.getByRole('tab',{name:'Edit',exact:true}).and(h.page.locator('[aria-selected=true]')).waitFor();
 await h.page.evaluate(()=>{window.voiceAutomation={pitch:[],amount:[],rate:[],mix:[]};});
 await h.button('Play arrangement from beginning').click();
 await h.page.waitForFunction(()=>window.voiceAutomation.pitch.some(hz=>Math.abs(hz-442*2**((67-69)/12))<.5)
  &&window.voiceAutomation.rate.includes(7)&&window.voiceAutomation.mix.some(p=>p>1.3&&p<1.5));
});

test('Voice range expands on a phone and captures a slide longer than an octave as one note',async t=>{
 const h=await recordFocus(t,'Voice',{width:390,height:844},undefined,p=>{p.transposeSemitones=2;});
 const input=h.dialog.getByRole('region',{name:'Playable Voice melody'});
 const width=input.getByRole('combobox',{name:'Voice note range width'});
 const notes=input.locator('button[data-melodic]');
 const pitches=()=>notes.evaluateAll(els=>els.map(el=>Number(el.dataset.melodic)));
 assert.equal(await width.inputValue(),'0');
 for(const extra of [0,5,10,15]){
  await width.selectOption(String(extra));
  assert.equal(await notes.count(),12+extra);
  assert.ok(await input.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Stepped notes fit a phone');
 }
 assert.equal(await h.page.evaluate(()=>localStorage.getItem('tango:voice-extra-positions')),'15');
 const centered=await pitches();
 await input.getByRole('button',{name:'Higher register'}).click();
 const upper=await pitches();
 assert.ok(upper[0]>centered[0]&&upper[0]<=centered.at(-1),'Wider neighboring registers overlap');
 await input.getByRole('button',{name:'Lower register'}).click();
 const shown=await pitches(),from=shown[3],to=shown[21];
 assert.ok(to-from>12);
 await input.getByRole('button',{name:'Glide',exact:true}).click();
 const a=input.locator(`[data-melodic="${from}"]`),b=input.locator(`[data-melodic="${to}"]`);
 assert.ok(await input.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'The wider glide strip fits a phone');
 await h.button('Count-in on').click();
 await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const ap=await h.point(a,520),bp=await h.point(b,520);
 assert.equal(ap.y,bp.y,'All pitches share one continuous glide lane');
 await h.touch('touchStart',[ap]);await h.page.waitForTimeout(140);
 assert.equal(await width.isDisabled(),true);
 await h.touch('touchMove',[{...bp,x:(ap.x+bp.x)/2}]);await h.page.waitForTimeout(70);
 await h.touch('touchMove',[bp]);
 await b.and(input.locator('[aria-pressed=true]')).waitFor();
 await h.page.waitForTimeout(160);await h.touch('touchEnd');
 const captured=await h.finish();
 assert.equal(captured.length,1);
 assert.equal(captured[0].pitchMidi,from-2);
 assert.equal(captured[0].gesture.points.at(-1).pitch,to-2);
 const compact=h.page.locator('#note-panel-capture').getByRole('combobox',{name:'Voice note range width'});
 assert.equal(await compact.inputValue(),'15');
});

test('Bandoneon descending arpeggio records the heard physical reeds in pitch order',async t=>{
 const h=await recordFocus(t,'Bandoneon I',{width:390,height:844},undefined,p=>{p.transposeSemitones=0;p.bars[0].chord='Dm/F';});
 const input=h.dialog.getByRole('region',{name:'Expressive bandoneon recording'});
 await input.getByRole('button',{name:'Chords',exact:true}).click();
 await input.getByRole('combobox',{name:'Arpeggio',exact:true}).selectOption('down');
 await input.getByRole('slider',{name:'Arpeggio spacing'}).fill('100');
 const settings=h.dialog.getByLabel('Recording settings',{exact:true});
 await settings.click();
 for(const name of ['Note start grid','Note duration grid'])await h.dialog.getByRole('combobox',{name,exact:true}).selectOption('0');
 await settings.click();
 await h.button('Count-in on').click();
 await h.button('Record and play').click();await h.button('Stop recording').waitFor();
 const strip=input.getByRole('region',{name:'Dm/F chord strip',exact:true});
 const treble=strip.getByRole('button',{name:/^Right-hand reeds /}).first();
 await treble.scrollIntoViewIfNeeded();
 await h.touch('touchStart',[await h.point(treble,412)]);
 await treble.and(input.locator('[aria-pressed=true]')).waitFor();
 await h.page.waitForTimeout(100);await h.touch('touchEnd');
 const notes=await h.finish();
 assert.equal(notes.length,3);
 assert.ok(notes.every((n,i)=>n.staffOverride===1&&n.bellowsDirection==='pull'&&n.bandoneonButtonId&&(!i||n.beat>notes[i-1].beat&&n.pitchMidi<notes[i-1].pitchMidi)));
});
