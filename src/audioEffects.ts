/** Shared native Web Audio room send. No network or third-party impulse asset. */
export const roomPresets={dry:0,room:.7,studio:1.05,milonga:1.4,hall:2.4} as const;
export const roomPresetLabels={dry:'Dry (off)',room:'Room',studio:'Studio',milonga:'Milonga',hall:'Hall'} as const;
export type RoomPreset=keyof typeof roomPresets;
export type RoomSettings={preset:RoomPreset;amount:number};
const key='tango-arranger-room-v1';
const defaults:RoomSettings={preset:'dry',amount:.15};
export function normalizeRoom(value:unknown):RoomSettings{
 const v=value as Partial<RoomSettings>|null;
 return {preset:v&&Object.prototype.hasOwnProperty.call(roomPresets,v.preset??'')?v.preset!:defaults.preset,
 amount:typeof v?.amount==='number'&&Number.isFinite(v.amount)?Math.max(0,Math.min(.6,v.amount)):defaults.amount};
}
export function readRoom():RoomSettings{
 try{return normalizeRoom(JSON.parse(localStorage.getItem(key)??'null'));}catch{return {...defaults};}
}
let settings=readRoom();
type Bus={input:GainNode;output:GainNode;send:GainNode;wet:GainNode;dry:GainNode;convolver?:ConvolverNode;impulse?:AudioBuffer;preset:RoomPreset;amount:number;resetAt:number};
const buses=new WeakMap<BaseAudioContext,Bus>();
function impulse(ctx:BaseAudioContext,seconds:number){
 const rate=ctx.sampleRate,buffer=ctx.createBuffer(2,Math.max(1,Math.ceil(rate*seconds)),rate);
 for(let c=0;c<2;c++){
  const data=buffer.getChannelData(c);let seed=123456+c*98765,low=0;
  const delay=Math.floor(rate*.009);
  for(let i=delay;i<data.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   low=.58*low+.42*(seed/2147483648-1);
   data[i]=low*Math.exp(-6.908*(i-delay)/(rate*seconds));
  }
 }
 return buffer;
}
function disconnectRoom(b:Bus){
 const old=b.convolver;
 if(!old)return;
 b.send.disconnect(old);old.disconnect();b.convolver=undefined;
}
function makeConvolver(ctx:BaseAudioContext,b:Bus){
 if(!b.impulse)return;
 try{
  const convolver=ctx.createConvolver();
  convolver.buffer=b.impulse;
  b.send.connect(convolver);convolver.connect(b.wet);b.convolver=convolver;
 }catch{/* Any platform without usable convolution still plays dry. */}
}
function apply(ctx:BaseAudioContext,b:Bus){
 if(settings.preset===b.preset&&settings.amount===b.amount)return;
 if(settings.preset!==b.preset){
  disconnectRoom(b);
  b.impulse=undefined;
  b.preset=settings.preset;
 }
 b.amount=settings.amount;
 const amount=settings.preset==='dry'?0:settings.amount;
 if(amount>0&&!b.convolver){
  b.impulse??=impulse(ctx,roomPresets[settings.preset]);
  makeConvolver(ctx,b);
 }else if(amount===0){
  disconnectRoom(b);
  b.impulse=undefined;
 }
 const wet=b.convolver?amount:0;
 b.dry.gain.setTargetAtTime(1-wet,ctx.currentTime,.015);
 b.wet.gain.cancelScheduledValues(ctx.currentTime);
 b.wet.gain.setTargetAtTime(wet,Math.max(ctx.currentTime,b.resetAt),.015);
}
export function setRoom(value:RoomSettings,ctx?:BaseAudioContext){
 settings=normalizeRoom(value);
 try{localStorage.setItem(key,JSON.stringify(settings));}catch{/* Storage optional. */}
 if(ctx){const b=buses.get(ctx);if(b)apply(ctx,b);}
}
/** Discard reverberation already stored inside the node; old notes should not
 * remain audible on Stop or after a focus mute/solo change. Dry audio stays
 * connected and the room preset is ready for the next attack. */
export function clearRoomTail(ctx:BaseAudioContext){
 const b=buses.get(ctx);
 if(!b?.convolver)return;
 const now=ctx.currentTime;
 b.resetAt=now+.35;
 // Do not feed the old notes' release envelopes into the new room.
 b.send.gain.cancelScheduledValues(now);
 b.send.gain.setValueAtTime(0,now);
 b.send.gain.setTargetAtTime(1,b.resetAt,.015);
 b.wet.gain.cancelScheduledValues(now);
 b.wet.gain.setValueAtTime(0,now);
 disconnectRoom(b);
 makeConvolver(ctx,b);
 if(b.convolver)b.wet.gain.setTargetAtTime(b.amount,b.resetAt,.015);
 else b.dry.gain.setTargetAtTime(1,now,.015);
}
export function roomInput(ctx:BaseAudioContext):AudioNode{
 // Preserve test doubles and environments without a working convolver.
 if(typeof ctx.createConvolver!=='function')return ctx.destination;
 let b=buses.get(ctx);
 if(!b){
  const input=ctx.createGain(),dry=ctx.createGain(),wet=ctx.createGain(),send=ctx.createGain(),output=ctx.createGain();
  input.connect(dry);input.connect(send);dry.connect(output);wet.connect(output);output.connect(ctx.destination);
  dry.gain.value=1;send.gain.value=1;wet.gain.value=0;
  b={input,output,send,dry,wet,preset:'dry',amount:defaults.amount,resetAt:0};buses.set(ctx,b);
 }
 apply(ctx,b);return b.input;
}


// Muting the full room output also blocks release tails from a previous take;
// changing room presets cannot reopen this separate monitor gate.
export function setRoomOutputMuted(ctx:BaseAudioContext,muted:boolean){
 if(muted)roomInput(ctx);
 const b=buses.get(ctx);
 if(b)b.output.gain.setValueAtTime(muted?0:1,ctx.currentTime);
}
