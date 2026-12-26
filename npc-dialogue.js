/* A published dialogue contains player-visible fiction only. Never put
 * secret GM notes in this collection. Meaningful, authored choices have
 * stable IDs and may issue one active quest or one regional reputation change. */
(function(){
 'use strict';
 const clean=(v,n)=>String(v??'').trim().slice(0,n);
 const questStates=new Set(['absent','exists','active','review','done','abandoned']);
 function condition(raw){
  if(raw==null)return null;if(typeof raw!=='object'||Array.isArray(raw))throw Error('Некорректное условие разговора.');
  const out={};
  for(const key of ['minRep','maxRep'])if(raw[key]!=null){if(!Number.isSafeInteger(raw[key])||Math.abs(raw[key])>1000000)throw Error('Порог репутации должен быть целым числом.');out[key]=raw[key];}
  if(out.minRep!=null&&out.maxRep!=null&&out.minRep>out.maxRep)throw Error('Минимум репутации выше максимума.');
  if(raw.quest!=null){const q=raw.quest;if(!questStates.has(q.state)||!!q.optionId===!!q.id)throw Error('Выберите одно задание и его состояние.');
   if(q.optionId){if(!/^opt-[a-zA-Z0-9-]{8,80}$/.test(q.optionId))throw Error('Неизвестный вариант задания.');out.quest={optionId:q.optionId,state:q.state};}
   else{const id=clean(q.id,240);if(!id||id!==q.id)throw Error('Некорректный ID задания.');out.quest={id,state:q.state};}
  }
  return Object.keys(out).length?out:null;
 }
 const workKind=k=>k==='apprenticeship'||k==='paidWork';
 const reviewKind=k=>workKind(k)||k==='story';
 const sharedStory=c=>c?.quest?.kind==='story'&&c.quest.scope==='world';
 const sharedKey=(npcId,optionId)=>npcId+'|'+optionId;
 function sharedRecord(party,npcId,optionId){return party?.npcStoryState?.[sharedKey(npcId,optionId)]||null;}
 function sharedAvailable(c,npcId,context){if(!sharedStory(c))return true;if(!context?.party||!context?.uid)return false;const r=sharedRecord(context.party,npcId,c.id);return !r||r.state==='available';}
 function sharedOwner(party,uid,q){const w=q?.sharedStory,r=w&&party?.npcStoryState?.[w.key];return !!(w&&r&&r.state==='claimed'&&r.uid===uid&&r.questId===q.id);}
 function sharedOptions(doc){const out=[];function scan(rows){for(const c of rows||[]){if(sharedStory(c))out.push(c);scan(c.children);}}scan(doc?.choices);return out;}

 const reviewSession=q=>q?.kind==='story'?q.storySessionKey:q?.workSessionKey;
 const daily=c=>c?.quest?.kind==='paidWork'&&c.quest.workRepeat==='daily';
 const dayOf=m=>Number.isSafeInteger(m)&&m>=0?Math.floor(m/1440):null;
 const optionKey=(c,m)=>daily(c)?c.id+'~day-'+dayOf(m):c.id;
 function hasConditions(doc){return !!doc?.choices?.some(function scan(c){return !!c.when||workKind(c.quest?.kind)||sharedStory(c)||c.children?.some(scan);});}
 function allowed(c,sheet,npcId,view,sessionKey,worldMinute=null,context=null){
  if(!sharedAvailable(c,npcId,context))return false;
  const sharedChildren=(c.children||[]).filter(sharedStory);
  if(sharedChildren.length&&c.when?.quest?.state==='absent'&&sharedChildren.some(x=>x.id===c.when.quest.optionId)&&!sharedChildren.some(x=>sharedAvailable(x,npcId,context)))return false;
  const w=c?.when,work=workKind(c?.quest?.kind);if(!w&&!work)return true;if(!sheet)return false;
  if(work){const quests=sheet.playerQuests||[];
   if(quests.some(q=>workKind(q?.kind)&&q.workSessionKey===sessionKey&&['active','review'].includes(q.status)))return false;
   if(daily(c)&&dayOf(worldMinute)===null)return false;
   const id='npcquest:'+sessionKey+':'+npcId+':'+optionKey(c,worldMinute);
   if(quests.some(q=>q.id===id))return false;
  }
  if(!w)return true;
  if(w.minRep!=null||w.maxRep!=null){const key=region(view);if(!key)return false;const rep=Number(sheet.reputationByRegion?.[key])||0;if(w.minRep!=null&&rep<w.minRep||w.maxRep!=null&&rep>w.maxRep)return false;}
  if(w.quest){const q=w.quest,id=q.optionId?'npcquest:'+sessionKey+':'+npcId+':'+q.optionId:q.id;
   const entry=(sheet.playerQuests||[]).find(x=>x?.id===id);
   if(q.state==='absent')return !entry;if(q.state==='exists')return !!entry;if(!entry||entry.status!==q.state)return false;if(c.teachRecipe&&(entry.kind!=='apprenticeship'||entry.workSessionKey!==sessionKey))return false;
  }
  return true;
 }
 function sanitize(doc){
  if(!doc||doc.version!==1||!Number.isSafeInteger(doc.rev)||doc.rev<1||!Array.isArray(doc.choices)||doc.choices.length>8)throw Error('Некорректный диалог.');
  const greeting=clean(doc.greeting,1200);if(!greeting)throw Error('Введите реплику жителя.');
  const ids=new Set();
  function branch(rows,depth){
   if(!Array.isArray(rows)||rows.length>8||depth>2)throw Error('Ветка диалога: до трёх уровней и восьми ответов на уровень.');
   return rows.map(c=>{
    if(!c||!/^opt-[a-zA-Z0-9-]{8,80}$/.test(c.id)||ids.has(c.id))throw Error('Некорректный или повторяющийся идентификатор выбора.');
    ids.add(c.id);if(ids.size>32)throw Error('В диалоге не больше 32 вариантов.');
    const label=clean(c.label,180),reply=clean(c.reply,1600),delta=Number(c.delta)||0;
    if(!label||!reply||!Number.isSafeInteger(delta)||Math.abs(delta)>100)throw Error('Заполните реплику, ответ и целое изменение репутации.');
    let quest=null;
    if(c.quest?.title){quest={title:clean(c.quest.title,180),desc:clean(c.quest.desc,1600),requirement:clean(c.quest.requirement,1000),reward:clean(c.quest.reward,500)};if(!quest.title)throw Error('Укажите название задания.');
     if(c.quest.kind==='story'){if(!quest.requirement)throw Error('Укажите условие сюжетного задания.');quest.kind='story';if(c.quest.scope!=null&&!['personal','world'].includes(c.quest.scope))throw Error('Неизвестная область поручения.');if(c.quest.scope==='world')quest.scope='world';}else if(c.quest.scope!=null)throw Error('Общее поручение мира доступно только сюжетным заданиям.');
     else if(c.quest.kind!=null){if(!workKind(c.quest.kind))throw Error('Неизвестный вид поручения.');const minutes=c.quest.workMinutes??0;if(!Number.isSafeInteger(minutes)||minutes<0||minutes>43200)throw Error('Укажите длительность работы в целых игровых минутах (0 — решает мастер).');quest.kind=c.quest.kind;quest.workMinutes=minutes;
      if(quest.kind==='paidWork'){const wage=c.quest.workWage,repeat=c.quest.workRepeat;if(!Number.isSafeInteger(wage)||wage<=0||wage>100000||!['once','daily'].includes(repeat))throw Error('Явно укажите положительную оплату и повторяемость работы.');quest.workWage=wage;quest.workRepeat=repeat;}
     }
    }
    const children=c.children==null||Array.isArray(c.children)&&!c.children.length?[]:branch(c.children,depth+1);
    if(daily({quest})&&(children.length||delta))throw Error('Ежедневная подработка — отдельная реплика; не добавляйте повторяемые изменения репутации или вложенные ветки.');
    const when=condition(c.when),teachRecipe=c.teachRecipe==null?null:clean(c.teachRecipe,180);
    if(teachRecipe&&(!(window.recipes||[]).some(r=>r.name===teachRecipe)||when?.quest?.state!=='done'||quest))throw Error('Рецепт можно передать только после завершённого ученичества, отдельной репликой. Выберите существующий рецепт.');
    return {id:c.id,label,reply,delta,quest,...(when?{when}:{}),...(teachRecipe?{teachRecipe}:{}),...(children.length?{children}:{})};
   });
  }
  const choices=branch(doc.choices,0),flat=[];function all(rows){for(const c of rows){flat.push(c);all(c.children||[]);}}all(choices);
  for(const c of flat)if(c.when?.quest?.optionId){const source=flat.find(q=>q.id===c.when.quest.optionId&&q.quest);if(!source)throw Error('Условие ссылается на вариант, который не выдаёт задание.');if(daily(source))throw Error('У ежедневных смен разные задания: выбирайте точный ID отдельной смены из листа.');if(c.teachRecipe&&source.quest.kind!=='apprenticeship')throw Error('Рецепт должен быть связан с заданием «Ученичество».');}
  return {version:1,rev:doc.rev,greeting,choices};
 }
 function read(doc){if(!doc)return null;return sanitize(doc);}
 function baseline(id){
  const raw=window.MareNpcDialogueDefaults?.[id];if(!raw)return null;
  const [greeting,...pairs]=raw,choices=[];for(let i=0;i<pairs.length;i+=2)choices.push({id:'opt-base-'+id+'-'+i,label:pairs[i],reply:pairs[i+1],delta:0,quest:null});
  const followUps=window.MareNpcDialogueBranches?.[id];
  if(choices[1]&&followUps?.length)choices[1].children=followUps.map(([label,reply],i)=>({id:'opt-base-'+id+'-2-'+i,label,reply,delta:0,quest:null}));
  // Canonical built-in story offers are playable without a GM publishing a custom document.
  // Original quest availability is shared, and story consequences/rewards remain GM-adjudicated.
  if(id==='npc-1c88505a589d'){
   const offer='opt-story-jaree-ra-lights-out';
   choices.push({id:'opt-story-jaree-ra-business',label:'Есть какое-нибудь выгодное дело?',reply:'Есть корабль, которому надо помочь подойти к берегу. Если огонь маяка Солитьюда погаснет, мы сможем добраться до груза. За помощь обещаю долю.',when:{quest:{optionId:offer,state:'absent'}},children:[{id:offer,label:'Согласен. Погашу огонь маяка.',reply:'Отправляйся к маяку и погаси огонь наверху. Когда дело будет сделано, найди меня в Солитьюде.',quest:{title:'Погасить огни',desc:'Джари-Ра предложил помочь с кораблём «Ледоход» в обмен на долю добычи.',requirement:'Погасить огонь маяка Солитьюда, вернуться к Джари-Ра и разыграть дальнейшие события с мастером.',reward:'Обещанная доля добычи; фактический итог определяет мастер.',kind:'story',scope:'world'},when:{quest:{optionId:offer,state:'absent'}}},{id:'opt-story-jaree-ra-refuse',label:'Нет, не буду участвовать.',reply:'Как знаешь. Может, ещё передумаешь.'}]});
   choices.push({id:'opt-story-jaree-ra-progress',label:'Что дальше с нашим делом?',reply:'Если маяк уже погашен, пора встретиться с моей сестрой Диджей у «Ледохода». Согласуй дальнейшие события с мастером.',when:{quest:{optionId:offer,state:'active'}}});
  }
  return {...sanitize({version:1,rev:1,greeting,choices}),rev:0};
 }
 function projectChoices(rows,sheet,npcId,view,sessionKey,worldMinute=null,context=null){return rows.filter(c=>allowed(c,sheet,npcId,view,sessionKey,worldMinute,context)).map(c=>({id:optionKey(c,worldMinute),label:c.label+(c.quest?.kind==='paidWork'?' · '+c.quest.workWage+' зол. / '+(c.quest.workMinutes?c.quest.workMinutes+' мин.':'решает мастер'):''),...(c.children?.length?{hasNext:true}:{}),...(c.quest?{questOffer:true}:{}),...(sharedStory(c)?{sharedOffer:true}:{}),...(!c.quest&&(c.delta||c.teachRecipe)?{meaningful:true}:{})}));}
 function projection(doc,sheet,npcId,view,sessionKey,worldMinute=null,context=null){return doc?{rev:doc.rev,greeting:doc.greeting,choices:projectChoices(doc.choices,sheet,npcId,view,sessionKey,worldMinute,context)}:null;}
 function adjacent(v,n){
  return !!(v?.pos&&v.hero?.hp>0&&v.mode==='city'&&n&&!n.hidden&&v.sceneId===n.sceneId&&GridCore.feet(v.pos,n)<=5&&GridCore.losFigures(v.grid,v.pos,n));
 }
 function visit(data,uid,c,npcDoc){
  const v=MareCitySession.view(data,uid),base=MareNpcCatalog.get(c.npcId);
  if(!v||!base||v.id!==c.id||v.rev!==c.rev||v.positionRev!==c.positionRev||v.sceneId!==c.sceneId)throw Error('Позиция или сцена изменилась.');
  const n=MareNpcSchedule.effective(base,GameClock.heroMinute(data,uid),MareNpcSchedule.read(npcDoc));
  if(!adjacent(v,n))throw Error('Подойди к жителю на 5 футов в прямой видимости.');
  return {v,n};
 }
 const regionKeys=['Вайтран','Рифт','Хаафингар','Хьялмарк','Истмарк','Фолкрит','Предел','Белый Берег','Винтерхолд','Схолстейм'];
 function region(v){
  const hold=MareCityMaps.cities.find(c=>c.id===v.cityId)?.hold?.toLowerCase();
  return regionKeys.find(k=>hold?.includes(k.toLowerCase()))||null;
 }
 function choice(doc,choiceId,rev,sheet,npcId,view,sessionKey,path=[],worldMinute=null,context=null){
  if(!doc||doc.rev!==rev)throw Error('Мастер изменил разговор. Открой его заново.');
  if(!Array.isArray(path)||path.length>2||path.some(id=>typeof id!=='string'))throw Error('Некорректная ветка диалога.');
  const receipts=Array.isArray(sheet.npcDialogueReceipts)?sheet.npcDialogueReceipts:[],receiptFor=id=>sessionKey+':'+npcId+':'+id;
  let rows=doc.choices;const ancestors=[];
  // Validate the entire branch, rather than trusting a client-supplied ID
  // from a deeper node. Consequential ancestors must have been accepted.
  for(const id of path){
   const parent=rows.find(x=>x.id===id);if(!parent?.children?.length)throw Error('Ветка диалога больше недоступна.');
   if(!allowed(parent,sheet,npcId,view,sessionKey,worldMinute,context))throw Error('Условия разговора изменились. Вернись к началу.');
   ancestors.push(parent);
   if((parent.delta||parent.quest||parent.teachRecipe)&&!receipts.includes(receiptFor(parent.id)))throw Error('Сначала прими предыдущее решение в диалоге.');
   rows=parent.children;
  }
  const c=rows.find(x=>optionKey(x,worldMinute)===choiceId);if(!c)throw Error('Выбор или игровой день изменился. Открой разговор заново.');
  if(!allowed(c,sheet,npcId,view,sessionKey,worldMinute,context))throw Error('Условия разговора изменились. Заверши прежнюю смену или вернись к началу.');
  const receipt=receiptFor(optionKey(c,worldMinute));
  const result={reply:c.reply,questTitle:null,repeat:false};
  let reservation=null;
  function finish(patch){
   const next={...sheet,...patch},ctx=reservation?{...context,party:{...context.party,npcStoryState:{...context.party.npcStoryState,[reservation.key]:reservation.record}}}:context,stillAllowed=[...ancestors,c].every(x=>allowed(x,next,npcId,view,sessionKey,worldMinute,ctx));
   const choices=stillAllowed?projectChoices(c.children||[],next,npcId,view,sessionKey,worldMinute,ctx):[];
   if(choices.length)result.followUp={greeting:c.reply,choices,path:[...path,c.id]};
   else if(hasConditions(doc)&&(patch||c.children?.length||!stillAllowed))result.refreshChoices=true;
   return {result,patch,reservation};
  }
  if(!c.delta&&!c.quest&&!c.teachRecipe)return finish(null);
  if(receipts.includes(receipt)){result.repeat=true;return finish(null);}
  if(receipts.length>=3000)throw Error('Лимит сохранённых значимых решений. Попроси мастера проверить лист.');
  const patch={npcDialogueReceipts:[...receipts,receipt]};
  if(c.delta){
   const key=region(view);if(!key)throw Error('Не определено владение для репутации.');
   const old=sheet.reputationByRegion||{},before=Number(old[key])||0,after=before+c.delta;patch.reputationByRegion={...old,[key]:after};result.reputationChange={region:key,before,after,delta:c.delta};
  }
  if(c.quest){
   const id='npcquest:'+receipt,quests=Array.isArray(sheet.playerQuests)?sheet.playerQuests:[];
   if(!quests.some(q=>q.id===id)){
    const work=workKind(c.quest.kind);if(work&&c.quest.workMinutes>0&&!Number.isSafeInteger(worldMinute))throw Error('Попроси мастера запустить общие игровые часы перед началом смены.');
    let shared=null;
    if(sharedStory(c)){const key=sharedKey(npcId,c.id);if(!context?.party?.npcStoryState?.[key]&&Object.keys(context?.party?.npcStoryState||{}).length>=1000)throw Error('Лимит общих поручений мира. Попроси мастера проверить журнал.');if(!sharedAvailable(c,npcId,context))throw Error('Это поручение уже взял другой герой или мир его завершил.');shared={key,npcId,optionId:c.id,sessionKey};reservation={key,record:{state:'claimed',uid:context.uid,questId:id,npcId,optionId:c.id}};}
    patch.playerQuests=[...quests,{...c.quest,id,status:'active',guild:null,kind:reviewKind(c.quest.kind)?c.quest.kind:null,...(shared?{sharedStory:shared}:{}),...(c.quest.kind==='story'?{storySessionKey:sessionKey,storyNpcId:npcId}:{}),...(work?{workSessionKey:sessionKey,workNpcId:npcId,workOfferId:c.id,workStartedMinute:Number.isSafeInteger(worldMinute)?worldMinute:null,...(daily(c)?{workDay:dayOf(worldMinute)}:{})}:{})}];result.questTitle=c.quest.title;
   }
  }
  if(c.teachRecipe){
   const names=Array.isArray(sheet.taughtCookRecipes)?sheet.taughtCookRecipes:[],known=Object.hasOwn(sheet.knownCookRecipes||{},c.teachRecipe)||names.includes(c.teachRecipe);
   if(!known)patch.taughtCookRecipes=[...names,c.teachRecipe];
   result.recipeKnowledge={name:c.teachRecipe,added:!known};
  }
  return finish(patch);
 }
 // The economy already owns requests and ordinary trade payments. A
 // journal entry remembers one exact request, not a second paid quest.
 const worldPrefix='wq-';
 function worldId(order){
  let h=2166136261;for(const c of order.item){h=Math.imul(h^c.codePointAt(0),16777619)>>>0;}
  return worldPrefix+order.createdMinute+'-'+order.target+'-'+h.toString(36);
 }
 function worldRows(stock){
  if(!stock||!Array.isArray(stock.items))return [];
  return (stock.worldOrders||[]).filter(o=>typeof o?.item==='string'&&o.item.length>0&&o.item.length<=200&&Number.isSafeInteger(o.target)&&o.target>0&&Number.isSafeInteger(o.createdMinute)&&o.createdMinute>=0).map(o=>({...o,key:worldId(o),need:Math.max(0,o.target-MareNpcEconomy.total(stock.items,o.item))}));
 }
 function worldQuestId(sessionKey,npcId,row){return 'world:'+sessionKey+':'+npcId+':'+row.key;}
 function sameWorld(q,code,npcId,row){const w=q?.worldOrder;return !!w&&w.sessionKey===code&&w.npcId===npcId&&w.item===row.item&&w.createdMinute===row.createdMinute&&w.target===row.target&&q.id===worldQuestId(code,npcId,row);}
 function ownWorld(q,code,npcId){return q?.worldOrder?.sessionKey===code&&q.worldOrder.npcId===npcId;}
 function worldProgress(sheet,stock,code,after=null){
  if(!stock?.npcId)return null;
  const rows=worldRows(stock),quests=Array.isArray(sheet.playerQuests)?sheet.playerQuests:[];let changed=false;
  const next=quests.map(q=>{
   if(q.status!=='active'||!ownWorld(q,code,stock.npcId))return q;
   const row=rows.find(o=>sameWorld(q,code,stock.npcId,o));
   let result=q;
   if(!row||!row.need)result={...q,status:'abandoned',resolution:'Запас пополнен или торговец снял запрос. Дополнительной награды нет.'};
   else if(after){
    const count=MareNpcEconomy.total(after.items||[],row.item),need=Math.max(0,row.target-count);
    if(count>MareNpcEconomy.total(stock.items,row.item)&&need===0)result={...q,status:'done',resolution:'Ты пополнил запас. Оплата получена обычной сделкой.'};
    else if(q.worldOrder.need!==need)result={...q,requirement:'Поставить '+row.item+' · ещё '+need+' шт. (проверено при сделке)',worldOrder:{...q.worldOrder,need}};
   }else if(q.worldOrder.need!==row.need)result={...q,requirement:'Поставить '+row.item+' · ещё '+row.need+' шт. (проверено при разговоре)',worldOrder:{...q.worldOrder,need:row.need}};
   if(result!==q)changed=true;return result;
  });
  return changed?{playerQuests:next}:null;
 }
 // Performing bards are deliberately explicit: bard by class is not a tavern service.
 const bardScenes={
  'npc-c1a4bbf5dd57':'whiterun-bannered-mare','npc-8c26ea6c6177':'riverwood-sleeping-giant',
  'npc-f6205a48f5a7':'ivarstead-vilemyr','npc-1c5b7b149e9b':'falkreath-dead-mans-drink',
  'npc-1bfb0069c6ef':'solitude-winking-skeever','npc-568d0a7569e4':'windhelm-candlehearth',
  'npc-f21299944b1c':'dawnstar-windpeak','npc-eea708d7f18a':'markarth-silver-blood'
 };
 const bardSongs={'bard-ragnar':'Рагнар Рыжий','bard-age':'Эпоха агрессии','bard-oppression':'Эпоха угнетения','bard-dragonborn':'Идёт Довакин','bard-lute':'Мелодия на лютне'};
 const bardPrefix='bard-',bardRoot='bard-request';
 function bardEligible(n){return !!(n&&bardScenes[n.id]===n.sceneId&&!n.hidden&&n.available!==false);}
 function bardCurrent(party,npcId,minute){const r=party?.npcPerformances?.[npcId];return !!(r&&Number.isSafeInteger(minute)&&minute>=r.startMinute&&minute<r.endMinute)?r:null;}
 function bardProjection(n,context,minute){
  if(!bardEligible(n)||!Number.isSafeInteger(minute))return {choices:[],notes:[]};
  const active=bardCurrent(context?.party,n.id,minute);
  if(active)return {choices:[],notes:['Сейчас исполняет: «'+(bardSongs[active.songId]||'Мелодия')+'»']};
  const future=context?.party?.npcPerformances?.[n.id];if(future&&future.startMinute>minute)return {choices:[],notes:['Выступление уже заказано в другое игровое время. Дождись его или обратись к мастеру.']};
  return {choices:[{id:bardRoot,label:'Сыграешь что-нибудь?',hasNext:true}],notes:[]};
 }
 function bardChoose(doc,n,context,view,minute,id,rev,path){
  if(rev!==(doc?.rev??0)||!Array.isArray(path))throw Error('Разговор изменился. Открой его заново.');
  if(!bardEligible(n)||!Number.isSafeInteger(minute)||view.sceneId!==n.sceneId)throw Error('Сейчас бард не выступает.');
  if(context.party?.npcPerformances?.[n.id]?.endMinute>minute)throw Error('Бард уже получил заказ. Дождись окончания выступления.');
  const songs=Object.entries(bardSongs).filter(([id])=>id!=='bard-oppression'||['npc-568d0a7569e4','npc-eea708d7f18a'].includes(n.id));
  if(id===bardRoot&&!path.length)return {result:{followUp:{greeting:'Что сыграть для тебя?',path:[bardRoot],choices:songs.map(([id,label])=>({id,label}))}}};
  if(path.length!==1||path[0]!==bardRoot||!songs.some(([song])=>song===id))throw Error('Этой песни нет в списке барда.');
  const record={npcId:n.id,cityId:view.cityId,sceneId:n.sceneId,songId:id,requestUid:context.uid,startMinute:minute,endMinute:minute+5};
  return {record,result:{reply:'Бард начинает исполнение: «'+bardSongs[id]+'».',refreshChoices:true}};
 }
 function worldProjection(doc,stock,sheet,code,enabled,npcId,view,worldMinute=null,context=null){
  const base=projection(doc,sheet,npcId||stock?.npcId,view,code,worldMinute,context),quests=sheet.playerQuests||[];
  const extra=enabled?worldRows(stock).filter(o=>o.need>0&&!quests.some(q=>sameWorld(q,code,stock.npcId,o))).map(o=>({id:o.key,label:'Могу поставить: '+o.item+' (ещё '+o.need+' шт.)',worldOrder:true})):[];
  const active=quests.filter(q=>q.status==='active'&&ownWorld(q,code,stock?.npcId));
  const recentlyClosed=quests.filter(q=>q.status==='abandoned'&&ownWorld(q,code,stock?.npcId)&&q.resolution).slice(-1);
  const jobs=window.MareNpcWorkOffers?.projection(doc,context?.npc,sheet,code,context,worldMinute)||{choices:[],notes:[]};
  const bard=bardProjection(context?.npc,context,worldMinute);
  const notes=[...bard.notes,...active.map(q=>q.requirement),...recentlyClosed.map(q=>q.title+': '+q.resolution),...jobs.notes];
  if(!base&&!extra.length&&!jobs.choices.length&&!bard.choices.length&&!notes.length)return null;
  return {...(base||{rev:0,greeting:'Что привело тебя сюда?',choices:[]}),choices:[...(base?.choices||[]),...extra,...jobs.choices,...bard.choices],...(notes.length?{worldNotice:notes.join(' · ')}:{})};
 }
 function worldChoice(doc,stock,sheet,code,npc,choiceId,rev,path,enabled){
  if(!Array.isArray(path)||path.length||rev!==(doc?.rev??0))throw Error('Разговор изменился. Открой его заново.');
  const row=worldRows(stock).find(o=>o.key===choiceId&&o.need>0),quests=sheet.playerQuests||[];
  if(!row||!enabled)return {result:{reply:'Сейчас такой поставки не требуется. Запасы или расписание изменились.',repeat:false,refreshChoices:true},patch:null};
  if(quests.some(q=>sameWorld(q,code,npc.id,row)))return {result:{reply:'Мы уже обсуждали эту поставку.',repeat:true,refreshChoices:true},patch:null};
  const quest={id:worldQuestId(code,npc.id,row),title:'Поставка для '+npc.name+': '+row.item,desc:'Житель ищет товар для своей лавки. Другие поставщики могут выполнить запрос раньше тебя.',requirement:'Поставить '+row.item+' · ещё '+row.need+' шт.',reward:'Обычная оплата при продаже; отдельной награды нет.',guild:null,kind:null,status:'active',worldOrder:{sessionKey:code,npcId:npc.id,item:row.item,target:row.target,createdMinute:row.createdMinute,need:row.need}};
  return {result:{reply:'Принеси нужный товар и продай его мне как обычно. Если раньше его поставит кто-то другой, запрос будет снят.',questTitle:quest.title,repeat:false,refreshChoices:true},patch:{playerQuests:[...quests,quest]}};
 }
 window.MareNpcDialogue={sanitize,read,baseline,projection,hasConditions,allowed,workKind,reviewKind,reviewSession,sharedStory,sharedKey,sharedRecord,sharedOwner,sharedOptions,adjacent,visit,region,choice,worldPrefix,worldRows,worldProgress,worldProjection,worldChoice,bardPrefix,bardEligible,bardChoose,bardCurrent,bardSongs,bardScenes};
})();
