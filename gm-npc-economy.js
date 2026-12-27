/* GM-only executor. A transaction reads current clock, overrides, ledger,
 * resident and stock documents before any write, even on a retry. */
(function(){
 'use strict';
 const E=()=>window.MareNpcEconomy,$=id=>document.getElementById(id);
 let active=null,busy=false,pending=false,lastTime=null,lastMeta=null,retry=null,epoch=0,unwatch=null;
 const refFor=code=>window.GmBridge.db().collection('sessions').doc(code);
 const current=(code,token)=>active===code&&token===epoch&&window.GmBridge.code()===code;
 const validParty=(p,uid)=>p?.worldMode==='individual'&&p.status==='active'&&p.gmUid===uid;
 const blank=(minute)=>({version:1,cursor:minute,paused:false,purchases:0,supplies:0,needs:0,recent:[],orderMerchants:[]});
 const stamp=t=>'День '+Math.floor(t/1440)+' · '+GameClock.format(t);
 const name=id=>MareNpcCatalog.get(id)?.name||id;
 function line(e){
  const who=name(e.npcId),shop=name(e.merchantId);
  if(e.kind==='communityOpened')return 'Новое дело: '+who+' — «'+e.title+'» (житель ждёт помощи).';
  if(e.kind==='communityClosed')return 'Дело решено без героев: «'+e.title+'» — помог(ла) '+name(e.helperId)+', просьба '+who+' закрыта.';
  const notes=(e.ordersOpened?.length?' · Новый запрос: '+e.ordersOpened.join(', '):'')+(e.ordersFilled?.length?' · Запас пополнен: '+e.ordersFilled.join(', '):'');
  if(e.kind==='purchase')return who+' покупает у '+shop+' ×'+e.qty+' «'+e.item+'» за '+e.gold+' зол.'+(e.consumed?' (потреблено)':'')+notes;
  if(e.kind==='supply')return who+' поставляет '+shop+' ×'+e.qty+' «'+e.item+'» за '+e.gold+' зол.'+notes;
  if(e.kind==='restocked')return 'Запросы торговца '+shop+' закрыты: '+e.ordersFilled.join(', ');
  return who+' не смог купить нужное у '+shop+notes;
 }
 function render(meta,error){
  const box=$('gm-world-economy');if(!box)return;
  if(!$('gm-community-hint')){const hint=document.createElement('p');hint.id='gm-community-hint';hint.style.cssText='font-size:13px;opacity:.8';hint.textContent='По общим часам появляются небольшие просьбы жителей; через два дня сосед может помочь вместо героев, если никто не взял дело. Принятые и сюжетные квесты не закрываются автоматически. Пауза пропускает события, но не останавливает игровой календарь. Отдельной просьбой можно управлять в редакторе диалогов жителя.';box.querySelector('summary').after(hint);}
  box.hidden=!active;const shortcut=$('gm-world-economy-shortcut');if(shortcut)shortcut.hidden=!active;const status=$('gm-world-economy-status'),list=$('gm-world-economy-log'),toggle=$('gm-world-economy-toggle');
  if(!active)return;
  status.textContent=error||(!meta?'Ожидание запуска общих часов':(meta.paused?'Приостановлено мастером':'Обработано до '+stamp(meta.cursor))+' · покупок '+meta.purchases+' · поставок '+meta.supplies+' · неудовлетворённых потребностей '+meta.needs+(lastTime>meta.cursor&&!meta.paused?' · догоняет часы':''));
  toggle.textContent=meta?.paused?'Возобновить жизнь мира':'Приостановить жизнь мира';
  toggle.disabled=!meta;
  list.replaceChildren(...(meta?.recent||[]).slice().reverse().map(e=>{const li=document.createElement('li');li.textContent=stamp(e.minute)+' — '+line(e);return li;}));
 }
 async function step(code,observed){
  const db=GmBridge.db(),ref=refFor(code),metaRef=ref.collection('npcEconomyMeta').doc('world'),uid=firebase.auth().currentUser?.uid;
  for(let attempt=0;attempt<5;attempt++){
   try{return await db.runTransaction(async tx=>{
   const pd=await tx.get(ref),md=await tx.get(metaRef),party=pd.data(),now=GameClock.now(party);
   if(!validParty(party,uid)||now===null)return {done:true,meta:null};
   const meta=md.exists?md.data():blank(Math.min(observed,now));
   if(!md.exists){tx.set(metaRef,meta);return {done:meta.cursor>=now,meta};}
   // Paused time is explicitly discarded on resume. Never replay it.
   if(meta.paused||meta.cursor>=now)return {done:true,meta};
   const minute=E().nextSlot(meta.cursor);
   if(minute>now){const next={...meta,cursor:now};tx.set(metaRef,next);return {done:true,meta:next};}
   const eventRef=ref.collection('npcWorldEvents').doc('slot-'+minute),eventDoc=await tx.get(eventRef);
   if(eventDoc.exists){const err=Error('Найдена квитанция при несовпадающей отметке времени. Нужна проверка мастера.');err.receiptMinute=minute;throw err;}
   const world=await tx.get(ref.collection('npcState').doc('world')),overrides=MareNpcSchedule.read(world.data());
   const candidates=E().plan(party,overrides,minute),records=[],pendingOrders=new Set(meta.orderMerchants||[]),stockState=new Map();
   const jobRows=party.npcJobRequests||[],directoryIDs=new Set(Object.values(party.merchantDirectory||{}).map(v=>v.npcId));
   const pendingJob=r=>['pending','offered'].includes(r.status);
   for(const r of jobRows)if(r.needKey&&pendingJob(r)&&directoryIDs.has(r.npcId))pendingOrders.add(r.npcId);
   const published=stock=>!(stock.generatedOnDay>Math.floor(minute/1440)||Number(stock.publishedAtMinute)>minute);
   // Each resident and merchant appears at most once in a slot.
   // Read all documents before issuing any update (required by Firestore).
   const snapshots=await Promise.all(candidates.map(async c=>{
    const rr=ref.collection('npcWorldResidents').doc(c.npcId),sr=ref.collection('npcMerchantStocks').doc(c.merchantId);
    const [rd,sd]=await Promise.all([tx.get(rr),tx.get(sr)]);return {c,rr,sr,rd,sd};
   }));
   for(const {c,rr,sr,rd,sd} of snapshots){
    if(!sd.exists){stockState.set(c.merchantId,null);pendingOrders.delete(c.merchantId);continue;}
    const stock=sd.data(),n=MareNpcCatalog.get(c.npcId);
    if(stock.npcId!==c.merchantId||stock.cityId!==c.cityId||stock.disposition<=-2||!n||!Number.isSafeInteger(stock.gold)||stock.gold<0||!Array.isArray(stock.items))continue;
    // A shop published after this historical minute cannot retroactively
    // transact in earlier days; the original publishing day is authoritative.
    if(!published(stock))continue;stockState.set(c.merchantId,stock);
    const before=E().state(n,rd.data()),r=c.kind==='supply'?E().supply(c,n,before,stock,minute,typeof allItems==='undefined'?[]:allItems):E().purchase(c,n,before,stock,minute);
    const order=E().orders(stock,r?.stock,r?.event,minute);
    if(!r&&!order)continue;
    const result=r||{resident:before,event:{kind:'restocked',npcId:n.id,merchantId:c.merchantId,cityId:c.cityId,sceneId:c.sceneId,minute,gold:0},stock:null};
    const event={...result.event,budgetBefore:before.budget,budgetAfter:result.resident.budget,shopGoldBefore:stock.gold,shopGoldAfter:result.stock?.gold??stock.gold,
     ...(order?{ordersOpened:order.opened,ordersFilled:order.filled}:{})};
    if(event.budgetBefore+event.shopGoldBefore!==event.budgetAfter+event.shopGoldAfter)throw Error('Нарушен баланс золота мира.');
    if(order){if(order.worldOrders.length)pendingOrders.add(c.merchantId);else pendingOrders.delete(c.merchantId);}
    if(result.stock||order)stockState.set(c.merchantId,{...stock,...result.stock,...(order?{worldOrders:order.worldOrders}:{})});
    records.push({rr,sr,resident:r?{...result.resident,last:event}:null,stock:order?{...result.stock,worldOrders:order.worldOrders}:result.stock,event});
   }
   // A player may replenish a request between visits. Reconcile tracked
   // open orders in spare capacity independently of a customer's presence.
   const selected=new Set(candidates.map(c=>c.merchantId));
   let checked=0;
   const waiting=[...pendingOrders].filter(id=>!selected.has(id)),offset=Math.floor(minute/15)%Math.max(1,waiting.length);
   for(const id of [...waiting.slice(offset),...waiting.slice(0,offset)]){
    if(candidates.length+checked>=E().MAX)break;checked++;
    const sr=ref.collection('npcMerchantStocks').doc(id),sd=await tx.get(sr),stock=sd.data();
    if(!sd.exists){stockState.set(id,null);pendingOrders.delete(id);continue;}
    if(!published(stock))continue;stockState.set(id,stock);
    if(!stock.worldOrders?.length){pendingOrders.delete(id);continue;}
    const r=E().orders(stock,null,null,minute);
    if(!r)continue;
    if(!r.worldOrders.length)pendingOrders.delete(id);
    stockState.set(id,{...stock,worldOrders:r.worldOrders});
    records.push({sr,resident:null,stock:{worldOrders:r.worldOrders},event:{kind:'restocked',npcId:id,merchantId:id,cityId:stock.cityId,sceneId:null,minute,gold:0,budgetBefore:0,budgetAfter:0,shopGoldBefore:stock.gold,shopGoldAfter:stock.gold,ordersOpened:[],ordersFilled:r.filled}});
   }
   // Use spare slot capacity; a civic request never displaces a stock
   // transaction and the immutable receipt stays within its existing limit.
   const D=window.MareNpcDialogue,storyState={...(party.npcStoryState||{})},communityEvents=[];
   const possible=D.communityPlan(party,overrides,minute,Math.min(2,E().MAX-records.length));
   // Authored/published dialogue supersedes its built-in local request.
   // Read before all writes; the same session transaction serializes against
   // the hero accepting a request or a second GM tab processing this slot.
   const custom=await Promise.all(possible.map(a=>tx.get(ref.collection('npcDialogues').doc(a.npcId))));
   for(const [i,a] of possible.entries()){
    if(custom[i].exists||(!storyState[a.key]&&Object.keys(storyState).length>=1000))continue;
    storyState[a.key]=a.record;
    const {record,...event}=a;communityEvents.push({...event,gold:0});
   }
   const events=[...records.map(r=>r.event),...communityEvents],next={...meta,cursor:minute,purchases:meta.purchases+events.filter(e=>e.kind==='purchase').length,supplies:meta.supplies+events.filter(e=>e.kind==='supply').length,needs:meta.needs+events.filter(e=>e.kind==='need').length,recent:[...meta.recent,...events].slice(-18),orderMerchants:[...pendingOrders].slice(0,117)};
   // Jobs not yet accepted may disappear when somebody actually replenishes
   // the stock. Already agreed contracts stay valid and master-reviewed.
   const W=window.MareNpcWorkOffers,jobs=jobRows,expired=jobs.map(r=>{
    if(!pendingJob(r))return r;
    if(!W.liveMember(party,r.uid))return {...r,status:'expired'};
    if(!r.needKey)return r;
    if(!directoryIDs.has(r.npcId))return {...r,status:'expired'};
    if(stockState.has(r.npcId)&&!W.needActive(stockState.get(r.npcId),r.needKey))return {...r,status:'expired'};
    return r;
   });
   if(expired.some((r,i)=>r!==jobs[i])||communityEvents.length)tx.update(ref,{...(expired.some((r,i)=>r!==jobs[i])?{npcJobRequests:expired}:{}),...(communityEvents.length?{npcStoryState:storyState}:{})});
   for(const r of records){if(r.resident)tx.set(r.rr,r.resident);if(r.stock)tx.update(r.sr,r.stock);}
   tx.set(eventRef,{version:1,minute,events});tx.set(metaRef,next);
   return {done:minute>=now,meta:next};
   });}catch(err){
    // Optimistic web transactions can observe a newer receipt after reading
    // an older cursor. Verify the fresh server cursor and retry without writes;
    // a genuinely orphaned receipt must still halt for master review.
    if(!Number.isSafeInteger(err.receiptMinute)||attempt===4)throw err;
    const fresh=await metaRef.get({source:'server'});
    if(!fresh.exists||fresh.data().cursor<err.receiptMinute)throw err;
   }
  }
 }
 async function pump(){
  if(!active||lastTime===null||busy)return;
  const code=active,token=epoch,observed=lastTime;busy=true;pending=false;
  try{
   let result;
   // Bounded work per pass, yield after four slots when skipping many days.
   for(let i=0;i<4;i++){result=await step(code,observed);if(!current(code,token))return;lastMeta=result.meta;render(lastMeta);if(result.done)break;}
   if(result&&!result.done)pending=true;
  }catch(e){if(current(code,token)){render(lastMeta,'Экономика не синхронизирована: '+(e.message||'ошибка'));retry=setTimeout(()=>{retry=null;pump();},10000);}}
  finally{busy=false;if(pending&&!retry&&active)setTimeout(pump,50);}
 }
 function watch(code,party){
  const next=party?.worldMode==='individual'&&party.status==='active'?code:null;
  if(active!==next){
   unwatch?.();unwatch=null;active=next;epoch++;lastTime=null;lastMeta=null;pending=false;if(retry)clearTimeout(retry);retry=null;render(null);
   if(active){const token=epoch;unwatch=refFor(active).collection('npcEconomyMeta').doc('world').onSnapshot(doc=>{
    if(!current(next,token)||!doc.exists)return;
    const m=doc.data();if(lastMeta&&m.cursor<lastMeta.cursor)return;lastMeta=m;render(m);
   },()=>{if(current(next,token))render(lastMeta,'Нет доступа к журналу экономики.');});}
  }
  if(!next)return;
  const time=GameClock.now(party);if(time===null||time===lastTime)return;
  lastTime=time;pending=true;if(!retry)pump();
 }
 async function toggle(){
  if(!active||!lastMeta)return;
  const code=active,token=epoch,ref=refFor(code),db=GmBridge.db(),uid=firebase.auth().currentUser?.uid,desired=!lastMeta.paused;
  try{
   lastMeta=await db.runTransaction(async tx=>{
    const pd=await tx.get(ref),mr=ref.collection('npcEconomyMeta').doc('world'),md=await tx.get(mr),p=pd.data(),now=GameClock.now(p);
    if(!validParty(p,uid)||now===null||!md.exists)throw Error('Нет активных игровых часов.');
    const m=md.data(),next={...m,paused:desired,cursor:Math.max(m.cursor,now)};tx.set(mr,next);return next;
   });
   if(current(code,token)){render(lastMeta);pending=true;await pump();}
  }catch(e){if(current(code,token))render(lastMeta,e.message);}
 }
 window.MareNpcEconomyController={watch,toggle,step};
})();
