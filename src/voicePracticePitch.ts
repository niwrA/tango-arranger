// Judge the center of an ordinary sung sustain, not each excursion.
// Keep this out of the chromatic tuner, recorded takes, and authored gestures.
export const VOICE_DEFAULT_TOLERANCE = 35;
export const VOICE_VIBRATO_MIN_MS = 450;
const WINDOW_MS = 400;
const SETTLE_MS = 240;
export const VOICE_RELEASE_GAP_MS = 125;
export const VOICE_MAX_EXCURSION_CENTS = 90; // Allow vibrato across the midpoint, not a neighboring note.

// Crossing onto a distinct score pitch can be a legato attack. Compare its
// distance to both targets, so an in-tune destination just under a semitone
// away is not mistaken for the old sustain.
export function isVoiceLegatoTransition(previousCents:number,nextCents:number,tolerance:number){
 return Math.abs(nextCents)<=tolerance&&Math.abs(previousCents)>Math.abs(nextCents);
}

export class VoiceSustainPitch {
 private samples: {time:number;cents:number;breakBefore:boolean}[]=[];
 private lastTime:number|null=null;
 private heldMs=0;
 private interrupted=false;
 private settled=false;

 reset(){
  this.samples=[];
  this.lastTime=null;
  this.heldMs=0;
  this.interrupted=false;
  this.settled=false;
 }

 sample(time:number,cents:number|null,tolerance:number){
  if(this.lastTime!==null&&(time-this.lastTime>VOICE_RELEASE_GAP_MS||time<this.lastTime))this.reset();
  if(cents===null||!Number.isFinite(cents)){
   this.interrupted=true;
   return {center:null,heldMs:this.settled?this.heldMs:0,release:this.lastTime===null,differentNote:false};
  }
  if(Math.abs(cents)>=VOICE_MAX_EXCURSION_CENTS){
   this.reset();
   return {center:null,heldMs:0,release:true,differentNote:true};
  }

  const previous=this.lastTime;
  this.lastTime=time;
  this.samples.push({time,cents,breakBefore:this.interrupted});
  while(this.samples.length>1&&this.samples[1].time<=time-WINDOW_MS)this.samples.shift();
  // Weight by measured voiced time, not by frame count. The retained sample
  // immediately before the window edge lets us clip the first interval.
  let integral=0,voicedMs=0;
  for(let i=1;i<this.samples.length;i++){
   const a=this.samples[i-1],b=this.samples[i];
   const dt=b.time-a.time;
   if(dt<=0||dt>VOICE_RELEASE_GAP_MS||b.breakBefore)continue;
   const left=Math.max(a.time,time-WINDOW_MS);
   const leftPitch=a.cents+(b.cents-a.cents)*(left-a.time)/dt;
   voicedMs+=b.time-left;
   integral+=(leftPitch+b.cents)*(b.time-left)/2;
  }
  const center=voicedMs>=SETTLE_MS?integral/voicedMs:null;
  if(center===null||Math.abs(center)<=tolerance){
   if(previous!==null&&!this.interrupted)this.heldMs+=time-previous;
  }else this.heldMs=0;
  this.interrupted=false;
  this.settled=center!==null;
  return {center,heldMs:center===null?0:this.heldMs,release:center!==null&&Math.abs(center)>tolerance,differentNote:false};
 }
}
