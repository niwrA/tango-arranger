const assert=require('node:assert/strict');
const fs=require('node:fs');
const {webcrypto,createHash}=require('node:crypto');
const JSZip=require('jszip');
const {createDomainLoader}=require('./load-domain.cjs');
const {DOMParser}=require('@xmldom/xmldom');
const {importOfflineSetlist,parseOfflineManifest,decodeOfflineProject,offlineRunningOrder}=createDomainLoader({globals:{crypto:webcrypto,DOMParser}})('src/offlineSetlists.ts');
const first='00000000-0000-4000-8000-000000000001',second='00000000-0000-4000-8000-000000000002';
const bytes=fs.readFileSync('src/presets/mariposita.tango.zip');
const song={id:first,title:'Mariposita',file:'mariposita.tango.zip',sha256:createHash('sha256').update(bytes).digest('hex')};
const manifest={version:1,bandId:second,setlistId:first,name:'Rehearsal',revision:2,songs:[song,song]};
async function archive(m=manifest,b=bytes,extra=false){
 const zip=new JSZip();
 zip.file('setlist.json',JSON.stringify(m));
 if(m.songs.length)zip.file(song.file,b);
 if(extra)zip.file('unexpected.txt','not part of the setlist');
 return new Blob([await zip.generateAsync({type:'nodebuffer',compression:'STORE'})]);
}
(async()=>{
 assert.deepEqual(parseOfflineManifest(manifest),manifest);
 assert.throws(()=>parseOfflineManifest({...manifest,songs:[{...song,file:'../mariposita.tango.zip'}]}),/filename/);
 assert.throws(()=>parseOfflineManifest({...manifest,songs:[song,{...song,sha256:'0'.repeat(64)}]}),/Conflicting/);
 assert.throws(()=>parseOfflineManifest({...manifest,songs:[song,{...song,id:second}]}),/same file/);
 const file=await archive();
 const parsed=await importOfflineSetlist(file);
 assert.deepEqual(parsed.manifest,manifest);
 assert.equal(Object.keys(parsed.snapshots).length,1);
 assert.equal(parsed.id,(await importOfflineSetlist(file)).id);
 const project=await decodeOfflineProject(parsed.snapshots[first]);
 assert.equal(project.bars.length,80);
 project.title='Local edit';
 assert.notEqual((await decodeOfflineProject(parsed.snapshots[first])).title,'Local edit');
 assert.notEqual(parsed.id,(await importOfflineSetlist(await archive({...manifest,revision:3}))).id);
 await assert.rejects(importOfflineSetlist(await archive(manifest,Buffer.from('corrupt'))),/checksum/);
 await assert.rejects(importOfflineSetlist(await archive(manifest,bytes,true)),/Unexpected/);
 const tooLarge=new Uint8Array(4*1024*1024+1);
 const bad={...song,sha256:createHash('sha256').update(tooLarge).digest('hex')};
 await assert.rejects(importOfflineSetlist(await archive({...manifest,songs:[bad]},tooLarge)),/permitted size/);
 const entry=(id,title,kind='piece',publicationId=null,metadata={})=>({id,title,kind,publicationId,references:[],notes:null,rhythm:null,bpm:null,countInBy:null,countInMeasures:null,upbeatBeats:null,breakMinutes:null,...metadata});
 const occurrence=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const entries=[
  entry(occurrence(1),'First score','piece',first,{rhythm:'tango',bpm:124,countInMeasures:0,upbeatBeats:0.5,countInBy:'Piano'}),
  entry(occurrence(2),'Scoreless vals','piece',null,{rhythm:'vals',bpm:180,references:[{url:'https://example.test/recording',label:'Reference'}],notes:'Follow singer'}),
  entry(occurrence(3),'Interval','intermission',null,{breakMinutes:15}),
  entry(occurrence(4),'Thank musicians','announcement'),
  entry(occurrence(5),'Encore','piece',first,{rhythm:'tango',bpm:110,countInMeasures:2})
 ];
 const mixed={...manifest,version:2,entries};
 assert.deepEqual(parseOfflineManifest(mixed),mixed);
 const importedMixed=await importOfflineSetlist(await archive(mixed));
 assert.deepEqual(importedMixed.manifest,mixed);
 assert.deepEqual(offlineRunningOrder(importedMixed.manifest).map(row=>[row.key,row.title,row.publicationId]),[
  [occurrence(1),'First score',first],[occurrence(2),'Scoreless vals',null],[occurrence(3),'Interval',null],[occurrence(4),'Thank musicians',null],[occurrence(5),'Encore',first]
 ]);
 assert.equal(Object.keys(importedMixed.snapshots).length,1,'Repeated score is stored once');
 assert.equal(importedMixed.id,(await importOfflineSetlist(await archive(mixed))).id);
 const different={...mixed,entries:entries.map((item,index)=>index===1?{...item,notes:'New note'}:item)};
 assert.notEqual(importedMixed.id,(await importOfflineSetlist(await archive(different))).id,'Metadata changes create independent archive identity');
 assert.throws(()=>parseOfflineManifest({...mixed,entries:[entries[0],entries[0]]}),/Duplicate programme occurrence/);
 assert.throws(()=>parseOfflineManifest({...mixed,songs:[song]}),/projection/);
 assert.throws(()=>parseOfflineManifest({...mixed,entries:entries.map((e,i)=>i===2?{...e,publicationId:first}:e)}),/Invalid programme entry/);
 assert.throws(()=>parseOfflineManifest({...mixed,entries:entries.map((e,i)=>i===1?{...e,references:[{url:'javascript:alert(1)',label:null}]}:e)}),/Invalid programme entry/);
 assert.throws(()=>parseOfflineManifest({...mixed,version:1}),/Unsupported/);
 const scoreless={...mixed,songs:[],entries:[entries[2],entries[3],entries[1]]};
 const importedScoreless=await importOfflineSetlist(await archive(scoreless));
 assert.deepEqual(importedScoreless.manifest,scoreless);
 assert.deepEqual(Object.keys(importedScoreless.snapshots),[]);
 await assert.rejects(importOfflineSetlist(await archive(mixed,Buffer.from('bad'))),/checksum/);
 console.log('Offline setlist: ordered repeats, immutable snapshots, idempotent imports, integrity and bounded extraction passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
