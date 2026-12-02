const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader();
const {blankProject}=load('src/music.ts');
const {executeMusicalEdit,editPartNoteKeys}=load('src/musicalEdit.ts');
const {noteFieldActions,defaultNoteActionParameters,noteActionInputs,prepareNoteActionField}=load('src/noteActionFields.ts');

const project=blankProject({sections:1,measuresPerSection:2,beats:4});
const violin=[{start:0,pitch:67,duration:1,technique:'arco',velocity:50},
 {start:1,pitch:71,duration:.5,technique:'arco',velocity:90},
 {start:2,pitch:72,duration:1,technique:'pizzicato'}];
function ctx(instrument,notes){return {project,instrument,notes};}
function transaction(instrument,notes,category,action,parameters,chosen=notes){
 const keys=editPartNoteKeys(notes);
 return executeMusicalEdit({project,score:{[instrument]:notes},instrument,parameters,selection:{
  kind:'notes',keys:chosen.map(n=>keys.get(n))
 }},category,`set-field:${action}`);
}
test('batch parameterized fields preserve selection and reject invalid values atomically',()=>{
 const original=JSON.stringify(violin);
 assert.deepEqual(defaultNoteActionParameters('set-field:base-velocity',ctx('Violin I',violin.slice(0,2))),{value:''});
 const r=transaction('Violin I',violin,'dynamics','base-velocity',{value:'102'},violin.slice(0,2));
 assert.deepEqual(r.score['Violin I'].map(n=>n.velocity),[102,102,undefined]);
 assert.equal(r.changes.modified.length,2);
 assert.equal(JSON.stringify(violin),original);
 assert.throws(()=>transaction('Violin I',violin,'dynamics','base-velocity',{value:'128'}),/valid base velocity/);
 assert.throws(()=>transaction('Violin I',violin,'dynamics','swell',{value:'105'}),/pizzicato note cannot swell/);
 assert.equal(JSON.stringify(violin),original);
});
test('instrument filtering keeps finger, bellows and expression options with their own instruments',()=>{
 const values=(category,instrument)=>noteFieldActions(category,instrument).map(a=>a.value);
 assert.deepEqual(values('finger','Piano'),['set-field:piano-finger']);
 assert.ok(!values('expression','Piano').includes('set-field:slide-pitch'));
 assert.ok(values('expression','Piano').includes('set-field:piano-pedal'));
 assert.ok(!values('bow','Bandoneon I').length);
 assert.ok(values('bellows','Bandoneon I').includes('set-field:flatten-pressure'));
 assert.ok(!values('bellows','Violin I').length);
});
test('bowed expression keeps written rhythm and does not erase another compatible effect',()=>{
 const c=ctx('Violin I',[violin[0]]),note={...violin[0],bowedTremolo:{strokes:3}};
 const gliss=prepareNoteActionField('set-field:glissando',c,{target:'71',beats:'.75'})(note);
 assert.deepEqual(gliss.stringGlissando,{interval:4,beats:.75});
 assert.equal(gliss.duration,note.duration);
 assert.deepEqual(gliss.bowedTremolo,note.bowedTremolo);
 const measured=prepareNoteActionField('set-field:tremolo',c,{strokes:'2',mode:'measured'})(gliss);
 assert.equal(measured.bowedTremolo.strokes,2);
 assert.equal(measured.bowedTremolo.mode,'measured');
 assert.deepEqual(measured.stringGlissando,gliss.stringGlissando);
});
test('editable gesture contour is prefilled and routed through shared gesture validation',()=>{
 const initial=ctx('Violin I',[violin[0]]);
 const withGesture=prepareNoteActionField('set-field:gesture-preset',initial,{value:'portamento_up'})(violin[0]);
 assert.equal(withGesture.gate,1);
 const c=ctx('Violin I',[withGesture]);
 assert.deepEqual(defaultNoteActionParameters('set-field:gesture-pitches',c),{point1:'70'});
 const revised=prepareNoteActionField('set-field:gesture-pitches',c,{point1:'72'})(withGesture);
 assert.equal(revised.gesture.points[1].pitch,72);
 assert.equal(withGesture.gesture.points[1].pitch,70);
 assert.throws(()=>prepareNoteActionField('set-field:gesture-pitches',ctx('Violin I',violin),{}),/just one note/);
});
test('piano gestures and bellows pressure do not overwrite unrelated score data',()=>{
 const piano={start:0,duration:1,pitch:60,pianoFinger:2};
 const c=ctx('Piano',[piano]);
 const swept=prepareNoteActionField('set-field:glissando',c,{target:'72',keys:'white',beats:'.5'})(piano);
 const pedaled=prepareNoteActionField('set-field:piano-pedal',c,{value:'2'})(swept);
 assert.deepEqual(pedaled.pianoGlissando,{interval:12,keys:'white',beats:.5});
 assert.equal(pedaled.pianoPedalBeats,2);
 assert.equal(pedaled.pianoFinger,2);
 const bellows={start:0,duration:1,pitch:64,bellowsDirection:'push',bellowsPressureCurve:[{at:0,pressure:.8},{at:1,pressure:1.2}]};
 const b=ctx('Bandoneon I',[bellows]);
 const flattened=prepareNoteActionField('set-field:flatten-pressure',b,{})(bellows);
 assert.equal(flattened.bellowsPressure,.8);
 assert.equal(flattened.bellowsPressureCurve,undefined);
 assert.equal(flattened.bellowsDirection,'push');
 assert.equal(noteActionInputs('set-field:shake',b,{mode:'explicit'})[1].min,3);
});
test('bow volume independently shapes speed and pressure, without editing written dynamics',()=>{
 const {bowedNoteVolumeCurve,matchingBowedNoteVolume}=load('src/bowedNoteVolume.ts');
 const {bellowsPressureFromText,bellowsPressureText,validBellowsPressureCurve}=load('src/bellowsPressureCurve.ts');
 const {draftAuditionEvents}=load('src/editAudition.ts');
 const notes=[{...violin[0],subito:'p',vibrato:true,velocity:85},violin[1],violin[2]];
 const selected=notes.slice(0,2);
 const params={shape:'cry',speed:'94',pressure:'66'};
 const r=transaction('Violin I',notes,'dynamics','bow-volume',params,selected);
 const edited=r.score['Violin I'];
 for(const [i,n] of edited.slice(0,2).entries()){
  const curve=n.bowExpressionCurve;
  assert.ok(validBellowsPressureCurve(curve));
  assert.ok(curve[2].pressure>curve[0].pressure*2);
  assert.ok(curve[2].pressure>curve.at(-1).pressure*2);
  assert.deepEqual([n.pitch,n.duration,n.start,n.velocity,n.subito,n.vibrato],['pitch','duration','start','velocity','subito','vibrato'].map(k=>selected[i][k]));
  assert.deepEqual(matchingBowedNoteVolume(n.bowedNoteVolume,bellowsPressureFromText(bellowsPressureText(curve))),n.bowedNoteVolume);
 }
 assert.deepEqual(defaultNoteActionParameters('set-field:bow-volume',ctx('Violin I',edited.slice(0,2))),params);
 assert.deepEqual(edited[2],notes[2]);
 const full=bowedNoteVolumeCurve({shape:'cry',speed:94,pressure:66});
 const slower=bowedNoteVolumeCurve({shape:'cry',speed:40,pressure:66});
 const lighter=bowedNoteVolumeCurve({shape:'cry',speed:94,pressure:20});
 assert.ok(full[2].pressure-slower[2].pressure>full[0].pressure-slower[0].pressure,'Speed chiefly drives the swell');
 assert.ok(full.every((p,i)=>p.pressure>lighter[i].pressure),'Pressure changes the level throughout');
 assert.deepEqual(draftAuditionEvents(project,r.score,'Violin I',0,0,1).events[0].note.bowExpressionCurve,full);
 assert.throws(()=>transaction('Violin I',notes,'dynamics','bow-volume',params),/Leave pizzicato/);
 assert.throws(()=>transaction('Violin I',notes,'dynamics','bow-volume',{...params,speed:'120'},selected),/valid bow speed/i);
 const clear=transaction('Violin I',edited,'dynamics','bow-volume',{shape:'none'},edited.slice(0,2));
 assert.ok(clear.score['Violin I'].slice(0,2).every(n=>!n.bowExpressionCurve&&!n.bowedNoteVolume));
});
test('bow volume reset preserves existing expression unless clear all is chosen',()=>{
 const {bowedNoteVolumeCurve}=load('src/bowedNoteVolume.ts');
 const settings={shape:'cry',speed:85,pressure:55};
 const ownedCurve=bowedNoteVolumeCurve(settings);
 const recordedCurve=[{at:0,pressure:.48},{at:.35,pressure:1.02},{at:1,pressure:.7}];
 const core=i=>({editId:String(i),source:'manual',pitch:67+i,start:i,duration:1,technique:'arco',velocity:81,subito:'p',vibrato:true});
 const records=[
  {...core(0),bowedNoteVolume:settings,bowExpressionCurve:ownedCurve,bowExpression:ownedCurve[0].pressure},
  {...core(1),bowExpressionCurve:recordedCurve,bowExpression:.48},
  {...core(2),bowedNoteVolume:settings,bowExpressionCurve:recordedCurve,bowExpression:.48},
  {...core(3),bowExpression:.62},
  {...core(4),bowExpression:.71}
 ];
 const original=JSON.stringify(records);
 const safe=transaction('Violin I',records,'dynamics','bow-volume',{shape:'none'},records.slice(0,4));
 assert.deepEqual(safe.score['Violin I'],[core(0),records[1],{...core(2),bowExpressionCurve:recordedCurve,bowExpression:.48},records[3],records[4]]);
 assert.equal(safe.changes.modified.length,2);
 const all=transaction('Violin I',records,'dynamics','bow-volume',{shape:'clear-all'},records.slice(0,4));
 assert.deepEqual(all.score['Violin I'],[core(0),core(1),core(2),core(3),records[4]]);
 assert.equal(all.changes.modified.length,4);
 assert.equal(JSON.stringify(records),original,'Preview transaction does not mutate the source notes');
 assert.throws(()=>transaction('Violin I',records,'dynamics','bow-volume',{shape:'none'},[records[1],records[3]]),/already have those settings/);
 assert.equal(noteActionInputs('set-field:bow-volume',ctx('Violin I',records),{shape:'clear-all'}).length,1);
});
