<script setup lang="ts">
import {ref} from 'vue';
import CloudBandPanel from './CloudBandPanel.vue';
import type {Project} from './music';
import {exportProjectZip,download} from './io';
import type {CloudComposition} from './cloudClient';
import {cloudAccount as account} from './cloudAccount';
const props=defineProps<{currentProject?:Project}>();
const {configured,busy,pending,expiresAt,message,library,pendingCopyTitle,sessionGeneration}=account;
function saveCurrentCopy(){
 if(!props.currentProject)return;
 const project=JSON.parse(JSON.stringify(props.currentProject)) as Project;
 void account.saveCopy(project.title.trim()||'Untitled tango',()=>exportProjectZip(project));
}
function downloadCopy(song:CloudComposition){
 const name=song.title.replace(/[^\p{L}\p{N}._-]+/gu,'-').replace(/^\.+/,'').slice(0,100)||'tango';
 void account.downloadComposition(song,bytes=>download(bytes,name+'-r'+song.revision+'.tango.zip'));
}
const email=ref('');
async function requestLink(){
 const address=email.value;
 email.value='';
 await account.requestLink(address);
}
</script>

<template>
 <section v-if="configured" class="editor cloud-account-panel" aria-labelledby="cloud-account-title">
  <h2 id="cloud-account-title">Personal cloud library</h2>
  <p>Optional. Local songs are never uploaded automatically. Save a separate cloud copy explicitly.</p>
  <div v-if="pending" class="cloud-account-actions">
   <p>Confirm this sign-in link to open your private cloud library.</p>
   <button type="button" class="primary" :disabled="busy" @click="account.confirmLink()">Confirm sign-in</button>
   <button type="button" class="secondary" :disabled="busy" @click="account.dismissLink()">Cancel</button>
  </div>
  <template v-else-if="expiresAt">
   <p>Signed in for this tab. Reloading or closing it clears your local session.</p>
   <div class="cloud-account-actions">
    <button type="button" class="secondary" :disabled="busy" @click="account.refreshLibrary()">Refresh cloud library</button>
    <button type="button" class="secondary" :disabled="busy" @click="account.signOut()">Sign out</button>
   </div>
   <div v-if="pendingCopyTitle" class="cloud-account-actions">
    <p>Unacknowledged cloud copy: {{pendingCopyTitle}}. Retry uses the same operation and bytes.</p>
    <button type="button" class="secondary" :disabled="busy" @click="account.retryCopy()">Retry cloud copy</button>
    <button type="button" class="secondary" :disabled="busy" @click="account.discardCopy()">Discard retry</button>
   </div>
   <div v-else-if="currentProject" class="cloud-account-actions">
    <button type="button" class="secondary" :disabled="busy" @click="saveCurrentCopy()">Save current song as cloud copy</button>
    <small>Creates a new independent copy of {{currentProject.title||'Untitled tango'}}.</small>
   </div>
   <template v-if="library!==null">
    <p v-if="!library.length">Your cloud library is empty.</p>
    <ul v-else class="cloud-song-list"><li v-for="song in library" :key="song.id"><span>{{song.title}} · revision {{song.revision}}</span><button type="button" class="secondary" :disabled="busy" :aria-label="'Download cloud copy of '+song.title" @click="downloadCopy(song)">Download project</button></li></ul>
   </template>
   <CloudBandPanel :key="sessionGeneration"/>
  </template>
  <form v-else class="cloud-account-actions" @submit.prevent="requestLink">
   <label>Email <input v-model="email" type="email" autocomplete="email" required maxlength="254" :disabled="busy"/></label>
   <button type="submit" class="secondary" :disabled="busy">Request sign-in link</button>
  </form>
  <p v-if="busy" role="status">Contacting the cloud service…</p>
  <p v-if="message" role="status">{{message}}</p>
 </section>
</template>

<style scoped>
.cloud-account-panel{margin-block:1rem}
.cloud-account-actions{display:flex;align-items:end;gap:.6rem;flex-wrap:wrap}
.cloud-account-actions p{flex-basis:100%}
.cloud-account-actions label{display:grid;gap:.25rem;flex:1;min-width:12rem}
.cloud-account-actions input{width:100%;min-width:0}
.cloud-song-list{list-style:none;padding:0;display:grid;gap:.5rem}.cloud-song-list li{display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap}
</style>
