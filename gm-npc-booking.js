(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 let current=null,busy=false;
 const status=t=>{$('gg-service-status').textContent=t;};
 const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
 const selected=()=>{const code=window.GmBridge?.code(),npcId=$('gg-npc-select')?.value;return code&&MareNpcCatalog.get(npcId)?{code,npcId}:null;};
 function btn(text,fn){const b=el('button',text);b.type='button';b.onclick=fn;return b;}
 function field(label,key,value,max,type='text'){const l=el('label',label+' '),i=el('input');i.type=type;i.value=value??'';i.dataset.field=key;if(max)i.maxLength=max;l.append(i);return l;}
 function row(id,v={}){
  const box=el('fieldset');box.dataset.offerId=id||'offer-'+(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
  const l=el('label','Вид услуги '),s=el('select');s.dataset.field='kind';for(const [k,n] of Object.entries(MareNpcBooking.kinds))s.append(new Option(n,k));s.value=v.kind||'room';l.append(s);
  box.append(l,field('Название / пункт назначения','label',v.label,180),field('Стоимость, золотых','price',v.price??'',null,'number'),field('Условия брони','details',v.details,500),btn('Убрать',()=>box.remove()));return box;
 }
 async function load(){
  const sel=selected();if(!sel||busy){status('Выберите жителя в открытой сессии.');return;}
  busy=true;$('gg-service-form').hidden=true;
  try{
   const ref=GmBridge.db().collection('sessions').doc(sel.code).collection('npcServiceOffers').doc(sel.npcId),snap=await ref.get({source:'server'}),doc=MareNpcBooking.read(snap.exists?snap.data():null)||MareNpcBooking.baseline(sel.npcId);
   if(selected()?.code!==sel.code||selected()?.npcId!==sel.npcId)throw Error('Выбран другой житель.');
   current={...sel,rev:doc?.rev||0,ref};$('gg-service-rows').replaceChildren(...Object.entries(doc?.offers||{}).map(([id,v])=>row(id,v)));$('gg-service-form').hidden=false;
   status(MareNpcCatalog.get(sel.npcId).name+(doc?.rev?' · опубликованы услуги':doc?' · тарифы из справочника, не опубликованы':' · нет заданных тарифов'));
  }catch(e){current=null;status(e.message||'Не удалось загрузить.');}finally{busy=false;}
 }
 async function save(remove=false){
  if(!current||busy)return;const ctx=current,sel=selected();
  if(sel?.code!==ctx.code||sel?.npcId!==ctx.npcId){status('Загрузите услуги выбранного жителя.');return;}
  busy=true;
  try{
   const offers={};for(const r of $('gg-service-rows').children){const val=k=>r.querySelector('[data-field="'+k+'"]').value;if(!remove&&!val('price').trim())throw Error('Укажите цену услуги, включая 0 для бесплатной.');offers[r.dataset.offerId]={kind:val('kind'),label:val('label'),details:val('details'),price:Number(val('price'))};}
   const d=remove?null:MareNpcBooking.sanitize({version:1,rev:ctx.rev+1,offers}),db=GmBridge.db(),session=db.collection('sessions').doc(ctx.code),uid=firebase.auth().currentUser?.uid;
   await db.runTransaction(async tx=>{
    const party=await tx.get(session),snap=await tx.get(ctx.ref);
    if(!party.exists||party.data().gmUid!==uid||party.data().status!=='active'||selected()?.code!==ctx.code||selected()?.npcId!==ctx.npcId)throw Error('Нет прав мастера активной сессии.');
    if((snap.exists?snap.data().rev:0)!==ctx.rev)throw Error('Услуги изменились. Загрузите заново.');
    if(remove)tx.delete(ctx.ref);else tx.set(ctx.ref,d);
   });
   if(remove){current=null;$('gg-service-form').hidden=true;status('Услуги сняты. Оплаченные брони остаются в очереди.');}
   else{ctx.rev=d.rev;status('Услуги опубликованы. Игроки могут оформлять брони.');}
  }catch(e){status(e.message||'Не удалось сохранить.');}finally{busy=false;}
 }
 // Deliberate one-click publication for the selected resident's hold.
 // Existing custom offers (including empty maps) are never overwritten.
 async function publishHold(){
  const sel=selected();if(!sel||busy){status('Выберите жителя нужного владения.');return;}
  const hold=MareNpcCatalog.get(sel.npcId)?.locations?.[0]?.hold;
  const ids=MareNpcBooking.providers().filter(npcId=>MareNpcServices.owner({hold,npcId}));
  if(!hold||!ids.length){status('Нет типовых услуг владения.');return;}
  if(!confirm('Опубликовать отсутствующие стандартные тарифы у '+ids.length+' жителей владения «'+hold+'»? Существующие предложения останутся без изменений.'))return;
  busy=true;$('gg-service-publish-hold').disabled=true;
  try{
   const db=GmBridge.db(),session=db.collection('sessions').doc(sel.code),uid=firebase.auth().currentUser?.uid;
   const refs=ids.map(id=>session.collection('npcServiceOffers').doc(id));
   const added=await db.runTransaction(async tx=>{
    const party=await tx.get(session),snapshots=await Promise.all(refs.map(ref=>tx.get(ref)));
    if(!party.exists||party.data().gmUid!==uid||party.data().status!=='active'||selected()?.code!==sel.code||selected()?.npcId!==sel.npcId)throw Error('Нет прав мастера активной сессии.');
    let n=0;
    for(let i=0;i<refs.length;i++){if(snapshots[i].exists)continue;const d=MareNpcBooking.baseline(ids[i]);tx.set(refs[i],MareNpcBooking.sanitize({...d,rev:1}));n++;}
    return n;
   });
   current=null;$('gg-service-form').hidden=true;status('Опубликовано: '+added+'; существующие сохранены: '+(ids.length-added)+'.');
  }catch(e){status(e.message||'Не удалось опубликовать услуги.');}finally{busy=false;$('gg-service-publish-hold').disabled=false;}
 }
 async function settle(booking,action,code,player,minutes=0,expectedRequest=null){
  try{
   const db=GmBridge.db(),session=db.collection('sessions').doc(code),ref=session.collection('npcBookings').doc(player).collection('orders').doc(booking),character=db.collection('characters').doc(player),uid=firebase.auth().currentUser?.uid;
   await db.runTransaction(async tx=>{
    const party=await tx.get(session),snap=await tx.get(ref),sheet=await tx.get(character);
    if(!party.exists||party.data().gmUid!==uid||GmBridge.code()!==code)throw Error('Нет прав мастера.');
    if(!snap.exists||snap.data().status!=='reserved')throw Error('Бронь уже обработана.');
    const d=snap.data();if(d.uid!==player)throw Error('Игрок изменился.');if(d.tripId)throw Error('Групповая поездка исполняется отдельной кнопкой.');
    let sessionPatch={},bookingPatch={status:action},rest=null;
    if(action==='completed'&&d.kind==='room'&&MareCitySession.individual(party.data())){
      if(!d.lodging||!d.restRequest||JSON.stringify(d.restRequest)!==JSON.stringify(expectedRequest))throw Error('Нет действующего запроса длительного отдыха.');
      if(!sheet.exists)throw Error('Лист игрока недоступен.');
      rest=MareNpcBooking.restApproval(party.data(),player,d,minutes,sheet.data());
      tx.update(character,MareRest.stamped(sheet.data(),rest.patch,booking));
      sessionPatch={...rest.clock,['participants.'+player+'.curHp']:rest.result.hpAfter,['participants.'+player+'.curMp']:rest.result.mpAfter};
      bookingPatch={status:'completed',restMinutes:minutes,restResult:rest.result};
    }
    if(action==='refunded'){
     if(!sheet.exists||!Number.isSafeInteger(Number(sheet.data().gold))||!Number.isSafeInteger(d.price))throw Error('Не удалось проверить золото игрока.');
     tx.update(character,{gold:Number(sheet.data().gold)+d.price});
    }
    tx.update(ref,bookingPatch);
    tx.update(session,{...sessionPatch,combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:'Мастер',text:(action==='refunded'?'🛎 Возврат: ':rest?'🛎 Длительный отдых одобрен: ':'🛎 Бронь исполнена: ')+d.label+' — '+(party.data().participants?.[player]?.name||player)})});
   });
   await refresh();
  }catch(e){status(e.message||'Не удалось обработать бронь.');}
 }
 async function settleTrip(id,action,code,minutes,expectedPaid,expectedProgress=null){
  try{
   const db=GmBridge.db(),session=db.collection('sessions').doc(code),ref=session.collection('npcTrips').doc(id),journeyRef=session.collection('roadJourneys').doc(id),uid=firebase.auth().currentUser?.uid,solo=window.MareSoloActive===true,seed=crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
   await db.runTransaction(async tx=>{
    const ps=await tx.get(session),snap=await tx.get(ref),world=await tx.get(session.collection('npcState').doc('world')),js=solo?null:await tx.get(journeyRef);
    const party=ps.data(),trip=snap.data();
    if(!party||party.status!=='active'||party.gmUid!==uid||GmBridge.code()!==code||!MareCitySession.individual(party))throw Error('Нет прав мастера активной индивидуальной сессии.');
    if(!trip||trip.status!=='open')throw Error('Поездка уже обработана.');
    const refs=trip.passengers.map(u=>session.collection('npcBookings').doc(u).collection('orders').doc('book-'+id)),docs=[];
    for(const r of refs)docs.push(await tx.get(r));
    const paid=trip.passengers.filter((u,i)=>{const b=docs[i].data();return b?.status==='reserved'&&b.uid===u&&b.tripId===id&&b.npcId===trip.npcId&&b.offerId===trip.offerId&&b.offerRev===trip.offerRev&&b.price===trip.price;});
    if(JSON.stringify(paid)!==JSON.stringify(expectedPaid))throw Error('Список оплат изменился. Обнови поездку.');
    let patch={};
    const existing=js?.exists?js.data():null;
    if(action==='completed'){
     if(solo){patch=MareNpcBooking.departure(party,trip,paid,world.exists?world.data():null,minutes);}
     else{
      const R=MareRoadJourney;
      if(existing){if(expectedProgress!==existing.progress.elapsed||JSON.stringify(existing.paid)!==JSON.stringify(paid)||minutes!==existing.progress.duration)throw Error('Путь уже изменился. Обнови поездку.');}
      else if(expectedProgress!==null)throw Error('Путь изменился. Обнови поездку.');
      const start=existing||R.begin(party,trip,id,paid,world.exists?world.data():null,minutes,seed),step=R.advance(start,party),j=step.journey;
      const current={...party,...step.clock};
      if(j.progress.status!=='arrived'){
       tx.set(journeyRef,j);tx.update(session,{...step.clock,...R.publicPatch(current,j),combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:'Мастер',text:'🛣 В пути: '+trip.label+' · '+j.progress.elapsed+'/'+j.progress.duration+' мин. · Ожидается решение мастера.'})});return;
      }
      const finished=R.publicPatch(current,j,true);patch={...step.clock,...finished,...MareNpcBooking.arrivalPatch({...current,...finished},trip,paid)};
      if(existing)tx.delete(journeyRef);
     }
    }else{
     if(existing)throw Error('Поездка уже началась. Сначала заверши путь.');
     const sheets=[];for(const u of paid)sheets.push(await tx.get(db.collection('characters').doc(u)));
     for(let i=0;i<paid.length;i++){const gold=sheets[i].data()?.gold;if(!Number.isSafeInteger(gold)||gold<0)throw Error('Неверный баланс пассажира.');}
     for(let i=0;i<paid.length;i++)tx.update(db.collection('characters').doc(paid[i]),{gold:sheets[i].data().gold+trip.price});
    }
    for(let i=0;i<trip.passengers.length;i++)if(paid.includes(trip.passengers[i]))tx.update(refs[i],{status:action==='completed'?'completed':'refunded'});
    tx.update(ref,{status:action,...(action==='completed'?{arrivedPassengers:paid,minutes}:{arrivedPassengers:[],minutes:0})});
    tx.update(session,{...patch,combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:'Мастер',text:(action==='completed'?'🛎 Поездка завершена: ':'🛎 Поездка отменена, оплата возвращена: ')+trip.label+' · '+paid.map(u=>party.participants?.[u]?.name||u).join(', ')})});
   });
   await refresh();
  }catch(e){status(e.message||'Не удалось обработать поездку.');}
 }
 async function settleFoot(player,journeyId,code,minutes,expectedProgress=null,action='complete'){
  try{const db=GmBridge.db(),session=db.collection('sessions').doc(code),ref=session.collection('roadFootRequests').doc(player),jr=session.collection('roadJourneys').doc(journeyId),uid=firebase.auth().currentUser?.uid,seed=crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
   await db.runTransaction(async tx=>{const p=(await tx.get(session)).data(),req=(await tx.get(ref)).data(),old=await tx.get(jr);if(!p||p.status!=='active'||p.gmUid!==uid||GmBridge.code()!==code||!req||req.uid!==player||req.journeyId!==journeyId||req.status!=='pending')throw Error('Запрос уже обработан.');
    const existing=old.exists?old.data():null;if(action==='cancel'){if(existing)throw Error('Путь уже начался.');tx.update(ref,{status:'cancelled',minutes:0});return;}
    if(existing){if(expectedProgress!==existing.progress.elapsed||minutes!==existing.progress.duration)throw Error('Путь уже изменился. Обнови запрос.');}else if(expectedProgress!==null)throw Error('Путь уже изменился.');
    const start=existing||MareRoadJourney.beginFoot(p,req,minutes,seed),step=MareRoadJourney.advance(start,p),j=step.journey,current={...p,...step.clock};
    if(j.progress.status!=='arrived'){tx.set(jr,j);tx.update(session,{...step.clock,...MareRoadJourney.publicPatch(current,j),combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:'Мастер',text:'🛣 '+(p.participants[player]?.name||player)+' в пути · '+j.progress.elapsed+'/'+j.progress.duration+' мин. · Ожидается решение мастера.'})});return;}
    const dest={kind:'foot',destinationCity:req.destinationCity},finished=MareRoadJourney.publicPatch(current,j,true);const patch={...step.clock,...finished,...MareNpcBooking.arrivalPatch({...current,...finished},dest,[player])};if(existing)tx.delete(jr);tx.update(ref,{status:'completed',minutes});tx.update(session,{...patch,combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:'Мастер',text:'🛣 '+(p.participants[player]?.name||player)+' прибыл(а) пешком: '+(MareCitySession.validCity(req.destinationCity)?.name||req.destinationCity)})});
   });await refresh();
  }catch(e){status(e.message||'Не удалось обработать путь.');}
 }
 async function resolveRoad(id,code,index,decision,replacement=null){
  try{const db=GmBridge.db(),session=db.collection('sessions').doc(code),ref=session.collection('roadJourneys').doc(id),uid=firebase.auth().currentUser?.uid;
   await db.runTransaction(async tx=>{const p=(await tx.get(session)).data(),j=(await tx.get(ref)).data();if(!p||p.status!=='active'||p.gmUid!==uid||GmBridge.code()!==code||!j||!p.roadActiveTrips?.[id])throw Error('Путь уже завершён.');
    if(p.sceneControl?.mode==='battle'&&(p.enemies||[]).some(e=>Number(e.curHp)>0)&&j.paid.some(u=>GridCore.tokenOf(p.grid,'p',u)))throw Error('Сначала заверши бой путешественников.');
    const changed=MareRoadJourney.resolve(j,index,decision,replacement),resolved=changed.progress.checks.at(-1),text=decision==='skip'?'Мастер пропустил встречу':('Встреча разыграна: '+resolved.resolvedEvent.name);
    tx.set(ref,changed);tx.update(session,{...MareRoadJourney.publicPatch(p,changed),combatLog:firebase.firestore.FieldValue.arrayUnion({ts:Date.now(),author:'Мастер',text:'🛣 '+text})});
   });await refresh();
  }catch(e){status(e.message||'Не удалось завершить встречу.');}
 }
 async function refresh(){
  const code=GmBridge?.code(),box=$('gg-service-bookings');if(!code)return;
  box.textContent='Загрузка…';
  try{
   const session=GmBridge.db().collection('sessions').doc(code),d=(await session.get({source:'server'})).data();
   const sets=await Promise.all(Object.keys(d?.participants||{}).map(async uid=>({uid,docs:(await session.collection('npcBookings').doc(uid).collection('orders').get({source:'server'})).docs})));
   if(GmBridge.code()!==code)return;box.replaceChildren();let n=0;
   for(const set of sets)for(const snap of set.docs){
    const b=snap.data();n++;const r=el('div'),name=d.participants[set.uid]?.name||set.uid,npc=MareNpcCatalog.get(b.npcId)?.name||b.npcId;
    r.dataset.bookingId=snap.id;r.append(el('p',name+' · '+npc+' · '+b.label+' · '+b.price+' зол. · '+({reserved:'оплачено',completed:'исполнено',refunded:'возвращено'}[b.status]||b.status)));
    if(b.status==='reserved'&&!b.tripId){
     if(b.kind==='room'&&MareCitySession.individual(d)){
       if(!b.restRequest)r.append(el('small','Комната оплачена. Ожидается запрос у комнаты/кровати.'));
       else{
        r.append(el('p','Запрошен длительный отдых · '+(b.restRequest.usePoultice?'припарка разрешена':'без припарки')));
        const label=el('label','Минуты до завершения отдыха '),duration=el('input');duration.type='number';duration.min='1';duration.max='1440';duration.dataset.roomMinutes='true';duration.value=Number.isInteger(d.clockMinute)?String(((360-d.clockMinute+1440)%1440)||1440):'';label.append(duration);r.append(label);
        const approve=btn('Подтвердить отдых только этому герою',()=>{if(confirm('Продвинуть общее время на '+duration.value+' мин. и дать длительный отдых только '+name+'?'))settle(snap.id,'completed',code,set.uid,Number(duration.value),b.restRequest);});approve.dataset.roomApprove='true';r.append(approve);
       }
     }else r.append(btn('Исполнено (после действия мастера)',()=>settle(snap.id,'completed',code,set.uid)));
     r.append(btn('Отменить и вернуть золото',()=>{if(confirm('Вернуть стоимость этой брони?'))settle(snap.id,'refunded',code,set.uid);}));
    }
    if(b.restResult)r.append(el('small','Отдых: ХП '+b.restResult.hpBefore+' → '+b.restResult.hpAfter+', МП '+b.restResult.mpBefore+' → '+b.restResult.mpAfter+(b.restResult.poultice?' · припарка использована':'')));
    box.append(r);
   }
   if(MareCitySession.individual(d)){
    const trips=await session.collection('npcTrips').where('status','==','open').get({source:'server'});
    if(GmBridge.code()!==code)return;
    for(const snap of trips.docs){
     const t=snap.data(),r=el('fieldset');r.dataset.tripId=snap.id;const paid=t.passengers.filter(u=>sets.find(s=>s.uid===u)?.docs.some(b=>b.id==='book-'+snap.id&&b.data().status==='reserved'&&b.data().tripId===snap.id));
     r.append(el('legend','Поездка · '+t.label),el('p','Прибытие: '+(MareCitySession.validCity(t.destinationCity)?.name||t.destinationCity)),el('p','Пассажиры: '+t.passengers.map(u=>(d.participants?.[u]?.name||u)+(paid.includes(u)?' ✓ оплатил':' — ожидает')).join('; ')));
     const road=d.roadActiveTrips?.[snap.id]?(await session.collection('roadJourneys').doc(snap.id).get({source:'server'})).data():null;
     const l=el('label','Минуты в пути (общие часы) '),i=el('input');i.type='number';i.min='1';i.max=String(30*1440);i.value=road?.progress.duration??MareNpcBooking.suggestedMinutes(d,t)??'';i.dataset.tripMinutes='true';i.disabled=!!road;l.append(i);r.append(l);
     if(road){const pr=road.progress;r.append(el('p','Пройдено '+pr.elapsed+' / '+pr.duration+' мин. · проверок к6: '+pr.checks.length));
      if(pr.pending){const p=pr.pending,check=pr.checks.at(-1);r.append(el('strong','🎲 Встреча в пути · к6: '+check.roll+' · '+(p.hold||'местность уточняет мастер')));
       if(p.event)r.append(el('p',p.event.name),el('p',p.event.desc),el('small',p.event.req||'Особые условия не заданы.'));else r.append(el('p','Подходящего события в наземной таблице нет. Выбери своё или пропусти.'));
       const ok=btn('Встреча разыграна',()=>resolveRoad(snap.id,code,p.index,'accept'));ok.disabled=!p.event;ok.dataset.roadAccept='true';const skip=btn('Пропустить',()=>resolveRoad(snap.id,code,p.index,'skip'));skip.dataset.roadSkip='true';const custom=btn('Своя встреча разыграна',()=>{const name=prompt('Название встречи','');if(!name?.trim())return;const desc=prompt('Краткое описание','');if(desc===null)return;resolveRoad(snap.id,code,p.index,'replace',{name,desc});});custom.dataset.roadReplace='true';r.append(ok,custom,skip);box.prepend(r);n++;continue;
      }
     }
     const go=btn(road?(road.progress.status==='arrived'?'Прибыть':'Продолжить путь'):'Отправить оплативших',()=>{if(!confirm(road?'Продолжить путь?':'Отправить только оплативших '+paid.length+' из '+t.passengers.length+' пассажиров на '+i.value+' мин.? При встрече поездка остановится.'))return;settleTrip(snap.id,'completed',code,Number(i.value),paid,road?.progress.elapsed??null);});go.disabled=!paid.length;go.dataset.tripDepart='true';
     const cancel=btn('Отменить поездку и вернуть оплату',()=>{if(confirm('Отменить поездку и вернуть оплату всем оплатившим?'))settleTrip(snap.id,'cancelled',code,0,paid);});cancel.dataset.tripCancel='true';cancel.disabled=!!road;
     r.append(go,cancel);box.prepend(r);n++;
    }
   }
   if(MareCitySession.individual(d)&&window.MareSoloActive!==true){
    const requests=await session.collection('roadFootRequests').where('status','==','pending').get({source:'server'});
    if(GmBridge.code()!==code)return;
    for(const snap of requests.docs){const q=snap.data(),r=el('fieldset');r.dataset.footJourney=q.journeyId;const name=d.participants?.[q.uid]?.name||q.uid,city=id=>MareCitySession.validCity(id)?.name||id;r.append(el('legend','Пеший путь · '+name),el('p',city(q.originCity)+' → '+city(q.destinationCity)));
     const road=d.roadActiveTrips?.[q.journeyId]?(await session.collection('roadJourneys').doc(q.journeyId).get({source:'server'})).data():null;
     const l=el('label','Минуты в пути (общие часы) '),i=el('input');i.type='number';i.min='1';i.max='43200';i.value=road?.progress.duration??q.suggestedMinutes;i.dataset.footMinutes='true';i.disabled=!!road;l.append(i);r.append(l);
     if(road){const pr=road.progress;r.append(el('p','Пройдено '+pr.elapsed+' / '+pr.duration+' мин. · проверок к6: '+pr.checks.length));if(pr.pending){const p=pr.pending,check=pr.checks.at(-1);r.append(el('strong','🎲 Встреча в пути · к6: '+check.roll+' · '+(p.hold||'местность уточняет мастер')));if(p.event)r.append(el('p',p.event.name),el('p',p.event.desc),el('small',p.event.req||'Особые условия не заданы.'));else r.append(el('p','Подходящего события нет. Выбери своё или пропусти.'));
       const ok=btn('Встреча разыграна',()=>resolveRoad(q.journeyId,code,p.index,'accept'));ok.disabled=!p.event;ok.dataset.roadAccept='true';const skip=btn('Пропустить',()=>resolveRoad(q.journeyId,code,p.index,'skip'));skip.dataset.roadSkip='true';const custom=btn('Своя встреча разыграна',()=>{const name=prompt('Название встречи','');if(!name?.trim())return;const desc=prompt('Краткое описание','');if(desc===null)return;resolveRoad(q.journeyId,code,p.index,'replace',{name,desc});});r.append(ok,custom,skip);box.prepend(r);n++;continue;}}
     const go=btn(road?(road.progress.status==='arrived'?'Прибыть':'Продолжить пеший путь'):'Подтвердить пеший путь',()=>{if(confirm('Продвинуть путешествие '+name+'?'))settleFoot(q.uid,q.journeyId,code,Number(i.value),road?.progress.elapsed??null);});go.dataset.footDepart='true';const cancel=btn('Отменить запрос',()=>{if(confirm('Отменить запрос на путь?'))settleFoot(q.uid,q.journeyId,code,0,null,'cancel');});cancel.disabled=!!road;r.append(go,cancel);box.prepend(r);n++;
    }
   }
   if(!n)box.textContent='Броней нет.';
  }catch(e){box.textContent='Не удалось загрузить: '+e.message;}
 }
 // The local host is the actual GM, not a second payment/rest system.
 // It invokes the same authenticated transactions as the buttons above.
 // This API does not exist in a normal network session.
 if(window.MareSoloActive===true)window.MareSoloBooking=Object.freeze({
  room:(booking,code,player,expectedRequest)=>{const d=GmBridge.data(),minutes=((360-Number(GameClock.heroMinute(d,player))+1440)%1440)||1440;return settle(booking,'completed',code,player,minutes,expectedRequest);},
  trip:(id,code,action,minutes,paid)=>settleTrip(id,action,code,minutes,paid)
 });
 $('gg-service-publish-hold')?.addEventListener('click',publishHold);$('gg-service-load')?.addEventListener('click',load);$('gg-service-add')?.addEventListener('click',()=>{if($('gg-service-rows').children.length<8)$('gg-service-rows').append(row());});$('gg-service-save')?.addEventListener('click',()=>save());$('gg-service-unpublish')?.addEventListener('click',()=>{if(confirm('Снять неоплаченные предложения?'))save(true);});$('gg-service-refresh')?.addEventListener('click',refresh);
 $('gg-npc-select')?.addEventListener('change',()=>{current=null;$('gg-service-form').hidden=true;status('Загрузите услуги выбранного жителя.');});
})();
