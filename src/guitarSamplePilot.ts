import {GUITAR_STANDARD_TUNING,guitarPitchAtFret} from './guitarFretboard';
import type {GuitarAudioEvent} from './guitarPlayback';

type Layer='finger'|'pick-light'|'pick-firm';
type ManifestAsset={stringMidi:number;fret:number;pitch:number;layer:Layer;file:string;bytes:number};
type GuitarSample={buffer:AudioBuffer;pitch:number;gain:number;decodedBytes:number};
type Bank={
 samples:Map<string,GuitarSample>;
 assets?:Map<string,ManifestAsset>;pending?:Promise<number>;manifestRetryAt:number;
 assetRetryAt:Map<string,number>;
 pendingKeys?:Set<string>;queued?:Map<string,GuitarSampleRequest>;queuedWork?:Promise<number>;
};
export type GuitarSampleRequest=GuitarAudioEvent&{pitch:number;velocity:number;slideTo?:number;gesture?:unknown};
export type GuitarSampleLookup=(event:GuitarSampleRequest)=>GuitarSample|undefined;
const basePath='samples/meta-nylon-guitar-pilot/';
const banks=new Map<string,Bank>();
const assetKey=(stringMidi:number,fret:number,layer:Layer)=>[stringMidi,fret,layer].join('-');
export const GUITAR_SAMPLE_MAX_DECODED_BYTES=32*1024*1024;
const timeoutMs=1800,retryCooldownMs=30000,maxResidentSlots=48;
const warmupFrets=new Map<number,readonly number[]>([[50,[2,3]],[55,[1,2]]]);
const core=(row:ManifestAsset)=>row.fret===0||row.fret===5;
function validAsset(row:unknown):row is ManifestAsset{
 if(!row||typeof row!=='object')return false;
 const a=row as ManifestAsset;
 return (GUITAR_STANDARD_TUNING as readonly number[]).includes(a.stringMidi)&&Number.isInteger(a.fret)&&a.fret>=0&&a.fret<=24&&
  a.pitch===a.stringMidi+a.fret&&(a.layer==='finger'||a.layer==='pick-light'||a.layer==='pick-firm')&&
  a.file===assetKey(a.stringMidi,a.fret,a.layer)+'.mp3'&&Number.isInteger(a.bytes)&&a.bytes>0&&a.bytes<100_000;
}
function gainFor(buffer:AudioBuffer){
 const data=buffer.getChannelData(0);
 const from=Math.min(data.length,Math.floor(buffer.sampleRate*.025)),to=Math.min(data.length,Math.floor(buffer.sampleRate*.13));
 let energy=0,peak=0;
 for(let i=0;i<data.length;i++){const v=data[i];if(i>=from&&i<to)energy+=v*v;peak=Math.max(peak,Math.abs(v));}
 const rms=Math.sqrt(energy/Math.max(1,to-from));
 if(!Number.isFinite(rms)||rms<.0001||peak<.001)return 0;
 return Math.max(.35,Math.min(4,.24/rms,.95/peak));
}
export function guitarPilotLayer(event:Pick<GuitarSampleRequest,'guitarAttack'|'velocity'>):Layer{
 return event.guitarAttack==='pick'?(event.velocity>=100?'pick-firm':'pick-light'):'finger';
}
function sampleKeys(event:GuitarSampleRequest):string[]{
 // Unsupported gestures stay modeled, and never start a sample request.
 if((event.guitarTechnique!==undefined&&event.guitarTechnique!=='pluck'&&event.guitarTechnique!=='let-ring'&&event.guitarTechnique!=='damp')||
    event.slideTo!==undefined||event.guitarApproachFrom!==undefined||event.gesture)return [];
 const string=event.guitarStringMidi,fret=event.guitarFret,setup=event.guitarCaptureSetup;
 if(string===undefined||fret===undefined||!Number.isInteger(fret)||fret<0||fret>24||
    !(GUITAR_STANDARD_TUNING as readonly number[]).includes(string)||
    (setup?guitarPitchAtFret(string,fret,setup)!==event.pitch:event.pitch!==string+fret))return [];
 // The recordings use standard tuning and a fret measured from the nut.
 // The event still carries the player's relative fret and physical string.
 const anchorFret=event.pitch-string;
 const layer=guitarPilotLayer(event);
 const alternate=layer==='pick-firm'?'pick-light':layer==='pick-light'?'pick-firm':undefined;
 return (setup?[0,-1,1,-2,2,-3,3,-4,4]:[0,-1,1,-2,2]).flatMap(offset=>{
  const candidate=anchorFret+offset;
  return candidate<0||candidate>24?[]:[assetKey(string,candidate,layer),...(alternate?[assetKey(string,candidate,alternate)]:[])];
 });
}
function wantedAssets(assets:Map<string,ManifestAsset>,requests:readonly GuitarSampleRequest[],sampleRate:number){
 const estimated=4*(Number.isFinite(sampleRate)&&sampleRate>0?sampleRate:48000)*3.55;
 const limit=Math.max(1,Math.min(maxResidentSlots,Math.floor(GUITAR_SAMPLE_MAX_DECODED_BYTES/estimated)));
 const scores=new Map<string,{count:number;order:number}>();
 for(const event of requests.slice(0,2048)){
  const id=sampleKeys(event).find(id=>assets.has(id));
  if(!id)continue;
  const existing=scores.get(id);
  if(existing)existing.count++;
  else scores.set(id,{count:1,order:scores.size});
 }
 const priority=[...scores].sort((a,b)=>b[1].count-a[1].count||a[1].order-b[1].order).map(([id])=>id);
 const defaults=[...assets].filter(([,row])=>core(row)||warmupFrets.get(row.stringMidi)?.includes(row.fret)).map(([id])=>id);
 // Rehearsal can warm a small set of actual score positions, never the
 // whole full-catalog expansion. Leave time/memory for common live attacks.
 return [...new Set([...priority.slice(0,Math.min(24,limit)),...defaults,...priority])].slice(0,limit);
}

