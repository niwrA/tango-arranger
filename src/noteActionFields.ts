import {BOWED_VOLUME_DEFAULT,BOWED_VOLUME_SHAPES,bowedNoteVolumeCurve,isBowedNoteVolume,matchingBowedNoteVolume} from './bowedNoteVolume';
import {effectiveViolinTechnique} from './phrasePlan';
import {resolveNoteStringTechnique,usesPizzicatoBank} from './pizzicatoSamples';
import {authoritativeBandoneonLayoutForPart} from './bandoneon';
import {validBellowsPressureCurve} from './bellowsPressureCurve';
import {ARTICULATION_GATES,DYNAMIC_MARKS,editablePitchRange,instrumentFamily,midiName,writtenInstrumentPitchPlayable,type Instrument,type Note,type Project} from './music';
import type {EditAction,EditCategory} from './musicalEdit';
import {fingerboardStrings} from './stringFingerboard';
import {GESTURE_PRESETS,createTangoGesture,validateGesture,type GesturePreset} from './tangoGestures';

export type NoteActionParameters=Record<string,string>;
export type NoteFieldContext={project:Project;instrument:Instrument;notes:readonly Note[]};
type Field={slider?:boolean;name:string;label:string;choices?:{value:string;label:string}[];min?:number;max?:number;step?:number;placeholder?:string};
type Family=ReturnType<typeof instrumentFamily>;
type Definition={id:string;category:EditCategory;label:string;families?:readonly Family[];except?:readonly Family[];single?:boolean};

const bowed=['Violin','Contrabass'] as const;
const strings=[...bowed,'Guitar'] as const;
const definitions:readonly Definition[]=[
 {id:'bow-volume',category:'dynamics',label:'Bow volume',families:bowed},
 {id:'base-velocity',category:'dynamics',label:'Base velocity'},
 {id:'subito',category:'dynamics',label:'Subito dynamic'},
 {id:'swell',category:'dynamics',label:'Swell to velocity',except:['Piano']},
 {id:'gate',category:'timing',label:'Sounding length (%)'},
 {id:'string',category:'position',label:'Set string',families:bowed},
 {id:'hand-position',category:'position',label:'Set hand position',families:strings},
 {id:'string-finger',category:'finger',label:'Set string finger',families:strings},
 {id:'piano-finger',category:'finger',label:'Written piano finger',families:['Piano']},
 {id:'technique',category:'bow',label:'Set technique',families:bowed},
 {id:'vibrato',category:'articulation',label:'Set vibrato',families:['Violin','Voice']},
 {id:'approach',category:'expression',label:'Approach slide · from pitch',families:['Violin']},
 {id:'slide-pitch',category:'expression',label:'Slide to pitch',except:['Piano']},
 {id:'glissando',category:'expression',label:'Glissando destination',families:[...bowed,'Piano']},
 {id:'piano-pedal',category:'expression',label:'Sustain pedal',families:['Piano']},
 {id:'tremolo',category:'expression',label:'Bowed tremolo settings',families:bowed},
 {id:'gesture-preset',category:'expression',label:'Expressive gesture',except:['Piano']},
 {id:'gesture-pitches',category:'expression',label:'Edit gesture pitches',except:['Piano'],single:true},
 {id:'bellows-direction',category:'bellows',label:'Bellows direction',families:['Bandoneon']},
 {id:'physical-button',category:'bellows',label:'Physical button',families:['Bandoneon']},
 {id:'pressure',category:'bellows',label:'Bellows pressure',families:['Bandoneon']},
 {id:'flatten-pressure',category:'bellows',label:'Flatten pressure curve',families:['Bandoneon']},
 {id:'shake',category:'bellows',label:'Bellows shake',families:['Bandoneon']},
 {id:'bellows-attack',category:'bellows',label:'Bellows attack',families:['Bandoneon']},
];
const prefix='set-field:';
const definition=(value:string)=>definitions.find(d=>prefix+d.id===value);
const permits=(definition:Definition,inst:Instrument)=>{
 const f=instrumentFamily(inst);
 return (!definition.families||definition.families.includes(f))&&!definition.except?.includes(f);
};
export const isNoteFieldAction=(value:string)=>!!definition(value);
export const noteFieldActions=(category:EditCategory,inst:Instrument):EditAction[]=>definitions
 .filter(d=>d.category===category&&permits(d,inst))
 .map(d=>({value:prefix+d.id,label:d.label,title:d.label}));
