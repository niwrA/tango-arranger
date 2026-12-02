import {bellowsPressureText,type BellowsPressureCurve} from './bellowsPressureCurve';
import {bowStrokePressure} from './bowStrokeInput';

const shapes={
 cry:[[0,.08],[.18,.12],[.67,1],[.81,.78],[1,.15]],
 swell:[[0,.08],[.2,.18],[.77,.84],[1,1]],
 fade:[[0,1],[.23,.9],[.75,.28],[1,.08]],
 even:[[0,1],[1,1]]
} as const;
export type BowedVolumeShape=keyof typeof shapes;
export type BowedNoteVolume={shape:BowedVolumeShape;speed:number;pressure:number};
export const BOWED_VOLUME_DEFAULT:BowedNoteVolume={shape:'cry',speed:85,pressure:55};
export const BOWED_VOLUME_SHAPES=[
 {value:'cry',label:'Cry · late swell and release'},
 {value:'swell',label:'Swell'},
 {value:'fade',label:'Fade'},
 {value:'even',label:'Even'}
] as const;
export function isBowedNoteVolume(value:unknown):value is BowedNoteVolume{
 if(!value||typeof value!=='object')return false;
 const {shape,speed,pressure}=value as Partial<BowedNoteVolume>;
 const percent=(x:unknown)=>typeof x==='number'&&Number.isInteger(x)&&x>=0&&x<=100;
 return typeof shape==='string'&&Object.hasOwn(shapes,shape)&&percent(speed)&&percent(pressure);
}
/** The speed profile drives the swell. Pressure sets the soft and loud limits
 * independently, using the same response as the live bow surface. */
export function bowedNoteVolumeCurve(settings:BowedNoteVolume):BellowsPressureCurve{
 return shapes[settings.shape].map(([at,level])=>({at,pressure:bowStrokePressure(.35+1.15*(settings.pressure/100),level*settings.speed/100)}));
}
/** Remember the authored controls only while they still describe the stored
 * curve. Split notes, recorded curves and manual edits can change that curve. */
export function matchingBowedNoteVolume(settings:unknown,curve:unknown):BowedNoteVolume|undefined{
 if(isBowedNoteVolume(settings)&&bellowsPressureText(curve)===bellowsPressureText(bowedNoteVolumeCurve(settings)))return settings;
}
