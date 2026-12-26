/* Local-only adventure director. It orchestrates existing GM functions,
 * maps and rules, and persists the current scenario in the local session.
 * The player owns movement/attacks. This module never adjusts their sheet.
 */
(function(root){
 'use strict';
 function create(store,gm,player,code,{onChange=()=>{},onBusy=()=>{},onCommit=()=>{},onAbort=()=>{}}={}){
  const path='sessions/'+code,uid='solo-player',catalog=root.MareSoloAdventures,read=()=>store.get(path),state=()=>read().doc?.soloAdventure||null;
  const get=id=>catalog.find(a=>a.id===id);
  let busy=false,routeCache=new Map(),pendingCheck=null;
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  async function wait(fn,ms=10000){const deadline=Date.now()+ms;while(Date.now()<deadline){const v=fn();if(v)return v;await pause(30);}throw Error('Локальный ход не завершился вовремя.');}
  function mutate(fn,notify=true){
   const snapshot=read();if(snapshot.doc?.gmUid!=='solo-master'||snapshot.doc.status!=='active'||!Object.hasOwn(snapshot.doc.participants||{},uid))throw Error('Локальный герой ещё не вошёл.');
   const patch=fn(snapshot.doc);if(!patch)return false;
   if(!store.commit([['update',{path,data:patch}]],{[path]:snapshot.ver}))throw Error('Состояние приключения изменилось. Повторите выбор.');
   if(notify)onChange();return true;
  }
  const terminal=new Set(['completed','retreated','defeat']);
  function history(d){
   const rows=(Array.isArray(d.soloHistory)?d.soloHistory:[]).filter(r=>r&&get(r.id)&&terminal.has(r.phase));const s=d.soloAdventure;
   if(s&&terminal.has(s.phase)&&!rows.some(r=>r.id===s.id))rows.push({id:s.id,phase:s.phase,approach:s.approach||'',finishedAt:gm.GameClock.now(d),turn:Number(s.turn)||0,log:(s.log||[]).slice(-12),...(s.checkResult?{checkResult:s.checkResult}:{})});
   return rows;
  }
  function finishStatus(d,s,phase,text){const next={...s,phase,log:[...s.log,text]};return {soloAdventure:next,soloHistory:history({...d,soloAdventure:next})};}
  function available(d=read().doc){const s=d?.soloAdventure;if(!d||s&&!['completed','retreated'].includes(s.phase))return [];const attempted=new Set(history(d).map(x=>x.id));return catalog.filter(a=>!attempted.has(a.id));}
  function choose(id){
   const a=get(id);if(!a)throw Error('Неизвестное приключение.');
   return mutate(d=>{const s=d.soloAdventure;if(!available(d).some(x=>x.id===id))throw Error('Это поручение уже пройдено или текущая история не завершена.');const sheet=store.get('characters/'+uid).doc;if(!sheet?.creationState?.done||Number(sheet.vitals?.[0])<=0||sheet.deathState?.fallen)throw Error('Герой должен быть создан и жив.');
    const rows=history(d),sequence=rows.length+1;
    return {soloHistory:rows,soloAdventure:{version:2,id:a.id,sequence,phase:'intro',turn:0,log:[]},...(s?{enemies:[],grid:null,currentDungeon:null,sceneControl:d.sceneControl?.enabled&&d.sceneControl.mode==='city'?d.sceneControl:{...d.sceneControl,enabled:false,activeUid:'',rev:(d.sceneControl?.rev||0)+1}}:{})};});
  }
  function travel(d,a){
   // Use actual HoldsMap walking time between the regional capitals (the
   // authored encounter maps have no world-scale coordinates). Same-hold
   // transitions retain the shared time and do not award a rest.
   const from=d.soloLastLocation||catalog.find(x=>x.region===d.currentHold)?.city;
   if(!from||from===a.city||gm.GameClock.now(d)===null)return {from:from||'',to:a.city,minutes:0};
   const key=JSON.stringify([from,a.city,d.mapCfg||null,d.mapSettle||null]);if(routeCache.has(key))return routeCache.get(key);
   const H=gm.HoldsMap,node=name=>{const n=H?.NODES[name],ov=n&&H.settleOvOf(d.mapSettle,n.hold,name);return n?{...n,...(ov?{x:ov.x,y:ov.y}:{})}:null;};
   const f=node(from),t=node(a.city);if(!f||!t)throw Error('Маршрут между владениями не найден.');const route=H.planRoute(f,t,d.mapCfg,d.mapSettle),minutes=Math.max(1,Math.ceil(route.days.foot*600));if(!Number.isSafeInteger(minutes)||minutes>30*1440)throw Error('Не удалось рассчитать путь.');const result={from,to:a.city,minutes,...(route.kmSea>0?{sea:true}:{})};if(routeCache.size>50)routeCache.clear();routeCache.set(key,result);return result;
  }
  // Cities are the actual individual-world maps, not a second map system.
  // Local campaigns start in the first quest's capital; after that the last
  // physically reached settlement is authoritative, even between stories.
  function cityMenu(d=read().doc){
   const s=d?.soloAdventure,a=get(s?.id),C=gm.MareCitySession,M=gm.MareCityMaps;
   if(!a||!['intro','completed','retreated'].includes(s.phase)||!C||!M||Number(store.get('characters/'+uid).doc?.vitals?.[0])<=0)return null;
   const city=M.cities.find(c=>c.name===(d.soloLastLocation||a.city));
   if(!city)return null;
   const v=C.view(d,uid),open=v?.mode==='city'&&v.cityId===city.id,entry=C.entryFor(d,city.id,uid);
   const atGate=!!(open&&v.canMove&&v.pos&&entry&&v.sceneId===entry.sceneId&&gm.GridCore.feet(v.pos,entry)<=5&&gm.GridCore.losFigures(v.grid,v.pos,entry));
   const destinations=[];
   if(atGate)for(const c of M.cities){
    if(c.id===city.id||!gm.HoldsMap?.NODES?.[c.name]||((city.hold==='Схолстейм')!==(c.hold==='Схолстейм')))continue;
    try{const r=travel(d,{city:c.name});if(r.minutes>0&&!r.sea)destinations.push({id:c.id,name:c.name,minutes:r.minutes});}catch{}
   }
   return {id:city.id,name:city.name,hold:city.hold,open,atGate,destinations};
  }
  async function syncCalendar(){
   const party=read().doc;
   await wait(()=>{const cal=store.get('characters/'+uid).doc?.worldCalendar;return cal?.session===code&&Number(cal.counter)===Number(party.gameDayCounter||0)&&cal.anchorSig===JSON.stringify(party.partyDateAnchor||null);},20000);
  }
  async function prepareShops(hold){
   const S=gm.MareNpcServices,key=S.holdKey(hold),profiles=S.profiles().filter(p=>S.holdKey(p.hold)===key&&p.cityId&&!p.conditional),missing=()=>profiles.filter(p=>!store.get(path+'/npcMerchantStocks/'+p.npcId).doc);
   if(missing().length){
    const select=gm.document.getElementById('merchant-hold-select');
    const opt=select&&[...select.options].find(o=>S.holdKey(o.value)===key);if(!opt)throw Error('Владение отсутствует в торговом справочнике.');
    select.value=opt.value;gm.renderMerchantTypeSelect();await gm.openHoldMerchants();
    if(missing().length)throw Error('Не удалось подготовить обычные лавки: '+missing().map(p=>p.name).join(', '));
   }
  }
  function prepareServices(hold){
   const B=gm.MareNpcBooking,ops=[],reads={};
   if(!B)return;
   for(const id of B.providers().filter(npcId=>gm.MareNpcServices.owner({hold,npcId}))){
    const ref=path+'/npcServiceOffers/'+id,old=store.get(ref);if(old.doc)continue;
    const baseline=B.baseline(id),offers=Object.fromEntries(Object.entries(baseline?.offers||{}).filter(([offer,q])=>{
     if(q.kind==='room')return !/если .*принимает/i.test(q.details||'');
     const dest=B.destination(id,offer,q);return !!(dest&&gm.HoldsMap?.NODES?.[dest.name]);
    }));
    if(!Object.keys(offers).length)continue;
    reads[ref]=old.ver;ops.push(['set',{path:ref,data:B.sanitize({version:1,rev:1,offers})}]);
   }
   if(ops.length&&!store.commit(ops,reads))throw Error('Предложения жителей изменились. Повтори вход в город.');
  }
  async function processServices(){
   if(busy||!gm.MareSoloBooking)return false;
   const d=read().doc,menu=cityMenu(d);
   if(!menu?.open)return false;
   const bookPath=path+'/npcBookings/'+uid+'/orders',books=store.query(bookPath,[['status','==','reserved']]);
   const B=gm.MareNpcBooking,sheet=store.get('characters/'+uid).doc;
   let task=null;
   // A paid room alone is not consent to rest. The real request is only
   // generated by the normal bed interaction including poultice consent.
   for(const [ref,b] of books){
    if(b.kind!=='room'||!b.restRequest||b.uid!==uid)continue;
    const minutes=((360-d.clockMinute+1440)%1440)||1440;
    try{B.restApproval(d,uid,b,minutes,sheet);task={kind:'room',ref,id:ref.split('/').at(-1),request:b.restRequest};break;}catch{}
   }
   if(!task)for(const [ref,t] of store.query(path+'/npcTrips',[['status','==','open']])){
    if(t.creator!==uid||t.passengers?.length!==1||t.passengers[0]!==uid)continue;
    const id=ref.split('/').at(-1),booking=books.find(([r,b])=>r===bookPath+'/book-'+id&&b.tripId===id&&b.uid===uid&&b.price===t.price&&b.npcId===t.npcId&&b.offerId===t.offerId&&b.offerRev===t.offerRev);
    if(!booking)continue;
    const minutes=B.suggestedMinutes(d,t);let action='completed';
    try{B.departure(read().doc,t,[uid],store.get(path+'/npcState/world').doc,minutes);}catch{action='cancelled';}
    task={kind:'trip',ref,id,t,minutes,action,booking:booking[0]};break;
   }
   if(!task)return false;
   busy=true;onBusy(true,task.kind==='room'?'Автомастер подтверждает отдых…':'Автомастер оформляет поездку…');let token;
   try{
    player.stForceSave?.();await wait(()=>player.document.querySelector('#st-save-badge.st-save-saved'),15000);
    token=store.beginGroup();
    if(task.kind==='room'){
     await gm.MareSoloBooking.room(task.id,code,uid,task.request);
     if(store.get(task.ref).doc?.status!=='completed')throw Error('Не удалось завершить отдых. Вернись к кровати и повтори запрос.');
    }else{
     await gm.MareSoloBooking.trip(task.id,code,task.action,task.action==='completed'?task.minutes:0,[uid]);
     const trip=store.get(task.ref).doc,book=store.get(task.booking).doc;
     if(trip?.status!==task.action||book?.status!==(task.action==='completed'?'completed':'refunded'))throw Error('Не удалось обработать поездку. Плата сохраняется до подтверждения.');
     if(task.action==='completed'){
      // Existing departure moves the actual city assignment/position and
      // advances the clock. Only mirror that location for the campaign's
      // subsequent route, without a second time increment or relocation.
      const here=gm.MareCitySession.location(read().doc,uid);
      if(!here||gm.MareCitySession.assigned(read().doc,uid)?.cityId!==task.t.destinationCity)throw Error('Поездка не подтвердила место прибытия.');
      mutate(()=>({soloLastLocation:here.name,currentHold:here.hold,partyPos:here,soloCityTravel:{from:menu.name,to:here.name,minutes:task.minutes,kind:task.t.kind}}),false);
      await wait(()=>gm.GmBridge.data()?.currentHold===here.hold);
      await prepareShops(here.hold);prepareServices(here.hold);
     }
    }
    await syncCalendar();
    store.finishGroup(token);token=null;onCommit();return true;
   }catch(e){if(token){store.abortGroup(token);onAbort(e);}throw e;}
   finally{busy=false;onBusy(false);onChange();}
  }
  async function openCity(destination=null){
   if(busy)return false;
   const initial=read().doc,menu=cityMenu(initial);
   if(!menu)throw Error('Сначала завершите текущую встречу.');
   const C=gm.MareCitySession,M=gm.MareCityMaps,city=C.validCity(destination||menu.id);
   if(!city)throw Error('Город недоступен.');
   const walking=city.id!==menu.id;
   if(walking&&(!menu.atGate||!menu.destinations.some(c=>c.id===city.id)))throw Error('Чтобы отправиться в другое владение, подойди к воротам города на 5 футов.');
   if(!walking&&menu.open){if(!player.document.getElementById('scene-shell')?.open)player.document.getElementById('scene-entry')?.click();return true;}
   busy=true;onBusy(true,walking?'Пеший путь в '+city.name+'…':'Подготовка города…');let token,ok=false;
   try{
    player.stForceSave?.();await wait(()=>player.document.querySelector('#st-save-badge.st-save-saved'),15000);
    token=store.beginGroup();
    ok=mutate(d=>{
     const current=cityMenu(d),s=d.soloAdventure,a=get(s?.id);
     if(!current||current.id!==menu.id||walking&&(!current.atGate||!current.destinations.some(x=>x.id===city.id)))throw Error('Положение героя изменилось.');
     if(d.sceneControl?.enabled&&d.sceneControl.mode!=='city')throw Error('Сначала завершите текущую встречу.');
     const ar=arrival(d,{city:city.name,region:city.hold,minute:a.minute,weather:d.currentWeather||a.weather,intro:''},null);
     const old=C.assigned(d,uid),p=C.position(d,city.id,uid),entry=C.entryFor(d,city.id,uid);
     if(!entry)throw Error('У города нет доступного входа.');
     // On actual travel, arrive at the destination gate, never resurrect an
     // old interior position from a prior visit. Reopening the same city
     // keeps its valid saved position and assignment.
     if(walking||old?.cityId!==city.id||!C.validPos(city.id,p))C.transfer(d,city.id,uid,entry.sceneId,entry.pointId);
     const location=C.location(d,uid);
     return {...ar.patch,partyPos:location,cityAssignments:d.cityAssignments,cityScenes:d.cityScenes,sceneControl:{enabled:true,mode:'city',cityId:city.id,cityVersion:M.version,id:'solo-city-'+city.id+'-'+((Number(d.soloCityRevision)||0)+1),rev:0,activeUid:''},soloCityTravel:ar.route,soloCityRevision:(Number(d.soloCityRevision)||0)+1};
    },false);
    await syncCalendar();
    await wait(()=>gm.GmBridge.data()?.currentHold===city.hold);
    await prepareShops(city.hold);prepareServices(city.hold);
    store.finishGroup(token);token=null;onCommit();return ok;
   }catch(e){if(token){store.abortGroup(token);onAbort(e);}throw e;}
   finally{busy=false;onBusy(false);onChange();if(ok&&cityMenu()?.open){const shell=player.document.getElementById('scene-shell');if(!shell?.open)player.document.getElementById('scene-entry')?.click();}}
  }
  async function waitInCity(minutes){
   if(busy)return false;
   if(![60,120,240,480].includes(minutes)||!cityMenu()?.open)throw Error('Ожидание доступно только в открытом городе.');
   busy=true;onBusy(true,'Время ожидания…');let token,ok=false;
   try{
    player.stForceSave?.();await wait(()=>player.document.querySelector('#st-save-badge.st-save-saved'),15000);
    token=store.beginGroup();
    ok=mutate(d=>{
     const city=cityMenu(d);if(!city?.open||gm.GameClock.now(d)===null)throw Error('Город или часы недоступны.');
     const now=gm.GameClock.now(d);
     return {...gm.GameClock.advance(d,minutes),soloCityWait:{city:city.name,minutes,from:now},combatLog:[...(d.combatLog||[]),{ts:Date.now(),author:'Автомастер',text:'Ожидание в городе '+city.name+' · '+minutes+' мин. Без отдыха.'}]};
    },false);
    if(ok)await syncCalendar();
    store.finishGroup(token);token=null;onCommit();return ok;
   }catch(e){if(token){store.abortGroup(token);onAbort(e);}throw e;}
   finally{busy=false;onBusy(false);onChange();}
  }
  const supplyId=s=>s?.supplyId||(Number(s?.sequence)>1?'solo-supplies-'+s.sequence:'solo-supplies');
  const encounterIds=s=>s?.enemyIds||[s?.enemyId].filter(Boolean);
  const foes=(d,s=d.soloAdventure)=>d.enemies.filter(e=>encounterIds(s).includes(e.id));
  function capitalArrival(d,a){
   const C=gm.MareCitySession,city=gm.MareCityMaps?.cities.find(c=>c.name===a.city);if(!city||!C)return {};
   const old=C.assigned(d,uid),entry=C.entryFor(d,city.id,uid);
   if(!entry)throw Error('У места прибытия нет доступного входа.');
   if(old?.cityId!==city.id||!C.validPos(city.id,C.position(d,city.id,uid)))C.transfer(d,city.id,uid,entry.sceneId,entry.pointId);
   return {cityAssignments:d.cityAssignments,cityScenes:d.cityScenes,partyPos:C.location(d,uid)};
  }
  function arrival(d,a,approach,recordCity=false){
   const sheet=store.get('characters/'+uid).doc;if(!sheet?.creationState?.done||Number(sheet.vitals?.[0])<=0)throw Error('Герой должен быть создан и жив.');
   const clock=gm.GameClock.now(d)===null?gm.GameClock.start(d,a.minute):{},date=gm.GameClock.partyDate(d)?{}:gm.GameClock.setDate(d,Number(sheet.gameYear)||201,Number(sheet.gameMonth)||0,Number(sheet.gameDayNum)||1);
   const route=travel(d,a),minutes=route.minutes+(approach?.minutes||0),elapsed=minutes?gm.GameClock.advance({...d,...clock},minutes):{};
   return {route,patch:{...clock,...date,...elapsed,...(recordCity?capitalArrival(d,a):{}),currentWeather:approach?.weather||a.weather,currentHold:a.region,soloLastLocation:a.city},log:[a.intro,...(route.minutes?['Переход '+route.from+' → '+route.to+': '+route.minutes+' мин. пешком по карте владений.']:[]),...(approach?[approach.text]:[])]};
  }
  function placeEncounter(d,a,approach,{arrived=false,peace=false,checkResult=null}={}){
   const G=gm.GridCore,src=gm.MareDungeonMaps.byPreset(a.presetId),names=peace?[]:a.enemies||[a.enemy];
   if(!src)throw Error('Карта отсутствует в базе.');
   const {grid,entry}=gm.MareSceneData.makeGrid(src);grid.templateId=src.id;
   const playerKey=G.tokenKey('p',uid),enemies=[],occupied=new Set([G.key(entry.x,entry.y)]);
   grid.tokens[playerKey]={kind:'p',ref:uid,owner:'',x:entry.x,y:entry.y,size:1};
   const distance=approach?.distance||15;
   for(const [index,name] of names.entries()){
    const pick=gm.enemiesData.find(e=>e.name===name);if(!pick)throw Error('Противник отсутствует в базе: '+name);
    const seq=Number(d.soloAdventure?.sequence)||1,eid='solo-encounter-'+(seq>1?seq+'-':'')+(index+1),enemyKey=G.tokenKey('e',eid),size=G.defaultSize(pick.name),spots=[];
    for(let y=0;y<grid.h;y++)for(let x=0;x<grid.w;x++){
     const t={x,y,size},f=G.feet(entry,t);
     if(f<10||f>30||!G.losFigures(grid,entry,t)||!G.footprint(t).every(c=>G.passable(grid,c.x,c.y)&&!occupied.has(G.key(c.x,c.y))))continue;
     const dist=G.pathFeet(grid,entry,{x,y},(x,y)=>occupied.has(G.key(x,y))&&!(x===entry.x&&y===entry.y),40);
     if(Number.isFinite(dist))spots.push({x,y,dist,offset:Math.abs(f-distance)});
    }
    spots.sort((a,b)=>a.offset-b.offset||a.dist-b.dist||a.y-b.y||a.x-b.x);const spot=spots[0];if(!spot)throw Error('У входа нет подходящей клетки для встречи.');
    const token={kind:'e',ref:eid,owner:'',x:spot.x,y:spot.y,size};grid.tokens[enemyKey]=token;for(const c of G.footprint(token))occupied.add(G.key(c.x,c.y));
    enemies.push(gm.GmBridge.strip({id:eid,name:pick.name,maxHp:pick.hp,curHp:pick.hp,maxMp:pick.mp||pick.mana||0,curMp:pick.mp||pick.mana||0,...gm.gmEnemyExtraFromDb(pick)}));
   }
   const ar=arrived?{route:d.soloAdventure.route,patch:{},log:d.soloAdventure.log}:arrival(d,a,approach,true);
   const log=[...ar.log,...(checkResult?[checkResult.skill+': к20 '+checkResult.roll+(checkResult.mod>=0?'+':'')+checkResult.mod+' = '+checkResult.total+' / '+checkResult.dc+'. '+(checkResult.passed?'Успех.':'Неудача.')]:[]),...(!peace?[a.encounterLabel]:[]),...(!peace&&checkResult?[approach.check.failure]:[])];
   const patch={...ar.patch,grid,enemies,sceneControl:{enabled:true,mode:'battle',id:'solo-'+a.id,templateId:src.id,activeUid:uid,rev:(d.sceneControl?.rev||0)+1,fog:false,visionFt:15,visionByUid:{}},soloAdventure:{...d.soloAdventure,phase:peace?'victory':'combat',turn:0,enemyIds:enemies.map(e=>e.id),...(enemies.length?{enemyId:enemies[0].id}:{}),approach:approach?.id||'direct',route:ar.route,log,...(checkResult?{checkResult}:{})}};
   return peace?{...patch,...victoryPatch({...d,...patch},patch.soloAdventure,{...a,victory:approach.check.success})}:patch;
  }
  async function begin(id){
   if(busy||state()?.phase!=='intro')return false;busy=true;onBusy(true,'Путь к месту поручения…');let token,ok=false;
   try{
    player.stForceSave?.();await wait(()=>player.document.querySelector('#st-save-badge.st-save-saved'),15000);
    token=store.beginGroup();
    ok=mutate(d=>{const s=d.soloAdventure,a=get(s?.id);if(!a||s.phase!=='intro')return null;if(d.sceneControl?.enabled){const city=cityMenu(d);if(!city?.open||!city.atGate)throw Error('Подойди к воротам города на 5 футов, чтобы отправиться к месту поручения.');}if(d.enemies?.length)throw Error('Сначала завершите текущую сцену.');const approach=a.approaches?.find(x=>x.id===id)||a.approaches?.[0];if(approach?.check){
     const ar=arrival(d,a,approach,true),requestedAt=Date.now(),checkId=s.sequence+':'+approach.id;
     return {...ar.patch,...(d.sceneControl?.enabled?{sceneControl:{...d.sceneControl,enabled:false,activeUid:'',rev:(d.sceneControl.rev||0)+1}}:{}),groupCheck:{skill:approach.check.skill,dc:approach.check.dc,requestedAt,soloCheckId:checkId,results:{}},soloAdventure:{...s,phase:'check',route:ar.route,approach:approach.id,checkId,checkAt:requestedAt,log:[...ar.log,approach.check.prompt]}};
    }return placeEncounter(d,a,approach);});
    if(ok)await syncCalendar();
    store.finishGroup(token);token=null;onCommit();return ok;
   }catch(e){if(token){store.abortGroup(token);onAbort(e);}throw e;}
   finally{busy=false;onBusy(false);onChange();if(ok){const shell=player.document.getElementById('scene-shell');if(state()?.phase==='combat'&&!shell?.open)player.document.getElementById('scene-entry')?.click();if(state()?.phase==='check'&&shell?.open)shell.close();}}
  }
  // The actual player sheet calculates d20, modifiers and buff consumption.
  // Its local submission is accepted only for the currently pending roll,
  // once, inside the same durable transaction group as the consequence.
  async function submitCheckResult(who,roll,mod,total,requestedAt,expectedBonuses){
   if(who!==uid||!pendingCheck||!Number.isInteger(roll)||roll<1||roll>20||!Number.isFinite(mod)||total!==roll+mod)throw Error('Нет ожидающей проверки.');
   const ok=mutate(d=>{
    const s=d.soloAdventure,gc=d.groupCheck;
    if(s?.phase!=='check'||s.checkId!==pendingCheck.id||s.checkAt!==pendingCheck.at||gc?.soloCheckId!==s.checkId||gc.requestedAt!==s.checkAt||requestedAt!==gc.requestedAt||gc.results?.[uid])return null;
    const patch={groupCheck:{...gc,results:{...gc.results,[uid]:{roll,mod,total}}}};
    if(expectedBonuses){const fp=window.MareSceneSession?.fingerprint||JSON.stringify,help=d.buffs?.[uid]||null,insp=d.inspire?.[uid]||null;if(fp(help)!==fp(expectedBonuses.help||null)||fp(insp)!==fp(expectedBonuses.insp||null))return null;if(help?.value){patch.buffs={...(d.buffs||{})};delete patch.buffs[uid];}if(insp?.value){patch.inspire={...(d.inspire||{})};delete patch.inspire[uid];}}
    return patch;
   },false);
   if(!ok)throw Error('Проверка уже выполнена или изменилась.');
  }
  async function rollCheck(realRoll){
   const s=state();if(busy||s?.phase!=='check'||typeof realRoll!=='function')return false;
   busy=true;pendingCheck={id:s.checkId,at:s.checkAt};onBusy(true,'Автомастер проверяет действие…');let token,ok=false;
   try{
    player.stForceSave?.();await wait(()=>player.document.querySelector('#st-save-badge.st-save-saved'),15000);
    await wait(()=>{const gc=player.CloudSync.getSessionData()?.groupCheck;return gc?.soloCheckId===s.checkId&&gc.requestedAt===s.checkAt;});
    token=store.beginGroup();
    const before=(read().doc.combatLog||[]).length;
    realRoll();
    await wait(()=>{const d=read().doc,check=d.groupCheck;return check?.requestedAt===s.checkAt&&check.results?.[uid]&&(d.combatLog||[]).slice(before).some(x=>String(x.text||'').includes('бросает «'+check.skill+'»'));});
    player.stForceSave?.();await wait(()=>player.document.querySelector('#st-save-badge.st-save-saved'),15000);
    ok=mutate(d=>{
     const prev=d.soloAdventure,a=get(prev?.id),approach=a?.approaches?.find(q=>q.id===prev.approach),gc=d.groupCheck,r=gc?.results?.[uid];
     if(prev?.phase!=='check'||prev.checkId!==s.checkId||gc?.requestedAt!==s.checkAt||!approach?.check||!r)return null;
     const checkResult={...r,skill:gc.skill,dc:gc.dc,passed:r.total>=gc.dc};
     const patch=placeEncounter(d,a,approach,{arrived:true,peace:checkResult.passed,checkResult});
     return {...patch,groupCheck:null};
    },false);
    if(!ok)throw Error('Не удалось сохранить результат проверки.');
    store.finishGroup(token);token=null;onCommit();return ok;
   }catch(e){if(token){store.abortGroup(token);onAbort(e);}throw e;}
   finally{pendingCheck=null;busy=false;onBusy(false);onChange();if(ok&&['combat','victory'].includes(state()?.phase))player.document.getElementById('scene-entry')?.click();}
  }
  function retreat(){const ok=mutate(d=>{const s=d.soloAdventure,a=get(s?.id);if(!a||!['intro','check','combat'].includes(s.phase))return null;return{...finishStatus(d,s,'retreated',a.retreat),...(s.phase==='check'?{groupCheck:null}:{}),...(s.phase==='combat'?{enemies:[],grid:null,sceneControl:{...d.sceneControl,enabled:false,activeUid:'',rev:(d.sceneControl.rev||0)+1}}:{})};});if(ok&&player.document.getElementById('scene-shell')?.open)player.document.getElementById('scene-shell').close();return ok;}
  function liveCompanions(d){const p=d.participants?.[uid]||{},sheet=store.get('characters/'+uid).doc;return [...(p.summons||[]).filter(s=>Number(s.curHp)>0&&sheet?.activeSummons?.some(a=>a.id===s.id&&Number(a.curHp)>0&&!['weapon','armor'].includes(a.category))).map(s=>({id:s.id,name:s.name,kind:'summon'})),...(p.pets||[]).filter(s=>Number(s.hp)>0&&sheet?.pets?.some(a=>a.id===s.id&&Number(a.hp)>0&&!a.dead)).map(s=>({id:s.id,name:s.name,kind:'pet'}))];}
  function liveToken(d,t){if(t.kind==='e')return d.enemies.some(e=>e.id===t.ref&&Number(e.curHp)>0);if(t.kind==='p')return !d.participants?.[t.ref]?.fallen&&Number(d.participants?.[t.ref]?.curHp)>0;return t.kind==='s'&&t.owner===uid&&liveCompanions(d).some(c=>c.id===t.ref);}
  function placeCompanions(d){
   const G=gm.GridCore,hero=G.tokenOf(d.grid,'p',uid);if(!hero)return null;
   const grid={...d.grid,tokens:{...d.grid.tokens}},occupied=new Set(Object.values(grid.tokens).filter(t=>liveToken(d,t)).flatMap(t=>G.footprint(t).map(c=>G.key(c.x,c.y))));let changed=false;
   for(const c of liveCompanions(d)){const k=G.tokenKey('s',c.id,uid);if(grid.tokens[k])continue;const spots=[...G.reachable(grid,hero,(x,y)=>occupied.has(G.key(x,y))&&!(x===hero.x&&y===hero.y),10)].map(k=>{const [x,y]=k.split('_').map(Number);return{x,y};}).filter(p=>!occupied.has(G.key(p.x,p.y))&&G.feet(hero,p)>0&&G.losFigures(grid,hero,p)).sort((a,b)=>G.feet(hero,a)-G.feet(hero,b)||a.y-b.y||a.x-b.x);if(!spots.length)continue;const p=spots[0];grid.tokens[k]={kind:'s',ref:c.id,owner:uid,size:1,x:p.x,y:p.y};occupied.add(G.key(p.x,p.y));changed=true;}
   return changed?{grid}:null;
  }
  function enemyPlan(d,id){
   const G=gm.GridCore,C=gm.StCombat,enemy=d.enemies.find(e=>e.id===id);
   if(!enemy||Number(enemy.curHp)<=0)return {skip:'Противник побеждён.'};
   const flags=C.statusFlags(enemy);if(flags.noAttack)return {skip:enemy.name+' не может атаковать: '+flags.noAttack.name};
   const from=G.tokenOf(d.grid,'e',id),heal=gm.gmSoloHealingOption(enemy);if(from&&heal)return {id,enemy,from,target:uid,pos:from,cost:0,attack:true,action:heal.value,selfSupport:true};
   const hero=G.tokenOf(d.grid,'p',uid),targets=[{value:uid,pos:hero},...liveCompanions(d).map(c=>({value:c.kind+':'+uid+':'+c.id,pos:G.tokenOf(d.grid,'s',c.id,uid)}))].filter(t=>t.pos&&liveToken(d,t.pos));if(!from||!targets.length)return {skip:'Нет доступной фигуры на поле.'};
   const occupied=new Set();for(const [k,t] of Object.entries(d.grid.tokens||{}))if(k!==G.tokenKey('e',id)&&liveToken(d,t))for(const c of G.footprint(t))occupied.add(G.key(c.x,c.y));
   const blocked=(x,y)=>occupied.has(G.key(x,y)),speed=Math.max(0,C.enemySpeed(enemy,from.speed).feet||0),ranged=!!enemy.isRanged&&(!enemy.ammo||Number(enemy.ammo.qty)>0),mode=ranged?'ranged':'melee',reach=/копь|пик[аи]|посох|молот|алебард/i.test(String(enemy.weaponNote||'')+' '+enemy.name)?10:5,opts=ranged?{ammo:enemy.ammo?.bolt?'bolt':'arrow'}:undefined;
   const spells=gm.gmSoloSpellOptions(enemy),actions=[...spells.map(s=>({...s,mode:'spell',reach:0})),...(enemy.weaponDmg?[{value:'weapon',mode,reach,opts,damage:0}]:[])];if(!actions.length)return {skip:enemy.name+' не может использовать доступное действие.'};
   const spots=[...G.reachable(d.grid,from,blocked,speed)].flatMap(k=>{const [x,y]=k.split('_').map(Number),pos={...from,x,y},cost=G.pathFeet(d.grid,from,pos,blocked,speed);return targets.flatMap(target=>actions.filter(a=>!a.control||target.value===uid).map(a=>{const check=G.attackCheck(d.grid,pos,target.pos,a.mode,a.reach,a.opts);return {pos,cost,target:target.value,dist:G.feet(pos,target.pos),canAttack:check.ok,penalty:check.penalty||0,action:a.value,mode:a.mode,damage:a.damage};}));}).filter(x=>Number.isFinite(x.cost));
   spots.sort((a,b)=>{if(a.canAttack!==b.canAttack)return Number(b.canAttack)-Number(a.canAttack);if(a.canAttack){const spell=Number(b.mode==='spell')-Number(a.mode==='spell');if(spell)return spell;if(a.mode==='spell'||a.mode==='ranged')return b.penalty-a.penalty||a.cost-b.cost||b.damage-a.damage||a.dist-b.dist||a.pos.y-b.pos.y||a.pos.x-b.pos.x||a.target.localeCompare(b.target);}return a.dist-b.dist||a.cost-b.cost||a.pos.y-b.pos.y||a.pos.x-b.pos.x||a.target.localeCompare(b.target);});
   const choice=spots[0]||{pos:from,cost:0,canAttack:false};return {id,enemy,from,target:choice.target,pos:choice.pos,cost:choice.cost,attack:choice.canAttack,action:choice.action};
  }
  async function ownTurn(id,starting){
   const codeNow=gm.GmBridge.code();if(codeNow!==code)throw Error('Локальная сессия изменилась.');
   const selector='[data-enemy-id="'+id+'"] [data-own-turn="'+(starting?'start':'end')+'"]';
   const button=await wait(()=>gm.document.querySelector(selector));
   if(!await gm.gmSetEnemyOwnTurn(button))throw Error('Не удалось переключить собственный ход противника.');
  }
  async function advance(kind){
   const before=Number(read().doc.sessionTickCounter)||0;
   await gm.gmAdvanceTurn(kind);
   await wait(()=>Number(read().doc.sessionTickCounter)===before+1);
   await wait(()=>Number(read().doc.enemyTickDone)>=before+1);
   await wait(()=>Number(player.eval('sessionTurnSync.tick'))>=before+1);player.stForceSave?.();
   await wait(()=>Number(store.get('characters/'+uid).doc?.turnSync?.tick)>=before+1,15000);
  }
  function victoryPatch(d,s,a){
   const rewardId=supplyId(s),items=a.supplies.map(spec=>{const it=gm.allItems.find(x=>x.name===spec.name);if(!it)throw Error('Припас отсутствует в базе: '+spec.name);return gm.EnemyLoot.toLoot(it,spec.qty);});
   const currentDungeon={name:a.location,presetId:a.presetId,openedAt:Date.now(),items:[{id:rewardId,label:a.supplyLabel,gold:0,items}],lootTaken:[]};
   const sceneControl={...d.sceneControl,activeUid:uid,rev:(d.sceneControl.rev||0)+1};
   let grid=gm.MareMapContainers.reconcile({...d,currentDungeon,sceneControl},d.grid,sceneControl);
   if(!grid.mapContainers?.positions?.some(p=>p.id===rewardId))throw Error('Нет свободной клетки для припасов.');
   const G=gm.GridCore,hero=G.tokenOf(grid,'p',uid),ctx={...d,currentDungeon,sceneControl,grid};
   const spots=[...G.reachable(grid,hero,null,20)].map(k=>{const [x,y]=k.split('_').map(Number);return{x,y,dist:G.feet(hero,{x,y})};}).filter(p=>p.dist>=10&&G.losFigures(grid,hero,p)).sort((a,b)=>Math.abs(a.dist-15)-Math.abs(b.dist-15)||a.y-b.y||a.x-b.x);
   for(const p of spots){try{grid=gm.MareMapContainers.move(ctx,rewardId,p.x,p.y);break;}catch{}};
   return {currentDungeon,grid,sceneControl,soloAdventure:{...s,phase:'victory',supplyId:rewardId,log:[...s.log,a.victory]}};
  }
  function complete(){const ok=mutate(d=>{const s=d.soloAdventure,a=get(s?.id);if(!a||s.phase!=='recovered'||!d.currentDungeon?.lootTaken?.includes(supplyId(s)))return null;return {...finishStatus(d,s,'completed',a.completed),sceneControl:{...d.sceneControl,enabled:false,activeUid:'',rev:(d.sceneControl.rev||0)+1},currentDungeon:null,grid:gm.MareMapContainers.clear(d.grid)};});if(ok&&player.document.getElementById('scene-shell')?.open)player.document.getElementById('scene-shell').close();return ok;}
  async function lootCorpse(){const s=state();if(!['victory','recovered'].includes(s?.phase))throw Error('Сначала устрани угрозу.');return player.CloudSync.lootCorpseForSelf(corpseAvailable());}
  function corpseAvailable(){const d=read().doc,s=d?.soloAdventure;if(!['victory','recovered'].includes(s?.phase))return false;const G=gm.GridCore,p=G.tokenOf(d.grid,'p',uid);return foes(d,s).find(e=>{const t=G.tokenOf(d.grid,'e',e.id);return !e.looted&&Number(e.curHp)<=0&&p&&t&&G.feet(p,t)<=5&&G.losFigures(d.grid,p,t);})?.id||false;}
  async function endTurn(){
   if(busy||state()?.phase!=='combat')return false;
   if(player.eval('typeof pendingPlayerAttack !== "undefined" && pendingPlayerAttack!==null'))throw Error('Сначала завершите начатую атаку.');
   busy=true;onBusy(true);
   let token;
   try{
    // Player's already completed actions must be durable before starting
    // the staged enemy turn, even if they had a pending autosave.
    player.stForceSave?.();
    await wait(()=>player.document.querySelector('#st-save-badge.st-save-saved'),15000);
    token=store.beginGroup();
    mutate(d=>({soloAdventure:{...d.soloAdventure,phase:'enemy'},sceneControl:{...d.sceneControl,activeUid:'',rev:(d.sceneControl.rev||0)+1}}));
    const ids=encounterIds(state());
    for(const id of ids){
     if(Number(store.get('characters/'+uid).doc?.vitals?.[0])<=0)break;
     const first=read().doc.enemies.find(e=>e.id===id);if(!first||Number(first.curHp)<=0)continue;
     await advance('turn');
     if(Number(store.get('characters/'+uid).doc?.vitals?.[0])<=0)break;
     const before=read().doc,enemy=before.enemies.find(e=>e.id===id);if(!enemy||Number(enemy.curHp)<=0)continue;
     await ownTurn(enemy.id,true);
     const plan=enemyPlan(read().doc,id);
     if(!plan.skip&&(plan.pos.x!==plan.from.x||plan.pos.y!==plan.from.y)){
      mutate(d=>{const key=gm.GridCore.tokenKey('e',plan.id),t=d.grid.tokens[key],en=d.enemies.find(e=>e.id===plan.id);return {grid:{...d.grid,tokens:{...d.grid.tokens,[key]:{...t,x:plan.pos.x,y:plan.pos.y,mv:{ownTurn:en.ownTurn.seq,ft:plan.cost}}}}};});
     }
     if(plan.skip||!plan.attack){await gm.gmFinishEnemyTurn(enemy.id);await gm.GmBridge.log(plan.skip||enemy.name+' приблизился, но не достаёт до героя.');}
     else{
      await wait(()=>{const q=gm.GmBridge.data(),t=gm.GridCore.tokenOf(q.grid,'e',enemy.id);return t?.x===plan.pos.x&&t?.y===plan.pos.y&&q.enemies.find(e=>e.id===enemy.id)?.ownTurn?.active;});
      const doc=gm.document;gm.populateGmAttackSelects();doc.getElementById('gm-attack-attacker-select').value=enemy.id;gm.onGmAttackAttackerPicked();doc.getElementById('gm-attack-target-select').value=plan.target;doc.getElementById('gm-attack-action-select').value=plan.action;const block=doc.getElementById('gm-attack-shield-block');if(block)block.checked=false;
      const loggedBefore=(read().doc.combatLog||[]).length,rolled=plan.selfSupport?await gm.rollGmAttack({localAuto:true}):gm.rollGmAttack();if(!rolled)throw Error('Автомастер не смог выполнить проверенную атаку.');
      const due=Number(rolled.manaDue)||0,mp=Number(read().doc.enemies.find(e=>e.id===id)?.curMp)||0;const applied=plan.selfSupport?rolled:await gm.applyGmAttackDamage({localAuto:true});if(!applied||!(read().doc.combatLog||[]).slice(loggedBefore).some(x=>String(x.text||'').startsWith(rolled.logTextBase)))throw Error('Автомастер не подтвердил удар.');
      if(plan.selfSupport)await wait(()=>{const e=read().doc.enemies.find(e=>e.id===id);return e?.curHp===rolled.hp&&e?.curMp===rolled.mp;});
      if(due)await wait(()=>Number(read().doc.enemies.find(e=>e.id===id)?.curMp)===mp-due);
      if(applied.compId)await wait(()=>{const sheet=store.get('characters/'+uid).doc,p=read().doc.participants[uid],comp=(applied.kind==='summon'?sheet?.activeSummons:sheet?.pets)?.find(x=>x.id===applied.compId),mirror=(applied.kind==='summon'?p?.summons:p?.pets)?.find(x=>x.id===applied.compId),hp=x=>Number(applied.kind==='summon'?x?.curHp:x?.hp)||0;return hp(comp)===applied.left&&hp(mirror)===applied.left;},15000);
     }
     await ownTurn(enemy.id,false);
    }
    const hp=Number(store.get('characters/'+uid).doc?.vitals?.[0])||0;
    if(hp>0)await advance('round');
    mutate(d=>{const s=d.soloAdventure,a=get(s.id),alive=Number(store.get('characters/'+uid).doc?.vitals?.[0])>0,foeAlive=foes(d,s).some(e=>Number(e.curHp)>0),phase=!alive?'defeat':!foeAlive?'victory':'combat';
     if(phase==='victory')return victoryPatch(d,{...s,turn:s.turn+1},a);
     return {...(phase==='defeat'?finishStatus(d,{...s,turn:s.turn+1},'defeat',a.defeat):{soloAdventure:{...s,phase,turn:s.turn+1,log:[...s.log,'Ход противника завершён. Твой ход.']}}),sceneControl:{...d.sceneControl,activeUid:phase==='combat'?uid:'',rev:(d.sceneControl.rev||0)+1}};
    });
    store.finishGroup(token);token=null;onCommit();return true;
   }catch(e){if(token){store.abortGroup(token);onAbort(e);}throw e;}
   finally{busy=false;onBusy(false);onChange();}
  }
  function inspect(){
   const d=read().doc,s=d?.soloAdventure;if(!s)return null;const a=get(s.id),route=s.phase==='intro'?travel(d,a):s.route,now=gm.GameClock.now(d);return {...s,adventure:a,history:history(d),available:available(d),city:cityMenu(d),route,arrivalMinute:now===null?a.minute:now+(route?.minutes||0)};
  }
  function observe(){
   if(!['combat','victory','recovered'].includes(state()?.phase))return false;
   return mutate(d=>{
    const s=d.soloAdventure,a=get(s.id),sheet=store.get('characters/'+uid).doc;
    if(sheet&&Number(sheet.vitals?.[0])<=0)return {...finishStatus(d,s,'defeat',a.defeat),sceneControl:{...d.sceneControl,activeUid:'',rev:(d.sceneControl.rev||0)+1}};
    if(s.phase==='victory'&&d.currentDungeon?.lootTaken?.includes(supplyId(s)))return {soloAdventure:{...s,phase:'recovered',log:[...s.log,a.recovered]}};
    if(s.phase==='combat'&&foes(d,s).length&&!foes(d,s).some(e=>Number(e.curHp)>0))return victoryPatch(d,s,a);
    return s.phase==='combat'?placeCompanions(d):null;
   });
  }
  return {choose,begin,openCity,waitInCity,processServices,rollCheck,submitCheckResult,retreat,inspect,observe,endTurn,complete,corpseAvailable,lootCorpse,available};
 }
 root.MareSoloDirector={create};
})(window);
