// Isolated browser acceptance. Only mock services, no real email or storage.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import JSZip from 'jszip';
import {chromium} from 'playwright';
import {build,preview} from 'vite';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('Cloud account confirms a scrubbed link explicitly, saves and retries an explicit copy, and signs out', {timeout:300_000},async t=>{
 const target='https://cloud-account.example.test';
 const token='A'.repeat(64),bearer='B'.repeat(64);
 const expiresAt=new Date(Date.now()+3600_000).toISOString();
 // Exercise the same explicit opt-in in a production build, never the DEV shortcut.
 const old=process.env.VITE_BACKEND_ORIGIN,oldEnabled=process.env.VITE_CLOUD_ACCOUNT_ENABLED;
 process.env.VITE_BACKEND_ORIGIN=target;process.env.VITE_CLOUD_ACCOUNT_ENABLED='true';
 t.after(()=>{
  if(old===undefined)delete process.env.VITE_BACKEND_ORIGIN;else process.env.VITE_BACKEND_ORIGIN=old;
  if(oldEnabled===undefined)delete process.env.VITE_CLOUD_ACCOUNT_ENABLED;else process.env.VITE_CLOUD_ACCOUNT_ENABLED=oldEnabled;
 });
 const outDir=await mkdtemp(join(tmpdir(),'tango-cloud-prod-'));
 t.after(()=>rm(outDir,{recursive:true,force:true}));
 await build({mode:'production',build:{outDir,emptyOutDir:true},logLevel:'error'});
 const server=await preview({mode:'production',build:{outDir},preview:{host:'localhost',port:0,strictPort:true}});
 t.after(()=>new Promise((resolve,reject)=>server.httpServer.close(e=>e?reject(e):resolve())));
 const origin='http://localhost:'+server.httpServer.address().port;
 const browser=await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})
 });
 t.after(()=>browser.close());
 const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:true});
 t.after(()=>context.close());
 const calls=[], uploads=[], saves=[];
 let codeEntry=false, device;
 const emailCode='01234567';
 const title='Farol de papel';
 const workId='00000000-0000-4000-8000-000000000011',otherWorkId='00000000-0000-4000-8000-000000000012',arrangementId='00000000-0000-4000-8000-000000000013',variantId='00000000-0000-4000-8000-000000000014';
 const work={id:workId,title:'Pequeña',genre:'vals',composerCredits:['Osmar Maderna'],lyricistCredits:[]};
 const catalogue={works:[work,{...work,id:otherWorkId,composerCredits:['Independent example']}],arrangements:[{id:arrangementId,workId,name:'Quartet',arrangerCredits:['Example arranger']}],variants:[{variant:{id:variantId,arrangementId,name:'Reduced ensemble',partIds:['Piano','Violin I'],derivedFrom:null},revision:3}]};
 const revisionRequests=[],definitionRequests=[],commitRequests=[];
 const receipts=new Map();let loseDefinition=true,loseRevision=true,staleNextCommit=false;
 const cors={'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,PUT,OPTIONS','access-control-allow-headers':'content-type,authorization'};
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===origin)return route.continue();
  if(url.origin!==target)return route.abort();
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  const headers=await request.allHeaders();
  assert.equal(headers.cookie,undefined);assert.equal(url.search,'');assert.equal(url.hash,'');
  const json=(body,status=200)=>route.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(body)});
  if(url.pathname==='/api/v1/status')return json({service:'tango-arranger-backend',protocolVersion:1});
  calls.push(url.pathname);
  if(request.method()==='PUT'){
   assert.equal(headers.authorization,'Bearer '+bearer);
   assert.equal(headers['content-type'],'application/octet-stream');
   const bytes=request.postDataBuffer();
   assert.ok(bytes?.length);
   const archive=await JSZip.loadAsync(bytes);
   const project=JSON.parse(await archive.file('project.json').async('string'));
   assert.equal(project.title,title);
   uploads.push({path:url.pathname,bytes});
   return route.fulfill({status:204,headers:cors});
  }
  if(request.method()==='GET'){
   assert.equal(headers.authorization,'Bearer '+bearer);
   if(url.pathname.startsWith('/api/v1/variants/')){
    assert.equal(url.pathname,'/api/v1/variants/'+variantId+'/revisions/1/snapshot');
   }else assert.equal(url.pathname,'/api/v1/compositions/'+saves.at(-1).compositionId+'/snapshot');
   return route.fulfill({status:200,headers:cors,contentType:'application/zip',body:uploads.at(-1).bytes});
  }
  assert.equal(request.method(),'POST');
  const body=request.postDataJSON();
  if(url.pathname.endsWith('/redeem')){
   assert.equal(headers.authorization,undefined);
   if(body.device!==undefined){
    assert.equal(body.device,device);
    if(body.code!==emailCode)return json({error:'invalid_or_expired_link'},401);
   }else assert.deepEqual(body,{token});
   return json({token:bearer,expiresAt});
  }
  if(url.pathname.endsWith('/request')){
   assert.equal(headers.authorization,undefined);assert.equal(body.email,'test@example.test');
   if(codeEntry){assert.match(body.device,/^[0-9a-f]{64}$/);device=body.device;}
   return json({status:'accepted',...(codeEntry?{codeEntry:true}:{})},202);
  }
  assert.equal(headers.authorization,'Bearer '+bearer);
  if(url.pathname.endsWith('/logout'))return route.fulfill({status:204,headers:cors});
  if(body.type==='GetAccountCapabilities')return json({correlationId:body.id,status:'ok',payload:{capabilities:['InviteUser']}});
  if(body.type==='InviteUser'){
   assert.deepEqual(body.payload,{email:'independent@example.test'});
   return json({correlationId:body.id,status:'ok',payload:{status:'accepted'}});
  }
  if(body.type==='SaveComposition'){
   saves.push(body);
   const upload=uploads.at(-1),attachment=body.payload.attachment;
   assert.equal(upload.path,'/api/v1/attachments/'+body.id+'/'+attachment.attachmentId);
   assert.equal(body.payload.title,title);
   assert.equal(attachment.size,upload.bytes.length);
   assert.equal(attachment.sha256,createHash('sha256').update(upload.bytes).digest('hex'));
   if(saves.length===1)return route.abort();
   return json({correlationId:body.id,status:'ok',payload:{id:body.compositionId,title,revision:1,updatedAt:expiresAt,commandId:body.id,attachment}});
  }
  if(body.type==='GetComposition'){
   const saved=saves.at(-1);
   assert.equal(body.compositionId,saved.compositionId);
   return json({correlationId:body.id,status:'ok',payload:{id:saved.compositionId,title,revision:1,updatedAt:expiresAt,attachment:saved.payload.attachment}});
  }
  if(body.type==='CreateMusicalWork'||body.type==='CreateMusicalArrangement'||body.type==='CreateMusicalVariant'){
   definitionRequests.push(body);
   const collection=body.type==='CreateMusicalWork'?catalogue.works:body.type==='CreateMusicalArrangement'?catalogue.arrangements:catalogue.variants;
   if(!receipts.has(body.id)){
    collection.push(body.type==='CreateMusicalVariant'?{variant:body.payload,revision:0}:body.payload);
    receipts.set(body.id,body.payload);
    if(loseDefinition){loseDefinition=false;return route.abort();}
   }
   return json({correlationId:body.id,status:'ok',payload:receipts.get(body.id)});
  }
  if(body.type==='CommitVariantRevision'){
   commitRequests.push(body);
   const head=catalogue.variants.find(h=>h.variant.id===body.payload.variantId);
   assert.ok(head);
   const attachment=body.payload.attachment,upload=uploads.at(-1);
   assert.equal(upload.path,'/api/v1/attachments/'+body.id+'/'+attachment.attachmentId);
   assert.equal(attachment.sha256,createHash('sha256').update(upload.bytes).digest('hex'));
   if(!receipts.has(body.id)){
    if(staleNextCommit){staleNextCommit=false;head.revision++;return json({error:'revision_conflict'},409);}
    assert.equal(body.expectedRevision,head.revision);
    head.revision++;
    receipts.set(body.id,{variantId:head.variant.id,revision:head.revision,commandId:body.id,attachment,committedAt:expiresAt});
    if(loseRevision){loseRevision=false;head.revision++;return route.abort();}
   }
   return json({correlationId:body.id,status:'ok',payload:receipts.get(body.id)});
  }
  if(body.type==='GetMusicCatalogue')return json({correlationId:body.id,status:'ok',payload:catalogue});
  if(body.type==='GetVariantRevision'){
   revisionRequests.push(body.payload);
   assert.deepEqual(body.payload,{variantId,revision:1});
   return json({correlationId:body.id,status:'ok',payload:{variantId,revision:1,commandId:saves.at(-1).id,attachment:saves.at(-1).payload.attachment,committedAt:expiresAt}});
  }
  assert.equal(body.type,'GetLibrary');
  return json({correlationId:body.id,status:'ok',payload:[{id:'00000000-0000-4000-8000-000000000001',title:'Private mock song',revision:1,updatedAt:expiresAt}]});
 });
 const page=await context.newPage();
 page.setDefaultTimeout(12_000);
 await page.goto(origin+'/#login='+token);
 const panel=page.locator('.cloud-account-panel');
 const main=page.getByRole('navigation',{name:'Workspace sections'});
 const enterLibrary=()=>main.getByRole('button',{name:'Library',exact:true}).click();
 const enterAccount=()=>main.getByRole('button',{name:/^(Account|Sign in)$/}).click();
 await panel.getByRole('button',{name:'Confirm sign-in'}).waitFor();
 assert.equal(new URL(page.url()).hash,'');
 assert.deepEqual(calls,[],'Navigation must not redeem the link');
 await panel.getByRole('button',{name:'Confirm sign-in'}).click();
 await panel.getByRole('button',{name:'Sign out'}).waitFor().catch(async error=>{
  throw new Error('Cloud confirmation failed; observed requests: '+JSON.stringify(calls)+'; status: '+(await panel.getByRole('status').allTextContents()).join(' | '),{cause:error});
 });
 await panel.getByText('Invite someone to Tango Arranger',{exact:true}).waitFor();
 assert.deepEqual(calls,['/api/v1/auth/redeem','/api/v1/messages']);
 await enterLibrary();
 await panel.getByText('Private mock song · revision 1').waitFor();
 assert.deepEqual(calls,['/api/v1/auth/redeem','/api/v1/messages','/api/v1/messages']);
 await enterAccount();
 await panel.getByText('Invite someone to Tango Arranger',{exact:true}).click();
 await panel.getByLabel('Invitee email').fill('independent@example.test');
 await panel.getByRole('button',{name:'Invite user',exact:true}).click();
 await panel.getByText('Invitation processed.',{exact:false}).waitFor();
 await main.getByRole('button',{name:'Home',exact:true}).click();
 await page.getByRole('button',{name:'arrange Farol de papel',exact:true}).click();
 await page.getByRole('navigation',{name:'Main work areas'}).waitFor();
 await page.getByRole('button',{name:'Tango Arranger home',exact:true}).click();
 await enterLibrary();
 const local=page.getByRole('region',{name:'Songs on this device'});
 const search=local.getByRole('searchbox',{name:'Search music'});
 await search.fill('no matching title');
 await local.getByText('No songs match your search.',{exact:false}).waitFor();
 await search.fill('FAROL DE PAPEL');
 const choice=local.getByRole('group',{name:'Saved songs'}).getByRole('button',{name:new RegExp(title,'i')});
 await choice.click();
 assert.equal(await choice.getAttribute('aria-pressed'),'true');
 const detail=local.getByRole('complementary',{name:'Selected song actions'});
 await detail.getByRole('button',{name:'arrange '+title,exact:true}).waitFor();
 await search.fill('no matching title');
 assert.equal(await detail.count(),0,'Filtering out the selected song must hide its commands');
 await search.fill('FAROL DE PAPEL');
 await detail.getByRole('button',{name:'arrange '+title,exact:true}).waitFor();
 assert.equal(await choice.getAttribute('aria-pressed'),'true','Filtering preserves the exact selected identity');
 await local.getByRole('button',{name:'Cards',exact:true}).click();
 assert.equal(await local.locator('.library-song-collection').evaluate(el=>el.classList.contains('layout-cards')),true);
 await local.getByRole('button',{name:'List',exact:true}).click();
 await search.fill('');
 const save=page.getByRole('button',{name:'Save '+title+' to cloud',exact:true});
 await save.waitFor();
 assert.equal(uploads.length,0,'Opening the song must not upload it');
 await save.click();
 const retry=panel.getByRole('button',{name:'Retry cloud copy'});
 await retry.waitFor();
 await panel.getByText('The cloud request could not be completed.',{exact:false}).waitFor();
 await retry.click();
 await panel.getByText('Independent cloud copy saved.',{exact:false}).waitFor();
 await panel.getByText(title+' · revision 1').waitFor();
 assert.equal(uploads.length,2);
 assert.equal(uploads[0].path,uploads[1].path);
 assert.deepEqual(uploads[0].bytes,uploads[1].bytes);
 assert.deepEqual(saves[0],saves[1]);
 const download=page.waitForEvent('download');
 await panel.getByRole('button',{name:'Download cloud copy of '+title}).click();
 const file=await download;
 assert.deepEqual(await readFile(await file.path()),uploads.at(-1).bytes);
 await panel.getByText('Verified cloud copy downloaded.',{exact:false}).waitFor();
 assert.equal(await local.getByRole('group',{name:'Saved songs',exact:true}).getByText(title,{exact:true}).count(),1,'Downloading a cloud copy does not create a local song');
 const browserStorage=await page.evaluate(()=>JSON.stringify({local:Object.entries(localStorage),session:Object.entries(sessionStorage)}));
 assert.equal(browserStorage.includes(bearer),false);
 assert.equal(browserStorage.includes(token),false);
 await panel.getByRole('button',{name:'Open cloud copy of '+title}).click();
 await page.getByRole('navigation',{name:'Main work areas'}).waitFor();
 await page.getByRole('button',{name:'Tango Arranger home',exact:true}).click();
 await enterLibrary();
 assert.equal(await local.getByRole('group',{name:'Saved songs',exact:true}).getByText(title,{exact:true}).count(),2,'Opening a cloud copy creates an independent local song');
 await enterAccount();
 await panel.getByRole('button',{name:'Sign out'}).click();
 await panel.getByText('Signed out.',{exact:true}).waitFor();
 assert.equal(await panel.getByText('Invite someone to Tango Arranger',{exact:true}).count(),0);
 assert.equal(await panel.getByText('Private mock song · revision 1').count(),0);
 await panel.getByRole('textbox',{name:'Email'}).fill('test@example.test');
 await panel.getByRole('button',{name:'Request sign-in link'}).click();
 await panel.getByText('If this email has an invitation, a sign-in link may arrive shortly.').waitFor();
 assert.deepEqual(calls.slice(-2),['/api/v1/auth/logout','/api/v1/auth/request']);
 await page.reload();
 await page.getByRole('button',{name:'Tango Arranger home',exact:true}).click();
 await enterAccount();
 await panel.getByRole('button',{name:'Request sign-in link'}).waitFor();
 assert.equal(await panel.getByRole('button',{name:'Confirm sign-in'}).count(),0);

 // Simulate the app that requested the email without following its link.
 codeEntry=true;
 await panel.getByRole('textbox',{name:'Email',exact:true}).fill('test@example.test');
 await panel.getByRole('button',{name:'Request sign-in link'}).click();
 const codeField=panel.getByRole('textbox',{name:'Sign-in code'});
 await codeField.waitFor();
 assert.equal(await codeField.getAttribute('autocomplete'),'one-time-code');
 await page.reload();
 await codeField.fill('87654321');
 await panel.getByRole('button',{name:'Confirm code',exact:true}).click();
 await panel.getByText('That code didn’t work.',{exact:false}).waitFor();
 await codeField.fill('0123 4567');
 await panel.getByRole('button',{name:'Confirm code',exact:true}).click();
 await panel.getByRole('button',{name:'Sign out'}).waitFor();
 assert.equal(new URL(page.url()).hash,'');
 const codeStorage=await page.evaluate(()=>JSON.stringify({local:Object.entries(localStorage),session:Object.entries(sessionStorage)}));
 for(const secret of [emailCode,device,bearer])assert.ok(!codeStorage.includes(secret));
 await enterLibrary();
 const canonical=page.getByRole('region',{name:'Works & arrangements'});
 await canonical.getByRole('button',{name:'Load music catalogue'}).click();
 const first=canonical.getByRole('button',{name:/Pequeña.*Osmar Maderna/});
 const independent=canonical.getByRole('button',{name:/Pequeña.*Independent example/});
 await first.waitFor();await independent.waitFor();
 await canonical.getByRole('searchbox',{name:'Search works'}).fill('example arranger');
 await independent.waitFor({state:'hidden'});
 await first.click();
 await canonical.getByText('Reduced ensemble',{exact:true}).waitFor();
 await canonical.getByText('Latest revision 3',{exact:true}).waitFor();
 await canonical.getByRole('spinbutton',{name:'Revision',exact:true}).fill('1');
 assert.equal(revisionRequests.length,0);
 await canonical.getByRole('button',{name:'Open local copy'}).click();
 await page.getByRole('navigation',{name:'Main work areas'}).waitFor();
 assert.deepEqual(revisionRequests,[{variantId,revision:1}]);
 assert.equal(uploads.length,2,'Opening an immutable revision never uploads');

 // Author the canonical catalogue without title-based merging or implicit uploads.
 await page.getByRole('button',{name:'Tango Arranger home',exact:true}).click();
 await enterLibrary();
 // Catalogue is retained across mounted Library sections; if the home
 // screen rebuilt it, explicitly load it again.
 if(await canonical.getByRole('button',{name:'Load music catalogue'}).isVisible())await canonical.getByRole('button',{name:'Load music catalogue'}).click();
 await canonical.getByRole('button',{name:'New work',exact:true}).click();
 const editor=canonical.getByRole('region',{name:'Catalogue editor'});
 await editor.getByLabel('Work title').fill('Pequeña');
 await editor.getByLabel('Composer credits (one per line)').fill('Third independent composer');
 await editor.getByRole('button',{name:'Create work',exact:true}).click();
 await canonical.getByRole('button',{name:'Retry catalogue operation'}).waitFor();
 assert.equal(uploads.length,2,'Work metadata never uploads a score');
 await canonical.getByRole('button',{name:'Retry catalogue operation'}).click();
 await canonical.getByText('Third independent composer',{exact:true}).waitFor();
 assert.deepEqual(definitionRequests[0],definitionRequests[1]);
 assert.equal(catalogue.works.length,3,'Same title remains a different work');
 await canonical.getByRole('button',{name:'New arrangement',exact:true}).click();
 await editor.getByLabel('Arrangement name').fill('My ensemble');
 await editor.getByLabel('Arranger credits (one per line)').fill('Synthetic arranger');
 await editor.getByRole('button',{name:'Create arrangement',exact:true}).click();
 await canonical.getByText('My ensemble',{exact:true}).waitFor();
 await canonical.getByRole('button',{name:'New variant',exact:true}).click();
 await editor.getByLabel('Variant name').fill('Original roster');
 await editor.getByRole('button',{name:'Use local score',exact:true}).click();
 await editor.getByRole('button',{name:"Use selected score's part IDs"}).click();
 await editor.getByRole('button',{name:'Create variant',exact:true}).click();
 const created=canonical.locator('.variant-card').filter({hasText:'Original roster'});
 await created.getByText('No saved score',{exact:true}).waitFor();
 assert.equal(uploads.length,2,'Creating a roster definition never uploads');
 await created.getByRole('button',{name:'Commit first score'}).click();
 await editor.getByRole('button',{name:'Use local score',exact:true}).click();
 await editor.getByRole('button',{name:'Commit revision 1',exact:true}).click();
 await canonical.getByRole('button',{name:'Retry catalogue operation'}).waitFor();
 await canonical.getByRole('button',{name:'Retry catalogue operation'}).click();
 await created.getByText('Latest revision 2',{exact:true}).waitFor();
 assert.deepEqual(commitRequests[0],commitRequests[1]);
 assert.deepEqual(uploads[2],uploads[3],'Retry keeps exact attachment path and bytes');
 // Simulate another writer advancing the head after the read.
 staleNextCommit=true;
 await created.getByRole('button',{name:'Commit new revision'}).click();
 await editor.getByRole('button',{name:'Use local score',exact:true}).click();
 await editor.getByRole('button',{name:'Commit revision 3',exact:true}).click();
 await canonical.getByText(/The catalogue changed. No overwrite was made/).waitFor();
 assert.equal(await canonical.getByRole('button',{name:'Retry catalogue operation'}).count(),0);
 await canonical.getByRole('button',{name:'Refresh catalogue'}).click();
 await created.getByText('Latest revision 3',{exact:true}).waitFor();
 assert.equal(commitRequests.length,3,'A stale base is never automatically rebased');

});

