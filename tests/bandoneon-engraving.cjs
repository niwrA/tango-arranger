const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader({globals:{DOMParser:require('@xmldom/xmldom').DOMParser}});
const {parseMusicXmlDetailed}=load('src/musicXmlImport.ts');
const {blankProject}=load('src/music.ts');
const {exportMusicXml,exportCompressedMusicXml,exportMuseScoreMscz,validateMusicXmlDurations}=load('src/io.ts');
const JSZip=require('jszip');
const inst='Bandoneon I';
const project=blankProject({title:'Bellows engraving fixture',measures:2,beats:4,bpm:100});
project.instruments=[inst,'Piano'];
project.bandoneonGrandStaff={[inst]:true};
project.customBandoneonLayouts=[{schemaVersion:1,id:'test-rhe',name:'Test bisonoric layout',source:'Synthetic fixture',buttons:[
 {id:'L1',hand:'left',x:0,y:0,pull:36,push:37},
 {id:'R1',hand:'right',x:0,y:0,pull:72,push:73},
]}];
project.customBandoneonParts={[inst]:'test-rhe'};
project.transposeSemitones=2;
const note=(pitch,start,duration=1,extra={})=>({pitch,start,duration,velocity:80,gate:1,...extra});
const score={
 [inst]:[note(34,0),note(70,0),note(35,1.5),note(71,1.5),note(35,4,1)],
 Piano:[note(58,0),note(62,1.5)],
};
const snapshot=JSON.stringify({project,score});
const xml=exportMusicXml(project,score);
assert.match(xml,/<words>\[Pull\]<\/words><\/direction-type><staff>1<\/staff>/);
assert.match(xml,/<words>\[Push\]<\/words><\/direction-type><offset>720<\/offset><staff>1<\/staff>/);
assert.equal((xml.match(/\[(?:Push|Pull)\]/g)||[]).length,2,'one marker per change, never per note or staff');
assert.doesNotMatch(xml,/tango-bellows:/,'inferences are only printable words, not permanent note attributes');
assert.deepEqual(validateMusicXmlDurations(xml,4,2),[]);
assert.equal(JSON.stringify({project,score}),snapshot);
assert.doesNotMatch(exportMusicXml(project,score,{onlyInstrument:'Piano'}),/\[(?:Push|Pull)\]/);
const explicit={[inst]:[note(34,0,1,{bellowsDirection:'pull',bandoneonButtonId:'L1',bellowsPressure:1.35,bellowsShake:8,bellowsAttack:'arrastre'}),note(35,1.5)]};
const authored=exportMusicXml(project,explicit,{onlyInstrument:inst});
assert.match(authored,/<words>Pull \(open\) · Button L1<\/words>/);
assert.match(authored,/<other-technical print-object="no">tango-bellows:pull<\/other-technical>/);
assert.match(authored,/<other-technical print-object="no">tango-button:L1<\/other-technical>/);
assert.doesNotMatch(authored,/\[Pull\]/,'identical explicit directions do not get a redundant automatic label');
assert.match(authored,/\[Push\]/);
const reimported=parseMusicXmlDetailed(authored).parts[0].notes;
assert.deepEqual(reimported.map(n=>[n.bellowsDirection,n.bandoneonButtonId,n.bellowsPressure,n.bellowsShake,n.bellowsAttack]),[['pull','L1',1.35,8,'arrastre'],[undefined,undefined,undefined,undefined,undefined]],'only authored metadata survives MusicXML reimport');
const withoutGuide=exportMusicXml(project,explicit,{onlyInstrument:inst,automaticBellows:false});
assert.match(withoutGuide,/Pull \(open\)/);
assert.doesNotMatch(withoutGuide,/\[Push\]/);
const clipped=exportMusicXml(project,score,{onlyInstrument:inst,bellowsFirstVisibleMeasure:2});
assert.match(clipped,/<measure implicit="no" number="2">.*?<words>\[Push\]<\/words><\/direction-type><staff>1<\/staff>/);
const impossible=exportMusicXml(project,{[inst]:[note(34,0),note(71,0)]},{onlyInstrument:inst});
assert.doesNotMatch(impossible,/\[(?:Push|Pull)\]/,'no direction assigned to an impossible chord');
const pickupProject={...project,bars:[{...project.bars[0],pickupBeats:2},project.bars[1]]};
const pickupXml=exportMusicXml(pickupProject,{[inst]:[note(34,2.5)]},{onlyInstrument:inst});
assert.match(pickupXml,/<measure implicit="yes" number="0">.*?<words>\[Pull\]<\/words><\/direction-type><offset>240<\/offset>/);
assert.deepEqual(validateMusicXmlDurations(pickupXml,4,1,2),[]);
console.log('PASS bellows guidance on concert pitches, shared staves, beat offsets, selected ranges and pickups');
(async()=>{
 const archive=await exportCompressedMusicXml(project,score);
 const mxl=await JSZip.loadAsync(await archive.arrayBuffer());
 assert.equal(await mxl.file('score.musicxml').async('string'),xml);
 const native=await exportMuseScoreMscz(project,score,inst);
 const mscz=await JSZip.loadAsync(await native.arrayBuffer());
 const mscx=await mscz.file('score.mscx').async('string');
 assert.match(mscx,/<tick>0<\/tick><StaffText><text>\[Pull\]<\/text><\/StaffText>/);
 assert.match(mscx,/<tick>720<\/tick><StaffText><text>\[Push\]<\/text><\/StaffText>/);
 assert.equal((mscx.match(/\[(?:Push|Pull)\]/g)||[]).length,2);
 const headers=[...mscx.matchAll(/<Clef><concertClefType>([FG])<\/concertClefType><transposingClefType>([FG])<\/transposingClefType><isHeader>1<\/isHeader><\/Clef><KeySig>/g)];
 assert.deepEqual(headers.map(m=>[m[1],m[2]]),[['G','G'],['F','F']],'MuseScore should give each staff a single clef before its signatures');
 const documentOf=async(project,score,only)=>{
  const zip=await JSZip.loadAsync(await (await exportMuseScoreMscz(project,score,only)).arrayBuffer());
  return new (require('@xmldom/xmldom').DOMParser)().parseFromString(await zip.file('score.mscx').async('string'),'application/xml');
 };
 const children=(el,tag)=>Array.from(el.childNodes).filter(n=>n.nodeName===tag);
 const inspect=(doc)=>{
  const root=doc.getElementsByTagName('Score')[0];
  const defs=children(root,'Part').flatMap(p=>children(p,'Staff')).map(st=>[st.getAttribute('id'),st.getElementsByTagName('defaultClef')[0]?.textContent]);
  const staffs=children(root,'Staff').map(st=>[st.getAttribute('id'),Array.from(st.getElementsByTagName('concertClefType')).map(c=>c.textContent),Array.from(st.getElementsByTagName('pitch')).map(p=>Number(p.textContent))]);
  return {defs,staffs};
 };
 // Import may carry a second staff without an explicit grand-staff flag.
 // Empty first bars still have a header, and the staff IDs of following
 // instruments must not shift incorrectly.
 const imported={...project,bandoneonGrandStaff:undefined};
 const importedScore={[inst]:[note(34,4,1,{xmlStaff:2}),note(70,4,1,{xmlStaff:1})],Piano:[note(58,4),note(62,4)]};
 const source=JSON.stringify({imported,importedScore});
 const part=inspect(await documentOf(imported,importedScore,inst));
 assert.deepEqual(part.defs,[['1','G'],['2','F']]);
 assert.deepEqual(part.staffs,[['1',['G'],[72]],['2',['F'],[36]]]);
 assert.match(exportMusicXml(imported,importedScore,{onlyInstrument:inst}),/<staves>2<\/staves><clef number="1"><sign>G<\/sign><line>2<\/line><\/clef><clef number="2"><sign>F<\/sign>/);
 const ensemble=inspect(await documentOf(imported,importedScore));
 assert.deepEqual(ensemble.defs,[['1','G'],['2','F'],['3','G'],['4','F']]);
 assert.deepEqual(ensemble.staffs.map(s=>s.slice(0,2)),[['1',['G']],['2',['F']],['3',['G']],['4',['F']]]);
 const single=inspect(await documentOf(imported,{[inst]:[note(34,4)]},inst));
 assert.deepEqual(single.defs,[['1','G']]);
 assert.deepEqual(single.staffs,[['1',['G'],[36]]]);
 assert.equal(JSON.stringify({imported,importedScore}),source);
 console.log('PASS native staff defaults and headers agree on explicit and inferred grand staves, single staff, ensemble, empty opening and transposition');
 console.log('PASS compressed MusicXML and native MSCZ include bracketed bellows advice');
})().catch(error=>{console.error(error);process.exitCode=1;});
if(process.env.BELLOWS_BROWSER_FIXTURE){
 require('node:fs').writeFileSync(process.env.BELLOWS_BROWSER_FIXTURE,JSON.stringify({...project,generatedScore:score}));
}

