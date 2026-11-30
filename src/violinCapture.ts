/** Classify a held violin finger trace without accessing DOM or audio.
 * Semitone cell positions are schematic. This records an expressive intent,
 * not measured vibrato frequency/depth or a physical fingertip position. */
export type ViolinCaptureSample={pitch:number;x:number;t:number};
export type ViolinCaptureMode='auto'|'notes'|'slide'|'vibrato'|'sirena'|'latigo';
export type ViolinCaptureDecision={kind:'note'|'slide'|'vibrato'|'sirena'|'latigo';startPitch:number;endPitch:number;peakPitch?:number};
function movementReversals(values:number[],deadband:number):number {
 let last=0,reversals=0;
 for(let i=1;i<values.length;i++){
  const delta=values[i]-values[i-1];
  if(Math.abs(delta)<deadband)continue;
  const dir=Math.sign(delta);
  if(last&&dir!==last)reversals++;
  last=dir;
 }
 return reversals;
}
export function classifyViolinCapture(samples:readonly ViolinCaptureSample[],mode:ViolinCaptureMode='auto'):ViolinCaptureDecision{
 if(!samples.length)throw Error('Violin capture requires at least one pitch');
 const start=samples[0].pitch,end=samples[samples.length-1].pitch;
 if(!samples.every(s=>Number.isInteger(s.pitch)&&s.pitch>=0&&s.pitch<=127&&Number.isFinite(s.x)&&Number.isFinite(s.t)))
  throw Error('Invalid violin finger trace');
 const fallback:ViolinCaptureDecision={kind:'note',startPitch:start,endPitch:start};
 if(mode==='notes')return fallback;
 const pitches=samples.map(s=>s.pitch),xs=samples.map(s=>s.x);
 const span=Math.max(...pitches)-Math.min(...pitches);
 const elapsed=Math.max(0,samples[samples.length-1].t-samples[0].t);
 const peak=Math.abs(Math.max(...pitches)-start)>=Math.abs(Math.min(...pitches)-start)
  ?Math.max(...pitches):Math.min(...pitches);
 if(mode==='latigo'&&end!==start)return {kind:'latigo',startPitch:start,endPitch:end};
 const pitchTurns=movementReversals(pitches,0.5);
 // A large return sweep is a *candidate* sirena; annotate as one gesture
 // rather than storing duplicate note attacks for intermediate pitches.
 if((mode==='sirena'&&span>=2)||(mode==='auto'&&elapsed>=140&&samples.length>=5&&span>=3&&Math.abs(end-start)<=1&&pitchTurns>=1))
  return {kind:'sirena',startPitch:start,endPitch:end,peakPitch:peak};
 // A deliberate move to a different semitone is a portamento into the final
 // written pitch. Never infer a slide from a shaky hold on the same cell.
 if(end!==start&&(mode==='auto'||mode==='slide'))
  return {kind:'slide',startPitch:start,endPitch:end};
 const xSpan=Math.max(...xs)-Math.min(...xs);
 if(mode==='vibrato'||(mode==='auto'&&elapsed>=200&&samples.length>=6&&xSpan>=10&&span<=2&&
    Math.abs(end-start)<=1&&movementReversals(xs,3)>=3))
  return {kind:'vibrato',startPitch:start,endPitch:start};
 return fallback;
}

export type FingerboardPitchMarker={x:number;pitch:number};
/** Interpolate positions on a single fretless string. Marker centers label
 * pitches but are not boundaries; gaps are playable as well. */
export function fingerboardPitchAt(markers:readonly FingerboardPitchMarker[],x:number):number|undefined{
 if(!markers.length||!Number.isFinite(x))return;
 if(x<=markers[0].x)return markers[0].pitch;
 for(let i=1;i<markers.length;i++){
  const a=markers[i-1],b=markers[i];
  if(x<=b.x)return a.pitch+(b.pitch-a.pitch)*(x-a.x)/Math.max(1,b.x-a.x);
 }
 return markers.at(-1)!.pitch;
}

/** Convert the two actual finger turns into an asymmetric pitch range. */
export function fingerVibratoBand(markers:readonly FingerboardPitchMarker[],firstX:number,secondX:number,base:number){
 const a=fingerboardPitchAt(markers,firstX),b=fingerboardPitchAt(markers,secondX);
 if(a===undefined||b===undefined)return;
 return {cents:bowVibratoDepth(Math.abs(b-a)*50),centerCents:bowVibratoCenter(((a+b)/2-base)*100)};
}

