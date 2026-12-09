// Isolated browser acceptance. Only mock services, no real email or storage.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {createHash,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';

test('Cloud band workspace creates, invites, publishes and downloads an ordered setlist', {timeout:120_000},async t=>{
 const target='https://cloud-account.example.test';
 const token='A'.repeat(64),bearer='B'.repeat(64);
 const expiresAt=new Date(Date.now()+3600_000).toISOString();
 const old=process.env.VITE_BACKEND_ORIGIN;
 process.env.VITE_BACKEND_ORIGIN=target;
 t.after(()=>{if(old===undefined)delete process.env.VITE_BACKEND_ORIGIN;else process.env.VITE_BACKEND_ORIGIN=old;});
 const server=await createServer({server:{host:'localhost',port:0,strictPort:true}});
 t.after(()=>server.close());await server.listen();
 const origin='http://localhost:'+server.httpServer.address().port;
 const browser=await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})
 });
 t.after(()=>browser.close());
 const context=await browser.newContext({serviceWorkers:'block'});
 t.after(()=>context.close());
 const calls=[],bandCalls=[];
 const sourceId='00000000-0000-4000-8000-000000000001';
 const bytes=await readFile(new URL('../src/presets/mariposita.tango.zip',import.meta.url));
 let corruptSnapshot=false;
 const sha256=createHash('sha256').update(bytes).digest('hex');
 let band=null,songs=[],setlists=[];
 const otherBand={id:randomUUID(),name:'Other orchestra',role:'admin',musicalRole:null};
 const inviteBandId=randomUUID();
 let legacyBackend=false;
 const founder=randomUUID();
 const cors={'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type,authorization'};
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===origin)return route.continue();
  if(url.origin!==target)return route.abort();
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  const headers=await request.allHeaders();
  assert.equal(headers.cookie,undefined);assert.equal(url.search,'');assert.equal(url.hash,'');
  const json=(body,status=200)=>route.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(body)});
  if(url.pathname==='/api/v1/status')return json({service:'tango-arranger-backend',protocolVersion:1});
  if(request.method()==='GET'){
   assert.equal(headers.authorization,'Bearer '+bearer);
   assert.equal(url.pathname,'/api/v1/bands/'+band.id+'/songs/'+songs[0].id+'/snapshot');
   return route.fulfill({status:200,headers:cors,contentType:'application/zip',body:corruptSnapshot?Buffer.alloc(bytes.length):bytes});
  }
  assert.equal(request.method(),'POST');
  const body=request.postDataJSON();
  if(url.pathname!=='/api/v1/messages'||body.type==='GetLibrary')calls.push(url.pathname);
  if(url.pathname.endsWith('/redeem')){
   assert.equal(headers.authorization,undefined);assert.deepEqual(body,{token});return json({token:bearer,expiresAt});
  }
  if(url.pathname.endsWith('/request')){
   assert.equal(headers.authorization,undefined);assert.equal(body.email,'test@example.test');return json({status:'accepted'},202);
  }
  assert.equal(headers.authorization,'Bearer '+bearer);
  if(url.pathname.endsWith('/logout'))return route.fulfill({status:204,headers:cors});
  const reply=payload=>json({correlationId:body.id,status:'ok',payload});
  if(body.type==='GetAccountCapabilities')return reply({capabilities:[]});
  if(body.type==='GetLibrary')return reply([{id:sourceId,title:'Private mock song',revision:1,updatedAt:expiresAt}]);
  bandCalls.push(body.type);
  switch(body.type){
   case 'GetBands':return reply(band?[band,otherBand]:[]);
   case 'GetBandInvitations':return reply(band?[{bandId:inviteBandId,bandName:'Guest orchestra',role:'member',musicalRole:null,displayName:null,expiresAt}]:[]);
   case 'CreateBand':
    band={id:body.payload.bandId,name:body.payload.name,role:'admin',musicalRole:body.payload.musicalRole};
    return reply(band);
   case 'GetBandLibraryV2':
    if(legacyBackend)return json({error:'unknown_message_type'},400);
    if(body.payload.bandId===otherBand.id)return reply({band:otherBand,songs:[],setlists:[]});
    assert.equal(body.payload.bandId,band.id);
    return reply({band,songs,setlists});
   case 'GetBandLibrary':
    assert.equal(body.payload.bandId,band.id);
    return reply({band,songs,setlists:setlists.filter(set=>!set.entries)});
   case 'GetBandMembers':
    return reply([{userId:founder,role:'admin',enabled:true,musicalRole:band.musicalRole,displayName:'Founder'}]);
   case 'InviteBandMember':
    assert.deepEqual(body.payload,{bandId:band.id,email:'musician@example.test',role:'member',musicalRole:'Violin II',displayName:null});
    return reply({bandId:band.id,bandName:band.name,role:'member',musicalRole:'Violin II',displayName:null,expiresAt});
   case 'PublishBandSong':
    assert.equal(body.payload.sourceId,sourceId);assert.equal(body.payload.sourceRevision,1);assert.equal(body.payload.bandId,band.id);
    songs=[{id:body.payload.songId,bandId:band.id,title:'Private mock song',publishedAt:expiresAt,attachment:{attachmentId:randomUUID(),size:bytes.length,sha256}}];
    return reply(songs[0]);
   case 'SaveBandSetlist':
    assert.equal(body.expectedRevision,0);assert.deepEqual(body.payload.songIds,[songs[0].id,songs[0].id]);
    setlists=[{id:body.payload.setlistId,bandId:band.id,name:body.payload.name,revision:1,songIds:body.payload.songIds}];
    return reply(setlists[0]);
   case 'SaveBandProgramme':{
    assert.equal(body.expectedRevision,0);
    const entries=body.payload.entries;
    assert.equal(entries.length,3);
    assert.equal(entries[0].publicationId,songs[0].id);
    assert.equal(entries[1].title,'Reference vals');assert.equal(entries[1].publicationId,null);
    assert.equal(entries[1].rhythm,'vals');assert.equal(entries[1].bpm,180);
    assert.equal(entries[1].countInBy,'Piano');assert.equal(entries[1].countInMeasures,2);
    assert.equal(entries[1].upbeatBeats,0.5);
    assert.deepEqual(entries[1].references,[{url:'https://www.youtube.com/watch?v=example',label:'Original recording'},{url:'https://open.spotify.com/track/example',label:null}]);
    assert.equal(entries[2].kind,'intermission');assert.equal(entries[2].breakMinutes,15);
    const programme={id:body.payload.setlistId,bandId:band.id,name:body.payload.name,revision:1,songIds:entries.flatMap(entry=>entry.publicationId?[entry.publicationId]:[]),entries};
    setlists.push(programme);return reply(programme);
   }
   default:throw Error('Unexpected mocked operation '+body.type);
  }
 });
 const page=await context.newPage();
 page.setDefaultTimeout(12_000);
 await page.goto(origin+'/#login='+token);
 const panel=page.locator('.cloud-account-panel');
 const main=page.getByRole('navigation',{name:'Workspace sections'});
 const enterLibrary=()=>main.getByRole('button',{name:'Library',exact:true}).click();
 const enterAccount=()=>main.getByRole('button',{name:/^(Account|Sign in)$/}).click();
 const views=page.getByRole('navigation',{name:'Library views'});
 const enterBands=()=>views.getByRole('button',{name:'Bands & setlists'}).click();
 const enterOffline=()=>views.getByRole('button',{name:'Offline setlists',exact:true}).click();
 await panel.getByRole('button',{name:'Confirm sign-in'}).waitFor();
 assert.equal(new URL(page.url()).hash,'');
 assert.deepEqual(calls,[],'Navigation must not redeem the link');
 await panel.getByRole('button',{name:'Confirm sign-in'}).click();
 await panel.getByText('Signed in on this app or tab. Local songs are unchanged.',{exact:true}).waitFor().catch(async error=>{
  throw new Error('Cloud confirmation failed; observed requests: '+JSON.stringify(calls)+'; status: '+(await panel.getByRole('status').allTextContents()).join(' | '),{cause:error});
 });
 assert.deepEqual(calls,['/api/v1/auth/redeem']);
 await enterLibrary();
 await panel.getByText('Private mock song · revision 1').waitFor();
 assert.deepEqual(calls,['/api/v1/auth/redeem','/api/v1/messages']);
 await enterBands();
 const workspace=page.getByRole('region',{name:'Your bands'});
 await workspace.getByLabel('New band name').fill('Mock orchestra');
 await workspace.getByLabel('Your musical assignment').fill('Violin I');
 await workspace.getByRole('button',{name:'Create band',exact:true}).click();
 await workspace.getByText('Create band completed.',{exact:true}).waitFor();
 assert.equal(await panel.getByText('Invite someone to Tango Arranger',{exact:true}).count(),0,'Band admin is not an application inviter');
 await workspace.getByRole('button',{name:'Members',exact:true}).click();
 await workspace.getByLabel('Email',{exact:true}).fill('musician@example.test');
 await workspace.locator('form').filter({has:page.getByRole('button',{name:'Invite musician',exact:true})}).getByLabel('Musical assignment').fill('Violin II');
 await workspace.getByRole('button',{name:'Invite musician',exact:true}).click();
 await workspace.getByText(/Invite musician completed/).waitFor();
 await views.getByRole('button',{name:'My songs',exact:true}).click();
 await panel.getByRole('button',{name:'Publish Private mock song to band',exact:true}).click();
 await workspace.getByRole('button',{name:'Publish independent copy'}).waitFor();
 assert.equal(await workspace.getByLabel('Personal cloud song').inputValue(),sourceId);
 await workspace.getByRole('button',{name:'Publish independent copy'}).click();
 await workspace.getByText('Publish song completed.',{exact:true}).waitFor();
 await workspace.getByRole('button',{name:'Add Private mock song to setlist draft',exact:true}).click();
 await workspace.getByLabel('Setlist name').fill('Rehearsal');
 for(let n=0;n<1;n++){
  await workspace.getByLabel('Add published song').selectOption(songs[0].id);
  await workspace.getByRole('button',{name:'Add song',exact:true}).click();
 }
 await workspace.getByRole('button',{name:'Save setlist',exact:true}).click();
 await workspace.getByText('Save setlist completed.',{exact:true}).waitFor();
 const downloadPromise=page.waitForEvent('download');
 await workspace.getByRole('button',{name:'Download setlist',exact:true}).click();
 const artifact=await downloadPromise;
 const zip=await JSZip.loadAsync(await readFile(await artifact.path()));
 const manifest=JSON.parse(await zip.file('setlist.json').async('string'));
 assert.equal(manifest.revision,1);assert.equal(manifest.songs.length,2);
 assert.equal(manifest.songs[0].file,manifest.songs[1].file);
 assert.deepEqual(await zip.file(manifest.songs[0].file).async('nodebuffer'),bytes);
 assert.ok(bandCalls.includes('InviteBandMember')&&bandCalls.includes('SaveBandSetlist'));
 const offline=page.getByRole('region',{name:'Offline setlists'});
 corruptSnapshot=true;
 await workspace.getByRole('button',{name:'Make available offline'}).click();
 await workspace.getByText('Downloaded bytes did not match the published arrangement. Nothing was saved.').waitFor();
 await enterOffline();
 assert.equal(await offline.getByText('Rehearsal',{exact:true}).count(),0);
 await enterBands();
 corruptSnapshot=false;
 await workspace.getByRole('button',{name:'Make available offline'}).click();
 await workspace.getByText('Verified setlist saved on this device.',{exact:false}).waitFor();
 await workspace.getByText('Saved offline · revision 1',{exact:true}).waitFor();
 await enterOffline();
 await offline.getByText('Rehearsal',{exact:true}).waitFor();
 assert.equal(await offline.getByText(/Revision 1 · 2 songs/).count(),1);
 await enterBands();
 await workspace.getByRole('button',{name:'Make available offline'}).click();
 await workspace.getByText('Verified setlist saved on this device.',{exact:false}).waitFor();
 await enterOffline();
 await offline.getByText('Rehearsal',{exact:true}).waitFor();
 assert.equal(await offline.getByText('Rehearsal',{exact:true}).count(),1);
 await enterBands();
 // A newer cloud revision is not allowed to silently replace the rehearsal copy.
 setlists=[{...setlists[0],revision:2}];
 await workspace.getByRole('button',{name:'Refresh bands and invitations'}).click();
 await workspace.getByText('Offline revision 1 · cloud revision 2',{exact:true}).waitFor();
 await enterOffline();
 assert.equal(await offline.getByText(/Revision 1 · 2 songs/).count(),1);
 await enterBands();
 await workspace.getByRole('button',{name:'New setlist',exact:true}).click();
 await workspace.getByLabel('Setlist name').fill('Mixed programme');
 await workspace.getByLabel('Add published song').selectOption(songs[0].id);
 await workspace.getByRole('button',{name:'Add song',exact:true}).click();
 await workspace.getByRole('button',{name:'Add piece without arrangement'}).click();
 const piece=workspace.locator('.programme-entry').nth(1);
 await piece.getByLabel('Title',{exact:true}).fill('Reference vals');
 await piece.getByLabel('Rhythm',{exact:true}).selectOption('vals');
 await piece.getByLabel('BPM',{exact:true}).fill('180');
 await piece.getByLabel('Count-in by').fill('Piano');
 await piece.getByLabel('Count-in measures').fill('2');
 await piece.getByLabel('Upbeat (beats)').fill('0.5');
 await piece.getByRole('button',{name:'Add musical reference'}).click();
 await piece.getByLabel('Reference URL').fill('https://www.youtube.com/watch?v=example');
 await piece.getByLabel('Reference label').fill('Original recording');
 await piece.getByRole('button',{name:'Add musical reference'}).click();
 await piece.getByLabel('Reference URL').nth(1).fill('https://open.spotify.com/track/example');
 await workspace.getByRole('button',{name:'Add break',exact:true}).click();
 await workspace.locator('.programme-entry').nth(2).getByLabel('Break duration (minutes)').fill('15');
 // Dirty programme content must survive cancelling a replacement.
 const legacySet=workspace.locator('.band-row').filter({has:page.getByText('Rehearsal',{exact:true})});
 const bandSelect=workspace.getByLabel('Select band');
 const newSetlist=workspace.getByRole('button',{name:'New setlist',exact:true});
 const setName=workspace.getByLabel('Setlist name');
 const callsBeforeCancel=bandCalls.length;
 const chooseDiscard=async(action,discard=false)=>{
  const seen=page.waitForEvent('dialog');
  const clicked=action();
  const dialog=await seen;
  const message=dialog.message();
  await (discard?dialog.accept():dialog.dismiss());
  await clicked;
  assert.match(message,/Discard unsaved setlist changes/);
 };
 await chooseDiscard(()=>newSetlist.click());
 await chooseDiscard(()=>legacySet.getByRole('button',{name:'Edit setlist',exact:true}).click());
 await chooseDiscard(()=>bandSelect.selectOption(otherBand.id));
 assert.equal(await bandSelect.inputValue(),band.id,'A cancelled band switch restores the visible choice');
 await workspace.getByLabel('New band name').fill('Do not create');
 await chooseDiscard(()=>workspace.getByRole('button',{name:'Create band',exact:true}).click());
 await chooseDiscard(()=>workspace.getByRole('button',{name:'Accept invitation',exact:true}).click());
 assert.equal(bandCalls.length,callsBeforeCancel,'Cancellation makes no server requests');
 assert.equal(await setName.inputValue(),'Mixed programme');
 assert.equal(await piece.getByLabel('Upbeat (beats)').inputValue(),'0.5');
 await workspace.getByRole('button',{name:'Save setlist',exact:true}).click();
 await workspace.getByText('Save setlist completed.',{exact:true}).waitFor();
 const programme=workspace.locator('.band-row').filter({has:page.getByText('Mixed programme',{exact:true})});
 await programme.getByText('View programme',{exact:true}).click();
 await programme.getByText('Reference vals',{exact:true}).waitFor();
 assert.equal(await programme.getByRole('link',{name:/Original recording/}).getAttribute('href'),'https://www.youtube.com/watch?v=example');
 await programme.getByText('15 minute break',{exact:true}).waitFor();
 assert.equal(await programme.getByRole('button',{name:'Make available offline'}).count(),0,'Do not silently export incomplete mixed programmes');
 // A successful explicit save establishes a clean baseline. Clean changes need no confirmation.
 await legacySet.getByRole('button',{name:'Edit setlist',exact:true}).click();
 assert.equal(await setName.inputValue(),'Rehearsal');
 await setName.fill('Throwaway title');
 const callsBeforeDiscard=bandCalls.length;
 await chooseDiscard(()=>newSetlist.click(),true);
 assert.equal(await setName.inputValue(),'');
 assert.equal(bandCalls.length,callsBeforeDiscard,'Explicit discard is local, never an implicit save');
 await bandSelect.selectOption(otherBand.id);
 await workspace.getByRole('heading',{name:'Other orchestra',exact:true}).waitFor();
 await bandSelect.selectOption(band.id);
 await workspace.getByRole('heading',{name:band.name,exact:true}).waitFor();
 await workspace.getByRole('button',{name:'Setlists',exact:true}).click();
 // An older deployed backend falls back to simple lists without offering rich editing.
 legacyBackend=true;
 await workspace.getByRole('button',{name:'Refresh bands and invitations'}).click();
 await workspace.getByRole('button',{name:'Download setlist',exact:true}).waitFor();
 await workspace.getByRole('button',{name:'Add piece without arrangement'}).waitFor({state:'hidden'});
 assert.ok(bandCalls.includes('GetBandLibrary'));
 assert.equal(await workspace.getByRole('button',{name:'Add piece without arrangement'}).count(),0);
 const browserStorage=await page.evaluate(()=>JSON.stringify({local:Object.entries(localStorage),session:Object.entries(sessionStorage)}));
 assert.equal(browserStorage.includes(bearer),false);
 assert.equal(browserStorage.includes(token),false);
 await enterAccount();
 await panel.getByRole('button',{name:'Sign out'}).click();
 await panel.getByText('Signed out.',{exact:true}).waitFor();
 assert.equal(await panel.getByText('Private mock song · revision 1').count(),0);
 await panel.getByRole('textbox',{name:'Email'}).fill('test@example.test');
 await panel.getByRole('button',{name:'Request sign-in link'}).click();
 await panel.getByText('If this email has an invitation, a sign-in link may arrive shortly.').waitFor();
 assert.deepEqual(calls,['/api/v1/auth/redeem','/api/v1/messages','/api/v1/auth/logout','/api/v1/auth/request']);
 await page.reload();
 await enterAccount();
 await panel.getByRole('button',{name:'Request sign-in link'}).waitFor();
 assert.equal(await panel.getByRole('button',{name:'Confirm sign-in'}).count(),0);
 await enterLibrary();
 await enterOffline();
 await offline.getByText('Rehearsal',{exact:true}).waitFor();
 // Once the shell is loaded, disconnect the network for actual setlist use.
 await context.setOffline(true);
 await offline.getByRole('button',{name:'Perform setlist'}).click();
 const nav=page.getByRole('group',{name:'Offline setlist navigation'});
 await nav.getByText('Rehearsal · 1/2').waitFor();
 await nav.getByRole('button',{name:'Next setlist song'}).click();
 await nav.getByText('Rehearsal · 2/2').waitFor();
});
