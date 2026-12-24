const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'}]}),read=()=>H.store['sessions/'+code].doc;
 const kera='npc-7c8216ab74b5',hogni='npc-c0091e921115',temba='npc-362834662a74',omlag='npc-2ddf7a29d489',vulf='npc-2cae4b63d192',filnjar='npc-ca3c797725a3';
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const data=await gm.evaluate(ids=>{const [kera,hogni,temba,omlag,vulf,filnjar]=ids,N=MareNpcSchedule,C=MareNpcCatalog;const at=(id,m)=>{const n=N.effective(C.get(id),m);return [n.sceneId,n.available]};return {count:Object.keys(N.defaults).length,kera:[7,8,19,20,22,23].map(h=>at(kera,h*60)),hogni:[7,8,19,20].map(h=>at(hogni,h*60)),temba:[5,6,15,16,17,19,20].map(h=>at(temba,h*60)),omlag:[6,7,9,11,13,15,17].map(h=>at(omlag,h*60)),vulf:[2,3,11,12,18,20].map(h=>at(vulf,h*60)),filnjar:[6,7,18,19].map(h=>at(filnjar,h*60)),unknown:at(kera,null)};},[kera,hogni,temba,omlag,vulf,filnjar]);
  assert.equal(data.count,275);
  assert.deepEqual(data.kera,[['markarth-endon',false],['markarth-city',true],['markarth-city',true],['markarth-silver-blood',false],['markarth-silver-blood',false],['markarth-endon',false]]);
  assert.deepEqual(data.hogni,[['markarth-silver-blood',false],['markarth-city',true],['markarth-city',true],['markarth-silver-blood',false]]);
  assert.deepEqual(data.temba,[['ivarstead-vilemyr',false],['ivarstead-city',true],['ivarstead-city',true],['ivarstead-vilemyr',false],['ivarstead-city',true],['ivarstead-city',true],['ivarstead-vilemyr',false]]);
  assert.deepEqual(data.omlag.map(v=>v[1]),[false,true,false,true,false,true,false]);
  assert.deepEqual(data.vulf.map(v=>v[1]),[true,false,true,true,true,true]);
  assert.deepEqual(data.filnjar,[['shors-stone-filnjar',false],['shors-stone-city',true],['shors-stone-city',true],['shors-stone-filnjar',false]]);
  assert.equal(data.unknown[1],null);
  await gm.evaluate(()=>{gmMapPickSettle('Маркарт (Предел)|Маркарт');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Маркарт');await gm.evaluate(()=>{document.getElementById('gg-city-select').value='markarth';return GmGrid.openCity();});
  const loc=await p2.evaluate(()=>{const s=MareCityMaps.get('markarth-silver-blood'),e=s.points.find(p=>p.id==='entry');return{sceneId:s.id,mapVersion:MareCityMaps.sceneVersion(s.id),x:e.x,y:e.y,rev:1};});
  await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.markarth.positions.p2':loc,clockMinute:19*60,timePeriod:'Вечер'}),[code,loc]);
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p1.evaluate(()=>{const v=CloudSync.sceneSnapshot();return CloudSync.actCityScene({action:'enter',sessionKey:v.sessionKey,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,positionRev:v.positionRev});});
  await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='markarth-silver-blood');for(const p of [p1,p2])await p.locator('#scene-entry').click();
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),sel='[data-npc-id="'+kera+'"]';
  await f1.locator(sel).waitFor();await f2.locator('.cell.current').waitFor();assert.equal(await f2.locator(sel).count(),0);
  const old=JSON.stringify(read().cityScenes.markarth.positions);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({clockMinute:20*60,timePeriod:'Вечер'}),code);
  await f1.locator(sel).waitFor({state:'detached'});await f2.locator(sel).waitFor();
  await f2.locator(sel).evaluate(el=>el.click());assert.match(await f2.locator('#scene-npc-hours').textContent(),/08:00–20:00.*Вне указанного времени/);
  await f2.locator('#scene-fit').click();await p2.screenshot({path:path.join(__dirname,'out','schedule71-kera-closed.png')});
  assert.equal(JSON.stringify(read().cityScenes.markarth.positions),old);assert.deepEqual(H.issues,[]);
  console.log('PASS 42 newly timed residents, night crossing and split shifts, two-client Markarth jeweller goes to tavern exactly at shop closing, shared time and locations unchanged');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
