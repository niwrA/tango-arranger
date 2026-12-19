// Wire adapter for the owner-scoped music catalogue. Never infer identity from labels.
export type WorkGenre='tango'|'vals'|'milonga'|'cortina'|'other'|'unspecified';
export interface MusicalWork {id:string;title:string;composerCredits:string[];lyricistCredits:string[];genre:WorkGenre}
export interface MusicalArrangement {id:string;workId:string;name:string;arrangerCredits:string[]}
export interface RevisionRef {variantId:string;revision:number}
export interface MusicalVariant {id:string;arrangementId:string;name:string;partIds:string[];derivedFrom:RevisionRef|null}
export interface VariantHead {variant:MusicalVariant;revision:number}
export interface MusicCatalogue {works:MusicalWork[];arrangements:MusicalArrangement[];variants:VariantHead[]}
export interface VariantSnapshot extends RevisionRef {commandId:string;attachment:{attachmentId:string;size:number;sha256:string};committedAt:string}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const genres:readonly WorkGenre[]=['tango','vals','milonga','cortina','other','unspecified'];
function fail():never{throw new Error('invalid_catalogue_response')}
function obj(x:unknown):Record<string,unknown>{if(!x||typeof x!=='object'||Array.isArray(x))return fail();return x as Record<string,unknown>}
function id(x:unknown):string{if(typeof x!=='string'||!uuid.test(x)||x==='00000000-0000-0000-0000-000000000000')return fail();return x.toLowerCase()}
function label(x:unknown,max:number):string{if(typeof x!=='string'||!x.trim()||x.length>max||/[\u0000-\u001f\u007f-\u009f]/.test(x))return fail();return x}
function labels(x:unknown,max:number,length:number):string[]{if(!Array.isArray(x)||x.length>max)return fail();return x.map(v=>label(v,length))}
function revision(x:unknown,min:number):number{if(typeof x!=='number'||!Number.isSafeInteger(x)||x<min)return fail();return x}
function array<T>(x:unknown,map:(item:unknown)=>T):T[]{if(!Array.isArray(x)||x.length>512)return fail();return x.map(map)}
function unique<T>(xs:T[],key:(item:T)=>string):Map<string,T>{const map=new Map(xs.map(x=>[key(x),x]));if(map.size!==xs.length)return fail();return map}
function ref(x:unknown):RevisionRef{const v=obj(x);return {variantId:id(v.variantId),revision:revision(v.revision,1)}}
export function parseMusicalWork(item:unknown):MusicalWork{
 const w=obj(item);if(!genres.includes(w.genre as WorkGenre))return fail();
 return {id:id(w.id),title:label(w.title,250),composerCredits:labels(w.composerCredits,16,120),lyricistCredits:labels(w.lyricistCredits,16,120),genre:w.genre as WorkGenre};
}
export function parseMusicalArrangement(item:unknown):MusicalArrangement{
 const a=obj(item);return {id:id(a.id),workId:id(a.workId),name:label(a.name,250),arrangerCredits:labels(a.arrangerCredits,16,120)};
}
export function parseMusicalVariant(item:unknown):MusicalVariant{
 const a=obj(item),partIds=labels(a.partIds,32,80);
 if(!partIds.length||new Set(partIds).size!==partIds.length)return fail();
 const variant={id:id(a.id),arrangementId:id(a.arrangementId),name:label(a.name,250),partIds,derivedFrom:a.derivedFrom==null?null:ref(a.derivedFrom)};
 if(variant.derivedFrom?.variantId===variant.id)return fail();
 return variant;
}
export type CatalogueDefinitionCommand=
 | {id:string;type:'CreateMusicalWork';payload:MusicalWork}
 | {id:string;type:'CreateMusicalArrangement';payload:MusicalArrangement}
 | {id:string;type:'CreateMusicalVariant';payload:MusicalVariant};
export function parseDefinitionReceipt(command:CatalogueDefinitionCommand,value:unknown):MusicalWork|MusicalArrangement|MusicalVariant{
 const parser=command.type==='CreateMusicalWork'?parseMusicalWork:command.type==='CreateMusicalArrangement'?parseMusicalArrangement:parseMusicalVariant;
 const receipt=parser(value),expected=parser(command.payload);
 if(JSON.stringify(receipt)!==JSON.stringify(expected))return fail();
 return receipt;
}
// An exact declared part set, not family equivalence or proof of playability.
export function matchesVariantParts(declared:readonly string[],actual:readonly string[]):boolean{
 const expected=new Set(declared),observed=new Set(actual);
 return expected.size>0&&expected.size===declared.length&&observed.size===actual.length&&expected.size===observed.size&&[...expected].every(part=>observed.has(part));
}
export function parseMusicCatalogue(x:unknown):MusicCatalogue{
 const v=obj(x);
 const works=array(v.works,parseMusicalWork);
 const arrangements=array(v.arrangements,parseMusicalArrangement);
 const variants=array(v.variants,item=>{const h=obj(item);return {variant:parseMusicalVariant(h.variant),revision:revision(h.revision,0)}});
 if(works.length+arrangements.length+variants.length>512)return fail();
 const wm=unique(works,w=>w.id),am=unique(arrangements,a=>a.id),vm=unique(variants,h=>h.variant.id);
 for(const a of arrangements)if(!wm.has(a.workId))return fail();
 for(const h of variants){
  const a=am.get(h.variant.arrangementId);if(!a)return fail();
  const source=h.variant.derivedFrom;if(source){const from=vm.get(source.variantId);if(!from||from===h||from.revision<source.revision||am.get(from.variant.arrangementId)?.workId!==a.workId)return fail()}
 }
 return {works,arrangements,variants};
}
export function parseVariantSnapshot(x:unknown,expected:RevisionRef):VariantSnapshot{
 const v=obj(x),r=ref(v),a=obj(v.attachment);
 if(r.variantId!==id(expected.variantId)||r.revision!==expected.revision)return fail();
 const size=revision(a.size,1);if(size>4*1024*1024||typeof a.sha256!=='string'||!/^[0-9a-f]{64}$/i.test(a.sha256)||typeof v.committedAt!=='string'||!Number.isFinite(Date.parse(v.committedAt)))return fail();
 return {...r,commandId:id(v.commandId),attachment:{attachmentId:id(a.attachmentId),size,sha256:a.sha256.toLowerCase()},committedAt:v.committedAt};
}
export function selectWorkDetails(catalogue:MusicCatalogue,workId:string){
 const work=catalogue.works.find(w=>w.id===workId);if(!work)return null;
 return {work,arrangements:catalogue.arrangements.filter(a=>a.workId===workId).map(arrangement=>({arrangement,variants:catalogue.variants.filter(h=>h.variant.arrangementId===arrangement.id)}))};
}
export function searchWorks(catalogue:MusicCatalogue,query:string):MusicalWork[]{
 const normalize=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 const terms=normalize(query).trim().split(/\s+/).filter(Boolean);
 return catalogue.works.filter(w=>{
  const details=selectWorkDetails(catalogue,w.id);
  const fields=[w.title,w.genre,...w.composerCredits,...w.lyricistCredits,...(details?.arrangements.flatMap(a=>[a.arrangement.name,...a.arrangement.arrangerCredits,...a.variants.map(h=>h.variant.name)])??[])];
  const haystack=normalize(fields.join(' '));return terms.every(t=>haystack.includes(t));
 }).sort((a,b)=>a.title.localeCompare(b.title,undefined,{sensitivity:'base'})||a.id.localeCompare(b.id));
}
