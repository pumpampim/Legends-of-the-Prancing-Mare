const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'}]}),read=()=>H.store['sessions/'+code].doc;
 const olfina='npc-85611d5e5de3',camilla='npc-87b59015e4ab',sven='npc-8c26ea6c6177',lucia='npc-ed2292e426f4';
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  const data=await gm.evaluate(ids=>{const [olfina,camilla,sven,lucia]=ids,N=MareNpcSchedule,C=MareNpcCatalog;const at=(id,m)=>{const n=N.effective(C.get(id),m);return [n.sceneId,n.available]};return {count:Object.keys(N.defaults).length,olfina:[8,9,13,16,1,2].map(h=>at(olfina,h*60)),camilla:[6,7,16,17,18].map(h=>at(camilla,h*60)),sven:[1,2,9,10].map(h=>at(sven,h*60)),lucia:[7,8,19,20,0].map(h=>at(lucia,h*60)),unknown:at(camilla,null)};},[olfina,camilla,sven,lucia]);
  assert.equal(data.count,275);
  assert.deepEqual(data.olfina,[['whiterun-gray-mane',false],['whiterun-city',true],['whiterun-city',true],['whiterun-bannered-mare',true],['whiterun-bannered-mare',true],['whiterun-gray-mane',false]]);
  assert.deepEqual(data.camilla,[['riverwood-riverwood-trader',false],['riverwood-riverwood-trader',true],['riverwood-riverwood-trader',true],['riverwood-riverwood-trader',false],['riverwood-sleeping-giant',false]]);
  assert.deepEqual(data.sven,[['riverwood-sleeping-giant',true],['riverwood-sven',false],['riverwood-sven',false],['riverwood-sleeping-giant',true]]);
  assert.deepEqual(data.lucia.map(v=>v[0]),['whiterun-city','whiterun-city','whiterun-city','whiterun-bannered-mare','whiterun-city']);assert.equal(data.unknown[1],null);
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Вайтран');await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  const loc=await p2.evaluate(()=>{const s=MareCityMaps.get('whiterun-bannered-mare'),e=s.points.find(p=>p.id==='entry');return{sceneId:s.id,mapVersion:MareCityMaps.sceneVersion(s.id),x:e.x,y:e.y,rev:1};});
  await gm.evaluate(([code,loc])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p2':loc,clockMinute:13*60,timePeriod:'День'}),[code,loc]);
  await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p1.evaluate(()=>{const v=CloudSync.sceneSnapshot();return CloudSync.actCityScene({action:'enter',sessionKey:v.sessionKey,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,positionRev:v.positionRev});});
  await p2.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='whiterun-bannered-mare');for(const p of [p1,p2])await p.locator('#scene-entry').click();
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),sel='[data-npc-id="'+olfina+'"]';
  await f1.locator(sel).waitFor();await f2.locator('.cell.current').waitFor();assert.equal(await f2.locator(sel).count(),0);
  const old=JSON.stringify(read().cityScenes.whiterun.positions);
  await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({clockMinute:16*60,timePeriod:'День'}),code);
  await f1.locator(sel).waitFor({state:'detached'});await f2.locator(sel).waitFor();
  await f2.locator(sel).evaluate(el=>el.click());assert.match(await f2.locator('#scene-npc-hours').textContent(),/09:00–02:00/);
  await f2.locator('#scene-fit').click();await p2.screenshot({path:path.join(__dirname,'out','schedule70-olfina.png')});
  assert.equal(JSON.stringify(read().cityScenes.whiterun.positions),old);assert.deepEqual(H.issues,[]);
  console.log('PASS 23 newly timed residents, night crossing, actual two-client hour transition Olfina street→tavern without hero movement, known work open/close only');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