export function noteFieldActionRequiresSingle(value:string){return definition(value)?.single===true;}

const none='none', clearAllBowExpression='clear-all';
const option=(value:string,label=value)=>({value,label});
const choices=(values:readonly (string|number)[])=>values.map(v=>option(String(v)));
const optional=(values:Field['choices'],label='None')=>[option(none,label),...(values??[])];
const field=(name:string,label:string,choices:Field['choices']):Field=>({name,label,choices});
const numeric=(name:string,label:string,min:number,max:number,step=1,placeholder?:string):Field=>({name,label,min,max,step,placeholder});
const family=({instrument}:NoteFieldContext)=>instrumentFamily(instrument);
const uniform=(notes:readonly Note[],value:(note:Note)=>string|number|undefined)=>{
 if(!notes.length)return '';
 const first=value(notes[0]);
 return notes.every(note=>value(note)===first)?String(first??none):'';
};
const availablePitchRange=({notes,instrument,project}:NoteFieldContext)=>editablePitchRange(instrument,notes,project);
function pitches(c:NoteFieldContext,omitSamePitch=false){
 const [low,high]=family(c)==='Piano'?[21,108]:availablePitchRange(c);
 const excluded=omitSamePitch?new Set(c.notes.map(n=>n.pitch)):undefined;
 return Array.from({length:high-low+1},(_,i)=>low+i)
  .filter(p=>writtenInstrumentPitchPlayable(c.instrument,p,c.project)&&!excluded?.has(p))
  .map(p=>option(String(p),midiName(p)));
}
function handPositions(c:NoteFieldContext){
 return choices(family(c)==='Violin'?['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV']:
  family(c)==='Contrabass'?['½','I','II','II½','III','III½','IV','V','V½','VI','VI½','VII · thumb','Thumb + II','Thumb + IV','Thumb + VI','Thumb + VIII']:
  ['I','II','III','IV','V','VI','VII','VIII','IX','XII']);
}
function fingerChoices(c:NoteFieldContext){
 return optional([option('0','0 · open'),...choices([1,2,3,4]),...(family(c)==='Contrabass'?[option('T','T · thumb')]:[])],'Auto');
}
function physicalButtons(c:NoteFieldContext){
 const layout=authoritativeBandoneonLayoutForPart(c.project,c.instrument);
 const shift=c.project.transposeSemitones??0;
 return (layout?.buttons??[]).filter(b=>c.notes.every(n=>{
  const pitch=n.pitch+shift,staff=n.staffOverride??n.xmlStaff;
  return (staff!==1&&staff!==2||b.hand===(staff===1?'right':'left'))&&
   (n.bellowsDirection?b[n.bellowsDirection]===pitch:b.pull===pitch||b.push===pitch);
 })).map(b=>option(b.id,b.hand+' · '+b.id));
}
function gesturePreset(n:Note){
 const g=n.gesture;
 if(!g)return none;
 if(g.kind==='sirena')return 'sirena_'+(g.partner?'double':'single')+'_'+g.contour+(g.tremolo?'_tremolo':'');
 return g.kind+'_'+g.contour;
}
const expressionChoices=(c:NoteFieldContext)=>GESTURE_PRESETS.filter(g=>{
 const f=family(c);
 return f==='Violin'||(f==='Voice'?g.value.startsWith('portamento'):!g.value.startsWith('sirena'));
})
 .map(g=>option(g.value,g.label));
function gesturePitchFields(c:NoteFieldContext):Field[]{
 const g=c.notes.length===1?c.notes[0].gesture:undefined;
 if(!g)return [];
 const options=pitches(c);
 return [
  ...g.points.slice(1).map((_p,i)=>field('point'+(i+1),i===0&&g.points.length===3?'Turning pitch · voice 1':'End pitch · voice 1',options)),
  ...(g.partner??[]).map((_p,i)=>field('partner'+i,i===0?'Second voice start':i===1&&g.partner?.length===3?'Second voice turn':'Second voice end',options))
 ];
}
function remaining(c:NoteFieldContext){
 return Math.max(0,c.project.bars.length*c.project.beats-c.notes.reduce((last,n)=>Math.max(last,n.start),0));
}

