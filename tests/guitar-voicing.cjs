const assert=require('node:assert/strict');
const l=require('./load-domain.cjs').createDomainLoader(),v=l('src/guitarVoicing.ts'),f=l('src/guitarFretboard.ts');
const nat=(arr,opts)=>v.rankGuitarFingerings(arr.map(pitch=>({pitch})),opts);
function verify(shape){
 const notes=shape.positions;
 assert.equal(new Set(notes.map(p=>p.stringMidi)).size,notes.length);
 const digits=new Set(),barre=shape.barre;
 for(const p of notes){
  assert.equal(f.guitarPitchAtFret(p.stringMidi,p.fret),p.pitch);
  if(p.fret===0)assert.equal(p.finger,'0');
  else if(p.barre){assert.deepEqual(p.barre,barre);assert.equal(p.finger,'1');}
  else{assert.ok(!digits.has(p.finger));digits.add(p.finger);}
 }
 if(barre){assert.ok(!digits.has('1'));assert.ok(notes.every(p=>p.stringNumber<barre.toString||p.stringNumber>barre.fromString||p.fret>=barre.fret));}
}
for(const pitches of [[48,52,55,64],[45,52,57,60,64],[40,47,52,56,59,64],[41,48,53,57,60,65]]){
 const result=nat(pitches);
 assert.ok(result.shapes.length,pitches.join(' '));
 for(const s of result.shapes){assert.deepEqual(s.positions.map(p=>p.pitch),pitches);verify(s);}
}
const fBarre=nat([41,48,53,57,60,65]).shapes[0];
assert.deepEqual(fBarre.barre,{fret:1,fromString:6,toString:1,finger:'1'});
assert.equal(nat([40,40]).diagnostic.code,'unplayable','the low E can occur on only one string');
assert.ok(nat([64,64]).shapes.length,'two strings can sound the same high E');
assert.equal(nat([88]).diagnostic.code,'out-of-range');
assert.equal(v.rankGuitarFingerings([{pitch:64,stringMidi:59},{pitch:65,stringMidi:59}]).diagnostic.code,'locked-assignment');
assert.equal(v.rankGuitarFingerings([{pitch:64,stringMidi:64,finger:'2'}]).diagnostic.code,'locked-assignment');
assert.equal(v.rankGuitarFingerings([{pitch:64,stringMidi:59,finger:'T'}]).diagnostic.code,'locked-assignment');
const anchored=[{pitch:50,stringMidi:45},{pitch:60,stringMidi:59}];
assert.equal(v.rankGuitarFingerings(anchored,{difficulty:'easy'}).diagnostic.code,'locked-assignment');
assert.ok(v.rankGuitarFingerings(anchored,{difficulty:'advanced'}).shapes.length,'advanced reach may permit wider span over anchored frets 1..5');
const held=[{pitch:48,stringMidi:45,finger:'3'},{pitch:55,stringMidi:55,finger:'0'}];
const alt={pitchClasses:[0,1,4,7,10],requiredPitchClasses:[0,1,4,10],bassPitchClass:0,topPitch:67,minNotes:5,maxNotes:5};
const inversion={pitchClasses:[0,4,7],bassPitchClass:4,topPitch:67,minPitch:44,maxPitch:67};
const slash={pitchClasses:[0,4,7],bassPitchClass:11,bassPitch:47,lockedPositions:[{pitch:64,stringMidi:64,finger:'0'}],topPitch:64};
const heldRequest={pitchClasses:[0,4,7],bassPitchClass:0,minNotes:4,lockedPositions:held};
for(const request of [alt,inversion,slash,heldRequest]){
 const {shapes,diagnostic}=v.solveGuitarVoicing(request);
 assert.ok(shapes.length,JSON.stringify({request,diagnostic}));
 for(const shape of shapes){
  verify(shape);const notes=shape.positions.map(p=>p.pitch),low=Math.min(...notes);
  assert.equal(low%12,request.bassPitchClass);
  if(request.bassPitch!==undefined)assert.equal(low,request.bassPitch);
  if(request.topPitch!==undefined)assert.equal(Math.max(...notes),request.topPitch);
  for(const pc of request.requiredPitchClasses??request.pitchClasses)assert.ok(notes.some(n=>n%12===pc));
  for(const lock of request.lockedPositions??[])assert.ok(shape.positions.some(p=>p.pitch===lock.pitch&&p.stringMidi===lock.stringMidi&&p.finger===lock.finger));
 }
}
assert.equal(v.solveGuitarVoicing({...alt,lockedPitches:[40]}).diagnostic.code,'locked-assignment','must not lose the fixed bass by voicing a different octave');
assert.equal(v.solveGuitarVoicing({...inversion,topPitch:88}).diagnostic.code,'invalid-request');
assert.deepEqual(v.solveGuitarVoicing(inversion),v.solveGuitarVoicing(inversion),'tie-break is deterministic');
console.log('PASS exact 4–6 string grips, index barre, reach, alternate same-pitch strings, held constraints, altered chords, inversion and slash bass');

const touch={pitch:64,stringMidi:40,harmonicFret:5,finger:'1'};
const harmonicChords=v.rankGuitarFingerings([touch,{pitch:64,stringMidi:64,finger:'0'}]).shapes;
assert.ok(harmonicChords.length,'an open E4 and an E2-string natural harmonic may sound in unison on distinct strings');
assert.deepEqual(harmonicChords[0].positions.map(p=>[p.pitch,p.stringMidi,p.fret,!!p.harmonic]),[[64,40,5,true],[64,64,0,false]]);
assert.equal(v.rankGuitarFingerings([touch,{pitch:44,stringMidi:40}],{setup:{maxFret:24}}).diagnostic.code,'locked-assignment');
assert.equal(v.rankGuitarFingerings([touch,{pitch:69,stringMidi:45,harmonicFret:5,finger:'1'}]).diagnostic.code,'locked-assignment','two harmonic touches cannot reuse one stopping barre finger');
assert.equal(v.rankGuitarFingerings([{pitch:45,stringMidi:40,finger:'1'},{pitch:64,stringMidi:45,harmonicFret:7},{pitch:55,stringMidi:50,finger:'1'}]).diagnostic.code,'locked-assignment','a stopping barre cannot cover the open base of an intervening harmonic');
assert.equal(v.rankGuitarFingerings([{...touch,harmonicFret:24}],{setup:{maxFret:24}}).diagnostic.code,'locked-assignment');
assert.equal(v.solveGuitarVoicing({pitchClasses:[0,4,7],lockedPositions:[touch],setup:{maxFret:24}}).diagnostic.code,'locked-assignment','generating a new chord must not silently flatten an exact natural harmonic lock');
console.log('PASS exact guitar shapes distinguish stopped notes and harmonic touches, and reserve strings and finger resources');
