import type {LocalSongSummary} from '../localProjects';

export type LibrarySort = 'recent'|'title';
const normalize=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase();
export function matchesLibraryQuery(value:string,query:string):boolean{
 return normalize(query).trim().split(/\s+/).filter(Boolean).every(term=>normalize(value).includes(term));
}
/** Presentation-independent search, preserving distinct local identities. */
export function selectLocalLibrarySongs(songs:readonly LocalSongSummary[],query:string,sort:LibrarySort):LocalSongSummary[]{
 return songs.filter(song=>matchesLibraryQuery(song.title||'Untitled tango',query)).sort((a,b)=>
  sort==='title'?a.title.localeCompare(b.title,undefined,{sensitivity:'base'})||a.id.localeCompare(b.id):
  b.updatedAt-a.updatedAt||a.id.localeCompare(b.id));
}
