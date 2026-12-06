import {instrumentFamily,projectInstruments,type Instrument,type Note,type Project,type Score} from './music';
import {editPartNoteKeys,executeMusicalEdit,type MusicalEditResult} from './musicalEdit';

/** Deliberately one local capability. The descriptor does not grant access. */
export const staccatoCapability={
 id:'notes.set-articulation',version:1,
 input:{projectId:'string',expectedEditRevision:'integer',partId:'violin-part',noteRefs:'nonempty unique note references',articulation:'staccato'},
 interaction:{preview:true,explicitApplyInGuidedView:true,undo:'one edit',protectedNotes:'explicit Apply after preview'},
} as const;

export type StaccatoRequest={
 projectId:string; expectedEditRevision:number; partId:Instrument; noteRefs:readonly string[]; articulation:'staccato';
};
export type StaccatoSession={projectId:string;revision:number;project:Project;written:Score};
export type StaccatoProposal={
 id:number;projectId:string;revision:number;partId:Instrument;
 selectedCount:number;changeCount:number;affectedMeasures:readonly number[];protectedMeasures:readonly number[];warnings:readonly string[];
};
type ErrorCode='invalid_input'|'unavailable'|'stale_revision'|'unresolved_selection'|'protected_target'|'expired_proposal'|'preview_pending';
export class StaccatoCapabilityError extends Error {
 constructor(readonly code:ErrorCode,message:string){super(message);this.name='StaccatoCapabilityError';}
}

function resolve(session:StaccatoSession,request:StaccatoRequest):{notes:Note[];keys:ReadonlyMap<Note,string>;protectedMeasures:number[]}{
 if(!request||typeof request.projectId!=='string'||!request.projectId||
    !Number.isSafeInteger(request.expectedEditRevision)||request.expectedEditRevision<0||
    typeof request.partId!=='string'||request.articulation!=='staccato'||
    !Array.isArray(request.noteRefs)||!request.noteRefs.length||
    request.noteRefs.some(key=>typeof key!=='string'||!key)||
    new Set(request.noteRefs).size!==request.noteRefs.length)
  throw new StaccatoCapabilityError('invalid_input','Select one or more distinct notes for Staccato.');
 if(request.projectId!==session.projectId||request.expectedEditRevision!==session.revision)
  throw new StaccatoCapabilityError('stale_revision','The song changed. Select the notes and preview again.');
 const part=request.partId;
 if(instrumentFamily(part)!=='Violin'||!projectInstruments(session.project).includes(part))
  throw new StaccatoCapabilityError('unavailable','This experiment only edits a violin part.');
 const written=session.written[part]??[], keys=editPartNoteKeys(written);
 const wanted=new Set(request.noteRefs);
 const notes=written.filter(note=>wanted.has(keys.get(note)!));
 if(notes.length!==wanted.size)
  throw new StaccatoCapabilityError('unresolved_selection','The note selection is stale or ambiguous.');
 const {beats,bars,protectedBars}=session.project;
 const blocked=new Set<number>();
 for(const note of notes){
  const first=Math.floor((note.start+1e-7)/beats);
  const last=Math.min(bars.length-1,Math.floor((note.start+note.duration-1e-8)/beats));
  for(let bar=first;bar<=Math.max(first,last);bar++){
   if(protectedBars?.[part+':'+bar])blocked.add(bar+1);
  }
 }
 return {notes,keys,protectedMeasures:[...blocked].sort((a,b)=>a-b)};
}

const needsStaccato=(note:Note)=>note.articulation!=='staccato'||!!note.accent||note.gate!==undefined;

/** Volatile, single-proposal controller. The host owns the revision, commit,
 * undo and persistence. The host must bump the revision on every song edit. */
export function createStaccatoInteraction(current:()=>StaccatoSession){
 let serial=0;
 let pending:{request:StaccatoRequest;proposal:StaccatoProposal;result:MusicalEditResult}|undefined;
 return {
  prepare(request:StaccatoRequest):{kind:'no_change'}|{kind:'prepared';proposal:StaccatoProposal}{
   if(pending)throw new StaccatoCapabilityError('preview_pending','Apply or cancel the current preview first.');
   const session=current();
   const {notes,keys,protectedMeasures}=resolve(session,request);
   const changed=notes.filter(needsStaccato);
   if(!changed.length)return {kind:'no_change'};
   const result=executeMusicalEdit({project:session.project,score:session.written,instrument:request.partId,
    selection:{kind:'notes',keys:changed.map(note=>keys.get(note)!)}},'articulation','staccato');
   const proposal=Object.freeze({
    id:++serial,projectId:request.projectId,revision:request.expectedEditRevision,partId:request.partId,
    selectedCount:notes.length,changeCount:result.changes.modified.length,
    affectedMeasures:Object.freeze(result.affectedMeasures.map(bar=>bar+1)),protectedMeasures:Object.freeze(protectedMeasures),warnings:Object.freeze([...result.warnings]),
   });
   pending={request:{...request,noteRefs:[...request.noteRefs]},proposal,result};
   return {kind:'prepared',proposal};
  },
  /** Read-only by convention, for the editor's existing score and audio adapters. */
  preview(id:number):Readonly<MusicalEditResult>|undefined{
   return pending?.proposal.id===id?pending.result:undefined;
  },
  cancel(id:number){if(pending?.proposal.id===id)pending=undefined;},
  apply(id:number,expectedEditRevision:number,commit:(result:MusicalEditResult)=>void,confirmedProtected=false){
   const job=pending;
   if(!job||job.proposal.id!==id)
    throw new StaccatoCapabilityError('expired_proposal','This preview is no longer available.');
   if(job.proposal.revision!==expectedEditRevision){
    pending=undefined;
    throw new StaccatoCapabilityError('stale_revision','The song changed. Preview the edit again.');
   }
   let now;
   try{now=resolve(current(),job.request);}catch(error){pending=undefined;throw error;}
   if(now.protectedMeasures.join(',')!==job.proposal.protectedMeasures.join(',')){
    pending=undefined;
    throw new StaccatoCapabilityError('stale_revision','Note protection changed. Preview the edit again.');
   }
   if(now.protectedMeasures.length&&!confirmedProtected)
    throw new StaccatoCapabilityError('protected_target','Confirm Apply to protected notes after reviewing the preview.');
   pending=undefined;
   commit(job.result);
  },
 };
}
