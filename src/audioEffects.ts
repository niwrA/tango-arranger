/** Shared native Web Audio room send. No network or third-party impulse asset. */
export const roomPresets={dry:0,room:.7,studio:1.05,milonga:1.4,hall:2.4} as const;
export type RoomPreset=keyof typeof roomPresets;
export type RoomSettings={preset:RoomPreset;amount:number};
const key='tango-arranger-room-v1';
const defaults:RoomSettings={preset:'dry',amount:0.15};
export function normalizeRoom(value:unknown):RoomSettings{
 const v=value as Partial<RoomSettings>|null;
 return {preset:v&&Object.prototype.hasOwnProperty.call(roomPresets,v.preset??'')?v.preset!:defaults.preset,
 amount:typeof v?.amount==='number'&&Number.isFinite(v.amount)?Math.max(0,Math.min(.6,v.amount)):defaults.amount};
}
export function readRoom():RoomSettings{
 try{return normalizeRoom(JSON.parse(localStorage.getItem(key)??'null'));}catch{return {...defaults};}
}
let settings=readRoom();
type Bus={input:GainNode;wet:GainNode;dry:GainNode;convolver:ConvolverNode;preset:RoomPreset};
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
function apply(ctx:BaseAudioContext,b:Bus){
 if(settings.preset!==b.preset){
  b.convolver.buffer=settings.preset==='dry'?null:impulse(ctx,roomPresets[settings.preset]);
  b.preset=settings.preset;
 }
 const amount=settings.preset==='dry'?0:settings.amount;
 b.dry.gain.setTargetAtTime(1-amount,ctx.currentTime,.015);
 b.wet.gain.setTargetAtTime(amount,ctx.currentTime,.015);
}
export function setRoom(value:RoomSettings,ctx?:BaseAudioContext){
 settings=normalizeRoom(value);
 try{localStorage.setItem(key,JSON.stringify(settings));}catch{/* Storage optional. */}
 if(ctx){const b=buses.get(ctx);if(b)apply(ctx,b);}
}
export function roomInput(ctx:BaseAudioContext):AudioNode{
 // Preserve test doubles and unsupported browsers.
 if(typeof ctx.createConvolver!=='function')return ctx.destination;
 let b=buses.get(ctx);
 if(!b){
  const input=ctx.createGain(),dry=ctx.createGain(),wet=ctx.createGain(),convolver=ctx.createConvolver();
  input.connect(dry);dry.connect(ctx.destination);
  input.connect(convolver);convolver.connect(wet);wet.connect(ctx.destination);
  dry.gain.value=1;wet.gain.value=0;
  b={input,dry,wet,convolver,preset:'dry'};buses.set(ctx,b);
 }
 apply(ctx,b);return b.input;
}
