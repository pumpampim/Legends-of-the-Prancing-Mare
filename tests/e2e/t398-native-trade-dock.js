const assert=require('node:assert/strict'),path=require('node:path'),S=require('./setup');
(async()=>{
 const {gm,players:[p1,p2],H,code}=await S.setupSession({worldMode:'individual',players:[{uid:'p1',name:'Кузнец',race:'nord'},{uid:'p2',name:'Путник',race:'nord'}]});
 const session=()=>H.store['sessions/'+code].doc,sheet=u=>H.store['characters/'+u].doc,stock=id=>H.store['sessions/'+code+'/npcMerchantStocks/'+id]?.doc;
 const a='npc-0bb5e975c1e7',b='npc-1ba4acbec69f',arc='npc-4bfef109ad68',key='blacksmith2@Вайтран@'+b,keyA='blacksmith2@Вайтран@'+a;
 try{
  for(const p of [p1,p2])await p.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=10000;updateAll();saveLocalStorage(true);});
  await S.until('gold saved',()=>sheet('p1').gold===10000&&sheet('p2').gold===10000);
  const old={npcId:arc,hold:'Вайтран',label:'Алхимик: Аркадия',gold:321,items:[{name:'Лаванда',category:'Ингредиенты для алхимии',price:3,weight:.1,qty:2}],updatedAt:1,generatedOnDay:0,disposition:1,investors:['p2']};
  await gm.evaluate(([code,old])=>firebase.firestore().doc('sessions/'+code).update({'merchantStocks.alchemist2@Вайтран':old}),[code,old]);
  await gm.evaluate(async()=>{document.getElementById('merchant-hold-select').value='Вайтран';renderMerchantTypeSelect();await openHoldMerchants();});
  assert(stock(a)&&stock(b)&&stock(arc));assert.notEqual(stock(a).key,stock(b).key);assert.equal(stock(arc).gold,321);assert.deepEqual(stock(arc).items,old.items);assert.deepEqual(stock(arc).investors,['p2']);assert(!session().merchantStocks?.['alchemist2@Вайтран']);
  const directory=JSON.stringify(session().merchantDirectory),original=JSON.stringify(stock(a)),otherStock=JSON.stringify(stock(b));
  await gm.evaluate(()=>openHoldMerchants());assert.equal(JSON.stringify(session().merchantDirectory),directory);assert.equal(JSON.stringify(stock(a)),original);assert.equal(JSON.stringify(stock(b)),otherStock);
  assert(Object.keys(session().merchantDirectory).length>=12);assert.ok(Object.values(session().merchantDirectory).every(x=>!Object.hasOwn(x,'items')));
  const profiles=await gm.evaluate(()=>MareNpcServices.profiles());assert(profiles.length>=90);assert.equal(profiles.find(p=>p.npcId===b).type,'blacksmith2');
  await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
  const positions=await p1.evaluate(ids=>ids.map(id=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),720),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,720).map(n=>G.key(n.x,n.y)));for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1};}),[b,a]);
  assert(positions.every(Boolean));await gm.evaluate(([code,p])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':p[0],'cityScenes.whiterun.positions.p2':p[1],clockMinute:720,timePeriod:'День'}),[code,positions]);
  for(const p of [p1,p2]){await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1);await p.locator('#scene-entry').click();}
  for(const [p,id] of [[p1,b],[p2,a]]){const f=p.frameLocator('#scene-frame');await f.locator('[data-npc-id="'+id+'"]').waitFor();await f.locator('[data-npc-id="'+id+'"]').evaluate(el=>el.click());await f.locator('#scene-npc-trade:enabled').click();await p.locator('#scene-sheet-dock #npc-trade-visit').waitFor();await p.locator('#scene-sheet-dock[data-workshop=trade] [data-dock-market=buy] .workshop-grid').waitFor();assert.equal(await p.locator('#scene-shell').evaluate(e=>e.open),true);assert.equal(await p.locator('#scene-frame').evaluate(e=>e.inert),true);}
  assert.equal(await p1.locator('#buy-merchant-type').inputValue(),key);assert.equal(await p2.locator('#buy-merchant-type').inputValue(),keyA);assert.equal(await p1.evaluate(key=>Object.keys(CloudSync.getSessionData().merchantStocks).includes(key),keyA),false);
  await p1.evaluate(key=>{MareCartUi.addBuy(key,0);MareCartUi.addBuy(key,1);const original=CloudSync.commitMerchantCart;window.previousCart=original;CloudSync.commitMerchantCart=q=>{window.cartTestQuote=q;return original(q);};},key);
  await p1.screenshot({path:path.join(__dirname,'out','individual-merchant-cart.png')});assert.match(await p1.locator('#buy-cart').innerText(),/2 поз./);
  const gold=stock(b).gold;assert.equal(await p1.evaluate(()=>MareCartUi.submit('buy')),true,await p1.locator('#buy-cart').textContent());
  const quote=await p1.evaluate(()=>window.cartTestQuote);await S.until('atomic purchase',()=>sheet('p1').gold===10000-quote.total&&stock(b).gold===gold+quote.total);
  assert.equal(JSON.stringify(stock(a)),original);assert.equal(await p1.evaluate(()=>CloudSync.commitMerchantCart(window.cartTestQuote)),true);assert.equal(sheet('p1').gold,10000-quote.total);
  assert.equal(sheet('p1').merchantCartReceipts.filter(x=>x===quote.id).length,1);
  // Other trader cannot be bought from using the local visit token.
  const source=stock(a).items[0];assert.match(await p1.evaluate(async ([k,s])=>{try{await CloudSync.buyFromMerchantStock(k,0,10,1,{name:s.name,price:s.price,sig:s.sig||''});return 'wrong';}catch(e){return e.message;}},[keyA,source]),/Подойди/);
  // Buy and sell still use exact shared basket and one stock doc.
  await p1.evaluate(([key,rows])=>{CloudSync.commitMerchantCart=window.previousCart;document.getElementById('sell-merchant-type').value='stock:'+key;onSellMerchantChanged();for(const r of rows){const id=playerInventory.find(i=>i.name===r.name).itemId;MareCartUi.addSell(id,1);}const original=CloudSync.commitMerchantCart;CloudSync.commitMerchantCart=q=>{window.sellQuote=q;return original(q);};},[key,quote.lines]);
  const sold=await p1.evaluate(()=>MareCartUi.submit('sell'));const sq=await p1.evaluate(()=>window.sellQuote);assert.equal(sold,true,await p1.locator('#sell-cart').textContent());
  await S.until('sell',()=>sheet('p1').gold===10000-quote.total+sq.total);assert.equal(stock(b).gold,gold+quote.total-sq.total);
  assert.equal(JSON.stringify(stock(a)),original);await p1.setViewportSize({width:390,height:844});await p1.locator('#buy-items-list .scene-shop-item-art').first().waitFor();await p1.locator('[data-market-tab=sell]').click();await p1.locator('#sell-category-filter').waitFor();await p1.locator('[data-market-tab=buy]').click();await p1.locator('#buy-category-filter').waitFor();await p1.screenshot({path:path.join(__dirname,'out','native-trade-mobile.png')});assert.equal(await p1.locator('#scene-sheet-dock').evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);await p1.locator('#scene-sheet-dock-back').click();await p1.locator('#scene-sheet-dock').waitFor({state:'hidden'});assert.equal(await p1.locator('#scene-shell').evaluate(e=>e.open),true);assert.equal(await p1.locator('#tab12').evaluate(e=>e.closest('#scene-shell')===null),true);assert.equal(await p1.evaluate(()=>CloudSync.getNpcTradeContext()),null);assert.deepEqual(H.issues,[]);
  console.log('PASS individual NPC directory and independent stocks, legacy migration preserved, bulk idempotent, atomic 2-item buy/sell, remote stock refused, duplicate receipt');
 }finally{await H.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
