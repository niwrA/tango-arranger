/** Reversible, deterministic conversion of a recorded fractional-MIDI timeline into a note proposal.
 * No score mutations and no assumptions that missing pitch at the start means a missed note.
 */
export type PitchFrame={
 timeSeconds:number;beat:number|null;midi:number|null;clarity:number|null;levelDbfs:number;
 /** Short level window centered on the pitch timestamp, when available. */
 releaseDbfs?:number;
};
export type PitchPostprocessOptions={
 pitchMode:'onset'|'median';pitchBiasCents:number;
 onsetGridBeats:number;durationGridBeats:number;
 separation:'sensitive'|'balanced'|'conservative';detectVibrato:boolean;
 rhythmGridBeats?:number;rhythmStrength?:number;
 releaseMode?:'level-aware';
};
export type ProcessedPitchNote={
 startBeat:number;durationBeats:number;pitch:number;intonationCents:number;
 vibrato:boolean;supportFrames:number;
};
export const DEFAULT_PITCH_POSTPROCESS:PitchPostprocessOptions={
 pitchMode:'median',pitchBiasCents:0,onsetGridBeats:0.25,durationGridBeats:0.25,
 separation:'balanced',detectVibrato:false
};
type Sample={time:number;beat:number;pitch:number;level:number;sourceIndex:number};
const median=(values:number[]):number=>{
 const sorted=[...values].sort((a,b)=>a-b);const n=sorted.length;
 return n? n%2?sorted[(n-1)/2]:(sorted[n/2-1]+sorted[n/2])/2:0;
};
const snap=(value:number,grid:number)=>grid>0?Math.round(value/grid)*grid:value;
const clamp=(value:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,value));

/** Conservative periodicity flag, not a calibrated voice/vibrato classifier. */
export function hasLikelyVibrato(samples:ReadonlyArray<{time:number;pitch:number}>):boolean{
 if(samples.length<12||samples.at(-1)!.time-samples[0].time<0.5)return false;
 const steps=samples.slice(1).map((s,i)=>s.time-samples[i].time).filter(d=>d>0.008&&d<0.2);
 const dt=median(steps);
 if(!dt||dt>0.09)return false; // Do not infer vibrato from severely undersampled data.
 const values=samples.map(s=>s.pitch);
 const residual=values.map((value,i)=>{
  const from=Math.max(0,i-4),to=Math.min(values.length,i+5);
  return value-values.slice(from,to).reduce((a,b)=>a+b,0)/(to-from);
 });
 const rms=Math.sqrt(residual.reduce((total,x)=>total+x*x,0)/residual.length);
 if(rms<0.075||rms>0.85)return false;
 const signs=residual.map(x=>Math.abs(x)>=0.02?Math.sign(x):0).filter(Boolean);
 const crossings=signs.slice(1).filter((sign,i)=>sign!==signs[i]).length;
 if(crossings<4)return false;
 let strongest=-1;
 for(let lag=2;lag<=Math.min(8,Math.floor(values.length/3));lag++){
  const rate=1/(lag*dt);
  if(rate<3.5||rate>7.5)continue;
  let dot=0,a=0,b=0;
  for(let i=0;i<residual.length-lag;i++){
   dot+=residual[i]*residual[i+lag];a+=residual[i]*residual[i];b+=residual[i+lag]*residual[i+lag];
  }
  if(a>0&&b>0)strongest=Math.max(strongest,dot/Math.sqrt(a*b));
 }
 return strongest>=0.62;
}

/** Correct short harmonic runs only when a nearby stable fundamental supports
 * the correction. Never fold a sustained, in-range melodic leap automatically.
 * Fractional MIDI is logarithmic: integer frequency ratios map to 12*log2(n).
 * Raw frames remain immutable. Ambiguous/out-of-range runs are left for rejection.
 */
