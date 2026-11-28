const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const source=fs.readFileSync('src/voicePracticePitch.ts','utf8');
const module_={exports:{}};
new Function('module','exports',ts.transpileModule(source,{compilerOptions:{
 target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,
}}).outputText)(module_,module_.exports);
const {VoiceSustainPitch,VOICE_DEFAULT_TOLERANCE,isVoiceLegatoTransition}=module_.exports;
function run(pitch,tolerance=VOICE_DEFAULT_TOLERANCE){
 const tracker=new VoiceSustainPitch(),result=[];
 for(let t=0;t<=1900;t+=t%3===1?36:50)result.push({t,...tracker.sample(t,pitch(t),tolerance)});
 return result;
}
const sustained=frames=>frames.find(f=>f.heldMs>=1000);
const vibrato=(t,center=0)=>center+64*Math.sin(2*Math.PI*5*t/1000);
const sung=run(t=>vibrato(t));
assert.equal(sung[3].center,null);
assert.ok(sustained(sung));
assert.ok(sustained(sung).t>=1000);
assert.ok(Math.abs(sustained(sung).center)<12);
assert.ok(sustained(run(()=>31)));
assert.ok(!sustained(run(()=>38)));
assert.ok(sustained(run(()=>38,42)));
assert.ok(!sustained(run(()=>45,42)));
assert.ok(sustained(run(()=>45,48)));
assert.ok(!sustained(run(()=>51,48)));
for(const pitch of [-100,100,1200]){
 assert.ok(run(()=>pitch,48).every(f=>f.differentNote&&!f.heldMs));
}
assert.ok(!sustained(run(t=>t<950?-52:52)));
assert.ok(!sustained(run(t=>t<500||t>900?vibrato(t):null)));
const broken=run(t=>t>=500&&t<=570?null:0);
assert.ok(sustained(broken).t>=1100); // A brief break may preserve the attempt but doesn't count toward it.
assert.ok(run(t=>t<110||t>240?null:0).every(f=>f.heldMs===0));
assert.ok(sustained(run(t=>t<100?70:vibrato(t)))); // A brief scoop can settle onto the note.
console.log('Voice practice pitch center, leniency and voiced duration passed.');
assert.ok(isVoiceLegatoTransition(80,-20,35));
assert.ok(isVoiceLegatoTransition(-65,35,35));
assert.ok(!isVoiceLegatoTransition(64,-36,35));
assert.ok(!isVoiceLegatoTransition(30,30,35));
assert.ok(!isVoiceLegatoTransition(27,33,35));
