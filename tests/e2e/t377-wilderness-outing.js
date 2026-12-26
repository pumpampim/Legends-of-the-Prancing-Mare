const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p,k],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Сборщик',race:'nord'},{uid:'p2',name:'Спутник',race:'nord'}]});
 const party=()=>H.store['sessions/'+code].doc,sheet=u=>H.store['characters/'+u].doc,pack=u=>sheet(u).inventory||[];
 try{
  for(const a of [p,k])await a.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);window.stForceSave();});
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  const positions=await p.evaluate(()=>{const city=MareCitySession.validCity('whiterun'),s=MareCityMaps.get(city.root),pt=s.points.find(q=>q.id===s.entry),g=MareCityMaps.grid(s.id),G=GridCore,near=[],far=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)){const q={sceneId:s.id,mapVersion:MareCityMaps.sceneVersion(s.id),x,y,rev:1};if(G.feet(q,pt)<=5&&G.losFigures(g,q,pt))near.push(q);if(G.feet(q,pt)>20)far.push(q);}return {near:near[0],far:far[0]};});assert(positions.near&&positions.far);
  await gm.evaluate(([code,q])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':q.near,'cityScenes.whiterun.positions.p2':q.far,clockMinute:720,timePeriod:'День'}),[code,positions]);
  for(const a of [p,k])await a.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);
  const old=await k.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,cityId:v.cityId,sceneId:v.sceneId,attemptId:'outing-far-player-1234567',kind:'gather',count:1};});
  await assert.rejects(k.evaluate(c=>CloudSync.requestWilderness(c),old),/выходу/);
  await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('#scene-wilderness-roll').waitFor();
  await p.evaluate(()=>Math.random=()=>.99);await f.locator('#scene-wilderness-roll').click();await S.until('real daily roll',()=>sheet('p1').restState?.forage?.pool===12);assert.equal(sheet('p1').restState.forage.rolls,1);
  await f.locator('[data-wilderness=gather]:enabled').waitFor();await f.locator('#scene-wilderness-count').fill('2');
  const before=JSON.stringify(pack('p1')),other=JSON.stringify(pack('p2')),start=party().clockMinute;
  await f.locator('[data-wilderness=gather]').click();await S.until('pending outing',()=>party().wildernessRequests?.length===1);const r=party().wildernessRequests[0];assert.equal(r.status,'pending');assert.equal(r.count,2);assert.equal(sheet('p1').restState.forage.pool,12);assert.equal(party().clockMinute,start);assert.equal(JSON.stringify(pack('p1')),before);
  await gm.locator('[data-outing-approve="'+r.id+'"]').waitFor({state:'attached'});
  const results=await gm.evaluate(id=>Promise.all([resolveWilderness(id,true,30),resolveWilderness(id,true,30)]),r.id);assert.equal(results.filter(Boolean).length,1);
  await S.until('time+loot+attempts atomically',()=>party().wildernessRequests[0].status==='done'&&party().clockMinute===750&&sheet('p1').restState?.forage?.pool===10);
  const done=party().wildernessRequests[0];assert(done.loot.length>0);assert.equal(done.minutes,30);assert.equal(sheet('p1').restState.acts.gather,2);assert.notEqual(JSON.stringify(pack('p1')),before);assert.equal(JSON.stringify(pack('p2')),other);
  await k.waitForFunction(()=>CloudSync.getSessionData()?.clockMinute===750);
  await f.locator('#scene-wilderness-result').filter({hasText:'30 мин.'}).waitFor();await p.reload();await p.waitForFunction(()=>restState.forage?.pool===10&&CloudSync.getSessionData()?.clockMinute===750);
  // The other two activities use the same actual pool and master clock.
  const next=await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {sessionKey:v.sessionKey,id:v.id,rev:v.rev,positionRev:v.positionRev,cityId:v.cityId,sceneId:v.sceneId};});
  const hunt=await p.evaluate(c=>CloudSync.requestWilderness(c),{...next,attemptId:'outing-hunt-1234567',kind:'hunt',count:1});
  await assert.rejects(p.evaluate(c=>CloudSync.requestWilderness(c),{...next,attemptId:'outing-pending-1234567',kind:'fish',count:1}),/ожидает|ждёт/);
  assert.equal(await gm.evaluate(id=>resolveWilderness(id,true,60),hunt.id),true);await S.until('hunt time and pool',()=>party().clockMinute===810&&sheet('p1').restState.forage.pool===9);
  await p.waitForFunction(()=>CloudSync.getSessionData()?.clockMinute===810&&restState.forage?.pool===9);
  const fish=await p.evaluate(c=>CloudSync.requestWilderness(c),{...next,attemptId:'outing-fish-1234567',kind:'fish',count:1});
  assert.equal(await gm.evaluate(id=>resolveWilderness(id,true,30),fish.id),true);await S.until('fish time and pool',()=>party().clockMinute===840&&sheet('p1').restState.forage.pool===8);
  await p.waitForFunction(()=>CloudSync.getSessionData()?.clockMinute===840&&restState.forage?.pool===8);
  const rejected=await p.evaluate(c=>CloudSync.requestWilderness(c),{...next,attemptId:'outing-cancel-1234567',kind:'fish',count:2});assert.equal(await gm.evaluate(id=>resolveWilderness(id,false,0),rejected.id),true);
  assert.equal(party().clockMinute,840);assert.equal(sheet('p1').restState.forage.pool,8);
  const pools=await p.evaluate(()=>{const W=MareWildernessRules,day=W.herbPool('Лес','Фолкрит','День',true),night=W.herbPool('Лес','Фолкрит','Ночь',false);return {day:day.every(n=>!W.INGREDIENT_CORPSE_ONLY.has(n)&&!W.WINTER_UNAVAILABLE_INGREDIENTS.has(n)&&!W.NIGHT_ONLY_INGREDIENTS.has(n)&&!window.fishNames.has(n)),night:night.some(n=>W.NIGHT_ONLY_INGREDIENTS.has(n)),cold:W.water('Горы','Винтерхолд')};});assert.deepEqual(pools,{day:true,night:true,cold:'freezing'});assert.deepEqual(H.issues,[]);
  const oldMap=await p.evaluate(()=>{playerMapHold='Хьялмарк (Морфал)';window.renderHoldWildlife();window.toggleHoldFish(true);return {hjal:holdWaters(playerMapHold),winter:holdWaters('Винтерхолд'),plants:document.getElementById('player-map-wildlife').textContent.includes(MareWildernessRules.INGREDIENT_HOLD_TAGS[playerMapHold][0]),fish:document.getElementById('player-map-fish').textContent.trim().length>0};});assert.deepEqual(oldMap,{hjal:['lake','freezing'],winter:['freezing'],plants:true,fish:true});assert.deepEqual(H.issues,[]);
  console.log('PASS gate proximity, real k12 shared pool, batch approval exactly once, actual gather loot and shared clock, other player unaffected, reload, seasonal and regional filters');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
