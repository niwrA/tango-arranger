const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const {pianoPracticeFeedback,pianoPracticeHarmony}=createDomainLoader()('src/pianoPracticeFeedback.ts');
const states=x=>[...x.keys].sort(([a],[b])=>a-b);
const written=[57,60,64];
const concert=[59,62,66];
const base={target:64,context:written,transpose:2};
const input={expected:concert,held:[59,67],missing:[62,66],extra:[67],fresh:new Set([59,67])};
assert.deepEqual(states(pianoPracticeFeedback({...base,midi:input})),
 [[57,'correct'],[60,'missing'],[64,'missing'],[65,'extra']]);
assert.deepEqual(input.expected,concert,'display does not mutate concert scoring inputs');
const heldFromPrevious={...input,fresh:new Set([67])};
assert.deepEqual(states(pianoPracticeFeedback({...base,midi:heldFromPrevious})),
 [[57,'replay'],[60,'missing'],[64,'missing'],[65,'extra']], 'old held keys ask for a fresh attack instead of claiming a match');
const mic=pianoPracticeFeedback({...base,heard:62});
assert.deepEqual(states(mic),[[57,'context'],[60,'context'],[64,'target']]);
assert.equal(mic.heard,60,'hearing the companion note remains feedback, not a new target');
assert.equal(pianoPracticeFeedback(base).mode,'guide');
assert.equal(pianoPracticeFeedback({...base,heard:null}).mode,'microphone');
assert.equal(pianoPracticeFeedback({...base,transpose:-2,heard:62}).heard,64);
console.log('PASS Piano practice uses written display pitches once and separates chord, target, heard and MIDI attack states');

const bars=[{chord:'Am,D7'},{chord:''}];
assert.deepEqual(pianoPracticeHarmony(bars,4,1.75),{symbol:'Am',tones:[9,0,4]});
assert.deepEqual(pianoPracticeHarmony(bars,4,2),{symbol:'D7',tones:[2,6,9,0]});
assert.equal(pianoPracticeHarmony(bars,4,4),undefined,'no fabricated chord dots on an empty bar');
assert.equal(pianoPracticeHarmony([{chord:'unlabelled'}],4,0),undefined);
console.log('PASS harmony dots follow the selected beat and stay separate from pitch scoring');
