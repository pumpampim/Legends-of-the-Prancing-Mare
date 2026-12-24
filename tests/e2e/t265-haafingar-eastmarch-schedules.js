const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Путник',race:'nord',sign:'warrior'},{uid:'p2',name:'Друг',race:'nord',sign:'warrior'}]}),read=()=>H.store['sessions/'+code].doc;
 const nit='npc-225ec4d75212',shore='npc-ab667202622e',tor='npc-8661386a938c',horg='npc-2f42311a158e',kjel='npc-f1a6d4174269',idda='npc-f03d781f07d6',ava='npc-dfd6e14cb08d';
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const data=await gm.evaluate(ids=>{
   const [nit,shore,tor,horg,kjel,idda,ava]=ids,S=MareNpcSchedule,C=MareNpcCatalog;
   const at=(id,m)=>{const n=S.effective(C.get(id),m);return [n.sceneId,n.available]};
   return {count:Object.keys(S.defaults).length,nit:[539,540,1139,1140].map(m=>at(nit,m)),shore:[1140,1200].map(m=>at(shore,m)),tor:[669,670,960,1200,0].map(m=>at(tor,m)),horg:[1319,1320,0].map(m=>at(horg,m)),kjel:[119,120,360,420,600].map(m=>at(kjel,m)),idda:[479,480,1200].map(m=>at(idda,m)[1]),aval:at(ava,600)[1],format:S.format(S.defaults[kjel])};
  },[nit,shore,tor,horg,kjel,idda,ava]);
  assert.equal(data.count,275);assert.deepEqual(data.nit,[['windhelm-argonian',false],['windhelm-docks',true],['windhelm-docks',true],['windhelm-argonian',false]]);
  assert.deepEqual(data.shore,[['windhelm-docks',true],['windhelm-argonian',false]]);
  assert.deepEqual(data.tor.map(x=>x[0]),['windhelm-shatter-shield','windhelm-city','windhelm-candlehearth','windhelm-candlehearth','windhelm-shatter-shield']);
  assert.deepEqual(data.horg.map(x=>x[0]),['dragon-bridge-horgeir','dragon-bridge-four-shields','dragon-bridge-horgeir']);
  assert.deepEqual(data.kjel.map(x=>x[1]),[false,true,false,true,false]);assert.equal(data.format,'02:00–06:00, 07:00–10:00');assert.deepEqual(data.idda,[false,true,false]);assert.equal(data.aval,true);
  await gm.evaluate(()=>{gmMapPickSettle('Истмарк (Виндхельм)|Виндхельм');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Виндхельм');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='windhelm';return GmGrid.openCity();});
  const locs=await p1.evaluate(()=>{const C=MareCityMaps;return ['windhelm-docks','windhelm-argonian'].map(id=>{const s=C.get(id),e=s.points.find(p=>p.id===s.entry)||s.points[0];return{sceneId:id,mapVersion:C.sceneVersion(id),x:e.x,y:e.y,rev:1};});});
  await gm.evaluate(([code,locs])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.windhelm.positions.p1':locs[0],'cityScenes.windhelm.positions.p2':locs[1],clockMinute:1139,timePeriod:'Вечер'}),[code,locs]);
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='windhelm-docks');await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='windhelm-argonian');
  for(const p of [p1,p2])await p.locator('#scene-entry').click();
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),sel='[data-npc-id="'+nit+'"]';
  await f1.locator(sel).waitFor();await f2.locator('.cell.current').waitFor();assert.equal(await f2.locator(sel).count(),0);
  const old=JSON.stringify(read().cityScenes.windhelm.positions);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({clockMinute:1140,timePeriod:'Вечер'}),code);
  await f1.locator(sel).waitFor({state:'detached'});await f2.locator(sel).waitFor();
  await f2.locator(sel).evaluate(el=>el.click());assert.match(await f2.locator('#scene-npc-hours').textContent(),/09:00–19:00.*Вне указанного времени/);
  await f2.locator('#scene-fit').click();await p2.screenshot({path:path.join(__dirname,'out','schedule77-nitrenaza.png')});
  assert.equal(JSON.stringify(read().cityScenes.windhelm.positions),old);assert.deepEqual(H.issues,[]);
  console.log('PASS 50 additional source-supported schedules, exact 11:10, split mine shifts, no inferred merchant hours, two clients observe port worker returning home at 19:00 without moving heroes');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
