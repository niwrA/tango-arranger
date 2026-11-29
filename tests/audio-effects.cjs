const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const {normalizeRoom,setRoom,roomInput}=createDomainLoader()('src/audioEffects.ts');
assert.equal(normalizeRoom({preset:'unknown',amount:5}).preset,'dry');
assert.equal(normalizeRoom({preset:'room',amount:5}).amount,.6);
const nodes=[];
function node(){const n={links:[],gain:{value:0,setTargetAtTime(v){this.value=v;}},connect(dst){this.links.push(dst);}};nodes.push(n);return n;}
const ctx={sampleRate:100,currentTime:0,destination:node(),createGain:node,createConvolver:node,createBuffer(ch,n){const data=Array.from({length:ch},()=>new Float32Array(n));return {getChannelData:c=>data[c]};}};
setRoom({preset:'room',amount:.2});
const input=roomInput(ctx);assert.equal(roomInput(ctx),input);
assert.equal(input.links.length,2);
assert.equal(input.links[0].gain.value,.8);
setRoom({preset:'dry',amount:.2},ctx);assert.equal(input.links[0].gain.value,1);
console.log('PASS room settings, shared routing and dry bypass');
