/** CSS pixels per second of vertical bow travel, independent of direction.
 * A quiet floor keeps a held note available for finger gestures. */
export const BOW_REST_GAIN=.64;
export function bowStrokeGain(speed:number){
 const velocity=Number.isFinite(speed)?Math.abs(speed):0;
 return BOW_REST_GAIN+.65*(1-Math.exp(-velocity/215));
}
