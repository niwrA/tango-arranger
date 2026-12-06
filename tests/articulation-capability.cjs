const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader();
const {blankProject,transposeScore}=load('src/music.ts');
const {executeMusicalEdit,editPartNoteKeys}=load('src/musicalEdit.ts');
const {createStaccatoInteraction,staccatoCapability}=load('src/articulationCapability.ts');
const {exportProjectZip,loadProject,exportMusicXml}=load('src/io.ts');

const part='Violin II';
function fixture(){
 const project=blankProject({sections:1,measuresPerSection:3,beats:4});
 project.instruments=[part,'Piano'];
 project.bars.forEach(bar=>bar.chord='Am');
 project.transposeSemitones=2;
 project.protectedBars={'Piano:0':true};
 const note={pitch:69,start:0,duration:1,technique:'arco',velocity:77,gate:.8,lyric:'keep'};
 const written={[part]:[note,{pitch:72,start:4,duration:.5,technique:'arco'}],Piano:[{pitch:48,start:0,duration:1}]};
 project.generatedScore=written;
 const session={projectId:'example-copy',revision:7,project,written};
 const request={projectId:session.projectId,expectedEditRevision:7,partId:part,noteRefs:['0:69'],articulation:'staccato'};
 return {session,request,controller:createStaccatoInteraction(()=>session)};
}
const errorCode=code=>error=>error.code===code;

test('headless preparation is read-only and uses the existing written staccato/edit path',async()=>{
 const {controller,request,session}=fixture();
 assert.equal(JSON.parse(JSON.stringify(staccatoCapability)).id,'notes.set-articulation');
 const original=JSON.stringify(session);
 const expected=executeMusicalEdit({project:session.project,score:session.written,instrument:part,selection:{kind:'notes',keys:request.noteRefs}},'articulation','staccato');
 const displayed=transposeScore(session.written,session.project.transposeSemitones);
 assert.equal(displayed[part][0].pitch,71);
 const {proposal}=controller.prepare(request);
 assert.equal(JSON.stringify(session),original);
 assert.equal(proposal.changeCount,1);
 assert.deepEqual(proposal.affectedMeasures,[1]);
 assert.equal(JSON.parse(JSON.stringify(proposal)).partId,part);
 const preview=controller.preview(proposal.id);
 assert.deepEqual(preview,expected);
 assert.equal(preview.changes.added.length,0);
 assert.equal(preview.changes.deleted.length,0);
 const actual=preview.score[part][0];
 assert.deepEqual([actual.pitch,actual.start,actual.duration,actual.technique,actual.lyric,actual.velocity],[69,0,1,'arco','keep',77]);
 assert.equal(actual.articulation,'staccato');
 assert.equal(actual.gate,undefined);
 assert.deepEqual(preview.score.Piano,session.written.Piano);
 assert.deepEqual(preview.score[part][1],session.written[part][1]);
 let commits=0;
 controller.apply(proposal.id,session.revision,result=>{commits++;assert.equal(result,preview);});
 assert.throws(()=>controller.apply(proposal.id,session.revision,()=>{commits++;}),errorCode('expired_proposal'));
 assert.equal(commits,1);
 const xml=exportMusicXml(preview.project,preview.score,{onlyInstrument:part});
 assert.match(xml,/<staccato\s*\/?>/);
 const zip=await exportProjectZip(preview.project);
 const roundTrip=await loadProject(new File([zip],'pilot.tango.zip'));
 assert.equal(roundTrip.generatedScore[part][0].articulation,'staccato');
 assert.equal(roundTrip.generatedScore[part][0].pitch,69);
});

test('wrong revision, project, part, stale references and invalid selections cannot write',()=>{
 const {controller,request,session}=fixture();
 assert.throws(()=>controller.prepare({...request,expectedEditRevision:1}),errorCode('stale_revision'));
 assert.throws(()=>controller.prepare({...request,partId:'Piano'}),errorCode('unavailable'));
 for(const noteRefs of [[],['0:69','0:69'],[''],[0]])assert.throws(()=>controller.prepare({...request,noteRefs}),errorCode('invalid_input'));
 assert.throws(()=>controller.prepare({...request,noteRefs:['9:99']}),errorCode('unresolved_selection'));
 const {proposal}=controller.prepare(request);
 session.projectId='other-song';
 assert.throws(()=>controller.apply(proposal.id,7,()=>assert.fail('stale preview committed')),errorCode('stale_revision'));
 assert.equal(controller.preview(proposal.id),undefined);
});

test('cancel is isolated; changes to revision after an in-place edit reject old previews',()=>{
 const {controller,request,session}=fixture();
 const {proposal}=controller.prepare(request);
 assert.throws(()=>controller.prepare(request),errorCode('preview_pending'));
 controller.cancel(proposal.id);
 assert.throws(()=>controller.apply(proposal.id,7,()=>assert.fail()),errorCode('expired_proposal'));
 const next=controller.prepare(request).proposal;
 session.project.bars[1].chord='E7'; session.revision++;
 assert.throws(()=>controller.apply(next.id,session.revision,()=>assert.fail()),errorCode('stale_revision'));
 assert.equal(controller.preview(next.id),undefined);
 assert.ok(controller.prepare({...request,expectedEditRevision:8}).proposal);
});

test('protected notes require a specific apply, preserve protection and recheck cross-bar scope',()=>{
 const {controller,request,session}=fixture();
 session.project.protectedBars[part+':1']=true;
 const before=JSON.stringify(session);
 const staged=controller.prepare({...request,noteRefs:['0:69','4:72']}).proposal;
 assert.deepEqual(staged.protectedMeasures,[2]);
 assert.throws(()=>controller.apply(staged.id,7,()=>assert.fail()),errorCode('protected_target'));
 assert.equal(JSON.stringify(session),before);
 controller.apply(staged.id,7,result=>{
  assert.equal(result.project.protectedBars[part+':1'],true);
  assert.equal(result.project.protectedBars['Piano:0'],true);
  assert.equal(result.changes.modified.length,2);
 },true);
 session.written[part][0].start=3;
 session.written[part][0].duration=1.5;
 const crossBar=controller.prepare({...request,noteRefs:['3:69']}).proposal;
 assert.deepEqual(crossBar.protectedMeasures,[2]);
 session.project.protectedBars[part+':0']=true;
 assert.throws(()=>controller.apply(crossBar.id,7,()=>assert.fail(),true),errorCode('stale_revision'));
});

test('legacy same-pitch, same-onset notes use revision-local keys, and an exact no-op does not stage',()=>{
 const {controller,request,session}=fixture();
 const first=session.written[part][0];
 const duplicate={...first,velocity:51};
 session.written[part].splice(1,0,duplicate);
 const keys=editPartNoteKeys(session.written[part]);
 assert.throws(()=>controller.prepare(request),errorCode('unresolved_selection'));
 const {proposal}=controller.prepare({...request,noteRefs:[keys.get(duplicate)]});
 const {changes}=controller.preview(proposal.id);
 assert.equal(changes.modified.length,1);
 assert.equal(changes.modified[0].before,duplicate);
 assert.equal(changes.modified[0].after.velocity,51);
 controller.cancel(proposal.id);
 first.articulation='staccato';delete first.gate;
 assert.deepEqual(controller.prepare({...request,noteRefs:[keys.get(first)]}),{kind:'no_change'});
});
