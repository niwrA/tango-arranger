export type PracticeOutputTiming=Pick<AudioContext,'currentTime'> & Partial<Pick<AudioContext,'getOutputTimestamp'|'baseLatency'|'outputLatency'>>;

export const PRACTICE_SYNC_MIN_MS=-250;
export const PRACTICE_SYNC_MAX_MS=1000;

export function practiceSyncOffset(value:number):number{
 return Number.isFinite(value)?Math.max(PRACTICE_SYNC_MIN_MS,Math.min(PRACTICE_SYNC_MAX_MS,value)):0;
}

/** Map one scheduled Web Audio beat to the estimated audible wall clock.
 * A hardware timestamp already includes the output handoff, so do not add latency twice.
 */
export function practiceOutputTime(ctx:PracticeOutputTiming,scheduled:number,now:number,offsetMs=0):number{
 const current=ctx.currentTime;
 let output:Partial<AudioTimestamp>|undefined;
 try{output=ctx.getOutputTimestamp?.();}catch{/* Older output routes may not expose a timestamp. */}
 const stampTime=output?.performanceTime,stampContext=output?.contextTime;
 const renderTime=now+(scheduled-current)*1000;
 let predicted:number|undefined;
 if(typeof stampTime==='number'&&typeof stampContext==='number'&&stampTime>0&&stampContext>=0&&
  stampTime>=now-2000&&stampTime<=now+50&&stampContext<=current+.05){
  const mapped=stampTime+(scheduled-stampContext)*1000;
  if(mapped>=renderTime-50&&mapped<=renderTime+2000)predicted=mapped;
 }
 const seconds=(value:number|undefined)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=2?value:0;
 if(predicted===undefined)predicted=renderTime+Math.min(2000,1000*(seconds(ctx.baseLatency)+seconds(ctx.outputLatency)));
 return predicted+practiceSyncOffset(offsetMs);
}
