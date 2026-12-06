const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createDomainLoader}=require('./load-domain.cjs');
const {practiceScore,recordPracticeBest}=createDomainLoader()('src/practiceScore.ts');

const target={startBeat:0,durationBeats:1,pitch:60};
const played={startBeat:0,durationBeats:.87,pitch:60,intonationCents:5};
const matched={kind:'matched',target,played,pitchMatches:true};
const wrong={kind:'matched',target,played:{...played,pitch:61},pitchMatches:false};
const missed={kind:'missed',target};
const unresolved={kind:'unresolved-repeat',target,played};
const extra={kind:'extra',played};

function memory(){
 let raw=null;
 let writes=0;
 return {
  getItem(){return raw;},
  setItem(_key,value){raw=value;writes++;},
  get writes(){return writes;},
 };
}

test('all five detection categories count; extras lower a matched score',()=>{
 assert.deepEqual(practiceScore([matched,wrong,missed,unresolved,extra]),{
  percent:20,matched:1,wrong:1,missed:1,unresolved:1,extra:1,expected:4,
 });
 assert.equal(practiceScore([matched,matched,extra]).percent,67);
 assert.equal(practiceScore([matched,matched]).percent,100);
 assert.equal(practiceScore([missed,missed]).percent,0);
 assert.equal(practiceScore([]).percent,null);
 assert.equal(practiceScore([extra]).percent,null);
});

test('first eligible result establishes a baseline; ties and lower takes preserve it; gains are percentage points',()=>{
 const storage=memory(),scope=['example','Violin II',60,[1,4]];
 const half=practiceScore([matched,wrong]),perfect=practiceScore([matched]),low=practiceScore([wrong]);
 assert.deepEqual(recordPracticeBest(storage,scope,half),{previousBest:null,best:50,delta:null,newBest:true,stored:true});
 assert.deepEqual(recordPracticeBest(storage,scope,half),{previousBest:50,best:50,delta:0,newBest:false,stored:true});
 assert.deepEqual(recordPracticeBest(storage,scope,low),{previousBest:50,best:50,delta:-50,newBest:false,stored:true});
 assert.equal(storage.writes,1);
 assert.deepEqual(recordPracticeBest(storage,scope,perfect),{previousBest:50,best:100,delta:50,newBest:true,stored:true});
 assert.equal(storage.writes,2);
});

test('best scores follow the exact comparable passage and settings, regardless of object key order',()=>{
 const storage=memory(),take=practiceScore([matched]),scope=['example',{tempo:92,notes:[[60,0,1],[62,1,.8]]}];
 recordPracticeBest(storage,scope,take);
 assert.equal(recordPracticeBest(storage,['example',{notes:[[60,0,1],[62,1,.8]],tempo:92}],take).previousBest,100);
 assert.equal(recordPracticeBest(storage,['example',{notes:[[60,0,1],[62,1,.8]],tempo:93}],take).previousBest,null);
 assert.equal(recordPracticeBest(storage,['example',{tempo:92,notes:[[60,0,1],[62,1,.81]]}],take).previousBest,null);
 assert.equal(recordPracticeBest(storage,['example',{tempo:92,notes:[[62,1,.8],[60,0,1]]}],take).previousBest,null);
 recordPracticeBest(storage,['example',undefined],take);
 assert.equal(recordPracticeBest(storage,['example',null],take).previousBest,null);
});

test('empty takes, takes with no targets and no-detection takes never establish a best',()=>{
 const storage=memory(),scope=['example'];
 for(const rows of [[],[missed],[unresolved],[extra]]){
  assert.deepEqual(recordPracticeBest(storage,scope,practiceScore(rows)),{
   previousBest:null,best:null,delta:null,newBest:false,stored:false,
  });
 }
 assert.equal(storage.writes,0);
 recordPracticeBest(storage,scope,practiceScore([matched]));
 assert.deepEqual(recordPracticeBest(storage,scope,practiceScore([missed])),{
  previousBest:100,best:100,delta:null,newBest:false,stored:true,
 });
});

test('missing, corrupt and blocked local storage never prevent reviewing a score',()=>{
 const take=practiceScore([matched]);
 assert.equal(recordPracticeBest(null,['example'],take).stored,false);
 const brokenRead={getItem(){throw Error('blocked');},setItem(){throw Error('must not try to write');}};
 assert.equal(recordPracticeBest(brokenRead,['example'],take).best,null);
 const storage=memory();
 storage.setItem('test','broken old content');
 assert.equal(recordPracticeBest(storage,['example'],practiceScore([matched,wrong])).best,50);
 const blockedWrite={getItem:storage.getItem,setItem(){throw Error('full');}};
 assert.deepEqual(recordPracticeBest(blockedWrite,['example'],take),{
  previousBest:50,best:50,delta:50,newBest:false,stored:false,
 });
 const cycle=[];cycle.push(cycle);
 assert.equal(recordPracticeBest(storage,cycle,take).stored,false);
});

test('the cache is versioned and bounded across many or unusually large passage keys',()=>{
 const storage=memory(),take=practiceScore([matched]);
 for(let i=0;i<80;i++)recordPracticeBest(storage,[i],take);
 const cache=JSON.parse(storage.getItem());
 assert.equal(cache.version,1);
 assert.ok(cache.entries.length<=60);
 assert.equal(recordPracticeBest(storage,[79],take).previousBest,100);
 assert.equal(recordPracticeBest(storage,[0],take).previousBest,null);
 const huge='a'.repeat(90_000);
 for(let i=0;i<6;i++)recordPracticeBest(storage,[i,huge],take);
 assert.ok(storage.getItem().length<=256_000);
 assert.equal(recordPracticeBest(storage,[5,huge],take).previousBest,100);
});
