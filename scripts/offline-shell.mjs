import {createHash} from 'node:crypto';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

async function files(dir,prefix){
 const children=await readdir(join(dir,prefix),{withFileTypes:true});
 return (await Promise.all(children.map(item=>{
  const path=prefix+'/'+item.name;
  return item.isDirectory()?files(dir,path):item.isFile()&&!path.endsWith('.map')?[path]:[];
 }))).flat();
}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

/** Only the build's own shell, including lazy chunks. Never discover audio,
 * downloaded projects, cloud responses or credentials from live traffic. */
export async function makeOfflineShell(dir){
 const html=await readFile(join(dir,'index.html'),'utf8');
 const paths=['index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable.png',...await files(dir,'assets')].sort();
 if(!paths.some(path=>path.startsWith('assets/')&&path.endsWith('.js')))throw Error('Missing built JavaScript: cannot prepare Tango Arranger offline.');
 const entries=Object.fromEntries(await Promise.all(paths.map(async path=>['/'+path,digest(await readFile(join(dir,path)))])));
 const worker=await readFile(new URL('./offline-worker.js',import.meta.url),'utf8');
 const build=html.match(/<meta name="tango-build" content="([a-f0-9]{40})">/i)?.[1]??'';
 const version=digest(JSON.stringify(entries)+worker);
 return {build,entries,version,source:'const SHELL = '+JSON.stringify({entries,version,build})+';\n'+worker};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const dir=resolve(process.argv[2]??'dist');
 const shell=await makeOfflineShell(dir);
 await writeFile(join(dir,'tango-offline-worker.js'),shell.source);
 console.log('Offline app shell: '+Object.keys(shell.entries).length+' checked build resources; no sample libraries.');
}
