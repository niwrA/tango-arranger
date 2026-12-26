import {completeOneBowGroups,oneBowMarkFromText} from './oneBow';
import {bowTremoloRateFromText,bowVibratoRateFromText} from './violinCapture';
import {bellowsPressureFromText,validBellowsPressure} from './bellowsPressureCurve';
/** Robust MusicXML score-partwise reader for OMR imports and merge previews.
 * Time and divisions persist between measures. All note times are quarter-beat
 * units, independent of MusicXML's divisions, voices, staves and backups. */
import {GUITAR_TECHNIQUE_LABELS,GUITAR_NOTATION_MAX_FRET,STANDARD_GUITAR_TUNING,isGuitarTechnique,soundingGuitarFret,standardStringMidi,guitarWrittenPosition,type GuitarNotationFields,type NotatedGuitarNote} from './guitarNotation';
import {chordSequenceFromBeats,type Note} from './music';

export type XmlMeasure={
  number:number;offset:number;beats:number;beatType:number;keyFifths:number|null;
  mode:'major'|'minor'|null;keyChanged:boolean;rehearsal?:string;
  chords:{beat:number;symbol:string}[];
};
export type XmlPart={id:string;name:string;notes:Note[];staffCount:number;measureCount:number;pitchedMeasures:number;slashAttacks?:{start:number;duration:number;staff:number}[];instrumentHint?:'Guitar'};
export type ParsedMusicXml={
  parts:XmlPart[];chords:string[];keys:string[];measures:XmlMeasure[];measureCount:number;
  warnings:string[];title:string;
};
const children=(parent:Element):Element[]=>Array.from(parent.childNodes).filter(n=>n.nodeType===1) as Element[];
const direct=(parent:Element,tag:string):Element|undefined=>
 children(parent).find(child=>child.localName===tag||child.tagName===tag);
