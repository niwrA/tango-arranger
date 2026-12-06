const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createDomainLoader}=require('./load-domain.cjs');
const {practiceTakePlaybackNotes,createPracticeTakePlayback,schedulePracticeTakeClick}=createDomainLoader()('src/practiceTakeAudio.ts');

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

test('comparison routes score left and take right, without a second path or an altered start time',()=>{
 const writes=[],mergers=[];
 const parameter=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){}});
 const node=()=>({connections:[],connect(to,output=0,input=0){this.connections.push({to,output,input})},disconnect(){}});
 const destination=node();
 const ctx={destination,
  createChannelMerger(inputs){
   const merger={...node(),inputs};
   mergers.push(merger);
   return merger;
  },
  createGain:()=>({...node(),gain:parameter()}),
  createOscillator:()=>({...node(),frequency:parameter(),start(at){
   assert.equal(this.connections.length,1);
   const routes=this.connections[0].to.connections;
   assert.equal(routes.length,1);
   writes.push({at,hz:this.frequency.value,...routes[0]});
  },stop(){}})
 };
 const play=createPracticeTakePlayback(ctx,'compare');
 play(practiceTakePlaybackNotes(score,take,'compare',-.125,4),2,-.125,.5,0,442);
 assert.equal(mergers.length,1);
 const [stereo]=mergers;
 assert.equal(stereo.inputs,2);
 assert.deepEqual(stereo.connections,[{to:destination,output:0,input:0}]);
 assert.ok(writes.every(x=>x.to===stereo&&x.output===0));
 assert.deepEqual(writes.map(x=>[x.at,x.input]),[[2.0625,0],[2,1],[3.2375,1]]);
 assert.ok(Math.abs(writes[1].hz-(442*2**(-12/1200)))<1e-8);
 writes.length=0;
 for(const mode of ['score','take']){
  createPracticeTakePlayback(ctx,mode)(practiceTakePlaybackNotes(score,take,mode,0,4),2,0,.5,0,442);
 }
 schedulePracticeTakeClick(ctx,2,true);
 assert.equal(mergers.length,1);
 assert.equal(writes.length,4);
 assert.ok(writes.every(x=>x.to===destination&&x.input===0&&x.output===0));
});
