<script setup lang="ts">
import AppIcon from './AppIcon.vue';
import LibraryStatus from './LibraryStatus.vue';
import {computed,ref,shallowRef,watch} from 'vue';
import {matchesLibraryQuery} from './domain/librarySearch';
import type {CanonicalPublishSelection} from './cloudBands';
import CloudBandPanel from './CloudBandPanel.vue';
import MusicCataloguePanel from './MusicCataloguePanel.vue';
import type {Project} from './music';
import {exportProjectZip,download} from './io';
import type {CloudComposition} from './cloudClient';
import {cloudAccount as account} from './cloudAccount';
const props=defineProps<{currentProject?:Project;view:'account'|'songs'|'bands'|'manage'|'setlists';personalQuery:string;bandQuery:string;openCopy:(bytes:Blob)=>Promise<void>;publishSourceId:string}>();
const emit=defineEmits<{offlineSaved:[];publishSong:[id:string];publishSourceConsumed:[];openBandView:[view:'bands'|'manage'|'setlists'];'update:bandQuery':[query:string];'update:personalQuery':[query:string]}>();
const {configured,busy,pending,expiresAt,message,browserSession,restoreUnavailable,library,pendingCopyTitle,sessionGeneration,canInviteUser,codePending,confirmationPending}=account;
const bandPanel=ref<InstanceType<typeof CloudBandPanel>|null>(null);
function confirmProgrammeDeparture(){return bandPanel.value?.confirmReplaceSet()??true;}
defineExpose({confirmProgrammeDeparture});
const canonicalSource=shallowRef<CanonicalPublishSelection|null>(null);
const visibleCloudSongs=computed(()=>(library.value??[]).filter(song=>matchesLibraryQuery(song.title,props.personalQuery)));
watch(sessionGeneration,()=>{canonicalSource.value=null;},{flush:'sync'});
watch(()=>props.publishSourceId,id=>{if(id)canonicalSource.value=null;});
function shareRevision(source:CanonicalPublishSelection){
 emit('publishSourceConsumed');
 canonicalSource.value=source;
 emit('openBandView','bands');
}
function saveCurrentCopy(){
 if(!props.currentProject)return;
 const project=JSON.parse(JSON.stringify(props.currentProject)) as Project;
 void account.saveCopy(project.title.trim()||'Untitled tango',()=>exportProjectZip(project));
}
function downloadCopy(song:CloudComposition){
 const name=song.title.replace(/[^\p{L}\p{N}._-]+/gu,'-').replace(/^\.+/,'').slice(0,100)||'tango';
 void account.downloadComposition(song,bytes=>download(bytes,name+'-r'+song.revision+'.tango.zip'));
}
function openSong(song:CloudComposition){void account.downloadComposition(song,props.openCopy,true);}
async function retryPendingCopy(){
 const generation=sessionGeneration.value;
 const receipt=await account.retryCopy();
 if(receipt?.purpose==='band'&&generation===sessionGeneration.value&&props.view==='songs')emit('publishSong',receipt.saved.id);
}
const email=ref('');
const code=ref('');
async function confirmCode(){
 const value=code.value;
 code.value='';
 await account.confirmCode(value);
}
const invitedEmail=ref('');
async function inviteUser(){
 const address=invitedEmail.value;
 invitedEmail.value='';
 await account.inviteUser(address);
}
async function requestLink(){
 const address=email.value;
 email.value='';
 await account.requestLink(address);
}
</script>

