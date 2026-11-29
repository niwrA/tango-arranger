// Explicit preparation only. No audio downloads are triggered by scheduled notes.
import {readFile,writeFile,mkdtemp,copyFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const root=new URL('../public/samples/meta-nylon-guitar-pilot/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.json',root),'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const revision='e2ff154845994fe4135becc4d5b857c19f172784';
const release='https://github.com/facebookincubator/Meta-open-sound/releases/download/meta-nylon-guitar-v1.0.0/meta-open-sound-meta-nylon-guitar-ogg.zip';
const releaseSha='2ff8f6296cfdb1a98f67116c5091a4f9f01c0c46ac538dd1c5756acc8b76889b';
assert.equal(manifest.revision,revision);
assert.equal(manifest.license,'CC0-1.0');
const verifyOnly=process.argv.includes('--verify-only');
const suppliedArchive=process.argv.find(arg=>arg.startsWith('--archive='))?.slice('--archive='.length);
const tmp=await mkdtemp(join(tmpdir(),'tango-nylon-'));
try{
 const archive=join(tmp,'upstream.zip');
 if(suppliedArchive)await copyFile(suppliedArchive,archive);
 else {
  const response=await fetch(release,{signal:AbortSignal.timeout(120_000)});
  assert.ok(response.ok,`Publisher archive: HTTP ${response.status}`);
  await writeFile(archive,Buffer.from(await response.arrayBuffer()));
 }
 assert.equal(sha(await readFile(archive)),releaseSha,'Publisher archive SHA-256');
 const extract=path=>execFileSync('unzip',['-p',archive,path],{maxBuffer:2*1024*1024});
 const upstream=extract('meta-nylon-guitar/manifest.json');
 assert.equal(sha(upstream),manifest.upstreamManifest.sha256,'Upstream catalog SHA-256');
 assert.equal(sha(extract('LICENSE')),manifest.upstreamLicense.sha256,'Publisher license SHA-256');
 assert.equal(sha(await readFile(new URL('LICENSE',root))),manifest.upstreamLicense.sha256,'Bundled license SHA-256');
 const checks=new Map(extract('meta-nylon-guitar/SHA256SUMS').toString().trim().split('\n').map(line=>{
  const [,hash,path]=/^([0-9a-f]{64})  ([A-Za-z0-9._/-]+)$/.exec(line)??[];
  assert.ok(path,'Unexpected catalog checksum entry');
  return [path,hash];
 }));
 const strings={LowE:40,A:45,D:50,G:55,B:59,HighE:64};
 const layers={Vel01Finger:'finger',Vel02Pick:'pick-light',Vel03Pick:'pick-firm'};
 const pitchClass={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
 const catalog=JSON.parse(upstream.toString()).samples;
 const assets=new Map(manifest.assets.map(a=>[a.file,a]));
 assert.equal(assets.size,manifest.assets.length,'Duplicate output asset');
 const seen=new Set(),added=[];
 for(const take of catalog){
  const m=/^INSGuitarNylon_String(LowE|A|D|G|B|HighE)_(Vel01Finger|Vel02Pick|Vel03Pick)_([A-G])(s?)([0-9])_01\.wav$/.exec(take.file);
  assert.ok(m,'Unrecognized take '+take.file);
  const stringMidi=strings[m[1]],layer=layers[m[2]],pitch=12*(Number(m[5])+1)+pitchClass[m[3]]+(m[4]?1:0),fret=pitch-stringMidi;
  assert.ok(fret>=0&&fret<=24);
  const file=`${stringMidi}-${fret}-${layer}.mp3`;
  assert.ok(!seen.has(file),'Duplicate publisher take '+take.file);
  seen.add(file);
  const relativeSource='ogg/'+take.file.replace(/\.wav$/,'.ogg');
  const source='systems/instruments/meta-nylon-guitar/'+relativeSource;
  const bytes=extract('meta-nylon-guitar/'+relativeSource);
  assert.equal(bytes.subarray(0,4).toString(),'OggS',relativeSource);
  const sourceSha256=sha(bytes);
  assert.equal(sourceSha256,checks.get(relativeSource),relativeSource);
  const existing=assets.get(file);
  if(existing){
   assert.deepEqual(
    [existing.stringMidi,existing.fret,existing.pitch,existing.layer,existing.source,existing.sourceTake,existing.sourceSha256],
    [stringMidi,fret,pitch,layer,source,take.original_name,sourceSha256],
    'Existing manifest source mismatch: '+file,
   );
   const encoded=await readFile(new URL(file,root));
   assert.equal(sha(encoded),existing.sha256,file);
   assert.equal(encoded.length,existing.bytes,file);
   continue;
  }
  if(verifyOnly)continue;
  const input=join(tmp,'input.ogg'),output=join(tmp,file);
  await writeFile(input,bytes);
  execFileSync('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-y','-i',input,'-map_metadata','-1','-ac','1','-ar','44100','-t','3.4','-af','afade=t=out:st=3.15:d=0.25','-codec:a','libmp3lame','-q:a','4',output]);
  const encoded=await readFile(output);
  assert.ok(encoded.length>0&&encoded.length<100_000,file);
  assets.set(file,{stringMidi,fret,pitch,layer,source,sourceTake:take.original_name,file,sourceSha256,sha256:sha(encoded),bytes:encoded.length});
  added.push(file);
 }
 for(const file of assets.keys())assert.ok(seen.has(file),'Manifest contains a file outside the pinned catalog: '+file);
 assert.equal(seen.size,348,'Incomplete publisher catalog');
 if(verifyOnly){
  console.log(`Verified source and output hashes for ${assets.size} recordings against the pinned publisher archive.`);
 }else{
  assert.equal(assets.size,348,'Incomplete prepared bank');
  const totalBytes=[...assets.values()].reduce((n,a)=>n+a.bytes,0);
  assert.ok(totalBytes<6*1024*1024,'Prepared audio exceeds its 6 MiB transfer budget');
  for(const file of added)await copyFile(join(tmp,file),new URL(file,root));
  await writeFile(new URL('manifest.json',root),JSON.stringify({...manifest,assets:[...assets.values()]},null,2)+'\n');
  console.log(`Prepared and verified ${assets.size} recordings (${totalBytes} bytes; ${added.length} new).`);
 }
}finally{await rm(tmp,{recursive:true,force:true});}
