const assert=require('node:assert/strict');
const fs=require('node:fs');
const JSZip=require('jszip');
const {Midi}=require('@tonejs/midi');
const {DOMParser}=require('@xmldom/xmldom');
const {createDomainLoader}=require('./load-domain.cjs');
// The Node DOM adapter rejects malformed XML explicitly; real browsers expose parsererror.
class StrictDOMParser {
 parseFromString(text,mime){
  const issues=[];
  const doc=new DOMParser({errorHandler:{warning:m=>issues.push(m),error:m=>issues.push(m),fatalError:m=>issues.push(m)}}).parseFromString(text,mime);
  if(issues.length)return new DOMParser().parseFromString('<parsererror/>',mime);
  return doc;
 }
}
const {readScoreImport}=createDomainLoader({globals:{DOMParser:StrictDOMParser}})('src/scoreImport.ts');
const score='<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>Import fixture</work-title></work><part-list><score-part id="P1"><part-name>Test piano</part-name></score-part><score-part id="P2"><part-name>Test violin</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><staff>1</staff></note><backup><duration>4</duration></backup><note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><staff>2</staff></note></measure></part><part id="P2"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration></note></measure></part></score-partwise>';
const root=(name='scores/main.musicxml',media='application/vnd.recordare.musicxml+xml')=>'<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="'+name+'" media-type="'+media+'"/></rootfiles></container>';
async function archive({container=root(),name='scores/main.musicxml',content=score,compression='DEFLATE',extra=[]}={}){
 const z=new JSZip();
 if(container!==null)z.file('META-INF/container.xml',container);
 if(name!==null)z.file(name,content);
 for(const [path,data] of extra)z.file(path,data);
 return z.generateAsync({type:'uint8array',compression});
}
function file(name,bytes){return new File([bytes],name,{type:'application/octet-stream'});}
function mutate(bytes,fn){const copy=bytes.slice();fn(new DataView(copy.buffer));return copy;}
function directoryEntries(v){const result=[];for(let p=0;p+46<=v.byteLength;p++){if(v.getUint32(p,true)===0x02014b50)result.push(p);}return result;}
async function verifyScoreImportFormats(){
 const base=await readScoreImport(file('fixture.MUSICXML',score));
 assert.equal(base.format,'musicxml');assert.equal(base.parsed.parts.length,2);assert.equal(base.parsed.parts[0].staffCount,2);assert.equal(base.parsed.measureCount,1);
 assert.deepEqual(base.parsed.parts.map(p=>p.notes.map(n=>[n.pitch,n.start,n.duration])),[[[60,0,4],[48,0,4]],[[67,0,4]]]);
 for(const name of ['fixture.xml','fixture.MUSICXML'])assert.deepEqual(await readScoreImport(file(name,score)),base);
 for(const compression of ['STORE','DEFLATE']){
  const bytes=await archive({compression});
  assert.deepEqual(await readScoreImport(file('fixture.MXL',bytes)),base);
 }
 const nested='scores/épreuve.musicxml';
 assert.deepEqual(await readScoreImport(file('utf8.mxl',await archive({name:nested,container:root(nested)}))),base);
 const good=await archive();
 for(const opts of [{container:null},{container:'<container><rootfiles>'},{container:root('../main.musicxml')},{container:root('absent.musicxml')},{name:'../main.musicxml',container:root('main.musicxml')},{container:root('scores/main.musicxml','application/pdf')},{content:'<not-a-score/>'},{container:'<!DOCTYPE container [<!ENTITY x "unsafe">]>'+root()},{container:root('scores/main.musicxml'),extra:[['unsafe/../other.xml','x']]}]){
  await assert.rejects(()=>archive(opts).then(bytes=>readScoreImport(file('bad.mxl',bytes))));
 }
 await assert.rejects(()=>readScoreImport(file('bad.mxl',new Uint8Array([0,1,2]))),/Invalid compressed MusicXML/);
 await assert.rejects(()=>readScoreImport(file('bad.zip',good)),/Choose a MusicXML/);
 await assert.rejects(()=>readScoreImport(file('bad.xml','<foo/>')),/valid MusicXML/);
 await assert.rejects(()=>readScoreImport(file('bad.xml','<!DOCTYPE score-partwise [<!ENTITY x "a">]>'+score)),/custom XML entities/);
 // Corrupt central-directory CRC, claimed inflated length, and local entry bounds.
 for(const fn of [
  v=>{const p=directoryEntries(v).find(p=>v.getUint16(p+28,true)===22);if(p===undefined)throw Error('fixture missing container');v.setUint32(p+16,v.getUint32(p+16,true)^1,true);},
  v=>{const p=directoryEntries(v).find(p=>v.getUint16(p+28,true)===22);v.setUint32(p+24,1,true);},
  v=>{const p=directoryEntries(v)[0];v.setUint32(p+42,0xffffff00,true);},
 ])await assert.rejects(()=>readScoreImport(file('bad.mxl',mutate(good,fn))));
 const midi=new Midi(),track=midi.addTrack();track.addNote({midi:60,ticks:0,durationTicks:midi.header.ppq,velocity:.8});
 assert.equal((await readScoreImport(file('test.MIDI',midi.toArray()))).format,'midi');
 const app=fs.readFileSync('src/App.vue','utf8');
 for(const handler of ['previewCompleteScore','previewNewEnsemble','createSongFromScore']){
  const input=app.match(new RegExp('<input[^>]*@change="'+handler+'"[^>]*>'))?.[0];assert.ok(input,handler);assert.ok(!/\baccept=/.test(input),handler+' native score filter');
 }
 assert.ok(app.includes("if(request!==completeScoreRequest)return;"));
 assert.ok(app.includes("resetCompleteScore();const request=completeScoreRequest;"));
 assert.ok(app.includes("if(request===completeScoreRequest)message.value='Cannot preview complete score"));
 assert.ok(app.includes('@cancel="resetCompleteScore"'));
 console.log('PASS plain/compressed score parity, bounded archive rejection, MIDI and picker/review source checks');
}
module.exports={verifyScoreImportFormats};
if(require.main===module)verifyScoreImportFormats().catch(err=>{console.error(err);process.exitCode=1;});
