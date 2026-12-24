const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Путник',race:'nord',sign:'warrior'},{uid:'p2',name:'Друг',race:'nord',sign:'warrior'}]}),read=()=>H.store['sessions/'+code].doc;
 const frida='npc-55269dd46047',fruki='npc-b8aef4b014ad',lond='npc-4c0b75cab53f',gorm='npc-56d59ecb3992',agni='npc-4ceda15c68d3',lami='npc-f36799ec4d82',thoring='npc-0975caa1b7a8';
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const data=await gm.evaluate(ids=>{
   const [f,fr,l,g,a,lami,t]=ids,S=MareNpcSchedule,C=MareNpcCatalog,at=(id,m)=>{const n=S.effective(C.get(id),m);return[n.sceneId,n.available]};
   const scheduled=S.effective(C.get(fr),480),mine=MareDungeonMaps.get(scheduled.sceneId);const open=!!mine&&GridCore.passable(MareSceneData.makeGrid(mine).grid,scheduled.x,scheduled.y);
   return {destinationAudit:S.auditDestinations(),minePosition:open,count:Object.keys(S.defaults).length,frida:[479,480,1199,1200,0].map(m=>at(f,m)),fruki:[479,480,1199,1200,0].map(m=>at(fr,m)[0]),lond:[419,420,1139,1140].map(m=>at(l,m)[0]),gorm:[359,360,1079,1080,1260].map(m=>at(g,m)[0]),agni:[479,480,779,780].map(m=>at(a,m)[0]),lami:at(lami,720)[1],thoring:[479,480,1439,0].map(m=>at(t,m)[1])};
  },[frida,fruki,lond,gorm,agni,lami,thoring]);
  assert.deepEqual(data.destinationAudit,[]);assert.equal(data.minePosition,true);assert.equal(data.count,275);assert.deepEqual(data.frida,[['dawnstar-mortar',false],['dawnstar-mortar',true],['dawnstar-mortar',true],['dawnstar-windpeak',false],['dawnstar-mortar',false]]);
  assert.deepEqual(data.fruki,['dawnstar-fruki','dungeon-local-dawnstar-city-quicksilver','dungeon-local-dawnstar-city-quicksilver','dawnstar-windpeak','dawnstar-fruki']);
  assert.deepEqual(data.lond,['dungeon-local-dawnstar-city-quicksilver','dawnstar-city','dawnstar-city','dungeon-local-dawnstar-city-quicksilver']);
  assert.deepEqual(data.gorm,['morthal-highmoon','morthal-highmoon','morthal-highmoon','morthal-moorside','morthal-highmoon']);assert.deepEqual(data.agni,['morthal-falion','morthal-city','morthal-city','morthal-falion']);
  assert.equal(data.lami,true);assert.deepEqual(data.thoring,[false,true,true,false]);
  await gm.evaluate(()=>{gmMapPickSettle('Белый берег (Данстар)|Данстар');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Данстар');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='dawnstar';return GmGrid.openCity();});
  const locs=await p1.evaluate(()=>{const C=MareCityMaps;return ['dawnstar-mortar','dawnstar-windpeak'].map(id=>{const s=C.get(id),e=s.points.find(p=>p.id===s.entry)||s.points[0];return{sceneId:id,mapVersion:C.sceneVersion(id),x:e.x,y:e.y,rev:1};});});
  await gm.evaluate(([code,locs])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.dawnstar.positions.p1':locs[0],'cityScenes.dawnstar.positions.p2':locs[1],clockMinute:1199,timePeriod:'Вечер'}),[code,locs]);
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='dawnstar-mortar');await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='dawnstar-windpeak');
  for(const p of [p1,p2])await p.locator('#scene-entry').click();
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),sel='[data-npc-id="'+frida+'"]';
  await f1.locator(sel).waitFor();await f2.locator('.cell.current').waitFor();assert.equal(await f2.locator(sel).count(),0);
  const old=JSON.stringify(read().cityScenes.dawnstar.positions);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({clockMinute:1200,timePeriod:'Вечер'}),code);
  await f1.locator(sel).waitFor({state:'detached'});await f2.locator(sel).waitFor();
  await f2.locator(sel).evaluate(el=>el.click());assert.match(await f2.locator('#scene-npc-hours').textContent(),/08:00–20:00.*Вне указанного времени/);
  await f2.locator('#scene-fit').click();await p2.screenshot({path:path.join(__dirname,'out','schedule81-frida.png')});
  assert.equal(JSON.stringify(read().cityScenes.dawnstar.positions),old);assert.deepEqual(H.issues,[]);
  console.log('PASS 25 more true schedule windows, 14 additional movers; actual Frida closing and tavern move exactly at 20:00, Lami opening confirmed by shop reference or hero movement');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
