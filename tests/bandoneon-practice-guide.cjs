const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const {practiceBellowsFrame,practiceBellowsButtons}=createDomainLoader()('src/bandoneonPracticeGuide.ts');
const a={id:'left:A',hand:'left',x:0,y:0,pull:41,push:42};
const b={id:'right:B',hand:'right',x:0,y:0,pull:60,push:61};
const c={id:'left:C',hand:'left',x:1,y:0,pull:42,push:43};
const first={start:0,end:1,direction:'pull',buttons:[a,b]};
const second={start:1,end:2,direction:'push',buttons:[a,b,c]};
const conflict={start:3,end:4,direction:null,buttons:[]};
const frames=[first,second,conflict];
assert.equal(practiceBellowsFrame(frames,null),undefined);
assert.equal(practiceBellowsFrame(frames,-1),undefined);
assert.equal(practiceBellowsFrame(frames,0),first);
assert.equal(practiceBellowsFrame(frames,1),second,'a reversal uses the newly sounding button pitches');
assert.equal(practiceBellowsFrame(frames,2),undefined,'a rest does not retain the held keys');
assert.equal(practiceBellowsFrame(frames,3),conflict,'conflict is distinct from rest');
assert.deepEqual(practiceBellowsButtons(first,60),{active:[a,b],focus:[b]});
assert.deepEqual(practiceBellowsButtons(first,41,'left'),{active:[a],focus:[a]});
assert.deepEqual(practiceBellowsButtons(first,41,'right'),{active:[b],focus:[]});
assert.deepEqual(practiceBellowsButtons(second,61),{active:[a,b,c],focus:[b]});
assert.deepEqual(practiceBellowsButtons(second,60),{active:[a,b,c],focus:[]},'focus uses sounding direction, not both button pitches');
assert.deepEqual(practiceBellowsButtons(conflict,60),{active:[],focus:[]});
assert.equal(practiceBellowsFrame([{...first,reversalGap:.04},second],.98),undefined,'the bellows reversal gap is silent');
console.log('PASS physical Learn follows released keys, reversals and staff-filtered targets');

{
 const {referenceBellowsDirection,practiceBellowsFrame}=createDomainLoader()('src/bandoneonPracticeGuide.ts');
 const frames=[{start:2,end:3,direction:null},{start:4,end:5,direction:'push',reversalGap:.1},
  {start:6,end:7,direction:null},{start:8,end:9,direction:'pull'}];
 assert.equal(referenceBellowsDirection(frames,0),'push','before entrance show upcoming playable direction');
 assert.equal(referenceBellowsDirection(frames,4.95),'push','short reattack release holds pitch labels');
 assert.equal(practiceBellowsFrame(frames,4.95),undefined,'rest still clears active buttons');
 assert.equal(referenceBellowsDirection(frames,6.5),'push','unassigned frames do not erase last orientation');
 assert.equal(referenceBellowsDirection(frames,8),'pull','only change to the new direction at its attack');
 assert.equal(referenceBellowsDirection(frames,20),'pull','hold after the final note');
 assert.equal(referenceBellowsDirection(frames.slice(0,1),0),undefined,'none when no assignment exists');
 console.log('PASS Performance reference direction persists through rests, releases, and conflicts');
}

const geometryLoader=createDomainLoader();
const {bandoneonKeyboardBanks}=geometryLoader('src/bandoneonKeyboardGeometry.ts');
const {PHYSICAL_LAYOUTS}=geometryLoader('src/bandoneonLayout.ts');
const customCorner={model:'corner-fixture',source:'test',buttons:[
 {...a,x:-10,y:-6},{...c,x:10,y:7},{...b,x:-19,y:2}
]};
for(const layout of [...PHYSICAL_LAYOUTS,customCorner]){
 const banks=bandoneonKeyboardBanks(layout);
 const dimensions=banks.map(bank=>bank.viewBox.split(' ').map(Number));
 assert.deepEqual(dimensions[0].slice(2),dimensions[1].slice(2),'left and right use identical scale');
 for(const [i,bank] of banks.entries()){
  const [x,y,w,h]=dimensions[i], left=bank.hand==='left';
  const labelLeft=bank.labelX-(left?0:.64),labelTop=bank.labelY-.39/2;
  for(const button of bank.buttons){
   assert.ok(button.x>=x+.5&&button.x<=x+w-.5&&button.y>=y+.5&&button.y<=y+h-.5);
   const dx=Math.max(labelLeft-button.x,0,button.x-labelLeft-.64);
   const dy=Math.max(labelTop-button.y,0,button.y-labelTop-.39);
   assert.ok(Math.hypot(dx,dy)>=.52,'hand mark never covers a button, including custom corners');
  }
 }
}
console.log('PASS keyboard banks preserve scale and find safe corner labels including arbitrary custom charts');

{
 const fs=require('node:fs');
 const keyboard=fs.readFileSync('src/BandoneonCaptureKeyboard.vue','utf8');
 const learn=fs.readFileSync('src/InstrumentLearnView.vue','utf8');
 assert.match(keyboard,/translate:-50% -50%;transform:none/);
 assert.match(keyboard,/\.capture-bandoneon-key\.is-held,\.capture-bandoneon-key:not\(:disabled\):active\{\s*transform:none/);
 assert.match(learn,/'learn-bandoneon-playing':tutorEnabled&&physicalLayout/);
 assert.match(learn,/\.learn-display\.learn-bandoneon-playing>\.learn-diagram\{[\s\S]*?flex-direction:column/);
 console.log('PASS shared playable keys retain their centering and Learn gives the keyboard its own full-width row');
}
