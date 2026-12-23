const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {test}=require('node:test');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader();
const {assessRosterCoverage,classifyProgrammeEntry,planProgrammeReview}=load('src/domain/libraryCapabilities.ts');
const {verifyArrangementReshape,ArrangementReshapeRejection}=load('src/arrangementEditSafety.ts');
const {orderSavedOfflineRevisions}=load('src/domain/offlineArchiveCapabilities.ts');
const {interpretOfflineLaunch}=load('src/domain/offlineLaunchCapabilities.ts');
const {programmeSaveRecovery}=load('src/domain/programmeSaveRecovery.ts');
const {practiceScore}=load('src/practiceScore.ts');
const {arrangementPlaybackWindow,arrangementCountInEnd}=load('src/arrangementPlayback.ts');
const {projectSoundingHarmony}=load('src/arrangementTranspose.ts');
const model=JSON.parse(fs.readFileSync(path.join(__dirname,'../.capability-studio/workspace.json'),'utf8'));
const adapters={
 'tango.projectSoundingHarmony':({request})=>({result:projectSoundingHarmony(request)}),
 'tango.interpretOfflineLaunchReadiness':({evidence})=>({decision:interpretOfflineLaunch(evidence)}),
 'tango.assessRosterCoverage':({required,available})=>({coverage:assessRosterCoverage(required,available)}),
 'tango.classifyProgrammeEntry':({entry})=>({plan:classifyProgrammeEntry(entry)}),
 'tango.planProgrammeReview':({programme,available})=>({review:{rows:planProgrammeReview(programme.entries,available.ids)}}),
 'tango.orderSavedOfflineRevisions':({catalogue})=>({order:{archiveIds:orderSavedOfflineRevisions(catalogue.copies.map(copy=>({
  id:copy.archiveId,manifest:{bandId:copy.bandId,setlistId:copy.programmeId,revision:copy.revision},importedAt:copy.firstSavedAt
 }))).map(copy=>copy.id)}}),
 'tango.recoverProgrammeSave':({evidence})=>({result:programmeSaveRecovery(evidence.kind)}),
 'tango.checkArrangementReshape':({request})=>{
  const {part,measureIndex,meterBeats,operation,protected:protectedBar,notes}=request;
  const score={[part]:notes.map(({tieContinuation,...note})=>({...note,xmlTieContinuation:tieContinuation}))};
  const project={beats:meterBeats,protectedBars:{[part+':'+measureIndex]:protectedBar}};
  try{
   verifyArrangementReshape(project,score,[part],[measureIndex,measureIndex],operation);
   return {result:{outcome:'eligible',part,measureIndex}};
  }catch(error){
   if(!(error instanceof ArrangementReshapeRejection))throw error;
   return {result:{outcome:error.reason,part:error.part,measureIndex:error.measureIndex}};
  }
 },
 'tango.scorePracticeDetections':({request})=>{
  // The recorder's classification is the input, not an outcome recomputed in
  // this adapter. Time and duration are immaterial to this scoring contract.
  const rows=request.detections.map((kind,index)=>{
   const target={pitch:60,startBeat:index,durationBeats:1};
   const played={...target,pitch:kind==='wrong'?61:60};
   if(kind==='extra')return {kind,played};
   if(kind==='missed')return {kind,target};
   if(kind==='unresolved-repeat')return {kind,target,played};
   if(kind==='matched'||kind==='wrong')return {kind:'matched',target,played,pitchMatches:kind==='matched'};
   throw Error('Unknown detection '+kind);
  });
  return {result:practiceScore(rows)};
 },
 'tango.resolveScorePlaybackStart':({request})=>{
  const {totalMeasures,meterBeats,bpm,measureIndex,pickupBeats,withCountIn,firstAttackBeat}=request;
  const window=arrangementPlaybackWindow(totalMeasures,meterBeats,bpm,measureIndex,pickupBeats,withCountIn);
  return {result:{measureIndex:window.startMeasure,scoreStartBeat:window.startBeat,transportStartBeat:window.transportStartBeat,
   countInBeats:window.countInBeats,countInEndBeat:arrangementCountInEnd(window,meterBeats,firstAttackBeat)}};
 }
};
test('Portable capability and journey references resolve',()=>{
 const terms=new Set(model.terms.map(t=>t.id)),caps=new Map(model.capabilities.map(c=>[c.id,c]));
 assert.equal(terms.size,model.terms.length);
 assert.equal(caps.size,model.capabilities.length);
 for(const capability of model.capabilities)for(const port of [...capability.input,...capability.output])assert.ok(terms.has(port.type),port.type);
 for(const journey of model.journeys){
  const outputs=new Map();
  for(const step of journey.steps){
   const capability=caps.get(step.capability);assert.ok(capability,step.capability);
   for(const port of capability.input){
    const binding=step.bindings[port.name];assert.ok(binding,port.name);
    const source=binding.from==='external'?journey.external.find(p=>p.name===binding.key):outputs.get(binding.step)?.find(p=>p.name===binding.key);
    assert.equal(source?.type,port.type);
   }
   outputs.set(step.id,capability.output);
  }
 }
 for(const application of model.applications)for(const id of application.journeys)assert.ok(model.journeys.some(j=>j.id===id),id);
});
function freeze(value){if(value!==null&&typeof value==='object'){for(const nested of Object.values(value))freeze(nested);Object.freeze(value);}}
for(const [id,run] of Object.entries(adapters)){
 const definition=model.capabilities.find(c=>c.id===id);
 assert.ok(definition?.scenarios.length,id);
 for(const scenario of definition.scenarios)test(id+' — '+scenario.name,()=>{
  const before=JSON.stringify(scenario.input);
  freeze(scenario.input);
  assert.deepEqual(run(scenario.input),scenario.expected);
  assert.equal(JSON.stringify(scenario.input),before,'Pure capability must not mutate inputs');
 });
}
test('Roster comparison does not imply matching by family or number',()=>{
 assert.deepEqual(assessRosterCoverage({partIds:['Violin I']},{partIds:['Violin II']}),{status:'missing',missingPartIds:['Violin I'],unusedPartIds:['Violin II']});
});

