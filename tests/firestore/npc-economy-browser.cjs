'use strict';
// The production client scripts execute against real local Firebase/Auth,
// not a mocked transaction. No production service is contacted.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {opener,run}=require('./site.cjs');
async function scenario(browser){
 const errors=[],open=opener(browser,errors),gmLogin=randomUUID();
 const gm=await open('gm.html',gmLogin);await gm.waitForSelector('#no-session-block');
 await gm.evaluate(()=>{document.getElementById('gm-world-mode').value='individual';createSession();});
 await gm.waitForFunction(()=>localStorage.getItem('ttrpg_gm_session_code'));
 await gm.waitForFunction(()=>window.GmBridge?.data()?.worldMode==='individual'&&document.getElementById('merchant-hold-select').options.length>1);
 const code=await gm.evaluate(()=>localStorage.getItem('ttrpg_gm_session_code')),path='sessions/'+code;
 const read=p=>gm.evaluate(async p=>(await firebase.firestore().doc(p).get({source:'server'})).data(),p);
 const wait=async(label,check)=>{const end=Date.now()+60000;for(;;){if(await check())return;if(Date.now()>end)assert.fail(label);await new Promise(r=>setTimeout(r,200));}};
 // Publish exactly one known individual shop (not 103 emulator writes).
 const p=await gm.evaluate(()=>MareNpcServices.profiles().find(p=>p.name==='Белетор'));
 assert(p);
 await gm.evaluate(p=>{document.getElementById('merchant-hold-select').value=p.hold;renderMerchantTypeSelect();return openHoldMerchants();},p);
 const result=await gm.locator('#merchant-gen-result').textContent();console.log('Whiterun publication:',result);
 assert(await read(path+'/npcMerchantStocks/'+p.npcId),result||'Stock not published');
 await gm.evaluate(([path,id])=>firebase.firestore().doc(path+'/npcMerchantStocks/'+id).update({items:[{name:'Кожа',category:'Кузнечные ингредиенты',price:10,weight:2,qty:3}]}),[path,p.npcId]);
 const initial=await read(path+'/npcMerchantStocks/'+p.npcId);
 await gm.evaluate(()=>{document.getElementById('clock-start').value='11:00';return gmStartClock();});
 await wait('economy initialized',async()=>(await read(path+'/npcEconomyMeta/world'))?.cursor===660);
 const second=await open('gm.html',gmLogin,true);
 await second.evaluate(code=>localStorage.setItem('ttrpg_gm_session_code',code),code);await second.reload();
 await second.waitForFunction(code=>window.GmBridge?.code()===code,code);
 await Promise.all([gm.evaluate(()=>gmAdvanceClock(75)),second.evaluate(code=>MareNpcEconomyController.step(code,660),code)]);
 await wait('real clock receipt',async()=>(await read(path+'/npcEconomyMeta/world'))?.cursor===735);
 const stock=await read(path+'/npcMerchantStocks/'+p.npcId),receipt=await read(path+'/npcWorldEvents/slot-735');
 const event=receipt.events.find(e=>e.merchantId===p.npcId);
 assert(event&&event.kind==='purchase');assert(stock.worldOrders.some(o=>o.item==='Кожа'));
 assert.equal(stock.gold,initial.gold+event.gold);assert.equal(stock.items[0].qty,2);
 assert.equal(event.budgetBefore+event.shopGoldBefore,event.budgetAfter+event.shopGoldAfter);
 const saved=await read(path+'/npcWorldResidents/'+event.npcId);assert.equal(saved.budget,event.budgetAfter);
 await Promise.all([gm.evaluate(code=>MareNpcEconomyController.step(code,660),code),second.evaluate(code=>MareNpcEconomyController.step(code,660),code)]);
 assert.deepEqual(await read(path+'/npcWorldEvents/slot-735'),receipt);assert.equal((await read(path+'/npcMerchantStocks/'+p.npcId)).gold,stock.gold);
 const outsider=await open('index.html');
 const denied=await outsider.evaluate(async path=>{try{await firebase.firestore().doc(path+'/npcWorldEvents/slot-735').get({source:'server'});return false;}catch(e){return e.code==='permission-denied';}},path);
 assert(denied);assert.deepEqual(errors,[]);
 console.log('OK real NPC clock purchase, private balance, shortage request, two GM browsers, immutable receipt');
}
run(scenario).catch(e=>{console.error(e);process.exitCode=1;});