const descendants=(parent:Element|undefined,tag:string):Element[]=>parent?Array.from(parent.getElementsByTagName(tag)):[];
const value=(parent:Element|undefined,tag:string):string=>parent?descendants(parent,tag)[0]?.textContent?.trim()??'':'';
const numeric=(parent:Element|undefined,tag:string,otherwise=0):number=>{
 const raw=value(parent,tag);if(!raw)return otherwise;
 const n=Number(raw);return Number.isFinite(n)?n:otherwise;
};
const pitchClass:Record<string,number>={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const majorKeys:Record<number,string>={'-7':'Cb','-6':'Gb','-5':'Db','-4':'Ab','-3':'Eb','-2':'Bb','-1':'F',0:'C',1:'G',2:'D',3:'A',4:'E',5:'B',6:'F#',7:'C#'};
const minorKeys:Record<number,string>={'-7':'Abm','-6':'Ebm','-5':'Bbm','-4':'Fm','-3':'Cm','-2':'Gm','-1':'Dm',0:'Am',1:'Em',2:'Bm',3:'F#m',4:'C#m',5:'G#m',6:'D#m',7:'A#m'};
const quality=(kind:Element|undefined):string=>{
 const k=kind?.textContent?.trim().toLowerCase()??'';
 if(kind?.hasAttribute('text'))return kind.getAttribute('text')!.trim();
 if(k==='major-sixth')return '6';
 if(k==='minor-sixth')return 'm6';
 if(k==='dominant-ninth')return '9';
 if(k==='suspended-fourth')return 'sus4';
 if(k.includes('major-seventh'))return 'maj7';
 if(k.includes('minor-seventh'))return 'm7';
 if(k.includes('diminished-seventh'))return 'dim7';
 if(k.includes('half-diminished'))return 'm7b5';
 if(k.includes('dominant'))return '7';
 if(k.includes('minor'))return 'm';
 if(k.includes('diminished'))return 'dim';
 if(k.includes('augmented'))return 'aug';
 return '';
};
const chordAt=(node:Element):string=>{
 const root=direct(node,'root');
 const step=value(root,'root-step');
 if(!step)return '';
 const alter=numeric(root,'root-alter');
 const accidental=alter===1?'#':alter===-1?'b':'';
 const rootName=step+accidental,kind=direct(node,'kind');
 const suffix=quality(kind);
 const bass=direct(node,'bass'),bassStep=value(bass,'bass-step'),bassAlter=numeric(bass,'bass-alter');
 const inversion=bassStep?'/'+bassStep+(bassAlter===1?'#':bassAlter===-1?'b':''):'';
 if(kind?.textContent?.trim()==='other'&&suffix.startsWith(rootName))return suffix+inversion;
 return rootName+suffix+inversion;
};
const lyric=(node:Element,verse:number)=>{
 const element=descendants(node,'lyric').find(e=>(Number(e.getAttribute('number')||1))===verse);
 if(!element)return {};
 const text=value(element,'text');
 const raw=value(element,'syllabic');
 const syllabic=(['single','begin','middle','end'].includes(raw)?raw:'single') as 'single'|'begin'|'middle'|'end';
 const extend=descendants(element,'extend').some(el=>el.getAttribute('type')==='start');
 if(verse===1)return {...(text?{lyric:text,syllabic}:{}),...(extend?{melisma:true}:{})};
 return {...(text?{lyric2:text,syllabic2:syllabic}:{}),...(extend?{melisma2:true}:{})};
};
function parsePitch(node:Element):number|null{
 const pitch=direct(node,'pitch');if(!pitch)return null;
 const letter=value(pitch,'step');if(!(letter in pitchClass))return null;
 const octave=numeric(pitch,'octave',NaN),alter=numeric(pitch,'alter');
 const midi=(octave+1)*12+pitchClass[letter]+alter;
 return Number.isInteger(midi)&&midi>=0&&midi<=127?midi:null;
}
const chordSequence=(changes:{beat:number;symbol:string}[],beats:number):string=>{
 if(!changes.length)return '';
 const ordered=[...changes].sort((a,b)=>a.beat-b.beat);
 if(ordered[0].beat>0.001)return '';
 // The project's full eighth-note chord rows round-trip converted 2/4.
 // Keep the older approximation for other meters and off-grid harmony.
 if((beats===2||beats===4)&&ordered.some(c=>Math.abs(c.beat-Math.round(c.beat))>1e-7)&&
    ordered.every(c=>Math.abs(c.beat*2-Math.round(c.beat*2))<1e-7))
  return chordSequenceFromBeats(ordered.map(c=>({beat:Math.round(c.beat*2)/2,chord:c.symbol})),beats);
 const labels=Array.from({length:Math.max(1,Math.ceil(beats))},(_,beat)=>{
  let active=ordered[0].symbol;
  for(const change of ordered)if(change.beat<=beat+1e-7)active=change.symbol;
  return active;
 });
 if(labels.every(s=>s===labels[0]))return labels[0];
 if(labels.length%2===0&&labels.slice(0,labels.length/2).every(s=>s===labels[0])&&labels.slice(labels.length/2).every(s=>s===labels[labels.length/2]))
   return labels[0]+','+labels[labels.length/2];
 return labels.join(',');
};
export function parseMusicXmlDetailed(text:string):ParsedMusicXml{
 const doc=new DOMParser().parseFromString(text,'application/xml');
 if(doc.getElementsByTagName('parsererror').length||doc.documentElement.localName!=='score-partwise')
   throw Error('Expected a valid MusicXML score-partwise document');
 const list=doc.getElementsByTagName('score-part');
 const metadata=new Map(Array.from(list).map(e=>[e.getAttribute('id')??'',e]));
 const guitarName=(s:string)=>/guitar|guitarra|gitarre|guitare/i.test(s);
 const pianoName=(name:string)=>/\b(?:piano(?:forte)?|keyboard|klavier|clavier)\b/i.test(name);
 const partNodes=Array.from(doc.getElementsByTagName('part'));
 if(!partNodes.length)throw Error('MusicXML contains no score parts');
 const warnings:string[]=[],parts:XmlPart[]=[];
 const reference:XmlMeasure[]=[];
 for(const [partIndex,partNode] of partNodes.entries()){
  const id=partNode.getAttribute('id')??String(partIndex+1);
  const measures=children(partNode).filter(e=>e.localName==='measure');
  let divisions=1,beats=4,beatType=4,fifths:number|null=null,mode:'major'|'minor'|null=null,offset=0,staves=1,transpose=0;
  let hasKey=false;
  const staffTranspositions=new Map<number,number>();
  const tabStaves=new Set<number>(),alternateStaves=new Set<number>();
  const guitarTunings=new Map<number,{open:number[];capo:number}>();
  const guitarWarnings=new Set<string>();
  const sourceFrames:{beat:number;marks:{string:number;fret:number;barre:string|null;finger:string}[]}[]=[];
  const partInfo=metadata.get(id),name=value(partInfo,'part-name');
  let isGuitar=guitarName(name)||descendants(partInfo,'instrument-name').some(el=>guitarName(el.textContent??''))||
   descendants(partInfo,'instrument-sound').some(el=>/^pluck\.guitar(?:\.|$)/.test(el.textContent?.trim()??''))||
   descendants(partInfo,'midi-program').some(el=>/^(?:2[5-9]|3[0-2])$/.test(el.textContent?.trim()??''));
  // Only explicitly alternate TAB is a duplicate. A standalone TAB staff is music.
  const alternateTab=(staff:number)=>staves>1&&tabStaves.has(staff)&&alternateStaves.has(staff)&&tabStaves.size<staves;
  const duplicateTab=(staff:number,note:Element)=>alternateTab(staff)||(staves>1&&tabStaves.has(staff)&&tabStaves.size<staves&&Boolean(direct(note,'cue')));
  const guitarIssue=(text:string)=>guitarWarnings.add(text);
  let notes:Note[]=[];
  const declaredMirrors=new Set<Note>();
  const glissStarts=new Map<string,Note>();
  const octaveMarks:{beat:number;staff:number;number:string;shift:number|null}[]=[];
  const pedalMarks:{beat:number;type:string}[]=[];
  const bowedName=(value:string)=>/violin|viola|cello|violoncello|contrabass|double bass/i.test(value);
  const isBowed=!isGuitar&&(bowedName(name)||descendants(partInfo,'instrument-name').some(el=>bowedName(el.textContent??'')));
  const isPiano=!isGuitar&&(pianoName(name)||!isBowed&&(
   descendants(partInfo,'instrument-name').some(el=>pianoName(el.textContent??''))||
   descendants(partInfo,'midi-program').some(el=>/^[1-8]$/.test(el.textContent?.trim()??''))
  ));
  const slashAttacks:{start:number;duration:number;staff:number}[]=[];
  let pitchedMeasures=0;
  for(const [mIndex,measure] of measures.entries()){
   let cursor=0,maxPosition=0,lastStart=0,hadPitch=false;
   const harmonies:{beat:number;symbol:string}[]=[];
   let rehearsal:string|undefined,keyChanged=false;
   for(const child of children(measure)){
    if(child.localName==='attributes'){
      const d=direct(child,'divisions');
      if(d){
       const n=Number(d.textContent);
       if(Number.isFinite(n)&&n>0)divisions=n;
       else warnings.push(id+': invalid divisions in measure '+(mIndex+1));
      }
      const t=direct(child,'time');
      if(t){const b=numeric(t,'beats',beats),typ=numeric(t,'beat-type',beatType);if(b>0&&typ>0){beats=b;beatType=typ;}}
      const k=direct(child,'key');
      if(k){
       const n=numeric(k,'fifths',0);
       if(n>=-7&&n<=7)fifths=n;
       const raw=value(k,'mode');
       mode=raw==='minor'?'minor':raw==='major'?'major':null;
       keyChanged=hasKey&&fifths!==null;
       hasKey=true;
      }
      for(const trans of children(child).filter(e=>e.localName==='transpose')){
       const shift=numeric(trans,'chromatic')+12*numeric(trans,'octave-change');
       const staff=Number(trans.getAttribute('number'));
       if(staff>0)staffTranspositions.set(staff,shift);
       else {transpose=shift;staffTranspositions.clear();}
      }
      const staffCount=numeric(child,'staves',staves);
      if(staffCount>=1&&staffCount<=16)staves=staffCount;
      for(const clef of children(child).filter(e=>e.localName==='clef')){
       const staff=Number(clef.getAttribute('number'))||1;
       if(value(clef,'sign')==='TAB')tabStaves.add(staff);
       else tabStaves.delete(staff);
      }
      for(const details of children(child).filter(e=>e.localName==='staff-details')){
       const staff=Number(details.getAttribute('number'))||1;
       if(value(details,'staff-type')==='alternate')alternateStaves.add(staff);
       const tuning=descendants(details,'staff-tuning');
       const capoElement=direct(details,'capo');
       if(!tuning.length&&!capoElement)continue;
       if(!isGuitar&&tabStaves.has(staff)&&tuning.length===6)isGuitar=true;
       if(!isGuitar)continue;
       const open=tuning.length?[]:(guitarTunings.get(staff)?.open??[...STANDARD_GUITAR_TUNING]);
       for(const row of tuning){
        const line=Number(row.getAttribute('line')),step=value(row,'tuning-step');
        if(line>=1&&line<=6&&step in pitchClass)open[line-1]=(numeric(row,'tuning-octave')+1)*12+pitchClass[step]+numeric(row,'tuning-alter');
       }
       const capo=numeric(details,'capo',guitarTunings.get(staff)?.capo??0);
       guitarTunings.set(staff,{open,capo});
       if(capo||STANDARD_GUITAR_TUNING.some((pitch,index)=>open[index]!==pitch))
        guitarIssue('nonstandard guitar tuning/capo is not a portable project setting; incompatible string/fret marks are omitted, not reharmonized');
      }
      continue;
    }
    if(child.localName==='direction'){
      const mark=descendants(child,'rehearsal')[0]?.textContent?.trim();
      if(mark)rehearsal=mark;
      const beat=offset+cursor+numeric(child,'offset')/divisions,staff=numeric(child,'staff',1);
      for(const el of descendants(child,'octave-shift')){
       const type=el.getAttribute('type'),size=Number(el.getAttribute('size')||8);
       if(type==='up'||type==='down'||type==='stop')octaveMarks.push({beat,staff,number:el.getAttribute('number')||'1',shift:type==='stop'?null:(type==='down'?-1:1)*12*Math.max(1,Math.round((size-1)/7))});
      }
      if(isPiano)for(const el of descendants(child,'pedal')){
       const type=el.getAttribute('type')||'';
       if(['start','stop','change','resume','discontinue'].includes(type))pedalMarks.push({beat,type});
      }
      continue;
    }
    if(child.localName==='backup'){cursor=Math.max(0,cursor-numeric(child,'duration')/divisions);lastStart=cursor;continue;}
    if(child.localName==='forward'){cursor+=numeric(child,'duration')/divisions;maxPosition=Math.max(cursor,maxPosition);continue;}
    if(child.localName==='harmony'){
      const symbol=chordAt(child);
      const beat=cursor+numeric(child,'offset')/divisions;
      if(symbol&&beat>=0&&beat<beats*4/beatType)harmonies.push({beat,symbol});
      const frame=direct(child,'frame');
      if(isGuitar&&frame)sourceFrames.push({beat:offset+beat,marks:descendants(frame,'frame-note').map(mark=>({
       string:numeric(mark,'string'),fret:numeric(mark,'fret',-1),barre:direct(mark,'barre')?.getAttribute('type')??null,finger:value(mark,'fingering'),
      }))});
      continue;
    }
    if(child.localName!=='note')continue;
    const isChord=Boolean(direct(child,'chord'));
    const isGrace=Boolean(direct(child,'grace'));
    const duration=isGrace?0:numeric(child,'duration',0)/divisions;
    const start=isChord?lastStart:cursor;
    const pitch=parsePitch(child);
    const slash=value(child,'notehead')==='slash';
    const staff=numeric(child,'staff',1);
    if(slash&&duration>0&&!isChord&&!duplicateTab(staff,child))slashAttacks.push({start:offset+start,duration,staff});
    if(!slash&&pitch!==null&&duration>0){
      const mirror=duplicateTab(staff,child);
      const tiedStart=descendants(child,'tie').some(t=>t.getAttribute('type')==='stop');
      const art=descendants(child,'articulations')[0];
      const marcato=Boolean(art&&descendants(art,'accent').length);
      const staccato=Boolean(art&&descendants(art,'staccato').length);
      const legato=Boolean(art&&descendants(art,'tenuto').length);
      const authoredPianoStaff=isPiano&&(staff===2||staves>1&&staff===1)?staff:undefined;
      const note:NotatedGuitarNote={
       pitch:pitch+(staffTranspositions.get(staff)??transpose),start:Math.round((offset+start)*1e6)/1e6,
       duration:Math.round(duration*1e6)/1e6,source:'imported',
       ...(marcato?{accent:true,articulation:'marcato_staccato' as const}:staccato?{articulation:'staccato' as const}:legato?{articulation:'legato' as const}:{}),
       ...lyric(child,1),...lyric(child,2),
       ...(tiedStart?{xmlTieContinuation:true}:{}),
       // On a one-staff piano score, staff 1 isn't an authored right-hand
       // instruction. Keep pitch-split fallback unless the part has two staves
       // or a lower staff was explicitly written.
       ...(!isPiano||authoredPianoStaff!==undefined?{xmlStaff:staff}:{}),
       // Use explicit score staff for Piano while old project files with a
       // parser-default xmlStaff=1 retain the existing pitch split.
       ...(authoredPianoStaff!==undefined?{staffOverride:authoredPianoStaff}:{}),
       xmlVoice:value(child,'voice')||'1'
      };
      for(const technical of descendants(child,'other-technical')){
       const text=technical.textContent??'';
       if(isBowed&&text.startsWith('tango-one-bow:')){const mark=oneBowMarkFromText(text);if(mark)note.bowGroup=mark;}
       else if(text==='tango-bellows:pull')note.bellowsDirection='pull';
       else if(text==='tango-bellows:push')note.bellowsDirection='push';
       else if(text==='tango-bellows-attack:short'||text==='tango-bellows-attack:knee'||text==='tango-bellows-attack:arrastre')
        note.bellowsAttack=text.slice('tango-bellows-attack:'.length) as Note['bellowsAttack'];
       else if(text.startsWith('tango-bellows-pressure-curve:')){
        const curve=bellowsPressureFromText(text.slice('tango-bellows-pressure-curve:'.length));
        if(curve){note.bellowsPressureCurve=curve;note.bellowsPressure=curve[0].pressure;}
       }else if(text.startsWith('tango-bellows-pressure:')){
        const pressure=Number(text.slice('tango-bellows-pressure:'.length));if(Number.isFinite(pressure)&&pressure>=.25&&pressure<=1.5)note.bellowsPressure=pressure;
       }else if(isBowed&&text.startsWith('tango-bow-expression-curve:')){
        const curve=bellowsPressureFromText(text.slice('tango-bow-expression-curve:'.length));if(curve){note.bowExpressionCurve=curve;note.bowExpression=curve[0].pressure;}
       }else if(isBowed&&text.startsWith('tango-bow-expression:')){
        const expression=Number(text.slice('tango-bow-expression:'.length));if(validBellowsPressure(expression))note.bowExpression=expression;
       }else if(isBowed&&text.startsWith('tango-bow-vibrato-start:')){
        const value=text.slice('tango-bow-vibrato-start:'.length).trim(),onset=Number(value);
        if(value&&Number.isFinite(onset)&&onset>=0&&onset<1){note.bowVibratoStart=onset;note.vibrato=true;}
       }else if(isBowed&&text.startsWith('tango-bow-vibrato-rate:')){
        const curve=bowVibratoRateFromText(text.slice('tango-bow-vibrato-rate:'.length));if(curve)note.bowVibratoRateCurve=curve;
       }else if(isBowed&&text.startsWith('tango-bow-tremolo-rate:')){
        const rateCurve=bowTremoloRateFromText(text.slice('tango-bow-tremolo-rate:'.length));
        if(rateCurve)note.bowedTremolo={strokes:3,mode:'unmeasured',rateHz:rateCurve[0].hz,rateCurve};
       }else if(isBowed&&text.startsWith('tango-bow-string:')){
        const string=Number(text.slice('tango-bow-string:'.length));if([28,33,38,43,55,62,69,76].includes(string))note.stringMidi=string;
       }else if(text.startsWith('tango-bellows-shake:')){
        const shake=Number(text.slice('tango-bellows-shake:'.length));if(Number.isFinite(shake)&&shake>=3&&shake<=12)note.bellowsShake=shake;
       }else if(text.startsWith('tango-button:')&&text.length>13&&text.length<=113)note.bandoneonButtonId=text.slice(13);
      }
      if(isGuitar){
       const techniqueMarks=descendants(child,'technical');
       const all=(tag:string)=>techniqueMarks.flatMap(t=>descendants(t,tag));
       const raw=(tag:string)=>all(tag)[0]?.textContent?.trim()??'';
       const left=all('fingering').find(el=>el.getAttribute('alternate')!=='yes'&&el.getAttribute('substitution')!=='yes'&&/^[0-4]$/.test(el.textContent?.trim()??''))?.textContent?.trim();
       if(left)note.finger=left as Note['finger'];
       const pluck=raw('pluck');
       if(/^[pima]$/.test(pluck))note.guitarRightFinger=pluck as GuitarNotationFields['guitarRightFinger'];
       const string=Number(raw('string')),fretText=raw('fret'),fret=Number(fretText),open=standardStringMidi(string);
       const naturalHarmonic=all('harmonic').find(el=>descendants(el,'natural').length);
       if(naturalHarmonic)note.guitarTechnique='natural-harmonic';
       else if(all('hammer-on').some(el=>el.getAttribute('type')==='stop'))note.guitarTechnique='hammer-on';
       else if(all('pull-off').some(el=>el.getAttribute('type')==='stop'))note.guitarTechnique='pull-off';
       else if(descendants(child,'tied').some(el=>el.getAttribute('type')==='let-ring'))note.guitarTechnique='let-ring';
       else if(descendants(child,'tremolo').some(el=>el.getAttribute('type')==='single'))note.guitarTechnique='tremolo';
       for(const mark of all('other-technical')){
        const text=mark.textContent?.trim()??'';
        if(text==='up-stroke'||text==='down-stroke')note.guitarStroke=text==='up-stroke'?'up':'down';
        else if(text==='barre'||text==='end barre')note.guitarBarre=text==='barre'?'start':'stop';
        else {
         const term=Object.keys(GUITAR_TECHNIQUE_LABELS).find(key=>isGuitarTechnique(key)&&GUITAR_TECHNIQUE_LABELS[key]===text);
         if(term&&isGuitarTechnique(term))note.guitarTechnique=term;
        }
       }
       if(open!==undefined&&fretText&&Number.isInteger(fret)&&fret>=0&&fret<=GUITAR_NOTATION_MAX_FRET){
        const tuning=guitarTunings.get(staff)??[...guitarTunings.values()][0];
        const sourceOpen=tuning?(tuning.open[6-string]??NaN)+tuning.capo:open;
        const harmonic=note.guitarTechnique==='natural-harmonic';
        const sounding=soundingGuitarFret(sourceOpen,fret,harmonic);
        // MusicXML can encode the touched note explicitly. Restore the real
        // pitch before comparing an alternate TAB staff with its regular staff.
        // MuseScore retains the touch pitch and fret but drops the role on re-export.
        const touchPitch=naturalHarmonic&&(descendants(naturalHarmonic,'touching-pitch').length||mirror);
        // Some readers also widen the standard staff's octave transpose to the
        // whole part. A declared mirror can use its raw pitch against its tuning.
        if(sounding!==undefined&&sourceOpen===open&&touchPitch&&
          (note.pitch===sourceOpen+fret||mirror&&pitch===sourceOpen+fret))note.pitch=sounding;
        if(sounding===note.pitch&&sourceOpen===open){note.stringMidi=open;if(harmonic)note.guitarFret=fret;}
        else if(!mirror)guitarIssue('guitar string/fret does not match the sounding pitch on the standard instrument; omitted the inconsistent position');
       }else if(open!==undefined&&!fretText&&note.guitarTechnique!=='natural-harmonic'&&note.pitch-open>=0&&note.pitch-open<=GUITAR_NOTATION_MAX_FRET){
        const tuning=guitarTunings.get(staff)??[...guitarTunings.values()][0];
        if(!tuning||tuning.open[6-string]+tuning.capo===open)note.stringMidi=open;
       }else if(!mirror&&(raw('string')||fretText))guitarIssue('unsupported or incomplete guitar string/fret marking omitted');
       if(all('bend').length||all('harmonic').some(el=>descendants(el,'artificial').length)||all('tap').length)
        guitarIssue('some guitar bends, artificial harmonics or tapping marks are not editable/exported');
      }
      else if(isPiano){
       const fingering=descendants(child,'technical').flatMap(mark=>descendants(mark,'fingering'))
        .find(mark=>mark.getAttribute('alternate')!=='yes'&&mark.getAttribute('substitution')!=='yes'&&/^[1-5]$/.test(mark.textContent?.trim()??''));
       if(fingering)note.pianoFinger=Number(fingering.textContent) as Note['pianoFinger'];
      }else if(isBowed){
       const finger=value(child,'fingering');
       if(['0','1','2','3','4','T'].includes(finger))note.finger=finger as Note['finger'];
       if(descendants(child,'up-bow').length)note.bowDirection='up';
       else if(descendants(child,'down-bow').length)note.bowDirection='down';
       const trem=descendants(child,'tremolo').find(t=>!t.getAttribute('type')||t.getAttribute('type')==='single');
       const strokes=Number(trem?.textContent);
       if(strokes===1||strokes===2||strokes===3)note.bowedTremolo={...note.bowedTremolo,strokes};
      }
      for(const mark of [...descendants(child,'glissando'),...descendants(child,'slide')]){
       const key=mark.localName+':'+(mark.getAttribute('number')||'1')+':'+note.xmlVoice+(isPiano?'':':'+note.xmlStaff);
       if(mark.getAttribute('type')==='stop'){
        const from=glissStarts.get(key);glissStarts.delete(key);
        if(from&&note.start>from.start&&note.pitch!==from.pitch){
         const interval=note.pitch-from.pitch,beats=note.start-from.start;
         if(isPiano)from.pianoGlissando={interval,beats,keys:'white'};
         else if(isBowed)from.stringGlissando={interval,beats};
         else from.unresolvedSlide=true;
        }else (from??note).unresolvedSlide=true;
       }else if(mark.getAttribute('type')==='start'){
        const previous=glissStarts.get(key);if(previous)previous.unresolvedSlide=true;
        glissStarts.set(key,note);
       }else note.unresolvedSlide=true;
      }
      notes.push(note);
      if(mirror)declaredMirrors.add(note);else hadPitch=true;
    }
    if(!isChord&&!isGrace){lastStart=cursor;cursor+=duration;maxPosition=Math.max(maxPosition,cursor);}
   }
   const length=beats*4/beatType;
   if(maxPosition>length+.02)warnings.push(id+': measure '+(mIndex+1)+' overfills '+length+' beats ('+maxPosition.toFixed(2)+')');
   if(hadPitch)pitchedMeasures++;
   if(partIndex===0)reference.push({number:mIndex+1,offset,beats:length,beatType,keyFifths:fifths,mode,keyChanged,rehearsal,chords:harmonies});
   offset+=length;
  }
  for(const note of glissStarts.values())note.unresolvedSlide=true;
  if(notes.some(n=>n.unresolvedSlide))warnings.push(id+': unresolved or unsupported slide marks; Practice requires manual advance');
  if(isBowed&&notes.some(n=>n.bowGroup)){
   const active=new Set(completeOneBowGroups(notes).flat());
   for(const note of notes)if(note.bowGroup&&!active.has(note))delete note.bowGroup;
  }
  let duplicateStaffCount=0;
  if(isGuitar&&staves>1&&tabStaves.size<staves){
   // Some renderers (including MuseScore versions) omit staff-type=alternate.
   // Treat an unmarked TAB staff as a visual mirror only when its entire
   // concert-pitch/rhythm multiset equals that of a single regular staff.
   const key=(n:Note)=>[n.pitch,n.start,n.duration].join(':');
   const byStaff=new Map<number,Note[]>();
   for(const n of notes){const staff=n.xmlStaff??1;const line=byStaff.get(staff)??[];line.push(n);byStaff.set(staff,line);}
   const content=(line:Note[])=>line.map(key).sort().join('|');
   for(const staff of tabStaves){
    const tab=byStaff.get(staff)??[];
    const candidateStaves=[...byStaff.entries()].filter(([number])=>!tabStaves.has(number));
    if(!tab.length||!candidateStaves.length)continue;
    const matches=candidateStaves.filter(([,line])=>line.length===tab.length&&content(line)===content(tab));
    const declared=alternateTab(staff)||tab.every(n=>declaredMirrors.has(n));
    if(!declared&&matches.length!==1)continue;
    const regular=matches.length===1?matches[0][1]:(byStaff.get(staff-1)??(candidateStaves.length===1?candidateStaves[0][1]:[]));
    const regularAttacks=new Map<string,NotatedGuitarNote[]>();
    for(const n of regular){const at=key(n),group=regularAttacks.get(at)??[];group.push(n);regularAttacks.set(at,group);}
    const tabsAt=new Map<string,NotatedGuitarNote[]>();
    for(const n of tab){const at=key(n),group=tabsAt.get(at)??[];group.push(n);tabsAt.set(at,group);}
    for(const [at,group] of tabsAt){
     const written=regularAttacks.get(at)??[];
     // Only unambiguous pairs: never merge two independent same-pitch strings
     // or attach another player's fingering to an ambiguous unison.
     for(const source of group){
      const exact=source.stringMidi===undefined?[]:written.filter(n=>n.stringMidi===source.stringMidi);
      const target=exact.length===1?exact[0]:written.length===1&&group.length===1?written[0]:undefined;
      if(!target||target.stringMidi!==undefined&&source.stringMidi!==undefined&&target.stringMidi!==source.stringMidi)continue;
      target.stringMidi??=source.stringMidi;target.guitarFret??=source.guitarFret;
      target.finger??=source.finger;target.guitarRightFinger??=source.guitarRightFinger;
      target.guitarTechnique??=source.guitarTechnique;target.guitarStroke??=source.guitarStroke;target.guitarBarre??=source.guitarBarre;
     }
    }
    for(const n of tab)declaredMirrors.add(n);
    duplicateStaffCount++;
    if(!declared)guitarIssue('an exactly matching TAB staff was treated as a visual copy, not a second performance');
   }
  }
  notes=notes.filter(n=>!declaredMirrors.has(n));
  // MusicXML pitch already includes ottava: preserve the engraving shift only.
  octaveMarks.sort((a,b)=>a.beat-b.beat);
  for(const note of notes){
   const active=new Map<string,number>();
   for(const mark of octaveMarks){if(mark.beat>note.start+1e-7)break;if(mark.staff!==(note.xmlStaff??1))continue;if(mark.shift===null)active.delete(mark.number);else active.set(mark.number,mark.shift);}
   const shift=[...active.values()].reduce((sum,n)=>sum+n,0);if(shift)note.xmlOctaveShift=shift;
  }
  const sortedNotes=[...notes].sort((a,b)=>a.start-b.start);
  let pedalStart:number|undefined;
  const closePedal=(end:number)=>{
   if(pedalStart===undefined||end<=pedalStart)return;
   const begin=pedalStart;
   const anchor=sortedNotes.filter(n=>n.start<=begin+1e-7).at(-1)??sortedNotes[0];
   if(anchor&&!anchor.pianoPedalBeats){anchor.pianoPedalOffset=begin-anchor.start;anchor.pianoPedalBeats=end-begin;}
   else warnings.push(id+': pedal span could not be attached to a unique note');
  };
  for(const mark of pedalMarks.sort((a,b)=>a.beat-b.beat)){
   if(mark.type==='stop'||mark.type==='change'||mark.type==='discontinue'){closePedal(mark.beat);pedalStart=undefined;}
   if(mark.type==='start'||mark.type==='change'||mark.type==='resume'){if(pedalStart!==undefined)closePedal(mark.beat);pedalStart=mark.beat;}
  }
  if(pedalStart!==undefined)closePedal(offset);
  // Chord frames that correspond exactly to authored score positions can
  // contribute their finger/barre metadata. Standalone or alternative diagrams
  // are not invented from a harmony symbol or mapped by pitch class.
  for(const frame of sourceFrames){
   const attack=notes.filter(n=>!n.xmlTieContinuation&&Math.abs(n.start-frame.beat)<1e-6);
   const matches=frame.marks.map(mark=>({mark,notes:attack.filter(n=>{
    const position=guitarWrittenPosition(n);
    return position?.stringNumber===mark.string&&position.fret===mark.fret;
   })}));
   if(!matches.length||matches.length!==attack.length||matches.some(match=>match.notes.length!==1)||new Set(matches.flatMap(match=>match.notes)).size!==attack.length){
    guitarIssue('standalone guitar chord frames are not stored; export regenerates a frame only from matching, realized score notes');continue;
   }
   for(const {mark,notes:[n]} of matches){
    const note=n as NotatedGuitarNote;
    if(note.finger===undefined&&/^[1-4]$/.test(mark.finger))note.finger=mark.finger as Note['finger'];
    if(note.guitarBarre===undefined&&(mark.barre==='start'||mark.barre==='stop'))note.guitarBarre=mark.barre;
   }
  }
  for(const warning of guitarWarnings)warnings.push(`${id}: ${warning}.`);
  parts.push({id,name:name||'Part '+(partIndex+1),notes,staffCount:staves-duplicateStaffCount,measureCount:measures.length,pitchedMeasures,slashAttacks,...(isGuitar?{instrumentHint:'Guitar' as const}:{})});
 }
 const count=Math.max(...parts.map(p=>p.measureCount));
 if(parts.some(p=>p.measureCount!==count))warnings.push('Parts differ in measure count; check alignment before merging');
 while(reference.length<count){
  const last=reference[reference.length-1];
  reference.push({number:reference.length+1,offset:last?last.offset+last.beats:0,beats:last?.beats??4,beatType:last?.beatType??4,keyFifths:last?.keyFifths??null,mode:last?.mode??null,keyChanged:false,chords:[]});
 }
 const chords=reference.map(m=>chordSequence(m.chords,m.beats));
 const keys=reference.map(m=>m.keyFifths===null?'':(m.mode==='minor'?minorKeys:majorKeys)[m.keyFifths]??'');
 const title=value(doc.documentElement,'work-title')||value(doc.documentElement,'movement-title')||'Imported MusicXML';
 return {parts,chords,keys,measures:reference,measureCount:count,warnings,title};
}