export function correctHarmonicFrames(frames:ReadonlyArray<PitchFrame>,range?:readonly [number,number]):PitchFrame[]{
 const output=frames.map(f=>({...f}));
 const usable=(f:PitchFrame)=>f.midi!==null&&Number.isFinite(f.midi)&&f.clarity!==null&&f.clarity>=0.65;
 const inRange=(p:number)=>!range||p>=range[0]-0.5&&p<=range[1]+0.5;
 const ratios=[2,3,4,5,6,7,8,9,10,11,12].map(n=>12*Math.log2(n));
 for(let i=0;i<frames.length;){
  const first=frames[i];if(!usable(first)){i++;continue;}
  let end=i+1;
  while(end<frames.length&&usable(frames[end])&&Math.abs(frames[end].midi!-first.midi!)<=0.65&&frames[end].timeSeconds-frames[end-1].timeSeconds<=0.12)end++;
  const center=median(frames.slice(i,end).map(f=>f.midi!));
  const short=end-i<=3&&frames[end-1].timeSeconds-first.timeSeconds<=0.14;
  if(short||!inRange(center)){
   const neighbors=(from:number,to:number)=>frames.slice(from,to).filter(f=>usable(f)&&inRange(f.midi!)&&Math.abs(f.timeSeconds-first.timeSeconds)<=0.30);
   const left=neighbors(Math.max(0,i-5),i),right=neighbors(end,Math.min(frames.length,end+5));
   const stable=(a:PitchFrame[])=>a.length>=2&&Math.max(...a.map(f=>f.midi!))-Math.min(...a.map(f=>f.midi!))<=0.65?median(a.map(f=>f.midi!)):null;
   const a=stable(left),b=stable(right);
   const harmonic=(p:number)=>ratios.some(d=>Math.abs(Math.abs(center-p)-d)<=0.45);
   const candidates=[a,b].filter((p):p is number=>p!==null&&harmonic(p));
   // In-range runs need either matching anchors or a single-frame edge glitch.
   const agreed=a!==null&&b!==null&&Math.abs(a-b)<=0.55;
   const target=candidates.length&&(agreed||!inRange(center)||end-i===1)?candidates[0]:null;
   if(target!==null&&!(candidates.length===2&&Math.abs(candidates[0]-candidates[1])>0.55)){
    const delta=target-center;
    const shift=ratios.map(d=>Math.sign(delta)*d).sort((x,y)=>Math.abs(x-delta)-Math.abs(y-delta))[0];
    for(let k=i;k<end;k++)output[k].midi=frames[k].midi!+shift;
   }
  }
  i=end;
 }
 return output;
}

// Estimate the end of the audible note, not the end of its still-recognizable
// pitch tail. Only examine the terminal decline, so dips inside a sustained
// note (e.g. vibrato or a change in bow pressure) are left intact.
function audibleRelease(group:readonly Sample[],frames:readonly PitchFrame[],interval:number,dt:number){
 const first=group[0],last=group.at(-1)!;
 const fallback=last.beat+interval;
 const next=frames[last.sourceIndex+1];
 const releaseLevel=(f:PitchFrame)=>typeof f.releaseDbfs==='number'&&Number.isFinite(f.releaseDbfs)?f.releaseDbfs:f.levelDbfs;
 const recent=group.filter(s=>s.time>=last.time-0.24).map(s=>({beat:s.beat,level:releaseLevel(frames[s.sourceIndex])}));
 const peak=Math.max(...recent.map(s=>s.level));
 const threshold=peak-10;
 // A floor or a fall still inside the live pitch run is not enough on its
 // own; require a quiet or clearly different next bin after the group.
 const adjacent=next?.beat!=null&&next.timeSeconds>last.time&&next.timeSeconds-last.time<=dt*1.6;
 const quiet=adjacent&&Number.isFinite(releaseLevel(next))&&releaseLevel(next)<=threshold;
 const changed=adjacent&&next.midi!==null&&(next.clarity??0)>=0.65&&
  Math.abs(next.midi-frames[last.sourceIndex].midi!)>=0.85;
 if(quiet||changed){
  const tail=quiet?[...recent,{beat:next.beat!,level:releaseLevel(next)}]:recent;
  let crossing=tail.length;
  while(crossing>0&&tail[crossing-1].level<=threshold)crossing--;
  if(crossing>0&&crossing<tail.length){
   const before=tail[crossing-1],after=tail[crossing];
   const fraction=(before.level-threshold)/(before.level-after.level);
   return Math.min(fallback,Math.max(first.beat+interval*0.5,before.beat+fraction*(after.beat-before.beat)));
  }
  if(changed)return Math.min(fallback,(last.beat+next.beat!)/2);
 }
 return fallback;
}

