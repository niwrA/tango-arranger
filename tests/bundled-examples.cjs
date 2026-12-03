const assert=require('node:assert/strict');
const fs=require('node:fs');
const {DOMParser}=require('@xmldom/xmldom');
const load=require('./load-domain.cjs').createDomainLoader({globals:{DOMParser}});
const {correctBundledExample}=load('src/bundledExampleCorrections.ts');
const {guitarExamples,guitarExampleProject}=load('src/guitarExamples.ts');
const {defaultOrchestration,generate,mergeScores,adaptTransposedScore,projectInstruments,instrumentPitchPlayable,openingPickupBeats}=load('src/music.ts');
const {getEditionInfo}=load('src/editions.ts');
const {loadProject,exportMusicXml,validateMusicXmlDurations}=load('src/io.ts');
const {playbackNotesInRange}=load('src/arrangementPlayback.ts');
const {diagnoseArrangement}=load('src/arrangementDiagnostics.ts');
const {parseMusicXmlDetailed}=load('src/musicXmlImport.ts');
const {passageFingerings}=load('src/stringPositionGuide.ts');
const {simplifyTangoStudyHarmony}=load('src/musicXmlMerge.ts');
const p=preset=>fs.readFileSync('src/presets/'+preset);
const scoreCopies=(project,inst)=>{
 const edition=project.partEditions?.[inst]?.advanced;
 return [project.generatedScore?.[inst],project.importedScore?.[inst],project.baseScore?.[inst],edition?.notes,edition?.importedNotes].filter(Boolean);
};
const HASTA='__example_hasta_siempre__',TIGRE='__example_tigre_viejo__';
async function fixture(file){return loadProject(new File([p(file)],file));}

