/* One shared merchant identity for existing stocks, never a second economy.
 * A local visit is authorized only by a fresh city position and NPC state. */
(function(){
 'use strict';
 const C=()=>window.MareNpcCatalog,S=()=>window.MareNpcSchedule,G=()=>window.GridCore;
 const norm=v=>String(v||'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
 // The sheet/merchant keys are territorial names; the atlas uses a mix of
 // 'capital (hold)' and 'hold (capital)'. Match only known exact aliases.
 const holdAliases={
  'солитьюд (хаафингар)':'хаафингар','хаафингар (солитьюд)':'хаафингар','солитьюд':'хаафингар',
  'хьялмарк (морфал)':'хьялмарк','хьялмарк(морфал)':'хьялмарк','морфал (хьялмарк)':'хьялмарк','морфал':'хьялмарк',
  'истмарк (виндхельм)':'истмарк','истмарк(виндхельм)':'истмарк','виндхельм (истмарк)':'истмарк','виндхельм':'истмарк',
  'белый берег (данстар)':'белый берег','белый берег(данстар)':'белый берег','данстар (белый берег)':'белый берег','данстар':'белый берег',
  'маркарт (предел)':'предел','маркарт(предел)':'предел','предел (маркарт)':'предел','маркарт':'предел','рифтен':'рифт'
 };
 const hold=v=>{const s=norm(v);return Object.hasOwn(holdAliases,s)?holdAliases[s]:s;};
 function identity(name,region,settlement,place){
  const found=C().active.filter(n=>norm(n.name)===norm(name)&&n.locations.some(l=>hold(l.hold)===hold(region)&&(!settlement||norm(l.settlement)===norm(settlement))&&(!place||norm(l.place)===norm(place))));
  return found.length===1?found[0]:null;
 }
 function owner(stock){
  if(!stock||!stock.hold)return null;
  if(stock.npcId){const n=C().get(stock.npcId);return n?.locations.some(l=>hold(l.hold)===hold(stock.hold))?n:null;}
  const [title,...parts]=String(stock.label||'').split(' · '),name=title.match(/^[^:]+:\s*(.+)$/)?.[1];
  if(!name)return null;
  return identity(name,stock.hold,parts.at(-1),parts.length>1?parts[0]:null);
 }
 // Stable individual shop identity. Roles identify professions; a handful
 // of source biographies explicitly describe commerce despite empty roles.
 const holds=['Вайтран','Рифт','Хаафингар','Хьялмарк','Истмарк','Фолкрит','Предел','Белый Берег','Винтерхолд','Схолстейм'];
 const explicit={
  'npc-56c03d88b7b9':'innkeeper','npc-f36799ec4d82':'alchemist2','npc-26e1d7cfa17c':'blacksmith2',
  'npc-6ae33213e13c':'blacksmith2','npc-3b88d508b682':'courtWizard','npc-e59c060a29fd':'blacksmith2',
  'npc-8ab58b75d00e':'blacksmith2','npc-ec8cb6c79c85':'pawnbrokerLive',
  'npc-3f07fc88fb0b':'foodVendor','npc-24fe330fc592':'innkeeper','npc-f663776c02f3':'innkeeper',
  'npc-0b346a7fcbae':'blacksmith2','npc-ee0f0ae2ff50':'innkeeper','npc-45400b454a9d':'alchemist2',
  'npc-cb5b54948b28':'blacksmith2','npc-9e83e5cad7c5':'fletcher','npc-ef6f1f1a941f':'alchemist2',
  'npc-7db281bde9f9':'innkeeper','npc-bc3d394c4b6d':'innkeeper','npc-858c53a66683':'innkeeper',
  'npc-b51d19948d40':'pawnbrokerLive','npc-002e27583fd8':'blacksmith2','npc-dc9a4614d6a6':'innkeeper',
  'npc-f874f572ea4b':'innkeeper','npc-38f66c786c75':'foodVendor','npc-34ac4365da63':'blacksmith2',
  'npc-93e0a69f7b9f':'innkeeper','npc-7ee2e6a76acc':'innkeeper'
 };
 const specials={'npc-3f07fc88fb0b':'meat','npc-24fe330fc592':'drinks','npc-38f66c786c75':'fish','npc-ef6f1f1a941f':'flowers','npc-dc9a4614d6a6':'foodOnly','npc-93e0a69f7b9f':'drinks','npc-7ee2e6a76acc':'drinks'};
 const flagon='dungeon-local-riften-canal-flagon',dungeonAnchors={'npc-92ee5bcddef7':[15,11],'npc-acd7053dbc84':[13,11],'npc-ba53e13f3d7b':[15,10],'npc-bcf8f844a59f':[14,9],'npc-d9680960b9b7':[15,9],'npc-f1a0e7366ad0':[13,9]};
 const conditionals=new Set(['npc-38f66c786c75','npc-34ac4365da63','npc-93e0a69f7b9f','npc-7ee2e6a76acc']);
 function profile(n){
  if(!n?.sceneId||n.child&&!['npc-ef6f1f1a941f','npc-dc9a4614d6a6'].includes(n.id)||n.defaultHidden||n.ghost||C().animal(n))return null;
  const r=norm(n.role),reg=holds.find(h=>hold(h)===hold(n.locations?.[0]?.hold));if(!reg)return null;
  let type=explicit[n.id],special=specials[n.id]||null;
  if(!type){
   // Do not infer that relatives/apprentices are shop owners.
   if(/ученик|помощник|дочь трактир|сын трактир/.test(r)&&!/торгов|продав|продов/.test(r))return null;
   if(/одежд/.test(r)&&/торгов|продав/.test(r)){type='clothier';special='clothes';}
   else if(/тавернщик|трактирщик|хозяин таверны|хозяйка таверны/.test(r)){type='innkeeper';if(/уникальных напитков/.test(r))special='drinks';}
   else if(/вином/.test(r)&&/торгов|продав/.test(r)){type='innkeeper';special='drinks';}
   else if(/алхимик/.test(r)&&/торгов|продав|продов/.test(r))type='alchemist2';
   else if(/колдун|придворный маг/.test(r)&&/торгов|продав|продов|провад/.test(r))type='courtWizard';
   else if(/кузнец|куззнец/.test(r)&&/торгов|продав|продов/.test(r))type='blacksmith2';
   else if(/лучник|луками/.test(r)&&/торгов|продав|продов/.test(r))type='fletcher';
   else if(/ювелир/.test(r)&&/торгов|продав|продов/.test(r))type='jeweler';
   else if(/рыбой|рыбу|мясом|мяса|мясник|овощ|фрукт/.test(r)&&/торгов|продав|продов/.test(r)){
    type='foodVendor';special=/мясом|мяса|мясник/.test(r)?'meat':/овощ|фрукт/.test(r)?(/рыб/.test(r)?'produceFish':'produce'):'fish';
   }else if(/барахоль|скупщик/.test(r))type='pawnbrokerLive';
  }
  if(!type)return null;
  const anchor=n.sceneId===flagon&&dungeonAnchors[n.id],city=anchor?'riften':window.MareCityMaps?.get(n.sceneId)?.cityId||null;
  // Secret guild shops are explicitly published by the GM and scoped to
  // their underground scene, never stocked by the public city economy.
  return {npcId:n.id,name:n.name,hold:reg,type,special,cityId:city,...(anchor?{dungeonSceneId:flagon,dungeonAnchor:{x:anchor[0],y:anchor[1]}}:{}),place:n.locations?.[0]?.place||'',settlement:n.locations?.[0]?.settlement||'',key:type+'@'+reg+'@'+n.id,conditional:!!anchor||conditionals.has(n.id)||/замещает|гильдии воров|скупщик краден/.test(r)&&!/барахоль/.test(r)};
 }
 const profiles=()=>C().active.map(profile).filter(Boolean);
 function directoryStock(stock){
  return {npcId:stock.npcId,type:stock.type,hold:stock.hold,label:stock.label,cityId:stock.cityId,disposition:stock.disposition||0,generatedOnDay:stock.generatedOnDay||0,...(stock.dungeonSceneId?{dungeonSceneId:stock.dungeonSceneId}:{})};
 }
 function stockIndex(d){
  const legacy=d?.merchantStocks||{},directory=d?.merchantDirectory||{};
  if(!window.MareCitySession?.individual(d))return legacy;
  const ids=new Set(Object.values(directory).map(s=>s.npcId));
  return {...Object.fromEntries(Object.entries(legacy).filter(([,s])=>!ids.has(owner(s)?.id))),...directory};
 }
 function stockKey(key){const parts=String(key||'').split('@');return parts.length===3&&/^npc-[a-z0-9-]+$/.test(parts[2])?parts[2]:null;}
 function bindings(stocks){
  const out={};
  for(const [key,stock] of Object.entries(stocks||{})){
   const n=owner(stock);if(!n||!n.sceneId||stock.pets)continue;
   (out[n.id]??=[]).push({key,label:String(stock.label||key),disposition:Number(stock.disposition)||0,...(stock.dungeonSceneId?{dungeonSceneId:stock.dungeonSceneId}:{})});
  }return out;
 }
 function visit(view,n,options,status,selectedKey=null){
  const dungeon=view?.mode==='dungeon'&&view.npcInteraction===true;
  options=(options||[]).filter(o=>dungeon?o.dungeonSceneId===view.sceneId&&!!stockKey(o.key):!o.dungeonSceneId);
  if(!options.length)return {ok:false,reason:'Мастер ещё не выставил ассортимент этого торговца.'};
  if(status!=='ready')return {ok:false,reason:'Синхронизация жителей недоступна.'};
  if(!view?.pos||view.hero?.hp<=0||view.sceneId!==n.sceneId||n.hidden||(!dungeon&&view.mode!=='city')||dungeon&&!window.MareNpcDialogue.adjacent(view,n))return {ok:false,reason:'Житель находится в другом месте или вне досягаемости.'};
  if(n.available===false||options.some(o=>stockKey(o.key))&&['walk','shop','tavern','play'].includes(n.routineKind))return {ok:false,reason:'Торговец сейчас не работает.'};
  if(n.schedule&&n.available===null)return {ok:false,reason:'Дождись общих часов сессии.'};
  if(G().feet(view.pos,n)>5||!G().losFigures(view.grid,view.pos,n))return {ok:false,reason:'Подойди к торговцу на 5 футов.'};
  const allowed=options.filter(o=>o.disposition>-2);
  if(!allowed.length)return {ok:false,reason:'Торговец отказывается вести дела.'};
  const selected=selectedKey?allowed.find(o=>o.key===selectedKey):allowed[0];
  if(!selected)return {ok:false,reason:'Выбранная витрина недоступна.'};
  return {ok:true,key:selected.key,options:allowed};
 }
 function verify(data,uid,command,doc){
  if(!data?.participants?.[uid]||data.participants[uid].fallen)throw Error('Герой не может действовать.');
  const view=window.MareCitySession.view(data,uid)||window.MareNpcDialogue?.dungeonView(data,uid),n=C().get(command.npcId);
  if(view?.mode==='city'&&data.participants[uid].inTown===false)throw Error('Герой вне города.');
  if(!view||!n||view.id!==command.id||view.rev!==command.rev||view.positionRev!==command.positionRev||view.sceneId!==command.sceneId)throw Error('Позиция или сцена изменилась. Подойди к торговцу снова.');
  const current=S().effective(n,GameClock.heroMinute(data,uid),S().read(doc));
  const result=visit(view,current,bindings(stockIndex(data))[n.id],'ready',command.key);
  if(!result.ok)throw Error(result.reason);
  if(result.key!==command.key)throw Error('Ассортимент торговца изменился.');
  return result;
 }
 window.MareNpcServices={holdKey:hold,identity,owner,bindings,visit,verify,profile,profiles,stockIndex,stockKey,directoryStock};
})();
