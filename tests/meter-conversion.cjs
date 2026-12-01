const assert=require('node:assert/strict');
const test=require('node:test');
const {createDomainLoader}=require('./load-domain.cjs');
const {createRequire}=require('node:module');
const repoRequire=createRequire(require('node:path').resolve(__dirname,'../package.json'));
const load=createDomainLoader({globals:{DOMParser:repoRequire('@xmldom/xmldom').DOMParser}});
const music=load('src/music.ts');
const {convertFourFourToTwo,isEmptyForMeterChange}=load('src/meterConversion.ts');
const {scoreSourceSignature}=load('src/editions.ts');
const {createPhrasePlan,validatePhrasePlan}=load('src/phrasePlan.ts');
const {phraseStyleKey}=load('src/orchestraStyle.ts');
const {normalizeRecordingStudio,studioLayoutKey}=load('src/recordingStudio.ts');
const {tempoAutomationPoints,scoreClockSeconds,performanceTempoAtBeat}=load('src/tempoExpressions.ts');
const {exportMusicXml,validateMusicXmlDurations}=load('src/io.ts');
const {parseMusicXmlDetailed}=load('src/musicXmlImport.ts');
const plain=value=>JSON.parse(JSON.stringify(value));

function fixture(){
 return {version:1,title:'Meter test',beats:4,bpm:120,profile:'traditional',
  bars:[
   {section:'A',chord:'C,Dm,Em,F',melody:[{pitch:60,start:.5,duration:1,lyric:'one'},{pitch:64,start:2.5,duration:1,lyric:'two'}]},
   {section:'B',chord:'',melody:[]}
  ],instruments:['Piano','Voice'],roles:{A:{Piano:'chords',Voice:'melody'},B:{Piano:'chords',Voice:'melody'}},
  sectionKeys:{A:'C',B:'A'},protectedBars:{'Voice:0':true,'Piano:1':true},
  measureRoles:{'Voice:0':'melody'},measureBassTechniques:{'Contrabass:1':'walking'},
  measureViolinTechniques:{'Violin I:0':'arpeggio'},articulation:{enabled:true,phraseBars:8,overrides:{'Voice:0':'legato'}},
  measureDynamics:{'Voice:0':{start:'mp'}},expressionRanges:[{instrument:'Voice',startMeasure:0,startBeat:2.5,endMeasure:1,from:70,to:90}],
  generatedScore:{Voice:[{pitch:61,start:.5,duration:1,lyric:'original'}],
   Piano:[{pitch:48,start:1,duration:2.5,gate:.8,pianoPedalBeats:4,pianoPedalOffset:-.5,pianoGlissando:{interval:7,beats:2,keys:'white'}}]},
  importedScore:{Voice:[{pitch:60,start:.5,duration:1,lyric:'edited',editId:'note-1'},{pitch:64,start:2.5,duration:1,lyric:'second',xmlStaff:1,
   rhythmSource:{kind:'preset',preset:'syncopa',originalBeat:2.25,targetBeat:2.5,targetDuration:1,accent:true}}],Piano:[]},
  baseScore:{Voice:[{pitch:60,start:2,duration:3,stringGlissando:{beats:3,interval:7}}],Piano:[]}
 };
}
test('double-speed keeps bar count/BPM and compresses both score layers and complete harmony',()=>{
 const p=fixture(),before=plain(p),next=convertFourFourToTwo(p,'double-speed');
 assert.deepEqual(plain(p),before);assert.equal(next.beats,2);assert.equal(next.bpm,120);
 assert.deepEqual(plain(next.bars.map(b=>[b.section,b.chord])),[['A','C,Dm,Em,F'],['B','']]);
 [0,.5,1,1.5].forEach((beat,i)=>assert.equal(music.chordAt(next.bars[0].chord,2,beat),['C','Dm','Em','F'][i]));
 assert.deepEqual(plain(music.parseChordSequence('C,F',2)).map(c=>c.beat),[0,1]);
 assert.throws(()=>music.parseChordSequence('C,Dm,Em',2));
 assert.deepEqual(plain(next.bars[0].melody.map(n=>[n.start,n.duration,n.lyric])),[[.25,.5,'one'],[1.25,.5,'two']]);
 const active=music.mergeScores(next,next.generatedScore);
 assert.deepEqual(plain(active.Voice.map(n=>[n.start,n.duration,n.lyric])),[[.25,.5,'edited'],[1.25,.5,'second']]);
 assert.equal(active.Voice[0].editId,'note-1');
 const piano=next.generatedScore.Piano[0];
 assert.deepEqual([piano.start,piano.duration,piano.gate,piano.pianoPedalBeats,piano.pianoPedalOffset,piano.pianoGlissando.beats],[.5,1.25,.8,2,-.25,1]);
 assert.equal(next.baseScore.Voice[0].stringGlissando.beats,1.5);
 assert.deepEqual(plain(next.importedScore.Voice[1].rhythmSource),{kind:'edited-grid',originalBeat:1.125,targetBeat:1.25,targetDuration:.5,accent:true});
 assert.equal(next.expressionRanges[0].startBeat,1.25);assert.equal(next.expressionRanges[0].endBeat,2);
 const xml=exportMusicXml(next,active);
 assert.match(xml,/<beats>2<\/beats><beat-type>4<\/beat-type>/);
 assert.deepEqual(plain(validateMusicXmlDurations(xml,2,2)),[]);
 const firstMeasure=xml.match(/<measure[^>]*>.*?<\/measure>/)?.[0];
 assert.ok(firstMeasure);assert.equal((firstMeasure.match(/<harmony>/g)??[]).length,4);
 assert.deepEqual([...firstMeasure.matchAll(/<harmony>.*?<offset>(\d+)<\/offset><\/harmony>/g)].map(m=>Number(m[1])),[240,480,720]);
 assert.equal(parseMusicXmlDetailed(xml).chords[0],'C,Dm,Em,F');
});
test('split bars preserves absolute note timing, section boundaries, protection and expression ranges',()=>{
 const p=fixture(),next=convertFourFourToTwo(p,'preserve-speed');
 assert.deepEqual(plain(next.bars.map(b=>[b.section,b.chord])),[['A','C,Dm'],['A','Em,F'],['B',''],['B','']]);
 assert.deepEqual(plain(next.bars.slice(0,2).map(b=>b.melody[0].start)),[.5,.5]);
 assert.deepEqual(plain(music.mergeScores(next,next.generatedScore).Voice.map(n=>[n.start,n.duration,n.lyric])),[[.5,1,'edited'],[2.5,1,'second']]);
 assert.deepEqual(plain(next.protectedBars),{'Voice:0':true,'Voice:1':true,'Piano:2':true,'Piano:3':true});
 assert.equal(next.measureRoles['Voice:1'],'melody');assert.equal(next.articulation.overrides['Voice:1'],'legato');
 assert.equal(next.measureBassTechniques['Contrabass:3'],'walking');
 assert.equal(next.measureViolinTechniques['Violin I:1'],'arpeggio');
 assert.equal(next.measureDynamics['Voice:1'].start,'mp');
 assert.deepEqual(plain(next.expressionRanges[0]),{instrument:'Voice',startMeasure:1,startBeat:.5,endMeasure:3,endBeat:2,from:70,to:90});
 const xml=exportMusicXml(next,music.mergeScores(next,next.generatedScore));
 assert.deepEqual(plain(validateMusicXmlDurations(xml,2,2)),[]);
 assert.match(xml,/<tie type="start"\/>/);
});
test('both options keep tempo map, fermata length and singer cue at scaled positions',()=>{
 const p=fixture();
 Object.assign(p,{tempoExpressions:{ritardandos:[{startMeasure:0,endMeasure:0,toPercent:65}],
  fermatas:[{measure:0,instrument:'Voice',stretch:2,waitForCue:true}],aTempoMeasures:[1]}});
 const before=plain(tempoAutomationPoints(p));
 for(const [mode,scale] of [['double-speed',.5],['preserve-speed',1]]){
  const q=convertFourFourToTwo(p,mode);
  const points=tempoAutomationPoints(q);
  assert.deepEqual(plain(points),before.map(x=>({...x,beat:x.beat*scale})));
  assert.equal(performanceTempoAtBeat(q,3*scale),performanceTempoAtBeat(p,3));
  assert.equal(performanceTempoAtBeat(q,2.5*scale),performanceTempoAtBeat(p,2.5));
  assert.equal((q.tempoExpressions.fermatas[0].measure+1)*q.beats,4*scale);
  assert.equal(q.tempoExpressions.fermatas[0].waitForCue,true);
  assert.ok(Math.abs(scoreClockSeconds(points,q.bpm,0,q.bars.length*q.beats)-scale*scoreClockSeconds(before,p.bpm,0,8))<1e-10);
  const reloaded=plain(q);
  assert.deepEqual(plain(tempoAutomationPoints(reloaded)),plain(points));
  const xml=exportMusicXml(reloaded,music.mergeScores(q,q.generatedScore));
  assert.match(xml,new RegExp('colla voce · wait for cue</words></direction-type><offset>'+ (mode==='double-speed'?720:480)+'</offset>'));
 }
});
test('saved alternate editions, phrase style and recording take still address converted scores',()=>{
 const p=fixture();
 p.phrasePlan=createPhrasePlan(p,1);p.phraseStyles={[phraseStyleKey(p.phrasePlan.phrases[0])]:'darienzo'};
 p.partEditions={Voice:{advanced:{notes:p.importedScore.Voice,importedNotes:p.importedScore.Voice,protectedMeasures:[0],
  sourceSignature:scoreSourceSignature(p,'Voice')},easy:{notes:p.generatedScore.Voice,protectedMeasures:[0],sourceSignature:'stale source'}}};
 p.recordingStudio={version:1,takes:[{id:'one',name:'Voice take',instrument:'Voice',firstBar:0,lastBar:1,beatsPerMeasure:4,
  source:'microphone',pass:0,layoutKey:studioLayoutKey(p.bars,0,1,0),window:{from:0,to:8},
  events:[{pitch:60,startBeat:3,durationBeats:.5}],draft:[{pitch:60,bar:0,beat:3,duration:.5}],pedal:[]}]};
 for(const [mode,scale,count,bar,beat] of [['double-speed',.5,1,0,1.5],['preserve-speed',1,2,1,1]]){
  const next=convertFourFourToTwo(p,mode),take=next.recordingStudio.takes[0];
  assert.deepEqual(plain(validatePhrasePlan(next,next.phrasePlan)),[]);
  assert.equal(next.phraseStyles[phraseStyleKey(next.phrasePlan.phrases[0])],'darienzo');
  assert.equal(next.partEditions.Voice.advanced.sourceSignature,scoreSourceSignature(next,'Voice'));
  assert.equal(next.partEditions.Voice.easy.sourceSignature,'stale source');
  assert.equal(next.partEditions.Voice.advanced.protectedMeasures.length,count);
  assert.equal(next.partEditions.Voice.advanced.notes[0].start,.5*scale);
  assert.equal(take.layoutKey,studioLayoutKey(next.bars,0,next.bars.length-1,0));
  assert.equal(normalizeRecordingStudio(next.recordingStudio,next.bars.length,2).takes.length,1);
  assert.deepEqual([take.lastBar,take.events[0].startBeat,take.draft[0].bar,take.draft[0].beat,take.window.to],[next.bars.length-1,3*scale,bar,beat,8*scale]);
 }
});
test('before-conversion accompaniment is materialized; blank meter stays directly editable',()=>{
 const p=fixture();delete p.generatedScore;delete p.importedScore;delete p.baseScore;p.protectedBars={};p.measureRoles={};p.roles.A.Voice='rest';
 const expected=music.generate(p);
 assert.ok(expected.Piano.length);assert.equal(isEmptyForMeterChange(p),false);
 const out=convertFourFourToTwo(p,'double-speed');
 assert.deepEqual(plain(out.generatedScore.Piano.map(n=>[n.pitch,n.start,n.duration])),plain(expected.Piano.map(n=>[n.pitch,n.start/2,n.duration/2])));
 const blank=music.blankProject({measures:2});
 assert.equal(isEmptyForMeterChange(blank),true);
 assert.equal(convertFourFourToTwo(blank,'double-speed').generatedScore,undefined);
});
test('unsupported notational cases fail atomically and allow the safe alternative where possible',()=>{
 const p=fixture();p.measureDynamics['Voice:0']={start:'mp',end:'ff'};
 assert.throws(()=>convertFourFourToTwo(p,'preserve-speed'),/changing measure dynamic/);
 assert.equal(convertFourFourToTwo(p,'double-speed').measureDynamics['Voice:0'].end,'ff');
 p.bars[0].pickupBeats=2;
 assert.equal(convertFourFourToTwo(p,'double-speed').bars[0].pickupBeats,1);
 assert.throws(()=>convertFourFourToTwo(p,'preserve-speed'),/pickup/);
 p.bars[0].pickupBeats=3;
 assert.throws(()=>convertFourFourToTwo(p,'double-speed'),/pickup length/);
 assert.equal(p.beats,4);assert.equal(p.bars.length,2);assert.equal(p.bars[0].pickupBeats,3);
});

