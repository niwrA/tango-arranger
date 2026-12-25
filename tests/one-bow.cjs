const assert=require('node:assert/strict');
const {DOMParser}=require('@xmldom/xmldom');
const load=require('./load-domain.cjs').createDomainLoader({globals:{DOMParser}});
const {blankProject}=load('src/music.ts');
const {planOneBow,clearOneBow,completeOneBowGroups}=load('src/oneBow.ts');
const {playbackNotesInRange}=load('src/arrangementPlayback.ts');
const {draftAuditionEvents}=load('src/editAudition.ts');
const {planPassageBowing}=load('src/stringPassagePlan.ts');
const {parseMusicXmlDetailed}=load('src/musicXmlImport.ts');
const {exportMusicXml,exportCompressedMusicXml,exportMuseScoreMscz,exportProjectZip,loadProject}=load('src/io.ts');
const JSZip=require('jszip');
const p=blankProject({measures:2,beats:4});
p.instruments=['Violin I'];p.transposeSemitones=2;
const inst='Violin I';
const notes=[
 {pitch:64,start:3,duration:1,velocity:85,stringGlissando:{interval:3,beats:1},technique:'arco'},
 {pitch:67,start:4,duration:.5,velocity:90,technique:'arco'},
 {pitch:69,start:4.5,duration:1.5,velocity:80,technique:'arco',vibrato:true,bowVibratoStart:.25},
 {pitch:65,start:7,duration:1,velocity:85,technique:'arco'}
];
const plan=planOneBow(inst,notes,[notes[2],notes[0],notes[1]]);
const applied=notes.map(n=>plan.get(n)??n);
const markers=ns=>Array.from(ns.map(n=>n.bowGroup?.role??null));
assert.deepEqual(markers(applied),['start','continue','stop',null]);
assert.deepEqual(applied.map(({bowGroup,...n})=>n),notes,'authored notes and expression untouched');
assert.equal(new Set(applied.slice(0,3).map(n=>n.bowGroup.id)).size,1);
assert.deepEqual(markers(notes),[null,null,null,null],'preview does not mutate notes');
assert.equal(completeOneBowGroups(applied).length,1);
const clear=clearOneBow(applied,[applied[1]]);
assert.equal(clear.size,3,'clearing one member clears its entire group');
assert.ok([...clear.values()].every(n=>!n.bowGroup));
assert.throws(()=>planOneBow(inst,applied,[applied[0],applied[1]]),/whole existing/);
assert.throws(()=>planOneBow('Piano',notes,notes.slice(0,3)),/only available/);
assert.throws(()=>planOneBow(inst,notes,[notes[0],notes[2]]),/no rests/);
assert.throws(()=>planOneBow(inst,notes,[notes[0]]),/at least two/);
const chord={...notes[0],pitch:71};
assert.throws(()=>planOneBow(inst,[...notes,chord],[notes[0],notes[1]]),/single melodic line/);
const pizz={...notes[1],technique:'pizzicato'};
assert.throws(()=>planOneBow(inst,[notes[0],pizz],[notes[0],pizz]),/pizzicato/);
const down={...notes[0],bowDirection:'down'},up={...notes[1],bowDirection:'up'};
assert.throws(()=>planOneBow(inst,[down,up],[down,up]),/conflicting/);
assert.equal(completeOneBowGroups([applied[0],applied[2]]).length,0,'broken group is ignored');
const copy=applied.slice(0,3).map(n=>({...n,start:n.start+8}));
assert.equal(completeOneBowGroups([...applied,...copy]).length,2,'a complete copied phrase gets its own span');
assert.equal(clearOneBow([...applied,...copy],[copy[1]]).size,3,'clearing a copy does not clear the original');
assert.equal(completeOneBowGroups([...applied,...copy.slice(1)]).length,1,'an incomplete copied phrase does not invalidate the original');
const playback=playbackNotesInRange(applied,0,8,2,false,inst,4);
assert.equal(playback.length,2,'one continuous bow plus a separate note');
const bow=playback[0],sample=(event,beat)=>event.gesture.points.find(x=>Math.abs(event.start+x.at*event.duration-beat)<1e-6);
assert.deepEqual([bow.start,bow.pitch,bow.technique,bow.gate],[3,64,'arco',1]);
assert.equal(sample(bow,4).pitch,67,'the explicit slide reaches its target at the next written attack');
assert.ok(bow.gesture.points.some(x=>x.pitch===69),'same bow carries its later written note');
assert.ok(bow.bowVibratoRateCurve.some(x=>x.cents>0));
assert.equal(bow.bowVibratoRateCurve[0].cents,0,'vibrato on a later note does not leak into attack');
assert.ok(bow.bowExpressionCurve.length>=2,'velocity changes translate to continuous expression');
const tempoSeconds=beat=>beat<=4?beat*.5:2+beat-4;
const [tempoBow]=playbackNotesInRange(applied,0,8,2,false,inst,4,tempoSeconds);
const duration=tempoSeconds(tempoBow.start+tempoBow.duration)-tempoSeconds(tempoBow.start);
assert.ok(tempoBow.gesture.points.some(point=>point.pitch===67&&Math.abs(point.at*duration-.5)<1e-6),'the slide target still arrives with a score tempo change');
assert.ok(tempoBow.gesture.points.some(point=>point.pitch===69&&point.at*duration>=1),'the later shift follows the slower beat duration');
const clipped=playbackNotesInRange(applied,3.5,4.25,2,false,inst,4);
assert.deepEqual([clipped.length,clipped[0].start,clipped[0].duration,clipped[0].pitch],[1,3.5,.75,65.5]);
assert.equal(clipped[0].gesture.points.at(-1).pitch,67);
const preview=draftAuditionEvents(p,{[inst]:applied},inst,0,1,1);
assert.equal(preview.events.length,2);
assert.equal(preview.events[0].event.gesture.points[0].pitch,66,'preview transposes the continuous bow only once');
const bowPlan=planPassageBowing(p,inst,applied.slice(0,3),'up');
assert.deepEqual([...bowPlan.assignments.entries()].map(([note,fields])=>[note.pitch,fields.bowDirection]),[[64,'up']]);
assert.equal(planPassageBowing(p,inst,applied.slice(1,3),'up').assignments.size,0,'planner will not overwrite a partial authored group');

