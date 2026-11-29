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
