import {bowedApproachSeconds,bowTremoloRate,validBowTremoloRateCurve,type BowTremoloRateCurve} from './violinCapture';
import * as rawManifest from '../public/samples/bowed-2026a/manifest.json';
import {validBellowsPressure,validBellowsPressureCurve,type BellowsPressureCurve} from './bellowsPressureCurve';
import type {TangoGesture} from './tangoGestures';

export type LocalBowedFamily='violin'|'bass';
type Articulation='arco'|'pizz';
type Entry={family:LocalBowedFamily;articulation:Articulation;pitch:number;stringMidi?:number;file:string;bytes:number;loopStart?:number;loopEnd?:number;frames:number};
export type BowedSampleRequest={pitch:number;technique?:'arco'|'pizzicato';stringMidi?:number};
export type LocalBowedNote=BowedSampleRequest&{velocity:number;durationSeconds?:number;expression?:number;curve?:BellowsPressureCurve;
 tremolo?:number;tremoloRateCurve?:BowTremoloRateCurve;vibrato?:boolean;gesture?:TangoGesture;approachFrom?:number;accent?:boolean;gainDb?:number;referenceHz?:number;endVelocity?:number};
type Data={entry:Entry;buffer:AudioBuffer;bytes:number};
type Sound={inst:string;stop:()=>void;setGain:(db:number)=>void};
type Cache={ready:Map<string,Data>;pending:Map<string,Promise<Data|undefined>>;misses:Map<string,number>;bytes:number};
const cachesByContext=new WeakMap<AudioContext,Cache>();
const sounds=new Map<AudioContext,Set<Sound>>();
const strings=new WeakMap<AudioContext,Map<string,Sound>>();
const entries=rawManifest.samples as Entry[];
export const LOCAL_BOWED_MAX_BYTES=4*1024*1024;
const MAX_READY=18,MAX_PRELOAD=8,MAX_PENDING=16,STORE='tango-bowed-2026a-v1';
export function localBowedFamily(inst:string):LocalBowedFamily|undefined{
 if(/^violin(?:$|[ _\-])/i.test(inst))return 'violin';
 if(/^(?:contra)?bass(?:$|[ _\-])/i.test(inst))return 'bass';
}
function getCache(ctx:AudioContext){
 let cache=cachesByContext.get(ctx);
 if(!cache){cache={ready:new Map(),pending:new Map(),misses:new Map(),bytes:0};cachesByContext.set(ctx,cache);}
 return cache;
}
export function bowedSampleCandidates(inst:string,n:BowedSampleRequest,trajectory:readonly number[]=[n.pitch]):Entry[]{
 if(!trajectory.length||trajectory.some(p=>!Number.isFinite(p)||p<0||p>127))return [];
 const family=localBowedFamily(inst),kind=n.technique==='pizzicato'?'pizz':'arco';
 const distance=(e:Entry)=>Math.max(...trajectory.map(p=>Math.abs(p-e.pitch)));
 return entries.filter(e=>e.family===family&&e.articulation===kind&&distance(e)<=5)
  .sort((a,b)=>{
   const score=(e:Entry)=>distance(e)+(n.stringMidi!==undefined&&e.stringMidi===n.stringMidi?-.75:0);
   return score(a)-score(b)||Math.abs(a.pitch-n.pitch)-Math.abs(b.pitch-n.pitch)||a.pitch-b.pitch;
  });
}
const fileUrl=(base:string,e:Entry)=>base+'samples/bowed-2026a/'+e.file;
async function fetchBowed(url:string,bytes:number):Promise<ArrayBuffer>{
 let storage:globalThis.Cache|undefined;
 try{if(typeof caches!=='undefined')storage=await caches.open(STORE);}catch{/* Private mode or unsupported. */}
 try{
  const saved=await storage?.match(url);
  if(saved){const cached=await saved.arrayBuffer();if(cached.byteLength===bytes)return cached;await storage?.delete(url);}
 }catch{/* Network remains optional. */}
 const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),3200);
 try{
  const response=await fetch(url,{signal:controller.signal});
  if(!response.ok)throw Error('Sample unavailable');
  const copy=storage?response.clone():undefined,data=await response.arrayBuffer();
  if(data.byteLength!==bytes)throw Error('Incomplete sample');
  if(copy)void storage!.put(url,copy).catch(()=>{});
  return data;
 }finally{clearTimeout(timer);}
}
function readReady(cache:Cache,key:string){
 const data=cache.ready.get(key);
 if(data){cache.ready.delete(key);cache.ready.set(key,data);}
 return data;
}
function load(ctx:AudioContext,base:string,e:Entry){
 const cache=getCache(ctx),url=fileUrl(base,e),saved=readReady(cache,url),pending=cache.pending.get(url);
 if(saved)return Promise.resolve(saved);
 if(pending)return pending;
 if((cache.misses.get(url)??0)>Date.now()||cache.pending.size>=MAX_PENDING)return Promise.resolve(undefined);
 const task=fetchBowed(url,e.bytes).then(bytes=>ctx.decodeAudioData(bytes)).then(buffer=>{
  const size=buffer.numberOfChannels*buffer.length*4;
  if(size>LOCAL_BOWED_MAX_BYTES||Math.abs(buffer.duration-e.frames/rawManifest.sampleRate)>.045)return undefined;
  while(cache.ready.size>=MAX_READY||cache.bytes+size>LOCAL_BOWED_MAX_BYTES){
   const oldest=cache.ready.keys().next().value;
   if(!oldest)break;
   cache.bytes-=cache.ready.get(oldest)!.bytes;cache.ready.delete(oldest);
  }
  const data={entry:e,buffer,bytes:size};cache.ready.set(url,data);cache.bytes+=size;
  return data;
 }).catch(()=>{cache.misses.set(url,Date.now()+45000);return undefined;}).finally(()=>cache.pending.delete(url));
 cache.pending.set(url,task);return task;
}
export async function prepareLocalBowed(ctx:AudioContext,base:string,inst:string,requests:readonly BowedSampleRequest[]){
 const family=localBowedFamily(inst);if(!family)return 0;
 const seeds=family==='violin'?[55,64,72,79]:[27,33,39,45];
 const candidates=[...requests.slice(0,64),...seeds.flatMap(pitch=>[{pitch,technique:'arco' as const},{pitch,technique:'pizzicato' as const}])];
 const unique=new Set(candidates.flatMap(n=>bowedSampleCandidates(inst,n).slice(0,1)));
 const result=await Promise.all([...unique].slice(0,MAX_PRELOAD).map(e=>load(ctx,base,e)));
 return result.filter(Boolean).length;
}
export function localBowedCacheStats(ctx:AudioContext){const c=getCache(ctx);return {decoded:c.ready.size,bytes:c.bytes,pending:c.pending.size};}
function hold(param:AudioParam,time:number){
 if(typeof param.cancelAndHoldAtTime==='function'){param.cancelAndHoldAtTime(time);return;}
 const value=param.value;param.cancelScheduledValues(time);param.setValueAtTime(value,time);
}
export function playLocalBowed(ctx:AudioContext,base:string,inst:string,n:LocalBowedNote,when:number,out:AudioNode){
 if(n.gesture?.partner?.length)return; // shared renderer handles both paths atomically
 const curve=validBellowsPressureCurve(n.curve)?n.curve:undefined;
 const noteLength=Math.max(.02,n.durationSeconds??0);
 const path=n.gesture?.points??(n.approachFrom!==undefined?
  [{at:0,pitch:n.approachFrom},{at:bowedApproachSeconds(noteLength)/noteLength,pitch:n.pitch}]:[{at:0,pitch:n.pitch}]);
 const choices=bowedSampleCandidates(inst,n,path.map(p=>p.pitch));
 let sample:Data|undefined;
 const cache=getCache(ctx);
 for(const e of choices){const ready=readReady(cache,fileUrl(base,e));if(ready){sample=ready;break;}}
 if(!sample){if(choices[0])void load(ctx,base,choices[0]);return;}
 const {entry,buffer}=sample,pizz=entry.articulation==='pizz',held=n.durationSeconds===undefined;
 const start=Math.max(ctx.currentTime+.002,when),duration=Math.max(.02,n.durationSeconds??0);
 const source=ctx.createBufferSource(),envelope=ctx.createGain(),expression=ctx.createGain(),level=ctx.createGain(),color=ctx.createBiquadFilter();
 const rate=(p:number)=>2**((p-entry.pitch)/12)*(n.referenceHz??440)/440;
 const outputGain=Math.max(0,Math.min(1,n.velocity/127))**1.15;
 const attack=pizz?.004:n.accent?.009:.023;
 source.buffer=buffer;
 if(!pizz&&entry.loopStart!==undefined&&entry.loopEnd!==undefined){
  source.loop=true;source.loopStart=entry.loopStart/rawManifest.sampleRate;source.loopEnd=entry.loopEnd/rawManifest.sampleRate;
 }
 color.type='lowpass';color.Q.value=.6;
 const pressure=(value:number,time:number,initial=false)=>{
  const cutoff=(entry.family==='violin'?4300:2450)*Math.sqrt(value);
  if(initial){expression.gain.setValueAtTime(value,time);color.frequency.setValueAtTime(cutoff,time);}
  else{expression.gain.linearRampToValueAtTime(value,time);color.frequency.linearRampToValueAtTime(cutoff,time);}
 };
 pressure(curve?.[0].pressure??(validBellowsPressure(n.expression)?n.expression:1),start,true);
 source.playbackRate.setValueAtTime(rate(path[0].pitch),start);
 envelope.gain.setValueAtTime(0,start);
 envelope.gain.linearRampToValueAtTime(outputGain,start+attack);
 const gain=(db:number)=>{level.gain.value=10**((db-3)/20);};
 gain(n.gainDb??0);
 source.connect(color);color.connect(envelope);envelope.connect(expression);expression.connect(level);level.connect(out);
 const mod:AudioScheduledSourceNode[]=[];
 const modConnections:GainNode[]=[];
 function lfo(rateHz:number,depth:number,param:AudioParam){
  const osc=ctx.createOscillator(),amp=ctx.createGain();
  osc.frequency.setValueAtTime(rateHz,start);amp.gain.value=depth;osc.connect(amp);amp.connect(param);osc.start(start);
  mod.push(osc);modConnections.push(amp);return osc;
 }
 const tremoloCurve=validBowTremoloRateCurve(n.tremoloRateCurve)?n.tremoloRateCurve:undefined;
 const initialTremolo=tremoloCurve?.[0].hz??n.tremolo;
 const tremolo=!pizz&&initialTremolo?lfo(Math.max(1,Math.min(35,initialTremolo)),.22,expression.gain):undefined;
 for(const p of tremoloCurve?.slice(1)??[])if(!held&&tremolo)tremolo.frequency.linearRampToValueAtTime(p.hz,start+p.at*duration);
 // The sampled arco has natural modulation; a modest authored vibrato is additive.
 if(n.vibrato&&!pizz)lfo(5.6,12,source.detune);
 let ending=Infinity,released=false;
 const stop=()=>close(ctx.currentTime,true);
 function close(when:number,force=false){
  if(released&&!force)return;
  const t=Math.max(start+(force?0:Math.min(attack,duration)),when),end=t+(force?.012:pizz?.024:.095);
  if(end>=ending)return;
  released=true;ending=end;
  hold(envelope.gain,t);envelope.gain.linearRampToValueAtTime(0,end);
  try{source.stop(end+.004);}catch{/* The natural pizz tail may have finished. */}
  for(const osc of mod)try{osc.stop(end+.004);}catch{/* The node may have finished. */}
 }
 const registry=sounds.get(ctx)??new Set<Sound>();sounds.set(ctx,registry);
 const voice={inst,stop,setGain:gain};registry.add(voice);
 const soundingString=held&&!pizz&&n.stringMidi!==undefined?inst+':'+n.stringMidi:undefined;
 const owned=strings.get(ctx)??new Map<string,Sound>();strings.set(ctx,owned);
 if(soundingString){owned.get(soundingString)?.stop();owned.set(soundingString,voice);}
 source.onended=()=>{
  registry.delete(voice);if(!registry.size)sounds.delete(ctx);
  if(soundingString&&owned.get(soundingString)===voice)owned.delete(soundingString);
  for(const osc of mod){try{osc.stop();}catch{/* already stopped */}osc.disconnect();}
  for(const node of [source,color,envelope,expression,level,...modConnections])node.disconnect();
 };
 source.start(start);
 if(!held){
  for(const p of curve?.slice(1)??[])pressure(p.pressure,start+p.at*duration);
  if(n.endVelocity!==undefined&&!curve)pressure(Math.max(.25,Math.min(1.5,n.endVelocity/Math.max(1,n.velocity))),start+duration);
  for(const p of path.slice(1))source.playbackRate.exponentialRampToValueAtTime(rate(p.pitch),start+p.at*duration);
  close(start+duration);
 }
 return {stop,release:()=>close(ctx.currentTime),tremolo:(rate:number)=>{
  if(released||!tremolo)return;
  const now=Math.max(start,ctx.currentTime);hold(tremolo.frequency,now);tremolo.frequency.linearRampToValueAtTime(bowTremoloRate(rate),now+.035);
 },expression:(value:number)=>{
  if(released||pizz||!validBellowsPressure(value))return;
  const now=Math.max(start,ctx.currentTime);hold(expression.gain,now);hold(color.frequency,now);pressure(value,now+.035);
 },pitch:(pitch:number)=>{
  if(released||pizz||!Number.isFinite(pitch)||pitch<0||pitch>127)return;
  const now=Math.max(start,ctx.currentTime);
  hold(source.playbackRate,now);source.playbackRate.exponentialRampToValueAtTime(rate(pitch),now+.038);
 }};
}
export function stopLocalBowed(ctx?:AudioContext,include:(inst:string)=>boolean=()=>true){
 for(const [context,voices] of sounds)if(!ctx||context===ctx)for(const v of voices)if(include(v.inst))v.stop();
}
export function setLocalBowedGain(inst:string,db:number){for(const voices of sounds.values())for(const v of voices)if(v.inst===inst)v.setGain(db);}
