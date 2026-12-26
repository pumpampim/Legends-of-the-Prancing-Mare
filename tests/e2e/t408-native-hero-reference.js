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
  await frame.locator('#scene-city-enter').click();await frame.locator('.cell.current').waitFor();await frame.locator('#scene-character-btn').click();
  for(const [kind,id] of [['hero','st-hero-s-str'],['perks','skills-container'],['diary','diary-new-title']]){await frame.locator('[data-hero-reference="'+kind+'"]').click({timeout:15000});await dock.locator('#'+id).waitFor({timeout:15000});assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);assert.equal(await p.locator('#scene-frame').evaluate(e=>e.inert),true);if(kind==='hero'){await dock.locator('#st-hero-edit').click();await dock.locator('#stat-str').waitFor();await dock.locator('#st-hero-edit').click();}if(kind==='diary'){await dock.locator('#diary-new-title').fill('Из карты');await dock.locator('#diary-new-text').fill('Запись');await dock.getByRole('button',{name:'+ Добавить запись'}).click();await dock.locator('#diary-list input[value="Из карты"]').waitFor();await S.until('diary saved',()=>H.store['characters/p1']?.doc.diary?.some(x=>x.title==='Из карты'));}await dock.locator('#scene-sheet-dock-back').click();await dock.waitFor({state:'hidden'});assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);}
  await p.locator('#scene-close').click();await p.reload();await p.waitForFunction(()=>CloudSync.isDataReady()&&playerDiary.some(x=>x.title==='Из карты'));assert.equal(await p.evaluate(()=>playerDiary.filter(x=>x.title==='Из карты').length),1);assert.deepEqual(H.issues,[]);console.log('PASS city mobile hero sheet, perk tree and personal diary on map, one saved note after reload');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
