import {scoreSourceSignature} from './editions';
import {defaultOrchestration,projectInstruments,type Instrument,type Note,type Project} from './music';

const HASTA='__example_hasta_siempre__';
const TIGRE='__example_tigre_viejo__';
const MARIPOSITA='__example_mariposita__';

// Fix the bundled imports only, never a user's saved copy. Apply to the live
// score, the protected source and each edition so regeneration or switching
// difficulty cannot bring back the original register or staff assignment.
function changePart(project:Project,instrument:Instrument,edit:(notes:Note[])=>Note[]){
 for(const score of [project.generatedScore,project.importedScore,project.baseScore]){
  if(score?.[instrument])score[instrument]=edit(score[instrument]);
 }
 for(const edition of Object.values(project.partEditions?.[instrument]??{})){
  edition.notes=edit(edition.notes);
  if(edition.importedNotes)edition.importedNotes=edit(edition.importedNotes);
 }
}

export function correctBundledExample(project:Project,id:string):void{
 if(id===MARIPOSITA){
  // Set example defaults without regenerating or rewriting the imported score.
  project.title='Mariposita';
  project.profile='fresedo';
  project.orchestration??=defaultOrchestration();
  project.orchestration.violin.A??={};
  project.orchestration.violin.A['Violin II']='sustained';
  return;
 }
 if(id!==HASTA&&id!==TIGRE)return;
 // These source snapshots have the contrabass in its written octave, not the
 // sounding octave used internally. Move the entire imported line together,
 // not just high notes, so the original pitch classes and intervals remain.
 // Preserve Hasta's four playable opening A3s (G string, thumb position).
 const [count,low,high]=id===HASTA?[229,45,69]:[332,41,60];
 changePart(project,'Contrabass',notes=>{
  if(notes.length!==count||notes.some(n=>n.source!=='imported')||
     Math.min(...notes.map(n=>n.pitch))!==low||Math.max(...notes.map(n=>n.pitch))!==high)return notes;
  return notes.map(n=>({...n,pitch:n.pitch-12}));
 });
 if(id===HASTA){
  // The opening chord symbols were added after the protected Advanced parts
  // were saved. Refresh only snapshots matching that exact earlier chart;
  // do not regenerate any notes or clear real stale-edition warnings.
  const earlierChart={...project,bars:project.bars.map((bar,i)=>i<10?{...bar,chord:''}:bar)};
  for(const inst of projectInstruments(project)){
   const saved=project.partEditions?.[inst]?.advanced;
   if(saved?.protectedMeasures.length===project.bars.length&&
      saved.sourceSignature===scoreSourceSignature(earlierChart,inst))
    saved.sourceSignature=scoreSourceSignature(project,inst);
  }
  // Bar 19: the sounding E3 is valid on the left only on this layout.
  // Leave the upper line, written voice, pitch, and length as imported.
  changePart(project,'Bandoneon II',notes=>notes.map(n=>
   n.pitch===52&&n.start===72&&n.duration===4&&n.xmlVoice==='26'&&n.xmlStaff===1&&n.staffOverride===undefined
    ?{...n,xmlStaff:2}:n));
 }
}
