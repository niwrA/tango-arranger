import JSZip from 'jszip';

const MiB=1024*1024;
export const MAX_SCORE_BYTES=16*MiB;
const MAX_ARCHIVE_BYTES=32*MiB,MAX_ARCHIVE_ENTRIES=256,MAX_DECLARED_BYTES=64*MiB,MAX_CONTAINER_BYTES=64*1024;
const containerPath='META-INF/container.xml';
const invalid=(why:string):never=>{throw Error('Invalid compressed MusicXML (.mxl): '+why);};
function safePath(path:string){
 const name=path.endsWith('/')?path.slice(0,-1):path;
 return !!name&&!name.startsWith('/')&&!/[\\\u0000-\u001f:]/.test(name)&&name.split('/').every(p=>!!p&&p!=='.'&&p!=='..');
}
// Inspect the central directory before JSZip backfills paths or inflates data.
// Refuse unsupported ZIP64/multi-disk/encrypted archives rather than guessing.
function inspectArchive(buffer:ArrayBuffer){
 const view=new DataView(buffer),bytes=new Uint8Array(buffer),n=bytes.length;
 const u16=(p:number)=>view.getUint16(p,true),u32=(p:number)=>view.getUint32(p,true);
 if(n<22||n>MAX_ARCHIVE_BYTES)invalid('archive size is outside the supported range');
 let end=-1;
 for(let p=n-22;p>=Math.max(0,n-22-65535);p--){
  if(u32(p)===0x06054b50&&p+22+u16(p+20)===n){end=p;break;}
 }
 if(end<0)invalid('missing ZIP directory');
 const count=u16(end+10),size=u32(end+12),offset=u32(end+16);
 if(u16(end+4)||u16(end+6)||u16(end+8)!==count||!count||count>MAX_ARCHIVE_ENTRIES||offset+size!==end)
  invalid('unsupported or oversized ZIP directory');
 const entries=new Map<string,{length:number;crc:number}>();let p=offset,total=0;
 for(let i=0;i<count;i++){
  if(p+46>end||u32(p)!==0x02014b50)invalid('malformed ZIP entry');
  const flags=u16(p+8),method=u16(p+10),packed=u32(p+20),length=u32(p+24),nameLength=u16(p+28),extraLength=u16(p+30),commentLength=u16(p+32),local=u32(p+42);
  const next=p+46+nameLength+extraLength+commentLength;
  if(next>end||u16(p+34)||flags&0x41||![0,8].includes(method)||packed===0xffffffff||length===0xffffffff||local===0xffffffff)
   invalid('unsupported ZIP entry');
  let name:string;
  try{name=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(p+46,p+46+nameLength));}catch{invalid('entry name is not UTF-8');}
  if(!safePath(name!)||entries.has(name!))invalid('unsafe or duplicate entry path');
  if(local+30>offset||u32(local)!==0x04034b50||u16(local+6)!==flags||u16(local+8)!==method||u16(local+26)!==nameLength)
   invalid('inconsistent local ZIP entry');
  const data=local+30+nameLength+u16(local+28);
  if(data+packed>offset||!bytes.subarray(local+30,local+30+nameLength).every((b,j)=>b===bytes[p+46+j]))
   invalid('invalid entry data bounds or name');
  total+=length;if(total>MAX_DECLARED_BYTES)invalid('declared uncompressed archive is too large');
  entries.set(name!,{length,crc:u32(p+16)});p=next;
 }
 if(p!==end)invalid('ZIP directory count does not match');
 return entries;
}
type EntryStream={on(event:'data',cb:(chunk:Uint8Array)=>void):EntryStream;on(event:'error',cb:(error:Error)=>void):EntryStream;on(event:'end',cb:()=>void):EntryStream;pause():EntryStream;resume():EntryStream};
// JSZip exposes internalStream at runtime, but omits it from JSZipObject typings.
// Limit actual inflated output too: hostile ZIP sizes cannot be trusted.
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let bit=0;bit<8;bit++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0;});
function readEntry(zip:JSZip,entries:Map<string,{length:number;crc:number}>,path:string,limit:number):Promise<string>{
 const spec=entries.get(path),expected=spec?.length,entry=zip.file(path);
 if(expected===undefined||!entry||!expected||expected>limit)invalid('missing, empty or oversized '+path);
 const stream=(entry as unknown as {internalStream(type:'uint8array'):EntryStream}).internalStream('uint8array');
 return new Promise((resolve,reject)=>{
  const chunks:Uint8Array[]=[];let count=0,crc=0xffffffff,stopped=false;
  const fail=(error:Error)=>{if(stopped)return;stopped=true;chunks.length=0;stream.pause();reject(error);};
  stream.on('data',chunk=>{
   if(stopped)return;
   count+=chunk.byteLength;
   if(count>limit||count>expected!){fail(Error('Invalid compressed MusicXML (.mxl): expanded '+path+' exceeds its size limit'));return;}
   for(const byte of chunk)crc=(crc>>>8)^crcTable[(crc^byte)&255];
   chunks.push(chunk);
  }).on('error',()=>fail(Error('Invalid compressed MusicXML (.mxl): cannot inflate '+path))).on('end',()=>{
   if(stopped)return;
   if(count!==expected){fail(Error('Invalid compressed MusicXML (.mxl): truncated '+path));return;}
   if(((crc^0xffffffff)>>>0)!==spec!.crc){fail(Error('Invalid compressed MusicXML (.mxl): checksum mismatch for '+path));return;}
   const all=new Uint8Array(count);let offset=0;
   for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length;}
   try{resolve(new TextDecoder('utf-8',{fatal:true}).decode(all));}catch{fail(Error('Invalid compressed MusicXML (.mxl): '+path+' is not UTF-8'));}
  }).resume();
 });
}
export async function readCompressedMusicXml(file:File):Promise<string>{
 if(file.size>MAX_ARCHIVE_BYTES)invalid('archive exceeds 32 MiB');
 const buffer=await file.arrayBuffer(),entries=inspectArchive(buffer);
 let zip:JSZip;
 try{zip=await JSZip.loadAsync(buffer,{createFolders:false,checkCRC32:false});}catch{invalid('cannot read ZIP archive');}
 const files=Object.values(zip!.files);
 if(files.length!==entries.size||files.some(e=>!entries.has(e.name)||!safePath(e.name)||(e.unsafeOriginalName!==undefined&&e.unsafeOriginalName!==e.name)))
  invalid('ZIP entry paths do not match the inspected directory');
 const container=await readEntry(zip!,entries,containerPath,MAX_CONTAINER_BYTES);
 if(/<!DOCTYPE|<!ENTITY/i.test(container))invalid('container XML must not declare entities');
 const doc=new DOMParser().parseFromString(container,'application/xml');
 if(doc.getElementsByTagName('parsererror').length||doc.documentElement?.localName!=='container')invalid('malformed container XML');
 const elementChildren=(e:Element|undefined)=>Array.from(e?.childNodes??[]).filter(n=>n.nodeType===1) as Element[];
 const rootfiles=elementChildren(doc.documentElement).find(e=>e.localName==='rootfiles');
 const root=elementChildren(rootfiles).find(e=>e.localName==='rootfile');
 const path=root?.getAttribute('full-path')??'',media=root?.getAttribute('media-type')??'';
 if(!safePath(path)||!/\.(xml|musicxml)$/i.test(path)||path===containerPath||(media&&media!=='application/vnd.recordare.musicxml+xml'))
  invalid('container rootfile must name a MusicXML score');
 const xml=await readEntry(zip!,entries,path,MAX_SCORE_BYTES);
 return xml;
}