/** The frame beat is relative to recording start: count-in beats (< 0) are excluded. */
export function reprocessPitchFrames(
 frames:ReadonlyArray<PitchFrame>,options:PitchPostprocessOptions,
 scoreShiftSemitones:number,totalBeats:number,
 soundingRange?:readonly [number,number]
):ProcessedPitchNote[]{
 if(!Number.isFinite(totalBeats)||totalBeats<=0||!Number.isFinite(scoreShiftSemitones))return [];
 const all=correctHarmonicFrames(frames.filter(f=>Number.isFinite(f.timeSeconds)&&f.beat!==null&&Number.isFinite(f.beat)&&
  f.beat!>=0&&f.beat!<totalBeats).sort((a,b)=>a.timeSeconds-b.timeSeconds),soundingRange);
 const valid=(f:PitchFrame)=>f.midi!==null&&Number.isFinite(f.midi)&&f.clarity!==null&&f.clarity>=0.65&&
  (!soundingRange||(f.midi!>=soundingRange[0]-0.5&&f.midi!<=soundingRange[1]+0.5))&&
   f.midi!-scoreShiftSemitones>=0&&f.midi!-scoreShiftSemitones<=127;
 // Reject isolated attack-time subharmonics (often one or more octaves low).
 // Only classify an outlier when stable pitch on BOTH sides agrees; real
 // melodic leaps must remain untouched.
 const transientIndices=new Set<number>();
 for(let i=0;i<all.length;i++){
  const frame=all[i];if(!valid(frame))continue;
  const before=all.slice(Math.max(0,i-3),i).filter(valid);
  const after=all.slice(i+1,i+4).filter(valid);
  if(!before.length||!after.length)continue;
  const a=before.at(-1)!,b=after[0];
  if(Math.abs(a.midi!-b.midi!)<=0.55&&
   Math.abs(frame.midi!-a.midi!)>=8&&
   Math.abs(frame.midi!-b.midi!)>=8)transientIndices.add(i);
 }
 const samples:Sample[]=[];
 all.forEach((f,i)=>{if(valid(f)&&!transientIndices.has(i))samples.push({time:f.timeSeconds,beat:f.beat!,pitch:f.midi!-scoreShiftSemitones,
  level:Number.isFinite(f.levelDbfs)?f.levelDbfs:-90,sourceIndex:i});});
 if(!samples.length)return [];
 const dt=median(samples.slice(1).map((s,i)=>s.time-samples[i].time).filter(t=>t>0.015&&t<0.12))||0.05;
 const db=median(samples.slice(1).map((s,i)=>s.beat-samples[i].beat).filter(b=>b>0&&b<0.5))||0.1;
 const interval=clamp(db,0.025,0.25);
 const secondsPerBeat=dt/db;
 const gapLimit=Math.max(dt*2.1,{sensitive:0.10,balanced:0.15,conservative:0.22}[options.separation]*secondsPerBeat);
 const pitchThreshold={sensitive:0.60,balanced:0.77,conservative:0.95}[options.separation];
 const dipThreshold={sensitive:7,balanced:10,conservative:15}[options.separation];
 const priorGrid=options.rhythmGridBeats??0;
 const strength=clamp(options.rhythmStrength??0,0,1);
 const phase=estimateRhythmOffset(samples.filter((x,i)=>i===0||x.time-samples[i-1].time>dt*1.5||Math.abs(x.pitch-samples[i-1].pitch)>1).map(x=>x.beat),priorGrid);
 const groups:Sample[][]=[];let group:Sample[]=[];
 const close=()=>{if(group.length)groups.push(group);group=[];};
 for(let i=0;i<samples.length;i++){
  const s=samples[i];
  if(group.length){
   const prev=group.at(-1)!;
   const elapsed=s.time-prev.time;
   const gap=all.slice(prev.sourceIndex+1,s.sourceIndex);
   const before=median(group.slice(-4).map(x=>x.level));
   const after=median(samples.slice(i,i+3).map(x=>x.level));
   const gapBottom=gap.length?Math.min(...gap.map(f=>Number.isFinite(f.levelDbfs)?f.levelDbfs:-90)):Infinity;
   // Short breath/consonant-like dips can mark a repeated same-pitch note.
   // Never assume every gap is an articulation: user can validate and split manually.
   const articulation=gap.length>0&&elapsed>dt*1.5&&
    Math.min(before,after)-gapBottom>=dipThreshold&&
    (options.separation==='sensitive'||gap.length>=2);
   // Guitar pick attacks can briefly lose tracking or produce an octave-low
   // subharmonic. If the stable pitch resumes, treat a supported interruption
   // as a possible re-attack rather than extending the old note through it.
   const samePitchReturn=group.length>=2&&Math.abs(
    median(group.slice(-3).map(x=>x.pitch))-median(samples.slice(i,i+3).map(x=>x.pitch)))<0.5;
   const hasTransient=gap.some((_,j)=>transientIndices.has(prev.sourceIndex+1+j));
   const recentLevels=group.slice(-3).map(x=>x.level);
   const preLevel=median(recentLevels);
   const valley=Math.min(...recentLevels,...gap.map(f=>f.levelDbfs));
   const recovered=s.level-valley>=6;
   const gapAttack=gap.length>0&&samePitchReturn&&s.beat-group[0].beat>=0.125&&
    ((hasTransient&&gap.length>=2)||
     (valley<=preLevel-6&&recovered));
   const previousCenter=median(group.slice(-Math.min(group.length,7)).map(x=>x.pitch));
   const future=samples.slice(i,i+3).filter(x=>x.time-s.time<=0.16);
   const futureCenter=median(future.map(x=>x.pitch));
   const jump=future.length>=2&&Math.abs(futureCenter-previousCenter)>=pitchThreshold&&
    future.slice(0,2).every(x=>Math.abs(x.pitch-previousCenter)>=pitchThreshold*0.72&&
      Math.sign(x.pitch-previousCenter)===Math.sign(futureCenter-previousCenter));
   // A deep short signal valley without null pitch may also mark rearticulation.
   const nearbyBefore=group.slice(-4).map(x=>x.level);
   const nearbyAfter=samples.slice(i+1,i+4).map(x=>x.level);
   const levelNotch=nearbyBefore.length>=2&&nearbyAfter.length>=2&&
     Math.min(median(nearbyBefore),median(nearbyAfter))-s.level>=dipThreshold+3&&
     s.beat-group[0].beat>=0.10;
   // The practice recorder samples pitch roughly every 0.167 beats, so a
   // re-attack may appear as just one low-level frame. Compare peaks across
   // three frames on each side rather than relying on tightly spaced samples.
   const left=samples.slice(Math.max(0,i-3),i);
   const right=samples.slice(i+1,i+4);
   const localDip=left.length===3&&right.length===3&&
    left[0].time>=group[0].time&&
    s.beat-group[0].beat>=0.18&&
    Math.max(...left.map(x=>x.level))-s.level>=6&&
    Math.max(...right.map(x=>x.level))-s.level>=4&&
    Math.abs(median(left.map(x=>x.pitch))-median(right.map(x=>x.pitch)))<0.5&&
    Math.abs(median(left.map(x=>x.pitch))-s.pitch)<0.5;
   const nearGrid=priorGrid>0&&Math.abs(s.beat-phase-snap(s.beat-phase,priorGrid))<=priorGrid*(0.12+0.18*strength);
   const rhythmicAttack=strength>0&&nearGrid&&samePitchReturn&&group.length>=2&&s.beat-group[0].beat>=priorGrid*0.55&&
    left.length>=2&&right.length>=2&&Math.max(...left.map(x=>x.level))-s.level>=6-2*strength&&Math.max(...right.map(x=>x.level))-s.level>=4-2*strength;
   if(elapsed>gapLimit||articulation||jump||levelNotch||localDip||gapAttack||rhythmicAttack)close();
  }
  group.push(s);
 }
 close();
 const detected:ProcessedPitchNote[]=[];
 for(const g of groups){
  if(g.length<2||g.at(-1)!.time-g[0].time<0.045)continue;
  const rawPitch=options.pitchMode==='onset'?median(g.slice(0,3).map(s=>s.pitch)):median(g.map(s=>s.pitch));
  const pitch=clamp(Math.round(rawPitch+clamp(options.pitchBiasCents,-50,50)/100),0,127);
  const startBeat=g[0].beat;
  const end=options.releaseMode==='level-aware'&&!options.onsetGridBeats&&!options.durationGridBeats
   ?audibleRelease(g,all,interval,dt):g.at(-1)!.beat+interval;
  const durationBeats=Math.min(totalBeats,end)-startBeat;
  detected.push({startBeat,durationBeats,pitch,intonationCents:Math.round((rawPitch-pitch)*100),
   vibrato:options.detectVibrato&&hasLikelyVibrato(g),supportFrames:g.length});
 }
 const selected=selectRhythmicCandidates(detected,priorGrid,strength,interval);
 return quantizeMicrophoneNotes(selected,totalBeats,options.onsetGridBeats,options.durationGridBeats,options.onsetGridBeats||options.durationGridBeats?{grid:options.rhythmGridBeats,strength:options.rhythmStrength}:{});
}

