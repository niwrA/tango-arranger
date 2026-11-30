import {guitarPilotSample,type GuitarSampleLookup} from './guitarSamplePilot';
import type {ExpressiveEvent} from './expressiveAudio';
import type {GuitarAudioEvent} from './guitarPlayback';

export type GuitarVoice={release:(when?:number)=>void;stop:()=>void;setGainDb:(db:number)=>void;setPitch?:(pitch:number)=>void};
type GuitarEvent=ExpressiveEvent&GuitarAudioEvent&{liveMotion?:true};
type Options={referenceHz?:number;destination?:AudioNode;held?:boolean;gainDb?:number;sampleBaseUrl?:string;sampleLookup?:GuitarSampleLookup};
type Active={part:string;voice:GuitarVoice};
type Bank={tones:Map<string,AudioBuffer>;active:Set<Active>;attackCounter:number};
const banks=new WeakMap<BaseAudioContext,Bank>();
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
const gainDb=(db:number)=>10**(clamp(Number.isFinite(db)?db:0,-60,18)/20);
const hz=(pitch:number,ref=440)=>ref*2**((pitch-69)/12);

function bankFor(ctx:BaseAudioContext):Bank{
 let bank=banks.get(ctx);
 if(!bank){bank={tones:new Map(),active:new Set(),attackCounter:0};banks.set(ctx,bank);}
 return bank;
}

/** Original modal nylon-string model (no sample assets, no requests).
 * A triangular displacement at the pluck point excites the string's modes.
 * Frequency-dependent loss and broad wooden-body resonances color its decay. */
function nylonTone(ctx:BaseAudioContext,bank:Bank,pitch:number,brighter:boolean,harmonic:boolean,stringMidi?:number,fret?:number,variant=0){
 const key=[pitch,brighter,harmonic,stringMidi,fret,variant].join(':');
 const existing=bank.tones.get(key);
 if(existing)return existing;
 // Nylon's useful overtone energy is below this Nyquist limit. Keeping a
 // smaller source buffer reduces first-pluck work on mobile audio clocks.
 const rate=Math.min(ctx.sampleRate,24000),fundamental=hz(pitch),seconds=harmonic?3.5:2.9;
 const buffer=ctx.createBuffer(1,Math.ceil(rate*seconds),rate),wave=buffer.getChannelData(0);
 const point=(brighter?.135:.218)*(1+(variant-1)*.055);
 const wound=stringMidi!==undefined&&stringMidi<=50;
 const stopped=Math.max(0,Math.min(24,fret??0));
 const resonance=(f:number,center:number,width:number)=>1/(1+((f-center)/width)**2);
 const maxMode=Math.min(28,Math.floor(rate*.4/fundamental));
 for(let mode=1;mode<=maxMode;mode++){
  const f=fundamental*mode*(1+0.000009*(mode*mode-1)),angle=f*2*Math.PI/rate;
  const body=.72+.46*resonance(f,107,31)+.48*resonance(f,207,57)+.25*resonance(f,384,108);
  const plucked=Math.sin(Math.PI*point*mode)/Math.sin(Math.PI*point)/mode**1.56;
  const amplitude=body*(harmonic?(mode===1?1:(mode%2===0?.075:.2)/mode):plucked);
  const decay=harmonic?(.61+mode*.2):(1.12+mode**1.22*(wound?.75:.63)+Math.max(0,pitch-57)*.035+stopped*.012);
  const radius=Math.exp(-decay/rate),rc=radius*Math.cos(angle),rs=radius*Math.sin(angle);
  let a=0,b=amplitude;
  const count=Math.min(wave.length,Math.ceil(rate*Math.log(Math.max(1,Math.abs(amplitude)/.00016))/decay));
 for(let i=0;i<count;i++){wave[i]+=a;const next=a*rc+b*rs;b=b*rc-a*rs;a=next;}
 }
 // A soft fingernail transient followed by a little hollow body knock.
 if(!harmonic){
  let seed=(Math.imul(pitch,2897917071)+12345+(stringMidi??0)*97+variant*131)>>>0,previous=0,noise=0;
  const count=Math.floor(rate*(brighter?.026:.019));
  for(let i=0;i<count;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   noise+=.31*(seed/2147483648-1-noise);
   const t=i/rate;
   wave[i]+=(noise-previous)*(.29+(brighter?.13:0))*Math.exp(-t*225)+.11*Math.sin(2*Math.PI*166*t)*Math.exp(-t*151);
   previous=noise;
  }
 }
 let peak=0;
 for(let i=0;i<wave.length;i++){
  const head=Math.min(1,i/(rate*.0012));
  const tail=Math.min(1,(wave.length-1-i)/(rate*.12));
  wave[i]*=head*tail;
  peak=Math.max(peak,Math.abs(wave[i]));
 }
 if(peak>0)for(let i=0;i<wave.length;i++)wave[i]*=.88/peak;
 bank.tones.set(key,buffer);
 // Bound retained memory when long charts visit many pitches and attack variants.
 if(bank.tones.size>40)bank.tones.delete(bank.tones.keys().next().value!);
 return buffer;
}
export function stopGuitarVoices(ctx:BaseAudioContext,matches:(part:string)=>boolean=()=>true){
 banks.get(ctx)?.active.forEach(({part,voice})=>{if(matches(part))voice.stop();});
}
export function setGuitarGain(ctx:BaseAudioContext,part:string,db:number){
 banks.get(ctx)?.active.forEach(entry=>{if(entry.part===part)entry.voice.setGainDb(db);});
}

