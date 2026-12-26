const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],code,H}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Путник'},{uid:'p2',name:'Спутник'}]}),party=()=>H.store['sessions/'+code].doc;
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);window.stForceSave();});
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});await gm.evaluate(()=>{document.getElementById('clock-start').value='12:00';return gmStartClock();});await S.until('time',()=>party().clockMinute===720);
  const positions=await p.evaluate(()=>{const city=MareCitySession.validCity('whiterun'),s=MareCityMaps.get(city.root),pt=s.points.find(q=>q.id===s.entry),n=MareNpcSchedule.effective(MareNpcCatalog.get('npc-047cb309dcea'),720),g=MareCityMaps.grid(n.sceneId);let near;for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(!near&&GridCore.passable(g,x,y)&&GridCore.feet({x,y},n)===5&&GridCore.losFigures(g,{x,y},n))near={sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1};return {gate:{sceneId:s.id,mapVersion:MareCityMaps.sceneVersion(s.id),x:pt.x,y:pt.y,rev:1},near};});assert(positions.near);
  await gm.evaluate(([code,q])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':q.gate,'cityScenes.whiterun.positions.p2':q.near}),[code,positions]);for(const a of [p,k])await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);
  // Real pending requests in different categories are routed into one inbox.
  await p.evaluate(()=>{Math.random=()=>.99;const v=CloudSync.sceneSnapshot();return CloudSync.rollWildernessDie({sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,cityId:v.cityId,sceneId:v.sceneId,attemptId:'forage-world-ui-1234567'});});
  await p.waitForFunction(()=>restState.forage?.pool===12);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.wilderness-card').waitFor();
  await p.setViewportSize({width:1440,height:900});await p.screenshot({path:path.join(__dirname,'out','world-wilderness-desktop.png')});
  await f.locator('#scene-wilderness-count').fill('3');await f.locator('#scene-wilderness-count').focus();await f.locator('#scene-wilderness-count').evaluate(e=>{window.savedCountElement=e;});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({'participants.p1.curHp':90}),code);
  await p.waitForTimeout(1200);assert(await f.locator('#scene-wilderness-count').evaluate(e=>e===window.savedCountElement&&e.value==='3'));
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(250);await p.screenshot({path:path.join(__dirname,'out','world-wilderness-mobile.png')});
  const metric=await f.locator('.wilderness-card').evaluate(e=>({width:e.getBoundingClientRect().width,scroll:e.scrollWidth,client:e.clientWidth,buttons:[...e.querySelectorAll('button')].map(b=>b.getBoundingClientRect().height),map:document.getElementById('scene-viewport').getBoundingClientRect().height,overflow:document.documentElement.scrollWidth>innerWidth+2}));
  assert(metric.map>=140,JSON.stringify(metric));assert(metric.scroll<=metric.client+2&&!metric.overflow,JSON.stringify(metric));assert(metric.buttons.every(h=>h>=40),JSON.stringify(metric));
  await f.locator('[data-wilderness=gather]').click();await S.until('outing pending',()=>party().wildernessRequests?.length===1);
  await k.locator('#scene-entry').click();await k.setViewportSize({width:390,height:844});const n=k.frameLocator('#scene-frame');await n.locator('[data-npc-id=npc-047cb309dcea]').evaluate(e=>e.click());await n.locator('#scene-npc-distance').waitFor();await k.screenshot({path:path.join(__dirname,'out','world-resident-mobile.png')});
  const npcMetric=await n.locator('#scene-npc-card').evaluate(e=>({w:e.getBoundingClientRect().width,client:e.clientWidth,scroll:e.scrollWidth,buttons:[...e.querySelectorAll('.npc-card-actions button:not([hidden]),#scene-npc-theft:not([hidden])')].map(b=>b.getBoundingClientRect().height)}));assert(npcMetric.scroll<=npcMetric.client+2&&npcMetric.buttons.every(h=>h>=40),JSON.stringify(npcMetric));
  await n.locator('#scene-npc-talk').click();await n.getByRole('button',{name:'Спросить, есть ли подработка'}).click();await S.until('job pending',()=>party().npcJobRequests?.length===1);
  await gm.evaluate(()=>openGmTab('combat'));await gm.locator('#gm-inbox-btn').click();const items=await gm.locator('#gm-inbox-menu').innerText();assert.match(items,/Просьбы о работе/);assert.match(items,/Вылазки за город/);
  await gm.locator('#gm-inbox-menu').getByRole('button',{name:/Просьбы о работе/}).click();await gm.locator('#gm-world-requests-panel').waitFor();assert.equal(await gm.locator('#gm-inbox-menu').isVisible(),false);
  const id=party().npcJobRequests[0].id,field=gm.locator('[data-job-id="'+id+'"][data-job-field=wage]');await field.fill('37');await field.focus();await field.evaluate(e=>{window.savedJobInput=e;});
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({currentWeather:'rain'}),code);await gm.waitForTimeout(500);
  assert(await field.evaluate(e=>e===window.savedJobInput&&e.value==='37'&&document.activeElement===e));
  await gm.setViewportSize({width:1440,height:900});await gm.locator('#gm-world-requests-panel').scrollIntoViewIfNeeded();await gm.screenshot({path:path.join(__dirname,'out','world-master-queue-desktop.png')});
  await gm.setViewportSize({width:390,height:844});await gm.locator('#gm-world-requests-panel').scrollIntoViewIfNeeded();await gm.screenshot({path:path.join(__dirname,'out','world-master-queue-mobile.png')});assert.equal(await gm.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
  assert.match(await gm.locator('#gm-world-requests-summary').innerText(),/Ожидает решения: 2/);assert.deepEqual(H.issues,[]);
  console.log('PASS existing inbox routes new jobs and outings, stable controls on live snapshots, mobile map usable and no horizontal overflow, desktop/mobile screenshots');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
