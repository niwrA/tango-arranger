export type PianoOctaves='off'|'up'|'down';
/** The contact owns only playable notes; an octave outside the instrument is omitted. */
export function pianoOctaveNotes(pitch:number,doubling:PianoOctaves,[low,high]:readonly [number,number]):number[]{
 if(!Number.isInteger(pitch)||pitch<low||pitch>high)return [];
 const octave=pitch+(doubling==='up'?12:doubling==='down'?-12:0);
 return octave!==pitch&&octave>=low&&octave<=high?[pitch,octave]:[pitch];
}
export type PianoChordQuality='major'|'minor'|'dominant7'|'diminished';
const shape:Record<PianoChordQuality,readonly number[]>={major:[0,4,7],minor:[0,3,7],dominant7:[0,4,7,10],diminished:[0,3,6]};
export function pianoManualChord(root:number,quality:PianoChordQuality,range:readonly [number,number]):number[]{
 const pitches=shape[quality]?.map(step=>root+step)??[];
 return Number.isInteger(root)&&pitches.every(p=>p>=range[0]&&p<=range[1])?pitches:[];
}
export function pianoSurfaceVelocity(base:number,position?:number):number{
 const v=Number.isFinite(base)?base:84;
 const pressure=position!==undefined&&Number.isFinite(position)?(.68+Math.max(0,Math.min(1,position))*.52):1;
 return Math.min(127,Math.max(1,Math.round(v*pressure)));
}
/** Key-up remains an authored note-off. This pedal affects live voices only. */
export function createPianoRecordMonitor(){
 type Voice={release:()=>void;stop:()=>void};
 let down=false;
 const active=new Map<string,Voice>(),latched=new Map<string,Voice>();
 function attach(id:string,voice:Voice){
  active.set(id,voice);
  return {release(){const current=active.get(id);if(!current)return;active.delete(id);if(down)latched.set(id,current);else current.release();},
   stop(){const current=active.get(id)??latched.get(id);active.delete(id);latched.delete(id);current?.stop();}};
 }
 function pedal(value:boolean){
  if(down===value)return;down=value;
  if(!down){for(const v of latched.values())v.release();latched.clear();}
 }
 function clear(){
  down=false;
  for(const v of active.values())v.stop();for(const v of latched.values())v.stop();
  active.clear();latched.clear();
 }
 return {attach,pedal,clear};
}
