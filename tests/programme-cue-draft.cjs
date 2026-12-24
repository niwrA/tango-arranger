const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader();
const {beginCueEdit,commitCueEdit,cueEditChanged}=load('src/domain/programmeCueDraft.ts');
const {matchesLibraryQuery}=load('src/domain/librarySearch.ts');
const item=(id,title='Tango')=>({id,title,kind:'piece',publicationId:null,references:[{url:'https://example.test/recording',label:'Original'}],notes:null,rhythm:'tango',bpm:116,countInBy:null,countInMeasures:null,upbeatBeats:null,breakMinutes:null});
const https=url=>url.startsWith('https://');
test('cue draft is isolated and cancel leaves committed data untouched',()=>{
 const entry=item('first'),edit=beginCueEdit(entry);
 assert.equal(cueEditChanged(edit),false);
 edit.draft.bpm=120;edit.draft.references[0].label='Changed';
 assert.equal(cueEditChanged(edit),true);
 assert.equal(entry.bpm,116);assert.equal(entry.references[0].label,'Original');
 assert.equal(edit.before.references[0].label,'Original');
});
test('apply after reorder replaces only stable occurrence and does not alias references',()=>{
 const a=item('a','Same title'),b=item('b','Same title'),edit=beginCueEdit(a);
 edit.draft.countInBy='Violin';edit.draft.references[0].label='A recording';
 const result=commitCueEdit([b,a],edit,https);
 assert.ok(result.ok);assert.deepEqual(result.entries.map(e=>e.id),['b','a']);
 assert.strictEqual(result.entries[0],b);assert.equal(result.entries[1].countInBy,'Violin');
 edit.draft.references[0].label='Later';assert.equal(result.entries[1].references[0].label,'A recording');
 assert.equal(a.countInBy,null);
});
test('invalid, removed, changed and retargeted drafts are refused without modifying rows',()=>{
 const a=item('a'),b=item('b');
 for(const change of [d=>d.title=' ',d=>d.bpm=NaN,d=>d.countInMeasures=1.5,d=>d.references[0].url='http://example.test',d=>d.id='b']){
  const edit=beginCueEdit(a);change(edit.draft);assert.equal(commitCueEdit([a,b],edit,https).ok,false);
 }
 const edit=beginCueEdit(a);assert.equal(commitCueEdit([b],edit,https).ok,false);
 assert.equal(commitCueEdit([{...a,bpm:99},b],edit,https).ok,false);
 assert.equal(a.bpm,116);assert.equal(b.bpm,116);
});
test('scoreless musical and break cues are accepted',()=>{
 const a=item('a','Cortina');const edit=beginCueEdit(a);edit.draft.rhythm='cortina';
 assert.equal(commitCueEdit([a],edit,https).ok,true);
 const breakCue={...item('b','Break'),kind:'intermission',bpm:null,rhythm:null,breakMinutes:15};
 assert.equal(commitCueEdit([breakCue],beginCueEdit(breakCue),https).ok,true);
});
test('shared scope query is case, accent and token insensitive',()=>{
 assert.ok(matchesLibraryQuery('Pequeña — Osmar Maderna','MADERNA pequena'));
 assert.ok(!matchesLibraryQuery('Pequeña','other'));
 assert.ok(matchesLibraryQuery('anything','  '));
});