test('Each model capability has an explicit conformance level and valid evidence paths',()=>{
 const root=path.join(__dirname,'..');
 const evidence=JSON.parse(fs.readFileSync(path.join(root,'.capability-studio/conformance.json'),'utf8'));
 assert.equal(evidence.version,1);
 assert.deepEqual(Object.keys(evidence.capabilities).sort(),model.capabilities.map(x=>x.id).sort());
 for(const [id,entry] of Object.entries(evidence.capabilities)){
  assert.ok(['implementation','browser-with-mock','browser-with-local-fixture','partial','not-implemented'].includes(entry.level),id);
  assert.ok(entry.limit,id);
  if(entry.level==='not-implemented'){assert.ok(!entry.test,id);continue;}
  assert.match(entry.test,/^tests\/[\w-]+\.(?:cjs|mjs)$/);
  assert.ok(fs.existsSync(path.join(root,entry.test)),entry.test);
  if(entry.level==='implementation'||entry.level.startsWith('browser-with-'))assert.ok(adapters[id],id);
  if(entry.level.startsWith('browser-with-')){
   const journey=model.journeys.find(x=>x.id===entry.journey);
   assert.ok(journey?.steps.some(step=>step.capability===id),id);
   assert.ok(journey.scenarios?.length,id);
  }
 }
});

