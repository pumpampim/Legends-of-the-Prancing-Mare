const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'}]});
 const party=()=>H.store['sessions/'+code].doc,npcPath='sessions/'+code+'/npcState/world';
 const sellers=['npc-628d3c16da27','npc-2952d0276ac5','npc-5563cfbd485b'],silana='npc-7aa07cf210d6';
 try{
  const audit=await gm.evaluate(()=>{
   const S=MareNpcSchedule,C=MareNpcCatalog,errs=[],movers=new Set();
   for(let h=0;h<24;h++){const spots=new Set();for(const n of C.list){const now=S.effective(n,h*60);if(!now.sceneId)continue;
     if(now.sceneId!==n.sceneId||now.x!==n.x||now.y!==n.y)movers.add(n.id);
     const key=[now.sceneId,now.x,now.y].join('|'),g=MareSceneData.makeGrid(MareDungeonMaps.get(now.sceneId)).grid;
     if(spots.has(key)||!GridCore.passable(g,now.x,now.y))errs.push([h,n.id,key]);spots.add(key);
   }}
   const sil=C.get('npc-7aa07cf210d6');
   return {errs,movers:movers.size,count:Object.keys(S.defaults).length,silana:[8,9,13,14,16,17,23,0].map(h=>S.effective(sil,h*60).available),format:S.format(S.defaults[sil.id]),lod:S.effective(C.get('npc-af925afa3c0f'),19*60).available};
  });
  assert.deepEqual(audit.errs,[]);assert.ok(audit.movers>=290);assert.equal(audit.count,275);assert.deepEqual(audit.silana,[false,true,true,false,false,true,true,false]);assert.equal(audit.format,'09:00–14:00, 17:00–00:00');assert.equal(audit.lod,true);
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Солитьюд (Хаафингар)|Солитьюд');gmMapSetParty();});await S.until('arrived',()=>party().partyPos?.name==='Солитьюд');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='solitude';return GmGrid.openCity();});
  const time=async m=>{await gm.evaluate(([code,m])=>firebase.firestore().doc('sessions/'+code).update({clockMinute:m,timePeriod:m<360?'Ночь':'День'}),[code,m]);for(const p of [p1,p2])await p.waitForFunction(m=>CloudSync.sceneSnapshot()?.clockMinute===m,m);};
  await time(359);
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.canEnter);await p.locator('#scene-entry').click();await p.frameLocator('#scene-frame').locator('#scene-city-enter').click();}
  const frames=[p1,p2].map(p=>p.frameLocator('#scene-frame'));
  for(const f of frames)await f.locator('.cell.current').waitFor();
  const old=JSON.stringify(party().cityScenes.solitude.positions);
  for(const f of frames)for(const id of sellers)assert.equal(await f.locator('[data-npc-id="'+id+'"]').count(),0);
  await time(360);
  for(const f of frames)for(const id of sellers)await f.locator('[data-npc-id="'+id+'"]').waitFor({state:'attached'});
  const positions=await frames[0].locator('body').evaluate((_,ids)=>ids.map(id=>{const el=document.querySelector('[data-npc-id="'+id+'"]');return [el.style.getPropertyValue('--x'),el.style.getPropertyValue('--y')];}),sellers);
  assert.equal(new Set(positions.map(v=>v.join(','))).size,3);
  assert.deepEqual(await frames[1].locator('body').evaluate((_,ids)=>ids.map(id=>{const el=document.querySelector('[data-npc-id="'+id+'"]');return [el.style.getPropertyValue('--x'),el.style.getPropertyValue('--y')];}),sellers),positions);
  await p1.screenshot({path:path.join(__dirname,'out','market54-preview.png')});
  await time(1200);
  for(const f of frames)for(const id of sellers)await f.locator('[data-npc-id="'+id+'"]').waitFor({state:'detached'});
  assert.equal(JSON.stringify(party().cityScenes.solitude.positions),old);

  await gm.waitForFunction(()=>document.getElementById('gg-npc-status').textContent.includes('подключена'));
  await gm.evaluate(id=>{const sel=document.getElementById('gg-npc-select');sel.value=id;sel.dispatchEvent(new Event('change'));},silana);
  assert.equal(await gm.locator('#gg-npc-from').inputValue(),'');assert.match(await gm.locator('#gg-npc-summary').textContent(),/09:00–14:00, 17:00–00:00/);
  await gm.evaluate(()=>{document.getElementById('gg-npc-hidden').checked=true;document.getElementById('gg-npc-save').click();});
  await S.until('hidden',()=>H.store[npcPath]?.doc?.overrides?.[silana]?.hidden===true);
  assert.equal(H.store[npcPath].doc.overrides[silana].hours,undefined);
  await gm.evaluate(()=>document.getElementById('gg-npc-reset').click());await S.until('reset',()=>!H.store[npcPath]?.doc?.overrides?.[silana]);
  assert.equal(JSON.stringify(party().cityScenes.solitude.positions),old);assert.deepEqual(H.issues,[]);
  console.log('PASS 275 source-backed hours, 290+ NPC positions changed from baseline, no overlapping passable schedule points at every hour, real two-client market opening/closing and split-hours master override');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