/** Blocks playback preparation at most 1.8 s (even if a decoder hangs).
 * Cache updates replace a map, so a running playback snapshot never changes.
 * On later preparations retry only failed positions after a short cooldown. */
export function prepareGuitarSamplePilot(ctx:BaseAudioContext,baseUrl:string,requests:readonly GuitarSampleRequest[]=[]):Promise<number>{
 let bank=banks.get(baseUrl);
 if(!bank){bank={samples:new Map(),manifestRetryAt:0,assetRetryAt:new Map()};banks.set(baseUrl,bank);}
 const target=bank;
 if(target.pending){
  if(!requests.length)return target.pending;
  let added=false;
  for(const req of requests.slice(0,48)){
   const key=sampleKeys(req)[0];
   if(!key||target.pendingKeys?.has(key)||target.samples.has(key)||target.queued?.has(key))continue;
   target.queued??=new Map();
   if(target.queued.size>=24)target.queued.delete(target.queued.keys().next().value!);
   target.queued.set(key,req);added=true;
  }
  if(!added)return target.queuedWork??target.pending;
  target.queuedWork??=target.pending.then(()=>{
   const next=[...target.queued?.values()??[]];
   target.queued=undefined;target.queuedWork=undefined;
   return prepareGuitarSamplePilot(ctx,baseUrl,next);
  });
  return target.queuedWork;
 }
 if(!target.assets&&Date.now()<target.manifestRetryAt)return Promise.resolve(target.samples.size);
 const take=(assets:Map<string,ManifestAsset>)=>wantedAssets(assets,requests,ctx.sampleRate).filter(id=>
  !target.samples.has(id)&&Date.now()>=(target.assetRetryAt.get(id)??0));
 if(target.assets&&!take(target.assets).length)return Promise.resolve(target.samples.size);
 target.pendingKeys=new Set(requests.slice(0,2048).flatMap(r=>sampleKeys(r).slice(0,1)));
 target.pending=Promise.resolve().then(async()=>{
  const controller=new AbortController(),active={signal:controller.signal},url=baseUrl+basePath;
  let finishDeadline:()=>void=()=>{};
  const deadline=new Promise<void>(resolve=>{finishDeadline=resolve;});
  const timeout=setTimeout(()=>{controller.abort();finishDeadline();},timeoutMs);
  const copy=new Map(target.samples),attempted=new Set<string>();
  const work=async()=>{
   try{
    if(!target.assets){
     const response=await fetch(url+'manifest.json',active);
     if(!response.ok)return;
     const m=await response.json();
     if(controller.signal.aborted||m?.version!==1||m.id!=='meta-nylon-guitar-pilot'||m.license!=='CC0-1.0'||m.format!=='mp3'||
        !Array.isArray(m.assets)||m.assets.length>384)return;
     const checked=new Map<string,ManifestAsset>();
     for(const row of m.assets)if(validAsset(row)&&!checked.has(row.file.slice(0,-4)))checked.set(row.file.slice(0,-4),row);
     if(!checked.size)return;
     target.assets=checked;
    }
    const assets=target.assets,desired=new Set(wantedAssets(assets,requests,ctx.sampleRate)),next=take(assets);
    let bytes=[...copy.values()].reduce((sum,s)=>sum+s.decodedBytes,0);
    await Promise.all(Array.from({length:Math.min(6,next.length)},async()=>{
     while(next.length&&!controller.signal.aborted){
      const id=next.shift()!,row=assets.get(id)!;
      attempted.add(id);
      try{
       const response=await fetch(url+row.file,active);
       if(!response.ok)continue;
       const encoded=await response.arrayBuffer();
       if(controller.signal.aborted||encoded.byteLength!==row.bytes)continue;
       const buffer=await ctx.decodeAudioData(encoded);
       if(controller.signal.aborted||buffer.numberOfChannels!==1||!Number.isFinite(buffer.duration)||buffer.duration<.1||buffer.duration>3.55)continue;
       const decodedBytes=buffer.getChannelData(0).byteLength;
       if(decodedBytes>GUITAR_SAMPLE_MAX_DECODED_BYTES)continue;
       const gain=gainFor(buffer);
       if(!gain)continue;
       for(const [old,sample] of copy){
        if(copy.size<maxResidentSlots&&bytes+decodedBytes<=GUITAR_SAMPLE_MAX_DECODED_BYTES)break;
        if(!desired.has(old)){copy.delete(old);bytes-=sample.decodedBytes;}
       }
       if(copy.size<maxResidentSlots&&bytes+decodedBytes<=GUITAR_SAMPLE_MAX_DECODED_BYTES){
        copy.set(id,{buffer,pitch:row.pitch,gain,decodedBytes});bytes+=decodedBytes;
        // Live hands can use a ready anchor while the rest of the bank is
        // loading. Publish a new map so scheduled playback stays frozen.
        target.samples=new Map(copy);
       }
      }catch{/* Corrupt or temporarily missing asset, retain model fallback. */}
     }
    }));
   }catch{/* Optional assets must not block starts or live audio. */}
  };
  try{
   await Promise.race([work(),deadline]);
   if(!target.assets)target.manifestRetryAt=Date.now()+retryCooldownMs;
   for(const id of attempted){
    if(!copy.has(id))target.assetRetryAt.set(id,Date.now()+retryCooldownMs);
    else target.assetRetryAt.delete(id);
   }
   target.samples=copy;
   return copy.size;
  }finally{
   clearTimeout(timeout);target.pending=undefined;target.pendingKeys=undefined;
  }
 });
 return target.pending;
}
function lookup(bank:ReadonlyMap<string,GuitarSample>|undefined,event:GuitarSampleRequest){
 if(!bank)return;
 for(const id of sampleKeys(event)){
  const sample=bank.get(id);
  if(sample)return sample;
 }
}
export function guitarPilotSample(baseUrl:string,event:GuitarSampleRequest):GuitarSample|undefined{
 return lookup(banks.get(baseUrl)?.samples,event);
}
/** Freeze the chosen buffers for one scheduled pass, even if another action
 * warms the cache or recovers a temporarily missing recording later. */
export function snapshotGuitarSamplePilot(baseUrl:string):GuitarSampleLookup{
 const bank=banks.get(baseUrl)?.samples;
 return event=>lookup(bank,event);
}