test('Linked journey expectations agree with independently executed implementation steps',()=>{
 let compared=0;
 for(const journey of model.journeys){
  // The full Studio engine owns conditional and multi-step reference simulation.
  if(journey.steps.length!==1)continue;
  const [step]=journey.steps,run=adapters[step.capability];
  if(!run)continue;
  assert.ok(journey.scenarios?.length,journey.id);
  for(const scenario of journey.scenarios){
   const input=Object.fromEntries(Object.entries(step.bindings).map(([name,binding])=>{
    assert.equal(binding.from,'external',journey.id);
    assert.ok(Object.hasOwn(scenario.external,binding.key),journey.id+': '+binding.key);
    return [name,scenario.external[binding.key]];
   }));
   const expectation=scenario.expected?.[step.id];
   assert.equal(expectation?.state,'simulated',journey.id);
   freeze(input);
   assert.deepEqual(run(input),expectation.output,journey.id+' — '+scenario.name);
   compared++;
  }
 }
 assert.ok(compared>0,'Expected at least one actual implementation comparison');
});

test('Feature catalogue and role journeys are independent connected views',()=>{
 const features=new Map(model.features.map(f=>[f.id,f]));
 const caps=new Set(model.capabilities.map(c=>c.id));
 const contexts=new Set(model.domainModel.contexts.map(c=>c.id));
 const roles=new Set(model.roles.map(r=>r.id));
 const owners=new Map(model.domainModel.ownership.filter(o=>o.collection==='capabilities').map(o=>[o.definitionId,o.contextId]));
 assert.equal(features.size,model.features.length);
 for(const f of features.values()){
  assert.ok(contexts.has(f.contextId),f.id);
  assert.ok(f.capabilityIds.length,f.id);
  assert.equal(new Set(f.capabilityIds).size,f.capabilityIds.length,f.id);
  assert.ok(f.capabilityIds.some(id=>owners.get(id)===f.contextId),f.id);
  for(const id of f.capabilityIds)assert.ok(caps.has(id),id);
 }
 for(const j of model.journeys){
  assert.ok(j.roleIds.every(id=>roles.has(id)),j.id);
  for(const step of j.steps)for(const id of step.featureIds??[])
   assert.ok(features.get(id)?.capabilityIds.includes(step.capability),j.id+' / '+step.id+' / '+id);
 }
 const goal=model.journeys.find(j=>j.id==='tango.prepareConcertPiece');
 assert.equal(goal.kind,'goal');
 assert.deepEqual(goal.roleIds,['musician']);
 const goalContexts=new Set(goal.steps.flatMap(step=>step.featureIds.map(id=>features.get(id).contextId)));
 assert.deepEqual(goalContexts,new Set(['tango.bandProgrammes','tango.practiceCoaching']));
 const atomic=model.journeys.find(j=>j.id==='tango.readPracticeDetectionScore');
 assert.equal(atomic.kind,'task');
 assert.ok(atomic.scenarios.length);
});

test('Concert rehearsal model replays programme rows against the actual independent planner',()=>{
 const journey=model.journeys.find(j=>j.id==='tango.prepareConcertPiece');
 for(const scenario of journey.scenarios){
  const {programme,available,occurrence}=scenario.external;
  const fixture=scenario.fixtures.findConcertSetlist;
  assert.deepEqual(fixture.input,{programme,available},scenario.name);
  const review={rows:planProgrammeReview(programme.entries,available.ids)};
  assert.deepEqual(review,fixture.output.review,scenario.name);
  const row=review.rows.find(row=>row.id===occurrence.occurrenceId);
  const open=scenario.expected.chooseExactPiece.output.piece;
  if(open.status==='exact'){
   assert.equal(open.publicationId,row.publicationId);
   assert.equal(row.action,'open-snapshot');
   assert.deepEqual(scenario.external.verification,{publicationId:row.publicationId,verdict:'verified'});
  }else{
   for(const id of ['findMyPart','tryNotes','playAlongSlower','compareEarlier'])
    assert.equal(scenario.expected[id].state,'excluded',scenario.name+' / '+id);
   if(row.action==='open-snapshot')assert.notEqual(scenario.external.verification.publicationId,row.publicationId);
  }
 }
});