test('Seven-day sign-in survives reopening, retries when offline and clears after logout', {timeout:300_000},async t=>{
 const app='https://www.tango-arranger.nl',api='https://api.tango-arranger.nl';
 const token='A'.repeat(64),secret='B'.repeat(64),binding='C'.repeat(64);
 const expiresAt=new Date(Math.floor(Date.now()/1000)*1000+7*86400_000).toISOString();
 const name='__Host-tango-session';
 const env={VITE_BACKEND_ORIGIN:api,VITE_CLOUD_ACCOUNT_ENABLED:'true',VITE_CLOUD_BROWSER_SESSION_ENABLED:'true'};
 const old=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
 Object.assign(process.env,env);
 t.after(()=>{for(const key of Object.keys(env)){if(old[key]===undefined)delete process.env[key];else process.env[key]=old[key];}});
 const outDir=await mkdtemp(join(tmpdir(),'tango-cookie-prod-'));
 t.after(()=>rm(outDir,{recursive:true,force:true}));
 await build({mode:'production',build:{outDir,emptyOutDir:true},logLevel:'error'});
 const server=await preview({mode:'production',build:{outDir},preview:{host:'localhost',port:0,strictPort:true}});
 t.after(()=>new Promise((resolve,reject)=>server.httpServer.close(e=>e?reject(e):resolve())));
 const local='http://localhost:'+server.httpServer.address().port;
 const options=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{};
 const browser=await chromium.launch(options);
 t.after(()=>browser.close());
 let active=false,reachable=true,redeems=0,logoutCount=0,signInEmails=0,device;
 let failNextConfirmation=false,currentBinding=binding;
 let accountReads=0;
 const cors={'access-control-allow-origin':app,'access-control-allow-credentials':'true','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type,x-tango-session'};
 const cookie=value=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict';
 const context=await browser.newContext({serviceWorkers:'block'});
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===app)return route.fulfill({response:await route.fetch({url:local+url.pathname+url.search,maxRedirects:0})});
  if(url.origin!==api)return route.abort();
  if(!reachable)return route.abort();
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  const headers=await request.allHeaders();
  assert.equal(headers.authorization,undefined);
  const json=(body,status=200,extra={})=>route.fulfill({status,headers:{...cors,...extra},contentType:'application/json',body:JSON.stringify(body)});
  if(url.pathname.endsWith('/status'))return json({service:'tango-arranger-backend',protocolVersion:1});
  assert.equal(request.method(),'POST');
  if(url.pathname.endsWith('/request')){
   const body=request.postDataJSON();
   assert.equal(body.email,'player@example.test');
   assert.match(body.device,/^[0-9a-f]{64}$/);
   signInEmails++;device=body.device;
   return json({codeEntry:true},202);
  }
  if(url.pathname.endsWith('/redeem')){
   assert.deepEqual(request.postDataJSON(),device?{device,code:'01234567',browserSession:true}:{token,browserSession:true});
   redeems++;active=true;
   return json({binding,expiresAt},200,{'set-cookie':cookie(secret)+'; Expires='+new Date(expiresAt).toUTCString()});
  }
  const hasCookie=(headers.cookie??'').includes(name+'='+secret);
  if(!active||!hasCookie)return json({},401);
  if(url.pathname.endsWith('/session')){
   if(failNextConfirmation){failNextConfirmation=false;return route.abort('internetdisconnected');}
   return json({binding:currentBinding,expiresAt});
  }
  if(headers['x-tango-session']!==currentBinding)return json({},401);
  if(url.pathname.endsWith('/logout')){
   active=false;logoutCount++;
   return route.fulfill({status:204,headers:{...cors,'set-cookie':cookie('')+'; Max-Age=0'}});
  }
  const body=request.postDataJSON();
  assert.equal(body.type,'GetAccountCapabilities');accountReads++;
  return json({status:'ok',correlationId:body.id,payload:{capabilities:[]}});
 });
 const panel=page=>page.locator('.cloud-account-panel');
 const openAccount=page=>page.getByRole('navigation',{name:'Workspace sections'}).getByRole('button',{name:/^(Account|Sign in)$/}).click();
 let page=await context.newPage();
 await page.goto(app+'/#login='+token);
 await panel(page).getByRole('button',{name:'Confirm sign-in'}).click();
 await panel(page).getByRole('button',{name:'Sign out'}).waitFor();
 const saved=(await context.cookies(api)).find(c=>c.name===name);
 assert.ok(saved?.httpOnly&&saved.secure&&saved.sameSite==='Strict');
 assert.equal(saved.domain,'api.tango-arranger.nl');
 assert.equal(saved.expires,Date.parse(expiresAt)/1000);
 assert.equal(await page.evaluate(()=>JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage),document.cookie])).then(s=>s.includes(secret)),false);
 await page.reload();
 await openAccount(page);
 await panel(page).getByRole('button',{name:'Sign out'}).waitFor();
 await page.close();

 reachable=false;
 page=await context.newPage();
 await page.goto(app+'/');
 await openAccount(page);
 await panel(page).getByRole('button',{name:'Check existing sign-in'}).waitFor();
 reachable=true;
 await panel(page).getByRole('button',{name:'Check existing sign-in'}).click();
 await panel(page).getByRole('button',{name:'Sign out'}).waitFor();
 assert.equal(redeems,1,'Reopening never requests another emailed credential');
 assert.equal((await context.cookies(api)).find(c=>c.name===name)?.expires,saved.expires,'Restoring never extends the original expiry');
 reachable=false;
 await panel(page).getByRole('button',{name:'Sign out'}).click();
 await panel(page).getByText(/Sign-out couldn’t be confirmed/).waitFor();
 assert.equal(await panel(page).getByRole('button',{name:'Sign out'}).count(),1);
 reachable=true;
 await panel(page).getByRole('button',{name:'Sign out'}).click();
 await panel(page).getByText('Signed out.',{exact:true}).waitFor();
 assert.equal((await context.cookies(api)).some(c=>c.name===name),false);
 await page.reload();
 await openAccount(page);
 await panel(page).getByRole('button',{name:'Request sign-in link'}).waitFor();
 assert.equal(logoutCount,1);

 const submitCode=async()=>{
  await panel(page).getByLabel('Email',{exact:true}).fill('player@example.test');
  await panel(page).getByRole('button',{name:'Request sign-in link'}).click();
  await panel(page).getByLabel('Sign-in code').fill('01234567');
  failNextConfirmation=true;
  await panel(page).getByRole('button',{name:'Confirm code'}).click();
  await panel(page).getByText(/sign-in was accepted.*couldn’t confirm/).waitFor();
  assert.equal(await panel(page).getByRole('button',{name:'Confirm code'}).count(),0);
  assert.equal(await panel(page).getByRole('button',{name:'Request sign-in link'}).count(),0);
  assert.equal(await panel(page).getByRole('button',{name:'Sign out'}).count(),0);
 };
 await submitCode();
 assert.equal(redeems,2);
 assert.equal(signInEmails,1);
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await panel(page).getByText(/Signed in on this app/).waitFor();
 assert.equal(redeems,2,'Reconnect checks the issued cookie instead of redeeming the code again');
 assert.equal(signInEmails,1);
 assert.equal((await context.cookies(api)).find(c=>c.name===name)?.expires,saved.expires);
 assert.equal(await page.evaluate(()=>JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]))
  .then(value=>[binding,secret,'01234567'].some(item=>value.includes(item))),false);
 // A different tab has installed a session for another account. The old
 // page must not revoke it or silently acquire its permissions on reconnect.
 currentBinding='D'.repeat(64);
 const staleReads=accountReads;
 await panel(page).getByRole('button',{name:'Sign out'}).click();
 await panel(page).getByText('This session is no longer active in this app.').waitFor();
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 // Observe the asynchronous restore attempt if one was erroneously started.
 await page.waitForTimeout(300);
 assert.equal(await panel(page).getByRole('button',{name:'Sign out'}).count(),0);
 assert.equal(accountReads,staleReads);
 assert.equal(logoutCount,1);
 currentBinding=binding;
 await page.reload();
 await openAccount(page);
 await panel(page).getByRole('button',{name:'Sign out'}).waitFor();
 await panel(page).getByRole('button',{name:'Sign out'}).click();
 await panel(page).getByText('Signed out.',{exact:true}).waitFor();
 await submitCode();
 const previousReads=accountReads;
 currentBinding='D'.repeat(64);
 await panel(page).getByRole('button',{name:'Check existing sign-in'}).click();
 await panel(page).getByText(/This browser did not keep your sign-in/).waitFor();
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 assert.equal(await panel(page).getByRole('button',{name:'Sign out'}).count(),0);
 assert.equal(accountReads,previousReads,'Retry must not access the account for a different binding');
 assert.equal(redeems,3);
 assert.equal(signInEmails,2);
});
