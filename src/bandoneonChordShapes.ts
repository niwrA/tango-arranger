import {midiName,parsePitch,sectionKey,type Project} from './music';
import {pitchClass,resolveSmartHarmony,type SmartHarmony} from './smartHarmony';
import type {BandoneonButton,BellowsDirection,PhysicalBandoneonLayout} from './bandoneonLayout';
export type BandoneonChordShape={bass?:BandoneonButton;reeds:BandoneonButton[];complete:boolean;reduced?:boolean;highlight:string[]};
export function bandoneonChordPalette(p:Project,bar:number){
 const first=p.bars[bar],key=first?sectionKey(p,first.section):'C',shift=p.transposeSemitones??0;
 const map=new Map<string,SmartHarmony>();
 const add=(c?:SmartHarmony)=>{if(c&&!map.has(c.symbol))map.set(c.symbol,c);};
 for(const i of [bar,bar+1,bar-1,bar+2,bar-2]){
  const row=p.bars[i];if(!row)continue;
  for(let beat=0;beat<p.beats;beat++)add(resolveSmartHarmony(row.chord,p.beats,beat,sectionKey(p,row.section),shift));
 }
 const minor=key.endsWith('m'),root=parsePitch(key.replace(/m$/,'')+'4')??60;
 for(const [interval,quality] of [[0,minor?'m':''],[5,minor?'m':''],[7,'7'],[minor?3:9,minor?'':'m']] as const){
  const symbol=midiName(60+pitchClass(root+interval)).replace(/\d+$/,'')+quality;
  add(resolveSmartHarmony(symbol,p.beats,0,key,shift));
 }
 return [...map.values()].slice(0,8);
}

/** Suggest only real buttons in the current direction. For a shortcut to a
 * playable shortcut, a slash bass must lie below every reed and the right hand
 * must fit a small cluster. The geometry is conservative, not a fingering guarantee. */
export function bandoneonChordShapes(layout:PhysicalBandoneonLayout,direction:BellowsDirection,chord:SmartHarmony):BandoneonChordShape[]{
 const pcs=chord.pitchClasses,bassPc=chord.bass??pcs[0];
 const [root,quality,fifth,seventhOrSixth,...extensions]=pcs;
 // Bass may cover a defining chord tone. Choose colour and quality before
 // a plain fifth or root doubling when only three reeds are available.
 const priority=[quality,seventhOrSixth,...extensions,...(pitchClass(fifth-root)!==7?[fifth]:[]),root,fifth];
 const targets=pcs.length<4?[...pcs]:[...new Set(priority.filter(pc=>pc!==undefined&&pc!==bassPc))].slice(0,3);
 const reduced=pcs.some(pc=>pc!==bassPc&&!targets.includes(pc));
 const pitches=(b:BandoneonButton)=>b[direction];
 const rank=(buttons:BandoneonButton[],center:number)=>[...buttons].sort((a,b)=>Math.abs(pitches(a)-center)-Math.abs(pitches(b)-center)||a.id.localeCompare(b.id));
 const basses=rank(layout.buttons.filter(b=>b.hand==='left'&&pitchClass(pitches(b))===bassPc),48).slice(0,5);
 const right=layout.buttons.filter(b=>b.hand==='right');
 const options=targets.map(pc=>rank(right.filter(b=>pitchClass(pitches(b))===pc),66).slice(0,10));
 // Collapse physically equivalent pitches as we search, prune unreachable
 // partial shapes early, and keep enough alternatives for the seven pads.
 const candidates=new Map<string,{bass:BandoneonButton;reeds:BandoneonButton[];cost:number}>();
 for(const bass of basses){
  function find(reeds:BandoneonButton[],depth:number,x0:number,x1:number,y0:number,y1:number){
   if(depth===options.length){
    const cost=x1-x0+y1-y0+reeds.reduce((sum,b)=>sum+Math.abs(pitches(b)-66)*.1,0)+Math.abs(pitches(bass)-48)*.12;
    const key=[pitches(bass),...reeds.map(pitches).sort((a,b)=>a-b)].join(',');
    const prior=candidates.get(key);
    if(!prior||prior.cost>cost)candidates.set(key,{bass,reeds,cost});
    return;
   }
   for(const b of options[depth]){
    if(pitches(b)<=pitches(bass)||reeds.includes(b))continue;
    const loX=Math.min(x0,b.x),hiX=Math.max(x1,b.x),loY=Math.min(y0,b.y),hiY=Math.max(y1,b.y);
    if(hiX-loX<=3&&hiY-loY<=3)find([...reeds,b],depth+1,loX,hiX,loY,hiY);
   }
  }
  if(options.length&&options.every(a=>a.length>0))find([],0,Infinity,-Infinity,Infinity,-Infinity);
 }
 const ranked=[...candidates.values()].sort((a,b)=>a.cost-b.cost).slice(0,40);
 if(ranked.length)return ranked.map(best=>({bass:best.bass,reeds:best.reeds,complete:true,...(reduced?{reduced:true}:{}),highlight:[best.bass.id,...best.reeds.map(b=>b.id)]}));
 return [{bass:basses[0],reeds:[],complete:false,highlight:layout.buttons
  .filter(b=>pcs.includes(pitchClass(pitches(b)))||b.hand==='left'&&pitchClass(pitches(b))===bassPc).map(b=>b.id)}];
}

export function bandoneonChordShape(layout:PhysicalBandoneonLayout,direction:BellowsDirection,chord:SmartHarmony):BandoneonChordShape{
 return bandoneonChordShapes(layout,direction,chord)[0];
}
