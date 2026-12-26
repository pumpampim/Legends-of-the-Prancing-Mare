/* The same city-gate proximity as wilderness outings; no new travel speed
 * rule, route comes from HoldsMap. GM confirms and advances the same journey. */
(function(){
 'use strict';let cacheKey='',cache=[];
 const sea=c=>/солстейм|схолстейм/i.test(c?.hold||'');
 function route(party,from,to){
  const H=window.HoldsMap;if(!from||!to||from.id===to.id||sea(from)!==sea(to)||!H)return null;
  const p=c=>{const n=H.NODES[c.name],o=H.settleOvOf(party.mapSettle,c.hold,c.name);return n?{...n,...(o?{x:o.x,y:o.y}:{})}:null;};const a=p(from),b=p(to);if(!a||!b)return null;
  const r=H.planRoute(a,b,party.mapCfg,party.mapSettle),minutes=Math.max(1,Math.ceil(r.days.foot*600));return r.kmSea>.01||!Number.isSafeInteger(minutes)||minutes>43200?null:{r,minutes};
 }
 function destinations(party,cityId){const key=JSON.stringify([cityId,party.mapCfg||null,party.mapSettle||null]);if(cacheKey===key)return cache;
  const from=MareCitySession.validCity(cityId);cacheKey=key;cache=MareCityMaps.cities.flatMap(c=>{const d=route(party,from,c);return d?[{id:c.id,name:c.name,minutes:d.minutes}]:[];}).sort((a,b)=>a.minutes-b.minutes||a.name.localeCompare(b.name));return cache;}
 function request(party,uid,c){const gate=MareWildernessRules.verify(party,uid,c),to=MareCitySession.validCity(c.destinationCity),data=destinations(party,gate.cityId).find(x=>x.id===to?.id);
  if(!data||party.roadByUid?.[uid]||!/^walk-[a-zA-Z0-9-]{12,100}$/.test(c.attemptId||''))throw Error('Маршрут пешком недоступен. Выбери другое поселение.');
  return {version:1,uid,journeyId:c.attemptId,status:'pending',originCity:gate.cityId,originScene:gate.sceneId,positionRev:gate.positionRev,sceneId:gate.sceneId,id:gate.sessionId,rev:gate.rev,destinationCity:to.id,suggestedMinutes:data.minutes,createdMinute:GameClock.heroNow(party,uid)};
 }
 function verify(party,req){if(!req||req.status!=='pending')throw Error('Запрос уже обработан.');const fresh=request(party,req.uid,{id:req.id,rev:req.rev,positionRev:req.positionRev,sceneId:req.sceneId,cityId:req.originCity,destinationCity:req.destinationCity,attemptId:req.journeyId});if(fresh.originCity!==req.originCity||fresh.originScene!==req.originScene)throw Error('Путник отошёл от ворот.');return fresh;}
 window.MareFootTravel={destinations,route,request,verify};
})();
