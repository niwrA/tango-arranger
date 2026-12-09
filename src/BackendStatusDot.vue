<script setup lang="ts">
import {computed,onMounted,onBeforeUnmount,ref} from 'vue';
import {backendStatusUrl,probeBackend,type BackendAvailability} from './backendAvailability';

const endpoint=backendStatusUrl(import.meta.env.VITE_BACKEND_ORIGIN);
const status=ref<BackendAvailability>(endpoint?'checking':'unconfigured');
const description=computed(()=>status.value==='available'
  ?'Cloud service reachable · connectivity only, not synchronization status'
  :status.value==='checking'?'Checking optional cloud service'
  :'Cloud service not currently reachable · local editing still available');
const CHECK_INTERVAL_MS=60_000;
let active:AbortController|null=null;
let retryTimer:number|undefined;
let lastCheck=0;
let disposed=false;
function cancelRetry(){
  if(retryTimer===undefined)return;
  window.clearTimeout(retryTimer);
  retryTimer=undefined;
}
async function check(force=false){
  if(!endpoint||disposed||document.visibilityState==='hidden')return;
  if(!navigator.onLine){offline();return;}
  if(active)return;
  const remaining=CHECK_INTERVAL_MS-(Date.now()-lastCheck);
  if(!force&&remaining>0){
    // Refocus should still refresh once the cooldown ends, even without another event.
    if(retryTimer===undefined)retryTimer=window.setTimeout(()=>{
      retryTimer=undefined;
      void check();
    },remaining);
    return;
  }
  cancelRetry();
  lastCheck=Date.now();
  const controller=new AbortController();
  active=controller;
  const timer=window.setTimeout(()=>controller.abort(),5_000);
  try{
    const available=await probeBackend(endpoint,controller.signal);
    if(!disposed&&active===controller)status.value=available?'available':'unavailable';
  }finally{
    window.clearTimeout(timer);
    if(active===controller)active=null;
  }
}
function offline(){
  cancelRetry();
  active?.abort();
  active=null;
  if(endpoint)status.value='unavailable';
}
function online(){void check(true);}
function visible(){
  if(document.visibilityState==='hidden')cancelRetry();
  else void check();
}
onMounted(()=>{
  if(!endpoint)return;
  void check(true);
  window.addEventListener('online',online);
  window.addEventListener('offline',offline);
  window.addEventListener('focus',visible);
  document.addEventListener('visibilitychange',visible);
});
onBeforeUnmount(()=>{
  disposed=true;
  cancelRetry();
  active?.abort();
  active=null;
  window.removeEventListener('online',online);
  window.removeEventListener('offline',offline);
  window.removeEventListener('focus',visible);
  document.removeEventListener('visibilitychange',visible);
});
</script>

<template>
  <span v-if="status!=='unconfigured'" class="backend-status-dot" :data-state="status"
    role="img" :aria-label="description" :title="description">
    <span aria-hidden="true" class="backend-status-mark">{{status==='available'?'✓':status==='checking'?'·':'–'}}</span>
  </span>
</template>

<style scoped>
.backend-status-dot{display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;margin-inline-start:.35em;width:.8rem;height:.8rem;border:1px solid currentColor;border-radius:50%;color:inherit;opacity:.65;font-size:.57rem;line-height:1;font-weight:700;flex:none}
.backend-status-dot[data-state="available"]{color:#23864c;opacity:1}
:global(.dark) .backend-status-dot[data-state="available"]{color:#63c68d}
.backend-status-mark{line-height:1}
</style>
