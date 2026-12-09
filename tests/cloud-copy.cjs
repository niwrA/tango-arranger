const assert=require('node:assert/strict');
const {webcrypto,createHash}=require('node:crypto');
const {createDomainLoader}=require('./load-domain.cjs');
const {CloudClient,prepareCloudCopy}=createDomainLoader({globals:{crypto:webcrypto}})('src/cloudClient.ts');
(async()=>{
 const bytes=new Blob(['synthetic portable project bytes'],{type:'application/zip'});
 const operation=await prepareCloudCopy(' Test tango ',bytes);
 assert.ok(Object.isFrozen(operation));
 assert.equal(operation.title,'Test tango');
 assert.equal(operation.sha256,createHash('sha256').update(Buffer.from(await bytes.arrayBuffer())).digest('hex'));
 assert.equal(new Set([operation.commandId,operation.attachmentId,operation.compositionId]).size,3);
 await assert.rejects(prepareCloudCopy('Test',new Blob()),/invalid_snapshot_size/);
 await assert.rejects(prepareCloudCopy('Test',new Blob([new Uint8Array(4*1024*1024+1)])),/invalid_snapshot_size/);
 const session={token:'B'.repeat(64),expiresAt:new Date(Date.now()+3600_000).toISOString()};
 const uploads=[],messages=[];let loseReply=true,wrongReceipt=false;
 const client=new CloudClient('https://backend.example.test',async(url,options)=>{
  assert.equal(url.origin,'https://backend.example.test');
  assert.equal(options.headers.Authorization,'Bearer '+session.token);
  assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
  if(options.method==='PUT'){
   assert.equal(url.pathname,'/api/v1/attachments/'+operation.commandId+'/'+operation.attachmentId);
   assert.equal(options.headers['Content-Type'],'application/octet-stream');
   uploads.push(Buffer.from(await options.body.arrayBuffer()).toString('hex'));
   return new Response(null,{status:204});
  }
  assert.equal(url.pathname,'/api/v1/messages');
  const message=JSON.parse(options.body);messages.push(message);
  assert.deepEqual(message,{id:operation.commandId,type:'SaveComposition',version:1,compositionId:operation.compositionId,expectedRevision:0,payload:{title:operation.title,attachment:{attachmentId:operation.attachmentId,size:bytes.size,sha256:operation.sha256}}});
  if(loseReply){loseReply=false;throw Error('response lost after server commit');}
  return new Response(JSON.stringify({correlationId:message.id,status:'ok',payload:{id:message.compositionId,title:operation.title,revision:wrongReceipt?2:1,updatedAt:session.expiresAt,commandId:message.id,attachment:message.payload.attachment}}),{status:200});
 });
 await assert.rejects(client.saveCopy(session,operation),/network_error/);
 const result=await client.saveCopy(session,operation);
 assert.equal(result.id,operation.compositionId);assert.equal(result.revision,1);
 assert.equal(uploads.length,2);assert.equal(uploads[0],uploads[1]);assert.deepEqual(messages[0],messages[1]);
 wrongReceipt=true;
 await assert.rejects(client.saveCopy(session,operation),/invalid_response/);
 await assert.rejects(client.saveCopy({...session,expiresAt:'2000-01-01'},operation),e=>e.status===401);
 const quota=new CloudClient('https://backend.example.test',async()=>new Response(JSON.stringify({error:'storage_quota_exceeded'}),{status:409}));
 await assert.rejects(quota.saveCopy(session,operation),e=>e.code==='storage_quota_exceeded');
 console.log('Cloud copy: bounded immutable payload, stable retry, correlated receipt and explicit quota handling passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
