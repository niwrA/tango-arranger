import {pitchClass,type SmartHarmony} from './smartHarmony';
import {fingerboardStrings} from './stringFingerboard';

export type ViolinChordString={stringMidi:number;pitch:number;fret:number};
export type ViolinChordGrip={strings:(ViolinChordString|null)[];omitted:number[];bassMissing:boolean};
const finger=(fret:number)=>fret<=2?1:fret<=4?2:fret<=6?3:4;
/** Physical low-to-high G–D–A–E. Keep stops in a compact first-position
 * hand shape; bowable lanes are contiguous rather than skipping a string. */
export function violinChordGrip(harmony:SmartHarmony,range:[number,number]):ViolinChordGrip|undefined{
 const strings=[...fingerboardStrings('Violin')].reverse();
 const required=[...new Set(harmony.pitchClasses)];
 if(required.length<2)return;
 const allowed=new Set([...required,...(harmony.bass!==undefined?[harmony.bass]:[])]);
 const choices=strings.map(s=>Array.from({length:8},(_,fret)=>({fret,pitch:s.midi+fret,stringMidi:s.midi}))
  .filter(n=>n.pitch>=range[0]&&n.pitch<=range[1]&&allowed.has(pitchClass(n.pitch))));
 let best:ViolinChordGrip|undefined,bestCost=Infinity;
 for(let low=0;low<strings.length-1;low++)for(let high=low+1;high<strings.length;high++){
  const grip:(ViolinChordString|null)[]=strings.map(()=>null);
  const search=(index:number)=>{
   if(index<=high){
    for(const n of choices[index]){
     if(index>low&&n.pitch<grip[index-1]!.pitch)continue;
     // A finger can stop two adjacent strings at the same offset, not
     // two different offsets or separated strings.
     if(n.fret&&grip.some((p,i)=>p?.fret&&finger(p.fret)===finger(n.fret)&&(p.fret!==n.fret||index-i!==1)))continue;
     grip[index]=n;search(index+1);grip[index]=null;
    }
    return;
   }
   const notes=grip.slice(low,high+1) as ViolinChordString[],stops=notes.filter(n=>n.fret>0);
   const span=stops.length>1?Math.max(...stops.map(n=>n.fret))-Math.min(...stops.map(n=>n.fret)):0;
   if(span>5)return;
   const classes=new Set(notes.map(n=>pitchClass(n.pitch)));
   if(classes.size<2)return;
   const omitted=required.filter(pc=>!classes.has(pc));
   const bassMissing=harmony.bass!==undefined&&pitchClass(notes[0].pitch)!==harmony.bass;
   const cost=(bassMissing?55:0)+omitted.reduce((total,pc)=>total+(pc===required[1]?25:pc===required[2]?7:15),0)
    +(4-notes.length)*4+span*.65+stops.reduce((sum,n)=>sum+n.fret*.18,0)+low*.4;
   if(cost<bestCost){bestCost=cost;best={strings:[...grip],omitted,bassMissing};}
  };
  search(low);
 }
 return best;
}
export function violinChordGesture(grip:ViolinChordGrip|undefined,order:'up'|'down'|'rise-fall'|'fall-rise'){
 const voices=grip?.strings.filter((n):n is ViolinChordString=>!!n)??[];
 if(order==='up')return voices;
 if(order==='down')return voices.reverse();
 if(order==='rise-fall')return [...voices,...voices.slice(0,-1).reverse()];
 voices.reverse();return [...voices,...voices.slice(0,-1).reverse()];
}
