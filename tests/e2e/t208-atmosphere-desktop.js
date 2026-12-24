const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{const {gm,players:[p],H,code}=await S.setupSession({players:[{uid:'p1',name:'Норд',race:'nord',sign:'warrior',stats:{str:16,dex:12,con:14,int:12,wis:12,cha:10}}]});const read=()=>H.store['sessions/'+code].doc;
try{
 await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
 await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('party arrived',()=>read().partyPos?.name==='Вайтран');
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);
 await p.evaluate(()=>{const v=CloudSync.sceneSnapshot();return CloudSync.actCityScene({action:'enter',sessionKey:v.sessionKey,id:v.id,rev:v.rev,cityId:v.cityId,sceneId:v.sceneId,positionRev:v.positionRev});});
 await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.pos);const old=structuredClone(read().cityScenes.whiterun.positions.p1);
 await p.setViewportSize({width:1440,height:960});await p.locator('#scene-entry').click();const f=p.frameLocator('#scene-frame');await f.locator('.cell.current').waitFor();
 await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({clockMinute:1380,timePeriod:'Ночь',currentWeather:'rain'}),code);
 await f.locator('[data-weather-particles=rain]').waitFor({state:'attached'});assert.equal(await f.locator('[data-ambient-light]').getAttribute('opacity'),'0.43');assert.match(await f.locator('#scene-clock').textContent(),/23:00/);
 assert.deepEqual(read().cityScenes.whiterun.positions.p1,old);
 await p.screenshot({path:path.join(__dirname,'out','mare-v25-rain-night.png')});
 // Switch shared weather and time through the same session state.
 await gm.evaluate(code=>firebase.firestore().doc('sessions/'+code).update({clockMinute:720,timePeriod:'День',currentWeather:'snow'}),code);
 await f.locator('[data-weather-particles=snow]').waitFor({state:'attached'});await f.locator('[data-ambient-light]').waitFor({state:'detached'});
 assert.deepEqual(read().cityScenes.whiterun.positions.p1,old);
 await p.screenshot({path:path.join(__dirname,'out','mare-v25-snow.png')});
 // Opening the real desktop panels alone must not perform an action; no attack can be prepared without a visible opponent.
 assert.equal(await f.locator('[data-action]').count(),7);
 for(const [tab,title] of [['spells','Книга заклинаний'],['inventory','Инвентарь'],['social','Общение'],['attack','Атака'],['favorites','Избранные заклинания'],['quests','Журнал заданий']]){
  await f.locator('[data-action='+tab+']').click();await f.locator('#scene-look-panel').waitFor();assert.equal(await f.locator('#scene-look-title').textContent(),title);
  if(['spells','inventory'].includes(tab))await p.screenshot({path:path.join(__dirname,'out','mare-v25-'+tab+'.png')});
  if(tab==='attack'){assert.equal(await f.getByRole('button',{name:'Перейти к броску'}).isDisabled(),true);const roll=f.getByRole('button',{name:'Бросить кубы'});if(await roll.count())assert.equal(await roll.isDisabled(),true);assert.equal(await f.getByRole('button',{name:'Применить урон к цели'}).count(),0);}
  await f.locator('#scene-look-close').click();
 }
 assert.deepEqual(read().cityScenes.whiterun.positions.p1,old);
 // Enter an interior using a synthetic stored position, preserving master weather.
 const indoor=await gm.evaluate(()=>{const s=MareCityMaps.get('whiterun-bannered-mare'),g=MareCityMaps.grid(s.id),p=s.points.find(x=>x.id===s.entry);return{sceneId:s.id,mapVersion:MareCityMaps.sceneVersion(s.id),x:p.x,y:p.y};});
 await gm.evaluate(([code,indoor,rev])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':{...indoor,rev:rev+1}}),[code,indoor,old.rev]);
 await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.sceneId==='whiterun-bannered-mare');
 await f.locator('[data-weather-particles]').waitFor({state:'detached'});assert.equal(await f.locator('#scene-weather').textContent(),'В помещении');
 await p.screenshot({path:path.join(__dirname,'out','mare-v25-tavern.png')});
 assert.equal(read().currentWeather,'snow');assert.deepEqual(H.issues,[]);console.log('PASS shared weather/time, rain/snow, indoor suppression, no movement write, seven desktop panels, no unprompted actions or targetless attack');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1});