(async()=>{
 const score={[inst]:applied};
 const xml=exportMusicXml(p,score);
 assert.equal((xml.match(/<slur type="start"/g)||[]).length,1);
 assert.equal((xml.match(/<slur type="stop"/g)||[]).length,1);
 assert.equal((xml.match(/<glissando type="start"/g)||[]).length,1);
 assert.equal((xml.match(/<glissando type="stop"/g)||[]).length,1);
 const parsed=parseMusicXmlDetailed(xml).parts[0].notes;
 assert.equal(completeOneBowGroups(parsed).length,1);
 assert.deepEqual(parsed.filter(n=>!!n.bowGroup).map(n=>n.pitch),[66,69,71],'slur markers survive across measures');
 assert.deepEqual(markers(parsed),['start','continue','stop',null]);
 const across=[
  {pitch:64,start:2.5,duration:1},
  {pitch:67,start:3.5,duration:1},
  {pitch:69,start:4.5,duration:1}
 ];
 const cross=planOneBow(inst,across,across);
 const crossXml=exportMusicXml(p,{[inst]:across.map(n=>cross.get(n))});
 const split=parseMusicXmlDetailed(crossXml).parts[0].notes;
 assert.deepEqual(markers(split),['start','continue','continue','stop'],'slurs survive a tied notation split across bars');
 assert.equal(completeOneBowGroups(split).length,1);
 assert.match(crossXml,/<words>arco<\/words>/,'a one-bow instruction explicitly returns to arco');
 assert.equal(parsed[0].stringGlissando.beats,1);
 assert.equal(playbackNotesInRange(parsed,0,8,0,false,inst,4).length,2);
 assert.ok(parseMusicXmlDetailed(xml.replace(/<other-technical[^>]*>tango-one-bow:[^<]*<\/other-technical>/g,'')).parts[0].notes.every(n=>!n.bowGroup),'ordinary phrase slurs are not silently changed into playback commands');
 const mscz=await JSZip.loadAsync(await (await exportMuseScoreMscz(p,score)).arrayBuffer());
 const mscx=await Object.values(mscz.files).find(file=>file.name.endsWith('.mscx')).async('string');
 assert.equal((mscx.match(/<Spanner type="Slur">/g)||[]).length,2);
 // Dotted final note now has one head, so the slur ends at its attack.
 assert.match(mscx,/<Chord>[^<]*<durationType>quarter<\/durationType><Spanner type="Slur"><Slur\/><next><location><measures>1<\/measures><fractions>-5\/8<\/fractions>/);
 assert.match(mscx,/<Spanner type="Slur"><prev><location><measures>-1<\/measures><fractions>5\/8<\/fractions>/);
 const mxl=await JSZip.loadAsync(await (await exportCompressedMusicXml(p,score)).arrayBuffer());
 assert.match(await mxl.file('score.musicxml').async('string'),/<slur type="start"/);
 p.importedScore=score;p.generatedScore=score;
 const projectZip=await exportProjectZip(p);
 const restored=await loadProject({name:'one-bow.tango.zip',arrayBuffer:()=>projectZip.arrayBuffer()});
 assert.equal(completeOneBowGroups(restored.generatedScore[inst]).length,1);
 console.log('One bow: atomic logical groups, playback/preview contours, clip, XML/MXL slurs and project ZIP persistence');
})().catch(error=>{console.error(error);process.exitCode=1;});
