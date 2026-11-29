/** One bellows slider supplies all active reeds. Each sounding note stores its
 * overlapping window, from 0 to 1 in written note time. */
export type BellowsPressurePoint={at:number;pressure:number};
export type BellowsPressureCurve=readonly BellowsPressurePoint[];
export const BELLOW_PRESSURE_POINTS=48;
export const validBellowsPressure=(value:unknown):value is number=>
 typeof value==='number'&&Number.isFinite(value)&&value>=.25&&value<=1.5;
const unit=(value:number)=>Math.max(0,Math.min(1,value));
const round=(value:number)=>Math.round(value*1e6)/1e6;

export function validBellowsPressureCurve(value:unknown):value is BellowsPressureCurve{
 if(!Array.isArray(value)||value.length<2||value.length>BELLOW_PRESSURE_POINTS)return false;
 let previous=-1;
 for(const point of value){
  if(!point||!Number.isFinite(point.at)||point.at<=previous||point.at<0||point.at>1||!validBellowsPressure(point.pressure))return false;
  previous=point.at;
 }
 return value[0].at===0&&previous===1;
}

/** Preserve first/last and preferentially keep the strongest shape changes. */
export function appendBellowsPressureSample(points:BellowsPressurePoint[],at:number,pressure:number){
 if(!Number.isFinite(at)||!validBellowsPressure(pressure))return;
 const last=points.at(-1);
 if(last&&at<last.at)return;
 if(last&&Math.abs(at-last.at)<1e-7){
  // Preserve the attack, but a later live event at an already sampled knot
  // supersedes the old value there.
  if(points.length>1)last.pressure=pressure;
  return;
 }
 if(last?.pressure===pressure){
  // Retain a plateau's beginning and end, not a row of identical knots.
  if(points.length>1&&points.at(-2)!.pressure===pressure)last.at=at;
  else points.push({at,pressure});
 }else points.push({at,pressure});
 while(points.length>BELLOW_PRESSURE_POINTS){
  let candidate=1,error=Infinity;
  for(let i=1;i<points.length-1;i++){
   const [a,b,c]=[points[i-1],points[i],points[i+1]];
   const difference=Math.abs(b.pressure-(a.pressure+(c.pressure-a.pressure)*(b.at-a.at)/(c.at-a.at)));
   if(difference<error){error=difference;candidate=i;}
  }
  points.splice(candidate,1);
 }
}

function pressureAt(points:BellowsPressureCurve,at:number):number{
 if(at<=points[0].at)return points[0].pressure;
 for(let i=1;i<points.length;i++){
  const [a,b]=[points[i-1],points[i]];
  if(at<=b.at)return a.pressure+(b.pressure-a.pressure)*(at-a.at)/(b.at-a.at);
 }
 return points.at(-1)!.pressure;
}

/** Capture points are expressed in absolute transport beats. Release time,
 * not the most recent slider event, ends the stored shape. */
export function captureBellowsPressureCurve(points:BellowsPressureCurve|undefined,start:number,end:number):BellowsPressureCurve|undefined{
 if(!points?.length||end-start<1e-6)return undefined;
 const result=pressureWindow(points,start,end);
 return result.some(point=>Math.abs(point.pressure-result[0].pressure)>.0001)?result:undefined;
}

function pressureWindow(points:BellowsPressureCurve,from:number,to:number):BellowsPressurePoint[]{
 const result=[{at:0,pressure:round(pressureAt(points,from))}];
 for(const p of points){
  const at=round((p.at-from)/(to-from));
  if(p.at>from&&p.at<to&&at>result.at(-1)!.at&&at<1)appendBellowsPressureSample(result,at,p.pressure);
 }
 appendBellowsPressureSample(result,1,round(pressureAt(points,to)));
 if(result.length<2||result.at(-1)!.at!==1)result.push({at:1,pressure:result.at(-1)!.pressure});
 return result;
}

/** Clip into a window without stretching pressure from the discarded area. */
export function sliceBellowsPressureCurve(curve:unknown,start:number,end:number):BellowsPressureCurve|undefined{
 if(!validBellowsPressureCurve(curve)||!Number.isFinite(start)||!Number.isFinite(end))return undefined;
 const from=unit(start),to=unit(end);
 if(to-from<1e-7)return undefined;
 if(from===0&&to===1)return curve;
 return pressureWindow(curve,from,to);
}

/** A MusicXML tie may split automation knots into several written pieces. */
export function joinBellowsPressureCurves(
 left:unknown,right:unknown,division:number,leftPressure:number,rightPressure:number
):BellowsPressureCurve|undefined{
 const l=validBellowsPressureCurve(left)?left:undefined,r=validBellowsPressureCurve(right)?right:undefined;
 if((!l&&!r)||!Number.isFinite(division)||division<=0||division>=1)return undefined;
 const flat=(pressure:number)=>[{at:0,pressure},{at:1,pressure}];
 const result:BellowsPressurePoint[]=[];
 for(const point of l??flat(leftPressure))appendBellowsPressureSample(result,point.at*division,point.pressure);
 const continueAt=result.at(-1)?.pressure;
 for(const point of r??flat(rightPressure)){
  if(point.at===0&&Math.abs(point.pressure-(continueAt??point.pressure))<1e-6)continue;
  // A discontinuity across a tie is represented by a short, bounded ramp.
  const at=point.at===0?Math.min(division+.00001,division+(1-division)*.0001):division+point.at*(1-division);
  appendBellowsPressureSample(result,at,point.pressure);
 }
 return validBellowsPressureCurve(result)?result:undefined;
}

export function bellowsPressureText(curve:unknown):string{
 if(!validBellowsPressureCurve(curve))return '';
 return pressureWindow(curve,0,1).map(({at,pressure})=>[at,pressure].map(round).join(',')).join(';');
}
export function bellowsPressureFromText(text:string):BellowsPressureCurve|undefined{
 if(text.length>1200||!/^(?:\d+(?:\.\d+)?,\d+(?:\.\d+)?;)*\d+(?:\.\d+)?,\d+(?:\.\d+)?$/.test(text))return undefined;
 const result=text.split(';').map(pair=>{
  const [at,pressure]=pair.split(',').map(Number);return {at,pressure};
 });
 return validBellowsPressureCurve(result)?result:undefined;
}
