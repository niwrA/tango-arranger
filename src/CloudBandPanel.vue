<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,shallowRef,watch} from 'vue';
import JSZip from 'jszip';
import {download} from './io';
import {importOfflineSetlist,saveOfflineSetlist,listOfflineSetlists,type OfflineSetlistSummary} from './offlineSetlists';
import {cloudAccount as account} from './cloudAccount';
import {CloudError,type BandCommand,type BandCommandType} from './cloudClient';
import {bandCommand,parseBand,parseBands,parseInvitations,parseLibrary,parseMembers,parseSong,parseSetlist,musicalReferenceUrl,type ProgrammeEntry,type BandSummary,type BandInvitation,type BandLibrary,type BandMember,type BandRole,type BandSong,type BandSetlist} from './cloudBands';

import {programmeSaveRecovery} from './domain/programmeSaveRecovery';
import {planProgrammeReview,type ProgrammeReviewRow} from './domain/libraryCapabilities';

const props=defineProps<{visible:boolean;openCopy:(bytes:Blob)=>Promise<void>;publishSourceId:string}>();
const emit=defineEmits<{offlineSaved:[];publishSourceConsumed:[]}>();
const offlineSets=shallowRef<OfflineSetlistSummary[]|null>(null);
const bands=shallowRef<BandSummary[]|null>(null),invitations=shallowRef<BandInvitation[]>([]);
const selected=ref(''),library=shallowRef<BandLibrary|null>(null),members=ref<BandMember[]>([]);
const busy=ref(false),notice=ref(''),tab=ref<'repertoire'|'setlists'|'members'>('repertoire');
const pending=shallowRef<{command:BandCommand;description:string}|null>(null);
const bandName=ref(''),founderRole=ref('');
const inviteEmail=ref(''),inviteName=ref(''),inviteRole=ref<BandRole>('member'),inviteMusicalRole=ref('');
const sourceId=ref(''),setName=ref(''),setId=ref(''),setRevision=ref(0),setEntries=ref<ProgrammeEntry[]>([]),addSongId=ref('');
const supportsProgrammes=ref(false),editingRich=ref(false),setConflict=ref(false);
const roles:BandRole[]=['member','publisher','admin'];
const canPublish=computed(()=>library.value?.band.role==='publisher'||library.value?.band.role==='admin');
const isAdmin=computed(()=>library.value?.band.role==='admin');
const controller=new AbortController();
let disposed=false;
onBeforeUnmount(()=>{disposed=true;controller.abort();});
async function refreshOffline(){
 try{const sets=await listOfflineSetlists();if(!disposed)offlineSets.value=sets;}
 catch{if(!disposed)offlineSets.value=null;}
}
onMounted(()=>{void refreshOffline();});
watch(()=>props.visible,visible=>{if(visible){void refreshOffline();if(!bands.value&&!busy.value)void refresh();}},{immediate:true});
watch(()=>props.publishSourceId,id=>{if(id){sourceId.value=id;tab.value='repertoire';}},{immediate:true});
function offlineStatus(set:BandSetlist){
 const versions=offlineSets.value?.filter(item=>item.manifest.bandId===set.bandId&&item.manifest.setlistId===set.id);
 if(!versions?.length)return '';
 const exact=set.entries===undefined&&versions.some(item=>item.manifest.revision===set.revision&&item.manifest.name===set.name&&
  item.manifest.songs.length===set.songIds.length&&item.manifest.songs.every((offline,index)=>{
   const publication=set.songIds[index];
   const online=publicationsById.value.get(publication);
   return offline.id===publication&&offline.title===online?.title&&offline.sha256===online.attachment.sha256.toLowerCase();
  }));
 if(exact)return 'Saved offline · revision '+set.revision;
 if(versions.some(item=>item.manifest.revision===set.revision))return 'Offline copy differs from cloud revision '+set.revision;
 return 'Offline revision '+Math.max(...versions.map(item=>item.manifest.revision))+' · cloud revision '+set.revision;
}
function explain(error:unknown){
 if(error instanceof CloudError){
  if(error.status===401)return 'Sign in again.';
  if(error.status===403)return 'You do not have permission for this operation.';
  if(error.status===404)return 'This invitation, band or song is no longer available.';
  if(error.status===409)return 'The cloud state changed. Refresh and review before creating another operation.';
  if(error.status===413)return 'The programme is too large. Shorten notes or reference links.';
  if(error.status===400)return 'The programme or other request is invalid. Review the entered values.';
  if(error.status===429)return 'Request limit reached. Try again after at least a minute.';
  if(error.code==='attachment_mismatch')return 'Downloaded bytes did not match the published arrangement. Nothing was saved.';
 }
 return 'The band request could not be completed. Local songs are unchanged.';
}
async function run(action:()=>Promise<void>){
 if(busy.value||disposed)return;
 busy.value=true;notice.value='';
 try{await action();}
 catch(error){if(!disposed)notice.value=explain(error);}
 finally{busy.value=false;}
}
async function request(type:BandCommandType,payload:object={}){
 return account.bandCommand(bandCommand(type,payload),controller.signal);
}
async function loadOverview(){
 const [b,i]=await Promise.all([request('GetBands'),request('GetBandInvitations')]);
 if(disposed)return;
 bands.value=parseBands(b);invitations.value=parseInvitations(i);
 if(selected.value&&!bands.value.some(x=>x.id===selected.value)){selected.value='';library.value=null;members.value=[];}
}
// Compare the editable content, not whether the editor has been opened.
const setSnapshot=()=>JSON.stringify([setName.value,setEntries.value]);
let savedSetSnapshot=setSnapshot();
const hasUnsavedSet=()=>setSnapshot()!==savedSetSnapshot;
function confirmReplaceSet(){
 return !hasUnsavedSet()||window.confirm('Discard unsaved setlist changes? Choose Cancel to keep editing.');
}
function resetSet(){
 setName.value='';setId.value='';setRevision.value=0;setEntries.value=[];addSongId.value='';editingRich.value=false;setConflict.value=false;
 savedSetSnapshot=setSnapshot();
}
function newSet(){if(confirmReplaceSet())resetSet();}
async function loadBand(id:string){
 if(!id)return;
 const loadLibrary=async()=>{
  try{return {data:await request('GetBandLibraryV2',{bandId:id}),rich:true};}
  catch(error){
   if(!(error instanceof CloudError)||error.code!=='unknown_message_type')throw error;
   return {data:await request('GetBandLibrary',{bandId:id}),rich:false};
  }
 };
 const [l,m]=await Promise.all([loadLibrary(),request('GetBandMembers',{bandId:id})]);
 if(disposed||selected.value!==id)return;
 library.value=parseLibrary(l.data,id);members.value=parseMembers(m);supportsProgrammes.value=l.rich;
 if(props.publishSourceId){sourceId.value=props.publishSourceId;tab.value='repertoire';}
}
function chooseBand(event:Event){
 const select=event.target as HTMLSelectElement;
 const id=select.value;
 if(id===selected.value)return;
 if(busy.value||pending.value||!confirmReplaceSet()){select.value=selected.value;return;}
 selected.value=id;library.value=null;members.value=[];sourceId.value=props.publishSourceId;tab.value='repertoire';resetSet();
 if(id)void run(()=>loadBand(id));
}
async function refresh(){await run(async()=>{await loadOverview();if(!selected.value&&!hasUnsavedSet()&&bands.value?.length===1)selected.value=bands.value[0].id;if(selected.value)await loadBand(selected.value);});}
async function sendPending(){
 const operation=pending.value;
 if(!operation)return;
 const type=operation.command.type;
 let result:unknown;
 try{result=await account.bandCommand(operation.command,controller.signal);}
 catch(error){
  if(disposed||pending.value!==operation)return;
  if(type==='SaveBandSetlist'||type==='SaveBandProgramme'){
   const evidence=error instanceof CloudError&&error.status===409&&error.code==='revision_conflict'?'stale-revision':'unacknowledged';
   if(!programmeSaveRecovery(evidence).retrySameOperation){
    pending.value=null;setConflict.value=true;
    notice.value='Someone saved another revision. Your draft is still here; nothing was overwritten.';
    return;
   }
  }
  throw error;
 }
 if(disposed||pending.value!==operation)return;
 if(type==='CreateBand'||type==='AcceptBandInvitation'){
  const band=parseBand(result);
  selected.value=band.id;library.value=null;members.value=[];resetSet();
 }else if(type==='PublishBandSong'){parseSong(result);sourceId.value='';emit('publishSourceConsumed');}
 else if(type==='SaveBandSetlist'||type==='SaveBandProgramme'){
  const set=parseSetlist(result);setId.value=set.id;setRevision.value=set.revision;editingRich.value=set.entries!==undefined;setConflict.value=false;
  savedSetSnapshot=setSnapshot();
 }
 pending.value=null;
 if(type==='CreateBand'){bandName.value='';founderRole.value='';}
 if(type==='InviteBandMember'){inviteEmail.value='';inviteName.value='';inviteMusicalRole.value='';}
 notice.value=operation.description+' completed.'+(type==='InviteBandMember'?' Email delivery is not guaranteed. The recipient can sign in to accept.':'');
 // A refresh failure must not make an acknowledged write appear unacknowledged.
 try{await loadOverview();if(selected.value)await loadBand(selected.value);}
 catch{if(!disposed)notice.value+=' Refresh the workspace to see the latest state.';}
}
function mutate(type:BandCommandType,payload:object,description:string,revision?:number){
 if(pending.value||busy.value)return;
 if((type==='CreateBand'||type==='AcceptBandInvitation')&&!confirmReplaceSet())return;
 pending.value={command:bandCommand(type,payload,revision),description};
 void run(sendPending);
}
function discardPending(){
 if(busy.value)return;
 pending.value=null;notice.value='Retry discarded locally. Refresh before making another change; the server may already have committed it.';
}
function createBand(){
 if(!bandName.value.trim())return;
 mutate('CreateBand',{bandId:crypto.randomUUID(),name:bandName.value.trim(),musicalRole:founderRole.value.trim()||null},'Create band');
}
function invite(){
 if(!isAdmin.value||!inviteEmail.value.trim())return;
 mutate('InviteBandMember',{bandId:selected.value,email:inviteEmail.value.trim(),role:inviteRole.value,musicalRole:inviteMusicalRole.value.trim()||null,displayName:inviteName.value.trim()||null},'Invite musician');
}
function changeMember(member:BandMember){
 if(!isAdmin.value)return;
 mutate('ChangeBandMember',{bandId:selected.value,...member},'Update member');
}
function publish(){
 const source=account.library.value?.find(s=>s.id===sourceId.value);
 if(!canPublish.value||!source)return;
 mutate('PublishBandSong',{bandId:selected.value,songId:crypto.randomUUID(),sourceId:source.id,sourceRevision:source.revision},'Publish song');
}
function newEntry(publicationId:string|null=null):ProgrammeEntry{
 return {id:crypto.randomUUID(),title:publicationId?songTitle(publicationId):'',kind:'piece',publicationId,references:[],notes:null,rhythm:null,bpm:null,countInBy:null,countInMeasures:null,upbeatBeats:null,breakMinutes:null};
}
function addSongToDraft(song:BandSong){
 if(!canPublish.value||busy.value||pending.value||setEntries.value.length>=100)return;
 setEntries.value.push(newEntry(song.id));tab.value='setlists';
 notice.value=setName.value.trim()?'Added to setlist draft: '+setName.value.trim()+'. Save the setlist to publish the change.':'Added to the unnamed setlist draft. Save the setlist to publish the change.';
}
function addPublishedSong(){
 if(!addSongId.value||setEntries.value.length>=100)return;
 setEntries.value.push(newEntry(addSongId.value));addSongId.value='';
}
function editSet(set:BandSetlist){
 if(!confirmReplaceSet())return;
 setName.value=set.name;setId.value=set.id;setRevision.value=set.revision;editingRich.value=set.entries!==undefined;setConflict.value=false;
 setEntries.value=set.entries?JSON.parse(JSON.stringify(set.entries)) as ProgrammeEntry[]:set.songIds.map(id=>newEntry(id));
 addSongId.value='';savedSetSnapshot=setSnapshot();
}
function moveSong(index:number,delta:number){
 const next=index+delta;
 if(next<0||next>=setEntries.value.length)return;
 const copy=[...setEntries.value];[copy[index],copy[next]]=[copy[next],copy[index]];setEntries.value=copy;
}
function changeKind(entry:ProgrammeEntry){
 if(entry.kind!=='piece'){
  entry.publicationId=null;entry.rhythm=null;entry.bpm=null;entry.countInBy=null;entry.countInMeasures=null;entry.upbeatBeats=null;
 }
 if(entry.kind!=='intermission')entry.breakMinutes=null;
}
function saveSetAsCopy(event:MouseEvent){
 const button=event.currentTarget as HTMLButtonElement;
 if(button.form?.reportValidity())saveSet(true);
}
function saveSet(asNew=false){
 if(!canPublish.value||!setName.value.trim()||asNew!==setConflict.value)return;
 const entries=setEntries.value.map(entry=>({...entry,title:entry.title.trim(),notes:entry.notes?.trim()||null,
  countInBy:entry.countInBy?.trim()||null,
  references:entry.references.map(reference=>({url:reference.url.trim(),label:reference.label?.trim()||null}))}));
 if(entries.some(entry=>!entry.title||entry.references.some(reference=>!musicalReferenceUrl(reference.url)))){
  notice.value='Each entry needs a title and every reference must be a valid HTTPS link.';return;
 }
 const rich=editingRich.value||entries.some(entry=>!entry.publicationId||entry.kind!=='piece'||
  entry.title!==songTitle(entry.publicationId)||entry.notes||entry.references.length||entry.rhythm||entry.bpm!==null||entry.countInBy||entry.countInMeasures!==null||entry.upbeatBeats!==null||entry.breakMinutes!==null);
 const payload={bandId:selected.value,setlistId:(!asNew&&setId.value)||crypto.randomUUID(),name:setName.value.trim()};
 if(rich){
  if(!supportsProgrammes.value){notice.value='This backend does not yet support flexible programmes.';return;}
  mutate('SaveBandProgramme',{...payload,entries},'Save setlist',asNew?0:setRevision.value);
 }else mutate('SaveBandSetlist',{...payload,songIds:entries.map(entry=>entry.publicationId!)},'Save setlist',asNew?0:setRevision.value);
}
function numericField(entry:ProgrammeEntry,key:'bpm'|'countInMeasures'|'upbeatBeats'|'breakMinutes',event:Event){
 const input=event.target as HTMLInputElement;
 entry[key]=input.value===''?null:input.valueAsNumber;
}
function addBreak(){
 if(setEntries.value.length>=100)return;
 setEntries.value.push({...newEntry(),title:'Break',kind:'intermission'});
}
const publicationsById=computed(()=>new Map(library.value?.songs.map(song=>[song.id,song])));
const programmeReview=computed(()=>{
 const published=[...publicationsById.value.keys()];
 return new Map(library.value?.setlists.flatMap(set=>{
  if(set.entries===undefined)return [];
  const plans=planProgrammeReview(set.entries,published);
  return [[set.id,set.entries.map((entry,index)=>({entry,plan:plans[index]}))] as const];
 }));
});
function programmeEntryLabel(plan:ProgrammeReviewRow){
 switch(plan.mode){
  case 'score':return plan.action==='unavailable'?'Arrangement unavailable':'Arrangement linked';
  case 'instructions':return 'No arrangement linked';
  case 'break':return 'Intermission';
  case 'announcement':return 'Announcement';
 }
}
function openProgrammeSnapshot(plan:ProgrammeReviewRow){
 if(plan.action!=='open-snapshot'||plan.publicationId===null)return;
 const song=publicationsById.value.get(plan.publicationId);
 if(song)openSong(song);
}
function referenceLabel(reference:{url:string;label:string|null}){
 if(reference.label)return reference.label;
 try{return new URL(reference.url).hostname.replace(/^www\./,'');}catch{return 'Reference';}
}
function songTitle(id:string){return library.value?.songs.find(x=>x.id===id)?.title||'Unavailable publication';}
function safeName(name:string){return name.replace(/[^\p{L}\p{N}._-]+/gu,'-').replace(/^\.+/,'').slice(0,100)||'tango';}
async function fetchSong(song:BandSong){return account.downloadBandSong({bandId:song.bandId,songId:song.id,size:song.attachment.size,sha256:song.attachment.sha256},controller.signal);}
function openSong(song:BandSong){void run(async()=>{const bytes=await fetchSong(song);if(!disposed)await props.openCopy(bytes);});}
function downloadSong(song:BandSong){void run(async()=>{
 const bytes=await fetchSong(song);
 if(!disposed)download(bytes,safeName(song.title)+'.tango.zip');
});}
function downloadSet(set:BandSetlist,offline=false){void run(async()=>{
 if(set.entries!==undefined){notice.value='Rich programmes need the new offline format. No partial setlist was downloaded.';return;}
 const available=library.value?.songs||[];
 const songs=set.songIds.map(id=>available.find(s=>s.id===id));
 if(songs.some(s=>!s))throw new CloudError('invalid_response');
 const ordered=songs as BandSong[];
 const distinct=[...new Map(ordered.map(s=>[s.id,s])).values()];
 if(distinct.length>40||distinct.reduce((sum,s)=>sum+s.attachment.size,0)>32*1024*1024){notice.value='This setlist is too large for one download. Download its songs individually.';return;}
 const zip=new JSZip();
 const files=new Map<string,string>();
 for(const song of distinct){
  const filename=safeName(song.title)+'-'+song.id+'.tango.zip';
  const blob=await fetchSong(song);
  if(disposed)return;
  zip.file(filename,blob);files.set(song.id,filename);
 }
 zip.file('setlist.json',JSON.stringify({version:1,bandId:set.bandId,setlistId:set.id,name:set.name,revision:set.revision,songs:ordered.map(s=>({id:s.id,title:s.title,file:files.get(s.id),sha256:s.attachment.sha256}))},null,2));
 const result=await zip.generateAsync({type:'blob',compression:'STORE'});
 if(disposed)return;
 if(offline){
  // Use exactly the same validation and immutable storage as manual archive import.
  const verified=await importOfflineSetlist(result);
  if(disposed)return;
  const added=await saveOfflineSetlist(verified);
  if(!disposed){emit('offlineSaved');await refreshOffline();if(!disposed)notice.value=added?'Verified setlist saved on this device. Open it from Offline setlists.':'Setlist already saved on this device.';}
 }else{download(result,safeName(set.name)+'.tango-setlist.zip');notice.value='Setlist archive downloaded. Import it from Library → Offline setlists to navigate the songs without a backend.';}
});}
</script>

