export type GestureSample={time:number;pitch:number};
export type SlideSpec={start:number;end:number;durationMs:number};
type SlideNote={pitch:number;slideTo?:number;approachSlideFrom?:number;unresolvedSlide?:true;stringGlissando?:{interval:number;beats:number};pianoGlissando?:unknown;gesture?:{contour:string;points:readonly {at:number;pitch:number}[];partner?:readonly unknown[];tremolo?:boolean}};
export type PracticeSlideTarget={kind:'note'}|{kind:'manual';reason:string}|{kind:'slide';spec:SlideSpec};
export function practiceSlideTarget(note:SlideNote|null,selectedPitch:number|null,transpose:number,holdMs:number,msPerBeat:number,family:string):PracticeSlideTarget{
 if(!note)return {kind:'note'};
 const marks=[note.stringGlissando!==undefined,note.pianoGlissando!==undefined,note.slideTo!==undefined,note.approachSlideFrom!==undefined,note.gesture!==undefined,note.unresolvedSlide===true];
 if(!marks.some(Boolean))return {kind:'note'};
 const manual=(reason:string):PracticeSlideTarget=>({kind:'manual',reason});
 if(note.unresolvedSlide||marks.filter(Boolean).length!==1)return manual('Slide endpoints unresolved');
 if(note.pianoGlissando||!['Violin','Contrabass','Voice','Guitar'].includes(family))return manual('Slide not assessed on this instrument');
 if(selectedPitch!==note.pitch+transpose)return manual('Slide not assessed for this pitch');
 let start=note.pitch,end=note.pitch,durationMs=holdMs;
 if(note.stringGlissando){end+=note.stringGlissando.interval;durationMs=note.stringGlissando.beats*msPerBeat;}
 else if(note.slideTo!==undefined)end=note.slideTo;
 else if(note.approachSlideFrom!==undefined)start=note.approachSlideFrom;
 else if(note.gesture){
  const g=note.gesture,p=g.points;
  if(g.partner?.length||g.tremolo||!['up','down'].includes(g.contour)||p.length<2||p[0].at!==0||p[p.length-1].at!==1||p[0].pitch!==note.pitch)return manual('Slide contour not assessed');
  const direction=g.contour==='up'?1:-1;
  if(p.some((point,i)=>!Number.isFinite(point.pitch)||!Number.isFinite(point.at)||(i>0&&(point.at<=p[i-1].at||(point.pitch-p[i-1].pitch)*direction<0))))return manual('Slide contour not assessed');
  end=p[p.length-1].pitch;
 }
 start+=transpose;end+=transpose;
 if(![start,end,durationMs].every(Number.isFinite)||start<0||start>127||end<0||end>127||durationMs<=0||Math.abs(end-start)<.5)return manual('Slide endpoints unresolved');
 return {kind:'slide',spec:{start,end,durationMs}};
}
export function slideEndpointTolerance(spec:SlideSpec,toleranceCents:number){
 return Math.min(Math.abs(spec.end-spec.start)/3,Math.max(.25,Number.isFinite(toleranceCents)?toleranceCents/100:.25));
}
export function slideEvidence(samples:readonly GestureSample[],spec:SlideSpec,toleranceCents:number){
 const distance=spec.end-spec.start,span=Math.abs(distance),direction=Math.sign(distance),tolerance=slideEndpointTolerance(spec,toleranceCents);
 if(![spec.start,spec.end,spec.durationMs].every(Number.isFinite)||span<.5||spec.durationMs<=0||!samples.length)return {progress:0,complete:false};
 // Use the most recent start-zone sample: a long held start or an abandoned
 // attempt must not poison an otherwise valid subsequent slide.
 let trace:GestureSample[]=[];
 for(const sample of samples){
  if(!Number.isFinite(sample.time)||!Number.isFinite(sample.pitch)){trace=[];continue;}
  const previous=trace.at(-1);
  if(previous&&(sample.time<=previous.time||sample.time-previous.time>150))trace=[];
  if(Math.abs(sample.pitch-spec.start)<=tolerance)trace=[sample];
  else if(trace.length)trace.push(sample);
 }
 if(!trace.length)return {progress:0,complete:false};
 const latest=trace[trace.length-1],progress=Math.max(0,Math.min(1,(latest.pitch-spec.start)/distance));
 if(trace.length<3)return {progress,complete:false};
 let reverse=0,intermediate=false;
 for(let i=1;i<trace.length;i++){
  const step=(trace[i].pitch-trace[i-1].pitch)*direction;
  if(step<-.18)reverse-=step;
  const p=(trace[i].pitch-spec.start)/distance;
  if(p>.15&&p<.85&&Math.abs(trace[i].pitch-spec.start)>tolerance&&Math.abs(trace[i].pitch-spec.end)>tolerance)intermediate=true;
  if(p< -tolerance/span||p>1+tolerance/span)return {progress:0,complete:false};
 }
 const elapsed=latest.time-trace[0].time;
 return {progress,complete:intermediate&&reverse<=Math.max(.5,span*.35)&&elapsed>=Math.min(100,spec.durationMs*.3)&&elapsed<=Math.max(700,spec.durationMs*2.5)&&Math.abs(latest.pitch-spec.end)<=tolerance};
}
