// Isolated browser acceptance. Only mock services, no real email or storage.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import JSZip from 'jszip';
import {chromium} from 'playwright';
import {createServer} from 'vite';

test('Cloud account confirms a scrubbed link explicitly, saves and retries an explicit copy, and signs out', {timeout:120_000},async t=>{
 const target='https://cloud-account.example.test';
 const token='A'.repeat(64),bearer='B'.repeat(64);
 const expiresAt=new Date(Date.now()+3600_000).toISOString();
 const old=process.env.VITE_BACKEND_ORIGIN;
 process.env.VITE_BACKEND_ORIGIN=target;
 t.after(()=>{if(old===undefined)delete process.env.VITE_BACKEND_ORIGIN;else process.env.VITE_BACKEND_ORIGIN=old;});
 const server=await createServer({server:{host:'localhost',port:0,strictPort:true}});
 t.after(()=>server.close());await server.listen();
 const origin='http://localhost:'+server.httpServer.address().port;
 const browser=await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})
 });
 t.after(()=>browser.close());
 const context=await browser.newContext({serviceWorkers:'block'});
 t.after(()=>context.close());
 const calls=[], uploads=[], saves=[];
 const title='Farol de papel';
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
  assert.equal(request.method(),'POST');
  const body=request.postDataJSON();
  if(url.pathname.endsWith('/redeem')){
   assert.equal(headers.authorization,undefined);assert.deepEqual(body,{token});return json({token:bearer,expiresAt});
  }
  if(url.pathname.endsWith('/request')){
   assert.equal(headers.authorization,undefined);assert.equal(body.email,'test@example.test');return json({status:'accepted'},202);
  }
  assert.equal(headers.authorization,'Bearer '+bearer);
  if(url.pathname.endsWith('/logout'))return route.fulfill({status:204,headers:cors});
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
  assert.equal(body.type,'GetLibrary');
  return json({correlationId:body.id,status:'ok',payload:[{id:'00000000-0000-4000-8000-000000000001',title:'Private mock song',revision:1,updatedAt:expiresAt}]});
 });
 const page=await context.newPage();
 page.setDefaultTimeout(12_000);
 await page.goto(origin+'/#login='+token);
 const panel=page.getByRole('region',{name:'Personal cloud library'});
 await panel.getByRole('button',{name:'Confirm sign-in'}).waitFor();
 assert.equal(new URL(page.url()).hash,'');
 assert.deepEqual(calls,[],'Navigation must not redeem the link');
 await panel.getByRole('button',{name:'Confirm sign-in'}).click();
 await panel.getByRole('button',{name:'Refresh cloud library'}).waitFor().catch(async error=>{
  throw new Error('Cloud confirmation failed; observed requests: '+JSON.stringify(calls)+'; status: '+(await panel.getByRole('status').allTextContents()).join(' | '),{cause:error});
 });
 assert.deepEqual(calls,['/api/v1/auth/redeem']);
 await panel.getByRole('button',{name:'Refresh cloud library'}).click();
 await panel.getByText('Private mock song · revision 1').waitFor();
 assert.deepEqual(calls,['/api/v1/auth/redeem','/api/v1/messages']);
 await page.getByRole('button',{name:'arrange Farol de papel',exact:true}).click();
 await page.getByRole('navigation',{name:'Main work areas'}).waitFor();
 await page.getByRole('button',{name:'Tango Arranger home',exact:true}).click();
 const save=panel.getByRole('button',{name:'Save current song as cloud copy'});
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
 assert.equal(await page.locator('#home-songs').getByText(title,{exact:true}).count(),1);
 const browserStorage=await page.evaluate(()=>JSON.stringify({local:Object.entries(localStorage),session:Object.entries(sessionStorage)}));
 assert.equal(browserStorage.includes(bearer),false);
 assert.equal(browserStorage.includes(token),false);
 await panel.getByRole('button',{name:'Sign out'}).click();
 await panel.getByText('Signed out.',{exact:true}).waitFor();
 assert.equal(await panel.getByText('Private mock song · revision 1').count(),0);
 await panel.getByRole('textbox',{name:'Email'}).fill('test@example.test');
 await panel.getByRole('button',{name:'Request sign-in link'}).click();
 await panel.getByText('If this email has an invitation, a sign-in link may arrive shortly.').waitFor();
 assert.deepEqual(calls.slice(-2),['/api/v1/auth/logout','/api/v1/auth/request']);
 await page.reload();
 await page.getByRole('button',{name:'Tango Arranger home',exact:true}).click();
 await panel.getByRole('button',{name:'Request sign-in link'}).waitFor();
 assert.equal(await panel.getByRole('button',{name:'Confirm sign-in'}).count(),0);
});
