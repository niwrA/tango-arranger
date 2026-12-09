const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {test}=require('node:test');
const {createDomainLoader}=require('./load-domain.cjs');
const {assessRosterCoverage,classifyProgrammeEntry}=createDomainLoader()('src/domain/libraryCapabilities.ts');
const model=JSON.parse(fs.readFileSync(path.join(__dirname,'../.capability-studio/workspace.json'),'utf8'));
const adapters={
 'tango.assessRosterCoverage':({required,available})=>({coverage:assessRosterCoverage(required,available)}),
 'tango.classifyProgrammeEntry':({entry})=>({plan:classifyProgrammeEntry(entry)})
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
for(const [id,run] of Object.entries(adapters)){
 const definition=model.capabilities.find(c=>c.id===id);
 assert.ok(definition?.scenarios.length,id);
 for(const scenario of definition.scenarios)test(id+' — '+scenario.name,()=>{
  const before=JSON.stringify(scenario.input);
  assert.deepEqual(run(scenario.input),scenario.expected);
  assert.equal(JSON.stringify(scenario.input),before,'Pure capability must not mutate inputs');
 });
}
test('Roster comparison does not imply matching by family or number',()=>{
 assert.deepEqual(assessRosterCoverage({partIds:['Violin I']},{partIds:['Violin II']}),{status:'missing',missingPartIds:['Violin I'],unusedPartIds:['Violin II']});
});
