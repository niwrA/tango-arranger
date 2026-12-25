// Format-specific native MuseScore serialization only. The musical plan is
// supplied by Smart Musician Studio's independent shared notation package.
import type {RhythmPiece} from '../packages/notation-engine/src/index';
export function nativeDurationXml(piece:RhythmPiece){
 return (piece.dots?`<dots>${piece.dots}</dots>`:'')+`<durationType>${piece.type}</durationType>`;
}
export function nativeTupletStart(piece:RhythmPiece){
 return piece.tupletStart?`<Tuplet><normalNotes>2</normalNotes><actualNotes>3</actualNotes><baseNote>${piece.tupletStart}</baseNote></Tuplet>`:'';
}
