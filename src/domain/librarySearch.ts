import type {LocalSongSummary} from '../localProjects';

export type LibrarySort = 'recent'|'title';
/** Presentation-independent search, preserving distinct local identities. */
export function selectLocalLibrarySongs(songs:readonly LocalSongSummary[],query:string,sort:LibrarySort):LocalSongSummary[]{
 const normalize=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase();
 const terms=normalize(query).trim().split(/\s+/).filter(Boolean);
 return songs.filter(song=>terms.every(term=>normalize(song.title||'Untitled tango').includes(term))).sort((a,b)=>
  sort==='title'?a.title.localeCompare(b.title,undefined,{sensitivity:'base'})||a.id.localeCompare(b.id):
  b.updatedAt-a.updatedAt||a.id.localeCompare(b.id));
}
