import type {TangoGesture} from './tangoGestures';
import {GUITAR_STANDARD_TUNING,guitarPitchAtFret,type GuitarStringMidi,type GuitarSetup} from './guitarFretboard';

export type GuitarAttackStyle='pick'|'finger';
export type GuitarInputFinger='p'|'i'|'m'|'a';
export type GuitarInputTechnique='pluck'|'damp'|'let-ring';
export type GuitarInputStroke='down'|'up';
export type GuitarInputAttack={
 id:string;pitch:number;stringMidi:GuitarStringMidi;fret:number;at:number;
 attackStyle:GuitarAttackStyle;rightFinger?:GuitarInputFinger;stroke?:GuitarInputStroke;
 guitarTechnique?:GuitarInputTechnique;velocity?:number;guitarCaptureSetup?:GuitarSetup;liveMotion?:true;
};
export type GuitarInputRelease={id:string;at:number;cancelled?:boolean;damped?:boolean;guitarGesture?:TangoGesture};
export type GuitarInputGrip=readonly [number|null,number|null,number|null,number|null,number|null,number|null];
type AttackDetails=Omit<GuitarInputAttack,'id'|'pitch'|'stringMidi'|'fret'>;

/** Standard low-to-high string order also defines a downstroke. These are
 * established open-position shapes, not inferred hand/finger annotations. */
export const GUITAR_INPUT_GRIPS={
 Em:[0,2,2,0,0,0],
 Am:[null,0,2,2,1,0],
 Dm:[null,null,0,2,3,1],
 C:[null,3,2,0,1,0],
 G:[3,2,0,0,0,3],
 Open:[0,0,0,0,0,0]
} as const satisfies Record<string,GuitarInputGrip>;

/** Safari may provide an epoch timestamp. Translate only when its time origin
 * matches this page; otherwise use arrival time. Never read pressure as force. */
export function guitarInputTimestamp(timestamp:number,now:number,timeOrigin?:number):number{
 const monotonic=timestamp>1e10&&Number.isFinite(timeOrigin)?timestamp-timeOrigin!:timestamp;
 return Number.isFinite(monotonic)&&monotonic>0&&monotonic<=now+20?Math.min(now,monotonic):now;
}
export function guitarInputVelocity(rows:number,elapsedMs:number):number{
 const rate=Math.abs(rows)/Math.max(8,elapsedMs)*1000;
 return Math.round(Math.max(56,Math.min(112,59+rate*1.4)));
}
export type GuitarStrumCrossing={row:number;at:number;stroke:GuitarInputStroke;velocity:number};
/** Gesture delivery can skip several rows in one frame. Emit every crossed
 * string in chronological order, interpolated between observed samples.
 * The first movement sounds its starting string; reversals do not double
 * attack the pivot string. */
export function guitarStrumCrossings(last:{row:number;at:number},next:{row:number;at:number},first:boolean):GuitarStrumCrossing[]{
 const delta=next.row-last.row;
 if(!Number.isInteger(last.row)||!Number.isInteger(next.row)||last.row<0||last.row>5||next.row<0||next.row>5||
  !delta||!Number.isFinite(last.at)||!Number.isFinite(next.at))return [];
 const step=Math.sign(delta),distance=Math.abs(delta),duration=Math.max(0,next.at-last.at);
 const stroke=step>0?'down':'up',velocity=guitarInputVelocity(distance,duration);
 const result:GuitarStrumCrossing[]=[];
 for(let i=first?0:1;i<=distance;i++)result.push({row:last.row+step*i,at:last.at+duration*i/distance,stroke,velocity});
 return result;
}
export function guitarInputRightFinger(row:number,explicit:GuitarInputFinger|'auto'):GuitarInputFinger{
 return explicit==='auto'?row<3?'p':row===3?'i':row===4?'m':'a':explicit;
}

let attackSequence=0;
/** Strings, not MIDI pitch numbers, own voices. Replacing a string does not
 * let an older finger-up stop the new note, or another string's unison. */
export function createGuitarInputOwnership(onAttack:(event:GuitarInputAttack)=>void,onRelease:(event:GuitarInputRelease)=>void){
 type Owned={attack:GuitarInputAttack;owner:string};
 const byString=new Map<GuitarStringMidi,Owned>();
 function release(id:string,at:number,flags:Pick<GuitarInputRelease,'cancelled'|'damped'|'guitarGesture'>={}){
  const entry=[...byString.values()].find(row=>row.attack.id===id);
  if(!entry)return false;
  byString.delete(entry.attack.stringMidi);
  onRelease({id,at:Number.isFinite(at)?Math.max(entry.attack.at,at):entry.attack.at,...flags});
  return true;
 }
 function attack(owner:string,row:number,fret:number,details:AttackDetails){
  const stringMidi=GUITAR_STANDARD_TUNING[row];
  const pitch=stringMidi===undefined?undefined:guitarPitchAtFret(stringMidi,fret,details.guitarCaptureSetup);
  if(pitch===undefined||!Number.isFinite(details.at))return undefined;
  const previous=byString.get(stringMidi);
  const at=Math.max(details.at,previous?.attack.at??-Infinity);
  if(previous)release(previous.attack.id,at);
  const {rightFinger,...style}=details;
  const event:GuitarInputAttack={id:'guitar-'+(++attackSequence),stringMidi,fret,pitch,...style,at,
   ...(details.attackStyle==='finger'&&rightFinger?{rightFinger}:{})};
  byString.set(stringMidi,{attack:event,owner});onAttack(event);
  return event;
 }
 function owned(owner:string){return [...byString.values()].filter(n=>n.owner===owner).map(n=>n.attack.id);}
 function releaseOwner(owner:string,at:number,flags?:Pick<GuitarInputRelease,'cancelled'|'damped'|'guitarGesture'>){for(const id of owned(owner))release(id,at,flags);}
 function releaseAll(at:number,flags?:Pick<GuitarInputRelease,'cancelled'|'damped'|'guitarGesture'>){for(const {attack} of [...byString.values()])release(attack.id,at,flags);}
 function active(){return [...byString.values()].map(row=>row.attack);}
 return {attack,release,releaseOwner,releaseAll,owned,active};
}
