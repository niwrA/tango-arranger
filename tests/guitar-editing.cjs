const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader();
const {blankProject}=load('src/music.ts');
const {musicalEditActions,executeMusicalEdit,editNoteKey}=load('src/musicalEdit.ts');
const {guitarScoreEdit}=load('src/guitarMusicalEdit.ts');
const {instrumentBrushes}=load('src/musicalBrush.ts');
const {planGuitarPassage}=load('src/guitarPassagePlan.ts');
const {projectEditPreview}=load('src/editPreview.ts');

const guitar='Guitar II', piano=[{pitch:48,start:0,duration:2,source:'manual'}];
const book=blankProject({sections:1,measuresPerSection:4,beats:4});
book.instruments=[guitar,'Piano'];book.bars.forEach(bar=>bar.chord='E');
book.roles.A={[guitar]:'chords',Piano:'rest'};
book.protectedBars={};
book.partEditions={[guitar]:{easy:{notes:[{pitch:52,start:0,duration:1}],protectedMeasures:[0],sourceSignature:'unrelated-edition'}}};
const note=(pitch,start=0,duration=1,extra)=>({pitch,start,duration,source:'generated',...extra});
const ctx=(notes,project=book,selection={kind:'notes',keys:notes.map(editNoteKey)})=>({instrument:guitar,project,score:{[guitar]:notes,Piano:piano},selection});
const attack=[40,47,52,56,59,64].map(pitch=>note(pitch));
const unchanged=JSON.stringify(ctx(attack));
const figured=executeMusicalEdit(ctx(attack),'position','assign-guitar');
assert.deepEqual(figured.changes.modified.map(o=>o.after.pitch),attack.map(n=>n.pitch));
assert.deepEqual(figured.changes.modified.map(o=>[o.after.start,o.after.duration]),attack.map(n=>[n.start,n.duration]));
assert.equal(new Set(figured.changes.modified.map(o=>o.after.stringMidi)).size,6);
assert.equal(figured.changes.added.length,0);
assert.equal(figured.changes.deleted.length,0);
assert.deepEqual(figured.score.Piano,piano);
assert.deepEqual(figured.project.partEditions,book.partEditions);
assert.equal(JSON.stringify(ctx(attack)),unchanged);
assert.deepEqual(figured,executeMusicalEdit(ctx(attack),'position','assign-guitar'),'redo from the same state is deterministic');

const transposed=executeMusicalEdit(ctx([note(43)],{...book,transposeSemitones:2}),'position','string:45');
assert.equal(transposed.score[guitar][0].pitch,43);
assert.equal(transposed.score[guitar][0].stringMidi,45);
assert.equal(transposed.score[guitar][0].guitarFret,0);
assert.equal(transposed.score[guitar][0].finger,'0');
const held=note(45,0,2,{source:'manual',stringMidi:40,finger:'4'});
const visitor=note(44,1,1);
const overlap=ctx([held,visitor],book,{kind:'notes',keys:[editNoteKey(visitor)]});
assert.throws(()=>executeMusicalEdit({...overlap,includeProtected:true},'position','string:40'),/guitar|physical|held|playable shape/i);
assert.equal(overlap.score[guitar][0],held);
console.log('PASS explicit physical assignment preserves every pitch, timing, authored overlaps, active scope, and separate editions');

const imported=note(52,4,1,{source:'imported',stringMidi:50,finger:'1'});
const restProtection={...book,protectedBars:{[`${guitar}:2`]:true}};
const multi=ctx([note(47),imported],restProtection,{kind:'measures',from:0,to:2});
const damp=executeMusicalEdit(multi,'guitar-touch','damp');
assert.equal(damp.score[guitar][0].guitarTechnique,'damp');
assert.deepEqual(damp.score[guitar][1],imported);
assert.match(damp.warnings.join(' '),/protected material in measure 2/);
assert.equal(damp.project.protectedBars[`${guitar}:2`],true);
assert.deepEqual(damp.affectedMeasures,[0]);
assert.throws(()=>executeMusicalEdit(ctx([imported],restProtection),'guitar-touch','let-ring'),/explicitly allow/);
const ring=executeMusicalEdit({...ctx([imported],restProtection),includeProtected:true},'guitar-touch','let-ring');
assert.equal(ring.score[guitar][0].guitarTechnique,'let-ring');
assert.equal(ring.score[guitar][0].stringMidi,50);
assert.equal(ring.score[guitar][0].pitch,52);
const crossing=ctx([note(47,7.5,1)],{...book,protectedBars:{[`${guitar}:2`]:true}});
assert.throws(()=>executeMusicalEdit(crossing,'position','assign-guitar'),/measure 3/);
console.log('PASS guitar edits skip protected notes/rests and held boundaries unless an explicit override is supplied');

