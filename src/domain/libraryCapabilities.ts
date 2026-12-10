/** Channel-independent Library and Programme capabilities.
 * Functional contract and independent examples: .capability-studio/workspace.json.
 * Callers resolve canonical part identities before invoking the comparison.
 */
export type PartRoster = {partIds:readonly string[]};
export type RosterCoverage = {
 status:'exact'|'covered'|'missing';
 missingPartIds:string[];
 unusedPartIds:string[];
};
export function assessRosterCoverage(required:PartRoster,available:PartRoster):RosterCoverage {
 const needed=new Set(required.partIds),assigned=new Set(available.partIds);
 const missingPartIds=required.partIds.filter(id=>!assigned.has(id));
 const unusedPartIds=available.partIds.filter(id=>!needed.has(id));
 return {status:missingPartIds.length?'missing':unusedPartIds.length?'covered':'exact',missingPartIds,unusedPartIds};
}

export type ProgrammeEntryRequirement = {
 kind:'piece'|'intermission'|'announcement';
 publication:object|null;
};
export type EntryPlan = {
 mode:'score'|'instructions'|'break'|'announcement';
 requiresSnapshot:boolean;
};
/** Only classifies a valid semantic occurrence; authorization and snapshot retrieval are separate capabilities. */
export function classifyProgrammeEntry(entry:ProgrammeEntryRequirement):EntryPlan {
 switch(entry.kind){
  case 'intermission':return {mode:'break',requiresSnapshot:false};
  case 'announcement':return {mode:'announcement',requiresSnapshot:false};
  case 'piece':return entry.publication!==null?{mode:'score',requiresSnapshot:true}:{mode:'instructions',requiresSnapshot:false};
 }
}

export type PublishedOccurrence = {
 id:string;
 kind:ProgrammeEntryRequirement['kind'];
 publicationId:string|null;
};
export type ProgrammeReviewRow = EntryPlan & {
 id:string;
 action:'open-snapshot'|'unavailable'|'none';
 publicationId:string|null;
};

/** Plan the member's read-only programme review. Identity comes from the
 * occurrence, not the title or the newest publication. A listed snapshot is
 * only a candidate: the download must independently authorize and verify it. */
export function planProgrammeReview(
 entries:readonly PublishedOccurrence[],
 availablePublicationIds:readonly string[],
):ProgrammeReviewRow[] {
 const available=new Set(availablePublicationIds);
 return entries.map(({id,kind,publicationId})=>{
  const plan=classifyProgrammeEntry({kind,publication:publicationId===null?null:{}});
  if(publicationId===null||!plan.requiresSnapshot)return {id,...plan,action:'none',publicationId:null};
  return {id,...plan,action:available.has(publicationId)?'open-snapshot':'unavailable',publicationId};
 });
}
