'use strict';
// Two actual player pages in the same disposable Auth/Firestore session.
// The cart's transaction must use the buyer's own clock, not the world anchor.
const assert=require('node:assert/strict');
const {opener,run}=require('./site.cjs');
run(async browser=>{
 const errors=[],open=opener(browser,errors),gm=await open('gm.html');
 await gm.waitForSelector('#no-session-block');
 await gm.evaluate(()=>{document.getElementById('gm-world-mode').value='individual';createSession();});
 await gm.waitForFunction(()=>window.GmBridge?.data()?.worldMode==='individual'&&document.getElementById('merchant-hold-select').options.length>1);
 const code=await gm.evaluate(()=>GmBridge.code()),ref='sessions/'+code,read=p=>gm.evaluate(async p=>(await firebase.firestore().doc(p).get({source:'server'})).data(),p);
 const wait=async(label,check)=>{const end=Date.now()+60000;for(;;){if(await check())return;if(Date.now()>end)assert.fail(label);await new Promise(r=>setTimeout(r,200));}};
 const p=await open('index.html'),k=await open('index.html');
 const join=async(q,name)=>{await q.waitForFunction(()=>CloudSync.isDataReady());await q.evaluate(name=>{document.getElementById('char-name').value=name;finishCreation();document.getElementById('char-gold').value=1000;updateAll();saveLocalStorage(true);},name);await q.waitForFunction(()=>document.querySelector('#st-save-badge.st-save-saved'));await q.evaluate(code=>{document.getElementById('session-code-input').value=code;joinSession();},code);await q.waitForFunction(()=>CloudSync.isDataReady()&&CloudSync.getSessionData()?.status==='active');return q.evaluate(()=>CloudSync.getCurrentUid());};
 const uid=await join(p,'Путник'),other=await join(k,'Спутник');
 const merchant=await gm.evaluate(async()=>{const p=MareNpcServices.profiles().find(p=>p.name==='Сэйма');if(!p)throw Error('Missing Sayma profile');document.getElementById('merchant-hold-select').value=p.hold;renderMerchantTypeSelect();await openHoldMerchants();return p;});
 const stockPath=ref+'/npcMerchantStocks/'+merchant.npcId;
 assert(await read(stockPath));
 await gm.evaluate(([path])=>firebase.firestore().doc(path).update({items:[{name:'Кожа',category:'Кузнечные ингредиенты',price:10,weight:1,qty:5},{name:'Железный слиток',category:'Кузнечные ингредиенты',price:15,weight:1,qty:5}]}),[stockPath]);
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='solitude';return GmGrid.openCity();});
 await gm.evaluate(()=>{document.getElementById('clock-start').value='19:56';return gmStartClock();});
 await gm.evaluate(()=>gmEnablePersonalTime());
 await wait('personal enabled',async()=>(await read(ref)).personalTimeMode===true);
 const time=async u=>{const d=await read(ref);return Math.max(((Number(d.gameDayCounter)||0)*1440+d.clockMinute)*60,d.personalClockByUid?.[u]?.seconds||0);};
 const positions=await p.evaluate(id=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),1196),closed=MareNpcSchedule.effective(MareNpcCatalog.get(id),1201),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,1196).map(n=>G.key(n.x,n.y))),out=[];for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))out.push({sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev:1});return {open:n.available,closed:closed.available,points:out};},merchant.npcId);
 assert.equal(positions.open,true);assert.equal(positions.closed,false);assert(positions.points.length>=2);
 await gm.evaluate(([ref,uid,other,positions])=>firebase.firestore().doc(ref).update({['cityScenes.solitude.positions.'+uid]:positions[0],['cityScenes.solitude.positions.'+other]:positions[1]}),[ref,uid,other,positions.points]);
 for(const q of [p,k])await q.waitForFunction(()=>CloudSync.sceneSnapshot()?.positionRev===1&&CloudSync.sceneSnapshot()?.clockMinute===1196);
 await k.setViewportSize({width:390,height:844});
 const enter=async q=>{await q.locator('#scene-entry').click();const f=q.frameLocator('#scene-frame');await f.locator('[data-npc-id='+merchant.npcId+']').evaluate(e=>e.click());await f.locator('#scene-npc-trade:enabled').click();await q.locator('#scene-sheet-dock #npc-trade-visit').waitFor();assert.equal(await q.locator('#buy-merchant-type').inputValue(),merchant.key);};
 await enter(p);
 const before=await read(stockPath);
 await p.evaluate(key=>{MareCartUi.addBuy(key,0);MareCartUi.addBuy(key,1);const call=CloudSync.commitMerchantCart.bind(CloudSync);CloudSync.commitMerchantCart=q=>{window.lastShopQuote=q;return call(q);};},merchant.key);
 await p.locator('#buy-cart').getByRole('button',{name:'Купить всё'}).click();
 await wait('first cart committed',async()=>await time(uid)===1201*60&&(await read(stockPath)).items.every(i=>i.qty===4));
 const quote=await p.evaluate(()=>window.lastShopQuote),first=await read(stockPath),hero=await read('characters/'+uid);
 assert.equal(first.gold+hero.gold,before.gold+1000);assert.equal(await time(other),1196*60);assert.equal((await read(ref)).clockMinute,1196);
 await p.waitForFunction(()=>CloudSync.sceneSnapshot()?.clockMinute===1201);
 await p.evaluate(q=>CloudSync.commitMerchantCart(q),quote);
 assert.equal(await time(uid),1201*60);assert.deepEqual(await read(stockPath),first);
 // A still-open dock immediately explains closing, without a failed purchase.
 await p.waitForFunction(()=>document.getElementById('buy-merchant-info').textContent.includes('Лавка закрыта'));
 assert.equal(await p.locator('#buy-items-list button').count(),0);
 assert.equal(await p.locator('[data-dock-market=buy]').isVisible(),true);
 // The Skyrim-style dock deliberately shows only the selected Buy/Sell panel.
 await p.locator('[data-market-tab=sell]').click();
 await p.locator('#sell-items-list').waitFor({state:'visible'});
 assert.match(await p.locator('#sell-items-list').textContent(),/Лавка закрыта/);
 assert.equal(await p.locator('#sell-items-list button').count(),0);
 assert.equal(await p.locator('[data-dock-market=buy]').isVisible(),false);
 const refusedSale=await p.evaluate(()=>{const item=playerInventory.find(i=>i.name==='Кожа');if(!item)throw Error('Missing purchased leather');MareCartUi.addSell(item.itemId,1);return MareCartUi.submit('sell');});
 assert.equal(refusedSale,false);assert.equal(await time(uid),1201*60);assert.deepEqual(await read(stockPath),first);assert.equal((await read('characters/'+uid)).gold,hero.gold);
 await p.locator('[data-market-tab=buy]').click();
 await p.locator('[data-dock-market=buy]').waitFor({state:'visible'});
 // The server independently rejects a new quote, even from a stale UI.
 await assert.rejects(p.evaluate(q=>CloudSync.commitMerchantCart({...q,id:'cart-'+crypto.randomUUID()}),quote),/Житель|Торговец/);
 const second=await p.evaluate(key=>{MareCartUi.addBuy(key,0);return MareCartUi.submit('buy');},merchant.key);
 assert.equal(second,false);assert.equal(await time(uid),1201*60);assert.deepEqual(await read(stockPath),first);assert.equal((await read('characters/'+uid)).gold,hero.gold);
 // The other hero's local 19:56 still permits trade through the real mobile dock.
 await enter(k);
 await k.evaluate(key=>MareCartUi.addBuy(key,0),merchant.key);
 await k.locator('#buy-cart').getByRole('button',{name:'Купить всё'}).click();
 await wait('second hero purchase committed',async()=>await time(other)===1201*60&&(await read(stockPath)).items[0].qty===3);
 assert.equal(await time(uid),1201*60);assert.equal((await read(ref)).clockMinute,1196);
 await k.waitForFunction(()=>document.getElementById('buy-merchant-info').textContent.includes('Лавка закрыта'));await k.locator('[data-market-tab=sell]').click();assert.match(await k.locator('#sell-items-list').textContent(),/Лавка закрыта/);
 await gm.evaluate(()=>gmSyncPersonalTime());await wait('synchronized',async()=>(await read(ref)).clockMinute===1201);
 for(const q of [p,k]){await q.reload();await q.waitForFunction(()=>CloudSync.sceneSnapshot()?.clockMinute===1201);const state=await q.evaluate(id=>{const d=CloudSync.getSessionData(),n=MareNpcSchedule.effective(MareNpcCatalog.get(id),GameClock.heroMinute(d,CloudSync.getCurrentUid()));return {working:n.available,clock:CloudSync.sceneSnapshot()?.clockMinute};},merchant.npcId);assert.deepEqual(state,{working:false,clock:1201});}
 assert.deepEqual(errors,[]);
 console.log('PASS actual Solitude store: closing time differs per hero, 2-item cart costs 5 min, duplicate and closed purchase no further debit, mobile second hero buys, master sync and reload');
}).catch(e=>{console.error(e);process.exitCode=1;});
