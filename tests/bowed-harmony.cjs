const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader(),m=load('src/music.ts');
const {bowedHarmonyPalette,bowedChordPair,bowedBassTargets}=load('src/bowedHarmony.ts');
const {fingerboardStrings}=load('src/stringFingerboard.ts');
const p=m.blankProject({sections:1,measuresPerSection:3,beats:4});p.bars[0].chord='Dm/F,G7';p.transposeSemitones=2;
const h=bowedHarmonyPalette(p,0)[0];
assert.equal(h.symbol,'Em/G');
const pair=bowedChordPair('Violin I',[55,103],h),strings=fingerboardStrings('Violin I');
assert.equal(pair.length,2);
assert.equal(Math.abs(strings.findIndex(s=>s.midi===pair[0].stringMidi)-strings.findIndex(s=>s.midi===pair[1].stringMidi)),1);
assert.ok(pair.every(n=>n.pitch-n.stringMidi<=7&&h.pitchClasses.includes(n.pitch%12)));
assert.deepEqual(bowedChordPair('Contrabass',[28,67],h),[]);
const bass=bowedBassTargets('Contrabass',[28,67],h);
assert.equal(bass[0].label,'Slash bass');assert.equal(bass[0].pitch%12,7);
assert.equal(bass.find(p=>p.label==='Approach').pitch,bass[0].pitch-1);
const low=bowedBassTargets('Contrabass',[28,55],{symbol:'Ab',pitchClasses:[8,0,3],through:4});
assert.equal(low[0].pitch,32);
assert.equal(low.find(p=>p.label==='Approach').pitch,31);
assert.ok(bass.every(n=>n.pitch>=n.stringMidi&&n.pitch-n.stringMidi<=7));
console.log('PASS transposed harmony, reachable adjacent violin positions and single-string bass targets');
const {violinChordGrip,violinChordGesture}=load('src/violinChordInput.ts');
const {bowStrokeGain,bowStrokePressure,BOW_REST_GAIN}=load('src/bowStrokeInput.ts');
const cGrip=violinChordGrip({symbol:'C',pitchClasses:[0,4,7],through:4},[55,103]);
assert.deepEqual(cGrip.strings.map(n=>n.pitch),[55,64,72,76]);
assert.deepEqual(violinChordGesture(cGrip,'rise-fall').map(n=>n.stringMidi),[55,62,69,76,69,62,55]);
assert.deepEqual(violinChordGesture(cGrip,'fall-rise').map(n=>n.stringMidi),[76,69,62,55,62,69,76]);
const slash=violinChordGrip({symbol:'Dm/F',pitchClasses:[2,5,9],bass:5,through:4},[55,100]);
assert.equal(slash.strings.find(Boolean).pitch%12,5);
const altered=violinChordGrip({symbol:'C7♭9',pitchClasses:[0,4,7,10,1],through:4},[55,100]);
const sounding=new Set(altered.strings.filter(Boolean).map(n=>n.pitch%12));
assert.ok(altered.omitted.length>0&&altered.omitted.every(pc=>!sounding.has(pc))&&sounding.has(4));
assert.equal(violinChordGrip({symbol:'C',pitchClasses:[0,4,7],through:4},[60,60]),undefined);
assert.equal(bowStrokeGain(0),BOW_REST_GAIN);
assert.equal(bowStrokeGain(-480),bowStrokeGain(480));
assert.ok(bowStrokeGain(30)<bowStrokeGain(200)&&bowStrokeGain(200)<bowStrokeGain(600));
console.log('PASS violin chord strips use reachable physical strings and independent motion dynamics');

for(const pressure of [.35,1,1.5]){
 const slow=bowStrokePressure(pressure,bowStrokeGain(40));
 const fast=bowStrokePressure(pressure,bowStrokeGain(550));
 assert.ok(fast/slow>1.95,"Playing speed should remain audible across the pressure range");
 assert.ok(fast>bowStrokePressure(pressure,bowStrokeGain(350)));
}

// Imported notation must not inherit generated pizzicato accompaniment defaults.
{
 const {resolveStringTechnique,usesPizzicatoBank}=load('src/pizzicatoSamples.ts');
 for(const style of ['pizzicato','pizzicato_arpeggio']){
  assert.equal(resolveStringTechnique('Violin II',undefined,style,false,'imported'),'arco');
  assert.equal(resolveStringTechnique('Violin II','pizzicato',style,false,'imported'),'pizzicato');
  assert.equal(resolveStringTechnique('Violin II','arco',style,false,'generated'),'arco');
  assert.equal(resolveStringTechnique('Violin II',undefined,style,false,'generated'),'pizzicato');
  assert.equal(resolveStringTechnique('Violin II',undefined,style,false,'manual'),'pizzicato');
  assert.equal(resolveStringTechnique('Violin II',undefined,style,true,'generated'),'arco');
  assert.equal(usesPizzicatoBank('Violin II',resolveStringTechnique('Violin II',undefined,style,false,'imported')),false);
 }
 assert.equal(resolveStringTechnique('Contrabass',undefined,'pizzicato',false,'imported'),undefined,'Preserve bass defaults');
 assert.equal(resolveStringTechnique('Violin I',undefined,'pizzicato'), 'pizzicato','Preserve callers without provenance');
}
