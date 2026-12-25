const assert=require('node:assert/strict');
const {DOMParser}=require('@xmldom/xmldom');
const load=require('./load-domain.cjs').createDomainLoader({globals:{DOMParser}});
const {blankProject}=load('src/music.ts');
const {readScoreImport}=load('src/scoreImport.ts');
const {parseMusicXmlDetailed}=load('src/musicXmlImport.ts');
const {readScoreEntryNotation,scoreEntryPitch,scoreStaffSteps,scoreEntryTransposition}=load('src/scoreEntry.ts');
const {tiedPlaybackNotes}=load('src/arrangementPlayback.ts');
const {exportMusicXml,exportCompressedMusicXml,exportMuseScoreMscz,validateMusicXmlDurations,exportProjectZip,loadProject}=load('src/io.ts');
const JSZip=require('jszip');

const inst='Guitar I';
const base=blankProject({title:'Guitar notation fixture',sections:1,measuresPerSection:2,beats:4,bpm:92});
base.instruments=[inst];base.bars[0].chord='E';base.bars[1].chord='E';
base.instrumentNames={[inst]:'Nylon solo'};
const n=(pitch,start,duration,stringMidi,props={})=>({pitch,start,duration,stringMidi,velocity:80,gate:1,xmlVoice:'1',...props});
const notes=[
 n(40,0,2,40,{finger:'0',guitarRightFinger:'p',xmlVoice:'2'}),
 n(47,0,1,45,{finger:'2',guitarStroke:'down'}),
 n(52,0,1,50,{finger:'3'}),
 n(56,0,1,55,{finger:'1',guitarRightFinger:'i'}),
 n(59,0,1,59,{finger:'0',guitarRightFinger:'m'}),
 n(64,0,1,64,{finger:'0',guitarRightFinger:'a'}),
 n(57,1.5,.5,55,{finger:'1',guitarTechnique:'hammer-on'}),
 n(59,3,1,59,{finger:'0',guitarTechnique:'let-ring'}),
 n(59,4,1,59,{finger:'0',xmlTieContinuation:true}),
 n(59,6,.5,40,{guitarTechnique:'natural-harmonic',guitarFret:7,guitarRightFinger:'i'}),
];
const score={[inst]:notes};
const xml=exportMusicXml(base,score);
assert.deepEqual(validateMusicXmlDurations(xml,4,1),[]);
assert.match(xml,/<transpose><diatonic>0<\/diatonic><chromatic>0<\/chromatic><octave-change>-1<\/octave-change><\/transpose>/);
assert.match(xml,/<voice>2<\/voice>/);assert.match(xml,/<backup><duration>1920<\/duration><\/backup>/);
assert.match(xml,/<pitch><step>E<\/step><octave>3<\/octave><\/pitch><duration>960<\/duration><voice>2<\/voice>/,'open E2 sounds one octave below its treble notation');
assert.match(xml,/<frame unplayed="x"><frame-strings>6<\/frame-strings>/);
assert.match(xml,/<frame-note><string>6<\/string><fret>0<\/fret><\/frame-note>/);
assert.match(xml,/<pluck>p<\/pluck>/);assert.match(xml,/<harmonic><natural\/><\/harmonic>/);
assert.match(xml,/<string>6<\/string><fret>7<\/fret>/,'natural harmonics use actual touch fret');
assert.match(xml,/<other-technical print-object="no">hammer-on<\/other-technical>/);
assert.match(xml,/<words font-size="9">hammer-on<\/words>/);
assert.doesNotMatch(xml,/<sign>TAB/);
const simplify=n=>[n.pitch,n.start,n.duration,n.xmlVoice,n.stringMidi,n.finger,n.guitarRightFinger,n.guitarStroke,n.guitarTechnique,n.guitarFret,!!n.xmlTieContinuation];
const byStart=(a,b)=>a[1]-b[1]||a[0]-b[0];
const expected=notes.map(simplify).sort(byStart);
const imported=parseMusicXmlDetailed(xml);
assert.equal(imported.parts[0].instrumentHint,'Guitar');
assert.deepEqual(imported.warnings,[]);
assert.deepEqual(imported.parts[0].notes.map(simplify).sort(byStart),expected);
assert.deepEqual(tiedPlaybackNotes(imported.parts[0].notes).filter(n=>n.pitch===59).map(n=>[n.start,n.duration]),[[0,1],[3,2],[6,.5]]);
const tab=exportMusicXml(base,score,{guitarTab:true});
assert.match(tab,/<staves>2<\/staves><part-symbol>none<\/part-symbol>/);
assert.match(tab,/<clef number="2"><sign>TAB<\/sign>/);
assert.equal((tab.match(/<staff-tuning line=/g)||[]).length,6);
assert.match(tab,/<staff-type>alternate<\/staff-type>/);
assert.match(tab,/<transpose number="1">/);
assert.ok((tab.match(/<cue\/>/g)||[]).length>=notes.length,'alternate tablature contains silent full-size cue notes to avoid duplicate playback');
assert.match(tab,/<type size="full">/);
const harmonicTab='<note><cue/><pitch><step>B</step><octave>2</octave></pitch><duration>240</duration><voice>3</voice><type size="full">eighth</type><staff>2</staff><notations><technical><harmonic><natural/><touching-pitch/></harmonic><string>6</string><fret>7</fret></technical></notations></note>';
assert.ok(tab.includes(harmonicTab),'silent TAB uses the touched B2, not the sounding B3, to keep the low-E string and fret 7');
const olderHarmonicTab=harmonicTab.replace('<octave>2</octave>','<octave>3</octave>').replace('<harmonic><natural/><touching-pitch/></harmonic>','');
assert.deepEqual(parseMusicXmlDetailed(tab.replace(harmonicTab,olderHarmonicTab)).parts[0].notes.map(simplify).sort(byStart),expected,'existing exports with sounding-pitch alternate TAB still read correctly');
const removedGuitarFret=tab.replace('<harmonic><natural/></harmonic><pluck>i</pluck><string>6</string><fret>7</fret>','<harmonic><natural/></harmonic><pluck>i</pluck><string>6</string>')
 .replace('<staff-type>alternate</staff-type>','<staff-type>regular</staff-type>').replace('<touching-pitch/>','').replace('<transpose number="1">','<transpose>');
