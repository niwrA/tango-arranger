const assert=require('node:assert/strict');
const {createDomainLoader}=require('./load-domain.cjs');
const load=createDomainLoader(),music=load('src/music.ts');
const {guitarChordPalette,guitarPlayableStrips}=load('src/guitarChordStrip.ts');
const {GUITAR_STANDARD_TUNING,guitarPitchAtFret}=load('src/guitarFretboard.ts');
const p=music.blankProject({sections:1,measuresPerSection:4});
p.bars[0].chord='Am/C,G7/B';p.bars[1].chord='Dm';p.bars[2].chord='Cmaj7';p.transposeSemitones=2;
const h=guitarChordPalette(p,0,2);
assert.equal(h[0].symbol,'A7/C#');assert.equal(h[0].bass,1);
assert.equal(h[1].symbol,'Bm/D');assert.equal(h[2].symbol,'Em');
const setup={tuning:[38,45,50,55,59,64],capo:1};
const strips=guitarPlayableStrips(h,setup);
assert.ok(strips.length>=4);
for(const {harmony,grip} of strips){
 assert.equal(grip.length,6);
 const pitches=grip.flatMap((f,i)=>f===null?[]:[guitarPitchAtFret(GUITAR_STANDARD_TUNING[i],f,setup)]);
 assert.ok(pitches.length>=3);
 if(harmony.bass!==undefined)assert.equal(Math.min(...pitches)%12,harmony.bass);
}
p.bars.forEach(b=>b.chord='');
const empty=guitarChordPalette(p,0,0);
assert.ok(guitarPlayableStrips(empty).length>=4,'empty songs have playable key-based choices');
p.transposeSemitones=0;p.bars[0].chord='Em,G,C,Dm';
const stock=new Map(guitarPlayableStrips(guitarChordPalette(p,0,0)).map(s=>[s.harmony.symbol,s.grip]));
assert.deepEqual(stock.get('Em'),[0,2,2,0,0,0]);
assert.deepEqual(stock.get('G'),[3,2,0,0,0,3]);
assert.deepEqual(stock.get('C'),[null,3,2,0,1,0]);
assert.deepEqual(stock.get('Dm'),[null,null,0,2,3,1]);
console.log('PASS current and surrounding concert chords, transposition, key fallback and physical slash-bass grips in alternate setup');
