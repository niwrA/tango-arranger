import {readonly,ref} from 'vue';
import {interpretOfflineLaunch} from './domain/offlineLaunchCapabilities';

type State='unsupported'|'preparing'|'ready'|'not-ready';
const state=ref<State>('unsupported');
export const offlineLaunch=readonly(state);

/** Storage readiness is a reply from the active worker, not a localStorage flag. */
export function startOfflineLaunch(){
 if(!import.meta.env.PROD||!window.isSecureContext||!('serviceWorker' in navigator))return;
 const service=navigator.serviceWorker;
 const build=import.meta.env.VITE_APP_BUILD_SHA??'';
 state.value='preparing';
 let sequence=0;
 const refresh=()=>{
  const id=++sequence,worker=service.controller;
  if(!worker)return;
  const channel=new MessageChannel();
  const finish=(next:State)=>{
   clearTimeout(timer);channel.port1.close();
   if(id===sequence)state.value=next;
  };
  const timer=setTimeout(()=>finish('not-ready'),2500);
  channel.port1.onmessage=event=>finish(interpretOfflineLaunch({
   activeBuildMatches:event.data?.build===build,
   allRequiredFilesPresent:event.data?.complete===true,
  }).state);
  try{worker.postMessage('tango-offline-launch-status',[channel.port2]);}
  catch{finish('not-ready');}
 };
 service.addEventListener('controllerchange',refresh);
 window.addEventListener('pageshow',refresh);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});
 window.addEventListener('online',()=>{
  void service.getRegistration().then(registration=>registration?.update()).catch(()=>{});
  refresh();
 });
 void service.register('/tango-offline-worker.js',{scope:'/',updateViaCache:'none'}).then(registration=>{
  const observe=(worker:ServiceWorker|null)=>{
   worker?.addEventListener('statechange',()=>{
    if(worker.state==='redundant'&&!service.controller)state.value='not-ready';
    else if(worker.state==='activated')refresh();
   });
  };
  observe(registration.installing);
  registration.addEventListener('updatefound',()=>observe(registration.installing));
  refresh();
 }).catch(()=>{if(!service.controller)state.value='not-ready';else refresh();});
}
