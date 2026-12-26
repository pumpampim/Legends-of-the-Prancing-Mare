const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Путник'}]});
 try{
  await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);window.stForceSave();});
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await gm.evaluate(()=>{document.getElementById('clock-start').value='12:00';return gmStartClock();});
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.mode==='city');
  await p.setViewportSize({width:390,height:844});await p.locator('#scene-entry').click();
  const frame=p.frameLocator('#scene-frame'),dock=p.locator('#scene-sheet-dock');
  await frame.locator('[data-action=social]').click();await frame.getByRole('button',{name:'Открыть календарь'}).click();await dock.locator('#calendar-list').waitFor();
  assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);assert.ok((await dock.locator('#calendar-today-widget').innerText()).trim());assert.equal(await dock.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
  await p.keyboard.press('Escape');await dock.waitFor({state:'hidden'});assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);assert.equal(await p.locator('#tab11').evaluate(e=>e.closest('#scene-shell')===null),true);
  await frame.locator('[data-action=quests]').click();await frame.getByRole('button',{name:'Полный журнал и гильдии'}).click();await dock.locator('#quest-list').waitFor();assert.equal(await dock.locator('#guild-panel-player').count(),1);assert.equal(await dock.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
  await dock.locator('#scene-sheet-dock-back').click();await dock.waitFor({state:'hidden'});assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);
  assert.equal(await p.locator('#tab15').evaluate(e=>e.closest('#scene-shell')===null),true);assert.equal(await p.locator('#scene-frame').evaluate(e=>e.inert),false);assert.deepEqual(H.issues,[]);
  console.log('PASS actual calendar and quest/guild panel in current map, mobile, Escape returns to map, original DOM restored');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
