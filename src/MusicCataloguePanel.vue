<script setup lang="ts">
import {computed,ref,shallowRef,watch,onBeforeUnmount,nextTick} from 'vue';
import AppIcon from './AppIcon.vue';
import LibraryStatus from './LibraryStatus.vue';
import {cloudAccount as account} from './cloudAccount';
import {CloudError,prepareVariantCommit,type VariantCommitOperation} from './cloudClient';
import {searchWorks,selectWorkDetails,parseMusicalWork,parseMusicalArrangement,parseMusicalVariant,matchesVariantParts,type MusicCatalogue,type VariantHead,type WorkGenre,type CatalogueDefinitionCommand} from './domain/musicCatalogue';
import {projectInstruments,type Project} from './music';
import {listLocalSongs,readLocalSong,type LocalSongSummary} from './localProjects';
import {exportProjectZip} from './io';
import type {CanonicalPublishSelection} from './cloudBands';

const props=defineProps<{visible:boolean;query:string;currentProject?:Project;openCopy:(bytes:Blob)=>Promise<void>}>();
const emit=defineEmits<{publishRevision:[source:CanonicalPublishSelection];'update:query':[query:string]}>();
const catalogue=shallowRef<MusicCatalogue|null>(null);
const selected=ref(''),busy=ref(false),notice=ref(''),fresh=ref(false);
const genre=ref('all');
const workHeading=ref<HTMLElement|null>(null);
let workTrigger:HTMLElement|null=null;
function chooseWork(id:string,event:MouseEvent){
 selected.value=id;workTrigger=event.currentTarget as HTMLElement;
 if(window.matchMedia('(max-width:760px)').matches)void nextTick(()=>workHeading.value?.focus());
}
function backToWorks(){selected.value='';void nextTick(()=>{if(workTrigger?.isConnected)workTrigger.focus();});}
const requested=ref<Record<string,number>>({});
let active:AbortController|null=null;
const works=computed(()=>catalogue.value?searchWorks(catalogue.value,props.query).filter(w=>genre.value==='all'||w.genre===genre.value):[]);
const detail=computed(()=>catalogue.value&&(editor.value||works.value.some(work=>work.id===selected.value))?selectWorkDetails(catalogue.value,selected.value):null);

type Editor='work'|'arrangement'|'variant'|'commit';
type Pending={kind:'definition';command:CatalogueDefinitionCommand}|{kind:'commit';operation:VariantCommitOperation};
const editorElement=ref<HTMLElement|null>(null);
const editor=ref<Editor|null>(null),pending=shallowRef<Pending|null>(null);
const name=ref(''),composer=ref(''),lyricist=ref(''),arranger=ref(''),workGenre=ref<WorkGenre>('unspecified'),parts=ref('');
const parentArrangement=ref(''),targetVariant=shallowRef<VariantHead|null>(null);
const originVariant=ref(''),originRevision=ref(1);
const possibleOrigins=computed(()=>detail.value?.arrangements.flatMap(group=>group.variants.filter(h=>h.revision>0).map(head=>({head,arrangement:group.arrangement.name})))??[]);
const originHead=computed(()=>possibleOrigins.value.find(entry=>entry.head.variant.id===originVariant.value)?.head);
const localChoices=shallowRef<LocalSongSummary[]>([]),sourceId=ref('current');
const source=shallowRef<{project:Project;title:string;parts:string[]}|null>(null);
const sourceReady=computed(()=>!!targetVariant.value&&!!source.value&&matchesVariantParts(targetVariant.value.variant.partIds,source.value.parts));
const locked=computed(()=>busy.value||!!pending.value);
const canWrite=computed(()=>fresh.value&&!locked.value&&!editor.value);
const lines=(text:string)=>text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
const genres:WorkGenre[]=['tango','vals','milonga','cortina','other','unspecified'];

