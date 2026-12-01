const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader(),m=load('src/music.ts'),b=load('src/bandoneon.ts');
const {bandoneonChordShape,bandoneonChordShapes,bandoneonChordPalette}=load('src/bandoneonChordShapes.ts');
const {smartHarmonyAt}=load('src/smartHarmony.ts');
const p=m.blankProject({sections:1,measuresPerSection:3,beats:4});
p.bars[0].chord='Dm/F,G7';p.transposeSemitones=0;
const h=smartHarmonyAt(p,0,0),layout=b.authoritativeBandoneonLayoutForPart(p,'Bandoneon I');
for(const dir of ['pull','push']){
 const shape=bandoneonChordShape(layout,dir,h);
 assert.ok(shape.complete);assert.equal(shape.bass.hand,'left');assert.equal(shape.bass[dir]%12,5);
 assert.ok(shape.reeds.every(n=>n.hand==='right'&&n[dir]>shape.bass[dir]));
 assert.equal(new Set(shape.highlight).size,4);
 assert.ok(shape.highlight.every(id=>layout.buttons.some(button=>button.id===id)));
}
const unavailable=bandoneonChordShape({...layout,buttons:layout.buttons.filter(b=>b.hand==='left')},'push',h);
assert.equal(unavailable.complete,false);assert.deepEqual(unavailable.reeds,[]);
const seventh=bandoneonChordShape(layout,'pull',smartHarmonyAt(p,0,2));
assert.ok(seventh.complete&&seventh.reeds.some(b=>b.pull%12===5));
assert.equal(bandoneonChordPalette(p,0)[0].symbol,'Dm/F');
p.transposeSemitones=2;
assert.equal(bandoneonChordPalette(p,0)[0].symbol,'Em/G');
p.transposeSemitones=0;p.bars[0].chord='C7b9,C7b5';
for(const dir of ['pull','push']){
 const flatNine=bandoneonChordShape(layout,dir,smartHarmonyAt(p,0,0));
 assert.ok(flatNine.complete&&flatNine.reduced);
 assert.equal(flatNine.bass[dir]%12,0,'C remains in the bass');
 assert.deepEqual(new Set(flatNine.reeds.map(b=>b[dir]%12)),new Set([1,4,10]));
}
const altered=smartHarmonyAt(p,0,2);
assert.ok(altered.pitchClasses.includes(6));
for(const dir of ['pull','push']){
 const flatFifth=bandoneonChordShape(layout,dir,altered);
 assert.ok(flatFifth.complete&&!flatFifth.reduced);
 assert.ok(flatFifth.reeds.some(b=>b[dir]%12===6));
}
console.log('PASS real push/pull reeds, slash bass, complete sevenths, concert keys and truthful incomplete layouts');

for(const dir of ['pull','push']){
 const shapes=bandoneonChordShapes(layout,dir,h);
 assert.ok(shapes.length>1,'multiple voicings available');
 assert.deepEqual(shapes[0],bandoneonChordShape(layout,dir,h));
 const keys=shapes.map(s=>[s.bass[dir],...s.reeds.map(b=>b[dir]).sort((a,b)=>a-b)].join(','));
 assert.equal(new Set(keys).size,keys.length);
 for(const s of shapes){assert.ok(s.complete);assert.ok(s.reeds.every(b=>b.hand==='right'&&b[dir]>s.bass[dir]));assert.equal(s.bass[dir]%12,5);}
}
console.log('PASS ranked unique physical voicings');