{
 const curve=[{at:0,pressure:.5},{at:3/7,pressure:.75},{at:1,pressure:1.25}];
 const input={...note(34,3.25,1.75,{bellowsPressure:.5,bellowsPressureCurve:curve})};
 const xml=exportMusicXml(project,{[inst]:[input]},{onlyInstrument:inst});
 assert.match(xml,/<other-technical print-object="no">tango-bellows-pressure-curve:/);
 const parsed=parseMusicXmlDetailed(xml).parts[0].notes;
 const {tiedPlaybackNotes,playbackNotesInRange}=load('src/arrangementPlayback.ts');
 const reunited=tiedPlaybackNotes(parsed,inst);
 assert.equal(reunited.length,1);
 assert.equal(reunited[0].duration,1.75);
 const rejoinedCurve=reunited[0].bellowsPressureCurve;
 assert.equal(rejoinedCurve[0].pressure,.5);
 assert.equal(rejoinedCurve.at(-1).pressure,1.25);
 assert.ok(rejoinedCurve.some(n=>Math.abs(n.at-3/7)<1e-5&&Math.abs(n.pressure-.75)<1e-5));
 const clipped=playbackNotesInRange([input],4,4.5,0,false,inst)[0];
 assert.equal(clipped.bellowsPressure,.75);
 assert.deepEqual(clipped.bellowsPressureCurve,[{at:0,pressure:.75},{at:1,pressure:1}]);
 const invalid=xml.replaceAll(/tango-bellows-pressure-curve:[^<]+/g,'tango-bellows-pressure-curve:0,0;1,99');
 assert.ok(parseMusicXmlDetailed(invalid).parts[0].notes.every(n=>n.bellowsPressureCurve===undefined));
 console.log('PASS bounded pressure curve survives hidden MusicXML tie pieces and playback window clipping');
}
