const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createDomainLoader}=require('./load-domain.cjs');
const {backendStatusUrl,probeBackend}=createDomainLoader()('src/backendAvailability.ts');
(async()=>{
  for(const invalid of [undefined,'','not a url','http://example.com','https://user:pass@example.com','https://example.com/x','https://example.com/?token=secret','https://example.com/#fragment'])assert.equal(backendStatusUrl(invalid),null);
  const url=backendStatusUrl('https://api.example.com/');
  assert.equal(url.href,'https://api.example.com/api/v1/status');
  assert.equal(backendStatusUrl('http://localhost:7071').href,'http://localhost:7071/api/v1/status');
  const controller=new AbortController();
  let called=0;
  assert.equal(await probeBackend(url,controller.signal,async(input,opts)=>{
    called++;
    assert.equal(input.href,url.href);
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.referrerPolicy,'no-referrer');
    assert.equal(opts.cache,'no-store');
    assert.equal(opts.signal,controller.signal);
    assert.equal(opts.headers,undefined);
    return {ok:true,json:async()=>({service:'tango-arranger-backend',protocolVersion:1})};
  }),true);
  assert.equal(called,1);
  for(const value of [null,{},'ok',{service:'other',protocolVersion:1},{service:'tango-arranger-backend',protocolVersion:2}]){
    assert.equal(await probeBackend(url,controller.signal,async()=>({ok:true,json:async()=>value})),false);
  }
  assert.equal(await probeBackend(url,controller.signal,async()=>({ok:false})),false);
  assert.equal(await probeBackend(url,controller.signal,async()=>{throw Error('offline');}),false);
  controller.abort();
  assert.equal(await probeBackend(url,controller.signal,async()=>({ok:true,json:async()=>({service:'tango-arranger-backend',protocolVersion:1})})),false);
  const component=fs.readFileSync('src/BackendStatusDot.vue','utf8');
  assert.match(component,/status!=='unconfigured'/);
  assert.match(component,/5_000/);
  assert.match(component,/onBeforeUnmount/);
  const app=fs.readFileSync('src/App.vue','utf8');
  assert.match(app,/<BackendStatusDot\s*\/>/);
  console.log('Optional backend discovery validates origin and protocol, sends no credentials and fails safely.');
})().catch(error=>{console.error(error);process.exitCode=1;});
