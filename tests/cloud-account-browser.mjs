// Isolated browser acceptance. Only mock services, no real email or storage.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createServer} from 'vite';

test('Cloud account confirms a scrubbed link explicitly, lists private songs and signs out', {timeout:120_000},async t=>{
 const target='https://cloud-account.example.test';
 const token='A'.repeat(64),bearer='B'.repeat(64);
 const expiresAt=new Date(Date.now()+3600_000).toISOString();
 const old=process.env.VITE_BACKEND_ORIGIN;
 process.env.VITE_BACKEND_ORIGIN=target;
 t.after(()=>{if(old===undefined)delete process.env.VITE_BACKEND_ORIGIN;else process.env.VITE_BACKEND_ORIGIN=old;});
 const server=await createServer({server:{host:'localhost',port:0,strictPort:true}});
 t.after(()=>server.close());await server.listen();
 const origin='http://localhost:'+server.httpServer.address().port;
 const browser=await chromium.launch();
 t.after(()=>browser.close());
 const context=await browser.newContext({serviceWorkers:'block'});
 t.after(()=>context.close());
 const calls=[];
 const cors={'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type,authorization'};
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===origin)return route.continue();
  if(url.origin!==target)return route.abort();
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  const headers=await request.allHeaders();
  assert.equal(headers.cookie,undefined);assert.equal(url.search,'');assert.equal(url.hash,'');
  const json=(body,status=200)=>route.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(body)});
  if(url.pathname==='/api/v1/status')return json({service:'tango-arranger-backend',protocolVersion:1});
  assert.equal(request.method(),'POST');
  const body=request.postDataJSON();
  calls.push(url.pathname);
  if(url.pathname.endsWith('/redeem')){
   assert.equal(headers.authorization,undefined);assert.deepEqual(body,{token});return json({token:bearer,expiresAt});
  }
  if(url.pathname.endsWith('/request')){
   assert.equal(headers.authorization,undefined);assert.equal(body.email,'test@example.test');return json({status:'accepted'},202);
  }
  assert.equal(headers.authorization,'Bearer '+bearer);
  if(url.pathname.endsWith('/logout'))return route.fulfill({status:204,headers:cors});
  assert.equal(body.type,'GetLibrary');
  return json({correlationId:body.id,status:'ok',payload:[{id:'00000000-0000-4000-8000-000000000001',title:'Private mock song',revision:1,updatedAt:expiresAt}]});
 });
 const page=await context.newPage();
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
 const browserStorage=await page.evaluate(()=>JSON.stringify({local:Object.entries(localStorage),session:Object.entries(sessionStorage)}));
 assert.equal(browserStorage.includes(bearer),false);
 assert.equal(browserStorage.includes(token),false);
 await panel.getByRole('button',{name:'Sign out'}).click();
 await panel.getByText('Signed out.',{exact:true}).waitFor();
 assert.equal(await panel.getByText('Private mock song · revision 1').count(),0);
 await panel.getByRole('textbox',{name:'Email'}).fill('test@example.test');
 await panel.getByRole('button',{name:'Request sign-in link'}).click();
 await panel.getByText('If this email has an invitation, a sign-in link may arrive shortly.').waitFor();
 assert.deepEqual(calls,['/api/v1/auth/redeem','/api/v1/messages','/api/v1/auth/logout','/api/v1/auth/request']);
 await page.reload();
 await panel.getByRole('button',{name:'Request sign-in link'}).waitFor();
 assert.equal(await panel.getByRole('button',{name:'Confirm sign-in'}).count(),0);
});