/** Reject weak transitional candidates only under a sufficiently strong
 * explicit subdivision prior. This is inference, not quantization: the original
 * frames remain available and a free-rhythm replay retains the candidates.
 * Support is measured relative to the sampling interval and expected note size.
 */
export function selectRhythmicCandidates(notes:readonly ProcessedPitchNote[],grid:number,strength:number,frameBeats:number):ProcessedPitchNote[]{
 if(!(grid>0)||!(frameBeats>0)||strength<0.5||notes.length<3)return [...notes];
 const expectedFrames=grid/frameBeats;
 if(expectedFrames<4)return [...notes]; // insufficient resolution to distinguish a short attack
 const phase=estimateRhythmOffset(notes.filter(n=>n.supportFrames>=expectedFrames*0.4).map(n=>n.startBeat),grid);
 const strong=(n:ProcessedPitchNote)=>n.supportFrames>=Math.max(3,expectedFrames*0.4);
 const slot=(n:ProcessedPitchNote)=>Math.round((n.startBeat-phase)/grid);
 const harmonic=(a:number,b:number)=>[2,3,4,5,6,7,8,9,10,11,12].some(r=>Math.abs(Math.abs(a-b)-12*Math.log2(r))<=0.65);
 return notes.filter((n,i)=>{
  if(strong(n)||n.durationBeats>=grid*(0.30+0.12*strength))return true;
  const neighbors=[notes[i-1],notes[i+1]].filter((x):x is ProcessedPitchNote=>!!x&&strong(x)&&Math.abs(x.startBeat-n.startBeat)<=grid*1.25);
  if(!neighbors.length)return true;
  const related=neighbors.some(x=>x.pitch===n.pitch||harmonic(x.pitch,n.pitch));
  const collision=neighbors.some(x=>slot(x)===slot(n));
  const offGrid=Math.abs(n.startBeat-phase-snap(n.startBeat-phase,grid))>grid*0.22;
  // A weak harmonic or duplicate next to a stronger attack is not a new
  // written note merely because it occupies a different rounded slot.
  return !(related&&(collision||offGrid||strength>=0.85)||collision&&offGrid&&strength>=0.85);
 });
}

