/* GM-only staged route planning. No writes in this file: the booking
 * transaction commits clock, protected route state and arrival together. */
(function(){
 'use strict';
 const R=()=>window.MareRoadEncounter,clone=v=>JSON.parse(JSON.stringify(v));
 const group=paid=>JSON.stringify([...paid].sort());
 function route(party,trip,minutes){
  const from=MareCitySession.validCity(trip.originCity),to=MareCitySession.validCity(trip.destinationCity),H=HoldsMap;
  const pos=c=>{const n=H.NODES[c?.name],ov=c&&H.settleOvOf(party.mapSettle,c.hold,c.name);return n?{...n,...(ov?{x:ov.x,y:ov.y}:{})}:null;};
  const a=pos(from),b=pos(to);if(!a||!b)return [{start:0,end:minutes,terrain:trip.kind==='ferry'?'sea':'unknown',hold:''}];
  if(trip.kind==='ferry')return [{start:0,end:minutes,terrain:'sea',hold:''}];
  const r=H.planRoute(a,b,party.mapCfg,party.mapSettle),segments=[];let total=0,k=0;
  for(let i=0;i<r.pts.length-1;i++){const f=r.pts[i],t=r.pts[i+1];if(Math.hypot(f.x-t.x,f.y-t.y)<.00001)continue;const l=r.legs[k++];if(!l)continue;const speed=l.type==='sea'?r.cfg.ship:l.type==='road'?(trip.kind==='foot'?r.cfg.foot:r.cfg.cart):r.cfg.foot*r.cfg.offSpeed;const time=l.km/speed;if(!(time>0))continue;segments.push({f:{x:f.x,y:f.y},t:{x:t.x,y:t.y},terrain:l.type,rawStart:total,rawEnd:total+time});total+=time;}
  return segments.length?segments.map(s=>({f:s.f,t:s.t,terrain:s.terrain,start:s.rawStart/total*minutes,end:s.rawEnd/total*minutes})):[{start:0,end:minutes,terrain:'unknown',hold:''}];
 }
 function context(j,party,elapsed,minute){const s=j.route.find(l=>elapsed<=l.end+.00001&&elapsed>=l.start-.00001)||j.route.at(-1),q=s?.f&&s?.t?Math.max(0,Math.min(1,(elapsed-s.start)/Math.max(.00001,s.end-s.start))):0;
  const hold=s?.f?HoldsMap.holdAt(s.f.x+(s.t.x-s.f.x)*q,s.f.y+(s.t.y-s.f.y)*q)||'':s?.hold||'';
  return {minute,terrain:s?.terrain||'unknown',hold,heroes:j.paid.map(u=>({level:Math.max(1,Number(party.participants?.[u]?.level)||1)})),snow:null,nearWater:null,facts:{}};
 }
 function begin(party,trip,id,paid,world,minutes,seed){
  // Validate current carrier, each passenger, arrival capacity, time, etc. using
  // the existing transaction plan on a copy, never moving anyone at launch.
  MareNpcBooking.departure(clone(party),trip,paid,world,minutes);
  if(party.roadActiveTrips?.[id])throw Error('Поездка уже началась.');
  const key=group(paid),carry=Number(party.roadCarry?.[key]?.minutes)||0;
  return {version:1,id,kind:trip.kind,paid:paid.slice(),originCity:trip.originCity,destinationCity:trip.destinationCity,route:route(party,trip,minutes),progress:R().start({id,duration:minutes,seed,carry:Math.max(0,Math.min(479,carry))}),group:key};
 }
 function beginFoot(party,req,minutes,seed){
  MareFootTravel.verify(party,req);
  if(!Number.isSafeInteger(minutes)||minutes<1||minutes>43200||party.roadActiveTrips?.[req.journeyId])throw Error('Неверное время пути.');
  const paid=[req.uid],key=group(paid),carry=Number(party.roadCarry?.[key]?.minutes)||0;
  const trip={kind:'foot',originCity:req.originCity,destinationCity:req.destinationCity};
  return {version:1,id:req.journeyId,kind:'foot',paid,originCity:req.originCity,destinationCity:req.destinationCity,route:route(party,trip,minutes),progress:R().start({id:req.journeyId,duration:minutes,seed,carry:Math.max(0,Math.min(479,carry))}),group:key};
 }
 function advance(j,party){
  if(j.progress.status==='encounter')throw Error('Сначала разыграй или пропусти встречу.');
  const active=party.sceneControl?.mode==='battle'&&(party.enemies||[]).some(e=>Number(e.curHp)>0)&&j.paid.some(u=>GridCore.tokenOf(party.grid,'p',u));if(active)throw Error('Сначала заверши бой путешественников.');
  if(party.campState?.active&&party.campState.roadJourneyId===j.id)throw Error('Сначала разыграй или сверни лагерь путешественников.');
  if(j.progress.status==='arrived')return {journey:j,clock:{}};
  // Stop at each 8h checkpoint, including a miss, so the party can camp.
  const step=R().advance(j.progress,GameClock.groupNow(party,j.paid),(elapsed,minute)=>context(j,party,elapsed,minute),window.randomEventsData),progress=step.state,clock=step.minutes?GameClock.advanceFor(party,j.paid,step.minutes):{};
  return {journey:{...j,progress},clock};
 }
 function publicPatch(party,j,complete=false){
  const by={...(party.roadByUid||{})},active={...(party.roadActiveTrips||{})},carry={...(party.roadCarry||{})};
  if(complete){delete active[j.id];for(const u of j.paid)if(by[u]?.id===j.id)delete by[u];delete carry[j.group];carry[j.group]={minutes:R().remainder(j.progress),at:GameClock.groupNow(party,j.paid)};const ks=Object.keys(carry).sort((a,b)=>(carry[b].at||0)-(carry[a].at||0));for(const old of ks.slice(30))delete carry[old];}
  else{active[j.id]=true;for(const u of j.paid)by[u]={id:j.id,originCity:j.originCity,destinationCity:j.destinationCity,elapsed:j.progress.elapsed,duration:j.progress.duration,waiting:j.progress.status==='encounter'};}
  return {roadByUid:by,roadActiveTrips:active,roadCarry:carry};
 }
 function resolve(j,index,decision,replacement){return {...j,progress:R().resolve(j.progress,index,decision,replacement)};}
 window.MareRoadJourney={begin,beginFoot,advance,publicPatch,resolve,context,route};
})();
