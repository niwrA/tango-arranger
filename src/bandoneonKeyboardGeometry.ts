import type {BandoneonButton,PhysicalBandoneonLayout} from './bandoneonLayout';

export type KeyboardQuarterTurn=0|90|180|270;
export type BandoneonKeyboardView=Readonly<{left:KeyboardQuarterTurn;right:KeyboardQuarterTurn}>;
export const CHART_KEYBOARD_VIEW:BandoneonKeyboardView=Object.freeze({left:0,right:0});

function quarterTurn(value:unknown):KeyboardQuarterTurn{
 return value===90||value===180||value===270?value:0;
}
export function normalizeBandoneonKeyboardView(value:unknown):BandoneonKeyboardView{
 const view=value&&typeof value==='object'?value as {left?:unknown;right?:unknown}:{};
 return {left:quarterTurn(view.left),right:quarterTurn(view.right)};
}

/** A display-only rotation in screen coordinates; don't rotate the ink,
 * reorder IDs, change either pitch, or overwrite the saved chart positions. */
export function bandoneonDisplayButton(button:BandoneonButton,view:BandoneonKeyboardView=CHART_KEYBOARD_VIEW):BandoneonButton{
 const {x,y}=button;
 switch(view[button.hand]){
  case 90:return {...button,x:0-y,y:x};
  case 180:return {...button,x:0-x,y:0-y};
  case 270:return {...button,x:y,y:0-x};
  default:return button;
 }
}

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
export function bandoneonKeyboardBanks(layout:PhysicalBandoneonLayout|undefined,view:BandoneonKeyboardView=CHART_KEYBOARD_VIEW){
 const hands=(['left','right'] as const).map(hand=>{
  const buttons=layout?.buttons.filter(button=>button.hand===hand).map(button=>bandoneonDisplayButton(button,view))??[];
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
