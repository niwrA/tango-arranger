const assert=require('node:assert/strict'),{DOMParser}=require('@xmldom/xmldom');
const load=require('./load-domain.cjs').createDomainLoader({globals:{DOMParser}});
const {blankProject,partStaffForNote,authoredPianoFinger}=load('src/music.ts');
const {readScoreImport}=load('src/scoreImport.ts');
const {parseMusicXmlDetailed}=load('src/musicXmlImport.ts');
const {createMergePlan,previewMerge}=load('src/musicXmlMerge.ts');
const {exportMusicXml,validateMusicXmlDurations,exportProjectZip,loadProject,exportMuseScoreMscz}=load('src/io.ts');
const JSZip=require('jszip');

const fingering=(n,attrs='')=>`<fingering${attrs}>${n}</fingering>`;
const sourceNote=({step,octave,staff,marks='',chord=false,duration=1,tie=''})=>`<note>${chord?'<chord/>':''}<pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration>${tie}${staff?`<staff>${staff}</staff>`:''}${marks?`<notations><technical>${marks}</technical></notations>`:''}</note>`;
const prepare=(name,notes,staves=1,meta='')=>`<score-partwise version="4.0"><work><work-title>Practice fingering fixture</work-title></work><part-list><score-part id="P1"><part-name>${name}</part-name>${meta}</score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>${staves}</staves></attributes>${notes}</measure></part></score-partwise>`;
const backup='<backup><duration>4</duration></backup>';
const rest='<note><rest/><duration>2</duration></note>';
const source=prepare('Piano',[
 sourceNote({step:'A',octave:3,staff:1,marks:fingering(1)}),
 sourceNote({step:'C',octave:4,staff:1,chord:true,marks:fingering(4,' alternate="yes"')+fingering(3)}),
 sourceNote({step:'E',octave:4,staff:1,chord:true,marks:fingering(5)}),
 sourceNote({step:'F',octave:4,staff:1,marks:fingering(1,' substitution="yes"')+fingering(6)+fingering('T')}),
 rest,backup,
 sourceNote({step:'G',octave:4,staff:2,marks:fingering(4)}),
 sourceNote({step:'C',octave:3,staff:2,marks:fingering(2)}),
 rest
].join(''),2);
const exact=notes=>notes.map(n=>[n.pitch,n.start,n.pianoFinger,n.xmlStaff]).sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
const expected=[[57,0,1,1],[60,0,3,1],[64,0,5,1],[67,0,4,2],[48,1,2,2],[65,1,undefined,1]];
(async()=>{
 const parsed=(await readScoreImport({name:'authored-piano.musicxml',text:async()=>source})).parsed;
 assert.deepEqual(exact(parsed.parts[0].notes),expected);
 assert.ok(parsed.parts[0].notes.every(n=>n.finger===undefined));
 const imported=blankProject({measures:1,beats:4});imported.instruments=['Piano'];
 const plan=createMergePlan(imported,parsed,'Piano',0,'fit','authored-piano.musicxml');
 plan.rows[0].notes='theirs';
 const merge=previewMerge(imported,parsed,plan).proposed;
 assert.deepEqual(exact(merge.generatedScore.Piano),expected);
 assert.deepEqual(exact(merge.importedScore.Piano),expected);
 const piano=merge.generatedScore.Piano;
 const first=piano.find(n=>n.pitch===57),crossover=piano.find(n=>n.pitch===67);
 assert.equal(partStaffForNote(first,'Piano'),1,'authored upper note can lie below the split');
 assert.equal(partStaffForNote(crossover,'Piano'),2,'authored lower note can lie above the split');
 assert.equal(partStaffForNote({...first,staffOverride:2},'Piano'),2,'manual override is first');
 assert.equal(partStaffForNote({pitch:59,start:0,duration:1},'Piano'),2,'unmarked generated notes still use split');
 assert.equal(partStaffForNote({pitch:59,start:0,duration:1,xmlStaff:1},'Piano'),2,'legacy parser-default staff does not overwrite split');
 assert.equal(first.staffOverride,1);
 assert.equal(crossover.staffOverride,2);
 assert.equal(authoredPianoFinger({pianoFinger:'5'}),undefined,'untyped project JSON does not pass through as authored digits');
 const project={...merge,instrumentNames:{Piano:'Tango solo'},transposeSemitones:2};
 const roundTrip=exportMusicXml(project,{Piano:piano});
 assert.match(roundTrip,/<midi-program>1<\/midi-program>/);
 assert.deepEqual(validateMusicXmlDurations(roundTrip,4,1),[]);
 assert.deepEqual(exact(parseMusicXmlDetailed(roundTrip).parts[0].notes),expected.map(([pitch,...note])=>[pitch+2,...note]));
 const archive=await exportProjectZip(project);
 const restored=await loadProject({arrayBuffer:()=>archive.arrayBuffer()});
 assert.deepEqual(exact(restored.generatedScore.Piano),expected);
 assert.deepEqual(exact(restored.importedScore.Piano),expected);
 assert.equal(restored.importedScore.Piano.find(n=>n.pitch===67).staffOverride,2);
 const raw=new TextEncoder().encode(JSON.stringify(project));
 assert.deepEqual(exact((await loadProject({arrayBuffer:async()=>raw.buffer})).generatedScore.Piano),expected);
 const native=await exportMuseScoreMscz(project,{Piano:piano});
 const mscz=await JSZip.loadAsync(await native.arrayBuffer());
 const mscx=await mscz.file('score.mscx').async('string');
 assert.equal((mscx.match(/<Fingering>/g)||[]).length,5);
 assert.match(mscx,/<Staff id="1">(?:(?!<\/Staff>)[\s\S])*<Fingering><text>5<\/text><\/Fingering><pitch>66<\/pitch>/);
 assert.match(mscx,/<Staff id="2">(?:(?!<\/Staff>)[\s\S])*<Fingering><text>4<\/text><\/Fingering><pitch>69<\/pitch>/);
 const sole=sourceNote({step:'A',octave:3,staff:1,marks:fingering(5)});
 const unnamed=parseMusicXmlDetailed(prepare('Solo',sole,1,'<score-instrument id="piano"><instrument-name>Pianoforte</instrument-name></score-instrument>')).parts[0].notes[0];
 assert.equal(unnamed.pianoFinger,5);
 assert.equal(unnamed.xmlStaff,undefined);
 assert.equal(partStaffForNote(unnamed,'Piano'),2);
 const bowed=parseMusicXmlDetailed(prepare('Contrabass',
  sourceNote({step:'A',octave:2,marks:fingering('T')+'<down-bow/>'})+
  sourceNote({step:'B',octave:2,marks:fingering(0)})+
  sourceNote({step:'C',octave:3,marks:fingering(5)}))).parts[0].notes;
 assert.deepEqual(bowed.map(n=>[n.finger,n.pianoFinger,n.bowDirection]),[['T',undefined,'down'],['0',undefined,undefined],[undefined,undefined,undefined]]);
 const tied=exportMusicXml(project,{Piano:[
  {pitch:70,start:0,duration:3.5,pianoFinger:5,xmlStaff:1},
  {pitch:70,start:3.5,duration:.5,pianoFinger:2,xmlStaff:1,xmlTieContinuation:true},
 ]});
 assert.deepEqual(parseMusicXmlDetailed(tied).parts[0].notes.filter(n=>n.pianoFinger).map(n=>[n.start,n.pianoFinger]),[[0,5],[3.5,2]],'only explicitly marked attacks and tie segments show digits');
 console.log('PASS authored Piano digits, crossovers, fit review, project persistence, MusicXML and native export; legacy bowed fingering unchanged');
})().catch(error=>{console.error(error);process.exitCode=1;});
if(process.env.PIANO_FINGERING_BROWSER_FIXTURE)
 require('node:fs').writeFileSync(process.env.PIANO_FINGERING_BROWSER_FIXTURE,source);
