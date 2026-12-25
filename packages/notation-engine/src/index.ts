/** Shared written-score timing in 480 ticks per quarter. The notation projection is
 * independent of playback gates and does not mutate authored musical events. */
export const NOTATION_CONTRACT_VERSION=1 as const;
export const NOTATION_TICKS_PER_QUARTER=480 as const;
const nominalValues:[number,string,number][]=[
 [1920,'whole',0],[1440,'half',1],[960,'half',0],[720,'quarter',1],
 [480,'quarter',0],[360,'eighth',1],[240,'eighth',0],[180,'16th',1],
 [120,'16th',0],[90,'32nd',1],[60,'32nd',0],[45,'64th',1],[30,'64th',0],[15,'128th',0]
];
export type RhythmPiece={at:number;ticks:number;type:string;dots:number;tupletBase?:string;tupletStart?:string;tupletEnd?:boolean};
export type NotationInterval={id:string;startTick:number;endTick:number};
export type NotationSegment=RhythmPiece&{sourceIds:readonly string[]};
export type NotationMeasurePlan={contractVersion:1;durationTicks:number;segments:NotationSegment[]};
export function normalizeNotationTick(beat:number):number{
 if(!Number.isFinite(beat))throw Error("Non-finite written timing");
 const tick=beat*480,exact=Math.round(tick/5)*5,binary=Math.round(tick/30)*30;
 // Keep exact binary 128ths, dotted 64ths and supported offset thirds.
 // An unrepresentable exact boundary is rejected by the measure planner.
 if(Math.abs(tick-exact)<.5)return exact;
 return binary;
}
function piecesBetween(from:number,to:number,points:readonly number[],triplet:boolean,grid=30):RhythmPiece[]|undefined{
 const cuts=[from,...points.filter(t=>t>from&&t<to),to],out:RhythmPiece[]=[];
 for(let i=0;i<cuts.length-1;i++){
  let at=cuts[i],left=(cuts[i+1]-at)*(triplet?1.5:1);
  while(left>0){
   const value=nominalValues.find(v=>v[0]<=left&&(!triplet||v[0]%3===0)&&
    (triplet||v[0]%grid===0));
   if(!value)return;
   const [length,type,dots]=value,ticks=length*(triplet?2/3:1);
   if(!Number.isInteger(ticks))return;
   out.push({at,ticks,type,dots});at+=ticks;left-=length;
  }
 }
 return out;
}
/** Find a complete partition of one measure. A tuplet is a balanced
 * 3:2 time region whose nominal contents total exactly three base notes.
 * Prefer fewer engraving pieces and avoid putting straight music in tuplets.
 * This handles mixed straight/triplet measures and larger quarter triplets. */
function planRhythmMeasure(duration:number,boundaries:readonly number[]):RhythmPiece[]{
 const points=[...new Set([0,duration,...boundaries.filter(t=>t>0&&t<duration)])].sort((a,b)=>a-b);
 const grid=points.some(t=>t%10!==0)?15:30;
 if(points.every(t=>t%grid===0))return piecesBetween(0,duration,points,false,grid)!;
 const states=new Map<number,{cost:number;pieces:RhythmPiece[]}>([[duration,{cost:0,pieces:[]}]]);
 const base:[number,string][]=[[15,'128th'],[30,'64th'],[60,'32nd'],[120,'16th'],[240,'eighth'],[480,'quarter'],[960,'half'],[1920,'whole']];
 for(let at=duration-grid;at>=0;at-=grid){
  let best:{cost:number;pieces:RhythmPiece[]}|undefined;
  const consider=(end:number,parts:RhythmPiece[]|undefined,extra:number)=>{
   const next=states.get(end);if(!next||!parts)return;
   const cost=parts.length+extra+next.cost;
   if(!best||cost<best.cost-1e-8)best={cost,pieces:[...parts,...next.pieces]};
  };
  const nextBoundary=points.find(t=>t>at)??duration;
  // Straight region stops at an event boundary or before a possible tuplet.
  for(let end=at+grid;end<=nextBoundary;end+=grid)consider(end,piecesBetween(at,end,points,false,grid),0.01);
  for(const [unit,type] of base){
   const end=at+unit*2;
   if(end>duration||!points.some(t=>t>at&&t<end&&t%grid!==0))continue;
   const parts=piecesBetween(at,end,points,true);if(!parts?.length)continue;
   for(const part of parts)part.tupletBase=type;
   parts[0].tupletStart=type;parts[parts.length-1].tupletEnd=true;
   // Prefer metrically aligned tuplets when otherwise equally readable.
   const cuts=[at,...points.filter(t=>t>at&&t<end),end];
   const straightIntervals=cuts.slice(1).filter((t,i)=>t%grid===0&&cuts[i]%grid===0).length;
   consider(end,parts,1+1.5*straightIntervals+(at%(unit*2)===0?0:.15));
  }
  if(best)states.set(at,best);
 }
 const result=states.get(0)?.pieces;
 if(!result)throw Error('Unsupported written rhythm: cannot form complete straight or 3:2 tuplet measure.');
 return result;
}

/** Inputs are already projected onto the integer timeline, clipped to one
 * measure and uniquely identified within the lane/staff. Source identities
 * travel with every sounding segment; empty sourceIds means a genuine rest.
 * No format, browser, score mutation, persistence or network dependency. */
export function planNotationMeasure(durationTicks:number,intervals:readonly NotationInterval[]):NotationMeasurePlan{
 if(!Number.isSafeInteger(durationTicks)||durationTicks<=0||durationTicks%30!==0)throw Error('Unsupported written measure length');
 const ids=new Set<string>();
 for(const event of intervals){
  if(!event.id||ids.has(event.id)||!Number.isSafeInteger(event.startTick)||!Number.isSafeInteger(event.endTick)||event.startTick<0||event.endTick>durationTicks||event.endTick<=event.startTick)
   throw Error('Invalid or collapsed notation interval');
  ids.add(event.id);
 }
 const boundaries=intervals.flatMap(n=>[n.startTick,n.endTick]);
 const pieces=planRhythmMeasure(durationTicks,boundaries);
 return {contractVersion:NOTATION_CONTRACT_VERSION,durationTicks,segments:pieces.map(piece=>({...piece,
  sourceIds:intervals.filter(n=>n.startTick<=piece.at&&n.endTick>=piece.at+piece.ticks).map(n=>n.id)}))};
}
/** Normalize one event once. Diagnostics retain timing deltas, not score data
 * or pitch. Callers must never quietly discard a collapsed written note. */
export function normalizeNotationInterval(startBeat:number,endBeat:number){
 const startTick=normalizeNotationTick(startBeat),endTick=normalizeNotationTick(endBeat);
 if(endTick<=startTick)throw Error('Written note collapses on supported notation grid; review timing before export.');
 const startDeltaTicks=startTick-startBeat*480,endDeltaTicks=endTick-endBeat*480;
 return {startTick,endTick,startDeltaTicks,endDeltaTicks,quantized:Math.abs(startDeltaTicks)>=.5||Math.abs(endDeltaTicks)>=.5};
}
