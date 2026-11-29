// Verify either the original 36-take pilot or the complete CC0 bank in place.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {basename,join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=new URL('../public/samples/meta-nylon-guitar-pilot/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.json',root),'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(manifest.repository,'https://github.com/facebookincubator/Meta-open-sound');
assert.equal(manifest.revision,'e2ff154845994fe4135becc4d5b857c19f172784');
assert.equal(manifest.license,'CC0-1.0');
assert.equal(manifest.upstreamLicense.sha256,'a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499');
assert.equal(manifest.upstreamManifest.sha256,'b1a86279f2e18aec9d8e81ff086775fd61f2f1334c79ceee95021bc0f34a51fd');
assert.equal(sha(await readFile(new URL('LICENSE',root))),manifest.upstreamLicense.sha256);
const full=manifest.assets.length===348;
assert.ok(full||manifest.assets.length===36||process.argv.includes('--allow-partial'),'Unexpected sample bank size');
if(process.argv.includes('--full'))assert.ok(full,'Expected the 348-take bank');
const strings=new Map([[40,'LowE'],[45,'A'],[50,'D'],[55,'G'],[59,'B'],[64,'HighE']]);
const layers=new Map([['finger','Vel01Finger'],['pick-light','Vel02Pick'],['pick-firm','Vel03Pick']]);
const pitchClass={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const files=new Set();
let size=0;
for(const asset of manifest.assets){
 const {file,source,stringMidi,fret,pitch,layer}=asset;
 const maxFret=stringMidi===40||stringMidi===64?19:18;
 assert.ok(strings.has(stringMidi)&&Number.isInteger(fret)&&fret>=0&&fret<=maxFret&&layers.has(layer),file);
 assert.equal(pitch,stringMidi+fret,file);
 assert.equal(file,`${stringMidi}-${fret}-${layer}.mp3`);
 assert.ok(!files.has(file),'Duplicate asset '+file);
 files.add(file);
 const parsed=/^systems\/instruments\/meta-nylon-guitar\/ogg\/INSGuitarNylon_String(LowE|A|D|G|B|HighE)_(Vel01Finger|Vel02Pick|Vel03Pick)_([A-G])(s?)([0-9])_01\.ogg$/.exec(source);
 assert.ok(parsed,source);
 const [,sourceString,sourceLayer,name,sharp,octave]=parsed;
 assert.equal(sourceString,strings.get(stringMidi),file);
 assert.equal(sourceLayer,layers.get(layer),file);
 assert.equal(12*(Number(octave)+1)+pitchClass[name]+(sharp?1:0),pitch,file);
 assert.match(asset.sourceSha256,/^[a-f0-9]{64}$/);
 const bytes=await readFile(new URL(file,root));
 assert.equal(bytes.byteLength,asset.bytes,file);
 assert.ok(asset.bytes>0&&asset.bytes<100_000,file);
 assert.equal(sha(bytes),asset.sha256,file);
 size+=bytes.byteLength;
}
for(const string of strings.keys())for(const layer of layers.keys()){
 const frets=full?Array.from({length:string===40||string===64?20:19},(_,i)=>i):[0,5];
 for(const fret of frets)assert.ok(files.has(`${string}-${fret}-${layer}.mp3`),'Missing expected sample');
}
assert.deepEqual((await readdir(root)).filter(file=>file.endsWith('.mp3')).sort(),[...files].sort(),'Manifest/files differ');
const budget=full?6*1024:manifest.assets.length===36?640:1024;
assert.ok(size<budget*1024,`Audio exceeds its ${budget} KiB transfer budget`);
console.log(`Verified ${files.size} shipped nylon recordings (${size} bytes) and the pinned CC0 licence.`);

const archive=process.argv.find(arg=>arg.startsWith('--archive='));
const cached=process.argv.find(arg=>arg.startsWith('--upstream-cache='))?.slice('--upstream-cache='.length);
if(archive||process.argv.includes('--upstream')){
 if(cached)assert.fail('Choose the release archive or the unpackaged cache, not both.');
 const prep=fileURLToPath(new URL('./prepare-meta-nylon-full.mjs',import.meta.url));
 execFileSync(process.execPath,[prep,'--verify-only',...(archive?[archive]:[])],{stdio:'inherit'});
}
if(cached){
 async function check(path,hash){
  const bytes=await readFile(join(cached,basename(path)));
  assert.equal(sha(bytes),hash,path);
  return bytes;
 }
 await check(manifest.upstreamLicense.path,manifest.upstreamLicense.sha256);
 const catalog=JSON.parse(await check(manifest.upstreamCatalog.path,manifest.upstreamCatalog.sha256));
 assert.equal(catalog.collections.find(entry=>entry.id==='meta-nylon-guitar')?.path,'systems/instruments/meta-nylon-guitar');
 const release=JSON.parse(await readFile(join(cached,'release.json'),'utf8'));
 assert.equal(release.id,manifest.upstreamRelease.id);
 assert.equal(release.tag_name,manifest.upstreamRelease.tag);
 assert.match(release.body,/CC0 1\.0 Universal/);
 assert.equal(sha(release.body),manifest.upstreamRelease.bodySha256);
 const upstream=JSON.parse(await check(manifest.upstreamManifest.path,manifest.upstreamManifest.sha256));
 const takes=new Map(upstream.samples.map(asset=>[asset.file,asset.original_name]));
 for(let start=0;start<manifest.assets.length;start+=6)
  await Promise.all(manifest.assets.slice(start,start+6).map(async asset=>{
   const bytes=await check(asset.source,asset.sourceSha256);
   assert.equal(bytes.subarray(0,4).toString('ascii'),'OggS',asset.source);
   assert.equal(takes.get(basename(asset.source,'.ogg')+'.wav'),asset.sourceTake);
  }));
 console.log('Verified pinned source catalog, license, take names, and original Ogg checksums.');
}
