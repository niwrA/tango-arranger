import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import JSZip from 'jszip';
import {chromium} from 'playwright';
import {createServer} from 'vite';

test('Import a pinned offline setlist, reopen after reload and navigate without backend', {timeout:180_000},async t=>{
 const old=process.env.VITE_BACKEND_ORIGIN;
 process.env.VITE_BACKEND_ORIGIN='';
 t.after(()=>{if(old===undefined)delete process.env.VITE_BACKEND_ORIGIN;else process.env.VITE_BACKEND_ORIGIN=old;});
 const server=await createServer({server:{host:'localhost',port:0,strictPort:true}});
 t.after(()=>server.close());await server.listen();
 const origin='http://localhost:'+server.httpServer.address().port;
 const browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 t.after(()=>browser.close());
 const context=await browser.newContext({serviceWorkers:'block',permissions:['microphone'],acceptDownloads:true});
 t.after(()=>context.close());
 await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
 const zip=new JSZip();
 const songs=[];
 for(const [name,title] of [['mariposita.tango.zip','Mariposita'],['tigre-viejo-bowed-expression.tango.zip','Tigre Viejo']]){
  const bytes=await readFile(new URL('../src/presets/'+name,import.meta.url));
  zip.file(name,bytes);songs.push({id:randomUUID(),title,file:name,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 zip.file('setlist.json',JSON.stringify({version:1,bandId:randomUUID(),setlistId:randomUUID(),name:'Offline rehearsal',revision:2,songs:[songs[0],songs[0],songs[1]]}));
 const buffer=await zip.generateAsync({type:'nodebuffer',compression:'STORE'});
 const page=await context.newPage();page.setDefaultTimeout(20_000);
 await page.goto(origin);
 const openOffline=async()=>{
  await page.getByRole('navigation',{name:'Workspace sections'}).getByRole('button',{name:'Library',exact:true}).click();
  await page.getByRole('navigation',{name:'Library views'}).getByRole('button',{name:'Offline setlists',exact:true}).click();
 };
 await openOffline();
 const panel=page.getByRole('region',{name:'Offline setlists'});
 await panel.getByRole('button',{name:'Import setlist archive'}).waitFor();
 await panel.locator('input[type=file]').setInputFiles({name:'rehearsal.tango-setlist.zip',mimeType:'application/zip',buffer});
 await panel.getByText('Verified setlist saved on this device.',{exact:false}).waitFor();
 await page.reload();
 await openOffline();
 await panel.getByText('Offline rehearsal',{exact:true}).waitFor();
 assert.equal(await panel.getByText(/Revision 2 · 3 songs/).count(),1);
 await panel.getByRole('button',{name:'Perform setlist'}).click();
 const nav=page.getByRole('group',{name:'Offline setlist navigation'});
 await nav.getByText('Offline rehearsal · 1/3').waitFor();
 await nav.getByRole('button',{name:'Next setlist song'}).click();
 await nav.getByText('Offline rehearsal · 2/3').waitFor();
 await nav.getByRole('button',{name:'Next setlist song'}).click();
 await nav.getByText('Offline rehearsal · 3/3').waitFor();
 assert.equal(await nav.getByRole('button',{name:'Next setlist song'}).isDisabled(),true);
 await nav.getByRole('button',{name:'Previous setlist song'}).click();
 await nav.getByText('Offline rehearsal · 2/3').waitFor();
 await nav.getByRole('button',{name:'Exit setlist'}).click();
 await nav.waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Tango Arranger home',exact:true}).click();
 await openOffline();
 await panel.getByText('Offline rehearsal',{exact:true}).waitFor();
 assert.equal(await panel.getByText(/Revision 2 · 3 songs/).count(),1);

 // Practice should retain a common instrument across different arrangements.
 await panel.getByRole('button',{name:'Practice setlist'}).click();
 const picker=page.getByRole('group',{name:'Choose instrument'});
 const piano=picker.getByRole('button').filter({hasText:/piano/i}).first();
 await piano.click();
 const focus=page.locator('.instrument-focus-title');
 await focus.getByText(/Practice ·/).waitFor();
 const dialog=page.locator('.instrument-focus-panel.is-learning');
 const partName=await dialog.getAttribute('aria-label');
 const practiceNav=dialog.getByRole('group',{name:'Offline setlist navigation'});
 const next=practiceNav.getByRole('button',{name:'Next setlist song'});
 const previous=practiceNav.getByRole('button',{name:'Previous setlist song'});
 await practiceNav.getByText('Offline rehearsal · 1/3').waitFor();
 assert.equal(await next.isVisible(),true);
 assert.equal(await page.locator('.app-topbar .offline-setlist-navigation').count(),0);
 // Short exercise so a real fake-microphone take can finish in CI.
 await dialog.getByRole('button',{name:'Settings',exact:true}).click();
 const settings=page.getByRole('dialog',{name:'Practice settings'});
 await settings.getByRole('combobox',{name:'Start measure'}).selectOption('1');
 await settings.getByRole('combobox',{name:'End measure'}).selectOption('2');
 await settings.getByRole('button',{name:'Close practice settings'}).click();
 const record=dialog.getByRole('button',{name:'Record for feedback'});
 await record.click();
 const cancel=dialog.getByRole('button',{name:'Cancel recording'});
 await cancel.waitFor();
 await practiceNav.getByText('Finish or cancel recording to change songs.').waitFor();
 assert.equal(await next.isDisabled(),true);
 // Disabled native button cannot be activated by keyboard either.
 // Blur the Record button first; otherwise Enter could intentionally cancel it.
 await cancel.evaluate(button=>button.blur());
 await next.evaluate(button=>button.focus());
 assert.equal(await next.evaluate(button=>document.activeElement===button),false);
 await page.keyboard.press('Enter');
 assert.equal(await cancel.isVisible(),true);
 await practiceNav.getByText('Offline rehearsal · 1/3').waitFor();
 const exportButton=dialog.getByRole('button',{name:'Export take JSON'});
 await dialog.getByRole('region',{name:'Feedback from your last recording'}).waitFor({timeout:60_000});
 const reviewTools=dialog.locator('.learn-review-tools');
 if(!await reviewTools.evaluate(el=>el.open))await reviewTools.locator('summary').click();
 await exportButton.waitFor();
 await page.getByRole('button',{name:'Close recording results'}).click();
 assert.equal(await next.isEnabled(),true);
 // Entry 2 deliberately repeats the same published arrangement.
 let prompt='';
 page.once('dialog',async confirmation=>{prompt=confirmation.message();await confirmation.dismiss();});
 await next.click();
 assert.match(prompt,/unexported take/i);
 await practiceNav.getByText('Offline rehearsal · 1/3').waitFor();
 await dialog.getByRole('button',{name:'Show last recording'}).click();
 if(!await reviewTools.evaluate(el=>el.open))await reviewTools.locator('summary').click();
 await exportButton.waitFor();
 const download=page.waitForEvent('download');
 await exportButton.click();
 assert.equal((await download).suggestedFilename(),'tango-arranger-practice-take.json');
 await page.getByRole('button',{name:'Close recording results'}).click();
 // An exported take no longer requires confirmation.
 await next.click();
 await practiceNav.getByText('Offline rehearsal · 2/3').waitFor();
 assert.equal(await dialog.getAttribute('aria-label'),partName);
 await next.click();
 await practiceNav.getByText('Offline rehearsal · 3/3').waitFor();
 assert.equal(await dialog.getAttribute('aria-label'),partName);
 await previous.click();
 await practiceNav.getByText('Offline rehearsal · 2/3').waitFor();
});