/** Legacy takes save the endpoints of an approach. Use the same short,
 * audible default in both engines, leaving time on the written note. */
export function bowedApproachSeconds(duration:number){
 return Math.min(.25,Math.max(0,duration)*.55);
}

/** Normalized onset of a delayed vibrato in a clipped piece of the note. */
export function clipBowVibrato(onset:number|undefined,from:number,to:number):number|undefined{
 if(onset===undefined||!Number.isFinite(onset)||onset<0||onset>=1||onset>=to||to<=from)return;
 return Math.max(0,(onset-from)/(to-from));
}

// Keep legacy Hz-only score curves readable. New curves carry cents of
// detune on the same timeline, so rate and depth stay aligned through edits.
export const BOW_VIBRATO_MIN=3,BOW_VIBRATO_MAX=9,BOW_VIBRATO_DEFAULT=5.8;
export const BOW_VIBRATO_MAX_DEPTH=60,BOW_VIBRATO_DEFAULT_DEPTH=23;
const MAX_KNOTS=48;
const roundTime=(n:number)=>Math.round(n*1e6)/1e6;
export type BowVibratoRatePoint={at:number;hz:number;cents?:number;centerCents?:number};
export type BowVibratoRateCurve=readonly BowVibratoRatePoint[];
export function bowVibratoRate(hz:number){
 return Number.isFinite(hz)?Math.round(Math.max(BOW_VIBRATO_MIN,Math.min(BOW_VIBRATO_MAX,hz))*10)/10:BOW_VIBRATO_DEFAULT;
}
export function bowVibratoDepth(cents:number){
 return Number.isFinite(cents)?Math.round(Math.max(0,Math.min(BOW_VIBRATO_MAX_DEPTH,cents))):BOW_VIBRATO_DEFAULT_DEPTH;
}
export const bowVibratoCenter=(cents:number)=>Number.isFinite(cents)?Math.round(Math.max(-120,Math.min(120,cents))):0;
const depth=(p:BowVibratoRatePoint)=>p.cents??BOW_VIBRATO_DEFAULT_DEPTH;
const center=(p:BowVibratoRatePoint)=>p.centerCents??0;
function validRateCurve(value:unknown,min:number,max:number,withDepth:boolean):value is BowVibratoRateCurve{
 return Array.isArray(value)&&value.length>=2&&value.length<=MAX_KNOTS&&value[0]?.at===0&&value.at(-1)?.at===1&&
  value.every((p,i)=>p&&Number.isFinite(p.at)&&p.at>=0&&p.at<=1&&Number.isFinite(p.hz)&&p.hz>=min&&p.hz<=max&&
   (p.cents===undefined||(withDepth&&Number.isFinite(p.cents)&&p.cents>=0&&p.cents<=BOW_VIBRATO_MAX_DEPTH))&&
   (p.centerCents===undefined||(withDepth&&Number.isFinite(p.centerCents)&&Math.abs(p.centerCents)<=120))&&(!i||p.at>value[i-1].at));
}
export const validBowVibratoRateCurve=(v:unknown):v is BowVibratoRateCurve=>validRateCurve(v,3,9,true);
export const validBowTremoloRateCurve=(v:unknown):v is BowTremoloRateCurve=>validRateCurve(v,4,24,false);
export type BowTremoloRateCurve=readonly Omit<BowVibratoRatePoint,'cents'|'centerCents'>[];
export const BOW_TREMOLO_DEFAULT=14;
export const bowTremoloRate=(hz:number)=>Number.isFinite(hz)?Math.round(Math.max(4,Math.min(24,hz))*10)/10:BOW_TREMOLO_DEFAULT;
function between(a:BowVibratoRatePoint,b:BowVibratoRatePoint,at:number):BowVibratoRatePoint{
 const f=(at-a.at)/(b.at-a.at);
 return {at,hz:a.hz+(b.hz-a.hz)*f,...(a.cents===undefined&&b.cents===undefined?{}:{cents:depth(a)+(depth(b)-depth(a))*f}),
  ...(a.centerCents===undefined&&b.centerCents===undefined?{}:{centerCents:center(a)+(center(b)-center(a))*f})};
}
function atTime(points:BowVibratoRateCurve,at:number):BowVibratoRatePoint{
 if(at<=points[0].at)return points[0];
 for(let i=1;i<points.length;i++){
  if(at===points[i].at)return points[i];
  if(at<points[i].at)return between(points[i-1],points[i],at);
 }
 return points.at(-1)!;
}
function appendPoint(points:BowVibratoRatePoint[],point:BowVibratoRatePoint){
 const last=points.at(-1),equal=(p:BowVibratoRatePoint)=>p.hz===point.hz&&depth(p)===depth(point)&&p.cents===point.cents&&p.centerCents===point.centerCents;
 if(last&&point.at<=last.at+1e-7){
  if(points.length>1&&Math.abs(point.at-last.at)<=1e-7)points[points.length-1]={...point,at:last.at};
  return;
 }
 if(points.length>1&&equal(last!)&&equal(points.at(-2)!))points[points.length-1]=point;
 else points.push(point);
 while(points.length>MAX_KNOTS){
  let candidate=1,error=Infinity;
  for(let i=1;i<points.length-1;i++){
   const p=points[i],q=between(points[i-1],points[i+1],p.at);
   const difference=Math.abs(p.hz-q.hz)/6+Math.abs(depth(p)-depth(q))/60+Math.abs(center(p)-center(q))/120;
   if(difference<error){error=difference;candidate=i;}
  }
  points.splice(candidate,1);
 }
}
export function appendBowVibratoRate(points:BowVibratoRatePoint[],at:number,hz:number,cents?:number,centerCents?:number){
 if(Number.isFinite(at))appendPoint(points,{at,hz:bowVibratoRate(hz),...(cents===undefined?{}:{cents:bowVibratoDepth(cents)}),...(centerCents===undefined?{}:{centerCents:bowVibratoCenter(centerCents)})});
}
function bowWindow(points:BowVibratoRateCurve,from:number,to:number,tremolo=false):BowVibratoRateCurve{
 const result:BowVibratoRatePoint[]=[];
 const add=(point:BowVibratoRatePoint,at:number)=>tremolo?appendBowTremoloRate(result,at,point.hz):appendBowVibratoRate(result,at,point.hz,point.cents,point.centerCents);
 add(atTime(points,from),0);
 for(const p of points){
  const at=roundTime((p.at-from)/(to-from));
  if(at>0&&at<1)add(p,at);
 }
 add(atTime(points,to),1);
 return result;
}
export function captureBowVibratoRate(points:BowVibratoRateCurve|undefined,start:number,end:number):BowVibratoRateCurve|undefined{
 return points?.length&&end-start>1e-6?bowWindow(points,start,end):undefined;
}
export function sliceBowVibratoRate(curve:unknown,from:number,to:number):BowVibratoRateCurve|undefined{
 if(!validBowVibratoRateCurve(curve)||!Number.isFinite(from)||!Number.isFinite(to))return;
 const a=Math.max(0,from),b=Math.min(1,to);
 if(b-a<1e-7)return;
 return a===0&&b===1?curve:bowWindow(curve,a,b);
}
export const joinBowVibratoRate=(a:unknown,b:unknown,split:number)=>joinRate(a,b,split,validBowVibratoRateCurve);
export const joinBowTremoloRate=(a:unknown,b:unknown,split:number)=>joinRate(a,b,split,validBowTremoloRateCurve);
function joinRate(a:unknown,b:unknown,split:number,valid:(v:unknown)=>v is BowVibratoRateCurve):BowVibratoRateCurve|undefined{
 const l=valid(a)?a:undefined,r=valid(b)?b:undefined;
 if((!l&&!r)||!Number.isFinite(split)||split<=0||split>=1)return;
 const result:BowVibratoRatePoint[]=[];
 const flat=(p:BowVibratoRatePoint)=>[{...p,at:0},{...p,at:1}];
 for(const p of l??flat(r![0]))appendPoint(result,{...p,at:p.at*split});
 for(const p of r??flat(l!.at(-1)!)){
  const previous=result.at(-1)!;
  if(p.at===0&&previous.hz===p.hz&&depth(previous)===depth(p)&&center(previous)===center(p))continue;
  const at=p.at===0?split+Math.min(.00001,(1-split)*.0001):split+p.at*(1-split);
  appendPoint(result,{...p,at:roundTime(at)});
 }
 return valid(result)?result:undefined;
}
export function bowVibratoRateText(curve:unknown){
 return validBowVibratoRateCurve(curve)?curve.map(p=>[roundTime(p.at),p.hz,...(p.centerCents!==undefined?[depth(p),p.centerCents]:p.cents===undefined?[]:[p.cents])].join(',')).join(';'):'';
}
function parseRateText(text:string,valid:(v:unknown)=>v is BowVibratoRateCurve){
 if(text.length>2200)return;
 const pairs=text.split(';');
 if(pairs.length>MAX_KNOTS||pairs.some(pair=>!/^\d+(?:\.\d+)?,\d+(?:\.\d+)?(?:,\d+(?:\.\d+)?(?:,-?\d+(?:\.\d+)?)?)?$/.test(pair)))return;
 const points=pairs.map(pair=>{
  const [at,hz,cents,centerCents]=pair.split(',').map(Number);
  return {at,hz,...(cents===undefined?{}:{cents}),...(centerCents===undefined?{}:{centerCents})};
 });
 return valid(points)?points:undefined;
}
export const bowVibratoRateFromText=(text:string)=>parseRateText(text,validBowVibratoRateCurve);
export const bowTremoloRateFromText=(text:string)=>parseRateText(text,validBowTremoloRateCurve);
export function bowTremoloRateText(curve:unknown){
 return validBowTremoloRateCurve(curve)?curve.map(p=>[roundTime(p.at),p.hz].join(',')).join(';'):'';
}
export function appendBowTremoloRate(points:BowVibratoRatePoint[],at:number,hz:number){
 if(Number.isFinite(at))appendPoint(points,{at,hz:bowTremoloRate(hz)});
}
export function captureBowTremoloRate(points:BowTremoloRateCurve|undefined,start:number,end:number):BowTremoloRateCurve|undefined{
 return points?.length&&end-start>1e-6?bowWindow(points,start,end,true):undefined;
}
export function sliceBowTremoloRate(curve:unknown,from:number,to:number):BowTremoloRateCurve|undefined{
 if(!validBowTremoloRateCurve(curve)||!Number.isFinite(from)||!Number.isFinite(to))return;
 const a=Math.max(0,from),b=Math.min(1,to);
 if(b-a<1e-7)return;
 return a===0&&b===1?curve:bowWindow(curve,a,b,true);
}

