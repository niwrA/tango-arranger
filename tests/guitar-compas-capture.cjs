const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader();
const {blankProject}=load('src/music.ts');
const {planRecordedGuitarCompas:plan,recordGuitarCompasOptions:options}=load('src/guitarCompasCapture.ts');
const project=blankProject();
project.instruments=['Guitar I'];
project.bars=[{section:'A',chord:'Dm,G7/B',melody:[]},{section:'A',chord:'',melody:[]}];
project.beats=4;
project.transposeSemitones=2;
const original=JSON.stringify(project);
for(const pattern of options(4).map(([id])=>id)){
 const notes=plan(project,'Guitar I',0,pattern,.6);
 assert.ok(notes.length>2,pattern);
 for(const {localBeat,audio,raw} of notes){
  assert.ok(localBeat>=0&&localBeat<4);
  assert.equal(audio.pitch,raw.pitch+2);
  assert.equal(audio.pitch,raw.stringMidi+raw.guitarFret);
  assert.equal(raw.startBeat,localBeat);
  assert.ok(raw.durationBeats>0&&localBeat+raw.durationBeats<=4+1e-6);
  assert.ok(Math.abs(audio.durationSeconds-raw.durationBeats*.6)<1e-8);
 }
 assert.deepEqual(plan(project,'Guitar I',1,pattern,.6),[]);
}
const roll=plan(project,'Guitar I',0,'marcato-four',.6).filter(n=>n.localBeat<.1&&n.raw.guitarStroke==='down');
assert.ok(roll.length>=2);
assert.ok(roll.every((n,i)=>!i||n.localBeat>roll[i-1].localBeat));
assert.ok(roll.every((n,i)=>!i||n.raw.stringMidi>roll[i-1].raw.stringMidi));
assert.deepEqual(plan(project,'Guitar I',0,'vals',.6),[]);
assert.equal(JSON.stringify(project),original);
project.beats=3;
assert.deepEqual(options(3),[['vals','Vals']]);
assert.ok(plan(project,'Guitar I',0,'vals',.6).length>0);
project.beats=2;
assert.ok(options(2).some(([id])=>id==='marcato-two'));
console.log('PASS guitar compás shares physical voicings, rolled actual onsets and sounding durations; validates meter and leaves project unchanged');