/** Schedule a pluck, not an indefinite sustaining oscillator. All scheduled
 * components share a stoppable bus, including future tremolo re-plucks. */
export function playGuitarNote(ctx:BaseAudioContext,part:string,event:GuitarEvent,when:number,options:Options={}):GuitarVoice|undefined{
 if(ctx.state==='closed'||!Number.isFinite(event.pitch)||event.pitch<0||event.pitch>127||!Number.isFinite(event.durationSeconds)||event.durationSeconds<=0)return;
 const start=Math.max(ctx.currentTime,Number.isFinite(when)?when:ctx.currentTime);
 const duration=Math.max(.018,event.durationSeconds),end=start+duration;
 const ref=options.referenceHz&&Number.isFinite(options.referenceHz)&&options.referenceHz>0?options.referenceHz:440;
 const technique=event.guitarTechnique;
 const muted=technique==='damp',harmonic=technique==='natural-harmonic';
 const connected=(technique==='hammer-on'||technique==='pull-off')&&event.guitarConnected===true;
 const count=technique==='tremolo'?Math.min(96,Math.max(1,Math.floor(event.guitarPlucks??duration*8)),Math.max(1,Math.floor(duration/.033))):1;
 const recorded=event.liveMotion?undefined:options.sampleLookup?options.sampleLookup(event):options.sampleBaseUrl!==undefined?guitarPilotSample(options.sampleBaseUrl,event):undefined;
 const velocity=clamp(Number.isFinite(event.velocity)?event.velocity:85,1,127)/127;
 const finger=event.guitarRightFinger;
 const brighter=!harmonic&&!connected&&(event.guitarAttack!==undefined?event.guitarAttack==='pick':
  finger==='p'||finger==='a'||Boolean(event.guitarStroke)||velocity>.7);
 const bank=bankFor(ctx),mix=ctx.createGain(),stopGate=ctx.createGain();
 mix.gain.value=gainDb(options.gainDb??0);
 mix.connect(stopGate);stopGate.connect(options.destination??ctx.destination);
 const nodes:{source:AudioBufferSourceNode;gain:GainNode;filter:BiquadFilterNode;at:number;end:number;rate:(pitch:number)=>number}[]=[];
 let stoppedAt=Infinity,pending=0;
 const voice:GuitarVoice={
  release:when=>finish(Math.max(ctx.currentTime,Number.isFinite(when)?when!:ctx.currentTime),muted?.016:.044,false),
  stop:()=>finish(ctx.currentTime,.009,true),
  setPitch:pitch=>{
   if(!event.liveMotion||!Number.isFinite(pitch)||pitch<0||pitch>127)return;
   for(const n of nodes)if(ctx.currentTime<n.end){const at=Math.max(ctx.currentTime,n.at);
    n.source.playbackRate.cancelScheduledValues(at);n.source.playbackRate.setTargetAtTime(n.rate(pitch),at,.021);}
  },
  setGainDb:db=>{if(Number.isFinite(db)&&pending)mix.gain.setTargetAtTime(gainDb(db),ctx.currentTime,.014);},
 };
 const active={part,voice};
 function finish(at:number,tail:number,cancel:boolean){
  const cutoff=at<start?at:at+tail;
  if(cutoff>=stoppedAt||!pending||ctx.state==='closed')return;
  if(cancel||at<start){
   stopGate.gain.cancelScheduledValues(ctx.currentTime);
   stopGate.gain.setValueAtTime(1,ctx.currentTime);
   stopGate.gain.linearRampToValueAtTime(0,Math.max(ctx.currentTime,cutoff));
  }else{
   stopGate.gain.cancelScheduledValues(at);
   stopGate.gain.setValueAtTime(1,at);
   stopGate.gain.linearRampToValueAtTime(0,cutoff);
  }
  stoppedAt=cutoff;
  for(const n of nodes)if(cutoff<n.end){
   n.end=(n.at>=at)?at:cutoff;
   try{n.source.stop(n.end);}catch{/* Source already ended. */}
  }
 }
 const paths=event.gesture?.points?.length?event.gesture.points.filter(p=>Number.isFinite(p.at)&&p.at>=0&&p.at<=1&&Number.isFinite(p.pitch)):
  [{at:0,pitch:event.guitarApproachFrom??event.pitch},...(event.guitarApproachFrom!==undefined?[{at:.28,pitch:event.pitch}]:[]),{at:1,pitch:event.slideTo??event.pitch}];
 const pitchAt=(t:number)=>{
  let previous=paths[0]??{at:0,pitch:event.pitch};
  for(const point of paths.slice(1)){
   if(t<=point.at)return previous.pitch+(point.pitch-previous.pitch)*clamp((t-previous.at)/Math.max(.0001,point.at-previous.at),0,1);
   previous=point;
  }
  return previous.pitch;
 };
 const spacing=duration/count;
 const attackVariant=recorded?0:bank.attackCounter++%3;
 for(let i=0;i<count;i++){
  const at=start+i*spacing,t0=i/count,pitch=pitchAt(t0);
  const anchor=recorded?.pitch??clamp(40+3*Math.round((pitch-40)/3),34,100);
  const source=ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
  source.buffer=recorded?.buffer??nylonTone(ctx,bank,anchor,brighter,harmonic,event.guitarStringMidi,event.guitarFret,harmonic?0:(attackVariant+i)%3);
  const rate=(p:number)=>hz(clamp(p,0,127),ref)/hz(anchor);
  source.playbackRate.setValueAtTime(rate(pitch),at);
  const tail=event.guitarCut?.014:muted?.024:harmonic?.095:.063;
  const gateEnd=options.held?at+source.buffer.duration/rate(pitch):muted?Math.min(end,at+.086):count>1?Math.min(end,at+spacing*1.32):end;
  for(const point of paths)if(point.at>t0&&start+point.at*duration<=gateEnd)source.playbackRate.exponentialRampToValueAtTime(rate(point.pitch),start+point.at*duration);
  if(paths.some(point=>start+point.at*duration>gateEnd)&&gateEnd>at)
   source.playbackRate.exponentialRampToValueAtTime(rate(pitchAt((gateEnd-start)/duration)),gateEnd);
  filter.type='lowpass';filter.Q.value=.36;
  filter.frequency.value=Math.min(ctx.sampleRate*.43,recorded?(event.guitarAttack==='pick'?5000+velocity*8500:3200+velocity*9500):muted?900+velocity*850:connected?1900+velocity*1300:harmonic?4500:2300+velocity*5000);
  const variation=count>1?[1,.81,.90,.84][i%4]:1;
  const strength=.29*velocity**1.36*variation*(recorded?.gain??1)*(muted?.52:connected?.53:harmonic?.61:finger==='p'?1.07:1);
  const attack=Math.min((gateEnd-at)*.25,connected?.013:.002);
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(strength,at+attack);
  if(muted)gain.gain.exponentialRampToValueAtTime(Math.max(.00002,strength*.17),gateEnd);
  else gain.gain.setValueAtTime(strength,gateEnd);
  gain.gain.linearRampToValueAtTime(0,gateEnd+tail);
  source.connect(filter);filter.connect(gain);gain.connect(mix);
  const node={source,gain,filter,at,rate,end:gateEnd+tail+.005};
  nodes.push(node);pending++;
  source.onended=()=>{
   source.disconnect();gain.disconnect();filter.disconnect();
   if(--pending===0){mix.disconnect();stopGate.disconnect();bank.active.delete(active);}
  };
  source.start(at);source.stop(node.end);
 }
 if(pending)bank.active.add(active);
 return voice;
}
