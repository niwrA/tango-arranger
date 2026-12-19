import type {CatalogueDefinitionCommand,RevisionRef} from './domain/musicCatalogue';
import {readonly,ref,shallowRef} from 'vue';
import {backendStatusUrl} from './backendAvailability';
import {CloudClient,CloudError,consumeLoginFragment,prepareCloudCopy,type BandCommand,type BandDownload,type CloudCopyOperation,type VariantCommitOperation,type CloudSession,type CloudComposition} from './cloudClient';

const origin=import.meta.env.VITE_BACKEND_ORIGIN;
// Explicit build-time opt-in. A status-only origin does not enable account actions.
const cloudEnabled=import.meta.env.DEV||import.meta.env.VITE_CLOUD_ACCOUNT_ENABLED==='true';
const browserSession=import.meta.env.VITE_CLOUD_BROWSER_SESSION_ENABLED==='true'&&
 window.location.origin==='https://www.tango-arranger.nl'&&origin==='https://api.tango-arranger.nl';
const client=cloudEnabled&&origin&&backendStatusUrl(origin)?new CloudClient(origin,undefined,browserSession):null;
const busy=ref(false), pending=ref(false), expiresAt=ref<string|null>(null), message=ref('');
const restoreUnavailable=ref(false), confirmationPending=ref(false);
// Only the non-secret binding and original expiry of a browser redemption are retained.
// After a definitive mismatch, do not silently restore another account in this view.
let issuedBrowserSession:CloudSession|null=null;
let suppressUnboundRestore=false;
const library=shallowRef<CloudComposition[]|null>(null);
const sessionGeneration=ref(0);
const canInviteUser=ref(false);
// Legacy bearer and unused link live only here; durable sessions use an HttpOnly cookie.
let session:CloudSession|null=null, link:string|null=null;
// The short-lived request secret can survive a reload in this same app session.
// It cannot sign in by itself. Neither the emailed code nor the bearer is persisted.
const codeRequestKey='tango-cloud-code-request-v1';
type CodeRequest={device:string;expires:number};
function readCodeRequest():CodeRequest|null{
 if(!client)return null;
 try{
  const saved=JSON.parse(sessionStorage.getItem(codeRequestKey)??'null');
  if(saved&&typeof saved.device==='string'&&/^[0-9a-f]{64}$/.test(saved.device)&&
    Number.isFinite(saved.expires)&&saved.expires>Date.now()&&saved.expires<=Date.now()+900_000)return saved;
  sessionStorage.removeItem(codeRequestKey);
 }catch{/* Restricted storage: the current page can still use the code. */}
 return null;
}
let codeRequest=readCodeRequest();
const codePending=ref(!!codeRequest);
let codeTimer:ReturnType<typeof setTimeout>|undefined;
function setCodeRequest(value:CodeRequest|null){
 if(codeTimer!==undefined)clearTimeout(codeTimer);
 codeRequest=value;codePending.value=!!value;
 try{
  if(value)sessionStorage.setItem(codeRequestKey,JSON.stringify(value));
  else sessionStorage.removeItem(codeRequestKey);
 }catch{/* The challenge is still available in memory. */}
 if(value)codeTimer=setTimeout(()=>{if(codeRequest===value)setCodeRequest(null);},Math.max(0,value.expires-Date.now()));
}
if(codeRequest)setCodeRequest(codeRequest);
type CopyPurpose='private'|'band';
type CopyReceipt={saved:CloudComposition;purpose:CopyPurpose};
let copy:CloudCopyOperation|null=null;
let copyPurpose:CopyPurpose='private';
const pendingCopyTitle=ref<string|null>(null);
function clearCopy(){copy=null;copyPurpose='private';pendingCopyTitle.value=null;}
let expiryTimer:ReturnType<typeof setTimeout>|undefined;
function clearSession(){
 session=null;expiresAt.value=null;library.value=null;canInviteUser.value=false;clearCopy();sessionGeneration.value++;
 if(expiryTimer!==undefined)clearTimeout(expiryTimer);
 expiryTimer=undefined;
}
function invalidateSession(value:CloudSession){
 if(session!==value)return;
 // Never silently rebind a view to a newer cookie after expiry, revocation,
 // binding mismatch or logout. A fresh app launch can restore the new session.
 if(browserSession){suppressUnboundRestore=true;restoreUnavailable.value=false;}
 clearSession();
}
function installSession(value:CloudSession){
 clearSession();session=value;expiresAt.value=value.expiresAt;
 const expire=()=>{
  if(session!==value)return;
  const remaining=Date.parse(value.expiresAt)-Date.now();
  if(remaining>0){expiryTimer=setTimeout(expire,Math.min(remaining,2_147_483_647));return;}
  invalidateSession(value);message.value='Session expired. Sign in again if you want to use the cloud library.';
 };
 expire();
}
export function captureCloudLogin(){
 const token=consumeLoginFragment(window.location,window.history);
 if(client&&token){link=token;pending.value=true;}
}
function explain(error:unknown):string{
 if(error instanceof CloudError){
  if(error.code==='browser_session_not_retained')return 'This browser did not keep your sign-in. Open Tango Arranger from its Home Screen icon and try again.';
  if(error.status===503)return 'Cloud sign-in or service is not currently enabled or available.';
  if(error.status===403)return 'You do not have permission for this action.';
  if(error.status===429)return 'Too many requests. Try again after at least a minute.';
  if(error.status===401)return 'This link or session is no longer valid. Request a new sign-in link.';
  if(error.code==='invalid_snapshot_size')return 'Cloud copies must be between 1 byte and 4 MiB. Your local song is unchanged.';
  if(error.code==='storage_quota_exceeded')return 'Cloud storage quota reached. Your local song is unchanged.';
  if(error.status===409)return 'Cloud operation conflict. Refresh the cloud library before deciding what to do next.';
  if(error.code==='attachment_mismatch')return 'Downloaded bytes did not match the saved arrangement. Nothing was saved. Refresh the cloud library and try again.';
  if(error.code==='invalid_email')return 'Enter a valid email address.';
 }
 return 'The cloud request could not be completed. Your local projects are unaffected.';
}
async function run(action:()=>Promise<void>){
 if(!client||busy.value)return;
 busy.value=true;message.value='';
 try{await action();}
 catch(error){message.value=explain(error);}
 finally{busy.value=false;}
}
async function submitCopy(active:CloudSession,operation:CloudCopyOperation):Promise<CopyReceipt|undefined>{
 try{
  const saved=await client!.saveCopy(active,operation);
  if(session!==active||copy!==operation)return;
  const purpose=copyPurpose;
  clearCopy();
  if(library.value!==null)library.value=[saved,...library.value.filter(song=>song.id!==saved.id)];
  else {
   // A first upload must not hide any other existing cloud songs.
   try{const items=await client!.library(active);if(session===active)library.value=items;}
   catch{/* Acknowledged upload remains saved; manual refresh is available. */}
  }
  if(session!==active)return;
  message.value='Independent cloud copy saved. Your local song is unchanged.';
  return {saved,purpose};
 }catch(error){
  if(error instanceof CloudError&&error.status===401)invalidateSession(active);
  throw error;
 }
}
// The panel never receives bearer credentials. Reject any result from a superseded session.
async function withSession<T>(action:(client:CloudClient,session:CloudSession)=>Promise<T>):Promise<T>{
 const active=session;
 if(!client||!active)throw new CloudError('expired_session',401);
 try{
  const result=await action(client,active);
  if(session!==active)throw new CloudError('session_changed');
  return result;
 }catch(error){
  if(error instanceof CloudError&&error.status===401)invalidateSession(active);
  throw error;
 }
}
async function loadAccountCapabilities(value:CloudSession){
 try{
  const capabilities=await withSession((c,s)=>c.accountCapabilities(s));
  if(session===value)canInviteUser.value=capabilities.includes('InviteUser');
 }catch{if(session===value)canInviteUser.value=false;}
}
async function finishSignIn(value:CloudSession){
 setCodeRequest(null);restoreUnavailable.value=false;
 installSession(value);
 await loadAccountCapabilities(value);
 if(session===value)message.value='Signed in on this app or tab. Local songs are unchanged.';
}
async function confirmIssuedBrowserSession(){
 const issued=issuedBrowserSession;
 if(!issued)return;
 let confirmed:CloudSession;
 try{confirmed=await client!.confirmBrowserSession(issued);}
 catch(error){
  if(error instanceof CloudError&&error.code==='browser_session_not_retained'){
   issuedBrowserSession=null;confirmationPending.value=false;restoreUnavailable.value=false;
   throw error;
  }
  restoreUnavailable.value=true;
  message.value='Your sign-in was accepted, but this app couldn’t confirm it yet. Reconnect and check again; no new email is needed.';
  return;
 }
 issuedBrowserSession=null;confirmationPending.value=false;suppressUnboundRestore=false;
 await finishSignIn(confirmed);
}
async function acceptIssuedSignIn(value:CloudSession){
 if(!client!.browserSession){await finishSignIn(value);return;}
 issuedBrowserSession=value;confirmationPending.value=true;suppressUnboundRestore=true;
 setCodeRequest(null);
 await confirmIssuedBrowserSession();
}
export function restoreCloudLogin(){
 if(!client?.browserSession||session||pending.value||codePending.value||busy.value)return;
 if(issuedBrowserSession)return run(confirmIssuedBrowserSession);
 if(suppressUnboundRestore)return;
 return run(async()=>{
  restoreUnavailable.value=false;
  try{
   const restored=await client.restoreSession();
   if(restored){installSession(restored);void loadAccountCapabilities(restored);}
  }catch{
   restoreUnavailable.value=true;
   message.value='Couldn’t check your existing sign-in. Local songs are still available.';
  }
 });
}
export const cloudAccount={
 configured:!!client,browserSession,confirmationPending:readonly(confirmationPending),restoreUnavailable:readonly(restoreUnavailable),restore:restoreCloudLogin,codePending:readonly(codePending),sessionGeneration:readonly(sessionGeneration),busy:readonly(busy),canInviteUser:readonly(canInviteUser),
 createCatalogueDefinition(command:CatalogueDefinitionCommand,signal?:AbortSignal){return withSession((c,s)=>c.createCatalogueDefinition(s,command,signal));},
 commitVariantRevision(operation:VariantCommitOperation,signal?:AbortSignal){return withSession((c,s)=>c.commitVariantRevision(s,operation,signal));},
 musicCatalogue(signal?:AbortSignal){return withSession((c,s)=>c.musicCatalogue(s,signal));},
 downloadVariantRevision(reference:RevisionRef,signal?:AbortSignal){return withSession((c,s)=>c.downloadVariantRevision(s,reference,signal));},
 bandCommand(command:BandCommand,signal?:AbortSignal){return withSession((c,s)=>c.bandCommand(s,command,signal));},
 downloadBandSong(song:BandDownload,signal?:AbortSignal){return withSession((c,s)=>c.downloadBandSong(s,song,signal));},pending:readonly(pending),expiresAt:readonly(expiresAt),message:readonly(message),library:readonly(library),pendingCopyTitle:readonly(pendingCopyTitle),
 async saveCopy(title:string,createBytes:()=>Promise<Blob>,purpose:CopyPurpose='private'):Promise<CopyReceipt|undefined>{
  let receipt:CopyReceipt|undefined;
  await run(async()=>{
   const active=session;
   if(!active||copy)return;
   const operation=await prepareCloudCopy(title,await createBytes());
   if(session!==active)return;
   copy=operation;copyPurpose=purpose;pendingCopyTitle.value=operation.title;
   receipt=await submitCopy(active,operation);
  });
  return receipt;
 },
 async retryCopy():Promise<CopyReceipt|undefined>{
  let receipt:CopyReceipt|undefined;
  await run(async()=>{if(session&&copy)receipt=await submitCopy(session,copy);});
  return receipt;
 },
 discardCopy(){if(!busy.value){clearCopy();message.value='Retry discarded locally. A previously submitted copy may still exist in the cloud library.';}},
 downloadComposition(song:CloudComposition,accept:(bytes:Blob)=>void|Promise<void>,open=false){return run(async()=>{
  const bytes=await withSession((c,s)=>c.downloadComposition(s,song));
  await accept(bytes);
  message.value=open?'Opened an independent local copy. The cloud arrangement is unchanged.':'Verified cloud copy downloaded. Your local songs are unchanged.';
 });},
 inviteUser(email:string){return run(async()=>{
  if(!canInviteUser.value)return;
  try{
   await withSession((c,s)=>c.inviteUser(s,email));
   message.value='Invitation processed. The recipient can request a sign-in link on Tango Arranger; email delivery is not confirmed.';
  }catch(error){
   if(error instanceof CloudError&&error.status===403)canInviteUser.value=false;
   throw error;
  }
 });},
 requestLink(email:string){return run(async()=>{
  if(issuedBrowserSession)return;
  const device=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
  const expires=Date.now()+900_000;
  if(await client!.requestLink(email,undefined,device)){
   setCodeRequest({device,expires});
   message.value='If this email can sign in, you’ll receive a link and a code. Use the code here, or open the link in your browser.';
  }else{
   setCodeRequest(null);
   message.value='If this email has an invitation, a sign-in link may arrive shortly.';
  }
 });},
 restartCode(){if(!busy.value){setCodeRequest(null);message.value='';}},
 confirmCode(value:string){return run(async()=>{
  const code=value.replace(/[\s-]/g,'');
  const active=codeRequest;
  if(!active||active.expires<=Date.now()){
   setCodeRequest(null);message.value='Request a new sign-in email first.';return;
  }
  if(!/^[0-9]{8}$/.test(code)){message.value='Enter the 8-digit code from your email.';return;}
  if(browserSession){suppressUnboundRestore=true;restoreUnavailable.value=false;}
  try{await acceptIssuedSignIn(await client!.redeemCode(active.device,code));}
  catch(error){
   if(error instanceof CloudError&&error.status===401){
    message.value='That code didn’t work. Check it or request a new email if it expired or was already used.';
    return;
   }
   throw error;
  }
 });},
 dismissLink(){if(!busy.value){link=null;pending.value=false;}},
 confirmLink(){return run(async()=>{
  const token=link;
  link=null;pending.value=false;
  if(!token)return;
  // A new sign-in never silently mixes data from an earlier account.
  if(browserSession){suppressUnboundRestore=true;restoreUnavailable.value=false;}
  clearSession();
  await acceptIssuedSignIn(await client!.redeem(token));
 });},
 refreshLibrary(){return run(async()=>{
  const active=session;
  if(!active)return;
  try{
   const items=await client!.library(active);
   if(session===active)library.value=items;
  }catch(error){
   if(error instanceof CloudError&&error.status===401)invalidateSession(active);
   throw error;
  }
 });},
 signOut(){return run(async()=>{
  const active=session;
  if(!active)return;
  if(!client!.browserSession)clearSession();
  try{await client!.logout(active);invalidateSession(active);message.value='Signed out.';}
  catch(error){
   if(client!.browserSession){
    if(error instanceof CloudError&&error.status===401){
     invalidateSession(active);
     message.value='This session is no longer active in this app.';
    }else message.value='Sign-out couldn’t be confirmed. Reconnect and try again.';
   }else message.value='Signed out locally. Server revocation could not be confirmed; the session will expire.';
  }
 });}
};
