const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader();
const {guitarViewCue,guitarAttackBeats,guitarOpenStringTuning}=load('src/guitarPracticeCues.ts');
const {planGuitarPassage}=load('src/guitarPassagePlan.ts');
const {fingerboardStrings,fingerboardMaxFret,fingerboardMidi}=load('src/stringFingerboard.ts');
const notes=[
 {start:0,duration:.8,pitch:45,stringMidi:45,gate:1},
 {start:0,duration:.3,pitch:57,stringMidi:55,finger:'2',gate:1},
 {start:.9,duration:.5,pitch:64,stringMidi:64,gate:1},
];
const {frames}=planGuitarPassage(notes);
const attacks=guitarAttackBeats(notes);
assert.deepEqual(guitarViewCue(frames,0,attacks).current.positions.map(n=>n.pitch).sort((a,b)=>a-b),[45,57]);
assert.deepEqual(guitarViewCue(frames,.4,attacks).current.positions.map(n=>n.pitch),[45],'the released treble note disappears');
assert.equal(guitarViewCue(frames,.8,attacks).current,undefined);
assert.ok(Math.abs(guitarViewCue(frames,0,attacks).upcoming[0].start-.9)<1e-7,'fractional attacks survive solver grid rounding');
assert.equal(guitarViewCue(frames,0,attacks).upcoming.length,1,'releases do not count as upcoming attacks');
assert.equal(guitarViewCue(frames,0,attacks,true).current,undefined);
assert.equal(guitarViewCue(frames,0,attacks,true).upcoming[0].start,0,'count-in previews without sounding');
assert.deepEqual(fingerboardStrings('Guitar II').map(s=>s.midi),[64,59,55,50,45,40]);
assert.equal(fingerboardMaxFret('Guitar II'),19);
assert.equal(fingerboardMidi(64,19,[40,83],19),83);
assert.equal(fingerboardMidi(64,20,[40,88],19),null);
const a4=432,e2Hz=a4*Math.pow(2,(40-69)/12);
const tuner=guitarOpenStringTuning(e2Hz,a4,'auto');
assert.equal(tuner.strings.length,6);
assert.equal(tuner.reading.stringNumber,6);
assert.equal(tuner.reading.rounded,0);
assert.equal(guitarOpenStringTuning(e2Hz*2**(8/1200),a4,'6').reading.rounded,8);
assert.equal(guitarOpenStringTuning(null,a4,'auto').reading,undefined);
console.log('PASS Guitar view follows attacks and releases, shared fret limits, and six-string tuner uses project A4');

const {tutorFretStart,tutorStringPress,isTutorHarmonicTouch}=load('src/tutorPlayableSurface.ts');
const {matchTutorPress}=load('src/onscreenTutor.ts');
const harmonic={pitch:64,start:0,duration:2,gate:1,stringMidi:40,guitarFret:5,guitarTechnique:'natural-harmonic'};
const touch=planGuitarPassage([harmonic]).assignments.get(harmonic);
assert.equal(touch.harmonic,true);
const guitarStrings=fingerboardStrings('Guitar');
const start=tutorFretStart(guitarStrings,64,40,4,[40,83],19,touch);
assert.ok(start<=5&&start+4>5,'even a narrow fretboard follows the physical touch fret');
const chosen=tutorStringPress(40,5,45,touch);
assert.deepEqual(chosen,{pitch:64,location:{stringMidi:40,harmonic:true}});
assert.equal(matchTutorPress(chosen.pitch,chosen.location,{pitch:64,stringMidi:40}),'correct');
const ordinaryE=tutorStringPress(64,0,64,touch);
assert.equal(isTutorHarmonicTouch(touch,64,0),false);
assert.equal(matchTutorPress(ordinaryE.pitch,ordinaryE.location,{pitch:64,stringMidi:40}),'string');
assert.deepEqual(tutorStringPress(40,5,45),{pitch:45,location:{stringMidi:40}},'the same fret is A2 outside an active harmonic target');
console.log('PASS Guitar practice follows the harmonic touch, not a stopped note, without changing the recording surface');
