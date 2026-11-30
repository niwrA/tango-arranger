const assert=require('node:assert/strict');
const load=require('./load-domain.cjs').createDomainLoader({globals:{DOMParser:require('@xmldom/xmldom').DOMParser}});
const {useExpressiveRecordInput}=load('src/composables/useExpressiveRecordInput.ts');
const {quantizeInstrumentCapture}=load('src/instrumentCaptureTiming.ts');
const {fingerboardStrings}=load('src/stringFingerboard.ts');
const {blankProject}=load('src/music.ts');
const {exportMusicXml,exportProjectZip,loadProject}=load('src/io.ts');
const {parseMusicXmlDetailed}=load('src/musicXmlImport.ts');
const {tiedPlaybackNotes}=load('src/arrangementPlayback.ts');
assert.deepEqual(fingerboardStrings('Contrabass').map(s=>s.midi),[43,38,33,28]);
const heard=[],recorded=[];
const input=useExpressiveRecordInput({
 beat:at=>at/1000,writePitch:p=>p-2,prepare:()=>{},record:e=>recorded.push(e),
 sound:e=>({release:damped=>heard.push(['release',e.id,damped]),stop:()=>heard.push(['stop',e.id]),expression:v=>heard.push(['expression',e.id,v]),pitch:p=>heard.push(['pitch',e.id,p])})
});
const start=(id,stringMidi,at)=>input.attack({id,physicalKey:'bowed:'+stringMidi,stringMidi,pitch:69,at,velocity:84,bowDirection:'down',technique:'arco',bowExpression:.5});
start('a',55,3500);start('b',62,3500);
input.expression(1.1,4000);input.pitch('b',70);
input.release({id:'a',at:4500});input.release({id:'b',at:4600,stringGesture:{kind:'slide',startPitch:69,endPitch:70}});
start('cancelled',55,4700);input.release({id:'cancelled',at:4800,cancelled:true});
assert.equal(recorded.length,2);assert.deepEqual(recorded.map(e=>[e.pitch,e.stringMidi,e.approachSlideFrom,e.bowDirection]),[[67,55,undefined,'down'],[68,62,67,'down']]);
assert.ok(heard.some(e=>e[0]==='stop'&&e[1]==='cancelled'));
assert.equal(heard.filter(e=>e[0]==='expression').length,2);
assert.equal(recorded[0].bowExpressionCurve[0].pressure,.5);
assert.equal(recorded[0].bowExpressionCurve.at(-1).pressure,1.1);
const timed=quantizeInstrumentCapture(recorded,{beatsPerMeasure:4,firstBar:0,lastBar:1,loop:false,onsetGrid:()=>0,durationGrid:()=>0});
assert.equal(timed.length,4);assert.ok(timed.filter(n=>n.bar===1).every(n=>n.xmlTieContinuation));assert.equal(timed.find(n=>n.bar===1&&n.stringMidi===55).bowExpression,1.1);
assert.equal(timed.find(n=>n.bar===1&&n.stringMidi===62).approachSlideFrom,undefined);
const p=blankProject({measures:2,beats:4});p.instruments=['Violin I'];
const score={'Violin I':[{pitch:67,start:3.5,duration:1,gate:1,technique:'arco',stringMidi:62,bowDirection:'down',bowExpression:.5,bowExpressionCurve:[{at:0,pressure:.5},{at:.5,pressure:1.1},{at:1,pressure:1.1}]}]};
const xml=exportMusicXml(p,score);
assert.match(xml,/<down-bow\/>/);assert.match(xml,/tango-bow-expression-curve:/);
const part=parseMusicXmlDetailed(xml).parts[0];const notes=part.notes??part.events;
assert.ok(notes?.some(n=>n.bowExpressionCurve?.[0].pressure===.5&&n.stringMidi===62));
assert.ok(tiedPlaybackNotes(notes,'Violin I').some(n=>n.bowExpressionCurve?.at(-1)?.pressure===1.1));
const looped=quantizeInstrumentCapture([{...recorded[0],startBeat:7.5,durationBeats:1}],{beatsPerMeasure:4,firstBar:0,lastBar:1,loop:true,onsetGrid:()=>0,durationGrid:()=>0});
assert.deepEqual(looped.map(n=>[n.bar,n.duration,n.xmlTieContinuation]),[[0,.5,undefined],[1,.5,undefined]],'loop wrap is not a linear tie');
const stopped=[],outside=useExpressiveRecordInput({beat:()=>-1,writePitch:p=>p,prepare:()=>assert.fail('count-in is not recording'),record:()=>assert.fail('count-in note must not enter the take'),sound:()=>({release:()=>{},stop:()=>stopped.push(1)})});
outside.attack({id:'count-in',physicalKey:'bowed:62',stringMidi:62,pitch:62,velocity:80,at:1,bowExpression:1});outside.clear(10,true);assert.equal(stopped.length,1);
(async()=>{
 p.generatedScore=score;
 const json=await loadProject(new Blob([JSON.stringify(p)]));
 assert.deepEqual(json.generatedScore['Violin I'][0],score['Violin I'][0]);
 const zip=await loadProject(await exportProjectZip(p));
 assert.deepEqual(zip.generatedScore['Violin I'][0],score['Violin I'][0]);
 console.log('PASS bowed input physical identity, cancellation, expression timing, loop, score pitch and score exports');
})().catch(e=>{console.error(e);process.exitCode=1});
