const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const load=require('./load-domain.cjs').createDomainLoader();
const m=load('src/music.ts');
const p=m.demoProject();
const base=m.generate(p);
const inst='Violin I';
const source={...base,[inst]:[{pitch:55,start:0,duration:1}]};
const corrections=m.planAdaptiveTransposition(source,p,-2);
const violin=corrections.find(c=>c.instrument===inst&&c.originalPitch===55);
assert.equal(violin.intendedPitch,53);
assert.equal(violin.suggestedPitch,65);
assert.equal(violin.strategy,'whole');
const shifted={...p,transposeSemitones:-2,adaptiveTranspose:{enabled:true,chordToneRhythm:false,semitones:-2}};
const result=m.adaptTransposedScore(source,shifted);
assert.equal(result[inst][0].pitch,67);
assert.equal(source[inst][0].pitch,55,'source remains untouched');
assert.equal(m.adaptTransposedScore(source,p)[inst][0].pitch,55);
const protectedProject=m.demoProject();
protectedProject.importedScore={...base,[inst]:[{pitch:55,start:0,duration:1}]};
protectedProject.protectedBars={[`${inst}:0`]:true};
const changed=m.changeSectionKey(protectedProject,'A1','Cm','chords-and-melody',true);
assert.equal(changed.importedScore[inst][0].pitch,65);
assert.equal(protectedProject.importedScore[inst][0].pitch,55);
const app=fs.readFileSync(path.join(__dirname,'../src/App.vue'),'utf8');
assert.match(app,/__example_hasta_siempre__/);
assert.match(app,/hasta-siempre-amor\.json\?raw/);
assert.match(app,/planRegisterTransposition/);
const twoNotes={...base,[inst]:[{pitch:55,start:0,duration:1},{pitch:59,start:1,duration:1}]};
const whole=m.planRegisterTransposition(twoNotes,p,-2,{[inst]:{strategy:'whole',octaves:12}});
assert.equal(whole.corrections.filter(c=>c.instrument===inst).length,2);
assert.ok(whole.corrections.filter(c=>c.instrument===inst).every(c=>c.strategy==='whole'));
const wholeApplied=m.adaptTransposedScore(twoNotes,{...p,transposeSemitones:-2,adaptiveTranspose:{enabled:true,chordToneRhythm:false,semitones:-2,parts:{[inst]:{strategy:'whole',octaves:12}}}});
assert.equal(wholeApplied[inst][0].pitch,67);
assert.equal(wholeApplied[inst][1].pitch,71);
const exact=m.planRegisterTransposition(twoNotes,p,-2,{[inst]:{strategy:'exact'}});
assert.equal(exact.corrections.filter(c=>c.instrument===inst).length,0);
const manualInvalid=m.planRegisterTransposition(twoNotes,p,-2,{[inst]:{strategy:'whole',octaves:0}});
assert.ok(manualInvalid.decisions.find(c=>c.instrument===inst).unresolved>0);
console.log('PASS adaptive transposition, whole-part strategies and example registration');

const form={...p,beats:4,phrasePlan:undefined,bars:Array.from({length:10},()=>({...p.bars[0],section:'A1'}))};
const note=(pitch,start,duration=1,extra={})=>({pitch,start,duration,...extra});
const continuous=[note(55,15),note(59,16),note(60,17)];
assert.equal(m.phraseGroups(continuous,form).length,1,'no arbitrary four-bar split');
const rest=[note(55,0),note(59,2),note(60,2)];
assert.deepEqual(m.phraseGroups(rest,form).map(g=>g.length),[1,2]);
assert.deepEqual(m.phraseGroups([...rest].reverse(),form).map(g=>g.length),[1,2]);
const section={...form,bars:form.bars.map((b,i)=>({...b,section:i<1?'A1':'B1'}))};
assert.equal(m.phraseGroups([note(55,3,2),note(60,4),note(62,5)],section)[0].length,2,'sustain defers boundary');
assert.equal(m.phraseGroups([note(55,3),note(55,4,1,{xmlTieContinuation:true}),note(60,5)],section)[0].length,2,'tie defers boundary');
const phraseScore={[inst]:[note(55,0),note(59,0),note(96,2)]};
const phraseResult=m.planRegisterTransposition(phraseScore,form,-2,{[inst]:{strategy:'phrase'}});
assert.equal(phraseResult.corrections.find(c=>c.originalPitch===59).suggestedPitch,69);
assert.equal(phraseResult.corrections.find(c=>c.originalPitch===55).suggestedPitch,65);
console.log('PASS score-aware phrase grouping');

