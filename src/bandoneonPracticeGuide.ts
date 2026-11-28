import {bellowsElapsed,type BandoneonButton,type BellowsClock,type BellowsDirection,type CapacityFrame} from './bandoneonLayout';

function bellowsFrameIndex(frames:readonly CapacityFrame[],beat:number){
 let lo=0,hi=frames.length;
 while(lo<hi){
  const mid=(lo+hi)>>>1;
  if(frames[mid].start<=beat+1e-7)lo=mid+1;else hi=mid;
 }
 return lo-1;
}

/** A practice cursor sits either on a written attack or on a live transport
 * beat. Use half-open sounding intervals so a release is not shown as held. */
export function practiceBellowsFrame(frames:readonly CapacityFrame[],beat:number|null){
 if(beat===null||!Number.isFinite(beat))return undefined;
 const frame=frames[bellowsFrameIndex(frames,beat)];
 return frame&&beat<frame.end-(frame.reversalGap??0)-1e-7?frame:undefined;
}

/** Model only: no reading before the first playable frame, or after a
 * conflicting interval until another playable assignment is available.
 * Air is stationary across rests and a reversal's brief release. */
export function bellowsOpeningAt(frames:readonly CapacityFrame[],beat:number,clock:BellowsClock):number|undefined{
 if(!Number.isFinite(beat))return undefined;
 const frame=frames[bellowsFrameIndex(frames,beat)];
 if(!frame?.direction)return undefined;
 const end=frame.end-(frame.reversalGap??0);
 if(beat>=end)return frame.extensionEnd;
 const duration=bellowsElapsed(clock,frame.start,end);
 if(duration<=0)return frame.extensionEnd;
 const fraction=bellowsElapsed(clock,frame.start,beat)/duration;
 const opening=frame.extensionStart+(frame.extensionRawEnd-frame.extensionStart)*fraction;
 // Overflow reaches the limit *within* the interval, not only at release.
 return Math.max(0,Math.min(1,opening));
}

/** Keep the most recent playable orientation in a rest or release gap.
 * Before the first assignment, show the next one without lighting its notes. */
export function referenceBellowsDirection(frames:readonly CapacityFrame[],beat:number):BellowsDirection|undefined{
 if(!Number.isFinite(beat))return undefined;
 const lo=bellowsFrameIndex(frames,beat)+1;
 for(let i=lo-1;i>=0;i--)if(frames[i].direction)return frames[i].direction!;
 for(let i=lo;i<frames.length;i++)if(frames[i].direction)return frames[i].direction!;
}
/** Keep the physical full-part plan while the exercise can show one hand and
 * listen to a single target pitch. These filters never re-choose direction. */
export function practiceBellowsButtons(frame:CapacityFrame|undefined,pitch:number|null,hand?:BandoneonButton['hand'],targetHand?:BandoneonButton['hand'],targetId?:string){
 const direction=frame?.direction;
 if(!direction)return {active:[], focus:[]};
 const selected=frame.buttons.filter(button=>!hand||button.hand===hand);
 const matching=pitch===null?[]:selected.filter(button=>button[direction]===pitch&&(!targetHand||button.hand===targetHand));
 const exact=targetId?matching.filter(button=>button.id===targetId):[];
 return {active:selected,focus:exact.length?exact:matching};
}
