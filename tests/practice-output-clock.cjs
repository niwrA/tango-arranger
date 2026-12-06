const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader();
const {practiceOutputTime,practiceSyncOffset}=load('src/practiceOutputClock.ts');
const {practiceRecordingPulse}=load('src/practiceRecordingPulse.ts');

test('usable hardware timestamps align the audible beat without double counting output latency',()=>{
 const ctx={currentTime:3,baseLatency:.08,outputLatency:.28,getOutputTimestamp:()=>({contextTime:2.65,performanceTime:7000})};
 assert.equal(practiceOutputTime(ctx,3.8,7010),8150);
});
test('absent, startup, stale and throwing timestamps use available latency instead',()=>{
 const base={currentTime:3,baseLatency:.08,outputLatency:.28};
 for(const ctx of [base,{...base,getOutputTimestamp:()=>({contextTime:0,performanceTime:0})},
  {...base,getOutputTimestamp:()=>({contextTime:3,performanceTime:1000})},
  {...base,getOutputTimestamp:()=>({contextTime:3,performanceTime:9000})},
  {...base,getOutputTimestamp:()=>{throw Error('output route warming up')}}]){
  assert.ok(Math.abs(practiceOutputTime(ctx,3.8,7010)-8170)<.000001);
 }
 assert.equal(practiceOutputTime({currentTime:3,baseLatency:NaN,outputLatency:-1},4,7010),8010);
});
test('manual offset delays an early cue; no beat lights before the first estimated click',()=>{
 const ctx={currentTime:0,baseLatency:.05,outputLatency:.3};
 const now=8000,msPerBeat=400,measureBeats=3,audioStart=1.28;
 const start=practiceOutputTime(ctx,audioStart,now,120);
 const first=start-measureBeats*msPerBeat;
 const at=time=>practiceRecordingPulse((time-start)/msPerBeat,measureBeats,6,9);
 assert.equal(at(first-1).phase,'waiting');
 assert.equal(at(first-1).beat,0);
 assert.equal(at(first).beat,1);
 assert.equal(at(first+399).beat,1);
 assert.equal(at(first+401).beat,2);
 assert.deepEqual(at(start),{phase:'recording',measure:9,beat:1,progress:0});
 assert.equal(practiceSyncOffset(-2000),-250);
 assert.equal(practiceSyncOffset(2000),1000);
 assert.equal(practiceSyncOffset(NaN),0);
});
