// First migration: scoped lacquer foundation and portable material direction.
// Run with node --test tests/instrument-theme.cjs. This is not a browser audit.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const candidate=JSON.parse(read('.capability-studio/instrument-design-draft.json'));
const css=read('src/instrument-theme.css');
test('Piano Black palette matches portable material direction',()=>{
  const keys=['canvas','surface','elevated','ink','muted','accent','border','control-border'];
  for(const key of keys){
    const t=candidate.library.tokens.find(t=>t.id===key);
    assert.ok(t,key);
    assert.match(css,new RegExp('--piano-'+key+':\\s*'+t.dark+';','i'));
  }
  assert.ok(read('src/main.ts').includes("import './instrument-theme.css'"));
});
test('material profiles and interaction requirements are explicit',()=>{
  const c=candidate.library.components.find(c=>c.id==='theme-picker');
  assert.deepEqual(c.variants,['piano-black','piano-white','tango','bandoneon']);
  assert.ok(candidate.library.components.find(c=>c.id==='scope-picker').variants.includes('dropdown'));
  assert.match(candidate.library.components.find(c=>c.id==='programme-cue-editor').description,/within the selected occurrence/);
  assert.ok(candidate.library.materials.some(m=>m.id==='tango-instrument'));
  assert.ok(candidate.library.materials.some(m=>m.id==='bandoneon-instrument'));
});
test('scope does not touch score, musical roles or stage variables',()=>{
  assert.doesNotMatch(css,/--ta-(?:score|role|stage|status)-[a-z-]+\s*:/);
  assert.match(css,/\.music-library-workspace\s*\{/);
  assert.match(css,/\.shell:has\(> \.home-workspace\)/);
  assert.match(css,/outline:2px solid var\(--ta-focus\)/);
});
