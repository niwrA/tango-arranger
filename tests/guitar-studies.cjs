const assert=require('node:assert/strict');
const fs=require('node:fs');
const load=require('./load-domain.cjs').createDomainLoader();
const {guitarExampleProject,guitarExamples}=load('src/guitarExamples.ts');
const {FACTORY_INSTRUMENTS,projectInstruments,validateRoster,generate,instrumentsForGroup}=load('src/music.ts');
const {BUILTIN_ROSTERS}=load('src/rosterPresets.ts');
const guitar=BUILTIN_ROSTERS.filter(p=>p.instruments.some(i=>i.startsWith('Guitar')));
assert.deepEqual(guitar.map(p=>p.instruments.length),[1,2,3,3,4]);
assert.deepEqual([...BUILTIN_ROSTERS[0].instruments],[...FACTORY_INSTRUMENTS]);
assert.deepEqual(projectInstruments({}),[...FACTORY_INSTRUMENTS]);
assert.deepEqual(instrumentsForGroup({},'rhythm',['Guitar','Guitar II','Voice']),['Guitar','Guitar II']);
assert.deepEqual(instrumentsForGroup({orchestralGroups:{rhythm:['Voice']}},'rhythm',['Guitar','Voice']),['Voice']);
for(const preset of guitar)assert.deepEqual(validateRoster(preset.instruments),[...preset.instruments]);
assert.equal(guitarExampleProject('__example_hasta_siempre__'),undefined);
assert.deepEqual(guitarExamples.map(e=>guitarExampleProject(e.id).beats),[4,2,3]);
for(const study of guitarExamples){
 const p=guitarExampleProject(study.id),second=guitarExampleProject(study.id);
 assert.equal(p.title,study.title);
 assert.ok(study.description.startsWith('Original guitar study'));
 assert.ok(p.bars.every(bar=>bar.chord&&bar.melody.every(note=>note.start+note.duration<=p.beats)));
 assert.notEqual(p.bars,second.bars);
 assert.equal(p.bars.length,8);
 p.bars[0].chord='Bb7';
 assert.notEqual(second.bars[0].chord,p.bars[0].chord);
 const actual=generate(second);
 for(const inst of projectInstruments(second)){
  assert.ok(actual[inst]?.length>0,study.id+': '+inst);
  assert.ok(actual[inst].every(n=>n.start>=0&&n.start+n.duration<=second.beats*second.bars.length+1e-6),study.id+' bounds');
 }
}
const app=fs.readFileSync('src/App.vue','utf8');
assert.match(app,/const guitarStudy=guitarExampleProject\(id\)/);
assert.match(app,/\.\.\.guitarExamples\];/);
assert.match(app,/v-for="study in guitarExamples"/);
const {suggestEnsembleInstrument}=load('src/ensembleImport.ts');
assert.equal(suggestEnsembleInstrument('Guitarra III.musicxml',['Guitar I','Guitar II','Guitar III']),'Guitar III');
assert.equal(suggestEnsembleInstrument('Nylon solo.musicxml',['Guitar I','Voice'],'Guitar'),'Guitar I');
assert.equal(suggestEnsembleInstrument('Nylon solo.musicxml',['Voice'],'Guitar'),'');
const {diagnoseArrangement}=load('src/arrangementDiagnostics.ts');
const lead=guitarExampleProject(guitarExamples[0].id);
const impossible={Guitar:[40,45,50,53,55,59,64].map(pitch=>({pitch,start:0,duration:1,source:'manual'}))};
const before=JSON.stringify(impossible);
const findings=diagnoseArrangement(lead,impossible,{instrument:'Guitar',includeStructural:true});
assert.ok(findings.some(d=>d.category==='playability'&&d.message.startsWith('Guitar · beat 1:')));
assert.ok(findings.filter(d=>d.category==='playability').every(d=>!d.patch&&!d.voicing));
assert.equal(JSON.stringify(impossible),before);
console.log('PASS original guitar trio, duo and solo studies in three meters; factory roster unchanged');