const shortChord=[40,52,56,59,64].map(pitch=>note(pitch));
const down=executeMusicalEdit(ctx(shortChord),'guitar-touch','strum-down');
assert.ok(down.score[guitar].every(n=>n.guitarStroke==='down'&&n.start===0));
const up=executeMusicalEdit(ctx(shortChord),'guitar-touch','strum-up');
assert.ok(up.score[guitar].every(n=>n.guitarStroke==='up'&&n.start===0));
const mixed=ctx(shortChord,book,{kind:'notes',keys:[editNoteKey(shortChord[0])]});
assert.throws(()=>executeMusicalEdit(mixed,'guitar-touch','strum-down'),/every note/);
const arp=executeMusicalEdit(ctx(shortChord),'guitar-voicing','arpeggio-up');
assert.deepEqual(arp.score[guitar].map(n=>n.start),[0,.125,.25,.375,.5]);
assert.deepEqual(arp.score[guitar].map(n=>n.start+n.duration),[1,1,1,1,1]);
assert.deepEqual(arp.score[guitar].map(n=>n.pitch).sort((a,b)=>a-b),shortChord.map(n=>n.pitch));
const tied=ctx([...shortChord,note(40,1,1,{xmlTieContinuation:true})],book,{kind:'notes',keys:shortChord.map(editNoteKey)});
assert.throws(()=>executeMusicalEdit(tied,'guitar-voicing','arpeggio-up'),/tied/);
assert.throws(()=>executeMusicalEdit(ctx(shortChord),'guitar-touch','tremolo'),/one tremolo melody/);
assert.equal(executeMusicalEdit(ctx([note(59)]),'guitar-touch','tremolo').score[guitar][0].guitarTechnique,'tremolo');
console.log('PASS strum direction is metadata only and written arpeggios preserve pitch, timing window and ties');

const voicing=ctx([note(40),note(57),note(64)]);
const revised=executeMusicalEdit(voicing,'guitar-voicing','revoice');
assert.deepEqual(revised.score[guitar].map(n=>n.pitch),[40,45,64]);
assert.equal(revised.changes.deleted.length,0);
assert.match(revised.description,/^Revoice octaves/);
assert.deepEqual(voicing.score[guitar].map(n=>n.pitch),[40,57,64]);
const marks=projectEditPreview(revised.changes,voicing.score[guitar],voicing.score[guitar],revised.score[guitar],revised.score[guitar]);
assert.equal(marks.after.get(revised.score[guitar][1]),'modified');
assert.ok(guitarScoreEdit('guitar-voicing','revoice'));
const simplified=executeMusicalEdit(ctx(shortChord),'guitar-voicing','simplify');
assert.deepEqual(simplified.changes.deleted.map(n=>n.pitch),[52]);
assert.deepEqual(simplified.score[guitar].map(n=>n.pitch),[40,56,59,64]);
assert.throws(()=>executeMusicalEdit(ctx([note(40),note(57,0,1,{source:'manual',stringMidi:55}),note(64)],book),'guitar-voicing','revoice'),/protected/);
console.log('PASS explicit revoice and simplification preserve bass/top and pitch classes and produce reviewable changes');

for(const kind of ['guitar-strum','guitar-bordoneo','guitar-bass-chord','arpeggio']){
 const protectedRest={...book,protectedBars:{[`${guitar}:1`]:true}};
 const brush={kind,stroke:{fromBeat:0,toBeat:8,points:[]},rhythm:'marcato_four',referencePitch:60,replace:true};
 const br=executeMusicalEdit({...ctx([],protectedRest,{kind:'range',fromBeat:0,toBeat:8}),brush},'create','brush');
 assert.ok(br.changes.added.length>1,kind);
 assert.ok(br.score[guitar].every(n=>n.start<4&&n.start+n.duration<=4&&n.stringMidi!==undefined),kind);
 assert.match(br.warnings.join(' '),/Skipped protected material in measure 2/);
 assert.deepEqual(br.project.partEditions,book.partEditions);
 assert.ok(!planGuitarPassage(br.score[guitar],{difficulty:'advanced'}).diagnostics.length,kind);
}
assert.ok(instrumentBrushes(guitar).some(b=>b.id==='guitar-bordoneo'));
assert.ok(!instrumentBrushes('Piano').some(b=>b.id.startsWith('guitar-')));
assert.ok(musicalEditActions('guitar-voicing',guitar).some(a=>a.value==='revoice'));
assert.deepEqual(musicalEditActions('guitar-touch','Piano'),[]);
console.log('PASS generation-backed guitar brushes retain playable shapes, skip protected rests, and preserve other editions');

{
 const open=note(64,0,1,{stringMidi:64}),fretted=note(64,0,1,{stringMidi:59});
 const scoped=ctx([open,fretted],book,{kind:'measures',from:0,to:0});
 const result=executeMusicalEdit(scoped,'guitar-touch','damp');
 assert.deepEqual(result.score[guitar].map(n=>[n.pitch,n.stringMidi]),[[64,64],[64,59]]);
 const {tiedPlaybackNotes}=load('src/arrangementPlayback.ts');
 const tied=tiedPlaybackNotes([open,fretted,{...open,start:1,xmlTieContinuation:true}],guitar);
 assert.deepEqual(tied.map(n=>[n.stringMidi,n.duration]),[[64,2],[59,1]]);
 console.log('PASS physically distinct guitar unisons stay independent in editing and tied playback');
}