<template>
 <section v-if="configured" class="editor cloud-account-panel" aria-labelledby="cloud-account-title">
  <h2 id="cloud-account-title" :class="{'library-sr-only':view!=='account'&&view!=='songs'&&!!expiresAt}">{{view==='account'?'Account':view==='bands'?'Band workspace':view==='manage'?'Manage bands':view==='setlists'?'Setlists':'Personal cloud library'}}</h2>
  <div v-if="pending" class="cloud-account-actions">
   <p>Confirm this sign-in link to open your private cloud library.</p>
   <button type="button" class="primary" :disabled="busy" @click="account.confirmLink()">Confirm sign-in</button>
   <button type="button" class="secondary" :disabled="busy" @click="account.dismissLink()">Cancel</button>
  </div>
  <template v-else-if="expiresAt">
   <div v-show="view==='account'">
   <p v-if="browserSession">Signed in until {{new Date(expiresAt).toLocaleString()}} on this app or browser.</p>
   <p v-else>Signed in on this app or tab. Reloading or closing it clears the session.</p>
   <div class="cloud-account-actions">
    <button type="button" class="secondary" :disabled="busy" @click="account.signOut()">Sign out</button>
   </div>
   <details v-if="canInviteUser" :key="sessionGeneration" class="cloud-invite-user">
    <summary>Invite someone to Tango Arranger</summary>
    <p>Invite a new user without adding them to a band. They will receive access only after verifying their email.</p>
    <form class="cloud-account-actions" @submit.prevent="inviteUser">
     <label>Invitee email <input v-model="invitedEmail" type="email" required maxlength="254" :disabled="busy"/></label>
     <button type="submit" class="secondary" :disabled="busy">Invite user</button>
    </form>
   </details>
   </div>
   <div v-show="view==='songs'">
   <MusicCataloguePanel :key="sessionGeneration" :visible="view==='songs'" :query="personalQuery" @update:query="emit('update:personalQuery',$event)" :current-project="currentProject" :open-copy="openCopy" @publish-revision="shareRevision"/>
   <div class="cloud-copy-toolbar"><h3>Private copies</h3><button type="button" class="secondary icon-action" :disabled="busy" aria-label="Refresh cloud library" title="Refresh cloud library" @click="account.refreshLibrary()"><AppIcon name="refresh-cw"/></button></div>
   <div v-if="pendingCopyTitle" class="cloud-account-actions">
    <p><LibraryStatus state="pending" :label="'Unacknowledged cloud copy: '+pendingCopyTitle"/>. Retry uses the same operation and bytes.</p>
    <button type="button" class="secondary" :disabled="busy" @click="retryPendingCopy()">Retry cloud copy</button>
    <button type="button" class="secondary" :disabled="busy" @click="account.discardCopy()">Discard retry</button>
   </div>
   <div v-else-if="currentProject" class="cloud-account-actions">
    <button type="button" class="secondary" :disabled="busy" @click="saveCurrentCopy()"><AppIcon name="cloud"/> Save current song as cloud copy</button>
    <small>Creates a new independent copy of {{currentProject.title||'Untitled tango'}}.</small>
   </div>
   <template v-if="library!==null">
    <p v-if="!library.length">Your cloud library is empty.</p>
    <p v-else-if="!visibleCloudSongs.length">No matching private copies.</p><ul v-else class="cloud-song-list"><li v-for="song in visibleCloudSongs" :key="song.id"><span class="cloud-song-identity"><strong>{{song.title}} · revision {{song.revision}}</strong><small><LibraryStatus state="cloud" label="Private cloud copy"/></small></span><button type="button" class="primary" :disabled="busy" :aria-label="'Open cloud copy of '+song.title" @click="openSong(song)">Open local copy</button><button type="button" class="secondary" :disabled="busy" :aria-label="'Publish '+song.title+' to band'" @click="emit('publishSong',song.id)">Publish to band</button><button type="button" class="secondary" :disabled="busy" :aria-label="'Download cloud copy of '+song.title" @click="downloadCopy(song)">Download project</button></li></ul>
   </template>
   </div>
   <CloudBandPanel ref="bandPanel" v-show="view==='bands'||view==='manage'||view==='setlists'" :key="sessionGeneration" :visible="view==='bands'||view==='manage'||view==='setlists'" :view="view==='setlists'?'setlists':view==='manage'?'manage':'bands'" :repertoire-query="bandQuery" @update:repertoire-query="emit('update:bandQuery',$event)" :open-copy="openCopy" :publish-source-id="publishSourceId" :canonical-source="canonicalSource" @canonical-source-consumed="canonicalSource=null" @publish-source-consumed="emit('publishSourceConsumed')" @offline-saved="emit('offlineSaved')" @open-band-view="emit('openBandView',$event)"/>
  </template>
  <form v-else-if="codePending" class="cloud-account-actions" @submit.prevent="confirmCode">
   <p>In the installed app? Enter the 8-digit code from your email instead of opening the link.</p>
   <label>Sign-in code <input v-model="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required :disabled="busy"/></label>
   <button type="submit" class="primary" :disabled="busy">Confirm code</button>
   <button type="button" class="secondary" :disabled="busy" @click="code='';account.restartCode()">Start over</button>
  </form>
  <form v-else-if="!confirmationPending" class="cloud-account-actions" @submit.prevent="requestLink">
   <label>Email <input v-model="email" type="email" autocomplete="email" required maxlength="254" :disabled="busy"/></label>
   <button type="submit" class="secondary" :disabled="busy">Request sign-in link</button>
  </form>
  <p v-if="!expiresAt&&!pending&&!codePending&&!confirmationPending">Sign in to access your cloud songs and bands. Local songs remain available without an account.</p>
  <button v-if="restoreUnavailable&&!expiresAt&&!pending&&!codePending" type="button" class="secondary" :disabled="busy" @click="account.restore()">Check existing sign-in</button>
  <p v-if="busy" role="status">Contacting the cloud service…</p>
  <p v-if="message" role="status">{{message}}</p>
 </section>
</template>

<style scoped>
.cloud-account-panel{margin-block:1rem}
.cloud-invite-user{margin-block:1rem}.cloud-invite-user summary{cursor:pointer}
.cloud-account-actions{display:flex;align-items:end;gap:.6rem;flex-wrap:wrap}
.cloud-account-actions p{flex-basis:100%}
.cloud-account-actions label{display:grid;gap:.25rem;flex:1;min-width:12rem}
.cloud-account-actions input{width:100%;min-width:0}
.cloud-song-list{list-style:none;padding:0;display:grid;gap:.5rem}.cloud-song-list li{display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap}
.cloud-song-list li{padding:14px;border:1px solid color-mix(in srgb,currentColor 17%,transparent);border-radius:13px;background:color-mix(in srgb,currentColor 3%,transparent)}
.cloud-song-identity{flex:1 1 180px;min-width:0;overflow-wrap:anywhere;display:grid;gap:4px}
.cloud-song-identity small{opacity:.75}
@media(max-width:600px){.cloud-song-list li button{flex:1 1 auto}}
</style>
