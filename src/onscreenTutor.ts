import type {BandoneonButton,BellowsDirection} from './bandoneonLayout';

export type TutorLocation={hand?:'left'|'right';stringMidi?:number;harmonic?:true;buttonId?:string;direction?:BellowsDirection};
export type TutorTarget={pitch:number;hand?:TutorLocation['hand'];stringMidi?:number;buttonId?:string;direction?:BellowsDirection};
export type TutorMatch='correct'|'pitch'|'direction'|'hand'|'string'|'button';

export function tutorBandoneonPress(button:BandoneonButton,direction:BellowsDirection){
 return {pitch:button[direction],location:{hand:button.hand,buttonId:button.id,direction}};
}
/** Input surfaces use concert pitch. Physical tests add only authored or
 * currently practised constraints, so alternate unpinned fingerings are valid. */
export function matchTutorPress(pitch:number,location:TutorLocation|undefined,target:TutorTarget):TutorMatch{
 if(target.direction&&location?.direction!==target.direction)return 'direction';
 if(pitch!==target.pitch)return 'pitch';
 if(target.hand&&location?.hand!==target.hand)return 'hand';
 if(target.stringMidi!==undefined&&location?.stringMidi!==target.stringMidi)return 'string';
 if(target.buttonId&&location?.buttonId!==target.buttonId)return 'button';
 return 'correct';
}
