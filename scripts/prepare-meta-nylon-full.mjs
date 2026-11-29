// Explicit local preparation; never downloads samples during a scheduled note.
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=new URL('../public/samples/meta-nylon-guitar-pilot/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.json',root),'utf8'));
const base='https://raw.githubusercontent.com/facebookincubator/Meta-open-sound/'+manifest.revision+'/';
const sha=b=>createHash('sha256').update(b).digest('hex');
async function get(path){const r=await fetch(base+path,{signal:AbortSignal.timeout(30000)});assert.ok(r.ok,path+' '+r.status);return Buffer.from(await r.arrayBuffer());}
const upstream=await get(manifest.upstreamManifest.path);
assert.equal(sha(upstream),manifest.upstreamManifest.sha256);
assert.equal(sha(await get(manifest.upstreamLicense.path)),manifest.upstreamLicense.sha256);
const strings={LowE:40,A:45,D:50,G:55,B:59,HighE:64};
const layers={Vel01Finger:'finger',Vel02Pick:'pick-light',Vel03Pick:'pick-firm'};
const pitchClass={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const catalog=JSON.parse(upstream.toString()).samples;
const assets=new Map(manifest.assets.map(a=>[a.file,a]));
const tmp=await mkdtemp(join(tmpdir(),'tango-nylon-'));
try{
 for(const take of catalog){
  const m=/^INSGuitarNylon_String(LowE|A|D|G|B|HighE)_(Vel01Finger|Vel02Pick|Vel03Pick)_([A-G])(s?)([0-9])_01\.wav$/.exec(take.file);
  assert.ok(m,'Unrecognized take '+take.file);
  const stringMidi=strings[m[1]],layer=layers[m[2]],pitch=12*(Number(m[5])+1)+pitchClass[m[3]]+(m[4]?1:0),fret=pitch-stringMidi;
  assert.ok(fret>=0&&fret<=24);
  const file=stringMidi+'-'+fret+'-'+layer+'.mp3';
  if(assets.has(file))continue;
  const source='systems/instruments/meta-nylon-guitar/ogg/'+take.file.replace(/\.wav$/,'.ogg');
  const bytes=await get(source);assert.equal(bytes.subarray(0,4).toString(),'OggS');
  const input=join(tmp,'input.ogg'),output=join(tmp,'output.mp3');
  await writeFile(input,bytes);
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',input,'-ac','1','-ar','44100','-t','3.4','-af','afade=t=out:st=3.15:d=0.25','-codec:a','libmp3lame','-q:a','4',output]);
  const encoded=await readFile(output);assert.ok(encoded.length>0&&encoded.length<100000);
  await writeFile(new URL(file,root),encoded);
  assets.set(file,{stringMidi,fret,pitch,layer,source,sourceTake:take.original_name,file,sourceSha256:sha(bytes),sha256:sha(encoded),bytes:encoded.length});
 }
 assert.equal(assets.size,catalog.length);
 await writeFile(new URL('manifest.json',root),JSON.stringify({...manifest,assets:[...assets.values()]},null,2)+'\n');
 console.log('Prepared '+assets.size+' recordings. Review assets and run listening tests.');
}finally{await rm(tmp,{recursive:true,force:true});}
