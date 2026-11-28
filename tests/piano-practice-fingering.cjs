const assert=require('node:assert/strict');
const fs=require('node:fs');
const {pianoPracticeHints}=require('./load-domain.cjs').createDomainLoader()('src/pianoPracticeFingering.ts');
const anchor={pitch:60,start:4,duration:1,pianoFinger:5,xmlStaff:1,staffOverride:2};
const notes=[
 {pitch:57,start:4,duration:1},
 anchor,
 {pitch:64,start:4,duration:1,pianoFinger:3,xmlStaff:2,staffOverride:1},
 {pitch:66,start:4,duration:1,pianoFinger:2,xmlTieContinuation:true},
 {pitch:67,start:5,duration:1,pianoFinger:1},
];
const options={part:'Piano',split:60,staff:'all',grandStaff:true,transpose:2};
assert.deepEqual(pianoPracticeHints(notes,anchor,options),[
 {pitch:59,staff:2,finger:undefined},
 {pitch:62,staff:2,finger:5},
 {pitch:66,staff:1,finger:3},
],'staff override wins, simultaneous fingers and unmarked keys are distinct, and concert transposition occurs once');
assert.deepEqual(pianoPracticeHints(notes,anchor,{...options,staff:'upper'}),[{pitch:66,staff:1,finger:3}]);
assert.deepEqual(pianoPracticeHints(notes,anchor,{...options,target:60}),[{pitch:62,staff:2,finger:5}]);
assert.deepEqual(pianoPracticeHints(notes,anchor,{...options,staff:'lower',target:64}),[]);
assert.deepEqual(pianoPracticeHints(notes,notes.at(-1),options),[{pitch:69,staff:1,finger:1}]);
assert.deepEqual(pianoPracticeHints([notes[0]],anchor,{...options,grandStaff:false}),[],'no fake finger or hand assignment on an unmarked single staff');
assert.deepEqual(pianoPracticeHints(notes,null,options),[]);
const app=fs.readFileSync('src/App.vue','utf8'),learn=fs.readFileSync('src/InstrumentLearnView.vue','utf8');
assert.match(app,/function updateSelectedPianoFinger[\s\S]*?commitInspectedNote\(old,next\)/);
assert.match(app,/Written piano finger<select/);
assert.match(learn,/Show hand &amp; written finger hints/);
assert.match(learn,/<PianoPracticeFingering v-if="pianoFingering"/);
console.log('PASS authored piano finger, staff overrides, transposition and practice cues');
