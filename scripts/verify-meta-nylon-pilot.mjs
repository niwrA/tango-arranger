import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {basename,join} from 'node:path';

const root=new URL('../public/samples/meta-nylon-guitar-pilot/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.json',root),'utf8'));
const sha=(bytes)=>createHash('sha256').update(bytes).digest('hex');
assert.equal(manifest.repository,'https://github.com/facebookincubator/Meta-open-sound');
assert.equal(manifest.revision,'e2ff154845994fe4135becc4d5b857c19f172784');
assert.equal(manifest.license,'CC0-1.0');
assert.equal(sha(await readFile(new URL('LICENSE',root))),manifest.upstreamLicense.sha256);
assert.equal(manifest.assets.length,36);
const strings=new Map([[40,'LowE'],[45,'A'],[50,'D'],[55,'G'],[59,'B'],[64,'HighE']]);
const layers=new Map([['finger','Vel01Finger'],['pick-light','Vel02Pick'],['pick-firm','Vel03Pick']]);
const files=new Set();
let size=0;
for(const asset of manifest.assets){
 const {file,source,stringMidi,fret,pitch,layer}=asset;
 assert.ok(strings.has(stringMidi)&&[0,5].includes(fret)&&layers.has(layer));
 assert.equal(pitch,stringMidi+fret);
 assert.equal(file,`${stringMidi}-${fret}-${layer}.mp3`);
 assert.ok(!files.has(file),'Duplicate asset '+file);
 files.add(file);
 assert.ok(source.startsWith(`systems/instruments/meta-nylon-guitar/ogg/INSGuitarNylon_String${strings.get(stringMidi)}_${layers.get(layer)}_`));
 assert.ok(/^systems\/instruments\/meta-nylon-guitar\/ogg\/[A-Za-z0-9_]+\.ogg$/.test(source));
 assert.match(asset.sourceSha256,/^[a-f0-9]{64}$/);
 const bytes=await readFile(new URL(file,root));
 assert.equal(bytes.byteLength,asset.bytes,file);
 assert.equal(sha(bytes),asset.sha256,file);
 size+=bytes.byteLength;
}
assert.ok(size<640*1024, 'Pilot audio exceeds its 640 KiB transfer budget');
console.log(`Verified ${files.size} shipped pilot recordings (${size} bytes) and the pinned CC0 licence.`);

const verifyRemote=process.argv.includes('--upstream');
const cached=process.argv.find(a=>a.startsWith('--upstream-cache='))?.slice('--upstream-cache='.length);
if(verifyRemote||cached){
 const base=`https://raw.githubusercontent.com/facebookincubator/Meta-open-sound/${manifest.revision}/`;
 async function check(path,hash){
  const bytes=cached?await readFile(join(cached,basename(path))):await fetch(base+path,{signal:AbortSignal.timeout(25000)}).then(async r=>{
   assert.ok(r.ok,`${r.status} ${path}`);return Buffer.from(await r.arrayBuffer());
  });
  assert.equal(sha(bytes),hash,path);return bytes;
 }
 await check(manifest.upstreamLicense.path,manifest.upstreamLicense.sha256);
 const catalog=JSON.parse(await check(manifest.upstreamCatalog.path,manifest.upstreamCatalog.sha256));
 assert.equal(catalog.collections.find(entry=>entry.id==='meta-nylon-guitar')?.path,'systems/instruments/meta-nylon-guitar');
 const release=cached?JSON.parse(await readFile(join(cached,'release.json'),'utf8')):
  await fetch(`https://api.github.com/repos/facebookincubator/Meta-open-sound/releases/${manifest.upstreamRelease.id}`,{signal:AbortSignal.timeout(20000)}).then(async r=>{
   assert.ok(r.ok,'Meta Nylon GitHub release '+r.status);return r.json();
  });
 assert.equal(release.id,manifest.upstreamRelease.id);
 assert.equal(release.tag_name,manifest.upstreamRelease.tag);
 assert.match(release.body,/CC0 1\.0 Universal/);
 assert.equal(sha(release.body),manifest.upstreamRelease.bodySha256);
 const upstream=JSON.parse(await check(manifest.upstreamManifest.path,manifest.upstreamManifest.sha256));
 const takes=new Map(upstream.samples.map(a=>[a.file,a.original_name]));
 for(let start=0;start<manifest.assets.length;start+=6)
  await Promise.all(manifest.assets.slice(start,start+6).map(async asset=>{
   const bytes=await check(asset.source,asset.sourceSha256);
   assert.equal(bytes.subarray(0,4).toString('ascii'),'OggS',asset.source);
   assert.equal(takes.get(basename(asset.source,'.ogg')+'.wav'),asset.sourceTake);
  }));
 console.log('Verified pinned source catalog, license, take names and original OGG checksums.');
}
