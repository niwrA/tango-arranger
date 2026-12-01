import {editPartNoteKeys,type MusicalEditChanges,type MusicalEditResult} from './musicalEdit';
import {bandoneonPlaybackPlan,tiedPlaybackNotes} from './arrangementPlayback';
import {planGuitarPassage} from './guitarPassagePlan';
import {guitarNaturalHarmonicPosition} from './guitarFretboard';
import {bandoneonProfileForPart,isBandoneonPitchPlayable} from './bandoneon';
import {choosePlayablePianoVoicing,bassTechniqueFor,partStaffForNote,writtenInstrumentPitchPlayable,writtenInstrumentRange,assessPianoPlayability,adaptTransposedScore,projectInstruments,instrumentRange,midiName,instrumentPitchPlayable,instrumentFamily,chordAt,parsePitch,guitarHarmonies,noteSoundingVelocity,noteSoundingDuration,measureDynamicVelocity,melodyDuckingFactor,replaceInstrumentMeasure,type Project,type Score,type Instrument,type Note} from './music';
import {effectiveRole,phraseMeasureMap} from './phrasePlan';
import {orchestraStyle,orchestraPulses,styleForMeasure,phraseStyleKey,styleStrength,isOrchestraStyle} from './orchestraStyle';

export type DiagnosticCategory='pitch'|'harmony'|'dynamics'|'balance'|'playability'|'style';
export type DiagnosticCertainty='constraint'|'likely'|'judgment';
export const REVIEW_CERTAINTY_LABELS:Record<DiagnosticCertainty,string>={constraint:'Confirmed constraint',likely:'Likely issue',judgment:'Musical judgment'};
export type Diagnostic={id:string;category:DiagnosticCategory;severity:'error'|'warning'|'suggestion';instrument:Instrument;measure:number;message:string;certainty?:DiagnosticCertainty;reason?:string;noteIndices?:number[];noteIndex?:number;voicing?:{indices:number[];pitches:number[]};patch?:Partial<Pick<Note,'velocity'|'gate'|'accent'|'articulation'|'pitch'|'start'>>};
export const dismissedReviewIds=(p:Project):readonly string[]=>Array.isArray(p.dismissedArrangementFindings)?p.dismissedArrangementFindings.filter(id=>typeof id==='string'):[];
export type ReviewScope={from?:number;to?:number;instrument?:Instrument;includeStyle?:boolean;includeStructural?:boolean;showDismissed?:boolean};
const clamp=(n:number)=>Math.max(1,Math.min(127,Math.round(n)));
const median=(values:number[])=>{const sorted=[...values].sort((a,b)=>a-b);return sorted.length?sorted[Math.floor(sorted.length/2)]:80;};
const near=(a:number,b:number)=>Math.abs(a-b)<1e-5;
const pc=(n:number)=>(n%12+12)%12;
function sameTieVoice(a:Note,b:Note){
 return a.pitch===b.pitch&&(a.xmlStaff??1)===(b.xmlStaff??1)&&(a.xmlVoice??'')===(b.xmlVoice??'')&&a.stringMidi===b.stringMidi;
}
export function reviewTargetNoteIndices(notes:readonly Note[],issue:Diagnostic):number[]{
 const indices=new Set([...(issue.noteIndices??[]),...(issue.voicing?.indices??[]),...(issue.noteIndex===undefined?[]:[issue.noteIndex])].filter(i=>!!notes[i]));
 for(const i of indices){
  const n=notes[i];
  for(let j=0;j<notes.length;j++){
   const other=notes[j];if(j===i||!sameTieVoice(n,other))continue;
   if(n.xmlTieContinuation&&near(other.start+other.duration,n.start)||other.xmlTieContinuation&&near(n.start+n.duration,other.start))indices.add(j);
  }
 }
 return [...indices].sort((a,b)=>a-b);
}
function reviewHarmony(symbol:string){
 // An unknown quality must not be interpreted as a major triad or retuned.
 const parsed=/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(symbol);
 if(!parsed||! /^(?:m|min|-|dim|dim7|°|°7|o7|m7b5|ø|aug|\+|6|m6|7|maj7|M7|ma7|Δ|m7|9|maj9|m9|7b9|7#9|sus2|sus4|sus|11|13)?$/.test(parsed[2]))return;
 const [h]=guitarHarmonies(parsed[2]==='o7'?symbol.replace('o7','dim7'):symbol,4),root=pc(parsePitch(parsed[1]+'4')!);
 const tones=new Set(h.pitchClasses);
 if(parsed[2]==='m6')tones.add(pc(root+9));
 if(h.bass!==undefined)tones.add(h.bass);
 return {root,tones};
}
function retuneCandidate(p:Project,score:Score,roster:Instrument[],inst:Instrument,bar:number,i:number,chord:string,h:NonNullable<ReturnType<typeof reviewHarmony>>){
 const part=score[inst]??[],n=part[i],family=instrumentFamily(inst);
 if(p.adaptiveTranspose?.enabled||family==='Piano'||family==='Guitar'||
    n.gesture||n.stringGlissando||n.pianoGlissando||n.slideTo!==undefined||n.approachSlideFrom!==undefined||
    n.pianoPedalBeats||n.bowedTremolo||n.stringMidi!==undefined||n.finger||n.handPosition||
    n.bandoneonButtonId||n.bellowsDirection||n.xmlTieContinuation||
    part.some(other=>other.xmlTieContinuation&&sameTieVoice(other,n)&&near(other.start,n.start+n.duration)))return;
 const end=n.start+n.duration;
 if(end>(bar+1)*p.beats+1e-7)return;
 const local=n.start-bar*p.beats;
 if(guitarHarmonies(p.bars[bar].chord,p.beats).some(c=>c.beat>local+1e-7&&bar*p.beats+c.beat<end-1e-7&&c.symbol!==chord))return;
 const overlap=(other:Note)=>other.start<end-1e-7&&other.start+noteSoundingDuration(other)>n.start+1e-7;
 if(part.some((other,j)=>j!==i&&overlap(other)))return;
 // A nearby step out of or into this note may be a deliberate chromatic line.
 if(part.some((other,j)=>j!==i&&Math.abs(other.pitch-n.pitch)===1&&
   (near(other.start+other.duration,n.start)||near(other.start,end))))return;
 const evidence=new Set<number>();
 for(const otherPart of roster)if(otherPart!==inst){
  for(const other of score[otherPart]??[])if(other.source!=='generated'&&other.start<=n.start+1e-7&&other.start+noteSoundingDuration(other)>=n.start+Math.min(.5,n.duration/2))
   evidence.add(pc(other.pitch));
 }
 if(!evidence.has(h.root)||evidence.has(pc(n.pitch)))return;
 const transpose=p.transposeSemitones??0,hand=(n.staffOverride??n.xmlStaff)===1?'right':(n.staffOverride??n.xmlStaff)===2?'left':undefined;
 const candidates=[n.pitch-1,n.pitch+1].filter(pitch=>h.tones.has(pc(pitch))&&evidence.has(pc(pitch))&&
   writtenInstrumentPitchPlayable(inst,pitch,p)&&instrumentPitchPlayable(inst,pitch+transpose,p)&&
   (family!=='Bandoneon'||!hand||isBandoneonPitchPlayable(pitch+transpose,bandoneonProfileForPart(p,inst),hand)));
 return candidates.length===1?candidates[0]:undefined;
}
/** Read-only analysis. Balance is a score proxy, not measured acoustic loudness. */
export function diagnoseArrangement(p:Project,score:Score,scope:ReviewScope={}):Diagnostic[]{
 const issues:Diagnostic[]=[],phrases=phraseMeasureMap(p),roster=projectInstruments(p),dismissed=new Set(dismissedReviewIds(p));
 const from=Math.max(0,scope.from??0),to=Math.min(p.bars.length-1,scope.to??p.bars.length-1);
 const add=(instrument:Instrument,measure:number,category:DiagnosticCategory,severity:Diagnostic['severity'],message:string,noteIndex?:number,patch?:Diagnostic['patch'],detail:Pick<Diagnostic,'certainty'|'reason'|'noteIndices'>={})=>{
  if(measure<from||measure>to||scope.instrument&&scope.instrument!==instrument)return;
  const note=noteIndex===undefined?undefined:score[instrument]?.[noteIndex];
  const id=JSON.stringify([instrument,measure,category,message,note?[note.editId??null,note.pitch,note.start,note.duration,note.velocity??80,note.gate??null,note.articulation??null]:null]);
  if(!scope.showDismissed&&dismissed.has(id))return;
  const certainty=detail.certainty??(category==='pitch'?'constraint':category==='dynamics'||category==='playability'?'likely':'judgment');
  const reason=detail.reason??(category==='pitch'?'Compared with the configured instrument or layout, not the player’s full range.':category==='dynamics'?'An outlier compared with neighboring notes; it may be intentional.':category==='balance'?'Based on score energy, not measured loudness.':category==='style'?'Compared with a style template; the written rhythm or phrasing may be intentional.':'Depends on the layout, playing technique or model assumptions.');
  issues.push({id,instrument,measure,category,severity,message,noteIndex,patch,...detail,certainty,reason});
 };
 const soundingScore=adaptTransposedScore(score,p),transpose=p.transposeSemitones??0;
 const soundingPitch=(inst:Instrument,i:number,n:Note)=>(soundingScore[inst]?.[i]?.pitch??n.pitch)+transpose;
 const byMeasure=new Map<string,{n:Note;i:number}[]>();
 const harmonies=new Map<string,ReturnType<typeof reviewHarmony>>();
 const parsedHarmony=(symbol:string)=>{
  if(!harmonies.has(symbol))harmonies.set(symbol,reviewHarmony(symbol));
  return harmonies.get(symbol);
 };
 for(const inst of roster){
  const notes=score[inst]??[];
  if(instrumentFamily(inst)==='Piano')for(const issue of assessPianoPlayability(notes,p,inst,'human')){
   const beat=issue.measure*p.beats+issue.beat,staff=issue.hand==='left'?2:1;
   const noteIndices=notes.flatMap((note,i)=>partStaffForNote(note,inst,p.pianoSplitPitch??60)===staff&&
    note.start<=beat+1e-7&&note.start+note.duration>beat+1e-7?[i]:[]);
   add(inst,issue.measure,'playability','warning',issue.message+' · beat '+(Math.round((issue.beat+1)*100)/100),undefined,undefined,{noteIndices});
  }
  if(instrumentFamily(inst)==='Guitar'&&(!scope.instrument||scope.instrument===inst)){
   const plan=planGuitarPassage(soundingScore[inst]??notes,{
    transpose,difficulty:p.instrumentSettings?.[inst]?.difficulty??p.difficulty??'advanced',bpm:p.bpm
   });
   for(const problem of plan.diagnostics){
    const measure=Math.floor((problem.beat+1e-7)/p.beats);
    const timing=Math.round((problem.beat-measure*p.beats+1)*100)/100;
    add(inst,measure,'playability',problem.code==='out-of-range'?'error':'warning',
     'Guitar · beat '+timing+': '+problem.message,problem.noteIndex);
   }
  }
  if(instrumentFamily(inst)==='Bandoneon'){
   const model=bandoneonProfileForPart(p,inst),layout=model;
   const sounding=soundingScore[inst]??[];
   const plan=bandoneonPlaybackPlan(p,inst,tiedPlaybackNotes(sounding));
   const conflictMeasures=new Set<number>();
   for(const frame of plan.decisions)if(frame.direction===null){
    for(let bar=Math.floor((frame.start+1e-7)/p.beats);bar<=Math.floor((frame.end-1e-7)/p.beats);bar++)conflictMeasures.add(bar);
   }
   const capacityMeasures=new Set<number>();
   for(const frame of plan.decisions)if(frame.capacityExceeded)capacityMeasures.add(Math.floor(frame.start/p.beats));
   for(const bar of capacityMeasures)add(inst,bar,'playability','warning','Estimated bellows capacity exceeded; consider reversal or air recovery (heuristic)');
   for(const bar of new Set(plan.decisions.filter(f=>f.rearticulated?.length).map(f=>Math.floor(f.start/p.beats))))add(inst,bar,'playability','suggestion','Bellows reversal needs a brief release and reattack of continuing notes');
   for(const bar of conflictMeasures)add(inst,bar,'playability','warning','Physical bandoneon: no playable common direction and button assignment found');
   // Current layouts combine both bellows directions. Check explicit hand
   // availability only; do not claim a simultaneous direction/fingering solution.
   sounding.forEach((n,i)=>{
    const staff=n.staffOverride??n.xmlStaff;
    const hand=staff===1?'right':staff===2?'left':undefined;
    const pitch=n.pitch+transpose;
    if(hand&&!isBandoneonPitchPlayable(pitch,model,hand)&&isBandoneonPitchPlayable(pitch,model))
     add(inst,Math.floor((n.start+1e-7)/p.beats),'playability','warning',layout.label+': pitch unavailable on assigned '+hand+' hand (both bellows directions combined)',i,undefined,{certainty:'constraint',reason:'The configured layout has no button for this pitch on the assigned hand.'});
   });
  }
  notes.forEach((n,i)=>{
   const bar=Math.floor((n.start+1e-7)/p.beats);if(!p.bars[bar])return;
   const key=inst+':'+bar,list=byMeasure.get(key)??[];list.push({n,i});byMeasure.set(key,list);
   const pitch=soundingPitch(inst,i,n);
   const harmonic=instrumentFamily(inst)==='Guitar'&&n.guitarTechnique==='natural-harmonic'&&n.stringMidi!==undefined&&n.guitarFret!==undefined&&
    guitarNaturalHarmonicPosition(pitch,n.stringMidi,n.guitarFret);
   if(!harmonic&&!instrumentPitchPlayable(inst,pitch,p))add(inst,bar,'pitch','error','Pitch outside configured sounding instrument range',i);
  });
 }
 for(let bar=from;bar<=to;bar++){
  const measure=p.bars[bar];if(!measure)continue;
  const phrase=phrases[bar],styleId=styleForMeasure(p,measure.section,phrase?phraseStyleKey(phrase):undefined);
  const style=orchestraStyle(styleId),strength=styleStrength(p);
  const energy:{inst:Instrument;role:string;value:number}[]=[];
  for(const inst of roster){
   const entries=byMeasure.get(inst+':'+bar)??[],role=effectiveRole(p,inst,bar,phrase);
   if(!entries.length)continue;
   const velocities=entries.map(({n})=>n.velocity??80),center=median(velocities);
   let proxy=0;
   for(const {n,i} of entries){
    const local=n.start-bar*p.beats,v=n.velocity??80;
    const chord=chordAt(measure.chord,p.beats,local);
    const harmony=n.duration>=1.5&&(role==='chords'||role==='bass')&&chord?parsedHarmony(chord):undefined;
    if(harmony&&!harmony.tones.has(pc(n.pitch))){
     const correction=scope.includeStructural?retuneCandidate(p,score,roster,inst,bar,i,chord,harmony):undefined;
     add(inst,bar,'harmony','suggestion','Sustained accompaniment note outside the current chord; review resolution',i,
      correction===undefined?undefined:{pitch:correction},{certainty:correction===undefined?'judgment':'likely',
       reason:correction===undefined?'The chord may be inferred; a suspension, chromatic line or deliberate dissonance can be valid.':
        'One neighboring chord tone is supported by other written parts. Audition it; it may still be intentional.'});
    }
    const previous=entries.filter(x=>x.n.start<n.start&&n.start-x.n.start<=1.5).sort((a,b)=>b.n.start-a.n.start)[0];
    const following=entries.filter(x=>x.n.start>n.start&&x.n.start-n.start<=1.5).sort((a,b)=>a.n.start-b.n.start)[0];
    if(entries.length>=4&&Math.abs(v-center)>=30&&previous&&following&&Math.abs((previous.n.velocity??80)-(following.n.velocity??80))<=15&&!n.accent&&!n.subito&&!n.swellTo&&!p.measureDynamics?.[inst+':'+bar])
     add(inst,bar,'dynamics','warning','Isolated velocity deviation from measure median',i,{velocity:clamp(center)});
    const family=instrumentFamily(inst);
    const styleApplicable=(family==='Piano'&&!p.pianoFigures?.[measure.section])||(family==='Contrabass'&&bassTechniqueFor(p,bar,inst,phrase)==='traditional')||family==='Bandoneon';
    if(styleApplicable&&scope.includeStyle!==false&&strength>0&&p.beats===4&&isOrchestraStyle(styleId)&&styleId!=='traditional'&&(role==='chords'||role==='bass')&&!n.gesture&&!n.stringGlissando&&!n.pianoGlissando&&!n.bowedTremolo&&!n.swellTo&&!n.subito&&!p.articulation?.overrides?.[inst+':'+bar]&&!phrase?.parts[inst]?.articulation){
     const bass=role==='bass'||instrumentFamily(inst)==='Piano'&&partStaffForNote(n,inst,p.pianoSplitPitch??60)===2;
     const slots=orchestraPulses(styleId,p.beats,bass?'bass':'chords');
     const slot=slots.find(s=>Math.abs(s.beat-local)<.126);
     if(!slot){
      const nearest=[...slots].sort((a,b)=>Math.abs(a.beat-local)-Math.abs(b.beat-local))[0];
      const start=bar*p.beats+nearest.beat;
      const safe=scope.includeStructural&&chordAt(measure.chord,p.beats,nearest.beat)===chord&&Math.abs(start-n.start)<=.5&&start+n.duration<=(bar+1)*p.beats+1e-7&&!n.xmlTieContinuation&&!n.rhythmSource&&!n.slideTo&&!n.approachSlideFrom&&!n.pianoPedalBeats&&entries.every(x=>x.i===i||x.n.start===n.start||x.n.start>=start+n.duration||x.n.start+x.n.duration<=start)&&entries.filter(x=>x.n.start===n.start).length===1;
      add(inst,bar,'style','suggestion','Attack differs from typical style pulse; review rhythm',i,safe?{start}:undefined);
     }
     else {
      const expected=slot.accent?style.accentVelocity:style.plainVelocity;
      const velocity=clamp(v+(expected-v)*strength),gate=(n.gate??.9)+(style.gate-(n.gate??.9))*strength;
      if(Math.abs(velocity-v)>=12||Math.abs(gate-(n.gate??.9))>=.2)
       add(inst,bar,'style','suggestion','Expression differs from selected style heuristic',i,{velocity,gate,accent:slot.accent});
     }
    }
    const sounding=measureDynamicVelocity(p,inst,n.start,noteSoundingVelocity(n))*melodyDuckingFactor(p,inst,n.start);
    proxy+=Math.pow(sounding/127,2)*Math.min(p.beats,Math.max(0,(Number.isFinite(n.gate)&&n.gate!>0&&n.gate!<=1||n.gate===undefined?noteSoundingDuration(n):n.duration)));
   }
   if(scope.includeStructural&&instrumentFamily(inst)==='Piano'&&role==='chords'){
    const split=p.pianoSplitPitch??60,[lo,hi]=writtenInstrumentRange(inst,p),groups=new Map<number,typeof entries>();
    for(const entry of entries)if(partStaffForNote(entry.n,inst,split)===1){
     const key=entry.n.start;groups.set(key,[...(groups.get(key)??[]),entry]);
    }
    for(const [onset,group] of groups){
     if(group.length<2||group.length>3||group.some(({n})=>n.gesture||n.pianoGlissando||n.slideTo!==undefined||n.approachSlideFrom!==undefined||n.xmlTieContinuation||n.pianoPedalBeats))continue;
     const ordered=[...group].sort((a,b)=>a.n.pitch-b.n.pitch),original=ordered.map(x=>x.n.pitch);
     if(new Set(original.map(n=>n%12)).size!==original.length||original.at(-1)!-original[0]<=14)continue;
     const target=original.reduce((a,b)=>a+b,0)/original.length;
     const pitches=choosePlayablePianoVoicing(original,target,p.instrumentSettings?.[inst]?.difficulty??p.difficulty??'advanced',Math.max(split,lo),hi,undefined,onset,p.bpm);
     if(pitches.length!==original.length||pitches.some(pitch=>!original.some(n=>n%12===pitch%12))||pitches.some(pitch=>!instrumentPitchPlayable(inst,pitch+(p.transposeSemitones??0),p)))continue;
     const candidate=(score[inst]??[]).map((n,i)=>{const index=ordered.findIndex(x=>x.i===i);return index<0?n:{...n,pitch:pitches[index]};});
     if(assessPianoPlayability(candidate,p,inst,'human').some(issue=>issue.measure===bar&&Math.abs(issue.beat-(onset-bar*p.beats))<1e-6))continue;
     const count=issues.length;
     add(inst,bar,'playability','suggestion','Compact piano chord voicing retaining all pitch classes',ordered[0].i);
     if(issues.length>count)issues[issues.length-1].voicing={indices:ordered.map(x=>x.i),pitches};
    }
   }
   energy.push({inst,role,value:proxy/p.beats});
   if(!['Piano','Bandoneon','Guitar'].includes(instrumentFamily(inst))){
    const sorted=[...entries].sort((a,b)=>a.n.start-b.n.start);
    for(let i=1;i<sorted.length;i++)if(sorted[i].n.start<sorted[i-1].n.start+sorted[i-1].n.duration-.125&&sorted[i].n.pitch!==sorted[i-1].n.pitch&&instrumentFamily(inst)!=='Violin')
     add(inst,bar,'playability','warning','Overlapping distinct notes on normally monophonic instrument',sorted[i].i);
   }
  }
  const lead=energy.filter(e=>e.role==='melody').reduce((n,e)=>n+e.value,0);
  if(lead>0)for(const e of energy)if(e.role!=='melody'&&e.value>lead*1.8)
   add(e.inst,bar,'balance','suggestion','Accompaniment score-energy proxy exceeds melody; audition balance');
 }
 return issues;
}
/** Context for a finding without changing its stable dismissal ID. */
export function arrangementFindingContext(p:Project,score:Score,issue:Diagnostic,soundingScore:Score){
 const note=issue.noteIndex===undefined?undefined:score[issue.instrument]?.[issue.noteIndex];
 if(!note)return '';
 const sounding=issue.noteIndex===undefined?note:soundingScore[issue.instrument]?.[issue.noteIndex]??note;
 const transpose=p.transposeSemitones??0;
 const beat=note.start-issue.measure*p.beats;
 const timing='Beat '+Number((beat+1).toFixed(3));
 if(issue.category==='pitch'){
  const [lo,hi]=instrumentRange(issue.instrument,p);
  return timing+' · sounding '+midiName(sounding.pitch+transpose)+' · configured range '+midiName(lo)+'–'+midiName(hi);
 }
 const chord=issue.category==='harmony'?chordAt(p.bars[issue.measure]?.chord??'',p.beats,beat):'';
 return timing+' · '+midiName(note.pitch)+(chord?' · chord '+chord:'');
}

export function arrangementReviewReport(p:Project,score:Score,findings:readonly Diagnostic[],filterSummary:string){
 const soundingScore=adaptTransposedScore(score,p);
 const counts=new Map<string,number>();
 for(const issue of findings)counts.set(issue.category,(counts.get(issue.category)??0)+1);
 return [
  'Arrangement review: '+p.title.replace(/\s+/g,' ').trim(),
  filterSummary,
  findings.length+' findings'+(counts.size?' · '+[...counts].map(([category,count])=>category+': '+count).join(', '):''),
  'Findings are diagnostic hints. Style and balance are estimates, not measured audio or proof of a musical error.',
  '',
  ...findings.map(issue=>{
   const note=arrangementFindingContext(p,score,issue,soundingScore);
   const patch=issue.patch?' · Proposed: '+Object.entries(issue.patch).map(([key,value])=>key+': '+(typeof value==='number'?Number(value.toFixed(3)):value)).join(', '):'';
   const voicing=issue.voicing?' · Proposed pitches (MIDI): '+issue.voicing.pitches.join(', '):'';
   const certainty=issue.certainty?' · '+REVIEW_CERTAINTY_LABELS[issue.certainty]+(issue.reason?' ('+issue.reason+')':''):'';
   return 'M'+(issue.measure+1)+' · '+issue.instrument+' · '+issue.category+' · '+issue.severity+' · '+issue.message+(note?' · '+note:'')+certainty+patch+voicing;
  }),
  ''
 ].join('\n');
}

/** Use the same protection rule in the dialog and at the mutation boundary. */
export function canRefineArrangementFinding(p:Project,score:Score,issue:Diagnostic,allowProtected=false):boolean{
 if((!issue.patch&&!issue.voicing)||issue.noteIndex===undefined||dismissedReviewIds(p).includes(issue.id))return false;
 const indices=new Set([issue.noteIndex,...(issue.voicing?.indices??[])]);
 return [...indices].every(i=>{
  const n=score[issue.instrument]?.[i];
  if(!n||!p.bars[issue.measure]||Math.floor((n.start+1e-7)/p.beats)!==issue.measure)return false;
  const starts=[n.start,...(i===issue.noteIndex&&issue.patch?.start!==undefined?[issue.patch.start]:[])];
  const pedalStart=n.start+(n.pianoPedalOffset??0);
  if(n.pianoPedalBeats)starts.push(pedalStart);
  const from=Math.floor((Math.min(...starts)+1e-7)/p.beats);
  const end=Math.max(...starts.map(start=>start+Math.max(n.duration,n.stringGlissando?.beats??0,n.pianoGlissando?.beats??0)),pedalStart+(n.pianoPedalBeats??0));
  const through=Math.min(p.bars.length-1,Math.floor((end-1e-8)/p.beats));
  if(!allowProtected)for(let bar=from;bar<=through;bar++)if(p.protectedBars[issue.instrument+':'+bar])return false;
  return true;
 });
}

/** Apply only explicitly selected patches; positions are from the analyzed source,
 * not from the sorted score returned after the first measure edit. */
export function refineArrangement(p:Project,score:Score,findings:readonly Diagnostic[],allowProtected=false,changes?:MusicalEditChanges):Project{
 let next=p,current=score;
 const groups=new Map<string,Diagnostic[]>();
 for(const issue of findings){
  if(!canRefineArrangementFinding(p,score,issue,allowProtected))continue;
  const key=issue.instrument+':'+issue.measure;
  const list=groups.get(key)??[];list.push(issue);groups.set(key,list);
 }
 for(const list of groups.values()){
  const {instrument,measure}=list[0],source=score[instrument]??[];
  const patches=new Map<number,NonNullable<Diagnostic['patch']>>();
  const addPatch=(i:number,patch:NonNullable<Diagnostic['patch']>)=>{
   const previous=patches.get(i);
   if(previous&&(['pitch','start'] as const).some(key=>previous[key]!==undefined&&patch[key]!==undefined&&previous[key]!==patch[key]))
    throw Error('Selected structural fixes conflict. Select one fix for this note and try again.');
   patches.set(i,{...previous,...patch});
  };
  for(const issue of list){
   if(issue.patch)addPatch(issue.noteIndex!,issue.patch);
   if(issue.voicing)issue.voicing.indices.forEach((index,j)=>addPatch(index,{pitch:issue.voicing!.pitches[j]}));
  }
  const unchanged=new Set<Note>();
  const notes=source.flatMap((n,i)=>{
   if(Math.floor((n.start+1e-7)/p.beats)!==measure)return [];
   const patch=patches.get(i);if(!patch){unchanged.add(n);return [n];}
   const edited={...n,...patch};if(patch.start!==undefined)delete edited.rhythmSource;return [edited];
  });
  // Individual suggestions may be safe in isolation but collide in a batch.
  const original=source.filter(n=>Math.floor((n.start+1e-7)/p.beats)===measure);
  if(notes.some((n,i)=>!unchanged.has(n)&&(n.start!==original[i].start||n.pitch!==original[i].pitch)&&notes.some((other,j)=>i!==j&&other.pitch===n.pitch&&Math.abs(other.start-n.start)<1e-7)))
   throw Error('Selected fixes would create a duplicate attack. Apply fewer fixes and rescan.');
  next=replaceInstrumentMeasure(next,current,instrument,measure,notes,unchanged);
  current=next.generatedScore!;
  if(changes){
   const after=(current[instrument]??[]).filter(n=>Math.floor((n.start+1e-7)/p.beats)===measure);
   notes.map((n,i)=>({n,before:original[i]})).sort((a,b)=>a.n.start-b.n.start||a.n.pitch-b.n.pitch)
    .forEach(({n,before},i)=>{if(!unchanged.has(n)&&after[i])changes.modified.push({before,after:after[i]});});
  }
 }
 return next;
}

/** Stage exactly one checked finding in the existing musical-edit transaction. */
export function previewArrangementFinding(p:Project,score:Score,issue:Diagnostic):MusicalEditResult|undefined{
 const changes:MusicalEditChanges={added:[],modified:[],deleted:[]};
 const after=refineArrangement(p,score,[issue],true,changes);
 if(after===p||!changes.modified.length)return;
 const resultScore=after.generatedScore!;
 const keys=editPartNoteKeys(resultScore[issue.instrument]??[]);
 return {project:after,score:resultScore,keys:changes.modified.flatMap(({after})=>keys.has(after)?[keys.get(after)!]:[]),
  count:changes.modified.length,affectedMeasures:[issue.measure],
  description:issue.category==='harmony'&&issue.patch?.pitch!==undefined?'Retune to '+midiName(issue.patch.pitch):'Arrangement review · '+issue.category,
  warnings:issue.reason?[issue.reason]:[],changes,
  ...(!canRefineArrangementFinding(p,score,issue)?{protectedShiftMeasures:[issue.measure]}:{})};
}
