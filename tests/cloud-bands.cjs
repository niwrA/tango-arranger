const assert=require('node:assert/strict');
const {webcrypto,createHash}=require('node:crypto');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader({globals:{crypto:webcrypto}});
const {CloudClient}=load('src/cloudClient.ts');
const {parseLibrary,parseBands,parseMembers,parseInvitations,bandCommand}=load('src/cloudBands.ts');
const bandId='00000000-0000-4000-8000-000000000001',songId='00000000-0000-4000-8000-000000000002',other='00000000-0000-4000-8000-000000000003';
const date=new Date(Date.now()+3600_000).toISOString();
const bytes=Buffer.from('test portable project');
const sha256=createHash('sha256').update(bytes).digest('hex');
const band={id:bandId,name:'Orchestra',role:'admin',musicalRole:'Violin'};
const song={id:songId,bandId,title:'Tango',publishedAt:date,attachment:{attachmentId:other,size:bytes.length,sha256}};
const library={band,songs:[song],setlists:[{id:other,bandId,name:'Rehearsal',revision:1,songIds:[songId,songId]}]};
(async()=>{
 assert.deepEqual(parseLibrary(library,bandId),library);
 const rich={...library.setlists[0],songIds:[songId],entries:[
  {id:other,title:'Reference only',kind:'piece',publicationId:null,references:[
   {url:'https://www.youtube.com/watch?v=example',label:'Original'},
   {url:'https://open.spotify.com/track/example',label:null},
   {url:'https://music.apple.com/album/example',label:null}
  ],notes:'Listen to the phrasing',rhythm:'vals',bpm:180,countInBy:'Piano',countInMeasures:2,upbeatBeats:0.5,breakMinutes:null},
  {id:songId,title:'Tango',kind:'piece',publicationId:songId,references:[],notes:null,rhythm:'tango',bpm:120,countInBy:null,countInMeasures:0,upbeatBeats:0,breakMinutes:null},
  {id:bandId,title:'Break',kind:'intermission',publicationId:null,references:[],notes:null,rhythm:null,bpm:null,countInBy:null,countInMeasures:null,upbeatBeats:null,breakMinutes:15}
 ]};
 assert.deepEqual(parseLibrary({...library,setlists:[rich]},bandId).setlists,[rich]);
 assert.throws(()=>parseLibrary({...library,setlists:[{...rich,songIds:[]}]},bandId),/invalid_response/);
 assert.throws(()=>parseLibrary({...library,setlists:[{...rich,entries:[rich.entries[0],rich.entries[0]],songIds:[]}]},bandId),/invalid_response/);
 for(const url of ['javascript:alert(1)','http://example.test','https://user:pass@example.test','https://example.test/a b']){
  assert.throws(()=>parseLibrary({...library,setlists:[{...rich,entries:[{...rich.entries[0],references:[{url,label:null}]},rich.entries[1],rich.entries[2]]}]},bandId),/invalid_response/);
 }
 for(const changed of [{bpm:0},{countInMeasures:-1},{upbeatBeats:12},{breakMinutes:10},{rhythm:'unknown'}]){
  assert.throws(()=>parseLibrary({...library,setlists:[{...rich,entries:[{...rich.entries[0],...changed},rich.entries[1],rich.entries[2]]}]},bandId),/invalid_response/);
 }
 assert.throws(()=>parseLibrary(library,other),/invalid_response/);
 assert.throws(()=>parseLibrary({...library,songs:[{...song,bandId:other}]},bandId),/invalid_response/);
 assert.throws(()=>parseLibrary({...library,songs:[{...song,attachment:{...song.attachment,size:4*1024*1024+1}}]},bandId),/invalid_response/);
 assert.throws(()=>parseBands([{...band,role:'owner'}]),/invalid_response/);
 assert.throws(()=>parseMembers([{userId:other,enabled:'false',role:'member'}]),/invalid_response/);
 assert.throws(()=>parseInvitations([{bandId,bandName:'Orchestra',role:'member',expiresAt:'invalid'}]),/invalid_response/);
 const input={bandId,songIds:[songId]};
 const command=bandCommand('SaveBandSetlist',input,0);
 input.songIds.push(other);
 assert.deepEqual(command.payload.songIds,[songId]);
 assert.ok(Object.isFrozen(command));
 const {parseMusicCatalogue,selectWorkDetails,searchWorks,parseVariantSnapshot}=load('src/domain/musicCatalogue.ts');
 const workId='00000000-0000-4000-8000-000000000011',work2='00000000-0000-4000-8000-000000000012',arr='00000000-0000-4000-8000-000000000013',variant='00000000-0000-4000-8000-000000000014';
 const work={id:workId,title:'Pequeña',genre:'vals',composerCredits:['Osmar Maderna'],lyricistCredits:[]};
 const rawCatalogue={works:[work,{...work,id:work2}],arrangements:[{id:arr,workId,name:'Quartet',arrangerCredits:['Example arranger']}],variants:[{variant:{id:variant,arrangementId:arr,name:'Small ensemble',partIds:['Piano','Violin I'],derivedFrom:null},revision:3}]};
 const catalogue=parseMusicCatalogue(rawCatalogue);
 assert.equal(searchWorks(catalogue,'PEQUENA').length,2);
 assert.deepEqual(searchWorks(catalogue,'example arranger').map(w=>w.id),[workId]);
 assert.equal(selectWorkDetails(catalogue,work2).arrangements.length,0);
 assert.equal(selectWorkDetails(catalogue,workId).arrangements[0].variants[0].revision,3);
 assert.throws(()=>parseMusicCatalogue({...rawCatalogue,works:[work,work]}),/invalid_catalogue_response/);
 assert.throws(()=>parseMusicCatalogue({...rawCatalogue,arrangements:[]}),/invalid_catalogue_response/);
 assert.throws(()=>parseMusicCatalogue({...rawCatalogue,variants:[{...rawCatalogue.variants[0],variant:{...rawCatalogue.variants[0].variant,partIds:['Piano','Piano']}}]}),/invalid_catalogue_response/);
 const snapshot={variantId:variant,revision:1,commandId:bandId,attachment:{attachmentId:other,size:bytes.length,sha256},committedAt:date};
 assert.throws(()=>parseVariantSnapshot({...snapshot,revision:3},{variantId:variant,revision:1}),/invalid_catalogue_response/);
 const session={token:'B'.repeat(64),expiresAt:date};
 const requests=[];let corrupt=false,wrongCorrelation=false;
 const client=new CloudClient('https://backend.example.test',async(url,options)=>{
  assert.equal(url.origin,'https://backend.example.test');
  assert.equal(options.headers.Authorization,'Bearer '+session.token);
  assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.referrerPolicy,'no-referrer');
  requests.push(url.pathname);
  if(options.method==='GET'){
   assert.equal(url.pathname,'/api/v1/bands/'+bandId+'/songs/'+songId+'/snapshot');
   return new Response(corrupt?Buffer.alloc(bytes.length):bytes);
  }
  assert.equal(url.pathname,'/api/v1/messages');
  const message=JSON.parse(options.body);
  assert.deepEqual(message,{...command,version:1});
  return new Response(JSON.stringify({correlationId:wrongCorrelation?other:message.id,status:'ok',payload:library.setlists[0]}));
 });
 assert.deepEqual(await client.bandCommand(session,command),library.setlists[0]);
 wrongCorrelation=true;
 await assert.rejects(client.bandCommand(session,command),/invalid_response/);
 const request={bandId,songId,size:bytes.length,sha256};
 const blob=await client.downloadBandSong(session,request);
 assert.deepEqual(Buffer.from(await blob.arrayBuffer()),bytes);
 corrupt=true;
 await assert.rejects(client.downloadBandSong(session,request),/attachment_mismatch/);
 await assert.rejects(client.downloadBandSong(session,{...request,bandId:'../wrong'}),/invalid_operation/);
 await assert.rejects(client.downloadBandSong(session,{...request,size:bytes.length-1}),/invalid_snapshot_size/);
 assert.equal(requests.length,5);
 let wrongRevision=false,corruptRevision=false,gets=0;
 const catalogueClient=new CloudClient('https://backend.example.test',async(url,options)=>{
  assert.equal(options.headers.Authorization,'Bearer '+session.token);
  if(options.method==='GET'){
   gets++;
   assert.equal(url.pathname,'/api/v1/variants/'+variant+'/revisions/1/snapshot');
   return new Response(corruptRevision?Buffer.alloc(bytes.length):bytes);
  }
  const msg=JSON.parse(options.body);
  if(msg.type==='GetMusicCatalogue')return new Response(JSON.stringify({correlationId:msg.id,status:'ok',payload:rawCatalogue}));
  assert.equal(msg.type,'GetVariantRevision');assert.deepEqual(msg.payload,{variantId:variant,revision:1});
  return new Response(JSON.stringify({correlationId:msg.id,status:'ok',payload:{...snapshot,revision:wrongRevision?3:1}}));
 });
 assert.deepEqual(await catalogueClient.musicCatalogue(session),catalogue);
 const exact={variantId:variant,revision:1};
 assert.deepEqual(Buffer.from(await (await catalogueClient.downloadVariantRevision(session,exact)).arrayBuffer()),bytes);
 wrongRevision=true;
 await assert.rejects(catalogueClient.downloadVariantRevision(session,exact),/invalid_catalogue_response/);
 assert.equal(gets,1);
 wrongRevision=false;corruptRevision=true;
 await assert.rejects(catalogueClient.downloadVariantRevision(session,exact),/attachment_mismatch/);
 console.log('Band protocol validation, stable commands and authenticated hash-verified downloads passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
