import {CloudError,type BandCommand,type BandCommandType} from './cloudClient';

export type BandRole='member'|'publisher'|'admin';
export interface BandSummary {id:string;name:string;role:BandRole;musicalRole:string|null}
export interface BandSong {id:string;bandId:string;title:string;publishedAt:string;attachment:{attachmentId:string;size:number;sha256:string}}
export interface BandSetlist {id:string;bandId:string;name:string;revision:number;songIds:string[]}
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
 return {id:id(r.id),bandId:id(r.bandId),title:string(r.title),publishedAt:date(r.publishedAt),attachment:{attachmentId:id(a.attachmentId),size:integer(a.size,1,4*1024*1024),sha256:hash}};
}
export function parseSetlist(v:unknown):BandSetlist{const r=record(v);return {id:id(r.id),bandId:id(r.bandId),name:string(r.name),revision:integer(r.revision,1,Number.MAX_SAFE_INTEGER),songIds:array(r.songIds,id)};}
export function parseLibrary(v:unknown,bandId:string):BandLibrary{
 const r=record(v),band=parseBand(r.band),songs=array(r.songs,parseSong),setlists=array(r.setlists,parseSetlist);
 if(band.id!==bandId||songs.some(s=>s.bandId!==bandId)||setlists.some(s=>s.bandId!==bandId))invalid();
 return {band,songs,setlists};
}
export function bandCommand(type:BandCommandType,payload:object={},expectedRevision?:number):BandCommand{
 return Object.freeze({id:crypto.randomUUID(),type,payload:JSON.parse(JSON.stringify(payload)) as object,...(expectedRevision===undefined?{}:{expectedRevision})});
}
