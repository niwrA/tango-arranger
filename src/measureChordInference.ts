import {projectInstruments,sectionKey,soundingChord,type Note,type Project} from './music';

type EvidenceNote=Pick<Note,'pitch'|'start'|'duration'|'source'>;
type ChordSuggestion={measure:number;chord:string};
const names=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const qualities=[
 ['', [0,4,7]],['m',[0,3,7]],['dim',[0,3,6]],
 ['7',[0,4,7,10]],['maj7',[0,4,7,11]],['m7',[0,3,7,10]],['m7b5',[0,3,6,10]]
] as const;
const EPS=1e-7;

function inferChord(notes:readonly EvidenceNote[],start:number,end:number):string|undefined{
 const clips=notes.map(n=>({pitch:n.pitch,from:Math.max(start,n.start),to:Math.min(end,n.start+n.duration)}))
  .filter(n=>n.to-n.from>EPS);
 const edges=[...new Set(clips.flatMap(n=>[n.from,n.to]))].sort((a,b)=>a-b);
 const weights=Array<number>(12).fill(0),basses=Array<number>(12).fill(0);
 let texture=0;
 for(let i=0;i+1<edges.length;i++){
  const from=edges[i],span=edges[i+1]-from;
  const pitches=clips.filter(n=>n.from<=from+EPS&&n.to>from+EPS).map(n=>n.pitch);
  if(!pitches.length)continue;
  // Octave doublings and copies in other parts do not multiply the evidence.
  for(const pc of new Set(pitches.map(p=>p%12)))weights[pc]+=span;
  const lowest=Math.min(...pitches);
  if(Math.max(...pitches)-lowest>=5){basses[lowest%12]+=span;texture+=span;}
 }
 const total=weights.reduce((a,b)=>a+b,0),peak=Math.max(...weights);
 if(peak<.18)return undefined;
 const meaningful=Math.max(.12,peak*.18);
 const candidates:{name:string;score:number}[]=[];
 for(let root=0;root<12;root++)for(const [quality,intervals] of qualities){
  const tones=intervals.map(step=>(root+step)%12);
  if(tones.some(pc=>weights[pc]<meaningful))continue;
  if(tones.length===4&&weights[tones[3]]<Math.max(.22,peak*.34,total*.095))continue;
  const coverage=tones.reduce((acc,pc)=>acc+weights[pc],0)/total;
  if(coverage<.81)continue;
  // A recurring bass helps distinguish a root from alternate names, but
  // never stands in for missing chord tones or dictates slash notation.
  const bass=texture?basses[root]/texture:0;
  const score=coverage+.13*bass-(tones.length===4?.045:0);
  candidates.push({name:names[root]+quality,score});
 }
 candidates.sort((a,b)=>b.score-a.score);
 const [best,second]=candidates;
 return best&&(!second||best.score-second.score>=.035)?best.name:undefined;
}

/** Infer one written-key chord per blank measure, using only supplied notes.
 * Durations are clipped at measure edges; nothing is carried across a rest.
 * Chord strings already entered are never changed. */
export function fillBlankMeasureChords(p:Project,notes:readonly EvidenceNote[],measures?:Iterable<number>){
 const pending=new Set(measures??p.bars.map((_,i)=>i));
 const byMeasure=new Map<number,EvidenceNote[]>();
 for(const n of notes){
  if(n.source==='generated'||!Number.isInteger(n.pitch)||n.pitch<0||n.pitch>127||
    !Number.isFinite(n.start)||!Number.isFinite(n.duration)||n.duration<=0)continue;
  const first=Math.max(0,Math.floor(n.start/p.beats));
  const last=Math.min(p.bars.length-1,Math.floor((n.start+n.duration-EPS)/p.beats));
  for(let bar=first;bar<=last;bar++){
   if(!pending.has(bar)||p.bars[bar].chord.trim())continue;
   const bucket=byMeasure.get(bar)??[];
   bucket.push(n);byMeasure.set(bar,bucket);
  }
 }
 const suggestions:ChordSuggestion[]=[];
 const bars=p.bars.map((bar,measure)=>{
  const bucket=byMeasure.get(measure);
  if(!bucket)return bar;
  const start=measure*p.beats,end=start+p.beats;
  const chord=inferChord(bucket,start,end);
  if(!chord)return bar;
  // Don't flatten two independently supported harmonies into one guess.
  const mid=start+Math.ceil(p.beats/2);
  const early=inferChord(bucket,start,mid),late=inferChord(bucket,mid,end);
  if(early&&late&&early.match(/^[A-G][#b]?/)?.[0]!==late.match(/^[A-G][#b]?/)?.[0])return bar;
  const written=soundingChord(chord,sectionKey(p,bar.section));
  suggestions.push({measure,chord:written});
  return {...bar,chord:written};
 });
 return {project:suggestions.length?{...p,bars}:p,suggestions};
}

/** Use the lead and active written parts, not the arranger's own output.
 * A protected empty measure must not revive obsolete notes from another score. */
export function fillChordsBeforeGenerate(p:Project){
 if(p.bars.every(bar=>bar.chord.trim()))return {project:p,suggestions:[] as ChordSuggestion[]};
 const notes:EvidenceNote[]=p.bars.flatMap((bar,i)=>bar.melody.map(n=>({...n,start:i*p.beats+n.start})));
 for(const inst of projectInstruments(p)){
  const isProtected=(n:Note)=>p.protectedBars?.[`${inst}:${Math.floor((n.start+EPS)/p.beats)}`];
  const imported=p.importedScore?.[inst];
  const active=p.generatedScore?.[inst];
  if(active)notes.push(...active.filter(n=>!imported||!isProtected(n)));
  if(imported)notes.push(...imported.filter(n=>!!isProtected(n)||!active));
 }
 return fillBlankMeasureChords(p,notes);
}

export function chordSuggestionSummary(suggestions:readonly ChordSuggestion[]){
 const shown=suggestions.slice(0,4).map(({measure,chord})=>`m.${measure+1}: ${chord}`).join(', ');
 return suggestions.length>4?`${shown}, +${suggestions.length-4} more`:shown;
}
