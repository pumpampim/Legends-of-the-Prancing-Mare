/* A narrow adapter to the existing sheet, not a second combat/crafting
 * engine. All requests refer to current local sheet entries and the actual
 * visible scene projection. Complex choices keep their original UI. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id),txt=(v,n=180)=>String(v??'').slice(0,n);
 const key=(kind,id,owner)=>window.GridCore.tokenKey(kind,id,owner);
 const uid=()=>window.CloudSync?.getCurrentUid?.();
 let rollRecord=null,completedRoll=null;
 function context(view){return {sessionKey:view.sessionKey,id:view.id,rev:view.rev,tick:view.tick,sceneId:view.sceneId,positionRev:view.positionRev,templateId:view.templateId,mode:view.mode==='city'?'city':'battle',x:view.pos?.x,y:view.pos?.y,used:view.used,summonKey:view.summonTurn?.key,summonX:view.summonTurn?.pos?.x,summonY:view.summonTurn?.pos?.y,summonUsed:view.summonTurn?.used};}
 function theftTargets(view){const party=window.CloudSync?.getSessionData?.(),uid=window.CloudSync?.getCurrentUid?.();return party?.worldMode==='individual'&&party.gmUid!=='solo-master'&&view?.mode!=='city'?(party.enemies||[]).filter(e=>window.MareSceneSession.enemyTheftReach(party,uid,e.id)).map(e=>e.id):[];}
 function restProject(view){
  const party=window.CloudSync?.getSessionData?.(),uid=window.CloudSync?.getCurrentUid?.(),road=party?.roadByUid?.[uid],camp=party?.campState;
  const used=Number(shortRestsUsed)||0,max=Number(SHORT_RESTS_PER_DAY)||2;
  let reason='';
  if(navigator.onLine===false||window.CloudSync?.clockPending?.())reason='Дождись подтверждённого соединения.';
  else if(!view?.pos||Number(view.hero?.hp)<=0)reason='Герой не может отдыхать в этом состоянии.';
  else if(road&&(!camp?.active||camp.roadJourneyId!==road.id))reason='Сначала разбей лагерь или закончи путешествие.';
  else if((party?.enemies||[]).some(e=>e&&Number(e.curHp)>0))reason='Идёт бой — короткий отдых невозможен.';
  else if(used>=max)reason='Лимит коротких отдыхов исчерпан.';
  return {used,max,reason,minutes:GameClock.personalEnabled(party)?GameClock.getRates(party).shortRest:null};
 }
 function equal(a,b){return ['sessionKey','id','rev','tick','sceneId','positionRev','templateId','mode','x','y','used','summonKey','summonX','summonY','summonUsed'].every(k=>(a[k]??null)===(b[k]??null));}
 function alive(view){return !!(view?.pos&&Number(view.hero?.hp)>0);}
 function nowAllowed(view){return alive(view)&&(view.mode==='city'||view.canMove===true)&&!window.CloudSync?.clockPending?.()&&navigator.onLine!==false;}
 function availability(view,kind){
  if(navigator.onLine===false)return 'Нет подключения к сети.';
  if(!view?.pos)return 'Дождись подтверждённой позиции на карте.';
  if(Number(view.hero?.hp)<=0)return 'Персонаж не может действовать без здоровья.';
  if(window.CloudSync?.clockPending?.())return 'Мастер меняет общие часы, дождись обновления.';
  if(view.mode!=='city'&&view.canMove!==true)return 'Сейчас ход другого участника.';
  if(kind==='attack'&&view.mode==='city')return 'Для атаки мастер должен начать бой.';
  try{return combatActionReason(kind)||'';}catch{return '';}
 }
 function visible(view,type,id){
  const k=type==='ally'?key('p',id):type==='corpse'||type==='enemy'?key('e',id):key('s',id,uid());
  return (view.tokens||[]).some(t=>t.key===k&&(type==='corpse'||!t.dead));
 }
 function targetAllowed(view,target){
  if(target==='self'||target==='weapon:melee'||String(target).startsWith('gem:'))return true;
  const i=String(target).indexOf(':');if(i<1)return false;
  const kind=target.slice(0,i),id=target.slice(i+1);
  return ['ally','summon','corpse'].includes(kind)&&visible(view,kind,id);
 }
 const targetStamps=new Map();
 function spellProject(spell,view){
  const card=$('card-'+spell.id),mode=typeof spellCardTargetMode==='function'?spellCardTargetMode(spell.name):'unknown';
  const select=card?.querySelector('.spell-target-select');
  if(select&&!['battle','placement','unknown'].includes(mode)){
   const stamp=JSON.stringify([mode,view.sessionKey,view.tokens.map(t=>[t.key,t.dead]),(activeSummons||[]).map(s=>[s.id,s.name,s.category,s.turnsRemaining]),$('wep-melee-name')?.value,mode==='gem'?SOUL_ORDER.map(k=>countInInventory(soulFilledGemName(k))):null]);
   if(targetStamps.get(spell.id)!==stamp){targetStamps.set(spell.id,stamp);window.populateSpellTargetSelect(select);}
  }
  const opts=select?[...select.options].filter(o=>o.value&&!o.disabled&&targetAllowed(view,o.value)).map(o=>({value:o.value,label:txt(o.textContent)})):[];
  let enhanced=false,enhancedReason='';try{enhancedReason=card?cardEnhancedReason(spell.id):'';enhanced=!!card&&!enhancedReason;}catch{}
  const attack=[...($('attack-action-select')?.options||[])].find(o=>o.value==='spell:'+spell.id||o.value==='control:'+spell.id);
  // Only fully self-contained card casts are executed inside the scene.
  // Placement and damaging/control battle spells keep their original chooser.
  const direct=!!card&&!['battle','placement','unknown'].includes(mode)&&spell.name!=='Равновесие';
  return {mode,direct,enhanced,targets:direct?opts:[],attackAction:attack?.value||null,canAct:nowAllowed(view),reason:availability(view,'cast'),enhancedReason};
 }
 function itemAction(item,pouch=false){
  if(pouch)return item.scroll||item.thrown||pouchEntryIsPoison(item)?null:'pouchDrink';
  if(isFoodItem(item))return 'food';
  if(potionKindOf(item)&&potionKindOf(item)!=='poison')return 'potion';
  if(window.skillBookForItem?.(item))return 'book';
  return null;
 }
 // Armor/jewelry stay with the original equip functions. Hand weapons
 // use the legacy backpack/sheath controls, not arbitrary slot overrides.
 const nonHandSlots={helmet:['helmet','Голова'],chest:['chest','Тело'],robe:['robe','Одеяние'],gloves:['gloves','Перчатки'],boots:['boots','Ноги'],ring:['ring','Кольцо'],amulet:['neck','Амулет'],circlet:['circlet','Обруч'],backpack:['backpack','Рюкзак']};
 function equipmentStamp(){return JSON.stringify([equippedSlots,sheathSlots,$('active-combat-weapon')?.value,$('wep-melee-name')?.value,$('wep-melee-offhand-name')?.value,$('wep-ranged-name')?.value,playerHandsState().free]);}
 function gearLocked(view){return !nowAllowed(view)||!!pendingPlayerAttack;}
 function equipmentProject(item,view,pouch=false){
  if(pouch||!item?.slot||!Object.hasOwn(nonHandSlots,item.slot))return null;
  const [key,label]=nonHandSlots[item.slot],worn=equippedSlots[key]===item.itemId,old=playerInventory.find(i=>i.itemId===equippedSlots[key]);
  return {slot:item.slot,key,label,worn,previous:old?txt(old.name,180):'',allowed:!gearLocked(view),reason:pendingPlayerAttack?'Сначала заверши предыдущую атаку.':availability(view,'item')};
 }
 function handsProject(view){
  const h=currentHandItems(),locked=gearLocked(view),main=[],left=[],moves=[];
  for(const item of playerInventory){
   if(!item?.itemId||item.count<=0||copiesOutsideSheaths(item)<=0)continue;
   const o={value:item.itemId,label:txt(item.name,180),twoHanded:handsTwoHanded(item),copies:copiesOutsideSheaths(item)};
   if(['melee','ranged'].includes(item.slot))main.push(o);
   if(item.slot==='shield'||item.slot==='melee'&&!o.twoHanded)left.push(o);
  }
  const bonus=handsBonusReason(),swap=combatActionReason('swap')||'';
  for(const [side,item] of [['right',h.main],['left',h.left]])if(item){
   moves.push({kind:'stow',side,itemId:item.itemId,label:'Убрать «'+txt(item.name,150)+'» в ножны ('+(side==='right'?'правая':'левая')+')',reason:stowReason(item)||bonus});
  }
  for(const [slot,entry] of Object.entries(sheathSlots)){
   const item=playerInventory.find(i=>i.itemId===entry.holds&&i.count>0),info=sheathInfo(sheathItemAt(slot));
   if(!item||!info||info.kind!==weaponSheathKind(item))continue;
   for(const side of item.slot==='shield'?['left']:handsTwoHanded(item)?['right']:['right','left']){
    moves.push({kind:'draw',side,slot,itemId:item.itemId,label:'Достать «'+txt(item.name,150)+'» ('+SHEATH_SLOT_NAMES[slot]+', '+(handsTwoHanded(item)?'обе руки':side==='right'?'правая':'левая')+')',reason:drawReason(item,side,h)||bonus});
   }
  }
  return {stamp:equipmentStamp(),locked,main,left,moves,swap,mainId:h.main?.itemId||'',leftId:h.left?.itemId||'',mainOccupied:!!h.mainOccupied,leftOccupied:!!h.leftOccupied,mainLabel:h.main?.name||'',leftLabel:h.left?.name||'',free:h.free,label:playerHandsState().label,inCombat:inCombatNow()};
 }
 function assertGear(view,r){assertAction(view,'item');if(pendingPlayerAttack)throw Error('Сначала заверши предыдущую атаку.');if(r.stamp!==equipmentStamp())throw Error('Снаряжение изменилось. Выбери действие заново.');}
 // Session conversation uses the existing channels. Do not copy raw
 // session data: whisper projections include exactly this user's messages.
 function socialProject(view){
  const data=window.CloudSync?.getSessionData?.()||{},me=uid(),participants=data.participants||{};
  const list=a=>Array.isArray(a)?a.filter(m=>m&&typeof m==='object'):[];
  const msg=(m,author,peerId=null)=>({ts:Number.isFinite(Number(m.ts))?Number(m.ts):0,author:txt(author||'Игрок',180),text:txt(m.text,1500)+(String(m.text??'').length>1500?'…':''),...(peerId?{peerId}: {})});
  const chronological=a=>a.sort((x,y)=>x.ts-y.ts).slice(-50);
  return {
   enabled:!!(me&&Object.hasOwn(participants,me)),
   peers:Object.entries(participants).filter(([id])=>id!==me).map(([id,p])=>({value:id,label:txt(p.name||'Игрок',180)})),
   help:view?Object.entries(participants).filter(([id])=>id!==me&&view.tokens?.some(t=>t.key===key('p',id)&&!t.dead)).map(([id,p])=>{const check=window.MareScenePlayerTrade.helpProximity(data,me,id),already=!!data.buffs?.[id]?.value;return {value:id,label:txt(p.name||'Игрок',180),available:check.ok&&!already,reason:check.reason||(already?'У союзника уже есть помощь.':'')};}):[],
   group:list(data.oocChat).slice(-50).map(m=>msg(m,m.author)),
   log:list(data.combatLog).slice(-60).map(m=>msg(m,m.author)),
   gm:me?chronological([
     ...list(data.gmWhispers).filter(m=>m.toUid===me).slice(-50).map(m=>msg(m,'Мастер')),
     ...list(data.whispers).filter(m=>m.fromUid===me).slice(-50).map(m=>msg(m,'Ты → Мастеру'))
   ]):[],
   peer:me?chronological(list(data.playerWhispers).filter(m=>m.fromUid===me||m.toUid===me).slice(-50).map(m=>msg(m,m.fromUid===me?'Ты → '+(m.toName||'Игрок'):(m.fromName||'Игрок')+' → тебе',m.fromUid===me?m.toUid:m.fromUid))):[]
  };
 }
 async function socialExecute(r,view){
  // Conversation is independent of movement, turn ownership and combat
  // status; only the live session and membership have to match.
  if(!r.context||r.context.sessionKey!==view.sessionKey)throw Error('Сессия изменилась.');
  const sync=window.CloudSync,me=uid(),participants=sync.getSessionData()?.participants||{};
  if(!me||!Object.hasOwn(participants,me)||navigator.onLine===false)throw Error('Нет подключения к сессии.');
  if(r.action==='socialSeen'){
   if(r.channel==='gm')window.markGmWhispersSeen();
   else if(r.channel==='peer')window.markPlayerWhispersSeen();
   else throw Error('Неизвестный канал.');
   return {text:'Отмечено прочитанным.'};
  }
  if(typeof r.message!=='string')throw Error('Напиши сообщение.');
  const message=r.message.trim();if(!message||message.length>500)throw Error('Сообщение должно содержать от 1 до 500 символов.');
  const author=txt($('char-name')?.value||participants[me]?.name||'Игрок',180);
  if(r.channel==='group')await sync.postOOC(message,author);
  else if(r.channel==='log')await sync.postCombatLog(message,author);
  else if(r.channel==='gm')await sync.sendWhisperToGm(message,author);
  else if(r.channel==='peer'){
   if(typeof r.toUid!=='string'||r.toUid===me||!Object.hasOwn(participants,r.toUid))throw Error('Адресат больше недоступен.');
   await sync.sendWhisperToPlayer(r.toUid,txt(participants[r.toUid]?.name||'Игрок',180),message,author);
  }else throw Error('Неизвестный канал.');
  return {text:'Сообщение отправлено.'};
 }
 // Trade offers use the same escrow and settlement as the sheet. The
 // scene marker causes proximity to be rechecked in both payment transactions.
 function tradeProject(view){
  const me=uid(),party=window.CloudSync?.getSessionData?.()||{},rules=window.MareScenePlayerTrade,participants=party.participants||{};
  const peers=Object.entries(participants).filter(([id])=>id!==me&&(view.tokens||[]).some(t=>t.key===key('p',id)&&!t.dead)).map(([id,p])=>{const check=rules.proximity(party,me,id);return {value:id,tokenKey:key('p',id),label:txt(p.name||'Игрок',180),available:check.ok,reason:check.reason||''};});
  const sheet={equippedSlots,sheathSlots},items=playerInventory.filter(it=>it?.itemId&&Number(it.count)>0&&!rules.lockedItem(sheet,it.itemId)).map(it=>({itemId:it.itemId,name:txt(it.name,180),count:Number(it.count)}));
  const all=Object.values(party.trades||{}).filter(t=>t&&(t.from===me||t.to===me));
  const offers=all.filter(t=>typeof t.id==='string').sort((a,b)=>(b.ts||0)-(a.ts||0)).slice(0,40).map(t=>{
   const incoming=t.to===me,check=rules.proximity(party,t.from,t.to);
   return {id:t.id,incoming,peer:txt(incoming?t.fromName:t.toName,180),status:t.status,items:(t.give?.items||[]).map(it=>({name:txt(it.name,180),count:Number(it.count)||1})),gold:Number(t.give?.gold)||0,want:Number(t.want?.gold)||0,note:txt(t.want?.note,200),canAccept:incoming&&t.status==='pending'&&check.ok&&(Number($('char-gold')?.value)||0)>=(Number(t.want?.gold)||0),reason:check.reason||''};
  });
  return {peers,items,offers,legacyPending:all.filter(t=>!t.sceneTrade&&t.status==='pending'&&t.to===me).length,gold:Number($('char-gold')?.value)||0};
 }
 async function tradeExecute(r,view){
  if(!r.context||r.context.sessionKey!==view.sessionKey)throw Error('Сессия изменилась.');
  const sync=window.CloudSync,me=uid(),party=sync.getSessionData(),rules=window.MareScenePlayerTrade,author=txt($('char-name')?.value||'Игрок',180);
  if(!rules||!me||navigator.onLine===false||sync.clockPending?.())throw Error('Нет подтверждённого соединения с сессией.');
  const log=async text=>{try{await sync.postCombatLog(text,author);}catch{}};
  if(r.action==='sceneTradeSend'){
   if(!equal(r.context,context(view)))throw Error('Сцена, ход или позиция изменились.');
   const prior=party?.trades?.[r.offerId];
   if(prior?.from===me&&prior.sceneTrade===true)return {text:'Предложение уже отправлено. Проверь список обменов.'};
   if(typeof r.offerId!=='string'||!/^t-scene-[a-zA-Z0-9-]{8,80}$/.test(r.offerId))throw Error('Некорректный идентификатор предложения.');
   const pos=rules.proximity(party,me,r.toUid);if(!pos.ok)throw Error(pos.reason);
   const coins=r.gold,want=r.want;
   if(!Number.isSafeInteger(coins)||coins<0||coins>100000000||!Number.isSafeInteger(want)||want<0||want>100000000||!Array.isArray(r.items)||r.items.length>40||(!r.items.length&&!coins))throw Error('Укажи предмет или золото.');
   const ids=new Set(),items=[];
   for(const choice of r.items){
    const it=itemByRequest({...choice,pouch:false});
    if(ids.has(it.itemId)||!Number.isSafeInteger(choice.qty)||choice.qty<1||choice.qty>Number(it.count)||rules.lockedItem({equippedSlots,sheathSlots},it.itemId))throw Error('Предмет уже надет, находится в ножнах или его не хватает.');
    ids.add(it.itemId);items.push({itemId:it.itemId,name:it.name,count:choice.qty});
   }
   const receiver=party.participants[r.toUid],toName=txt(receiver?.name||'Игрок',180),note=txt(r.note,200).trim();
   const trade={id:r.offerId,from:me,fromName:author,to:r.toUid,toName,give:{items,gold:coins},want:{gold:want,note},status:'pending',ts:Date.now(),sceneTrade:true,sceneControlId:pos.controlId,sceneControlRev:pos.rev,sceneId:pos.sceneId};
   const ok=await sync.createTrade(trade.id,trade);if(!ok)throw Error('Предложение не сохранено.');
   return {text:'Предложение отправлено. Предметы и золото находятся в залоге до ответа.'};
  }
  const offer=party?.trades?.[r.offerId],decision=r.decision;
  if(!offer||offer.status!=='pending'||!['accepted','declined','cancelled'].includes(decision)||me!==(decision==='cancelled'?offer.from:offer.to))throw Error('Предложение уже закрыто или недоступно.');
  if(decision==='accepted'){const check=rules.proximity(party,offer.from,offer.to);if(!check.ok)throw Error(check.reason);}
  const ok=await sync.respondTrade(offer.id,['pending'],decision);if(!ok)throw Error('Ответ не сохранён.');
  await log('🤝 '+author+(decision==='accepted'?' принял(а) обмен от '+offer.fromName:decision==='declined'?' отклонил(а) обмен от '+offer.fromName:' отменил(а) своё предложение обмена')+'.');
  return {text:decision==='accepted'?'Обмен принят. Зачисление проведено.':decision==='declined'?'Предложение отклонено. Залог возвращается отправителю.':'Предложение отменено. Залог возвращается.'};
 }
 function plainText(node){if(!node)return '';const copy=node.cloneNode(true);for(const b of copy.querySelectorAll('br'))b.replaceWith(document.createTextNode('\n'));return String(copy.textContent||'').trim().slice(0,6000);}
 function resultVisible(){return $('attack-roll-result')?.style.display!=='none'&&!!$('attack-roll-text')?.textContent;}
 function combatResult(view){
  const pending=typeof pendingPlayerAttack==='undefined'?null:pendingPlayerAttack;
  if(rollRecord&&rollRecord.submitted&&!pending&&!resultVisible()){completedRoll=rollRecord.context;rollRecord=null;}
  if(completedRoll&&!equal(completedRoll,context(view)))completedRoll=null;
  if(!resultVisible()){if(!pending)rollRecord=null;return pending?{phase:'external',text:'Есть незавершённый удар в прежнем листе.'}:completedRoll?{phase:'done',text:'Исходная система завершила применение результата.'}:null;}
  if(!rollRecord||rollRecord.ref!==pending)return {phase:'external',text:'Есть незавершённый результат в прежнем листе.'};
  const text=plainText($('attack-roll-text')),damage=plainText($('attack-dmg-text')),preview=plainText($('attack-preview-line'));
  if(!equal(rollRecord.context,context(view)))return {phase:'stale',text,damage,preview,message:'Ход или позиция изменились. Мастер должен подтвердить дальнейшее действие.'};
  if(rollRecord.submitted)return {phase:'submitted',text,damage,preview,message:'Результат отправлен. Не повторяй применение; дождись подтверждения в исходной системе.'};
  const step=$('attack-step-btn')?.style.display!=='none';
  return {phase:step?'step':'damage',text,damage:step?'':damage,preview:step?'':preview,stepButton:txt($('attack-step-btn')?.textContent,180),hit:!!pending};
 }
 function combatProject(view){
  const action=$('attack-action-select'),target=$('attack-target-select'),sm=view.summonTurn,party=window.CloudSync?.getSessionData?.(),separateTurns=window.MareSceneSession?.hasSceneSummonTurns(party)&&view.mode!=='city';
  const summonAct=sm?'summon:'+sm.id:'',summonUsed=sm&&(sm.attacked||combatMarks[summonAct]===turnKeyNow()),result=combatResult(view);
  return {canAct:sm?(!summonUsed||['step','damage'].includes(result?.phase)):nowAllowed(view)&&view.mode!=='city',canUse:nowAllowed(view),attackReason:sm?(summonUsed?'Существо уже атаковало в этом ходу.':''):availability(view,'attack'),castReason:availability(view,'cast'),itemReason:availability(view,'item'),actions:[...(action?.options||[])].filter(o=>o.value&&!o.disabled&&(sm?o.value===summonAct:!separateTurns||!o.value.startsWith('summon:'))).map(o=>{
      let enhanced=false;if(/^(spell|control):/.test(o.value)){const s=customSpells.find(s=>s.id===o.value.split(':').slice(1).join(':'));try{enhanced=!!s&&!cardEnhancedReason(s.id);}catch{}}
      return {value:o.value,label:txt(o.textContent,220),enhanced,direct:!!sm||!o.value.startsWith('summon:')};
    }),
    targets:[...(target?.options||[])].filter(o=>o.value&&!o.disabled&&visible(view,'enemy',o.value)).map(o=>({value:o.value,label:txt(o.dataset.base||o.textContent,220)})),
    active:summonAct||action?.value||'melee',target:target?.value||'',power:!!$('chk-power-attack')?.checked,result};
 }
 function reveal(panel,element){
  const link=document.querySelector('.tab-link[onclick*="'+panel+'"]')||$(panel+'-btn');
  if(!link)throw Error('Раздел листа недоступен.');
  openTab({currentTarget:link},panel);
  for(let n=element;n;n=n.parentElement){
   if(n.classList.contains('section-body')&&n.style.display==='none'){const id=n.id.replace(/-body$/,'');window.toggleSectionById?.(id);}
   if(n.classList.contains('profession-body')&&!n.classList.contains('open')){const m=n.id.match(/^(magic|prof)-body-(.+)$/);if(m)window.toggleAccordion(m[1],m[2]);}
   if(n.tagName==='DETAILS')n.open=true;
  }
  if(element){element.scrollIntoView({block:'center',behavior:'smooth'});element.classList.add('st-flash');setTimeout(()=>element.classList.remove('st-flash'),1200);element.focus?.({preventScroll:true});}
 }
 function itemByRequest(r){
  const inv=r.pouch?pouchContents:playerInventory;
  const found=inv.filter(it=>it&&String(it.itemId||'')===r.itemId&&it.name===r.name&&Number(r.pouch?it.qty??0:it.count??0)>0);
  if(found.length!==1)throw Error('Предмет изменился или больше недоступен.');
  return found[0];
 }
 function spellByRequest(r){const s=customSpells.find(s=>s.id===r.spellId&&s.name===r.name);if(!s||!$('card-'+s.id))throw Error('Заклинание изменилось или больше недоступно.');return s;}
 function assertAction(view,v){if(!nowAllowed(view)||v==='attack'&&view.mode==='city')throw Error('Дождись своего хода и подтверждённой позиции.');}
 function assertCombat(view,action){if(view.summonTurn){if(action!=='summon:'+view.summonTurn.id)throw Error('Сейчас ход призванного существа.');return;}assertAction(view,'attack');if(String(action).startsWith('summon:')&&window.MareSceneSession?.hasSceneSummonTurns(window.CloudSync?.getSessionData?.())&&view.mode!=='city')throw Error('Мастер ещё не выбрал ход существа.');}
 function prepareCombat(r,view){
  assertCombat(view,r.combatAction);window.renderAttackTargetSelect();renderAttackActionSelect();
  const targets=$('attack-target-select'),actions=$('attack-action-select');
  if(!visible(view,'enemy',r.target)||![...targets.options].some(o=>o.value===r.target&&!o.disabled))throw Error('Противник больше недоступен.');
  const action=[...actions.options].find(o=>o.value===r.combatAction&&!o.disabled);
  if(!action)throw Error('Боевое действие больше недоступно.');
  if(r.actionLabel&&txt(action.textContent,220)!==r.actionLabel)throw Error('Доступные боевые действия изменились. Выбери заново.');
  targets.value=r.target;actions.value=r.combatAction;$('chk-power-attack').checked=r.combatAction==='melee'&&r.power===true;
  const enh=$('chk-enhanced-cast');if(enh)enh.checked=false;updateAttackActionInfo();gridAnnotateTargets();
  if(r.enhanced){if(!enh||enh.disabled||!/^spell:|^control:/.test(r.combatAction))throw Error('Усиленный каст недоступен.');enh.checked=true;updateAttackActionInfo();}
  return targets;
 }
 function requireRoll(view){
  if(!rollRecord||!equal(rollRecord.context,context(view))||rollRecord.ref!==pendingPlayerAttack||!resultVisible())throw Error('Исходный результат или ход изменился. Открой боевую панель.');
  return rollRecord;
 }

 async function execute(r,view,exit){
  if(r.action==='socialSend'||r.action==='socialSeen')return socialExecute(r,view);
  if(r.action==='sceneTradeSend'||r.action==='sceneTradeRespond')return tradeExecute(r,view);
  if(!r.context||!equal(r.context,context(view)))throw Error('Сцена, ход или позиция изменились.');
  switch(r.action){
   case 'helpAlly':{const sync=window.CloudSync,d=sync.getSessionData(),me=uid(),pos=window.MareScenePlayerTrade.helpProximity(d,me,r.toUid);if(!pos.ok)throw Error(pos.reason);await sync.helpAlly(r.toUid,$('char-name')?.value,pos);try{await sync.postCombatLog('🤝 '+txt(d.participants[me].name||'Игрок',180)+' помогает союзнику (+1 к следующему броску).',txt(d.participants[me].name||'Игрок',180));}catch{}return {text:'Помощь отправлена: +1 к следующему броску союзника.'};}
   case 'enemyTheft':{if(!theftTargets(view).includes(r.enemyId))throw Error('Подойди к противнику на 5 фт. в свой ход.');if(!window.MareSceneDock?.openReference('theft'))throw Error('Панель кражи недоступна.');window.renderTheftVictims();$('theft-victim').value='enemy:'+r.enemyId;$('theft-town').checked=!!window.CloudSync.getSessionData()?.sceneControl?.returnCity?.syncPositions;window.updateTheftInfo();reveal('tab10',$('theft-victim'));return {text:'Открыта карманная кража противника.'};}
   case 'shortRest':{const r=restProject(view);if(r.reason)throw Error(r.reason);window.shortRest();return {text:'Короткий отдых: '+shortRestsUsed+' из '+SHORT_RESTS_PER_DAY+' использовано.'};}
   case 'refreshWorldQuests':return window.CloudSync.refreshWorldQuests();
   case 'workQuestClaim':await window.CloudSync.requestWorkQuestClaim(r.questId);return {text:'Заявка на поручение отправлена мастеру.'};
   case 'cast':{
    assertAction(view,'cast');const s=spellByRequest(r),card=$('card-'+s.id),info=spellProject(s,view);
    if(!info.direct)throw Error('Нужен прежний выбор цели или размещения.');
    const sel=card.querySelector('.spell-target-select');window.populateSpellTargetSelect(sel);
    if(![...sel.options].some(o=>o.value===r.target&&!o.disabled)||!targetAllowed(view,r.target))throw Error('Эта цель больше недоступна на сцене.');
    if(r.enhanced&&cardEnhancedReason(s.id))throw Error(cardEnhancedReason(s.id));
    sel.value=r.target;
    await Promise.resolve(castCustomSpell(s.id,r.enhanced===true));
    return {text:'Проверка каста завершена. Результат смотри в сообщении и состоянии героя.'};
   }
   case 'item':{
    const it=itemByRequest(r),action=itemAction(it,!!r.pouch);if(!action||action!==r.itemAction)throw Error('Способ использования предмета изменился.');
    assertAction(view,'item');
    const before=Number(r.pouch?it.qty:it.count);
    if(action==='food')await Promise.resolve(window.eatAnyFood(it.itemId));
    if(action==='potion')await Promise.resolve(window.useInventoryItem(it.itemId));
    if(action==='book')await Promise.resolve(window.readSkillBook(it.itemId));
    if(action==='pouchDrink')await Promise.resolve(window.drinkFromPouch(pouchContents.indexOf(it)));
    const left=(r.pouch?pouchContents:playerInventory).find(x=>x.itemId===it.itemId&&x.name===it.name);
    return {text:Number(left?(r.pouch?left.qty:left.count):0)<before?'Предмет израсходован. Проверь эффекты.':'Предмет не израсходован. Проверь сообщение исходной системы.'};
   }
   case 'equipment':{
    assertGear(view,r);const it=itemByRequest(r),choice=equipmentProject(it,view,!!r.pouch);
    if(!choice||choice.slot!==r.slot||choice.worn!==r.worn)throw Error('Предмет или слот изменились.');
    if(choice.worn){window.unequipSlot(choice.key);return {text:equippedSlots[choice.key]===it.itemId?'Предмет не снят.':'Снято: '+it.name+'.'};}
    const ok=applyItemToSlot(it,choice.slot);
    return {text:ok?'Надето: '+it.name+'.':'Предмет не надет. Проверь сообщение исходной системы.'};
   }
   case 'hands':{
    assertGear(view,r);const h=handsProject(view);
    if(r.kind==='backpack'){
     if(h.swap)throw Error(h.swap);
     const pick=(opts,id)=>id===''?null:opts.some(o=>o.value===id)?playerInventory.find(i=>i.itemId===id&&i.count>0):undefined;
     const main=pick(h.main,r.main),left=pick(h.left,r.left);
     if(main===undefined||left===undefined)throw Error('Выбранного предмета нет в доступном рюкзаке.');
     if(main&&left&&handsTwoHanded(main))throw Error('Нужны обе руки для этого оружия.');
     if(main&&main===left&&copiesOutsideSheaths(main)<2)throw Error('В рюкзаке нет двух экземпляров.');
     const ok=changeHandsFromBackpack(main,left);return {text:ok?'Снаряжение в руках изменено.':'Смена не выполнена. Проверь исходное сообщение.'};
    }
    const m=h.moves.find(o=>o.kind===r.kind&&o.side===r.side&&o.itemId===r.itemId&&(o.slot||null)===(r.slot||null));
    if(!m)throw Error('Оружие или ножны изменились.');if(m.reason)throw Error(m.reason);
    const ok=m.kind==='stow'?window.stowWeaponInSheath(m.side):window.drawWeaponFromSheath(m.slot,m.side);
    return {text:ok?(m.kind==='stow'?'Оружие убрано в ножны.':'Оружие достано из ножен.'):'Действие не выполнено.'};
   }
   case 'spellSheet':{const s=spellByRequest(r),card=$('card-'+s.id);if(window.MareSceneDock?.openReference('spellbook')){reveal('tab4',card);return {text:'Открыта панель заклинания.'};}exit();reveal('tab4',card);return {closed:true};}
   case 'itemSheet':{
    const it=itemByRequest(r),docked=window.MareSceneDock?.openReference(r.pouch?'equipment':'inventory');if(!docked)exit();if(r.pouch){reveal('tab3',$('pouch-block'));return docked?{text:'Открыт подсумок.'}:{closed:true};}
    const filter=$('inv-category-filter'),search=$('inv-search');if(filter)filter.value='all';if(search)search.value='';renderInventoryList();
    const row=[...document.querySelectorAll('#player-inventory-list [data-scene-inventory-id]')].find(e=>e.dataset.sceneInventoryId===it.itemId);
    reveal('tab5',row||$('player-inventory-list'));return docked?{text:'Открыт предмет.'}:{closed:true};
   }
   case 'combatSheet':{
    const targets=prepareCombat(r,view);
    // Prepare, never auto-roll through the navigation route.
    if(window.MareSceneDock?.openReference('combat')){reveal('tab6',targets);return {text:'Подготовлен исходный бросок на карте.'};}exit();reveal('tab6',targets);return {closed:true};
   }
   case 'combatRoll':{
    if(resultVisible()||pendingPlayerAttack)throw Error('Сначала заверши предыдущий результат.');
    if(String(r.combatAction).startsWith('summon:')&&!view.summonTurn)throw Error('Существо выполняет отдельный ход в прежней панели.');
    prepareCombat(r,view);completedRoll=null;
    await Promise.resolve(window.rollPlayerAttack());
    if(!resultVisible())return {text:'Бросок не выполнен. Проверь сообщение исходной системы.'};
    rollRecord={context:context(view),ref:pendingPlayerAttack,submitted:false,action:r.combatAction};
    return {text:'Бросок выполнен исходной системой.'};
   }
   case 'combatStep':{
    const record=requireRoll(view);if(record.submitted||$('attack-step-btn').style.display==='none')throw Error('Этот шаг уже выполнен.');
    window.attackStepNext();if(!pendingPlayerAttack)rollRecord=null;
    return {text:'Следующий шаг исходной атаки.'};
   }
   case 'combatPreview':{
    const record=requireRoll(view);if(record.submitted||!pendingPlayerAttack||$('attack-dmg-block').style.display==='none')throw Error('Сначала покажи результат попадания.');
    window.previewPlayerAttack();return {text:'Предпросмотр обновлён; урон не применён.'};
   }
   case 'combatApply':{
    const record=requireRoll(view);
    if(record.submitted||!pendingPlayerAttack||pendingPlayerAttack.applying||$('attack-dmg-block').style.display==='none')throw Error('Этот результат уже отправлен или пока не показан.');
    assertCombat(view,record.action);
    if(!visible(view,'enemy',pendingPlayerAttack.targetId))throw Error('Цель больше недоступна на карте.');
    // One submission per roll. The legacy action is asynchronous and does
    // not return a promise for every branch; do not retry an uncertain hit.
    record.submitted=true;
    window.applyPlayerAttackDamage();return {text:'Результат передан исходной системе. Дождись подтверждения.'};
   }
   case 'combatContinue':{if(window.MareSceneDock?.openReference('combat')){reveal('tab6',$('attack-roll-result'));return {text:'Открыт исходный результат на карте.'};}exit();reveal('tab6',$('attack-roll-result'));return {closed:true};}
   case 'navigate':{
    const links={checks:['tab10','dice-quick-presets'],estate:['tab17','estate-box'],hero:['tab1','stat-str'],perks:['tab2','skills-container'],diary:['tab14','diary-list'],equipment:['tab3','active-combat-weapon'],trade:['tab5','trade-panel'],inventory:['tab5','player-inventory-list'],spells:['tab4','magic-body-powers'],powers:['tab4','magic-body-powers'],fate:['tab16','supernatural-status-player'],calendar:['tab11','calendar-today-widget'],group:['tab6','combat-log'],whisper:['tab6','whisper-input'],quests:['tab15','quest-list'],orders:['tab5','craft-orders-list']};
    const link=links[r.destination];if(!link)throw Error('Неизвестный раздел.');
    if(window.MareSceneDock?.openReference(r.destination)){if(['orders','equipment','inventory','trade','group','whisper','checks','estate'].includes(r.destination))reveal(link[0],$(link[1]));return {text:'Открыто на карте.'};}
    exit();reveal(link[0],$(link[1]));return {closed:true};
   }
   default:throw Error('Неизвестное действие.');
  }
 }
 window.MareSceneSheetActions={context,spellProject,itemAction,equipmentProject,handsProject,socialProject,tradeProject,combatProject,restProject,theftTargets,execute};
})();