export function clipBowedTremolo<T extends {rateHz?:number;rateCurve?:BowTremoloRateCurve}>(tremolo:T|undefined,from:number,to:number):T|undefined{
 if(!tremolo?.rateCurve)return tremolo;
 const rateCurve=sliceBowTremoloRate(tremolo.rateCurve,from,to);
 return rateCurve?{...tremolo,rateCurve,rateHz:rateCurve[0].hz}:tremolo;
}

/** Infer vibrato only from alternating lateral motion; a single drag is not
 * a vibrato. Track the extrema rather than the UI's semitone hit targets. */
export type BowFingerRock={direction:number;extreme:{x:number;at:number};turn?:{x:number;at:number}};
export function trackBowFingerRock(rock:BowFingerRock,x:number,at:number){
 if(at<=rock.extreme.at||at-rock.extreme.at>450){if(at>rock.extreme.at){rock.direction=0;rock.extreme={x,at};rock.turn=undefined;}return;}
 const dx=x-rock.extreme.x,step=Math.sign(dx);
 if(!rock.direction){if(Math.abs(dx)>=3){rock.direction=step;rock.extreme={x,at};}return;}
 if(step===rock.direction){rock.extreme={x,at};return;}
 if(Math.abs(dx)<3)return;
 const next=rock.extreme,previous=rock.turn;
 rock.turn=next;rock.extreme={x,at};rock.direction=step;
 if(!previous)return;
 const ms=next.at-previous.at,span=Math.abs(next.x-previous.x);
 if(ms<28||ms>270||span<6)return;
 return {hz:bowVibratoRate(500/ms),cents:bowVibratoDepth(span*1.25)};
}
