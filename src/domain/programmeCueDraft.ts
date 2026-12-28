import type {ProgrammeEntry} from '../cloudBands';

/** Editing one occurrence is a transaction on the programme draft, not a cloud command. */
export type CueEdit={id:string;before:ProgrammeEntry;draft:ProgrammeEntry};
const copy=(entry:ProgrammeEntry):ProgrammeEntry=>({...entry,references:entry.references.map(reference=>({...reference}))});
export const beginCueEdit=(entry:ProgrammeEntry):CueEdit=>({id:entry.id,before:copy(entry),draft:copy(entry)});
export const cueEditChanged=(edit:CueEdit):boolean=>JSON.stringify(edit.before)!==JSON.stringify(edit.draft);
const within=(value:number|null,min:number,max:number,integer=false)=>value===null||Number.isFinite(value)&&value>=min&&value<=max&&(!integer||Number.isInteger(value));
export function commitCueEdit(entries:readonly ProgrammeEntry[],edit:CueEdit,acceptReference:(url:string)=>boolean):
 {ok:true;entries:ProgrammeEntry[]}|{ok:false;reason:string}{
 const current=entries.find(entry=>entry.id===edit.id);
 if(!current||edit.draft.id!==edit.id||JSON.stringify(current)!==JSON.stringify(edit.before))return {ok:false,reason:'This occurrence changed. Cancel and reopen its cue.'};
 const d=edit.draft;
 if(!d.title.trim()||d.title.length>250)return {ok:false,reason:'Enter a title of at most 250 characters.'};
 if(!within(d.bpm,20,400)||!within(d.countInMeasures,0,8,true)||!within(d.upbeatBeats,0,11.99)||!within(d.breakMinutes,1,240,true))return {ok:false,reason:'Check the tempo, count-in, upbeat or break duration.'};
 if((d.notes?.length??0)>500||(d.countInBy?.length??0)>120)return {ok:false,reason:'Shorten the performance notes or count-in leader.'};
 if(d.references.length>8||d.references.some(r=>r.url.length>1024||(r.label?.length??0)>120||!acceptReference(r.url.trim())))return {ok:false,reason:'Every reference needs a valid HTTPS link and an optional label.'};
 return {ok:true,entries:entries.map(entry=>entry.id===edit.id?copy(d):entry)};
}
