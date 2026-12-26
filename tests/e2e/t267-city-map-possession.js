const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({players:[{uid:'p1',name:'Картограф',race:'nord',sign:'warrior'},{uid:'p2',name:'Друг',race:'nord',sign:'warrior'}]}),read=()=>H.store['sessions/'+code].doc,key='pawnbrokerLive@Вайтран',npc='npc-5e1d99a6051b',item='Карта владения';
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=1000;updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  await gm.evaluate(async code=>{await firebase.firestore().doc('sessions/'+code).update({clockMinute:720,timePeriod:'День'});document.getElementById('merchant-hold-select').value='Вайтран';renderMerchantTypeSelect();document.getElementById('merchant-type-select').value='pawnbrokerLive';await refreshMerchantStock();},code);
  await S.until('stock',()=>read().merchantStocks?.[key]?.items?.length);
  // Deterministic stock fixture, using the existing catalogue price/weight.
  await gm.evaluate(async ([code,key,item])=>{const x=(window.allItems||gmAllItems).find(x=>x.name===item);if(!x)throw Error('Missing catalogue map');return firebase.firestore().doc('sessions/'+code).update({['merchantStocks.'+key+'.items']:[{name:x.name,category:x.category,price:x.price,weight:x.weight||0,effect:x.effect||'',qty:1}]});},[code,key,item]);
  const locs=await p1.evaluate(id=>{const C=MareCityMaps,n=MareNpcCatalog.get(id),g=C.grid(n.sceneId),G=GridCore,spots=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))spots.push({sceneId:n.sceneId,mapVersion:C.sceneVersion(n.sceneId),x,y,rev:1});return spots;},npc);
  assert.ok(locs.length>=2);
  await gm.evaluate(([code,locs])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':locs[0],'cityScenes.whiterun.positions.p2':locs[1]}),[code,locs]);
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();}
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame');
  for(const f of [f1,f2]){await f.locator('.cell.current').waitFor();await f.locator('#scene-minimap').waitFor({state:'hidden'});assert.match(await f.locator('#scene-minimap-hint').textContent(),/Карта владения/);}
  const oldPos=JSON.stringify(read().cityScenes.whiterun.positions);
  await p1.screenshot({path:path.join(__dirname,'out','map79-locked.png')});
  async function visit(){await f1.locator('[data-npc-id="'+npc+'"]').waitFor();await f1.locator('[data-npc-id="'+npc+'"]').evaluate(e=>e.click());await f1.locator('#scene-npc-trade:enabled').click();await p1.locator('#npc-trade-visit').waitFor();}
  await visit();await p1.evaluate(key=>MareCartUi.addBuy(key,0,1),key);assert.equal(await p1.evaluate(()=>MareCartUi.submit('buy')),true);
  await S.until('purchased once',()=>H.store['characters/p1'].doc.inventory.some(i=>i.name===item&&i.count===1));
  assert.equal(H.store['characters/p2'].doc.inventory.some(i=>i.name===item),false);
  await p1.locator('#scene-sheet-dock-back').click();await f1.locator('#scene-minimap').waitFor({state:'visible'});assert.ok(await f2.locator('#scene-minimap').isHidden());
  await f1.locator('#scene-minimap').locator('circle').waitFor();
  if(await f1.locator('#scene-npc-card').isVisible())await f1.locator('#scene-npc-close').click();
  await p1.screenshot({path:path.join(__dirname,'out','map79-owned.png')});
  const screen=p1.viewportSize();await p1.setViewportSize({width:390,height:844});await f1.locator('#scene-minimap').waitFor({state:'visible'});
  assert.ok(await f1.locator('#scene-minimap').evaluate(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.right<=innerWidth&&r.bottom<=innerHeight;}));
  await p1.screenshot({path:path.join(__dirname,'out','map79-owned-mobile.png')});if(screen)await p1.setViewportSize(screen);
  await p1.reload();await p1.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.sceneSnapshot()?.positionRev===1);
  await p1.locator('#scene-entry').click();await f1.locator('#scene-minimap').waitFor({state:'visible'});
  await visit();await p1.evaluate(item=>MareCartUi.addSell(playerInventory.find(i=>i.name===item).itemId,1),item);assert.equal(await p1.evaluate(()=>MareCartUi.submit('sell')),true);
  await S.until('sold last',()=>!H.store['characters/p1'].doc.inventory.some(i=>i.name===item&&i.count>0));
  await p1.locator('#scene-sheet-dock-back').click();await f1.locator('#scene-minimap').waitFor({state:'hidden'});
  assert.equal(JSON.stringify(read().cityScenes.whiterun.positions),oldPos);
  // The demo and the shared fog-limited dungeon still have their own map.
  await gm.evaluate(()=>GmGrid.disableScene());await S.until('closed',()=>!read().sceneControl.enabled);
  await gm.evaluate(()=>GmGrid.clearAll());await S.until('cleared',()=>Object.keys(read().grid?.cells||{}).length===0);
  await gm.evaluate(()=>{document.getElementById('gg-scene-template').value='dungeon-auto-9qxxvd';document.getElementById('gg-fog').checked=true;document.getElementById('gg-vision').value=15;return GmGrid.enableScene();});
  await S.until('dungeon',()=>read().sceneControl?.templateId==='dungeon-auto-9qxxvd'&&read().sceneControl.enabled);
  await gm.evaluate(()=>GmGrid.autoPlace());await S.until('deployed',()=>read().grid.tokens?.p_p1);
  await gm.evaluate(()=>GmGrid.setSceneActor('p1'));await p1.waitForFunction(()=>CloudSync.sceneSnapshot()?.fog?.explored?.length>0);
  if(!await p1.locator('#scene-frame').isVisible())await p1.locator('#scene-entry').click();
  await f1.locator('#scene-minimap').waitFor({state:'visible'});assert.match(await f1.locator('#scene-minimap-hint').textContent(),/исследованные/);
  const proof=await p1.evaluate(()=>{const v=CloudSync.sceneSnapshot();return {known:v.fog.explored.length,all:v.grid.w*v.grid.h};});assert.ok(proof.known<proof.all);
  assert.deepEqual(H.issues,[]);
  console.log('PASS actual merchant cart purchase and sale of existing map item toggles own city overview only; second player unaffected, dungeon fog overview retained without map');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
