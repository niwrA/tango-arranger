const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const {practiceSlideTarget,slideEvidence,slideEndpointTolerance}=createDomainLoader()('src/practiceGestures.ts');
const note={pitch:60},resolve=(n,selected=n.pitch,family='Violin')=>practiceSlideTarget(n,selected,0,350,500,family);
const ascend={start:60,end:64,durationMs:350},descend={start:64,end:60,durationMs:350};
const trace=(pitches,t=60)=>pitches.map((pitch,i)=>({time:i*t,pitch}));
const complete=(pitches,s=ascend,t=60)=>slideEvidence(trace(pitches,t),s,20).complete;
assert.deepEqual(resolve(note),{kind:'note'});
assert.deepEqual(resolve({...note,slideTo:64}),{kind:'slide',spec:ascend});
assert.deepEqual(resolve({...note,pitch:64,approachSlideFrom:60}),{kind:'slide',spec:ascend});
assert.deepEqual(resolve({...note,stringGlissando:{interval:4,beats:1}}),{kind:'slide',spec:{...ascend,durationMs:500}});
assert.deepEqual(practiceSlideTarget({...note,slideTo:64},62,2,350,500,'Violin'),{kind:'slide',spec:{...ascend,start:62,end:66}});
assert.equal(resolve({...note,gesture:{contour:'up',points:[{at:0,pitch:60},{at:.5,pitch:62},{at:1,pitch:64}]}}).kind,'slide');
for(const n of [{...note,unresolvedSlide:true},{...note,slideTo:60},{...note,slideTo:NaN},{...note,slideTo:64,approachSlideFrom:58},{...note,pianoGlissando:{interval:4}},{...note,gesture:{contour:'rise_fall',points:[]}},{...note,gesture:{contour:'up',points:[{at:0,pitch:60},{at:1,pitch:64}],partner:[{}]}}])assert.equal(resolve(n).kind,'manual');
assert.equal(resolve({...note,slideTo:64},60,'Piano').kind,'manual');
assert.equal(resolve({...note,slideTo:64},64).kind,'manual');
assert(complete([60.1,61.1,62,63,63.8]));
assert(complete([64,63.1,62,61,60.2],descend));
assert(!complete([60,60,60,64]));
assert(!complete([60,61,62,63]));
assert(!complete([60,61,62,65,64]));
assert(!complete([64,64,64]));
assert(!complete([60,61,62,64],ascend,200));
assert(complete([60,61,62,60,61,62,64]));
assert(complete([...Array(20).fill(60),61,62,64]));
assert(!complete([60,61,NaN,62,64]));
assert.equal(slideEndpointTolerance({start:60,end:60.5,durationMs:350},50),.5/3);
assert(!complete([60,60,60],{start:60,end:60.5,durationMs:350}));
console.log('Practice slide synthetic regressions passed');
// The real view must not score manual movement or discrete input as a slide.
const view=require('node:fs').readFileSync(require('node:path').join(__dirname,'../src/InstrumentLearnView.vue'),'utf8');
assert.match(view,/function moveCursor\(direction:number\)[\s\S]*?accepted\.value=false;clearGesture\(\);\n}/);
assert.doesNotMatch(view.match(/function moveCursor\(direction:number\)\{[^}]+\}/)[0],/completedTargets\.value\.add/);
assert.match(view,/slideTarget\.value\.kind!=='note'\|\|midiAcceptedTarget/);
assert.match(view,/Slide not assessed on screen · Skip/);
assert.match(view,/@click="moveCursor\(1\)">Skip slide/);

const {DOMParser}=require('@xmldom/xmldom');
const {parseMusicXmlDetailed}=createDomainLoader({globals:{DOMParser}})('src/musicXmlImport.ts');
const {resolveImportedSlideMarks}=createDomainLoader()('src/importedSlideMarks.ts');
// Original synthetic two-note exercise; no imported composition or real music.
const atom=(step,mark,voice=1,staff=1)=>'<note><pitch><step>'+step+'</step><octave>4</octave></pitch><duration>1</duration><voice>'+voice+'</voice><type>quarter</type><staff>'+staff+'</staff>'+(mark?'<notations><glissando type="'+mark+'" number="1"/></notations>':'')+'</note>';
const rest='<note><rest/><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>';
const xml=(name,body,staves=1)=>'<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>'+name+'</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>2</beats><beat-type>4</beat-type></time><staves>'+staves+'</staves></attributes>'+body+'</measure></part></score-partwise>';
const parse=(name,body,staves)=>parseMusicXmlDetailed(xml(name,body,staves));
const valid=parse('Violin',atom('C','start')+atom('E','stop'));
assert.deepEqual(valid.warnings,[]);
assert.deepEqual(valid.parts[0].notes[0].stringGlissando,{interval:4,beats:1});
assert.equal(resolve(valid.parts[0].notes[0]).kind,'slide');
const unsupported=parse('Bandoneon',atom('C','start')+atom('E','stop'));
assert.deepEqual(unsupported.warnings,[]);
assert.equal(unsupported.parts[0].notes[0].unresolvedSlide,true);
assert.equal(resolve(unsupported.parts[0].notes[0],60,'Bandoneon').kind,'manual');
assert.equal(resolve(unsupported.parts[0].notes[1],64,'Bandoneon').kind,'note');
for(const mark of ['start','stop']){
 const unmatched=parse('Violin',atom('C',mark)+atom('E',null));
 assert.match(unmatched.warnings.join(' '),/unmatched or malformed slide\/glissando marks/);
 assert.equal(unmatched.parts[0].notes[0].unresolvedSlide,true);
 assert.equal(resolve(unmatched.parts[0].notes[0]).kind,'manual');
}
// Voice 1 is serialized first, but the lower-staff note occurs earlier.
const cross=parse('Piano',rest+atom('E','stop')+'<backup><duration>2</duration></backup>'+atom('C','start',2,2)+rest,2);
assert.deepEqual(cross.warnings,[]);
const origin=cross.parts[0].notes.find(n=>n.pitch===60);
assert.deepEqual(origin.pianoGlissando,{interval:4,beats:1,keys:'white'});
assert.equal(resolve(origin,60,'Piano').kind,'manual');
