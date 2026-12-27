const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{const {gm,players:[p],H,code}=await S.setupSession({worldMode:'classic',screen:{primary:true}});try{
 await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
 await p.waitForFunction(()=>document.getElementById('scene-shell').open);const f=p.frameLocator('#scene-frame');await f.locator('#scene-awaiting').waitFor({state:'visible'});assert.equal(await f.locator('.scene-play').isVisible(),false);
 await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>H.store['sessions/'+code].doc.partyPos?.name==='Вайтран');
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});await f.locator('#scene-city-enter').click();await f.locator('.cell.current').waitFor();
 assert.equal(await f.locator('#scene-select').inputValue(),'live');assert.equal(await f.locator('#scene-select option:not([value=live]):not(:disabled)').count(),0);
 const old=await p.evaluate(()=>({pos:CloudSync.sceneSnapshot().pos,gold:document.getElementById('char-gold').value}));
 await p.reload();await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.pos&&document.getElementById('scene-shell').open);await f.locator('.cell.current').waitFor();
 await p.locator('#scene-close').click();await p.waitForFunction(()=>!document.getElementById('scene-shell').open);
 await p.reload();await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.pos);assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),false);
 await p.locator('#scene-preview').click();await f.locator('.cell.current').waitFor();await f.locator('[data-cell="3_9"]').click();
 await p.locator('#scene-close').click();assert.deepEqual(await p.evaluate(()=>({pos:CloudSync.sceneSnapshot().pos,gold:document.getElementById('char-gold').value})),old);
 // Simulate the character sheet finishing before the live session snapshot.
 await p.evaluate(()=>{window.originalSceneSessionData=CloudSync.getSessionData;CloudSync.getSessionData=()=>null;window.dispatchEvent(new Event('mare-scene-state-changed'));});
 await p.locator('#scene-entry').click();assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),false);
 await p.evaluate(()=>{CloudSync.getSessionData=window.originalSceneSessionData;window.dispatchEvent(new Event('mare-scene-state-changed'));});
 await f.locator('.cell.current').waitFor();assert.equal(await f.locator('#scene-select').inputValue(),'live');await gm.evaluate(()=>GmGrid.disableScene());await f.locator('#scene-awaiting').waitFor({state:'visible'});
 assert.equal(await f.locator('.scene-play').isVisible(),false);await f.locator('#scene-wait-return').click();await p.waitForFunction(()=>!document.getElementById('scene-shell').open);assert.deepEqual(H.issues,[]);
 console.log('PASS classic real primary waiting, live city auto after reload, explicit reserve persisted, isolated training and closing');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
