import type {BandoneonButton,PhysicalBandoneonLayout} from './bandoneonLayout';

const pad=.56;
const radius=.52; // Outer edge of a highlighted button plus a little breathing room.
const labelWidth=.64,labelHeight=.39,labelInset=.07;

function bounds(buttons:readonly BandoneonButton[]){
 const xs=buttons.map(button=>button.x),ys=buttons.map(button=>button.y);
 return {
  left:xs.length?Math.min(...xs):0,top:ys.length?Math.min(...ys):0,
  width:xs.length?Math.max(...xs)-Math.min(...xs):0,
  height:ys.length?Math.max(...ys)-Math.min(...ys):0
 };
}

/** Keep both hands at the same scale and retain the chart's physical geometry.
 * Use a free top corner for the hand mark when possible; arbitrary custom
 * charts can fall back to a small reserved margin without covering a reed. */
export function bandoneonKeyboardBanks(layout:PhysicalBandoneonLayout|undefined){
 const hands=(['left','right'] as const).map(hand=>{
  const buttons=layout?.buttons.filter(button=>button.hand===hand)??[];
  return {hand,buttons,...bounds(buttons)};
 });
 const width=Math.max(4,...hands.map(hand=>hand.width+2*pad));
 const height=Math.max(2.5,...hands.map(hand=>hand.height+2*pad));
 const boxes=hands.map(hand=>{
  const x=hand.left-(width-hand.width)/2,y=hand.top-pad;
  const lx=hand.hand==='left'?x+labelInset:x+width-labelInset-labelWidth;
  const ly=y+labelInset;
  const occupied=hand.buttons.some(button=>{
   const dx=Math.max(lx-button.x,0,button.x-lx-labelWidth);
   const dy=Math.max(ly-button.y,0,button.y-ly-labelHeight);
   return Math.hypot(dx,dy)<radius;
  });
  return {...hand,x,y,lx,ly,occupied};
 });
 const reserve=boxes.some(box=>box.occupied)?labelHeight+labelInset:0;
 return boxes.map(box=>({
  hand:box.hand,buttons:box.buttons,aspectRatio:width/(height+reserve),
  labelX:box.hand==='left'?box.lx:box.lx+labelWidth,
  labelY:box.ly-reserve+labelHeight/2,
  viewBox:[box.x,box.y-reserve,width,height+reserve].join(' ')
 }));
}
