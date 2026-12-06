const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createDomainLoader}=require('./load-domain.cjs');
const {practiceTakePlaybackNotes,createPracticeTakePlayback}=createDomainLoader()('src/practiceTakeAudio.ts');

const score=[{pitch:69,startBeat:0,durationBeats:2,soundingDurationBeats:1.75}];
const take=[{pitch:69,startBeat:-.125,durationBeats:1.2,intonationCents:-12},{pitch:71,startBeat:2.35,durationBeats:1.3,intonationCents:18}];
test('comparison shares the count-in origin without quantizing the detected pitch or rhythm',()=>{
 const notes=practiceTakePlaybackNotes(score,take,'compare',-.125,4);
 assert.deepEqual(notes.map(n=>[n.lane,n.pitch,n.cents,n.beat]),[['score',69,0,0],['take',69,-12,-.125],['take',71,18,2.35]]);
 assert.equal(notes[0].duration,1.75);
 assert.ok(Math.abs(notes[1].duration-1.2)<1e-8);
 assert.deepEqual(practiceTakePlaybackNotes(score,take,'score',2,3),[]);
 assert.ok(Math.abs(practiceTakePlaybackNotes(score,take,'take',2,3)[0].duration-.65)<1e-8);
 assert.deepEqual(practiceTakePlaybackNotes(score,take,'score',1,2),[{lane:'score',pitch:69,cents:0,beat:1,duration:.75}]);
});

test('solo is centered; comparison has only one signal path per lane and shares a start time',()=>{
 const writes=[];
 const parameter=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){}});
 const node=()=>({connect(to){this.output=to},disconnect(){}});
 const destination=node();
 const ctx={destination,
  createStereoPanner:()=>({...node(),pan:parameter()}),
  createGain:()=>({...node(),gain:parameter()}),
  createOscillator:()=>({...node(),frequency:parameter(),start(at){
   writes.push({at,hz:this.frequency.value,pan:this.output.output.pan?.value??0});
  },stop(){}})
 };
 const play=createPracticeTakePlayback(ctx,'compare');
 play(practiceTakePlaybackNotes(score,take,'compare',-.125,4),2,-.125,.5,0,442);
 assert.deepEqual(writes.map(x=>[x.at,x.pan]),[[2.0625,-1],[2,1],[3.2375,1]]);
 assert.ok(Math.abs(writes[1].hz-(442*2**(-12/1200)))<1e-8);
 writes.length=0;
 createPracticeTakePlayback(ctx,'take')(practiceTakePlaybackNotes(score,take,'take',0,4),2,0,.5,0,442);
 assert.ok(writes.length===2&&writes.every(x=>x.pan===0));
});
