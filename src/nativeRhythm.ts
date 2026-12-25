/** Native score timing in 480 ticks per quarter. The export projection is
 * independent of playback gates and does not mutate authored musical events. */
const nominalValues:[number,string,number][]=[
 [1920,'whole',0],[1440,'half',1],[960,'half',0],[720,'quarter',1],
 [480,'quarter',0],[360,'eighth',1],[240,'eighth',0],[180,'16th',1],
 [120,'16th',0],[90,'32nd',1],[60,'32nd',0],[30,'64th',0],[15,'128th',0]
];
export type NativePiece={at:number;ticks:number;type:string;dots:number;tupletStart?:string;tupletEnd?:boolean};
export function nativeRhythmTick(beat:number):number{
 const tick=beat*480,third=Math.round(tick/20)*20,binary=Math.round(tick/30)*30;
 // Exact thirds (including sixteenth triplets) are notation, not jitter.
 if(Math.abs(tick-third)<.5&&third%30!==0)return third;
 if(Math.abs(tick-binary)<.5)return binary;
 return Math.round(tick/60)*60;
}
function piecesBetween(from:number,to:number,points:readonly number[],triplet:boolean):NativePiece[]|undefined{
 const cuts=[from,...points.filter(t=>t>from&&t<to),to],out:NativePiece[]=[];
 for(let i=0;i<cuts.length-1;i++){
  let at=cuts[i],left=(cuts[i+1]-at)*(triplet?1.5:1);
  while(left>0){
   const value=nominalValues.find(v=>v[0]<=left&&(!triplet||v[0]%3===0)&&
    (triplet||v[0]%30===0));
   if(!value)return;
   const [length,type,dots]=value,ticks=length*(triplet?2/3:1);
   if(!Number.isInteger(ticks))return;
   out.push({at,ticks,type,dots});at+=ticks;left-=length;
  }
 }
 return out;
}
/** Find a complete partition of one measure. A native tuplet is a balanced
 * 3:2 time region whose nominal contents total exactly three base notes.
 * Prefer fewer engraving pieces and avoid putting straight music in tuplets.
 * This handles mixed straight/triplet measures and larger quarter triplets. */
export function planNativeMeasure(duration:number,boundaries:readonly number[]):NativePiece[]{
 const points=[...new Set([0,duration,...boundaries.filter(t=>t>0&&t<duration)])].sort((a,b)=>a-b);
 if(points.every(t=>t%30===0))return piecesBetween(0,duration,points,false)!;
 const states=new Map<number,{cost:number;pieces:NativePiece[]}>([[duration,{cost:0,pieces:[]}]]);
 const base:[number,string][]=[[30,'64th'],[60,'32nd'],[120,'16th'],[240,'eighth'],[480,'quarter'],[960,'half'],[1920,'whole']];
 for(let at=duration-30;at>=0;at-=30){
  let best:{cost:number;pieces:NativePiece[]}|undefined;
  const consider=(end:number,parts:NativePiece[]|undefined,extra:number)=>{
   const next=states.get(end);if(!next||!parts)return;
   const cost=parts.length+extra+next.cost;
   if(!best||cost<best.cost-1e-8)best={cost,pieces:[...parts,...next.pieces]};
  };
  const nextBoundary=points.find(t=>t>at)??duration;
  // Straight region stops at an event boundary or before a possible tuplet.
  for(let end=at+30;end<=nextBoundary;end+=30)consider(end,piecesBetween(at,end,points,false),0.01);
  for(const [unit,type] of base){
   const end=at+unit*2;
   if(end>duration||!points.some(t=>t>at&&t<end&&t%30!==0))continue;
   const parts=piecesBetween(at,end,points,true);if(!parts?.length)continue;
   parts[0].tupletStart=type;parts[parts.length-1].tupletEnd=true;
   // Prefer metrically aligned tuplets when otherwise equally readable.
   const cuts=[at,...points.filter(t=>t>at&&t<end),end];
   const straightIntervals=cuts.slice(1).filter((t,i)=>t%30===0&&cuts[i]%30===0).length;
   consider(end,parts,1+1.5*straightIntervals+(at%(unit*2)===0?0:.15));
  }
  if(best)states.set(at,best);
 }
 const result=states.get(0)?.pieces;
 if(!result)throw Error('Native MuseScore cannot represent this rhythmic measure; export MusicXML instead.');
 return result;
}
export function nativeDurationXml(piece:NativePiece){
 return (piece.dots?`<dots>${piece.dots}</dots>`:'')+`<durationType>${piece.type}</durationType>`;
}
export function nativeTupletStart(piece:NativePiece){
 return piece.tupletStart?`<Tuplet><normalNotes>2</normalNotes><actualNotes>3</actualNotes><baseNote>${piece.tupletStart}</baseNote></Tuplet>`:'';
}
