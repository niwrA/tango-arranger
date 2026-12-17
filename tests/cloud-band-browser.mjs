// Isolated browser acceptance. Only mock services, no real email or storage.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chromium} from 'playwright';
import {createServer} from 'vite';
import {createHash,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';

const model=JSON.parse(await readFile(new URL('../.capability-studio/workspace.json',import.meta.url),'utf8'));
const reviewJourney=model.journeys.find(journey=>journey.id==='tango.reviewPublishedProgramme');
const mixedReview=reviewJourney.scenarios.find(scenario=>scenario.name==='Mixed rehearsal and exact snapshot');
const missingReview=reviewJourney.scenarios.find(scenario=>scenario.name==='Missing pin never uses a replacement');
const planLabels={score:'Arrangement linked',instructions:'No arrangement linked',break:'Intermission',announcement:'Announcement'};

async function assertProgrammeRows(preview,scenario,titles){
 const rows=preview.getByRole('listitem');
 const expected=scenario.expected.review.output.review.rows;
 assert.equal(await rows.count(),expected.length);
 for(const [index,entry] of expected.entries()){
  const row=rows.nth(index);
  await row.getByText(titles[index],{exact:true}).waitFor();
  await row.getByText(entry.action==='unavailable'?'Arrangement unavailable':planLabels[entry.mode],{exact:true}).waitFor();
  assert.equal(await row.getByRole('button',{name:/Open arrangement for/}).count(),Number(entry.action==='open-snapshot'));
 }
}

test('Local song → cloud copy → pinned band programme, as publisher and member', {timeout:120_000},async t=>{
 const target='https://cloud-account.example.test';
 const token='A'.repeat(64),bearer='B'.repeat(64),memberToken='C'.repeat(64),memberBearer='D'.repeat(64);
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
 const title='Farol de papel';
 let source=null,upload=null,bytes,sha256;
 const shareWrites=[],shareUploads=[];
 let memberMissingPin=false;
 const snapshotRequests=[];
 let corruptSnapshot=false;
 let band=null,songs=[],setlists=[];
 const duplicatePublicationId=randomUUID();
 const otherBand={id:randomUUID(),name:'Other orchestra',role:'admin',musicalRole:null};
 const inviteBandId=randomUUID();
 let legacyBackend=false,loseCopyAcknowledgement=false;
 const programmeWrites=[],programmeReceipts=new Map();
 const founder=randomUUID();
 const cors={'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,PUT,OPTIONS','access-control-allow-headers':'content-type,authorization'};
 const handle=async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===origin)return route.continue();
  if(url.origin!==target)return route.abort();
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  const headers=await request.allHeaders();
  assert.equal(headers.cookie,undefined);assert.equal(url.search,'');assert.equal(url.hash,'');
  const json=(body,status=200)=>route.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(body)});
  if(url.pathname==='/api/v1/status')return json({service:'tango-arranger-backend',protocolVersion:1});
  const isMember=headers.authorization==='Bearer '+memberBearer;
  if(request.method()==='PUT'){
   assert.equal(headers.authorization,'Bearer '+bearer);
   assert.equal(headers['content-type'],'application/octet-stream');
   upload={path:url.pathname,bytes:request.postDataBuffer()};shareUploads.push(upload);
   const archive=await JSZip.loadAsync(upload.bytes);
   assert.equal(JSON.parse(await archive.file('project.json').async('string')).title,title);
   return route.fulfill({status:204,headers:cors});
  }
  if(request.method()==='GET'){
   assert.ok(isMember||headers.authorization==='Bearer '+bearer);
   assert.equal(url.pathname,'/api/v1/bands/'+band.id+'/songs/'+songs[0].id+'/snapshot');
   snapshotRequests.push({isMember,path:url.pathname});
   return route.fulfill({status:200,headers:cors,contentType:'application/zip',body:corruptSnapshot?Buffer.alloc(bytes.length):bytes});
  }
  assert.equal(request.method(),'POST');
  const body=request.postDataJSON();
  if(!isMember&&body.token!==memberToken&&(url.pathname!=='/api/v1/messages'||body.type==='GetLibrary'))calls.push(url.pathname);
  if(url.pathname.endsWith('/redeem')){
   assert.equal(headers.authorization,undefined);
   if(body.token===memberToken)return json({token:memberBearer,expiresAt});
   assert.deepEqual(body,{token});return json({token:bearer,expiresAt});
  }
  if(url.pathname.endsWith('/request')){
   assert.equal(headers.authorization,undefined);assert.equal(body.email,'test@example.test');return json({status:'accepted'},202);
  }
  assert.ok(isMember||headers.authorization==='Bearer '+bearer);
  if(url.pathname.endsWith('/logout'))return route.fulfill({status:204,headers:cors});
  const reply=payload=>json({correlationId:body.id,status:'ok',payload});
  if(body.type==='GetAccountCapabilities')return reply({capabilities:[]});
  if(body.type==='GetLibrary')return reply(!isMember&&source?[source]:[]);
  if(body.type==='SaveComposition'){
   assert.equal(isMember,false);assert.equal(body.expectedRevision,0);assert.equal(body.payload.title,title);
   const attachment=body.payload.attachment;
   assert.equal(upload.path,'/api/v1/attachments/'+body.id+'/'+attachment.attachmentId);
   bytes=upload.bytes;
   sha256=createHash('sha256').update(bytes).digest('hex');
   assert.equal(attachment.size,bytes.length);assert.equal(attachment.sha256,sha256);
   source={id:body.compositionId,title,revision:1,updatedAt:expiresAt};
   shareWrites.push(body);
   if(shareWrites.length===1)return route.abort();
   return reply({...source,commandId:body.id,attachment});
  }
  if(isMember){
   const memberBand={...band,role:'member',musicalRole:'Violin II'};
   switch(body.type){
    case 'GetBands':return reply([memberBand]);
    case 'GetBandInvitations':return reply([]);
    case 'GetBandMembers':return reply([]);
    case 'GetBandLibraryV2':
     assert.equal(body.payload.bandId,band.id);
     return reply({band:memberBand,songs:memberMissingPin?[{...songs[0],id:otherBand.id}]:songs,setlists});
    default:assert.fail('A read-only member must not send '+body.type);
   }
  }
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
    assert.equal(body.payload.sourceId,source.id);assert.equal(body.payload.sourceRevision,1);assert.equal(body.payload.bandId,band.id);
    songs=[{id:body.payload.songId,bandId:band.id,title,publishedAt:expiresAt,attachment:{attachmentId:randomUUID(),size:bytes.length,sha256}}];
    // Same title and bytes, but independent publication identity.
    songs.push({...songs[0],id:duplicatePublicationId});
    return reply(songs[0]);
   case 'SaveBandSetlist':
    assert.equal(body.expectedRevision,0);assert.deepEqual(body.payload.songIds,[songs[0].id,songs[0].id]);
    setlists=[{id:body.payload.setlistId,bandId:band.id,name:body.payload.name,revision:1,songIds:body.payload.songIds}];
    return reply(setlists[0]);
   case 'SaveBandProgramme':{
    programmeWrites.push(body);
    const receipt=programmeReceipts.get(body.id);
    if(receipt){assert.deepEqual(body,receipt.command);return reply(receipt.programme);}
    const current=setlists.find(set=>set.id===body.payload.setlistId);
    if(current&&body.expectedRevision!==current.revision)return json({error:'revision_conflict'},409);
    assert.equal(body.expectedRevision,0);
    const entries=body.payload.entries;
    assert.equal(entries.length,mixedReview.external.programme.entries.length);
    assert.deepEqual(entries.map(entry=>entry.kind),mixedReview.external.programme.entries.map(entry=>entry.kind));
    assert.equal(entries[0].publicationId,songs[0].id);
    assert.equal(entries[1].title,'Reference vals');assert.equal(entries[1].publicationId,null);
    assert.equal(entries[1].rhythm,'vals');assert.equal(entries[1].bpm,180);
    assert.equal(entries[1].countInBy,'Piano');assert.equal(entries[1].countInMeasures,2);
    assert.equal(entries[1].upbeatBeats,body.payload.name==='My revised programme'?0.75:0.5);
    assert.deepEqual(entries[1].references,[{url:'https://www.youtube.com/watch?v=example',label:'Original recording'},{url:'https://open.spotify.com/track/example',label:null}]);
    assert.equal(entries[2].kind,'intermission');assert.equal(entries[2].breakMinutes,15);
    assert.equal(entries[3].title,'Thank the musicians');assert.equal(entries[3].publicationId,null);
    const programme={id:body.payload.setlistId,bandId:band.id,name:body.payload.name,revision:1,songIds:entries.flatMap(entry=>entry.publicationId?[entry.publicationId]:[]),entries};
    setlists.push(programme);
    programmeReceipts.set(body.id,{command:body,programme});
    if(loseCopyAcknowledgement){loseCopyAcknowledgement=false;return route.abort();}
    return reply(programme);
   }
   default:throw Error('Unexpected mocked operation '+body.type);
  }
 };
 await context.route('**/*',handle);
 const page=await context.newPage();
 page.setDefaultTimeout(12_000);
 await page.goto(origin+'/#login='+token);
 const panel=page.locator('.cloud-account-panel');
 const main=page.getByRole('navigation',{name:'Workspace sections'});
 const enterLibrary=()=>main.getByRole('button',{name:'Library',exact:true}).click();
 const enterAccount=()=>main.getByRole('button',{name:/^(Account|Sign in)$/}).click();
 const views=page.getByRole('navigation',{name:'Library views'});
 const enterBands=()=>views.getByRole('button',{name:'Bands',exact:true}).click();
 const enterSetlists=()=>views.getByRole('button',{name:'Setlists',exact:true}).click();
 const enterOffline=()=>views.getByRole('button',{name:'Offline setlists',exact:true}).click();
 await panel.getByRole('button',{name:'Confirm sign-in'}).waitFor();
 assert.equal(new URL(page.url()).hash,'');
 assert.deepEqual(calls,[],'Navigation must not redeem the link');
 await panel.getByRole('button',{name:'Confirm sign-in'}).click();
 await panel.getByText('Signed in on this app or tab. Local songs are unchanged.',{exact:true}).waitFor().catch(async error=>{
  throw new Error('Cloud confirmation failed; observed requests: '+JSON.stringify(calls)+'; status: '+(await panel.getByRole('status').allTextContents()).join(' | '),{cause:error});
 });
 assert.deepEqual(calls,['/api/v1/auth/redeem']);
 await main.getByRole('button',{name:'Home',exact:true}).click();
 await page.getByRole('button',{name:'arrange '+title,exact:true}).click();
 await page.getByRole('navigation',{name:'Main work areas'}).waitFor();
 await page.getByRole('button',{name:'Tango Arranger home',exact:true}).click();
 await enterLibrary();
 await panel.getByText('Your cloud library is empty.',{exact:true}).waitFor();
 assert.equal(upload,null,'Opening and browsing a local song must not upload it');
 await enterBands();
 const workspace=page.locator('.band-workspace');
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
 await page.getByRole('button',{name:'Share '+title+' with band',exact:true}).click();
 await panel.getByRole('button',{name:'Retry cloud copy',exact:true}).waitFor();
 await panel.getByRole('button',{name:'Retry cloud copy',exact:true}).click();
 await workspace.getByRole('button',{name:'Publish independent copy'}).waitFor();
 assert.equal(shareWrites.length,2);
 assert.deepEqual(shareWrites[0],shareWrites[1]);
 assert.equal(shareUploads[0].path,shareUploads[1].path);
 assert.deepEqual(shareUploads[0].bytes,shareUploads[1].bytes);
 assert.equal(bandCalls.includes('PublishBandSong'),false,'Sharing preparation must not publish before confirmation');
 assert.equal(await workspace.getByLabel('Personal cloud song').inputValue(),source.id);
 await workspace.getByRole('button',{name:'Publish independent copy'}).click();
 await workspace.getByText('Publish song completed.',{exact:true}).waitFor();
 const repertoireSearch=workspace.getByRole('searchbox',{name:'Search repertoire'});
 const arrangementDetail=workspace.getByRole('region',{name:'Selected arrangement'});
 const publicationChoice=id=>workspace.locator('.band-collection[aria-label="Published arrangements"]').getByRole('button').filter({hasText:id.slice(0,8)});
 await publicationChoice(songs[0].id).waitFor();
 const beforeBrowse=bandCalls.length, snapshotsBeforeBrowse=snapshotRequests.length;
 await publicationChoice(duplicatePublicationId).click();
 assert.equal(await publicationChoice(duplicatePublicationId).getAttribute('aria-pressed'),'true');
 await arrangementDetail.getByText(new RegExp(duplicatePublicationId.slice(0,8))).waitFor();
 await repertoireSearch.fill('not a matching title');
 await workspace.getByText('No matching arrangements.',{exact:true}).waitFor();
 assert.equal(await arrangementDetail.count(),0,'Hidden selection has no actionable detail');
 await repertoireSearch.fill(title.toUpperCase());
 assert.equal(await publicationChoice(duplicatePublicationId).getAttribute('aria-pressed'),'true');
 await publicationChoice(songs[0].id).click();
 await arrangementDetail.getByText(new RegExp(songs[0].id.slice(0,8))).waitFor();
 assert.equal(await arrangementDetail.getByRole('button',{name:'Open local copy',exact:true}).count(),1);
 assert.equal(bandCalls.length,beforeBrowse);
 assert.equal(snapshotRequests.length,snapshotsBeforeBrowse,'Selecting a publication never downloads it');
 await arrangementDetail.getByRole('button',{name:'Add '+title+' to setlist draft',exact:true}).click();
 assert.equal(await views.getByRole('button',{name:'Setlists',exact:true}).getAttribute('aria-pressed'),'true');
 assert.equal(await workspace.getByLabel('New band name').count(),0);
 await workspace.getByText('Unsaved changes',{exact:true}).first().waitFor();
 const pickerSearch=workspace.getByRole('searchbox',{name:'Search songs to add'});
 await pickerSearch.fill('no matching title');
 await workspace.getByText('No matching published songs.',{exact:true}).waitFor();
 await pickerSearch.fill(title.toUpperCase());
 await workspace.getByLabel('Setlist name').fill('Rehearsal');
 await enterBands();await enterSetlists();
 assert.equal(await workspace.getByLabel('Setlist name').inputValue(),'Rehearsal');
 assert.equal(await workspace.locator('.programme-entry').count(),1,'Switching Library views retains the unsaved draft');
 for(let n=0;n<1;n++){
  await workspace.getByRole('button',{name:'Add '+title+' to running order ('+songs[0].id.slice(0,8)+')',exact:true}).click();
 }
 // Enter in the picker must not submit or publish a named, unsaved draft.
 await pickerSearch.evaluate(input=>input.form.addEventListener('submit',()=>{
  input.dataset.programmeSubmitted='yes';
 },{once:true}));
 await pickerSearch.press('Enter');
 assert.equal(await pickerSearch.getAttribute('data-programme-submitted'),null);
 await workspace.getByText('Unsaved changes',{exact:true}).first().waitFor();
 const saveCalls=()=>bandCalls.filter(type=>type==='SaveBandSetlist'||type==='SaveBandProgramme').length;
 assert.equal(saveCalls(),0);
 await workspace.getByRole('button',{name:'Save setlist',exact:true}).click();
 await workspace.getByText('Save setlist completed.',{exact:true}).waitFor();
 assert.equal(saveCalls(),1);
 await workspace.getByRole('button',{name:'Close editor',exact:true}).click();
 assert.equal(await workspace.getByLabel('Setlist name').count(),0,'Saved programmes can be browsed without an editor');
 const setlistSearch=workspace.getByRole('searchbox',{name:'Search setlists'});
 const programmeCollection=workspace.getByRole('group',{name:'Saved programmes',exact:true});
 const programmeChoice=name=>programmeCollection.getByRole('button',{name:new RegExp('^'+name+'\\b')});
 const selectedProgramme=workspace.getByRole('region',{name:'Selected programme',exact:true});
 await programmeChoice('Rehearsal').click();
 const beforeProgrammeBrowse=bandCalls.length;
 await setlistSearch.fill('not a matching programme');
 await workspace.getByText('No matching setlists.',{exact:true}).waitFor();
 assert.equal(await selectedProgramme.count(),0,'Filtering out a programme hides its commands');
 await setlistSearch.fill('REHEARSAL');
 assert.equal(await programmeChoice('Rehearsal').getAttribute('aria-pressed'),'true');
 assert.equal(bandCalls.length,beforeProgrammeBrowse);
 const legacyPreview=selectedProgramme.locator('.legacy-programme-preview');
 assert.equal(await legacyPreview.getByRole('listitem').count(),2);
 await setlistSearch.fill('');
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
 // A separately imported copy can carry the same revision label but a different sequence.
 zip.file('setlist.json',JSON.stringify({...manifest,songs:[manifest.songs[0]]}));
 const differingCopy=await zip.generateAsync({type:'nodebuffer',compression:'STORE'});
 await offline.locator('input[type=file]').setInputFiles({name:'older-copy.tango-setlist.zip',mimeType:'application/zip',buffer:differingCopy});
 await offline.getByText(/Revision 1 · 1 songs/).waitFor();
 await enterSetlists();
 await workspace.getByText('Offline copy differs from cloud revision 1',{exact:true}).waitFor();
 await enterOffline();
 page.once('dialog',dialog=>dialog.accept());
 await offline.getByRole('button',{name:'Remove archive',exact:true}).click();
 await offline.getByText('Rehearsal',{exact:true}).waitFor({state:'hidden'});
 await enterSetlists();
 corruptSnapshot=false;
 await workspace.getByRole('button',{name:'Make available offline'}).click();
 await workspace.getByText('Verified setlist saved on this device.',{exact:false}).waitFor();
 await workspace.getByText('Saved offline · revision 1',{exact:true}).waitFor();
 await enterOffline();
 await offline.getByText('Rehearsal',{exact:true}).waitFor();
 assert.equal(await offline.getByText(/Revision 1 · 2 songs/).count(),1);
 await enterSetlists();
 await workspace.getByRole('button',{name:'Make available offline'}).click();
 await workspace.getByText('Setlist already saved on this device.',{exact:true}).waitFor();
 await enterOffline();
 await offline.getByText('Rehearsal',{exact:true}).waitFor();
 assert.equal(await offline.getByText('Rehearsal',{exact:true}).count(),1);
 await enterSetlists();
 // A newer cloud revision is not allowed to silently replace the rehearsal copy.
 setlists=[{...setlists[0],revision:2}];
 await workspace.getByRole('button',{name:'Refresh bands and invitations'}).click();
 await workspace.getByText('Offline revision 1 · cloud revision 2',{exact:true}).waitFor();
 await enterOffline();
 assert.equal(await offline.getByText(/Revision 1 · 2 songs/).count(),1);
 await enterSetlists();
 await workspace.getByRole('button',{name:'New setlist',exact:true}).click();
 await workspace.getByLabel('Setlist name').fill('Mixed programme');
 await workspace.getByRole('button',{name:'Add '+title+' to running order ('+songs[0].id.slice(0,8)+')',exact:true}).click();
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
 await workspace.getByRole('button',{name:'Add announcement',exact:true}).click();
 const announcement=workspace.locator('.programme-entry').nth(3);
 await announcement.getByLabel('Title',{exact:true}).fill('Thank the musicians');
 // Reorder the actual occurrence, not the underlying publication.
 await announcement.getByRole('button',{name:'Move song 4 up',exact:true}).click();
 await workspace.locator('.programme-entry').nth(2).getByRole('button',{name:'Move song 3 down',exact:true}).click();
 await workspace.locator('.programme-entry').nth(3).getByLabel('Title',{exact:true}).waitFor();

 // Dirty programme content must survive cancelling a replacement.
 await programmeChoice('Rehearsal').click();
 const legacySet=selectedProgramme;
 await legacySet.getByRole('heading',{name:'Rehearsal',exact:true}).waitFor();
 assert.equal(await workspace.getByLabel('Setlist name').inputValue(),'Mixed programme','Inspecting a saved programme must not replace the draft');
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
 await enterBands();
 if(!await workspace.getByLabel('New band name').isVisible())await workspace.getByText('Create another band',{exact:true}).click();
 await workspace.getByLabel('New band name').fill('Do not create');
 await chooseDiscard(()=>workspace.getByRole('button',{name:'Create band',exact:true}).click());
 await chooseDiscard(()=>workspace.getByRole('button',{name:'Accept invitation',exact:true}).click());
 await enterSetlists();
 const legacyOpen=legacySet.getByRole('button',{name:'Open arrangement for '+title,exact:true}).first();
 const snapshotsBeforeCancel=snapshotRequests.length;
 await chooseDiscard(()=>legacyOpen.click());
 assert.equal(snapshotRequests.length,snapshotsBeforeCancel,'Cancelled legacy open does not fetch the arrangement');
 await workspace.locator('.draft-state').getByText('Unsaved changes',{exact:true}).waitFor();
 await chooseDiscard(()=>workspace.getByRole('button',{name:'Close editor',exact:true}).click());
 assert.equal(bandCalls.length,callsBeforeCancel,'Cancellation makes no server requests');
 assert.equal(await setName.inputValue(),'Mixed programme');
 assert.equal(await piece.getByLabel('Upbeat (beats)').inputValue(),'0.5');
 await workspace.getByRole('button',{name:'Save setlist',exact:true}).click();
 await workspace.getByText('Save setlist completed.',{exact:true}).waitFor();
 const programme=selectedProgramme;
 await programmeChoice('Mixed programme').click();
 await programme.getByRole('heading',{name:'Mixed programme',exact:true}).waitFor();
 await setlistSearch.fill('Rehearsal');
 await programmeChoice('Rehearsal').waitFor();
 assert.equal(await programme.count(),0,'A visible different programme must not inherit the hidden selection');
 await setlistSearch.fill('');
 await programme.getByRole('heading',{name:'Mixed programme',exact:true}).waitFor();
 assert.equal(await programmeChoice('Mixed programme').getAttribute('aria-pressed'),'true');
 await assertProgrammeRows(programme,mixedReview,[title,'Reference vals','Break','Thank the musicians']);
 assert.equal(await programme.getByRole('link',{name:/Original recording/}).getAttribute('href'),'https://www.youtube.com/watch?v=example');
 await programme.getByText('15 minute break',{exact:true}).waitFor();
 assert.equal(await programme.getByRole('button',{name:'Make available offline'}).count(),0,'Do not silently export incomplete mixed programmes');
 await programme.getByRole('button',{name:'Edit setlist',exact:true}).click();
 await setName.fill('Keep this draft when cancelling');
 const richOpen=programme.getByRole('button',{name:'Open arrangement for '+title,exact:true});
 await chooseDiscard(()=>richOpen.click());
 assert.equal(snapshotRequests.length,snapshotsBeforeCancel,'Cancelled rich open does not fetch the arrangement');
 assert.equal(await setName.inputValue(),'Keep this draft when cancelling');
 assert.equal(await piece.getByLabel('Upbeat (beats)').inputValue(),'0.5');
 corruptSnapshot=true;
 await chooseDiscard(()=>richOpen.click(),true);
 await workspace.getByText('Downloaded bytes did not match the published arrangement. Nothing was saved.',{exact:true}).waitFor();
 assert.equal(await setName.inputValue(),'Keep this draft when cancelling','Failed opens preserve the draft even after confirmation');
 corruptSnapshot=false;
 await workspace.getByRole('button',{name:'Save setlist',exact:true}).waitFor();
 await chooseDiscard(()=>richOpen.click(),true);
 await page.getByRole('navigation',{name:'Main work areas'}).waitFor();
 assert.equal(snapshotRequests.at(-1).path,'/api/v1/bands/'+band.id+'/songs/'+songs[0].id+'/snapshot');
 assert.equal(setlists.find(set=>set.name==='Keep this draft when cancelling'),undefined,'Opening a copy never saves the discarded draft');
 await page.getByRole('button',{name:'Tango Arranger home',exact:true}).click();
 await enterLibrary();
 await enterSetlists();
 await bandSelect.selectOption(band.id);
 await workspace.locator('.setlist-context').getByText(band.name,{exact:true}).waitFor();
 const memberContext=await browser.newContext({serviceWorkers:'block'});
 t.after(()=>memberContext.close());
 await memberContext.route('**/*',handle);
 const memberPage=await memberContext.newPage();
 memberPage.setDefaultTimeout(12_000);
 memberMissingPin=true;
 await memberPage.goto(origin+'/#login='+memberToken);
 await memberPage.getByRole('button',{name:'Confirm sign-in'}).click();
 await memberPage.getByRole('button',{name:'Sign out'}).waitFor();
 await memberPage.getByRole('navigation',{name:'Workspace sections'}).getByRole('button',{name:'Library',exact:true}).click();
 await memberPage.getByRole('navigation',{name:'Library views'}).getByRole('button',{name:'Setlists',exact:true}).click();
 const memberBands=memberPage.getByRole('region',{name:'Your setlists'});
 await memberBands.getByRole('group',{name:'Saved programmes',exact:true}).getByRole('button',{name:/^Mixed programme/}).click();
 const memberProgramme=memberBands.getByRole('region',{name:'Selected programme',exact:true});
 await memberProgramme.getByRole('heading',{name:'Mixed programme',exact:true}).waitFor();
 await memberPage.setViewportSize({width:390,height:844});
 const geometry=await memberProgramme.evaluate(detail=>{
  const list=detail.parentElement.querySelector('.band-collection');
  const a=list.getBoundingClientRect(),b=detail.getBoundingClientRect();
  return {listBottom:a.bottom,detailTop:b.top,detailLeft:b.left,detailRight:b.right,viewport:window.innerWidth};
 });
 assert.ok(geometry.detailTop>=geometry.listBottom&&geometry.detailLeft>=0&&geometry.detailRight<=geometry.viewport+1,'Phone uses a stacked, bounded programme detail');
 await memberPage.setViewportSize({width:1280,height:720});
 const memberRows=memberProgramme.getByRole('listitem');
 await memberRows.nth(0).getByText(title,{exact:true}).waitFor();
 assert.equal(missingReview.expected.review.output.review.rows[0].action,'unavailable');
 await memberRows.nth(0).getByText('Arrangement unavailable',{exact:true}).waitFor();
 assert.equal(await memberRows.nth(0).getByRole('button',{name:/Open arrangement for/}).count(),0);
 assert.equal(await memberProgramme.getByRole('button',{name:'Edit setlist',exact:true}).count(),0);
 assert.equal(await memberBands.getByRole('button',{name:'Save setlist',exact:true}).count(),0);
 assert.equal(snapshotRequests.filter(operation=>operation.isMember).length,0,'Programme inspection must not fetch snapshots');
 memberMissingPin=false;
 await memberBands.getByRole('button',{name:'Refresh bands and invitations'}).click();
 await assertProgrammeRows(memberProgramme,mixedReview,[title,'Reference vals','Break','Thank the musicians']);
 await memberProgramme.getByRole('button',{name:'Open arrangement for '+title,exact:true}).click();
 await memberPage.getByRole('navigation',{name:'Main work areas'}).waitFor();
 assert.deepEqual(snapshotRequests.filter(operation=>operation.isMember),[{isMember:true,path:'/api/v1/bands/'+band.id+'/songs/'+songs[0].id+'/snapshot'}]);
 await memberPage.getByRole('button',{name:'Tango Arranger home',exact:true}).click();
 await memberPage.getByRole('navigation',{name:'Workspace sections'}).getByRole('button',{name:'Library',exact:true}).click();
 await memberPage.getByRole('region',{name:'Songs on this device'}).getByRole('button',{name:'arrange '+title,exact:true}).waitFor();
 // A successful explicit save establishes a clean baseline. Clean changes need no confirmation.
 await programmeChoice('Rehearsal').click();
 await legacySet.getByRole('button',{name:'Edit setlist',exact:true}).click();
 assert.equal(await setName.inputValue(),'Rehearsal');
 await setName.fill('Throwaway title');
 const callsBeforeDiscard=bandCalls.length;
 await chooseDiscard(()=>newSetlist.click(),true);
 assert.equal(await setName.inputValue(),'');
 assert.equal(bandCalls.length,callsBeforeDiscard,'Explicit discard is local, never an implicit save');
 await bandSelect.selectOption(otherBand.id);
 await workspace.locator('.setlist-context').getByText('Other orchestra',{exact:true}).waitFor();
 await bandSelect.selectOption(band.id);
 await workspace.locator('.setlist-context').getByText(band.name,{exact:true}).waitFor();
 // The editor opened revision 1. Another publisher saves revision 2 before this draft's explicit save.
 await programmeChoice('Mixed programme').click();
 await programme.getByRole('button',{name:'Edit setlist',exact:true}).click();
 const savedProgramme=setlists.find(set=>set.name==='Mixed programme');
 const publishedSecond={...savedProgramme,revision:2};
 setlists=setlists.map(set=>set.id===savedProgramme.id?publishedSecond:set);
 await setName.fill('My revised programme');
 await piece.getByLabel('Upbeat (beats)').fill('0.75');
 await workspace.getByRole('button',{name:'Save setlist',exact:true}).click();
 const conflict=workspace.getByRole('group',{name:'Setlist revision conflict'});
 await conflict.waitFor();
 assert.equal(await setName.inputValue(),'My revised programme');
 assert.equal(await piece.getByLabel('Upbeat (beats)').inputValue(),'0.75');
 assert.equal(await workspace.getByRole('button',{name:'Retry band action',exact:true}).count(),0);
 assert.equal(await workspace.getByRole('button',{name:'Save setlist',exact:true}).isDisabled(),true);
 assert.equal(programmeWrites.at(-1).payload.setlistId,savedProgramme.id);
 assert.equal(programmeWrites.at(-1).expectedRevision,1);
 await workspace.getByRole('button',{name:'Refresh bands and invitations'}).click();
 await programme.getByText(/revision 2/).waitFor();
 assert.equal(await piece.getByLabel('Upbeat (beats)').inputValue(),'0.75','Refresh must not replace the local draft');
 const refusedWriteCount=programmeWrites.length;
 await setName.press('Enter');
 assert.equal(programmeWrites.length,refusedWriteCount,'Implicit submit must not create a replacement copy');
 loseCopyAcknowledgement=true;
 await conflict.getByRole('button',{name:'Save draft as a new setlist',exact:true}).click();
 const pendingRetry=workspace.locator('.band-pending').filter({hasText:'Unacknowledged action'});
 await pendingRetry.waitFor();
 await workspace.getByText('The band request could not be completed. Local songs are unchanged.',{exact:true}).waitFor();
 const sentAsCopy=programmeWrites.at(-1);
 assert.notEqual(sentAsCopy.payload.setlistId,savedProgramme.id);
 assert.equal(sentAsCopy.expectedRevision,0);
 assert.equal(setlists.find(set=>set.id===savedProgramme.id),publishedSecond);
 await pendingRetry.getByRole('button',{name:/Retry/}).click();
 await workspace.getByText('Save setlist completed.',{exact:true}).waitFor();
 assert.deepEqual(programmeWrites.at(-1),sentAsCopy,'Retry an uncertain save using the same operation and identity');
 assert.equal(setlists.filter(set=>set.name==='My revised programme').length,1);
 assert.equal(setlists.find(set=>set.id===savedProgramme.id),publishedSecond);
 // An older deployed backend falls back to simple lists without offering rich editing.
 legacyBackend=true;
 await workspace.getByRole('button',{name:'Refresh bands and invitations'}).click();
 await programmeChoice('Rehearsal').click();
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
 assert.equal(await panel.getByText(title+' · revision 1').count(),0);
 await panel.getByRole('textbox',{name:'Email'}).fill('test@example.test');
 await panel.getByRole('button',{name:'Request sign-in link'}).click();
 await panel.getByText('If this email has an invitation, a sign-in link may arrive shortly.').waitFor();
 assert.deepEqual(calls.slice(-2),['/api/v1/auth/logout','/api/v1/auth/request']);
 await page.reload();
 const homeBrand=page.getByRole('button',{name:'Tango Arranger home',exact:true});
 await main.or(homeBrand).first().waitFor();
 if(!await main.isVisible())await homeBrand.click();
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
