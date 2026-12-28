const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {DOMParser} = require('@xmldom/xmldom');
const load = require('./load-domain.cjs').createDomainLoader();
const {blankProject} = load('src/music.ts');
const {exportMusicXml,validateMusicXmlDurations} = load('src/io.ts');

const music = fs.readFileSync(path.join(__dirname, '../src/music.ts'), 'utf8');
assert.match(music, /subito\?:DynamicMark/, 'Note type must support subito');

// An authored onset in a triplet crosses a measure boundary, exercising the
// actual shared projection and tied continuation instead of its source text.
const project = blankProject({sections:1,measuresPerSection:2,beats:4});
const score = {'Violin I':[{pitch:60,start:3+1/3,duration:1+1/3,subito:'ff'}]};
const before = JSON.stringify(score);
const xml = exportMusicXml(project,score,{onlyInstrument:'Violin I'});
const doc = new DOMParser().parseFromString(xml,'application/xml');
const marks = Array.from(doc.getElementsByTagName('direction')).filter(direction=>direction.getElementsByTagName('ff').length);
assert.equal(marks.length,1,'The projected initial attack emits subito exactly once, not again on tied continuation');
assert.equal(marks[0].getElementsByTagName('sound').item(0).getAttribute('dynamics'),'112');
assert.match(xml,/<tie type="start"\/>/,'Fixture must contain a split note');
assert.match(xml,/<tie type="stop"\/>/,'Fixture must contain a tied continuation');
assert.deepEqual(validateMusicXmlDurations(xml,4,1),[]);
assert.equal(JSON.stringify(score),before);
console.log('MusicXML subito type and shared-projection export regression passed');