const recoveredTouch=parseMusicXmlDetailed(removedGuitarFret).parts[0].notes.find(n=>n.start===6);
assert.deepEqual([recoveredTouch.pitch,recoveredTouch.stringMidi,recoveredTouch.guitarFret],[59,40,7],'a silent harmonic cue restores its fret even if a reader drops the primary fret and touching-pitch role');
assert.deepEqual(validateMusicXmlDurations(tab,4,1),[]);
const tabNotes=parseMusicXmlDetailed(tab).parts[0].notes;
assert.deepEqual(tabNotes.map(simplify).sort(byStart),expected,'TAB is visual, not a second sounding arrangement in this app');
assert.equal(tabNotes.filter(n=>n.pitch===40&&n.start===0).length,1,'written E3 and mirrored string-6 open TAB represent ONE concert E2');
const unisonNotes=[n(64,0,1,64,{finger:'0'}),n(64,0,1,59,{finger:'1'})];
for(const guitarTab of [false,true]){
 const played=parseMusicXmlDetailed(exportMusicXml(base,{[inst]:unisonNotes},{guitarTab})).parts[0].notes;
 assert.deepEqual(played.map(n=>[n.pitch,n.stringMidi]).sort((a,b)=>a[1]-b[1]),[[64,59],[64,64]],'a real two-string E4 unison is not a mirrored duplicate');
}
const overlap={[inst]:[n(52,0,2,40),n(53,1,1,40)]};
assert.throws(()=>exportMusicXml(base,overlap,{guitarTab:true}),/overlapping notes/i);
assert.doesNotThrow(()=>exportMusicXml(base,overlap),'unplayable TAB never hides regular score export');
const inferred=exportMusicXml(base,{[inst]:[{pitch:64,start:0,duration:1}]},{guitarTab:true});
assert.match(inferred,/<string>1<\/string><fret>0<\/fret>/);
const transposed=exportMusicXml({...base,transposeSemitones:2},score);
const transposedBass=parseMusicXmlDetailed(transposed).parts[0].notes.find(n=>n.start===0&&n.xmlVoice==='2');
assert.equal(transposedBass.pitch,42);
assert.equal(transposedBass.finger,undefined,'transposition must not print open-string finger 0 on a fretted note');
assert.match(transposed,/<string>6<\/string><fret>2<\/fret>/,'regular frets are re-derived from concert pitch, not stale');
const written=readScoreEntryNotation(new DOMParser().parseFromString(xml,'application/xml'));
assert.equal(scoreEntryTransposition(written[0],1),-12);
assert.equal(scoreEntryTransposition(written[1],1),-12);
const steps=scoreStaffSteps(written[0],1,'E',3,0);
assert.equal(scoreEntryPitch(written[0],1,steps,0,0),40,'click-edit uses concert pitch from written guitar octave');
const invalid=xml.replace('<string>6</string><fret>0</fret></technical>','<string>6</string><fret>2</fret></technical>');
const bad=parseMusicXmlDetailed(invalid);
assert.ok(bad.warnings.some(w=>w.includes('does not match the sounding pitch')));
assert.equal(bad.parts[0].notes.find(n=>n.pitch===40).stringMidi,undefined);
assert.equal(bad.parts[0].notes.find(n=>n.pitch===40).pitch,40);
const unknownChordFrame=xml.replace('<frame-note><string>6</string><fret>0</fret></frame-note>','<frame-note><string>6</string><fret>1</fret></frame-note>');
assert.ok(parseMusicXmlDetailed(unknownChordFrame).warnings.some(w=>w.includes('chord frames')));
const unmarkedTab=tab.replace('<staff-type>alternate</staff-type>','<staff-type>regular</staff-type>').replaceAll('<cue/>','');
const unmarked=parseMusicXmlDetailed(unmarkedTab);
assert.deepEqual(unmarked.parts[0].notes.map(simplify).sort(byStart),expected,'unmarked TAB identical throughout the part is still a mirror');
assert.ok(unmarked.warnings.some(w=>w.includes('visual copy')));
const independentTab=unmarkedTab.replace('<pitch><step>E</step><octave>2</octave></pitch>','<pitch><step>F</step><octave>2</octave></pitch>');
const independent=parseMusicXmlDetailed(independentTab);
assert.equal(independent.parts[0].notes.length,notes.length*2,'a different unmarked TAB staff is not silently discarded');
const primaryLacksString=tab.replace('<string>6</string><fret>0</fret>','');
const enriched=parseMusicXmlDetailed(primaryLacksString).parts[0].notes;
assert.equal(enriched.find(n=>n.pitch===40&&n.start===0).stringMidi,40,'use an unambiguous position from its mirrored TAB note');


