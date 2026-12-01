import {scoreSourceSignature} from './editions';
import {generate,openingPickupBeats,parseChordSequence,chordSequenceFromBeats,type Bar,type Note,type Project,type Score} from './music';
import {phraseFormSignature,validatePhrasePlan} from './phrasePlan';
import {phraseStyleKey} from './orchestraStyle';
import {normalizeRecordingStudio,studioLayoutKey} from './recordingStudio';
import {normalizedTempoExpressions,validateTempoExpressions} from './tempoExpressions';

export type FourToTwoMode='double-speed'|'preserve-speed';
const EPS=1e-7;
const round=(beat:number)=>Number(beat.toFixed(9));
const hasItems=(value:object|undefined)=>!!value&&Object.keys(value).length>0;
const clone=<T>(value:T):T=>JSON.parse(JSON.stringify(value));

/** Bare meter changes are only safe before the song has material to reinterpret. */
export function isEmptyForMeterChange(p:Project):boolean{
 return !p.bars.some(b=>b.chord.trim()||b.melody.length||b.pickupBeats)&&
  ![p.generatedScore,p.importedScore,p.baseScore].some(s=>Object.values(s??{}).some(notes=>notes.length))&&
  !Object.values(p.partEditions??{}).some(levels=>Object.values(levels??{}).some(e=>e.notes.length||e.importedNotes?.length||e.protectedMeasures.length))&&
  !p.recordingStudio?.takes.length&&!p.phrasePlan&&!p.importReference&&!p.importMergeBackup&&
  ![p.protectedBars,p.measureRoles,p.measureViolinTechniques,p.measureBassTechniques,p.measureDynamics,
    p.expressionRanges,p.articulation?.overrides,p.tempoExpressions?.aTempoMeasures,p.tempoExpressions?.fermatas,
    p.tempoExpressions?.ritardandos,p.leadLyrics,p.lyricSequences,p.lyricOverflow].some(hasItems);
}

/**
 * A notation and clock conversion, not regeneration. Score events are absolute
 * beats while lead melody, patterns and stored takes also use local beats.
 * The existing arrangement is materialized before the meter can affect its
 * generator. No original project objects are modified.
 */