(async()=>{
 const maripositaId='__example_mariposita__';
 const mariposita=await fixture('mariposita.tango.zip');
 const original=structuredClone(mariposita);
 assert.deepEqual(original.bars.map(bar=>bar.section),Array.from('ABCDE',section=>Array(16).fill(section)).flat(),'Mariposita has five consecutive 16-bar sections');
 assert.ok(original.bars.every(bar=>bar.chord?.trim()),'Mariposita has chord labels in all 80 bars');
 assert.equal(original.bars[0].chord,'Bb,A','Mariposita keeps the opening chord changes');
 assert.ok(!Object.hasOwn(original,'importMergeBackup'),'Mariposita does not bundle an earlier private backup');
 const violin=original.importedScore['Violin II'];
 assert.equal(violin.length,392,'Mariposita preserves the Violin II import');
 assert.ok(violin.every(note=>note.technique===undefined||note.technique==='arco'),'Mariposita Violin II remains bowed');
 assert.ok(violin.some(note=>note.articulation==='staccato'),'Mariposita keeps the imported staccato markings');
 const expected=structuredClone(original);
 expected.title='Mariposita';
 expected.profile='fresedo';
 expected.orchestration??=defaultOrchestration();
 expected.orchestration.violin.A??={};
 expected.orchestration.violin.A['Violin II']='sustained';
 correctBundledExample(mariposita,maripositaId);
 assert.deepEqual(mariposita,expected,'Mariposita: only requested settings change; preserve all scores, chords, editions, protections and note techniques');
 correctBundledExample(mariposita,maripositaId);
 assert.deepEqual(mariposita,expected,'Mariposita: correction is idempotent');
 mariposita.title='Edited local copy';
 assert.deepEqual(await fixture('mariposita.tango.zip'),original,'Mariposita: each archive read returns a fresh project');

 const items=[
  [HASTA,await fixture('hasta-siempre-amor.json')],
  [TIGRE,await fixture('tigre-viejo-bowed-expression.tango.zip')],
  ['__example_pequena_2__',await fixture('pequena-2.json')],
  ['__example_la_melodia__',await fixture('la-melodia-de-nuestros-adios.json')],
  ...guitarExamples.map(e=>[e.id,guitarExampleProject(e.id)])
 ];
 for(const [id,project] of items){
  if(id===TIGRE)simplifyTangoStudyHarmony(project);
  const untouched=JSON.stringify(project);
  const originalBass=scoreCopies(project,'Contrabass').map(notes=>structuredClone(notes));
  const originalBando=scoreCopies(project,'Bandoneon II').map(notes=>structuredClone(notes));
  const advancedInfo=()=>projectInstruments(project).map(inst=>getEditionInfo(project,inst,'advanced'));
  if(id===HASTA)assert.ok(advancedInfo().every(info=>info.stale),'the source carries its pre-chord-change signatures');
  correctBundledExample(project,id);
  if(id===HASTA)assert.ok(advancedInfo().every(info=>!info.stale&&info.protectedCount===75),'fresh edition labels match the shipped chart without unprotecting scores');
  const corrected=JSON.stringify(project);
  correctBundledExample(project,id);
  assert.equal(JSON.stringify(project),corrected,id+': corrections cannot apply a second time');
  if(id===HASTA||id===TIGRE){
   assert.deepEqual(scoreCopies(project,'Contrabass'),originalBass.map(ns=>ns.map(n=>({...n,pitch:n.pitch-12}))),id+': complete imported bass line keeps its contour, timing and articulation');
   assert.deepEqual(scoreCopies(project,'Bandoneon II'),originalBando.map(ns=>ns.map(n=>
    id===HASTA&&n.pitch===52&&n.start===72&&n.xmlVoice==='26'?{...n,xmlStaff:2}:n)),id+': only the identified E3 changes hands');
   const bass=project.generatedScore.Contrabass;
   assert.deepEqual([Math.min(...bass.map(n=>n.pitch)),Math.max(...bass.map(n=>n.pitch))],id===HASTA?[33,57]:[29,48]);
  }else assert.equal(corrected,untouched,id+': no other preset is rewritten');

  const base=project.generatedScore??generate(project);
  const source=project.importedScore&&Object.values(project.protectedBars??{}).some(Boolean)?mergeScores(project,base):base;
  const score=adaptTransposedScore(source,project), roster=projectInstruments(project);
  const end=project.bars.length*project.beats, shift=project.transposeSemitones??0;
  let attacks=0;
  for(const inst of roster){
   const notes=score[inst]??[];
   for(const n of notes){
    assert.ok(Number.isInteger(n.pitch)&&n.start>=0&&n.duration>0&&n.start+n.duration<=end+1e-6,id+': bounded written notes');
    if(id===HASTA&&inst==='Contrabass'&&n.pitch===57&&n.start<16){
     // The existing conservative generator/diagnostic range stops at G3;
     // A3 on the G string has a documented thumb-position fingering.
     assert.ok(passageFingerings('Contrabass',n).some(f=>f.openMidi===43&&f.thumb));
    }else assert.ok(instrumentPitchPlayable(inst,n.pitch+shift,project),id+': '+inst+' pitch '+n.pitch);
   }
   const scheduled=playbackNotesInRange(notes,openingPickupBeats(project)?project.beats-openingPickupBeats(project):0,end,shift,false,inst,project.beats);
   assert.ok(scheduled.every(n=>Number.isFinite(n.pitch)&&Number.isFinite(n.start)&&n.duration>0),id+': valid playback events');
   attacks+=scheduled.length;
  }
  assert.ok(attacks>0,id+': not a silent fixture');
  if(id===HASTA){
   const issues=diagnoseArrangement(project,source,{instrument:'Bandoneon II',from:18,to:18,includeStyle:false});
   assert.ok(!issues.some(d=>d.category==='playability'), 'Hasta bar 19 can be played in a common bellows direction');
  }
  for(const engravingPreview of [false,true]){
   const xml=exportMusicXml(project,score,{engravingPreview});
   assert.deepEqual(validateMusicXmlDurations(xml,project.beats,roster.length,openingPickupBeats(project)),[],id+': complete written measures');
   if(!engravingPreview)assert.deepEqual(parseMusicXmlDetailed(xml).warnings,[],id+': standard MusicXML reimports without warnings');
  }
  console.log('PASS '+project.title+': pitches, playback and MusicXML durations');
 }
 const app=fs.readFileSync('src/App.vue','utf8');
 assert.equal((app.match(/correctBundledExample\(study,id\);\s*await adoptLocalSong\(study\)/g)||[]).length,3,'correction is applied only when making a fresh built-in copy');
 const maripositaLoader=app.slice(app.indexOf("if(id==='__example_mariposita__')"),app.indexOf("if(id==='__example_tigre_viejo__')"));
 assert.match(maripositaLoader,/import\('\.\/presets\/mariposita\.tango\.zip\?url'\)/);
 assert.match(maripositaLoader,/await loadProject\(new File/);
 assert.match(maripositaLoader,/await adoptLocalSong\(study\)/);
 assert.doesNotMatch(maripositaLoader,/simplifyTangoStudyHarmony|\bgenerate\(|\bmergeScores\(/);
 assert.ok(app.includes("{id:'__example_mariposita__',title:'Mariposita',description:'Osvaldo Fresedo'}"));
 assert.ok(app.includes('<option value="__example_mariposita__">＋ Mariposita — Osvaldo Fresedo (new copy)</option>'));
})().catch(error=>{console.error(error);process.exitCode=1;});
