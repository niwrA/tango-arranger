<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,shallowRef,watch} from 'vue';
import JSZip from 'jszip';
import AppIcon from './AppIcon.vue';
import LibraryStatus from './LibraryStatus.vue';
import {download} from './io';
import {importOfflineSetlist,saveOfflineSetlist,listOfflineSetlists,normalizeProgrammeEntries,type OfflineSetlistSummary} from './offlineSetlists';
import {cloudAccount as account} from './cloudAccount';
import {CloudError,type BandCommand,type BandCommandType} from './cloudClient';
import {bandCommand,parseBand,parseBands,parseInvitations,parseLibrary,parseMembers,parsePublicationReceipt,parseSetlist,musicalReferenceUrl,canonicalRevisionLabel,songSearchText,type CanonicalPublishSelection,type ProgrammeEntry,type BandSummary,type BandInvitation,type BandLibrary,type BandMember,type BandRole,type BandSong,type BandSetlist} from './cloudBands';

import {beginCueEdit,commitCueEdit,cueEditChanged,type CueEdit} from './domain/programmeCueDraft';
import {matchesLibraryQuery} from './domain/librarySearch';
import {programmeSaveRecovery} from './domain/programmeSaveRecovery';
import {planProgrammeReview,type ProgrammeReviewRow} from './domain/libraryCapabilities';

