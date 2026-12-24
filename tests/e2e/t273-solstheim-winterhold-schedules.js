const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Путник',race:'nord',sign:'warrior'},{uid:'p2',name:'Друг',race:'nord',sign:'warrior'}]}),read=()=>H.store['sessions/'+code].doc;
 const fethis='npc-2622b4470b5b',garyn='npc-b863067cb49f',glover='npc-6ae33213e13c',ranmir='npc-10ffd903096d',varona='npc-c6bb8dead2ec',eleneya='npc-be2aa7c1b71d',storn='npc-42dfb97bb00c',bral='npc-4032743447c2';
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const data=await gm.evaluate(ids=>{
   const [f,g,gl,r,v,e,st,b]=ids,S=MareNpcSchedule,C=MareNpcCatalog,at=(id,m)=>{const n=S.effective(C.get(id),m);return[n.sceneId,n.available]};
   return {count:Object.keys(S.defaults).length,fethis:[479,480,1199,1200,0].map(m=>at(f,m)),garyn:[479,480,1199,1200,0].map(m=>at(g,m)[0]),glover:[479,480,1199,1200,0].map(m=>at(gl,m)[0]),ranmir:[0,119,120,600,719,720,1439].map(m=>at(r,m)),varona:[479,480,540,600,660,840,900,1020,1140,1200].map(m=>at(v,m)[0]),eleneya:[479,480,1199,1200].map(m=>at(e,m)[1]),storn:at(st,720)[1],bral:at(b,720)[1]};
  },[fethis,garyn,glover,ranmir,varona,eleneya,storn,bral]);
  assert.equal(data.count,275);
  assert.deepEqual(data.fethis,[['raven-rock-alor',false],['raven-rock-city',true],['raven-rock-city',true],['raven-rock-retching-netch',false],['raven-rock-alor',false]]);
  assert.deepEqual(data.garyn,['raven-rock-ienth','raven-rock-city','raven-rock-city','raven-rock-retching-netch','raven-rock-ienth']);
  assert.deepEqual(data.glover,['raven-rock-glover','raven-rock-city','raven-rock-city','raven-rock-retching-netch','raven-rock-glover']);
  assert.deepEqual(data.ranmir,[['winterhold-city',true],['winterhold-city',true],['winterhold-birna',false],['winterhold-birna',true],['winterhold-birna',true],['winterhold-frozen-hearth',true],['winterhold-frozen-hearth',true]]);
  assert.deepEqual(data.varona,['tel-mithryn-steward','tel-mithryn-apothecary','tel-mithryn-kitchen','tel-mithryn-steward','tel-mithryn-tower','tel-mithryn-apothecary','tel-mithryn-kitchen','tel-mithryn-tower','tel-mithryn-apothecary','tel-mithryn-steward']);
  assert.deepEqual(data.eleneya,[false,true,true,false]);assert.equal(data.storn,null);assert.equal(data.bral,null);
  const city=await gm.evaluate(()=>MareCityMaps.cities.find(c=>c.root==='raven-rock-city'));
  await gm.evaluate(c=>{gmMapPickSettle(c.hold+'|'+c.name);gmMapSetParty();},city);await S.until('arrived',()=>read().partyPos?.name===city.name);
  await gm.evaluate(id=>{document.getElementById('gg-city-select').value=id;return GmGrid.openCity();},city.id);
  const locs=await p1.evaluate(()=>{const C=MareCityMaps;return ['raven-rock-city','raven-rock-retching-netch'].map(id=>{const s=C.get(id),e=s.points.find(p=>p.id===(id==='raven-rock-city'?'market':s.entry))||s.points[0];return{sceneId:id,mapVersion:C.sceneVersion(id),x:e.x,y:e.y,rev:1};});});
  await gm.evaluate(([code,locs,id])=>firebase.firestore().doc('sessions/'+code).update({['cityScenes.'+id+'.positions.p1']:locs[0],['cityScenes.'+id+'.positions.p2']:locs[1],clockMinute:1199,timePeriod:'Вечер'}),[code,locs,city.id]);
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='raven-rock-city');await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='raven-rock-retching-netch');
  for(const p of [p1,p2])await p.locator('#scene-entry').click();
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),sel='[data-npc-id="'+fethis+'"]';
  await f1.locator(sel).waitFor();await f2.locator('.cell.current').waitFor();assert.equal(await f2.locator(sel).count(),0);
  const old=JSON.stringify(read().cityScenes[city.id].positions);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({clockMinute:1200,timePeriod:'Вечер'}),code);
  await f1.locator(sel).waitFor({state:'detached'});await f2.locator(sel).waitFor();
  await f2.locator(sel).evaluate(el=>el.click());assert.match(await f2.locator('#scene-npc-hours').textContent(),/08:00–20:00.*Вне указанного времени/);
  for(const id of [garyn,glover])await f2.locator('[data-npc-id="'+id+'"]').waitFor();
  await f2.locator('#scene-fit').click();await p2.screenshot({path:path.join(__dirname,'out','schedule84-fethis.png')});
  assert.equal(JSON.stringify(read().cityScenes[city.id].positions),old);assert.deepEqual(H.issues,[]);
  console.log('PASS 22 added source schedules and 15 movers; Solstheim evening market to tavern, Winterhold midnight, Tel Mithryn exact visit starts, no quest activation or hero movement');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
