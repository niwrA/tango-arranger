// Optional real-backend acceptance: TANGO_DEV_BACKEND_ORIGIN=https://... node --test tests/backend-status-browser.mjs
// Default mode uses a browser-intercepted response and never contacts a cloud service.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createServer} from 'vite';

test('Optional backend status is credential-free, non-blocking and reconnects', {timeout:120_000}, async t=>{
 const live=process.env.TANGO_DEV_BACKEND_ORIGIN?.trim();
 const target=new URL(live || 'https://backend.example.test');
 assert.equal(target.protocol,'https:');
 assert.equal(target.href,target.origin+'/','Specify only a trusted HTTPS backend origin');
 const endpoint=target.origin+'/api/v1/status';
 const previous=process.env.VITE_BACKEND_ORIGIN;
 process.env.VITE_BACKEND_ORIGIN=target.origin;
 t.after(()=>{if(previous===undefined)delete process.env.VITE_BACKEND_ORIGIN;else process.env.VITE_BACKEND_ORIGIN=previous;});
 // The real dev backend allows localhost:5173, not arbitrary preview hosts.
 const server=await createServer({server:{host:'localhost',port:live?5173:0,strictPort:true}});
 t.after(()=>server.close());
 await server.listen();
 const origin='http://localhost:'+server.httpServer.address().port;
 const browser=await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})
 });
 t.after(()=>browser.close());
 const context=await browser.newContext({serviceWorkers:'block'});
 t.after(()=>context.close());
 let calls=0;
 let serviceAvailable=Boolean(live);
 await context.route('**/*',async route=>{
  const request=route.request();
  if(request.url()===endpoint){
   calls++;
   assert.equal(request.method(),'GET');
   const headers=await request.allHeaders();
   assert.equal(headers.authorization,undefined);
   assert.equal(headers.cookie,undefined);
   if(live)return route.continue();
   return route.fulfill({status:serviceAvailable?200:503,contentType:'application/json',headers:{'access-control-allow-origin':origin},body:JSON.stringify({service:'tango-arranger-backend',protocolVersion:1})});
  }
  return request.url().startsWith(origin+'/')?route.continue():route.abort();
 });
 const page=await context.newPage();
 if(!live)await page.clock.install();
 await page.goto(origin);
 const dot=page.locator('.backend-status-dot');
 if(!live){
  await page.locator('.backend-status-dot[data-state="unavailable"]').waitFor();
  assert.equal(calls,1);
  serviceAvailable=true;
  await page.clock.fastForward(10_000);
  await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));});
  await page.clock.fastForward(45_000);
  assert.equal(calls,1,'Early refocus must respect the throttle');
  await page.clock.fastForward(6_000);
  await page.locator('.backend-status-dot[data-state="available"]').waitFor({timeout:5_000});
  assert.equal(calls,2,'One delayed probe recovers without another focus event');
 }
 await page.locator('.backend-status-dot[data-state="available"]').waitFor({timeout:25_000});
 assert.match(await dot.getAttribute('aria-label'),/not signed in or synchronized/);
 assert.ok(calls>=1);
 if(!live){
  await page.clock.fastForward(10_000);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 }
 const beforeReconnect=calls;
 await context.setOffline(true);
 await page.locator('.backend-status-dot[data-state="unavailable"]').waitFor();
 assert.equal(await page.getByRole('button',{name:'Tango Arranger home',exact:true}).isEnabled(),true);
 await context.setOffline(false);
 await page.locator('.backend-status-dot[data-state="available"]').waitFor({timeout:25_000});
 assert.ok(calls>beforeReconnect);
 if(!live){
  await page.clock.fastForward(55_000);
  assert.equal(calls,beforeReconnect+1,'Going online must supersede the delayed probe');
 }
});
