export type BackendAvailability='unconfigured'|'checking'|'available'|'unavailable';

export function backendStatusUrl(configured:string|undefined):URL|null{
  if(!configured?.trim())return null;
  try{
    const url=new URL(configured.trim());
    const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
    if(url.protocol!=='https:'&&!(url.protocol==='http:'&&loopback))return null;
    if(url.username||url.password||url.search||url.hash||url.pathname!=='/')return null;
    return new URL('/api/v1/status',url);
  }catch{return null;}
}

export async function probeBackend(url:URL,signal:AbortSignal,request:typeof fetch=fetch):Promise<boolean>{
  try{
    const response=await request(url,{method:'GET',cache:'no-store',credentials:'omit',
      redirect:'error',referrerPolicy:'no-referrer',signal});
    if(!response.ok||signal.aborted)return false;
    const value:unknown=await response.json();
    if(signal.aborted||typeof value!=='object'||value===null)return false;
    const status=value as Record<string,unknown>;
    return status.service==='tango-arranger-backend'&&status.protocolVersion===1;
  }catch{return false;}
}
