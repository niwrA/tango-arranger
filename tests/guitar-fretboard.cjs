const assert=require('node:assert/strict');
const f=require('./load-domain.cjs').createDomainLoader()('src/guitarFretboard.ts');
assert.deepEqual(f.GUITAR_STANDARD_TUNING,[40,45,50,55,59,64]);
assert.equal(f.GUITAR_CLASSICAL_MAX_FRET,19);
assert.equal(f.GUITAR_MAX_SETUP_FRET,24);
for(const [i,id] of f.GUITAR_STANDARD_TUNING.entries()){
 assert.equal(f.guitarStringMidi(6-i),id);
 assert.deepEqual(f.guitarPosition(id,id),{pitch:id,stringMidi:id,stringNumber:6-i,openMidi:id,fret:0,finger:'0'});
 assert.equal(f.guitarPitchAtFret(id,19),id+19);
 assert.equal(f.guitarPosition(id+19,id).fret,19);
 assert.equal(f.guitarPitchAtFret(id,20),undefined);
 assert.equal(f.guitarPitchAtFret(id,24,{maxFret:24}),id+24);
}
for(const [p,s] of [[39,40],[40,64],[60,42],[64.25,64],[Infinity,64],[128,64]])assert.equal(f.guitarPosition(p,s),undefined);
assert.equal(f.guitarStringMidi(0),undefined);
assert.equal(f.guitarStringMidi(7),undefined);
assert.equal(f.guitarPitchAtFret(59,-1),undefined);
assert.equal(f.guitarPitchAtFret(59,2.5),undefined);
assert.deepEqual(f.guitarPitchCandidates(64).map(n=>[n.stringMidi,n.fret]),[[64,0],[59,5],[55,9],[50,14],[45,19]]);
assert.deepEqual(f.guitarPitchCandidates(64,undefined,59).map(n=>n.fret),[5]);
assert.deepEqual(f.guitarPitchCandidates(83).map(n=>[n.stringMidi,n.fret]),[[64,19]]);
assert.deepEqual(f.guitarPitchCandidates(84),[]);
assert.deepEqual(f.guitarPosition(40,40,{tuning:[38,45,50,55,59,64],capo:2}),{pitch:40,stringMidi:40,stringNumber:6,openMidi:40,fret:0,finger:'0'});
assert.equal(f.guitarPitchAtFret(64,17,{capo:2}),83);
assert.equal(f.guitarPitchAtFret(64,18,{capo:2}),undefined);
for(const setup of [{maxFret:-1},{maxFret:25},{capo:20},{tuning:[60]},{tuning:[40,45,50,55,59,NaN]},{capo:2,tuning:[126,45,50,55,59,64]}]){
 assert.equal(f.validGuitarSetup(setup),false);
 assert.deepEqual(f.guitarPitchCandidates(60,setup),[]);
}
assert.ok(f.isGuitarInstrument('Guitar'));
assert.ok(f.isGuitarInstrument('Guitar III'));
assert.ok(!f.isGuitarInstrument('Guitarist'));
console.log('PASS guitar physical six-string identities, open/fret endpoints, immutable tuning, capo, alternate tuning and invalid inputs');

for(const [fret,interval] of [[4,28],[5,24],[7,19],[9,28],[12,12],[16,28],[19,19]]){
 assert.equal(f.guitarNaturalHarmonicPitchAtFret(40,fret),40+interval);
 assert.deepEqual(f.guitarNaturalHarmonicPosition(40+interval,40,fret),{
  pitch:40+interval,stringMidi:40,stringNumber:6,openMidi:40,fret,harmonic:true
 });
}
assert.equal(f.guitarNaturalHarmonicPosition(64,40,7),undefined,'the node must match the sounding note');
assert.equal(f.guitarNaturalHarmonicPosition(64,40,24,{maxFret:24}),undefined,'regular fret 24 must not be substituted for a harmonic');
assert.equal(f.guitarNaturalHarmonicPosition(64,40,5,{capo:1}),undefined);
assert.equal(f.guitarNaturalHarmonicPosition(65,40,5,{capo:1})?.fret,5);
assert.equal(f.guitarNaturalHarmonicPosition(59,40,19,{capo:1}),undefined,'node must fit the physical fret limit');
assert.equal(f.guitarNaturalHarmonicPosition(92,64,4)?.fret,4,'a supported overtone may sound above the stopped-note range');
console.log('PASS explicit common natural touch nodes and canonical harmonic sound, bounds and matching');
