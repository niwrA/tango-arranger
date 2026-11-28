const assert=require('node:assert/strict');
const l=require('./load-domain.cjs').createDomainLoader();
const {generate,guitarFigureMeasure,mergeScores,blankProject,projectInstruments,FACTORY_INSTRUMENTS,chordAt}=l('src/music.ts');
const {GUITAR_PATTERNS,guitarMeasurePattern}=l('src/guitarArrangement.ts');
const {rankGuitarFingerings}=l('src/guitarVoicing.ts');
const m=(pitch,start,duration=.9)=>({pitch,start,duration});
const guitar='Guitar';
function project(roster,bars,beats=4,profile='traditional'){
 const p=blankProject({sections:1,measuresPerSection:bars.length,beats,bpm:112});
 p.instruments=Object.keys(roster);p.roles={A:roster};p.profile=profile;
 p.instrumentSettings=Object.fromEntries(p.instruments.map(inst=>[inst,{difficulty:'advanced',activity:1}]));
 p.expression={enabled:false,sections:{},crescendo:false};
 p.bars=bars.map((data,i)=>typeof data==='string'?({section:'A',chord:data,melody:[]}):({section:'A',...data}));
 return p;
}
function attacks(notes){return [...new Set(notes.map(n=>n.start))];}
function around(notes,beat){return notes.filter(n=>Math.abs(n.start-beat)<1e-6);}
const notesAt=(notes,measure,beats=4)=>notes.filter(n=>n.start>=measure*beats&&n.start<(measure+1)*beats);
function checkPart(notes,shift=0,difficulty='advanced'){
 assert.equal(notes.length,new Set(notes.map(n=>[n.start,n.pitch].join(':'))).size,'automatic chords must stay unambiguous to the note editor');
 for(const n of notes){
  assert.ok(n.pitch+shift>=40&&n.pitch+shift<=83,JSON.stringify(n));
  assert.equal(n.pitch+shift,n.stringMidi+n.guitarFret);
  assert.ok(n.guitarFret>=0&&n.guitarFret<=19);
  assert.ok(['0','1','2','3','4'].includes(n.finger));
  assert.ok(n.duration>0&&n.gate>0&&n.gate<=1);
 }
 for(const beat of attacks(notes)){
  const grouping=notes.filter(n=>n.start<=beat+1e-6&&n.start+n.duration*n.gate>beat+1e-6);
  const physical=rankGuitarFingerings(grouping.map(n=>({pitch:n.pitch+shift,stringMidi:n.stringMidi,finger:n.finger})),{difficulty});
  assert.ok(physical.shapes.length,'Unplayable overlap at '+beat+': '+JSON.stringify(grouping));
 }
}
{
 const p=project({Guitar:'chords'},['Dm,A7','Bb/C','C9','F']);
 const notes=generate(p).Guitar;
 checkPart(notes);assert.deepEqual(notes,generate(p).Guitar);
 assert.deepEqual(attacks(notesAt(notes,0)),[0,1,2,3]);
 for(const n of notesAt(notes,0))assert.ok((n.start<2?[2,5,9]:[9,1,4,7]).includes(n.pitch%12));
 for(const event of attacks(notesAt(notes,1))){
  const group=around(notes,event);
  assert.equal(Math.min(...group.map(n=>n.pitch))%12,0,'non-chord slash C must anchor the bass');
  assert.ok(group.slice(1).every(n=>[10,2,5].includes(n.pitch%12)));
 }
 assert.ok(notesAt(notes,0).some(n=>n.guitarStroke==='down'));
 assert.ok(notesAt(notes,0).some(n=>n.pitch<55));
 const easy={...p,instrumentSettings:{Guitar:{activity:1,difficulty:'easy'}}};
 const trimmed=generate(easy).Guitar;
 assert.deepEqual(attacks(notesAt(trimmed,0)),[0,2]);
 checkPart(trimmed,0,'easy');
 assert.ok(trimmed.every(n=>around(trimmed,n.start).length<=2));
 console.log('PASS idiomatic separate guitar pulses, beat changes, real slash bass, easy voicings and deterministic output');
}
{
 const p=project({Guitar:'melody'},[{chord:'Dm',melody:[m(74,0,1),m(77,1,1),m(76,2,1),m(74,3,1)]},'Dm']);
 const notes=generate(p).Guitar;
 assert.deepEqual([0,1,2,3].map(b=>Math.max(...around(notes,b).map(n=>n.pitch))),[74,77,76,74]);
 assert.ok(around(notes,0).some(n=>n.pitch<55),'solo melody combines coordinated bass, melody and chord where possible');
 assert.ok(around(notes,0).some(n=>n.xmlVoice==='2'));
 checkPart(notes);
 const shifted={...p,transposeSemitones:10};
 const shiftedNotes=generate(shifted).Guitar;
 checkPart(shiftedNotes,10); assert.deepEqual([0,1,2,3].map((b,i)=>Math.max(...around(shiftedNotes,b).map(n=>n.pitch))%12),[74,77,76,74].map(x=>x%12));
 assert.equal(p.bars[0].melody[0].pitch,74,'the authored lead is never rewritten');
 const variation={...p,roles:{A:{Guitar:'variation'}}}, ornamental=generate(variation).Guitar;
 assert.ok(ornamental.some(n=>n.start===.5));checkPart(ornamental);
 const noChord=project({Guitar:'melody'},[{chord:'',melody:[m(67,0,1)]}]);assert.equal(generate(noChord).Guitar.length,1);
 console.log('PASS solo melody, locked top voice, bass/upper support and octave-only accommodation after transposition');
}
{
 const vals=project({Guitar:'chords'},['Dm','Gm','A7'],3);
 const waltz=generate(vals).Guitar, one=notesAt(waltz,0,3);
 assert.deepEqual(attacks(one),[0,1,2]);assert.ok(around(one,0).every(n=>n.pitch<56));
 assert.ok(around(one,1).length>=2&&around(one,2).length>=2);checkPart(waltz);
 const milonga=project({Guitar:'chords'},['Am','F','G7'],2,'milonga');
 const n=generate(milonga).Guitar;
 assert.deepEqual(attacks(notesAt(n,0,2)),[0,.5,.75,1,1.5]);assert.ok(around(n,.5).some(n=>n.guitarStroke==='down'));
 checkPart(n);
 const picked=project({Guitar:'chords'},['Dm','A7','Dm']);picked.sectionStyles={A:'troilo'};
 const syncopated=generate(picked).Guitar;
 assert.ok(attacks(notesAt(syncopated,0)).includes(1.5));
 const soft={...picked,styleStrength:0};
 assert.deepEqual(attacks(notesAt(generate(soft).Guitar,0)),[0,1,2,3]);
 const pickups=project({Guitar:'chords'},[{chord:'Dm',pickupBeats:1,melody:[]},'Dm']);
 assert.ok(generate(pickups).Guitar.every(n=>n.start>=3));
 console.log('PASS native 3/4 vals, 2/4 milonga, per-section tango profile, style strength, and pickup silence');
}
{
 const all=['Dm','A7','Dm'];
 const duo=project({Guitar:'chords','Bandoneon I':'melody'},all);
 const a=generate(duo).Guitar;checkPart(a);assert.ok(a.some(n=>n.pitch<55));
 const trio=project({Guitar:'chords','Guitar II':'chords','Guitar III':'chords'},all);
 const parts=generate(trio);
 for(const inst of trio.instruments)assert.ok(parts[inst].length,'rotation leaves every equal role part useful');
 for(let bar=0;bar<3;bar++){
  const group=trio.instruments.map(inst=>notesAt(parts[inst],bar));
  assert.equal(group.filter(ns=>ns.length===0).length,1,'one guitar rests with other two active');
  assert.equal(group.filter(ns=>ns.some(n=>n.pitch<54)).length,1,'at most one active bass register owner');
  const masks=group.filter(ns=>ns.length).map(attacks);
  assert.ok(!masks[0].some(beat=>masks[1].includes(beat)),'secondary lane plays in a different rhythmic slot');
 }
 Object.values(parts).forEach(ns=>checkPart(ns));
 const voices=project({Voice:'melody',Guitar:'fill','Guitar II':'chords'},[
  {chord:'Am',melody:[m(69,0,2.5)]},{chord:'F',melody:[m(65,0,2.5)]},{chord:'E7',melody:[m(64,0,2.5)]}
 ]);
 const song=generate(voices);assert.ok(song.Guitar.length);
 assert.ok(song.Guitar.every(n=>n.start%4>=2.5),'singer response waits for a real syllable gap');
 assert.ok(song['Guitar II'].length);
 Object.values(song).filter((_,i)=>i>0).forEach(ns=>checkPart(ns));
 const mixed=project({Guitar:'chords','Guitar II':'bass',Piano:'chords',Contrabass:'bass','Violin I':'melody'},all);
 const ensemble=generate(mixed),noGuitar=generate({...mixed,instruments:['Piano','Contrabass','Violin I']});
 for(const inst of ['Piano','Contrabass','Violin I'])assert.deepEqual(ensemble[inst],noGuitar[inst]);
 assert.ok(ensemble.Guitar.length&&ensemble.Guitar.every(n=>n.pitch>=60&&n.start%1!==0));
 assert.ok(ensemble['Guitar II'].length&&ensemble['Guitar II'].every(n=>n.pitch>=50));
 assert.deepEqual(projectInstruments(blankProject({measures:1})),[...FACTORY_INSTRUMENTS]);
 console.log('PASS duo, rotating trio, singer response and mixed orchestra avoid bass/texture duplication');
}
{
 const p=project({Guitar:'bass','Guitar II':'rest'},['Dm','A7','Dm']);
 p.bars[1].section=p.bars[2].section='B';p.roles.B={...p.roles.A};
 p.protectedBars={'Guitar:0':true,'Guitar II:1':true};p.importedScore={Guitar:[{pitch:88,start:0,duration:2,source:'manual'}],'Guitar II':[]};
 const before=JSON.stringify(p),generated=generate(p),merged=mergeScores(p,generated);
 assert.equal(before,JSON.stringify(p),'generation never mutates a project or authored notes');
 assert.deepEqual(merged.Guitar[0],p.importedScore.Guitar[0],'old high handwritten note remains exactly as stored');
 assert.equal(merged['Guitar II'].length,0,'authored rests remain empty');
 assert.ok(generated.Guitar.some(n=>n.start===3.5&&n.pitch>=40),'advanced chord transition supports a low pickup');
 const eMajor=project({Guitar:'chords'},['E','E','E']);
 checkPart(guitarFigureMeasure(eMajor,guitar,1,'rasgueado'));
 for(const pattern of GUITAR_PATTERNS){
  const notes=guitarFigureMeasure(p,guitar,1,pattern);
  assert.ok(notes.length,pattern);assert.ok(notes.every(n=>n.start>=4&&n.start+n.duration<=8+1e-6),pattern);
  checkPart(notes);
 }
 const shapes=GUITAR_PATTERNS.map(pattern=>guitarFigureMeasure(p,guitar,1,pattern).map(n=>[n.start,n.gate,n.guitarStroke]));
 assert.ok(new Set(shapes.map(x=>JSON.stringify(x))).size>=8);
 assert.equal(guitarMeasurePattern({beats:3,bar:0,style:'troilo',styleStrength:1,difficulty:'advanced',role:'chords'}),'vals');
 console.log('PASS rest and protected measures survive, all guitar editor figures share the same playable engine');
}
