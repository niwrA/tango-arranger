/** A physical gesture already sounded on pointerdown. Browsers can also emit
 * a compatibility click with detail 0; its pointer provenance still matters.
 * Keep native keyboard and assistive activation on the click path. */
export function isPlayableKeyActivation(event:Pick<MouseEvent,'detail'>&{
 pointerType?:string;sourceCapabilities?:{firesTouchEvents?:boolean}|null;
}):boolean {
 return event.detail===0&&!event.pointerType&&!event.sourceCapabilities?.firesTouchEvents;
}