const props=defineProps<{visible:boolean;view:'bands'|'manage'|'setlists';repertoireQuery:string;openCopy:(bytes:Blob)=>Promise<void>;publishSourceId:string;canonicalSource:CanonicalPublishSelection|null}>();
const emit=defineEmits<{offlineSaved:[];publishSourceConsumed:[];canonicalSourceConsumed:[];openBandView:[view:'bands'|'manage'|'setlists'];'update:repertoireQuery':[query:string]}>();
const offlineSets=shallowRef<OfflineSetlistSummary[]|null>(null);
const bands=shallowRef<BandSummary[]|null>(null),invitations=shallowRef<BandInvitation[]>([]);
const selected=ref(''),library=shallowRef<BandLibrary|null>(null),members=ref<BandMember[]>([]);
const openingSong=ref(false);
const busy=ref(false),notice=ref('');
const tab=computed(()=>props.view==='setlists'?'setlists':props.view==='manage'?'members':'repertoire');
const pending=shallowRef<{command:BandCommand;description:string}|null>(null);
const bandName=ref(''),founderRole=ref('');
const inviteEmail=ref(''),inviteName=ref(''),inviteRole=ref<BandRole>('member'),inviteMusicalRole=ref('');
const sourceId=ref(''),setName=ref(''),setId=ref(''),setRevision=ref(0),setEntries=ref<ProgrammeEntry[]>([]);
const supportsProgrammes=ref(false),editingRich=ref(false),setConflict=ref(false);
const pickerQuery=ref(''),draggedEntry=ref<string|null>(null);
const insertAfterId=ref('');
const quickPieceTitle=ref(''),quickPieceRhythm=ref<ProgrammeEntry['rhythm']>(null);
const cueEdit=ref<CueEdit|null>(null),cueError=ref(''),pickerOpen=ref(true);
// An untitled scoreless occurrence is provisional until the cue is applied.
const provisionalCue=ref<{id:string;previousAnchor:string}|null>(null);
function openCue(entry:ProgrammeEntry){
 if(!supportsProgrammes.value||!canPublish.value||busy.value||pending.value||cueEdit.value)return;
 cueEdit.value=beginCueEdit(entry);cueError.value='';
}
function clearCue(){cueEdit.value=null;cueError.value='';provisionalCue.value=null;}
function cancelCue(){
 const draft=provisionalCue.value;
 if(draft){
  setEntries.value=setEntries.value.filter(entry=>entry.id!==draft.id);
  if(insertAfterId.value===draft.id)insertAfterId.value=setEntries.value.some(entry=>entry.id===draft.previousAnchor)?draft.previousAnchor:'';
 }
 clearCue();
}
function applyCue(){
 if(!cueEdit.value||!canPublish.value||busy.value||pending.value)return;
 const result=commitCueEdit(setEntries.value,cueEdit.value,url=>!!musicalReferenceUrl(url));
 if(result.ok){setEntries.value=result.entries;clearCue();}
 else cueError.value=result.reason;
}
const bandSetupOpen=ref(false),editorOpen=ref(false),setlistQuery=ref('');
// Browsing identities belong to the selected band, not the editor or search results.
const selectedPublicationId=ref(''),selectedProgrammeId=ref('');
watch(selected,()=>{selectedPublicationId.value='';selectedProgrammeId.value='';setlistQuery.value='';},{flush:'sync'});
const matchesTitle=matchesLibraryQuery;
const repertoireSongs=computed(()=>(library.value?.songs??[]).filter(s=>matchesTitle(songSearchText(s),props.repertoireQuery)));
const visibleSetlists=computed(()=>(library.value?.setlists??[]).filter(s=>matchesTitle(s.name,setlistQuery.value)));
const selectedPublication=computed(()=>repertoireSongs.value.find(song=>song.id===selectedPublicationId.value));
const selectedProgramme=computed(()=>visibleSetlists.value.find(set=>set.id===selectedProgrammeId.value));
const pickerSongs=computed(()=>(library.value?.songs??[]).filter(s=>matchesTitle(songSearchText(s),pickerQuery.value)));
const draftCounts=computed(()=>{const counts=new Map<string,number>();for(const entry of setEntries.value)if(entry.publicationId)counts.set(entry.publicationId,(counts.get(entry.publicationId)??0)+1);return counts;});
const draftDirty=computed(()=>setSnapshot()!==savedSetSnapshot.value||!!(cueEdit.value&&cueEditChanged(cueEdit.value)));
function appendPublication(id:string){
 if(!canPublish.value||busy.value||pending.value||setEntries.value.length>=100||!library.value?.songs.some(s=>s.id===id))return;
 insertEntry(newEntry(id));
}
function insertEntry(entry:ProgrammeEntry){
 if(setEntries.value.length>=100||!canPublish.value||busy.value||pending.value)return;
 if(!entry.title.trim()&&cueEdit.value)return;
 const previousAnchor=insertAfterId.value;
 const after=setEntries.value.findIndex(e=>e.id===previousAnchor);
 if(after<0)setEntries.value.push(entry);
 else {setEntries.value.splice(after+1,0,entry);insertAfterId.value=entry.id;}
 if(!entry.title.trim()){provisionalCue.value={id:entry.id,previousAnchor};openCue(entry);}
}
function duplicateEntry(index:number){
 if(setEntries.value.length>=100||!canPublish.value||busy.value||pending.value)return;
 const entry=setEntries.value[index];if(!entry)return;
 const duplicate={...entry,id:crypto.randomUUID(),references:entry.references.map(reference=>({...reference}))};
 setEntries.value.splice(index+1,0,duplicate);
 // The duplicate starts with the committed cue, never shares a mutable draft.
}
function removeEntry(index:number){
 const entry=setEntries.value[index];if(!entry||cueEdit.value?.id===entry.id)return;
 if(insertAfterId.value===entry.id)insertAfterId.value='';
 setEntries.value.splice(index,1);
}
function entryStatus(entry:ProgrammeEntry){
 if(entry.kind==='intermission')return {state:'break',label:'Break'} as const;
 if(entry.kind==='announcement')return {state:'announcement',label:'Announcement'} as const;
 if(!entry.publicationId)return {state:'reference',label:'No arrangement linked'} as const;
 if(!publicationsById.value.has(entry.publicationId))return {state:'missing',label:'Arrangement unavailable'} as const;
 return {state:'cloud',label:'Arrangement linked'} as const;
}
function programmeSetNumber(entries:readonly ProgrammeEntry[],index:number):number|null{
 if(entries[index]?.kind==='intermission'||(index>0&&entries[index-1].kind!=='intermission'))return null;
 return entries.slice(0,index+1).filter((entry,i)=>entry.kind!=='intermission'&&(i===0||entries[i-1].kind==='intermission')).length;
}
function timingSummary(entry:ProgrammeEntry){
 return [entry.rhythm,entry.bpm!==null?entry.bpm+' BPM':null,
 entry.countInMeasures!==null?(entry.countInMeasures===0?'No count-in':entry.countInMeasures+' measure(s) count-in'):null,
 entry.countInBy?'Lead: '+entry.countInBy:null,entry.upbeatBeats!==null?entry.upbeatBeats+' upbeat beats':null,
 entry.breakMinutes!==null?entry.breakMinutes+' min':null].filter(Boolean).join(' · ');
}
const musicianSuggestions=computed(()=>[...new Set(members.value.filter(member=>member.enabled).flatMap(member=>[member.displayName,member.musicalRole]).filter((value):value is string=>!!value))]);
function dropEntry(target:string){
 const source=draggedEntry.value;draggedEntry.value=null;
 if(!source||source===target||busy.value||pending.value||!canPublish.value)return;
 const from=setEntries.value.findIndex(e=>e.id===source),to=setEntries.value.findIndex(e=>e.id===target);
 if(from<0||to<0)return;
 const copy=[...setEntries.value];const [entry]=copy.splice(from,1);if(entry){copy.splice(to,0,entry);setEntries.value=copy;}
}
function startEntryDrag(event:DragEvent,id:string){
 if(!canPublish.value||busy.value||pending.value){event.preventDefault();return;}
 draggedEntry.value=id;event.dataTransfer?.setData('text/plain',id);if(event.dataTransfer)event.dataTransfer.effectAllowed='move';
}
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
watch(()=>props.publishSourceId,id=>{if(id&&!props.canonicalSource){sourceId.value=id;}},{immediate:true});
watch(()=>props.canonicalSource,source=>{if(source){sourceId.value='';}},{immediate:true});
function offlineStatus(set:BandSetlist){
 const versions=offlineSets.value?.filter(item=>item.manifest.bandId===set.bandId&&item.manifest.setlistId===set.id);
 if(!versions?.length)return '';
 const exact=versions.some(item=>{
  const manifest=item.manifest;
  if(manifest.revision!==set.revision||manifest.name!==set.name)return false;
  if(set.entries===undefined){if(manifest.version!==1)return false;}
  else {
   if(manifest.version!==2)return false;
   try{if(JSON.stringify(manifest.entries)!==JSON.stringify(normalizeProgrammeEntries(set.entries)))return false;}catch{return false;}
  }
  return manifest.songs.length===set.songIds.length&&manifest.songs.every((offline,index)=>{
   const publication=set.songIds[index];
   const online=publicationsById.value.get(publication);
   return offline.id===publication.toLowerCase()&&offline.title===online?.title&&offline.sha256===online.attachment.sha256.toLowerCase();
  });
 });
 if(exact)return 'Saved offline · revision '+set.revision;
 if(versions.some(item=>item.manifest.revision===set.revision))return 'Offline copy differs from cloud revision '+set.revision;
 return 'Offline revision '+Math.max(...versions.map(item=>item.manifest.revision))+' · cloud revision '+set.revision;
}
function offlineIndicator(set:BandSetlist){
 const label=offlineStatus(set);
 if(label)return {state:label.startsWith('Saved offline')?'offline':'different',label} as const;
 if(offlineSets.value===null)return {state:'unknown',label:'Offline status unknown'} as const;
 return {state:'unknown',label:'Not saved offline'} as const;
}
function explain(error:unknown){
 if(error instanceof CloudError){
  if(error.status===401)return 'Sign in again.';
  if(error.status===403)return 'You do not have permission for this operation.';
  if(error.status===404)return 'This invitation, band or song is no longer available.';
  if(error.status===409)return 'The cloud state changed. Refresh and review before creating another operation.';
  if(error.status===413)return 'The programme is too large. Shorten notes or reference links.';
  if(error.code==='unknown_message_type')return 'The connected backend does not support this operation yet. Deploy the current backend and retry.';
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
const savedSetSnapshot=ref(setSnapshot());
const hasUnsavedSet=()=>draftDirty.value;
defineExpose({confirmReplaceSet});
function confirmReplaceSet(){
 return !hasUnsavedSet()||window.confirm('Discard unsaved setlist changes? Choose Cancel to keep editing.');
}
function resetSet(){
 editorOpen.value=false;
 setName.value='';setId.value='';setRevision.value=0;setEntries.value=[];pickerQuery.value='';quickPieceTitle.value='';quickPieceRhythm.value=null;draggedEntry.value=null;insertAfterId.value='';clearCue();pickerOpen.value=true;editingRich.value=false;setConflict.value=false;
 savedSetSnapshot.value=setSnapshot();
}
function newSet(){if(!openingSong.value&&confirmReplaceSet()){resetSet();editorOpen.value=true;}}
function closeEditor(){if(confirmReplaceSet())resetSet();}
function chooseDraftTarget(event:Event){
 const input=event.target as HTMLSelectElement;
 if(input.value===setId.value)return;
 if(busy.value||pending.value){input.value=setId.value;return;}
 if(!input.value)newSet();
 else {const target=library.value?.setlists.find(s=>s.id===input.value);if(target)editSet(target);}
 input.value=setId.value;
}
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
 // Populate the initial selection only. A removed explicit selection never retargets a command.
 if(!selectedPublicationId.value)selectedPublicationId.value=library.value.songs[0]?.id??'';
 if(!selectedProgrammeId.value)selectedProgrammeId.value=library.value.setlists[0]?.id??'';
 if(props.publishSourceId&&!props.canonicalSource){sourceId.value=props.publishSourceId;}
}
function chooseBand(event:Event){
 const select=event.target as HTMLSelectElement;
 const id=select.value;
 if(id===selected.value)return;
 if(busy.value||pending.value||!confirmReplaceSet()){select.value=selected.value;return;}
 selected.value=id;library.value=null;members.value=[];sourceId.value=props.canonicalSource?'':props.publishSourceId;setlistQuery.value='';resetSet();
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
 }else if(type==='PublishBandSong'||type==='PublishVariantRevision'){
  const song=parsePublicationReceipt(result,operation.command);selectedPublicationId.value=song.id;
  if(!matchesTitle(songSearchText(song),props.repertoireQuery))emit('update:repertoireQuery','');
  if(type==='PublishBandSong'){sourceId.value='';emit('publishSourceConsumed');}
  else if(props.canonicalSource&&song.canonicalSource?.variantId===props.canonicalSource.variantId&&song.canonicalSource.revision===props.canonicalSource.revision)emit('canonicalSourceConsumed');
 }
 else if(type==='SaveBandSetlist'||type==='SaveBandProgramme'){
  const set=parseSetlist(result);setId.value=set.id;setRevision.value=set.revision;editingRich.value=set.entries!==undefined;setConflict.value=false;
  savedSetSnapshot.value=setSnapshot();
  selectedProgrammeId.value=set.id;
  if(!matchesTitle(set.name,setlistQuery.value))setlistQuery.value='';
 }
 pending.value=null;
 if(type==='CreateBand'){bandName.value='';founderRole.value='';bandSetupOpen.value=false;}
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
function publishCanonical(){
 const source=props.canonicalSource,band=library.value?.band;
 if(!source||!band||!canPublish.value||busy.value||pending.value||band.id!==selected.value)return;
 mutate('PublishVariantRevision',{bandId:band.id,songId:crypto.randomUUID(),variantId:source.variantId,revision:source.revision},
  'Publish '+source.title+' · '+source.variantName+' · r'+source.revision+' to '+band.name);
}
function publicationRevision(id:string|null){
 const source=id?publicationsById.value.get(id)?.canonicalSource:undefined;
 return source?canonicalRevisionLabel(source):'';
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
 appendPublication(song.id);editorOpen.value=true;emit('openBandView','setlists');
 notice.value=setName.value.trim()?'Added to setlist draft: '+setName.value.trim()+'. Save the setlist to publish the change.':'Added to the unnamed setlist draft. Save the setlist to publish the change.';
}
function editSet(set:BandSetlist){
 if(openingSong.value||!confirmReplaceSet())return;
 editorOpen.value=true;selectedProgrammeId.value=set.id;
 setName.value=set.name;setId.value=set.id;setRevision.value=set.revision;editingRich.value=set.entries!==undefined;setConflict.value=false;
 quickPieceTitle.value='';quickPieceRhythm.value=null;
 setEntries.value=set.entries?JSON.parse(JSON.stringify(set.entries)) as ProgrammeEntry[]:set.songIds.map(id=>newEntry(id));
 insertAfterId.value='';clearCue();pickerOpen.value=false;
 savedSetSnapshot.value=setSnapshot();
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
 if(!canPublish.value||!setName.value.trim()||asNew!==setConflict.value||cueEdit.value)return;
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
function addUnscoredPiece(cortina=false){
 if(!supportsProgrammes.value||!canPublish.value||busy.value||pending.value||setEntries.value.length>=100||(!cortina&&!quickPieceTitle.value.trim()&&cueEdit.value))return;
 insertEntry({...newEntry(),title:quickPieceTitle.value.trim()||(cortina?'Cortina':''),rhythm:cortina?'cortina':quickPieceRhythm.value});
 quickPieceTitle.value='';quickPieceRhythm.value=null;
}
function addBreak(){
 if(setEntries.value.length>=100)return;
 insertEntry({...newEntry(),title:'Break',kind:'intermission'});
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
function openSavedPublication(id:string){const song=publicationsById.value.get(id);if(song)openSong(song);}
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
function openSong(song:BandSong){
 if(busy.value||disposed||!confirmReplaceSet())return;
 // Keep the draft intact until navigation succeeds, and prevent edits after consent.
 void run(async()=>{
  openingSong.value=true;
  try{const bytes=await fetchSong(song);if(!disposed)await props.openCopy(bytes);}
  finally{openingSong.value=false;}
 });
}
function downloadSong(song:BandSong){void run(async()=>{
 const bytes=await fetchSong(song);
 if(!disposed)download(bytes,safeName(song.title)+'.tango.zip');
});}
function downloadSet(set:BandSetlist,offline=false){void run(async()=>{
 if(!(set.entries?.length??set.songIds.length)){notice.value='Add at least one entry before preparing a setlist.';return;}
 const available=library.value?.songs||[];
 const songs=set.songIds.map(id=>available.find(s=>s.id===id));
 if(songs.some(s=>!s)){notice.value='A pinned arrangement is unavailable. The complete programme cannot be prepared; existing offline copies are unchanged.';return;}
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
 const common={bandId:set.bandId,setlistId:set.id,name:set.name,revision:set.revision,songs:ordered.map(s=>({id:s.id,title:s.title,file:files.get(s.id),sha256:s.attachment.sha256}))};
 const manifest=set.entries===undefined?{version:1,...common}:{version:2,...common,entries:set.entries};
 zip.file('setlist.json',JSON.stringify(manifest));
 const result=await zip.generateAsync({type:'blob',compression:'STORE'});
 if(disposed)return;
 // Verify the whole generated archive before storing or offering it.
 const verified=await importOfflineSetlist(result);
 if(disposed)return;
 if(offline){
  const added=await saveOfflineSetlist(verified);
  if(!disposed){emit('offlineSaved');await refreshOffline();if(!disposed)notice.value=added?'Verified setlist saved on this device. Open it from Offline setlists.':'Setlist already saved on this device.';}
 }else{download(result,safeName(set.name)+'.tango-setlist.zip');notice.value='Setlist archive downloaded. Import it from Library → Offline setlists to navigate the programme without a backend.';}
});}
</script>

<template>
 <section class="band-workspace" aria-labelledby="band-workspace-title">
  <div class="band-workspace-heading"><div><h3 id="band-workspace-title">{{view==='setlists'?'Your setlists':view==='manage'?'Manage bands':'Your bands'}}</h3></div><button type="button" class="secondary icon-action" :disabled="busy" @click="refresh" title="Refresh bands and invitations" aria-label="Refresh bands and invitations"><AppIcon name="refresh-cw"/></button></div>
  <div v-if="busy||notice" class="band-notices"><p v-if="busy" role="status">Contacting band service…</p><p v-if="notice" role="status">{{notice}}</p></div>
  <div v-if="pending" class="band-pending">
   <p>Unacknowledged action: {{pending.description}}. Retrying uses the same command ID.</p>
   <button type="button" class="secondary" :disabled="busy" @click="run(sendPending)">Retry band action</button>
   <button type="button" class="secondary" :disabled="busy" @click="discardPending">Discard retry</button>
  </div>
  <fieldset :disabled="busy||!!pending" class="band-fields band-context">
   <legend>{{view==='setlists'?'Programme band':'Band membership'}}</legend>
   <div v-for="inv in (view==='manage'?invitations:[])" :key="inv.bandId" class="band-row">
    <span><strong>{{inv.bandName}}</strong><small>Invited as {{inv.role}} · {{inv.musicalRole||'Unassigned'}}</small></span>
    <button type="button" class="secondary" @click="mutate('AcceptBandInvitation',{bandId:inv.bandId},'Accept invitation')">Accept invitation</button>
   </div>
   <label v-if="bands?.length">Select band
    <select :value="selected" @change="chooseBand">
     <option value="">Choose band</option>
     <option v-for="band in bands" :key="band.id" :value="band.id">{{band.name}} · {{band.role}}</option>
    </select>
   </label>
   <details v-if="view==='manage'" class="band-setup" :open="!bands?.length||bandSetupOpen" @toggle="bandSetupOpen=($event.target as HTMLDetailsElement).open"><summary>Create another band</summary><form class="band-actions" @submit.prevent="createBand">
    <label>New band name<input v-model="bandName" maxlength="120" required/></label>
    <label>Your musical assignment<input v-model="founderRole" maxlength="80"/></label>
    <button type="submit" class="secondary">Create band</button>
   </form></details>
   <p v-if="view!=='manage'&&bands!==null&&!bands.length">Join or create a band to use shared music and programmes. <button type="button" class="secondary" @click="emit('openBandView','manage')">Manage bands</button></p>
   <p v-else-if="view==='setlists'&&!selected&&bands?.length">Choose the band whose programmes you want to manage.</p>
  </fieldset>
  <section v-if="view==='bands'&&canonicalSource" class="publish-box canonical-publish" aria-label="Publish selected revision">
   <div class="band-detail-heading"><h4>Publish selected revision</h4><LibraryStatus state="cloud" :label="'Saved revision '+canonicalSource.revision"/></div>
   <div><strong>{{canonicalSource.title}}</strong><p>{{canonicalRevisionLabel(canonicalSource)}}</p><small>{{canonicalSource.partIds.join(' · ')}}</small></div>
   <p v-if="!library">Choose a band in which you are a publisher or administrator.</p>
   <p v-else-if="!canPublish">You cannot publish to {{library.band.name}}. Choose a band where you have publisher or administrator access.</p>
   <p v-else>Share this exact revision and its musical metadata with <strong>{{library.band.name}}</strong>. Other private revisions and existing setlist pins are unchanged.</p>
   <div class="band-actions"><button type="button" class="primary" :disabled="busy||!!pending||!canPublish" @click="publishCanonical"><AppIcon name="upload"/> Publish revision {{canonicalSource.revision}} to band</button><button type="button" class="secondary" :disabled="busy||!!pending" @click="emit('canonicalSourceConsumed')">Cancel sharing</button></div>
  </section>
  <template v-if="library">
   <div v-if="view==='manage'" class="band-context-caption"><small>{{library.band.musicalRole||'Unassigned'}} · {{library.band.role}}</small></div>
   <div v-if="view==='bands'&&draftDirty" class="band-context-caption"><button type="button" class="secondary" @click="emit('openBandView','setlists')"><AppIcon name="pencil"/> Continue programme draft</button></div>
   <fieldset v-if="tab==='repertoire'" :disabled="busy||!!pending" class="band-fields">
    <legend>Published arrangements</legend>
    <small v-if="repertoireQuery">{{repertoireSongs.length}} of {{library.songs.length}} arrangements</small>
    <div v-if="repertoireSongs.length" class="band-collection-detail">
     <div class="band-collection" role="group" aria-label="Published arrangements">
      <button v-for="song in repertoireSongs" :key="song.id" type="button" class="band-choice" :aria-pressed="selectedPublicationId===song.id" @click="selectedPublicationId=song.id">
       <span class="band-choice-copy"><strong>{{song.title}}</strong><small v-if="song.canonicalSource">{{canonicalRevisionLabel(song.canonicalSource)}}</small><small v-if="library.songs.some(other=>other.id!==song.id&&other.title===song.title)">{{song.id.slice(0,8)}}</small></span><LibraryStatus compact state="cloud" :label="'Published '+new Date(song.publishedAt).toLocaleDateString()+' · '+song.id.slice(0,8)"/>
      </button>
     </div>
     <section v-if="selectedPublication" class="band-detail" aria-label="Selected arrangement">
      <div class="band-detail-heading"><h4>{{selectedPublication.title}}</h4><small><LibraryStatus state="cloud" :label="'Published '+new Date(selectedPublication.publishedAt).toLocaleDateString()+' · '+selectedPublication.id.slice(0,8)"/></small></div>
      <div v-if="selectedPublication.canonicalSource" class="band-detail-group" aria-label="Published revision lineage"><h5>{{canonicalRevisionLabel(selectedPublication.canonicalSource)}}</h5><small v-if="selectedPublication.canonicalSource.composerCredits.length">Composer: {{selectedPublication.canonicalSource.composerCredits.join(', ')}}</small><small v-if="selectedPublication.canonicalSource.arrangerCredits.length">Arranger: {{selectedPublication.canonicalSource.arrangerCredits.join(', ')}}</small><small>Parts: {{selectedPublication.canonicalSource.partIds.join(' · ')}}</small></div>
      <div class="band-actions"><button type="button" class="primary" @click="openSong(selectedPublication)">Open local copy</button><button type="button" class="secondary" @click="downloadSong(selectedPublication)">Download project</button></div>
      <div v-if="canPublish" class="band-detail-group"><h5>Add to setlist</h5><label>Add songs to<select :value="setId" @change="chooseDraftTarget"><option value="">{{setId?'New setlist':setName.trim()||'New setlist draft'}}</option><option v-for="set in library.setlists" :key="set.id" :value="set.id">{{set.name}} · r{{set.revision}}</option><option v-if="setId&&!library.setlists.some(s=>s.id===setId)" :value="setId">{{setName||'Current draft'}} (not in latest list)</option></select></label><small>{{draftDirty?'Unsaved changes · ':''}}{{setEntries.length}} entries in the current draft. Changes remain local until saved.</small>
       <button type="button" class="secondary" :disabled="setEntries.length>=100" :aria-label="'Add '+selectedPublication.title+' to setlist draft'" @click="addSongToDraft(selectedPublication)">Add to {{setName.trim()||'new setlist'}}</button>
      </div>
     </section>
     <p v-else class="band-selection-empty">Select an arrangement to see its actions.</p>
    </div>
    <p v-if="!library.songs.length">No published songs yet. Share a saved revision or private cloud song to begin.</p><p v-else-if="!repertoireSongs.length">No matching arrangements.</p>
    <template v-if="canPublish&&!canonicalSource">
     <div class="publish-box"><div class="band-actions"><div class="publish-intro"><h4>Share music with this band</h4><p>Choose a saved private song. The band receives a fixed copy.</p></div><button type="button" class="secondary" :disabled="account.busy.value" @click="account.refreshLibrary()">Refresh personal cloud songs</button></div>
     <form class="band-actions" @submit.prevent="publish">
      <label>Personal cloud song<select v-model="sourceId" required><option value="">Select a song</option><option v-for="song in account.library.value||[]" :key="song.id" :value="song.id">{{song.title}} · r{{song.revision}}</option></select></label>
      <button type="submit" class="primary" :disabled="!sourceId">Publish independent copy</button>
     </form></div>
    </template>
   </fieldset>
   <fieldset v-else-if="tab==='setlists'" :disabled="busy||!!pending" class="band-fields">
    <legend>Setlists</legend>
    <div class="programme-layout" :class="{'read-only':!canPublish||!editorOpen}">
    <div class="programme-browser">
     <div class="saved-programmes">
      <div class="programme-section-heading"><h4>Saved programmes</h4><button v-if="canPublish" type="button" class="secondary" @click="newSet">New setlist</button></div>
      <label v-if="library.setlists.length" class="setlist-search">Search setlists<input type="search" v-model="setlistQuery" placeholder="Find a rehearsal or concert"/></label>
      <p v-if="!library.setlists.length">{{canPublish?'No saved programmes yet. Start your first setlist.':'No programmes have been shared with this band yet.'}}</p>
      <p v-else-if="!visibleSetlists.length">No matching setlists.</p>
      <div v-else class="band-collection" role="group" aria-label="Saved programmes">
       <button v-for="set in visibleSetlists" :key="set.id" type="button" class="band-choice" :aria-pressed="selectedProgrammeId===set.id" @click="selectedProgrammeId=set.id">
        <span class="band-choice-copy"><strong>{{set.name}}</strong><small><LibraryStatus state="cloud" :label="'Cloud · '+(set.entries?.length??set.songIds.length)+' entries · revision '+set.revision"/><template v-if="library.setlists.some(other=>other.id!==set.id&&other.name===set.name)"> · {{set.id.slice(0,8)}}</template></small><LibraryStatus v-bind="offlineIndicator(set)"/><small v-if="editorOpen&&setId===set.id">Open in editor{{draftDirty?' · Unsaved changes':''}}</small></span><span v-if="selectedProgrammeId===set.id" class="band-choice-mark" aria-hidden="true">✓</span>
       </button>
      </div>
     </div>
     <section v-if="selectedProgramme" class="band-detail programme-detail" aria-label="Selected programme">
      <div class="band-detail-heading"><h4>{{selectedProgramme.name}}</h4><LibraryStatus state="cloud" :label="'Cloud · '+(selectedProgramme.entries?.length??selectedProgramme.songIds.length)+' entries · revision '+selectedProgramme.revision"/></div>
      <div class="band-actions">
       <button v-if="canPublish" type="button" class="secondary" @click="editSet(selectedProgramme)"><AppIcon name="pencil"/> Edit setlist</button>
       <button type="button" class="primary" :disabled="!(selectedProgramme.entries?.length??selectedProgramme.songIds.length)||selectedProgramme.songIds.some(id=>!publicationsById.has(id))" @click="downloadSet(selectedProgramme,true)"><AppIcon name="archive"/> Make available offline</button>
       <button type="button" class="secondary" :disabled="!(selectedProgramme.entries?.length??selectedProgramme.songIds.length)||selectedProgramme.songIds.some(id=>!publicationsById.has(id))" @click="downloadSet(selectedProgramme)"><AppIcon name="file-down"/> Download setlist</button>
       <small v-if="selectedProgramme.songIds.some(id=>!publicationsById.has(id))">A pinned arrangement is unavailable. A complete offline copy cannot be prepared.</small>
      </div>
      <div v-if="selectedProgramme.entries===undefined" class="programme-preview legacy-programme-preview"><h5>Running order</h5><ol><li v-for="(id,index) in selectedProgramme.songIds" :key="index"><strong>{{songTitle(id)}}</strong><small v-if="publicationRevision(id)">{{publicationRevision(id)}}</small><small><LibraryStatus :state="publicationsById.has(id)?'cloud':'missing'" :label="publicationsById.has(id)?'Arrangement linked':'Arrangement unavailable'"/></small><button v-if="publicationsById.has(id)" type="button" class="secondary" :aria-label="'Open arrangement for '+songTitle(id)" @click="openSavedPublication(id)">Open local copy</button></li></ol></div>
      <div v-else class="programme-preview">
       <h5>Running order</h5>
       <ol>
        <li v-for="({entry,plan},index) in programmeReview.get(selectedProgramme.id)" :key="entry.id" :class="{'programme-preview-break':entry.kind==='intermission'}">
         <small v-if="programmeSetNumber(selectedProgramme.entries??[],index)" class="programme-set-label">Set {{programmeSetNumber(selectedProgramme.entries??[],index)}}</small>
         <strong>{{entry.title}}</strong>
         <small v-if="publicationRevision(entry.publicationId)">{{publicationRevision(entry.publicationId)}}</small>
         <small><LibraryStatus :state="entryStatus(entry).state" :label="programmeEntryLabel(plan)"/></small>
         <button v-if="plan.action==='open-snapshot'" type="button" class="secondary" :aria-label="'Open arrangement for '+entry.title" @click="openProgrammeSnapshot(plan)">Open local copy</button>
         <small v-if="entry.rhythm||entry.bpm!==null">{{[entry.rhythm,entry.bpm!==null?entry.bpm+' BPM':null].filter(Boolean).join(' · ')}}</small>
         <small v-if="entry.countInMeasures!==null||entry.countInBy||entry.upbeatBeats!==null">{{[entry.countInMeasures!==null?(entry.countInMeasures===0?'No count-in':entry.countInMeasures+' measure(s) count-in'):null,entry.countInBy?'Lead: '+entry.countInBy:null,entry.upbeatBeats!==null?entry.upbeatBeats+' upbeat beats':null].filter(Boolean).join(' · ')}}</small>
         <small v-if="entry.breakMinutes!==null">{{entry.breakMinutes}} minute break</small>
         <small v-if="entry.notes">{{entry.notes}}</small>
         <a v-for="(reference,index) in entry.references" :key="index" :href="reference.url" target="_blank" rel="noopener noreferrer">{{referenceLabel(reference)}} <span aria-hidden="true">↗</span></a>
        </li>
       </ol>
       <small>External recording links remain references; their media is not downloaded.</small>
      </div>
     </section>
     <p v-else-if="visibleSetlists.length" class="band-selection-empty">Select a programme to see its running order and actions.</p>
    </div>
    <form v-if="canPublish&&editorOpen" class="band-fields programme-editor" :inert="openingSong" @submit.prevent="saveSet()">
     <div class="programme-section-heading"><span class="draft-state"><LibraryStatus :state="setConflict?'different':pending?'pending':draftDirty||!setId?'draft':'cloud'" :label="setConflict?'Revision conflict':pending?'Awaiting cloud confirmation':draftDirty?'Unsaved changes':setId?'Saved · r'+setRevision:'Draft'"/></span><button type="button" class="secondary icon-action" title="Close editor" aria-label="Close editor" @click="closeEditor"><AppIcon name="x"/></button></div>
     <label>Setlist name<input v-model="setName" required maxlength="120" placeholder="Rehearsal or concert name"/></label>
     <details class="programme-picker" :open="pickerOpen" @toggle="pickerOpen=($event.currentTarget as HTMLDetailsElement).open"><summary><AppIcon name="plus"/> Add to programme</summary><div class="programme-picker-content"><label>Add entries at<select v-model="insertAfterId"><option value="">End of programme</option><option v-for="(entry,index) in setEntries" :key="entry.id" :value="entry.id">After {{index+1}}. {{entry.title||'Untitled piece'}}</option></select></label><div v-if="supportsProgrammes" class="programme-no-score" role="group" aria-label="Add without an arrangement">
      <div class="programme-section-heading"><h5>Add without an arrangement</h5><LibraryStatus state="reference" label="Score optional"/></div>
      <div class="programme-quick-fields"><label>Song or cortina title<input v-model="quickPieceTitle" maxlength="250" placeholder="Name of the piece" @keydown.enter.prevent="addUnscoredPiece()"/></label><label>Music type<select v-model="quickPieceRhythm"><option :value="null">Not specified</option><option value="tango">Tango</option><option value="vals">Vals</option><option value="milonga">Milonga</option><option value="cortina">Cortina</option><option value="other">Other</option></select></label></div>
      <div class="band-actions programme-add-options">
       <button type="button" class="primary" :disabled="busy||!!pending||setEntries.length>=100||!!cueEdit&&!quickPieceTitle.trim()" @click="addUnscoredPiece()"><AppIcon name="plus"/> Add piece without arrangement</button>
       <button type="button" class="secondary" :disabled="busy||!!pending||setEntries.length>=100" @click="addUnscoredPiece(true)"><AppIcon name="music"/> Add cortina</button>
       <button type="button" class="secondary" :disabled="busy||!!pending||setEntries.length>=100" @click="addBreak"><AppIcon name="pause"/> Add break</button>
       <button type="button" class="secondary" :disabled="busy||!!pending||setEntries.length>=100" @click="insertEntry({...newEntry(),title:'Announcement',kind:'announcement'})"><AppIcon name="info"/> Add announcement</button>
      </div>
       
     </div>
     <p v-else class="programme-capability-note"><LibraryStatus state="unknown" label="Scoreless entries unavailable"/> The connected backend only supports score-linked setlists. Deploy the current backend and refresh this band to add pieces without arrangements, cortinas, breaks and announcements.</p>
     <div class="programme-section-heading"><h5>Add a published arrangement</h5></div><label>Search songs to add<input type="search" v-model="pickerQuery" placeholder="Search band repertoire" @keydown.enter.prevent/></label>
      <div class="programme-picker-results"><button v-for="song in pickerSongs" :key="song.id" type="button" class="secondary picker-song" :disabled="setEntries.length>=100" :aria-label="'Add '+song.title+' to running order ('+song.id.slice(0,8)+')'" @click="appendPublication(song.id)"><span><strong>{{song.title}}</strong><small v-if="song.canonicalSource">{{canonicalRevisionLabel(song.canonicalSource)}}</small><small>{{new Date(song.publishedAt).toLocaleDateString()}} · {{song.id.slice(0,8)}}<template v-if="draftCounts.get(song.id)"> · In list: {{draftCounts.get(song.id)}}</template></small></span><AppIcon name="plus"/></button><p v-if="!pickerSongs.length">No matching published songs.</p></div>
     </div></details>
     <div class="programme-section-heading"><h4>Running order</h4><small>{{setEntries.length}} entries · {{setEntries.filter(e=>e.kind==='piece').length}} pieces · {{setEntries.filter(e=>e.kind==='intermission').length}} breaks</small></div>
     <p v-if="!setEntries.length" class="programme-empty">Add music from your repertoire above, or create a reference-only piece or break.</p>
     <div v-for="(entry,index) in setEntries" :key="entry.id" class="band-fields programme-entry" :class="{'entry-break':entry.kind==='intermission','entry-announcement':entry.kind==='announcement','entry-dragging':draggedEntry===entry.id}" @dragover.prevent @drop.prevent="dropEntry(entry.id)">
      <small v-if="programmeSetNumber(setEntries,index)" class="programme-set-label">Set {{programmeSetNumber(setEntries,index)}}</small>
      <div class="band-row programme-entry-heading">
       <div class="entry-number" aria-hidden="true">{{index+1}}</div><div class="entry-identity"><strong>{{entry.title||'Untitled piece'}}</strong><LibraryStatus v-bind="entryStatus(entry)"/><small v-if="publicationRevision(entry.publicationId)">{{publicationRevision(entry.publicationId)}}</small><small v-if="timingSummary(entry)">{{timingSummary(entry)}}</small><small v-if="entry.references.length||entry.notes"><template v-if="entry.references.length">{{entry.references.length}} musical reference{{entry.references.length===1?'':'s'}}</template><template v-if="entry.references.length&&entry.notes"> · </template><template v-if="entry.notes">Notes: {{entry.notes}}</template></small></div>
       <div class="entry-tools"><button v-if="supportsProgrammes" type="button" class="secondary icon-action" :aria-label="'Edit cue '+(index+1)" title="Edit cue" :aria-expanded="cueEdit?.id===entry.id" :disabled="!!cueEdit" @click="openCue(entry)"><AppIcon name="pencil"/></button><span class="drag-handle" draggable="true" aria-hidden="true" title="Drag to reorder" @dragstart="startEntryDrag($event,entry.id)" @dragend="draggedEntry=null"><AppIcon name="move"/></span>
       <button type="button" class="secondary" :disabled="index===0" :aria-label="'Move song '+(index+1)+' up'" title="Move up" @click="moveSong(index,-1)"><AppIcon name="arrow-up"/></button>
       <button type="button" class="secondary" :disabled="index===setEntries.length-1" :aria-label="'Move song '+(index+1)+' down'" title="Move down" @click="moveSong(index,1)"><AppIcon name="arrow-down"/></button>
       <button type="button" class="secondary" :disabled="setEntries.length>=100||cueEdit?.id===entry.id" :aria-label="'Duplicate entry '+(index+1)" title="Duplicate entry" @click="duplicateEntry(index)"><AppIcon name="copy"/></button>
       <button type="button" class="secondary" :disabled="cueEdit?.id===entry.id" :aria-label="'Remove entry '+(index+1)" title="Remove entry" @click="removeEntry(index)"><AppIcon name="trash"/></button></div>
      </div>
      <div v-if="cueEdit&&cueEdit.id===entry.id" class="programme-cue-editor" role="group" :aria-label="'Edit cue '+(index+1)">
       <label>Title<input v-model="cueEdit.draft.title" required maxlength="250"/></label>
       <label>Entry type<select aria-label="Entry type" v-model="cueEdit.draft.kind" @change="changeKind(cueEdit.draft)"><option value="piece">Musical piece</option><option value="intermission">Intermission</option><option value="announcement">Announcement</option></select></label>
       <label v-if="cueEdit.draft.kind==='piece'">Arrangement<select aria-label="Arrangement" v-model="cueEdit.draft.publicationId"><option :value="null">No arrangement linked</option><option v-if="cueEdit.draft.publicationId&&!publicationsById.has(cueEdit.draft.publicationId)" :value="cueEdit.draft.publicationId" disabled>Unavailable publication · {{cueEdit.draft.publicationId.slice(0,8)}}</option><option v-for="song in library.songs" :key="song.id" :value="song.id">{{song.title}} · {{song.canonicalSource?canonicalRevisionLabel(song.canonicalSource):new Date(song.publishedAt).toLocaleDateString()}} · {{song.id.slice(0,8)}}</option></select></label>
       <div v-if="cueEdit.draft.kind==='piece'" class="band-actions">
        <label>Rhythm<select aria-label="Rhythm" v-model="cueEdit.draft.rhythm"><option :value="null">Not specified</option><option value="tango">Tango</option><option value="vals">Vals</option><option value="milonga">Milonga</option><option value="cortina">Cortina</option><option value="other">Other</option></select></label>
        <label>BPM<input type="number" min="20" max="400" step="any" :value="cueEdit.draft.bpm??''" @input="numericField(cueEdit.draft,'bpm',$event)"/></label>
        <label>Count-in by<input v-model="cueEdit.draft.countInBy" list="programme-musicians" maxlength="120" placeholder="Piano / name / conductor"/></label>
        <label>Count-in measures<input type="number" min="0" max="8" step="1" :value="cueEdit.draft.countInMeasures??''" @input="numericField(cueEdit.draft,'countInMeasures',$event)" placeholder="0 = none"/></label>
        <label>Upbeat (beats)<input type="number" min="0" max="11.99" step="any" :value="cueEdit.draft.upbeatBeats??''" @input="numericField(cueEdit.draft,'upbeatBeats',$event)"/></label>
       </div>
       <label v-if="cueEdit.draft.kind==='intermission'">Break duration (minutes)<input type="number" min="1" max="240" step="1" :value="cueEdit.draft.breakMinutes??''" @input="numericField(cueEdit.draft,'breakMinutes',$event)"/></label>
       <label>Performance notes<textarea v-model="cueEdit.draft.notes" maxlength="500" rows="2"/></label>
       <div v-for="(reference,refIndex) in cueEdit.draft.references" :key="refIndex" class="band-actions">
        <label>Reference URL<input v-model="reference.url" type="url" required maxlength="1024" placeholder="https://…"/></label>
        <label>Reference label<input v-model="reference.label" maxlength="120" placeholder="Orchestra / recording / interpretation"/></label>
        <button type="button" class="secondary" @click="cueEdit.draft.references.splice(refIndex,1)" title="Remove reference" aria-label="Remove reference"><AppIcon name="trash"/></button>
       </div>
       <button type="button" class="secondary" :disabled="cueEdit.draft.references.length>=8" @click="cueEdit.draft.references.push({url:'',label:null})"><AppIcon name="link"/> Add musical reference</button>

       <p v-if="cueError" role="alert">{{cueError}}</p>
       <div class="cue-actions"><button type="button" class="primary icon-action" title="Apply cue" aria-label="Apply cue" @click="applyCue"><AppIcon name="check"/></button><button type="button" class="secondary icon-action" title="Cancel cue" aria-label="Cancel cue" @click="cancelCue"><AppIcon name="x"/></button></div>
      </div>
     </div>
     <datalist id="programme-musicians"><option v-for="musician in musicianSuggestions" :key="musician" :value="musician"/></datalist>
     <div v-if="setConflict" class="band-pending" role="group" aria-label="Setlist revision conflict">
      <p>Your draft is still here. Refresh and open the current revision to review it, or save this draft as a separate setlist.</p>
      <button type="button" class="secondary" :disabled="!!cueEdit" @click="saveSetAsCopy">Save draft as a new setlist</button>
     </div>
     <div class="band-actions programme-save-bar"><small>{{cueEdit?'Apply or cancel cue first':draftDirty?'Unsaved changes':setId?'Saved revision '+setRevision:'New draft'}}</small><button type="submit" class="primary" :disabled="setConflict||!setName.trim()||!!cueEdit"><AppIcon name="cloud"/> Save setlist</button></div>
    </form></div>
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

.band-workspace{border:0;margin-top:0;padding:0;gap:14px}
.band-workspace-heading,.programme-section-heading,.repertoire-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.band-workspace-heading h3,.programme-section-heading h4,.publish-intro h4{margin:0}
.band-kicker{font-size:.72rem;letter-spacing:.11em;font-weight:700;opacity:.72}
.band-notices{padding:10px 14px;border:1px solid color-mix(in srgb,#b99768 45%,transparent);border-radius:10px;background:color-mix(in srgb,#b99768 9%,transparent)}
.band-notices p{margin:0}
.band-fields{border-color:color-mix(in srgb,currentColor 16%,transparent);border-radius:14px;padding:14px}
.band-fields legend{font-weight:600;padding:0 6px}
.band-setup summary{cursor:pointer;opacity:.8}.band-setup form{margin-top:12px}
.band-hero{display:flex;align-items:center;gap:18px;flex-wrap:wrap;padding:clamp(16px,3vw,26px);border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:18px;background:linear-gradient(120deg,rgba(197,160,106,.13),rgba(70,126,133,.09),transparent)}
.band-hero>div:first-child{flex:1 1 200px;min-width:0}.band-hero h3{margin:5px 0;font-size:clamp(23px,3vw,32px);overflow-wrap:anywhere}.band-hero p{margin:0;opacity:.8}
.band-stat{display:grid;gap:3px;text-align:right}.band-stat strong{font-size:1.55rem}.band-stat small{opacity:.75}
.band-view-tabs{padding:5px;border:1px solid color-mix(in srgb,currentColor 15%,transparent);border-radius:12px}.band-view-tabs button{flex:1}.band-view-tabs button[aria-pressed=true]{border-color:#b99768;box-shadow:inset 0 -2px 0 #b99768}
.repertoire-heading label{flex:1 1 200px}
.programme-entry-heading small{opacity:.76}
.publish-box{display:grid;gap:10px;padding:14px;border-radius:12px;border:1px dashed color-mix(in srgb,currentColor 23%,transparent)}
.publish-intro{flex:1 1 200px}.publish-intro p{margin:5px 0;opacity:.8}
.programme-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.65fr);gap:14px;align-items:start}.programme-layout.read-only{grid-template-columns:1fr}
.saved-programmes{display:grid;align-content:start;gap:10px;background:none;border:0;padding:0;min-width:0}

.programme-editor{background:color-mix(in srgb,currentColor 2%,transparent);min-width:0;gap:12px}
.draft-state{font-size:.75rem;opacity:.8}
.programme-empty{padding:12px;border:1px dashed color-mix(in srgb,currentColor 22%,transparent);border-radius:10px;opacity:.8}
.programme-entry{padding:11px;gap:8px}.entry-number{display:grid;place-items:center;min-width:32px;height:32px;border-radius:9px;background:color-mix(in srgb,currentColor 10%,transparent);font-weight:700}
.programme-entry-heading{align-items:center}.programme-entry-heading>span:not(.drag-handle){flex:1 1 100px;min-width:0;overflow-wrap:anywhere}.programme-entry-heading .drag-handle{cursor:grab;flex:0 0 auto;min-width:0;font-size:1.5rem;padding:0 5px;opacity:.65}.entry-dragging{opacity:.55}
.entry-break{border-style:dashed;background:color-mix(in srgb,#b99768 7%,transparent)}.entry-announcement{border-style:dashed;background:color-mix(in srgb,#6b9db2 8%,transparent)}
.programme-picker{display:grid;gap:8px;padding:12px;border-radius:12px;border:1px solid color-mix(in srgb,currentColor 15%,transparent)}
.programme-picker-results{display:grid;gap:5px;max-height:17rem;overflow:auto;padding:3px}
button.picker-song{justify-content:space-between;text-align:left;white-space:normal;min-width:0;padding:8px 10px}.picker-song>span{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}.picker-song small{font-weight:400;opacity:.75;font-size:.75rem}
.programme-add-options button{flex:1 1 auto}
.programme-no-score{display:grid;gap:8px;padding:12px;border-radius:10px;background:color-mix(in srgb,currentColor 5%,transparent);border:1px solid color-mix(in srgb,currentColor 14%,transparent)}
.programme-quick-fields{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:8px}
.programme-quick-fields input,.programme-quick-fields select{width:100%;min-width:0}
.programme-section-heading h5{margin:0;font-size:1rem}
.programme-capability-note{padding:10px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);border-radius:8px}
@media(max-width:500px){.programme-quick-fields{grid-template-columns:1fr}}
.programme-save-bar{position:sticky;bottom:0;z-index:2;justify-content:space-between;align-items:center;padding:10px;border-radius:10px;background:color-mix(in srgb,var(--panel,#202a34) 96%,transparent);color:#edf1f4;border:1px solid color-mix(in srgb,currentColor 16%,transparent)}

.programme-preview li{padding:8px;border-bottom:1px solid color-mix(in srgb,currentColor 12%,transparent)}
@media(max-width:850px){.programme-layout{grid-template-columns:1fr}}
@media(max-width:500px){.band-fields{padding:10px}.band-hero{gap:12px}.band-hero>div:first-child{flex-basis:100%}.band-stat{text-align:left}.programme-entry-heading button{padding:6px 9px}.programme-entry-heading>span:not(.drag-handle){flex-basis:calc(100% - 50px)}}
.setlist-context{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px;border:1px solid color-mix(in srgb,currentColor 15%,transparent);border-radius:12px}.setlist-context>div{display:grid;gap:4px;min-width:0;overflow-wrap:anywhere}.setlist-context small{opacity:.76}.band-context p{margin:0}.setlist-search{min-width:0}.setlist-search input{width:100%;min-width:0}.saved-programmes>.setlist-search{grid-column:1/-1}

/* Same collection/detail geometry as My songs. Browsing never changes the active draft. */
.band-workspace{--band-accent:#c5a06a;--band-edge:color-mix(in srgb,currentColor 18%,transparent);--band-radius:8px;gap:12px}
.band-fields{border-radius:var(--band-radius);padding:12px}
.band-fields label,.band-actions label{margin:0}
.band-hero{padding:10px 0;border:0;border-radius:0;background:none;gap:14px}
.band-hero h3{font-size:clamp(20px,3vw,26px);margin:0 0 4px}
.band-stat strong{font-size:1.2rem}
.band-collection-detail,.programme-layout.read-only .programme-browser:has(.programme-detail){display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:start;gap:12px}
.band-collection{display:grid;min-width:0;gap:4px;max-height:28rem;overflow:auto;padding:3px}
.band-workspace button.band-choice{display:flex;justify-content:space-between;align-items:center;text-align:left;gap:8px;width:100%;min-width:0;min-height:54px;padding:8px 10px;color:inherit;background:transparent;border:1px solid transparent;border-radius:var(--band-radius);box-shadow:none}
.band-workspace button.band-choice:hover{background:color-mix(in srgb,currentColor 5%,transparent);filter:none}
.band-workspace button.band-choice[aria-pressed=true]{border-color:color-mix(in srgb,var(--band-accent) 70%,transparent);background:color-mix(in srgb,var(--band-accent) 14%,transparent)}
.band-choice-copy{display:grid;gap:3px;min-width:0;flex:1;text-align:left;overflow-wrap:anywhere}
.band-choice-copy small,.band-detail-heading small{font-size:.77rem;opacity:.85}
.band-choice-mark{color:inherit;flex:none;font-weight:700}
.band-detail{display:grid;gap:12px;min-width:0;padding:12px;border:1px solid var(--band-edge);border-radius:var(--band-radius);background:color-mix(in srgb,currentColor 3%,transparent);overflow-wrap:anywhere}
.band-detail-heading h4{margin:0 0 4px;font-size:1.1rem}
.band-detail-group{border-top:1px solid var(--band-edge);padding-top:10px;display:grid;gap:8px}
.band-detail-group h5,.programme-preview h5{margin:0;font-size:.88rem}
.band-detail button,.programme-section-heading button{min-height:44px}
.band-choice:focus-visible,.band-detail button:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.programme-browser,.saved-programmes{display:grid;align-content:start;grid-template-columns:minmax(0,1fr);gap:10px;min-width:0}
.programme-layout:not(.read-only) .programme-preview{max-height:18rem;overflow:auto}
.programme-preview{min-width:0;border-top:1px solid var(--band-edge);padding-top:10px}
.programme-preview ol{margin:4px 0 0;padding-inline-start:1.4rem}
.programme-preview li{margin:0;padding:8px 4px}
.programme-preview li small{display:block;margin:4px 0;font-size:.78rem}
.programme-preview li button{margin:5px 0;max-width:100%}
.band-selection-empty{margin:0;opacity:.8;padding:12px}
@media(max-width:850px){
 .band-collection-detail,.programme-layout.read-only .programme-browser:has(.programme-detail){grid-template-columns:minmax(0,1fr)}
 .band-collection{max-height:min(34dvh,260px)}
 .programme-layout{grid-template-columns:minmax(0,1fr)}
 .programme-layout:not(.read-only) .programme-preview{max-height:12rem}
 .band-detail .band-actions button{flex:1 1 120px}
}
@media(max-width:500px){.band-hero>div:first-child{flex-basis:100%}.band-hero{gap:8px}.band-detail{padding:10px}}
@media(forced-colors:active){.band-workspace button.band-choice[aria-pressed=true]{border:2px solid Highlight}}
@media(prefers-reduced-motion:reduce){.band-workspace button.band-choice{transition:none}}
/* Keep occurrence controls and the running-order summary usable on compact screens. */
.programme-entry-heading{display:grid;grid-template-columns:32px minmax(0,1fr) auto;align-items:start;gap:8px}
.entry-identity{display:grid;gap:4px;min-width:0;overflow-wrap:anywhere}
.entry-identity :deep(.library-status)>span{min-width:0;flex:0 1 auto}
.entry-identity small{font-size:.77rem;line-height:1.4;opacity:.85}
.entry-tools{display:flex;align-items:center;flex-wrap:wrap;gap:4px}
.entry-tools button.secondary{padding:7px;min-width:44px;min-height:44px;justify-content:center}
.programme-entry-heading .drag-handle{display:inline-flex;align-items:center;padding:6px;min-width:0}
.programme-entry details summary{font-weight:600;line-height:1.4;padding:8px 0}
.programme-entry details summary svg{vertical-align:middle;width:16px;height:16px}
.programme-entry details[open]{border-top:1px solid var(--band-edge)}
.programme-entry textarea{width:100%;max-width:100%;min-width:0;font:inherit;box-sizing:border-box}
.programme-editor .band-actions button,.programme-detail .band-actions button{display:inline-flex;align-items:center;justify-content:center;gap:6px}
.programme-editor .picker-song>svg{flex:none}
@media(max-width:1200px){.entry-tools{grid-column:2/-1}}
@media(max-width:500px){.entry-tools{grid-column:1/-1}.programme-picker-results{max-height:12rem}}
.programme-set-label{font-size:.77rem;font-weight:650;letter-spacing:.03em;opacity:.85;border-bottom:1px solid var(--band-edge);padding-bottom:5px}
.programme-preview .programme-preview-break{border-block:1px dashed var(--band-edge);background:color-mix(in srgb,#b99768 8%,transparent)}
.canonical-publish{display:grid;gap:8px;margin-block:12px;padding:14px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:12px;background:color-mix(in srgb,currentColor 4%,transparent)}
.canonical-publish h4,.canonical-publish p{margin:0}.canonical-publish small{overflow-wrap:anywhere}

/* Selected-occurrence editing is an isolated draft. No full-size editor until requested. */
.programme-cue-editor{display:grid;gap:8px;border-top:1px solid var(--band-edge);padding-top:8px}
.programme-cue-editor label{margin:0}
.programme-cue-editor textarea{width:100%;min-width:0}
.cue-actions{display:flex;justify-content:flex-end;gap:8px}
.cue-actions button{min-width:44px;min-height:44px}
.programme-picker>summary{cursor:pointer;display:flex;align-items:center;gap:8px;min-height:44px;font-weight:650}
.programme-picker-content{display:grid;gap:8px;padding-top:8px}
.programme-entry-heading{grid-template-columns:24px minmax(0,1fr) auto}
.entry-number{min-width:24px;height:24px;border-radius:4px;font-size:.85rem}
.programme-entry{padding:8px;gap:4px}
.band-context{padding:8px;gap:4px}
.band-context label{margin:0}
.band-context-caption{display:flex;justify-content:flex-end;gap:8px}
.programme-layout:not(.read-only){grid-template-columns:minmax(0,1fr) minmax(0,2fr)}
@media(max-width:850px){.programme-layout:not(.read-only){grid-template-columns:minmax(0,1fr)}}
</style>