const barreProject={...base,bars:base.bars.map((bar,index)=>index===0?{...bar,chord:'F'}:bar)};
const barreNotes=[
 n(41,0,1,40,{finger:'1',guitarBarre:'start'}),n(48,0,1,45,{finger:'3'}),n(53,0,1,50,{finger:'4'}),
 n(57,0,1,55,{finger:'2'}),n(60,0,1,59,{finger:'1'}),n(65,0,1,64,{finger:'1',guitarBarre:'stop'}),
];
const barreScore={[inst]:barreNotes};
const barreXml=exportMusicXml(barreProject,barreScore);
assert.match(barreXml,/<frame-note><string>6<\/string><fret>1<\/fret><fingering>1<\/fingering><barre type="start"\/><\/frame-note>/);
assert.match(barreXml,/<frame-note><string>1<\/string><fret>1<\/fret><fingering>1<\/fingering><barre type="stop"\/><\/frame-note>/);
const frameOnlyBarre=barreXml.replace(/<other-technical print-object="no">(?:barre|end barre)<\/other-technical>/g,'');
assert.deepEqual(parseMusicXmlDetailed(frameOnlyBarre).parts[0].notes.filter(n=>n.guitarBarre).map(n=>[n.stringMidi,n.guitarBarre]),[[40,'start'],[64,'stop']]);

