export type SavedOfflineRevision = {
 readonly id:string;
 readonly manifest:{readonly bandId:string;readonly setlistId:string;readonly revision:number};
 readonly importedAt:number;
};
/** Compare only revisions of the same band's same programme. Order those
 * versions by revision, not by when someone happened to import an older file.
 * This ranks locally saved choices; it neither picks one nor reports server state. */
export function orderSavedOfflineRevisions<T extends SavedOfflineRevision>(records:readonly T[]):T[]{
 const groups=new Map<string,T[]>();
 for(const record of records){
  const key=JSON.stringify([record.manifest.bandId,record.manifest.setlistId]);
  const group=groups.get(key);
  if(group)group.push(record);
  else groups.set(key,[record]);
 }
 const lexical=(left:string,right:string)=>left<right?-1:left>right?1:0;
 const ordered=[...groups].map(([key,versions])=>({
  key,versions,latestImport:versions.reduce((latest,entry)=>Math.max(latest,entry.importedAt),0),
 }));
 return ordered.sort((a,b)=>b.latestImport-a.latestImport||lexical(a.key,b.key)).flatMap(group=>
  group.versions.sort((a,b)=>b.manifest.revision-a.manifest.revision||b.importedAt-a.importedAt||lexical(a.id,b.id)));
}
