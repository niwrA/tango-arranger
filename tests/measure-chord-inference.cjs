const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader();
const {fillBlankMeasureChords,fillChordsBeforeGenerate,chordSuggestionSummary}=load('src/measureChordInference.ts');
const {blankProject}=load('src/music.ts');
const {regenerateActiveArrangement}=load('src/editions.ts');
const song=(beats=4)=>blankProject({beats,measures:6});
const note=(pitch,start,duration,source)=>({pitch,start,duration,...(source?{source}:{})});
const chord=(pitches,start=0,duration=1,source)=>pitches.map(p=>note(p,start,duration,source));
const symbols=p=>p.bars.map(b=>b.chord);

{
 const p=song(), original=structuredClone(p);
 p.bars[1].chord='G7,Cm';original.bars[1].chord='G7,Cm';
 const evidence=[...chord([48,60,64,67],4,1),...chord([50,57,60,65],8.2,1),
  // A tiny passing pitch doesn't turn Dm7 into a different chord.
  note(63,8.9,.06),...chord([60,67],12,1),...chord([61,65,68],20,1)];
 const r=fillBlankMeasureChords(p,evidence,[1,2,3,4]);
 assert.deepEqual(symbols(r.project),['','G7,Cm','Dm7','','','']);
 assert.deepEqual(r.suggestions,[{measure:2,chord:'Dm7'}]);
 assert.deepEqual(p,original);
 assert.equal(chordSuggestionSummary(r.suggestions),'m.3: Dm7');
 assert.equal(fillBlankMeasureChords(r.project,chord([48,52,55],8,2),[2]).project,r.project);
}
{
 const p=song(3);
 const notes=[note(60,0,.75),note(64,.8,.75),note(67,1.6,.75),
  ...chord([55,59,62,65],3.1,1.8),...chord([48,52,55],6,1.5),
  ...chord([43,47,50,53],8,1),...chord([62,65,69],11.7,1.1)];
 const r=fillBlankMeasureChords(p,notes);
 assert.deepEqual(symbols(r.project),['C','G7','','Dm','Dm','']);
}
{
 const p=song();
 const chromatic=Array.from({length:8},(_,i)=>note(60+i,i*.5,.4));
 const r=fillBlankMeasureChords(p,[...chromatic,...chord([60,64,68],4,2),...chord([48,52,55,59],8,2)]);
 assert.deepEqual(symbols(r.project),['','','Cmaj7','','','']);
}
{
 const p=song();
 p.transposeSemitones=2;
 p.bars[0].melody=[note(60,0,1),note(64,1,1),note(67,2,1)];
 p.bars[3].chord='Am';
 p.protectedBars={'Piano:1':true,'Piano:5':true};
 p.importedScore={Piano:chord([43,47,50,53],4,2,'manual')};
 p.generatedScore={Piano:[...chord([48,52,55],8,3,'generated'),...chord([50,53,57],20,2,'imported')]};
 const r=fillChordsBeforeGenerate(p);
 assert.deepEqual(symbols(r.project),['C','G7','','Am','','']);
 const result=regenerateActiveArrangement(r.project);
 assert.deepEqual(symbols(result),symbols(r.project));
 assert.deepEqual(result.generatedScore.Piano.filter(n=>n.start>=4&&n.start<8),p.importedScore.Piano);
 assert.equal(p.bars[0].chord,'');
}
console.log('PASS chord autofill: written-key takes, arpeggios, seventh chords, empty/sparse/ambiguous measures, rests, protected parts and existing chords');