export function convertFourFourToTwo(p:Project,mode:FourToTwoMode):Project{
 if(p.beats!==4)throw Error('Only 4/4 songs can use this conversion.');
 if(mode!=='double-speed'&&mode!=='preserve-speed')throw Error('Choose a 4/4 to 2/4 conversion.');
 if(!p.bars.length)throw Error('The song has no measures to convert.');
 const split=mode==='preserve-speed',scale=split?1:.5,group=split?2:1;
 const pickup=openingPickupBeats(p);
 if(split&&p.bars.length*2>512)throw Error('Splitting would exceed the 512-measure song limit. Choose Twice as fast to keep the bar count.');
 if(split&&pickup)throw Error('Split bars is not available for a pickup. A two-beat pickup can use Twice as fast; otherwise keep this song in 4/4 to preserve its pickup.');
 if(pickup&&pickup!==2)throw Error('This pickup would require half a quarter-note as the pickup length, which is not supported. The song is unchanged.');
 if(split&&Object.values(p.measureDynamics??{}).some(d=>d.start&&d.end&&d.start!==d.end))
  throw Error('Split bars cannot carry a changing measure dynamic across the new barline. Choose Twice as fast to keep that marking intact.');

 const firstMeasure=(bar:number)=>bar*group,lastMeasure=(bar:number)=>(bar+1)*group-1;
 const timed=(value:number)=>round(value*scale);
 const parts=(at:number)=>{const bar=Math.floor((at+EPS)/2);return [bar,Math.max(0,round(at-bar*2))] as const;};
 const through=(at:number)=>{const bar=Math.ceil((at-EPS)/2)-1;return [bar,Math.min(2,round(at-bar*2))] as const;};
 const note=(n:Note,oldBarOffset=0,newBarOffset=0):Note=>{
  const start=timed(oldBarOffset+n.start);
  const duration=timed(n.duration);
  const next={...n,start:round(start-newBarOffset),duration};
  if(n.pianoPedalBeats!==undefined)next.pianoPedalBeats=timed(n.pianoPedalBeats);
  if(n.pianoPedalOffset!==undefined)next.pianoPedalOffset=timed(n.pianoPedalOffset);
  if(n.pianoGlissando)next.pianoGlissando={...n.pianoGlissando,beats:timed(n.pianoGlissando.beats)};
  if(n.stringGlissando)next.stringGlissando={...n.stringGlissando,beats:timed(n.stringGlissando.beats)};
  if(n.rhythmSource){
   const containingBar=Math.floor((oldBarOffset+n.start+EPS)/4);
   const convertedOnset=parts(start);
   const originalBeat=round(timed(containingBar*4+n.rhythmSource.originalBeat)-convertedOnset[0]*2);
   // A previous grid target is historical, not a claim that the new meter
   // uses the same named grid. A before-bar origin cannot be represented.
   next.rhythmSource=originalBeat>=0?{kind:'edited-grid',targetBeat:convertedOnset[1],
    originalBeat,targetDuration:duration,accent:n.rhythmSource.accent}:undefined;
  }
  return next;
 };
 const score=(old:Score|undefined):Score|undefined=>old&&Object.fromEntries(
  Object.entries(old).map(([inst,notes])=>[inst,notes.map(n=>note(n))]));
 const measureMap=<T>(old:Record<string,T>|undefined):Record<string,T>|undefined=>old&&Object.fromEntries(
  Object.entries(old).flatMap(([key,value])=>{
   if(!split)return [[key,value]];
   const match=key.match(/^(.*):(\d+)$/);
   if(!match)throw Error('A saved measure setting has an invalid measure index.');
   return Array.from({length:group},(_,i)=>[`${match[1]}:${firstMeasure(Number(match[2]))+i}`,value]);
  }));
 const bars:Bar[]=p.bars.flatMap((bar,i)=>{
  const original=parseChordSequence(bar.chord,4);
  if(!split&&original.some(c=>c.beat%1!==0))
   throw Error('A measure already has eighth-note harmony. Twice as fast would require sixteenth-note chord changes; choose Split bars to keep the harmony.');
  if(!split)return [{...bar,chord:original.length?chordSequenceFromBeats(original.map(c=>({...c,beat:timed(c.beat)})),2):'',
   melody:bar.melody.map(n=>note(n,i*4,i*2)),pickupBeats:i===0&&pickup?timed(pickup):undefined}];
  return [0,2].map(offset=>{
   const active=original.filter(c=>c.beat<=offset).at(-1);
   const changes=[...(active?[{...active,beat:0}]:[]),...original.filter(c=>c.beat>offset&&c.beat<offset+2).map(c=>({...c,beat:c.beat-offset}))];
   return {...bar,chord:changes.length?chordSequenceFromBeats(changes,2):'',pickupBeats:undefined,
    melody:bar.melody.filter(n=>(n.start>=2?2:0)===offset).map(n=>note(n,i*4,i*4+offset))};
  });
 });
 const next:Project={...p,beats:2,bars,
  generatedScore:score(p.generatedScore??(isEmptyForMeterChange(p)?undefined:generate(p))),
  importedScore:score(p.importedScore),baseScore:score(p.baseScore),
  protectedBars:measureMap(p.protectedBars)??{},measureRoles:measureMap(p.measureRoles),
  measureViolinTechniques:measureMap(p.measureViolinTechniques),measureBassTechniques:measureMap(p.measureBassTechniques),
  measureDynamics:measureMap(p.measureDynamics),
  articulation:p.articulation&&{...p.articulation,phraseBars:Math.min(32,p.articulation.phraseBars*group),overrides:measureMap(p.articulation.overrides)??{}},
  expressionRanges:p.expressionRanges?.map(r=>{
   const [startMeasure,startBeat]=parts(timed(r.startMeasure*4+(r.startBeat??0)));
   const [endMeasure,endBeat]=through(timed(r.endMeasure*4+(r.endBeat??4)));
   return {...r,startMeasure,startBeat,endMeasure,endBeat};
  })
 };
 if(p.tempoExpressions){
  const old=normalizedTempoExpressions(p);
  if(!split&&[...old.ritardandos,...old.fermatas].some(mark=>mark.beatUnit))
   throw Error('A tempo marking already uses an eighth-note beat. Choose Split bars to preserve its timing.');
  next.tempoExpressions={
   ritardandos:old.ritardandos.map(r=>({...r,startMeasure:firstMeasure(r.startMeasure),endMeasure:lastMeasure(r.endMeasure),
    ...(split?{}:{beatUnit:scale as .5})})),
   fermatas:old.fermatas.map(f=>({...f,measure:lastMeasure(f.measure),...(split?{}:{beatUnit:scale as .5})})),
   aTempoMeasures:old.aTempoMeasures.map(firstMeasure)
  };
  validateTempoExpressions(next,next.tempoExpressions);
 }
 if(p.phrasePlan){
  if(validatePhrasePlan(p,p.phrasePlan).length)throw Error('The song has an out-of-date phrase plan. Resolve it before converting the meter.');
  const phrases=p.phrasePlan.phrases.map(phrase=>({...phrase,startMeasure:firstMeasure(phrase.startMeasure),endMeasure:lastMeasure(phrase.endMeasure)}));
  next.phrasePlan={...p.phrasePlan,phraseBars:Math.min(32,p.phrasePlan.phraseBars*group),formSignature:phraseFormSignature(next),phrases};
  if(p.phraseStyles){
   const remapped=new Map(p.phrasePlan.phrases.map((phrase,i)=>[phraseStyleKey(phrase),phraseStyleKey(phrases[i])]));
   next.phraseStyles=Object.fromEntries(Object.entries(p.phraseStyles).map(([key,style])=>[remapped.get(key)??key,style]));
  }
 }
 if(p.partEditions)next.partEditions=Object.fromEntries(Object.entries(p.partEditions).map(([inst,levels])=>[inst,
  Object.fromEntries(Object.entries(levels??{}).map(([level,entry])=>[level,{
   ...entry,notes:entry.notes.map(n=>note(n)),importedNotes:entry.importedNotes?.map(n=>note(n)),
   protectedMeasures:entry.protectedMeasures.flatMap(bar=>Array.from({length:group},(_,i)=>firstMeasure(bar)+i)),
   sourceSignature:entry.sourceSignature===scoreSourceSignature(p,inst)?scoreSourceSignature(next,inst):entry.sourceSignature
  }]))]));
 if(p.recordingStudio){
  next.recordingStudio={...p.recordingStudio,takes:p.recordingStudio.takes.map(take=>{
   const firstBar=firstMeasure(take.firstBar),lastBar=lastMeasure(take.lastBar);
   const oldKey=studioLayoutKey(p.bars,take.firstBar,take.lastBar,p.transposeSemitones??0);
   return {...take,firstBar,lastBar,beatsPerMeasure:2,
    layoutKey:oldKey===take.layoutKey?studioLayoutKey(bars,firstBar,lastBar,p.transposeSemitones??0):take.layoutKey,
    window:{from:timed(take.window.from),to:timed(take.window.to)},
    events:take.events.map(e=>({...e,startBeat:timed(e.startBeat),durationBeats:e.durationBeats===undefined?undefined:timed(e.durationBeats)})),
    draft:take.draft?.map(d=>{
     const [bar,beat]=parts(timed(d.bar*4+d.beat));
     return {...d,bar,beat,duration:timed(d.duration)};
    }),
    pedal:take.pedal.map(span=>({start:timed(span.start),end:timed(span.end)}))
   };
  })};
  if(normalizeRecordingStudio(next.recordingStudio,bars.length,2)?.takes.length!==p.recordingStudio.takes.length)
   throw Error('A saved recording take could not be represented in 2/4. The song and recording takes are unchanged.');
 }
 // Alignment references/backups and original lead-sheet text are historical
 // sources, not active arrangement timing. Keep the originals unmodified.
 return clone(next);
}
