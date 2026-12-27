const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{const {gm,players:[p],H,code}=await S.setupSession({worldMode:'individual'});try{
 await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-city-enter').click();await f.locator('.cell.current').waitFor();
 const dock=p.locator('#scene-sheet-dock'),open=async name=>{assert.equal(await p.evaluate(name=>MareSceneDock.openReference(name),name),true);await dock.waitFor({state:'visible'});};
 await open('trade');assert.equal(await dock.locator('#trade-panel').isVisible(),true);assert.equal(await dock.locator('#player-inventory-list').isVisible(),false);await p.locator('#scene-sheet-dock-back').click();
 await open('orders');assert.equal(await dock.locator('#craft-orders-list').evaluate(e=>!e.closest('[data-scene-dock-hide]')),true);assert.equal(await dock.locator('#trade-panel').isVisible(),false);assert.equal(await dock.locator('#player-inventory-list').isVisible(),false);await p.locator('#scene-sheet-dock-back').click();
 await open('inventory');assert.equal(await dock.locator('#player-inventory-list').isVisible(),true);assert.equal(await dock.locator('#trade-panel').isVisible(),false);await p.locator('#scene-sheet-dock-back').click();
 await open('group');assert.equal(await dock.locator('#ooc-input').isVisible(),true);assert.equal(await dock.locator('#attack-target-select').isVisible(),false);await p.locator('#scene-sheet-dock-back').click();
 await p.locator('#scene-close').click();await p.waitForFunction(()=>!document.getElementById('scene-shell').open);assert.equal(await p.locator('#tab5 [data-scene-dock-hide],#tab6 [data-scene-dock-hide]').count(),0);assert.deepEqual(H.issues,[]);
 console.log('PASS focused native docks, relevant controls only, no duplicate DOM or hidden reserve controls');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
