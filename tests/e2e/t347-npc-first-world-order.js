const assert=require('node:assert/strict'),S=require('./setup');
(async()=>{const {gm,players:[p],H,code}=await S.setupSession({worldMode:'individual'});const pre='sessions/'+code,doc=x=>H.store[pre+'/'+x]?.doc,meta=()=>doc('npcEconomyMeta/world'),sheet=()=>H.store['characters/p1'].doc;
try{
 await p.evaluate(()=>{finishCreation();document.getElementById('char-gold').value=1000;updateAll();saveLocalStorage(true);});
 await gm.evaluate(()=>{document.getElementById('merchant-hold-select').value='Вайтран';renderMerchantTypeSelect();return openHoldMerchants();});
 const dest=await gm.evaluate(()=>{const c=MareNpcEconomy.plan(GmBridge.data(),{},2070).find(x=>x.kind==='supply'&&x.cityId==='whiterun');if(!c)return null;const item=allItems.find(i=>i.name===c.item);return{...c,item:{name:item.name,category:item.category,price:item.price,weight:item.weight||0,qty:2}};});assert(dest);
 const id=dest.merchantId,stock=()=>doc('npcMerchantStocks/'+id);
 // Reuse the actual shortage function to establish a previously open request.
 await gm.evaluate(([code,id,item])=>{const items=[item],o=MareNpcEconomy.orders({items,worldOrders:[]},null,{kind:'need',requestedItem:item.name},660);if(!o)throw Error('Не создан реальный запрос');return firebase.firestore().doc('sessions/'+code+'/npcMerchantStocks/'+id).update({items,worldOrders:o.worldOrders});},[code,id,dest.item]);
 await gm.evaluate(()=>{document.getElementById('gg-city-select').value='whiterun';return GmGrid.openCity();});
 await gm.evaluate(()=>{document.getElementById('clock-start').value='11:00';return gmStartClock();});await S.until('initialized',()=>meta()?.cursor===660);
 const position=async(minute,rev)=>{const pos=await p.evaluate(([id,minute,rev])=>{const n=MareNpcSchedule.effective(MareNpcCatalog.get(id),minute),g=MareCityMaps.grid(n.sceneId),G=GridCore,used=new Set(MareNpcSchedule.forScene(n.sceneId,minute).map(n=>G.key(n.x,n.y)));for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(G.passable(g,x,y)&&!used.has(G.key(x,y))&&G.feet({x,y},n)===5&&G.losFigures(g,{x,y},n))return{sceneId:n.sceneId,mapVersion:MareCityMaps.sceneVersion(n.sceneId),x,y,rev};},[id,minute,rev]);assert(pos);await gm.evaluate(([code,pos])=>firebase.firestore().doc('sessions/'+code).update({'cityScenes.whiterun.positions.p1':pos}),[code,pos]);await p.waitForFunction(rev=>CloudSync.sceneSnapshot()?.positionRev===rev,rev);};
 const talk=async(choice)=>p.evaluate(([id,code,choice])=>{const v=CloudSync.sceneSnapshot();return CloudSync.npcDialogue({npcId:id,sessionKey:code,id:v.id,rev:v.rev,positionRev:v.positionRev,sceneId:v.sceneId,...(choice?{choiceId:choice,choicePath:[],dialogueRev:0}:{})},!!choice);},[id,code,choice]);
 await position(660,1);const q=(await talk()).dialogue.choices.find(c=>c.id.startsWith('wq-'));assert(q);await talk(q.id);await S.until('accepted',()=>sheet().playerQuests?.some(q=>q.worldOrder&&q.status==='active'));
 const gold=sheet().gold,rep=JSON.stringify(sheet().reputationByRegion),inventory=JSON.stringify(sheet().inventory);
 // Advance the actual shared clock. A resident performs the next-morning
 // supply without any player action; the GM economy executor closes it.
 await gm.evaluate(()=>gmAdvanceClock(1410));await S.until('supply processed',()=>meta()?.cursor===2070,60000);
 const events=doc('npcWorldEvents/slot-2070')?.events||[];const event=events.find(e=>e.merchantId===id&&e.kind==='supply'&&e.item===dest.item.name);assert(event,JSON.stringify(events));assert(event.ordersFilled?.includes(dest.item.name));assert(!stock().worldOrders.some(o=>o.item===dest.item.name));
 const refresh=await p.evaluate(()=>CloudSync.refreshWorldQuests());assert.equal(refresh.checked,1);await S.until('closed quest',()=>sheet().playerQuests.some(q=>q.worldOrder&&q.status==='abandoned'));await position(630,2);const closed=await talk();assert.match(closed.dialogue.worldNotice,/Запас пополнен/);
 const stale=await talk(q.id);assert.match(stale.reply,/не требуется/);assert.equal(sheet().gold,gold);assert.equal(JSON.stringify(sheet().reputationByRegion),rep);assert.equal(JSON.stringify(sheet().inventory),inventory);assert.deepEqual(H.issues,[]);
 console.log('PASS actual clock-driven NPC supply fulfills the same accepted world request, player returns too late, no arbitrary reward');
}finally{await H.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
