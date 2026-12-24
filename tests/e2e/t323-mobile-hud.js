const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession({players:[{uid:'p1',name:'Проверка телефона',race:'nord',sign:'warrior',stats:{str:16,dex:12,con:14,int:10,wis:10,cha:10}}]});
 try{
  await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{finishCreation();activeTimedEffects.push({id:'hud-proof',name:'Проверка эффекта',effectName:'Проверка эффекта',turnsRemaining:3});updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('город',()=>H.store['sessions/'+code].doc.partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);
  await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return CloudSync.actCityScene({action:'enter',id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,sessionKey:v.sessionKey,positionRev:v.positionRev});});
  await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='whiterun-city'&&CloudSync.sceneSnapshot()?.pos);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame'),panel=f.locator('#scene-look-panel'),detail=f.locator('#mobile-details-toggle');
  await f.locator('.cell.current').waitFor();await f.locator('[data-mobile-art][data-art-ready=true]').waitFor();
  const pos=await f.locator('.cell.current').getAttribute('data-cell');
  const metrics=()=>f.locator('body').evaluate(()=>{const v=document.querySelector('#scene-viewport').getBoundingClientRect(),h=innerHeight,w=innerWidth;return {w,h,mapHeight:v.height,mapWidth:v.width,mapTop:v.top,overflow:document.documentElement.scrollWidth>w,actions:[...document.querySelectorAll('button[data-action]')].map(e=>{const r=e.getBoundingClientRect();return {name:e.dataset.action,w:r.width,h:r.height,visible:r.width>0&&r.height>0&&r.top>=0&&r.bottom<=h+1&&r.right<=w+1}}),hp:document.querySelector('#mobile-hp').textContent,mp:document.querySelector('#mobile-mp').textContent};});
  const m=await metrics();assert(m.mapHeight>=340,JSON.stringify(m));assert(!m.overflow);assert(m.actions.every(x=>x.visible&&x.h>=44&&x.w>=44),JSON.stringify(m.actions));
  assert.equal(m.actions.length,7);assert.equal(m.hp,await f.locator('#hud-hp-text').textContent().then(s=>s.replace(/ /g,'')));assert.equal(m.mp,await f.locator('#hud-mp-text').textContent().then(s=>s.replace(/ /g,'')));
  assert.match(await f.locator('#mobile-effects').textContent(),/1/);
  assert.match(await f.locator('#mobile-world').textContent(),/День/);assert(await f.locator('#scene-minimap').isHidden());
  await p.screenshot({path:path.join(__dirname,'out','mobile-hud390.png')});
  await detail.click();await f.locator('#scene-world-details').waitFor({state:'visible'});assert.equal(await detail.getAttribute('aria-expanded'),'true');
  assert.match(await f.locator('#scene-effects-list').textContent(),/Проверка эффекта.*3/);assert.match(await f.locator('#mobile-map-note').textContent(),/Карта владения/);
  assert.equal((await metrics()).mapHeight,m.mapHeight);assert(await f.locator('#scene-minimap').isHidden());
  await p.screenshot({path:path.join(__dirname,'out','mobile-hud390-details.png')});
  await detail.click();assert(await f.locator('#scene-world-details').isHidden());assert.equal(await detail.getAttribute('aria-expanded'),'false');
  await detail.click();await f.locator('[data-action=character]').click();await f.locator('#scene-character').waitFor();assert(await f.locator('#scene-world-details').isHidden());await f.locator('#scene-panel-close').click();
  for(const [action,title] of [['inventory','Инвентарь'],['spells','Книга заклинаний'],['favorites','Избранные заклинания'],['attack','Атака'],['social','Общение'],['quests','Журнал заданий']]){
    await f.locator('[data-action='+action+']').click();await panel.waitFor();assert.equal(await f.locator('#scene-look-title').textContent(),title);await f.locator('#scene-look-close').click();
  }
  await f.locator('#scene-fit').click();await f.locator('#scene-zoom-in').click();await f.locator('#scene-center').click();assert.equal(await f.locator('.cell.current').getAttribute('data-cell'),pos);
  await p.setViewportSize({width:360,height:800});const m360=await metrics();assert(!m360.overflow&&m360.mapHeight>=300&&m360.actions.every(x=>x.visible&&x.h>=44&&x.w>=44),JSON.stringify(m360));await p.screenshot({path:path.join(__dirname,'out','mobile-hud360.png')});
  await p.setViewportSize({width:1440,height:900});const desk=await metrics();assert(!desk.overflow&&desk.actions.every(x=>x.visible));assert(await detail.isHidden());assert(await f.locator('#scene-world-details .world-clock').isVisible());await p.screenshot({path:path.join(__dirname,'out','mobile-hud-desktop.png')});
  console.log(JSON.stringify({m,m360,desk}));assert.deepEqual(H.issues,[]);
  console.log('PASS compact mobile status and all 7 action panels, current HP/MP/effects, map permission, fit/zoom, 360px and desktop');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
