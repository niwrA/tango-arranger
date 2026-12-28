import {CURRENT_ADAPTIVE_TRANSPOSE_VERSION,parseChordSequence,sectionKey,soundingChord,transposeKeySignature,type AdaptiveTranspose,type Project} from './music';
import {parseLeadLyrics} from './leadLyrics';
import {smartHarmonyAt} from './smartHarmony';

export type SoundingHarmonyRequest={key:string;chord:string;semitones:number};
function validateInterval(semitones:number){
 if(!Number.isInteger(semitones)||Math.abs(semitones)>24)throw Error('Transpose must be an integer between -24 and +24 semitones');
}

/** Absolute, non-destructive concert projection of written harmony. */
export function projectSoundingHarmony({key,chord,semitones}:SoundingHarmonyRequest){
 validateInterval(semitones);
 return {key:transposeKeySignature(key,semitones),chord:semitones?chord.split(',').map(symbol=>
  /^[A-Ga-g][#b]?[a-zA-Z0-9+#°øΔ()/-]*$/.test(symbol.trim())?soundingChord(symbol.trim(),key,semitones):symbol
 ).join(','):chord};
}
export function soundingMeasureHarmony(project:Project,measure:number){
 const bar=project.bars[measure];
 return projectSoundingHarmony({key:sectionKey(project,bar?.section??'A'),chord:bar?.chord??'',semitones:project.transposeSemitones??0});
}
/** Keep lyrics, headings and anchor positions intact; only project chord markers.
 * Natural text uses the same mapped syllable onsets as the alignment editor
 * where available. Explicit beat markers are always absolute. */
export function soundingLeadSource(project:Project,source:string,mappedStarts:readonly number[]=[]){
 const shift=project.transposeSemitones??0;
 if(!shift||!source)return source;
 let plan:ReturnType<typeof parseLeadLyrics>|undefined;
 try{plan=parseLeadLyrics(source,project.beats);}catch{/* Invalid draft timing: use the opening key for spelling. */}
 let index=0;
 return source.replace(/\[([^\]]+)\]/g,(marker,raw:string)=>{
  const chord=raw.trim();
  if(!chord||/^(?:verse|chorus|refrain|bridge|intro|outro|instrumental|interlude|solo|pre-chorus|coda|ending|section)\b/i.test(chord))return marker;
  const anchor=plan?.chords[index++];
  const noteIndex=anchor&&plan?plan.notes.findIndex(token=>token.start>=anchor.start):-1;
  const beat=anchor?(anchor.absolute?anchor.start:(mappedStarts[noteIndex]??anchor.start)):0;
  const key=sectionKey(project,project.bars[Math.max(0,Math.min(project.bars.length-1,Math.floor(beat/project.beats)))]?.section??'A');
  const projected=projectSoundingHarmony({key,chord,semitones:shift}).chord;
  return projected===chord?marker:'['+projected+']';
 });
}
/** Chord preview consumes the same concert harmony as instrument guidance,
 * with an explicit slash bass below the upper voicing. */
export function soundingChordPreview(project:Project,measure:number){
 const bar=project.bars[measure];
 if(!bar)return [];
 return parseChordSequence(bar.chord,project.beats).flatMap(({beat},index,changes)=>{
  const harmony=smartHarmonyAt(project,measure,beat);
  if(!harmony)return [];
  return [{beat,through:changes[index+1]?.beat??project.beats,pitches:[
   ...(harmony.bass===undefined?[]:[48+harmony.bass]),...harmony.pitchClasses.map(pc=>60+pc)
  ]}];
 });
}
/** Commit interval and adaptation in one immutable edit (one undo step).
 * The score itself stays in original written pitch coordinates. */
export function withArrangementTranspose(project:Project,semitones:number,adaptive?:Omit<AdaptiveTranspose,'semitones'|'algorithmVersion'>):Project{
 validateInterval(semitones);
 return {...project,transposeSemitones:semitones,adaptiveTranspose:adaptive?{...adaptive,semitones,algorithmVersion:CURRENT_ADAPTIVE_TRANSPOSE_VERSION}:undefined};
}
