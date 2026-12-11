const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const {playBandoneonNote,stopBandoneonVoices,setBandoneonGain}=createDomainLoader()('src/bandoneonAudio.ts');

function mockAudio(){
 const ctx={currentTime:1,sampleRate:48000,gains:[],oscs:[],filters:[],waves:[]};
 const param=(value=0)=>({
  value,calls:[],
  setValueAtTime(value,time){this.calls.push(['set',value,time]);},
  linearRampToValueAtTime(value,time){this.calls.push(['linear',value,time]);},
  exponentialRampToValueAtTime(value,time){this.calls.push(['exponential',value,time]);},
  cancelScheduledValues(time){this.calls.push(['cancel',time]);}
 });
 const node=()=>({links:[],connect(dst){this.links.push(dst);},disconnect(){this.disconnected=true;}});
 ctx.destination=node();
 ctx.createPeriodicWave=(real,imag,options)=>{const wave={real,imag,options};ctx.waves.push(wave);return wave;};
 ctx.createGain=()=>{const gain=Object.assign(node(),{gain:param(1)});ctx.gains.push(gain);return gain;};
 ctx.createBiquadFilter=()=>{const filter=Object.assign(node(),{frequency:param(),Q:param()});ctx.filters.push(filter);return filter;};
 ctx.createOscillator=()=>{
  const osc=Object.assign(node(),{frequency:param(),starts:[],stops:[],
   setPeriodicWave(wave){this.wave=wave;},
   start(at){this.starts.push(at);},stop(at){this.stops.push(at);}
  });
  ctx.oscs.push(osc);return osc;
 };
 return ctx;
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const normal=(options={})=>({pitch:69,velocity:80,durationSeconds:.5,...options});

{
 const ctx=mockAudio(),destination=ctx.createGain();
 assert.ok(playBandoneonNote(ctx,'Bandoneon I',normal(),1.2,{referenceHz:442,destination}));
 const [a,b]=ctx.oscs;
 assert.equal(a.frequency.calls[0][1],442);
 assert.equal(b.frequency.calls[0][1],884);
 assert.notEqual(a.wave,b.wave);
 assert.equal(a.wave.imag[0],0);
 assert.equal(a.wave.real[0],0);
 assert.ok(a.wave.options.disableNormalization);
 assert.deepEqual(a.starts,[1.2]);
 assert.deepEqual(a.stops,b.stops);
 assert.ok(a.stops[0]>1.7&&a.stops[0]<1.81);
 assert.deepEqual(ctx.gains[1].links,[destination]);
 playBandoneonNote(ctx,'Bandoneon I',normal({durationSeconds:3}),3);
 assert.equal(ctx.waves.length,2);
 assert.equal(ctx.oscs.length,4);
 for(const i of [0,1])assert.equal(ctx.oscs[i].wave,ctx.oscs[2+i].wave);
 console.log('PASS short and long notes use the same two cached freely vibrating octave reeds');
}

{
 const left=mockAudio(),right=mockAudio();
 playBandoneonNote(left,'Bandoneon I',normal({pitch:60,velocity:64}),2,{hand:'left'});
 playBandoneonNote(right,'Bandoneon I',normal({pitch:60,velocity:64}),2,{hand:'right'});
 assert.equal(left.filters[0].type,'lowpass');
 assert.ok(left.filters[0].frequency.calls[0][1]<right.filters[0].frequency.calls[0][1]);
 assert.ok(left.gains[1].gain.value>right.gains[1].gain.value);
 assert.ok(left.gains[2].gain.value<right.gains[2].gain.value);
 console.log('PASS the same pitch can have a mellower left-hand or brighter right-hand color');
}

{
 const ctx=mockAudio();
 playBandoneonNote(ctx,'Bandoneon I',normal({velocity:39,endVelocity:110,durationSeconds:2,slideTo:72}),1.5);
 const envelope=ctx.gains[3].gain.calls;
 assert.equal(envelope[0][1],0);
 assert.ok(envelope[3][1]>envelope[2][1]);
 const filter=ctx.filters[0].frequency.calls;
 assert.ok(filter[1][1]>filter[0][1]);
 const [a,b]=ctx.oscs.map(o=>o.frequency.calls);
 assert.equal(a.length,3);
 assert.equal(a.at(-1)[0],'exponential');
 close(a.at(-1)[1]*2,b.at(-1)[1]);
 assert.equal(a.at(-1)[2],3.5);
 assert.equal(a.at(-1)[2],b.at(-1)[2]);
 console.log('PASS pressure swells add loudness and brightness; pitch contours preserve the octave');
}

{
 const ctx=mockAudio();
 const act=playBandoneonNote(ctx,'Bandoneon I',normal(),1.1,{held:true,gainDb:-6});
 playBandoneonNote(ctx,'Bandoneon II',normal(),5,{held:true});
 assert.deepEqual(ctx.oscs.map(o=>o.stops.length),[0,0,0,0]);
 const firstOutput=ctx.gains[0];
 assert.ok(firstOutput.gain.value>.5&&firstOutput.gain.value<.51);
 ctx.currentTime=1.3;
 setBandoneonGain(ctx,'Bandoneon I',0);
 assert.equal(firstOutput.gain.calls.at(-1)[1],1);
 assert.deepEqual(ctx.gains[4].gain.calls,[]);
 act.release();
 assert.ok(ctx.oscs[0].stops[0]>1.34&&ctx.oscs[0].stops[0]<1.36);
 assert.equal(ctx.gains[3].gain.calls.at(-1)[1],0);
 stopBandoneonVoices(ctx,instrument=>instrument==='Bandoneon II');
 assert.ok(ctx.oscs[2].stops[0]<ctx.oscs[2].starts[0]);
 assert.deepEqual(ctx.gains[4].gain.calls.at(-1),['set',0,1.3]);
 for(const osc of ctx.oscs)osc.onended();
 for(const n of [...ctx.oscs,...ctx.gains,...ctx.filters])assert.equal(n.disconnected,true);
 setBandoneonGain(ctx,'Bandoneon I',6);
 assert.equal(firstOutput.gain.calls.at(-1)[1],1);
 console.log('PASS held notes release smoothly, part gain is isolated, and cancelling future notes cleans up');
}

{
 const ctx=mockAudio(),other=mockAudio();
 const gesture={kind:'portamento',contour:'up',points:[{pitch:60,at:0},{pitch:63,at:1}],tremolo:true};
 playBandoneonNote(ctx,'Bandoneon I',normal({pitch:60,durationSeconds:1,gesture}),2);
 playBandoneonNote(other,'Bandoneon I',normal(),3,{held:true});
 const pressure=ctx.gains.at(-1).gain.calls;
 assert.ok(pressure.some(p=>p[1]===.67));
 assert.equal(ctx.oscs.length,2);
 stopBandoneonVoices(ctx);
 assert.deepEqual(other.oscs.map(o=>o.stops.length),[0,0]);
 stopBandoneonVoices(other);
 assert.ok(other.oscs.every(o=>o.stops[0]<o.starts[0]));
 assert.equal(playBandoneonNote(ctx,'Bandoneon I',normal({pitch:NaN}),3),undefined);
 assert.equal(playBandoneonNote(ctx,'Bandoneon I',normal({durationSeconds:-1}),3),undefined);
 console.log('PASS bellows shake changes pressure instead of reed tuning and stop respects audio contexts');
}

{
 const soft=mockAudio(),hard=mockAudio();
 playBandoneonNote(soft,'Bandoneon I',normal(),2,{pressure:.5});
 playBandoneonNote(hard,'Bandoneon I',normal({bellowsShake:10,bellowsQuickRelease:true}),2,{pressure:1.25});
 const attack=ctx=>ctx.gains[3].gain.calls[1][1];
 assert.ok(attack(hard)>attack(soft)*2);
 assert.ok(hard.filters[0].frequency.calls[0][1]>soft.filters[0].frequency.calls[0][1]);
 assert.deepEqual(hard.oscs[0].frequency.calls,soft.oscs[0].frequency.calls,'shake does not wobble pitch');
 assert.ok(hard.oscs[0].stops[0]<2.52,'old reeds end before the planned reattack');
 close(hard.gains.at(-1).gain.calls[1][2],2.05);
 console.log('PASS explicit pressure, shake rate and rapid reversal release');
}

{
 const natural=mockAudio(),short=mockAudio(),knee=mockAudio(),drag=mockAudio();
 playBandoneonNote(natural,'Bandoneon I',normal(),2);
 playBandoneonNote(short,'Bandoneon I',normal({bellowsAttack:'short'}),2,{held:true});
 playBandoneonNote(knee,'Bandoneon I',normal({bellowsAttack:'knee'}),2);
 playBandoneonNote(drag,'Bandoneon I',normal({bellowsAttack:'arrastre'}),2);
 assert.ok(short.oscs[0].stops[0]<2.08);
 const naturalLevel=natural.gains[3].gain.calls,kneeLevel=knee.gains[3].gain.calls,dragLevel=drag.gains[3].gain.calls;
 assert.ok(kneeLevel[1][1]>naturalLevel[1][1]&&kneeLevel[1][2]<naturalLevel[1][2]);
 assert.ok(dragLevel[1][1]<naturalLevel[1][1]&&dragLevel[2][1]>naturalLevel[1][1]&&dragLevel[2][2]>naturalLevel[1][2]);
 assert.deepEqual(drag.oscs[0].frequency.calls,natural.oscs[0].frequency.calls);
 console.log('PASS Short tap, knee bounce and arrastre have distinct pressure envelopes without pitch slides');
}

{
 const ctx=mockAudio();
 const curve=[{at:0,pressure:.75},{at:.5,pressure:.45},{at:1,pressure:1.35}];
 playBandoneonNote(ctx,'Bandoneon I',normal({durationSeconds:2,bellowsPressureCurve:curve}),2.1);
 const pressure=ctx.gains[4].gain.calls;
 assert.deepEqual(pressure[0],['set',1,2.1]);
 close(pressure[1][2],3.1);close(pressure[1][1],.6);
 close(pressure[2][2],4.1);close(pressure[2][1],1.8);
 assert.ok(ctx.filters[0].frequency.calls[1][1]<ctx.filters[0].frequency.calls[0][1]);
 assert.ok(ctx.filters[0].frequency.calls[2][1]>ctx.filters[0].frequency.calls[0][1]);
 const live=mockAudio();
 const voice=playBandoneonNote(live,'Bandoneon I',normal(),2,{pressure:1,held:true});
 live.currentTime=2.2;
 setBandoneonGain(live,'Bandoneon I',-6);
 const gainCalls=live.gains[0].gain.calls.slice();
 voice.setPressure(1.35);
 assert.deepEqual(live.gains[0].gain.calls,gainCalls,'live pressure must not overwrite part mix');
 close(live.gains[4].gain.calls.at(-1)[1],1.35);
 voice.setPressure(999);
 close(live.gains[4].gain.calls.at(-1)[1],1.35);
 console.log('PASS recorded airflow ramps replay without pitch wobble, and live pressure preserves mix gain');
}

{
 const ctx=mockAudio();
 const earlier=playBandoneonNote(ctx,'Bandoneon I',normal(),1.1,{held:true,pressure:.5});
 const later=playBandoneonNote(ctx,'Bandoneon I',normal(),1.4,{held:true,pressure:1.5});
 ctx.currentTime=1.7;
 setBandoneonGain(ctx,'Bandoneon I',-6);
 const output=ctx.gains.filter(g=>g.links[0]===ctx.destination);
 assert.equal(output.length,2);
 const levelBefore=output.map(g=>g.gain.calls.slice());
 earlier.setPressure(1);
 later.setPressure(1);
 const firstReedLevel=ctx.gains[3].gain.calls[2][1];
 const secondReedLevel=ctx.gains[8].gain.calls[2][1];
 const firstAirflow=ctx.gains[4].gain.calls.at(-1)[1];
 const secondAirflow=ctx.gains[9].gain.calls.at(-1)[1];
 close(firstAirflow,2);close(secondAirflow,2/3);
 close(firstReedLevel*firstAirflow,secondReedLevel*secondAirflow);
 assert.notEqual(ctx.filters[0].frequency.calls[0][1],ctx.filters[1].frequency.calls[0][1],'the original pressure controls the first attack');
 close(ctx.filters[0].frequency.calls.at(-1)[1],ctx.filters[1].frequency.calls.at(-1)[1]);
 assert.deepEqual(ctx.oscs[0].frequency.calls.map(x=>x[1]),ctx.oscs[2].frequency.calls.map(x=>x[1]),'pressure does not retune either reed');
 assert.deepEqual(output.map(g=>g.gain.calls),levelBefore,'shared pressure leaves all part mixer settings intact');
 console.log('PASS staggered held reeds converge to the same absolute pressure independently of attack pressure');
}

{
 const ctx=mockAudio();
 playBandoneonNote(ctx,'Bandoneon I',normal({pitch:45}),2,{hand:'left',direction:'pull'});
 playBandoneonNote(ctx,'Bandoneon I',normal({pitch:45}),3,{hand:'left',direction:'push'});
 playBandoneonNote(ctx,'Bandoneon I',normal({pitch:45}),4,{hand:'left',direction:'push'});
 assert.equal(ctx.waves.length,4,'cache at most two reed pairs per context');
 assert.notEqual(ctx.oscs[0].wave,ctx.oscs[2].wave);
 assert.equal(ctx.oscs[2].wave,ctx.oscs[4].wave);
 const octave=ctx.gains[2].gain.calls;
 assert.ok(octave[1][1]>octave[0][1]*2);
 assert.ok(octave[1][2]>2.015&&octave[1][2]<2.055,'second reed blooms after the note begins');
 assert.deepEqual(ctx.oscs[0].frequency.calls.map(p=>p[1]),ctx.oscs[2].frequency.calls.map(p=>p[1]),'push/pull changes color, not pitch');
 assert.equal(ctx.oscs.length,6,'still two oscillators per written pitch');
 console.log('PASS pull/push have distinct reusable reed pairs and a delayed upper reed bloom');
}

{
 const play=(pitch,duration,opts={},extra={})=>{
  const ctx=mockAudio();
  playBandoneonNote(ctx,'Bandoneon I',normal({pitch,durationSeconds:duration,...extra}),2,{hand:'right',...opts});
  return ctx.filters[0].frequency.calls;
 };
 const [attack,settle]=play(82,.095);
 assert.ok(attack[1]>1.6*settle[1],'the upper range opens up briefly');
 assert.ok(settle[2]>2.04&&settle[2]<2.095,'edge falls away before release');
 close(settle[1],play(82,.5)[0][1]);
 assert.deepEqual(play(57,.095),play(57,.5),'bass tone does not get the treble accent');
 assert.deepEqual(play(82,.095,{held:true}),play(82,.5),'ordinary held touch does not predict the eventual duration');
 assert.ok(play(82,.5,{held:true},{bellowsAttack:'short'})[0][1]>settle[1],'explicit short taps get the same treatment');
 console.log('PASS short treble has a brighter edge without changing bass or sustained notes');
}

{
 const verify=(pitch,hand)=>{
  const ctx=mockAudio();
  playBandoneonNote(ctx,'Bandoneon I',normal({pitch}),2,{hand});
  const [on,peak,steady]=ctx.gains[3].gain.calls;
  assert.equal(on[2],2);
  assert.ok(peak[2]>2.004&&peak[2]<2.016,'a quick ramp, not an instantaneous click');
  assert.ok(peak[1]>steady[1]*1.17&&peak[1]<steady[1]*1.27);
  assert.ok(steady[2]<2.051,'the accent is limited to the onset');
 };
 verify(45,'left');
 verify(81,'right');
 console.log('PASS both registers speak promptly and settle back to their held level');
}

{
 const detached=mockAudio(),sustained=mockAudio();
 playBandoneonNote(detached,'Bandoneon I',normal({durationSeconds:.22,bandoneonArticulationSeconds:.11,bandoneonDetached:true}),2);
 playBandoneonNote(sustained,'Bandoneon I',normal({durationSeconds:.10,bandoneonArticulationSeconds:.52}),2);
 const shortEnv=detached.gains[3].gain.calls,longEnv=sustained.gains[3].gain.calls;
 assert.ok(shortEnv.at(-2)[1]<shortEnv[2][1]*.5,'detached note falls away after its crest');
 close(shortEnv.at(-1)[2]-shortEnv.at(-2)[2],.007);
 close(longEnv.at(-1)[2]-longEnv.at(-2)[2],.052);
 console.log('PASS slowed detached note stays dry; cropped sustain keeps its original decay');
}

{
 const low=mockAudio(),right=mockAudio(),quiet=mockAudio();
 playBandoneonNote(low,'Bandoneon I',normal({pitch:38}),2,{hand:'left',pressure:1.28});
 playBandoneonNote(right,'Bandoneon I',normal({pitch:38}),2,{hand:'right',pressure:1.28});
 playBandoneonNote(quiet,'Bandoneon I',normal({pitch:38}),2,{hand:'left',pressure:.48});
 assert.equal(low.oscs.length,2);
 assert.ok(low.gains[2].gain.calls.length>right.gains[2].gain.calls.length,'uneven reed opening is confined to the low left hand');
 assert.ok(low.gains[2].gain.calls.at(-1)[1]>quiet.gains[2].gain.calls.at(-1)[1]*1.3);
 assert.deepEqual(low.oscs.map(o=>o.frequency.calls),quiet.oscs.map(o=>o.frequency.calls));
 console.log('PASS bass reed texture follows pressure without changing the tuned frequencies');
}

{
 const ctx=mockAudio();
 const p=options=>playBandoneonNote(ctx,'Bandoneon I',normal({pitch:38}),2,options);
 p({hand:'left'});p({hand:'right'});p({hand:'left'});
 const [bass,upper,ordinary,sharedUpper,cachedBass]=ctx.oscs.map(o=>o.wave);
 assert.equal(upper,sharedUpper);
 assert.equal(bass,cachedBass);
 assert.equal(bass.imag[1],ordinary.imag[1]);
 for(const h of [4,6,8,10])assert.ok(bass.imag[h]>ordinary.imag[h],'higher partial '+h+' gains energy');
 console.log('PASS bass low-reed overtones add definition without moving its fundamental');
}
