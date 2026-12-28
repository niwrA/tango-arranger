import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createHash,randomUUID} from 'node:crypto';
import JSZip from 'jszip';

// Use a minimal existing review-test note fixture; the test never starts audio.
const note=(pitch,start,duration,velocity=75)=>({pitch,start,duration,velocity,source:'imported'});
const project={version:1,title:'Score focus interaction test',beats:4,bpm:120,profile:'traditional',
 instruments:['Piano'],bars:['A','A','A'].map(section=>({section,chord:'Cm',melody:[]})),
 roles:{A:{Piano:'chords'}},generatedScore:{Piano:[note(60,0,.5),note(61,.5,.5,34)]},protectedBars:{}};
test('Compact score tools, draft safety and a direct written-score stage focus at phone and tablet sizes',async t=>{
 const server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 t.after(()=>server.close());
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
 t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
 t.after(()=>context.close());
 const page=await context.newPage();page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',error=>errors.push(String(error)));
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port);
 await button('Open project file').click();
 await page.locator('#import-workflow-modal input[type=file]').setInputFiles({name:'score-focus.tango.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await page.getByRole('navigation',{name:'Main work areas'}).getByRole('button',{name:'Arrangement',exact:true}).click();
 const command=page.getByRole('group',{name:'Arrangement views and operations',exact:true});
 const representation=command.getByRole('group',{name:'Arrangement representation'});
 await representation.getByRole('button',{name:'Score',exact:true}).click();
 const score=page.getByRole('region',{name:'Full ensemble score'});
 await score.waitFor();
 const action=command.locator('#arrangement-edit-actions select');
 assert.equal(await action.isVisible(),false);
 for(const viewport of [{width:390,height:844},{width:834,height:1194}]){
  await page.setViewportSize(viewport);
  assert.ok(await command.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Command bar fits the available width');
  for(const name of ['Score','Map','Dynamics','Rhythm']){
   const control=representation.getByRole('button',{name,exact:true});
   const geometry=await control.evaluate(el=>{
    const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
    return {width:rect.width,height:rect.height,minWidth:style.minWidth,minHeight:style.minHeight,transform:style.transform};
   });
   assert.ok(geometry.height>=44&&geometry.width>=44,name+' at '+viewport.width+'px has a 44px touch target: '+JSON.stringify(geometry));
  }
 }
 await command.getByRole('button',{name:'Show editing tools'}).click();
 await action.selectOption('role');
 await command.getByRole('button',{name:'melody',exact:true}).click();
 await command.getByRole('button',{name:'Apply',exact:true}).waitFor();
 assert.equal(await command.getByRole('button',{name:'Hide editing tools'}).isDisabled(),true);
 await representation.getByRole('button',{name:'Map',exact:true}).click();
 await representation.getByRole('button',{name:'Score',exact:true}).click();
 await command.getByRole('button',{name:'Cancel',exact:true}).click();
 await command.getByRole('button',{name:'Hide editing tools'}).click();
 assert.equal(await action.isVisible(),false);
 await score.waitFor();
 await button('Show live performance').click();
 await page.setViewportSize({width:390,height:844});
 const scoreShortcut=page.getByRole('button',{name:/^Focus written score for Piano/});
 await scoreShortcut.click();
 const focused=page.getByRole('dialog',{name:/^Focused Piano/});
 await focused.waitFor();
 const views=focused.getByRole('group',{name:/Piano view/});
 const mode=name=>views.getByRole('button',{name,exact:true});
 assert.equal(await mode('Score').getAttribute('aria-pressed'),'true');
 await focused.locator('.score-preview').waitFor();
 await mode('Both').click();
 assert.equal(await mode('Both').getAttribute('aria-pressed'),'true');
 await focused.getByRole('button',{name:'Close instrument focus'}).click();
 assert.equal(await scoreShortcut.evaluate(el=>document.activeElement===el),true);
 await page.getByRole('button',{name:/^Expand Piano.* instrument$/}).click();
 await focused.waitFor();
 assert.equal(await mode('Both').getAttribute('aria-pressed'),'true','Explicit focus view remains selected when reopened');
 await mode('Role & cues').click();
 assert.equal(await mode('Role & cues').getAttribute('aria-pressed'),'true');
 await focused.getByRole('button',{name:'Close instrument focus'}).click();
 await page.getByRole('button',{name:/^Expand Piano.* instrument$/}).click();
 assert.equal(await mode('Role & cues').getAttribute('aria-pressed'),'true','Explicit cues view does not revive the preceding score view');
 await focused.getByRole('button',{name:"Learn this instrument's notes"}).click();
 await focused.getByRole('region',{name:'Learn instrument notes'}).waitFor();
 const tuner=focused.getByRole('region',{name:'Target-aware pitch tuner'});
 await tuner.waitFor();
 assert.equal(await tuner.locator('.learn-mic-row').evaluate(el=>el.getBoundingClientRect().height<=1),true,'Inactive diagnostics do not consume a score row');
 await focused.getByRole('button',{name:'Start microphone'}).waitFor();
 await focused.getByRole('button',{name:'Settings',exact:true}).waitFor();
 assert.deepEqual(errors,[]);
});

// Two disposable native snapshots, no external score or audio. A scoreless
// part inside a scored programme entry is distinct from an announcement stop.
test('A cue-only programme entry cannot erase an explicit written-score preference',async t=>{
 const server=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true}});
 t.after(()=>server.close());
 const origin='http://127.0.0.1:'+server.httpServer.address().port;
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined});
 t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:834,height:1194},serviceWorkers:'block'});t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const archive=new JSZip(),songs=[];
 for(const [index,p] of [ {...project,title:'Disposable written Piano'},
  {...project,title:'Disposable cue-only Piano',roles:{A:{Piano:'rest'}},generatedScore:{Piano:[]}} ].entries()){
  const inner=new JSZip();inner.file('project.json',JSON.stringify(p));
  const bytes=await inner.generateAsync({type:'nodebuffer',compression:'STORE'}),file='fixture-'+index+'.tango.zip';
  archive.file(file,bytes);songs.push({id:randomUUID(),title:p.title,file,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 const name='Disposable focus preference programme';
 const entries=songs.map(song=>({id:randomUUID(),title:song.title,kind:'piece',publicationId:song.id,references:[],notes:null,rhythm:null,bpm:null,countInBy:null,countInMeasures:null,upbeatBeats:null,breakMinutes:null}));
 archive.file('setlist.json',JSON.stringify({version:2,bandId:randomUUID(),setlistId:randomUUID(),name,revision:1,songs,entries}));
 const buffer=await archive.generateAsync({type:'nodebuffer',compression:'STORE'});
 const page=await context.newPage();page.setDefaultTimeout(20000);
 await page.goto(origin);
 await page.getByRole('navigation',{name:'Workspace sections'}).getByRole('button',{name:'Programme',exact:true}).click();
 await page.getByRole('navigation',{name:'Programme views'}).getByRole('button',{name:'Offline setlists',exact:true}).click();
 const panel=page.getByRole('region',{name:'Offline setlists'});
 await panel.locator('input[type=file]').setInputFiles({name:'focus-preference.tango-setlist.zip',mimeType:'application/zip',buffer});
 await panel.getByText('Verified setlist saved on this device.',{exact:false}).waitFor();
 await panel.locator('.home-song-row').filter({hasText:name}).getByRole('button',{name:'Perform setlist',exact:true}).click();
 const nav=page.getByRole('group',{name:'Offline setlist navigation',exact:true});
 await nav.getByText(name+' · 1/2',{exact:true}).waitFor();
 const focused=page.getByRole('dialog',{name:/^Focused Piano/});
 const mode=text=>focused.getByRole('group',{name:/Piano view/}).getByRole('button',{name:text,exact:true});
 const shortcut=page.getByRole('button',{name:/^Focus written score for Piano/}),expand=page.getByRole('button',{name:/^Expand Piano.* instrument$/});
 const close=()=>focused.getByRole('button',{name:'Close instrument focus'}).click();
 await shortcut.click();await mode('Both').click();assert.equal(await mode('Both').getAttribute('aria-pressed'),'true');await close();
 await nav.getByRole('button',{name:'Next setlist song',exact:true}).click();
 await nav.getByText(name+' · 2/2',{exact:true}).waitFor();
 await page.locator('.performance-topbar-song-title').getByText('Disposable cue-only Piano',{exact:true}).waitFor();
 await expand.waitFor();
 assert.equal(await shortcut.count(),0,'The second Piano part genuinely has no written score available');
 await expand.click();await focused.waitFor();
 assert.equal(await focused.locator('.score-preview').count(),0,'No empty written score is opened');
 assert.equal(await mode('Score').getAttribute('aria-pressed'),'false');
 assert.equal(await mode('Both').getAttribute('aria-pressed'),'false');
 await close();
 await nav.getByRole('button',{name:'Previous setlist song',exact:true}).click();
 await nav.getByText(name+' · 1/2',{exact:true}).waitFor();await shortcut.waitFor();await expand.click();
 assert.equal(await mode('Both').getAttribute('aria-pressed'),'true','Automatic cue-only fallback preserves the explicit scored view');
 await focused.locator('.score-preview').waitFor();
});