const optimize=(pitches)=>m.optimizePhraseOctaves(pitches.map((ps,i)=>ps.map(pitch=>note(pitch,i*2))),0,55,96);
assert.deepEqual(optimize([[50],[65],[50]]),[12,12,12],'bridge flexible phrase without octave jumps');
assert.deepEqual(optimize([[50],[95]]),[12,0],'range fit takes precedence over continuity');
assert.deepEqual(optimize([[65],[70]]),[0,0],'prefer exact register when equally continuous');
assert.deepEqual(optimize([]),[]);
assert.deepEqual(optimize([[43,96]]),[0],'deterministic least-violation fallback');
const globalScore={[inst]:[note(50,0),note(65,2),note(50,4),note(95,6)]};
const globalPlan=m.planRegisterTransposition(globalScore,form,0,{[inst]:{strategy:'phrase'}});
assert.equal(globalPlan.corrections.find(c=>c.start===2).suggestedPitch,77);
assert.equal(globalPlan.decisions[0].unresolved,0);
assert.equal(globalScore[inst][1].pitch,65);
console.log('PASS global phrase register optimization');

const melodicGroups=[[note(50,0)],[note(65,2)],[note(95,4)]];
assert.deepEqual(m.optimizePhraseOctaves(melodicGroups,0,55,96),[12,0,0]);
const comfortGroups=[[note(90,0)],[note(91,2)]];
assert.deepEqual(m.optimizePhraseOctaves(comfortGroups,0,55,96,[60,84]),[-12,-12]);
assert.deepEqual(m.optimizePhraseOctaves(comfortGroups,0,55,96),[0,0]);
assert.deepEqual(m.optimizePhraseOctaves([[note(55,0)],[note(56,2)]],0,55,60,[70,80]),[0,0],'hard range wins');
const chordGroups=[[note(50,0),note(54,0)],[note(65,2),note(69,2)],[note(95,4)]];
assert.deepEqual(m.optimizePhraseOctaves(chordGroups,0,55,96),m.optimizePhraseOctaves(chordGroups.map(g=>[...g].reverse()),0,55,96));
console.log('PASS melodic boundary and tessitura optimization');

assert.equal(m.ensembleRegisterCost(note(72,0),-12,note(65,0),0),2);
assert.equal(m.ensembleRegisterCost(note(72,0),-12,note(60,0),0),1);
assert.equal(m.ensembleRegisterCost(note(72,0),0,note(65,0),0),0);
assert.equal(m.ensembleRegisterCost(note(72,0),-12,note(65,2),0),0);
const ensembleScore={'Violin I':[note(72,0)],'Violin II':[note(65,0)]};
const ensemblePlan=m.planRegisterTransposition(ensembleScore,form,0,{'Violin I':{strategy:'phrase'},'Violin II':{strategy:'whole',octaves:12}});
assert.equal(ensemblePlan.corrections.find(c=>c.instrument==='Violin I').suggestedPitch,84);
assert.equal(ensemblePlan.corrections.find(c=>c.instrument==='Violin II').suggestedPitch,77);
assert.equal(m.transposeKeySignature('C',5),'F');
assert.equal(m.transposeKeySignature('Dm',-2),'Cm');
console.log('PASS ensemble coordination and transpose keys');

// A sounding C7 at -5 semitones is stored as F7 in the adapted score.
assert.deepEqual(m.editablePitchRange(inst,[note(101,0),note(50,2)]),[50,101]);
assert.deepEqual(m.editablePitchRange(inst,[]),m.instrumentRange(inst));

// Automatic chooses between the whole, phrase and local candidates. Isolated
// range fixtures are deliberately not musical repertoire.
const sparse={ [inst]:[note(55,0),...Array.from({length:8},(_,i)=>note(76,4+i*4))] };
const sparseBefore=JSON.stringify(sparse);
const sparsePlan=m.planRegisterTransposition(sparse,form,-5);
assert.equal(sparsePlan.decisions[0].outOfRange,1);
assert.equal(sparsePlan.decisions[0].unresolved,0);
assert.equal(sparsePlan.corrections.length,1,'avoid shifting eight already-playable events');
assert.equal(sparsePlan.corrections[0].suggestedPitch,62);
assert.equal(JSON.stringify(sparse),sparseBefore);

