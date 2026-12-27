/* Source-backed suggested tariffs, not automatic time advancement. Masters
 * publish the offers they actually make available in this session. */
(function(){
 'use strict';
 const room=(name,details='')=>({room:{kind:'room',label:'Комната на ночь',price:10,details:details||name}});
 // Standard carriage destinations from the Prima official game guide.
 // Eight different capital destinations per driver fit the existing rules limit.
 const capitals={
   whiterun:['Вайтрана',20],solitude:['Солитьюда',20],markarth:['Маркарта',20],windhelm:['Виндхельма',20],riften:['Рифтена',20],
   morthal:['Морфала',50],dawnstar:['Данстара',50],winterhold:['Винтерхолда',50],falkreath:['Фолкрита',50]
 };
 const carriage=origin=>Object.fromEntries(Object.entries(capitals).filter(([id])=>id!==origin).map(([id,[label,price]])=>[id,{kind:'carriage',label:'До '+label,price,details:'Место в повозке · условия поездки подтверждает мастер'}]));
 const known={
 'npc-bjorlam':carriage('whiterun'),
 'npc-thaer':carriage('solitude'),
 'npc-2f40d2d223e6':carriage('markarth'),
 'npc-d355e8b5fe6a':carriage('windhelm'),
 'npc-12f6f117f718':carriage('riften'),
 'npc-72678306e992':room('Четыре щита'),
 'npc-aa484e3239c1':room('Верески'),
 'npc-0975caa1b7a8':room('Пик ветров'),
 'npc-e31e7210644a':room('Ночные ворота'),
 'npc-719d13d35597':room('Замёрзший очаг'),
 'npc-858c53a66683':room('Серебряная кровь'),
 'npc-62b72468f678':room('Старый Хролдан'),
 'npc-89e6c69f86eb':room('Мороженый фрукт'),
 'npc-56c03d88b7b9':room('Спящий великан','Спящий великан · если Огнар принимает постояльцев в этой истории'),
 'npc-f03d781f07d6':room('Роща Кин — таверна'),
 'npc-fee41ddbeb6e':room('Мертвецкий мёд'),
 'npc-93f5ad343fe1':room('Пчела и жало'),
 'npc-6862dfb27427':room('Вайлмир'),
 'npc-51582a478f57':room('Пьяный нетч'),
 'npc-047cb309dcea':{room:{kind:'room',label:'Комната на ночь',price:10,details:'Гарцующая кобыла'}},
 'npc-77797afa0779':{room:{kind:'room',label:'Комната на сутки',price:10,details:'Смеющаяся крыса'}},
 'npc-18392f5c8549':{room:{kind:'room',label:'Комната на сутки',price:10,details:'Очаг и свеча'}},
 'npc-68a3cd1fb9ad':{dawnstar:{kind:'ferry',label:'До Данстара',price:50,details:'Место на пароме'},windhelm:{kind:'ferry',label:'До Виндхельма',price:50,details:'Место на пароме'},icewater:{kind:'ferry',label:'До Ледяного причала',price:500,details:'Место на пароме'}},
 'npc-5d8e90a315d2':{solstheim:{kind:'ferry',label:'До Солстхейма',price:250,details:'Место на корабле'}},
 'npc-dc680e4f3a1e':{dawnstar:{kind:'ferry',label:'До Данстара',price:50,details:'Место на пароме'},solitude:{kind:'ferry',label:'До Солитьюда',price:50,details:'Место на пароме'},icewater:{kind:'ferry',label:'До Пристани Ледяной воды',price:500,details:'Место на пароме'}},
 'npc-9a66b29c3f86':{solitude:{kind:'ferry',label:'До Солитьюда',price:50,details:'Место на пароме'},windhelm:{kind:'ferry',label:'До Виндхельма',price:50,details:'Место на пароме'},icewater:{kind:'ferry',label:'До Ледяной пристани',price:500,details:'Место на пароме'}}
 };
 // Group journeys in the opt-in world. Terms and selection are immutable;
 // each passenger's own, atomically paid booking serves as their consent.
 const MAX_PASSENGERS=8,transport=o=>o?.kind==='carriage'||o?.kind==='ferry';
 const destination=(npcId,offerId,o)=>transport(o)&&known[npcId]?.[offerId]?.kind===o.kind?window.MareCitySession.validCity(offerId==='solstheim'?'raven-rock':offerId):null;
 function nearby(party,n,ownerUid=null){
  return Object.keys(party.participants||{}).filter(uid=>MareSceneSession.isMember(party,uid)&&(!ownerUid||GameClock.together(party,ownerUid,uid))&&MareNpcDialogue.adjacent(MareCitySession.view(party,uid),n)).map(uid=>({uid,name:String(party.participants[uid].name||'Игрок').slice(0,100)}));
 }
 function tripData(party,uid,c,offer,n,v){
  const dest=destination(c.npcId,c.offerId,offer),ids=c.passengers;
  if(!MareCitySession.individual(party)||!dest||dest.id===v.cityId||GameClock.now(party)===null||!Array.isArray(ids)||ids.length<1||ids.length>MAX_PASSENGERS||new Set(ids).size!==ids.length||!ids.includes(uid))throw Error('Выбери пассажиров и дождись общих часов.');
  const possible=new Set(nearby(party,n,uid).map(p=>p.uid));if(ids.some(id=>!possible.has(id)))throw Error('Все выбранные пассажиры должны быть рядом с перевозчиком.');
  return {version:1,creator:uid,passengers:ids.slice(),npcId:c.npcId,offerId:c.offerId,offerRev:c.offerRev,kind:offer.kind,label:offer.label,details:offer.details,price:offer.price,originCity:v.cityId,originScene:v.sceneId,destinationCity:dest.id,createdMinute:GameClock.heroNow(party,uid),status:'open'};
 }
 function validAcceptance(party,uid,c,offer,trip,v){
  const dest=destination(c.npcId,c.offerId,offer);
  if(!trip||trip.status!=='open'||party.roadActiveTrips?.[c.tripId]||party.roadByUid?.[uid]||!MareCitySession.individual(party)||!trip.passengers.includes(uid)||trip.npcId!==c.npcId||trip.offerId!==c.offerId||trip.offerRev!==c.offerRev||trip.kind!==offer.kind||trip.label!==offer.label||trip.details!==offer.details||trip.price!==offer.price||trip.originCity!==v.cityId||trip.originScene!==v.sceneId||!dest||trip.destinationCity!==dest.id)throw Error('Приглашение или условия поездки изменились.');
 }
 function arrivalPoint(trip){
  const c=MareCitySession.validCity(trip.destinationCity);if(!c)return null;
  const scenes=MareCityMaps.scenes.filter(s=>s.cityId===c.id&&!s.interior);
  const preferred=trip.kind==='foot'?[]:trip.kind==='ferry'?['harbor','docks','dockside']:['carriage','stables'];
  for(const id of preferred)for(const s of scenes){const p=s.points.find(x=>x.id===id);if(p&&GridCore.passable(MareCityMaps.grid(s.id),p.x,p.y))return{sceneId:s.id,pointId:id};}
  const root=MareCityMaps.get(c.root);return root?{sceneId:root.id,pointId:root.entry}:null;
 }
 function suggestedMinutes(party,trip){
  const from=MareCitySession.validCity(trip.originCity),to=MareCitySession.validCity(trip.destinationCity);
  if(!from||!to||!window.HoldsMap)return null;
  const pos=c=>{const n=HoldsMap.NODES[c.name],ov=HoldsMap.settleOvOf(party.mapSettle,c.hold,c.name);return n?{...n,...(ov?{x:ov.x,y:ov.y}:{})}:null;};
  const a=pos(from),b=pos(to);if(!a||!b)return null;
  const r=HoldsMap.planRoute(a,b,party.mapCfg,party.mapSettle),days=trip.kind==='ferry'?r.km/r.cfg.ship:r.days.cart;
  // HoldsMap defines one travel day as ten walking hours. Preserve its
  // distances/speeds, present duration to GM to adjust for the story.
  return Number.isFinite(days)&&days>0?Math.max(1,Math.ceil(days*600)):null;
 }
 function departure(party,trip,paid,world,minutes){
  if(!MareCitySession.individual(party)||trip.status!=='open'||!Number.isSafeInteger(minutes)||minutes<=0||minutes>30*1440||GameClock.now(party)===null||!paid.length)throw Error('Нет готовых пассажиров или неверное время поездки.');
  const base=MareNpcCatalog.get(trip.npcId),n=base&&MareNpcSchedule.effective(base,GameClock.groupNow(party,paid)%1440,MareNpcSchedule.read(world)),arrival=arrivalPoint(trip);
  if(!n||!arrival||n.hidden||n.sceneId!==trip.originScene||n.available===false||n.schedule&&n.available===null)throw Error('Перевозчик недоступен. Перенеси отправление или верни оплату.');
  for(const u of paid){const v=MareCitySession.view(party,u);if(party.roadByUid?.[u]||!trip.passengers.includes(u)||v?.cityId!==trip.originCity||v?.sceneId!==trip.originScene||!MareNpcDialogue.adjacent(v,n))throw Error('Пассажир '+(party.participants?.[u]?.name||u)+' не находится рядом с перевозчиком.');}
  return {...arrivalPatch(party,trip,paid,arrival),...GameClock.advanceFor(party,paid,minutes)};
 }
 function arrivalPatch(party,trip,paid,arrival=arrivalPoint(trip)){
  if(!arrival||!paid.length)throw Error('Нет места прибытия.');const patch={};
  for(const u of paid){const t=MareCitySession.transfer(party,trip.destinationCity,u,arrival.sceneId,arrival.pointId);patch['cityAssignments.'+u]=t.assignment;patch['cityScenes.'+trip.destinationCity+'.positions.'+u]=t.position;}
  return patch;
 }
 function restCells(sceneId){
  const s=MareCityMaps.get(sceneId);if(!s)return [];
  const cells=(s.points||[]).filter(p=>p.id==='rooms'||p.id==='beds');
  for(const p of s.featureProps||[])if(/^bed-/.test(p.type))cells.push(...p.cells);
  return cells;
 }
 // Reservations are for a real usable bed/room marker on the current map.
 // A master may move the innkeeper elsewhere, but cannot accidentally sell
 // an impossible stay; existing reservations and refunds are unchanged.
 function roomAvailable(view){
  if(view?.mode!=='city'||!view.grid)return false;
  for(const p of restCells(view.sceneId))for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const q={x:p.x+dx,y:p.y+dy};if(GridCore.passable(view.grid,q.x,q.y)&&GridCore.feet(q,p)<=5&&GridCore.losFigures(view.grid,q,p))return true;
  }
  return false;
 }
 function restSpot(view,booking){
  if(!view?.pos||view.mode!=='city'||view.hero?.hp<=0||!booking?.lodging||view.cityId!==booking.lodging.cityId||view.sceneId!==booking.lodging.sceneId)return false;
  return restCells(view.sceneId).some(p=>GridCore.feet(view.pos,p)<=5&&GridCore.losFigures(view.grid,view.pos,p));
 }
 function restRequest(party,uid,booking,c){
  const v=MareCitySession.view(party,uid);
  if(!MareCitySession.individual(party)||!booking||booking.uid!==uid||booking.kind!=='room'||booking.status!=='reserved'||booking.tripId||!v||v.id!==c.id||v.rev!==c.rev||v.positionRev!==c.positionRev||v.sceneId!==c.sceneId||!restSpot(v,booking)||party.participants[uid].fallen||GameClock.now(party)===null)throw Error('Нужна оплаченная комната. Подойди к кровати или лестнице к комнатам; часы должны быть включены.');
  return {usePoultice:c.usePoultice===true,cityId:v.cityId,sceneId:v.sceneId,positionRev:v.positionRev,requestedMinute:GameClock.heroNow(party,uid)};
 }
 function restApproval(party,uid,booking,minutes,sheet){
  const v=MareCitySession.view(party,uid),req=booking?.restRequest;
  if(!req||booking.status!=='reserved'||booking.kind!=='room'||booking.uid!==uid||!MareCitySession.individual(party)||!v||party.participants[uid].fallen||req.sceneId!==v.sceneId||req.cityId!==v.cityId||req.positionRev!==v.positionRev||!restSpot(v,booking)||GameClock.now(party)===null||!Number.isSafeInteger(minutes)||minutes<=0||minutes>1440)throw Error('Запрос устарел или герой отошёл от комнаты. Верни оплату или попроси открыть новый запрос.');
  return {clock:GameClock.advanceFor(party,[uid],minutes),...MareRest.plan(sheet,req.usePoultice)};
 }
 const kinds={room:'Ночлег',carriage:'Повозка',ferry:'Паром / корабль'};
 const clean=(x,n)=>String(x??'').trim().slice(0,n);
 function sanitize(doc){
  if(!doc||doc.version!==1||!Number.isSafeInteger(doc.rev)||doc.rev<1||!doc.offers||typeof doc.offers!=='object'||Array.isArray(doc.offers)||Object.keys(doc.offers).length>8)throw Error('Некорректные услуги.');
  const offers={};for(const [id,v] of Object.entries(doc.offers)){
   const price=Number(v.price),label=clean(v.label,180),details=clean(v.details,500);
   if(!/^[a-zA-Z0-9-]{1,80}$/.test(id)||!kinds[v.kind]||!label||!Number.isSafeInteger(price)||price<0||price>100000)throw Error('Укажите услугу, название и корректную целую стоимость.');
   offers[id]={kind:v.kind,label,details,price};
  }return {version:1,rev:doc.rev,offers};
 }
 function read(doc){return doc?sanitize(doc):null;}
 function baseline(id){return Object.hasOwn(known,id)?{version:1,rev:0,offers:Object.fromEntries(Object.entries(known[id]).map(([key,o])=>[key,{...o}]))}:null;}
 function providers(){return Object.keys(known).filter(id=>window.MareNpcCatalog.get(id));}
 function verify(data,uid,c,world,publicDoc){
  const visit=MareNpcDialogue.visit(data,uid,c,world);
  if(visit.v.mode!=='city')throw Error('Бронирование в подземной локации ещё не подключено.');
  if(visit.n.available===false||visit.n.schedule&&visit.n.available===null)throw Error('Житель сейчас не принимает заказы. Проверь общее время.');
  const authored=read(publicDoc),offer=authored?.offers[c.offerId];
  if(!authored||authored.rev!==c.offerRev||!offer||offer.price!==c.price)throw Error('Условия услуги изменились или не подтверждены мастером.');
  if(offer.kind==='room'&&MareCitySession.individual(data)&&!roomAvailable(visit.v))throw Error('Здесь нет доступной комнаты. Найди трактирщика в таверне или обратись к мастеру.');
  return offer;
 }
 function data(c,offer,uid,party){
  return {version:1,uid,npcId:c.npcId,offerId:c.offerId,offerRev:c.offerRev,kind:offer.kind,label:offer.label,details:offer.details,price:offer.price,status:'reserved',day:Number(party.gameDayCounter)||0,...(c.tripId?{tripId:c.tripId}:{}),...(offer.kind==='room'&&MareCitySession.individual(party)?{lodging:{cityId:MareCitySession.currentCity(party,uid),sceneId:c.sceneId}}:{})};
 }
 window.MareNpcBooking={kinds,baseline,providers,sanitize,read,verify,data,transport,destination,nearby,tripData,validAcceptance,arrivalPoint,suggestedMinutes,departure,arrivalPatch,MAX_PASSENGERS,roomAvailable,restSpot,restRequest,restApproval};
})();
