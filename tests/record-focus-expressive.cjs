const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader();
const {useExpressiveRecordInput}=load('src/composables/useExpressiveRecordInput.ts');
const {captureTimingPreview,captureReviewNotes,captureReviewScore}=load('src/captureTakeReview.ts');
const settings={beatsPerMeasure:4,firstBar:0,lastBar:1,loop:false,onsetGrid:()=>.25,durationGrid:()=>.25};
const make=(extras={})=>({id:'p1',at:1,pitch:64,velocity:77,physicalKey:'s64',stringMidi:64,guitarAttack:'pick',...extras});
const call=[];
const events=[];
let enabled=true;
const player=useExpressiveRecordInput({
 beat:at=>enabled?at-1:-1,writePitch:midi=>midi-1,prepare:beat=>call.push(['prepare',beat]),
 record:e=>events.push(e),sound:e=>({release:damped=>call.push(['release',e.id,damped]),stop:()=>call.push(['stop',e.id])}),
});
player.attack(make());
player.attack(make({id:'p2',physicalKey:'s59',stringMidi:59,guitarAttack:'finger',guitarRightFinger:'m'}));
player.attack(make({id:'p2',physicalKey:'s59',stringMidi:59}));
player.release({id:'p1',at:1.28});
assert.ok(!call.some(c=>c[0]==='release'&&c[1]==='p2'),'releasing one E4 string leaves the other active');
player.clear(1.38,true);
player.release({id:'p2',at:1.8});
assert.equal(events.length,2);
const raw=captureReviewNotes(captureTimingPreview(events,[],settings,true));
assert.deepEqual(raw.map(n=>[n.pitch,n.stringMidi,n.duration,n.guitarAttack]),[[63,64,.28,'pick'],[63,59,.38,'finger']]);
const snapped=captureReviewScore(captureReviewNotes(captureTimingPreview(events,[],settings,false)),4,'Guitar');
assert.deepEqual(snapped.map(n=>[n.pitch,n.stringMidi,n.guitarAttack]),[[63,64,'pick'],[63,59,'finger']]);
player.attack(make({id:'c',at:.75}));
player.release({id:'c',at:1.1});
assert.equal(events.length,2,'an attack begun during count-in is not recorded');
player.attack(make({id:'d',at:2}));
player.release({id:'d',at:2.3,cancelled:true});
assert.equal(events.length,2,'cancelled touches do not add notes');
player.attack(make({id:'first',at:2.5}));
player.attack(make({id:'second',at:2.75,pitch:65}));
assert.equal(events.at(-1).durationBeats,.25,'new attack ends the old note on this one physical string');
player.release({id:'second',at:3});
enabled=false;
player.attack(make({id:'monitor',at:3}));
player.release({id:'monitor',at:3.1});
assert.equal(events.length,4,'preview through the same surface does not create a recording');
const button=['left:1','right:1'].map((bandoneonButtonId,i)=>({startBeat:0,durationBeats:.5,pitch:63,bandoneonButtonId,bellowsDirection:'push',bellowsPressure:1.2,staffOverride:i+1}));
const bellows=captureReviewScore(captureReviewNotes(captureTimingPreview(button,[],settings,true)),4,'Bandoneon');
assert.deepEqual(bellows.map(n=>[n.bandoneonButtonId,n.bellowsDirection,n.bellowsPressure]),[['left:1','push',1.2],['right:1','push',1.2]]);
(async()=>{
 let thenVoice;const calls=[];
 const delayed=useExpressiveRecordInput({beat:()=>-1,writePitch:p=>p,prepare(){},record(){},sound:()=>new Promise(resolve=>{thenVoice=resolve;})});
 delayed.attack(make());delayed.clear(2);
 thenVoice({stop:()=>calls.push('stop'),release:()=>calls.push('release')});
 await Promise.resolve();
 assert.deepEqual(calls,['stop'],'stale audio unlock cannot leave a sounding gesture');
 console.log('PASS expressive Record uses one transport, preserves physical voices, attack metadata, raw timing, and stop/cancel semantics');
})().catch(error=>{console.error(error);process.exitCode=1;});

