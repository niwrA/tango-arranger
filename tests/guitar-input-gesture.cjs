const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader();
const {createGuitarInputOwnership,guitarInputTimestamp,guitarInputVelocity,guitarStrumCrossings,
 guitarInputRightFinger,GUITAR_INPUT_GRIPS}=load('src/guitarInputGesture.ts');
const {GUITAR_STANDARD_TUNING,guitarPitchAtFret}=load('src/guitarFretboard.ts');
const {rankGuitarFingerings}=load('src/guitarVoicing.ts');

assert.equal(guitarInputTimestamp(48,50),48);
assert.equal(guitarInputTimestamp(1_800_000_000_048,50,1_800_000_000_000),48);
assert.equal(guitarInputTimestamp(NaN,50),50);
assert.equal(guitarInputTimestamp(900,50),50);
const sweep=guitarStrumCrossings({row:0,at:50},{row:5,at:100},true);
assert.deepEqual(sweep.map(e=>e.row),[0,1,2,3,4,5]);
assert.deepEqual(sweep.map(e=>e.at),[50,60,70,80,90,100]);
assert.ok(sweep.every(e=>e.stroke==='down'));
const returnStroke=guitarStrumCrossings({row:5,at:100},{row:1,at:200},false);
assert.deepEqual(returnStroke.map(e=>e.row),[4,3,2,1], 'no second attack on the reversing pivot');
assert.ok(returnStroke.every(e=>e.stroke==='up'));
assert.ok(guitarInputVelocity(3,20)>guitarInputVelocity(3,150));
assert.equal(guitarInputVelocity(6,0),112);
assert.equal(guitarInputRightFinger(0,'auto'),'p');
assert.equal(guitarInputRightFinger(5,'auto'),'a');
assert.equal(guitarInputRightFinger(2,'i'),'i');
for(const [name,grip] of Object.entries(GUITAR_INPUT_GRIPS)){
 const notes=grip.flatMap((fret,row)=>fret===null?[]:[{
  pitch:guitarPitchAtFret(GUITAR_STANDARD_TUNING[row],fret),stringMidi:GUITAR_STANDARD_TUNING[row]
 }]);
 assert.ok(rankGuitarFingerings(notes,{limit:1,difficulty:'advanced'}).shapes.length,'unplayable preset '+name);
}

const attacks=[],releases=[];
const engine=createGuitarInputOwnership(x=>attacks.push(x),x=>releases.push(x));
const finger={attackStyle:'finger',rightFinger:'i',guitarTechnique:'let-ring',at:20};
const a=engine.attack('one',5,0,finger);
const b=engine.attack('two',4,5,{...finger,attackStyle:'pick'});
assert.deepEqual([a.pitch,b.pitch],[64,64]);
assert.deepEqual([a.stringMidi,b.stringMidi],[64,59]);
assert.notEqual(a.id,b.id,'a same-MIDI unison is two physical voices');
assert.equal(a.rightFinger,'i');assert.equal(b.rightFinger,undefined,'pick metadata is not translated to a right-hand finger');
engine.releaseOwner('one',40);
assert.deepEqual(engine.active().map(n=>n.id),[b.id]);assert.equal(releases.length,1);
const c=engine.attack('three',4,7,{...finger,at:45});
assert.equal(releases[1].id,b.id,'new fret on a vibrating string rearticulates that string');
engine.releaseOwner('two',50);
assert.deepEqual(engine.active().map(n=>n.id),[c.id],'stale pointer-up cannot release the replacement');
engine.releaseAll(55,{damped:true});
assert.deepEqual(releases.at(-1),{id:c.id,at:55,damped:true});
engine.releaseAll(60,{damped:true});
assert.equal(releases.length,3,'duplicate damp cannot emit a second note-off');
const d=engine.attack('four',0,0,{...finger,at:65});
engine.releaseOwner('four',63,{cancelled:true});
assert.deepEqual(releases.at(-1),{id:d.id,at:65,cancelled:true},'release time never precedes its attack');
const old=engine.attack('late',1,0,{...finger,at:75});
const newer=engine.attack('interpolated-before-old',1,1,{...finger,at:72});
assert.equal(releases.at(-1).id,old.id);assert.equal(releases.at(-1).at,75);
assert.equal(newer.at,75,'an interpolated crossing cannot start before the voice it replaces');
assert.equal(engine.attack('bad',8,0,finger),undefined);
assert.equal(engine.attack('bad',2,20,finger),undefined);
console.log('PASS physical Guitar grip, strum crossings, timing, explicit attacks and string-owned release');

// Run the production pointer sampling against a deterministic audio-clock
// boundary. A motion within a string row is not an attack, but does locate
// the pointer more recently than the original touch during count-in.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm'), ts=require('typescript');
const surface=fs.readFileSync(path.join(__dirname,'../src/components/instruments/GuitarInput.vue'),'utf8');
const section=surface.slice(surface.indexOf('function strumSample('),surface.indexOf('function strumOne('));
assert.ok(section.includes('function strumUp('));
const traced=[];
const strumContacts=new Map();
const context={strumContacts,guitarStrumCrossings,strumRow:y=>y,time:e=>e.timeStamp,
 attack:(owner,row,fret,at,style,stroke,velocity)=>traced.push({row,fret,at,stroke,velocity}),
 engine:{releaseOwner(){}},ringTime:()=>650,ringOwner(){}};
vm.runInNewContext(ts.transpile(section),context);
const contact=()=>({owner:'touch',grip:GUITAR_INPUT_GRIPS.Open,style:{},swept:false,downAt:1740,last:{row:0,at:1740}});
const e=(clientY,timeStamp)=>({clientY,timeStamp,pointerId:1});
strumContacts.set(1,contact());
context.strumMove(e(0,2010));
assert.equal(traced.length,0,'movement within the same row does not trigger a note');
context.strumMove(e(2,2050));
assert.deepEqual(traced.map(a=>[a.row,a.at]),[[0,2010],[1,2030],[2,2050]]);
assert.ok(traced.every(a=>a.at>=2000&&a.velocity===112),'post-count-in swipe is not attributed to the earlier touch');
context.strumUp(e(2,2060));
assert.equal(traced.length,3,'release on the final row does not double-trigger');
traced.length=0;
strumContacts.set(1,contact());
context.strumMove(e(0,2020));
context.strumUp(e(0,2130));
assert.deepEqual(traced.map(a=>[a.row,a.at,a.stroke]),[[0,1740,undefined]],'single-row tap retains its original press time');
console.log('PASS strumming anchors to latest same-row motion without retiming a tap');
