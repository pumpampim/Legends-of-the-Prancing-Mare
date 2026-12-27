/* Basket uses exactly the existing shop prices and source stacks. A quote is
 * reviewed by the player and validated again against the transaction snapshot.
 * No pending cart is a write; a duplicate receipt cannot repeat a purchase. */
(function(){
 'use strict';
 function stable(v){if(v===undefined)return 'null';if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(stable).join(',')+']';return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';}
 function identity(row,field){const c={...row};delete c[field];return stable(c);}
 function normalizedItem(row){const c=JSON.parse(JSON.stringify(row));if(typeof enrichItemFromDb==='function')enrichItemFromDb(c);if((typeof c.weaponDmg==='number'||typeof c.armorValue==='number')&&typeof ensureTemperState==='function'&&!(typeof isAmmoItem==='function'&&isAmmoItem(c))){ensureTemperState(c);if(typeof normalizeUpgradeMaterial==='function')normalizeUpgradeMaterial(c);}return c;}
 function sellIdentity(row){return identity(normalizedItem(row),'count');}
 function priceState(sheet){
  const keys=['race','orcVariant','faithGod','faithRank','gameYear','gameMonth','gameDayNum','skills','perkStates','activeTimedEffects','paladin','marketBought','guildsData','supernaturalState','reputationByRegion','characterLevel','equippedSlots'];
  const state={};for(const k of keys)state[k]=sheet[k]??null;
  const equipped=new Set(Object.values(sheet.equippedSlots||{}).filter(Boolean));
  state.equipped=(sheet.inventory||[]).filter(i=>equipped.has(i.itemId)).map(i=>identity(i,'count')).sort();
  return stable(state);
 }
 function partyState(d,stock,uid){const day=window.GameClock?.heroData(d,uid).gameDayCounter??d.gameDayCounter??0;return stable([day,d.partyDateAnchor||null,d.activeHoliday||null,stock.hold,stock.disposition||0,stock.npcId||null,stock.label||'',stock.investors||[]]);}
 const mk=n=>String(n||'').replace(/ \((Хорошее|Качественное|Отличное|Безупречное|Эпическое|Легендарное)\)$/,'');
 function consume(ledger,it,qty){const key=ledger[mk(it.name)]?mk(it.name):it.name,r=ledger[key];if(!r)return;r.qty-=Math.min(qty,r.qty);if(r.qty<=0)ledger[key]=null;}
 function note(ledger,name,qty,unit){const k=mk(name),r=ledger[k]||{qty:0,unit:0},q=r.qty+qty;ledger[k]={qty:q,unit:(r.qty*r.unit+qty*unit)/q};}
 function skillReward(sheet,lines,purchase){
  const skills=(sheet.skills||[]).slice(),progress={...(sheet.skillProgress||{})},i=skillNames.indexOf('Красноречие');
  if(i<0||!skills.length)throw Error('Не удалось проверить навык Красноречия.');
  let level=Number(sheet.levelUpProgress)||0,totalSuccess=0;
  for(const row of lines){
   const carry=(Number(progress._speechCarry)||0)+calcSpeechSuccesses(row.total,purchase,!!row.offProfile)*SPEECH_TRADE_XP_FACTOR;
   const n=Math.floor(carry+1e-9);progress._speechCarry=Math.round((carry-n)*100)/100;totalSuccess+=n;
   for(let j=0;j<n;j++){
    const raw=Number(skills[i])||10,own=Math.min(SKILL_MAX,raw+((raceSkillBonuses[sheet.race]||{})['Красноречие']||0)),needed=getSuccessesNeededForSkill(own);
    const gain=(sheet.activeTimedEffects||[]).some(e=>e?.id==='eff-wellrested')?1.1:1;
    progress[i]=Math.round(((Number(progress[i])||0)+gain)*100)/100;
    if(progress[i]>=needed){progress[i]=Math.round((progress[i]-needed)*100)/100;if(raw<100){skills[i]=String(raw+1);level++;}}
   }
  }
  return {skills,skillProgress:progress,levelUpProgress:level,successes:totalSuccess};
 }
 function plan(data,draft,sheet,uid,quote){
  const stock=data.merchantStocks?.[quote.key];
  const underground=!!(stock?.dungeonSceneId&&window.MareNpcDialogue?.dungeonView(data,uid)?.sceneId===stock.dungeonSceneId);
  if(!stock||stock.pets||stock.disposition<=-2||data.participants?.[uid]?.inTown===false&&!underground)throw Error('Лавка недоступна.');
  if(priceState(sheet)!==quote.sheetState||partyState(data,stock,uid)!==quote.partyState)throw Error('Цена или состояние листа изменились. Проверь корзину заново.');
  const date=data.worldMode==='individual'&&window.GameClock?.partyDate(GameClock.heroData(data,uid));
  if(date&&(Number(sheet.gameYear)!==date.year||Number(sheet.gameMonth)!==date.month||Number(sheet.gameDayNum)!==date.date))throw Error('Дата листа ещё не синхронизирована. Проверь корзину заново.');
  if(!Array.isArray(quote.lines)||!quote.lines.length||quote.lines.length>50)throw Error('Некорректная корзина.');
  if(!['buy','sell'].includes(quote.mode))throw Error('Некорректная сделка.');
  const purchase=quote.mode==='buy',items=(stock.items||[]).slice(),ledger=JSON.parse(JSON.stringify(sheet.marketBought||{})),seen=new Set();
  let total=0;
  for(const row of quote.lines){
   if(seen.has(row.id)||!Number.isSafeInteger(row.qty)||row.qty<1||!Number.isSafeInteger(row.total)||row.total<0)throw Error('Некорректная позиция корзины.');
   seen.add(row.id);total+=row.total;
   if(purchase){
    const idx=items.findIndex(i=>identity(i,'qty')===row.id);
    const source=items[idx];
    if(!source||source.pet||(source.qty||1)<row.qty)throw Error('Товар «'+row.name+'» или его количество изменились.');
    if(row.unit<1||row.total!==row.qty*row.unit||!Number.isSafeInteger(row.unit))throw Error('Некорректная цена.');
    if(sheet.supernaturalState?.cult?.halfBuy&&row.halfEligible)throw Error('Разовую скидку нужно использовать отдельной покупкой.');
    const remaining=(source.qty||1)-row.qty;
    if(remaining)items[idx]={...source,qty:remaining};else items.splice(idx,1);
    const staff=source.type==='staff'||source.category==='Посохи',entry=source.playerItem||{
     itemId:source.name,name:source.name,weight:source.weight||0,category:source.category||'',effect:source.effect||'',price:source.price,slot:staff?'ranged':source.slot,armorValue:source.armor,weaponDmg:source.dmg,capacity:source.capacity,thrown:source.thrown,throwKind:source.throwKind,isStaff:staff||undefined
    };
    const bought=draft.add(normalizedItem(entry),row.qty),prev=Number(bought.boughtUnit)||0,prevN=bought.count-row.qty;
    bought.boughtUnit=prev&&prevN?(prev*prevN+row.total)/bought.count:row.unit;
    bought.boughtQty=Math.min(bought.count,(Number(bought.boughtQty)||0)+row.qty);
    note(ledger,source.name,row.qty,row.unit);
   }else{
    const source=(sheet.inventory||[]).find(i=>i.itemId===row.id);
    if(!source||sellIdentity(source)!==row.item||source.count<row.qty)throw Error('Предмет «'+row.name+'» изменился или его уже нет.');
    if(source.stolen&&!row.stolenAllowed)throw Error('Торговец не принимает краденое.');
    const calculated=marketSellTotal(source,row.qty,row.unit,ledger).total;
    if(!Number.isSafeInteger(row.unit)||row.unit<0||calculated!==row.total)throw Error('Цена выкупа изменилась.');
    const pi=normalizedItem(source);delete pi.count;const entry={name:source.name,category:source.category||'',price:source.price,weight:source.weight||0,effect:source.effect||'',playerItem:pi,sig:JSON.stringify(pi)};
    if(typeof source.weaponDmg==='number')entry.dmg=source.weaponDmg;if(typeof source.armorValue==='number')entry.armor=source.armorValue;if(source.slot)entry.slot=source.slot;if(typeof source.capacity==='number')entry.capacity=source.capacity;
    const idx=items.findIndex(i=>i.name===entry.name&&(i.sig||'')===entry.sig&&i.price===entry.price);
    if(idx>=0)items[idx]={...items[idx],qty:(items[idx].qty||1)+row.qty};else items.push({...entry,qty:row.qty});
    draft.take(row.id,row.qty);const rest=draft.patch.inventory.find(i=>i.itemId===row.id);
    if(rest&&rest.boughtQty){rest.boughtQty=Math.max(0,rest.boughtQty-row.qty);if(!rest.boughtQty){delete rest.boughtQty;delete rest.boughtUnit;}}
    consume(ledger,source,row.qty);
   }
  }
  if(!Number.isSafeInteger(total)||total!==quote.total)throw Error('Сумма корзины изменилась.');
  if(!purchase&&stock.gold<total)throw Error('У торговца недостаточно золота для всей корзины.');
  draft.cost=purchase?total:-total;
  const xp=skillReward(sheet,quote.lines,purchase);delete xp.successes;
  Object.assign(draft.patch,xp,{marketBought:ledger,merchantCartReceipts:[...(sheet.merchantCartReceipts||[]).slice(-99),quote.id]});
  return {merchantStocks:{...data.merchantStocks,[quote.key]:{...stock,items,gold:(stock.gold||0)+draft.cost}}};
 }
 window.MareMerchantCart={stable,identity,sellIdentity,priceState,partyState,consume,note,skillReward,plan};
})();