{
 const take=[];
 const input=useExpressiveRecordInput({beat:at=>at/500,writePitch:p=>p,prepare(){},record:e=>take.push(e),sound(){}});
 input.attack({id:'short',at:100,pitch:64,velocity:98,physicalKey:'right:1',staffOverride:1,bellowsAttack:'short',bellowsDirection:'push'});
 input.release({id:'short',at:250});
 assert.equal(take[0].bellowsAttack,'short');
 assert.equal(take[0].bellowsDirection,'push');
 assert.ok(Math.abs(take[0].durationBeats-.13)<1e-9);
 console.log('PASS short bellows taps retain physical metadata and cap recorded length under a long hold');
}

{
 const take=[],played=[];
 const input=useExpressiveRecordInput({beat:at=>at/500,writePitch:p=>p,prepare(){},record:e=>take.push(e),
  sound:e=>({release(){},stop(){},expression:value=>played.push([e.id,value])})});
 const button=(id,at)=>({id,at,physicalKey:id,bandoneonButtonId:id,pitch:64,velocity:92,bellowsPressure:1});
 input.attack(button('left:1',100));
 input.attack(button('right:1',200));
 input.expression(.6,300);
 input.expression(1.4,400);
 input.expression(5,450); // invalid pressure must affect neither playback nor the take
 input.release({id:'left:1',at:500});
 input.expression(1.1,525);
 input.clear(600,true);
 assert.deepEqual(played,[['left:1',.6],['right:1',.6],['left:1',1.4],['right:1',1.4],['right:1',1.1]]);
 const left=[{at:0,pressure:1},{at:.5,pressure:.6},{at:.75,pressure:1.4},{at:1,pressure:1.4}];
 assert.deepEqual(take[0].bellowsPressureCurve,left);
 assert.deepEqual(take[1].bellowsPressureCurve,[{at:0,pressure:1},{at:.25,pressure:.6},{at:.5,pressure:1.4},{at:.8125,pressure:1.1},{at:1,pressure:1.1}]);
 for(const raw of [true,false]){
  const review=captureReviewNotes(captureTimingPreview(take,[],settings,raw));
  const score=captureReviewScore(review,4,'Bandoneon I');
  assert.deepEqual(score.map(n=>n.bellowsPressureCurve),take.map(n=>n.bellowsPressureCurve));
  assert.notEqual(score[0].bellowsPressureCurve,take[0].bellowsPressureCurve);
 }
 const across=[{...take[0],startBeat:3.5,durationBeats:1,bellowsPressureCurve:[{at:0,pressure:.5},{at:1,pressure:1.5}]}];
 const split=captureReviewNotes(captureTimingPreview(across,[],settings,true));
 assert.deepEqual(split.map(n=>[n.bar,n.bellowsPressure,n.bellowsPressureCurve]),[
  [0,.5,[{at:0,pressure:.5},{at:1,pressure:1}]],
  [1,1,[{at:0,pressure:1},{at:1,pressure:1.5}]]
 ]);
 input.attack(button('right:cancel',700));input.expression(.5,750);input.release({id:'right:cancel',at:800,cancelled:true});
 assert.equal(take.length,2,'a canceled gesture cannot leave an automation event');
 const {appendBellowsPressureSample,captureBellowsPressureCurve,validBellowsPressureCurve,BELLOW_PRESSURE_POINTS}=load('src/bellowsPressureCurve.ts');
 const dense=[];for(let i=0;i<1000;i++)appendBellowsPressureSample(dense,i,.25+1.2*Math.abs(Math.sin(i/5)));
 assert.equal(dense.length,BELLOW_PRESSURE_POINTS);
 const bounded=captureBellowsPressureCurve(dense,0,1000);
 assert.ok(validBellowsPressureCurve(bounded)&&bounded.length<=BELLOW_PRESSURE_POINTS);
 console.log('PASS shared pressure uses transport beats, overlaps independently, bounds samples, clips barlines and survives Raw/Snapped');
}
