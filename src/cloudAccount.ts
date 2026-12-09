import {readonly,ref,shallowRef} from 'vue';
import {backendStatusUrl} from './backendAvailability';
import {CloudClient,CloudError,consumeLoginFragment,type CloudSession,type CloudComposition} from './cloudClient';

const origin=import.meta.env.VITE_BACKEND_ORIGIN;
const client=origin&&backendStatusUrl(origin)?new CloudClient(origin):null;
const busy=ref(false), pending=ref(false), expiresAt=ref<string|null>(null), message=ref('');
const library=shallowRef<CloudComposition[]|null>(null);
// Bearer and unredeemed link exist only in this module's memory, not browser storage or reactive state.
let session:CloudSession|null=null, link:string|null=null;
let expiryTimer:ReturnType<typeof setTimeout>|undefined;
function clearSession(){
 session=null;expiresAt.value=null;library.value=null;
 if(expiryTimer!==undefined)clearTimeout(expiryTimer);
 expiryTimer=undefined;
}
function installSession(value:CloudSession){
 clearSession();session=value;expiresAt.value=value.expiresAt;
 const expire=()=>{
  if(session!==value)return;
  const remaining=Date.parse(value.expiresAt)-Date.now();
  if(remaining>0){expiryTimer=setTimeout(expire,Math.min(remaining,2_147_483_647));return;}
  clearSession();message.value='Session expired. Sign in again if you want to use the cloud library.';
 };
 expire();
}
export function captureCloudLogin(){
 const token=consumeLoginFragment(window.location,window.history);
 if(client&&token){link=token;pending.value=true;}
}
function explain(error:unknown):string{
 if(error instanceof CloudError){
  if(error.status===503)return 'Cloud sign-in or service is not currently enabled or available.';
  if(error.status===429)return 'Too many requests. Try again after at least a minute.';
  if(error.status===401)return 'This link or session is no longer valid. Request a new sign-in link.';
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
export const cloudAccount={
 configured:!!client,busy:readonly(busy),pending:readonly(pending),expiresAt:readonly(expiresAt),message:readonly(message),library:readonly(library),
 requestLink(email:string){return run(async()=>{
  await client!.requestLink(email);
  message.value='If this email has an invitation, a sign-in link may arrive shortly.';
 });},
 dismissLink(){if(!busy.value){link=null;pending.value=false;}},
 confirmLink(){return run(async()=>{
  const token=link;
  link=null;pending.value=false;
  if(!token)return;
  // A new sign-in never silently mixes data from an earlier account.
  clearSession();
  installSession(await client!.redeem(token));
  message.value='Signed in for this tab. Local songs are unchanged.';
 });},
 refreshLibrary(){return run(async()=>{
  const active=session;
  if(!active)return;
  try{
   const items=await client!.library(active);
   if(session===active)library.value=items;
  }catch(error){
   if(error instanceof CloudError&&error.status===401&&session===active)clearSession();
   throw error;
  }
 });},
 signOut(){return run(async()=>{
  const active=session;
  clearSession();
  if(!active)return;
  try{await client!.logout(active);message.value='Signed out.';}
  catch{message.value='Signed out locally. Server revocation could not be confirmed; the session will expire.';}
 });}
};