<template>
 <section class="band-workspace" aria-labelledby="band-workspace-title">
  <h3 id="band-workspace-title">Your bands</h3>
  <div class="band-actions"><button type="button" class="secondary" :disabled="busy" @click="refresh">Refresh bands and invitations</button></div>
  <div v-if="pending" class="band-pending">
   <p>Unacknowledged action: {{pending.description}}. Retrying uses the same command ID.</p>
   <button type="button" class="secondary" :disabled="busy" @click="run(sendPending)">Retry band action</button>
   <button type="button" class="secondary" :disabled="busy" @click="discardPending">Discard retry</button>
  </div>
  <fieldset :disabled="busy||!!pending" class="band-fields">
   <legend>Band membership</legend>
   <div v-for="inv in invitations" :key="inv.bandId" class="band-row">
    <span><strong>{{inv.bandName}}</strong><small>Invited as {{inv.role}} · {{inv.musicalRole||'Unassigned'}}</small></span>
    <button type="button" class="secondary" @click="mutate('AcceptBandInvitation',{bandId:inv.bandId},'Accept invitation')">Accept invitation</button>
   </div>
   <label v-if="bands?.length">Select band
    <select :value="selected" @change="chooseBand">
     <option value="">Choose band</option>
     <option v-for="band in bands" :key="band.id" :value="band.id">{{band.name}} · {{band.role}}</option>
    </select>
   </label>
   <form class="band-actions" @submit.prevent="createBand">
    <label>New band name<input v-model="bandName" maxlength="120" required/></label>
    <label>Your musical assignment<input v-model="founderRole" maxlength="80"/></label>
    <button type="submit" class="secondary">Create band</button>
   </form>
  </fieldset>
  <template v-if="library">
   <h3>{{library.band.name}}</h3>
   <p>{{library.band.role}} · {{library.band.musicalRole||'Unassigned'}}</p>
   <div class="band-actions" role="group" aria-label="Band views">
    <button v-for="view in (['repertoire','setlists','members'] as const)" :key="view" type="button" class="secondary" :aria-pressed="tab===view" @click="tab=view">{{view[0].toUpperCase()+view.slice(1)}}</button>
   </div>
   <fieldset v-if="tab==='repertoire'" :disabled="busy||!!pending" class="band-fields">
    <legend>Published arrangements</legend>
    <div v-for="song in library.songs" :key="song.id" class="band-row">
     <span><strong>{{song.title}}</strong><small>Published {{new Date(song.publishedAt).toLocaleDateString()}}</small></span>
     <button type="button" class="primary" @click="openSong(song)">Open local copy</button><button v-if="canPublish" type="button" class="secondary" :aria-label="'Add '+song.title+' to setlist draft'" @click="addSongToDraft(song)">Add to setlist</button><button type="button" class="secondary" @click="downloadSong(song)">Download project</button>
    </div>
    <p v-if="!library.songs.length">No published songs yet.</p>
    <template v-if="canPublish">
     <button type="button" class="secondary" :disabled="account.busy.value" @click="account.refreshLibrary()">Refresh personal cloud songs</button>
     <form class="band-actions" @submit.prevent="publish">
      <label>Personal cloud song<select v-model="sourceId" required><option value="">Select a song</option><option v-for="song in account.library.value||[]" :key="song.id" :value="song.id">{{song.title}} · r{{song.revision}}</option></select></label>
      <button type="submit" class="secondary">Publish independent copy</button>
     </form>
    </template>
   </fieldset>
   <fieldset v-else-if="tab==='setlists'" :disabled="busy||!!pending" class="band-fields">
    <legend>Setlists</legend>
    <div v-for="set in library.setlists" :key="set.id" class="band-row">
     <span><strong>{{set.name}}</strong><small>{{set.entries?.length??set.songIds.length}} entries · revision {{set.revision}}</small><small v-if="offlineStatus(set)">{{offlineStatus(set)}}</small></span>
     <button v-if="canPublish" type="button" class="secondary" @click="editSet(set)">Edit setlist</button>
     <template v-if="set.entries===undefined">
      <button type="button" class="primary" :disabled="!set.songIds.length" @click="downloadSet(set,true)">Make available offline</button>
      <button type="button" class="secondary" @click="downloadSet(set)">Download setlist</button>
     </template>
     <details v-else class="programme-preview">
      <summary>View programme</summary>
      <ol>
       <li v-for="{entry,plan} in programmeReview.get(set.id)" :key="entry.id">
        <strong>{{entry.title}}</strong>
        <small>{{programmeEntryLabel(plan)}}</small>
        <button v-if="plan.action==='open-snapshot'" type="button" class="secondary" :aria-label="'Open arrangement for '+entry.title" @click="openProgrammeSnapshot(plan)">Open local copy</button>
        <small v-if="entry.rhythm||entry.bpm!==null">{{[entry.rhythm,entry.bpm!==null?entry.bpm+' BPM':null].filter(Boolean).join(' · ')}}</small>
        <small v-if="entry.countInMeasures!==null||entry.countInBy||entry.upbeatBeats!==null">
         {{[entry.countInMeasures!==null?(entry.countInMeasures===0?'No count-in':entry.countInMeasures+' measure(s) count-in'):null,entry.countInBy?'Lead: '+entry.countInBy:null,entry.upbeatBeats!==null?entry.upbeatBeats+' upbeat beats':null].filter(Boolean).join(' · ')}}
        </small>
        <small v-if="entry.breakMinutes!==null">{{entry.breakMinutes}} minute break</small>
        <small v-if="entry.notes">{{entry.notes}}</small>
        <a v-for="(reference,index) in entry.references" :key="index" :href="reference.url" target="_blank" rel="noopener noreferrer">{{referenceLabel(reference)}} <span aria-hidden="true">↗</span></a>
       </li>
      </ol>
      <small>Offline rehearsal and performance of flexible programmes require a newer archive format.</small>
     </details>
    </div>
    <form v-if="canPublish" class="band-fields" @submit.prevent="saveSet()">
     <label>Setlist name<input v-model="setName" required maxlength="120"/></label>
     <div v-for="(entry,index) in setEntries" :key="entry.id" class="band-fields programme-entry">
      <div class="band-row">
       <span>{{index+1}}. {{entry.title||'Untitled piece'}}</span>
       <button type="button" class="secondary" :disabled="index===0" :aria-label="'Move song '+(index+1)+' up'" @click="moveSong(index,-1)">↑</button>
       <button type="button" class="secondary" :disabled="index===setEntries.length-1" :aria-label="'Move song '+(index+1)+' down'" @click="moveSong(index,1)">↓</button>
       <button type="button" class="secondary" @click="setEntries.splice(index,1)">Remove</button>
      </div>
      <details v-if="supportsProgrammes" :open="!entry.publicationId">
       <summary>Piece details &amp; musical references</summary>
       <label>Title<input v-model="entry.title" required maxlength="250"/></label>
       <label>Entry type<select aria-label="Entry type" v-model="entry.kind" @change="changeKind(entry)"><option value="piece">Musical piece</option><option value="intermission">Intermission</option><option value="announcement">Announcement</option></select></label>
       <label v-if="entry.kind==='piece'">Arrangement<select aria-label="Arrangement" v-model="entry.publicationId"><option :value="null">No arrangement linked</option><option v-for="song in library.songs" :key="song.id" :value="song.id">{{song.title}} · {{new Date(song.publishedAt).toLocaleDateString()}} · {{song.id.slice(0,8)}}</option></select></label>
       <div v-if="entry.kind==='piece'" class="band-actions">
        <label>Rhythm<select aria-label="Rhythm" v-model="entry.rhythm"><option :value="null">Not specified</option><option value="tango">Tango</option><option value="vals">Vals</option><option value="milonga">Milonga</option><option value="cortina">Cortina</option><option value="other">Other</option></select></label>
        <label>BPM<input type="number" min="20" max="400" step="any" :value="entry.bpm??''" @input="numericField(entry,'bpm',$event)"/></label>
        <label>Count-in by<input v-model="entry.countInBy" maxlength="120" placeholder="Piano / name / conductor"/></label>
        <label>Count-in measures<input type="number" min="0" max="8" step="1" :value="entry.countInMeasures??''" @input="numericField(entry,'countInMeasures',$event)" placeholder="0 = none"/></label>
        <label>Upbeat (beats)<input type="number" min="0" max="11.99" step="any" :value="entry.upbeatBeats??''" @input="numericField(entry,'upbeatBeats',$event)"/></label>
       </div>
       <label v-if="entry.kind==='intermission'">Break duration (minutes)<input type="number" min="1" max="240" step="1" :value="entry.breakMinutes??''" @input="numericField(entry,'breakMinutes',$event)"/></label>
       <label>Performance notes<input v-model="entry.notes" maxlength="500"/></label>
       <div v-for="(reference,refIndex) in entry.references" :key="refIndex" class="band-actions">
        <label>Reference URL<input v-model="reference.url" type="url" required maxlength="1024" placeholder="https://…"/></label>
        <label>Reference label<input v-model="reference.label" maxlength="120" placeholder="Orchestra / recording / interpretation"/></label>
        <button type="button" class="secondary" @click="entry.references.splice(refIndex,1)">Remove reference</button>
       </div>
       <button type="button" class="secondary" :disabled="entry.references.length>=8" @click="entry.references.push({url:'',label:null})">Add musical reference</button>
      </details>
     </div>
     <div class="band-actions"><label>Add published song<select v-model="addSongId"><option value="">Choose song</option><option v-for="song in library.songs" :key="song.id" :value="song.id">{{song.title}}</option></select></label><button type="button" class="secondary" :disabled="!addSongId||setEntries.length>=100" @click="addPublishedSong">Add song</button>
      <button v-if="supportsProgrammes" type="button" class="secondary" :disabled="setEntries.length>=100" @click="setEntries.push(newEntry())">Add piece without arrangement</button>
      <button v-if="supportsProgrammes" type="button" class="secondary" :disabled="setEntries.length>=100" @click="addBreak">Add break</button>
     </div>
     <div v-if="setConflict" class="band-pending" role="group" aria-label="Setlist revision conflict">
      <p>Your draft is still here. Refresh and open the current revision to review it, or save this draft as a separate setlist.</p>
      <button type="button" class="secondary" @click="saveSetAsCopy">Save draft as a new setlist</button>
     </div>
     <div class="band-actions"><button type="submit" class="secondary" :disabled="setConflict">Save setlist</button><button type="button" class="secondary" @click="newSet">New setlist</button></div>
    </form>
   </fieldset>
   <fieldset v-else :disabled="busy||!!pending" class="band-fields">
    <legend>Musicians</legend>
    <div v-for="member in members" :key="member.userId" class="band-fields">
     <strong>{{member.displayName||member.musicalRole||'Musician '+member.userId.slice(0,8)}}</strong>
     <template v-if="isAdmin">
      <div class="band-actions">
       <label>Display name<input v-model="member.displayName" maxlength="120"/></label>
       <label>Musical assignment<input v-model="member.musicalRole" maxlength="80"/></label>
       <label>Permissions<select v-model="member.role"><option v-for="role in roles" :key="role">{{role}}</option></select></label>
       <label><input v-model="member.enabled" type="checkbox"/> Active</label>
       <button type="button" class="secondary" @click="changeMember(member)">Save member</button>
      </div>
     </template>
     <small v-else>{{member.musicalRole||'Unassigned'}} · {{member.role}}</small>
    </div>
    <form v-if="isAdmin" class="band-fields" @submit.prevent="invite">
     <h4>Invite a musician</h4>
     <label>Email<input v-model="inviteEmail" type="email" required maxlength="254"/></label>
     <label>Display name<input v-model="inviteName" maxlength="120"/></label>
     <label>Musical assignment<input v-model="inviteMusicalRole" maxlength="80"/></label>
     <label>Permissions<select v-model="inviteRole"><option v-for="role in roles" :key="role">{{role}}</option></select></label>
     <button type="submit" class="secondary">Invite musician</button>
    </form>
   </fieldset>
  </template>
  <p v-if="busy" role="status">Contacting band service…</p>
  <p v-if="notice" role="status">{{notice}}</p>
 </section>
</template>

<style scoped>
.band-workspace{border-top:1px solid currentColor;margin-top:1rem;padding-top:1rem;display:grid;gap:.75rem}
.band-fields{display:grid;gap:.6rem;min-width:0;border:1px solid currentColor;border-radius:.5rem;padding:.65rem}
.band-fields label,.band-actions label{display:grid;gap:.25rem;min-width:0}
.band-actions,.band-row{display:flex;align-items:end;gap:.5rem;flex-wrap:wrap}
.band-actions label{flex:1;min-width:min(10rem,100%)}
.band-row span{flex:1;min-width:8rem}
.band-row small{display:block}
.band-pending{padding:.5rem;border:1px solid currentColor;border-radius:.5rem}
.programme-preview{flex-basis:100%}.programme-preview ol{padding-inline-start:1.5rem}.programme-preview li{margin-block:.5rem}.programme-preview a{display:block;overflow-wrap:anywhere}.programme-entry details>label,.programme-entry details>.band-actions{margin-block:.5rem}.programme-entry summary,.programme-preview summary{cursor:pointer}
</style>
