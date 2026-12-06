import type {LearnTakeRow} from './learnTake';
import {feedbackStatus} from './practiceFeedbackTimeline';

/**
 * Basic note-detection score. Each expected note and each extra detection
 * contributes one opportunity; only pitch-matched detections earn credit.
 * Timing, release and intonation remain separate feedback.
 */
export function practiceScore(rows:readonly LearnTakeRow[]){
 let matched=0,wrong=0,missed=0,unresolved=0,extra=0;
 for(const row of rows){
  switch(feedbackStatus(row)){
   case 'correct':matched++;break;
   case 'wrong':wrong++;break;
   case 'missed':missed++;break;
   case 'unresolved-repeat':unresolved++;break;
   case 'extra':extra++;break;
  }
 }
 const expected=matched+wrong+missed+unresolved;
 const percent=expected?Math.round(100*matched/(expected+extra)):null;
 return {percent,matched,wrong,missed,unresolved,extra,expected};
}

type PracticeBest={
 previousBest:number|null;
 best:number|null;
 delta:number|null;
 newBest:boolean;
 stored:boolean;
};
type BestEntry=[scope:string,percent:number];
type BestStorage=Pick<Storage,'getItem'|'setItem'>;

const version=1;
const storageKey='tango-arranger.practice-best.v1';
const maxScopeChars=96_000;
const maxCacheChars=256_000;
const maxEntries=60;

/** An exact, deterministic key, not a lossy hash or a user-visible name. */
function scopeKey(scope:readonly unknown[]):string{
 const ancestors=new Set<object>();
 function canonical(value:unknown,depth:number):string{
  if(depth>16)throw new TypeError('Practice score scope is too deeply nested.');
  if(value===undefined)return 'u';
  if(value===null)return 'null';
  if(typeof value==='boolean')return String(value);
  if(typeof value==='number'&&Number.isFinite(value))return Object.is(value,-0)?'-0':String(value);
  if(typeof value==='string'&&value.length<=maxScopeChars)return JSON.stringify(value);
  if(typeof value!=='object'||ancestors.has(value))throw new TypeError('Invalid practice score scope.');
  const proto=Object.getPrototypeOf(value);
  if(!Array.isArray(value)&&proto!==Object.prototype&&proto!==null)throw new TypeError('Invalid practice score scope.');
  if(Array.isArray(value)&&value.length>maxScopeChars)throw new TypeError('Practice score scope is too large.');
  ancestors.add(value);
  const encoded=Array.isArray(value)
   ?'['+Array.from({length:value.length},(_,i)=>Object.hasOwn(value,i)?canonical(value[i],depth+1):'h').join(',')+']'
   :'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical((value as Record<string,unknown>)[key],depth+1)).join(',')+'}';
  ancestors.delete(value);
  if(encoded.length>maxScopeChars)throw new TypeError('Practice score scope is too large.');
  return encoded;
 }
 return canonical(scope,0);
}

const validPercent=(value:unknown):value is number=>
 typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=100;
function decodeCache(raw:string|null):BestEntry[]{
 if(!raw||raw.length>maxCacheChars)return [];
 try{
  const cache=JSON.parse(raw);
  if(cache?.version!==version||!Array.isArray(cache.entries))return [];
  const seen=new Set<string>();
  return cache.entries.filter((entry:unknown):entry is BestEntry=>{
   if(!Array.isArray(entry)||entry.length!==2||typeof entry[0]!=='string'||entry[0].length>maxScopeChars||
    !validPercent(entry[1])||seen.has(entry[0]))return false;
   seen.add(entry[0]);
   return true;
  }).slice(0,maxEntries);
 }catch{return [];}
}

/**
 * Compare against earlier eligible takes with the same scope. Storage is
 * optional and failure never prevents seeing the score or listening back.
 */
export function recordPracticeBest(storage:BestStorage|null,scope:readonly unknown[],result:ReturnType<typeof practiceScore>):PracticeBest{
 const unavailable:PracticeBest={previousBest:null,best:null,delta:null,newBest:false,stored:false};
 if(!storage)return unavailable;
 let key:string,entries:BestEntry[];
 try{
  key=scopeKey(scope);
  entries=decodeCache(storage.getItem(storageKey));
 }catch{return unavailable;}
 const previousBest=entries.find(entry=>entry[0]===key)?.[1]??null;
 const score=result.percent;
 const eligible=result.expected>0&&result.matched+result.wrong+result.extra>0&&validPercent(score);
 const delta=eligible&&previousBest!==null?score-previousBest:null;
 const prior={previousBest,best:previousBest,delta,newBest:false,stored:previousBest!==null};
 if(!eligible||(previousBest!==null&&score<=previousBest))return prior;

 const combined:BestEntry[]=[[key,score],...entries.filter(entry=>entry[0]!==key)];
 const next=combined.slice(0,maxEntries);
 let encoded=JSON.stringify({version,entries:next});
 while(encoded.length>maxCacheChars&&next.length>1){
  next.pop();
  encoded=JSON.stringify({version,entries:next});
 }
 if(encoded.length>maxCacheChars)return {...prior,stored:false};
 try{storage.setItem(storageKey,encoded);}
 catch{return {...prior,stored:false};}
 return {previousBest,best:score,delta,newBest:true,stored:true};
}
