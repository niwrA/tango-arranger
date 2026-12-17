import {orderSavedOfflineRevisions} from './domain/offlineArchiveCapabilities';
import JSZip from 'jszip';
import {loadProject} from './io';
import type {Project} from './music';
import {parseProgrammeEntry,type ProgrammeEntry} from './cloudBands';

const MiB=1024*1024;
const MAX_ARCHIVE=34*MiB, MAX_PROJECT=4*MiB, MAX_JSON=16*MiB, MAX_LEGACY_MANIFEST=128*1024, MAX_MANIFEST=1*MiB;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest=/^[0-9a-f]{64}$/i;
export interface OfflineSong {id:string;title:string;file:string;sha256:string}
interface ManifestIdentity {bandId:string;setlistId:string;name:string;revision:number;songs:OfflineSong[]}
export interface OfflineScoreManifest extends ManifestIdentity {version:1}
export interface OfflineProgrammeManifest extends ManifestIdentity {version:2;entries:ProgrammeEntry[]}
export type OfflineManifest=OfflineScoreManifest|OfflineProgrammeManifest;
export type OfflineRunEntry={key:string;title:string;publicationId:string|null;entry:ProgrammeEntry|null};
/** Repeated publications reuse a working copy within the run; their occurrence instructions remain independent. */
export function offlineRunningOrder(manifest:OfflineManifest):OfflineRunEntry[]{
 return manifest.version===2?manifest.entries.map(entry=>({key:entry.id,title:entry.title,publicationId:entry.publicationId,entry})):
 manifest.songs.map((song,index)=>({key:String(index),title:song.title,publicationId:song.id,entry:null}));
}
export function normalizeProgrammeEntries(entries:readonly unknown[]):ProgrammeEntry[]{
 if(entries.length<1||entries.length>100)fail('Unsupported or empty programme.');
 const parsed=entries.map(value=>{
  let entry:ProgrammeEntry;
  try{entry=parseProgrammeEntry(value);}catch{ return fail('Invalid programme entry.');}
  return {...entry,id:identifier(entry.id),publicationId:entry.publicationId===null?null:identifier(entry.publicationId)};
 });
 if(new Set(parsed.map(entry=>entry.id)).size!==parsed.length)fail('Duplicate programme occurrence identifier.');
 return parsed;
}
export interface OfflineSetlist {id:string;manifest:OfflineManifest;importedAt:number;snapshots:Record<string,Blob>}
export type OfflineSetlistSummary=Pick<OfflineSetlist,'id'|'manifest'|'importedAt'>;