const fixture=process.env.GUITAR_NOTATION_BROWSER_FIXTURE;
if(fixture)require('node:fs').writeFileSync(fixture,xml);
(async()=>{
 const read=(await readScoreImport({name:'guitar-notation.musicxml',text:async()=>xml})).parsed;
 assert.deepEqual(read.parts[0].notes.map(simplify).sort(byStart),expected);
 const zipped=await exportProjectZip({...base,generatedScore:score,importedScore:score});
 const restored=await loadProject({arrayBuffer:()=>zipped.arrayBuffer()});
 assert.deepEqual(restored.generatedScore[inst].map(simplify).sort(byStart),expected);
 const packed=await exportCompressedMusicXml(base,score,{guitarTab:true});
 const mxl=await JSZip.loadAsync(await packed.arrayBuffer());
 assert.equal(await mxl.file('score.musicxml').async('string'),tab);
 const nativePacked=await exportMuseScoreMscz(base,score,inst);
 const native=await JSZip.loadAsync(await nativePacked.arrayBuffer());
 const mscx=await native.file('score.mscx').async('string');
 assert.match(mscx,/<concertClefType>G8vb<\/concertClefType>/);
 assert.match(mscx,/<StringData><frets>19<\/frets><string>40<\/string>/);
 assert.match(mscx,/<Fingering><style>LH Guitar Fingering<\/style><text>0<\/text><\/Fingering><Fingering><style>RH Guitar Fingering<\/style><text>p<\/text><\/Fingering><pitch>40<\/pitch><tpc>\d+<\/tpc><fret>0<\/fret><string>5<\/string>/);
 assert.match(mscx,/<Spanner type="Tie"><Tie\/><next><location><fractions>1\/4<\/fractions><\/location><\/next>/);
 assert.match(mscx,/<Spanner type="Tie"><prev><location><fractions>-1\/4<\/fractions><\/location><\/prev>/);
 assert.match(mscx,/<text>natural harmonic<\/text>/);
 assert.match(mscx,/<FretDiagram><strings>6<\/strings><frets>4<\/frets>/);
 const measures=Array.from(new DOMParser().parseFromString(mscx,'application/xml').getElementsByTagName('Measure'));
 assert.deepEqual(measures.map(m=>m.getElementsByTagName('voice').length),[2,1],'genuine bass voice retained where it plays, no empty voice in the next measure');
 const barreNative=await exportMuseScoreMscz(barreProject,barreScore,inst);
 const barreMscx=await (await JSZip.loadAsync(await barreNative.arrayBuffer())).file('score.mscx').async('string');
 assert.match(barreMscx,/<barre start="0" end="5">1<\/barre>/);
 const strictNative={ [inst]:Array.from({length:5},(_,i)=>n(48+i,0,1,undefined,{xmlVoice:String(i+1)})) };
 await assert.rejects(exportMuseScoreMscz(base,strictNative,inst),/four voices/);
 if(fixture){
  const fs=require('node:fs');fs.writeFileSync(fixture.replace(/\.musicxml$/,'-tab.musicxml'),tab);fs.writeFileSync(fixture.replace(/\.musicxml$/,'.mscz'),Buffer.from(await nativePacked.arrayBuffer()));
 }
 console.log('PASS guitar written/concert octave, standard and optional TAB/MXL, string/fret plus pima/techniques, frames, held voices and native markup');
})().catch(e=>{console.error(e);process.exitCode=1;});
