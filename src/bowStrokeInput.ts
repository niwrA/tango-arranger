/** Normalize vertical bow speed in CSS pixels per second. A gradual upper
 * slope leaves room for faster strokes instead of flattening them early. */
export const BOW_REST_GAIN=0;
export const BOW_START_GAIN=.62;
export function bowStrokeGain(speed:number){
 const velocity=Number.isFinite(speed)?Math.abs(speed):0;
 return velocity/(velocity+220);
}
/** Keep a useful volume span at every pressure. Multiplying pressure by
 * speed and clipping to the voice limits flattens strokes at either end. */
export function bowStrokePressure(pressure:number,stroke:number){
 const force=Math.max(0,Math.min(1,(pressure-.35)/1.15));
 const soft=.25+.16*force,loud=.96+.54*force;
 return soft+(loud-soft)*Math.max(0,Math.min(1,stroke));
}
