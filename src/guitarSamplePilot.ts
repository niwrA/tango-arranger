import {GUITAR_STANDARD_TUNING} from './guitarFretboard';
import type {GuitarAudioEvent} from './guitarPlayback';

type Layer='finger'|'pick-light'|'pick-firm';
type ManifestAsset={stringMidi:number;fret:number;pitch:number;layer:Layer;file:string;bytes:number};
type GuitarSample={buffer:AudioBuffer;pitch:number;gain:number};
type Bank={samples:Map<string,GuitarSample>;pending?:Promise<number>;completed:boolean;retryAt:number};
const basePath='samples/meta-nylon-guitar-pilot/';
const banks=new Map<string,Bank>();
const assetKey=(stringMidi:number,fret:number,layer:Layer)=>[`${stringMidi}`,`${fret}`,layer].join('-');
const timeoutMs=1800;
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

/** Small bundled range; no audio request from a scheduled event. MP3 decoding
 * creates an AudioBuffer (not a source), safe to reuse with other contexts. */
export function prepareGuitarSamplePilot(ctx:BaseAudioContext,baseUrl:string):Promise<number>{
 let bank=banks.get(baseUrl);
 if(!bank){bank={samples:new Map(),completed:false,retryAt:0};banks.set(baseUrl,bank);}
 if(bank.completed||Date.now()<bank.retryAt)return Promise.resolve(bank.samples.size);
 if(bank.pending)return bank.pending;
 const target=bank;
 target.pending=(async()=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  const active={signal:controller.signal},url=baseUrl+basePath;
  try{
   const response=await fetch(url+'manifest.json',active);
   if(!response.ok)return 0;
   const m=await response.json();
   if(m?.version!==1||m.id!=='meta-nylon-guitar-pilot'||m.license!=='CC0-1.0'||m.format!=='mp3'||!Array.isArray(m.assets)||m.assets.length>384)return 0;
   const candidates=(m.assets as unknown[]).filter(validAsset);
   const seen=new Set<string>();
   const assets=candidates.filter((a:ManifestAsset)=>{if(seen.has(a.file))return false;seen.add(a.file);return true;});
   const samples=new Map<string,GuitarSample>();
   // Keep transport startup bounded and do not publish a changing bank while
   // the first passage is sounding. Partial asset failures fall back per note.
   await Promise.all(Array.from({length:Math.min(6,assets.length)},async()=>{
    for(let item=assets.shift();item&&!controller.signal.aborted;item=assets.shift()){
     try{
      const bytes=await fetch(url+item.file,active);
      if(!bytes.ok)continue;
      const encoded=await bytes.arrayBuffer();
      if(encoded.byteLength!==item.bytes)continue;
      const buffer=await ctx.decodeAudioData(encoded);
      if(controller.signal.aborted||buffer.numberOfChannels!==1||!Number.isFinite(buffer.duration)||buffer.duration<.1||buffer.duration>3.55)continue;
      const gain=gainFor(buffer);
      if(gain>0)samples.set(assetKey(item.stringMidi,item.fret,item.layer),{buffer,pitch:item.pitch,gain});
     }catch{/* Bad or missing asset: retain the model for this note. */}
    }
   }));
   target.samples=samples;
   target.completed=samples.size>0;
   return samples.size;
  }catch{return 0;}
  finally{
   clearTimeout(timer);
   if(!target.completed)target.retryAt=Date.now()+30000;
   target.pending=undefined;
  }
 })();
 return target.pending;
}

type SampleRequest=GuitarAudioEvent&{pitch:number;velocity:number;slideTo?:number;gesture?:unknown};
export function guitarPilotLayer(event:Pick<SampleRequest,'guitarAttack'|'velocity'>):Layer{
 return event.guitarAttack==='pick'?(event.velocity>=100?'pick-firm':'pick-light'):'finger';
}
export function guitarPilotSample(baseUrl:string,event:SampleRequest):GuitarSample|undefined{
 // This is a normal attack pilot, not a substitute for the extended model.
 if((event.guitarTechnique!==undefined&&event.guitarTechnique!=='pluck'&&event.guitarTechnique!=='let-ring')||
    event.slideTo!==undefined||event.guitarApproachFrom!==undefined||event.gesture)return;
 const string=event.guitarStringMidi,fret=event.guitarFret;
 if(string===undefined||fret===undefined||!Number.isInteger(fret)||fret<0||fret>24||event.pitch!==string+fret)return;
 const bank=banks.get(baseUrl)?.samples,layer=guitarPilotLayer(event);
 // Prefer exact physical positions, then nearby frets on the same string.
 if(!bank)return;
 for(const offset of [0,-1,1,-2,2]){
  const candidate=fret+offset;
  if(candidate<0)continue;
  const exact=bank.get(assetKey(string,candidate,layer));
  if(exact)return exact;
  if(layer==='pick-firm'||layer==='pick-light'){
   const alternate=bank.get(assetKey(string,candidate,layer==='pick-firm'?'pick-light':'pick-firm'));
   if(alternate)return alternate;
  }
 }
}
