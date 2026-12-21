import {parseMusicCatalogue,parseVariantSnapshot,parseDefinitionReceipt,type CatalogueDefinitionCommand,type MusicCatalogue,type RevisionRef,type VariantSnapshot} from './domain/musicCatalogue';
import {backendStatusUrl} from './backendAvailability';

export type CloudSession={expiresAt:string}&({token:string;binding?:never}|{binding:string;token?:never});
export interface CloudComposition {id:string;title:string;revision:number;updatedAt:string}
export type BandCommandType='GetBands'|'GetBandInvitations'|'CreateBand'|'AcceptBandInvitation'|'GetBandLibrary'|'GetBandLibraryV2'|'GetBandMembers'|'InviteBandMember'|'ChangeBandMember'|'PublishBandSong'|'PublishVariantRevision'|'SaveBandSetlist'|'SaveBandProgramme';
export interface BandCommand {readonly id:string;readonly type:BandCommandType;readonly payload:object;readonly expectedRevision?:number}
export interface BandDownload {bandId:string;songId:string;size:number;sha256:string}
export interface CloudCopyOperation {readonly commandId:string;readonly compositionId:string;readonly attachmentId:string;readonly title:string;readonly bytes:Blob;readonly sha256:string}
const maxSnapshotBytes=4*1024*1024;
export async function prepareCloudCopy(title:string,bytes:Blob):Promise<CloudCopyOperation>{
 const normalized=title.trim();
 if(!normalized||normalized.length>250)throw new CloudError('invalid_title');
 if(!bytes.size||bytes.size>maxSnapshotBytes)throw new CloudError('invalid_snapshot_size');
 const hash=await crypto.subtle.digest('SHA-256',await bytes.arrayBuffer());
 const sha256=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 return Object.freeze({commandId:crypto.randomUUID(),compositionId:crypto.randomUUID(),attachmentId:crypto.randomUUID(),title:normalized,bytes,sha256});
}
export interface VariantCommitOperation {readonly commandId:string;readonly variantId:string;readonly expectedRevision:number;readonly attachmentId:string;readonly bytes:Blob;readonly sha256:string}
export async function prepareVariantCommit(variantId:string,expectedRevision:number,bytes:Blob):Promise<VariantCommitOperation>{
 if(!uuidPattern.test(variantId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw new CloudError('invalid_operation');
 if(!bytes.size||bytes.size>maxSnapshotBytes)throw new CloudError('invalid_snapshot_size');
 const hash=await crypto.subtle.digest('SHA-256',await bytes.arrayBuffer());
 const sha256=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 return Object.freeze({commandId:crypto.randomUUID(),variantId,expectedRevision,attachmentId:crypto.randomUUID(),bytes,sha256});
}
export class CloudError extends Error {
  constructor(public readonly code:string,public readonly status=0){super(code);}
}
const tokenPattern=/^[0-9a-f]{64}$/i;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function record(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new CloudError('invalid_response');
 return value as Record<string,unknown>;
}
function validSession(value:unknown,browserSession:boolean):CloudSession{
 const v=record(value);
 if(typeof v.expiresAt!=='string'||!(Date.parse(v.expiresAt)>Date.now()))throw new CloudError('invalid_response');
 if(browserSession){
  if(v.token!==undefined||typeof v.binding!=='string'||!tokenPattern.test(v.binding))throw new CloudError('invalid_response');
  return {binding:v.binding,expiresAt:v.expiresAt};
 }
 if(typeof v.token!=='string'||!tokenPattern.test(v.token))throw new CloudError('invalid_response');
 return {token:v.token,expiresAt:v.expiresAt};
}
function composition(value:unknown):CloudComposition{
 const v=record(value);
 if(typeof v.id!=='string'||!uuidPattern.test(v.id)||typeof v.title!=='string'||typeof v.revision!=='number'||!Number.isSafeInteger(v.revision)||v.revision<1||typeof v.updatedAt!=='string'||!Number.isFinite(Date.parse(v.updatedAt)))throw new CloudError('invalid_response');
 return {id:v.id,title:v.title,revision:v.revision,updatedAt:v.updatedAt};
}
// Remove the credential from the browser address before any UI or request.
// Non-login fragments are left untouched. Malformed login fragments are removed too.
export function consumeLoginFragment(location:Pick<Location,'hash'|'pathname'|'search'>,history:Pick<History,'replaceState'|'state'>):string|null{
 if(!location.hash.startsWith('#login='))return null;
 const token=location.hash.slice(7);
 try{history.replaceState(history.state,'',location.pathname+location.search);}
 catch{return null;}
 return tokenPattern.test(token)?token:null;
}
export class CloudClient {
 private readonly origin:string;
 constructor(configured:string,private readonly send:typeof fetch=(input,init)=>fetch(input,init),readonly browserSession=false){
  const endpoint=backendStatusUrl(configured);
  if(!endpoint)throw new CloudError('invalid_origin');
  this.origin=endpoint.origin;
 }
 private authHeaders(session?:CloudSession):Record<string,string>{
  if(!session)return {};
  this.requireSession(session);
  return this.browserSession?{'X-Tango-Session':session.binding!}:{Authorization:'Bearer '+session.token};
 }
 private async request(path:string,method:'POST'|'PUT',body:unknown,session?:CloudSession,signal?:AbortSignal):Promise<Response>{
  const binary=method==='PUT';
  const headers={'Content-Type':binary?'application/octet-stream':'application/json',...this.authHeaders(session)};
  const timeout=new AbortController();
  const cancel=()=>timeout.abort();
  if(signal?.aborted)cancel();
  signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,20_000);
  try{
   const response=await this.send(new URL('/api/v1/'+path,this.origin),{
    method,headers,body:binary?body as Blob:JSON.stringify(body),credentials:this.browserSession?'include':'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:timeout.signal
   });
   if(!response.ok){
    // Only recognized protocol error codes cross this boundary; never display arbitrary server text.
    let code='http_'+response.status;
    if(response.status===409||response.status===400){
     const result=await response.json().catch(()=>null);
     const allowed=response.status===400?['unknown_message_type','invalid_payload']:['storage_quota_exceeded','attachment_expired','revision_conflict','command_id_reused','attachment_mismatch','attachment_missing','composition_deleted'];
     if(result&&allowed.includes(result.error))code=result.error;
    }
    throw new CloudError(code,response.status);
   }
   // Consume JSON within the same request deadline. Never surface response bodies in errors.
   if(response.status!==204){
    const value=await response.json().catch(()=>{throw new CloudError('invalid_response');});
    return new Response(JSON.stringify(value),{status:response.status,headers:{'Content-Type':'application/json'}});
   }
   return response;
  }catch(error){if(error instanceof CloudError)throw error;throw new CloudError(timeout.signal.aborted?'cancelled_or_timed_out':'network_error');}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
 }
 private post(path:string,body:unknown,session?:CloudSession,signal?:AbortSignal){
  return this.request(path,'POST',body,session,signal);
 }
 private requireSession(session:CloudSession){
  if(!(this.browserSession?session.binding&&tokenPattern.test(session.binding):session.token&&tokenPattern.test(session.token))||!(Date.parse(session.expiresAt)>Date.now()))throw new CloudError('expired_session',401);
 }
 async saveCopy(session:CloudSession,operation:CloudCopyOperation,signal?:AbortSignal):Promise<CloudComposition>{
  this.requireSession(session);
  const {commandId,compositionId,attachmentId,title,bytes,sha256}=operation;
  if(![commandId,compositionId,attachmentId].every(id=>uuidPattern.test(id))||!tokenPattern.test(sha256)||!bytes.size||bytes.size>maxSnapshotBytes||!title.trim()||title.length>250)throw new CloudError('invalid_operation');
  const staged=await this.request('attachments/'+commandId+'/'+attachmentId,'PUT',bytes,session,signal);
  if(staged.status!==204)throw new CloudError('invalid_response');
  this.requireSession(session);
  const reply=record(await (await this.post('messages',{id:commandId,type:'SaveComposition',version:1,compositionId,expectedRevision:0,payload:{title,attachment:{attachmentId,size:bytes.size,sha256}}},session,signal)).json());
  if(reply.correlationId!==commandId||reply.status!=='ok')throw new CloudError('invalid_response');
  const saved=composition(reply.payload);
  const detail=record(reply.payload),attachment=record(detail.attachment);
  if(saved.id!==compositionId||saved.revision!==1||saved.title!==title||detail.commandId!==commandId||attachment.attachmentId!==attachmentId||attachment.size!==bytes.size||attachment.sha256!==sha256)throw new CloudError('invalid_response');
  return saved;
 }
 async bandCommand(session:CloudSession,command:BandCommand,signal?:AbortSignal):Promise<unknown>{
  this.requireSession(session);
  if(!uuidPattern.test(command.id))throw new CloudError('invalid_operation');
  const reply=record(await (await this.post('messages',{...command,version:1},session,signal)).json());
  if(reply.correlationId!==command.id||reply.status!=='ok')throw new CloudError('invalid_response');
  return reply.payload;
 }
 async downloadComposition(session:CloudSession,song:CloudComposition,signal?:AbortSignal):Promise<Blob>{
  this.requireSession(session);
  if(!uuidPattern.test(song.id))throw new CloudError('invalid_operation');
  const id=crypto.randomUUID();
  const reply=record(await (await this.post('messages',{id,type:'GetComposition',version:1,compositionId:song.id,payload:{}},session,signal)).json());
  if(reply.correlationId!==id||reply.status!=='ok')throw new CloudError('invalid_response');
  const detail=composition(reply.payload);
  if(detail.id!==song.id||detail.revision!==song.revision)throw new CloudError('revision_conflict',409);
  const attachment=record(record(reply.payload).attachment);
  const {size,sha256}=attachment;
  if(typeof size!=='number'||typeof sha256!=='string')throw new CloudError('invalid_response');
  return this.downloadSnapshot(session,'compositions/'+song.id+'/snapshot',size,sha256,signal);
 }
 async downloadBandSong(session:CloudSession,song:BandDownload,signal?:AbortSignal):Promise<Blob>{
  if(!uuidPattern.test(song.bandId)||!uuidPattern.test(song.songId))throw new CloudError('invalid_operation');
  return this.downloadSnapshot(session,'bands/'+song.bandId+'/songs/'+song.songId+'/snapshot',song.size,song.sha256,signal);
 }
 async createCatalogueDefinition(session:CloudSession,command:CatalogueDefinitionCommand,signal?:AbortSignal){
  this.requireSession(session);
  if(!uuidPattern.test(command.id))throw new CloudError('invalid_operation');
  parseDefinitionReceipt(command,command.payload);
  const reply=record(await (await this.post('messages',{...command,version:1},session,signal)).json());
  if(reply.correlationId!==command.id||reply.status!=='ok')throw new CloudError('invalid_response');
  return parseDefinitionReceipt(command,reply.payload);
 }
 async commitVariantRevision(session:CloudSession,op:VariantCommitOperation,signal?:AbortSignal):Promise<VariantSnapshot>{
  this.requireSession(session);
  const {commandId,variantId,expectedRevision,attachmentId,bytes,sha256}=op;
  if(![commandId,variantId,attachmentId].every(id=>uuidPattern.test(id))||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||!tokenPattern.test(sha256)||!bytes.size||bytes.size>maxSnapshotBytes)throw new CloudError('invalid_operation');
  const staged=await this.request('attachments/'+commandId+'/'+attachmentId,'PUT',bytes,session,signal);
  if(staged.status!==204)throw new CloudError('invalid_response');
  this.requireSession(session);
  const reply=record(await (await this.post('messages',{id:commandId,type:'CommitVariantRevision',version:1,expectedRevision,payload:{variantId,attachment:{attachmentId,size:bytes.size,sha256}}},session,signal)).json());
  if(reply.correlationId!==commandId||reply.status!=='ok')throw new CloudError('invalid_response');
  const snapshot=parseVariantSnapshot(reply.payload,{variantId,revision:expectedRevision+1});
  if(snapshot.commandId!==commandId||snapshot.attachment.attachmentId!==attachmentId||snapshot.attachment.size!==bytes.size||snapshot.attachment.sha256!==sha256)throw new CloudError('invalid_response');
  return snapshot;
 }
 async musicCatalogue(session:CloudSession,signal?:AbortSignal):Promise<MusicCatalogue>{
  this.requireSession(session);
  const id=crypto.randomUUID();
  const reply=record(await (await this.post('messages',{id,type:'GetMusicCatalogue',version:1,payload:{}},session,signal)).json());
  if(reply.correlationId!==id||reply.status!=='ok')throw new CloudError('invalid_response');
  return parseMusicCatalogue(reply.payload);
 }
 async downloadVariantRevision(session:CloudSession,reference:RevisionRef,signal?:AbortSignal):Promise<Blob>{
  this.requireSession(session);
  if(!uuidPattern.test(reference.variantId)||!Number.isSafeInteger(reference.revision)||reference.revision<1)throw new CloudError('invalid_operation');
  const id=crypto.randomUUID();
  const reply=record(await (await this.post('messages',{id,type:'GetVariantRevision',version:1,payload:{variantId:reference.variantId,revision:reference.revision}},session,signal)).json());
  if(reply.correlationId!==id||reply.status!=='ok')throw new CloudError('invalid_response');
  const snapshot=parseVariantSnapshot(reply.payload,reference);
  return this.downloadSnapshot(session,'variants/'+snapshot.variantId+'/revisions/'+snapshot.revision+'/snapshot',snapshot.attachment.size,snapshot.attachment.sha256,signal);
 }
 private async downloadSnapshot(session:CloudSession,path:string,size:number,sha256:string,signal?:AbortSignal):Promise<Blob>{
  this.requireSession(session);
  if(!Number.isSafeInteger(size)||size<1||size>maxSnapshotBytes||!tokenPattern.test(sha256))throw new CloudError('invalid_operation');
  const timeout=new AbortController();
  const cancel=()=>timeout.abort();
  if(signal?.aborted)cancel();
  signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,20_000);
  try{
   const url=new URL('/api/v1/'+path,this.origin);
   const response=await this.send(url,{method:'GET',headers:this.authHeaders(session),credentials:this.browserSession?'include':'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:timeout.signal});
   if(!response.ok)throw new CloudError('http_'+response.status,response.status);
   const reader=response.body?.getReader();
   if(!reader)throw new CloudError('invalid_response');
   const bytes=new Uint8Array(size);
   let offset=0;
   try{
    while(true){
     const result=await reader.read();
     if(result.done)break;
     if(result.value.byteLength>bytes.byteLength-offset){await reader.cancel();throw new CloudError('invalid_snapshot_size');}
     bytes.set(result.value,offset);offset+=result.value.byteLength;
    }
   }finally{reader.releaseLock();}
   if(offset!==size)throw new CloudError('attachment_mismatch');
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(hash!==sha256.toLowerCase()||timeout.signal.aborted)throw new CloudError('attachment_mismatch');
   return new Blob([bytes],{type:'application/zip'});
  }catch(error){if(error instanceof CloudError)throw error;throw new CloudError(timeout.signal.aborted?'cancelled_or_timed_out':'network_error');}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
 }
 async requestLink(email:string,signal?:AbortSignal,device?:string):Promise<boolean>{
  const value=email.trim();
  if(!value||value.length>254||!value.includes('@'))throw new CloudError('invalid_email');
  if(device!==undefined&&!tokenPattern.test(device))throw new CloudError('invalid_device');
  const response=await this.post('auth/request',{email:value,...(device?{device}:{})},undefined,signal);
  if(response.status!==202)throw new CloudError('invalid_response');
  return !!device&&record(await response.json()).codeEntry===true;
 }
 async redeemCode(device:string,code:string,signal?:AbortSignal):Promise<CloudSession>{
  if(!tokenPattern.test(device)||!/^[0-9]{8}$/.test(code))throw new CloudError('invalid_code');
  return this.redeemProof({device,code},signal);
 }
 async redeem(token:string,signal?:AbortSignal):Promise<CloudSession>{
  if(!tokenPattern.test(token))throw new CloudError('invalid_link');
  return this.redeemProof({token},signal);
 }
 private async redeemProof(proof:{token:string}|{device:string;code:string},signal?:AbortSignal){
  return validSession(await (await this.post('auth/redeem',{...proof,...(this.browserSession?{browserSession:true}:{})},undefined,signal)).json(),this.browserSession);
 }
 async confirmBrowserSession(issued:CloudSession,signal?:AbortSignal):Promise<CloudSession>{
  const restored=await this.restoreSession(signal);
  if(!restored||restored.binding!==issued.binding||Date.parse(restored.expiresAt)!==Date.parse(issued.expiresAt))
   throw new CloudError('browser_session_not_retained');
  return restored;
 }
 async restoreSession(signal?:AbortSignal):Promise<CloudSession|null>{
  if(!this.browserSession)return null;
  try{return validSession(await (await this.post('auth/session',{},undefined,signal)).json(),true);}
  catch(error){if(error instanceof CloudError&&error.status===401)return null;throw error;}
 }
 async logout(session:CloudSession,signal?:AbortSignal):Promise<void>{
  const response=await this.post('auth/logout',{},session,signal);
  if(response.status!==204)throw new CloudError('invalid_response');
 }
 async accountCapabilities(session:CloudSession):Promise<string[]>{
  this.requireSession(session);
  const id=crypto.randomUUID();
  const reply=record(await (await this.post('messages',{id,type:'GetAccountCapabilities',version:1,payload:{}},session)).json());
  if(reply.correlationId!==id||reply.status!=='ok')throw new CloudError('invalid_response');
  const capabilities=record(reply.payload).capabilities;
  if(!Array.isArray(capabilities)||!capabilities.every(value=>typeof value==='string'))throw new CloudError('invalid_response');
  return capabilities.filter(value=>value==='InviteUser');
 }
 async inviteUser(session:CloudSession,email:string):Promise<void>{
  this.requireSession(session);
  const value=email.trim();
  if(!value||value.length>254||!value.includes('@'))throw new CloudError('invalid_email');
  const id=crypto.randomUUID();
  const reply=record(await (await this.post('messages',{id,type:'InviteUser',version:1,payload:{email:value}},session)).json());
  if(reply.correlationId!==id||reply.status!=='ok'||record(reply.payload).status!=='accepted')throw new CloudError('invalid_response');
 }
 async library(session:CloudSession,signal?:AbortSignal):Promise<CloudComposition[]>{
  this.requireSession(session);
  const id=crypto.randomUUID();
  const reply=record(await (await this.post('messages',{id,type:'GetLibrary',version:1,payload:{}},session,signal)).json());
  if(reply.correlationId!==id||reply.status!=='ok'||!Array.isArray(reply.payload))throw new CloudError('invalid_response');
  return reply.payload.map(composition);
 }
}
