/* Player-initiated work conversations. This is not a second reward system:
 * accepted terms become existing reviewable paidWork/apprenticeship quests. */
(function(){
 'use strict';
 const PREFIX='job-',clean=(x,n)=>String(x??'').trim().slice(0,n),day=m=>Number.isSafeInteger(m)&&m>=0?Math.floor(m/1440):null;
 const kinds={paidWork:'Оплачиваемая подработка',apprenticeship:'Ученичество на кухне'};
 const suggestions={
  innkeeper:{title:'Помощь в таверне',task:'Помочь с подачей еды, уборкой и хозяйством.',apprentice:true},
  blacksmith2:{title:'Помощь в кузнице',task:'Помочь кузнецу с материалами и работой у станков.'},
  alchemist2:{title:'Помощь в алхимической лавке',task:'Разобрать ингредиенты и привести в порядок рабочее место.'},
  fletcher:{title:'Помощь лучнику',task:'Помочь разобрать заготовки, тетивы и стрелы.'},
  jeweler:{title:'Помощь ювелиру',task:'Помочь с сортировкой материалов и порядком в лавке.'},
  clothier:{title:'Помощь портному',task:'Разобрать ткань и хозяйственные материалы.'},
  foodVendor:{title:'Помощь торговцу продуктами',task:'Помочь разложить товары и обслужить прилавок.'},
  pawnbrokerLive:{title:'Помощь в лавке',task:'Помочь разобрать товары и привести лавку в порядок.'},
  cook:{title:'Помощь повару',task:'Помочь на кухне с продуктами и хозяйством.',apprentice:true},
  farm:{title:'Работа на ферме',task:'Помочь с обычной работой по хозяйству.'},
  stable:{title:'Помощь на конюшне',task:'Помочь с уходом за лошадьми и конюшней.'},
  mill:{title:'Помощь на лесопилке',task:'Помочь разобрать древесину и хозяйственный инвентарь.'}
 };
 function profile(n){
  if(!n||n.child||n.ghost||n.hidden||n.defaultHidden||MareNpcCatalog.animal(n))return null;
  const r=String(n.role||'').toLowerCase(),merchant=MareNpcServices.profile(n);
  let key=merchant&&!merchant.conditional?merchant.type:null;
  if(!suggestions[key]){
   if(/повар|кухар/.test(r))key='cook';
   else if(/фермер|работник фермы/.test(r))key='farm';
   else if(/конюх|владелец конюш/.test(r))key='stable';
   else if(/лесопилк|лесоруб/.test(r)&&!/бывш/.test(r))key='mill';
  }
  return suggestions[key]||null;
 }
 function eligible(n,ctx){return !!(ctx?.party?.worldMode==='individual'&&ctx.party.gmUid!=='solo-master'&&ctx.uid&&profile(n));}
 function atWork(n){const base=MareNpcCatalog.get(n.id);return !!(base&&n.available===true&&n.sceneId===base.sceneId);}
 function authoredKind(doc,kind){return !!doc?.choices?.some(function scan(c){return c.quest?.kind===kind||c.children?.some(scan);});}
 const activeWork=(sheet,code)=>(sheet.playerQuests||[]).some(q=>['paidWork','apprenticeship'].includes(q.kind)&&q.workSessionKey===code&&['active','review'].includes(q.status));
 const rows=(ctx,n)=>(ctx.party.npcJobRequests||[]).filter(r=>r.uid===ctx.uid&&r.npcId===n.id);
 const requestsKey=(uid,npcId,kind,d)=>'job-'+uid+'-'+npcId+'-'+kind+'-'+d;
 const liveMember=(party,uid)=>!!(party?.participants&&Object.hasOwn(party.participants,uid)&&!Object.hasOwn(party.kicked||{},uid));
 // A shortage can originate a real job rather than an invented daily quest.
 // It uses the same master-reviewed work contract and never creates gold.
 function needActive(stock,key){return (window.MareNpcDialogue?.worldRows(stock)||[]).find(o=>o.key===key&&o.need>0)||null;}
 function needAtTime(stock,key,minute){const needed=needActive(stock,key);return needed&&Number.isSafeInteger(minute)&&needed.createdMinute<=minute?needed:null;}
 function availableNeeds(ctx,n,minute){
  if(!ctx?.stockEnabled||ctx.stock?.npcId!==n.id||!Number.isSafeInteger(minute))return [];
  return (window.MareNpcDialogue?.worldRows(ctx.stock)||[]).filter(o=>o.need>0&&o.createdMinute<=minute&&!((ctx.party.npcJobRequests||[]).some(r=>r.npcId===n.id&&r.needKey===o.key&&(r.uid===ctx.uid||liveMember(ctx.party,r.uid)&&['pending','offered','accepted'].includes(r.status)))));
 }
 function projection(doc,n,sheet,code,ctx,minute){
  if(!eligible(n,ctx)||!sheet)return {choices:[],notes:[]};
  const p=profile(n),when=day(minute),all=rows(ctx,n),choices=[],notes=[];
  const busy=activeWork(sheet,code);
  for(const kind of ['paidWork',...(p.apprentice?['apprenticeship']:[])]){
   const pending=all.find(r=>r.kind===kind&&['pending','offered'].includes(r.status));
   if(pending){
    if(pending.status==='pending')notes.push(kinds[kind]+' — житель ждёт решения мастера.');
    else if(!busy&&atWork(n)&&(!pending.needKey||ctx.stockEnabled&&needAtTime(ctx.stock,pending.needKey,minute)))choices.push({id:PREFIX+'accept-'+pending.id,label:'Принять: '+pending.title+' · '+pending.minutes+' мин. · '+(kind==='paidWork'?pending.wage+' зол.':'рецепт '+pending.recipe),jobOffer:true});
    else if(pending.status==='offered')notes.push(pending.needKey&&!needActive(ctx.stock,pending.needKey)?'Потребность уже закрыта другим поставщиком. Предложение больше не действует.':pending.needKey&&!needAtTime(ctx.stock,pending.needKey,minute)?'Это предложение появится позже по твоим личным часам.':'Предложение работы готово; вернись к жителю в рабочее время после прежней смены.');
    choices.push({id:PREFIX+'cancel-'+pending.id,label:pending.status==='offered'?'Отказаться от предложения':'Отозвать просьбу о работе',jobOffer:true});
   }else if(!doc?.rev&&!authoredKind(doc,kind)&&!busy&&atWork(n)&&when!==null&&!all.some(r=>r.kind===kind&&r.day===when)){
    choices.push({id:PREFIX+'ask-'+kind,label:kind==='paidWork'?'Спросить, есть ли подработка':'Попроситься учеником на кухню',jobOffer:true});
   }
  }
  if(!busy&&atWork(n)&&!doc?.rev&&!authoredKind(doc,'paidWork')&&when!==null&&!all.some(r=>r.kind==='paidWork'&&['pending','offered'].includes(r.status)))for(const need of availableNeeds(ctx,n,minute).slice(0,2))choices.push({id:PREFIX+'ask-need-'+need.key,label:'Нужна помощь с запасами: '+need.item+' (ещё '+need.need+' шт.)',jobOffer:true});
  for(const q of sheet.playerQuests||[]){if(q.kind==='apprenticeship'&&q.status==='done'&&q.workSessionKey===code&&q.workNpcId===n.id&&q.jobRecipe&&!Object.hasOwn(sheet.knownCookRecipes||{},q.jobRecipe)&&!(sheet.taughtCookRecipes||[]).includes(q.jobRecipe))choices.push({id:PREFIX+'recipe-'+q.jobRequestId,label:'Научишь обещанному рецепту?',jobOffer:true});}
  return {choices,notes};
 }
 function choose(doc,n,sheet,code,ctx,minute,id,rev,path){
  if(!eligible(n,ctx)||!Array.isArray(path)||path.length||rev!==(doc?.rev??0))throw Error('Разговор или рабочее место изменились.');
  const projected=projection(doc,n,sheet,code,ctx,minute);
  if(!projected.choices.some(c=>c.id===id))throw Error('Работа или условия изменились. Открой разговор заново.');
  const all=ctx.party.npcJobRequests||[],d=day(minute);
  if(id.startsWith(PREFIX+'ask-need-')){
   const key=id.slice((PREFIX+'ask-need-').length),row=availableNeeds(ctx,n,minute).find(o=>o.key===key);
   if(!row||!atWork(n)||d===null||activeWork(sheet,code))throw Error('Другой поставщик уже закрыл потребность или работа занята.');
   if(all.filter(r=>['pending','offered'].includes(r.status)).length>=80)throw Error('Мастеру нужно обработать уже ожидающие предложения.');
   const request={id:requestsKey(ctx.uid,n.id,'paidWork',d)+'-'+key,uid:ctx.uid,npcId:n.id,npcName:n.name,kind:'paidWork',day:d,status:'pending',title:'Помощь с запасами: '+row.item,task:'Помочь жителю с текущим дефицитом: '+row.item+' (ещё '+row.need+' шт.). Условия и оплату уточняет мастер.',needKey:key,needItem:row.item};
   return {result:{reply:'Сейчас мне действительно нужна помощь. Пока мы согласуем работу с мастером, другой поставщик может успеть раньше.',refreshChoices:true},partyRequests:[...all.filter(r=>['pending','offered'].includes(r.status)),...all.filter(r=>!['pending','offered'].includes(r.status)).slice(-160),request],patch:null};
  }
  if(id.startsWith(PREFIX+'ask-')){
   const kind=id.slice((PREFIX+'ask-').length),p=profile(n);if(!atWork(n)||d===null||activeWork(sheet,code)||!Object.hasOwn(kinds,kind))throw Error('Сейчас работу предложить нельзя.');
   if(all.filter(r=>['pending','offered'].includes(r.status)).length>=80)throw Error('Мастеру нужно обработать уже ожидающие предложения.');
   const request={id:requestsKey(ctx.uid,n.id,kind,d),uid:ctx.uid,npcId:n.id,npcName:n.name,kind,day:d,status:'pending',title:kind==='apprenticeship'?'Ученичество на кухне':p.title,task:kind==='apprenticeship'?'Помочь повару на кухне и отработать условия обучения.':p.task};
   return {result:{reply:'Сначала согласуем условия работы. Я сообщу, когда предложение будет готово.',refreshChoices:true},partyRequests:[...all.filter(r=>['pending','offered'].includes(r.status)),...all.filter(r=>!['pending','offered'].includes(r.status)).slice(-160),request],patch:null};
  }
  if(id.startsWith(PREFIX+'accept-')){
   const rid=id.slice((PREFIX+'accept-').length),r=all.find(x=>x.id===rid&&x.uid===ctx.uid&&x.npcId===n.id&&x.status==='offered');
   if(!r||!atWork(n)||activeWork(sheet,code)||!Number.isSafeInteger(minute)||r.needKey&&(!ctx.stockEnabled||!needAtTime(ctx.stock,r.needKey,minute)))throw Error('Нельзя начать эту смену.');
   const q={id:'npcwork:'+code+':'+r.id,title:r.title,desc:r.task,requirement:r.task,reward:r.kind==='paidWork'?'Оплата '+r.wage+' зол. после подтверждения мастером.':'Знание рецепта «'+r.recipe+'» после подтверждения мастером.',status:'active',guild:null,kind:r.kind,workSessionKey:code,workNpcId:n.id,workOfferId:r.id,workStartedMinute:minute,workMinutes:r.minutes,jobRequestId:r.id,...(r.kind==='paidWork'?{workWage:r.wage,workRepeat:'once'}:{jobRecipe:r.recipe})};
   return {result:{reply:'Договорились. Выполни условия, когда закончишь — сообщи мастеру.',questTitle:q.title,refreshChoices:true},partyRequests:all.map(x=>x.id===r.id?{...x,status:'accepted'}:x),patch:{playerQuests:[...(sheet.playerQuests||[]),q]}};
  }
  if(id.startsWith(PREFIX+'cancel-')){
   const rid=id.slice((PREFIX+'cancel-').length),r=all.find(x=>x.id===rid&&x.uid===ctx.uid&&x.npcId===n.id&&['pending','offered'].includes(x.status));
   if(!r)throw Error('Предложение уже изменилось.');
   return {result:{reply:'Хорошо, не будем договариваться о работе сегодня.',refreshChoices:true},partyRequests:all.map(x=>x.id===r.id?{...x,status:'declined'}:x)};
  }
  if(id.startsWith(PREFIX+'recipe-')){
   const rid=id.slice((PREFIX+'recipe-').length),q=(sheet.playerQuests||[]).find(x=>x.jobRequestId===rid&&x.kind==='apprenticeship'&&x.status==='done'&&x.workNpcId===n.id&&x.workSessionKey===code);
   if(!q||!(window.recipes||[]).some(r=>r.name===q.jobRecipe))throw Error('Рецепт недоступен.');
   const known=Object.hasOwn(sheet.knownCookRecipes||{},q.jobRecipe)||(sheet.taughtCookRecipes||[]).includes(q.jobRecipe);
   return {result:{reply:'Ты выполнил свою часть работы. Запомни рецепт, он пригодится.',recipeKnowledge:{name:q.jobRecipe,added:!known},refreshChoices:true},patch:known?null:{taughtCookRecipes:[...(sheet.taughtCookRecipes||[]),q.jobRecipe]}};
  }
  throw Error('Неизвестный ответ.');
 }
 function abandon(party,uid,sheet,code,questId){
  const quests=sheet.playerQuests||[],q=quests.find(x=>x.id===questId),all=party.npcJobRequests||[];
  if(!q||!Object.hasOwn(kinds,q.kind)||q.workSessionKey!==code||!q.jobRequestId||!liveMember(party,uid))throw Error('Нет действующей работы в этой сессии.');
  const r=all.find(x=>x.id===q.jobRequestId);
  if(r&&(r.uid!==uid||r.npcId!==q.workNpcId||r.kind!==q.kind||!['accepted','declined'].includes(r.status)))throw Error('Договор работы изменился.');
  if(q.status==='abandoned'&&(!r||r.status==='declined'))return null;
  if(q.status!=='active'||r&&r.status!=='accepted')throw Error('Работа уже обработана.');
  return {patch:{playerQuests:quests.map(x=>x.id===questId?{...x,status:'abandoned',resolution:'Ты отказался от работы. Оплата или рецепт не получены.'}:x)},partyRequests:r?all.map(x=>x.id===r.id?{...x,status:'declined'}:x):null};
 }
 function offerTerms(r,raw){
  if(!r||!Object.hasOwn(kinds,r.kind))throw Error('Неизвестный вид работы.');
  const title=clean(raw.title,180),task=clean(raw.task,1000),minutes=Number(raw.minutes);
  if(!title||!task||!Number.isSafeInteger(minutes)||minutes<1||minutes>43200)throw Error('Укажите работу, условие и положительную длительность.');
  if(r.kind==='paidWork'){const wage=Number(raw.wage);if(!Number.isSafeInteger(wage)||wage<=0||wage>100000)throw Error('Укажите оплату.');return {title,task,minutes,wage};}
  const recipe=clean(raw.recipe,180);if(!(window.recipes||[]).some(x=>x.name===recipe))throw Error('Выберите действительный рецепт.');return {title,task,minutes,recipe};
 }
 window.MareNpcWorkOffers={PREFIX,kinds,profile,eligible,atWork,projection,choose,offerTerms,needActive,abandon,liveMember};
})();
