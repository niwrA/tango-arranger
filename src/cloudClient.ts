import {backendStatusUrl} from './backendAvailability';

export interface CloudSession {token:string;expiresAt:string}
export interface CloudComposition {id:string;title:string;revision:number;updatedAt:string}
export class CloudError extends Error {
  constructor(public readonly code:string,public readonly status=0){super(code);}
}
const tokenPattern=/^[0-9a-f]{64}$/i;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function record(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new CloudError('invalid_response');
 return value as Record<string,unknown>;
}
function validSession(value:unknown):CloudSession{
 const v=record(value);
 if(typeof v.token!=='string'||!tokenPattern.test(v.token)||typeof v.expiresAt!=='string'||!(Date.parse(v.expiresAt)>Date.now()))throw new CloudError('invalid_response');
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
 constructor(configured:string,private readonly send:typeof fetch=(input,init)=>fetch(input,init)){
  const endpoint=backendStatusUrl(configured);
  if(!endpoint)throw new CloudError('invalid_origin');
  this.origin=endpoint.origin;
 }
 private async post(path:string,body:unknown,token?:string,signal?:AbortSignal):Promise<Response>{
  const headers:Record<string,string>={'Content-Type':'application/json'};
  if(token){if(!tokenPattern.test(token))throw new CloudError('invalid_session');headers.Authorization='Bearer '+token;}
  const timeout=new AbortController();
  const cancel=()=>timeout.abort();
  if(signal?.aborted)cancel();
  signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,20_000);
  try{
   const response=await this.send(new URL('/api/v1/'+path,this.origin),{
    method:'POST',headers,body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:timeout.signal
   });
   if(!response.ok)throw new CloudError('http_'+response.status,response.status);
   // Consume JSON within the same request deadline. Never surface response bodies in errors.
   if(path!=='auth/logout'){
    const value=await response.json().catch(()=>{throw new CloudError('invalid_response');});
    return new Response(JSON.stringify(value),{status:response.status,headers:{'Content-Type':'application/json'}});
   }
   return response;
  }catch(error){if(error instanceof CloudError)throw error;throw new CloudError(timeout.signal.aborted?'cancelled_or_timed_out':'network_error');}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
 }
 async requestLink(email:string,signal?:AbortSignal):Promise<void>{
  const value=email.trim();
  if(!value||value.length>254||!value.includes('@'))throw new CloudError('invalid_email');
  const response=await this.post('auth/request',{email:value},undefined,signal);
  if(response.status!==202)throw new CloudError('invalid_response');
 }
 async redeem(token:string,signal?:AbortSignal):Promise<CloudSession>{
  if(!tokenPattern.test(token))throw new CloudError('invalid_link');
  return validSession(await (await this.post('auth/redeem',{token},undefined,signal)).json());
 }
 async logout(session:CloudSession,signal?:AbortSignal):Promise<void>{
  const response=await this.post('auth/logout',{},session.token,signal);
  if(response.status!==204)throw new CloudError('invalid_response');
 }
 async library(session:CloudSession,signal?:AbortSignal):Promise<CloudComposition[]>{
  if(!(Date.parse(session.expiresAt)>Date.now()))throw new CloudError('expired_session',401);
  const id=crypto.randomUUID();
  const reply=record(await (await this.post('messages',{id,type:'GetLibrary',version:1,payload:{}},session.token,signal)).json());
  if(reply.correlationId!==id||reply.status!=='ok'||!Array.isArray(reply.payload))throw new CloudError('invalid_response');
  return reply.payload.map(composition);
 }
}