export function noteActionInputs(value:string,c:NoteFieldContext,p:NoteActionParameters):Field[]{
 const d=definition(value);
 if(!d||!permits(d,c.instrument)||d.single&&c.notes.length!==1)return [];
 const noteTime=()=>numeric('beats','Time to destination (quarter beats)',.125,remaining(c),.125,'Use written note length');
 switch(d.id){
 case 'bow-volume':return [
  field('shape','Volume shape',[...BOWED_VOLUME_SHAPES,option(none,'Clear Bow volume preset'),
   option(clearAllBowExpression,'Clear all bow expression')]),
  ...(BOWED_VOLUME_SHAPES.some(shape=>shape.value===p.shape)?[
   {...numeric('speed','Bow speed',0,100),slider:true},
   {...numeric('pressure','Bow pressure',0,100),slider:true}
  ]:[])
 ];
 case 'base-velocity':return [numeric('value','Base velocity (1–127)',1,127)];
 case 'gate':return [numeric('value','Sounding length (%)',1,100)];
 case 'subito':return [field('value','Subito dynamic',optional(choices(DYNAMIC_MARKS)))];
 case 'swell':return [field('value','Swell to velocity',optional([35,45,55,65,75,85,95,105,115,125].map(v=>option(String(v),v+' / 127'))))];
 case 'string':return [field('value','String',optional(fingerboardStrings(c.instrument).filter(s=>c.notes.every(n=>n.pitch>=s.midi)).map(s=>option(String(s.midi),s.name)),'Auto'))];
 case 'hand-position':return [field('value','Hand position',optional(handPositions(c),'Auto'))];
 case 'string-finger':return [field('value','Finger',fingerChoices(c))];
 case 'piano-finger':return [field('value','Written piano finger',optional(choices([1,2,3,4,5]),'Unmarked'))];
 case 'technique':return [field('value','Technique',optional([option('arco','Arco'),option('pizzicato','Pizzicato')],'Unmarked'))];
 case 'vibrato':return [field('value',family(c)==='Violin'?'Vibrato (notation)':'Vibrato',[option('on','On'),option('off','Off')])];
 case 'approach':return [field('value','Approach slide · from pitch',optional(pitches(c,true)))];
 case 'slide-pitch':return [field('value','Slide to pitch',optional(pitches(c,true)))];
 case 'glissando':return [
  field('target','Glissando destination',optional(pitches(c,true))),
  ...(p.target&&p.target!==none?[...(family(c)==='Piano'?[field('keys','Keyboard sweep',[option('white','White keys'),option('black','Black keys'),option('chromatic','Chromatic')])]:[]),noteTime()]:[])
 ];
 case 'piano-pedal':return [numeric('value','Sustain pedal from this note (quarter beats, 0 = off)',0,remaining(c),.25)];
 case 'tremolo':return [
  field('strokes','Bowed tremolo',[option('0','None'),option('1','One slash'),option('2','Two slashes'),option('3','Three slashes')]),
  ...(p.strokes&&p.strokes!=='0'?[field('mode','Tremolo timing',[option('unmeasured','Unmeasured · free speed'),option('measured','Measured · rhythmic subdivision')]),
   ...(p.mode!=='measured'?[numeric('rate','Bow strokes per second',4,24,.1,'Default')]:[])]:[])
 ];
 case 'gesture-preset':return [field('value','Expressive gesture',optional(expressionChoices(c),'No special gesture'))];
 case 'gesture-pitches':return gesturePitchFields(c);
 case 'bellows-direction':return [field('value','Bellows direction',optional([option('pull','Pull · open'),option('push','Push · close')],'Auto'))];
 case 'physical-button':return [field('value','Physical button',optional(physicalButtons(c),'Auto'))];
 case 'pressure':return [field('mode','Bellows pressure',[option(none,'Auto'),option('explicit','Set pressure')]),...(p.mode==='explicit'?[numeric('value','Pressure multiplier',.25,1.5,.01)]:[])];
 case 'shake':return [field('mode','Bellows shake',[option(none,'Auto'),option('explicit','Set shake')]),...(p.mode==='explicit'?[numeric('value','Shake frequency (Hz)',3,12,.1)]:[])];
 case 'bellows-attack':return [field('value','Bellows attack',optional([option('short','Short tap'),option('knee','Knee bounce'),option('arrastre','Arrastre')],'Auto'))];
 default:return [];
 }
}

