// Portable consistency checks for the Tango design exchange. This is not the
// authoritative Capability Studio parser, semantic resolver, or WCAG audit.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..','.capability-studio');
const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const model=read('workspace.json'),master=read('design-draft.json'),library=master.library,standard=read('design-standard.json');
const by=(list,id)=>list.find(x=>x.id===id);
const unique=(list)=>assert.equal(new Set(list.map(x=>x.id)).size,list.length);
const requirements=new Set(standard.requirements.map(x=>x.id));
assert.deepEqual(library.standard,standard.identity);
for(const key of ['tokens','materials','components','patterns'])unique(library[key]);
unique(standard.requirements);
const resolve=(id,theme,seen=new Set())=>{
 assert.ok(!seen.has(id),'token alias cycle '+id);seen.add(id);
 const token=by(library.tokens,id);assert.ok(token,'unknown token '+id);
 return token.type==='alias'?resolve(token.target,theme,seen):token[theme];
};
for(const t of library.tokens)for(const theme of ['light','dark'])resolve(t.id,theme);
for(const m of library.materials){for(const id of m.tokens)assert.ok(by(library.tokens,id));}
for(const c of library.components){assert.ok(by(library.materials,c.material));assert.ok(c.variants.length&&c.states.length);}
for(const p of library.patterns){unique(p.slots);for(const slot of p.slots){
 const c=by(library.components,slot.component);assert.ok(c,'unknown component '+slot.component);
 if(slot.variant)assert.ok(c.variants.includes(slot.variant));
 if(slot.state)assert.ok(c.states.includes(slot.state));
}}
for(const record of [...library.materials,...library.components,...library.patterns])for(const id of record.requirements)assert.ok(requirements.has(id),record.id+' references '+id);
const modelStories=new Set(model.journeys.map(x=>x.id));
for(const id of master.journeyIds)assert.ok(modelStories.has(id),'missing story '+id);
for(const name of ['library','programme','arrange','practice','perform']){
 const rr=read('realizations/'+name+'.json'),draft=read('design-drafts/'+name+'.json'),app=by(model.applications,rr.applicationId);
 assert.ok(app);assert.deepEqual(draft.library,library);assert.deepEqual(draft.target,{realization:rr.identity,applicationId:rr.applicationId});
 const selected=rr.journeyIds??app.journeys;
 for(const id of draft.journeyIds)assert.ok(selected.includes(id)&&modelStories.has(id)&&master.journeyIds.includes(id));
 assert.equal(rr.specification.workspaceId,'niwra.tango-arranger');assert.match(rr.specification.commit,/^[a-f0-9]{40}$/);
 for(const selection of rr.standards){assert.deepEqual(selection.standard,standard.identity);for(const id of selection.requirementIds)assert.ok(requirements.has(id));}
 console.log('PASS',name,'design/realization references');
}
function luminance(hex){assert.match(hex,/^#[a-fA-F0-9]{6}$/);return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);}
function contrast(a,b,theme,min){const x=luminance(resolve(a,theme)),y=luminance(resolve(b,theme));assert.ok((Math.max(x,y)+.05)/(Math.min(x,y)+.05)>=min,`${a}/${b} ${theme}`);}
for(const theme of ['light','dark']){
 for(const id of ['ink','muted','accent-text','status-confirmed','status-attention','status-error','status-info','status-neutral','role-melody','role-harmony','role-chords','role-bass','role-fill','role-rest','playback-active','recording','protected'])contrast(id,'surface',theme,4.5);
 for(const [a,b] of [['ink','canvas'],['muted','canvas'],['on-accent','accent'],['score-ink','score-background'],['stage-ink','stage-canvas'],['stage-secondary','stage-canvas']])contrast(a,b,theme,4.5);
 contrast('control-border','surface',theme,3);contrast('focus','surface',theme,3);
 console.log('PASS',theme,'candidate contrast pairs');
}
console.log('PASS portable design contracts; real Studio parser and real UI checks still separate.');

// The production dark tokens are a deliberate subset of the native candidate.
const css=fs.readFileSync(path.join(__dirname,'..','src','design-tokens.css'),'utf8');
const cssTokens=[...css.matchAll(/--ta-([a-z-]+):\s*([^;]+);/g)];
assert.ok(cssTokens.length>=30,'semantic token layer');
for(const [,id,value] of cssTokens){const expected=resolve(id,'dark');assert.equal(value.trim(),typeof expected==='number'?expected+(id==='motion'?'ms':'px'):expected,id);}
assert.equal(library.identity.version,'0.4.0');
const screens=library.patterns.filter(p=>p.id.startsWith('screen.'));
assert.equal(screens.length,11);
for(const screen of screens)for(const viewport of ['mobile','tablet','desktop'])assert.equal(library.previews.filter(p=>p.target.kind==='pattern'&&p.target.id===screen.id&&p.selector.viewport===viewport).length,1,`${screen.id} ${viewport}`);
console.log('PASS dark runtime tokens and 33 portable viewport selectors');