/** Robust phase estimate, limited to a fraction of one subdivision. */
export function estimateRhythmOffset(attacks:readonly number[],grid:number):number{
 if(!(grid>0)||attacks.length<4)return 0;
 const residuals=attacks.map(a=>a-snap(a,grid));
 const offset=median(residuals);
 const mad=median(residuals.map(x=>Math.abs(x-offset)));
 return mad<=grid*0.18?clamp(offset,-grid*0.24,grid*0.24):0;
}
export type RhythmAlignment={grid?:number;strength?:number;targets?:readonly number[]};
/** Monophonic ordered assignment. A coarse grid is relaxed, never used to delete attacks.
 * Dynamic programming minimizes total onset displacement; skipped slots remain legal.
 */
export function quantizeMicrophoneNotes<T extends {startBeat:number;durationBeats?:number;supportFrames?:number}>(
 notes:readonly T[],totalBeats:number,onsetGrid:number,durationGrid:number,prior:RhythmAlignment={}
):Array<T&{durationBeats:number}>{
 if(!Number.isFinite(totalBeats)||totalBeats<=0)return [];
 const ordered=notes.filter(n=>Number.isFinite(n.startBeat)&&n.startBeat>=0&&n.startBeat<totalBeats&&Number.isFinite(n.durationBeats)&&n.durationBeats!>0).slice().sort((a,b)=>a.startBeat-b.startBeat);
 if(!ordered.length)return [];
 const strength=clamp(prior.strength??0,0,1);
 const meterGrid=prior.grid??0;
 const roundBeat=(beat:number)=>Number(beat.toFixed(6));
 const lastBeat=Math.max(0,roundBeat(totalBeats)-1e-6);
 let starts=ordered.map(n=>Math.min(lastBeat,roundBeat(n.startBeat)));
 const targets=strength>0?[...new Set((prior.targets??[]).filter(t=>Number.isFinite(t)&&t>=0&&t<totalBeats))].sort((a,b)=>a-b):[];
 const guideGrid=strength>0?meterGrid:0;
 if(onsetGrid>0||guideGrid>0||targets.length){
  // Use one phase reference only for a regular grid, not for unequal pattern slots.
  const phase=guideGrid>0?estimateRhythmOffset(starts,guideGrid)*strength:0;
  const lowerBound=(n:number)=>{
   let lo=0,hi=targets.length;
   while(lo<hi){const mid=(lo+hi)>>1;if(targets[mid]<n)lo=mid+1;else hi=mid;}
   return lo;
  };
  const costs:number[][]=[],parents:number[][]=[];
  const candidates=starts.map(raw=>{
   const values=new Map<number,number>();
   const add=(beat:number,cost:number)=>{
    const at=roundBeat(beat);
    if(at>=0&&at<=lastBeat)values.set(at,Math.min(cost,values.get(at)??Infinity));
   };
   const desired=Math.max(0,raw-phase);
   const targetRadius=targets.length?0.5:guideGrid*0.65;
   const guides:number[]=[];
   if(guideGrid>0)for(let k=-1;k<=1;k++){
    const v=snap(desired,guideGrid)+k*guideGrid;
    if(v>=0&&v<=lastBeat&&Math.abs(v-desired)<=targetRadius)guides.push(v);
   }
   for(let j=lowerBound(raw-targetRadius);j<targets.length&&targets[j]<=raw+targetRadius;j++)guides.push(targets[j]);
   const nearestGuide=guides.length?Math.min(...guides.map(v=>Math.abs(v-desired))):Infinity;
   const guided=guides.length>0;
   // Raw is always a legal fallback. Never move an attack a whole beat simply
   // to make it fit a coarse grid. Strong explicit targets outrank a generic
   // onset grid; at zero strength this is ordinary onset/duration quantization.
   const genericLimit=onsetGrid>0?onsetGrid*1.001:0;
   const genericCost=(at:number)=>guided?4*strength*Math.min((0.5)**2,Math.min(...guides.map(v=>(v-at)**2))):0;
   add(raw,genericLimit**2+genericCost(raw)+(guided?strength*targetRadius**2:0));
   if(onsetGrid>0){
    const base=snap(raw,onsetGrid);
    for(let k=-1;k<=1;k++){
     const v=base+k*onsetGrid;
     if(Math.abs(v-raw)<=genericLimit)add(v,(v-raw)**2+genericCost(v));
    }
   }
   for(const v of guides){
    const shifted=raw+(v-raw)*strength;
    // A soft prior can move toward its target without forcing a subdivision.
    const distance=Math.abs(v-desired);
    add(shifted,distance**2+(1-strength)*Math.max(nearestGuide**2,genericLimit**2));
   }
   return [...values.entries()].sort((a,b)=>a[0]-b[0]);
  });
  for(let i=0;i<ordered.length;i++){
   costs[i]=[];parents[i]=[];
   let j=0,best=i===0?0:Infinity,parent=-1;
   for(const [v,cost] of candidates[i]){
    if(i>0)while(j<candidates[i-1].length&&candidates[i-1][j][0]<v){
     if(costs[i-1][j]<best){best=costs[i-1][j];parent=j;}
     j++;
    }
    costs[i].push(best+cost);parents[i].push(parent);
   }
  }
  let j=costs.at(-1)!.reduce((best,c,k,a)=>c<a[best]?k:best,0);
  if(Number.isFinite(costs.at(-1)![j]))for(let i=ordered.length-1;i>=0;i--){starts[i]=candidates[i][j][0];j=parents[i][j];}
 }
 // Equal or sub-resolution source positions cannot describe distinct
 // monophonic attacks. Keep the best supported candidate at that position.
 const distinct:Array<{note:T;start:number}>=[];
 const support=(n:T)=>n.supportFrames??n.durationBeats??0;
 for(let i=0;i<ordered.length;i++){
  const last=distinct.at(-1);
  if(last?.start===starts[i]){
   if(support(ordered[i])>support(last.note))last.note=ordered[i];
  }else distinct.push({note:ordered[i],start:starts[i]});
 }

 return distinct.flatMap(({note,start:startBeat},i)=>{
  const next=distinct[i+1]?.start??totalBeats;
  const raw=note.durationBeats!,spacing=next-startBeat;
  const rhythmic=durationGrid>0&&strength>0&&Math.abs(spacing-durationGrid)<=durationGrid*0.2&&raw>=spacing*0.25?spacing:raw;
  const length=durationGrid>0?Math.max(durationGrid,snap(rhythmic,durationGrid)):raw;
  const durationBeats=Math.min(spacing,roundBeat(Math.min(length,spacing)));
  return durationBeats>0?[{...note,startBeat,durationBeats}]:[];
 });
}
