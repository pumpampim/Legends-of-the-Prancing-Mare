const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{
 const {gm,players:[p],H,code}=await S.setupSession(),key='alchemist2@Вайтран';
 const session=()=>H.store['sessions/'+code].doc,sheet=()=>H.store['characters/p1'].doc;
 try{
  await p.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=10000;updateAll();saveLocalStorage(true);});
  await gm.evaluate(async()=>{document.getElementById('merchant-hold-select').value='Вайтран';window.renderMerchantTypeSelect();document.getElementById('merchant-type-select').value='alchemist2';await refreshMerchantStock();});
  await S.until('gold and stock',()=>sheet().gold===10000&&session().merchantStocks?.[key]?.items?.length>2);
  await p.waitForFunction(key=>CloudSync.getSessionData()?.merchantStocks?.[key]?.items?.length>2,key);
  await p.evaluate(key=>{openTab({currentTarget:document.querySelector('.tab-link[onclick*="tab12"]')},'tab12');renderBuyList();document.getElementById('buy-merchant-type').value=key;onBuyMerchantChanged();},key);
  await p.evaluate(key=>{MareCartUi.addBuy(key,0);MareCartUi.addBuy(key,1);const original=CloudSync.commitMerchantCart;window.realCartCommit=original;CloudSync.commitMerchantCart=async q=>{window.cartTestQuote=q;return original(q);};},key);
  assert.match(await p.locator('#buy-cart').innerText(),/2 поз./);
  const oldGold=sheet().gold,oldMerchantGold=session().merchantStocks[key].gold;
  const result=await p.evaluate(()=>MareCartUi.submit('buy'));
  assert.equal(result,true,await p.locator('#buy-cart').textContent());
  const quote=await p.evaluate(()=>window.cartTestQuote);
  await S.until('one payment',()=>sheet().gold===oldGold-quote.total&&session().merchantStocks[key].gold===oldMerchantGold+quote.total);
  const inventory=JSON.stringify(sheet().inventory),ledger=JSON.stringify(sheet().marketBought),progress=JSON.stringify(sheet().skillProgress);
  assert.equal(sheet().merchantCartReceipts.filter(x=>x===quote.id).length,1);
  assert.equal(await p.evaluate(()=>CloudSync.commitMerchantCart(window.cartTestQuote)),true);
  assert.equal(sheet().gold,oldGold-quote.total);assert.equal(JSON.stringify(sheet().inventory),inventory);assert.equal(JSON.stringify(sheet().marketBought),ledger);assert.equal(JSON.stringify(sheet().skillProgress),progress);
  // One line disappears between review and checkout: absolutely nothing commits.
  await p.waitForFunction(key=>CloudSync.getSessionData()?.merchantStocks?.[key]?.items?.length>=2,key);
  await p.evaluate(key=>{MareCartUi.addBuy(key,0);MareCartUi.addBuy(key,1);const original=CloudSync.commitMerchantCart;CloudSync.commitMerchantCart=async q=>{window.rejectedQuote=q;throw Error('network test');};},key);
  // Capture an actual reviewed quote without spending, then invalidate one stock row.
  await p.evaluate(()=>MareCartUi.submit('buy'));const stale=await p.evaluate(()=>window.rejectedQuote);
  const live=await p.evaluate(([key,stale])=>CloudSync.getSessionData().merchantStocks[key].items.findIndex(i=>MareMerchantCart.identity(i,'qty')===stale.lines[1].id),[key,stale]);
  assert.ok(live>=0);
  await gm.evaluate(async ([code,key,live])=>{const ref=firebase.firestore().doc('sessions/'+code),d=(await ref.get()).data(),items=d.merchantStocks[key].items.slice();items.splice(live,1);await ref.update({['merchantStocks.'+key+'.items']:items});},[code,key,live]);
  const failed=await p.evaluate(async q=>{try{await window.realCartCommit(q);return 'OK';}catch(e){return e.message;}},stale);
  assert.match(failed,/изменил/);assert.equal(sheet().gold,oldGold-quote.total);assert.equal(JSON.stringify(sheet().inventory),inventory);
  // Retry the uncertain request through the UI using the same receipt. A definite stock rejection unlocks the cart.
  await p.evaluate(()=>{CloudSync.commitMerchantCart=window.realCartCommit;return MareCartUi.submit('buy');});
  await p.locator('#buy-cart').getByRole('button',{name:'Очистить корзину'}).click();
  // Sell both purchased stacks in one payment, retaining anti-arbitrage caps.
  await p.evaluate(key=>{CloudSync.commitMerchantCart=window.realCartCommit;document.getElementById('sell-merchant-type').value='stock:'+key;onSellMerchantChanged();},key);
  await p.waitForFunction(names=>names.every(name=>playerInventory.some(i=>i.name===name&&i.count>0)),quote.lines.map(r=>r.name));
  const soldIds=await p.evaluate(names=>names.map(name=>playerInventory.find(i=>i.name===name).itemId),quote.lines.map(r=>r.name));
  await p.evaluate(ids=>{ids.forEach(id=>MareCartUi.addSell(id,1));const original=CloudSync.commitMerchantCart;CloudSync.commitMerchantCart=q=>{window.sellQuote=q;return original(q);};},soldIds);
  assert.match(await p.locator('#sell-cart').innerText(),/2 поз./);
  const sold=await p.evaluate(()=>MareCartUi.submit('sell'));assert.equal(sold,true,await p.locator('#sell-cart').textContent());
  const sq=await p.evaluate(()=>window.sellQuote);
  await S.until('sale payment',()=>sheet().gold===oldGold-quote.total+sq.total);
  assert.ok(sq.total<=quote.total*.9);assert.equal(sheet().merchantCartReceipts.filter(x=>x===sq.id).length,1);
  assert.deepEqual(H.issues,[]);
  console.log('PASS 2-item buy and sell, one shared payment each, durable XP/ledger and duplicate receipt, stale stock rollback, anti-arbitrage cap');
 }finally{await H.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