const ties={ [inst]:[note(55,0,1,{xmlVoice:'1'}),note(55,1,1,{xmlVoice:'1',xmlTieContinuation:true}),note(76,8)] };
const tiePlan=m.planRegisterTransposition(ties,form,-5);
assert.deepEqual(tiePlan.corrections.map(c=>[c.start,c.suggestedPitch]),[[0,62],[1,62]],'tie continuations share an octave correction');
const impossible={ [inst]:[note(55,0,1,{stringGlissando:{interval:41,beats:1}})] };
const cannot=m.planRegisterTransposition(impossible,form,-5);
assert.equal(cannot.decisions[0].unresolved,1,'both glissando endpoints must fit');
assert.equal(cannot.corrections[0].strategy,'unresolved');
assert.equal(m.adaptTransposedScore(impossible,{...form,transposeSemitones:-5,adaptiveTranspose:{enabled:true,semitones:-5,chordToneRhythm:false,algorithmVersion:2}}),impossible);

const exactVoice={Voice:[note(24,0)]};
const voicePlan=m.planRegisterTransposition(exactVoice,form,-5);
assert.equal(voicePlan.decisions[0].strategy,'exact');
assert.equal(voicePlan.decisions[0].unresolved,1);
assert.deepEqual(voicePlan.corrections,[],'voice stays in requested register even when unavailable');

const crossed={'Violin I':[note(67,0),note(67,4),note(67,8)],'Violin II':[note(55,0),note(60,4),note(60,8)]};
const crossingPlan=m.planRegisterTransposition(crossed,form,-5);
const reversed=m.planRegisterTransposition(Object.fromEntries(Object.entries(crossed).reverse()),form,-5);
const canon=plan=>plan.corrections.map(c=>[c.instrument,c.start,c.suggestedPitch]).sort();
assert.deepEqual(canon(crossingPlan),canon(reversed),'roster ordering does not affect automatic choice');
const adapted=m.adaptTransposedScore(crossed,{...form,transposeSemitones:-5,adaptiveTranspose:{enabled:true,semitones:-5,chordToneRhythm:false,algorithmVersion:2}});
for(const [part,notes] of Object.entries(crossed)){
 notes.forEach((n,i)=>{
  const changed=adapted[part][i];
  assert.equal((changed.pitch-n.pitch)%12,0);
  assert.equal(changed.start,n.start);assert.equal(changed.duration,n.duration);
  assert.ok(m.instrumentPitchPlayable(part,changed.pitch-5,form));
 });
}
for(let i=0;i<crossed['Violin I'].length;i++){
 const a=adapted['Violin I'][i],b=adapted['Violin II'][i];
 assert.ok(a.pitch>=b.pitch,'avoid a newly crossed violin pair when a playable alternative exists');
}
console.log('PASS automatic range, minimal displacement, tie and endpoint integrity, and deterministic ensemble coordination');

