/** Canonical six-string identities, low to high (MusicXML strings 6 to 1).
 * The identity does not change when a string is retuned or capoed. */
export const GUITAR_STANDARD_TUNING=Object.freeze([40,45,50,55,59,64] as const);
export const GUITAR_MAX_SETUP_FRET=24;
export const GUITAR_CLASSICAL_MAX_FRET=19;
export type GuitarStringMidi=(typeof GUITAR_STANDARD_TUNING)[number];
export type GuitarFinger='0'|'1'|'2'|'3'|'4';
export type GuitarDifficulty='easy'|'intermediate'|'advanced';
export type GuitarBarre={fret:number;fromString:number;toString:number;finger:'1'};
export type GuitarSetup={
 /** Absolute last instrument fret, before accounting for the capo. */
 maxFret?:number;
 capo?:number;
 /** Six sounding open MIDI pitches in physical bass-to-treble string order. */
 tuning?:readonly number[];
};
export type GuitarPosition={
 stringNumber:number;
 stringMidi:GuitarStringMidi;
 /** Sounding open pitch after retuning and capo. */
 openMidi:number;
 /** Fret relative to the capo (0 means open). */
 fret:number;
 pitch:number;
 finger?:GuitarFinger;
 barre?:GuitarBarre;
 /** Natural harmonic touch, not a stopped pitch at this fret. */
 harmonic?:true;
};
export type GuitarHandLimits={maxSpan:number;fingerStretch:number;allowBarre:boolean};
export function isGuitarInstrument(inst:string){return /^Guitar(?:$| )/.test(inst);}
export function guitarHandLimits(difficulty:GuitarDifficulty='intermediate'):GuitarHandLimits{
 return difficulty==='easy'?{maxSpan:3,fingerStretch:0,allowBarre:true}:
  difficulty==='advanced'?{maxSpan:5,fingerStretch:2,allowBarre:true}:{maxSpan:4,fingerStretch:1,allowBarre:true};
}

export function validGuitarSetup(setup?:GuitarSetup):boolean{
 const max=setup?.maxFret??GUITAR_CLASSICAL_MAX_FRET,capo=setup?.capo??0,tuning=setup?.tuning??GUITAR_STANDARD_TUNING;
 return Number.isInteger(max)&&max>=0&&max<=GUITAR_MAX_SETUP_FRET&&Number.isInteger(capo)&&capo>=0&&capo<=max&&
  tuning.length===6&&Array.from(tuning).every(n=>Number.isInteger(n)&&n>=0&&n+capo<=127);
}
export function guitarStringMidi(stringNumber:number):GuitarStringMidi|undefined{
 return Number.isInteger(stringNumber)&&stringNumber>=1&&stringNumber<=6?GUITAR_STANDARD_TUNING[6-stringNumber]:undefined;
}
function guitarPositionUnchecked(concertPitch:number,index:number,setup?:GuitarSetup):GuitarPosition|undefined{
 const capo=setup?.capo??0,max=(setup?.maxFret??GUITAR_CLASSICAL_MAX_FRET)-capo;
 const openMidi=(setup?.tuning??GUITAR_STANDARD_TUNING)[index]+capo,fret=concertPitch-openMidi;
 if(fret<0||fret>max)return undefined;
 return {stringNumber:6-index,stringMidi:GUITAR_STANDARD_TUNING[index],openMidi,fret,pitch:concertPitch,...(fret===0?{finger:'0' as const}:{})};
}
export function guitarPosition(concertPitch:number,stringMidi:number,setup?:GuitarSetup):GuitarPosition|undefined{
 const index=GUITAR_STANDARD_TUNING.indexOf(stringMidi as GuitarStringMidi);
 return validGuitarSetup(setup)&&Number.isInteger(concertPitch)&&concertPitch>=0&&concertPitch<=127&&index>=0?guitarPositionUnchecked(concertPitch,index,setup):undefined;
}
export function guitarPitchCandidates(concertPitch:number,setup?:GuitarSetup,lockedStringMidi?:number):GuitarPosition[]{
 if(lockedStringMidi!==undefined){const p=guitarPosition(concertPitch,lockedStringMidi,setup);return p?[p]:[];}
 if(!validGuitarSetup(setup)||!Number.isInteger(concertPitch)||concertPitch<0||concertPitch>127)return [];
 return GUITAR_STANDARD_TUNING.flatMap((_,index)=>{const p=guitarPositionUnchecked(concertPitch,index,setup);return p?[p]:[];})
  .sort((a,b)=>a.fret-b.fret||a.stringNumber-b.stringNumber);
}
export function guitarPitchAtFret(stringMidi:number,fret:number,setup?:GuitarSetup):number|undefined{
 const index=GUITAR_STANDARD_TUNING.indexOf(stringMidi as GuitarStringMidi);
 if(!validGuitarSetup(setup)||index<0||!Number.isInteger(fret))return undefined;
 const pitch=(setup?.tuning??GUITAR_STANDARD_TUNING)[index]+(setup?.capo??0)+fret;
 return guitarPosition(pitch,stringMidi,setup)?.pitch;
}

// Common open-string nodes: second (12), third (7/19), fourth (5),
// and fifth (4/9/16) partials, rounded to their equal-tempered MIDI notes.
const HARMONIC_INTERVALS:Readonly<Record<number,number>>=Object.freeze({4:28,5:24,7:19,9:28,12:12,16:28,19:19});
export function guitarNaturalHarmonicPitchAtFret(openMidi:number,touchFret:number):number|undefined{
 const interval=HARMONIC_INTERVALS[touchFret];
 if(!Number.isInteger(openMidi)||openMidi<0||openMidi>127||!Number.isInteger(touchFret)||interval===undefined||openMidi+interval>127)return undefined;
 return openMidi+interval;
}
/** Validate the explicitly authored string, touch fret and sounding pitch.
 * Never substitute a stopped fret or guess a different harmonic node. */
export function guitarNaturalHarmonicPosition(concertPitch:number,stringMidi:number,touchFret:number,setup?:GuitarSetup):GuitarPosition|undefined{
 const openAtTouch=guitarPitchAtFret(stringMidi,touchFret,setup);
 if(openAtTouch===undefined)return undefined;
 const ordinary=guitarPosition(openAtTouch,stringMidi,setup)!;
 if(guitarNaturalHarmonicPitchAtFret(ordinary.openMidi,touchFret)!==concertPitch)return undefined;
 return {...ordinary,pitch:concertPitch,harmonic:true};
}
