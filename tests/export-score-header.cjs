const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createDomainLoader}=require('./load-domain.cjs');
const root=path.resolve(__dirname,'..');
class TestZip{
  constructor(){this.files={};}
  file(name,content){this.files[name]=content;return this;}
  async generateAsync(){return {files:this.files};}
}
const {DOMParser}=require('@xmldom/xmldom');
const load=createDomainLoader({imports:{jszip:{default:TestZip}},globals:{DOMParser}});
const music=load('src/music.ts');
const io=load('src/io.ts',{'./tempoExpressions':load('src/tempoExpressions.ts'),'./music':music});
(async()=>{
  const p=music.blankProject({title:'Vals & <Tango>',bpm:108,beats:3,measures:4});
  const score=music.generate(p);
  const xml=io.exportMusicXml(p,score);
  assert.match(xml,/<work-title>Vals &amp; &lt;Tango&gt;<\/work-title>/);
  assert.match(xml,/<movement-title>Vals &amp; &lt;Tango&gt;<\/movement-title>/);
  assert.match(xml,/<credit page="1"><credit-type>title<\/credit-type><credit-words[^>]*>Vals &amp; &lt;Tango&gt;<\/credit-words><\/credit>/);
  assert.equal((xml.match(/<credit-type>title<\/credit-type>/g)||[]).length,1);
  assert.match(xml,/<per-minute>108<\/per-minute>/);
  assert.match(xml,/<sound tempo="108"\/>/);
  assert.deepEqual(Array.from(io.validateMusicXmlDurations(xml,3,music.projectInstruments(p).length)),[]);
  const mxl=await io.exportCompressedMusicXml(p,score);
  assert.equal(mxl.files['score.musicxml'],xml);
  assert.match(mxl.files['META-INF/container.xml'],/score\.musicxml/);
  const mscz=await io.exportMuseScoreMscz(p,score);
  const mscx=mscz.files['score.mscx'];
  assert.match(mscx,/<metaTag name="workTitle">Vals &amp; &lt;Tango&gt;<\/metaTag>/);
  assert.match(mscx,/<VBox><height>10<\/height><Text><style>Title<\/style><text>Vals &amp; &lt;Tango&gt;<\/text><\/Text><\/VBox>/);
  assert.equal((mscx.match(/<VBox>/g)||[]).length,1);
  assert.match(mscx,/<Tempo><tempo>1\.8<\/tempo><followText>1<\/followText><text><sym>metNoteQuarterUp<\/sym> = 108<\/text><\/Tempo>/);
  assert.equal((mscx.match(/<Tempo>/g)||[]).length,1);
  const part=await io.exportMuseScoreMscz(p,score,'Violin I');
  assert.equal((part.files['score.mscx'].match(/<VBox>/g)||[]).length,1);
  assert.equal((part.files['score.mscx'].match(/<Tempo>/g)||[]).length,1);
  const abc=io.exportAbc(p,score,'lead');
  assert.equal(abc.split('\n').find(line=>line.startsWith('T:')),'T:Vals & <Tango>');
  assert.match(abc,/\nT:Lead Sheet\n/);
  assert.match(abc,/\nQ:1\/4=108\n/);
  const partAbc=io.exportAbc(p,score,'Violin I');
  assert.equal(partAbc.split('\n').find(line=>line.startsWith('T:')),'T:Vals & <Tango>');
  assert.match(partAbc,/\nQ:1\/4=108\n/);
  const bundle=await io.exportMobileSheetsBundle(p,score);
  assert.match(bundle.files['00-lead-sheet.abc'],/\nQ:1\/4=108\n/);
  assert.match(bundle.files['README.txt'],/Song: Vals & <Tango>\nTempo: 108 quarter notes per minute/);
  const untitled=music.blankProject({title:'',bpm:92,beats:4,measures:2});
  assert.match(io.exportMusicXml(untitled,music.generate(untitled)),/<work-title>Untitled Tango<\/work-title>/);
  const bass='Contrabass';
  const low=music.blankProject({title:'Low bass',bpm:108,beats:4,measures:2});
  low.instruments=[bass,'Piano'];
  const notes=[{pitch:28,start:0,duration:1},{pitch:31,start:3,duration:2},{pitch:55,start:6,duration:1}];
  const bassScore={[bass]:notes,Piano:[{pitch:40,start:0,duration:1}]};
  const {parseMusicXmlDetailed}=load('src/musicXmlImport.ts');
  const {readScoreEntryNotation,scoreStaffSteps,scoreEntryPitch}=load('src/scoreEntry.ts');
  const bassPreview=io.exportMusicXml(low,bassScore,{onlyInstrument:bass,engravingPreview:true});
  assert.match(bassPreview,/<clef><sign>F<\/sign><line>4<\/line><clef-octave-change>-1<\/clef-octave-change><\/clef>/);
  assert.doesNotMatch(bassPreview,/<transpose>/,'the preview octave clef already shifts the display');
  assert.match(bassPreview,/<pitch><step>E<\/step><octave>1<\/octave><\/pitch>/);
  const combinedPreview=io.exportMusicXml(low,bassScore,{engravingPreview:true});
  assert.equal((combinedPreview.match(/<clef-octave-change>/g)||[]).length,1,'piano bass clef remains unchanged');
  const parsedPreview=readScoreEntryNotation(new DOMParser().parseFromString(bassPreview,'application/xml'));
  assert.equal(scoreStaffSteps(parsedPreview[0],1,'E',1,0),-2,'the low E sits on the first ledger line below the staff');
  assert.equal(scoreEntryPitch(parsedPreview[0],1,-2,0,0),28,'a click at the octave-clef E enters sounding E1');
  assert.equal(scoreEntryPitch(parsedPreview[1],1,-2,0,0),28,'the clef remains active across measures');
  const exportedBass=io.exportMusicXml(low,bassScore,{onlyInstrument:bass});
  assert.match(exportedBass,/<pitch><step>E<\/step><octave>2<\/octave><\/pitch>/);
  assert.match(exportedBass,/<octave-change>-1<\/octave-change>/);
  assert.doesNotMatch(exportedBass,/<clef-octave-change>/,'MusicXML uses the normal written transposition, not both octave mechanisms');
  const imported=parseMusicXmlDetailed(exportedBass).parts[0].notes;
  assert.deepEqual(imported.map(n=>[n.pitch,n.start,n.duration,Boolean(n.xmlTieContinuation)]),
    [[28,0,1,false],[31,3,1,false],[31,4,1,true],[55,6,1,false]],'MusicXML round trip keeps concert pitches and the cross-bar tie');
  const nativeBass=(await io.exportMuseScoreMscz(low,bassScore,bass)).files['score.mscx'];
  assert.match(nativeBass,/<concertClefType>F8vb<\/concertClefType><transposingClefType>F8vb<\/transposingClefType>/);
  assert.match(nativeBass,/<pitch>28<\/pitch>/,'native MuseScore stores the concert MIDI pitch');
  console.log('PASS score title and BPM in visible MusicXML, MXL, native MSCZ, part MSCZ, ABC and MobileSheets bundle');
})().catch(error=>{console.error(error);process.exitCode=1;});