// Previously persisted unversioned recipes retain exact legacy output on reopening.
const legacyRecipe={...form,generatedScore:sparse,transposeSemitones:-5,adaptiveTranspose:{enabled:true,semitones:-5,chordToneRhythm:false}};
const legacyOutput=m.adaptTransposedScore(sparse,legacyRecipe);
assert.equal(legacyOutput[inst].filter((n,i)=>n.pitch!==sparse[inst][i].pitch).length,9);
assert.deepEqual(m.adaptTransposedScore(sparse,{...legacyRecipe,adaptiveTranspose:{...legacyRecipe.adaptiveTranspose,algorithmVersion:1}}),legacyOutput);
const reviewed=load('src/arrangementTranspose.ts').withArrangementTranspose(legacyRecipe,-5,{enabled:true,chordToneRhythm:false});
assert.equal(reviewed.adaptiveTranspose.algorithmVersion,3);
assert.equal(m.adaptTransposedScore(sparse,reviewed)[inst].filter((n,i)=>n.pitch!==sparse[inst][i].pitch).length,1);
assert.equal(legacyRecipe.adaptiveTranspose.algorithmVersion,undefined);
assert.throws(()=>m.adaptTransposedScore(sparse,{...reviewed,adaptiveTranspose:{...reviewed.adaptiveTranspose,algorithmVersion:4}}),/Unsupported adaptive transposition algorithm version/);
const crossStaff={ [inst]:[note(67,0,1,{xmlVoice:'1',xmlStaff:1}),note(67,1,1,{xmlVoice:'1',xmlStaff:2,xmlTieContinuation:true,approachSlideFrom:55}),...sparse[inst].slice(1)] };
const crossStaffOffsets=m.planRegisterTransposition(crossStaff,form,-5).corrections.filter(c=>c.start<=1).map(c=>c.suggestedPitch-c.intendedPitch);
assert.deepEqual(crossStaffOffsets,[12,12],'adjacent cross-staff tie must share the endpoint-driven correction');
(async()=>{
 const io=load('src/io.ts');
 for(const [recipe,output] of [[legacyRecipe,legacyOutput],[reviewed,m.adaptTransposedScore(sparse,reviewed)]]){
  const packed=await io.exportProjectZip(recipe);
  const reopened=await io.loadProject(packed);
  assert.deepEqual(reopened.adaptiveTranspose,recipe.adaptiveTranspose);
  assert.deepEqual(m.adaptTransposedScore(sparse,reopened),output);
 }
 await assert.rejects(()=>io.loadProject(new Blob([JSON.stringify({...reviewed,adaptiveTranspose:{...reviewed.adaptiveTranspose,algorithmVersion:4}})])),/Unsupported adaptive transposition algorithm version/);
 console.log('PASS legacy recipe preservation and explicit optimizer version archive roundtrips');
})().catch(err=>{console.error(err);process.exitCode=1;});