function closeEditor(){if(!locked.value){editor.value=null;source.value=null;targetVariant.value=null;}}
function reset(){
 active?.abort();active=null;catalogue.value=null;selected.value='';genre.value='all';requested.value={};busy.value=false;notice.value='';fresh.value=false;
 pending.value=null;editor.value=null;source.value=null;targetVariant.value=null;localChoices.value=[];sourceId.value='current';name.value='';composer.value='';lyricist.value='';arranger.value='';parts.value='';originVariant.value='';originRevision.value=1;
}
watch(account.sessionGeneration,reset,{flush:'sync'});
onBeforeUnmount(reset);
async function run(action:(signal:AbortSignal)=>Promise<void>){
 if(busy.value||!account.expiresAt.value)return;
 const controller=new AbortController();active=controller;busy.value=true;notice.value='';
 try{await action(controller.signal)}
 catch(error){
  if(active!==controller)return;
  if(error instanceof CloudError&&error.code==='unknown_message_type')notice.value='The connected backend does not support this catalogue action yet.';
  else notice.value='The catalogue request could not be completed. Your local songs are unchanged.';
 }
 finally{if(active===controller){active=null;busy.value=false}}
}
async function readCatalogue(signal:AbortSignal){
 fresh.value=false;
 const result=await account.musicCatalogue(signal);
 if(signal.aborted)return;
 catalogue.value=result;fresh.value=true;
 if(!result.works.some(w=>w.id===selected.value))selected.value='';
 // Refresh moves the head, not an explicit choice of an immutable revision.
 // Account changes and unmounts still clear choices in reset().
}
function refresh(){void run(readCatalogue);}
function start(kind:Editor,arrangementId='',head:VariantHead|null=null){
 if(!canWrite.value)return;
 editor.value=kind;name.value='';composer.value='';lyricist.value='';arranger.value='';workGenre.value='unspecified';parts.value='';
 parentArrangement.value=arrangementId;targetVariant.value=head;originVariant.value='';originRevision.value=1;
 source.value=null;sourceId.value=props.currentProject?'current':'';localChoices.value=[];notice.value='';
 void nextTick(()=>editorElement.value?.scrollIntoView({block:'nearest'}));
 if(kind==='variant'||kind==='commit')void run(async signal=>{
  const choices=await listLocalSongs();if(!signal.aborted)localChoices.value=choices;
 });
}
function captureSource(){
 if(locked.value||!sourceId.value)return;
 source.value=null;
 void run(async signal=>{
  // Capture an explicit local source; a later selection or edit cannot change
  // the bytes of a prepared operation. Never upload merely by choosing a score.
  const project=sourceId.value==='current'?(props.currentProject?JSON.parse(JSON.stringify(props.currentProject)) as Project:undefined):await readLocalSong(sourceId.value);
  if(signal.aborted)return;
  if(!project){notice.value='That local score is no longer available. Choose another source.';return;}
  source.value={project,title:project.title.trim()||'Untitled tango',parts:projectInstruments(project)};
 });
}
function revisionChoice(head:VariantHead){return requested.value[head.variant.id]??head.revision;}
function hasExplicitRevision(head:VariantHead){return Object.hasOwn(requested.value,head.variant.id);}
function isRevisionAvailable(head:VariantHead){
 const revision=revisionChoice(head);
 return Number.isSafeInteger(revision)&&revision>=1&&revision<=head.revision;
}
function useLatestRevision(head:VariantHead){delete requested.value[head.variant.id];}
function publishRevision(head:VariantHead){
 if(locked.value||editor.value||!fresh.value||!isRevisionAvailable(head))return;
 const revision=revisionChoice(head);
 const work=detail.value?.work,arrangement=detail.value?.arrangements.find(group=>group.arrangement.id===head.variant.arrangementId)?.arrangement;
 if(!work||!arrangement)return;
 // Handoff only. The destination and confirmation live in the band workspace.
 emit('publishRevision',{title:work.title,workId:work.id,arrangementId:arrangement.id,variantId:head.variant.id,revision,
  arrangementName:arrangement.name,variantName:head.variant.name,partIds:[...head.variant.partIds],
  composerCredits:[...work.composerCredits],arrangerCredits:[...arrangement.arrangerCredits]});
}
function openRevision(head:VariantHead){
 if(locked.value||editor.value||!isRevisionAvailable(head))return;
 const revision=revisionChoice(head);
 void run(async signal=>{
  const bytes=await account.downloadVariantRevision({variantId:head.variant.id,revision},signal);
  if(signal.aborted)return;
  await props.openCopy(bytes);
  if(!signal.aborted)notice.value='Opened an independent local copy. The saved revision is unchanged.';
 });
}
async function sendPending(signal:AbortSignal){
 const operation=pending.value;if(!operation)return;
 let confirmation='';
 try{
  if(operation.kind==='definition'){
   await account.createCatalogueDefinition(operation.command,signal);
   if(signal.aborted)return;
   if(operation.command.type==='CreateMusicalWork'){selected.value=operation.command.payload.id;genre.value='all';emit('update:query','');}
   confirmation='Catalogue definition saved.';
  }else{
   const receipt=await account.commitVariantRevision(operation.operation,signal);
   if(signal.aborted)return;
   confirmation='Revision '+receipt.revision+' committed. Earlier versions and your local score are unchanged.';
  }
 }catch(error){
  if(signal.aborted)return;
  if(error instanceof CloudError&&error.code==='revision_conflict'){
   pending.value=null;editor.value=null;targetVariant.value=null;fresh.value=false;
   notice.value='The catalogue changed. No overwrite was made. Refresh and explicitly choose the target again.';
  }else if(error instanceof CloudError&&['invalid_payload','unknown_message_type','command_id_reused'].includes(error.code)){
   pending.value=null;fresh.value=false;editor.value=null;
   notice.value='The server rejected this operation. Refresh before trying again.';
  }else{
   notice.value='Cloud acknowledgement is unavailable. Retry the same operation or discard the retry; your local score is unchanged.';
  }
  return;
 }
 pending.value=null;editor.value=null;targetVariant.value=null;source.value=null;
 // A receipt may be historical after a lost response. Read the actual current
 // head rather than assuming receipt.revision is still the latest.
 try{await readCatalogue(signal);}
 catch{if(!signal.aborted){fresh.value=false;notice.value=confirmation+' Refresh the catalogue before another write.';}return;}
 if(!signal.aborted)notice.value=confirmation;
}
function saveDefinition(){
 if(!fresh.value||locked.value||!editor.value||editor.value==='commit')return;
 try{
  let command:CatalogueDefinitionCommand;
  const id=crypto.randomUUID(),newId=crypto.randomUUID();
  if(editor.value==='work')command={id,type:'CreateMusicalWork',payload:parseMusicalWork({id:newId,title:name.value.trim(),composerCredits:lines(composer.value),lyricistCredits:lines(lyricist.value),genre:workGenre.value})};
  else if(editor.value==='arrangement')command={id,type:'CreateMusicalArrangement',payload:parseMusicalArrangement({id:newId,workId:selected.value,name:name.value.trim(),arrangerCredits:lines(arranger.value)})};
  else {
   const head=originHead.value;
   if(originVariant.value&&(!head||!Number.isSafeInteger(originRevision.value)||originRevision.value<1||originRevision.value>head.revision))throw Error('invalid origin');
   command={id,type:'CreateMusicalVariant',payload:parseMusicalVariant({id:newId,arrangementId:parentArrangement.value,name:name.value.trim(),partIds:lines(parts.value),derivedFrom:head?{variantId:head.variant.id,revision:originRevision.value}:null})};
  }
  pending.value={kind:'definition',command};void run(sendPending);
 }catch{notice.value='Check the title, credits, distinct part IDs and source revision. Titles may have up to 250 characters; use one credit or part per line.';}
}
function saveRevision(){
 const head=targetVariant.value,captured=source.value;
 if(!fresh.value||locked.value||!head||!captured||!sourceReady.value)return;
 void run(async signal=>{
  const bytes=await exportProjectZip(captured.project);
  if(signal.aborted)return;
  const operation=await prepareVariantCommit(head.variant.id,head.revision,bytes);
  if(signal.aborted)return;
  pending.value={kind:'commit',operation};
  await sendPending(signal);
 });
}
function discardRetry(){
 if(locked.value&&!busy.value&&pending.value&&window.confirm('The server may already have saved this operation. Discard its retry and refresh the catalogue?')){
  pending.value=null;editor.value=null;targetVariant.value=null;source.value=null;fresh.value=false;
  notice.value='Retry discarded locally. Refresh to see whether the operation was saved.';
 }
}
</script>
<template>
 <section class="canonical-library" aria-labelledby="canonical-title">
  <div class="catalogue-heading"><div><h3 id="canonical-title">Works &amp; arrangements</h3></div><div class="catalogue-actions"><button type="button" class="secondary" :disabled="locked||!!editor" @click="refresh"><AppIcon name="refresh-cw"/> {{catalogue?'Refresh catalogue':'Load music catalogue'}}</button><button v-if="catalogue" type="button" class="primary" :disabled="!canWrite" @click="start('work')"><AppIcon name="plus"/> New work</button></div></div>
  <div v-if="pending" class="catalogue-pending"><LibraryStatus state="pending" label="Awaiting cloud acknowledgement"/><p>{{pending.kind==='commit'?'Retry uses the same revision target, command and score bytes.':'Retry uses the same definition and command identity.'}}</p><div class="catalogue-actions"><button type="button" class="primary" :disabled="busy" @click="run(sendPending)">Retry catalogue operation</button><button type="button" class="secondary" :disabled="busy" @click="discardRetry">Discard retry</button></div></div>
  <p v-if="busy" role="status">Working on catalogue request…</p>
  <p v-if="notice" role="status">{{notice}}</p>
  <template v-if="catalogue">
   <div v-if="!fresh&&!pending&&!busy" class="catalogue-pending"><LibraryStatus state="unknown" label="Catalogue needs refresh"/> Refresh before making another change.</div>
   <div v-if="editor" ref="editorElement" class="catalogue-editor" role="region" aria-label="Catalogue editor">
    <div class="catalogue-heading"><h4>{{editor==='work'?'New musical work':editor==='arrangement'?'New arrangement':editor==='variant'?'New roster variant':'Commit score revision'}}</h4><button type="button" class="secondary" :disabled="locked" @click="closeEditor"><AppIcon name="x"/> Cancel</button></div>
    <form v-if="editor!=='commit'" @submit.prevent="saveDefinition" class="catalogue-form">
     <fieldset :disabled="locked">
      <label>{{editor==='work'?'Work title':editor==='arrangement'?'Arrangement name':'Variant name'}}<input v-model="name" required maxlength="250"/></label>
      <template v-if="editor==='work'">
       <label>Genre<select v-model="workGenre"><option v-for="g in genres" :key="g" :value="g">{{g}}</option></select></label>
       <label>Composer credits (one per line)<textarea v-model="composer" rows="2"/></label><label>Lyricist credits (one per line)<textarea v-model="lyricist" rows="2"/></label>
       <p>Identical titles remain separate works. No score or arrangement is required.</p>
      </template>
      <template v-else-if="editor==='arrangement'">
       <p>Work: <strong>{{detail?.work.title}}</strong></p><label>Arranger credits (one per line)<textarea v-model="arranger" rows="2"/></label>
      </template>
      <template v-else>
       <p>Arrangement: <strong>{{detail?.arrangements.find(group=>group.arrangement.id===parentArrangement)?.arrangement.name}}</strong></p>
       <label>Part IDs (one per line)<textarea v-model="parts" required rows="4" placeholder="Piano&#10;Violin I&#10;Bandoneon I"/></label>
       <button v-if="source" type="button" class="secondary" @click="parts=source.parts.join('\n')">Use selected score's part IDs</button>
       <label>Derived from (optional)<select v-model="originVariant" @change="originRevision=originHead?.revision??1"><option value="">Independent variant</option><option v-for="item in possibleOrigins" :key="item.head.variant.id" :value="item.head.variant.id">{{item.arrangement}} · {{item.head.variant.name}}</option></select></label>
       <label v-if="originHead">Source revision<input type="number" min="1" :max="originHead.revision" v-model.number="originRevision" required/></label>
       <p>The roster is fixed for this variant. A different roster is a new variant.</p>
      </template>
      <button type="submit" class="primary" :disabled="!fresh"><AppIcon name="save"/> {{editor==='work'?'Create work':editor==='arrangement'?'Create arrangement':'Create variant'}}</button>
     </fieldset>
    </form>
    <div v-if="editor==='variant'||editor==='commit'" class="catalogue-source">
     <div v-if="editor==='commit'&&targetVariant"><p>Target: <strong>{{targetVariant.variant.name}}</strong> · {{targetVariant.revision?'base revision '+targetVariant.revision:'first revision'}}</p><div class="part-list"><span v-for="part in targetVariant.variant.partIds" :key="part">{{part}}</span></div></div>
     <label>Local score source<select v-model="sourceId" :disabled="locked" @change="source=null"><option value="">Choose a score</option><option v-if="currentProject" value="current">Currently open · {{currentProject.title||'Untitled tango'}}</option><option v-for="song in localChoices" :key="song.id" :value="song.id">{{song.title}} · {{new Date(song.updatedAt).toLocaleString()}}</option></select></label>
     <button type="button" class="secondary" :disabled="locked||!sourceId" @click="captureSource"><AppIcon name="device"/> Use local score</button>
     <div v-if="source" class="source-preview"><LibraryStatus state="local" :label="'Selected local score: '+source.title"/><div class="part-list"><span v-for="part in source.parts" :key="part">{{part}}</span></div></div>
     <p v-if="editor==='commit'&&source&&!sourceReady">The selected score has a different roster. Choose the matching score or create a separate variant; nothing was uploaded.</p>
     <button v-if="editor==='commit'&&targetVariant" type="button" class="primary" :disabled="locked||!fresh||!sourceReady" @click="saveRevision"><AppIcon name="upload"/> Commit revision {{targetVariant.revision+1}}</button>
     <small v-if="editor==='commit'">Creates an immutable private cloud revision. Existing revisions and local music stay unchanged.</small>
    </div>
   </div>
   <div class="catalogue-collection-detail" :class="{'has-detail':!!detail}">
   <div class="catalogue-browser">
    <div class="catalogue-toolbar"><label>Genre<select v-model="genre"><option value="all">All genres</option><option v-for="g in genres" :key="g" :value="g">{{g}}</option></select></label></div>
    <p v-if="!catalogue.works.length">No canonical works yet. Create a work to start; local songs and private copies stay separate.</p>
    <p v-else-if="!works.length">No matching works.</p>
    <div class="catalogue-grid">
     <button v-for="work in works" :key="work.id" type="button" class="secondary work-tile" :aria-pressed="detail?.work.id===work.id" :disabled="!!editor||locked" @click="chooseWork(work.id,$event)">
      <strong>{{work.title}}</strong><small>{{work.genre}} · {{work.composerCredits.join(', ')||'Composer not specified'}}</small><small>{{catalogue.arrangements.filter(a=>a.workId===work.id).length}} arrangements</small>
     </button>
    </div>
   </div>
   <div v-if="detail" class="work-detail">
    <button type="button" class="secondary" :disabled="!!editor||locked" @click="backToWorks"><AppIcon name="arrow-left"/> Back to works</button>
    <div class="work-detail-heading"><span class="genre-label">{{detail.work.genre}}</span><h2 ref="workHeading" tabindex="-1">{{detail.work.title}}</h2><p>{{detail.work.composerCredits.join(', ')||'Composer not specified'}}</p><p v-if="detail.work.lyricistCredits.length">Lyrics: {{detail.work.lyricistCredits.join(', ')}}</p></div>
    <div class="catalogue-heading"><h3>Arrangements</h3><button type="button" class="secondary" :disabled="!canWrite" @click="start('arrangement')"><AppIcon name="plus"/> New arrangement</button></div><p v-if="!detail.arrangements.length">No arrangements defined yet.</p>
    <article v-for="group in detail.arrangements" :key="group.arrangement.id" class="arrangement-card">
     <div class="catalogue-heading"><div><h4>{{group.arrangement.name}}</h4><p>{{group.arrangement.arrangerCredits.join(', ')||'Arranger not specified'}}</p></div><button type="button" class="secondary" :disabled="!canWrite" @click="start('variant',group.arrangement.id)"><AppIcon name="plus"/> New variant</button></div>
     <p v-if="!group.variants.length">No variants defined yet.</p>
     <section v-for="head in group.variants" :key="head.variant.id" class="variant-card">
      <div class="variant-heading"><strong>{{head.variant.name}}</strong><LibraryStatus :state="head.revision?'cloud':'draft'" :label="head.revision?'Latest revision '+head.revision:'No saved score'"/></div>
      <div class="part-list"><span v-for="part in head.variant.partIds" :key="part">{{part}}</span></div>
      <small v-if="head.variant.derivedFrom">Derived from {{possibleOrigins.find(item=>item.head.variant.id===head.variant.derivedFrom?.variantId)?.head.variant.name||head.variant.derivedFrom.variantId}} · revision {{head.variant.derivedFrom.revision}}</small>
      <div class="revision-actions"><template v-if="head.revision"><label>Revision<input type="number" min="1" :max="head.revision" step="1" :value="revisionChoice(head)" @input="requested[head.variant.id]=Number(($event.target as HTMLInputElement).value)"/></label><button v-if="hasExplicitRevision(head)" type="button" class="secondary" :disabled="locked||!!editor" @click="useLatestRevision(head)">Use latest revision</button><button type="button" class="secondary" :disabled="locked||!!editor||!isRevisionAvailable(head)" @click="openRevision(head)"><AppIcon name="folder-open"/> Open local copy</button><button type="button" class="secondary" :disabled="locked||!!editor||!fresh||!isRevisionAvailable(head)" @click="publishRevision(head)"><AppIcon name="upload"/> Share revision {{revisionChoice(head)}} with band</button></template><button type="button" class="primary" :disabled="!canWrite" @click="start('commit',group.arrangement.id,head)"><AppIcon name="upload"/> {{head.revision?'Commit new revision':'Commit first score'}}</button></div>
      <p v-if="hasExplicitRevision(head)&&!isRevisionAvailable(head)" role="status">The selected revision is unavailable. Choose a saved revision or use the latest.</p>
     </section>
    </article>
   </div>
   </div>
  </template>
 </section>
