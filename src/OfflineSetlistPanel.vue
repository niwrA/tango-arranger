<script setup lang="ts">
import AppIcon from './AppIcon.vue';
import LibraryStatus from './LibraryStatus.vue';
import {computed,onMounted,ref,watch} from 'vue';
import {importOfflineSetlist,saveOfflineSetlist,listOfflineSetlists,readOfflineSetlist,removeOfflineSetlist,type OfflineSetlist,type OfflineSetlistSummary} from './offlineSetlists';
const props=defineProps<{disabled?:boolean;revision?:number}>();
const emit=defineEmits<{open:[set:OfflineSetlist,activity:'practice'|'perform']}>();
const sets=ref<OfflineSetlistSummary[]>([]),busy=ref(false),notice=ref('');
const picker=ref<HTMLInputElement|null>(null);
const versionKey=(set:OfflineSetlistSummary)=>[set.manifest.bandId,set.manifest.setlistId,set.manifest.revision].join(':');
const savedCopiesByRevision=computed(()=>{
 const counts=new Map<string,number>();
 for(const set of sets.value){const key=versionKey(set);counts.set(key,(counts.get(key)??0)+1);}
 return counts;
});
async function refresh(){sets.value=await listOfflineSetlists();}
async function run(action:()=>Promise<void>){
 if(busy.value||props.disabled)return;
 busy.value=true;notice.value='';
 try{await action();}catch(e){notice.value=e instanceof Error?e.message:'Offline setlist operation failed.';}finally{busy.value=false;}
}
function refreshFromStorage(){void refresh().catch(()=>{notice.value='Offline setlist storage is unavailable.';});}
onMounted(refreshFromStorage);
watch(()=>props.revision,refreshFromStorage);
function importFile(event:Event){
 const input=event.target as HTMLInputElement,file=input.files?.[0];input.value='';
 if(!file)return;
 void run(async()=>{const set=await importOfflineSetlist(file);const added=await saveOfflineSetlist(set);await refresh();notice.value=added?'Verified setlist saved on this device. You can open it without signing in once Tango Arranger is running.':'Setlist already saved on this device.';});
}
function open(id:string,activity:'practice'|'perform'){void run(async()=>{const set=await readOfflineSetlist(id);if(!set)throw Error('Setlist is no longer available.');emit('open',set,activity);});}
function remove(set:OfflineSetlistSummary){if(window.confirm('Remove this offline setlist? Previously opened local song copies will remain.'))void run(async()=>{await removeOfflineSetlist(set.id);await refresh();});}
</script>
<template>
 <section class="editor offline-setlists" aria-labelledby="offline-setlists-title">
  <h2 id="offline-setlists-title">Offline setlists</h2>
  <p>Each new Practice or Perform run starts from the saved archive and creates editable copies in My songs as needed. Edits do not change the archive. Flexible programmes include breaks, announcements and pieces without a score; linked recordings require a connection.</p>
  <p>Open Tango Arranger while connected before going offline. When Home says “Ready for offline launch”, you can reopen the app and use setlists saved on this device. If you need sound, try playback while connected first; sample libraries are not downloaded by offline setup.</p>
  <input ref="picker" hidden type="file" accept=".zip,application/zip" @change="importFile"/>
  <button type="button" class="secondary" :disabled="busy||disabled" @click="picker?.click()"><AppIcon name="archive"/> Import setlist archive</button>
  <div v-for="set in sets" :key="set.id" class="home-song-row">
   <div><strong>{{set.manifest.name}}</strong><small><LibraryStatus state="offline" label="Saved on this device"/></small><small>Revision {{set.manifest.revision}} · {{set.manifest.version===2?set.manifest.entries.length+' entries · '+set.manifest.songs.length+' scored pieces':set.manifest.songs.length+' songs'}} · {{new Date(set.importedAt).toLocaleDateString()}}</small><small v-if="(savedCopiesByRevision.get(versionKey(set))??0)>1"><LibraryStatus state="different" :label="'Different saved copy · '+set.id.slice(0,12)"/></small></div>
   <div class="home-actions">
    <button type="button" class="secondary" :disabled="busy||disabled" @click="open(set.id,'practice')">Practice setlist</button>
    <button type="button" class="secondary" :disabled="busy||disabled" @click="open(set.id,'perform')">Perform setlist</button>
    <button type="button" class="secondary" :disabled="busy||disabled" @click="remove(set)">Remove archive</button>
   </div>
  </div>
  <p v-if="busy" role="status">Reading offline setlist…</p><p v-if="notice" role="status">{{notice}}</p>
 </section>
</template>
<style scoped>
.offline-setlists{display:grid;gap:.65rem}
.offline-setlists>button{justify-self:start}
</style>
