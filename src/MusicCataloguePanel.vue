<script setup lang="ts">
import {computed,ref,shallowRef,watch,onBeforeUnmount} from 'vue';
import {cloudAccount as account} from './cloudAccount';
import {searchWorks,selectWorkDetails,type MusicCatalogue,type VariantHead} from './domain/musicCatalogue';
const props=defineProps<{openCopy:(bytes:Blob)=>Promise<void>}>();
const catalogue=shallowRef<MusicCatalogue|null>(null);
const query=ref(''),selected=ref(''),busy=ref(false),notice=ref('');
const genre=ref('all');
const requested=ref<Record<string,number>>({});
let active:AbortController|null=null;
const works=computed(()=>catalogue.value?searchWorks(catalogue.value,query.value).filter(w=>genre.value==='all'||w.genre===genre.value):[]);
const detail=computed(()=>catalogue.value?selectWorkDetails(catalogue.value,selected.value):null);
function reset(){
 active?.abort();active=null;catalogue.value=null;selected.value='';query.value='';genre.value='all';requested.value={};busy.value=false;notice.value='';
}
watch(account.sessionGeneration,reset,{flush:'sync'});
onBeforeUnmount(reset);
async function run(action:(signal:AbortSignal)=>Promise<void>){
 if(busy.value||!account.expiresAt.value)return;
 const controller=new AbortController();active=controller;busy.value=true;notice.value='';
 try{await action(controller.signal)}
 catch{if(active===controller)notice.value='The catalogue request could not be completed. Your local songs are unchanged.'}
 finally{if(active===controller){active=null;busy.value=false}}
}
function refresh(){void run(async signal=>{
 const result=await account.musicCatalogue(signal);
 if(signal.aborted)return;
 catalogue.value=result;
 if(!result.works.some(w=>w.id===selected.value))selected.value='';
 requested.value={};
});}
function openRevision(head:VariantHead){
 const revision=requested.value[head.variant.id]??head.revision;
 if(!Number.isSafeInteger(revision)||revision<1||revision>head.revision)return;
 void run(async signal=>{
  const bytes=await account.downloadVariantRevision({variantId:head.variant.id,revision},signal);
  if(signal.aborted)return;
  await props.openCopy(bytes);
  if(!signal.aborted)notice.value='Opened an independent local copy. The saved revision is unchanged.';
 });
}
</script>
<template>
 <section class="canonical-library" aria-labelledby="canonical-title">
  <div class="catalogue-heading"><div><h3 id="canonical-title">Works &amp; arrangements</h3><p>Browse musical works, their different arrangements and exact saved score revisions.</p></div><button type="button" class="secondary" :disabled="busy" @click="refresh">{{catalogue?'Refresh catalogue':'Load music catalogue'}}</button></div>
  <p v-if="busy" role="status">Contacting the music catalogue…</p>
  <p v-if="notice" role="status">{{notice}}</p>
  <template v-if="catalogue">
   <div v-if="!detail" class="catalogue-browser">
    <div class="catalogue-toolbar"><label>Search works<input type="search" v-model="query" placeholder="Title, composer or arranger"/></label><label>Genre<select v-model="genre"><option value="all">All genres</option><option v-for="g in ['tango','vals','milonga','cortina','other','unspecified']" :key="g" :value="g">{{g}}</option></select></label></div>
    <p v-if="!catalogue.works.length">No canonical works yet. Existing local songs and private cloud copies remain available separately.</p>
    <p v-else-if="!works.length">No matching works.</p>
    <div class="catalogue-grid">
     <button v-for="work in works" :key="work.id" type="button" class="secondary work-tile" @click="selected=work.id">
      <span class="genre-label">{{work.genre}}</span><strong>{{work.title}}</strong><small>{{work.composerCredits.join(', ')||'Composer not specified'}}</small><small>{{catalogue.arrangements.filter(a=>a.workId===work.id).length}} arrangements</small>
     </button>
    </div>
   </div>
   <div v-else class="work-detail">
    <button type="button" class="secondary" @click="selected=''">← Back to works</button>
    <div class="work-detail-heading"><span class="genre-label">{{detail.work.genre}}</span><h2>{{detail.work.title}}</h2><p>{{detail.work.composerCredits.join(', ')||'Composer not specified'}}</p><p v-if="detail.work.lyricistCredits.length">Lyrics: {{detail.work.lyricistCredits.join(', ')}}</p></div>
    <h3>Arrangements</h3><p v-if="!detail.arrangements.length">No arrangements defined yet.</p>
    <article v-for="group in detail.arrangements" :key="group.arrangement.id" class="arrangement-card">
     <h4>{{group.arrangement.name}}</h4><p>{{group.arrangement.arrangerCredits.join(', ')||'Arranger not specified'}}</p>
     <p v-if="!group.variants.length">No variants defined yet.</p>
     <section v-for="head in group.variants" :key="head.variant.id" class="variant-card">
      <div class="variant-heading"><strong>{{head.variant.name}}</strong><span>{{head.revision?'Latest revision '+head.revision:'No saved score'}}</span></div>
      <div class="part-list"><span v-for="part in head.variant.partIds" :key="part">{{part}}</span></div>
      <small v-if="head.variant.derivedFrom">Derived from another variant, revision {{head.variant.derivedFrom.revision}}</small>
      <div v-if="head.revision" class="revision-actions"><label>Open revision<input type="number" min="1" :max="head.revision" step="1" :value="requested[head.variant.id]??head.revision" @input="requested[head.variant.id]=Number(($event.target as HTMLInputElement).value)"/></label><button type="button" class="primary" :disabled="busy||!Number.isSafeInteger(requested[head.variant.id]??head.revision)||(requested[head.variant.id]??head.revision)<1||(requested[head.variant.id]??head.revision)>head.revision" @click="openRevision(head)">Open local copy</button></div>
     </section>
    </article>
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
</style>
