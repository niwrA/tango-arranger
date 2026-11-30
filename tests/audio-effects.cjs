const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const {clearRoomTail,normalizeRoom,setRoom,roomInput,setRoomOutputMuted}=createDomainLoader()('src/audioEffects.ts');
assert.equal(normalizeRoom({preset:'unknown',amount:5}).preset,'dry');
assert.equal(normalizeRoom({preset:'room',amount:5}).amount,.6);
assert.equal(normalizeRoom({preset:'studio',amount:NaN}).amount,.15);
const convolverHistory=[];
function node(){return {links:[],gain:{value:0,events:[],
 setTargetAtTime(v,t){this.value=v;this.events.push(['target',v,t]);},
 setValueAtTime(v,t){this.value=v;this.events.push(['set',v,t]);},
 cancelScheduledValues(t){this.events.push(['cancel',t]);}},
 connect(dst){this.links.push(dst);},
 disconnect(dst){this.links=this.links.filter(link=>dst&&link!==dst);}
};}
const context=()=>({sampleRate:1000,currentTime:0,destination:node(),createGain:node,
 createConvolver(){const c=node();convolverHistory.push(c);return c;},
 createBuffer(ch,n){const data=Array.from({length:ch},()=>new Float32Array(n));return {getChannelData:c=>data[c]};}});
const ctx=context();
const input=roomInput(ctx),[dry,send]=input.links;
assert.equal(convolverHistory.length,0,'dry default never builds a convolution buffer');
assert.equal(dry.gain.value,1);
setRoom({preset:'room',amount:.2},ctx);
const first=convolverHistory[0],wet=first.links[0];
assert.equal(dry.gain.value,.8);
assert.equal(wet.gain.value,.2);
const monitor=dry.links[0];
assert.equal(wet.links[0],monitor);
setRoomOutputMuted(ctx,true);
assert.equal(monitor.gain.value,0,'mute blocks both the current sound and existing reverb tails');
setRoom({preset:'room',amount:.2},ctx);
assert.equal(monitor.gain.value,0,'room presets do not unmute the monitor');
setRoomOutputMuted(ctx,false);
assert.equal(monitor.gain.value,1);
assert.equal(input.links.length,2);
const before=dry.gain.events.length;
assert.equal(roomInput(ctx),input);
assert.equal(roomInput(ctx),input);
assert.equal(dry.gain.events.length,before,'reusing the bus must not write automation per note');
clearRoomTail(ctx);
assert.deepEqual(first.links,[],'rip out the old convolution state rather than fade in its tail');
assert.deepEqual(send.links,[convolverHistory[1]]);
assert.equal(convolverHistory[1].buffer,first.buffer,'reuse the deterministic impulse');
assert.deepEqual(send.gain.events.slice(-3),[['cancel',0],['set',0,0],['target',1,.35]]);
assert.deepEqual(wet.gain.events.slice(-3),[['cancel',0],['set',0,0],['target',.2,.35]]);
const next=context();
assert.notEqual(roomInput(next),input,'separate audio contexts cannot share native nodes');
assert.equal(convolverHistory.length,3);
setRoom({preset:'dry',amount:.2},ctx);
assert.equal(dry.gain.value,1);
assert.equal(wet.gain.value,0);
assert.deepEqual(send.links,[]);
assert.equal(roomInput({destination:node()}).links.length,0,'unsupported native graph plays dry');
const noConvolution=context();noConvolution.createConvolver=()=>{throw Error('Not available');};
setRoom({preset:'room',amount:.4});
assert.equal(roomInput(noConvolution).links[0].gain.value,1,'refused convolver keeps unattenuated dry sound');
console.log('PASS native room default, cached routing, mix settings, context isolation and old-tail suppression');