test('converted eighth-note harmony drives current chords and all instrument palettes',()=>{
 const p=convertFourFourToTwo(fixture(),'double-speed');
 const {resolveSmartHarmony,smartHarmonyAt}=load('src/smartHarmony.ts');
 const {guitarInputHarmony}=load('src/smartGuitarInput.ts');
 const {guitarChordPalette}=load('src/guitarChordStrip.ts');
 const {pianoChordPalette}=load('src/pianoChordStrips.ts');
 const {bandoneonChordPalette}=load('src/bandoneonChordShapes.ts');
 const {bowedHarmonyPalette}=load('src/bowedHarmony.ts');
 const slots=[0,.5,1,1.5],expected=['C','Dm','Em','F'];
 assert.deepEqual(slots.map(beat=>smartHarmonyAt(p,0,beat).symbol),expected);
 assert.deepEqual(slots.map(beat=>smartHarmonyAt(p,0,beat).through),[.5,1,1.5,2]);
 assert.deepEqual(slots.map(beat=>guitarInputHarmony(p.bars[0].chord,2,beat,'C',0).symbol),expected);
 for(const palette of [guitarChordPalette,pianoChordPalette,bandoneonChordPalette,bowedHarmonyPalette])
  assert.deepEqual(plain(palette(p,0,0).slice(0,4).map(h=>h.symbol)),expected);
 assert.equal(guitarChordPalette(p,0,1.5)[0].symbol,'F','the current chord remains pinned');
 assert.equal(resolveSmartHarmony('C,N.C.',2,.999,'C',0).symbol,'C');
 assert.equal(resolveSmartHarmony('C,N.C.',2,1,'C',0),undefined);
 assert.equal(resolveSmartHarmony('C,,G7/B,N.C.',2,.5,'C',0),undefined);
 const slash=resolveSmartHarmony('C,,G7/B,N.C.',2,1,'C',2);
 assert.deepEqual([slash.symbol,slash.bass,slash.through],['A7/C#',1,1.5]);
 assert.equal(resolveSmartHarmony('C,Dm,Em',2,0,'C',0),undefined);
});
