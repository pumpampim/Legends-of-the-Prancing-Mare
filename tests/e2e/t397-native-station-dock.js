const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Бьорн',race:'nord'},{uid:'p2',name:'Астрид',race:'nord'}]});
 const read=()=>H.store['sessions/'+code].doc,sheet=()=>H.store['characters/p1'].doc;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();updateAll();saveLocalStorage(true);});
  await gm.evaluate(()=>{gmMapPickSettle('Вайтран|Вайтран');gmMapSetParty();});await S.until('arrived',()=>read().partyPos?.name==='Вайтран');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  const loc=await p1.evaluate(()=>{
    const M=MareCityMaps,G=GridCore,S=MareStations,scene=M.get('whiterun-warmaidens'),g=M.grid(scene.id),station=S.list(scene.id).find(s=>s.type==='tanning'),pts=[];
    for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y))pts.push({x,y});
    const near=pts.find(p=>S.nearby(g,p,station)),far=pts.find(p=>!S.nearby(g,p,station));return {near,far,station,sceneId:scene.id,mapVersion:M.sceneVersion(scene.id),count:M.scenes.flatMap(s=>S.list(s.id)).length,gnisis:S.list('windhelm-gnisis').some(t=>t.type==='hearth'&&t.profession==='cooking'),ingun:S.list('riften-black-briar').some(t=>t.type==='alchemy'&&t.profession==='alchemy')};
  });
  assert.equal(loc.count,234);assert.equal(loc.gnisis,true);assert.equal(loc.ingun,true);
  const position=(uid,p,rev)=>gm.evaluate(async ([code,uid,p,loc,rev])=>{await firebase.firestore().doc('sessions/'+code).update({['cityScenes.whiterun.positions.'+uid]:{...p,sceneId:loc.sceneId,mapVersion:loc.mapVersion,rev}});},[code,uid,p,loc,rev]);
  await position('p1',loc.near,1);await position('p2',loc.far,1);
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();}
  const f1=p1.frameLocator('#scene-frame'),f2=p2.frameLocator('#scene-frame'),selector='[data-station="'+loc.station.id+'"]';
  await f1.locator(selector).waitFor();
  assert.equal(await f2.locator(selector).count(),0);
  await f1.locator(selector).click();await p1.locator('#scene-sheet-dock #station-visit').waitFor();await p1.locator('#scene-sheet-dock[data-workshop=station] .workshop-grid').waitFor();assert.equal(await p1.locator('#scene-shell').evaluate(e=>e.open),true);assert.equal(await p1.locator('#scene-frame').evaluate(e=>e.inert),true);await p1.locator('#smelting-box').waitFor();await p1.locator('#temper-box').waitFor({state:'hidden'});await p1.locator('[data-smelt-place=tanning]').waitFor();await p1.locator('[data-smelt-place=smelter]').waitFor({state:'hidden'});await p1.screenshot({path:require('node:path').join(__dirname,'out','native-station-desktop.png')});await p1.setViewportSize({width:390,height:844});await p1.screenshot({path:require('node:path').join(__dirname,'out','native-station-mobile.png')});assert.equal(await p1.locator('#scene-sheet-dock').evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);
  assert.match(await p1.locator('#station-visit-title').innerText(),/Дубильная рама/i);
  const recipe=await p1.evaluate(()=>{const i=smeltingRecipes.findIndex(r=>r.place==='tanning'&&r.ingredients.length===1),r=smeltingRecipes[i];for(const g of r.ingredients){const p=allItems.find(x=>x.name===g.name)||{};addToInventory(g.name,g.name,g.qty*3,p.weight||1,p.category||'Шкуры',p.effect||'',{price:p.price||1});}addToInventory('Железная руда','Железная руда',2,1,'Кузнечные ингредиенты','',{price:1});saveLocalStorage(true);return {i,r};});
  await p1.evaluate(()=>renderSmeltingList());await p1.locator('[data-smelt-place=tanning] button').first().waitFor();await p1.screenshot({path:require('node:path').join(__dirname,'out','native-station-mobile.png')});
  const before=await p1.evaluate(n=>countInInventory(n),recipe.r.name);
  await p1.evaluate(i=>smeltItem(i),recipe.i);
  await p1.waitForFunction(([n,v])=>countInInventory(n)===v,[recipe.r.name,before+recipe.r.yieldCount]);
  const after=await p1.evaluate(n=>countInInventory(n),recipe.r.name);
  await p1.evaluate(()=>smeltItem(0));assert.match(await p1.locator('#station-visit-message').textContent(),/другой станок/);
  assert.equal(await p1.evaluate(()=>countInInventory('Железная руда')),2);
  await position('p1',loc.far,2);
  await p1.evaluate(i=>smeltItem(i),recipe.i);assert.match(await p1.locator('#station-visit-message').textContent(),/Позиция у станка изменилась/);
  assert.equal(await p1.evaluate(n=>countInInventory(n),recipe.r.name),after);
  await p1.locator('#scene-sheet-dock-back').click();await p1.locator('#scene-sheet-dock').waitFor({state:'hidden'});assert.equal(await p1.locator('#scene-shell').evaluate(e=>e.open),true);assert.equal(await p1.locator('#tab7').evaluate(e=>e.closest('#scene-shell')===null),true);assert.equal(await p1.locator('#scene-frame').evaluate(e=>e.inert),false);await p1.locator('#scene-close').click();await p1.evaluate(()=>smeltItem(0));assert.equal(await p1.evaluate(()=>countInInventory('Железная руда')),2);assert.match(p1.__dialogs.at(-1),/станку/);
  const beforeForage=await p1.evaluate(()=>JSON.stringify(restState.forage));await p1.evaluate(()=>rollForage());assert.equal(await p1.evaluate(()=>JSON.stringify(restState.forage)),beforeForage);assert.match(p1.__dialogs.at(-1),/выхода города/);
  for(const fn of ['cookHatRecipe','cookWithSubstitution','queueBrew','createMagicStaff']){await p1.evaluate(fn=>window[fn]('нет'),fn);assert.match(p1.__dialogs.at(-1),/станку/);}
  assert.deepEqual(H.issues,[]);
  console.log('PASS mounted actual station panel, desktop/mobile, retained map, original recipes and station guard, restored same DOM');
 }finally{await H.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
