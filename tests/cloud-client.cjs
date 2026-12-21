const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const {createDomainLoader}=require('./load-domain.cjs');
const loadDomain=createDomainLoader({globals:{crypto:webcrypto}});
const {CloudClient,CloudError,consumeLoginFragment,prepareVariantCommit}=loadDomain('src/cloudClient.ts');
const {matchesVariantParts,parseMusicalVariant}=loadDomain('src/domain/musicCatalogue.ts');
const {bandCommand,parsePublicationReceipt,parseSong,songSearchText}=loadDomain('src/cloudBands.ts');
const token='A'.repeat(64),sessionToken='B'.repeat(64),expiresAt=new Date(Date.now()+3600_000).toISOString();
(async()=>{
 let replaced=[];
 const history={state:{safe:true},replaceState(...args){replaced.push(args);}};
 assert.equal(consumeLoginFragment({hash:'#login='+token,pathname:'/app',search:'?x=1'},history),token);
 assert.deepEqual(replaced,[[{safe:true},'','/app?x=1']]);
 assert.equal(consumeLoginFragment({hash:'#login=bad',pathname:'/',search:''},history),null);
 assert.equal(replaced.length,2);
 assert.equal(consumeLoginFragment({hash:'#other',pathname:'/',search:''},history),null);
 assert.equal(replaced.length,2);
 assert.equal(consumeLoginFragment({hash:'#login='+token,pathname:'/',search:''},{state:null,replaceState(){throw Error('blocked');}}),null);
 for(const origin of ['http://example.test','https://user@example.test','https://example.test/path','https://example.test/?x=1'])assert.throws(()=>new CloudClient(origin),/invalid_origin/);
 const calls=[];
 const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
 const client=new CloudClient('https://backend.example.test',async(url,options)=>{
  const path=url.pathname;
  assert.equal(url.origin,'https://backend.example.test');
  assert.equal(url.search,'');assert.equal(url.hash,'');
  assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');
  assert.equal(options.redirect,'error');assert.equal(options.referrerPolicy,'no-referrer');
  const body=JSON.parse(options.body);calls.push({path,body});
  if(path.endsWith('/request')){
   assert.equal(options.headers.Authorization,undefined);assert.equal(body.email,'test@example.test');return reply({status:'accepted'},202);
  }
  if(path.endsWith('/redeem')){
   assert.equal(options.headers.Authorization,undefined);assert.equal(body.token,token);return reply({token:sessionToken,expiresAt});
  }
  assert.equal(options.headers.Authorization,'Bearer '+sessionToken);
  if(path.endsWith('/logout'))return new Response(null,{status:204});
  assert.equal(body.type,'GetLibrary');assert.equal(body.version,1);assert.deepEqual(body.payload,{});
  return reply({correlationId:body.id,status:'ok',payload:[{id:'00000000-0000-4000-8000-000000000001',title:'Private song',revision:1,updatedAt:expiresAt,ownerId:'ignored'}]});
 });
 await client.requestLink(' test@example.test ');
 const session=await client.redeem(token);
 assert.deepEqual(session,{token:sessionToken,expiresAt});
 assert.deepEqual(await client.library(session),[{id:'00000000-0000-4000-8000-000000000001',title:'Private song',revision:1,updatedAt:expiresAt}]);
 await client.logout(session);
 assert.equal(calls.length,4);
 await assert.rejects(client.redeem('bad'),/invalid_link/);
 await assert.rejects(client.library({token:sessionToken,expiresAt:'2000-01-01'}),e=>e.status===401);
 assert.equal(calls.length,4);
 for(const status of [401,429,503]){
  const failed=new CloudClient('https://backend.example.test',async()=>reply({secret:'must not surface'},status));
  await assert.rejects(failed.redeem(token),e=>e instanceof CloudError&&e.status===status&&!e.message.includes('secret'));
 }
 const selected={id:'00000000-0000-4000-8000-000000000001',title:'Private song',revision:1,updatedAt:expiresAt};
 const bytes=Buffer.from('portable snapshot bytes');
 const sha256=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
 let revision=1,downloadedBytes=bytes,downloads=0;
 const retrieve=new CloudClient('https://backend.example.test',async(url,options)=>{
  assert.equal(options.headers.Authorization,'Bearer '+sessionToken);
  assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
  if(options.method==='POST'){
   assert.equal(url.pathname,'/api/v1/messages');
   const body=JSON.parse(options.body);
   assert.equal(body.type,'GetComposition');assert.equal(body.compositionId,selected.id);
   return reply({correlationId:body.id,status:'ok',payload:{...selected,revision,attachment:{size:bytes.length,sha256}}});
  }
  assert.equal(url.pathname,'/api/v1/compositions/'+selected.id+'/snapshot');
  downloads++;
  return new Response(downloadedBytes,{status:200});
 });
 assert.deepEqual(Buffer.from(await (await retrieve.downloadComposition(session,selected)).arrayBuffer()),bytes);
 revision=2;
 await assert.rejects(retrieve.downloadComposition(session,selected),e=>e.status===409);
 assert.equal(downloads,1);
 revision=1;downloadedBytes=Buffer.alloc(bytes.length);
 await assert.rejects(retrieve.downloadComposition(session,selected),/attachment_mismatch/);
 downloadedBytes=Buffer.alloc(bytes.length+1);
 await assert.rejects(retrieve.downloadComposition(session,selected),/invalid_snapshot_size/);
 const malformed=new CloudClient('https://backend.example.test',async()=>reply({token:'bad',expiresAt}));
 await assert.rejects(malformed.redeem(token),/invalid_response/);
 // Test the durable transport with a synthetic browser cookie jar. Nothing
 // accessible to application code carries the opaque credential.
 const binding='C'.repeat(64),nextBinding='D'.repeat(64);
 const expected={binding,expiresAt};
 let cookie=null,networkAvailable=true;
 const cookieFetch=async(url,options)=>{
  assert.equal(options.credentials,'include');
  assert.equal(options.headers.Authorization,undefined);
  assert.equal(options.cache,'no-store');
  if(!networkAvailable)throw new TypeError('offline');
  const body=JSON.parse(options.body);
  if(url.pathname.endsWith('/redeem')){
   assert.deepEqual(body,{device:token,code:'01234567',browserSession:true});
   cookie=binding;
   return reply(expected);
  }
  if(url.pathname.endsWith('/session')){
   assert.equal(options.headers['X-Tango-Session'],undefined);
   return cookie?reply({binding:cookie,expiresAt}):reply({},401);
  }
  if(options.headers['X-Tango-Session']!==cookie)return reply({},401);
  if(url.pathname.endsWith('/logout')){cookie=null;return new Response(null,{status:204});}
  return reply({correlationId:body.id,status:'ok',payload:[]});
 };
 const makeBrowser=()=>new CloudClient('https://api.tango-arranger.nl',cookieFetch,true);
 assert.equal(await makeBrowser().restoreSession(),null);
 const issued=await makeBrowser().redeemCode(token,'01234567');
 const signed=await makeBrowser().confirmBrowserSession(issued);
 assert.deepEqual(signed,expected);
 assert.equal(signed.token,undefined);
 const reopened=makeBrowser();
 networkAvailable=false;
 await assert.rejects(reopened.restoreSession(),/network_error/);
 networkAvailable=true;
 assert.deepEqual(await reopened.restoreSession(),expected);
 assert.deepEqual(await reopened.library(signed),[]);
 cookie=nextBinding;
 await assert.rejects(reopened.library(signed),e=>e.status===401);
 await assert.rejects(reopened.logout(signed),e=>e.status===401);
 const newer=await reopened.restoreSession();
 assert.equal(newer.binding,nextBinding);
 await reopened.logout(newer);
 assert.equal(await makeBrowser().restoreSession(),null);
 await assert.rejects(makeBrowser().library({binding,expiresAt:'2000-01-01'}),e=>e.status===401);
 const noCookie=new CloudClient('https://api.tango-arranger.nl',async(url)=>url.pathname.endsWith('/redeem')?reply(expected):reply({},401),true);
 await assert.rejects(noCookie.confirmBrowserSession(await noCookie.redeem(token)),/browser_session_not_retained/);
 const wrongAccount=new CloudClient('https://api.tango-arranger.nl',async()=>reply({binding:nextBinding,expiresAt}),true);
 await assert.rejects(wrongAccount.confirmBrowserSession(issued),/browser_session_not_retained/);
 const extended=new CloudClient('https://api.tango-arranger.nl',async()=>reply({binding,expiresAt:new Date(Date.parse(expiresAt)+1000).toISOString()}),true);
 await assert.rejects(extended.confirmBrowserSession(issued),/browser_session_not_retained/);
 const leakedToken=new CloudClient('https://api.tango-arranger.nl',async()=>reply({...expected,token:sessionToken}),true);
 await assert.rejects(leakedToken.restoreSession(),/invalid_response/);
 // Catalogue authoring: explicit new identity, exact receipt and immutable retries.
 const uid=()=>webcrypto.randomUUID();
 const workId=uid(),arrangementId=uid(),variantId=uid();
 const createWork={id:uid(),type:'CreateMusicalWork',payload:{id:workId,title:'Synthetic tango',composerCredits:['Composer'],lyricistCredits:[],genre:'tango'}};
 const createArrangement={id:uid(),type:'CreateMusicalArrangement',payload:{id:arrangementId,workId,name:'Quartet',arrangerCredits:['Arranger']}};
 const createVariant={id:uid(),type:'CreateMusicalVariant',payload:{id:variantId,arrangementId,name:'Duo',partIds:['Piano','Violin I'],derivedFrom:null}};
 assert.equal(matchesVariantParts(['Piano','Violin I'],['Violin I','Piano']),true);
 assert.equal(matchesVariantParts(['Piano','Violin I'],['Piano','Violin II']),false);
 assert.equal(matchesVariantParts(['Piano','Piano'],['Piano','Piano']),false);
 assert.throws(()=>parseMusicalVariant({...createVariant.payload,partIds:['Piano','Piano']}),/invalid_catalogue_response/);
 const op=await prepareVariantCommit(variantId,0,new Blob([bytes]));
 const staged=[],commands=[];let incorrectDefinition=false,loseCommit=true,wrongReceipt=false,conflict=false;
 const author=new CloudClient('https://backend.example.test',async(url,options)=>{
  assert.equal(options.headers.Authorization,'Bearer '+sessionToken);assert.equal(options.credentials,'omit');
  if(options.method==='PUT'){
   staged.push({path:url.pathname,bytes:Buffer.from(await options.body.arrayBuffer())});
   return new Response(null,{status:204});
  }
  const body=JSON.parse(options.body);commands.push(body);
  if(body.type.startsWith('Create'))return reply({correlationId:body.id,status:'ok',payload:incorrectDefinition?{...body.payload,id:uid()}:body.payload});
  assert.equal(body.type,'CommitVariantRevision');
  assert.equal(body.expectedRevision,0);
  assert.deepEqual(body.payload,{variantId,attachment:{attachmentId:op.attachmentId,size:bytes.length,sha256}});
  if(conflict)return reply({error:'revision_conflict'},409);
  if(loseCommit){loseCommit=false;throw new TypeError('lost acknowledgement');}
  return reply({correlationId:body.id,status:'ok',payload:{variantId,revision:1,commandId:wrongReceipt?uid():body.id,attachment:body.payload.attachment,committedAt:expiresAt}});
 });
 for(const cmd of [createWork,createArrangement,createVariant])assert.deepEqual(await author.createCatalogueDefinition(session,cmd),cmd.payload);
 incorrectDefinition=true;
 await assert.rejects(author.createCatalogueDefinition(session,createWork),/invalid_catalogue_response/);
 await assert.rejects(author.commitVariantRevision(session,op),/network_error/);
 const receipt=await author.commitVariantRevision(session,op);
 assert.equal(receipt.variantId,variantId);assert.equal(receipt.revision,1);
 assert.deepEqual(commands.at(-1),commands.at(-2),'Lost acknowledgement retries the same immutable command');
 assert.deepEqual(staged[0],staged[1],'Retry stages identical bytes at the same path');
 wrongReceipt=true;
 await assert.rejects(author.commitVariantRevision(session,op),/invalid_response/);
 conflict=true;
 await assert.rejects(author.commitVariantRevision(session,op),error=>error.status===409&&error.code==='revision_conflict');
 assert.equal(staged[0].path,'/api/v1/attachments/'+op.commandId+'/'+op.attachmentId);
 // A canonical publication is a distinct command and never uploads private bytes.
 const bandId=uid(),songId=uid();
 const publication=bandCommand('PublishVariantRevision',{bandId,songId,variantId,revision:1});
 const lineage={workId,arrangementId,variantId,revision:1,arrangementName:'Quartet',variantName:'Duo',partIds:['Piano','Violin I'],composerCredits:['Composer'],arrangerCredits:['Arranger']};
 const published={id:songId,bandId,title:'Synthetic tango',publishedAt:expiresAt,publishedBy:uid(),commandId:publication.id,attachment:{attachmentId:uid(),size:bytes.length,sha256},canonicalSource:lineage};
 let sent=0;
 const share=new CloudClient('https://backend.example.test',async(url,options)=>{
  assert.equal(url.pathname,'/api/v1/messages');assert.equal(options.method,'POST');
  assert.equal(options.headers.Authorization,'Bearer '+sessionToken);
  assert.deepEqual(JSON.parse(options.body),{...publication,version:1});sent++;
  return reply({status:'ok',correlationId:publication.id,payload:published});
 });
 const accepted=parsePublicationReceipt(await share.bandCommand(session,publication),publication);
 assert.equal(sent,1);
 assert.deepEqual(accepted.canonicalSource,lineage);
 assert.match(songSearchText(accepted),/Quartet.*Duo.*r1.*Arranger/);
 assert.equal(parseSong({...published,canonicalSource:null}).canonicalSource,undefined);
 for(const wrong of [
  {...published,id:uid()},
  {...published,bandId:uid()},
  {...published,commandId:uid()},
  {...published,canonicalSource:{...lineage,revision:2}},
  {...published,canonicalSource:{...lineage,variantId:uid()}},
  {...published,canonicalSource:{...lineage,partIds:['Piano','Piano']}},
  {...published,canonicalSource:null}
 ])assert.throws(()=>parsePublicationReceipt(wrong,publication),/invalid_response/);
 console.log('Cloud client: session expiry, catalogue identity, immutable retries and exact publication receipts passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
