import type {Note} from './music';

export type ImportedSlideMark={note:Note;key:string;type:string};
const lane=(note:Note)=>String(note.xmlVoice??'')+':'+String(note.xmlStaff??'');
// Resolve after parsing the whole part: MusicXML serializes voices/staves
// separately, and a cross-staff stop may appear before its start in XML.
export function resolveImportedSlideMarks(marks:readonly ImportedSlideMark[],isPiano:boolean,isBowed:boolean):boolean{
 let malformed=false;
 const groups=new Map<string,ImportedSlideMark[]>();
 const unresolved=(note:Note,invalid=false)=>{note.unresolvedSlide=true;malformed||=invalid;};
 const pair=(from:Note,to:Note)=>{
  const interval=to.pitch-from.pitch,beats=to.start-from.start;
  // A well-paired notation can still be inappropriate for a monophonic
  // trajectory (e.g. simultaneous chord notes or an unknown instrument).
  if(beats<=0||!interval){unresolved(from);return;}
  if(isPiano)from.pianoGlissando={interval,beats,keys:'white'};
  else if(isBowed&&lane(from)===lane(to))from.stringGlissando={interval,beats};
  else unresolved(from);
 };
 for(const mark of marks){
  const group=groups.get(mark.key)??[];group.push(mark);groups.set(mark.key,group);
 }
 for(const group of groups.values()){
  const starts=group.filter(m=>m.type==='start'),stops=group.filter(m=>m.type==='stop');
  // A unique start/stop number establishes the pair regardless of XML
  // serialization order or a change of voice/staff.
  if(starts.length===1&&stops.length===1){
   if(stops[0].note.start<starts[0].note.start){unresolved(starts[0].note,true);unresolved(stops[0].note,true);}
   else pair(starts[0].note,stops[0].note);
  }else{
   const ordered=[...group].sort((a,b)=>a.note.start-b.note.start);
   const open:ImportedSlideMark[]=[];
   for(const mark of ordered){
    if(mark.type==='start'){
     const same=open.filter(m=>lane(m.note)===lane(mark.note));
     if(same.length){for(const prior of same){unresolved(prior.note,true);open.splice(open.indexOf(prior),1);}unresolved(mark.note,true);}
     open.push(mark);
    }else if(mark.type==='stop'){
     const exact=open.filter(m=>lane(m.note)===lane(mark.note));
     const from=exact.length===1?exact[0]:exact.length===0&&open.length===1?open[0]:undefined;
     if(!from){unresolved(mark.note,true);continue;}
     open.splice(open.indexOf(from),1);pair(from.note,mark.note);
    }
   }
   for(const mark of open)unresolved(mark.note,true);
  }
  for(const mark of group)if(mark.type!=='start'&&mark.type!=='stop'){
   // An additional contour mark cannot be assessed as an endpoint.
   unresolved(mark.note,mark.type!=='continue'||!starts.length||!stops.length);
  }
 }
 return malformed;
}
