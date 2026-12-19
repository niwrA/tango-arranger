import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {chromium,devices} from 'playwright';
import {makeOfflineShell} from '../scripts/offline-shell.mjs';

const chromiumOptions=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{};

async function productionServer(t){
 const shell=await makeOfflineShell(fileURLToPath(new URL('../dist',import.meta.url)));
 const requested=[];
 let broken=false,workerRevision=shell.version;
 const mediaType={html:'text/html',js:'application/javascript',css:'text/css',json:'application/json',webmanifest:'application/manifest+json',png:'image/png',woff2:'font/woff2'};
 const server=createServer(async (req,res)=>{
  const uri=new URL(req.url,'http://127.0.0.1');
  requested.push(uri.pathname+uri.search);
  const path=uri.pathname==='/'?'/index.html':uri.pathname;
  if(path!=='/tango-offline-worker.js'&&!Object.hasOwn(shell.entries,path)){res.writeHead(404).end();return;}
  const bytes=broken&&path==='/icons/icon-192.png'?Buffer.from('<html>Wrong deployment asset</html>'):
    path==='/tango-offline-worker.js'&&workerRevision!==shell.version?shell.source.replace(shell.version,workerRevision):await readFile(join('dist',path));
  res.writeHead(200,{'Content-Type':mediaType[path.split('.').at(-1)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 return {shell,url:'http://127.0.0.1:'+server.address().port,requested,breakIcon(value){broken=value},changeWorker(){workerRevision='f'.repeat(64)}};
}
const home=page=>page.getByRole('button',{name:'Tango Arranger home',exact:true});
const ready=page=>page.getByRole('status').getByText('Ready for offline launch',{exact:true});

test('Cold offline launch in a separate browser session restores a real saved arrangement', {timeout:80_000},async t=>{
 const app=await productionServer(t);
 const profile=await mkdtemp(join(tmpdir(),'tango-shell-browser-'));
 t.after(()=>rm(profile,{recursive:true,force:true}));
 const start=(offline=false)=>chromium.launchPersistentContext(profile,{
  ...chromiumOptions,...devices['iPhone 13'],defaultBrowserType:'chromium',offline,
 });
 let context=await start();
 const close=()=>context.close();
 t.after(close);
 let page=context.pages()[0]??await context.newPage();
 await page.goto(app.url);
 await ready(page).waitFor();
 const cacheKeys=await page.evaluate(async()=> {
  const keys=(await caches.keys()).filter(key=>key.startsWith('tango-arranger:app-shell:'));
  assertInPage(keys.length===1,'Expected one installed shell');
  return (await (await caches.open(keys[0])).keys()).map(request=>new URL(request.url).pathname).sort();
  function assertInPage(condition,note){if(!condition)throw Error(note);}
 });
 assert.deepEqual(cacheKeys,Object.keys(app.shell.entries).sort());
 assert.ok(!app.requested.some(path=>path.startsWith('/samples/')&&!path.endsWith('/manifest.json')),'Offline setup must not download audio packs');
 const library=page.locator('#home-songs');
 const example=page.locator('.library-examples').getByRole('button',{name:'arrange Mariposita',exact:true});
 await example.click();
 await home(page).click();
 const saved=library.getByRole('button',{name:'arrange Mariposita',exact:true});
 await saved.waitFor();
 // Close every page and the browser; reopen the same storage on a disconnected session.
 await context.close();
 const reached=app.requested.length;
 context=await start(true);
 page=context.pages()[0]??await context.newPage();
 const fallback=await page.goto(app.url);
 assert.ok(fallback?.fromServiceWorker(),'The reopened app must come from the service worker, not HTTP cache or the old tab');
 await home(page).click();
 await ready(page).waitFor();
 await page.locator('#home-songs').getByRole('button',{name:'arrange Mariposita',exact:true}).click();
 const notation=page.getByRole('region',{name:'Full ensemble score',exact:true});
 await page.getByRole('group',{name:'Arrangement representation',exact:true}).getByRole('button',{name:'Score',exact:true}).click();
 await notation.locator('.arrangement-score-paper svg').first().waitFor();
 await home(page).click();
 await page.getByRole('region',{name:'Current song',exact:true}).getByText('Mariposita',{exact:true}).waitFor();
 assert.equal(app.requested.length,reached,'Cold offline opening and song selection must not reach the server');
 await context.setOffline(false);
 const marker='__tango_build='+('a'.repeat(40));
 const direct=await page.goto(app.url+'/?'+marker);
 assert.ok(direct&&!direct.fromServiceWorker(),'Explicit Save & reload URLs should go to the server');
 assert.ok(app.requested.includes('/?'+marker));
 const probe=page.waitForResponse(response=>response.url()===app.url+'/'&&response.request().resourceType()==='fetch');
 await page.evaluate(()=>fetch('/',{cache:'no-store'}).then(response=>response.text()));
 assert.equal((await probe).fromServiceWorker(),false,'Build version probe must reach the network');
 // A completed replacement activates on the next launch without replacing local scores.
 app.changeWorker();
 await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
 await page.waitForFunction(async()=> (await navigator.serviceWorker.getRegistration())?.waiting?.state==='installed');
 // End the old client before the next navigation; pending updates must never force it off.
 await page.goto('about:blank');
 await context.close();
 context=await start(true);
 page=context.pages()[0]??await context.newPage();
 assert.ok((await page.goto(app.url))?.fromServiceWorker());
 await home(page).click();await ready(page).waitFor();
 await page.getByRole('region',{name:'Current song',exact:true}).getByText('Mariposita',{exact:true}).waitFor();
 await page.waitForFunction(async()=>{const keys=await caches.keys();return keys.length===1&&keys[0]==='tango-arranger:app-shell:'+'f'.repeat(64);});
});

test('Wrong bytes at an otherwise successful asset URL do not claim readiness; online refresh recovers', {timeout:55_000},async t=>{
 const app=await productionServer(t);app.breakIcon(true);
 const browser=await chromium.launch(chromiumOptions);t.after(()=>browser.close());
 const context=await browser.newContext();t.after(()=>context.close());
 const page=await context.newPage();await page.goto(app.url);
 await page.getByRole('status').getByText(/Offline launch not ready/).waitFor();
 assert.equal(await page.evaluate(()=>navigator.serviceWorker.controller!==null),false);
 assert.equal(await page.evaluate(async()=>(await caches.keys()).some(name=>name.startsWith('tango-arranger:app-shell:'))),false);
 app.breakIcon(false);await page.reload();await ready(page).waitFor();
});

test('A partial update leaves the last complete build available offline', {timeout:55_000},async t=>{
 const app=await productionServer(t);
 const browser=await chromium.launch(chromiumOptions);t.after(()=>browser.close());
 const context=await browser.newContext();t.after(()=>context.close());
 const page=await context.newPage();await page.goto(app.url);await ready(page).waitFor();
 app.breakIcon(true);app.changeWorker();
 const state=await page.evaluate(async()=>{
  const registration=await navigator.serviceWorker.getRegistration();
  return await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Update did not settle')),10000);
   registration.addEventListener('updatefound',()=>{
    const worker=registration.installing;
    worker.addEventListener('statechange',()=>{
     if(['installed','redundant'].includes(worker.state)){clearTimeout(timer);resolve(worker.state);}
    });
   },{once:true});
   registration.update().catch(error=>{clearTimeout(timer);reject(error)});
  });
 });
 assert.equal(state,'redundant');
 assert.deepEqual(await page.evaluate(()=>caches.keys()),['tango-arranger:app-shell:'+app.shell.version]);
 await context.setOffline(true);
 await page.close();
 const reopened=await context.newPage();
 assert.ok((await reopened.goto(app.url))?.fromServiceWorker());
 await ready(reopened).waitFor();
});