export function defaultNoteActionParameters(value:string,c:NoteFieldContext):NoteActionParameters{
 const read=(value:(n:Note)=>number|string|undefined)=>uniform(c.notes,value);
 switch(definition(value)?.id){
 case 'bow-volume':{
  const prior=c.notes.map(n=>matchingBowedNoteVolume(n.bowedNoteVolume,n.bowExpressionCurve));
  const first=prior[0];
  const settings=first&&prior.every(v=>v?.shape===first.shape&&v.speed===first.speed&&v.pressure===first.pressure)?first:BOWED_VOLUME_DEFAULT;
  return {shape:settings.shape,speed:String(settings.speed),pressure:String(settings.pressure)};
 }
 case 'base-velocity':return {value:read(n=>n.velocity??80)};
 case 'gate':return {value:read(n=>Math.round((n.gate??(n.articulation?ARTICULATION_GATES[n.articulation]:.9))*100))};
 case 'subito':return {value:read(n=>n.subito)};
 case 'swell':return {value:read(n=>n.swellTo)};
 case 'string':return {value:read(n=>n.stringMidi)};
 case 'hand-position':return {value:read(n=>n.handPosition)};
 case 'string-finger':return {value:read(n=>n.finger)};
 case 'piano-finger':return {value:read(n=>n.pianoFinger)};
 case 'technique':return {value:read(n=>n.technique)};
 case 'vibrato':return {value:read(n=>n.vibrato?'on':'off')};
 case 'approach':return {value:read(n=>n.approachSlideFrom)};
 case 'slide-pitch':return {value:read(n=>n.slideTo)};
 case 'glissando':return {
  target:read(n=>{const g=family(c)==='Piano'?n.pianoGlissando:n.stringGlissando;return g?n.pitch+g.interval:undefined;}),
  keys:read(n=>n.pianoGlissando?.keys??'white'),
  beats:read(n=>(family(c)==='Piano'?n.pianoGlissando:n.stringGlissando)?.beats??'')
 };
 case 'piano-pedal':return {value:read(n=>n.pianoPedalBeats??0)};
 case 'tremolo':return {strokes:read(n=>n.bowedTremolo?.strokes??0),mode:read(n=>n.bowedTremolo?.mode??'unmeasured'),rate:read(n=>n.bowedTremolo?.rateHz??'')};
 case 'gesture-preset':return {value:read(gesturePreset)};
 case 'gesture-pitches':{
  const g=c.notes.length===1?c.notes[0].gesture:undefined;
  return g?Object.fromEntries([...g.points.slice(1).map((p,i)=>['point'+(i+1),String(p.pitch)]),...(g.partner??[]).map((p,i)=>['partner'+i,String(p.pitch)])]):{};
 }
 case 'bellows-direction':return {value:read(n=>n.bellowsDirection)};
 case 'physical-button':return {value:read(n=>n.bandoneonButtonId)};
 case 'pressure':return {mode:read(n=>n.bellowsPressure===undefined?none:'explicit'),value:read(n=>n.bellowsPressure??1)};
 case 'shake':return {mode:read(n=>n.bellowsShake===undefined?none:'explicit'),value:read(n=>n.bellowsShake??7)};
 case 'bellows-attack':return {value:read(n=>n.bellowsAttack)};
 default:return {};
 }
}

