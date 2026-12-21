import {CloudError,type BandCommand,type BandCommandType} from './cloudClient';

export type BandRole='member'|'publisher'|'admin';
export interface BandSummary {id:string;name:string;role:BandRole;musicalRole:string|null}
export interface CanonicalPublicationSource {workId:string;arrangementId:string;variantId:string;revision:number;arrangementName:string;variantName:string;partIds:string[];composerCredits:string[];arrangerCredits:string[]}
export interface CanonicalPublishSelection extends CanonicalPublicationSource {title:string}
export interface BandSong {id:string;bandId:string;title:string;publishedAt:string;attachment:{attachmentId:string;size:number;sha256:string};publishedBy?:string;canonicalSource?:CanonicalPublicationSource}
export type ProgrammeKind='piece'|'intermission'|'announcement';
export interface MusicalReference {url:string;label:string|null}
export type ProgrammeRhythm='tango'|'vals'|'milonga'|'cortina'|'other';
export interface ProgrammeEntry {id:string;title:string;kind:ProgrammeKind;publicationId:string|null;references:MusicalReference[];notes:string|null;rhythm:ProgrammeRhythm|null;bpm:number|null;countInBy:string|null;countInMeasures:number|null;upbeatBeats:number|null;breakMinutes:number|null}
export interface BandSetlist {id:string;bandId:string;name:string;revision:number;songIds:string[];entries?:ProgrammeEntry[]}
export interface BandLibrary {band:BandSummary;songs:BandSong[];setlists:BandSetlist[]}
export interface BandMember {userId:string;role:BandRole;enabled:boolean;musicalRole:string|null;displayName:string|null}
export interface BandInvitation {bandId:string;bandName:string;role:BandRole;musicalRole:string|null;displayName:string|null;expiresAt:string}

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function invalid():never{throw new CloudError('invalid_response');}
function record(v:unknown):Record<string,unknown>{return v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:invalid();}
function string(v:unknown):string{return typeof v==='string'?v:invalid();}
function id(v:unknown):string{const s=string(v);return uuid.test(s)?s:invalid();}
function optional(v:unknown):string|null{return v===null||v===undefined?null:string(v);}
function role(v:unknown):BandRole{return v==='member'||v==='publisher'||v==='admin'?v:invalid();}
function date(v:unknown):string{const s=string(v);return Number.isFinite(Date.parse(s))?s:invalid();}
function integer(v:unknown,min:number,max:number):number{return typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max?v:invalid();}
function array<T>(v:unknown,parse:(item:unknown)=>T):T[]{return Array.isArray(v)?v.map(parse):invalid();}
export function parseBand(v:unknown):BandSummary{const r=record(v);return {id:id(r.id),name:string(r.name),role:role(r.role),musicalRole:optional(r.musicalRole)};}
export function parseBands(v:unknown){return array(v,parseBand);}
export function parseInvitations(v:unknown):BandInvitation[]{return array(v,item=>{const r=record(item);return {bandId:id(r.bandId),bandName:string(r.bandName),role:role(r.role),musicalRole:optional(r.musicalRole),displayName:optional(r.displayName),expiresAt:date(r.expiresAt)};});}
export function parseMembers(v:unknown):BandMember[]{return array(v,item=>{const r=record(item);return {userId:id(r.userId),role:role(r.role),enabled:typeof r.enabled==='boolean'?r.enabled:invalid(),musicalRole:optional(r.musicalRole),displayName:optional(r.displayName)};});}
export function parseSong(v:unknown):BandSong{
 const r=record(v),a=record(r.attachment),hash=string(a.sha256);
 if(!/^[a-f0-9]{64}$/i.test(hash))invalid();
 const song:BandSong={id:id(r.id),bandId:id(r.bandId),title:string(r.title),publishedAt:date(r.publishedAt),attachment:{attachmentId:id(a.attachmentId),size:integer(a.size,1,4*1024*1024),sha256:hash}};
 if(r.canonicalSource!=null){song.publishedBy=id(r.publishedBy).toLowerCase();if(song.publishedBy==='00000000-0000-0000-0000-000000000000')invalid();song.canonicalSource=parseCanonicalSource(r.canonicalSource);}
 return song;
}
function parseCanonicalSource(value:unknown):CanonicalPublicationSource{
 const r=record(value);
 const nonzero=(v:unknown)=>{const parsed=id(v).toLowerCase();return parsed==='00000000-0000-0000-0000-000000000000'?invalid():parsed;};
 const list=(v:unknown,max:number,length:number)=>{
  const items=array(v,item=>boundedLabel(item,length,true)!);
  if(items.length>max)invalid();return items;
 };
 const partIds=list(r.partIds,32,80);
 if(!partIds.length||new Set(partIds).size!==partIds.length)invalid();
 return {workId:nonzero(r.workId),arrangementId:nonzero(r.arrangementId),variantId:nonzero(r.variantId),revision:integer(r.revision,1,Number.MAX_SAFE_INTEGER),
  arrangementName:boundedLabel(r.arrangementName,250,true)!,variantName:boundedLabel(r.variantName,250,true)!,partIds,
  composerCredits:list(r.composerCredits,16,120),arrangerCredits:list(r.arrangerCredits,16,120)};
}
export function parsePublicationReceipt(value:unknown,command:BandCommand):BandSong{
 const song=parseSong(value),payload=record(command.payload);
 if(song.id!==payload.songId||song.bandId!==payload.bandId)invalid();
 if(command.type==='PublishVariantRevision'){
  if(record(value).commandId!==command.id||song.canonicalSource?.variantId!==payload.variantId||song.canonicalSource?.revision!==payload.revision)invalid();
 }else if(command.type!=='PublishBandSong'||song.canonicalSource)invalid();
 return song;
}
export function canonicalRevisionLabel(source:CanonicalPublicationSource):string{
 return source.arrangementName+' · '+source.variantName+' · r'+source.revision;
}
export function songSearchText(song:BandSong):string{
 const source=song.canonicalSource;
 return source?[song.title,canonicalRevisionLabel(source),...source.composerCredits,...source.arrangerCredits,...source.partIds].join(' '):song.title;
}
export function musicalReferenceUrl(value:unknown):string|null{
 if(typeof value!=='string'||value.length<1||value.length>1024||/[\s\\\x00-\x1f\x7f]/.test(value))return null;
 try{const parsed=new URL(value);return parsed.protocol==='https:'&&parsed.hostname&&!parsed.username&&!parsed.password?value:null;}
 catch{return null;}
}
function boundedLabel(v:unknown,max:number,required=false):string|null{
 if(v===undefined||v===null){if(required)invalid();return null;}
 const s=string(v);
 if(s.length>max||/[\x00-\x1f\x7f]/.test(s)||(required&&!s.trim()))invalid();
 return s;
}
export function parseProgrammeEntry(v:unknown):ProgrammeEntry{
 const r=record(v),kind=r.kind;
 if(kind!=='piece'&&kind!=='intermission'&&kind!=='announcement')return invalid();
 const publicationId=r.publicationId===null||r.publicationId===undefined?null:id(r.publicationId);
 if(publicationId&&kind!=='piece')invalid();
 const references=r.references===null||r.references===undefined?[]:array(r.references,item=>{
  const reference=record(item),url=musicalReferenceUrl(reference.url);
  if(!url)return invalid();
  return {url,label:boundedLabel(reference.label,120)};
 });
 if(references.length>8)invalid();
 const rhythm=r.rhythm??null;
 if(rhythm!==null&&rhythm!=='tango'&&rhythm!=='vals'&&rhythm!=='milonga'&&rhythm!=='cortina'&&rhythm!=='other')invalid();
 const numeric=(value:unknown,min:number,max:number,whole=false):number|null=>{
  if(value===null||value===undefined)return null;
  if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||(whole&&!Number.isInteger(value)))return invalid();
  return value;
 };
 const bpm=numeric(r.bpm,20,400),countInMeasures=numeric(r.countInMeasures,0,8,true),upbeatBeats=numeric(r.upbeatBeats,0,12),breakMinutes=numeric(r.breakMinutes,1,240,true),countInBy=boundedLabel(r.countInBy,120);
 if(upbeatBeats!==null&&upbeatBeats>=12)invalid();
 if((kind!=='intermission'&&breakMinutes!==null)||(kind!=='piece'&&[rhythm,bpm,countInMeasures,upbeatBeats,countInBy].some(value=>value!==null)))invalid();
 return {id:id(r.id),title:boundedLabel(r.title,250,true)!,kind,publicationId,references,notes:boundedLabel(r.notes,500),rhythm:rhythm as ProgrammeRhythm|null,bpm,countInBy,countInMeasures,upbeatBeats,breakMinutes};
}
export function parseSetlist(v:unknown):BandSetlist{
 const r=record(v),songIds=array(r.songIds,id);
 if(songIds.length>100)invalid();
 const result:BandSetlist={id:id(r.id),bandId:id(r.bandId),name:string(r.name),revision:integer(r.revision,1,Number.MAX_SAFE_INTEGER),songIds};
 if(r.entries!==null&&r.entries!==undefined){
  const entries=array(r.entries,parseProgrammeEntry);
  const projected=entries.flatMap(entry=>entry.publicationId?[entry.publicationId.toLowerCase()]:[]);
  if(entries.length>100||new Set(entries.map(entry=>entry.id.toLowerCase())).size!==entries.length||
     projected.length!==songIds.length||projected.some((id,i)=>id!==songIds[i].toLowerCase()))invalid();
  result.entries=entries;
 }
 return result;
}
export function parseLibrary(v:unknown,bandId:string):BandLibrary{
 const r=record(v),band=parseBand(r.band),songs=array(r.songs,parseSong),setlists=array(r.setlists,parseSetlist);
 if(band.id!==bandId||songs.some(s=>s.bandId!==bandId)||setlists.some(s=>s.bandId!==bandId))invalid();
 return {band,songs,setlists};
}
export function bandCommand(type:BandCommandType,payload:object={},expectedRevision?:number):BandCommand{
 return Object.freeze({id:crypto.randomUUID(),type,payload:JSON.parse(JSON.stringify(payload)) as object,...(expectedRevision===undefined?{}:{expectedRevision})});
}
