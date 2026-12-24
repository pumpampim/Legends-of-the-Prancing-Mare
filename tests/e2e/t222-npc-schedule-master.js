const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'}]});const read=()=>H.store['sessions/'+code].doc,npcPath='sessions/'+code+'/npcState/world';const id='npc-4bfef109ad68';
try{
 for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
 await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('party arrived',()=>read().partyPos?.name==='Вайтран');
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
 for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return CloudSync.actCityScene({action:'enter',sessionKey:v.sessionKey,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,positionRev:v.positionRev});});await p.locator('#scene-entry').click();}
 const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame');await f1.locator('.cell.current').waitFor();await f2.locator('.cell.current').waitFor();
 const old=JSON.stringify(read().cityScenes.whiterun.positions);
 const checks=await gm.evaluate(()=>{const S=MareNpcSchedule,C=MareNpcCatalog,n=C.get('npc-4bfef109ad68'),b=C.get('npc-5e1d99a6051b');return {defaults:Object.keys(S.defaults).length,night:S.contains(30,960,60),edge:S.contains(60,960,60),all:S.contains(60,0,0),open:S.effective(n,480).available,closed:S.effective(n,1200).available,unknown:S.effective(n,null).available,evening:S.effective(b,21*60).sceneId,day:S.effective(b,12*60).sceneId};});
 assert.equal(checks.defaults,275);assert.equal(checks.night,true);assert.equal(checks.edge,false);assert.equal(checks.all,true);assert.equal(checks.open,true);assert.equal(checks.closed,false);assert.equal(checks.unknown,null);assert.equal(checks.evening,'whiterun-city');assert.equal(checks.day,'whiterun-belethor');
 await gm.waitForFunction(()=>document.getElementById('gg-npc-status').textContent.includes('подключена'));
 const select=async()=>gm.evaluate(id=>{const el=document.getElementById('gg-npc-select');el.value=id;el.dispatchEvent(new Event('change'));},id);
 await select();await gm.evaluate(()=>{const el=document.getElementById('gg-city-point');el.value='market';el.dispatchEvent(new Event('change'));document.getElementById('gg-npc-move').click();});
 await S.until('переставлен NPC',()=>H.store[npcPath]?.doc?.overrides?.[id]?.position?.sceneId==='whiterun-city');
 await f1.locator('[data-npc-id="'+id+'"]').waitFor();await f2.locator('[data-npc-id="'+id+'"]').waitFor();
 await select();await gm.evaluate(()=>{document.getElementById('gg-npc-from').value='16:00';document.getElementById('gg-npc-to').value='01:00';document.getElementById('gg-npc-save').click();});
 await S.until('часы сохранены',()=>H.store[npcPath]?.doc?.overrides?.[id]?.hours?.from===960);
 await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({clockMinute:30,timePeriod:'Ночь'}),code);
 await f1.locator('[data-npc-id="'+id+'"]').waitFor();await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.clockMinute===30);
 await f1.locator('[data-npc-id="'+id+'"]').evaluate(el=>el.click());await f1.locator('#scene-npc-card').waitFor();
 assert.match(await f1.locator('#scene-npc-hours').textContent(),/16:00–01:00/);
 await gm.evaluate(()=>{document.getElementById('gg-npc-hidden').checked=true;document.getElementById('gg-npc-save').click();});
 await f1.locator('[data-npc-id="'+id+'"]').waitFor({state:'detached'});await f2.locator('[data-npc-id="'+id+'"]').waitFor({state:'detached'});
 assert.equal(JSON.stringify(read().cityScenes.whiterun.positions),old);
 await select();await gm.evaluate(()=>document.getElementById('gg-npc-reset').click());await S.until('сброс NPC',()=>!H.store[npcPath]?.doc?.overrides?.[id]);
 assert.equal(JSON.stringify(read().cityScenes.whiterun.positions),old);assert.deepEqual(H.issues,[]);
 console.log('PASS 275 source schedules, midnight/exact endpoints, same shared clock, master move/hide/hours/reset seen by two players, no hero writes');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