function fail(message:string):never{throw Error(message);}
function object(v:unknown):Record<string,unknown>{return v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:fail('Invalid setlist manifest.');}
function identifier(v:unknown):string{return typeof v==='string'&&uuid.test(v)?v.toLowerCase():fail('Invalid setlist identifier.');}
function label(v:unknown,max:number):string{return typeof v==='string'&&v.trim()&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v:fail('Invalid setlist label.');}
export function parseOfflineManifest(input:unknown):OfflineManifest{
 const m=object(input);
 if((m.version!==1&&m.version!==2)||!Number.isSafeInteger(m.revision)||Number(m.revision)<1||!Array.isArray(m.songs)||m.songs.length>100|| (m.version===1&&(m.songs.length<1||m.entries!==undefined)))fail('Unsupported or empty setlist.');
 const songs=m.songs.map(value=>{
  const s=object(value),id=identifier(s.id),title=label(s.title,250);
  if(typeof s.file!=='string'||s.file.length>160||!s.file.endsWith('.tango.zip')||s.file.includes('/')||s.file.includes('\\')||s.file.startsWith('.')||/[\x00-\x1f\x7f]/.test(s.file))fail('Invalid project filename.');
  if(typeof s.sha256!=='string'||!digest.test(s.sha256))fail('Invalid project checksum.');
  return {id,title,file:s.file,sha256:s.sha256.toLowerCase()};
 });
 const byId=new Map<string,OfflineSong>(),byFile=new Map<string,string>();
 for(const song of songs){
  const old=byId.get(song.id);
  if(old&&(old.file!==song.file||old.sha256!==song.sha256||old.title!==song.title))fail('Conflicting publication references.');
  if(byFile.has(song.file)&&byFile.get(song.file)!==song.id)fail('Two publications refer to the same file.');
  byId.set(song.id,song);byFile.set(song.file,song.id);
 }
 if(byId.size>40)fail('Too many distinct projects.');
 const identity={bandId:identifier(m.bandId),setlistId:identifier(m.setlistId),name:label(m.name,120),revision:Number(m.revision),songs};
 if(m.version===1)return {version:1,...identity};
 if(!Array.isArray(m.entries))return fail('Missing programme running order.');
 const entries=normalizeProgrammeEntries(m.entries);
 const projected=entries.flatMap(entry=>entry.publicationId?[entry.publicationId]:[]);
 if(projected.length!==songs.length||projected.some((id,index)=>id!==songs[index].id))fail('Programme score projection does not match the running order.');
 return {version:2,...identity,entries};
}
// Bound decompression as data is emitted, not just by compressed archive size.
async function boundedEntry(entry:JSZip.JSZipObject,limit:number):Promise<Uint8Array>{
 return new Promise((resolve,reject)=>{
  const chunks:Uint8Array[]=[];let total=0,failed=false;
  // JSZip exposes internalStream at runtime, but its bundled declaration omits it.
  // Keep the assertion local so bounded extraction remains typed and streaming.
  type ByteStream = {
   on(event:'data',listener:(chunk:Uint8Array)=>void):ByteStream;
   on(event:'error',listener:(error:Error)=>void):ByteStream;
   on(event:'end',listener:()=>void):ByteStream;
   pause():void;
   resume():void;
  };
  const stream=(entry as JSZip.JSZipObject & {internalStream(type:'uint8array'):ByteStream}).internalStream('uint8array');
  stream.on('data',chunk=>{
   if(failed)return;
   total+=chunk.length;
   if(total>limit){failed=true;stream.pause();reject(Error('Archive entry exceeds the permitted size.'));return;}
   chunks.push(chunk);
  }).on('error',error=>{failed=true;reject(error);}).on('end',()=>{
   if(failed)return;
   const result=new Uint8Array(total);let offset=0;
   for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}
   resolve(result);
  }).resume();
 });
}
async function sha256(bytes:Uint8Array):Promise<string>{
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function decodeOfflineProject(blob:Blob):Promise<Project>{
 if(blob.size<1||blob.size>MAX_PROJECT)fail('Published project is too large.');
 const zip=await JSZip.loadAsync(await blob.arrayBuffer());
 const entry=zip.file('project.json');
 if(!entry)fail('Published project has no project.json.');
 const bytes=await boundedEntry(entry,MAX_JSON);
 const project=await loadProject(new File([new Uint8Array(bytes)],'project.tango.json',{type:'application/json'}));
 if(!project.bars.length||typeof project.title!=='string')fail('Invalid published project.');
 return project;
}
export async function importOfflineSetlist(file:Blob):Promise<OfflineSetlist>{
 if(file.size<1||file.size>MAX_ARCHIVE)fail('Setlist archive exceeds the permitted size.');
 const raw=new Uint8Array(await file.arrayBuffer());
 const zip=await JSZip.loadAsync(raw);
 const entry=zip.file('setlist.json');
 if(!entry)fail('Missing setlist.json.');
 const manifestBytes=await boundedEntry(entry,MAX_MANIFEST);
 const manifest=parseOfflineManifest(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(manifestBytes)));
 if(manifest.version===1&&manifestBytes.length>MAX_LEGACY_MANIFEST)fail('Legacy manifest exceeds the permitted size.');
 const unique=[...new Map(manifest.songs.map(s=>[s.id,s])).values()];
 const allowed=new Set(['setlist.json',...unique.map(s=>s.file)]);
 if(Object.keys(zip.files).some(name=>!allowed.has(name)))fail('Unexpected archive entry.');
 const snapshots:Record<string,Blob>={};let total=0;
 for(const song of unique){
  const member=zip.file(song.file);
  if(!member)fail('Missing published project.');
  const bytes=await boundedEntry(member,MAX_PROJECT);
  total+=bytes.length;
  if(total>32*MiB)fail('Setlist projects exceed the permitted size.');
  if(await sha256(bytes)!==song.sha256)fail('Published project checksum does not match.');
  const blob=new Blob([new Uint8Array(bytes)],{type:'application/zip'});
  await decodeOfflineProject(blob);
  snapshots[song.id]=blob;
 }
 // Content-address the normalized manifest. Exact reimports are idempotent;
 // different versions or differing contents remain independent.
 const id=await sha256(new TextEncoder().encode(JSON.stringify(manifest)));
 return {id,manifest,importedAt:Date.now(),snapshots};
}

const DATABASE='tango-arranger-offline-setlists',STORE='setlists';
let opening:Promise<IDBDatabase>|undefined;
function database():Promise<IDBDatabase>{
 if(!opening)opening=new Promise<IDBDatabase>((resolve,reject)=>{
  const request=indexedDB.open(DATABASE,1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE,{keyPath:'id'});};
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();opening=undefined;};resolve(db);};
  request.onerror=()=>reject(request.error??Error('Cannot open offline setlists.'));
  request.onblocked=()=>reject(Error('Close other tabs and retry.'));
 }).catch(e=>{opening=undefined;throw e;});
 return opening;
}
async function write(action:(store:IDBObjectStore)=>void):Promise<void>{
 const db=await database();
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction(STORE,'readwrite');
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error??Error('Offline setlist write failed.'));tx.onabort=()=>reject(tx.error??Error('Offline setlist write aborted.'));
  action(tx.objectStore(STORE));
 });
}
async function read<T>(action:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
 const db=await database();
 return new Promise<T>((resolve,reject)=>{
  const req=action(db.transaction(STORE,'readonly').objectStore(STORE));
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error??Error('Offline setlist read failed.'));
 });
}
export async function saveOfflineSetlist(set:OfflineSetlist):Promise<boolean>{
 let added=false;
 // A shared read-write transaction serializes imports across tabs. An exact
 // content-addressed retry leaves the original bytes and saved timestamp alone.
 await write(store=>{
  const existing=store.get(set.id);
  existing.onsuccess=()=>{
   if(existing.result!==undefined)return;
   store.add(set);
   added=true;
  };
 });
 return added;
}
export async function listOfflineSetlists():Promise<OfflineSetlistSummary[]>{
 const records=await read<OfflineSetlist[]>(store=>store.getAll());
 return orderSavedOfflineRevisions(records.map(({id,manifest,importedAt})=>({id,manifest,importedAt})));
}
export function readOfflineSetlist(id:string):Promise<OfflineSetlist|undefined>{return read(store=>store.get(id));}
export function removeOfflineSetlist(id:string){return write(store=>store.delete(id));}