/** Note parameters are validated again here before the shared transaction changes a score. */
export function prepareNoteActionField(value:string,c:NoteFieldContext,p:NoteActionParameters):(note:Note)=>Note{
 const d=definition(value);
 if(!d||!permits(d,c.instrument))throw Error('This action is not available for the instrument.');
 if(d.single&&c.notes.length!==1)throw Error('Select just one note for this action.');
 const inputs=noteActionInputs(value,c,p);
 const readChoices=new Map<string,string>();
 const choice=(name='value')=>{
  const cached=readChoices.get(name);if(cached!==undefined)return cached;
  const f=inputs.find(field=>field.name===name),v=p[name];
  if(!f?.choices?.some(o=>o.value===v))throw Error('Choose a valid '+(f?.label??name).toLowerCase()+'.');
  readChoices.set(name,v);return v;
 };
 const number=(name='value',required=true,integer=false)=>{
  const f=inputs.find(field=>field.name===name),raw=p[name]?.trim();
  if(!raw&&!required)return undefined;
  const x=Number(raw);
  if(!f||!raw||!Number.isFinite(x)||integer&&!Number.isInteger(x)||x<(f.min??-Infinity)||x>(f.max??Infinity))
   throw Error('Enter a valid '+(f?.label??name).toLowerCase()+'.');
  return x;
 };
 return n=>{
 const next={...n};
 const setOptional=<K extends keyof Note>(key:K,v:Note[K]|undefined)=>{if(v===undefined)delete next[key];else next[key]=v;};
 switch(d.id){
 case 'bow-volume':{
  const shape=choice('shape');
  if(shape===none||shape===clearAllBowExpression){
   // A curve without matching settings may have come from recording, import
   // or a subsequent edit. Clear it only when the musician chooses "all".
   if(shape===clearAllBowExpression||matchingBowedNoteVolume(n.bowedNoteVolume,n.bowExpressionCurve)){
    delete next.bowExpression;delete next.bowExpressionCurve;
   }
   delete next.bowedNoteVolume;
   break;
  }
  const style=family(c)==='Violin'?effectiveViolinTechnique(c.project,c.instrument,Math.floor(n.start/c.project.beats)):undefined;
  if(n.technique==='pizzicato'||!n.bowGroup&&usesPizzicatoBank(c.instrument,resolveNoteStringTechnique(c.instrument,n,style)))throw Error('Bow volume needs bowed notes. Leave pizzicato notes out of the selection.');
  const settings={shape,speed:number('speed',true,true),pressure:number('pressure',true,true)};
  if(!isBowedNoteVolume(settings))throw Error('Choose a valid bow volume shape.');
  next.bowedNoteVolume=settings;
  next.bowExpressionCurve=bowedNoteVolumeCurve(settings);
  next.bowExpression=next.bowExpressionCurve[0].pressure;
  break;
 }
 case 'base-velocity':next.velocity=number('value',true,true);break;
 case 'gate':next.gate=number('value',true,true)!/100;break;
 case 'subito':{const v=choice();setOptional('subito',v===none?undefined:v as Note['subito']);break;}
 case 'swell':{const v=choice();if(v!==none&&n.technique==='pizzicato')throw Error('A pizzicato note cannot swell.');setOptional('swellTo',v===none?undefined:Number(v));break;}
 case 'string':{const v=choice();setOptional('stringMidi',v===none?undefined:Number(v));break;}
 case 'hand-position':{const v=choice();setOptional('handPosition',v===none?undefined:v);break;}
 case 'string-finger':{const v=choice();setOptional('finger',v===none?undefined:v as Note['finger']);break;}
 case 'piano-finger':{const v=choice();setOptional('pianoFinger',v===none?undefined:Number(v) as Note['pianoFinger']);break;}
 case 'technique':{
  const v=choice();setOptional('technique',v===none?undefined:v as Note['technique']);
  if(v==='pizzicato'){
   if(matchingBowedNoteVolume(next.bowedNoteVolume,next.bowExpressionCurve)){delete next.bowedNoteVolume;delete next.bowExpression;delete next.bowExpressionCurve;}
   delete next.stringGlissando;delete next.bowedTremolo;delete next.gesture;delete next.slideTo;delete next.approachSlideFrom;delete next.bowDirection;}
  break;
 }
 case 'vibrato':
  if(choice()==='on'){next.vibrato=true;next.articulation='legato';if(family(c)!=='Voice')next.technique='arco';}
  else {delete next.vibrato;delete next.bowVibratoStart;delete next.bowVibratoRateCurve;}
  break;
 case 'approach':{
  const v=choice();if(v===none)delete next.approachSlideFrom;
  else{next.approachSlideFrom=Number(v);next.technique='arco';next.articulation='legato';delete next.gesture;delete next.slideTo;delete next.stringGlissando;}
  break;
 }
 case 'slide-pitch':{
  const v=choice();if(v===none)delete next.slideTo;
  else{if(n.technique==='pizzicato')throw Error('Slides require a sustained note.');next.slideTo=Number(v);delete next.gesture;delete next.approachSlideFrom;delete next.stringGlissando;}
  break;
 }
 case 'glissando':{
  const target=choice('target');
  const piano=family(c)==='Piano';
  if(target===none){if(piano)delete next.pianoGlissando;else delete next.stringGlissando;break;}
  const beats=number('beats',false)??Math.min(n.duration,c.project.bars.length*c.project.beats-n.start);
  const interval=Number(target)-n.pitch;
  if(piano)next.pianoGlissando={interval,beats,keys:choice('keys') as NonNullable<Note['pianoGlissando']>['keys']};
  else{next.stringGlissando={interval,beats};next.technique='arco';delete next.gesture;delete next.slideTo;delete next.approachSlideFrom;}
  break;
 }
 case 'piano-pedal':{const v=number()!;setOptional('pianoPedalBeats',v||undefined);if(!v)delete next.pianoPedalOffset;break;}
 case 'tremolo':{
  const v=Number(choice('strokes'));
  if(!v){delete next.bowedTremolo;break;}
  const mode=choice('mode') as 'measured'|'unmeasured';
  const rateHz=mode==='measured'?undefined:number('rate',false);
  next.bowedTremolo={strokes:v as 1|2|3,mode,rateHz,rateCurve:n.bowedTremolo?.rateHz===rateHz?n.bowedTremolo?.rateCurve:undefined};
  next.technique='arco';
  break;
 }
 case 'gesture-preset':{
  const v=choice();if(v===none)delete next.gesture;
  else{next.gesture=createTangoGesture(n,c.instrument,v as GesturePreset,availablePitchRange(c));next.gate=1;delete next.stringGlissando;delete next.slideTo;delete next.approachSlideFrom;}
  break;
 }
 case 'gesture-pitches':{
  if(!n.gesture)throw Error('Apply an expressive gesture first.');
  const points=n.gesture.points.map((pt,i)=>i?{...pt,pitch:Number(choice('point'+i))}:pt);
  const partner=n.gesture.partner?.map((pt,i)=>({...pt,pitch:Number(choice('partner'+i))}));
  const gesture={...n.gesture,points,partner};
  validateGesture(n,c.instrument,gesture,availablePitchRange(c));next.gesture=gesture;
  break;
 }
 case 'bellows-direction':{const v=choice();setOptional('bellowsDirection',v===none?undefined:v as Note['bellowsDirection']);break;}
 case 'physical-button':{const v=choice();setOptional('bandoneonButtonId',v===none?undefined:v);break;}
 case 'pressure':setOptional('bellowsPressure',choice('mode')===none?undefined:number());break;
 case 'shake':setOptional('bellowsShake',choice('mode')===none?undefined:number());break;
 case 'flatten-pressure':
  if(validBellowsPressureCurve(n.bellowsPressureCurve)){
   next.bellowsPressure=n.bellowsPressureCurve[0].pressure;delete next.bellowsPressureCurve;
  }
  break;
 case 'bellows-attack':{const v=choice();setOptional('bellowsAttack',v===none?undefined:v as Note['bellowsAttack']);break;}
 default:throw Error('This note action is not supported.');
 }
 return next;
}
}
export function applyNoteActionField(value:string,c:NoteFieldContext,n:Note,p:NoteActionParameters):Note{
 return prepareNoteActionField(value,c,p)(n);
}