// Physical constraints are evaluated before selecting the register, not
// merely reported after the choice. Only synthetic pitches are used.
{
 const bando='Bandoneon I';
 const fixture=(buttons)=>({...form, customBandoneonLayouts:[{schemaVersion:1,id:'physical-test',name:'Synthetic',source:'test',buttons}],customBandoneonParts:{[bando]:'physical-test'}});
 const button=(id,hand,pull,push,x)=>({id,hand,pull,push,x,y:0});
 // Pitch is available on opposite hand at exact octave, same hand +12.
 const handFixture=fixture([button('R','right',60,61,0),button('L','left',72,73,1)]);
 const handScore={[bando]:[note(60,0,1,{xmlStaff:2})]};
 const old=m.planRegisterTransposition(handScore,handFixture,0,{},false,false);
 assert.equal(old.corrections.length,0);
 const physical=m.planRegisterTransposition(handScore,handFixture,0);
 assert.equal(physical.corrections[0].suggestedPitch,72);
 assert.equal(physical.decisions[0].physicalIssues.length,0);
 assert.equal(physical.decisions[0].handReassignments,0);
 // If no same-hand octave exists, a single note may move to the other
 // hand in the derived projection, but the authored staff stays unchanged.
 const moveFixture=fixture([button('R','right',60,61,0),button('L','left',65,66,1)]);
 const move=m.planRegisterTransposition(handScore,moveFixture,0);
 assert.equal(move.corrections[0].staffOverride,1);
 assert.equal(move.decisions[0].handReassignments,1);
 const applied=m.adaptTransposedScore(handScore,{...moveFixture,transposeSemitones:0,adaptiveTranspose:{enabled:true,semitones:0,chordToneRhythm:false,algorithmVersion:3}});
 assert.equal(applied[bando][0].staffOverride,1);
 assert.equal(applied[bando][0].pitch,60);
 assert.equal(handScore[bando][0].staffOverride,undefined);
 const version2=m.adaptTransposedScore(handScore,{...moveFixture,transposeSemitones:0,adaptiveTranspose:{enabled:true,semitones:0,chordToneRhythm:false,algorithmVersion:2}});
 assert.equal(version2[bando][0].staffOverride,undefined);
 // Exact chord has one pull-only pitch and one push-only pitch; moving
 // the upper pitch an octave yields a common pull direction.
 const chordFixture=fixture([button('L','left',60,61,0),button('R','right',65,64,1),button('R2','right',76,77,2)]);
 const chordScore={[bando]:[note(60,0,1,{xmlStaff:2}),note(64,0,1,{xmlStaff:1})]};
 const chord=m.planRegisterTransposition(chordScore,chordFixture,0);
 assert.equal(chord.decisions[0].physicalIssues.length,0);
 assert.equal(chord.corrections.find(c=>c.originalPitch===64).suggestedPitch,76);
 const exact=m.planRegisterTransposition(chordScore,chordFixture,0,{[bando]:{strategy:'exact'}});
 assert.equal(exact.decisions[0].physicalIssues.length,1);
 assert.match(exact.decisions[0].physicalIssues[0].reason,/common bellows/);
 assert.equal(exact.corrections.length,0);
 const noSolution=m.planRegisterTransposition(chordScore,fixture([button('L','left',60,61,0),button('R','right',65,64,1)]),0);
 assert.equal(noSolution.decisions[0].physicalIssues.length,1);
 // A held tie connects adjacent written beats even though each stored
 // fragment has a gate. The first and second attacks demand different
 // directions; splitting at the notation boundary would falsely pass.
 const tieButtons=[button('hold-pull','left',60,59,0),button('hold-push','left',61,60,1),
  button('first','right',65,66,2),button('second','right',68,67,3)];
 const tieFixture=fixture(tieButtons);
 const tiedScore={[bando]:[note(60,0,1,{xmlStaff:2,xmlVoice:'1'}),
  note(65,0,1,{xmlStaff:1,xmlVoice:'2'}),
  note(60,1,1,{xmlStaff:2,xmlVoice:'1',xmlTieContinuation:true}),
  note(67,1,1,{xmlStaff:1,xmlVoice:'2'})]};
 const exactTie=m.planRegisterTransposition(tiedScore,tieFixture,0,{[bando]:{strategy:'exact'}});
 assert.equal(exactTie.corrections.length,0);
 assert.ok(exactTie.decisions[0].physicalIssues.some(issue=>issue.start===0&&issue.end>1&&/common bellows/.test(issue.reason)),
  'A notated tie cannot silently change reed or bellows direction at a segment boundary');
 // Add a pull-compatible octave for the second attack. The optimizer
 // must select it before reporting the tied group playable.
 const feasibleTie=fixture([...tieButtons,button('second-alt','right',79,80,4)]);
 const tiePlan=m.planRegisterTransposition(tiedScore,feasibleTie,0);
 assert.equal(tiePlan.decisions[0].physicalIssues.length,0);
 assert.equal(tiePlan.corrections.find(c=>c.originalPitch===67)?.suggestedPitch,79);
 const tieApplied=m.adaptTransposedScore(tiedScore,{...feasibleTie,transposeSemitones:0,
  adaptiveTranspose:{enabled:true,semitones:0,chordToneRhythm:false,algorithmVersion:3}});
 assert.equal(tieApplied[bando][3].pitch,79);
 assert.deepEqual(tieApplied[bando].map(n=>[n.start,n.duration,n.xmlStaff,n.xmlTieContinuation]),
  tiedScore[bando].map(n=>[n.start,n.duration,n.xmlStaff,n.xmlTieContinuation]));
 assert.equal(tiedScore[bando][3].pitch,67);
 assert.deepEqual(m.planRegisterTransposition(tiedScore,feasibleTie,0,{},false,false).corrections,[],
  'v2 does not acquire v3 physical tie constraints');
 // Piano written right hand has a span of 19 semitones. An octave
 // inversion retains its classes and brings it inside conservative reach.
 const piano={Piano:[note(60,0,1,{staffOverride:1}),note(79,0,1,{staffOverride:1})]};
 const pianoPlan=m.planRegisterTransposition(piano,form,0);
 assert.equal(pianoPlan.decisions[0].physicalIssues.length,0);
 assert.ok(pianoPlan.corrections.length);
 assert.ok(pianoPlan.corrections.every(c=>(c.suggestedPitch-c.intendedPitch)%12===0));
 const bassPlan=m.planRegisterTransposition({Contrabass:[note(28,0),note(35,1)]},form,-5);
 assert.equal(bassPlan.decisions[0].unresolved,0);
 assert.ok(bassPlan.corrections.every(c=>c.suggestedPitch>=28&&c.suggestedPitch<=55));
 console.log('PASS physical bandoneon hand, common bellows, explicit unresolved group, piano span, bass range and v2 compatibility');
}