</template>
<style scoped>
.canonical-library{display:grid;gap:14px;margin:1rem 0 1.5rem;padding:clamp(12px,2vw,20px);border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:16px;background:color-mix(in srgb,currentColor 3%,transparent)}
.catalogue-heading,.variant-heading,.revision-actions,.catalogue-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.catalogue-heading h3,.catalogue-heading p,.work-detail-heading p,.arrangement-card h4,.arrangement-card p{margin:0}
.catalogue-heading p,.arrangement-card p{opacity:.8;margin-top:5px}
.catalogue-toolbar{align-items:end;margin-bottom:12px}.catalogue-toolbar label,.revision-actions label{display:grid;gap:5px;flex:1;min-width:100px}
.catalogue-toolbar input,.catalogue-toolbar select,.revision-actions input{min-width:0;width:100%}
.catalogue-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:10px}
button.work-tile{display:grid;text-align:left;justify-items:start;align-content:start;padding:16px;gap:7px;min-height:110px;overflow-wrap:anywhere;white-space:normal}
.work-tile strong{font-size:1.15rem}.work-tile small{opacity:.85}
.genre-label{font-size:.72rem;text-transform:uppercase;letter-spacing:.08em;font-weight:700;opacity:.8}
.work-detail{display:grid;gap:12px}.work-detail>button{justify-self:start}
.work-detail-heading{border-radius:14px;padding:22px;background:linear-gradient(125deg,rgba(197,160,106,.16),rgba(70,126,133,.08))}
.work-detail-heading h2{margin:6px 0;font-size:clamp(24px,4vw,36px);overflow-wrap:anywhere}
.arrangement-card,.variant-card{display:grid;gap:10px;padding:14px;border:1px solid color-mix(in srgb,currentColor 17%,transparent);border-radius:12px;min-width:0;overflow-wrap:anywhere}
.arrangement-card h4{font-size:1.1rem}.variant-card{background:color-mix(in srgb,currentColor 3%,transparent)}
.variant-heading span{font-size:.8rem;opacity:.8}.part-list{display:flex;gap:6px;flex-wrap:wrap}.part-list span{font-size:.8rem;padding:4px 8px;border-radius:20px;border:1px solid color-mix(in srgb,currentColor 20%,transparent)}
.revision-actions{justify-content:flex-start;align-items:end}.revision-actions label{flex:0 1 120px}.revision-actions button{flex:0 1 auto}
.catalogue-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.catalogue-editor,.catalogue-pending,.catalogue-source{display:grid;gap:10px;padding:14px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);border-radius:12px}
.catalogue-editor{background:color-mix(in srgb,currentColor 4%,transparent)}
.catalogue-editor h4,.catalogue-editor p,.catalogue-source p,.catalogue-pending p{margin:0}
.catalogue-form fieldset{display:grid;gap:10px;margin:0;padding:0;border:0;min-width:0}
.catalogue-form label,.catalogue-source label{display:grid;gap:5px;min-width:0}
.catalogue-form input,.catalogue-form select,.catalogue-form textarea,.catalogue-source select{width:100%;min-width:0}
.catalogue-form button,.catalogue-source button{justify-self:start}
.source-preview{display:grid;gap:8px;padding:10px;border-radius:8px;background:color-mix(in srgb,currentColor 5%,transparent)}
@media(max-width:500px){.catalogue-actions{width:100%}.catalogue-actions button{flex:1 1 auto}.catalogue-editor{padding:10px}}
</style>