test('Portable Work board retains project identity, resolvable links and an acyclic task plan',()=>{
 const root=path.join(__dirname,'..'),manifest=JSON.parse(fs.readFileSync(path.join(root,'.capability-studio/manifest.json'),'utf8'));
 assert.equal(manifest.workBoard,'work.json');
 const board=JSON.parse(fs.readFileSync(path.join(root,'.capability-studio',manifest.workBoard),'utf8'));
 assert.equal(board.kind,'delivery-work');
 assert.equal(board.lineage.workspaceId,manifest.workspaceId);
 assert.equal(board.lineage.path,'.capability-studio/'+manifest.workspace);
 const cards=new Map(board.cards.map(card=>[card.id,card]));
 assert.equal(cards.size,board.cards.length);
 const collections={journey:model.journeys,feature:model.features,capability:model.capabilities,term:model.terms,role:model.roles,application:model.applications,profile:model.profiles};
 const applicationReferences=JSON.parse(fs.readFileSync(path.join(root,'.capability-studio/work-application-references.json'),'utf8'));
 assert.equal(applicationReferences.workspaceId,board.lineage.workspaceId);
 assert.equal(applicationReferences.boardId,board.id);
 for(const [cardId,applicationIds] of Object.entries(applicationReferences.referencesByCard)){
  assert.ok(cards.has(cardId),cardId);
  assert.ok(Array.isArray(applicationIds)&&applicationIds.length,cardId);
  assert.equal(new Set(applicationIds).size,applicationIds.length,cardId);
  for(const id of applicationIds)assert.ok(model.applications.some(app=>app.id===id),cardId+' / '+id);
 }
 for(const card of cards.values()){
  if(!card.scope)assert.equal(card.links.length,0,card.id+' cannot claim accepted scope');
  const planning=card.designReferences??[];
  assert.equal(new Set(planning.map(ref=>ref.kind+' / '+ref.id)).size,planning.length,card.id);
  for(const reference of planning){
   assert.ok(['feature','journey'].includes(reference.kind),card.id);
   assert.ok(collections[reference.kind].some(item=>item.id===reference.id),card.id+' / '+reference.id);
  }
  assert.ok(card.completion?.trim(),card.id+' needs separately stated completion criteria');
  for(const reference of card.links){
   if(reference.kind==='journey-step'){
    assert.ok(model.journeys.find(j=>j.id===reference.journeyId)?.steps.some(step=>step.id===reference.id),card.id);
   }else if(reference.kind==='realization'){
    const dir=path.join(root,'.capability-studio/realizations');
    const realizations=fs.readdirSync(dir).filter(name=>name.endsWith('.json')).map(name=>JSON.parse(fs.readFileSync(path.join(dir,name),'utf8')));
    assert.ok(realizations.some(r=>r.identity.id===reference.id&&r.identity.version===reference.version),card.id);
   }else assert.ok(collections[reference.kind]?.some(item=>item.id===reference.id),card.id+' / '+reference.id);
  }
 }
 const visited=new Set(),active=new Set();
 function visit(id){
  assert.ok(cards.has(id),'Unknown prerequisite: '+id);
  assert.ok(!active.has(id),'Cyclic Work prerequisites: '+id);
  if(visited.has(id))return;
  active.add(id);
  for(const prerequisite of cards.get(id).dependencies)visit(prerequisite);
  active.delete(id);visited.add(id);
 }
 for(const id of cards.keys())visit(id);
});

test('Portable proposals use Studio’s canonical UTC timestamp format',()=>{
 for(const proposal of model.proposals??[]){
  for(const field of ['createdAt','updatedAt']){
   const value=proposal[field];
   assert.ok(Number.isFinite(Date.parse(value)),proposal.id+' / '+field);
   assert.equal(new Date(value).toISOString(),value,proposal.id+' / '+field);
  }
  assert.ok(proposal.createdAt<=proposal.updatedAt,proposal.id);
 }
});
